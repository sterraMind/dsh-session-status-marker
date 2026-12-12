---
name: release-publish
description: 把 dsh-session-status-marker 的新版本从代码改动发布到 npm。覆盖版本递增、本地质量门、打包、Git 标签与 GitHub Release、release.yml 触发的 CI 可信发布、npm 核对以及已知坑。发布任何 -rc.N 或正式版前按此执行。
---

# 发布新版本到 npm

> 文档版本 v1.2（2026-12-13，补入第 0 节真实页面验收的远程实例与无头浏览器做法，来源是 1.4.0-rc.1 悬停卡排版对齐那轮实测）。本 skill 覆盖验收与发布两段：改过 `src/client/` 的先走第 0 节，再走第 1 到 6 节。

## 何时读
准备把插件的新版本（`-rc.N` 或正式版）发到 npm 时读取。改完代码、跑过质量门之后读，不要拿它代替验收。

## 前置条件
- 真实页面验收已通过，改动涉及 `src/client/` 时尤其如此，做法见第 0 节。
- 本地质量门全绿：`pnpm run typecheck`、`pnpm run build`、`pnpm run test` 三条 EXIT=0。测试基线以当前命令输出为准，不写死数字。
- gh 已登录有仓库 admin/maintain/push 权限的账号，token scopes 含 `workflow`。推 `.github/workflows/` 下的文件没有 workflow scope 会被远端拒收。
- npm Trusted Publishing 已配好：npmjs.com 包设置里 Organization/user、Repository、Workflow filename（`release.yml`）准确，Environment 留空，Allowed actions 勾 `npm publish`。配置创建后不能编辑，只能删除重建。
- Node ≥ 22.14.0 且 npm CLI ≥ 11.5.1（CI 用 Node 24.9.0，满足）。

## 步骤

### 0. 真实页面验收（改过 `src/client/` 时）
- 打包：`pnpm pack --out dist/%s-%v.tgz`，scp 到 dev4090。**每次换一个 tgz 文件名**，同名同版本时 pnpm 认为没变不会重装。
- 隔离 home：把验收 home 复制成新目录时要排除 `node_modules` 与 `.pnpm`，直接整目录复制会让 `dsh plugin add` 报 `ERR_PNPM_UNEXPECTED_VIRTUAL_STORE`，安装静默不生效。
- 装插件：`dsh.cmd plugin --profile web add <tgz>`，`DSH_HOME` 指向验收 home。桌面宿主 `DeepSeek Harness.exe` 忽略 `--profile`，只起 desktop profile（页面里没有插件），起 web profile 必须走 `resources\runtime\cli\bin\dsh.cmd`。
- 起服务：`dsh.cmd --profile web --no-open --port 3096`，标准输出重定向到日志，从日志读 `?token=` 链接。用 `start` 启动会丢参数，用 ssh 前台跑批处理并留后台作业保活。
- 无头浏览器：Edge 必须带 `--blink-settings=primaryPointerType=4,availablePointerTypes=4,primaryHoverType=2,availableHoverTypes=2 --remote-debugging-port=9337`，再用 `ssh -L 9337` 隧道从本地连 CDP。只写 `primaryHoverType=2` 时 `(pointer: coarse)` 仍为真，宿主按触屏模式隐藏行内槽并且不挂载悬停卡，看起来像插件没渲染。
- 首次打开会弹「开始使用／添加 API Key」全屏遮罩，先点 `aria-label="关闭"` 的按钮，否则鼠标悬停打不到会话行。
- 悬停：CDP `Input.dispatchMouseEvent` 发两次 `mouseMoved`（先进行、再进槽），等 1.5 秒再读 DOM。`element.click()` 对行内触发按钮无效，要用真实 `mousePressed` 加 `mouseReleased`；触屏与键盘入口走会话行的操作菜单。
- 主题：`Emulation.setEmulatedMedia` 改 `prefers-color-scheme`，再读 `getComputedStyle` 取字号、行高与颜色。
- 判据：行尾按钮 24×24、状态格 22×22 且八格单行、卡面浅色 `rgb(255,255,255)` 深色 `rgb(44,44,46)`、换端口起新进程后标记仍在。截图与断言结论写进 `docs/acceptance-and-regression.md`。
### 1. 定版本
- 预发布递增 `-rc.N`：仅修文案或样式且公共契约未变，递增修订号后的 rc 标识，例如 `1.3.1-rc.7 → 1.3.1-rc.8`。契约是否变化的判定见 `docs/release-process.md` §2。
- 只改 `package.json` 的 `version`。确认 `repository` 字段是准确的 GitHub 地址，例如 `git+https://github.com/sterraMind/dsh-session-status-marker.git`。这个字段空着会让 provenance 校验报 E422。
- 在 `CHANGELOG.md` 与 `VERSION_STATUS.md` 写对应版本条目，正式版才改 `latest`，预发布只动 `rc`。

### 2. 本地质量门与打包
- 依次跑 `pnpm run typecheck`、`pnpm run build`、`pnpm run test`，三条都要 EXIT=0。
- `pnpm pack --out dist/%s-%v.tgz`，产物落在 `dist/`（已被 .gitignore 忽略）。记录文件名、字节数与 SHA256 到发布记录，不写进 `AGENTS.md`。
- 反证打包内容：解开 tgz 核对 `package.json` 的 version 与 repository、`lib/client.js` 里有没有本次改动的特征串。

