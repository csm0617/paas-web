# 厂商全页面逐项对齐 Spec

## Why

`docs/vendor/` 已沉淀 43 个页面规格与 64 条未对齐差异（`knownDeltas` 中 status=diff/todo），涵盖列宽、固定列、工具栏、页面结构与交互。需要按模块逐页对齐，才能达到 1:1 复刻，而不是继续零散修补。

## What Changes

- 按 `docs/vendor/manifest.json` 顺序，逐页对齐 9 个模块共 43 个页面：
  - 表格：列顺序、列宽、左右固定、对齐、行高、分页、空态。
  - 工具栏：按钮文案、顺序、图标、启用条件；搜索框占位与宽度。
  - 行内操作与弹窗：按钮文案、确认文案、字段、校验、请求体、成功后回显。
  - 页面结构：区域划分、卡片/表格/图表布局。
- 结构性重构页（差异最大）：
  - `/global/host-service`：本地为节点资源统计，厂商为服务资源列表。
  - `/global/cockpit`：本地为卡片仪表盘，厂商为 10 canvas 监控大屏 + 资源告警表。
  - `/ops/status-monitor/sys-service-manage`：本地为工作负载表，厂商为按组件类别分组的卡片墙。
  - **BREAKING**：数据库管理 4 页由本地单页 4 Tab 拆为独立菜单页（`/database-setting/database-info|user-info|sql-log|table-size`），路由与导航行为变化。
- 表格基座：按实测值统一 `DataTable` 的列宽/固定/分页配置；仅在确有共性时改动组件，不重构表格内核。
- 文档闭环：每页对齐后更新 `knownDeltas` 状态与 `permissions-diff` 相关说明；保留无法复刻的厂商专有视觉资源说明。
- 回归保护：不破坏已完成的权限路由守卫、登录落地、已对齐的权限管理页面与隐藏页直达行为。

## Impact

- Affected specs：全部 9 个模块的页面规格（`docs/vendor/pages/**`）。
- Affected code：`src/pages/**`（主要）、`src/components/DataTable.tsx`（仅在列宽/固定能力不足时）、`src/navigation.ts`（数据库页拆分）、`docs/vendor/**`。

## ADDED Requirements

### Requirement: 页面级对齐基线

对齐前 SHALL 为每个页面建立基线：读取页面 JSON 与 metrics，列出该页 `knownDeltas` 的 diff/todo 项，保存本地当前截图，逐项确认目标值。

#### Scenario: 差异清单可执行

- **WHEN** 开始对齐某页
- **THEN** 有一份「差异项 → 目标值 → 本地文件」的清单，完成后逐项关闭

### Requirement: 表格与工具栏对齐

系统 SHALL 按页面规格实现表格与工具栏：列宽、固定列、对齐、行高、分页、空态、按钮文案与启用条件与厂商一致。

#### Scenario: 表格像素级接近

- **WHEN** 对照厂商截图与 metrics 检查某页
- **THEN** 列顺序、宽度、左右固定、对齐、分页位置一致；无法完全一致的像素差异登记原因

### Requirement: 页面结构重构

对结构性差异页面，系统 SHALL 按厂商结构重做页面区域与数据组织，而不是微调现有卡片。

#### Scenario: 结构差异页验收

- **WHEN** 打开 host-service / cockpit / sys-service-manage / 数据库页
- **THEN** 主体结构（表格/图表/卡片墙/独立菜单页）与厂商一致

### Requirement: 文档状态闭环

每页对齐后 SHALL 更新对应 `knownDeltas` 状态：已对齐改 `aligned`，无法复刻改 `unknown` 并写明原因；必要时更新页面规格中的列宽/按钮/结构字段。

#### Scenario: 文档与实现一致

- **WHEN** 运行 `node docs/vendor/tools/validate.mjs`
- **THEN** 0 错误，且已对齐页面不再残留 diff/todo

### Requirement: 回归与验证

对齐后 SHALL 逐页本地截图对比，并通过 `pnpm typecheck`、`pnpm build`；权限守卫、登录落地、已对齐页面不得回归。

#### Scenario: 无回归

- **WHEN** 完成某模块并验证
- **THEN** 该模块页面结构/列/按钮符合规格，其他模块与权限行为不受影响

## 非目标

- 不修改后端接口或鉴权逻辑。
- 不伪造厂商专有图片/动画素材；无法取得的资源以占位并在文档标注。
- 对厂商本身空白的 blocked 页面不臆造内容。
- 不处理本次清单之外的新需求。
