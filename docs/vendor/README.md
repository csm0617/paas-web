# 厂商前端 AI 复刻文档

本目录把厂商前端（`http://172.16.209.170/gaop/`）的可观察行为整理为**机器可读、可校验、带证据**的规格，目标是让 AI 仅依据文档即可复刻页面，不依赖口头补充。

## 1. 目录结构

```
docs/vendor/
├── README.md                    # 本文件：AI 读取协议
├── manifest.json                # 全站页面清单（路由、规格路径、状态）
├── schema/
│   └── page-spec.schema.json    # 页面规格 JSON Schema
├── pages/<module>/<page>.json   # 页面级复刻规格（唯一事实源）
├── evidence/
│   ├── screenshots/<page-id>.png    # 1440×900 页面截图
│   └── metrics/<page-id>.json       # DOM 计算样式与结构指标
├── tools/
│   ├── capture-page.js          # 浏览器端取证脚本
│   └── validate.mjs             # 文档校验脚本
├── test-data.json               # 测试账号与数据档案
├── roles-matrix.json            # 角色差异矩阵
├── api-inventory.json           # 接口契约清单
└── verification.md              # 盲复刻验证记录
```

## 2. AI 读取顺序（必须遵守）

1. 读 `manifest.json`，按 `id` / `route` 找到目标页面，得到 `spec` 路径与状态。
2. 读 `pages/<module>/<page>.json`，这是唯一事实源。
3. 读 `evidence/metrics/<page-id>.json` 与 `evidence/screenshots/<page-id>.png` 核对像素、列宽、固定列与视觉效果。
4. 需要接口细节时读 `api-inventory.json`；需要角色差异时读 `roles-matrix.json`；需要测试账号时读 `test-data.json`。
5. 按第 3 节的复刻流程生成实现。
6. 若文档未记录某行为：**不得推断**，在 `knownDeltas` 或交付说明中标记 `unknown` 并请求补充取证。

## 3. 复刻流程

1. **页面骨架**：按 `layout.regions` 搭区域，遵循 `pagePadding`。
2. **工具栏**：按 `toolbar` 顺序渲染，逐项实现 `visibleWhen` / `enabledWhen` / `action`。
3. **表格**：按 `tables[].columns` 顺序渲染，严格使用 `width`、`align`、`fixed`、`renderer`；`persistentAction` 表示列内常驻按钮（如「添加席位」在已有关联时仍显示）。
4. **行操作**：按 `rowActions` 的显示/启用条件与确认文案实现。
5. **弹窗**：按 `dialogs[]` 的字段、必填、默认值、校验、`submit` 请求体实现；成功后按 `successToast` 与 `refreshAfter` 回显。
6. **状态**：实现 `states.loading` / `empty` / `error` / `disabled`。
7. **接口**：按 `api[]` 的 method / path / query / body 实现，响应字段只取 `responseKeys` 中列出的键。
8. **权限**：按 `permissions.rules` 控制按钮与数据范围。
9. **自检**：列宽/固定/对齐与 metrics 对比；操作后的请求体与刷新链路与文档一致。

## 4. 冲突处理规则

优先级从高到低：

1. `pages/**/*.json`（结构化规格）
2. `evidence/metrics/**/*.json`（实测计算样式）
3. `evidence/screenshots/**/*.png`（视觉证据）
4. `README.md`、`verification.md` 等说明文字

任何冲突必须在 `knownDeltas` 中登记，不得静默选择。

## 5. 字段约定

完整约束见 `schema/page-spec.schema.json`，关键枚举：

| 字段 | 取值 |
| --- | --- |
| `table.columns[].align` | `left` / `center` / `right` |
| `table.columns[].fixed` | `none` / `left` / `right` |
| `table.columns[].renderer` | `text` / `tag` / `tagList` / `switch` / `link` / `buttonGroup` / `statusDot` / `progress` / `code` / `dateTime` / `number` / `image` / `json` / `custom` |
| `dialogs[].fields[].type` | `input` / `password` / `textarea` / `select` / `multiSelect` / `number` / `switch` / `file` / `checkbox` / `radio` / `date` / `image` |
| `meta.status` | `documented` / `partial` / `blocked` |
| `knownDeltas[].status` | `aligned` / `diff` / `todo` / `unknown` |

约定：

- 列宽单位为 CSS px，来自 `th.getBoundingClientRect().width`。
- 时间格式统一为 `YYYY-MM-DD HH:mm:ss`，除非 `columns[].format` 另有说明。
- 路径、请求体使用厂商真实值；占位符写作 `<userId>`。
- 空值统一记 `--`（表格内）或 `—`（文本内），以页面证据为准。

## 6. 取证规范

- 固定视口：1440×900；截图保存为 `evidence/screenshots/<page-id>.png`。
- 每页必须采集 `evidence/metrics/<page-id>.json`，使用 `tools/capture-page.js`。
- 关键弹窗需额外截图，路径写入对应 `dialogs[].evidence`。
- 不记录 token、cookie、密码明文（测试账号除外，见 `test-data.json`）。

## 7. 页面清单与状态

以 `manifest.json` 为准：39 个非隐藏页面 + 4 个可进入的隐藏页（上传记录、应用门户、地图配置、表容量）。状态为 `pending` 表示尚未取证完成。

## 8. 校验

```
node docs/vendor/tools/validate.mjs
```

校验项：manifest 完整性、页面 JSON 必填字段、枚举、列宽/对齐/固定、证据文件存在、全局档案存在。最终必须 0 错误。

## 9. 盲复刻验证

见 `verification.md`：由 AI 仅读本目录文档复刻指定页面，记录与证据的差异并回填文档缺口。

## 10. 取证工具链

```bash
# 1) 启动落盘服务（浏览器把 metrics POST 回本机）
node docs/vendor/tools/save-server.mjs 7777

# 2) 浏览器端取证（Playwright MCP evaluate，逐页或批量）
#    单页：fetch('/tool/capture-and-save.js') 后 eval
#    批量：fetch('/tool/crawl-routes.js') 后 eval(routes)
#    弹窗：先设置 window.__CAPTURE_NAME__='<page-id>-dialog-<name>' 再执行 capture

# 3) 从 metrics 生成页面草稿（已有文件不覆盖，--force 覆盖）
node docs/vendor/tools/draft-specs.mjs
node docs/vendor/tools/draft-specs.mjs access-users --force

# 4) 截图重命名：<page-id>-<timestamp>.png → <page-id>.png
node docs/vendor/tools/normalize-evidence.mjs

# 5) 校验
node docs/vendor/tools/validate.mjs --lenient   # 开发中
node docs/vendor/tools/validate.mjs             # 最终验收
```

说明：

- 截图统一保存到 `evidence/screenshots/`，名称使用 `manifest.json` 中的 page id。
- 弹窗取证使用 `__CAPTURE_NAME__` 另存为 `<page-id>-dialog-<name>.json`，并在对应 `dialogs[].evidence` 引用。
- metrics 中 Ant Design 表格会拆成「表头 table + 表体 table」，写规格时需合并；`buttons` 同时包含工具栏与行内按钮，按坐标区分。
- `draft-specs.mjs` 只生成草稿（status=partial），必须补全 dialogs/api/permissions 后改为 documented。
