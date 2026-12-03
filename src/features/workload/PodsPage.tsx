import { useQuery } from '@tanstack/react-query'
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDownToLine, Box, Copy, Eraser, FileCode2, RefreshCw, ScrollText, TerminalSquare } from 'lucide-react'
import { Button, Drawer, EmptyState, InlineError, Input, PageHeader, Panel, Select, StatusDot } from '@/components/ui'
import { formatDate } from '@/lib/format'
import { errorMessage } from '@/shared/api/http'
import { workloadApi, type PodView } from './api'
import { usePodLogStream, type PodLogStatus } from './usePodLogStream'

// xterm 有 300KB 左右，容器列表页用不到；按需加载，别让「看 Pod 列表」也背上这个包
const PodTerminal = lazy(() => import('./PodTerminal').then((module) => ({ default: module.PodTerminal })))

/**
 * 容器实例页。
 *
 * <p>列表 15 秒轮询，比服务页更频繁：Pod 是排障时最常盯的对象，
 * 重启与状态翻转需要尽快反映。</p>
 *
 * <p><b>日志走 WebSocket</b>：抽屉打开即建立一条只读流，服务端先回放最近 300 行
 * 再持续跟踪。相比按间隔重新拉整段文本，这种方式不会重复传输已看过的内容，
 * 空窗期也短（断线时由 hook 自行退避重连）。</p>
 *
 * <p><b>自动滚动</b>：默认贴底跟随，用户一往上翻就停止跟随，
 * 并给出「回到底部」按钮——否则新日志会把人正在看的那一行顶走。</p>
 *
 * @author lyra-cloud
 */
