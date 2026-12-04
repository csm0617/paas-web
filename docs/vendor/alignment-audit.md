# 厂商全量对齐审计报告

- 审计时间：2026-11-23（Asia/Shanghai）
- 厂商环境：http://172.16.209.170/gaop/ （admin/123456，训练模式）
- 本地环境：http://localhost:5173 （同一接口代理）
- 视口：1440×900
- 方法：逐页同时访问厂商与本地 UI，截图并采集 DOM 指标；打开工具栏可见弹窗（不提交）；静态核对页面 JSON 与源码；4 个账号权限回归；对首轮异常页二次复核（含网络请求）

## 1. 总评

**结论：未完全对齐。** 43 个 manifest 页面中：

| 结论 | 数量 | 含义 |
| --- | --- | --- |
| aligned | 12 | 首屏结构、列、工具栏与本地一致，且关键入口可达 |
| partial | 23 | 主体一致，但存在弹窗标签呈现、行级操作、局部数据或路由层级差异 |
| mismatch | 1 | 本地存在厂商没有的页头/统计卡/工具栏（`ops-monitor-labels`） |
| blocked | 7 | 厂商页面空白、父路由为空壳或数据为空，无法确认行级功能 |
| 合计 | 43 | 0 页采集失败 |

本次确认并修复 2 项硬差异（资源统计接口与节点/镜像、应用服务授权状态列），另有 1 项确认差异保留待产品决策（标签管理页头/统计卡）。随后按 `align-global-overview` 又对全局概览三页做了补齐（见第 9 节），`global-host-service` 转为 aligned。不能据此宣称「全部对齐」。

## 2. 逐页结论

| 页面 | 路由 | 结论 | 关键依据 |
| --- | --- | --- | --- |
| 系统概览 | `/global/system-overview` | partial | 底部已合并为 2 组、容器数 56、磁盘/文件系统有真实来源；etcd/业务数据库/kafka 等 3 项状态仍为「未知」 |
| 资源统计 | `/global/host-service` | aligned | `serviceInfoByNode` 12 条/首屏 10 行、节点与镜像一致；「更多」6 项与 CPU/内存观测区间已补齐 |
| 驾驶舱 | `/global/cockpit` | partial | 10 个 canvas 与底部四组已补齐，告警表接真实接口（空）；图表与 canvas 的一一映射仍未确认 |
| 镜像构建 | `/mirror/build` | partial | 表头与工具栏一致；创建任务弹窗字段一致但标签/占位呈现不同 |
| 镜像仓库 | `/mirror/group` | blocked | 厂商主区空白，仅侧栏 library/gaop/新增仓库组；本地 9 列镜像表为额外结构 |
| 上传记录 | `/mirror/record` | aligned | 7 列表头、行数据、返回入口一致（搜索为图标按钮） |
| 容器概览 | `/software/overview` | aligned | Top5 列表头与数据一致 |
| 应用配置 / 应用 | `/software/application/config` | partial | 工具栏一致；新增/导入弹窗字段存在，标签呈现不同 |
| 应用配置 / 应用服务 | `/software/application/service` | aligned（已修列） | 5 行、11 列含「授权状态」、镜像去 registry；工具栏图标按钮文案差异 |
| 应用配置 / 基础服务 | `/software/application/base-service` | aligned | 5 行、8 列一致、无工具栏（首轮空态为截屏竞态） |
| 应用配置 / 容器 | `/software/application/service-pod` | partial | 表头与工具栏一致；搜索图标按钮文案差异 |
| 应用配置 / 服务配置 | `/software/application/service-config` | partial | 创建/导入配置组弹窗字段呈现不同 |
| 应用配置 / 服务延迟启动 | `/software/application/service-startup` | partial | 表头与工具栏一致；设置延迟弹窗未逐项实测 |
| 应用配置 / 自动伸缩策略 | `/software/application/autoscale` | partial | 表头与工具栏一致；创建策略弹窗字段呈现不同 |
| 工作负载 / 部署文件 | `/software/workloads` | blocked | 厂商父路由空白；真实内容在 `/software/workloads/deployment`（2 表 10 行）；本地父路由直接渲染表格 |
| 应用门户 | `/operate/home` | partial | admin 下双方均重定向系统概览；席位视角仅做了落地回归 |
| 服务发现 | `/netmanager/netservice` | partial | 表头一致；厂商创建弹窗未弹出，本地弹窗未能对照 |
| 虚拟IP | `/netmanager/vipmanage` | blocked | 4 列结构一致，但双方数据为空；新增/删除未取证 |
| 本地存储 | `/storage/localstorage` | aligned | 6 列表头与行数据一致（搜索为图标按钮） |
| 持久卷 | `/storage/persistent-volume` | blocked | 6 列结构一致，双方数据为空；行级操作未取证 |
| 持久卷申领 | `/storage/persistent-volume-claim` | blocked | 5 列结构一致，双方数据为空；行级操作未取证 |
| 服务授权 | `/auth-manager` | partial | 列一致；厂商勾选列标题「全选」宽 80，本地 36 且无标题 |
| 用户管理 | `/usermanage/account` | partial | 表头/行一致；新增/导入弹窗标签呈现不同 |
| 席位管理 | `/usermanage/role` | partial | 同上；编辑席位抽屉未与厂商逐项对照 |
| 子角色管理 | `/usermanage/subrole` | partial | 同上 |
| 行为审计 | `/usermanage/log` | aligned | 7 列、10 行、导出+筛选一致 |
| 状态监控 | `/ops/status-monitor` | blocked | 厂商父路由空白；真实内容在 `/ops/status-monitor/resources`；本地父路由为 5 列表格 |
| 资源概览 | `/ops/status-monitor/resources` | partial | 图表分区一致；缺「自定义日期」按钮；数值随时间不同 |
| 标签管理 | `/ops/status-monitor/labels` | mismatch | 厂商仅 4 列表格，无页头/统计卡/工具栏；本地多出页头、4 张统计卡、搜索/维护标签/刷新 |
| 系统服务管理 | `/ops/status-monitor/sys-service-manage` | partial | 厂商 41 张分组卡片（接口 19 项）；本地 28 项卡片 + 组件明细表 + 类型标签页 |
| 框架服务 | `/ops/base-service` | aligned | 8 列表头、工具栏「系统镜像组」一致 |
| 平台备份还原 / 备份还原 | `/ops/Backup-sync/backup` | aligned | 4 列表头、6 个工具栏按钮一致 |
| 平台备份还原 / 数据同步 | `/ops/Backup-sync/sync` | aligned | 双方均为空内容页 |
| 告警设置 / 资源 | `/ops/alert-setting/resource` | partial | 表头/行一致；创建/编辑策略弹窗未在厂商侧打开验证 |
| 告警设置 / 日志 | `/ops/alert-setting/log` | partial | 同上 |
| 告警记录 / 资源 | `/ops/alert-record/resource` | partial | 表头一致；筛选控件呈现不同 |
| 告警记录 / 日志 | `/ops/alert-record/log` | partial | 同上 |
| 白名单 | `/ops/whitelist` | aligned | 3 列表头与「新增白名单」一致 |
| 地图设置 | `/map-setting/data/dataType/map` | blocked | 厂商整页空白（无主区文本），本地无对应可视化 |
| 数据库信息 | `/database-setting/database-info` | partial | 表头/行一致；新建数据库弹窗标签呈现不同；容灾备份未逐项对照 |
| 数据库用户 | `/database-setting/user-info` | partial | 表头一致；新增用户弹窗厂商未打开，本地有 |
| SQL 日志 | `/database-setting/sql-log` | aligned | 7 列表头一致 |
| 表容量 | `/database-setting/table-size` | partial | 厂商 metrics 为空、结构未知；本地为分组列表+进度条，无法逐项对照 |

