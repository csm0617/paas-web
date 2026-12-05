import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, ChevronDown, CircleAlert, Copy, Download, Search, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api, errorMessage, request } from '@/lib/api'
import type { ProbeConfig, ServiceItem, ServiceList } from '@/types'
import { Button, useConfirm } from '@/components/ui'
import { toast } from '@/stores/toast'
import { cn } from '@/lib/utils'

/* ------------------------------------------------------------------ */
/* Types & helpers                                                     */
/* ------------------------------------------------------------------ */

interface ConfigMapItem {
  metadata?: { name?: string; creationTimestamp?: string }
  data?: Record<string, string> | null
}

interface EnvRow {
  name: string
  type: 'text' | 'podType'
  value: string
}

const POD_FIELD_OPTIONS = [
  { value: 'NodeName', label: 'NodeName' },
  { value: 'PodName', label: 'PodName' },
  { value: 'NameSpace', label: 'NameSpace' },
  { value: 'NodeIP', label: 'NodeIP' },
  { value: 'PodIP', label: 'PodIP' },
  { value: 'ServiceAccountName', label: 'ServiceAccountName' },
]

const POD_FIELD_PATHS: Record<string, string> = {
  NodeName: 'spec.nodeName',
  PodName: 'metadata.name',
  NameSpace: 'metadata.namespace',
  NodeIP: 'status.hostIP',
  PodIP: 'status.podIP',
  ServiceAccountName: 'spec.serviceAccountName',
}

const POD_FIELD_BY_PATH: Record<string, string> = Object.fromEntries(
  Object.entries(POD_FIELD_PATHS).map(([label, path]) => [path, label]),
)

interface PortRow {
  port: string
  protocol: string
  nodePort: string
}

interface ProbeForm {
  type: number
  path: string
  port: string
  initialDelaySeconds: string
  timeoutSeconds: string
  periodSeconds: string
  successThreshold: string
  failureThreshold: string
}

interface VolumeRow {
  hostPath: string
  podPath: string
  readOnly: boolean
}

interface ConfigMapRow {
  dir: string
  configmap: string
  keys: string[]
}

interface NodeAffinityRow {
  mode: string
  host: string
  operator: string
  value: string
}

interface CloudNode {
  objectMeta?: { name?: string; labels?: Record<string, string> }
  name?: string
  address?: string
  ip?: string
  cpu?: string | number
  cpu_total?: string | number
  memory?: string | number
  memory_total_kb?: string | number
}

interface PodCountItem {
  name?: string
  count?: number
}

interface ServiceAffinityRow {
  mode: string
  service: string
  operator: string
  value: string
}

const NAV = [
  { id: 'BaseForm', label: '基本信息' },
  { id: 'EnvValue', label: '环境变量' },
  { id: 'ResourceSetting', label: '资源配置' },
  { id: 'AccessMethod', label: '访问方式' },
  { id: 'ServiceSearchSetting', label: '服务发现' },
  { id: 'AssistSetting', label: '辅助设置' },
  { id: 'SerConfigSetting', label: '服务配置' },
  { id: 'HealthCheck', label: '健康检查' },
  { id: 'NodeSelectorSetting', label: '节点调度' },
] as const

const emptyProbe: ProbeForm = {
  type: 0,
  path: '',
  port: '',
  initialDelaySeconds: '0',
  timeoutSeconds: '1',
  periodSeconds: '10',
  successThreshold: '1',
  failureThreshold: '3',
}

function probeToForm(probe?: ProbeConfig | null): ProbeForm {
  if (!probe) return { ...emptyProbe }
  const type = probe.httpGet ? 1 : probe.tcpSocket ? 2 : 0
  return {
    type,
    path: probe.httpGet?.path || '',
    port: String(probe.httpGet?.port ?? probe.tcpSocket?.port ?? ''),
    initialDelaySeconds: String(probe.initialDelaySeconds ?? 0),
    timeoutSeconds: String(probe.timeoutSeconds ?? 1),
    periodSeconds: String(probe.periodSeconds ?? 10),
    successThreshold: String(probe.successThreshold ?? 1),
    failureThreshold: String(probe.failureThreshold ?? 3),
  }
}

function formToProbe(form: ProbeForm) {
  // 厂商：未启用时只传 type；HTTP 才带 path
  if (form.type === 0) return { type: 0 }
  return {
    type: form.type,
    ...(form.type === 1 ? { path: form.path } : {}),
    port: form.port ? Number(form.port) : undefined,
    initialDelaySeconds: Number(form.initialDelaySeconds) || 0,
    timeoutSeconds: Number(form.timeoutSeconds) || 1,
    periodSeconds: Number(form.periodSeconds) || 10,
    successThreshold: Number(form.successThreshold) || 1,
    failureThreshold: Number(form.failureThreshold) || 3,
  }
}

function serviceNameOf(service: ServiceItem) {
  return service.nameUs || service.nameFr
}

// 服务配置相关接口都以「服务标识」为准
function serviceKeyOf(service: ServiceItem) {
  const key = Array.isArray(service.relationServiceKey)
    ? service.relationServiceKey[0]
    : service.relationServiceKey
  return key || service.deployment?.metadata?.name || service.service?.metadata?.name || serviceNameOf(service)
}

function affinityRowsFrom(affinity: Record<string, unknown> | null | undefined) {
  const aff = (affinity ?? {}) as {
    nodeAffinity?: {
      preferredDuringSchedulingIgnoredDuringExecution?: Array<{ preference?: { matchExpressions?: Array<Record<string, unknown>> } }>
      requiredDuringSchedulingIgnoredDuringExecution?: { nodeSelectorTerms?: Array<{ matchExpressions?: Array<Record<string, unknown>> }> }
    }
    podAffinity?: {
      preferredDuringSchedulingIgnoredDuringExecution?: Array<{ podAffinityTerm?: { labelSelector?: { matchExpressions?: Array<Record<string, unknown>> } } }>
      requiredDuringSchedulingIgnoredDuringExecution?: Array<{ labelSelector?: { matchExpressions?: Array<Record<string, unknown>> } }>
    }
    podAntiAffinity?: {
      preferredDuringSchedulingIgnoredDuringExecution?: Array<{ podAffinityTerm?: { labelSelector?: { matchExpressions?: Array<Record<string, unknown>> } } }>
      requiredDuringSchedulingIgnoredDuringExecution?: Array<{ labelSelector?: { matchExpressions?: Array<Record<string, unknown>> } }>
    }
  }
  const exprRow = (expr: Record<string, unknown>, mode: string) => ({
    mode,
    host: String(expr.key ?? 'kubernetes.io/hostname'),
    operator: String(expr.operator ?? 'In'),
    value: Array.isArray(expr.values) ? String((expr.values as unknown[])[0] ?? '') : String(expr.value ?? ''),
  })
  const nodeRows: NodeAffinityRow[] = []
  ;(aff.nodeAffinity?.preferredDuringSchedulingIgnoredDuringExecution ?? []).forEach((entry) => {
    ;(entry.preference?.matchExpressions ?? []).forEach((expr) => nodeRows.push(exprRow(expr, '1')))
  })
  ;(aff.nodeAffinity?.requiredDuringSchedulingIgnoredDuringExecution?.nodeSelectorTerms ?? []).forEach((term) => {
    ;(term.matchExpressions ?? []).forEach((expr) => nodeRows.push(exprRow(expr, '0')))
  })
  const serviceRows: ServiceAffinityRow[] = []
  const pushPod = (expr: Record<string, unknown>, mode: string) =>
    serviceRows.push({ ...exprRow(expr, mode), service: String(expr.key ?? '') })
  ;(aff.podAffinity?.preferredDuringSchedulingIgnoredDuringExecution ?? []).forEach((entry) => {
    ;(entry.podAffinityTerm?.labelSelector?.matchExpressions ?? []).forEach((expr) => pushPod(expr, '1'))
  })
  ;(aff.podAffinity?.requiredDuringSchedulingIgnoredDuringExecution ?? []).forEach((entry) => {
    ;(entry.labelSelector?.matchExpressions ?? []).forEach((expr) => pushPod(expr, '0'))
  })
  ;(aff.podAntiAffinity?.preferredDuringSchedulingIgnoredDuringExecution ?? []).forEach((entry) => {
    ;(entry.podAffinityTerm?.labelSelector?.matchExpressions ?? []).forEach((expr) => pushPod(expr, '2'))
  })
  ;(aff.podAntiAffinity?.requiredDuringSchedulingIgnoredDuringExecution ?? []).forEach((entry) => {
    ;(entry.labelSelector?.matchExpressions ?? []).forEach((expr) => pushPod(expr, '3'))
  })
  return { nodeRows, serviceRows }
}

function cpuValue(value?: string | null) {
  if (!value) return ''
  return value.endsWith('m') ? String(parseFloat(value) / 1000) : value.replace(/[^\d.]/g, '')
}

function memValue(value?: string | null) {
  if (!value) return ''
  const num = parseFloat(value)
  if (Number.isNaN(num)) return ''
  if (value.endsWith('Gi')) return String(num * 1024)
  if (value.endsWith('Mi')) return String(num)
  if (value.endsWith('Ki')) return String(num / 1024)
  return String(num / 1024 / 1024)
}

const inputCls =
  'field h-[32px] w-full rounded-none border border-[#3a6288] bg-[#252c44] px-[11px] text-[14px] text-[#c6dbef] outline-none transition-colors disabled:cursor-default disabled:text-[#aaaaaa] focus:border-[#177ddc]'

const linkCls = 'text-[14px] text-[#177ddc] transition-colors hover:text-[#3c9ae8]'

interface SelectOption {
  value: string
  label: string
}

function SelectBox({
  value,
  options,
  onChange,
  disabled,
  placeholder = '请选择',
  searchable = true,
  className,
}: {
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  disabled?: boolean
  placeholder?: string
  searchable?: boolean
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const [dropUp, setDropUp] = useState(false)
  const [keyword, setKeyword] = useState('')
  const rootRef = useRef<HTMLDivElement | null>(null)
  const current = options.find((option) => option.value === value)

  useEffect(() => {
    if (!open) return
    const onDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false)
        setKeyword('')
      }
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  const list = keyword
    ? options.filter((option) => option.label.toLowerCase().includes(keyword.toLowerCase()))
    : options

  // 与厂商一致：下方空间不足时向上展开
  const toggleMenu = () => {
    if (open) {
      setOpen(false)
      setKeyword('')
      return
    }
    const rect = rootRef.current?.getBoundingClientRect()
    if (rect) {
      const need = Math.min(220, options.length * 30 + 2)
      const below = window.innerHeight - rect.bottom
      setDropUp(below < need && rect.top > need)
    }
    setOpen(true)
  }

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        onClick={() => {
          if (!disabled) toggleMenu()
        }}
        className={cn(
          inputCls,
          'flex items-center justify-between gap-1 text-left',
          disabled && 'cursor-default',
          open && 'border-[#177ddc]',
        )}
      >
        {open && !disabled && searchable ? (
          <input
            autoFocus
            className="h-full min-w-0 flex-1 bg-transparent text-[14px] text-[#c6dbef] outline-none placeholder:text-[#6f8aa5]"
            placeholder={current?.label || placeholder}
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            onClick={(event) => event.stopPropagation()}
          />
        ) : (
          <span
            className={cn(
              'truncate',
              disabled ? 'text-[#aaaaaa]' : current ? 'text-[#c6dbef]' : 'text-[#6f8aa5]',
            )}
          >
            {current?.label || placeholder}
          </span>
        )}
        {searchable ? (
          <Search size={11} className="flex-none text-[#6f8aa5]" />
        ) : (
          <ChevronDown
            size={12}
            className={cn('flex-none text-[#6f8aa5] transition-transform', open && 'rotate-180')}
          />
        )}
      </div>
      {open && (
        <div
          className={cn(
            'select-popup absolute left-0 z-40 max-h-[220px] w-full overflow-auto border border-[#3a6288] bg-[#1f1f1f] shadow-[0_8px_20px_rgba(0,0,0,0.45)]',
            dropUp ? 'bottom-full mb-1' : 'top-full mt-0.5',
          )}
        >
          {list.map((option) => (
            <button
              key={option.value}
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                onChange(option.value)
                setOpen(false)
                setKeyword('')
              }}
              className={cn(
                'flex h-[30px] w-full items-center px-3 text-left text-[14px] transition-colors',
                option.value === value ? 'bg-[#1e375c] text-white' : 'text-[#aaaaaa] hover:bg-[#1e375c]',
              )}
            >
              <span className="truncate">{option.label}</span>
            </button>
          ))}
          {list.length === 0 && <div className="px-3 py-1.5 text-[14px] text-[#6f8aa5]">无匹配项</div>}
        </div>
      )}
    </div>
  )
}

