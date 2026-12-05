import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  File as FileIcon,
  Folder,
  FolderPlus,
  Inbox,
  StepBack,
  Trash2,
  Upload,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api, API_BASE, FILE_API_BASE, errorMessage } from '@/lib/api'
import { formatDate } from '@/lib/format'
import { Button, FormRow, Modal, PageToolbar, useConfirm } from '@/components/ui'
import { toast } from '@/stores/toast'
import { useAuthStore } from '@/stores/auth'
import { cn } from '@/lib/utils'

/** 文件服务对象：根目录是「文件夹」，进入后是「文件」 */
interface FileProject {
  id: string
  name: string
  createdAt?: number
  updatedAt?: number | null
  size?: number
  deleted?: boolean
}

interface FileListResponse {
  fileItems?: FileProject[]
  list?: FileProject[]
  total?: number
}

const PAGE_SIZE = 10
const BLUE_HEADER = { background: 'var(--color-head)', borderBottomColor: 'var(--color-line)' }

function formatSize(size?: number) {
  if (!size) return ''
  if (size < 1024) return `${size}B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(2)}K`
  if (size < 1024 * 1024 * 1024) return `${(size / 1024 / 1024).toFixed(2)}M`
  return `${(size / 1024 / 1024 / 1024).toFixed(2)}G`
}

