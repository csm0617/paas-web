# 服务监控 UI 风格指南

本文件是自研服务监控页面的样式基线。所有数值均取自当前仓库代码；代码中未声明的项目标注为「未约定」。单位默认 px，颜色以 `src/styles/global.css` 的 `@theme` 变量或组件内实际类名为准。

术语：抽屉 / Drawer、合并显示、单独显示、容器实例、时间间隔、Pod 详情。

## 1. 概述与适用范围

适用对象为以下四个监控入口。三个列表入口共享同一套监控抽屉骨架；Pod 详情是单容器例外。

| 入口 | 源码 | 打开方式 | 监控对象 |
| --- | --- | --- | --- |
| 应用服务 | `src/pages/software/ServiceManage.tsx` | 行操作「监控」（L1163）或详情内监控（L1312） | 服务下全部 Pod |
| 软件列表 | `src/pages/software/SoftwareList.tsx` | 行操作「监控」（L1795） | 软件下全部 Pod |
| 基础服务 | `src/pages/ops/BaseServices.tsx` | 行操作「监控」（L468） | 基础服务下全部 Pod |
| Pod 详情 | `src/pages/software/PodsPage.tsx` | 行点击打开详情，再切到「监控」页签（L574-L584、L616） | 单个 Pod |

使用场景：新增监控类抽屉、资源趋势页、厂商功能复刻中的监控区块。列表表格、表单弹窗、非监控类 Drawer 不在本指南范围内。

基线原则：

- 三个列表入口的头部、控件顺序、按钮形态、图表参数必须一致，仅服务名与数据不同。
- 颜色、字号、间距、尺寸优先复用令牌或本文件记录的数值，不新增近似色。
- Pod 详情允许存在结构性例外，但四张图的标题、单位、高度、间距必须与列表入口一致；与厂商实现保持「功能对齐、视觉自研」，不追求像素一致。

## 2. 设计令牌

### 2.1 颜色

主题变量定义在 `src/styles/global.css#L10-L27`。

| 令牌 | 变量 | 值 | 监控界面用途 |
| --- | --- | --- | --- |
| paper | `--color-paper` | `#0a1622` | 页面底色、图表悬停圆点填充 |
| paper-2 | `--color-paper-2` | `#0f2133` | Drawer 背景、日期面板、下拉面板 |
| paper-3 | `--color-paper-3` | `#0c1b2a` | Drawer 底部操作栏 |
| ink | `--color-ink` | `#d8e6f3` | 正文、标题、图表第 2 系列 |
| ink-3 | `--color-ink-3` | `#9db4ca` | 次级文字、未选中按钮、标签文字 |
| mute | `--color-mute` | `#6f8aa5` | `.label`、坐标轴、状态文案、描述 |
| line | `--color-line` | `#1b3550` | 分隔线、网格基线、分段按钮外框 |
| line-strong | `--color-line-strong` | `#2b4c6d` | 输入框/下拉边框、日期面板边框 |
| signal | `--color-signal` | `#1890ff` | 选中边框、图表第 1 系列、页签选中 |
| signal-deep | `--color-signal-deep` | `#0f6fce` | 监控界面未直接使用 |
| info | `--color-info` | `#1890ff` | 图表第 3 系列（与 signal 同值） |
| danger | `--color-danger` | `#ff5c5c` | 日志连接失败 |
| ok | `--color-ok` | `#3fbf7f` | 图表第 4 系列 |
| warn | `--color-warn` | `#e6a23c` | 监控界面未直接使用 |

组件内固定色（非 `@theme` 变量）：

| 值 | 用途 | 出处 |
| --- | --- | --- |
| `#1670c2` | 选中态实心蓝：范围按钮、分段按钮、日期选中、暂停按钮 | 各监控入口内联类、`DateTimeRangePicker`、`PodsPage` |
| `#1a82dd` | 实心蓝 hover | `.btn-primary`、`.btn-signal`、暂停按钮 |
| `#2f6fa8` | 范围按钮未选中边框 | 四个入口内联类 |
| `#0d1f2f` | `.field` 背景 | `global.css#L300` |
| `#5d7892` | `.field` 占位符 | `global.css#L309` |
| `#16324b` / `#2b5578` | 默认按钮背景 / 边框 | `.btn` |
| `#0e2233` / `#cfe3f5` | Pod 详情日志框背景 / 文字 | `PodsPage.tsx#L745` |
| `#0f2131` | 日期时间列背景 | `DateTimeRangePicker.tsx#L106` |

