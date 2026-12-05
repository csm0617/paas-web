import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Settings, Trash2 } from 'lucide-react'
import { useId, useMemo, useState, type ReactNode } from 'react'
import { api, errorMessage } from '@/lib/api'
import { formatNumber } from '@/lib/format'
import type { ClusterSummary } from '@/types'
import { AreaTrend, type TrendPoint } from '@/components/charts'
import { DateTimeRangePicker } from '@/components/DateTimeRangePicker'
import { DonutChart } from '@/components/DonutChart'
import { Button, FormRow, Input, Modal } from '@/components/ui'
import { toast } from '@/stores/toast'
import { cn } from '@/lib/utils'

interface MetricPoint {
  timestamp: string
  value: string
  floatValue: string
}

interface ApiServerData {
  name?: string
  requestRate?: MetricPoint[]
  requestDelay?: {
    delayAvg?: MetricPoint[]
    delayGet?: MetricPoint[]
    delayPost?: MetricPoint[]
    delayPut?: MetricPoint[]
    delayDelete?: MetricPoint[]
  }
}

interface EtcdData {
  name?: string
  raft?: { applied?: MetricPoint[]; commit?: MetricPoint[]; failed?: MetricPoint[]; pending?: MetricPoint[] }
  db?: MetricPoint[]
  clientNetwork?: { networkOut?: MetricPoint[]; networkIn?: MetricPoint[] }
}

interface LokiInfo {
  totalMemory?: number
  logMaxMemory?: number
  logDeleteLastTime?: number
  logRetainDay?: number
  logRetainMaxDay?: number
  logMaxMemoryStatus?: string
  logRetainDayStatus?: string
}

function toLocalInput(date: Date) {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

const RANGES = [
  { key: '1h', label: '最近1小时', hours: 1 },
  { key: '6h', label: '最近6小时', hours: 6 },
  { key: '24h', label: '最近24小时', hours: 24 },
  { key: '7d', label: '最近7天', hours: 168 },
  { key: '30d', label: '最近30天', hours: 720 },
] as const

type RangeKey = (typeof RANGES)[number]['key']

/** 厂商约定：自定义时间段使用 queryTimeType=false + start/end */
function buildRangeQuery(range: RangeKey, customStart: string, customEnd: string) {
  if (customStart && customEnd) {
    return {
      queryTimeType: false,
      start: new Date(customStart.replace(' ', 'T')).toISOString(),
      end: new Date(customEnd.replace(' ', 'T')).toISOString(),
    }
  }
  const hours = RANGES.find((item) => item.key === range)?.hours ?? 1
  const end = new Date()
  const start = new Date(end.getTime() - hours * 3_600_000)
  return { queryTimeType: false, start: start.toISOString(), end: end.toISOString() }
}

const C = {
  blue: '#5470c6',
  green: '#91cc75',
  gold: '#faad14',
  red: '#ee6666',
  liquid: '#56c322',
  liquidBack: '#52c41a',
  accent: '#177ddc',
}

function toSeries(points: MetricPoint[] | undefined): TrendPoint[] {
  return (points ?? []).map((point) => {
    const date = new Date(point.timestamp)
    const time = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}:${String(
      date.getSeconds(),
    ).padStart(2, '0')}`
    const label = Number.isNaN(date.getTime())
      ? point.timestamp
      : `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ${time}`
    const tip = Number.isNaN(date.getTime())
      ? point.timestamp
      : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ${time}`
    return { label, tip, value: Number(point.floatValue ?? point.value ?? 0) }
  })
}

/* ------------------------------------------------------------------ */
/* 水位环形图（与驾驶舱一致的波浪，液面超过中心后文字转为白色）          */
/* ------------------------------------------------------------------ */
function LiquidGauge({ value, size = 126 }: { value: number; size?: number }) {
  // 外圈 4px、与液面留 3px 间隙，百分比文字约 20px，均按厂商 126px 表盘实测
  const baseId = useId().replace(/:/g, '')
  const ratio = Math.max(0, Math.min(1, value))
  const level = 96 - ratio * 92
  const start = -210
  const end = 310
  const surface: Array<[number, number]> = []
  for (let x = start; x <= end; x += 2) {
    surface.push([x, level + 6 * Math.sin((x / 70) * Math.PI * 2)])
  }
  const backSurface: Array<[number, number]> = []
  for (let x = start; x <= end; x += 2) {
    backSurface.push([x, level + 7 * Math.sin((x / 85) * Math.PI * 2 + Math.PI / 2)])
  }
  const backPath = `M ${start} 110${backSurface.map(([x, y]) => ` L ${x.toFixed(2)} ${y.toFixed(2)}`).join('')} L ${end} 110 Z`
  const liquidPath = `M ${start} 110${surface.map(([x, y]) => ` L ${x.toFixed(2)} ${y.toFixed(2)}`).join('')} L ${end} 110 Z`
  // 文字颜色：液面明显高于文字时白色，明显低于时绿色，波浪扫过文字时用描边保证可读
  const labelMode: 'white' | 'green' | 'outline' = ratio >= 0.57 ? 'white' : ratio > 0.33 ? 'outline' : 'green'
  return (
    <div className="relative flex-none" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="h-full w-full">
        <defs>
          <clipPath id={`${baseId}-circle`}>
            <circle cx="50" cy="50" r="43.5" />
          </clipPath>
        </defs>
        <circle cx="50" cy="50" r="48" fill="none" stroke={C.liquidBack} strokeWidth="3.2" />
        <circle cx="50" cy="50" r="43.5" fill="#d6e3f0" />
        <g clipPath={`url(#${baseId}-circle)`}>
          <path className="cockpit-wave-back" d={backPath} fill={C.liquidBack} />
          <path className="cockpit-wave-front" d={liquidPath} fill={C.liquid} />
        </g>
        <text
          x="50"
          y="52"
          textAnchor="middle"
          dominantBaseline="central"
          fontSize="16"
          fontWeight="600"
          fill={labelMode === 'green' ? C.liquid : '#ffffff'}
          stroke={labelMode === 'outline' ? '#2f7a12' : 'none'}
          strokeWidth={labelMode === 'outline' ? 1.2 : 0}
          paintOrder="stroke"
        >
          {formatNumber(ratio * 100, 2)}%
        </text>
      </svg>
    </div>
  )
}

