import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import {
  Boxes,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  Layers,
  RefreshCw,
  RotateCcw,
  TriangleAlert,
} from 'lucide-react'
import { Sparkline } from '@/components/charts'
import { Button, PageHeader } from '@/components/ui'
import { errorMessage } from '@/shared/api/http'
import { observabilityApi } from '../observability/api'
import { frameworkApi, type FrameworkComponent, type FrameworkStatus } from './api'

/**
 * 框架服务：平台自身组件与中间件的运行状态。
 *
 * <p><b>版式</b>：单列表格，按工作负载类型分段。控制台的任务是「找到异常那一行并处理」，
 * 表格的列对齐比卡片网格更适合扫视——卡片会把同名字段散落到不同位置。</p>
 *
 * <p><b>字号只三档</b>：页面标题 18、正文 14、表头与次要信息 12。
 * 用 10px/11px 换密度，代价是可读性，观感上也像没做完的后台。</p>
 *
 * @author lyra-cloud
 */
const KINDS: Array<{ key: string; label: string }> = [
  { key: 'Deployment', label: '无状态服务' },
  { key: 'DaemonSet', label: '节点代理' },
  { key: 'StatefulSet', label: '有状态服务' },
]

const STATUS_TEXT: Record<FrameworkStatus, string> = {
  RUNNING: 'text-ok',
  DEGRADED: 'text-warn',
  STOPPED: 'text-mute',
  MISSING: 'text-danger',
}

const STATUS: Record<FrameworkStatus, { tone: 'ok' | 'warn' | 'bad' | 'idle'; label: string }> = {
  RUNNING: { tone: 'ok', label: '运行中' },
  DEGRADED: { tone: 'warn', label: '部分就绪' },
  STOPPED: { tone: 'idle', label: '已停止' },
  MISSING: { tone: 'bad', label: '未部署' },
}

export default function FrameworkPage() {
  const queryClient = useQueryClient()
  const [expanded, setExpanded] = useState('')
  const [message, setMessage] = useState('')

  const components = useQuery({
    queryKey: ['framework', 'services'],
    queryFn: frameworkApi.list,
    refetchInterval: 30_000,
  })

  const restart = useMutation({
    mutationFn: (input: { key: string; name: string }) => frameworkApi.restart(input.key),
    onSuccess: () => {
      setMessage('')
      void queryClient.invalidateQueries({ queryKey: ['framework'] })
    },
    onError: (error) => setMessage(errorMessage(error)),
  })

  const list = components.data ?? []
  const running = list.filter((item) => item.status === 'RUNNING').length
  const abnormal = list.length - running

  return (
    <div className="p-5">
      <PageHeader
        title="框架服务"
        actions={
          <Button size="sm" onClick={() => components.refetch()} loading={components.isFetching}>
            <RefreshCw size={13} /> 刷新
          </Button>
        }
      />

      {components.isError && (
        <div className="mt-4 border border-line bg-danger-bg px-4 py-3 text-sm text-danger">
          {errorMessage(components.error)}
        </div>
      )}
      {message && (
        <div className="mt-4 border border-line bg-danger-bg px-4 py-3 text-sm text-danger">
          {message}
        </div>
      )}

      {/* 指标块带图标，数字为主角：纯文字的数字条读起来像报表，图形能让人先看到状态 */}
      <div className="mt-5 grid grid-cols-4 gap-3 border-b border-line pb-5">
        <Metric icon={<Boxes size={16} />} label="组件" value={list.length} />
        <Metric
          icon={<CircleCheck size={16} />}
          label="运行中"
          value={running}
          tone="ok"
        />
        <Metric
          icon={<TriangleAlert size={16} />}
          label="异常"
          value={abnormal}
          tone={abnormal > 0 ? 'bad' : 'idle'}
        />
        <Metric
          icon={<Layers size={16} />}
          label="节点代理"
          value={list.filter((item) => item.kind === 'DaemonSet').length}
        />
      </div>

      {list.length === 0 && !components.isLoading && (
        <div className="mt-10 text-center text-sm text-mute">没有可读取的组件</div>
      )}

      {KINDS.map((kind) => {
        const items = list.filter((item) => item.kind === kind.key)
        if (items.length === 0) return null

        return (
          <section key={kind.key} className="mt-8">
            <div className="flex items-baseline gap-3">
              <h2 className="text-sm font-medium text-ink">{kind.label}</h2>
              <span className="num text-sm text-mute">{items.length}</span>
            </div>

            <table className="mt-2 w-full border-collapse">
              <thead>
                <tr className="border-b border-line text-left text-xs text-mute">
                  <th className="w-[240px] py-2 pl-1 pr-4 font-normal">名称</th>
                  <th className="w-[170px] px-4 py-2 font-normal">命名空间</th>
                  <th className="w-[130px] px-4 py-2 font-normal">副本</th>
                  <th className="w-[120px] px-4 py-2 font-normal">状态</th>
                  <th className="px-4 py-2 font-normal">版本</th>
                  <th className="w-[100px] py-2 pl-4 pr-1 text-right font-normal">操作</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <Row
                    key={item.key}
                    item={item}
                    open={expanded === item.key}
                    onToggle={() => setExpanded(expanded === item.key ? '' : item.key)}
                    onRestart={() => {
                      if (window.confirm(`滚动重启「${item.name}」？重启期间该组件不可用。`)) {
                        setMessage('')
                        restart.mutate({ key: item.key, name: item.name })
                      }
                    }}
                  />
                ))}
              </tbody>
            </table>
          </section>
        )
      })}
    </div>
  )
}

