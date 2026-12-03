# 21 · 配置页可编辑化：DSH configEditor 调研与设计

文档版本：v3（2026-12-03）。状态：设计与实现记录；Host 路由、Client 表单、独立评审和隔离实例真实页面验收均已完成。本文保留调研阶段的备选方案，并在实现落地修订中记录最终契约。

> **实现落地修订（2026-12-03）**：§5 与 §6 的 GET/POST JSON 是 t1 调研时的方案；t2 落地时收敛成更简单的单字段 wire 格式，实际契约以 §6 末尾的「落地版本」为准。收敛点有四处：GET 成功只返回 `fields` 数组，每个字段自带 `current/default/min/explicit/descriptionKey`；无 `configEditor` 时 GET 返回 503 而不是带 `editable:false` 的 200；POST 一次只写 `{key,value}`，成功返回 200 而不是 202；错误码 `editor-unavailable` 与 `editor-rejected` 替代草案里的 `config-editor-unavailable` 与 `config-rejected`。客户端在 GET 503 时用页面全局配置退回只读清单，在 POST 后主动 GET 复核生效值以覆盖插件重启造成的短暂 404。

本文回答任务给出的七个问题，并定稿 Host/Client 的 API 方案。DSH 官方行为的依据一律来自 `.research/dsh-repo/` 的文件与行号，或 `cordis_inspect` 的运行时输出；本插件自身契约的依据来自本仓库文件与行号。每个结论后面直接标注依据。

## 0 · 结论速览

| 问题 | 结论 |
|---|---|
| ① `ctx.fiber.entry` 可用性与稳定标识 | 可用，但仅 Loader 挂载时存在，需做 undefined 检查。稳定标识是 `entry.options.id === 'session-status-marker'`，定位用 `entries().find(row => row.options.id === ...)`。 |
| ② `configuration()` 区分 inherited/override | `inherited` 是下层（bundle 及更低层）值，去掉本层覆盖的字段；`override` 是本 profile patch 显式写下的字段；`inserted` 标记 `insert` 行。生效值取运行时 `this.config`，覆盖状态查 `override`，继承基准查 `inherited`。 |
| ③ edit 重启与 exact route | 九项都是普通字段，每次 `edit` 触发插件重启，重启期间 exact route 先注销再注册。POST 响应可能丢失，客户端必须用保存后的 GET 复核生效值来确认成功。 |
| ④ 九项类型/默认值/必填/最小值/0 含义 | 见 §4 表。`autoInfer`、`maxNoteLength` 必填无默认；`autoExpireMs`、`observationTtlMs` 的 0 有明确语义；`refreshIntervalMs` 下限 250。 |
| ⑤ 路由 JSON 与错误码 | 新增 GET/POST `/api/session-status-marker.config`。错误码沿用 `invalid-json` / `invalid-body` / `unsupported-action`，新增 `config-editor-unavailable` / `config-rejected`。详见 §5。 |
| ⑥ 缺少 configEditor 的降级 | `configEditor` 是可选服务，必须 `ctx.get('configEditor')` 加 undefined 检查。缺服务或缺 entry 时 POST 明确报不可用，只读 GET 仍可返回生效值，界面保持只读并提示。 |
| ⑦ 测试与真实页面验收 | 单元层校验 schema、默认值、0 语义、错误码、写入回调；回归层必须兼容既有 `config-annotations.test.mjs`；改过 `src/client/` 必须走真实页面，读 `getBoundingClientRect()` 并截图，且验证 edit 后 route 恢复。 |

## 1 · 权威依据清单

DSH 官方侧：

