import * as Dialog from '@radix-ui/react-dialog'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeftRight,
  ArrowRight,
  BarChart3,
  BellRing,
  BookOpen,
  Boxes,
  Car,
  ChevronDown,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ClipboardList,
  Cloud,
  CloudUpload,
  Compass,
  Database,
  FileArchive,
  FileText,
  GitFork,
  Grid2X2,
  HardDrive,
  Inbox,
  Languages,
  Layers,
  List,
  LogOut,
  Menu,
  Monitor,
  Moon,
  Network,
  Rocket,
  RotateCcw,
  Search,
  Settings,
  Sun,
  Settings2,
  ShieldCheck,
  Tag,
  Trash2,
  UserRound,
  Users,
  Wrench,
  X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { motion } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { api, errorMessage } from '@/lib/api'
import { cn } from '@/lib/utils'
import { useTheme } from '@/stores/theme'
import { findNav, flatNav, navigation, type NavItem } from '@/navigation'
import { useAuthStore } from '@/stores/auth'
import { toast } from '@/stores/toast'
import type { ImageProject, UserInfo } from '@/types'
import { Button, Field, Modal, ToastHost, useConfirm } from '@/components/ui'
import {
  LanguageModal,
  ModeSwitchModal,
  SettingsModal,
  UnifiedAuthModal,
} from '@/components/settings/PlatformSettings'

/* ------------------------------------------------------------------ */
/* Module icons                                                        */
/* ------------------------------------------------------------------ */
const moduleIcons: Record<string, LucideIcon> = {
  '01': Monitor,
  '02': Layers,
  '03': Grid2X2,
  '04': Network,
  '05': HardDrive,
  '06': ShieldCheck,
  '07': Users,
  '08': Wrench,
  '09': Database,
}

