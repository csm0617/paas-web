import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Plus, RefreshCw, RotateCw, Scale, Settings, SquareTerminal } from 'lucide-react'
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { api, errorMessage } from '@/lib/api'
import {
  formatNumber,
  nodeAddress,
  nodeCapacityCpu,
  nodeCapacityMemMiB,
  nodeReady,
  parseMilliCores,
  parseMemoryKb,
} from '@/lib/format'
import type { ClusterSummary, CockpitData, NodesResponse, NodeSummary } from '@/types'
import { ActionMenu, Badge, Button, Modal, TabStrip, Tip, useConfirm } from '@/components/ui'
import { NodeMonitorDrawer } from '@/pages/global/NodeMonitorDrawer'
import { AddNodeDrawer } from '@/components/node/AddNodeDrawer'
import { NodeAlertSettingModal } from '@/components/node/NodeAlertSettingModal'
import { LogExpiryModal } from '@/components/LogExpiryModal'
import { useCellTip } from '@/components/DataTable'
import { toast } from '@/stores/toast'
import { cn } from '@/lib/utils'

const NodeTerminalModal = lazy(() =>
  import('@/components/console/NodeTerminalModal').then((module) => ({ default: module.NodeTerminalModal })),
)

interface LokiAssertInfo {
  lokiPodStatus?: boolean
  deleteStatus?: boolean
  logRetainDay?: number
  logRetainMaxDay?: number
  logRetainDayStatus?: string
  logMaxMemoryStatus?: string
  logMaxMemory?: number
  totalMemory?: number
}

interface Consumption {  [node: string]: {
    limits?: { cpu?: string; memory?: string }
    requests?: { cpu?: string; memory?: string }
  }
}

interface NodeUsageEntry {
  name?: string
  data?: number
  alert?: boolean
}

interface NodeUsage {
  cpuUsage?: NodeUsageEntry[]
  memoryUsage?: NodeUsageEntry[]
  diskUsage?: NodeUsageEntry[]
}

interface NodeDiskEntry {
  name?: string
  size?: number
}

interface FileStorageItem {
  ip?: string
  totalSize?: number
  freeSize?: number
  percentMemoryLeft?: number
  status?: number
  group?: string
}

interface ServiceStatusDeployment {
  metadata?: { name?: string }
  spec?: { replicas?: number }
  status?: { readyReplicas?: number; replicas?: number }
}

interface ServiceStatusData {
  sysInfo?: Record<string, { version?: string; status?: string | null }>
  appstatus?: { deployments?: ServiceStatusDeployment[] }
}

// 默认沿用厂商独立文件服务；联调自建后端时用 VITE_FILE_STORAGE_URL 指向 /api/gaop/v1/pub/file/storage
const FILE_STORAGE_URL =
  (import.meta.env.VITE_FILE_STORAGE_URL as string | undefined) ||
  'http://172.16.209.170:19527/v1/pub/file/storage'

function QuestionIcon({ tip }: { tip: ReactNode }) {
  return (
    <Tip content={tip} clickable>
      <button
        type="button"
        aria-label={typeof tip === 'string' ? tip : '说明'}
        className="ml-1 inline-flex h-3 w-3 flex-none cursor-pointer items-center justify-center align-[-1px] transition-colors hover:text-signal"
      >
        <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden className="h-3 w-3 flex-none">
          <circle cx="8" cy="8" r="6.6" fill="none" stroke="currentColor" strokeWidth="1.2" />
          <path
            d="M6.2 6.1a1.9 1.9 0 1 1 2.4 2.2c-.4.2-.6.5-.6.9v.3"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          <circle cx="8" cy="11.4" r="0.75" fill="currentColor" />
        </svg>
      </button>
    </Tip>
  )
}

function CheckCircleIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden className="flex-none">
      <circle cx="8" cy="8" r="7" fill="#33b867" />
      <path
        d="M4.6 8.2l2.2 2.2 4.6-4.9"
        fill="none"
        stroke="#fff"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

interface BalancePod {
  namespace?: string
  serviceName?: string
  callServiceName?: string
  podName?: string
  nodeName?: string
  requestCpuSize?: number
  requestMemorySize?: number
  restartCount?: number
  status?: string
}

function nodeIp(node: NodesResponse['nodes']['nodes'][number]) {
  return nodeAddress(node)
}

