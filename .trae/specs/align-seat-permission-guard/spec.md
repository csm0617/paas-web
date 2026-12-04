# 席位操作员权限与落地页对齐 Spec

## Why

`docs/vendor/permissions-diff.md` 第 8/9 节确认了本次权限梳理后仍未对齐的三项：本地没有「席位操作员访问管理页 → 403」的路由守卫、席位操作员登录后没有落地 `/operate/home` 应用大厅、管理页对席位操作员仍显示完整管理菜单。需要按厂商行为补齐这三项，让不同角色的访问边界真正一致。

## What Changes

- 新增 403 页面 `/no-auth`：标题「服务器已经收到请求，但拒绝执行。」，正文 403 + 「抱歉，您没有权限访问此页面」+「返回首页」。
- 路由守卫：
  - 席位操作员（门户角色非「运维管理员」）访问除 `/operate/home`、`/no-auth` 外的页面时，跳转 `/no-auth`。
  - 运维管理员访问 `/operate/home` 时，跳转 `/global/system-overview`。
- 登录落地：席位操作员登录后进入 `/operate/home`；运维管理员保持 `/global/system-overview`（或登录参数 `r` 指定页）。
- Shell 调整：
  - `/no-auth` 保留顶部平台栏与模块栏，不显示左侧管理菜单。
  - 席位操作员在 `/operate/home` 不显示管理模块栏与左侧管理菜单，只保留席位/用户信息与退出入口。
- 文档回填：更新 `permissions-diff.md`、`roles-matrix.json`、`pages/07-access/users.json`、`pages/03-software/hall.json` 中对应差异状态。
- **BREAKING**：无。

## Impact

- Affected specs：权限管理页面可见性、登录落地、应用大厅入口。
- Affected code：`src/App.tsx`、`src/components/layout/AppShell.tsx`、`src/pages/Login.tsx`、新增 `src/pages/NoAuth.tsx`（或等价页面）；`docs/vendor/**` 相关文档。

## ADDED Requirements

### Requirement: 403 无权限页

系统 SHALL 提供 `/no-auth` 页面，结构与厂商一致：顶部平台栏与模块栏可见，无左侧菜单；主体居中显示 403、「抱歉，您没有权限访问此页面」与「返回首页」按钮。

#### Scenario: 席位操作员访问管理页

- **WHEN** 席位操作员直接访问 `/usermanage/account`
- **THEN** 浏览器地址变为 `/no-auth`，显示 403 页面，「返回首页」回到应用大厅

#### Scenario: 返回首页

- **WHEN** 点击「返回首页」
- **THEN** 席位操作员回到 `/operate/home`，运维管理员回到 `/global/system-overview`

### Requirement: 角色路由守卫

系统 SHALL 在路由层按角色拦截：席位操作员仅可访问 `/operate/home` 与 `/no-auth`；运维管理员不可停留在 `/operate/home`。

#### Scenario: 管理员访问应用大厅

- **WHEN** 运维管理员访问 `/operate/home`
- **THEN** 自动跳转 `/global/system-overview`

#### Scenario: 未登录访问

- **WHEN** 无 token 访问任意受保护路由
- **THEN** 跳转登录页，登录后按角色落点进入

### Requirement: 登录落地页按角色区分

登录成功后 SHALL 按角色决定落点：席位操作员 → `/operate/home`；运维管理员 → `r` 参数指定页，否则 `/global/system-overview`。

#### Scenario: 席位操作员登录

- **WHEN** qaopseat 以席位操作员门户登录
- **THEN** 进入 `/operate/home`，页面不显示管理模块栏与左侧管理菜单

### Requirement: 席位操作员 Shell

席位操作员在 `/operate/home` 时，系统 SHALL 隐藏管理模块栏与左侧菜单，仅展示平台标识、当前席位、用户名与退出入口；应用大厅内容区域保持现有应用卡片能力。

#### Scenario: 无管理入口

- **WHEN** 席位操作员查看应用大厅
- **THEN** 看不到权限管理、席位管理等管理菜单；只能看到席位绑定应用

### Requirement: 文档回填与验证

实现后 SHALL 更新 `permissions-diff.md` 第 8/9 节、`roles-matrix.json` 的 seat-operator 行差异、`users.json` 与 `hall.json` 的 `knownDeltas`，并保持 `node docs/vendor/tools/validate.mjs` 为 0 错误；`pnpm typecheck`、`pnpm build` 通过。

#### Scenario: 差异状态闭环

- **WHEN** 完成实现并复核
- **THEN** 「席位操作员 403」「登录落地页」从 diff 改为 aligned，并附本地验证说明

## 非目标

- 不重做应用大厅的视觉（科幻背景、环形动画等）；本次只保证落地与无管理入口。应用大厅视觉差异保留在 `permissions-diff.md`/`hall.json` 的 knownDeltas。
- 不实现后端越权校验；后端是否二次校验仍为 unknown。
- 不处理各页面列宽/颜色等其他已登记视觉差异。