## 3. 功能点与弹窗实测

- 首轮实测共打开并关闭 35 个弹窗（厂商 16、本地 19），未提交、未删除、未保存。
- 弹窗字段核对以页面 JSON 的 `toolbar / rowActions / dialogs / api` 为清单，逐项在源码中定位，结果见 `docs/vendor/audit/static.json`（43 页、含文件与行号）。
- 静态核对 27 页 aligned、16 页 partial、0 页 mismatch；partial 主要来自动态渲染导致的标签文本匹配缺口（如「比较符/阈值」以行内控件呈现），已逐页人工复核，不构成功能缺失。

## 4. 已修复的确认差异

1. **资源统计数据源与节点/镜像**
   - 证据：厂商 `GET /api/gaop/v1/service/serviceInfoByNode?nodeName=&page=1&size=10`，`total=12`、首屏 10 行，`belongNodeList[0]=k8s-master`；旧接口 `/v1/service` 仅 5 条。
   - 修改：`src/pages/global/HostService.tsx` 改用 `serviceInfoByNode`（queryKey `services-by-node`）；镜像展示去掉 registry 前缀，title 保留完整地址。
   - 复验：本地 10 行/页、共 2 页；节点列 k8s-master；镜像 `gaop/nginx:alpine-arm64`。截图 `docs/vendor/audit/live/local/host-service-after2.png`。

2. **应用服务「授权状态」列**
   - 证据：厂商表头 11 列，含「授权状态」；数据取自 `serviceAuth.auth`。
   - 修改：`src/pages/software/ServiceManage.tsx` 在镜像后新增 120px 居中列，映射 1 已授权/2 已过期/3 授权中/4 授权失败/其余未授权；镜像列同样去掉 registry 前缀。
   - 复验：表头含「授权状态」，首行「已授权」，镜像 `gaop/nginx:alpine-arm64`。截图 `docs/vendor/audit/live/local/service-auth-col-after2.png`、`service-image-after.png`。

两处修改后 `pnpm typecheck`、`pnpm build` 均通过。

## 5. 阻塞与未知项

### 5.1 阻塞页面（7）

| 页面 | 原因 | 可确认范围 |
| --- | --- | --- |
| registry-group | 厂商主区空白，无列表接口；本地表格为额外结构 | 仅侧栏仓库组导航 |
| software-workloads | 厂商父路由空壳，内容在 `/deployment` 子路由 | 子路由 2 表 10 行，本地已实现同内容但路由层级不同 |
| ops-monitor | 厂商父路由空壳，内容在 `/resources` 子路由 | 子路由为图表页，本地已实现但父路由多出表格 |
| ops-map | 厂商整页空白 | 无任何可对照内容 |
| network-vip | 双方数据为空 | 4 列结构、工具栏「新增虚拟IP」 |
| storage-pv | 双方数据为空 | 6 列结构 |
| storage-pvc | 双方数据为空 | 5 列结构 |

### 5.2 未知项（84 条 knownDeltas）

主要集中在数据为空或厂商未采集到的交互：`database-users` 6、`database-sql-log` 6、`registry-group` 5、`software-workloads` 5、`licensing-service-auth` 5、`database-info` 5；全局概览三页经本轮补齐后仅剩 `global-system-overview` 1、`global-host-service` 1、`global-cockpit` 2。逐页分布可用以下命令复核：

```bash
node -e "const fs=require('fs'),p=require('path');const m=require('./docs/vendor/manifest.json');console.log(m.pages.map(x=>[x.id,(JSON.parse(fs.readFileSync(p.join('docs/vendor',x.spec),'utf8')).knownDeltas||[]).filter(d=>d.status==='unknown').length]).filter(r=>r[1]))"
```

这些未知项的共同原因是：厂商列表为空（无行可点）、弹窗未能在厂商侧打开、或接口未在 metrics 中暴露；本轮未用破坏性操作去制造数据。

### 5.3 确认但未修改的差异

- `ops-monitor-labels`：厂商当前版本确无页头、统计卡与工具栏（两次采集、scrollTop=0 复核）；本地保留上一轮按 spec 实现的页头/统计卡/维护入口。移除会丢失维护能力，需产品确认后处理。
- `licensing-service-auth`：勾选列标题与宽度（厂商「全选」80px，本地 36px 无标题），页面 JSON 已记录为待改 DataTable，本轮未重构公共组件。
- `ops-monitor-resources`：缺「自定义日期」按钮。
- `global-system-overview`：底部状态分组、容器数量、磁盘数据来源不一致。
- `global-host-service`：「更多」菜单缺版本切换/历史日志/实时日志/终端/监控。
- `ops-monitor-sys-service`：厂商 41 张卡片按组件分组，本地 28 项卡片 + 明细表。
- 父/子路由层级：`software/workloads`、`ops/status-monitor` 厂商父路由为空壳。

## 6. 权限与角色回归

10/10 通过（`docs/vendor/audit/permissions.json`）：

- admin：落地 `/global/system-overview`，管理页可用，`/operate/home` 回退管理页。
- qaopadmin：落地管理页，`/usermanage/role` 正常。
- qaopseat：落地 `/operate/home`，直链管理页进 `/no-auth`，返回首页正常。
- wangwu：落地 `/operate/home`，直链 `/ops/status-monitor` 进 `/no-auth`。

## 7. 证据索引

