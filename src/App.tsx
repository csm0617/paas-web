import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AppShell } from '@/app/AppShell'
import { Spinner } from '@/components/ui'
import { applySession, refreshSession } from '@/features/auth/api'
import { clearSession, currentToken, useSession } from '@/features/auth/session'
import { configureHttp } from '@/shared/api/http'

/**
 * 应用入口。
 *
 * <p><b>与旧版的差别</b></p>
 * <ul>
 *   <li>路由按新 API 的业务域重新组织，只有已完成的模块可进入；</li>
 *   <li>鉴权从「localStorage 里的厂商 token」改为「Bearer + HttpOnly 刷新令牌」；</li>
 *   <li>401 由 HTTP 客户端统一处理：先尝试刷新一次，失败才清会话并跳登录。</li>
 * </ul>
 *
 * @author lyra-cloud
 */

const LoginPage = lazy(() => import('@/features/auth/LoginPage'))
const ClusterOverviewPage = lazy(() => import('@/features/cluster/OverviewPage'))
const NodesPage = lazy(() => import('@/features/cluster/NodesPage'))
const EventsPage = lazy(() => import('@/features/cluster/EventsPage'))
const ServicesPage = lazy(() => import('@/features/workload/ServicesPage'))
const PodsPage = lazy(() => import('@/features/workload/PodsPage'))
const ConfigMapsPage = lazy(() => import('@/features/workload/ConfigMapsPage'))
const AutoscalersPage = lazy(() => import('@/features/workload/AutoscalersPage'))
const UsersPage = lazy(() => import('@/features/iam/UsersPage'))
const RolesPage = lazy(() => import('@/features/iam/RolesPage'))
const AuditPage = lazy(() => import('@/features/iam/AuditPage'))
const AppsPage = lazy(() => import('@/features/app/AppsPage'))
const PortalPage = lazy(() => import('@/features/app/PortalPage'))
const RegistryPage = lazy(() => import('@/features/registry/RegistryPage'))
const ObservabilityPage = lazy(() => import('@/features/observability/ObservabilityPage'))
const PlatformPage = lazy(() => import('@/features/platform/PlatformPage'))
const InfraPage = lazy(() => import('@/features/platform/InfraPage'))
const LicensePage = lazy(() => import('@/features/license/LicensePage'))
const FilePage = lazy(() => import('@/features/file/FilePage'))
const StoragePage = lazy(() => import('@/features/storage/StoragePage'))
const ResourcesPage = lazy(() => import('@/features/cluster/ResourcesPage'))
const NodeOpsPage = lazy(() => import('@/features/cluster/NodeOpsPage'))
const FrameworkPage = lazy(() => import('@/features/framework/FrameworkPage'))
const DatabasesPage = lazy(() => import('@/features/datastore/DatabasesPage'))
const PlaceholderPage = lazy(() => import('@/app/PlaceholderPage'))

/** HTTP 与 UI 状态的接线：http 层不直接依赖 store，避免循环引用。 */
configureHttp({
  token: currentToken,
  onUnauthorized: () => {
    clearSession()
    if (!window.location.pathname.startsWith('/login')) {
      const redirect = encodeURIComponent(window.location.pathname + window.location.search)
      window.location.replace(`/login?redirect=${redirect}`)
    }
  },
  refresh: async () => {
    try {
      const result = await refreshSession()
      applySession(result)
      return true
    } catch {
      clearSession()
      return false
    }
  },
})

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // 集群类数据由页面各自设置轮询间隔，这里只兜底重试次数
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 5_000,
    },
  },
})

function BootScreen() {
  return (
    <div className="flex h-screen flex-col items-center justify-center gap-3 bg-paper">
      <div className="flex items-center gap-2">
        <span className="flex h-7 w-7 items-center justify-center border border-signal text-[12px] font-semibold text-signal">
          L
        </span>
        <span className="num text-[22px] tracking-[0.08em] text-ink">LYRA CLOUD</span>
      </div>
      <div className="mono flex items-center gap-2 text-[11px] tracking-[0.2em] text-mute">
        <Spinner size={11} /> LOADING CONSOLE
      </div>
    </div>
  )
}

function RequireAuth() {
  const token = useSession((state) => state.token)
  const location = useLocation()
  if (!token) {
    const redirect = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`/login?redirect=${redirect}`} replace />
  }
  return <AppShell />
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Suspense fallback={<BootScreen />}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route element={<RequireAuth />}>
              <Route index element={<Navigate to="/cluster/overview" replace />} />
              <Route path="/cluster/overview" element={<ClusterOverviewPage />} />
              <Route path="/cluster/nodes" element={<NodesPage />} />
              <Route path="/cluster/events" element={<EventsPage />} />
              <Route path="/cluster/storage" element={<StoragePage />} />
              <Route path="/cluster/resources" element={<ResourcesPage />} />
              <Route path="/cluster/node-ops" element={<NodeOpsPage />} />
              <Route path="/framework" element={<FrameworkPage />} />
              <Route path="/workloads/services" element={<ServicesPage />} />
              <Route path="/workloads/pods" element={<PodsPage />} />
              <Route path="/workloads/config-maps" element={<ConfigMapsPage />} />
              <Route path="/workloads/autoscalers" element={<AutoscalersPage />} />
              <Route path="/iam/users" element={<UsersPage />} />
              <Route path="/iam/roles" element={<RolesPage />} />
              <Route path="/iam/audit" element={<AuditPage />} />
              <Route path="/apps" element={<AppsPage />} />
              <Route path="/portal" element={<PortalPage />} />
              <Route path="/registry" element={<RegistryPage />} />
              <Route path="/observability" element={<ObservabilityPage />} />
              <Route path="/platform" element={<PlatformPage />} />
              <Route path="/platform/infra" element={<InfraPage />} />
              <Route path="/platform/license" element={<LicensePage />} />
              <Route path="/files" element={<FilePage />} />
              <Route path="/databases" element={<DatabasesPage />} />
              <Route path="*" element={<PlaceholderPage />} />
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </QueryClientProvider>
  )
}
