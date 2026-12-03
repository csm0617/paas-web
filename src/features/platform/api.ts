import { api } from '@/shared/api/http'

/**
 * 平台配置接口（对应后端 {@code /platform}）。
 *
 * <p>设置值是 JSON 文本；保存时后端会把无法解析为 JSON 的内容按字符串存储，
 * 因此前端直接传用户输入即可。</p>
 */

export interface SettingItem {
  key: string
  value: string
  group: string
  description: string | null
  updatedAt: string | null
}

export interface WhitelistEntry {
  id: string
  cidr: string
  description: string | null
  createdBy: string | null
  createdAt: string | null
}

export interface VipItem {
  id: string
  ip: string
  interfaceName: string
  description: string | null
  createdAt: string | null
}

export interface BackupItem {
  id: string
  scope: string
  targetName: string | null
  sizeBytes: number
  status: string
  message: string | null
  startedAt: string | null
  finishedAt: string | null
}

export const platformApi = {
  settings: (group?: string) => api.get<SettingItem[]>('/platform/settings', { group }),
  saveSettings: (group: string, values: Record<string, string>) =>
    api.put<void>('/platform/settings', { group, values }),
  whitelist: () => api.get<WhitelistEntry[]>('/platform/whitelist'),
  addWhitelist: (cidr: string, description?: string) =>
    api.post<{ id: string }>('/platform/whitelist', { cidr, description }),
  removeWhitelist: (id: string) => api.del<void>(`/platform/whitelist/${id}`),
  vips: () => api.get<VipItem[]>('/platform/vips'),
  addVip: (ip: string, interfaceName: string, description?: string) =>
    api.post<{ id: string }>('/platform/vips', { ip, interfaceName, description }),
  removeVip: (id: string) => api.del<void>(`/platform/vips/${id}`),
  backups: (limit = 50) => api.get<BackupItem[]>('/platform/backups', { limit }),
  createBackup: (scope: string, targetName?: string) =>
    api.post<{ id: string }>('/platform/backups', { scope, targetName }),
}
