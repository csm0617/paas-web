import { useQuery } from '@tanstack/react-query'
import { Activity, ChevronLeft, History, Layers, RefreshCw, ScrollText, SquareTerminal } from 'lucide-react'
import { lazy, Suspense, useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { api } from '@/lib/api'
import { formatDate, formatNumber } from '@/lib/format'
import { Badge, Button, Drawer, EmptyState, PageHeader, Panel, StatusDot } from '@/components/ui'
import { AreaTrend } from '@/components/charts'
import { HistoryLogModal } from '@/components/console/HistoryLogModal'
import { DateTimeRangePicker } from '@/components/DateTimeRangePicker'
import { DataTable, type Column } from '@/components/DataTable'
import { cn } from '@/lib/utils'

const ServiceConsole = lazy(() =>
  import('@/components/console/ServiceConsole').then((module) => ({ default: module.ServiceConsole })),
)

interface K8sWorkload {
  kind?: string
  metadata?: {
    name?: string
    namespace?: string
    creationTimestamp?: string
    labels?: Record<string, string> | null
  }
  spec?: {
    replicas?: number
    template?: { spec?: { containers?: Array<{ name?: string; image?: string }> } }
    selector?: { matchLabels?: Record<string, string> } | null
  }
  status?: {
    readyReplicas?: number
    availableReplicas?: number
    numberReady?: number
    desiredNumberScheduled?: number
    currentNumberScheduled?: number
    replicas?: number
    readyScheduled?: number
  }
}

interface PluginResponse {
  daemonSetList?: K8sWorkload[]
  deploymentList?: K8sWorkload[]
  statefulSetList?: K8sWorkload[]
}

interface WorkloadRow {
  key: string
  kind: 'Deployment' | 'DaemonSet' | 'StatefulSet'
  name: string
  namespace: string
  image: string
  ready: number
  desired: number
  createdAt?: string
  labels?: Record<string, string> | null
  selector?: Record<string, string> | null
}

interface K8sPod {
  metadata?: { name?: string; namespace?: string; labels?: Record<string, string> | null }
  spec?: { nodeName?: string; containers?: Array<{ name?: string }> }
  status?: {
    phase?: string
    containerStatuses?: Array<{ restartCount?: number; ready?: boolean }>
  }
}

interface EventItem {
  type?: string
  reason?: string
  message?: string
  count?: number
  lastTimestamp?: string
  firstTimestamp?: string
  involvedObject?: { name?: string; kind?: string }
}

interface CorePod {
  metadata?: { name?: string; namespace?: string }
  status?: {
    phase?: string
    containerStatuses?: Array<{ ready?: boolean }>
  }
}

type KindFilter = 'ALL' | WorkloadRow['kind']

const COMPONENT_GROUPS: Array<{ label: string; keywords: string[] }> = [
  { label: 'Kubernetes基础组件', keywords: ['kube-apiserver', 'kube-controller-manager', 'kube-scheduler'] },
  { label: '网络组件', keywords: ['coredns', 'kube-proxy'] },
  { label: '监控组件', keywords: ['prometheus', 'cadvisor'] },
  { label: '日志组件', keywords: ['loki'] },
]
const OTHER_GROUP = '其他组件'

function classifyWorkload(row: WorkloadRow) {
  const haystack = `${row.name} ${row.namespace}`.toLowerCase()
  const group = COMPONENT_GROUPS.find((item) => item.keywords.some((keyword) => haystack.includes(keyword)))
  return group?.label ?? OTHER_GROUP
}

function workloadStatus(row: WorkloadRow): { label: string; tone: 'ok' | 'warn' | 'bad' } {
  if (row.desired > 0 && row.ready >= row.desired) return { label: '全部运行', tone: 'ok' }
  if (row.ready > 0) return { label: '部分运行', tone: 'warn' }
  return { label: '未运行', tone: 'bad' }
}

const SYS_SERVICE_MANAGE_PATH = '/ops/status-monitor/sys-service-manage'

export default function SystemServicesPage() {
  const params = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const isVendorGroupLayout = location.pathname.replace(/\/+$/, '') === SYS_SERVICE_MANAGE_PATH
  const isDetailLayout = location.pathname.includes('/sys-service-detail/')
  const [filter, setFilter] = useState<KindFilter>('ALL')
  const [detail, setDetail] = useState<WorkloadRow | null>(null)
  const [monitorTarget, setMonitorTarget] = useState<{ pod: string; namespace: string } | null>(null)
  const [historyTarget, setHistoryTarget] = useState<{ service: string; pod?: string } | null>(null)
  const [consoleState, setConsoleState] = useState<{
    service: string
    mode: 'history' | 'logs' | 'terminal'
    pod?: string
    namespace?: string
    container?: string
  } | null>(null)

  const query = useQuery({
    queryKey: ['system-services'],
    queryFn: () => api.get<PluginResponse>('/v1/service/otherPlugin'),
    refetchInterval: 30_000,
  })
  const eventsQuery = useQuery({
    queryKey: ['system-service-events', detail?.name],
    queryFn: () => api.get<EventItem[]>('/v1/service/event', { name: detail?.name }),
    enabled: !!detail,
  })
  const podQuery = useQuery({
    queryKey: ['system-service-pods', detail?.namespace, detail?.name],
    queryFn: () =>
      api.get<{ items?: K8sPod[] }>('/k8s/api/v1/pods', {
        pretty: 'true',
        fieldSelector: `metadata.namespace=${detail?.namespace}`,
      }),
    enabled: !!detail,
    refetchInterval: 15_000,
  })
  const detailPods = useMemo(() => {
    if (!detail) return [] as K8sPod[]
    const selector = detail.selector && Object.keys(detail.selector).length ? detail.selector : null
    return (podQuery.data?.items ?? []).filter((pod) => {
      const labels = pod.metadata?.labels ?? {}
      if (selector) return Object.entries(selector).every(([key, value]) => labels[key] === value)
      return (pod.metadata?.name ?? '').includes(detail.name)
    })
  }, [podQuery.data, detail])
  function openConsole(mode: 'logs' | 'terminal', pod?: K8sPod) {
    if (!detail) return
    const target = pod ?? detailPods[0]
    setConsoleState({
      service: detail.name,
      mode,
      pod: target?.metadata?.name,
      namespace: detail.namespace,
      container: target?.spec?.containers?.[0]?.name || detail.name,
    })
  }
  const componentsQuery = useQuery({
    queryKey: ['k8s-components'],
    queryFn: () => api.get<CorePod[]>('/v1/k8s/components'),
    refetchInterval: 30_000,
  })
  const corePods = (componentsQuery.data ?? []).filter((pod) => pod.metadata?.name)
  const coreReady = corePods.filter(
    (pod) =>
      pod.status?.phase === 'Running' &&
      (pod.status?.containerStatuses ?? []).every((item) => item.ready),
  ).length

  const rows = useMemo<WorkloadRow[]>(() => {
    const data = query.data
    if (!data) return []
    const toRows = (list: K8sWorkload[] | undefined, kind: WorkloadRow['kind']) =>
      (list ?? []).map((item) => {
        const name = item.metadata?.name || '—'
        const ready =
          kind === 'DaemonSet'
            ? item.status?.numberReady ?? 0
            : item.status?.readyReplicas ?? item.status?.replicas ?? 0
        const desired =
          kind === 'DaemonSet'
            ? item.status?.desiredNumberScheduled ?? item.status?.currentNumberScheduled ?? 0
            : item.spec?.replicas ?? item.status?.replicas ?? 0
        return {
          key: `${kind}/${item.metadata?.namespace ?? ''}/${name}`,
          kind,
          name,
          namespace: item.metadata?.namespace || '—',
          image: item.spec?.template?.spec?.containers?.[0]?.image || '—',
          ready,
          desired,
          createdAt: item.metadata?.creationTimestamp,
          labels: item.metadata?.labels,
          selector: item.spec?.selector?.matchLabels ?? null,
        }
      })
    return [
      ...toRows(data.deploymentList, 'Deployment'),
      ...toRows(data.daemonSetList, 'DaemonSet'),
      ...toRows(data.statefulSetList, 'StatefulSet'),
    ]
  }, [query.data])

  const filtered = useMemo(() => {
    if (filter === 'ALL') return rows
    return rows.filter((row) => row.kind === filter)
  }, [rows, filter])

  const grouped = useMemo(() => {
    const buckets = new Map<string, WorkloadRow[]>()
    for (const group of [...COMPONENT_GROUPS.map((item) => item.label), OTHER_GROUP]) {
      buckets.set(group, [])
    }
    filtered.forEach((row) => {
      buckets.get(classifyWorkload(row))?.push(row)
    })
    return [...buckets.entries()].map(([label, items]) => ({ label, rows: items }))
  }, [filtered])

  // 厂商的「系统服务管理」还包含 kube-apiserver 等核心组件（来自 /v1/k8s/components），
  // 这些不在 Deployment/DaemonSet/StatefulSet 列表里，需要合并进分组卡片。
  const groupedWithCore = useMemo(() => {
    if (!isVendorGroupLayout) return grouped
    const known = new Set(rows.map((row) => row.name))
    const extras: WorkloadRow[] = corePods
      .map((pod) => pod.metadata?.name || '')
      .filter((name) => name && !known.has(name))
      .map((name) => ({
        key: `core-${name}`,
        kind: 'Deployment' as const,
        name,
        namespace: 'kube-system',
        image: '',
        ready: 0,
        desired: 0,
      }))
    if (!extras.length) return grouped
    const buckets = new Map<string, WorkloadRow[]>(grouped.map((group) => [group.label, [...group.rows]]))
    extras.forEach((row) => {
      buckets.get(classifyWorkload(row))?.unshift(row)
    })
    return [...buckets.entries()].map(([label, items]) => ({ label, rows: items }))
  }, [corePods, grouped, isVendorGroupLayout, rows])

  // 详情页：按 URL 中的组件名匹配工作负载；核心组件不在 otherPlugin 列表中时按 kube-system 处理
  const detailWorkload = useMemo<WorkloadRow | null>(() => {
    if (!isDetailLayout) return null
    const name = params.name ? decodeURIComponent(params.name) : ''
    const found = rows.find((row) => row.name === name)
    if (found) return found
    return { key: `detail-${name}`, kind: 'Deployment', name, namespace: 'kube-system', image: '', ready: 0, desired: 0 }
  }, [isDetailLayout, params.name, rows])
  const detailPodsQuery = useQuery({
    queryKey: ['sys-service-detail-pods', detailWorkload?.namespace, detailWorkload?.name],
    queryFn: () =>
      api.get<{ items?: K8sPod[] }>('/k8s/api/v1/pods', {
        pretty: 'true',
        fieldSelector: `metadata.namespace=${detailWorkload?.namespace}`,
      }),
    enabled: !!detailWorkload,
    refetchInterval: 15_000,
  })
  const detailPagePods = useMemo(() => {
    if (!detailWorkload) return [] as K8sPod[]
    const selector = detailWorkload.selector && Object.keys(detailWorkload.selector).length ? detailWorkload.selector : null
    return (detailPodsQuery.data?.items ?? []).filter((pod) => {
      const labels = pod.metadata?.labels ?? {}
      if (selector) return Object.entries(selector).every(([key, value]) => labels[key] === value)
      return (pod.metadata?.name ?? '').includes(detailWorkload.name)
    })
  }, [detailPodsQuery.data, detailWorkload])

  function openDetailConsole(mode: 'history' | 'logs', pod?: K8sPod) {
    if (!detailWorkload) return
    const target = pod ?? detailPagePods[0]
    setConsoleState({
      service: detailWorkload.name,
      mode,
      pod: target?.metadata?.name,
      namespace: detailWorkload.namespace,
      container: target?.spec?.containers?.[0]?.name || detailWorkload.name,
    })
  }

  const healthy = rows.filter((row) => row.desired > 0 && row.ready >= row.desired).length
  const events = eventsQuery.data ?? []

  const columns: Array<Column<WorkloadRow>> = [
    {
      key: 'name',
      header: '组件 / COMPONENT',
      sortValue: (row) => row.name,
      cell: (row) => (
        <div className="flex items-center gap-2.5">
          <StatusDot tone={row.desired > 0 && row.ready >= row.desired ? 'ok' : 'warn'} />
          <div className="min-w-0">
            <div className="truncate font-mono text-[12px] text-ink">{row.name}</div>
            <div className="mono mt-0.5 text-[12px] tracking-wider text-mute">{row.namespace}</div>
          </div>
        </div>
      ),
    },
    {
      key: 'kind',
      header: '类型',
      cell: (row) => <Badge tone={row.kind === 'Deployment' ? 'info' : 'default'}>{row.kind.toUpperCase()}</Badge>,
    },
    {
      key: 'ready',
      header: '就绪',
      align: 'center',
      sortValue: (row) => (row.desired ? row.ready / row.desired : 0),
      cell: (row) => (
        <span className={cn('mono text-[12px]', row.ready >= row.desired ? 'text-ink' : 'text-warn')}>
          {row.ready}/{row.desired}
        </span>
      ),
    },
    {
      key: 'image',
      header: '镜像',
      cell: (row) => <span className="mono block max-w-[320px] truncate text-[12px] text-ink-3">{row.image}</span>,
    },
    {
      key: 'created',
      header: '创建时间',
      cell: (row) => <span className="mono text-[12px] text-mute">{formatDate(row.createdAt, false)}</span>,
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) => (
        <Button size="sm" onClick={() => setDetail(row)}>
          <Activity size={10} /> 事件
        </Button>
      ),
    },
  ]

  return (
    <div>
      {isDetailLayout && detailWorkload && (
        <div>
          <div className="mb-2.5 flex h-8 items-center">
            <Button
              size="sm"
              variant="primary"
              className="h-8 gap-1.5 rounded-[2px] px-[15px]"
              onClick={() => navigate(SYS_SERVICE_MANAGE_PATH)}
            >
              <ChevronLeft size={12} /> 返回
            </Button>
            <span className="pl-2.5 text-[20px] leading-8 text-ink">系统服务：{detailWorkload.name}</span>
            <Button
              size="sm"
              variant="primary"
              className="ml-[15px] h-8 gap-1.5 rounded-[2px] px-[15px]"
              onClick={() => setHistoryTarget({ service: detailWorkload.name, pod: detailPagePods[0]?.metadata?.name })}
            >
              <History size={12} /> 历史日志
            </Button>
          </div>

          <div className="bg-paper-2">
            <table className="w-full table-fixed border-collapse text-[14px]">
              <thead>
                <tr className="h-[30px] bg-paper-2 text-ink/85">
                  {['服务实例', '状态', '所属节点', '重启次数', '操作'].map((header) => (
                    <th key={header} className="w-1/5 border-b border-line px-2 text-center font-semibold">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {detailPagePods.map((pod) => {
                  const statuses = pod.status?.containerStatuses ?? []
                  const ready = statuses.filter((item) => item.ready).length
                  const total = statuses.length
                  const restarts = statuses.reduce((sum, item) => sum + (item.restartCount ?? 0), 0)
                  const allReady = total > 0 && ready === total
                  const partial = ready > 0 && ready < total
                  return (
                    <tr key={pod.metadata?.name} className="h-[74px] text-ink/85">
                      <td className="truncate border-b border-line-strong px-4 text-center">{pod.metadata?.name || '—'}</td>
                      <td className="border-b border-line-strong px-4 text-center">
                        <div className={allReady ? 'text-ok' : partial ? 'text-warn' : 'text-[#f23e3f]'}>
                          {allReady ? '全部运行' : partial ? '部分运行' : '未运行'}
                        </div>
                        <div className="text-[12px] text-mute">
                          容器数量: {ready} / {total}
                        </div>
                      </td>
                      <td className="border-b border-line-strong px-4 text-center">{pod.spec?.nodeName || '—'}</td>
                      <td className="border-b border-line-strong px-4 text-center">{restarts}</td>
                      <td className="border-b border-line-strong px-4 text-center">
                        <button
                          type="button"
                          className="h-8 px-[15px] text-[14px] text-signal transition-colors hover:text-signal"
                          onClick={() => openDetailConsole('logs', pod)}
                        >
                          实时日志
                        </button>
                        <button
                          type="button"
                          className="h-8 px-[15px] text-[14px] text-signal transition-colors hover:text-signal"
                          onClick={() =>
                            setMonitorTarget({ pod: pod.metadata?.name || '', namespace: detailWorkload.namespace })
                          }
                        >
                          监控
                        </button>
                      </td>
                    </tr>
                  )
                })}
                {detailPagePods.length === 0 && (
                  <tr>
                    <td colSpan={5} className="h-[167px] border-b border-line-strong text-center text-ink/85">
                      暂无数据
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!isDetailLayout && !isVendorGroupLayout && (
        <>
      <PageHeader
        index="01 / 03"
        en="GLOBAL · SYSTEM COMPONENTS"
        title="系统组件"
        description="集群内所有 Deployment、DaemonSet 与 StatefulSet 的运行概览，用于核对平台组件健康度。"
        meta={
          <>
            <span className="flex items-center gap-1.5">
              <StatusDot tone={healthy === rows.length ? 'ok' : 'warn'} />
              <span className="mono text-[12px] tracking-widest text-ink-3">
                {healthy}/{rows.length} HEALTHY
              </span>
            </span>
            <span className="mono text-[12px] tracking-widest text-mute">KUBE / SYSTEM</span>
          </>
        }
        toolbar={
          <div className="flex overflow-hidden rounded-[3px] border border-line-strong">
            {[
              { value: 'ALL' as const, label: '全部', count: rows.length },
              {
                value: 'Deployment' as const,
                label: 'Deployment',
                count: rows.filter((row) => row.kind === 'Deployment').length,
              },
              {
                value: 'DaemonSet' as const,
                label: 'DaemonSet',
                count: rows.filter((row) => row.kind === 'DaemonSet').length,
              },
              {
                value: 'StatefulSet' as const,
                label: 'StatefulSet',
                count: rows.filter((row) => row.kind === 'StatefulSet').length,
              },
            ].map((item) => (
              <button
                key={item.value}
                onClick={() => setFilter(item.value)}
                className={cn(
                  'h-[30px] px-3 text-[14px] transition-colors',
                  filter === item.value ? 'bg-signal text-white' : 'text-ink-3 hover:bg-paper-2 hover:text-ink',
                )}
              >
                {item.label}
                <span className={cn('ml-1.5 text-[12px]', filter === item.value ? 'text-ink/70' : 'text-mute')}>
                  {item.count}
                </span>
              </button>
            ))}
          </div>
        }
        actions={
          <Button size="sm" loading={query.isFetching} onClick={() => query.refetch()}>
            <RefreshCw size={11} /> 刷新
          </Button>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-4 md:grid-cols-4">
        {[
          ['组件总数', rows.length, 'WORKLOADS'],
          ['Deployment', rows.filter((row) => row.kind === 'Deployment').length, 'STATELESS'],
          ['DaemonSet', rows.filter((row) => row.kind === 'DaemonSet').length, 'NODE AGENT'],
          ['StatefulSet', rows.filter((row) => row.kind === 'StatefulSet').length, 'STATEFUL'],
        ].map(([label, value, hint]) => (
          <Panel key={label} bodyClassName="px-4 py-3.5">
            <div className="label">{label}</div>
            <div className="num mt-1.5 text-[28px] leading-none text-ink">{value}</div>
            <div className="mono mt-2 text-[12px] tracking-[0.14em] text-mute">{hint}</div>
          </Panel>
        ))}
      </div>

      <Panel
        className="mb-4"
        kicker="KUBE / CORE COMPONENTS"
        title="K8s 核心组件"
        actions={
          <span className="flex items-center gap-1.5">
            <StatusDot tone={corePods.length > 0 && coreReady === corePods.length ? 'ok' : 'warn'} />
            <span className="mono text-[12px] tracking-widest text-ink-3">
              {coreReady}/{corePods.length} READY
            </span>
          </span>
        }
      >
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
          {corePods.slice(0, 12).map((pod) => {
            const ready =
              pod.status?.phase === 'Running' &&
              (pod.status?.containerStatuses ?? []).every((item) => item.ready)
            return (
              <div
                key={`${pod.metadata?.namespace}-${pod.metadata?.name}`}
                className="flex items-center gap-2 border border-line px-2.5 py-1.5"
              >
                <StatusDot tone={ready ? 'ok' : 'warn'} />
                <span className="mono min-w-0 flex-1 truncate text-[12px] text-ink-3">{pod.metadata?.name}</span>
                <Badge tone={ready ? 'ok' : 'warn'}>{pod.status?.phase || 'UNKNOWN'}</Badge>
              </div>
            )
          })}
          {corePods.length === 0 && (
            <div className="col-span-full py-4 text-center text-[12px] text-mute">
              {componentsQuery.isLoading ? '正在读取 K8s 核心组件…' : '未返回 K8s 核心组件状态'}
            </div>
          )}
        </div>
      </Panel>
        </>
      )}

      {isVendorGroupLayout && (
        <div className="pb-2">
          {query.isLoading && rows.length === 0 ? (
            <div className="py-6 text-center text-[12px] text-mute">正在读取系统组件…</div>
          ) : (
            <div className="space-y-5">
              {groupedWithCore.map((group) => (
                <div key={group.label}>
                  <div
                    className="mb-2.5 h-[35px] border-l-[3px] pl-4 text-[20px] font-bold leading-[35px] text-ink/85"
                    style={{ borderLeftColor: '#2db7f5' }}
                  >
                    {group.label}
                  </div>
                  <div className="flex flex-wrap gap-[10px]">
                    {group.rows.map((row) => {
                      const status = workloadStatus(row)
                      return (
                        <button
                          key={row.key}
                          type="button"
                          onClick={() => navigate(`/ops/status-monitor/sys-service-detail/${encodeURIComponent(row.name)}`)}
                          className="flex h-[121px] w-[165px] flex-col items-start overflow-hidden rounded-[2px] border border-[#24405a] bg-paper-2/60 px-6 py-6 text-left transition-colors hover:border-signal hover:bg-paper-2"
                        >
                          <span className="w-full truncate text-[14px] leading-[22px] text-ink/85">{row.name}</span>
                          <span className="w-full truncate text-[12px] leading-[19px] text-mute">
                            实例数：{row.ready} / {row.desired}
                          </span>
                          <span
                            className={cn(
                              'text-[14px] leading-[22px]',
                              status.tone === 'ok'
                                ? 'text-ok'
                                : status.tone === 'warn'
                                  ? 'text-warn'
                                  : 'text-[#f23e3f]',
                            )}
                          >
                            {status.label}
                          </span>
                        </button>
                      )
                    })}
                    {group.rows.length === 0 && (
                      <div className="py-2 text-[12px] text-mute">暂无组件</div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {!isDetailLayout && !isVendorGroupLayout && (
      <Panel kicker="CLUSTER WORKLOADS" title="组件清单" bodyClassName="p-0">
        <DataTable
          columns={columns}
          rows={filtered}
          rowKey={(row) => row.key}
          loading={query.isLoading}
          pageSize={12}
          emptyTitle="暂无系统组件"
          emptyDescription="集群尚未返回 Deployment / DaemonSet / StatefulSet 列表。"
        />
      </Panel>
      )}

      <Drawer
        open={!!detail}
        onOpenChange={(open) => {
          if (!open) setDetail(null)
        }}
        kicker="SYSTEM COMPONENT / DETAIL"
        title={detail ? `${detail.name}` : '组件详情'}
        description="组件实例、运行状态与最近事件，可进入实时日志或容器终端排查问题。"
        width={760}
        footer={
          <Button size="sm" onClick={() => setDetail(null)}>
            关闭
          </Button>
        }
      >
        {detail && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3 border border-line px-3 py-2.5 sm:grid-cols-4">
              {[
                ['类型', detail.kind],
                ['命名空间', detail.namespace],
                ['就绪', `${detail.ready}/${detail.desired}`],
                ['创建时间', formatDate(detail.createdAt, false)],
              ].map(([label, value]) => (
                <div key={label}>
                  <div className="label">{label}</div>
                  <div className="mono mt-1 truncate text-[12px] text-ink">{value}</div>
                </div>
              ))}
            </div>
            <div className="border border-line bg-paper-2/40 px-3 py-2">
              <div className="label mb-1">镜像</div>
              <div className="mono break-all text-[12px] text-ink-3">{detail.image}</div>
            </div>
            <div>
              <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <StatusDot tone={detailPods.length ? 'ok' : 'warn'} />
                  <span className="label">Pod 实例</span>
                  <Badge tone="info">{detailPods.length}</Badge>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button size="sm" onClick={() => openConsole('logs')}>
                    <ScrollText size={10} /> 实时日志
                  </Button>
                  <Button size="sm" onClick={() => openConsole('terminal')}>
                    <SquareTerminal size={10} /> 容器终端
                  </Button>
                  <Button size="sm" loading={podQuery.isFetching} onClick={() => podQuery.refetch()}>
                    <RefreshCw size={10} />
                  </Button>
                </div>
              </div>
              <div className="divide-y divide-line/60 border border-line">
                {detailPods.map((pod) => {
                  const statuses = pod.status?.containerStatuses ?? []
                  const restarts = statuses.reduce((sum, item) => sum + (item.restartCount ?? 0), 0)
                  const running =
                    (pod.status?.phase || '').toUpperCase() === 'RUNNING' &&
                    (statuses.length === 0 || statuses.every((item) => item.ready))
                  return (
                    <div key={pod.metadata?.name} className="flex flex-wrap items-center gap-2 px-3 py-2">
                      <StatusDot tone={running ? 'ok' : 'warn'} />
                      <span className="mono min-w-0 flex-1 truncate text-[12px] text-ink">
                        {pod.metadata?.name || '—'}
                      </span>
                      <span className="mono text-[12px] text-mute">{pod.spec?.nodeName || '—'}</span>
                      <Badge tone={restarts > 0 ? 'warn' : 'default'}>×{restarts}</Badge>
                      <Badge tone={running ? 'ok' : 'warn'}>{pod.status?.phase || 'UNKNOWN'}</Badge>
                      <button
                        className="mono text-[12px] tracking-widest text-ink-3 hover:text-signal"
                        onClick={() => openConsole('logs', pod)}
                      >
                        日志
                      </button>
                    </div>
                  )
                })}
                {detailPods.length === 0 && (
                  <div className="px-3 py-6 text-center text-[12px] text-mute">
                    {podQuery.isLoading ? '正在读取 Pod 实例…' : '该组件暂无运行中的 Pod'}
                  </div>
                )}
              </div>
            </div>
            <div>
              <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Layers size={12} className="text-mute" />
                  <span className="label">事件</span>
                  <Badge tone="info">{events.length}</Badge>
                </div>
                <Button size="sm" loading={eventsQuery.isFetching} onClick={() => eventsQuery.refetch()}>
                  <RefreshCw size={10} /> 刷新事件
                </Button>
              </div>
              <div className="max-h-[320px] divide-y divide-line/60 overflow-y-auto border border-line">
                {events.map((event, index) => (
                  <div key={`${event.reason}-${index}`} className="px-3 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge tone={event.type === 'Warning' ? 'warn' : 'default'}>{event.type || 'Normal'}</Badge>
                        <span className="mono text-[12px] text-ink">{event.reason || '—'}</span>
                      </div>
                      <span className="mono text-[12px] text-mute">
                        {event.count ? `×${event.count}` : ''} {formatDate(event.lastTimestamp || event.firstTimestamp, false)}
                      </span>
                    </div>
                    <div className="mt-1 text-[12px] leading-relaxed text-ink-3">{event.message || '—'}</div>
                  </div>
                ))}
                {events.length === 0 && !eventsQuery.isLoading && (
                  <div className="px-3 py-8">
                    <EmptyState title="暂无事件" description="该组件当前没有产生 Kubernetes 事件。" />
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </Drawer>

      <HistoryLogModal
        open={!!historyTarget}
        serviceName={historyTarget?.service || ''}
        podOverride={historyTarget?.pod}
        onClose={() => setHistoryTarget(null)}
      />

      <ServiceMonitorDrawer open={!!monitorTarget} target={monitorTarget} onClose={() => setMonitorTarget(null)} />

      <Suspense fallback={null}>
        <ServiceConsole
          open={!!consoleState}
          serviceName={consoleState?.service || ''}
          initialMode={consoleState?.mode || 'logs'}
          podOverride={consoleState?.pod}
          namespaceOverride={consoleState?.namespace}
          containerOverride={consoleState?.container}
          height={510}
          onClose={() => setConsoleState(null)}
        />
      </Suspense>
    </div>
  )
}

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
  value?: number | string
}
interface MonitorSeries {
  podName?: string
  metrics?: MonitorPoint[]
}
interface MonitorData {
  cpu?: MonitorSeries[]
  memory?: MonitorSeries[]
  inboundNetwork?: MonitorSeries[]
  outboundNetwork?: MonitorSeries[]
}

function trendSeries(list: MonitorSeries[] | undefined, factor = 1) {
  // 厂商「合并显示」：同一容器/实例的多个采集序列按时间点求和，避免图例和 Tooltip 重复几十行
  const grouped = new Map<string, Map<string, { label: string; tip?: string; value: number; time: number }>>()
  ;(list ?? []).forEach((series) => {
    const name = series.podName || '容器'
    const bucket = grouped.get(name) ?? new Map()
    ;(series.metrics ?? []).forEach((point, index) => {
      const date = point.timestamp ? new Date(point.timestamp) : null
      const valid = date && !Number.isNaN(date.getTime())
      const key = point.timestamp || `${name}-${index}`
      const label = valid
        ? `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
        : ''
      const tip = valid ? date.toLocaleString() : undefined
      const value = Number(point.value ?? 0) * factor
      const current = bucket.get(key)
      if (current) current.value += value
      else bucket.set(key, { label, tip, value, time: valid ? date.getTime() : index })
    })
    grouped.set(name, bucket)
  })
  return Array.from(grouped, ([name, bucket]) => ({
    name,
    points: Array.from(bucket.values())
      .sort((a, b) => a.time - b.time)
      .map(({ label, tip, value }) => ({ label, tip, value })),
  }))
}

/** 与厂商一致的容器监控抽屉：时间段切换 + CPU/内存/网络曲线 */
function ServiceMonitorDrawer({
  open,
  target,
  onClose,
}: {
  open: boolean
  target: { pod: string; namespace: string } | null
  onClose: () => void
}) {
  const [range, setRange] = useState<MonitorRange>('ONE_HOURS')
  const [custom, setCustom] = useState(false)
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')

  const query = useQuery({
    queryKey: ['sys-service-monitor', target?.pod, custom ? `${start}~${end}` : range],
    queryFn: () =>
      api.get<MonitorData>(
        '/v1/pub/serviceMonitor',
        custom
          ? {
              namespace: target?.namespace,
              name: target?.pod,
              podName: target?.pod,
              queryTimeType: false,
              start: start ? new Date(start).toISOString() : undefined,
              end: end ? new Date(end).toISOString() : undefined,
            }
          : {
              namespace: target?.namespace,
              name: target?.pod,
              podName: target?.pod,
              queryTimeType: true,
              timeType: range,
            },
      ),
    enabled: open && !!target?.pod && (!custom || (!!start && !!end)),
  })

  const tabClass = (active: boolean) =>
    cn(
      'inline-flex h-7 items-center border px-3 text-[14px] transition-colors',
      active ? 'border-[#1890ff] bg-signal text-white' : 'border-signal text-ink-3 hover:text-ink',
    )

  return (
    <Drawer
      open={open}
      onOpenChange={(value) => !value && onClose()}
      title={`监控: ${target?.pod || ''}`}
      width={960}
      headerTone="primary"
    >
      <div className="mb-4 flex flex-wrap items-center">
        <button
          type="button"
          className={tabClass(custom)}
          onClick={() => {
            setCustom(true)
            setStart('')
            setEnd('')
          }}
        >
          自定义日期
        </button>
        {MONITOR_RANGES.map((item) => (
          <button
            key={item.key}
            type="button"
            className={cn(tabClass(!custom && range === item.key), '-ml-px')}
            onClick={() => {
              setCustom(false)
              setRange(item.key)
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
      {custom && (
        <div className="mb-4">
          <DateTimeRangePicker start={start} end={end} className="w-[380px]" onChange={(nextStart, nextEnd) => { setStart(nextStart); setEnd(nextEnd) }} />
        </div>
      )}
      <div className="mb-3 text-[14px] text-ink-3">时间间隔：1 分钟</div>
      {custom && (!start || !end) ? (
        <div className="py-10 text-center text-[12px] text-mute">请选择起止时间</div>
      ) : query.isLoading ? (
        <div className="py-10 text-center text-[12px] text-mute">正在采集容器指标…</div>
      ) : (
        <div className="space-y-5">
          <div>
            <div className="label mb-2">CPU 使用量（m）</div>
            <AreaTrend series={trendSeries(query.data?.cpu, 1000)} height={170} unit=" m" />
          </div>
          <div>
            <div className="label mb-2">内存使用量（MB）</div>
            <AreaTrend series={trendSeries(query.data?.memory, 1 / 1024 / 1024)} height={170} unit=" MB" />
          </div>
          <div>
            <div className="label mb-2">网络吞吐（KB/s）</div>
            <AreaTrend
              series={[
                ...trendSeries(query.data?.inboundNetwork, 1 / 1024).map((series) => ({
                  ...series,
                  name: `${series.name}-入站`,
                })),
                ...trendSeries(query.data?.outboundNetwork, 1 / 1024).map((series) => ({
                  ...series,
                  name: `${series.name}-出站`,
                })),
              ]}
              height={170}
              unit=" KB/s"
            />
          </div>
        </div>
      )}
    </Drawer>
  )
}