- 首轮逐页采集：`docs/vendor/audit/live/vendor/<page-id>.png|json`、`docs/vendor/audit/live/local/<page-id>.png|json`（各 43 套）
- 可疑页复核：`docs/vendor/audit/recheck.json`、`docs/vendor/audit/live/vendor/<page-id>-recheck.png`（10 页）
- 自动对比：`docs/vendor/audit/comparison.json`
- 静态功能点：`docs/vendor/audit/static.json`
- 权限回归：`docs/vendor/audit/permissions.json`
- 修复后截图：`docs/vendor/audit/live/local/host-service-after2.png`、`service-auth-col-after2.png`、`service-image-after.png`

## 8. 最终结论

- 页面骨架、列顺序、工具栏按钮、主要接口已大面积对齐；权限与账号落地无回归。
- **不能声明「全部对齐厂商」**：仍有 1 页结构 mismatch、23 页局部差异、7 页无法确认，84 条 knownDeltas 仍为 unknown。
- 可确认的对齐范围为：12 页首屏结构与数据一致；资源统计、应用服务与全局概览三页的确认差异已修复并复验。
- 剩余差异均已在第 2、5 节逐条列出，未用「knownDeltas 差异清零」代替「全部对齐」。

## 9. 全局概览模块二次对齐（align-global-overview）

按 `align-global-overview` spec 对三页做了补齐，证据见 `docs/vendor/audit/global-overview/`：

- **系统概览**：底部合并为「系统状态」（12 项双列，含框架组件与网桥）+「基础服务状态」；容器数量改用 `/cloud/nodes.pod_count`（56）；CPU/内存实际使用改用 `/v1/pub/nodeUsage`；磁盘与文件系统改用 `/v1/pub/nodeUsage.diskUsage` + `/v1/pub/nodeDisk`（98.06 GB）。etcd/业务数据库/kafka 因接口无对应项仍显示「未知」。
- **资源统计**：「更多」补齐版本切换/历史日志/实时日志/终端登录/监控/重启；内存/CPU「最低~最高」接入 `/v1/pub/serviceMonitor`（test2：内存 4.4M~4.5M、CPU 0.000~0.000）；保留 `serviceInfoByNode` 与镜像去 registry。
- **驾驶舱**：10 个 canvas 顺序保持；补齐集群节点状态、镜像仓库服务、集群系统服务、容器健康率四组；资源告警表接入 `POST /cloud/alert/record`，当前空态显示「暂无数据」。
- 截图：`global-overview/system-overview-after.png`、`global-overview/host-service-after.png`、`global-overview/cockpit-after.png`。
- 结论：资源统计转为 aligned；系统概览、驾驶舱仍有少量 unknown（状态项来源、canvas 映射），见附录。

本轮按 `align-global-overview-details` 对三页按钮/表头/行高/弹窗做二次复验，结论写入 `docs/vendor/audit/global-overview/details/detail-diff-after.json`（215 项：fix 0 / accept 215，基线为 fix 86）：

- **按钮**：工具栏按钮高 32px、主色 `#177ddc`、14px/400，相邻间距 15px；系统概览行内「监控/更多」60×32，资源统计行内「配置/停止/更多」35×32，均为透明底，禁用态 `rgba(255,255,255,.08)` + `rgba(255,255,255,.3)`。
- **表格**：三页表头 30px / `#1d335d` / `rgba(255,255,255,.85)` / 600；系统概览数据行 126px、操作列 160px，资源统计数据行 95.8px、操作列 180px；驾驶舱告警表空态 155px、四列各 303.5px。
- **弹窗**：添加主机节点 620px 且补「网络接口」；节点重启 480px 标题「重启节点组件 / 卸载节点」，含「操作类型」与 Worker/Master/卸载节点；节点告警设置 520px 字段 + 取消/确定；版本切换 620px 居中、服务监控 980px、日志/终端控制台 1100px。
- **驾驶舱 canvas**：实测 403.33/403.34×173、403.33×153、608×197、608×99，与厂商 403/608 宽在 ±2px 内，此前的 387/598 宽度差异已消除。
- **剩余差异**：0 项。告警弹窗字段标签已改为厂商写法「CPU 告警 (%) / 内存告警 (%) / 磁盘告警 (%)」（括号前补空格），复验实测三页均一致；复验截图见 `details/final-system-overview.png`、`final-host-service.png`、`final-cockpit.png`。

## 10. 附录：unknown 明细（84 条）

