import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Box, Container, Eye, EyeOff, RefreshCw } from 'lucide-react'
import { Badge, Button, Drawer, KV, SectionTitle, StatusDot } from '@/components/ui'
import { formatDate } from '@/lib/format'
import { errorMessage } from '@/shared/api/http'
import { workloadApi, type ServiceChange, type ServiceState } from './api'

/**
 * 服务详情抽屉。
 *
 * <p><b>为什么做成抽屉而不是新路由</b>：运维看详情是「列表 → 看一眼 → 回去」的节奏，
 * 新开页面会打断这个节奏（还要按返回）。详情内容也只服务于当前这一行。</p>
 *
 * <p><b>内容分层</b>：概览（我该关心的状态）→ 端口与配额（怎么访问、能用多少资源）
 * → 环境变量 → 容器实例（到底跑起来没有）。排障时通常从上往下看到第三层就有答案了。</p>
 *
 * <p><b>数据来源</b>：详情一次请求拿全，Pod 列表另查一次（它变化更快，
 * 需要独立轮询）。两者分开也便于「详情不变、Pod 在滚动」时只刷下半部分。</p>
 *
 * @author lyra-cloud
 */

const STATE_TONE: Record<ServiceState, 'ok' | 'warn' | 'bad' | 'idle'> = {
  RUNNING: 'ok',
  DEGRADED: 'warn',
  FAILED: 'bad',
  STOPPED: 'idle',
  UNKNOWN: 'idle',
}

const STATE_TEXT: Record<ServiceState, string> = {
  RUNNING: '运行中',
  DEGRADED: '更新中',
  FAILED: '异常',
  STOPPED: '已停止',
  UNKNOWN: '未知',
}

