# xuyiheng-tools · 协作记忆

<!-- HOT:START (build-hotmem.js，勿手改块内) -->

# xuyiheng-tools · 热记忆片段（自动生成，勿手改）

> 由 `knowledge/scripts/build-hotmem.js` 从库内 `hot: true` 条目编译，事实源是知识库仓。
> 生成时间：2026-12-09 09:50Z　条数：4
- **架构口径：HTML 为构建产物，是唯一被 Web parity 门禁覆盖的站**（2026-12-09）
  xuyiheng-tools（一珩成长笔记 · xuyiheng.com）承载 main-tool 移除 H5 后的 **Web 端**；HTML 是构建产物，内联配置与 `?v=` 都不能手改。它是家族里**唯一被 Web parity 门禁覆盖**的站——CI 若不克隆本站，门禁会整体跳过（静默漏检）。
  出处：`10-projects/xuyiheng-tools/decisions.md:16`
- **HTML 是构建产物：内联配置与 `?v=` 都不能手改**（2026-12-08）
  `xuyiheng-tools` 页面 head 里的 `window.TrackerConfig` / `AdSlotsConfig` 内联配置与资源 `?v=` **全部由构建期生成**——直接改 `*.html` 会被下次构建覆盖。`?v=` 的 token 来自 `fingerprint.js` 的 manifest 模式，**不要手填**。
  出处：`10-projects/xuyiheng-tools/pitfalls.md:16`
- **它是唯一被 Web parity 门禁覆盖的站**（2026-12-08）
  `check-hygiene.js` 的 **Web parity 门禁只覆盖 `xuyiheng-tools`**，aiWeb / color-tool / visitor 不在其中——它们首页不写内联 `TrackerConfig`（改用 `pv.js` 的 `CONFIG.project`）属**预期例外**，不是漏配。反过来，本站的内联配置缺失才是真问题。
  出处：`10-projects/xuyiheng-tools/pitfalls.md:31`
- **CI 不克隆本站会让门禁整体跳过（静默漏检）**（2026-12-08）
  main-api 的 CI 要克隆 `main-api` + 9 个静态站 + 可选私有仓 `packages`，其中 **`xuyiheng-tools` 必须纳入**——缺仓不会报错，而是让 `check-hygiene.js` 的新站 parity 段与归因落盘自检**整体跳过**。看 CI 全绿时先确认它真的被 checkout 了。
  出处：`10-projects/xuyiheng-tools/pitfalls.md:46`
<!-- HOT:END -->