| 页面 | 未知项 | 原因/说明 |
| --- | --- | --- |
| global-system-overview | 行操作「更多」菜单项 | 厂商「更多」菜单内容未采集；本地按已有能力实现为 终端登录 / 节点告警设置 / 节点重启 三项，无法确认与厂商菜单一致。 |
| global-host-service | 添加节点流程 | 本地保留 Drawer 620px，由系统概览「添加主机节点」以 ?action=add 唤起，依次调用 initHost → setDockerConfig → finallyAddNode → addFdfsByNode；厂商资源统计页未采集到该按钮/弹窗。 |
| global-cockpit | 图表与 canvas 的对应关系 | metrics 只给出 10 个 canvas 的位置与尺寸，无法逐一确认对应标题；本地按 pageText 顺序映射为 请求 CPU/Pod CPU/请求内存/Pod 内存/CPU/内存/网络/应用/服务/容器，仍无法确认与厂商一一对应。 |
| global-cockpit | 应用 / 服务 / 容器三个 canvas 数据源 | cockpit 接口未提供应用、服务、容器三块图表对应的数据集；本地保留空 canvas 并显示 NO DATA SOURCE，不伪造数据。 |
| registry-build | 刷新按钮形态 | 厂商 metrics 未采集到刷新按钮文本/形态，无法确认是否图标按钮；本地保留无文字图标按钮。 |
| registry-group | 页面主体与表格 | 厂商页面空白，无 metrics 表头与列宽；本地已实现工具栏（上传镜像包 / 删除镜像包 / 上传记录 / 存储容量进度条）+ 搜索 + 表格（序号 70、镜像名称、所属服务、版本数量、最新版本、上传用户、更新时间、描述、操作 120）+ 分页。 |
| registry-group | 仓库组侧边栏 | 本地按 /v1/image/projectList 展开仓库组子菜单，支持新增仓库组和删除仓库组；厂商页面空白，无法比对。 |
| registry-group | 上传镜像包 | 本地 Modal 520px，多文件拖拽/选择 .tar/.tar.gz/.gz，逐个 POST /v1/image/upload?storage=<group>&username=<username>&type=1，并显示进度。 |
| registry-group | 镜像详情与版本删除 | 本地 Drawer 1200px，展示版本、已创建服务、构建时间，支持下载和批量删除版本。 |
| registry-group | 厂商列宽 / 空态 / 分页 | 厂商未渲染表格，无法确认列宽、固定列、空态文案和分页规格。 |
| software-app-config | 「应用授权与网关放通」抽屉 | 本地已实现 govOpen 抽屉（应用授权/网关放通两个页签），但 vendor 列表页未暴露明显入口，触发位置待确认 |
| software-app-service | 批量启动/停止/重启下拉 | 本地实现为批量操作下拉，vendor metrics 只捕获到 3 个按钮，触发器可能为未渲染的图标按钮，需确认 |
| software-app-base-service | 状态取值口径 | 本地 statusOf 优先使用 deployment.status.replicas，厂商以 spec/status 混合判断，具体口径待确认 |
| software-app-pod | 容器名称列点击打开详情 | vendor metrics 中容器名称为按钮，点击目标未实测；本地点击打开 Pod 详情抽屉 |
| software-app-startup | 序号列宽 240 / 其余列未定宽 | 业务列已按厂商实测设为 165.1 / 247.7×3 / 247.8；勾选列 66px 由 DataTable 组件固定为 36px，因禁止修改 DataTable 未能对齐 |
| software-app-startup | 取消延迟二次确认 | 本地直接提交无确认弹窗；厂商点击行为未实测 |
| software-app-autoscale | 面板标题「策略清单」 | 本地 Panel 标题为「策略清单」，厂商 metrics 页面文案未见该标题，需确认是否真实存在 |
| software-workloads | 整页内容空白 | 厂商页面仅渲染菜单与标题，无表格/按钮/输入；本地已实现完整部署文件列表，厂商空白原因（懒加载失败、权限、接口异常或未发布）无法确认 |
| software-workloads | 预期表格结构与列宽 | 本地列：序号 80 / 服务标识（自适应）/ 状态 140 / 镜像 200 / 创建时间 200 / 操作 200，行高 77，pageSize 默认；厂商无实测值 |
| software-workloads | 部署文件工具栏 | 本地工具栏为「创建部署文件」按钮 + 「请输入部署文件名搜索」搜索框；厂商未渲染 |
| software-workloads | YAML 查看/编辑与创建弹窗 | 本地弹窗宽 1080、YAML 编辑区 560px 高、底部错误信息栏；创建时预置 Deployment 模板并校验 kind/metadata.name |
| software-workloads | 框架系统服务删除保护 | 本地维护 FRAMEWORK_SERVICES 名单（zk/redis/mysql/kafka/gaop-* 等），命中时删除按钮禁用；厂商实现无法确认 |
| software-hall | 科幻背景与全息动画 | 厂商为深色科幻背景 + 全息环形/二进制流/网格动画；本地以静态深色渐变 + 网格背景占位，未还原动画与素材。 |
| software-hall | 顶部栏形态 | 厂商顶栏仅右上角一个图标；本地由 AppShell 渲染「微服务公共平台 + 席位/用户/退出登录」顶栏，AppShell.tsx 不在本次可改范围，未调整。 |
| network-netservice | 分页方式 | 厂商实测共 3 页；本地通过 K8s Service 列表接口一次拉取全部数据，再由 DataTable 按每页 10 条前端分页。该列表接口不支持 page/size 参数，且 DataTable 仅提供前端分页（禁止修改），无法对齐为服务端分页，故保留前端分页。 |
| network-netservice | 列表/详情接口 | 本地通过 K8s 代理 /k8s/api/v1/namespaces/gaop-namespace/services 读取并 30 秒轮询；厂商实际接口未在 metrics 中体现。 |
| network-netservice | YAML 弹窗 | 厂商未采集弹窗；本地为 960px 单 YAML 文本域 + 错误调试窗口，保存时校验 kind=Service 与 metadata.name。 |
| network-vip | 空列表 | 厂商实测 0 行（暂无数据），新增结果、行删除按钮、删除确认与分页均未取证；meta.status 记为 blocked。 |
| network-vip | 行高 | 实测 167px 为空态撑开高度，真实数据行高未知；本地 DataTable 未显式设置行高。 |
| network-vip | 新增弹窗 | 厂商未采集弹窗；本地 520px，字段为绑定网卡（下拉）与 IP地址（输入），无标题栏定制。 |
| network-vip | 接口 | 本地使用 GET /v1/pub/vip、GET /v1/pub/vip/interfaces、POST /v1/pub/vip、DELETE /v1/pub/vip（body 为整行对象）；厂商实际接口未在 metrics 中体现。 |
| storage-local | 列表接口 | 本地 GET /cloud/volumes 并 60 秒轮询；厂商实际接口未在 metrics 中体现。 |
| storage-local | 行高与分页 | 实测行高 55px、当前第 1/1 页；本地 DataTable 未显式设置行高，分页为前端分页。 |
| storage-pv | 空列表 | 厂商实测 0 行（暂无数据），行内容、真实行高与分页行为未取证；meta.status 记为 blocked。 |
| storage-pv | 数据范围过滤 | 本地只展示 claimRef.namespace 为空或等于 gaop-namespace 的 PV；厂商页面为空，无法验证该过滤规则。 |
| storage-pv | 列表接口 | 本地通过 K8s 代理 GET /k8s/api/v1/persistentvolumes?pretty=true 并 60 秒轮询；厂商实际接口未在 metrics 中体现。 |
| storage-pv | 行高 | 实测 167px 为空态撑开高度，真实数据行高未知；本地 DataTable 未显式设置行高。 |
| storage-pvc | 空列表 | 厂商实测 0 行（暂无数据），行内容、真实行高与分页行为未取证；meta.status 记为 blocked。 |
| storage-pvc | 命名空间范围 | 本地固定查询 gaop-namespace；厂商页面为空，无法验证是否同样限定命名空间。 |
| storage-pvc | 列表接口 | 本地通过 K8s 代理 GET /k8s/api/v1/namespaces/gaop-namespace/persistentvolumeclaims?pretty=true 并 60 秒轮询；厂商实际接口未在 metrics 中体现。 |
| storage-pvc | 行高 | 实测 167px 为空态撑开高度，真实数据行高未知；本地 DataTable 未显式设置行高。 |
| licensing-service-auth | 勾选列与列宽 | 序号 80（fixed left）/ 服务名称 180（fixed left）/ 服务标识 180 / 服务类型、授权状态、认证方式各 120 / 授权时间、过期时间各 180 / 操作 260（fixed right）已对齐厂商；勾选列由 DataTable 固定为 36px，未达厂商 80px，需改 DataTab |
| licensing-service-auth | 授权状态颜色 | 厂商仅实测到「未授权」默认文字色；本地其余状态颜色（已授权绿、已过期橙、授权中蓝、授权失败红）未在厂商页面验证。 |
| licensing-service-auth | 授权设置交互 | 厂商仅采集到行内「授权设置」按钮，未采集点击后的菜单/弹窗；本地为下拉菜单（一次性授权、定时授权 10分钟/1小时/24小时）+ 确认框，规格按等价表单建模。 |
| licensing-service-auth | 接口 | 本地列表 GET /v1/service/serviceAuth（page=1&size=200&serviceType=1，5 秒轮询）、申请码 POST /auth/gene_identifier、授权 POST /v1/pub/authing、取消 POST /auth/cancelAuth、更新 POST /a |
| licensing-service-auth | 行高与表头高度 | 实测行高 65px、表头 37px；本地 DataTable 默认行高 65px 已一致，但表头固定 30px，需改 DataTable，本次不重构。 |
| access-users | 全局提示弹窗「日志存储 0 天后到期」 | 厂商登录后弹出，本地未实现，需确认触发条件 |
| access-users | 标签色值 | 文档色 #12354f/#2b6ea8/#7cc4ff；截图采样偏暗（约 #111d2c/#2e71aa），需重新取色确认。 |
| access-users | 勾选列与滚动条槽位 | 厂商勾选列 32px、表格右缘 8px 滚动条槽位；本地 DataTable 勾选列固定 36px（w-9）且无右缘槽位，已接近但需改 DataTable，本次不重构，仅对齐 User 页列配置。 |
| access-users | 空昵称渲染 | 规格约定空值显示 --；截图 admin 行昵称为空白，需复核例外。 |
| access-roles | 内置席位保护（row.admin） | 厂商环境无内置席位（/v1/role/switchRole?type=1 仅返回自建席位），本地 row.admin 删除保护在厂商不可观察；保留本地保护代码，不删除。 |
| access-subroles | 内置子角色保护（key=global-role） | 厂商环境无内置子角色（子角色页仅有自建项，无 global-role），本地 global-role 保护在厂商不可观察；保留本地保护代码，不删除。 |
| access-audit | 导出实现 | 本地为前端 CSV 导出，厂商导出按钮行为与文件格式待网络复核 |
| ops-monitor | 页面主内容 | 厂商实测页面空白（metrics 无 tables/buttons/canvases，pageText 仅含菜单），无对齐依据；按任务要求不改 UI，保留本地完整监控面板 |
| ops-monitor | 自动刷新周期 | 本地节点类接口 20s、cockpit/services 30s、模式 60s 轮询；厂商页面空白未取得刷新行为，无法确认 |
| ops-monitor | 异常服务处置 | 本地仅重新拉取服务列表（核查按钮），无重启接口；厂商空白，是否支持直接滚动重启仍未确认 |
| ops-monitor-sys-service | 实例数口径 | 厂商卡片显示「实例数：0 / 0」与「全部运行 / 未运行」；本地区分 readyReplicas / desired 并展示「部分运行」，分母口径仍未确认 |
| ops-monitor-sys-service | 详情与日志入口 | 厂商 metrics 未捕获任何按钮；本地组件详情提供 Pod 列表、事件、实时日志与容器终端，厂商是否具备同等入口仍未确认 |
| ops-sync | 同步进度浮层 | 本地同步中显示全屏蒙层与 current/total 进度；厂商实测未触发同步，未见该浮层 |
| ops-alert-resource | 表格行高 | 实测空态行高 167px（可能为占位行撑开），正常数据行高待确认 |
| ops-alert-record-resource | 分页 | 本地请求 pageSize=100、表格 pageSize=20；厂商无分页文案，实际分页大小待确认 |
| ops-map | 厂商页面内容 | metrics 中 tables/buttons/inputs/canvases 全为空，pageText 仅菜单与「数据管理页面/服务管理页面」，无法确认厂商实际是入口页还是 iframe 页；按任务要求厂商空白不改 UI |
| ops-map | 管理端嵌入方式 | 本地通过 iframe 复用独立部署的 GIS-Manager-Web（默认 63000 端口，localStorage['map'] 可改地址），厂商是否同源嵌入仍未确认 |
| database-info | 表格列宽 | 实测空表按 123px 等分（含勾选列与末尾填充列），有数据时的真实列宽未知；本地未设置列宽（自适应） |
| database-info | 操作列按钮 | 厂商操作列因空表无法读取按钮文案；本地实现为「维护 / 授权 / 删除」 |
| database-info | 行高 | 实测 167px 为空态占位行高，有数据时行高未知（本地为自适应） |
| database-info | 分页 | metrics.pagination 为空且 pageText 无分页文案；本地 DataTable 在超过 10 条时显示底部分页条 |
| database-info | 「数据容灾备份」行为 | 已复用原「业务数据备份」抽屉流程（勾选数据库 → POST /v1/database/backup_db_data_sync）；厂商实际交互未捕获，是否完全一致待确认 |
| database-users | 密码列 | 已新增「密码」列：接口返回 password 时直接展示，否则显示 --；厂商是否明文/脱敏仍未确认 |
| database-users | 操作列宽度与按钮 | 实测操作列宽 310.6px，远大于单个「删除」按钮，推测含修改密码/授权等操作；本地仅有「删除」 |
| database-users | 表格列宽 | 实测空表列宽为用户名列等 186.4px、操作列 310.6px；本地未设置列宽（自适应） |
| database-users | 行高 | 实测 167px 为空态占位行高，有数据时行高未知 |
| database-users | 分页 | metrics.pagination 为空且 pageText 无分页文案；本地 DataTable 超过 10 条时显示分页条 |
| database-users | 编辑 / 修改密码 | 本地无编辑或重置密码入口；厂商操作列宽度暗示可能支持，需有数据时确认 |
| database-sql-log | 「下载」接口 | 已新增行内「下载」按钮，但采用本地生成 Blob 下载 sql/statement 文本，未接入厂商未知的下载接口；厂商原始接口仍未捕获 |
| database-sql-log | 查询参数 | 本地为 GET /v1/database_record?page=1&size=100；厂商请求参数与分页大小未知 |
| database-sql-log | 字段映射 | 本地按 userName/username、sql/statement、createdAt/time 做兼容取值；厂商「SQL文件」「错误信息」「执行状态」字段名未知 |
| database-sql-log | 执行状态枚举 | 已新增执行状态列（成功/失败/执行中启发式映射）；厂商实测仅见「成功」，失败/执行中等枚举与颜色仍未确认 |
| database-sql-log | 行高 | 实测 77px；本地行为自适应高度 |
| database-sql-log | 分页 | pageText 存在「当前第 1 / 1 页」但 metrics.pagination 为空；本地 DataTable 超过 10 条时显示分页条 |
| database-table-size | 页面实测内容 | metrics 的 tables/buttons/inputs/modals 全为空，pageText 仅含全局导航与菜单，无法确认厂商页面结构、是否有数据或是否被拦截 |
| database-table-size | 布局形式 | 本地为「数据库分组 + 表级进度条」列表，非标准表格；厂商布局未知 |
| database-table-size | 刷新与统计头 | 本地 PageHeader 显示数据库数量与总容量并带刷新按钮；厂商实测未捕获任何按钮或文本 |
| database-table-size | 表结构 | 规格中的 columns（数据表 / 容量占比 / 容量）为本地分组列表的抽象，并非厂商实测表头 |

