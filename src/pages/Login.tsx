import { Lock, Monitor, UserRound } from 'lucide-react'
import { motion } from 'motion/react'
import { useEffect, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { api, errorMessage } from '@/lib/api'
import { useAuthStore } from '@/stores/auth'
import { toast } from '@/stores/toast'
import type { LoginResult, RoleItem } from '@/types'
import { Button, Select } from '@/components/ui'
import { UnifiedAuthModal } from '@/components/settings/PlatformSettings'

function LoginRow({
  icon,
  label,
  children,
}: {
  icon: ReactNode
  label: string
  children: ReactNode
}) {
  return (
    <div className="flex h-[34px] items-center border border-line-strong bg-paper/70">
      <div className="flex w-[81px] flex-none items-center gap-1.5 pl-3 text-[14px] text-ink">
        {icon}
        <span>{label}</span>
      </div>
      <div className="min-w-0 flex-1 pr-2">{children}</div>
    </div>
  )
}

export default function LoginPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const token = useAuthStore((state) => state.token)
  const currentRole = useAuthStore((state) => state.role)
  const setSession = useAuthStore((state) => state.setSession)
  const [username, setUsername] = useState(() => localStorage.getItem('msop.lastUser') || '')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState('admin')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [accountOpen, setAccountOpen] = useState(false)
  const [accountKeyword, setAccountKeyword] = useState(username)
  const [licenseOpen, setLicenseOpen] = useState(false)

  const licenceQuery = useQuery({
    queryKey: ['licence-login'],
    queryFn: () =>
      api.get<{
        authStatus?: boolean
        expired?: boolean
        state?: string
        trialPeriod?: number
        currentTime?: number
        daysRemaining?: number
      }>('/v1/licence/info'),
    enabled: !token,
    retry: false,
  })

  useEffect(() => {
    const data = licenceQuery.data
    if (!data) return
    const trialDays =
      data.trialPeriod !== undefined && data.currentTime !== undefined
        ? Math.max(0, Math.ceil((data.trialPeriod - data.currentTime) / 86_400_000))
        : Math.max(0, data.daysRemaining ?? 0)
    if ((data.expired || data.state === 'EXPIRED') && trialDays === 0) setLicenseOpen(true)
  }, [licenceQuery.data])

  const usersQuery = useQuery({
    queryKey: ['login-users', accountKeyword],
    queryFn: () =>
      api.get<{ list: Array<{ username: string }>; total: number }>('/v1/user/get', {
        page: 1,
        size: 10_000_000,
        keyword: accountKeyword,
      }),
    enabled: accountOpen,
    staleTime: 30_000,
  })

  const rolesQuery = useQuery({
    queryKey: ['login-roles', username.trim()],
    queryFn: () => api.get<{ list: RoleItem[]; total: number }>('/v1/role', { username: username.trim() }),
    enabled: !!username.trim(),
    staleTime: 60_000,
  })

  const users = usersQuery.data?.list ?? []
  const roles = (rolesQuery.data?.list ?? []).filter((item) => item.key !== 'user')

  useEffect(() => {
    if (roles.length > 0 && !roles.some((item) => item.key === role)) setRole(roles[0].key)
  }, [roles, role])

  const redirectParam = params.get('r') || '/global/system-overview'
  const redirect = redirectParam.startsWith('/') && !redirectParam.startsWith('//') ? redirectParam : '/global/system-overview'

  if (token) {
    const home = currentRole?.name === '运维管理员' ? redirect : '/operate/home'
    return <Navigate to={home} replace />
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!username.trim()) {
      setError('账号不能为空')
      return
    }
    if (!password) {
      setError('密码不能为空')
      return
    }
    setLoading(true)
    setError(null)
    try {
      const result = await api.post<LoginResult>('/v1/user/login', {
        username: username.trim(),
        password,
        role: role.trim() || 'admin',
      })
      setSession(result)
      localStorage.setItem('msop.lastUser', username.trim())
      toast.success('登录成功', '正在进入控制台')
      const landing = result.role?.name === '运维管理员' ? redirect : '/operate/home'
      navigate(landing, { replace: true })
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-paper px-4 py-10"
      style={{
        backgroundImage: 'radial-gradient(rgba(74, 163, 240, 0.14) 1px, transparent 1px)',
        backgroundSize: '22px 22px',
      }}
    >
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[760px] w-[760px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(22,112,194,0.16),transparent_62%)]" />

      <div className="relative mb-6 flex flex-col items-center">
        <span className="flex h-12 w-12 items-center justify-center rounded bg-signal text-[22px] font-bold text-white shadow-[0_6px_20px_rgba(22,112,194,0.4)]">
          M
        </span>
        <h1 className="mt-4 text-[22px] font-semibold tracking-[0.04em] text-ink">微服务公共平台</h1>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: [0.2, 0.7, 0.2, 1] }}
        className="relative w-[290px] border border-line-strong bg-paper/95 px-5 pb-[25px] pt-[45px] shadow-[0_0_18px_rgba(59,130,196,0.45)] backdrop-blur-sm"
      >
        <div className="mb-[30px] flex justify-center">
          <span className="flex h-20 w-20 items-center justify-center rounded-full bg-[#cccccc]">
            <UserRound size={44} strokeWidth={1.4} className="text-[#5f5f5f]" />
          </span>
        </div>

        <form onSubmit={submit} className="space-y-6">
          <LoginRow icon={<UserRound size={13} />} label="账号">
            <div className="relative h-full">
              <input
                className="h-full w-full bg-transparent px-1 text-[14px] text-ink outline-none placeholder:text-mute"
                autoComplete="off"
                placeholder="请输入账号"
                value={username}
                onFocus={() => {
                  setAccountKeyword('')
                  setAccountOpen(true)
                }}
                onBlur={() => window.setTimeout(() => setAccountOpen(false), 120)}
                onChange={(event) => {
                  setUsername(event.target.value)
                  setAccountKeyword(event.target.value)
                  setAccountOpen(true)
                  setError(null)
                }}
              />
              {accountOpen && users.length > 0 && (
                <div className="absolute left-0 right-0 top-full z-30 max-h-[240px] overflow-auto border border-line-strong bg-paper shadow-[0_10px_24px_rgba(0,0,0,0.5)]">
                  {users.map((user) => (
                    <button
                      key={user.username}
                      type="button"
                      className="block h-8 w-full px-3 text-left text-[14px] text-ink transition-colors hover:bg-paper-2"
                      onMouseDown={(event) => {
                        event.preventDefault()
                        setUsername(user.username)
                        setAccountKeyword(user.username)
                        setAccountOpen(false)
                        setError(null)
                      }}
                    >
                      {user.username}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </LoginRow>

          <LoginRow icon={<Lock size={13} />} label="密码">
            <input
              className="h-full w-full bg-transparent px-1 text-[14px] text-ink outline-none placeholder:text-mute"
              type="password"
              autoComplete="current-password"
              placeholder="请输入密码"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value)
                setError(null)
              }}
            />
          </LoginRow>

          <LoginRow icon={<Monitor size={13} />} label="门户">
            <Select
              className="h-full w-full border-0 bg-transparent px-1 text-[14px] text-ink"
              searchable={false}
              value={role}
              options={roles.map((item) => ({ value: item.key, label: item.name }))}
              onChange={(value) => setRole(value)}
            />
          </LoginRow>

          {error && <div className="text-[14px] leading-relaxed text-danger">{error}</div>}

          <Button
            type="submit"
            variant="primary"
            loading={loading}
            className="h-8 w-full justify-center text-[14px] text-white"
          >
            {loading ? '正在登录' : '登 录'}
          </Button>
        </form>
      </motion.div>

      <UnifiedAuthModal open={licenseOpen} onOpenChange={setLicenseOpen} />
    </div>
  )
}
