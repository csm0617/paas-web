# 厂商前端 AI 复刻文档 Spec

## Why

目标是让 AI 仅凭文档就能 1:1 复刻厂商前端。现有对齐方式依赖人读截图和口头补充，规则分散、歧义多、缺口不可发现，AI 无法稳定执行。需要把厂商行为沉淀为结构化、可校验、带证据的机器可读规格。

## What Changes

- 新增 `docs/vendor/` 机器可读文档体系：JSON Schema、页面级 JSON 规格、全站 manifest、证据目录（截图 + 计算样式指标）、角色矩阵、测试数据、接口清单。
- 以 JSON 为唯一事实源：枚举化字段（`align`、`fixed`、`renderer`、`state`），逐页记录表格列宽 / 固定列 / 对齐 / 按钮显示条件 / 弹窗字段与校验 / 请求体 / 操作后刷新链路 / 角色差异。
- 每页取证同时落盘截图与 DOM 计算样式指标（列矩形、sticky 位置、字体、颜色），消除 AI 对像素与样式的猜测。
- 提供 AI 读取协议（README）与 `validate.mjs` 校验脚本，保证结构合法、页面无遗漏、证据齐全。
- 选取页面做「盲复刻」验证：AI 只读文档复刻并与证据比对，证明文档可执行。
- 仅新增文档与证据，不改 `src/**` 业务代码。
- **BREAKING**：无。

## Impact

- Affected specs：全局概览、镜像管理、应用管理、网络管理、存储管理、授权管理、权限管理、运维管理、数据库管理。
- Affected code：`docs/vendor/**`（新增）；不修改业务代码。

## ADDED Requirements

### Requirement: AI 读取协议与目录规范

`docs/vendor/README.md` SHALL 定义 AI 的读取顺序、目录结构、术语表、命名规范与冲突处理规则（JSON 规格 > 计算样式指标 > 截图 > 说明文字），并明确「未记录的行为不得推断」。

#### Scenario: AI 无额外上下文可开工

- **WHEN** AI 只拿到 `manifest.json` 指向的某页 JSON 与证据目录
- **THEN** 能按固定字段生成实现，无需再询问页面细节

### Requirement: 机器可读页面规格

系统 SHALL 为每个可访问页面提供 `docs/vendor/pages/<module>/<page>.json`，符合 `docs/vendor/schema/page-spec.schema.json`，且至少包含：

- `meta`：id、模块、路由、标题、进入路径、状态
- `permissions`：可见角色、按钮可用条件、数据范围
- `layout`：区域划分与尺寸约定
- `toolbar`：按钮 id、文案、图标、启用条件、动作
- `table.columns[]`：key、title、width、align、fixed、renderer、format
- `rowActions[]`：文案、显示条件、动作、确认弹窗
- `dialogs[]`：标题、宽度、字段（类型/必填/默认值/校验/选项来源）、提交接口、成功提示与刷新
- `states`：加载、空态、错误、禁用
- `api[]`：method、path、query、body、responseKeys、refreshAfter
- `evidence`：截图与 metrics 路径
- `knownDeltas`：与当前实现的差异及状态

#### Scenario: 字段缺失即校验失败

- **WHEN** 任一列缺少 `width`、`align` 或 `fixed`
- **THEN** `validate.mjs` 报错并指出页面与列 key

#### Scenario: 表格可像素级复刻

- **WHEN** AI 读取 `table.columns` 与 metrics
- **THEN** 能复刻列顺序、宽度、左右固定、对齐、超长处理与按钮常驻规则

### Requirement: 取证证据落盘

系统 SHALL 为每页采集并保存：默认 1440×900 截图、`metrics.json`（表头/行高、列矩形、sticky 位置、计算后的字体与颜色）、关键弹窗截图与字段清单、关键 DOM 片段（截断）。

#### Scenario: AI 无需登录厂商

- **WHEN** AI 需要确认某列宽度或固定行为
- **THEN** 可直接读取 metrics 与截图，不必访问厂商环境

### Requirement: 接口契约清单

`docs/vendor/api-inventory.json` SHALL 记录各页接口的 method、path、query、body、响应关键字段、操作后刷新链路（invalidate 的查询 key 或重新拉取的接口）。

#### Scenario: 操作链路复刻一致

- **WHEN** AI 按文档实现新增 / 编辑 / 删除 / 关联
- **THEN** 请求体字段与刷新链路与厂商一致，页面回显符合预期

### Requirement: 角色与测试数据档案

系统 SHALL 提供 `roles-matrix.json` 与 `test-data.json`，记录门户角色、测试账号、席位、子角色、应用绑定关系、id/key、创建顺序与用途。

#### Scenario: 多角色差异可查

- **WHEN** AI 判断某菜单或按钮在目标角色下是否出现
- **THEN** 可在角色矩阵中查到结论与证据截图

### Requirement: 覆盖完整性与自校验

系统 SHALL 维护 `manifest.json`，覆盖导航中 39 个非隐藏页面及可进入的隐藏页；`validate.mjs` SHALL 校验 schema 结构、必填字段、枚举值、证据文件存在性与 manifest 完整性。

#### Scenario: 全站无遗漏

- **WHEN** 执行 `node docs/vendor/validate.mjs`
- **THEN** 输出 0 错误；缺失页面、字段或证据会明确报错

### Requirement: 盲复刻验证

系统 SHALL 至少选取 1 个复杂页面与 1 个简单页面，由 AI 仅依据文档复刻，并与 evidence 对比，结果记录在 `docs/vendor/verification.md`。

#### Scenario: 文档可执行

- **WHEN** AI 不看厂商源码与截图之外的资料完成复刻
- **THEN** 布局、列、按钮、弹窗与接口链路一致，差异项记录并可追踪修改
