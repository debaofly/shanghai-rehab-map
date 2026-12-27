# 维护者说明（Maintainers）

## 项目维护者

| 角色 | 姓名 | GitHub | 联系邮箱 |
| --- | --- | --- | --- |
| 唯一维护者 | Zichen Yang | [@debaofly](https://github.com/debaofly) | `debaofly@gmail.com` |

## 项目定位与边界

- `shanghai-rehab-map`（RehabMap）是个人研究与开源工程项目，用于演示运动设施与疑似运动康复服务空间缺口的初筛方法、清洗审计、离线交互可视化与智能体工具接口。
- 本项目**不是**临床诊疗工具、执业资质核验系统或官方规划标准，也不代表商业化 SLA 服务。
- 本仓库不虚构外部用户规模、下载量、star 数或第三方采用背书；相关历史实测数字均固定对应 `2026-12-22 18:55:10` 快照并保持只读说明。

## 治理与合并流程

1. **Issue 优先**：除极小勘误外，功能/数据边界/CI/文档改动均通过 Issue 记录范围与非目标。
2. **分支与 PR**：改动通过特性分支提交 Pull Request，在 PR 描述中关联对应 Issue（例如 `Closes #N`）。
3. **CI 门控**：合入 `main` 前必须通过 `.github/workflows/ci.yml`（Node.js 20 与 22 运行 `verify_synthetic.mjs` 与 `verify_all.mjs`）。
4. **数据合规门控**：合并前核对不含 `.env`、真实 API Key 或本地抓取的 `shanghai_real.*` 原始快照。

## 发布流程

- 版本号遵循语义化版本（SemVer）：兼容性修正与工程治理补强递增 patch（如 `v1.0.1`），新增兼容功能递增 minor，破坏性变更递增 major。
- 每次发版同步更新 `CHANGELOG.md` 与 `docs/RELEASE_vX.Y.Z.md`，在 `main` 上通过测试后创建带附注标签 `git tag -a vX.Y.Z -m "vX.Y.Z"` 并发布对应的 GitHub Release。
- Release 说明中的仓库文件链接统一使用对应 tag 的完整 GitHub URL（`.../blob/vX.Y.Z/...`），避免 Release 页内相对路径失效。

## 许可证

本项目源代码基于 [MIT License](LICENSE) 开源。第三方高德开放平台接口与数据仍须遵守高德开放平台现行条款。