/** 与厂商一致：隐藏页面 /software/file 文件管理 */
export default function FileManagerPage() {
  const confirm = useConfirm()
  const queryClient = useQueryClient()
  const token = useAuthStore((state) => state.token)
  const [projectId, setProjectId] = useState('')
  const [page, setPage] = useState(1)
  const [keyword, setKeyword] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [selected, setSelected] = useState<string[]>([])

  const [folderOpen, setFolderOpen] = useState(false)
  const [folderName, setFolderName] = useState('')
  const [folderError, setFolderError] = useState<string | null>(null)

  const [uploadOpen, setUploadOpen] = useState(false)
  const [uploadFile, setUploadFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const uploadAbort = useRef<(() => void) | null>(null)

  const inside = projectId !== ''

  const listQuery = useQuery({
    queryKey: ['file-manager', projectId, page, keyword],
    queryFn: () =>
      inside
        ? api.get<FileListResponse>(`${FILE_API_BASE}/v1/pub/file/list`, { projectId, page, size: PAGE_SIZE, keyword })
        : api.get<FileListResponse>('/v1/pub/file_project', { page, size: PAGE_SIZE, keyword }),
  })

  const rows = (inside ? listQuery.data?.fileItems : listQuery.data?.list) ?? []
  const total = listQuery.data?.total ?? 0
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const loading = listQuery.isLoading

  useEffect(() => {
    setPage(1)
    setSelected([])
  }, [projectId])

  function refresh() {
    queryClient.invalidateQueries({ queryKey: ['file-manager'] })
  }

  function submitSearch() {
    setPage(1)
    setSelected([])
    setKeyword(searchInput.trim())
  }

  function enterFolder(row: FileProject) {
    setProjectId(row.id)
    setSearchInput('')
    setKeyword('')
  }

  function goBack() {
    setProjectId('')
    setSearchInput('')
    setKeyword('')
  }

  const createFolder = useMutation({
    mutationFn: () => api.post('/v1/pub/file_project', { name: folderName.trim() }),
    onSuccess: () => {
      toast.success('文件夹创建成功')
      setFolderOpen(false)
      setFolderName('')
      setFolderError(null)
      refresh()
    },
    onError: (error) => toast.error('创建失败', errorMessage(error)),
  })

  function submitFolder() {
    if (!folderName.trim()) {
      setFolderError('请输入文件夹名称')
      return
    }
    setFolderError(null)
    createFolder.mutate()
  }

  const deleteFiles = useMutation({
    mutationFn: (ids: string[]) => api.del(`${FILE_API_BASE}/v1/pub/file/delete`, ids),
    onSuccess: () => {
      toast.success('删除成功')
      setSelected([])
      refresh()
    },
    onError: (error) => toast.error('删除失败', errorMessage(error)),
  })

  async function confirmDelete() {
    if (selected.length === 0) return
    const ok = await confirm({
      title: '删除文件',
      description: '确认删除该文件？',
      danger: true,
      confirmText: '删除',
    })
    if (ok) deleteFiles.mutate(selected)
  }

  function download(row: FileProject) {
    window.open(`${FILE_API_BASE}/v1/pub/file/download/${row.id}?token=${encodeURIComponent(token || '')}`, '_blank')
  }

  function closeUpload() {
    uploadAbort.current?.()
    uploadAbort.current = null
    setUploadOpen(false)
    setUploadFile(null)
    setUploading(false)
    setProgress(0)
  }

  function startUpload() {
    if (!uploadFile || !projectId) return
    const form = new FormData()
    form.append('file', uploadFile)
    const xhr = new XMLHttpRequest()
    uploadAbort.current = () => xhr.abort()
    setUploading(true)
    setProgress(0)
    xhr.open('POST', `${FILE_API_BASE}/v1/pub/file/upload/${projectId}`)
    if (token) xhr.setRequestHeader('token', token)
    xhr.upload.onprogress = (event) => {
      if (event.total) setProgress(Math.round((event.loaded / event.total) * 100))
    }
    xhr.onload = () => {
      let payload: { code?: number; msg?: string } | null = null
      try {
        payload = JSON.parse(xhr.responseText)
      } catch {
        payload = null
      }
      setUploading(false)
      uploadAbort.current = null
      if (xhr.status >= 200 && xhr.status < 300 && payload?.code === 0) {
        toast.success('上传成功')
        closeUpload()
        refresh()
      } else {
        toast.error('上传失败', payload?.msg || `请求失败 (${xhr.status})`)
      }
    }
    xhr.onerror = () => {
      setUploading(false)
      toast.error('上传失败', '无法连接文件服务')
    }
    xhr.send(form)
  }

  const allSelected = rows.length > 0 && selected.length === rows.length

  return (
    <div>
      <PageToolbar
        className="mb-6"
        search={{
          value: searchInput,
          onChange: setSearchInput,
          placeholder: '请输入文件夹或文件名搜索',
          width: 349,
          onSubmit: submitSearch,
        }}
      >
        <Button
          size="sm"
          variant="primary"
          disabled={inside}
          onClick={() => {
            setFolderName('')
            setFolderError(null)
            setFolderOpen(true)
          }}
        >
          <FolderPlus size={11} /> 新增文件夹
        </Button>
        <Button size="sm" variant="primary" disabled={!inside} onClick={() => setUploadOpen(true)}>
          <Upload size={11} /> 上传文件
        </Button>
        <Button
          size="sm"
          className="btn-danger-solid"
          disabled={!inside || selected.length === 0}
          onClick={confirmDelete}
        >
          <Trash2 size={11} /> 删除文件
        </Button>
        <Button size="sm" variant="primary" disabled={!inside} onClick={goBack}>
          <StepBack size={11} /> 返回上级
        </Button>
      </PageToolbar>

      <div className="bg-[#182445]">
        <table className="w-full table-fixed border-collapse text-[14px]">
          <thead>
            <tr className="h-[30px] bg-[#1d335d] text-white/85">
              {inside && (
                <th className="w-[40px] border-b border-[#303030] px-4">
                  <input
                    type="checkbox"
                    aria-label="全选"
                    className="h-[14px] w-[14px] accent-[#1670c2]"
                    checked={allSelected}
                    onChange={(event) => setSelected(event.target.checked ? rows.map((row) => row.id) : [])}
                  />
                </th>
              )}
              <th className={cn('border-b border-[#303030] px-2 text-left font-semibold', inside ? 'w-[27%]' : 'w-[29%]')}>
                文件名
              </th>
              <th className="w-[24%] border-b border-[#303030] px-2 text-center font-semibold">大小</th>
              <th className="w-[24%] border-b border-[#303030] px-2 text-center font-semibold">MODIFICATION_TIME</th>
              <th className={cn('border-b border-[#303030] px-2 text-center font-semibold', inside ? 'w-[25%]' : 'w-[23%]')}>
                行为
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const isFile = inside
              const checked = selected.includes(row.id)
              return (
                <tr key={row.id} className="h-[65px] text-white/85">
                  {inside && (
                    <td className="border-b border-[#3a6288] px-4">
                      <input
                        type="checkbox"
                        aria-label={`选择 ${row.name}`}
                        className="h-[14px] w-[14px] accent-[#1670c2]"
                        checked={checked}
                        onChange={(event) =>
                          setSelected((prev) =>
                            event.target.checked ? [...prev, row.id] : prev.filter((id) => id !== row.id),
                          )
                        }
                      />
                    </td>
                  )}
                  <td className="border-b border-[#3a6288] px-4">
                    <button
                      type="button"
                      onClick={() => {
                        if (!isFile) enterFolder(row)
                      }}
                      className={cn(
                        'flex max-w-full items-center gap-2 px-[15px] py-1 text-left text-white/85',
                        !isFile && 'cursor-pointer transition-colors hover:bg-white/[0.08]',
                      )}
                    >
                      {isFile ? <FileIcon size={14} className="flex-none" /> : <Folder size={14} className="flex-none" />}
                      <span className="truncate">{row.name}</span>
                    </button>
                  </td>
                  <td className="border-b border-[#3a6288] px-4 text-center">{isFile ? formatSize(row.size) : ''}</td>
                  <td className="border-b border-[#3a6288] px-4 text-center">
                    {row.updatedAt ? formatDate(row.updatedAt) : ''}
                  </td>
                  <td className="border-b border-[#3a6288] px-4 text-center">
                    {isFile ? (
                      <button
                        type="button"
                        className="text-white/85 transition-colors hover:text-[#4aa3f0]"
                        onClick={() => download(row)}
                      >
                        下载
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="text-white/85 transition-colors hover:text-[#4aa3f0]"
                        onClick={() => enterFolder(row)}
                      >
                        进入
                      </button>
                    )}
                  </td>
                </tr>
              )
            })}
            {!loading && rows.length === 0 && (
              <tr className="h-[65px]">
                <td colSpan={inside ? 5 : 4} className="border-b border-[#3a6288] text-center text-white/85">
                  暂无数据
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex h-[30px] items-center justify-end text-[16px]">
        <PagerButton disabled={page <= 1} label="首页" onClick={() => setPage(1)}>
          <ChevronsLeft size={16} />
        </PagerButton>
        <PagerButton disabled={page <= 1} label="上一页" onClick={() => setPage((value) => Math.max(1, value - 1))}>
          <ChevronLeft size={16} />
        </PagerButton>
        <span className="mx-1 text-white">
          当前第{' '}
          <span className="text-[#2db7f5]">
            {page} / {lastPage}
          </span>{' '}
          页
        </span>
        <PagerButton disabled={page >= lastPage} label="下一页" onClick={() => setPage((value) => Math.min(lastPage, value + 1))}>
          <ChevronRight size={16} />
        </PagerButton>
        <PagerButton disabled={page >= lastPage} label="末页" onClick={() => setPage(lastPage)}>
          <ChevronsRight size={16} />
        </PagerButton>
      </div>

      <Modal
        open={folderOpen}
        onOpenChange={setFolderOpen}
        title="新增文件夹"
        width={520}
        titleAlign="center"
        headerClassName="h-[30px] border-b-0 py-0"
        headerStyle={BLUE_HEADER}
        bodyStyle={{ padding: 20 }}
        footerClassName="border-t-0 bg-transparent"
        footer={
          <>
            <Button size="sm" onClick={() => setFolderOpen(false)}>
              取消
            </Button>
            <Button size="sm" variant="primary" loading={createFolder.isPending} onClick={submitFolder}>
              确定
            </Button>
          </>
        }
      >
        <FormRow label="文件夹名称" labelWidth={110}>
          <input
            className="field h-8"
            autoFocus
            value={folderName}
            onChange={(event) => {
              setFolderName(event.target.value)
              setFolderError(null)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') submitFolder()
            }}
          />
          {folderError && <div className="mt-1 text-[14px] text-[#ff5c5c]">{folderError}</div>}
        </FormRow>
      </Modal>

      <Modal
        open={uploadOpen}
        onOpenChange={(open) => (open ? setUploadOpen(true) : closeUpload())}
        title="上传文件"
        width={520}
        titleAlign="center"
        headerClassName="h-[30px] border-b-0 py-0"
        headerStyle={BLUE_HEADER}
        bodyStyle={{ padding: 20 }}
        footerClassName="border-t-0 bg-transparent"
        footer={
          <>
            <Button size="sm" disabled={uploading} onClick={closeUpload}>
              取消
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={!uploadFile || uploading}
              loading={uploading}
              onClick={startUpload}
            >
              确定
            </Button>
          </>
        }
      >
        <label
          className="flex h-[300px] cursor-pointer flex-col items-center justify-center gap-2.5 border border-dashed border-[#3a6288] bg-[#182445] text-center transition-colors hover:border-[#177ddc]"
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault()
            const file = event.dataTransfer.files?.[0]
            if (file) setUploadFile(file)
          }}
        >
          <input
            type="file"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) setUploadFile(file)
              event.target.value = ''
            }}
          />
          <Inbox size={48} className="text-[#4aa3f0]" />
          <span className="text-[14px] text-white/85">
            {uploadFile ? uploadFile.name : '单击或拖动文件到该区域以上传'}
          </span>
        </label>
        {uploading && (
          <div className="mt-3 flex items-center gap-2.5">
            <div className="h-2 flex-1 overflow-hidden rounded-full border border-line bg-[#0d1f2f]">
              <div className="h-full bg-[#177ddc] transition-[width] duration-300" style={{ width: `${progress}%` }} />
            </div>
            <span className="w-9 flex-none text-right text-[12px] text-ink-3">{progress}%</span>
          </div>
        )}
      </Modal>
    </div>
  )
}

function PagerButton({
  disabled,
  label,
  onClick,
  children,
}: {
  disabled: boolean
  label: string
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'inline-flex h-4 items-center justify-center px-[5px] transition-colors',
        disabled ? 'cursor-default text-[#919191]' : 'text-white hover:text-[#2db7f5]',
      )}
    >
      {children}
    </button>
  )
}