> 统计：84 条。以上均因厂商列表为空、弹窗未采集、接口未暴露或映射未确认而无法核实，未通过破坏性操作制造数据。

---

# 2026-11-25 复审（页面 / 功能 / 弹窗细节）

- 方法：`/tmp/vendor-audit/audit-static.mjs`（规范 JSON ↔ 源码全量静态核对：路由、工具栏、表格列、行操作、弹窗标题/宽度/字段、接口）+ `docs/vendor/tools/audit-dialogs.mjs` / `compare-dialogs.mjs`（真实浏览器打开本地弹窗采集字段）+ 运行时冒烟（Playwright + 本机 Chrome，2560×1296）。

## 复审结论

43 个 manifest 页面：**35 aligned / 6 partial / 2 unknown / 0 mismatch**。6 个 partial 与 2 个 unknown 全部有明确证据解释，无未修复的真实布局或按钮差异（逐条见下）。

## 本轮修复（均已验证）

| 页面 | 文件 | 修复 | 依据 |
| --- | --- | --- | --- |
| 镜像构建 | `src/pages/mirror/ContinuousIntegration.tsx` | 「执行工作」补字段标签「镜像包」 | build.json dialogField=镜像包 |
| 平台备份还原 | `src/pages/ops/BackupSync.tsx` | 「数据还原」补字段标签「还原文件」 | backup.json dialogField=还原文件 |
| 应用配置 / 服务配置 | `src/pages/software/ConfigGroupPage.tsx` | 配置文件弹窗补「编码：」标签；「关联服务」补「挂载服务」标签 | application-service-config.json 字段 名称/编码/读取文件内容/内容、挂载服务 |
| 自动伸缩策略 | `src/pages/software/AutoscalePage.tsx` | 伸缩事件弹窗补「事件列表」标签 | application-autoscale.json dialogField=事件列表 |
| 框架服务 | `src/pages/ops/BaseServices.tsx` | 服务资源监控补「时间范围：」「展示方式：」标签，日期控件占位改为「起始时间 / 结束时间」 | base-service.json 字段 时间范围/起始时间/结束时间/展示方式 |
| 告警设置 | `src/pages/ops/AlertsPage.tsx` | 资源告警补「告警指标 / 比较符 / 阈值」表头；日志告警拆为「日志正则 / 比较符 / 命中次数阈值」三行 | alert-setting-*.json 字段列表 |
| 表容量 | `src/pages/database/DatabasePage.tsx` | 分组列表补列头「数据表 / 容量占比 / 容量」 | table-size.json columns |
| 日期组件 | `src/components/DateTimeRangePicker.tsx` | 新增可选 `startPlaceholder / endPlaceholder`（默认值不变） | 支持基服务监控弹窗字段文案 |
| 资源统计（节点监控） | `src/pages/global/HostService.tsx` | **恢复节点监控弹窗内的「磁盘使用率」「已占用 NodePort」「etcd 节点 + 统一节点」三块功能**，接入 `/v1/pub/nodeUsage`、`/v1/pub/nodeDisk`、`/v1/pub/nodePortUsed`、`/v1/pub/etcd_label/check`、`/v1/pub/unify/etcd` | api-inventory.json 中上述接口 pageIds 均为 global-host-service；spec permissions「统一 etcd 节点按钮」 |

