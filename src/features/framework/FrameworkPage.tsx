import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Boxes, ChevronDown, ChevronRight, RefreshCw, RotateCcw } from 'lucide-react'
import { Sparkline } from '@/components/charts'
import { Button, EmptyState, PageHeader, Stat, StatusDot } from '@/components/ui'
import { formatDate } from '@/lib/format'
import { errorMessage } from '@/shared/api/http'
import { observabilityApi } from '../observability/api'
import { frameworkApi, type FrameworkComponent, type FrameworkStatus } from './api'

/**
 * 框架服务页。
 *
 * <p><b>「框架服务」指什么</b>：支撑平台运行的那一层——控制平面、控制台、认证网关，
 * 以及数据库、缓存、消息队列、对象存储、镜像仓库、入口网关这些中间件。
 * 不含用户部署的业务应用（在「工作负载」里），也不含 calico/coredns 这类
 * 由集群发行版负责的组件。</p>
 *
 * <p><b>为什么按类别分组而不是一张长表</b>：这张表的用途是「一眼看出哪一层出了问题」。
 * 二十个组件平铺时，「数据库挂了」和「Kafka 挂了」的视觉权重一样；
 * 按 数据 / 消息 / 存储 分段之后，问题出在哪一层立刻可见。</p>
 *
 * <p><b>为什么点开是行内展开</b>：组件详情只有 Pod 列表与镜像，属于「扫一眼」的信息，
 * 没必要为它遮住整个列表。</p>
 *
 * @author lyra-cloud
 */
/**
 * 按工作负载类型分组，与厂商控制台的划分一致。
 *
 * <p>这个维度回答的是「升级或重启时会影响谁」：Deployment 挂一个还能靠副本顶住，
 * DaemonSet 一挂就是整片节点。业务类别（数据/消息/存储）作为卡片上的标签保留，
 * 用来快速定位「哪一层出了故障」。</p>
 */
const KINDS: Array<{ key: string; label: string; hint: string }> = [
  { key: 'Deployment', label: '无状态服务', hint: 'Deployment · 副本可水平扩展' },
  { key: 'DaemonSet', label: '节点代理', hint: 'DaemonSet · 每个节点一个实例' },
  { key: 'StatefulSet', label: '有状态服务', hint: 'StatefulSet · 稳定标识与存储' },
]

/** 业务类别标签的显示名，与后端 category 枚举对应。 */
const CATEGORY_LABELS: Record<string, string> = {
  CORE: '核心',
  DATA: '数据',
  MESSAGING: '消息',
  STORAGE: '存储',
  NETWORK: '网络',
  REGISTRY: '镜像',
  REMOTE: '远程',
  OBSERVABILITY: '可观测',
}

const STATUS_META: Record<FrameworkStatus, { tone: 'ok' | 'warn' | 'bad' | 'idle'; label: string }> = {
  RUNNING: { tone: 'ok', label: '运行中' },
  DEGRADED: { tone: 'warn', label: '部分就绪' },
  STOPPED: { tone: 'idle', label: '已停止' },
  MISSING: { tone: 'bad', label: '未部署' },
}

