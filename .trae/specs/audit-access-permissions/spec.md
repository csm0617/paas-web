# 权限管理角色差异梳理与对齐 Spec

## Why

现有权限管理只按「运维管理员 / 席位操作员」两类门户角色对齐，忽略了一个关键事实：同为运维管理员，内置 `admin` 账号的权限明显更高（不可禁用、不可删除、角色不可改），普通运维管理员账号则可被管理。需要把这类「角色内层级」差异梳理清楚，并修正本地页面里与厂商不一致的保护规则。

## What Changes

- 新增权限差异分析文档 `docs/vendor/permissions-diff.md`：以「能力矩阵」形式对比厂商与本地在 5 类账号下的表现。
- 账号分级：`admin`（内置超级管理员）、普通运维管理员、席位操作员（有席位/无席位）、禁用用户。
- 更新 `docs/vendor/roles-matrix.json`：把「运维管理员」拆成 `admin` 与 `ops-admin` 两个 actor，补充页面/按钮差异。
- 更新权限管理 4 个页面规格的 `permissions.rules` 与 `knownDeltas`：用户管理、席位管理、子角色管理、行为审计。
- 修复已确认的本地差异（最小改动）：重点是把 `admin` 行的「禁用/启用」开关按厂商置灰，并复核 admin/普通管理员/自身三类保护条件。
- **BREAKING**：无。

## Impact

- Affected specs：权限管理（用户管理、席位管理、子角色管理、行为审计）、登录与菜单可见性。
- Affected code：`src/pages/access/Users.tsx`（主要）、`Roles.tsx`、`SubRoles.tsx`、`Audit.tsx`（仅在取证确认有差异时改动）；`docs/vendor/**` 文档与证据。

## ADDED Requirements

### Requirement: 账号分级与能力矩阵

文档 SHALL 以能力矩阵列出以下 actor 在权限管理各页的能力差异：

| actor | 说明 |
| --- | --- |
| `admin` | 内置超级管理员（username=admin，不可禁用/删除，角色不可改） |
| `ops-admin` | 普通运维管理员（同为运维管理员门户角色，但可被管理） |
| `seat-operator` | 席位操作员，已绑定席位/子角色 |
| `seat-operator-empty` | 席位操作员，未绑定席位/子角色 |
| `disabled-user` | status=0 的禁用账号 |

矩阵覆盖：页面可见性、菜单、用户新增/编辑/删除/禁用启用、关联角色修改、席位与子角色绑定、导入导出、席位新增/删除/配置、子角色新增/编辑/删除、行为审计导出、隐藏页入口。

#### Scenario: admin 与普通运维管理员可区分

- **WHEN** 读者查看能力矩阵
- **THEN** 能明确 `admin` 与 `ops-admin` 在删除、禁用、角色修改、管理他人等能力上的差异，而不是笼统归为「运维管理员」

### Requirement: 厂商取证与证据

系统 SHALL 在厂商环境使用可登录的账号逐项取证：`admin`、新建的普通运维管理员（字母数字账号）、席位操作员（如 wangwu），并对关键差异保存截图或 metrics。

#### Scenario: 差异有据可查

- **WHEN** 文档声明「admin 不可禁用」或「普通管理员可被删除」
- **THEN** 对应结论有截图/metrics/DOM 证据路径，且注明取证账号与页面

### Requirement: 页面规格与角色矩阵更新

权限管理页面规格 SHALL 更新 `permissions.rules`：明确 admin、普通运维管理员、当前登录用户自身的按钮可用条件；`roles-matrix.json` SHALL 增加 `ops-admin` actor 与对应页面差异。

#### Scenario: AI 可正确实现按钮禁用

- **WHEN** AI 按规格实现用户管理行操作
- **THEN** admin 行的禁用开关/删除按钮置灰，普通管理员行可操作，当前用户自身不可删除，与厂商一致

### Requirement: 修复确认差异

对取证确认且本地不一致的 UI 保护规则，系统 SHALL 做最小修复，不重构权限模型、不改后端接口。

#### Scenario: admin 状态开关

- **WHEN** 在本地用户管理查看 admin 行
- **THEN** 禁用/启用开关置灰不可点击，与厂商 metrics 中 admin 行 `disabled=true` 一致

### Requirement: 验证与文档一致性

修复后 SHALL 通过本地浏览器验收、`pnpm typecheck`、`pnpm build`，并保持 `node docs/vendor/tools/validate.mjs` 为 0 错误。

#### Scenario: 修改不破坏既有文档与构建

- **WHEN** 完成修复并执行校验
- **THEN** 构建通过、文档校验 0 错误、权限页表现与能力矩阵一致

## 非目标

- 不修改后端权限模型或接口鉴权逻辑。
- 不对厂商执行破坏性 API 测试（如尝试删除 admin、禁用 admin）；仅做 UI 只读取证。
- 不回滚仓库中用户既有的未提交改动。
