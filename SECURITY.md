# 安全政策（Security Policy）

## 支持版本

| 版本 | 是否接收安全修复 |
| --- | --- |
| `1.0.x` | 是 |
| `< 1.0.0` | 否 |

## 私密上报漏洞

**请勿在公开 Issue 或 Pull Request 中直接披露安全漏洞、凭据泄露或可复现的攻击细节。**

请优先通过以下私密渠道联系维护者：

1. **GitHub Security Advisories（首选）**：[提交私密安全报告](https://github.com/debaofly/shanghai-rehab-map/security/advisories/new)
2. **邮件联系**：`debaofly@gmail.com`（标题请注明 `[Security] shanghai-rehab-map`）

上报时请尽量附上：受影响文件/版本、复现步骤（请使用占位值，勿附真实 Key）、影响范围和可能的修复建议。单维护者项目不设固定响应 SLA，收到后会尽快评估与回应。

## 数据与凭据边界

- **公开仓库当前分支与历史清理边界**：公开仓库与 GitHub Pages 演示页仅托管合成样例（`data/demo_synthetic.*`、`web/data/demo_synthetic.*`）。`2026-12-27` 已对 `main` 执行历史重写并删除旧 `v1.0.0` 标签与 Release，使当前分支、标签、公开页面与源码归档不再包含 `data/shanghai_real.*`。**边界说明**：Git 历史改写与强推无法保证消除历史发生过的第三方克隆/下载、搜索引擎或 CDN 缓存，亦无法通过普通 `git push --force` 删除 GitHub 服务端保留的历史 PR 差异引用或孤立提交缓存。若发现任何残留敏感内容或未授权再分发风险，请通过上述私密渠道联系维护者。
- **可选高德底图凭据**：用户在地图控件中输入的 JS API Key 与安全密钥仅在当前浏览器内存中使用，不写入文件、不写入浏览器持久存储、不上传至项目方服务器。
- **可选外部大模型 API**：用户主动配置 OpenAI 兼容接口时，配置经加密后仅暂存于当前标签页的 `sessionStorage`，刷新、离页或点击清除即失效；仅发送当前片区汇总与模拟指标，不发送原始 POI 清单、拟建坐标或高德凭据。由于运行在前端浏览器中，请仅在可信设备上使用限额临时凭据。
- **静态扫描局限**：`tests/static_scan.mjs` 与 `tests/verify_synthetic.mjs` 会对指定目录与文档执行常见凭据模式正则扫描，且不会读取 `.env`。正则扫描不能保证检测出所有可能的秘密，提交前仍需人工核对改动。
