import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, Eye, EyeOff, FileDown, Plus, Upload } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { api, API_BASE, errorMessage } from '@/lib/api'
import { DEFAULT_AVATAR } from '@/lib/defaultAvatar'
import { useAuthStore } from '@/stores/auth'
import { toast } from '@/stores/toast'
import type { RoleItem, UserInfo, UserListItem } from '@/types'
import { DataTable, type Column } from '@/components/DataTable'
import { Button, FormRow, Modal, MultiSelect, PageToolbar, Panel, Select, TagList, useConfirm } from '@/components/ui'

interface SubRoleOption {
  id: string
  name: string
}

interface UserFormState {
  username: string
  nickname: string
  password: string
  desc: string
  roleKey: string
  seatKeys: string[]
  subRoleIds: string[]
  avatar: string
}

const emptyForm: UserFormState = {
  username: '',
  nickname: '',
  password: '',
  desc: '',
  roleKey: '',
  seatKeys: [],
  subRoleIds: [],
  avatar: DEFAULT_AVATAR,
}

type NameLike = string | { name?: string | null; key?: string | null; username?: string | null; nickname?: string | null }

function userNameList(value?: NameLike[] | null) {
  return (value ?? [])
    .map((item) => (typeof item === 'string' ? item : item.name || item.key || item.nickname || item.username || ''))
    .filter((item): item is string => !!item)
}

function seatKeyList(value: NameLike[] | null | undefined, seats: RoleItem[]) {
  return userNameList(value)
    .map((name) => seats.find((seat) => seat.name === name)?.key)
    .filter((key): key is string => !!key)
}

function subRoleIdList(
  value: Array<{ id?: string; name?: string } | string> | null | undefined,
  subRoles: Array<{ id: string; name: string }>,
) {
  return (value ?? [])
    .map((item) => (typeof item === 'string' ? subRoles.find((role) => role.name === item)?.id : item.id))
    .filter((id): id is string => !!id)
}