### 3. 提交与打标签
- 提交改动，commit message 用 Conventional Commits。共享文件（`AGENTS.md`、`README.md`、`CHANGELOG.md`、`package.json`）由主会话独占修改。
- 推分支到远端。标签用附注标签：`git tag -a v<version> -m 'chore(release): <version>' <commit>`，再 `git push origin v<version>`。
- 标签必须指向包含 `release.yml` 的提交。旧标签早于工作流文件加入时，`release: published` 事件按标签提交解析工作流，文件不存在就静默跳过，不会触发任何运行。这种情况用 `workflow_dispatch` 手动指定 tag 触发。

### 4. 建 GitHub Release
- `gh release create v<version> <tgz> --prerelease --verify-tag --notes-file <notes>`，预发布必须带 `--prerelease`，正式版不带。
- Release 正文写本次改动、验收证据路径、dist-tag 说明；不要写凭据、口令、内网地址或占位符。推送前 `git grep` 核对。
- Release 发布会触发 `.github/workflows/release.yml`。没有运行就按上一节的旧标签问题排查。

### 5. CI 可信发布
- `gh run list --event release` 找到对应运行，看 `validate` 与 `publish` 两个 job。
- `publish` job 必须有 `permissions: id-token: write`，且 `environment:` 与 npm 侧 Environment 严格一致（当前配置两边都留空）。工作流里写了 `environment: npm` 而 npm 侧留空会报 E404，把 environment 行删掉即可。
- 发布命令是 `npm publish <tgz> --tag rc --access public --provenance`（预发布），正式版去掉 `--tag rc`。不需要 `NPM_TOKEN`。
- 偶发失败：`TLOG_CREATE_ENTRY_ERROR` 加 `(500) unexpected result from transparency log` 是 Rekor/Sigstore 的瞬时错误，包未落 registry。按指数退避最多重试四次，只对这个错误码重试，不要对全部失败重试。修好后重建 Release 或 `workflow_dispatch` 重跑。

### 6. npm 核对
- `npm view dsh-session-status-marker dist-tags`：预发布应显示 `rc: <version>`，`latest` 不动；正式版更新 `latest`。
- `npm view dsh-session-status-marker@<version> version` 与 tarball 直链下载成功，才算上线。
- npm 的 staged publishing 有传播延迟：`+ name@version` 与 PUT 202 只代表接受，约 10 到 14 分钟才在官方源可见。判据是三视图独立重读一致，早读到的 404 是中间态，不要据此重发。

## 验收判据
- 三条本地质量门 EXIT=0，tgz 内容与版本、repository 一致。
- CI 运行 `validate` 与 `publish` 两个 job 都 success。
- npm dist-tags 指向新版本，tarball 可下载，版本号与标签一致。
- 文档（CHANGELOG、VERSION_STATUS、dist 发布记录）同步完成，无凭据泄露。

## 坑速查
| 现象 | 规避 |
|---|---|
| 推工作流文件被拒 `refusing to allow an OAuth App to create or update workflow` | gh 设备码授权补 workflow scope |
| release 事件不触发任何运行 | 检查标签提交是否早于 release.yml；用 workflow_dispatch 指定 tag |
| 发布报 E404 `Not found - PUT https://registry.npmjs.org/...` | 工作流 environment 与 npm 侧 Environment 不一致；两边都留空 |
| 发布报 E422 `Failed to validate repository information` | package.json 缺 repository 或地址不匹配 provenance |
| `TLOG_CREATE_ENTRY_ERROR` 500 | Rekor 瞬时错误，指数退避重试，只针对这个错误码 |
| npm 上查版本 404 但 CI 已绿 | staged publishing 传播延迟，等 10 到 14 分钟三视图重读 |
| `Already up to date` 装上旧内容 | plugin remove 再 add，详见 release-acceptance |
| 本地 npm 登录态失效 | 可信发布不依赖长期登录；本地 npm whoami 报错不影响 CI 发布 |
| PowerShell 里 `git show ... vX.Y.Z^{commit}` 报 `ambiguous argument YwBv...` | 大括号被 PowerShell 解析成 base64，用单引号包住引用如 `git show -s --format=%H 'vX.Y.Z^{commit}'` |
| 远程实例里插件像是没装上、行内槽 0×0 | 无头 Edge 没带 pointer 媒体参数，宿主进了触屏模式；补 `primaryPointerType=4` 等四项 |
| `dsh plugin add` 报 `ERR_PNPM_UNEXPECTED_VIRTUAL_STORE` | 复制验收 home 时带了 `node_modules`，重做并排除 `node_modules` 与 `.pnpm` |
| 换 tgz 重装后页面还是旧样式 | 同名 tgz 被 pnpm 判定为无变化，换文件名再装 |

## 版本管理
- 本 skill 放 `<projectRoot>/.dsh/skills/release-publish/SKILL.md`，随插件仓库走 Git。
- frontmatter 只写 name 与 description（DSH 不解析 version/author）；文档头维护「文档版本 + 对应插件版本 + 最后更新」。
- 每次发布后把新踩的坑补进「坑速查」，变更写进 `CHANGELOG.md` 的 `[Unreleased]`。
- 发布记录、截图路径与凭据检查结论只进 `docs/release-process.md` 与 `docs/acceptance-and-regression.md`，不进 CHANGELOG。

## 参考
- `docs/release-process.md`（版本规则、分发标签、发布流程、当前版本状态）
- `docs/acceptance-and-regression.md`（真实页面验收证据）
- `.research/dsh-repo/docs/subsystems/skills.md`（DSH skill 规范权威）
- https://docs.npmjs.com/trusted-publishers/ （npm 可信发布官方文档，外部资料只用于背景，官方行为以仓库镜像为准）