function LegendItem({ color, children }: { color: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-[6px] text-[12px] leading-[22px] text-white">
      {/* 厂商图例：12px 圆角方块 + 白色文字 */}
      <span className="h-[12px] w-[12px] flex-none rounded-[2px]" style={{ background: color }} />
      <span className="whitespace-nowrap">{children}</span>
    </div>
  )
}

/** 厂商图标（ETCD / APIServer 页签使用同一套 sprite） */
const GAOP_ICONS = {
  etcd: [
    'M474.112 464a58.432 58.432 0 1 1-58.464-58.4 58.432 58.432 0 0 1 58.464 58.4zM549.632 464A58.432 58.432 0 1 0 608 405.632a58.432 58.432 0 0 0-58.368 58.368z',
    'M947.2 527.424a152.8 152.8 0 0 1-12.8 0.512 168.256 168.256 0 0 1-74.144-17.312 686.176 686.176 0 0 0 9.984-131.2 681.344 681.344 0 0 0-84.896-100.608 168.768 168.768 0 0 1 59.84-64l10.976-6.816-8.544-9.6a446.88 446.88 0 0 0-156.16-113.92l-11.872-5.184-3.008 12.544a168.16 168.16 0 0 1-42.336 76.8A678.4 678.4 0 0 0 512 118.208a679.04 679.04 0 0 0-122.144 50.304 168.128 168.128 0 0 1-42.208-76.8l-3.04-12.544-11.84 5.152A451.424 451.424 0 0 0 176.48 198.4l-8.576 9.6 10.944 6.72A168.448 168.448 0 0 1 238.56 278.4a684.288 684.288 0 0 0-84.736 100.224 686.624 686.624 0 0 0 9.6 132.096 167.904 167.904 0 0 1-73.6 17.12c-4.544 0-8.8-0.16-12.8-0.512L64 526.432l1.216 12.8A444.416 444.416 0 0 0 125.248 723.2l6.4 11.104 9.824-8.352a168.128 168.128 0 0 1 79.584-37.28 682.016 682.016 0 0 0 68.096 110.944 689.088 689.088 0 0 0 129.088 31.712 167.776 167.776 0 0 1-10.752 88.096l-4.896 11.936 12.608 2.784a451.392 451.392 0 0 0 96.8 10.656l96.672-10.72 12.608-2.784-4.928-11.968a168.224 168.224 0 0 1-10.72-88.128 688.16 688.16 0 0 0 128.576-31.648 682.88 682.88 0 0 0 68.192-111.04 168.896 168.896 0 0 1 80 37.312l9.824 8.32 6.4-11.104a442.784 442.784 0 0 0 60-183.808l1.216-12.8z m-297.152 157.152a521.12 521.12 0 0 1-276.832 0 536.384 536.384 0 0 1-59.264-124.8 530.08 530.08 0 0 1-24.96-136.96 527.488 527.488 0 0 1 100.32-95.52A534.176 534.176 0 0 1 512 260.672a536.352 536.352 0 0 1 122.144 66.4 530.56 530.56 0 0 1 100.768 96 531.2 531.2 0 0 1-25.216 136.352 534.688 534.688 0 0 1-59.488 125.12z',
  ],
  api: [
    'M917.7 148.8l-42.4-42.4c-1.6-1.6-3.6-2.3-5.7-2.3s-4.1 0.8-5.7 2.3l-76.1 76.1c-33.7-22.9-72.9-34.3-112.1-34.3-51.2 0-102.4 19.5-141.5 58.6L432.3 308.7c-3.1 3.1-3.1 8.2 0 11.3L704 591.7c1.6 1.6 3.6 2.3 5.7 2.3 2 0 4.1-0.8 5.7-2.3l101.9-101.9c68.9-69 77-175.7 24.3-253.5l76.1-76.1c3.1-3.2 3.1-8.3 0-11.4zM578.9 546.7c-3.1-3.1-8.2-3.1-11.3 0L501 613.3 410.7 523l66.7-66.7c3.1-3.1 3.1-8.2 0-11.3L441 408.6c-3.1-3.1-8.2-3.1-11.3 0L363 475.3l-43-43c-1.6-1.6-3.6-2.3-5.7-2.3-2 0-4.1 0.8-5.7 2.3L206.8 534.2c-68.9 68.9-77 175.7-24.3 253.5l-76.1 76.1c-3.1 3.1-3.1 8.2 0 11.3l42.4 42.4c1.6 1.6 3.6 2.3 5.7 2.3s4.1-0.8 5.7-2.3l76.1-76.1c33.7 22.9 72.9 34.3 112.1 34.3 51.2 0 102.4-19.5 141.5-58.6l101.9-101.9c3.1-3.1 3.1-8.2 0-11.3l-43-43 66.7-66.7c3.1-3.1 3.1-8.2 0-11.3l-36.6-36.2z',
  ],
} as const

