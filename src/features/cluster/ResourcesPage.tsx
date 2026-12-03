import { useQuery } from '@tanstack/react-query'
import { RefreshCw, Server } from 'lucide-react'
import { Button, EmptyState, PageHeader, Panel, Stat, StatusDot } from '@/components/ui'
import { errorMessage } from '@/shared/api/http'
import { clusterApi } from './api'
import { observabilityApi, type QueryResult } from '../observability/api'

/**
 * 资源总览。
 *
 * <p><b>与「集群概览」的分工</b>：概览回答「集群健不健康」（节点 Ready 与否、
 * 组件状态）；这里回答「资源还剩多少、哪台机器先撑不住」——所以按节点逐行铺开，
 * 而不是只给一个集群平均值。平均值是最容易骗人的指标：四台机器里一台 95%
 * 和四台都 24% 的平均值一样，但前者马上就要出问题。</p>
 *
 * <p><b>数据来源</b>：容量来自节点对象（权威），使用率来自 Prometheus
 * （实时）；两者合并展示。指标缺失时显示「—」，不显示 0。</p>
 *
 * @author lyra-cloud
 */

/** 三个使用率查询。按 node 聚合，避免一台机器多个核/多个挂载点算重。 */
const QUERIES = {
  cpu: '100 - (avg by (node) (rate(node_cpu_seconds_total{mode="idle"}[5m])) * 100)',
  memory: '(1 - node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes) * 100',
  disk: '(1 - (node_filesystem_avail_bytes{mountpoint="/"} / node_filesystem_size_bytes{mountpoint="/"})) * 100',
} as const

/** 把查询结果压成 node → 最新值。没有 node 标签的老环境退回 instance。 */
function toUsageMap(result?: QueryResult) {
  const map: Record<string, number> = {}
  result?.series.forEach((series) => {
    const key = series.labels.node ?? series.labels.instance ?? ''
    const last = series.points?.[series.points.length - 1]
    if (key && last && Number.isFinite(last.value)) {
      map[key] = last.value
    }
  })
  return map
}

function formatCores(milli: number) {
  return milli >= 1000 ? `${(milli / 1000).toFixed(milli % 1000 === 0 ? 0 : 1)} 核` : `${milli}m`
}

function formatGiB(mib: number) {
  return `${(mib / 1024).toFixed(1)} GiB`
}

