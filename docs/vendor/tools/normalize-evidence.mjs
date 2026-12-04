#!/usr/bin/env node
/**
 * 归一化截图文件名：把 <page-id>-<timestamp>.png 重命名为 <page-id>.png。
 * 用法：node docs/vendor/tools/normalize-evidence.mjs
 */
import { readdirSync, renameSync, unlinkSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SHOTS = join(ROOT, 'evidence', 'screenshots')
if (!existsSync(SHOTS)) process.exit(0)

const files = readdirSync(SHOTS).filter((file) => file.endsWith('.png'))
const groups = new Map()
for (const file of files) {
  const match = file.match(/^(.+?)-(\d{4}-\d{2}-\d{2}T[^.]+)\.png$/)
  const key = match ? match[1] : file.replace(/\.png$/, '')
  if (!groups.has(key)) groups.set(key, [])
  groups.get(key).push(file)
}

let renamed = 0
for (const [key, list] of groups) {
  if (list.length === 1 && list[0] === `${key}.png`) continue
  list.sort()
  const latest = list[list.length - 1]
  const target = `${key}.png`
  if (latest !== target) {
    renameSync(join(SHOTS, latest), join(SHOTS, target))
    renamed += 1
  }
  for (const stale of list) {
    if (stale === latest || stale === target) continue
    try {
      unlinkSync(join(SHOTS, stale))
    } catch {
      /* ignore */
    }
  }
}
console.log(`归一化完成：处理 ${groups.size} 组，重命名 ${renamed} 个文件`)
