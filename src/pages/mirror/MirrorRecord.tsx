import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, RefreshCw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '@/lib/api'
import type { ImageLogItem } from '@/types'
import { DataTable, type Column } from '@/components/DataTable'
import { LogViewer } from '@/components/LogViewer'
import { Button, Modal, PageToolbar, Panel } from '@/components/ui'

export default function MirrorRecordPage() {
  const navigate = useNavigate()
  const [keyword, setKeyword] = useState('')
  const [logTarget, setLogTarget] = useState<ImageLogItem | null>(null)

  const query = useQuery({
    queryKey: ['image-logs'],
    queryFn: () => api.get<{ list: ImageLogItem[]; total: number }>('/v1/image/imageLog', { page: 1, size: 200 }),
    refetchInterval: 60_000,
  })

  const logs = query.data?.list ?? []
  const current = logTarget ? logs.find((item) => item.id === logTarget.id) ?? logTarget : null

  const filtered = useMemo(() => {
    const text = keyword.trim().toLowerCase()
    if (!text) return logs
    return logs.filter((item) => (item.fileName || '').toLowerCase().includes(text))
  }, [logs, keyword])

  const columns: Array<Column<ImageLogItem>> = [
    {
      key: 'index',
      header: '序号',
      width: 150,
      align: 'center',
      fixed: 'left',
      cell: (_row, index) => <span className="text-[14px] text-ink">{index + 1}</span>,
    },
    {
      key: 'file',
      header: '文件名',
      width: 225,
      fixed: 'left',
      cell: (row) => <span className="block max-w-[360px] break-all text-[14px] text-ink">{row.fileName || '--'}</span>,
    },
    {
      key: 'name',
      header: '镜像名称',
      width: 225,
      cell: (row) => <span className="text-[14px] text-ink">{row.name || '--'}</span>,
    },
    {
      key: 'version',
      header: '版本',
      width: 225,
      cell: (row) => <span className="text-[14px] text-ink">{row.version || '--'}</span>,
    },
    {
      key: 'user',
      header: '上传用户',
      width: 225,
      align: 'center',
      cell: (row) => <span className="text-[14px] text-ink">{row.username || '--'}</span>,
    },
    {
      key: 'status',
      header: '状态',
      width: 225,
      align: 'center',
      cell: (row) => (
        <span
          className={`text-[14px] ${
            row.status === 1 ? 'text-[#31c48d]' : row.status === 0 ? 'text-[#ff7b7b]' : 'text-[#52a8ff]'
          }`}
        >
          {row.status === 1 ? '成功' : row.status === 0 ? '失败' : '处理中'}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '操作',
      width: 225,
      align: 'center',
      fixed: 'right',
      cell: (row) => (
        <button
          type="button"
          className="text-[14px] text-[#4aa3f0] transition-colors hover:text-[#7cc4ff]"
          onClick={() => setLogTarget(row)}
        >
          查看日志
        </button>
      ),
    },
  ]

  return (
    <div>
      <PageToolbar search={{ value: keyword, onChange: setKeyword, placeholder: '请输入文件名搜索', width: 349 }}>
        <Button size="sm" variant="signal" onClick={() => navigate('/mirror/group')}>
          <ChevronLeft size={11} /> 返回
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
          emptyTitle="暂无数据"
        />
      </Panel>

      <Modal
        open={!!logTarget}
        onOpenChange={(open) => !open && setLogTarget(null)}
        title="查看日志"
        titleAlign="center"
        width={1200}
      >
        <div className="mb-2">
          <Button size="sm" variant="signal" onClick={() => query.refetch()} loading={query.isFetching}>
            <RefreshCw size={11} /> 刷新
          </Button>
        </div>
        <LogViewer value={current?.log || '暂无日志输出'} />
      </Modal>
    </div>
  )
}
