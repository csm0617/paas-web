import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import SparkMD5 from 'spark-md5'
import { Check, Copy } from 'lucide-react'
import { api, API_BASE, errorMessage } from '@/lib/api'
import { formatDate } from '@/lib/format'
import { useAuthStore } from '@/stores/auth'
import { toast } from '@/stores/toast'
import { Button, CopyText, Modal, Select, StatusDot, useConfirm } from '@/components/ui'
import { cn } from '@/lib/utils'

interface SettingItem {
  key: string
  val?: string | null
  desc?: string | null
}

const DATE_FORMATS = [
  { value: 'YYYY-MM-DD HH:mm:ss', label: '年-月-日 时:分:秒' },
  { value: 'YYYY/MM/DD HH:mm:ss', label: '年/月/日 时:分:秒' },
  { value: 'DD/MM/YYYY HH:mm:ss', label: '日/月/年 时:分:秒' },
]

const LANGUAGES = [
  { value: 'zh_CN', label: '中文' },
  { value: 'en_US', label: '英文' },
  { value: 'fr_FR', label: '法文' },
]

function useSettingsQuery(enabled: boolean) {
  return useQuery({
    queryKey: ['platform-settings'],
    queryFn: () => api.get<SettingItem[]>('/settings'),
    enabled,
    staleTime: 10_000,
  })
}

