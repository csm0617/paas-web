import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, Trash2, Upload, UploadCloud } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, API_BASE, errorMessage } from '@/lib/api'
import { useAuthStore } from '@/stores/auth'
import { toast } from '@/stores/toast'
import { DataTable, type Column } from '@/components/DataTable'
import { Button, Modal, PageToolbar, Panel, useConfirm } from '@/components/ui'
import { ImageDetailDrawer, ServiceTagList, serviceTags, type RepoItem } from '@/pages/mirror/MirrorPage'

// 厂商「框架服务 → 系统镜像组」使用的仓库存储名
const STORAGE = 'system_containers'

function formatDateTime(value?: string | number | null) {
  if (value === undefined || value === null || value === '') return '--'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '--'
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(
    date.getMinutes(),
  )}:${pad(date.getSeconds())}`
}

export default function SystemImagesPage() {
  const navigate = useNavigate()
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

  const imagesQuery = useQuery({
    queryKey: ['system-images'],
    queryFn: () =>
      api.get<{ list: RepoItem[]; total: number }>('/v1/image/repositories', {
        storage: STORAGE,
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
      queryClient.invalidateQueries({ queryKey: ['system-images'] })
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
      confirmText: '确定',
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
          `${API_BASE}/v1/image/upload?storage=${encodeURIComponent(STORAGE)}&username=${encodeURIComponent(username)}&type=1`,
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
    queryClient.invalidateQueries({ queryKey: ['system-images'] })
  }

  function pickFiles(files: FileList | null) {
    if (!files) return
    setUploadFiles(Array.from(files))
  }

  // 列宽与厂商系统镜像组一致：左侧勾选+序号+镜像名称固定，右侧操作固定
  const columns: Array<Column<RepoItem>> = [
    {
      key: 'index',
      header: '序号',
      width: 80,
      align: 'center',
      fixed: 'left',
      cell: (_row, index) => <span className="text-[14px] text-ink">{index + 1}</span>,
    },
    {
      key: 'name',
      header: '镜像名称',
      width: 200,
      align: 'center',
      fixed: 'left',
      cell: (row) => (
        <button
          type="button"
          className="block w-full truncate text-[14px] text-signal transition-colors hover:text-info"
          title={row.name.split('/').pop()}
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
      align: 'center',
      cell: (row) => <ServiceTagList names={serviceTags(row)} />,
    },
    {
      key: 'tags',
      header: '版本数量',
      width: 150,
      align: 'center',
      cell: (row) => <span className="text-[14px] text-ink">{row.tags_count ?? 0}</span>,
    },
    {
      key: 'last',
      header: '最新版本',
      width: 200,
      align: 'center',
      cell: (row) => (
        <span className="block truncate text-[14px] text-ink" title={row.lastVersion || '--'}>
          {row.lastVersion || '--'}
        </span>
      ),
    },
    {
      key: 'user',
      header: '上传用户',
      width: 100,
      align: 'center',
      cell: (row) => <span className="text-[14px] text-ink">{row.lastUserName || '--'}</span>,
    },
    {
      key: 'updated',
      header: '更新时间',
      width: 200,
      align: 'center',
      cell: (row) => (
        <span className="whitespace-nowrap text-[14px] text-ink">{formatDateTime(row.update_time)}</span>
      ),
    },
    {
      key: 'desc',
      header: '描述',
      width: 280,
      align: 'center',
      cell: (row) => (
        <span className="block truncate text-[14px] text-ink" title={row.description || ''}>
          {row.description || ''}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '操作',
      width: 200,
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
        <Button size="sm" variant="primary" onClick={() => navigate('/ops/base-service')}>
          <ChevronLeft size={11} /> 返回
        </Button>
        <Button size="sm" variant="primary" onClick={() => setUploadOpen(true)}>
          <Upload size={11} /> 上传镜像包
        </Button>
        <Button size="sm" disabled={selected.length === 0} onClick={() => removeImages(selected)}>
          <Trash2 size={11} /> 删除镜像包
        </Button>
        <Button size="sm" variant="primary" onClick={() => navigate('/ops/base-service/record')}>
          上传记录
        </Button>
        <span className="ml-1 text-[14px] text-ink-3">
          存储容量（{usedGb} G / {totalGb} G）
        </span>
        <span className="h-[10px] w-[140px] overflow-hidden rounded-[2px] bg-paper-3">
          <span className="block h-full bg-signal" style={{ width: `${Math.min(100, usedPercent)}%` }} />
        </span>
        <span className="text-[14px] text-ink">{usedPercent.toFixed(2)}%</span>
        <span className="text-[14px] text-ink">镜像数量：{images.length}</span>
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
              variant="primary"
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
