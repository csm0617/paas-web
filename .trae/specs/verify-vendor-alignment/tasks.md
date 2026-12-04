# Tasks

- [x] Task 1: 建立审计口径与清单
  - [x] SubTask 1.1: 读取 manifest 与 43 页 JSON，汇总 aligned / unknown / blocked 数量与页面清单
  - [x] SubTask 1.2: 定义每页结论枚举：aligned / partial / blocked / mismatch
  - [x] SubTask 1.3: 确认本地 dev 与厂商截图/metrics 可读

- [x] Task 2: 覆盖率与静态规格核对
  - [x] SubTask 2.1: 逐个 manifest 路由访问本地页面，确认组件加载与重定向行为
  - [x] SubTask 2.2: 对照页面 JSON 核对列顺序/宽度/固定/对齐、工具栏文案、弹窗字段、API 路径
  - [x] SubTask 2.3: 输出每页 mismatch 清单（页面、差异、文件、行号）

- [x] Task 3: 逐页视觉核对
  - [x] SubTask 3.1: 为可访问页面保存 1440×900 本地截图（`evidence/screenshots/local-<page-id>.png`）
  - [x] SubTask 3.2: 与厂商截图逐页对比，记录可接受/待修/阻塞
  - [x] SubTask 3.3: 重点核对结构重构页：系统概览、资源统计、驾驶舱、系统服务管理、数据库 4 页、应用大厅

- [x] Task 4: 功能点逐项核对
  - [x] SubTask 4.1: 从每页 JSON 枚举功能点：toolbar 项、rowActions、dialogs、状态开关、列内常驻动作
  - [x] SubTask 4.2: 静态核对每个功能点在本地代码中的存在、文案、显示/启用条件、提交接口与刷新链路
  - [x] SubTask 4.3: 各模块抽查 1-2 个关键操作，实际打开弹窗并核对字段/请求体/成功后回显
  - [x] SubTask 4.4: 记录无法验证的功能点为 unknown，并注明原因

- [x] Task 5: 权限与角色回归
  - [x] SubTask 5.1: admin 登录、管理页可见、`/operate/home` 重定向
  - [x] SubTask 5.2: qaopadmin 登录、运维管理员行保护
  - [x] SubTask 5.3: qaopseat 登录、应用大厅、管理页 403、返回首页

- [x] Task 6: 产出审计报告
  - [x] SubTask 6.1: 编写 `docs/vendor/alignment-audit.md`：总评 + 每页结论 + 证据 + unknown/blocked 清单
  - [x] SubTask 6.2: 更新相关 `knownDeltas` 与 `verification.md`（knownDeltas 已回填；verification.md 为盲复刻历史记录，不改写，审计结论见 alignment-audit.md）

- [x] Task 7: 修复审计发现的确认差异
  - [x] SubTask 7.1: 仅修复本次审计确认的 mismatch，逐项复验
  - [x] SubTask 7.2: 无法修复/无法验证的项在报告中标注原因

- [x] Task 8: 终验
  - [x] SubTask 8.1: `pnpm typecheck`、`pnpm build`、`node docs/vendor/tools/validate.mjs`
  - [x] SubTask 8.2: 总评结论与页面计数复核

# Task Dependencies

- Task 2、3、4 依赖 Task 1，可部分并行（浏览器操作需串行）
- Task 5 可与 Task 2-4 并行（需切换账号，串行）
- Task 6 依赖 Task 2-5
- Task 7 依赖 Task 6
- Task 8 依赖 Task 7
