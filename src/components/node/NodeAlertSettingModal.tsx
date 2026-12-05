import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { api, errorMessage } from '@/lib/api'
import { Button, FormRow, Modal } from '@/components/ui'
import { toast } from '@/stores/toast'

function PercentInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div className="flex h-8">
      <input
        className="field h-8 min-w-0 flex-1 rounded-r-none font-mono text-[12px]"
        value={value}
        onChange={(event) => onChange(event.target.value.replace(/[^\d.]/g, ''))}
      />
      <span className="flex w-9 items-center justify-center border border-l-0 border-line-strong bg-paper-3 text-[14px] text-ink-3">
        %
      </span>
    </div>
  )
}

export function NodeAlertSettingModal({
  open,
  nodeName,
  onClose,
}: {
  open: boolean
  nodeName: string
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [form, setForm] = useState({ cpu: '80', memory: '85', disk: '90' })

  const settingQuery = useQuery({
    queryKey: ['node-alert-setting', nodeName],
    queryFn: () =>
      api.get<{ cpuUsageAlert?: number; memoryUsageAlert?: number; diskUsageAlert?: number }>(
        '/v1/pub/getNodeAlertSetting',
        { name: nodeName },
      ),
    enabled: open && !!nodeName,
  })

  useEffect(() => {
    if (!settingQuery.data) return
    setForm({
      cpu: String(settingQuery.data.cpuUsageAlert ?? 80),
      memory: String(settingQuery.data.memoryUsageAlert ?? 85),
      disk: String(settingQuery.data.diskUsageAlert ?? 90),
    })
  }, [settingQuery.data])

  const saveMutation = useMutation({
    mutationFn: () =>
      api.post('/v1/pub/setNodeAlertSetting', {
        name: nodeName,
        cpuUsageAlert: Number(form.cpu) || 0,
        memoryUsageAlert: Number(form.memory) || 0,
        diskUsageAlert: Number(form.disk) || 0,
      }),
    onSuccess: () => {
      toast.success('节点告警阈值已保存')
      queryClient.invalidateQueries({ queryKey: ['node-alert-setting', nodeName] })
      onClose()
    },
    onError: (error) => toast.error('保存失败', errorMessage(error)),
  })

  return (
    <Modal
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title="节点告警设置"
      titleAlign="center"
      width={460}
      headerStyle={{ background: 'var(--color-head)', borderBottomColor: 'var(--color-line)' }}
      bodyStyle={{ padding: 20 }}
      footer={
        <div className="flex w-full justify-center gap-2">
          <Button size="sm" onClick={onClose}>
            取消
          </Button>
          <Button
            size="sm"
            variant="primary"
            disabled={!nodeName}
            loading={saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
          >
            确定
          </Button>
        </div>
      }
    >
      <div className="space-y-2.5">
        <FormRow label="CPU" required labelWidth={62}>
          <PercentInput value={form.cpu} onChange={(value) => setForm({ ...form, cpu: value })} />
        </FormRow>
        <FormRow label="内存" required labelWidth={62}>
          <PercentInput value={form.memory} onChange={(value) => setForm({ ...form, memory: value })} />
        </FormRow>
        <FormRow label="磁盘" required labelWidth={62}>
          <PercentInput value={form.disk} onChange={(value) => setForm({ ...form, disk: value })} />
        </FormRow>
      </div>
    </Modal>
  )
}
