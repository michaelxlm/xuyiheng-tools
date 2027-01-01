---
title: xuyiheng-tools · 一珩成长笔记
owner: Michaelxlm
updated: 2026-12-29
scope: xuyiheng-tools
status: 有效
tags: [xuyiheng-tools, 静态站]
---

# xuyiheng-tools · 一珩成长笔记

> 计数口径：页面 / sitemap / 条目数量一律以当前仓库 `sitemap.xml` 与构建产物为准；本 README 与 `knowledge/10-projects/xuyiheng-tools/` 中的历史数字可能漂移，不作为判据。

纯静态、**零运行时依赖**的在线实用工具站（域名 `xuyiheng.com`）。由 WO-127 + WO-128 从 uni-app 工程 `main-tool` 的 H5 Web 承载平移拆分而来，独立仓库、独立部署，接入八站共用基础设施。

## 定位

- 54 个在线工具 + 1 个场景组合总览（计数单一源为 `data/tool-registry.json`，由 `scripts/tool-count.js` 派生）：计算器 / 日历工具 / 场景组合 / 其他工具（含本地图片工作台与 PDF 工具）/ 命理星盘 / 文本工具（JSON 格式化、正则测试、Base64/URL 编解码、时间戳、UUID、Markdown 预览）。
- 构建期预渲染为完整 HTML，运行时不依赖任何框架；页面脚本为原生 JS。
- 复用旧 `main-tool` 的同域与广告分片键（`ad_site_key` = `main-tool`，广告/券位分片键不改，改了会取不到分片）；埋点自 WO-219 起改用本站独立代号 `tracker_project` = `xuyiheng-tools`（旧代号 `main-tool` 与 uni-app 小程序共用，性能腿无法把本站 cwv 归因），中台 `seoPerfAudit.PROJECT_SITE_MAP` 已登记本代号。sourceGuard 按域名匹配，与埋点代号无关。

## 技术栈

零依赖纯 Node（`>=18`）构建管线 + 原生静态产物。无 npm 运行时依赖。

## 目录结构

```
data/            站点与路由配置（site.json / pages.json）+ 开放数据集镜像（llms-api.json）
                 英文单一事实源：i18n-en.json、i18n/en-phrases/*.json、i18n/en-faq/*.json、i18n/en-script-data.json
templates/pages/ 各页正文模板（构建期注入外壳）
assets/          css / js / img 源资源（构建期压缩 + fingerprint）
scripts/         构建与门禁脚本（见下）
.github/workflows/  deploy.yml 部署流水线
<路由目录>/<页面>.html  构建产物，URL 与磁盘文件一一对应（如 calculator/tax.html → /calculator/tax.html；首页为根 index.html）
robots.txt / llms.txt / sitemap.xml / site.webmanifest / og-cover.png  根级公共产物
```

## 构建管线（`scripts/build.js` 串起全流程）

1. `prerender.prepareToolsRegistry(site)` + `build-en-phrases.js` — 派生工具注册表、`site-registry.en.js` 与运行期英文短语按需分包 `assets/js/en-phrases.core.js` + `en-phrases.g-<cat>.js`（只纳入运行期 JS/注册表/广告数据实际用到的短语；分类名用短别名避免撞哈希文件规则）
2. `minify.js` — 压缩 CSS/JS（含 `en-phrases.core` / `en-phrases.g-*`、`site-i18n.en`、`history`、拆出的 `pages/lotto.js`）
3. `fingerprint.js` — 资源内容哈希版本化，产出 manifest
4. `prerender.js` — 逐路由生成 HTML（head SEO/OG/Twitter/canonical/JSON-LD、header/sidebar/footer/广告券位、能力条与个人区、FOUC 防护）
5. `build-sitemap.js` / `build-llms.js` — 生成 sitemap.xml / llms.txt（llms.txt 含 `## Datasets` 开放数据 API 区块，读 `data/llms-api.json`，WO-124 DaaS 免费曝光腿）
6. `apply-site-shell.js` → `build-en.js` — 注入统一站点外壳，再派生 `/en/` 68 页镜像并向 `sitemap.xml` 幂等追加 64 条英文 URL（`<!-- EN-SITEMAP:START/END -->` 块）
7. `build-offline-manifest.js` — 由 `offlineEligible` 派生离线清单与 `sw.js`（中文工具页 + 对应 `/en/` 英文镜像及其按需英文短语包，含 `window.__PDF_LIB_URL__` 懒加载引擎）
8. `inject-scripts.js` → 门禁链 → `clean-orphan-assets.js` — 公共脚本注入守卫、全量门禁、末尾清理孤儿哈希产物

