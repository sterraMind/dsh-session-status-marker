# AGENTS · dsh-session-status-marker

> 本文件供编码智能体快速了解项目约束。用户说明见 `README.md`，提交与协作要求见 `CONTRIBUTING.md`；其余内容按下表按需查阅。

## 项目与目录

本项目是 DSH 的独立插件包，支持手动与自动会话状态标记。官方行为以 `.research/dsh-repo/` 中的对应实现与文档为准。

## 命令表

命令在仓库根目录运行；安装参数与完成判据如下。

| # | 命令 | 前置 | 完成的定义 |
|---|---|---|---|
| 1 | `pnpm install --ignore-scripts --store-dir "./.pnpm-store" --node-linker=hoisted` | Node 24.9 以上、pnpm | 无报错退出，`node_modules` 就位 |
| 2 | `pnpm run typecheck` | 已完成第 1 步 | EXIT=0，无类型错误 |
| 3 | `pnpm run build` | 已完成第 1 步 | EXIT=0，`lib/*.js` 与 `lib/client.js` 均已更新 |
| 4 | `pnpm run test` | 已完成第 1 步 | EXIT=0，所有测试通过；测试数量以本次命令输出为准 |
| 5 | `pnpm pack --out dist/%s-%v.tgz` | 第 2、3、4 步全过 | 产出 `dist/dsh-session-status-marker-<版本>.tgz`（打包产物统一放 `dist/`），把文件名与字节数写进发布记录，不写进本文件 |
| 6 | `dsh plugin --profile <name> add ./dist/dsh-session-status-marker-<版本>.tgz` | 已有一个独立 profile，不要在正在用的 GUI profile 上装 | `dsh --profile <name> --dump-config` 显示 `application: applied` |
| 7 | 真实页面验收：`pnpm pack --out dist/%s-%v.tgz` → scp 到 dev4090 → 确认端口占用与进程归属 → 向用户说明对象、影响、风险并取得同意后停止该进程 → `dsh plugin add` → 刷新页面 → 读 `getBoundingClientRect()` 并截图 | 改过 `src/client/` 才需要；远程 Edge 需带 hover 模拟参数；未获同意时改用不终止进程的验收方式 | 几何与截图断言逐项通过，截图路径写进 `docs/acceptance-and-regression.md` |

分层验证：改单个模块时跑第 2、4 步即可；收尾时第 2、3、4 步全跑；只有动了共享契约（`src/contracts.ts`、`src/types.ts`）才需要再补真实页面复核。

## 代码位置

```
src/contracts.ts   零依赖共享契约（Browser 侧不能带 zod）
src/types.ts       zod 严格 schema + 编译期双向 extends 校验
src/domain.ts      defineDomain({name:'session_status_marker', version:1, tables:{marks}})
src/inference.ts   纯函数：inferStatus / shouldApplyInference / isAutoMarkExpired / resolveAutoFromObservation
src/service.ts     Service.init + 4 条 exact route + 2 个 tool + 观察器
src/index.ts       纯导出入口（default = Service 类）
src/client/*       apply → locale.register + slots.inject（trailing / hover / settings.section / row.action / menu.item）
scripts/build-client.mjs   TypeScript compiler API 生成 lib/client.js（CJS closure factory）
tests/*.test.mjs   canonical 断言（node:test + 自建 shim），*.test.ts 是薄壳
docs/              调研、架构、计划、验收、发布与项目记忆
```

新代码放哪：Host 侧逻辑进 `src/service.ts` 或新建 `src/*.ts` 并在 `src/index.ts` 导出；纯判断写进 `src/inference.ts`；Client 组件放 `src/client/`，文案进 `src/client/locales.ts`（8 种语言必须 key 一致）；测试一律写 `tests/*.test.mjs`，同名的 `.test.ts` 只做 re-import。

## 必须遵守的规则

