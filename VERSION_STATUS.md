# 发布状态

产品版本号以 `package.json` 的 `version` 字段为准。本页记录分发渠道状态，不替代 `CHANGELOG.md` 的变更历史或 `docs/release-process.md` 的发布流程。

最后核对：2026-12-09 18:38（Asia/Taipei）

| 项目 | 当前状态 | 说明 |
|---|---|---|
| 本地待发版本 | `1.4.0-rc.2` | 主仓库 HEAD `346cfa4` 的 package.json 仍为该版本；用户决定分发渠道改用 `1.3.1-rc.5` |
| npm `latest` | `1.3.0` | 未因预发布变动，最近一次核对：2026-12-09 18:37 |
| npm `rc` | `1.3.1-rc.5` | 最近一次核对：2026-12-09 18:37，CI 运行 48282341672 通过 Trusted Publishing 发布 |
| npm `next` | 未使用 | 保留给实验性版本 |
| GitHub Release `v1.3.1-rc.5` | 已发布，prerelease | 标签 `v1.3.1-rc.5` 已移到提交 `3b75560`，npm 已发布同版本 |
| GitHub Release `v1.4.0-rc.2` | 已发布，prerelease | 用户决定撤回 npm 版本，撤回命令见 `docs/release-process.md` §10.7 |
| GitHub Release `v1.4.0-rc.1` | 已发布，prerelease | 只在 GitHub，未上 npm；含更早的代码版本 |
| 待处理 | `1.4.0-rc.2` 的 npm 撤回由用户在交互终端执行；用户桌面端验收与 dev4090 真机截图验收待完成 | 正式版发布须等用户实际前端验收通过；桌面 profile 当前依赖 `1.3.1-rc.3`，按用户决定保持不变 |

更新本页前，先用 npm 与 GitHub 的实际状态核对分发标签和 Release。每次发布按 `docs/release-process.md` §7.2 第 17 步更新本页。
