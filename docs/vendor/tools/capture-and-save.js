/**
 * 取证并落盘：在厂商页面执行，采集 DOM 计算样式后 POST 到本机 7777 写入 evidence/metrics。
 * 用法（Playwright MCP）：playwright_evaluate 的 script 直接传入本文件全部内容。
 * 前置：node docs/vendor/tools/save-server.mjs 7777 已启动。
 */
(async () => {
  const routeMap = {
    '/global/system-overview': 'global-system-overview',
    '/global/host-service': 'global-host-service',
    '/global/cockpit': 'global-cockpit',
    '/mirror/build': 'registry-build',
    '/mirror/group': 'registry-group',
    '/mirror/record': 'registry-record',
    '/software/overview': 'software-overview',
    '/software/application/config': 'software-app-config',
    '/software/application/service': 'software-app-service',
    '/software/application/base-service': 'software-app-base-service',
    '/software/application/service-pod': 'software-app-pod',
    '/software/application/service-config': 'software-app-service-config',
    '/software/application/service-startup': 'software-app-startup',
    '/software/application/autoscale': 'software-app-autoscale',
    '/software/workloads': 'software-workloads',
    '/operate/home': 'software-hall',
    '/netmanager/netservice': 'network-netservice',
    '/netmanager/vipmanage': 'network-vip',
    '/storage/localstorage': 'storage-local',
    '/storage/persistent-volume': 'storage-pv',
    '/storage/persistent-volume-claim': 'storage-pvc',
    '/auth-manager': 'licensing-service-auth',
    '/usermanage/account': 'access-users',
    '/usermanage/role': 'access-roles',
    '/usermanage/subrole': 'access-subroles',
    '/usermanage/log': 'access-audit',
    '/ops/status-monitor': 'ops-monitor',
    '/ops/status-monitor/resources': 'ops-monitor-resources',
    '/ops/status-monitor/labels': 'ops-monitor-labels',
    '/ops/status-monitor/sys-service-manage': 'ops-monitor-sys-service',
    '/ops/base-service': 'ops-base-service',
    '/ops/Backup-sync/backup': 'ops-backup',
    '/ops/Backup-sync/sync': 'ops-sync',
    '/ops/alert-setting/resource': 'ops-alert-resource',
    '/ops/alert-setting/log': 'ops-alert-log',
    '/ops/alert-record/resource': 'ops-alert-record-resource',
    '/ops/alert-record/log': 'ops-alert-record-log',
    '/ops/whitelist': 'ops-whitelist',
    '/map-setting/data/dataType/map': 'ops-map',
    '/database-setting/database-info': 'database-info',
    '/database-setting/user-info': 'database-users',
    '/database-setting/sql-log': 'database-sql-log',
    '/database-setting/table-size': 'database-table-size',
  }

  const route = location.pathname.replace(/^\/gaop/, '')
  // 支持弹窗取证：执行前设置 window.__CAPTURE_NAME__ = '<page-id>-dialog-xxx'
  const name =
    window.__CAPTURE_NAME__ || routeMap[route] || route.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')
  const round = (n) => Math.round(n * 10) / 10
  const rectOf = (el) => {
    const r = el.getBoundingClientRect()
    return { x: round(r.x), y: round(r.y), width: round(r.width), height: round(r.height) }
  }
  const clean = (text, max = 200) => (text || '').replace(/\s+/g, ' ').trim().slice(0, max)
  const visible = (el) => {
    const r = el.getBoundingClientRect()
    const s = getComputedStyle(el)
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'
  }
  const styleOf = (el) => {
    const s = getComputedStyle(el)
    return {
      align: s.textAlign,
      position: s.position,
      zIndex: s.zIndex,
      bg: s.backgroundColor,
      color: s.color,
      fontSize: s.fontSize,
      fontWeight: s.fontWeight,
    }
  }

  const tables = [...document.querySelectorAll('table')].filter(visible).map((table, index) => {
    const ths = [...table.querySelectorAll('thead th')].filter(visible)
    const header = ths.map((th) => ({ text: clean(th.innerText, 40), ...rectOf(th), ...styleOf(th) }))
    const allRows = [...table.querySelectorAll('tbody tr')].filter(visible)
    const rowHeights = allRows
      .slice(0, 8)
      .map((row) => round(row.getBoundingClientRect().height))
      .filter((height) => height > 2)
    const scroller = table.closest('.ant-table-body, .ant-table-content, .table-scroll, [class*="table-scroll"]')
    return {
      index,
      header,
      headerHeight: header[0]?.height ?? 0,
      rowHeight: rowHeights.length ? Math.max(...rowHeights) : 0,
      rowCount: allRows.length,
      scroll: scroller
        ? { className: scroller.className, scrollWidth: scroller.scrollWidth, clientWidth: scroller.clientWidth }
        : null,
      sampleRows: allRows.slice(0, 5).map((tr) => [...tr.querySelectorAll('td')].map((td) => clean(td.innerText, 120))),
    }
  })

  const allButtons = [...document.querySelectorAll('button, .ant-btn, [role="button"]')].filter(visible)
  const buttons = allButtons
    .map((el) => ({
      text: clean(el.innerText, 40),
      disabled: Boolean(el.disabled) || el.getAttribute('aria-disabled') === 'true',
      ...rectOf(el),
      ...styleOf(el),
    }))
    .filter((item) => item.text)

  const inputs = [...document.querySelectorAll('input, textarea, .ant-select-selector')]
    .filter(visible)
    .map((el) => ({
      tag: el.tagName,
      type: el.getAttribute('type') || '',
      placeholder: el.getAttribute('placeholder') || '',
      value: el.value !== undefined ? String(el.value).slice(0, 60) : '',
      ...rectOf(el),
    }))

  const tabs = [...document.querySelectorAll('.ant-tabs-tab, [role="tab"]')]
    .filter(visible)
    .map((el) => ({ text: clean(el.innerText, 30), active: el.className.includes('active') || el.getAttribute('aria-selected') === 'true', ...rectOf(el) }))

  const modals = [...document.querySelectorAll('.ant-modal, [role="dialog"]')]
    .filter(visible)
    .map((modal) => ({
      title: clean(modal.querySelector('.ant-modal-title, [class*="title"]')?.innerText, 60),
      ...rectOf(modal),
      labels: [...modal.querySelectorAll('.ant-form-item-label, label')].filter(visible).map((el) => clean(el.innerText, 40)).filter(Boolean),
      buttons: [...modal.querySelectorAll('button')].filter(visible).map((el) => ({ text: clean(el.innerText, 20), ...rectOf(el) })).filter((b) => b.text),
      inputs: [...modal.querySelectorAll('input, textarea, .ant-select-selector')]
        .filter(visible)
        .map((el) => ({ tag: el.tagName, placeholder: el.getAttribute('placeholder') || '', ...rectOf(el) })),
    }))

  const menu = [...document.querySelectorAll('aside a, .ant-menu-item, nav a, header a')]
    .filter(visible)
    .map((el) => clean(el.innerText, 40))
    .filter(Boolean)

  const data = {
    url: location.href,
    route,
    pageId: name,
    title: document.title,
    capturedAt: new Date().toISOString(),
    viewport: { width: window.innerWidth, height: window.innerHeight },
    menu: Array.from(new Set(menu)),
    tabs,
    tables,
    buttons,
    inputs,
    modals,
    canvases: [...document.querySelectorAll('canvas')].filter(visible).map(rectOf),
    pagination: clean(document.querySelector('.ant-pagination')?.innerText, 120),
    pageText: clean(document.querySelector('main')?.innerText || document.body.innerText, 1200),
  }

  const result = await fetch(`http://127.0.0.1:7777/save?name=${name}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(data),
  }).then((r) => r.text())

  return { pageId: name, route, result, tableCount: tables.length, buttonCount: buttons.length }
})()
