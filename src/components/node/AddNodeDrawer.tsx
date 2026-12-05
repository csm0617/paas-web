import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Info } from 'lucide-react'
import { Fragment, useState } from 'react'
import { api, errorMessage } from '@/lib/api'
import { Button, FormRow, Modal, Tip } from '@/components/ui'
import { toast } from '@/stores/toast'
import { cn } from '@/lib/utils'

const ADD_STEPS = ['初始化配置', '配置docker环境', '添加节点到集群', '安装框架文件系统']

function StepBar({ step }: { step: number }) {
  const current = step < 0 ? 0 : Math.min(step, ADD_STEPS.length - 1)
  return (
    <div className="flex items-center">
      {ADD_STEPS.map((label, index) => {
        const done = step > index
        const active = index === current
        return (
          <Fragment key={label}>
            <div className="flex flex-none items-center gap-2.5">
              <span
                className={cn(
                  'flex h-7 w-7 items-center justify-center rounded-full border text-[13px] leading-none',
                  active || done
                    ? 'border-[#1a7ad1] bg-[#1670c2] text-white'
                    : 'border-[#2b4c6d] bg-transparent text-[#6f8aa5]',
                )}
              >
                {index + 1}
              </span>
              <span className={cn('text-[14px]', active ? 'text-white' : 'text-[#6f8aa5]')}>{label}</span>
            </div>
            {index < ADD_STEPS.length - 1 && (
              <div className="mx-3 min-w-4 flex-1 border-t border-dashed border-[#2b4c6d]" />
            )}
          </Fragment>
        )
      })}
    </div>
  )
}

function RadioOption({
  checked,
  onChange,
  children,
}: {
  checked: boolean
  onChange: () => void
  children: string
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-[14px] text-ink">
      <input
        type="radio"
        className="accent-[var(--color-signal)]"
        checked={checked}
        onChange={onChange}
      />
      {children}
    </label>
  )
}

export function AddNodeDrawer({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const [form, setForm] = useState({
    ip: '',
    hostname: '',
    labelNvidia: false,
    uninstall: false,
    netWorkInterface: '',
  })
  const [step, setStep] = useState(-1)

  const connectMutation = useMutation({
    mutationFn: () =>
      api.get<{
        connect?: boolean
        hostname?: string
        netWorkInfo?: Array<{ netName?: string; ipList?: string[] }>
      }>('/v1/pub/testConnect', { ip: form.ip }),
    onSuccess: (data) => {
      if (!data?.connect) {
        toast.error('连接测试失败', '目标节点不可达，请检查 IP 与 SSH 服务')
        return
      }
      const netName =
        data.netWorkInfo?.find((item) => item.ipList?.includes(form.ip))?.netName ||
        data.netWorkInfo?.[0]?.netName
      setForm((prev) => ({
        ...prev,
        hostname: prev.hostname || data.hostname || '',
        netWorkInterface: netName || prev.netWorkInterface,
      }))
      toast.success('连接成功', data.hostname ? `目标主机：${data.hostname}` : undefined)
    },
    onError: (error) => toast.error('连接测试失败', errorMessage(error)),
  })

  const addMutation = useMutation({
    mutationFn: async () => {
      const payload = { ...form }
      if (!payload.ip.trim() || !payload.hostname.trim()) throw new Error('请填写节点 IP 与节点名称')
      const exists = await api.get<boolean>('/v1/pub/existNodeName', { name: payload.hostname })
      if (exists) throw new Error(`节点名称 ${payload.hostname} 已存在`)
      setStep(0)
      if (payload.uninstall) {
        await api.post('/v1/pub/uninstallNode', undefined, { nodeName: payload.hostname, ip: payload.ip })
      }
      await api.post('/v1/pub/initHost', payload)
      setStep(1)
      await api.post('/v1/pub/setDockerConfig', payload)
      setStep(2)
      await api.post('/v1/pub/finallyAddNode', payload)
      setStep(3)
      await api.post('/v1/pub/addFdfsByNode', undefined, { ip: payload.ip })
      setStep(4)
    },
    onSuccess: () => {
      toast.success('节点已加入集群', '平台正在安装组件，完成后将在节点列表中出现')
      queryClient.invalidateQueries({ queryKey: ['nodes'] })
      queryClient.invalidateQueries({ queryKey: ['nodes-summary'] })
    },
    onError: (error) => toast.error('添加节点失败', errorMessage(error)),
  })

  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next)
        if (!next) setStep(-1)
      }}
      title="添加主机节点"
      titleAlign="center"
      width={800}
      headerStyle={{ background: 'var(--color-head)', borderBottomColor: 'var(--color-line)', paddingTop: 5, paddingBottom: 5 }}
      bodyStyle={{ padding: '20px 24px 8px' }}
      footerClassName="justify-center border-t-0 bg-transparent px-4 pb-6 pt-2"
      footer={
        <>
          <Button
            size="sm"
            className="!h-8 min-w-[72px] !border-[#1a7ad1] !bg-transparent"
            onClick={() => onOpenChange(false)}
          >
            取消
          </Button>
          <Button
            size="sm"
            variant="primary"
            className="!h-8 min-w-[72px]"
            loading={addMutation.isPending}
            onClick={() => addMutation.mutate()}
          >
            确定
          </Button>
        </>
      }
    >
      <StepBar step={step} />
      <div className="mt-7 space-y-5 sm:pl-[80px]">
        <FormRow label="节点IP" labelWidth={128}>
          <div className="flex h-8">
            <input
              className="field h-8 min-w-0 flex-1 rounded-r-none"
              value={form.ip}
              onChange={(event) => setForm({ ...form, ip: event.target.value.trim() })}
            />
            <Button
              size="sm"
              className="!h-8 !flex-none !rounded-l-none"
              loading={connectMutation.isPending}
              disabled={!form.ip}
              onClick={() => connectMutation.mutate()}
            >
              连接测试
            </Button>
          </div>
        </FormRow>
        <FormRow label="节点名称" required labelWidth={128}>
          <input
            className="field h-8"
            value={form.hostname}
            onChange={(event) => setForm({ ...form, hostname: event.target.value.trim() })}
            placeholder="例如:kylin-worker01"
          />
        </FormRow>
        <FormRow label="是否具备显卡" required labelWidth={128}>
          <div className="flex h-8 items-center gap-6">
            <RadioOption checked={!form.labelNvidia} onChange={() => setForm({ ...form, labelNvidia: false })}>
              否
            </RadioOption>
            <RadioOption checked={form.labelNvidia} onChange={() => setForm({ ...form, labelNvidia: true })}>
              是
            </RadioOption>
          </div>
        </FormRow>
        <FormRow
          label="清理系统环境"
          required
          labelWidth={128}
          tooltip={
            <Tip content="开启后会先卸载目标主机上的旧集群组件">
              <span className="ml-1 inline-flex cursor-help items-center text-mute">
                <Info size={13} />
              </span>
            </Tip>
          }
        >
          <div className="flex h-8 items-center gap-6">
            <RadioOption checked={!form.uninstall} onChange={() => setForm({ ...form, uninstall: false })}>
              否
            </RadioOption>
            <RadioOption checked={form.uninstall} onChange={() => setForm({ ...form, uninstall: true })}>
              是
            </RadioOption>
          </div>
        </FormRow>
      </div>
    </Modal>
  )
}