- `cordis_inspect` host `Service.listService(service="configEditor")`：给出 `configEditor` 的六个方法签名、可选访问方式、`configuration()` 的 `inserted` 字段、`edit`/`editRow`/`insert`/`remove` 的抛错条件。
- `cordis_inspect` Runtime `getVersion`：运行中 DSH 版本 `0.2.3-alpha.3`。
- `.research/dsh-repo/docs/subsystems/boot.md:119-144`：`ctx.configEditor` 的 `entries()` / `configuration()` / `edit()` 契约原文，`Source` 指向 `packages/boot/config-editor/src/index.ts`（该目录不在镜像内）。
- `.research/dsh-repo/packages/settings/settings/src/index.ts:378-419`：官方 Settings 如何用 `edit` 写配置，如何用 `entries().find(row => row.options.id === ns)` 定位 entry，如何把 `raw` 与 `inherited` 分别投影成 `current` 与 `base`。
- `.research/dsh-repo/packages/settings/settings/tests/configuration-inheritance.spec.ts:31-46`：`inherited` 不含被本层覆盖的字段，且 `inherited` 是脱离 entry 的副本，改动它不会写回 `entry.options.config`。
- 同文件 `:52-66`：bundle 改动后，未被覆盖的字段在 `inherited` 中更新，已被覆盖的字段保持用户值。
- `.research/dsh-repo/packages/core/agent-default-model/src/index.ts:82-94`：`ctx.fiber.entry` 与 `ctx.get('configEditor')` 的联合判空、串行写入与失败隔离写法。
- `.research/dsh-repo/packages/experimental/speech-to-text/src/index.ts:44-50`：`ctx.fiber.entry?.options.id` 的用法，以及"没有 Loader 挂载时该字段不存在"的说明。
- `.research/dsh-repo/packages/experimental/liveshare/tests/viewer-endpoint-fixture.ts:43-53`：`fiber.entry` 由 Loader 的 `internal/plugin` observer 赋值，加载顺序早于插件体。
- DSH 技能文档 `dsh-doc/references/configuration.md:3-12`：禁止插件读写 `cordis.patch.yml`；`edit` 的标准写法；普通字段重启、`.volatile()` 字段原地更新；缺 editor 要如实报告。

本插件侧：

- `src/service.ts:66-131`：`Config` 接口九项、`zod` schema 的 required/default/min。
- `src/contracts.ts:95-122`、`src/contracts.ts:218-241`、`src/contracts.ts:574-584`：默认值常量、注入全局名、四条 exact route 路径。
- `src/service.ts:505-543`：四条 exact route 在 `ctx.inject(['connection'])` 内用 `connectionCtx.effect()` 注册。
- `src/service.ts:545-570`：通过 `webserver/index-inject` 把生效配置推给浏览器。
- `src/service.ts:1407-1440`：`#handleMutate` 的现有错误码与 JSON 结构。
- `src/client/StatusOverview.tsx:465-558`：九行配置清单与只读 `ConfigPanel`。
- `src/client/locales.ts:62-80`：`config.*` 文案，含九项含义与 0 语义。
- `cordis.patch.yml:1-29`：本插件 entry 的 `id`、`name` 与显式配置。
- `tests/config-annotations.test.mjs:104-327`：既有 descriptions-only 回归测试的断言范围。

## 2 · ① `ctx.fiber.entry` 的可用性与稳定标识

`ctx.fiber.entry` 在本插件里可用，但只在 Loader 挂载的插件 fiber 上存在。Loader 的 `internal/plugin` observer 在插件体被延迟到微任务之前写入该字段，插件体内再挂载的子插件继承同一个 entry（依据：`.research/dsh-repo/packages/experimental/liveshare/tests/viewer-endpoint-fixture.ts:43-53`）。官方插件也直接读取 `ctx.fiber.entry?.options.id`，并注明"没有 Loader 挂载时不存在"（依据：`.research/dsh-repo/packages/experimental/speech-to-text/src/index.ts:44-50`）。`dsh-doc` 技能的标准写法把这个字段与 `ctx.get('configEditor')` 一起判空（依据：`dsh-doc/references/configuration.md:5-10`）。

本插件的 entry 稳定标识是 `entry.options.id`，取值为 `session-status-marker`。依据是本仓库 `cordis.patch.yml:1-3` 的 `insert[0].id: session-status-marker` 与 `name: dsh-session-status-marker`。运行时 `cordis_inspect` 的 `Config.listConfigs(name="dsh-session-status-marker")` 列出的条目 `patchId` 同为 `session-status-marker`，与该 id 对应。

定位方式固定为按 id 查找，不按下标或模块名猜测：

```ts
const editor = this.ctx.get('configEditor')
const entry = editor?.entries().find(row => row.options.id === 'session-status-marker')
```

依据：官方 Settings 用完全相同的模式定位命名空间（`.research/dsh-repo/packages/settings/settings/src/index.ts:383`）。

并发与失败处理沿用官方默认模型的做法：先用 `ctx.fiber.entry` 定位，缺 entry 或缺 editor 就跳过保存并把结果报告给用户；多次写入用一个 Promise 链串行化，单次失败不影响后续写入（依据：`.research/dsh-repo/packages/core/agent-default-model/src/index.ts:82-94`）。

