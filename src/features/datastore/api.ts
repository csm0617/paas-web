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
}
