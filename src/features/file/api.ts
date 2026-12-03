import { api, API_BASE, type Page } from '@/shared/api/http'
import { currentToken } from '@/features/auth/session'

/**
 * 文件管理接口（对应后端 {@code /files}）。
 *
 * <p>上传走 multipart，下载走 {@code /content}（带统一鉴权）或 {@code /url}（预签名直链）。
 * 下载不使用 {@code api.get}，因为响应是二进制流，不能按 JSON 解析。</p>
 */

export interface FileProjectRow {
  id: string
  name: string
  description: string | null
  fileCount: number
  totalBytes: number
  createdAt: string | null
}

export interface FileRow {
  id: string
  projectId: string
  name: string
  sizeBytes: number
  contentType: string | null
  sha256: string | null
  createdAt: string | null
}

export const fileApi = {
  projects: () => api.get<FileProjectRow[]>('/files/projects'),
  createProject: (name: string, description?: string) =>
    api.post<{ id: string }>('/files/projects', { name, description }),
  deleteProject: (id: string) => api.del<void>(`/files/projects/${id}`),

  files: (params: { projectId?: string; keyword?: string; page?: number; size?: number }) =>
    api.get<Page<FileRow>>('/files', params),

  /** 上传：FormData 由浏览器负责 boundary，不能手动设置 Content-Type。 */
  upload: async (projectId: string, file: File) => {
    const form = new FormData()
    form.append('projectId', projectId)
    form.append('file', file)
    const token = currentToken()
    const response = await fetch(`${API_BASE}/files`, {
      method: 'POST',
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      body: form,
    })
    if (!response.ok) {
      const payload = await response.json().catch(() => undefined)
      throw new Error(payload?.detail || `上传失败 (${response.status})`)
    }
    return (await response.json()) as { id: string }
  },

  /** 直接下载地址：走应用服务器，需要带令牌，因此用 fetch + blob 触发保存。 */
  download: async (file: FileRow) => {
    const token = currentToken()
    const response = await fetch(`${API_BASE}/files/${file.id}/content`, {
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    })
    if (!response.ok) throw new Error(`下载失败 (${response.status})`)
    const blob = await response.blob()
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = file.name
    document.body.appendChild(link)
    link.click()
    link.remove()
    // 立刻 revoke 会让部分浏览器取消下载，延迟释放更稳
    window.setTimeout(() => URL.revokeObjectURL(url), 2000)
  },

  presignedUrl: (id: string) => api.get<{ url: string }>(`/files/${id}/url`),

  deleteFile: (id: string) => api.del<void>(`/files/${id}`),
}
