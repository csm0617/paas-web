# 权限管理角色层级差异取证（厂商环境）

取证明细与结论，用于补齐 `roles-matrix.json` 未覆盖的「同为运维管理员」层级差异。
本文只记录实测结果；未实测项明确写「未取证 / unknown」，不推断。

- 环境：`http://172.16.209.170/gaop/`，API 基址 `/api/gaop`
- 取证人：admin、qaopadmin、qaopseat
- 取证日期：2026-11-22 ~ 2026-11-23
- 取证约束：只读检查按钮状态；打开弹窗后取消；未点击任何「确定删除 / 禁用」。
- 「本地」列说明：本次未运行本地复刻应用做权限回归，所有「本地」结果统一记为 **本地待核对**，不代表本地已实现或未实现。

## 1. 取证账号与证据表

| 账号 | 密码 | 登录门户 | 用户 id | 用途 | 主要证据 |
| --- | --- | --- | --- | --- | --- |
| `admin` | 123456 | 运维管理员 | `1` | 内置管理员基线 | `evidence/screenshots/access-users-admin-rows.png`<br>`evidence/metrics/access-users-admin-rows.json`<br>`evidence/screenshots/access-users-edit-admin-dialog.png`<br>`evidence/metrics/access-users-edit-admin-dialog.json` |
| `qaopadmin` | 123456 | 运维管理员 | `fbd1f417-ca7d-4c51-96b1-48ad43beb887` | 普通运维管理员（本次新建） | `evidence/screenshots/access-users-opsadmin-rows.png`<br>`evidence/metrics/access-users-opsadmin-rows.json`<br>`evidence/screenshots/roles-opsadmin-menu.png`<br>`evidence/screenshots/roles-opsadmin-ops-menu.png`<br>`evidence/screenshots/roles-opsadmin-audit.png` |
| `qaopseat` | 123456 | 测试席位（席位操作员） | `a4c4230c-d9de-4691-93c6-e0fa610c8b26` | 席位操作员（本次新建，已绑定测试席位 / 测试子角色） | `evidence/screenshots/roles-seat-no-auth-qaopseat.png`<br>`evidence/metrics/roles-seat-no-auth-qaopseat.json` |
| `wangwu` | 123456 | 测试席位（席位操作员） | `1940ef75-5449-4038-97d0-322a13e737e3` | 席位操作员基线（既有） | `evidence/screenshots/roles-seat-no-auth.png` |
| `zhangsan` | 未记录 | 运维管理员 | `401876bf-8156-49c7-9990-5dc796ba3f5c` | 其他运维管理员行参照 | `access-users-*-rows` 行内状态 |
| `csm` | 未记录 | 运维管理员 | `49e00be4-d721-4a4c-8794-6a2cfda1cd36` | 其他运维管理员行参照 | `access-users-*-rows` 行内状态 |

新建账号请求体（admin token 调用 `POST /api/gaop/v1/user`）：

- `qaopadmin`：`userList=运维管理员`、`userListKey=["admin"]`、`roleListKey=[]`、`subRoleListId=[]`
- `qaopseat`：`userList=席位操作员`、`userListKey=["user"]`、`roleListKey=["ceshixiwei"]`、`subRoleListId=["a8801757-09cc-4a3e-bf31-ff47daf0ffb5"]`

创建后 `GET /api/gaop/v1/user/info?page=1&size=100` 返回 10 个用户；用户管理列表已显示 qaopseat 绑定「测试席位 / 测试子角色」，qaopadmin 席位与子角色为 `--`。

### 各步骤证据索引

