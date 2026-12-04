import { Lock } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '@/stores/auth'

export default function NoAuthPage() {
  const navigate = useNavigate()
  const role = useAuthStore((state) => state.role)
  const home = role?.name === '运维管理员' ? '/global/system-overview' : '/operate/home'

  return (
    <div className="flex h-full min-h-[420px] flex-col items-center justify-center px-6 py-16">
      <div className="flex flex-col items-center text-center">
        <span className="flex h-20 w-20 items-center justify-center rounded-full border border-line bg-paper-2 text-signal">
          <Lock size={34} strokeWidth={1.4} />
        </span>
        <div className="num mt-6 text-[64px] leading-none text-ink">403</div>
        <p className="mt-3 text-[14px] text-ink-3">抱歉，您没有权限访问此页面</p>
        <button className="btn btn-primary mt-6" onClick={() => navigate(home, { replace: true })}>
          返回首页
        </button>
      </div>
    </div>
  )
}
