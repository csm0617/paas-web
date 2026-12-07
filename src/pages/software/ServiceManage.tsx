import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Activity,
  Box,
  Check,
  CircleCheck,
  CirclePlus,
  CircleX,
  Filter,
  History,
  Info,
  Layers,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  SquareTerminal,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { dump } from 'js-yaml'
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { api, errorMessage } from '@/lib/api'
import { formatDate, formatNumber } from '@/lib/format'
import type { NodesResponse, ServiceItem, ServiceList } from '@/types'
import { AreaTrend } from '@/components/charts'
import { DateTimeRangePicker } from '@/components/DateTimeRangePicker'
import { DataTable, type Column } from '@/components/DataTable'
import {
  ActionMenu,
  Badge,
  Button,
  CopyText,
  Drawer,
  Field,
  KV,
  Modal,
  MultiSelect,
  PageToolbar,
  Panel,
  Select,
  TagList,
  Tip,
  useConfirm,
} from '@/components/ui'
import { toast } from '@/stores/toast'
import { cn } from '@/lib/utils'
import { HistoryLogModal } from '@/components/console/HistoryLogModal'

const ServiceConsole = lazy(() =>
  import('@/components/console/ServiceConsole').then((module) => ({ default: module.ServiceConsole })),
)

const ServiceConfigPanel = lazy(() => import('@/pages/software/ServiceConfigPage'))

function serviceName(service: ServiceItem) {
  return service.nameUs || service.nameFr
}

function pickName(value: string[] | string | null | undefined) {
  if (Array.isArray(value)) return value[0] || ''
  return value || ''
}

// 厂商后端各服务操作接口（详情/启停/扩缩容/监控/日志等）都以「服务标识」为准，
// 而不是页面展示的服务名称，这里统一取服务标识。
function serviceKey(service: ServiceItem) {
  return (
    pickName(service.relationServiceKey) ||
    service.deployment?.metadata?.name ||
    service.service?.metadata?.labels?.['name'] ||
    service.service?.metadata?.name ||
    serviceName(service)
  )
}

function imageOf(service: ServiceItem) {
  if (typeof service.imageInfo === 'string') return service.imageInfo
  if (service.imageInfo?.image) return service.imageInfo.image
  return '—'
}

function statusOf(service: ServiceItem) {
  const ready = service.deployment?.status?.readyReplicas ?? 0
  const desired = service.deployment?.spec?.replicas ?? 0
  if (service.terminated) return { label: 'STOPPED', tone: 'default' as const, ready, desired }
  if (ready > 0) return { label: 'RUNNING', tone: 'ok' as const, ready, desired }
  if (desired > 0) return { label: 'PENDING', tone: 'warn' as const, ready, desired }
  return { label: 'STOPPED', tone: 'default' as const, ready, desired }
}

// 与厂商筛选下拉一致：未授权 / 已授权 / 已过期 / 授权中 / 授权失败
const AUTH_FILTER_OPTIONS = [
  { value: 'none', label: '未授权' },
  { value: 'authorized', label: '已授权' },
  { value: 'expired', label: '已过期' },
  { value: 'pending', label: '授权中' },
  { value: 'failed', label: '授权失败' },
] as const

type AuthFilterValue = (typeof AUTH_FILTER_OPTIONS)[number]['value']

function authValueOf(service: ServiceItem): AuthFilterValue {
  const auth = (service.serviceAuth as { auth?: number } | null | undefined)?.auth
  if (auth === 1) return 'authorized'
  if (auth === 2) return 'expired'
  if (auth === 3) return 'pending'
  if (auth === 4) return 'failed'
  return 'none'
}

const MONITOR_RANGES = [
  { key: 'ONE_HOURS', label: '最近1小时' },
  { key: 'SIX_HOURS', label: '最近6小时' },
  { key: 'TWENTY_FOUR_HOURS', label: '最近24小时' },
  { key: 'SEVEN_DAY', label: '最近7天' },
  { key: 'THIRTY_DAY', label: '最近30天' },
] as const

type MonitorRange = (typeof MONITOR_RANGES)[number]['key']

interface ServiceEventItem {
  reason?: string
  message?: string
  lastTimestamp?: string
}

const OK_EVENT_REASONS = [
  'Created',
  'Started',
  'Pulling',
  'Pulled',
  'SuccessfulCreate',
  'Scheduled',
  'SuccessfulDelete',
]

interface MonitorPoint {
  timestamp?: string
  floatValue?: string | null
  value?: string | null
}

interface MonitorSeries {
  podName?: string
  metrics?: MonitorPoint[]
}

interface MonitorData {
  cpu?: MonitorSeries[]
  memory?: MonitorSeries[]
  outboundNetwork?: MonitorSeries[]
  inboundNetwork?: MonitorSeries[]
  diskReadIo?: MonitorSeries[]
  diskWriteIo?: MonitorSeries[]
}

function repoPath(image: string) {
  const slash = image.indexOf('/')
  if (slash < 0) return image
  const first = image.slice(0, slash)
  return first.includes('.') || first.includes(':') ? image.slice(slash + 1) : image
}

function monitorTrend(list: MonitorSeries[] | undefined, factor = 1, pod?: string) {
  const seen = new Set<string>()
  const source = pod ? (list ?? []).filter((series) => series.podName === pod) : (list ?? [])
  const unique = source.filter((series) => {
    if (!series.podName) return true
    if (seen.has(series.podName)) return false
    seen.add(series.podName)
    return true
  })
  const span = monitorTimeSpan(source)
  return unique.slice(0, 4).map((series, index) => ({
    name: series.podName || `SERIES ${index + 1}`,
    points: (series.metrics ?? [])
      .filter((point) => point.floatValue !== null && point.floatValue !== undefined && Number.isFinite(Number(point.floatValue)))
      .map((point) => {
        const value = Number(point.floatValue) * factor
        return { ...monitorPointLabel(point.timestamp, span), value }
      }),
  }))
}