## 3 · ② `configuration()` 如何区分 inherited 与 override

`configEditor.configuration()` 返回 `Array<{ entry, inherited, override, inserted }>`（`cordis_inspect` host `Service.listService` 的输出；`.research/dsh-repo/docs/subsystems/boot.md:131-134` 列出前三个字段，`inserted` 由运行时契约补充）。三层含义：

- `inherited`：下层（bundle 及更低优先级层）给出的配置值，已排除本 profile patch 显式覆盖的同名字段。测试用一个 entry 证明这一点：profile patch 覆盖了 `count`，该 entry 的 `inherited` 就没有 `count`（`.research/dsh-repo/packages/settings/settings/tests/configuration-inheritance.spec.ts:31-40`）。
- `override`：本 profile patch 显式写下的配置值，表示用户已改过的字段。
- `inserted`：标记该行由 profile patch 的 `insert` 项直接列出，`remove()` 只接受这种行（`cordis_inspect` 契约描述）。

`inherited` 是脱离 entry 的副本。测试把 `nested.inherited['ordinary']` 改成 `'mutated'` 后，`entry.options.config` 没有变化，下次读取仍得到原值（`.research/dsh-repo/packages/settings/settings/tests/configuration-inheritance.spec.ts:42-46`）。这说明 `inherited` 只能用于读取和展示，不能当作写入对象。

层间动态关系：修改 bundle 的配置后，未被覆盖的字段在 `inherited` 中刷新，已被覆盖的字段保持用户值（`.research/dsh-repo/packages/settings/settings/tests/configuration-inheritance.spec.ts:52-66`）。因此 UI 不应把 `inherited` 缓存为固定默认值，每次打开配置页都要重新读取。

官方 Settings 在 `edit` 回调里把两者分别投影：`current` 来自 `raw`（合并后的生效配置），`base` 来自 `inherited`（下层基准）（`.research/dsh-repo/packages/settings/settings/src/index.ts:397-398`）。映射到本插件：

- 显示"当前生效值"用 Host 运行时的 `this.config`，它在 `apply` 时已经过 schema 默认值补齐（依据：`src/service.ts:545-563` 的注入代码直接读 `this.config` 并兜底）。
- 判断"该项是否被用户覆盖"查 `override` 是否含该 key。
- 显示"继承值"用 `inherited` 对应 key；无该 key 时显示 schema 默认值。

## 4 · ③ edit 期间的重启与 exact route 响应

九项配置都是普通字段，schema 中没有 `.volatile()`（依据：`src/service.ts:121-131`）。普通字段的编辑会让插件重启，使 `apply` 重建状态；`.volatile()` 字段才原地更新（依据：`dsh-doc/references/configuration.md:12`）。`configEditor.edit` 的契约也写明"普通字段保留正常生命周期规则"，且 Promise 在 Loader 协调完成后才兑现（依据：`.research/dsh-repo/docs/subsystems/boot.md:136-141` 与 `cordis_inspect` 契约的 `returns`）。

本插件的四条 exact route 注册在 `ctx.inject(['connection'], ...)` 的 `connectionCtx.effect()` 里，dispose 时逐一注销（依据：`src/service.ts:535-543`）。插件重启会触发这段 effect 的 dispose 与重新注册，所以编辑配置期间存在一段 route 空窗期。现有注释已经记录过路由未注册时表现为 404（依据：`src/service.ts:529-534`）。

这带来一个真实的竞态：如果 POST handler 在自身 fiber 上 `await editor.edit(...)`，edit 触发的重启可能销毁该 handler 所在的 connection context，使 POST 响应无法送达。设计上必须避免把"收到 POST 响应"当作判断保存成功的唯一依据。

确认保存成功的方案：

1. POST 请求先返回 `202`，响应体只包含已接收的字段与值，不声称已持久化。真正的写入由 Host 在后台串行执行。
2. 写入完成后，客户端重新请求 GET `/api/session-status-marker.config`，读到九项生效值与提交值一致才判定成功。
3. GET 也短暂 404 时，客户端按 200 到 600 毫秒间隔重试，最多 5 次；超过上限显示"配置已提交，生效状态待确认"，不显示成功。
4. 页面上的生效值来自 `webserver/index-inject` 的全局行（依据：`src/service.ts:545-570`、`src/contracts.ts:236-241`），该行只在 Host 发出 `webserver/index-inject` 事件时刷新，保存后不能假设它已更新，所以仍需以 GET 结果为准。