说明：`--color-info` 与 `--color-signal` 同为 `#1890ff`，因此同一图表出现 3 条以上系列时，第 1、3 条颜色相同。这是当前令牌事实，新增图表需知悉。

### 2.2 排版

| 类 / 位置 | 字体与字号 | 行高 / 其他 | 用途 |
| --- | --- | --- | --- |
| body | sans 14px | 默认 | 全局正文（`global.css#L44-L52`） |
| `.label` | sans 12px | 1.45、字距 0.01em、`mute` | 图表标题、图例名称、面板 kicker |
| `.mono` | mono 0.95em | tabular-nums | 坐标轴、时间、等宽信息 |
| `.num` | sans | tabular-nums、600 | 数值、图表 tooltip 数值 |
| Drawer 标题 | 16px / 600 | 行高 24px、`ink` | `Drawer` 标题 |
| Drawer 描述 | 12px | 行高 16px、`mute`、单行截断 | 监控抽屉描述 |
| 图表 Y 轴 | mono 9px | `mute` | 右侧数值 |
| 图表 X 轴 | mono 8.5px | `mute` | 时间刻度 |
| 监控状态 | 12px | 居中、`mute` | 加载/空/未选完 |
| Pod 竖排页签 | 14px | — | yaml / 监控 / 日志 / 事件 |

### 2.3 间距与尺寸

| 项目 | 数值 | 出处 |
| --- | --- | --- |
| Drawer 宽度 | `calc(100vw - 40px)`，最大 920 | `ui.tsx#L850-L851`，监控入口传 `width={920}` |
| Drawer 内边距 | 头部/底部 `px-4 py-2.5`；内容 `px-4 py-3.5` | `ui.tsx#L853-L873` |
| 区块间距 | `mb-4`（16） | 范围行、日期行、容器行 |
| 时间间隔行 | `mb-3`（12） | 各入口 |
| 图表块间距 | `space-y-5`（20） | 各入口 |
| 图表标题 / 图例下间距 | `mb-2`（8） | 各入口、`charts.tsx#L130` |
| 状态区上下留白 | `py-10`（40） | 各入口 |
| 范围按钮 | 高 28（`h-7`），左右 12（`px-3`），14px | 各入口 |
| 自定义日期触发器 | 高 32（`field h-8`），宽 380（`w-[380px]`） | 各入口 |
| 日期面板 | 宽 444，内边距 12（`p-3`），单月 248，列间距 12（`gap-3`），时间列 156，时间项高 24 | `DateTimeRangePicker.tsx#L476-L494` |
| 日期面板定位高度 | 336（仅用于上下翻转判断，非 CSS 高度） | `DateTimeRangePicker.tsx#L296-L301` |
| 容器实例 Select | 宽 300；`field` 默认高 30 | 各入口、`global.css#L296-L307` |
| 合并/单独分段按钮 | `px-3 py-1`，14px | 各入口 |
| 图表高度 | 170 | 各入口 |
| 图例色块 | 16 × 2（`w-4 h-[2px]`） | `charts.tsx#L133` |
| 悬停圆点 | 半径 3 | `charts.tsx#L253` |
| Pod 竖排页签列 | 宽 68 | `PodsPage.tsx#L586` |
| 日志暂停按钮 | 32 × 32（`h-8 w-8`），圆形 | `PodsPage.tsx#L760` |

## 3. 监控抽屉骨架

### 3.1 容器与头部