const TONE_BG: Record<string, string> = {
  ok: 'bg-ok-bg text-ok',
  bad: 'bg-danger-bg text-danger',
  idle: 'bg-paper-3 text-mute',
}

function Metric({
  icon,
  label,
  value,
  tone = 'neutral',
}: {
  icon: React.ReactNode
  label: string
  value: number
  tone?: 'ok' | 'bad' | 'idle' | 'neutral'
}) {
  return (
    <div className="flex items-center gap-3">
      <span
        className={`flex h-9 w-9 flex-none items-center justify-center ${
          tone === 'neutral' ? 'bg-paper-3 text-ink-3' : TONE_BG[tone]
        }`}
      >
        {icon}
      </span>
      <div className="min-w-0">
        <div className="num text-[22px] font-medium leading-none text-ink">{value}</div>
        <div className="mt-1 text-xs text-mute">{label}</div>
      </div>
    </div>
  )
}

function Row({
  item,
  open,
  onToggle,
  onRestart,
}: {
  item: FrameworkComponent
  open: boolean
  onToggle: () => void
  onRestart: () => void
}) {
  const meta = STATUS[item.status]
  const clickable = item.status !== 'MISSING'

  return (
    <>
      <tr
        className={`border-b border-line/70 ${clickable ? 'cursor-pointer hover:bg-paper-2' : ''}`}
        onClick={clickable ? onToggle : undefined}
      >
        <td className="py-3 pl-1 pr-4">
          <div className="flex items-center gap-2">
            <span className="w-3 flex-none text-mute">
              {clickable && (open ? <ChevronDown size={13} /> : <ChevronRight size={13} />)}
            </span>
            <div className="min-w-0 truncate text-sm text-ink">{item.name}</div>
          </div>
        </td>
        <td className="mono px-4 py-3 text-xs text-ink-3">{item.namespace}</td>
        <td className="px-4 py-3">
          {item.replicas > 0 ? (
            <div className="flex items-center gap-2">
              <div className="h-1 w-10 flex-none bg-paper-3">
                <div
                  className="h-full"
                  style={{
                    width: `${Math.min(100, (item.readyReplicas / item.replicas) * 100)}%`,
                    backgroundColor:
                      item.readyReplicas >= item.replicas
                        ? '#5fae7d'
                        : item.readyReplicas > 0
                          ? '#d3a05e'
                          : '#c9734f',
                  }}
                />
              </div>
              <span className="num text-sm text-ink-3">
                {item.readyReplicas}/{item.replicas}
              </span>
            </div>
          ) : (
            <span className="text-sm text-mute">—</span>
          )}
        </td>
        <td className="px-4 py-3">
          <span className={`flex items-center gap-1.5 text-sm ${STATUS_TEXT[item.status]}`}>
            {item.status === 'RUNNING' ? (
              <CircleCheck size={14} />
            ) : item.status === 'DEGRADED' ? (
              <TriangleAlert size={14} />
            ) : item.status === 'MISSING' ? (
              <TriangleAlert size={14} />
            ) : (
              <span className="inline-block h-2 w-2 rounded-full bg-current" />
            )}
            {meta.label}
          </span>
        </td>
        <td className="px-4 py-3">
          {/* 版本号可能很长（含 arm64 之类的后缀），截断但不换行：
              换行会把整行撑高，破坏表格的横向节奏 */}
          <div className="mono truncate text-xs text-ink-3" title={item.version || ''}>
            {item.version || '—'}
          </div>
        </td>
        <td className="py-3 pl-4 pr-1 text-right">
          <Button
            size="sm"
            variant="ghost"
            disabled={item.status === 'MISSING'}
            onClick={(event) => {
              event.stopPropagation()
              onRestart()
            }}
          >
            <RotateCcw size={12} /> 重启
          </Button>
        </td>
      </tr>

      {open && (
        <tr className="border-b border-line/70 bg-paper-2">
          <td colSpan={6} className="px-4 py-4 pl-9">
            <Detail item={item} />
          </td>
        </tr>
      )}
    </>
  )
}

