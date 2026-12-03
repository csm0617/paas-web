import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { Download, FileText, FolderPlus, Link2, RefreshCw, Trash2, Upload } from 'lucide-react'
import { Button, EmptyState, Field, Input, Modal, PageHeader, Panel, StatusDot } from '@/components/ui'
import { formatDate } from '@/lib/format'
import { errorMessage } from '@/shared/api/http'
import { fileApi, type FileProjectRow, type FileRow } from './api'

/**
 * 文件管理页。
 *
 * <p><b>职责</b>：左侧项目、右侧文件，支持上传、下载、复制直链、删除。</p>
 *
 * <p><b>设计</b>：文件是「项目 + 文件名」的两级结构，和对象存储的桶+对象不完全对应——
 * 平台用一个桶加项目前缀，删除项目时文件一并标记删除。</p>
 *
 * <p><b>上传体验</b>：选完文件立即上传，不弹二次确认。上传中按钮进入 loading，
 * 完成后刷新列表——控制台里最烦的就是「还要再点一次提交」。</p>
 *
 * @author lyra-cloud
 */
export default function FilePage() {
  const queryClient = useQueryClient()
  const [projectId, setProjectId] = useState<string | null>(null)
  const [keyword, setKeyword] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [form, setForm] = useState({ name: '', description: '' })
  const [message, setMessage] = useState('')
  const [copied, setCopied] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  const projects = useQuery({
    queryKey: ['files', 'projects'],
    queryFn: () => fileApi.projects(),
  })

  // 首次加载自动选中第一个项目，省一次点击
  const active = projectId ?? projects.data?.[0]?.id ?? null

  const files = useQuery({
    queryKey: ['files', 'list', active, keyword],
    queryFn: () => fileApi.files({ projectId: active ?? undefined, keyword: keyword || undefined, size: 100 }),
    enabled: !!active,
  })

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['files'] })
  }

  const createProject = useMutation({
    mutationFn: () => fileApi.createProject(form.name.trim(), form.description || undefined),
    onSuccess: () => {
      setCreateOpen(false)
      setForm({ name: '', description: '' })
      refresh()
    },
    onError: (error) => setMessage(errorMessage(error)),
  })

  const removeProject = useMutation({
    mutationFn: (id: string) => fileApi.deleteProject(id),
    onSuccess: () => {
      setProjectId(null)
      refresh()
    },
    onError: (error) => setMessage(errorMessage(error)),
  })

  const upload = useMutation({
    mutationFn: (file: File) => fileApi.upload(active!, file),
    onSuccess: refresh,
    onError: (error) => setMessage(errorMessage(error)),
  })

  const removeFile = useMutation({
    mutationFn: (id: string) => fileApi.deleteFile(id),
    onSuccess: refresh,
    onError: (error) => setMessage(errorMessage(error)),
  })

  const onPick = (picked: FileList | null) => {
    const file = picked?.[0]
    if (fileInput.current) fileInput.current.value = ''
    if (!file || !active) return
    setMessage('')
    upload.mutate(file)
  }

  const copyLink = async (file: FileRow) => {
    try {
      const { url } = await fileApi.presignedUrl(file.id)
      await navigator.clipboard.writeText(url)
      setCopied(file.id)
      window.setTimeout(() => setCopied(null), 1500)
    } catch (error) {
      setMessage(errorMessage(error))
    }
  }

  return (
    <div className="p-5">
      <PageHeader
        title="文件管理"
        description="平台文件项目与对象存储中的文件"
        actions={
          <div className="flex items-center gap-2">
            <Input
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="搜索文件名"
              className="h-[30px] w-[180px]"
            />
            <Button size="sm" onClick={() => refresh()} loading={files.isFetching}>
              <RefreshCw size={13} /> 刷新
            </Button>
            <Button size="sm" variant="primary" onClick={() => setCreateOpen(true)}>
              <FolderPlus size={13} /> 新建项目
            </Button>
          </div>
        }
      />

      {message && (
        <div className="mt-3 border border-[#7a3b3b] bg-[#2a1414] px-3 py-2 text-[12px] text-[#e08b8b]">
          {message}
        </div>
      )}

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[260px_minmax(0,1fr)]">
        <Panel title="项目" bodyClassName="p-0">
          <div className="max-h-[70vh] overflow-auto">
            {(projects.data ?? []).map((project) => (
              <button
                key={project.id}
                type="button"
                onClick={() => setProjectId(project.id)}
                className={`flex w-full flex-col gap-0.5 border-b border-line/60 px-3 py-2.5 text-left transition-colors last:border-0 hover:bg-paper-2 ${
                  active === project.id ? 'bg-paper-2' : ''
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <StatusDot tone={active === project.id ? 'ok' : 'idle'} />
                  <span className="mono truncate text-[13px] text-ink">{project.name}</span>
                </span>
                <span className="pl-3.5 text-[11px] text-mute">
                  {project.fileCount} 个文件 · {formatSize(project.totalBytes)}
                </span>
              </button>
            ))}
            {(projects.data ?? []).length === 0 && !projects.isLoading && (
              <div className="px-3 py-8 text-center text-[12px] text-mute">暂无项目</div>
            )}
          </div>
          {active && (
            <div className="border-t border-line px-3 py-2">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  const project = (projects.data ?? []).find((item) => item.id === active)
                  if (project && window.confirm(`删除项目 ${project.name}？其中的文件将一并移除。`)) {
                    removeProject.mutate(project.id)
                  }
                }}
              >
                <Trash2 size={12} /> 删除当前项目
              </Button>
            </div>
          )}
        </Panel>

        <Panel
          title={active ? (projects.data ?? []).find((item) => item.id === active)?.name ?? '文件' : '文件'}
          actions={
            <div className="flex items-center gap-2">
              <input
                ref={fileInput}
                type="file"
                className="hidden"
                onChange={(event) => onPick(event.target.files)}
              />
              <Button
                size="sm"
                variant="primary"
                loading={upload.isPending}
                disabled={!active}
                onClick={() => fileInput.current?.click()}
              >
                <Upload size={13} /> 上传文件
              </Button>
            </div>
          }
          bodyClassName="p-0"
        >
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-line text-left text-[11px] uppercase tracking-wider text-mute">
                <th className="px-4 py-2.5 font-medium">文件名</th>
                <th className="px-4 py-2.5 text-right font-medium">大小</th>
                <th className="px-4 py-2.5 font-medium">上传时间</th>
                <th className="px-4 py-2.5 text-right font-medium">操作</th>
              </tr>
            </thead>
            <tbody>
              {(files.data?.items ?? []).map((file) => (
                <tr key={file.id} className="border-b border-line/60 last:border-0 hover:bg-paper-2">
                  <td className="max-w-[380px] px-4 py-2.5">
                    <span className="mono block truncate text-ink" title={file.name}>
                      {file.name}
                    </span>
                    {file.sha256 && (
                      <span className="mono block truncate text-[10px] text-mute" title={file.sha256}>
                        {file.sha256.slice(0, 16)}…
                      </span>
                    )}
                  </td>
                  <td className="num px-4 py-2.5 text-right">{formatSize(file.sizeBytes)}</td>
                  <td className="mono px-4 py-2.5 text-[12px] text-mute">{formatDate(file.createdAt)}</td>
                  <td className="px-4 py-2.5 text-right">
                    <div className="inline-flex items-center gap-1">
                      <Button size="sm" variant="ghost" onClick={() => fileApi.download(file).catch((e) => setMessage(errorMessage(e)))}>
                        <Download size={12} /> 下载
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => copyLink(file)}>
                        <Link2 size={12} /> {copied === file.id ? '已复制' : '直链'}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          if (window.confirm(`删除文件 ${file.name}？`)) removeFile.mutate(file.id)
                        }}
                      >
                        <Trash2 size={12} />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {(files.data?.items ?? []).length === 0 && !files.isLoading && (
            <EmptyState
              icon={<FileText size={20} strokeWidth={1.2} />}
              title={active ? '这个项目还没有文件' : '请先选择或新建项目'}
              description={active ? '点击右上角「上传文件」' : '左侧项目列表为空'}
            />
          )}
        </Panel>
      </div>

      <Modal
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="新建文件项目"
        footer={
          <div className="flex justify-end gap-2">
            <Button size="sm" onClick={() => setCreateOpen(false)}>
              取消
            </Button>
            <Button
              size="sm"
              variant="primary"
              loading={createProject.isPending}
              disabled={!form.name}
              onClick={() => createProject.mutate()}
            >
              创建
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <Field label="项目名">
            <Input
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              placeholder="biz-assets"
            />
          </Field>
          <Field label="描述">
            <Input
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
              placeholder="可选"
            />
          </Field>
        </div>
      </Modal>
    </div>
  )
}

function formatSize(bytes: number) {
  if (!bytes) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  let value = bytes
  let index = 0
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024
    index++
  }
  return `${value.toFixed(index === 0 ? 0 : 1)} ${units[index]}`
}