function SettingRow({
  label,
  display,
  editing,
  children,
  action,
  onConfirm,
  onCancel,
}: {
  label: string
  display: ReactNode
  editing: boolean
  children: ReactNode
  action?: ReactNode
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <div className="flex min-h-[44px] items-center gap-3 border-b border-line/60 py-2 last:border-0">
      <span className="w-[120px] flex-none text-[14px] text-ink-3">{label}</span>
      <div className="flex min-w-0 flex-1 items-center gap-2">
        {editing ? children : <span className="text-[14px] text-ink">{display}</span>}
        {!editing && action}
      </div>
      {editing && (
        <div className="flex flex-none items-center gap-1">
          <button
            type="button"
            className="px-1.5 text-[14px] text-signal transition-colors hover:text-info"
            onClick={onConfirm}
          >
            确定
          </button>
          <button
            type="button"
            className="px-1.5 text-[14px] text-ink-3 transition-colors hover:text-ink"
            onClick={onCancel}
          >
            取消
          </button>
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 设置（站点信息 / 权限设置 / 备份设置 / 时间格式设置）                  */
/* ------------------------------------------------------------------ */
const SETTING_TABS = [
  { key: 'site', label: '站点信息' },
  { key: 'permission', label: '权限设置' },
  { key: 'backup', label: '备份设置' },
  { key: 'time', label: '时间格式设置' },
] as const

type SettingTab = (typeof SETTING_TABS)[number]['key']

export function SettingsModal({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const [tab, setTab] = useState<SettingTab>('site')
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState('')

  const settingsQuery = useSettingsQuery(open)
  const items = settingsQuery.data ?? []
  const valueOf = (key: string) => items.find((item) => item.key === key)?.val ?? ''

  const saveMutation = useMutation({
    mutationFn: ({ key, val }: { key: string; val: string }) =>
      api.put(`/settings/${encodeURIComponent(key)}`, { val }),
    onSuccess: () => {
      toast.success('设置已保存')
      setEditing(null)
      queryClient.invalidateQueries({ queryKey: ['platform-settings'] })
    },
    onError: (error) => toast.error('保存失败', errorMessage(error)),
  })

  const logoutAllMutation = useMutation({
    mutationFn: () => api.get('/v1/licence/loginOutAllUser'),
    onSuccess: () => toast.success('所有登录状态已清除'),
    onError: (error) => toast.error('操作失败', errorMessage(error)),
  })

  useEffect(() => {
    if (!open) {
      setTab('site')
      setEditing(null)
      setDraft('')
    }
  }, [open])

  function startEdit(key: string) {
    setEditing(key)
    setDraft(valueOf(key))
  }

  function startEditWith(key: string, value: string) {
    setEditing(key)
    setDraft(value)
  }

  function commit(key: string, val = draft) {
    saveMutation.mutate({ key, val })
  }

  function cancel() {
    setEditing(null)
    setDraft('')
  }

  async function clearLoginStatus() {
    const ok = await confirm({
      title: '清除所有登录状态',
      description: '所有在线会话将立即失效，用户需要重新登录。',
      danger: true,
      confirmText: '确认',
    })
    if (ok) logoutAllMutation.mutate()
  }

  const textInput = (
    <input className="field h-8" value={draft} onChange={(event) => setDraft(event.target.value)} />
  )

  return (
    <Modal open={open} onOpenChange={onOpenChange} title="设置" width={760} bodyStyle={{ padding: 0 }}>
      <div className="flex min-h-[292px]">
        <div className="w-[132px] flex-none border-r border-line bg-paper-3/40 py-2">
          {SETTING_TABS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                setTab(item.key)
                cancel()
              }}
              className={cn(
                'block w-full px-4 py-2 text-left text-[14px] transition-colors',
                tab === item.key ? 'bg-signal/15 text-signal' : 'text-ink-3 hover:text-ink',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="min-w-0 flex-1 px-4 py-2">
          {settingsQuery.isLoading ? (
            <div className="py-10 text-center text-[14px] text-mute">正在读取平台设置…</div>
          ) : tab === 'site' ? (
            <>
              <SettingRow
                label="站点名称"
                display={valueOf('system.setting.station_name') || '--'}
                editing={editing === 'system.setting.station_name'}
                onConfirm={() => commit('system.setting.station_name')}
                onCancel={cancel}
                action={
                  <button
                    type="button"
                    className="text-[14px] text-signal"
                    onClick={() => startEdit('system.setting.station_name')}
                  >
                    修改
                  </button>
                }
              >
                {textInput}
              </SettingRow>
              <SettingRow
                label="站点IP"
                display={valueOf('system.setting.ip') || '--'}
                editing={editing === 'system.setting.ip'}
                onConfirm={() => commit('system.setting.ip')}
                onCancel={cancel}
                action={
                  <button type="button" className="text-[14px] text-signal" onClick={() => startEdit('system.setting.ip')}>
                    修改
                  </button>
                }
              >
                {textInput}
              </SettingRow>
              <SettingRow
                label="站点标识"
                display={valueOf('system.setting.flag') || '--'}
                editing={editing === 'system.setting.flag'}
                onConfirm={() => commit('system.setting.flag')}
                onCancel={cancel}
                action={
                  <button
                    type="button"
                    className="text-[14px] text-signal"
                    onClick={() => startEdit('system.setting.flag')}
                  >
                    修改
                  </button>
                }
              >
                {textInput}
              </SettingRow>
            </>
          ) : tab === 'permission' ? (
            <>
              <SettingRow
                label="登录保持时长"
                display={`${Math.round(Number(valueOf('system.permission.expired_time') || 0) / 60)}个小时`}
                editing={editing === 'system.permission.expired_time'}
                onConfirm={() => commit('system.permission.expired_time', String(Number(draft || 0) * 60))}
                onCancel={cancel}
                action={
                  <button
                    type="button"
                    className="text-[14px] text-signal"
                    onClick={() =>
                      startEditWith(
                        'system.permission.expired_time',
                        String(Math.round(Number(valueOf('system.permission.expired_time') || 0) / 60)),
                      )
                    }
                  >
                    修改
                  </button>
                }
              >
                <input
                  type="number"
                  min={1}
                  className="field h-8 w-32"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                />
                <span className="text-[14px] text-ink-3">小时</span>
              </SettingRow>
              <SettingRow
                label="密码重试次数"
                display={`${valueOf('system.permission.password_limit') || 0}次`}
                editing={editing === 'system.permission.password_limit'}
                onConfirm={() => commit('system.permission.password_limit')}
                onCancel={cancel}
                action={
                  <button
                    type="button"
                    className="text-[14px] text-signal"
                    onClick={() => startEdit('system.permission.password_limit')}
                  >
                    修改
                  </button>
                }
              >
                <input
                  type="number"
                  min={1}
                  className="field h-8 w-32"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                />
                <span className="text-[14px] text-ink-3">次</span>
              </SettingRow>
              <SettingRow
                label="重试保护间隔"
                display={`${Math.round(Number(valueOf('system.permission.retry_protection') || 0) / 60)}分钟`}
                editing={editing === 'system.permission.retry_protection'}
                onConfirm={() => commit('system.permission.retry_protection', String(Number(draft || 0) * 60))}
                onCancel={cancel}
                action={
                  <button
                    type="button"
                    className="text-[14px] text-signal"
                    onClick={() =>
                      startEditWith(
                        'system.permission.retry_protection',
                        String(Math.round(Number(valueOf('system.permission.retry_protection') || 0) / 60)),
                      )
                    }
                  >
                    修改
                  </button>
                }
              >
                <input
                  type="number"
                  min={1}
                  className="field h-8 w-32"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                />
                <span className="text-[14px] text-ink-3">分钟</span>
              </SettingRow>
              <SettingRow
                label="清理登录状态"
                display=""
                editing={false}
                onConfirm={() => undefined}
                onCancel={cancel}
                action={
                  <button
                    type="button"
                    className="text-[14px] text-danger transition-colors hover:text-danger"
                    disabled={logoutAllMutation.isPending}
                    onClick={clearLoginStatus}
                  >
                    清除
                  </button>
                }
              >
                {null}
              </SettingRow>
            </>
          ) : tab === 'backup' ? (
            <>
              <SettingRow
                label="备份时间"
                display={`${String(Number(valueOf('system.backup.time') || 0)).padStart(2, '0')}:00`}
                editing={editing === 'system.backup.time'}
                onConfirm={() => commit('system.backup.time')}
                onCancel={cancel}
                action={
                  <button
                    type="button"
                    className="text-[14px] text-signal"
                    onClick={() => startEdit('system.backup.time')}
                  >
                    修改
                  </button>
                }
              >
                <input
                  type="number"
                  min={0}
                  max={23}
                  className="field h-8 w-32"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                />
                <span className="text-[14px] text-ink-3">时</span>
              </SettingRow>
              <SettingRow
                label="备份间隔"
                display={`${valueOf('system.backup.interval') || 0}天`}
                editing={editing === 'system.backup.interval'}
                onConfirm={() => commit('system.backup.interval')}
                onCancel={cancel}
                action={
                  <button
                    type="button"
                    className="text-[14px] text-signal"
                    onClick={() => startEdit('system.backup.interval')}
                  >
                    修改
                  </button>
                }
              >
                <input
                  type="number"
                  min={1}
                  className="field h-8 w-32"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                />
                <span className="text-[14px] text-ink-3">天</span>
              </SettingRow>
              <SettingRow
                label="数据重置密码"
                display=""
                editing={editing === 'system.backup.password'}
                onConfirm={() => {
                  if (!draft.trim()) {
                    toast.error('密码不能为空')
                    return
                  }
                  commit('system.backup.password', SparkMD5.hash(draft.trim()))
                }}
                onCancel={cancel}
                action={
                  <button
                    type="button"
                    className="text-[14px] text-signal"
                    onClick={() => startEdit('system.backup.password')}
                  >
                    修改
                  </button>
                }
              >
                <input
                  type="password"
                  className="field h-8"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                />
              </SettingRow>
            </>
          ) : (
            <>
              {(
                [
                  ['system.setting.date_display_format.zh_CN', '时间格式（中）'],
                  ['system.setting.date_display_format.en_US', '时间格式（英）'],
                  ['system.setting.date_display_format.fr_FR', '时间格式（法）'],
                ] as const
              ).map(([key, label]) => {
                const currentFormat = valueOf(key)
                const currentLabel =
                  DATE_FORMATS.find((item) => item.value === currentFormat)?.label || currentFormat || '--'
                return (
                  <SettingRow
                    key={key}
                    label={label}
                    display={currentLabel}
                    editing={editing === key}
                    onConfirm={() => commit(key, draft)}
                    onCancel={cancel}
                    action={
                      <button
                        type="button"
                        className="text-[14px] text-signal"
                        onClick={() => {
                          setEditing(key)
                          setDraft(currentFormat || DATE_FORMATS[0].value)
                        }}
                      >
                        修改
                      </button>
                    }
                  >
                    <Select className="w-56" value={draft} options={DATE_FORMATS} onChange={setDraft} />
                  </SettingRow>
                )
              })}
            </>
          )}
        </div>
      </div>
    </Modal>
  )
}

/* ------------------------------------------------------------------ */
/* 统一授权                                                             */
/* ------------------------------------------------------------------ */
export function UnifiedAuthModal({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const fileRef = useRef<HTMLInputElement | null>(null)
  const [editing, setEditing] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [codeInput, setCodeInput] = useState('')
  const [copied, setCopied] = useState(false)

  const licenceQuery = useQuery({
    queryKey: ['licence-info'],
    queryFn: () =>
      api.get<{
        authStatus?: boolean
        expired?: boolean
        end?: number
        endIso8601?: string | null
        state?: string
      }>('/v1/licence/info'),
    enabled: open,
  })
  const machineQuery = useQuery({
    queryKey: ['machine-code'],
    queryFn: () => api.get<{ code?: string }>('/v1/licence'),
    enabled: open,
  })
  const settingsQuery = useSettingsQuery(open)

  const activeCode = settingsQuery.data?.find((item) => item.key === 'system.active.code')?.val || ''
  const valid = !!licenceQuery.data?.authStatus && !licenceQuery.data?.expired
  const expired = licenceQuery.data?.expired || licenceQuery.data?.state === 'EXPIRED'
  const statusText = licenceQuery.data?.authStatus
    ? expired
      ? '授权失效'
      : '已授权'
    : '未授权'
  const deadline =
    (licenceQuery.data?.endIso8601 || '').replace('T', ' ').slice(0, 19) ||
    (licenceQuery.data?.end && licenceQuery.data.end > 0 ? formatDate(licenceQuery.data.end) : '--')
  const machineCode = machineQuery.data?.code || '--'

  useEffect(() => {
    if (open && !editing) setCodeInput(activeCode)
  }, [open, editing, activeCode])

  const activateMutation = useMutation({
    mutationFn: async (text: string) => {
      const value = text.trim()
      if (!value) throw new Error('请输入授权码')
      await api.post('/v1/licence', { activeCode: value })
    },
    onSuccess: () => {
      toast.success('授权成功且将会在页面自动刷新后生效！')
      setEditing(false)
      setFile(null)
      queryClient.invalidateQueries({ queryKey: ['licence-info'] })
      queryClient.invalidateQueries({ queryKey: ['machine-code'] })
      queryClient.invalidateQueries({ queryKey: ['platform-settings'] })
      setTimeout(() => window.location.reload(), 800)
    },
    onError: (error) => toast.error('授权失败', errorMessage(error)),
  })

  const clearMutation = useMutation({
    mutationFn: () => api.del('/v1/licence'),
    onSuccess: () => {
      toast.warn('授权已清除')
      queryClient.invalidateQueries({ queryKey: ['licence-info'] })
    },
    onError: (error) => toast.error('清除失败', errorMessage(error)),
  })

  useEffect(() => {
    if (!open) {
      setEditing(false)
      setFile(null)
    }
  }, [open])

  async function clearLicence() {
    const ok = await confirm({
      title: '清除授权',
      description: '确认清除授权？',
      danger: true,
      confirmText: '确认',
    })
    if (ok) clearMutation.mutate()
  }

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="统一授权"
      width={650}
      bodyClassName="px-6 py-4"
    >
      <div className="space-y-3">
        <div className="flex items-start gap-3">
          <span className="w-[176px] flex-none pt-0.5 text-[14px] text-ink-3">机器码：</span>
          <div className="flex min-w-0 flex-1 items-start gap-2">
            <span className="min-w-0 break-all text-left font-mono text-[12px] text-ink-3">{machineCode}</span>
            <button
              type="button"
              title="复制机器码"
              className="mt-0.5 flex-none text-signal transition-colors hover:text-info"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(machineCode)
                  setCopied(true)
                  setTimeout(() => setCopied(false), 1200)
                } catch {
                  /* ignore */
                }
              }}
            >
              {copied ? <Check size={13} /> : <Copy size={13} />}
            </button>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="w-[176px] flex-none text-[14px] text-ink-3">框架授权状态：</span>
          <div className="flex items-center gap-1.5">
            <span className={cn('inline-block h-2 w-2 flex-none rounded-full', valid ? 'bg-ok' : 'bg-danger')} />
            <span className="text-[14px] text-ink">{statusText}</span>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="w-[176px] flex-none text-[14px] text-ink-3">授权时限：</span>
          <div className="flex items-center gap-1.5">
            <span className={cn('inline-block h-2 w-2 flex-none rounded-full', valid ? 'bg-ok' : 'bg-danger')} />
            <span className="text-[14px] text-ink">{deadline}</span>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <span className="w-[176px] flex-none pt-1.5 text-[14px] text-ink-3">授权码：</span>
          <textarea
            rows={4}
            readOnly={!editing}
            value={editing ? codeInput : activeCode}
            onChange={(event) => setCodeInput(event.target.value)}
            className="field min-h-[88px] flex-1 resize-none font-mono text-[12px] leading-relaxed"
          />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        {editing ? (
          <>
            <input
              ref={fileRef}
              type="file"
              accept=".lic,.txt"
              className="hidden"
              onChange={async (event) => {
                const target = event.target.files?.[0]
                if (!target) return
                setFile(target)
                setCodeInput((await target.text()).trim())
              }}
            />
            <Button size="sm" onClick={() => fileRef.current?.click()}>
              {file ? file.name : '上传授权码文件'}
            </Button>
            <Button
              size="sm"
              variant="signal"
              disabled={!codeInput.trim()}
              loading={activateMutation.isPending}
              onClick={() => activateMutation.mutate(codeInput)}
            >
              保存
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setEditing(false)
                setFile(null)
              }}
            >
              取消
            </Button>
          </>
        ) : (
          <>
            <Button size="sm" variant="signal" onClick={() => setEditing(true)}>
              修改授权码
            </Button>
            <Button size="sm" disabled={expired} loading={clearMutation.isPending} onClick={clearLicence}>
              清除授权
            </Button>
          </>
        )}
      </div>
    </Modal>
  )
}

/* ------------------------------------------------------------------ */
/* 切换模式                                                             */
/* ------------------------------------------------------------------ */
interface ModeItem {
  id: number
  mode?: string
  modeName: string
  used?: number
}

export function ModeSwitchModal({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const queryClient = useQueryClient()
  const [selected, setSelected] = useState('')

  const currentQuery = useQuery({
    queryKey: ['mode-current'],
    queryFn: () => api.get<{ id?: number; modeName?: string }>('/v1/mode/current'),
    enabled: open,
    retry: 0,
  })
  const listQuery = useQuery({
    queryKey: ['mode-list'],
    queryFn: () => api.get<{ modeList?: ModeItem[] }>('/v1/mode/list', { page: 1, size: 999 }),
    enabled: open,
  })

  const modes = listQuery.data?.modeList ?? []

  useEffect(() => {
    if (open && currentQuery.data?.id) setSelected(String(currentQuery.data.id))
  }, [open, currentQuery.data?.id])

  const switchMutation = useMutation({
    mutationFn: (id: number) => api.post('/v1/mode/updateModeType', undefined, { id }),
    onSuccess: () => {
      toast.success('模式已切换')
      queryClient.invalidateQueries({ queryKey: ['mode-current'] })
      queryClient.invalidateQueries({ queryKey: ['mode-list'] })
      onOpenChange(false)
    },
    onError: (error) => toast.error('切换失败', errorMessage(error)),
  })

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="切换模式"
      width={520}
      footer={
        <>
          <Button size="sm" onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button
            size="sm"
            variant="signal"
            disabled={!selected}
            loading={switchMutation.isPending}
            onClick={() => switchMutation.mutate(Number(selected))}
          >
            确定
          </Button>
        </>
      }
    >
      <div className="flex items-center gap-3">
        <span className="w-[72px] flex-none text-[14px] text-ink-3">模式</span>
        <Select
          className="flex-1"
          value={selected}
          placeholder="请选择模式"
          options={modes.map((item) => ({ value: String(item.id), label: item.modeName }))}
          onChange={setSelected}
        />
      </div>
    </Modal>
  )
}

/* ------------------------------------------------------------------ */
/* 语言                                                                 */
/* ------------------------------------------------------------------ */
interface LangVersionItem {
  id?: number
  lang: string
  langVersion: string
  used?: number
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function LanguageModal({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const importRef = useRef<HTMLInputElement | null>(null)
  const [lang, setLang] = useState('zh_CN')
  const [version, setVersion] = useState('default')
  const [exporting, setExporting] = useState(false)

  const currentQuery = useQuery({
    queryKey: ['lang-current'],
    queryFn: () => api.get<{ language?: string; version?: string }>('/v1/lang/current'),
    enabled: open,
  })
  const versionsQuery = useQuery({
    queryKey: ['lang-versions', lang],
    queryFn: () =>
      api.get<{ versionList?: LangVersionItem[] }>('/v1/lang/version', {
        page: 1,
        size: 999,
        keyword: lang.replace('_', '-'),
      }),
    enabled: open,
  })

  const versions = versionsQuery.data?.versionList ?? []

  useEffect(() => {
    if (open && currentQuery.data?.language) {
      setLang(currentQuery.data.language)
      setVersion(currentQuery.data.version || 'default')
    }
  }, [open, currentQuery.data?.language, currentQuery.data?.version])

  const switchMutation = useMutation({
    mutationFn: () => api.post('/v1/lang/version', undefined, { lang, version }),
    onSuccess: () => {
      toast.success('语言已切换，刷新页面后生效')
      queryClient.invalidateQueries({ queryKey: ['lang-current'] })
      queryClient.invalidateQueries({ queryKey: ['lang-versions'] })
      onOpenChange(false)
    },
    onError: (error) => toast.error('切换失败', errorMessage(error)),
  })

  const importMutation = useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData()
      form.append('file', file)
      const token = useAuthStore.getState().token
      const response = await fetch(`${API_BASE}/v1/lang/import`, {
        method: 'POST',
        headers: token ? { token } : undefined,
        body: form,
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok || (payload && typeof payload === 'object' && 'code' in payload && Number(payload.code) !== 0)) {
        throw new Error((payload && 'msg' in payload ? String(payload.msg) : '') || `导入失败 (${response.status})`)
      }
    },
    onSuccess: () => {
      toast.success('语言包已导入')
      queryClient.invalidateQueries({ queryKey: ['lang-versions'] })
    },
    onError: (error) => toast.error('导入失败', errorMessage(error)),
  })

  const removeMutation = useMutation({
    mutationFn: () => api.del('/v1/lang/remove', undefined, { lang, version }),
    onSuccess: () => {
      toast.success('语言包已删除')
      queryClient.invalidateQueries({ queryKey: ['lang-versions'] })
    },
    onError: (error) => toast.error('删除失败', errorMessage(error)),
  })

  async function exportPack() {
    setExporting(true)
    try {
      const detail = await api.get<{
        languageList?: Array<{ textKey?: string; content?: string; module?: string }>
      }>('/v1/lang/detail', { lang: lang.replace('_', '-'), version })
      const rows = detail.languageList ?? []
      const html = `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8" /></head><body><table border="1"><thead><tr><th>模块</th><th>键值</th><th>内容</th></tr></thead><tbody>${rows
        .map(
          (row) =>
            `<tr><td>${escapeHtml(row.module || '')}</td><td>${escapeHtml(row.textKey || '')}</td><td>${escapeHtml(
              row.content || '',
            )}</td></tr>`,
        )
        .join('')}</tbody></table></body></html>`
      const blob = new Blob([html], { type: 'application/vnd.ms-excel;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `${lang}-${version}.xls`
      link.click()
      URL.revokeObjectURL(url)
    } catch (error) {
      toast.error('导出失败', errorMessage(error))
    } finally {
      setExporting(false)
    }
  }

  async function removePack() {
    const ok = await confirm({
      title: '删除语言版本',
      description: '确认是否删除该语言版本？',
      danger: true,
      confirmText: '确认',
    })
    if (ok) removeMutation.mutate()
  }

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="切换语言"
      width={560}
      footer={
        <>
          <Button size="sm" onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button
            size="sm"
            variant="signal"
            loading={switchMutation.isPending}
            onClick={() => switchMutation.mutate()}
          >
            确定
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="flex items-center gap-3">
          <span className="w-[56px] flex-none text-[14px] text-ink-3">语言</span>
          <Select
            className="flex-1"
            value={lang}
            options={LANGUAGES}
            onChange={(value) => {
              setLang(value)
              setVersion('default')
            }}
          />
        </div>
        <div className="flex items-center gap-3">
          <span className="w-[56px] flex-none text-[14px] text-ink-3">版本</span>
          <Select
            className="flex-1"
            value={version}
            options={versions.map((item) => ({
              value: item.langVersion,
              label: item.langVersion === 'default' ? '默认' : item.langVersion,
            }))}
            onChange={setVersion}
          />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button size="sm" loading={exporting} onClick={exportPack}>
          导出
        </Button>
        <input
          ref={importRef}
          type="file"
          accept=".xls,.xlsx"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) importMutation.mutate(file)
            event.target.value = ''
          }}
        />
        <Button size="sm" loading={importMutation.isPending} onClick={() => importRef.current?.click()}>
          导入
        </Button>
        <Button size="sm" variant="danger" loading={removeMutation.isPending} onClick={removePack}>
          删除
        </Button>
      </div>
    </Modal>
  )
}
