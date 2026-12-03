import { FitAddon } from '@xterm/addon-fit'
import { Terminal } from '@xterm/xterm'
import '@xterm/xterm/css/xterm.css'
import { useCallback, useEffect, useRef, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { Button, StatusDot } from '@/components/ui'
import { currentToken } from '@/features/auth/session'

/**
 * 容器终端。
 *
 * <p><b>为什么用 xterm.js</b>：容器里跑的是真 shell，输出带 ANSI 颜色、光标控制、
 * 清屏与行编辑序列。用 {@code <pre>} 渲染只能看到一堆 {@code ESC[32m}，
 * 谈不上「终端」。xterm 还负责把 DSR/DA 这类设备的自动应答回写给服务端——
 * 少了它，{@code sh} 的提示符会一直重绘。</p>
 *
 * <p><b>协议</b>：与服务端约定 JSON 帧（stdin / stdout / resize / exit / error），
 * 与日志流的一行一帧不同——终端要区分「输入」和「改窗口大小」。</p>
 *
 * <p><b>尺寸</b>：{@code FitAddon} 按容器像素尺寸算出 cols/rows，
 * 变化时通过 {@code term.onResize} 推给服务端，服务端再 resize 远端 pty。
 * 这一步不做的话，{@code top}、{@code vi} 这类全屏程序的排版会错位。</p>
 *
 * <p><b>鉴权</b>：与日志流一致，首次握手走 HttpOnly 的 {@code lyra_ws} Cookie，
 * 失败才带 {@code ?token=} 重试。</p>
 *
 * @author lyra-cloud
 */

type TerminalStatus = 'connecting' | 'live' | 'closed' | 'error'

interface ServerFrame {
  type: 'ready' | 'stdout' | 'exit' | 'error'
  data?: string
  message?: string
  code?: number
  container?: string
  command?: string
}

export function PodTerminal({
  namespace,
  pod,
  container,
  command,
}: {
  namespace: string
  pod: string
  container?: string
  command?: string
}) {
  const hostRef = useRef<HTMLDivElement>(null)
  const termRef = useRef<Terminal | null>(null)
  const fitRef = useRef<FitAddon | null>(null)

  const [status, setStatus] = useState<TerminalStatus>('connecting')
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  const reconnect = useCallback(() => {
    setError(null)
    setAttempt((value) => value + 1)
  }, [])

  useEffect(() => {
    const host = hostRef.current
    if (!host) return

    const term = new Terminal({
      fontSize: 12,
      fontFamily: '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
      lineHeight: 1.25,
      cursorBlink: true,
      scrollback: 2000,
      // 后端已经输出 \r\n，convertEol 再补一次会让提示符阶梯状错位
      convertEol: false,
      theme: {
        background: '#071722',
        foreground: '#c7dbe8',
        cursor: '#7cc4ff',
        selectionBackground: '#1d3d52',
        black: '#0a1d2c',
        brightBlack: '#46657a',
        red: '#e08b8b',
        green: '#7ec699',
        yellow: '#e2c08d',
        blue: '#7cc4ff',
        magenta: '#c9a0dc',
        cyan: '#6fc7c7',
        white: '#c7dbe8',
      },
    })
    const fit = new FitAddon()
    term.loadAddon(fit)
    term.open(host)
    fit.fit()
    termRef.current = term
    fitRef.current = fit

    let disposed = false
    let retried = false

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const base =
      (import.meta.env.VITE_WS_BASE as string | undefined)?.replace(/\/+$/, '') ??
      `${protocol}//${window.location.host}/lyra-cloud/ws`

    const params = new URLSearchParams()
    if (container) params.set('container', container)
    if (command) params.set('command', command)
    params.set('cols', String(term.cols))
    params.set('rows', String(term.rows))
    if (retried) {
      const token = currentToken()
      if (token) params.set('token', token)
    }
    const url = `${base}/pods/${encodeURIComponent(namespace)}/${encodeURIComponent(pod)}/exec?${params}`

    let socket: WebSocket
    try {
      socket = new WebSocket(url)
    } catch (e) {
      setStatus('error')
      setError(e instanceof Error ? e.message : '无法建立终端连接')
      return
    }
    setStatus('connecting')

    socket.onopen = () => {
      // 注意：这里不置为「已连接」。握手成功只代表 WS 通了，
      // 服务端还在等 kubelet 把 exec 通道升级完（个别 Pod 会等十几秒），
      // 真正可用以收到 ready 帧为准。
      setError(null)
    }

    socket.onmessage = (event) => {
      if (disposed) return
      let frame: ServerFrame
      try {
        frame = JSON.parse(String(event.data)) as ServerFrame
      } catch {
        return
      }
      switch (frame.type) {
        case 'ready':
          setStatus('live')
          term.writeln(`\x1b[2m# 已连接 ${frame.container ?? container ?? ''}，执行 ${frame.command ?? '/bin/sh'}\x1b[0m`)
          break
        case 'stdout':
          if (frame.data) term.write(frame.data)
          break
        case 'exit':
          // -1 表示服务端未能拿到退出码（通道被断开、Pod 被删除等）
          term.writeln(
            frame.code != null && frame.code >= 0
              ? `\r\n\x1b[2m# 进程已退出（code ${frame.code}）\x1b[0m`
              : '\r\n\x1b[2m# 会话已结束\x1b[0m',
          )
          setStatus('closed')
          break
        case 'error':
          term.writeln(`\r\n\x1b[31m# ${frame.message ?? '终端异常'}\x1b[0m`)
          setError(frame.message ?? '终端异常')
          setStatus('error')
          break
      }
    }

    socket.onclose = (event) => {
      if (disposed) return
      // 握手被拒（多半是 Cookie 过期）时浏览器只给 1006，带令牌再试一次
      if (!retried && (event.code === 1006 || event.code === 4401)) {
        retried = true
        setAttempt((value) => value + 1)
        return
      }
      if (event.code === 4404) {
        term.writeln(`\r\n\x1b[31m# ${event.reason || 'Pod 不存在或已被删除'}\x1b[0m`)
        setError(event.reason || 'Pod 不存在或已被删除')
        setStatus('error')
        return
      }
      if (event.code === 1000) {
        setStatus('closed')
        return
      }
      setStatus('error')
      setError(event.reason || '终端连接已断开')
    }

    // 直接用本轮的 socket，而不是 ref：StrictMode 下 effect 会跑两次，
    // 旧 socket 的异步 onclose 会把 ref 清空，之后的按键就全被丢掉了
    const dataSubscription = term.onData((data) => {
      if (!disposed && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: 'stdin', data }))
      }
    })

    const resizeSubscription = term.onResize(({ cols, rows }) => {
      if (!disposed && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: 'resize', cols, rows }))
      }
    })

    const observer = new ResizeObserver(() => {
      try {
        fit.fit()
      } catch {
        // 容器尺寸为 0 时 fit 会抛错（抽屉关闭动画期间），忽略即可
      }
    })
    observer.observe(host)

    return () => {
      disposed = true
      observer.disconnect()
      dataSubscription.dispose()
      resizeSubscription.dispose()
      socket.close(1000, 'unmount')
      term.dispose()
      termRef.current = null
      fitRef.current = null
    }
  }, [namespace, pod, container, command, attempt])

  // 抽屉动画结束后尺寸才稳定，这里补一次 fit，避免首屏按 80x24 折行
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        fitRef.current?.fit()
      } catch {
        // 同上
      }
    }, 120)
    return () => window.clearTimeout(timer)
  }, [attempt])

  const stateText: Record<TerminalStatus, string> = {
    connecting: '连接中',
    live: '已连接',
    closed: '已结束',
    error: '已断开',
  }
  const stateTone: Record<TerminalStatus, 'ok' | 'warn' | 'bad' | 'idle'> = {
    connecting: 'warn',
    live: 'ok',
    closed: 'idle',
    error: 'bad',
  }

  return (
    <div>
      <div className="mb-2 flex items-center justify-between text-[11px] text-mute">
        <span className="inline-flex items-center gap-1.5">
          <StatusDot tone={stateTone[status]} pulse={status === 'live'} />
          {stateText[status]}
          {error && <span className="text-[#e08b8b]">· {error}</span>}
        </span>
        {(status === 'error' || status === 'closed') && (
          <Button size="sm" variant="ghost" onClick={reconnect}>
            <RefreshCw size={12} /> 重连
          </Button>
        )}
      </div>
      <div
        ref={hostRef}
        className="h-[calc(70vh)] w-full overflow-hidden border border-line bg-[#071722] p-1.5"
      />
    </div>
  )
}