function formatDateTime(value?: number | string | null) {
  if (value === undefined || value === null || value === '') return '--'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '--'
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

const tagClass =
  'inline-flex h-5 items-center rounded-[2px] border border-line-strong bg-active px-1.5 text-[12px] text-info'

const SEAT_OPERATOR = '席位操作员'

export default function UsersPage() {
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const currentUser = useAuthStore((state) => state.user)
  const [keyword, setKeyword] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<UserListItem | null>(null)
  const [form, setForm] = useState<UserFormState>(emptyForm)
  const [showPassword, setShowPassword] = useState(false)
  const [seatDialog, setSeatDialog] = useState<UserListItem | null>(null)
  const [seatToBind, setSeatToBind] = useState('')
  const [subRoleDialog, setSubRoleDialog] = useState<UserListItem | null>(null)
  const [subRoleToBind, setSubRoleToBind] = useState('')
  const [importOpen, setImportOpen] = useState(false)
  const [importFile, setImportFile] = useState<File | null>(null)
  const [importCover, setImportCover] = useState(false)
  const [importing, setImporting] = useState(false)
  const importRef = useRef<HTMLInputElement | null>(null)

  const usersQuery = useQuery({
    queryKey: ['users'],
    queryFn: () => api.get<{ list: UserListItem[]; total: number }>('/v1/user/info', { page: 1, size: 200 }),
  })
  // 与厂商一致：关联角色取 type=2，关联席位取 type=1
  const rolesQuery = useQuery({
    queryKey: ['user-role-options'],
    queryFn: () =>
      api.get<{ list: RoleItem[]; total: number }>('/v1/role/switchRole', { type: 2, size: 300 }),
  })
  const seatsQuery = useQuery({
    queryKey: ['user-seat-options'],
    queryFn: () =>
      api.get<{ list: RoleItem[]; total: number }>('/v1/role/switchRole', { type: 1, size: 300 }),
  })
  const subRolesQuery = useQuery({
    queryKey: ['user-subrole-options'],
    queryFn: () => api.get<{ list: SubRoleOption[]; total: number }>('/v1/sub_role/switchRole', { page: 1, size: 300 }),
  })
  const detailQuery = useQuery({
    queryKey: ['user-detail', editing?.id],
    queryFn: () => api.get<UserInfo>('/v1/user/detailByUserId', { userId: editing?.id }),
    enabled: modalOpen && !!editing?.id,
  })

  const users = usersQuery.data?.list ?? []
  const roles = rolesQuery.data?.list ?? []
  const seats = seatsQuery.data?.list ?? []
  const subRoles = subRolesQuery.data?.list ?? []
  const detail = detailQuery.data

  // 登录接口不返回 belongUsers，退回取列表中当前用户行的门户角色
  const currentUserRow = users.find((row) => row.id === currentUser?.id)
  const currentBelongUsers =
    (currentUser?.belongUsers ?? []).length > 0 ? currentUser?.belongUsers ?? [] : currentUserRow?.belongUsers ?? []
  const currentIsOpsAdmin =
    currentBelongUsers.includes('运维管理员') && currentUser?.username !== 'admin'
  const isOpsAdminRow = (row: UserListItem) => (row.belongUsers ?? []).includes('运维管理员')
  const rowProtected = (row: UserListItem) => row.username === 'admin' || row.id === currentUser?.id
  const rowLockedForOpsAdmin = (row: UserListItem) => currentIsOpsAdmin && isOpsAdminRow(row)

  // 打开编辑时先用列表数据填充，详情返回后再对齐头像与关联项
  useEffect(() => {
    if (!modalOpen || !editing) return
    setForm({
      username: editing.username,
      nickname: editing.nickname || '',
      password: '',
      desc: editing.desc || '',
      roleKey: roles.find((role) => (editing.belongUsers ?? []).includes(role.name))?.key ?? '',
      seatKeys: seatKeyList(editing.roles, seats),
      subRoleIds: subRoleIdList(editing.subRoles, subRoles),
      avatar: DEFAULT_AVATAR,
    })
    setShowPassword(false)
  }, [modalOpen, editing, roles, seats, subRoles])

  useEffect(() => {
    if (!modalOpen || !detail) return
    setForm((prev) => ({
      ...prev,
      nickname: detail.nickname || prev.nickname,
      desc: detail.desc || '',
      roleKey: detail.belongRole?.[0]?.key || prev.roleKey,
      seatKeys: seatKeyList(detail.roles, seats),
      subRoleIds: subRoleIdList(detail.subRoles, subRoles),
      avatar: detail.avatar
        ? detail.avatar.startsWith('data:')
          ? detail.avatar
          : `data:image/jpeg;base64,${detail.avatar}`
        : DEFAULT_AVATAR,
    }))
  }, [modalOpen, detail, seats, subRoles])

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    if (!q) return users
    return users.filter(
      (user) =>
        user.username.toLowerCase().includes(q) ||
        (user.nickname || '').toLowerCase().includes(q) ||
        (user.email || '').toLowerCase().includes(q),
    )
  }, [users, keyword])

  async function downloadFile(path: string, filename: string, init?: RequestInit) {
    const token = useAuthStore.getState().token
    try {
      const response = await fetch(`${API_BASE}${path}`, {
        ...init,
        credentials: 'include',
        headers: { ...(token ? { token } : {}), ...(init?.headers as Record<string, string> | undefined) },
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
      toast.success('文件已生成', filename)
    } catch (error) {
      toast.error('下载失败', errorMessage(error))
    }
  }

  function exportUsers() {
    if (filtered.length === 0) {
      toast.error('暂无用户可导出')
      return
    }
    downloadFile('/v1/user/backup', 'users.xls', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(filtered.map((user) => user.id)),
    })
  }

  function downloadTemplate() {
    downloadFile('/v1/user/import/template', 'user-import-template.xls')
  }

  async function importUsers() {
    if (!importFile) return
    const formData = new FormData()
    formData.append('file', importFile)
    const token = useAuthStore.getState().token
    setImporting(true)
    try {
      const response = await fetch(`${API_BASE}/v1/user/import?isCover=${importCover}`, {
        method: 'POST',
        credentials: 'include',
        headers: token ? { token } : undefined,
        body: formData,
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok || (payload && typeof payload === 'object' && 'code' in payload && Number(payload.code) !== 0)) {
        throw new Error((payload && 'msg' in payload ? String(payload.msg) : '') || `导入失败 (${response.status})`)
      }
      toast.success('用户导入成功')
      setImportOpen(false)
      setImportFile(null)
      setImportCover(false)
      queryClient.invalidateQueries({ queryKey: ['users'] })
    } catch (error) {
      toast.error('导入失败', errorMessage(error))
    } finally {
      setImporting(false)
    }
  }

  const saveMutation = useMutation({
    mutationFn: async () => {
      const role = roles.find((item) => item.key === form.roleKey)
      if (!editing) {
        if (!form.username.trim()) throw new Error('请输入用户名')
        if (!/^[A-Za-z0-9]+$/.test(form.username.trim())) throw new Error('不允许包含特殊字符')
        if (!form.nickname.trim()) throw new Error('请输入用户昵称')
        if (!form.password) throw new Error('请输入密码')
        if (form.password.length < 6 || form.password.length > 36) throw new Error('密码长度须在6-36字符之间')
        if (!role) throw new Error('请选择关联角色')
      }
      if (form.password && (form.password.length < 6 || form.password.length > 36)) throw new Error('密码长度须在6-36字符之间')
      if (!form.nickname.trim()) throw new Error('请输入用户昵称')
      const avatar = form.avatar.startsWith('data:')
        ? form.avatar.replace(/^data:image\/\w+;base64,/, '')
        : form.avatar
      // 与厂商请求体保持一致
      const body: Record<string, unknown> = {
        nickname: form.nickname.trim(),
        userList: role?.name || '',
        desc: form.desc.trim(),
        roleListKey: form.seatKeys,
        userListKey: role ? [role.key] : [],
        avatar,
      }
      if (editing) {
        if (form.password) body.password = form.password
        return api.put(`/v1/user/${editing.id}`, { ...body, subRoleListId: form.subRoleIds })
      }
      return api.post('/v1/user', {
        ...body,
        username: form.username.trim(),
        password: form.password,
        status: 1,
        subRoleListId: form.subRoleIds,
      })
    },
    onSuccess: () => {
      toast.success(editing ? '用户信息已更新' : '用户已创建')
      setModalOpen(false)
      setEditing(null)
      setForm(emptyForm)
      queryClient.invalidateQueries({ queryKey: ['users'] })
    },
    onError: (error) => toast.error('保存失败', errorMessage(error)),
  })

  const deleteMutation = useMutation({
    mutationFn: (ids: string[]) => Promise.all(ids.map((id) => api.del(`/v1/user/${id}`))),
    onSuccess: () => {
      toast.success('用户已删除')
      setSelected([])
      queryClient.invalidateQueries({ queryKey: ['users'] })
    },
    onError: (error) => toast.error('删除失败', errorMessage(error)),
  })

  const toggleStatusMutation = useMutation({
    mutationFn: ({ user, status }: { user: UserListItem; status: number }) => {
      const seatKeys = seatKeyList(user.roles, seats)
      const roleKeys = (user.belongUsers ?? [])
        .map((name) => roles.find((role) => role.name === name)?.key)
        .filter((key): key is string => !!key)
      return api.put(`/v1/user/${user.id}`, {
        status,
        username: null,
        password: null,
        roleListKey: seatKeys,
        userListKey: roleKeys,
      })
    },
    onSuccess: () => {
      toast.success('用户状态已更新')
      queryClient.invalidateQueries({ queryKey: ['users'] })
    },
    onError: (error) => toast.error('状态更新失败', errorMessage(error)),
  })

  const bindSeatMutation = useMutation({
    mutationFn: ({ user, roleId }: { user: UserListItem; roleId: string }) => {
      const existing = userNameList(user.roles)
        .map((name) => seats.find((seat) => seat.name === name)?.id)
        .filter((id): id is string => !!id)
      const roleIds = (user.belongUsers ?? [])
        .map((name) => roles.find((role) => role.name === name)?.id)
        .filter((id): id is string => !!id)
      return api.post('/v1/user/userToRole', {
        userId: user.id,
        roleIdList: Array.from(new Set([...roleIds, ...existing, roleId])),
      })
    },
    onSuccess: () => {
      toast.success('席位已关联')
      setSeatDialog(null)
      setSeatToBind('')
      queryClient.invalidateQueries({ queryKey: ['users'] })
    },
    onError: (error) => toast.error('关联失败', errorMessage(error)),
  })

  const bindSubRoleMutation = useMutation({
    mutationFn: ({ user, subRoleId }: { user: UserListItem; subRoleId: string }) => {
      const existing = subRoleIdList(user.subRoles, subRoles)
      return api.post(`/v1/sub_role/userAddRole/${user.id}`, {
        subRoleIdList: Array.from(new Set([...existing, subRoleId])),
      })
    },
    onSuccess: () => {
      toast.success('子角色已关联')
      setSubRoleDialog(null)
      setSubRoleToBind('')
      queryClient.invalidateQueries({ queryKey: ['users'] })
    },
    onError: (error) => toast.error('关联失败', errorMessage(error)),
  })

  function openCreate() {
    setEditing(null)
    setForm(emptyForm)
    setShowPassword(false)
    setModalOpen(true)
  }

  function openEdit(user: UserListItem) {
    setEditing(user)
    setShowPassword(false)
    setModalOpen(true)
  }

  async function remove(ids: string[]) {
    if (ids.length === 0) return
    const names = users.filter((user) => ids.includes(user.id)).map((user) => user.username)
    const ok = await confirm({
      title: ids.length > 1 ? '删除所选用户' : '删除用户',
      description:
        ids.length > 1 ? `确认删除所选用户？所选用户为：${names.join('、')}` : '确认该用户删除?',
      danger: true,
      confirmText: '确认',
    })
    if (ok) deleteMutation.mutate(ids)
  }

  const columns: Array<Column<UserListItem>> = [
    {
      key: 'index',
      header: '序号',
      width: 80,
      align: 'center',
      fixed: 'left',
      cell: (_row, index) => <span className="text-[14px] text-ink">{index + 1}</span>,
    },
    {
      key: 'username',
      header: '用户名',
      width: 150,
      align: 'center',
      fixed: 'left',
      cell: (row) => <span className="text-[14px] text-ink">{row.username}</span>,
    },
    {
      key: 'nickname',
      header: '用户昵称',
      width: 150,
      align: 'center',
      cell: (row) => <span className="text-[14px] text-ink">{row.nickname || '--'}</span>,
    },
    {
      key: 'roles',
      header: '关联角色',
      width: 202,
      align: 'center',
      tooltip: (row) =>
        ((row.belongUsers ?? []).length ? row.belongUsers : userNameList(row.roles))?.join('、') || undefined,
      cell: (row) => {
        const names = (row.belongUsers ?? []).length ? row.belongUsers : userNameList(row.roles)
        if (!names?.length) return <span className="text-[14px] text-ink">--</span>
        return <TagList names={names} tagClassName={tagClass} restClassName={tagClass} />
      },
    },
    {
      key: 'seats',
      header: '关联席位',
      width: 202,
      align: 'center',
      tooltip: (row) => userNameList(row.roles).join('、') || undefined,
      cell: (row) => {
        const names = userNameList(row.roles)
        // 与厂商一致：已关联席位后「添加席位」按钮仍在，可继续追加
        const canAdd = (row.belongUsers ?? []).includes(SEAT_OPERATOR)
        if (names.length === 0 && !canAdd) return <span className="text-[14px] text-ink">--</span>
        return (
          <div className="flex flex-col items-center gap-1">
            {names.length > 0 && <TagList names={names} tagClassName={tagClass} restClassName={tagClass} />}
            {canAdd && (
              <button
                type="button"
                className="inline-flex h-5 items-center gap-1 rounded-[2px] border border-line-strong px-1.5 text-[12px] text-info transition-colors hover:border-signal hover:text-ink"
                onClick={() => {
                  setSeatToBind('')
                  setSeatDialog(row)
                }}
              >
                <Plus size={10} /> 添加席位
              </button>
            )}
          </div>
        )
      },
    },
    {
      key: 'subRoles',
      header: '关联子角色',
      width: 202,
      align: 'center',
      cell: (row) => {
        const names = userNameList(row.subRoles)
        // 与厂商一致：已关联子角色后「添加子角色」按钮仍在，可继续追加
        const canAdd = (row.belongUsers ?? []).includes(SEAT_OPERATOR)
        if (names.length === 0 && !canAdd) return <span className="text-[14px] text-ink">--</span>
        return (
          <div className="flex flex-col items-center gap-1">
            {names.length > 0 && <TagList names={names} tagClassName={tagClass} restClassName={tagClass} />}
            {canAdd && (
              <button
                type="button"
                className="inline-flex h-5 items-center gap-1 rounded-[2px] border border-line-strong px-1.5 text-[12px] text-info transition-colors hover:border-signal hover:text-ink"
                onClick={() => {
                  setSubRoleToBind('')
                  setSubRoleDialog(row)
                }}
              >
                <Plus size={10} /> 添加子角色
              </button>
            )}
          </div>
        )
      },
    },
    {
      key: 'desc',
      header: '描述',
      width: 120,
      align: 'center',
      cell: (row) => <span className="block truncate text-[14px] text-ink">{row.desc || ''}</span>,
    },
    {
      key: 'updated',
      header: '更新时间',
      width: 200,
      align: 'center',
      cell: (row) => (
        <span className="whitespace-nowrap text-[14px] text-ink">{formatDateTime(row.updatedAt ?? row.createdAt)}</span>
      ),
    },
    {
      key: 'status',
      header: '禁用/启用',
      width: 120,
      align: 'center',
      cell: (row) => {
        const enabled = row.status !== 0
        const toggleDisabled =
          toggleStatusMutation.isPending || row.username === 'admin' || rowLockedForOpsAdmin(row)
        return (
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            disabled={toggleDisabled}
            className={`relative inline-flex h-[22px] w-[48px] flex-none items-center rounded-full px-0.5 text-[12px] text-white transition-colors ${
              enabled ? 'bg-signal' : 'bg-black/25'
            } ${toggleDisabled ? 'opacity-40 cursor-not-allowed' : ''}`}
            onClick={() => toggleStatusMutation.mutate({ user: row, status: enabled ? 0 : 1 })}
          >
            <span
              className={`absolute top-[2px] h-[18px] w-[18px] rounded-full bg-white transition-all ${
                enabled ? 'left-[28px]' : 'left-[2px]'
              }`}
            />
            <span className={`w-full whitespace-nowrap text-center ${enabled ? 'pr-[18px]' : 'pl-[18px]'}`}>{enabled ? '启用' : '禁用'}</span>
          </button>
        )
      },
    },
    {
      key: 'actions',
      header: '操作',
      width: 200,
      align: 'center',
      fixed: 'right',
      cell: (row) => {
        const locked = rowProtected(row) || rowLockedForOpsAdmin(row)
        return (
          <div className="flex items-center justify-center gap-3 text-[14px]">
            {rowLockedForOpsAdmin(row) ? (
              <span className="text-mute/50">编辑</span>
            ) : (
              <button
                type="button"
                className="text-signal transition-colors hover:text-info"
                onClick={() => openEdit(row)}
              >
                编辑
              </button>
            )}
            {locked ? (
              <span className="text-mute/50">删除</span>
            ) : (
              <button
                type="button"
                className="text-danger transition-colors hover:text-danger"
                onClick={() => remove([row.id])}
              >
                删除
              </button>
            )}
          </div>
        )
      },
    },
  ]

  return (
    <div>
      <PageToolbar
        search={{ value: keyword, onChange: setKeyword, placeholder: '请输入用户名搜索', width: 349 }}
      >
        <Button size="sm" variant="signal" onClick={openCreate}>
          <Plus size={11} /> 新增用户
        </Button>
        <Button size="sm" variant="signal" onClick={() => setImportOpen(true)}>
          <Upload size={11} /> 导入用户
        </Button>
        <Button size="sm" variant="signal" onClick={exportUsers}>
          <Download size={11} /> 导出用户
        </Button>
        <Button size="sm" disabled={selected.length === 0} onClick={() => remove(selected)}>
          删除用户
        </Button>
        <Button size="sm" onClick={downloadTemplate}>
          <FileDown size={11} /> 下载模板
        </Button>
      </PageToolbar>

      <Panel bodyClassName="p-0">
        <DataTable
          columns={columns}
          rows={filtered}
          rowKey={(row) => row.id}
          loading={usersQuery.isLoading}
          pageSize={10}
          scrollBodyHeight="auto"
          tableWidth={1665}
          selectionWidth={32}
          trailingSpacerWidth={7}
          selectable
          selectedKeys={selected}
          onSelectionChange={setSelected}
          emptyTitle="暂无数据"
        />
      </Panel>

      <Modal
        open={modalOpen}
        onOpenChange={(open) => {
          setModalOpen(open)
          if (!open) {
            setEditing(null)
            setForm(emptyForm)
          }
        }}
        title={editing ? '编辑用户' : '新增用户'}
        titleAlign="center"
        width={550}
        headerStyle={{ background: 'var(--color-head)', borderBottomColor: 'var(--color-line)' }}
        bodyStyle={{ padding: 20 }}
      >
        <div className="mb-4 flex justify-center">
          <img src={form.avatar} alt="用户头像" className="h-[72px] w-[72px] rounded-full object-cover" />
        </div>
        <div className="space-y-2.5">
          {!editing && (
            <FormRow label="用户名" required>
              <input
                className="field h-8"
                value={form.username}
                onChange={(event) => setForm({ ...form, username: event.target.value })}
                placeholder="请输入用户名"
              />
            </FormRow>
          )}
          <FormRow label="用户昵称" required>
            <input
              className="field h-8"
              value={form.nickname}
              onChange={(event) => setForm({ ...form, nickname: event.target.value })}
              placeholder="请输入用户昵称"
            />
          </FormRow>
          <FormRow label="密码" required={!editing}>
            <div className="relative">
              <input
                className="field h-8 pr-8"
                type={showPassword ? 'text' : 'password'}
                autoComplete="off"
                value={form.password}
                onChange={(event) => setForm({ ...form, password: event.target.value })}
                placeholder={editing ? '不输入密码表示不修改密码' : '请输入密码'}
              />
              <button
                type="button"
                aria-label={showPassword ? '隐藏密码' : '显示密码'}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-mute transition-colors hover:text-ink"
                onClick={() => setShowPassword((value) => !value)}
              >
                {showPassword ? <EyeOff size={13} /> : <Eye size={13} />}
              </button>
            </div>
          </FormRow>
          <FormRow label="关联角色" required>
            <Select
              className="h-8"
              value={form.roleKey}
              disabled={!!editing && (editing.username === 'admin' || editing.username === 'dev' || editing.id === currentUser?.id)}
              options={roles.map((role) => ({ value: role.key, label: role.name }))}
              placeholder="请选择关联角色"
              onChange={(value) => setForm({ ...form, roleKey: value })}
            />
          </FormRow>
          <FormRow label="关联席位">
            <MultiSelect
              value={form.seatKeys}
              options={seats.map((seat) => ({ value: seat.key, label: seat.name }))}
              placeholder="请选择关联席位"
              onChange={(value) => setForm({ ...form, seatKeys: value })}
            />
          </FormRow>
          <FormRow label="关联子角色">
            <MultiSelect
              value={form.subRoleIds}
              options={subRoles.map((role) => ({ value: role.id, label: role.name }))}
              placeholder="请选择关联子角色"
              onChange={(value) => setForm({ ...form, subRoleIds: value })}
            />
          </FormRow>
          <FormRow label="描述">
            <textarea
              className="field"
              rows={3}
              value={form.desc}
              onChange={(event) => setForm({ ...form, desc: event.target.value })}
            />
          </FormRow>
        </div>
        <div className="mt-4 flex items-center justify-end gap-2">
          <Button size="sm" onClick={() => setModalOpen(false)}>
            取消
          </Button>
          <Button size="sm" variant="primary" loading={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
            确定
          </Button>
        </div>
      </Modal>

      <Modal
        open={!!seatDialog}
        onOpenChange={(open) => {
          if (!open) {
            setSeatDialog(null)
            setSeatToBind('')
          }
        }}
        title="新增关联席位"
        titleAlign="center"
        width={550}
        headerStyle={{ background: 'var(--color-head)', borderBottomColor: 'var(--color-line)' }}
        bodyStyle={{ padding: 20 }}
      >
        <FormRow label="关联席位">
          <Select
            className="h-8"
            value={seatToBind}
            options={seats
              .filter((seat) => !userNameList(seatDialog?.roles).includes(seat.name))
              .map((seat) => ({ value: seat.id, label: seat.name }))}
            placeholder="请选择席位"
            onChange={setSeatToBind}
          />
        </FormRow>
        <div className="mt-4 flex items-center justify-end gap-2">
          <Button size="sm" onClick={() => setSeatDialog(null)}>
            取消
          </Button>
          <Button
            size="sm"
            variant="primary"
            disabled={!seatToBind}
            loading={bindSeatMutation.isPending}
            onClick={() => {
              if (seatDialog && seatToBind) bindSeatMutation.mutate({ user: seatDialog, roleId: seatToBind })
            }}
          >
            确定
          </Button>
        </div>
      </Modal>

      <Modal
        open={!!subRoleDialog}
        onOpenChange={(open) => {
          if (!open) {
            setSubRoleDialog(null)
            setSubRoleToBind('')
          }
        }}
        title="新增关联子角色"
        titleAlign="center"
        width={520}
        headerStyle={{ background: 'var(--color-head)', borderBottomColor: 'var(--color-line)' }}
        bodyStyle={{ padding: 20 }}
      >
        <FormRow label="关联子角色">
          <Select
            className="h-8"
            value={subRoleToBind}
            options={subRoles
              .filter((role) => !userNameList(subRoleDialog?.subRoles).includes(role.name))
              .map((role) => ({ value: role.id, label: role.name }))}
            placeholder="请选择子角色"
            onChange={setSubRoleToBind}
          />
        </FormRow>
        <div className="mt-4 flex items-center justify-end gap-2">
          <Button size="sm" onClick={() => setSubRoleDialog(null)}>
            取消
          </Button>
          <Button
            size="sm"
            variant="primary"
            disabled={!subRoleToBind}
            loading={bindSubRoleMutation.isPending}
            onClick={() => {
              if (subRoleDialog && subRoleToBind) {
                bindSubRoleMutation.mutate({ user: subRoleDialog, subRoleId: subRoleToBind })
              }
            }}
          >
            确定
          </Button>
        </div>
      </Modal>

      <Modal
        open={importOpen}
        onOpenChange={(open) => {
          setImportOpen(open)
          if (!open) {
            setImportFile(null)
            setImportCover(false)
          }
        }}
        title="导入用户"
        titleAlign="center"
        width={520}
        headerStyle={{ background: 'var(--color-head)', borderBottomColor: 'var(--color-line)' }}
        footer={
          <>
            <Button size="sm" onClick={() => setImportOpen(false)}>
              取消
            </Button>
            <Button size="sm" variant="signal" loading={importing} disabled={!importFile} onClick={importUsers}>
              确定
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <input
            ref={importRef}
            type="file"
            accept=".xls,.xlsx"
            className="hidden"
            onChange={(event) => {
              setImportFile(event.target.files?.[0] ?? null)
              event.target.value = ''
            }}
          />
          <button
            onClick={() => importRef.current?.click()}
            className="flex w-full flex-col items-center gap-2 rounded-lg border border-dashed border-line-strong px-4 py-8 text-mute hover:border-signal hover:text-signal"
          >
            <Upload size={18} strokeWidth={1.4} />
            <span className="text-[12px]">{importFile ? importFile.name : '单击或拖动文件到该区域以上传'}</span>
          </button>
          <div className="flex items-center gap-4">
            <span className="text-[14px] text-ink-3">导入的重复数据是否覆盖</span>
            <label className="flex cursor-pointer items-center gap-1.5 text-[14px] text-ink-3">
              <input
                type="radio"
                name="user-import-cover"
                className="accent-[var(--color-signal)]"
                checked={importCover}
                onChange={() => setImportCover(true)}
              />
              是
            </label>
            <label className="flex cursor-pointer items-center gap-1.5 text-[14px] text-ink-3">
              <input
                type="radio"
                name="user-import-cover"
                className="accent-[var(--color-signal)]"
                checked={!importCover}
                onChange={() => setImportCover(false)}
              />
              否
            </label>
          </div>
        </div>
      </Modal>
    </div>
  )
}
