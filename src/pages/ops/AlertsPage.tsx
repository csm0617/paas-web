import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, CalendarDays, PlusSquare, Search, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { api, errorMessage } from '@/lib/api'
import type { AlertRecord, AlertRule } from '@/types'
import { DataTable, type Column } from '@/components/DataTable'
import { ActionMenu, Button, FormRow, Modal, PageToolbar, Panel, Select, useConfirm } from '@/components/ui'
import { toast } from '@/stores/toast'
import { cn } from '@/lib/utils'

interface Paged<T> {
  data: T[]
  total: number
  page?: number
  pageSize?: number
}

interface RulePayload {
  metric?: string
  operator?: string | number
  value?: number
}

const INTERVALS = [
  { value: '5m', label: '5分钟' },
  { value: '30m', label: '30分钟' },
  { value: '1h', label: '1小时' },
]

const METRICS = [
  { value: 'cpu', label: 'CPU利用率', unit: '%', min: 1, max: 100 },
  { value: 'memory', label: '内存使用', unit: 'MB', min: 1 },
  { value: 'restart', label: '任一容器连续重启', unit: '次', min: 1 },
  { value: 'pending', label: '服务启动时间', unit: '秒', min: 1 },
]

const STATUS_OPTIONS = [
  { value: 'firing', label: '未处理' },
  { value: 'resolved', label: '已处理' },
]

interface RuleFormItem {
  metric: string
  operator: string
  value: string
  window: string
}

const emptyRule = (): RuleFormItem => ({ metric: 'cpu', operator: '>', value: '80', window: '30' })

function intervalLabel(interval?: string | number | null) {
  const value = String(interval ?? '5m')
  if (value === '30m' || value === '30') return '30分钟'
  if (value === '1h' || value === '60' || value === '1') return '1小时'
  return '5分钟'
}

function normalizeInterval(interval?: string | number | null) {
  const value = String(interval ?? '5m')
  if (value === '30m' || value === '30') return '30m'
  if (value === '1h' || value === '60' || value === '1') return '1h'
  return '5m'
}

