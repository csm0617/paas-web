import { useQuery } from '@tanstack/react-query'
import { Download, Maximize2, Minimize2, Search, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { api } from '@/lib/api'
import { formatDate } from '@/lib/format'
import { Button, Select } from '@/components/ui'
import { useTheme } from '@/stores/theme'
import { DateTimeRangePicker } from '@/components/DateTimeRangePicker'
import type { PodInfoItem, ServiceLogData } from '@/types'
import { cn } from '@/lib/utils'

function toInput(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(
    date.getMinutes(),
  )}:${pad(date.getSeconds())}`
}

function defaultRange() {
  const end = new Date()
  const start = new Date(end.getTime() - 3600_000)
  return { start: toInput(start), end: toInput(end) }
}

const LOG_LEVEL_RE = /\b(TRACE|DEBUG|INFO|WARN|WARNING|ERROR|FATAL)\b/

/** 弱化 [loki:…] 采集时间与日志级别，降低长日志行的视觉噪音 */
function renderLogLine(line: string) {
  const match = line.match(/^(\[loki:[^\]]+\])\s*(.*)$/)
  const prefix = match?.[1] ?? ''
  const body = match?.[2] ?? line
  return (
    <>
      {prefix && <span className="mr-2 text-[#5f6c7b]">{prefix}</span>}
      {body.split(LOG_LEVEL_RE).map((part, index) => {
        const tone =
          part === 'INFO'
            ? 'text-[#6cb6ff]'
            : part === 'WARN' || part === 'WARNING'
              ? 'text-[#e2b55d]'
              : part === 'ERROR' || part === 'FATAL'
                ? 'text-[#f48771]'
                : part === 'DEBUG' || part === 'TRACE'
                  ? 'text-[#7a8593]'
                  : ''
        return (
          <span key={index} className={tone}>
            {part}
          </span>
        )
      })}
    </>
  )
}

/** 与厂商一致的「日志查询」弹窗（历史日志） */
export function HistoryLogModal({
  open,
  serviceName,
  podOverride,
  containerOverride,
  onClose,
}: {
  open: boolean
  serviceName: string
  podOverride?: string
  containerOverride?: string
  onClose: () => void
}) {
  const { mode } = useTheme()
  const [fullscreen, setFullscreen] = useState(false)
  const [keyword, setKeyword] = useState('')
  const initial = defaultRange()
  const [startDraft, setStartDraft] = useState(initial.start)
  const [endDraft, setEndDraft] = useState(initial.end)
  const [applied, setApplied] = useState({ keyword: '', start: initial.start, end: initial.end })
  const [activeService, setActiveService] = useState(serviceName)
  const [pod, setPod] = useState(podOverride || '')
  const [container, setContainer] = useState(containerOverride || '')
  /* 与厂商一致：日志行前缀取「查询发起时间」 */
  const queriedAtRef = useRef(Date.now())

  useEffect(() => {
    if (!open) return
    const range = defaultRange()
    setKeyword('')
    setStartDraft(range.start)
    setEndDraft(range.end)
    setApplied({ keyword: '', start: range.start, end: range.end })
    setActiveService(serviceName)
    setPod(podOverride || '')
    setContainer(containerOverride || '')
  }, [open, serviceName, podOverride, containerOverride])

  /* 厂商弹窗首行为「服务」下拉，可切换同平台其它服务 */
  const servicesQuery = useQuery({
    queryKey: ['history-log-services'],
    queryFn: () => api.get<{ services?: Array<{ deployment?: { metadata?: { name?: string } } }> }>('/v1/service'),
    enabled: open && !podOverride,
    staleTime: 60_000,
  })
  const serviceOptions = useMemo(() => {
    const names = new Set<string>()
    ;(servicesQuery.data?.services ?? []).forEach((item) => {
      const name = item.deployment?.metadata?.name
      if (name) names.add(name)
    })
    if (serviceName) names.add(serviceName)
    return [...names].map((name) => ({ value: name, label: name }))
  }, [servicesQuery.data, serviceName])

  const podsQuery = useQuery({
    queryKey: ['history-log-pods', activeService],
    queryFn: () => api.get<PodInfoItem[]>('/v1/pub/podInfo', { nameList: activeService }),
    enabled: open && !!activeService && !podOverride,
    staleTime: 30_000,
  })

  const logsQuery = useQuery({
    queryKey: ['history-log', activeService, applied.keyword, applied.start, applied.end],
    queryFn: () => {
      queriedAtRef.current = Date.now()
      return api.post<ServiceLogData>('/v1/service/logs', {
        serviceName: activeService,
        startTime: new Date(applied.start).toISOString(),
        endTime: new Date(applied.end).toISOString(),
        keyword: applied.keyword,
        size: 5000,
      })
    },
    enabled: open && !!activeService && !!applied.start && !!applied.end,
    staleTime: 15_000,
  })

  const podLogs = logsQuery.data?.podLogs ?? []
  const podOptions = useMemo(() => {
    const names = new Set<string>()
    if (podOverride) names.add(podOverride)
    ;(podsQuery.data ?? []).forEach((item) => item.podName && names.add(item.podName))
    podLogs.forEach((item) => item.podName && names.add(item.podName))
    return [...names].map((name) => ({ value: name, label: name }))
  }, [podLogs, podOverride, podsQuery.data])

  useEffect(() => {
    if (!pod && podOptions.length) setPod(podOptions[0].value)
  }, [pod, podOptions])

  const containerOptions = useMemo(() => {
    const names = new Set<string>()
    if (containerOverride) names.add(containerOverride)
    podLogs
      .find((item) => item.podName === pod)
      ?.containerLogs?.forEach((item) => item.containerName && names.add(item.containerName))
    return [...names].map((name) => ({ value: name, label: name }))
  }, [containerOverride, pod, podLogs])

  useEffect(() => {
    if (!container && containerOptions.length) setContainer(containerOptions[0].value)
  }, [container, containerOptions])

  const lines = useMemo(() => {
    const block = podLogs
      .find((item) => item.podName === pod)
      ?.containerLogs?.find((item) => item.containerName === container)
    if (!block?.logs?.length) return [] as string[]
    const prefix = `[loki:${formatDate(queriedAtRef.current)}] `
    return block.logs.map((item) => `${prefix}${item.log.replace(/\n$/, '')}`)
  }, [container, pod, podLogs])

  function submit() {
    setApplied({ keyword: keyword.trim(), start: startDraft, end: endDraft })
  }

  function download() {
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `${activeService}-${pod || 'pod'}-${container || 'container'}.log`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  /* 厂商「应用服务」历史日志 1400×656（含服务下拉）；系统服务 1400×556（无服务下拉） */
  const isSystemVariant = !!podOverride

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[95] flex justify-center overflow-y-auto bg-[#090b0d]/70" role="dialog" aria-modal="true">
      <div
        className={cn(
          'log-query flex flex-col overflow-hidden rounded-[2px] border-2 border-line-strong bg-paper-2 shadow-[0_30px_80px_rgba(0,0,0,0.55)]',
          fullscreen ? 'h-full w-full max-w-none' : 'mb-10 mt-[100px] w-[calc(100vw-32px)] max-w-[1400px]',
        )}
        style={fullscreen ? undefined : { height: isSystemVariant ? 556 : 656 }}
      >
        <header className="relative flex h-[30px] flex-none items-center justify-center border-b border-[#1b3550] bg-paper-2">
          <span className="text-[14px] text-ink">日志查询</span>
          <button
            type="button"
            aria-label="关闭"
            onClick={onClose}
            className="absolute right-0 top-0 flex h-[30px] w-8 items-center justify-center text-ink/50 transition-colors hover:text-ink"
          >
            <X size={14} />
          </button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col bg-paper p-5">
          <div className="flex flex-none flex-wrap items-center gap-x-[18px] gap-y-2">
            {!isSystemVariant && (
              <div className="flex flex-none items-center gap-2">
                <span className="w-[68px] shrink-0 text-right text-[14px] text-ink-3">服务:</span>
                <Select
                  className="h-8 w-[320px] flex-none"
                  value={activeService}
                  options={serviceOptions}
                  placeholder="请选择服务"
                  onChange={(value) => {
                    setActiveService(value)
                    setPod('')
                    setContainer('')
                  }}
                />
              </div>
            )}
            <div className="flex flex-none items-center gap-2">
              <span className="w-[68px] shrink-0 text-right text-[14px] text-ink-3">Pod:</span>
              <Select
                className="h-8 w-[320px] flex-none"
                value={pod}
                options={podOptions}
                placeholder="请选择 Pod"
                onChange={(value) => {
                  setPod(value)
                  setContainer('')
                }}
              />
            </div>
            <div className="flex flex-none items-center gap-2">
              <span className="w-[68px] shrink-0 text-right text-[14px] text-ink-3">容器:</span>
              <Select
                className="h-8 w-[320px] flex-none"
                value={container}
                options={containerOptions}
                placeholder="请选择容器"
                onChange={(value) => setContainer(value)}
              />
            </div>
            <div className="ml-auto flex flex-none items-center gap-3">
              <Button
                className="btn-outline h-8 w-[82px] flex-none rounded-[2px]"
                onClick={() => setFullscreen((value) => !value)}
              >
                {fullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />} 全屏
              </Button>
            </div>
          </div>

          <div className="mt-3 flex flex-none flex-wrap items-center gap-x-[18px] gap-y-2">
            <div className="flex flex-none items-center gap-2">
              <span className="w-[68px] shrink-0 text-right text-[14px] text-ink-3">关键字:</span>
              <input
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') submit()
                }}
                className="field log-keyword h-8 w-[320px] px-[11px]"
              />
            </div>
            <div className="flex flex-none items-center gap-2">
              <span className="w-[68px] shrink-0 text-right text-[14px] text-ink-3">时间范围:</span>
              <DateTimeRangePicker
                dark={mode === 'dark'}
                align="start"
                className="log-range h-8 w-[320px] flex-none"
                start={startDraft}
                end={endDraft}
                startPlaceholder="开始日期"
                endPlaceholder="结束日期"
                onChange={(start, end) => {
                  setStartDraft(start)
                  setEndDraft(end)
                }}
              />
            </div>
            <div className="ml-auto flex flex-none items-center gap-2.5">
              <span className="mr-1 text-[12px] text-ink-3">共 {lines.length} 条</span>
              <Button
                variant="primary"
                className="h-8 w-16 flex-none rounded-[2px]"
                loading={logsQuery.isFetching}
                onClick={submit}
              >
                <Search size={13} /> 搜 索
              </Button>
              <Button
                className="btn-outline h-8 w-[82px] flex-none rounded-[2px]"
                onClick={download}
                disabled={lines.length === 0}
              >
                <Download size={13} /> 下载
              </Button>
            </div>
          </div>

          <div className="mt-4 flex min-h-0 flex-1 flex-col border-t border-line pt-3">
            <div
              className="log-scroll min-h-0 flex-1 overflow-auto bg-[#1e1e1e] font-mono text-[12px] leading-[20px] text-[#d4d4d4]"
              style={{ fontFamily: 'Menlo, Monaco, "Courier New", monospace' }}
            >
              {logsQuery.isLoading ? (
                <div className="py-10 text-center font-sans text-[12px] text-ink-3">正在查询历史日志…</div>
              ) : lines.length === 0 ? (
                <div className="py-10 text-center font-sans text-[12px] text-ink-3">暂无日志</div>
              ) : (
                lines.map((line, index) => (
                  <div key={index} className="flex whitespace-pre">
                    <span className="sticky left-0 z-10 mr-3 inline-block w-[56px] flex-none select-none border-r border-[#2c2c2c] bg-[#1e1e1e] pr-3 text-right text-[12px] text-[#5f6c7b]">
                      {index + 1}
                    </span>
                    <span className="min-w-0">{renderLogLine(line)}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
