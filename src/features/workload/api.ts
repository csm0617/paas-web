import { api } from '@/shared/api/http'

/**
 * 工作负载接口。
 *
 * <p>对应后端 {@code /workloads/**}。服务是「Deployment + Service」的组合资源，
 * 平台用一次请求完成创建，变更走统一的 {@code /mutations} 入口。</p>
 */

export interface ServicePort {
  name: string
  containerPort: number
  servicePort: number
  nodePort: number
  protocol: string
}

export interface ServiceEnv {
  name: string
  value: string
}

export interface ServiceQuota {
  cpuRequestMilli: number
  memoryRequestMiB: number
  cpuLimitMilli: number
  memoryLimitMiB: number
}

export type ServiceState = 'RUNNING' | 'STOPPED' | 'DEGRADED' | 'FAILED' | 'UNKNOWN'

export interface ServiceSummary {
  name: string
  namespace: string
  displayName: string
  image: string
  replicas: number
  readyReplicas: number
  state: ServiceState
  type: string
  ports: ServicePort[]
  createdAt: string | null
  updatedAt: string | null
  labels: Record<string, string>
}

export interface ServiceDetail extends ServiceSummary {
  env: ServiceEnv[]
  quota: ServiceQuota
  annotations: Record<string, string>
  clusterIp: string | null
  serviceAccount: string | null
}

export interface PodContainer {
  name: string
  image: string
  ready: boolean
  restartCount: number
  state: string
  reason: string | null
}

export interface PodView {
  name: string
  namespace: string
  nodeName: string
  phase: string
  podIp: string | null
  hostIp: string | null
  ready: boolean
  restartCount: number
  containers: PodContainer[]
  ownerKind: string | null
  ownerName: string | null
  createdAt: string | null
  deletionTimestamp: string | null
}

export interface ConfigMapView {
  name: string
  namespace: string
  data: Record<string, string>
  createdAt: string | null
  updatedAt: string | null
}

export interface AutoscalerView {
  name: string
  namespace: string
  targetService: string
  minReplicas: number
  maxReplicas: number
  cpuUtilization: number
  memoryUtilization: number
  currentReplicas: number
  desiredReplicas: number
  enabled: boolean
  createdAt: string | null
}

export interface AutoscalerInput {
  name: string
  targetService: string
  minReplicas: number
  maxReplicas: number
  cpuUtilization: number
  memoryUtilization: number
  enabled: boolean
}

export interface CreateServiceInput {
  name: string
  displayName?: string
  image: string
  replicas: number
  type: 'CLUSTER_IP' | 'NODE_PORT'
  ports: Array<{ containerPort: number; servicePort?: number; protocol?: string }>
}

/** 服务的变更记录（来自审计表，按 target 精确匹配）。 */
export interface ServiceChange {
  id: number
  actorName: string | null
  roleName: string | null
  module: string
  action: string
  target: string
  detail: Record<string, unknown>
  ip: string | null
  createdAt: string | null
}

export const workloadApi = {
  services: (keyword?: string) =>
    api.get<ServiceSummary[]>('/workloads/services', { keyword }),
  service: (name: string) => api.get<ServiceDetail>(`/workloads/services/${name}`),
  serviceChanges: (name: string, limit = 30) =>
    api.get<ServiceChange[]>(`/workloads/services/${name}/changes`, { limit }),
  create: (input: CreateServiceInput) => api.post<ServiceDetail>('/workloads/services', input),
  remove: (name: string) => api.del<void>(`/workloads/services/${name}`),
  scale: (name: string, replicas: number) =>
    api.post<ServiceDetail>(`/workloads/services/${name}/mutations`, { type: 'SCALE', replicas }),
  restart: (name: string) =>
    api.post<ServiceDetail>(`/workloads/services/${name}/mutations`, { type: 'RESTART' }),
  rollout: (name: string, image: string) =>
    api.post<ServiceDetail>(`/workloads/services/${name}/mutations`, { type: 'ROLLOUT', image }),
  pods: (params: { service?: string; node?: string; keyword?: string }) =>
    api.get<PodView[]>('/workloads/pods', params),
  podManifest: (namespace: string, pod: string) =>
    api.get<{ manifest: string }>(`/workloads/pods/${namespace}/${pod}/manifest`),
  podLogs: (namespace: string, pod: string, container?: string, tailLines = 300) =>
    api.get<{ content: string }>(`/workloads/pods/${namespace}/${pod}/logs`, { container, tailLines }),

  configMaps: (namespace?: string) =>
    api.get<ConfigMapView[]>('/workloads/config-maps', { namespace }),
  createConfigMap: (body: { name: string; data: Record<string, string> }, namespace?: string) =>
    api.post<ConfigMapView>('/workloads/config-maps', body, { namespace }),
  /** 整体替换：不在 data 里的键会被删除，所以编辑器用「整表保存」语义 */
  replaceConfigMap: (name: string, data: Record<string, string>, namespace?: string) =>
    api.put<ConfigMapView>(`/workloads/config-maps/${name}`, { name, data }, { namespace }),
  deleteConfigMap: (name: string, namespace?: string) =>
    api.del<void>(`/workloads/config-maps/${name}`, { namespace }),

  autoscalers: (namespace?: string) =>
    api.get<AutoscalerView[]>('/workloads/autoscalers', { namespace }),
  upsertAutoscaler: (body: AutoscalerInput, namespace?: string) =>
    api.post<AutoscalerView>('/workloads/autoscalers', body, { namespace }),
  deleteAutoscaler: (name: string, namespace?: string) =>
    api.del<void>(`/workloads/autoscalers/${name}`, { namespace }),
}