function ServerKeysSelect({
  value,
  options,
  editing,
  onChange,
}: {
  value: string[]
  options: string[]
  editing: boolean
  onChange: (next: string[]) => void
}) {
  const [open, setOpen] = useState(false)
  const [keyword, setKeyword] = useState('')
  const rootRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  const list = keyword ? options.filter((item) => item.toLowerCase().includes(keyword.toLowerCase())) : options
  const toggle = (key: string) => {
    onChange(value.includes(key) ? value.filter((item) => item !== key) : [...value, key])
    setKeyword('')
  }

  return (
    <div ref={rootRef} className="relative w-[250px]">
      <div className="field flex min-h-[32px] flex-wrap items-center gap-1 border border-[#3a6288] bg-[#252c44] px-[7px] py-[3px]">
        {value.map((key) => (
          <span
            key={key}
            className="flex h-[22px] items-center gap-1 bg-[#2b3752] px-1.5 text-[12px] text-white/85"
          >
            {key}
            {editing && (
              <button type="button" className="text-white/45 hover:text-white" onClick={() => toggle(key)}>
                ×
              </button>
            )}
          </span>
        ))}
        {editing && (
          <input
            className="h-[22px] min-w-[40px] flex-1 bg-transparent text-[14px] text-[#c6dbef] outline-none placeholder:text-[#6f8aa5]"
            placeholder={value.length ? '' : '请选择'}
            value={keyword}
            onFocus={() => setOpen(true)}
            onChange={(event) => {
              setKeyword(event.target.value)
              setOpen(true)
            }}
          />
        )}
      </div>
      {editing && open && (
        <div className="absolute left-0 top-full z-40 mt-0.5 max-h-[220px] w-full overflow-auto border border-[#2f4f6d] bg-[#1a2733] py-1 shadow-[0_8px_20px_rgba(0,0,0,0.45)]">
          {list.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => toggle(key)}
              className={cn(
                'flex w-full items-center gap-1.5 px-2 py-1.5 text-left text-[14px] transition-colors',
                value.includes(key) ? 'text-[#2db7f5]' : 'text-[#c6dbef] hover:bg-[#15395c]',
              )}
            >
              <span className="flex w-3 flex-none justify-center">
                {value.includes(key) && <Check size={11} />}
              </span>
              <span className="truncate">{key}</span>
            </button>
          ))}
          {list.length === 0 && <div className="px-2 py-1.5 text-[14px] text-[#6f8aa5]">无匹配项</div>}
        </div>
      )}
    </div>
  )
}

function FieldRow({
  label,
  children,
  action,
  wide,
}: {
  label: string
  children: React.ReactNode
  action?: React.ReactNode
  wide?: boolean
}) {
  return (
    <div className="mb-[10px] flex items-start">
      <span className="flex h-8 w-[151px] flex-none items-center text-[14px] text-white">{label}</span>
      <div className={wide ? 'w-[758px] flex-none' : 'w-[250px] flex-none'}>{children}</div>
      <div className="ml-4 flex h-8 flex-none items-center gap-3 text-[14px]">{action}</div>
    </div>
  )
}

function Radio({
  checked,
  label,
  onClick,
  disabled,
}: {
  checked: boolean
  label: string
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="flex items-center text-[14px] disabled:cursor-default"
    >
      <span
        className={cn(
          'flex h-4 w-4 flex-none items-center justify-center rounded-full border',
          checked ? 'radio-dot border-[#1f95ff]' : 'radio-dot-off border-[#434343]',
        )}
      >
        {checked && <span className="h-2 w-2 rounded-full bg-[#1f95ff]" />}
      </span>
      <span className="pl-2.5 pr-1 text-white">{label}</span>
    </button>
  )
}

