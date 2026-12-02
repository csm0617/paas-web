import { useLocation } from 'react-router-dom'
import { Construction } from 'lucide-react'
import { PageHeader, Panel } from '@/components/ui'

/**
 * 未迁移模块的占位页。
 *
 * <p>显示当前路由与后端对应的领域，便于对照重构进度。
 * 相比返回 404，占位页让「功能还没做」与「路径写错」可以区分开。</p>
 *
 * @author lyra-cloud
 */
export default function PlaceholderPage() {
  const location = useLocation()
  return (
    <div className="p-5">
      <PageHeader title="模块重构中" description="该业务域的后端接口与页面正在按计划迁移" />
      <Panel className="mt-4">
        <div className="flex flex-col items-center gap-3 py-14 text-center">
          <Construction size={28} className="text-mute" strokeWidth={1.2} />
          <div className="text-[14px] text-ink">尚未接入新接口</div>
          <div className="mono text-[12px] text-mute">{location.pathname}</div>
          <div className="max-w-md text-[12px] leading-relaxed text-ink-3">
            当前可用模块：集群概览、节点管理、应用服务、容器实例。
            其余模块会在对应后端领域完成后逐个开放。
          </div>
        </div>
      </Panel>
    </div>
  )
}