function GaopIcon({ name }: { name: keyof typeof GAOP_ICONS }) {
  return (
    <svg viewBox="0 0 1024 1024" width="16" height="16" fill="currentColor" aria-hidden="true" focusable="false">
      {GAOP_ICONS[name].map((d) => (
        <path key={d.slice(0, 24)} d={d} />
      ))}
    </svg>
  )
}

function ChartLegend({
  series,
  hidden = [],
  onToggle,
}: {
  series: Array<{ name: string; color?: string }>
  hidden?: string[]
  onToggle?: (name: string) => void
}) {
  return (
    <div className="flex h-[26px] items-center justify-end gap-4 pr-[15px]">
      {series.map((item) => {
        const off = hidden.includes(item.name)
        return (
          <button
            key={item.name}
            type="button"
            onClick={() => onToggle?.(item.name)}
            className={cn(
              'flex items-center gap-[6px] text-[12px] leading-[22px] transition-colors',
              off ? 'text-[#5c6f8a]' : 'text-white',
            )}
          >
            <span
              className="h-[10px] w-[10px] flex-none rounded-full border border-white/40"
              style={{ background: off ? '#3b4661' : item.color ?? C.blue }}
            />
            <span className="whitespace-nowrap">{item.name}</span>
          </button>
        )
      })}
    </div>
  )
}

function SectionTitle({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex h-12 items-center pl-[15px] text-[18px] font-bold text-white/85', className)}>
      {children}
    </div>
  )
}

