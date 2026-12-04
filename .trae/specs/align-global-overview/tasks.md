# Tasks

- [x] Task 1: 复核三页现状与数据源
  - [x] SubTask 1.1: 采集厂商与本地 `/global/system-overview`、`/global/host-service`、`/global/cockpit` 1440×900 截图与 DOM 指标（只读）
  - [x] SubTask 1.2: 用 admin 令牌核对 `/cloud/nodes`（pod_count）、`/v1/pub/nodeUsage`、`/v1/pub/nodeDisk`、`/v1/pub/serviceMonitor`、`/api/v2/dashboards/cockpit` 实际字段
  - [x] SubTask 1.3: 确认厂商底部状态组、容器数量、磁盘/文件系统、驾驶舱四组内容的真实结构与数值口径

- [x] Task 2: 系统概览结构与状态分组对齐
  - [x] SubTask 2.1: 状态区由 3 组合并为 2 组，框架组件并入「系统状态」双列网格
  - [x] SubTask 2.2: 核对表头、列宽、行高、右侧固定操作列与厂商一致，不回归

- [x] Task 3: 系统概览节点指标接入真实数据
  - [x] SubTask 3.1: 容器数量改用 `/cloud/nodes` 的 `pod_count`（与厂商同口径），保留失败兜底
  - [x] SubTask 3.2: CPU/内存「实际使用」接入 `/v1/pub/nodeUsage`
  - [x] SubTask 3.3: 磁盘情况接入 `nodeUsage.diskUsage` + `nodeDisk` 容量；文件系统接入 `nodeDisk` 分区列表
  - [x] SubTask 3.4: 本地实测数值与厂商首屏一致或口径可解释，截图留证

- [x] Task 4: 资源统计功能点补齐
  - [x] SubTask 4.1: 「更多」菜单补齐 版本切换 / 历史日志 / 实时日志 / 终端登录 / 监控 / 重启，复用 ServiceManage 已有弹窗与抽屉
  - [x] SubTask 4.2: 内存限制、CPU 配置「最低~最高」接入 `/v1/pub/serviceMonitor`（最近 1 小时）计算
  - [x] SubTask 4.3: 打开并关闭 6 个菜单项，确认无请求错误、无写操作、列表状态正常

- [x] Task 5: 驾驶舱图表与底部内容对齐
  - [x] SubTask 5.1: 核对并修正 10 个 canvas 的标题、顺序与尺寸
  - [x] SubTask 5.2: 补齐 集群节点状态 / 镜像仓库服务 / 集群系统服务 / 容器健康率 四组
  - [x] SubTask 5.3: 资源告警表接入真实列表接口，空态显示「暂无数据」

- [x] Task 6: 文档回填与终验
  - [x] SubTask 6.1: 更新 `docs/vendor/pages/01-global/*.json` 的 knownDeltas 与接口说明
  - [x] SubTask 6.2: 更新 `docs/vendor/alignment-audit.md` 中三页结论与证据
  - [x] SubTask 6.3: `pnpm typecheck`、`pnpm build`、`node docs/vendor/tools/validate.mjs`
  - [x] SubTask 6.4: 三页修复前后截图对比，确认无新增回归

# Task Dependencies

- Task 2、3 依赖 Task 1，可并行（均改 SystemOverview，需串行合并）
- Task 4 依赖 Task 1
- Task 5 依赖 Task 1
- Task 6 依赖 Task 2-5
