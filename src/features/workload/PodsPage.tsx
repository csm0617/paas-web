import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Box, RefreshCw, ScrollText } from 'lucide-react'
import { Button, Drawer, EmptyState, Input, PageHeader, Panel, StatusDot } from '@/components/ui'
import { formatDate } from '@/lib/format'
import { errorMessage } from '@/shared/api/http'
import { workloadApi, type PodView } from './api'

/**
 * 容器实例页。
 *
 * <p>列表 15 秒轮询，比服务页更频繁：Pod 是排障时最常盯的对象，
 * 重启与状态翻转需要尽快反映。日志用抽屉按需拉取最近 300 行，
 * 持续跟踪留给 WebSocket，避免浏览器为了看日志反复轮询整段文本。</p>
 *
 * @author lyra-cloud
 */
export default function PodsPage() {
  const [service, setService] = useState('')
  const [keyword, setKeyword] = useState('')
  const [logPod, setLogPod] = useState<PodView | null>(null)

  const pods = useQuery({
    queryKey: ['workload', 'pods', service, keyword],
    queryFn: () => workloadApi.pods({ service: service || undefined, keyword: keyword || undefined }),
    refetchInterval: 15_000,
  })

  const logs = useQuery({
    queryKey: ['workload', 'pod-logs', logPod?.namespace, logPod?.name],
    queryFn: () => workloadApi.podLogs(logPod!.namespace, logPod!.name, undefined, 300),
    enabled: !!logPod,
  })

  return (
    <div className="p-5">
      <PageHeader
        title="容器实例"
        description="服务下的 Pod 运行状态、重启次数与实时日志"
        actions={
          <div className="flex items-center gap-2">
            <Input
              value={service}
              onChange={(event) => setService(event.target.value)}
              placeholder="按服务过滤"
              className="h-[30px] w-[150px]"
            />
            <Input
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="搜索 Pod"
              className="h-[30px] w-[150px]"
            />
            <Button size="sm" onClick={() => pods.refetch()} loading={pods.isFetching}>
              <RefreshCw size={13} /> 刷新
            </Button>
          </div>
        }
      />

      {pods.isError && (
        <div className="mt-3 border border-[#7a3b3b] bg-[#2a1414] px-3 py-2 text-[12px] text-[#e08b8b]">
          {errorMessage(pods.error)}
        </div>
      )}

      <Panel className="mt-4" bodyClassName="p-0">
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-line text-left text-[11px] uppercase tracking-wider text-mute">
              <th className="px-4 py-2.5 font-medium">Pod</th>
              <th className="px-4 py-2.5 font-medium">状态</th>
              <th className="px-4 py-2.5 font-medium">节点</th>
              <th className="px-4 py-2.5 font-medium">Pod IP</th>
              <th className="px-4 py-2.5 text-right font-medium">重启</th>
              <th className="px-4 py-2.5 font-medium">创建时间</th>
              <th className="px-4 py-2.5 text-right font-medium">操作</th>
            </tr>
          </thead>
          <tbody>
            {(pods.data ?? []).map((pod) => (
              <tr key={pod.name} className="border-b border-line/60 last:border-0 hover:bg-paper-2">
                <td className="mono max-w-[360px] truncate px-4 py-2.5" title={pod.name}>
                  {pod.name}
                </td>
                <td className="px-4 py-2.5">
                  <span className="inline-flex items-center gap-1.5">
                    <StatusDot tone={pod.ready ? 'ok' : pod.phase === 'Pending' ? 'warn' : 'bad'} />
                    {pod.phase}
                    {pod.deletionTimestamp && <span className="text-[11px] text-mute">终止中</span>}
                  </span>
                </td>
                <td className="mono px-4 py-2.5 text-ink-3">{pod.nodeName || '—'}</td>
                <td className="mono px-4 py-2.5 text-ink-3">{pod.podIp || '—'}</td>
                <td className="num px-4 py-2.5 text-right">{pod.restartCount}</td>
                <td className="mono px-4 py-2.5 text-[12px] text-mute">{formatDate(pod.createdAt)}</td>
                <td className="px-4 py-2.5 text-right">
                  <Button size="sm" variant="ghost" onClick={() => setLogPod(pod)}>
                    <ScrollText size={13} /> 日志
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {(pods.data ?? []).length === 0 && !pods.isLoading && (
          <EmptyState
            icon={<Box size={20} strokeWidth={1.2} />}
            title="暂无容器实例"
            description="先创建服务，或检查过滤条件"
          />
        )}
      </Panel>

      <Drawer
        open={!!logPod}
        onOpenChange={(open) => !open && setLogPod(null)}
        title={logPod?.name || ''}
        kicker="容器日志 · 最近 300 行"
        width={860}
      >
        {logs.isLoading && <div className="text-[13px] text-mute">正在读取日志…</div>}
        {logs.isError && <div className="text-[13px] text-signal">{errorMessage(logs.error)}</div>}
        {logs.data && (
          <pre className="mono max-h-[70vh] overflow-auto whitespace-pre-wrap break-all border border-line bg-[#071722] p-3 text-[12px] leading-relaxed text-[#c7dbe8]">
            {logs.data.content || '（暂无日志输出）'}
          </pre>
        )}
      </Drawer>
    </div>
  )
}