- 右侧滑出抽屉，遮罩 `bg-black/55`；宽度 `w-[calc(100vw-40px)]`，`maxWidth` 由入口传入 920（`ui.tsx#L848-L851`）。
- 左边框 `border-line`，阴影 `-12px 0 40px rgba(0,0,0,0.55)`，打开动画 `drawer-in 0.22s`（`global.css#L676-L691`）。
- 头部高度由内容决定：左侧关闭按钮 28 × 28，图标 16；标题 16px/600/`ink`；描述 12px/16/`mute`，`mt-0.5`、单行截断；右侧 `actions` 默认空 div（`ui.tsx#L853-L868`）。
- 底部仅在传入 `footer` 时出现：`border-t border-line bg-paper-3 px-4 py-2.5`，右对齐，间距 8（`ui.tsx#L870-L872`）。

关于 kicker：`Drawer` 在标题容器（`<div className="min-w-0">`）内、`Dialog.Title` 之前渲染 `{kicker && <div className="label mb-1">{kicker}</div>}`（`ui.tsx#L858-L860`），即标题上方一行 12px `.label`（`mute`、下间距 4）。三个列表入口传入的 `kicker="SERVICE / MONITORING"`（`ServiceManage.tsx#L2061`、`SoftwareList.tsx#L3363`、`BaseServices.tsx#L568`）会正常显示在标题上方。

### 3.2 区域顺序

三个列表入口自上而下固定为：范围行（`mb-4`）→ 自定义时间选择器（`mb-4`，仅在自定义态出现）→ 容器实例 + 合并/单独显示（`mb-4`）→ 时间间隔（`mb-3`）→ 状态区或四张指标图。

内容区可滚动：`min-h-0 flex-1 overflow-y-auto px-4 py-3.5`（`ui.tsx#L869`）。

### 3.3 三入口一致性

| 项目 | 应用服务 | 软件列表 | 基础服务 |
| --- | --- | --- | --- |
| kicker 传参 | `SERVICE / MONITORING` | 同左 | 同左 |
| 标题 | `<服务名> 资源监控` | 同左 | 同左 |
| 描述 | `按 Pod 展示 CPU、内存、网络与磁盘 IO 趋势。指标来自 Prometheus，采样间隔约 1 分钟。` | 同左 | 同左 |
| 宽度 | 920 | 920 | 920 |
| 底部 | 「关闭」`size="sm"` | 同左 | 同左 |
| 控件与图表 | 完全同左 | 完全同左 | 完全同左 |

三者只有服务名解析函数与 queryKey 不同（`serviceKey` / `serviceNameOf` / `k8sName`），样式无差异。

## 4. 时间范围与筛选控件

### 4.1 范围按钮

固定顺序：`ONE_HOURS` 最近1小时 → `SIX_HOURS` 最近6小时 → `TWENTY_FOUR_HOURS` 最近24小时 → `SEVEN_DAY` 最近7天 → `THIRTY_DAY` 最近30天（`ServiceManage.tsx#L85-L91`、`SoftwareList.tsx#L38-L44`、`BaseServices.tsx#L20-L26`、`PodsPage.tsx#L161-L169`）。

- 默认选中 `ONE_HOURS`（各入口 `useState<MonitorRange>('ONE_HOURS')`）。
- 按钮：`inline-flex h-7 items-center border px-3 text-[14px] transition-colors`。
- 未选中：`border-[#2f6fa8] text-ink-3 hover:text-ink`。
- 选中：`border-signal bg-[#1670c2] text-white`。
- 相邻按钮使用 `-ml-px` 形成连体；「自定义日期」为首个按钮，不带负边距。
- 圆角未声明，属「未约定」。
- 点击任一范围按钮会 `setMonitorCustom(false)` 并切换 `monitorRange`。

### 4.2 自定义日期