这条竞态列为必测项，见 §7。

## 5 · ④ 九项配置的类型、默认值、最小值与 0 含义

类型与约束以 `src/service.ts:121-131` 的 schema 为准；默认值常量以 `src/contracts.ts` 为准；文案以 `src/client/locales.ts:72-80` 为准。

| key | type | default | required | min | 0 的含义 |
|---|---|---|---|---|---|
| `rowActionOrder` | natural | 300 | 否 | 0 | 合法，排在最前（数值越小越靠前） |
| `menuItemOrder` | natural | 300 | 否 | 0 | 合法，排在最前 |
| `autoInfer` | boolean | 无 | 是 | 不适用 | 布尔值无 0 语义；false 表示不写自动标记 |
| `autoFallback` | boolean | true | 否 | 不适用 | 布尔值无 0 语义；false 表示不猜空行 |
| `turnEndAwaitingAnswer` | boolean | false | 否 | 不适用 | 布尔值无 0 语义 |
| `maxNoteLength` | natural | 无 | 是 | 1 | 非法，schema 拒绝 0 |
| `autoExpireMs` | natural | 86400000 | 否 | 0 | 自动标记不因过期清理，一直保留 |
| `refreshIntervalMs` | natural | 2000 | 否 | 250 | 非法，schema 拒绝 0 与小于 250 的值 |
| `observationTtlMs` | natural | 300000 | 否 | 0 | 系统观察永不判定为过期 |

依据逐项：

- `autoInfer` 与 `maxNoteLength` 是 `.required()`，其余字段带 `.default()`（`src/service.ts:122-130`）。必填字段缺失时宿主加载失败（`src/service.ts:66-68`、`src/client/locales.ts:74,77`）。
- `maxNoteLength` 的下限来自 `.min(1)`（`src/service.ts:123`）；`refreshIntervalMs` 的下限来自 `.min(250)`（`src/service.ts:125`、`src/client/locales.ts:79`）。
- `z.natural()` 允许 0，这由 `autoExpireMs` 与 `observationTtlMs` 的 0 语义反证（下一行）。
- `autoExpireMs` 默认 86400000 且 0 禁用过期（`src/service.ts:74-80`、`src/contracts.ts:101-112`、`src/client/locales.ts:78`）。
- `observationTtlMs` 默认 300000 且 0 禁用过期判定（`src/service.ts:113-117`、`src/contracts.ts:114-122`、`src/client/locales.ts:80`）。
- `refreshIntervalMs` 默认 2000（`src/service.ts:81-82`、`src/contracts.ts:98-99`）。
- `rowActionOrder` 与 `menuItemOrder` 默认均为 300（`src/service.ts:83-86`、`src/contracts.ts:220-227`、`src/client/locales.ts:72-73`）。
- `turnEndAwaitingAnswer` 默认 false，`autoFallback` 默认 true，两者都是字面量默认值（`src/service.ts:128-129`、`src/client/locales.ts:75-76`）。

一个容易混淆的点：`DEFAULT_MAX_NOTE_LENGTH = 200`（`src/contracts.ts:95-96`）是浏览器未收到 Host 上报时的兜底值，不是 Host schema 的默认值。既有回归测试明确要求把 `maxNoteLength` 显示为"无默认（必填）"，禁止用 200 冒充默认值（`tests/config-annotations.test.mjs:120-127`）。design.json 因此把 `maxNoteLength.default` 记为 `null`。

## 6 · ⑤ GET/POST 路由的请求与响应 JSON

现有四条 exact route 的路径定义在 `src/contracts.ts:574-578`，注册在 `src/service.ts:505-543`。配置编辑新增两条同风格路由，路径常量追加到 `src/contracts.ts` 的相邻位置。

### GET `/api/session-status-marker.config`

请求：无请求体，GET 方法。

成功响应 `200`：

