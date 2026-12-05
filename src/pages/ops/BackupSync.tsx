import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, AlignLeft, CloudUpload, Download, HelpCircle, Inbox, Loader2, Trash2, Upload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { api, API_BASE, errorMessage } from '@/lib/api'
import { useAuthStore } from '@/stores/auth'
import { toast } from '@/stores/toast'
import type { BackupItem } from '@/types'
import { DataTable, type Column } from '@/components/DataTable'
import { PasswordPrompt } from '@/components/PasswordPrompt'
import { Button, FormRow, Modal, Panel, useConfirm } from '@/components/ui'
import { cn } from '@/lib/utils'

interface BackupLogItem {
  type?: string
  module?: string
  message?: string
  timestamp?: number
}

interface RestoreQueueItem {
  uid: string
  file: File
  progress: number
  status: 'ready' | 'uploading' | 'done' | 'error'
}

interface ExportTask {
  uid: string
  dataKey: string
  typeName: string
  fileName: string
  progress: number
  status: number
}

const EXPORT_STATUS: Record<number, string> = {
  0: '未开始',
  1: '导出中',
  2: '已完成',
  3: '导出失败',
  4: '校验失败',
  5: '获取文件信息失败',
  6: '文件不存在',
  7: '生成临时文件失败',
}

const SYNC_DATA = [
  { key: 'role', label: '席位数据' },
  { key: 'user', label: '用户数据' },
  { key: 'sub_role', label: '子角色数据' },
  { key: 'software', label: '应用数据' },
  { key: 'mirror', label: '镜像数据' },
  { key: 'client', label: '客户端应用包' },
  { key: 'service', label: '服务数据' },
  { key: 'configmap', label: '配置组数据' },
  { key: 'network', label: '网络配置' },
  { key: 'database', label: '数据库数据' },
]

const BASE_KEYS = ['user', 'role', 'sub_role', 'software']

function formatDateTime(value?: string | number | null) {
  if (value === undefined || value === null || value === '') return '--'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '--'
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(
    date.getMinutes(),
  )}:${pad(date.getSeconds())}`
}

// 厂商归档大小格式：0 B / 4.61 kB / 1.20 MB
function formatBackupSize(bytes?: number | null) {
  if (!bytes) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} kB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(2)} MB`
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`
}

function restoreKeyOf(name: string) {
  const lower = name.toLowerCase()
  if (lower.endsWith('.tar') || lower.endsWith('.tar.gz') || lower.endsWith('.gz')) return 'image'
  if (lower.startsWith('sub_role')) return 'sub_role'
  if (lower.startsWith('user')) return 'user'
  if (lower.startsWith('role')) return 'role'
  if (lower.startsWith('software')) return 'software'
  if (lower.includes('configmap')) return 'configmap'
  if (lower.includes('database') || lower.includes('business') || lower.includes('paas')) return 'database'
  return 'warehouse'
}

function uploadWithProgress(url: string, file: File, onProgress: (percent: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', url)
    xhr.withCredentials = true
    const token = useAuthStore.getState().token
    if (token) xhr.setRequestHeader('token', token)
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100))
    }
    xhr.onload = () => {
      let ok = xhr.status >= 200 && xhr.status < 300
      let message = ''
      try {
        const payload = JSON.parse(xhr.responseText)
        if (payload && typeof payload === 'object' && 'code' in payload && Number(payload.code) !== 0) {
          ok = false
          message = String(payload.msg || '')
        }
      } catch {
        /* 非 JSON 响应按 HTTP 状态判断 */
      }
      if (ok) resolve()
      else reject(new Error(message || `上传失败 (${xhr.status})`))
    }
    xhr.onerror = () => reject(new Error('上传失败'))
    const form = new FormData()
    form.append('file', file)
    xhr.send(form)
  })
}

function downloadWithProgress(
  dataKey: string,
  fileName: string,
  onProgress: (percent: number) => void,
) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${API_BASE}/v1/backup/singleDownload`)
    xhr.withCredentials = true
    xhr.responseType = 'blob'
    xhr.setRequestHeader('Content-Type', 'application/json')
    const token = useAuthStore.getState().token
    if (token) xhr.setRequestHeader('token', token)
    xhr.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100))
    }
    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new Error(`导出失败 (${xhr.status})`))
        return
      }
      const url = URL.createObjectURL(xhr.response)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = fileName
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1_000)
      onProgress(100)
      resolve()
    }
    xhr.onerror = () => reject(new Error('导出失败'))
    xhr.send(JSON.stringify({ dataKey }))
  })
}

