import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { PlusSquare } from 'lucide-react'
import { useState } from 'react'
import { api, errorMessage } from '@/lib/api'
import type { WhitelistItem } from '@/types'
import { DataTable, type Column } from '@/components/DataTable'
import { Button, FormRow, Modal, Panel, useConfirm } from '@/components/ui'
import { toast } from '@/stores/toast'

export default function WhitelistPage() {
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const [path, setPath] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState(false)

  const query = useQuery({
    queryKey: ['whitelist'],
    queryFn: () => api.get<{ list: WhitelistItem[]; total: number }>('/v1/white_list/list', { page: 1, size: 200 }),
  })

  const list = query.data?.list ?? []

  const addMutation = useMutation({
    mutationFn: (value: string) => api.post('/v1/white_list', undefined, { path: value }),
    onSuccess: () => {
      toast.success('白名单已添加')
      setOpen(false)
      setPath('')
      queryClient.invalidateQueries({ queryKey: ['whitelist'] })
    },
    onError: (err) => setError(errorMessage(err)),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.del('/v1/white_list', undefined, { pathId: id }),
    onSuccess: () => {
      toast.success('白名单已删除')
      queryClient.invalidateQueries({ queryKey: ['whitelist'] })
    },
    onError: (err) => toast.error('删除失败', errorMessage(err)),
  })

  async function remove(item: WhitelistItem) {
    const ok = await confirm({
      title: '删除白名单',
      description: `确认删除路径「${item.path}」？删除后该路径将重新经过网关鉴权。`,
      danger: true,
      confirmText: '确认',
    })
    if (ok) deleteMutation.mutate(item.id)
  }

  function submit() {
    const value = path.trim()
    if (!value) {
      setError('路径不能为空')
      return
    }
    if (!value.startsWith('/')) {
      setError('以/开头，由数字、字母、中划线、下划线组成！')
      return
    }
    if (!/^\/[a-zA-Z0-9\-/*]*$/.test(value)) {
      setError('路径只能包含数字、字母、中划线、/ 和 *')
      return
    }
    setError(null)
    addMutation.mutate(value)
  }

  // 厂商白名单表格三列等宽：序号 / 路径 / 操作
  const columns: Array<Column<WhitelistItem>> = [
    {
      key: 'index',
      header: '序号',
      width: 407,
      align: 'center',
      cell: (_row, index) => <span className="text-[14px] text-ink">{index + 1}</span>,
    },
    {
      key: 'path',
      header: '路径',
      width: 407,
      align: 'center',
      cell: (row) => <span className="text-[14px] text-ink">{row.path}</span>,
    },
    {
      key: 'actions',
      header: '操作',
      width: 406,
      align: 'center',
      cell: (row) => (
        <button
          type="button"
          className="text-[14px] text-danger transition-colors hover:text-danger"
          onClick={() => remove(row)}
        >
          删除
        </button>
      ),
    },
  ]

  return (
    <div>
      <div className="mb-2.5 flex flex-wrap items-center gap-2 [&_.btn]:h-[30px]">
        <Button size="sm" variant="primary" onClick={() => setOpen(true)}>
          <PlusSquare size={11} /> 新增白名单
        </Button>
      </div>

      <Panel bodyClassName="p-0">
        <DataTable
          columns={columns}
          rows={list}
          rowKey={(row) => row.id}
          loading={query.isLoading}
          pageSize={10}
          scrollBodyHeight="auto"
          emptyTitle="暂无数据"
        />
      </Panel>

      <Modal
        open={open}
        onOpenChange={(next) => {
          setOpen(next)
          if (!next) {
            setPath('')
            setError(null)
          }
        }}
        title="新增白名单"
        titleAlign="center"
        width={400}
        headerStyle={{ background: 'var(--color-head)', borderBottomColor: 'var(--color-line)' }}
        bodyStyle={{ padding: 20 }}
        footer={
          <div className="flex w-full justify-center gap-2">
            <Button size="sm" onClick={() => setOpen(false)}>
              取消
            </Button>
            <Button size="sm" variant="primary" loading={addMutation.isPending} onClick={submit}>
              确定
            </Button>
          </div>
        }
      >
        <div className="mx-auto w-[300px] max-w-full">
          <FormRow label="路径" required labelWidth="auto">
            <input
              className="field"
              placeholder="以 / 开头，由数字、字母和中划线组成"
              value={path}
              onChange={(event) => {
                setPath(event.target.value)
                setError(null)
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') submit()
              }}
            />
            <div className="mt-1 text-[14px] leading-[22px] text-ink-3">
              <div className="text-danger">例如：</div>
              <div>/xx/**，表示网关对xx应用下,所有服务放行</div>
              <div>/xx/yy/**，表示网关对xx应用下的yy服务的所有路径放行</div>
            </div>
            {error && <div className="mt-2 text-[14px] text-danger">{error}</div>}
          </FormRow>
        </div>
      </Modal>
    </div>
  )
}
