# 发布状态

产品版本号以 `package.json` 的 `version` 字段为准。本页记录分发渠道状态，不替代 `CHANGELOG.md` 的变更历史或 `docs/release-process.md` 的发布流程。

最后核对：2026-12-11 19:55（Asia/Shanghai）

| 项目 | 当前状态 | 说明 |
|---|---|---|
| 主仓库待发版本 | `1.4.0-rc.2` | main 分支的 package.json 仍是该版本；1.4.x 系列没有上 npm |
| 分发渠道当前版本 | `1.3.1-rc.8` | 从分支 `rc7-style2` 发布，内容是 1.3.1-rc.3 的六个客户端文件，未标记会话不再显示灰字 |
| npm `latest` | `1.3.0` | 未因预发布变动 |
| npm `rc` | `1.3.1-rc.8`（待 CI 发布） | 发布前指向 `1.3.1-rc.7`；预发布经 release.yml 的 OIDC 可信发布上线 |
| npm `next` | 未使用 | 保留给实验性版本 |
| npm 已移除版本 | `1.3.1-rc.5`、`1.4.0-rc.2` | 用户在交互终端执行 unpublish |
| GitHub Release `v1.3.1-rc.8` | 待建 | 标签指向发布提交，附件 `dsh-session-status-marker-1.3.1-rc.8.tgz` 为 160,686 字节 |
| GitHub Release `v1.3.1-rc.7` | 已发布，prerelease | npm `rc` 曾指向该版本 |
| GitHub Release `v1.4.0-rc.1` | 已发布，prerelease | 只在 GitHub，未上 npm |
| 实机验收 | dev4090 浅色主题通过（2026-12-11） | 卡面白底、八格图标与文字层次清楚，见 `docs/acceptance-and-regression.md` §3.35 |
| 待处理 | 用户桌面端验收 `1.3.1-rc.8`；`v1.4.0-rc.1` 与 `v1.4.0-rc.2` 标签与 Release 去留待用户决定 | 正式版发布须等用户实际前端验收通过 |

更新本页前，先用 npm 与 GitHub 的实际状态核对分发标签和 Release。每次发布按 `docs/release-process.md` §7.2 第 17 步更新本页。
