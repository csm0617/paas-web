import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { dump, load } from 'js-yaml'
import { Check, Copy, Plus } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation } from 'react-router-dom'
import { ApiError, api, errorMessage } from '@/lib/api'
import type { VipItem } from '@/types'
import { DataTable, type Column } from '@/components/DataTable'
import { Button, Field, Modal, PageToolbar, Panel, Select, useConfirm } from '@/components/ui'
import { toast } from '@/stores/toast'

interface InterfaceItem {
  index: number
  name: string
  mac: string
  flags: string
  addresses: string[]
}

interface K8sServicePort {
  name?: string
  port?: number
  nodePort?: number
  protocol?: string
  targetPort?: number | string
}

interface K8sService {
  metadata?: {
    name?: string
    namespace?: string
    creationTimestamp?: string
    labels?: Record<string, string>
    managedFields?: unknown
  }
  spec?: {
    type?: string
    clusterIP?: string
    ports?: K8sServicePort[]
    selector?: Record<string, string>
  }
}

interface ServiceRow {
  name: string
  namespace: string
  type: string
  clusterIP: string
  ports: K8sServicePort[]
  createdAt?: string
  selector?: Record<string, string>
}

const DEFAULT_NAMESPACE = 'gaop-namespace'

const SERVICE_TEMPLATE = `apiVersion: v1
kind: Service
metadata:
  name: ''
  namespace: ${DEFAULT_NAMESPACE}
spec:
  type: ClusterIP
  selector: {}
  ports:
    - name: tcp-8080
      protocol: TCP
      port: 8080
      targetPort: 8080
`

