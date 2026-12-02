import { useQuery } from '@tanstack/react-query'
import { PageHeader, Panel, Stat, StatusDot } from '@/components/ui'
import { formatNumber } from '@/lib/format'
import { clusterApi } from './api'

/**
 * 集群概览页。
 *
 * <p>数据来自两个接口：{@code /cluster/overview} 给汇总，{@code /cluster/nodes} 给节点明细。
 * 两者都按 20 秒轮询——集群状态变化不需要秒级感知，过短的间隔只会给
 * API Server 增加无谓压力。</p>
 *
 * @author lyra-cloud
 */
export default function ClusterOverviewPage() {
  const overview = useQuery({
    queryKey: ['cluster', 'overview'],
    queryFn: clusterApi.overview,
    refetchInterval: 20_000,
  })
  const nodes = useQuery({
    queryKey: ['cluster', 'nodes'],
    queryFn: clusterApi.nodes,
    refetchInterval: 20_000,
  })

  const data = overview.data
  const cpuPercent = data && data.cpuAllocatable > 0
    ? (data.cpuRequested / data.cpuAllocatable) * 100
    : 0
  const memoryPercent = data && data.memoryAllocatable > 0
    ? (data.memoryRequested / data.memoryAllocatable) * 100
    : 0

  return (
    <div className="p-5">
      <PageHeader
        title="集群概览"
        description="节点、容器与资源请求的实时汇总"
        actions={
          <div className="mono flex items-center gap-1.5 text-[11px] text-mute">
            <StatusDot tone={data && data.nodeReady === data.nodeTotal ? 'ok' : 'warn'} />
            {overview.isFetching ? '刷新中' : '20s 自动刷新'}
          </div>
        }
      />

      <div className="mt-4 grid grid-cols-2 gap-px bg-line lg:grid-cols-4">
        <Stat
          className="bg-paper"
          label="节点"
          value={`${data?.nodeReady ?? 0}/${data?.nodeTotal ?? 0}`}
          hint="就绪 / 总数"
        />
        <Stat
          className="bg-paper"
          label="容器实例"
          value={formatNumber(data?.podRunning ?? 0)}
          hint={`共 ${data?.podTotal ?? 0} 个，异常 ${(data?.podFailed ?? 0) + (data?.podPending ?? 0)} 个`}
        />
        <Stat
          className="bg-paper"
          label="CPU 请求"
          value={cpuPercent.toFixed(0)}
          unit="%"
          accent={cpuPercent > 85}
          hint={`${((data?.cpuRequested ?? 0) / 1000).toFixed(1)} / ${((data?.cpuAllocatable ?? 0) / 1000).toFixed(1)} 核`}
        />
        <Stat
          className="bg-paper"
          label="内存请求"
          value={memoryPercent.toFixed(0)}
          unit="%"
          accent={memoryPercent > 85}
          hint={`${((data?.memoryRequested ?? 0) / 1024 ** 3).toFixed(1)} / ${((data?.memoryAllocatable ?? 0) / 1024 ** 3).toFixed(1)} GiB`}
        />
      </div>

      <Panel title="节点状态" className="mt-4" bodyClassName="p-0">
        {nodes.isError ? (
          <div className="p-4 text-[13px] text-signal">无法读取节点列表，请检查集群连接</div>
        ) : (
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-line text-left text-[11px] uppercase tracking-wider text-mute">
                <th className="px-4 py-2.5 font-medium">节点</th>
                <th className="px-4 py-2.5 font-medium">状态</th>
                <th className="px-4 py-2.5 font-medium">角色</th>
                <th className="px-4 py-2.5 font-medium">内网 IP</th>
                <th className="px-4 py-2.5 text-right font-medium">CPU</th>
                <th className="px-4 py-2.5 text-right font-medium">内存</th>
                <th className="px-4 py-2.5 text-right font-medium">容器</th>
              </tr>
            </thead>
            <tbody>
              {(nodes.data ?? []).map((node) => (
                <tr key={node.name} className="border-b border-line/60 last:border-0 hover:bg-paper-2">
                  <td className="px-4 py-2.5">
                    <div className="mono text-ink">{node.name}</div>
                    <div className="mono text-[11px] text-mute">{node.kubeletVersion}</div>
                  </td>
                  <td className="px-4 py-2.5">
                    <span className="inline-flex items-center gap-1.5">
                      <StatusDot tone={node.ready ? 'ok' : 'bad'} />
                      {node.ready ? '就绪' : '异常'}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-ink-3">{node.roles.join(', ')}</td>
                  <td className="mono px-4 py-2.5 text-ink-3">{node.internalIp || '—'}</td>
                  <td className="num px-4 py-2.5 text-right">{(node.cpuMilli / 1000).toFixed(1)} 核</td>
                  <td className="num px-4 py-2.5 text-right">{(node.memoryMiB / 1024).toFixed(1)} GiB</td>
                  <td className="num px-4 py-2.5 text-right">
                    {node.podCount}/{node.podCapacity}
                  </td>
                </tr>
              ))}
              {(nodes.data ?? []).length === 0 && !nodes.isLoading && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-[13px] text-mute">
                    暂无节点
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </Panel>
    </div>
  )
}
