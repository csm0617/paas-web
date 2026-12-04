# 厂商全量对齐确认 Spec

## Why

`align-all-vendor-pages` 已完成，文档中 `knownDeltas` 已无 diff/todo；但仍有 91 条 unknown、7 个厂商空白（blocked）页面，且此前只抽查了部分页面。需要一次独立的全量审计，明确回答「是否全部对齐厂商」，而不是仅凭差异状态清零下结论。

## What Changes

- 新增审计报告 `docs/vendor/alignment-audit.md`：逐页给出「对齐 / 部分对齐 / 阻塞 / 不一致」结论与证据。
- 审计维度：
  1. 覆盖率：43 个 manifest 页面是否都有本地路由与组件。
  2. 静态规格：列顺序/列宽/固定/对齐、工具栏文案与顺序、弹窗字段、API 路径是否与页面 JSON 一致。
  3. 视觉：1440×900 本地截图与厂商截图逐页对比。
  4. 功能：各模块关键操作（新增/编辑/删除/关联/导入导出）的弹窗与请求链路抽查。
  5. 权限：admin、普通运维管理员、席位操作员、`/no-auth` 回归。
- 对审计发现的确认差异做修复，并回填 `knownDeltas` / `alignment-audit.md`。
- 最终给出总评：是否「全部对齐」；不能确认的 blocked/unknown 项逐条列出原因。
- **BREAKING**：无。

## Impact

- Affected specs：全部 43 页及权限管理。
- Affected code：仅在审计发现确认差异时修改 `src/pages/**` 等；`docs/vendor/**` 新增审计报告。

## ADDED Requirements

### Requirement: 页面覆盖审计

审计 SHALL 核对 `manifest.json` 中全部 43 页均有本地路由与组件；缺失或重定向异常记为「不一致」。

#### Scenario: 无漏页

- **WHEN** 按 manifest 逐项访问本地路由
- **THEN** 每页能加载对应内容，或明确记录 blocked/重定向原因

### Requirement: 静态规格核对

审计 SHALL 对每页核对列顺序/宽度/固定/对齐、工具栏文案、弹窗字段与 API 路径是否与页面 JSON 一致。

#### Scenario: 规格与代码一致

- **WHEN** 阅读审计报告某页
- **THEN** 能看出规格中的列/按钮/接口是否在代码中落实，不一致项有文件与行号

### Requirement: 视觉核对

审计 SHALL 为可访问页面保存 1440×900 本地截图，并与 `evidence/screenshots/<page-id>.png` 对比；差异按「可接受/待修/阻塞」分类。

#### Scenario: 视觉结论有证据

- **WHEN** 报告判定某页 aligned
- **THEN** 附本地截图与厂商截图路径，并说明对比结论

### Requirement: 功能与权限回归

审计 SHALL 抽查各模块关键操作与四种账号的权限边界，确认没有因页面重构导致的交互/路由回归。

#### Scenario: 权限不变

- **WHEN** 分别以 admin、ops-admin、qaopseat 登录
- **THEN** 管理页可见性、应用大厅落地、403 跳转与上一轮一致

### Requirement: 总评与未知项披露

报告 SHALL 给出总评（全部对齐 / 部分对齐 / 未对齐），并把 blocked 页面、unknown 项、厂商专有资源限制逐条列出，不得用「差异清零」代替「全部对齐」。

#### Scenario: 结论不夸大

- **WHEN** 仍有 blocked 或 unknown
- **THEN** 总评明确写「未完全确认」，并列出不可确认范围

## 非目标

- 不修改后端接口或鉴权逻辑。
- 不为厂商空白页臆造内容。
- 不为未知接口做破坏性测试。
- 不追求厂商专有动画/插画的像素级复刻。
