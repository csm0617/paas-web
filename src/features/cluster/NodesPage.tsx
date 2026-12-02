import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Button, Drawer, EmptyState, PageHeader, Panel, StatusDot } from '@/components/ui'
import { formatDate } from '@/lib/format'
import { errorMessage } from '@/shared/api/http'
import { clusterApi, type NodeView } from './api'

/**
 * 节点管理页。
 *
 * <p>当前提供只读视图与节点详情抽屉。标签编辑与调度开关属于写操作，
 * 需要「先读再做乐观并发控制」，放在下一批实现——先把读链路跑通，
 * 避免写接口在没验证的情况下直接操作集群。</p>
 *
 * @author lyra-cloud
 */
export default function NodesPage() {
  const [selected, setSelected] = useState<NodeView | null>(null)
  const queryClient = useQueryClient()
  const nodes = useQuery({
    queryKey: ['cluster', 'nodes'],
    queryFn: clusterApi.nodes,
    refetchInterval: 20_000,
  })

  const scheduling = useMutation({
    mutationFn: (input: { name: string; schedulable: boolean }) =>
      clusterApi.setSchedulable(input.name, input.schedulable),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['cluster', 'nodes'] }),
  })

  return (
    <div className="p-5">
      <PageHeader
        title="节点管理"
        description="集群节点容量、调度状态与标签"
        actions={
          <Button size="sm" onClick={() => nodes.refetch()} loading={nodes.isFetching}>
            刷新
          </Button>
        }
      />

      <Panel className="mt-4" bodyClassName="p-0">
        {nodes.isError ? (
          <div className="p-4 text-[13px] text-signal">{errorMessage(nodes.error)}</div>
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
                <th className="px-4 py-2.5 text-right font-medium">操作</th>
              </tr>
            </thead>
            <tbody>
              {(nodes.data ?? []).map((node) => (
                <tr key={node.name} className="border-b border-line/60 last:border-0 hover:bg-paper-2">
                  <td className="mono px-4 py-2.5">{node.name}</td>
                  <td className="px-4 py-2.5">
                    <span className="inline-flex items-center gap-1.5">
                      <StatusDot tone={node.ready ? 'ok' : 'bad'} />
                      {node.ready ? '就绪' : '异常'}
                      {node.unschedulable && <span className="ml-1 text-[11px] text-mute">已封锁</span>}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-ink-3">{node.roles.join(', ')}</td>
                  <td className="mono px-4 py-2.5 text-ink-3">{node.internalIp || '—'}</td>
                  <td className="num px-4 py-2.5 text-right">{(node.cpuMilli / 1000).toFixed(1)} 核</td>
                  <td className="num px-4 py-2.5 text-right">{(node.memoryMiB / 1024).toFixed(1)} GiB</td>
                  <td className="num px-4 py-2.5 text-right">
                    {node.podCount}/{node.podCapacity}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <div className="flex justify-end gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        loading={scheduling.isPending}
                        onClick={() =>
                          scheduling.mutate({ name: node.name, schedulable: node.unschedulable })
                        }
                      >
                        {node.unschedulable ? '解除封锁' : '封锁调度'}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setSelected(node)}>
                        详情
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {(nodes.data ?? []).length === 0 && !nodes.isLoading && !nodes.isError && (
          <EmptyState title="暂无节点" description="集群尚未注册任何节点" />
        )}
      </Panel>

      <Drawer
        open={!!selected}
        onOpenChange={(open) => !open && setSelected(null)}
        title={selected?.name || ''}
        width={520}
      >
        {selected && (
          <div className="space-y-4 text-[13px]">
            <Row label="状态" value={selected.ready ? '就绪' : '异常'} />
            <Row label="角色" value={selected.roles.join(', ')} />
            <Row label="内网 IP" value={selected.internalIp || '—'} />
            <Row label="kubelet" value={selected.kubeletVersion} />
            <Row label="CPU 可分配" value={`${(selected.cpuMilli / 1000).toFixed(2)} 核`} />
            <Row label="内存可分配" value={`${(selected.memoryMiB / 1024).toFixed(2)} GiB`} />
            <Row label="容器容量" value={`${selected.podCount} / ${selected.podCapacity}`} />
            <Row label="加入时间" value={formatDate(selected.createdAt)} />
            <div>
              <div className="label mb-2">标签</div>
              <div className="mono space-y-1 border border-line bg-paper-2 p-3 text-[12px]">
                {Object.entries(selected.labels).map(([key, value]) => (
                  <div key={key} className="flex justify-between gap-4">
                    <span className="text-mute">{key}</span>
                    <span className="truncate text-ink-3">{value || '—'}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between border-b border-line/60 pb-2">
      <span className="text-mute">{label}</span>
      <span className="mono text-ink">{value}</span>
    </div>
  )
}