- 点击「自定义日期」：`setMonitorCustom(true)`，同时清空起止时间 `setMonitorStart('')`、`setMonitorEnd('')`。不保留上一次区间。
- 选择器仅在 `monitorCustom` 为真时渲染，外层 `mb-4`。
- 触发器插槽：`DateTimeRangePicker className="w-[380px]"`；内部触发器为 `field h-8`、14px、左右两段输入、中间 `→`、右侧日历图标 13px（`DateTimeRangePicker.tsx#L423-L469`）。
- 面板：`w-[444px]`、`rounded border border-line-strong bg-paper-2`、`p-3`、阴影 `0 18px 48px rgba(0,0,0,0.55)`、`zIndex 220`（L471-L477）。
- 单月面板 248，星期与日期均为 7 列；日期格高 28，13px；选中日期 `bg-[#1670c2] text-white`；区间内 `bg-signal/15 text-ink`；今天 `ring-1 ring-inset ring-signal/60`（L156-L213）。
- 时间列总宽 156，内部「时/分/秒」三列；列标题 12px `mute`；列表高 156、边框 `line`、背景 `#0f2131`；每项高 24、13px `mono`；选中 `bg-[#1670c2] text-white`（L82-L124、L494-L517）。
- 右下角「确定」为 `Button size="sm" variant="signal"`（L518-L522）。
- 交互规则：先选开始日期后「确定」只确认开始时间，面板保持打开并切到结束时间；选完结束时间且 `start <= end` 才可确认并关闭（L370-L402）。支持直接键入日期时间，回车或失焦提交，非法输入回退原值（L326-L366）。未选完时监控请求不发起（`enabled: !!monitorTarget && (!monitorCustom || (!!monitorStart && !!monitorEnd))`）。

### 4.3 容器实例

- 行结构：`flex flex-wrap items-center gap-3`；左侧组 `flex items-center gap-2 text-[14px] text-ink-3`。
- 文案固定为「容器实例：」，后接 `Select`，`className="w-[300px]"`，占位符「暂无实例」。
- 选项来自监控数据 CPU 序列中的 `podName` 去重（各入口 `monitorPods`）；数据返回后自动选中第一个 Pod，并在后续数据中保留已选值（`useEffect` + `monitorPodKey`）。
- 合并显示时 `disabled`，Select 呈 `opacity-60` 与 `cursor-not-allowed`（`ui.tsx#L607-L611`）。

### 4.4 合并显示 / 单独显示

- 同一外框：`flex border border-line`，两个按钮紧邻。
- 按钮：`px-3 py-1 text-[14px] transition-colors`。
- 选中：`bg-[#1670c2] text-white`；未选中：`text-ink-3 hover:text-ink`；默认「合并显示」（`monitorMode` 初始 `'1'`）。
- 切换只改变图例名称与数据口径，不改变四张图的数量、标题、高度和间距。

### 4.5 时间间隔

- 固定文案：「时间间隔：1 分钟」。
- 样式：`mb-3 text-[14px] text-ink-3`。
- 位于容器行之后、状态/图表之前；Pod 详情无容器行，该文案直接跟在范围行/日期行之后。

## 5. 指标图表规范

### 5.1 顺序、标题与单位

四张图一图一行，顺序固定：

| 序号 | 标题（`.label mb-2`） | `AreaTrend` 单位 | 高度 | 合并显示系列 | 单独显示系列 |
| --- | --- | --- | --- | --- | --- |
| 1 | `CPU 使用量（m）` | `" m"` | 170 | `CPU` | `<Pod 名>` |
| 2 | `内存使用量（MB）` | `" MB"` | 170 | `内存` | `<Pod 名>` |
| 3 | `网络吞吐（KB/s）` | `" KB/s"` | 170 | `网络-入站`、`网络-出站` | `<Pod 名>-入站`、`<Pod 名>-出站` |
| 4 | `磁盘 IO（KB/s）` | `" KB/s"` | 170 | `磁盘-读`、`磁盘-写` | `<Pod 名>-读`、`<Pod 名>-写` |

单位字符串带前导空格，用于 tooltip 数值拼接。图表 SVG 高度为 170（含上下内边距），扣除 `top 16 + bottom 24` 后绘图区高 130；图例位于 SVG 之外、图表上方。

### 5.2 布局

- 容器：`div.space-y-5`，每张图一个 `div`。
- 标题：`div.label mb-2`。
- 图例：`mb-2 flex flex-wrap items-center gap-4`；每项 `flex items-center gap-1.5`；色块 `h-[2px] w-4`；名称使用 `.label`（`charts.tsx#L129-L137`）。

### 5.3 AreaTrend 参数