export function ServiceDetailDrawer({
  name,
  open,
  onOpenChange,
}: {
  name: string | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  // 看起来像口令的环境变量默认遮起来：控制台截图、录屏、投屏都会带出去
  const [revealed, setRevealed] = useState<Set<string>>(new Set())
  useEffect(() => setRevealed(new Set()), [name])

  const detail = useQuery({
    queryKey: ['workload', 'service', name],
    queryFn: () => workloadApi.service(name!),
    enabled: !!name && open,
  })

  const pods = useQuery({
    queryKey: ['workload', 'pods', 'by-service', name],
    queryFn: () => workloadApi.pods({ service: name! }),
    enabled: !!name && open,
    refetchInterval: 10_000,
  })

  // 变更历史单独查：它来自审计表，与集群状态无关，
  // 也没必要跟着 Pod 的 10s 轮询一起刷
  const changes = useQuery({
    queryKey: ['workload', 'service-changes', name],
    queryFn: () => workloadApi.serviceChanges(name!, 30),
    enabled: !!name && open,
  })

  const data = detail.data

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title={name || ''}
      kicker="服务详情"
      description={data ? `${data.namespace} · ${data.displayName || data.name}` : undefined}
      width={900}
      actions={
        <Button
          size="sm"
          variant="ghost"
          loading={detail.isFetching || pods.isFetching}
          onClick={() => {
            detail.refetch()
            pods.refetch()
          }}
        >
          <RefreshCw size={13} /> 刷新
        </Button>
      }
    >
      {detail.isError && (
        <div className="border border-[#7a3b3b] bg-[#2a1414] px-3 py-2 text-[12px] text-[#e08b8b]">
          {errorMessage(detail.error)}
        </div>
      )}

      {data && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <span className="inline-flex items-center gap-1.5 text-[13px] text-ink">
              <StatusDot tone={STATE_TONE[data.state]} pulse={data.state === 'DEGRADED'} />
              {STATE_TEXT[data.state]}
            </span>
            <span className="text-[13px] text-ink-3">
              副本 <span className="num text-ink">{data.readyReplicas}/{data.replicas}</span>
            </span>
            <Badge tone="info">{data.type === 'NodePort' ? '节点端口' : '集群内访问'}</Badge>
            {data.annotations?.['lyra.cloud/disabled'] === 'true' && <Badge tone="warn">已停用</Badge>}
          </div>

          <section>
            <SectionTitle>概览</SectionTitle>
            <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-2.5">
              <KV k="镜像" v={data.image} />
              <KV k="ClusterIP" v={data.clusterIp || '—'} />
              <KV k="服务账号" v={data.serviceAccount || 'default'} />
              <KV k="命名空间" v={data.namespace} />
              <KV k="创建时间" v={formatDate(data.createdAt)} />
              <KV k="更新时间" v={formatDate(data.updatedAt)} />
            </div>
          </section>

          <section>
            <SectionTitle>端口</SectionTitle>
            <div className="mt-2">
              {data.ports.length === 0 ? (
                <div className="text-[12px] text-mute">未暴露端口</div>
              ) : (
                <table className="w-full border-collapse text-[12px]">
                  <thead>
                    <tr className="border-b border-line text-left text-[11px] uppercase tracking-wider text-mute">
                      <th className="py-1.5 pr-3 font-medium">名称</th>
                      <th className="py-1.5 pr-3 font-medium">容器端口</th>
                      <th className="py-1.5 pr-3 font-medium">服务端口</th>
                      <th className="py-1.5 pr-3 font-medium">节点端口</th>
                      <th className="py-1.5 font-medium">协议</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.ports.map((port) => (
                      <tr key={`${port.name}-${port.containerPort}`} className="border-b border-line/50 last:border-0">
                        <td className="mono py-1.5 pr-3 text-ink">{port.name || '—'}</td>
                        <td className="num py-1.5 pr-3">{port.containerPort}</td>
                        <td className="num py-1.5 pr-3">{port.servicePort || '—'}</td>
                        <td className="num py-1.5 pr-3">{port.nodePort || '—'}</td>
                        <td className="py-1.5 text-ink-3">{port.protocol || 'TCP'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>

          <section>
            <SectionTitle>资源配额</SectionTitle>
            <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-2.5">
              <KV k="CPU 请求" v={formatCpu(data.quota?.cpuRequestMilli)} />
              <KV k="CPU 上限" v={formatCpu(data.quota?.cpuLimitMilli)} />
              <KV k="内存请求" v={formatMemory(data.quota?.memoryRequestMiB)} />
              <KV k="内存上限" v={formatMemory(data.quota?.memoryLimitMiB)} />
            </div>
          </section>

          <section>
            <SectionTitle>环境变量</SectionTitle>
            <div className="mt-2">
              {data.env.length === 0 ? (
                <div className="text-[12px] text-mute">未设置环境变量</div>
              ) : (
                <div className="max-h-[180px] overflow-auto border border-line bg-paper-3 px-2 py-1.5">
                  {data.env.map((item) => {
                    const secret = looksSecret(item.name)
                    const shown = !secret || revealed.has(item.name)
                    return (
                      <div key={item.name} className="mono flex items-center gap-2 py-0.5 text-[12px]">
                        <span className="w-[200px] flex-none truncate text-ink-3">{item.name}</span>
                        <span className="min-w-0 flex-1 truncate text-ink">
                          {shown ? item.value : '••••••••'}
                        </span>
                        {secret && (
                          <button
                            type="button"
                            className="flex-none text-[11px] text-mute transition-colors hover:text-signal"
                            title={shown ? '隐藏' : '显示明文'}
                            onClick={() =>
                              setRevealed((current) => {
                                const next = new Set(current)
                                next.has(item.name) ? next.delete(item.name) : next.add(item.name)
                                return next
                              })
                            }
                          >
                            {shown ? <EyeOff size={12} /> : <Eye size={12} />}
                          </button>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </section>

          <section>
            <SectionTitle extra={<span className="text-[11px] text-mute">{pods.data?.length ?? 0} 个</span>}>
              容器实例
            </SectionTitle>
            <div className="mt-2">
              {(pods.data ?? []).length === 0 ? (
                <div className="flex items-center gap-2 text-[12px] text-mute">
                  <Container size={13} />
                  {pods.isLoading ? '正在查询…' : '该服务当前没有运行中的 Pod'}
                </div>
              ) : (
                <table className="w-full border-collapse text-[12px]">
                  <thead>
                    <tr className="border-b border-line text-left text-[11px] uppercase tracking-wider text-mute">
                      <th className="py-1.5 pr-3 font-medium">Pod</th>
                      <th className="py-1.5 pr-3 font-medium">状态</th>
                      <th className="py-1.5 pr-3 font-medium">节点</th>
                      <th className="py-1.5 pr-3 text-right font-medium">重启</th>
                      <th className="py-1.5 font-medium">创建时间</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(pods.data ?? []).map((pod) => (
                      <tr key={pod.name} className="border-b border-line/50 last:border-0">
                        <td className="mono max-w-[280px] truncate py-1.5 pr-3 text-ink" title={pod.name}>
                          {pod.name}
                        </td>
                        <td className="py-1.5 pr-3">
                          <span className="inline-flex items-center gap-1.5">
                            <StatusDot tone={pod.ready ? 'ok' : pod.phase === 'Pending' ? 'warn' : 'bad'} />
                            {pod.phase}
                          </span>
                        </td>
                        <td className="mono py-1.5 pr-3 text-ink-3">{pod.nodeName || '—'}</td>
                        <td className="num py-1.5 pr-3 text-right">{pod.restartCount}</td>
                        <td className="mono py-1.5 text-mute">{formatDate(pod.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>

          {Object.keys(data.labels ?? {}).length > 0 && (
            <section>
              <SectionTitle>标签</SectionTitle>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {Object.entries(data.labels).map(([key, value]) => (
                  <span
                    key={key}
                    className="mono border border-line bg-paper-3 px-1.5 py-0.5 text-[11px] text-ink-3"
                  >
                    {key}={value}
                  </span>
                ))}
              </div>
            </section>
          )}

          <section>
            <SectionTitle>变更历史</SectionTitle>
            {changes.isLoading && (
              <div className="mt-2 text-[12px] text-mute">正在读取…</div>
            )}
            {changes.isError && (
              <div className="mt-2 text-[12px] text-[#e08b8b]">{errorMessage(changes.error)}</div>
            )}
            {changes.data && changes.data.length === 0 && (
              <div className="mt-2 text-[12px] text-mute">
                还没有通过平台做过的变更（集群上的手工改动不会出现在这里）
              </div>
            )}
            {changes.data && changes.data.length > 0 && (
              <div className="mt-2 overflow-x-auto border border-line">
                <table className="w-full border-collapse text-[12px]">
                  <thead>
                    <tr className="border-b border-line bg-paper-3 text-left text-[11px] uppercase tracking-wider text-mute">
                      <th className="px-3 py-1.5 font-medium">时间</th>
                      <th className="px-3 py-1.5 font-medium">动作</th>
                      <th className="px-3 py-1.5 font-medium">说明</th>
                      <th className="px-3 py-1.5 font-medium">操作人</th>
                    </tr>
                  </thead>
                  <tbody>
                    {changes.data.map((item) => (
                      <tr key={item.id} className="border-b border-line/60 last:border-0">
                        <td className="mono px-3 py-1.5 text-mute">{formatDate(item.createdAt)}</td>
                        <td className="px-3 py-1.5 text-ink">{actionText(item.action)}</td>
                        <td className="px-3 py-1.5 text-ink-3">{describeChange(item)}</td>
                        <td className="whitespace-nowrap px-3 py-1.5 text-ink-3">
                          {item.actorName || '—'}
                          {item.roleName && (
                            <span className="ml-1 text-[11px] text-mute">{item.roleName}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {detail.isLoading && (
        <div className="flex items-center gap-2 text-[12px] text-mute">
          <Box size={13} /> 正在读取服务详情…
        </div>
      )}
    </Drawer>
  )
}

const ACTION_TEXT: Record<string, string> = {
  CREATE: '创建',
  UPDATE: '更新',
  DELETE: '删除',
  SCALE: '扩缩容',
  ROLLOUT: '换镜像',
  RESTART: '重启',
  APPLY_MANIFEST: '应用 YAML',
}

function actionText(action: string) {
  return ACTION_TEXT[action] ?? action
}

/**
 * 把审计明细翻译成一句人话。
 *
 * <p>明细的字段名按动作各不相同（扩缩容是 from/to，换镜像是 fromImage/toImage），
 * 所以这里按动作分支；遇到未知动作退回「键=值」拼接，
 * 至少保证新动作上线后旧前端不会白屏。</p>
 */
function describeChange(change: ServiceChange) {
  const d = change.detail ?? {}
  switch (change.action) {
    case 'SCALE':
      return d.changed === false
        ? `副本 ${d.from} → ${d.to}（无变化）`
        : `副本 ${d.from} → ${d.to}`
    case 'ROLLOUT':
      return d.changed === false
        ? `镜像未变（${shortImage(d.toImage)}）`
        : `${shortImage(d.fromImage)} → ${shortImage(d.toImage)}`
    case 'RESTART':
      return '滚动重启'
    case 'CREATE':
      return `创建 · ${shortImage(d.image)} · ${d.replicas} 副本`
    case 'DELETE':
      return `删除（原有 ${d.replicas} 副本）`
    case 'APPLY_MANIFEST':
      return `应用 YAML · ${shortImage(d.image)}`
    default:
      return Object.entries(d)
        .map(([key, value]) => `${key}=${String(value)}`)
        .join(' ')
  }
}

/** 镜像去掉仓库前缀，只留 name:tag —— 一屏里能放下，也够认出是哪个版本。 */
function shortImage(image: unknown) {
  if (typeof image !== 'string' || !image) return '—'
  const slash = image.lastIndexOf('/')
  return slash >= 0 ? image.slice(slash + 1) : image
}

/**
 * 判断环境变量名是否可能承载口令。
 *
 * <p>按名字猜不是精确科学，但收益明确：控制台是最容易把口令带出去的地方
 * （截图、录屏、共享屏幕），默认遮一下，要看的人自己点开。</p>
 */
function looksSecret(name: string) {
  return /(PASSWORD|PASSWD|SECRET|TOKEN|API[_-]?KEY|PRIVATE[_-]?KEY|CREDENTIAL)/i.test(name)
}

/** 毫核转可读形式：2000 → 2 核，500 → 500m。 */
function formatCpu(milli?: number) {
  if (!milli) return '未设置'
  return milli >= 1000 ? `${milli / 1000} 核` : `${milli}m`
}

function formatMemory(mib?: number) {
  if (!mib) return '未设置'
  return mib >= 1024 ? `${(mib / 1024).toFixed(1)} GiB` : `${mib} MiB`
}
