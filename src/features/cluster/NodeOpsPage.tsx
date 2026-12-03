import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Lock, Pencil, RefreshCw, Tags, Unlock } from 'lucide-react'
import { Button, EmptyState, Modal, PageHeader, Panel, StatusDot } from '@/components/ui'
import { errorMessage } from '@/shared/api/http'
import { clusterApi, type NodeView } from './api'

/**
 * 节点运维：调度开关与自定义标签。
 *
 * <p><b>为什么单独一页</b>：这两个都是「直接改集群」的写操作，
 * 混在节点列表的行内按钮里太容易误点——封锁节点的后果是新的 Pod 不再调度上去，
 * 而它看起来只是个不起眼的开关。单独一页 + 二次确认，划出一点心理距离。</p>
 *
 * <p><b>标签整组替换</b>：Kubernetes 的标签是 map，逐条增删要多次请求且中间状态不一致；
 * 一次 PUT 覆盖整组，界面上编辑一个多行文本即可。</p>
 *
 * @author lyra-cloud
 */
export default function NodeOpsPage() {
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState<NodeView | null>(null)
  const [text, setText] = useState('')
  const [message, setMessage] = useState('')

  const nodes = useQuery({
    queryKey: ['cluster', 'nodes'],
    queryFn: () => clusterApi.nodes(),
    refetchInterval: 30_000,
  })

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['cluster'] })

  const toggleScheduling = useMutation({
    mutationFn: (input: { name: string; schedulable: boolean }) =>
      clusterApi.setSchedulable(input.name, input.schedulable),
    onSuccess: refresh,
    onError: (error) => setMessage(errorMessage(error)),
  })

  const saveLabels = useMutation({
    mutationFn: (input: { name: string; labels: Record<string, string> }) =>
      clusterApi.replaceLabels(input.name, input.labels),
    onSuccess: () => {
      setEditing(null)
      refresh()
    },
    onError: (error) => setMessage(errorMessage(error)),
  })

  const openEditor = (node: NodeView) => {
    setMessage('')
    setEditing(node)
    // 只回填用户标签：节点上通常带一堆 kubernetes.io/* 系统标签，
    // 全部塞进编辑框的话，保存时会被校验拦住，用户还得逐行删掉
    setText(
      Object.entries(node.labels ?? {})
        .filter(([key]) => !isSystemLabel(key))
        .map(([key, value]) => `${key}=${value}`)
        .join('\n'),
    )
  }

  const submitLabels = () => {
    if (!editing) return
    const parsed = parseLabels(text)
    if (parsed.error) {
      setMessage(parsed.error)
      return
    }
    setMessage('')
    saveLabels.mutate({ name: editing.name, labels: parsed.labels })
  }

  const list = nodes.data ?? []

  return (
    <div className="p-5">
      <PageHeader
        title="节点运维"
        description="封锁/解封调度与自定义标签；这两项直接改动集群，请谨慎操作"
        actions={
          <Button size="sm" onClick={() => nodes.refetch()} loading={nodes.isFetching}>
            <RefreshCw size={13} /> 刷新
          </Button>
        }
      />

      {message && (
        <div className="mt-3 border border-[#7a3b3b] bg-[#2a1414] px-3 py-2 text-[12px] text-[#e08b8b]">
          {message}
        </div>
      )}

      <Panel className="mt-4" bodyClassName="p-0">
        {list.length === 0 && !nodes.isLoading ? (
          <EmptyState icon={<Tags size={20} strokeWidth={1.2} />} title="没有节点" />
        ) : (
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-line text-left text-[11px] uppercase tracking-wider text-mute">
                <th className="px-4 py-2.5 font-medium">节点</th>
                <th className="px-4 py-2.5 font-medium">调度</th>
                <th className="px-4 py-2.5 font-medium">标签</th>
                <th className="px-4 py-2.5 text-right font-medium">操作</th>
              </tr>
            </thead>
            <tbody>
              {list.map((node) => (
                <tr key={node.name} className="border-b border-line/60 last:border-0 align-top">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      <StatusDot tone={node.ready ? 'ok' : 'bad'} />
                      <span className="mono text-ink">{node.name}</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-mute">
                      {node.roles.join(', ') || 'worker'} · {node.internalIp}
                    </div>
                  </td>

                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1.5 text-[12px]">
                      <StatusDot tone={node.unschedulable ? 'warn' : 'ok'} />
                      {node.unschedulable ? '已封锁' : '可调度'}
                    </span>
                  </td>

                  <td className="px-4 py-3">
                    <div className="flex max-w-[520px] flex-wrap items-center gap-1">
                      {userLabels(node).length === 0 ? (
                        <span className="text-[12px] text-mute">无自定义标签</span>
                      ) : (
                        userLabels(node).map(([key, value]) => (
                          <span
                            key={key}
                            className="mono border border-line bg-paper-3 px-1.5 py-0.5 text-[11px] text-ink-3"
                            title={`${key}=${value}`}
                          >
                            {key}
                            {value ? `=${value}` : ''}
                          </span>
                        ))
                      )}
                      {systemLabelCount(node) > 0 && (
                        <span
                          className="text-[11px] text-mute"
                          title={Object.entries(node.labels ?? {})
                            .filter(([key]) => isSystemLabel(key))
                            .map(([key, value]) => `${key}=${value}`)
                            .join('\n')}
                        >
                          系统标签 {systemLabelCount(node)} 个
                        </span>
                      )}
                    </div>
                  </td>

                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          const next = !node.unschedulable
                          const tip = next
                            ? `封锁 ${node.name}？\n\n封锁后新的 Pod 不会再调度到该节点，已有 Pod 不受影响。`
                            : `解封 ${node.name}？\n\n解封后新的 Pod 可以重新调度到该节点。`
                          if (window.confirm(tip)) {
                            setMessage('')
                            toggleScheduling.mutate({ name: node.name, schedulable: !next })
                          }
                        }}
                      >
                        {node.unschedulable ? <Unlock size={12} /> : <Lock size={12} />}
                        {node.unschedulable ? '解封' : '封锁'}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => openEditor(node)}>
                        <Pencil size={12} /> 标签
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>

      <Modal
        open={!!editing}
        onOpenChange={(open) => !open && setEditing(null)}
        title={editing ? `${editing.name} · 自定义标签` : ''}
        description="每行一个 key=value；整组覆盖，未列出的标签会被删除"
        width={640}
        footer={
          <div className="flex justify-end gap-2">
            <Button size="sm" onClick={() => setEditing(null)}>
              取消
            </Button>
            <Button size="sm" variant="primary" loading={saveLabels.isPending} onClick={submitLabels}>
              保存
            </Button>
          </div>
        }
      >
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          spellCheck={false}
          rows={12}
          className="mono w-full resize-y border border-line bg-paper-3 px-2.5 py-2 text-[12px] leading-relaxed text-ink outline-none focus:border-line-strong"
          placeholder={'disk=ssd\ntopology.kubernetes.io/zone=az-1'}
        />
        <p className="mt-2 text-[11px] leading-relaxed text-mute">
          含 <span className="mono">kubernetes.io/</span> 的键都属于系统保留域
          （{<span className="mono">node-role</span>}、
          {<span className="mono">beta</span>}、{<span className="mono">topology</span>} 等前缀），
          平台不允许修改，也不在编辑框里显示。
        </p>
      </Modal>
    </div>
  )
}

/**
 * 系统标签判定。
 *
 * <p>不能只判 {@code kubernetes.io/} 开头：实际标签形如
 * {@code node-role.kubernetes.io/control-plane}、{@code beta.kubernetes.io/arch}、
 * {@code topology.kubernetes.io/zone}，前缀各不相同但都属于 Kubernetes 保留域。
 * 用「包含」判断才能把它们全部识别出来。</p>
 */
function isSystemLabel(key: string) {
  return key.includes('kubernetes.io/')
}

function userLabels(node: NodeView) {
  return Object.entries(node.labels ?? {}).filter(([key]) => !isSystemLabel(key))
}

function systemLabelCount(node: NodeView) {
  return Object.keys(node.labels ?? {}).filter(isSystemLabel).length
}

/**
 * 解析标签文本。
 *
 * <p>空行与 # 注释跳过；格式不对直接返回错误而不是「跳过这一行」——
 * 静默丢标签会让用户以为保存成功。</p>
 */
function parseLabels(text: string): { labels: Record<string, string>; error?: string } {
  const labels: Record<string, string> = {}
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const index = line.indexOf('=')
    if (index <= 0) {
      return { labels, error: `格式应为 key=value：${line}` }
    }
    const key = line.slice(0, index).trim()
    const value = line.slice(index + 1).trim()
    if (isSystemLabel(key)) {
      return { labels, error: `不允许修改系统标签：${key}` }
    }
    if (key.length > 253) {
      return { labels, error: `标签键过长：${key}` }
    }
    if (value.length > 63) {
      return { labels, error: `标签值过长：${key}` }
    }
    labels[key] = value
  }
  return { labels }
}
