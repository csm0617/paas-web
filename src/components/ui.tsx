import * as Dialog from '@radix-ui/react-dialog'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import * as Tooltip from '@radix-ui/react-tooltip'
import {
  AlertTriangle,
  CircleAlert,
  Check,
  CheckCircle2,
  ChevronDown,
  Info,
  Inbox,
  Loader2,
  MoreHorizontal,
  Search,
  X,
  XCircle,
} from 'lucide-react'
import type { ButtonHTMLAttributes, CSSProperties, InputHTMLAttributes, ReactNode } from 'react'
import { createContext, useContext, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/lib/utils'
import { useToastStore } from '@/stores/toast'

/* ------------------------------------------------------------------ */
/* Button                                                              */
/* ------------------------------------------------------------------ */
type ButtonVariant = 'default' | 'primary' | 'signal' | 'ghost' | 'danger'
type ButtonSize = 'sm' | 'md' | 'lg'

export function Button({
  variant = 'default',
  size = 'md',
  loading,
  className,
  children,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
}) {
  return (
    <button
      className={cn(
        'btn',
        variant === 'primary' && 'btn-primary',
        variant === 'signal' && 'btn-signal',
        variant === 'ghost' && 'btn-ghost',
        variant === 'danger' && 'btn-danger',
        size === 'sm' && 'btn-sm',
        size === 'lg' && 'btn-lg',
        className,
      )}
      disabled={disabled || loading}
      {...rest}
    >
      {loading ? <Loader2 size={13} className="animate-spin" /> : null}
      {children}
    </button>
  )
}

export function IconButton({
  label,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <Tip content={label}>
      <button
        aria-label={label}
        className={cn(
          'inline-flex h-8 w-8 items-center justify-center rounded border border-line-strong bg-paper-2 text-ink-3 transition-colors hover:border-signal hover:text-signal',
          className,
        )}
        {...rest}
      >
        {children}
      </button>
    </Tip>
  )
}

/* ------------------------------------------------------------------ */
/* Badge / status                                                      */
/* ------------------------------------------------------------------ */
export function Badge({
  tone = 'default',
  children,
  className,
}: {
  tone?: 'default' | 'ok' | 'warn' | 'bad' | 'info'
  children: ReactNode
  className?: string
}) {
  return (
    <span
      className={cn(
        'badge',
        tone === 'ok' && 'badge-ok',
        tone === 'warn' && 'badge-warn',
        tone === 'bad' && 'badge-bad',
        tone === 'info' && 'badge-info',
        className,
      )}
    >
      {children}
    </span>
  )
}

export function StatusDot({ tone = 'ok', pulse }: { tone?: 'ok' | 'warn' | 'bad' | 'idle'; pulse?: boolean }) {
  return <span className={cn('status-dot', `dot-${tone}`, pulse && 'blink')} />
}

export function Meter({ value, tone }: { value: number; tone?: 'ok' | 'warn' | 'bad' }) {
  const level = tone ?? (value >= 85 ? 'bad' : value >= 65 ? 'warn' : 'ok')
  return (
    <div className={cn('meter', level === 'warn' && 'warn', level === 'bad' && 'bad')}>
      <i style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Surfaces                                                            */
/* ------------------------------------------------------------------ */
export function Panel({
  title,
  kicker,
  actions,
  children,
  className,
  bodyClassName,
  corner,
}: {
  title?: ReactNode
  kicker?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
  bodyClassName?: string
  corner?: boolean
}) {
  return (
    <section className={cn('panel', corner && 'corner-marks', className)}>
      {(title || actions || kicker) && (
        <header className="panel-head">
          <div className="min-w-0">
            {kicker && <div className="label mb-0.5">{kicker}</div>}
            {title && <div className="truncate text-[14px] font-semibold text-ink">{title}</div>}
          </div>
          {actions && <div className="flex flex-none items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={cn('p-4', bodyClassName)}>{children}</div>
    </section>
  )
}

export function PageHeader({
  title,
  description,
  actions,
  meta,
  toolbar,
  search,
}: {
  index?: string
  title: string
  en?: string
  description?: string
  actions?: ReactNode
  meta?: ReactNode
  toolbar?: ReactNode
  search?: {
    value: string
    onChange: (value: string) => void
    placeholder?: string
    width?: number
  }
}) {
  return (
    <div className="mb-2.5 flex flex-wrap items-center gap-2 [&_.btn]:h-[30px] [&_.btn]:px-[15px]">
      <h1 className="flex-none text-[16px] font-semibold text-ink">{title}</h1>
      {meta && <div className="hidden flex-wrap items-center gap-x-3 gap-y-1 lg:flex">{meta}</div>}
      {description && (
        <span className="hidden max-w-[420px] truncate text-[14px] text-mute 2xl:inline">{description}</span>
      )}
      <div className="ml-auto flex flex-wrap items-center gap-2">
        {toolbar}
        {search && (
          <div className="flex h-8">
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-mute" />
              <input
                className="field h-8 rounded-r-none pl-8 text-[14px]"
                style={{ width: search.width ?? 220 }}
                placeholder={search.placeholder ?? '请输入关键字搜索'}
                value={search.value}
                onChange={(event) => search.onChange(event.target.value)}
              />
            </div>
            <button
              type="button"
              aria-label="搜索"
              className="flex w-9 items-center justify-center rounded-r-[3px] border border-l-0 border-signal bg-signal text-white transition-colors hover:brightness-110"
            >
              <Search size={13} />
            </button>
          </div>
        )}
        {actions}
      </div>
    </div>
  )
}

export function PageToolbar({
  children,
  search,
  extra,
  className,
}: {
  children?: ReactNode
  search?: {
    value: string
    onChange: (value: string) => void
    placeholder?: string
    width?: number
    onSubmit?: () => void
  }
  extra?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('mb-[5px] flex flex-wrap items-center gap-2 [&_.btn]:h-[30px] [&_.btn]:px-[15px]', className)}>
      {children}
      <div className="ml-auto flex flex-wrap items-center gap-2">
        {extra}
        {search && (
          <div className="flex h-8">
            <input
              className="field h-8 rounded-r-none text-[14px]"
              style={{ width: search.width ?? 349 }}
              placeholder={search.placeholder ?? '请输入关键字搜索'}
              value={search.value}
              onChange={(event) => search.onChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') search.onSubmit?.()
              }}
            />
            <button
              type="button"
              aria-label="搜索"
              onClick={search.onSubmit}
              className="flex w-9 items-center justify-center rounded-r-[3px] border border-l-0 border-signal bg-signal text-white transition-colors hover:brightness-110"
            >
              <Search size={13} />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

export function SectionTitle({ children, extra }: { children: ReactNode; extra?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center gap-2.5">
      <span className="h-3.5 w-[3px] rounded-full bg-signal" />
      <h2 className="text-[14px] font-semibold text-ink">{children}</h2>
      <span className="h-px flex-1 bg-line" />
      {extra}
    </div>
  )
}

export function Stat({
  label,
  value,
  unit,
  hint,
  accent,
  className,
}: {
  label: string
  value: ReactNode
  unit?: string
  hint?: ReactNode
  accent?: boolean
  className?: string
}) {
  return (
    <div className={cn('relative px-4 py-3.5', className)}>
      <div className="label">{label}</div>
      <div className="mt-1.5 flex items-baseline gap-1.5">
        <span className={cn('num text-[34px] leading-none', accent ? 'text-signal' : 'text-ink')}>{value}</span>
        {unit && <span className="mono text-[12px] uppercase tracking-widest text-mute">{unit}</span>}
      </div>
      {hint && <div className="mt-2 text-[12px] text-ink-3">{hint}</div>}
    </div>
  )
}

export function KV({ k, v, mono = true }: { k: ReactNode; v: ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-line py-2 last:border-0">
      <span className="pt-0.5 text-[14px] text-mute">{k}</span>
      <span className={cn('text-right text-[14px] text-ink', mono && 'mono')}>{v}</span>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Field                                                               */
/* ------------------------------------------------------------------ */
export function Field({
  label,
  hint,
  required,
  children,
  className,
}: {
  label: ReactNode
  hint?: ReactNode
  required?: boolean
  children: ReactNode
  className?: string
}) {
  return (
    <label className={cn('block', className)}>
      <span className="mb-1.5 flex items-center gap-1.5">
        <span className="label-ink">{label}</span>
        {required && <span className="text-[14px] leading-none text-danger">*</span>}
      </span>
      {children}
      {hint && <span className="mt-1 block text-[12px] leading-relaxed text-mute">{hint}</span>}
    </label>
  )
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn('field', props.className)} />
}

// 与厂商一致：水平表单行，标签右对齐固定宽度
export function FormRow({
  label,
  required,
  children,
  labelWidth = 84,
  tooltip,
}: {
  label: ReactNode
  required?: boolean
  children: ReactNode
  labelWidth?: number | 'auto'
  /** 标签后的说明图标（紧跟冒号，如「初始化SQL文件：ⓘ」） */
  tooltip?: ReactNode
}) {
  return (
    <div className="flex items-start gap-2">
      <div
        className={cn('flex-none pt-[6px] text-right text-[14px] leading-5 text-ink', labelWidth === 'auto' && 'whitespace-nowrap')}
        style={labelWidth === 'auto' ? undefined : { width: labelWidth }}
      >
        {required && <span className="mr-0.5 text-danger">*</span>}
        {label}
        {tooltip}：
      </div>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}

// 与厂商一致的多选下拉
/** 弹窗内下拉面板：Radix 弹窗会锁定页面滚动，这里接管滚轮，保证面板自身可滚动 */
function usePanelWheel(ref: { current: HTMLDivElement | null }, active: boolean) {
  useEffect(() => {
    const el = ref.current
    if (!active || !el) return
    const onWheel = (event: WheelEvent) => {
      if (el.scrollHeight <= el.clientHeight) return
      // 阻止外层弹窗的滚动锁拦截，手动滚动面板
      event.preventDefault()
      event.stopPropagation()
      el.scrollTop += event.deltaY
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [ref, active])
}

/** 按可用宽度计算能完整放下的标签，其余收起到「+N ...」（与厂商一致） */
function fitTags<T extends { label: string }>(tags: T[], containerWidth: number) {
  if (containerWidth <= 0) return { shownTags: tags, restCount: 0 }
  const context = document.createElement('canvas').getContext('2d')
  if (context) context.font = '12px "IBM Plex Sans", system-ui, sans-serif'
  // 触发框宽度为内容区（不含内边距），再扣除右侧箭头及其间距
  const available = containerWidth - 16
  let used = 0
  let count = 0
  for (let i = 0; i < tags.length; i += 1) {
    const textWidth = context ? context.measureText(tags[i].label).width : tags[i].label.length * 12
    // 标签宽度 = 文本 + 内边距/关闭图标/边框，最长 150px；再加标签间距 4px
    const tagWidth = Math.min(textWidth + 22, 150) + 4
    // 若不是最后一个，需预留「+N ...」收起标签的空间
    const restWidth = i < tags.length - 1 ? 46 : 0
    if (used + tagWidth + restWidth > available) break
    used += tagWidth
    count += 1
  }
  return { shownTags: tags.slice(0, count), restCount: tags.length - count }
}

export function MultiSelect({
  value,
  options,
  onChange,
  placeholder,
  disabled,
  clearable,
}: {
  value: string[]
  options: Array<{ value: string; label: string }>
  onChange: (value: string[]) => void
  placeholder?: string
  disabled?: boolean
  clearable?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [triggerWidth, setTriggerWidth] = useState(0)
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number; width: number } | null>(null)
  const triggerRef = useRef<HTMLDivElement | null>(null)
  const panelRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const el = triggerRef.current
    if (!el) return
    const observer = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width
      if (w) setTriggerWidth(w)
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!open) return
    const onDown = (event: MouseEvent) => {
      const target = event.target as Node
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) return
      setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      // 捕获阶段拦截，避免关闭下拉时同时关掉外层弹窗
      event.stopPropagation()
      setOpen(false)
    }
    const onScroll = (event: Event) => {
      if (panelRef.current?.contains(event.target as Node)) return
      setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      document.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [open])

  const selected = options.filter((option) => value.includes(option.value))
  usePanelWheel(panelRef, open && !!pos)
  // 触发框内留出输入框宽度（与厂商 antd 多选一致：直接在框内输入过滤）
  const { shownTags, restCount } = fitTags(selected, triggerWidth - 30)
  const filtered = keyword
    ? options.filter((option) => option.label.toLowerCase().includes(keyword.toLowerCase()))
    : options

  function togglePanel() {
    if (disabled) return
    if (open) {
      setOpen(false)
      setKeyword('')
      return
    }
    const rect = triggerRef.current?.getBoundingClientRect()
    if (!rect) return
    const panelHeight = Math.min(220, options.length * 30 + 10)
    const up = rect.bottom + panelHeight > window.innerHeight - 8 && rect.top > panelHeight + 8
    setPos({
      left: rect.left,
      width: rect.width,
      top: up ? undefined : rect.bottom + 4,
      bottom: up ? window.innerHeight - rect.top + 4 : undefined,
    })
    setOpen(true)
  }

  return (
    <>
      <div
        ref={triggerRef}
        role="button"
        tabIndex={0}
        onClick={togglePanel}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget) return
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            togglePanel()
          }
        }}
        className={cn(
          'field flex h-8 cursor-pointer items-center gap-1 overflow-hidden px-1.5',
          disabled && 'cursor-not-allowed opacity-60',
        )}
      >
        {shownTags.map((option) => (
          <span
            key={option.value}
            className="inline-flex h-5 max-w-[150px] flex-none items-center gap-1 rounded-[2px] border border-signal/40 bg-signal/10 px-1 text-[12px] text-ink"
          >
            <span className="truncate">{option.label}</span>
            <button
              type="button"
              aria-label={`移除 ${option.label}`}
              className="text-mute transition-colors hover:text-ink"
              onClick={(event) => {
                event.stopPropagation()
                onChange(value.filter((item) => item !== option.value))
              }}
            >
              <X size={9} />
            </button>
          </span>
        ))}
        {restCount > 0 && (
          <span className="inline-flex h-5 flex-none items-center rounded-[2px] border border-line-strong bg-paper-3 px-1 text-[12px] text-mute">
            + {restCount} ...
          </span>
        )}
        <input
          value={keyword}
          disabled={disabled}
          placeholder={selected.length === 0 ? placeholder : ''}
          onChange={(event) => {
            setKeyword(event.target.value)
            if (!open) togglePanel()
          }}
          onClick={(event) => {
            event.stopPropagation()
            if (!open) togglePanel()
          }}
          className="h-5 min-w-[28px] flex-1 cursor-text bg-transparent text-[14px] text-ink outline-none placeholder:text-mute"
        />
        {clearable && value.length > 0 ? (
          <button
            type="button"
            aria-label="清空"
            onClick={(event) => {
              event.stopPropagation()
              onChange([])
            }}
            className="flex-none text-mute transition-colors hover:text-ink"
          >
            <XCircle size={12} />
          </button>
        ) : (
          <Search size={12} className="ml-auto flex-none text-mute" />
        )}
      </div>
      {open &&
        pos &&
        createPortal(
          <div
            ref={panelRef}
            style={{
              position: 'fixed',
              left: pos.left,
              top: pos.top,
              bottom: pos.bottom,
              width: pos.width,
              zIndex: 200,
            }}
            className="pointer-events-auto max-h-[220px] overflow-auto rounded border border-line-strong bg-paper-2 py-1 shadow-[0_10px_30px_rgba(0,0,0,0.5)]"
          >
            {filtered.map((option) => {
              const checked = value.includes(option.value)
              return (
                <button
                  key={option.value}
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() =>
                    onChange(checked ? value.filter((item) => item !== option.value) : [...value, option.value])
                  }
                  className={cn(
                    'flex w-full items-center gap-1.5 px-2 py-1.5 text-left text-[14px] transition-colors',
                    checked
                      ? 'bg-signal/15 text-signal hover:bg-signal/20'
                      : 'text-ink-3 hover:bg-line/40 hover:text-ink',
                  )}
                >
                  <span className="flex w-3 flex-none justify-center">{checked && <Check size={11} />}</span>
                  <span className="truncate">{option.label}</span>
                </button>
              )
            })}
            {filtered.length === 0 && <div className="px-2 py-1.5 text-[14px] text-mute">暂无数据</div>}
          </div>,
          document.body,
        )}
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Select                                                              */
/* ------------------------------------------------------------------ */
export interface SelectOption {
  value: string
  label: string
  disabled?: boolean
  tag?: string
}

export function Select({
  value,
  options,
  onChange,
  placeholder = '请选择',
  disabled,
  className,
  searchable = true,
}: {
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  placeholder?: string
  disabled?: boolean
  className?: string
  searchable?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [pos, setPos] = useState<{ left: number; top: number; bottom?: number; width: number } | null>(null)
  const triggerRef = useRef<HTMLElement | null>(null)
  const panelRef = useRef<HTMLDivElement | null>(null)
  const current = options.find((option) => option.value === value)

  const openPanel = () => {
    const el = triggerRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const panelHeight = Math.min(240, options.length * 32 + 10)
    const up = rect.bottom + panelHeight > window.innerHeight - 8 && rect.top > panelHeight + 8
    setPos({
      left: rect.left,
      top: up ? rect.top - 4 : rect.bottom + 4,
      bottom: up ? window.innerHeight - rect.top + 4 : undefined,
      width: Math.max(rect.width, 120),
    })
    setKeyword('')
    setOpen(true)
  }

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
    const onResize = () => setOpen(false)
    document.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onResize)
    return () => {
      document.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onResize)
    }
  }, [open])

  const list = keyword
    ? options.filter((option) => option.label.toLowerCase().includes(keyword.toLowerCase()))
    : options
  usePanelWheel(panelRef, open && !!pos)

  return (
    <>
      {searchable ? (
        <div
          ref={(el) => {
            triggerRef.current = el
          }}
          onClick={() => {
            if (disabled || open) return
            openPanel()
          }}
          className={cn(
            'field flex cursor-text items-center justify-between gap-2',
            open && 'border-signal',
            disabled && 'cursor-not-allowed opacity-60',
            className,
          )}
        >
          <input
            className="h-full min-w-0 flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-mute"
            placeholder={current?.label ?? placeholder}
            value={open ? keyword : (current?.label ?? '')}
            disabled={disabled}
            onChange={(event) => {
              if (!open) openPanel()
              setKeyword(event.target.value)
            }}
          />
          {open ? (
            <Search size={12} className="flex-none text-mute" />
          ) : (
            <ChevronDown size={12} className="flex-none text-mute" />
          )}
        </div>
      ) : (
        <button
          ref={(el) => {
            triggerRef.current = el
          }}
          type="button"
          disabled={disabled}
          onClick={() => {
            if (disabled) return
            if (open) setOpen(false)
            else openPanel()
          }}
          className={cn(
            'field flex items-center justify-between gap-2 text-left disabled:cursor-not-allowed disabled:opacity-60',
            open && 'border-signal',
            className,
          )}
        >
          <span className={cn('truncate', current ? 'text-ink' : 'text-mute')}>
            {current?.label ?? placeholder}
          </span>
          <ChevronDown size={12} className="flex-none text-mute" />
        </button>
      )}
      {open &&
        pos &&
        createPortal(
          <div
            ref={panelRef}
            style={{
              position: 'fixed',
              left: pos.left,
              top: pos.bottom === undefined ? pos.top : undefined,
              bottom: pos.bottom,
              width: pos.width,
              zIndex: 200,
            }}
            className="pointer-events-auto max-h-[240px] overflow-auto rounded border border-line-strong bg-paper-2 py-1 shadow-[0_10px_30px_rgba(0,0,0,0.5)]"
          >
            {list.map((option) => (
              <button
                key={option.value}
                type="button"
                disabled={option.disabled}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  if (option.disabled) return
                  onChange(option.value)
                  setOpen(false)
                }}
                className={cn(
                  'flex w-full items-center gap-1.5 px-2 py-1.5 text-left text-[14px] transition-colors',
                  option.disabled
                    ? 'cursor-not-allowed text-mute opacity-60'
                    : option.value === value
                      ? 'bg-signal/15 text-signal'
                      : 'text-ink-3 hover:bg-line/40 hover:text-ink',
                )}
              >
                <span className="flex w-3 flex-none justify-center">
                  {option.value === value && !option.disabled && <Check size={11} />}
                </span>
                <span className="truncate">{option.label}</span>
                {option.tag && (
                  <span className="ml-auto flex-none rounded-[2px] border border-signal/40 bg-signal/10 px-1 text-[11px] leading-[16px] text-signal">
                    {option.tag}
                  </span>
                )}
              </button>
            ))}
            {list.length === 0 && <div className="px-2 py-1.5 text-[14px] text-mute">无匹配项</div>}
          </div>,
          document.body,
        )}
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Tag list                                                            */
/* ------------------------------------------------------------------ */
/** 按可用宽度计算能放下的徽标数量，其余收起到「+N ...」 */
function fitBadgeCount(names: string[], width: number) {
  if (!width) return names.length
  const context = document.createElement('canvas').getContext('2d')
  if (context) context.font = '12px "IBM Plex Sans", system-ui, sans-serif'
  const measure = (text: string) => (context ? context.measureText(text).width : text.length * 12)
  const restWidth = measure(`+ ${names.length} ...`) + 16 + 4
  let used = 0
  let count = 0
  for (let i = 0; i < names.length; i += 1) {
    // 徽标宽度 = 文本 + 左右内边距与边框 + 标签间距
    const badgeWidth = measure(names[i]) + 16 + 4
    // 若不是最后一个，需预留「+N ...」的空间
    const reserve = i < names.length - 1 ? restWidth : 0
    if (used + badgeWidth + reserve > width) break
    used += badgeWidth
    count += 1
  }
  return count
}

/** 徽标列表：按可用宽度铺满，放不下的收起到「+N ...」（悬停仅展示被收起的项） */
export function TagList({
  names,
  tone = 'info',
  className,
  tagClassName,
  restClassName,
}: {
  names: string[]
  tone?: 'default' | 'ok' | 'warn' | 'bad' | 'info'
  className?: string
  /** 自定义标签样式；提供后使用 span 而非 Badge */
  tagClassName?: string
  /** 自定义「+N ...」样式 */
  restClassName?: string
}) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width
      if (w) setWidth(w)
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const count = fitBadgeCount(names, width)
  return (
    <div ref={ref} className={cn('flex w-full flex-wrap items-center justify-center gap-1', className)}>
      {names.slice(0, count).map((name, index) =>
        tagClassName ? (
          <span key={`${name}-${index}`} className={tagClassName}>
            {name}
          </span>
        ) : (
          <Badge key={`${name}-${index}`} tone={tone}>
            {name}
          </Badge>
        ),
      )}
      {count < names.length && (
        <span
          className={cn(
            'inline-flex h-5 items-center rounded-[3px] border border-line bg-fill px-[7px] text-[12px] text-signal',
            restClassName,
          )}
          title={names.slice(count).join('、')}
        >
          + {names.length - count} ...
        </span>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Tooltip                                                             */
/* ------------------------------------------------------------------ */
const TipProvider = Tooltip.Provider

export function Tip({
  content,
  children,
  bare,
  clickable,
  className,
}: {
  content: ReactNode
  children: ReactNode
  bare?: boolean
  clickable?: boolean
  /** 追加到提示气泡的样式，例如改成单行小字 */
  className?: string
}) {
  const [open, setOpen] = useState(false)
  return (
    <Tooltip.Root
      delayDuration={250}
      {...(clickable ? { open, onOpenChange: setOpen } : {})}
    >
      <Tooltip.Trigger
        asChild
        {...(clickable
          ? {
              onClick: () => setOpen((value) => !value),
            }
          : {})}
      >
        {children}
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          sideOffset={6}
          className={cn(
            'z-[80]',
            bare
              ? 'rounded-[2px] bg-paper p-2.5 text-[12px] text-ink shadow-[0_3px_6px_-4px_rgba(0,0,0,0.48),0_6px_16px_rgba(0,0,0,0.32),0_9px_28px_8px_rgba(0,0,0,0.2)]'
              : 'max-w-[260px] rounded border border-line-strong bg-paper-2 px-2.5 py-1.5 text-[14px] leading-relaxed text-ink shadow-lg',
            className,
          )}
        >
          {content}
          <Tooltip.Arrow className={bare ? 'fill-[#111930]' : 'fill-[var(--color-paper-2)]'} />
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}

export { TipProvider }

/* ------------------------------------------------------------------ */
/* Dialog                                                              */
/* ------------------------------------------------------------------ */
export function Modal({
  open,
  onOpenChange,
  title,
  kicker,
  description,
  children,
  footer,
  width = 520,
  titleAlign = 'center',
  headerClassName,
  headerStyle,
  bodyClassName,
  bodyStyle,
  footerClassName,
  hideHeader = false,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: ReactNode
  kicker?: ReactNode
  description?: ReactNode
  children: ReactNode
  footer?: ReactNode
  width?: number
  titleAlign?: 'left' | 'center'
  headerClassName?: string
  headerStyle?: CSSProperties
  bodyClassName?: string
  bodyStyle?: CSSProperties
  footerClassName?: string
  /** 厂商式提示框：不渲染标题栏，标题/图标由内容区自绘 */
  hideHeader?: boolean
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay fixed inset-0 z-[70] bg-black/55" />
        <Dialog.Content
          className="dialog-content fixed left-1/2 top-[100px] z-[71] max-h-[calc(100vh_-_140px)] w-[calc(100vw-32px)] -translate-x-1/2 overflow-auto rounded border border-line bg-paper-2 shadow-[0_18px_48px_rgba(0,0,0,0.55)] outline-none"
          style={{ maxWidth: width }}
        >
          {!hideHeader && (
          <div
            className={cn(
              'sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-line bg-paper-2 px-4 py-3',
              titleAlign === 'center' && 'items-center justify-center gap-0 px-2.5 py-1.5',
              headerClassName,
            )}
            style={headerStyle}
          >
            {titleAlign === 'center' ? (
              <>
                <span className="h-8 w-8 flex-none" />
                <div className="min-w-0 flex-1 text-center">
                  {kicker && <div className="label mb-0.5">{kicker}</div>}
                  <Dialog.Title className="text-[14px] font-medium leading-[22px] text-ink">{title}</Dialog.Title>
                  {description && (
                    <Dialog.Description className="mt-0.5 text-[12px] leading-relaxed text-ink-3">
                      {description}
                    </Dialog.Description>
                  )}
                </div>
                <Dialog.Close className="inline-flex h-8 w-8 flex-none items-center justify-center rounded text-ink-3 outline-none transition-colors hover:bg-hover hover:text-ink">
                  <X size={14} />
                </Dialog.Close>
              </>
            ) : (
              <>
                <div className="min-w-0">
                  {kicker && <div className="label mb-1">{kicker}</div>}
                  <Dialog.Title className="text-[16px] font-semibold leading-6 text-ink">{title}</Dialog.Title>
                  {description && (
                    <Dialog.Description className="mt-1.5 text-[14px] leading-relaxed text-ink-3">
                      {description}
                    </Dialog.Description>
                  )}
                </div>
                <Dialog.Close className="mt-0.5 inline-flex h-7 w-7 flex-none items-center justify-center rounded text-ink-3 outline-none transition-colors hover:bg-hover hover:text-ink">
                  <X size={14} />
                </Dialog.Close>
              </>
            )}
          </div>
          )}
          <div className={cn('px-4 py-3.5', bodyClassName)} style={bodyStyle}>{children}</div>
          {footer && (
            <div className={cn('flex items-center justify-center gap-2 border-t border-line bg-paper-3 px-4 py-2.5', footerClassName)}>
              {footer}
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export function Drawer({
  open,
  onOpenChange,
  title,
  kicker,
  description,
  children,
  footer,
  actions,
  width = 760,
  headerTone = 'default',
  bodyClassName,
  closeSide = 'left',
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: ReactNode
  kicker?: ReactNode
  description?: ReactNode
  children: ReactNode
  footer?: ReactNode
  actions?: ReactNode
  width?: number | string
  /** primary：厂商同款蓝色标题栏 */
  headerTone?: 'default' | 'primary'
  bodyClassName?: string
  /** 关闭按钮位置；厂商监控抽屉为右上角 */
  closeSide?: 'left' | 'right'
}) {
  const primary = headerTone === 'primary'
  const closeButton = (
    <Dialog.Close
      className={cn(
        'inline-flex h-7 w-7 flex-none items-center justify-center rounded outline-none transition-colors',
        primary
          ? 'text-ink/85 hover:bg-white/10 hover:text-ink'
          : 'text-ink-3 hover:bg-hover hover:text-ink',
      )}
    >
      <X size={16} />
    </Dialog.Close>
  )
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="drawer-overlay fixed inset-0 z-[70] bg-black/55" />
        <Dialog.Content
          className="drawer-content fixed inset-y-0 right-0 z-[71] flex w-[calc(100vw-40px)] flex-col border-l border-line bg-paper-2 shadow-[-12px_0_40px_rgba(16,24,40,0.18)] outline-none"
          style={{ maxWidth: width }}
        >
          <div
            className={cn(
              'flex flex-none items-center justify-between gap-4 border-b px-4',
              primary ? 'border-signal bg-signal py-[7px]' : 'border-line py-2.5',
            )}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              {closeSide === 'left' && closeButton}
              <div className="min-w-0">
                {kicker && <div className="label mb-1">{kicker}</div>}
                <Dialog.Title
                  className={cn(
                    'truncate text-[16px] font-semibold leading-6',
                    primary ? 'text-ink' : 'text-ink',
                  )}
                >
                  {title}
                </Dialog.Title>
                {description && (
                  <Dialog.Description className="mt-0.5 truncate text-[12px] leading-4 text-mute">
                    {description}
                  </Dialog.Description>
                )}
              </div>
            </div>
            <div className="flex flex-none items-center gap-2">
              {actions}
              {closeSide === 'right' && closeButton}
            </div>
          </div>
          <div className={cn('min-h-0 flex-1 overflow-y-auto px-4 py-3.5', bodyClassName)}>{children}</div>
          {footer && (
            <div className="flex flex-none items-center justify-end gap-2 border-t border-line bg-paper-3 px-4 py-2.5">{footer}</div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

const ConfirmContext = createContext<(options: ConfirmOptions) => Promise<boolean>>(async () => false)

interface ConfirmOptions {
  title: string
  description?: ReactNode
  confirmText?: string
  cancelText?: string
  danger?: boolean
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [options, setOptions] = useState<ConfirmOptions | null>(null)
  const [resolver, setResolver] = useState<((value: boolean) => void) | null>(null)

  const confirm = (opts: ConfirmOptions) =>
    new Promise<boolean>((resolve) => {
      setOptions(opts)
      setResolver(() => resolve)
    })

  const close = (value: boolean) => {
    resolver?.(value)
    setResolver(null)
    setOptions(null)
  }

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Dialog.Root open={!!options} onOpenChange={(open) => !open && close(false)}>
        <Dialog.Portal>
          <Dialog.Overlay className="dialog-overlay fixed inset-0 z-[80] bg-black/55" />
          <Dialog.Content className="dialog-content fixed left-1/2 top-1/2 z-[81] w-[calc(100vw-32px)] max-w-[420px] -translate-x-1/2 -translate-y-1/2 rounded border border-line bg-paper-2 p-0 shadow-[0_18px_48px_rgba(0,0,0,0.55)] outline-none">
            <div className="px-6 pb-6 pt-6">
              <div className="flex items-start gap-3">
                <CircleAlert size={22} className="mt-0.5 flex-none text-warn" />
                <div className="min-w-0">
                  <Dialog.Title className="text-[16px] font-semibold leading-6 text-ink">
                    {options?.title}
                  </Dialog.Title>
                  {options?.description && (
                    <Dialog.Description className="mt-3 space-y-1 text-[14px] leading-[22px] text-ink-2">
                      {options.description}
                    </Dialog.Description>
                  )}
                </div>
              </div>
              <div className="mt-6 flex items-center justify-center gap-3">
                <Button
                  className="min-w-[72px] text-signal hover:text-info"
                  style={{ borderColor: 'var(--color-signal)' }}
                  onClick={() => close(false)}
                >
                  {options?.cancelText || '取消'}
                </Button>
                <Button className="min-w-[72px]" variant="primary" onClick={() => close(true)} autoFocus>
                  {options?.confirmText || '确认'}
                </Button>
              </div>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </ConfirmContext.Provider>
  )
}

export function useConfirm() {
  return useContext(ConfirmContext)
}

/* ------------------------------------------------------------------ */
/* Dropdown actions                                                    */
/* ------------------------------------------------------------------ */
export function ActionMenu({
  items,
  label = '更多操作',
  triggerText,
  trigger,
}: {
  items: Array<{ label: string; onSelect?: () => void; danger?: boolean; disabled?: boolean; icon?: ReactNode }>
  label?: string
  triggerText?: string
  trigger?: ReactNode
}) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        {trigger ?? (triggerText ? (
          <button className="text-[14px] text-signal transition-colors hover:brightness-110">{triggerText}</button>
        ) : (
          <button
            aria-label={label}
            className="inline-flex h-7 w-7 items-center justify-center rounded text-ink-3 transition-colors hover:bg-hover hover:text-ink"
          >
            <MoreHorizontal size={15} />
          </button>
        ))}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={4}
          className="z-[75] min-w-[104px] rounded border border-line bg-paper-2 py-1 shadow-[0_10px_30px_rgba(16,24,40,0.16)]"
        >
          {items.map((item) => (
            <DropdownMenu.Item
              key={item.label}
              disabled={item.disabled}
              onSelect={item.onSelect}
              className={cn(
                'flex cursor-pointer select-none items-center gap-2 px-3 py-2 text-[14px] text-ink outline-none transition-colors data-[highlighted]:bg-hover data-[highlighted]:text-ink data-[disabled]:opacity-35',
                item.danger && 'text-danger data-[highlighted]:bg-danger-bg data-[highlighted]:text-danger',
              )}
            >
              {item.icon}
              {item.label}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}

/* ------------------------------------------------------------------ */
/* Tabs (controlled, pill-less)                                        */
/* ------------------------------------------------------------------ */
export function TabStrip<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: Array<{ value: T; label: string; count?: number }>
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div className="tab-strip">
      {tabs.map((tab) => (
        <button
          key={tab.value}
          type="button"
          className={cn('tab', value === tab.value && 'active')}
          onClick={() => onChange(tab.value)}
        >
          {tab.label}
          {tab.count !== undefined && <span className="ml-1.5 text-[12px] text-mute">{tab.count}</span>}
        </button>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Feedback                                                            */
/* ------------------------------------------------------------------ */
export function Spinner({ size = 16 }: { size?: number }) {
  return <Loader2 size={size} className="animate-spin text-ink-3" />
}

export function LoadingBlock({ label = '载入中', rows = 3 }: { label?: string; rows?: number }) {
  return (
    <div className="space-y-2 py-2">
      <div className="flex items-center gap-2 text-[12px] tracking-widest text-mute">
        <Spinner size={12} /> {label}
      </div>
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          className="h-7 animate-pulse bg-line/50"
          style={{ width: `${92 - index * 9}%`, animationDelay: `${index * 90}ms` }}
        />
      ))}
    </div>
  )
}

export function EmptyState({
  title = '暂无数据',
  description,
  action,
  icon,
}: {
  title?: string
  description?: string
  action?: ReactNode
  icon?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
      <div className="mb-1 flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-paper-2 text-mute">
        {icon || <Inbox size={20} strokeWidth={1.2} />}
      </div>
      <div className="text-[14px] font-medium text-ink">{title}</div>
      {description && <div className="max-w-sm text-[14px] leading-relaxed text-mute">{description}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

export function InlineError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex items-start gap-2.5 rounded border border-danger/35 bg-danger-bg px-3 py-2.5">
      <XCircle size={14} className="mt-0.5 flex-none text-danger" />
      <div className="min-w-0 flex-1">
        <div className="text-[14px] text-ink">{message}</div>
      </div>
      {onRetry && (
        <button onClick={onRetry} className="text-[14px] text-danger hover:underline">
          重试
        </button>
      )}
    </div>
  )
}

export function ToastHost() {
  const items = useToastStore((state) => state.items)
  const dismiss = useToastStore((state) => state.dismiss)
  const renderToast = (item: (typeof items)[number]) => {
    // 与厂商 notification 一致：错误只展示后端 msg，不再用「删除失败」当主标题。
    const hasErrorDetail = item.kind === 'error' && !!item.description
    const message = hasErrorDetail ? item.description! : item.title
    const detail = hasErrorDetail ? undefined : item.description
    const Icon =
      item.kind === 'success' ? CheckCircle2 : item.kind === 'error' ? XCircle : item.kind === 'warn' ? AlertTriangle : Info
    const iconTone =
      item.kind === 'success'
        ? 'text-ok'
        : item.kind === 'error'
          ? 'text-danger'
          : item.kind === 'warn'
            ? 'text-warn'
            : 'text-info'
    return (
      <div
        key={item.id}
        className="toast-item pointer-events-auto relative flex w-full items-start gap-3 border border-transparent bg-paper-2 py-4 pl-6 pr-12 shadow-[0_3px_6px_-4px_rgba(0,0,0,0.12),0_6px_16px_rgba(0,0,0,0.08),0_9px_28px_8px_rgba(0,0,0,0.05)]"
      >
        <Icon size={22} strokeWidth={1.8} className={cn('mt-0.5 flex-none', iconTone)} />
        <div className="min-w-0 flex-1">
          <div className="text-[16px] leading-6 text-ink">{message}</div>
          {detail && (
            <div className="mt-1 break-words text-[14px] leading-[22px] text-ink-3">{detail}</div>
          )}
        </div>
        <button
          onClick={() => dismiss(item.id)}
          aria-label="关闭"
          className="absolute right-3 top-2.5 inline-flex h-6 w-6 items-center justify-center text-ink-3 transition-colors hover:text-ink"
        >
          <X size={14} />
        </button>
      </div>
    )
  }
  const topItems = items.filter((item) => item.position !== 'center')
  const centerItems = items.filter((item) => item.position === 'center')
  return (
    <>
      {topItems.length > 0 && (
        <div className="pointer-events-none fixed right-6 top-6 z-[90] flex w-[384px] max-w-[calc(100vw-32px)] flex-col gap-4">
          {topItems.map(renderToast)}
        </div>
      )}
      {centerItems.length > 0 && (
        <div className="pointer-events-none fixed inset-0 z-[90] flex items-center justify-center px-4">
          <div className="flex w-[384px] max-w-[calc(100vw-32px)] flex-col gap-4">
            {centerItems.map(renderToast)}
          </div>
        </div>
      )}
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Misc                                                                */
/* ------------------------------------------------------------------ */
export function SelectChevron() {
  return <ChevronDown size={12} />
}

export function CopyText({ value, label }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false)
  const id = useId()
  return (
    <button
      key={id}
      className="group inline-flex items-center gap-1.5 font-mono text-[12px] text-ink-3 transition-colors hover:text-signal"
      onClick={async (event) => {
        event.stopPropagation()
        try {
          await navigator.clipboard.writeText(value)
          setCopied(true)
          window.setTimeout(() => setCopied(false), 1200)
        } catch {
          /* ignore */
        }
      }}
      title={label || '复制'}
    >
      {value}
      {copied ? <Check size={11} className="text-ok" /> : <span className="text-[12px] opacity-0 group-hover:opacity-60">COPY</span>}
    </button>
  )
}
