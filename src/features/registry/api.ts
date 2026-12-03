import { api } from '@/shared/api/http'

/**
 * 镜像仓库接口（对应后端 {@code /registry}）。
 *
 * <p>仓库名含斜杠，后端统一用查询参数接收，前端不要拼进路径。</p>
 */

export interface ProjectView {
  name: string
  description: string | null
  publicProject: boolean
  repositoryCount: number
}

export interface RepositoryView {
  project: string
  name: string
  fullName: string
  tagCount: number
  updatedAt: string | null
}

export interface TagView {
  tag: string
  digest: string | null
  size: number | null
}

export interface TagList {
  repository: string
  tags: TagView[]
}

export const registryApi = {
  /** 仓库地址（无协议头），用来拼拉取命令 */
  config: () => api.get<{ host: string }>('/registry/config'),
  projects: (keyword?: string) => api.get<ProjectView[]>('/registry/projects', { keyword }),
  repositories: (project?: string, keyword?: string) =>
    api.get<RepositoryView[]>('/registry/repositories', { project, keyword }),
  tags: (repository: string) => api.get<TagList>('/registry/tags', { repository }),
  deleteTag: (repository: string, tag: string) =>
    api.del<void>('/registry/tags', { repository, tag }),
  deleteRepository: (repository: string) =>
    api.del<{ deletedTags: number }>('/registry/repositories', { repository }),
}
