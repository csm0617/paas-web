import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { FileCog, Plus, RefreshCw, Trash2, X } from 'lucide-react'
import { Button, Drawer, EmptyState, Field, Input, Modal, PageHeader, Panel } from '@/components/ui'
import { formatDate } from '@/lib/format'
import { errorMessage } from '@/shared/api/http'
import { workloadApi, type ConfigMapView } from './api'

/**
 * 配置组页。
 *
 * <p><b>配置组是什么</b>：Kubernetes ConfigMap，键值结构。一个键就是一个「文件」，
 * 业务上常用来放 nginx.conf、application.yml 这类整段文本，所以内容用多行输入框。</p>
 *
 * <p><b>为什么编辑走「整表替换」</b>：逐键增删会让「删掉一行」变成一次隐式删除操作，
 * 用户看不到全部改动。整表保存时前端能明确展示「这次少了哪个键」，
 * 后端 replaceData 也是覆盖语义，两边一致。</p>
 *
 * @author lyra-cloud
 */
export default function ConfigMapsPage() {
  const queryClient = useQueryClient()
  const [keyword, setKeyword] = useState('')
  const [editing, setEditing] = useState<ConfigMapView | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [entries, setEntries] = useState<Array<{ key: string; content: string }>>([])
  const [newName, setNewName] = useState('')
  const [message, setMessage] = useState('')

  const configMaps = useQuery({
    queryKey: ['workload', 'config-maps'],
    queryFn: () => workloadApi.configMaps(),
  })

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['workload', 'config-maps'] })
  }

  // 打开抽屉时把 detail 的 data 摊成可编辑行；Map 顺序即键名顺序
  useEffect(() => {
    if (!editing) {
      setEntries([])
      return
    }
    setEntries(Object.entries(editing.data).map(([key, content]) => ({ key, content })))
  }, [editing])

  const save = useMutation({
    mutationFn: () => workloadApi.replaceConfigMap(editing!.name, toMap(entries)),
    onSuccess: () => {
      setEditing(null)
      setMessage('')
      refresh()
    },
    onError: (error) => setMessage(errorMessage(error)),
  })

  const create = useMutation({
    mutationFn: () => workloadApi.createConfigMap({ name: newName.trim(), data: toMap(entries) }),
    onSuccess: () => {
      setCreateOpen(false)
      setNewName('')
      setEntries([])
      setMessage('')
      refresh()
    },
    onError: (error) => setMessage(errorMessage(error)),
  })

  const remove = useMutation({
    mutationFn: (name: string) => workloadApi.deleteConfigMap(name),
    onSuccess: refresh,
    onError: (error) => setMessage(errorMessage(error)),
  })

  const filtered = (configMaps.data ?? []).filter((item) =>
    keyword ? item.name.toLowerCase().includes(keyword.trim().toLowerCase()) : true,
  )

  return (
    <div className="p-5">
      <PageHeader
        title="配置组"
        description="业务配置以键值形式挂载到容器，一个键通常对应一个配置文件"
        actions={
          <div className="flex items-center gap-2">
            <Input
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="搜索配置组"
              className="h-[30px] w-[180px]"
            />
            <Button size="sm" onClick={() => configMaps.refetch()} loading={configMaps.isFetching}>
              <RefreshCw size={13} /> 刷新
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                setEntries([{ key: '', content: '' }])
                setNewName('')
                setCreateOpen(true)
              }}
            >
              <Plus size={13} /> 新建配置组
            </Button>
          </div>
        }
      />

      {message && (
        <div className="mt-3 border border-[#7a3b3b] bg-[#2a1414] px-3 py-2 text-[12px] text-[#e08b8b]">
          {message}
        </div>
      )}

      <Panel className="mt-4" bodyClassName="p-0">
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-line text-left text-[11px] uppercase tracking-wider text-mute">
              <th className="px-4 py-2.5 font-medium">名称</th>
              <th className="px-4 py-2.5 text-right font-medium">配置项</th>
              <th className="px-4 py-2.5 font-medium">更新时间</th>
              <th className="px-4 py-2.5 text-right font-medium">操作</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((item) => (
              <tr key={item.name} className="border-b border-line/60 last:border-0 hover:bg-paper-2">
                <td className="mono px-4 py-2.5 text-ink">{item.name}</td>
                <td className="num px-4 py-2.5 text-right">{Object.keys(item.data).length}</td>
                <td className="mono px-4 py-2.5 text-[12px] text-mute">{formatDate(item.updatedAt)}</td>
                <td className="px-4 py-2.5 text-right">
                  <div className="inline-flex items-center gap-1">
                    <Button size="sm" variant="ghost" onClick={() => setEditing(item)}>
                      <FileCog size={13} /> 编辑
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        if (window.confirm(`删除配置组 ${item.name}？已挂载它的服务会失效。`)) {
                          remove.mutate(item.name)
                        }
                      }}
                    >
                      <Trash2 size={13} />
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && !configMaps.isLoading && (
          <EmptyState
            icon={<FileCog size={20} strokeWidth={1.2} />}
            title="暂无配置组"
            description="新建后可在服务里挂载为配置文件或环境变量"
          />
        )}
      </Panel>

      <Drawer
        open={!!editing}
        onOpenChange={(open) => !open && setEditing(null)}
        title={editing?.name || ''}
        kicker="配置组 · 整表保存"
        description={editing ? `共 ${entries.length} 个配置项，删除某行后保存即移除该键` : undefined}
        width={820}
        footer={
          <div className="flex w-full items-center justify-between">
            <span className="text-[11px] text-mute">保存会覆盖整个配置组</span>
            <div className="flex gap-2">
              <Button size="sm" onClick={() => setEditing(null)}>
                取消
              </Button>
              <Button
                size="sm"
                variant="primary"
                loading={save.isPending}
                disabled={hasProblem(entries)}
                onClick={() => {
                  setMessage('')
                  save.mutate()
                }}
              >
                保存
              </Button>
            </div>
          </div>
        }
      >
        <EntryEditor entries={entries} onChange={setEntries} />
      </Drawer>

      <Modal
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="新建配置组"
        width={760}
        footer={
          <div className="flex justify-end gap-2">
            <Button size="sm" onClick={() => setCreateOpen(false)}>
              取消
            </Button>
            <Button
              size="sm"
              variant="primary"
              loading={create.isPending}
              disabled={!newName || hasProblem(entries)}
              onClick={() => {
                setMessage('')
                create.mutate()
              }}
            >
              创建
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <Field label="名称">
            <Input
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              placeholder="biz-config"
            />
          </Field>
          <EntryEditor entries={entries} onChange={setEntries} />
        </div>
      </Modal>
    </div>
  )
}

