# Checklist

- [x] 43 个 manifest 页面全部有本地路由与组件映射，或明确记录 blocked/重定向原因
- [x] `alignment-audit.md` 存在，包含总评与逐页结论（aligned / partial / blocked / mismatch）
- [x] 每页静态规格核对完成：列/工具栏/弹窗/API 与页面 JSON 一致，mismatch 有文件与行号（`audit/static.json`）
- [x] 可访问页面均有 1440×900 本地截图与厂商截图对比结论（`audit/live/**`、`audit/comparison.json`）
- [x] 重点结构页（系统概览/资源统计/驾驶舱/系统服务管理/数据库 4 页/应用大厅）单独核对
- [x] 每页功能点清单（toolbar/行操作/弹窗/开关）逐项核对，存在性、文案、条件与接口均有记录
- [x] 各模块关键操作抽查完成：共打开并关闭 35 个弹窗核对字段（只读审计，未提交写操作，故无落库 toast/回显）
- [x] 权限回归通过：admin、ops-admin、席位操作员、`/no-auth`、应用大厅落地（10/10）
- [x] 90 条 unknown 与 7 个 blocked 页面在报告中逐项分类说明，不用「diff=0」代替「全部对齐」
- [x] 审计发现的 mismatch 已修复（资源统计接口、应用服务授权状态列）或明确标注保留原因（标签管理页头/统计卡、服务授权勾选列等）
- [x] `pnpm typecheck` 通过
- [x] `pnpm build` 通过
- [x] `node docs/vendor/tools/validate.mjs` 输出 0 错误
- [x] 总评明确回答「是否全部对齐厂商」，并给出不可确认范围（结论：未完全对齐）