```json
{
  "ok": true,
  "editable": true,
  "defaults": {
    "rowActionOrder": 300,
    "menuItemOrder": 300,
    "autoInfer": null,
    "autoFallback": true,
    "turnEndAwaitingAnswer": false,
    "maxNoteLength": null,
    "autoExpireMs": 86400000,
    "refreshIntervalMs": 2000,
    "observationTtlMs": 300000
  },
  "effective": {
    "rowActionOrder": 300,
    "menuItemOrder": 300,
    "autoInfer": true,
    "autoFallback": true,
    "turnEndAwaitingAnswer": false,
    "maxNoteLength": 200,
    "autoExpireMs": 86400000,
    "refreshIntervalMs": 2000,
    "observationTtlMs": 300000
  },
  "override": { "autoInfer": true, "maxNoteLength": 200 },
  "inherited": { "autoFallback": true }
}
```

`defaults` 中的 `null` 表示该项无 schema 默认值且必填；`editable` 为 false 时，`effective` 仍返回，`override` 与 `inherited` 返回空对象。示例中的各项数值取自 `src/contracts.ts:95-122,218-227` 与 `src/service.ts:128-129`，仅用于说明结构。

### POST `/api/session-status-marker.config`

请求体：客户端只提交字段与值，批量提交。

```json
{ "values": { "autoExpireMs": 3600000, "autoFallback": false } }
```

字段值必须与 `src/service.ts:121-131` 的 schema 类型一致。Host 收到后先在内存里用同一份 `Config` schema 做一次校验，通过后再调用 `configEditor.edit`；校验失败直接返回 `invalid-body`，不触发插件重启。

成功响应 `202`：

```json
{ "ok": true, "accepted": ["autoExpireMs", "autoFallback"] }
```

`202` 表示"已接收待写入"，不表示已生效。客户端以 §4 的 GET 复核流程判定成功。

### 落地版本（t2 实际契约）

GET 成功不再包 `ok` / `defaults` / `effective` / `override` / `inherited`，而是直接返回九个字段描述符：

```json
{
  "fields": [
    {
      "key": "refreshIntervalMs",
      "type": "number",
      "required": false,
      "default": 2000,
      "min": 250,
      "current": 2000,
      "explicit": false,
      "descriptionKey": "config.desc.refreshIntervalMs"
    }
  ]
}
```

`type` 只有 `boolean` 与 `number`；`default` 为 `null` 表示必填且无默认值；`min` 只对数字字段给整数且使用 `>=`；`explicit` 来自 Loader entry 的 `rawConfig`，用来区分用户显式值与 schema 默认值。字段顺序是 `CONFIG_FIELD_KEYS`。

POST 只接收一个字段：

```json
{ "key": "refreshIntervalMs", "value": 3000 }
```

成功响应 `200 {"ok":true,"key":"refreshIntervalMs","value":3000}`。因为 `configEditor.edit` 会触发插件重启，客户端不能把 200 当成配置已经生效：它必须重新 GET 读取同一字段，确认 `current` 等于提交值。GET 遇到 404 或 503 时按 200 到 600 毫秒间隔重试，最多五次；仍失败则显示「配置已提交，生效状态待确认」。

### 错误码与错误文案

| code | status | message | 触发条件 | 依据 |
|---|---|---|---|---|
| `invalid-json` | 400 | `malformed request body` | 请求体不是合法 JSON | `src/service.ts:1409-1413` |
| `invalid-body` | 400 | zod 校验错误信息 | `values` 缺字段、类型错误、低于 min | `src/service.ts:1425-1427` |
| `unsupported-action` | 400 | 收到的 action 字符串 | action 不属于已知值 | `src/service.ts:1440` |
| `editor-unavailable`（落地版本） | 503 | `Configuration editor is unavailable in this profile` | 缺 `configEditor` 或缺 `session-status-marker` entry | `src/service.ts:1484-1485,1517-1520` |
| `editor-rejected`（落地版本） | 400 | `configEditor.edit` 抛出的错误信息 | 高层覆盖、entry 在写入期间被替换、插件重启后校验失败 | `src/service.ts:1522-1527` |

`editor-unavailable` 与 `editor-rejected` 已写入 `ConfigErrorCode`（`src/contracts.ts:662-669`）。草案中的 `config-editor-unavailable` 与 `config-rejected` 是设计阶段命名，未进入代码。

## 7 · ⑥ 缺少 configEditor 时的降级

`configEditor` 在 `cordis_inspect` 契约里标注为可选服务，访问表达式是 `ctx.get("configEditor")` 且 `requiresUndefinedCheck: true`。实现必须用 `ctx.get('configEditor')` 加 undefined 检查，不能声明为 `inject: ['configEditor']` 强制依赖（cordis 的 `hardDependency`），否则没有该服务的 composition 会加载失败。官方默认模型正是先取 entry 再取 editor，任一缺失就跳过（依据：`.research/dsh-repo/packages/core/agent-default-model/src/index.ts:82-86`）。

