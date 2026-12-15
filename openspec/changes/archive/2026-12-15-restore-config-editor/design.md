# Design

## 来源与恢复范围

可编辑配置页的完整实现在 `main` 分支：`src/config-editor.ts`（208 行）、`src/service.ts` 的 `#handleConfig`/`#handleConfigRead`/`#handleConfigWrite` 与 `configRoute` 注册、`src/contracts.ts` 的配置类型、`src/client/StatusOverview.tsx` 的 `ConfigPanel`，以及 `tests/config-form.test.mjs`、`tests/config-editor-host.test.mjs`、`tests/config-annotations.test.mjs`。这些代码在 `rc7-style2` 分支上不存在，因为它基于 1.3.1-rc.3 的客户端外观。

恢复策略是「按功能端口，不整文件回退」：只把配置读写能力带回当前分支，客户端其余部分（悬停卡、看板列表、标签条、行内按钮）保持 `rc7-style2` 现状。理由是 `main` 的 `StatusOverview.tsx` 同时带着用户已经否掉的界面改动（宿主 `SegmentedTabs`、骨架行、模块级画布缓存、`Tooltip` 包裹列表标题），整文件覆盖会把它们带回来。

## Host 侧

`src/config-editor.ts` 原样端口。它做四件事：通过 `ctx.reflect.get('configEditor')` 反射取官方配置编辑器（未挂载则返回 `undefined`）、从 `ctx.fiber.entry` 取 Loader 条目、从 `ctx.fiber.rawConfig` 读 profile 显式设置的键、按 `CONFIG_FIELD_SPECS` 校验单个值。它不直接读写 `cordis.patch.yml`，写入一律经 `configEditor.edit(entry, update)`，由官方服务负责校验与保存，因此其他键自动保留。

`src/service.ts` 增加一条 exact route，GET 与 POST 共用：GET 在 `configEditor` 缺席时返回 503，否则返回 `configSnapshot(this.config, explicitConfigKeys(this.ctx))`；POST 依次校验 JSON、对象、字符串 `key`、白名单、类型与下界，再取编辑器与条目调用 `edit`。错误统一走 `#configError(code, message, status)`，响应体形如 `{ ok: false, code, message }`。

`src/contracts.ts` 增加 `ConfigFieldKey`、`ConfigFieldType`、`ConfigDescriptionKey`、`ConfigFieldDescriptor`、`ConfigSnapshotResponse`、`ConfigWriteBody`、`ConfigErrorResponse`，以及 `CONFIG_FIELD_KEYS` 常量。契约文件零依赖，浏览器侧可以安全引用。

## Client 侧

当前分支的 `StatusOverview.tsx` 已经有两个标签页（看板、配置）和自绘标签条。改动只落在配置标签页内部：把现有的只读行换成 `ConfigPanel`。`ConfigPanel` 的取数、草稿、行状态、写入确认逻辑从 `main` 端口，但样式改为使用当前分支 `overview.module.css` 的既有类名风格，新增类也沿用该文件的命名与令牌用法。

表单状态机沿用 `main` 的四个面板状态（`loading`、`ready`、`readOnly`、`unavailable`）与五个行状态（`idle`、`saving`、`saved`、`saveFailed`、`restartRequired`）。写后确认走 `confirmWrite`，对 404/503 重试五次、间隔 200–600 ms 抖动，因为 `configEditor.edit` 会重启插件，路由会短暂消失。

文案进 `src/client/locales.ts` 的 `config.*` 命名空间：`config.default`、`config.defaultRequired`、`config.duration`、`config.durationHour`、`config.durationMinute`、`config.durationSecond`、`config.action.saving`、`config.action.saved`、`config.action.saveFailed`、`config.action.restartRequired`、`config.desc.<九个键>`、`config.save`、`config.readOnly`。八种语言的键集合必须一致，由 `tests/locale.test.mjs` 之类的既有检查把关。

## 测试

三个测试文件按当前分支的形态适配：`config-form.test.mjs` 校验行构建、草稿校验与格式化；`config-editor-host.test.mjs` 校验 Host 处理器的状态码与写入路径（编辑器缺席 503、未知键 400、类型不符 400、合法写入调用 `edit` 且保留其他键）；`config-annotations.test.mjs` 校验九条说明在八种语言里都存在且非空。测试一律写在 `tests/*.test.mjs`，同名的 `.test.ts` 只做 re-import。

## 验收

改动涉及 `src/client/`，按 AGENTS.md 硬规则 7 必须在真实页面验收：在 dev4090 的隔离实例上装包，打开设置页的配置标签页，确认九行齐全、改一个数值能保存并在重启后读回、改一个布尔开关立即生效、无编辑器时退化为只读。验收记录写进 `docs/acceptance-and-regression.md`。

## 风险与取舍

- 写入会重启插件，用户在保存瞬间可能看到悬停卡短暂消失；这是官方配置编辑器的行为，不额外处理。
- 表单直接改 profile 配置，属于用户主动操作，与其他插件写配置的方式一致；不提供撤销按钮，用户可在表单里改回原值。
- `ConfigPanel` 端口时不引入 `main` 的宿主 `SegmentedTabs` 与骨架行，避免把被否掉的界面改动带回来。
