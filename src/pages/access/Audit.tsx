import { Download, Info } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import type { AuditItem } from '@/types'
import { DateTimeRangePicker } from '@/components/DateTimeRangePicker'
import { DataTable, type Column } from '@/components/DataTable'
import { Button, PageToolbar, Panel, Select, Tip } from '@/components/ui'

interface AuditDictItem {
  id?: number
  parentId?: number
  dictionaryKey?: string
  dictionaryName?: string
}

function formatDateTime(value?: number | null) {
  if (value === undefined || value === null) return '--'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '--'
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

export default function AuditPage() {
  const [keyword, setKeyword] = useState('')
  const [moduleName, setModuleName] = useState('')
  const [range, setRange] = useState({ start: '', end: '' })
  const startMs = range.start ? new Date(range.start).getTime() : undefined
  const endMs = range.end ? new Date(range.end).getTime() : undefined

  const dictQuery = useQuery({
    queryKey: ['audit-dictionary', 100],
    queryFn: () => api.get<{ list?: AuditDictItem[] }>('/audit/dictionaryList', { parentId: 100 }),
  })
  const moduleOptions = (dictQuery.data?.list ?? []).filter((item) => !!item.dictionaryKey)
  const typeLabels = useMemo(
    () =>
      Object.fromEntries(
        moduleOptions.map((item) => [item.dictionaryKey || '', item.dictionaryName || item.dictionaryKey || '']),
      ) as Record<string, string>,
    [moduleOptions],
  )
  const query = useQuery({
    queryKey: ['audit', moduleName, startMs, endMs],
    queryFn: () =>
      api.get<{ list: AuditItem[]; total: number }>('/audit', {
        page: 1,
        size: 1000,
        moduleName: moduleName || undefined,
        start: startMs,
        end: endMs,
      }),
  })

  const list = query.data?.list ?? []
  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    if (!q) return list
    return list.filter(
      (item) =>
        item.username.toLowerCase().includes(q) ||
        (item.reasonName || '').toLowerCase().includes(q) ||
        (item.moduleName || '').toLowerCase().includes(q) ||
        (item.ip || '').includes(q) ||
        (item.requestPath || '').toLowerCase().includes(q),
    )
  }, [list, keyword])

  function exportLogs() {
    const header = '序号,用户名,关联席位,行为,行为类型,主机IP,行为时间\n'
    const rows = filtered
      .map((item, index) =>
        [
          index + 1,
          item.username,
          item.roleName || '',
          item.reasonName || item.reason || '',
          typeLabels[item.moduleName || ''] || item.moduleName || '',
          item.ip || '',
          formatDateTime(item.createdAt),
        ]
          .map((value) => `"${String(value).replace(/"/g, '""')}"`)
          .join(','),
      )
      .join('\n')
    const blob = new Blob([`\ufeff${header}${rows}`], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `audit-${Date.now()}.csv`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  const cellHeightClass = 'h-[55px]!'

  const columns: Array<Column<AuditItem>> = [
    {
      key: 'index',
      header: '序号',
      width: 122,
      align: 'center',
      className: cellHeightClass,
      cell: (_row, index) => <span className="text-[14px] text-ink">{index + 1}</span>,
    },
    {
      key: 'username',
      header: '用户名',
      width: 183,
      align: 'center',
      className: cellHeightClass,
      cell: (row) => <span className="text-[14px] text-ink">{row.username}</span>,
    },
    {
      key: 'seat',
      header: '关联席位',
      width: 183,
      align: 'center',
      className: cellHeightClass,
      cell: (row) => <span className="text-[14px] text-ink">{row.roleName || '--'}</span>,
    },
    {
      key: 'action',
      header: '行为',
      width: 183,
      align: 'center',
      className: cellHeightClass,
      cell: (row) => {
        const isLogin = row.reason === 'LOGIN'
        return (
          <span className="inline-flex items-center justify-center">
            <span className={cn('text-[14px]', isLogin ? 'text-[#33b867]' : 'text-ink')}>
              {row.reasonName || row.reason || '--'}
            </span>
            {!isLogin && row.dictionaryType ? (
              <Tip content={row.dictionaryType}>
                <button
                  type="button"
                  aria-label={row.dictionaryType}
                  className="ml-[5px] inline-flex items-center text-mute transition-colors hover:text-[#7cc4ff]"
                >
                  <Info size={12} />
                </button>
              </Tip>
            ) : null}
          </span>
        )
      },
    },
    {
      key: 'type',
      header: '行为类型',
      width: 183,
      align: 'center',
      className: cellHeightClass,
      cell: (row) => (
        <span className="text-[14px] text-ink">{typeLabels[row.moduleName || ''] || row.moduleName || '--'}</span>
      ),
    },
    {
      key: 'ip',
      header: '主机IP',
      width: 184,
      align: 'center',
      className: cellHeightClass,
      cell: (row) => <span className="text-[14px] text-ink">{row.ip || '--'}</span>,
    },
    {
      key: 'time',
      header: '行为时间',
      width: 183,
      align: 'center',
      className: cellHeightClass,
      cell: (row) => <span className="whitespace-nowrap text-[14px] text-ink">{formatDateTime(row.createdAt)}</span>,
    },
  ]

  return (
    <div>
      <PageToolbar
        extra={
          <>
            <Select
              className="h-8 w-[150px] text-[14px]"
              value={moduleName}
              options={[
                { value: '', label: '请选择行为类型' },
                ...moduleOptions.map((item) => ({
                  value: item.dictionaryKey || '',
                  label: item.dictionaryName || item.dictionaryKey || '',
                })),
              ]}
              onChange={(value) => setModuleName(value)}
            />
            <DateTimeRangePicker
              start={range.start}
              end={range.end}
              className="w-[300px]"
              onChange={(start, end) => setRange({ start, end })}
            />
          </>
        }
        search={{ value: keyword, onChange: setKeyword, placeholder: '请输入用户名搜索', width: 354 }}
      >
        <Button size="sm" variant="primary" onClick={exportLogs}>
          <Download size={11} /> 导出
        </Button>
      </PageToolbar>

      <Panel bodyClassName="p-0">
        <DataTable
          columns={columns}
          rows={filtered}
          rowKey={(row) => String(row.id)}
          loading={query.isLoading}
          pageSize={10}
          scrollBodyHeight="auto"
          rowHeight={55}
          emptyTitle="暂无数据"
        />
      </Panel>
    </div>
  )
}
