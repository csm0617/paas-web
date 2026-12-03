import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Gauge, Pause, Play, Plus, RefreshCw, Trash2 } from 'lucide-react'
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  Panel,
  Select,
  StatusDot,
} from '@/components/ui'
import { formatDate } from '@/lib/format'
import { errorMessage } from '@/shared/api/http'
import { workloadApi, type AutoscalerInput, type AutoscalerView } from './api'

/**
 * 自动伸缩页。
 *
 * <p><b>只映射平台支持的两项指标</b>：CPU 与内存利用率。厂商允许提交任意 HPA 清单，
 * 但界面只有这两项，导致自定义指标「看不见也改不了」；收敛之后，
 * 界面能表达的才是允许提交的。</p>
 *
 * <p><b>停用不改删除</b>：停用是把 {@code enabled=false} 写回同一个策略，
 * 保留配置随时恢复；删除才会让目标服务彻底失去伸缩策略。</p>
 *
 * @author lyra-cloud
 */
const EMPTY: AutoscalerInput = {
  name: '',
  targetService: '',
  minReplicas: 1,
  maxReplicas: 3,
  cpuUtilization: 70,
  memoryUtilization: 0,
  enabled: true,
}

export default function AutoscalersPage() {
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState<AutoscalerInput | null>(null)
  // 新建与编辑共用同一个表单，靠这个标记决定标题与按钮文案——
  // 否则新建时刚输入策略名，标题就变成「编辑策略 xxx」
  const [isNew, setIsNew] = useState(false)
  const [message, setMessage] = useState('')

  const autoscalers = useQuery({
    queryKey: ['workload', 'autoscalers'],
    queryFn: () => workloadApi.autoscalers(),
  })

  const services = useQuery({
    queryKey: ['workload', 'services'],
    queryFn: () => workloadApi.services(),
  })

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['workload', 'autoscalers'] })

  const save = useMutation({
    mutationFn: () => workloadApi.upsertAutoscaler(editing!),
    onSuccess: () => {
      setEditing(null)
      setMessage('')
      refresh()
    },
    onError: (error) => setMessage(errorMessage(error)),
  })

  const remove = useMutation({
    mutationFn: (name: string) => workloadApi.deleteAutoscaler(name),
    onSuccess: refresh,
    onError: (error) => setMessage(errorMessage(error)),
  })

  const toggle = useMutation({
    mutationFn: (item: AutoscalerView) =>
      workloadApi.upsertAutoscaler({
        name: item.name,
        targetService: item.targetService,
        minReplicas: item.minReplicas,
        maxReplicas: item.maxReplicas,
        cpuUtilization: item.cpuUtilization,
        memoryUtilization: item.memoryUtilization,
        enabled: !item.enabled,
      }),
    onSuccess: refresh,
    onError: (error) => setMessage(errorMessage(error)),
  })

  const serviceOptions = (services.data ?? []).map((item) => ({
    value: item.name,
    label: item.name,
  }))

  return (
    <div className="p-5">
      <PageHeader
        title="自动伸缩"
        description="按 CPU 与内存利用率调整副本数"
        actions={
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={() => autoscalers.refetch()} loading={autoscalers.isFetching}>
              <RefreshCw size={13} /> 刷新
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                setIsNew(true)
                setEditing({ ...EMPTY })
              }}
            >
              <Plus size={13} /> 新建策略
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
              <th className="px-4 py-2.5 font-medium">策略</th>
              <th className="px-4 py-2.5 font-medium">目标服务</th>
              <th className="px-4 py-2.5 text-right font-medium">副本（当前/期望/范围）</th>
              <th className="px-4 py-2.5 font-medium">目标利用率</th>
              <th className="px-4 py-2.5 font-medium">状态</th>
              <th className="px-4 py-2.5 text-right font-medium">操作</th>
            </tr>
          </thead>
          <tbody>
            {(autoscalers.data ?? []).map((item) => (
              <tr key={item.name} className="border-b border-line/60 last:border-0 hover:bg-paper-2">
                <td className="mono px-4 py-2.5 text-ink">{item.name}</td>
                <td className="mono px-4 py-2.5 text-ink-3">{item.targetService}</td>
                <td className="num px-4 py-2.5 text-right">
                  {item.currentReplicas} / {item.desiredReplicas} / {item.minReplicas}–{item.maxReplicas}
                </td>
                <td className="px-4 py-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.cpuUtilization > 0 && <Badge tone="info">CPU {item.cpuUtilization}%</Badge>}
                    {item.memoryUtilization > 0 && (
                      <Badge tone="info">内存 {item.memoryUtilization}%</Badge>
                    )}
                    {item.cpuUtilization === 0 && item.memoryUtilization === 0 && (
                      <span className="text-[12px] text-mute">未配置指标</span>
                    )}
                  </div>
                </td>
                <td className="px-4 py-2.5">
                  <span className="inline-flex items-center gap-1.5">
                    <StatusDot tone={item.enabled ? 'ok' : 'idle'} />
                    {item.enabled ? '生效中' : '已停用'}
                  </span>
                </td>
                <td className="px-4 py-2.5 text-right">
                  <div className="inline-flex items-center gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setIsNew(false)
                        setEditing({
                          name: item.name,
                          targetService: item.targetService,
                          minReplicas: item.minReplicas,
                          maxReplicas: item.maxReplicas,
                          cpuUtilization: item.cpuUtilization,
                          memoryUtilization: item.memoryUtilization,
                          enabled: item.enabled,
                        })
                      }}
                    >
                      编辑
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => toggle.mutate(item)}>
                      {item.enabled ? <Pause size={12} /> : <Play size={12} />}
                      {item.enabled ? '停用' : '启用'}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        if (window.confirm(`删除策略 ${item.name}？目标服务将不再自动伸缩。`)) {
                          remove.mutate(item.name)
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
        {(autoscalers.data ?? []).length === 0 && !autoscalers.isLoading && (
          <EmptyState
            icon={<Gauge size={20} strokeWidth={1.2} />}
            title="暂无伸缩策略"
            description="为服务创建一条策略后，平台会按目标利用率调整副本"
          />
        )}
      </Panel>

      <Modal
        open={!!editing}
        onOpenChange={(open) => !open && setEditing(null)}
        title={isNew ? '新建伸缩策略' : `编辑策略 ${editing?.name ?? ''}`}
        footer={
          <div className="flex justify-end gap-2">
            <Button size="sm" onClick={() => setEditing(null)}>
              取消
            </Button>
            <Button
              size="sm"
              variant="primary"
              loading={save.isPending}
              disabled={!editing?.name || !editing?.targetService || problem(editing) !== null}
              onClick={() => {
                setMessage('')
                save.mutate()
              }}
            >
              保存
            </Button>
          </div>
        }
      >
        {editing && (
          <div className="space-y-3">
            <Field label="策略名">
              <Input
                value={editing.name}
                onChange={(event) => setEditing({ ...editing, name: event.target.value })}
                placeholder="web-hpa"
              />
            </Field>
            <Field label="目标服务">
              <Select
                value={editing.targetService}
                options={serviceOptions}
                onChange={(value) => setEditing({ ...editing, targetService: value })}
                placeholder={services.isLoading ? '载入服务…' : '选择服务'}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="最小副本">
                <Input
                  type="number"
                  value={editing.minReplicas}
                  onChange={(event) => setEditing({ ...editing, minReplicas: Number(event.target.value) })}
                />
              </Field>
              <Field label="最大副本">
                <Input
                  type="number"
                  value={editing.maxReplicas}
                  onChange={(event) => setEditing({ ...editing, maxReplicas: Number(event.target.value) })}
                />
              </Field>
              <Field label="CPU 目标利用率 %（0 表示不启用）">
                <Input
                  type="number"
                  value={editing.cpuUtilization}
                  onChange={(event) => setEditing({ ...editing, cpuUtilization: Number(event.target.value) })}
                />
              </Field>
              <Field label="内存目标利用率 %（0 表示不启用）">
                <Input
                  type="number"
                  value={editing.memoryUtilization}
                  onChange={(event) =>
                    setEditing({ ...editing, memoryUtilization: Number(event.target.value) })
                  }
                />
              </Field>
            </div>
            <label className="flex items-center gap-2 text-[12px] text-ink-3">
              <input
                type="checkbox"
                checked={editing.enabled}
                onChange={(event) => setEditing({ ...editing, enabled: event.target.checked })}
              />
              创建后立即生效
            </label>
            {problem(editing) && <div className="text-[12px] text-[#e08b8b]">{problem(editing)}</div>}
          </div>
        )}
      </Modal>
    </div>
  )
}

/** 前端先行校验，避免提交一个必然被后端拒掉的表单。 */
function problem(input: AutoscalerInput | null): string | null {
  if (!input) return null
  if (input.minReplicas < 1) return '最小副本不能小于 1'
  if (input.maxReplicas < input.minReplicas) return '最大副本不能小于最小副本'
  if (input.cpuUtilization < 0 || input.cpuUtilization > 100) return 'CPU 利用率需在 0–100 之间'
  if (input.memoryUtilization < 0 || input.memoryUtilization > 100) return '内存利用率需在 0–100 之间'
  if (input.cpuUtilization === 0 && input.memoryUtilization === 0) return '至少启用一项伸缩指标'
  return null
}