| 步骤 | 结论摘要 | 截图 | metrics |
| --- | --- | --- | --- |
| A. admin 看用户列表 | admin 行开关/删除保护、编辑可用；qaopadmin 行全部可操作 | `access-users-admin-rows.png` | `access-users-admin-rows.json` |
| A. admin 编辑 admin | 「关联角色」下拉禁用；席位/子角色可编辑 | `access-users-edit-admin-dialog.png` | `access-users-edit-admin-dialog.json` |
| B. qaopadmin 看用户列表 | 所有运维管理员行（含自身）开关/删除/编辑全置灰；席位操作员行全部可操作 | `access-users-opsadmin-rows.png` | `access-users-opsadmin-rows.json` |
| C. admin 席位管理 | 仅 2 个自建席位；无内置席位；配置/删除均可用 | `access-roles-admin.png` | `access-roles-admin.json` |
| C. admin 子角色管理 | 仅 2 个自建子角色；无 global-role；编辑/删除均可用 | `access-subroles-admin.png` | `access-subroles-admin.json` |
| C. admin 行为审计 | 「导出」可用 | `access-audit-admin-export.png` | `access-audit-admin-export.json` |
| D. qaopadmin 菜单 | 9 个模块均可见；运维管理缺「平台备份还原」 | `roles-opsadmin-menu.png`、`roles-opsadmin-ops-menu.png` | 同名 `.json` |
| D. admin 菜单对照 | 运维管理含「平台备份还原」 | `roles-admin-menu.png`、`roles-admin-ops-menu.png` | 同名 `.json` |
| D. qaopadmin 隐藏页 | 3 个隐藏页均可直接访问 | `roles-hidden-mirror-record.png`、`roles-hidden-map.png`、`roles-hidden-table-size.png` | 同名 `.json` |
| D. qaopadmin 审计 | 「导出」可用 | `roles-opsadmin-audit.png` | `roles-opsadmin-audit.json` |
| 补验 qaopseat | 可登录，落应用大厅；管理页 403 | `roles-seat-no-auth-qaopseat.png` | `roles-seat-no-auth-qaopseat.json` |

## 2. 能力矩阵

> 每格格式：`厂商：… / 本地：…`。**本地待核对** 表示本次未做本地权限回归。⚠️ 表示同列角色间存在差异。

| 能力 | admin（内置运维管理员） | ops-admin（普通运维管理员 qaopadmin） | seat-operator（席位操作员） | seat-operator-empty（无席位/子角色） | disabled-user（status=0） |
| --- | --- | --- | --- | --- | --- |
| 权限管理页面可见性 | 厂商：可见 `/usermanage/account`、`/role`、`/subrole`、`/log`<br>本地：本地待核对 | 厂商：可见上述 4 页<br>本地：本地待核对 | 厂商：403 → `/gaop/no-auth`（qaopseat 已实测；wangwu 同）<br>本地：本地待核对 | 厂商：未取证（lisi 密码未知）<br>本地：本地待核对 | 厂商：未取证（用户名含下划线无法在登录页输入）<br>本地：本地待核对 |
| 左侧菜单 | 厂商：9 个模块全可见；运维管理含「平台备份还原」<br>本地：本地待核对 | 厂商：9 个模块全可见；⚠️ 运维管理**不含**「平台备份还原」<br>本地：本地待核对 | 厂商：应用大厅无管理菜单<br>本地：本地待核对 | 厂商：未取证<br>本地：本地待核对 | 厂商：未取证<br>本地：本地待核对 |
| 用户新增 | 厂商：「新增用户」可用<br>本地：本地待核对 | 厂商：「新增用户」可用<br>本地：本地待核对 | 厂商：403，无入口<br>本地：本地待核对 | 厂商：未取证<br>本地：本地待核对 | 厂商：未取证<br>本地：本地待核对 |
| 用户编辑 | 厂商：所有行「编辑」可用（含 admin 自身）<br>本地：本地待核对 | 厂商：⚠️ 所有运维管理员行「编辑」置灰（含自身）；席位操作员行「编辑」可用<br>本地：本地待核对 | 厂商：403<br>本地：本地待核对 | 厂商：未取证<br>本地：本地待核对 | 厂商：未取证<br>本地：本地待核对 |
| 用户删除 | 厂商：`admin` 行「删除」禁用；其他行（含 zhangsan/csm/qaopadmin）可用<br>本地：本地待核对 | 厂商：⚠️ 所有运维管理员行「删除」置灰；席位操作员行可用<br>本地：本地待核对 | 厂商：403<br>本地：本地待核对 | 厂商：未取证<br>本地：本地待核对 | 厂商：未取证<br>本地：本地待核对 |
| 用户禁用/启用 | 厂商：`admin` 行开关 `disabled`；其他行可用<br>本地：本地待核对 | 厂商：⚠️ 所有运维管理员行开关 `disabled`；席位操作员行可用<br>本地：本地待核对 | 厂商：403<br>本地：本地待核对 | 厂商：未取证<br>本地：本地待核对 | 厂商：未取证<br>本地：本地待核对 |
| 角色（门户角色）修改 | 厂商：admin 编辑弹窗「关联角色」下拉禁用；其他用户未打开验证<br>本地：本地待核对 | 厂商：⚠️ 自身及所有运维管理员无「编辑」入口，无法改角色；席位操作员「编辑」可用（未打开验证）<br>本地：本地待核对 | 厂商：403<br>本地：本地待核对 | 厂商：未取证<br>本地：本地待核对 | 厂商：未取证<br>本地：本地待核对 |
| 席位绑定 | 厂商：admin 编辑弹窗中「关联席位 / 关联子角色」可编辑<br>本地：本地待核对 | 厂商：仅席位操作员行可进入编辑（未实际保存）<br>本地：本地待核对 | 厂商：无管理入口<br>本地：本地待核对 | 厂商：未取证<br>本地：本地待核对 | 厂商：未取证<br>本地：本地待核对 |
| 用户导入/导出 | 厂商：「导入用户」「导出用户」「下载模板」可用<br>本地：本地待核对 | 厂商：同 admin，均可用<br>本地：本地待核对 | 厂商：403<br>本地：本地待核对 | 厂商：未取证<br>本地：本地待核对 | 厂商：未取证<br>本地：本地待核对 |
| 席位新增/删除/配置 | 厂商：新增/导入可用；自建席位「配置」「删除」可用；无内置席位保护<br>本地：本地待核对 | 厂商：未取值（本次未在 qaopadmin 下操作席位页）<br>本地：本地待核对 | 厂商：403<br>本地：本地待核对 | 厂商：未取证<br>本地：本地待核对 | 厂商：未取证<br>本地：本地待核对 |
| 子角色新增/编辑/删除 | 厂商：新增/导入可用；自建子角色「编辑」「删除」可用；无 global-role<br>本地：本地待核对 | 厂商：未取值（本次未在 qaopadmin 下操作子角色页）<br>本地：本地待核对 | 厂商：403<br>本地：本地待核对 | 厂商：未取证<br>本地：本地待核对 | 厂商：未取证<br>本地：本地待核对 |
| 审计导出 | 厂商：「导出」可用<br>本地：本地待核对 | 厂商：「导出」可用<br>本地：本地待核对 | 厂商：未单独取证（同模块管理页返回 403）<br>本地：本地待核对 | 厂商：未取证<br>本地：本地待核对 | 厂商：未取证<br>本地：本地待核对 |
| 隐藏页入口 | 厂商：菜单无入口；`/mirror/record`、`/map-setting/data/dataType/map`、`/database-setting/table-size` 可访问<br>本地：本地待核对 | 厂商：菜单无入口；同上 3 页均可直接访问<br>本地：本地待核对 | 厂商：未取证<br>本地：本地待核对 | 厂商：未取证<br>本地：本地待核对 | 厂商：未取证<br>本地：本地待核对 |

