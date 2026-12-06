import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { api } from '@/lib/api'
import { Badge, PageToolbar, Panel } from '@/components/ui'
import { DataTable, type Column } from '@/components/DataTable'

interface LabelItem {
  id?: string | null
  key: string
  value: string
  isUserDefined?: boolean
  targets?: string[]
  createAt?: number | null
}

interface LabelSummary {
  nodes?: Record<string, Record<string, string>>
  summary?: Record<string, LabelItem>
}

export default function LabelsPage() {
  const [keyword, setKeyword] = useState('')
  const query = useQuery({
    queryKey: ['label-summary'],
    queryFn: () => api.get<LabelSummary>('/cloud/label-summary'),
    refetchInterval: 60_000,
  })

  const labels = useMemo(() => {
    const summary = query.data?.summary ?? {}
    return Object.values(summary).sort((a, b) => a.key.localeCompare(b.key))
  }, [query.data])

  const filtered = useMemo(() => {
    const text = keyword.trim().toLowerCase()
    if (!text) return labels
    return labels.filter(
      (item) => item.key.toLowerCase().includes(text) || String(item.value).toLowerCase().includes(text),
    )
  }, [labels, keyword])

  const columns: Array<Column<LabelItem>> = [
    {
      key: 'key',
      header: '标签键',
      width: 463.6,
      align: 'center',
      sortValue: (row) => row.key,
      cell: (row) => <span className="font-mono text-[12px] text-ink">{row.key}</span>,
    },
    {
      key: 'owner',
      header: '属性',
      width: 252.8,
      align: 'center',
      cell: (row) => (
        <Badge tone={row.isUserDefined ? 'info' : 'default'}>{row.isUserDefined ? '用户创建' : '系统创建'}</Badge>
      ),
    },
    {
      key: 'value',
      header: '标签值',
      width: 252.8,
      align: 'center',
      cell: (row) => <span className="mono text-[12px] text-ink-3">{row.value || '--'}</span>,
    },
    {
      key: 'targets',
      header: '绑定实例',
      width: 252.8,
      align: 'center',
      cell: (row) => {
        const targets = row.targets ?? []
        if (targets.length === 0) return <span className="text-[12px] text-mute">--</span>
        return (
          <div className="flex flex-wrap justify-center gap-1">
            {targets.slice(0, 4).map((target) => (
              <Badge key={target}>{target}</Badge>
            ))}
            {targets.length > 4 && <span className="mono text-[12px] text-mute">+{targets.length - 4}</span>}
          </div>
        )
      },
    },
  ]

  return (
    <div>
      <PageToolbar
        search={{
          value: keyword,
          onChange: setKeyword,
          placeholder: '搜索标签键 / 值',
        }}
      />

      <Panel bodyClassName="p-0">
        <DataTable
          columns={columns}
          rows={filtered}
          rowKey={(row) => `${row.key}=${row.value}`}
          loading={query.isLoading}
          pageSize={14}
          scrollBodyHeight="auto"
          emptyTitle="暂无数据"
          emptyDescription="暂无节点标签暴露给 API，或接口暂不可用。"
        />
      </Panel>
    </div>
  )
}
