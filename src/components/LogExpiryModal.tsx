import { useQuery } from '@tanstack/react-query'
import { CircleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '@/lib/api'
import { Button, Modal } from '@/components/ui'

interface LokiAssertInfo {
  lokiPodStatus?: boolean
  deleteStatus?: boolean
  logRetainDay?: number
  logRetainMaxDay?: number
  logRetainDayStatus?: string
}

/** 与厂商一致：日志存储即将到期时，每个浏览器会话提示一次。 */
export function LogExpiryModal() {
  const [day, setDay] = useState<number | null>(null)
  const query = useQuery({
    queryKey: ['system-loki-status'],
    queryFn: () => api.get<LokiAssertInfo>('/loki/logs/getLogsAssertInfo'),
    refetchInterval: 30_000,
  })

  useEffect(() => {
    const data = query.data
    if (!data || data.deleteStatus || !data.lokiPodStatus) return
    if (!data.logRetainDayStatus || data.logRetainDayStatus === 'NORMAL') return
    if (sessionStorage.getItem('showSelfInspectionModal') === 'HostMonitor') return
    setDay(Math.max((data.logRetainMaxDay ?? 0) - (data.logRetainDay ?? 0), 0))
    sessionStorage.setItem('showSelfInspectionModal', 'HostMonitor')
  }, [query.data])

  useEffect(() => {
    const clear = () => sessionStorage.removeItem('showSelfInspectionModal')
    window.addEventListener('beforeunload', clear)
    return () => window.removeEventListener('beforeunload', clear)
  }, [])

  return (
    <Modal
      open={day !== null}
      onOpenChange={(open) => !open && setDay(null)}
      title="提示"
      width={420}
      hideHeader
      bodyClassName="px-6 py-5"
      footerClassName="justify-center border-t-0 bg-transparent px-6 pb-5 pt-0"
      footer={
        <Button className="min-w-[88px] justify-center" variant="primary" onClick={() => setDay(null)}>
          确 定
        </Button>
      }
    >
      <div className="flex items-start gap-3">
        <CircleAlert size={20} className="mt-0.5 flex-none text-warn" />
        <div className="min-w-0">
          <div className="text-[15px] font-semibold leading-6 text-ink">提示</div>
          <div className="mt-2 text-[14px] leading-relaxed text-ink-2">
            日志存储{day ?? 0}天后到期，请及时处理！
          </div>
        </div>
      </div>
    </Modal>
  )
}
