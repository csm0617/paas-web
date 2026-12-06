import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react'
import type { MouseEvent as ReactMouseEvent, ReactNode } from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/lib/utils'
import { EmptyState } from './ui'

export interface Column<T> {
  key: string
  header: ReactNode
  cell: (row: T, index: number) => ReactNode
  align?: 'left' | 'right' | 'center'
  headerAlign?: 'left' | 'right' | 'center'
  width?: number | string
  className?: string
  headerClassName?: string
  fixed?: 'left' | 'right'
  sortValue?: (row: T) => string | number
  /** 悬停提示：true 显示单元格文本，函数可返回自定义文案 */
  tooltip?: boolean | ((row: T) => string | undefined)
}

/** 单元格文本悬浮提示（DataTable 与手写表格共用） */
export function useCellTip() {
  const [cellTip, setCellTip] = useState<{ text: string; x: number; y: number } | null>(null)

  function handleCellTipOver(event: ReactMouseEvent<HTMLElement>) {
    const target = event.target as HTMLElement
    const cell = target.closest<HTMLElement>('td[data-cell-tip]')
    const node = cell ? (cell.querySelector<HTMLElement>('.truncate') ?? cell) : target.closest<HTMLElement>('.truncate')
    if (!node) {
      setCellTip(null)
      return
    }
    const custom = cell?.dataset.cellTipText
    const text = (custom || node.textContent || '').trim()
    if (!text) {
      setCellTip(null)
      return
    }
    // 已改用自定义浮层，移除原生 title 避免重复提示
    node.removeAttribute('title')
    const rect = node.getBoundingClientRect()
    setCellTip({ text, x: rect.left + rect.width / 2, y: rect.top })
  }

  function handleCellTipOut(event: ReactMouseEvent<HTMLElement>) {
    const node = (event.target as HTMLElement).closest<HTMLElement>('td[data-cell-tip], .truncate')
    if (!node) return
    const related = event.relatedTarget as Node | null
    if (related && node.contains(related)) return
    setCellTip(null)
  }

  const cellTipProps = {
    onMouseOver: handleCellTipOver,
    onMouseOut: handleCellTipOut,
    onMouseLeave: () => setCellTip(null),
    onClick: () => setCellTip(null),
  }

  const cellTipLayer =
    cellTip &&
    createPortal(
      <div
        className="pointer-events-none fixed z-[85] max-w-[260px] -translate-x-1/2 -translate-y-full"
        style={{ left: cellTip.x, top: cellTip.y - 8 }}
      >
        <div className="rounded-[2px] bg-paper px-2.5 py-2.5 text-center text-[12px] leading-[19px] text-ink shadow-[0_3px_6px_-4px_rgba(0,0,0,0.48),0_6px_16px_rgba(0,0,0,0.32),0_9px_28px_8px_rgba(0,0,0,0.2)]">
          {cellTip.text}
        </div>
        <span className="absolute left-1/2 top-full h-2 w-2 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-paper" />
      </div>,
      document.body,
    )

  return { cellTipProps, cellTipLayer, clearCellTip: () => setCellTip(null) }
}