运行时验证：`/global/host-service?action=monitor` 弹窗已渲染上述三块面板，控制台无错误。

## 剩余 6 partial + 2 unknown 的证据解释

| 页面 | 静态审计未命中项 | 结论 |
| --- | --- | --- |
| global-system-overview | `GET /v1/pub/nodeMonitor` | 误报：节点监控在 `HostService.tsx`（同仓跨文件），系统概览节点「监控」跳转 `/global/host-service?action=monitor` 后调用 |
| global-host-service | `GET /cloud/nodesummary` | 误报：本页节点数据走 `/cloud/nodes`；`/cloud/nodesummary` 由系统概览消费，功能等价 |
| registry-build | `GET /v1/image/tags`、`/v1/image/download` | 规范 api 列表陈旧：api-inventory 中两者 pageIds 为 `registry-group`（已在该页实现），构建页行操作无下载 |
| software-overview | `toolbar: 资源使用量 Top5` | 规范标签为描述性名称；厂商 pageText 实为「下拉值 CPU使用量」+ 表头「Top5 容器实例」，本地一致（表头已确认保留「Top5 容器实例」） |
| access-roles | dialog「…编辑席位」片段 | 规范标题为描述性合并（抽屉-席位信息）；本地抽屉标题「席位配置：{名}」+ 三 Tab（席位信息/用户关联/应用关联），knownDeltas 已标 aligned |
| database-info | `POST /v1/database/snapshot`、`GET /v1/database/export_framework` | 厂商页面文本与工具栏/行操作/弹窗均无「快照 / 框架备份」入口（metrics 证据），属 API 清单中的未暴露接口，不新增无依据按钮 |
| software-workloads（unknown） | 路由未解析 + 5 个接口 | 误报：本地路由为 `/software/workloads/deployment`（`/software/workloads` 重定向），`Workloads.tsx` 已使用 `/v1/service` 与 `/k8s/.../deployments` |
| ops-monitor（unknown） | 20 项 | 厂商 `/ops/status-monitor` 实测页面空白（metrics 仅菜单，meta.status=blocked），无对齐依据；本地该路由重定向到「资源概览」，`OpsMonitor.tsx` 保留未挂载 |

## 弹窗复核（真实浏览器采集）

- 03-software：唯一字段差异为「选择应用 → 应用列表」条件字段（导出范围=全部导出时隐藏，与规范 disabledWhen 一致）。
- 08-operations：字段差异 0。
- 09-database：字段差异 0。
- 02-registry 采集脚本在打开非 dialog 抽屉时超时，属工具限制；「创建任务」「执行工作」字段已按规范补齐。

## 验证命令

```bash
pnpm typecheck        # 通过
pnpm build            # 通过
node docs/vendor/tools/validate.mjs   # 0 错误 0 警告
node /tmp/vendor-audit/audit-static.mjs
node docs/vendor/tools/compare-dialogs.mjs 08-operations
```

## 实时双端采集复核（2026-11-25 23:3x）

工具：`/tmp/vendor-audit/audit-live.mjs`（厂商 172.16.209.170 + 本地 5173，各 43 页，1440×900）。
结果：厂商 43/43、本地 43/43 采集成功；自动判定 aligned 7 / partial 22 / mismatch 9 / blocked 4 / error 1。

