import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, Archive, Database, Download, Eye, EyeOff, FileUp, KeyRound, Plus, RefreshCw, Settings2, Trash2, Upload } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { api, API_BASE, errorMessage } from '@/lib/api'
import { formatDate } from '@/lib/format'
import { useAuthStore } from '@/stores/auth'
import { toast } from '@/stores/toast'
import type { DatabaseItem } from '@/types'
import { DataTable, type Column } from '@/components/DataTable'
import {
  Badge,
  Button,
  Drawer,
  Field,
  FormRow,
  Modal,
  PageHeader,
  PageToolbar,
  Panel,
  Select,
  StatusDot,
  Tip,
  useConfirm,
} from '@/components/ui'

interface DbUser {
  id?: number
  username: string
  password?: string
  desc?: string | null
  updatedAt?: number
  createdAt?: number
}

interface SqlLog {
  id?: string | number
  userName?: string
  username?: string
  sql?: string
  statement?: string
  databaseName?: string
  sqlFile?: string
  fileName?: string
  sqlName?: string
  execFileName?: string
  realStoreFilename?: string
  status?: string | number
  state?: string
  error?: string
  errorMessage?: string
  errMsg?: string
  execFaultMessage?: string | null
  executeTime?: number
  updatedAt?: number
  createdAt?: number
  time?: number
}

interface TableSizeItem {
  name: string
  size?: number
  children?: Array<{ name: string; size?: number }>
}

function toList<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[]
  if (data && typeof data === 'object' && Array.isArray((data as { list?: T[] }).list)) {
    return (data as { list: T[] }).list
  }
  return []
}

function dbName(row: DatabaseItem) {
  return row.name || row.dataBaseName || ''
}

function dbKey(row: DatabaseItem) {
  return dbName(row) || String(row.id ?? '')
}

function sqlStatus(row: SqlLog): { label: string; tone: 'ok' | 'warn' | 'bad' | 'idle' } {
  const hasError = row.error || row.errorMessage || row.errMsg || row.execFaultMessage
  // 接口 status：1 成功；其它值按错误信息区分失败/执行中
  if (typeof row.status === 'number') {
    if (row.status === 1) return { label: '成功', tone: 'ok' }
    if (hasError) return { label: '失败', tone: 'bad' }
    return { label: '执行中', tone: 'warn' }
  }
  const raw = String(row.status ?? row.state ?? (hasError ? '失败' : '成功'))
  const normalized = raw.toLowerCase()
  const tone: 'ok' | 'warn' | 'bad' | 'idle' = ['失败', 'fail', 'failed', 'error'].includes(normalized)
    ? 'bad'
    : ['执行中', 'running', 'pending', 'processing'].includes(normalized)
      ? 'warn'
      : ['成功', 'success', 'ok', 'succeeded', 'finished'].includes(normalized)
        ? 'ok'
        : 'idle'
  return { label: raw || '--', tone }
}

/** 数据库用户密码：默认掩码，点击眼睛切换明文 */
function PasswordCell({ value }: { value?: string }) {
  const [visible, setVisible] = useState(false)
  return (
    <span className="inline-flex items-center gap-1.5 text-[14px] text-ink">
      {visible ? value || '--' : '******'}
      {value ? (
        <button
          type="button"
          aria-label={visible ? '隐藏密码' : '显示密码'}
          onClick={(event) => {
            event.stopPropagation()
            setVisible((prev) => !prev)
          }}
          className="flex h-4 w-4 items-center justify-center text-[#4aa3f0] transition-colors hover:text-[#7cc4ff]"
        >
          {visible ? <EyeOff size={12} /> : <Eye size={12} />}
        </button>
      ) : null}
    </span>
  )
}