组件实现见 `src/components/charts.tsx#L87-L301`。

| 参数 | 值 |
| --- | --- |
| 内边距 | `top 16 / right 34 / bottom 24 / left 8` |
| 最小 SVG 宽度 | `Math.max(280, 容器实测宽度)`；未测量前默认 640 |
| 自动 Y 上限 | `max(数据最大值, 1) × 1.15`（可被 `yMax` 覆盖，监控页未传） |
| 纵向档位 | `ticks = 4`，即 5 个刻度值、4 段 |
| Y 轴格式化 | 值 ≥ 100 保留 0 位小数，否则 1 位 |
| 网格 | 基线实线、`line`、1px、透明度 0.9；其余 `2 5` 虚线、透明度 0.55 |
| 面积渐变 | 系列色 0.18 → 0 |
| 折线 | 1.7px、圆头；`strokeDasharray` 默认无，`dashed` 时为 `4 4` |
| 数据点 | 点数 ≤ 40 时绘制，半径 1.6、透明度 0.75 |
| 系列色序 | `signal` → `ink` → `info` → `ok`，超过 4 条循环 |

### 5.4 坐标轴

- 右侧 Y 轴：`fontSize=9`、`fontFamily=var(--font-mono)`、`fill=var(--color-mute)`；x 固定在绘图区右缘 + 6，y 偏移 +3。
- X 轴：`fontSize=8.5`、`mono`、`mute`；y 固定在 `height - 6`；刻度取 6 个位置 `round(k * (count - 1) / 5)`（`k = 0..5`，去重），首个 `textAnchor="start"`、末个 `"end"`、其余 `"middle"`。
- 网格横线从 `pad.left` 画到 `w - pad.right`。

### 5.5 悬停

- 通过透明 `rect` 捕获鼠标位置，按比例换算最近数据点索引；移出清除。
- 悬停竖线：`ink`、1px、`2 3` 虚线、透明度 0.5，只有竖向虚线；每条系列在对应位置绘制半径 3 的圆点（填充 `paper`、描边系列色、1.6px）。
- Tooltip：绝对定位，`border border-ink bg-paper px-2 py-1.5`，阴影 `3px 3px 0 rgba(21,24,27,0.12)`，左边距限制在 `[8, 宽度-130]`、顶部 18；首行时间 `mono 12px mute`（取第一条系列 `tip`），后续每行系列色块 6 × 6、名称 12px `ink-3`、数值 `num 14px ink` 保留 1 位小数并拼接单位。

### 5.6 系列命名与数据口径

| 模式 | 计算函数 | 名称 | 口径 |
| --- | --- | --- | --- |
| 合并显示 | `sumTrend` | 固定名称（CPU / 内存 / 网络-入站 / 网络-出站 / 磁盘-读 / 磁盘-写） | 按时间戳累加全部 Pod 的值 |
| 单独显示 | `monitorTrend(..., pod)` | 接口 `podName`；缺失时 `SERIES n` | 仅所选 Pod；同一 `podName` 去重；列表入口最多保留 4 条序列，并追加 `-入站/-出站/-读/-写` |

单位换算（各入口一致）：CPU × 1000 → m；内存 ÷ 1024 ÷ 1024 → MB；入站/出站网络 ÷ 1024 → KB/s；磁盘读/写 ÷ 1024 → KB/s。

合并显示时网络与磁盘图各 2 条系列；单独显示时网络/磁盘图最多 8 条（入站 4 + 出站 4 或读 4 + 写 4），颜色按 4 色循环。

### 5.7 横轴时间

列表三入口按返回数据的时间跨度选择标签格式（`ServiceManage.tsx#L173-L182`）：

| 数据跨度 | X 轴标签 | Tooltip 时间 |
| --- | --- | --- |
| < 1 天 | `HH:mm` | `YYYY-MM-DD HH:mm:ss` |
| ≥ 1 天且 < 7 天 | `MM-DD HH:mm` | 同上 |
| ≥ 7 天 | `MM-DD` | 同上 |

