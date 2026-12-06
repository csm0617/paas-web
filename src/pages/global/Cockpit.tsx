import { useQuery } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTheme } from '@/stores/theme'
import type { MouseEvent, ReactNode } from 'react'
import { api } from '@/lib/api'
import { formatDate, nodeCapacityMemMiB, nodeReady, parseCpu, parseMemoryMiB } from '@/lib/format'
import type { AlertRecord, CockpitData, NodesResponse, ServiceList, Software } from '@/types'
import { DonutChart } from '@/components/DonutChart'
import { cn } from '@/lib/utils'

interface AlertRecordPage {
  data: AlertRecord[]
  total: number
}

interface SoftwareListResponse {
  softwareList: Software[]
  total: number
}

const PALETTE = {
  blue: '#5470c6',
  green: '#91cc75',
  yellow: '#fac858',
  red: '#ee6666',
  liquid: '#56c322',
} as const

/** 应用/服务/容器环形图配色（厂商 ECharts 调色板） */
const RING_YELLOW = '#faad14'

function formatDateTime(value?: string | number | null) {
  if (value === undefined || value === null || value === '') return '--'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '--'
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(
    date.getMinutes(),
  )}:${pad(date.getSeconds())}`
}

function formatClock(value?: string) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

/** 网络速率：与厂商 Tooltip 一致的 B/s、KB/s、MB/s 口径 */
function formatRate(bytes: number) {
  if (!Number.isFinite(bytes) || bytes < 0) return '—'
  const units = ['B/s', 'KB/s', 'MB/s', 'GB/s']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  return `${value.toFixed(unit === 0 ? 0 : 2)} ${units[unit]}`
}

function recordContent(row: AlertRecord) {
  const op = row.operator !== undefined && row.operator !== null ? String(row.operator) : '>'
  const value = row.value !== undefined && row.value !== null ? String(row.value) : '--'
  switch (row.metric) {
    case 'cpu':
      return `CPU利用率 ${op} ${value}%`
    case 'memory':
      return `内存使用 ${op} ${value}MB`
    case 'restart':
      return `${op}分钟内重启 ${value} 次`
    case 'pending':
      return `服务启动时间 ${op} ${value}秒`
    default:
      return row.metric || '--'
  }
}

/* ------------------------------------------------------------------ */
/* 卡片：厂商 #182445 背景、20px 居中三角旗帜标题                        */
/* ------------------------------------------------------------------ */
function RibbonTitle({ title }: { title: string }) {
  return (
    <div className="flex h-5 flex-none items-center justify-center overflow-hidden">
      <span
        className="h-5 w-5 flex-none"
        style={{
          borderTop: '10px solid var(--color-line-strong)',
          borderRight: '10px solid var(--color-line-strong)',
          borderLeft: '10px solid var(--color-paper-2)',
          borderBottom: '10px solid var(--color-paper-2)',
        }}
      />
      <span className="flex h-5 flex-none items-center whitespace-nowrap bg-head text-[12px] leading-5 text-ink/85">
        {title}
      </span>
      <span
        className="h-5 w-5 flex-none"
        style={{
          borderTop: '10px solid var(--color-line-strong)',
          borderLeft: '10px solid var(--color-line-strong)',
          borderRight: '10px solid var(--color-paper-2)',
          borderBottom: '10px solid var(--color-paper-2)',
        }}
      />
    </div>
  )
}

function Card({
  title,
  className,
  bodyClassName,
  children,
}: {
  title?: string
  className?: string
  bodyClassName?: string
  children: ReactNode
}) {
  return (
    <section className={cn('flex min-h-0 min-w-0 flex-col overflow-hidden rounded-[4px] bg-paper-2', className)}>
      {title ? <RibbonTitle title={title} /> : null}
      <div className={cn('min-h-0 flex-1', bodyClassName)}>{children}</div>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* 左侧排行：厂商为「名称 + 数值」文本列表（22px 行高、14px 字号）        */
/* ------------------------------------------------------------------ */
interface RankRow {
  label: string
  value: string
}

function RankCard({ title, rows, className }: { title: string; rows: RankRow[]; className?: string }) {
  return (
    <Card title={title} className={className}>
      <div className="h-full overflow-y-auto px-1.5">
        {rows.map((row, index) => (
          <div
            key={`${row.label}-${index}`}
            className="flex h-[22px] items-center text-[14px] leading-[22px] text-ink/85"
          >
            <span className="w-1/2 truncate pr-1" title={row.label}>
              {row.label}
            </span>
            <span className="w-1/2 truncate text-right">{row.value}</span>
          </div>
        ))}
      </div>
    </Card>
  )
}

/* ------------------------------------------------------------------ */
/* 折线图：虚线网格 + 底部时间刻度（HH:mm:ss）                          */
/* ------------------------------------------------------------------ */
interface LineSeries {
  color: string
  points: number[]
  /** Tooltip 里的系列名，如 k8s-master / k8s-master-入站 */
  name?: string
  /** Tooltip 使用的原始值（曲线本身可能是百分比/换算后的值） */
  tipValues?: number[]
  /** Tooltip 数值格式化；不提供时按两位小数显示 */
  formatTip?: (value: number) => string
}

function LineChart({
  series,
  labels,
  fixedMax,
}: {
  series: LineSeries[]
  labels: string[]
  fixedMax?: number
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const { mode } = useTheme()
  const [hoverIndex, setHoverIndex] = useState<number | null>(null)
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number } | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const draw = () => {
      const width = canvas.clientWidth
      const height = canvas.clientHeight
      if (!width || !height) return
      const dpr = window.devicePixelRatio || 1
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)
      const styles = getComputedStyle(document.documentElement)
      const panelColor = styles.getPropertyValue('--color-paper-2').trim() || '#182445'
      const gridColor = styles.getPropertyValue('--color-line').trim() || 'rgba(255, 255, 255, 0.22)'
      const labelColor = styles.getPropertyValue('--color-mute').trim() || 'rgba(255, 255, 255, 0.5)'
      ctx.fillStyle = panelColor
      ctx.fillRect(0, 0, width, height)

      const padX = Math.max(16, Math.min(32, width * 0.1))
      const padTop = 12
      const padBottom = 24
      const plotWidth = Math.max(1, width - padX * 2)
      const plotHeight = Math.max(1, height - padTop - padBottom)
      const baseY = padTop + plotHeight

      ctx.strokeStyle = gridColor
      ctx.lineWidth = 1
      ctx.setLineDash([4, 4])
      for (let index = 0; index < 4; index += 1) {
        const y = padTop + (plotHeight / 4) * index
        ctx.beginPath()
        ctx.moveTo(padX, y)
        ctx.lineTo(width - padX, y)
        ctx.stroke()
      }
      ctx.setLineDash([])
      ctx.strokeStyle = gridColor
      ctx.beginPath()
      ctx.moveTo(padX, baseY)
      ctx.lineTo(width - padX, baseY)
      ctx.stroke()

      const allValues = series.flatMap((item) => item.points)
      const pointCount = Math.max(...series.map((item) => item.points.length), 1)
      const chartMax = fixedMax ?? Math.max(1, ...allValues) * 1.15
      if (allValues.length > 0 && allValues.some((value) => value > 0)) {
        series.forEach((item) => {
          if (item.points.length === 0) return
          ctx.strokeStyle = item.color
          ctx.lineWidth = 2
          ctx.beginPath()
          item.points.forEach((value, index) => {
            const x = padX + (plotWidth * index) / Math.max(1, pointCount - 1)
            const y = padTop + plotHeight - (plotHeight * Math.min(value, chartMax)) / chartMax
            if (index === 0) ctx.moveTo(x, y)
            else ctx.lineTo(x, y)
          })
          ctx.stroke()
        })
      }

      if (labels.length > 0) {
        const count = Math.max(3, Math.min(6, Math.round(width / 70)))
        ctx.font = '11px ui-sans-serif, system-ui, sans-serif'
        ctx.fillStyle = labelColor
        ctx.textAlign = 'center'
        ctx.textBaseline = 'top'
        for (let index = 0; index < count; index += 1) {
          const sourceIndex = Math.round(((labels.length - 1) * index) / (count - 1))
          const text = formatClock(labels[sourceIndex])
          if (!text) continue
          const x = padX + (plotWidth * index) / (count - 1)
          const half = ctx.measureText(text).width / 2
          const clamped = Math.min(width - half - 2, Math.max(half + 2, x))
          ctx.fillText(text, clamped, baseY + 8)
        }
      }

      if (hoverIndex !== null) {
        const index = Math.min(hoverIndex, pointCount - 1)
        const x = padX + (plotWidth * index) / Math.max(1, pointCount - 1)
        const inkColor = styles.getPropertyValue('--color-ink').trim() || '#ffffff'
        ctx.save()
        ctx.strokeStyle = inkColor
        ctx.globalAlpha = 0.45
        ctx.lineWidth = 1
        ctx.setLineDash([2, 3])
        ctx.beginPath()
        ctx.moveTo(x, padTop)
        ctx.lineTo(x, padTop + plotHeight)
        ctx.stroke()
        ctx.restore()
        series.forEach((item) => {
          const value = item.points[index]
          if (value === undefined || !Number.isFinite(value)) return
          const y = padTop + plotHeight - (plotHeight * Math.min(value, chartMax)) / chartMax
          ctx.beginPath()
          ctx.arc(x, y, 3, 0, Math.PI * 2)
          ctx.fillStyle = panelColor
          ctx.fill()
          ctx.strokeStyle = item.color
          ctx.lineWidth = 1.6
          ctx.stroke()
        })
      }
    }
    draw()
    const observer = new ResizeObserver(draw)
    observer.observe(canvas)
    window.addEventListener('resize', draw)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', draw)
    }
  }, [series, labels, fixedMax, mode, hoverIndex])

  function handleMouseMove(event: MouseEvent<HTMLCanvasElement>) {
    const canvas = event.currentTarget
    const rect = canvas.getBoundingClientRect()
    const width = rect.width
    const padX = Math.max(16, Math.min(32, width * 0.1))
    const plotWidth = Math.max(1, width - padX * 2)
    const count = Math.max(...series.map((item) => item.points.length), 1)
    const ratio = (event.clientX - rect.left - padX) / plotWidth
    const index = Math.round(ratio * (count - 1))
    if (index < 0 || index >= count) {
      setHoverIndex(null)
      setHoverPos(null)
      return
    }
    setHoverIndex(index)
    setHoverPos({ x: event.clientX, y: event.clientY })
  }

  const tipWidth = 210
  const tipHeight = 34 + series.length * 20
  const tipLeft = hoverPos ? Math.min(Math.max(hoverPos.x + 14, 8), window.innerWidth - tipWidth - 8) : 0
  const tipTop = hoverPos ? Math.min(Math.max(hoverPos.y + 14, 8), window.innerHeight - tipHeight - 8) : 0

  return (
    <div className="relative h-full w-full">
      <canvas
        ref={canvasRef}
        className="block h-full w-full"
        onMouseMove={handleMouseMove}
        onMouseLeave={() => {
          setHoverIndex(null)
          setHoverPos(null)
        }}
      />
      {hoverIndex !== null &&
        hoverPos &&
        createPortal(
          <div
            className="pointer-events-none fixed z-[95] min-w-[180px] border border-[#e5e7eb] bg-white px-2.5 py-1.5 shadow-[0_6px_16px_rgba(0,0,0,0.18)]"
            style={{ left: tipLeft, top: tipTop, width: tipWidth }}
          >
            <div className="text-[12px] text-[#8c8c8c]">{formatDate(labels[hoverIndex])}</div>
            {series.map((item, si) => {
              const raw = item.tipValues?.[hoverIndex] ?? item.points[hoverIndex] ?? 0
              const text = item.formatTip ? item.formatTip(raw) : raw.toFixed(2)
              return (
                <div
                  key={`${item.name ?? 'series'}-${si}`}
                  className="mt-0.5 flex items-center gap-1.5 whitespace-nowrap text-[12px]"
                >
                  <span className="h-1.5 w-1.5 flex-none rounded-full" style={{ background: item.color }} />
                  <span className="text-[#595959]">{item.name ?? ''}</span>
                  <span className="ml-auto pl-3 text-[12px] font-medium text-[#262626]">{text}</span>
                </div>
              )
            })}
          </div>,
          document.body,
        )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 应用 / 服务 / 容器：与厂商一致的 ECharts 环形图                       */
/* ------------------------------------------------------------------ */
interface RingItem {
  name: string
  value: number
  color: string
}

function StatRing({ label, items }: { label: string; items: RingItem[] }) {
  return (
    <div className="flex h-full min-w-0 flex-col">
      <div className="flex h-[22px] flex-none items-center pl-4 text-[14px] text-ink/65">{label}</div>
      <div className="relative min-h-0 flex-1">
        <DonutChart
          segments={items.map((item) => ({ label: item.name, value: item.value, color: item.color }))}
          unit="个"
          centerX="30%"
          radius={['70%', '90%']}
          tooltipPercent={false}
        />
        <div className="absolute bottom-0 right-[15px] flex flex-col">
          {items.map((item) => (
            <div key={item.name} className="flex h-[22px] items-center gap-1.5 text-[12px] text-ink/65">
              <span className="h-2 w-[9px] flex-none rounded-[1px]" style={{ backgroundColor: item.color }} />
              <span className="whitespace-nowrap">
                {item.name} {item.value} 个
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 中间大圆：厂商四张透明底图 + 旋转动画（12s / 16s / 20s）              */
/* ------------------------------------------------------------------ */
function Decoration() {
  return (
    <div className="relative h-full w-full">
      <div className="absolute left-1/2 top-[calc(50%+6px)] aspect-square w-[36%] -translate-x-1/2 -translate-y-1/2">
        <img
          src="/cockpit/border-shadow.png"
          alt=""
          draggable={false}
          className="cockpit-deco-shadow absolute inset-0 h-full w-full select-none"
        />
        <div className="absolute left-[10%] top-[10%] h-[80%] w-[80%]">
          <img
            src="/cockpit/wrap-border.png"
            alt=""
            draggable={false}
            className="cockpit-deco-wrap absolute inset-0 h-full w-full select-none"
          />
        </div>
        <div className="absolute left-[20%] top-[20%] h-[60%] w-[60%]">
          <img
            src="/cockpit/inner-border.png"
            alt=""
            draggable={false}
            className="cockpit-deco-inner absolute inset-0 h-full w-full select-none"
          />
        </div>
        <img
          src="/cockpit/center-icon.png"
          alt=""
          draggable={false}
          className="absolute left-[30%] top-[30%] h-[40%] w-[40%] select-none"
        />
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 液体填充圆（镜像仓库 / 容器健康率）                                   */
/* ------------------------------------------------------------------ */
function LiquidCircle({
  percent,
  textColor,
  textSize = 10.5,
}: {
  percent: number
  textColor: string
  textSize?: number
}) {
  const clipId = useId()
  const value = Math.max(0, Math.min(1, percent))
  // 内圈直径 92（y=4..96），水位按厂商实测：液面高度 = 92 × 百分比
  const level = 96 - value * 92
  const buildWave = (wavelength: number, amplitude: number, phase: number) => {
    const start = -wavelength * 3
    const end = 100 + wavelength * 3
    let path = `M ${start} 110`
    for (let x = start; x <= end; x += 2) {
      const y = level + amplitude * Math.sin((x / wavelength) * Math.PI * 2 + phase)
      path += ` L ${x.toFixed(2)} ${y.toFixed(2)}`
    }
    path += ` L ${end} 110 Z`
    return path
  }
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full">
      <defs>
        <clipPath id={clipId}>
          <circle cx="50" cy="50" r="46" />
        </clipPath>
      </defs>
      <circle cx="50" cy="50" r="46" fill="#e3f7ff" />
      <g clipPath={`url(#${clipId})`}>
        <path className="cockpit-wave-back" d={buildWave(85, 7, Math.PI / 2)} fill="#52c41a" />
        <path className="cockpit-wave-front" d={buildWave(70, 6, 0)} fill={PALETTE.liquid} />
      </g>
      <circle cx="50" cy="50" r="48.5" fill="none" stroke={PALETTE.liquid} strokeWidth="2.4" />
      <circle cx="50" cy="50" r="46.8" fill="none" stroke="#0d1a30" strokeWidth="1.4" />
      <text
        x="50"
        y="50"
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={textSize}
        fill={textColor}
        fontWeight={500}
      >
        {(value * 100).toFixed(2)}%
      </text>
    </svg>
  )
}

