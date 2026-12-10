---
name: release-acceptance
description: 发布 dsh-session-status-marker 前在 dev4090 做实机验收。覆盖部署链路、几何与截图目检、亮暗主题、跨进程持久化、坑规避与团队分工。发布任何 -rc.N 或正式版前按此执行。
---

# 发布前实机验收（dev4090）

> 文档版本 v3（2026-12-11，对应插件 1.3.1-rc.6）。v1 里的 `C:\Users\Administrator` 是控制台代码页造成的显示乱码，不是真实用户名。v3 按 2026-12-11 的完整验收补正三处：Edge 必须是有界面实例，点格用真实指针，服务重启用 Win32_Process 创建。

## 何时读
准备发布插件新版本（-rc.N 或正式版），需要在真实 DSH GUI 上做实机验收时读取。

## 前置条件
- 本地已通过 `pnpm run typecheck` / `pnpm run build` / `pnpm run test`（三条 EXIT=0），并 `pnpm pack --out dist/%s-%v.tgz` 出包。
- dev4090 可 ssh。全部脚本按 `$env:USERPROFILE` 拼路径，脚本首行加 `[Console]::OutputEncoding=[System.Text.Encoding]::UTF8`；任何形如 Administrator / jaggar）。 / jaggar）；dsh 的目录名都是同一账号在不同代码页下的显示乱码，不要写死。
- 验收 home 固定 `%USERPROFILE%\rc6-accept\dsh-home`（按版本改后缀），通过 `$env:DSH_HOME` 指向，不碰真实 profile。
- SSH 偶发断连：`ssh: connect to host 100.64.0.4 port 22: Connection timed out` 与 ping 100% 丢包会同时出现，通常 2 分钟内自愈。看到就等 30 秒重试一次，不要连打。

## 步骤

### 1. 准备安装形态
- 先确认 DSH 是否还在：`%USERPROFILE%\scoop\apps\deepseek-harness-pre\<版本>\resources\runtime\cli\bin\dsh.cmd` 存在就 `--version` 核对。不存在就先装（scoop 或 pnpm 全局），不要复用别人的安装目录。
- 建全新 home：`$env:DSH_HOME=%USERPROFILE%\<版本>-accept\dsh-home`，首个 `dsh` 调用会自动铺出 `profiles/`、`storages/`、`.credentials.yaml`。

### 2. 装插件（走真实用户路径）
- npm 路径：`dsh plugin --profile web add dsh-session-status-marker@<版本>`；GitHub 路径：`dsh plugin --profile web add <Release tgz 的 https 直链>`。两条都算合格，记下用的是哪条。
- 坑 1：`plugin add` 在「Already up to date」分支不写 bundles，客户端整包不加载。先 `plugin remove` 再 `add`。
- 判据：`profiles/web/package.json` 的 `dsh.profile.bundles` 含本插件；`--dump-config` 输出出现 `# == dsh-session-status-marker` 与 `- id: session-status-marker`。

### 3. 起 web
- `dsh --profile web --no-open --port 3098`，必须放在本地后台作业里跑 `ssh dev4090 "cmd /c start-web.cmd"`，输出行 `dsh web: http://127.0.0.1:3098/?token=...` 里取 token。
- 坑 2：普通 ssh 前台命令或 `Start-Process cmd` 起的服务随会话退出被杀。
- 重启服务（跨进程持久化要用）：先 `Stop-Process -Id <旧 pid>`，再用 `Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{CommandLine='cmd.exe /c ""<start-web.cmd>" > "<web-run.log>" 2>&1"'}` 拉起，token 从 `web-run.log` 的 `token=([A-Za-z0-9_\-]+)` 取。每次重启都换 token，不要复用。
- 坑：`dsh --dump-config` 套上 `ELECTRON_RUN_AS_NODE=1` 会输出 0 字节；直接跑 `dsh.cmd --profile web --dump-config` 才有内容。

