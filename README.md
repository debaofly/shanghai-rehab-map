# 运动场馆到了，运动康复还没到

上海运动损伤康复服务空间缺口诊断台。项目用高德 POI 初筛运动设施、专业运动康复候选和易混淆结果，再以空间距离识别值得进一步调查的片区。它提供可交互地图、清洗审计、片区对照和模拟补位选址推演。

## 在线体验与本地打开

- **在线体验：** 当前仓库未附公开部署地址。部署后可在此补充赛事网页或在线演示链接。
- **本地体验：** 下载或解压项目后，直接打开 `web/index.html`。离线坐标图开箱即用，无需安装依赖、运行服务端或填写 Key。需要高德在线底图时，可在页面地图控件中自行填写个人高德 JS API Key。

## 实测与空间推演

2026-12-21 19:29:33 高德开放平台实测覆盖上海 6 个代表片区，保留 **347 处公共运动设施、58 处正规运动康复候选、23 家综合医院线索**，剔除 **198 处足浴推拿噪声**，并纠偏 **9 家**平台大类误标机构。浦东·张江样本为 51 处场馆、4 处康复候选、0 家综合医院线索和 39 处噪声。最近康复距离中位数为 3.05 km，最远为 4.92 km，最远场馆驾车实测 18 分钟、6.85 km。另有 5 处已成圈对照区。

张江一键试放 1 个建议康复点后，最近距离中位数由 3.05 km 降至 1.27 km，最远距离由 4.92 km 降至 3.40 km，3 km 未覆盖率由 53%（27 座）降至 2%（1 座）；新增覆盖 26 座场馆，32 座场馆距离缩短，片区转为已成圈对照区。推演使用直线距离初筛，实际选址仍需核对路网、人流、机构资质和现场条件。

以上数据是 6 个片区的检索样本，不代表上海全域普查。候选分类不等于资质认证，地图 POI 数量也不代表接诊能力或服务质量。

## AI 空间选址研报

1. 在红区榜选择「浦东 · 张江」，查看最远场馆的高德驾车规划。直线距离超过 4 km，采集时跳过了步行查询。
2. 点「一键试放建议点」，再点「生成 AI 选址研报」。无需 Key，本地按规则立即生成供需诊断、原始路径与医院线索、模拟前后对照和分阶段核验建议。试放只影响模拟，基线和原路径不变。
3. 点「复制 AI 空间上下文 Prompt」可获取本片区结构化摘要。若浏览器限制剪贴板写入，页面会提供可选中的文本。向外部服务粘贴前请确认数据使用权限。

**可选大模型 API** 在「接入大模型 API（可选）」填写 OpenAI 兼容的 Base URL（含版本前缀，如 `https://example.com/v1`）、Model 和临时 API Key。启用后，下次点击生成才会向该服务的 `/chat/completions` 发送当前片区汇总和模拟指标，不发送原始 POI 清单、拟建坐标或高德凭据。仅支持 HTTPS 或本机回环服务，需允许浏览器跨域请求，服务可能计费。配置加密后仅暂存于 `sessionStorage`，刷新、离页或主动清除即失效。前端仍能接触输入，请使用可信设备和限额凭据。

本地研报始终可见。模型鉴权失败、网络或跨域受限、30 秒超时、响应无效时，页面提示原因并自动保留本地研报。模型建议单独展示，须复核。

## Spatial Agent Toolset（MCP / Function Calling 兼容）

`src/agent_tools.mjs` 面向已有智能体宿主。下面的例子在项目根目录以 Node.js ES 模块运行，无需联网。

```js
import { readFileSync } from 'node:fs';
import { executeSpatialTool } from './src/agent_tools.mjs';
const dataset = JSON.parse(readFileSync('web/data/shanghai_real.json', 'utf8'));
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

## 自动化验收

在项目根目录运行：

```powershell
node tests/verify_all.mjs
```

本地实测 **PASS 11/11**。原有 8 项保留，新增 09 研报与无 Key 降级、10 工具 Schema 与执行、11 指定目录及 README 的凭据模式扫描。第 11 项只用正则检测，不打开 `.env`，不能据此证明任意秘密均不存在。地图 SDK、模型接口和剪贴板采用离线替身，真实鉴权、线上调用和像素级布局另需实机验证。

## 自行采集高德 POI

如需复现抓取脚本，需要 Node.js 20+、可用的高德开放平台账号及已开通相应权限的 Web 服务 Key。将 `.env.example` 复制为本地 `.env`，仅在本机填写 `AMAP_WEB_KEY`，再运行：

```powershell
node scripts/fetch_amap_poi.mjs
```

`.env` 是本地凭据文件，不要提交到仓库或分享。高德权限、配额和数据使用要求以平台当前规则为准。

## 文档

- [作品方案与数据、方法说明](docs/作品方案.md) · [四条政策与循证来源](docs/作品方案.md#权威政策与临床循证背景)
- [答辩稿、演示分镜与评委问答](docs/答辩与演示.md) · [90 秒录屏脚本](docs/答辩与演示.md#90-秒参赛演示录屏分镜与口播逐字稿)
