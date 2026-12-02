import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Plus, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react'
import { Button, EmptyState, Input, Modal, PageHeader, Panel, StatusDot } from '@/components/ui'
import { formatDate } from '@/lib/format'
import { errorMessage } from '@/shared/api/http'
import { iamApi } from './api'

/**
 * 用户管理页。
 *
 * <p>只做「账号 + 角色标签 + 启停 + 删除」。角色绑定在详情弹窗里完成，
 * 因为绑定关系需要先加载角色列表，属于更重的交互。</p>
 *
 * <p>安全约束由后端保证：最后一个运维管理员不能被删除、停用会递增令牌版本
 * 使用户立即掉线。前端只负责把错误展示出来。</p>
 *
 * @author lyra-cloud
 */
export default function UsersPage() {
  const queryClient = useQueryClient()
  const [keyword, setKeyword] = useState('')
  const [page, setPage] = useState(1)
  const [createOpen, setCreateOpen] = useState(false)
  const [message, setMessage] = useState('')
  const [form, setForm] = useState({ username: '', password: '', nickname: '' })

  const users = useQuery({
    queryKey: ['iam', 'users', page, keyword],
    queryFn: () => iamApi.users({ page, size: 20, keyword: keyword || undefined }),
  })

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['iam', 'users'] })

  const createMutation = useMutation({
    mutationFn: () => iamApi.createUser({ ...form, status: 1 }),
    onSuccess: () => {
      setCreateOpen(false)
      setForm({ username: '', password: '', nickname: '' })
      setMessage('')
      refresh()
    },
    onError: (error) => setMessage(errorMessage(error)),
  })

  const statusMutation = useMutation({
    mutationFn: (input: { id: string; status: number }) => iamApi.updateStatus(input.id, input.status),
    onSuccess: refresh,
    onError: (error) => setMessage(errorMessage(error)),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => iamApi.removeUser(id),
    onSuccess: refresh,
    onError: (error) => setMessage(errorMessage(error)),
  })

  const total = users.data?.total ?? 0
  const pageSize = users.data?.size ?? 20
  const maxPage = Math.max(1, Math.ceil(total / pageSize))

  return (
    <div className="p-5">
      <PageHeader
        title="用户管理"
        description="账号、所属角色与启停状态"
        actions={
          <div className="flex items-center gap-2">
            <Input
              value={keyword}
              onChange={(event) => {
                setKeyword(event.target.value)
                setPage(1)
              }}
              placeholder="搜索用户名或昵称"
              className="h-[30px] w-[190px]"
            />
            <Button size="sm" onClick={() => users.refetch()} loading={users.isFetching}>
              <RefreshCw size={13} /> 刷新
            </Button>
            <Button size="sm" variant="primary" onClick={() => setCreateOpen(true)}>
              <Plus size={13} /> 新建用户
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
              <th className="px-4 py-2.5 font-medium">账号</th>
              <th className="px-4 py-2.5 font-medium">角色</th>
              <th className="px-4 py-2.5 font-medium">状态</th>
              <th className="px-4 py-2.5 font-medium">最近登录</th>
              <th className="px-4 py-2.5 font-medium">创建时间</th>
              <th className="px-4 py-2.5 text-right font-medium">操作</th>
            </tr>
          </thead>
          <tbody>
            {(users.data?.items ?? []).map((user) => (
              <tr key={user.id} className="border-b border-line/60 last:border-0 hover:bg-paper-2">
                <td className="px-4 py-2.5">
                  <div className="mono text-ink">{user.username}</div>
                  <div className="text-[11px] text-mute">{user.nickname || '—'}</div>
                </td>
                <td className="px-4 py-2.5">
                  <div className="flex flex-wrap gap-1">
                    {user.roleNames.length === 0 && <span className="text-mute">未分配</span>}
                    {user.roleNames.map((name) => (
                      <span
                        key={name}
                        className="border border-line bg-paper-2 px-1.5 py-0.5 text-[11px] text-ink-3"
                      >
                        {name}
                      </span>
                    ))}
                    {user.admin && (
                      <span className="border border-signal/50 px-1.5 py-0.5 text-[11px] text-signal">
                        管理员
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-4 py-2.5">
                  <span className="inline-flex items-center gap-1.5">
                    <StatusDot tone={user.status === 1 ? 'ok' : 'idle'} />
                    {user.status === 1 ? '启用' : '停用'}
                  </span>
                </td>
                <td className="mono px-4 py-2.5 text-[12px] text-mute">
                  {formatDate(user.lastLoginAt)}
                </td>
                <td className="mono px-4 py-2.5 text-[12px] text-mute">
                  {formatDate(user.createdAt)}
                </td>
                <td className="px-4 py-2.5 text-right">
                  <div className="flex justify-end gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        statusMutation.mutate({ id: user.id, status: user.status === 1 ? 0 : 1 })
                      }
                    >
                      {user.status === 1 ? '停用' : '启用'}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={user.admin}
                      title={user.admin ? '管理员账号不可删除' : undefined}
                      onClick={() => {
                        if (window.confirm(`确认删除用户 ${user.username}？`)) {
                          deleteMutation.mutate(user.id)
                        }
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
        {(users.data?.items ?? []).length === 0 && !users.isLoading && (
          <EmptyState
            icon={<ShieldCheck size={20} strokeWidth={1.2} />}
            title="暂无用户"
            description="新建账号后即可分配角色"
          />
        )}
      </Panel>

      <div className="mt-3 flex items-center justify-between text-[12px] text-mute">
        <span>共 {total} 个账号</span>
        <div className="flex items-center gap-2">
          <Button size="sm" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>
            上一页
          </Button>
          <span className="mono">
            {page} / {maxPage}
          </span>
          <Button size="sm" disabled={page >= maxPage} onClick={() => setPage((value) => value + 1)}>
            下一页
          </Button>
        </div>
      </div>

      <Modal
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="新建用户"
        description="初始密码由管理员设置，用户首次登录后建议自行修改"
        footer={
          <div className="flex justify-end gap-2">
            <Button size="sm" onClick={() => setCreateOpen(false)}>
              取消
            </Button>
            <Button
              size="sm"
              variant="primary"
              loading={createMutation.isPending}
              disabled={!form.username || form.password.length < 6}
              onClick={() => createMutation.mutate()}
            >
              创建
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <label className="block">
            <span className="label mb-1.5 block">用户名</span>
            <Input
              value={form.username}
              onChange={(event) => setForm({ ...form, username: event.target.value })}
              placeholder="字母、数字与下划线"
            />
          </label>
          <label className="block">
            <span className="label mb-1.5 block">初始密码</span>
            <Input
              type="password"
              value={form.password}
              onChange={(event) => setForm({ ...form, password: event.target.value })}
              placeholder="至少 6 位"
            />
          </label>
          <label className="block">
            <span className="label mb-1.5 block">昵称</span>
            <Input
              value={form.nickname}
              onChange={(event) => setForm({ ...form, nickname: event.target.value })}
            />
          </label>
        </div>
      </Modal>
    </div>
  )
}