### 4. 起 Edge 并接 CDP
- Edge 用有界面实例，不要 `--headless=new`：`--remote-debugging-port=9335 --user-data-dir=%USERPROFILE%\<版本>-accept\edge-profile --window-size=1440,900 --blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4 "http://127.0.0.1:3098/?token=..."`。坑：无头实例即使带齐四个 blink 参数，宿主悬停卡也不弹，只有有界面实例才出卡。
- 这台机器没有活动桌面会话（`query session` 只有 session 0，虚拟屏 1024×768），窗口默认按 1020 宽布局。进页面后等 7 秒点「继续」，再用 `Emulation.setDeviceMetricsOverride {width:1440,height:900,deviceScaleFactor:1,mobile:false}` 设成 1440×900。
- 驱动脚本 `cdp-drive.mjs` 放远端 home：fetch `/json/list` 取 page target，全局 WebSocket 发 `Runtime.evaluate` / `Page.captureScreenshot`。执行用 `.cmd` 包装（`cd /d %USERPROFILE%` 后 `node cdp-drive.mjs ...`），嵌套 ssh 引号会坏。
- 先看 `netstat -ano | findstr :9333` 与页面 title。dev4090 上可能已有别人的 Edge 占 9223（user-data-dir lighthouse），不要动。

### 5. 造一条非空白会话（v1 漏掉的关键一步）
- 坑 6：宿主 `ui-workspace/src/client/rows/Rows.tsx:733-748` 用 `{!row.blank && (...)}` 门控 `sidebar.session.row.trailing` 插槽与 rowActions，新建会话标题是「新会话」、`sessionListMetadata.blank=true`，插件徽章与行内按钮一个都不渲染，`slotCount=0` 会被误判成插件没加载。
- 判据先行：先在页面里确认 `window.__DSH_SESSION_MARKER_CONFIG__` 存在、performance 里有 `dsh-session-status-marker/client.js`——这两项过了就说明插件已加载，`slotCount=0` 只是会话行空白。
- 造非空白会话：给 profile 配一个可用模型后发一条消息，或用 `dsh headless "..."` 在同一个 home 里跑一次；单纯改 `sessionListMetadata.blank` 不算端到端。

### 6. 几何断言
读 `getBoundingClientRect()`，每项写「读了哪个属性、实际值、期望值」：
- 行尾触发按钮 24×24、内嵌 svg 16×16。
- 悬停卡 8 格选择器 cellRows 只有一个 y 值；格子 22×22、padding 2px、box-sizing border-box。
- 悬停卡面宽 244，未标记高 192、已标记高 214，圆角 16px，内边距 12px 16px。
- 8 格 22×22 且只有一个 y 值（实测 y=466，x 从 296 起每 24px 一格），每格 svg 16×16；网格含尾部空列共 212×22，gap 2px。
- 卡片高度随标记状态与气泡变化，坐标不要跨操作缓存，每次点之前重读。

### 7. 截图目检（亮色 + 暗色）
- 存 `.drafts/shots/`，文件名以版本开头，浅色与深色各一张。
- 坑 3：`Emulation.setEmulatedMedia` 是会话级；ui-theme 的 preference 为 dark 时媒体模拟对主题解析无效，先把 preference 改 system，设置/悬停/截图放同一 CDP 连接。
- 判据：两套主题下悬停卡 cardBg 都读到宿主深色（约 `rgb(44,44,46)`），浅色读到白即回归失败。插件只保留 `cursor: default`，不重绘卡面。
- 气泡：查询用 `[role=tooltip]`，宿主 Tooltip 渲染在独立层，按绝对定位加文本筛会漏。实测 40×26，顶边等于网格底边加 8，中心 x 与网格中心一致；浅色底 `rgb(44,44,46)`，深色底 `rgb(67,69,74)`，文字白色、13px/20px、内边距 `3px 7px`、圆角 8px、`position: fixed`、`z-index: 100`。
- 坑 4：无头/远程 Edge 默认不出 hover card，必须带上面那串 `--blink-settings`；CDP 里用 `new PointerEvent('pointerover',{pointerType:'mouse'})`。