export default function DatabasePage() {
  const location = useLocation()
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const token = useAuthStore((state) => state.token)
  const user = useAuthStore((state) => state.user)
  const view = location.pathname.includes('user-info')
    ? 'users'
    : location.pathname.includes('sql-log')
      ? 'sql'
      : location.pathname.includes('table-size')
        ? 'tables'
        : 'databases'

  const [dbKeyword, setDbKeyword] = useState('')
  const [userKeyword, setUserKeyword] = useState('')
  const [dbSelected, setDbSelected] = useState<string[]>([])
  const [userSelected, setUserSelected] = useState<string[]>([])

  const [dbOpen, setDbOpen] = useState(false)
  const [userOpen, setUserOpen] = useState(false)
  const [dbForm, setDbForm] = useState({ dataBaseName: '', service: '', desc: '', userName: '' })
  const [userForm, setUserForm] = useState({ username: '', password: '', desc: '' })
  const [editUserTarget, setEditUserTarget] = useState<DbUser | null>(null)
  const [editUserForm, setEditUserForm] = useState({ username: '', password: '', desc: '' })
  const [grantDb, setGrantDb] = useState('')
  const [grantUser, setGrantUser] = useState('')
  const [maintOpen, setMaintOpen] = useState(false)
  const [maintDb, setMaintDb] = useState('')
  const [maintFile, setMaintFile] = useState<File | null>(null)
  const [backupOpen, setBackupOpen] = useState(false)
  const [backupSel, setBackupSel] = useState<string[]>([])
  const fileRef = useRef<HTMLInputElement | null>(null)
  const maintFileRef = useRef<HTMLInputElement | null>(null)

  const dbQuery = useQuery({
    queryKey: ['databases'],
    queryFn: async () => {
      const data = await api.get<{ databaseItemList?: DatabaseItem[]; total?: number }>('/v1/database', {
        page: 1,
        size: 100,
      })
      if (Array.isArray(data)) return data as DatabaseItem[]
      return data?.databaseItemList ?? []
    },
  })
  const dbUserQuery = useQuery({
    queryKey: ['db-users'],
    queryFn: async () => {
      const data = await api.get<{ databaseUsers?: DbUser[]; total?: number }>('/v1/database/user', {
        page: 1,
        size: 200,
      })
      if (Array.isArray(data)) return data as DbUser[]
      return data?.databaseUsers ?? []
    },
  })
  const sqlQuery = useQuery({
    queryKey: ['sql-logs'],
    queryFn: async () => toList<SqlLog>(await api.get('/v1/database_record', { page: 1, size: 10 })),
  })
  const tableSizeQuery = useQuery({
    queryKey: ['database-table-size'],
    queryFn: () => api.get<TableSizeItem[]>('/v1/database/table_size'),
    enabled: view === 'tables',
  })
  const dbAuthQuery = useQuery({
    queryKey: ['db-auth-users', grantDb],
    queryFn: () => api.get<string[]>('/v1/database/users', { databaseName: grantDb }),
    enabled: !!grantDb,
  })

  const databases = dbQuery.data ?? []
  const dbUsers = dbUserQuery.data ?? []
  const sqlLogs = sqlQuery.data ?? []
  const authorizedUsers = Array.isArray(dbAuthQuery.data) ? dbAuthQuery.data : []

  const dbRows = useMemo(() => {
    const keyword = dbKeyword.trim().toLowerCase()
    if (!keyword) return databases
    return databases.filter((row) => dbName(row).toLowerCase().includes(keyword))
  }, [databases, dbKeyword])

  const userRows = useMemo(() => {
    const keyword = userKeyword.trim().toLowerCase()
    if (!keyword) return dbUsers
    return dbUsers.filter((row) => (row.username || '').toLowerCase().includes(keyword))
  }, [dbUsers, userKeyword])

  const backupTableQuery = useQuery({
    queryKey: ['database-table-size', 'backup'],
    queryFn: () => api.get<TableSizeItem[]>('/v1/database/table_size'),
    enabled: backupOpen,
  })

  async function downloadFrom(path: string, params: Record<string, string> | undefined, filename: string) {
    const query = params ? `?${new URLSearchParams(params).toString()}` : ''
    const response = await fetch(`${API_BASE}${path}${query}`, {
      headers: token ? { token } : undefined,
      credentials: 'include',
    })
    if (!response.ok) throw new Error(`下载失败 (${response.status})`)
    const blob = await response.blob()
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    toast.success('下载已开始', filename)
  }

  async function downloadSqlLog(row: SqlLog) {
    // 与厂商一致：按仓库文件名下载 GET /v1/database/download?fileName=
    const stored = row.realStoreFilename || row.execFileName || row.sqlFile || row.fileName || row.sqlName
    if (!stored) {
      toast.error('暂无可下载的 SQL 文件')
      return
    }
    try {
      await downloadFrom('/v1/database/download', { fileName: stored }, row.execFileName || stored)
    } catch (error) {
      toast.error('下载失败', errorMessage(error))
    }
  }

  const backupDataMutation = useMutation({
    mutationFn: () => {
      if (backupSel.length === 0) throw new Error('请选择需要备份的数据库')
      const body = backupSel.map((name) => ({
        databaseName: name,
        tableNames: (backupTableQuery.data ?? []).find((item) => item.name === name)?.children?.map((child) => child.name) ?? [],
      }))
      return api.post('/v1/database/backup_db_data_sync', body)
    },
    onSuccess: () => {
      toast.success('业务数据备份已提交')
      setBackupOpen(false)
      setBackupSel([])
    },
    onError: (error) => toast.error('备份失败', errorMessage(error)),
  })

  const sqlFileMutation = useMutation({
    mutationFn: async (action: 'import' | 'update') => {
      if (!maintDb) throw new Error('未选择数据库')
      if (!maintFile) throw new Error('请选择 SQL 文件')
      const form = new FormData()
      form.append('file', maintFile)
      if (action === 'import') {
        form.append('userName', user?.username || 'admin')
      } else {
        form.append('databaseName', maintDb)
        form.append('userName', user?.username || 'admin')
      }
      const path =
        action === 'import'
          ? `/v1/database/${encodeURIComponent(maintDb)}/import`
          : '/v1/database/update'
      const response = await fetch(`${API_BASE}${path}`, {
        method: 'POST',
        headers: token ? { token } : undefined,
        body: form,
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok || (payload && typeof payload === 'object' && 'code' in payload && Number(payload.code) !== 0)) {
        throw new Error((payload && 'msg' in payload ? String(payload.msg) : '') || `提交失败 (${response.status})`)
      }
      return action
    },
    onSuccess: (action) => {
      toast.success(action === 'import' ? 'SQL 文件已提交执行' : '初始化 SQL 文件已更新')
      setMaintFile(null)
      queryClient.invalidateQueries({ queryKey: ['databases'] })
      queryClient.invalidateQueries({ queryKey: ['sql-logs'] })
    },
    onError: (error) => toast.error('提交失败', errorMessage(error)),
  })

  const grantMutation = useMutation({
    mutationFn: (username: string) =>
      api.post('/v1/database/access_control', undefined, {
        accessUser: username,
        databaseName: grantDb,
      }),
    onSuccess: () => {
      toast.success('授权已生效')
      setGrantUser('')
      queryClient.invalidateQueries({ queryKey: ['db-auth-users', grantDb] })
    },
    onError: (error) => toast.error('授权失败', errorMessage(error)),
  })

  const revokeMutation = useMutation({
    mutationFn: (username: string) =>
      api.put('/v1/database/user/revoke_authorization', undefined, {
        databaseUser: username,
        databaseName: grantDb,
      }),
    onSuccess: () => {
      toast.success('授权已撤销')
      queryClient.invalidateQueries({ queryKey: ['db-auth-users', grantDb] })
    },
    onError: (error) => toast.error('撤销失败', errorMessage(error)),
  })

  const createDb = useMutation({
    mutationFn: async () => {
      const form = new FormData()
      form.append('dataBaseName', dbForm.dataBaseName.trim())
      form.append('service', dbForm.service.trim())
      form.append('desc', dbForm.desc.trim())
      form.append('userName', dbForm.userName.trim())
      const file = fileRef.current?.files?.[0]
      if (file) form.append('file', file)
      const base = (import.meta.env.VITE_API_BASE as string | undefined) || '/api/gaop'
      const response = await fetch(`${base}/v1/database`, {
        method: 'POST',
        headers: token ? { token } : undefined,
        body: form,
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok || (payload && payload.code !== 0)) {
        throw new Error(payload?.msg || '创建数据库失败')
      }
      return payload
    },
    onSuccess: () => {
      toast.success('数据库创建任务已提交')
      setDbOpen(false)
      setDbForm({ dataBaseName: '', service: '', desc: '', userName: '' })
      queryClient.invalidateQueries({ queryKey: ['databases'] })
    },
    onError: (error) => toast.error('创建失败', errorMessage(error)),
  })

  const deleteDb = useMutation({
    mutationFn: async (names: string[]) => {
      for (const name of names) {
        await api.del('/v1/database', undefined, { dataBaseName: name })
      }
      return names
    },
    onSuccess: (names) => {
      toast.success(names.length > 1 ? `已删除 ${names.length} 个数据库` : '数据库已删除')
      setDbSelected([])
      queryClient.invalidateQueries({ queryKey: ['databases'] })
    },
    onError: (error) => toast.error('删除失败', errorMessage(error)),
  })

  const createUser = useMutation({
    mutationFn: () =>
      api.post('/v1/database/user', {
        username: userForm.username.trim(),
        password: userForm.password,
        desc: userForm.desc.trim(),
        updatedAt: Date.now(),
      }),
    onSuccess: () => {
      toast.success('数据库用户已创建')
      setUserOpen(false)
      setUserForm({ username: '', password: '', desc: '' })
      queryClient.invalidateQueries({ queryKey: ['db-users'] })
    },
    onError: (error) => toast.error('创建失败', errorMessage(error)),
  })

  const updateUser = useMutation({
    mutationFn: () =>
      api.put(`/v1/database/user/${encodeURIComponent(editUserTarget?.username ?? '')}`, {
        username: editUserForm.username.trim(),
        password: editUserForm.password,
        desc: editUserForm.desc.trim(),
      }),
    onSuccess: () => {
      toast.success('数据库用户已更新')
      setEditUserTarget(null)
      queryClient.invalidateQueries({ queryKey: ['db-users'] })
    },
    onError: (error) => toast.error('更新失败', errorMessage(error)),
  })

  function openEditUser(row: DbUser) {
    setEditUserTarget(row)
    setEditUserForm({
      username: row.username,
      password: row.password ?? '',
      desc: row.desc ?? '',
    })
  }

  const deleteUser = useMutation({
    mutationFn: async (names: string[]) => {
      for (const name of names) {
        await api.del('/v1/database/user', undefined, { dataBaseUser: name })
      }
      return names
    },
    onSuccess: (names) => {
      toast.success(names.length > 1 ? `已删除 ${names.length} 个数据库用户` : '数据库用户已删除')
      setUserSelected([])
      queryClient.invalidateQueries({ queryKey: ['db-users'] })
    },
    onError: (error) => toast.error('删除失败', errorMessage(error)),
  })

  async function deleteSelectedDatabases() {
    const names = databases.filter((row) => dbSelected.includes(dbKey(row))).map(dbName).filter(Boolean)
    if (names.length === 0) return
    const ok = await confirm({
      title: `删除所选 ${names.length} 个数据库？`,
      description: '数据库删除后无法恢复，请提前完成数据备份。',
      danger: true,
      confirmText: '删除数据库',
    })
    if (ok) deleteDb.mutate(names)
  }

  async function deleteSelectedUsers() {
    const names = dbUsers.filter((row) => userSelected.includes(String(row.id ?? row.username))).map((row) => row.username)
    if (names.length === 0) return
    const ok = await confirm({
      title: `删除所选 ${names.length} 个数据库用户？`,
      description: '删除后使用这些账户的数据库连接将失效。',
      danger: true,
      confirmText: '删除用户',
    })
    if (ok) deleteUser.mutate(names)
  }

  const dbColumns: Array<Column<DatabaseItem>> = [
    {
      key: 'index',
      header: '序号',
      width: 235,
      align: 'center',
      fixed: 'left',
      cell: (_row, index) => <span className="mono text-[12px] text-ink-3">{index + 1}</span>,
    },
    {
      key: 'name',
      header: '数据库名',
      width: 235,
      align: 'center',
      fixed: 'left',
      cell: (row) => (
        <div className="flex items-center justify-center gap-2">
          <Database size={13} className="text-mute" />
          <span className="font-mono text-[12px] text-ink">{dbName(row) || '--'}</span>
        </div>
      ),
    },
    {
      key: 'tableCount',
      header: '表数',
      width: 235,
      align: 'center',
      cell: (row) => <span className="mono text-[12px] text-ink-3">{row.tableCount ?? row.tableSize ?? '--'}</span>,
    },
    {
      key: 'service',
      header: '所属服务',
      width: 235,
      align: 'center',
      cell: (row) => <span className="text-[12px] text-ink-3">{row.service || '--'}</span>,
    },
    {
      key: 'sqlName',
      header: '初始化SQL文件',
      width: 235,
      align: 'center',
      cell: (row) => (
        <span className="mono block max-w-[180px] truncate text-[12px] text-ink-3" title={row.sqlName || undefined}>
          {row.sqlName || '--'}
        </span>
      ),
    },
    {
      key: 'userName',
      header: '更新用户',
      width: 235,
      align: 'center',
      cell: (row) => <span className="mono text-[12px] text-ink-3">{row.userName || '--'}</span>,
    },
    {
      key: 'desc',
      header: '描述',
      width: 235,
      align: 'center',
      cell: (row) => <span className="text-[12px] text-ink-3">{row.desc || '--'}</span>,
    },
    {
      key: 'actions',
      header: '操作',
      width: 235,
      align: 'center',
      fixed: 'right',
      cell: (row) => {
        const name = dbName(row)
        return (
          <div className="flex items-center justify-center gap-1.5">
            <Button
              size="sm"
              onClick={() => {
                setMaintDb(name)
                setMaintFile(null)
                setMaintOpen(true)
              }}
            >
              <Settings2 size={10} /> 维护
            </Button>
            <Button size="sm" onClick={() => setGrantDb(name)}>
              <KeyRound size={10} /> 授权
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={async () => {
                const ok = await confirm({
                  title: `删除数据库「${name}」？`,
                  description: '数据库删除后无法恢复，请提前完成数据备份。',
                  danger: true,
                  confirmText: '删除数据库',
                })
                if (ok) deleteDb.mutate([name])
              }}
            >
              <Trash2 size={10} /> 删除
            </Button>
          </div>
        )
      },
    },
  ]

  const userColumns: Array<Column<DbUser>> = [
    {
      key: 'index',
      header: '序号',
      width: 124,
      align: 'center',
      cell: (_row, index) => <span className="text-[14px] text-ink">{index + 1}</span>,
    },
    {
      key: 'username',
      header: '用户名',
      width: 186,
      align: 'center',
      cell: (row) => <span className="text-[14px] text-ink">{row.username}</span>,
    },
    {
      key: 'password',
      header: '密码',
      width: 186,
      align: 'center',
      tooltip: (row) => (row.password ? '******' : '--'),
      cell: (row) => <PasswordCell value={row.password} />,
    },
    {
      key: 'time',
      header: '更新时间',
      width: 186,
      align: 'center',
      sortValue: (row) => row.updatedAt ?? 0,
      cell: (row) => <span className="text-[14px] text-ink">{formatDate(row.updatedAt ?? row.createdAt)}</span>,
    },
    {
      key: 'desc',
      header: '描述',
      width: 186,
      align: 'center',
      cell: (row) => <span className="text-[14px] text-ink">{row.desc || '--'}</span>,
    },
    {
      key: 'actions',
      header: '操作',
      width: 311,
      align: 'center',
      cell: (row) => (
        <div className="flex items-center justify-center gap-4 text-[14px]">
          <button
            type="button"
            className="text-[#4aa3f0] transition-colors hover:text-[#7cc4ff]"
            onClick={() => openEditUser(row)}
          >
            编辑
          </button>
          <button
            type="button"
            className="text-[#ff7b7b] transition-colors hover:text-[#ff9a9a]"
            onClick={async () => {
              const ok = await confirm({
                title: `删除数据库用户「${row.username}」？`,
                description: '删除后使用该账户的数据库连接将失效。',
                danger: true,
                confirmText: '删除用户',
              })
              if (ok) deleteUser.mutate([row.username])
            }}
          >
            删除
          </button>
        </div>
      ),
    },
  ]

  const sqlColumns: Array<Column<SqlLog>> = [
    {
      key: 'index',
      header: '序号',
      width: 66,
      align: 'center',
      cell: (_row, index) => <span className="text-[14px] text-ink">{index + 1}</span>,
    },
    {
      key: 'db',
      header: '数据库',
      width: 132,
      align: 'center',
      cell: (row) => <span className="text-[14px] text-ink">{row.databaseName || '--'}</span>,
    },
    {
      key: 'sqlFile',
      header: 'SQL文件',
      width: 220,
      align: 'center',
      cell: (row) => {
        const file = row.execFileName || row.realStoreFilename || row.sqlFile || row.fileName || row.sqlName || row.sql || row.statement || '--'
        return (
          <span className="block w-full truncate text-[14px] text-ink">{file}</span>
        )
      },
    },
    {
      key: 'time',
      header: '时间',
      width: 132,
      align: 'center',
      sortValue: (row) => row.updatedAt ?? row.createdAt ?? row.time ?? 0,
      cell: (row) => (
        <span className="text-[14px] text-ink">{formatDate(row.updatedAt ?? row.createdAt ?? row.time)}</span>
      ),
    },
    {
      key: 'status',
      header: '执行状态',
      width: 132,
      align: 'center',
      cell: (row) => {
        const status = sqlStatus(row)
        const color =
          status.tone === 'ok'
            ? '#52c41a'
            : status.tone === 'bad'
              ? '#ff5c5c'
              : status.tone === 'warn'
                ? '#e6a23c'
                : undefined
        return (
          <span className="text-[14px]" style={{ color }}>
            {status.label}
          </span>
        )
      },
    },
    {
      key: 'error',
      header: '错误信息',
      width: 439,
      align: 'center',
      cell: (row) => {
        const message = row.execFaultMessage || row.error || row.errorMessage || row.errMsg || '--'
        return (
          <span className="block w-full truncate text-[14px] text-ink-3">{message}</span>
        )
      },
    },
    {
      key: 'actions',
      header: '操作',
      width: 110,
      align: 'center',
      cell: (row, index) => (
        <button
          type="button"
          className="text-[14px] text-[#4aa3f0] transition-colors hover:text-[#7cc4ff]"
          onClick={() => downloadSqlLog(row)}
        >
          下载
        </button>
      ),
    },
  ]

  const tableSizes = tableSizeQuery.data ?? []
  const totalTableSize = tableSizes.reduce((acc, item) => acc + (item.size ?? 0), 0)
  const backupRows = backupTableQuery.data ?? []

  return (
    <div>
      {view === 'databases' && (
        <>
          <PageToolbar
            search={{
              value: dbKeyword,
              onChange: (value) => {
                setDbKeyword(value)
                setDbSelected([])
              },
              placeholder: '请输入数据库名搜索',
              width: 354,
            }}
          >
            <Button size="sm" variant="signal" onClick={() => setDbOpen(true)}>
              <Plus size={11} /> 新建数据库
            </Button>
            <Button
              size="sm"
              variant="signal"
              onClick={() => {
                setBackupSel([])
                setBackupOpen(true)
              }}
            >
              <Archive size={11} /> 数据容灾备份
            </Button>
            <Button
              size="sm"
              disabled={dbSelected.length === 0}
              loading={deleteDb.isPending}
              onClick={deleteSelectedDatabases}
            >
              <Trash2 size={11} /> 删除数据库
            </Button>
          </PageToolbar>

          <Panel bodyClassName="p-0">
            <DataTable
              columns={dbColumns}
              rows={dbRows}
              rowKey={(row) => dbKey(row)}
              loading={dbQuery.isLoading}
              scrollBodyHeight="auto"
              selectable
              selectedKeys={dbSelected}
              onSelectionChange={setDbSelected}
              emptyTitle="暂无业务数据库"
              emptyDescription="创建数据库并上传初始化 SQL 文件，平台将自动完成建库与账号授权。"
              emptyAction={
                <Button size="sm" variant="signal" onClick={() => setDbOpen(true)}>
                  <Plus size={11} /> 新建数据库
                </Button>
              }
            />
          </Panel>
        </>
      )}

      {view === 'users' && (
        <>
          <PageToolbar
            search={{
              value: userKeyword,
              onChange: (value) => {
                setUserKeyword(value)
                setUserSelected([])
              },
              placeholder: '请输入用户名搜索',
              width: 354,
            }}
          >
            <Button size="sm" variant="signal" onClick={() => setUserOpen(true)}>
              <Plus size={11} /> 新增用户
            </Button>
            <Button
              size="sm"
              disabled={userSelected.length === 0}
              loading={deleteUser.isPending}
              onClick={deleteSelectedUsers}
            >
              <Trash2 size={11} /> 删除用户
            </Button>
          </PageToolbar>

          <Panel bodyClassName="p-0">
            <DataTable
              columns={userColumns}
              rows={userRows}
              rowKey={(row) => String(row.id ?? row.username)}
              loading={dbUserQuery.isLoading}
              selectable
              selectionWidth={50}
              selectedKeys={userSelected}
              onSelectionChange={setUserSelected}
              emptyTitle="暂无数据库用户"
              emptyDescription="创建数据库账户后，业务服务可使用该账户连接数据库。"
              emptyAction={
                <Button size="sm" variant="signal" onClick={() => setUserOpen(true)}>
                  <Plus size={11} /> 新增用户
                </Button>
              }
            />
          </Panel>
        </>
      )}

      {view === 'sql' && (
        <Panel bodyClassName="p-0">
          <DataTable
            columns={sqlColumns}
            rows={sqlLogs}
            rowKey={(row, index) => String(row.id ?? `${row.databaseName ?? 'sql'}-${index}`)}
            loading={sqlQuery.isLoading}
            scrollBodyHeight="auto"
            emptyTitle="暂无SQL日志"
            emptyDescription="数据库尚未开启 SQL 审计，或当前周期内没有执行记录。"
          />
        </Panel>
      )}

      {view === 'tables' && (
        <>
          <PageHeader
            index="09 / 04"
            en="DATABASE · TABLE SIZE"
            title="表容量"
            description="按数据库与数据表统计占用空间，用于容量规划与历史数据清理。"
            meta={
              <>
                <span className="flex items-center gap-1.5">
                  <StatusDot tone="ok" />
                  <span className="mono text-[12px] tracking-widest text-ink-3">
                    {`${tableSizes.length} DATABASES · ${totalTableSize.toFixed(2)} MB`}
                  </span>
                </span>
                <span className="mono text-[12px] tracking-widest text-mute">MYSQL / PLATFORM</span>
              </>
            }
            actions={
              <Button size="sm" loading={tableSizeQuery.isFetching} onClick={() => tableSizeQuery.refetch()}>
                <RefreshCw size={11} /> 刷新
              </Button>
            }
          />
          <Panel bodyClassName="p-0">
            <div className="grid grid-cols-[1fr_120px_90px] items-center gap-3 border-b border-line px-4 py-2 text-[12px] text-mute">
              <span>数据表</span>
              <span>容量占比</span>
              <span className="text-right">容量</span>
            </div>
            <div className="divide-y divide-line/70">
              {tableSizes.map((database) => {
                const children = database.children ?? []
                const max = Math.max(...children.map((item) => item.size ?? 0), 1)
                return (
                  <div key={database.name}>
                    <div className="flex items-center justify-between gap-3 bg-paper-2/40 px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <Database size={12} className="text-mute" />
                        <span className="font-mono text-[12px] text-ink">{database.name}</span>
                        <Badge>{children.length} TABLES</Badge>
                      </div>
                      <span className="mono text-[12px] text-ink-3">{(database.size ?? 0).toFixed(2)} MB</span>
                    </div>
                    <div className="divide-y divide-line/50">
                      {children.map((table) => (
                        <div
                          key={`${database.name}.${table.name}`}
                          className="grid grid-cols-[1fr_120px_90px] items-center gap-3 px-4 py-1.5"
                        >
                          <span className="truncate font-mono text-[12px] text-ink-3">{table.name}</span>
                          <div className="h-[4px] bg-paper-2">
                            <div
                              className="h-full bg-signal"
                              style={{ width: `${Math.min(((table.size ?? 0) / max) * 100, 100)}%` }}
                            />
                          </div>
                          <span className="mono text-right text-[12px] text-mute">{(table.size ?? 0).toFixed(2)} MB</span>
                        </div>
                      ))}
                      {children.length === 0 && (
                        <div className="px-4 py-2 text-[12px] text-mute">该数据库暂无数据表</div>
                      )}
                    </div>
                  </div>
                )
              })}
              {tableSizes.length === 0 && (
                <div className="px-4 py-12 text-center text-[12px] text-mute">
                  {tableSizeQuery.isLoading ? '正在统计表容量…' : '暂无表容量数据'}
                </div>
              )}
            </div>
          </Panel>
        </>
      )}

      {view === 'databases' && (
        <>
          <Modal
            open={dbOpen}
            onOpenChange={setDbOpen}
            title="新建数据库"
            titleAlign="center"
            width={530}
            headerStyle={{ background: 'var(--color-head)', borderBottomColor: 'var(--color-line)' }}
            bodyStyle={{ padding: 20 }}
            footer={
              <>
                <Button size="sm" onClick={() => setDbOpen(false)}>
                  取消
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={!dbForm.dataBaseName.trim() || !dbForm.service.trim()}
                  loading={createDb.isPending}
                  onClick={() => createDb.mutate()}
                >
                  确定
                </Button>
              </>
            }
          >
            <div className="space-y-2.5">
              <FormRow label="数据库名" required labelWidth={134}>
                <input
                  className="field h-8 font-mono"
                  value={dbForm.dataBaseName}
                  onChange={(event) => setDbForm({ ...dbForm, dataBaseName: event.target.value })}
                  placeholder="请输入数据库名"
                />
              </FormRow>
              <FormRow label="所属服务" required labelWidth={134}>
                <input
                  className="field h-8"
                  value={dbForm.service}
                  onChange={(event) => setDbForm({ ...dbForm, service: event.target.value })}
                  placeholder="请输入所属服务"
                />
              </FormRow>
              <FormRow
                label="初始化SQL文件"
                labelWidth={134}
                tooltip={
                  <Tip content="导入的外部SQL文件禁止包含删除数据库、清空数据库脚本" clickable>
                    <button
                      type="button"
                      aria-label="初始化SQL文件说明"
                      className="ml-1 inline-flex translate-y-[3px] cursor-pointer items-center text-white/45 transition-colors hover:text-white/80"
                    >
                      <AlertCircle size={14} />
                    </button>
                  </Tip>
                }
              >
                <div className="flex h-8 items-center">
                  <input ref={fileRef} type="file" accept=".sql" className="hidden" />
                  <Button
                    type="button"
                    variant="primary"
                    className="h-8 gap-2 px-[15px]"
                    onClick={() => fileRef.current?.click()}
                  >
                    <Upload size={14} />
                    点击上传
                  </Button>
                </div>
              </FormRow>
              <FormRow label="描述" labelWidth={134}>
                <input
                  className="field h-8"
                  value={dbForm.desc}
                  onChange={(event) => setDbForm({ ...dbForm, desc: event.target.value })}
                />
              </FormRow>
            </div>
          </Modal>

          <Drawer
            open={!!grantDb}
            onOpenChange={(open) => {
              if (!open) {
                setGrantDb('')
                setGrantUser('')
              }
            }}
            kicker="DATABASE / ACCESS CONTROL"
            title={`访问授权 · ${grantDb || '—'}`}
            description="授权后数据库用户可连接该库。撤销将立即中断对应连接权限。"
            width={520}
            footer={
              <Button size="sm" onClick={() => setGrantDb('')}>
                关闭
              </Button>
            }
          >
            <div className="space-y-4">
              <div>
                <div className="label mb-2">已授权用户</div>
                <div className="flex min-h-[42px] flex-wrap items-center gap-1.5 border border-line bg-paper-2/40 px-3 py-2">
                  {authorizedUsers.map((name) => (
                    <span
                      key={name}
                      className="mono inline-flex items-center gap-1.5 border border-line-strong bg-paper px-2 py-1 text-[12px] text-ink"
                    >
                      {name}
                      <button
                        className="text-mute transition-colors hover:text-signal"
                        disabled={revokeMutation.isPending}
                        onClick={() => revokeMutation.mutate(name)}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  {authorizedUsers.length === 0 && (
                    <span className="text-[12px] text-mute">
                      {dbAuthQuery.isLoading ? '正在读取授权…' : '该数据库尚未授权任何用户'}
                    </span>
                  )}
                </div>
              </div>

              <Field label="新增授权" hint="从数据库用户中选择，授权后立即生效">
                <div className="flex items-center gap-2">
                  <Select
                    className="flex-1"
                    placeholder="选择数据库用户"
                    value={grantUser}
                    options={dbUsers
                      .filter((item) => !authorizedUsers.includes(item.username))
                      .map((item) => ({
                        value: item.username,
                        label: `${item.username}${item.desc ? ` · ${item.desc}` : ''}`,
                      }))}
                    onChange={(value) => setGrantUser(value)}
                  />
                  <Button
                    size="sm"
                    variant="signal"
                    disabled={!grantUser}
                    loading={grantMutation.isPending}
                    onClick={() => grantMutation.mutate(grantUser)}
                  >
                    授权
                  </Button>
                </div>
              </Field>

              <div className="border border-line bg-paper-2/30 px-3 py-2">
                <div className="mono text-[12px] tracking-widest text-mute">
                  DATABASE / {grantDb || '—'} · USERS / {authorizedUsers.length}
                </div>
              </div>
            </div>
          </Drawer>

          <Drawer
            open={maintOpen}
            onOpenChange={setMaintOpen}
            kicker="DATABASE / MAINTENANCE"
            title={maintDb ? `数据库维护 · ${maintDb}` : '数据库维护'}
            description="导出数据、下载或更新初始化 SQL，也可以直接上传 SQL 文件执行到当前数据库。"
            width={620}
            footer={
              <Button size="sm" onClick={() => setMaintOpen(false)}>
                关闭
              </Button>
            }
          >
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <Button
                  size="sm"
                  onClick={async () => {
                    try {
                      await downloadFrom(
                        `/v1/database/export/${encodeURIComponent(maintDb)}`,
                        undefined,
                        `${maintDb}.sql`,
                      )
                    } catch (error) {
                      toast.error('导出失败', errorMessage(error))
                    }
                  }}
                >
                  <Download size={11} /> 导出数据库
                </Button>
                <Button
                  size="sm"
                  onClick={async () => {
                    try {
                      await downloadFrom('/v1/database/initSql/download', { databaseName: maintDb }, `${maintDb}-init.sql`)
                    } catch (error) {
                      toast.error('下载失败', errorMessage(error))
                    }
                  }}
                >
                  <FileUp size={11} /> 下载初始化 SQL
                </Button>
              </div>

              <div className="border border-line px-3 py-3">
                <div className="label mb-2">SQL 文件</div>
                <input
                  ref={maintFileRef}
                  type="file"
                  accept=".sql"
                  className="hidden"
                  onChange={(event) => setMaintFile(event.target.files?.[0] ?? null)}
                />
                <button
                  className="flex h-9 w-full items-center gap-2 rounded-md border border-line-strong px-3 text-left text-[14px] text-ink-3 transition-colors hover:border-signal"
                  onClick={() => maintFileRef.current?.click()}
                >
                  <FileUp size={12} className="text-mute" />
                  <span className="truncate">{maintFile ? maintFile.name : '点击选择 SQL 文件'}</span>
                </button>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={!maintFile}
                    loading={sqlFileMutation.isPending}
                    onClick={() => sqlFileMutation.mutate('import')}
                  >
                    执行到数据库
                  </Button>
                  <Button
                    size="sm"
                    disabled={!maintFile}
                    loading={sqlFileMutation.isPending}
                    onClick={() => sqlFileMutation.mutate('update')}
                  >
                    更新初始化文件
                  </Button>
                </div>
                <div className="mono mt-2 text-[12px] leading-relaxed tracking-wider text-mute">
                  IMPORT 直接在当前库执行；UPDATE 仅替换数据库初始化 SQL，不执行导入。
                </div>
              </div>
            </div>
          </Drawer>

          <Modal
            open={backupOpen}
            onOpenChange={(open) => {
              setBackupOpen(open)
              if (!open) setBackupSel([])
            }}
            title="数据容灾备份"
            width={540}
            bodyStyle={{ padding: 16 }}
            footer={
              <>
                <Button size="sm" onClick={() => setBackupOpen(false)}>
                  取消
                </Button>
                <Button
                  size="sm"
                  variant="signal"
                  loading={backupDataMutation.isPending}
                  onClick={() => backupDataMutation.mutate()}
                >
                  确定
                </Button>
              </>
            }
          >
            <div className="max-h-[360px] overflow-y-auto border border-line">
              <table className="w-full table-fixed border-collapse text-[14px]">
                <colgroup>
                  <col style={{ width: 40 }} />
                  <col />
                  <col style={{ width: 150 }} />
                </colgroup>
                <thead>
                  <tr className="bg-[#14293e] text-ink-3">
                    <th className="h-8 px-2 text-center font-normal">
                      <input
                        type="checkbox"
                        className="check"
                        checked={backupRows.length > 0 && backupSel.length === backupRows.length}
                        onChange={() =>
                          setBackupSel(
                            backupSel.length === backupRows.length ? [] : backupRows.map((item) => item.name),
                          )
                        }
                        aria-label="全选"
                      />
                    </th>
                    <th className="h-8 px-2 text-center font-normal">库/表名</th>
                    <th className="h-8 px-2 text-center font-normal">大小(单位/MB)</th>
                  </tr>
                </thead>
                <tbody>
                  {backupRows.map((item) => {
                    const checked = backupSel.includes(item.name)
                    return (
                      <tr key={item.name} className="border-t border-line">
                        <td className="px-2 py-1.5 text-center">
                          <input
                            type="checkbox"
                            className="check"
                            checked={checked}
                            onChange={() =>
                              setBackupSel((prev) =>
                                prev.includes(item.name)
                                  ? prev.filter((name) => name !== item.name)
                                  : [...prev, item.name],
                              )
                            }
                            aria-label={`选择 ${item.name}`}
                          />
                        </td>
                        <td className="px-2 py-1.5 text-center text-ink">{item.name}</td>
                        <td className="px-2 py-1.5 text-center text-ink">{item.size ?? 0}</td>
                      </tr>
                    )
                  })}
                  {backupTableQuery.isLoading && (
                    <tr className="border-t border-line">
                      <td colSpan={3} className="py-6 text-center text-[12px] text-mute">
                        正在读取业务数据库…
                      </td>
                    </tr>
                  )}
                  {backupRows.length === 0 && !backupTableQuery.isLoading && (
                    <tr className="border-t border-line">
                      <td colSpan={3} className="py-6 text-center text-[12px] text-mute">
                        暂无可备份的业务数据库
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Modal>
        </>
      )}

      {view === 'users' && (
        <>
        <Modal
          open={userOpen}
          onOpenChange={setUserOpen}
          title="新增数据库用户"
          titleAlign="center"
          width={400}
          headerStyle={{ background: 'var(--color-head)', borderBottomColor: 'var(--color-line)' }}
          bodyStyle={{ padding: 20 }}
          footer={
            <>
              <Button size="sm" onClick={() => setUserOpen(false)}>
                取消
              </Button>
              <Button
                size="sm"
                variant="primary"
                disabled={!userForm.username.trim() || !userForm.password}
                loading={createUser.isPending}
                onClick={() => createUser.mutate()}
              >
                确定
              </Button>
            </>
          }
        >
          <div className="space-y-2.5">
            <FormRow label="用户名" required>
              <input
                className="field h-8 font-mono"
                value={userForm.username}
                onChange={(event) => setUserForm({ ...userForm, username: event.target.value })}
                placeholder="请输入用户名"
              />
            </FormRow>
            <FormRow label="密码" required>
              <input
                className="field h-8"
                type="password"
                value={userForm.password}
                onChange={(event) => setUserForm({ ...userForm, password: event.target.value })}
                placeholder="请输入密码"
              />
            </FormRow>
            <FormRow label="描述">
              <input
                className="field h-8"
                value={userForm.desc}
                onChange={(event) => setUserForm({ ...userForm, desc: event.target.value })}
              />
            </FormRow>
          </div>
        </Modal>

        <Modal
          open={!!editUserTarget}
          onOpenChange={(open) => !open && setEditUserTarget(null)}
          title="编辑数据库用户"
          titleAlign="center"
          width={400}
          headerStyle={{ background: 'var(--color-head)', borderBottomColor: 'var(--color-line)' }}
          bodyStyle={{ padding: 20 }}
          footer={
            <>
              <Button size="sm" onClick={() => setEditUserTarget(null)}>
                取消
              </Button>
              <Button
                size="sm"
                variant="primary"
                disabled={!editUserForm.username.trim() || !editUserForm.password}
                loading={updateUser.isPending}
                onClick={() => updateUser.mutate()}
              >
                确定
              </Button>
            </>
          }
        >
          <div className="space-y-2.5">
            <FormRow label="用户名" required>
              <input
                className="field h-8 font-mono"
                value={editUserForm.username}
                onChange={(event) => setEditUserForm({ ...editUserForm, username: event.target.value })}
                placeholder="请输入用户名"
              />
            </FormRow>
            <FormRow label="密码" required>
              <input
                className="field h-8"
                type="password"
                value={editUserForm.password}
                onChange={(event) => setEditUserForm({ ...editUserForm, password: event.target.value })}
                placeholder="请输入密码"
              />
            </FormRow>
            <FormRow label="描述">
              <input
                className="field h-8"
                value={editUserForm.desc}
                onChange={(event) => setEditUserForm({ ...editUserForm, desc: event.target.value })}
              />
            </FormRow>
          </div>
        </Modal>
        </>
      )}
    </div>
  )
}