/* ------------------------------------------------------------------ */
/* 环形占比图（集群系统服务）                                            */
/* ------------------------------------------------------------------ */
function Donut({ percent, color, secondColor }: { percent: number; color: string; secondColor?: string }) {
  const circumference = 2 * Math.PI * 43.5
  const value = Math.max(0, Math.min(1, percent))
  const first = circumference * value
  const second = circumference - first
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full">
      <g transform="rotate(-90 50 50)">
        <circle
          cx="50"
          cy="50"
          r="43.5"
          fill="none"
          stroke={secondColor ?? color}
          strokeWidth="13"
          strokeDasharray={`${second} ${first}`}
          strokeDashoffset={-first}
        />
        <circle
          cx="50"
          cy="50"
          r="43.5"
          fill="none"
          stroke={color}
          strokeWidth="13"
          strokeDasharray={`${first} ${second}`}
        />
      </g>
      <text
        x="50"
        y="46"
        textAnchor="middle"
        dominantBaseline="central"
        fontSize="10.5"
        fill="rgba(255, 255, 255, 0.9)"
      >
        {(value * 100).toFixed(2)} %
      </text>
      <text
        x="50"
        y="58"
        textAnchor="middle"
        dominantBaseline="central"
        fontSize="8.5"
        fill="rgba(255, 255, 255, 0.45)"
      >
        运行中
      </text>
    </svg>
  )
}

