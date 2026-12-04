import { useEffect, useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { Lock, Moon, ShieldCheck, Sun, UserRound } from 'lucide-react'
import { Button } from '@/components/ui'
import { errorMessage } from '@/shared/api/http'
import { useTheme } from '@/stores/theme'
import { applySession, login, PortalSelectionRequired, type AvailableRole } from './api'
import { useSession } from './session'

/**
 * 登录页。
 *
 * <p>与旧实现的差别：去掉了「账号下拉」与「门户下拉」。
 * 旧设计会在未登录时暴露系统里全部用户名，属于信息泄露；
 * 门户改为「必要时二次选择」：账号只属于一个门户时直接进入，
 * 属于多个门户时服务端返回 409 并附可选列表。</p>
 *
 * @author lyra-cloud
 */
export default function LoginPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const token = useSession((state) => state.token)
  const { mode, toggle } = useTheme()

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [roles, setRoles] = useState<AvailableRole[]>([])
  const [roleKey, setRoleKey] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (roles.length === 1) setRoleKey(roles[0].roleKey)
  }, [roles])

  if (token) {
    return <Navigate to={params.get('redirect') || '/cluster/overview'} replace />
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (submitting) return
    setSubmitting(true)
    setError('')
    try {
      const result = await login(username.trim(), password, roleKey || undefined)
      applySession(result)
      navigate(params.get('redirect') || '/cluster/overview', { replace: true })
    } catch (err) {
      if (err instanceof PortalSelectionRequired) {
        setRoles(err.roles)
        setError('该账号可进入多个门户，请选择后继续')
      } else {
        setError(errorMessage(err))
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-paper">
      <button
        type="button"
        onClick={toggle}
        title={mode === 'dark' ? '切换到浅色' : '切换到深色'}
        className="absolute right-6 top-6 flex h-9 items-center gap-2 border border-line bg-paper-2 px-3 text-[12px] text-ink-3 transition-colors hover:border-signal hover:text-signal"
      >
        {mode === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
        {mode === 'dark' ? '浅色' : '深色'}
      </button>

      <div className="w-[420px] border border-line bg-paper-2 px-10 py-12 shadow-[0_16px_48px_-20px_rgba(16,24,40,0.22)]">
        <div className="mb-10 text-center">
          <div className="mb-3 flex items-center justify-center gap-2 text-[13px] tracking-[0.35em] text-signal">
            <ShieldCheck size={16} />
            LYRA CLOUD
          </div>
          <h1 className="text-[22px] font-semibold tracking-wide text-ink">容器平台控制台</h1>
          <p className="mt-2 text-[12px] text-mute">请使用平台账号登录</p>
        </div>

        <form onSubmit={submit} className="space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-[12px] text-ink-3">账号</span>
            <div className="flex h-[38px] items-center border border-line-strong bg-paper-2 px-3">
              <UserRound size={15} className="mr-2 text-signal" />
              <input
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                autoComplete="username"
                className="h-full w-full bg-transparent text-[14px] text-ink outline-none placeholder:text-mute"
                placeholder="请输入账号"
              />
            </div>
          </label>

          <label className="block">
            <span className="mb-1.5 block text-[12px] text-ink-3">密码</span>
            <div className="flex h-[38px] items-center border border-line-strong bg-paper-2 px-3">
              <Lock size={15} className="mr-2 text-signal" />
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                className="h-full w-full bg-transparent text-[14px] text-ink outline-none placeholder:text-mute"
                placeholder="请输入密码"
              />
            </div>
          </label>

          {roles.length > 0 && (
            <label className="block">
              <span className="mb-1.5 block text-[12px] text-ink-3">门户</span>
              <select
                value={roleKey}
                onChange={(event) => setRoleKey(event.target.value)}
                className="h-[38px] w-full border border-line-strong bg-paper-2 px-3 text-[14px] text-ink outline-none"
              >
                <option value="">请选择门户</option>
                {roles.map((role) => (
                  <option key={role.roleKey} value={role.roleKey}>
                    {role.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          {error && (
            <div className="border border-line bg-danger-bg px-3 py-2 text-[12px] text-danger">
              {error}
            </div>
          )}

          <Button
            type="submit"
            disabled={submitting || !username || !password || (roles.length > 0 && !roleKey)}
            className="h-[38px] w-full justify-center bg-signal text-white hover:brightness-110"
          >
            {submitting ? '登录中…' : '登 录'}
          </Button>
        </form>

        <div className="mt-8 text-center text-[11px] text-mute">
          账号由平台管理员分配，忘记密码请联系管理员重置
        </div>
      </div>
    </div>
  )
}
