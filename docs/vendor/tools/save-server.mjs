#!/usr/bin/env node
/**
 * 取证落盘服务：浏览器端把 metrics JSON POST 到这里，由本机写入 docs/vendor/evidence/metrics。
 * 仅监听 127.0.0.1，仅允许写 evidence/metrics 下的安全文件名。
 * 用法：node docs/vendor/tools/save-server.mjs [port]   （默认 7777）
 */
import { createServer } from 'node:http'
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const OUT_DIR = join(ROOT, 'evidence', 'metrics')
mkdirSync(OUT_DIR, { recursive: true })
const port = Number(process.argv[2] || 7777)

const server = createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'content-type')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  if (req.method === 'OPTIONS') {
    res.writeHead(204).end()
    return
  }
  const url = new URL(req.url || '/', 'http://127.0.0.1')
  // GET /tool/<name>.js：供浏览器取证脚本自取，避免每次粘贴长脚本
  if (req.method === 'GET' && url.pathname.startsWith('/tool/')) {
    const file = url.pathname.slice('/tool/'.length)
    if (!/^[a-z0-9-]+\.js$/.test(file)) {
      res.writeHead(400).end('invalid tool name')
      return
    }
    try {
      const content = readFileSync(join(dirname(fileURLToPath(import.meta.url)), file), 'utf8')
      res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8' }).end(content)
    } catch {
      res.writeHead(404).end('tool not found')
    }
    return
  }
  if (req.method !== 'POST') {
    res.writeHead(405).end('method not allowed')
    return
  }
  const name = (url.searchParams.get('name') || '').trim()
  if (!/^[a-z0-9-]+$/.test(name)) {
    res.writeHead(400).end('invalid name')
    return
  }
  const chunks = []
  req.on('data', (chunk) => chunks.push(chunk))
  req.on('end', () => {
    try {
      const body = Buffer.concat(chunks).toString('utf8')
      const json = JSON.parse(body)
      writeFileSync(join(OUT_DIR, `${name}.json`), JSON.stringify(json, null, 2))
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ saved: name }))
    } catch (error) {
      res.writeHead(400).end(`save failed: ${error.message}`)
    }
  })
})

server.listen(port, '127.0.0.1', () => {
  console.log(`save-server listening on http://127.0.0.1:${port}`)
})
