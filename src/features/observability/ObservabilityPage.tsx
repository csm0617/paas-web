import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Activity, RefreshCw, Search } from 'lucide-react'
import { Button, EmptyState, Input, PageHeader, Panel, Stat, StatusDot } from '@/components/ui'
import { formatDate } from '@/lib/format'
import { errorMessage } from '@/shared/api/http'
import { observabilityApi } from './api'

/**
 * 监控告警页。
 *
 * <p>三块内容：集群指标卡、告警列表、PromQL 即时查询。
 * 指标缺失时显示「—」，不显示 0——未部署 node-exporter 的环境里把 CPU 显示成 0%
 * 会让人误以为资源空闲。</p>
 *
 * @author lyra-cloud
 */
export default function ObservabilityPage() {
  const [expression, setExpression] = useState('up')
  const [submitted, setSubmitted] = useState('up')

  const metrics = useQuery({
    queryKey: ['observability', 'metrics'],
    queryFn: observabilityApi.metrics,
    refetchInterval: 30_000,
  })
  const alerts = useQuery({
    queryKey: ['observability', 'alerts'],
    queryFn: observabilityApi.alerts,
    refetchInterval: 30_000,
  })
  const query = useQuery({
    queryKey: ['observability', 'query', submitted],
    queryFn: () => observabilityApi.query(submitted),
    enabled: !!submitted,
  })

  const data = metrics.data
  const percent = (value: number | null, digits = 1) =>
    value === null || value === undefined ? '—' : `${value.toFixed(digits)}%`
  const count = (value: number | null) =>
    value === null || value === undefined ? '—' : Math.round(value).toString()

  return (
    <div className="p-5">
      <PageHeader
        title="监控告警"
        description="集群资源使用率、采集目标与告警状态"
        actions={
          <Button size="sm" onClick={() => metrics.refetch()} loading={metrics.isFetching}>
            <RefreshCw size={13} /> 刷新
          </Button>
        }
      />

      {metrics.isError && (
        <div className="mt-3 border border-[#7a3b3b] bg-[#2a1414] px-3 py-2 text-[12px] text-[#e08b8b]">
          {errorMessage(metrics.error)}
        </div>
      )}

      <div className="mt-4 grid grid-cols-2 gap-px bg-line lg:grid-cols-4">
        <Stat className="bg-paper" label="CPU 使用率" value={percent(data?.cpuUsagePercent ?? null)} accent={(data?.cpuUsagePercent ?? 0) > 85} />
        <Stat className="bg-paper" label="内存使用率" value={percent(data?.memoryUsagePercent ?? null)} accent={(data?.memoryUsagePercent ?? 0) > 85} />
        <Stat className="bg-paper" label="运行中容器" value={count(data?.runningPods ?? null)} hint={`累计重启 ${count(data?.totalRestarts ?? null)} 次`} />
        <Stat className="bg-paper" label="采集目标" value={`${count(data?.upTargets ?? null)}/${count(data?.totalTargets ?? null)}`} hint="up / 总数" />
      </div>

      <Panel title="当前告警" className="mt-4" bodyClassName="p-0">
        {(alerts.data ?? []).length === 0 ? (
          <EmptyState
            icon={<Activity size={20} strokeWidth={1.2} />}
            title="没有活动告警"
            description="Prometheus 告警规则未触发"
          />
        ) : (
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-line text-left text-[11px] uppercase tracking-wider text-mute">
                <th className="px-4 py-2.5 font-medium">告警</th>
                <th className="px-4 py-2.5 font-medium">级别</th>
                <th className="px-4 py-2.5 font-medium">状态</th>
                <th className="px-4 py-2.5 font-medium">摘要</th>
                <th className="px-4 py-2.5 font-medium">触发时间</th>
              </tr>
            </thead>
            <tbody>
              {(alerts.data ?? []).map((alert) => (
                <tr key={`${alert.name}-${alert.activeAt}`} className="border-b border-line/60 last:border-0">
                  <td className="mono px-4 py-2.5 text-ink">{alert.name}</td>
                  <td className="px-4 py-2.5 text-ink-3">{alert.severity}</td>
                  <td className="px-4 py-2.5">
                    <span className="inline-flex items-center gap-1.5">
                      <StatusDot tone={alert.state === 'firing' ? 'bad' : 'warn'} />
                      {alert.state}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-ink-3">{alert.summary || '—'}</td>
                  <td className="mono px-4 py-2.5 text-[12px] text-mute">{formatDate(alert.activeAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>

      <Panel title="指标查询" className="mt-4">
        <div className="flex items-center gap-2">
          <Input
            value={expression}
            onChange={(event) => setExpression(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') setSubmitted(expression)
            }}
            placeholder="PromQL，例如 sum(rate(node_cpu_seconds_total[5m]))"
            className="h-[30px] flex-1"
          />
          <Button size="sm" variant="primary" onClick={() => setSubmitted(expression)} loading={query.isFetching}>
            <Search size={13} /> 查询
          </Button>
        </div>

        {query.isError && (
          <div className="mt-3 border border-[#7a3b3b] bg-[#2a1414] px-3 py-2 text-[12px] text-[#e08b8b]">
            {errorMessage(query.error)}
          </div>
        )}

        {query.data && (
          <div className="mt-3 overflow-auto border border-line">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="border-b border-line text-left text-[11px] uppercase tracking-wider text-mute">
                  <th className="px-3 py-2 font-medium">标签</th>
                  <th className="px-3 py-2 text-right font-medium">值</th>
                </tr>
              </thead>
              <tbody>
                {query.data.series.map((item, index) => (
                  <tr key={index} className="border-b border-line/60 last:border-0">
                    <td className="mono px-3 py-2 text-ink-3">
                      {Object.entries(item.labels)
                        .map(([key, value]) => `${key}="${value}"`)
                        .join(', ') || '—'}
                    </td>
                    <td className="num px-3 py-2 text-right text-ink">
                      {item.points.at(-1)?.value ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {query.data.series.length === 0 && (
              <div className="px-3 py-8 text-center text-[12px] text-mute">没有匹配的序列</div>
            )}
          </div>
        )}
      </Panel>
    </div>
  )
}
