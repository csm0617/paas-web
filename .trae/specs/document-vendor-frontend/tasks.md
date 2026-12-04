# Tasks

- [x] Task 1: 定义 AI 复刻文档规范并搭建骨架
  - [x] SubTask 1.1: 创建 `docs/vendor/{schema,pages,evidence}` 目录与 `manifest.json`
  - [x] SubTask 1.2: 编写 `schema/page-spec.schema.json`，固定必填字段与枚举（align/fixed/renderer/state）
  - [x] SubTask 1.3: 编写 `README.md` 读取协议：读取顺序、JSON 优先规则、术语表、命名与证据路径规范、禁止推断未记录行为
  - [x] SubTask 1.4: 编写 `validate.mjs`：校验 schema 必填项、枚举、列宽/对齐/固定、证据文件存在性、manifest 覆盖
  - [x] SubTask 1.5: 确认取证方式：截图、DOM 计算样式、Network 抓包、操作后回显；固定视口 1440×900

- [x] Task 2: 准备多角色与测试数据档案
  - [x] SubTask 2.1: 确认门户角色与测试账号（运维管理员、席位操作员）
  - [x] SubTask 2.2: 按依赖创建测试数据：子角色 → 席位（绑定应用/子角色）→ 用户（绑定角色/席位/子角色）→ 禁用用户
  - [x] SubTask 2.3: 产出 `test-data.json`：id/key、账号、绑定关系、用途、创建顺序

- [x] Task 3: 权限管理 4 页打样（验证文档粒度）
  - [x] SubTask 3.1: 用户管理：页面 JSON + 截图 + metrics（列宽、固定列、开关、常驻添加按钮、弹窗与接口）
  - [x] SubTask 3.2: 席位管理：页面 JSON + 配置抽屉三 Tab、添加应用/子角色、导入导出
  - [x] SubTask 3.3: 子角色管理：页面 JSON + 关联用户弹窗、导入导出
  - [x] SubTask 3.4: 行为审计：页面 JSON + 筛选、列、分页
  - [x] SubTask 3.5: 运行 `validate.mjs`，确认 4 页 0 错误

- [x] Task 4: 全局概览与镜像管理取证的 JSON 化
  - [x] SubTask 4.1: 系统概览、资源统计、驾驶舱
  - [x] SubTask 4.2: 镜像构建、镜像仓库、上传记录（隐藏页）

- [x] Task 5: 应用管理取证的 JSON 化
  - [x] SubTask 5.1: 容器概览、工作负载
  - [x] SubTask 5.2: 应用配置 7 子页（应用、应用服务、基础服务、容器、服务配置、服务延迟启动、自动伸缩策略）
  - [x] SubTask 5.3: 应用门户（隐藏页，若可进入）

- [x] Task 6: 网络、存储、授权管理取证的 JSON 化
  - [x] SubTask 6.1: 服务发现、虚拟IP
  - [x] SubTask 6.2: 本地存储、持久卷、持久卷申领
  - [x] SubTask 6.3: 服务授权

- [x] Task 7: 运维管理取证的 JSON 化（分组）
  - [x] SubTask 7.1: 状态监控、资源概览、标签管理、系统服务管理
  - [x] SubTask 7.2: 框架服务
  - [x] SubTask 7.3: 平台备份还原（备份还原、数据同步）
  - [x] SubTask 7.4: 告警设置（资源/日志）与告警记录（资源/日志）
  - [x] SubTask 7.5: 白名单、地图配置（隐藏页）

- [x] Task 8: 数据库管理取证的 JSON 化
  - [x] SubTask 8.1: 数据库信息、数据库用户、SQL日志
  - [x] SubTask 8.2: 表容量（隐藏页，若可进入）

- [x] Task 9: 汇总全局档案
  - [x] SubTask 9.1: `api-inventory.json`：method/path/query/body/responseKeys/refreshAfter
  - [x] SubTask 9.2: `roles-matrix.json`：两种角色逐页的菜单/按钮/数据范围差异与截图
  - [x] SubTask 9.3: 更新 `manifest.json` 与 README 索引

- [x] Task 10: 全量覆盖校验
  - [x] SubTask 10.1: 执行 `node docs/vendor/validate.mjs`，修复全部错误
  - [x] SubTask 10.2: 核对 39 个非隐藏页 + 可进入隐藏页均有 JSON 与 evidence
  - [x] SubTask 10.3: 核对每页截图与 metrics 一一对应

- [x] Task 11: 盲复刻验证
  - [x] SubTask 11.1: 选 1 个复杂页（用户管理或席位管理）与 1 个简单页（行为审计或数据库信息）
  - [x] SubTask 11.2: 由 AI 仅读文档复刻，记录布局/列/按钮/接口差异
  - [x] SubTask 11.3: 产出 `verification.md` 并回填文档缺口

# Task Dependencies

- Task 2 依赖 Task 1
- Task 3 依赖 Task 1、Task 2（打样确认粒度）
- Task 4、5、6、7、8 依赖 Task 1、Task 2，可并行
- Task 9 依赖 Task 3-8
- Task 10 依赖 Task 3-9
- Task 11 依赖 Task 10