function formatDateTime(value?: string | number | null) {
  if (value === undefined || value === null || value === '') return '--'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '--'
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

function toYaml(manifest: unknown) {
  const clone = JSON.parse(JSON.stringify(manifest)) as Record<string, unknown>
  const metadata = clone.metadata as Record<string, unknown> | undefined
  if (metadata) delete metadata.managedFields
  return dump(clone)
}

/** 单节点部署下 vip-daemon 返回 501：不支持高可用虚拟 IP 管理 */
function isVipUnsupported(error: unknown) {
  const detail = error instanceof ApiError && error.payload ? JSON.stringify(error.payload) : ''
  return /not implemented|not supported|single-node|501/i.test(`${errorMessage(error)} ${detail}`)
}

const VIP_UNSUPPORTED_MESSAGE = '当前为单节点部署，未启用高可用（HA）虚拟 IP 管理，请在多节点集群环境中使用该功能。'

/** 集群内地址弹层：点击展开，逐条复制（对齐厂商交互） */
function AddressPopover({ addresses }: { addresses: string[] }) {
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState({ top: 0, left: 0 })
  const [copied, setCopied] = useState<string | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const panelRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return
    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node
      if (panelRef.current?.contains(target) || triggerRef.current?.contains(target)) return
      setOpen(false)
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  function toggle() {
    if (!open && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect()
      // 与厂商一致：弹层出现在触发按钮右侧
      setPosition({ top: rect.top - 2, left: rect.right + 8 })
    }
    setOpen((value) => !value)
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(text)
      window.setTimeout(() => setCopied((current) => (current === text ? null : current)), 1200)
    } catch {
      toast.error('复制失败', '当前浏览器不支持剪贴板')
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="text-[14px] text-[#4aa3f0] transition-colors hover:text-[#7cc4ff]"
        onClick={toggle}
      >
        查看访问地址
      </button>
      {open &&
        createPortal(
          <div
            ref={panelRef}
            style={{ top: position.top, left: position.left }}
            className="fixed z-[80] min-w-[180px] space-y-1 rounded border border-[#2b4c6d] bg-[#0b1c2d] px-2.5 py-2 shadow-lg"
          >
            {addresses.map((address) => (
              <div key={address} className="flex items-center gap-2">
                <span className="whitespace-nowrap font-mono text-[12px] text-[#dbe9f7]">{address}</span>
                <button
                  type="button"
                  aria-label="复制"
                  title="复制"
                  className="text-mute transition-colors hover:text-signal"
                  onClick={() => copy(address)}
                >
                  {copied === address ? <Check size={11} className="text-ok" /> : <Copy size={11} />}
                </button>
              </div>
            ))}
          </div>,
          document.body,
        )}
    </>
  )
}

export default function NetworkPage() {
  const location = useLocation()
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const tab = location.pathname.includes('vipmanage') ? 'vip' : 'services'

  const [keyword, setKeyword] = useState('')
  const [addOpen, setAddOpen] = useState(false)
  const [ip, setIp] = useState('')
  const [netName, setNetName] = useState('')
  const [yamlOpen, setYamlOpen] = useState(false)
  const [yamlTarget, setYamlTarget] = useState<ServiceRow | null>(null)
  const [yamlText, setYamlText] = useState('')
  const [yamlErrors, setYamlErrors] = useState<string[]>([])
  const [yamlLoading, setYamlLoading] = useState(false)

  const servicesQuery = useQuery({
    queryKey: ['k8s-services'],
    queryFn: async () => {
      const data = await api.get<{ items: K8sService[] }>(`/k8s/api/v1/namespaces/${DEFAULT_NAMESPACE}/services`, {
        pretty: 'true',
      })
      return (data.items ?? [])
        .map<ServiceRow>((item) => ({
          name: item.metadata?.name || '',
          namespace: item.metadata?.namespace || DEFAULT_NAMESPACE,
          type: item.spec?.type || 'ClusterIP',
          clusterIP: item.spec?.clusterIP || '--',
          ports: item.spec?.ports ?? [],
          createdAt: item.metadata?.creationTimestamp,
          selector: item.spec?.selector,
        }))
        .filter((item) => item.name)
        // 厂商按创建时间倒序展示
        .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
    },
    enabled: tab === 'services',
    refetchInterval: 30_000,
  })

  const vipQuery = useQuery({
    queryKey: ['vips'],
    queryFn: () => api.get<VipItem[]>('/v1/pub/vip'),
    enabled: tab === 'vip',
  })

  const interfacesQuery = useQuery({
    queryKey: ['vip-interfaces'],
    queryFn: () => api.get<InterfaceItem[]>('/v1/pub/vip/interfaces'),
    enabled: tab === 'vip',
  })

  const services = servicesQuery.data ?? []
  const vips = vipQuery.data ?? []
  const interfaces = interfacesQuery.data ?? []

  const filteredServices = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    if (!q) return services
    return services.filter(
      (row) => row.name.toLowerCase().includes(q) || row.clusterIP.toLowerCase().includes(q),
    )
  }, [services, keyword])

  const addVipMutation = useMutation({
    mutationFn: () => api.post('/v1/pub/vip', { ip: ip.trim(), netName }),
    onSuccess: () => {
      toast.success('虚拟 IP 已添加')
      setAddOpen(false)
      setIp('')
      queryClient.invalidateQueries({ queryKey: ['vips'] })
    },
    onError: (error) => {
      if (isVipUnsupported(error)) {
        toast.error('当前环境不支持虚拟IP', VIP_UNSUPPORTED_MESSAGE)
        return
      }
      toast.error('添加失败', errorMessage(error))
    },
  })

  const deleteVipMutation = useMutation({
    mutationFn: (item: VipItem) => api.del('/v1/pub/vip', item),
    onSuccess: () => {
      toast.success('虚拟 IP 已删除')
      queryClient.invalidateQueries({ queryKey: ['vips'] })
    },
    onError: (error) => {
      if (isVipUnsupported(error)) {
        toast.error('当前环境不支持虚拟IP', VIP_UNSUPPORTED_MESSAGE)
        return
      }
      toast.error('删除失败', errorMessage(error))
    },
  })

  async function removeVip(item: VipItem) {
    const ok = await confirm({
      title: `删除虚拟 IP ${item.ip}？`,
      description: `将从网卡 ${item.netName} 上移除该地址，引用此地址的服务可能中断。`,
      danger: true,
      confirmText: '删除地址',
    })
    if (ok) deleteVipMutation.mutate(item)
  }

  function openCreateYaml() {
    setYamlTarget(null)
    setYamlText(SERVICE_TEMPLATE)
    setYamlErrors([])
    setYamlOpen(true)
  }

  async function openEditYaml(row: ServiceRow) {
    setYamlTarget(row)
    setYamlText('')
    setYamlErrors([])
    setYamlLoading(true)
    setYamlOpen(true)
    try {
      const manifest = await api.get<Record<string, unknown>>(
        `/k8s/api/v1/namespaces/${row.namespace}/services/${row.name}`,
      )
      setYamlText(toYaml(manifest))
    } catch (error) {
      toast.error('读取 Service 配置失败', errorMessage(error))
      setYamlOpen(false)
    } finally {
      setYamlLoading(false)
    }
  }

  const saveYamlMutation = useMutation({
    mutationFn: () => {
      if (!yamlText.trim()) throw new Error('YAML 内容不能为空')
      let manifest: Record<string, unknown>
      try {
        manifest = load(yamlText) as Record<string, unknown>
      } catch (error) {
        throw new Error(`YAML 解析失败：${(error as Error).message}`)
      }
      if (!manifest || typeof manifest !== 'object') throw new Error('YAML 内容不是合法的对象')
      const kind = manifest.kind as string | undefined
      if (kind && kind !== 'Service') throw new Error(`仅支持 Service 类型，当前为 ${kind}`)
      const metadata = (manifest.metadata ?? {}) as { name?: string; namespace?: string }
      const name = metadata.name?.trim()
      if (!name) throw new Error('metadata.name 不能为空')
      const namespace = metadata.namespace?.trim() || DEFAULT_NAMESPACE
      if (yamlTarget) {
        return api.put(`/k8s/api/v1/namespaces/${namespace}/services/${name}`, manifest)
      }
      return api.post(`/k8s/api/v1/namespaces/${namespace}/services`, manifest)
    },
    onSuccess: () => {
      toast.success(yamlTarget ? 'Service 配置已更新' : '服务发现已创建')
      setYamlOpen(false)
      setYamlTarget(null)
      queryClient.invalidateQueries({ queryKey: ['k8s-services'] })
    },
    onError: (error) => {
      const message = errorMessage(error)
      setYamlErrors([message])
      toast.error('保存失败', message)
    },
  })

  const deleteServiceMutation = useMutation({
    mutationFn: (row: ServiceRow) => api.del(`/k8s/api/v1/namespaces/${row.namespace}/services/${row.name}`),
    onSuccess: () => {
      toast.success('服务发现已删除')
      queryClient.invalidateQueries({ queryKey: ['k8s-services'] })
    },
    onError: (error) => toast.error('删除失败', errorMessage(error)),
  })

  async function removeService(row: ServiceRow) {
    const ok = await confirm({
      title: `删除服务发现「${row.name}」？`,
      description: '删除后该服务的集群内访问地址将立即失效，依赖它的应用可能中断。',
      confirmText: '删除',
      danger: true,
    })
    if (ok) deleteServiceMutation.mutate(row)
  }

  const serviceColumns: Array<Column<ServiceRow>> = [
    {
      key: 'index',
      header: '序号',
      width: 117.5,
      align: 'center',
      cell: (_row, index) => <span className="text-[14px] text-ink">{index + 1}</span>,
    },
    {
      key: 'name',
      header: '服务标识',
      width: 300.2,
      align: 'center',
      tooltip: true,
      cell: (row) => <span className="text-[14px] text-ink">{row.name}</span>,
    },
    {
      key: 'clusterIP',
      header: '集群IP',
      width: 176.3,
      align: 'center',
      cell: (row) => <span className="text-[14px] text-ink">{row.clusterIP}</span>,
    },
    {
      key: 'address',
      header: '集群内地址',
      width: 217.5,
      align: 'center',
      cell: (row) => {
        const addresses = row.ports.length
          ? row.ports.map((port) => `${row.name}.${row.namespace}:${port.port ?? '--'}`)
          : [`${row.name}.${row.namespace}`]
        return <AddressPopover addresses={addresses} />
      },
    },
    {
      key: 'created',
      header: '创建时间',
      width: 176.3,
      align: 'center',
      cell: (row) => <span className="whitespace-nowrap text-[14px] text-ink">{formatDateTime(row.createdAt)}</span>,
    },
    {
      key: 'actions',
      header: '操作',
      width: 234.2,
      align: 'center',
      cell: (row) => (
        <div className="flex items-center justify-center gap-3 text-[14px]">
          <button
            type="button"
            className="text-[#4aa3f0] transition-colors hover:text-[#7cc4ff]"
            onClick={() => openEditYaml(row)}
          >
            查看/编辑Yaml
          </button>
          <button
            type="button"
            className="text-[#ff7b7b] transition-colors hover:text-[#ff9a9a]"
            onClick={() => removeService(row)}
          >
            删除
          </button>
        </div>
      ),
    },
  ]

  const vipColumns: Array<Column<VipItem>> = [
    {
      key: 'index',
      header: '序号',
      width: 118.2,
      align: 'center',
      cell: (_row, index) => <span className="text-[14px] text-ink">{index + 1}</span>,
    },
    {
      key: 'ip',
      header: '虚拟IP',
      width: 333.3,
      align: 'center',
      cell: (row) => <span className="text-[14px] text-ink">{row.ip}</span>,
    },
    {
      key: 'net',
      header: '绑定网卡',
      width: 333.3,
      align: 'center',
      cell: (row) => <span className="text-[14px] text-ink">{row.netName || '--'}</span>,
    },
    {
      key: 'actions',
      header: '操作',
      width: 234.3,
      align: 'center',
      cell: (row) => (
        <button
          type="button"
          className="text-[14px] text-[#ff7b7b] transition-colors hover:text-[#ff9a9a]"
          onClick={() => removeVip(row)}
        >
          删除
        </button>
      ),
    },
  ]

  if (tab === 'vip') {
    return (
      <div>
        <PageToolbar>
          <Button size="sm" variant="signal" onClick={() => setAddOpen(true)}>
            <Plus size={11} /> 新增虚拟IP
          </Button>
        </PageToolbar>

        <Panel bodyClassName="p-0">
          <DataTable
            columns={vipColumns}
            rows={vips}
            rowKey={(row) => `${row.netName}-${row.ip}`}
            loading={vipQuery.isLoading}
            pageSize={10}
            scrollBodyHeight="auto"
            emptyTitle="暂无数据"
          />
        </Panel>

        <Modal
          open={addOpen}
          onOpenChange={setAddOpen}
          title="添加虚拟IP"
          width={520}
          titleAlign="center"
          headerStyle={{ background: 'var(--color-head)', borderBottomColor: 'var(--color-line)' }}
          bodyStyle={{ padding: 20 }}
          footerClassName="border-t-0 bg-transparent"
          footer={
            <>
              <Button size="sm" onClick={() => setAddOpen(false)}>
                取消
              </Button>
              <Button
                size="sm"
                variant="signal"
                disabled={!ip.trim() || !netName}
                loading={addVipMutation.isPending}
                onClick={() => addVipMutation.mutate()}
              >
                确定
              </Button>
            </>
          }
        >
          <div className="space-y-3">
            <Field label="绑定网卡" required>
              <Select
                value={netName}
                placeholder="请选择网卡"
                options={interfaces.map((item) => ({
                  value: item.name,
                  label: `${item.name} · ${item.addresses[0] ?? ''}`,
                }))}
                onChange={(value) => setNetName(value)}
              />
            </Field>
            <Field label="IP地址" required>
              <input
                className="field font-mono"
                value={ip}
                onChange={(event) => setIp(event.target.value)}
              />
            </Field>
          </div>
        </Modal>
      </div>
    )
  }

  return (
    <div>
      <PageToolbar
        search={{
          value: keyword,
          onChange: setKeyword,
          placeholder: '请输入服务发现名称搜索',
          width: 349,
        }}
      >
        <Button size="sm" variant="signal" onClick={openCreateYaml}>
          <Plus size={11} /> 创建服务发现
        </Button>
      </PageToolbar>

      <Panel bodyClassName="p-0">
        <DataTable
          columns={serviceColumns}
          rows={filteredServices}
          rowKey={(row) => `${row.namespace}/${row.name}`}
          loading={servicesQuery.isLoading}
          pageSize={10}
          scrollBodyHeight="auto"
          emptyTitle="暂无数据"
        />
      </Panel>

      <Modal
        open={yamlOpen}
        onOpenChange={(open) => {
          setYamlOpen(open)
          if (!open) {
            setYamlTarget(null)
            setYamlErrors([])
          }
        }}
        title={yamlTarget ? `查看/编辑 Yaml · ${yamlTarget.name}` : '创建服务发现'}
        width={960}
        titleAlign="center"
        headerStyle={{ background: 'var(--color-head)', borderBottomColor: 'var(--color-line)' }}
        bodyStyle={{ padding: 20 }}
        footerClassName="border-t-0 bg-transparent"
        footer={
          <>
            <Button
              size="sm"
              onClick={() => {
                setYamlOpen(false)
                setYamlTarget(null)
              }}
            >
              取消
            </Button>
            <Button
              size="sm"
              variant="signal"
              disabled={yamlLoading || !yamlText.trim()}
              loading={saveYamlMutation.isPending}
              onClick={() => saveYamlMutation.mutate()}
            >
              保存
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="mono text-[12px] tracking-[0.14em] text-mute">YAML</div>
          <textarea
            className="field min-h-[420px] font-mono text-[12px] leading-relaxed"
            spellCheck={false}
            value={yamlLoading ? '' : yamlText}
            placeholder={yamlLoading ? '正在读取 Service 配置…' : ''}
            onChange={(event) => {
              setYamlText(event.target.value)
              setYamlErrors([])
            }}
          />
          <div className="border border-line bg-paper-2/40 px-3 py-2">
            <div className="mono mb-1 text-[12px] tracking-[0.14em] text-mute">错误调试窗口</div>
            {yamlErrors.length === 0 ? (
              <div className="text-[12px] text-ink-3">暂未发现错误</div>
            ) : (
              yamlErrors.map((message, index) => (
                <div key={index} className="text-[12px] text-[#ff7b7b]">
                  {message}
                </div>
              ))
            )}
          </div>
        </div>
      </Modal>
    </div>
  )
}