跨度由数据点的最早/最晚时间计算，不由按钮文案直接决定。Pod 详情监控同样按此规则选择标签格式（`PodsPage.tsx#L80-L122` 的 `monitorTrend`），已与列表入口对齐。

## 6. 状态与文案

三个列表入口的状态区统一为 `py-10 text-center text-[12px] text-mute`。

| 状态 | 触发条件 | 文案 | 样式 |
| --- | --- | --- | --- |
| 未选完自定义时间 | `monitorCustom && (!start || !end)` | `请选择起止时间` | 12px、`mute`、居中、`py-10`、不发起请求 |
| 加载中（列表） | `monitorQuery.isLoading` | `正在采集服务指标…` | 同上 |
| 加载中（Pod 监控，明确例外） | `podMonitorQuery.isLoading` | `正在采集容器指标…` | 同上 |
| 无数据 | 六个指标数组均为空 | `该时间范围内暂无监控数据` | 同上 |
| 日志连接中 | `logState === 'connecting' && !logText` | `正在连接日志…` | `py-16`、14px、`font-sans`、`mute` |
| 日志失败 | `logState === 'error'` | `日志连接失败，请确认 Pod 处于运行状态` | `py-16`、14px、`danger` |
| 日志为空 | 已连接但无内容 | `暂无日志` | 日志框内正文 |
| 事件为空 | 事件列表为空 | `暂无事件` | `py-16`、14px、`mute` |

行为约定：

- 点击「自定义日期」立即清空起止时间，界面马上进入「请选择起止时间」，不保留上一次区间。
- 起止时间不完整时不发请求；补全后自动请求。
- 打开或切换监控对象（`monitorTarget` 变化）时，范围、自定义态、起止时间、显示模式、容器实例全部重置：`ONE_HOURS`、`false`、空、空、`合并显示`、空。关闭抽屉本身不触发重置，但下次打开会重新执行该重置。

## 7. Pod 详情（容器监控）

### 7.1 抽屉与页签

- 抽屉宽度 920，标题 `Pod详情：<Pod 名>`，无 kicker、无描述、无底部按钮（`PodsPage.tsx#L574-L584`）。
- 内容为左右结构：左侧竖排页签列 + 右侧内容区（`flex h-full`）。
- 页签列：`w-[68px] flex-none flex-col gap-1 border-r border-line pt-1`（L586）。
- 页签项：`border-l-2 px-3 py-2 text-left text-[14px] transition-colors`；选中 `border-signal text-signal`，未选中 `border-transparent text-ink-3 hover:text-ink`（L598-L603）。
- 页签顺序固定：`yaml`、`监控`、`日志`、`事件`；打开详情默认 `yaml`，关闭详情重置回 `yaml`。
- 右侧内容：`min-w-0 flex-1 pl-3`（L609）。

### 7.2 监控页签

- 结构与列表入口相同：范围按钮行 →（可选）自定义日期 → 时间间隔 → 状态/四图。
- 不提供容器实例下拉，不提供合并/单独切换；监控对象由抽屉上下文固定为当前 Pod。
- 请求额外传 `podName`：`namespace`、`name=podName`、`podName`；自定义范围传 `queryTimeType=false` 与 `start/end`，预设范围传 `queryTimeType=true` 与 `timeType`（L348-L374）。
- 四张图标题、单位、高度 170、`space-y-5`、标题 `label mb-2` 与列表入口一致（L679-L726）。
- 图例名称来自接口 `podName`，即「单独显示」语义。

### 7.3 日志页签

