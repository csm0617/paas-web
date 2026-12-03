import { useCallback, useEffect, useRef, useState } from 'react'
import { currentToken } from '@/features/auth/session'

/**
 * Pod 实时日志流。
 *
 * <p><b>职责</b>：维持一条到 {@code /lyra-cloud/ws/pods/{ns}/{pod}/logs} 的 WebSocket，
 * 把每条文本帧当作容器的一行日志收集起来，供抽屉渲染。</p>
 *
 * <p><b>鉴权</b>：首次连接不带任何凭证，依赖登录时下发的 HttpOnly
 * {@code lyra_ws} Cookie（path 正好是 {@code /lyra-cloud/ws}）。只有握手被拒后才把
 * 内存里的访问令牌放进 {@code token} 查询参数重试——这样正常路径下 URL 里不会出现凭证，
 * 而网关/代理的访问日志只会记录 URL。</p>
 *
 * <p><b>为什么要批量刷新</b>：一次 tail 回放可能瞬间推来几百帧，
 * 逐帧 {@code setState} 会把主线程压死。这里攒到 {@code FLUSH_INTERVAL} 再合并成一次渲染，
 * 同时把缓冲裁剪到 {@link MAX_LINES} 行——排障看的是最近的上下文，
 * 保留全量只会让长跑页面越来越卡。</p>
 *
 * <p><b>重连</b>：正常关闭（1000）不再重连；4404/4500 是服务端给出的确定性失败，
 * 重试没有意义，直接展示原因；其余（1006 等）按 0.8s→1.6s→…→8s 退避，最多 5 次。
 * 超过次数后停在错误态，由用户点重试，避免后台无限重试打爆集群 API。</p>
 *
 * @author lyra-cloud
 */

/** 与服务端 {@code PodLogWebSocketHandler} 约定的关闭码。 */
export const CLOSE_POD_NOT_FOUND = 4404
export const CLOSE_STREAM_FAILED = 4500

export type PodLogStatus = 'idle' | 'connecting' | 'live' | 'closed' | 'error'

export interface PodLogStreamOptions {
  namespace: string
  pod: string
  /** 不传则由服务端取第一个容器 */
  container?: string
  tailLines?: number
  enabled?: boolean
}

export interface PodLogStream {
  lines: string[]
  status: PodLogStatus
  error: string | null
  /** 手动重连，用于错误态的「重试」按钮 */
  reconnect: () => void
  /** 清空已收到的行，不影响连接 */
  clear: () => void
}

/** 单连接最多保留的行数，约等于 5000 行终端输出。 */
const MAX_LINES = 5_000
/** 合并渲染的间隔，兼顾「看起来实时」与主线程压力。 */
const FLUSH_INTERVAL = 120
const MAX_RETRIES = 5

function wsBase() {
  const configured = import.meta.env.VITE_WS_BASE as string | undefined
  if (configured) {
    return configured.replace(/\/+$/, '')
  }
  // 开发与生产都同源：开发经 Vite 代理（ws: true），生产由网关转发
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${protocol}//${window.location.host}/lyra-cloud/ws`
}

function buildUrl(
  options: Required<Pick<PodLogStreamOptions, 'namespace' | 'pod'>> &
    Pick<PodLogStreamOptions, 'container' | 'tailLines'>,
  token: string | null,
) {
  const params = new URLSearchParams()
  if (options.container) params.set('container', options.container)
  if (options.tailLines) params.set('tailLines', String(options.tailLines))
  if (token) params.set('token', token)
  const query = params.toString()
  const namespace = encodeURIComponent(options.namespace)
  const pod = encodeURIComponent(options.pod)
  return `${wsBase()}/pods/${namespace}/${pod}/logs${query ? `?${query}` : ''}`
}

