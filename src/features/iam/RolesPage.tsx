import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Plus, RefreshCw, Trash2 } from 'lucide-react'
import { Button, EmptyState, Input, Modal, PageHeader, Panel } from '@/components/ui'
import { formatDate } from '@/lib/format'
import { errorMessage } from '@/shared/api/http'
import { iamApi } from './api'

/**
 * 角色与子角色页。
 *
 * <p>两类对象放同一个页面用标签切换，因为它们经常被一起理解：
 * 角色决定「能进哪个门户」，子角色决定「进门后能做什么」。
 * 分成两个菜单会让用户来回跳转。</p>
 *
 * @author lyra-cloud
 */
export default function RolesPage() {
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<'roles' | 'subRoles'>('roles')
  const [message, setMessage] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [form, setForm] = useState({ roleKey: '', name: '', type: 'SEAT', description: '' })

  const roles = useQuery({
    queryKey: ['iam', 'roles'],
    queryFn: () => iamApi.roles({ page: 1, size: 100 }),
  })
  const subRoles = useQuery({
    queryKey: ['iam', 'sub-roles'],
    queryFn: () => iamApi.subRoles({ page: 1, size: 100 }),
  })

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['iam', 'roles'] })
    queryClient.invalidateQueries({ queryKey: ['iam', 'sub-roles'] })
  }

  const createMutation = useMutation({
    mutationFn: () =>
      tab === 'roles'
        ? iamApi.createRole({
            roleKey: form.roleKey.trim(),
            name: form.name.trim(),
            type: form.type,
            description: form.description || undefined,
          })
        : iamApi.createSubRole({
            roleKey: form.roleKey.trim(),
            name: form.name.trim(),
            description: form.description || undefined,
          }),
    onSuccess: () => {
      setCreateOpen(false)
      setForm({ roleKey: '', name: '', type: 'SEAT', description: '' })
      setMessage('')
      refresh()
    },
    onError: (error) => setMessage(errorMessage(error)),
  })

  const deleteRole = useMutation({
    mutationFn: (id: string) => iamApi.removeRole(id),
    onSuccess: refresh,
    onError: (error) => setMessage(errorMessage(error)),
  })
  const deleteSubRole = useMutation({
    mutationFn: (id: string) => iamApi.removeSubRole(id),
    onSuccess: refresh,
    onError: (error) => setMessage(errorMessage(error)),
  })

  return (
    <div className="p-5">
      <PageHeader
        title="角色与权限"
        description="门户角色决定落地页，子角色决定可执行的操作"
        actions={
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={refresh}>
              <RefreshCw size={13} /> 刷新
            </Button>
            <Button size="sm" variant="primary" onClick={() => setCreateOpen(true)}>
              <Plus size={13} /> 新建{tab === 'roles' ? '角色' : '子角色'}
            </Button>
          </div>
        }
      />

      <div className="mt-4 flex gap-1 border-b border-line">
        {[
          { key: 'roles' as const, label: '角色' },
          { key: 'subRoles' as const, label: '子角色' },
        ].map((item) => (
          <button
            key={item.key}
            onClick={() => setTab(item.key)}
            className={`px-4 py-2 text-[13px] ${
              tab === item.key
                ? 'border-b-2 border-signal text-ink'
                : 'text-mute hover:text-ink'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {message && (
        <div className="mt-3 border border-[#7a3b3b] bg-[#2a1414] px-3 py-2 text-[12px] text-[#e08b8b]">
          {message}
        </div>
      )}

      <Panel className="mt-3" bodyClassName="p-0">
        {tab === 'roles' ? (
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-line text-left text-[11px] uppercase tracking-wider text-mute">
                <th className="px-4 py-2.5 font-medium">角色</th>
                <th className="px-4 py-2.5 font-medium">标识</th>
                <th className="px-4 py-2.5 font-medium">类型</th>
                <th className="px-4 py-2.5 text-right font-medium">成员</th>
                <th className="px-4 py-2.5 text-right font-medium">应用</th>
                <th className="px-4 py-2.5 font-medium">创建时间</th>
                <th className="px-4 py-2.5 text-right font-medium">操作</th>
              </tr>
            </thead>
            <tbody>
              {(roles.data?.items ?? []).map((role) => (
                <tr key={role.id} className="border-b border-line/60 last:border-0 hover:bg-paper-2">
                  <td className="px-4 py-2.5">
                    <div className="text-ink">{role.name}</div>
                    <div className="text-[11px] text-mute">{role.description || '—'}</div>
                  </td>
                  <td className="mono px-4 py-2.5 text-ink-3">{role.roleKey}</td>
                  <td className="px-4 py-2.5 text-ink-3">
                    {role.type === 'PORTAL' ? '门户角色' : '席位'}
                    {role.builtin && <span className="ml-1.5 text-[11px] text-signal">内置</span>}
                  </td>
                  <td className="num px-4 py-2.5 text-right">{role.memberCount}</td>
                  <td className="num px-4 py-2.5 text-right">{role.appCount}</td>
                  <td className="mono px-4 py-2.5 text-[12px] text-mute">{formatDate(role.createdAt)}</td>
                  <td className="px-4 py-2.5 text-right">
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={role.builtin}
                      title={role.builtin ? '内置角色不可删除' : undefined}
                      onClick={() => {
                        if (window.confirm(`确认删除角色 ${role.name}？`)) {
                          deleteRole.mutate(role.id)
                        }
                      }}
                    >
                      <Trash2 size={13} />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-line text-left text-[11px] uppercase tracking-wider text-mute">
                <th className="px-4 py-2.5 font-medium">子角色</th>
                <th className="px-4 py-2.5 font-medium">标识</th>
                <th className="px-4 py-2.5 font-medium">权限</th>
                <th className="px-4 py-2.5 font-medium">创建时间</th>
                <th className="px-4 py-2.5 text-right font-medium">操作</th>
              </tr>
            </thead>
            <tbody>
              {(subRoles.data?.items ?? []).map((subRole) => (
                <tr key={subRole.id} className="border-b border-line/60 last:border-0 hover:bg-paper-2">
                  <td className="px-4 py-2.5">
                    <div className="text-ink">{subRole.name}</div>
                    <div className="text-[11px] text-mute">{subRole.description || '—'}</div>
                  </td>
                  <td className="mono px-4 py-2.5 text-ink-3">{subRole.roleKey}</td>
                  <td className="px-4 py-2.5">
                    {subRole.builtin ? (
                      <span className="text-[12px] text-signal">全部权限</span>
                    ) : subRole.permissions.length === 0 ? (
                      <span className="text-[12px] text-mute">未配置</span>
                    ) : (
                      <span className="mono text-[12px] text-ink-3">
                        {subRole.permissions.slice(0, 3).join(', ')}
                        {subRole.permissions.length > 3 && ` +${subRole.permissions.length - 3}`}
                      </span>
                    )}
                  </td>
                  <td className="mono px-4 py-2.5 text-[12px] text-mute">
                    {formatDate(subRole.createdAt)}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={subRole.builtin}
                      onClick={() => {
                        if (window.confirm(`确认删除子角色 ${subRole.name}？`)) {
                          deleteSubRole.mutate(subRole.id)
                        }
                      }}
                    >
                      <Trash2 size={13} />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {((tab === 'roles' ? roles.data?.items : subRoles.data?.items) ?? []).length === 0 && (
          <EmptyState title="暂无数据" description="新建后即可分配给用户" />
        )}
      </Panel>

      <Modal
        open={createOpen}
        onOpenChange={setCreateOpen}
        title={tab === 'roles' ? '新建角色' : '新建子角色'}
        footer={
          <div className="flex justify-end gap-2">
            <Button size="sm" onClick={() => setCreateOpen(false)}>
              取消
            </Button>
            <Button
              size="sm"
              variant="primary"
              loading={createMutation.isPending}
              disabled={!form.roleKey || !form.name}
              onClick={() => createMutation.mutate()}
            >
              创建
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <label className="block">
            <span className="label mb-1.5 block">标识</span>
            <Input
              value={form.roleKey}
              onChange={(event) => setForm({ ...form, roleKey: event.target.value })}
              placeholder="小写字母开头，如 seat_ops"
            />
          </label>
          <label className="block">
            <span className="label mb-1.5 block">名称</span>
            <Input
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
          </label>
          {tab === 'roles' && (
            <label className="block">
              <span className="label mb-1.5 block">类型</span>
              <select
                value={form.type}
                onChange={(event) => setForm({ ...form, type: event.target.value })}
                className="h-[32px] w-full border border-line bg-paper-2 px-2 text-[13px] text-ink outline-none"
              >
                <option value="SEAT">席位</option>
                <option value="PORTAL">门户角色</option>
              </select>
            </label>
          )}
          <label className="block">
            <span className="label mb-1.5 block">描述</span>
            <Input
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
            />
          </label>
        </div>
      </Modal>
    </div>
  )
}
