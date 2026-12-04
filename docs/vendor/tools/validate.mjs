#!/usr/bin/env node
/**
 * 厂商复刻文档校验器（无依赖）。
 * 用法：
 *   node docs/vendor/tools/validate.mjs            # 严格模式，最终验收
 *   node docs/vendor/tools/validate.mjs --lenient  # 开发中，只校验已存在的页面
 */
import { readFileSync, existsSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const lenient = process.argv.includes('--lenient')
const errors = []
const warnings = []

const alignEnum = ['left', 'center', 'right']
const fixedEnum = ['none', 'left', 'right']
const rendererEnum = [
  'text',
  'tag',
  'tagList',
  'switch',
  'link',
  'buttonGroup',
  'statusDot',
  'progress',
  'code',
  'dateTime',
  'number',
  'image',
  'json',
  'custom',
]
const fieldTypeEnum = [
  'input',
  'password',
  'textarea',
  'select',
  'multiSelect',
  'number',
  'switch',
  'file',
  'checkbox',
  'radio',
  'date',
  'image',
]
const methodEnum = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH']
const moduleEnum = [
  '01-global',
  '02-registry',
  '03-software',
  '04-network',
  '05-storage',
  '06-licensing',
  '07-access',
  '08-operations',
  '09-database',
]

function readJson(path, label) {
  if (!existsSync(path)) {
    errors.push(`${label} 不存在：${path}`)
    return null
  }
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch (error) {
    errors.push(`${label} JSON 解析失败：${path}（${error.message}）`)
    return null
  }
}

function requireFile(relPath, label) {
  const full = join(ROOT, relPath)
  if (!existsSync(full) || statSync(full).size === 0) {
    errors.push(`${label} 缺失或为空：${relPath}`)
    return false
  }
  return true
}

function isString(value, min = 1) {
  return typeof value === 'string' && value.trim().length >= min
}

function isArray(value) {
  return Array.isArray(value)
}

function checkPage(page, manifestPage) {
  const label = `页面 ${manifestPage.id}`
  if (!page || typeof page !== 'object') {
    errors.push(`${label} 规格不是对象`)
    return
  }
  const meta = page.meta
  if (!meta) {
    errors.push(`${label} 缺少 meta`)
  } else {
    if (meta.id !== manifestPage.id) errors.push(`${label} meta.id 与 manifest 不一致：${meta.id}`)
    if (!moduleEnum.includes(meta.module)) errors.push(`${label} meta.module 非法：${meta.module}`)
    if (meta.module !== manifestPage.module) errors.push(`${label} meta.module 与 manifest 不一致`)
    if (!isString(meta.route) || !meta.route.startsWith('/')) errors.push(`${label} meta.route 非法`)
    if (meta.route.toLowerCase() !== manifestPage.route.toLowerCase())
      errors.push(`${label} meta.route 与 manifest 不一致：${meta.route}`)
    if (!isString(meta.title)) errors.push(`${label} meta.title 为空`)
    if (!isString(meta.entry)) errors.push(`${label} meta.entry 为空`)
    if (!['documented', 'partial', 'blocked'].includes(meta.status))
      errors.push(`${label} meta.status 非法：${meta.status}`)
    if (!isArray(meta.breadcrumb)) errors.push(`${label} meta.breadcrumb 必须是数组`)
  }

  const permissions = page.permissions
  if (!permissions) {
    errors.push(`${label} 缺少 permissions`)
  } else {
    if (!isArray(permissions.visibleRoles)) errors.push(`${label} permissions.visibleRoles 必须是数组`)
    if (!isArray(permissions.rules)) errors.push(`${label} permissions.rules 必须是数组`)
    else
      permissions.rules.forEach((rule, index) => {
        if (!isString(rule?.target) || !isString(rule?.condition))
          errors.push(`${label} permissions.rules[${index}] 缺少 target/condition`)
      })
  }

  const layout = page.layout
  if (!layout) {
    errors.push(`${label} 缺少 layout`)
  } else {
    if (!isArray(layout.regions) || layout.regions.length === 0)
      errors.push(`${label} layout.regions 不能为空`)
    else
      layout.regions.forEach((region, index) => {
        if (!isString(region?.id) || !isString(region?.description) || !isString(region?.position))
          errors.push(`${label} layout.regions[${index}] 缺少 id/description/position`)
      })
    if (!isString(layout.pagePadding)) errors.push(`${label} layout.pagePadding 为空`)
    if (typeof layout.notes !== 'string') errors.push(`${label} layout.notes 必须是字符串`)
  }

  if (!isArray(page.toolbar)) errors.push(`${label} toolbar 必须是数组`)
  else
    page.toolbar.forEach((item, index) => {
      if (!isString(item?.id) || !isString(item?.label))
        errors.push(`${label} toolbar[${index}] 缺少 id/label`)
      if (!isString(item?.kind)) errors.push(`${label} toolbar[${index}] 缺少 kind`)
      if (!isString(item?.visibleWhen)) errors.push(`${label} toolbar[${index}] 缺少 visibleWhen`)
      if (!isString(item?.enabledWhen)) errors.push(`${label} toolbar[${index}] 缺少 enabledWhen`)
      if (!isString(item?.action)) errors.push(`${label} toolbar[${index}] 缺少 action`)
    })

  if (!isArray(page.tables)) errors.push(`${label} tables 必须是数组`)
  else
    page.tables.forEach((table, tableIndex) => {
      const tableLabel = `${label} tables[${tableIndex}]`
      if (!isString(table?.id)) errors.push(`${tableLabel} 缺少 id`)
      if (typeof table?.selectable !== 'boolean') errors.push(`${tableLabel} selectable 必须是布尔值`)
      if (!Number.isInteger(table?.pageSize) || table.pageSize < 1)
        errors.push(`${tableLabel} pageSize 非法`)
      if (typeof table?.rowHeight !== 'number' || table.rowHeight < 0)
        errors.push(`${tableLabel} rowHeight 非法`)
      if (typeof table?.headerHeight !== 'number' || table.headerHeight < 0)
        errors.push(`${tableLabel} headerHeight 非法`)
      if (!isString(table?.emptyText)) errors.push(`${tableLabel} emptyText 为空`)
      if (!isString(table?.pagination)) errors.push(`${tableLabel} pagination 为空`)
      if (!isArray(table?.columns) || table.columns.length === 0) {
        errors.push(`${tableLabel} columns 不能为空`)
        return
      }
      table.columns.forEach((column, columnIndex) => {
        const columnLabel = `${tableLabel}.columns[${columnIndex}]`
        if (!isString(column?.key)) errors.push(`${columnLabel} 缺少 key`)
        if (!isString(column?.title)) errors.push(`${columnLabel} 缺少 title`)
        if (typeof column?.width !== 'number' || column.width <= 0)
          errors.push(`${columnLabel} width 必须是正数`)
        if (!alignEnum.includes(column?.align)) errors.push(`${columnLabel} align 非法：${column?.align}`)
        if (!fixedEnum.includes(column?.fixed)) errors.push(`${columnLabel} fixed 非法：${column?.fixed}`)
        if (!rendererEnum.includes(column?.renderer))
          errors.push(`${columnLabel} renderer 非法：${column?.renderer}`)
      })
    })

  if (!isArray(page.rowActions)) errors.push(`${label} rowActions 必须是数组`)
  else
    page.rowActions.forEach((action, index) => {
      if (!isString(action?.id) || !isString(action?.label))
        errors.push(`${label} rowActions[${index}] 缺少 id/label`)
      if (!isString(action?.visibleWhen)) errors.push(`${label} rowActions[${index}] 缺少 visibleWhen`)
      if (!isString(action?.enabledWhen)) errors.push(`${label} rowActions[${index}] 缺少 enabledWhen`)
      if (!isString(action?.action)) errors.push(`${label} rowActions[${index}] 缺少 action`)
    })

  if (!isArray(page.dialogs)) errors.push(`${label} dialogs 必须是数组`)
  else
    page.dialogs.forEach((dialog, index) => {
      const dialogLabel = `${label} dialogs[${index}]`
      if (!isString(dialog?.id) || !isString(dialog?.title)) errors.push(`${dialogLabel} 缺少 id/title`)
      if (typeof dialog?.width !== 'number' || dialog.width <= 0) errors.push(`${dialogLabel} width 非法`)
      if (!['left', 'center'].includes(dialog?.titleAlign)) errors.push(`${dialogLabel} titleAlign 非法`)
      if (!isArray(dialog?.fields)) errors.push(`${dialogLabel} fields 必须是数组`)
      else
        dialog.fields.forEach((field, fieldIndex) => {
          if (!isString(field?.key) || !isString(field?.label))
            errors.push(`${dialogLabel}.fields[${fieldIndex}] 缺少 key/label`)
          if (!fieldTypeEnum.includes(field?.type))
            errors.push(`${dialogLabel}.fields[${fieldIndex}] type 非法：${field?.type}`)
          if (typeof field?.required !== 'boolean')
            errors.push(`${dialogLabel}.fields[${fieldIndex}] required 必须是布尔值`)
        })
      const submit = dialog?.submit
      if (!submit) errors.push(`${dialogLabel} 缺少 submit`)
      else {
        if (!methodEnum.includes(submit.method)) errors.push(`${dialogLabel}.submit.method 非法`)
        if (!isString(submit.path)) errors.push(`${dialogLabel}.submit.path 为空`)
        if (!isString(submit.body)) errors.push(`${dialogLabel}.submit.body 为空`)
        if (!isString(submit.successToast)) errors.push(`${dialogLabel}.submit.successToast 为空`)
        if (!isString(submit.refreshAfter)) errors.push(`${dialogLabel}.submit.refreshAfter 为空`)
      }
    })

  const states = page.states
  if (!states) errors.push(`${label} 缺少 states`)
  else
    ;['loading', 'empty', 'error', 'disabled'].forEach((key) => {
      if (!isString(states[key])) errors.push(`${label} states.${key} 为空`)
    })

  if (!isArray(page.api)) errors.push(`${label} api 必须是数组`)
  else
    page.api.forEach((item, index) => {
      if (!isString(item?.id)) errors.push(`${label} api[${index}] 缺少 id`)
      if (!methodEnum.includes(item?.method)) errors.push(`${label} api[${index}] method 非法`)
      if (!isString(item?.path)) errors.push(`${label} api[${index}] path 为空`)
      if (typeof item?.query !== 'string') errors.push(`${label} api[${index}] query 必须是字符串`)
      if (typeof item?.body !== 'string') errors.push(`${label} api[${index}] body 必须是字符串`)
      if (!isArray(item?.responseKeys)) errors.push(`${label} api[${index}] responseKeys 必须是数组`)
      if (!isString(item?.refreshAfter)) errors.push(`${label} api[${index}] refreshAfter 为空`)
    })

  const evidence = page.evidence
  if (!evidence) errors.push(`${label} 缺少 evidence`)
  else {
    if (!isString(evidence.screenshot)) errors.push(`${label} evidence.screenshot 为空`)
    else requireFile(evidence.screenshot, `${label} 截图`)
    if (!isString(evidence.metrics)) errors.push(`${label} evidence.metrics 为空`)
    else requireFile(evidence.metrics, `${label} metrics`)
    if (!isString(evidence.capturedAt)) errors.push(`${label} evidence.capturedAt 为空`)
    if (!isString(evidence.sourceUrl)) errors.push(`${label} evidence.sourceUrl 为空`)
  }

  if (!isArray(page.knownDeltas)) errors.push(`${label} knownDeltas 必须是数组`)
  else
    page.knownDeltas.forEach((delta, index) => {
      if (!isString(delta?.item) || !isString(delta?.localFile) || !isString(delta?.status))
        errors.push(`${label} knownDeltas[${index}] 缺少 item/localFile/status`)
      else if (!['aligned', 'diff', 'todo', 'unknown'].includes(delta.status))
        errors.push(`${label} knownDeltas[${index}] status 非法：${delta.status}`)
    })

  if (!isArray(page.notes)) errors.push(`${label} notes 必须是数组`)
}

function checkGlobalFile(relPath, label, validator) {
  const data = readJson(join(ROOT, relPath), label)
  if (data && validator) validator(data, label)
}

const manifest = readJson(join(ROOT, 'manifest.json'), 'manifest.json')
if (manifest) {
  if (!isArray(manifest.pages) || manifest.pages.length === 0) {
    errors.push('manifest.pages 为空')
  } else {
    const ids = new Set()
    const routes = new Set()
    manifest.pages.forEach((page, index) => {
      if (!isString(page?.id)) errors.push(`manifest.pages[${index}] 缺少 id`)
      else if (ids.has(page.id)) errors.push(`manifest 页面 id 重复：${page.id}`)
      else ids.add(page.id)
      if (!isString(page?.route)) errors.push(`manifest.pages[${index}] 缺少 route`)
      else if (routes.has(page.route.toLowerCase()))
        errors.push(`manifest 路由重复：${page.route}`)
      else routes.add(page.route.toLowerCase())
      if (!moduleEnum.includes(page?.module)) errors.push(`manifest.pages[${index}] module 非法`)
      if (!isString(page?.spec)) errors.push(`manifest.pages[${index}] 缺少 spec`)
      if (!isArray(page?.roles)) errors.push(`manifest.pages[${index}] roles 必须是数组`)
      if (lenient && page?.status === 'pending') return
      if (page?.status === 'pending') {
        errors.push(`页面 ${page.id} 状态仍为 pending，未完成取证`)
        return
      }
      const spec = readJson(join(ROOT, page.spec), `页面规格 ${page.id}`)
      if (spec) {
        if (spec.meta?.status === 'documented' && page.status !== 'documented') {
          warnings.push(`页面 ${page.id} manifest 状态与 meta.status 不一致`)
        }
        checkPage(spec, page)
      }
    })

    if (!lenient) {
      const nonHidden = manifest.pages.filter((page) => !page.hidden)
      const hidden = manifest.pages.filter((page) => page.hidden)
      if (nonHidden.length !== 39)
        warnings.push(`非隐藏页面数量为 ${nonHidden.length}，预期 39`)
      if (hidden.length !== 4) warnings.push(`隐藏页面数量为 ${hidden.length}，预期 4`)
    }
  }
}

if (!lenient) {
  checkGlobalFile('test-data.json', 'test-data.json', (data, label) => {
    if (!isArray(data.accounts)) errors.push(`${label} 缺少 accounts 数组`)
    if (!isArray(data.entities)) errors.push(`${label} 缺少 entities 数组`)
  })
  checkGlobalFile('roles-matrix.json', 'roles-matrix.json', (data, label) => {
    if (!isArray(data.roles)) errors.push(`${label} 缺少 roles 数组`)
    if (!isArray(data.pageDiffs)) errors.push(`${label} 缺少 pageDiffs 数组`)
  })
  checkGlobalFile('api-inventory.json', 'api-inventory.json', (data, label) => {
    if (!isArray(data.endpoints)) errors.push(`${label} 缺少 endpoints 数组`)
  })
  requireFile('verification.md', '盲复刻验证记录')
}

warnings.forEach((warning) => console.warn(`WARN  ${warning}`))
errors.forEach((error) => console.error(`ERROR ${error}`))
console.log(
  `\n校验完成：${errors.length} 个错误，${warnings.length} 个警告${lenient ? '（宽松模式）' : ''}`,
)
process.exit(errors.length > 0 ? 1 : 0)
