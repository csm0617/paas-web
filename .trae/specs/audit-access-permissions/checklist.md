# Checklist

- [x] `docs/vendor/permissions-diff.md` 存在，包含 5 类 actor（admin / ops-admin / seat-operator / seat-operator-empty / disabled-user）的能力矩阵
- [x] 矩阵覆盖用户管理、席位管理、子角色管理、行为审计四页，并标明厂商结果、本地结果、差异与证据
- [x] 明确区分 admin 与普通运维管理员：删除、禁用/启用、关联角色修改、管理他人的能力差异均有结论
- [x] 记录当前登录用户自身的保护规则（能否删除/禁用自己）与内置席位/内置子角色保护
- [x] 每条结论附取证账号与截图/metrics 路径；本地复核为 DOM 实测并已在文中注明，未取证项标注 unknown
- [x] 未对厂商执行破坏性测试（未删除/禁用 admin，未批量删除数据）
- [x] `roles-matrix.json` 增加 `ops-admin` actor 与对应页面差异
- [x] `pages/07-access/{users,roles,subroles,audit}.json` 的 `permissions.rules` 与 `knownDeltas` 已更新
- [x] 本地用户管理 admin 行的禁用/启用开关置灰，与厂商一致
- [x] 其余保护条件（admin/当前用户/dev、内置席位、global-role）与取证结论一致；无证据的保持并登记
- [x] `pnpm typecheck` 通过
- [x] `pnpm build` 通过
- [x] `node docs/vendor/tools/validate.mjs` 输出 0 错误
- [x] 未回滚仓库中用户既有的未提交改动，未修改后端接口