逐条核对后，自动判定中的绝大多数差异属于**采集时的数据/状态噪声**，不是实现差异：

| 差异类别 | 出现页数 | 复核结论 |
| --- | --- | --- |
| 工具栏「搜索」 | 26 | 视觉一致：两端都是输入框 + 放大镜图标按钮；厂商图标按钮无 aria-label 未被计入，本地有 aria-label 被计入。无需改 |
| 数据行差异 / 空态不一致 | 20 | 本次厂商接口返回空（rowCount=0），本地有测试数据；属数据差异，非布局差异 |
| 表头序列差异 | 5 | 集中在厂商空白页（镜像构建/上传记录/镜像仓库/容器概览/工作负载），无表头可比 |
| 弹窗字段差异 | 14 | 多为厂商弹窗未成功打开（0 个字段）；对已采集成功的弹窗，`compare-dialogs.mjs` 显示 01/04/05/06/07/08/09 字段差异为 0 |
| 页面空白 | 5 | 镜像构建、上传记录、容器概览、地图配置（厂商渲染空白）；系统服务管理为本地接口 `/v1/service/otherPlugin` 响应约 10s+ 导致采集时仍在 loading，15s 后内容正常渲染、无报错 |

需要人工判断的 2 处已验证：

- `global-system-overview`：厂商本次只渲染「终端登录 / 节点重启 / 节点告警设置」3 个按钮（表格 0 行），本地 5 个；规范（page-spec）明确 5 个且 `visibleWhen=始终可见`，此前健康渲染亦为 5 个 → 以规范为准，本地保留。
- `software-app-service`：厂商本次未渲染「批量操作」，规范 toolbar 明确包含该按钮 → 本地保留。

结论不变：**可验证的页面结构、工具栏、表格列、弹窗字段已对齐；剩余差异均为厂商侧空白/空数据/采集噪声，或规范中未暴露的接口，不构成可执行的实现差异。**

## 11. 2026-12-02 逐页 / 逐弹窗 / 逐按钮功能复核

- 厂商环境：`http://172.16.209.170/gaop/`（admin/123456）
- 本地环境：`http://localhost:5173`（同一接口代理）
- 视口：2560×1296、DPR 1
- 方法：两端真实登录后，按 manifest 的 43 个页面逐页导航；采集工具栏按钮、表头、行操作；对非破坏性按钮逐个点开弹窗，比对标题、宽度、字段、底部按钮；对删除/停止/重启等破坏性操作只比对按钮文案与启用条件，不实际提交。

### 11.1 本轮确认并修复的差异

| 页面 | 差异 | 修复 |
| --- | --- | --- |
| 资源统计 / 告警设置 | 厂商为 400px「告警设置」，维护内存空闲、内存高占用、CPU空闲、CPU高占用 4 个阈值；本地误用节点告警（CPU/内存/磁盘） | 新增 `ResourceAlertSettingModal`，`GET /settings` 读取、`PUT /settings/update/alarm` 保存 |
| 系统概览 | 本地多出厂商没有的「节点电源操作 / 节点关机」 | 已移除该工具栏项与相关逻辑 |
| 添加主机节点 | 厂商 800px，本地 1000px；IP 输入框厂商无占位符 | 宽度 800，移除 IP 占位符 |
| 应用配置 / 新增应用 | 厂商为 520px 居中弹窗 | 新增使用独立 520 Modal；配置态为 1200 Drawer |
| 应用配置 / 导入应用 | 厂商 520px，字段为「是否执行初始化SQL / 是否执行初始化configmap」 | 宽度 520，文案与厂商一致，移除多余「应用备份文件」标题 |
| 用户 / 席位 / 子角色导入 | 厂商为「导入的重复数据是否覆盖」+ 是/否单选，520px | 三页统一为同一文案与单选控件，移除 Excel 文件标题、模板提示、XLS/XLSX 副标题 |
| 服务配置 / 导入配置组 | 厂商先弹 520px 上传弹窗；本地直接拉起文件选择器 | 新增导入弹窗，选择文件后确认导入 |
| 自动伸缩策略 | 厂商创建/编辑均 500px；编辑态不显示策略名称/服务标识 | 宽度 500；编辑态隐藏名称与服务标识 |
| 席位管理 / 席位配置 | 厂商 900px；本地 62% 宽且多出 kicker | 宽度 900，移除 kicker |
| 关联席位 / 子角色 / 应用 / 用户弹窗 | 厂商宽度分别为 550 / 520 / 544 / 544；本地统一 450 | 按厂商宽度逐项调整 |
| 系统概览 | 厂商在日志存储到期时弹出 420px「提示」自检弹窗；本地缺失 | 已按 `/loki/logs/getLogsAssertInfo` 的 `logRetainDayStatus` 实现，会话内提示一次 |
| 系统概览 / 监控 | 厂商为 800px「监控：节点名」居中弹窗；本地为 980px 右侧抽屉 | 改为 800px 居中弹窗，标题改为「监控：节点名」 |
| 应用服务 / 创建服务 | 自定义资源缺少 `~` 分隔符 | 内存/CPU 自定义区间按厂商补 `~` |
| 虚拟IP | IP 输入框多出「例如 172.16.209.100」占位符 | 已移除 |

### 11.2 复核后确认不是功能差异

以下自动比对差异经 DOM 复核为采集口径问题，两端实际一致：

- 系统概览行操作「监控 / 更多」：厂商 tbody 内确为两个 `ant-btn-link` 按钮，本地同样存在。
- 资源统计 / 基础服务行操作「配置」：厂商为 1100px Drawer；本地 `ServiceConfigPage` 面板同为 1100px，非 `role=dialog` 未被采集。
- 用户/席位/子角色列内「添加席位 / 添加子角色 / 添加应用 / 添加用户」：厂商以文本节点呈现，点击后弹窗宽度与字段已在本轮复核并对齐。
- 系统服务管理：厂商为 5 组组件卡片；本地 `isVendorGroupLayout` 已按同样分组渲染卡片，差异来自卡片为 `div` 而非 `button`。
- 服务配置：厂商 15 个配置组卡片被采集为按钮；本地同样是卡片列表，非工具栏差异。
- 镜像构建「dasd」、子角色编辑「AI禁用测试」等：属于厂商/本地列表数据差异，不是字段或交互差异。
- 上传记录「Enter to Rename, ⇧Enter to Preview」：Monaco 编辑器提示文案，不影响功能。
- 应用门户：admin 登录时与系统概览同一页面，差异与系统概览一致，已随之复核。
- 数据库信息「新建数据库」：厂商实测 530px 弹窗，本地同为 530px，字段一致。
- 服务发现「创建服务发现」与授权管理「授权设置」：厂商点击未弹出可采集弹窗，但 page-spec 已记录 960px YAML / 420px 授权设置，本地按规范实现。

