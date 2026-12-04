import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy, Filter, Upload } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { api, errorMessage } from '@/lib/api'
import type { ServiceItem } from '@/types'
import { DataTable, type Column } from '@/components/DataTable'
import { Button, Field, Modal, PageToolbar, Panel, Select, useConfirm } from '@/components/ui'
import { toast } from '@/stores/toast'

interface AuthInfo {
  auth?: number | null
  authType?: number | null
  authInterval?: number | null
  createdAt?: number | null
  authTime?: number | null
}

interface AuthService extends ServiceItem {
  serviceAuth?: AuthInfo | null
}

interface AuthList {
  services: AuthService[]
  total: number
}

const intervalLabels: Record<number, string> = {
  600000: '10分钟',
  3600000: '1小时',
  86400000: '24小时',
}

const authFilters = [
  { value: '', label: '全部' },
  { value: '1', label: '已授权' },
  { value: '0', label: '未授权' },
  { value: '2', label: '已过期' },
  { value: '3', label: '授权中' },
  { value: '4', label: '授权失败' },
]

function formatDateTime(value?: number | null) {
  if (value === undefined || value === null) return '--'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '--'
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

function serviceKey(service: AuthService) {
  return service.deployment?.metadata?.name || service.nameFr || service.nameUs
}

function serviceName(service: AuthService) {
  return service.nameFr || service.nameUs || '--'
}

function serviceType(service: AuthService) {
  const appType = service.service?.metadata?.labels?.['system/appType']
  if (appType === 'business') return '后台服务'
  if (appType === 'front') return '前台服务'
  return '--'
}

function authStatus(service: AuthService) {
  const auth = service.serviceAuth?.auth
  if (auth === 1) return { label: '已授权', className: 'text-[#31c48d]' }
  if (auth === 2) return { label: '已过期', className: 'text-[#e6a23c]' }
  if (auth === 3) return { label: '授权中', className: 'text-[#52a8ff]' }
  if (auth === 4) return { label: '授权失败', className: 'text-[#ff7b7b]' }
  return { label: '未授权', className: 'text-ink' }
}

function authMethod(service: AuthService) {
  const info = service.serviceAuth
  if (!info) return '--'
  if (info.authType === 1) return '一次性授权'
  const interval = intervalLabels[info.authInterval ?? 0]
  return interval ? `定时授权 ${interval}` : '定时授权'
}

export default function ServiceAuthPage() {
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const [keyword, setKeyword] = useState('')
  const [authFilter, setAuthFilter] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [codeOpen, setCodeOpen] = useState(false)
  const [code, setCode] = useState('')
  const [importOpen, setImportOpen] = useState(false)
  const [token, setToken] = useState('')
  const fileRef = useRef<HTMLInputElement | null>(null)
  const [settingOpen, setSettingOpen] = useState(false)
  const [settingRow, setSettingRow] = useState<AuthService | null>(null)
  const [settingType, setSettingType] = useState<'one' | 'schedule'>('one')
  const [settingInterval, setSettingInterval] = useState<number | null>(null)

  const query = useQuery({
    queryKey: ['service-auth'],
    queryFn: () =>
      api.get<AuthList>('/v1/service/serviceAuth', {
        page: 1,
        size: 200,
        keyword: '',
        authType: '',
        serviceType: 1,
      }),
    refetchInterval: 5_000,
  })

  const services = query.data?.services ?? []

  const filtered = useMemo(() => {
    const text = keyword.trim().toLowerCase()
    return services.filter((service) => {
      if (text) {
        const hit = [serviceName(service), serviceKey(service)].some((value) =>
          (value || '').toLowerCase().includes(text),
        )
        if (!hit) return false
      }
      if (!authFilter) return true
      const status = service.serviceAuth?.auth ?? 0
      return String(status) === authFilter
    })
  }, [services, keyword, authFilter])

  const generateMutation = useMutation({
    mutationFn: () => api.post<string>('/auth/gene_identifier', { serviceIdList: selected }),
    onSuccess: (data) => {
      setCode(typeof data === 'string' ? data : JSON.stringify(data))
      setCodeOpen(true)
    },
    onError: (error) => toast.error('获取申请码失败', errorMessage(error)),
  })

  const importMutation = useMutation({
    mutationFn: () =>
      api.post<Array<{ serviceId?: string; result?: boolean }>>('/v1/pub/authing', { authToken: token.trim() }),
    onSuccess: (data) => {
      const success = (data ?? []).filter((item) => item.result).map((item) => item.serviceId).filter(Boolean)
      if (success.length) toast.success('授权成功', success.join(', '))
      else toast.warn('授权未匹配到服务')
      setImportOpen(false)
      setToken('')
      setSelected([])
      queryClient.invalidateQueries({ queryKey: ['service-auth'] })
    },
    onError: (error) => toast.error('授权失败', errorMessage(error)),
  })

  const cancelMutation = useMutation({
    mutationFn: () => api.post('/auth/cancelAuth', selected),
    onSuccess: () => {
      toast.success('取消授权成功')
      setSelected([])
      queryClient.invalidateQueries({ queryKey: ['service-auth'] })
    },
    onError: (error) => toast.error('取消授权失败', errorMessage(error)),
  })

  const updateMutation = useMutation({
    mutationFn: ({ serviceId, authType, authInterval }: { serviceId: string; authType: number; authInterval: number | null }) =>
      api.post('/auth/updateAuthInfo', { serviceId, auth: true, authType, authInterval }),
    onSuccess: () => {
      toast.success('授权设置成功')
      queryClient.invalidateQueries({ queryKey: ['service-auth'] })
    },
    onError: (error) => toast.error('授权设置失败', errorMessage(error)),
  })

  async function setAuth(service: AuthService, interval: number | null) {
    const ok = await confirm({
      title: '服务授权',
      description: '您是否确认修改服务授权？修改后，已授权服务将自动重启。',
      confirmText: '确认',
    })
    if (!ok) return
    updateMutation.mutate({
      serviceId: serviceKey(service),
      authType: interval === null ? 1 : 2,
      authInterval: interval,
    })
  }

  async function cancelAuth() {
    if (selected.length === 0) return
    const ok = await confirm({
      title: '取消授权',
      description: '您是否确认取消服务授权？取消授权后，会自动重启服务。',
      confirmText: '确认',
    })
    if (ok) cancelMutation.mutate()
  }

  function exportCode() {
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = '申请码.txt'
    link.click()
    URL.revokeObjectURL(url)
  }

  async function copyCode() {
    await navigator.clipboard.writeText(code)
    toast.success('申请码已复制')
  }

  async function pickAuthFile(files: FileList | null) {
    const file = files?.[0]
    if (!file) return
    setToken(await file.text())
  }

  const statusHeader = (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button type="button" className="inline-flex items-center gap-1 text-[14px] text-ink-3 hover:text-white">
          授权状态
          <Filter size={10} />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="center"
          sideOffset={4}
          className="z-[75] min-w-[120px] rounded border border-line bg-paper-2 py-1 shadow-[0_10px_30px_rgba(0,0,0,0.45)]"
        >
          {authFilters.map((item) => (
            <DropdownMenu.Item
              key={item.value || 'all'}
              onSelect={() => setAuthFilter(item.value)}
              className="cursor-pointer px-3 py-1.5 text-[14px] text-ink-3 outline-none data-[highlighted]:bg-[#16304a] data-[highlighted]:text-white"
            >
              {item.label}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )

  const columns: Array<Column<AuthService>> = [
    {
      key: 'index',
      header: '序号',
      width: 150,
      align: 'center',
      fixed: 'left',
      cell: (_row, index) => <span className="text-[14px] text-ink">{index + 1}</span>,
    },
    {
      key: 'name',
      header: '服务名称',
      width: 150,
      align: 'center',
      fixed: 'left',
      cell: (row) => <span className="text-[14px] text-ink">{serviceName(row)}</span>,
    },
    {
      key: 'key',
      header: '服务标识',
      width: 150,
      align: 'center',
      cell: (row) => <span className="text-[14px] text-ink">{serviceKey(row)}</span>,
    },
    {
      key: 'type',
      header: '服务类型',
      width: 150,
      align: 'center',
      cell: (row) => <span className="text-[14px] text-ink">{serviceType(row)}</span>,
    },
    {
      key: 'auth',
      header: statusHeader,
      width: 150,
      align: 'center',
      cell: (row) => {
        const status = authStatus(row)
        return <span className={`text-[14px] ${status.className}`}>{status.label}</span>
      },
    },
    {
      key: 'method',
      header: '认证方式',
      width: 150,
      align: 'center',
      cell: (row) => <span className="text-[14px] text-ink">{authMethod(row)}</span>,
    },
    {
      key: 'authTime',
      header: '授权时间',
      width: 150,
      align: 'center',
      cell: (row) => (
        <span className="whitespace-nowrap text-[14px] text-ink">{formatDateTime(row.serviceAuth?.createdAt)}</span>
      ),
    },
    {
      key: 'expire',
      header: '过期时间',
      width: 150,
      align: 'center',
      cell: (row) => (
        <span className="whitespace-nowrap text-[14px] text-ink">{formatDateTime(row.serviceAuth?.authTime)}</span>
      ),
    },
    {
      key: 'actions',
      header: '操作',
      width: 150,
      align: 'center',
      fixed: 'right',
      cell: (row) => (
        <button
          type="button"
          className="text-[14px] text-[#4aa3f0] transition-colors hover:text-[#7cc4ff]"
          onClick={() => {
            const info = row.serviceAuth
            setSettingRow(row)
            if (info?.authType === 2) {
              setSettingType('schedule')
              setSettingInterval(info.authInterval ?? 3600000)
            } else {
              setSettingType('one')
              setSettingInterval(null)
            }
            setSettingOpen(true)
          }}
        >
          授权设置
        </button>
      ),
    },
  ]

  return (
    <div>
      <PageToolbar search={{ value: keyword, onChange: setKeyword, placeholder: '请输入服务名/服务标识搜索', width: 349 }}>
        <Button
          size="sm"
          variant="signal"
          loading={generateMutation.isPending}
          disabled={selected.length === 0}
          onClick={() => generateMutation.mutate()}
        >
          获取申请码
        </Button>
        <Button
          size="sm"
          loading={cancelMutation.isPending}
          disabled={selected.length === 0}
          onClick={cancelAuth}
        >
          取消授权
        </Button>
        <Button
          size="sm"
          variant="signal"
          onClick={() => {
            if (selected.length === 0) {
              toast.warn('请先选择服务')
              return
            }
            setToken('')
            setImportOpen(true)
          }}
        >
          授权服务
        </Button>
      </PageToolbar>

      <Panel bodyClassName="p-0">
        <DataTable
          columns={columns}
          rows={filtered}
          rowKey={(row) => serviceKey(row)}
          loading={query.isLoading}
          pageSize={10}
          scrollBodyHeight="auto"
          selectable
          selectionWidth={80}
          selectionHeader="全选"
          selectedKeys={selected}
          onSelectionChange={setSelected}
          emptyTitle="暂无数据"
        />
      </Panel>

      <Modal
        open={codeOpen}
        onOpenChange={setCodeOpen}
        title="申请码"
        width={660}
        footer={
          <>
            <Button size="sm" onClick={() => setCodeOpen(false)}>
              取消
            </Button>
            <Button size="sm" variant="signal" onClick={() => setCodeOpen(false)}>
              确认
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <Button size="sm" variant="signal" onClick={exportCode}>
              导出申请码文件
            </Button>
            <span className="text-[14px] text-ink-3">复制以下内容</span>
            <button
              type="button"
              aria-label="复制"
              className="text-mute transition-colors hover:text-signal"
              onClick={copyCode}
            >
              <Copy size={13} />
            </button>
          </div>
          <div className="max-h-[260px] overflow-y-auto break-all border border-line bg-paper-2/40 px-3 py-2 font-mono text-[12px] leading-relaxed text-ink">
            {code || '--'}
          </div>
        </div>
      </Modal>

      <Modal
        open={importOpen}
        onOpenChange={(open) => {
          setImportOpen(open)
          if (!open) setToken('')
        }}
        title="服务授权"
        width={600}
        footer={
          <div className="flex w-full items-center justify-between gap-2">
            <input
              ref={fileRef}
              type="file"
              accept=".txt,.lic,.license,.dat"
              className="hidden"
              onChange={(event) => {
                pickAuthFile(event.target.files)
                event.target.value = ''
              }}
            />
            <Button size="sm" variant="signal" onClick={() => fileRef.current?.click()}>
              <Upload size={11} /> 上传授权码文件
            </Button>
            <div className="flex items-center gap-2">
              <Button size="sm" onClick={() => setImportOpen(false)}>
                取消
              </Button>
              <Button
                size="sm"
                variant="signal"
                disabled={!token.trim()}
                loading={importMutation.isPending}
                onClick={() => importMutation.mutate()}
              >
                授权
              </Button>
            </div>
          </div>
        }
      >
        <Field label="授权码" required>
          <textarea
            className="field h-[300px] resize-none font-mono text-[12px] leading-relaxed"
            value={token}
            onChange={(event) => setToken(event.target.value)}
            placeholder="请输入授权码"
          />
        </Field>
      </Modal>

      <Modal
        open={settingOpen}
        onOpenChange={(open) => {
          setSettingOpen(open)
          if (!open) setSettingRow(null)
        }}
        title="授权设置"
        width={420}
        footer={
          <>
            <Button size="sm" onClick={() => setSettingOpen(false)}>
              取消
            </Button>
            <Button
              size="sm"
              variant="signal"
              disabled={settingType === 'schedule' && !settingInterval}
              loading={updateMutation.isPending}
              onClick={async () => {
                if (!settingRow) return
                setSettingOpen(false)
                await setAuth(settingRow, settingType === 'one' ? null : settingInterval)
              }}
            >
              确定
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="授权方式" required>
            <div className="flex items-center gap-4 pt-1">
              <label className="flex cursor-pointer items-center gap-1.5 text-[13px] text-ink-3">
                <input
                  type="radio"
                  name="auth-type"
                  className="accent-[var(--color-signal)]"
                  checked={settingType === 'one'}
                  onChange={() => {
                    setSettingType('one')
                    setSettingInterval(null)
                  }}
                />
                一次性授权
              </label>
              <label className="flex cursor-pointer items-center gap-1.5 text-[13px] text-ink-3">
                <input
                  type="radio"
                  name="auth-type"
                  className="accent-[var(--color-signal)]"
                  checked={settingType === 'schedule'}
                  onChange={() => setSettingType('schedule')}
                />
                定时授权
              </label>
            </div>
          </Field>
          {settingType === 'schedule' && (
            <Field label="授权周期" required>
              <Select
                value={settingInterval != null ? String(settingInterval) : ''}
                onChange={(value) => setSettingInterval(value ? Number(value) : null)}
                options={Object.entries(intervalLabels).map(([v, l]) => ({ value: v, label: l }))}
                placeholder="请选择定时授权周期"
                className="w-full"
              />
            </Field>
          )}
        </div>
      </Modal>
    </div>
  )
}
