import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { api, errorMessage } from '@/lib/api'
import { Button, FormRow, Modal } from '@/components/ui'
import { toast } from '@/stores/toast'

interface SettingItem {
  key?: string
  val?: string
}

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

/** 资源统计页「告警设置」：与厂商一致，维护 CPU/内存的空闲与高占用阈值。 */
export function ResourceAlertSettingModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [form, setForm] = useState({ memoryLower: '10', memoryUp: '80', cpuLower: '10', cpuUp: '80' })

  const settingQuery = useQuery({
    queryKey: ['resource-alert-setting'],
    queryFn: () => api.get<SettingItem[]>('/settings'),
    enabled: open,
  })

  useEffect(() => {
    if (!settingQuery.data) return
    const values = new Map(settingQuery.data.map((item) => [item.key || '', item.val || '']))
    setForm({
      memoryLower: values.get('alarm.memory.lower_limit') ?? '10',
      memoryUp: values.get('alarm.memory.up_limit') ?? '80',
      cpuLower: values.get('alarm.cpu.lower_limit') ?? '10',
      cpuUp: values.get('alarm.cpu.up_limit') ?? '80',
    })
  }, [settingQuery.data])

  const saveMutation = useMutation({
    mutationFn: () =>
      api.put('/settings/update/alarm', [
        { key: 'alarm.cpu.lower_limit', value: String(Number(form.cpuLower) || 0) },
        { key: 'alarm.cpu.up_limit', value: String(Number(form.cpuUp) || 0) },
        { key: 'alarm.memory.lower_limit', value: String(Number(form.memoryLower) || 0) },
        { key: 'alarm.memory.up_limit', value: String(Number(form.memoryUp) || 0) },
      ]),
    onSuccess: () => {
      toast.success('修改成功')
      queryClient.invalidateQueries({ queryKey: ['resource-alert-setting'] })
      onClose()
    },
    onError: (error) => toast.error('保存失败', errorMessage(error)),
  })

  return (
    <Modal
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title="告警设置"
      titleAlign="center"
      width={400}
      headerStyle={{ background: 'var(--color-head)', borderBottomColor: 'var(--color-line)' }}
      bodyStyle={{ padding: 20 }}
      footer={
        <div className="flex w-full justify-center gap-2">
          <Button size="sm" onClick={onClose}>
            取消
          </Button>
          <Button size="sm" variant="primary" loading={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
            确定
          </Button>
        </div>
      }
    >
      <div className="space-y-2.5">
        <FormRow label="内存空闲告警阈值" required labelWidth={132}>
          <PercentInput value={form.memoryLower} onChange={(value) => setForm({ ...form, memoryLower: value })} />
        </FormRow>
        <FormRow label="内存高占用告警阈值" required labelWidth={132}>
          <PercentInput value={form.memoryUp} onChange={(value) => setForm({ ...form, memoryUp: value })} />
        </FormRow>
        <FormRow label="CPU空闲告警阈值" required labelWidth={132}>
          <PercentInput value={form.cpuLower} onChange={(value) => setForm({ ...form, cpuLower: value })} />
        </FormRow>
        <FormRow label="CPU高占用告警阈值" required labelWidth={132}>
          <PercentInput value={form.cpuUp} onChange={(value) => setForm({ ...form, cpuUp: value })} />
        </FormRow>
      </div>
    </Modal>
  )
}