> 构建顺序不可调换：`build-en` 必须在 `apply-site-shell` 之后、`build-offline-manifest` 之前；英文 hreflang 必须在绝对 URL 重写之后注入。`scripts/build-sitemap.js` 是 `packages/static-build-kit/src/build-sitemap.js` 的逐字节同步副本，英文 sitemap 只能由站内 `build-en.js` 派生，不得改共享单源（CI `WO-447` 会报 `DRIFT`）。CI 在 `Build` 之后还会再跑一次 `apply-site-shell.js`，该脚本对英文页使用 `configView()` / `EN_SITE_COPY` 英文化运行期配置与链接，并复跑 `check-tools-sync.js`，防止英文页回退为中文外壳。

## 常用命令

```bash
npm run dev            # 本地静态预览
npm run build          # 全量构建（含门禁链与孤儿产物清理）
npm test               # 79 个单元测试 + npm run check 全部门禁
npm run check:encoding # UTF-8 编码门禁（禁 GBK/双重乱码/BOM）
```

## 门禁

- **编码门禁** `check-encoding.js`：所有文本文件必须为无 BOM 的 UTF-8，杜绝 Windows 侧 GBK/双重乱码。
- **死链门禁** `check-links.js`：产物 HTML 的站内绝对链接逐条校验目标文件存在。
- **工具与英文门禁** `check-tools-sync.js`：`data/pages.json` ↔ `data/site.json.sidebar_categories` 双向一致；侧栏与页面 `#i-` 图标均在 `scripts/icons.js` 定义；`tool-state.js` / `a11y.js` / `compare.js` / `history.js` 四处 `SENSITIVE` 名单一致；工具页均含「关于本工具」说明区块；68 页英文镜像具备 `lang="en"` 与双向 `hreflang`；230 条英文 FAQ 与 `data/pages.json` 逐条一致且英文 JSON-LD 无中文残留（仅 `tool/polyphone` 汉字读音示例例外）；英文内嵌脚本数据由 `data/i18n/en-script-data.json` 单源派生，仅放行汉字/成语/起名/星曜等被查询对象本体，界面与工具输出全英文。
- **其余门禁**：`check-tool-registry.js`（54 工具与模板/入口/模块一致）、`check-build-artifacts.js`（min/manifest/页面源一致）、`check-error-pages.js`、`check-robots.js`、`check-wcag.js`。
- 换行符由 `.gitattributes` 统一为 LF。

## 部署

`.github/workflows/deploy.yml`（`push` 到 `main` 或手动触发）在**仓库级 self-hosted runner**（标签 `self-hosted,linux,x64,static-deploy`）上执行：单源门禁（WO-447）→ WCAG → 构建 → 统一外壳 → 单测 → sitemap lastmod → E2E 阻断冒烟（9 条中英关键路由，打本地 `scripts/serve.js 4173` 构建产物）+ 非阻断布局/交互/P0 回归 → SEO auto-fix → 孤儿内链注入 → `tar` 同步产物到 `39.107.225.222:/www/wwwroot/uni-web/` → 孤儿哈希清理与旧目录产物 dry-run 报告 → nginx 403 加固。

> 新克隆本仓库需先在生产机注册对应仓库的 runner，否则 run 会永久 `queued`。
>
> **E2E 环境前提**：`packages/e2e` 按设计忽略 `package-lock.json`，故站内 `deploy.yml` 用免 lock 的 `npm install` + `timeout` 有界执行而非 `run-e2e.sh` 的 `npm ci`；runner 为 Alibaba Cloud Linux 3（无 `apt-get`，`playwright install-deps` 不可用），需在宿主用 `yum` 预装 Chromium 运行库（`atk at-spi2-atk at-spi2-core mesa-libgbm libdrm` 等，以 `ldd chrome-headless-shell` 无 `not found` 为准）。冒烟与回归均针对本地 `scripts/serve.js 4173` 的本次构建产物；`packages/e2e/tests/interaction.spec.js` 仅在 `E2E_SITE=xuyiheng-tools` 时启用，覆盖目录筛选、本地计算、英文按需短语包与敏感页分享链接。

### URL 形态与旧链接兼容

全站为**显式 `.html` 多页静态站**：首页 `/`，其余页面 `/calculator/tax.html`、`/calendar/countdown.html` 等，URL 与磁盘产物一一对应（不再生成 `<路由>/index.html`）。`sitemap.xml`、canonical、OG、JSON-LD 与站点导航均由 `scripts/prerender.js` 的 `urlPathOf` 统一派生。

