/**
 * 弹窗结构审计：逐页点击工具栏按钮，采集本地弹窗（标题/字段标签/底部按钮/宽度），
 * 与 docs/vendor/pages 下的规范 dialogs 做对比，输出差异清单。
 *
 * 用法：node docs/vendor/tools/audit-dialogs.mjs [module] [pageId]
 *   module 形如 03-software；pageId 缺省则跑该模块全部页面。
 */
import { chromium } from '/tmp/vendor-audit/node_modules/playwright/index.mjs'
import fs from 'node:fs'
import path from 'node:path'

const BASE = 'http://localhost:5173'
const ROOT = '/Users/csm/Desktop/Project/paas-front'
const OUT = path.join(ROOT, 'docs/vendor/audit/2560/dialogs')

const module = process.argv[2] || '03-software'
const only = process.argv[3]

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/vendor/manifest.json'), 'utf8'))
const pages = manifest.pages.filter((p) => p.module === module && !p.hidden).filter((p) => !only || p.id === only)

fs.mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch({
  headless: false,
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  viewport: { width: 2560, height: 1296 },
  deviceScaleFactor: 1,
})
const ctx = await browser.newContext({ viewport: { width: 2560, height: 1296 }, deviceScaleFactor: 1 })
const page = await ctx.newPage()

// ---- 登录 ----
const { localLogin } = await import('/tmp/vendor-audit/local-login.mjs')
const login = await localLogin(page)
if (!login.ok) {
  console.error('login failed', login.url)
  await browser.close()
  process.exit(1)
}
console.log('login ok', login.attempts)

async function collectDialog() {
  const dlg = page.locator('[role="dialog"]').first()
  if (!(await dlg.count())) return null
  await page.waitForTimeout(350)
  const info = await dlg.evaluate((el) => {
    const rect = el.getBoundingClientRect()
    const labels = []
    el.querySelectorAll('label').forEach((l) => {
      const t = (l.textContent || '').trim()
      if (t) labels.push(t)
    })
    const buttons = []
    el.querySelectorAll('button').forEach((b) => {
      const t = (b.textContent || '').trim()
      if (t) buttons.push(t)
    })
    const title =
      (el.querySelector('[data-dialog-title], h2, h3')?.textContent || '').trim() ||
      (el.textContent || '').trim().split('\n')[0]
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim()
    const inputs = []
    el.querySelectorAll('input, textarea').forEach((i) => {
      inputs.push({
        ph: i.getAttribute('placeholder') || '',
        type: i.getAttribute('type') || 'text',
        label: (i.closest('label')?.textContent || '').trim(),
      })
    })
    return { title, labels, buttons, inputs, w: Math.round(rect.width), h: Math.round(rect.height), text: text.slice(0, 2000) }
  })
  // 关闭
  await page.keyboard.press('Escape')
  await page.waitForTimeout(250)
  const still = page.locator('[role="dialog"]')
  if (await still.count()) {
    await page.locator('[role="dialog"] button[aria-label*="关闭"], [role="dialog"] button:has-text("取 消"), [role="dialog"] button:has-text("取消")').first().click().catch(() => {})
    await page.waitForTimeout(250)
  }
  return info
}

const results = []
for (const p of pages) {
  await page.goto(BASE + p.route, { waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(1800)
  // 关闭可能的遮罩
  await page.keyboard.press('Escape').catch(() => {})
  await page.waitForTimeout(200)

  const buttons = await page.evaluate(() => {
    const list = []
    document.querySelectorAll('main button, main [role="button"]').forEach((b) => {
      const t = (b.textContent || '').trim().replace(/\s+/g, ' ')
      const r = b.getBoundingClientRect()
      if (!t || t.length > 20) return
      if (r.width === 0 || r.height === 0) return
      if (r.top < 120) return
      if (/^(上一页|下一页|第|共|更多|收起|展开|\d+)$/.test(t)) return
      list.push({ text: t, x: Math.round(r.x), y: Math.round(r.y) })
    })
    // 去重、保留顺序
    const seen = new Set()
    return list.filter((i) => {
      const k = i.text
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })
  })

  const dialogs = []
  for (const b of buttons.slice(0, 12)) {
    const locator = page.locator(`main button:has-text("${b.text.replace(/"/g, '')}")`).first()
    if (!(await locator.count())) continue
    try {
      await locator.click({ timeout: 2500 })
    } catch {
      continue
    }
    const info = await collectDialog()
    if (info) dialogs.push({ trigger: b.text, ...info })
  }

  results.push({ id: p.id, route: p.route, dialogs })
  console.log(p.id, 'dialogs=', dialogs.length, dialogs.map((d) => d.trigger + '→' + d.title.slice(0, 12)).join(' | '))
}

fs.writeFileSync(path.join(OUT, `${module}${only ? '-' + only : ''}.json`), JSON.stringify(results, null, 2))
await browser.close()
console.log('saved')
