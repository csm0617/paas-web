import { FitAddon } from '@xterm/addon-fit'
import { Terminal } from '@xterm/xterm'
import { KeyRound, Loader2, RotateCw, Server, SquareTerminal, X } from 'lucide-react'
import SockJS from 'sockjs-client'
import { useEffect, useRef, useState } from 'react'
import { api, errorMessage } from '@/lib/api'
import type { NodeTerminalInfo } from '@/types'
import { Button, Tip } from '@/components/ui'
import { toast } from '@/stores/toast'
import { cn } from '@/lib/utils'

const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) || '/api/gaop'
const ROWS = 30
const COLS = 80

type ConnState = 'idle' | 'connecting' | 'open' | 'closed' | 'error'

const stateLabel: Record<ConnState, string> = {
  idle: '等待凭据',
  connecting: '连接中',
  open: '已连接',
  closed: '已断开',
  error: '连接失败',
}

export function NodeTerminalModal({
  open,
  host,
  nodeName,
  onClose,
}: {
  open: boolean
  host: string
  nodeName: string
  onClose: () => void
}) {
  const [username, setUsername] = useState('root')
  const [password, setPassword] = useState('')
  const [hostInput, setHostInput] = useState(host)
  const [port, setPort] = useState('22')
  const [testing, setTesting] = useState(false)
  const [info, setInfo] = useState<NodeTerminalInfo | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [conn, setConn] = useState<ConnState>('idle')
  const [attempt, setAttempt] = useState(0)
  const termHostRef = useRef<HTMLDivElement | null>(null)
  const termRef = useRef<Terminal | null>(null)

  useEffect(() => {
    if (!open) return
    setInfo(null)
    setError(null)
    setConn('idle')
    setPassword('')
    setUsername('root')
    setHostInput(host)
    setPort('22')
    setAttempt(0)
  }, [open, host])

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

  useEffect(() => {
    if (!open || !info || !termHostRef.current) return
    const hostEl = termHostRef.current
    const term = new Terminal({
      fontSize: 12.5,
      fontFamily: '"IBM Plex Mono", "SFMono-Regular", Menlo, monospace',
      lineHeight: 1.3,
      scrollback: 5000,
      convertEol: true,
      cursorBlink: true,
      cursorStyle: 'underline',
      theme: {
        background: '#0d1012',
        foreground: '#d9d5c9',
        cursor: '#d8401d',
        cursorAccent: '#0d1012',
        selectionBackground: 'rgba(216,64,29,0.35)',
        black: '#14171a',
        red: '#e2481e',
        green: '#4aa880',
        yellow: '#d0a033',
        blue: '#6b93b3',
        magenta: '#b07aa1',
        cyan: '#5aa9a3',
        white: '#e6e1d5',
        brightBlack: '#6b7275',
        brightRed: '#ff6b45',
        brightGreen: '#6fc79c',
        brightYellow: '#e7bd5f',
        brightBlue: '#8db4d2',
        brightMagenta: '#c99bb9',
        brightCyan: '#7fc7c1',
        brightWhite: '#fffaf0',
      },
    })
    const fit = new FitAddon()
    term.loadAddon(fit)
    term.open(hostEl)
    try {
      fit.fit()
    } catch {
      /* ignore */
    }
    termRef.current = term
    term.writeln('\x1b[38;5;241mMSOP NODE SSH CONSOLE\x1b[0m')
    term.writeln(`\x1b[38;5;241mnode=${nodeName}  host=${hostInput}:${port}  user=${username}\x1b[0m`)
    term.writeln('')

    let socket: InstanceType<typeof SockJS> | null = null
    let disposed = false
    const sendResize = () => {
      if (socket && socket.readyState === 1) {
        socket.send(JSON.stringify({ type: 'resize', rows: Math.min(term.rows, ROWS), cols: Math.min(term.cols, COLS) }))
      }
    }
    const dataSub = term.onData((data) => {
      if (socket && socket.readyState === 1) socket.send(data)
    })
    const observer = new ResizeObserver(() => {
      try {
        fit.fit()
        sendResize()
      } catch {
        /* ignore */
      }
    })
    observer.observe(hostEl)

    const timer = window.setTimeout(() => {
      if (disposed) return
      try {
        const separator = info.websocketPath.includes('?') ? '&' : '?'
        socket = new SockJS(
          `${API_BASE}${info.websocketPath}${separator}host=${encodeURIComponent(hostInput)}&port=${encodeURIComponent(port)}&rows=${ROWS}&cols=${COLS}`,
        )
      } catch (err) {
        setConn('error')
        setError(errorMessage(err))
        return
      }
      setConn('connecting')
      socket.onopen = () => {
        setConn('open')
        setError(null)
        term.focus()
        window.setTimeout(sendResize, 250)
      }
      socket.onmessage = (event: MessageEvent) => {
        if (typeof event.data === 'string') term.write(event.data)
      }
      socket.onclose = () => {
        setConn('closed')
        term.write('\r\n\x1b[31m[ssh session closed]\x1b[0m\r\n')
      }
      socket.onerror = () => {
        setConn('error')
        setError('SSH 终端连接失败，请检查凭据或网络。')
        term.write('\r\n\x1b[31m[ssh connection failed]\x1b[0m\r\n')
      }
    }, 300)

    return () => {
      disposed = true
      window.clearTimeout(timer)
      dataSub.dispose()
      observer.disconnect()
      try {
        socket?.close()
      } catch {
        /* ignore */
      }
      term.dispose()
      termRef.current = null
    }
  }, [open, info, attempt, hostInput, port, nodeName, username])

  async function testConnection() {
    setTesting(true)
    try {
      const result = await api.get<{ connect?: boolean; hostname?: string }>('/v1/pub/testConnect', {
        ip: hostInput.trim(),
        port: Number(port) || 22,
      })
      if (result?.connect) {
        toast.success('连接成功', result.hostname ? `目标主机：${result.hostname}` : undefined)
      } else {
        toast.error('连接测试失败', '目标节点不可达，请检查 IP 与 SSH 服务')
      }
    } catch (err) {
      toast.error('连接测试失败', errorMessage(err))
    } finally {
      setTesting(false)
    }
  }

  async function connect(reset = true) {
    if (!hostInput.trim()) {
      setError('请输入主机地址')
      return
    }
    if (!username.trim() || !password) {
      setError('请输入 SSH 用户名与密码')
      return
    }
    setLoading(true)
    setError(null)
    setConn('connecting')
    try {
      const result = await api.post<NodeTerminalInfo>('/v1/pub/node/terminal', {
        host: hostInput.trim(),
        port: Number(port) || 22,
        username: username.trim(),
        password,
      })
      if (reset) setAttempt(0)
      setInfo(result)
      setAttempt((value) => value + 1)
    } catch (err) {
      setConn('error')
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/55 p-0 backdrop-blur-[3px] lg:p-5">
      <div className="flex h-full w-full max-w-[1180px] flex-col border border-line-strong bg-paper shadow-[0_30px_80px_rgba(0,0,0,0.45)] lg:h-[min(88vh,860px)]">
        <header className="flex h-14 flex-none items-center gap-3 border-b border-line bg-paper-2 px-4">
          <div className="flex h-8 w-8 items-center justify-center border border-signal/50 text-signal">
            <Server size={15} />
          </div>
          <div className="min-w-0">
            <div className="font-mono text-[12px] tracking-[0.24em] text-mute">NODE SSH CONSOLE / SOCKJS</div>
            <div className="flex items-baseline gap-2">
              <span className="truncate text-[14px] font-medium text-ink">{nodeName}</span>
              <span className="mono truncate text-[12px] text-ink-3">{hostInput || '手动连接'} / {username}</span>
            </div>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <div className="flex h-8 items-center gap-2 border border-line px-2.5">
              <span
                className={cn(
                  'h-1.5 w-1.5',
                  conn === 'open' ? 'bg-[#3fa87a]' : conn === 'connecting' ? 'bg-[#d29a1c]' : conn === 'error' ? 'bg-signal' : 'bg-[#6b7275]',
                )}
              />
              <span className="font-mono text-[12px] tracking-[0.14em] text-ink-2">{stateLabel[conn]}</span>
            </div>
            <Tip content="重新获取 ticket 并连接">
              <button
                onClick={() => connect(false)}
                disabled={loading || !info}
                className="flex h-8 w-8 items-center justify-center border border-line text-ink-3 transition-colors hover:border-signal hover:text-signal disabled:opacity-40"
              >
                <RotateCw size={13} />
              </button>
            </Tip>
            <button
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center border border-line text-ink-3 transition-colors hover:border-signal hover:bg-signal hover:text-white"
              title="关闭"
            >
              <X size={14} />
            </button>
          </div>
        </header>

        {!info ? (
          <div className="flex flex-1 items-center justify-center px-6">
            <div className="w-full max-w-[520px] border border-line-strong bg-paper-2 shadow-[0_18px_50px_rgba(0,0,0,0.35)]">
              <div className="flex h-9 items-center justify-between border-b border-line bg-head px-3">
                <span className="w-6" />
                <span className="text-[13px] tracking-[0.08em] text-ink">终端登录</span>
                <button
                  onClick={onClose}
                  className="flex h-6 w-6 items-center justify-center text-ink-3 transition-colors hover:text-ink"
                  aria-label="关闭"
                >
                  <X size={12} />
                </button>
              </div>
              <div className="space-y-3.5 px-7 py-6">
                <div className="flex items-center gap-3">
                  <label className="w-[76px] flex-none text-right text-[13px] text-ink-2">账号：</label>
                  <input
                    className="field flex-1 font-mono"
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    autoFocus
                  />
                </div>
                <div className="flex items-center gap-3">
                  <label className="w-[76px] flex-none text-right text-[13px] text-ink-2">密码：</label>
                  <input
                    className="field flex-1"
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') connect()
                    }}
                  />
                </div>
                <div className="flex items-center gap-3">
                  <label className="w-[76px] flex-none text-right text-[13px] text-ink-2">
                    <span className="mr-0.5 text-danger">*</span>主机IP：
                  </label>
                  <input
                    className="field flex-1 font-mono"
                    value={hostInput}
                    onChange={(event) => setHostInput(event.target.value)}
                    placeholder="主机 IP 或域名"
                  />
                  <Button size="sm" className="flex-none" loading={testing} onClick={testConnection}>
                    连接测试
                  </Button>
                </div>
                <div className="flex items-center gap-3">
                  <label className="w-[76px] flex-none text-right text-[13px] text-ink-2">SSH 端口</label>
                  <input
                    className="field w-[110px] flex-none font-mono"
                    value={port}
                    onChange={(event) => setPort(event.target.value.replace(/[^0-9]/g, ''))}
                    placeholder="22"
                  />
                </div>
                {error && (
                  <div className="border-l-2 border-danger bg-danger/10 px-3 py-2 text-[12px] leading-relaxed text-danger">
                    {error}
                  </div>
                )}
                <div className="flex justify-end gap-2 pt-1">
                  <Button size="sm" onClick={onClose}>
                    取消
                  </Button>
                  <Button size="sm" variant="signal" loading={loading} onClick={() => connect()}>
                    确定
                  </Button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="relative min-h-0 flex-1">
            <div ref={termHostRef} className="console-term h-full w-full" />
            {loading && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/50">
                <div className="flex items-center gap-2 border border-line bg-paper-2 px-3 py-2">
                  <Loader2 size={12} className="animate-spin text-[#d29a1c]" />
                  <span className="font-mono text-[12px] tracking-[0.16em] text-ink-2">REQUESTING TICKET…</span>
                </div>
              </div>
            )}
            {conn === 'closed' && !loading && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/50">
                <div className="flex items-center gap-2 border border-line bg-paper-2 px-3 py-2">
                  <span className="h-1.5 w-1.5 bg-signal" />
                  <span className="font-mono text-[12px] tracking-[0.16em] text-ink-2">SSH SESSION CLOSED</span>
                  <button onClick={() => connect(false)} className="mono ml-2 text-[12px] tracking-widest text-signal hover:underline">
                    RECONNECT
                  </button>
                </div>
              </div>
            )}
            {conn === 'error' && error && (
              <div className="absolute bottom-2 left-2 right-2 border border-danger/40 bg-danger/10 px-3 py-2 text-[12px] text-danger">
                {error}
              </div>
            )}
          </div>
        )}

        <footer className="flex h-7 flex-none items-center gap-3 border-t border-line bg-paper-2 px-4 font-mono text-[12px] tracking-[0.14em] text-mute">
          <span className="flex items-center gap-1.5">
            <span className="h-1 w-1 bg-signal" />
            SOCKJS /node/exec
          </span>
          <span className="hidden sm:inline">HOST / {hostInput ? hostInput + ':' + port : '手动连接'}</span>
          <span className="hidden sm:inline">TTY / {COLS}×{ROWS}</span>
          <span className="ml-auto">ESC 关闭</span>
        </footer>
      </div>
    </div>
  )
}
