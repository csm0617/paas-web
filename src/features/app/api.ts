import { api } from '@/shared/api/http'
import type { Page } from '@/shared/api/http'

/**
 * 应用目录接口（对应后端 {@code /apps}）。
 *
 * <p>应用与工作负载多对多：`services` 里存的是服务名，展示时若服务已删除就忽略。</p>
 */

export interface GatewayRoute {
  id: string
  service: string
  port: number
  path: string
  enabled: boolean
}

export interface AppRow {
  id: string
  appKey: string
  name: string
  nameEn: string | null
  type: 'BS' | 'CS'
  framework: string | null
  routerKey: string | null
  description: string | null
  icon: string | null
  screenshots: string[]
  status: number
  sortOrder: number
  services: string[]
  routes: GatewayRoute[]
  createdAt: string | null
  updatedAt: string | null
}

export interface UpsertApp {
  appKey: string
  name: string
  nameEn?: string
  type?: string
  framework?: string
  routerKey?: string
  description?: string
  icon?: string
  screenshots?: string[]
  sortOrder?: number
  services?: string[]
}

export const appApi = {
  list: (params: { page?: number; size?: number; keyword?: string; type?: string; status?: number }) =>
    api.get<Page<AppRow>>('/apps', params),
  detail: (id: string) => api.get<AppRow>(`/apps/${id}`),
  create: (body: UpsertApp) => api.post<{ id: string }>('/apps', body),
  update: (id: string, body: UpsertApp) => api.put<void>(`/apps/${id}`, body),
  changeStatus: (id: string, status: number) => api.put<void>(`/apps/${id}/status`, { status }),
  remove: (id: string) => api.del<void>(`/apps/${id}`),
  bindServices: (id: string, services: string[]) =>
    api.put<void>(`/apps/${id}/services`, { services }),
}
