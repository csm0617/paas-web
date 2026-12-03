import { api } from '@/shared/api/http'

/**
 * 平台授权接口（对应后端 {@code /license}）。
 *
 * <p>全局单例资源：没有列表、没有主键，只有「读当前 / 导入 / 撤销」三个动作。</p>
 */

export type LicenseState = 'NONE' | 'VALID' | 'EXPIRING' | 'EXPIRED' | 'MISMATCH'

export interface LicenseView {
  state: LicenseState
  licensee: string | null
  edition: string | null
  serial: string | null
  /** 授权绑定的机器码，空表示不限机器 */
  machineCode: string | null
  maxNodes: number
  maxCpuCores: number
  features: string[]
  issuedAt: string | null
  expiresAt: string | null
  daysRemaining: number
  importedAt: string | null
  reason: string | null
}

export const licenseApi = {
  current: () => api.get<LicenseView>('/license'),
  importToken: (token: string) => api.post<LicenseView>('/license', { token }),
  remove: () => api.del<void>('/license'),
}
