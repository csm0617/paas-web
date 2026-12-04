import { CalendarDays, ChevronsLeft, ChevronsRight, ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/lib/utils'
import { Button } from './ui'

const WEEK = ['一', '二', '三', '四', '五', '六', '日']

function pad(value: number) {
  return String(value).padStart(2, '0')
}

function startOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1)
}

function sameDay(a: Date | null, b: Date | null) {
  if (!a || !b) return false
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

function parseValue(value: string) {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

function timeOf(date: Date | null, fallback: string) {
  if (!date) return fallback
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

function nowTime() {
  return timeOf(new Date(), '00:00:00')
}

function formatDisplay(value: string) {
  const date = parseValue(value)
  if (!date) return ''
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(
    date.getMinutes(),
  )}:${pad(date.getSeconds())}`
}

function buildValue(date: Date, time: string) {
  const [h, m, s] = time.split(':')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(Number(h) || 0)}:${pad(
    Number(m) || 0,
  )}:${pad(Number(s) || 0)}`
}

function parseTyped(raw: string) {
  const matched = raw
    .trim()
    .match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/)
  if (!matched) return ''
  const now = new Date()
  const date = new Date(
    Number(matched[1]),
    Number(matched[2]) - 1,
    Number(matched[3]),
    matched[4] ? Number(matched[4]) : now.getHours(),
    matched[5] ? Number(matched[5]) : now.getMinutes(),
    matched[6] ? Number(matched[6]) : now.getSeconds(),
  )
  if (Number.isNaN(date.getTime())) return ''
  return buildValue(date, timeOf(date, '00:00:00'))
}

function monthCells(month: Date, showAdjacent = false) {
  const first = startOfMonth(month)
  const offset = (first.getDay() + 6) % 7
  if (showAdjacent) {
    const start = new Date(month.getFullYear(), month.getMonth(), 1 - offset)
    return Array.from({ length: 42 }, (_, index) => {
      const day = new Date(start)
      day.setDate(start.getDate() + index)
      return day
    })
  }
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const cells: Array<Date | null> = Array.from({ length: offset }, () => null)
  for (let day = 1; day <= days; day += 1) {
    cells.push(new Date(month.getFullYear(), month.getMonth(), day))
  }
  while (cells.length % 7 !== 0) cells.push(null)
  return cells
}

function TimeColumn({
  label,
  max,
  value,
  onChange,
  dark = false,
  hideLabel = false,
}: {
  label: string
  max: number
  value: number | null
  onChange: (value: number) => void
  dark?: boolean
  hideLabel?: boolean
}) {
  const listRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const list = listRef.current
    if (!list) return
    const itemHeight = 24
    const index = value ?? 0
    list.scrollTop = Math.max(0, index * itemHeight - list.clientHeight / 2 + itemHeight / 2)
  }, [value])

  return (
    <div className="min-w-0 flex-1">
      {!hideLabel && <div className="mb-1 text-center text-[12px] text-mute">{label}</div>}
      <div
        ref={listRef}
        className={cn(
          'overflow-y-auto border',
          dark ? 'h-[224px] border-transparent' : 'h-[156px] border-line bg-[#0f2131]',
        )}
      >
        {Array.from({ length: max + 1 }, (_, index) => (
          <button
            key={index}
            type="button"
            data-value={index}
            onClick={() => onChange(index)}
            className={cn(
              'block w-full text-center font-mono transition-colors',
              dark ? 'h-7 text-[13px]' : 'h-6 text-[13px]',
              index === value
                ? dark
                  ? 'bg-[#111b26] text-white/85'
                  : 'bg-[#1670c2] text-white'
                : dark
                  ? 'text-white/85 hover:bg-white/5'
                  : 'text-ink-3 hover:bg-[#16304a] hover:text-white',
            )}
          >
            {pad(index)}
          </button>
        ))}
      </div>
    </div>
  )
}

