import { api } from '@/shared/api/http'
import type { Page } from '@/shared/api/http'

/**
 * 数据库服务接口（对应后端 {@code /databases}）。
 */

export interface DatabaseRow {
  id: string
  name: string
  engine: string
  host: string
  port: number
  version: string | null
  status: string
  storageGb: number
  cpuLimit: string | null
  memoryLimit: string | null
  description: string | null
  accountCount: number
  createdAt: string | null
}

export interface BackupRow {
  id: string
  databaseId: string
  type: string
  sizeBytes: number
  status: string
  message: string | null
  startedAt: string | null
  finishedAt: string | null
}

export interface AccountRow {
  id: string
  username: string
  description: string | null
  privileges: string[]
  createdAt: string | null
}

export interface AccountSecret {
  username: string
  password: string
}

/** 与后端 {@code Privilege} 枚举一一对应，顺序即展示顺序。 */
export const PRIVILEGES = [
  'CONNECT',
  'CREATE',
  'TEMPORARY',
  'SELECT',
  'INSERT',
  'UPDATE',
  'DELETE',
  'TRUNCATE',
  'REFERENCES',
  'TRIGGER',
] as const

/** 审计行：与后端 {@code AuditViews.Row} 对齐。 */
export interface InstanceChange {
  id: number
  actorName: string | null
  roleName: string | null
  module: string
  action: string
  target: string
  detail: Record<string, unknown>
  ip: string | null
  createdAt: string | null
}

export const dataStoreApi = {
  list: (params: { page?: number; size?: number; keyword?: string }) =>
    api.get<Page<DatabaseRow>>('/databases', params),
  create: (body: {
    name: string
    host: string
    port: number
    storageGb: number
    cpuLimit?: string
    memoryLimit?: string
    description?: string
  }) => api.post<{ id: string }>('/databases', body),
  remove: (id: string) => api.del<void>(`/databases/${id}`),
  backups: (id: string) => api.get<BackupRow[]>(`/databases/${id}/backups`),
  createBackup: (id: string, type: string) =>
    api.post<{ id: string }>(`/databases/${id}/backups`, { type }),

  accounts: (id: string) => api.get<AccountRow[]>(`/databases/${id}/accounts`),

  /** 实例变更历史（来自审计表，含账号操作） */
  changes: (id: string, limit = 50) =>
    api.get<InstanceChange[]>(`/databases/${id}/changes`, { limit }),
  createAccount: (
    id: string,
    body: { username: string; password?: string; description?: string; privileges?: string[] },
  ) => api.post<AccountSecret>(`/databases/${id}/accounts`, body),
  deleteAccount: (id: string, username: string) =>
    api.del<void>(`/databases/${id}/accounts/${username}`),
  resetPassword: (id: string, username: string, password?: string) =>
    api.post<AccountSecret>(`/databases/${id}/accounts/${username}/reset`, { password }),
  revealPassword: (id: string, username: string) =>
    api.get<AccountSecret>(`/databases/${id}/accounts/${username}/password`),
  grants: (id: string, username: string) =>
    api.get<string[]>(`/databases/${id}/accounts/${username}/grants`),
  updateGrants: (id: string, username: string, privileges: string[]) =>
    api.put<void>(`/databases/${id}/accounts/${username}/grants`, { privileges }),
}
