import { api, ApiError } from '@/shared/api/http'
import { clearSession, useSession, type LoginResult } from './session'

/**
 * 认证接口。
 *
 * <p>映射后端端点：
 * <ul>
 *   <li>{@code POST /auth/login}</li>
 *   <li>{@code POST /auth/refresh}</li>
 *   <li>{@code DELETE /auth/session}</li>
 *   <li>{@code GET  /auth/me}</li>
 * </ul></p>
 *
 * <p>登录是多门户两步流程：首次只提交账号密码，若账号属于多个门户，
 * 服务端返回 409 与可选门户列表，前端弹出选择后带上 {@code roleKey} 再提交一次。
 * 这样就不需要「登录前先拉取全站用户名与门户」的接口。</p>
 */

export interface AvailableRole {
  roleKey: string
  name: string
}

/** 需要选择门户时抛出的异常，携带可选列表。 */
export class PortalSelectionRequired extends Error {
  readonly roles: AvailableRole[]

  constructor(roles: AvailableRole[]) {
    super('请选择要进入的门户')
    this.name = 'PortalSelectionRequired'
    this.roles = roles
  }
}

export async function login(username: string, password: string, roleKey?: string): Promise<LoginResult> {
  try {
    return await api.post<LoginResult>('/auth/login', { username, password, roleKey })
  } catch (error) {
    if (error instanceof ApiError && error.code === 40901) {
      const payload = error.payload as { availableRoles?: AvailableRole[] } | undefined
      throw new PortalSelectionRequired(payload?.availableRoles ?? [])
    }
    throw error
  }
}

export async function refreshSession(): Promise<LoginResult> {
  return api.post<LoginResult>('/auth/refresh')
}

export async function logout(): Promise<void> {
  try {
    await api.del<void>('/auth/session')
  } finally {
    clearSession()
  }
}

export async function fetchMe() {
  return api.get<LoginResult['user']>('/auth/me')
}

/** 把登录结果写入会话。 */
export function applySession(result: LoginResult) {
  useSession.getState().setSession(result)
}
