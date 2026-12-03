import { api } from '@/shared/api/http'

/**
 * 框架服务接口（对应后端 {@code /framework/services}）。
 *
 * <p>「框架服务」= 平台自身组件 + 中间件。与工作负载的区别在于：这里是只读的，
 * 组件的部署与升级由平台自身的发布流程负责，控制台只负责如实反映状态。</p>
 */

export type FrameworkStatus = 'RUNNING' | 'DEGRADED' | 'STOPPED' | 'MISSING'

export interface FrameworkPod {
  name: string
  phase: string | null
  ready: boolean
  node: string | null
  restarts: number
}

export interface FrameworkComponent {
  key: string
  name: string
  category: string
  kind: string
  namespace: string
  resource: string
  image: string | null
  version: string | null
  replicas: number
  readyReplicas: number
  status: FrameworkStatus
  clusterIp: string | null
  ports: number[]
  createdAt: string | null
  pods: FrameworkPod[]
}

export const frameworkApi = {
  list: () => api.get<FrameworkComponent[]>('/framework/services'),
  /** 滚动重启：改工作负载模板的重启注解，由控制器逐副本替换。 */
  restart: (key: string) => api.post<void>(`/framework/services/${key}/restart`),
}
