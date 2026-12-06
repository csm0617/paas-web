import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, FileDown, Plus, Upload } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { api, API_BASE, errorMessage } from '@/lib/api'
import { toast } from '@/stores/toast'
import { useAuthStore } from '@/stores/auth'
import type { RoleItem, Software, UserListItem } from '@/types'
import { DataTable, type Column } from '@/components/DataTable'
import { Button, Drawer, FormRow, Modal, MultiSelect, PageToolbar, Panel, TagList, useConfirm } from '@/components/ui'

const CHIP_CLASS =
  'inline-flex h-5 items-center rounded-[2px] border border-line-strong bg-active px-1.5 text-[12px] text-info'

function formatDateTime(value?: string | number | null) {
  if (value === undefined || value === null || value === '') return '--'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '--'
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

export default function RolesPage() {
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const [keyword, setKeyword] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [createOpen, setCreateOpen] = useState(false)
  const [form, setForm] = useState({
    key: '',
    name: '',
    nameUs: '',
    nameFr: '',
    desc: '',
    subRoleIds: [] as string[],
    softwareNames: [] as string[],
  })
  const [editRole, setEditRole] = useState<RoleItem | null>(null)
  const [editForm, setEditForm] = useState({ name: '', nameUs: '', nameFr: '', key: '', desc: '' })
  const [configTab, setConfigTab] = useState<'info' | 'users' | 'apps'>('info')
  const [addUserOpen, setAddUserOpen] = useState(false)
  const [addUserIds, setAddUserIds] = useState<string[]>([])
  const [addAppOpen, setAddAppOpen] = useState(false)
  const [addAppIds, setAddAppIds] = useState<string[]>([])
  // 列表行直接点「添加应用/添加子角色」时不打开配置抽屉，只弹对应弹窗
  const [appTarget, setAppTarget] = useState<RoleItem | null>(null)
  const [addSubRoleOpen, setAddSubRoleOpen] = useState(false)
  const [addSubRoleIds, setAddSubRoleIds] = useState<string[]>([])
  const [subRoleTarget, setSubRoleTarget] = useState<RoleItem | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [importFile, setImportFile] = useState<File | null>(null)
  const [importCover, setImportCover] = useState(false)
  const [importing, setImporting] = useState(false)
  const importRef = useRef<HTMLInputElement | null>(null)

  // 厂商「席位管理」取的是 type=1 的席位（应用席位），type=2 的门户角色不在本页展示
  const query = useQuery({
    queryKey: ['roles', 'seat'],
    queryFn: () =>
      api.get<{ list: RoleItem[]; total: number }>('/v1/role/switchRole', { type: 1, page: 1, size: 100 }),
  })
  const softwareQuery = useQuery({
    queryKey: ['role-edit-software'],
    queryFn: () => api.get<{ softwareList: Software[]; total: number }>('/v1/software', { page: 1, size: 200 }),
    enabled: createOpen || !!editRole || addAppOpen,
  })
  const subRolesQuery = useQuery({
    queryKey: ['role-subrole-options'],
    queryFn: () =>
      api.get<{ list: Array<{ id: string; name: string }>; total: number }>('/v1/sub_role/switchRole', {
        page: 1,
        size: 300,
      }),
    enabled: createOpen || addSubRoleOpen,
  })
  const usersQuery = useQuery({
    queryKey: ['role-edit-users'],
    queryFn: () => api.get<{ list: UserListItem[]; total: number }>('/v1/user/info', { page: 1, size: 200 }),
    enabled: !!editRole || addUserOpen,
  })

  const roles = query.data?.list ?? []
  const configRole = roles.find((item) => item.id === editRole?.id) ?? editRole
  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    if (!q) return roles
    return roles.filter((role) =>
      [role.name, role.key, role.desc].some((value) => (value || '').toLowerCase().includes(q)),
    )
  }, [roles, keyword])

  const createMutation = useMutation({
    mutationFn: () =>
      api.post('/v1/role', {
        key: form.key.trim(),
        name: form.name.trim(),
        nameUs: form.nameUs.trim(),
        nameFr: form.nameFr.trim(),
        desc: form.desc.trim(),
        type: 1,
        softwareList: form.softwareNames,
        userList: [],
        subRoleIdList: form.subRoleIds,
      }),
    onSuccess: () => {
      toast.success('席位已创建')
      setCreateOpen(false)
      setForm({ key: '', name: '', nameUs: '', nameFr: '', desc: '', subRoleIds: [], softwareNames: [] })
      queryClient.invalidateQueries({ queryKey: ['roles'] })
    },
    onError: (error) => toast.error('创建失败', errorMessage(error)),
  })

  const deleteMutation = useMutation({
    mutationFn: (roleIds: string[]) =>
      Promise.all(roleIds.map((roleId) => api.del('/v1/role', undefined, { roleId }))),
    onSuccess: () => {
      toast.success('席位已删除')
      setSelected([])
      queryClient.invalidateQueries({ queryKey: ['roles'] })
    },
    onError: (error) => toast.error('删除失败', errorMessage(error)),
  })

  const infoMutation = useMutation({
    mutationFn: () => {
      if (!editRole) throw new Error('未选择席位')
      if (!editForm.name.trim()) throw new Error('席位名称不能为空')
      return api.put(`/v1/role/${editRole.id}`, {
        name: editForm.name.trim(),
        nameUs: editForm.nameUs.trim(),
        nameFr: editForm.nameFr.trim(),
        key: editForm.key.trim(),
        desc: editForm.desc.trim() || null,
      })
    },
    onSuccess: () => {
      toast.success('席位信息已更新')
      queryClient.invalidateQueries({ queryKey: ['roles'] })
      queryClient.invalidateQueries({ queryKey: ['role-detail'] })
    },
    onError: (error) => toast.error('更新失败', errorMessage(error)),
  })

  const bindUsersMutation = useMutation({
    mutationFn: () => api.post(`/v1/role/${editRole?.id}/users`, addUserIds),
    onSuccess: () => {
      toast.success('用户已关联')
      setAddUserOpen(false)
      setAddUserIds([])
      queryClient.invalidateQueries({ queryKey: ['roles'] })
      queryClient.invalidateQueries({ queryKey: ['role-detail'] })
    },
    onError: (error) => toast.error('关联失败', errorMessage(error)),
  })

  const unbindUserMutation = useMutation({
    mutationFn: (userId: string) => api.del(`/v1/role/${editRole?.id}/${userId}`),
    onSuccess: () => {
      toast.success('已解除关联')
      queryClient.invalidateQueries({ queryKey: ['roles'] })
      queryClient.invalidateQueries({ queryKey: ['role-detail'] })
    },
    onError: (error) => toast.error('解除失败', errorMessage(error)),
  })

  const bindAppsMutation = useMutation({
    mutationFn: () => api.post(`/v1/role/${appTarget?.id ?? editRole?.id}/software`, addAppIds),
    onSuccess: () => {
      toast.success('应用已关联')
      setAddAppOpen(false)
      setAddAppIds([])
      setAppTarget(null)
      queryClient.invalidateQueries({ queryKey: ['roles'] })
      queryClient.invalidateQueries({ queryKey: ['role-detail'] })
    },
    onError: (error) => toast.error('关联失败', errorMessage(error)),
  })

  const unbindAppMutation = useMutation({
    mutationFn: (appId: string) => api.del(`/v1/role/${editRole?.id}/app/${appId}`),
    onSuccess: () => {
      toast.success('已解除关联')
      queryClient.invalidateQueries({ queryKey: ['roles'] })
      queryClient.invalidateQueries({ queryKey: ['role-detail'] })
    },
    onError: (error) => toast.error('解除失败', errorMessage(error)),
  })

  const bindSubRolesMutation = useMutation({
    mutationFn: () => api.post(`/v1/role/${subRoleTarget?.id ?? editRole?.id}/suRoles`, addSubRoleIds),
    onSuccess: () => {
      toast.success('子角色已关联')
      setAddSubRoleOpen(false)
      setAddSubRoleIds([])
      setSubRoleTarget(null)
      queryClient.invalidateQueries({ queryKey: ['roles'] })
      queryClient.invalidateQueries({ queryKey: ['role-detail'] })
    },
    onError: (error) => toast.error('关联失败', errorMessage(error)),
  })

  function openEdit(role: RoleItem) {
    setEditRole(role)
    setEditForm({
      name: role.name,
      nameUs: role.nameUs || '',
      nameFr: role.nameFr || '',
      key: role.key,
      desc: role.desc || '',
    })
    setConfigTab('info')
  }

  async function remove(ids: string[]) {
    const deletable = ids.filter((id) => {
      const role = roles.find((item) => item.id === id)
      return role && !role.admin
    })
    if (deletable.length === 0) {
      toast.warn('内置席位不可删除')
      return
    }
    const names = roles.filter((role) => deletable.includes(role.id)).map((role) => role.name)
    const ok = await confirm({
      title: '删除席位',
      description:
        deletable.length > 1
          ? `确认删除所选席位？所选席位为：${names.join('、')}`
          : '确认删除该席位?删除之后席位将与用户和应用等解绑，可能导致用户无法登录系统。',
      danger: true,
      confirmText: '确定',
    })
    if (ok) deleteMutation.mutate(deletable)
  }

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

  function exportRoles() {
    if (roles.length === 0) {
      toast.error('暂无席位可导出')
      return
    }
    downloadFile('/v1/role/backup', 'roles.xls', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(roles.map((role) => role.id)),
    })
  }

  function downloadTemplate() {
    downloadFile('/v1/role/import/template', 'role-import-template.xls')
  }

  async function importRoles() {
    if (!importFile) return
    const formData = new FormData()
    formData.append('file', importFile)
    const token = useAuthStore.getState().token
    setImporting(true)
    try {
      const response = await fetch(`${API_BASE}/v1/role/import?isCover=${importCover}`, {
        method: 'POST',
        credentials: 'include',
        headers: token ? { token } : undefined,
        body: formData,
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok || (payload && typeof payload === 'object' && 'code' in payload && Number(payload.code) !== 0)) {
        throw new Error((payload && 'msg' in payload ? String(payload.msg) : '') || `导入失败 (${response.status})`)
      }
      toast.success('席位导入成功')
      setImportOpen(false)
      setImportFile(null)
      setImportCover(false)
      queryClient.invalidateQueries({ queryKey: ['roles'] })
    } catch (error) {
      toast.error('导入失败', errorMessage(error))
    } finally {
      setImporting(false)
    }
  }

  const columns: Array<Column<RoleItem>> = [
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
      header: '席位名称',
      width: 200,
      align: 'center',
      fixed: 'left',
      tooltip: true,
      cell: (row) => <span className="text-[14px] text-ink">{row.name}</span>,
    },
    {
      key: 'key',
      header: '唯一标识',
      width: 107,
      align: 'center',
      tooltip: true,
      cell: (row) => <span className="text-[14px] text-ink">{row.key}</span>,
    },
    {
      key: 'software',
      header: '关联应用',
      width: 202,
      align: 'center',
      tooltip: (row) =>
        (row.softwareList ?? [])
          .map((item) => item.appName || item.name)
          .filter(Boolean)
          .join('、') || undefined,
      cell: (row) => {
        const names = (row.softwareList ?? []).map((item) => item.appName || item.name).filter(Boolean) as string[]
        // 与厂商一致：已关联应用后「添加应用」按钮仍在，可继续追加
        return (
          <div className="flex flex-col items-center gap-1">
            {names.length > 0 && <TagList names={names} tagClassName={CHIP_CLASS} restClassName={CHIP_CLASS} />}
            <button
              type="button"
              className="inline-flex h-5 items-center gap-1 rounded-[2px] border border-line-strong px-1.5 text-[12px] text-info transition-colors hover:border-signal hover:text-ink"
              onClick={() => {
                setAppTarget(row)
                setAddAppIds([])
                setAddAppOpen(true)
              }}
            >
              <Plus size={10} /> 添加应用
            </button>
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
        const names = (row.subRoleList ?? []).map((item) => item.name).filter(Boolean) as string[]
        // 与厂商一致：已关联子角色后「添加子角色」按钮仍在，可继续追加
        return (
          <div className="flex flex-col items-center gap-1">
            {names.length > 0 && <TagList names={names} tagClassName={CHIP_CLASS} restClassName={CHIP_CLASS} />}
            <button
              type="button"
              className="inline-flex h-5 items-center gap-1 rounded-[2px] border border-line-strong px-1.5 text-[12px] text-info transition-colors hover:border-signal hover:text-ink"
              onClick={() => {
                setSubRoleTarget(row)
                setAddSubRoleIds([])
                setAddSubRoleOpen(true)
              }}
            >
              <Plus size={10} /> 添加子角色
            </button>
          </div>
        )
      },
    },
    {
      key: 'updated',
      header: '更新时间',
      width: 180,
      align: 'center',
      tooltip: true,
      cell: (row) => (
        <span className="whitespace-nowrap text-[14px] text-ink">{formatDateTime(row.updatedAt ?? row.createdAt)}</span>
      ),
    },
    {
      key: 'online',
      header: '已登录用户',
      width: 120,
      align: 'center',
      cell: (row) => (
        <span className="text-[14px] text-ink">
          {Array.isArray(row.onLineUserList) ? row.onLineUserList.length : '--'}
        </span>
      ),
    },
    {
      key: 'desc',
      header: '席位描述',
      width: 160,
      align: 'center',
      cell: (row) => <span className="block truncate text-[14px] text-ink">{row.desc || '--'}</span>,
    },
    {
      key: 'actions',
      header: '操作',
      width: 200,
      align: 'center',
      fixed: 'right',
      cell: (row) => (
        <div className="flex items-center justify-center gap-3 text-[14px]">
          <button
            type="button"
            className="text-signal transition-colors hover:text-info"
            onClick={() => openEdit(row)}
          >
            配置
          </button>
          {row.admin ? (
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
      ),
    },
  ]

  return (
    <div>
      <PageToolbar search={{ value: keyword, onChange: setKeyword, placeholder: '请输入席位名搜索', width: 349 }}>
        <Button size="sm" variant="signal" onClick={() => setCreateOpen(true)}>
          <Plus size={11} /> 新增席位
        </Button>
        <Button size="sm" variant="signal" onClick={() => setImportOpen(true)}>
          <Upload size={11} /> 导入席位
        </Button>
        <Button
          size="sm"
          variant={selected.length > 0 ? 'signal' : 'default'}
          onClick={exportRoles}
          disabled={selected.length === 0}
        >
          <Download size={11} /> 导出席位
        </Button>
        <Button size="sm" onClick={downloadTemplate}>
          <FileDown size={11} /> 下载模板
        </Button>
        <Button size="sm" disabled={selected.length === 0} onClick={() => remove(selected)}>
          删除席位
        </Button>
      </PageToolbar>

      <Panel bodyClassName="p-0">
        <DataTable
          columns={columns}
          rows={filtered}
          rowKey={(row) => row.id || row.key}
          loading={query.isLoading}
          pageSize={10}
          scrollBodyHeight="auto"
          selectionWidth={32}
          trailingSpacerWidth={7}
          tableWidth={1490}
          selectable
          selectedKeys={selected}
          onSelectionChange={setSelected}
          emptyTitle="暂无数据"
        />
      </Panel>

      <Modal
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="新增席位"
        titleAlign="center"
        width={560}
        headerStyle={{ background: 'var(--color-head)', borderBottomColor: 'var(--color-line)' }}
        bodyStyle={{ padding: 20 }}
      >
        <div className="space-y-2.5">
          <FormRow label="席位名称" required>
            <input
              className="field h-8"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              placeholder="请输入席位名称"
            />
          </FormRow>
          <FormRow label="英文名称">
            <input
              className="field h-8"
              value={form.nameUs}
              onChange={(event) => setForm({ ...form, nameUs: event.target.value })}
            />
          </FormRow>
          <FormRow label="法文名称">
            <input
              className="field h-8"
              value={form.nameFr}
              onChange={(event) => setForm({ ...form, nameFr: event.target.value })}
            />
          </FormRow>
          <FormRow label="唯一标识" required>
            <input
              className="field h-8 font-mono"
              value={form.key}
              onChange={(event) =>
                setForm({ ...form, key: event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })
              }
              placeholder="请输入唯一标识"
            />
          </FormRow>
          <FormRow label="关联子角色">
            <MultiSelect
              value={form.subRoleIds}
              options={(subRolesQuery.data?.list ?? []).map((role) => ({ value: role.id, label: role.name }))}
              placeholder="请选择关联子角色"
              onChange={(value) => setForm({ ...form, subRoleIds: value })}
            />
          </FormRow>
          <FormRow label="关联应用">
            <MultiSelect
              value={form.softwareNames}
              options={(softwareQuery.data?.softwareList ?? []).map((software) => ({
                value: software.name,
                label: software.name,
              }))}
              placeholder="请选择关联应用"
              onChange={(value) => setForm({ ...form, softwareNames: value })}
            />
          </FormRow>
          <FormRow label="席位描述">
            <textarea
              className="field"
              rows={3}
              value={form.desc}
              onChange={(event) => setForm({ ...form, desc: event.target.value })}
            />
          </FormRow>
        </div>
        <div className="mt-4 flex items-center justify-end gap-2">
          <Button size="sm" onClick={() => setCreateOpen(false)}>
            取消
          </Button>
          <Button
            size="sm"
            variant="primary"
            disabled={!form.key.trim() || !form.name.trim()}
            loading={createMutation.isPending}
            onClick={() => createMutation.mutate()}
          >
            确定
          </Button>
        </div>
      </Modal>

      <Drawer
        open={!!editRole}
        onOpenChange={(open) => !open && setEditRole(null)}
        title={editRole ? `席位配置: ${editRole.name}` : '席位配置'}
        width={900}
      >
        {editRole && (
          <div>
            <div className="mb-4 flex items-center gap-8 border-b border-line">
              {[
                { key: 'info', label: '席位信息' },
                { key: 'users', label: '用户关联' },
                { key: 'apps', label: '应用关联' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  className={`-mb-px border-b-2 pb-2 text-[14px] transition-colors ${
                    configTab === tab.key
                      ? 'border-[#1670c2] text-signal'
                      : 'border-transparent text-ink-3 hover:text-ink'
                  }`}
                  onClick={() => setConfigTab(tab.key as 'info' | 'users' | 'apps')}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {configTab === 'info' && (
              <div className="max-w-[760px]">
                <div className="space-y-2.5">
                  <FormRow label="席位名称" required>
                    <input
                      className="field h-8"
                      value={editForm.name}
                      onChange={(event) => setEditForm({ ...editForm, name: event.target.value })}
                    />
                  </FormRow>
                  <FormRow label="席位英文名称" labelWidth={104}>
                    <input
                      className="field h-8"
                      value={editForm.nameUs}
                      onChange={(event) => setEditForm({ ...editForm, nameUs: event.target.value })}
                    />
                  </FormRow>
                  <FormRow label="席位法文名称" labelWidth={104}>
                    <input
                      className="field h-8"
                      value={editForm.nameFr}
                      onChange={(event) => setEditForm({ ...editForm, nameFr: event.target.value })}
                    />
                  </FormRow>
                  <FormRow label="席位标识" required labelWidth={104}>
                    <input
                      className="field h-8 font-mono"
                      value={editForm.key}
                      onChange={(event) => setEditForm({ ...editForm, key: event.target.value })}
                    />
                  </FormRow>
                  <FormRow label="席位描述" labelWidth={104}>
                    <textarea
                      className="field"
                      rows={3}
                      value={editForm.desc}
                      onChange={(event) => setEditForm({ ...editForm, desc: event.target.value })}
                    />
                  </FormRow>
                </div>
                <div className="mt-4">
                  <Button size="sm" variant="primary" loading={infoMutation.isPending} onClick={() => infoMutation.mutate()}>
                    更新
                  </Button>
                </div>
              </div>
            )}

            {configTab === 'users' && (
              <div>
                <div className="mb-3">
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => {
                      setAddUserIds([])
                      setAddUserOpen(true)
                    }}
                  >
                    <Plus size={11} /> 新增关联用户
                  </Button>
                </div>
                <div className="border border-line">
                  <table className="w-full text-[14px]">
                    <thead>
                      <tr className="border-b border-line bg-paper-2 text-ink-3">
                        <th className="px-4 py-2 text-center font-normal">用户名</th>
                        <th className="px-4 py-2 text-center font-normal">更新时间</th>
                        <th className="px-4 py-2 text-center font-normal">描述</th>
                        <th className="px-4 py-2 text-center font-normal">操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(configRole?.userList ?? []).map((user) => {
                        const userId = user.id || user.userId
                        const meta = (usersQuery.data?.list ?? []).find((item) => item.id === userId)
                        return (
                          <tr key={userId} className="border-b border-line/60 last:border-b-0">
                            <td className="px-4 py-2.5 text-center text-ink">{user.username || user.userName || '—'}</td>
                            <td className="px-4 py-2.5 text-center text-ink">
                              {formatDateTime(user.updatedAt ?? meta?.updatedAt ?? meta?.createdAt)}
                            </td>
                            <td className="px-4 py-2.5 text-center text-ink">{user.desc || meta?.desc || ''}</td>
                            <td className="px-4 py-2.5 text-center">
                              <button
                                type="button"
                                className="text-danger transition-colors hover:text-danger"
                                onClick={async () => {
                                  if (!userId) return
                                  const ok = await confirm({
                                    title: '解除关联用户',
                                    description:
                                      '确认解除关联该用户?解除关联之后该用户将与席位解绑，用户将无法登陆该席位。',
                                    danger: true,
                                    confirmText: '确定',
                                  })
                                  if (ok) unbindUserMutation.mutate(userId)
                                }}
                              >
                                解除关联
                              </button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                  {(configRole?.userList ?? []).length === 0 && (
                    <div className="py-12 text-center text-[14px] text-mute">暂无数据</div>
                  )}
                </div>
              </div>
            )}

            {configTab === 'apps' && (
              <div>
                <div className="mb-3">
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => {
                      setAppTarget(null)
                      setAddAppIds([])
                      setAddAppOpen(true)
                    }}
                  >
                    <Plus size={11} /> 新增关联应用
                  </Button>
                </div>
                <div className="border border-line">
                  <table className="w-full text-[14px]">
                    <thead>
                      <tr className="border-b border-line bg-paper-2 text-ink-3">
                        <th className="px-4 py-2 text-center font-normal">应用名</th>
                        <th className="px-4 py-2 text-center font-normal">应用标识</th>
                        <th className="px-4 py-2 text-center font-normal">类型</th>
                        <th className="px-4 py-2 text-center font-normal">更新时间</th>
                        <th className="px-4 py-2 text-center font-normal">操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(configRole?.softwareList ?? []).map((app, index) => (
                        <tr key={`${app.appId || app.id || index}`} className="border-b border-line/60 last:border-b-0">
                          <td className="px-4 py-2.5 text-center text-ink">{app.appName || app.software?.type || app.name}</td>
                          <td className="px-4 py-2.5 text-center text-ink">
                            {app.software?.key || app.key || app.appId || ''}
                          </td>
                          <td className="px-4 py-2.5 text-center text-ink">{app.software?.type || app.type || ''}</td>
                          <td className="px-4 py-2.5 text-center text-ink">
                            {formatDateTime(app.updatedAt ?? app.software?.updatedAt)}
                          </td>
                          <td className="px-4 py-2.5 text-center">
                            <button
                              type="button"
                              className="text-danger transition-colors hover:text-danger"
                              onClick={async () => {
                                const appId = app.appId || (typeof app.id === 'string' ? app.id : '')
                                if (!appId) return
                                const ok = await confirm({
                                  title: '解除关联应用',
                                  description:
                                    '确认解除关联该应用?解除关联之后该应用将与席位解绑，席位下的用户将看不到该应用。',
                                  danger: true,
                                  confirmText: '确定',
                                })
                                if (ok) unbindAppMutation.mutate(appId)
                              }}
                            >
                              解除关联
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {(configRole?.softwareList ?? []).length === 0 && (
                    <div className="py-12 text-center text-[14px] text-mute">暂无数据</div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </Drawer>

      <Modal
        open={addUserOpen}
        onOpenChange={(open) => {
          setAddUserOpen(open)
          if (!open) setAddUserIds([])
        }}
        title="新增关联用户"
        titleAlign="center"
        width={544}
        headerStyle={{ background: 'var(--color-head)', borderBottomColor: 'var(--color-line)' }}
        bodyStyle={{ padding: 20 }}
      >
        <FormRow label="关联用户">
          <MultiSelect
            value={addUserIds}
            options={(usersQuery.data?.list ?? [])
              .filter((user) => (user.belongUsers ?? []).includes('席位操作员'))
              .filter((user) => !(configRole?.userList ?? []).some((item) => item.id === user.id || item.userId === user.id))
              .map((user) => ({ value: user.id, label: user.nickname || user.username }))}
            placeholder="请选择用户"
            onChange={setAddUserIds}
          />
        </FormRow>
        <div className="mt-4 flex items-center justify-end gap-2">
          <Button size="sm" onClick={() => setAddUserOpen(false)}>
            取消
          </Button>
          <Button
            size="sm"
            variant="primary"
            disabled={addUserIds.length === 0}
            loading={bindUsersMutation.isPending}
            onClick={() => bindUsersMutation.mutate()}
          >
            确定
          </Button>
        </div>
      </Modal>

      <Modal
        open={addAppOpen}
        onOpenChange={(open) => {
          setAddAppOpen(open)
          if (!open) {
            setAddAppIds([])
            setAppTarget(null)
          }
        }}
        title="新增应用关联"
        titleAlign="center"
        width={544}
        headerStyle={{ background: 'var(--color-head)', borderBottomColor: 'var(--color-line)' }}
        bodyStyle={{ padding: 20 }}
      >
        <FormRow label="关联应用" required>
          <MultiSelect
            value={addAppIds}
            options={(softwareQuery.data?.softwareList ?? [])
              .filter((software) =>
                !((appTarget ?? configRole)?.softwareList ?? []).some((item) => item.appId === software.id || item.id === software.id),
              )
              .map((software) => ({ value: software.id, label: software.name }))}
            placeholder="请选择应用"
            onChange={setAddAppIds}
          />
        </FormRow>
        <div className="mt-4 flex items-center justify-end gap-2">
          <Button size="sm" onClick={() => setAddAppOpen(false)}>
            取消
          </Button>
          <Button
            size="sm"
            variant="primary"
            disabled={addAppIds.length === 0}
            loading={bindAppsMutation.isPending}
            onClick={() => bindAppsMutation.mutate()}
          >
            确定
          </Button>
        </div>
      </Modal>

      <Modal
        open={addSubRoleOpen}
        onOpenChange={(open) => {
          setAddSubRoleOpen(open)
          if (!open) {
            setAddSubRoleIds([])
            setSubRoleTarget(null)
          }
        }}
        title="新增关联子角色"
        titleAlign="center"
        width={520}
        headerStyle={{ background: 'var(--color-head)', borderBottomColor: 'var(--color-line)' }}
        bodyStyle={{ padding: 20 }}
      >
        <FormRow label="关联子角色">
          <MultiSelect
            value={addSubRoleIds}
            options={(subRolesQuery.data?.list ?? [])
              .filter((role) => !((subRoleTarget ?? configRole)?.subRoleList ?? []).some((item) => item.id === role.id))
              .map((role) => ({ value: role.id, label: role.name }))}
            placeholder="请选择子角色"
            onChange={setAddSubRoleIds}
          />
        </FormRow>
        <div className="mt-4 flex items-center justify-end gap-2">
          <Button size="sm" onClick={() => setAddSubRoleOpen(false)}>
            取消
          </Button>
          <Button
            size="sm"
            variant="primary"
            disabled={addSubRoleIds.length === 0}
            loading={bindSubRolesMutation.isPending}
            onClick={() => bindSubRolesMutation.mutate()}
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
        title="导入席位"
        titleAlign="center"
        width={520}
        headerStyle={{ background: 'var(--color-head)', borderBottomColor: 'var(--color-line)' }}
        footer={
          <>
            <Button size="sm" onClick={() => setImportOpen(false)}>
              取消
            </Button>
            <Button size="sm" variant="signal" loading={importing} disabled={!importFile} onClick={importRoles}>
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
                name="role-import-cover"
                className="accent-[var(--color-signal)]"
                checked={importCover}
                onChange={() => setImportCover(true)}
              />
              是
            </label>
            <label className="flex cursor-pointer items-center gap-1.5 text-[14px] text-ink-3">
              <input
                type="radio"
                name="role-import-cover"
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
