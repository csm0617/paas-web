import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '/tmp/vendor-audit/node_modules/playwright/index.mjs'
import { vendorLogin } from '/tmp/vendor-audit/vendor-login.mjs'
import { localLogin } from '/tmp/vendor-audit/local-login.mjs'

const root = process.cwd()
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'docs/vendor/manifest.json'), 'utf8'))
const moduleArg = process.argv[2] || ''
const pages = manifest.pages.filter((p) => !moduleArg || p.module === moduleArg)
const outDir = path.join(root, 'docs/vendor/audit/2560')
fs.mkdirSync(path.join(outDir, 'vendor'), { recursive: true })
fs.mkdirSync(path.join(outDir, 'local'), { recursive: true })

const moduleNav = {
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

const collect = () => {
  const visible = (el) => {
    const r = el.getBoundingClientRect()
    return r.width > 1 && r.height > 1
  }
  const buttons = [...document.querySelectorAll('button')]
    .filter(visible)
    .map((el) => ({ text: (el.innerText || '').replace(/\s+/g, ' ').trim(), x: Math.round(el.getBoundingClientRect().left), y: Math.round(el.getBoundingClientRect().top), w: Math.round(el.getBoundingClientRect().width), h: Math.round(el.getBoundingClientRect().height) }))
    .filter((b) => b.text && b.y > 120 && b.x > 200)
  const tables = [...document.querySelectorAll('table')].filter(visible).map((t) => ({
    headers: [...t.querySelectorAll('thead th')].map((th) => ({ text: (th.innerText || '').replace(/\s+/g, ' ').trim(), w: Math.round(th.getBoundingClientRect().width) })).filter((h) => h.text),
    widths: [...t.querySelectorAll('thead th')].map((th) => Math.round(th.getBoundingClientRect().width)),
    rowH: [...t.querySelectorAll('tbody tr')].map((tr) => Math.round(tr.getBoundingClientRect().height)).filter((h) => h > 10).slice(0, 3),
    scrollW: t.parentElement ? t.parentElement.scrollWidth : null,
    clientW: t.parentElement ? t.parentElement.clientWidth : null,
  })).filter((t) => t.headers.length)
  const inputs = [...document.querySelectorAll('input')].filter(visible).map((el) => ({ ph: el.getAttribute('placeholder') || '', type: el.type, x: Math.round(el.getBoundingClientRect().left), w: Math.round(el.getBoundingClientRect().width) }))
  return {
    url: location.href,
    text: document.body.innerText.replace(/\s+/g, ' ').slice(0, 1200),
    buttons,
    tables,
    inputs,
    dialogs: [...document.querySelectorAll('.ant-modal, [role="dialog"], .modal')].filter(visible).length,
    viewport: [innerWidth, innerHeight],
  }
}

const browser = await chromium.launch({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' })
const results = []

// ---------- vendor ----------
const vctx = await browser.newContext({ viewport: { width: 2560, height: 1296 } })
const vpage = await vctx.newPage()
const login = await vendorLogin(vpage)
if (!login.ok) {
  console.log(JSON.stringify({ error: 'vendor login failed', login }))
  await browser.close()
  process.exit(1)
}

for (const p of pages) {
  const entry = { id: p.id, module: p.module, title: p.title, route: p.route }
  try {
    await vpage.evaluate((r) => {
      window.history.pushState({}, '', r)
      window.dispatchEvent(new PopStateEvent('popstate'))
    }, `/gaop${p.route}`)
    await vpage.waitForTimeout(2800)
    entry.vendor = await vpage.evaluate(collect)
    entry.vendorNavUrl = vpage.url()
    await vpage.screenshot({ path: path.join(outDir, 'vendor', `${p.id}.png`) })
  } catch (e) {
    entry.vendorError = String(e).slice(0, 200)
  }
  results.push(entry)
}
await vctx.close()

// ---------- local ----------
const lctx = await browser.newContext({ viewport: { width: 2560, height: 1296 } })
const lpage = await lctx.newPage()
const localAuth = await localLogin(lpage)
if (!localAuth.ok) {
  console.log(JSON.stringify({ error: 'local login failed', localAuth }))
  await browser.close()
  process.exit(1)
}

for (const entry of results) {
  try {
    await lpage.goto(`http://localhost:5173${entry.route}`, { waitUntil: 'domcontentloaded' })
    await lpage.waitForTimeout(3500)
    entry.local = await lpage.evaluate(collect)
    await lpage.screenshot({ path: path.join(outDir, 'local', `${entry.id}.png`) })
  } catch (e) {
    entry.localError = String(e).slice(0, 200)
  }
}

fs.writeFileSync(path.join(outDir, `audit-${moduleArg || 'all'}.json`), JSON.stringify(results, null, 1))
console.log(JSON.stringify({ module: moduleArg || 'all', pages: results.length, vendorErrors: results.filter((r) => r.vendorError).length, localErrors: results.filter((r) => r.localError).length, out: path.join(outDir, `audit-${moduleArg || 'all'}.json`) }))
await browser.close()