function LogViewer({ lines }: { lines: string[] }) {
  const ref = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const element = ref.current
    if (element) element.scrollTop = element.scrollHeight
  }, [lines.length])

  return (
    <div ref={ref} className="h-[600px] overflow-auto bg-[#1e1e1e] font-mono text-[12px] leading-[18px]">
      {lines.length === 0 ? (
        <div className="flex h-full items-center justify-center text-[14px] text-mute">暂无日志</div>
      ) : (
        lines.map((line, index) => (
          <div key={index} className="flex min-w-max">
            <span className="sticky left-0 w-[62px] flex-none select-none bg-[#1e1e1e] pr-3 text-right text-[#858585]">
              {index + 1}
            </span>
            <span className="whitespace-pre pr-4 text-[#d4d4d4]">{line}</span>
          </div>
        ))
      )}
    </div>
  )
}

export default function BackupSyncPage() {
  const location = useLocation()
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const mode = location.pathname.includes('/sync') ? 'sync' : 'backup'
  const user = useAuthStore((state) => state.user)

  /* ---------------------------- 备份还原 ---------------------------- */
  const [logType, setLogType] = useState<'backup' | 'recovery' | null>(null)
  const [restoreRow, setRestoreRow] = useState<BackupItem | null>(null)
  const [restoreFile, setRestoreFile] = useState<File | null>(null)
  const [restoring, setRestoring] = useState(false)
  const [restoreDragging, setRestoreDragging] = useState(false)
  const [resetTarget, setResetTarget] = useState<{ type: 'all' } | { type: 'row'; row: BackupItem } | null>(null)
  const [oneKeyOpen, setOneKeyOpen] = useState(false)
  const [queue, setQueue] = useState<RestoreQueueItem[]>([])
  const [uploadingQueue, setUploadingQueue] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [exportRows, setExportRows] = useState<ExportTask[]>([])
  const [exportSelected, setExportSelected] = useState<string[]>([])
  const [exporting, setExporting] = useState(false)
  const restoreRef = useRef<HTMLInputElement | null>(null)
  const queueRef = useRef<HTMLInputElement | null>(null)

  /* ---------------------------- 数据同步 ---------------------------- */
  const [baseUrl, setBaseUrl] = useState('')
  const [connected, setConnected] = useState(false)
  const [syncMode, setSyncMode] = useState(0)
  const [selectedData, setSelectedData] = useState<string[]>([])
  const [syncing, setSyncing] = useState(false)

  const backupsQuery = useQuery({
    queryKey: ['backups'],
    queryFn: () => api.get<{ list: BackupItem[]; total: number }>('/v1/backup/list', { page: 1, size: 100 }),
    enabled: mode === 'backup',
  })

  const logsQuery = useQuery({
    queryKey: ['backup-logs', logType],
    queryFn: () =>
      api.get<{ list?: BackupLogItem[] }>(logType === 'backup' ? '/v1/backup/backupLogs' : '/v1/backup/recoveryLogs'),
    enabled: !!logType,
    refetchInterval: 2_000,
  })

  const syncStatusQuery = useQuery({
    queryKey: ['sync-status'],
    queryFn: () => api.get<{ syncing?: boolean; current?: number; total?: number }>('/v1/sync/status'),
    enabled: mode === 'sync',
    refetchInterval: 3_000,
  })

  const backups = backupsQuery.data?.list ?? []
  const logLines = (logsQuery.data?.list ?? []).map(
    (item) => `[${formatDateTime(item.timestamp)}] [${item.module || 'backup'}] ${item.message || ''}`,
  )
  const ipValid = /^((25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(25[0-5]|2[0-4]\d|[01]?\d\d?)$/.test(baseUrl.trim())
  const isSyncing = syncing || !!syncStatusQuery.data?.syncing

  const backupAllMutation = useMutation({
    mutationFn: () => api.post('/v1/backup'),
    onSuccess: () => {
      toast.success('备份任务已提交', '平台将在后台生成数据归档')
      queryClient.invalidateQueries({ queryKey: ['backups'] })
    },
    onError: (error) => toast.error('备份失败', errorMessage(error)),
  })

  const backupOneMutation = useMutation({
    mutationFn: (key: string) => {
      const path = BASE_KEYS.includes(key) ? '/v1/backup/singleBaseData' : '/v1/backup/singleService'
      return api.post(path, undefined, { key })
    },
    onSuccess: () => {
      toast.success('备份任务已提交')
      queryClient.invalidateQueries({ queryKey: ['backups'] })
    },
    onError: (error) => toast.error('备份失败', errorMessage(error)),
  })

  const resetAllMutation = useMutation({
    mutationFn: () => api.post('/v1/backup/reset'),
    onSuccess: () => toast.success('重置任务已提交'),
    onError: (error) => toast.error('重置失败', errorMessage(error)),
  })

  const resetOneMutation = useMutation({
    mutationFn: (key: string) => api.post('/v1/backup/singleReset', undefined, { key }),
    onSuccess: () => {
      toast.success('重置任务已提交')
      queryClient.invalidateQueries({ queryKey: ['backups'] })
    },
    onError: (error) => toast.error('重置失败', errorMessage(error)),
  })

  const syncMutation = useMutation({
    mutationFn: () =>
      api.post('/v1/sync', {
        baseUrl: baseUrl.trim(),
        sync: syncMode,
        data: selectedData,
        userName: user?.username || 'admin',
      }),
    onSuccess: () => {
      setSyncing(true)
      toast.success('同步任务已启动')
      syncStatusQuery.refetch()
      window.setTimeout(() => setSyncing(false), 4_000)
    },
    onError: (error) => toast.error('同步失败', errorMessage(error)),
  })

  const connectMutation = useMutation({
    mutationFn: async () => {
      const url = baseUrl.trim()
      const ping = await api.get<boolean>('/v1/pub/ping', { url })
      if (!ping) throw new Error('连接失败')
      const hasDatabase = await api.get<boolean>('/v1/sync/database/exist', { url }).catch(() => false)
      return hasDatabase
    },
    onSuccess: (hasDatabase) => {
      setConnected(true)
      toast.success('连接成功')
      if (!hasDatabase) setSelectedData((prev) => prev.filter((key) => key !== 'database'))
    },
    onError: (error) => {
      setConnected(false)
      toast.error('连接失败', errorMessage(error))
    },
  })

  async function downloadBackupFile(row: BackupItem) {
    try {
      await downloadWithProgress(row.databaseKey, row.databaseFilename || `${row.databaseKey}.zip`, () => undefined)
      toast.success('导出成功', row.databaseName)
    } catch (error) {
      toast.error('导出失败', errorMessage(error))
    }
  }

  async function openExportList() {
    const ok = await confirm({
      title: '提示',
      description: (
        <div className="space-y-1">
          <div>在导出之前，请确保已进行备份操作，否则将会导出上次的备份数据！</div>
          <div className="text-[#ff5c5c]">
            注意：若在导出过程中出现某项的下载进度卡住了，请关闭弹窗，把已经下载好的文件从下载列表中删除，重新导出。
          </div>
        </div>
      ),
      confirmText: '确定',
    })
    if (!ok) return
    setExportRows(
      backups.map((row) => ({
        uid: `${row.databaseKey}-${row.id}`,
        dataKey: row.databaseKey,
        typeName: row.databaseName,
        fileName: row.databaseFilename || `${row.databaseKey}.zip`,
        progress: 0,
        status: 0,
      })),
    )
    setExportSelected([])
    setExportOpen(true)
  }

  async function startExport() {
    if (exportRows.length === 0 || exporting) return
    setExporting(true)
    for (const task of exportRows) {
      setExportRows((prev) =>
        prev.map((row) => (row.uid === task.uid ? { ...row, progress: 0, status: 1 } : row)),
      )
      try {
        await downloadWithProgress(task.dataKey, task.fileName, (percent) =>
          setExportRows((prev) =>
            prev.map((row) => (row.uid === task.uid ? { ...row, progress: percent } : row)),
          ),
        )
        setExportRows((prev) => prev.map((row) => (row.uid === task.uid ? { ...row, status: 2 } : row)))
      } catch {
        setExportRows((prev) => prev.map((row) => (row.uid === task.uid ? { ...row, status: 3 } : row)))
      }
    }
    setExporting(false)
    toast.success('导出任务已完成')
  }

  async function restoreOne() {
    if (!restoreRow) return
    const key = restoreRow.databaseKey
    const token = useAuthStore.getState().token
    setRestoring(true)
    try {
      if (key === 'database') {
        await api.post('/v1/backup/singleService', undefined, { key })
      } else if (key === 'image') {
        if (!restoreFile) throw new Error('请选择镜像包文件')
        const storage = restoreFile.name.includes('_') ? restoreFile.name.split('_')[0] : 'gaop'
        const formData = new FormData()
        formData.append('file', restoreFile)
        const response = await fetch(
          `${API_BASE}/v1/image/upload?storage=${encodeURIComponent(storage)}&username=${encodeURIComponent(
            user?.username || 'admin',
          )}&type=2`,
          { method: 'POST', credentials: 'include', headers: token ? { token } : undefined, body: formData },
        )
        if (!response.ok) throw new Error(`还原失败 (${response.status})`)
      } else {
        if (!restoreFile) throw new Error('请选择备份文件')
        const path =
          key === 'user'
            ? '/v1/user/import?isCover=true'
            : key === 'role'
              ? '/v1/role/import?isCover=true'
              : key === 'sub_role'
                ? '/v1/sub_role/import?isCover=true'
                : key === 'configmap'
                  ? '/v1/config_map/import'
                  : '/v1/pub/import'
        await uploadWithProgress(`${API_BASE}${path}`, restoreFile, () => undefined)
      }
      toast.success('数据还原完成', restoreRow.databaseName)
      setRestoreRow(null)
      setRestoreFile(null)
      queryClient.invalidateQueries({ queryKey: ['backups'] })
    } catch (error) {
      toast.error('还原失败', errorMessage(error))
    } finally {
      setRestoring(false)
    }
  }

  function pickQueueFiles(files: FileList | null) {
    if (!files) return
    const next = Array.from(files).map((file) => ({
      uid: `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 8)}`,
      file,
      progress: 0,
      status: 'ready' as const,
    }))
    setQueue((prev) => [...prev, ...next])
  }

  async function uploadQueue() {
    if (queue.length === 0) return
    setUploadingQueue(true)
    let failed = 0
    for (const item of queue) {
      if (item.status === 'done') continue
      setQueue((prev) => prev.map((row) => (row.uid === item.uid ? { ...row, status: 'uploading' } : row)))
      try {
        const key = restoreKeyOf(item.file.name)
        if (key === 'database') {
          await api.post('/v1/backup/singleService', undefined, { key: 'database' })
          setQueue((prev) =>
            prev.map((row) => (row.uid === item.uid ? { ...row, progress: 100, status: 'done' } : row)),
          )
        } else if (key === 'image') {
          const storage = item.file.name.includes('_') ? item.file.name.split('_')[0] : 'gaop'
          const url = `${API_BASE}/v1/image/upload?storage=${encodeURIComponent(storage)}&username=${encodeURIComponent(
            user?.username || 'admin',
          )}&type=2`
          await uploadWithProgress(url, item.file, (percent) =>
            setQueue((prev) => prev.map((row) => (row.uid === item.uid ? { ...row, progress: percent } : row))),
          )
          setQueue((prev) => prev.map((row) => (row.uid === item.uid ? { ...row, status: 'done' } : row)))
        } else {
          const path =
            key === 'user'
              ? '/v1/user/import?isCover=true'
              : key === 'role'
                ? '/v1/role/import?isCover=true'
                : key === 'sub_role'
                  ? '/v1/sub_role/import?isCover=true'
                  : key === 'configmap'
                    ? '/v1/config_map/import'
                    : '/v1/pub/import'
          await uploadWithProgress(`${API_BASE}${path}`, item.file, (percent) =>
            setQueue((prev) => prev.map((row) => (row.uid === item.uid ? { ...row, progress: percent } : row))),
          )
          setQueue((prev) => prev.map((row) => (row.uid === item.uid ? { ...row, status: 'done' } : row)))
        }
      } catch {
        failed += 1
        setQueue((prev) => prev.map((row) => (row.uid === item.uid ? { ...row, status: 'error' } : row)))
      }
    }
    setUploadingQueue(false)
    queryClient.invalidateQueries({ queryKey: ['backups'] })
    if (failed > 0) toast.error('部分文件还原失败', `${failed} 个文件未导入`)
    else toast.success('数据还原完成')
  }

  async function oneKeyBackup() {
    backupAllMutation.mutate()
  }

  async function oneKeyReset() {
    setResetTarget({ type: 'all' })
  }

  const backupColumns: Array<Column<BackupItem>> = [
    {
      key: 'name',
      header: '数据名称',
      width: 198,
      align: 'center',
      cell: (row) => <span className="text-[14px] text-ink">{row.databaseName}</span>,
    },
    {
      key: 'size',
      header: '数据大小',
      width: 171,
      align: 'center',
      cell: (row) => <span className="text-[14px] text-ink">{formatBackupSize(row.size)}</span>,
    },
    {
      key: 'time',
      header: '最后一次保存时间',
      width: 320,
      align: 'center',
      cell: (row) => (
        <span className="whitespace-nowrap text-[14px] text-ink">
          {row.updatedAt ? formatDateTime(row.updatedAt) : '--'}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '操作',
      width: 540,
      align: 'center',
      cell: (row) => (
        <div className="flex items-center justify-center gap-6">
          <button
            type="button"
            className="text-[14px] text-[#4aa3f0] transition-colors hover:text-[#7cc4ff]"
            onClick={() => backupOneMutation.mutate(row.databaseKey)}
          >
            备份
          </button>
          <button
            type="button"
            className="text-[14px] text-[#4aa3f0] transition-colors hover:text-[#7cc4ff]"
            onClick={() => downloadBackupFile(row)}
          >
            导出
          </button>
          <button
            type="button"
            className="text-[14px] text-[#4aa3f0] transition-colors hover:text-[#7cc4ff]"
            onClick={() => {
              setRestoreFile(null)
              setRestoreRow(row)
            }}
          >
            还原
          </button>
          <button
            type="button"
            className="text-[14px] text-[#ff7b7b] transition-colors hover:text-[#ff9a9a]"
            onClick={() => setResetTarget({ type: 'row', row })}
          >
            重置
          </button>
        </div>
      ),
    },
  ]

  const queueColumns: Array<Column<RestoreQueueItem>> = [
    {
      key: 'name',
      header: '上传文件名称',
      width: 408,
      align: 'center',
      cell: (row) => <span className="text-[14px] text-ink">{row.file.name}</span>,
    },
    {
      key: 'progress',
      header: '上传进度',
      width: 408,
      align: 'center',
      cell: (row) => (
        <div className="flex items-center gap-2">
          <div className="h-[6px] flex-1 overflow-hidden rounded-[3px] bg-[#0d2033]">
            <div className="h-full bg-[#1670c2] transition-all" style={{ width: `${row.progress}%` }} />
          </div>
          <span className="w-9 text-right text-[14px] text-ink-3">{row.progress}%</span>
        </div>
      ),
    },
    {
      key: 'status',
      header: '状态',
      width: 160,
      align: 'center',
      cell: (row) => {
        const label =
          row.status === 'done'
            ? '已完成'
            : row.status === 'uploading'
              ? '上传中'
              : row.status === 'error'
                ? '上传失败'
                : '待上传'
        return (
          <span
            className={cn(
              'text-[14px]',
              row.status === 'done' && 'text-[#6cc06c]',
              row.status === 'error' && 'text-[#ff7b7b]',
              (row.status === 'ready' || row.status === 'uploading') && 'text-ink',
            )}
          >
            {label}
          </span>
        )
      },
    },
    {
      key: 'actions',
      header: '操作',
      width: 540,
      align: 'center',
      cell: (row) => (
        <button
          type="button"
          className="text-[14px] text-[#ff7b7b] transition-colors hover:text-[#ff9a9a] disabled:opacity-40"
          disabled={row.status === 'uploading'}
          onClick={() => setQueue((prev) => prev.filter((item) => item.uid !== row.uid))}
        >
          删除
        </button>
      ),
    },
  ]

  const exportColumns: Array<Column<ExportTask>> = [
    {
      key: 'typeName',
      header: '数据名称',
      align: 'center',
      cell: (row) => <span className="text-[14px] text-ink">{row.typeName}</span>,
    },
    {
      key: 'fileName',
      header: '文件名称',
      align: 'center',
      cell: (row) => (
        <span className="block truncate text-[14px] text-ink" title={row.fileName}>
          {row.fileName}
        </span>
      ),
    },
    {
      key: 'progress',
      header: '导出进度',
      align: 'center',
      cell: (row) => {
        const tone = row.status === 2 ? 'bg-[#52c41a]' : row.status >= 3 ? 'bg-[#ff5c5c]' : 'bg-[#1670c2]'
        return (
          <div className="flex items-center gap-2">
            <div className="h-[6px] flex-1 overflow-hidden rounded-[3px] bg-[#0d2033]">
              <div className={cn('h-full transition-all', tone)} style={{ width: `${row.progress}%` }} />
            </div>
            <span className="w-9 text-right text-[14px] text-ink-3">{row.progress}%</span>
          </div>
        )
      },
    },
    {
      key: 'status',
      header: '状态',
      width: 180,
      align: 'center',
      cell: (row) => (
        <span
          className={cn(
            'text-[14px]',
            row.status === 2 && 'text-[#6cc06c]',
            row.status >= 3 && 'text-[#ff7b7b]',
            row.status === 0 && 'text-ink',
            row.status === 1 && 'text-[#4aa3f0]',
          )}
        >
          {EXPORT_STATUS[row.status] || '未开始'}
        </span>
      ),
    },
  ]

  if (mode === 'sync') {
    return (
      <div className="relative min-h-[520px]">
        <div className={cn('pt-5', isSyncing && 'pointer-events-none opacity-40')}>
          <div className="mx-auto w-full max-w-[760px]">
            <FormRow label="源服务器IP" required labelWidth={96}>
              <div className="flex items-center gap-2">
                <input
                  className="field h-8"
                  style={{ width: 540 }}
                  placeholder="请输入源服务器IP，例如：192.168.2.11"
                  value={baseUrl}
                  onChange={(event) => {
                    setBaseUrl(event.target.value)
                    setConnected(false)
                  }}
                />
                <Button
                  size="sm"
                  variant="primary"
                  className="h-8 w-[96px]"
                  disabled={!ipValid || connectMutation.isPending}
                  loading={connectMutation.isPending}
                  onClick={() => connectMutation.mutate()}
                >
                  连接测试
                </Button>
              </div>
              <div className="-mt-1 text-[14px] text-[#ff6b6b]">提示：源服务器的数据将同步到本服务器</div>
            </FormRow>

            <div>
              <FormRow
                label={
                  <span className="inline-flex items-center gap-1">
                    同步数据 <HelpCircle size={12} className="text-mute" />
                  </span>
                }
                required
                labelWidth={96}
              >
                <div className="flex items-center gap-6">
                  <label className="flex cursor-pointer items-center gap-2 text-[14px] text-ink">
                    <input
                      type="radio"
                      className="h-[14px] w-[14px] accent-[#1670c2]"
                      checked={syncMode === 0}
                      onChange={() => setSyncMode(0)}
                    />
                    增量同步
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 text-[14px] text-ink">
                    <input
                      type="radio"
                      className="h-[14px] w-[14px] accent-[#1670c2]"
                      checked={syncMode === 1}
                      onChange={() => setSyncMode(1)}
                    />
                    覆盖同步
                  </label>
                </div>
              </FormRow>
            </div>

            <div className="mt-2">
              <FormRow label="同步数据" required labelWidth={96}>
                <div className="grid grid-cols-3 gap-x-4 gap-y-3">
                  {SYNC_DATA.map((item) => (
                    <label key={item.key} className="flex cursor-pointer items-center gap-2 text-[14px] text-ink">
                      <input
                        type="checkbox"
                        className="check h-[14px] w-[14px]"
                        checked={selectedData.includes(item.key)}
                        onChange={() =>
                          setSelectedData((prev) =>
                            prev.includes(item.key)
                              ? prev.filter((key) => key !== item.key)
                              : [...prev, item.key],
                          )
                        }
                      />
                      {item.label}
                    </label>
                  ))}
                </div>
              </FormRow>
            </div>

            <div className="mt-4 pl-[104px]">
              <Button
                size="sm"
                variant="primary"
                className="h-8 w-[96px]"
                disabled={!ipValid || selectedData.length === 0 || !connected || isSyncing}
                loading={syncMutation.isPending}
                onClick={() => {
                  if (syncMode === 1) {
                    confirm({
                      title: '覆盖同步',
                      description: '覆盖同步会以源服务器数据覆盖本服务器对应数据，请确认后继续。',
                      confirmText: '继续',
                    }).then((ok) => {
                      if (ok) syncMutation.mutate()
                    })
                  } else {
                    syncMutation.mutate()
                  }
                }}
              >
                开始同步
              </Button>
            </div>
          </div>
        </div>

        {isSyncing && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[#0b1d2e]/60">
            <Loader2 size={24} className="animate-spin text-[#4aa3f0]" />
            <span className="text-[14px] text-ink">
              同步中，请稍候
              {syncStatusQuery.data?.total ? `（${syncStatusQuery.data.current ?? 0} / ${syncStatusQuery.data.total}）` : ''}
            </span>
          </div>
        )}
      </div>
    )
  }

  return (
    <div>
      <div className="mb-2.5 flex flex-wrap items-center gap-2 [&_.btn]:h-8">
        <Button variant="primary" loading={backupAllMutation.isPending} onClick={oneKeyBackup}>
          <CloudUpload size={11} /> 一键备份
        </Button>
        <Button variant="primary" onClick={openExportList}>
          <Download size={11} /> 一键导出
        </Button>
        <Button
          variant="primary"
          onClick={() => {
            setQueue([])
            setOneKeyOpen(true)
          }}
        >
          <Upload size={11} /> 一键还原
        </Button>
        <Button className="btn-danger-solid" onClick={oneKeyReset}>
          <Trash2 size={11} /> 一键重置
        </Button>
        <Button variant="primary" onClick={() => setLogType('backup')}>
          <AlignLeft size={11} /> 查看备份日志
        </Button>
        <Button variant="primary" onClick={() => setLogType('recovery')}>
          <AlignLeft size={11} /> 查看还原日志
        </Button>
      </div>

      <Panel bodyClassName="p-0">
        <DataTable
          columns={backupColumns}
          rows={backups}
          rowKey={(row) => String(row.id ?? row.databaseKey)}
          loading={backupsQuery.isLoading}
          hidePager
          scrollBodyHeight="auto"
          emptyTitle="暂无数据"
        />
      </Panel>

      <Modal
        open={exportOpen}
        onOpenChange={(open) => {
          setExportOpen(open)
          if (!open) {
            setExportSelected([])
            setExporting(false)
          }
        }}
        title={
          <span className="inline-flex items-center gap-1">
            导出数据列表
            <AlertCircle size={12} className="text-[#f5222d]" />
          </span>
        }
        titleAlign="center"
        width={1200}
        headerStyle={{ background: 'var(--color-head)', borderBottomColor: 'var(--color-line)' }}
        bodyStyle={{ height: 600, padding: '10px 20px' }}
      >
        <div className="mb-2.5 flex flex-wrap items-center gap-2 [&_.btn]:h-8">
          <Button variant="primary" loading={exporting} onClick={startExport}>
            <Download size={11} /> 开始导出
          </Button>
          <Button
            disabled={exportSelected.length === 0 || exporting}
            onClick={() => {
              setExportRows((prev) => prev.filter((row) => !exportSelected.includes(row.uid)))
              setExportSelected([])
            }}
          >
            <Trash2 size={11} /> 删除文件
          </Button>
        </div>
        <DataTable
          columns={exportColumns}
          rows={exportRows}
          rowKey={(row) => row.uid}
          selectable
          selectedKeys={exportSelected}
          onSelectionChange={setExportSelected}
          hidePager
          emptyTitle="暂无数据"
        />
      </Modal>

      <Modal
        open={!!restoreRow}
        onOpenChange={(open) => {
          if (!open) {
            setRestoreRow(null)
            setRestoreFile(null)
          }
        }}
        title="数据还原"
        titleAlign="center"
        width={520}
        headerStyle={{ background: 'var(--color-head)', borderBottomColor: 'var(--color-line)' }}
        bodyStyle={{ padding: 20 }}
        footer={
          <div className="flex w-full justify-center gap-2">
            <Button
              size="sm"
              onClick={() => {
                setRestoreRow(null)
                setRestoreFile(null)
              }}
            >
              取消
            </Button>
            <Button
              size="sm"
              variant="primary"
              loading={restoring}
              disabled={restoreRow?.databaseKey !== 'database' && !restoreFile}
              onClick={restoreOne}
            >
              确定
            </Button>
          </div>
        }
      >
        <input
          ref={restoreRef}
          type="file"
          accept=".xls,.xlsx,.json,.zip,.tar,.gz"
          className="hidden"
          onChange={(event) => {
            setRestoreFile(event.target.files?.[0] ?? null)
            event.target.value = ''
          }}
        />
        <div className="mb-2 text-[12px] text-ink-3">还原文件</div>
        <div
          role="button"
          tabIndex={0}
          onClick={() => restoreRef.current?.click()}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') restoreRef.current?.click()
          }}
          onDragOver={(event) => {
            event.preventDefault()
            setRestoreDragging(true)
          }}
          onDragLeave={() => setRestoreDragging(false)}
          onDrop={(event) => {
            event.preventDefault()
            setRestoreDragging(false)
            setRestoreFile(event.dataTransfer.files?.[0] ?? null)
          }}
          className={cn(
            'flex h-[320px] cursor-pointer flex-col items-center justify-center gap-4 border border-dashed px-6 text-center transition-colors',
            restoreDragging ? 'border-signal bg-[#122f49]' : 'border-line-strong hover:border-signal',
          )}
        >
          <Inbox size={40} strokeWidth={1.1} className="text-mute" />
          <span className="text-[14px] text-ink">
            {restoreFile ? restoreFile.name : '单击或拖动文件到该区域以上传'}
          </span>
        </div>
      </Modal>

      <Modal
        open={oneKeyOpen}
        onOpenChange={(open) => {
          if (!open) {
            setOneKeyOpen(false)
            setQueue([])
          }
        }}
        title="一键还原"
        titleAlign="center"
        width={1168}
        headerStyle={{ background: 'var(--color-head)', borderBottomColor: 'var(--color-line)' }}
        bodyStyle={{ padding: 20 }}
        footer={
          <div className="flex w-full justify-center gap-2">
            <Button
              size="sm"
              onClick={() => {
                setOneKeyOpen(false)
                setQueue([])
              }}
            >
              取消
            </Button>
            <Button
              size="sm"
              variant="primary"
              loading={uploadingQueue}
              disabled={queue.length === 0 || uploadingQueue}
              onClick={uploadQueue}
            >
              上传
            </Button>
          </div>
        }
      >
        <input
          ref={queueRef}
          type="file"
          multiple
          accept=".xls,.xlsx,.json,.zip,.tar,.gz"
          className="hidden"
          onChange={(event) => {
            pickQueueFiles(event.target.files)
            event.target.value = ''
          }}
        />
        <div className="mb-2 text-[14px] text-ink">备份文件</div>
        <div className="mb-2.5 flex flex-wrap items-center gap-2 [&_.btn]:h-8">
          <Button variant="primary" onClick={() => queueRef.current?.click()}>
            <Upload size={11} /> 选择文件
          </Button>
          <Button variant="primary" onClick={() => setLogType('recovery')}>
            <AlignLeft size={11} /> 查看还原日志
          </Button>
        </div>
        <DataTable
          columns={queueColumns}
          rows={queue}
          rowKey={(row) => row.uid}
          hidePager
          emptyTitle="暂无数据"
        />
      </Modal>

      <Modal
        open={!!logType}
        onOpenChange={(open) => !open && setLogType(null)}
        title="查看日志"
        titleAlign="center"
        width={1168}
        headerStyle={{ background: 'var(--color-head)', borderBottomColor: 'var(--color-line)' }}
        bodyStyle={{ padding: 16 }}
      >
        <LogViewer lines={logLines} />
      </Modal>

      <PasswordPrompt
        plain
        open={!!resetTarget}
        title={
          resetTarget?.type === 'all' ? '重置平台数据' : `重置${resetTarget?.row.databaseName || ''}`
        }
        description={
          resetTarget?.type === 'all'
            ? '确认重置平台数据？重置之后平台数据将恢复到初始状态。'
            : `确认重置${resetTarget?.row.databaseName || ''}？重置之后${resetTarget?.row.databaseName || ''}将恢复到初始状态。`
        }
        onOpenChange={(open) => {
          if (!open) setResetTarget(null)
        }}
        passwordLabel="密码"
        okText="确定"
        passwordPlaceholder="请输入密码"
        onSuccess={() => {
          if (resetTarget?.type === 'all') resetAllMutation.mutate()
          else if (resetTarget?.type === 'row') resetOneMutation.mutate(resetTarget.row.databaseKey)
          setResetTarget(null)
        }}
      />
    </div>
  )
}
