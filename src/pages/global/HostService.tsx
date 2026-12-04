import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, RefreshCw, Settings } from 'lucide-react'
import { lazy, Suspense, useEffect, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { api, errorMessage } from '@/lib/api'
import { parseCpu, parseMemoryMiB, nodeAddress } from '@/lib/format'
import type { NodesResponse, ServiceItem, ServiceList } from '@/types'
import { toast } from '@/stores/toast'
import {
  ActionMenu,
  Button,
  Modal,
  PageToolbar,
  Select,
  useConfirm,
} from '@/components/ui'
import type { Column } from '@/components/DataTable'
import { AreaTrend } from '@/components/charts'
import { NodeMonitorDrawer } from '@/pages/global/NodeMonitorDrawer'
import { AddNodeDrawer } from '@/components/node/AddNodeDrawer'
import { ResourceAlertSettingModal } from '@/components/node/ResourceAlertSettingModal'
import { cn } from '@/lib/utils'
import { HistoryLogModal } from '@/components/console/HistoryLogModal'

const NodeTerminalModal = lazy(() =>
  import('@/components/console/NodeTerminalModal').then((module) => ({ default: module.NodeTerminalModal })),
)
const ServiceConsole = lazy(() =>
  import('@/components/console/ServiceConsole').then((module) => ({ default: module.ServiceConsole })),
)
const ServiceConfigPanel = lazy(() => import('@/pages/software/ServiceConfigPage'))

interface MonitorPoint {
  timestamp?: string
  floatValue?: string | null
}

function pickName(value: string[] | string | null | undefined) {
  if (Array.isArray(value)) return value[0] || ''
  return value || ''
}

interface ServiceMonitorSeries {
  podName?: string
  metrics?: MonitorPoint[]
}

interface ServiceMonitorData {
  cpu?: ServiceMonitorSeries[]
  memory?: ServiceMonitorSeries[]
  inboundNetwork?: ServiceMonitorSeries[]
  outboundNetwork?: ServiceMonitorSeries[]
  diskReadIo?: ServiceMonitorSeries[]
  diskWriteIo?: ServiceMonitorSeries[]
}

/** 聚合该服务所有 Pod 的采样点，计算观测区间。 */
function metricRange(list: ServiceMonitorSeries[] | undefined, factor = 1) {
  let min = Infinity
  let max = -Infinity
  ;(list ?? []).forEach((series) => {
    ;(series.metrics ?? []).forEach((point) => {
      if (point.floatValue === null || point.floatValue === undefined) return
      const value = Number(point.floatValue)
      if (!Number.isFinite(value)) return
      const scaled = value * factor
      if (scaled < min) min = scaled
      if (scaled > max) max = scaled
    })
  })
  return Number.isFinite(min) && Number.isFinite(max) ? { min, max } : null
}

/** 按时间戳合并各 Pod 采样点，用于监控趋势图。 */
function serviceTrend(list: ServiceMonitorSeries[] | undefined, factor = 1) {
  const values = new Map<string, number>()
  ;(list ?? []).forEach((series) => {
    ;(series.metrics ?? []).forEach((point) => {
      if (point.floatValue === null || point.floatValue === undefined) return
      const value = Number(point.floatValue)
      if (!Number.isFinite(value)) return
      const key = point.timestamp || ''
      values.set(key, (values.get(key) ?? 0) + value * factor)
    })
  })
  return Array.from(values.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([timestamp, value]) => {
      const date = timestamp ? new Date(timestamp) : null
      const label =
        date && !Number.isNaN(date.getTime())
          ? `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
          : ''
      return { label, value }
    })
}

function repoPath(image: string) {
  const slash = image.indexOf('/')
  if (slash < 0) return image
  const first = image.slice(0, slash)
  return first.includes('.') || first.includes(':') ? image.slice(slash + 1) : image
}

function serviceTitle(service: ServiceItem) {
  return service.nameFr || service.nameUs || '—'
}

function serviceKey(service: ServiceItem) {
  return (
    pickName(service.relationServiceKey) ||
    service.deployment?.metadata?.name ||
    service.service?.metadata?.name ||
    service.nameUs
  )
}

function imageOf(service: ServiceItem) {
  return service.deployment?.spec?.template?.spec?.containers?.[0]?.image || '—'
}

function resourcesOf(service: ServiceItem) {
  return service.deployment?.spec?.template?.spec?.containers?.[0]?.resources
}

function memShort(value?: string) {
  if (!value) return '—'
  const mib = parseMemoryMiB(value)
  if (!mib) return '—'
  return mib >= 1024 ? `${(mib / 1024).toFixed(1)}G` : `${Math.round(mib)}M`
}

function cpuShort(value?: string) {
  if (!value) return '—'
  const cores = parseCpu(value)
  return Number.isFinite(cores) ? String(Number(cores.toFixed(3))) : '—'
}

function fullDateTime(value?: string | null) {
  if (!value) return '--'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '--'
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(
    date.getMinutes(),
  )}:${pad(date.getSeconds())}`
}

function statusText(service: ServiceItem) {
  const ready = service.deployment?.status?.readyReplicas ?? 0
  const desired = service.deployment?.spec?.replicas ?? 0
  if (service.terminated) return { label: '已停止', tone: 'text-mute', ready, desired, running: false }
  if (ready > 0) return { label: '运行中', tone: 'text-ok', ready, desired, running: true }
  if (desired > 0) return { label: '启动中', tone: 'text-warn', ready, desired, running: false }
  return { label: '已停止', tone: 'text-mute', ready, desired, running: false }
}

export default function HostServicePage() {
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const params = useParams()
  const [searchParams] = useSearchParams()
  const [keyword, setKeyword] = useState('')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState('')
  const [sshOpen, setSshOpen] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const [alertOpen, setAlertOpen] = useState(false)
  const [monitorOpen, setMonitorOpen] = useState(false)
  const [nodeAction, setNodeAction] = useState<'restart-worker' | 'restart-master' | 'uninstall' | null>(null)
  const [configTarget, setConfigTarget] = useState<ServiceItem | null>(null)
  const [monitorTarget, setMonitorTarget] = useState<ServiceItem | null>(null)
  const [versionTarget, setVersionTarget] = useState<ServiceItem | null>(null)
  const [versionImage, setVersionImage] = useState('')
  const [versionCurrentTag, setVersionCurrentTag] = useState('')
  const [versionTag, setVersionTag] = useState('')
  const [versionStrategy, setVersionStrategy] = useState<'1' | '2'>('2')
  const [consoleState, setConsoleState] = useState<{
    service: string
    mode: 'history' | 'logs' | 'terminal'
  } | null>(null)
  const [historyTarget, setHistoryTarget] = useState<string | null>(null)

  const servicesQuery = useQuery({
    queryKey: ['services-by-node'],
    queryFn: () => api.get<ServiceList>('/v1/service/serviceInfoByNode'),
  })
  const nodesQuery = useQuery({
    queryKey: ['nodes'],
    queryFn: () => api.get<NodesResponse>('/cloud/nodes'),
    refetchInterval: 30_000,
  })
  const nodes = nodesQuery.data?.nodes?.nodes ?? []
  const node = nodes.find((item) => item.objectMeta.name === selected)
  const services = servicesQuery.data?.services ?? []
  const filtered = keyword.trim()
    ? services.filter((service) => {
        const term = keyword.trim().toLowerCase()
        return (
          serviceTitle(service).toLowerCase().includes(term) ||
          serviceKey(service).toLowerCase().includes(term)
        )
      })
    : services

  useEffect(() => {
    if (selected) return
    const fromRoute = params.node && nodes.some((item) => item.objectMeta.name === params.node)
    if (fromRoute) setSelected(params.node as string)
    else if (nodes[0]) setSelected(nodes[0].objectMeta.name)
  }, [nodes, selected, params.node])

  useEffect(() => {
    const action = searchParams.get('action')
    const nodeParam = searchParams.get('node')
    if (nodeParam) setSelected(nodeParam)
    if (action === 'add') setAddOpen(true)
    else if (action === 'ssh') setSshOpen(true)
    else if (action === 'monitor') setMonitorOpen(true)
    else if (action === 'restart') setNodeAction('restart-worker')
    else if (action === 'alert') setAlertOpen(true)
  }, [searchParams])

  const restartNodeMutation = useMutation({
    mutationFn: (action: 'restart-worker' | 'restart-master') =>
      api.post('/v1/pub/restartServer', undefined, {
        worker: action === 'restart-worker',
        master: action === 'restart-master',
      }),
    onSuccess: () => {
      toast.success('节点组件重启指令已下发', '操作由平台在节点侧异步执行，请关注节点状态变化')
      setNodeAction(null)
      queryClient.invalidateQueries({ queryKey: ['nodes'] })
    },
    onError: (error) => toast.error('操作失败', errorMessage(error)),
  })

  const uninstallNodeMutation = useMutation({
    mutationFn: () =>
      api.post('/v1/pub/uninstallNode', undefined, {
        nodeName: node?.objectMeta.name || selected,
        ip: node ? nodeAddress(node) : '',
      }),
    onSuccess: () => {
      toast.success('节点卸载指令已下发', '平台将从集群中移除该节点，请关注节点列表变化')
      setNodeAction(null)
      queryClient.invalidateQueries({ queryKey: ['nodes'] })
    },
    onError: (error) => toast.error('卸载失败', errorMessage(error)),
  })

  const serviceActionMutation = useMutation({
    mutationFn: ({ path, key }: { path: string; key: string }) => api.put(path, [key]),
    onSuccess: (_data, variables) => {
      toast.success(variables.path.endsWith('/stop') ? '服务已停止' : variables.path.endsWith('/start') ? '服务已启动' : '服务重启指令已下发')
      servicesQuery.refetch()
    },
    onError: (error) => toast.error('操作失败', errorMessage(error)),
  })

  async function toggleService(service: ServiceItem) {
    const { running } = statusText(service)
    const key = serviceKey(service)
    const ok = await confirm({
      title: `${running ? '停止' : '启动'}服务 ${serviceTitle(service)}？`,
      description: '操作将立即下发至 Kubernetes 集群，请确认当前业务可接受短暂波动。',
      danger: running,
      confirmText: running ? '停止' : '启动',
    })
    if (ok) serviceActionMutation.mutate({ path: running ? '/v1/service/stop' : '/v1/service/start', key })
  }

  async function restartService(service: ServiceItem) {
    const ok = await confirm({
      title: `重启服务 ${serviceTitle(service)}？`,
      description: '将对服务发起滚动重启，期间副本会短暂不可用。',
      confirmText: '重启',
    })
    if (ok) serviceActionMutation.mutate({ path: '/v1/service/reStart', key: serviceKey(service) })
  }

  const versionTagsQuery = useQuery({
    queryKey: ['host-service-version-tags', versionImage],
    queryFn: () =>
      api.get<{ list: Array<{ name: string }> }>('/v1/image/tagInfo', {
        imageName: repoPath(versionImage),
        page: 1,
        size: 100,
      }),
    enabled: !!versionTarget && !!versionImage,
  })

  const versionMutation = useMutation({
    mutationFn: async () => {
      if (!versionTarget) throw new Error('未选择服务')
      if (!versionTag) throw new Error('请选择目标版本')
      if (versionTag === versionCurrentTag) throw new Error('目标版本不能与当前版本相同')
      return api.put('/v1/service/rollingUpdate', {
        name: serviceKey(versionTarget),
        version: `${versionImage}:${versionTag}`,
        type: Number(versionStrategy),
      })
    },
    onSuccess: () => {
      toast.success('镜像版本已切换', 'Deployment 将触发滚动更新')
      setVersionTarget(null)
      servicesQuery.refetch()
    },
    onError: (error) => toast.error('版本切换失败', errorMessage(error)),
  })

  function openVersion(service: ServiceItem) {
    const image = service.deployment?.spec?.template?.spec?.containers?.[0]?.image || ''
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
    setVersionStrategy('2')
    setVersionTarget(service)
  }

  const serviceMonitorQuery = useQuery({
    queryKey: ['host-service-monitor', monitorTarget ? serviceKey(monitorTarget) : ''],
    queryFn: () =>
      api.get<ServiceMonitorData>('/v1/pub/serviceMonitor', {
        namespace: monitorTarget?.service?.metadata?.namespace || 'gaop-namespace',
        name: monitorTarget ? serviceKey(monitorTarget) : '',
        queryTimeType: true,
        timeType: 'ONE_HOURS',
      }),
    enabled: !!monitorTarget,
  })

  const pageSize = 10
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const pageRows = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  // 仅查询当前页可见服务最近 1 小时的观测区间，避免为全量服务发请求。
  const rangeQueries = useQueries({
    queries: pageRows.map((row) => ({
      queryKey: ['host-service-monitor-range', serviceKey(row)],
      queryFn: () =>
        api.get<ServiceMonitorData>('/v1/pub/serviceMonitor', {
          namespace: row.service?.metadata?.namespace || 'gaop-namespace',
          name: serviceKey(row),
          queryTimeType: true,
          timeType: 'ONE_HOURS',
        }),
      enabled: !!serviceKey(row),
      staleTime: 60_000,
    })),
  })

  const observationByKey = new Map<string, { memory?: string; cpu?: string }>()
  pageRows.forEach((row, index) => {
    const data = rangeQueries[index]?.data
    if (!data) return
    const memory = metricRange(data.memory, 1 / 1024 / 1024)
    const cpu = metricRange(data.cpu)
    if (!memory && !cpu) return
    observationByKey.set(serviceKey(row), {
      memory: memory ? `最低${memory.min.toFixed(1)}M~最高${memory.max.toFixed(1)}M` : undefined,
      cpu: cpu ? `最低${cpu.min.toFixed(3)}~最高${cpu.max.toFixed(3)}` : undefined,
    })
  })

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
      cell: (row) => (
        <span className="mx-auto block max-w-[180px] truncate text-[14px] text-ink">{serviceTitle(row)}</span>
      ),
    },
    {
      key: 'node',
      header: '节点',
      width: 200,
      align: 'center',
      cell: (row) => (
        <span className="mx-auto block max-w-[180px] truncate text-[14px] text-ink">
          {(row.belongNodeList ?? []).join(', ') || row.hostIP || '—'}
        </span>
      ),
    },
    {
      key: 'serviceKey',
      header: '服务标识',
      width: 200,
      align: 'center',
      cell: (row) => <span className="font-mono text-[14px] text-ink">{serviceKey(row) || '—'}</span>,
    },
    {
      key: 'status',
      header: '状态',
      width: 140,
      align: 'center',
      cell: (row) => {
        const state = statusText(row)
        const runLabel = state.desired === 0 ? '全部停止' : state.ready === state.desired ? '全部运行' : '部分运行'
        return (
          <div className="leading-[1.5715]">
            <div className={cn('text-[14px]', state.tone)}>{state.label}</div>
            <div className="text-[14px] text-ink">
              {state.ready}/{state.desired}
              {runLabel}
            </div>
            <div className="text-[14px] text-ink">已重启 {row.restartCount ?? 0} 次</div>
          </div>
        )
      },
    },
    {
      key: 'image',
      header: '镜像',
      width: 300,
      align: 'center',
      cell: (row) => {
        const image = imageOf(row)
        return (
          <span className="mx-auto block max-w-[340px] truncate text-[14px] text-ink" title={image}>
            {image.replace(/^[^/]+:\d+\//, '')}
          </span>
        )
      },
    },
    {
      key: 'memoryLimit',
      header: '内存限制',
      width: 260,
      align: 'center',
      cell: (row) => {
        const resources = resourcesOf(row)
        const request = resources?.requests?.memory
        const limit = resources?.limits?.memory
        return (
          <div className="text-[12px] leading-[1.6] text-ink-3">
            <div>{request || limit ? `${memShort(request)}~${memShort(limit)}` : '—'}</div>
            <div className="text-mute">
              {observationByKey.get(serviceKey(row))?.memory || '最低—~最高—'}
            </div>
          </div>
        )
      },
    },
    {
      key: 'cpuConfig',
      header: 'CPU配置',
      width: 200,
      align: 'center',
      cell: (row) => {
        const resources = resourcesOf(row)
        const request = resources?.requests?.cpu
        const limit = resources?.limits?.cpu
        return (
          <div className="text-[12px] leading-[1.6] text-ink-3">
            <div>{request || limit ? `${cpuShort(request)}~${cpuShort(limit)}` : '—'}</div>
            <div className="text-mute">
              {observationByKey.get(serviceKey(row))?.cpu || '最低—~最高—'}
            </div>
          </div>
        )
      },
    },
    {
      key: 'gpuConfig',
      header: 'GPU配置',
      width: 200,
      align: 'center',
      cell: (row) => (
        <span className="text-[14px] text-ink-3">{resourcesOf(row)?.limits?.gpu || '未使用GPU'}</span>
      ),
    },
    {
      key: 'updated',
      header: '版本更新时间',
      width: 200,
      align: 'center',
      cell: (row) => (
        <span className="whitespace-nowrap text-[14px] text-ink">
          {fullDateTime(row.deployment?.metadata?.creationTimestamp)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '操作',
      width: 180,
      align: 'center',
      fixed: 'right',
      cell: (row) => {
        const { running } = statusText(row)
        return (
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              className="inline-flex h-8 min-w-[35px] items-center justify-center text-[14px] text-[#177ddc] transition-colors hover:text-[#7cc4ff]"
              onClick={() => setConfigTarget(row)}
            >
              配置
            </button>
            <button
              type="button"
              className={cn(
                'inline-flex h-8 min-w-[35px] items-center justify-center text-[14px] transition-colors',
                running ? 'text-[#a61d24] hover:text-[#d4383f]' : 'text-[#177ddc] hover:text-[#7cc4ff]',
              )}
              onClick={() => toggleService(row)}
            >
              {running ? '停止' : '启动'}
            </button>
            <div className="inline-flex [&>button]:inline-flex [&>button]:h-8 [&>button]:min-w-[35px] [&>button]:items-center [&>button]:justify-center [&>button]:text-[#177ddc] [&>button]:hover:text-[#7cc4ff]">
              <ActionMenu
                triggerText="更多"
                items={[
                  { label: '版本切换', onSelect: () => openVersion(row) },
                  { label: '历史日志', onSelect: () => setHistoryTarget(serviceKey(row)) },
                  { label: '实时日志', onSelect: () => setConsoleState({ service: serviceKey(row), mode: 'logs' }) },
                  { label: '终端登录', onSelect: () => setConsoleState({ service: serviceKey(row), mode: 'terminal' }) },
                  { label: '监控', onSelect: () => setMonitorTarget(row) },
                  { label: '重启', danger: true, onSelect: () => restartService(row) },
                ]}
              />
            </div>
          </div>
        )
      },
    },
  ]

  const monitorCpu = serviceTrend(serviceMonitorQuery.data?.cpu, 1000)
  const monitorMemory = serviceTrend(serviceMonitorQuery.data?.memory, 1 / 1024 / 1024)
  const monitorNetworkIn = serviceTrend(serviceMonitorQuery.data?.inboundNetwork, 1 / 1024)
  const monitorNetworkOut = serviceTrend(serviceMonitorQuery.data?.outboundNetwork, 1 / 1024)
  const monitorDiskRead = serviceTrend(serviceMonitorQuery.data?.diskReadIo, 1 / 1024)
  const monitorDiskWrite = serviceTrend(serviceMonitorQuery.data?.diskWriteIo, 1 / 1024)
  const monitorHasNetwork = monitorNetworkIn.length > 0 || monitorNetworkOut.length > 0
  const monitorHasDisk = monitorDiskRead.length > 0 || monitorDiskWrite.length > 0

  return (
    <div className="global-page">
      <PageToolbar
        className="global-toolbar"
        search={{
          value: keyword,
          onChange: setKeyword,
          placeholder: '请输入服务名/服务标识搜索',
          width: 349,
        }}
      >
        <Button size="sm" variant="primary" onClick={() => setAlertOpen(true)}>
          <Settings size={11} /> 告警设置
        </Button>
        <Button
          size="sm"
          variant="primary"
          loading={servicesQuery.isFetching}
          onClick={() => {
            servicesQuery.refetch()
            nodesQuery.refetch()
          }}
        >
          <RefreshCw size={11} /> 刷新
        </Button>
      </PageToolbar>

      <section className="panel">
        <div className="table-scroll">
          <table className="data-table is-fixed-layout" style={{ width: '100%', minWidth: 2168 }}>
            <thead>
              <tr>
                {columns.map((column) => (
                  <th
                    key={column.key}
                    style={{ width: column.width }}
                    className={cn(
                      column.align === 'center' && 'text-center',
                      column.fixed === 'right' && 'is-sticky-right',
                    )}
                  >
                    {column.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {servicesQuery.isLoading &&
                Array.from({ length: 4 }).map((_, rowIndex) => (
                  <tr key={rowIndex} className="[&>td]:py-[14.4px]" style={{ height: 95.8 }}>
                    {columns.map((column) => (
                      <td key={column.key}>
                        <div className="mx-auto h-3 animate-pulse bg-[#1c3a55]" style={{ width: '50%' }} />
                      </td>
                    ))}
                  </tr>
                ))}
              {!servicesQuery.isLoading &&
                pageRows.map((row, index) => (
                  <tr key={serviceKey(row)} className="[&>td]:py-[14.4px]" style={{ height: 95.8 }}>
                    {columns.map((column) => (
                      <td
                        key={column.key}
                        className={cn(
                          column.align === 'center' && 'text-center',
                          column.fixed === 'right' && 'is-sticky-right',
                        )}
                      >
                        {column.cell(row, (currentPage - 1) * pageSize + index)}
                      </td>
                    ))}
                  </tr>
                ))}
              {!servicesQuery.isLoading && filtered.length === 0 && (
                <tr className="[&>td]:py-[14.4px]" style={{ height: 95.8 }}>
                  <td colSpan={columns.length} className="text-[14px] text-mute">
                    暂无数据
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-end gap-3 border-t border-line px-4 py-2.5 text-[14px] text-ink-3">
          <button
            type="button"
            className="inline-flex h-6 w-6 items-center justify-center text-[#8fb4d4] transition-colors hover:text-white disabled:opacity-30"
            disabled={currentPage <= 1}
            onClick={() => setPage(currentPage - 1)}
            aria-label="上一页"
          >
            <ChevronLeft size={14} />
          </button>
          <span>
            当前第 {currentPage} / {totalPages} 页
          </span>
          <button
            type="button"
            className="inline-flex h-6 w-6 items-center justify-center text-[#8fb4d4] transition-colors hover:text-white disabled:opacity-30"
            disabled={currentPage >= totalPages}
            onClick={() => setPage(currentPage + 1)}
            aria-label="下一页"
          >
            <ChevronRight size={14} />
          </button>
        </div>
      </section>

      <ResourceAlertSettingModal open={alertOpen} onClose={() => setAlertOpen(false)} />

      <Modal
        open={!!nodeAction}
        onOpenChange={(open) => !open && setNodeAction(null)}
        kicker="NODE / OPERATION"
        title="重启节点组件 / 卸载节点"
        description="重启节点上的 Kubernetes 组件或卸载节点，用于恢复异常状态。操作期间节点可能短暂不可用。"
        width={480}
        footer={
          <>
            <Button size="sm" className="!h-8" onClick={() => setNodeAction(null)}>
              取消
            </Button>
            <Button
              size="sm"
              variant="signal"
              className="!h-8 !bg-[#177ddc] !border-[#177ddc] disabled:!bg-white/[0.08] disabled:!text-white/30"
              loading={restartNodeMutation.isPending || uninstallNodeMutation.isPending}
              onClick={async () => {
                if (!nodeAction) return
                if (nodeAction === 'uninstall') {
                  const ok = await confirm({
                    title: `卸载节点 ${node?.objectMeta.name ?? ''}？`,
                    description: '卸载会移除该节点上的平台组件并从集群中删除节点，操作不可撤销。',
                    danger: true,
                    confirmText: '卸载',
                  })
                  if (ok) uninstallNodeMutation.mutate()
                  return
                }
                restartNodeMutation.mutate(nodeAction)
              }}
            >
              {nodeAction === 'uninstall' ? '执行卸载' : '执行重启'}
            </Button>
          </>
        }
      >
        {node && (
          <div className="space-y-3">
            <div className="border border-line px-3 py-2.5">
              <div className="label">目标节点</div>
              <div className="mt-1 font-mono text-[14px] text-ink">{node.objectMeta.name}</div>
              <div className="mono mt-0.5 text-[12px] tracking-wider text-mute">{nodeAddress(node)}</div>
            </div>
            <div className="label-ink mb-1.5">操作类型</div>
            <div className="space-y-1.5">
              {[
                { value: 'restart-worker' as const, label: 'Worker 组件', desc: '重启 kubelet / kube-proxy 等节点组件' },
                { value: 'restart-master' as const, label: 'Master 组件', desc: '重启控制面组件，影响集群 API 可用性' },
                { value: 'uninstall' as const, label: '卸载节点', desc: '卸载平台组件并从集群中移除该节点' },
              ].map((item) => (
                <label
                  key={item.value}
                  className={
                    nodeAction === item.value
                      ? 'flex cursor-pointer items-start gap-3 border border-signal bg-signal/[0.04] px-3 py-2.5'
                      : 'flex cursor-pointer items-start gap-3 border border-line px-3 py-2.5 hover:border-line-strong'
                  }
                >
                  <input
                    type="radio"
                    className="mt-0.5 accent-[var(--color-signal)]"
                    checked={nodeAction === item.value}
                    onChange={() => setNodeAction(item.value)}
                  />
                  <div>
                    <div className="text-[14px] font-medium text-ink">{item.label}</div>
                    <div className="mono mt-0.5 text-[12px] leading-relaxed tracking-wider text-mute">{item.desc}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>
        )}
      </Modal>

      <NodeMonitorDrawer open={monitorOpen} onOpenChange={setMonitorOpen} nodeName={selected} />

      <AddNodeDrawer open={addOpen} onOpenChange={setAddOpen} />

      {configTarget && (
        <Suspense fallback={null}>
          <ServiceConfigPanel service={serviceKey(configTarget)} onClose={() => setConfigTarget(null)} />
        </Suspense>
      )}

      <Modal
        open={!!versionTarget}
        onOpenChange={(open) => !open && setVersionTarget(null)}
        kicker="SERVICE / VERSION"
        title="版本切换"
        titleAlign="center"
        width={620}
        footer={
          <div className="flex w-full items-center justify-center gap-3">
            <Button size="sm" className="!h-8" onClick={() => setVersionTarget(null)}>
              取消
            </Button>
            <Button
              size="sm"
              variant="signal"
              className="!h-8 disabled:!bg-white/[0.08] disabled:!text-white/30"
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
        open={!!monitorTarget}
        onOpenChange={(open) => !open && setMonitorTarget(null)}
        kicker="SERVICE / MONITORING"
        title={monitorTarget ? `${serviceTitle(monitorTarget)} · 服务监控` : '服务监控'}
        description="按服务聚合 CPU、内存、网络与磁盘趋势，数据来自 /v1/pub/serviceMonitor 最近 1 小时。"
        width={980}
        footer={
          <Button size="sm" className="!h-8" onClick={() => setMonitorTarget(null)}>
            关闭
          </Button>
        }
      >
        {serviceMonitorQuery.isLoading ? (
          <div className="py-10 text-center text-[12px] text-mute">正在采集服务指标…</div>
        ) : !monitorCpu.length && !monitorMemory.length && !monitorHasNetwork && !monitorHasDisk ? (
          <div className="py-10 text-center text-[12px] text-mute">该时间范围内暂无监控数据</div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="border border-line p-3">
              <div className="label mb-2">CPU 使用量（m）</div>
              <AreaTrend
                series={[{ name: 'CPU', points: monitorCpu, color: 'var(--color-signal)' }]}
                unit=" m"
                height={170}
              />
            </div>
            <div className="border border-line p-3">
              <div className="label mb-2">内存使用量（MB）</div>
              <AreaTrend series={[{ name: 'MEMORY', points: monitorMemory, color: 'var(--color-ink)' }]} unit=" MB" height={170} />
            </div>
            {monitorHasNetwork && (
              <div className="border border-line p-3">
                <div className="label mb-2">网络吞吐（KB/s）</div>
                <AreaTrend
                  series={[
                    { name: 'IN', points: monitorNetworkIn, color: 'var(--color-ok)' },
                    { name: 'OUT', points: monitorNetworkOut, color: 'var(--color-signal)' },
                  ]}
                  unit=" KB/s"
                  height={170}
                />
              </div>
            )}
            {monitorHasDisk && (
              <div className="border border-line p-3">
                <div className="label mb-2">磁盘 IO（KB/s）</div>
                <AreaTrend
                  series={[
                    { name: 'READ', points: monitorDiskRead, color: 'var(--color-ok)' },
                    { name: 'WRITE', points: monitorDiskWrite, color: 'var(--color-warn)' },
                  ]}
                  unit=" KB/s"
                  height={170}
                />
              </div>
            )}
          </div>
        )}
      </Modal>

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

      <Suspense fallback={null}>
        <NodeTerminalModal
          open={sshOpen}
          host={nodeAddress(node)}
          nodeName={node?.objectMeta.name || ''}
          onClose={() => setSshOpen(false)}
        />
      </Suspense>
    </div>
  )
}
