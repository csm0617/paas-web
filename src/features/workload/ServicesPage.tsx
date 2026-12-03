import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Boxes, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { Button, EmptyState, Input, Modal, PageHeader, Panel, StatusDot } from '@/components/ui'
import { formatDate } from '@/lib/format'
import { errorMessage } from '@/shared/api/http'
import { ServiceDetailDrawer } from './ServiceDetailDrawer'
import { workloadApi, type ServiceState, type ServiceSummary } from './api'

/**
 * 应用服务页。
 *
 * <p>核心链路：列表 → 创建 → 扩缩容 / 重启 / 删除。
 * 所有写操作成功后统一失效 {@code ['workload','services']} 查询，
 * 由 TanStack Query 负责重新拉取，页面不维护第二份状态。</p>
 *
 * @author lyra-cloud
 */
const STATE_TONE: Record<ServiceState, 'ok' | 'warn' | 'bad' | 'idle'> = {
  RUNNING: 'ok',
  DEGRADED: 'warn',
  FAILED: 'bad',
  STOPPED: 'idle',
  UNKNOWN: 'idle',
}

const STATE_TEXT: Record<ServiceState, string> = {
  RUNNING: '运行中',
  DEGRADED: '更新中',
  FAILED: '异常',
  STOPPED: '已停止',
  UNKNOWN: '未知',
}