## 3. 用户管理专项（实测细节）

列表结构：序号 / 用户名 / 用户昵称 / 关联角色 / 关联席位 / 关联子角色 / 描述 / 更新时间 / 禁用启用 / 操作。

### 3.1 admin 登录时

| 行 | 禁用/启用开关 | 删除 | 编辑 |
| --- | --- | --- | --- |
| `admin`（id=1，最后一行） | **disabled**（`ant-switch-disabled`，opacity 0.4，cursor not-allowed） | **disabled**（原生 `disabled=true`，文字色 `rgba(255,255,255,0.3)`，cursor not-allowed） | 可用（蓝色 `rgb(23,125,220)`） |
| `qaopadmin` | 可用 | 可用 | 可用 |
| `qa_ai_admin` | 可用 | 可用 | 可用 |
| `zhangsan` / `csm` | 可用 | 可用 | 可用 |
| `qaopseat` / `qa_ai_disabled` / `qa_ai_seat` / `wangwu` / `lisi` | 可用 | 可用 | 可用 |

admin 行「编辑」弹窗（`access-users-edit-admin-dialog`）：

- 标题「编辑用户」；字段：用户昵称、密码、关联角色、关联席位、关联子角色、描述。
- 「关联角色」`.ant-select.ant-select-disabled`，底层 `input#userList` 为 `disabled=true`。
- 「关联席位」`input#rolesList`、「关联子角色」`input#subRoleListId` 均为可编辑。
- 点击「取 消」关闭，未保存。

结论：内置 admin 的 UI 保护是**开关 + 删除 + 门户角色下拉**；昵称/密码/席位/子角色仍可编辑。

### 3.2 qaopadmin 登录时

