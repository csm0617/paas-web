# 对齐厂商「全局概览」模块 Spec

## Why

上一轮全量审计确认：全局概览模块仍有可见差异——系统概览底部状态分组与厂商不一致、容器数量/磁盘/文件系统显示「未知」；资源统计「更多」菜单能力缺失、CPU/内存观测区间为空；驾驶舱底部四组内容未实现。需要按厂商真实 UI 与接口逐项补齐。

## What Changes

- **系统概览**：状态区由 3 组改为厂商的 2 组（系统状态含框架组件、基础服务状态）；容器数量改用 `/cloud/nodes` 的 `pod_count`；CPU/内存实际使用改用 `/v1/pub/nodeUsage`；磁盘情况、文件系统接入 `/v1/pub/nodeDisk`。
- **资源统计**：行操作「更多」补齐版本切换、历史日志、实时日志、终端登录、监控、重启；内存/CPU「最低~最高」接入 `/v1/pub/serviceMonitor` 计算观测区间。
- **驾驶舱**：10 个 canvas 的标题/顺序/尺寸与厂商对齐；补齐底部「集群节点状态 / 镜像仓库服务 / 集群系统服务 / 容器健康率」四组；资源告警表接入真实列表接口。
- 回填 3 页 `knownDeltas` 与审计证据。
- 不改后端接口、不做写操作、不臆造数据。

## Impact

- Affected specs：`global-system-overview`、`global-host-service`、`global-cockpit`
- Affected code：`src/pages/global/SystemOverview.tsx`、`src/pages/global/HostService.tsx`、`src/pages/global/Cockpit.tsx`，必要时复用 `src/pages/software/ServiceManage.tsx` 已实现的弹窗/抽屉与 `src/types.ts` 类型
- 文档：`docs/vendor/pages/01-global/*.json`、`docs/vendor/alignment-audit.md`

## ADDED Requirements

### Requirement: 系统概览与厂商结构一致

系统概览 SHALL 按厂商 2026-11-23 实测结构渲染：底部仅两组状态卡片；表格列顺序、列宽、行高与右侧固定操作列不变。

#### Scenario: 底部状态卡片

- **WHEN** 打开 `/global/system-overview`
- **THEN** 底部为「系统状态」（k8s、dns、logging、monitor、apiserver、etcd、框架后端、框架前端、框架数据库、网关、网桥、框架redis，双列）与「基础服务状态」（业务数据库、镜像服务、文件存储、业务redis、kafka）
- **AND** 不再出现独立的「框架状态」第三组

#### Scenario: 节点指标有真实来源

- **WHEN** `/cloud/nodes`、`/v1/pub/nodeUsage`、`/v1/pub/nodeDisk` 返回成功
- **THEN** 容器数量显示 `pod_count` 的实际值；CPU/内存「实际使用」显示 nodeUsage 百分比；磁盘情况显示剩余百分比与存储容量；文件系统显示分区名与容量
- **AND** 接口失败时对应单元格显示 `--`，不得显示「未知」占位或伪造数值

### Requirement: 资源统计功能点补齐

资源统计 SHALL 提供与厂商一致的「更多」菜单与观测区间。

#### Scenario: 更多菜单

- **WHEN** 点击某服务行「更多」
- **THEN** 菜单包含 版本切换 / 历史日志 / 实时日志 / 终端登录 / 监控 / 重启，分别打开对应弹窗或抽屉并调用既有接口（`/v1/image/tagInfo`、`/v1/service/rollingUpdate`、`/v1/pub/serviceMonitor`、`/v1/service/reStart` 等）
- **AND** 关闭后列表状态不被破坏

#### Scenario: CPU/内存最低~最高

- **WHEN** `/v1/pub/serviceMonitor` 返回最近 1 小时序列
- **THEN** 内存限制与 CPU 配置列显示「最低~最高」实际观测值
- **AND** 无数据或请求失败时显示 `最低—~最高—`

### Requirement: 驾驶舱与厂商图表一致

驾驶舱 SHALL 按厂商 10 个 canvas 的标题/顺序/尺寸渲染，并补齐底部四组内容。

#### Scenario: 图表与底部内容

- **WHEN** 打开 `/global/cockpit` 且 `/api/v2/dashboards/cockpit` 返回成功
- **THEN** 图表标题顺序为 请求 CPU 最多服务、Pod CPU 使用率排行、请求内存最多服务、Pod 内存使用率排行、CPU、内存、网络、应用、服务、容器
- **AND** 底部显示 集群节点状态（nodeStatusList）、镜像仓库服务（harborInfo）、集群系统服务（systemService）、容器健康率（podHealthRateInfo）
- **AND** 资源告警表接入真实列表接口，空数据显示「暂无数据」

## MODIFIED Requirements

### Requirement: 全局概览页面数据口径

三页 SHALL 仅使用厂商已暴露的接口字段；不得以其它页面的近似字段替代，也不得为缺失字段伪造数据。

## 非目标

- 不修改后端接口或鉴权逻辑。
- 不执行新增/删除/启停/提交等写操作。
- 不为厂商空白页臆造内容。
- 不追求像素级动画复刻。
