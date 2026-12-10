---
name: release-acceptance
description: 发布 dsh-session-status-marker 前在 dev4090 做实机验收。覆盖部署链路、几何与截图目检、亮暗主题、跨进程持久化、坑规避与团队分工。发布任何 -rc.N 或正式版前按此执行。
---

# 发布前实机验收（dev4090）

## 何时读
准备发布插件新版本（-rc.N 或正式版），需要在真实 DSH GUI 上做实机验收时读取。

## 前置条件
- 本地已通过 pnpm run typecheck / pnpm run build / pnpm run test（三条 EXIT=0）。
- dev4090 可 ssh；DSH 安装在 C:\Users\Administrator\scoop\apps\deepseek-harness-pre\<版本>，CLI 入口是 resources\runtime\cli\bin\dsh.cmd（不在 PATH，必须用绝对路径）。
- 验收 home 固定 %TEMP%\.drafts\dsh-session-marker\dsh-home，不碰真实 profile。
- CDP 经 ssh -L 9333:127.0.0.1:9333 dev4090 转发；驱动脚本见 .drafts/cdp.mjs。

## 步骤

### 1. 打包并上传
- pnpm pack --out dist/%s-%v.tgz，记下文件名与字节数。
- 优先 scp 到 dev4090；scp 报「找不到指定的路径」时改 base64 经 ssh stdin 写入，大包分块。

### 2. 探测安装形态
- 每次验收前先确认 DSH 安装位置与版本，据此重写 CLI shim：scoop 版无 dsh shim，要用 DeepSeek Harness.exe 加 ELECTRON_RUN_AS_NODE=1 --expose-internals 跑 asar 内 cli.js；常规安装在 resources\runtime\cli\bin\dsh.cmd。
- 判据：--version 返回预期版本。

### 3. 停旧服务并装插件
- Get-NetTCPConnection -LocalPort 3099 -State Listen 取 PID 后 Stop-Process（进程名 DeepSeek Harness.exe，taskkill /IM node.exe 无效）。
- dsh plugin --profile smoke add <tgz>；peerDependencies 不符先 allow-version ... --accept-risk。
- 坑 1：plugin add 在「Already up to date」分支不写 bundles（图标全无、client.js fetch 404），先 plugin remove 再 add。
- 判据：profiles/smoke/package.json 的 dsh.profile.bundles 含本插件、依赖为 file:<tgz 绝对路径>；--dump-config 出现 application: applied。

### 4. 起 web 并接 CDP
- 用本地后台作业跑 ssh dev4090 "cmd /c start-web2.cmd"（普通 ssh 前台命令会随会话退出杀掉服务），从作业输出读 token。
- 坑 2：Start-Process cmd 起的服务随 ssh 会话退出被杀，必须本地后台作业保活。
- dev4090 上 Edge 常驻 --remote-debugging-port=9333，本机转发后用 .drafts/cdp.mjs 操作。

### 5. 几何断言
读 getBoundingClientRect()，逐项记录实际值与期望值：
- 行尾触发按钮 24×24、内嵌 svg 16×16。
- 悬停卡 8 格选择器 cellRows 只有一个 y 值（单行）；格子 22×22、padding 2px、box-sizing border-box。
- 证据写法：读了哪个属性、实际值、期望值三项齐全，禁止写「看起来正常」。

### 6. 截图目检（亮色 + 暗色）
- 存 .drafts/shots/，文件名以版本开头（如 v140-card-guard.png），浅色与深色各一张。
- 坑 3：Emulation.setEmulatedMedia 是会话级；ui-theme preference 为 dark 时媒体模拟对 DSH 主题解析无效，先把 preference 改 system，设置/悬停/截图放同一 CDP 连接。
- 判据（悬停卡配色）：两套主题 cardBg 都必须读到宿主深色（约 rgb(44,44,46)），浅色读到白即回归失败。插件只保留 cursor: default，不重绘卡面。
- 坑 4：无头/远程 Edge hover card 永不出现，Edge 启动加 --blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4；CDP hover 用 dispatchEvent(new PointerEvent('pointerover',{pointerType:'mouse',...}))。

### 7. 交互与持久化
- 触屏入口：Emulation.setEmulatedMedia(hover:none, pointer:coarse) 下面板 panelOpen:true。判据是「面板能打开」，不是「strip 显示」（坑 5：媒体查询不重算容器显隐）。触屏下宿主隐藏行内 slot，入口只能用会话菜单项。
- 菜单高亮 / 8 格选择器：读 button[aria-pressed] 数量、坐标、计算颜色；读 aria-expanded。
- 备注编辑：写入带备注标记后读 noteText；换状态后确认备注保留。
- 跨进程持久化：杀掉 3099 进程重启再刷新，标记仍在；连续三次复验。
- HTTP 回路：未带 token 401、空参 400、写后回读 200、落盘 storages/session_status_marker/marks/<sid>.json 存在。

## 验收判据汇总
- 几何断言逐项实际值 = 期望值。
- 两套主题截图齐全，悬停卡 cardBg 都读到宿主深色。
- 跨进程持久化连续三次通过。
- 截图路径写进 docs/acceptance-and-regression.md 对应版本小节。

## 团队分工
每个派发单写五项：输入、产出、验收判据、写入范围白名单、时间预算。共享文件（AGENTS.md、README.md、CHANGELOG.md、package.json）由主会话独占。
- Explorer：查环境 + 部署 + CDP 截图。验收判据：每项观测值有命令与返回值，截图路径可复查。
- Librarian：把 docs/acceptance-and-regression.md 某版本判据抽成清单。验收判据：每条能落到「读哪个属性、期望值」。
- Oracle：复核子代理结论是否真跑、是否越判据。验收判据：结论与产物一致，任一条对不上即打回。
- Council：评审是否触及公共契约、判据本身是否合理。验收判据：给出必须修改/建议修改/仅说明三态。

## 坑速查
| 现象 | 规避 |
|---|---|
| plugin add 不写 bundles | 先 plugin remove 再 add |
| scp 失败 / ssh 内联 $ 被提前展开 | base64 经 ssh stdin 写入；脚本写 .ps1 后 powershell -File 执行 |
| web 起完就停 | 本地后台作业保活，token 从作业输出读 |
| 深色截图回浅色 | 先 preference=system，同 CDP 连接内完成 |
| hover card 永不出现 | Edge 加 blink-settings；CDP 用 pointerType:'mouse' |
| 切换开关点一次开又关 | 用页面内 element.click()，不用 CDP 双派发 |
| cordis.patch.yml 设置跨重启丢失 | 移除文件 UTF-8 BOM |

## 版本管理
- 本 skill 放 <projectRoot>/.dsh/skills/release-acceptance/SKILL.md，随插件仓库走 Git 版本管理。
- frontmatter 不带 version（DSH 不解析）；文档头部维护「文档版本 + 对应插件版本 + 最后更新」，变更写进 CHANGELOG.md 的 [Unreleased] 段，发布时按 Keep a Changelog 六分类归并。
- 验收证据与截图路径只进 docs/acceptance-and-regression.md，不进 CHANGELOG。
- 推送前 git grep 核对无凭据、口令、内网地址（IP 与登录用户名不进文档）。

## 参考
- docs/acceptance-and-regression.md（历史判据与证据）
- docs/release-process.md（发布流程）
- docs/project-memory.md §5（环境事实与坑）
- .research/dsh-repo/docs/subsystems/skills.md（DSH skill 规范权威）
