import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, Trash2, Upload, UploadCloud } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { api, API_BASE, errorMessage } from '@/lib/api'
import type { ImageProject } from '@/types'
import { DataTable, type Column } from '@/components/DataTable'
import { Button, Drawer, Modal, PageToolbar, Panel, Tip, useConfirm } from '@/components/ui'
import { toast } from '@/stores/toast'
import { useAuthStore } from '@/stores/auth'

export interface RepoItem {
  id: number
  name: string
  tags_count?: number
  description?: string | null
  lastVersion?: string | null
  lastUserName?: string | null
  update_time?: string | null
  relateSoftwareList?: Array<{ serviceName?: string; serviceKey?: string }> | null
}

interface TagItem {
  name: string
  push_time?: string | null
  workLoad?: number | null
}

function formatDateTime(value?: string | number | null) {
  if (value === undefined || value === null || value === '') return '--'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '--'
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

/* ------------------------------------------------------------------ */
/* 所属服务标签（镜像仓库 / 系统镜像组共用）                            */
/* ------------------------------------------------------------------ */
export function serviceTags(image: RepoItem) {
  return (image.relateSoftwareList ?? [])
    .map((item) => item.serviceName || item.serviceKey || '')
    .filter(Boolean) as string[]
}

export function ServiceTagList({ names }: { names: string[] }) {
  if (names.length === 0) return <span className="text-[14px] text-ink">暂无服务使用</span>
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
      {names.slice(0, 2).map((name) => (
        <span
          key={name}
          className="inline-flex h-[22px] max-w-[160px] items-center truncate rounded-[2px] border border-[#15395b] bg-paper px-[7px] text-[12px] text-signal"
        >
          {name}
        </span>
      ))}
      {names.length > 2 && (
        <Tip
          bare
          clickable
          content={
            <div className="flex flex-col items-start">
              {/* 只展示被收起的服务，已显示的不再重复 */}
              {names.slice(2).map((name) => (
                <span
                  key={name}
                  className="mb-2 mr-2 block h-[22px] max-w-[220px] truncate rounded-[2px] border border-[#15395b] bg-paper px-[7px] text-[12px] leading-5 text-signal last:mb-0"
                >
                  {name}
                </span>
              ))}
            </div>
          }
        >
          <span className="inline-flex h-[22px] cursor-default items-center rounded-[2px] border border-[#15395b] bg-paper px-[7px] text-[12px] text-signal">
            + {names.length - 2} ...
          </span>
        </Tip>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 镜像详情抽屉（镜像仓库 / 镜像构建共用）                              */
/* ------------------------------------------------------------------ */
export function ImageDetailDrawer({
  open,
  imageName,
  onOpenChange,
}: {
  open: boolean
  imageName: string
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const token = useAuthStore((state) => state.token)
  const [keyword, setKeyword] = useState('')
  const [selected, setSelected] = useState<string[]>([])

  useEffect(() => {
    if (!open) {
      setKeyword('')
      setSelected([])
    }
  }, [open])

  const tagsQuery = useQuery({
    queryKey: ['image-tags', imageName],
    queryFn: () => api.get<TagItem[]>('/v1/image/tags', { name: imageName }),
    enabled: open && !!imageName,
    refetchInterval: 30_000,
  })

  const tags = tagsQuery.data ?? []

  const filtered = useMemo(() => {
    const text = keyword.trim().toLowerCase()
    if (!text) return tags
    return tags.filter((tag) => tag.name.toLowerCase().includes(text))
  }, [tags, keyword])

  const deleteMutation = useMutation({
    mutationFn: (tagNames: string[]) =>
      api.del('/v1/image', undefined, { name: imageName, tag: tagNames.join(',') }),
    onSuccess: () => {
      toast.success('镜像版本已删除')
      setSelected([])
      queryClient.invalidateQueries({ queryKey: ['image-tags', imageName] })
      queryClient.invalidateQueries({ queryKey: ['images'] })
    },
    onError: (error) => toast.error('删除失败', errorMessage(error)),
  })

  async function removeTags(tagNames: string[]) {
    const ok = await confirm({
      title: '删除镜像标签',
      description: `确认删除所选镜像标签？所选镜像标签为：${tagNames.join('、')}`,
      danger: true,
      confirmText: '确认',
    })
    if (ok) deleteMutation.mutate(tagNames)
  }

  function download(tag: string) {
    const url = `${API_BASE}/v1/image/download?name=${encodeURIComponent(imageName)}&tag=${encodeURIComponent(tag)}&token=${encodeURIComponent(token || '')}`
    window.open(url, '_blank')
  }

  const columns: Array<Column<TagItem>> = [
    {
      key: 'index',
      header: '序号',
      width: 80,
      align: 'center',
      cell: (_row, index) => <span className="text-[14px] text-ink">{index + 1}</span>,
    },
    {
      key: 'name',
      header: '版本',
      width: 220,
      cell: (row) => <span className="text-[14px] text-ink">{row.name}</span>,
    },
    {
      key: 'workLoad',
      header: '已创建服务',
      width: 200,
      align: 'center',
      cell: (row) => <span className="text-[14px] text-ink">{row.workLoad ?? 0}</span>,
    },
    {
      key: 'time',
      header: '构建时间',
      width: 180,
      cell: (row) => <span className="whitespace-nowrap text-[14px] text-ink">{formatDateTime(row.push_time)}</span>,
    },
    {
      key: 'actions',
      header: '操作',
      width: 150,
      align: 'center',
      cell: (row) => (
        <div className="flex items-center justify-center gap-3 text-[14px]">
          <button
            type="button"
            className="text-signal transition-colors hover:text-info"
            onClick={() => download(row.name)}
          >
            下载
          </button>
          <button
            type="button"
            className="text-danger transition-colors hover:text-danger"
            onClick={() => removeTags([row.name])}
          >
            删除
          </button>
        </div>
      ),
    },
  ]

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title={`镜像名称: ${imageName}`}
      width={1200}
    >
      <div className="mb-2.5 flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          disabled={selected.length === 0}
          onClick={() => removeTags(selected)}
        >
          <Trash2 size={11} /> 删除
        </Button>
        <div className="ml-auto flex h-8">
          <input
            className="field h-8 rounded-r-none text-[14px]"
            style={{ width: 280 }}
            placeholder="请输入版本号搜索"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
          />
          <span className="flex w-9 items-center justify-center rounded-r-[3px] border border-l-0 border-signal bg-signal text-white">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
          </span>
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={filtered}
        rowKey={(row) => row.name}
        loading={tagsQuery.isLoading}
        pageSize={10}
        selectable
        selectedKeys={selected}
        onSelectionChange={setSelected}
        emptyTitle="暂无数据"
      />
    </Drawer>
  )
}

/* ------------------------------------------------------------------ */
/* 镜像仓库                                                             */
/* ------------------------------------------------------------------ */
export default function MirrorPage() {
  const params = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const user = useAuthStore((state) => state.user)
  const [keyword, setKeyword] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [uploadOpen, setUploadOpen] = useState(false)
  const [uploadFiles, setUploadFiles] = useState<File[]>([])
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [detailName, setDetailName] = useState<string | null>(null)

  const projectsQuery = useQuery({
    queryKey: ['image-projects'],
    queryFn: () => api.get<{ list: ImageProject[]; total: number }>('/v1/image/projectList', { page: 1, size: 999 }),
  })

  const projects = projectsQuery.data?.list ?? []
  const group = params.name || projects[0]?.name || 'library'

  useEffect(() => {
    if (params.name || projects.length === 0) return
    navigate(`/mirror/group/${projects[0].name}`, { replace: true })
  }, [params.name, projects, navigate])

  useEffect(() => {
    setKeyword('')
    setSelected([])
  }, [group])

  const imagesQuery = useQuery({
    queryKey: ['images', group],
    queryFn: () =>
      api.get<{ list: RepoItem[]; total: number }>('/v1/image/repositories', {
        storage: group,
        page: 1,
        size: 100,
        keyword: '',
      }),
    refetchInterval: 60_000,
  })

  const storageQuery = useQuery({
    queryKey: ['image-storage'],
    queryFn: () => api.get<{ free?: number; total?: number }>('/v1/service/imageStorage'),
    refetchInterval: 60_000,
  })

  const images = imagesQuery.data?.list ?? []
  const storage = storageQuery.data
  const used = (storage?.total ?? 0) - (storage?.free ?? 0)
  const usedGb = Math.round(used / 1024 / 1024 / 1024)
  const totalGb = Math.round((storage?.total ?? 0) / 1024 / 1024 / 1024)
  const usedPercent = storage?.total ? (used / storage.total) * 100 : 0

  const filtered = useMemo(() => {
    const text = keyword.trim().toLowerCase()
    if (!text) return images
    return images.filter((image) => image.name.toLowerCase().includes(text))
  }, [images, keyword])

  const deleteMutation = useMutation({
    mutationFn: (names: string[]) => Promise.all(names.map((name) => api.del('/v1/image', undefined, { name }))),
    onSuccess: () => {
      toast.success('镜像已删除')
      setSelected([])
      queryClient.invalidateQueries({ queryKey: ['images', group] })
    },
    onError: (error) => toast.error('删除失败', errorMessage(error)),
  })

  async function removeImages(names: string[]) {
    if (names.length === 0) return
    const ok = await confirm({
      title: names.length > 1 ? '删除镜像包' : '删除镜像',
      description:
        names.length > 1
          ? `确认删除所选镜像包？所选镜像包为：${names.join('、')}`
          : '确认是否删除该镜像？删除之后，某些服务可能将会无法重新启动！',
      danger: true,
      confirmText: '确认',
    })
    if (ok) deleteMutation.mutate(names)
  }

  async function upload() {
    if (uploadFiles.length === 0) return
    const username = user?.username || 'admin'
    setUploading(true)
    let failed = 0
    for (const file of uploadFiles) {
      const formData = new FormData()
      formData.append('file', file)
      try {
        const token = useAuthStore.getState().token
        const response = await fetch(
          `${API_BASE}/v1/image/upload?storage=${encodeURIComponent(group)}&username=${encodeURIComponent(username)}&type=1`,
          {
            method: 'POST',
            credentials: 'include',
            headers: token ? { token } : undefined,
            body: formData,
          },
        )
        const payload = await response.json().catch(() => null)
        if (!response.ok || (payload && typeof payload === 'object' && 'code' in payload && Number(payload.code) !== 0)) {
          failed += 1
        }
      } catch {
        failed += 1
      }
      setUploadProgress((value) => Math.min(100, value + Math.round(100 / uploadFiles.length)))
    }
    setUploading(false)
    setUploadProgress(0)
    if (failed > 0) toast.error('部分镜像上传失败', `${failed} 个文件未导入`)
    else toast.success('镜像包上传完成', `已提交 ${uploadFiles.length} 个文件`)
    setUploadOpen(false)
    setUploadFiles([])
    queryClient.invalidateQueries({ queryKey: ['images', group] })
  }

  function pickFiles(files: FileList | null) {
    if (!files) return
    setUploadFiles(Array.from(files))
  }

  const columns: Array<Column<RepoItem>> = [
    {
      key: 'index',
      header: '序号',
      width: 70,
      align: 'center',
      fixed: 'left',
      cell: (_row, index) => <span className="text-[14px] text-ink">{index + 1}</span>,
    },
    {
      key: 'name',
      header: '镜像名称',
      width: 220,
      fixed: 'left',
      cell: (row) => (
        <button
          type="button"
          className="text-[14px] text-signal transition-colors hover:text-info"
          onClick={() => setDetailName(row.name)}
        >
          {row.name.split('/').pop()}
        </button>
      ),
    },
    {
      key: 'services',
      header: '所属服务',
      width: 200,
      cell: (row) => <ServiceTagList names={serviceTags(row)} />,
    },
    {
      key: 'tags',
      header: '版本数量',
      width: 100,
      align: 'center',
      cell: (row) => <span className="text-[14px] text-ink">{row.tags_count ?? 0}</span>,
    },
    {
      key: 'last',
      header: '最新版本',
      width: 150,
      cell: (row) => <span className="text-[14px] text-ink">{row.lastVersion || '--'}</span>,
    },
    {
      key: 'user',
      header: '上传用户',
      width: 120,
      align: 'center',
      cell: (row) => <span className="text-[14px] text-ink">{row.lastUserName || '--'}</span>,
    },
    {
      key: 'updated',
      header: '更新时间',
      width: 180,
      cell: (row) => (
        <span className="whitespace-nowrap text-[14px] text-ink">{formatDateTime(row.update_time)}</span>
      ),
    },
    {
      key: 'desc',
      header: '描述',
      width: 200,
      cell: (row) => <span className="block max-w-[260px] truncate text-[14px] text-ink">{row.description || ''}</span>,
    },
    {
      key: 'actions',
      header: '操作',
      width: 120,
      align: 'center',
      fixed: 'right',
      cell: (row) => (
        <button
          type="button"
          className="text-[14px] text-danger transition-colors hover:text-danger"
          onClick={() => removeImages([row.name])}
        >
          删除
        </button>
      ),
    },
  ]

  return (
    <div>
      <PageToolbar
        search={{
          value: keyword,
          onChange: setKeyword,
          placeholder: '请输入镜像名搜索',
          width: 280,
        }}
      >
        {location.pathname.startsWith('/ops/base-service/images') && (
          <Button size="sm" onClick={() => navigate('/ops/base-service')}>
            <ChevronLeft size={11} /> 返回
          </Button>
        )}
        <Button size="sm" variant="signal" onClick={() => setUploadOpen(true)}>
          <Upload size={11} /> 上传镜像包
        </Button>
        <Button size="sm" disabled={selected.length === 0} onClick={() => removeImages(selected)}>
          <Trash2 size={11} /> 删除镜像包
        </Button>
        <Button size="sm" variant="primary" onClick={() => navigate('/mirror/record')}>
          上传记录
        </Button>
        <span className="ml-1 text-[14px] text-ink-3">
          存储容量（{usedGb} G / {totalGb} G）
        </span>
        <span className="h-[10px] w-[180px] overflow-hidden rounded-[2px] bg-paper-3">
          <span
            className="block h-full bg-signal"
            style={{ width: `${Math.min(100, usedPercent)}%` }}
          />
        </span>
        <span className="text-[14px] text-ink">{usedPercent.toFixed(2)}%</span>
        <span className="ml-2 text-[14px] text-ink">镜像数量：{images.length}</span>
      </PageToolbar>

      <Panel bodyClassName="p-0">
        <DataTable
          columns={columns}
          rows={filtered}
          rowKey={(row) => String(row.id ?? row.name)}
          loading={imagesQuery.isLoading}
          pageSize={10}
          scrollBodyHeight="auto"
          selectable
          selectedKeys={selected}
          onSelectionChange={setSelected}
          emptyTitle="暂无数据"
        />
      </Panel>

      <Modal
        open={uploadOpen}
        onOpenChange={(open) => {
          setUploadOpen(open)
          if (!open) {
            setUploadFiles([])
            setUploadProgress(0)
          }
        }}
        title="上传镜像包"
        width={520}
        footer={
          <>
            <Button size="sm" onClick={() => setUploadOpen(false)}>
              取消
            </Button>
            <Button
              size="sm"
              variant="signal"
              disabled={uploadFiles.length === 0}
              loading={uploading}
              onClick={upload}
            >
              确定
            </Button>
          </>
        }
      >
        <label
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault()
            pickFiles(event.dataTransfer.files)
          }}
          className="flex min-h-[260px] cursor-pointer flex-col items-center justify-center gap-3 border border-dashed border-line-strong px-4 py-10 text-mute transition-colors hover:border-signal hover:text-signal"
        >
          <UploadCloud size={30} strokeWidth={1.3} />
          <span className="text-[14px]">
            {uploadFiles.length > 0
              ? uploadFiles.map((file) => file.name).join('、')
              : '单击或拖动文件到该区域以上传'}
          </span>
          <input
            type="file"
            multiple
            accept=".tar,.tar.gz,.gz"
            className="hidden"
            onChange={(event) => {
              pickFiles(event.target.files)
              event.target.value = ''
            }}
          />
        </label>
        {uploading && (
          <div className="mt-3 h-[6px] w-full bg-paper-2">
            <div className="h-full bg-signal" style={{ width: `${uploadProgress}%` }} />
          </div>
        )}
      </Modal>

      <ImageDetailDrawer
        open={!!detailName}
        imageName={detailName || ''}
        onOpenChange={(open) => !open && setDetailName(null)}
      />
    </div>
  )
}