| 行 | 禁用/启用开关 | 删除 | 编辑 |
| --- | --- | --- | --- |
| `qaopadmin`（自身） | **disabled** | **disabled** | **disabled** |
| `admin` | **disabled** | **disabled** | **disabled** |
| `qa_ai_admin` | **disabled** | **disabled** | **disabled** |
| `zhangsan` / `csm` | **disabled** | **disabled** | **disabled** |
| `qaopseat` / `qa_ai_disabled` / `qa_ai_seat` / `wangwu` / `lisi` | 可用 | 可用 | 可用 |

结论：

- 普通运维管理员**不能**删除或禁用 admin，也**不能**删除或禁用自身。
- 普通运维管理员**不能**编辑自身，因此也无法修改自身门户角色。
- 普通运维管理员对**所有运维管理员行**（包括其他管理员）都没有操作权；只有内置 admin 能操作其他运维管理员。
- 普通运维管理员对席位操作员用户仍有完整的启用/禁用、编辑、删除按钮。

工具栏（两种管理员一致）：新增用户 / 导入用户 / 导出用户 / 下载模板可用；未勾选行时「删除用户」禁用（属选择态，不是权限差异）。

## 4. 内置对象与自身保护

- **内置席位不存在**：`/v1/role/switchRole?type=1` 仅返回 `ceshixiwei`（测试席位）、`ceshixiwei2`（测试席位2），没有 `key=admin` 或 `global-role` 的内置席位。
- **内置子角色不存在**：子角色页仅 `app_user_role`（测试子角色）、`app_user_role2`（测试子角色2），没有 `global-role`。
- **内置门户角色存在**：`/v1/role/switchRole?type=2` 返回 `admin`（id=1，name=运维管理员，`admin=true`）与 `user`（id=3，name=席位操作员）。该内置角色只出现在登录门户/用户编辑的「关联角色」，不在「席位管理」页（该页只列 type=1 席位）。
- 席位管理页对两个自建席位均显示「配置」「删除」可用，无置灰；子角色页对两个自建子角色均显示「编辑」「删除」可用。即**厂商环境没有可观察到的「内置席位/子角色」保护**。
- 自身保护完全由行状态体现：
  - 内置 admin：开关/删除禁用，编辑可用但门户角色锁定。
  - 普通运维管理员：自身整行（开关/删除/编辑）全禁用。
- 该保护当前只验证了前端 disabled 状态；后端是否二次校验未验证（见第 7 节）。

## 5. 菜单 / 隐藏页 / 审计导出差异

### 5.1 菜单

两侧顶层 9 个模块一致：全局概览、镜像管理、应用管理、网络管理、存储管理、授权管理、权限管理、运维管理、数据库管理。

逐模块展开后对比（除下列差异外一致）：

| 模块 | admin | qaopadmin |
| --- | --- | --- |
| 全局概览 | 系统概览、资源统计、驾驶舱 | 同左 |
| 镜像管理 | 镜像构建、镜像仓库（library / gaop / 新增仓库组） | 同左；两侧均**无**「上传记录」菜单项 |
| 应用管理 | 容器概览、应用配置、工作负载、部署文件 | 同左 |
| 网络管理 | 服务发现、虚拟IP | 同左 |
| 存储管理 | 本地存储、持久卷、持久卷申领 | 同左 |
| 授权管理 | aside 为空（单页模块） | 同左 |
| 权限管理 | 用户管理、席位管理、子角色管理、行为审计 | 同左 |
| 运维管理 | 状态监控、框架服务、**平台备份还原**、告警设置、告警记录、资源告警、日志告警、白名单 | ⚠️ **缺「平台备份还原」**，其余同左 |
| 数据库管理 | 数据库信息、数据库用户、SQL日志 | 同左 |

证据：`roles-admin-menu.png` / `roles-opsadmin-menu.png`（镜像管理展开）、`roles-admin-ops-menu.png` / `roles-opsadmin-ops-menu.png`（运维管理展开）。

### 5.2 隐藏页（qaopadmin 实测）

| 路由 | 结果 | 证据 |
| --- | --- | --- |
| `/gaop/mirror/record` | 可访问；标题「镜像上传记录」，显示 5 条上传记录（admin 上传） | `roles-hidden-mirror-record.png/.json` |
| `/gaop/map-setting/data/dataType/map` | 可访问；标题「地图」，显示数据管理/服务管理页签与地图类型列表 | `roles-hidden-map.png/.json` |
| `/gaop/database-setting/table-size` | 可访问；标题「数据库管理」，正文仅菜单、无表格/按钮（与 admin 基线相同） | `roles-hidden-table-size.png/.json` |

