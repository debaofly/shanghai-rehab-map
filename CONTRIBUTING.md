# 参与贡献（Contributing）

感谢关注 `shanghai-rehab-map`（RehabMap）。这是一个由个人维护、零第三方运行时依赖的开源空间缺口诊断工具项目，欢迎通过 Issue 和 Pull Request 提出修复、测试增强或文档改进。

## 环境要求

- **Node.js 20+**（当前 CI 在 Node.js 20 与 22 上运行；无需 `npm install`）。
- 现代浏览器（直接打开根目录 `index.html` 或 `web/index.html` 即可查看离线合成样例）。

## 本地开发与验证

在提交 PR 前，请在仓库根目录运行以下两条离线验收命令并确保全部通过：

```powershell
# 1. 合成样例与治理文档离线验收（10/10）
node tests/verify_synthetic.mjs

# 2. 全量验收（公开克隆无真实快照时自动回退运行 verify_synthetic.mjs）
node tests/verify_all.mjs
```

如需验证真实高德 POI 抓取脚本，请仅在**本地**复制 `.env.example` 为 `.env` 并填写个人 `AMAP_WEB_KEY`，运行：

```powershell
node scripts/fetch_amap_poi.mjs
```

## 严禁提交的内容

为保护凭据安全与第三方数据合规边界，请勿在 Issue、PR、注释或 Commit 中提交以下内容：

- `.env` 文件、任何 API Key / Token / 安全密钥或 32 位十六进制凭据样串；
- 本地抓取生成的真实高德 POI 快照（`data/shanghai_real.*`、`web/data/shanghai_real.*`）；
- 任何未脱敏的个人隐私信息或机构/患者个案数据；
- 未经授权覆盖历史冻结研究基线数字的改动。

仓库自带正则静态扫描（`tests/static_scan.mjs`），但仅能作为辅助检查，最终仍需提交前自行核对 `git diff`。

## 协作流程

1. 先开 [Issue](https://github.com/debaofly/shanghai-rehab-map/issues/new/choose) 描述问题或改进目标（小型拼写修复可直接提 PR）。
2. 从 `main` 切出特性分支（如 `fix/...`、`feat/...`、`chore/...`）。
3. 保持改动范围聚焦，不修改无关文件；若修改了空间分析规则、清洗逻辑或界面行为，请在 `tests/verify_synthetic.mjs` 补充对应合成测试。
4. 发起 Pull Request 并关联 Issue（如 `Closes #1`），确认 GitHub Actions CI（Node.js 20 与 22）全部通过后再等待合并。

## 响应预期

本项目由单人维护（见 [MAINTAINERS.md](MAINTAINERS.md)），不提供商业级 SLA。一般 Issue 和 PR 会在课业/科研安排允许时尽力处理，感谢理解。
