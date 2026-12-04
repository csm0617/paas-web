// 对比 docs/vendor/pages 的 dialogs 与本地采集的弹窗文本
import fs from 'node:fs'
import path from 'node:path'

const ROOT = '/Users/csm/Desktop/Project/paas-front'
const module = process.argv[2] || '03-software'
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/vendor/manifest.json'), 'utf8'))
const aud = JSON.parse(
  fs.readFileSync(path.join(ROOT, `docs/vendor/audit/2560/dialogs/${module}.json`), 'utf8'),
)

for (const page of manifest.pages.filter((p) => p.module === module && !p.hidden)) {
  const specPath = path.join(ROOT, 'docs/vendor', page.spec)
  if (!fs.existsSync(specPath)) continue
  const spec = JSON.parse(fs.readFileSync(specPath, 'utf8'))
  const dialogs = spec.dialogs || []
  if (!dialogs.length) continue
  const local = aud.find((a) => a.id === page.id)?.dialogs || []
  const lines = []
  for (const d of dialogs) {
    const title = d.title.replace(/\{name\}/g, '')
    const l =
      local.find((x) => x.trigger === d.title) ||
      local.find((x) => x.title === d.title) ||
      local.find((x) => title && x.title.includes(title))
    if (!l) {
      lines.push(`  ✗ 未采集「${d.title}」(${d.width})`)
      continue
    }
    const miss = (d.fields || []).map((f) => f.label).filter((x) => x && !l.text.includes(x))
    const wOk = !d.width || Math.abs(l.w - d.width) <= 4
    if (miss.length || !wOk) {
      lines.push(
        `  ! 「${d.title}」w=${l.w}/${d.width}${wOk ? '' : ' ⚠'} 缺失字段=${JSON.stringify(miss)}`,
      )
    }
  }
  if (lines.length) console.log(page.id + '\n' + lines.join('\n'))
}
