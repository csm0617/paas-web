import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Database, History, KeyRound, Plus, RefreshCw, RotateCcw, Trash2 } from 'lucide-react'
import { Button, CopyText, Drawer, EmptyState, Input, Modal, MultiSelect, PageHeader, Panel, StatusDot, TagList } from '@/components/ui'
import { formatDate } from '@/lib/format'
import { errorMessage } from '@/shared/api/http'
import { dataStoreApi, PRIVILEGES, type AccountSecret, type DatabaseRow, type InstanceChange } from './api'

/**
 * 数据库服务页。
 *
 * <p>实例创建后状态是 {@code PENDING}——真正拉起数据库由外部编排完成，
 * 平台不伪造 {@code RUNNING}。备份同理：这里只登记请求并展示状态。</p>
 *
 * @author lyra-cloud
 */
export default function DatabasesPage() {
  const queryClient = useQueryClient()
  const [keyword, setKeyword] = useState('')
  const [open, setOpen] = useState(false)
  const [backupsFor, setBackupsFor] = useState<DatabaseRow | null>(null)
  const [accountsFor, setAccountsFor] = useState<DatabaseRow | null>(null)
  const [historyFor, setHistoryFor] = useState<DatabaseRow | null>(null)
  const [secret, setSecret] = useState<AccountSecret | null>(null)
  const [accountForm, setAccountForm] = useState({ username: '', password: '', privileges: [] as string[] })
  const [grantsFor, setGrantsFor] = useState<{ username: string; privileges: string[] } | null>(null)
  const [message, setMessage] = useState('')
  const [form, setForm] = useState({ name: '', host: '', port: 5432, storageGb: 10, description: '' })

  const databases = useQuery({
    queryKey: ['databases', keyword],
    queryFn: () => dataStoreApi.list({ page: 1, size: 100, keyword: keyword || undefined }),
  })

  const backups = useQuery({
    queryKey: ['databases', 'backups', backupsFor?.id],
    queryFn: () => dataStoreApi.backups(backupsFor!.id),
    enabled: !!backupsFor,
  })

  const accounts = useQuery({
    queryKey: ['databases', 'accounts', accountsFor?.id],
    queryFn: () => dataStoreApi.accounts(accountsFor!.id),
    enabled: !!accountsFor,
  })

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['databases'] })

  const createAccount = useMutation({
    mutationFn: () =>
      dataStoreApi.createAccount(accountsFor!.id, {
        username: accountForm.username.trim(),
        password: accountForm.password.trim() || undefined,
        privileges: accountForm.privileges,
      }),
    onSuccess: (result) => {
      // 口令只返回这一次，先展示再清空表单
      setSecret(result)
      setAccountForm({ username: '', password: '', privileges: [] })
      queryClient.invalidateQueries({ queryKey: ['databases', 'accounts'] })
      refresh()
    },
    onError: (error) => setMessage(errorMessage(error)),
  })

  const resetPassword = useMutation({
    mutationFn: (username: string) => dataStoreApi.resetPassword(accountsFor!.id, username),
    onSuccess: (result) => setSecret(result),
    onError: (error) => setMessage(errorMessage(error)),
  })

  const removeAccount = useMutation({
    mutationFn: (username: string) => dataStoreApi.deleteAccount(accountsFor!.id, username),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['databases', 'accounts'] })
      refresh()
    },
    onError: (error) => setMessage(errorMessage(error)),
  })

  const revealPassword = useMutation({
    mutationFn: (username: string) => dataStoreApi.revealPassword(accountsFor!.id, username),
    onSuccess: (result) => setSecret(result),
    onError: (error) => setMessage(errorMessage(error)),
  })

  const updateGrants = useMutation({
    mutationFn: () => dataStoreApi.updateGrants(accountsFor!.id, grantsFor!.username, grantsFor!.privileges),
    onSuccess: () => {
      setGrantsFor(null)
      queryClient.invalidateQueries({ queryKey: ['databases', 'accounts'] })
    },
    onError: (error) => setMessage(errorMessage(error)),
  })

  const create = useMutation({
    mutationFn: () =>
      dataStoreApi.create({
        name: form.name.trim(),
        host: form.host.trim(),
        port: form.port,
        storageGb: form.storageGb,
        description: form.description || undefined,
      }),
    onSuccess: () => {
      setOpen(false)
      setForm({ name: '', host: '', port: 5432, storageGb: 10, description: '' })
      setMessage('')
      refresh()
    },
    onError: (error) => setMessage(errorMessage(error)),
  })

  const remove = useMutation({
    mutationFn: (id: string) => dataStoreApi.remove(id),
    onSuccess: refresh,
    onError: (error) => setMessage(errorMessage(error)),
  })

  const backup = useMutation({
    mutationFn: (id: string) => dataStoreApi.createBackup(id, 'FULL'),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['databases', 'backups'] }),
    onError: (error) => setMessage(errorMessage(error)),
  })

  return (
    <div className="p-5">
      <PageHeader
        title="数据库服务"
        description="平台管理的数据库实例与备份记录"
        actions={
          <div className="flex items-center gap-2">
            <Input
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="搜索名称或主机"
              className="h-[30px] w-[180px]"
            />
            <Button size="sm" onClick={() => databases.refetch()} loading={databases.isFetching}>
              <RefreshCw size={13} /> 刷新
            </Button>
            <Button size="sm" variant="primary" onClick={() => setOpen(true)}>
              <Plus size={13} /> 新建实例
            </Button>
          </div>
        }
      />

      {message && (
        <div className="mt-3 border border-[#7a3b3b] bg-[#2a1414] px-3 py-2 text-[12px] text-[#e08b8b]">
          {message}
        </div>
      )}

      <Panel className="mt-4" bodyClassName="p-0">
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-line text-left text-[11px] uppercase tracking-wider text-mute">
              <th className="px-4 py-2.5 font-medium">实例</th>
              <th className="px-4 py-2.5 font-medium">状态</th>
              <th className="px-4 py-2.5 font-medium">地址</th>
              <th className="px-4 py-2.5 text-right font-medium">存储</th>
              <th className="px-4 py-2.5 text-right font-medium">账号</th>
              <th className="px-4 py-2.5 font-medium">创建时间</th>
              <th className="px-4 py-2.5 text-right font-medium">操作</th>
            </tr>
          </thead>
          <tbody>
            {(databases.data?.items ?? []).map((db) => (
              <tr key={db.id} className="border-b border-line/60 last:border-0 hover:bg-paper-2">
                <td className="px-4 py-2.5">
                  <div className="mono text-ink">{db.name}</div>
                  <div className="text-[11px] text-mute">{db.engine}</div>
                </td>
                <td className="px-4 py-2.5">
                  <span className="inline-flex items-center gap-1.5">
                    <StatusDot tone={db.status === 'RUNNING' ? 'ok' : 'warn'} />
                    {db.status}
                  </span>
                </td>
                <td className="mono px-4 py-2.5 text-ink-3">
                  {db.host}:{db.port}
                </td>
                <td className="num px-4 py-2.5 text-right">{db.storageGb} GB</td>
                <td className="num px-4 py-2.5 text-right">{db.accountCount}</td>
                <td className="mono px-4 py-2.5 text-[12px] text-mute">{formatDate(db.createdAt)}</td>
                <td className="px-4 py-2.5 text-right">
                  <div className="flex justify-end gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setSecret(null)
                        setAccountsFor(db)
                      }}
                    >
                      账号 {db.accountCount > 0 ? `(${db.accountCount})` : ''}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setHistoryFor(db)}
                      title="变更历史"
                    >
                      <History size={12} /> 历史
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setBackupsFor(db)}>
                      备份
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        if (window.confirm(`确认删除实例 ${db.name}？`)) remove.mutate(db.id)
                      }}
                    >
                      <Trash2 size={13} />
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {(databases.data?.items ?? []).length === 0 && !databases.isLoading && (
          <EmptyState
            icon={<Database size={20} strokeWidth={1.2} />}
            title="暂无数据库实例"
            description="新建后由平台编排拉起"
          />
        )}
      </Panel>

      <Modal
        open={open}
        onOpenChange={setOpen}
        title="新建数据库实例"
        footer={
          <div className="flex justify-end gap-2">
            <Button size="sm" onClick={() => setOpen(false)}>
              取消
            </Button>
            <Button
              size="sm"
              variant="primary"
              loading={create.isPending}
              disabled={!form.name || !form.host}
              onClick={() => create.mutate()}
            >
              创建
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <Field label="实例名称">
            <Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="biz-pg" />
          </Field>
          <Field label="主机地址">
            <Input value={form.host} onChange={(event) => setForm({ ...form, host: event.target.value })} placeholder="172.16.209.25" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="端口">
              <Input type="number" value={form.port} onChange={(event) => setForm({ ...form, port: Number(event.target.value) })} />
            </Field>
            <Field label="存储 (GB)">
              <Input type="number" value={form.storageGb} onChange={(event) => setForm({ ...form, storageGb: Number(event.target.value) })} />
            </Field>
          </div>
          <Field label="描述">
            <Input value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
          </Field>
        </div>
      </Modal>

      <Drawer
        open={!!backupsFor}
        onOpenChange={(value) => !value && setBackupsFor(null)}
        title={backupsFor ? `${backupsFor.name} · 备份` : ''}
        width={640}
      >
        <div className="mb-3">
          <Button
            size="sm"
            variant="primary"
            loading={backup.isPending}
            disabled={!backupsFor}
            onClick={() => backupsFor && backup.mutate(backupsFor.id)}
          >
            发起全量备份
          </Button>
        </div>
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-line text-left text-[11px] uppercase tracking-wider text-mute">
              <th className="px-3 py-2 font-medium">类型</th>
              <th className="px-3 py-2 font-medium">状态</th>
              <th className="px-3 py-2 text-right font-medium">体积</th>
              <th className="px-3 py-2 font-medium">开始时间</th>
            </tr>
          </thead>
          <tbody>
            {(backups.data ?? []).map((item) => (
              <tr key={item.id} className="border-b border-line/60 last:border-0">
                <td className="px-3 py-2 text-ink">{item.type}</td>
                <td className="px-3 py-2 text-ink-3">{item.status}</td>
                <td className="num px-3 py-2 text-right">{(item.sizeBytes / 1024 / 1024).toFixed(1)} MB</td>
                <td className="mono px-3 py-2 text-[12px] text-mute">{formatDate(item.startedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {(backups.data ?? []).length === 0 && !backups.isLoading && (
          <div className="py-8 text-center text-[12px] text-mute">暂无备份记录</div>
        )}
      </Drawer>

      <Drawer
        open={!!historyFor}
        onOpenChange={(value) => !value && setHistoryFor(null)}
        title={historyFor ? `${historyFor.name} · 变更历史` : ''}
        kicker={`${historyFor?.host ?? ''}:${historyFor?.port ?? ''}`}
        description="来自审计表；账号的增删与口令操作也记在这里"
        width={860}
      >
        <HistoryList id={historyFor?.id ?? null} />
      </Drawer>

      <Drawer
        open={!!accountsFor}
        onOpenChange={(value) => {
          if (!value) {
            setAccountsFor(null)
            setSecret(null)
          }
        }}
        title={accountsFor ? `${accountsFor.name} · 账号与授权` : ''}
        kicker={`${accountsFor?.host ?? ''}:${accountsFor?.port ?? ''}`}
        description="口令加密存储，平台只在新建 / 重置 / 查看时返回明文"
        width={820}
      >
        {secret && (
          <div className="mb-3 border border-[#2f5e46] bg-[#0e2a1e] px-3 py-2.5">
            <div className="mb-1 text-[11px] text-[#7ec699]">
              {secret.username} 的口令（仅此时显示，关闭后需重新查看）
            </div>
            <div className="flex items-center gap-3">
              {/* CopyText 本身就是「显示值 + 点击复制」，再套一个 code 会把口令渲染两遍 */}
              <CopyText value={secret.password} label="点击复制口令" />
              <span className="text-[11px] text-mute">点击口令即可复制</span>
            </div>
          </div>
        )}

        <div className="mb-3 flex flex-wrap items-end gap-2 border border-line bg-paper-3 px-3 py-2.5">
          <label className="block">
            <span className="label mb-1 block">账号名</span>
            <Input
              value={accountForm.username}
              onChange={(event) => setAccountForm({ ...accountForm, username: event.target.value })}
              placeholder="biz_reader"
              className="h-[30px] w-[160px]"
            />
          </label>
          <label className="block">
            <span className="label mb-1 block">口令（留空自动生成）</span>
            <Input
              value={accountForm.password}
              onChange={(event) => setAccountForm({ ...accountForm, password: event.target.value })}
              placeholder="≥ 8 位，留空生成 20 位随机串"
              className="h-[30px] w-[220px]"
            />
          </label>
          <div className="w-[240px]">
            <span className="label mb-1 block">初始权限</span>
            <MultiSelect
              value={accountForm.privileges}
              options={PRIVILEGES.map((item) => ({ value: item, label: item }))}
              onChange={(value) => setAccountForm({ ...accountForm, privileges: value })}
              placeholder="选择权限"
              clearable
            />
          </div>
          <Button
            size="sm"
            variant="primary"
            loading={createAccount.isPending}
            disabled={!accountForm.username}
            onClick={() => {
              setMessage('')
              createAccount.mutate()
            }}
          >
            <Plus size={13} /> 新建账号
          </Button>
        </div>

        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-line text-left text-[11px] uppercase tracking-wider text-mute">
              <th className="px-3 py-2 font-medium">账号</th>
              <th className="px-3 py-2 font-medium">权限</th>
              <th className="px-3 py-2 font-medium">创建时间</th>
              <th className="px-3 py-2 text-right font-medium">操作</th>
            </tr>
          </thead>
          <tbody>
            {(accounts.data ?? []).map((account) => (
              <tr key={account.id} className="border-b border-line/60 last:border-0">
                <td className="px-3 py-2">
                  <div className="mono text-ink">{account.username}</div>
                  {account.description && (
                    <div className="text-[11px] text-mute">{account.description}</div>
                  )}
                </td>
                <td className="px-3 py-2">
                  {account.privileges.length > 0 ? (
                    <TagList names={account.privileges} />
                  ) : (
                    <span className="text-[12px] text-mute">未授权</span>
                  )}
                </td>
                <td className="mono px-3 py-2 text-[12px] text-mute">{formatDate(account.createdAt)}</td>
                <td className="px-3 py-2 text-right">
                  <div className="inline-flex items-center gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      loading={revealPassword.isPending}
                      onClick={() => {
                        setMessage('')
                        revealPassword.mutate(account.username)
                      }}
                    >
                      <KeyRound size={12} /> 口令
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setGrantsFor({ username: account.username, privileges: account.privileges })}
                    >
                      授权
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      title="重置为新的随机口令"
                      onClick={() => {
                        if (window.confirm(`重置 ${account.username} 的口令？旧口令立即失效。`)) {
                          setMessage('')
                          resetPassword.mutate(account.username)
                        }
                      }}
                    >
                      <RotateCcw size={12} />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        if (window.confirm(`删除账号 ${account.username}？其权限会一并收回。`)) {
                          removeAccount.mutate(account.username)
                        }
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
        {(accounts.data ?? []).length === 0 && !accounts.isLoading && (
          <div className="py-8 text-center text-[12px] text-mute">
            暂无账号，先在上方新建一个
          </div>
        )}
      </Drawer>

      <Modal
        open={!!grantsFor}
        onOpenChange={(value) => !value && setGrantsFor(null)}
        title={grantsFor ? `${grantsFor.username} · 授权` : ''}
        footer={
          <div className="flex justify-end gap-2">
            <Button size="sm" onClick={() => setGrantsFor(null)}>
              取消
            </Button>
            <Button size="sm" variant="primary" loading={updateGrants.isPending} onClick={() => updateGrants.mutate()}>
              保存
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <Field label="权限">
            <MultiSelect
              value={grantsFor?.privileges ?? []}
              options={PRIVILEGES.map((item) => ({ value: item, label: item }))}
              onChange={(value) => setGrantsFor((current) => (current ? { ...current, privileges: value } : current))}
              placeholder="选择权限"
              clearable
            />
          </Field>
          <p className="text-[11px] leading-relaxed text-mute">
            平台只记录期望的权限集合，实际 GRANT 由外部编排下发；清空表示收回全部权限。
          </p>
        </div>
      </Modal>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="label mb-1.5 block">{label}</span>
      {children}
    </label>
  )
}

/* ---------------------------- 变更历史 ---------------------------- */

const ACTION_TEXT: Record<string, string> = {
  CREATE: '创建实例',
  UPDATE: '更新实例',
  DELETE: '删除实例',
  BACKUP: '发起备份',
  CREATE_ACCOUNT: '新建账号',
  RESET_PASSWORD: '重置口令',
  REVEAL_SECRET: '查看口令',
  DELETE_ACCOUNT: '删除账号',
  UPDATE_GRANTS: '修改权限',
}

function HistoryList({ id }: { id: string | null }) {
  const changes = useQuery({
    queryKey: ['databases', 'changes', id],
    queryFn: () => dataStoreApi.changes(id!),
    enabled: !!id,
  })

  if (changes.isLoading) {
    return <div className="text-[12px] text-mute">正在读取…</div>
  }
  if (changes.isError) {
    return <div className="text-[12px] text-[#e08b8b]">{errorMessage(changes.error)}</div>
  }
  if ((changes.data ?? []).length === 0) {
    return (
      <div className="py-8 text-center text-[12px] text-mute">
        还没有通过平台做过的变更
      </div>
    )
  }

  return (
    <table className="w-full border-collapse text-[12.5px]">
      <thead>
        <tr className="border-b border-line text-left text-[11px] uppercase tracking-wider text-mute">
          <th className="px-2 py-2 font-medium">时间</th>
          <th className="px-2 py-2 font-medium">动作</th>
          <th className="px-2 py-2 font-medium">说明</th>
          <th className="px-2 py-2 font-medium">操作人</th>
        </tr>
      </thead>
      <tbody>
        {(changes.data ?? []).map((item) => (
          <tr key={item.id} className="border-b border-line/60 last:border-0">
            <td className="mono whitespace-nowrap px-2 py-2 text-mute">{formatDate(item.createdAt)}</td>
            <td className="px-2 py-2 text-ink">{ACTION_TEXT[item.action] ?? item.action}</td>
            <td className="px-2 py-2 text-ink-3">{describeChange(item)}</td>
            <td className="whitespace-nowrap px-2 py-2 text-ink-3">
              {item.actorName || '—'}
              {item.roleName && <span className="ml-1 text-[11px] text-mute">{item.roleName}</span>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/**
 * 把审计明细翻译成一句人话。
 *
 * <p>每种动作的字段完全不同；未知动作退回「键=值」，保证后端加新动作后
 * 旧前端不会白屏。</p>
 */
function describeChange(change: InstanceChange) {
  const d = change.detail ?? {}
  const text = (value: unknown) => (value === null || value === undefined ? '—' : String(value))
  switch (change.action) {
    case 'CREATE':
      return `${text(d.name)} · ${text(d.host)}:${text(d.port)} · ${text(d.storageGb)} GB`
    case 'UPDATE': {
      // 明细是扁平化的 xxxFrom / xxxTo，逐项列出真正变化的字段
      const fields = Object.keys(d)
        .filter((key) => key.endsWith('From'))
        .map((key) => key.slice(0, -4))
      if (fields.length === 0) return '无字段变化'
      return fields.map((f) => `${f} ${text(d[f + 'From'])} → ${text(d[f + 'To'])}`).join('；')
    }
    case 'DELETE':
      return `${text(d.name)}（含 ${text(d.accountCount)} 个账号）`
    case 'BACKUP':
      return text(d.type)
    case 'CREATE_ACCOUNT':
      return `${text(d.username)} · 权限 ${(d.privileges as string[] | undefined)?.join(', ') || '无'}`
    case 'RESET_PASSWORD':
      return `${text(d.username)} · ${d.passwordGenerated ? '平台生成' : '手动指定'}`
    case 'REVEAL_SECRET':
      return `${text(d.username)} 的明文口令`
    case 'DELETE_ACCOUNT': {
      const revoked = (d.revokedPrivileges as string[] | undefined) ?? []
      return `${text(d.username)}${revoked.length > 0 ? ` · 收回 ${revoked.join(', ')}` : ''}`
    }
    case 'UPDATE_GRANTS': {
      const from = (d.from as string[] | undefined) ?? []
      const to = (d.to as string[] | undefined) ?? []
      return `${text(d.username)} · ${from.join(',') || '无'} → ${to.join(',') || '无'}`
    }
    default:
      return Object.entries(d)
        .map(([key, value]) => `${key}=${text(value)}`)
        .join(' ')
  }
}
