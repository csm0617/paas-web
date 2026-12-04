# Tasks

- [x] Task 1: 盘点服务监控样式事实（只读，不改代码）
  - [x] SubTask 1.1: 从 `src/styles/global.css` 提取颜色/字体/间距令牌，核对 `--color-*` 变量值
  - [x] SubTask 1.2: 记录 `Drawer`、`Select`、`Button` 在监控中的实际尺寸与状态样式（`src/components/ui.tsx`）
  - [x] SubTask 1.3: 记录 `AreaTrend` 图表参数：内边距、渐变、线宽、网格、坐标轴字号、图例、悬停、系列色序（`src/components/charts.tsx`）
  - [x] SubTask 1.4: 记录四个入口的监控实现：范围按钮、自定义日期、容器实例、合并/单独、时间间隔、图表标题与高度、状态文案（`ServiceManage.tsx`、`SoftwareList.tsx`、`BaseServices.tsx`、`PodsPage.tsx`）
  - [x] SubTask 1.5: 记录 Pod 详情抽屉与日志页签（容器选择、SockJS 实时流、暂停/继续）的样式与交互
- [x] Task 2: 编写 `docs/style/service-monitor-ui.md` 风格指南
  - [x] SubTask 2.1: 编写「设计令牌」表（颜色、排版、间距、尺寸），与 `global.css` 对齐
  - [x] SubTask 2.2: 编写「监控抽屉骨架」与「时间范围/筛选控件」章节，附区域顺序与尺寸
  - [x] SubTask 2.3: 编写「指标图表规范」章节（顺序、标题、单位、高度、图例、坐标轴、渐变、悬停、系列命名、数据口径）
  - [x] SubTask 2.4: 编写「状态与文案」章节（请选择起止时间 / 加载 / 无数据 / 空范围）
  - [x] SubTask 2.5: 编写「Pod 详情例外」与「差异与例外」章节，附源码位置索引
  - [x] SubTask 2.6: 编写「Do / Don't」清单，用于约束后续新页面
- [x] Task 3: 按指南核对四个入口的一致性
  - [x] SubTask 3.1: 逐项核对应用服务 / 软件列表 / 基础服务三者零样式差异（头部、控件、图表、状态）
  - [x] SubTask 3.2: 核对 Pod 详情监控符合「单独显示」语义与例外约定
  - [x] SubTask 3.3: 记录偏差；若存在明显偏差，仅做样式级修正（不改接口、业务逻辑、组件 API），并在文档中说明
- [x] Task 4: 验证
  - [x] SubTask 4.1: 运行 `pnpm typecheck`
  - [x] SubTask 4.2: 运行 `pnpm build`
  - [x] SubTask 4.3: 浏览器抽查四个监控入口（应用服务、软件列表、基础服务、Pod 详情），确认与文档描述一致

# Task Dependencies

- Task 2 依赖 Task 1
- Task 3 依赖 Task 2
- Task 4 依赖 Task 3
