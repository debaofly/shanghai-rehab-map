# Changelog

本项目变更记录遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/) 风格，版本号遵循语义化版本规范。

## [1.0.1] - 2026-12-27

### Added
- 新增 GitHub Actions CI 工作流 `.github/workflows/ci.yml`（最小权限 `contents: read`，Node.js 20 与 22 矩阵自动运行 `verify_synthetic.mjs` 与 `verify_all.mjs`）。
- 新增开源治理文档：[CONTRIBUTING.md](CONTRIBUTING.md)、[SECURITY.md](SECURITY.md)、[MAINTAINERS.md](MAINTAINERS.md)。
- 新增 Issue 与 PR 模板：`.github/ISSUE_TEMPLATE/bug_report.md`、`.github/ISSUE_TEMPLATE/feature_request.md`、`.github/ISSUE_TEMPLATE/config.yml`、`.github/PULL_REQUEST_TEMPLATE.md`。
- 新增 `docs/RELEASE_v1.0.1.md`（GitHub Release 发布说明）。
- 在 `tests/verify_synthetic.mjs` 新增第 10 项校验（`9/9 → 10/10`），自动检查治理/CI 文件存在性、无凭据泄露，以及公开根目录 `index.html` 不引用真实快照且无 `data/shanghai_real.*` 残留。

### Changed
- **公开演示切换为纯合成数据**：移除根目录 `index.html` 中对 `data/shanghai_real.js` 的 `<script>` 引用，使 GitHub Pages 公开演示页直接加载 `data/demo_synthetic.js`（零 404 请求）；`web/index.html` 保持原状供本地配合按需抓取的实测快照使用。
- 更新 `.gitignore`，补充忽略根目录 `data/shanghai_real.json`、`data/shanghai_real.js`、`data/shanghai_real.*.tmp`，并将放行规则扩展为 `!docs/RELEASE_*.md`。
- 更新 `README.md`：添加 CI 与 MIT 徽章、明确公开页已切换为纯合成演示数据、补充治理文档与 `v1.0.1` 发布说明链接、测试计数更新为 `10/10`。

### Removed
- 从公开仓库及 `main` 提交历史中彻底移除根目录 `data/shanghai_real.json` 与 `data/shanghai_real.js`（已执行历史重写与垃圾回收，当前分支、标签与源码归档不再包含上述文件；平台服务端缓存/历史 PR 差异边界见 [SECURITY.md](SECURITY.md)）。
- 撤回并删除原 `v1.0.0` 标签、Release 及 `docs/RELEASE_v1.0.0.md`（因其历史指向重写前含 `data/shanghai_real.*` 的提交）。

### Unchanged (Frozen Contest Baseline)
- 严守竞赛材料冻结红线，历史 `2026-12-22 18:55:10` 冻结实测基线数字（全样本 `351 / 63 / 58 / 197 / 9`，浦东·张江 `51 / 4 / 1 / 38`、`3.02 km → 1.18 km`、`4.95 km → 2.95 km`、`51%（26 座）→ 0%`、新增覆盖 `26`、距离缩短 `32`、驾车 `18 分钟 / 6.84 km`）、业务源码 `src/*.mjs`、`web/index.html` 及合成样例数据 `demo_synthetic.*` 均**零改动**。

## [1.0.0] - 2026-12-27 (已撤回退役)

> 说明：原 `v1.0.0` 标签、Release 与 `docs/RELEASE_v1.0.0.md` 已于 `2026-12-27` 撤回删除，以避免公开引用仍可下载的历史 `data/shanghai_real.*`；相关合规与工程内容已由 `v1.0.1` 承接。

### Added
- 新增根目录 [MIT License](LICENSE)（`Copyright (c) 2026 Zichen Yang`）。
- 新增无真实快照、无 API Key 依赖的合成样例独立测试脚本 `tests/verify_synthetic.mjs`（9/9 离线验收，适合干净克隆与 CI 直接执行）。
- 新增 `CHANGELOG.md`（本文件）与 `docs/RELEASE_v1.0.0.md`（GitHub Release 发布说明）。
- 在公开仓库中采用同仓共存布局，补充核心源码 `src/`、测试 `tests/`、复现脚本 `scripts/build_demo.mjs` 与 `scripts/fetch_amap_poi.mjs`、`web/index.html`、`web/data/demo_synthetic.*` 及 `.env.example`。

### Changed
- 更新 `README.md` 以匹配公开仓库同仓白名单结构：说明根目录 `index.html` 与 `data/` 为公开演示页、移除指向非公开内部文档的相对链接、将智能体示例默认输入切换为 `web/data/demo_synthetic.json`、并列展示 `verify_synthetic.mjs` 与 `verify_all.mjs` 两条验收命令，并新增「版本记录与发布」「开源协议」章节。
- 更新 `.gitignore`，明确排除 `.env`、本地真实快照 `web/data/shanghai_real.*` 及非公开内部文档/构建脚本，同时保持根目录公开页 `index.html` 与 `data/` 不受影响。
- 最小化更新 `tests/verify_all.mjs`：在缺少被 `.gitignore` 忽略的 `web/data/shanghai_real.json` 时，自动回退执行 `tests/verify_synthetic.mjs`；本地存在该文件时，原有 21/21 断言与输出保持完全不变。

### Unchanged (Frozen Contest Baseline)
- 严守竞赛材料冻结与公开页稳定红线，以下内容**零字节改动**：
  - GitHub Pages 公开演示页既有根目录 `index.html` 与 `data/` 目录；
  - `2026-12-22 18:55:10` 实测快照（本地保留、不随公开仓库提交）及合成样例数据（`web/data/demo_synthetic.json`、`web/data/demo_synthetic.js`）；
  - 全部已提交数字：全样本 `351` 运动相关 POI、`63` 疑似运动康复候选（待核验）、`58` 综合医院线索、`197` 足浴推拿噪声、`9` 条名称强规则纠偏；浦东·张江 `51 / 4 / 1 / 38`、中位最近距离 `3.02 km → 1.18 km`、最远距离 `4.95 km → 2.95 km`、3 km 未覆盖率 `51%（26 座）→ 0%`、新增覆盖 `26` 座、距离缩短 `32` 座、最远点对驾车估算 `18 分钟 / 6.84 km`；
  - 业务源码（`src/*.mjs`、`web/index.html`）与采集/合成数据脚本（`scripts/build_demo.mjs`、`scripts/fetch_amap_poi.mjs`）。

## [0.9.0-contest] - 2026-12-23

- 竞赛冻结提交基线：
  - 基于高德开放平台 Web 服务 REST API（`/v3/place/around`、`/v3/direction/driving`、`/v3/direction/walking`）完成上海 6 个代表片区 POI 检索与采集期路径估算；
  - 完成 `src/cleaner.mjs` 清洗审计与名称强规则纠偏（区分医院主体与院内科室）、`src/analyzer.mjs` 空间缺口分级与离散最大覆盖推荐点模拟、`web/index.html` 离线坐标图 + 可选高德底图双模式交互；
  - 内置本地规则选址研报与可选 OpenAI 兼容大模型接口（异常自动降级保留本地研报）；
  - 提供 `src/agent_tools.mjs` 的 `SPATIAL_AGENT_TOOLS` 与 `SPATIAL_MCP_TOOLS` Schema 及本地执行器（高德官方 MCP 线上联调未完成）；
  - 完成本地 21/21 离线验收与公开演示页同版核验。
