import { RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { formatBytes, formatNumber } from '@/lib/format'
import { DonutChart } from '@/components/DonutChart'
import { Panel, Select } from '@/components/ui'

interface OverView {
  software?: { running?: number; stop?: number; pending?: number }
  service?: { running?: number; stop?: number; pending?: number }
  pod?: { running?: number; stop?: number; pending?: number }
}

interface ContainerMetric {
  podName: string
  cpuUsageRate?: string
  memory?: string
  networkOutBound?: string
  networkInBound?: string
  diskRead?: string
  diskWrite?: string
}

function rate(value?: string) {
  const num = Number(value ?? 0)
  if (!Number.isFinite(num)) return '—'
  if (num >= 1024 * 1024) return `${formatNumber(num / 1024 / 1024, 2)} MB/s`
  if (num >= 1024) return `${formatNumber(num / 1024, 2)} KB/s`
  return `${formatNumber(num, 2)} B/s`
}

const RING_COLORS = {
  running: '#91cc75',
  pending: '#faad14',
  stop: '#ee6666',
}

export default function ContainerOverviewPage() {
  const queryClient = useQueryClient()
  // 与厂商一致：下拉可选 6 种指标，但接口仅支持 cpu/mem，切换其它指标不重新请求
  const [topMetric, setTopMetric] = useState<'cpu' | 'mem' | 'netOut' | 'netIn' | 'diskRead' | 'diskWrite'>('cpu')
  const [topType, setTopType] = useState<'cpu' | 'mem'>('cpu')
  const [pageSize, setPageSize] = useState(5)

  const overviewQuery = useQuery({
    queryKey: ['software-overview'],
    queryFn: () => api.post<OverView>('/v1/software/overView', {}),
    refetchInterval: 30_000,
  })
  const topQuery = useQuery({
    queryKey: ['software-top', topType],
    queryFn: () =>
      api.post<ContainerMetric[]>('/v1/software/top', {}, { type: topType, namespace: 'gaop-namespace' }),
    refetchInterval: 30_000,
  })

  const data = overviewQuery.data
  const top = (topQuery.data ?? []).slice(0, pageSize)

  const cards = [
    { key: 'software', label: '应用', value: data?.software },
    { key: 'service', label: '服务', value: data?.service },
    { key: 'pod', label: '容器', value: data?.pod },
  ]

  return (
    <div>
      <section className="mb-4 grid grid-cols-1 gap-4 md:grid-cols-3">
        {cards.map((card) => {
          const running = card.value?.running ?? 0
          const stop = card.value?.stop ?? 0
          const pending = card.value?.pending ?? 0
          const segments = [
            { label: '运行中', value: running, color: RING_COLORS.running },
            { label: '操作中', value: pending, color: RING_COLORS.pending },
            // 与厂商一致：容器卡片只统计运行中/操作中
            ...(card.key === 'pod' ? [] : [{ label: '已停止', value: stop, color: RING_COLORS.stop }]),
          ]
          return (
            <Panel key={card.key} bodyClassName="px-4 py-3">
              <div className="mb-1 text-[14px] text-ink">{card.label}</div>
              <div className="relative h-[255px]">
                <DonutChart segments={segments} unit="个" centerX="30%" tooltipPercent={false} />
                <div className="absolute right-[10%] top-1/2 flex -translate-y-1/2 flex-col gap-2 text-[12px] text-ink-3">
                  {segments.map((segment) => (
                    <div key={segment.label} className="flex items-center gap-2">
                      <span
                        className="h-4 w-4 flex-none rounded-[3px] border border-white/30"
                        style={{ background: segment.color }}
                      />
                      {segment.label} {segment.value} 个
                    </div>
                  ))}
                </div>
              </div>
            </Panel>
          )
        })}
      </section>

      <Panel
        title={
          <span>
            容器实例资源用量Top5 <span className="text-mute">(5分钟内)</span>
          </span>
        }
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => queryClient.invalidateQueries({ queryKey: ['software-overview'] })}
              className="inline-flex items-center gap-1 rounded border border-line px-2 h-[30px] text-[12px] text-ink-3 hover:border-signal hover:text-signal"
            >
              <RefreshCw size={11} /> 刷新
            </button>
            <Select
              className="h-[30px] w-[132px] text-[14px]"
              value={topMetric}
              options={[
                { value: 'cpu', label: 'CPU使用量' },
                { value: 'mem', label: '内存使用量' },
                { value: 'netOut', label: '网络流出速率' },
                { value: 'netIn', label: '网络流入速率' },
                { value: 'diskRead', label: '磁盘读取' },
                { value: 'diskWrite', label: '磁盘写入' },
              ]}
              onChange={(value) => {
                const metric = value as typeof topMetric
                setTopMetric(metric)
                if (metric === 'cpu' || metric === 'mem') setTopType(metric)
              }}
            />
          </div>
        }
        bodyClassName="p-0"
      >
        <div className="table-scroll">
          <table className="data-table is-fixed-layout center-all" style={{ width: '100%' }}>
            <thead>
              <tr>
                <th style={{ width: 175 }}>Top5 容器实例</th>
                <th style={{ width: 170 }}>CPU使用量</th>
                <th style={{ width: 170 }}>内存使用量</th>
                <th style={{ width: 170 }}>网络流出速率</th>
                <th style={{ width: 170 }}>网络流入速率</th>
                <th style={{ width: 170 }}>磁盘读取</th>
                <th style={{ width: 170 }}>磁盘写入</th>
              </tr>
            </thead>
            <tbody>
              {top.map((item) => {
                const cpu = Number(item.cpuUsageRate ?? 0)
                return (
                  <tr key={item.podName}>
                    <td>
                      <span className="text-[14px] text-ink">{item.podName}</span>
                    </td>
                    <td>
                      <span className="num text-[14px] text-ink">{Math.round(cpu * 1000)}m</span>
                    </td>
                    <td>
                      <span className="text-[14px] text-ink">{formatBytes(Number(item.memory ?? 0))}</span>
                    </td>
                    <td>
                      <span className="text-[14px] text-ink">{rate(item.networkOutBound)}</span>
                    </td>
                    <td>
                      <span className="text-[14px] text-ink">{rate(item.networkInBound)}</span>
                    </td>
                    <td>
                      <span className="text-[14px] text-ink">{rate(item.diskRead)}</span>
                    </td>
                    <td>
                      <span className="text-[14px] text-ink">{rate(item.diskWrite)}</span>
                    </td>
                  </tr>
                )
              })}
              {top.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[14px] text-mute">
                    {topQuery.isLoading ? '正在采集容器指标…' : '暂无容器指标，可能监控组件尚未就绪'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  )
}
