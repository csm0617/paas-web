#!/usr/bin/env node
/**
 * 按页面规格的 meta.status 同步 manifest 状态。
 * 用法：node docs/vendor/tools/sync-manifest.mjs
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const manifestPath = join(ROOT, 'manifest.json')
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
let changed = 0

for (const page of manifest.pages) {
  const specPath = join(ROOT, page.spec)
  let status = 'pending'
  if (existsSync(specPath)) {
    try {
      const spec = JSON.parse(readFileSync(specPath, 'utf8'))
      status = spec.meta?.status || 'partial'
    } catch {
      status = 'partial'
    }
  }
  if (page.status !== status) {
    page.status = status
    changed += 1
  }
}

writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)
console.log(`manifest 状态已同步：${changed} 个页面变更`)