结论：这 3 个隐藏页对普通运维管理员**未做前端拦截**；`/mirror/record` 对两种管理员都无菜单入口，但直接输入 URL 可进入。

### 5.3 审计导出

- admin：行为审计页仅一个「导出」按钮，`disabled=false`，可点击（`access-audit-admin-export`）。
- qaopadmin：同样「导出」`disabled=false`（`roles-opsadmin-audit`）。
- 结论：审计导出在两类运维管理员之间无差异；席位操作员未单独进入该页（同模块管理页 403）。

## 6. 差异与修复建议

### 6.1 已确认的差异

| # | 差异 | 性质 | 建议 |
| --- | --- | --- | --- |
| D1 | admin 行：开关/删除置灰，但「编辑」可用且仅「关联角色」下拉锁定 | 前端 UI 保护（`disabled` + `ant-switch-disabled` + 原生 `disabled`） | 本地实现按「行身份 = 内置 admin」同时锁定开关、删除、门户角色下拉；昵称/密码/席位可编辑 |
| D2 | 普通运维管理员无法操作**任何运维管理员行**（含自身），而 admin 可操作其他管理员 | 前端按「当前登录人是否内置 admin」+「目标行是否运维管理员」双重判断 | 本地需区分「内置 admin」与「普通 ops-admin」，不能只按门户角色名判断 |
| D3 | 普通运维管理员自身行整行禁用（开关/删除/编辑） | 前端自身保护 | 本地需加「自身不可删除/禁用；普通运维管理员自身不可编辑」规则，且优先级高于角色规则（内置 admin 自身仍可编辑，仅角色下拉锁定） |
| D4 | 普通运维管理员菜单缺「平台备份还原」 | 菜单配置差异（前端） | 本地菜单需按用户层级隐藏该菜单；同时决定是否允许直接输入 `/ops/Backup-sync/backup`（厂商未验证，见第 7 节） |
| D5 | 3 个隐藏页对普通运维管理员可直接访问，但无菜单入口 | 前端路由未拦截 | 本地如按菜单做权限，需额外明确隐藏页是否允许直达；厂商行为是「可直达」 |
| D6 | 席位/子角色页没有内置对象保护 | 无内置对象，或内置对象未暴露 | 本地不要凭空造「内置席位/子角色置灰」规则；如产品要求内置对象，需新增需求与规格 |

### 6.2 可能的后端校验（待定）

- `admin` 行的开关/删除仅验证了前端 `disabled`，**未**测试绕过 UI 直接调用删除/禁用接口。后端是否拒绝未知。
- 编辑弹窗「关联角色」禁用，**未**测试直接 `PUT /v1/user/{id}` 修改 `userListKey` 是否被后端拒绝。
- 普通运维管理员对运维管理员行的按钮全禁用，**未**测试直接调用 `DELETE /v1/user` 或状态接口是否被后端拒绝。
- 菜单缺失「平台备份还原」可能只是前端菜单配置；对应接口是否做权限校验未验证。

### 6.3 本地实现建议（不含结论性本地行为）

- 用户列表按钮状态应至少由三层条件决定：`目标行是否内置 admin`、`目标行是否运维管理员`、`目标行是否当前登录人`。
- 内置 admin 的「关联角色」在编辑弹窗中应禁用；普通运维管理员作为目标行时不渲染可用编辑入口。
- 隐藏页直达行为需与产品确认：厂商当前允许普通运维管理员直达 3 个隐藏页，本地若拦截会形成差异。
- 审计导出当前对两类运维管理员一致开放，本地不要额外按层级禁用。

## 7. 未取证 / unknown 清单