export default function ResourcesPage() {
  const nodes = useQuery({
    queryKey: ['cluster', 'nodes'],
    queryFn: () => clusterApi.nodes(),
    refetchInterval: 30_000,
  })

  const cpu = useQuery({
    queryKey: ['observability', 'query', QUERIES.cpu],
    queryFn: () => observabilityApi.query(QUERIES.cpu),
    refetchInterval: 30_000,
  })
  const memory = useQuery({
    queryKey: ['observability', 'query', QUERIES.memory],
    queryFn: () => observabilityApi.query(QUERIES.memory),
    refetchInterval: 30_000,
  })
  const disk = useQuery({
    queryKey: ['observability', 'query', QUERIES.disk],
    queryFn: () => observabilityApi.query(QUERIES.disk),
    refetchInterval: 30_000,
  })

  const list = nodes.data ?? []
  const cpuMap = toUsageMap(cpu.data)
  const memoryMap = toUsageMap(memory.data)
  const diskMap = toUsageMap(disk.data)

  const totalCpuMilli = list.reduce((sum, node) => sum + node.cpuMilli, 0)
  const totalMemoryMiB = list.reduce((sum, node) => sum + node.memoryMiB, 0)
  const totalPods = list.reduce((sum, node) => sum + node.podCount, 0)
  const totalPodCapacity = list.reduce((sum, node) => sum + node.podCapacity, 0)
  const readyNodes = list.filter((node) => node.ready).length

  const refreshing = nodes.isFetching || cpu.isFetching || memory.isFetching || disk.isFetching
  const refreshAll = () => {
    void nodes.refetch()
    void cpu.refetch()
    void memory.refetch()
    void disk.refetch()
  }

  const error = nodes.error ?? cpu.error ?? memory.error ?? disk.error

  return (
    <div className="p-5">
      <PageHeader
        title="资源总览"
        description="按节点看容量与实时使用率，找出最先撑不住的那台"
        actions={
          <Button size="sm" onClick={refreshAll} loading={refreshing}>
            <RefreshCw size={13} /> 刷新
          </Button>
        }
      />

      {error && (
        <div className="mt-3 border border-[#7a3b3b] bg-[#2a1414] px-3 py-2 text-[12px] text-[#e08b8b]">
          {errorMessage(error)}
        </div>
      )}

      <div className="mt-4 grid grid-cols-4 gap-3">
        <Stat
          className="bg-paper"
          label="节点"
          value={`${readyNodes}/${list.length}`}
          hint="就绪 / 总数"
        />
        <Stat
          className="bg-paper"
          label="CPU 总容量"
          value={totalCpuMilli > 0 ? formatCores(totalCpuMilli) : '—'}
          hint={`${list.length} 台合计`}
        />
        <Stat
          className="bg-paper"
          label="内存总容量"
          value={totalMemoryMiB > 0 ? formatGiB(totalMemoryMiB) : '—'}
          hint={`${list.length} 台合计`}
        />
        <Stat
          className="bg-paper"
          label="Pod 占用"
          value={totalPodCapacity > 0 ? `${totalPods}/${totalPodCapacity}` : '—'}
          hint="已用 / 可调度上限"
          accent={totalPodCapacity > 0 && totalPods / totalPodCapacity > 0.85}
        />
      </div>

      <Panel className="mt-4" bodyClassName="p-0">
        {list.length === 0 && !nodes.isLoading ? (
          <EmptyState
            icon={<Server size={20} strokeWidth={1.2} />}
            title="没有节点"
            description="集群尚未注册节点，或当前账号无权读取"
          />
        ) : (
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-line text-left text-[11px] uppercase tracking-wider text-mute">
                <th className="px-4 py-2.5 font-medium">节点</th>
                <th className="px-4 py-2.5 font-medium">CPU 使用</th>
                <th className="px-4 py-2.5 font-medium">内存使用</th>
                <th className="px-4 py-2.5 font-medium">根分区</th>
                <th className="px-4 py-2.5 text-right font-medium">Pod</th>
                <th className="px-4 py-2.5 font-medium">容量</th>
              </tr>
            </thead>
            <tbody>
              {list.map((node) => (
                <tr key={node.name} className="border-b border-line/60 last:border-0 hover:bg-paper-2">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      <StatusDot tone={node.ready ? 'ok' : 'bad'} />
                      <span className="mono text-ink">{node.name}</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-mute">
                      {node.roles.join(', ') || 'worker'}
                      {node.unschedulable && (
                        <span className="ml-1.5 text-[#e0a06b]">已封锁</span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <UsageCell value={cpuMap[node.name]} />
                  </td>
                  <td className="px-4 py-3">
                    <UsageCell value={memoryMap[node.name]} />
                  </td>
                  <td className="px-4 py-3">
                    <UsageCell value={diskMap[node.name]} />
                  </td>
                  <td className="num px-4 py-3 text-right text-ink-3">
                    {node.podCount}/{node.podCapacity}
                  </td>
                  <td className="mono px-4 py-3 text-[12px] text-mute">
                    {formatCores(node.cpuMilli)} · {formatGiB(node.memoryMiB)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>

      <p className="mt-3 text-[11px] leading-relaxed text-mute">
        CPU / 内存 / 磁盘使用率来自 Prometheus 的 node-exporter；指标缺失时显示「—」，
        通常表示该节点没有采集目标。磁盘只统计根分区，避免把 overlay、tmpfs 重复计入。
      </p>
    </div>
  )
}

/** 使用率单元格：数值 + 细进度条。超过 85% 标红，80~85% 标黄。 */
function UsageCell({ value }: { value?: number }) {
  if (value === undefined || !Number.isFinite(value)) {
    return <span className="text-[12px] text-mute">—</span>
  }
  const pct = Math.max(0, Math.min(100, value))
  const tone = pct >= 85 ? '#e08b8b' : pct >= 80 ? '#e0a06b' : '#5aa9c9'
  return (
    <div className="w-[120px]">
      <div className="mono mb-1 text-[12px] text-ink-3">{pct.toFixed(1)}%</div>
      <div className="h-[3px] w-full bg-paper-3">
        <div
          className="h-full transition-all"
          style={{ width: `${pct}%`, backgroundColor: tone }}
        />
      </div>
    </div>
  )
}
