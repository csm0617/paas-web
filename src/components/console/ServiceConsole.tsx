import { useQuery } from '@tanstack/react-query'
import { FitAddon } from '@xterm/addon-fit'
import { Terminal } from '@xterm/xterm'
import { ChevronDown, Maximize2, Minimize2, Pause, Play, RotateCw, X } from 'lucide-react'
import SockJS from 'sockjs-client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { api, errorMessage } from '@/lib/api'
import { getToken } from '@/stores/auth'
import type { PodInfoItem, ServiceItem } from '@/types'
import { Select } from '@/components/ui'
import { cn } from '@/lib/utils'

const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) || '/api/gaop'

type ConsoleMode = 'history' | 'logs' | 'terminal'
type ConnState = 'idle' | 'connecting' | 'open' | 'closed' | 'error'
type SockJsClient = InstanceType<typeof SockJS>

const ANSI_RE = /\u001b(?:[@-Z\\-_]|\[[0-?]*[ -/]*[@-~])/g

/* The gateway exec endpoint rejects oversized PTYs; clamp to a safe 80x30. */
const EXEC_COLS = 80
const EXEC_ROWS = 30

function stripAnsi(value: string) {
  return value.replace(ANSI_RE, '')
}

function appendCapped(current: string, chunk: string) {
  const next = current + chunk
  return next.length > 900_000 ? next.slice(next.length - 700_000) : next
}

function StateDot({ state }: { state: ConnState }) {
  const tone =
    state === 'open'
      ? 'bg-[#3fa87a]'
      : state === 'connecting'
        ? 'bg-[#d29a1c]'
        : state === 'error'
          ? 'bg-signal'
          : 'bg-[#6b7275]'
  return (
    <span className="relative flex h-2 w-2 flex-none">
      <span className={cn('absolute inline-flex h-full w-full opacity-40', tone, state !== 'idle' && 'animate-ping')} />
      <span className={cn('relative inline-flex h-2 w-2', tone)} />
    </span>
  )
}

export interface ServiceConsoleProps {
  open: boolean
  serviceName: string
  initialMode?: ConsoleMode
  onClose: () => void
  podOverride?: string
  namespaceOverride?: string
  containerOverride?: string
  /** 厂商 .ant-modal 高度（含 24px 底部外边距）：应用服务日志 710，系统服务日志 510；终端固定 666（可见卡片 = height - 24） */
  height?: number
}

export function ServiceConsole({
  open,
  serviceName,
  initialMode = 'logs',
  onClose,
  podOverride,
  namespaceOverride,
  containerOverride,
  height = 710,
}: ServiceConsoleProps) {
  const [mode, setMode] = useState<ConsoleMode>(initialMode === 'terminal' ? 'terminal' : 'logs')
  const [pod, setPod] = useState('')
  const [container, setContainer] = useState('')
  const [conn, setConn] = useState<ConnState>('idle')
  const [reconnectKey, setReconnectKey] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [logText, setLogText] = useState('')
  const [paused, setPaused] = useState(false)
  const [atBottom, setAtBottom] = useState(true)
  const [maximized, setMaximized] = useState(false)

  const logRef = useRef<HTMLDivElement | null>(null)
  const logSocketRef = useRef<SockJsClient | null>(null)
  const termHostRef = useRef<HTMLDivElement | null>(null)
  const termRef = useRef<Terminal | null>(null)
  const termSocketRef = useRef<WebSocket | SockJsClient | null>(null)
  const atBottomRef = useRef(true)
  const pausedRef = useRef(false)
  const pendingRef = useRef('')
  const attemptRef = useRef(0)

  const podsQuery = useQuery({
    queryKey: ['console-pods', serviceName],
    queryFn: () => api.get<PodInfoItem[]>('/v1/pub/podInfo', { nameList: serviceName }),
    enabled: open && !!serviceName && !podOverride,
    refetchInterval: open && !podOverride ? 15_000 : false,
  })
  const detailQuery = useQuery({
    queryKey: ['console-service-detail', serviceName],
    queryFn: () => api.get<ServiceItem>(`/v1/service/${encodeURIComponent(serviceName)}`),
    enabled: open && !!serviceName && !podOverride,
    staleTime: 60_000,
  })

  const pods = useMemo(() => {
    if (podOverride) return [{ name: serviceName, podName: podOverride, status: 'RUNNING' } as PodInfoItem]
    const list = podsQuery.data ?? []
    const running = list.filter((item) => (item.status || '').toUpperCase() === 'RUNNING')
    return running.length ? running : list
  }, [podsQuery.data, podOverride, serviceName])

  const namespace =
    namespaceOverride ||
    detailQuery.data?.deployment?.metadata?.namespace ||
    detailQuery.data?.service?.metadata?.namespace ||
    'gaop-namespace'

  const containers = useMemo(() => {
    if (containerOverride) return [containerOverride]
    const names = new Set<string>()
    const spec = detailQuery.data?.deployment?.spec?.template?.spec
    const declared = (spec as { containers?: Array<{ name: string }> } | undefined)?.containers ?? []
    declared.forEach((item) => names.add(item.name))
    if (names.size === 0 && serviceName) names.add(serviceName)
    return Array.from(names)
  }, [detailQuery.data, serviceName, containerOverride])

  /* reset on service / open */
  useEffect(() => {
    if (!open) return
    setMode(initialMode === 'terminal' ? 'terminal' : 'logs')
    setPod('')
    setContainer('')
    setLogText('')
    setError(null)
    attemptRef.current = 0
    setConn('idle')
    atBottomRef.current = true
    setAtBottom(true)
    pausedRef.current = false
    pendingRef.current = ''
    setPaused(false)
  }, [open, serviceName, initialMode])

  /* auto-select pod */
  useEffect(() => {
    if (!open) return
    if (!pod && pods.length) {
      setPod(pods[0].podName)
      return
    }
    if (pod && pods.length && !pods.some((item) => item.podName === pod)) {
      setPod(pods[0].podName)
    }
  }, [open, pods, pod])

  /* auto-select container */
  useEffect(() => {
    if (!open || containers.length === 0) return
    if (!container || !containers.includes(container)) setContainer(containers[0])
  }, [open, containers, container])

  /* live logs socket */
  useEffect(() => {
    if (!open || mode !== 'logs' || !pod || !container) return
    setError(null)
    setConn('connecting')
    let socket: SockJsClient | null = null
    let disposed = false
    const timer = window.setTimeout(() => {
      if (disposed) return
      try {
        socket = new SockJS(
          `${API_BASE}/logs?pod=${encodeURIComponent(pod)}&container=${encodeURIComponent(container)}&namespace=${encodeURIComponent(namespace)}`,
        )
      } catch (err) {
        setConn('error')
        setError(errorMessage(err))
        return
      }
      logSocketRef.current = socket
      socket.onopen = () => {
        setConn('open')
        setError(null)
      }
      socket.onmessage = async (event: MessageEvent) => {
        let raw: unknown = event.data
        if (raw instanceof Blob) raw = await raw.text()
        else if (raw instanceof ArrayBuffer) raw = new TextDecoder().decode(raw)
        if (disposed) return
        const chunk = typeof raw === 'string' ? stripAnsi(raw) : ''
        if (!chunk) return
        if (pausedRef.current) {
          pendingRef.current = appendCapped(pendingRef.current, chunk)
          return
        }
        setLogText((prev) => appendCapped(prev, chunk))
      }
      socket.onclose = () => setConn((prev) => (prev === 'error' ? 'error' : 'closed'))
      socket.onerror = () => {
        setConn('error')
        setError('实时日志连接失败')
      }
    }, 500)
    return () => {
      disposed = true
      window.clearTimeout(timer)
      try {
        socket?.close()
      } catch {
        /* ignore */
      }
      if (logSocketRef.current === socket) logSocketRef.current = null
    }
  }, [open, mode, pod, container, namespace, reconnectKey])

  /* terminal */
  useEffect(() => {
    if (!open || mode !== 'terminal' || !pod || !termHostRef.current) return
    const host = termHostRef.current
    const term = new Terminal({
      fontSize: 15,
      fontFamily: 'courier-new, courier, monospace',
      lineHeight: 1,
      scrollback: 5000,
      convertEol: true,
      cursorBlink: true,
      cursorStyle: 'underline',
      theme: {
        background: '#000000',
        foreground: '#ffffff',
        cursor: '#ffffff',
        cursorAccent: '#000000',
        selectionBackground: 'rgba(255,255,255,0.3)',
      },
    })
    const fit = new FitAddon()
    term.loadAddon(fit)
    term.open(host)
    try {
      fit.fit()
    } catch {
      /* ignore */
    }
    termRef.current = term
    setError(null)
    setConn('connecting')

    let socket: WebSocket | SockJsClient | null = null
    let transport: 'native' | 'vendor' | null = null
    let disposed = false
    let gotShell = false
    let fallbackStarted = false

    const currentSocket = () => socket
    const sendResize = () => {
      const current = currentSocket()
      if (!current || current.readyState !== 1) return
      const payload = JSON.stringify({
        type: 'resize',
        rows: Math.min(term.rows, EXEC_ROWS),
        cols: Math.min(term.cols, EXEC_COLS),
      })
      current.send(payload)
    }
    const sendInput = (data: string) => {
      const current = currentSocket()
      if (!current || current.readyState !== 1) return
      if (transport === 'native') {
        current.send(JSON.stringify({ type: 'stdin', data }))
      } else {
        current.send(data)
      }
    }
    const dataSub = term.onData(sendInput)
    const observer = new ResizeObserver(() => {
      try {
        fit.fit()
        sendResize()
      } catch {
        /* ignore */
      }
    })
    observer.observe(host)

    const failTerminal = () => {
      setConn('closed')
      setError('目标镜像不包含 bash，且平台 exec 未回退到 sh；请更换含 bash 的镜像或联系管理员。')
      term.write('\r\n\x1b[31m[no bash in image / sh fallback unavailable]\x1b[0m\r\n')
    }

    /* 克隆后端使用 /lyra-cloud/ws/pods/:ns/:pod/exec；连不上时回退到厂商 /exec。 */
    const connectVendor = () => {
      if (disposed || fallbackStarted) return
      fallbackStarted = true
      transport = 'vendor'
      setConn('connecting')
      const previous = socket
      if (previous) {
        try {
          previous.close()
        } catch {
          /* ignore */
        }
      }
      try {
        const rows = Math.min(term.rows, EXEC_ROWS)
        const cols = Math.min(term.cols, EXEC_COLS)
        const vendor = new SockJS(`${API_BASE}/exec?pod=${encodeURIComponent(pod)}&rows=${rows}&cols=${cols}`)
        socket = vendor
        termSocketRef.current = vendor
        vendor.onopen = () => {
          setConn('open')
          setError(null)
          term.focus()
          window.setTimeout(sendResize, 250)
        }
        vendor.onmessage = (event: MessageEvent) => {
          if (typeof event.data !== 'string') return
          if (!/bash.*not found|连接 Pod 终端失败|无法打开终端/.test(event.data)) {
            if (event.data.trim()) gotShell = true
            term.write(event.data)
            return
          }
          term.write(event.data)
          setError('目标镜像不包含 bash，正在重建 exec 会话并尝试 sh…')
        }
        vendor.onclose = () => {
          if (disposed || transport !== 'vendor') return
          if (gotShell) {
            setConn('closed')
            term.write('\r\n\x1b[31m[connection closed]\x1b[0m\r\n')
            return
          }
          if (attemptRef.current < 2) {
            attemptRef.current += 1
            term.write(`\r\n\x1b[33m[exec init failed, retry ${attemptRef.current}/2]\x1b[0m\r\n`)
            window.setTimeout(() => {
              if (!disposed) setReconnectKey((key) => key + 1)
            }, 900)
            return
          }
          failTerminal()
        }
        vendor.onerror = () => {
          if (transport !== 'vendor') return
          setConn('error')
          setError('连接终端异常,请尝试重新连接')
          term.write('\r\n\x1b[31m[connection failed]\x1b[0m\r\n')
        }
      } catch (err) {
        setConn('error')
        setError(errorMessage(err))
      }
    }

    const connectNative = () => {
      if (disposed) return
      transport = 'native'
      const rows = Math.min(term.rows, EXEC_ROWS)
      const cols = Math.min(term.cols, EXEC_COLS)
      const scheme = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      const token = getToken() || ''
      let native: WebSocket
      try {
        native = new WebSocket(
          `${scheme}//${window.location.host}/lyra-cloud/ws/pods/${encodeURIComponent(namespace)}/${encodeURIComponent(pod)}/exec?cols=${cols}&rows=${rows}&token=${encodeURIComponent(token)}`,
        )
      } catch {
        connectVendor()
        return
      }
      socket = native
      termSocketRef.current = native
      native.onopen = () => {
        setConn('open')
        setError(null)
        term.focus()
        window.setTimeout(sendResize, 250)
      }
      native.onmessage = (event: MessageEvent) => {
        if (typeof event.data !== 'string') return
        let frame: { type?: string; data?: string; message?: string; code?: number }
        try {
          frame = JSON.parse(event.data) as typeof frame
        } catch {
          if (event.data.trim()) gotShell = true
          term.write(event.data)
          return
        }
        switch (frame.type) {
          case 'ready':
            gotShell = true
            setConn('open')
            break
          case 'stdout':
            gotShell = true
            if (frame.data) term.write(frame.data)
            break
          case 'exit':
            setConn('closed')
            term.write(`\r\n\x1b[31m[process exited (${frame.code ?? 0})]\x1b[0m\r\n`)
            break
          case 'error':
            setConn('error')
            setError(frame.message || '终端异常')
            term.write(`\r\n\x1b[31m[${frame.message || 'terminal error'}]\x1b[0m\r\n`)
            break
          default:
            break
        }
      }
      native.onclose = () => {
        if (disposed || transport !== 'native') return
        if (!gotShell) {
          connectVendor()
          return
        }
        setConn('closed')
        term.write('\r\n\x1b[31m[connection closed]\x1b[0m\r\n')
      }
      native.onerror = () => {
        /* onclose 统一处理：先尝试厂商兼容端点 */
      }
    }

    /* The gateway may keep the previous exec session briefly; delay avoids a race. */
    const connectTimer = window.setTimeout(connectNative, 700)

    return () => {
      disposed = true
      window.clearTimeout(connectTimer)
      dataSub.dispose()
      observer.disconnect()
      try {
        socket?.close()
      } catch {
        /* ignore */
      }
      if (termSocketRef.current === socket) termSocketRef.current = null
      term.dispose()
      termRef.current = null
    }
  }, [open, mode, pod, namespace, reconnectKey])

  /* keep the view pinned to the newest line while the user is at the bottom */
  useEffect(() => {
    const el = logRef.current
    if (!el) return
    if (atBottomRef.current) el.scrollTop = el.scrollHeight
  }, [logText])

  /* body lock / esc */
  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  const displayLines = useMemo(() => {
    if (!logText) return [] as string[]
    const lines = logText.split('\n')
    return lines.length > 5000 ? lines.slice(lines.length - 5000) : lines
  }, [logText])

  if (!open) return null

  const reconnect = () => {
    attemptRef.current = 0
    setConn('connecting')
    setError(null)
    setReconnectKey((key) => key + 1)
  }

  const onLogScroll = () => {
    const el = logRef.current
    if (!el) return
    const bottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 8
    atBottomRef.current = bottom
    setAtBottom(bottom)
  }

  const scrollToBottom = () => {
    const el = logRef.current
    if (!el) return
    el.scrollTop = el.scrollHeight
    atBottomRef.current = true
    setAtBottom(true)
  }

  /* 与厂商一致：底部时暂停/继续接收，向上滚动时回到底部 */
  const togglePause = () => {
    if (pausedRef.current) {
      pausedRef.current = false
      setPaused(false)
      if (pendingRef.current) {
        const buffered = pendingRef.current
        pendingRef.current = ''
        setLogText((cur) => appendCapped(cur, buffered))
      }
      return
    }
    pausedRef.current = true
    setPaused(true)
  }

  /* 终端登录固定 1200×666；实时日志为厂商 .ant-modal-content 高度（710/510 减去 24px 外边距） */
  const isTerminal = mode === 'terminal'
  const isSystemLogs = !isTerminal && height === 510
  const singleSelect = isTerminal || isSystemLogs
  const cardHeight = isTerminal ? 666 : Math.max(height - 24, 320)
  const reconnectDisabled = conn === 'open' || conn === 'connecting'

  return (
    <div className="fixed inset-0 z-[95] flex justify-center overflow-y-auto bg-[#090b0d]/70" role="dialog" aria-modal="true">
      <div
        className={cn(
          'console-log relative flex flex-col overflow-hidden rounded-[2px] border-2 border-line-strong bg-[#1f1f1f] shadow-[0_30px_80px_rgba(0,0,0,0.55)]',
          maximized
            ? 'h-full w-full max-w-none'
            : 'mb-10 mt-[100px] w-[calc(100vw_-_32px)] max-w-[1200px] flex-none',
        )}
        style={maximized ? undefined : { height: cardHeight }}
      >
        <button
          type="button"
          onClick={onClose}
          className="console-close absolute right-0 top-0 z-10 flex h-8 w-8 items-center justify-center"
          title="关闭"
        >
          <X size={16} />
        </button>

        <div className="flex min-h-0 flex-1 flex-col bg-paper p-5">
          {/* 头部表单行：与厂商 antd 弹窗一致（42px 高、控件顶部对齐） */}
          <div className="flex h-[42px] flex-none items-start">
            {singleSelect ? (
              <>
                <span className="flex h-8 w-[58px] shrink-0 items-center pr-3 text-[14px] text-white/85">
                  {!isSystemLogs && <span className="mr-1 text-danger">*</span>}
                  {isSystemLogs ? '容器:' : '实例:'}
                </span>
                <Select
                  className="h-[30px] w-[409px] flex-none"
                  placeholder={isSystemLogs ? '无容器' : '无运行 Pod'}
                  value={isSystemLogs ? container : pod}
                  options={
                    isSystemLogs
                      ? containers.map((item) => ({ value: item, label: item }))
                      : pods.map((item) => ({ value: item.podName, label: item.podName }))
                  }
                  onChange={isSystemLogs ? setContainer : setPod}
                />
              </>
            ) : (
              <>
                <span className="flex h-8 w-[92px] shrink-0 items-center pr-3 text-[14px] text-white/85">
                  <span className="mr-1 text-danger">*</span>实例:
                </span>
                <Select
                  className="h-[30px] w-[277px] flex-none"
                  placeholder="无运行 Pod"
                  value={pod}
                  options={pods.map((item) => ({ value: item.podName, label: item.podName }))}
                  onChange={(value) => setPod(value)}
                />
                <span className="ml-6 flex h-8 w-[92px] shrink-0 items-center pr-3 text-[14px] text-white/85">
                  <span className="mr-1 text-danger">*</span>容器:
                </span>
                <Select
                  className="h-[30px] w-[277px] flex-none"
                  placeholder="无容器"
                  value={container}
                  options={containers.map((item) => ({ value: item, label: item }))}
                  onChange={(value) => setContainer(value)}
                />
              </>
            )}
            <button
              type="button"
              onClick={reconnect}
              disabled={reconnectDisabled}
              className="console-reconnect ml-6 flex h-8 w-[110px] flex-none items-center justify-center gap-1.5 rounded-[2px] text-[14px]"
            >
              <RotateCw size={14} />
              重新连接
            </button>
            {!isTerminal && (
              <button
                type="button"
                onClick={() => setMaximized((value) => !value)}
                className="console-fullscreen ml-[74px] flex h-8 w-[82px] flex-none items-center justify-center gap-1.5 rounded-[2px] text-[14px]"
                title={maximized ? '退出全屏' : '全屏'}
              >
                {maximized ? <Minimize2 size={14} /> : <Maximize2 size={14} />} 全屏
              </button>
            )}
          </div>

          {/* 日志 / 终端区域：与厂商 Monaco、xterm 一致 */}
          <div className="relative flex min-h-0 flex-1">
            {!isTerminal ? (
              <>
                <div
                  ref={logRef}
                  onScroll={onLogScroll}
                  className="log-scroll min-h-0 flex-1 overflow-auto bg-[#1e1e1e] font-mono text-[12px] leading-[18px] text-[#d4d4d4]"
                  style={{ fontFamily: 'Menlo, Monaco, "Courier New", monospace' }}
                >
                  {displayLines.map((line, index) => (
                    <div key={index} className="whitespace-pre">
                      <span className="inline-block w-[62px] select-none pr-3 text-right text-[12px] text-[#858585]">
                        {index + 1}
                      </span>
                      <span>{line || ' '}</span>
                    </div>
                  ))}
                </div>
                {conn === 'open' && (
                  <button
                    type="button"
                    aria-label={!atBottom ? '滚动到底部' : paused ? '继续接收日志' : '暂停接收日志'}
                    title={!atBottom ? '滚动到底部' : paused ? '继续' : '暂停'}
                    onClick={() => {
                      if (!atBottom) scrollToBottom()
                      else togglePause()
                    }}
                    className="absolute bottom-[15px] right-[30px] flex h-8 w-8 items-center justify-center rounded-full bg-signal text-white opacity-90 transition-opacity hover:opacity-100"
                  >
                    {!atBottom ? <ChevronDown size={16} /> : paused ? <Play size={16} /> : <Pause size={16} />}
                  </button>
                )}
                {error && (
                  <div className="pointer-events-none absolute bottom-2 left-2 max-w-[70%] truncate rounded-[2px] border border-[#a61d24] bg-[#2b0f12]/90 px-2 py-1 text-[12px] text-[#f2a6a6]">
                    {error}
                  </div>
                )}
              </>
            ) : (
              <div className="relative min-h-0 flex-1 bg-black">
                <div ref={termHostRef} className="console-term h-full w-full" />
                {conn !== 'open' && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#0d1012]/60">
                    <div className="flex items-center gap-2 border border-line bg-[#14181b] px-3 py-2">
                      <StateDot state={conn} />
                      <span className="font-mono text-[12px] tracking-[0.16em] text-ink-2">
                        {conn === 'connecting'
                          ? 'ESTABLISHING SHELL…'
                          : conn === 'error'
                            ? 'SHELL CONNECTION FAILED'
                            : 'SHELL DISCONNECTED'}
                      </span>
                      {(conn === 'error' || conn === 'closed') && (
                        <button
                          onClick={reconnect}
                          className="mono ml-2 text-[12px] tracking-widest text-signal hover:underline"
                        >
                          RECONNECT
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