/** 键值行编辑器：内容用多行，键名重复直接拦住。 */
function EntryEditor({
  entries,
  onChange,
}: {
  entries: Array<{ key: string; content: string }>
  onChange: (next: Array<{ key: string; content: string }>) => void
}) {
  return (
    <div className="space-y-2">
      {entries.map((entry, index) => (
        <div key={index} className="border border-line bg-paper-3 p-2">
          <div className="mb-1.5 flex items-center gap-2">
            <Input
              value={entry.key}
              placeholder="键名，例如 nginx.conf"
              className="h-[28px] flex-1"
              onChange={(event) => {
                const next = [...entries]
                next[index] = { ...entry, key: event.target.value }
                onChange(next)
              }}
            />
            <Button
              size="sm"
              variant="ghost"
              title="删除该配置项"
              onClick={() => onChange(entries.filter((_, i) => i !== index))}
            >
              <X size={13} />
            </Button>
          </div>
          <textarea
            value={entry.content}
            rows={4}
            placeholder="配置内容"
            className="mono w-full resize-y border border-line-strong bg-paper px-2 py-1.5 text-[12px] leading-relaxed text-ink outline-none placeholder:text-mute focus:border-signal"
            onChange={(event) => {
              const next = [...entries]
              next[index] = { ...entry, content: event.target.value }
              onChange(next)
            }}
          />
        </div>
      ))}
      <Button size="sm" variant="ghost" onClick={() => onChange([...entries, { key: '', content: '' }])}>
        <Plus size={12} /> 添加配置项
      </Button>
    </div>
  )
}

/** 空键、重复键都不让提交——后端会因为 Map 覆盖而静默丢数据。 */
function hasProblem(entries: Array<{ key: string; content: string }>) {
  const keys = entries.map((entry) => entry.key.trim())
  if (keys.some((key) => !key)) return true
  return new Set(keys).size !== keys.length
}

function toMap(entries: Array<{ key: string; content: string }>) {
  const map: Record<string, string> = {}
  entries.forEach((entry) => {
    const key = entry.key.trim()
    if (key) map[key] = entry.content
  })
  return map
}
