# 发布状态

产品版本号以 `package.json` 的 `version` 字段为准。本页记录分发渠道状态，不替代 `CHANGELOG.md` 的变更历史或 `docs/release-process.md` 的发布流程。

最后核对：2026-12-16（Asia/Shanghai，1.4.0-rc.2 被撤销后换号重发为 1.4.0-rc.3）

| 项目 | 当前状态 | 说明 |
|---|---|---|
| 主仓库待发版本 | 无 | `1.4.0-rc.3` 已发布到 npm `rc` 与 GitHub Release，见下 |
| 分发渠道当前版本 | `1.3.1` | 从分支 `rc7-style2` 打标签，内容与 1.3.1-rc.8 相同，保留用户认可的 rc.3 外观 |
| npm `latest` | `1.3.1` | 2026-12-11 20:35 UTC+8 在官方源确认，正式版发布不带 `--tag rc` |
| npm `rc` | `1.4.0-rc.3` | 2026-12-16 20:50 UTC+8 发布；CI 运行 `49800319438` 的 validate 与 publish 都是 success；registry 的 `dist.shasum` 为 `76bcd848d71e0fa07b872f750cdae90dd9256c31`（CI 打包产物），provenance 写入 transparency log logIndex 4436072165 |
| npm `next` | 未使用 | 保留给实验性版本 |
| npm 已移除版本 | `1.3.1-rc.5`、`1.4.0-rc.2` | 用户在交互终端执行 unpublish |
| GitHub Release `v1.3.1-rc.8` | 已发布，prerelease | 标签指向提交 `60a4e2a`；附件 `dsh-session-status-marker-1.3.1-rc.8.tgz` 为 160,686 字节，SHA256 `6085e8635d36f8f2118dd10e11f2c9c0e8708567cc31cc67f6d09aaba6f594d5` |
| GitHub Release `v1.3.1` | 已发布，正式版 | 标签指向提交 `5c8f0fb`；附件 `dsh-session-status-marker-1.3.1.tgz` 为 160,683 字节，SHA256 `498BC38193082FCE5FFE5DC704F2C4A98B27B9C334222069ECAE1309F12E0A51`；CI 运行 `48782954806` 的 validate 与 publish 都是 success |
| GitHub Release `v1.4.0-rc.1` | 已发布，prerelease | 2026-12-13 16:14 创建，标签指向提交 `f3647f8`；附件 `dsh-session-status-marker-1.4.0-rc.1.tgz` 为 160,850 字节，digest `sha256:c921265ed8510252665762f6a837203505acd59a692922ce170bcf8b5ba1b378`（与本地打包产物一致） |
| GitHub Release `v1.4.0-rc.3` | 已发布，prerelease | 2026-12-16 20:48 创建，标签指向提交 `342e6d3`；附件 `dsh-session-status-marker-1.4.0-rc.3.tgz` 为 198,088 字节，SHA256 `a925d4e41dd5f1c8be52fc657d0bb9d8a048f69d60509163802a5640a7a633fa`（本地打包产物；CI 独立跑 `pnpm pack`，registry 上的 dist.shasum 与之不同属正常） |
| GitHub 已移除的 Release 与标签 | `v1.3.1-rc.5`、`v1.3.1-rc.6`、`v1.3.1-rc.7`、旧 `v1.4.0-rc.1` | 2026-12-11 20:35 UTC+8 删除，坏样式版本不再可从 GitHub Release 下载；远端标签一并删除；新 `v1.4.0-rc.1` 见上 |
| 实机验收 | dev4090 通过（2026-12-13） | 1.4.0-rc.1 排版对齐：八格单行 22×22、浅卡面 rgb(255,255,255)、深卡面 rgb(44,44,46)、跨进程持久化，见 `docs/acceptance-and-regression.md` §3.36 |
| 可编辑配置页实机验收 | dev4090 通过（2026-12-15） | 1.4.0-rc.2 九项字段显示、数值保存回读、布尔即时生效、页面重载后持久化、亮暗截图，见 `docs/acceptance-and-regression.md` §3.37 |
| 桌面 GUI profile | 用户已自行安装 `1.4.0-rc.1`（2026-12-14 确认） | 2026-12-14 用户确认自行安装；此前「待处理」项（1.4.0-rc.1 发布后由用户自行决定升级）就此关闭 |

更新本页前，先用 npm 与 GitHub 的实际状态核对分发标签和 Release。每次发布按 `docs/release-process.md` §7.2 第 17 步更新本页。
