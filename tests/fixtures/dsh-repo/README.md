# dsh-repo 固定副本（测试夹具）

这个目录存放从官方 DSH 源码镜像 `.research/dsh-repo/` 复制到仓库内的固定副本，
让测试在没有镜像的 CI 环境里也能运行。`.research/` 整个目录被 `.gitignore` 排除，
不会随仓库分发；CI 上不存在镜像，测试改为读取这里的副本。

## 当前条目

### packages/client/ui-workspace/src/client/index.ts

- 用途：`tests/action.test.mjs` 在文件顶部读取它，取出官方
  `sidebar.workspaces.session.row.action` 槽位的注册顺序（archive order 100、
  pin order 200），核对本插件的 order 300 排在这两条之后。
- 来源：本机 `.research/dsh-repo` 镜像中的同名文件。该镜像目录不是 git 仓库
  （没有 `.git`，查不到提交号），文件是手工复制进去的。
- 复制日期：2026-12-08
- SHA256：3C0CC86850D325260206DAE45164ACDA7D7340C04A4D39955B4B2A907255AC0A
- 大小：20695 字节

## 更新规则

本地 `.research/dsh-repo` 镜像重新下载或升级后，若官方 `index.ts` 内容有变化：
把新文件复制到相同路径，更新上面的复制日期与 SHA256，并在
`docs/project-memory.md` 里记一笔。镜像的重新下载方式见 `.gitignore` 注释
（注释提到的 AGENTS.md 下载地址目前缺失，需要补上）。
