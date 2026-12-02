import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Database, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { Button, Drawer, EmptyState, Input, Modal, PageHeader, Panel, StatusDot } from '@/components/ui'
import { formatDate } from '@/lib/format'
import { errorMessage } from '@/shared/api/http'
import { dataStoreApi, type DatabaseRow } from './api'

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

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['databases'] })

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
