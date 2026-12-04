# Checklist

- [x] `docs/vendor/README.md` 定义 AI 读取协议：读取顺序、JSON 优先规则、术语表、命名规范、禁止推断未记录行为
- [x] `docs/vendor/schema/page-spec.schema.json` 存在，且明确 `align`、`fixed`、`renderer`、`state` 等枚举
- [x] `docs/vendor/validate.mjs` 可执行，能校验必填字段、枚举、列宽/对齐/固定、证据存在性与 manifest 覆盖（实测 0 错误）
- [x] `manifest.json` 覆盖导航中 39 个非隐藏页面，以及可进入的隐藏页（上传记录、应用门户、地图配置、表容量），共 43 页
- [x] 每个页面均有 `pages/<module>/<page>.json`，且包含 meta、permissions、layout、toolbar、table.columns、rowActions、dialogs、states、api、evidence、knownDeltas
- [x] 每个表格列均有 key、title、width、align、fixed、renderer，可像素级复刻
- [x] 每个按钮均有 id、文案、启用/显示条件与动作；每个弹窗均有字段、校验、提交接口、成功回显与刷新链路
- [x] 每页均有 1440×900 截图与 `metrics.json`（表头/行高、列矩形、sticky 位置、字体与颜色）
- [x] `api-inventory.json` 覆盖各页请求的 method/path/query/body/响应关键字段与 refreshAfter（270 条）
- [x] `roles-matrix.json` 覆盖运维管理员与席位操作员，记录菜单可见性、按钮可用性、数据范围差异并附截图
- [x] `test-data.json` 记录测试账号、门户角色、席位、子角色、绑定关系、id/key、创建顺序与用途
- [x] `node docs/vendor/tools/validate.mjs` 输出 0 错误
- [x] 盲复刻验证完成，`verification.md` 记录复刻结果与差异回填（9 项差异、13 项缺口已逐条处理/登记）
- [x] 未修改 `src/**` 业务代码（本次仅新增 `docs/vendor/**` 与 `.trae/specs/**`；仓库中既有未提交的 src 改动为历史工作，未回滚）