### 8. 交互与持久化
- 触屏入口：`Emulation.setEmulatedMedia(hover:none, pointer:coarse)` 下读 `panelOpen:true`；触屏下宿主隐藏行内 slot，入口只有会话菜单项（坑 5）。
- 菜单高亮 / 8 格：读 `button[aria-pressed]` 数量与坐标、`aria-expanded`。
- 点格必须走真实指针：先 `Input.dispatchMouseEvent mouseMoved` 到行内等触发按钮出现，再移到触发按钮按下抬起开卡，然后**把指针移回行内**，最后移到格心按下抬起。实测结果是 `POST /api/session-status-marker.mutate` 返回 200、卡片保持打开、卡内文案变「手动标记：待办」、行内徽标换成 16×16 绿色勾 `rgb(34,197,94)`。直接跨过去点会关卡且不发请求。
- 页面内 `element.click()` 只验证处理器接线，不能当点击验收：它绕过真实指针路径，也绕不过悬停卡的指针移出关闭逻辑。
- 备注编辑：写入带备注的标记后读 noteText，换状态后确认备注保留。
- 跨进程持久化：停掉 3098 进程重启再刷新，标记仍在，连续三次。
- HTTP 回路：未带 token 401、空参 400、写后回读 200、落盘 `storages/session_status_marker/marks/<sid>.json` 存在。
- 实测 400 的三种形态：缺 `sessionId` 返回 `invalid-body`，请求体不是 JSON 返回 `invalid-json`，`status` 非法返回 `invalid-body`；写入 200 后 `state` 与 `list` 都回读同一条标记与备注；落盘文件实测 371 字节。
- 服务端不认裸 token（query 参数与 `Authorization: Bearer` 都返回 401，本机也没有 cookie），HTTP 回路只能在页面上下文里调；node 只用来证明不带凭据被拒。

## 验收判据汇总
- 几何断言逐项实际值 = 期望值。
- 两套主题截图齐全，悬停卡 cardBg 都读到宿主深色。
- 提示气泡几何与配色逐项符合：`[role=tooltip]`、40×26、顶边 = 网格底边 + 8、中心 x 与网格中心一致。
- 真实指针点格发出 `POST /api/session-status-marker.mutate`、返回 200、行内徽标换成绿色勾。
- 跨进程持久化连续三次通过。
- 截图路径写进 `docs/acceptance-and-regression.md` 对应版本小节。

## 团队分工
每个派发单写五项：输入、产出、验收判据、写入范围白名单、时间预算。共享文件（AGENTS.md、README.md、CHANGELOG.md、package.json）由主会话独占。
- Explorer：查环境 + 部署 + CDP 截图。判据：每项观测值有命令与返回值，截图路径可复查。
- Librarian：把 `docs/acceptance-and-regression.md` 某版本判据抽成清单。判据：每条能落到「读哪个属性、期望值」。
- Oracle：复核子代理结论是否真跑、是否越判据。判据：结论与产物一致，任一条对不上即打回。
- Council：评审是否触及公共契约、判据本身是否合理。判据：给必须修改/建议修改/仅说明三态。

## 坑速查
| 现象 | 规避 |
|---|---|
| slotCount=0、页面看不到徽章 | 会话行 blank=true 不渲染 trailing 插槽，先造非空白会话（坑 6） |
| plugin add 不写 bundles | 先 plugin remove 再 add |
| scp 失败 / ssh 内联 $ 被提前展开 | 写 .ps1 后 `powershell -File` 执行；scp 用相对 home 的路径 |
| web 起来就停 | 本地后台作业保活，token 从作业输出读 |
| 深色截图回浅色 | 先 preference=system，同 CDP 连接内完成 |
| hover card 永不出现 | Edge 用有界面实例并带齐四个 blink 参数；CDP 用 pointerType:'mouse' |
| 点格后卡关闭、没有请求 | 点之前把指针移回行内再移到格心；坐标每次重读 |
| 重启后 token 对不上 | token 每次重启都换，从 web-run.log 取 |
| node 调路由一直 401 | 服务端不认裸 token，回路在页面里调 |
| 设置页开关点一次开又关 | 用页面内 `element.click()`，不用 CDP 双派发；悬停卡点格仍走真实指针 |
| cordis.patch.yml 设置跨重启丢失 | 移除文件 UTF-8 BOM |
| ssh 22 端口超时 | 等 30 秒重试一次，别连打 |

## 版本管理
- 本 skill 放 `<projectRoot>/.dsh/skills/release-acceptance/SKILL.md`，随插件仓库走 Git。
- frontmatter 只写 name 与 description（DSH 不解析 version/author）；文档头维护「文档版本 + 对应插件版本 + 最后更新」，变更写进 CHANGELOG.md 的 [Unreleased]。
- 验收证据与截图路径只进 `docs/acceptance-and-regression.md`，不进 CHANGELOG。
- 推送前 `git grep` 核对无凭据、口令、内网地址（IP 与登录用户名不进文档）。

## 参考
- `docs/acceptance-and-regression.md`（历史判据与证据）
- `docs/release-process.md`（发布流程）
- `docs/project-memory.md` §5（环境事实与坑）
- `.research/dsh-repo/docs/subsystems/skills.md`（DSH skill 规范权威）