/* ------------------------------------------------------------------ */
/* Profile modal                                                       */
/* ------------------------------------------------------------------ */
function ProfileModal({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const user = useAuthStore((state) => state.user)
  const setUser = useAuthStore((state) => state.setUser)
  const [form, setForm] = useState({ nickname: '', email: '', phone: '', desc: '', password: '' })

  const detailQuery = useQuery({
    queryKey: ['profile-detail', user?.id],
    queryFn: () => api.get<UserInfo>('/v1/user/detailByUserId', { userId: user?.id }),
    enabled: open && !!user?.id,
  })
  const detail = detailQuery.data

  useEffect(() => {
    if (!detail) return
    setForm({
      nickname: detail.nickname || '',
      email: detail.email || '',
      phone: detail.phone || '',
      desc: detail.desc || '',
      password: '',
    })
  }, [detail])

  const mutation = useMutation({
    mutationFn: () => {
      const subRoleList = detail?.subRoles ?? []
      return api.put(`/v1/user/${user?.id}`, {
        username: user?.username,
        nickname: form.nickname.trim() || null,
        email: form.email.trim() || null,
        phone: form.phone.trim() || null,
        desc: form.desc.trim(),
        status: 1,
        avatar: detail?.avatar ?? null,
        roleListKey: (detail?.belongRole ?? []).map((item) => item.key).filter(Boolean),
        userListKey: subRoleList
          .map((item) => (typeof item === 'string' ? item : item.name || ''))
          .filter(Boolean),
        ...(form.password ? { password: form.password } : {}),
      })
    },
    onSuccess: () => {
      toast.success('个人信息已更新')
      if (user) {
        setUser({
          ...user,
          nickname: form.nickname.trim() || null,
          email: form.email.trim() || null,
          phone: form.phone.trim() || null,
          desc: form.desc.trim(),
        })
      }
      onOpenChange(false)
    },
    onError: (error) => toast.error('保存失败', errorMessage(error)),
  })

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      kicker="IDENTITY / PROFILE"
      title="个人设置"
      description="修改昵称、联系方式与密码。密码留空表示保持原密码不变。"
      width={480}
      footer={
        <>
          <Button size="sm" onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button size="sm" variant="primary" loading={mutation.isPending} onClick={() => mutation.mutate()}>
            保存修改
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="登录账户">
          <input className="field font-mono" value={user?.username || ''} disabled />
        </Field>
        <Field label="昵称">
          <input
            className="field"
            value={form.nickname}
            onChange={(event) => setForm({ ...form, nickname: event.target.value })}
            placeholder="显示名称"
          />
        </Field>
        <Field label="邮箱">
          <input
            className="field"
            value={form.email}
            onChange={(event) => setForm({ ...form, email: event.target.value })}
            placeholder="name@example.com"
          />
        </Field>
        <Field label="手机号">
          <input
            className="field font-mono"
            value={form.phone}
            onChange={(event) => setForm({ ...form, phone: event.target.value })}
            placeholder="联系方式"
          />
        </Field>
        <Field label="描述" className="sm:col-span-2">
          <input
            className="field"
            value={form.desc}
            onChange={(event) => setForm({ ...form, desc: event.target.value })}
            placeholder="职责或备注"
          />
        </Field>
        <Field label="新密码" className="sm:col-span-2" hint="留空则保持原密码">
          <input
            className="field"
            type="password"
            value={form.password}
            onChange={(event) => setForm({ ...form, password: event.target.value })}
            placeholder="••••••"
          />
        </Field>
      </div>
    </Modal>
  )
}

/* ------------------------------------------------------------------ */
/* Platform header                                                     */
/* ------------------------------------------------------------------ */
function PlatformHeader({
  onOpenPalette,
  onOpenMenu,
  onOpenQuickStart,
}: {
  onOpenPalette: () => void
  onOpenMenu: () => void
  onOpenQuickStart: () => void
}) {
  const navigate = useNavigate()
  const user = useAuthStore((state) => state.user)
  const clear = useAuthStore((state) => state.clear)
  const confirm = useConfirm()
  const { mode: themeMode, toggle: toggleTheme } = useTheme()
  const [profileOpen, setProfileOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [authOpen, setAuthOpen] = useState(false)
  const [modeOpen, setModeOpen] = useState(false)
  const [langOpen, setLangOpen] = useState(false)
  const modeQuery = useQuery({
    queryKey: ['mode-current'],
    queryFn: () => api.get<{ mode?: string; modeName?: string; type?: number }>('/v1/mode/current'),
    staleTime: 60_000,
    retry: 0,
  })

  async function logout() {
    const ok = await confirm({
      title: '注销登录',
      description: '确认注销登录？',
      confirmText: '确认',
      danger: true,
    })
    if (!ok) return
    try {
      await api.post('/v1/user/logout')
    } catch {
      /* ignore */
    }
    clear()
    navigate('/user/login', { replace: true })
  }

  return (
    <header className="relative z-30 flex h-10 flex-none items-center justify-center border-b border-line bg-paper-2 px-4">
      <button
        className="absolute left-3 flex h-7 w-7 items-center justify-center rounded border border-line-strong text-ink-3 lg:hidden"
        onClick={onOpenMenu}
        aria-label="打开菜单"
      >
        <Menu size={14} />
      </button>

      <span className="select-none truncate text-[15px] font-semibold tracking-[0.06em] text-ink">
        微服务公共平台
      </span>

      <div className="absolute right-3 flex items-center gap-2">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={themeMode === 'dark' ? '切换到浅色' : '切换到深色'}
          title={themeMode === 'dark' ? '切换到浅色' : '切换到深色'}
          className="flex h-7 w-7 items-center justify-center rounded text-ink-3 transition-colors hover:bg-hover hover:text-ink"
        >
          {themeMode === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </button>
        {modeQuery.data?.modeName && (
          <span className="hidden text-[13px] text-signal sm:block">{modeQuery.data.modeName}</span>
        )}
        <button
          type="button"
          onClick={() => setProfileOpen(true)}
          className="text-[13px] text-ink-2 outline-none transition-colors hover:text-signal"
        >
          {user?.username || '未登录'}
        </button>

        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <button
              aria-label="平台设置"
              className="flex h-7 w-7 items-center justify-center rounded text-ink-3 outline-none transition-colors hover:bg-hover hover:text-ink data-[state=open]:bg-hover data-[state=open]:text-ink"
            >
              <Settings size={17} />
            </button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              align="end"
              sideOffset={6}
              className="z-[75] w-[104px] rounded border border-line bg-paper-2 py-1 shadow-[0_10px_30px_rgba(0,0,0,0.45)]"
            >
              <DropdownMenu.Item
                onSelect={() => setSettingsOpen(true)}
                className="flex cursor-pointer items-center gap-2 px-3 py-2 text-[13px] text-ink-3 outline-none data-[highlighted]:bg-hover data-[highlighted]:text-ink"
              >
                <Settings2 size={13} /> 设置
              </DropdownMenu.Item>
              <DropdownMenu.Item
                onSelect={() => setAuthOpen(true)}
                className="flex cursor-pointer items-center gap-2 px-3 py-2 text-[13px] text-ink-3 outline-none data-[highlighted]:bg-hover data-[highlighted]:text-ink"
              >
                <ShieldCheck size={13} /> 统一授权
              </DropdownMenu.Item>
              <DropdownMenu.Item
                onSelect={() => navigate('/setting/version')}
                className="flex cursor-pointer items-center gap-2 px-3 py-2 text-[13px] text-ink-3 outline-none data-[highlighted]:bg-hover data-[highlighted]:text-ink"
              >
                <Tag size={13} /> 平台版本
              </DropdownMenu.Item>
              <DropdownMenu.Item
                onSelect={onOpenQuickStart}
                className="flex cursor-pointer items-center gap-2 px-3 py-2 text-[13px] text-ink-3 outline-none data-[highlighted]:bg-hover data-[highlighted]:text-ink"
              >
                <Rocket size={13} /> 快速入门
              </DropdownMenu.Item>
              <DropdownMenu.Item
                onSelect={() => setModeOpen(true)}
                className="flex cursor-pointer items-center gap-2 px-3 py-2 text-[13px] text-ink-3 outline-none data-[highlighted]:bg-hover data-[highlighted]:text-ink"
              >
                <ArrowLeftRight size={13} /> 切换模式
              </DropdownMenu.Item>
              <DropdownMenu.Item
                onSelect={() => setLangOpen(true)}
                className="flex cursor-pointer items-center gap-2 px-3 py-2 text-[13px] text-ink-3 outline-none data-[highlighted]:bg-hover data-[highlighted]:text-ink"
              >
                <Languages size={13} /> 语言
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
        <button
          onClick={logout}
          aria-label="退出登录"
          className="flex h-7 w-7 items-center justify-center rounded text-ink-3 transition-colors hover:bg-hover hover:text-ink"
        >
          <LogOut size={17} />
        </button>
      </div>

      <ProfileModal open={profileOpen} onOpenChange={setProfileOpen} />
      <SettingsModal open={settingsOpen} onOpenChange={setSettingsOpen} />
      <UnifiedAuthModal open={authOpen} onOpenChange={setAuthOpen} />
      <ModeSwitchModal open={modeOpen} onOpenChange={setModeOpen} />
      <LanguageModal open={langOpen} onOpenChange={setLangOpen} />
    </header>
  )
}

/* ------------------------------------------------------------------ */
/* Module bar                                                          */
/* ------------------------------------------------------------------ */
function ModuleBar({ activeIndex }: { activeIndex: string }) {
  const navigate = useNavigate()
  return (
    <nav className="scrollbar-thin flex h-[87px] flex-none items-start gap-0 overflow-x-auto border-b border-line bg-nav px-[10px] pt-4">
      {navigation.map((group) => {
        const Icon = moduleIcons[group.index] ?? Monitor
        const active = activeIndex === group.index
        const target = group.items.find((item) => !item.hidden) ?? group.items[0]
        return (
          <button
            key={group.index}
            onClick={() => navigate(target.path)}
            className={cn(
              'flex h-[60px] w-[72px] flex-none flex-col items-center justify-center gap-1 rounded-[3px] border-0 text-[14px] transition-colors',
              active
                ? 'bg-hover text-ink'
                : 'text-ink-3 hover:bg-hover hover:text-ink',
            )}
          >
            <Icon size={26} strokeWidth={1.5} className={active ? 'text-signal' : 'text-ink-3'} />
            <span className="truncate">{group.label}</span>
          </button>
        )
      })}
    </nav>
  )
}

/* ------------------------------------------------------------------ */
/* Context sidebar                                                     */
/* ------------------------------------------------------------------ */
const navIcons: Record<string, LucideIcon> = {
  // 全局概览
  系统概览: Network,
  资源统计: BarChart3,
  驾驶舱: Car,
  // 镜像管理
  镜像构建: CloudUpload,
  镜像仓库: FileArchive,
  // 应用管理
  容器概览: Boxes,
  应用配置: Grid2X2,
  工作负载: GitFork,
  // 网络管理
  服务发现: Cloud,
  虚拟IP: Compass,
  // 存储管理
  本地存储: Inbox,
  持久卷: Inbox,
  持久卷申领: Inbox,
  // 权限管理
  用户管理: UserRound,
  席位管理: BookOpen,
  子角色管理: BookOpen,
  行为审计: ClipboardList,
  // 运维管理
  状态监控: Monitor,
  框架服务: Cloud,
  平台备份还原: RotateCcw,
  告警设置: Settings2,
  告警记录: BellRing,
  白名单: List,
  // 数据库管理
  数据库信息: Database,
  数据库用户: UserRound,
  SQL日志: FileText,
}

function Sidebar({
  groupIndex,
  onNavigate,
  collapsed,
  onToggleCollapse,
}: {
  groupIndex: string
  onNavigate?: () => void
  collapsed?: boolean
  onToggleCollapse?: () => void
}) {
  const location = useLocation()
  const navigate = useNavigate()
  const user = useAuthStore((state) => state.user)
  const role = useAuthStore((state) => state.role)
  const confirm = useConfirm()
  // 登录接口不返回 belongUsers，退回用门户角色名判断
  const isOpsAdmin =
    user?.username !== 'admin' &&
    ((user?.belongUsers ?? []).includes('运维管理员') || role?.name === '运维管理员')
  const group = navigation.find((item) => item.index === groupIndex) ?? navigation[0]
  const activeNav = findNav(location.pathname)
  const [closedGroups, setClosedGroups] = useState<Record<string, boolean>>({})
  const queryClient = useQueryClient()
  const [mirrorOpen, setMirrorOpen] = useState(true)
  const [projectModal, setProjectModal] = useState(false)
  const [projectName, setProjectName] = useState('')
  // 侧栏收起时，悬停图标弹出的功能浮层
  const [flyout, setFlyout] = useState<{
    top: number
    left: number
    label: string
    kind: 'nav' | 'mirror'
    links: Array<{ label: string; path: string; active?: boolean; projectId?: number }>
  } | null>(null)
  const flyoutTimer = useRef<number | null>(null)

  function cancelFlyoutClose() {
    if (flyoutTimer.current !== null) {
      window.clearTimeout(flyoutTimer.current)
      flyoutTimer.current = null
    }
  }

  function scheduleFlyoutClose() {
    cancelFlyoutClose()
    flyoutTimer.current = window.setTimeout(() => setFlyout(null), 120)
  }

  function openFlyout(el: HTMLElement, item: NavItem) {
    if (!collapsed) return
    cancelFlyoutClose()
    const rect = el.getBoundingClientRect()
    const aside = el.closest('aside')
    const left = (aside?.getBoundingClientRect().right ?? rect.right) + 4
    if (item.path === '/mirror/group') {
      setFlyout({
        top: rect.top,
        left,
        label: item.label,
        kind: 'mirror',
        links: projects.map((project) => ({
          label: project.name,
          path: `/mirror/group/${project.name}`,
          active: location.pathname === `/mirror/group/${project.name}`,
          projectId: project.project_id,
        })),
      })
      return
    }
    setFlyout({
      top: rect.top,
      left,
      label: item.label,
      kind: 'nav',
      links: (item.children ?? [])
        .filter((child) => !child.hidden)
        .map((child) => ({
          label: child.label,
          path: child.path,
          active: location.pathname === child.path,
        })),
    })
  }

  useEffect(() => () => cancelFlyoutClose(), [])
  useEffect(() => {
    if (!collapsed) setFlyout(null)
  }, [collapsed])

  const projectsQuery = useQuery({
    queryKey: ['image-projects'],
    queryFn: () => api.get<{ list: ImageProject[]; total: number }>('/v1/image/projectList', { page: 1, size: 999 }),
    enabled: groupIndex === '02',
  })
  const projects = projectsQuery.data?.list ?? []

  const createProject = useMutation({
    mutationFn: () => api.post('/v1/image/project', undefined, { name: projectName.trim() }),
    onSuccess: () => {
      toast.success('仓库组已创建')
      setProjectModal(false)
      setProjectName('')
      queryClient.invalidateQueries({ queryKey: ['image-projects'] })
    },
    onError: (error) => toast.error('创建失败', errorMessage(error)),
  })

  const deleteProject = useMutation({
    mutationFn: (projectId: number) => api.del('/v1/image/project', undefined, { projectId }),
    onSuccess: () => {
      toast.success('仓库组已删除')
      queryClient.invalidateQueries({ queryKey: ['image-projects'] })
    },
    onError: (error) => toast.error('删除失败', errorMessage(error)),
  })

  async function removeProject(project: ImageProject) {
    const ok = await confirm({
      title: '删除仓库组',
      description: '确认是否删除该仓库组？删除之后，某些服务可能将会无法重新启动！',
      danger: true,
      confirmText: '确认',
    })
    if (ok) deleteProject.mutate(project.project_id)
  }

  useEffect(() => {
    const parent = group.items.find((item) => item.children?.some((child) => child.path === activeNav?.path))
    if (!parent) return
    setClosedGroups((prev) => (prev[parent.label] ? { ...prev, [parent.label]: false } : prev))
  }, [activeNav?.path, group.items])

  return (
    <div className={cn('flex h-full flex-col border-r border-line bg-nav', collapsed && 'sidebar-collapsed')}>
      <nav className="scrollbar-thin flex-1 overflow-y-auto px-2.5 pb-2 pt-5">
        {group.items
          .filter((item) => !item.hidden && !(isOpsAdmin && item.path.startsWith('/ops/Backup-sync')))
          .map((item) => {
            const Icon = navIcons[item.label]
            if (item.path === '/mirror/group') {
              return (
                <div key={item.path}>
                  <button
                    onClick={() => {
                      if (collapsed) {
                        navigate('/mirror/group')
                        onNavigate?.()
                        return
                      }
                      setMirrorOpen((value) => !value)
                    }}
                    onMouseEnter={(event) => openFlyout(event.currentTarget, item)}
                    onMouseLeave={scheduleFlyoutClose}
                    className={cn(
                      'flex h-10 w-full items-center gap-2 px-5 text-left text-[14px] transition-colors',
                      activeNav?.path === item.path
                        ? 'bg-active text-signal'
                        : 'text-ink-3 hover:text-ink',
                    )}
                  >
                    {Icon && <Icon size={14} className="flex-none text-signal" />}
                    <span className="flex-1 truncate">{item.label}</span>
                    {!collapsed && (mirrorOpen ? <ChevronDown size={11} /> : <ChevronRight size={11} />)}
                  </button>
                  {mirrorOpen && (
                    <>
                      {projects.map((project) => (
                        <div key={project.project_id} className="group/project relative">
                          <NavLink
                            to={`/mirror/group/${project.name}`}
                            onClick={onNavigate}
                            className={({ isActive }) => cn('nav-item pl-8 pr-8', isActive && 'active')}
                          >
                            <span className="flex-1 truncate">{project.name}</span>
                          </NavLink>
                          {!collapsed && (
                            <button
                              type="button"
                              aria-label="删除仓库组"
                              onClick={() => removeProject(project)}
                              className="absolute right-3 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center text-ink-3 transition-colors hover:text-danger"
                            >
                              <Trash2 size={12} />
                            </button>
                          )}
                        </div>
                      ))}
                      <button
                        onClick={() => setProjectModal(true)}
                        className="nav-item w-full pl-8 text-left"
                      >
                        新增仓库组
                      </button>
                    </>
                  )}
                </div>
              )
            }
            if (item.children?.length) {
              const activeInside =
                item.children.some((child) => child.path === activeNav?.path) || item.path === activeNav?.path
              const open = closedGroups[item.label] === undefined ? activeInside : !closedGroups[item.label]
              return (
                <div key={item.label}>
                  <button
                    onClick={() => {
                      // 分类节点（如「状态监控」）只展开/收起，不导航，避免进入没有内容的父级路由
                      if (item.category) {
                        setClosedGroups((prev) => ({ ...prev, [item.label]: open }))
                        return
                      }
                      setClosedGroups((prev) => ({ ...prev, [item.label]: false }))
                      navigate(item.path)
                      onNavigate?.()
                    }}
                    onMouseEnter={(event) => openFlyout(event.currentTarget, item)}
                    onMouseLeave={scheduleFlyoutClose}
                    className={cn(
                      'flex h-10 w-full items-center gap-2 px-5 text-left text-[14px] transition-colors',
                      !item.category && item.path === activeNav?.path ? 'bg-active text-signal' : 'text-ink-3 hover:text-ink',
                    )}
                  >
                    {Icon && <Icon size={14} className="flex-none text-signal" />}
                    <span className="flex-1 truncate">{item.label}</span>
                    {!collapsed && (
                      <span
                        className="flex h-6 w-5 items-center justify-center"
                        onClick={(event) => {
                          event.stopPropagation()
                          setClosedGroups((prev) => ({ ...prev, [item.label]: open }))
                        }}
                      >
                        {open ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                      </span>
                    )}
                  </button>
                  {open &&
                    item.children
                      .filter((child) => !child.hidden)
                      .map((child) => (
                        <NavLink
                          key={child.path + child.label}
                          to={child.path}
                          onClick={onNavigate}
                          className={() =>
                            cn('nav-item pl-8', activeNav?.path === child.path && 'active')
                          }
                        >
                          <span className="flex-1 truncate">{child.label}</span>
                        </NavLink>
                      ))}
                </div>
              )
            }
            return (
              <NavLink
                key={item.path}
                to={item.path}
                onClick={onNavigate}
                onMouseEnter={(event) => openFlyout(event.currentTarget, item)}
                onMouseLeave={scheduleFlyoutClose}
                className={() => cn('nav-item', activeNav?.path === item.path && 'active')}
              >
                {Icon && <Icon size={14} className="flex-none text-signal" />}
                <span className="flex-1 truncate">{item.label}</span>
              </NavLink>
            )
          })}
      </nav>
      <div className="flex h-12 flex-none items-center justify-center border-t border-line">
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? '展开菜单' : '收起菜单'}
          className="flex h-8 w-8 items-center justify-center rounded text-ink-3 transition-colors hover:bg-hover hover:text-ink"
        >
          {collapsed ? <ChevronsRight size={16} /> : <ChevronsLeft size={16} />}
        </button>
      </div>

      {flyout &&
        createPortal(
          <div
            className="fixed z-[70] w-[160px] rounded-[2px] border border-line bg-paper-2 py-1 shadow-[0_10px_30px_rgba(0,0,0,0.45)]"
            style={{ top: flyout.top, left: flyout.left }}
            onMouseEnter={cancelFlyoutClose}
            onMouseLeave={scheduleFlyoutClose}
          >
            {flyout.links.length > 0 ? (
              flyout.links.map((link) => {
                const project =
                  flyout.kind === 'mirror' && link.projectId !== undefined
                    ? projects.find((item) => item.project_id === link.projectId)
                    : undefined
                return (
                  <div
                    key={link.path}
                    className={cn(
                      'flex h-10 items-center pr-2 transition-colors hover:bg-hover',
                      link.active && 'bg-signal',
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setFlyout(null)
                        navigate(link.path)
                        onNavigate?.()
                      }}
                      className={cn(
                        'min-w-0 flex-1 truncate px-4 text-left text-[14px] transition-colors hover:text-ink',
                        link.active ? 'text-signal' : 'text-ink-3',
                      )}
                    >
                      {link.label}
                    </button>
                    {project && (
                      <button
                        type="button"
                        aria-label="删除仓库组"
                        onClick={() => {
                          setFlyout(null)
                          removeProject(project)
                        }}
                        className="flex h-5 w-5 flex-none items-center justify-center text-ink-3 transition-colors hover:text-danger"
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                )
              })
            ) : (
              <div className="px-4 py-2.5 text-[14px] text-ink">{flyout.label}</div>
            )}
            {flyout.kind === 'mirror' && (
              <button
                type="button"
                onClick={() => {
                  setFlyout(null)
                  setProjectModal(true)
                }}
                className="mt-1 flex h-10 w-full items-center px-4 text-left text-[14px] text-ink-3 transition-colors hover:text-ink"
              >
                新增仓库组
              </button>
            )}
          </div>,
          document.body,
        )}

      <Modal
        open={projectModal}
        onOpenChange={(open) => {
          setProjectModal(open)
          if (!open) setProjectName('')
        }}
        title="创建仓库组"
        width={460}
        titleAlign="center"
        headerStyle={{ background: 'var(--color-head)', borderBottomColor: 'var(--color-line)' }}
        bodyStyle={{ padding: 20 }}
        footerClassName="border-t-0 bg-transparent"
        footer={
          <>
            <Button size="sm" onClick={() => setProjectModal(false)}>
              取消
            </Button>
            <Button
              size="sm"
              variant="signal"
              disabled={!projectName.trim()}
              loading={createProject.isPending}
              onClick={() => createProject.mutate()}
            >
              确定
            </Button>
          </>
        }
      >
        <Field label="仓库组名称" required>
          <input
            className="field"
            autoFocus
            value={projectName}
            onChange={(event) => setProjectName(event.target.value)}
            placeholder="请输入仓库组名称"
          />
        </Field>
      </Modal>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Command palette                                                     */
/* ------------------------------------------------------------------ */
function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const navigate = useNavigate()

  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    return flatNav.filter(
      (item) =>
        !q ||
        item.label.toLowerCase().includes(q) ||
        item.en.toLowerCase().includes(q) ||
        item.path.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q),
    )
  }, [query])

  useEffect(() => {
    setActive(0)
  }, [query, open])

  function go(item: (typeof flatNav)[number]) {
    navigate(item.path)
    onOpenChange(false)
    setQuery('')
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay fixed inset-0 z-[85] bg-black/55" />
        <Dialog.Content className="dialog-content fixed left-1/2 top-[16%] z-[86] w-[calc(100vw-32px)] max-w-[560px] -translate-x-1/2 rounded border border-line bg-paper-2 shadow-[0_18px_48px_rgba(0,0,0,0.55)] outline-none">
          <Dialog.Title className="sr-only">检索功能</Dialog.Title>
          <div className="flex items-center gap-3 border-b border-line px-4 py-2.5">
            <Search size={15} className="text-mute" />
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'ArrowDown') {
                  event.preventDefault()
                  setActive((prev) => Math.min(results.length - 1, prev + 1))
                }
                if (event.key === 'ArrowUp') {
                  event.preventDefault()
                  setActive((prev) => Math.max(0, prev - 1))
                }
                if (event.key === 'Enter' && results[active]) {
                  event.preventDefault()
                  go(results[active])
                }
              }}
              placeholder="输入模块名 / 英文标识 / 路径…"
              className="h-8 flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-mute"
            />
            <span className="key">ESC</span>
          </div>
          <div className="max-h-[52vh] overflow-y-auto py-1">
            {results.length === 0 && (
              <div className="px-4 py-8 text-center text-[14px] text-mute">未找到匹配的功能</div>
            )}
            {results.map((item, index) => (
              <button
                key={item.path}
                onMouseEnter={() => setActive(index)}
                onClick={() => go(item)}
                className={cn(
                  'mx-1 flex w-[calc(100%-8px)] items-center gap-3 rounded px-3 py-2 text-left transition-colors',
                  index === active ? 'bg-active text-signal' : 'text-ink-3 hover:bg-hover',
                )}
              >
                <span className={cn('text-[12px]', index === active ? 'text-signal' : 'text-mute')}>
                  {item.group.label}
                </span>
                <span className="flex-1 text-[14px]">{item.label}</span>
                <span className={cn('text-[12px]', index === active ? 'text-signal' : 'text-mute')}>
                  {item.en}
                </span>
                <ArrowRight size={12} className={index === active ? 'text-signal' : 'text-line-strong'} />
              </button>
            ))}
          </div>
          <div className="flex items-center justify-between border-t border-line px-4 py-2">
            <span className="text-[12px] text-mute">↑↓ 导航 · ENTER 跳转</span>
            <span className="text-[12px] text-mute">{results.length} 个结果</span>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

/* ------------------------------------------------------------------ */
/* Quick start                                                        */
/* ------------------------------------------------------------------ */
const quickStartSteps = [
  { code: '01', title: '准备镜像', desc: '在镜像构建中上传或构建业务镜像，并推送到镜像仓库。', path: '/mirror/list' },
  { code: '02', title: '登记应用', desc: '在应用管理中新建应用，绑定镜像、端口与访问入口。', path: '/software/application' },
  { code: '03', title: '配置服务', desc: '调整环境变量、健康检查、存储挂载与节点调度策略。', path: '/software/application/service-params' },
  { code: '04', title: '观察运行', desc: '在资源概览与容器页面确认副本、日志与资源水位。', path: '/ops/status-monitor/resources' },
]

function QuickStartModal({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: (status: number) => api.post('/v1/pub/updateQuickStart', undefined, { status }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['quick-start'] }),
  })

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      kicker="GUIDE / QUICK START"
      title="快速开始"
      description="四步完成一次业务应用的上线流程。点击任一步骤可直接进入对应功能页。"
      width={600}
      footer={
        <>
          <Button size="sm" onClick={() => onOpenChange(false)}>
            稍后再说
          </Button>
          <Button
            size="sm"
            variant="primary"
            loading={mutation.isPending}
            onClick={() => {
              mutation.mutate(1)
              onOpenChange(false)
            }}
          >
            开始使用
          </Button>
        </>
      }
    >
      <div className="divide-y divide-line">
        {quickStartSteps.map((step) => (
          <button
            key={step.code}
            className="group flex w-full items-start gap-3 px-1 py-3 text-left transition-colors hover:bg-hover"
            onClick={() => {
              navigate(step.path)
              onOpenChange(false)
            }}
          >
            <span className="mono mt-0.5 flex h-6 w-6 flex-none items-center justify-center rounded border border-line-strong text-[12px] text-ink-3">
              {step.code}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2 text-[14px] font-medium text-ink">
                {step.title}
                <ArrowRight size={10} className="text-mute transition-transform group-hover:translate-x-0.5" />
              </span>
              <span className="mt-1 block text-[12px] leading-relaxed text-mute">{step.desc}</span>
            </span>
          </button>
        ))}
      </div>
    </Modal>
  )
}