export default function ServicesPage() {
  const queryClient = useQueryClient()
  const [keyword, setKeyword] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [scaling, setScaling] = useState<ServiceSummary | null>(null)
  // 详情抽屉：点服务名进入，运维「看一眼就回去」的动线
  const [detailOf, setDetailOf] = useState<string | null>(null)
  const [replicas, setReplicas] = useState(1)
  const [form, setForm] = useState({
    name: '',
    image: '',
    replicas: 1,
    type: 'CLUSTER_IP' as 'CLUSTER_IP' | 'NODE_PORT',
    containerPort: 8080,
  })
  const [message, setMessage] = useState('')

  const services = useQuery({
    queryKey: ['workload', 'services', keyword],
    queryFn: () => workloadApi.services(keyword || undefined),
    refetchInterval: 30_000,
  })

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['workload', 'services'] })

  const createMutation = useMutation({
    mutationFn: () =>
      workloadApi.create({
        name: form.name.trim(),
        image: form.image.trim(),
        replicas: form.replicas,
        type: form.type,
        ports: [{ containerPort: form.containerPort, protocol: 'TCP' }],
      }),
    onSuccess: () => {
      setCreateOpen(false)
      setMessage('')
      setForm({ name: '', image: '', replicas: 1, type: 'CLUSTER_IP', containerPort: 8080 })
      refresh()
    },
    onError: (error) => setMessage(errorMessage(error)),
  })

  const scaleMutation = useMutation({
    mutationFn: () => workloadApi.scale(scaling!.name, replicas),
    onSuccess: () => {
      setScaling(null)
      refresh()
    },
    onError: (error) => setMessage(errorMessage(error)),
  })

  const restartMutation = useMutation({
    mutationFn: (name: string) => workloadApi.restart(name),
    onSuccess: refresh,
    onError: (error) => setMessage(errorMessage(error)),
  })

  const deleteMutation = useMutation({
    mutationFn: (name: string) => workloadApi.remove(name),
    onSuccess: refresh,
    onError: (error) => setMessage(errorMessage(error)),
  })

  return (
    <div className="p-5">
      <PageHeader
        title="应用服务"
        description="以 Deployment + Service 为单位的应用运行单元"
        actions={
          <div className="flex items-center gap-2">
            <Input
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="搜索名称"
              className="h-[30px] w-[180px]"
            />
            <Button size="sm" onClick={() => services.refetch()} loading={services.isFetching}>
              <RefreshCw size={13} /> 刷新
            </Button>
            <Button size="sm" variant="primary" onClick={() => setCreateOpen(true)}>
              <Plus size={13} /> 新建服务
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
              <th className="px-4 py-2.5 font-medium">服务</th>
              <th className="px-4 py-2.5 font-medium">状态</th>
              <th className="px-4 py-2.5 font-medium">镜像</th>
              <th className="px-4 py-2.5 text-right font-medium">副本</th>
              <th className="px-4 py-2.5 font-medium">访问方式</th>
              <th className="px-4 py-2.5 font-medium">创建时间</th>
              <th className="px-4 py-2.5 text-right font-medium">操作</th>
            </tr>
          </thead>
          <tbody>
            {(services.data ?? []).map((service) => (
              <tr key={service.name} className="border-b border-line/60 last:border-0 hover:bg-paper-2">
                <td className="px-4 py-2.5">
                  <button
                    type="button"
                    onClick={() => setDetailOf(service.name)}
                    className="mono text-left text-ink transition-colors hover:text-signal"
                    title="查看服务详情"
                  >
                    {service.name}
                  </button>
                  <div className="text-[11px] text-mute">{service.displayName || '—'}</div>
                </td>
                <td className="px-4 py-2.5">
                  <span className="inline-flex items-center gap-1.5">
                    <StatusDot tone={STATE_TONE[service.state]} pulse={service.state === 'DEGRADED'} />
                    {STATE_TEXT[service.state]}
                  </span>
                </td>
                <td className="mono max-w-[320px] truncate px-4 py-2.5 text-ink-3" title={service.image}>
                  {service.image}
                </td>
                <td className="num px-4 py-2.5 text-right">
                  {service.readyReplicas}/{service.replicas}
                </td>
                <td className="px-4 py-2.5 text-ink-3">
                  {service.type === 'NodePort' ? '节点端口' : '集群内'}
                </td>
                <td className="mono px-4 py-2.5 text-[12px] text-mute">{formatDate(service.createdAt)}</td>
                <td className="px-4 py-2.5 text-right">
                  <div className="flex justify-end gap-1">
                    <Button size="sm" variant="ghost" onClick={() => setDetailOf(service.name)}>
                      详情
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setScaling(service)
                        setReplicas(service.replicas)
                      }}
                    >
                      扩缩容
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => restartMutation.mutate(service.name)}
                    >
                      重启
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        if (window.confirm(`确认删除服务 ${service.name}？该操作不可恢复。`)) {
                          deleteMutation.mutate(service.name)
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
        {(services.data ?? []).length === 0 && !services.isLoading && (
          <EmptyState
            icon={<Boxes size={20} strokeWidth={1.2} />}
            title="暂无服务"
            description="创建第一个服务，或检查命名空间是否正确"
            action={
              <Button size="sm" variant="primary" onClick={() => setCreateOpen(true)}>
                新建服务
              </Button>
            }
          />
        )}
      </Panel>

      <Modal
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="新建服务"
        description="一次提交镜像、副本与端口，服务端会同时创建 Deployment 与 Service"
        footer={
          <div className="flex justify-end gap-2">
            <Button size="sm" onClick={() => setCreateOpen(false)}>
              取消
            </Button>
            <Button
              size="sm"
              variant="primary"
              loading={createMutation.isPending}
              disabled={!form.name || !form.image}
              onClick={() => createMutation.mutate()}
            >
              创建
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <Field label="服务名">
            <Input
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              placeholder="小写字母、数字与短横线"
            />
          </Field>
          <Field label="镜像">
            <Input
              value={form.image}
              onChange={(event) => setForm({ ...form, image: event.target.value })}
              placeholder="172.16.209.25:1080/gaop/app:1.0"
            />
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="副本数">
              <Input
                type="number"
                min={0}
                value={form.replicas}
                onChange={(event) => setForm({ ...form, replicas: Number(event.target.value) })}
              />
            </Field>
            <Field label="容器端口">
              <Input
                type="number"
                value={form.containerPort}
                onChange={(event) => setForm({ ...form, containerPort: Number(event.target.value) })}
              />
            </Field>
            <Field label="访问方式">
              <select
                value={form.type}
                onChange={(event) =>
                  setForm({ ...form, type: event.target.value as 'CLUSTER_IP' | 'NODE_PORT' })
                }
                className="h-[32px] w-full border border-line bg-paper-2 px-2 text-[13px] text-ink outline-none"
              >
                <option value="CLUSTER_IP">集群内</option>
                <option value="NODE_PORT">节点端口</option>
              </select>
            </Field>
          </div>
        </div>
      </Modal>

      <Modal
        open={!!scaling}
        onOpenChange={(open) => !open && setScaling(null)}
        title={`调整副本 · ${scaling?.name || ''}`}
        footer={
          <div className="flex justify-end gap-2">
            <Button size="sm" onClick={() => setScaling(null)}>
              取消
            </Button>
            <Button
              size="sm"
              variant="primary"
              loading={scaleMutation.isPending}
              onClick={() => scaleMutation.mutate()}
            >
              应用
            </Button>
          </div>
        }
      >
        <Field label="目标副本数">
          <Input
            type="number"
            min={0}
            max={100}
            value={replicas}
            onChange={(event) => setReplicas(Number(event.target.value))}
          />
        </Field>
      </Modal>
      <ServiceDetailDrawer
        name={detailOf}
        open={!!detailOf}
        onOpenChange={(open) => !open && setDetailOf(null)}
      />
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