export function usePodLogStream(options: PodLogStreamOptions): PodLogStream {
  const { namespace, pod, container, tailLines = 300, enabled = true } = options

  const [lines, setLines] = useState<string[]>([])
  const [status, setStatus] = useState<PodLogStatus>('idle')
  const [error, setError] = useState<string | null>(null)
  /** 手动重连的计数器：自增一次就重跑一遍建连流程 */
  const [generation, setGeneration] = useState(0)

  const bufferRef = useRef<string[]>([])
  const pendingRef = useRef<string[]>([])
  const flushTimerRef = useRef<number | null>(null)

  const flush = useCallback(() => {
    flushTimerRef.current = null
    if (pendingRef.current.length === 0) return
    const merged = bufferRef.current.concat(pendingRef.current)
    pendingRef.current = []
    bufferRef.current = merged.length > MAX_LINES ? merged.slice(merged.length - MAX_LINES) : merged
    setLines(bufferRef.current)
  }, [])

  const scheduleFlush = useCallback(() => {
    if (flushTimerRef.current !== null) return
    flushTimerRef.current = window.setTimeout(flush, FLUSH_INTERVAL)
  }, [flush])

  const clear = useCallback(() => {
    bufferRef.current = []
    pendingRef.current = []
    setLines([])
  }, [])

  const reconnect = useCallback(() => {
    setError(null)
    setGeneration((value) => value + 1)
  }, [])

  useEffect(() => {
    // 日志属于「这一个 Pod 的这一个容器」，目标一变就重来
    bufferRef.current = []
    pendingRef.current = []
    setLines([])
    setError(null)

    if (!enabled || !namespace || !pod) {
      setStatus('idle')
      return
    }

    let disposed = false
    let socket: WebSocket | null = null
    let retryTimer: number | undefined
    let attempt = 0

    const connect = () => {
      if (disposed) return
      setStatus('connecting')

      let ws: WebSocket
      try {
        ws = new WebSocket(buildUrl({ namespace, pod, container, tailLines }, attempt > 0 ? currentToken() : null))
      } catch (e) {
        setStatus('error')
        setError(e instanceof Error ? e.message : '无法建立日志连接')
        return
      }
      socket = ws

      ws.onopen = () => {
        attempt = 0
        setStatus('live')
        setError(null)
      }

      ws.onmessage = (event) => {
        pendingRef.current.push(String(event.data))
        scheduleFlush()
      }

      // 握手失败的细节在浏览器里拿不到，错误一律交给 onclose 统一判断
      ws.onerror = () => {}

      ws.onclose = (event) => {
        socket = null
        if (disposed) return

        if (event.code === 1000) {
          setStatus('closed')
          return
        }
        if (event.code === CLOSE_POD_NOT_FOUND) {
          setStatus('error')
          setError(event.reason || 'Pod 不存在或已被删除')
          return
        }
        if (event.code === CLOSE_STREAM_FAILED) {
          setStatus('error')
          setError(event.reason || '日志流中断，请检查集群连接')
          return
        }

        // 1006 等异常关闭：可能是 Cookie 过期（握手 401）或网络抖动，
        // 带令牌重试一次通常就能恢复
        attempt += 1
        if (attempt > MAX_RETRIES) {
          setStatus('error')
          setError('日志连接已断开，点击重试')
          return
        }
        setStatus('connecting')
        retryTimer = window.setTimeout(connect, Math.min(800 * 2 ** (attempt - 1), 8_000))
      }
    }

    connect()

    return () => {
      disposed = true
      if (retryTimer !== undefined) window.clearTimeout(retryTimer)
      if (flushTimerRef.current !== null) {
        window.clearTimeout(flushTimerRef.current)
        flushTimerRef.current = null
      }
      // 主动关闭会让服务端释放上游 watch；这里不需要等待关闭握手
      socket?.close(1000, 'unmount')
    }
  }, [namespace, pod, container, tailLines, enabled, generation, scheduleFlush])

  return { lines, status, error, reconnect, clear }
}
