# session-status-config Specification

## Purpose

TBD - created by archiving change restore-config-editor. Update Purpose after archive.

## Requirements

### Requirement: 可编辑字段白名单

插件 MUST 只接受九个具名配置字段的写入：`rowActionOrder`、`menuItemOrder`、`autoInfer`、`autoFallback`、`turnEndAwaitingAnswer`、`maxNoteLength`、`autoExpireMs`、`refreshIntervalMs`、`observationTtlMs`。任何其他键 MUST 被拒绝，且不产生任何配置写入。

#### Scenario: 未知键被拒绝
- **WHEN** 客户端向配置路由提交 `{ key: "unknownField", value: 1 }`
- **THEN** Host 返回 400，错误码为 `invalid-key`，`cordis.patch.yml` 保持不变

#### Scenario: 白名单内的键被接受
- **WHEN** 客户端提交 `{ key: "maxNoteLength", value: 400 }`
- **THEN** Host 进入写入流程，返回成功响应

### Requirement: 配置快照读取

配置路由的 GET 方法 MUST 按 schema 声明顺序返回九个字段的描述数组，每项包含字段键、类型、是否必填、默认值、数值下界、当前生效值、该字段是否由 profile 显式设置，以及说明文案键。当前值 MUST 是 Host 实际运行的生效值（已套用 schema 默认值）。

#### Scenario: 已挂载配置编辑器时返回快照
- **WHEN** Host 挂载了官方 `configEditor` 服务，客户端 GET 配置路由
- **THEN** Host 返回 200 与九个字段的描述数组，顺序为 `rowActionOrder`、`menuItemOrder`、`autoInfer`、`autoFallback`、`turnEndAwaitingAnswer`、`maxNoteLength`、`autoExpireMs`、`refreshIntervalMs`、`observationTtlMs`

#### Scenario: 未挂载配置编辑器时降级
- **WHEN** Host 没有 `configEditor` 服务，客户端 GET 配置路由
- **THEN** Host 返回 503，错误码为 `editor-unavailable`，插件本身仍正常加载

### Requirement: 单字段写入与校验

配置路由的 POST 方法 MUST 一次只写一个字段。写入前 MUST 校验值的类型（布尔字段只接受布尔值，数值字段只接受安全整数）与下界（`maxNoteLength` 至少 1，`refreshIntervalMs` 至少 250，其余数值字段至少 0）。校验失败 MUST 返回 400，且不得调用配置编辑器。合法值 MUST 通过官方 `configEditor.edit` 写入，保留 profile 里的其他键。

#### Scenario: 类型不符被拒绝
- **WHEN** 客户端提交 `{ key: "autoInfer", value: "yes" }`
- **THEN** Host 返回 400，错误码为 `invalid-value`，配置编辑器未被调用

#### Scenario: 数值低于下界被拒绝
- **WHEN** 客户端提交 `{ key: "refreshIntervalMs", value: 100 }`
- **THEN** Host 返回 400，错误码为 `invalid-value`，profile 保持原值

#### Scenario: 合法值写入并保留其他键
- **WHEN** 客户端提交 `{ key: "autoFallback", value: false }`，且 profile 里还设置了 `maxNoteLength: 300`
- **THEN** Host 通过配置编辑器写入，`autoFallback` 变为 `false`，`maxNoteLength` 仍为 `300`

#### Scenario: 请求体不是 JSON 对象
- **WHEN** 客户端 POST 的请求体不是合法 JSON，或不是对象，或缺少字符串型 `key`
- **THEN** Host 返回 400，错误码分别为 `invalid-json`、`invalid-body`

### Requirement: 设置面板的可编辑表单

设置面板的配置标签页 MUST 为九个字段各渲染一行，行内包含字段键名原文、默认值标签、当前值、可操作控件与一句本地化说明。数值行 MUST 在本地校验通过后才提交，布尔行 MUST 在开关状态变化后立即提交。保存过程 MUST 显示进行中、已保存或保存失败三种状态。

#### Scenario: 数值行保存成功
- **WHEN** 用户在 `maxNoteLength` 行输入 `400` 并点击保存，Host 返回成功
- **THEN** 该行显示已保存状态，行内当前值更新为 `400`

#### Scenario: 数值行本地校验失败
- **WHEN** 用户在 `refreshIntervalMs` 行输入 `100`
- **THEN** 该行显示校验错误，不发出 POST 请求

#### Scenario: 保存失败显示原因
- **WHEN** POST 返回 400，响应体含 `message`
- **THEN** 该行显示保存失败状态与该 `message` 文本

#### Scenario: 无配置编辑器时表单只读
- **WHEN** GET 快照返回 503
- **THEN** 表单渲染九个字段的只读值，全部控件禁用，并显示不可编辑提示

### Requirement: 写入后的生效确认

写入成功后，表单 MUST 重新读取一次快照并以新快照确认该字段的生效值。由于配置写入会重启插件，确认读取 MUST 对 404 与 503 重试，最多五次；重试耗尽而值仍不匹配时 MUST 显示「需重启生效」状态而非成功。

#### Scenario: 重启窗口内确认成功
- **WHEN** POST 返回成功，随后两次快照读取返回 503，第三次返回目标值
- **THEN** 该行显示已保存状态

#### Scenario: 重试耗尽
- **WHEN** POST 返回成功，五次确认读取都没有读回目标值
- **THEN** 该行显示「需重启生效」状态
