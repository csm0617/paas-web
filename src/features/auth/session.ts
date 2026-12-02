import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

/**
 * 会话状态。
 *
 * <p>只保存「当前访问令牌 + 用户画像 + 当前门户」。刷新令牌不在此处，
 * 它由服务端写入 HttpOnly Cookie，JS 读不到也无法被 XSS 窃取。</p>
 *
 * <p>为什么仍要持久化到 localStorage：页面刷新后不应要求重新登录。
 * 访问令牌有效期只有 30 分钟，即使泄露，攻击窗口也有限；
 * 真正长期有效的刷新令牌始终留在 HttpOnly Cookie 里。</p>
 *
 * @author lyra-cloud
 */

export interface RoleInfo {
  id: string
  roleKey: string
  name: string
  type: 'PORTAL' | 'SEAT'
  builtin: boolean
  admin: boolean
}

export interface CurrentUser {
  id: string
  username: string
  nickname?: string | null
  avatar?: string | null
  email?: string | null
  phone?: string | null
  status: number
  lastLoginRole?: string | null
  lastLoginAt?: string | null
  roles: RoleInfo[]
  admin: boolean
}

export interface LoginResult {
  accessToken: string
  expiresAt: string
  user: CurrentUser
  currentRole: RoleInfo
}

interface SessionState {
  token: string | null
  user: CurrentUser | null
  role: RoleInfo | null
  setSession: (result: LoginResult) => void
  clear: () => void
}

export const useSession = create<SessionState>()(
  persist(
    (set) => ({
      token: null,
      user: null,
      role: null,
      setSession: (result) =>
        set({ token: result.accessToken, user: result.user, role: result.currentRole }),
      clear: () => set({ token: null, user: null, role: null }),
    }),
    {
      name: 'lyra.session',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ token: state.token, user: state.user, role: state.role }),
    },
  ),
)

export function currentToken() {
  return useSession.getState().token
}

export function clearSession() {
  useSession.getState().clear()
}
