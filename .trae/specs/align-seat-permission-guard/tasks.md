# Tasks

- [x] Task 1: 新增 403 无权限页 `/no-auth`
  - [x] SubTask 1.1: 新建 `src/pages/NoAuth.tsx`：标题「服务器已经收到请求，但拒绝执行。」，主体 403 + 「抱歉，您没有权限访问此页面」+「返回首页」
  - [x] SubTask 1.2: 「返回首页」按角色跳转：席位操作员 → `/operate/home`，运维管理员 → `/global/system-overview`
  - [x] SubTask 1.3: 在 `src/App.tsx` 注册 `/no-auth` 路由（位于 RequireAuth 内）

- [x] Task 2: 角色路由守卫
  - [x] SubTask 2.1: 在 RequireAuth 判断角色：门户角色为「运维管理员」视为管理端，其余视为席位操作员
  - [x] SubTask 2.2: 席位操作员访问 `/operate/home`、`/no-auth` 以外的路径 → `/no-auth`
  - [x] SubTask 2.3: 运维管理员访问 `/operate/home` → `/global/system-overview`
  - [x] SubTask 2.4: 根路径 `/` 按角色落地：席位操作员 → `/operate/home`，运维管理员 → `/global/system-overview`

- [x] Task 3: 登录落地页按角色区分
  - [x] SubTask 3.1: 登录成功后按 `result.role` 判断：非「运维管理员」→ `/operate/home`；否则保持 `r` 参数或系统概览
  - [x] SubTask 3.2: 已登录直接访问登录页时，同样按已存角色跳到正确落点

- [x] Task 4: Shell 调整
  - [x] SubTask 4.1: `/no-auth` 显示平台栏 + 模块栏，不显示左侧管理菜单
  - [x] SubTask 4.2: 席位操作员在 `/operate/home` 隐藏模块栏与左侧菜单，仅显示平台标识、当前席位、用户名与退出入口
  - [x] SubTask 4.3: 运维管理员 Shell 保持现状

- [x] Task 5: 文档回填
  - [x] SubTask 5.1: `docs/vendor/permissions-diff.md` 第 8/9 节把「席位操作员 403」「登录落地页」改为 aligned，记录本地验证
  - [x] SubTask 5.2: `roles-matrix.json` 更新 seat-operator 页面差异为本地已拦截
  - [x] SubTask 5.3: `pages/07-access/users.json` 的席位操作员路由/落地 knownDeltas 改为 aligned
  - [x] SubTask 5.4: `pages/03-software/hall.json` 的 knownDeltas 更新：落地与无管理入口 aligned，视觉重做仍 unknown

- [x] Task 6: 验证
  - [x] SubTask 6.1: admin 登录 → 系统概览；访问 `/operate/home` 自动回系统概览
  - [x] SubTask 6.2: qaopseat 登录 → `/operate/home`，无模块栏/左侧菜单；直达 `/usermanage/account` → `/no-auth`；「返回首页」回应用大厅
  - [x] SubTask 6.3: qaopadmin 登录 → 系统概览；管理页可访问；`/operate/home` 自动回系统概览
  - [x] SubTask 6.4: `pnpm typecheck`、`pnpm build`、`node docs/vendor/tools/validate.mjs` 全部通过

# Task Dependencies

- Task 2 依赖 Task 1
- Task 3 依赖 Task 1、Task 2
- Task 4 依赖 Task 2
- Task 5 依赖 Task 1-4
- Task 6 依赖 Task 5
