import { useQuery } from '@tanstack/react-query'
import { ExternalLink, Package } from 'lucide-react'
import { EmptyState, PageHeader } from '@/components/ui'
import { appApi } from './api'

/**
 * 应用门户。
 *
 * <p>只展示已上架的应用。BS 应用点击后新开入口地址，CS 应用提示需要通过客户端启动——
 * 这个区分来自 {@code type} 字段，而不是让用户自己判断。</p>
 *
 * @author lyra-cloud
 */
export default function PortalPage() {
  const apps = useQuery({
    queryKey: ['apps', 'portal'],
    queryFn: () => appApi.list({ page: 1, size: 100, status: 1 }),
  })

  return (
    <div className="p-5">
      <PageHeader title="应用门户" description="已上线的业务应用入口" />

      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
        {(apps.data?.items ?? []).map((app) => (
          <div
            key={app.id}
            className="group flex flex-col justify-between border border-line bg-paper-2 p-4 transition-colors hover:border-signal/60"
          >
            <div>
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center border border-line bg-paper text-[12px] text-signal">
                  {app.icon ? (
                    <img src={app.icon} alt="" className="h-full w-full object-cover" />
                  ) : (
                    app.name.slice(0, 1)
                  )}
                </span>
                <div className="min-w-0">
                  <div className="truncate text-[14px] text-ink">{app.name}</div>
                  <div className="mono text-[11px] text-mute">{app.appKey}</div>
                </div>
              </div>
              <div className="mt-3 line-clamp-2 text-[12px] leading-relaxed text-ink-3">
                {app.description || '暂无描述'}
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between">
              <span className="mono text-[11px] text-mute">{app.type}</span>
              {app.type === 'BS' && app.routerKey ? (
                <a
                  href={app.routerKey}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[12px] text-signal hover:underline"
                >
                  打开 <ExternalLink size={12} />
                </a>
              ) : (
                <span className="text-[11px] text-mute">需客户端启动</span>
              )}
            </div>
          </div>
        ))}
      </div>

      {(apps.data?.items ?? []).length === 0 && !apps.isLoading && (
        <EmptyState
          icon={<Package size={20} strokeWidth={1.2} />}
          title="暂无可用应用"
          description="管理员上架应用后会出现在这里"
        />
      )}
    </div>
  )
}
