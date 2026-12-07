import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, RefreshCw, Upload, UploadCloud } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import SockJS from 'sockjs-client'
import { api, API_BASE, errorMessage } from '@/lib/api'
import { useAuthStore } from '@/stores/auth'
import { toast } from '@/stores/toast'
import type { ImageProject } from '@/types'
import { DataTable, type Column } from '@/components/DataTable'
import { LogViewer } from '@/components/LogViewer'
import { Button, Field, FormRow, Modal, PageToolbar, Panel, Select, useConfirm } from '@/components/ui'
import { ImageDetailDrawer } from './MirrorPage'

const ANSI_RE = /\u001b(?:[@-Z\\-_]|\[[0-?]*[ -/]*[@-~])/g
type SockJsClient = InstanceType<typeof SockJS>

interface BuildTask {
  id: string
  imageStorage?: string
  imageName?: string
  imageTag?: string
  tag?: string
  jobStatus?: number | null
  createAt?: number | string
  updateAt?: number | string
  description?: string
  desc?: string
  dockerfileContent?: string
  dockerfile?: string
  pod?: { podName?: string; namespace?: string; container?: string } | null
}

const emptyForm = {
  imageStorage: '',
  imageName: '',
  desc: '',
  dockerfile: '',
  dockerfileEncoding: 'UTF-8',
}

function formatDateTime(value?: number | string | null) {
  if (value === undefined || value === null || value === '') return '--'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '--'
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

function statusOf(status?: number | null) {
  if (status === 1) return { label: '执行完成', className: 'text-[#31c48d]' }
  if (status === 0) return { label: '执行失败', className: 'text-danger' }
  if (status === 2) return { label: '运行中', className: 'text-info' }
  return { label: '', className: 'text-ink' }
}

export default function ContinuousIntegrationPage() {
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const user = useAuthStore((state) => state.user)
  const [keyword, setKeyword] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<BuildTask | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [logTarget, setLogTarget] = useState<BuildTask | null>(null)
  const [logText, setLogText] = useState('')
  const [logState, setLogState] = useState<'idle' | 'connecting' | 'open' | 'closed'>('idle')
  const [execTarget, setExecTarget] = useState<BuildTask | null>(null)
  const [execFile, setExecFile] = useState<File | null>(null)
  const [execTag, setExecTag] = useState('')
  const [execUploading, setExecUploading] = useState(false)
  const [detailName, setDetailName] = useState<string | null>(null)
  const [imageNameOpen, setImageNameOpen] = useState(false)
  const imageNameRef = useRef<HTMLDivElement | null>(null)
  const dockerfileRef = useRef<HTMLInputElement | null>(null)

  const listQuery = useQuery({
    queryKey: ['ci-builds', keyword],
    queryFn: () =>
      api.post<{ list: BuildTask[]; total: number }>('/v1/pub/cicdList', {
        size: 10,
        page: 1,
        keyword,
        userId: user?.id ?? null,
      }),
    refetchInterval: 5_000,
  })

  const projectsQuery = useQuery({
    queryKey: ['image-projects'],
    queryFn: () => api.get<{ list: ImageProject[]; total: number }>('/v1/image/projectList', { page: 1, size: 999 }),
  })

  const imageNamesQuery = useQuery({
    queryKey: ['image-names', form.imageStorage],
    queryFn: () =>
      api.get<{ list: Array<{ name: string }>; total: number }>('/v1/image/repositories', {
        storage: form.imageStorage,
        page: 1,
        size: 100,
        keyword: '',
      }),
    enabled: formOpen && !!form.imageStorage,
  })

  const tasks = listQuery.data?.list ?? []
  const projects = projectsQuery.data?.list ?? []
  const imageNames = (imageNamesQuery.data?.list ?? []).map((item) =>
    item.name.replace(`${form.imageStorage}/`, ''),
  )
  const imageNameOptions = useMemo(
    () => imageNames.filter((name) => name.toLowerCase().includes(form.imageName.trim().toLowerCase())),
    [imageNames, form.imageName],
  )

  useEffect(() => {
    if (!imageNameOpen) return
    const onDown = (event: MouseEvent) => {
      if (!imageNameRef.current?.contains(event.target as Node)) setImageNameOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [imageNameOpen])

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        imageStorage: form.imageStorage.trim(),
        imageName: form.imageName.trim(),
        desc: form.desc.trim(),
        dockerfile: form.dockerfile,
      }
      if (editing) return api.post('/v1/pub/updateTask', { ...payload, id: editing.id })
      return api.post('/v1/pub/task', { ...payload, userId: user?.id ?? null })
    },
    onSuccess: () => {
      toast.success(editing ? '任务已修改' : '任务已创建')
      setFormOpen(false)
      setEditing(null)
      setForm(emptyForm)
      queryClient.invalidateQueries({ queryKey: ['ci-builds'] })
    },
    onError: (error) => toast.error('提交失败', errorMessage(error)),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.del('/v1/pub/delete', { id }),
    onSuccess: () => {
      toast.success('任务已删除')
      queryClient.invalidateQueries({ queryKey: ['ci-builds'] })
    },
    onError: (error) => toast.error('删除失败', errorMessage(error)),
  })

  useEffect(() => {
    if (!logTarget) return
    setLogText('')
    setLogState('connecting')
    const pod = logTarget.pod?.podName
    const container = logTarget.pod?.container || logTarget.imageName
    const namespace = logTarget.pod?.namespace
    if (!pod || !container || !namespace) {
      setLogState('closed')
      setLogText('该任务尚未产生构建 Pod，暂无日志。')
      return
    }
    let socket: SockJsClient | null = null
    const timer = window.setTimeout(() => {
      socket = new SockJS(
        `${API_BASE}/logs?pod=${encodeURIComponent(pod)}&container=${encodeURIComponent(container)}&namespace=${encodeURIComponent(namespace)}`,
      )
      socket.onopen = () => setLogState('open')
      socket.onmessage = (event: MessageEvent) => {
        if (typeof event.data !== 'string') return
        const chunk = event.data.replace(ANSI_RE, '')
        setLogText((prev) => (prev + chunk).slice(-120_000))
      }
      socket.onclose = () => setLogState('closed')
      socket.onerror = () => setLogState('closed')
    }, 200)
    return () => {
      window.clearTimeout(timer)
      socket?.close()
    }
  }, [logTarget])

  function openCreate() {
    setEditing(null)
    setForm({ ...emptyForm, imageStorage: projects[0]?.name || '' })
    setFormOpen(true)
  }

  function openEdit(task: BuildTask) {
    setEditing(task)
    setForm({
      imageStorage: task.imageStorage || projects[0]?.name || '',
      imageName: task.imageName || '',
      desc: task.description || task.desc || '',
      dockerfile: task.dockerfileContent || task.dockerfile || emptyForm.dockerfile,
      dockerfileEncoding: 'UTF-8',
    })
    setFormOpen(true)
  }

  function openExec(task: BuildTask) {
    setExecTarget(task)
    setExecFile(null)
    setExecTag(task.imageTag || task.tag || '')
  }

  async function submitExec() {
    if (!execTarget || !execFile) return
    const formData = new FormData()
    formData.append('file', execFile)
    formData.append('name', execTarget.imageName || '')
    formData.append('userId', user?.id ? String(user.id) : '')
    formData.append('tag', execTag.trim())
    setExecUploading(true)
    try {
      const token = useAuthStore.getState().token
      const response = await fetch(`${API_BASE}/v1/image/upload`, {
        method: 'POST',
        credentials: 'include',
        headers: token ? { token } : undefined,
        body: formData,
      })
      const payload = await response.json().catch(() => null)
      if (
        !response.ok ||
        (payload && typeof payload === 'object' && 'code' in payload && Number(payload.code) !== 0)
      ) {
        throw new Error(
          (payload && typeof payload === 'object' && 'msg' in payload ? String(payload.msg) : '') ||
            `执行失败 (${response.status})`,
        )
      }
      toast.success('任务执行中')
      setExecTarget(null)
      setExecFile(null)
      setExecTag('')
      queryClient.invalidateQueries({ queryKey: ['ci-builds'] })
    } catch (error) {
      toast.error('执行失败', errorMessage(error))
    } finally {
      setExecUploading(false)
    }
  }

  async function remove(task: BuildTask) {
    const ok = await confirm({
      title: '删除任务',
      description: '您是否确定删除此任务？',
      danger: true,
      confirmText: '确认',
    })
    if (ok) deleteMutation.mutate(task.id)
  }

  const columns: Array<Column<BuildTask>> = [
    {
      key: 'index',
      header: '序号',
      width: 80,
      align: 'center',
      cell: (_row, index) => <span className="text-[14px] text-ink">{index + 1}</span>,
    },
    {
      key: 'storage',
      header: '仓库组',
      width: 150,
      cell: (row) => <span className="text-[14px] text-ink">{row.imageStorage || '--'}</span>,
    },
    {
      key: 'name',
      header: '镜像名称',
      width: 220,
      cell: (row) =>
        row.imageName ? (
          <button
            type="button"
            className="text-[14px] text-signal transition-colors hover:text-info"
            onClick={() => setDetailName(`${row.imageStorage || ''}/${row.imageName}`)}
          >
            {row.imageName}
          </button>
        ) : (
          <span className="text-[14px] text-ink">--</span>
        ),
    },
    {
      key: 'tag',
      header: '镜像标签',
      width: 220,
      cell: (row) => <span className="text-[14px] text-ink">{row.imageTag || row.tag || '--'}</span>,
    },
    {
      key: 'status',
      header: '状态',
      width: 120,
      align: 'center',
      cell: (row) => {
        const status = statusOf(row.jobStatus)
        return <span className={`text-[14px] ${status.className}`}>{status.label}</span>
      },
    },
    {
      key: 'created',
      header: '创建时间',
      width: 120,
      cell: (row) => <span className="whitespace-nowrap text-[14px] text-ink">{formatDateTime(row.createAt)}</span>,
    },
    {
      key: 'updated',
      header: '最后执行时间',
      width: 120,
      cell: (row) => (
        <span className="whitespace-nowrap text-[14px] text-ink">{formatDateTime(row.updateAt || row.createAt)}</span>
      ),
    },
    {
      key: 'desc',
      header: '描述',
      width: 180,
      cell: (row) => <span className="block max-w-[260px] truncate text-[14px] text-ink">{row.description || row.desc || '--'}</span>,
    },
    {
      key: 'actions',
      header: '操作',
      width: 300,
      align: 'center',
      fixed: 'right',
      cell: (row) => (
        <div className="flex items-center justify-center gap-3 text-[14px]">
          <button
            type="button"
            className="text-signal transition-colors hover:text-info"
            onClick={() => openEdit(row)}
          >
            修改
          </button>
          <button
            type="button"
            className="text-signal transition-colors hover:text-info"
            onClick={() => openExec(row)}
          >
            执行
          </button>
          <button
            type="button"
            className="text-signal transition-colors hover:text-info"
            onClick={() => setLogTarget(row)}
          >
            查看日志
          </button>
          <button
            type="button"
            className="text-danger transition-colors hover:text-danger"
            onClick={() => remove(row)}
          >
            删除
          </button>
        </div>
      ),
    },
  ]

  return (
    <div>
      <PageToolbar
        search={{ value: keyword, onChange: setKeyword, placeholder: '请输入镜像名搜索', width: 349 }}
      >
        <Button size="sm" variant="signal" onClick={openCreate}>
          <Plus size={11} /> 创建任务
        </Button>
        <button
          type="button"
          aria-label="刷新"
          onClick={() => listQuery.refetch()}
          className="inline-flex h-8 w-8 items-center justify-center rounded-[3px] border border-[#1e3d5a] bg-paper-2 text-ink-3 transition-colors hover:text-ink"
        >
          <RefreshCw size={12} className={listQuery.isFetching ? 'animate-spin' : undefined} />
        </button>
      </PageToolbar>

      <Panel bodyClassName="p-0">
        <DataTable
          columns={columns}
          rows={tasks}
          rowKey={(row) => row.id}
          loading={listQuery.isLoading}
          pageSize={10}
          scrollBodyHeight="auto"
          emptyTitle="暂无数据"
        />
      </Panel>

      <Modal
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open)
          if (!open) {
            setEditing(null)
            setImageNameOpen(false)
          }
        }}
        title={editing ? '修改任务' : '创建任务'}
        titleAlign="center"
        width={920}
        headerStyle={{ background: 'var(--color-head)', borderBottomColor: 'var(--color-line)' }}
        bodyStyle={{ padding: 20 }}
        footer={
          <div className="flex w-full justify-center gap-2">
            <Button size="sm" onClick={() => setFormOpen(false)}>
              取消
            </Button>
            <Button
              size="sm"
              variant="signal"
              loading={saveMutation.isPending}
              disabled={!form.imageStorage || !form.imageName.trim() || !form.dockerfile.trim()}
              onClick={() => saveMutation.mutate()}
            >
              确定
            </Button>
          </div>
        }
      >
        <div className="space-y-2.5">
          <FormRow label="仓库组" required labelWidth={140}>
            <Select
              value={form.imageStorage}
              placeholder="请选择仓库组"
              options={projects.map((project) => ({ value: project.name, label: project.name }))}
              onChange={(value) => setForm({ ...form, imageStorage: value, imageName: '' })}
            />
          </FormRow>
          <FormRow label="镜像名称" required labelWidth={140}>
            <div ref={imageNameRef} className="relative">
              <input
                className="field font-mono text-[12px]"
                value={form.imageName}
                onChange={(event) => {
                  setForm({ ...form, imageName: event.target.value })
                  setImageNameOpen(true)
                }}
                onFocus={() => setImageNameOpen(true)}
                placeholder="请输入镜像名称"
              />
              {imageNameOpen && (
                <div className="absolute left-0 right-0 top-full z-30 mt-0.5 max-h-[200px] overflow-auto rounded border border-line-strong bg-paper-2 py-1 shadow-[0_10px_30px_rgba(0,0,0,0.5)]">
                  {imageNameOptions.length > 0 ? (
                    imageNameOptions.map((name) => (
                      <button
                        key={name}
                        type="button"
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => {
                          setForm({ ...form, imageName: name })
                          setImageNameOpen(false)
                        }}
                        className="block w-full px-2 py-1.5 text-left font-mono text-[12px] text-ink-3 transition-colors hover:bg-line/40 hover:text-ink"
                      >
                        {name}
                      </button>
                    ))
                  ) : (
                    <div className="px-2 py-1.5 text-[12px] text-mute">无匹配项</div>
                  )}
                </div>
              )}
            </div>
          </FormRow>
          <FormRow label="镜像描述" labelWidth={140}>
            <textarea
              className="field resize-y"
              rows={2}
              value={form.desc}
              onChange={(event) => setForm({ ...form, desc: event.target.value })}
            />
          </FormRow>
          <FormRow label="Dockerfile" required labelWidth={140}>
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-[14px] text-ink-3">编码：</span>
                <Select
                  className="w-[120px]"
                  value={form.dockerfileEncoding}
                  options={[
                    { value: 'UTF-8', label: 'UTF-8' },
                    { value: 'GBK', label: 'GBK' },
                    { value: 'Big5', label: 'Big5' },
                    { value: 'EUC-JP', label: 'EUC-JP' },
                    { value: 'KOI8-R', label: 'KOI8-R' },
                  ]}
                  onChange={(value) => setForm({ ...form, dockerfileEncoding: value })}
                />
                <input
                  ref={dockerfileRef}
                  type="file"
                  accept="Dockerfile,.dockerfile,.txt,text/plain"
                  className="hidden"
                  onChange={async (event) => {
                    const file = event.target.files?.[0]
                    if (file) {
                      const text = new TextDecoder(form.dockerfileEncoding).decode(await file.arrayBuffer())
                      setForm((prev) => ({ ...prev, dockerfile: text }))
                    }
                    event.target.value = ''
                  }}
                />
                <button
                  type="button"
                  className="ml-auto inline-flex h-8 items-center gap-1.5 border border-signal px-3 text-[14px] text-signal transition-colors hover:border-signal hover:text-info"
                  onClick={() => dockerfileRef.current?.click()}
                >
                  <Upload size={12} /> 读取文件内容
                </button>
              </div>
              <div className="text-[12px] text-mute">请上传 Dockerfile 文件或直接粘贴内容</div>
              <textarea
                className="field min-h-[320px] resize-y font-mono text-[12px] leading-relaxed"
                value={form.dockerfile}
                onChange={(event) => setForm({ ...form, dockerfile: event.target.value })}
                placeholder="请输入Dockerfile文件内容"
                spellCheck={false}
              />
            </div>
          </FormRow>
        </div>
      </Modal>

      <Modal
        open={!!execTarget}
        onOpenChange={(open) => {
          if (!open) {
            setExecTarget(null)
            setExecFile(null)
          }
        }}
        title="执行工作"
        width={560}
        footer={
          <>
            <Button size="sm" onClick={() => setExecTarget(null)}>
              取消
            </Button>
            <Button
              size="sm"
              variant="signal"
              disabled={!execFile}
              loading={execUploading}
              onClick={submitExec}
            >
              确定
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="text-[12px] text-ink-3">镜像包</div>
          <label
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault()
              setExecFile(event.dataTransfer.files[0] ?? null)
            }}
            className="flex min-h-[180px] cursor-pointer flex-col items-center justify-center gap-3 border border-dashed border-line-strong px-4 py-8 text-mute transition-colors hover:border-signal hover:text-signal"
          >
            <UploadCloud size={28} strokeWidth={1.3} />
            <span className="text-[14px]">{execFile ? execFile.name : '单击或拖动文件到该区域以上传'}</span>
            <input
              type="file"
              accept=".tar,.tar.gz,.gz"
              className="hidden"
              onChange={(event) => {
                setExecFile(event.target.files?.[0] ?? null)
                event.target.value = ''
              }}
            />
          </label>
          <Field label="镜像标签">
            <input
              className="field font-mono text-[12px]"
              value={execTag}
              onChange={(event) => setExecTag(event.target.value)}
              placeholder="请输入镜像标签"
            />
          </Field>
        </div>
      </Modal>

      <Modal
        open={!!logTarget}
        onOpenChange={(open) => {
          if (!open) setLogTarget(null)
        }}
        title={logTarget ? `构建日志 · ${logTarget.imageName || '--'}` : '构建日志'}
        titleAlign="center"
        width={1200}
      >
        <div className="mb-2 flex items-center gap-2">
          <span className="text-[14px] text-ink-3">
            {logState === 'open' ? '日志接收中' : logState === 'connecting' ? '连接中…' : '已断开'}
          </span>
          <span className="ml-auto text-[14px] text-mute">
            {logTarget?.pod?.podName || 'NO POD'} / {logTarget?.pod?.namespace || '--'}
          </span>
        </div>
        <LogViewer value={logText || '等待日志输出…'} />
      </Modal>

      <ImageDetailDrawer
        open={!!detailName}
        imageName={detailName || ''}
        onOpenChange={(open) => !open && setDetailName(null)}
      />
    </div>
  )
}
