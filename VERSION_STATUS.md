# 发布状态

产品版本号以 `package.json` 的 `version` 字段为准。本页记录分发渠道状态，不替代 `CHANGELOG.md` 的变更历史或 `docs/release-process.md` 的发布流程。

最后核对：2026-12-03（Asia/Taipei）

| 项目 | 当前状态 | 说明 |
|---|---|---|
| 本地待发版本 | `1.4.0-rc.1` | 已创建 GitHub 预发布；npm 尚未发布 |
| npm `latest` | `1.3.0` | 最近一次核对：2026-12-03 |
| npm `rc` | `1.3.1-rc.3` | 最近一次核对：2026-12-03 |
| npm `next` | 未使用 | 保留给实验性版本 |
| GitHub Release `v1.4.0-rc.1` | 已发布，prerelease | 附件与本地打包文件一致 |
| GitHub Release `v1.3.1-rc.5` | 已发布，prerelease | npm 尚未发布该版本 |
| 待处理 | npm 发布权限待恢复；用户桌面端验收待完成 | `1.3.1-rc.5` 与 `1.4.0-rc.1` 的 npm 发布均未完成；正式版发布须等用户实际前端验收通过 |

更新本页前，先用 npm 与 GitHub 的实际状态核对分发标签和 Release。每次发布按 `docs/release-process.md` §7.2 第 17 步更新本页。
