import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { ChevronDown, ChevronRight, RefreshCw, RotateCcw } from 'lucide-react'
import { Button, PageHeader, StatusDot } from '@/components/ui'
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
const KINDS: Array<{ key: string; label: string; note: string }> = [
  { key: 'Deployment', label: '无状态服务', note: '副本可水平扩展' },
  { key: 'DaemonSet', label: '节点代理', note: '每个节点一个实例' },
  { key: 'StatefulSet', label: '有状态服务', note: '固定标识与存储' },
]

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
        description="平台自身组件与中间件，确认它们是否在正常运行"
        actions={
          <Button size="sm" onClick={() => components.refetch()} loading={components.isFetching}>
            <RefreshCw size={13} /> 刷新
          </Button>
        }
      />

      {components.isError && (
        <div className="mt-4 border border-[#7a3b3b] bg-[#2a1414] px-4 py-3 text-sm text-[#e08b8b]">
          {errorMessage(components.error)}
        </div>
      )}
      {message && (
        <div className="mt-4 border border-[#7a3b3b] bg-[#2a1414] px-4 py-3 text-sm text-[#e08b8b]">
          {message}
        </div>
      )}

      {/* 统计压成一行：这里只有四个数字，四张卡会白占掉首屏三分之一 */}
      <div className="mt-5 flex items-center gap-10 border-b border-line pb-4">
        <Metric label="组件" value={list.length} />
        <Metric label="运行中" value={running} />
        <Metric label="异常" value={abnormal} emphasis={abnormal > 0} />
        <Metric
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
              <span className="text-xs text-mute">{kind.note}</span>
              <span className="ml-auto text-xs text-mute">{items.length} 个</span>
            </div>

            <table className="mt-2 w-full border-collapse">
              <thead>
                <tr className="border-b border-line text-left text-xs text-mute">
                  <th className="py-2 pl-1 pr-4 font-normal">名称</th>
                  <th className="px-4 py-2 font-normal">命名空间</th>
                  <th className="w-[80px] px-4 py-2 font-normal">副本</th>
                  <th className="w-[110px] px-4 py-2 font-normal">状态</th>
                  <th className="w-[210px] px-4 py-2 font-normal">版本</th>
                  <th className="w-[110px] py-2 pl-4 pr-1 text-right font-normal">操作</th>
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

function Metric({ label, value, emphasis }: { label: string; value: number; emphasis?: boolean }) {
  return (
    <div className="flex items-baseline gap-2">
      <span className="text-xs text-mute">{label}</span>
      <span className={`num text-xl font-medium ${emphasis ? 'text-[#c9734f]' : 'text-ink'}`}>
        {value}
      </span>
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
            <div className="min-w-0">
              <div className="truncate text-sm text-ink">{item.name}</div>
              <div className="mono truncate text-xs text-mute">{item.resource}</div>
            </div>
          </div>
        </td>
        <td className="mono px-4 py-3 text-xs text-ink-3">{item.namespace}</td>
        <td className="num px-4 py-3 text-sm text-ink-3">
          {item.replicas > 0 ? `${item.readyReplicas}/${item.replicas}` : '—'}
        </td>
        <td className="px-4 py-3">
          <span className="flex items-center gap-2 text-sm text-ink-3">
            <StatusDot tone={meta.tone} pulse={item.status === 'DEGRADED'} />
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
      <Field label="镜像" value={item.image || '—'} mono />
      <Field label="集群 IP" value={item.clusterIp || '—'} mono />
      <Field label="CPU" value={cpuValue === null ? '—' : `${cpuValue.toFixed(2)} 核`} mono />
      <Field label="内存" value={memoryValue === null ? '—' : `${memoryValue.toFixed(0)} MiB`} mono />

      <div className="col-span-2 mt-1">
        <div className="mb-2 text-xs text-mute">容器实例</div>
        {item.pods.length === 0 ? (
          <div className="text-sm text-mute">没有匹配的实例</div>
        ) : (
          <table className="w-full border-collapse">
            <tbody>
              {item.pods.map((pod) => (
                <tr key={pod.name} className="border-t border-line/60">
                  <td className="mono py-2 pr-4 text-xs text-ink-3">{pod.name}</td>
                  <td className="w-[100px] py-2 pr-4 text-xs text-ink-3">
                    <span className="flex items-center gap-2">
                      <StatusDot tone={pod.ready ? 'ok' : 'warn'} />
                      {pod.phase || '—'}
                    </span>
                  </td>
                  <td className="mono w-[130px] py-2 pr-4 text-xs text-mute">{pod.node || '—'}</td>
                  <td className="w-[90px] py-2 text-right text-xs text-mute">
                    {pod.restarts > 0 ? `重启 ${pod.restarts}` : '—'}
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

function Field({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex gap-3">
      <span className="w-[60px] flex-none text-xs text-mute">{label}</span>
      <span className={`min-w-0 flex-1 break-all text-sm text-ink-3 ${mono ? 'mono' : ''}`}>
        {value}
      </span>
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