function formatDateTime(value?: string | number | null) {
  if (value === undefined || value === null || value === '') return '--'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '--'
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(
    date.getMinutes(),
  )}:${pad(date.getSeconds())}`
}

function recordRuleText(row: AlertRecord) {
  const op = row.operator !== undefined && row.operator !== null ? String(row.operator) : '>'
  const value = row.value !== undefined && row.value !== null ? String(row.value) : '--'
  switch (row.metric) {
    case 'cpu':
      return `CPU利用率 ${op} ${value}%`
    case 'memory':
      return `内存使用 ${op} ${value}MB`
    case 'restart':
      return `${op}分钟内重启 ${value} 次`
    case 'pending':
      return `服务启动时间 ${op} ${value}秒`
    default:
      return row.metric || '--'
  }
}

export default function AlertsPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const isRecords = location.pathname.includes('alert-record')
  const alertType = location.pathname.endsWith('/log') ? 1 : 0
  const isLog = alertType === 1

  const strategyParam = useMemo(() => {
    const params = new URLSearchParams(location.search)
    return params.get('strategyName') || ''
  }, [location.search])

  /* ---------------------------- 告警设置 ---------------------------- */
  const [keyword, setKeyword] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [editing, setEditing] = useState<AlertRule | null>(null)
  const [form, setForm] = useState({ strategyName: '', targetName: '', interval: '5m' })
  const [resourceRules, setResourceRules] = useState<RuleFormItem[]>([emptyRule()])
  const [logRule, setLogRule] = useState({ regex: '', operator: '>', value: '80' })
  const [nameError, setNameError] = useState<string | null>(null)

  /* ---------------------------- 告警记录 ---------------------------- */
  const [strategyName, setStrategyName] = useState(strategyParam)
  const [serviceName, setServiceName] = useState('')
  const [metric, setMetric] = useState('')
  const [status, setStatus] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [applied, setApplied] = useState<Record<string, string>>(
    strategyParam ? { strategyName: strategyParam } : {},
  )
  const [selectedRecords, setSelectedRecords] = useState<string[]>([])

  useEffect(() => {
    setStrategyName(strategyParam)
    setApplied(strategyParam ? { strategyName: strategyParam } : {})
    setSelectedRecords([])
  }, [strategyParam, location.pathname])

  const rulesQuery = useQuery({
    queryKey: ['alert-rules', alertType, keyword],
    queryFn: () => api.get<Paged<AlertRule>>('/cloud/alert', { alertType, page: 1, pageSize: 20, keyword }),
    enabled: !isRecords,
    refetchInterval: 60_000,
  })

  const recordsQuery = useQuery({
    queryKey: ['alert-records', alertType, applied],
    queryFn: () =>
      api.post<Paged<AlertRecord>>('/cloud/alert/record', {
        alertType,
        page: 1,
        pageSize: 100,
        ...applied,
      }),
    enabled: isRecords,
    refetchInterval: 30_000,
  })

  const strategyOptionsQuery = useQuery({
    queryKey: ['alert-strategy-options', alertType],
    queryFn: () => api.get<Paged<AlertRule>>('/cloud/alert', { alertType, page: 1, pageSize: 1000, keyword: '' }),
    enabled: isRecords,
  })

  const servicesQuery = useQuery({
    queryKey: ['alert-service-options'],
    queryFn: () =>
      api.get<{ services?: Array<{ nameUs?: string; nameFr?: string }> }>('/v1/service', {
        page: 1,
        size: 200,
        keyword: '',
      }),
  })

  const rules = rulesQuery.data?.data ?? []
  const records = recordsQuery.data?.data ?? []
  const serviceOptions = (servicesQuery.data?.services ?? [])
    .map((service) => service.nameUs || service.nameFr || '')
    .filter(Boolean)
    .map((name) => ({ value: name, label: name }))
  const strategyOptions = (strategyOptionsQuery.data?.data ?? []).map((rule) => ({
    value: rule.strategyName,
    label: rule.strategyName,
  }))

  const toggleMutation = useMutation({
    mutationFn: ({ id, enable }: { id: string; enable: number }) =>
      api.put('/cloud/alert/enable', undefined, { strategyId: id, enable }),
    onSuccess: () => {
      toast.success('策略状态已更新')
      queryClient.invalidateQueries({ queryKey: ['alert-rules'] })
    },
    onError: (error) => toast.error('更新失败', errorMessage(error)),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.del('/cloud/alert', [id], { alertType }),
    onSuccess: () => {
      toast.success('策略已删除')
      queryClient.invalidateQueries({ queryKey: ['alert-rules'] })
    },
    onError: (error) => toast.error('删除失败', errorMessage(error)),
  })

  const saveMutation = useMutation({
    mutationFn: () => {
      const payloadRules: RulePayload[] = isLog
        ? [{ metric: logRule.regex.trim(), operator: logRule.operator, value: Number(logRule.value) }]
        : resourceRules.map((rule) => ({
            metric: rule.metric,
            operator: rule.metric === 'restart' ? Number(rule.window) : rule.operator,
            value: Number(rule.value),
          }))

      if (editing) {
        return api.put('/cloud/alert', { id: editing.id, interval: form.interval, alertRules: payloadRules })
      }
      return api.post('/cloud/alert', {
        strategyName: form.strategyName.trim(),
        targetName: form.targetName,
        namespace: 'gaop-namespace',
        interval: form.interval,
        alertType,
        enable: 1,
        alertRules: payloadRules,
      })
    },
    onSuccess: () => {
      toast.success(editing ? '策略已修改' : '策略已创建')
      closeEditor()
      queryClient.invalidateQueries({ queryKey: ['alert-rules'] })
    },
    onError: (error) => toast.error(editing ? '修改失败' : '创建失败', errorMessage(error)),
  })

  const deleteRecordsMutation = useMutation({
    mutationFn: (ids: string[]) => api.del('/cloud/alert/record', ids),
    onSuccess: () => {
      toast.success('告警记录已删除')
      setSelectedRecords([])
      queryClient.invalidateQueries({ queryKey: ['alert-records'] })
    },
    onError: (error) => toast.error('删除失败', errorMessage(error)),
  })

  function closeEditor() {
    setCreateOpen(false)
    setEditing(null)
    setForm({ strategyName: '', targetName: '', interval: '5m' })
    setResourceRules([emptyRule()])
    setLogRule({ regex: '', operator: '>', value: '80' })
    setNameError(null)
  }

  async function openEdit(rule: AlertRule) {
    setEditing(rule)
    setCreateOpen(true)
    setForm({
      strategyName: rule.strategyName || '',
      targetName: rule.targetName || '',
      interval: normalizeInterval(rule.interval),
    })
    setNameError(null)
    try {
      const detail = await api.get<{ data?: Array<{ metric?: string; operator?: string | number; value?: number }> }>(
        `/cloud/alert/rule/${rule.id}/1/10`,
      )
      const list = detail?.data ?? []
      if (isLog) {
        const first = list[0]
        setLogRule({
          regex: first?.metric || '',
          operator: first?.operator !== undefined ? String(first.operator) : '>',
          value: first?.value !== undefined ? String(first.value) : '80',
        })
      } else if (list.length > 0) {
        setResourceRules(
          list.map((item) => ({
            metric: item.metric || 'cpu',
            operator: item.metric === 'restart' ? '>' : String(item.operator || '>'),
            value: item.value !== undefined ? String(item.value) : '80',
            window: item.metric === 'restart' && item.operator !== undefined ? String(item.operator) : '30',
          })),
        )
      }
    } catch {
      /* 详情读取失败时保留空表单 */
    }
  }

  function validate() {
    const name = form.strategyName.trim()
    if (!name) {
      setNameError('请输入策略名称')
      return false
    }
    if (!/^[a-z0-9-]{1,36}$/.test(name)) {
      setNameError('策略名称只能包含小写字母、数字和中划线')
      return false
    }
    setNameError(null)
    if (!form.targetName) {
      toast.error('请选择服务')
      return false
    }
    if (isLog && !logRule.regex.trim()) {
      toast.error('请输入需要匹配的正则表达式')
      return false
    }
    return true
  }

  function submitEditor() {
    if (!validate()) return
    saveMutation.mutate()
  }

  async function removeRule(rule: AlertRule) {
    const ok = await confirm({
      title: alertType === 1 ? '删除日志告警策略' : '删除资源告警策略',
      description:
        alertType === 1 ? '确认删除该日志告警策略？此操作不可逆。' : '确认删除该资源告警策略？此操作不可逆。',
      danger: true,
      confirmText: '确认',
    })
    if (ok) deleteMutation.mutate(rule.id)
  }

  function viewRecords(rule: AlertRule) {
    navigate(
      `/ops/alert-record/${alertType === 1 ? 'log' : 'resource'}?strategyName=${encodeURIComponent(rule.strategyName)}`,
    )
  }

  // 告警设置列宽：资源告警与日志告警与厂商一致（214 / 320×5 / 534）
  const ruleIndexWidth = 214
  const ruleColWidth = 320
  const ruleActionsWidth = 534

  const ruleColumns: Array<Column<AlertRule>> = [
    {
      key: 'index',
      header: '序号',
      width: ruleIndexWidth,
      align: 'center',
      fixed: 'left',
      cell: (_row, index) => <span className="text-[14px] text-ink">{index + 1}</span>,
    },
    {
      key: 'name',
      header: '策略名称',
      width: ruleColWidth,
      align: 'center',
      fixed: 'left',
      cell: (row) => (
        <button
          type="button"
          className="block w-full truncate text-[14px] text-signal transition-colors hover:text-info"
          title={row.strategyName}
          onClick={() => openEdit(row)}
        >
          {row.strategyName}
        </button>
      ),
    },
    {
      key: 'target',
      header: '告警对象',
      width: ruleColWidth,
      align: 'center',
      cell: (row) => (
        <span className="block truncate text-[14px] text-ink" title={row.targetName || ''}>
          {row.targetName || '--'}
        </span>
      ),
    },
    {
      key: 'status',
      header: '状态',
      width: ruleColWidth,
      align: 'center',
      cell: (row) => {
        const enabled = Number(row.enable) === 1 || row.enable === true
        return (
          <span className={enabled ? 'text-[14px] text-ok' : 'text-[14px] text-danger'}>
            {enabled ? '已启用' : '已停用'}
          </span>
        )
      },
    },
    {
      key: 'interval',
      header: '告警周期',
      width: ruleColWidth,
      align: 'center',
      cell: (row) => <span className="text-[14px] text-ink">{intervalLabel(row.interval)}</span>,
    },
    {
      key: 'created',
      header: '创建时间',
      width: ruleColWidth,
      align: 'center',
      cell: (row) => (
        <span className="text-[14px] text-ink">{formatDateTime(row.createTime ?? row.createdAt)}</span>
      ),
    },
    {
      key: 'actions',
      header: '操作',
      width: ruleActionsWidth,
      align: 'center',
      fixed: 'right',
      cell: (row) => {
        const enabled = Number(row.enable) === 1 || row.enable === true
        return (
          <div className="flex items-center justify-center gap-4">
            <button
              type="button"
              className="text-[14px] text-signal transition-colors hover:text-info"
              onClick={() => viewRecords(row)}
            >
              查看记录
            </button>
            <ActionMenu
              triggerText="更多"
              items={[
                { label: '编辑', onSelect: () => openEdit(row) },
                {
                  label: enabled ? '停用' : '启用',
                  onSelect: () => toggleMutation.mutate({ id: row.id, enable: enabled ? 0 : 1 }),
                },
                { label: '删除', danger: true, icon: <Trash2 size={12} />, onSelect: () => removeRule(row) },
              ]}
            />
          </div>
        )
      },
    },
  ]

  const recordColumns: Array<Column<AlertRecord>> = [
    {
      key: 'index',
      header: '序号',
      width: 118,
      align: 'center',
      fixed: 'left',
      cell: (_row, index) => <span className="text-[14px] text-ink">{index + 1}</span>,
    },
    {
      key: 'strategy',
      header: '策略名称',
      width: 177,
      align: 'center',
      fixed: 'left',
      cell: (row) => (
        <span className="block truncate text-[14px] text-ink" title={row.strategyName || ''}>
          {row.strategyName || '--'}
        </span>
      ),
    },
    {
      key: 'target',
      header: '告警对象',
      width: 177,
      align: 'center',
      cell: (row) => (
        <span className="block truncate text-[14px] text-ink" title={row.targetName || ''}>
          {row.targetName || '--'}
        </span>
      ),
    },
    {
      key: 'time',
      header: '告警时间',
      width: 177,
      align: 'center',
      cell: (row) => (
        <span className="whitespace-nowrap text-[14px] text-ink">
          {formatDateTime(row.alertTime ?? row.startTime ?? row.createdAt)}
        </span>
      ),
    },
    {
      key: 'status',
      header: '状态',
      width: 177,
      align: 'center',
      cell: (row) => {
        const firing = row.status === 'firing' || Number(row.status) === 1
        return (
          <span className={firing ? 'text-[14px] text-danger' : 'text-[14px] text-ok'}>
            {firing ? '未处理' : '已处理'}
          </span>
        )
      },
    },
    {
      key: 'rule',
      header: '告警规则',
      width: 177,
      align: 'center',
      cell: (row) => {
        const text = recordRuleText(row)
        return (
          <span className="block truncate text-[14px] text-ink" title={text}>
            {text}
          </span>
        )
      },
    },
    {
      key: 'current',
      header: '告警当前值',
      width: 177,
      align: 'center',
      cell: (row) => <span className="text-[14px] text-ink">{row.currentValue ?? '--'}</span>,
    },
  ]

  function applyFilters() {
    setApplied({
      ...(strategyName.trim() ? { strategyName: strategyName.trim() } : {}),
      ...(serviceName ? { targetName: serviceName } : {}),
      ...(!isLog && metric ? { metric } : {}),
      ...(status ? { status } : {}),
      ...(startDate ? { startTime: startDate } : {}),
      ...(endDate ? { endTime: endDate } : {}),
    })
    setSelectedRecords([])
  }

  async function removeRecords() {
    if (selectedRecords.length === 0) return
    const ok = await confirm({
      title: alertType === 1 ? '删除日志告警记录' : '删除资源告警记录',
      description:
        alertType === 1 ? '确认删除该日志告警记录？此操作不可逆。' : '确认删除该资源告警记录？此操作不可逆。',
      danger: true,
      confirmText: '确认',
    })
    if (ok) deleteRecordsMutation.mutate(selectedRecords)
  }

  function updateRule(index: number, patch: Partial<RuleFormItem>) {
    setResourceRules((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)))
  }

  return (
    <div>
      {!isRecords && (
        <PageToolbar
          search={{
            value: keyword,
            onChange: setKeyword,
            placeholder: '请输入策略或服务名称搜索',
            width: 349,
            onSubmit: () => rulesQuery.refetch(),
          }}
        >
          <Button size="sm" variant="primary" onClick={() => setCreateOpen(true)}>
            <PlusSquare size={11} /> 创建策略
          </Button>
        </PageToolbar>
      )}

      {isRecords && (
        <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          {strategyParam && (
            <Button size="sm" variant="primary" onClick={() => navigate(-1)}>
              <ArrowLeft size={11} /> 返回
            </Button>
          )}
          <Select
            className="h-8 w-[400px]"
            value={strategyName}
            placeholder="输入策略名搜索"
            searchable
            options={strategyOptions}
            onChange={setStrategyName}
          />
          <Select
            className="h-8 w-[400px]"
            value={serviceName}
            placeholder="输入服务名搜索"
            searchable
            options={serviceOptions}
            onChange={setServiceName}
          />
          {!isLog && (
            <Select
              className="h-8 w-[400px]"
              value={metric}
              placeholder="选择告警指标"
              options={METRICS.map((item) => ({ value: item.value, label: item.label }))}
              onChange={setMetric}
            />
          )}
          <Select
            className="h-8 w-[100px]"
            value={status}
            placeholder="状态"
            options={STATUS_OPTIONS}
            onChange={setStatus}
          />
          <DateField value={startDate} onChange={setStartDate} placeholder="请选择起始日期" />
          <DateField value={endDate} onChange={setEndDate} placeholder="请选择结束日期" />
          <Button size="sm" variant="primary" onClick={applyFilters}>
            <Search size={11} /> 立即查询
          </Button>
          <Button
            size="sm"
            className={selectedRecords.length ? 'btn-danger-solid' : undefined}
            disabled={selectedRecords.length === 0}
            onClick={removeRecords}
          >
            <Trash2 size={11} /> 删除记录
          </Button>
        </div>
      )}

      <Panel bodyClassName="p-0">
        {isRecords ? (
          <DataTable
            columns={recordColumns}
            rows={records}
            rowKey={(row) => row.id}
            loading={recordsQuery.isLoading}
            pageSize={20}
            scrollBodyHeight="auto"
            selectable
            selectedKeys={selectedRecords}
            onSelectionChange={setSelectedRecords}
            emptyTitle="暂无数据"
          />
        ) : (
          <DataTable
            columns={ruleColumns}
            rows={rules}
            rowKey={(row) => row.id}
            loading={rulesQuery.isLoading}
            pageSize={20}
            scrollBodyHeight="auto"
            emptyTitle="暂无数据"
          />
        )}
      </Panel>

      <Modal
        open={createOpen}
        onOpenChange={(open) => {
          if (!open) closeEditor()
          else setCreateOpen(true)
        }}
        title={
          editing
            ? `编辑${alertType === 1 ? '日志' : '资源'}告警策略`
            : `创建${alertType === 1 ? '日志' : '资源'}告警策略`
        }
        titleAlign="center"
        width={650}
        headerStyle={{ background: 'var(--color-head)', borderBottomColor: 'var(--color-line)' }}
        bodyStyle={{ padding: 20 }}
        footer={
          <div className="flex w-full justify-center gap-2">
            <Button size="sm" onClick={closeEditor}>
              取消
            </Button>
            <Button size="sm" variant="primary" loading={saveMutation.isPending} onClick={submitEditor}>
              确定
            </Button>
          </div>
        }
      >
        <FormRow label="策略名称" required labelWidth={104}>
          <input
            className={cn('field', nameError && '!border-[#ff5c5c]')}
            value={form.strategyName}
            disabled={!!editing}
            onChange={(event) => {
              setForm({ ...form, strategyName: event.target.value })
              setNameError(null)
            }}
          />
          {nameError && <div className="mt-1 text-[14px] text-danger">{nameError}</div>}
        </FormRow>
        <div className="mt-3">
          <FormRow label="服务" required labelWidth={104}>
            <Select
              value={form.targetName}
              placeholder="输入服务名搜索"
              searchable
              disabled={!!editing}
              options={serviceOptions}
              onChange={(value) => setForm({ ...form, targetName: value })}
            />
          </FormRow>
        </div>
        <div className="mt-3">
          <FormRow label="监控周期" required labelWidth={104}>
            <Select
              value={form.interval}
              options={INTERVALS}
              onChange={(value) => setForm({ ...form, interval: value })}
            />
          </FormRow>
        </div>

        {isLog ? (
          <div className="mt-3">
            <FormRow label="日志正则" required labelWidth={104}>
              <div className="flex items-center gap-2">
                <input
                  className="field h-8 min-w-0 flex-1"
                  placeholder="请输入需要匹配的正则表达式"
                  value={logRule.regex}
                  onChange={(event) => setLogRule({ ...logRule, regex: event.target.value })}
                />
                <OperatorSelect
                  value={logRule.operator}
                  onChange={(value) => setLogRule({ ...logRule, operator: value })}
                />
                <ValueInput
                  value={logRule.value}
                  onChange={(value) => setLogRule({ ...logRule, value })}
                  unit="次"
                />
              </div>
            </FormRow>
          </div>
        ) : (
          <div className="mt-3">
            <div className="flex gap-2">
              <div className="w-[104px] flex-none pt-[6px] text-right text-[14px] leading-5 text-ink">告警规则：</div>
              <div className="min-w-0 flex-1 space-y-2.5">
                {resourceRules.map((rule, index) => {
                  const metric = METRICS.find((item) => item.value === rule.metric) || METRICS[0]
                  return (
                    <div key={index} className="flex items-center gap-2">
                      <Select
                        className="h-8 flex-1"
                        value={rule.metric}
                        options={METRICS.map((item) => ({ value: item.value, label: item.label }))}
                        onChange={(value) => updateRule(index, { metric: value })}
                      />
                      {rule.metric === 'restart' ? (
                        <>
                          <input
                            className="field h-8 w-[60px] flex-none text-center"
                            value={rule.window}
                            onChange={(event) => updateRule(index, { window: event.target.value })}
                          />
                          <span className="whitespace-nowrap text-[14px] text-ink">分钟内重启</span>
                        </>
                      ) : (
                        <OperatorSelect
                          value={rule.operator}
                          onChange={(value) => updateRule(index, { operator: value })}
                        />
                      )}
                      <ValueInput
                        value={rule.value}
                        onChange={(value) => updateRule(index, { value })}
                        unit={metric.unit}
                        max={metric.max}
                      />
                      <button
                        type="button"
                        className="w-[60px] flex-none text-center text-[14px] text-danger transition-colors hover:text-danger"
                        onClick={() =>
                          setResourceRules((prev) =>
                            prev.length > 1 ? prev.filter((_, i) => i !== index) : prev,
                          )
                        }
                      >
                        删除
                      </button>
                    </div>
                  )
                })}
                <button
                  type="button"
                  className="text-[14px] text-signal transition-colors hover:text-info"
                  onClick={() => setResourceRules((prev) => [...prev, emptyRule()])}
                >
                  添加告警规则
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}

function OperatorSelect({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <Select
      className="h-8 w-[50px] flex-none"
      searchable={false}
      value={value}
      options={[
        { value: '>', label: '>' },
        { value: '<', label: '<' },
      ]}
      onChange={onChange}
    />
  )
}

function ValueInput({
  value,
  onChange,
  unit,
  max,
}: {
  value: string
  onChange: (value: string) => void
  unit: string
  max?: number
}) {
  return (
    <div className="flex h-8 flex-none">
      <input
        className="field h-8 w-[68px] rounded-r-none text-center"
        value={value}
        max={max}
        onChange={(event) => onChange(event.target.value.replace(/[^\d.]/g, ''))}
      />
      <span className="flex w-[38px] items-center justify-center border border-l-0 border-line-strong bg-paper-3 text-[14px] text-ink-3">
        {unit}
      </span>
    </div>
  )
}

function DateField({
  value,
  onChange,
  placeholder,
}: {
  value: string
  onChange: (value: string) => void
  placeholder: string
}) {
  return (
    <div className="field relative flex h-8 w-[400px] items-center">
      <input
        type="date"
        className="absolute inset-0 h-full w-full cursor-pointer bg-transparent px-2 text-[14px] text-ink opacity-0 [color-scheme:dark]"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <span className={cn('flex-1 pl-2 text-[14px]', value ? 'text-ink' : 'text-mute')}>
        {value || placeholder}
      </span>
      <CalendarDays size={13} className="mr-2 flex-none text-mute" />
    </div>
  )
}
