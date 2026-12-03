import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Network, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { Button, EmptyState, Input, PageHeader, Panel } from '@/components/ui'
import { formatDate } from '@/lib/format'
import { errorMessage } from '@/shared/api/http'
import { platformApi } from './api'

/**
 * 网络与备份页。
 *
 * <p>VIP 与备份都属于「登记型」资源：平台记录期望状态，实际生效由主机侧
 * keepalived / 备份任务完成。因此界面不显示「已生效」，只显示登记状态，
 * 避免把 PENDING 说成已完成。</p>
 *
 * @author lyra-cloud
 */
export default function InfraPage() {
  const queryClient = useQueryClient()
  const [ip, setIp] = useState('')
  const [iface, setIface] = useState('eth0')
  const [desc, setDesc] = useState('')
  const [message, setMessage] = useState('')

  const vips = useQuery({ queryKey: ['platform', 'vips'], queryFn: platformApi.vips })
  const backups = useQuery({ queryKey: ['platform', 'backups'], queryFn: () => platformApi.backups() })

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['platform'] })

  const addVip = useMutation({
    mutationFn: () => platformApi.addVip(ip.trim(), iface.trim(), desc || undefined),
    onSuccess: () => {
      setIp('')
      setDesc('')
      setMessage('')
      refresh()
    },
    onError: (error) => setMessage(errorMessage(error)),
  })

  const removeVip = useMutation({
    mutationFn: (id: string) => platformApi.removeVip(id),
    onSuccess: refresh,
    onError: (error) => setMessage(errorMessage(error)),
  })

  const createBackup = useMutation({
    mutationFn: () => platformApi.createBackup('platform'),
    onSuccess: refresh,
    onError: (error) => setMessage(errorMessage(error)),
  })

  return (
    <div className="p-5">
      <PageHeader
        title="网络与备份"
        description="虚拟 IP 登记与平台备份记录"
        actions={
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={refresh} loading={vips.isFetching}>
              <RefreshCw size={13} /> 刷新
            </Button>
            <Button size="sm" variant="primary" loading={createBackup.isPending} onClick={() => createBackup.mutate()}>
              发起平台备份
            </Button>
          </div>
        }
      />

      {message && (
        <div className="mt-3 border border-[#7a3b3b] bg-[#2a1414] px-3 py-2 text-[12px] text-[#e08b8b]">
          {message}
        </div>
      )}

      <Panel title="虚拟 IP" className="mt-4">
        <div className="flex items-end gap-3">
          <div className="w-[200px]">
            <span className="label mb-1.5 block">IP 地址</span>
            <Input value={ip} onChange={(event) => setIp(event.target.value)} placeholder="172.16.209.100" />
          </div>
          <div className="w-[160px]">
            <span className="label mb-1.5 block">网卡</span>
            <Input value={iface} onChange={(event) => setIface(event.target.value)} />
          </div>
          <div className="flex-1">
            <span className="label mb-1.5 block">说明</span>
            <Input value={desc} onChange={(event) => setDesc(event.target.value)} placeholder="控制台入口" />
          </div>
          <Button size="sm" variant="primary" disabled={!ip || !iface} loading={addVip.isPending} onClick={() => addVip.mutate()}>
            <Plus size={13} /> 登记
          </Button>
        </div>

        <table className="mt-4 w-full border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-line text-left text-[11px] uppercase tracking-wider text-mute">
              <th className="px-3 py-2 font-medium">IP</th>
              <th className="px-3 py-2 font-medium">网卡</th>
              <th className="px-3 py-2 font-medium">说明</th>
              <th className="px-3 py-2 font-medium">登记时间</th>
              <th className="px-3 py-2 text-right font-medium">操作</th>
            </tr>
          </thead>
          <tbody>
            {(vips.data ?? []).map((vip) => (
              <tr key={vip.id} className="border-b border-line/60 last:border-0">
                <td className="mono px-3 py-2 text-ink">{vip.ip}</td>
                <td className="mono px-3 py-2 text-ink-3">{vip.interfaceName}</td>
                <td className="px-3 py-2 text-ink-3">{vip.description || '—'}</td>
                <td className="mono px-3 py-2 text-[12px] text-mute">{formatDate(vip.createdAt)}</td>
                <td className="px-3 py-2 text-right">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      if (window.confirm(`确认移除 ${vip.ip}？`)) removeVip.mutate(vip.id)
                    }}
                  >
                    <Trash2 size={13} />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {(vips.data ?? []).length === 0 && !vips.isLoading && (
          <EmptyState
            icon={<Network size={20} strokeWidth={1.2} />}
            title="尚未登记 VIP"
            description="登记后由主机侧 keepalived 实际接管"
          />
        )}
      </Panel>

      <Panel title="备份记录" className="mt-4" bodyClassName="p-0">
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-line text-left text-[11px] uppercase tracking-wider text-mute">
              <th className="px-4 py-2.5 font-medium">范围</th>
              <th className="px-4 py-2.5 font-medium">目标</th>
              <th className="px-4 py-2.5 font-medium">状态</th>
              <th className="px-4 py-2.5 text-right font-medium">体积</th>
              <th className="px-4 py-2.5 font-medium">开始时间</th>
              <th className="px-4 py-2.5 font-medium">结束时间</th>
            </tr>
          </thead>
          <tbody>
            {(backups.data ?? []).map((item) => (
              <tr key={item.id} className="border-b border-line/60 last:border-0">
                <td className="px-4 py-2.5 text-ink">{item.scope}</td>
                <td className="mono px-4 py-2.5 text-ink-3">{item.targetName || '—'}</td>
                <td className="px-4 py-2.5 text-ink-3">{item.status}</td>
                <td className="num px-4 py-2.5 text-right">{(item.sizeBytes / 1024 / 1024).toFixed(1)} MB</td>
                <td className="mono px-4 py-2.5 text-[12px] text-mute">{formatDate(item.startedAt)}</td>
                <td className="mono px-4 py-2.5 text-[12px] text-mute">{formatDate(item.finishedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {(backups.data ?? []).length === 0 && !backups.isLoading && (
          <EmptyState title="暂无备份记录" description="点击右上角发起平台备份" />
        )}
      </Panel>
    </div>
  )
}
