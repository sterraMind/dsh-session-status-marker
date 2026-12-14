# Proposal

## Why

用户在设置面板里需要直接修改插件的九项配置（标记按钮顺序、自动推断开关、备注长度上限、自动标记过期时间等），而不是手工打开 `cordis.patch.yml` 改字段再重启。这版实现此前存在于 `main` 分支，随 2026-12-11 把客户端六个文件回退到 1.3.1-rc.3 外观的提交（f2b0bc4）一起丢失，现在 `rc7-style2` 分支的设置页只剩只读列表和一句「修改请编辑 cordis.patch.yml」。

## What Changes

- 设置面板第二个标签页从只读列表改为可编辑表单：九个字段按 schema 声明顺序排列，每行显示字段键名、默认值、当前值、控件和一句中文说明。
- 新增 Host 侧同一个 exact route 的读写两种方法：GET 返回九个字段的当前值、默认值、下界和说明键；POST 通过官方 `configEditor` 服务改写 profile 的插件配置，写前在本地校验类型与下界。
- Host 没有挂载 `configEditor` 服务时，GET 和 POST 都返回 503，表单退回只读状态并禁用全部控件，插件仍可正常加载。
- 写入成功后表单重新读取快照确认生效值；插件会被配置变更重启，所以确认读取对 404 与 503 重试五次。
- 界面外壳保持当前分支的 1.3.1-rc.3 外观（自绘标签条、看板列表样式不变），只在配置标签页里替换内容。
- 八种语言的 `config.*` 文案补齐，包括九条字段说明、保存状态与时长格式化。

## Capabilities

### New Capabilities
- `session-status-config`: 会话状态标记插件的运行时配置读写，包括可编辑字段白名单、GET 快照契约、POST 单字段写入契约、无配置编辑器时的降级行为，以及设置面板表单的显示与保存状态。

### Modified Capabilities

## Impact

- Host：新增 `src/config-editor.ts`；`src/contracts.ts` 增加配置字段键、字段描述、快照响应、写入请求与错误响应类型；`src/service.ts` 增加配置路由与两个处理方法。
- Client：`src/client/StatusOverview.tsx` 的配置标签页改为可编辑表单，涉及 `src/client/`，按 AGENTS.md 硬规则 7 必须在真实页面验收。
- 文档：`docs/architecture.md` 的通道说明、`docs/implementation-plan.md` 的实现记录、`CHANGELOG.md` 与 `VERSION_STATUS.md` 需要同步。
- 依赖：无新增第三方依赖；使用 DSH 官方 `configEditor` 服务与既有 `connection.fetch.register` 通道。
