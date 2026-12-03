import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Activity, RefreshCw } from 'lucide-react'
import { Button, EmptyState, Input, PageHeader, Panel, StatusDot } from '@/components/ui'
import { formatDate } from '@/lib/format'
import { errorMessage } from '@/shared/api/http'
import { clusterApi } from './api'

/**
 * 集群事件页。
 *
 * <p>排障入口：按最后发生时间倒序展示。Warning 与 Normal 用不同色点区分，
 * 但不做过滤开关——事件总量有限，先看全量再决定过滤是更常见的排障路径。</p>
 *
 * @author lyra-cloud
 */
export default function EventsPage() {
  const [namespace, setNamespace] = useState('')

  const events = useQuery({
    queryKey: ['cluster', 'events', namespace],
    queryFn: () => clusterApi.events(namespace || undefined),
    refetchInterval: 30_000,
  })

  return (
    <div className="p-5">
      <PageHeader
        title="集群事件"
        description="调度失败、镜像拉取失败、探针异常等都会出现在这里"
        actions={
          <div className="flex items-center gap-2">
            <Input
              value={namespace}
              onChange={(event) => setNamespace(event.target.value)}
              placeholder="命名空间（空为全部）"
              className="h-[30px] w-[190px]"
            />
            <Button size="sm" onClick={() => events.refetch()} loading={events.isFetching}>
              <RefreshCw size={13} /> 刷新
            </Button>
          </div>
        }
      />

      {events.isError && (
        <div className="mt-3 border border-[#7a3b3b] bg-[#2a1414] px-3 py-2 text-[12px] text-[#e08b8b]">
          {errorMessage(events.error)}
        </div>
      )}

      <Panel className="mt-4" bodyClassName="p-0">
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-line text-left text-[11px] uppercase tracking-wider text-mute">
              <th className="px-4 py-2.5 font-medium">类型</th>
              <th className="px-4 py-2.5 font-medium">原因</th>
              <th className="px-4 py-2.5 font-medium">对象</th>
              <th className="px-4 py-2.5 font-medium">描述</th>
              <th className="px-4 py-2.5 text-right font-medium">次数</th>
              <th className="px-4 py-2.5 font-medium">最后发生</th>
            </tr>
          </thead>
          <tbody>
            {(events.data ?? []).map((event, index) => (
              <tr key={`${event.name}-${event.reason}-${index}`} className="border-b border-line/60 last:border-0 hover:bg-paper-2">
                <td className="px-4 py-2.5">
                  <span className="inline-flex items-center gap-1.5">
                    <StatusDot tone={event.type === 'Warning' ? 'bad' : 'ok'} />
                    {event.type || 'Normal'}
                  </span>
                </td>
                <td className="mono px-4 py-2.5 text-ink-3">{event.reason}</td>
                <td className="px-4 py-2.5">
                  <div className="mono text-[12px] text-ink">{event.name || '—'}</div>
                  <div className="text-[11px] text-mute">
                    {event.kind}
                    {event.namespace ? ` · ${event.namespace}` : ''}
                  </div>
                </td>
                <td className="max-w-[460px] px-4 py-2.5 text-[12px] leading-relaxed text-ink-3">
                  {event.message || '—'}
                </td>
                <td className="num px-4 py-2.5 text-right">{event.count}</td>
                <td className="mono px-4 py-2.5 text-[12px] text-mute">{formatDate(event.lastSeen)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {(events.data ?? []).length === 0 && !events.isLoading && (
          <EmptyState
            icon={<Activity size={20} strokeWidth={1.2} />}
            title="暂无事件"
            description="集群最近没有产生事件，或已被 API Server 清理"
          />
        )}
      </Panel>
    </div>
  )
}
