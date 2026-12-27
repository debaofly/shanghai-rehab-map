# v1.0.1 — Synthetic-Only Public Demo, Scrubbed History & OSS Governance

`v1.0.1` 依据开源合规与工程治理要求补强公开仓库：公开演示页与仓库切换为**纯合成数据**，已重写 `main` Git 历史清除 `data/shanghai_real.*` 并撤回删除旧 `v1.0.0` 标签与 Release，新增 GitHub Actions CI、开源协作与安全治理文档及 Issue/PR 模板。**未修改任何历史冻结提交材料与 `2026-12-22 18:55:10` 基线数字，亦无任何虚构用户/star/采用数据。**

## 变更亮点

- **公开演示纯合成化与历史清理**：
  - 移除根目录 `data/shanghai_real.json` 与 `data/shanghai_real.js`，移除根目录 `index.html` 中对 `data/shanghai_real.js` 的 `<script>` 引用；公开 GitHub Pages 直接渲染合成样例（`data/demo_synthetic.js`，`54 / 14 / 6 / +58`，零 404 请求）。
  - 对 `main` 执行历史重写并执行垃圾回收，同时撤回删除旧 `v1.0.0` 标签、Release 及 `docs/RELEASE_v1.0.0.md`，使当前分支、标签与源码归档不再包含 `data/shanghai_real.*`。`.gitignore` 同步拦截 `data/shanghai_real.*`。
- **GitHub Actions CI**：新增 [ci.yml](https://github.com/debaofly/shanghai-rehab-map/blob/v1.0.1/.github/workflows/ci.yml)（最小权限 `contents: read`，concurrency 取消旧跑次），在 Node.js 20 与 22 矩阵自动运行 `node tests/verify_synthetic.mjs` 与 `node tests/verify_all.mjs`。
- **OSS 治理文档与模板**：
  - [CONTRIBUTING.md](https://github.com/debaofly/shanghai-rehab-map/blob/v1.0.1/CONTRIBUTING.md)
  - [SECURITY.md](https://github.com/debaofly/shanghai-rehab-map/blob/v1.0.1/SECURITY.md)（含历史改写与 GitHub 缓存边界披露）
  - [MAINTAINERS.md](https://github.com/debaofly/shanghai-rehab-map/blob/v1.0.1/MAINTAINERS.md)
  - `.github/ISSUE_TEMPLATE/`（Bug Report、Feature Request、`config.yml`）与 `.github/PULL_REQUEST_TEMPLATE.md`
- **测试增强（10/10）**：[tests/verify_synthetic.mjs](https://github.com/debaofly/shanghai-rehab-map/blob/v1.0.1/tests/verify_synthetic.mjs) 新增第 10 项校验，确保治理/CI 文件存在且无凭据样串、根目录无 `data/shanghai_real.*` 残留、根目录 `index.html` 仅渲染合成演示样例。
- **文档与日志同步**：更新 [README.md](https://github.com/debaofly/shanghai-rehab-map/blob/v1.0.1/README.md)（移除已退役 `v1.0.0` 链接、披露历史清理边界）与 [CHANGELOG.md](https://github.com/debaofly/shanghai-rehab-map/blob/v1.0.1/CHANGELOG.md)。

## 快速体验与复验

- **在线合成演示**：https://debaofly.github.io/shanghai-rehab-map/
- **本地离线复验（Node.js 20+，零第三方依赖）**：

```powershell
node tests/verify_synthetic.mjs   # PASS 10/10
node tests/verify_all.mjs         # 无本地 shanghai_real.json 时自动回退，PASS 10/10
```

## 冻结基线与诚实边界

- 历史 `2026-12-22 18:55:10` 冻结实测数字（全样本 `351 / 63 / 58 / 197 / 9`，浦东·张江 `51 / 4 / 1 / 38`、`3.02 km → 1.18 km`、`4.95 km → 2.95 km`、`51%（26 座）→ 0%`、新增覆盖 `26`、距离缩短 `32`、驾车 `18 分钟 / 6.84 km`）保留在 README 历史基线说明中，未作改动。
- **历史改写边界**：虽然当前公开分支、标签、公开页面与源码归档已清除 `data/shanghai_real.*`，但 Git 历史改写不能保证清除既有第三方下载、外部/CDN 缓存或 GitHub 服务端保留的既有 PR 差异引用（如历史 PR 视图）。
- 如需本地实测复现，须自行使用个人高德 Web 服务 Key 运行 `node scripts/fetch_amap_poi.mjs`。
- 候选分类不等于执业资质认证；直线距离模拟不等于真实路网耗时；高德官方 MCP 线上服务联调尚未完成。
- 本项目源代码基于 [MIT License](https://github.com/debaofly/shanghai-rehab-map/blob/v1.0.1/LICENSE) 发布。
