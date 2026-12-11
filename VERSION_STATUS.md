# 发布状态

产品版本号以 `package.json` 的 `version` 字段为准。本页记录分发渠道状态，不替代 `CHANGELOG.md` 的变更历史或 `docs/release-process.md` 的发布流程。

最后核对：2026-12-11 20:36（Asia/Shanghai）

| 项目 | 当前状态 | 说明 |
|---|---|---|
| 主仓库待发版本 | `1.4.0-rc.2` | main 分支的 package.json 仍是该版本；1.4.x 系列没有上 npm；该版本标签与 Release 已按用户要求移除 |
| 分发渠道当前版本 | `1.3.1` | 从分支 `rc7-style2` 打标签，内容与 1.3.1-rc.8 相同，保留用户认可的 rc.3 外观 |
| npm `latest` | `1.3.1` | 2026-12-11 20:35 UTC+8 在官方源确认，正式版发布不带 `--tag rc` |
| npm `rc` | `1.3.1-rc.8` | 2026-12-11 20:00 UTC+8 在官方源确认，CI 运行 `48777653306` 的 validate 与 publish 都是 success |
| npm `next` | 未使用 | 保留给实验性版本 |
| npm 已移除版本 | `1.3.1-rc.5`、`1.4.0-rc.2` | 用户在交互终端执行 unpublish |
| GitHub Release `v1.3.1-rc.8` | 已发布，prerelease | 标签指向提交 `60a4e2a`；附件 `dsh-session-status-marker-1.3.1-rc.8.tgz` 为 160,686 字节，SHA256 `6085e8635d36f8f2118dd10e11f2c9c0e8708567cc31cc67f6d09aaba6f594d5` |
| GitHub Release `v1.3.1` | 已发布，正式版 | 标签指向提交 `5c8f0fb`；附件 `dsh-session-status-marker-1.3.1.tgz` 为 160,683 字节，SHA256 `498BC38193082FCE5FFE5DC704F2C4A98B27B9C334222069ECAE1309F12E0A51`；CI 运行 `48782954806` 的 validate 与 publish 都是 success |
| GitHub 已移除的 Release 与标签 | `v1.3.1-rc.5`、`v1.3.1-rc.6`、`v1.3.1-rc.7`、`v1.4.0-rc.1` | 2026-12-11 20:35 UTC+8 删除，坏样式版本不再可从 GitHub Release 下载；远端标签一并删除 |
| 实机验收 | dev4090 浅色主题通过（2026-12-11） | 卡面白底、八格图标与文字层次清楚，见 `docs/acceptance-and-regression.md` §3.35 |
| 待处理 | 桌面 GUI profile 的插件版本仍为 `1.3.1-rc.7` | 规则禁止在正在使用的 GUI profile 安装插件；如用户要求升级，单独说明影响后再操作 |

更新本页前，先用 npm 与 GitHub 的实际状态核对分发标签和 Release。每次发布按 `docs/release-process.md` §7.2 第 17 步更新本页。

