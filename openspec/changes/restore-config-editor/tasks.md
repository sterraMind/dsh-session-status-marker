# Tasks

## 1. Host 侧配置读写

- [x] 1.1 从 main 端口 `src/config-editor.ts`：九字段规格表、`configEditorOf`、`profileEntryOf`、`explicitConfigKeys`、`checkConfigValue`、`configSnapshot`，适配当前分支的 `src/config.ts` 默认值解析
- [x] 1.2 在 `src/contracts.ts` 增加 `ConfigFieldKey`、`ConfigFieldDescriptor`、`ConfigSnapshotResponse`、`ConfigWriteBody`、`ConfigErrorResponse` 与 `CONFIG_FIELD_KEYS`
- [ ] 1.3 在 `src/service.ts` 注册配置 exact route（GET 读快照、POST 写单字段），含 503/400 错误分支与 dispose 清理

## 2. Client 侧可编辑表单

- [ ] 2.1 在 `src/client/StatusOverview.tsx` 端口 `ConfigPanel`（取数、草稿校验、行状态、写后确认重试），替换配置标签页里的只读行
- [ ] 2.2 在 `src/client/overview.module.css` 增加配置表单样式，只使用 `--dsw-*` 令牌与文件既有命名
- [ ] 2.3 在 `src/client/locales.ts` 的八种语言补齐 `config.*` 键（九条说明、保存状态、时长格式化、只读提示）

## 3. 测试

- [ ] 3.1 端口 `tests/config-form.test.mjs`（行构建、草稿校验、时长格式化）与同名 `.test.ts` 薄壳
- [ ] 3.2 端口 `tests/config-editor-host.test.mjs`（503、未知键、类型不符、合法写入保留其他键）
- [ ] 3.3 端口 `tests/config-annotations.test.mjs`（九条说明在八种语言都存在且非空）
- [ ] 3.4 `pnpm run typecheck`、`pnpm run build`、`pnpm run test` 全部 EXIT=0

## 4. 打包与真实页面验收

- [ ] 4.1 `pnpm pack` 产出 `dist/dsh-session-status-marker-<版本>.tgz`，记录字节数与 SHA256
- [ ] 4.2 在 dev4090 隔离实例装包并重启，打开设置页配置标签页，确认九行齐全
- [ ] 4.3 改一个数值字段保存，确认重启后读回新值；改一个布尔开关，确认立即生效
- [ ] 4.4 截图与几何断言记录写进 `docs/acceptance-and-regression.md`

## 5. 文档与收尾

- [ ] 5.1 同步 `docs/architecture.md`（配置通道）、`docs/implementation-plan.md`（实现记录）、`CHANGELOG.md`、`VERSION_STATUS.md`
- [ ] 5.2 提交并推送，`openspec archive restore-config-editor` 归档变更，delta 并入主规格
