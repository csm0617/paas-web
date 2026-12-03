import { api } from '@/shared/api/http'

/**
 * 集群只读接口。
 *
 * <p>对应后端 {@code /cluster/**}。返回的容量单位已经归一（毫核 / MiB / 字节），
 * 前端只做展示格式化，不再解析 {@code "1000m"} 这类字符串。</p>
 */

export interface NodeView {
  name: string
  ready: boolean
  roles: string[]
  internalIp: string
  kubeletVersion: string
  cpuMilli: number
  memoryMiB: number
  podCapacity: number
  podCount: number
  unschedulable: boolean
  labels: Record<string, string>
  createdAt: string | null
}

export interface EventView {
  type: string
  reason: string
  message: string
  kind: string | null
  name: string | null
  namespace: string | null
  count: number
  source: string | null
  lastSeen: string | null
}

export interface ClusterOverview {
  nodeTotal: number
  nodeReady: number
  podRunning: number
  podPending: number
  podFailed: number
  podTotal: number
  cpuAllocatable: number
  cpuRequested: number
  memoryAllocatable: number
  memoryRequested: number
  podsByNode: Record<string, number>
}

export const clusterApi = {
  overview: () => api.get<ClusterOverview>('/cluster/overview'),
  nodes: () => api.get<NodeView[]>('/cluster/nodes'),
  node: (name: string) => api.get<NodeView>(`/cluster/nodes/${name}`),
  events: (namespace?: string, limit = 200) =>
    api.get<EventView[]>('/cluster/events', { namespace, limit }),
  setSchedulable: (name: string, schedulable: boolean) =>
    api.put<void>(`/cluster/nodes/${name}/scheduling`, { schedulable }),
  /** 覆盖节点自定义标签（整组替换，不在其中的会被删除）。 */
  replaceLabels: (name: string, labels: Record<string, string>) =>
    api.put<void>(`/cluster/nodes/${name}/labels`, labels),
}