interface DataTableProps<T> {
  columns: Array<Column<T>>
  rows: T[]
  rowKey: (row: T, index: number) => string
  loading?: boolean
  emptyTitle?: string
  emptyDescription?: string
  emptyAction?: ReactNode
  pageSize?: number
  selectable?: boolean
  selectedKeys?: string[]
  onSelectionChange?: (keys: string[]) => void
  onRowClick?: (row: T) => void
  dense?: boolean
  rowHeight?: number
  footer?: ReactNode
  className?: string
  hidePager?: boolean
  scrollBodyHeight?: string
  tableWidth?: number
  selectionWidth?: number
  selectionHeader?: ReactNode
  /** 厂商表格末尾的等宽空白占位列（用于像素级对齐列宽） */
  trailingSpacerWidth?: number
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading,
  emptyTitle = '暂无数据',
  emptyDescription,
  emptyAction,
  pageSize = 10,
  selectable,
  selectedKeys = [],
  onSelectionChange,
  onRowClick,
  dense,
  rowHeight,
  footer,
  className,
  hidePager,
  scrollBodyHeight,
  tableWidth,
  selectionWidth,
  selectionHeader,
  trailingSpacerWidth,
}: DataTableProps<T>) {
  const [page, setPage] = useState(1)
  const [sort, setSort] = useState<{ key: string; dir: 'asc' | 'desc' } | null>(null)
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const headRef = useRef<HTMLDivElement | null>(null)
  const pagerRef = useRef<HTMLDivElement | null>(null)
  const [autoBodyHeight, setAutoBodyHeight] = useState<string | undefined>(undefined)
  const [scrollbarGap, setScrollbarGap] = useState(0)
  // 与厂商一致：固定列阴影只在滚动方向仍有隐藏内容时显示
  const [pingLeft, setPingLeft] = useState(false)
  const [pingRight, setPingRight] = useState(false)
  const { cellTipProps, cellTipLayer, clearCellTip } = useCellTip()

  useEffect(() => {
    setPage(1)
  }, [rows.length])

  // scrollBodyHeight="auto"：按表格在视口中的位置计算剩余高度，保证只有表格自身滚动并铺满底部
  useEffect(() => {
    if (scrollBodyHeight !== 'auto') return
    const el = wrapRef.current
    if (!el) return
    const compute = () => {
      const top = el.getBoundingClientRect().top
      // 预留分页器实际高度与父级容器底部边框，使分页器贴合页面底部
      let borderBottom = 0
      let parent: HTMLElement | null = el.parentElement
      for (let depth = 0; depth < 4 && parent; depth += 1) {
        borderBottom += parseFloat(getComputedStyle(parent).borderBottomWidth) || 0
        parent = parent.parentElement
      }
      const pagerHeight = hidePager || rows.length === 0 ? 0 : (pagerRef.current?.offsetHeight ?? 56)
      const next = `${Math.max(240, Math.floor(window.innerHeight - top - pagerHeight - borderBottom))}px`
      setAutoBodyHeight((prev) => (prev === next ? prev : next))
    }
    compute()
    // 筛选栏、工具栏等上方内容异步渲染会改变表格位置，跟随父级容器尺寸重新计算
    const observer = new ResizeObserver(compute)
    let node: HTMLElement | null = el.parentElement
    for (let depth = 0; depth < 4 && node; depth += 1) {
      observer.observe(node)
      node = node.parentElement
    }
    if (pagerRef.current) observer.observe(pagerRef.current)
    window.addEventListener('resize', compute)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', compute)
    }
  }, [scrollBodyHeight, rows.length, hidePager])

  const sorted = useMemo(() => {
    if (!sort) return rows
    const column = columns.find((c) => c.key === sort.key)
    if (!column?.sortValue) return rows
    const list = [...rows]
    list.sort((a, b) => {
      const av = column.sortValue!(a)
      const bv = column.sortValue!(b)
      if (typeof av === 'number' && typeof bv === 'number') return sort.dir === 'asc' ? av - bv : bv - av
      return sort.dir === 'asc'
        ? String(av).localeCompare(String(bv), 'zh-CN')
        : String(bv).localeCompare(String(av), 'zh-CN')
    })
    return list
  }, [rows, sort, columns])

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize))
  const current = Math.min(page, totalPages)
  const pageRows = sorted.slice((current - 1) * pageSize, current * pageSize)
  const keysOnPage = pageRows.map(rowKey)
  const allSelected = keysOnPage.length > 0 && keysOnPage.every((key) => selectedKeys.includes(key))

  // 列宽布局：厂商表格默认按容器铺满（table-layout: fixed + 百分比）
  // 显式传入 tableWidth 时，该值作为最小宽度：窄屏横向滚动，宽屏仍拉满容器（与厂商一致）
  const layout = useMemo(() => {
    const selectColWidth = selectionWidth ?? 36
    const leftColumns = columns.filter((column) => column.fixed === 'left')
    const rightColumns = columns.filter((column) => column.fixed === 'right')
    const allNumeric = columns.length > 0 && columns.every((column) => typeof column.width === 'number')
    const totalWidth = columns.reduce(
      (sum, column) => sum + (typeof column.width === 'number' ? column.width : 0),
      selectable ? selectColWidth : 0,
    )
    const offsets: Record<string, number> = {}
    let acc = selectable ? selectColWidth : 0
    leftColumns.forEach((column) => {
      offsets[column.key] = acc
      acc += typeof column.width === 'number' ? column.width : 0
    })
    // 与厂商一致：列宽保持固定像素，表格总宽作为最小宽度
    // 窄屏时非固定列横向滚动，固定列保持不动；宽屏仍拉满容器
    const minWidth = tableWidth ?? (allNumeric ? totalWidth + (trailingSpacerWidth ?? 0) : undefined)
    return {
      offsets,
      enabled: leftColumns.length > 0,
      lastKey: leftColumns[leftColumns.length - 1]?.key,
      firstRightKey: rightColumns[0]?.key,
      fixedLayout: allNumeric,
      totalWidth,
      minWidth,
      widthOf: (width: number | string | undefined) => width,
      offsetOf: (key: string) => offsets[key] ?? 0,
      selectWidth: selectColWidth,
    }
  }, [columns, selectable, selectionWidth, tableWidth, trailingSpacerWidth])

  // 表头与表体分离时，表头要扣掉表体纵向滚动条占用的宽度，保证列宽一致
  useEffect(() => {
    if (!layout.fixedLayout) return
    const el = wrapRef.current
    if (!el) return
    const update = () => setScrollbarGap(Math.max(0, el.offsetWidth - el.clientWidth))
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    window.addEventListener('resize', update)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [layout.fixedLayout, rows.length, loading, scrollBodyHeight])

  // 固定列阴影显隐：滚动到最左/最右时对应阴影消失，与厂商 Ant Design 的 ping-left/ping-right 一致
  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const update = () => {
      const max = el.scrollWidth - el.clientWidth
      setPingLeft(el.scrollLeft > 0)
      setPingRight(max > 1 && el.scrollLeft < max - 1)
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    if (el.firstElementChild instanceof HTMLElement) observer.observe(el.firstElementChild)
    window.addEventListener('resize', update)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [layout.fixedLayout, layout.minWidth, rows.length])

  function handleScroll(el: HTMLDivElement) {
    if (headRef.current) headRef.current.scrollLeft = el.scrollLeft
    const max = el.scrollWidth - el.clientWidth
    setPingLeft(el.scrollLeft > 0)
    setPingRight(max > 1 && el.scrollLeft < max - 1)
    clearCellTip()
  }

  function toggleAll() {
    if (!onSelectionChange) return
    if (allSelected) {
      onSelectionChange(selectedKeys.filter((key) => !keysOnPage.includes(key)))
    } else {
      onSelectionChange(Array.from(new Set([...selectedKeys, ...keysOnPage])))
    }
  }

  function toggleOne(key: string) {
    if (!onSelectionChange) return
    onSelectionChange(
      selectedKeys.includes(key) ? selectedKeys.filter((item) => item !== key) : [...selectedKeys, key],
    )
  }

  const tableStyle = { width: '100%', minWidth: layout.minWidth }
  const isEmpty = !loading && rows.length === 0
  const bodyStyle = scrollBodyHeight
    ? scrollBodyHeight === 'auto'
      ? { height: autoBodyHeight }
      : { maxHeight: scrollBodyHeight }
    : undefined
  const emptyBlock = (
    <div className="flex h-full min-h-[180px] items-center justify-center">
      <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />
    </div>
  )

  const colgroup = (
    <colgroup>
      {selectable && <col style={{ width: layout.selectWidth }} />}
      {columns.map((column) => (
        <col key={column.key} style={{ width: layout.widthOf(column.width) }} />
      ))}
      {trailingSpacerWidth ? <col style={{ width: layout.widthOf(trailingSpacerWidth) }} /> : null}
    </colgroup>
  )

  const headerRow = (
    <tr>
      {selectable && (
        <th
          className={cn(layout.enabled && 'is-sticky-left')}
          style={{ width: layout.selectWidth, left: layout.enabled ? 0 : undefined }}
        >
          <div className="relative flex items-center justify-center">
            <input type="checkbox" className="check" checked={allSelected} onChange={toggleAll} aria-label="全选" />
            {selectionHeader ? (
              <span className="absolute left-1/2 top-1/2 ml-2.5 -translate-y-1/2 whitespace-nowrap">
                {selectionHeader}
              </span>
            ) : null}
          </div>
        </th>
      )}
      {columns.map((column) => (
        <th
          key={column.key}
          style={{
            width: layout.widthOf(column.width),
            ...(column.fixed === 'left' ? { left: layout.offsetOf(column.key) } : {}),
          }}
          className={cn(
            (column.headerAlign ?? column.align) === 'right' && 'text-right',
            (column.headerAlign ?? column.align) === 'center' && 'text-center',
            !column.headerAlign && !column.align && 'text-center',
            column.fixed === 'right' && 'is-sticky-right',
            column.fixed === 'right' && column.key === layout.firstRightKey && 'is-sticky-right-first',
            column.fixed === 'left' && 'is-sticky-left',
            column.fixed === 'left' && column.key === layout.lastKey && 'is-sticky-left-last',
            column.headerClassName,
          )}
        >
          {column.sortValue ? (
            <button
              className="inline-flex items-center gap-1 transition-colors hover:text-signal"
              onClick={() =>
                setSort((prev) =>
                  prev?.key === column.key
                    ? prev.dir === 'asc'
                      ? { key: column.key, dir: 'desc' }
                      : null
                    : { key: column.key, dir: 'asc' },
                )
              }
            >
              {column.header}
              {sort?.key === column.key ? (
                sort.dir === 'asc' ? (
                  <ArrowUp size={9} />
                ) : (
                  <ArrowDown size={9} />
                )
              ) : null}
            </button>
          ) : (
            column.header
          )}
        </th>
      ))}
      {trailingSpacerWidth ? <th className="p-0" style={{ width: layout.widthOf(trailingSpacerWidth) }} /> : null}
    </tr>
  )

  const bodyRows = (
    <>
      {loading &&
        Array.from({ length: Math.min(pageSize, 6) }).map((_, index) => (
          <tr key={`sk-${index}`}>
            {selectable && (
              <td
                className={cn('text-center', layout.enabled && 'is-sticky-left')}
                style={layout.enabled ? { left: 0 } : undefined}
              />
            )}
            {columns.map((column) => (
              <td
                key={column.key}
                className={cn(
                  column.fixed === 'left' && 'is-sticky-left',
                  column.fixed === 'left' && column.key === layout.lastKey && 'is-sticky-left-last',
                )}
                style={column.fixed === 'left' ? { left: layout.offsetOf(column.key) } : undefined}
              >
                <div
                  className="h-3 animate-pulse bg-fill"
                  style={{ width: `${45 + ((index * 13 + column.key.length * 7) % 45)}%` }}
                />
              </td>
            ))}
            {trailingSpacerWidth ? <td className="p-0" /> : null}
          </tr>
        ))}
      {!loading &&
        pageRows.map((row, index) => {
          const key = rowKey(row, index)
          const selected = selectedKeys.includes(key)
          return (
            <tr
              key={key}
              onClick={() => onRowClick?.(row)}
              style={rowHeight ? { height: rowHeight } : undefined}
              className={cn(onRowClick && 'cursor-pointer', selected && 'bg-active')}
            >
              {selectable && (
                <td
                  className={cn('text-center', layout.enabled && 'is-sticky-left')}
                  style={layout.enabled ? { left: 0 } : undefined}
                  onClick={(event) => event.stopPropagation()}
                >
                  <input
                    type="checkbox"
                    className="check"
                    checked={selected}
                    onChange={() => toggleOne(key)}
                    aria-label={`选择 ${key}`}
                  />
                </td>
              )}
              {columns.map((column) => {
                const customTip = typeof column.tooltip === 'function' ? column.tooltip(row) : undefined
                return (
                  <td
                    key={column.key}
                    data-cell-tip={column.tooltip ? '' : undefined}
                    data-cell-tip-text={customTip || undefined}
                    className={cn(
                      column.align === 'right' && 'text-right',
                      column.align === 'center' && 'text-center',
                      !column.align && 'text-center',
                      dense && 'py-2',
                      column.fixed === 'right' && 'is-sticky-right',
                      column.fixed === 'right' && column.key === layout.firstRightKey && 'is-sticky-right-first',
                      column.fixed === 'left' && 'is-sticky-left',
                      column.fixed === 'left' && column.key === layout.lastKey && 'is-sticky-left-last',
                      column.className,
                    )}
                    style={column.fixed === 'left' ? { left: layout.offsetOf(column.key) } : undefined}
                  >
                    {column.cell(row, (current - 1) * pageSize + index)}
                  </td>
                )
              })}
              {trailingSpacerWidth ? <td className="p-0" /> : null}
            </tr>
          )
        })}
    </>
  )

  return (
    <div
      className={cn('w-full', className, pingLeft && 'is-ping-left', pingRight && 'is-ping-right')}
      {...cellTipProps}
    >
      {cellTipLayer}
      {layout.fixedLayout ? (
        <>
          {/* 表头与表体分离：表头不参与纵向滚动，彻底避免 sticky 抖动 */}
          <div
            ref={headRef}
            className="table-head"
            style={{ width: scrollbarGap > 0 ? `calc(100% - ${scrollbarGap}px)` : '100%' }}
          >
            <table className="data-table is-fixed-layout" style={tableStyle}>
              {colgroup}
              <thead>{headerRow}</thead>
            </table>
          </div>
          <div
            ref={wrapRef}
            className="table-scroll"
            style={bodyStyle}
            onScroll={(event) => handleScroll(event.currentTarget)}
          >
            {isEmpty ? (
              emptyBlock
            ) : (
              <table className="data-table is-fixed-layout" style={tableStyle}>
                {colgroup}
                <tbody>{bodyRows}</tbody>
              </table>
            )}
          </div>
        </>
      ) : (
        <div ref={wrapRef} className="table-scroll" style={bodyStyle} onScroll={(event) => handleScroll(event.currentTarget)}>
          {isEmpty ? (
            emptyBlock
          ) : (
            <table className="data-table" style={tableStyle}>
              {colgroup}
              <thead>{headerRow}</thead>
              <tbody>{bodyRows}</tbody>
            </table>
          )}
        </div>
      )}

      {footer}

      {!hidePager && rows.length > 0 && (
        <div ref={pagerRef} className="flex items-center justify-end gap-4 border-t border-line px-4 py-3">
          <div className="flex flex-none items-center gap-2">
            {totalPages > 1 && (
              <div className="flex items-center gap-0.5">
                <button
                  className="inline-flex h-6 w-6 items-center justify-center text-ink-3 transition-colors hover:text-ink disabled:opacity-30 disabled:hover:text-ink-3"
                  disabled={current <= 1}
                  onClick={() => setPage(1)}
                  aria-label="首页"
                >
                  <ChevronsLeft size={14} />
                </button>
                <button
                  className="inline-flex h-6 w-6 items-center justify-center text-ink-3 transition-colors hover:text-ink disabled:opacity-30 disabled:hover:text-ink-3"
                  disabled={current <= 1}
                  onClick={() => setPage(current - 1)}
                  aria-label="上一页"
                >
                  <ChevronLeft size={14} />
                </button>
              </div>
            )}
            <span className="text-[14px] text-ink-3">
              当前第 {current} / {totalPages} 页
              {selectedKeys.length > 0 && ` · 已选 ${selectedKeys.length}`}
            </span>
            {totalPages > 1 && (
              <div className="flex items-center gap-0.5">
                <button
                  className="inline-flex h-6 w-6 items-center justify-center text-ink-3 transition-colors hover:text-ink disabled:opacity-30 disabled:hover:text-ink-3"
                  disabled={current >= totalPages}
                  onClick={() => setPage(current + 1)}
                  aria-label="下一页"
                >
                  <ChevronRight size={14} />
                </button>
                <button
                  className="inline-flex h-6 w-6 items-center justify-center text-ink-3 transition-colors hover:text-ink disabled:opacity-30 disabled:hover:text-ink-3"
                  disabled={current >= totalPages}
                  onClick={() => setPage(totalPages)}
                  aria-label="末页"
                >
                  <ChevronsRight size={14} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
