/**
 * 厂商页面取证脚本（浏览器端执行）。
 * 用法：Chrome DevTools MCP evaluate_script，format=function，sourcePath 指向本文件，
 * 输出通过 filePath 保存为 docs/vendor/evidence/metrics/<page-id>.json。
 * 只读取 DOM 与计算样式，不修改页面。
 */
() => {
  const round = (n) => Math.round(n * 10) / 10
  const rectOf = (el) => {
    const r = el.getBoundingClientRect()
    return { x: round(r.x), y: round(r.y), width: round(r.width), height: round(r.height) }
  }
  const styleOf = (el) => {
    const s = getComputedStyle(el)
    return {
      textAlign: s.textAlign,
      position: s.position,
      zIndex: s.zIndex,
      backgroundColor: s.backgroundColor,
      color: s.color,
      fontSize: s.fontSize,
      fontWeight: s.fontWeight,
      fontFamily: s.fontFamily,
      borderColor: s.borderBottomColor,
    }
  }
  const clean = (text, max = 160) => (text || '').replace(/\s+/g, ' ').trim().slice(0, max)

  const isVisible = (el) => {
    const r = el.getBoundingClientRect()
    const s = getComputedStyle(el)
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'
  }

  const tables = [...document.querySelectorAll('table')].filter(isVisible).map((table, tableIndex) => {
    const ths = [...table.querySelectorAll('thead th')]
    const header = ths.map((th) => ({
      text: clean(th.innerText, 40),
      ...rectOf(th),
      ...styleOf(th),
    }))
    const rows = [...table.querySelectorAll('tbody tr')].filter(isVisible).slice(0, 6).map((tr) =>
      [...tr.querySelectorAll('td')].map((td) => clean(td.innerText, 120)),
    )
    const scroller = table.closest('.ant-table-body, .ant-table-content, .table-scroll, [class*="scroll"]')
    return {
      index: tableIndex,
      className: table.className,
      header,
      headerHeight: header[0] ? header[0].height : 0,
      rowHeight: rows.length
        ? round(
            [...table.querySelectorAll('tbody tr')].filter(isVisible)[0].getBoundingClientRect().height,
          )
        : 0,
      scroll: scroller
        ? {
            className: scroller.className,
            scrollWidth: scroller.scrollWidth,
            clientWidth: scroller.clientWidth,
          }
        : null,
      sampleRows: rows,
      rowCount: [...table.querySelectorAll('tbody tr')].filter(isVisible).length,
    }
  })

  const buttons = [...document.querySelectorAll('button, .ant-btn, [role="button"]')]
    .filter(isVisible)
    .map((el) => ({
      text: clean(el.innerText, 40),
      disabled: Boolean(el.disabled) || el.getAttribute('aria-disabled') === 'true',
      className: el.className,
      ...rectOf(el),
    }))
    .filter((item) => item.text)

  const inputs = [...document.querySelectorAll('input, textarea, .ant-select-selector')]
    .filter(isVisible)
    .map((el) => ({
      tag: el.tagName,
      type: el.getAttribute('type') || '',
      placeholder: el.getAttribute('placeholder') || '',
      className: el.className,
      ...rectOf(el),
    }))

  const menu = [...document.querySelectorAll('aside a, .ant-menu-item, nav a, [class*="menu"] a')]
    .filter(isVisible)
    .map((el) => clean(el.innerText, 40))
    .filter(Boolean)

  const modals = [...document.querySelectorAll('.ant-modal, [role="dialog"]')]
    .filter(isVisible)
    .map((modal) => ({
      className: modal.className,
      ...rectOf(modal),
      title: clean(modal.querySelector('.ant-modal-title, [class*="title"]')?.innerText, 60),
      texts: [...modal.querySelectorAll('label, .ant-form-item-label, button')]
        .filter(isVisible)
        .map((el) => clean(el.innerText, 40))
        .filter(Boolean)
        .slice(0, 60),
      inputs: [...modal.querySelectorAll('input, textarea, .ant-select-selector')]
        .filter(isVisible)
        .map((el) => ({
          tag: el.tagName,
          placeholder: el.getAttribute('placeholder') || '',
          className: el.className,
          ...rectOf(el),
        })),
    }))

  return {
    url: location.href,
    route: location.pathname,
    title: document.title,
    capturedAt: new Date().toISOString(),
    viewport: { width: window.innerWidth, height: window.innerHeight },
    heading: clean(
      document.querySelector('main h1, [class*="pageTitle"], [class*="header"] h1')?.innerText ||
        document
          .querySelectorAll('h1, h2, h3')
          .values()
          .next().value?.innerText,
      80,
    ),
    menu: Array.from(new Set(menu)),
    tables,
    buttons,
    inputs,
    modals,
    canvases: [...document.querySelectorAll('canvas')].filter(isVisible).map((el) => rectOf(el)),
    textBlocks: [...document.querySelectorAll('main, [class*="content"], [class*="card"]')]
      .filter(isVisible)
      .slice(0, 12)
      .map((el) => clean(el.innerText, 300)),
  }
}