function MonthPanel({
  month,
  start,
  end,
  active,
  onChange,
  onPrev,
  onNext,
  onSuperPrev,
  onSuperNext,
  showPrev,
  showNext,
  showSuperPrev,
  showSuperNext,
  dark = false,
}: {
  month: Date
  start: Date | null
  end: Date | null
  active: 'start' | 'end'
  onChange: (date: Date) => void
  onPrev?: () => void
  onNext?: () => void
  onSuperPrev?: () => void
  onSuperNext?: () => void
  showPrev?: boolean
  showNext?: boolean
  showSuperPrev?: boolean
  showSuperNext?: boolean
  dark?: boolean
}) {
  const navClass = cn(
    'flex h-6 w-6 items-center justify-center transition-colors',
    dark ? 'text-white/45 hover:text-white' : 'text-ink-3 hover:text-ink',
  )
  return (
    <div className={cn('flex-none', dark ? 'w-[252px]' : 'w-[248px]')}>
      <div
        className={cn(
          'flex items-center justify-between px-0.5',
          dark ? 'mb-1 h-10 border-b border-[#303030]' : 'mb-2 h-7',
        )}
      >
        <div className="flex items-center">
          <button type="button" onClick={onSuperPrev} className={cn(navClass, !showSuperPrev && 'invisible')}>
            <ChevronsLeft size={14} />
          </button>
          <button type="button" onClick={onPrev} className={cn(navClass, !showPrev && 'invisible')}>
            <ChevronLeft size={14} />
          </button>
        </div>
        <span className={cn(dark ? 'text-[13px] text-white/85' : 'text-[14px] text-ink')}>
          {month.getFullYear()} 年 {month.getMonth() + 1} 月
        </span>
        <div className="flex items-center">
          <button type="button" onClick={onNext} className={cn(navClass, !showNext && 'invisible')}>
            <ChevronRight size={14} />
          </button>
          <button type="button" onClick={onSuperNext} className={cn(navClass, !showSuperNext && 'invisible')}>
            <ChevronsRight size={14} />
          </button>
        </div>
      </div>
      <div className={cn('grid grid-cols-7 text-center text-[12px]', dark ? 'text-white/45' : 'text-mute')}>
        {WEEK.map((day) => (
          <span key={day} className="py-1">
            {day}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 text-center text-[13px]">
        {monthCells(month, dark).map((day, index) => {
          if (!day) return <span key={`empty-${index}`} />
          const isStart = sameDay(day, start)
          const isEnd = sameDay(day, end)
          const isToday = sameDay(day, new Date())
          const inRange = !!(start && end && day > start && day < end)
          const inMonth = day.getMonth() === month.getMonth()
          return (
            <button
              key={day.toISOString()}
              type="button"
              onClick={() => onChange(day)}
              className={cn(
                'h-7 text-[13px] transition-colors',
                dark
                  ? cn(
                      inRange && 'bg-[#303030] text-white/85',
                      (isStart || isEnd) && 'bg-[#3a3a3a] text-white',
                      !inRange &&
                        !isStart &&
                        !isEnd &&
                        (inMonth ? 'text-white/85 hover:bg-white/5' : 'text-white/45 hover:bg-white/5'),
                      isToday && !isStart && !isEnd && 'ring-1 ring-inset ring-white/30',
                    )
                  : cn(
                      inRange && 'bg-signal/15 text-ink',
                      (isStart || isEnd) && 'bg-[#1670c2] text-white',
                      !inRange && !isStart && !isEnd && 'text-ink-3 hover:bg-[#16304a] hover:text-white',
                      active === 'start' && !isStart && !isEnd && !inRange && 'hover:bg-[#16304a]',
                      isToday && !isStart && !isEnd && 'ring-1 ring-inset ring-signal/60',
                    ),
              )}
            >
              {day.getDate()}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export interface DateTimeRangePickerProps {
  start: string
  end: string
  onChange: (start: string, end: string) => void
  className?: string
  startPlaceholder?: string
  endPlaceholder?: string
  /** 深色页面（资源概览）样式：451 宽面板、白字/蓝色高亮 */
  dark?: boolean
  /** 面板相对触发框的对齐方式，默认深色右对齐、浅色左对齐（与各页面厂商表现一致） */
  align?: 'start' | 'end'
}

export function DateTimeRangePicker({
  start,
  end,
  onChange,
  className,
  startPlaceholder = '开始日期',
  endPlaceholder = '结束日期',
  dark = false,
  align,
}: DateTimeRangePickerProps) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState({ left: 0, top: 0 })
  const [month, setMonth] = useState(() => startOfMonth(new Date()))
  const [active, setActive] = useState<'start' | 'end'>('start')
  const [draftStart, setDraftStart] = useState<{ date: Date | null; time: string }>({
    date: null,
    time: nowTime(),
  })
  const [draftEnd, setDraftEnd] = useState<{ date: Date | null; time: string }>({
    date: null,
    time: nowTime(),
  })
  const [startInput, setStartInput] = useState(() => formatDisplay(start))
  const [endInput, setEndInput] = useState(() => formatDisplay(end))
  // 与厂商一致：刚打开面板时时间列选中 00:00:00；切到结束时间后未选日期前不高亮
  const [timeHighlight, setTimeHighlight] = useState(true)
  // 弹窗/抽屉内需要挂到对话框内部，避免 Radix 焦点锁把焦点抢回输入框
  const [hostEl, setHostEl] = useState<HTMLElement | null>(null)

  const triggerRef = useRef<HTMLDivElement | null>(null)
  const startInputRef = useRef<HTMLInputElement | null>(null)
  const endInputRef = useRef<HTMLInputElement | null>(null)
  const panelRef = useRef<HTMLDivElement | null>(null)

  // 输入框聚焦时不覆盖用户正在编辑的内容
  useEffect(() => {
    if (document.activeElement === startInputRef.current) return
    setStartInput(formatDisplay(start))
  }, [start])

  useEffect(() => {
    if (document.activeElement === endInputRef.current) return
    setEndInput(formatDisplay(end))
  }, [end])

  // 面板关闭时回到已确认的值，未确认的草稿自动丢弃
  useEffect(() => {
    if (open) return
    setStartInput(formatDisplay(start))
    setEndInput(formatDisplay(end))
  }, [open, start, end])

  useEffect(() => {
    if (!open) return
    const onDown = (event: MouseEvent) => {
      const target = event.target as Node
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) return
      setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    const onScroll = (event: Event) => {
      if (panelRef.current?.contains(event.target as Node)) return
      setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      document.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [open])

  function openPanelFor(target?: 'start' | 'end') {
    if (open) {
      if (target) setActive(target)
      return
    }
    const rect = triggerRef.current?.getBoundingClientRect()
    const width = dark ? 451 : 444
    const height = dark ? 330 : 336
    if (rect) {
      const anchor = align === 'end' || (align === undefined && dark) ? rect.right - width : rect.left
      const left = Math.max(8, Math.min(anchor, window.innerWidth - width - 8))
      const up = rect.bottom + height > window.innerHeight - 8 && rect.top > height + 8
      const top = up ? rect.top - height - (dark ? 4 : 6) : rect.bottom + (dark ? 4 : 6)
      // 处于 Radix 对话框内时挂到对话框节点下，坐标换算为其内部坐标
      const host = triggerRef.current?.closest<HTMLElement>('[role="dialog"]') ?? null
      if (host) {
        const hostRect = host.getBoundingClientRect()
        setPos({ left: left - hostRect.left, top: top - hostRect.top })
        setHostEl(host)
      } else {
        setPos({ left, top })
        setHostEl(null)
      }
    }
    // 与厂商一致：未选日期时时间列为 00:00:00，确定不可点
    const savedStart = parseValue(start)
    const savedEnd = parseValue(end)
    setDraftStart({ date: savedStart, time: timeOf(savedStart, '00:00:00') })
    setDraftEnd({ date: savedEnd, time: timeOf(savedEnd, '00:00:00') })
    setTimeHighlight(true)
    // 已确认过开始时间时直接接着选结束时间
    setActive(target ?? (savedStart ? 'end' : 'start'))
    setMonth(startOfMonth(savedStart ?? savedEnd ?? new Date()))
    setOpen(true)
  }

  // 触发框支持直接键入日期时间，回车或失焦生效
  function commitStart(next?: string) {
    const parsed = parseTyped(next ?? startInput)
    if (!parsed) {
      setStartInput(formatDisplay(start))
      return
    }
    const date = new Date(parsed)
    setDraftStart({ date, time: timeOf(date, '00:00:00') })
    setMonth(startOfMonth(date))
    onChange(parsed, end && parsed > end ? '' : end)
  }

  function commitEnd(next?: string) {
    const parsed = parseTyped(next ?? endInput)
    if (!parsed || (start && parsed < start)) {
      setEndInput(formatDisplay(end))
      return
    }
    const date = new Date(parsed)
    setDraftEnd({ date, time: timeOf(date, '00:00:00') })
    onChange(start, parsed)
  }

  function handleTypingKey(target: 'start' | 'end') {
    return (event: ReactKeyboardEvent<HTMLInputElement>) => {
      if (event.key !== 'Enter' && event.key !== 'Escape') return
      event.preventDefault()
      if (event.key === 'Escape') {
        event.currentTarget.blur()
        return
      }
      if (target === 'start') {
        commitStart()
        // 开始时间确认后直接跳到结束输入框（厂商行为）
        endInputRef.current?.focus()
      } else {
        commitEnd()
        event.currentTarget.blur()
      }
    }
  }

  const startValue = draftStart.date ? buildValue(draftStart.date, draftStart.time) : ''
  const endValue = draftEnd.date ? buildValue(draftEnd.date, draftEnd.time) : ''
  const valid = !!startValue && !!endValue && startValue <= endValue
  const startReady = !!startValue
  // 与厂商一致：选开始日期后确定可用；切到结束时间后需选完结束日期才可用
  const canConfirm = active === 'start' ? !!draftStart.date : valid

  function pickDate(date: Date) {
    // 未选过时间时，选中日期后自动带入当前时分秒（厂商行为）
    if (active === 'start') {
      const time = draftStart.date ? draftStart.time : nowTime()
      setDraftStart({ date, time })
      setStartInput(formatDisplay(buildValue(date, time)))
      return
    }
    const time = draftEnd.date ? draftEnd.time : nowTime()
    setDraftEnd({ date, time })
    setEndInput(formatDisplay(buildValue(date, time)))
  }

  function confirm() {
    if (!startReady) return
    // 第一步只确认开始时间，面板保持打开并重置结束时间，等待选择结束日期
    if (!draftEnd.date) {
      onChange(startValue, '')
      setDraftEnd({ date: null, time: '00:00:00' })
      setEndInput('')
      setActive('end')
      setTimeHighlight(false)
      return
    }
    if (!valid) return
    onChange(startValue, endValue)
    setOpen(false)
  }

  function setTimePart(target: 'start' | 'end', index: number, value: number) {
    const setter = target === 'start' ? setDraftStart : setDraftEnd
    setter((prev) => {
      const parts = prev.time.split(':').map((part) => Number(part) || 0)
      parts[index] = value
      return { ...prev, time: parts.map(pad).join(':') }
    })
  }

  function dateText(date: Date | null) {
    if (!date) return '未选择日期'
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  }

  const activeDraft = active === 'start' ? draftStart : draftEnd
  const activeParts = activeDraft.time.split(':').map((part) => Number(part) || 0)

  return (
    <>
      <div
        ref={triggerRef}
        className={cn('field flex h-8 items-center gap-2 text-[14px]', className)}
        style={dark ? { borderColor: '#3a6288', background: '#182445', borderRadius: 2 } : undefined}
      >
        <span
          className={cn(
            'flex min-w-0 flex-1 border-b pb-px',
            active === 'start'
              ? dark
                ? open
                  ? 'border-[#177ddc]'
                  : 'border-transparent'
                : 'border-signal'
              : 'border-transparent',
          )}
        >
          <input
            ref={startInputRef}
            value={startInput}
            placeholder={startPlaceholder}
            onChange={(event) => setStartInput(event.target.value)}
            onFocus={() => openPanelFor('start')}
            onBlur={() => commitStart()}
            onKeyDown={handleTypingKey('start')}
            className={cn(
              'w-full border-0 bg-transparent p-0 text-[14px] outline-none',
              dark ? 'text-white/85 placeholder:text-[#5d7892]' : 'text-ink placeholder:text-mute',
            )}
          />
        </span>
        <span className={cn('flex-none', dark ? 'text-[#5d7892]' : 'text-mute')}>→</span>
        <span
          className={cn(
            'flex min-w-0 flex-1 border-b pb-px',
            active === 'end'
              ? dark
                ? open
                  ? 'border-[#177ddc]'
                  : 'border-transparent'
                : 'border-signal'
              : 'border-transparent',
          )}
        >
          <input
            ref={endInputRef}
            value={endInput}
            placeholder={endPlaceholder}
            onChange={(event) => setEndInput(event.target.value)}
            onFocus={() => openPanelFor('end')}
            onBlur={() => commitEnd()}
            onKeyDown={handleTypingKey('end')}
            className={cn(
              'w-full border-0 bg-transparent p-0 text-[14px] outline-none',
              dark ? 'text-white/85 placeholder:text-[#5d7892]' : 'text-ink placeholder:text-mute',
            )}
          />
        </span>
        <button
          type="button"
          aria-label="选择时间范围"
          onClick={() => (open ? setOpen(false) : openPanelFor())}
          className={cn(
            'flex flex-none items-center transition-colors',
            dark ? 'text-white/45 hover:text-white' : 'text-mute hover:text-ink',
          )}
        >
          <CalendarDays size={13} />
        </button>
      </div>
      {open &&
        createPortal(
          <div
            ref={panelRef}
            style={{
              position: hostEl ? 'absolute' : 'fixed',
              left: pos.left,
              top: pos.top,
              zIndex: 220,
              borderColor: dark ? '#3a6288' : undefined,
            }}
            className={cn(
              'pointer-events-auto border shadow-[0_18px_48px_rgba(0,0,0,0.55)]',
              dark ? 'w-[451px] rounded-none border-[#3a6288] bg-[#1f1f1f]' : 'w-[444px] rounded border-line-strong bg-paper-2',
            )}
          >
            <div className={cn('flex items-start', dark ? 'gap-1.5 px-2 py-2' : 'gap-3 p-3')}>
              <MonthPanel
                month={month}
                start={draftStart.date}
                end={draftEnd.date}
                active={active}
                dark={dark}
                showPrev
                showSuperPrev
                showNext
                showSuperNext
                onPrev={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
                onNext={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
                onSuperPrev={() => setMonth(new Date(month.getFullYear() - 1, month.getMonth(), 1))}
                onSuperNext={() => setMonth(new Date(month.getFullYear() + 1, month.getMonth(), 1))}
                onChange={pickDate}
              />
              <div
                className={cn(
                  'flex flex-none flex-col',
                  dark ? 'w-[168px] border-l border-[#303030] pl-2' : 'w-[156px]',
                )}
              >
                <div
                  className={cn(
                    'truncate font-mono',
                    dark
                      ? 'h-10 text-left text-[13px] leading-10 text-white/85'
                      : 'h-[26px] text-center text-[12px] leading-[26px] text-mute',
                  )}
                >
                  {activeDraft.date ? `${dateText(activeDraft.date)} ${activeDraft.time}` : ''}
                </div>
                <div className={cn('flex', dark ? 'gap-0' : 'gap-1')}>
                  <TimeColumn
                    label="时"
                    max={23}
                    dark={dark}
                    hideLabel={dark}
                    value={activeDraft.date || timeHighlight ? (activeParts[0] ?? 0) : null}
                    onChange={(value) => setTimePart(active, 0, value)}
                  />
                  <TimeColumn
                    label="分"
                    max={59}
                    dark={dark}
                    hideLabel={dark}
                    value={activeDraft.date || timeHighlight ? (activeParts[1] ?? 0) : null}
                    onChange={(value) => setTimePart(active, 1, value)}
                  />
                  <TimeColumn
                    label="秒"
                    max={59}
                    dark={dark}
                    hideLabel={dark}
                    value={activeDraft.date || timeHighlight ? (activeParts[2] ?? 0) : null}
                    onChange={(value) => setTimePart(active, 2, value)}
                  />
                </div>
                <div className="mt-2 flex justify-end">
                  {dark ? (
                    <button
                      type="button"
                      disabled={!canConfirm}
                      onClick={confirm}
                      className={cn(
                        'h-6 px-3 text-[12px] transition-colors',
                        canConfirm
                          ? 'bg-[#177ddc] text-white hover:bg-[#2a8ae0]'
                          : 'bg-white/[0.08] text-white/30',
                      )}
                    >
                      确 定
                    </button>
                  ) : (
                    <Button size="sm" variant="signal" disabled={!canConfirm} onClick={confirm}>
                      确定
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>,
          hostEl ?? document.body,
        )}
    </>
  )
}