function monitorTimeSpan(list: MonitorSeries[] | undefined) {
  let min = Infinity
  let max = -Infinity
  ;(list ?? []).forEach((series) => {
    ;(series.metrics ?? []).forEach((point) => {
      const time = point.timestamp ? new Date(point.timestamp).getTime() : Number.NaN
      if (!Number.isFinite(time)) return
      if (time < min) min = time
      if (time > max) max = time
    })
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

function sumTrend(list: MonitorSeries[] | undefined, factor = 1) {
  const values = new Map<string, number>()
  ;(list ?? []).forEach((series) => {
    ;(series.metrics ?? []).forEach((point) => {
      const raw = point.floatValue
      if (raw === null || raw === undefined || !Number.isFinite(Number(raw))) return
      const key = point.timestamp || ''
      values.set(key, (values.get(key) ?? 0) + Number(raw) * factor)
    })
  })
  const span = monitorTimeSpan(list)
  return Array.from(values.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([timestamp, value]) => ({ ...monitorPointLabel(timestamp, span), value }))
}

const CREATE_INPUT = 'field h-[32px] rounded-none border-line-strong bg-paper-2 text-[14px]'
const CREATE_SELECT = 'h-[32px] rounded-none border-line-strong bg-paper-2 text-[14px]'

const RESOURCE_PRESETS = [
  { key: '1X', memory: '128M 内存', cpu: '0.1~0.5CPU', memoryMin: '100', memoryMax: '128', cpuMin: '0.1', cpuMax: '0.5' },
  { key: '4X', memory: '1GB 内存', cpu: '0.4~1CPU', memoryMin: '800', memoryMax: '1024', cpuMin: '0.4', cpuMax: '1' },
  { key: '8X', memory: '2GB 内存', cpu: '0.8~1CPU', memoryMin: '1600', memoryMax: '2048', cpuMin: '0.8', cpuMax: '1' },
  { key: '16X', memory: '4GB 内存', cpu: '1CPU', memoryMin: '3200', memoryMax: '4096', cpuMin: '1', cpuMax: '1' },
  { key: '32X', memory: '8GB 内存', cpu: '2CPU', memoryMin: '6400', memoryMax: '8192', cpuMin: '2', cpuMax: '2' },
]

const POD_ENV_OPTIONS = [
  { value: 'NodeName', label: 'NodeName' },
  { value: 'PodName', label: 'PodName' },
  { value: 'NameSpace', label: 'NameSpace' },
  { value: 'NodeIP', label: 'NodeIP' },
  { value: 'PodIP', label: 'PodIP' },
  { value: 'ServiceAccountName', label: 'ServiceAccountName' },
]

const POD_ENV_PATHS: Record<string, string> = {
  NodeName: 'spec.nodeName',
  PodName: 'metadata.name',
  NameSpace: 'metadata.namespace',
  NodeIP: 'status.hostIP',
  PodIP: 'status.podIP',
  ServiceAccountName: 'spec.serviceAccountName',
}

// 厂商行为：填写服务标识时自动带上该环境变量，且不可编辑/删除
const SERVICE_NAME_ENV = '_SERVICE_NAME'

interface CreateFormState {
  serviceName: string
  nameUs: string
  nameFr: string
  serviceKey: string
  serviceType: '后台服务' | '前台服务'
  serverKeys: string[]
  imageName: string
  imageTagName: string
  priority: string
  arch: '1' | '2'
  preset: string
  memoryMin: string
  memoryMax: string
  cpuMin: string
  cpuMax: string
  gpuMin: string
  gpuMax: string
  ports: Array<{ port: string; protocol: string }>
  /** NodePort 端口（按访问方式行索引保存，未填则自动分配） */
  nodePortList: Array<{ nodePort: string }>
  files: Array<{ mountPath: string; configMap: string; files: string[] }>
  entryMode: 'default' | 'custom'
  commands: string[]
  commandMode: 'default' | 'custom'
  args: string[]
  nodePort: '0' | '1'
  scheduleMode: 'default' | 'host'
  hostName: string
}

const emptyCreateForm: CreateFormState = {
  serviceName: '',
  nameUs: '',
  nameFr: '',
  serviceKey: '',
  serviceType: '后台服务',
  serverKeys: [],
  imageName: '',
  imageTagName: '',
  priority: '',
  arch: '1',
  preset: '1X',
  // 默认值与 1X 预设保持一致（厂商 1X：128M 内存 / 0.1-0.5CPU）
  memoryMin: '100',
  memoryMax: '128',
  cpuMin: '0.1',
  cpuMax: '0.5',
  gpuMin: '1',
  gpuMax: '1',
  ports: [],
  nodePortList: [],
  files: [],
  entryMode: 'default',
  commands: [],
  commandMode: 'default',
  args: [],
  nodePort: '0',
  scheduleMode: 'default',
  hostName: '',
}

const REGISTRY_PREFIX = '172.16.209.25:1080'

// 与厂商一致：创建服务提交的是 Deployment + Service 的 YAML 模板
function buildCreateTemplate(form: CreateFormState, env: Array<Record<string, unknown>>) {
  const key = form.serviceKey.trim()
  const image = `${REGISTRY_PREFIX}/${form.imageName}:${form.imageTagName}`
  const ports = form.ports
    .map((row) => ({ port: Number(row.port), protocol: (row.protocol || 'TCP').toUpperCase() }))
    .filter((row) => Number.isFinite(row.port) && row.port > 0)
  const volumeMounts: Array<Record<string, unknown>> = [
    { name: 'localtime', mountPath: '/etc/localtime' },
    { name: 'zoneinfo', mountPath: '/usr/share/zoneinfo' },
  ]
  const volumes: Array<Record<string, unknown>> = [
    { name: 'localtime', hostPath: { path: '/etc/localtime', type: '' } },
    { name: 'zoneinfo', hostPath: { path: '/usr/share/zoneinfo', type: '' } },
  ]
  form.files.forEach((row, index) => {
    const fileNames = row.files.map((file) => file.trim()).filter(Boolean)
    if (!row.configMap || fileNames.length === 0 || !row.mountPath.trim()) return
    const name = `${key}-configmap-volume-${index + 1}`
    volumes.push({
      name,
      configMap: {
        name: row.configMap,
        items: fileNames.map((file) => ({ key: file, path: file })),
        defaultMode: 420,
      },
    })
    fileNames.forEach((file) => {
      volumeMounts.push({ name, mountPath: `${row.mountPath.trim()}/${file}`, subPath: file })
    })
  })
  const deployment = {
    apiVersion: 'apps/v1',
    kind: 'Deployment',
    metadata: { name: key, labels: {}, namespace: 'gaop-namespace' },
    spec: {
      replicas: 1,
      selector: { matchLabels: { name: key } },
      strategy: { type: 'Recreate' },
      template: {
        metadata: {
          labels: {},
          annotations: {
            'gaop/serviceName': key,
            'gaop/serviceType': form.serviceType,
            'gaop/serviceLabel': form.serviceName.trim(),
            'gaop/updateTimestamp': String(Date.now()),
            'gaop/serviceRole': form.serverKeys.join(','),
          },
        },
        spec: {
          containers: [
            {
              name: key,
              image,
              ports: ports.map((row) => ({ containerPort: row.port, protocol: row.protocol })),
              env,
              resources: {
                requests: {
                  memory: `${form.memoryMin}Mi`,
                  cpu: `${Math.round(Number(form.cpuMin) * 1000)}m`,
                  ...(form.arch === '2' ? { 'nvidia.com/gpu': String(Number(form.gpuMin) || 1) } : {}),
                },
                limits: {
                  memory: `${form.memoryMax}Mi`,
                  cpu: `${Math.round(Number(form.cpuMax) * 1000)}m`,
                  ...(form.arch === '2' ? { 'nvidia.com/gpu': String(Number(form.gpuMax || form.gpuMin) || 1) } : {}),
                },
              },
              command: form.entryMode === 'custom' ? form.commands.map((item) => item.trim()).filter(Boolean) : [],
              args: form.commandMode === 'custom' ? form.args.map((item) => item.trim()).filter(Boolean) : [],
              imagePullPolicy: 'IfNotPresent',
              volumeMounts,
            },
          ],
          nodeSelector:
            form.scheduleMode === 'host' && form.hostName ? { 'kubernetes.io/hostname': form.hostName } : {},
          serviceAccountName: 'gaop-operator',
          volumes,
          affinity: {},
          tolerations: [],
          priorityClassName: form.priority || '',
        },
      },
    },
  }
  const service = {
    apiVersion: 'v1',
    kind: 'Service',
    metadata: { name: key, labels: { name: key }, namespace: 'gaop-namespace' },
    spec: {
      ...(form.nodePort === '1' ? { type: 'NodePort' } : {}),
      ports: ports.map((row, index) => {
        const nodePort = Number(form.nodePortList[index]?.nodePort)
        return {
          name: `${row.protocol.toLowerCase()}-${key}-${index}`,
          port: row.port,
          protocol: row.protocol,
          targetPort: row.port,
          ...(form.nodePort === '1' && Number.isFinite(nodePort) && nodePort > 0 ? { nodePort } : {}),
        }
      }),
      selector: { name: key },
    },
  }
  return `${dump(deployment)}---\n${dump(service)}`
}

function CreateField({ label, required, children }: { label: string; required?: boolean; children: ReactNode }) {
  return (
    <div className="flex items-start gap-2.5">
      <div className="w-[110px] flex-none pt-[7px] text-[14px] leading-4 text-ink">
        {required && <span className="mr-1 text-danger">*</span>}
        {label}:
      </div>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}

function RadioDot({ checked, onChange, children }: { checked: boolean; onChange: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onChange} className="inline-flex items-center gap-2 text-[14px] text-ink/85">
      <span className="radio-dot flex h-4 w-4 flex-none items-center justify-center rounded-full border border-signal transition-colors">
        {checked && <span className="h-2 w-2 rounded-full bg-signal" />}
      </span>
      {children}
    </button>
  )
}

/** 厂商创建服务表格行：整体左右各外扩 12px，单元格内左右各留 12px，列宽按百分比 */
const CREATE_CELL = 'px-3'
const CREATE_TABLE_ROW = '-mx-3 flex items-center'

function MultiSelectBox({
  value,
  options,
  onChange,
  placeholder,
}: {
  value: string[]
  options: string[]
  onChange: (value: string[]) => void
  placeholder?: string
}) {
  const [open, setOpen] = useState(false)
  const [keyword, setKeyword] = useState('')
  const ref = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) {
        setOpen(false)
        setKeyword('')
      }
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      // 捕获阶段拦截，避免关闭下拉时同时关掉外层弹窗
      event.stopPropagation()
      setOpen(false)
      setKeyword('')
    }
    document.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [open])

  const list = options.filter((option) => option.toLowerCase().includes(keyword.toLowerCase()))

  return (
    <div ref={ref} className="relative">
      <div className={cn(CREATE_INPUT, 'flex min-h-[32px] flex-wrap items-center gap-1 py-[2px]')}>
        {value.map((item) => (
          <span
            key={item}
            className="inline-flex items-center gap-1 border border-line-strong bg-paper-2 px-1.5 py-[1px] text-[12px] text-ink"
          >
            {item}
            <button
              type="button"
              onClick={() => onChange(value.filter((entry) => entry !== item))}
              className="text-ink/70 transition-colors hover:text-ink"
            >
              <X size={10} />
            </button>
          </span>
        ))}
        <input
          value={keyword}
          onChange={(event) => {
            setKeyword(event.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          placeholder={value.length === 0 ? placeholder : ''}
          className="h-5 min-w-[80px] flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-mute"
        />
        {value.length > 0 ? (
          <button
            type="button"
            title="清空"
            onClick={(event) => {
              event.stopPropagation()
              onChange([])
            }}
            className="flex-none text-mute transition-colors hover:text-ink"
          >
            <CircleX size={12} />
          </button>
        ) : (
          <Search size={12} className="flex-none text-mute" />
        )}
      </div>
      {open && (
        <div className="absolute left-0 right-0 top-full z-30 mt-0.5 max-h-[180px] overflow-auto border border-line-strong bg-paper-2 py-1 shadow-[0_10px_30px_rgba(0,0,0,0.5)]">
          {list.length > 0 ? (
            list.map((option) => {
              const checked = value.includes(option)
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => {
                    onChange(checked ? value.filter((entry) => entry !== option) : [...value, option])
                    setKeyword('')
                  }}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 px-2 py-1.5 text-left text-[14px] transition-colors',
                    checked
                      ? 'bg-signal/15 text-signal hover:bg-signal/20'
                      : 'text-ink-3 hover:bg-line/40 hover:text-ink',
                  )}
                >
                  <span className="truncate">{option}</span>
                  {checked && <Check size={12} className="flex-none text-signal" />}
                </button>
              )
            })
          ) : (
            <div className="px-2 py-1.5 text-[14px] text-mute">无匹配项</div>
          )}
        </div>
      )}
    </div>
  )
}

