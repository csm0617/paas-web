import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  Activity,
  Boxes,
  Database,
  Network,
  Box,
  LayoutDashboard,
  LogOut,
  Package,
  Server,
  Gauge,
  Wrench,
  Settings,
  ShieldCheck,
  ScrollText,
  BadgeCheck,
  FolderOpen,
  HardDrive,
  Waypoints,
  Moon,
  Sun,
} from 'lucide-react'
import { logout } from '@/features/auth/api'
import { useSession } from '@/features/auth/session'
import { useTheme } from '@/stores/theme'

/**
 * 应用外壳。
 *
 * <p><b>设计</b>：导航按「业务域」组织，与后端 {@code /lyra-cloud/v1/{domain}} 一一对应。
 * 尚未迁移的模块显示为禁用态并标注「重构中」，而不是给一个点进去 404 的入口——
 * 让可用范围一眼可见，比隐藏入口更诚实。</p>
 *
 * <p><b>扩展</b>：新模块上线时把 {@code ready} 改为 true 并补路由即可，
 * 菜单结构不需要重新设计。</p>
 *
 * @author lyra-cloud
 */
const NAV = [
  { group: '集群', items: [
    { to: '/cluster/overview', label: '集群概览', icon: LayoutDashboard, ready: true },
    { to: '/cluster/nodes', label: '节点管理', icon: Server, ready: true },
    { to: '/cluster/resources', label: '资源总览', icon: Gauge, ready: true },
    { to: '/cluster/node-ops', label: '节点运维', icon: Wrench, ready: true },
    { to: '/cluster/events', label: '集群事件', icon: Activity, ready: true },
    { to: '/cluster/storage', label: '存储卷', icon: HardDrive, ready: true },
  ] },
  { group: '工作负载', items: [
    { to: '/workloads/services', label: '应用服务', icon: Boxes, ready: true },
    { to: '/workloads/pods', label: '容器实例', icon: Box, ready: true },
    { to: '/workloads/config-maps', label: '配置组', icon: Settings, ready: true },
    { to: '/workloads/autoscalers', label: '自动伸缩', icon: Waypoints, ready: true },
  ] },
  { group: '权限', items: [
    { to: '/iam/users', label: '用户管理', icon: ShieldCheck, ready: true },
    { to: '/iam/roles', label: '角色权限', icon: ShieldCheck, ready: true },
    { to: '/iam/audit', label: '操作审计', icon: ScrollText, ready: true },
  ] },
  { group: '平台', items: [
    { to: '/apps', label: '应用目录', icon: Boxes, ready: true },
    { to: '/portal', label: '应用门户', icon: Package, ready: true },
    { to: '/registry', label: '镜像仓库', icon: Box, ready: true },
    { to: '/observability', label: '监控告警', icon: Activity, ready: true },
    { to: '/platform', label: '平台设置', icon: Settings, ready: true },
    { to: '/platform/infra', label: '网络与备份', icon: Network, ready: true },
    { to: '/platform/license', label: '授权管理', icon: BadgeCheck, ready: true },
    { to: '/framework', label: '框架服务', icon: Boxes, ready: true },
    { to: '/databases', label: '数据库服务', icon: Database, ready: true },
    { to: '/files', label: '文件管理', icon: FolderOpen, ready: true },
  ] },
] as const

export function AppShell() {
  const navigate = useNavigate()
  const user = useSession((state) => state.user)
  const role = useSession((state) => state.role)
  const { mode, setMode } = useTheme()

  async function signOut() {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="flex h-screen bg-paper text-ink">
      <aside className="flex w-[216px] flex-none flex-col border-r border-line bg-paper-2">
        <div className="flex h-[56px] items-center gap-2 border-b border-line px-4">
          <span className="flex h-6 w-6 items-center justify-center border border-signal text-[11px] font-semibold text-signal">
            L
          </span>
          <div className="leading-tight">
            <div className="text-[13px] font-semibold tracking-wide">LYRA CLOUD</div>
            <div className="mono text-[10px] tracking-[0.2em] text-mute">CONSOLE</div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto py-3">
          {NAV.map((section) => (
            <div key={section.group} className="mb-4">
              <div className="label px-4 pb-1.5">{section.group}</div>
              {section.items.map((item) => {
                const Icon = item.icon
                if (!item.ready) {
                  return (
                    <div
                      key={item.to}
                      className="mx-2 flex cursor-not-allowed items-center gap-2.5 px-2.5 py-2 text-[13px] text-mute/50"
                      title="该模块正在重构"
                    >
                      <Icon size={15} />
                      <span className="flex-1">{item.label}</span>
                      <span className="mono text-[9px] tracking-wider">SOON</span>
                    </div>
                  )
                }
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      `mx-2 flex items-center gap-2.5 px-2.5 py-2 text-[13px] transition-colors ${
                        isActive
                          ? 'bg-paper-3 text-ink shadow-[inset_2px_0_0_var(--color-signal)]'
                          : 'text-ink-3 hover:bg-paper-3 hover:text-ink'
                      }`
                    }
                  >
                    <Icon size={15} />
                    <span>{item.label}</span>
                  </NavLink>
                )
              })}
            </div>
          ))}
        </nav>

        <div className="border-t border-line px-4 py-3">
          <div className="truncate text-[13px]">{user?.nickname || user?.username || '未登录'}</div>
          <div className="mono mt-0.5 truncate text-[11px] text-mute">{role?.name || '—'}</div>

          <div className="mt-2.5 flex items-center gap-px border border-line bg-paper-3 p-px">
            <button
              type="button"
              onClick={() => setMode('light')}
              aria-pressed={mode === 'light'}
              className={`flex h-6 flex-1 items-center justify-center gap-1 text-[12px] transition-colors ${
                mode === 'light' ? 'bg-paper-2 text-ink shadow-sm' : 'text-mute hover:text-ink'
              }`}
            >
              <Sun size={12} /> 浅色
            </button>
            <button
              type="button"
              onClick={() => setMode('dark')}
              aria-pressed={mode === 'dark'}
              className={`flex h-6 flex-1 items-center justify-center gap-1 text-[12px] transition-colors ${
                mode === 'dark' ? 'bg-paper-2 text-ink shadow-sm' : 'text-mute hover:text-ink'
              }`}
            >
              <Moon size={12} /> 深色
            </button>
          </div>

          <button
            onClick={signOut}
            className="mt-2.5 flex items-center gap-1.5 text-[12px] text-mute hover:text-signal"
          >
            <LogOut size={13} /> 退出登录
          </button>
        </div>
      </aside>

      <main className="min-w-0 flex-1 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  )
}