`deploy/nginx.conf`（整站参考）与 `deploy/rewrite-html_xuyiheng.com.conf`（宝塔生产机实际生效的 rewrite include）已内置旧链接兼容（2026-11-19 GSC 404 修复）：

- 旧目录式 / 无扩展名 URL：`/calculator/tax/`、`/calculator/tax` → 301 `/calculator/tax.html`；`/combo/` → 301 `/combo/index.html`。
- 旧 uni-app H5 路由：`/pages_event/calculator/tax` → 301 `/calculator/tax.html`；`calendar/index`、`probability/index` 等异名路由已单独映射；无对应工具页的旧 H5 路由回首页。
- 不存在的 URL 仍返回真 404（`error_page 404 /404.html`），不再回首页，避免 soft-404。

> 生产机实际生效文件：`/www/server/panel/vhost/rewrite/html_xuyiheng.com.conf`。2026-11-19 已备份为 `.bak-20261119`、替换、`nginx -t` 通过并 reload，线上 301/404 已复验。
>
> `.github/workflows/deploy.yml` 只同步静态产物，**不自动应用整份 `deploy/nginx.conf`**。修改基线配置后仍须将文件同步到生产机对应 vhost 配置，并执行 `nginx -t && nginx -s reload`。

### GSC 403 归一（自动应用）

GSC 报「由于禁止访问 (403) 而被屏蔽」时，根因是裸目录 URL 打在 `autoindex off` 的目录上返回 403（内容页与 Googlebot UA 实测 200）。`deploy/nginx-index-hardening.conf` 把这些裸目录统一改 404，并放行 ACME 校验目录；CI 在 `tar` 同步后通过 `deploy/apply-nginx-hardening.sh` 幂等落地（宝塔 extension 或 vhost include），脚本自带 `nginx -t` 校验与失败回滚，落不进去只标黄提示手工粘贴。部署末尾还会用 Googlebot UA 探测高发路径，出现 403 即失败。

> 该片段不与 `deploy/nginx.conf` / `deploy/rewrite-html_xuyiheng.com.conf` 重复定义旧 URL 的 301 逻辑，避免正则 location 抢走存在性检查。

> `tar` 同步不做删除；即使服务器残留旧目录产物，nginx 也会优先 301 到 `.html`。CI 在同步后通过 `deploy/prune-legacy-dirs.sh` 做**默认 dry-run 报告**：逐条探测 `/calculator/tax/` 等旧 URL 必须返回 200/301/302 回退，才列入可清理清单；人工确认后在服务器执行 `PRUNE_APPLY=1 bash -s < deploy/prune-legacy-dirs.sh` 才会真正删除（仅删受控 glob 的旧目录，不碰 `.html` 与资源哈希文件）。
>
> 该口径的通则与「内容型过期页的删除归属」见《静态资源构建与缓存规范》§六之二：服务器上不再需要的文件由**站点侧**负责删（构建期删了 ≠ 线上删了）。范式见 `knowledge/10-projects/main-api/docs/50-运维部署/nginx-apply-runbook.md` §7。

## 共用基础设施

| 能力 | 接入方式 |
| --- | --- |
| 埋点 | `assets/js/tracker.min.js`，`tracker_project = xuyiheng-tools`（WO-219 独立代号；由 `scripts/prerender.js` 注入 `TrackerConfig`） |
| 广告位 | `assets/js/slot-loader.js`（由 site-sdk 单源把 `ad-slots` / `coupon-slot` 拼接而成，本站无 img-slot；经 `?v=` 版本化）+ `data-ad-slot` 标记，`ad_site_key = main-tool` |
| 优惠券位 | 同上 `slot-loader.js` + `data-coupon-slot` 标记 |
| 后端 API | `assets/js/http-api.js` → `https://api.xuyiheng.com`，带 `X-Source-Guard` 头；默认 10s 超时，GET 遇网络异常/超时/HTTP 5xx/业务 `50003` 限流指数退避重试（最多 2 次），POST 非幂等不重试，统一 reject 友好 `ApiError`（保留 `code` / `status` / `cause`） |
| 开放数据集（DaaS） | `llms.txt` 的 `## Datasets` 区块由 `scripts/build-llms.js` 读 `data/llms-api.json` 生成（事实源 = main-api `config.apiGateway.match` + `config.mcp.datasets`，本期免费接入、不含单价 · WO-124）；Key 申请走 `https://api.xuyiheng.com/public/developer.html` |
| 结构化数据 | 构建期写入 JSON-LD（WebSite/Organization/WebApplication/BreadcrumbList/FAQPage/Person）；英文镜像由 `applyEnJsonLd` 整体替换为英文 FAQ（230 条）与英文描述，中文页互不污染 |

