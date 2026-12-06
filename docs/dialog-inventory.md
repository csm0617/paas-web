# 弹窗清单与厂商对齐进度

> 统计口径：前端源码中 `<Modal>` / `<Drawer>` 的标题（自动扫描，含动态标题变量）。厂商侧弹窗以联调截图为准，逐项核对后在此打勾。
>
> 提示信息（Toast / Notification）的厂商清单与对齐记录见 [`vendor-prompts.md`](./vendor-prompts.md)。

## 一、厂商系统性弹窗（已知）与对齐状态

| 弹窗 | 位置 | 类型 | 当前状态 |
|---|---|---|---|
| 日志到期提示 | components/LogExpiryModal.tsx | 提示型 | 已对齐（无标题栏、图标+提示+居中蓝按钮，黑白主题） |
| 终端登录 | components/console/NodeTerminalModal.tsx | 终端窗口 | 已对齐（多页签、登录表单、黑白主题） |
| 均衡节点资源 | pages/global/SystemOverview.tsx | 表格型 | 已对齐（居中标题、重新分配、容器/服务/状态/时间/CPU/内存/操作） |
| 批量操作确认 | components/ui.tsx useConfirm | 确认型 | 已对齐（图标+标题左对齐、说明、右下取消/蓝底确定） |
| 删除确认 | 各列表 delete | 确认型 | 已对齐（布局+蓝底确定；配置组文案已按厂商） |
| 添加主机节点 | components/node/AddNodeDrawer.tsx | 表单抽屉 | 待核对 |
| 节点告警设置 | components/node/NodeAlertSettingModal.tsx | 表单弹窗 | 待核对 |
| 服务配置 | pages/software/ServiceConfigPage.tsx | 抽屉 | 已主题化，结构待核对 |
| 查看日志 | LogViewer 弹窗 | 内容型 | 待核对 |
| 创建任务 | pages/mirror/ContinuousIntegration.tsx | 表单弹窗 | 标题居中、底部居中已对齐；字段/校验待核对 |

## 二、本应用弹窗/抽屉全量清单（自动扫描）

| # | 标题 | 类型 | 文件 |
|---|---|---|---|
| 1 | 个人设置 | Modal | components/layout/AppShell.tsx |
| 2 | 快速开始 | Modal | components/layout/AppShell.tsx |
| 3 | 设置 | Modal | components/settings/PlatformSettings.tsx |
| 4 | 统一授权 | Modal | components/settings/PlatformSettings.tsx |
| 5 | 切换模式 | Modal | components/settings/PlatformSettings.tsx |
| 6 | 切换语言 | Modal | components/settings/PlatformSettings.tsx |
| 7 | editing ? `编辑应用 · ${editing.name | Modal | features/app/AppsPage.tsx |
| 8 | name | Drawer | features/cluster/NodeMonitorDrawer.tsx |
| 9 | 新建数据库实例 | Modal | features/datastore/DatabasesPage.tsx |
| 10 | 新建文件项目 | Modal | features/file/FilePage.tsx |
| 11 | tab === 'roles' ? '新建角色' : '新建子角色' | Modal | features/iam/RolesPage.tsx |
| 12 | 新建用户 | Modal | features/iam/UsersPage.tsx |
| 13 | 新建配置组 | Modal | features/workload/ConfigMapsPage.tsx |
| 14 | name // '' | Drawer | features/workload/ServiceDetailDrawer.tsx |
| 15 | 新建服务 | Modal | features/workload/ServicesPage.tsx |
| 16 | 新增席位 | Modal | pages/access/Roles.tsx |
| 17 | 新建数据库 | Modal | pages/database/DatabasePage.tsx |
| 18 | maintDb ? `数据库维护 · ${maintDb | Drawer | pages/database/DatabasePage.tsx |
| 19 | 新增数据库用户 | Modal | pages/database/DatabasePage.tsx |
| 20 | nodeName ? `监控：${nodeName | Modal | pages/global/NodeMonitorDrawer.tsx |
| 21 | 均衡节点资源 | Modal | pages/global/SystemOverview.tsx |
| 22 | 镜像名称: ${imageName} | Drawer | pages/mirror/MirrorPage.tsx |
| 23 | 添加虚拟IP | Modal | pages/net/NetworkPage.tsx |
| 24 | 维护节点标签 | Drawer | pages/ops/LabelsPage.tsx |
| 25 | 清理历史日志 | Modal | pages/ops/OpsMonitor.tsx |
| 26 | 申请码 | Modal | pages/setting/ServiceAuth.tsx |
| 27 | 创建配置组 | Modal | pages/software/ConfigGroupPage.tsx |
| 28 | 选择配置组 | Modal | pages/software/ConfigGroupPage.tsx |
| 29 | 调整副本数 | Drawer | pages/software/DeploymentDetail.tsx |
| 30 | 切换镜像版本 | Drawer | pages/software/DeploymentDetail.tsx |
| 31 | 新增文件夹 | Modal | pages/software/FileManagerPage.tsx |
| 32 | 创建服务 | Modal | pages/software/ServiceManage.tsx |
| 33 | 应用授权与网关放通 | Drawer | pages/software/SoftwareList.tsx |

## 三、对齐规则（统一口径）

1. 标题栏：居中标题 + 右上关闭；提示型弹窗可无标题栏，图标+标题在内容区。
2. 按钮：高度 30px；取消为默认样式，确定/提交为蓝底白字（禁用时淡蓝）。
3. 表格弹窗：表头与内容居中，行高 77px（与部署文件一致）。
4. 颜色：全部走 `--color-*` 主题变量，黑白主题都必须可读。
5. 提示型：图标 + 「提示」+ 文案 + 居中「确 定」，不显示底部多余按钮。

## 四、下一步

- 按「确认型 → 表单型 → 内容型」顺序逐类核对厂商截图；
- 每核对一类，在本表更新状态并补一张对比截图；
- 确认型（删除/批量/退出）数量最多，优先统一 `useConfirm` 的渲染。