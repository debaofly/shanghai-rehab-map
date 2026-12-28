# 运动场馆到了，运动康复还没到

[![CI](https://github.com/debaofly/shanghai-rehab-map/actions/workflows/ci.yml/badge.svg)](https://github.com/debaofly/shanghai-rehab-map/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

上海运动损伤康复服务空间缺口诊断台。项目用高德 POI 初筛运动设施、专业运动康复候选和易混淆结果，再以空间距离识别值得进一步调查的片区。它提供可交互地图、清洗审计、片区对照和模拟补位选址推演。

## 谁能用、解决什么

面向运动康复机构选址、社区体育与康复资源规划、以及做空间数据分析的开发者：用 POI 初筛 + 空间距离，快速找出「有运动场馆、却缺专业康复服务」的片区，并模拟补位效果。核心清洗与分析逻辑在 `src/`，可作为独立模块复用到其他城市与服务类型。

**30 秒复现（无需 Key、无需安装）：** 打开在线演示页即可体验合成样例；克隆仓库后直接打开 `index.html` 也可离线运行。验收：`node tests/verify_synthetic.mjs`（PASS 10/10）。

维护者：Zichen Yang（@debaofly），Primary maintainer。

## 在线体验与仓库结构

- **在线体验（纯合成演示数据）：** [https://debaofly.github.io/shanghai-rehab-map/](https://debaofly.github.io/shanghai-rehab-map/)（GitHub Pages 公开部署，由仓库根目录 `index.html` 与 `data/demo_synthetic.js` 提供；自 `v1.0.1` 起已切换为**纯合成演示数据**，并已重写公开分支历史及撤回旧 `v1.0.0` 标签/Release，使当前分支、标签、公开页面与源码归档不再包含 `data/shanghai_real.*`。有关历史改写的平台边界说明见 [SECURITY.md](SECURITY.md)）。离线坐标图开箱即用，亦可在页面地图控件中填写个人高德 JS API Key 切换高德真底图。
- **本地体验：** 克隆或下载仓库后，直接打开根目录 `index.html` 或 `web/index.html` 即可体验合成样例版（无需安装依赖、运行服务端或填写 Key）。如需在本地加载自己的高德实测快照，请按下方说明在本地运行 `node scripts/fetch_amap_poi.mjs` 生成被 `.gitignore` 忽略的 `web/data/shanghai_real.*`。

### 目录说明

```text
.
├── index.html                  # GitHub Pages 公开演示页（仅加载 data/demo_synthetic.js）
├── data/demo_synthetic.*       # 公开演示页合成样例数据（shanghai_real.* 已被忽略）
├── src/                        # 核心清洗、分析与智能体工具源码
├── tests/                      # 离线验收测试（含合成样例与治理校验）
├── scripts/
│   ├── build_demo.mjs          # 生成合成演示数据
│   └── fetch_amap_poi.mjs      # 可选：用个人 Key 在本地重新抓取高德 POI
├── web/
│   ├── index.html              # 本地开发前端页面（可配合本地 shanghai_real.* 使用）
│   └── data/demo_synthetic.*   # 合成演示样例（本地抓取的 shanghai_real.* 被忽略）
├── .github/
│   ├── workflows/ci.yml        # GitHub Actions CI（Node.js 20 / 22）
│   ├── ISSUE_TEMPLATE/         # Bug / Feature Issue 模板
│   └── PULL_REQUEST_TEMPLATE.md
├── docs/RELEASE_v1.0.1.md      # v1.0.1 发布说明（原 v1.0.0 已撤回退役）
├── CHANGELOG.md                # 版本更新日志
├── CONTRIBUTING.md             # 贡献指南
├── SECURITY.md                 # 安全政策与私密上报渠道
├── MAINTAINERS.md              # 维护者说明与发版流程
├── LICENSE                     # MIT 开源协议
└── .env.example                # 本地环境变量模板（.env 已忽略）
```

## 历史冻结实测基线（2026-12-22 18:55:10，已从公开分支历史清除）

> 说明：以下数字记录自 `2026-12-22 18:55:10` 本地冻结实测基线，未作修改。出于第三方数据合规与开源边界考虑，公开仓库与 GitHub Pages 现仅托管合成演示数据（`demo_synthetic.*`）；`2026-12-27` 已对 `main` 执行历史重写并删除旧 `v1.0.0` 标签与 Release，当前分支、标签与源码归档不再包含 `shanghai_real.*`（但按 GitHub 机制，历史改写不能保证清除既有第三方下载、外部缓存或平台保留的历史 PR 差异引用，详见 [SECURITY.md](SECURITY.md)）。

2026-12-22 18:55:10 高德开放平台实测覆盖上海 6 个代表片区，保留 **351 处运动相关 POI 样本、63 处疑似运动康复候选（待核验）、58 家综合医院线索**，剔除 **197 处足浴推拿噪声**，并记录 **9 条**名称强规则纠偏结果。浦东·张江样本为 51 处场馆、4 处疑似运动康复候选（待核验）、1 家综合医院线索和 38 处噪声。这 4 处候选包含曙光医院东院的康复医学科和骨科两个院内科室（各有独立点位）；医院主体单列为综合医院线索，不计入康复候选。最近距离中位数为 3.02 km，最远为 4.95 km；采集时高德路径规划估算最远点对驾车 18 分钟、6.84 km。另有 5 处已成圈对照区。

张江一键试放 1 个建议康复点后，最近距离中位数由 3.02 km 降至 1.18 km，最远距离由 4.95 km 降至 2.95 km，3 km 未覆盖率由 51%（26 座）降至 0%；新增覆盖 26 座场馆，32 座场馆距离缩短，其中 26 座进入 3 公里以内，片区转为已成圈对照区。推演使用直线距离初筛，实际选址仍需核对路网、人流、机构资质和现场条件。

以上是 `2026-12-22 18:55:10` 抓取并核对的 6 个真实检索片区样本，不代表上海全域普查；POI 按片区中心周边检索，未逐场馆穷尽 3 km 外围，边缘未覆盖点仍需补查圈外服务。十二区压力场景是合成演示，不是十二个真实落地区。候选分类不等于资质认证，POI 数量不代表接诊能力或服务质量。

## AI 空间选址研报

1. 在红区榜选择片区（如「浦东 · 张江」），查看最远场馆路径说明（公开合成页显示演示路径；本地实测版显示采集时高德驾车规划，直线距离超 4 km 跳过步行查询）。
2. 点「一键试放建议点」，再点「生成 AI 选址研报」。无需 Key，本地按规则立即生成供需诊断、原始路径与医院线索、模拟前后对照和分阶段核验建议。试放只影响模拟，基线和原路径不变。
3. 点「复制 AI 空间上下文 Prompt」可获取本片区结构化摘要。若浏览器限制剪贴板写入，页面会提供可选中的文本。向外部服务粘贴前请确认数据使用权限。

**可选大模型 API** 在「接入大模型 API（可选）」填写 OpenAI 兼容的 Base URL（含版本前缀，如 `https://example.com/v1`）、Model 和临时 API Key。启用后，下次点击生成才会向该服务的 `/chat/completions` 发送当前片区汇总和模拟指标，不发送原始 POI 清单、拟建坐标或高德凭据。仅支持 HTTPS 或本机回环服务，需允许浏览器跨域请求，服务可能计费。配置加密后仅暂存于 `sessionStorage`，刷新、离页或主动清除即失效。前端仍能接触输入，请使用可信设备和限额凭据。

本地研报始终可见。模型鉴权失败、网络或跨域受限、30 秒超时、响应无效时，页面提示原因并自动保留本地研报。模型建议单独展示，须复核。

## Spatial Agent Toolset（MCP / Function Calling 兼容）

`src/agent_tools.mjs` 面向已有智能体宿主。下面的例子在项目根目录以 Node.js ES 模块运行，无需联网。

```js
import { readFileSync } from 'node:fs';
import { executeSpatialTool } from './src/agent_tools.mjs';
// 公开克隆默认使用合成演示数据；本地运行 fetch_amap_poi.mjs 后可替换为 web/data/shanghai_real.json
const dataset = JSON.parse(readFileSync('web/data/demo_synthetic.json', 'utf8'));
const call = (name, args) => executeSpatialTool(name, args, dataset);
const { zones } = call('list_priority_gaps', { level: 'red_gap', limit: 1 });
const zoneId = zones[0].id;
const { report } = call('analyze_zone_gap', { zoneId });
const simulate = points => call('simulate_rehab_placement', { zoneId, points });
const result = simulate([simulate([]).recommendedPoint]);
console.log(report, result.report);
```

- OpenAI Chat Completions 将 `SPATIAL_AGENT_TOOLS` 传给 `tools`，把返回的函数名和参数交给 `executeSpatialTool(name, args, dataset)`。参数支持对象或 JSON 字符串。
- MCP 宿主的 `tools/list` 返回 `{ tools: SPATIAL_MCP_TOOLS }`，`tools/call` 将请求参数交给 `callSpatialMcpTool(params, dataset)`。可与高德 MCP 服务在同一宿主中组合。项目提供工具描述与本地执行器，未启动 MCP 服务，未完成高德 MCP 线上联调。
- `points` 为 0–3 个互异的 GCJ-02 `[经度, 纬度]`。空数组只获取建议点。返回值含模拟前后指标、下一建议点、研报与 Prompt。宿主负责鉴权和外发范围，完整工具结果可能含点位信息。

## 自动化验收与 CI

在项目根目录运行：

```powershell
# 1. 合成样例与治理文档离线验收（无需真实高德快照与 API Key，CI 默认运行）
node tests/verify_synthetic.mjs

# 2. 全量离线验收（本地含 web/data/shanghai_real.json 时跑 21/21；缺失该忽略文件时自动回退合成样例验收）
node tests/verify_all.mjs
```

- `node tests/verify_synthetic.mjs` 实测 **PASS 10/10**：仅读取合成样例、`web/index.html` 与根目录 `index.html`，覆盖快照同步、清洗去重、空间边界、距离复算、红区多点试放、界面渲染与 XSS 转义、本地研报降级、MCP/Function Calling Schema 与执行闭环、零密钥静态安全扫描、开源治理文档及公开页合成数据边界校验。
- `node tests/verify_all.mjs` 在含本地真实快照的环境中实测 **PASS 21/21**；公开克隆中无真实快照时自动回退运行 `verify_synthetic.mjs`（**PASS 10/10**）。
- GitHub Actions CI（[`.github/workflows/ci.yml`](.github/workflows/ci.yml)）在每次 `push` / `pull_request` 到 `main` 时于 Node.js 20 与 22 矩阵自动运行上述两条离线检查。
- 扫描只用正则检测，不打开 `.env`，不能据此证明任意秘密均不存在。地图 SDK、模型接口和剪贴板采用离线替身，真实鉴权、线上调用和像素级布局另需实机验证。

## 自行采集高德 POI（仅限本地）

如需复现抓取脚本，需要 Node.js 20+、可用的高德开放平台账号及已开通相应权限的 Web 服务 Key。将 `.env.example` 复制为本地 `.env`，仅在本机填写 `AMAP_WEB_KEY`，再运行：

```powershell
node scripts/fetch_amap_poi.mjs
```

运行后将在本地生成被 `.gitignore` 忽略的 `web/data/shanghai_real.json` 与 `web/data/shanghai_real.js`。`.env` 与 `shanghai_real.*` 均不得提交到公开仓库或分享。高德权限、配额和数据使用要求以平台当前规则为准。

## 协作与治理

- [贡献指南 CONTRIBUTING.md](CONTRIBUTING.md)
- [安全政策 SECURITY.md](SECURITY.md)
- [维护者说明 MAINTAINERS.md](MAINTAINERS.md)

## 版本记录与发布

- [更新日志 CHANGELOG.md](CHANGELOG.md)
- [v1.0.1 Release 发布说明](docs/RELEASE_v1.0.1.md)

（原 `v1.0.0` 标签与 Release 因历史包含 `data/shanghai_real.*` 已于 `2026-12-27` 撤回退役。）

## 开源协议

本项目代码采用 [MIT License](LICENSE) 开源（Copyright (c) 2026 Zichen Yang）。第三方高德开放平台接口及地图数据仍须遵守高德开放平台现行服务条款与使用授权。
