import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { HardDrive, RefreshCw } from 'lucide-react'
import { Button, EmptyState, PageHeader, Panel, StatusDot, TabStrip, TagList } from '@/components/ui'
import { formatDate } from '@/lib/format'
import { errorMessage } from '@/shared/api/http'
import { storageApi } from './api'

type Tab = 'volumes' | 'claims'

/**
 * 存储卷页（只读）。
 *
 * <p><b>为什么只读</b>：卷的生命周期由 StorageClass 动态供给决定，平台不维护第二套
 * 供给逻辑。厂商那套「平台自建卷表」的做法最大的问题不是不能建，而是表和集群实际状态
 * 经常对不上——用户看到的是平台以为的状态，不是集群真实状态。</p>
 *
 * <p><b>最有用的一列是「使用方」</b>：要判断一个 PVC 能不能删，先看谁挂着它。
 * 让人去 Pod 页面逐个翻是最没价值的用法。</p>
 *
 * @author lyra-cloud
 */
export default function StoragePage() {
  const [tab, setTab] = useState<Tab>('volumes')

  const volumes = useQuery({
    queryKey: ['cluster', 'storage', 'volumes'],
    queryFn: () => storageApi.volumes(),
  })

  const claims = useQuery({
    queryKey: ['cluster', 'storage', 'claims'],
    queryFn: () => storageApi.claims(),
  })

  const refresh = () => {
    volumes.refetch()
    claims.refetch()
  }

  const loading = tab === 'volumes' ? volumes.isFetching : claims.isFetching
  const error = tab === 'volumes' ? volumes.error : claims.error

  return (
    <div className="p-5">
      <PageHeader
        title="存储卷"
        description="集群持久卷与业务存储声明（只读，卷由 StorageClass 供给）"
        actions={
          <Button size="sm" onClick={refresh} loading={loading}>
            <RefreshCw size={13} /> 刷新
          </Button>
        }
      />

      {error && (
        <div className="mt-3 border border-[#7a3b3b] bg-[#2a1414] px-3 py-2 text-[12px] text-[#e08b8b]">
          {errorMessage(error)}
        </div>
      )}

      <div className="mt-4">
        <TabStrip
          tabs={[
            { value: 'volumes', label: '持久卷', count: volumes.data?.length },
            { value: 'claims', label: '存储声明', count: claims.data?.length },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>

      <Panel className="mt-3" bodyClassName="p-0">
        {tab === 'volumes' ? (
          <>
            <table className="w-full border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-line text-left text-[11px] uppercase tracking-wider text-mute">
                  <th className="px-4 py-2.5 font-medium">卷</th>
                  <th className="px-4 py-2.5 text-right font-medium">容量</th>
                  <th className="px-4 py-2.5 font-medium">存储类</th>
                  <th className="px-4 py-2.5 font-medium">访问模式</th>
                  <th className="px-4 py-2.5 font-medium">回收策略</th>
                  <th className="px-4 py-2.5 font-medium">状态</th>
                  <th className="px-4 py-2.5 font-medium">绑定声明</th>
                </tr>
              </thead>
              <tbody>
                {(volumes.data ?? []).map((volume) => (
                  <tr key={volume.name} className="border-b border-line/60 last:border-0 hover:bg-paper-2">
                    <td className="mono max-w-[300px] truncate px-4 py-2.5 text-ink" title={volume.name}>
                      {volume.name}
                    </td>
                    <td className="num px-4 py-2.5 text-right">{volume.capacity ?? '—'}</td>
                    <td className="mono px-4 py-2.5 text-ink-3">{volume.storageClass || '—'}</td>
                    <td className="px-4 py-2.5 text-[12px] text-ink-3">
                      {volume.accessModes.join(', ') || '—'}
                    </td>
                    <td className="px-4 py-2.5 text-[12px] text-ink-3">{volume.reclaimPolicy || '—'}</td>
                    <td className="px-4 py-2.5">
                      <span className="inline-flex items-center gap-1.5">
                        <StatusDot tone={volume.status === 'Bound' ? 'ok' : 'warn'} />
                        {volume.status ?? 'Unknown'}
                      </span>
                    </td>
                    <td className="mono px-4 py-2.5 text-[12px] text-ink-3">
                      {volume.claimName ? `${volume.claimNamespace}/${volume.claimName}` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {(volumes.data ?? []).length === 0 && !volumes.isLoading && (
              <EmptyState
                icon={<HardDrive size={20} strokeWidth={1.2} />}
                title="暂无持久卷"
                description="业务创建带存储需求的服务后会自动供给"
              />
            )}
          </>
        ) : (
          <>
            <table className="w-full border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-line text-left text-[11px] uppercase tracking-wider text-mute">
                  <th className="px-4 py-2.5 font-medium">声明</th>
                  <th className="px-4 py-2.5 text-right font-medium">容量</th>
                  <th className="px-4 py-2.5 font-medium">存储类</th>
                  <th className="px-4 py-2.5 font-medium">状态</th>
                  <th className="px-4 py-2.5 font-medium">使用方</th>
                  <th className="px-4 py-2.5 font-medium">创建时间</th>
                </tr>
              </thead>
              <tbody>
                {(claims.data ?? []).map((claim) => (
                  <tr
                    key={`${claim.namespace}/${claim.name}`}
                    className="border-b border-line/60 last:border-0 hover:bg-paper-2"
                  >
                    <td className="px-4 py-2.5">
                      <div className="mono text-ink">{claim.name}</div>
                      <div className="mono text-[11px] text-mute">{claim.namespace}</div>
                    </td>
                    <td className="num px-4 py-2.5 text-right">{claim.capacity ?? '—'}</td>
                    <td className="mono px-4 py-2.5 text-ink-3">{claim.storageClass || '—'}</td>
                    <td className="px-4 py-2.5">
                      <span className="inline-flex items-center gap-1.5">
                        <StatusDot tone={claim.status === 'Bound' ? 'ok' : 'warn'} />
                        {claim.status ?? 'Unknown'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      {claim.usedBy.length > 0 ? (
                        <TagList names={claim.usedBy} tone="info" />
                      ) : (
                        <span className="text-[12px] text-mute">未挂载</span>
                      )}
                    </td>
                    <td className="mono px-4 py-2.5 text-[12px] text-mute">
                      {formatDate(claim.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {(claims.data ?? []).length === 0 && !claims.isLoading && (
              <EmptyState
                icon={<HardDrive size={20} strokeWidth={1.2} />}
                title="暂无存储声明"
                description="服务挂载持久存储后会在这里出现"
              />
            )}
          </>
        )}
      </Panel>
    </div>
  )
}