function fullDate(value?: string | null) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(
    date.getMinutes(),
  )}:${pad(date.getSeconds())}`
}

export default function SystemOverviewPage() {
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const [selected, setSelected] = useState<string[]>([])
  const [page, setPage] = useState(1)
  const [balanceOpen, setBalanceOpen] = useState(false)
  const [balanceNode, setBalanceNode] = useState('')
  const [balanceSelected, setBalanceSelected] = useState<string[]>([])
  const [monitorNode, setMonitorNode] = useState('')
  const [terminalNode, setTerminalNode] = useState<{ host: string; name: string } | null>(null)
  const [addNodeOpen, setAddNodeOpen] = useState(false)
  const [alertNodeName, setAlertNodeName] = useState('')

  const nodesQuery = useQuery({
    queryKey: ['nodes'],
    queryFn: () => api.get<NodesResponse>('/cloud/nodes'),
    refetchInterval: 20_000,
  })
  const summaryQuery = useQuery({
    queryKey: ['cluster-summary'],
    queryFn: () => api.get<ClusterSummary>('/cloud/summary'),
    refetchInterval: 20_000,
  })
  const nodeSummaryQuery = useQuery({
    queryKey: ['nodes-summary'],
    queryFn: () => api.get<NodeSummary>('/cloud/nodesummary'),
    refetchInterval: 20_000,
  })
  const cockpitQuery = useQuery({
    queryKey: ['cockpit'],
    queryFn: () => api.get<CockpitData>('/api/v2/dashboards/cockpit'),
    refetchInterval: 30_000,
  })
  const consumptionQuery = useQuery({
    queryKey: ['node-consumption'],
    queryFn: () => api.get<Consumption>('/cloud/nodes/resource-consumption'),
    refetchInterval: 30_000,
  })
  const serviceStatusQuery = useQuery({
    queryKey: ['service-status'],
    queryFn: () => api.get<ServiceStatusData>('/v1/pub/serviceStatus'),
    refetchInterval: 30_000,
  })
  const lokiStatusQuery = useQuery({
    queryKey: ['system-loki-status'],
    queryFn: () => api.get<LokiAssertInfo>('/loki/logs/getLogsAssertInfo'),
    refetchInterval: 30_000,
  })
  const fileStorageQuery = useQuery({
    queryKey: ['file-storage'],
    queryFn: async () => {
      const response = await fetch(FILE_STORAGE_URL)
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const payload = (await response.json()) as { code?: number; data?: FileStorageItem[] }
      return payload.data ?? []
    },
    retry: false,
    refetchInterval: 60_000,
  })
  const balanceQuery = useQuery({
    queryKey: ['balance-pods'],
    queryFn: () => api.get<Record<string, BalancePod[]>>('/cloud/nodes/sorted_pods'),
    enabled: balanceOpen,
    refetchInterval: balanceOpen ? 10_000 : false,
  })
  const balanceMap = balanceQuery.data ?? {}
  const balanceNodes = Object.keys(balanceMap)
  const balancePods = balanceMap[balanceNode] ?? []
  useEffect(() => {
    if (!balanceNodes.length) return
    if (!balanceNodes.includes(balanceNode)) {
      setBalanceNode(balanceNodes[0])
      setBalanceSelected([])
    }
  }, [balanceNodes, balanceNode])
  const restartPodsMutation = useMutation({
    mutationFn: (podNames: string[]) =>
      api.del('/v1/service/servicePods', { namespace: 'gaop-namespace', force: false, podNames }),
    onSuccess: () => {
      toast.success('Pod 重启指令已下发', '工作负载将重建所选容器')
      setBalanceSelected([])
      balanceQuery.refetch()
    },
    onError: (error) => toast.error('重启失败', errorMessage(error)),
  })

  const nodes = nodesQuery.data?.nodes?.nodes ?? []
  // 终端登录与厂商一致：当前页弹窗打开，不跳转到主机服务页
  function openTerminal(nodeName: string) {
    const node = nodes.find((item) => item.objectMeta.name === nodeName)
    if (!node) {
      toast.info('未找到节点', '请刷新节点列表后重试')
      return
    }
    setTerminalNode({ host: nodeIp(node), name: nodeName })
  }

  // 与厂商一致：节点重启在本页确认后下发，不跳转主机服务页
  const restartNodeMutation = useMutation({
    mutationFn: (master: boolean) =>
      api.post('/v1/pub/restartServer', undefined, { worker: !master, master }),
    onSuccess: () => {
      toast.success('节点组件重启指令已下发', '操作由平台在节点侧异步执行，请关注节点状态变化')
      queryClient.invalidateQueries({ queryKey: ['nodes'] })
    },
    onError: (error) => toast.error('操作失败', errorMessage(error)),
  })

  async function restartNode(nodeName: string) {
    const node = nodes.find((item) => item.objectMeta.name === nodeName)
    if (!node) {
      toast.info('未找到节点', '请刷新节点列表后重试')
      return
    }
    const master = node.objectMeta.labels?.['node-role.kubernetes.io/control-plane'] !== undefined
    const ok = await confirm({
      title: `您确定要重启节点${nodeIp(node)}？`,
      description: '重启节点组件期间，该节点上的服务可能短暂不可用。',
      confirmText: '确定',
    })
    if (ok) restartNodeMutation.mutate(master)
  }

  // 行内「更多」与厂商保持一致：删除节点 / 重启文件系统
  const removeNodeMutation = useMutation({
    mutationFn: ({ name, ip }: { name: string; ip: string }) =>
      api.post('/v1/pub/uninstallNode', undefined, { nodeName: name, ip }),
    onSuccess: () => {
      toast.success('节点删除指令已下发', '平台将从集群中移除该节点，请关注节点列表变化')
      queryClient.invalidateQueries({ queryKey: ['nodes'] })
    },
    onError: (error) => toast.error('删除失败', errorMessage(error)),
  })

  const restartFileSystemMutation = useMutation({
    mutationFn: (ip: string) => api.post('/v1/pub/restartFdfs', [ip]),
    onSuccess: () => toast.success('文件系统重启指令已下发'),
    onError: (error) => toast.error('操作失败', errorMessage(error)),
  })

  async function removeNode(nodeName: string) {
    const node = nodes.find((item) => item.objectMeta.name === nodeName)
    if (!node) return
    const ok = await confirm({
      title: `删除节点 ${nodeName}？`,
      description: '删除会移除该节点上的平台组件并从集群中删除节点，操作不可撤销。',
      danger: true,
      confirmText: '删除',
    })
    if (ok) removeNodeMutation.mutate({ name: nodeName, ip: nodeIp(node) })
  }

  async function restartFileSystem(nodeName: string) {
    const node = nodes.find((item) => item.objectMeta.name === nodeName)
    if (!node) {
      toast.info('未找到节点', '请刷新节点列表后重试')
      return
    }
    const ok = await confirm({
      title: `重启节点${nodeIp(node)}的文件系统？`,
      description: '将重启该节点的文件存储服务，期间文件读写可能短暂中断。',
      confirmText: '重启',
    })
    if (ok) restartFileSystemMutation.mutate(nodeIp(node))
  }

  const nodeSummary = nodeSummaryQuery.data
  const cockpit = cockpitQuery.data
  const consumption = consumptionQuery.data

  const pageSize = 10
  const totalPages = Math.max(1, Math.ceil(nodes.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const pageNodes = nodes.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  const usageQueries = useQueries({
    queries: pageNodes.map((node) => {
      const nodeName = node.objectMeta.name
      return {
        queryKey: ['node-usage', nodeName],
        queryFn: () => api.get<NodeUsage>('/v1/pub/nodeUsage', { nodeName }),
        refetchInterval: 20_000,
      }
    }),
  })
  const diskQueries = useQueries({
    queries: pageNodes.map((node) => {
      const nodeName = node.objectMeta.name
      return {
        queryKey: ['node-disk', nodeName],
        queryFn: () => api.get<NodeDiskEntry[]>('/v1/pub/nodeDisk', { nodeName }),
        refetchInterval: 30_000,
      }
    }),
  })

  const readyNodes = nodes.filter((node) => nodeReady(node)).length
  const metricsDegraded = nodeSummaryQuery.isError || summaryQuery.isError || cockpitQuery.isError

  const nodeTotal = nodeSummary?.nodeInfo?.total ?? nodes.length
  const healthyTotal = nodeSummary?.nodeInfo?.health ?? readyNodes
  const unhealthyTotal = nodeSummary?.nodeInfo?.unhealth ?? Math.max(0, nodeTotal - healthyTotal)

  const deployments = serviceStatusQuery.data?.appstatus?.deployments ?? []
  const sysInfo = serviceStatusQuery.data?.sysInfo
  const storage = fileStorageQuery.data?.[0]

  function deploymentStatus(name: string): boolean | null {
    const deployment = deployments.find((item) => item.metadata?.name === name)
    if (!deployment) return null
    const desired = deployment.spec?.replicas ?? 0
    const ready = deployment.status?.readyReplicas ?? 0
    return desired > 0 && ready >= desired
  }
  function deploymentByKeyword(keyword: string): boolean | null {
    const deployment = deployments.find((item) =>
      (item.metadata?.name ?? '').toLowerCase().includes(keyword),
    )
    if (!deployment) return null
    const desired = deployment.spec?.replicas ?? 0
    const ready = deployment.status?.readyReplicas ?? 0
    return desired > 0 && ready >= desired
  }
  function sysStatus(key: string): boolean | null {
    const status = sysInfo?.[key]?.status
    if (!status) return null
    return status === 'Running'
  }
  function fileStorageStatus(): boolean | null {
    const deployment = deploymentStatus('gaop-fdfs')
    if (deployment !== true) return deployment
    return storage ? storage.status === 7 : null
  }
  const lokiStatus = lokiStatusQuery.data?.lokiPodStatus

  const statusGroups = [
    {
      title: '系统状态',
      twoColumn: true,
      items: [
        { label: 'k8s', ok: sysStatus('k8s') },
        { label: 'dns', ok: sysStatus('dns') },
        { label: 'logging（日志）', ok: typeof lokiStatus === 'boolean' ? lokiStatus : null },
        { label: 'monitor（监控）', ok: sysStatus('monitor') ?? (sysInfo?.monitor?.version ? true : null) },
        { label: 'apiserver', ok: sysStatus('apiserver') },
        { label: 'etcd', ok: sysStatus('etcd') },
        { label: '框架后端', ok: deploymentStatus('gaop-be') },
        { label: '框架前端', ok: deploymentStatus('gaop-web') },
        { label: '框架数据库', ok: deploymentStatus('gaop-mysql') },
        { label: '网关', ok: deploymentStatus('gaop-gateway-auth') },
        { label: '框架redis', ok: deploymentStatus('gaop-redis') },
      ],
    },
    {
      title: '基础服务状态',
      twoColumn: false,
      items: [
        { label: '业务数据库', ok: deploymentByKeyword('business') ?? false },
        { label: '镜像服务', ok: deploymentStatus('gaop-image-uploader') ?? false },
        { label: '文件存储', ok: fileStorageStatus() ?? false },
        { label: '业务redis', ok: deploymentStatus('redis') ?? false },
        { label: 'kafka', ok: deploymentStatus('kafka') ?? false },
      ],
    },
  ]
  const statusMeta = (ok: boolean | null) =>
    ok === null
      ? { text: '未知', color: '#6f8aa5' }
      : ok
        ? { text: '正常', color: '#33b867' }
        : { text: '异常', color: '#f85a59' }
  const renderStatusItem = (item: { label: string; ok: boolean | null }) => {
    const meta = statusMeta(item.ok)
    return (
      <div key={item.label} className="flex items-center justify-between border-b border-line/60 py-2 leading-[20px] last:border-0">
        <span className="text-[14px] text-ink-3">{item.label}</span>
        <span className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 flex-none rounded-full" style={{ backgroundColor: meta.color }} />
          <span className="text-[14px]" style={{ color: meta.color }}>
            {meta.text}
          </span>
        </span>
      </div>
    )
  }

  const selectedName = selected[0] ?? ''
  const allChecked = pageNodes.length > 0 && pageNodes.every((node) => selected.includes(node.objectMeta.name))
  const { cellTipProps, cellTipLayer } = useCellTip()

  return (
    <div className="global-page flex min-h-[calc(100vh-120px)] flex-col" {...cellTipProps}>
      {cellTipLayer}
      <div className="mb-[5px] flex flex-wrap items-center gap-x-5 gap-y-2 py-1 [&_.btn]:h-8 [&_.btn]:px-[15px]">
        <span className="text-[14px] text-ink-3">
          节点数量：<span className="text-ink">{nodeTotal}</span>
        </span>
        <span className="text-[14px] text-ink-3">
          正常节点：<span className="text-ok">{healthyTotal}</span>
        </span>
        <span className="text-[14px] text-ink-3">
          异常节点：<span className={unhealthyTotal > 0 ? 'text-signal' : 'text-ink'}>{unhealthyTotal}</span>
        </span>
        <div className="global-toolbar ml-auto flex flex-wrap items-center gap-2">
          <Button size="sm" variant="primary" onClick={() => setAddNodeOpen(true)}>
            <Plus size={11} /> 添加主机节点
          </Button>
          <Button
            size="sm"
            variant="primary"
            onClick={() => {
              if (!selectedName) {
                toast.info('请先选择节点', '在表格中勾选目标节点后再打开终端')
                return
              }
              openTerminal(selectedName)
            }}
          >
            <SquareTerminal size={11} /> 终端登录
          </Button>
          <Button size="sm" variant="primary" onClick={() => setBalanceOpen(true)}>
            <Scale size={11} /> 均衡
          </Button>
          <Button
            size="sm"
            variant="default"
            disabled={!selectedName}
            onClick={() => restartNode(selectedName)}
          >
            <RotateCw size={11} /> 节点重启
          </Button>
          <Button
            size="sm"
            variant="primary"
            onClick={() => setAlertNodeName(selectedName || nodes[0]?.objectMeta.name || '')}
          >
            <Settings size={11} /> 节点告警设置
          </Button>
        </div>
      </div>

      {metricsDegraded && (
        <div className="mb-4 flex flex-wrap items-center gap-3 border-l-2 border-warn bg-warn/[0.06] px-4 py-2.5">
          <span className="h-1.5 w-1.5 flex-none bg-warn" />
          <span className="text-[12px] text-ink">
            监控指标暂不可用（metrics-server 未返回数据），已切换为降级视图；节点就绪状态与 Pod 数量仍基于 Kubernetes 实时数据。
          </span>
          <button
            onClick={() => {
              nodeSummaryQuery.refetch()
              summaryQuery.refetch()
              cockpitQuery.refetch()
            }}
            className="mono ml-auto text-[12px] uppercase tracking-widest text-warn hover:underline"
          >
            重试指标采集
          </button>
        </div>
      )}

      <section className="panel mt-4">
        <div className="table-scroll">
          <table className="data-table is-fixed-layout" style={{ width: '100%', minWidth: 1692 }}>
            <thead>
              <tr>
                <th style={{ width: 32 }} className="pl-2 pr-0">
                  <input
                    type="checkbox"
                    className="check"
                    checked={allChecked}
                    aria-label="全选"
                    onChange={(event) => {
                      const names = pageNodes.map((node) => node.objectMeta.name)
                      setSelected(
                        event.target.checked
                          ? Array.from(new Set([...selected, ...names]))
                          : selected.filter((name) => !names.includes(name)),
                      )
                    }}
                  />
                </th>
                <th style={{ width: 200 }}>名称/IP</th>
                <th style={{ width: 80 }}>状态</th>
                <th style={{ width: 80 }}>角色</th>
                <th style={{ width: 80 }}>容器数量</th>
                <th style={{ width: 200 }}>CPU</th>
                <th style={{ width: 200 }}>内存</th>
                <th style={{ width: 100 }}>调度状态</th>
                <th style={{ width: 180 }}>磁盘情况</th>
                <th style={{ width: 190 }}>文件系统</th>
                <th style={{ width: 190 }}>创建时间</th>
                <th style={{ width: 160 }} className="is-sticky-right">操作</th>
              </tr>
            </thead>
            <tbody>
              {nodesQuery.isLoading &&
                Array.from({ length: 3 }).map((_, index) => (
                  <tr key={index} style={{ height: 104 }}>
                    {Array.from({ length: 12 }).map((__, cell) => (
                      <td key={cell}>
                        <div className="mx-auto h-3 animate-pulse bg-[#1c3a55]" style={{ width: `${40 + cell * 4}%` }} />
                      </td>
                    ))}
                  </tr>
                ))}
              {!nodesQuery.isLoading &&
                pageNodes.map((node, index) => {
                  const name = node.objectMeta.name
                  const ready = nodeReady(node)
                  const pods = cockpit?.podHealthRateInfo?.podHealthRateList?.find((item) => item.nodeName === name)
                  const podRecord = nodesQuery.data?.pod_count?.find(
                    (item) => (item.name || item.nodeName) === name,
                  )
                  const podCount = podRecord?.count ?? podRecord?.podCount ?? pods?.total ?? null
                  const role = node.objectMeta.labels?.['node-role.kubernetes.io/control-plane'] !== undefined
                    ? 'master'
                    : 'worker'
                  const cpuCapacity = nodeCapacityCpu(node) * 1000
                  const cpuAlloc = parseMilliCores(consumption?.[name]?.requests?.cpu) * 1000
                  const usage = usageQueries[index]?.data
                  const diskEntry = diskQueries[index]?.data?.[0]
                  const cpuUsed =
                    usage?.cpuUsage?.[0]?.data ??
                    nodeSummary?.cpu?.find((item) => item.name === name)?.used ??
                    null
                  const memCapacity = nodeCapacityMemMiB(node) / 1024
                  const memAlloc = parseMemoryKb(consumption?.[name]?.requests?.memory) / 1024
                  const memUsed =
                    usage?.memoryUsage?.[0]?.data ?? nodeSummary?.memory?.find((item) => item.name === name)?.used ?? null
                  const diskUsageEntry = usage?.diskUsage?.[0]
                  const diskUsage = diskUsageEntry?.data ?? null
                  const diskAlert = diskUsageEntry?.alert === true
                  const diskSizeGb = typeof diskEntry?.size === 'number' ? diskEntry.size / 1024 ** 3 : null
                  const unschedulable = node.spec?.unschedulable === true || node.schedulable === false
                  const schedulingOk = !unschedulable
                  const fsPercent =
                    typeof storage?.percentMemoryLeft === 'number'
                      ? (1 - storage.percentMemoryLeft) * 100
                      : null
                  const fsUsedGb =
                    typeof storage?.totalSize === 'number' && typeof storage.freeSize === 'number'
                      ? Math.ceil((storage.totalSize - storage.freeSize) / 1024)
                      : null
                  const fsTotalGb = typeof storage?.totalSize === 'number' ? Math.ceil(storage.totalSize / 1024) : null
                  const fsOk = storage?.status === 7
                  const checked = selected.includes(name)
                  return (
                    <tr key={name} style={{ height: 104 }} className={checked ? 'bg-[#16395a]' : undefined}>
                      <td className="pl-2 pr-0">
                        <input
                          type="checkbox"
                          className="check"
                          checked={checked}
                          aria-label={`选择 ${name}`}
                          onChange={() =>
                            setSelected(
                              checked ? selected.filter((item) => item !== name) : [...selected, name],
                            )
                          }
                        />
                      </td>
                      <td data-cell-tip="" data-cell-tip-text="可以正常关机重启">
                        <span className="font-mono text-[12px] text-ink">
                          {name} {nodeIp(node)}
                        </span>
                      </td>
                      <td>
                        <span className="inline-flex items-center justify-center gap-1.5 text-[14px]">
                          {ready ? (
                            <>
                              <CheckCircleIcon />
                              <span className="text-[#33b867]">运行中</span>
                            </>
                          ) : (
                            <>
                              <span className="h-1.5 w-1.5 flex-none rounded-full bg-[#f85a59]" />
                              <span className="text-[#f85a59]">异常</span>
                            </>
                          )}
                        </span>
                      </td>
                      <td className="text-[14px]" data-cell-tip="">
                        {role}
                      </td>
                      <td className="text-[14px]" data-cell-tip="">
                        {podCount ?? '--'}
                      </td>
                      <td className="text-[12px] leading-[1.6]">
                        <div className="whitespace-nowrap">
                          <span className="text-ink-3">资源总量：</span>
                          <span className="text-ink">{Math.round(cpuCapacity)} m</span>
                        </div>
                        <div className="whitespace-nowrap">
                          <span className="text-ink-3">系统分配：</span>
                          <span
                            style={{
                              color:
                                cpuCapacity > 0 && (cpuAlloc / cpuCapacity) * 100 > 80 ? '#d63031' : '#2db7f5',
                            }}
                          >
                            {Math.round(cpuAlloc)} m
                          </span>
                        </div>
                        <div className="whitespace-nowrap">
                          <span className="text-ink-3">实际使用：</span>
                          <span className="text-ink">
                            {cpuUsed === null ? '--' : `${formatNumber(cpuUsed, 2)} %`}
                          </span>
                          <QuestionIcon tip="实际使用包含系统分配及节点上其它容器和进程使用的资源" />
                        </div>
                      </td>
                      <td className="text-[12px] leading-[1.6]">
                        <div className="whitespace-nowrap">
                          <span className="text-ink-3">资源总量：</span>
                          <span className="text-ink">{formatNumber(memCapacity, 2)} GB</span>
                        </div>
                        <div className="whitespace-nowrap">
                          <span className="text-ink-3">系统分配：</span>
                          <span
                            style={{
                              color:
                                memCapacity > 0 && (memAlloc / memCapacity) * 100 > 80 ? '#d63031' : '#2db7f5',
                            }}
                          >
                            {formatNumber(memAlloc, 2)} GB
                          </span>
                        </div>
                        <div className="whitespace-nowrap">
                          <span className="text-ink-3">实际使用：</span>
                          <span className="text-ink">
                            {memUsed === null ? '--' : `${formatNumber(memUsed, 2)} %`}
                          </span>
                          <QuestionIcon tip="实际使用包含系统分配及节点上其它容器和进程使用的资源" />
                        </div>
                      </td>
                      <td>
                        <div className="flex flex-col items-center gap-1">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={schedulingOk}
                            title={`${schedulingOk ? '正常调度' : '暂停调度'}（当前仅展示状态）`}
                            className={cn(
                              'relative inline-flex h-4 w-7 cursor-pointer items-center rounded-full transition-colors hover:opacity-90',
                              schedulingOk ? 'bg-[#177ddc]' : 'bg-white/20',
                            )}
                          >
                            <span
                              className={cn(
                                'inline-block h-3 w-3 rounded-full bg-white transition-transform',
                                schedulingOk ? 'translate-x-3.5' : 'translate-x-0.5',
                              )}
                            />
                          </button>
                          <span className="flex items-center gap-1 whitespace-nowrap text-[12px] text-ink-3">
                            {schedulingOk ? '正常调度' : '暂停调度'}
                            <QuestionIcon tip="允许调度新容器" />
                          </span>
                        </div>
                      </td>
                      <td className="text-[12px] leading-[1.6]">
                        {diskUsage === null ? (
                          '--'
                        ) : (
                          <>
                            <div className="whitespace-nowrap">
                              <span
                                className={cn(
                                  'mr-1 inline-block rounded-[2px] px-1 align-middle text-[12px] leading-[16px] text-white',
                                  diskAlert ? 'bg-[#f85a59]' : 'bg-[#33b867]',
                                )}
                              >
                                {diskAlert ? '异常' : '健康'}
                              </span>
                              <span className="text-ink">{formatNumber(diskUsage, 2)} %</span>
                              <QuestionIcon tip="/data目录磁盘利用率" />
                            </div>
                            <div className="whitespace-nowrap">
                              <span className="text-ink-3">存储容量：</span>
                              <span className="text-ink">
                                {diskSizeGb === null ? '--' : `${Math.ceil(diskSizeGb)} GB`}
                              </span>
                            </div>
                          </>
                        )}
                      </td>
                      <td className="text-[12px] leading-[1.6]">
                        {!storage ? (
                          '--'
                        ) : (
                          <>
                            <div className="whitespace-nowrap">
                              <span
                                className={cn(
                                  'mr-1 inline-block rounded-[2px] px-1 align-middle text-[12px] leading-[16px] text-white',
                                  fsOk ? 'bg-[#33b867]' : 'bg-[#f85a59]',
                                )}
                              >
                                {fsOk ? '正常' : '异常'}
                              </span>
                              <span className="text-ink">
                                {fsPercent === null ? '--' : `${formatNumber(fsPercent, 2)} %`}
                              </span>
                              <QuestionIcon tip="存储利用率" />
                            </div>
                            <div className="whitespace-nowrap">
                              <span className="text-ink-3">所属组：</span>
                              <span className="text-ink">{storage.group || '--'}</span>
                            </div>
                            <div className="whitespace-nowrap">
                              <span className="text-ink-3">容量：</span>
                              <span className="text-ink">
                                {fsUsedGb === null || fsTotalGb === null
                                  ? '--'
                                  : `${fsUsedGb} GB / ${fsTotalGb} GB`}
                              </span>
                            </div>
                          </>
                        )}
                      </td>
                      <td className="whitespace-nowrap text-[14px]" data-cell-tip="">
                        {fullDate(node.objectMeta.creationTimestamp)}
                      </td>
                      <td className="is-sticky-right">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            type="button"
                            className="global-inline-action"
                            onClick={() => setMonitorNode(name)}
                          >
                            监控
                          </button>
                          <span className="global-inline-action">
                            <ActionMenu
                              triggerText="更多"
                              items={[
                                {
                                  label: '删除',
                                  onSelect: () => removeNode(name),
                                },
                                {
                                  label: '重启文件系统',
                                  onSelect: () => restartFileSystem(name),
                                },
                              ]}
                            />
                          </span>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              {!nodesQuery.isLoading && nodes.length === 0 && (
                <tr style={{ height: 104 }}>
                  <td colSpan={12} className="text-[14px] text-mute">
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

      <div className="mt-auto grid grid-cols-1 gap-6 pt-4 lg:grid-cols-2">
        {statusGroups.map((group) => (
          <section key={group.title} className="panel">
            <header className="panel-head h-12">
              <div className="text-[14px] font-semibold text-ink">{group.title}</div>
            </header>
            <div className={cn('px-4 pb-14 pt-0', group.twoColumn && 'grid grid-cols-2 gap-x-6')}>
              {group.twoColumn
                ? [group.items.slice(0, 6), group.items.slice(6)].map((column, columnIndex) => (
                    <div key={columnIndex}>{column.map((item) => renderStatusItem(item))}</div>
                  ))
                : group.items.map((item) => renderStatusItem(item))}
            </div>
          </section>
        ))}
      </div>

      <Modal
        open={balanceOpen}
        onOpenChange={setBalanceOpen}
        kicker="NODE / RESOURCE BALANCE"
        title="节点资源均衡"
        description="平台按节点资源水位筛选需要迁移的 Pod；重启后工作负载会在其他节点重建，从而缓解资源倾斜。"
        width={900}
        footer={
          <>
            <Button size="sm" className="!h-8" onClick={() => setBalanceOpen(false)}>
              关闭
            </Button>
            <Button
              size="sm"
              variant="signal"
              className="!h-8 !bg-[#177ddc] !border-[#177ddc] disabled:!bg-white/[0.08] disabled:!text-white/30"
              disabled={balanceSelected.length === 0}
              loading={restartPodsMutation.isPending}
              onClick={() => restartPodsMutation.mutate(balanceSelected)}
            >
              <RotateCw size={10} /> 重启所选（{balanceSelected.length}）
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <TabStrip
              value={balanceNode}
              onChange={(value) => {
                setBalanceNode(value)
                setBalanceSelected([])
              }}
              tabs={balanceNodes.map((name) => ({
                value: name,
                label: name,
                count: balanceMap[name]?.length ?? 0,
              }))}
            />
            <Button size="sm" loading={balanceQuery.isFetching} onClick={() => balanceQuery.refetch()}>
              <RefreshCw size={10} /> 重新评估
            </Button>
          </div>
          {balanceNodes.length === 0 ? (
            <div className="border border-line px-4 py-10 text-center">
              <div className="text-[12px] text-ink-3">
                {balanceQuery.isLoading ? '正在评估节点资源…' : '当前无需均衡：各节点资源分配处于合理区间。'}
              </div>
            </div>
          ) : (
            <div className="table-scroll border border-line">
              <table className="data-table min-w-max">
                <thead>
                  <tr>
                    <th className="w-8">
                      <input
                        type="checkbox"
                        className="check"
                        checked={balancePods.length > 0 && balanceSelected.length === balancePods.length}
                        onChange={(event) =>
                          setBalanceSelected(
                            event.target.checked
                              ? balancePods.map((pod) => pod.podName || '').filter(Boolean)
                              : [],
                          )
                        }
                      />
                    </th>
                    <th>服务</th>
                    <th>Pod</th>
                    <th>节点</th>
                    <th>CPU 请求</th>
                    <th>内存请求</th>
                    <th>重启</th>
                    <th>状态</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {balancePods.map((pod) => {
                    const podName = pod.podName || ''
                    return (
                      <tr key={podName}>
                        <td>
                          <input
                            type="checkbox"
                            className="check"
                            checked={balanceSelected.includes(podName)}
                            onChange={(event) =>
                              setBalanceSelected((prev) =>
                                event.target.checked
                                  ? [...prev, podName]
                                  : prev.filter((item) => item !== podName),
                              )
                            }
                          />
                        </td>
                        <td>
                          <span className="font-mono text-[12px] text-ink">
                            {pod.callServiceName || pod.serviceName || '—'}
                          </span>
                        </td>
                        <td>
                          <span className="mono block max-w-[220px] truncate text-[12px] text-mute">
                            {podName || '—'}
                          </span>
                        </td>
                        <td>
                          <span className="mono text-[12px] text-ink-3">{pod.nodeName || '—'}</span>
                        </td>
                        <td>
                          <span className="mono text-[12px] text-ink-3">
                            {formatNumber((pod.requestCpuSize ?? 0) / 1000, 2)} CORE
                          </span>
                        </td>
                        <td>
                          <span className="mono text-[12px] text-ink-3">
                            {formatNumber((pod.requestMemorySize ?? 0) / 1024 / 1024, 2)} GiB
                          </span>
                        </td>
                        <td>
                          <span className={cn('mono text-[12px]', (pod.restartCount ?? 0) > 0 ? 'text-signal' : 'text-mute')}>
                            {pod.restartCount ?? 0}
                          </span>
                        </td>
                        <td>
                          <Badge tone={(pod.status || '').toUpperCase() === 'RUNNING' ? 'ok' : 'warn'}>
                            {pod.status || '—'}
                          </Badge>
                        </td>
                        <td className="text-right">
                          <Button
                            size="sm"
                            loading={restartPodsMutation.isPending}
                            onClick={() => restartPodsMutation.mutate([podName])}
                          >
                            <RotateCw size={10} /> 重启
                          </Button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          <div className="mono text-[12px] leading-relaxed tracking-wider text-mute">
            数据每 10 秒重新评估；重启操作会删除所选 Pod，由控制器在可用节点重建。
          </div>
        </div>
      </Modal>

      <NodeMonitorDrawer
        open={!!monitorNode}
        onOpenChange={(open) => {
          if (!open) setMonitorNode('')
        }}
        nodeName={monitorNode}
      />

      <Suspense fallback={null}>
        <NodeTerminalModal
          open={!!terminalNode}
          host={terminalNode?.host || ''}
          nodeName={terminalNode?.name || ''}
          onClose={() => setTerminalNode(null)}
        />
      </Suspense>

      <AddNodeDrawer open={addNodeOpen} onOpenChange={setAddNodeOpen} />

      <NodeAlertSettingModal
        open={!!alertNodeName}
        nodeName={alertNodeName}
        onClose={() => setAlertNodeName('')}
      />

      <LogExpiryModal />
    </div>
  )
}
