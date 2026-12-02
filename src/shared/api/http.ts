/**
 * 统一 HTTP 客户端。
 *
 * <p>职责：
 * <ul>
 *   <li>拼接 API 前缀、注入 Bearer 令牌；</li>
 *   <li>把 RFC 9457 {@code application/problem+json} 解析成带类型的 {@link ApiError}；</li>
 *   <li>401 时用 HttpOnly Cookie 里的刷新令牌自动续期一次，失败才清理会话。</li>
 * </ul>
 *
 * <p>设计取舍：不使用 axios。项目只需要「带类型的 fetch + 一次重试」，
 * 自己实现约 100 行，换来对错误结构与重试时机的完全控制，
 * 也避免再引入一个运行时依赖。</p>
 *
 * @author lyra-cloud
 */

export const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) || '/lyra-cloud/v1'

/** 服务端字段级校验错误。 */
export interface FieldError {
  field: string
  message: string
  rejectedValue?: unknown
}

/** RFC 9457 问题详情。 */
export interface ProblemDetail {
  type?: string
  title?: string
  status?: number
  code?: number
  detail?: string
  traceId?: string
  fieldErrors?: FieldError[]
  [key: string]: unknown
}

/** 业务异常。页面按 {@link code} 分支，不再匹配文案。 */
export class ApiError extends Error {
  readonly code: number
  readonly status: number
  readonly fieldErrors: FieldError[]
  readonly traceId?: string
  readonly payload?: unknown

  constructor(message: string, code: number, status: number, payload?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
    this.payload = payload
    const problem = payload as ProblemDetail | undefined
    this.fieldErrors = problem?.fieldErrors ?? []
    this.traceId = problem?.traceId
  }

  /** 是否为「登录态失效」，调用方据此跳转登录页。 */
  get isUnauthorized() {
    return this.status === 401 || this.code === 40100 || this.code === 40101
  }
}

/** 分页响应，与后端 {@code PageResult} 对齐。 */
export interface Page<T> {
  items: T[]
  page: number
  size: number
  total: number
}

type Query = Record<string, string | number | boolean | undefined | null>

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  query?: Query
  body?: unknown
  /** 原始响应，用于下载文件等场景。 */
  raw?: boolean
  signal?: AbortSignal
}

/** 会话读写由 auth store 注入，避免 http 层反向依赖 UI 状态。 */
let tokenProvider: () => string | null = () => null
let unauthorizedHandler: () => void = () => {}
let refreshHandler: () => Promise<boolean> = async () => false

export function configureHttp(options: {
  token: () => string | null
  onUnauthorized: () => void
  refresh: () => Promise<boolean>
}) {
  tokenProvider = options.token
  unauthorizedHandler = options.onUnauthorized
  refreshHandler = options.refresh
}

function buildUrl(path: string, query?: Query) {
  const url = path.startsWith('http') ? path : `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`
  if (!query) return url
  const search = new URLSearchParams()
  Object.entries(query).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return
    search.append(key, String(value))
  })
  const qs = search.toString()
  return qs ? `${url}?${qs}` : url
}

async function parseBody(response: Response): Promise<unknown> {
  if (response.status === 204) return undefined
  const contentType = response.headers.get('Content-Type') || ''
  if (contentType.includes('application/json') || contentType.includes('problem+json')) {
    return response.json().catch(() => undefined)
  }
  return response.text().catch(() => '')
}

async function send(path: string, options: RequestOptions): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json, application/problem+json' }
  const token = tokenProvider()
  if (token) headers.Authorization = `Bearer ${token}`
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'

  return fetch(buildUrl(path, options.query), {
    method: options.method ?? 'GET',
    headers,
    credentials: 'include',
    signal: options.signal,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  })
}

/**
 * 发起请求。
 *
 * <p>401 的处理要点：只对「非刷新请求」重试一次，且并发的多个 401 共享同一次刷新，
 * 否则页面同时发出 5 个请求会触发 5 次刷新，刷新令牌可能被轮换策略判为复用攻击。</p>
 */
export async function http<T>(path: string, options: RequestOptions = {}): Promise<T> {
  let response = await send(path, options)

  if (response.status === 401 && !path.includes('/auth/refresh')) {
    const refreshed = await refreshHandler()
    if (refreshed) {
      response = await send(path, options)
    }
  }

  const payload = await parseBody(response)

  if (!response.ok) {
    const problem = (payload ?? {}) as ProblemDetail
    const error = new ApiError(
      problem.detail || problem.title || `请求失败 (${response.status})`,
      problem.code ?? response.status,
      response.status,
      payload,
    )
    if (error.isUnauthorized) unauthorizedHandler()
    throw error
  }

  if (options.raw) return payload as T
  return payload as T
}

export const api = {
  get: <T>(path: string, query?: Query, options?: Omit<RequestOptions, 'method' | 'query'>) =>
    http<T>(path, { ...options, method: 'GET', query }),
  post: <T>(path: string, body?: unknown, query?: Query) =>
    http<T>(path, { method: 'POST', body, query }),
  put: <T>(path: string, body?: unknown, query?: Query) =>
    http<T>(path, { method: 'PUT', body, query }),
  del: <T>(path: string, query?: Query) => http<T>(path, { method: 'DELETE', query }),
}

/** 提取可展示的错误文案。 */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error) return error.message
  return '未知错误'
}