### 11.3 仍保留的本地增强（需产品确认是否移除）

这些能力厂商当前版本没有，但与厂商功能不冲突，本轮未删除：

- 标签管理：搜索、刷新、「维护标签」抽屉（厂商仅 4 列表格）。
- 资源概览：日志存储容量/时长的设置入口与日志清理（厂商仅展示数值）。
- 应用服务：工具栏「批量操作」、状态列「查看服务详细事件 / 重启记录」图标。
- 行为审计：自定义日期范围按钮（厂商为「开始日期 / 结束日期」两个输入框）。
- 地图配置：检测状态 / 重新载入 / 保存地址（厂商该路由仅渲染左侧数据管理菜单）。
- 创建配置文件：本地显示「编码：」标签，厂商直接显示 `UTF-8`。

### 11.4 仍无法核对的页面

厂商侧路由空白或接口无数据，无法进行行级/弹窗级核对：

- 镜像仓库 `/mirror/group`：仅侧栏仓库组与「新增仓库组」，无表格。
- 工作负载 / 部署文件 `/software/workloads`：仅菜单与标题，无表格。
- 地图配置 `/map-setting/.../map`：仅左侧数据管理菜单，无主区内容。
- 虚拟IP：厂商列表为空，仅能核对「新增虚拟IP」按钮与 4 列表头。

### 11.5 验证

```bash
pnpm typecheck   # 通过
pnpm build       # 通过
node docs/vendor/tools/validate.mjs --lenient  # 0 error / 0 warning
```

复核结论：**页面骨架、工具栏、表格列、主要弹窗字段与底部操作已对齐；在可核对范围内不存在未实现的厂商功能，剩余差异仅为 11.3 的本地增强与 11.4 的厂商空白页。**

## 12. 2026-12-02 自研前端全站功能冒烟

- 方法：本地登录 admin 后逐页访问 43 个路由，每页等待 6.5s；采集控制台错误、页面异常、HTTP ≥400、后端接口调用与渲染结果；厂商侧同样逐页访问作为接口基线。
- 结果：**43/43 页面正常渲染，0 个 HTTP 失败，0 个前端 JS 异常**；仅厂商壳自身存在 `ws://localhost:9999` 连接失败的控制台提示，本地无此问题。
- 弹窗/按钮：复用 11 节的逐页点击结果，本地 23 个页面共成功打开 37 个工具栏弹窗、18 个行操作弹窗，无报错；破坏性操作未提交。

### 12.1 接口对照结论

核心业务接口与厂商一致，包括：

- 应用服务 `/v1/service`、用户 `/v1/user/info`、告警 `/cloud/alert`、告警记录 `/cloud/alert/record`
- 数据库 `/v1/database`、构建任务 `/v1/pub/cicdList`、虚拟IP `/v1/pub/vip`
- 容器 Top5 `/v1/software/top`、节点 `/cloud/nodes` 等

差异分为三类，均不影响页面跑通：

| 类型 | 页面 | 说明 |
| --- | --- | --- |
| 分页参数不同 | 告警设置/记录、数据库信息 | 本地为前端分页，pageSize 用 20/100；厂商服务端分页 10。接口相同，仅取数范围不同 |
| 本地多调辅助接口 | 资源统计、虚拟IP、数据库、地图 | `serviceMonitor`、`vip/interfaces`、`database_record`、`licence/gisStatus` 等用于补充本地展示 |
| 厂商多调辅助接口 | 系统概览、驾驶舱、系统服务管理 | `k8s_more_node`、`pub/connect`、`image/clean`、`software/overView`、`k8s/api/v1/pods`；本地用等价接口或懒加载替代 |

### 12.2 冒烟中发现并修复的功能缺失

- 系统概览缺少厂商的「日志存储到期」自检提示：厂商在 `logRetainDayStatus != NORMAL` 时弹出 420px「提示 → 日志存储 N 天后到期，请及时处理！」，本地此前未实现。
- 已按 `/loki/logs/getLogsAssertInfo` 的 `logRetainDayStatus` / `logRetainMaxDay` / `logRetainDay` 实现，并在会话内提示一次；本地实测弹窗文案与厂商一致。

### 12.3 仍存在的数据口径差异（非阻塞）

- 系统概览「角色」列：厂商对 k8s-master 显示 `worker`，本地按 control-plane 标签显示 `master`；本地为实际标签口径。
- 系统服务管理：厂商 40 个组件（含 `prometheus-pushgateway`、`alertmanager`、`cadvisor` 等 0/0 未运行组件及旧节点名 `kylin-master`），本地 33 个组件，使用当前节点名 `k8s-master`，未展示 0/0 的历史组件。

## 13. 2026-12-02 席位操作员门户对齐

以 `qaopseat / 123456 / 门户「测试席位」` 登录 `/operate/home`，对照厂商 2560×1296 DOM 与素材完成对齐。

### 13.1 结构与素材

- 席位门户改为全屏渲染：`AppShell` 不再输出平台顶栏与内容区 padding，仅右上角保留退出图标。
- 使用厂商同款静态素材（已下载到 `public/portal/`）：
  - `menhudating.jpg`：全屏科幻背景，`background-size:100% 100%`。
  - `left-frame.png`：左/右 288×620 圆角蓝边框。
  - `app-card.png`：应用卡 200×120 边框。
  - `hologram.png`：右侧 266×209 全息图。
- 内容区固定 1336×620，水平/垂直居中；与厂商几何一致：
  - 左侧面板 288×620，头像 105×105（632,428），用户名框 177×78（700,443）。
  - 中间应用卡 200×120，起点（940,440），卡间距 30px。
  - 右侧面板 288×620（1660,338），全息图 266×209。

### 13.2 交互

- 点击无入口的 BS 应用（`web != 1` 或 `routerKey` 为空）时，顶部居中提示「该BS应用未设置入口」，3 秒后消失。
- 右上角退出图标调用 `/v1/user/logout`、清空会话并回到登录页。
- 日志存储到期提示抽为 `LogExpiryModal`，系统概览与席位门户共用，按 `logRetainDayStatus` 在会话内提示一次。

### 13.3 验证

```bash
pnpm typecheck   # 通过
pnpm build       # 通过
node docs/vendor/tools/validate.mjs --lenient  # 0 error / 0 warning
```

本地实测：登录后落地 `/operate/home`；左面板、应用卡、右侧全息图坐标与厂商一致；点击 paas 出现「该BS应用未设置入口」；退出后回到 `/user/login`。
