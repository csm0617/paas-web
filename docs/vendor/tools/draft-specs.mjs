#!/usr/bin/env node
/**
 * 从 evidence/metrics 生成页面规格草稿（供子代理补全 dialogs / api / permissions）。
 * 用法：node docs/vendor/tools/draft-specs.mjs [page-id ...]
 * 已存在的页面文件默认不覆盖，除非传 --force。
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const force = args.includes('--force')
const only = args.filter((arg) => !arg.startsWith('--'))
const manifest = JSON.parse(readFileSync(join(ROOT, 'manifest.json'), 'utf8'))

const moduleNames = {
  '01-global': '全局概览',
  '02-registry': '镜像管理',
  '03-software': '应用管理',
  '04-network': '网络管理',
  '05-storage': '存储管理',
  '06-licensing': '授权管理',
  '07-access': '权限管理',
  '08-operations': '运维管理',
  '09-database': '数据库管理',
}

function fixedOf(column, tableLeft) {
  if (column.position !== 'sticky') return 'none'
  return column.x - tableLeft < 320 ? 'left' : 'right'
}

function rendererOf(title) {
  if (title.includes('更新时间') || title.includes('时间') || title.includes('日期')) return 'dateTime'
  if (title.includes('禁用') || title.includes('启用')) return 'switch'
  if (title === '操作') return 'buttonGroup'
  if (title.includes('关联') || title.includes('标签')) return 'tagList'
  if (title.includes('状态')) return 'statusDot'
  if (title.includes('进度') || title.includes('使用率')) return 'progress'
  if (title.includes('数量') || title.includes('序号') || title.includes('个数')) return 'number'
  return 'text'
}

function buildDraft(entry) {
  const metricsPath = join(ROOT, 'evidence', 'metrics', `${entry.id}.json`)
  if (!existsSync(metricsPath)) return null
  const metrics = JSON.parse(readFileSync(metricsPath, 'utf8'))
  const headerTable = metrics.tables.find((table) => Array.isArray(table.header) && table.header.length > 0)
  const bodyTable = metrics.tables.find((table) => table.rowCount > 0)
  const tableLeft = headerTable?.header?.[0]?.x ?? 0
  const firstTableY = headerTable?.header?.[0]?.y ?? 0

  const columns = (headerTable?.header ?? [])
    .filter((column) => column.text && column.width > 10)
    .map((column, index) => ({
      key: `${index}-${column.text}`,
      title: column.text,
      width: column.width,
      align: column.align || 'left',
      fixed: fixedOf(column, tableLeft),
      renderer: rendererOf(column.text),
      format: column.text.includes('时间') ? 'YYYY-MM-DD HH:mm:ss' : '',
    }))

  const selectable = Boolean(headerTable?.header?.[0] && !headerTable.header[0].text && headerTable.header[0].width <= 40)
  const buttonList = metrics.buttons
    .filter((button) => button.y < (firstTableY || 240) - 6)
    .filter((button) => button.text && !['确定', '取消', '关闭'].includes(button.text.replace(/\s/g, '')))
  const toolbar = []
  const seen = new Set()
  for (const button of buttonList) {
    const text = button.text.trim()
    if (seen.has(text)) continue
    seen.add(text)
    toolbar.push({
      id: `btn-${toolbar.length + 1}`,
      label: text,
      kind: 'button',
      icon: '',
      enabledWhen: button.disabled ? 'false（当前置灰）' : '始终可用',
      visibleWhen: '始终可见',
      action: 'TODO：点击行为与目标弹窗',
    })
  }
  for (const input of metrics.inputs.filter((input) => input.placeholder && input.y < (firstTableY || 240))) {
    toolbar.unshift({
      id: 'search',
      label: input.placeholder,
      kind: 'search',
      icon: 'search',
      enabledWhen: '始终可用',
      visibleWhen: '始终可见',
      action: '按关键字过滤列表（或请求参数 keyword）',
    })
  }

  const actionButtons = metrics.buttons.filter(
    (button) =>
      button.y > (firstTableY || 200) &&
      button.x >= (metrics.viewport?.width ?? 1440) - 260 &&
      button.text &&
      button.text.length <= 8,
  )
  const rowActions = []
  const actionSeen = new Set()
  for (const button of actionButtons) {
    const text = button.text.replace(/\s/g, '')
    if (actionSeen.has(text)) continue
    actionSeen.add(text)
    rowActions.push({
      id: `action-${rowActions.length + 1}`,
      label: text,
      visibleWhen: '始终可见',
      enabledWhen: button.disabled ? 'false（当前置灰）' : '始终可用',
      action: 'TODO：点击行为',
    })
  }

  const dialogs = metrics.modals
    .filter((modal) => modal.title && modal.title !== '提示')
    .map((modal, index) => ({
      id: `dialog-${index + 1}`,
      title: modal.title,
      width: Math.round(modal.width) || 450,
      titleAlign: 'center',
      headerStyle: '',
      fields: (modal.labels.length ? modal.labels : []).map((label, fieldIndex) => ({
        key: `field-${fieldIndex + 1}`,
        label: label.replace(/[：:]\s*$/, ''),
        type: 'input',
        required: false,
        default: '',
        placeholder: '',
        optionsSource: '',
        validation: '',
        disabledWhen: '',
      })),
      submit: {
        method: 'POST',
        path: 'TODO',
        body: 'TODO',
        successToast: 'TODO',
        refreshAfter: 'TODO',
      },
      evidence: '',
    }))

  const safe = (text) => (text || '').replace(/\s+/g, ' ').trim()
  return {
    meta: {
      id: entry.id,
      module: entry.module,
      route: entry.route,
      title: entry.title,
      entry: `侧边菜单：${moduleNames[entry.module] || entry.module} / ${entry.title}`,
      status: 'partial',
      breadcrumb: [moduleNames[entry.module] || entry.module, entry.title],
    },
    permissions: {
      visibleRoles: entry.roles,
      rules: [],
    },
    layout: {
      regions: [
        { id: 'toolbar', description: '页面顶部工具栏：搜索与操作按钮', position: 'top' },
        ...(headerTable
          ? [{ id: 'table', description: '数据表格（含固定列与分页）', position: 'center', height: '' }]
          : [{ id: 'content', description: '页面主体内容（非表格）', position: 'center', height: '' }]),
      ],
      pagePadding: '16px 24px',
      notes: `视口 ${metrics.viewport?.width}×${metrics.viewport?.height}；自动生成草稿，需补全布局细节。`,
    },
    toolbar,
    tables: headerTable
      ? [
          {
            id: 'main',
            selectable,
            pageSize: 10,
            rowHeight: bodyTable?.rowHeight ?? 0,
            headerHeight: headerTable.headerHeight ?? 30,
            emptyText: '暂无数据',
            pagination: metrics.pagination || '当前第 1 / 1 页',
            columns,
          },
        ]
      : [],
    rowActions,
    dialogs,
    states: {
      loading: '表格显示加载骨架/加载动画',
      empty: '无数据时展示「暂无数据」空态',
      error: '接口失败时提示错误信息，保留当前筛选条件',
      disabled: '按钮置灰且不可点击；禁用用户行显示禁用开关',
    },
    api: [],
    evidence: {
      screenshot: `evidence/screenshots/${entry.id}.png`,
      metrics: `evidence/metrics/${entry.id}.json`,
      capturedAt: metrics.capturedAt,
      sourceUrl: metrics.url,
      additional: [],
    },
    knownDeltas: [],
    notes: [`页面标题：${safe(metrics.title)}`, '由 metrics 自动生成草稿：dialogs / api / permissions 需补全后改为 documented。'],
  }
}

mkdirSync(join(ROOT, 'pages'), { recursive: true })
let created = 0
for (const entry of manifest.pages) {
  if (only.length && !only.includes(entry.id)) continue
  const target = join(ROOT, entry.spec)
  if (existsSync(target) && !force) continue
  const draft = buildDraft(entry)
  if (!draft) {
    console.warn(`SKIP ${entry.id}：缺少 metrics`)
    continue
  }
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, `${JSON.stringify(draft, null, 2)}\n`)
  created += 1
  console.log(`WROTE ${entry.spec}`)
}
console.log(`\n生成 ${created} 个页面草稿`)