## 页脚与站点公共内容（对齐全站）

页脚由 `scripts/shared-partials.js` 的 `renderFooter` 统一生成，数据源为 `data/site.json` 的 `footer`，与八站页脚范式保持一致：

- **结构**：品牌栏（`footer-brand` + 简介 `footer-blurb`）→ 导航分区（热门工具 / 生活工具 / 关于）→ **更多站点** → 底栏（版权 + 备案号 + 回到顶部）。≥768px 为 brand 满宽一行 + 4 等分列。
- **更多站点（兄弟站互推）**：`footer.sister_sites`，互推清单以 `packages/static-build-kit` 的 `site-shell-registry` SITES 派生的 `SISTER_SITES` 为单一事实源并**排除本站域名**，共 8 个外链（明先生日常 / cs调色盘 / 访客小站 / 小满美图 / 小满手记 / 实测手记 / 年表拾遗 / 小满券仓），格式「名称 · 域名」，`target="_blank" rel="noopener"`。已退役域（含原「东北电动车汇」`store.fangkelianmeng.com`，2026-12-10 删除）不在派生清单内，本处不再手列。
- **备案号**：`footer.icp` = **`京ICP备18062653号-13`**，链向 `https://beian.miit.gov.cn/`。该号为权威值——来源生产库 `main.projects` 集合中 `url=xuyiheng.com` 记录的 `beian` 字段（与旧 `main-tool` H5 页脚读取 `project.beian` 同源）。⚠️ 同一主体号 `京ICP备18062653号` 下各站后缀不同，改动须查库或核对兄弟站，**禁止臆造**。
- **head 公共 meta**：`prerender.js` 为每页写入 `og:image`（`/og-cover.png` 1200×630）+ `twitter:card/…`、双 `theme-color`、`apple-touch-icon`、`manifest`（`/site.webmanifest`）。

## 视觉与布局

对标一线工具站的极简克制风：毛玻璃吸顶头部 + 顶栏搜索、首页 Hero 搜索 + 热门 Bento 卡墙 + 分类色相系统（`data-cat` 驱动图标/圆点着色）、靛紫主色 `#4f46e5` + 青绿点缀 `#0d9488`、完整深色模式与 `reduced-motion` 适配。品牌/布局令牌 override 全放 `assets/css/theme.css`，`tokens.css` 保持六站共享不动；改版严格保留既有页面依赖的类名契约，故工具页零改动即刷新观感。

## 功能体系与能力透明

- **分类单源**：`data/site.json.sidebar_categories` 是全站导航、首页应用方案、工具箱、搜索页与 `window.__TOOLS__` 的唯一展示清单；`data/tool-registry.json` 是工具能力（`computationMode` / `offlineEligible` / `policyDependencies`）的唯一事实源。
- **目录枢纽**：`/tools.html` 覆盖全部 6 个分类与 55 个工具条目（54 独立工具 + 1 汇总页），支持分类 chips、关键词即时筛选（含「本地计算 / 联网查询 / 可离线」能力词）与 `?cat=` / `?q=` 联动；`/search.html` 同构支持分类筛选与能力标签。
- **能力透明**：每个工具页在标题下由构建期注入能力条（本地计算 / 联网查询 / 本地+联网、可离线、娱乐、含政策快照），工具箱与搜索卡片同步展示；不再笼统宣称「全部纯本地运行」。
- **门禁补强**：`scripts/check-tools-sync.js` 校验工具清单双向一致、图标契约、四处敏感页豁免名单（`tool-state` / `a11y` / `compare` / `history`）、工具说明区块，以及全部路由的 `/en/` 英文镜像、英文可见正文与 `meta keywords`、英文 FAQ/JSON-LD 与非 JSON-LD `<script>` 内嵌数据无中文残留（仅放行「中文版」、ICP 备案号、第三方合作广告原文与汉字/成语/起名/星曜等被查询对象本体）；`scripts/clean-orphan-assets.js` 在构建末尾清理未被 manifest、离线清单或页面/CSS 引用的历史哈希产物，防止部署包持续堆积。

## 英文版与 SEO 单一事实源

