# 发布状态

产品版本号以 `package.json` 的 `version` 字段为准。本页记录分发渠道状态，不替代 `CHANGELOG.md` 的变更历史或 `docs/release-process.md` 的发布流程。

最后核对：2026-12-11 03:30（Asia/Taipei）

| 项目 | 当前状态 | 说明 |
|---|---|---|
| 主仓库待发版本 | `1.4.0-rc.2` | main HEAD `cc7d84e` 的 package.json 仍是该版本；1.4.x 系列没有上 npm，正式版要等用户桌面端验收通过后再定版本号 |
| 分发渠道当前版本 | `1.3.1-rc.6` | 从分支 `rc6-pub` 的提交 `2b0f7d6` 发布，内容是 1.3.1-rc.5 之前的悬停卡样式，改回了 `7fb7eef` 的布局与配色 |
| npm `latest` | `1.3.0` | 未因预发布变动，最近一次核对：2026-12-11 03:27 |
| npm `rc` | `1.3.1-rc.6` | 2026-12-10 04:38 UTC 由 Trusted Publishing 发布，CI 运行 48473019399 的 validate 与 publish 都是 success |
| npm `next` | 未使用 | 保留给实验性版本 |
| npm 已移除版本 | `1.3.1-rc.5`、`1.4.0-rc.2` | 用户在交互终端执行 unpublish；`versions` 现只保留 `1.3.1-rc.1`、`1.3.1-rc.3`、`1.3.1-rc.6` |
| GitHub Release `v1.3.1-rc.6` | 已发布，prerelease | 标签 `v1.3.1-rc.6` 是附注标签，指向 `2b0f7d6`；附件 `dsh-session-status-marker-1.3.1-rc.6.tgz` 为 164,440 字节，SHA256 `4b5e930ddb3b4807de48500339a5ac3bf56bca116242df5af03c3acf4868f249` |
| GitHub Release `v1.3.1-rc.5` | 已发布，prerelease | 标签 `v1.3.1-rc.5` 指向 `3b75560`；npm 侧同版本已撤回，只在 GitHub 留有构建 |
| GitHub Release `v1.4.0-rc.1` | 已发布，prerelease | 只在 GitHub，未上 npm，包内容不含 `9147a60` 与 `2dafc1a` 两个客户端修复 |
| GitHub Release `v1.4.0-rc.2` | 已删除 | 用户删除了这个 Release，标签 `v1.4.0-rc.2` 与对应提交仍在本地与远端历史里 |
| 实机验收 | dev4090 通过（2026-12-11） | 按用户路径从 npm 装 1.3.1-rc.6 到独立 profile，几何、亮暗截图、提示气泡、真实指针点格、跨进程持久化三次与 HTTP 回路都通过，见 `docs/acceptance-and-regression.md` §3.34 |
| 待处理 | 用户桌面端验收 1.3.1-rc.6；`v1.4.0-rc.1` 与 `v1.4.0-rc.2` 标签与 Release 的去留待用户决定 | 正式版发布须等用户实际前端验收通过；桌面 profile 当前依赖 `1.3.1-rc.3`，按用户决定保持不变 |

更新本页前，先用 npm 与 GitHub 的实际状态核对分发标签和 Release。每次发布按 `docs/release-process.md` §7.2 第 17 步更新本页。
