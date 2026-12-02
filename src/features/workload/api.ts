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

export interface CreateServiceInput {
  name: string
  displayName?: string
  image: string
  replicas: number
  type: 'CLUSTER_IP' | 'NODE_PORT'
  ports: Array<{ containerPort: number; servicePort?: number; protocol?: string }>
}

export const workloadApi = {
  services: (keyword?: string) =>
    api.get<ServiceSummary[]>('/workloads/services', { keyword }),
  service: (name: string) => api.get<ServiceDetail>(`/workloads/services/${name}`),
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
  podLogs: (namespace: string, pod: string, container?: string, tailLines = 300) =>
    api.get<{ content: string }>(`/workloads/pods/${namespace}/${pod}/logs`, { container, tailLines }),
}