export default function PodsPage() {
  const [service, setService] = useState('')
  const [keyword, setKeyword] = useState('')
  const [logPod, setLogPod] = useState<PodView | null>(null)
  const [container, setContainer] = useState('')
  const [manifestPod, setManifestPod] = useState<PodView | null>(null)
  const [execPod, setExecPod] = useState<PodView | null>(null)
  const [execContainer, setExecContainer] = useState('')

  const pods = useQuery({
    queryKey: ['workload', 'pods', service, keyword],
    queryFn: () => workloadApi.pods({ service: service || undefined, keyword: keyword || undefined }),
    refetchInterval: 15_000,
  })

  const manifest = useQuery({
    queryKey: ['workload', 'pod-manifest', manifestPod?.namespace, manifestPod?.name],
    queryFn: () => workloadApi.podManifest(manifestPod!.namespace, manifestPod!.name),
    enabled: !!manifestPod,
  })

  const log = usePodLogStream({
    namespace: logPod?.namespace ?? '',
    pod: logPod?.name ?? '',
    container: container || undefined,
    tailLines: 300,
    enabled: !!logPod,
  })

  const logRef = useRef<HTMLPreElement>(null)
  const [stick, setStick] = useState(true)

  // 贴底时随新行滚动；不贴底说明用户正在往回翻，不能抢滚动位置
  useEffect(() => {
    const el = logRef.current
    if (!el || !stick) return
    el.scrollTop = el.scrollHeight
  }, [log.lines, stick])

  const openLogs = (pod: PodView) => {
    setStick(true)
    setContainer(pod.containers[0]?.name ?? '')
    setLogPod(pod)
  }

  const openTerminal = (pod: PodView) => {
    setExecContainer(pod.containers[0]?.name ?? '')
    setExecPod(pod)
  }

  const containerOptions = useMemo(
    () => (logPod?.containers ?? []).map((item) => ({ value: item.name, label: item.name })),
    [logPod],
  )

  const execContainerOptions = useMemo(
    () => (execPod?.containers ?? []).map((item) => ({ value: item.name, label: item.name })),
    [execPod],
  )

  const onScroll = () => {
    const el = logRef.current
    if (!el) return
    // 24px 容差：亚像素滚动与行高取整会让「刚好到底」差几个像素
    setStick(el.scrollHeight - el.scrollTop - el.clientHeight < 24)
  }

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
                  <div className="inline-flex items-center gap-1">
                    <Button size="sm" variant="ghost" onClick={() => openLogs(pod)}>
                      <ScrollText size={13} /> 日志
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => openTerminal(pod)}>
                      <TerminalSquare size={13} /> 终端
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setManifestPod(pod)}>
                      <FileCode2 size={13} /> YAML
                    </Button>
                  </div>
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
        kicker="容器日志 · 实时"
        description={logPod ? `${logPod.namespace} · ${logPod.nodeName || '未调度'}` : undefined}
        width={920}
        actions={
          <div className="flex items-center gap-2">
            {containerOptions.length > 0 && (
              <Select
                value={container}
                options={containerOptions}
                onChange={setContainer}
                searchable={false}
                className="h-[26px] w-[150px] text-[12px]"
              />
            )}
            <StreamState status={log.status} />
            <Button size="sm" variant="ghost" onClick={log.clear} title="清空当前缓冲区">
              <Eraser size={13} /> 清空
            </Button>
          </div>
        }
      >
        {log.error && (
          <div className="mb-2">
            <InlineError message={log.error} onRetry={log.reconnect} />
          </div>
        )}

        <div className="relative">
          <pre
            ref={logRef}
            onScroll={onScroll}
            className="mono h-[70vh] overflow-auto whitespace-pre-wrap break-all border border-line bg-[#071722] p-3 text-[12px] leading-relaxed text-[#c7dbe8]"
          >
            {log.lines.length > 0
              ? log.lines.join('\n')
              : log.status === 'connecting'
                ? '正在建立日志连接…'
                : '（暂无日志输出）'}
          </pre>

          {!stick && log.lines.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const el = logRef.current
                if (el) el.scrollTop = el.scrollHeight
                setStick(true)
              }}
              className="absolute bottom-3 right-4 inline-flex items-center gap-1 border border-line-strong bg-paper-2 px-2 py-1 text-[11px] text-ink-3 shadow-lg hover:text-ink"
            >
              <ArrowDownToLine size={12} /> 回到底部
            </button>
          )}
        </div>

        <div className="mt-1.5 flex items-center justify-between text-[11px] text-mute">
          <span className="mono">{log.lines.length} 行</span>
          <span>{stick ? '跟随最新日志' : '已暂停跟随'}</span>
        </div>
      </Drawer>

      <Drawer
        open={!!execPod}
        onOpenChange={(open) => !open && setExecPod(null)}
        title={execPod?.name || ''}
        kicker="容器终端 · 交互 shell"
        description={execPod ? `${execPod.namespace} · ${execPod.nodeName || '未调度'}` : undefined}
        width={1000}
        actions={
          execContainerOptions.length > 0 ? (
            <Select
              value={execContainer}
              options={execContainerOptions}
              onChange={setExecContainer}
              searchable={false}
              className="h-[26px] w-[150px] text-[12px]"
            />
          ) : undefined
        }
      >
        {execPod && (
          <Suspense fallback={<div className="text-[12px] text-mute">正在加载终端组件…</div>}>
            <PodTerminal
              namespace={execPod.namespace}
              pod={execPod.name}
              container={execContainer || undefined}
            />
          </Suspense>
        )}
      </Drawer>

      <Drawer
        open={!!manifestPod}
        onOpenChange={(open) => !open && setManifestPod(null)}
        title={manifestPod?.name || ''}
        kicker="Pod 清单 · 只读"
        description={manifestPod ? `${manifestPod.namespace} · 已去除 managedFields` : undefined}
        width={980}
        actions={
          <Button
            size="sm"
            variant="ghost"
            disabled={!manifest.data?.manifest}
            onClick={() => {
              if (manifest.data?.manifest) navigator.clipboard.writeText(manifest.data.manifest)
            }}
          >
            <Copy size={13} /> 复制
          </Button>
        }
      >
        {manifest.isError && (
          <div className="text-[12px] text-[#e08b8b]">{errorMessage(manifest.error)}</div>
        )}
        {manifest.data && (
          <pre className="mono h-[70vh] overflow-auto whitespace-pre border border-line bg-[#071722] p-3 text-[11.5px] leading-relaxed text-[#c7dbe8]">
            {manifest.data.manifest}
          </pre>
        )}
      </Drawer>
    </div>
  )
}

/** 连接状态指示：文案与色点跟服务端关闭语义对齐。 */
function StreamState({ status }: { status: PodLogStatus }) {
  const map: Record<PodLogStatus, { tone: 'ok' | 'warn' | 'bad' | 'idle'; label: string }> = {
    idle: { tone: 'idle', label: '未连接' },
    connecting: { tone: 'warn', label: '连接中' },
    live: { tone: 'ok', label: '实时' },
    closed: { tone: 'idle', label: '已结束' },
    error: { tone: 'bad', label: '已断开' },
  }
  const state = map[status]
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] text-ink-3">
      <StatusDot tone={state.tone} pulse={status === 'live'} />
      {state.label}
    </span>
  )
}
