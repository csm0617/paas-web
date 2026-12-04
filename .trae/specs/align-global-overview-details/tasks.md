# Tasks

- [x] Task 1: 建立按钮/样式/弹窗细节基线
  - [x] SubTask 1.1: 从 `docs/vendor/evidence/metrics/*.json` 与 `docs/vendor/audit/live/vendor/*.json` 提取三页按钮尺寸/颜色/间距、表头与行高、弹窗结构
  - [x] SubTask 1.2: 用 Playwright 采集本地三页同名元素的 computed style 与 rect
  - [x] SubTask 1.3: 输出 `docs/vendor/audit/global-overview/details/detail-diff.json`，逐项记录 expected/actual/差值/结论（fix / accept）

- [x] Task 2: 全局概览控件样式对齐
  - [x] SubTask 2.1: 在全局页作用域内统一按钮高度 32px、主色 `#177ddc`、禁用态、间距 15px、行内链接 60×32
  - [x] SubTask 2.2: 统一表头高 30px、底色 `#1d335d`、文字色/字重；滚动条 8px
  - [x] SubTask 2.3: 确认样式改动不影响全局概览以外页面

- [x] Task 3: 系统概览细节对齐
  - [x] SubTask 3.1: 工具栏 5 个按钮、行内「监控/更多」的尺寸/颜色/间距
  - [x] SubTask 3.2: 表头与 126px 行高、160px 固定操作列、状态卡片 2 列/37px
  - [x] SubTask 3.3: 添加主机节点、节点告警设置、终端登录、均衡、节点重启弹窗的宽度/标题/字段/页脚按钮

- [x] Task 4: 资源统计细节对齐
  - [x] SubTask 4.1: 工具栏/搜索框/行内链接与 95.8px 行高、180px 固定操作列
  - [x] SubTask 4.2: 「更多」菜单与版本切换、服务监控、历史/实时日志、终端登录弹窗的宽度/标题/页脚
  - [x] SubTask 4.3: 告警设置弹窗字段顺序、输入框高度与按钮

- [x] Task 5: 驾驶舱细节对齐
  - [x] SubTask 5.1: 10 个 canvas 面板标题栏、内边距、间距与厂商一致
  - [x] SubTask 5.2: 资源告警表表头 30px、空态 155px、四列宽度 303.5
  - [x] SubTask 5.3: 底部四组面板的标题、间距、数值排版与现有图表区统一

- [x] Task 6: 复验与文档
  - [x] SubTask 6.1: 三页 1440×900 重新截图与厂商对照，附 detail-diff 结论
  - [x] SubTask 6.2: 更新 `docs/vendor/pages/01-global/*.json` 样式相关 knownDeltas
  - [x] SubTask 6.3: 更新 `docs/vendor/alignment-audit.md` 第 9 节
  - [x] SubTask 6.4: `pnpm typecheck`、`pnpm build`、`node docs/vendor/tools/validate.mjs`

# Task Dependencies

- Task 2 依赖 Task 1
- Task 3、4、5 依赖 Task 2（共用控件样式），三页互不冲突可并行
- Task 6 依赖 Task 3-5