/* ------------------------------------------------------------------ */
/* 集群节点状态：饼图 + 扇区标签 + 右上角图例                            */
/* ------------------------------------------------------------------ */
interface PieSegment {
  label: string
  value: number
  color: string
}

function NodePie({ segments }: { segments: PieSegment[] }) {
  const total = segments.reduce((sum, item) => sum + item.value, 0)
  let angle = -Math.PI / 2
  const slices = segments.map((item) => {
    const ratio = total > 0 ? item.value / total : 0
    const sweep = ratio * Math.PI * 2
    const start = angle
    const end = angle + sweep
    angle = end
    const large = sweep > Math.PI ? 1 : 0
    const x1 = 100 + 100 * Math.cos(start)
    const y1 = 100 + 100 * Math.sin(start)
    const x2 = 100 + 100 * Math.cos(end)
    const y2 = 100 + 100 * Math.sin(end)
    return { ...item, ratio, start, end, large, x1, y1, x2, y2 }
  })

  let zeroIndex = 0
  return (
    <div className="relative h-full w-full">
      <div className="absolute left-[35%] top-[52%] aspect-square h-[77%] -translate-x-1/2 -translate-y-1/2">
        <svg viewBox="0 0 200 200" className="h-full w-full overflow-visible">
          {slices.map((slice) =>
            slice.ratio <= 0 ? null : slice.ratio >= 1 ? (
              <circle key={slice.label} cx="100" cy="100" r="100" fill={slice.color} />
            ) : (
              <path
                key={slice.label}
                d={`M 100 100 L ${slice.x1} ${slice.y1} A 100 100 0 ${slice.large} 1 ${slice.x2} ${slice.y2} Z`}
                fill={slice.color}
              />
            ),
          )}
          {slices.map((slice) => {
            if (slice.ratio <= 0) {
              const top = zeroIndex === 0 ? { x: 0, y: -18 } : { x: 78, y: -2 }
              const elbow = zeroIndex === 0 ? { x: 26, y: 16 } : { x: 68, y: 18 }
              zeroIndex += 1
              return (
                <g key={slice.label}>
                  <polyline
                    points={`${top.x + 12},${top.y + 4} ${elbow.x},${elbow.y} 44,34`}
                    fill="none"
                    stroke={slice.color}
                    strokeOpacity="0.75"
                    strokeWidth="1"
                  />
                  <text x={top.x} y={top.y} fontSize="9" fill="rgba(255, 255, 255, 0.75)">
                    {slice.value} 个节点
                  </text>
                </g>
              )
            }
            const mid = (slice.start + slice.end) / 2
            const lx = 100 + 112 * Math.cos(mid)
            const ly = 100 + 112 * Math.sin(mid)
            const anchor = Math.cos(mid) >= 0 ? 'start' : 'end'
            return (
              <g key={slice.label}>
                <line
                  x1={100 + 96 * Math.cos(mid)}
                  y1={100 + 96 * Math.sin(mid)}
                  x2={lx}
                  y2={ly}
                  stroke="rgba(255, 255, 255, 0.45)"
                  strokeWidth="1"
                />
                <text
                  x={lx + (anchor === 'start' ? 3 : -3)}
                  y={ly + 3}
                  textAnchor={anchor}
                  fontSize="9"
                  fill="rgba(255, 255, 255, 0.75)"
                >
                  {slice.value} 个节点
                </text>
              </g>
            )
          })}
        </svg>
      </div>
      <div className="absolute right-3 top-4 flex flex-col">
        {segments.map((segment) => (
          <div key={segment.label} className="flex h-5 items-center gap-1.5 text-[14px] text-ink/85">
            <span className="h-3 w-3 flex-none rounded-[2px]" style={{ backgroundColor: segment.color }} />
            <span className="whitespace-nowrap">{segment.label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */
export default function CockpitPage() {
  const cockpitQuery = useQuery({
    queryKey: ['cockpit'],
    queryFn: () => api.get<CockpitData>('/api/v2/dashboards/cockpit'),
    refetchInterval: 30_000,
  })
  const nodesQuery = useQuery({
    queryKey: ['nodes'],
    queryFn: () => api.get<NodesResponse>('/cloud/nodes'),
    refetchInterval: 60_000,
  })
  const appsQuery = useQuery({
    queryKey: ['cockpit-apps'],
    queryFn: () => api.get<SoftwareListResponse>('/v1/software', { page: 1, size: 200, order: 'orderTop', sort: 'desc' }),
    refetchInterval: 60_000,
  })
  const servicesQuery = useQuery({
    queryKey: ['cockpit-services'],
    queryFn: () => api.get<ServiceList>('/v1/service', { page: 1, size: 200 }),
    refetchInterval: 60_000,
  })
  const alertRecordsQuery = useQuery({
    queryKey: ['cockpit-alert-records'],
    queryFn: () => api.post<AlertRecordPage>('/cloud/alert/record', { alertType: 0, page: 1, pageSize: 100 }),
    refetchInterval: 30_000,
  })

  const cockpit = cockpitQuery.data
  const alertRecords = alertRecordsQuery.data?.data ?? []
  const nodeStatusList = cockpit?.nodeStatusList ?? []
  const harbor = cockpit?.harborInfo
  const systemServices = cockpit?.systemService?.serviceList ?? []
  const podHealth = cockpit?.podHealthRateInfo
  const nodes = nodesQuery.data?.nodes?.nodes ?? []
  const primaryNode = cockpit?.nodeInfo?.[0]
  const k8sNode = nodes.find((item) => item.objectMeta.name === primaryNode?.name)
  const memCapacityBytes = nodeCapacityMemMiB(k8sNode) * 1024 * 1024

  const appList = appsQuery.data?.softwareList ?? []
  const appTotal = appsQuery.data?.total ?? appList.length
  const appRunning = appList.filter((item) => item.releaseStatus === 1).length
  const serviceItems = servicesQuery.data?.services ?? []
  const serviceTotal = servicesQuery.data?.total ?? serviceItems.length
  const serviceRunning = serviceItems.filter((item) => {
    const status = item.deployment?.status
    return (status?.readyReplicas ?? status?.availableReplicas ?? 0) > 0
  }).length

  const nodeSegments: PieSegment[] = [
    {
      label: '正常&开启调度',
      color: PALETTE.blue,
      value: nodes.filter(
        (node) => nodeReady(node) && node.spec?.unschedulable !== true && node.schedulable !== false,
      ).length,
    },
    {
      label: '正常&禁止调度',
      color: PALETTE.yellow,
      value: nodes.filter(
        (node) => nodeReady(node) && (node.spec?.unschedulable === true || node.schedulable === false),
      ).length,
    },
    { label: '异常', color: PALETTE.red, value: nodes.filter((node) => !nodeReady(node)).length },
  ]
  if (nodes.length === 0 && nodeStatusList.length > 0) {
    nodeSegments[0].value = nodeStatusList.filter((item) => item.status === 1).length
    nodeSegments[2].value = nodeStatusList.filter((item) => item.status !== 1).length
  }
  const systemNormal = systemServices.reduce((sum, item) => sum + (item.normal ?? 0), 0)
  const systemTotal = systemServices.reduce((sum, item) => sum + (item.total ?? 0), 0)

  const cpuPoints = primaryNode?.nodeCpu ?? []
  const cpuSeries = cpuPoints.map((point) => Number(point.floatValue ?? point.value) * 100)
  const cpuLabels = cpuPoints.map((point) => point.timestamp)
  const memPoints = primaryNode?.nodeMemory ?? []
  const memSeries = memPoints.map((point) =>
    memCapacityBytes ? (Number(point.floatValue ?? point.value) / memCapacityBytes) * 100 : 0,
  )
  const memLabels = memPoints.map((point) => point.timestamp)
  const netInPoints = primaryNode?.nodeNetWorkIn ?? []
  const netOutPoints = primaryNode?.nodeNetWorkOut ?? []
  const netInSeries = netInPoints.map((point) => Number(point.floatValue ?? point.value) / 1024 / 1024)
  const netOutSeries = netOutPoints.map((point) => Number(point.floatValue ?? point.value) / 1024 / 1024)
  const nodeLabel = primaryNode?.name ?? 'k8s-master'
  const memTipValues = memPoints.map((point) => Number(point.floatValue ?? point.value))
  const netInTipValues = netInPoints.map((point) => Number(point.floatValue ?? point.value))
  const netOutTipValues = netOutPoints.map((point) => Number(point.floatValue ?? point.value))

  const cpuRows: RankRow[] = (cockpit?.serviceCpuLimit ?? []).map((item) => {
    const cores = parseCpu(item.value)
    return {
      label: item.serviceName,
      value: `${Number.isInteger(cores) ? cores : Number(cores.toFixed(3))} 核 x ${item.replicas ?? 0}`,
    }
  })
  const podCpuRows: RankRow[] = (cockpit?.podCpuUsageList ?? []).map((item) => ({
    label: item.podName,
    value: `${Number(item.value ?? 0).toFixed(2)} %`,
  }))
  const memRows: RankRow[] = (cockpit?.serviceMemoryLimit ?? []).map((item) => ({
    label: item.serviceName,
    value: `${Math.round(parseMemoryMiB(item.value))} MiB x ${item.replicas ?? 0}`,
  }))
  const podMemRows: RankRow[] = (cockpit?.podMemoryUsageList ?? []).map((item) => ({
    label: item.podName,
    value: `${Number(item.value ?? 0).toFixed(2)} %`,
  }))

  const appStopped = Math.max(0, appTotal - appRunning)
  const serviceStopped = Math.max(0, serviceTotal - serviceRunning)
  const containerRunning = podHealth?.running ?? 0

  return (
    <div className="global-page flex flex-col gap-[6px] bg-paper min-[1600px]:h-[calc(100vh-132px)]">
      <div className="flex flex-col gap-[6px] min-[1600px]:min-h-0 min-[1600px]:flex-1 min-[1600px]:flex-row">
        {/* 左侧 2×2 排行 */}
        <div className="grid min-h-0 grid-cols-2 grid-rows-2 gap-[6px] min-[1600px]:w-[29%] min-[1600px]:flex-none">
          <RankCard title="请求 CPU 最多服务" rows={cpuRows} className="h-[197px] min-[1600px]:h-auto" />
          <RankCard title="Pod CPU 使用率排行" rows={podCpuRows} className="h-[197px] min-[1600px]:h-auto" />
          <RankCard title="请求内存最多服务" rows={memRows} className="h-[197px] min-[1600px]:h-auto" />
          <RankCard title="Pod 内存使用率排行" rows={podMemRows} className="h-[197px] min-[1600px]:h-auto" />
        </div>

        {/* 中间：CPU/内存/网络 + 大圆 + 应用/服务/容器 */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-[6px]">
          <div className="grid h-[200px] flex-none grid-cols-3 gap-[6px] min-[1600px]:h-[25%]">
            <Card title="CPU">
              <LineChart
                series={[
                  {
                    color: PALETTE.blue,
                    points: cpuSeries,
                    name: nodeLabel,
                    tipValues: cpuSeries,
                    formatTip: (value) => `${value.toFixed(2)} %`,
                  },
                ]}
                labels={cpuLabels}
                fixedMax={100}
              />
            </Card>
            <Card title="内存">
              <LineChart
                series={[
                  {
                    color: PALETTE.blue,
                    points: memSeries,
                    name: nodeLabel,
                    tipValues: memTipValues,
                    formatTip: (value) => `${(value / 1024 / 1024).toFixed(2)} MiB`,
                  },
                ]}
                labels={memLabels}
                fixedMax={100}
              />
            </Card>
            <Card title="网络">
              <LineChart
                series={[
                  {
                    color: PALETTE.green,
                    points: netInSeries,
                    name: `${nodeLabel}-入站`,
                    tipValues: netInTipValues,
                    formatTip: formatRate,
                  },
                  {
                    color: PALETTE.blue,
                    points: netOutSeries,
                    name: `${nodeLabel}-出站`,
                    tipValues: netOutTipValues,
                    formatTip: formatRate,
                  },
                ]}
                labels={netInPoints.map((point) => point.timestamp)}
              />
            </Card>
          </div>
          <Card className="h-[594px] flex-none overflow-visible min-[1600px]:h-auto min-[1600px]:flex-1">
            <div className="flex h-full flex-col">
              <div className="h-[70%] min-h-0">
                <Decoration />
              </div>
              <div className="grid h-[30%] grid-cols-3 gap-[6px]">
                <StatRing
                  label="应用"
                  items={[
                    { name: '运行中', value: appRunning, color: PALETTE.green },
                    { name: '操作中', value: 0, color: RING_YELLOW },
                    { name: '已停止', value: appStopped, color: PALETTE.red },
                  ]}
                />
                <StatRing
                  label="服务"
                  items={[
                    { name: '运行中', value: serviceRunning, color: PALETTE.green },
                    { name: '操作中', value: 0, color: RING_YELLOW },
                    { name: '已停止', value: serviceStopped, color: PALETTE.red },
                  ]}
                />
                <StatRing
                  label="容器"
                  items={[
                    { name: '运行中', value: containerRunning, color: PALETTE.green },
                    // 与厂商一致：容器卡片只统计运行中/操作中
                    { name: '操作中', value: 0, color: RING_YELLOW },
                  ]}
                />
              </div>
            </div>
          </Card>
        </div>

        {/* 右侧资源告警 */}
        <Card
          title="资源告警（5分钟内）"
          className="h-[300px] flex-none min-[1600px]:h-full min-[1600px]:w-[29%]"
        >
          <div className="cockpit-alert h-full">
            <table className="data-table is-fixed-layout" style={{ width: '100%' }}>
              <thead>
                <tr>
                  <th style={{ width: '25%' }}>对象</th>
                  <th style={{ width: '25%' }}>策略</th>
                  <th style={{ width: '25%' }}>内容</th>
                  <th style={{ width: '25%' }}>时间</th>
                </tr>
              </thead>
              <tbody>
                {alertRecords.length === 0 ? (
                  <tr style={{ height: 155 }}>
                    <td colSpan={4} className="text-[14px] text-mute">
                      暂无数据
                    </td>
                  </tr>
                ) : (
                  alertRecords.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <span className="block truncate" title={row.targetName || ''}>
                          {row.targetName || '--'}
                        </span>
                      </td>
                      <td>
                        <span className="block truncate" title={row.strategyName || ''}>
                          {row.strategyName || '--'}
                        </span>
                      </td>
                      <td>
                        <span className="block truncate" title={recordContent(row)}>
                          {recordContent(row)}
                        </span>
                      </td>
                      <td>
                        <span className="whitespace-nowrap">
                          {formatDateTime(row.alertTime ?? row.startTime ?? row.createdAt)}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {/* 底部四组 */}
      <div className="grid h-[532px] flex-none grid-cols-2 grid-rows-2 gap-[6px] min-[1600px]:h-[34.4%] min-[1600px]:grid-cols-4 min-[1600px]:grid-rows-1">
        <Card title="集群节点状态">
          <NodePie segments={nodeSegments} />
        </Card>

        <Card title="镜像仓库服务">
          <div className="relative h-full">
            <div className="absolute left-1/2 top-[44%] aspect-square h-[51%] -translate-x-1/2 -translate-y-1/2">
              <LiquidCircle percent={harbor?.useRate ?? 0} textColor="#2f6b13" />
            </div>
            <div className="absolute inset-x-0 top-[75%] text-center text-[14px] text-ink/85">
              存储容量（
              {harbor
                ? `${Math.round((harbor.total - harbor.free) / 1024 ** 3)}G / ${Math.round(harbor.total / 1024 ** 3)}G`
                : '--'}
              ）
            </div>
            <div className="absolute inset-x-0 top-[84%] text-center text-[12px] text-ink/45">
              仓库组: {harbor?.projectNum ?? '--'}　镜像: {harbor?.imageNum ?? '--'}
            </div>
          </div>
        </Card>

        <Card title="集群系统服务">
          <div className="flex h-full flex-col">
            <div className="relative h-1/2 flex-none">
              <div className="absolute left-3 top-1 flex items-center gap-4">
                <span className="flex items-center gap-1.5 text-[14px] text-ink/75">
                  <span
                    className="h-3 w-[23px] flex-none rounded-[2px]"
                    style={{ backgroundColor: PALETTE.blue }}
                  />
                  运行中
                </span>
                <span className="flex items-center gap-1.5 text-[14px] text-ink/75">
                  <span
                    className="h-3 w-[23px] flex-none rounded-[2px]"
                    style={{ backgroundColor: PALETTE.red }}
                  />
                  异常
                </span>
              </div>
              <div className="absolute right-3 top-1 text-[14px] text-ink/85">
                服务 {systemNormal}/{systemTotal}
              </div>
              <div className="absolute left-1/2 top-[44%] aspect-square h-[70%] -translate-x-1/2 -translate-y-1/2">
                <Donut
                  percent={systemTotal > 0 ? systemNormal / systemTotal : 0}
                  color={PALETTE.blue}
                  secondColor={PALETTE.red}
                />
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-1.5">
              {systemServices.length === 0 ? (
                <div className="py-1 text-[14px] text-mute">暂无数据</div>
              ) : (
                systemServices.map((item) => (
                  <div
                    key={`${item.namespace || ''}-${item.name}`}
                    className="flex h-[22px] items-center text-[14px]"
                  >
                    <span className="min-w-0 flex-1 truncate pr-2 text-ink/65" title={item.name}>
                      {item.name || '--'}
                    </span>
                    <span className="whitespace-nowrap text-ink/85">
                      {item.normal ?? '--'} / {item.total ?? '--'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </Card>

        <Card title="容器健康率">
          <div className="flex h-full flex-col">
            <div className="relative h-1/2 flex-none">
              <div className="absolute left-1/2 top-1/2 aspect-square h-[82%] -translate-x-1/2 -translate-y-1/2">
                <LiquidCircle percent={podHealth?.normalRate ?? 0} textColor="#ffffff" textSize={13} />
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-1.5">
              {(podHealth?.podHealthRateList ?? []).length === 0 ? (
                <div className="py-1 text-[14px] text-mute">暂无数据</div>
              ) : (
                (podHealth?.podHealthRateList ?? []).map((item) => (
                  <div key={item.nodeName} className="grid h-[22px] grid-cols-12 items-center text-[14px]">
                    <span className="col-span-6 truncate pr-2 text-ink/65" title={item.nodeName}>
                      {item.nodeName || '--'}
                    </span>
                    <span className="col-span-2 whitespace-nowrap text-ink/85">
                      {item.health ?? '--'} / {item.total ?? '--'}
                    </span>
                    <span className="col-span-4 whitespace-nowrap text-right text-ink/85">
                      {item.total ? `${Math.round(((item.health ?? 0) / item.total) * 100)} %` : '--'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </Card>
      </div>
    </div>
  )
}