export default function FrameworkPage() {
  const [expanded, setExpanded] = useState<string>('')

  const components = useQuery({
    queryKey: ['framework', 'services'],
    queryFn: frameworkApi.list,
    refetchInterval: 30_000,
  })

  const list = components.data ?? []
  const running = list.filter((item) => item.status === 'RUNNING').length
  const degraded = list.filter((item) => item.status === 'DEGRADED').length
  const missing = list.filter((item) => item.status === 'MISSING' || item.status === 'STOPPED').length

  return (
    <div className="p-5">
      <PageHeader
        title="框架服务"
        description="平台自身组件与中间件的运行状态；部署与升级由平台的发布流程负责，此处只读"
        actions={
          <Button size="sm" onClick={() => components.refetch()} loading={components.isFetching}>
            <RefreshCw size={13} /> 刷新
          </Button>
        }
      />

      {components.isError && (
        <div className="mt-3 border border-[#7a3b3b] bg-[#2a1414] px-3 py-2 text-[12px] text-[#e08b8b]">
          {errorMessage(components.error)}
        </div>
      )}

      <div className="mt-4 grid grid-cols-4 gap-3">
        <Stat className="bg-paper" label="组件总数" value={String(list.length)} hint="按平台清单统计" />
        <Stat className="bg-paper" label="运行中" value={String(running)} hint="全部副本就绪" />
        <Stat
          className="bg-paper"
          label="部分就绪"
          value={String(degraded)}
          hint="有副本但未全部就绪"
          accent={degraded > 0}
        />
        <Stat
          className="bg-paper"
          label="未运行"
          value={String(missing)}
          hint="未部署或副本为 0"
          accent={missing > 0}
        />
      </div>

      {list.length === 0 && !components.isLoading && (
        <div className="mt-4 border border-line">
          <EmptyState
            icon={<Boxes size={20} strokeWidth={1.2} />}
            title="没有可读的框架组件"
            description="检查 lyra.framework.components 配置与集群连通性"
          />
        </div>
      )}

      <div className="mt-5 space-y-6">
        {KINDS.map((kind) => {
          const items = list.filter((item) => item.kind === kind.key)
          if (items.length === 0) return null
          const unhealthy = items.filter(
            (item) => item.status === 'DEGRADED' || item.status === 'MISSING' || item.status === 'STOPPED',
          ).length
          return (
            <section key={kind.key}>
              <div className="mb-2 flex items-baseline gap-2">
                <h2 className="text-[12px] font-medium uppercase tracking-wider text-ink-3">
                  {kind.label}
                </h2>
                <span className="text-[11px] text-mute">{kind.hint}</span>
                <span className="mono text-[11px] text-mute">{items.length}</span>
                {unhealthy > 0 && (
                  <span className="text-[11px] text-[#e0a06b]">{unhealthy} 个异常</span>
                )}
              </div>

              <div className="grid grid-cols-3 items-start gap-2">
                {items.map((item) => (
                  <ComponentCard
                    key={item.key}
                    item={item}
                    open={expanded === item.key}
                    onToggle={() => setExpanded(expanded === item.key ? '' : item.key)}
                  />
                ))}
              </div>
            </section>
          )
        })}
      </div>

      <p className="mt-5 text-[11px] leading-relaxed text-mute">
        按工作负载类型分组：节点代理出问题会影响整片节点，无状态服务则由副本顶着。
        按工作负载类型分组：节点代理出问题会影响整片节点，无状态服务则由副本顶着。
        组件清单来自 <span className="mono">lyra.framework.components</span> 配置；
        清单里有、集群里没有时显示「未部署」，这与「跑挂了」是两种不同的状态。
      </p>
    </div>
  )
}

function ComponentCard({
  item,
  open,
  onToggle,
}: {
  item: FrameworkComponent
  open: boolean
  onToggle: () => void
}) {
  const meta = STATUS_META[item.status]
  return (
    <div className="border border-line bg-paper">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-start justify-between gap-2 px-3 py-2.5 text-left transition-colors hover:bg-paper-2"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <StatusDot tone={meta.tone} pulse={item.status === 'DEGRADED'} />
            <span className="truncate text-[13px] text-ink">{item.name}</span>
          </div>
          <div className="mono mt-0.5 flex items-center gap-1.5 truncate text-[11px] text-mute">
            <span className="flex-none border border-line bg-paper-3 px-1 text-[10px] text-ink-3">
              {CATEGORY_LABELS[item.category] ?? item.category}
            </span>
            <span className="truncate">{item.namespace}/{item.resource}</span>
          </div>
        </div>
        <div className="flex flex-none items-center gap-1.5">
          <span className="text-[11px] text-ink-3">{meta.label}</span>
          {open ? (
            <ChevronDown size={12} className="text-mute" />
          ) : (
            <ChevronRight size={12} className="text-mute" />
          )}
        </div>
      </button>

      <div className="flex items-center justify-between border-t border-line/60 px-3 py-1.5 text-[11px]">
        <span className="mono text-ink-3">{item.version || '—'}</span>
        <span className="text-mute">
          {item.replicas > 0 ? `${item.readyReplicas}/${item.replicas} 副本` : '无副本'}
          {item.ports.length > 0 && <span className="mono ml-1">:{item.ports[0]}</span>}
        </span>
      </div>

      {open && <ComponentDetail item={item} />}
    </div>
  )
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex gap-2">
      <span className="w-[52px] flex-none text-mute">{label}</span>
      <span className={`min-w-0 flex-1 break-all text-ink-3 ${mono ? 'mono' : ''}`}>{value}</span>
    </div>
  )
}

/**
 * 组件展开区：使用率、容器实例与重启。
 *
 * <p>指标按 Pod 名前缀匹配（{@code pod=~"key-.*"}），不依赖 deployment 展开后的
 * ReplicaSet 名——那样每次发布都要重新推断。前缀匹配对 Deployment 与 DaemonSet
 * 都成立，因为它俩的 Pod 名都以工作负载名开头。</p>
 */