/** 展开区：使用率、镜像与实例。信息分两列，避免一行拉得过长。 */
function Detail({ item }: { item: FrameworkComponent }) {
  const selector = `namespace="${item.namespace}",pod=~"${item.resource}-.*"`
  const cpu = useRange(`sum(rate(container_cpu_usage_seconds_total{${selector}}[5m]))`)
  const memory = useRange(`sum(container_memory_working_set_bytes{${selector}}) / 1024 / 1024`)

  const latest = (points?: Array<{ value: number }>) =>
    points && points.length > 0 ? points[points.length - 1].value : null
  const cpuValue = latest(cpu.data?.series?.[0]?.points)
  const memoryValue = latest(memory.data?.series?.[0]?.points)

  return (
    <div className="grid grid-cols-2 gap-x-12 gap-y-3">
      <Field label="资源名" value={`${item.kind} / ${item.resource}`} mono />
      <Field label="镜像" value={item.image || '—'} mono />
      <Field label="集群 IP" value={item.clusterIp || '—'} mono />
      <Field
        label="CPU"
        value={cpuValue === null ? '—' : `${cpuValue.toFixed(2)} 核`}
        mono
        extra={
          <Sparkline
            data={(cpu.data?.series?.[0]?.points ?? []).map((point) => point.value)}
            width={96}
            height={24}
            color="#5fa8c9"
          />
        }
      />
      <Field
        label="内存"
        value={memoryValue === null ? '—' : `${memoryValue.toFixed(0)} MiB`}
        mono
        extra={
          <Sparkline
            data={(memory.data?.series?.[0]?.points ?? []).map((point) => point.value)}
            width={96}
            height={24}
            color="#6fbf8b"
          />
        }
      />

      <div className="col-span-2 mt-1">
        <div className="mb-2 text-xs text-mute">容器实例</div>
        {item.pods.length === 0 ? (
          <div className="text-sm text-mute">没有匹配的实例</div>
        ) : (
          <table className="w-full border-collapse">
            <tbody>
              {item.pods.map((pod) => (
                <tr key={pod.name} className="border-t border-line/60">
                  <td className="mono py-1.5 pr-4 text-xs text-ink-3">{pod.name}</td>
                  <td className="w-[100px] py-1.5 pr-4 text-xs">
                    <span
                      className={`flex items-center gap-1.5 ${
                        pod.ready ? 'text-ok' : 'text-warn'
                      }`}
                    >
                      {pod.ready ? <CircleCheck size={12} /> : <TriangleAlert size={12} />}
                      {pod.phase || '—'}
                    </span>
                  </td>
                  <td className="mono w-[120px] py-1.5 text-xs text-mute">{pod.node || '—'}</td>
                  <td className="w-[70px] py-1.5 text-right text-xs text-mute">
                    {pod.restarts > 0 ? pod.restarts : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

function Field({
  label,
  value,
  mono,
  extra,
}: {
  label: string
  value: string
  mono?: boolean
  extra?: React.ReactNode
}) {
  return (
    <div className="flex items-center gap-3">
      <span className="w-[60px] flex-none text-xs text-mute">{label}</span>
      <span className={`min-w-0 flex-1 truncate text-sm text-ink-3 ${mono ? 'mono' : ''}`}>
        {value}
      </span>
      {extra && <span className="flex-none">{extra}</span>}
    </div>
  )
}

function useRange(expression: string) {
  return useQuery({
    queryKey: ['observability', 'range', expression, 60],
    queryFn: () => observabilityApi.queryRange(expression, 60),
    refetchInterval: 30_000,
  })
}