降级行为：

- GET 路由在缺 editor 时返回 `503 editor-unavailable`（`src/service.ts:1483-1487`）。客户端收到 503 时改用页面全局 `__DSH_SESSION_MARKER_CONFIG__` 与八语言说明文字渲染只读清单，不请求写接口。这样在 headless、TUI 或无 Loader 的 composition 里页面仍可用。
- POST 路由返回 `503 editor-unavailable`，文案明确说当前 profile 不支持保存配置。绝不能返回成功，也不能声称已保存（依据：`dsh-doc/references/configuration.md:12`）。
- 实现阶段不把 `editable` 字段放进 GET 响应。原因：字段描述符已带 `explicit`，可显示用户是否显式设置；保存能力由 GET 是否成功直接表达，少一个可能与实际服务状态不一致的布尔值。

## 8 · ⑦ 测试与真实页面验收要点

测试层：

1. schema 单测：逐项断言九字段的 type、default、required、min，特别是两项必填无默认、`refreshIntervalMs` 下限 250、两个 0 语义。依据：`src/service.ts:121-131`。
2. 写入回调单测：给定 `current` 与 `inherited`，断言回调产出完整的九字段 raw config，且不改写未提交字段。依据：`dsh-doc/references/configuration.md:9` 的 `...current` 展开模式。
3. 错误码单测：非法 JSON、越界值、缺 editor、edit 抛错各返回对应 code 与 status。依据：`src/service.ts:1407-1440`。
4. 兼容既有回归：`tests/config-annotations.test.mjs` 当前断言 `ConfigPanel` 是只读的（`:165-171`）。改成可编辑后这条断言必然失败，需要在实现阶段更新它。其余断言必须保留：九项顺序（`:104-108`）、默认值文案（`:110-154`）、DOM 结构（`:156-163`）、八语言齐备（`:182-287`）、只用主题令牌且字面颜色为零（`:290-327`）。队长已确认这批 descriptions-only 成果是既有实现，不能覆盖。
5. 文案改动：`src/client/locales.ts:65` 的 `config.hint` 写着"修改请编辑 cordis.patch.yml"，可编辑后与事实冲突，实现时必须改文案并同步八种语言。九项 `config.desc.*` 文案可直接复用为编辑控件的说明。依据：`tests/config-annotations.test.mjs:182-287` 要求八语言 key 完全一致。

真实页面验收（依据本仓库 `AGENTS.md` 命令表第 7 步，改过 `src/client/` 必须执行）：

1. `pnpm pack` 后安装到独立 profile，刷新设置页，切到"插件配置"页签。
2. 确认九项都渲染为可编辑控件，默认值与说明文字与既有实现一致，必填两项有醒目标识。
3. 改一个非重启敏感字段并提交，等待 GET 复核通过，确认控件显示新生效值。
4. 提交一个越界值（例如 `refreshIntervalMs: 1`），确认 UI 校验拦截且没有发出 POST；跳过 UI 直接 POST 时确认返回 `invalid-body`。
5. 关键竞态验证：提交后立刻多次请求 GET config，记录是否出现 404 以及恢复耗时，确认客户端重试逻辑能覆盖这段空窗。
6. 读取 `getBoundingClientRect()` 并截图，确认控件不溢出、说明文字换行正常，截图路径写入 `docs/acceptance-and-regression.md`。
7. 升级 DSH 后用 `dsh --profile <name> --dump-config` 核对 `application: applied`。

## 9 · 外部生态调研与映射

队长提供的四家结论按统一维度记录，用于支撑"定义与写入分开"的设计取向。这些结论来自各家官方文档，不用于断言 DSH 行为。

