import { useQuery } from '@tanstack/react-query'
import { RefreshCw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { api } from '@/lib/api'
import type { VolumeItem } from '@/types'
import { DataTable, type Column } from '@/components/DataTable'
import { Button, PageToolbar, Panel } from '@/components/ui'

interface PvItem {
  metadata?: { name?: string; creationTimestamp?: string; labels?: Record<string, string> }
  spec?: {
    capacity?: { storage?: string }
    accessModes?: string[]
    persistentVolumeReclaimPolicy?: string
    storageClassName?: string
    volumeMode?: string
    hostPath?: { path?: string }
    local?: { path?: string }
    nfs?: { server?: string; path?: string }
    csi?: { driver?: string; volumeHandle?: string }
    claimRef?: { name?: string; namespace?: string }
  }
  status?: { phase?: string; claimRef?: { name?: string; namespace?: string } }
}

interface PvcItem {
  metadata?: { name?: string; namespace?: string; creationTimestamp?: string }
  spec?: {
    accessModes?: string[]
    storageClassName?: string
    volumeName?: string
    resources?: { requests?: { storage?: string } }
    volumeMode?: string
  }
  status?: { phase?: string; capacity?: { storage?: string } }
}

type Tab = 'volumes' | 'persistent' | 'claims'

const DEFAULT_NAMESPACE = 'gaop-namespace'

function tabOf(pathname: string): Tab {
  if (pathname.includes('persistent-volume-claim')) return 'claims'
  if (pathname.includes('persistent-volume')) return 'persistent'
  return 'volumes'
}

function formatDateTime(value?: string | number | null) {
  if (value === undefined || value === null || value === '') return '--'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '--'
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

function pvClaim(item: PvItem) {
  return item.spec?.claimRef ?? item.status?.claimRef
}

function pvPath(item: PvItem) {
  if (item.spec?.local?.path) return item.spec.local.path
  if (item.spec?.hostPath?.path) return item.spec.hostPath.path
  if (item.spec?.nfs) return `${item.spec.nfs.server || '--'}:${item.spec.nfs.path || ''}`
  if (item.spec?.csi?.driver) return item.spec.csi.driver
  return '--'
}

export default function StoragePage() {
  const location = useLocation()
  const tab = tabOf(location.pathname)
  const [keyword, setKeyword] = useState('')

  const volumesQuery = useQuery({
    queryKey: ['volumes'],
    queryFn: () => api.get<VolumeItem[]>('/cloud/volumes'),
    enabled: tab === 'volumes',
    refetchInterval: 60_000,
  })
  const pvQuery = useQuery({
    queryKey: ['persistent-volumes'],
    queryFn: () => api.get<{ items: PvItem[] }>('/k8s/api/v1/persistentvolumes', { pretty: 'true' }),
    enabled: tab === 'persistent',
    refetchInterval: 60_000,
  })
  const pvcQuery = useQuery({
    queryKey: ['persistent-volume-claims'],
    queryFn: () =>
      api.get<{ items: PvcItem[] }>(`/k8s/api/v1/namespaces/${DEFAULT_NAMESPACE}/persistentvolumeclaims`, {
        pretty: 'true',
      }),
    enabled: tab === 'claims',
    refetchInterval: 60_000,
  })

  const volumes = useMemo(() => {
    const list = volumesQuery.data ?? []
    const q = keyword.trim().toLowerCase()
    if (!q) return list
    return list.filter((row) => (row.serviceName || '').toLowerCase().includes(q))
  }, [volumesQuery.data, keyword])

  // 厂商持久卷列表只展示归属 gaop-namespace 或未绑定的卷
  const pvs = useMemo(
    () =>
      (pvQuery.data?.items ?? []).filter((item) => {
        const namespace = pvClaim(item)?.namespace
        return !namespace || namespace === DEFAULT_NAMESPACE
      }),
    [pvQuery.data],
  )
  const pvcs = pvcQuery.data?.items ?? []

  const volumeColumns: Array<Column<VolumeItem>> = [
    {
      key: 'service',
      header: '服务',
      width: 176.3,
      align: 'center',
      cell: (row) => <span className="text-[14px] text-ink">{row.serviceName || '--'}</span>,
    },
    {
      key: 'type',
      header: '类型',
      width: 176.3,
      align: 'center',
      cell: (row) => <span className="text-[14px] text-ink">{row.storageType || '--'}</span>,
    },
    {
      key: 'node',
      header: '存储节点',
      width: 176.5,
      align: 'center',
      cell: (row) => <span className="text-[14px] text-ink">{row.storageIP?.join(', ') || '--'}</span>,
    },
    {
      key: 'host',
      header: '宿主机目录',
      width: 176.8,
      align: 'center',
      cell: (row) => <span className="text-[14px] text-ink">{row.hostPath || '--'}</span>,
    },
    {
      key: 'mount',
      header: '容器挂载目录',
      width: 176.8,
      align: 'center',
      cell: (row) => <span className="text-[14px] text-ink">{row.mountPath || '--'}</span>,
    },
    {
      key: 'created',
      header: '创建时间',
      width: 176.3,
      align: 'center',
      cell: (row) => <span className="whitespace-nowrap text-[14px] text-ink">{formatDateTime(row.createTime)}</span>,
    },
  ]

  const pvColumns: Array<Column<PvItem>> = [
    {
      key: 'index',
      header: '序号',
      width: 143.8,
      align: 'center',
      cell: (_row, index) => <span className="text-[14px] text-ink">{index + 1}</span>,
    },
    {
      key: 'name',
      header: '卷名称',
      width: 215.6,
      align: 'center',
      cell: (row) => <span className="text-[14px] text-ink">{row.metadata?.name || '--'}</span>,
    },
    {
      key: 'claim',
      header: '申领卷',
      width: 215.6,
      align: 'center',
      cell: (row) => {
        const claim = pvClaim(row)
        return (
          <span className="text-[14px] text-ink">
            {claim?.name ? `${claim.namespace ? `${claim.namespace}/` : ''}${claim.name}` : '--'}
          </span>
        )
      },
    },
    {
      key: 'path',
      header: '存储路径',
      width: 215.6,
      align: 'center',
      cell: (row) => <span className="text-[14px] text-ink">{pvPath(row)}</span>,
    },
    {
      key: 'status',
      header: '状态',
      width: 215.6,
      align: 'center',
      cell: (row) => <span className="text-[14px] text-ink">{row.status?.phase || '--'}</span>,
    },
    {
      key: 'created',
      header: '创建时间',
      width: 176.6,
      align: 'center',
      cell: (row) => (
        <span className="whitespace-nowrap text-[14px] text-ink">{formatDateTime(row.metadata?.creationTimestamp)}</span>
      ),
    },
  ]

  const pvcColumns: Array<Column<PvcItem>> = [
    {
      key: 'index',
      header: '序号',
      width: 174.6,
      align: 'center',
      cell: (_row, index) => <span className="text-[14px] text-ink">{index + 1}</span>,
    },
    {
      key: 'name',
      header: '名称',
      width: 261.8,
      align: 'center',
      cell: (row) => <span className="text-[14px] text-ink">{row.metadata?.name || '--'}</span>,
    },
    {
      key: 'volume',
      header: '申领卷',
      width: 261.8,
      align: 'center',
      cell: (row) => <span className="text-[14px] text-ink">{row.spec?.volumeName || '--'}</span>,
    },
    {
      key: 'status',
      header: '状态',
      width: 261.8,
      align: 'center',
      cell: (row) => <span className="text-[14px] text-ink">{row.status?.phase || '--'}</span>,
    },
    {
      key: 'created',
      header: '创建时间',
      width: 176.8,
      align: 'center',
      cell: (row) => (
        <span className="whitespace-nowrap text-[14px] text-ink">{formatDateTime(row.metadata?.creationTimestamp)}</span>
      ),
    },
  ]

  if (tab === 'persistent') {
    return (
      <Panel bodyClassName="p-0">
        <DataTable
          columns={pvColumns}
          rows={pvs}
          rowKey={(row) => row.metadata?.name || ''}
          loading={pvQuery.isLoading}
          pageSize={10}
          scrollBodyHeight="auto"
          emptyTitle="暂无数据"
        />
      </Panel>
    )
  }

  if (tab === 'claims') {
    return (
      <Panel bodyClassName="p-0">
        <DataTable
          columns={pvcColumns}
          rows={pvcs}
          rowKey={(row) => row.metadata?.name || ''}
          loading={pvcQuery.isLoading}
          pageSize={10}
          scrollBodyHeight="auto"
          emptyTitle="暂无数据"
        />
      </Panel>
    )
  }

  return (
    <div>
      <PageToolbar
        search={{ value: keyword, onChange: setKeyword, placeholder: '请输入服务名称搜索', width: 349 }}
      >
        <Button size="sm" loading={volumesQuery.isFetching} onClick={() => volumesQuery.refetch()}>
          <RefreshCw size={11} /> 刷新
        </Button>
      </PageToolbar>

      <Panel bodyClassName="p-0">
        <DataTable
          columns={volumeColumns}
          rows={volumes}
          rowKey={(row) => `${row.name}-${row.mountPath}`}
          loading={volumesQuery.isLoading}
          pageSize={10}
          scrollBodyHeight="auto"
          emptyTitle="暂无数据"
        />
      </Panel>
    </div>
  )
}
