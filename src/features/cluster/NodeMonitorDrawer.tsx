import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Activity, Cpu, HardDrive, MemoryStick } from 'lucide-react'
import { Button, Drawer, KV, SectionTitle, StatusDot } from '@/components/ui'
import { AreaTrend, Sparkline } from '@/components/charts'
import { errorMessage } from '@/shared/api/http'
import { observabilityApi, type QueryResult } from '@/features/observability/api'
import type { NodeView } from './api'

/**
 * 节点监控抽屉。
 *
 * <p><b>为什么用 query-range 而不是前端采样</b>：趋势图的点在服务端一次算完，
 * 前端不需要「打开后等一分钟才有曲线」。Prometheus 里本来就有历史数据，
 * 拿它比在浏览器里攒点准得多，也不受页面停留时间影响。</p>
 *
 * <p><b>指标按 {@code node} 标签过滤</b>：node-exporter 的每条序列都带
 * {@code node="k8s-master"}（kube-prometheus 的 relabel 结果），
 * 比用 {@code instance="IP:9100"} 稳——IP 变了曲线就断，节点名不会。</p>
 *
 * <p><b>磁盘只看根挂载点</b>：{@code mountpoint="/"}。把所有挂载点加起来会重复计算
 * （overlay、tmpfs 都算进去），得到的是一个没有意义的百分比。</p>
 *
 * @author lyra-cloud
 */



export function NodeMonitorDrawer({
  node,
  open,
  onOpenChange,
}: {
  node: NodeView | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [range, setRange] = useState<'1h' | '6h' | '24h'>('1h')
  const step = range === '1h' ? 60 : range === '6h' ? 300 : 900
  const enabled = open && !!node

  const name = node?.name ?? ''
  const selector = `node="${name}"`

  const cpu = useRange(`100 - (avg(rate(node_cpu_seconds_total{mode="idle",${selector}}[5m])) * 100)`, step, enabled)
  const memory = useRange(
    `100 * (1 - sum(node_memory_MemAvailable_bytes{${selector}}) / sum(node_memory_MemTotal_bytes{${selector}}))`,
    step,
    enabled,
  )
  const disk = useRange(
    `100 * (1 - sum(node_filesystem_avail_bytes{${selector},mountpoint="/"}) / sum(node_filesystem_size_bytes{${selector},mountpoint="/"}))`,
    step,
    enabled,
  )
  const load = useRange(`node_load1{${selector}}`, step, enabled)

  const error = cpu.error || memory.error || disk.error || load.error

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title={name}
      kicker="节点监控"
      description={node ? `${node.roles.join(' / ') || 'worker'} · ${node.internalIp}` : undefined}
      width={880}
      actions={
        <div className="flex items-center gap-1">
          {(['1h', '6h', '24h'] as const).map((item) => (
            <Button
              key={item}
              size="sm"
              variant={range === item ? 'primary' : 'ghost'}
              onClick={() => setRange(item)}
            >
              {item}
            </Button>
          ))}
        </div>
      }
    >
      {error && (
        <div className="mb-3 border border-[#7a3b3b] bg-[#2a1414] px-3 py-2 text-[12px] text-[#e08b8b]">
          {errorMessage(error)}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <MetricCard
          icon={<Cpu size={14} />}
          label="CPU 使用率"
          unit="%"
          series={cpu.data}
          color="var(--color-signal, #52a8ff)"
        />
        <MetricCard
          icon={<MemoryStick size={14} />}
          label="内存使用率"
          unit="%"
          series={memory.data}
          color="#7ec699"
        />
        <MetricCard
          icon={<HardDrive size={14} />}
          label="根分区使用率"
          unit="%"
          series={disk.data}
          color="#e2c08d"
        />
        <MetricCard
          icon={<Activity size={14} />}
          label="1 分钟负载"
          unit=""
          series={load.data}
          color="#c9a0dc"
          decimals={2}
        />
      </div>

      <div className="mt-4">
        <SectionTitle extra={<span className="text-[11px] text-mute">最近 {range}</span>}>
          利用率趋势
        </SectionTitle>
        <div className="mt-2">
          <AreaTrend
            height={220}
            unit="%"
            yMax={100}
            valueDecimals={1}
            // 标签放左侧：抽屉右侧贴边，右轴刻度会被裁掉
            yAxisSide="left"
            series={[
              { name: 'CPU', points: toTrend(cpu.data), color: 'var(--color-signal, #52a8ff)' },
              { name: '内存', points: toTrend(memory.data), color: '#7ec699' },
              { name: '磁盘', points: toTrend(disk.data), color: '#e2c08d' },
            ]}
          />
        </div>
      </div>

      {node && (
        <div className="mt-4">
          <SectionTitle>节点信息</SectionTitle>
          <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-2.5">
            <KV
              k="状态"
              v={
                <span className="inline-flex items-center gap-1.5">
                  <StatusDot tone={node.ready ? 'ok' : 'bad'} />
                  {node.ready ? 'Ready' : 'NotReady'}
                  {node.unschedulable && <span className="text-[11px] text-mute">· 已封锁调度</span>}
                </span>
              }
            />
            <KV k="角色" v={node.roles.join(', ') || 'worker'} />
            <KV k="内网 IP" v={node.internalIp || '—'} />
            <KV k="kubelet" v={node.kubeletVersion || '—'} />
            <KV k="CPU 容量" v={`${(node.cpuMilli / 1000).toFixed(0)} 核`} />
            <KV k="内存容量" v={`${(node.memoryMiB / 1024).toFixed(1)} GiB`} />
            <KV k="Pod 数" v={`${node.podCount} / ${node.podCapacity}`} />
            <KV k="创建时间" v={node.createdAt ? new Date(node.createdAt).toLocaleString() : '—'} />
          </div>
        </div>
      )}
    </Drawer>
  )
}

/** 每个指标卡显示当前值与区间内的迷你曲线。 */
function MetricCard({
  icon,
  label,
  unit,
  series,
  color,
  decimals = 1,
}: {
  icon: React.ReactNode
  label: string
  unit: string
  series: QueryResult | undefined
  color: string
  decimals?: number
}) {
  const points = series?.series?.[0]?.points ?? []
  const latest = points.length ? points[points.length - 1].value : null
  return (
    <div className="border border-line bg-paper-3 px-3 py-2.5">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-[11px] text-mute">
          {icon}
          {label}
        </span>
        <span className="num text-[18px] text-ink">
          {latest === null ? '—' : latest.toFixed(decimals)}
          <span className="ml-0.5 text-[11px] text-mute">{unit}</span>
        </span>
      </div>
      <div className="mt-1.5">
        <Sparkline data={points.map((point) => point.value)} width={300} height={36} color={color} />
      </div>
    </div>
  )
}

function useRange(expression: string, step: number, enabled: boolean) {
  return useQuery({
    queryKey: ['observability', 'range', expression, step],
    queryFn: () => observabilityApi.queryRange(expression, step),
    enabled,
    // 历史区间不需要高频刷新；30 秒足够看出「正在难受」的趋势
    refetchInterval: 30_000,
  })
}

/** 把 Prometheus 返回的时间戳（秒）转成 AreaTrend 需要的标签。 */
function toTrend(result: QueryResult | undefined) {
  const points = result?.series?.[0]?.points ?? []
  return points.map((point) => {
    const time = new Date(point.timestamp * 1000)
    return {
      label: `${String(time.getHours()).padStart(2, '0')}:${String(time.getMinutes()).padStart(2, '0')}`,
      value: point.value,
      tip: time.toLocaleString(),
    }
  })
}
