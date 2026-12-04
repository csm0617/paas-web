# Checklist

- [x] `/no-auth` 页面存在，标题与正文文案与厂商一致（403 / 抱歉，您没有权限访问此页面 / 返回首页）
- [x] 席位操作员访问 `/usermanage/account` 等管理页会跳转 `/no-auth`，不渲染管理内容
- [x] 席位操作员登录后落地 `/operate/home`，页面无管理模块栏与左侧管理菜单
- [x] 运维管理员访问 `/operate/home` 自动跳转 `/global/system-overview`
- [x] 根路径 `/` 按角色落地正确（席位 → 应用大厅，管理员 → 系统概览）
- [x] `/no-auth` 保留平台栏与模块栏、无左侧菜单
- [x] 「返回首页」按角色跳转正确
- [x] 运维管理员既有页面与菜单行为无回归
- [x] `docs/vendor/permissions-diff.md` 中对应两项从 diff 更新为 aligned，并记录本地验证
- [x] `roles-matrix.json`、`users.json`、`hall.json` 的差异状态已同步
- [x] `pnpm typecheck` 通过
- [x] `pnpm build` 通过
- [x] `node docs/vendor/tools/validate.mjs` 输出 0 错误
- [x] 未修改后端接口，未回滚用户既有改动