/* ------------------------------------------------------------------ */
/* 授权试用提示                                                        */
/* ------------------------------------------------------------------ */
interface LicenceBannerData {
  authStatus?: boolean
  expired?: boolean
  trialPeriod?: number
  currentTime?: number
  daysRemaining?: number
}

function LicenseBanner({ onAuthorize }: { onAuthorize: () => void }) {
  const forced = useRef(false)
  const licenceQuery = useQuery({
    queryKey: ['licence-banner'],
    queryFn: () => api.get<LicenceBannerData>('/v1/licence/info'),
    refetchInterval: 30_000,
    retry: false,
  })
  const data = licenceQuery.data
  const trialDays =
    data?.trialPeriod !== undefined && data?.currentTime !== undefined
      ? Math.max(0, Math.ceil((data.trialPeriod - data.currentTime) / 86_400_000))
      : Math.max(0, data?.daysRemaining ?? 0)
  const expiredWithoutTrial = !!data?.expired && trialDays === 0

  useEffect(() => {
    if (!data || forced.current) return
    // 与厂商一致：已授权过期，或试用期结束且仍未授权时，清掉所有登录会话
    const trialEnded =
      trialDays === 0 && data.trialPeriod !== undefined && (!data.authStatus || data.expired)
    if (expiredWithoutTrial || trialEnded) {
      forced.current = true
      api.get('/v1/licence/loginOutAllUser').catch(() => undefined)
    }
  }, [data, trialDays, expiredWithoutTrial])

  if (!data) return null
  if (!expiredWithoutTrial && (!(!data.authStatus || data.expired) || trialDays <= 0)) return null

  return (
    <div className="flex h-9 flex-none items-center justify-center gap-1 bg-[#f04438] text-[14px] text-white">
      <span>
        {expiredWithoutTrial ? '框架授权已到期，请重新' : `框架试用还有${trialDays}天后到期，请进行`}
      </span>
      <button type="button" className="underline underline-offset-2 hover:text-white/80" onClick={onAuthorize}>
        授权
      </button>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* App shell                                                           */
/* ------------------------------------------------------------------ */
export function AppShell() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [licenseOpen, setLicenseOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [quickOpen, setQuickOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const role = useAuthStore((state) => state.role)
  const isOpsAdmin = role?.name === '运维管理员'
  const isSeatOperator = !isOpsAdmin
  const isNoAuth = location.pathname === '/no-auth'
  const isSeatHall = isSeatOperator && location.pathname === '/operate/home'

  const quickStartQuery = useQuery({
    queryKey: ['quick-start'],
    queryFn: () => api.get<boolean>('/v1/pub/quickStart'),
    staleTime: Infinity,
    retry: false,
  })

  const activeGroup = findNav(location.pathname)?.group ?? navigation[0]
  // 平台版本等独立页面与厂商一致：不显示左侧菜单
  const standaloneRoutes = ['/setting/version', '/auth', '/authpaas']
  const showSidebar =
    !isNoAuth &&
    !standaloneRoutes.includes(location.pathname) &&
    activeGroup.items.filter((item) => !item.hidden).length > 1

  useEffect(() => {
    if (quickStartQuery.data !== false) return
    if (sessionStorage.getItem('msop.quickstart.shown')) return
    sessionStorage.setItem('msop.quickstart.shown', '1')
    setQuickOpen(true)
  }, [quickStartQuery.data])

  useEffect(() => {
    window.scrollTo({ top: 0 })
    setMobileOpen(false)
  }, [location.pathname])

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setPaletteOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  if (isNoAuth) {
    return (
      <div className="flex h-screen flex-col overflow-hidden bg-paper">
        <PlatformHeader
          onOpenPalette={() => setPaletteOpen(true)}
          onOpenMenu={() => setMobileOpen(true)}
          onOpenQuickStart={() => setQuickOpen(true)}
        />
        <ModuleBar activeIndex={activeGroup.index} />
        <main className="min-w-0 flex-1 overflow-y-auto p-3">
          <Outlet />
        </main>
        <ToastHost />
      </div>
    )
  }

  if (isSeatHall) {
    return (
      <div className="h-screen w-screen overflow-hidden bg-paper">
        <Outlet />
        <ToastHost />
      </div>
    )
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-paper">
      <PlatformHeader
        onOpenPalette={() => setPaletteOpen(true)}
        onOpenMenu={() => setMobileOpen(true)}
        onOpenQuickStart={() => setQuickOpen(true)}
      />
      <ModuleBar activeIndex={activeGroup.index} />
      <LicenseBanner onAuthorize={() => setLicenseOpen(true)} />

      <div className="flex min-h-0 flex-1 pt-[5px]">
        {showSidebar && (
          <aside className={cn('hidden flex-none transition-[width] lg:block', collapsed ? 'w-[64px]' : 'w-[200px]')}>
            <Sidebar
              groupIndex={activeGroup.index}
              collapsed={collapsed}
              onToggleCollapse={() => setCollapsed((value) => !value)}
            />
          </aside>
        )}

        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div className="absolute inset-0 bg-black/60" onClick={() => setMobileOpen(false)} />
            <div className="absolute inset-y-0 left-0 w-[184px] border-r border-line bg-nav">
              <Sidebar groupIndex={activeGroup.index} onNavigate={() => setMobileOpen(false)} />
              <button
                className="absolute -right-9 top-2 flex h-7 w-7 items-center justify-center rounded border border-white/25 text-ink"
                onClick={() => setMobileOpen(false)}
                aria-label="关闭菜单"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        )}

        <main className="min-w-0 flex-1 overflow-y-auto px-2">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: [0.2, 0.7, 0.2, 1] }}
          >
            <Outlet />
          </motion.div>
        </main>
      </div>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
      <QuickStartModal open={quickOpen} onOpenChange={setQuickOpen} />
      <UnifiedAuthModal open={licenseOpen} onOpenChange={setLicenseOpen} />
      <ToastHost />
    </div>
  )
}
