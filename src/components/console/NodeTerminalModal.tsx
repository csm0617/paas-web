import { FitAddon } from '@xterm/addon-fit'
import { Terminal } from '@xterm/xterm'
import { Loader2, Plus, Server, X } from 'lucide-react'
import SockJS from 'sockjs-client'
import { useEffect, useRef, useState } from 'react'
import { api, errorMessage } from '@/lib/api'
import type { NodeTerminalInfo } from '@/types'
import { Button } from '@/components/ui'
import { cn } from '@/lib/utils'
import { useTheme } from '@/stores/theme'

const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) || '/api/gaop'
const ROWS = 30
const COLS = 80

type ConnState = 'idle' | 'connecting' | 'open' | 'closed' | 'error'

const DARK_TERM_THEME = {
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
}

const LIGHT_TERM_THEME = {
  background: '#ffffff',
  foreground: '#1f2328',
  cursor: '#0b62c4',
  cursorAccent: '#ffffff',
  selectionBackground: 'rgba(11,98,196,0.18)',
  black: '#24292f',
  red: '#cf222e',
  green: '#1a7f37',
  yellow: '#9a6700',
  blue: '#0969da',
  magenta: '#8250df',
  cyan: '#1b7c83',
  white: '#6e7781',
  brightBlack: '#57606a',
  brightRed: '#d1242f',
  brightGreen: '#116329',
  brightYellow: '#7d4e00',
  brightBlue: '#0550ae',
  brightMagenta: '#6639ba',
  brightCyan: '#0f6f75',
  brightWhite: '#24292f',
}

const stateLabel: Record<ConnState, string> = {
  idle: '等待凭据',
  connecting: '连接中',
  open: '已连接',
  closed: '已断开',
  error: '连接失败',
}

let seq = 0

function nextTabId() {
  seq += 1
  return 't-' + seq + '-' + Math.random().toString(36).slice(2, 6)
}

