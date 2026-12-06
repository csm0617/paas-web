import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, FileDown, Plus, Upload } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { api, API_BASE, errorMessage } from '@/lib/api'
import { toast } from '@/stores/toast'
import { useAuthStore } from '@/stores/auth'
import type { RoleItem, UserListItem } from '@/types'
import { DataTable, type Column } from '@/components/DataTable'
import { Button, FormRow, Modal, MultiSelect, PageToolbar, Panel, TagList, useConfirm } from '@/components/ui'

interface SubRole {
  id: string
  key: string
  name: string
  nameUs?: string | null
  nameFr?: string | null
  desc?: string | null
  userList?: Array<{ userId?: string; id?: string; userName?: string; username?: string; nickname?: string }> | null
  createdAt?: number
  updatedAt?: number
}

interface SubRolePage {
  list: SubRole[]
  total: number
}

const emptyForm = {
  key: '',
  name: '',
  nameUs: '',
  nameFr: '',
  desc: '',
  userIds: [] as string[],
}

function memberName(user: { userName?: string | null; username?: string | null; nickname?: string | null }) {
  return user.nickname || user.userName || user.username || '—'
}

function formatDateTime(value?: number | null) {
  if (value === undefined || value === null) return '--'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '--'
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

export default function SubRolesPage() {
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const [keyword, setKeyword] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [page, setPage] = useState(1)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<SubRole | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [addUserOpen, setAddUserOpen] = useState(false)
  const [addUserTarget, setAddUserTarget] = useState<SubRole | null>(null)
  const [addUserIds, setAddUserIds] = useState<string[]>([])
  const [importOpen, setImportOpen] = useState(false)
  const [importFile, setImportFile] = useState<File | null>(null)
  const [importCover, setImportCover] = useState(false)
  const [importing, setImporting] = useState(false)
  const importRef = useRef<HTMLInputElement | null>(null)

  const query = useQuery({
    queryKey: ['sub-roles', page],
    queryFn: () =>
      api.get<SubRolePage>('/v1/sub_role/switchRole', {
        page,
        size: 100,
      }),
    refetchInterval: 60_000,
  })
  const seatsQuery = useQuery({
    queryKey: ['sub-role-seats'],
    queryFn: () =>
      api.get<{ list: RoleItem[]; total: number }>('/v1/role/switchRole', { type: 1, page: 1, size: 200 }),
  })
  const usersQuery = useQuery({
    queryKey: ['sub-role-users'],
    queryFn: () => api.get<{ list: UserListItem[]; total: number }>('/v1/user/info', { page: 1, size: 200 }),
    enabled: formOpen || addUserOpen,
  })

  const roles = query.data?.list ?? []
  const seats = seatsQuery.data?.list ?? []
  const users = usersQuery.data?.list ?? []

  const filtered = useMemo(() => {
    const text = keyword.trim().toLowerCase()
    if (!text) return roles
    return roles.filter((role) =>
      [role.name, role.key, role.nameUs, role.nameFr].some((value) => (value || '').toLowerCase().includes(text)),
    )
  }, [roles, keyword])

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        key: form.key.trim(),
        name: form.name.trim(),
        nameUs: form.nameUs.trim(),
        nameFr: form.nameFr.trim(),
        desc: form.desc.trim(),
        userList: form.userIds,
      }
      if (editing) return api.put('/v1/sub_role/update', { id: editing.id, ...payload })
      return api.post('/v1/sub_role', payload)
    },
    onSuccess: () => {
      toast.success(editing ? '子角色已更新' : '子角色已创建')
      setFormOpen(false)
      setEditing(null)
      setForm(emptyForm)
      queryClient.invalidateQueries({ queryKey: ['sub-roles'] })
    },
    onError: (error) => toast.error('保存失败', errorMessage(error)),
  })

  const deleteMutation = useMutation({
    mutationFn: (ids: string[]) => api.del('/v1/sub_role/delete', { subRoleIdList: ids }),
    onSuccess: () => {
      toast.success('子角色已删除')
      setSelected([])
      queryClient.invalidateQueries({ queryKey: ['sub-roles'] })
    },
    onError: (error) => toast.error('删除失败', errorMessage(error)),
  })

  const addUserMutation = useMutation({
    mutationFn: () => api.post(`/v1/sub_role/roleAddUser/${addUserTarget?.id}`, { userIdList: addUserIds }),
    onSuccess: () => {
      toast.success('用户已关联')
      setAddUserOpen(false)
      setAddUserTarget(null)
      setAddUserIds([])
      queryClient.invalidateQueries({ queryKey: ['sub-roles'] })
    },
    onError: (error) => toast.error('关联失败', errorMessage(error)),
  })

  function openCreate() {
    setEditing(null)
    setForm(emptyForm)
    setFormOpen(true)
  }

  function openEdit(role: SubRole) {
    setEditing(role)
    setForm({
      key: role.key,
      name: role.name,
      nameUs: role.nameUs || '',
      nameFr: role.nameFr || '',
      desc: role.desc || '',
      userIds: (role.userList ?? []).map((user) => user.userId || user.id || '').filter(Boolean),
    })
    setFormOpen(true)
  }

  async function remove(ids: string[]) {
    const targets = ids.filter((id) => {
      const role = roles.find((item) => item.id === id)
      return role && role.key !== 'global-role'
    })
    if (targets.length === 0) {
      toast.warn('内置子角色不可删除')
      return
    }
    const names = roles.filter((role) => targets.includes(role.id)).map((role) => role.name)
    const ok = await confirm({
      title: '删除角色',
      description:
        targets.length > 1
          ? `确认删除所选子角色？所选角色为：${names.join('、')}`
          : '确认该子角色删除?',
      danger: true,
      confirmText: '确定',
    })
    if (ok) deleteMutation.mutate(targets)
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

  function exportSubRoles() {
    if (roles.length === 0) {
      toast.error('暂无子角色可导出')
      return
    }
    downloadFile('/v1/sub_role/export', 'subroles.xls', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(roles.map((role) => role.id)),
    })
  }

  function downloadTemplate() {
    downloadFile('/v1/sub_role/import/template', 'subrole-import-template.xls')
  }

  async function importSubRoles() {
    if (!importFile) return
    const formData = new FormData()
    formData.append('file', importFile)
    const token = useAuthStore.getState().token
    setImporting(true)
    try {
      const response = await fetch(`${API_BASE}/v1/sub_role/import?isCover=${importCover}`, {
        method: 'POST',
        credentials: 'include',
        headers: token ? { token } : undefined,
        body: formData,
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok || (payload && typeof payload === 'object' && 'code' in payload && Number(payload.code) !== 0)) {
        throw new Error((payload && 'msg' in payload ? String(payload.msg) : '') || `导入失败 (${response.status})`)
      }
      toast.success('子角色导入成功')
      setImportOpen(false)
      setImportFile(null)
      setImportCover(false)
      queryClient.invalidateQueries({ queryKey: ['sub-roles'] })
    } catch (error) {
      toast.error('导入失败', errorMessage(error))
    } finally {
      setImporting(false)
    }
  }

  const seatNamesOf = (role: SubRole) =>
    seats
      .filter((seat) => (seat.subRoleList ?? []).some((item) => item.id === role.id || item.name === role.name))
      .map((seat) => seat.name)
      .filter(Boolean)

  const columns: Array<Column<SubRole>> = [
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
      header: '子角色名',
      width: 120,
      align: 'center',
      fixed: 'left',
      cell: (row) => <span className="text-[14px] text-ink">{row.name}</span>,
    },
    {
      key: 'key',
      header: '唯一标识',
      width: 120,
      align: 'center',
      cell: (row) => <span className="text-[14px] text-ink">{row.key}</span>,
    },
    {
      key: 'users',
      header: '关联用户',
      width: 200,
      align: 'center',
      cell: (row) => {
        const names = (row.userList ?? []).map((user) => memberName(user)).filter(Boolean)
        // 与厂商一致：已关联用户后「添加用户」按钮仍在，可继续追加
        return (
          <div className="flex flex-col items-center gap-1">
            {names.length > 0 && (
              <TagList
                names={names}
                tagClassName="inline-flex h-5 items-center rounded-[2px] border border-line-strong bg-active px-1.5 text-[12px] text-info"
                restClassName="inline-flex h-5 items-center rounded-[2px] border border-line-strong bg-active px-1.5 text-[12px] text-info"
              />
            )}
            <button
              type="button"
              className="inline-flex h-5 items-center gap-1 rounded-[2px] border border-line-strong px-1.5 text-[12px] text-info transition-colors hover:border-signal hover:text-ink"
              onClick={() => {
                setAddUserTarget(row)
                setAddUserIds([])
                setAddUserOpen(true)
              }}
            >
              <Plus size={10} /> 添加用户
            </button>
          </div>
        )
      },
    },
    {
      key: 'seats',
      header: '关联席位',
      width: 200,
      align: 'center',
      cell: (row) => <span className="text-[14px] text-ink">{seatNamesOf(row).join(', ')}</span>,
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
      width: 180,
      align: 'center',
      cell: (row) => (
        <span className="whitespace-nowrap text-[14px] text-ink">{formatDateTime(row.updatedAt ?? row.createdAt)}</span>
      ),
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
            编辑
          </button>
          {row.key === 'global-role' ? (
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
      <PageToolbar search={{ value: keyword, onChange: setKeyword, placeholder: '请输入子角色名搜索', width: 349 }}>
        <Button size="sm" variant="signal" onClick={openCreate}>
          <Plus size={11} /> 新增子角色
        </Button>
        <Button size="sm" variant="signal" onClick={() => setImportOpen(true)}>
          <Upload size={11} /> 导入子角色
        </Button>
        <Button
          size="sm"
          variant={selected.length > 0 ? 'signal' : 'default'}
          onClick={exportSubRoles}
          disabled={selected.length === 0}
        >
          <Download size={11} /> 导出子角色
        </Button>
        <Button size="sm" disabled={selected.length === 0} onClick={() => remove(selected)}>
          删除角色
        </Button>
        <Button size="sm" onClick={downloadTemplate}>
          <FileDown size={11} /> 下载模板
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
          selectionWidth={59}
          selectable
          selectedKeys={selected}
          onSelectionChange={setSelected}
          emptyTitle="暂无数据"
        />
      </Panel>

      <Modal
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open)
          if (!open) setEditing(null)
        }}
        title={editing ? '编辑子角色' : '新增子角色'}
        titleAlign="center"
        width={450}
        headerStyle={{ background: 'var(--color-head)', borderBottomColor: 'var(--color-line)' }}
        bodyStyle={{ padding: 20 }}
      >
        <div className="space-y-2.5">
          <FormRow label="唯一标识" required>
            <input
              className="field h-8 font-mono"
              value={form.key}
              disabled={!!editing}
              onChange={(event) => setForm({ ...form, key: event.target.value })}
            />
          </FormRow>
          <FormRow label="子角色名" required>
            <input
              className="field h-8"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
          </FormRow>
          <FormRow label="关联用户">
            <MultiSelect
              value={form.userIds}
              options={users.map((user) => ({ value: user.id, label: memberName(user) }))}
              placeholder="请选择关联用户"
              onChange={(value) => setForm({ ...form, userIds: value })}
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
          <Button size="sm" onClick={() => setFormOpen(false)}>
            取消
          </Button>
          <Button
            size="sm"
            variant="primary"
            loading={saveMutation.isPending}
            disabled={!form.key.trim() || !form.name.trim()}
            onClick={() => saveMutation.mutate()}
          >
            确定
          </Button>
        </div>
      </Modal>

      <Modal
        open={addUserOpen}
        onOpenChange={(open) => {
          setAddUserOpen(open)
          if (!open) {
            setAddUserTarget(null)
            setAddUserIds([])
          }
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
            options={users
              .filter((user) => !(addUserTarget?.userList ?? []).some((item) => (item.userId || item.id) === user.id))
              .map((user) => ({ value: user.id, label: memberName(user) }))}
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
            loading={addUserMutation.isPending}
            onClick={() => addUserMutation.mutate()}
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
        title="导入子角色"
        titleAlign="center"
        width={520}
        headerStyle={{ background: 'var(--color-head)', borderBottomColor: 'var(--color-line)' }}
        footer={
          <>
            <Button size="sm" onClick={() => setImportOpen(false)}>
              取消
            </Button>
            <Button size="sm" variant="signal" loading={importing} disabled={!importFile} onClick={importSubRoles}>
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
                name="subrole-import-cover"
                className="accent-[var(--color-signal)]"
                checked={importCover}
                onChange={() => setImportCover(true)}
              />
              是
            </label>
            <label className="flex cursor-pointer items-center gap-1.5 text-[14px] text-ink-3">
              <input
                type="radio"
                name="subrole-import-cover"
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