function Section({
  id,
  title,
  editing,
  onEdit,
  onSave,
  onCancel,
  children,
  extra,
}: {
  id: string
  title: string
  editing?: boolean
  onEdit?: () => void
  onSave?: () => void
  onCancel?: () => void
  children: React.ReactNode
  extra?: React.ReactNode
}) {
  return (
    <section id={id} className="scroll-mt-2 rounded-[2px] bg-[#182445]">
      <div className="section-head flex h-12 items-center border-b border-[#303030]">
        <h3 className="section-title flex h-8 items-center border-l-[5px] border-[#2db7f5] pl-2.5 text-[16px] font-medium leading-8 text-white">
          {title}
        </h3>
        <div className="ml-2.5 flex items-center gap-[22px] text-[14px]">
          {onEdit ? (
            editing ? (
              <>
                <button type="button" className={linkCls} onClick={() => onSave?.()}>
                  保存
                </button>
                <button type="button" className={linkCls} onClick={() => onCancel?.()}>
                  取消
                </button>
              </>
            ) : (
              <button type="button" className={linkCls} onClick={() => onEdit()}>
                编辑
              </button>
            )
          ) : null}
        </div>
        {extra && <div className="ml-auto flex items-center gap-3 text-[14px]">{extra}</div>}
      </div>
      <div className="px-6 py-2.5">{children}</div>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function ServiceConfigPage({
  service: serviceProp,
  onClose,
}: {
  service?: string
  onClose?: () => void
} = {}) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const [searchParams, setSearchParams] = useSearchParams()
  const selected = serviceProp || searchParams.get('service') || ''

  const [keyword, setKeyword] = useState('')
  const [activeNav, setActiveNav] = useState<string>('BaseForm')
  const scrollRef = useRef<HTMLDivElement | null>(null)

  const [editingField, setEditingField] = useState<string | null>(null)
  const [basic, setBasic] = useState({
    name: '',
    nameUs: '',
    nameFr: '',
    hostName: '',
    replicas: '1',
    priority: '',
    serverKeys: [] as string[],
  })

  const [envEditing, setEnvEditing] = useState(false)
  const [envRows, setEnvRows] = useState<EnvRow[]>([{ name: '', type: 'text', value: '' }])
  const [envErrors, setEnvErrors] = useState<Record<number, { name?: string; value?: string }>>({})

  const [resourceEditing, setResourceEditing] = useState(false)
  const [resourceMode, setResourceMode] = useState<'1' | '2'>('1')
  const [resourcePreset, setResourcePreset] = useState('5')
  const [ramMin, setRamMin] = useState('100')
  const [ramMax, setRamMax] = useState('100')
  const [cpuMin, setCpuMin] = useState('0.1')
  const [cpuMax, setCpuMax] = useState('0.5')
  const [gpuMax, setGpuMax] = useState('1')

  const [accessEditing, setAccessEditing] = useState(false)
  const [portRows, setPortRows] = useState<PortRow[]>([{ port: '', protocol: 'TCP', nodePort: '' }])
  const [portErrors, setPortErrors] = useState<Record<number, string>>({})

  const [discoveryEditing, setDiscoveryEditing] = useState(false)
  const [nodePortEnabled, setNodePortEnabled] = useState(false)
  const [nodeRows, setNodeRows] = useState<PortRow[]>([])
  const [nodePortErrors, setNodePortErrors] = useState<Record<number, string>>({})

  const [assistEditing, setAssistEditing] = useState(false)
  const [entryMode, setEntryMode] = useState<'1' | '2'>('1')
  const [commandMode, setCommandMode] = useState<'1' | '2'>('1')
  const [commands, setCommands] = useState<string[]>([])
  const [args, setArgs] = useState<string[]>([])
  const [imageEnvLoading, setImageEnvLoading] = useState(false)

  const [configEditing, setConfigEditing] = useState(false)
  const [volumeRows, setVolumeRows] = useState<VolumeRow[]>([{ hostPath: '', podPath: '', readOnly: false }])
  const [configRows, setConfigRows] = useState<ConfigMapRow[]>([])
  const [fileSearch, setFileSearch] = useState<{ row: number; value: string } | null>(null)
  const [configErrors, setConfigErrors] = useState<{
    dir: Record<number, string>
    group: Record<number, string>
    files: Record<number, string>
    host: Record<number, string>
    pod: Record<number, string>
  }>({ dir: {}, group: {}, files: {}, host: {}, pod: {} })

  const [healthEditing, setHealthEditing] = useState(false)
  const [readiness, setReadiness] = useState<ProbeForm>(emptyProbe)
  const [liveness, setLiveness] = useState<ProbeForm>(emptyProbe)
  const [healthErrors, setHealthErrors] = useState<{
    readiness: Record<string, string>
    liveness: Record<string, string>
  }>({ readiness: {}, liveness: {} })
  const [replicasError, setReplicasError] = useState('')

  const [nodeEditing, setNodeEditing] = useState(false)
  const [nodeMode, setNodeMode] = useState<'1' | '2' | '3'>('1')
  const [advNode, setAdvNode] = useState('')
  const [nodeAffinityRows, setNodeAffinityRows] = useState<NodeAffinityRow[]>([])
  const [serviceAffinityRows, setServiceAffinityRows] = useState<ServiceAffinityRow[]>([])

  const servicesQuery = useQuery({
    queryKey: ['config-services'],
    queryFn: () => api.get<ServiceList>('/v1/service', { page: 1, size: 100 }),
  })
  const services = servicesQuery.data?.services ?? []

  const detailQuery = useQuery({
    queryKey: ['config-service-detail', selected],
    queryFn: () => api.get<ServiceItem>(`/v1/service/${encodeURIComponent(selected)}`),
    enabled: !!selected,
  })
  const detail = detailQuery.data
  const container = detail?.deployment?.spec?.template?.spec?.containers?.[0]
  const podSpec = detail?.deployment?.spec?.template?.spec

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const sync = () => {
      const elTop = el.getBoundingClientRect().top
      let current: string = NAV[0].id
      for (const item of NAV) {
        const section = document.getElementById(item.id)
        if (section && section.getBoundingClientRect().top - elTop <= 72) current = item.id
      }
      setActiveNav(current)
    }
    el.addEventListener('scroll', sync, { passive: true })
    sync()
    return () => el.removeEventListener('scroll', sync)
  }, [detailQuery.data])

  const configMapQuery = useQuery({
    queryKey: ['config-maps'],
    queryFn: () => api.get<{ items?: ConfigMapItem[]; total?: number }>('/v1/config_map'),
    enabled: !!selected,
  })
  const configMaps = configMapQuery.data?.items ?? []

  const nodesQuery = useQuery({
    queryKey: ['config-nodes'],
    queryFn: () =>
      api.get<{
        nodes?: { nodes?: CloudNode[] }
        pod_count?: PodCountItem[]
      }>('/cloud/nodes'),
    enabled: !!selected,
  })
  const nodeList = nodesQuery.data?.nodes?.nodes ?? []
  const podCounts = nodesQuery.data?.pod_count ?? []
  // 与厂商一致：节点选项展示「名称 | IP（容器: 数量）」
  const nodeOptions = nodeList.map((node) => {
    const name = node.objectMeta?.name || node.name || ''
    const address = node.address || node.ip || ''
    const count = podCounts.find((item) => item.name === name)?.count ?? 0
    return { value: name, label: `${name} | ${address}（容器: ${count}）` }
  })

  const nodePortUsedQuery = useQuery({
    queryKey: ['config-nodeport-used'],
    queryFn: () => api.get<Array<{ name?: string; port?: number }>>('/v1/pub/nodePortUsed'),
    enabled: !!selected,
  })
  const nodePortUsed = nodePortUsedQuery.data ?? []

  // 厂商取值逻辑：主机下拉 = 节点标签 key 集合；主机标签值 = 对应 key 在节点上的值集合
  const nodeLabelKeys = useMemo(() => {
    const keys: string[] = []
    nodeList.forEach((node) => {
      Object.keys(node.objectMeta?.labels ?? {}).forEach((key) => {
        if (!keys.includes(key)) keys.push(key)
      })
    })
    return keys
  }, [nodeList])

  const nodeLabelValues = (key: string) => {
    const values: string[] = []
    nodeList.forEach((node) => {
      const value = node.objectMeta?.labels?.[key]
      if (value && !values.includes(value)) values.push(value)
    })
    return values
  }

  const priorityClassesQuery = useQuery({
    queryKey: ['priority-classes'],
    queryFn: () =>
      api.get<{ items?: Array<{ metadata?: { name?: string }; value?: number }> }>(
        '/k8s/apis/scheduling.k8s.io/v1/priorityclasses',
      ),
    enabled: !!selected,
  })
  const priorityClasses = priorityClassesQuery.data?.items ?? []

  const serviceKeysQuery = useQuery({
    queryKey: ['config-service-keys', selected],
    queryFn: () => api.get<string[]>('/v1/pub/serviceKeyList', { name: selected, serviceName: '' }),
    enabled: !!selected,
  })
  const serviceKeyOptions = serviceKeysQuery.data ?? []

  const serviceLabel =
    detail?.deployment?.spec?.template?.metadata?.annotations?.['gaop/serviceLabel'] ||
    detail?.nameUs ||
    ''

  /* init from detail */
  useEffect(() => {
    if (!detail) return
    const podTemplate = detail.deployment?.spec?.template
    const role = podTemplate?.metadata?.annotations?.['gaop/serviceRole'] || ''
    setBasic({
      name: podTemplate?.metadata?.annotations?.['gaop/serviceLabel'] || detail.nameUs || '',
      nameUs: detail.nameUs || '',
      nameFr: detail.nameFr || '',
      hostName: podTemplate?.spec?.hostname || '',
      replicas: String(detail.deployment?.spec?.replicas ?? 1),
      priority: podTemplate?.spec?.priorityClassName || '',
      serverKeys: role ? role.split(',').filter(Boolean) : [],
    })
    const env = (container?.env ?? []).map((item) => {
      const fieldPath = item.valueFrom?.fieldRef?.fieldPath
      return fieldPath
        ? { name: item.name, type: 'podType' as const, value: POD_FIELD_BY_PATH[fieldPath] || fieldPath }
        : { name: item.name, type: 'text' as const, value: item.value ?? '' }
    })
    setEnvRows(env.length ? env : [])
    const ports = (detail.service?.spec?.ports ?? []).map((port) => ({
      port: String(port.port ?? ''),
      protocol: port.protocol || 'TCP',
      nodePort: port.nodePort ? String(port.nodePort) : '',
    }))
    const fallbackPorts = (container?.ports ?? []).map((port) => ({
      port: String(port.containerPort ?? ''),
      protocol: port.protocol || 'TCP',
      nodePort: '',
    }))
    setPortRows(ports.length ? ports : fallbackPorts)
    setNodePortEnabled((detail.service?.spec?.type || 'ClusterIP') === 'NodePort')
    setNodeRows(ports.filter((port) => port.nodePort))
    const res = container?.resources
    setRamMin(res?.requests?.memory ? memValue(res.requests.memory) : '')
    setRamMax(res?.limits?.memory ? memValue(res.limits.memory) : '')
    setCpuMin(cpuValue(res?.requests?.cpu))
    setCpuMax(cpuValue(res?.limits?.cpu))
    setGpuMax(res?.limits?.gpu?.replace(/[^\d.]/g, '') || '')
    const cmd = container?.command ?? []
    const cmdArgs = container?.args ?? []
    setEntryMode(cmd.length ? '2' : '1')
    setCommandMode(cmdArgs.length ? '2' : '1')
    setCommands(cmd.length ? cmd : [])
    setArgs(cmdArgs.length ? cmdArgs : [])
    setReadiness(probeToForm(container?.readinessProbe))
    setLiveness(probeToForm(container?.livenessProbe))
    const mounts = container?.volumeMounts ?? []
    const volumes = podSpec?.volumes ?? []
    const hostRows: VolumeRow[] = []
    const cmRows: ConfigMapRow[] = []
    volumes.forEach((volume) => {
      const mount = mounts.find((item) => item.name === volume.name)
      if (volume.hostPath?.path) {
        hostRows.push({
          hostPath: volume.hostPath.path || '',
          podPath: mount?.mountPath || '',
          readOnly: !!mount?.readOnly,
        })
      }
      if (volume.configMap?.name) {
        const group = volume.configMap.name
        const cm = configMaps.find((item) => item.metadata?.name === group)
        cmRows.push({
          dir: mount?.mountPath || '',
          configmap: group,
          keys: Object.keys(cm?.data ?? {}),
        })
      }
    })
    setVolumeRows(hostRows.length ? hostRows : [])
    setConfigRows(cmRows)
    const nodeSelector = podSpec?.nodeSelector ?? {}
    const affinity = podSpec?.affinity ?? null
    const selectedNode = nodeSelector['kubernetes.io/hostname']
    setNodeMode(selectedNode ? '2' : affinity && Object.keys(affinity).length ? '3' : '1')
    setAdvNode(selectedNode || '')
    const parsed = affinityRowsFrom(affinity)
    setNodeAffinityRows(parsed.nodeRows)
    setServiceAffinityRows(parsed.serviceRows)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail, detailQuery.dataUpdatedAt, configMaps.length])

  /* nav scroll spy */
  useEffect(() => {
    if (!selected) return
    const scroller = scrollRef.current
    if (!scroller) return
    const onScroll = () => {
      let current = NAV[0].id as string
      const scrollerRect = scroller.getBoundingClientRect()
      NAV.forEach((item) => {
        const el = document.getElementById(item.id)
        if (!el) return
        if (el.getBoundingClientRect().top - scrollerRect.top <= 60) current = item.id
      })
      setActiveNav(current)
    }
    onScroll()
    scroller.addEventListener('scroll', onScroll, { passive: true })
    return () => scroller.removeEventListener('scroll', onScroll)
  }, [selected])

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['config-service-detail', selected] })
    queryClient.invalidateQueries({ queryKey: ['config-services'] })
  }

  /* ---------------------------- mutations ---------------------------- */

  const renameMutation = useMutation({
    mutationFn: () =>
      api.put('/v1/service/updateName', undefined, {
        name: basic.name,
        nameUs: basic.nameUs,
        nameFr: basic.nameFr,
        serviceKey: selected,
      }),
    onSuccess: () => {
      toast.success('修改成功')
      setEditingField(null)
      invalidate()
    },
    onError: (error) => toast.error('修改失败', errorMessage(error)),
  })

  const hostNameMutation = useMutation({
    mutationFn: () => api.put('/v1/service/hostName', { serviceName: selected, hostName: basic.hostName }),
    onSuccess: () => {
      toast.success('修改成功')
      setEditingField(null)
      invalidate()
    },
    onError: (error) => toast.error('修改失败', errorMessage(error)),
  })

  const scaleMutation = useMutation({
    mutationFn: () => api.put('/v1/service/scale', undefined, { serviceName: selected, scale: Number(basic.replicas) || 0 }),
    onSuccess: () => {
      toast.success('修改成功')
      setReplicasError('')
      setEditingField(null)
      invalidate()
    },
    onError: (error) => toast.error('修改失败', errorMessage(error)),
  })

  const priorityMutation = useMutation({
    mutationFn: () => api.post('/v1/service/priority', undefined, { serviceName: selected, level: basic.priority }),
    onSuccess: () => {
      toast.success('修改成功')
      setEditingField(null)
      invalidate()
    },
    onError: (error) => toast.error('修改失败', errorMessage(error)),
  })

  const roleMutation = useMutation({
    mutationFn: () =>
      api.put('/v1/service/updateServiceRole', undefined, {
        name: selected,
        serviceKey: basic.serverKeys.join(','),
      }),
    onSuccess: () => {
      toast.success('修改成功')
      setEditingField(null)
      invalidate()
    },
    onError: (error) => toast.error('修改失败', errorMessage(error)),
  })

  const envMutation = useMutation({
    mutationFn: () => {
      const originalNames = new Set((container?.env ?? []).map((item) => item.name))
      return api.put(`/cloud/services/${encodeURIComponent(selected)}/env`, [
        {
          container: container?.name || selected,
          env: envRows
            .filter((row) => row.name.trim())
            .map((row) => ({
              name: row.name.trim(),
              value: row.type === 'podType' ? null : row.value,
              valueFrom:
                row.type === 'podType'
                  ? { fieldRef: { apiVersion: 'v1', fieldPath: POD_FIELD_PATHS[row.value] || row.value } }
                  : null,
              type: row.type,
              isOldEnv: originalNames.has(row.name.trim()),
            })),
        },
      ])
    },
    onSuccess: () => {
      toast.success('保存成功')
      setEnvEditing(false)
      invalidate()
    },
    onError: (error) => toast.error('保存失败', errorMessage(error)),
  })

  const resourceMutation = useMutation({
    mutationFn: () => {
      const limits: Record<string, string> = {}
      const requests: Record<string, string> = {}
      if (cpuMax) limits.cpu = cpuMax
      if (ramMax) limits.memory = `${ramMax}Mi`
      if (resourceMode === '2' && gpuMax) limits.gpu = gpuMax
      if (cpuMin) requests.cpu = cpuMin
      if (ramMin) requests.memory = `${ramMin}Mi`
      if (Object.keys(limits).length === 0 && Object.keys(requests).length === 0) {
        throw new Error('请填写资源配置')
      }
      return api.post('/v1/pub/patchResource', { name: selected, limits, requests })
    },
    onSuccess: () => {
      toast.success('修改成功')
      setResourceEditing(false)
      invalidate()
    },
    onError: (error) => toast.error('修改失败', errorMessage(error)),
  })

  const accessMutation = useMutation({
    mutationFn: async () => {
      const rows = portRows.filter((row) => row.port)
      const ports = rows.map((row) => ({ containerPort: Number(row.port), protocol: row.protocol }))
      // 厂商：先改 Deployment 端口，再改 Service 端口，最后同步 software 端口
      await api.put('/v1/service/patchService', {
        type: 'Deployment',
        serviceName: selected,
        portList: ports,
      })
      await api.put('/v1/service/patchService', {
        type: 'Service',
        serviceName: selected,
        portList: rows.map((row, index) => ({
          name: `${row.protocol.toLowerCase()}-${selected}-${index}`,
          port: Number(row.port),
          protocol: row.protocol,
          targetPort: Number(row.port),
        })),
      })
      return api.post(
        '/v1/software/servicePort',
        ports.map((port) => ({ containerPort: port.containerPort, serviceName: selected })),
      )
    },
    onSuccess: () => {
      toast.success('修改成功')
      setAccessEditing(false)
      invalidate()
    },
    onError: (error) => toast.error('修改失败', errorMessage(error)),
  })

  const portMutation = useMutation({
    mutationFn: (payload: { type: string; rows: PortRow[] }) =>
      api.post(`/v1/service/${encodeURIComponent(selected)}/nodePort`, {
        type: payload.type,
        nodePorts: payload.rows
          .filter((row) => row.port)
          .map((row) => ({
            port: Number(row.port),
            protocol: row.protocol,
            nodePort: row.nodePort ? Number(row.nodePort) : null,
          })),
      }),
    onSuccess: () => {
      toast.success('修改成功')
      setDiscoveryEditing(false)
      invalidate()
    },
    onError: (error) => toast.error('修改失败', errorMessage(error)),
  })

  const volumeMutation = useMutation({
    mutationFn: () =>
      api.post(`/v1/service/${encodeURIComponent(selected)}/updateVolumes`, {
        configMapList: configRows
          .filter((row) => row.dir && row.configmap)
          .map((row) => ({ dir: row.dir, keys: row.keys, configmap: row.configmap })),
        hostPathList: volumeRows
          .filter((row) => row.hostPath.trim() && row.podPath.trim())
          .map((row) => ({
            hostPath: row.hostPath.trim(),
            podPath: row.podPath.trim(),
            readOnly: row.readOnly ? 2 : 1,
          })),
      }),
    onSuccess: () => {
      toast.success('保存成功')
      setConfigEditing(false)
      invalidate()
    },
    onError: (error) => toast.error('保存失败', errorMessage(error)),
  })

  const commandMutation = useMutation({
    mutationFn: () =>
      api.put(`/v1/service/patchCommand/${encodeURIComponent(selected)}`, {
        command: entryMode === '2' ? commands.map((item) => item.trim()).filter(Boolean) : [],
        args: commandMode === '2' ? args.map((item) => item.trim()).filter(Boolean) : [],
      }),
    onSuccess: () => {
      toast.success('保存成功')
      setAssistEditing(false)
      invalidate()
    },
    onError: (error) => toast.error('保存失败', errorMessage(error)),
  })

  const healthMutation = useMutation({
    mutationFn: () =>
      api.put('/v1/service/healthCheck', {
        name: selected,
        readiness: formToProbe(readiness),
        liveness: formToProbe(liveness),
      }),
    onSuccess: () => {
      toast.success('修改成功')
      setHealthEditing(false)
      invalidate()
    },
    onError: (error) => toast.error('修改失败', errorMessage(error)),
  })

  const scheduleMutation = useMutation({
    mutationFn: async () => {
      const expr = (row: { host?: string; service?: string; operator: string; value: string }) => ({
        key: row.host || row.service || 'kubernetes.io/hostname',
        operator: row.operator,
        ...(row.operator === 'Exists' || row.operator === 'DoesNotExist'
          ? {}
          : { values: row.value ? [row.value] : [] }),
      })
      const nodePreferred: Array<Record<string, unknown>> = []
      const nodeRequired: Array<Record<string, unknown>> = []
      nodeAffinityRows.forEach((row) => {
        if (!row.host) return
        const item = { weight: 1, preference: { matchExpressions: [expr(row)] } }
        if (row.mode === '0') nodeRequired.push(expr(row))
        else nodePreferred.push(item)
      })
      const podAffinity: { preferred: Array<Record<string, unknown>>; required: Array<Record<string, unknown>> } = {
        preferred: [],
        required: [],
      }
      const podAnti: { preferred: Array<Record<string, unknown>>; required: Array<Record<string, unknown>> } = {
        preferred: [],
        required: [],
      }
      serviceAffinityRows.forEach((row) => {
        if (!row.service) return
        const selector = { labelSelector: { matchExpressions: [expr(row)] } }
        const preferred = {
          weight: 1,
          podAffinityTerm: { topologyKey: 'kubernetes.io/hostname', ...selector },
        }
        if (row.mode === '2') podAnti.preferred.push(preferred)
        else if (row.mode === '3') podAnti.required.push(selector)
        else if (row.mode === '0') podAffinity.required.push(selector)
        else podAffinity.preferred.push(preferred)
      })
      const affinity: Record<string, unknown> = {}
      if (nodePreferred.length || nodeRequired.length) {
        affinity.nodeAffinity = {
          ...(nodePreferred.length
            ? { preferredDuringSchedulingIgnoredDuringExecution: nodePreferred }
            : {}),
          ...(nodeRequired.length
            ? {
                requiredDuringSchedulingIgnoredDuringExecution: {
                  nodeSelectorTerms: [{ matchExpressions: nodeRequired }],
                },
              }
            : {}),
        }
      }
      if (podAffinity.preferred.length || podAffinity.required.length) {
        affinity.podAffinity = {
          ...(podAffinity.preferred.length
            ? { preferredDuringSchedulingIgnoredDuringExecution: podAffinity.preferred }
            : {}),
          ...(podAffinity.required.length
            ? { requiredDuringSchedulingIgnoredDuringExecution: podAffinity.required }
            : {}),
        }
      }
      if (podAnti.preferred.length || podAnti.required.length) {
        affinity.podAntiAffinity = {
          ...(podAnti.preferred.length
            ? { preferredDuringSchedulingIgnoredDuringExecution: podAnti.preferred }
            : {}),
          ...(podAnti.required.length
            ? { requiredDuringSchedulingIgnoredDuringExecution: podAnti.required }
            : {}),
        }
      }
      const nodeSelector = nodeMode === '2' && advNode ? { 'kubernetes.io/hostname': advNode } : null
      // 厂商：节点调度走 /cloud/services/{svc}/affinity 的 PATCH
      await request(`/cloud/services/${encodeURIComponent(selected)}/affinity`, {
        method: 'PATCH',
        body: {
          spec: {
            template: {
              spec: { affinity: nodeMode === '3' ? affinity : null, nodeSelector },
            },
          },
        },
      })
      return api.post('/v1/service/tolerance', undefined, { serviceName: selected, type: 0 })
    },
    onSuccess: () => {
      toast.success('修改成功')
      setNodeEditing(false)
      invalidate()
    },
    onError: (error) => toast.error('修改失败', errorMessage(error)),
  })

  /* ---------------------------- actions ---------------------------- */

  function closePanel() {
    if (onClose) {
      onClose()
      return
    }
    const from = searchParams.get('from')
    if (searchParams.has('service') || from) {
      const next = new URLSearchParams(searchParams)
      next.delete('service')
      next.delete('from')
      setSearchParams(next, { replace: true })
    }
    navigate(from === 'base-service' ? '/software/application/base-service' : '/software/application/service')
  }

  useEffect(() => {
    if (!selected) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closePanel()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selected, searchParams, onClose])

  function exportConfig() {
    if (!detail) return
    const payload = {
      serviceName: selected,
      基本信息: basic,
      环境变量: envRows.filter((row) => row.name),
      资源配置: { ramMin, ramMax, cpuMin, cpuMax, gpuMax },
      访问方式: portRows,
      服务发现: { nodePortEnabled, nodeRows },
      辅助设置: { entryMode, commands, args },
      服务配置: { configMapList: configRows, hostPathList: volumeRows },
      健康检查: { readiness, liveness },
      节点调度: { nodeMode, advNode, nodeAffinityRows, serviceAffinityRows },
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `service-config-${selected}-${Date.now()}.json`
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    toast.success('配置已导出')
  }

  const PATH_PATTERN = /^\/[0-9a-zA-Z\-_/]*$/

  function validateEnvRows() {
    const errors: Record<number, { name?: string; value?: string }> = {}
    const names = new Set<string>()
    envRows.forEach((row, index) => {
      const name = row.name.trim()
      const item: { name?: string; value?: string } = {}
      if (!name) item.name = '请填写变量名'
      else if (!/^[a-zA-Z-_].*$/.test(name)) item.name = '变量名只能以字母、下划线、中划线作为开头'
      else if (!/^[a-zA-Z0-9-_.]+$/.test(name)) item.name = '变量名只能由字母、数组、下划线、中划线、小数点组成'
      else if (name.length < 2 || name.length > 63) item.name = '变量名长度在2~63个字符之间'
      else if (names.has(name)) item.name = '填写的值重复'
      if (name) names.add(name)
      if (!row.value) item.value = '环境变量的值不能为空'
      if (item.name || item.value) errors[index] = item
    })
    setEnvErrors(errors)
    return Object.keys(errors).length === 0
  }

  function validatePortRows() {
    const errors: Record<number, string> = {}
    const seen = new Set<string>()
    portRows.forEach((row, index) => {
      const port = row.port.trim()
      if (!port) errors[index] = '请填写端口号'
      else if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
        errors[index] = '端口数值大小在1~65535之间'
      } else if (seen.has(port)) errors[index] = '填写的值重复'
      if (port) seen.add(port)
    })
    setPortErrors(errors)
    return Object.keys(errors).length === 0
  }

  function validateNodePortRows() {
    if (!nodePortEnabled) return true
    if (nodeRows.length === 0) {
      toast.error('至少添加一个NodePort')
      return false
    }
    const errors: Record<number, string> = {}
    const seen = new Set<string>()
    // 已属于当前服务的 NodePort 不算被占用
    const ownPorts = new Set(
      (detail?.service?.spec?.ports ?? []).map((port) => (port.nodePort ? String(port.nodePort) : '')).filter(Boolean),
    )
    nodeRows.forEach((row, index) => {
      const port = row.nodePort.trim()
      if (!port) return
      if (!/^\d+$/.test(port) || Number(port) < 10000 || Number(port) > 65535) {
        errors[index] = '端口数值大小在10000~65535之间'
      } else if (seen.has(port)) {
        errors[index] = '已填写过该端口'
      } else {
        const occupied = nodePortUsed.find((item) => String(item.port) === port && !ownPorts.has(String(item.port)))
        if (occupied) errors[index] = `该端口已被${occupied.name || ''}占用`
      }
      if (port) seen.add(port)
    })
    setNodePortErrors(errors)
    return Object.keys(errors).length === 0
  }

  function validateConfigRows() {
    const next = { dir: {} as Record<number, string>, group: {} as Record<number, string>, files: {} as Record<number, string>, host: {} as Record<number, string>, pod: {} as Record<number, string> }
    configRows.forEach((row, index) => {
      if (!row.dir.trim()) next.dir[index] = '文件路径不能为空'
      else if (!PATH_PATTERN.test(row.dir.trim())) next.dir[index] = '以/开头，由数字、字母、中划线、下划线组成！'
      if (!row.configmap) next.group[index] = '请选择配置组'
      if (!row.keys.length) next.files[index] = '请选择至少一个配置文件'
    })
    volumeRows.forEach((row, index) => {
      if (!row.hostPath.trim()) next.host[index] = '文件路径不能为空'
      else if (!PATH_PATTERN.test(row.hostPath.trim())) next.host[index] = '以/开头，由数字、字母、中划线、下划线组成！'
      if (!row.podPath.trim()) next.pod[index] = '文件路径不能为空'
      else if (!PATH_PATTERN.test(row.podPath.trim())) next.pod[index] = '以/开头，由数字、字母、中划线、下划线组成！'
    })
    setConfigErrors(next)
    return !Object.values(next).some((group) => Object.keys(group).length > 0)
  }

  function validateProbeForm(form: ProbeForm) {    const errors: Record<string, string> = {}
    if (form.type === 0) return errors
    const port = form.port.trim()
    if (!port) errors.port = '端口不能为空'
    else if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
      errors.port = '端口数值大小在1~65535之间'
    }
    ;(
      ['initialDelaySeconds', 'timeoutSeconds', 'periodSeconds', 'successThreshold', 'failureThreshold'] as const
    ).forEach((key) => {
      if (!form[key].trim()) errors[key] = '数值不能为空'
    })
    if (form.type === 1 && form.path && !PATH_PATTERN.test(form.path)) {
      errors.path = '以/开头，由数字、字母、中划线、下划线组成！'
    }
    return errors
  }

  function validateHealth() {
    const next = { readiness: validateProbeForm(readiness), liveness: validateProbeForm(liveness) }
    setHealthErrors(next)
    return Object.keys(next.readiness).length === 0 && Object.keys(next.liveness).length === 0
  }

  const clearConfigError = (kind: 'dir' | 'group' | 'files' | 'host' | 'pod', index: number) =>
    setConfigErrors((prev) => ({ ...prev, [kind]: { ...prev[kind], [index]: '' } }))
  const clearEnvError = (index: number, kind: 'name' | 'value') =>
    setEnvErrors((prev) => ({ ...prev, [index]: { ...prev[index], [kind]: '' } }))

  async function saveVolumes() {
    if (!validateConfigRows()) return
    const ok = await confirm({
      title: '保存服务配置？',
      description: '保存后将以当前文件映射与主机路径覆盖服务存储配置。',
      confirmText: '保存',
    })
    if (ok) volumeMutation.mutate()
  }

  // 厂商行为：按当前镜像重新拉取镜像内置环境变量（PATH 除外，_SERVICE_NAME 保留首行）
  async function loadImageEnv() {
    if (!detail) return
    const info = detail.imageInfo
    const imageName =
      (info && typeof info === 'object' && info.imageName) ||
      (typeof info === 'string' ? info : '') ||
      container?.image ||
      ''
    const version = info && typeof info === 'object' ? info.version || '' : ''
    const lastColon = imageName.lastIndexOf(':')
    const name = lastColon > imageName.lastIndexOf('/') ? imageName.slice(0, lastColon) : imageName
    const tag = version || (lastColon > imageName.lastIndexOf('/') ? imageName.slice(lastColon + 1) : 'latest')
    if (!name) {
      toast.error('加载失败', '未获取到镜像信息')
      return
    }
    setImageEnvLoading(true)
    try {
      const list = await api.get<Array<{ name?: string; value?: string }>>('/v1/image/image_env', { name, tag })
      setEnvRows((rows) => {
        const keep = rows.length > 0 && rows[0].name === '_SERVICE_NAME' ? rows[0] : null
        const next = (Array.isArray(list) ? list : [])
          .filter((item) => item.name && item.name !== 'PATH')
          .map((item) => ({ name: item.name || '', type: 'text' as const, value: item.value ?? '' }))
        return keep ? [keep, ...next] : next
      })
      setEnvEditing(true)
    } catch (error) {
      toast.error('加载失败', errorMessage(error))
    } finally {
      setImageEnvLoading(false)
    }
  }

  const basicEditLink = (field: string, save: () => void, validate?: () => boolean) => {
    if (editingField === field) {
      return (
        <>
          <button
            type="button"
            className={linkCls}
            onClick={() => {
              if (!validate || validate()) save()
            }}
          >
            保存
          </button>
          <button
            type="button"
            className={linkCls}
            onClick={() => {
              setEditingField(null)
              setReplicasError('')
              const podTemplate = detail?.deployment?.spec?.template
              setBasic((prev) => ({
                ...prev,
                name: podTemplate?.metadata?.annotations?.['gaop/serviceLabel'] || detail?.nameUs || '',
                nameUs: detail?.nameUs || '',
                nameFr: detail?.nameFr || '',
                hostName: podTemplate?.spec?.hostname || '',
                replicas: String(detail?.deployment?.spec?.replicas ?? 1),
                priority: podTemplate?.spec?.priorityClassName || '',
                serverKeys: (podTemplate?.metadata?.annotations?.['gaop/serviceRole'] || '')
                  .split(',')
                  .filter(Boolean),
              }))
            }}
          >
            取消
          </button>
        </>
      )
    }
    return (
      <button
        type="button"
        className={linkCls}
        onClick={() => {
          setReplicasError('')
          setEditingField(field)
        }}
      >
        修改
      </button>
    )
  }

  const visibleServices = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    if (!q) return services
    return services.filter((service) => serviceNameOf(service).toLowerCase().includes(q))
  }, [services, keyword])

  const addressText = useMemo(() => {
    const ports = detail?.service?.spec?.ports ?? []
    if (ports.length > 0) {
      return ports
        .map((port) => `容器端口：${port.targetPort || port.port} 集群内：${selected}:${port.port}`)
        .join('；')
    }
    const containerPorts = container?.ports ?? []
    if (containerPorts.length > 0) {
      return containerPorts
        .map((port) => `容器端口：${port.containerPort} 集群内：${selected}:${port.containerPort}`)
        .join('；')
    }
    return '—'
  }, [detail, container, selected])

  /* ---------------------------- fallback list ---------------------------- */

  if (!selected) {
    return (
      <div>
        <div className="mb-3 flex items-center justify-between">
          <input
            className="field h-8 w-[240px]"
            placeholder="请输入服务名/服务标识搜索"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
          />
        </div>
        <div className="border border-line">
          <table className="w-full">
            <thead>
              <tr className="bg-paper-2/50 text-[14px] text-ink-3">
                <th className="h-9 w-16 text-center font-normal">序号</th>
                <th className="h-9 text-left font-normal">服务名称</th>
                <th className="h-9 text-left font-normal">服务标识</th>
                <th className="h-9 text-right font-normal">操作</th>
              </tr>
            </thead>
            <tbody>
              {visibleServices.map((service, index) => {
                const name = serviceNameOf(service)
                return (
                  <tr
                    key={serviceKeyOf(service)}
                    className="cursor-pointer border-t border-line text-[14px] hover:bg-paper-2/40"
                    onClick={() => setSearchParams({ service: serviceKeyOf(service) }, { replace: true })}
                  >
                    <td className="h-10 text-center text-ink-3">{index + 1}</td>
                    <td>{name}</td>
                    <td className="text-ink-3">{serviceKeyOf(service) || '—'}</td>
                    <td className="text-right text-[#4aa3f0]">配置</td>
                  </tr>
                )
              })}
              {visibleServices.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-[14px] text-mute">
                    {servicesQuery.isLoading ? '正在加载…' : '暂无服务'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    )
  }

  /* ---------------------------- config panel ---------------------------- */

  const probeEditor = (
    form: ProbeForm,
    setForm: (next: ProbeForm) => void,
    label: string,
    errors: Record<string, string>,
    clearError: (key: string) => void,
  ) => (
    <div>
      <div className="flex h-8 items-center">
        <span className="w-[98px] flex-none whitespace-nowrap text-[14px] text-white">{label}：</span>
        <div className="flex items-center gap-2">
          {[
            { value: 0, label: '无' },
            { value: 1, label: 'HTTP' },
            { value: 2, label: 'TCP' },
          ].map((option) => (
            <Radio
              key={option.value}
              checked={form.type === option.value}
              label={option.label}
              disabled={!healthEditing}
              onClick={() => setForm({ ...form, type: option.value })}
            />
          ))}
        </div>
      </div>
      {form.type !== 0 && (
        <>
          <div className="-mx-3 flex h-8 items-center px-3 text-[13px] leading-[32px] text-[#ff0000]">
            {form.type === 1
              ? '通过 HTTP GET 请求进行健康检查。如果响应状态码小于 400，则认为容器健康'
              : '检测端口是否为打开状态，若端口为关闭或进程停止关闭状态，则健康检查不通过'}
          </div>
          <div className="-mx-3 mt-3 grid grid-cols-4 text-[14px] leading-[32px] text-white/85">
            <span className="px-3">端口</span>
            <span className="px-3">首次检测延时（秒）</span>
            <span className="px-3">检测超时（秒）</span>
            <span className="px-3">检测间隔（秒）</span>
          </div>
          <div className="-mx-3 grid grid-cols-4">
            <div className="px-3">
              <input
                className={cn(inputCls, errors.port && 'field-error')}
                disabled={!healthEditing}
                value={form.port}
                onChange={(event) => {
                  setForm({ ...form, port: event.target.value })
                  clearError('port')
                }}
              />
              {errors.port && <div className="mt-1 text-[12px] leading-4 text-[#ff0000]">{errors.port}</div>}
            </div>
            <div className="px-3">
              <input
                className={cn(inputCls, errors.initialDelaySeconds && 'field-error')}
                disabled={!healthEditing}
                value={form.initialDelaySeconds}
                onChange={(event) => {
                  setForm({ ...form, initialDelaySeconds: event.target.value })
                  clearError('initialDelaySeconds')
                }}
              />
              {errors.initialDelaySeconds && (
                <div className="mt-1 text-[12px] leading-4 text-[#ff0000]">{errors.initialDelaySeconds}</div>
              )}
            </div>
            <div className="px-3">
              <input
                className={cn(inputCls, errors.timeoutSeconds && 'field-error')}
                disabled={!healthEditing}
                value={form.timeoutSeconds}
                onChange={(event) => {
                  setForm({ ...form, timeoutSeconds: event.target.value })
                  clearError('timeoutSeconds')
                }}
              />
              {errors.timeoutSeconds && (
                <div className="mt-1 text-[12px] leading-4 text-[#ff0000]">{errors.timeoutSeconds}</div>
              )}
            </div>
            <div className="px-3">
              <input
                className={cn(inputCls, errors.periodSeconds && 'field-error')}
                disabled={!healthEditing}
                value={form.periodSeconds}
                onChange={(event) => {
                  setForm({ ...form, periodSeconds: event.target.value })
                  clearError('periodSeconds')
                }}
              />
              {errors.periodSeconds && (
                <div className="mt-1 text-[12px] leading-4 text-[#ff0000]">{errors.periodSeconds}</div>
              )}
            </div>
          </div>
          <div
            className={cn(
              '-mx-3 mt-[11px] grid text-[14px] leading-[32px] text-white/85',
              form.type === 1 ? 'grid-cols-4' : 'grid-cols-2',
            )}
          >
            {form.type === 1 && <span className="col-span-2 px-3">路径</span>}
            <span className="px-3">健康阈值（成功次数）</span>
            <span className="px-3">异常阈值（失败次数）</span>
          </div>
          <div className={cn('-mx-3 grid', form.type === 1 ? 'grid-cols-4' : 'grid-cols-2')}>
            {form.type === 1 && (
              <div className="col-span-2 px-3">
                <input
                  className={cn(inputCls, errors.path && 'field-error')}
                  disabled={!healthEditing}
                  value={form.path}
                  onChange={(event) => {
                    setForm({ ...form, path: event.target.value })
                    clearError('path')
                  }}
                />
                {errors.path && <div className="mt-1 text-[12px] leading-4 text-[#ff0000]">{errors.path}</div>}
              </div>
            )}
            <div className="px-3">
              <input
                className={cn(inputCls, errors.successThreshold && 'field-error')}
                disabled={!healthEditing}
                value={form.successThreshold}
                onChange={(event) => {
                  setForm({ ...form, successThreshold: event.target.value })
                  clearError('successThreshold')
                }}
              />
              {errors.successThreshold && (
                <div className="mt-1 text-[12px] leading-4 text-[#ff0000]">{errors.successThreshold}</div>
              )}
            </div>
            <div className="px-3">
              <input
                className={cn(inputCls, errors.failureThreshold && 'field-error')}
                disabled={!healthEditing}
                value={form.failureThreshold}
                onChange={(event) => {
                  setForm({ ...form, failureThreshold: event.target.value })
                  clearError('failureThreshold')
                }}
              />
              {errors.failureThreshold && (
                <div className="mt-1 text-[12px] leading-4 text-[#ff0000]">{errors.failureThreshold}</div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )

  return (
    <div className="fixed inset-0 z-[80] flex justify-end bg-[#04090f]/50" onClick={closePanel}>
      <div className="service-config flex h-full w-full max-w-[1100px] flex-col bg-[#111930]" onClick={(event) => event.stopPropagation()}>
      <header className="flex h-[53px] flex-none items-center gap-3 border-b border-[#1b3550] bg-[#0f2133] px-[10px]">
        <button
          type="button"
          onClick={closePanel}
          className="flex h-[19px] w-7 items-center justify-center text-white transition-colors hover:text-white/80"
          title="关闭"
        >
          <X size={16} />
        </button>
        <span className="text-[16px] font-medium text-white/85">服务配置: {serviceLabel || selected}</span>
        <div className="ml-auto">
          <button
            type="button"
            onClick={exportConfig}
            className="export-btn inline-flex h-8 items-center gap-[6px] rounded-[2px] border border-[#177ddc] bg-[#177ddc] px-[15px] text-[14px] text-white transition-colors hover:border-[#1a8ce8] hover:bg-[#1a8ce8]"
          >
            <Download size={13} /> 配置导出
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <nav className="relative w-[130px] flex-none">
          {NAV.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                document.getElementById(item.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                setActiveNav(item.id)
              }}
              className={cn(
                'flex h-[46px] w-full items-center px-6 text-left text-[14px] transition-colors',
                activeNav === item.id ? 'text-[#2db7f5]' : 'text-white/85 hover:text-white',
              )}
            >
              {item.label}
            </button>
          ))}
          {NAV.findIndex((item) => item.id === activeNav) >= 0 && (
            <span
              className="pointer-events-none absolute right-0 w-[2px] bg-[#2db7f5]"
              style={{ top: NAV.findIndex((item) => item.id === activeNav) * 46, height: 46 }}
            />
          )}
        </nav>

        <div ref={scrollRef} className="min-w-0 flex-1 overflow-auto pb-4 pl-[13px]">
          {detailQuery.isLoading ? (
            <div className="py-20 text-center text-[14px] text-mute">正在读取服务配置…</div>
          ) : (
            <>
              {/* 基本信息 */}
              <Section id="BaseForm" title="基本信息">
                <FieldRow label="服务名称" action={basicEditLink('name', () => renameMutation.mutate())}>
                  <input
                    className={inputCls}
                    disabled={editingField !== 'name'}
                    value={basic.name}
                    onChange={(event) => setBasic({ ...basic, name: event.target.value })}
                  />
                </FieldRow>
                <FieldRow label="英文名称" action={basicEditLink('nameUs', () => renameMutation.mutate())}>
                  <input
                    className={inputCls}
                    disabled={editingField !== 'nameUs'}
                    value={basic.nameUs}
                    onChange={(event) => setBasic({ ...basic, nameUs: event.target.value })}
                  />
                </FieldRow>
                <FieldRow label="法文名称" action={basicEditLink('nameFr', () => renameMutation.mutate())}>
                  <input
                    className={inputCls}
                    disabled={editingField !== 'nameFr'}
                    value={basic.nameFr}
                    onChange={(event) => setBasic({ ...basic, nameFr: event.target.value })}
                  />
                </FieldRow>
                <FieldRow label="服务上次状态" wide>
                  <div className="flex h-8 items-center text-[14px] text-white/85">
                    {detail?.terminated ? 'Terminated' : '暂无记录'}
                  </div>
                </FieldRow>
                <FieldRow label="所属节点" wide>
                  <div className="flex h-8 items-center text-[14px] text-white/85">
                    {detail?.belongNodeList?.join(', ') || detail?.hostIP || '—'}
                  </div>
                </FieldRow>
                <FieldRow label="服务地址" wide>
                  <div className="flex h-8 items-center gap-2 text-[14px] text-white/85">
                    <span>{addressText}</span>
                    <button
                      type="button"
                      title="复制"
                      onClick={() => {
                        navigator.clipboard?.writeText(addressText)
                        toast.success('已复制服务地址')
                      }}
                      className="text-white/85 transition-colors hover:text-white"
                    >
                      <Copy size={13} />
                    </button>
                  </div>
                </FieldRow>
                <FieldRow label="资源优先级" action={basicEditLink('priority', () => priorityMutation.mutate())}>
                  <SelectBox
                    value={basic.priority}
                    disabled={editingField !== 'priority'}
                    placeholder="无"
                    options={[
                      { value: '', label: '无' },
                      { value: 'low-priority', label: '低' },
                      { value: 'mid-priority', label: '中' },
                      { value: 'high-priority', label: '高' },
                      { value: 'top-high-priority', label: '极高' },
                    ]}
                    onChange={(value) => setBasic({ ...basic, priority: value })}
                  />
                </FieldRow>
                <FieldRow
                  label="实例数量"
                  action={basicEditLink(
                    'replicas',
                    () => scaleMutation.mutate(),
                    () => {
                      if (!basic.replicas.trim()) {
                        setReplicasError('实例数量不能为空')
                        return false
                      }
                      setReplicasError('')
                      return true
                    },
                  )}
                >
                  <input
                    className={cn(inputCls, replicasError && 'field-error')}
                    type="number"
                    min={0}
                    max={5}
                    disabled={editingField !== 'replicas'}
                    value={basic.replicas}
                    onChange={(event) => {
                      setBasic({ ...basic, replicas: event.target.value })
                      setReplicasError('')
                    }}
                  />
                  {replicasError && (
                    <div className="mt-1 text-[12px] leading-4 text-[#ff0000]">{replicasError}</div>
                  )}
                </FieldRow>
                <FieldRow label="hostName" action={basicEditLink('hostName', () => hostNameMutation.mutate())}>
                  <input
                    className={inputCls}
                    disabled={editingField !== 'hostName'}
                    value={basic.hostName}
                    onChange={(event) => setBasic({ ...basic, hostName: event.target.value })}
                  />
                </FieldRow>
                <FieldRow label="所属可操作服务" action={basicEditLink('serverKeys', () => roleMutation.mutate())}>
                  <ServerKeysSelect
                    value={basic.serverKeys}
                    options={serviceKeyOptions}
                    editing={editingField === 'serverKeys'}
                    onChange={(next) => setBasic({ ...basic, serverKeys: next })}
                  />
                </FieldRow>
              </Section>

              {/* 环境变量 */}
              <Section
                id="EnvValue"
                title="环境变量"
                editing={envEditing}
                onEdit={() => {
                  setEnvErrors({})
                  setEnvEditing(true)
                }}
                onSave={() => {
                  if (validateEnvRows()) envMutation.mutate()
                }}
                onCancel={() => {
                  setEnvEditing(false)
                  setEnvErrors({})
                  setEnvRows(
                    (container?.env ?? []).map((item) => {
                      const fieldPath = item.valueFrom?.fieldRef?.fieldPath
                      return fieldPath
                        ? { name: item.name, type: 'podType' as const, value: POD_FIELD_BY_PATH[fieldPath] || fieldPath }
                        : { name: item.name, type: 'text' as const, value: item.value ?? '' }
                    }),
                  )
                }}
              >
                <div className="-mx-3 flex text-[14px] leading-[22px] text-white/85">
                  <span className="w-1/4 px-3">变量名</span>
                  <span className="w-[16.6667%] px-3">类型</span>
                  <span className="w-[41.6667%] px-3">变量值</span>
                  <span className="w-[16.6667%] px-3">操作</span>
                </div>
                <div className="space-y-[10px]">
                  {envRows.map((row, index) => (
                    <div key={index} className="-mx-3 flex items-start">
                      <div className="w-1/4 px-3">
                        <input
                          className={cn(inputCls, envErrors[index]?.name && 'field-error')}
                          disabled={!envEditing}
                          value={row.name}
                          onChange={(event) => {
                            setEnvRows((rows) =>
                              rows.map((item, i) => (i === index ? { ...item, name: event.target.value } : item)),
                            )
                            clearEnvError(index, 'name')
                          }}
                        />
                        {envErrors[index]?.name && (
                          <div className="mt-1 text-[12px] leading-4 text-[#ff0000]">{envErrors[index].name}</div>
                        )}
                      </div>
                      <div className="w-[16.6667%] px-3">
                        {envEditing ? (
                          <SelectBox
                            value={row.type}
                            options={[
                              { value: 'text', label: '普通变量' },
                              { value: 'podType', label: 'Pod类型' },
                            ]}
                            onChange={(value) =>
                              setEnvRows((rows) =>
                                rows.map((item, i) =>
                                  i === index ? { ...item, type: value as EnvRow['type'], value: '' } : item,
                                ),
                              )
                            }
                          />
                        ) : (
                          <span className="flex h-8 items-center text-[14px] text-white/85">
                            {row.type === 'podType' ? 'Pod类型' : '普通变量'}
                          </span>
                        )}
                      </div>
                      <div className="w-[41.6667%] px-3">
                        {envEditing && row.type === 'podType' ? (
                          <SelectBox
                            value={row.value}
                            placeholder="请选择"
                            options={POD_FIELD_OPTIONS}
                            onChange={(value) =>
                              setEnvRows((rows) => rows.map((item, i) => (i === index ? { ...item, value } : item)))
                            }
                          />
                        ) : (
                          <input
                            className={cn(inputCls, envErrors[index]?.value && 'field-error')}
                            disabled={!envEditing}
                            value={row.value}
                            onChange={(event) => {
                              setEnvRows((rows) =>
                                rows.map((item, i) => (i === index ? { ...item, value: event.target.value } : item)),
                              )
                              clearEnvError(index, 'value')
                            }}
                          />
                        )}
                        {envErrors[index]?.value && (
                          <div className="mt-1 text-[12px] leading-4 text-[#ff0000]">{envErrors[index].value}</div>
                        )}
                      </div>
                      <div className="w-[16.6667%] px-3">
                        <button
                          type="button"
                          className="text-[14px] text-[#ff0000] hover:text-[#ff4d4d]"
                          onClick={() => {
                            setEnvEditing(true)
                            setEnvRows((rows) => rows.filter((_, i) => i !== index))
                          }}
                        >
                          删除
                        </button>
                      </div>
                    </div>
                  ))}
                  {envRows.length === 0 && <div className="py-1 text-[14px] text-mute">暂无环境变量</div>}
                </div>
                <div className="mt-[18px] flex items-center gap-5">
                  <button
                    type="button"
                    className={linkCls}
                    onClick={() => {
                      setEnvEditing(true)
                      setEnvRows((rows) => [...rows, { name: '', type: 'text', value: '' }])
                    }}
                  >
                    添加环境变量
                  </button>
                  <button type="button" className={linkCls} disabled={imageEnvLoading} onClick={loadImageEnv}>
                    {imageEnvLoading ? '加载中…' : '加载镜像环境变量'}
                  </button>
                </div>
              </Section>

              {/* 资源配置 */}
              <Section
                id="ResourceSetting"
                title="资源分配"
                editing={resourceEditing}
                onEdit={() => setResourceEditing(true)}
                onSave={() => resourceMutation.mutate()}
                onCancel={() => {
                  setResourceEditing(false)
                  const res = container?.resources
                  setRamMin(res?.requests?.memory ? memValue(res.requests.memory) : '')
                  setRamMax(res?.limits?.memory ? memValue(res.limits.memory) : '')
                  setCpuMin(cpuValue(res?.requests?.cpu))
                  setCpuMax(cpuValue(res?.limits?.cpu))
                  setGpuMax(res?.limits?.gpu?.replace(/[^\d.]/g, '') || '')
                }}
              >
                <div className="flex items-center">
                  <span className="w-[70px] flex-none whitespace-nowrap text-[14px] text-white">选择配置：</span>
                  <div className="flex items-center gap-2">
                    <Radio
                      checked={resourceMode === '1'}
                      label="X86计算"
                      disabled={!resourceEditing}
                      onClick={() => setResourceMode('1')}
                    />
                    <Radio
                      checked={resourceMode === '2'}
                      label="高性能计算GPU"
                      disabled={!resourceEditing}
                      onClick={() => setResourceMode('2')}
                    />
                  </div>
                  <div className="group relative ml-3 flex items-center gap-1">
                    <CircleAlert size={14} className="text-[#ff0000]" />
                    <span className="cursor-default text-[14px] text-[#ff0000]">剩余资源</span>
                    <div className="pointer-events-none absolute bottom-full left-0 z-20 mb-1 hidden min-w-[260px] whitespace-nowrap border border-[#33506e] bg-[#0e2233] px-3 py-2 text-[12px] leading-[20px] text-[#c6dbef] shadow-lg group-hover:block">
                      {nodeList.length === 0 && <div>暂无节点资源信息</div>}
                      {nodeList.map((node) => {
                        const name = node.objectMeta?.name || node.name || ''
                        const cpu = node.cpu_total ?? node.cpu
                        const memory =
                          node.memory ??
                          (node.memory_total_kb !== undefined
                            ? Math.round((Number(node.memory_total_kb) / 1024 / 1024) * 10) / 10
                            : undefined)
                        return (
                          <div key={name}>
                            节点：{name} cpu: {cpu !== undefined ? `${cpu} m` : '—'} 内存:{' '}
                            {memory !== undefined ? `${memory} GB` : '—'}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                </div>
                <div className="mt-[10px] flex items-center gap-[10px]">
                  {resourceMode === '1' &&
                    [
                      { key: '0', title: '1X', ram: '128M 内存', cpu: '0.1~0.5CPU', min: '0.1', max: '0.5', ramMin: '100', ramMax: '128' },
                      { key: '1', title: '4X', ram: '1GB 内存', cpu: '0.4~1CPU', min: '0.4', max: '1', ramMin: '400', ramMax: '1024' },
                      { key: '2', title: '8X', ram: '2GB 内存', cpu: '0.8~1CPU', min: '0.8', max: '1', ramMin: '800', ramMax: '2048' },
                      { key: '3', title: '16X', ram: '4GB 内存', cpu: '1CPU', min: '1', max: '1', ramMin: '1024', ramMax: '4096' },
                      { key: '4', title: '32X', ram: '8GB 内存', cpu: '2CPU', min: '2', max: '2', ramMin: '2048', ramMax: '8192' },
                    ].map((preset) => (
                      <button
                        key={preset.key}
                        type="button"
                        disabled={!resourceEditing}
                        onClick={() => {
                          setResourcePreset(preset.key)
                          setCpuMin(preset.min)
                          setCpuMax(preset.max)
                          setRamMin(preset.ramMin)
                          setRamMax(preset.ramMax)
                        }}
                        className={cn(
                          'preset-box h-[120px] flex-none whitespace-nowrap border border-[#434343] px-[7px] pt-[18px] text-left text-[14px] leading-[30px] transition-colors',
                          resourcePreset === preset.key ? 'bg-white/20' : 'bg-white/[0.08]',
                          resourceEditing ? 'text-white' : 'text-white/30',
                        )}
                      >
                        <div className="h-[25px] leading-[25px]">{preset.title}</div>
                        <div>{preset.ram}</div>
                        <div>{preset.cpu}</div>
                      </button>
                    ))}
                  <div
                    className={cn(
                      'preset-box min-h-[120px] w-[300px] flex-none border border-[#434343] px-[7px] pt-[14px] text-[14px] leading-[30px] transition-colors',
                      resourcePreset === '5' ? 'bg-white/20' : 'bg-white/[0.08]',
                      resourceEditing ? 'text-white' : 'text-white/30',
                    )}
                  >
                    <div className="flex h-[25px] items-center leading-[25px]">自定义</div>
                    <div className="flex items-center gap-[3px]">
                      <input
                        className="field h-[30px] w-[78px] border border-[#3a6288] bg-[#182445] px-[11px] text-center text-[14px] text-white outline-none disabled:cursor-default disabled:text-[#aaaaaa] focus:border-[#177ddc]"
                        disabled={!resourceEditing}
                        value={ramMin}
                        onChange={(event) => {
                          setRamMin(event.target.value)
                          setResourcePreset('5')
                        }}
                      />
                      <span className="text-white/85">~</span>
                      <input
                        className="field h-[30px] w-[78px] border border-[#3a6288] bg-[#182445] px-[11px] text-center text-[14px] text-white outline-none disabled:cursor-default disabled:text-[#aaaaaa] focus:border-[#177ddc]"
                        disabled={!resourceEditing}
                        value={ramMax}
                        onChange={(event) => {
                          setRamMax(event.target.value)
                          setResourcePreset('5')
                        }}
                      />
                      <span>MB内存</span>
                    </div>
                    <div className="mt-[5px] flex items-center gap-[3px]">
                      <input
                        className="field h-[30px] w-[78px] border border-[#3a6288] bg-[#182445] px-[11px] text-center text-[14px] text-white outline-none disabled:cursor-default disabled:text-[#aaaaaa] focus:border-[#177ddc]"
                        disabled={!resourceEditing}
                        value={cpuMin}
                        onChange={(event) => {
                          setCpuMin(event.target.value)
                          setResourcePreset('5')
                        }}
                      />
                      <span className="text-white/85">~</span>
                      <input
                        className="field h-[30px] w-[78px] border border-[#3a6288] bg-[#182445] px-[11px] text-center text-[14px] text-white outline-none disabled:cursor-default disabled:text-[#aaaaaa] focus:border-[#177ddc]"
                        disabled={!resourceEditing}
                        value={cpuMax}
                        onChange={(event) => {
                          setCpuMax(event.target.value)
                          setResourcePreset('5')
                        }}
                      />
                      <span>核CPU</span>
                    </div>
                    {resourceMode === '2' && (
                      <div className="mt-[5px] flex items-center gap-[3px]">
                        <input
                          className="field h-[30px] w-[78px] border border-[#3a6288] bg-[#182445] px-[11px] text-center text-[14px] text-white outline-none disabled:cursor-default disabled:text-[#aaaaaa] focus:border-[#177ddc]"
                          disabled={!resourceEditing}
                          value={gpuMax}
                          onChange={(event) => setGpuMax(event.target.value)}
                        />
                        <span>颗GPU</span>
                      </div>
                    )}
                  </div>
                </div>
              </Section>

              {/* 访问方式 */}
              <Section
                id="AccessMethod"
                title="访问方式"
                editing={accessEditing}
                onEdit={() => {
                  setPortErrors({})
                  setAccessEditing(true)
                }}
                onSave={() => {
                  if (validatePortRows()) accessMutation.mutate()
                }}
                onCancel={() => {
                  setAccessEditing(false)
                  setPortErrors({})
                  const ports = (detail?.service?.spec?.ports ?? []).map((port) => ({
                    port: String(port.port ?? ''),
                    protocol: port.protocol || 'TCP',
                    nodePort: port.nodePort ? String(port.nodePort) : '',
                  }))
                  setPortRows(
                    ports.length
                      ? ports
                      : (container?.ports ?? []).map((port) => ({
                          port: String(port.containerPort ?? ''),
                          protocol: port.protocol || 'TCP',
                          nodePort: '',
                        })),
                  )
                }}
              >
                <div className="-mx-3 flex text-[14px] leading-[22px] text-white/85">
                  <span className="w-1/3 px-3">映射端口</span>
                  <span className="w-1/3 px-3">协议</span>
                  <span className="w-1/3 px-3">操作</span>
                </div>
                <div className="space-y-[10px]">
                  {portRows.map((row, index) => (
                    <div key={index} className="-mx-3 flex items-start">
                      <div className="w-1/3 px-3">
                        <input
                          className={cn(inputCls, portErrors[index] && 'field-error')}
                          disabled={!accessEditing}
                          value={row.port}
                          onChange={(event) => {
                            setPortRows((rows) =>
                              rows.map((item, i) => (i === index ? { ...item, port: event.target.value } : item)),
                            )
                            setPortErrors((prev) => ({ ...prev, [index]: '' }))
                          }}
                        />
                        {portErrors[index] && (
                          <div className="mt-1 text-[12px] leading-4 text-[#ff0000]">{portErrors[index]}</div>
                        )}
                      </div>
                      <div className="w-1/3 px-3">
                        {accessEditing ? (
                          <SelectBox
                            value={row.protocol}
                            options={[
                              { value: 'TCP', label: 'TCP' },
                              { value: 'UDP', label: 'UDP' },
                            ]}
                            onChange={(value) =>
                              setPortRows((rows) =>
                                rows.map((item, i) => (i === index ? { ...item, protocol: value } : item)),
                              )
                            }
                          />
                        ) : (
                          <input className={inputCls} disabled value={row.protocol} />
                        )}
                      </div>
                      <div className="w-1/3 px-3">
                        <button
                          type="button"
                          className="text-[14px] text-[#ff0000] hover:text-[#ff4d4d]"
                          onClick={() => {
                            if (portRows.length <= 1) {
                              toast.warn('映射端口至少保留一个')
                              return
                            }
                            setAccessEditing(true)
                            setPortRows((rows) => rows.filter((_, i) => i !== index))
                          }}
                        >
                          删除
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-[18px]">
                  <button
                    type="button"
                    className={linkCls}
                    onClick={() => {
                      setAccessEditing(true)
                      setPortRows((rows) => [...rows, { port: '', protocol: 'TCP', nodePort: '' }])
                    }}
                  >
                    添加映射端口
                  </button>
                </div>
              </Section>

              {/* 服务发现 */}
              <Section
                id="ServiceSearchSetting"
                title="服务发现"
                editing={discoveryEditing}
                onEdit={() => {
                  setNodePortErrors({})
                  setDiscoveryEditing(true)
                }}
                onSave={() => {
                  if (validateNodePortRows()) {
                    portMutation.mutate({
                      type: nodePortEnabled ? 'NodePort' : 'ClusterIP',
                      rows: nodePortEnabled ? nodeRows : portRows,
                    })
                  }
                }}
                onCancel={() => {
                  setDiscoveryEditing(false)
                  setNodePortErrors({})
                  setNodePortEnabled((detail?.service?.spec?.type || 'ClusterIP') === 'NodePort')
                  setNodeRows(
                    (detail?.service?.spec?.ports ?? [])
                      .filter((port) => port.nodePort)
                      .map((port) => ({
                        port: String(port.port ?? ''),
                        protocol: port.protocol || 'TCP',
                        nodePort: String(port.nodePort ?? ''),
                      })),
                  )
                }}
              >
                <div className="flex items-center">
                  <span className="w-[73px] flex-none whitespace-nowrap text-[14px] text-white">NodePort:</span>
                  <div className="flex items-center gap-2">
                    <Radio
                      checked={!nodePortEnabled}
                      label="禁用"
                      disabled={!discoveryEditing}
                      onClick={() => setNodePortEnabled(false)}
                    />
                    <Radio
                      checked={nodePortEnabled}
                      label="启用"
                      disabled={!discoveryEditing}
                      onClick={() => {
                        setNodePortEnabled(true)
                        // 厂商行为：启用时按访问方式的容器端口自动带出 NodePort 行
                        setNodeRows((rows) =>
                          rows.length
                            ? rows
                            : portRows
                                .filter((row) => row.port.trim())
                                .map((row) => ({ port: row.port, protocol: row.protocol, nodePort: '' })),
                        )
                      }}
                    />
                  </div>
                </div>
                {nodePortEnabled && (
                  <>
                    <div className="ml-[61px] -mr-3 mt-[12px] flex text-[14px] leading-[22px] text-white/85">
                      <span className="w-1/4 px-3">端口</span>
                      <span className="w-1/4 px-3">容器端口</span>
                      <span className="w-1/4 px-3">协议</span>
                      <span className="w-1/4 px-3">操作</span>
                    </div>
                    <div className="ml-[61px] -mr-3 space-y-[10px]">
                      {nodeRows.map((row, index) => (
                        <div key={index} className="flex items-start">
                          <div className="w-1/4 px-3">
                            <input
                              className={cn(inputCls, nodePortErrors[index] && 'field-error')}
                              disabled={!discoveryEditing}
                              value={row.nodePort}
                              placeholder="不填则自动分配端口号"
                              onChange={(event) => {
                                setNodeRows((rows) =>
                                  rows.map((item, i) =>
                                    i === index ? { ...item, nodePort: event.target.value } : item,
                                  ),
                                )
                                setNodePortErrors((prev) => ({ ...prev, [index]: '' }))
                              }}
                            />
                            {nodePortErrors[index] && (
                              <div className="mt-1 text-[12px] leading-4 text-[#ff0000]">{nodePortErrors[index]}</div>
                            )}
                          </div>
                          <div className="w-1/4 px-3">
                            <input
                              className={inputCls}
                              disabled={!discoveryEditing}
                              value={row.port}
                              onChange={(event) =>
                                setNodeRows((rows) =>
                                  rows.map((item, i) => (i === index ? { ...item, port: event.target.value } : item)),
                                )
                              }
                            />
                          </div>
                          <div className="w-1/4 px-3">
                            <input className={inputCls} disabled value={row.protocol} />
                          </div>
                          <div className="w-1/4 px-3">
                            <button
                              type="button"
                              className="text-[14px] text-[#ff0000] hover:text-[#ff4d4d]"
                              onClick={() => {
                                setDiscoveryEditing(true)
                                setNodeRows((rows) => rows.filter((_, i) => i !== index))
                              }}
                            >
                              删除
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="ml-[61px] mt-[18px] pl-3">
                      <button
                        type="button"
                        className={linkCls}
                        onClick={() => {
                          setDiscoveryEditing(true)
                          setNodeRows((rows) => [...rows, { port: '', protocol: 'TCP', nodePort: '' }])
                        }}
                      >
                        添加NodePort
                      </button>
                    </div>
                  </>
                )}
              </Section>

              {/* 辅助设置 */}
              <Section
                id="AssistSetting"
                title="辅助设置"
                editing={assistEditing}
                onEdit={() => setAssistEditing(true)}
                onSave={() => {
                  if (entryMode === '2' && !commands.some((item) => item.trim())) {
                    toast.error('至少添加一个命令')
                    return
                  }
                  if (commandMode === '2' && !args.some((item) => item.trim())) {
                    toast.error('至少添加一个命令')
                    return
                  }
                  commandMutation.mutate()
                }}
                onCancel={() => {
                  setAssistEditing(false)
                  const cmd = container?.command ?? []
                  const cmdArgs = container?.args ?? []
                  setEntryMode(cmd.length ? '2' : '1')
                  setCommandMode(cmdArgs.length ? '2' : '1')
                  setCommands(cmd)
                  setArgs(cmdArgs)
                }}
              >
                <div>
                  <div className="flex h-[22px] items-center">
                    <span className="w-[151px] flex-none text-right text-[14px] text-white">进入点：</span>
                    <div className="flex items-center gap-2">
                      <Radio
                        checked={entryMode === '1'}
                        label="镜像默认"
                        disabled={!assistEditing}
                        onClick={() => setEntryMode('1')}
                      />
                      <Radio
                        checked={entryMode === '2'}
                        label="自定义"
                        disabled={!assistEditing}
                        onClick={() => {
                          setEntryMode('2')
                          setCommands((rows) => (rows.length ? rows : ['']))
                        }}
                      />
                    </div>
                  </div>
                  <div className="ml-[151px] mt-3 w-[354px]">
                    {entryMode === '2' ? (
                      <div className="space-y-[10px]">
                        {commands.map((value, index) => (
                          <div key={index} className="flex items-center gap-2">
                            <input
                              className={inputCls}
                              disabled={!assistEditing}
                              value={value}
                              onChange={(event) =>
                                setCommands((rows) =>
                                  rows.map((item, i) => (i === index ? event.target.value : item)),
                                )
                              }
                            />
                            {assistEditing && commands.length > 1 && (
                              <button
                                type="button"
                                className="text-[14px] text-[#ff0000] hover:text-[#ff4d4d]"
                                onClick={() => setCommands((rows) => rows.filter((_, i) => i !== index))}
                              >
                                删除
                              </button>
                            )}
                          </div>
                        ))}
                        {assistEditing && (
                          <button
                            type="button"
                            className={linkCls}
                            onClick={() => setCommands((rows) => [...rows, ''])}
                          >
                            添加一个命令
                          </button>
                        )}
                      </div>
                    ) : (
                      <input className={inputCls} disabled placeholder="镜像默认" value="" readOnly />
                    )}
                  </div>
                </div>
                <div className="mt-3">
                  <div className="flex h-[22px] items-center">
                    <span className="w-[151px] flex-none text-right text-[14px] text-white">启动命令：</span>
                    <div className="flex items-center gap-2">
                      <Radio
                        checked={commandMode === '1'}
                        label="镜像默认"
                        disabled={!assistEditing}
                        onClick={() => setCommandMode('1')}
                      />
                      <Radio
                        checked={commandMode === '2'}
                        label="自定义"
                        disabled={!assistEditing}
                        onClick={() => {
                          setCommandMode('2')
                          setArgs((rows) => (rows.length ? rows : ['']))
                        }}
                      />
                    </div>
                  </div>
                  <div className="ml-[151px] mt-3 w-[354px]">
                    {commandMode === '2' ? (
                      <div className="space-y-[10px]">
                        {args.map((value, index) => (
                          <div key={index} className="flex items-center gap-2">
                            <input
                              className={inputCls}
                              disabled={!assistEditing}
                              value={value}
                              onChange={(event) =>
                                setArgs((rows) =>
                                  rows.map((item, i) => (i === index ? event.target.value : item)),
                                )
                              }
                            />
                            {assistEditing && args.length > 1 && (
                              <button
                                type="button"
                                className="text-[14px] text-[#ff0000] hover:text-[#ff4d4d]"
                                onClick={() => setArgs((rows) => rows.filter((_, i) => i !== index))}
                              >
                                删除
                              </button>
                            )}
                          </div>
                        ))}
                        {assistEditing && (
                          <button type="button" className={linkCls} onClick={() => setArgs((rows) => [...rows, ''])}>
                            添加一个参数
                          </button>
                        )}
                      </div>
                    ) : (
                      <input className={inputCls} disabled placeholder="镜像默认" value="" readOnly />
                    )}
                  </div>
                </div>
              </Section>

              {/* 服务配置 */}
              <Section
                id="SerConfigSetting"
                title="配置管理"
                editing={configEditing}
                onEdit={() => {
                  setConfigErrors({ dir: {}, group: {}, files: {}, host: {}, pod: {} })
                  setConfigEditing(true)
                }}
                onSave={saveVolumes}
                onCancel={() => {
                  setConfigEditing(false)
                  setConfigErrors({ dir: {}, group: {}, files: {}, host: {}, pod: {} })
                  const mounts = container?.volumeMounts ?? []
                  const volumes = podSpec?.volumes ?? []
                  setVolumeRows(
                    volumes
                      .filter((volume) => volume.hostPath?.path)
                      .map((volume) => ({
                        hostPath: volume.hostPath?.path || '',
                        podPath: mounts.find((item) => item.name === volume.name)?.mountPath || '',
                        readOnly: !!mounts.find((item) => item.name === volume.name)?.readOnly,
                      })),
                  )
                }}
              >
                <div className="flex h-8 items-center">
                  <span className="w-[70px] flex-none whitespace-nowrap text-[14px] text-white">文件映射：</span>
                  <div className="-mx-3 grid flex-1 grid-cols-[25%_25%_33.3333%_16.6667%] text-[14px] leading-[32px] text-white/85">
                    <span className="px-3">挂载目录</span>
                    <span className="px-3">配置组</span>
                    <span className="px-3">配置文件</span>
                    <span className="px-3">操作</span>
                  </div>
                </div>
                <div className="space-y-[10px]">
                  {configRows.map((row, index) => {
                    const group = configMaps.find((item) => item.metadata?.name === row.configmap)
                    const shownKeys = row.keys.length > 1 ? row.keys.slice(0, 1) : row.keys
                    const availableKeys = Object.keys(group?.data ?? {})
                      .filter((key) => !row.keys.includes(key))
                      .filter((key) =>
                        fileSearch && fileSearch.row === index
                          ? key.toLowerCase().includes(fileSearch.value.toLowerCase())
                          : true,
                      )
                    return (
                      <div key={index} className="flex items-start">
                        <div className="w-[70px] flex-none" />
                        <div className="-mx-3 grid flex-1 grid-cols-[25%_25%_33.3333%_16.6667%] items-start">
                        <div className="px-3">
                        <input
                          className={cn(inputCls, configErrors.dir[index] && 'field-error')}
                          disabled={!configEditing}
                          placeholder="挂载目录"
                          value={row.dir}
                          onChange={(event) => {
                            setConfigRows((rows) =>
                              rows.map((item, i) => (i === index ? { ...item, dir: event.target.value } : item)),
                            )
                            clearConfigError('dir', index)
                          }}
                        />
                        {configErrors.dir[index] && (
                          <div className="mt-1 text-[12px] leading-4 text-[#ff0000]">{configErrors.dir[index]}</div>
                        )}
                        </div>
                        <div className="px-3">
                        <SelectBox
                          searchable
                          placeholder="请选择配置组"
                          disabled={!configEditing}
                          value={row.configmap}
                          options={configMaps
                            .map((item) => item.metadata?.name || '')
                            .filter(Boolean)
                            .map((name) => ({ value: name, label: name }))}
                          onChange={(value) => {
                            setConfigRows((rows) =>
                              rows.map((item, i) => (i === index ? { ...item, configmap: value, keys: [] } : item)),
                            )
                            clearConfigError('group', index)
                            clearConfigError('files', index)
                          }}
                        />
                        {configErrors.group[index] && (
                          <div className="mt-1 text-[12px] leading-4 text-[#ff0000]">{configErrors.group[index]}</div>
                        )}
                        </div>
                        <div className="px-3">
                        <div className="relative">
                          <div className="field flex min-h-[32px] flex-wrap items-center gap-1 border border-[#3a6288] bg-[#252c44] px-[7px] py-[3px]">
                            {shownKeys.map((key) => (
                              <span
                                key={key}
                                className="flex h-[22px] items-center gap-1 bg-[#2b3752] px-1.5 text-[12px] text-white/85"
                              >
                                {key}
                                {configEditing && (
                                  <button
                                    type="button"
                                    className="text-[#9db4ca] hover:text-white"
                                    onClick={() => {
                                      setConfigRows((rows) =>
                                        rows.map((item, i) =>
                                          i === index
                                            ? { ...item, keys: item.keys.filter((value) => value !== key) }
                                            : item,
                                        ),
                                      )
                                      clearConfigError('files', index)
                                    }}>
                                    ×
                                  </button>
                                )}
                              </span>
                            ))}
                            {row.keys.length > 1 && (
                              <span className="flex h-[22px] items-center bg-[#2b3752] px-1.5 text-[12px] text-white/85">
                                + {row.keys.length - 1} ...
                              </span>
                            )}
                            {configEditing && (
                              <input
                                className="min-w-[60px] flex-1 bg-transparent px-1 text-[14px] text-[#c6dbef] outline-none placeholder:text-[#6f8aa5]"
                                value={fileSearch?.row === index ? fileSearch.value : ''}
                                placeholder={row.keys.length ? '' : '请选择配置文件'}
                                onFocus={() => setFileSearch({ row: index, value: '' })}
                                onChange={(event) => setFileSearch({ row: index, value: event.target.value })}
                                onBlur={() =>
                                  window.setTimeout(
                                    () => setFileSearch((prev) => (prev?.row === index ? null : prev)),
                                    150,
                                  )
                                }
                              />
                            )}
                          </div>
                          {configEditing && fileSearch?.row === index && availableKeys.length > 0 && (
                            <div className="absolute left-0 top-full z-30 mt-0.5 max-h-[180px] w-full overflow-auto border border-[#2f4f6d] bg-[#0e2233]">
                              {availableKeys.map((key) => (
                                <button
                                  key={key}
                                  type="button"
                                  className="block w-full px-2 py-1.5 text-left text-[14px] text-[#c6dbef] hover:bg-[#15395c]"
                                  onMouseDown={(event) => {
                                    event.preventDefault()
                                    setConfigRows((rows) =>
                                      rows.map((item, i) =>
                                        i === index ? { ...item, keys: [...item.keys, key] } : item,
                                      ),
                                    )
                                    setFileSearch({ row: index, value: '' })
                                    clearConfigError('files', index)
                                  }}
                                >
                                  {key}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                        {configErrors.files[index] && (
                          <div className="mt-1 text-[12px] leading-4 text-[#ff0000]">{configErrors.files[index]}</div>
                        )}
                        </div>
                        <div className="px-3">
                          <button
                            type="button"
                            className="text-[14px] text-[#ff0000] hover:text-[#ff4d4d]"
                            onClick={() => {
                              setConfigEditing(true)
                              setConfigRows((rows) => rows.filter((_, i) => i !== index))
                            }}
                          >
                            删除
                          </button>
                        </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
                <div className="mt-2 pl-[70px]">
                  <button
                    type="button"
                    className={linkCls}
                    onClick={() => {
                      setConfigEditing(true)
                      setConfigRows((rows) => [
                        ...rows,
                        {
                          dir: '',
                          configmap: '',
                          keys: [],
                        },
                      ])
                    }}
                  >
                    添加配置目录
                  </button>
                </div>
                <div className="mt-[28px] flex h-8 items-center">
                  <span className="w-[70px] flex-none whitespace-nowrap text-[14px] text-white">主机路径：</span>
                  <div className="-mx-3 grid flex-1 grid-cols-[25%_25%_33.3333%_16.6667%] text-[14px] leading-[32px] text-white/85">
                    <span className="px-3">宿主目录</span>
                    <span className="px-3">容器目录</span>
                    <span className="px-3">读写权限</span>
                    <span className="px-3">操作</span>
                  </div>
                </div>
                <div className="space-y-[10px]">
                  {volumeRows.map((row, index) => (
                    <div key={index} className="flex items-start">
                      <div className="w-[70px] flex-none" />
                      <div className="-mx-3 grid flex-1 grid-cols-[25%_25%_33.3333%_16.6667%] items-start">
                        <div className="px-3">
                          <input
                            className={cn(inputCls, configErrors.host[index] && 'field-error')}
                            disabled={!configEditing}
                            value={row.hostPath}
                            onChange={(event) => {
                              setVolumeRows((rows) =>
                                rows.map((item, i) =>
                                  i === index ? { ...item, hostPath: event.target.value } : item,
                                ),
                              )
                              clearConfigError('host', index)
                            }}
                          />
                          {configErrors.host[index] && (
                            <div className="mt-1 text-[12px] leading-4 text-[#ff0000]">{configErrors.host[index]}</div>
                          )}
                        </div>
                        <div className="px-3">
                          <input
                            className={cn(inputCls, configErrors.pod[index] && 'field-error')}
                            disabled={!configEditing}
                            value={row.podPath}
                            onChange={(event) => {
                              setVolumeRows((rows) =>
                                rows.map((item, i) => (i === index ? { ...item, podPath: event.target.value } : item)),
                              )
                              clearConfigError('pod', index)
                            }}
                          />
                          {configErrors.pod[index] && (
                            <div className="mt-1 text-[12px] leading-4 text-[#ff0000]">{configErrors.pod[index]}</div>
                          )}
                        </div>
                        <div className="px-3">
                          {configEditing ? (
                            <SelectBox
                              disabled={!configEditing}
                              value={row.readOnly ? '2' : '1'}
                              options={[
                                { value: '1', label: '可读可写' },
                                { value: '2', label: '只读' },
                              ]}
                              onChange={(value) =>
                                setVolumeRows((rows) =>
                                  rows.map((item, i) => (i === index ? { ...item, readOnly: value === '2' } : item)),
                                )
                              }
                            />
                          ) : (
                            <span className="flex h-8 items-center text-[14px] text-white/85">
                              {row.readOnly ? '只读' : '可读可写'}
                            </span>
                          )}
                        </div>
                        <div className="px-3">
                          <button
                            type="button"
                            className="text-[14px] text-[#ff0000] hover:text-[#ff4d4d]"
                            onClick={() => {
                              setConfigEditing(true)
                              setVolumeRows((rows) => rows.filter((_, i) => i !== index))
                            }}
                          >
                            删除
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-[18px] pl-[70px]">
                  <button
                    type="button"
                    className={linkCls}
                    onClick={() => {
                      setConfigEditing(true)
                      setVolumeRows((rows) => [...rows, { hostPath: '', podPath: '', readOnly: false }])
                    }}
                  >
                    添加主机路径
                  </button>
                </div>
              </Section>

              {/* 健康检查 */}
              <Section
                id="HealthCheck"
                title="健康检查"
                editing={healthEditing}
                onEdit={() => {
                  setHealthErrors({ readiness: {}, liveness: {} })
                  setHealthEditing(true)
                }}
                onSave={() => {
                  if (validateHealth()) healthMutation.mutate()
                }}
                onCancel={() => {
                  setHealthEditing(false)
                  setHealthErrors({ readiness: {}, liveness: {} })
                  setReadiness(probeToForm(container?.readinessProbe))
                  setLiveness(probeToForm(container?.livenessProbe))
                }}
              >
                <div className="mb-[11px]">
                  {probeEditor(readiness, setReadiness, '就绪状态检测', healthErrors.readiness, (key) =>
                    setHealthErrors((prev) => ({ ...prev, readiness: { ...prev.readiness, [key]: '' } })),
                  )}
                </div>
                {probeEditor(liveness, setLiveness, '存活状态检测', healthErrors.liveness, (key) =>
                  setHealthErrors((prev) => ({ ...prev, liveness: { ...prev.liveness, [key]: '' } })),
                )}
              </Section>

              {/* 节点调度 */}
              <Section
                id="NodeSelectorSetting"
                title="节点调度"
                editing={nodeEditing}
                onEdit={() => setNodeEditing(true)}
                onSave={() => scheduleMutation.mutate()}
                onCancel={() => {
                  setNodeEditing(false)
                  const nodeSelector = podSpec?.nodeSelector ?? {}
                  const affinity = podSpec?.affinity ?? null
                  const selectedNode = nodeSelector['kubernetes.io/hostname']
                  setNodeMode(selectedNode ? '2' : affinity && Object.keys(affinity).length ? '3' : '1')
                  setAdvNode(selectedNode || '')
                  const parsed = affinityRowsFrom(affinity)
                  setNodeAffinityRows(parsed.nodeRows)
                  setServiceAffinityRows(parsed.serviceRows)
                }}
              >
                {!nodeEditing && (
                  <div className="-mx-3 flex">
                    <div className="w-1/2 px-3">
                      <div className="h-[22px] text-[14px] leading-[22px] text-white/85">绑定方式</div>
                      <div className="h-[19px] text-[14px] text-[#999999]">
                        {nodeMode === '1'
                          ? '系统默认调度'
                          : nodeMode === '2'
                            ? '指定主机名及IP上运行'
                            : '定义服务与节点亲和性 & 服务与服务的亲和性'}
                      </div>
                    </div>
                    <div className="w-1/2 px-3">
                      <div className="h-[22px] text-[14px] leading-[22px] text-white/85">绑定对象</div>
                      <div className="h-[19px] truncate text-[14px] text-[#999999]">
                        {nodeMode === '2'
                          ? advNode || '--'
                          : nodeMode === '3'
                            ? [...nodeAffinityRows.map((row) => row.value || row.host), ...serviceAffinityRows.map((row) => row.value || row.service)]
                                .filter(Boolean)
                                .join('、') || '--'
                            : '--'}
                      </div>
                    </div>
                  </div>
                )}
                {nodeEditing && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Radio
                      checked={nodeMode === '1'}
                      label="系统默认调度"
                      onClick={() => setNodeMode('1')}
                    />
                    <Radio
                      checked={nodeMode === '2'}
                      label="指定主机名及IP上运行"
                      onClick={() => setNodeMode('2')}
                    />
                    <Radio
                      checked={nodeMode === '3'}
                      label="定义服务与节点亲和性 & 服务与服务的亲和性"
                      onClick={() => setNodeMode('3')}
                    />
                  </div>
                )}
                {nodeEditing && nodeMode === '2' && (
                  <div className="mt-[18px] w-[455px]">
                    <SelectBox
                      searchable={false}
                      placeholder=""
                      value={advNode}
                      options={nodeOptions}
                      onChange={(value) => setAdvNode(value)}
                    />
                  </div>
                )}
                {nodeEditing && nodeMode === '3' && (
                  <>
                    <div className="mt-[17px] text-[14px] leading-[22px] text-white/85">服务与节点亲和性</div>
                    {nodeAffinityRows.length > 0 && (
                      <>
                    <div className="mb-1 grid grid-cols-[110px_1fr_160px_1fr_80px] gap-3 text-[14px] leading-[32px] text-white/85">
                      <span>方式</span>
                      <span>主机</span>
                      <span>操作符</span>
                      <span>主机标签值</span>
                      <span className="text-right">操作</span>
                    </div>
                    <div className="space-y-2">
                      {nodeAffinityRows.map((row, index) => (
                        <div key={index} className="grid grid-cols-[110px_1fr_160px_1fr_80px] items-center gap-3">
                          <SelectBox
                            searchable={false}
                            disabled={!nodeEditing}
                            value={row.mode}
                            options={[
                              { value: '1', label: '最好' },
                              { value: '0', label: '必须' },
                              { value: '2', label: '最好不' },
                              { value: '3', label: '必须不' },
                            ]}
                            onChange={(value) =>
                              setNodeAffinityRows((rows) =>
                                rows.map((item, i) => (i === index ? { ...item, mode: value } : item)),
                              )
                            }
                          />
                          <SelectBox
                            searchable={false}
                            disabled={!nodeEditing}
                            placeholder="请选择"
                            value={row.host}
                            options={nodeLabelKeys.map((key) => ({ value: key, label: key }))}
                            onChange={(value) =>
                              setNodeAffinityRows((rows) =>
                                rows.map((item, i) => (i === index ? { ...item, host: value, value: '' } : item)),
                              )
                            }
                          />
                          <SelectBox
                            searchable={false}
                            disabled={!nodeEditing}
                            value={row.operator}
                            options={[
                              { value: 'In', label: 'In' },
                              { value: 'NotIn', label: 'NotIn' },
                              { value: '>', label: '>' },
                              { value: '<', label: '<' },
                              { value: 'Exists', label: 'Exists' },
                              { value: 'DoesNotExist', label: 'DoesNotExist' },
                            ]}
                            onChange={(value) =>
                              setNodeAffinityRows((rows) =>
                                rows.map((item, i) => (i === index ? { ...item, operator: value, value: '' } : item)),
                              )
                            }
                          />
                          <SelectBox
                            searchable={false}
                            disabled={!nodeEditing}
                            placeholder=""
                            value={row.value}
                            options={nodeLabelValues(row.host).map((value) => ({ value, label: value }))}
                            onChange={(value) =>
                              setNodeAffinityRows((rows) =>
                                rows.map((item, i) => (i === index ? { ...item, value } : item)),
                              )
                            }
                          />
                          <span className="text-right">
                            <button
                              type="button"
                              className="text-[14px] text-[#ff0000] hover:text-[#ff4d4d]"
                              onClick={() => {
                                setNodeEditing(true)
                                setNodeAffinityRows((rows) => rows.filter((_, i) => i !== index))
                              }}
                            >
                              删除
                            </button>
                          </span>
                        </div>
                      ))}
                    </div>
                      </>
                    )}
                    <button
                      type="button"
                      className="h-8 rounded-[2px] border border-[#177ddc] bg-[#177ddc] px-[15px] text-[14px] text-white transition-colors hover:border-[#1a8ce8] hover:bg-[#1a8ce8]"
                      onClick={() => {
                        setNodeEditing(true)
                        setNodeAffinityRows((rows) => [
                          ...rows,
                          { mode: '1', host: 'kubernetes.io/hostname', operator: 'In', value: '' },
                        ])
                      }}
                    >
                      添 加
                    </button>

                    <div className="mt-[10px] text-[14px] leading-[22px] text-white/85">服务与服务亲和性</div>
                    {serviceAffinityRows.length > 0 && (
                      <>
                    <div className="mb-1 grid grid-cols-[110px_1fr_160px_1fr_80px] gap-3 text-[14px] leading-[32px] text-white/85">
                      <span>方式</span>
                      <span>服务</span>
                      <span>操作符</span>
                      <span>服务标签值</span>
                      <span className="text-right">操作</span>
                    </div>
                    <div className="space-y-2">
                      {serviceAffinityRows.map((row, index) => (
                        <div key={index} className="grid grid-cols-[110px_1fr_160px_1fr_80px] items-center gap-3">
                          <SelectBox
                            searchable={false}
                            disabled={!nodeEditing}
                            value={row.mode}
                            options={[
                              { value: '1', label: '最好' },
                              { value: '0', label: '必须' },
                              { value: '2', label: '最好不' },
                              { value: '3', label: '必须不' },
                            ]}
                            onChange={(value) =>
                              setServiceAffinityRows((rows) =>
                                rows.map((item, i) => (i === index ? { ...item, mode: value } : item)),
                              )
                            }
                          />
                          <input
                            className={inputCls}
                            disabled={!nodeEditing}
                            placeholder="服务名称"
                            value={row.service}
                            onChange={(event) =>
                              setServiceAffinityRows((rows) =>
                                rows.map((item, i) => (i === index ? { ...item, service: event.target.value } : item)),
                              )
                            }
                          />
                          <SelectBox
                            searchable={false}
                            disabled={!nodeEditing}
                            value={row.operator}
                            options={[
                              { value: 'In', label: 'In' },
                              { value: 'NotIn', label: 'NotIn' },
                              { value: 'Exists', label: 'Exists' },
                              { value: 'DoesNotExist', label: 'DoesNotExist' },
                            ]}
                            onChange={(value) =>
                              setServiceAffinityRows((rows) =>
                                rows.map((item, i) => (i === index ? { ...item, operator: value, value: '' } : item)),
                              )
                            }
                          />
                          <input
                            className={inputCls}
                            disabled={!nodeEditing}
                            placeholder="服务标签值"
                            value={row.value}
                            onChange={(event) =>
                              setServiceAffinityRows((rows) =>
                                rows.map((item, i) => (i === index ? { ...item, value: event.target.value } : item)),
                              )
                            }
                          />
                          <span className="text-right">
                            <button
                              type="button"
                              className="text-[14px] text-[#ff0000] hover:text-[#ff4d4d]"
                              onClick={() => {
                                setNodeEditing(true)
                                setServiceAffinityRows((rows) => rows.filter((_, i) => i !== index))
                              }}
                            >
                              删除
                            </button>
                          </span>
                        </div>
                      ))}
                    </div>
                      </>
                    )}
                    <button
                      type="button"
                      className="h-8 rounded-[2px] border border-[#177ddc] bg-[#177ddc] px-[15px] text-[14px] text-white transition-colors hover:border-[#1a8ce8] hover:bg-[#1a8ce8]"
                      onClick={() => {
                        setNodeEditing(true)
                        setServiceAffinityRows((rows) => [
                          ...rows,
                          { mode: '1', service: '', operator: 'In', value: '' },
                        ])
                      }}
                    >
                      添 加
                    </button>
                  </>
                )}
              </Section>
            </>
          )}
        </div>
      </div>
      </div>
    </div>
  )
}
