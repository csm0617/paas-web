import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Save, ShieldCheck, Trash2 } from 'lucide-react'
import { Button, EmptyState, Input, PageHeader, Panel } from '@/components/ui'
import { formatDate } from '@/lib/format'
import { errorMessage } from '@/shared/api/http'
import { platformApi, type SettingItem } from './api'

/**
 * 平台设置页。
 *
 * <p>设置项按分组展示，编辑后统一保存——逐项保存会产生大量零散请求，
 * 而且用户改到一半离开时配置会处于半更新状态。</p>
 *
 * <p>值以 JSON 文本存储，界面按原始文本编辑，避免为每种类型写一套控件；
 * 后端会把非 JSON 输入按字符串保存，所以直接输入 {@code Lyra Cloud} 也正确。</p>
 *
 * @author lyra-cloud
 */
export default function PlatformPage() {
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<'settings' | 'whitelist'>('settings')
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [message, setMessage] = useState('')
  const [newCidr, setNewCidr] = useState('')
  const [newDesc, setNewDesc] = useState('')

  const settings = useQuery({ queryKey: ['platform', 'settings'], queryFn: () => platformApi.settings() })
  const whitelist = useQuery({ queryKey: ['platform', 'whitelist'], queryFn: platformApi.whitelist })

  useEffect(() => {
    if (!settings.data) return
    const next: Record<string, string> = {}
    settings.data.forEach((item) => {
      next[item.key] = unquote(item.value)
    })
    setDraft(next)
  }, [settings.data])

  const saveSettings = useMutation({
    mutationFn: () => platformApi.saveSettings('general', draft),
    onSuccess: () => {
      setMessage('')
      queryClient.invalidateQueries({ queryKey: ['platform', 'settings'] })
    },
    onError: (error) => setMessage(errorMessage(error)),
  })

  const addWhitelist = useMutation({
    mutationFn: () => platformApi.addWhitelist(newCidr.trim(), newDesc || undefined),
    onSuccess: () => {
      setNewCidr('')
      setNewDesc('')
      setMessage('')
      queryClient.invalidateQueries({ queryKey: ['platform', 'whitelist'] })
    },
    onError: (error) => setMessage(errorMessage(error)),
  })

  const removeWhitelist = useMutation({
    mutationFn: (id: string) => platformApi.removeWhitelist(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['platform', 'whitelist'] }),
    onError: (error) => setMessage(errorMessage(error)),
  })

  const groups = groupBy(settings.data ?? [])

  return (
    <div className="p-5">
      <PageHeader
        title="平台设置"
        description="基础配置与访问白名单"
        actions={
          tab === 'settings' ? (
            <Button size="sm" variant="primary" loading={saveSettings.isPending} onClick={() => saveSettings.mutate()}>
              <Save size={13} /> 保存
            </Button>
          ) : undefined
        }
      />

      <div className="mt-4 flex gap-1 border-b border-line">
        {[
          { key: 'settings' as const, label: '基础设置' },
          { key: 'whitelist' as const, label: '访问白名单' },
        ].map((item) => (
          <button
            key={item.key}
            onClick={() => setTab(item.key)}
            className={`px-4 py-2 text-[13px] ${
              tab === item.key ? 'border-b-2 border-signal text-ink' : 'text-mute hover:text-ink'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {message && (
        <div className="mt-3 border border-[#7a3b3b] bg-[#2a1414] px-3 py-2 text-[12px] text-[#e08b8b]">
          {message}
        </div>
      )}

      {tab === 'settings' && (
        <div className="mt-3 space-y-4">
          {Object.entries(groups).map(([group, items]) => (
            <Panel key={group} title={group === 'general' ? '通用' : group}>
              <div className="space-y-3">
                {items.map((item) => (
                  <div key={item.key} className="grid grid-cols-[240px_1fr] items-center gap-3">
                    <div>
                      <div className="mono text-[12px] text-ink-3">{item.key}</div>
                      <div className="text-[11px] text-mute">{item.description || '—'}</div>
                    </div>
                    <Input
                      value={draft[item.key] ?? ''}
                      onChange={(event) => setDraft({ ...draft, [item.key]: event.target.value })}
                    />
                  </div>
                ))}
              </div>
            </Panel>
          ))}
          {(settings.data ?? []).length === 0 && !settings.isLoading && (
            <Panel>
              <EmptyState title="暂无设置项" description="迁移脚本未写入任何配置" />
            </Panel>
          )}
        </div>
      )}

      {tab === 'whitelist' && (
        <div className="mt-3 space-y-4">
          <Panel title="新增网段">
            <div className="flex items-end gap-3">
              <div className="w-[240px]">
                <span className="label mb-1.5 block">网段</span>
                <Input value={newCidr} onChange={(event) => setNewCidr(event.target.value)} placeholder="10.0.0.0/8" />
              </div>
              <div className="flex-1">
                <span className="label mb-1.5 block">说明</span>
                <Input value={newDesc} onChange={(event) => setNewDesc(event.target.value)} placeholder="办公网出口" />
              </div>
              <Button
                size="sm"
                variant="primary"
                loading={addWhitelist.isPending}
                disabled={!newCidr}
                onClick={() => addWhitelist.mutate()}
              >
                添加
              </Button>
            </div>
          </Panel>

          <Panel title="白名单" bodyClassName="p-0">
            <table className="w-full border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-line text-left text-[11px] uppercase tracking-wider text-mute">
                  <th className="px-4 py-2.5 font-medium">网段</th>
                  <th className="px-4 py-2.5 font-medium">说明</th>
                  <th className="px-4 py-2.5 font-medium">创建人</th>
                  <th className="px-4 py-2.5 font-medium">创建时间</th>
                  <th className="px-4 py-2.5 text-right font-medium">操作</th>
                </tr>
              </thead>
              <tbody>
                {(whitelist.data ?? []).map((item) => (
                  <tr key={item.id} className="border-b border-line/60 last:border-0">
                    <td className="mono px-4 py-2.5 text-ink">{item.cidr}</td>
                    <td className="px-4 py-2.5 text-ink-3">{item.description || '—'}</td>
                    <td className="px-4 py-2.5 text-ink-3">{item.createdBy || '—'}</td>
                    <td className="mono px-4 py-2.5 text-[12px] text-mute">{formatDate(item.createdAt)}</td>
                    <td className="px-4 py-2.5 text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          if (window.confirm(`确认移除 ${item.cidr}？`)) removeWhitelist.mutate(item.id)
                        }}
                      >
                        <Trash2 size={13} />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {(whitelist.data ?? []).length === 0 && !whitelist.isLoading && (
              <EmptyState
                icon={<ShieldCheck size={20} strokeWidth={1.2} />}
                title="白名单为空"
                description="为空表示不限制来源，添加后仅允许列表内网段访问"
              />
            )}
          </Panel>
        </div>
      )}
    </div>
  )
}

/** 去掉 JSON 字符串的外层引号，让输入框显示 `Lyra Cloud` 而不是 `"Lyra Cloud"`。 */
function unquote(value: string) {
  if (value && value.startsWith('"') && value.endsWith('"') && value.length >= 2) {
    try {
      return JSON.parse(value) as string
    } catch {
      return value
    }
  }
  return value
}

function groupBy(items: SettingItem[]) {
  return items.reduce<Record<string, SettingItem[]>>((acc, item) => {
    const key = item.group || 'general'
    acc[key] = acc[key] ? [...acc[key], item] : [item]
    return acc
  }, {})
}
