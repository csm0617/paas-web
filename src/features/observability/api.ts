import { api } from '@/shared/api/http'

/**
 * 监控接口（对应后端 {@code /observability}）。
 *
 * <p>指标字段可能为 {@code null}：表示该指标在当前环境不存在，
 * 前端必须显示「—」而不是 0。</p>
 */

export interface ClusterMetrics {
  cpuUsagePercent: number | null
  memoryUsagePercent: number | null
  runningPods: number | null
  totalRestarts: number | null
  upTargets: number | null
  totalTargets: number | null
}

export interface AlertView {
  name: string
  state: string
  severity: string
  summary: string
  activeAt: string
  value: string
}

export interface Sample {
  timestamp: number
  value: number
}

export interface Series {
  labels: Record<string, string>
  points: Sample[]
}

export interface QueryResult {
  series: Series[]
}

export const observabilityApi = {
  metrics: () => api.get<ClusterMetrics>('/observability/metrics'),
  alerts: () => api.get<AlertView[]>('/observability/alerts'),
  query: (expression: string) => api.get<QueryResult>('/observability/query', { expression }),
  queryRange: (expression: string, step = 60) =>
    api.get<QueryResult>('/observability/query-range', { expression, step }),
}
