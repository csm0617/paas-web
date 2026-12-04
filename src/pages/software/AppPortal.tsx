import { useQuery } from '@tanstack/react-query'
import { Info, LogOut, UserRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '@/lib/api'
import { LogExpiryModal } from '@/components/LogExpiryModal'
import { useAuthStore } from '@/stores/auth'
import type { Software } from '@/types'
import { cn } from '@/lib/utils'

const platformHost = (import.meta.env.VITE_PLATFORM_HOST as string | undefined) || '172.16.209.170'

interface SoftwareListResponse {
  softwareList: Software[]
  total: number
}

export default function AppPortalPage() {
  const navigate = useNavigate()
  const user = useAuthStore((state) => state.user)
  const role = useAuthStore((state) => state.role)
  const clear = useAuthStore((state) => state.clear)
  const [notice, setNotice] = useState('')

  const query = useQuery({
    queryKey: ['software'],
    queryFn: () =>
      api.get<SoftwareListResponse>('/v1/software', { page: 1, size: 200, order: 'orderTop', sort: 'desc' }),
  })

  const apps = query.data?.softwareList ?? []
  const avatar = user?.avatar
    ? user.avatar.startsWith('data:') || user.avatar.startsWith('http')
      ? user.avatar
      : `data:image/jpeg;base64,${user.avatar}`
    : '/portal/avatar.jpg'

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 3000)
    return () => window.clearTimeout(timer)
  }, [notice])

  function launch(app: Software) {
    const hasEntry = app.framework === 'CS' ? !!app.routerKey : !!app.routerKey && app.web === 1
    if (!hasEntry) {
      setNotice('该BS应用未设置入口')
      return
    }
    if (app.routerKey!.startsWith('http')) window.location.href = app.routerKey!
    else window.open(`http://${platformHost}${app.routerKey}`, '_blank', 'noopener')
  }

  async function logout() {
    try {
      await api.post('/v1/user/logout')
    } catch {
      /* ignore */
    }
    clear()
    navigate('/user/login', { replace: true })
  }

  return (
    <div
      className="relative flex h-screen min-h-[900px] w-full min-w-[1280px] overflow-hidden"
      style={{ background: "url('/portal/menhudating.jpg')", backgroundSize: '100% 100%' }}
    >
      <button
        type="button"
        onClick={logout}
        aria-label="退出登录"
        className="absolute right-5 top-2.5 z-20 flex h-8 w-8 items-center justify-center text-white/90 transition-colors hover:text-white"
      >
        <LogOut size={22} />
      </button>

      {notice && (
        <div className="absolute left-1/2 top-[15px] z-30 flex h-[40px] -translate-x-1/2 items-center gap-2 rounded-[2px] border border-[#2f8fd6] bg-[#1670c2]/90 px-4 text-[14px] text-white shadow-[0_3px_10px_rgba(0,0,0,0.35)]">
          <Info size={15} />
          <span>{notice}</span>
        </div>
      )}

      <div className="m-auto flex h-[620px] min-w-[1336px] items-start">
        {/* 席位信息 */}
        <aside
          className="relative h-[620px] w-[288px] flex-none p-2.5"
          style={{ background: "url('/portal/left-frame.png')", backgroundSize: '100% 100%' }}
        >
          <div className="absolute left-20 top-5 flex items-center gap-1.5 text-[14px] text-[#2e97f8]">
            <UserRound size={14} />
            <span className="truncate">{role?.name || '未分配席位'}</span>
          </div>
          <img
            src={avatar}
            alt="用户头像"
            className="absolute left-5 top-[90px] z-[99] h-[105px] w-[105px] rounded-full bg-[#808080]/50 object-cover"
          />
          <div className="absolute left-[88px] top-[105px] flex h-[78px] w-[177px] items-center rounded-[2px] border border-[#797979] bg-[#233855] pl-[46px]">
            <span className="max-w-[124px] truncate text-[14px] font-bold leading-[34px] text-white">
              {user?.username || user?.nickname || '—'}
            </span>
          </div>
          <div className="absolute left-[19px] top-[194px] w-[250px] overflow-y-auto pt-4 text-center text-[16px] text-white">
            暂无通讯录信息
          </div>
        </aside>

        {/* 应用入口 */}
        <div className="ml-10 mt-[102px] flex w-[680px] flex-wrap content-start">
          {apps.map((app, index) => (
            <button
              key={app.id}
              type="button"
              onClick={() => launch(app)}
              className={cn(
                'flex h-[120px] w-[200px] items-center justify-center p-[15px] text-[14px] font-bold text-white',
                index % 2 === 1 && 'ml-[30px]',
                index >= 2 && 'mt-[50px]',
                app.routerKey ? 'cursor-pointer' : 'cursor-not-allowed',
              )}
              style={{ background: "url('/portal/app-card.png')", backgroundSize: '100% 100%' }}
            >
              <span className="truncate">{app.name}</span>
            </button>
          ))}
          {apps.length === 0 && !query.isLoading && (
            <div className="w-full py-10 text-center text-[14px] text-white/70">当前席位暂无可用应用</div>
          )}
        </div>

        {/* 右侧装饰面板 */}
        <div
          className="relative ml-10 h-[620px] w-[288px] flex-none"
          style={{ background: "url('/portal/left-frame.png')", backgroundSize: '100% 100%' }}
        >
          <img
            src="/portal/hologram.png"
            alt=""
            className="absolute left-[11px] top-[200px] h-[209px] w-[266px]"
          />
        </div>
      </div>

      <LogExpiryModal />
    </div>
  )
}
