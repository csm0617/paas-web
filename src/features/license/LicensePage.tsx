import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { BadgeCheck, RefreshCw, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-react'
import { Button, CopyText, Field, PageHeader, Panel, StatusDot, TagList } from '@/components/ui'
import { formatDate } from '@/lib/format'
import { errorMessage } from '@/shared/api/http'
import { licenseApi, type LicenseState } from './api'

/**
 * 平台授权页。
 *
 * <p><b>职责</b>：展示当前授权状态、机器码，支持粘贴导入与撤销。</p>
 *
 * <p><b>设计</b>：状态由服务端算好（{@code state}），前端只做文案映射——
 * 浏览器时钟可以改，到期判断放在前端等于把授权判断交给用户。</p>
 *
 * <p><b>机器码为什么要显著展示</b>：它是发码时唯一需要客户提供的输入。
 * 藏起来的结果是每次续期都要多一轮来回问。</p>
 *
 * @author lyra-cloud
 */
export default function LicensePage() {
  const queryClient = useQueryClient()
  const [token, setToken] = useState('')
  const [message, setMessage] = useState('')

  const license = useQuery({
    queryKey: ['license'],
    queryFn: () => licenseApi.current(),
  })

  const importToken = useMutation({
    mutationFn: () => licenseApi.importToken(token.trim()),
    onSuccess: () => {
      setToken('')
      setMessage('')
      queryClient.invalidateQueries({ queryKey: ['license'] })
    },
    onError: (error) => setMessage(errorMessage(error)),
  })

  const remove = useMutation({
    mutationFn: () => licenseApi.remove(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['license'] }),
    onError: (error) => setMessage(errorMessage(error)),
  })

  const data = license.data
  const state = data?.state ?? 'NONE'

  return (
    <div className="p-5">
      <PageHeader
        title="授权管理"
        description="平台授权状态、到期时间与集群机器码"
        actions={
          <Button size="sm" onClick={() => license.refetch()} loading={license.isFetching}>
            <RefreshCw size={13} /> 刷新
          </Button>
        }
      />

      {message && (
        <div className="mt-3 border border-[#7a3b3b] bg-[#2a1414] px-3 py-2 text-[12px] text-[#e08b8b]">
          {message}
        </div>
      )}

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
        <Panel title="当前授权" bodyClassName="p-4">
          <div className="flex items-start gap-3">
            <span className="mt-0.5">
              {state === 'VALID' ? (
                <BadgeCheck size={26} className="text-ok" />
              ) : state === 'EXPIRING' ? (
                <ShieldAlert size={26} className="text-warn" />
              ) : (
                <ShieldCheck size={26} className="text-mute" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <StatusDot tone={stateTone(state)} />
                <span className="text-[15px] font-medium text-ink">{stateLabel(state)}</span>
                {data?.daysRemaining !== undefined && data.daysRemaining !== 0 && state !== 'NONE' && (
                  <span className="mono text-[12px] text-mute">
                    {data.daysRemaining > 0 ? `剩余 ${data.daysRemaining} 天` : `已过期 ${-data.daysRemaining} 天`}
                  </span>
                )}
              </div>
              {data?.reason && <div className="mt-1 text-[12px] text-mute">{data.reason}</div>}

              <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2.5 text-[13px]">
                <Row label="被授权方" value={data?.licensee || '—'} />
                <Row label="版本" value={data?.edition || '—'} />
                <Row label="序列号" value={data?.serial || '—'} mono />
                <Row label="导入时间" value={data?.importedAt ? formatDate(data.importedAt) : '—'} mono />
                <Row label="签发时间" value={data?.issuedAt ? formatDate(data.issuedAt) : '—'} mono />
                <Row label="到期时间" value={data?.expiresAt ? formatDate(data.expiresAt) : '—'} mono />
                <Row label="节点上限" value={data?.maxNodes ? `${data.maxNodes}` : '不限'} mono />
                <Row label="CPU 核上限" value={data?.maxCpuCores ? `${data.maxCpuCores}` : '不限'} mono />
              </dl>

              {(data?.features?.length ?? 0) > 0 && (
                <div className="mt-3">
                  <div className="label mb-1">功能项</div>
                  <TagList names={data!.features} />
                </div>
              )}
            </div>
          </div>
        </Panel>

        <div className="space-y-4">
          <Panel title="集群机器码" bodyClassName="p-4">
            <p className="mb-2 text-[12px] leading-relaxed text-mute">
              发码时需要提供这个值；绑定机器码的授权码只能在本集群使用。
            </p>
            <div className="mono text-[13px] text-ink">
              {data?.machineCode ? (
                <CopyText value={data.machineCode} label="复制机器码" />
              ) : (
                <span className="text-mute">无法获取（集群连接异常）</span>
              )}
            </div>
          </Panel>

          <Panel title="导入授权码" bodyClassName="p-4">
            <Field label="授权码">
              <textarea
                value={token}
                onChange={(event) => setToken(event.target.value)}
                rows={5}
                placeholder="粘贴以 LYR1. 开头的授权码"
                className="mono w-full resize-y border border-line-strong bg-paper px-2.5 py-2 text-[12px] leading-relaxed text-ink outline-none placeholder:text-mute focus:border-signal"
              />
            </Field>
            <div className="mt-3 flex items-center justify-between">
              <span className="text-[11px] text-mute">导入后旧授权立即失效</span>
              <div className="flex gap-2">
                {state !== 'NONE' && (
                  <Button
                    size="sm"
                    variant="danger"
                    loading={remove.isPending}
                    onClick={() => {
                      if (window.confirm('撤销当前授权？撤销后平台回到未授权状态。')) remove.mutate()
                    }}
                  >
                    <Trash2 size={12} /> 撤销
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="primary"
                  loading={importToken.isPending}
                  disabled={!token.trim()}
                  onClick={() => {
                    setMessage('')
                    importToken.mutate()
                  }}
                >
                  导入
                </Button>
              </div>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  )
}

function stateLabel(state: LicenseState) {
  const map: Record<LicenseState, string> = {
    NONE: '未授权',
    VALID: '授权有效',
    EXPIRING: '即将到期',
    EXPIRED: '已过期',
    MISMATCH: '机器码不匹配',
  }
  return map[state]
}

function stateTone(state: LicenseState): 'ok' | 'warn' | 'bad' | 'idle' {
  if (state === 'VALID') return 'ok'
  if (state === 'EXPIRING') return 'warn'
  if (state === 'EXPIRED' || state === 'MISMATCH') return 'bad'
  return 'idle'
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col">
      <dt className="text-[11px] text-mute">{label}</dt>
      <dd className={`truncate ${mono ? 'mono' : ''} text-ink-3`}>{value}</dd>
    </div>
  )
}
