import { api } from '@/shared/api/http'
import type { Page } from '@/shared/api/http'

/**
 * 权限接口。
 *
 * <p>对应后端 {@code /users}、{@code /roles}、{@code /sub-roles}、{@code /audit-logs}。
 * 分页统一 {@code Page<T>}，不再有 {@code {list,total}} / {@code {data,total}} 两套形状。</p>
 */

export interface RoleBrief {
  id: string
  roleKey: string
  name: string
}

export interface UserRow {
  id: string
  username: string
  nickname: string | null
  status: number
  email: string | null
  phone: string | null
  avatar: string | null
  lastLoginRole: string | null
  lastLoginAt: string | null
  createdAt: string | null
  roles: string[]
  roleNames: string[]
  subRoles: RoleBrief[]
  admin: boolean
}

export interface RoleRow {
  id: string
  roleKey: string
  name: string
  nameEn: string | null
  type: 'PORTAL' | 'SEAT'
  builtin: boolean
  description: string | null
  memberCount: number
  appCount: number
  createdAt: string | null
}

export interface SubRoleRow {
  id: string
  roleKey: string
  name: string
  nameEn: string | null
  permissions: string[]
  description: string | null
  builtin: boolean
  createdAt: string | null
}

export interface AuditRow {
  id: number
  actorName: string
  roleName: string
  module: string
  action: string
  target: string
  detail: string
  ip: string
  traceId: string
  createdAt: string | null
}

export const iamApi = {
  users: (params: { page?: number; size?: number; keyword?: string }) =>
    api.get<Page<UserRow>>('/users', params),
  createUser: (body: {
    username: string
    password: string
    nickname?: string
    email?: string
    phone?: string
    status?: number
    roleIds?: string[]
  }) => api.post<{ id: string }>('/users', body),
  updateStatus: (id: string, status: number) =>
    api.put<void>(`/users/${id}/status`, { status }),
  removeUser: (id: string) => api.del<void>(`/users/${id}`),

  roles: (params: { page?: number; size?: number; type?: string; keyword?: string }) =>
    api.get<Page<RoleRow>>('/roles', params),
  createRole: (body: { roleKey: string; name: string; type: string; description?: string }) =>
    api.post<{ id: string }>('/roles', body),
  removeRole: (id: string) => api.del<void>(`/roles/${id}`),

  subRoles: (params: { page?: number; size?: number; keyword?: string }) =>
    api.get<Page<SubRoleRow>>('/sub-roles', params),
  createSubRole: (body: {
    roleKey: string
    name: string
    permissions?: string[]
    description?: string
  }) => api.post<{ id: string }>('/sub-roles', body),
  removeSubRole: (id: string) => api.del<void>(`/sub-roles/${id}`),

  audit: (params: { page?: number; size?: number; module?: string; keyword?: string }) =>
    api.get<Page<AuditRow>>('/audit-logs', params),
}
