import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { Button, EmptyState, Input, PageHeader, Panel } from '@/components/ui'
import { formatDate } from '@/lib/format'
import { iamApi } from './api'

/**
 * 审计日志页。
 *
 * <p>按时间倒序、支持模块与关键字过滤。审计表用 BRIN 索引，
 * 时间范围查询代价很低；分页固定 50 条，避免一次性拉全量。</p>
 *
 * @author lyra-cloud
 */
export default function AuditPage() {
  const [module, setModule] = useState('')
  const [keyword, setKeyword] = useState('')
  const [page, setPage] = useState(1)

  const audit = useQuery({
    queryKey: ['iam', 'audit', page, module, keyword],
    queryFn: () =>
      iamApi.audit({
        page,
        size: 50,
        module: module || undefined,
        keyword: keyword || undefined,
      }),
  })

  const total = audit.data?.total ?? 0
  const size = audit.data?.size ?? 50
  const maxPage = Math.max(1, Math.ceil(total / size))

  return (
    <div className="p-5">
      <PageHeader
        title="操作审计"
        description="记录登录、变更与运维动作"
        actions={
          <div className="flex items-center gap-2">
            <Input
              value={module}
              onChange={(event) => {
                setModule(event.target.value)
                setPage(1)
              }}
              placeholder="模块，如 workload"
              className="h-[30px] w-[150px]"
            />
            <Input
              value={keyword}
              onChange={(event) => {
                setKeyword(event.target.value)
                setPage(1)
              }}
              placeholder="操作人或目标"
              className="h-[30px] w-[170px]"
            />
            <Button size="sm" onClick={() => audit.refetch()} loading={audit.isFetching}>
              <RefreshCw size={13} /> 刷新
            </Button>
          </div>
        }
      />

      <Panel className="mt-4" bodyClassName="p-0">
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-line text-left text-[11px] uppercase tracking-wider text-mute">
              <th className="px-4 py-2.5 font-medium">时间</th>
              <th className="px-4 py-2.5 font-medium">操作人</th>
              <th className="px-4 py-2.5 font-medium">角色</th>
              <th className="px-4 py-2.5 font-medium">模块</th>
              <th className="px-4 py-2.5 font-medium">动作</th>
              <th className="px-4 py-2.5 font-medium">目标</th>
              <th className="px-4 py-2.5 font-medium">来源 IP</th>
            </tr>
          </thead>
          <tbody>
            {(audit.data?.items ?? []).map((row) => (
              <tr key={row.id} className="border-b border-line/60 last:border-0 hover:bg-paper-2">
                <td className="mono px-4 py-2.5 text-[12px] text-mute">{formatDate(row.createdAt)}</td>
                <td className="px-4 py-2.5 text-ink">{row.actorName || '—'}</td>
                <td className="px-4 py-2.5 text-ink-3">{row.roleName || '—'}</td>
                <td className="px-4 py-2.5 text-ink-3">{row.module || '—'}</td>
                <td className="px-4 py-2.5 text-ink-3">{row.action || '—'}</td>
                <td className="mono max-w-[280px] truncate px-4 py-2.5 text-ink-3" title={row.target}>
                  {row.target || '—'}
                </td>
                <td className="mono px-4 py-2.5 text-[12px] text-mute">{row.ip || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {(audit.data?.items ?? []).length === 0 && !audit.isLoading && (
          <EmptyState title="暂无审计记录" description="产生操作后会自动写入" />
        )}
      </Panel>

      <div className="mt-3 flex items-center justify-between text-[12px] text-mute">
        <span>共 {total} 条</span>
        <div className="flex items-center gap-2">
          <Button size="sm" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>
            上一页
          </Button>
          <span className="mono">
            {page} / {maxPage}
          </span>
          <Button size="sm" disabled={page >= maxPage} onClick={() => setPage((value) => value + 1)}>
            下一页
          </Button>
        </div>
      </div>
    </div>
  )
}
