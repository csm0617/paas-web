import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Package, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { Button, EmptyState, Input, Modal, PageHeader, Panel, StatusDot } from '@/components/ui'
import { errorMessage } from '@/shared/api/http'
import { appApi, type AppRow } from './api'

/**
 * 应用目录页。
 *
 * <p>管理「进入平台后能看到哪些应用」。下架不会删除配置，只是从门户隐藏，
 * 因此状态切换是独立的写操作，不与删除混在一起。</p>
 *
 * @author lyra-cloud
 */
export default function AppsPage() {
  const queryClient = useQueryClient()
  const [keyword, setKeyword] = useState('')
  const [message, setMessage] = useState('')
  const [editing, setEditing] = useState<AppRow | null>(null)
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({
    appKey: '',
    name: '',
    type: 'BS',
    routerKey: '',
    description: '',
    services: '',
  })

  const apps = useQuery({
    queryKey: ['apps', keyword],
    queryFn: () => appApi.list({ page: 1, size: 100, keyword: keyword || undefined }),
  })

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['apps'] })

  function openCreate() {
    setEditing(null)
    setForm({ appKey: '', name: '', type: 'BS', routerKey: '', description: '', services: '' })
    setMessage('')
    setOpen(true)
  }

  function openEdit(app: AppRow) {
    setEditing(app)
    setForm({
      appKey: app.appKey,
      name: app.name,
      type: app.type,
      routerKey: app.routerKey || '',
      description: app.description || '',
      services: app.services.join(','),
    })
    setMessage('')
    setOpen(true)
  }

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        appKey: form.appKey.trim(),
        name: form.name.trim(),
        type: form.type,
        routerKey: form.routerKey.trim() || undefined,
        description: form.description || undefined,
        services: form.services
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean),
      }
      // 新建与更新返回类型不同（前者返回主键），这里统一收敛成 void，
      // 页面只关心成功与否，随后靠失效查询刷新列表
      if (editing) {
        await appApi.update(editing.id, payload)
      } else {
        await appApi.create(payload)
      }
    },
    onSuccess: () => {
      setOpen(false)
      refresh()
    },
    onError: (error) => setMessage(errorMessage(error)),
  })

  const statusMutation = useMutation({
    mutationFn: (input: { id: string; status: number }) => appApi.changeStatus(input.id, input.status),
    onSuccess: refresh,
    onError: (error) => setMessage(errorMessage(error)),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => appApi.remove(id),
    onSuccess: refresh,
    onError: (error) => setMessage(errorMessage(error)),
  })

  return (
    <div className="p-5">
      <PageHeader
        title="应用目录"
        description="登记可被用户访问的应用，并关联其后端服务"
        actions={
          <div className="flex items-center gap-2">
            <Input
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="搜索名称或标识"
              className="h-[30px] w-[190px]"
            />
            <Button size="sm" onClick={() => apps.refetch()} loading={apps.isFetching}>
              <RefreshCw size={13} /> 刷新
            </Button>
            <Button size="sm" variant="primary" onClick={openCreate}>
              <Plus size={13} /> 新建应用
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
              <th className="px-4 py-2.5 font-medium">应用</th>
              <th className="px-4 py-2.5 font-medium">类型</th>
              <th className="px-4 py-2.5 font-medium">入口</th>
              <th className="px-4 py-2.5 font-medium">关联服务</th>
              <th className="px-4 py-2.5 font-medium">状态</th>
              <th className="px-4 py-2.5 text-right font-medium">操作</th>
            </tr>
          </thead>
          <tbody>
            {(apps.data?.items ?? []).map((app) => (
              <tr key={app.id} className="border-b border-line/60 last:border-0 hover:bg-paper-2">
                <td className="px-4 py-2.5">
                  <div className="text-ink">{app.name}</div>
                  <div className="mono text-[11px] text-mute">{app.appKey}</div>
                </td>
                <td className="px-4 py-2.5 text-ink-3">{app.type}</td>
                <td className="mono max-w-[260px] truncate px-4 py-2.5 text-[12px] text-ink-3" title={app.routerKey || ''}>
                  {app.routerKey || '—'}
                </td>
                <td className="px-4 py-2.5">
                  {app.services.length === 0 ? (
                    <span className="text-mute">未关联</span>
                  ) : (
                    <span className="mono text-[12px] text-ink-3">{app.services.join(', ')}</span>
                  )}
                </td>
                <td className="px-4 py-2.5">
                  <span className="inline-flex items-center gap-1.5">
                    <StatusDot tone={app.status === 1 ? 'ok' : 'idle'} />
                    {app.status === 1 ? '已上架' : '已下架'}
                  </span>
                </td>
                <td className="px-4 py-2.5 text-right">
                  <div className="flex justify-end gap-1">
                    <Button size="sm" variant="ghost" onClick={() => openEdit(app)}>
                      编辑
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => statusMutation.mutate({ id: app.id, status: app.status === 1 ? 0 : 1 })}
                    >
                      {app.status === 1 ? '下架' : '上架'}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        if (window.confirm(`确认删除应用 ${app.name}？关联的服务不会被删除。`)) {
                          deleteMutation.mutate(app.id)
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
        {(apps.data?.items ?? []).length === 0 && !apps.isLoading && (
          <EmptyState
            icon={<Package size={20} strokeWidth={1.2} />}
            title="暂无应用"
            description="登记应用后，用户才能在门户里看到入口"
          />
        )}
      </Panel>

      <Modal
        open={open}
        onOpenChange={setOpen}
        title={editing ? `编辑应用 · ${editing.name}` : '新建应用'}
        width={560}
        footer={
          <div className="flex justify-end gap-2">
            <Button size="sm" onClick={() => setOpen(false)}>
              取消
            </Button>
            <Button
              size="sm"
              variant="primary"
              loading={saveMutation.isPending}
              disabled={!form.appKey || !form.name}
              onClick={() => saveMutation.mutate()}
            >
              保存
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <Field label="应用标识">
            <Input
              value={form.appKey}
              disabled={!!editing}
              onChange={(event) => setForm({ ...form, appKey: event.target.value })}
              placeholder="小写字母与短横线，创建后不可改"
            />
          </Field>
          <Field label="应用名称">
            <Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="类型">
              <select
                value={form.type}
                onChange={(event) => setForm({ ...form, type: event.target.value })}
                className="h-[32px] w-full border border-line bg-paper-2 px-2 text-[13px] text-ink outline-none"
              >
                <option value="BS">BS（浏览器）</option>
                <option value="CS">CS（客户端）</option>
              </select>
            </Field>
            <Field label="入口地址">
              <Input
                value={form.routerKey}
                onChange={(event) => setForm({ ...form, routerKey: event.target.value })}
                placeholder="/app/xxx 或完整 URL"
              />
            </Field>
          </div>
          <Field label="关联服务（逗号分隔）">
            <Input
              value={form.services}
              onChange={(event) => setForm({ ...form, services: event.target.value })}
              placeholder="paas-web,paas-api"
            />
          </Field>
          <Field label="描述">
            <Input
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
            />
          </Field>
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