- 顶部容器选择：文案「容器：」14px `ink-3`，后接 `Select`，`className="min-w-0 flex-1"`，占位符「暂无容器」（L731-L741）。
- 选项来自 `detail.spec.containers` 的名称列表；默认选中第一个，若当前值不在列表中则回退第一个（L242-L246）。
- 日志框：`h-full overflow-auto border border-line bg-[#0e2233] px-3 py-2 font-mono text-[12px] leading-[18px] text-[#cfe3f5]`（L742-L745）。
- 实时流：SockJS，地址为 `${API_BASE}/logs?pod=...&container=...&namespace=...`；进入页签后延迟 300ms 建立连接；收到内容先 `stripAnsi`（L256-L312）。
- 暂停/继续按钮：右下角绝对定位 `bottom-3 right-3`，32 × 32 圆形，`bg-[#1670c2]`、白字、`shadow-[0_4px_12px_rgba(0,0,0,0.45)]`、hover `#1a82dd`；图标 14px，暂停显示 `Pause`，继续显示 `Play`（L755-L763）。
- 暂停：新日志写入内存缓冲，不渲染；缓冲超过 900,000 字符时仅保留最后 700,000 字符；暂停期间不自动滚动。
- 继续：一次性追加缓冲内容，随后因 `logText` 变化触发自动滚动到底部（L314-L336）。
- 切换容器或再次进入日志页签会清空日志、重置状态并重连；离开日志页签或关闭详情会关闭连接（日志文本不清空，但不可见）。
- 状态文案见第 6 节。

### 7.4 其他页签

- `yaml`：等宽 12px、行高 18、带行号，背景 `#0e2233`（L110-L145）。
- `事件`：`h-full space-y-2 overflow-y-auto`，单条事件 `border border-line px-3 py-2`，原因列宽 120，Warning 用 `danger`，其余用 `ok`（L767 起）。

## 8. 差异与例外

### 8.1 三个列表入口

应用服务、软件列表、基础服务应保持零样式差异。核对结果：kicker 传参、标题模板、描述文案、宽度 920、关闭按钮、范围按钮、日期选择器、容器实例、合并/单独、时间间隔、状态文案、四图标题/单位/高度/间距全部一致；差异仅在服务名解析与请求 queryKey。

### 8.2 Pod 详情例外

| 项目 | 列表入口 | Pod 详情 |
| --- | --- | --- |
| kicker / 描述 / 底部关闭 | 有 kicker（已渲染）、有描述、有底部「关闭」 | 无 |
| 头部 | 标题 + 描述 + 空 actions 区 | 标题 `Pod详情：<Pod 名>`，无描述；页签在内容区 |
| 容器实例下拉 | 有，宽 300 | 无 |
| 合并 / 单独显示 | 有，默认合并 | 无，固定单 Pod 语义 |
| 加载文案 | `正在采集服务指标…` | `正在采集容器指标…` |
| X 轴标签 | 随数据跨度变为 `HH:mm` / `MM-DD HH:mm` / `MM-DD` | 同左（已对齐） |
| 单图系列上限 | 单独显示最多 4 条（`slice(0, 4)`） | 未限制上限，按接口返回去重（单 Pod 每指标 1 条，无实际影响） |
| 页面容器 | Drawer 直接滚动 | 左右分栏 + 页签内容独立滚动 |

### 8.3 与厂商实现的刻意差异

- 保留自研深色风格与 `paper / ink / line / signal` 令牌，不复用厂商浅色或中性灰体系。
- 图表使用自研 SVG `AreaTrend`，不引入厂商图表组件或第三方图表依赖。
- 日期范围使用自研 `DateTimeRangePicker`，保持 380 触发器、444 面板与自研时间列交互。
- 功能与信息架构对齐厂商，视觉效果以本指南为准；不宣称像素一致。

### 8.4 核对发现与修订

1. 已修正：`Drawer` 此前接收 `kicker` 但未渲染，现已在标题容器内、`Dialog.Title` 之前渲染 12px `.label`（`ui.tsx#L858-L860`），三个入口的 `SERVICE / MONITORING` 正常显示。
2. 明确例外：Pod 详情监控加载文案为 `正在采集容器指标…`（`PodsPage.tsx#L669`），列表入口为 `正在采集服务指标…`，两者不同属预期。
3. 已对齐：Pod 详情 `monitorTrend` 现按数据跨度选择 X 轴标签 `HH:mm` / `MM-DD HH:mm` / `MM-DD`（`PodsPage.tsx#L80-L122`），不再固定 `HH:mm`。
4. 备注：Pod 详情 `monitorTrend` 未做 `slice(0, 4)` 限制，与应用服务单独显示最多 4 条不同（`ServiceManage.tsx#L148`）；单 Pod 每指标仅 1 条，无实际影响。
5. 规格原文「悬停显示虚线十字」不准确：实际只有竖向虚线指示线，没有横向虚线，另在每条系列对应位置绘制半径 3 的描边圆点（`charts.tsx#L233-L261`）。
6. 规格原文「Y 轴 5 档网格」表述不精确：代码为 `ticks = 4`，渲染 5 个刻度值、4 段区间，除基线外为虚线网格；本指南统一采用「5 个刻度值（4 段区间）」。