| 事实源 | 用途 |
|---|---|
| `data/i18n-en.json` | 站点与 UI 文案、导航、分类、6 个非工具页英文标题/描述、55 个工具英文映射、作者描述 |
| `data/i18n/en-phrases/01.json`～`22.json` | 约 2700 条表单/结果/提示/FAQ 可见文案；构建期 `build-en.js` 用全量词典英文化静态 HTML，运行期 `build-en-phrases.js` 仅将 JS/注册表/广告数据实际用到的短语拆为 `en-phrases.core.min.<hash>.js` + 分类包 `en-phrases.g-<cat>.min.<hash>.js` 按需下发；`window.__EN_PHRASES__` 子串词典与 `window.__EN_EXACT__`（工具/站点名补充）由 `site-i18n.en.js` 合并查表，`__EN_RESERVED__` 为工具名保护集 |
| `data/i18n/en-faq/01.json`～`03.json` | 57 路由 / 230 条 FAQPage 英文问答，与 `data/pages.json` 逐条对齐；`build-en.js` 的 `applyEnJsonLd()` 整体替换 JSON-LD 节点，杜绝中英混杂 |
| `data/i18n/en-script-data.json` | 英文页 `<script>` 内嵌数据与工具输出语料的替换映射；`build-en.js` 的 `applyScriptData()` 多轮至不动点替换，覆盖政策快照、黄历、农历干支、起名语料与提示文案 |
| `assets/js/site-i18n.en.js` | 仅 `/en/` 加载，用 `MutationObserver` 翻译运行期动态 DOM（含 `childList` 新增文本节点与 `characterData`），不改写用户输入值 |

英文版可见正文、表单、脚本内嵌数据、结果与 JSON-LD 均为全英文，仅保留「中文版」切换、ICP 备案号与第三方合作广告原文；`tool/polyphone` / `tool/idiom` / `calculator/baby-name` / `fortune/ziwei` 中作为查询对象的汉字本体为必要中文。中英文 URL 同源写入 `sitemap.xml`（129 条 = 65 中文 + 64 英文）。

## 热门功能矩阵（全部本地优先、零后端）

| 能力 | 入口 | 实现 |
|---|---|---|
| 文本 / 开发者工具 | 「文本工具」分类 6 页 | JSON 格式化校验、正则测试高亮、Base64/URL UTF-8 编解码、Unix 时间戳、UUID v4、Markdown 预览（HTML 转义防注入） |
| 本地图片工作台 | `/tool/image-studio.html` | Canvas 压缩、1:1/16:9/4:3/3:4 裁剪、缩放与 PNG/JPEG/WebP 转换，原图不上传 |
| 本地 PDF 合并与拆分 | `/tool/pdf-tools.html` | 构建期落盘的 `assets/js/vendor/pdf-lib.min.js`（devDependency `pdf-lib`）由 `window.__PDF_LIB_URL__` 点击时按需注入（首屏不加载 516 KB 引擎，离线清单同步覆盖），合并排序与页码范围拆分，文件不上传 |
| 首页收藏 / 最近使用 | 首页 `#homePersonal` | 读取 `qn_favs` 与 `xt_recent` 持久化键，无记录时自动隐藏 |
| 自定义工作流 | `/combo/workflow.html` | 自选工具编排多个流程，本地 `xt_workflows` 存储，支持一键按序打开、复制清单、JSON 导入导出 |
| 本地计算历史 | 头部「历史」面板 | `assets/js/history.js` 自动记录非敏感工具页结果/输入摘要，最多 60 条；支持筛选、按工具跳转、单条删除、清空与 JSON 导入导出，仅存 `xt_history` |
| 方案对比 | 工具页结果区「存为对比方案」 | `assets/js/compare.js` 保存最近 3 组输入与结果摘要，敏感页豁免 |
| 无障碍与个人默认参数 | 头部「A」面板 | 字号四档、高对比度、减少动效、记住默认参数；仅存 `xt_a11y`，敏感页永不记住输入 |
| 英文版站点层 | `/en/`（68 页镜像） | `scripts/build-en.js` 从中文产物派生，英文表单/结果/内嵌脚本数据/动态 DOM 由短语词典 + 脚本数据映射 + 运行期 i18n 完整英文化，JSON-LD 230 条 FAQ 全英；`apply-site-shell.js` 在英文页同步英文化 `#site-shell-config` 与页脚链接，英文动态卡片由 `site-registry.en.js` 覆盖，可索引路由的中英文 URL 同源写入 `sitemap.xml` |

`scripts/build-en.js` 在 `apply-site-shell` 之后、`build-offline-manifest` 之前运行；`assets/js/pages/lotto.js` 已从 `lotto.html` 拆出走 minify/fingerprint，减小首屏体积。