| 产品 | 官方机制 | 定义的角色 | 写入的角色 |
|---|---|---|---|
| VS Code | `contributes.configuration` schema 同时驱动 Settings editor 与 `settings.json`；扩展用 `workspace.getConfiguration()` 读、`update()` 写（[贡献点文档](https://code.visualstudio.com/api/references/contribution-points)、[样例](https://github.com/microsoft/vscode-extension-samples/blob/main/configuration-sample/src/extension.ts)） | 一份 schema | 宿主 API `update()` |
| JetBrains | `Configurable` 负责 UI，`PersistentStateComponent` 负责持久化；`@State`/`@Storage` 指定存储，默认值不落盘，外部文件变动由 `loadState` 同步（[官方文档](https://raw.githubusercontent.com/JetBrains/intellij-sdk-docs/main/topics/basics/persisting_state_of_components.md)） | UI 与状态组件分离 | `PersistentStateComponent` |
| Home Assistant | options flow 用 Schema 驱动表单、提交校验，保存到 `entry.options`，由 `OptionsFlowWithReload` 显式重载或 update listener 原地应用（[官方文档](https://contributors.home-assistant.io/core/integrations/options-flow/)） | Schema 表单 | `entry.options` 加显式重载 |
| Obsidian | 声明式 `control` 类型绑定 settings 字段，带 `defaultValue` 与 `validate`，自动 `saveData`；`validate` 是 UI 拦截，读取时仍要校验数据（[官方文档](https://raw.githubusercontent.com/obsidianmd/obsidian-developer-docs/main/en/Plugins/User%20interface/Settings.md)） | 声明式控件定义 | 自动 `saveData` |

共同结论：设置定义与写入分开，UI 由定义生成，写入走宿主持久化 API，插件不直接改宿主配置文件。

映射到本插件：

- Host 用 `configEditor.edit()` 写入，Client 只提交字段与值。依据：`dsh-doc/references/configuration.md:3-9`。
- `src/service.ts:121-131` 的九项 schema 是唯一事实源，UI 控件的类型、默认值、下限都从它推导，不另建一份定义。
- UI 校验与 Host/Config 校验都要有。UI 校验给出即时反馈，Host 在 POST 入口用同一份 `Config` schema 复核，Loader 在 `edit` 内再做一次权威校验（依据：`cordis_inspect` 契约中 `edit` 的 `Validate` 描述）。
- 不读取、不改写 `cordis.patch.yml`。依据：`dsh-doc/references/configuration.md:3`。

## 10 · API 方案定稿

综合七问，实现阶段按以下方案推进。

Host 侧：

1. 在 `src/contracts.ts` 追加两条路径常量 `MARKER_CONFIG_PATH` 与 `MARKER_CONFIG_ROUTE`，并把 `config-editor-unavailable`、`config-rejected` 加入 `MutationError` 的 code 联合。
2. 在 `src/service.ts` 的 `ctx.inject(['connection'], ...)` 块内追加两条 route，沿用 `requestBody: 'buffered'` 与 effect dispose 模式（`src/service.ts:505-543`）。
3. POST handler 用共享 `Config` schema 先校验 `values`，再以 `ctx.get('configEditor')` 与 `entries().find(row => row.options.id === 'session-status-marker')` 定位，串行调用 `editor.edit(entry, current => ({ ...current, ...values }))`。编辑失败返回 `409 config-rejected`，缺服务返回 `503 config-editor-unavailable`。
4. GET handler 读 `this.config` 作为 `effective`，从 `configEditor.configuration()` 找同 id 行取 `override` 与 `inherited`，从 schema 推导 `defaults`。无 editor 时返回 `editable: false`。

Client 侧：

1. 保留 `src/client/StatusOverview.tsx:465-522` 的九行定义与 `config.desc.*` 文案，把 `ConfigPanel`（`:540-558`）从 `<dl>` 清单改为表单控件，每行按字段类型选择布尔开关或数字输入框。
2. 控件的初始值取 GET 返回的 `effective`，校验规则取 GET 返回的 `defaults` 与 §5 表里的 min；必填两项不允许清空。
3. 提交时只发送变动字段，收到 `202` 后进入 §4 的 GET 复核流程，成功后更新本地显示，失败显示对应错误文案。
4. `config.hint`（`src/client/locales.ts:65`）改为说明可编辑与保存方式，八种语言同步更新。

## 11 · 风险与待验证项

| 项 | 类型 | 说明 | 验证方式 |
|---|---|---|---|
| edit 触发重启导致 POST 响应丢失 | 风险 | 九项都是普通字段，重启会注销 exact route（§4） | 真实页面提交后连续 GET，记录 404 持续时间 |
| `cordis.patch.yml` 被意外写入 | 风险 | 官方禁止插件直接读写该文件（`dsh-doc/references/configuration.md:3`） | 单测断言写入只经过 `configEditor.edit`，代码审阅无 fs 写路径 |
| 既有只读回归测试失败 | 风险 | `tests/config-annotations.test.mjs:165-171` 断言无表单控件 | 实现后跑 `pnpm run test`，逐条核对保留项 |
| `Config.listConfigs` 的 entry id 与 `entry.options.id` 是否同值 | 待验证 | 本文按 `session-status-marker` 定稿，运行时 `patchId` 与之相同，但需在真实 profile 的 `entries()` 输出中确认 | 在 dev4090 profile 打印 `entries().map(row => row.options.id)` |
| `configEditor.configuration()` 的 `inserted` 字段在本插件取值 | 待验证 | 运行时契约含该字段，但本插件行是否为 `inserted: true` 未实测 | GET config 调试输出 `inserted` |
| `z.natural()` 对 0 的接受度 | 待验证 | 由 0 语义反推允许 0，未直接跑 schema 断言 | 单测直接 `Config.parse({ ...所有字段, autoExpireMs: 0 })` |
| edit 写入全部九项还是仅变动字段 | 待验证 | 本文推荐仅展开 `current` 加变动字段，避免覆盖高层配置；但 UI 显示需要与 schema 默认值对齐 | 单测对比写入前后 `override` 内容 |
| `202` 加 GET 复核的交互延迟 | 待验证 | 重启加复核可能让用户等待超过 1 秒 | 真实页面计时，必要时加进度提示 |

## 12 · 与既有 config-annotate 改动的兼容边界

配置页实现保留原有九项 key、顺序、默认值标注、逐项说明文案与八语言字典，并扩展为可编辑表单：

- 保留九项 key、顺序、默认值标注、逐项说明文案与八语言齐备。这些是 `tests/config-annotations.test.mjs:104-287` 的断言对象。
- 保留 CSS 令牌规范，字面颜色为零（`tests/config-annotations.test.mjs:312-326`）。新增控件样式仍只用 `--dsw-*` 令牌。
- `ConfigPanel` 现由 `StatusOverview.tsx` 内的配置区组件实现；表单按 `CONFIG_FIELD_KEYS` 顺序渲染，按 `DURATION_KEYS` 决定时长显示格式，并在任一字段保存时禁用其余控件，避免并发写入。
- Client 对数字输入先检查整数与字段下限，POST 仅提交单个 `{key,value}`；成功后以 GET 复核，插件重启引起的短暂 404/503 会按 200–600 毫秒抖动间隔重试，无法确认时显示重启后生效提示。
- Host 路由使用 `configEditor.edit` 写入当前 profile，不读取或直接修改 `cordis.patch.yml`；缺少编辑服务时保留只读展示。
- 全八语言字段说明与保存状态文案保持 key 一致，相关回归断言位于 `tests/config-annotations.test.mjs`、`tests/config-form.test.mjs`。

## 13 · 依据对照索引

| 结论编号 | 主要依据 | 辅助依据 |
|---|---|---|
| ① | 本文 §2：`.research/dsh-repo/packages/experimental/speech-to-text/src/index.ts:44-50`；同仓 `viewer-endpoint-fixture.ts:43-53` | `cordis.patch.yml:1-3`；`settings/src/index.ts:383` |
| ② | 本文 §3：`configuration-inheritance.spec.ts:31-46,52-66`；`cordis_inspect` 契约 | `boot.md:119-144`；`settings/src/index.ts:397-398` |
| ③ | 本文 §4：`src/service.ts:505-543`；`dsh-doc/references/configuration.md:12` | `boot.md:136-141`；`src/service.ts:529-534` |
| ④ | 本文 §5：`src/service.ts:66-131`；`src/contracts.ts:95-122,218-227` | `src/client/locales.ts:72-80`；`tests/config-annotations.test.mjs:120-127` |
| ⑤ | 本文 §6：`src/service.ts:1407-1440`；`src/contracts.ts:574-584,514-519` | `dsh-doc/references/configuration.md:8`；`cordis_inspect` 契约 throws |
| ⑥ | 本文 §7：`cordis_inspect` 契约 access.optional；`agent-default-model/src/index.ts:82-86` | `src/service.ts:545-563` |
| ⑦ | 本文 §8：`tests/config-annotations.test.mjs:104-327`；本仓库 `AGENTS.md` 命令表第 7 步 | `src/client/locales.ts:65` |