## 9. Do / Don't

Do：

- 新监控抽屉直接复用 `Drawer`，宽度 920，底部放「关闭」`size="sm"`。
- 范围按钮使用 `h-7 px-3`、14px、`#1670c2` 选中态和 `-ml-px` 连体。
- 自定义日期触发器保持 380 宽、`field h-8`；点击时清空起止时间。
- 容器实例使用 300 宽 `Select`，合并显示时禁用。
- 四图顺序、标题、单位、170 高度、`space-y-5`、`label mb-2` 保持不变。
- 状态区使用 `py-10 text-center text-[12px] text-mute` 与固定文案。
- 坐标轴使用 `mono`，Y 轴 9px、X 轴 8.5px、`mute`。
- 新增颜色前先查 `@theme`；确需固定色时记录到本文件。
- Pod 详情保持 68 宽竖排页签与 `border-l-2` 选中态。

Don't：

- 不要把监控放进居中 Modal，或修改抽屉宽度/遮罩透明度。
- 不要改变四图顺序、标题文案、单位或高度，不要把多张图并排。
- 不要删除「合并显示时容器实例禁用」的行为。
- 不要用厂商组件替换 `AreaTrend` 或 `DateTimeRangePicker` 以追求像素一致。
- 不要在列表入口与 Pod 详情之间复制粘贴后修改状态文案、X 轴格式等细节；先按第 8 节确认是否属于预期例外。
- 不要新增圆角、渐变背景、彩色卡片等与现有深色克制风格不符的装饰。
- 不要在自定义时间未选完时发起请求或保留旧区间。

## 10. 源码索引

| 文件 | 作用 | 关键行号 |
| --- | --- | --- |
| `src/styles/global.css` | 主题令牌、类型辅助类、按钮、输入框 | L3-L27、L77-L113、L198-L294、L296-L333 |
| `src/components/charts.tsx` | `AreaTrend` 图表实现 | L87-L301（内边距 L107、色序 L116、图例 L129-L137、网格 L148-L174、折线 L187-L212、X 轴 L213-L232、悬停 L233-L275、Tooltip L276-L298） |
| `src/components/ui.tsx` | `Button`、`Select`、`Drawer` | Button L28-L60；Select L525-L685；Drawer L824-L878 |
| `src/components/DateTimeRangePicker.tsx` | 自定义时间范围选择器 | 触发器 L423-L470；面板 L471-L527；单月 L156-L214；时间列 L82-L124 |
| `src/pages/software/ServiceManage.tsx` | 应用服务监控 | 范围常量 L85-L91；趋势函数 L138-L198；状态 L509-L515；请求 L555-L580；重置 L582-L590；系列 L602-L638；抽屉 L2058-L2181 |
| `src/pages/software/SoftwareList.tsx` | 软件列表监控 | 范围常量 L38-L44；趋势函数 L91-L154；状态 L549-L555；请求 L990-L1015；重置 L1017-L1025；系列 L1037-L1073；抽屉 L3360-L3483 |
| `src/pages/ops/BaseServices.tsx` | 基础服务监控 | 范围常量 L20-L26；趋势函数 L49-L112；状态 L172-L178；请求 L241-L266；重置 L268-L276；系列 L288-L322；抽屉 L565-L688 |
| `src/pages/software/PodsPage.tsx` | Pod 详情、监控、日志 | 趋势函数 L80-L122；范围常量 L161-L169；容器列表 L242-L246；日志流 L256-L336；监控请求 L348-L374；抽屉与页签 L574-L610；监控页签 L616-L729；日志页签 L730-L766；事件 L767 起 |