function CardTitle({
  title,
  suffix,
  icon,
  className,
}: {
  title: string
  suffix?: string
  icon?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex h-[22px] items-center gap-1.5 text-[12px] leading-[22px] text-[#c9d6e3]', className)}>
      <span className="truncate">{title}</span>
      {suffix && <span className="truncate text-[#8494a9]">{suffix}</span>}
      {icon && <span className="ml-auto flex flex-none items-center gap-[5px]">{icon}</span>}
    </div>
  )
}

function ChartBody({
  ring,
  legend,
  legendAt = 'bottom',
  ringFill = false,
}: {
  ring: ReactNode
  legend: ReactNode
  legendAt?: 'bottom' | 'center'
  ringFill?: boolean
}) {
  return (
    <div className="relative h-[180px]">
      {ringFill ? (
        <div className="absolute inset-0">{ring}</div>
      ) : (
        <div className="absolute left-[25%] top-1/2 -translate-x-1/2 -translate-y-1/2">{ring}</div>
      )}
      <div
        className={cn(
          'absolute left-[58%] flex flex-col',
          legendAt === 'bottom' ? 'bottom-[20px]' : 'top-[63%] -translate-y-1/2',
        )}
      >
        {legend}
      </div>
    </div>
  )
}

/** 第一行：标题 22 + 图表 180（卡片在 180 的行高内向上溢出，与厂商一致） */
function DonutCard({
  title,
  suffix,
  ring,
  legend,
}: {
  title: string
  suffix?: string
  ring: ReactNode
  legend: ReactNode
}) {
  return (
    <div className="relative h-[202px] min-w-0 after:pointer-events-none after:absolute after:right-0 after:top-0 after:h-[180px] after:border-r after:border-[#2a3a57] last:after:hidden">
      <CardTitle title={title} suffix={suffix} className="px-4" />
      <ChartBody ring={ring} legend={legend} ringFill />
    </div>
  )
}

/** 第二行：CPU/内存标题浮在图表上（卡片 180），日志卡片带 22px 标题行（卡片 202） */
function GaugeCard({
  title,
  suffix,
  icon,
  ring,
  legend,
  stacked = false,
}: {
  title: string
  suffix?: string
  icon?: ReactNode
  ring: ReactNode
  legend: ReactNode
  stacked?: boolean
}) {
  if (stacked) {
    return (
      <div className="relative h-[202px] min-w-0 after:pointer-events-none after:absolute after:right-0 after:top-0 after:h-[180px] after:border-r after:border-[#2a3a57] last:after:hidden">
        <CardTitle title={title} suffix={suffix} icon={icon} className="px-3" />
        <ChartBody ring={ring} legend={legend} ringFill />
      </div>
    )
  }
  return (
    <div className="relative h-[180px] min-w-0 after:pointer-events-none after:absolute after:right-0 after:top-0 after:h-[180px] after:border-r after:border-[#2a3a57] last:after:hidden">
      <CardTitle title={title} icon={icon} className="absolute inset-x-0 top-3 px-3" />
      <ChartBody ring={ring} legend={legend} legendAt="center" />
    </div>
  )
}

export default function ResourcesOverviewPage() {
  const queryClient = useQueryClient()
  // 与厂商一致：ETCD / APIServer 两处时间选择相互独立
  const [etcdRange, setEtcdRange] = useState<RangeKey>('1h')
  const [apiRange, setApiRange] = useState<RangeKey>('1h')
  const [etcdCustomStart, setEtcdCustomStart] = useState('')
  const [etcdCustomEnd, setEtcdCustomEnd] = useState('')
  const [apiCustomStart, setApiCustomStart] = useState('')
  const [apiCustomEnd, setApiCustomEnd] = useState('')
  const [etcdCustomOpen, setEtcdCustomOpen] = useState(false)
  const [apiCustomOpen, setApiCustomOpen] = useState(false)
  const [etcdTab, setEtcdTab] = useState<'raft' | 'db' | 'network'>('raft')
  const [apiTab, setApiTab] = useState<'rate' | 'delay'>('rate')
  // 图例点击隐藏对应曲线（与厂商 ECharts legend 一致）
  const [etcdHidden, setEtcdHidden] = useState<string[]>([])
  const [apiHidden, setApiHidden] = useState<string[]>([])
  // 日志卡片右上角三个按钮：设置内存告警值 / 设置保留时长 / 日志清理
  const [memoryOpen, setMemoryOpen] = useState(false)
  const [memoryValue, setMemoryValue] = useState('')
  const [daysOpen, setDaysOpen] = useState(false)
  const [daysValue, setDaysValue] = useState('')
  const [cleanOpen, setCleanOpen] = useState(false)
  const [cleanTime, setCleanTime] = useState('')
  const etcdRangeQuery = useMemo(
    () => buildRangeQuery(etcdRange, etcdCustomStart, etcdCustomEnd),
    [etcdRange, etcdCustomStart, etcdCustomEnd],
  )
  const apiRangeQuery = useMemo(
    () => buildRangeQuery(apiRange, apiCustomStart, apiCustomEnd),
    [apiRange, apiCustomStart, apiCustomEnd],
  )

  const summaryQuery = useQuery({
    queryKey: ['cluster-summary'],
    queryFn: () => api.get<ClusterSummary>('/cloud/summary', { query: JSON.stringify({ excludeTainted: false }) }),
    refetchInterval: 60_000,
  })
  const lokiQuery = useQuery({
    queryKey: ['loki-info'],
    queryFn: () => api.get<LokiInfo>('/loki/logs/getLogsAssertInfo'),
    refetchInterval: 60_000,
  })
  const apiServerQuery = useQuery({
    queryKey: ['dashboard-apiserver', apiRange, apiRangeQuery.start, apiRangeQuery.end],
    queryFn: () => api.get<ApiServerData>('/api/v2/dashboards/apiServer', apiRangeQuery),
    refetchInterval: 60_000,
  })
  const etcdQuery = useQuery({
    queryKey: ['dashboard-etcd', etcdRange, etcdRangeQuery.start, etcdRangeQuery.end],
    queryFn: () => api.get<EtcdData>('/api/v2/dashboards/etcd', etcdRangeQuery),
    refetchInterval: 60_000,
  })

  const staticInfo = summaryQuery.data?.static
  const useRate = summaryQuery.data?.dynamic?.useRate
  const resource = staticInfo?.resource
  const pods = staticInfo?.pod ?? {}
  const loki = lokiQuery.data

  const nodeRunning = staticInfo?.node?.nodeRunning ?? 0
  const nodeSum = staticInfo?.node?.nodeSum ?? 0
  const containers = pods.Running ?? 0
  const pending = pods.Pending ?? 0
  const failed = pods.Failed ?? 0
  const cpuAlloc = resource?.allocatedCPU ?? 0
  const cpuSum = resource?.cupSum ?? 0
  const memAlloc = resource ? resource.allocatedMemByKB / 1024 / 1024 : 0
  const memSum = resource ? resource.memSumByKB / 1024 / 1024 : 0
  const logUsed = loki?.totalMemory ?? 0
  const logTotal = loki?.logMaxMemory ?? 0
  const retainDay = loki?.logRetainDay ?? 0
  const retainMax = loki?.logRetainMaxDay ?? 0
  const logDeleteLastTime = loki?.logDeleteLastTime ?? 0

  const memoryMutation = useMutation({
    mutationFn: () => {
      const val = Number(memoryValue)
      if (!val || val <= 0) throw new Error('存储内存告警值需大于 0')
      return api.put('/loki/logs/setLogMaxMemory', undefined, { val })
    },
    onSuccess: () => {
      toast.success('设置成功')
      setMemoryOpen(false)
      queryClient.invalidateQueries({ queryKey: ['loki-info'] })
    },
    onError: (error) => toast.error('设置失败', errorMessage(error)),
  })
  const daysMutation = useMutation({
    mutationFn: () => {
      const day = Number(daysValue)
      if (!day || day <= 0) throw new Error('日志保留时长需大于 0')
      return api.put('/loki/logs/setLokiLogRetainMaxDay', undefined, { day })
    },
    onSuccess: () => {
      toast.success('设置成功')
      setDaysOpen(false)
      queryClient.invalidateQueries({ queryKey: ['loki-info'] })
    },
    onError: (error) => toast.error('设置失败', errorMessage(error)),
  })
  const cleanMutation = useMutation({
    mutationFn: () => {
      const ms = new Date(cleanTime).getTime()
      if (!cleanTime || Number.isNaN(ms)) throw new Error('请选择要清理的时间点')
      if (ms > Date.now()) throw new Error('清理时间不能晚于当前时间')
      const seconds = Math.floor(ms / 1000)
      if (logDeleteLastTime > 0 && seconds < logDeleteLastTime) throw new Error('清理时间不能早于上次清理时间')
      return api.del('/loki/logs/deleteLogs', undefined, { deleteTime: seconds })
    },
    onSuccess: () => {
      toast.success('日志清理任务已提交', '后台正在删除所选时间之前的日志')
      setCleanOpen(false)
      queryClient.invalidateQueries({ queryKey: ['loki-info'] })
    },
    onError: (error) => toast.error('提交失败', errorMessage(error)),
  })

  const apiServer = apiServerQuery.data
  const etcd = etcdQuery.data

  const rateSeries = toSeries(apiServer?.requestRate)
  // 与厂商一致：请求延迟展示 平均值 / GET / POST / PUT / DELETE 5 条线，单位毫秒
  const delaySeries = [
    { name: '平均值', points: toSeries(apiServer?.requestDelay?.delayAvg), color: C.blue },
    { name: 'GET', points: toSeries(apiServer?.requestDelay?.delayGet), color: C.green },
    { name: 'POST', points: toSeries(apiServer?.requestDelay?.delayPost), color: '#fac858' },
    { name: 'PUT', points: toSeries(apiServer?.requestDelay?.delayPut), color: C.red },
    { name: 'DELETE', points: toSeries(apiServer?.requestDelay?.delayDelete), color: '#73c0de' },
  ].map((series) => ({
    ...series,
    points: series.points.map((point) => ({ ...point, value: point.value * 1000 })),
  }))
  const activeApiSeries =
    apiTab === 'rate' ? [{ name: '请求速率', points: rateSeries, color: C.blue }] : delaySeries
  const dbSeries = toSeries(etcd?.db).map((point) => ({ ...point, value: point.value / 1024 / 1024 }))
  const networkSeries = [
    { name: 'IN', points: toSeries(etcd?.clientNetwork?.networkIn), color: C.green },
    { name: 'OUT', points: toSeries(etcd?.clientNetwork?.networkOut), color: C.red },
  ]
  const raftSeries = [
    { name: '应用', points: toSeries(etcd?.raft?.applied), color: C.blue },
    { name: '提交', points: toSeries(etcd?.raft?.commit), color: C.green },
    { name: '失败', points: toSeries(etcd?.raft?.failed), color: C.gold },
    { name: '排队', points: toSeries(etcd?.raft?.pending), color: C.red },
  ]
  const etcdSeries =
    etcdTab === 'raft'
      ? raftSeries
      : etcdTab === 'db'
        ? [{ name: '数据库', points: dbSeries, color: C.blue }]
        : networkSeries
  const etcdVisible = etcdSeries.filter((item) => !etcdHidden.includes(item.name))
  const activeApiVisible = activeApiSeries.filter((item) => !apiHidden.includes(item.name))

  // ETCD / APIServer 各自维护时间选择，互不联动
  const strips = {
    etcd: {
      range: etcdRange,
      setRange: setEtcdRange,
      start: etcdCustomStart,
      end: etcdCustomEnd,
      setStart: setEtcdCustomStart,
      setEnd: setEtcdCustomEnd,
      open: etcdCustomOpen,
      setOpen: setEtcdCustomOpen,
    },
    api: {
      range: apiRange,
      setRange: setApiRange,
      start: apiCustomStart,
      end: apiCustomEnd,
      setStart: setApiCustomStart,
      setEnd: setApiCustomEnd,
      open: apiCustomOpen,
      setOpen: setApiCustomOpen,
    },
  }

  const rangeStrip = (section: 'etcd' | 'api') => {
    const strip = strips[section]
    return (
      <div className="flex items-center">
        <button
          type="button"
          onClick={() => strip.setOpen(!strip.open)}
          className="h-8 w-[102px] flex-none bg-[#177ddc] text-[12px] text-white hover:bg-[#2a8ae0]"
        >
          自定义日期
        </button>
        {strip.open || (!!strip.start && !!strip.end) ? (
          <DateTimeRangePicker
            dark
            className="w-[390px]"
            start={strip.start}
            end={strip.end}
            onChange={(start, end) => {
              strip.setStart(start)
              strip.setEnd(end)
            }}
          />
        ) : (
          <div className="flex items-center">
            {RANGES.map((item, index) => (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  strip.setStart('')
                  strip.setEnd('')
                  strip.setOpen(false)
                  strip.setRange(item.key)
                }}
                className={cn(
                  'relative h-8 border px-4 text-[12px] transition-colors',
                  index > 0 && '-ml-px',
                  !strip.start && !strip.end && strip.range === item.key
                    ? 'z-10 border-[#177ddc] text-[#40a9ff]'
                    : 'border-[#2b3f5c] text-[#c9d6e3] hover:border-[#3b5a80]',
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="global-page min-h-[calc(100vh-132px)] bg-[#182445]">
      <SectionTitle>集群资源分配情况</SectionTitle>
      <div className="grid grid-cols-2 items-start gap-[10px] lg:h-[180px] lg:grid-cols-4">
        <DonutCard
          title="主机状态"
          ring={
            <DonutChart
              unit="个"
              segments={[
                { label: '正常运行', value: nodeRunning, color: C.green },
                { label: '异常', value: Math.max(0, nodeSum - nodeRunning), color: C.red },
              ]}
            />
          }
          legend={
            <>
              <LegendItem color={C.green}>正常运行 {nodeRunning} 个</LegendItem>
              <LegendItem color={C.red}>异常 {Math.max(0, nodeSum - nodeRunning)} 个</LegendItem>
            </>
          }
        />
        <DonutCard
          title="CPU分配"
          suffix={`（总数: ${formatNumber(cpuSum, 0)} 核）`}
          ring={
            <DonutChart
              unit="核"
              segments={[
                { label: '已分配数', value: cpuAlloc, color: C.blue },
                { label: '剩余数量', value: Math.max(0, cpuSum - cpuAlloc), color: C.green },
              ]}
            />
          }
          legend={
            <>
              <LegendItem color={C.blue}>已分配数 {formatNumber(cpuAlloc, 2)} 核</LegendItem>
              <LegendItem color={C.green}>剩余数量 {formatNumber(Math.max(0, cpuSum - cpuAlloc), 2)} 核</LegendItem>
            </>
          }
        />
        <DonutCard
          title="内存分配"
          suffix={`（总数: ${formatNumber(memSum, 2)} G）`}
          ring={
            <DonutChart
              unit="G"
              segments={[
                { label: '已分配数', tipLabel: '已分配量', value: memAlloc, color: C.blue },
                { label: '剩余数量', value: Math.max(0, memSum - memAlloc), color: C.green },
              ]}
            />
          }
          legend={
            <>
              <LegendItem color={C.blue}>已分配数 {formatNumber(memAlloc, 2)} G</LegendItem>
              <LegendItem color={C.green}>剩余数量 {formatNumber(Math.max(0, memSum - memAlloc), 2)} G</LegendItem>
            </>
          }
        />
        <DonutCard
          title="容器"
          ring={
            <DonutChart
              unit="个"
              segments={[
                { label: '运行中', value: containers, color: C.green },
                { label: '操作中', value: pending, color: C.gold },
                { label: '已停止', value: failed, color: C.red },
              ]}
            />
          }
          legend={
            <>
              <LegendItem color={C.green}>运行中 {containers} 个</LegendItem>
              <LegendItem color={C.gold}>操作中 {pending} 个</LegendItem>
              <LegendItem color={C.red}>已停止 {failed} 个</LegendItem>
            </>
          }
        />
      </div>

      <SectionTitle className="mt-[30px]">集群资源使用情况</SectionTitle>
      <div className="grid grid-cols-2 items-start gap-[10px] lg:h-[180px] lg:grid-cols-4">
        <GaugeCard
          title="CPU使用率"
          ring={<LiquidGauge value={(useRate?.cpu ?? 0) / 100} />}
          legend={<LegendItem color={C.green}>CPU使用率</LegendItem>}
        />
        <GaugeCard
          title="内存使用率"
          ring={<LiquidGauge value={(useRate?.mem ?? 0) / 100} />}
          legend={<LegendItem color={C.green}>内存使用率</LegendItem>}
        />
        <GaugeCard
          stacked
          title="日志存储容量"
          suffix={`（告警值: ${formatNumber(logTotal, 0)} G）`}
          icon={
            <button
              type="button"
              aria-label="设置存储内存告警值"
              onClick={() => {
                setMemoryValue(Number(loki?.logMaxMemory ?? 0).toFixed(2))
                setMemoryOpen(true)
              }}
              className="inline-flex cursor-pointer items-center justify-center transition-opacity hover:opacity-80"
            >
              <Settings size={20} className="text-[#177ddc]" />
            </button>
          }
          ring={
            <DonutChart
              unit="G"
              segments={[
                { label: '占用存储容量', value: logUsed, color: C.blue },
                { label: '剩余存储容量', value: Math.max(0, logTotal - logUsed), color: C.green },
              ]}
            />
          }
          legend={
            <>
              <LegendItem color={C.blue}>占用存储容量 {formatNumber(logUsed, 2)}</LegendItem>
              <LegendItem color={C.green}>剩余存储容量 {formatNumber(Math.max(0, logTotal - logUsed), 2)}</LegendItem>
            </>
          }
        />
        <GaugeCard
          stacked
          title="日志存储时长"
          suffix={`（存储时长: ${retainMax} 天）`}
          icon={
            <>
              <button
                type="button"
                aria-label="设置日志保留时长"
                onClick={() => {
                  setDaysValue(String(loki?.logRetainMaxDay ?? ''))
                  setDaysOpen(true)
                }}
                className="inline-flex cursor-pointer items-center justify-center transition-opacity hover:opacity-80"
              >
                <Settings size={20} className="text-[#177ddc]" />
              </button>
              <button
                type="button"
                aria-label="日志清理"
                onClick={() => {
                  setCleanTime('')
                  setCleanOpen(true)
                }}
                className="inline-flex cursor-pointer items-center justify-center transition-opacity hover:opacity-80"
              >
                <Trash2 size={20} className="text-[#a61d24]" />
              </button>
            </>
          }
          ring={
            <DonutChart
              unit="天"
              segments={[
                { label: '已经存储', value: retainDay, color: C.red },
                { label: '剩余时长', value: Math.max(0, retainMax - retainDay), color: C.green },
              ]}
            />
          }
          legend={
            <>
              <LegendItem color={C.red}>已经存储 {retainDay} 天</LegendItem>
              <LegendItem color={C.green}>剩余时长 {Math.max(0, retainMax - retainDay)} 天</LegendItem>
            </>
          }
        />
      </div>

      <SectionTitle>ETCD监控</SectionTitle>
      <div className="flex h-[72px] flex-wrap items-center gap-[15px] pl-[15px]">
        <TabButton active={etcdTab === 'raft'} onClick={() => setEtcdTab('raft')} icon={<GaopIcon name="etcd" />}>
          Raft 提议
        </TabButton>
        <TabButton active={etcdTab === 'db'} onClick={() => setEtcdTab('db')} icon={<GaopIcon name="etcd" />}>
          数据库 大小
        </TabButton>
        <TabButton active={etcdTab === 'network'} onClick={() => setEtcdTab('network')} icon={<GaopIcon name="etcd" />}>
          客户端 流量
        </TabButton>
      </div>
      <div className="flex h-8 flex-wrap items-center justify-between gap-2 pl-[15px] pr-[15px]">
        <div className="text-[12px] text-[#c9d6e3]">
          {etcdTab === 'raft' ? 'Raft提议(次/秒)' : etcdTab === 'db' ? '库大小(MB)' : '客户端流量(MB/s)'}
        </div>
        {rangeStrip('etcd')}
      </div>
      {etcdSeries.some((item) => item.points.length > 0) ? (
        <div style={{ ['--color-mute' as string]: '#93a5ba', ['--color-line' as string]: '#5c6f8a' }}>
          <ChartLegend
            series={etcdSeries}
            hidden={etcdHidden}
            onToggle={(name) =>
              setEtcdHidden((prev) => (prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name]))
            }
          />
          <AreaTrend
            key={etcdTab}
            series={etcdVisible}
            height={374}
            yAxisSide="left"
            area={false}
            legend={false}
            ticks={6}
            nice
            axisFontSize={10}
            xAxisFontSize={10}
            dark
            unit={etcdTab === 'db' ? ' MB' : ''}
            valueDecimals={etcdTab === 'db' ? 2 : 1}
            smooth={false}
          />
        </div>
      ) : (
        <EmptyChart />
      )}

      <SectionTitle>APIServer监控</SectionTitle>
      <div className="flex h-[72px] flex-wrap items-center gap-[15px] pl-[15px]">
        <TabButton active={apiTab === 'rate'} onClick={() => setApiTab('rate')} icon={<GaopIcon name="api" />}>
          请求 速率
        </TabButton>
        <TabButton active={apiTab === 'delay'} onClick={() => setApiTab('delay')} icon={<GaopIcon name="api" />}>
          请求 延迟
        </TabButton>
      </div>
      <div className="flex h-8 flex-wrap items-center justify-between gap-2 pl-[15px] pr-[15px]">
        <div className="text-[12px] text-[#c9d6e3]">{apiTab === 'rate' ? '请求速率(次/秒)' : '请求延迟(毫秒)'}</div>
        {rangeStrip('api')}
      </div>
      {activeApiSeries.some((series) => series.points.length > 0) ? (
        <div style={{ ['--color-mute' as string]: '#93a5ba', ['--color-line' as string]: '#5c6f8a' }}>
          <ChartLegend
            series={activeApiSeries}
            hidden={apiHidden}
            onToggle={(name) =>
              setApiHidden((prev) => (prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name]))
            }
          />
          <AreaTrend
            key={apiTab}
            series={activeApiVisible}
            height={374}
            yAxisSide="left"
            area={false}
            legend={false}
            ticks={6}
            nice
            axisFontSize={10}
            xAxisFontSize={10}
            dark
            smooth={false}
          />
        </div>
      ) : (
        <EmptyChart />
      )}

      <Modal
        open={memoryOpen}
        onOpenChange={setMemoryOpen}
        title={<span className="text-[16px]">设置存储内存告警值</span>}
        titleAlign="center"
        width={400}
        headerStyle={{ background: 'var(--color-head)', borderBottomColor: 'var(--color-line)' }}
        bodyClassName="px-6 py-5"
        footerClassName="border-0 bg-transparent"
        footer={
          <div className="flex w-full items-center justify-center gap-6">
            <Button
              className="h-8 min-w-[80px]"
              style={{ background: 'transparent', borderColor: '#1677ff', color: '#1677ff' }}
              onClick={() => setMemoryOpen(false)}
            >
              取 消
            </Button>
            <Button className="h-8 min-w-[80px]" variant="primary" loading={memoryMutation.isPending} onClick={() => memoryMutation.mutate()}>
              确 定
            </Button>
          </div>
        }
      >
        <FormRow label="存储内存告警值" labelWidth="auto" required>
          <div className="flex">
            <Input
              className="h-8 flex-1 rounded-r-none"
              type="number"
              min={1}
              step="0.01"
              value={memoryValue}
              onChange={(event) => setMemoryValue(event.target.value)}
            />
            <span className="flex h-8 w-10 flex-none items-center justify-center border border-l-0 border-line bg-[#1f2430] text-[14px] text-[#d9e2ec]">
              G
            </span>
          </div>
        </FormRow>
      </Modal>

      <Modal
        open={daysOpen}
        onOpenChange={setDaysOpen}
        title={<span className="text-[16px]">设置存储时长</span>}
        titleAlign="center"
        width={400}
        headerStyle={{ background: 'var(--color-head)', borderBottomColor: 'var(--color-line)' }}
        bodyClassName="px-6 py-5"
        footerClassName="border-0 bg-transparent"
        footer={
          <div className="flex w-full items-center justify-center gap-6">
            <Button
              className="h-8 min-w-[80px]"
              style={{ background: 'transparent', borderColor: '#1677ff', color: '#1677ff' }}
              onClick={() => setDaysOpen(false)}
            >
              取 消
            </Button>
            <Button className="h-8 min-w-[80px]" variant="primary" loading={daysMutation.isPending} onClick={() => daysMutation.mutate()}>
              确 定
            </Button>
          </div>
        }
      >
        <FormRow label="存储时长" labelWidth="auto" required>
          <div className="flex">
            <Input
              className="h-8 flex-1 rounded-r-none"
              type="number"
              min={1}
              step={1}
              value={daysValue}
              onChange={(event) => setDaysValue(event.target.value)}
            />
            <span className="flex h-8 w-10 flex-none items-center justify-center border border-l-0 border-line bg-[#1f2430] text-[14px] text-[#d9e2ec]">
              天
            </span>
          </div>
        </FormRow>
      </Modal>

      <Modal
        open={cleanOpen}
        onOpenChange={setCleanOpen}
        title={<span className="text-[16px]">日志清理</span>}
        titleAlign="center"
        width={350}
        headerStyle={{ background: 'var(--color-head)', borderBottomColor: 'var(--color-line)' }}
        bodyClassName="px-6 py-5"
        footerClassName="border-0 bg-transparent"
        footer={
          <div className="flex w-full items-center justify-center gap-6">
            <Button
              className="h-8 min-w-[80px]"
              style={{ background: 'transparent', borderColor: '#1677ff', color: '#1677ff' }}
              onClick={() => setCleanOpen(false)}
            >
              取 消
            </Button>
            <Button className="h-8 min-w-[80px]" variant="primary" loading={cleanMutation.isPending} onClick={() => cleanMutation.mutate()}>
              确 定
            </Button>
          </div>
        }
      >
        <FormRow label="时间" labelWidth="auto" required>
          <input
            type="datetime-local"
            className="field h-8 w-full font-mono text-[14px]"
            value={cleanTime}
            max={toLocalInput(new Date())}
            min={logDeleteLastTime ? toLocalInput(new Date(logDeleteLastTime * 1000)) : undefined}
            onChange={(event) => setCleanTime(event.target.value)}
          />
        </FormRow>
      </Modal>
    </div>
  )
}

function EmptyChart() {
  return (
    <div className="flex h-[400px] items-center justify-center border border-dashed border-[#2b3f5c] text-[12px] text-[#5d7892]">
      暂无数据
    </div>
  )
}

function TabButton({
  active,
  onClick,
  icon,
  children,
}: {
  active: boolean
  onClick: () => void
  icon: ReactNode
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex h-[42px] w-[220px] items-center gap-[6px] border px-4 text-[12px] transition-colors',
        active
          ? 'border-[#177ddc] text-[#177ddc]'
          : 'border-[#2b3f5c] text-white/85 hover:border-[#3b5a80]',
      )}
    >
      {icon}
      {children}
    </button>
  )
}
