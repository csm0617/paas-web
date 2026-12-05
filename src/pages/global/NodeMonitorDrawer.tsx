import { RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { api, errorMessage } from '@/lib/api'
import { formatNumber, nodeCapacityCpu, nodeCapacityMemMiB } from '@/lib/format'
import type { NodesResponse } from '@/types'
import { toast } from '@/stores/toast'
import { Button, Modal, useConfirm } from '@/components/ui'
import { AreaTrend } from '@/components/charts'
import { DateTimeRangePicker } from '@/components/DateTimeRangePicker'
import { cn } from '@/lib/utils'

const MONITOR_RANGES = [
  { key: 'ONE_HOURS', label: '最近1小时' },
  { key: 'SIX_HOURS', label: '最近6小时' },
  { key: 'TWENTY_FOUR_HOURS', label: '最近24小时' },
  { key: 'SEVEN_DAY', label: '最近7天' },
  { key: 'THIRTY_DAY', label: '最近30天' },
] as const

type MonitorRange = (typeof MONITOR_RANGES)[number]['key']

interface MonitorPoint {
  timestamp?: string
  floatValue?: string | null
}

interface MonitorSeries {
  metrics?: MonitorPoint[]
}

interface NodeMonitorData {
  cpu?: MonitorSeries
  memory?: MonitorSeries
  inboundNetwork?: MonitorSeries
  outboundNetwork?: MonitorSeries
  diskReadIo?: MonitorSeries
  diskWriteIo?: MonitorSeries
  currEstab?: MonitorSeries
  tcpTimeouts?: MonitorSeries
  activeOpens?: MonitorSeries
  passiveOpens?: MonitorSeries
}

function monitorTimeSpan(series: MonitorSeries | undefined) {
  let min = Infinity
  let max = -Infinity
  ;(series?.metrics ?? []).forEach((point) => {
    const time = point.timestamp ? new Date(point.timestamp).getTime() : Number.NaN
    if (!Number.isFinite(time)) return
    if (time < min) min = time
    if (time > max) max = time
  })
  return Number.isFinite(min) && Number.isFinite(max) ? max - min : 0
}

function monitorPointLabel(timestamp: string | undefined, span: number) {
  const date = timestamp ? new Date(timestamp) : null
  if (!date || Number.isNaN(date.getTime())) return { label: '', tip: '' }
  const pad = (n: number) => String(n).padStart(2, '0')
  const mmdd = `${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  const hhmm = `${pad(date.getHours())}:${pad(date.getMinutes())}`
  const label = span >= 7 * 86_400_000 ? mmdd : span >= 86_400_000 ? `${mmdd} ${hhmm}` : hhmm
  const tip = `${date.getFullYear()}-${mmdd} ${hhmm}:${pad(date.getSeconds())}`
  return { label, tip }
}

function monitorTrend(series: MonitorSeries | undefined, factor = 1) {
  const span = monitorTimeSpan(series)
  return (series?.metrics ?? [])
    .filter(
      (point) =>
        point.floatValue !== null && point.floatValue !== undefined && Number.isFinite(Number(point.floatValue)),
    )
    .map((point) => ({
      ...monitorPointLabel(point.timestamp, span),
      value: Number(point.floatValue) * factor,
    }))
}

/** 节点监控抽屉：系统概览与主机服务共用，点击「监控」在当前页直接打开。 */
export function NodeMonitorDrawer({
  open,
  onOpenChange,
  nodeName,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  nodeName: string
}) {
  const confirm = useConfirm()
  const [monitorRange, setMonitorRange] = useState<MonitorRange>('ONE_HOURS')
  const [monitorCustom, setMonitorCustom] = useState(false)
  const [monitorStart, setMonitorStart] = useState('')
  const [monitorEnd, setMonitorEnd] = useState('')
  const [etcdChoice, setEtcdChoice] = useState('')

  useEffect(() => {
    if (!open) return
    setEtcdChoice('')
    setMonitorRange('ONE_HOURS')
    setMonitorCustom(false)
    setMonitorStart('')
    setMonitorEnd('')
  }, [open, nodeName])

  const nodeMonitorQuery = useQuery({
    queryKey: ['node-monitor', nodeName, monitorCustom ? `${monitorStart}~${monitorEnd}` : monitorRange],
    queryFn: () =>
      api.get<NodeMonitorData>(
        '/v1/pub/nodeMonitor',
        monitorCustom
          ? {
              name: nodeName,
              queryTimeType: false,
              start: monitorStart ? new Date(monitorStart).toISOString() : undefined,
              end: monitorEnd ? new Date(monitorEnd).toISOString() : undefined,
            }
          : {
              name: nodeName,
              queryTimeType: true,
              timeType: monitorRange,
            },
      ),
    enabled: open && !!nodeName && (!monitorCustom || (!!monitorStart && !!monitorEnd)),
  })
  const nodeUsageQuery = useQuery({
    queryKey: ['node-usage', nodeName],
    queryFn: () =>
      api.get<{ diskUsage?: Array<{ name: string; data: number }> }>('/v1/pub/nodeUsage', { nodeName }),
    enabled: open && !!nodeName,
  })
  const nodeDiskQuery = useQuery({
    queryKey: ['node-disk', nodeName],
    queryFn: () => api.get<Array<{ name: string; size: number }>>('/v1/pub/nodeDisk', { nodeName }),
    enabled: open && !!nodeName,
  })
  const nodePortQuery = useQuery({
    queryKey: ['node-ports', nodeName],
    queryFn: () => api.get<Array<{ name: string; port: number }>>('/v1/pub/nodePortUsed', { nodeName }),
    enabled: open && !!nodeName,
  })
  const etcdQuery = useQuery({
    queryKey: ['etcd-nodes'],
    queryFn: () => api.get<Array<{ hostname?: string; host?: string }>>('/v1/pub/etcd_label/check'),
    enabled: open,
  })
  const nodesQuery = useQuery({
    queryKey: ['nodes'],
    queryFn: () => api.get<NodesResponse>('/cloud/nodes'),
    enabled: open,
  })
  const unifyEtcdMutation = useMutation({
    mutationFn: (ip: string) => api.post('/v1/pub/unify/etcd', undefined, { etcdNodeIp: ip }),
    onSuccess: () => {
      toast.success('etcd 节点已统一')
      etcdQuery.refetch()
    },
    onError: (error) => toast.error('统一失败', errorMessage(error)),
  })

  const nodeUsage = nodeUsageQuery.data?.diskUsage?.find((item) => item.name === nodeName)?.data ?? 0
  const nodeDiskSize = nodeDiskQuery.data?.find((item) => item.name === nodeName)?.size ?? 0
  const usedPorts = nodePortQuery.data ?? []
  const etcdNodes = etcdQuery.data ?? []
  const node = (nodesQuery.data?.nodes?.nodes ?? []).find((item) => item.objectMeta.name === nodeName)
  // 节点算力/内存总量，用于 CPU、内存用量的占比
  const cpuCapacity = nodeCapacityCpu(node) * 1000
  const memoryCapacity = nodeCapacityMemMiB(node)

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={nodeName ? `监控：${nodeName}` : '监控'}
      titleAlign="center"
      width={800}
      headerStyle={{ background: 'var(--color-head)', borderBottomColor: 'var(--color-line)' }}
      bodyStyle={{ padding: 20 }}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center">
          <button
            onClick={() => {
              setMonitorCustom(true)
              setMonitorStart('')
              setMonitorEnd('')
            }}
            className={cn(
              'inline-flex h-7 items-center border px-3 text-[14px] transition-colors',
              monitorCustom ? 'border-signal bg-[#1670c2] text-white' : 'border-[#2f6fa8] text-ink-3 hover:text-ink',
            )}
          >
            自定义日期
          </button>
          {MONITOR_RANGES.map((item) => (
            <button
              key={item.key}
              onClick={() => {
                setMonitorCustom(false)
                setMonitorRange(item.key)
              }}
              className={cn(
                '-ml-px inline-flex h-7 items-center border px-3 text-[14px] transition-colors',
                !monitorCustom && monitorRange === item.key
                  ? 'border-signal bg-[#1670c2] text-white'
                  : 'border-[#2f6fa8] text-ink-3 hover:text-ink',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
        {monitorCustom && (
          <DateTimeRangePicker
            start={monitorStart}
            end={monitorEnd}
            className="w-[380px]"
            onChange={(start, end) => {
              setMonitorStart(start)
              setMonitorEnd(end)
            }}
          />
        )}
        {monitorCustom && (!monitorStart || !monitorEnd) ? (
          <div className="py-10 text-center text-[12px] text-mute">请选择起止时间</div>
        ) : (
        <div className="space-y-4">
          <div className="border border-line p-3">
            <div className="label mb-2">CPU 使用率</div>
            <AreaTrend
              series={[
                {
                  name: nodeName || 'CPU',
                  points: monitorTrend(nodeMonitorQuery.data?.cpu, 1000),
                  color: 'var(--color-signal)',
                  percentBase: cpuCapacity || undefined,
                },
              ]}
              unit="m"
              height={170}
            />
          </div>
          <div className="border border-line p-3">
            <div className="label mb-2">内存使用</div>
            <AreaTrend
              series={[
                {
                  name: nodeName || 'MEMORY',
                  points: monitorTrend(nodeMonitorQuery.data?.memory, 1 / 1024 / 1024),
                  color: 'var(--color-ink)',
                  percentBase: memoryCapacity || undefined,
                },
              ]}
              unit="MB"
              height={170}
            />
          </div>
          <div className="border border-line p-3">
            <div className="label mb-2">网络吞吐</div>
            <AreaTrend
              series={[
                {
                  name: `${nodeName ? `${nodeName}-` : ''}入站`,
                  points: monitorTrend(nodeMonitorQuery.data?.inboundNetwork, 1 / 1024),
                  color: 'var(--color-ok)',
                },
                {
                  name: `${nodeName ? `${nodeName}-` : ''}出站`,
                  points: monitorTrend(nodeMonitorQuery.data?.outboundNetwork, 1 / 1024),
                  color: 'var(--color-signal)',
                },
              ]}
              unit="KB/s"
              height={170}
            />
          </div>
          <div className="border border-line p-3">
            <div className="label mb-2">磁盘 IO</div>
            <AreaTrend
              series={[
                {
                  name: `${nodeName ? `${nodeName}-` : ''}读取`,
                  points: monitorTrend(nodeMonitorQuery.data?.diskReadIo, 1 / 1024),
                  color: 'var(--color-ok)',
                },
                {
                  name: `${nodeName ? `${nodeName}-` : ''}写入`,
                  points: monitorTrend(nodeMonitorQuery.data?.diskWriteIo, 1 / 1024),
                  color: 'var(--color-warn)',
                },
              ]}
              unit="KB/s"
              height={170}
            />
          </div>
          <div className="border border-line p-3">
            <div className="label mb-2">TCP 连接</div>
            <AreaTrend
              series={[
                {
                  name: 'currEstab',
                  points: monitorTrend(nodeMonitorQuery.data?.currEstab),
                  color: 'var(--color-signal)',
                  axis: 'right',
                },
                {
                  name: 'tcpTimeouts',
                  points: monitorTrend(nodeMonitorQuery.data?.tcpTimeouts),
                  color: 'var(--color-ok)',
                  axis: 'right',
                },
                {
                  name: 'activeOpens',
                  points: monitorTrend(nodeMonitorQuery.data?.activeOpens),
                  color: 'var(--color-warn)',
                },
                {
                  name: 'passiveOpens',
                  points: monitorTrend(nodeMonitorQuery.data?.passiveOpens),
                  color: 'var(--color-danger)',
                },
              ]}
              height={170}
            />
          </div>
        </div>
        )}
        <div className="border border-line p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="label">磁盘使用率</span>
            <span className="mono text-[12px] text-ink">{formatNumber(nodeUsage, 1)}%</span>
          </div>
          <div className="h-[4px] bg-paper-2">
            <div
              className={cn('h-full', nodeUsage > 85 ? 'bg-warn' : 'bg-signal')}
              style={{ width: `${Math.min(nodeUsage, 100)}%` }}
            />
          </div>
          <div className="mono mt-2 flex justify-between text-[12px] tracking-wider text-mute">
            <span>DISK {formatNumber(nodeDiskSize / 1024 / 1024 / 1024, 1)} GiB</span>
            <span>USED {formatNumber((nodeDiskSize * nodeUsage) / 100 / 1024 / 1024 / 1024, 1)} GiB</span>
          </div>
        </div>
        <div className="border border-line p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="label">已占用 NodePort</span>
            <span className="mono text-[12px] text-mute">{usedPorts.length} PORTS</span>
          </div>
          <div className="flex max-h-[92px] flex-wrap gap-1.5 overflow-y-auto">
            {usedPorts.map((item) => (
              <span
                key={`${item.name}-${item.port}`}
                className="inline-flex h-5 items-center rounded-[2px] border border-[#2b6ea8] bg-[#12354f] px-1.5 font-mono text-[12px] text-[#7cc4ff]"
              >
                {item.port} · {item.name}
              </span>
            ))}
            {usedPorts.length === 0 && <span className="text-[12px] text-mute">暂无 NodePort 占用</span>}
          </div>
        </div>
        <div className="border border-line p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="label">etcd 节点</span>
            <Button size="sm" loading={etcdQuery.isFetching} onClick={() => etcdQuery.refetch()}>
              <RefreshCw size={10} /> 刷新
            </Button>
          </div>
          <div className="space-y-2">
            {etcdNodes.map((item) => (
              <label
                key={`${item.hostname}-${item.host}`}
                className="flex cursor-pointer items-center gap-2 border border-line px-3 py-2"
              >
                <input
                  type="radio"
                  name="etcd-node"
                  className="accent-[var(--color-signal)]"
                  checked={etcdChoice === item.host}
                  onChange={() => setEtcdChoice(item.host || '')}
                />
                <span className="mono flex-1 text-[12px] text-ink">{item.hostname || item.host || '—'}</span>
                <span className="mono text-[12px] text-mute">{item.host}</span>
              </label>
            ))}
            {etcdNodes.length === 0 && (
              <div className="py-3 text-[12px] text-mute">
                {etcdQuery.isLoading ? '正在检测 etcd 标签节点…' : '未检测到 etcd 标签节点'}
              </div>
            )}
          </div>
          <div className="mt-3 flex items-center justify-between gap-3 border border-line bg-paper-2/40 px-3 py-2">
            <span className="text-[12px] leading-relaxed text-mute">
              多节点均带 etcd 标签时，需选择一个节点作为统一入口。
            </span>
            <Button
              size="sm"
              variant="primary"
              disabled={!etcdChoice || etcdNodes.length < 2}
              loading={unifyEtcdMutation.isPending}
              onClick={async () => {
                const ok = await confirm({
                  title: `统一 etcd 节点到 ${etcdChoice}？`,
                  description: '统一后集群 etcd 访问将指向该节点，请确认节点健康且网络可达。',
                  confirmText: '统一节点',
                  danger: true,
                })
                if (ok) unifyEtcdMutation.mutate(etcdChoice)
              }}
            >
              统一节点
            </Button>
          </div>
        </div>
        {nodeMonitorQuery.isLoading && <div className="text-center text-[12px] text-mute">正在读取监控数据…</div>}
      </div>
    </Modal>
  )
}