export default function ServiceManagePage() {
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const [keyword, setKeyword] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [authFilter, setAuthFilter] = useState<AuthFilterValue[]>([])
  const [authDraft, setAuthDraft] = useState<AuthFilterValue[]>([])
  const [authFilterOpen, setAuthFilterOpen] = useState(false)
  const [importing, setImporting] = useState(false)
  const importRef = useRef<HTMLInputElement | null>(null)
  const [detail, setDetail] = useState<ServiceItem | null>(null)
  const [scaleTarget, setScaleTarget] = useState<ServiceItem | null>(null)
  const [restartTarget, setRestartTarget] = useState<ServiceItem | null>(null)
  const [monitorTarget, setMonitorTarget] = useState<ServiceItem | null>(null)
  const [monitorRange, setMonitorRange] = useState<MonitorRange>('ONE_HOURS')
  const [monitorCustom, setMonitorCustom] = useState(false)
  const [monitorStart, setMonitorStart] = useState('')
  const [monitorEnd, setMonitorEnd] = useState('')
  const [monitorMode, setMonitorMode] = useState<'1' | '2'>('1')
  const [monitorPod, setMonitorPod] = useState('')
  const [versionTarget, setVersionTarget] = useState<ServiceItem | null>(null)
  const [versionImage, setVersionImage] = useState('')
  const [versionTag, setVersionTag] = useState('')
  const [versionCurrentTag, setVersionCurrentTag] = useState('')
  const [versionStrategy, setVersionStrategy] = useState<'1' | '2'>('2')
  const [eventTarget, setEventTarget] = useState('')
  const [configTarget, setConfigTarget] = useState<ServiceItem | null>(null)
  const [scaleValue, setScaleValue] = useState(1)
  const [consoleState, setConsoleState] = useState<{
    service: string
    mode: 'history' | 'logs' | 'terminal'
  } | null>(null)
  const [historyTarget, setHistoryTarget] = useState<string | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [createForm, setCreateForm] = useState<CreateFormState>(emptyCreateForm)
  const [envRows, setEnvRows] = useState<Array<{ name: string; type: string; value: string }>>([])
  const [keyExists, setKeyExists] = useState(false)

  const query = useQuery({
    queryKey: ['services'],
    queryFn: () => api.get<ServiceList>('/v1/service', { page: 1, size: 100 }),
    refetchInterval: 30_000,
  })

  const services = query.data?.services ?? []

  const restartQuery = useQuery({
    queryKey: ['restart-info', restartTarget ? serviceKey(restartTarget) : ''],
    queryFn: () =>
      api.get<Array<{ podName?: string; createTime?: number; restartCount?: number }>>('/v1/service/restartInfo', {
        serviceName: restartTarget ? serviceKey(restartTarget) : '',
      }),
    enabled: !!restartTarget,
  })

  const serviceEventsQuery = useQuery({
    queryKey: ['service-events', eventTarget],
    queryFn: () => api.get<ServiceEventItem[]>('/v1/service/event', { name: eventTarget }),
    enabled: !!eventTarget,
  })

  const monitorQuery = useQuery({
    queryKey: [
      'service-monitor',
      monitorTarget ? serviceKey(monitorTarget) : '',
      monitorCustom ? `${monitorStart}~${monitorEnd}` : monitorRange,
    ],
    queryFn: () =>
      api.get<MonitorData>(
        '/v1/pub/serviceMonitor',
        monitorCustom
          ? {
              namespace: monitorTarget?.service?.metadata?.namespace || 'gaop-namespace',
              name: monitorTarget ? serviceKey(monitorTarget) : '',
              queryTimeType: false,
              start: monitorStart ? new Date(monitorStart).toISOString() : undefined,
              end: monitorEnd ? new Date(monitorEnd).toISOString() : undefined,
            }
          : {
              namespace: monitorTarget?.service?.metadata?.namespace || 'gaop-namespace',
              name: monitorTarget ? serviceKey(monitorTarget) : '',
              queryTimeType: true,
              timeType: monitorRange,
            },
      ),
    enabled: !!monitorTarget && (!monitorCustom || (!!monitorStart && !!monitorEnd)),
  })

  useEffect(() => {
    if (!monitorTarget) return
    setMonitorRange('ONE_HOURS')
    setMonitorCustom(false)
    setMonitorStart('')
    setMonitorEnd('')
    setMonitorMode('1')
    setMonitorPod('')
  }, [monitorTarget])

  const monitorPods = Array.from(
    new Set((monitorQuery.data?.cpu ?? []).map((series) => series.podName || '').filter(Boolean)),
  )
  const monitorPodKey = monitorPods.join('|')

  useEffect(() => {
    if (!monitorPods.length) return
    setMonitorPod((prev) => (prev && monitorPods.includes(prev) ? prev : monitorPods[0]))
  }, [monitorPodKey])

  const combined = monitorMode === '1'
  const cpuSeries = combined
    ? [{ name: 'CPU', points: sumTrend(monitorQuery.data?.cpu, 1000) }]
    : monitorTrend(monitorQuery.data?.cpu, 1000, monitorPod)
  const memorySeries = combined
    ? [{ name: '内存', points: sumTrend(monitorQuery.data?.memory, 1 / 1024 / 1024) }]
    : monitorTrend(monitorQuery.data?.memory, 1 / 1024 / 1024, monitorPod)
  const networkSeries = combined
    ? [
        { name: '网络-入站', points: sumTrend(monitorQuery.data?.inboundNetwork, 1 / 1024) },
        { name: '网络-出站', points: sumTrend(monitorQuery.data?.outboundNetwork, 1 / 1024) },
      ]
    : [
        ...monitorTrend(monitorQuery.data?.inboundNetwork, 1 / 1024, monitorPod).map((series) => ({
          ...series,
          name: `${series.name}-入站`,
        })),
        ...monitorTrend(monitorQuery.data?.outboundNetwork, 1 / 1024, monitorPod).map((series) => ({
          ...series,
          name: `${series.name}-出站`,
        })),
      ]
  const diskSeries = combined
    ? [
        { name: '磁盘-读', points: sumTrend(monitorQuery.data?.diskReadIo, 1 / 1024) },
        { name: '磁盘-写', points: sumTrend(monitorQuery.data?.diskWriteIo, 1 / 1024) },
      ]
    : [
        ...monitorTrend(monitorQuery.data?.diskReadIo, 1 / 1024, monitorPod).map((series) => ({
          ...series,
          name: `${series.name}-读`,
        })),
        ...monitorTrend(monitorQuery.data?.diskWriteIo, 1 / 1024, monitorPod).map((series) => ({
          ...series,
          name: `${series.name}-写`,
        })),
      ]

  const versionTagsQuery = useQuery({
    queryKey: ['version-tags', versionImage],
    queryFn: () =>
      api.get<{ list: Array<{ name: string }> }>('/v1/image/tagInfo', {
        imageName: repoPath(versionImage),
        page: 1,
        size: 200,
      }),
    enabled: !!versionTarget && !!versionImage,
  })

  const versionMutation = useMutation({
    mutationFn: async () => {
      if (!versionTarget) throw new Error('未选择服务')
      if (!versionImage.trim() || !versionTag.trim()) throw new Error('请选择目标版本')
      if (versionTag === versionCurrentTag) throw new Error('目标版本不能与当前版本相同')
      return api.put('/v1/service/rollingUpdate', {
        name: serviceKey(versionTarget),
        version: `${versionImage.trim()}:${versionTag.trim()}`,
        type: Number(versionStrategy),
      })
    },
    onSuccess: () => {
      toast.success('镜像版本已切换', 'Deployment 将触发滚动更新')
      setVersionTarget(null)
      queryClient.invalidateQueries({ queryKey: ['services'] })
    },
    onError: (error) => toast.error('版本切换失败', errorMessage(error)),
  })

  function openVersion(service: ServiceItem) {
    const image =
      service.deployment?.spec?.template?.spec?.containers?.[0]?.image ||
      (typeof service.imageInfo === 'string' ? service.imageInfo : service.imageInfo?.image) ||
      ''
    const colon = image.lastIndexOf(':')
    const slash = image.lastIndexOf('/')
    if (colon > slash) {
      setVersionImage(image.slice(0, colon))
      setVersionCurrentTag(image.slice(colon + 1))
    } else {
      setVersionImage(image)
      setVersionCurrentTag('')
    }
    setVersionTag('')
    setVersionTarget(service)
  }

  const imagesQuery = useQuery({
    queryKey: ['service-create-images'],
    queryFn: () =>
      api.get<{ list: Array<{ name: string; lastVersion?: string }>; total: number }>('/v1/image/imageList', {
        page: 1,
        size: 300,
      }),
    enabled: createOpen,
  })
  const nodesQuery = useQuery({
    queryKey: ['service-create-nodes'],
    queryFn: () => api.get<NodesResponse>('/cloud/nodes'),
    enabled: createOpen,
  })
  const tagsQuery = useQuery({
    queryKey: ['service-create-tags', createForm.imageName],
    queryFn: () =>
      api.get<{ list: Array<{ name: string }>; total: number }>('/v1/image/tagInfo', {
        imageName: createForm.imageName,
        page: 1,
        size: 100,
      }),
    enabled: createOpen && !!createForm.imageName,
  })
  // 厂商行为：选定镜像版本后，按镜像内的环境变量与暴露端口自动填充表单
  const createImageName = createForm.imageName
  const imageEnvQuery = useQuery({
    queryKey: ['service-create-image-env', createImageName, createForm.imageTagName],
    queryFn: () =>
      api.get<Array<{ name?: string; value?: string }>>('/v1/image/image_env', {
        tag: createForm.imageTagName,
        name: createImageName,
      }),
    enabled: createOpen && !!createForm.imageName && !!createForm.imageTagName,
  })
  const imageExposeQuery = useQuery({
    queryKey: ['service-create-image-expose', createImageName, createForm.imageTagName],
    queryFn: () =>
      api.get<{ list?: Array<{ port?: number | string; protocol?: string }> }>('/v1/image/expose', {
        tag: createForm.imageTagName,
        name: createImageName,
      }),
    enabled: createOpen && !!createForm.imageName && !!createForm.imageTagName,
  })
  // 选完镜像自动带入第一个版本（厂商行为）
  useEffect(() => {
    const list = tagsQuery.data?.list
    if (!list?.length) return
    setCreateForm((prev) => (prev.imageTagName ? prev : { ...prev, imageTagName: list[0].name }))
  }, [tagsQuery.data])
  // 按镜像环境变量自动填充，PATH 除外，_SERVICE_NAME 保留在首行
  useEffect(() => {
    const list = imageEnvQuery.data
    if (!Array.isArray(list)) return
    setEnvRows((prev) => {
      const keep = prev.length > 0 && prev[0].name === SERVICE_NAME_ENV ? prev[0] : null
      const rows = list
        .filter((item) => item.name && item.name !== 'PATH')
        .map((item) => ({ name: item.name || '', type: '普通变量', value: item.value ?? '' }))
      return keep ? [keep, ...rows] : rows
    })
  }, [imageEnvQuery.data])
  // 按镜像暴露端口自动填充，无端口时保留一行空行
  useEffect(() => {
    const list = imageExposeQuery.data?.list
    if (!list) return
    setCreateForm((prev) => ({
      ...prev,
      ports: list.length
        ? list.map((item) => ({ port: String(item.port ?? ''), protocol: (item.protocol || 'TCP').toUpperCase() }))
        : prev.ports.length
          ? prev.ports
          : [{ port: '', protocol: 'TCP' }],
    }))
  }, [imageExposeQuery.data])
  const serviceKeysQuery = useQuery({
    queryKey: ['service-create-keys'],
    queryFn: () => api.get<string[]>('/v1/pub/serviceKeyList', { name: '', serviceName: '' }),
    enabled: createOpen,
  })
  const configMapsQuery = useQuery({
    queryKey: ['service-create-configmaps'],
    queryFn: () =>
      api.get<{ items?: Array<{ metadata?: { name?: string }; data?: Record<string, unknown> | null }> }>(
        '/v1/config_map',
      ),
    enabled: createOpen,
  })

  const imageOptions = useMemo(() => (imagesQuery.data?.list ?? []).map((item) => item.name), [imagesQuery.data])

  const tagOptions = useMemo(() => (tagsQuery.data?.list ?? []).map((item) => item.name), [tagsQuery.data])
  const nodeOptions = nodesQuery.data?.nodes?.nodes ?? []
  // 与厂商一致：资源优先级固定为 无/低/中/高/极高
  const priorityOptions = [
    { value: '', label: '无' },
    { value: 'low-priority', label: '低' },
    { value: 'mid-priority', label: '中' },
    { value: 'high-priority', label: '高' },
    { value: 'top-high-priority', label: '极高' },
  ]
  const serviceKeyOptions = useMemo(() => serviceKeysQuery.data ?? [], [serviceKeysQuery.data])
  const configMaps = useMemo(() => configMapsQuery.data?.items ?? [], [configMapsQuery.data])
  const configMapOptions = useMemo(
    () =>
      configMaps
        .map((item) => item.metadata?.name || '')
        .filter(Boolean)
        .map((name) => ({ value: name, label: name })),
    [configMaps],
  )
  const configMapFileOptions = (name: string) => {
    const map = configMaps.find((item) => item.metadata?.name === name)
    return Object.keys(map?.data ?? {}).map((key) => ({ value: key, label: key }))
  }
  // 与厂商一致：服务标识实时校验
  const serviceKeyError =
    createForm.serviceKey.trim() && !/^[a-z][a-z0-9-]{1,43}[a-z0-9]$/.test(createForm.serviceKey.trim())
      ? '服务标识只能包含小写字母、数字、中划线，且以小写字母开头，小写字母或数字结尾，字符长度在3~45之间'
      : keyExists
        ? '服务标识已存在'
        : ''
  // 与厂商一致：X86 预设与自定义资源相互独立，未切到自定义时显示厂商默认区间
  const customPreset = createForm.preset === 'custom'
  const activateCustom = () =>
    setCreateForm((prev) =>
      prev.preset === 'custom'
        ? prev
        : { ...prev, preset: 'custom', memoryMin: '100', memoryMax: '100', cpuMin: '0.5', cpuMax: '0.5' },
    )
  // 与厂商一致：服务名称实时校验
  const serviceNameError = !createForm.serviceName.trim()
    ? ''
    : /^\d/.test(createForm.serviceName.trim())
      ? '服务名称不能以数字开头'
      : createForm.serviceName.trim().length > 100
        ? '服务名称不能超过100字符'
        : ''
  // 与厂商一致：环境变量名规则（首字符、字符集、长度、重复）
  const envNameErrorOf = (name: string) => {
    const value = name.trim()
    if (!value) return ''
    if (envRows.filter((row) => row.name.trim() === value).length > 1) return '填写的值重复'
    if (!/^[a-zA-Z_-]/.test(value)) return '变量名只能以字母、下划线、中划线作为开头'
    if (!/^[a-zA-Z0-9-_.]+$/.test(value)) return '变量名只能由字母、数组、下划线、中划线、小数点组成'
    if (value.length < 2 || value.length > 63) return '变量名长度在2~63个字符之间'
    return ''
  }
  // 与厂商一致：端口、NodePort、挂载目录的逐行校验
  const portErrorOf = (index: number) => {
    const value = Number(createForm.ports[index]?.port)
    if (!value) return ''
    if (value > 65535) return '端口值应在1~65535之间'
    if (createForm.ports.some((row, i) => i !== index && Number(row.port) === value)) return '已填写过该端口'
    return ''
  }
  const nodePortErrorOf = (index: number) => {
    const value = Number(createForm.nodePortList[index]?.nodePort)
    if (!value) return ''
    if (value < 10000 || value > 65535) return '端口值应在10000~65535之间'
    if (createForm.nodePortList.some((item, i) => i !== index && Number(item.nodePort) === value)) {
      return '已填写过该端口'
    }
    return ''
  }
  const mountPathErrorOf = (index: number) => {
    const value = createForm.files[index]?.mountPath.trim() || ''
    if (!value) return ''
    return /^\/[0-9a-zA-Z\-_/]+$/.test(value) ? '' : '以/开头，由数字、字母、中划线、下划线组成！'
  }
  // 与厂商一致：服务标识唯一性查重（300ms 防抖）
  useEffect(() => {
    if (!createOpen) return
    const key = createForm.serviceKey.trim()
    setKeyExists(false)
    if (!/^[a-z][a-z0-9-]{1,43}[a-z0-9]$/.test(key)) return
    let cancelled = false
    const timer = window.setTimeout(async () => {
      try {
        const exists = await api.get<unknown>(`/cloud/services/${key}/existence`)
        if (!cancelled && exists) setKeyExists(true)
      } catch {
        /* 查重失败不阻塞提交 */
      }
    }, 300)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [createForm.serviceKey, createOpen])

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    return services.filter((service) => {
      if (authFilter.length > 0 && !authFilter.includes(authValueOf(service))) return false
      if (!q) return true
      const name = serviceName(service).toLowerCase()
      return (
        name.includes(q) ||
        serviceKey(service).toLowerCase().includes(q) ||
        imageOf(service).toLowerCase().includes(q) ||
        (service.softwareNameList ?? []).some((item) => item.toLowerCase().includes(q))
      )
    })
  }, [services, keyword, authFilter])

  const actionMutation = useMutation({
    mutationFn: async ({ path, names, body }: { path: string; names: string[]; body?: unknown }) => {
      if (path === '/v1/service') return api.del('/v1/service', body ?? names)
      return api.put(path, body ?? names)
    },
    onSuccess: (_data, variables) => {
      toast.success('操作已下发', `${variables.names.length} 个服务的变更请求已提交至集群`)
      setSelected([])
      queryClient.invalidateQueries({ queryKey: ['services'] })
    },
    onError: (error) => toast.error('操作失败', errorMessage(error)),
  })

  const scaleMutation = useMutation({
    mutationFn: ({ name, scale }: { name: string; scale: number }) =>
      api.put('/v1/service/scale', undefined, { serviceName: name, scale }),
    onSuccess: () => {
      toast.success('副本数已更新')
      setScaleTarget(null)
      queryClient.invalidateQueries({ queryKey: ['services'] })
    },
    onError: (error) => toast.error('扩缩容失败', errorMessage(error)),
  })

  const createMutation = useMutation({
    mutationFn: async () => {
      if (!createForm.serviceName.trim()) throw new Error('服务名称不能为空')
      if (/^\d/.test(createForm.serviceName.trim())) throw new Error('服务名称不能以数字开头')
      if (createForm.serviceName.trim().length > 100) throw new Error('服务名称不能超过100字符')
      if (!createForm.serviceKey.trim()) throw new Error('请输入服务标识')
      if (!/^[a-z][a-z0-9-]{1,43}[a-z0-9]$/.test(createForm.serviceKey.trim())) {
        throw new Error('服务标识只能包含小写字母、数字、中划线，且以小写字母开头，小写字母或数字结尾，字符长度在3~45之间')
      }
      if (keyExists) throw new Error('服务标识已存在')
      if (!createForm.imageName || !createForm.imageTagName) throw new Error('请选择镜像与版本')
      if (!createForm.ports.some((row) => Number(row.port) > 0)) throw new Error('请至少填写一个容器端口')
      const portNumbers = createForm.ports.map((row) => Number(row.port)).filter((value) => value > 0)
      if (portNumbers.some((value) => value > 65535)) throw new Error('端口值应在1~65535之间')
      if (new Set(portNumbers).size !== portNumbers.length) throw new Error('已填写过该端口')
      if (createForm.nodePort === '1') {
        const filled = createForm.nodePortList.map((item) => Number(item.nodePort)).filter((value) => value > 0)
        if (filled.some((value) => value < 10000 || value > 65535)) throw new Error('端口值应在10000~65535之间')
        if (new Set(filled).size !== filled.length) throw new Error('已填写过该端口')
        // 与厂商一致：校验 NodePort 是否已被其他服务占用
        try {
          const used = await api.get<Array<{ port?: number | string; name?: string }> | null>('/v1/pub/nodePortUsed')
          const list = Array.isArray(used) ? used : []
          for (const value of filled) {
            const hit = list.find((item) => Number(item.port) === value)
            if (hit) throw new Error(`该端口已被${hit.name || ''}占用`)
          }
        } catch (error) {
          if (error instanceof Error && error.message.startsWith('该端口已被')) throw error
        }
      }
      if (createForm.entryMode === 'custom' && createForm.commands.every((item) => !item.trim())) {
        throw new Error('至少添加一个命令')
      }
      if (createForm.commandMode === 'custom' && createForm.args.every((item) => !item.trim())) {
        throw new Error('至少添加一个命令')
      }
      for (const row of envRows) {
        if (!row.name.trim() && row.value.trim()) throw new Error('请填写变量名')
        const envError = envNameErrorOf(row.name)
        if (envError) throw new Error(envError)
        if (row.name.trim() && !row.value.trim()) throw new Error('环境变量的值不能为空')
      }
      for (const row of createForm.files) {
        if (!row.configMap || row.files.length === 0) continue
        if (!/^\/[0-9a-zA-Z\-_/]+$/.test(row.mountPath.trim())) {
          throw new Error('以/开头，由数字、字母、中划线、下划线组成！')
        }
      }
      const env = envRows
        .filter((item) => item.name.trim())
        .map((item) =>
          item.type === 'Pod类型'
            ? {
                name: item.name.trim(),
                valueFrom: {
                  fieldRef: { apiVersion: 'v1', fieldPath: POD_ENV_PATHS[item.value] || item.value },
                },
              }
            : { name: item.name.trim(), value: item.value },
        )
      // 与厂商一致：POST /v1/service，body 为 Deployment + Service 的 YAML 模板
      return api.post('/v1/service', {
        name: createForm.serviceKey.trim(),
        key: createForm.serviceKey.trim(),
        nameUs: createForm.nameUs.trim() || undefined,
        nameFr: createForm.nameFr.trim() || undefined,
        template: buildCreateTemplate(createForm, env),
        service: { tpye: createForm.nodePort === '1' ? 'NodePort' : 'ClusterIP' },
      })
    },
    onSuccess: () => {
      toast.success('服务创建任务已下发', '可在列表中查看启动进度')
      setCreateOpen(false)
      setCreateForm({ ...emptyCreateForm })
      setEnvRows([])
      queryClient.invalidateQueries({ queryKey: ['services'] })
    },
    onError: (error) => toast.error('创建失败', errorMessage(error)),
  })

  // 服务标识变化时同步 _SERVICE_NAME 环境变量（厂商行为）
  function applyServiceKey(value: string) {
    setCreateForm((prev) => ({ ...prev, serviceKey: value }))
    setEnvRows((rows) => {
      if (rows.length > 0 && rows[0].name === SERVICE_NAME_ENV) {
        return rows.map((row, index) => (index === 0 ? { ...row, value } : row))
      }
      return [{ name: SERVICE_NAME_ENV, type: '普通变量', value }, ...rows]
    })
  }

  // 厂商行为：切换计算类型时重置自定义资源
  function switchArch(arch: '1' | '2') {
    setCreateForm((prev) => ({
      ...prev,
      arch,
      preset: arch === '1' ? '1X' : 'custom',
      memoryMin: '100',
      memoryMax: arch === '1' ? '128' : '100',
      cpuMin: arch === '1' ? '0.1' : '0.5',
      cpuMax: '0.5',
      gpuMin: '1',
      gpuMax: '1',
    }))
  }

  async function importConfig(file: File) {
    setImporting(true)
    try {
      const text = await file.text()
      const payload = JSON.parse(text)
      await api.put('/v1/service/patch', payload)
      toast.success('配置导入成功', '服务配置已按导入文件更新')
      queryClient.invalidateQueries({ queryKey: ['services'] })
    } catch (error) {
      toast.error('配置导入失败', error instanceof SyntaxError ? '文件不是合法的 JSON' : errorMessage(error))
    } finally {
      setImporting(false)
    }
  }

  async function batch(path: string, names: string[], label: string, danger?: boolean) {
    if (names.length === 0) return
    const isDelete = path === '/v1/service'
    const isStop = path === '/v1/service/stop'
    const isStart = path === '/v1/service/start'
    const isRestart = path === '/v1/service/reStart'
    const title = isDelete ? '删除服务' : isStop ? '停止服务' : isStart ? '启动服务' : isRestart ? '重启服务' : label
    const description = isDelete
      ? names.length === 1
        ? '确认删除服务？若此服务已关联应用，删除服务后可能无法正常运行。此操作不可逆。'
        : `确认删除所选服务: ${names.join('、')} ?`
      : isStop
        ? '确认停止服务？若此服务已关联应用，停止服务后可能无法正常运行。'
        : isStart
          ? '您是否确定启动此服务？'
          : isRestart
            ? '您是否确定重启此服务？'
            : '操作将立即下发至 Kubernetes 集群，请确认当前业务可接受短暂波动。'
    const ok = await confirm({ title, description, confirmText: '确认', danger })
    if (ok) actionMutation.mutate({ path, names })
  }

  const columns: Array<Column<ServiceItem>> = [
    {
      key: 'index',
      header: '序号',
      width: 80,
      align: 'center',
      cell: (_row, index) => <span className="text-[14px] text-ink">{index + 1}</span>,
    },
    {
      key: 'name',
      header: '服务名称',
      width: 200,
      align: 'center',
      sortValue: (row) => serviceName(row),
      cell: (row) => (
        <button
          onClick={() => setDetail(row)}
          className="mx-auto block max-w-[180px] truncate text-center text-[14px] text-ink hover:text-signal hover:underline"
        >
          {serviceName(row)}
        </button>
      ),
    },
    {
      key: 'key',
      header: '服务标识',
      width: 200,
      align: 'center',
      tooltip: true,
      cell: (row) => <span className="text-[14px] text-ink">{serviceKey(row) || '—'}</span>,
    },
    {
      key: 'serviceType',
      header: '服务类型',
      width: 120,
      align: 'center',
      cell: (row) => {
        const appType = row.service?.metadata?.labels?.['system/appType']
        return (
          <span className="text-[14px] text-ink">
            {appType === 'business' ? '前台服务' : appType ? '后台服务' : '—'}
          </span>
        )
      },
    },
    {
      key: 'software',
      header: '所属应用',
      width: 202,
      align: 'center',
      tooltip: (row) => (row.softwareNameList ?? []).filter(Boolean).join('、') || undefined,
      cell: (row) => {
        const apps = (row.softwareNameList ?? []).filter(Boolean)
        return apps.length > 0 ? (
          <TagList names={apps} tone="ok" />
        ) : (
          <span className="text-[14px] text-ink">—</span>
        )
      },
    },
    {
      key: 'status',
      header: '状态',
      width: 140,
      align: 'center',
      cell: (row) => {
        const status = statusOf(row)
        const partial = status.label === 'RUNNING' && status.ready < status.desired
        const text =
          status.label === 'PENDING'
            ? '启动中'
            : partial
              ? '滚动发布中'
              : status.label === 'RUNNING'
                ? '运行中'
                : '已停止'
        const tone =
          status.label === 'PENDING'
            ? 'text-warn'
            : partial
              ? 'text-signal'
              : status.label === 'RUNNING'
                ? 'text-ok'
                : 'text-mute'
        const runLabel =
          status.desired === 0 ? '全部停止' : status.ready === status.desired ? '全部运行' : '部分运行'
        return (
          <div className="leading-[1.5715]">
            <div className={cn('flex items-center justify-center gap-1 text-[14px]', tone)}>
              {text}
              <Tip content="点击查看服务详细事件">
                <button
                  type="button"
                  aria-label="查看服务详细事件"
                  className="inline-flex flex-none cursor-pointer items-center transition-colors hover:text-signal"
                  onClick={(event) => {
                    event.stopPropagation()
                    setEventTarget(serviceKey(row))
                  }}
                >
                  <Info size={12} />
                </button>
              </Tip>
            </div>
            <div className="text-[14px] text-ink">
              {status.ready}/{status.desired}
              {runLabel}
            </div>
            <div className="flex items-center justify-center gap-1 text-[14px] text-ink">
              已重启 {row.restartCount ?? 0} 次
              <Tip
                content={
                  (row.restartCount ?? 0) > 0 ? '点击查看服务最近重启记录' : '服务最近没有重启'
                }
              >
                <button
                  type="button"
                  aria-label="查看服务重启记录"
                  className="inline-flex flex-none cursor-pointer items-center transition-colors hover:text-signal"
                  onClick={(event) => {
                    event.stopPropagation()
                    setRestartTarget(row)
                  }}
                >
                  <Info size={12} />
                </button>
              </Tip>
            </div>
          </div>
        )
      },
    },
    {
      key: 'image',
      header: '镜像',
      width: 200,
      align: 'center',
      cell: (row) => (
        <span className="mx-auto block max-w-[200px] truncate text-[14px] text-ink" title={imageOf(row)}>
          {imageOf(row).replace(/^[^/]+:\d+\//, '')}
        </span>
      ),
    },
    {
      key: 'authStatus',
      width: 120,
      align: 'center',
      header: (
        <DropdownMenu.Root
          open={authFilterOpen}
          onOpenChange={(open) => {
            setAuthFilterOpen(open)
            if (open) setAuthDraft(authFilter)
          }}
        >
          <DropdownMenu.Trigger asChild>
            <button
              type="button"
              aria-label="筛选授权状态"
              className="inline-flex items-center gap-1 outline-none transition-colors hover:text-ink"
            >
              <span>授权状态</span>
              <Filter size={10} className="text-[#269dfb]" />
            </button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              align="start"
              sideOffset={8}
              className="z-50 w-[120px] select-none rounded-[2px] bg-paper shadow-[0_3px_6px_-4px_rgba(0,0,0,0.48),0_6px_16px_0_rgba(0,0,0,0.32),0_9px_28px_8px_rgba(0,0,0,0.2)]"
            >
              <div className="py-1">
                {AUTH_FILTER_OPTIONS.map((option) => {
                  const checked = authDraft.includes(option.value)
                  return (
                    <DropdownMenu.Item
                      key={option.value}
                      onSelect={(event) => {
                        // 勾选不关闭下拉，与厂商多选筛选一致
                        event.preventDefault()
                        setAuthDraft((prev) =>
                          checked ? prev.filter((item) => item !== option.value) : [...prev, option.value],
                        )
                      }}
                      className={cn(
                        'flex h-8 cursor-pointer items-center gap-2 px-3 text-[14px] outline-none data-[highlighted]:bg-white/10',
                        checked ? 'bg-signal/15 text-signal' : 'text-ink/85',
                      )}
                    >
                      <span
                        className={cn(
                          'flex h-4 w-4 flex-none items-center justify-center rounded-[2px] border',
                          checked && 'bg-signal',
                        )}
                        style={{ borderColor: 'var(--color-signal)' }}
                      >
                        {checked ? <Check size={12} strokeWidth={3} className="text-ink" /> : null}
                      </span>
                      <span>{option.label}</span>
                    </DropdownMenu.Item>
                  )
                })}
              </div>
              <div
                className="flex items-center justify-between border-t px-2 py-[7px]"
                style={{ borderTopColor: '#303030' }}
              >
                <button
                  type="button"
                  disabled={authDraft.length === 0}
                  onClick={() => setAuthDraft([])}
                  className={cn(
                    'text-[12px] transition-colors',
                    authDraft.length > 0 ? 'text-signal hover:text-info' : 'cursor-not-allowed text-ink/30',
                  )}
                >
                  重置
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthFilter(authDraft)
                    setAuthFilterOpen(false)
                  }}
                  className="h-6 rounded-[2px] bg-signal px-2 text-[12px] text-white transition-colors hover:bg-signal"
                >
                  确定
                </button>
              </div>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      ),
      cell: (row) => {
        const info = row.serviceAuth as { auth?: number } | null | undefined
        const auth = info?.auth
        const label =
          auth === 1 ? '已授权' : auth === 2 ? '已过期' : auth === 3 ? '授权中' : auth === 4 ? '授权失败' : '未授权'
        const color =
          auth === 1 ? '#31c48d' : auth === 2 ? '#e6a23c' : auth === 3 ? '#52a8ff' : auth === 4 ? '#ff7b7b' : undefined
        return (
          <span className="text-[14px]" style={{ color }}>
            {label}
          </span>
        )
      },
    },
    {
      key: 'updatedAt',
      header: '版本更新时间',
      width: 180,
      align: 'center',
      sortValue: (row) => row.deployment?.metadata?.creationTimestamp || '',
      cell: (row) => (
        <span className="whitespace-nowrap text-[14px] text-ink">
          {formatDate(row.deployment?.metadata?.creationTimestamp, true)}
        </span>
      ),
    },
    {
      key: 'createdAt',
      header: '创建时间',
      width: 180,
      align: 'center',
      tooltip: true,
      sortValue: (row) => row.service?.metadata?.creationTimestamp || '',
      cell: (row) => (
        <span className="whitespace-nowrap text-[14px] text-ink">
          {formatDate(row.service?.metadata?.creationTimestamp, true)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '操作',
      width: 200,
      align: 'center',
      fixed: 'right',
      cell: (row) => {
        const status = statusOf(row)
        const running = status.label === 'RUNNING' || status.label === 'PENDING'
        const openConsole = (mode: 'logs' | 'terminal') => {
          if (status.label === 'STOPPED') {
            toast.error('服务未启动', undefined, 'center')
            return
          }
          setConsoleState({ service: serviceKey(row), mode })
        }
        return (
          <div className="flex items-center justify-center gap-2.5 text-[14px]">
            <button
              className="text-signal transition-colors hover:text-info"
              onClick={() => setConfigTarget(row)}
            >
              配置
            </button>
            <button
              className={cn(
                'transition-colors',
                running ? 'text-danger hover:text-danger' : 'text-signal hover:text-info',
              )}
              onClick={() =>
                actionMutation.mutate({
                  path: running ? '/v1/service/stop' : '/v1/service/start',
                  names: [serviceKey(row)],
                })
              }
            >
              {running ? '停止' : '启动'}
            </button>
            <button
              className="text-danger transition-colors hover:text-danger"
              onClick={() => batch('/v1/service', [serviceKey(row)], '删除', true)}
            >
              删除
            </button>
            <ActionMenu
              triggerText="更多"
              items={[
                { label: '版本切换', onSelect: () => openVersion(row) },
                {
                  label: '历史日志',
                  onSelect: () => setHistoryTarget(serviceKey(row)),
                },
                { label: '实时日志', onSelect: () => openConsole('logs') },
                { label: '终端登录', onSelect: () => openConsole('terminal') },
                { label: '监控', onSelect: () => setMonitorTarget(row) },
                {
                  label: '重启',
                  danger: true,
                  onSelect: () => actionMutation.mutate({ path: '/v1/service/reStart', names: [serviceKey(row)] }),
                },
              ]}
            />
          </div>
        )
      },
    },
  ]

  return (
    <div>
      <PageToolbar
        search={{
          value: keyword,
          onChange: setKeyword,
          placeholder: '请输入服务名/服务标识搜索',
          width: 200,
          onSubmit: () => query.refetch(),
        }}
      >
        <Button
          size="sm"
          variant="signal"
          onClick={() => {
            // 与厂商一致：每次打开都从空表单开始
            setCreateForm({ ...emptyCreateForm })
            setEnvRows([])
            setCreateOpen(true)
          }}
        >
          <Plus size={11} /> 创建服务
        </Button>
        <input
          ref={importRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) importConfig(file)
            event.target.value = ''
          }}
        />
        <Button size="sm" variant="signal" loading={importing} onClick={() => importRef.current?.click()}>
          <Upload size={11} /> 配置导入
        </Button>
        <span className="inline-flex items-center">
          <Button
            size="sm"
            className="rounded-r-none"
            disabled={selected.length === 0}
            onClick={() => batch('/v1/service', selected, '删除服务', true)}
          >
            <Trash2 size={11} /> 删除服务
          </Button>
          {/* 与节点重启一致：未勾选时只渲染禁用按钮，避免下拉仍可打开 */}
          {selected.length > 0 ? (
            <ActionMenu
              label="批量操作"
              trigger={
                <button
                  type="button"
                  aria-label="批量操作"
                  className="btn -ml-px h-8 w-8 rounded-l-none"
                  style={{ padding: 0 }}
                >
                  <MoreHorizontal size={15} />
                </button>
              }
              items={[
                { label: '批量启动', onSelect: () => batch('/v1/service/start', selected, '批量启动') },
                { label: '批量停止', onSelect: () => batch('/v1/service/stop', selected, '批量停止') },
                { label: '批量重启', onSelect: () => batch('/v1/service/reStart', selected, '批量重启') },
              ]}
            />
          ) : (
            <button
              type="button"
              aria-label="批量操作"
              disabled
              className="btn -ml-px h-8 w-8 rounded-l-none"
              style={{ padding: 0 }}
            >
              <MoreHorizontal size={15} />
            </button>
          )}
        </span>
      </PageToolbar>

      <Panel bodyClassName="p-0">
        <DataTable
          columns={columns}
          rows={filtered}
          rowKey={(row) => serviceKey(row)}
          loading={query.isLoading}
          tableWidth={1861}
          scrollBodyHeight="auto"
          trailingSpacerWidth={7}
          selectionWidth={32}
          selectable
          selectedKeys={selected}
          onSelectionChange={setSelected}
          emptyTitle="没有匹配的服务"
          emptyDescription="调整筛选条件，或新建微服务。"
        />
      </Panel>

      <Drawer
        open={!!detail}
        onOpenChange={(open) => !open && setDetail(null)}
        kicker="SERVICE / INSPECT"
        title={detail ? serviceName(detail) : '服务详情'}
        description={
          detail
            ? `${detail.service?.metadata?.namespace || 'default'} · ${detail.service?.spec?.type || 'ClusterIP'}`
            : undefined
        }
        width={720}
        footer={
          <>
            <Button size="sm" onClick={() => setDetail(null)}>
              关闭
            </Button>
            {detail && (
              <>
                <Button
                  size="sm"
                  onClick={() => {
                    setConsoleState({ service: serviceKey(detail), mode: 'logs' })
                    setDetail(null)
                  }}
                >
                  <SquareTerminal size={11} /> 实时日志
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    setConsoleState({ service: serviceKey(detail), mode: 'terminal' })
                    setDetail(null)
                  }}
                >
                  <SquareTerminal size={11} /> 容器终端
                </Button>
                <Button
                  size="sm"
                  onClick={() => actionMutation.mutate({ path: '/v1/service/reStart', names: [serviceKey(detail)] })}
                >
                  <RefreshCw size={11} /> 重启服务
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    setRestartTarget(detail)
                    setDetail(null)
                  }}
                >
                  <History size={11} /> 重启记录
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    setMonitorTarget(detail)
                    setDetail(null)
                  }}
                >
                  <Activity size={11} /> 监控
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    openVersion(detail)
                    setDetail(null)
                  }}
                >
                  <RefreshCw size={11} /> 版本切换
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    setScaleTarget(detail)
                    setScaleValue(detail.deployment?.spec?.replicas ?? 1)
                    setDetail(null)
                  }}
                >
                  <Layers size={11} /> 调整副本
                </Button>
              </>
            )}
          </>
        }
      >
        {detail && (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <div className="label mb-2">服务信息</div>
              <KV k="服务名称" v={serviceName(detail)} />
              <KV k="镜像" v={<CopyText value={imageOf(detail)} />} />
              <KV k="Cluster IP" v={detail.service?.spec?.clusterIP || '—'} />
              <KV k="副本" v={`${detail.deployment?.status?.readyReplicas ?? 0} / ${detail.deployment?.spec?.replicas ?? 0}`} />
              <KV k="重启次数" v={detail.restartCount ?? 0} />
              <KV k="所属软件" v={detail.softwareNameList?.join(', ') || '—'} />
              <KV k="关联服务" v={Array.isArray(detail.relationServiceName) ? detail.relationServiceName.join(', ') || '—' : detail.relationServiceName || '—'} />
            </div>
            <div>
              <div className="label mb-2">端口映射</div>
              {(detail.service?.spec?.ports ?? []).length === 0 && <div className="py-2 text-[12px] text-mute">未声明端口</div>}
              {(detail.service?.spec?.ports ?? []).map((port) => (
                <KV key={`${port.name}-${port.port}`} k={port.name || port.protocol || 'PORT'} v={`${port.port} → ${port.targetPort || '—'}${port.nodePort ? ` (NodePort ${port.nodePort})` : ''}`} />
              ))}
              <div className="label mb-2 mt-4">Deployment 状态</div>
              <KV k="可用副本" v={detail.deployment?.status?.availableReplicas ?? 0} />
              <KV k="更新副本" v={detail.deployment?.status?.updatedReplicas ?? 0} />
              <KV k="就绪副本" v={detail.deployment?.status?.readyReplicas ?? 0} />
            </div>
            <div className="sm:col-span-2">
              <div className="label mb-2">容器与标签</div>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(detail.deployment?.metadata?.labels ?? {}).map(([key, value]) => (
                  <Badge key={key}>
                    {key}={value}
                  </Badge>
                ))}
              </div>
              <div className="mt-3 flex items-center gap-2 border border-line bg-paper-2/30 px-3 py-2">
                <Box size={13} className="text-mute" />
                <span className="mono text-[12px] text-mute">
                  K8S OBJECT / {detail.deployment?.metadata?.name || serviceName(detail)}
                </span>
              </div>
            </div>
          </div>
        )}
      </Drawer>

      <Drawer
        open={!!scaleTarget}
        onOpenChange={(open) => !open && setScaleTarget(null)}
        kicker="SERVICE / SCALE"
        title={`调整「${scaleTarget ? serviceName(scaleTarget) : ''}」副本数`}
        description="副本变更将通过滚动更新下发，受集群资源配额限制。"
        width={420}
        footer={
          <>
            <Button size="sm" onClick={() => setScaleTarget(null)}>
              取消
            </Button>
            <Button
              size="sm"
              variant="signal"
              loading={scaleMutation.isPending}
              onClick={() => {
                if (scaleTarget) scaleMutation.mutate({ name: serviceKey(scaleTarget), scale: scaleValue })
              }}
            >
              应用变更
            </Button>
          </>
        }
      >
        <Field label="目标副本数" hint="建议副本数不超过节点可用 CPU 与内存配额。">
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={() => setScaleValue((value) => Math.max(0, value - 1))}>
              −
            </Button>
            <input
              type="number"
              min={0}
              max={50}
              className="field h-10 w-24 text-center text-[16px]"
              value={scaleValue}
              onChange={(event) => setScaleValue(Math.max(0, Number(event.target.value)))}
            />
            <Button size="sm" onClick={() => setScaleValue((value) => Math.min(50, value + 1))}>
              +
            </Button>
            <span className="mono ml-1 text-[12px] text-mute">
              当前 {scaleTarget?.deployment?.spec?.replicas ?? 1}
            </span>
          </div>
        </Field>
        <div className="mt-3 border border-line bg-paper-2/40 px-3 py-2">
          <div className="label mb-1">资源提示</div>
          <div className="mono text-[12px] leading-relaxed text-ink-3">
            CPU {formatNumber(scaleTarget?.cpuOrder ?? 0, 2)} CORE · MEM {formatNumber(scaleTarget?.memoryOrder ?? 0, 0)} MiB
          </div>
        </div>
      </Drawer>

      <Modal
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="创建服务"
        width={1000}
        titleAlign="center"
        headerClassName="h-[30px] border-b-0 bg-head px-2.5 py-0"
        bodyClassName="create-service space-y-[10px] overflow-y-auto"
        bodyStyle={{ padding: 20, maxHeight: 'min(650px, calc(100vh - 170px))' }}
      >
        <CreateField label="服务名称" required>
          <input
            className={cn(CREATE_INPUT, serviceNameError && '!border-danger')}
            value={createForm.serviceName}
            onChange={(event) => setCreateForm({ ...createForm, serviceName: event.target.value })}
          />
          {serviceNameError && <div className="mt-1 text-[14px] leading-5 text-danger">{serviceNameError}</div>}
        </CreateField>
        <CreateField label="英文名称">
          <input
            className={CREATE_INPUT}
            value={createForm.nameUs}
            onChange={(event) => setCreateForm({ ...createForm, nameUs: event.target.value })}
          />
        </CreateField>
        <CreateField label="法文名称">
          <input
            className={CREATE_INPUT}
            value={createForm.nameFr}
            onChange={(event) => setCreateForm({ ...createForm, nameFr: event.target.value })}
          />
        </CreateField>
        <CreateField label="服务标识" required>
          <input
            className={cn(CREATE_INPUT, 'font-mono', serviceKeyError && '!border-danger')}
            value={createForm.serviceKey}
            onChange={(event) => applyServiceKey(event.target.value)}
          />
          {serviceKeyError && (
            <div className="mt-1 text-[14px] leading-5 text-danger">{serviceKeyError}</div>
          )}
        </CreateField>
        <CreateField label="服务类型">
          <div className="flex h-8 items-center gap-2">
            <RadioDot
              checked={createForm.serviceType === '后台服务'}
              onChange={() => setCreateForm({ ...createForm, serviceType: '后台服务' })}
            >
              后台服务
            </RadioDot>
            <RadioDot
              checked={createForm.serviceType === '前台服务'}
              onChange={() => setCreateForm({ ...createForm, serviceType: '前台服务' })}
            >
              前台服务
            </RadioDot>
          </div>
        </CreateField>
        <CreateField label="所属可操作服务">
          <MultiSelectBox
            value={createForm.serverKeys}
            options={serviceKeyOptions}
            onChange={(serverKeys) => setCreateForm({ ...createForm, serverKeys })}
          />
        </CreateField>
        <CreateField label="镜像选择" required>
          <div className="flex items-center gap-2">
            <Select
              className={cn(CREATE_SELECT, 'min-w-0 flex-1 font-mono')}
              placeholder=""
              value={createForm.imageName}
              options={imageOptions.map((image) => ({ value: image, label: image }))}
              onChange={(value) => setCreateForm({ ...createForm, imageName: value, imageTagName: '' })}
            />
            <Select
              className={cn(CREATE_SELECT, 'w-[160px] flex-none font-mono')}
              placeholder=""
              searchable={false}
              disabled={!createForm.imageName}
              value={createForm.imageTagName}
              options={tagOptions.map((tag) => ({ value: tag, label: tag }))}
              onChange={(value) => setCreateForm({ ...createForm, imageTagName: value })}
            />
          </div>
        </CreateField>
        <CreateField label="资源优先级">
          <Select
            className={CREATE_SELECT}
            searchable={false}
            value={createForm.priority}
            options={priorityOptions}
            onChange={(value) => setCreateForm({ ...createForm, priority: value })}
          />
        </CreateField>

        <CreateField label="环境变量">
          <div className={cn(CREATE_TABLE_ROW, 'h-8 text-[14px] text-ink-2')}>
            <span className={cn(CREATE_CELL, 'w-1/4')}>变量名</span>
            <span className={cn(CREATE_CELL, 'w-1/4')}>类型</span>
            <span className={cn(CREATE_CELL, 'w-[33.33%]')}>变量值</span>
            <span className={cn(CREATE_CELL, 'w-[16.67%]')}>操作</span>
          </div>
          {envRows.map((row, index) => {
            const nameError = envNameErrorOf(row.name) || (row.value.trim() && !row.name.trim() ? '请填写变量名' : '')
            const valueError = row.name.trim() && !row.value.trim() ? '环境变量的值不能为空' : ''
            return (
              <div key={index} className="-mx-3 flex items-start">
                <div className={cn(CREATE_CELL, 'w-1/4')}>
                  <input
                    className={cn(CREATE_INPUT, 'h-8', nameError && '!border-danger')}
                    placeholder="变量名"
                    value={row.name}
                    onChange={(event) =>
                      setEnvRows((rows) =>
                        rows.map((item, i) => (i === index ? { ...item, name: event.target.value } : item)),
                      )
                    }
                  />
                  {nameError && <div className="mt-1 text-[12px] leading-4 text-danger">{nameError}</div>}
                </div>
                <div className={cn(CREATE_CELL, 'w-1/4')}>
                  <Select
                    className={cn(CREATE_SELECT, 'h-8')}
                    searchable={false}
                    value={row.type}
                    options={[
                      { value: '普通变量', label: '普通变量' },
                      { value: 'Pod类型', label: 'Pod类型' },
                    ]}
                    onChange={(value) =>
                      setEnvRows((rows) =>
                        rows.map((item, i) => (i === index ? { ...item, type: value, value: '' } : item)),
                      )
                    }
                  />
                </div>
                <div className={cn(CREATE_CELL, 'w-[33.33%]')}>
                  {row.type === 'Pod类型' ? (
                    <Select
                      className={cn(CREATE_SELECT, 'h-8 text-[14px]', valueError && '!border-danger')}
                      searchable={false}
                      placeholder="请选择"
                      value={row.value}
                      options={POD_ENV_OPTIONS}
                      onChange={(value) =>
                        setEnvRows((rows) => rows.map((item, i) => (i === index ? { ...item, value } : item)))
                      }
                    />
                  ) : (
                    <input
                      className={cn(CREATE_INPUT, 'h-8', valueError && '!border-danger')}
                      placeholder="变量值"
                      value={row.value}
                      onChange={(event) =>
                        setEnvRows((rows) =>
                          rows.map((item, i) => (i === index ? { ...item, value: event.target.value } : item)),
                        )
                      }
                    />
                  )}
                  {valueError && <div className="mt-1 text-[12px] leading-4 text-danger">{valueError}</div>}
                </div>
                <div className={cn(CREATE_CELL, 'w-[16.67%] pt-2')}>
                  <button
                    type="button"
                    onClick={() => setEnvRows((rows) => rows.filter((_, i) => i !== index))}
                    className="text-[14px] leading-4 text-danger transition-colors hover:text-danger"
                  >
                    删除
                  </button>
                </div>
              </div>
            )
          })}
          <button
            type="button"
            onClick={() => setEnvRows((rows) => [...rows, { name: '', type: '普通变量', value: '' }])}
            className="mb-3 mt-2 block text-[14px] leading-[22px] text-signal transition-colors hover:text-signal"
          >
            添加环境变量
          </button>
        </CreateField>

        <CreateField label="资源分配">
          <div className="flex h-8 items-center gap-2">
            <RadioDot checked={createForm.arch === '1'} onChange={() => switchArch('1')}>
              X86计算
            </RadioDot>
            <RadioDot checked={createForm.arch === '2'} onChange={() => switchArch('2')}>
              高性能计算GPU
            </RadioDot>
          </div>
          <div className="mt-3 flex flex-wrap items-start">
            {createForm.arch === '1' &&
              RESOURCE_PRESETS.map((preset) => {
                const selected = createForm.preset === preset.key
                return (
                  <button
                    key={preset.key}
                    type="button"
                    data-selected={selected}
                    onClick={() =>
                      setCreateForm({
                        ...createForm,
                        preset: preset.key,
                        memoryMin: preset.memoryMin,
                        memoryMax: preset.memoryMax,
                        cpuMin: preset.cpuMin,
                        cpuMax: preset.cpuMax,
                      })
                    }
                    className={cn(
                      'preset-card mr-2.5 flex h-[120px] flex-col justify-center rounded-[2px] border px-[7px] text-left transition-colors',
                      selected ? 'border-signal' : 'border-line-strong hover:border-[#5b8ab8]',
                    )}
                  >
                    {[preset.key, preset.memory, preset.cpu].map((text) => (
                      <span
                        key={text}
                        className={cn(
                          'h-[30px] whitespace-nowrap text-[14px] leading-[30px]',
                          selected ? 'text-signal' : 'text-ink/85',
                        )}
                      >
                        {text}
                      </span>
                    ))}
                  </button>
                )
              })}
            {createForm.arch === '1' ? (
              <div
                data-selected={createForm.preset === 'custom'}
                className={cn(
                  'preset-card flex h-[120px] w-[300px] flex-col justify-center rounded-[2px] border px-[7px]',
                  createForm.preset === 'custom' ? 'border-signal' : 'border-line-strong',
                )}
              >
                <span
                  className={cn(
                    'h-[30px] text-[14px] leading-[30px]',
                    createForm.preset === 'custom' ? 'text-signal' : 'text-ink/85',
                  )}
                >
                  自定义
                </span>
                <div className="flex items-center">
                  <input
                    className={cn(CREATE_INPUT, 'h-[30px] w-[78px] px-2 text-center text-ink')}
                    value={customPreset ? createForm.memoryMin : '100'}
                    onFocus={activateCustom}
                    onChange={(event) =>
                      setCreateForm((prev) => ({ ...prev, preset: 'custom', memoryMin: event.target.value }))
                    }
                  />
                  <span className="px-1 text-[14px] leading-[30px] text-ink/85">~</span>
                  <input
                    className={cn(CREATE_INPUT, 'h-[30px] w-[78px] px-2 text-center text-ink')}
                    value={customPreset ? createForm.memoryMax : '100'}
                    onFocus={activateCustom}
                    onChange={(event) =>
                      setCreateForm((prev) => ({ ...prev, preset: 'custom', memoryMax: event.target.value }))
                    }
                  />
                  <span className="ml-1 text-[14px] leading-[30px] text-ink/85">MB内存</span>
                </div>
                <div className="mt-[5px] flex items-center">
                  <input
                    className={cn(CREATE_INPUT, 'h-[30px] w-[78px] px-2 text-center text-ink')}
                    value={customPreset ? createForm.cpuMin : '0.5'}
                    onFocus={activateCustom}
                    onChange={(event) => setCreateForm((prev) => ({ ...prev, preset: 'custom', cpuMin: event.target.value }))}
                  />
                  <span className="px-1 text-[14px] leading-[30px] text-ink/85">~</span>
                  <input
                    className={cn(CREATE_INPUT, 'h-[30px] w-[78px] px-2 text-center text-ink')}
                    value={customPreset ? createForm.cpuMax : '0.5'}
                    onFocus={activateCustom}
                    onChange={(event) => setCreateForm((prev) => ({ ...prev, preset: 'custom', cpuMax: event.target.value }))}
                  />
                  <span className="ml-1 text-[14px] leading-[30px] text-ink/85">核CPU</span>
                </div>
              </div>
            ) : (
              <div className="preset-card flex h-[170px] w-[300px] flex-col justify-center rounded-[2px] border border-line-strong px-[7px]">
                <span className="h-[30px] text-[14px] leading-[30px] text-ink/85">自定义</span>
                <div className="flex items-center">
                  <input
                    className={cn(CREATE_INPUT, 'h-[30px] w-[78px] px-2 text-center text-ink')}
                    value={createForm.memoryMin}
                    onChange={(event) => setCreateForm({ ...createForm, memoryMin: event.target.value })}
                  />
                  <span className="px-1 text-[14px] leading-[30px] text-ink/85">~</span>
                  <input
                    className={cn(CREATE_INPUT, 'h-[30px] w-[78px] px-2 text-center text-ink')}
                    value={createForm.memoryMax}
                    onChange={(event) => setCreateForm({ ...createForm, memoryMax: event.target.value })}
                  />
                  <span className="ml-1 text-[14px] leading-[30px] text-ink/85">MB内存</span>
                </div>
                <div className="mt-[5px] flex items-center">
                  <input
                    className={cn(CREATE_INPUT, 'h-[30px] w-[78px] px-2 text-center text-ink')}
                    value={createForm.cpuMin}
                    onChange={(event) => setCreateForm({ ...createForm, cpuMin: event.target.value })}
                  />
                  <span className="px-1 text-[14px] leading-[30px] text-ink/85">~</span>
                  <input
                    className={cn(CREATE_INPUT, 'h-[30px] w-[78px] px-2 text-center text-ink')}
                    value={createForm.cpuMax}
                    onChange={(event) => setCreateForm({ ...createForm, cpuMax: event.target.value })}
                  />
                  <span className="ml-1 text-[14px] leading-[30px] text-ink/85">核CPU</span>
                </div>
                <div className="mt-[5px] flex items-center">
                  <input
                    className={cn(CREATE_INPUT, 'h-[30px] w-[78px] px-2 text-center text-ink')}
                    value={createForm.gpuMin}
                    onChange={(event) => setCreateForm({ ...createForm, gpuMin: event.target.value })}
                  />
                  <input
                    className={cn(CREATE_INPUT, 'ml-[14px] h-[30px] w-[78px] px-2 text-center text-ink')}
                    value={createForm.gpuMax}
                    onChange={(event) => setCreateForm({ ...createForm, gpuMax: event.target.value })}
                  />
                  <span className="text-[14px] leading-[30px] text-ink/85">颗GPU</span>
                </div>
              </div>
            )}
          </div>
        </CreateField>

        <CreateField label="访问方式">
          <div className={cn(CREATE_TABLE_ROW, 'h-8 text-[14px] text-ink-2')}>
            <span className={cn(CREATE_CELL, 'w-1/3')}>容器端口</span>
            <span className={cn(CREATE_CELL, 'w-1/3')}>协议</span>
            <span className={cn(CREATE_CELL, 'w-1/3')}>操作</span>
          </div>
          {createForm.ports.map((row, index) => {
            const portError = portErrorOf(index)
            return (
              <div key={index} className="-mx-3 flex items-start">
                <div className={cn(CREATE_CELL, 'w-1/3')}>
                  <input
                    className={cn(CREATE_INPUT, 'h-8', portError && '!border-danger')}
                    placeholder="请输入端口号"
                    value={row.port}
                    onChange={(event) =>
                      setCreateForm((prev) => ({
                        ...prev,
                        ports: prev.ports.map((item, i) =>
                          i === index ? { ...item, port: event.target.value.replace(/\D/g, '') } : item,
                        ),
                      }))
                    }
                  />
                  {portError && <div className="mt-1 text-[12px] leading-4 text-danger">{portError}</div>}
                </div>
                <div className={cn(CREATE_CELL, 'w-1/3')}>
                  <Select
                    className={cn(CREATE_SELECT, 'h-8')}
                    searchable={false}
                    value={row.protocol}
                    options={[
                      { value: 'TCP', label: 'TCP' },
                      { value: 'UDP', label: 'UDP' },
                    ]}
                    onChange={(value) =>
                      setCreateForm((prev) => ({
                        ...prev,
                        ports: prev.ports.map((item, i) => (i === index ? { ...item, protocol: value } : item)),
                      }))
                    }
                  />
                </div>
                <div className={cn(CREATE_CELL, 'w-1/3 pt-2')}>
                  <button
                    type="button"
                    onClick={() => setCreateForm((prev) => ({ ...prev, ports: prev.ports.filter((_, i) => i !== index) }))}
                    className="text-[14px] leading-4 text-danger transition-colors hover:text-danger"
                  >
                    删除
                  </button>
                </div>
              </div>
            )
          })}
          <button
            type="button"
            onClick={() =>
              setCreateForm((prev) => ({ ...prev, ports: [...prev.ports, { port: '', protocol: 'TCP' }] }))
            }
            className="mb-3 mt-2 block text-[14px] leading-[22px] text-signal transition-colors hover:text-signal"
          >
            添加映射端口
          </button>
        </CreateField>

        <CreateField label="进入点">
          <div className="flex h-8 items-center gap-2">
            <RadioDot
              checked={createForm.entryMode === 'default'}
              onChange={() => setCreateForm({ ...createForm, entryMode: 'default', commands: [] })}
            >
              镜像默认
            </RadioDot>
            <RadioDot
              checked={createForm.entryMode === 'custom'}
              onChange={() => setCreateForm({ ...createForm, entryMode: 'custom', commands: [] })}
            >
              自定义
            </RadioDot>
          </div>
          {createForm.entryMode === 'default' ? (
            <input className={cn(CREATE_INPUT, 'mt-1.5 w-[317px] disabled:text-mute')} disabled value="镜像默认" />
          ) : (
            <div className="pt-3">
              {createForm.commands.map((value, index) => (
                <input
                  key={index}
                  className={cn(CREATE_INPUT, 'mb-1.5 block h-8 w-[70%] font-mono')}
                  value={value}
                  onChange={(event) =>
                    setCreateForm((prev) => ({
                      ...prev,
                      commands: prev.commands.map((item, i) => (i === index ? event.target.value : item)),
                    }))
                  }
                />
              ))}
              <button
                type="button"
                onClick={() => setCreateForm((prev) => ({ ...prev, commands: [...prev.commands, ''] }))}
                className="mb-[18px] mt-1 inline-flex items-center gap-1 text-[14px] leading-[22px] text-signal transition-colors hover:text-signal"
              >
                <CirclePlus size={14} /> 添加一个命令
              </button>
            </div>
          )}
        </CreateField>

        <CreateField label="启动命令">
          <div className="flex h-8 items-center gap-2">
            <RadioDot
              checked={createForm.commandMode === 'default'}
              onChange={() => setCreateForm({ ...createForm, commandMode: 'default', args: [] })}
            >
              镜像默认
            </RadioDot>
            <RadioDot
              checked={createForm.commandMode === 'custom'}
              onChange={() => setCreateForm({ ...createForm, commandMode: 'custom', args: [] })}
            >
              自定义
            </RadioDot>
          </div>
          {createForm.commandMode === 'default' ? (
            <input className={cn(CREATE_INPUT, 'mt-1.5 w-[317px] disabled:text-mute')} disabled value="镜像默认" />
          ) : (
            <div className="pt-3">
              {createForm.args.map((value, index) => (
                <input
                  key={index}
                  className={cn(CREATE_INPUT, 'mb-1.5 block h-8 w-[70%] font-mono')}
                  value={value}
                  onChange={(event) =>
                    setCreateForm((prev) => ({
                      ...prev,
                      args: prev.args.map((item, i) => (i === index ? event.target.value : item)),
                    }))
                  }
                />
              ))}
              <button
                type="button"
                onClick={() => setCreateForm((prev) => ({ ...prev, args: [...prev.args, ''] }))}
                className="mb-[18px] mt-1 inline-flex items-center gap-1 text-[14px] leading-[22px] text-signal transition-colors hover:text-signal"
              >
                <CirclePlus size={14} /> 添加一个命令
              </button>
            </div>
          )}
        </CreateField>

        <CreateField label="文件映射">
          <div className={cn(CREATE_TABLE_ROW, 'h-8 text-[14px] text-ink-2')}>
            <span className={cn(CREATE_CELL, 'w-1/4')}>挂载目录</span>
            <span className={cn(CREATE_CELL, 'w-1/4')}>配置组</span>
            <span className={cn(CREATE_CELL, 'w-[33.33%]')}>配置文件</span>
            <span className={cn(CREATE_CELL, 'w-[16.67%]')}>操作</span>
          </div>
          {createForm.files.map((row, index) => {
            const mountError = mountPathErrorOf(index)
            return (
              <div key={index} className="-mx-3 flex items-start">
                <div className={cn(CREATE_CELL, 'w-1/4')}>
                  <input
                    className={cn(CREATE_INPUT, 'h-8', mountError && '!border-danger')}
                    placeholder="挂载目录"
                    value={row.mountPath}
                    onChange={(event) =>
                      setCreateForm((prev) => ({
                        ...prev,
                        files: prev.files.map((item, i) =>
                          i === index ? { ...item, mountPath: event.target.value } : item,
                        ),
                      }))
                    }
                  />
                  {mountError && <div className="mt-1 text-[12px] leading-4 text-danger">{mountError}</div>}
                </div>
                <div className={cn(CREATE_CELL, 'w-1/4')}>
                <Select
                  className={cn(CREATE_SELECT, 'h-8')}
                  value={row.configMap}
                  options={configMapOptions}
                  placeholder="请选择配置组"
                  searchable={false}
                  onChange={(value) =>
                    setCreateForm((prev) => ({
                      ...prev,
                      files: prev.files.map((item, i) =>
                        i === index ? { ...item, configMap: value, files: [] } : item,
                      ),
                    }))
                  }
                />
              </div>
              <div className={cn(CREATE_CELL, 'w-[33.33%]')}>
                <MultiSelect
                  value={row.files}
                  options={configMapFileOptions(row.configMap)}
                  placeholder="请选择配置文件"
                  clearable
                  onChange={(files) =>
                    setCreateForm((prev) => ({
                      ...prev,
                      files: prev.files.map((item, i) => (i === index ? { ...item, files } : item)),
                    }))
                  }
                />
              </div>
              <div className={cn(CREATE_CELL, 'w-[16.67%] pt-2')}>
                <button
                  type="button"
                  onClick={() => setCreateForm((prev) => ({ ...prev, files: prev.files.filter((_, i) => i !== index) }))}
                  className="text-[14px] leading-4 text-danger transition-colors hover:text-danger"
                >
                  删除
                </button>
              </div>
            </div>
            )
          })}
          <button
            type="button"
            onClick={() =>
              setCreateForm((prev) => ({
                ...prev,
                files: [...prev.files, { mountPath: '', configMap: '', files: [] }],
              }))
            }
            className="mb-3 mt-2 block text-[14px] leading-[22px] text-signal transition-colors hover:text-signal"
          >
            添加配置目录
          </button>
        </CreateField>

        <CreateField label="NodePort">
          <div className="flex h-8 items-center gap-2">
            <RadioDot checked={createForm.nodePort === '0'} onChange={() => setCreateForm({ ...createForm, nodePort: '0' })}>
              禁用
            </RadioDot>
            <RadioDot checked={createForm.nodePort === '1'} onChange={() => setCreateForm({ ...createForm, nodePort: '1' })}>
              启用
            </RadioDot>
          </div>
          {createForm.nodePort === '1' && (
            <>
              <div className={cn(CREATE_TABLE_ROW, 'mt-3 h-8 text-[14px] text-ink-2')}>
                <span className={cn(CREATE_CELL, 'w-1/3')}>端口</span>
                <span className={cn(CREATE_CELL, 'w-1/3')}>容器端口</span>
                <span className={cn(CREATE_CELL, 'w-1/3')}>协议</span>
              </div>
              {createForm.ports.map((row, index) => {
                const nodePortError = nodePortErrorOf(index)
                return (
                  <div key={index} className="-mx-3 flex items-start">
                    <div className={cn(CREATE_CELL, 'w-1/3')}>
                      <input
                        className={cn(CREATE_INPUT, 'h-8', nodePortError && '!border-danger')}
                        placeholder="不填则自动分配端口号"
                        value={createForm.nodePortList[index]?.nodePort ?? ''}
                        onChange={(event) =>
                          setCreateForm((prev) => {
                            const nodePortList = [...prev.nodePortList]
                            nodePortList[index] = { nodePort: event.target.value.replace(/\D/g, '') }
                            return { ...prev, nodePortList }
                          })
                        }
                      />
                      {nodePortError && (
                        <div className="mt-1 text-[12px] leading-4 text-danger">{nodePortError}</div>
                      )}
                    </div>
                    <div className={cn(CREATE_CELL, 'w-1/3 text-[14px] leading-8 text-ink/85')}>{row.port || ''}</div>
                    <div className={cn(CREATE_CELL, 'w-1/3 text-[14px] leading-8 text-ink/85')}>{row.protocol}</div>
                  </div>
                )
              })}
            </>
          )}
        </CreateField>

        <CreateField label="节点调度">
          <div className="flex h-8 items-center gap-2">
            <RadioDot
              checked={createForm.scheduleMode === 'default'}
              onChange={() => setCreateForm({ ...createForm, scheduleMode: 'default' })}
            >
              系统默认调度
            </RadioDot>
            <RadioDot
              checked={createForm.scheduleMode === 'host'}
              onChange={() => setCreateForm({ ...createForm, scheduleMode: 'host' })}
            >
              指定主机名及IP上运行
            </RadioDot>
          </div>
          {createForm.scheduleMode === 'host' && (
            <Select
              className={cn(CREATE_SELECT, 'mt-1.5 w-[317px]')}
              searchable={false}
              placeholder="请选择主机"
              value={createForm.hostName}
              options={nodeOptions.map((node) => ({ value: node.objectMeta.name, label: node.objectMeta.name }))}
              onChange={(value) => setCreateForm({ ...createForm, hostName: value })}
            />
          )}
        </CreateField>

        <button
          type="button"
          onClick={() => createMutation.mutate()}
          disabled={createMutation.isPending}
          className="mt-1.5 h-8 w-full rounded-[2px] bg-signal text-[14px] text-white transition-colors hover:bg-[#1a8ce8] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {createMutation.isPending ? '提交中…' : '提 交'}
        </button>
      </Modal>

      <Modal
        open={!!restartTarget}
        onOpenChange={(open) => !open && setRestartTarget(null)}
        title={restartTarget ? `${serviceName(restartTarget)} 容器重启记录` : '容器重启记录'}
        width={800}
      >
        <div className="max-h-[400px] overflow-auto px-1">
          {restartQuery.isLoading ? (
            <div className="py-16 text-center text-[14px] text-mute">正在读取重启记录…</div>
          ) : (restartQuery.data ?? []).filter((item) => !!item.createTime).length === 0 ? (
            <div className="py-16 text-center text-[14px] text-mute">暂无重启记录</div>
          ) : (
            <div className="relative space-y-4 pl-5 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-px before:bg-line">
              {(restartQuery.data ?? [])
                .filter((item) => !!item.createTime)
                .map((item, index) => (
                  <div key={`${item.podName}-${item.createTime}-${index}`} className="relative text-[14px] text-ink">
                    <span className="absolute -left-5 top-[6px] h-[7px] w-[7px] rounded-full bg-signal" />
                    {formatDate(item.createTime)} 容器
                    <span className="font-mono">{item.podName || '—'}</span>第 {item.restartCount ?? 0} 次重启
                  </div>
                ))}
            </div>
          )}
        </div>
      </Modal>

      <Modal
        open={!!versionTarget}
        onOpenChange={(open) => !open && setVersionTarget(null)}
        title="版本切换"
        titleAlign="center"
        width={620}
        footer={
          <div className="flex w-full items-center justify-center gap-3">
            <Button size="sm" onClick={() => setVersionTarget(null)}>
              取消
            </Button>
            <Button
              size="sm"
              variant="signal"
              loading={versionMutation.isPending}
              disabled={!versionTag}
              onClick={() => versionMutation.mutate()}
            >
              确定
            </Button>
          </div>
        }
      >
        <div className="space-y-4 px-2 text-[14px]">
          <div className="flex items-center">
            <span className="w-[110px] flex-none text-right text-ink-3">服务标识：</span>
            <span className="text-ink">{versionTarget ? serviceKey(versionTarget) : ''}</span>
          </div>
          <div className="flex items-center">
            <span className="w-[110px] flex-none text-right text-ink-3">镜像版本：</span>
            <span className="truncate text-ink" title={versionImage}>
              {versionImage ? `${versionImage}:${versionCurrentTag}` : '--'}
            </span>
          </div>
          <div className="flex items-center">
            <span className="w-[110px] flex-none text-right text-ink-3">
              <span className="mr-0.5 text-danger">*</span>滚动策略：
            </span>
            <Select
              className="flex-1"
              value={versionStrategy}
              options={[
                { value: '2', label: '先停止旧服务，再启动新服务' },
                { value: '1', label: '先启动新服务，再停止旧服务' },
              ]}
              onChange={(value) => setVersionStrategy(value as '1' | '2')}
            />
          </div>
          <div className="flex items-center">
            <span className="w-[110px] flex-none text-right text-ink-3">
              <span className="mr-0.5 text-danger">*</span>目标版本：
            </span>
            <Select
              className="flex-1"
              placeholder="请选择目标版本"
              value={versionTag}
              options={(versionTagsQuery.data?.list ?? []).map((tag) => ({
                value: tag.name,
                label: tag.name,
                disabled: tag.name === versionCurrentTag,
                tag: tag.name === versionCurrentTag ? '当前' : undefined,
              }))}
              onChange={setVersionTag}
            />
          </div>
        </div>
      </Modal>

      <Modal
        open={!!eventTarget}
        onOpenChange={(open) => !open && setEventTarget('')}
        title={`${eventTarget} 事件`}
        width={1000}
      >
        <div className="max-h-[600px] overflow-auto px-1">
          {serviceEventsQuery.isLoading ? (
            <div className="py-16 text-center text-[14px] text-mute">加载中…</div>
          ) : (serviceEventsQuery.data ?? []).length === 0 ? (
            <div className="py-16 text-center text-[14px] text-mute">暂无事件</div>
          ) : (
            <div className="relative space-y-4 pl-5 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-px before:bg-line">
              {(serviceEventsQuery.data ?? []).map((event, index) => {
                const ok = OK_EVENT_REASONS.includes(event.reason ?? '')
                return (
                  <div key={index} className="relative flex items-start gap-3 text-[14px]">
                    <span className="absolute -left-5 top-[3px] bg-paper-2">
                      {ok ? (
                        <CircleCheck size={12} className="text-ok" />
                      ) : (
                        <CircleX size={12} className="text-danger" />
                      )}
                    </span>
                    <span className={cn('w-[120px] flex-none', ok ? 'text-ok' : 'text-danger')}>
                      {event.reason || '—'}
                    </span>
                    <span className="flex-none text-ink-3">消息：</span>
                    <span className="min-w-0 flex-1 text-ink">{event.message || '—'}</span>
                    <span className="mono flex-none text-[12px] text-mute">
                      {event.lastTimestamp ? formatDate(event.lastTimestamp, true) : '--'}
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </Modal>

      <Drawer
        open={!!monitorTarget}
        onOpenChange={(open) => !open && setMonitorTarget(null)}
        kicker="SERVICE / MONITORING"
        title={monitorTarget ? `${serviceName(monitorTarget)} 资源监控` : '服务监控'}
        description="按 Pod 展示 CPU、内存、网络与磁盘 IO 趋势。指标来自 Prometheus，采样间隔约 1 分钟。"
        width={920}
        footer={
          <Button size="sm" onClick={() => setMonitorTarget(null)}>
            关闭
          </Button>
        }
      >
        <div className="mb-4 flex flex-wrap items-center">
          <button
            onClick={() => {
              setMonitorCustom(true)
              setMonitorStart('')
              setMonitorEnd('')
            }}
            className={cn(
              'inline-flex h-7 items-center border px-3 text-[14px] transition-colors',
              monitorCustom ? 'border-signal bg-signal text-white' : 'border-signal text-ink-3 hover:text-ink',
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
                  ? 'border-signal bg-signal text-white'
                  : 'border-signal text-ink-3 hover:text-ink',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
        {monitorCustom && (
          <div className="mb-4">
            <DateTimeRangePicker
              start={monitorStart}
              end={monitorEnd}
              className="w-[380px]"
              onChange={(start, end) => {
                setMonitorStart(start)
                setMonitorEnd(end)
              }}
            />
          </div>
        )}
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-[14px] text-ink-3">
            <span>容器实例：</span>
            <Select
              className="w-[300px]"
              placeholder="暂无实例"
              value={monitorPod}
              disabled={monitorMode === '1'}
              options={monitorPods.map((item) => ({ value: item, label: item }))}
              onChange={setMonitorPod}
            />
          </div>
          <div className="flex border border-line">
            {(
              [
                { key: '1', label: '合并显示' },
                { key: '2', label: '单独显示' },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                onClick={() => setMonitorMode(item.key)}
                className={cn(
                  'px-3 py-1 text-[14px] transition-colors',
                  monitorMode === item.key ? 'bg-signal text-white' : 'text-ink-3 hover:text-ink',
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
        <div className="mb-3 text-[14px] text-ink-3">时间间隔：1 分钟</div>
        {monitorCustom && (!monitorStart || !monitorEnd) ? (
          <div className="py-10 text-center text-[12px] text-mute">请选择起止时间</div>
        ) : monitorQuery.isLoading ? (
          <div className="py-10 text-center text-[12px] text-mute">正在采集服务指标…</div>
        ) : monitorQuery.data &&
          !monitorQuery.data.cpu?.length &&
          !monitorQuery.data.memory?.length &&
          !monitorQuery.data.inboundNetwork?.length &&
          !monitorQuery.data.outboundNetwork?.length &&
          !monitorQuery.data.diskReadIo?.length &&
          !monitorQuery.data.diskWriteIo?.length ? (
          <div className="py-10 text-center text-[12px] text-mute">该时间范围内暂无监控数据</div>
        ) : (
          <div className="space-y-5">
            <div>
              <div className="label mb-2">CPU 使用量（m）</div>
              <AreaTrend series={cpuSeries} height={170} unit=" m" />
            </div>
            <div>
              <div className="label mb-2">内存使用量（MB）</div>
              <AreaTrend series={memorySeries} height={170} unit=" MB" />
            </div>
            <div>
              <div className="label mb-2">网络吞吐（KB/s）</div>
              <AreaTrend series={networkSeries} height={170} unit=" KB/s" />
            </div>
            <div>
              <div className="label mb-2">磁盘 IO（KB/s）</div>
              <AreaTrend series={diskSeries} height={170} unit=" KB/s" />
            </div>
          </div>
        )}
      </Drawer>

      {configTarget && (
        <Suspense fallback={null}>
          <ServiceConfigPanel service={serviceKey(configTarget)} onClose={() => setConfigTarget(null)} />
        </Suspense>
      )}

            <HistoryLogModal
        open={!!historyTarget}
        serviceName={historyTarget || ''}
        onClose={() => setHistoryTarget(null)}
      />

<Suspense fallback={null}>
        <ServiceConsole
          open={!!consoleState}
          serviceName={consoleState?.service || ''}
          initialMode={consoleState?.mode || 'logs'}
          onClose={() => setConsoleState(null)}
        />
      </Suspense>
    </div>
  )
}