1. **先查证**：遇到问题先检索，优先官方资料与上游源码；检索与措辞规则见 `CONTRIBUTING.md` §7。
2. **事实源唯一**：DSH 官方 API、行为、契约一律以 `.research/dsh-repo/` 的文件:行号为准；外部网页只用于竞品、市场与社区实践，不得用来断言官方行为。
3. **持久化**：不要新增 `SessionEventMap` 事件；状态只经 `ctx.storageDomain` 保存。依据 `.research/dsh-repo/packages/session/session-persistence/src/storage-contract.ts:75-80`。
4. **通道只有两条**：Host 到 Client 只走 `ctx.connection.fetch.register` 的 exact route，Client 只走 `ctx.slots.inject` 加组件内 `fetch()`；不要用标准 Typert Remote，也不要用 `useProjection` / `ctx.remote`（两者都需要主仓库 `generate-typert.ts` 的产物）。
5. **Client 代码**：文案走八语言字典与 `t`；样式只用 `--dsw-*`；Config 用 `.required()` 且不设隐式默认值；不新增 `as unknown`；导出需有 JSDoc。
6. **悬停卡**：不要重绘宿主卡面；遵守 `docs/research/19-hover-card-contract.md`，提示使用宿主 `Tooltip`。
7. **团队协作**：复杂工作拆成互不冲突、可验收的任务；派发单、写入范围和复核要求见 `docs/research/11-agent-team-practices.md`。共享文件由主会话修改，名单见 `CONTRIBUTING.md` §6.2。
8. **操作安全**：文档不得含凭据；删除文件、终止进程或变更依赖范围前先征求用户同意。正式版须等用户实际前端验收通过，验收前只发 `-rc.N`。

## 更深文档（何时读）

| 文档 | 何时读 |
|---|---|
| `docs/architecture.md` | 要改 Host 与 Client 之间的通道、持久化方式或槽位挂载时 |
| `docs/research/19-hover-card-contract.md` | 要动悬停卡、状态格、提示气泡或行内图标时 |
| `docs/implementation-plan.md` | 要知道每项功能的实现顺序、中途纠正与已知限制时 |
| `docs/acceptance-and-regression.md` | 要复核真实页面、查历史验收记录或升级回归时 |
| `docs/release-process.md` | 要发版、判版本号、选 dist-tag 或回退时 |
| `docs/project-memory.md` | 要查已验证的技术事实、环境事实与历史教训时 |
| `docs/research/20-phase-chronology.md` | 要查 Phase 1 到 19 的版本编年史与逐轮实测数字时 |
| `docs/research/11-agent-team-practices.md` | 要派发子代理或评估任务拆分时 |
| `docs/research/18-agents-md-practices.md` | 要改本文件、判断某条规则该不该写进主文件时 |
| `CONTRIBUTING.md` | 要提交代码、写变更记录或查措辞禁用词（§7.1）与网络检索细则（§7.2）时 |
| `docs/distribution-plan.md` | 要往目录站或社区投放时 |

## 安全与审批边界

- 文档推送前检查凭据；升级 DSH 后确认 `--dump-config` 显示 `application: applied`；改动 `src/client/` 后完成真实页面验收。
- 删除文件、操作运行中进程、改动依赖范围或发布正式版前先征求用户同意。
- 不要把凭据写入仓库，不要在正在使用的 GUI profile 安装插件，也不要跳过测试发布。

## 详细资料

- 决策沿革与取舍理由：`docs/project-memory.md` §2。
- 实现顺序与限制：`docs/implementation-plan.md` §2、§3；Phase 编年史：`docs/research/20-phase-chronology.md`。
- 当前版本号以 `package.json` 的 `version` 为准；npm 标签、GitHub 发布与待办状态见 `VERSION_STATUS.md`。
- 发布流程与历史记录：`docs/release-process.md` §7、§10；真实页面验收记录：`docs/acceptance-and-regression.md` §3。
- 环境限制与排查办法：`docs/project-memory.md` §5；Host 与 Client 约束：`docs/architecture.md`。
