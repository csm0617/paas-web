import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { ChevronDown, ChevronRight, Copy, Layers, RefreshCw, Trash2 } from 'lucide-react'
import { Button, EmptyState, Input, PageHeader, Panel } from '@/components/ui'
import { formatBytes, formatDate } from '@/lib/format'
import { errorMessage } from '@/shared/api/http'
import { registryApi, type RepositoryView } from './api'

/**
 * 镜像仓库页。
 *
 * <p>三栏联动：项目 → 仓库 → 标签。项目是仓库名的第一段，属于派生的组织方式，
 * 因此界面不提供「新建项目」，只提供浏览与删除。</p>
 *
 * <p>删除标签后 Registry 不会立刻回收磁盘，页面不做「已释放空间」的误导性提示。</p>
 *
 * @author lyra-cloud
 */
export default function RegistryPage() {
  const queryClient = useQueryClient()
  const [project, setProject] = useState<string>('')
  const [repository, setRepository] = useState<RepositoryView | null>(null)
  const [message, setMessage] = useState('')
  // 展开的标签：不弹抽屉，详情就三行，就地展开比遮住列表更合适
  const [expanded, setExpanded] = useState<string>('')

  const projects = useQuery({
    queryKey: ['registry', 'projects'],
    queryFn: () => registryApi.projects(),
  })

  const repositories = useQuery({
    queryKey: ['registry', 'repositories', project],
    queryFn: () => registryApi.repositories(project || undefined),
  })

  const config = useQuery({
    queryKey: ['registry', 'config'],
    queryFn: () => registryApi.config(),
    staleTime: 10 * 60 * 1000,
  })

  const tags = useQuery({
    queryKey: ['registry', 'tags', repository?.fullName],
    queryFn: () => registryApi.tags(repository!.fullName),
    enabled: !!repository,
  })

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['registry'] })
  }

  const deleteTag = useMutation({
    mutationFn: (input: { repository: string; tag: string }) =>
      registryApi.deleteTag(input.repository, input.tag),
    onSuccess: refresh,
    onError: (error) => setMessage(errorMessage(error)),
  })

  const deleteRepository = useMutation({
    mutationFn: (name: string) => registryApi.deleteRepository(name),
    onSuccess: () => {
      setRepository(null)
      refresh()
    },
    onError: (error) => setMessage(errorMessage(error)),
  })

  return (
    <div className="p-5">
      <PageHeader
        title="镜像仓库"
        description="项目 → 仓库 → 标签；项目由仓库名前缀自动派生"
        actions={
          <Button size="sm" onClick={refresh} loading={projects.isFetching}>
            <RefreshCw size={13} /> 刷新
          </Button>
        }
      />

      {message && (
        <div className="mt-3 border border-[#7a3b3b] bg-[#2a1414] px-3 py-2 text-[12px] text-[#e08b8b]">
          {message}
        </div>
      )}

      <div className="mt-4 grid grid-cols-[200px_1fr_1fr] gap-px bg-line">
        <div className="bg-paper">
          <div className="label border-b border-line px-3 py-2">项目</div>
          <div className="max-h-[560px] overflow-y-auto">
            <button
              onClick={() => {
                setProject('')
                setRepository(null)
              }}
              className={`flex w-full items-center justify-between px-3 py-2 text-left text-[13px] ${
                project === '' ? 'bg-paper-3 text-ink' : 'text-ink-3 hover:bg-paper-2'
              }`}
            >
              <span>全部</span>
            </button>
            {(projects.data ?? []).map((item) => (
              <button
                key={item.name}
                onClick={() => {
                  setProject(item.name)
                  setRepository(null)
                }}
                className={`flex w-full items-center justify-between px-3 py-2 text-left text-[13px] ${
                  project === item.name ? 'bg-paper-3 text-ink' : 'text-ink-3 hover:bg-paper-2'
                }`}
              >
                <span className="mono truncate">{item.name}</span>
                <span className="mono text-[11px] text-mute">{item.repositoryCount}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="bg-paper">
          <div className="label flex items-center justify-between border-b border-line px-3 py-2">
            <span>仓库</span>
            <Input
              placeholder="搜索"
              className="h-[24px] w-[120px] text-[12px]"
              onChange={(event) => {
                // 简单过滤在客户端完成，避免每次输入都打 Registry
                const value = event.target.value.toLowerCase()
                document
                  .querySelectorAll<HTMLElement>('[data-repo-row]')
                  .forEach((row) => {
                    row.style.display = row.dataset.repoRow!.toLowerCase().includes(value) ? '' : 'none'
                  })
              }}
            />
          </div>
          <div className="max-h-[560px] overflow-y-auto">
            {(repositories.data ?? []).map((repo) => (
              <button
                key={repo.fullName}
                data-repo-row={repo.fullName}
                onClick={() => setRepository(repo)}
                className={`flex w-full items-center justify-between px-3 py-2 text-left ${
                  repository?.fullName === repo.fullName ? 'bg-paper-3' : 'hover:bg-paper-2'
                }`}
              >
                <div className="min-w-0">
                  <div className="mono truncate text-[13px] text-ink">{repo.name}</div>
                  <div className="mono text-[11px] text-mute">{repo.project}</div>
                </div>
                <span className="mono text-[11px] text-mute">{repo.tagCount} 标签</span>
              </button>
            ))}
            {(repositories.data ?? []).length === 0 && (
              <div className="px-3 py-8 text-center text-[12px] text-mute">该分类下暂无仓库</div>
            )}
          </div>
        </div>

        <div className="bg-paper">
          <div className="label flex items-center justify-between border-b border-line px-3 py-2">
            <span>{repository ? `标签 · ${repository.fullName}` : '标签'}</span>
            {repository && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  if (window.confirm(`确认删除仓库 ${repository.fullName} 的全部标签？`)) {
                    deleteRepository.mutate(repository.fullName)
                  }
                }}
              >
                <Trash2 size={12} /> 删除仓库
              </Button>
            )}
          </div>
          <div className="max-h-[560px] overflow-y-auto">
            {!repository && (
              <div className="px-3 py-8 text-center text-[12px] text-mute">
                从中间列表选择一个仓库
              </div>
            )}
            {repository && (tags.data?.tags ?? []).length === 0 && !tags.isLoading && (
              <div className="px-3 py-8 text-center text-[12px] text-mute">暂无标签</div>
            )}
            {(tags.data?.tags ?? []).map((tag) => {
              const open = expanded === tag.tag
              const pull = repository
                ? `docker pull ${config.data?.host ? config.data.host + '/' : ''}${repository.fullName}:${tag.tag}`
                : ''
              return (
                <div key={tag.tag} className="border-b border-line/50 last:border-0">
                  <div className="flex items-center justify-between px-3 py-2">
                    <button
                      type="button"
                      onClick={() => setExpanded(open ? '' : tag.tag)}
                      className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                    >
                      {open ? <ChevronDown size={12} className="text-mute" /> : <ChevronRight size={12} className="text-mute" />}
                      <span className="mono truncate text-[13px] text-ink">{tag.tag}</span>
                      {(tag.size ?? 0) > 0 && (
                        <span className="flex-none text-[11px] text-mute">{formatBytes(tag.size)}</span>
                      )}
                    </button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        if (!repository) return
                        if (window.confirm(`确认删除标签 ${tag.tag}？`)) {
                          deleteTag.mutate({ repository: repository.fullName, tag: tag.tag })
                        }
                      }}
                    >
                      <Trash2 size={12} />
                    </Button>
                  </div>

                  {open && (
                    <div className="space-y-1.5 border-t border-line/40 bg-paper-3 px-3 py-2 text-[11.5px]">
                      <div className="flex gap-2">
                        <span className="w-[64px] flex-none text-mute">Digest</span>
                        <span className="mono min-w-0 flex-1 break-all text-ink-3">{tag.digest || '—'}</span>
                      </div>
                      <div className="flex gap-2">
                        <span className="w-[64px] flex-none text-mute">大小</span>
                        <span className="mono text-ink-3">
                          {(tag.size ?? 0) > 0 ? formatBytes(tag.size) : '未知'}
                        </span>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="w-[64px] flex-none pt-0.5 text-mute">拉取</span>
                        <div className="min-w-0 flex-1">
                          <code className="mono block select-all break-all text-[11px] text-[#a9c9dd]">
                            {pull || '—'}
                          </code>
                        </div>
                        <button
                          type="button"
                          className="flex-none text-[11px] text-mute hover:text-signal"
                          title="复制拉取命令"
                          onClick={() => void navigator.clipboard.writeText(pull)}
                        >
                          <Copy size={12} />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {(projects.data ?? []).length === 0 && !projects.isLoading && (
        <Panel className="mt-4">
          <EmptyState
            icon={<Layers size={20} strokeWidth={1.2} />}
            title="镜像仓库为空"
            description="推送第一个镜像后，项目会自动出现"
          />
        </Panel>
      )}
    </div>
  )
}
