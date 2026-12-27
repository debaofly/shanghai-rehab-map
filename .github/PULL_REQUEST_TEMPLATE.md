## 改动说明

简述本次 PR 的目标、主要变更点及未改动边界。

Closes #

## 验证结果

请在本地运行并填写实际结果：

- [ ] `node tests/verify_synthetic.mjs`（结果：）
- [ ] `node tests/verify_all.mjs`（结果：）

## 安全与合规自检

- [ ] 未包含 `.env`、任何 API Key、Token 或 32 位十六进制凭据样串
- [ ] 未提交本地抓取的真实高德 POI 快照（`data/shanghai_real.*`、`web/data/shanghai_real.*`）
- [ ] 公开演示页继续使用合成样例数据（无 404 请求）
- [ ] 未修改历史 `2026-12-22 18:55:10` 冻结研究基线数字（如涉及说明更新，已保留原数字）
