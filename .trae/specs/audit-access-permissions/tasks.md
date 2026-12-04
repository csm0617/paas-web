# Tasks

- [x] Task 1: 建立账号分级与可登录取证账号
  - [x] SubTask 1.1: 盘点现有账号：admin、zhangsan/csm（运维管理员）、wangwu/lisi（席位操作员）、qa_ai_*（含下划线不可登录）
  - [x] SubTask 1.2: 用 admin 权限创建 `qaopadmin`（普通运维管理员）与 `qaopseat`（席位操作员，绑定测试席位/测试子角色），密码 123456
  - [x] SubTask 1.3: 更新 `docs/vendor/test-data.json`，记录新账号 id、用途与可登录门户

- [x] Task 2: 厂商取证「用户管理」的 admin 与普通管理员差异
  - [x] SubTask 2.1: admin 登录，记录 admin 行的禁用/启用开关、删除、编辑入口、角色下拉状态
  - [x] SubTask 2.2: admin 登录，记录 qaopadmin 行的禁用/启用、删除、编辑状态（验证普通管理员可被管理）
  - [x] SubTask 2.3: qaopadmin 登录，查看 admin 行与自身行：能否禁用/删除 admin、能否删除自身、角色是否可改
  - [x] SubTask 2.4: 保存截图与 metrics 证据（沿用 `__CAPTURE_NAME__` 命名）

- [x] Task 3: 厂商取证「席位管理 / 子角色管理」内置对象保护
  - [x] SubTask 3.1: 席位管理：内置席位与普通席位的删除/配置可用性，配置抽屉内按钮是否受角色影响
  - [x] SubTask 3.2: 子角色管理：内置子角色（如 global-role）的删除/编辑可用性

- [x] Task 4: 厂商取证页面与菜单层级
  - [x] SubTask 4.1: 对比 admin 与 qaopadmin 的菜单与隐藏页入口（上传记录、地图配置、表容量）
  - [x] SubTask 4.2: 行为审计页导出按钮在不同 actor 下的可用性

- [x] Task 5: 产出权限差异文档 `docs/vendor/permissions-diff.md`
  - [x] SubTask 5.1: 能力矩阵：5 类 actor × 用户/席位/子角色/审计能力，列厂商结果、本地结果、差异、证据
  - [x] SubTask 5.2: 结论分级：UI 保护 / 后端可能校验 / 待定（不做破坏性测试）

- [x] Task 6: 更新文档
  - [x] SubTask 6.1: `roles-matrix.json` 增加 `ops-admin` actor 与页面差异
  - [x] SubTask 6.2: 更新 `pages/07-access/{users,roles,subroles,audit}.json` 的 `permissions.rules` 与 `knownDeltas`

- [x] Task 7: 修复确认的本地差异（最小改动）
  - [x] SubTask 7.1: 用户管理 admin 行禁用/启用开关置灰（对齐厂商 metrics 的 disabled）
  - [x] SubTask 7.2: 按取证结果校正自己/普通管理员/内置对象保护条件；无证据的项保持现状并登记 unknown

- [x] Task 8: 验证
  - [x] SubTask 8.1: 本地浏览器逐项核对 admin / 普通管理员 / 席位操作员表现
  - [x] SubTask 8.2: `pnpm typecheck` 与 `pnpm build`
  - [x] SubTask 8.3: `node docs/vendor/tools/validate.mjs` 保持 0 错误

# Task Dependencies

- Task 2、3、4 依赖 Task 1，可并行（浏览器操作需串行）
- Task 5 依赖 Task 2、3、4
- Task 6 依赖 Task 5
- Task 7 依赖 Task 6
- Task 8 依赖 Task 7