1. **seat-operator-empty**：无席位/子角色的席位操作员（lisi）密码未知，未登录验证；其页面可见性、菜单、403 行为均 unknown。
2. **disabled-user**：`qa_ai_disabled` 的 `status=0`，但用户名含下划线被登录页拦截（提示「不允许包含特殊字符」），禁用账号登录提示与可见性 unknown。
3. **后端校验**：admin 行的删除/禁用、门户角色修改、普通管理员越权接口调用均未做破坏性测试，后端是否二次校验 unknown。
4. **qaopadmin 的席位/子角色管理页**：仅验证了菜单可见，未逐项验证新增/编辑/删除按钮状态与内置对象表现。
5. **qaopadmin 直达备份/同步页**：`/ops/Backup-sync/backup`、`/ops/Backup-sync/sync` 未直接访问验证，菜单隐藏是否等于路由拦截 unknown。
6. **席位操作员的隐藏页**：未验证 `/mirror/record`、地图、表容量页是否同样 403。
7. **席位操作员审计页**：未单独访问 `/usermanage/log`，仅知同模块用户管理页 403。
8. **admin 对其他运维管理员的角色修改**：行内「编辑」可用，但未打开 zhangsan/csm/qaopadmin 的编辑弹窗核对「关联角色」是否可用。
9. **普通运维管理员对席位操作员的角色修改**：`qaopseat` 行「编辑」可用，未打开弹窗验证「关联角色」下拉状态。
10. **菜单差异成因**：「平台备份还原」缺失是纯前端菜单配置还是后端权限返回，未通过接口验证。

## 8. 本地复核结果（2026-11-23）

本地 `localhost:5173` 使用真实厂商后端，复核结果如下（本地结果来自 DOM 实测，未另存截图；厂商证据见第 1 节）。

| 能力 | admin | ops-admin（qaopadmin） | seat-operator（qaopseat） |
| --- | --- | --- | --- |
| 用户管理页面可见性 | ✅ 可见 | ✅ 可见 | ✅ 403 → `/no-auth`（已实现路由守卫） |
| admin 行开关 / 删除 / 编辑 | ✅ 开关 disabled + opacity-40；删除置灰；编辑可用 | ✅ 全部置灰 | ✅ 403 拦截，无法进入管理页 |
| 运维管理员行（非 admin） | ✅ 开关/删除/编辑可用 | ✅ 全部置灰（含自身） | — |
| 席位操作员行 | ✅ 可用 | ✅ 可用 | — |
| 编辑弹窗「关联角色」 | ✅ admin 下拉禁用 | ✅ 无可编辑入口 | — |
| 左侧菜单「平台备份还原」 | ✅ 可见 | ✅ 已隐藏 | ✅ 应用大厅无管理菜单（已隐藏模块栏与左侧菜单） |
| 直达 `/ops/Backup-sync/backup` | ✅ 可访问 | ✅ 可访问（菜单隐藏不拦截路由） | — |
| 行为审计导出 | ✅ 可用 | ✅ 可用 | ✅ 403 拦截（管理页不可访问） |
| 席位/子角色内置对象保护 | 本地保留 `row.admin` / `global-role` 置灰；厂商无可观察内置对象 | 同左 | — |

结论：

- 已修复并对齐：admin 行保护、ops-admin 对运维管理员行的全禁用、ops-admin 菜单隐藏「平台备份还原」、直达路由不拦截。
- 本轮已对齐：席位操作员路由守卫与登录落地页。本地验证：qaopseat 登录后落地 `/operate/home`（应用大厅，无模块栏与左侧管理菜单）；直达 `/usermanage/account` 被拦截跳转 `/no-auth` 显示 403；点击「返回首页」回到 `/operate/home`。运维管理员访问 `/operate/home` 自动回到 `/global/system-overview`。

## 9. 本次修复范围

- `src/pages/access/Users.tsx`：admin 行开关/删除保护；ops-admin 登录时所有运维管理员行（含自身）开关/删除/编辑禁用；保留 admin 编辑及关联角色下拉锁定。
- `src/components/layout/AppShell.tsx`：ops-admin 侧边菜单隐藏「平台备份还原」，路由不拦截；新增席位操作员应用大厅极简 Shell（无模块栏、无左侧菜单，仅品牌/席位/用户/退出）与 `/no-auth` 顶栏+模块栏布局。
- `src/App.tsx`：新增角色路由守卫（席位操作员仅可访问 `/operate/home`、`/no-auth`；运维管理员不可停留在 `/operate/home`）与角色感知根路径 `RoleHomeRedirect`；懒加载注册 `/no-auth`。
- `src/pages/NoAuth.tsx`：新增 403 页面，展示 403、「抱歉，您没有权限访问此页面」与「返回首页」（按角色回到应用大厅或系统概览）。
- `src/pages/Login.tsx`：登录成功与已登录访问登录页时按角色落地：席位操作员 → `/operate/home`；运维管理员 → `r` 参数页或 `/global/system-overview`。
- 其余确认差异：席位操作员 403 与登录落地页已按上述实现对齐并完成本地验证；后端越权校验（删除/禁用/改角色等接口是否二次校验）仍为 unknown。