/* ------------------------------------------------------------------ */
/* 单个终端页：未连接时显示登录表单，连接后展示 xterm                    */
/* ------------------------------------------------------------------ */
function TerminalPane({
  host,
  nodeName,
  active,
  onMeta,
  onCloseTab,
}: {
  host: string
  nodeName: string
  active: boolean
  onMeta: (meta: { host: string; port: string; username: string; conn: ConnState; ready: boolean }) => void
  onCloseTab: () => void
}) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [hostInput, setHostInput] = useState(host)
  const [port, setPort] = useState('')
  const [info, setInfo] = useState<NodeTerminalInfo | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [conn, setConn] = useState<ConnState>('idle')
  const [attempt, setAttempt] = useState(0)
  const { mode } = useTheme()
  const termHostRef = useRef<HTMLDivElement | null>(null)
  const termRef = useRef<Terminal | null>(null)
  const fitRef = useRef<FitAddon | null>(null)

  useEffect(() => {
    onMeta({ host: hostInput, port: port || '22', username: username || 'root', conn, ready: info !== null })
  }, [hostInput, port, username, conn, info, onMeta])

  useEffect(() => {
    if (!info || !termHostRef.current) return
    const hostEl = termHostRef.current
    const term = new Terminal({
      fontSize: 12.5,
      fontFamily: '"IBM Plex Mono", "SFMono-Regular", Menlo, monospace',
      lineHeight: 1.3,
      scrollback: 5000,
      convertEol: true,
      cursorBlink: true,
      cursorStyle: 'underline',
      theme: mode === 'dark' ? DARK_TERM_THEME : LIGHT_TERM_THEME,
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
    fitRef.current = fit
    term.writeln('\x1b[38;5;241mMSOP NODE SSH CONSOLE\x1b[0m')
    term.writeln(`\x1b[38;5;241mnode=${nodeName || '-'}  host=${hostInput}:${port || '22'}  user=${username || 'root'}\x1b[0m`)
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
          `${API_BASE}${info.websocketPath}${separator}host=${encodeURIComponent(hostInput)}&port=${encodeURIComponent(port || '22')}&rows=${ROWS}&cols=${COLS}`,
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
        setError(`无法访问SSH服务器 ${hostInput}:${port}，请检查网络和路由`)
        term.write('\r\n\x1b[31m[ssh connection failed]\x1b[0m\r\n')
      }
    }, 300)

    return () => {
      disposed = true
      window.clearTimeout(timer)
      dataSub.dispose()
      observer.disconnect()
      try {
        if (socket && socket.readyState === 1) {
          socket.send(JSON.stringify({ type: 'close' }))
        }
        socket?.close()
      } catch {
        /* ignore */
      }
      term.dispose()
      termRef.current = null
      fitRef.current = null
    }
  }, [info, attempt, hostInput, port, nodeName, username, mode])

  useEffect(() => {
    if (!active) return
    const timer = window.setTimeout(() => {
      try {
        fitRef.current?.fit()
        termRef.current?.focus()
      } catch {
        /* ignore */
      }
    }, 80)
    return () => window.clearTimeout(timer)
  }, [active, info])

  async function connect(reset = true) {
    if (!hostInput.trim()) {
      setError('SSH主机不能为空')
      return
    }
    if (!password) {
      setError('SSH密码不能为空')
      return
    }
    setLoading(true)
    setError(null)
    setConn('connecting')
    try {
      const result = await api.post<NodeTerminalInfo>('/v1/pub/node/terminal', {
        host: hostInput.trim(),
        port: Number(port) || 22,
        username: username.trim() || 'root',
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

  return (
    <div className={cn('min-h-0 flex-1 flex-col overflow-hidden', active ? 'flex' : 'hidden')}>
      {!info ? (
        <div className="flex flex-1 items-center justify-center px-6">
          <div className="w-full max-w-[520px] border border-line-strong bg-paper-2 shadow-[0_18px_50px_rgba(0,0,0,0.35)]">
            <div className="flex h-9 items-center justify-between border-b border-line bg-head px-3">
              <span className="w-6" />
              <span className="text-[13px] tracking-[0.08em] text-ink">终端登录</span>
              <button
                onClick={onCloseTab}
                className="flex h-6 w-6 items-center justify-center text-ink-3 transition-colors hover:text-ink"
                aria-label="关闭终端页"
              >
                <X size={12} />
              </button>
            </div>
            <div className="space-y-3.5 px-7 py-6">
              <div className="flex items-center gap-3">
                <label className="w-[76px] flex-none text-right text-[13px] text-ink-2">
                  <span className="mr-0.5 text-danger">*</span>主机IP：
                </label>
                <input
                  className="field flex-1 font-mono"
                  value={hostInput}
                  onChange={(event) => setHostInput(event.target.value)}
                  placeholder="主机 IP 或域名"
                  autoFocus
                />
              </div>
              <div className="flex items-center gap-3">
                <label className="w-[76px] flex-none text-right text-[13px] text-ink-2">SSH 端口：</label>
                <input
                  className="field flex-1 font-mono"
                  value={port}
                  onChange={(event) => setPort(event.target.value.replace(/[^0-9]/g, ''))}
                  onBlur={() => setPort((value) => (value.trim() ? value : '22'))}
                  placeholder="22"
                />
              </div>
              <div className="flex items-center gap-3">
                <label className="w-[76px] flex-none text-right text-[13px] text-ink-2">账号：</label>
                <input
                  className="field flex-1 font-mono"
                  value={username}
                  placeholder="root"
                  onChange={(event) => setUsername(event.target.value)}
                  onBlur={() => setUsername((value) => (value.trim() ? value : 'root'))}
                />
              </div>
              <div className="flex items-center gap-3">
                <label className="w-[76px] flex-none text-right text-[13px] text-ink-2">密码：</label>
                <input
                  className="field flex-1"
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  onFocus={() => {
                    setUsername((value) => (value.trim() ? value : 'root'))
                    setPort((value) => (value.trim() ? value : '22'))
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') connect()
                  }}
                />
              </div>
              {error && (
                <div className="border-l-2 border-danger bg-danger/10 px-3 py-2 text-[12px] leading-relaxed text-danger">
                  {error}
                </div>
              )}
              <div className="flex justify-end gap-2 pt-1">
                <Button size="sm" onClick={onCloseTab}>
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
          <div ref={termHostRef} className="console-term h-full w-full overflow-hidden" />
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

    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 窗口：标题栏 + 多终端页签                                              */
/* ------------------------------------------------------------------ */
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
  const [tabs, setTabs] = useState<Array<{ id: string; host: string; nodeName: string }>>(() => [
    { id: nextTabId(), host, nodeName },
  ])
  const [activeId, setActiveId] = useState(() => tabs[0]?.id ?? '')
  const [metas, setMetas] = useState<
    Record<string, { host: string; port: string; username: string; conn: ConnState; ready: boolean }>
  >({})

  useEffect(() => {
    if (!open) return
    const id = nextTabId()
    setTabs([{ id, host, nodeName }])
    setActiveId(id)
    setMetas({})
  }, [open, host, nodeName])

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

  function addTab() {
    const id = nextTabId()
    setTabs((prev) => [...prev, { id, host: '', nodeName: '' }])
    setActiveId(id)
  }

  function closeTab(id: string) {
    if (tabs.length <= 1) {
      onClose()
      return
    }
    const next = tabs.filter((tab) => tab.id !== id)
    setTabs(next)
    if (id === activeId) {
      setActiveId(next[0].id)
    }
    setMetas((prev) => {
      const copy = { ...prev }
      delete copy[id]
      return copy
    })
  }

  const visibleTabs = tabs.filter((tab) => metas[tab.id]?.ready)
  const readyCount = visibleTabs.length
  const activeMeta = metas[activeId]
  const activeConn: ConnState = activeMeta?.conn ?? 'idle'
  const activeHost = activeMeta?.host?.trim() || '未填写主机'
  const activePort = activeMeta?.port || '22'
  const activeUser = activeMeta?.username || 'root'

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/55 p-0 backdrop-blur-[3px] lg:p-5">
      <div className="flex h-full w-full max-w-[1180px] flex-col overflow-hidden border border-line-strong bg-paper shadow-[0_30px_80px_rgba(0,0,0,0.45)] lg:h-[min(88vh,860px)]">
        <header className="grid h-12 flex-none grid-cols-[auto_1fr_auto] items-center gap-3 border-b border-line bg-paper-2 px-4">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 flex-none items-center justify-center border border-signal/50 text-signal">
              <Server size={15} />
            </div>
            <div className="flex items-baseline gap-2 whitespace-nowrap">
              <span className="text-[13px] font-medium text-ink">终端登录</span>
              <span className="text-[12px] text-ink-3">连接个数 {readyCount}</span>
            </div>
          </div>
          <div className="mono flex min-w-0 items-center justify-center gap-1.5 truncate text-[12px] text-ink-3">
            <span className="max-w-[320px] truncate">
              {activeHost}:{activePort}
            </span>
            <span className="text-line-strong">/</span>
            <span className="truncate">{activeUser}</span>
          </div>
          <div className="ml-auto flex flex-none items-center gap-3">
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  'h-2 w-2 flex-none rounded-full',
                  activeConn === 'open' && 'animate-pulse bg-ok shadow-[0_0_6px_var(--color-ok)]',
                  activeConn === 'connecting' && 'animate-pulse bg-warn shadow-[0_0_6px_var(--color-warn)]',
                  (activeConn === 'closed' || activeConn === 'error') &&
                    'animate-pulse bg-danger shadow-[0_0_6px_var(--color-danger)]',
                  activeConn === 'idle' && 'bg-mute',
                )}
              />
              <span className="text-[12px] text-ink-2">{stateLabel[activeConn]}</span>
            </div>
            <button
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center border border-line text-ink-3 transition-colors hover:border-signal hover:bg-signal hover:text-white"
              title="关闭"
            >
              <X size={14} />
            </button>
          </div>
        </header>

        {readyCount > 0 && (
          <div className="flex h-9 flex-none items-center gap-1.5 border-b border-line bg-paper px-3">
            {visibleTabs.map((tab) => {
              const active = tab.id === activeId
              return (
                <div
                  key={tab.id}
                  className={cn(
                    'group flex h-7 items-center border px-2 text-[12px] transition-colors',
                    active ? 'border-signal bg-info-bg text-signal' : 'border-line bg-paper-2 text-ink-3 hover:text-ink',
                  )}
                >
                  <button
                    className="flex items-center gap-1"
                    onClick={() => setActiveId(tab.id)}
                    title={metas[tab.id]?.host || tab.nodeName || '终端登录'}
                  >
                    {tab.nodeName || metas[tab.id]?.host || '终端登录'}
                  </button>
                  <button
                    className="ml-1.5 text-ink-3 transition-colors hover:text-danger"
                    onClick={() => closeTab(tab.id)}
                    aria-label="关闭终端"
                  >
                    <X size={10} />
                  </button>
                </div>
              )
            })}
            <button
              onClick={addTab}
              className="ml-1 inline-flex h-7 items-center gap-1 bg-signal px-2.5 text-[12px] text-white transition-colors hover:bg-signal-deep"
              aria-label="新建终端"
              title="新建终端"
            >
              <Plus size={12} /> 新建终端
            </button>
          </div>
        )}

        {tabs.map((tab) => (
          <TerminalPane
            key={tab.id}
            host={tab.host}
            nodeName={tab.nodeName}
            active={tab.id === activeId}
            onMeta={(meta) =>
              setMetas((prev) => {
                const current = prev[tab.id]
                if (
                  current &&
                  current.host === meta.host &&
                  current.port === meta.port &&
                  current.username === meta.username &&
                  current.conn === meta.conn
                ) {
                  return prev
                }
                return { ...prev, [tab.id]: meta }
              })
            }
            onCloseTab={() => closeTab(tab.id)}
          />
        ))}
      </div>
    </div>
  )
}