function ComponentDetail({ item }: { item: FrameworkComponent }) {
  const queryClient = useQueryClient()
  const [message, setMessage] = useState('')

  // 不加 container 过滤：这套 cadvisor 的序列上根本没有 container 标签，
  // `container!=""` 对缺失标签求值为 false，会把所有序列过滤空（踩过）
  const selector = `namespace="${item.namespace}",pod=~"${item.resource}-.*"`
  const cpuExpr = `sum(rate(container_cpu_usage_seconds_total{${selector}}[5m]))`
  const memoryExpr = `sum(container_memory_working_set_bytes{${selector}}) / 1024 / 1024`

  // 只有展开时才查：28 个组件全量轮询 Prometheus 会白白压垮它
  const cpu = useRange(cpuExpr, 60, true)
  const memory = useRange(memoryExpr, 60, true)

  const cpuPoints = cpu.data?.series?.[0]?.points ?? []
  const memoryPoints = memory.data?.series?.[0]?.points ?? []
  const latest = (points: Array<{ value: number }>) =>
    points.length > 0 ? points[points.length - 1].value : null

  const restart = useMutation({
    mutationFn: () => frameworkApi.restart(item.key),
    onSuccess: () => {
      setMessage('')
      void queryClient.invalidateQueries({ queryKey: ['framework'] })
    },
    onError: (error) => setMessage(errorMessage(error)),
  })

  const confirmRestart = () => {
    const tip = `滚动重启「${item.name}」？\n\n` +
      (item.category === 'CORE'
        ? '这是平台核心组件，重启期间控制台或接口会短暂不可用。'
        : '滚动期间该组件不可用，正在使用它的业务会受影响。')
    if (window.confirm(tip)) {
      restart.mutate()
    }
  }

  const cpuValue = latest(cpuPoints)
  const memoryValue = latest(memoryPoints)

  return (
    <div className="space-y-2 border-t border-line bg-paper-3 px-3 py-2 text-[11px]">
      <div className="grid grid-cols-2 gap-2">
        <div>
          <div className="text-mute">CPU（1h）</div>
          <div className="mono text-[12px] text-ink-3">
            {cpuValue === null ? '—' : `${cpuValue.toFixed(2)} 核`}
          </div>
          <Sparkline data={cpuPoints.map((point) => point.value)} height={26} color="#5aa9c9" />
        </div>
        <div>
          <div className="text-mute">内存（1h）</div>
          <div className="mono text-[12px] text-ink-3">
            {memoryValue === null ? '—' : `${memoryValue.toFixed(0)} MiB`}
          </div>
          <Sparkline data={memoryPoints.map((point) => point.value)} height={26} color="#7ec699" />
        </div>
      </div>

      <Row label="镜像" value={item.image || '—'} mono />
      <Row label="类型" value={`${item.kind} · ${item.namespace}/${item.resource}`} mono />
      {item.clusterIp && <Row label="集群 IP" value={item.clusterIp} mono />}
      {item.createdAt && <Row label="创建" value={formatDate(item.createdAt)} mono />}

      <div>
        <div className="mb-1 flex items-center justify-between">
          <span className="text-mute">容器实例</span>
          <Button
            size="sm"
            variant="ghost"
            loading={restart.isPending}
            onClick={confirmRestart}
            disabled={item.status === 'MISSING'}
          >
            <RotateCcw size={11} /> 重启
          </Button>
        </div>
        {item.pods.length === 0 ? (
          <div className="text-mute">没有匹配的 Pod</div>
        ) : (
          <div className="space-y-1">
            {item.pods.map((pod) => (
              <div key={pod.name} className="flex items-center justify-between gap-2">
                <span className="mono min-w-0 flex-1 truncate text-ink-3" title={pod.name}>
                  {pod.name}
                </span>
                <span className="flex flex-none items-center gap-1">
                  <StatusDot tone={pod.ready ? 'ok' : 'warn'} />
                  <span className="text-mute">{pod.phase || '—'}</span>
                  {pod.restarts > 0 && <span className="text-[#e0a06b]">重启 {pod.restarts}</span>}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {message && <div className="text-[#e08b8b]">{message}</div>}
    </div>
  )
}

/** 一小时区间的曲线；30 秒刷新足够看出趋势，不必更高频。 */
function useRange(expression: string, step: number, enabled: boolean) {
  return useQuery({
    queryKey: ['observability', 'range', expression, step],
    queryFn: () => observabilityApi.queryRange(expression, step),
    enabled,
    refetchInterval: 30_000,
  })
}
