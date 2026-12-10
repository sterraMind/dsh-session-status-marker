## [1.3.1-rc.6] - 2026-12-10

预版本，也是当前 npm `rc` 标签指向的版本。这一版把客户端界面退回到 1.3.1-rc.5 的提交 `7fb7eef`，去掉 1.4.0-rc.x 里的配置页表单与窄屏触屏适配，因为用户在实际使用中认为那两轮样式改动不如改动之前。发布时间晚于 1.4.0-rc.2，但版本号按分发渠道的意图取 1.3.1 系列。

### 新增

- **发布工作流与手动触发入口**：从主分支取回 `.github/workflows/release.yml`，支持 release 事件与 `workflow_dispatch`（标签由输入指定），publish 任务使用 OIDC 可信发布，预发布打 `rc` 标签。
- **仓库信息与测试固定副本**：`package.json` 补 `repository` 字段，满足 provenance 校验；`tests/action.test.mjs` 改读 `tests/fixtures/dsh-repo/` 的官方源码固定副本，CI 不再依赖本机 `.research` 镜像。

### 验证

- 本地 `pnpm run typecheck`、`pnpm run build` 退出码 0，`pnpm run test` 实跑 223 项测试 / 50 个套件全部通过。
- GitHub Actions 运行 48473019399 的 validate 与 publish 都是 success，日志末尾为 `+ dsh-session-status-marker@1.3.1-rc.6`；npm `rc` 标签指向该版本，`latest` 仍为 `1.3.0`。
- dev4090 实机验收通过，安装路径、几何、亮暗截图、提示气泡、真实指针点格、跨进程持久化与 HTTP 回路逐项读数，见 `docs/acceptance-and-regression.md` §3.34。

## [1.4.0-rc.2] - 2026-12-09

预版本。这一版包含 1.4.0-rc.1 的全部内容，另加两项客户端修复与发布流程改进。1.4.0-rc.1 只发布在 GitHub，没有上 npm；npm 的 rc 标签从这一版开始指向新版本。

### 回退说明

用户反馈这一版的样式变化不符合预期，决定改用 1.3.1-rc.5。npm 的 `rc` 标签已于 2026-12-09 指回 `1.3.1-rc.5`，本版仍留在 npm 上，等待用户在自己的交互终端执行撤回命令（见 `docs/release-process.md` §10.7）。GitHub Release `v1.4.0-rc.2` 保留为历史记录。

### 修复

- **菜单状态项高亮与窄屏触屏适配**：修复右键菜单里状态项高亮显示异常的问题，并让菜单与状态面板适配窄屏和触屏设备（提交 9147a60）。
- **配置说明措辞**：配置页的说明文字改成普通用户能读懂的说法（提交 2dafc1a）。

### 改进

- **发布工作流手动触发入口**：release.yml 新增 workflow_dispatch 触发，标签可由输入指定，避免标签提交早于工作流文件时 release 事件找不到工作流的问题（提交 174bf3d）。
- **测试改读固定副本**：官方客户端索引测试改读仓库内 tests/fixtures/dsh-repo 固定副本，CI 不再依赖本机 .research 镜像目录（提交 fdd1393）。
- **打包输出目录**：pnpm pack 统一输出到 dist/（提交 91539c5）。
- **发布环境字段对齐**：移除 publish 任务里的 `environment: npm`，让 OIDC 声明不带环境字段，与 npm 可信发布者留空的环境字段匹配（提交 32a3201）。此前两侧不一致会让 npm 把令牌交换失败吞掉、回退到空令牌发布，registry 报 E404。
- **补全 repository 字段**：package.json 新增指向本仓库的 `repository` 字段（提交 8a7b4cd）。--provenance 要求校验 package.json 的仓库地址，缺失时 registry 报 422。

### 验证

- 质量门全部通过：pnpm run typecheck 与 pnpm run build 退出码 0；pnpm run test 全部通过（测试数量以本次命令输出为准）。
- npm 可信发布成功：GitHub Actions 运行 48259991627 的 validate 与 publish 均通过，版本 1.4.0-rc.2 已上 npm，dist-tag `rc` 指向该版本，provenance 签名写入透明日志。
- 发布结果记录在 VERSION_STATUS.md 与 docs/release-process.md。

## [1.4.0-rc.1] - 2026-12-03

预版本。这一版把插件配置页从只读列表改成可编辑表单，并修掉后台任务失败被当成会话停止的问题。九项配置现在都能在设置页直接改，每项都带默认值和含义说明；悬停卡与状态选择器的备注长度也改读运行时配置。

### 新增

- **配置页可编辑表单**：设置页「会话状态」→「配置」新增九项可编辑控件。布尔项用开关，数字项用数字输入框加保存按钮；每行显示配置键、默认值、当前值和说明。保存前先做客户端校验，非法值不发请求。POST 只提交变动字段；成功后重新读取配置确认生效，遇到 404 或 503 按 200–600 毫秒抖动间隔重试最多五次，仍无法确认时显示「配置已提交，插件重启后生效」，不谎报已保存。配置编辑服务不可用时退回只读展示，并说明原因。
- **Host 配置读写路由**：新增 `GET` / `POST /api/session-status-marker.config`。`GET` 返回九项配置的默认值、当前值、是否显式设置、类型、下限、必填状态、单位与说明键。`POST` 只接受九项白名单内的字段，校验类型和下限后通过宿主 `configEditor.edit` 写入当前 profile，不读写 `cordis.patch.yml`。错误响应区分请求体不合法、字段不在白名单、类型或范围不合法、编辑服务不可用与编辑器拒绝。
- **九项默认值与逐项含义说明**：九项配置都显示默认值；必填项明确标为「无默认（必填）」。说明文案解释每项作用、单位和 0 的含义，包括 `autoExpireMs` 的 0 表示不过期、`observationTtlMs` 的 0 表示永不过期、`refreshIntervalMs` 最小 250 毫秒。文案覆盖简体中文、英文、日文、西班牙文、法文、德文、俄文和葡萄牙文。
- **配置调研与设计记录**：新增 `docs/research/21-config-editor.md`，记录宿主 `configEditor` 的可用性、写入语义、九项配置的类型与下限、路由契约、缺服务时的降级、测试要点，以及 VS Code、JetBrains、Home Assistant 和 Obsidian 的设置页做法对照。

### 修复

- **后台任务失败不再把会话标成已停止**：`job/settled` 的 `failed` 和 `killed` 只表示后台命令结束，不代表会话停止。推理层与观察层都不再因为这两类事件写「已停止」标记。旧版本写下的 `job-failed` 自动标记仍能被存储层读出，但 `state`、`list`、`overview` 三条读路径会把它当作不存在；手动或模型写入的「已停止」标记不受影响。
- **备注长度改读运行时配置**：悬停卡、会话行操作面板和右键菜单面板的备注显示与输入框上限，原来写死 64 字符，现在读取宿主注入的 `maxNoteLength`，缺失或非法时回落到 200。把 `maxNoteLength` 改成 50 后，三处都会按 50 字截断。
- **配置项单位显示**：只有时间类配置显示毫秒和可读单位；`rowActionOrder`、`menuItemOrder`、`maxNoteLength` 不再误标成毫秒。
- **配置保存串行化**：任一配置项保存期间禁用全部九行控件，避免并发写入同一 profile 配置。

### 文档

- `README.md` 的配置说明改为在设置页直接编辑，不再要求手改 `cordis.patch.yml`。
- `docs/research/21-config-editor.md` 记录设计、实现依据与验收要点。
- `docs/acceptance-and-regression.md` 补配置页真实页面验收记录。

### 验证

- `pnpm run typecheck`、`pnpm run build` 退出码 0；285 项测试 / 60 个套件全部通过（1.3.1-rc.5 为 223 项 / 50 个套件）。
- 新增配置表单、Host 配置路由、备注长度、单位显示、串行保存、八语言 key parity 与文案断言；`job/settled` 的回归断言同步更新。
- 真实页面验收在隔离 DSH 0.2.3-alpha.3 实例（profile `t5-verify-d`、端口 3196）完成：九项配置都显示键名、默认值、说明、当前值与控件；`autoFallback` 改为关闭并保存后刷新页面仍是关闭；`maxNoteLength` 改为 50 后悬停卡和右键菜单面板都按 50 字截断，编辑框 `maxLength=50`；`maxNoteLength=0` 和 `refreshIntervalMs=100` 未发出 POST；模拟服务端 409 时 `role=alert` 显示服务端 message；`rowActionOrder` 改为 302 后 3.5 秒重新读取返回 302，页面未卡死。证据见 `.drafts/config-editor/verify/report.json` 与 `.drafts/config-editor/verify/notes.md`。
- 独立评审通过：单位显示、并发保存、八语言 key parity、文案与运行时备注上限的修复已复核，测试 285 项 / 60 套件全绿。

### 发布

- 按 DSH 发布政策只发预版本，`1.4.0` 正式版等用户在实际前端验收通过后再发布。

## [1.3.1-rc.5] - 2026-11-26

预版本。这一版修掉七处用户在真机上直接看到的问题：浅色主题下的悬停卡是白底白字、设置页看板里大量会话显示「未命名会话」、卡内提示气泡画在目标上方且字体与官方不一致、设置页来回切换后看板停在「加载中」、被中断过的会话在继续运行后仍然顶着「已停止」、设置页标签条是描边方块且行右侧信息时有时无、悬停卡里八格提示跟着指针左右跳。注：1.3.1-rc.4 是本地验证版，没有发布到 npm 和 GitHub，这一版包含它的全部内容。

### 修复

- **浅色主题下悬停卡白底白字**：1.1.2 起插件用 `[class*='card']:has([data-status-slot])` 把宿主卡的表面变量 `--dsw-alias-hovercard-bg` 指到 `--dsw-alias-bg-layer-2`（浅色主题下是白色），而宿主画卡里的标题、路径、时间、状态行用的是 `--dsw-alias-hovercard-label-*`（固定浅色），两下一撞就是白底白字。现在这张卡上只留一条声明 `cursor: default`，不再改表面也不再改宿主行文字；插件自己的文字改读 `--dsw-alias-hovercard-label-primary/secondary/tertiary`，兜底用 `--dsw-static-neutral-bluish-00/300/400`，不再借页面正文色（落在深底上会灰到看不清）。依据是官方调色板里这张卡在两套配色下都取 `--dsw-static-neutral-bluish-850`，设计文档也写明「该表面在两套配色中均保持深色」。
- **设置页看板里大量会话显示「未命名会话」**：冷会话的标题要从宿主投影缓存里取，而宿主的 `cachedSnapshot(meta)` 只接受能见证日志生命周期的会话头（`formatVersion` / `createdAt` / `cwd` / `isSeeded` 四项全等），插件此前只传 `{ id }`，所以一条也命中不了。现在 `#persistedHeaders()` 保留完整会话头，`#cachedTitles()` 用完整 meta 去查。在真实数据上复算 217 条标记里 216 条能见证、170 条取到标题，看板随之显示真实标题。
- **卡内提示气泡画在目标上方，字体也不跟官方**：这些提示原先是原生 `title=` 属性，由操作系统绘制，位置固定在目标上方，也不读 `--dsw-*` 令牌和界面语言。现在全部换成宿主 `@deepseek-ai/dsh-client-ui-primitives` 的 `Tooltip` 组件，统一 `side="bottom"`；徽标与行内图标延迟 300 毫秒，悬停卡与行内面板的八格整组延迟 300 毫秒，看板标题延迟 400 毫秒并另加 `onlyWhenClipped`（没被截断就不弹）。
- **设置页来回切换后看板停在「加载中」**：设置外壳每次只渲染当前选中的分节，离开再回来会重新挂载整个分节，新实例从空状态开始，必须等自己的第一次响应才出内容；会话量大时这段空窗足够长，读起来就是「一直在加载」。现在最后一次成功的数据留在模块作用域里，重新挂载时直接画出上次的看板并在后台刷新，`?since=` 的 revision 也一起保留；首次加载改为看板区域内的四行占位条，标签栏与配置页全程可用；刷新失败时保留已有行，在顶部单行提示，不再整页替换成错误文案。
- **被中断过的会话继续运行后仍显示「已停止」**：`turn/end` 的 `aborted` 会把自动标记写成「已停止」，而 `turn/start` 只在观察层留一行「运行中」——观察行与标记行是两层，写时规则里没有任何一条允许自动标记被后来的观察改写，`shouldApplyFallback` 只认自己写的 `fallback-*` 行。于是一次中断之后，这个会话在 24 小时自动过期之前一直顶着红点，即使它早就继续在跑。现在读标记时加一步归正：自动行（`source === 'auto'`）只要有比它更新的观察，就按观察状态报告，并把 `autoReason` 换成对应自动层的代码（运行中→`fallback-running`、待反馈→`fallback-feedback`、子代理进行中→`fallback-subagent`、已停止→`turn-interrupted`、受阻→`turn-blocked`、等待回复→`turn-completed`），三个观察字段同时清空，`insertedAtMs` 取观察时间。手动与模型写入的标记不受影响，侧栏徽标、悬停卡与看板读的是同一个归正结果。归正只在观察时间严格晚于标记时间时生效，同一事件同时盖了两层时间戳的情况（`pending-subagent`、`awaiting-answer`）保持原状，否则这两个状态会被自己那一层的 `feedback` 观察改掉。
- **设置页标签条是描边方块，行右侧信息时有时无**：标签条此前是插件自绘的按钮，选中项靠 `border-color` 加底色画出来，看起来就是一个描边方块，与设置面板里其它页签不一致；看板行右侧此前在有备注时渲染「备注摘要 · 更新时间」，没有备注时只渲染时间，同一列语义不固定。现在标签条改用宿主 `@deepseek-ai/dsh-client-ui-primitives` 的 `SegmentedTabs`（选中态是统一的滑动指示器，键盘走组件自己的 roving tab stop 与方向键），两个面板仍由插件渲染并按 `aria-controls` 关联；行右侧恒为更新时间，备注下沉到标题下方第二行，单行省略。
- **悬停卡里八格提示跟着指针左右跳**：八格此前每格各挂一个气泡，锚点是 22px 的单个格子，指针从一个格子挪到相邻格子时气泡以 24px 的步长换位，看起来像黏在鼠标上，还会压住卡片里的编辑备注与清除。现在整排八格共用**一个**锚定在网格中心的气泡，指针在格子之间移动只换文字、位置不动，延迟从 400 毫秒收到 300 毫秒，气泡在格子下方 8 像素，与徽标、行内图标的方向保持一致。宿主的 Tooltip 会在锚点被点击时收起气泡，而气泡现在锚在整排上、指针点击后并没有离开整排，于是同一轮悬停里点完一格之后其余格子就不会再出提示；因此格子的点击不再往宿主锚点冒泡，「当前悬停的是哪一格」也改由整排来清空，跨格时不会闪回标记自身的状态。依据见 `.drafts/reviews/tooltip-best-practice.md`（Material 3、Carbon、Radix 的定位约定，以及 Radix 拒绝「跟随鼠标」的理由是不满足 WCAG 1.4.13 的可移入要求）。

### 依赖

- 新增 peerDependency `@deepseek-ai/dsh-client-ui-primitives`，区间与 `@deepseek-ai/dsh-client-ui-renderer` 完全一致。宿主外壳已把这个包静态放进冻结模块表，插件 bundle 直接 `require()` 就能拿到，不内联组件代码。

### 验证

- `pnpm run typecheck`、`pnpm run build` 退出码 0；223 项测试 / 50 个套件全部通过（1.3.1-rc.3 为 196 项 / 45 个套件）。
- 测试：`tests/tooltip.test.mjs` 从 6 例扩到 9 例（不再出现原生 `title=`、五处提示宿主都引入平台 Tooltip、标签全部走翻译函数、无障碍名保留、peer 区间与渲染包一致、产物只 `require` 不内联；新增三例钉住气泡锚在整排网格上（`side="bottom"`、`align="center"`、`gap={8}`、`delayMs={300}`）、「当前悬停的是哪一格」由整排清空而不是每格清空、以及没有悬停任何格时回落到标记自身的状态）。`tests/overview-client.test.mjs` 从 10 例扩到 16 例，新增六个用例钉住重挂载缓存（模块作用域快照、首屏状态从快照取、`?since=` revision 跨挂载保留）与「已画出的看板不整页替换成加载或错误」，以及标签条改用宿主 `SegmentedTabs`（自绘 `role="tablist"` 与 `.tabSelected` 已经不存在）与行右侧恒为更新时间、备注另起一行、每个面板与自己的页签正确配对（`items.id`↔`aria-labelledby`、`items.panelId`↔面板 `id`）。`tests/inference.test.mjs` 新增六个用例覆盖自动行归正（复现「中断后继续运行」的真实行、六种观察状态对应的代码、手动与模型标记原样返回、观察更旧时不动、**同一事件同时盖了两层时间戳时不改**）。`tests/theme.test.mjs` 的卡面用例改为断言 `:has` 块只剩 `cursor: default`、整份 CSS 不出现卡面变量重定向；`tests/overview.test.mjs` 的假投影缓存按真实见证语义拒绝裸 `{ id }`，并新增「会话头无法见证缓存生命周期时保持无标题」的回归用例。
- 真实页面（隔离实例，浅色主题）：悬停卡 rect 244×198、背景 `rgb(44,44,46)`（仍是宿主深底）、标题 `rgb(255,255,255)` 14px/20px、路径与时间 `rgb(207,211,214)`、八格同一行且 22×22、状态气泡 `side="bottom"` 落在格子下方 8 像素、气泡样式 13px/20px + `3px 7px` 内边距 + 8px 圆角，与宿主 Tooltip 一致。
- 真实页面复验（隔离实例，2026-11-26 晚）六条判据全部通过，记录见 `docs/acceptance-and-regression.md` §3.32：自动行按观察归正、等时戳不误改、显式标记不被改写、八格整组气泡落在格下 8 像素且换格位移 1.55 像素、看板行右侧恒为时间且备注另起一行、来回切换分节加载中 0 毫秒。

### 发布

- `2026-11-26` 提交 `7fb7eef`（本版全部改动）与 `43f6d8a`（补记真实页面复验结果），附注标签 `v1.3.1-rc.5` 已推送。
- GitHub Release `v1.3.1-rc.5`（prerelease，附 tgz 160,740 B，sha256 `e2d218d505f6ecfc88b6b9b1aa4fe09c9acdb82c78a562fe9bdc3d788bc589ef`）。
- npm 发布待完成：本机会话历史里的那枚发布令牌对 registry 的读接口与写接口都被拒（`npm publish` 返回 404 PUT，npm 把「没有发布权限」报成 404），已在浏览器里发起交互式登录等待完成。
- 桌面端安装方式：因 npm 上还没有 1.3.1-rc.5，桌面 profile 改为钉住 v1.3.1-rc.5 的 GitHub Release tarball 直链，避免本地临时路径被清理后插件依赖失效；`lib/client.js` 152,089 B、`lib/inference.js` 16,601 B、`lib/service.js` 64,343 B，与本仓库产物一致。
- `1.3.1` 正式版待用户在桌面端实际验收通过后发布。

## [1.3.1-rc.3] - 2026-11-24

预版本。1.3.1-rc.2 的验收评审发现四处会让两层显示失真的实现缺陷，这一版全部修掉，不新增功能。

### 修复

- **观察层在浏览器端不刷新**：`markRevisionPart` 只序列化了显式层的字段，观察层变化不改变 revision，`?since=` 条件读于是回「未变化」，已经打开的行操作面板一直显示旧的观察行，超时后还会错误地渲染成「已过时」。现在 `observedStatus` / `observedEvent` / `observedAtMs` 一并参与 revision。
- **点一次状态会短暂清空观察行**：`putMark` 会把已有观察继承进落库行，但 `.mutate` 路由返回的是调用方传入的未合并行，浏览器按响应覆盖缓存，观察行要等下一次轮询（默认两秒）才回来。现在 `putMark` 返回真正落库的行，路由原样返回。
- **同一会话的并发写入会互相覆盖**：自动推断、兜底、观察三层都是「读当前行 → 判断 → 整行写回」，同一会话的两条事件可以同时处于 `await` 窗口内，慢的那次会把快的写回旧状态。新增按 session id 的写入队列，同一会话按事件顺序串行执行，不同会话仍然并发。
- **长回合被误标「已过时」**：`turn/start` 产生的 `todo` 观察在回合结束前不会被任何事件刷新时间戳，超过 `observationTtlMs`（默认五分钟）后就被降级成「已过时」，而它描述的正是仍在运行的活动。新增 `isObservationOutdated`：`todo` 观察永不降级，终态观察照旧按 TTL 降级。

### 文档

- `Config.turnEndAwaitingAnswer` 与 `Config.autoFallback` 的说明写明两者的交互：兜底层默认开启时，正常结束的回合由兜底层写成「待反馈」，`turnEndAwaitingAnswer` 只在兜底层关闭时决定状态；`autoFallback` 的「从不覆盖已有标记」改为准确表述（唯一会覆盖的是它自己写的瞬时 `fallback-running` 升级为终态）。
- `#observe` 合并了两次 `effectiveMark` 读取（第一次读在过期路径上会删行，第二次读拿到的是删除后的结果，等于依赖了一次 read-your-write 假设）。

### 升级与降级

- **降级会丢标记**：`MarkRecord` 新增的三个观察字段是可空字段，但 1.3.0 的 `MarkRecordSchema` 是 `.strict()`，回滚到 1.3.0 后旧 schema 会拒绝带观察字段的行，存储域按 `invalidRecords: 'backup-and-skip'` 逐行搬走并打错误日志，界面表现为标记全部消失。`MARK_VERSION` 保持 1（只是加法式扩展），回滚前请先导出标记。

### 验证

- `pnpm run typecheck`、`pnpm run build` 退出码 0；196 项测试 / 45 个套件全部通过（1.3.1-rc.2 为 189 项 / 43 个套件）。
- 新增测试：显式标记不被观察层覆盖（`status` 仍为 `done`，`observedStatus` 为 `todo`）、同一会话两条事件串行后终态胜出、只有观察变化时 revision 变化、`.mutate` 响应带回已存观察、`todo` 观察不降级。

## [1.3.1-rc.2] - 2026-11-24

预版本。这一版把会话状态从单一状态扩展为「用户显式标记 + 系统观察」两层显示，把兜底标记默认打开，并修掉三处会让人误判状态的问题。

### 新增

- **系统观察层**：除了用户点选或模型写入的状态，插件还记录事件流里最后一次看到的状态（回合开始、回合正常结束、回合受阻、回合中断、任务失败、目标受阻），并记下来源事件与观测时间。两层互不覆盖：用户把会话标成「已完成」时，悬停卡里仍会显示「系统观察 待反馈 turn/end · 观察于 11-24 19:02」。
- **观察层不需要提升记录版本**：`MarkRecord` 新增的三个字段都可空且带默认值，`MARK_VERSION` 仍为 1。此前写入的标记行缺少这三个字段时照样能解析，不需要迁移。依据是 Confluent Schema Registry、GraphQL、Google AIP-180 对「只增加可选空字段」的一致做法——只有把字段改为必填或改变字段类型才需要升版本。
- **观察过期只降级不删除**：超过 `observationTtlMs`（默认五分钟）的观察仍然显示出来，只是变灰并追加「已过时」。删掉记录会让人以为从来没观测过，那比显示一条过期信息更容易误导。
- **设置页拆成两个标签**：「状态总览」保留原来的按状态分组看板，「插件配置」只读列出当前生效的九个配置值，键名与 `cordis.patch.yml` 里的字面名字完全一致，方便直接对着改。配置值由宿主通过页面全局 `__DSH_SESSION_MARKER_CONFIG__` 的 `effective` 字段下发，是宿主真正解析后的值，不是界面里另抄一份默认值；宿主没有上报的键显示长划线，不编造数字。
- **悬停卡的会话标题字号改为 13px**，与同一侧栏里官方 Tooltip 的标签一致（官方 `Tooltip.module.css:19-20` 为 13px/20px，宿主标题行 `Rows.module.css:418` 为 14px/20px）。改的是主题字号刻度 `--dsw-font-xs-13`，不是直接写死的像素值，主题调整字号时两边一起变。

### 修复

- **兜底层默认关闭，新建会话一直没有任何标记**：`autoFallback` 的 schema 默认值改为 `true`，会话从第一轮运行起就是「待办」，之后按事件推进。
- **自动推断把仍在运行的会话标成「已停止」**：`turn/end` 的原因为 `interrupted` 时不再推断为已停止。`interrupted` 是崩溃恢复时合成的结束原因，实时循环从不产生它（上游 `docs/subsystems/persistence.md` 原文为 "interrupted is the one TurnEndReason no loop emits"），保留这个分支只会误伤正常运行中的会话。`aborted` 与 `error` 仍然映射为已停止。
- **看板里已标记会话的标题长期显示「未命名」**：刷新时把上百条冷标题一次性交给读取器，四秒预算下必然中止，而中止异常又被空 `catch` 吞掉，于是每一轮都拿不到标题。现在按「已标记会话优先、未标记候选靠后」分两批读取，后台批次预算放宽到十五秒，并对确认没有标题的会话记五分钟负缓存，避免每轮重复读取同一批空结果。

### 语义调整

- 兜底层把「回合正常结束且没有子代理在运行」映射为「待反馈」，不再映射为「等待回复」。这个状态描述的是「结果已经交付，等用户回话」，用「待反馈」更准确。旧的 `fallback-awaiting` 取值保留在枚举里，只为让已经写入的旧记录继续可读，不再产生新值。
- `set_session_status` 的工具说明补全为五节：何时使用、何时不使用、不要用它做什么、调用方式、示例，并明确写出「交付结果后等用户反馈就标待反馈」。

### 验证

- `pnpm run typecheck`、`pnpm run build` 退出码 0；189 项测试 / 43 个套件全部通过（1.3.1-rc.1 为 156 项 / 37 个套件）。
- 新增测试覆盖：观察层事件映射、观察过期判定、重复观察去重、缺少观察字段的旧标记行仍可解析、带完整观察字段的行可解析、兜底层规则与其写入守卫、`interrupted` 不产生标记。
- 设置页配置标签页的九个键逐项核对：类型不对或缺失时回退到宿主同样的默认常量；`autoInfer` 与 `autoExpireMs` 在宿主里没有默认值，未上报时显示长划线。
## [1.3.1-rc.1] - 2026-11-24

### 修复

- **看板在大规模会话目录下一直卡在「加载中」，随后报「加载失败，请重试」**：`#handleOverview` 原来在请求里串行读两批冷会话标题（已标记会话一批、未标记候选一批），每批各自有 4 秒截止时间，两批叠加 8 秒正好触发客户端 8 秒中止。本机 833 个会话文件、140 条标记时必然超时；dev4090 只有 11 个会话，所以此前验收没有暴露。
- 请求路径现在不做任何外部读取：后台刷新（单飞合并）负责把标题、会话列表、标记头读进内存缓存，请求最多等待刷新 2 秒，然后直接用缓存拼装响应。冷启动的第一次请求先返回分组与计数，标题在随后几秒内补齐。
- 后台刷新每次最多读取 24 条尚未缓存的冷标题（`COLD_TITLE_READ_LIMIT`），其余留给下一次刷新，避免一次刷新把上百份会话文档全部解码。
- 标题缓存有效期从 10 秒放宽到 60 秒（`TITLE_CACHE_TTL_MS`），减少重复的整文档读取。
- `readTitleSnapshots` 现在会收到 `AbortSignal`，超时后底层读取真正停止，而不是只停止等待。
- 服务启动时立即触发一次后台刷新，打开设置页时缓存通常已经预热。

### 依据

- 上游讨论 [deepseek-harness#8631](https://github.com/deepseek-ai/deepseek-harness/discussions/8631)：`listSessions`、授权与 `readSession` 都串行遍历整个会话目录，每次调用约 2300 个事件循环轮次，没有并发也没有缓存；事件循环每轮慢 10 毫秒就会让一次调用拖到 23 秒。
- 上游讨论 [deepseek-harness#5961](https://github.com/deepseek-ai/deepseek-harness/discussions/5961)：归档会话在磁盘上仍会被完整扫描，归档只影响客户端显示。
- 本机实测（`.drafts/measure-session-scan.mjs`）：852 个会话文件的目录扫描本身只要 121 毫秒，所以瓶颈在读整份会话文档取标题，不在列目录。

### 验证

- `pnpm run test` 156 项测试 / 37 个套件全部通过。
- 新增 `tests/overview-merge.test.mjs` 三项回归：标记与未标记的冷标题合并成一次读取；标题与会话列表都挂住时请求 2005 毫秒返回（原来 8 秒以上）；缓存预热后再次请求 1.9 毫秒返回。

# Changelog

本文件记录 `dsh-session-status-marker` 的对外可见变更。格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

## [1.3.0] - 2026-11-24

正式版本（用户 2026-11-24 在 DSH 0.2.3-alpha.2 上验收通过后转正；1.3.0-rc.6 是同一份代码的预版本）。这一版修复「把 DeepSeek Harness 从 0.2.2-rc.5 升级到 0.2.3-alpha.2 之后，侧栏状态徽标、悬停卡、设置页看板整块消失、`set_session_status` 工具也消失」的问题。排查确认磁盘上的标记文件一个都没丢，根因是宿主与插件各有一处不兼容，两处都要修。

### 修复

- **兼容范围漏掉 0.2.3 预发布线**：`engines.dsh` 原为 `>=0.2.2-rc.1 <0.3.0`。按 npm 语义化版本的预发布匹配规则，带预发布标记的版本只有在范围里存在「同一 major.minor.patch 且自身也带预发布标记」的比较器时才会匹配，因此 `0.2.3-alpha.2` 不满足该范围，DSH 在配置文件启动阶段就把插件判为不兼容、拒绝激活。现在把 0.2.3、0.2.4、0.2.5 三条修正线的预发布比较器都显式列进范围，`0.2.3-alpha.*` 与 `0.2.3-rc.*` 可以正常加载，`0.3.0` 及其预发布仍然被排除。
- **宿主服务名与 0.2.3 官方服务冲突**：0.2.3 起 DSH 自带 `@deepseek-ai/dsh-client-ui-session-status`，它的宿主服务在同一个上下文里也注册了名为 `sessionStatus` 的服务（`super(ctx, 'sessionStatus')`）。本插件的服务原先也注册 `sessionStatus`，cordis 对同一上下文里的同名服务直接抛 `service "sessionStatus" has been registered` 拒绝激活，于是即使兼容范围修好了、插件依然起不来。把本插件服务名改为 `sessionStatusMarker`，与官方服务不再重名；对外暴露的宿主路由、工具名、客户端全局变量与配置键不变。

### 验证

在真实 0.2.3-alpha.2 实例（隔离 `DSH_HOME` + 非桌面 profile）上按「`plugin remove` → `allow-version` → `add`」全新安装 `1.3.0-rc.6`：安装不再报不兼容，启动日志不再出现 `1 entry did not activate` 或 `service "sessionStatus" has been registered`，服务、路由与工具正常挂载。

### 测试

`typecheck`、`build` 退出码 0，`153` 项测试、`35` 个套件全部通过（新增 1 项服务名冲突回归）。版本矩阵用 `semver.satisfies` 逐条核对：`0.2.2-rc.1`、`0.2.2`、`0.2.3-alpha.2`、`0.2.3-rc.1`、`0.2.3`、`0.2.4-alpha.1` 为真，`0.2.1`、`0.3.0-alpha.1`、`0.3.0`、`1.0.0` 为假。

## [1.3.0-rc.5] - 2026-11-23

预版本（按发布政策，正式版本需用户实际前端验收通过后再发布）。这一版针对大会话量宿主下看板一直卡在「加载中」的问题做性能与健壮性处理：宿主侧把三次互不依赖的可选服务读取并行化、给全量会话清单加单飞合并与 10 秒带抖动的缓存，未标记区块复用同一份快照；客户端侧把轮询加上失败退避、抖动与未变化短路。

### 变更

- **宿主侧 `overview` 路由提速**：`#handleOverview` 原先串行等待「已持久化会话头 → 冷会话标题 → 会话清单」三段，最坏耗时相加；现改为请求开始时并行启动，最坏路径收敛到单段耗时。全量 `listSessions()` 走单飞合并：并发请求共享同一次扫描，扫描在途时新请求不再触发第二次扫描；扫描结果缓存 10 秒（过期点带 0–2 秒随机抖动，避免重启后所有轮询同刻重扫），缓存失败保留上一份快照并按 TTL 节流重试。未标记区块不再自行重扫，直接消费共享快照。
- **`overview` 支持条件刷新**：响应带 16 字符 `revision`（对载荷做两轮 FNV-1a 摘要，不引入 `node:crypto`）；客户端携带 `?since=<revision>` 请求，内容未变时宿主只回 `unchanged: true` 与刷新间隔，客户端跳过重绘。
- **客户端轮询健壮化**：`StatusOverview` 保留在途标志与可见性暂停；连续失败时按 Full Jitter 指数退避（`random(0, min(60s, interval × 2^失败次数))`），成功后恢复常规间隔；首次轮询带随机初始偏移，每拍间隔带 ±25% 抖动；`fetchOverview` 保留 8 秒 `AbortController` 超时与绝对路径。
- **宿主侧兜底**：`listSessions` / `readTitleSnapshots` / `sessionPersistence.list()` 三处外部读取均包 4 秒 `Promise.race` 截止时间（`OVERVIEW_SERVICE_TIMEOUT_MS`），任一可选服务挂住时路由降级返回 200 而不是永久挂起；`listSessions` 收到服务生命期的共享 `AbortSignal`，该信号不被单请求截止时间取消。
- **标题缓存上限**：冷会话标题缓存加 4096 条上限，先清过期条目再按插入序淘汰，避免长期运行下的缓慢增长。

### 测试

新增 `tests/overview-perf.test.mjs`（单飞合并调用次数、TTL 内不重扫、失败保陈旧、卡死服务 4 秒降级、`since` 未变化往返、未标记区块消费共享快照）与 `tests/overview-client.test.mjs`（退避上限、抖动边界、未变化短路）；`tests/expect.mjs` 测试垫片补齐 `toBeLessThan` / `toBeUndefined` / `toBeTruthy`。全量 `153` 项测试、`35` 个套件全部通过，`typecheck`、`build` 退出码 0。

## [1.3.0-rc.4] - 2026-11-23

预版本（按发布政策，正式版本需用户实际前端验收通过后再发布）。这一版修掉用户反馈的四个缺陷，并把备注编辑的卡片锁抽成可复用 hook。

### 修复

- **「已复制」跨会话复发**：复制守卫原先是每个 slot 各自注册/注销一对 document 捕获监听，任一 slot 卸载（切换会话时宿主关闭上一张分组卡）会把共享监听一起摘掉，新卡因此漏防。改为模块级引用计数的单一共享监听对，首个挂载安装、最后一个卸载才移除；并用 `useLayoutEffect` 消除绘制间隙。判定宿主卡时从事件目标向上遍历，要求祖先既匹配卡片类名又包含 `[data-status-slot]`，避免 `closest()` 命中无 slot 的内层元素。
- **编辑备注时焦点漂移、浮窗消失**：新增可复用 hook `useCardEditLock`，编辑期间拦截指向其他会话行的 `pointerover`（宿主分组卡据此换卡），并每 120ms 在归属行重放一次 `pointerover` 续上宿主关闭计时。备注输入框改用 `ref.focus({ preventScroll: true })` 取代 `autoFocus`，避免浏览器滚动使宿主 wrapper 落到 `[inert]/[hidden]` 祖先下触发 `place()` 关闭卡片。无归属行（菜单项等）时 hook 空操作。
- **看板卡在「加载中」**：`fetchOverview` 改用绝对路径 `/api/session-status-marker.overview`（设置页子路由下相对路径拼出的地址不对，会得到 404），加 8 秒 `AbortController` 超时；`StatusOverview.load` 加在途标志，避免上一次请求未返回时每 2 秒堆积新请求。超时后进入错误态并保留重试，不再无限转圈。

### 复用

- 备注编辑锁 `useCardEditLock` 独立成 `src/client/cardLock.ts`，供所有可编辑备注的悬停面共用；`copyGuard` 的向上遍历与引用计数同样收敛到一处。二者均加入浏览器 bundle。

### 测试

新增 `tests/fix-regression.test.mjs` 9 项契约测试；全量 `139` 项测试、`32` 个套件全部通过，`typecheck`、`build` 退出码均为 0。

## [1.3.0-rc.3] - 2026-11-20

预版本（按发布政策，正式版本需用户实际前端验收通过后再发布）。这一版修掉 rc.2 在真实页面上暴露的两个缺陷：看板条目标题全部显示「未命名会话」、未标记会话区块计数为 0。

### 修复

- **可选服务读取方式错误**：rc.2 直接读 `this.ctx.sessionQuery` / `this.ctx.sessionPersistence` / `this.ctx.sessionProjectionCache`，而 cordis 的 context 代理只暴露 `static inject` 里声明过的服务，未声明的属性读到的是 `undefined` 且不抛错，于是冷会话标题与未标记候选三路全空。改为经 `ctx.reflect.get(name)` 取（官方 JSDoc 写明「Read a service from the store without the inject requirement」），并统一收敛到私有方法 `#optionalService`，取值失败返回 `undefined`。
- 修复后看板已标记条目的标题能命中内存会话标题、session-query 投影、session-projection-cache 投影三条来源；未标记区块恢复候选。

### 变更

- 三条来源都不命中的条目保持 `null` 标题（这些会话本身没有标题投影，属数据事实），界面按「未命名会话」呈现。

### 测试

`130` 项测试、`30` 个套件全部通过（`overview` 的假上下文改为同时挂 `reflect.get` 与 `get`）。

### 发布

- `2026-11-23` 发布到 npm（`--tag rc`）：`dist-tags` 为 `rc=1.3.0-rc.3`、`latest` 保持 `1.2.3`。registry 上的包含 `68` 个文件、解包 `357,986` B、shasum `b7377f3497847747007025dc79c63314f54ca26d`、integrity `sha512-Cq4ds/fGJZjj27AZpnwP43iuOcP1QMPyJyj8I/4X0asd7laSsdzPqIWP7v4B4szCRU053lYEWAE50RSmREn1GQ==`。
- 产物核对：从 registry 取回 tgz 与 HEAD `fec529b` 的 `pnpm pack` 产物逐文件比对，`68` 个文件全部一致；唯一差异是 `pnpm pack` 会重写 `package.json`（去掉 `prepare` 脚本、把 `license` 上移），registry 里的 `package.json` 与仓库 HEAD 字节相同，所以发布内容等于 HEAD。
- GitHub Release `v1.3.0-rc.3`（prerelease，id `452492332`）保持原样。`1.3.0` 正式版待用户实际前端验收通过后发布。
## [1.3.0-rc.2] - 2026-11-20

预版本（按发布政策，正式版本需用户实际前端验收通过后再发布）。这一版修掉 rc.1 在真实页面上暴露的三处问题，并把「未标记会话」的数据来源扩到多路。

### 修复

- **看板 `overview` 路由返回 400**：rc.1 只从可选的 session-query 引擎取未标记会话，宿主套餐没提供该引擎时会抛错，整个看板显示「加载失败，请重试」。现在冷会话标题与未标记区块各自独立降级（失败就是空 Map / 空列表），并把候选来源扩为三路：内存里已加载的会话、磁盘上的会话头（可选 `ctx.sessionPersistence.list()`）、跨语料清单（可选 `sessionQuery.listSessions()`），任一路可用就能显示。
- **悬停卡缺「编辑备注」入口**：rc.1 只有行内菜单面板能编辑备注。现在悬停卡在「清除」旁边给出「编辑备注」，点开是内联输入框（Enter 保存 / Escape 取消），保存后写回同一条标记。
- **切换状态会清空备注**：悬停卡点状态格原来固定传 `note: null`，导致已有备注被覆盖为空。现在悬停卡与行内/菜单面板都沿用当前备注（`previous?.note ?? null`），换状态不改备注。

### 变更

- 看板已标记条目的标题解析顺序改为：内存会话标题 → session-query 投影 → session-projection-cache 投影；三条都不命中才显示「未命名会话」。
- 更稳健的入参校验：未标记候选会丢弃没有字符串 `header.id` 的畸形记录，不再因为一条脏记录拖垮整个板块。

### 测试

`130` 项测试、`30` 个套件全部通过（新增 `overview` 的四类降级与多源用例 3 例、悬停卡备注编辑 3 例、备注保持 1 例）。

## [1.3.0-rc.1] - 2026-11-20

预版本（按发布政策，正式版本需用户实际前端验收通过后再发布）。这一轮按用户的「样式优化 / 文档优化 / 性能优化 / 逻辑优化 / 版本计划」五类需求推进。

### 新增

- **手动编辑备注**：悬停卡与行内入口的状态面板新增「编辑备注」，可以写、改、清空一段备注（上限 `DEFAULT_MAX_NOTE_LENGTH` 200 字），保存后写入同一条标记。
- **智能体标记来源**：标记来源从 `manual | auto` 扩为 `manual | agent | auto`。模型通过 `set_session_status` 工具写入的标记记为 `agent`，悬停卡摘要显示「智能体标记：…」，与用户手点的「手动标记」区分；自动推断仍只在没有显式标记时生效。
- **看板列出未标记会话**：`GET /api/session-status-marker.overview` 新增 `unmarked` 字段（总数 + 最多 20 条最新未标记会话），设置页 `Session status` 分区末尾显示「未标记会话 N」，可以直接看到还没分类的会话。
- **看板补全冷会话标题**：被标记的会话如果已经不在内存里，改用 Host 的 session-query 引擎读取投影标题，不再一律显示「未命名会话」。

### 变更

- **对勾改绿色、反馈改紫色**：`done` 使用 `--dsw-alias-state-success-primary`（与官方 `data-state="done"` 一致），`feedback` 改用原本给完成态预留的紫色 `--dsw-alias-state-done-primary`；`feedback` 的提示文案改为「待反馈」。
- **悬停卡不再整卡显示手型指针**：整卡 `cursor` 改为 `default`，只有状态格与按钮是 `pointer`，不再让人误以为整张卡可以点击。
- **点击状态格即时反馈**：写入之前先做本地乐观更新，格子与徽标在点击当帧就高亮，Host 响应到达后覆盖；写入失败会回滚到点击前的标记。
- **性能**：`list` 路由的 `revision` 从整份快照文本改成 16 位摘要（浏览器回传的 `?since=` 从约 11,327 字符降到个位数量级）；`since` 命中时「未变化」响应不再重复回传 revision；`overview` 单次约 18 ms 的无缓存读取仍属已知开销，按调研结论暂不加缓存。
- **README 八状态图例**：补上图标的颜色语义说明（完成态绿色、反馈紫色、警告琥珀、错误红色、进行中与待办主题蓝）。

### 测试

`122` 项测试、`28` 个套件全部通过（新增备注编辑 5 例、`overview` 未标记会话与冷标题补全 3 例）。

## [1.2.3] - 2026-11-20

正式版本，内容等于 `1.2.3-rc.2`。用户在 2026-11-20 于真实桌面端完成前端验收并确认「这个版本验收通过」，按发布政策（正式版本必须在用户实际验收通过之后发布）从预版本转为正式版。

### 变更（相对 1.2.2）

- **删除行内自建浮层，行内图标只负责打开宿主悬停卡**：会话行右侧 24×24 状态图标不再拥有自己的面板，点击它让宿主悬停卡出现，一条会话行上只有一个浮层。原因与实现见 `1.2.3-rc.2` 段落。
- **悬停卡空白点击不再复制会话标题**：`src/client/copyGuard.ts` 在 `document` 上以 capture 阶段拦截「含插件槽位的悬停卡」上、槽位外、非交互元素的 `click` 与 Enter/Space，官方整卡复制处理不再执行；按钮、输入框、链接与文本选择不受影响。见 `1.2.3-rc.1` 段落。
- **插件元数据补齐 8 种语言**：`locale/{zh,ja,es,fr,de,ru,pt}.json` 提供 `meta.title` / `meta.description`，官方「插件」页在对应语言界面显示本地化名称与描述。
- **新增发布与协作规范**：`docs/release-process.md`、`CONTRIBUTING.md`、`docs/research/10-release-and-versioning.md`、`docs/research/11-agent-team-practices.md`；`AGENTS.md` 增搜索规范与智能体团队原子化拆解规范。

### 验证

- 111 项测试全绿（27 套件），`pnpm run typecheck` 与 `pnpm run build` 通过。
- 用户桌面端（DSH 0.2.2-rc.3）实际验收通过：单一浮层、点行内图标打开右侧悬停卡、卡片空白处点击不再出现「已复制」。
- dev4090 真实页面复核记录见 `docs/acceptance-and-regression.md` §3.20、§3.21。

### 已知限制

- 第三方插件市场 `dshmarket` 的已装列表描述只读包 `package.json` 的字符串 `description`，不读 `locale/*.json`，仓库内无法改变那一页的显示语言。官方「插件」页读包内 locale 元数据，8 种语言在那里生效。

## [1.2.3-rc.2] - 2026-11-20

针对用户 2026-11-20 反馈的「点击行内图标后还是会出现下面一排，这一排要删掉，点击图标应该出现右侧浮窗」发布预版本（按发布政策，正式版本需用户实际验收后发布）。

### 变更

- **删除行内自建浮层，行内图标只负责打开宿主悬停卡**：会话行右侧那个 24×24 状态图标不再拥有自己的面板，点击它改为让宿主悬停卡出现，一条行上只有一个浮层。
  - 原因一：宿主在 `@media (hover: none)` 下把我们的行内插槽隐藏（`Rows.module.css:340-359` 的 `.rowQuickActions > [data-slot] > :not(.pinnedAction)`，而 `pinnedAction` 是宿主内部哈希类，插件拿不到），触屏本来就看不到这个图标，1.2.2 的行内面板实际只在桌面出现、与悬停卡重复。触屏入口仍然是会话菜单里的「设置状态」。
  - 原因二：官方 `HoverCard` 没有受控 open 属性，但卡根元素监听 `onPointerEnter`（`HoverCard.tsx:326-336`），React 由原生 `pointerover` 合成该事件。所以点击时向所在行派发一个 `pointerover`（`pointerType: 'mouse'`、`bubbles`/`cancelable`/`composed`、`pointerId: 1`、`isPrimary: true`、`relatedTarget: null`）即可让宿主自己打开卡片。
  - 实现：`src/client/RowAction.tsx` 的 `useRowCardTrigger()` 在 `document` 上以 capture 阶段注册 `pointerdown` 与 `click`，命中 `[data-status-action]` 时 `stopPropagation()`，`click` 时调 `openRowCard()` 派发 `pointerover`。必须绑在 `document`：React 合成事件监听在根容器元素上，绑在按钮自身拦不住宿主的 `onPointerDownCapture`/`onClickCapture`（卡片已开时会被关掉）与整卡复制。`src/client/action.module.css` 删除 `.popover` 整段样式，展开时的图标配色只保留 `:hover`。
- **新增发布与协作规范文档**：`docs/release-process.md`（语义化版本、`-rc.N` 递增、dist-tag 策略、GitHub Release、标签、CHANGELOG、分支与发布检查、发布门槛、回退与弃用）、`CONTRIBUTING.md`（环境、命令、代码风格、提交规范、合并请求评审、智能体协作要求、禁止事项），以及两份调研 `docs/research/10-release-and-versioning.md`、`docs/research/11-agent-team-practices.md`。
- **AGENTS.md 增两条规范**：Standing Order 1 增「搜索时把问题拆成原子化关键词再检索（`research` 除外），避开内容农场与云厂商营销站」；新增 Standing Order 8「智能体团队原子化拆解」，规定派发单必写输入、产出、验收判据、写入范围白名单、时间预算五项，共享文件由主会话独占，子代理完成后主会话必须逐条复核并自己跑测试，产物 10 分钟无改动先询问、30 分钟无改动中断接手。

### 验证

- 111 项测试全绿（27 套件）。
- dev4090（DSH 0.2.2-rc.3）真实页面复核（CDP）：点击行内图标后 822ms 悬停卡打开（822ms 是宿主自己的 800ms 停留计时，与鼠标悬停同一延迟）、`popover: 0` 只有一个浮层、`copied: false`、再点一次图标卡片不会被关掉、点卡片标题与卡底空白均 `copied: false`。截图 `.drafts/shots/v123rc2-row.png`。

### 发布

- GitHub Release v1.2.3-rc.2（prerelease 标记）附 tgz（82,987 B），发布页 https://github.com/sterraMind/dsh-session-status-marker/releases/tag/v1.2.3-rc.2 ，资源 `dsh-session-status-marker-1.2.3-rc.2.tgz` 已上传（82,987 B）。
- npm 以 `--tag rc` 发布 `1.2.3-rc.2`（67 个文件，shasum `623d7996ba65ac925aba67194ebecdf419d9ab0b`）；发布后直连 registry 核对 `latest: 1.2.2`、`rc: 1.2.3-rc.2`，`latest` 未变动，tarball 返回 200。

### 已知限制

- 第三方插件市场 `dshmarket` 的已装列表描述只读包 `package.json` 的字符串 `description`，不读 `locale/*.json`，仓库内无法改变那一页的显示语言。官方「插件」页读包内 locale 元数据，我们的 8 种语言文件在那里生效。

## [1.2.3-rc.1] - 2026-11-20

针对用户 2026-11-20 反馈的三个问题发布预版本（按发布政策：正式版本需用户实际验收后发布，此前只能发预版本）。

### 修复

- **悬停卡空白点击不再复制标题**：官方 HoverCard 把整张卡注册成 `role="button"` 并在卡级 `onClick`（`HoverCard.tsx:293-303`）与 Enter/Space `onKeyDown`（`:304-310`）里复制会话标题，此前 1.0.2 的 `stopPropagation` 只覆盖插件槽位内部，点击卡的标题、路径、时间等空白区域仍会触发「已复制」替换整卡。新增 `src/client/copyGuard.ts`：在 `document` 上以 capture 阶段监听 `click` 与 `keydown`（React 合成事件绑在根容器元素上，`document` 是其祖先，原生 capture 先于 React 分发），只拦截「含插件槽位的悬停卡」上、槽位外、非交互元素的点击与 Enter/Space，`stopPropagation` 后事件不再到达 React 根容器，官方复制处理不执行；按钮、输入框、链接等交互元素与文本选择不受影响，不调用 `preventDefault`。
- **行内浮窗与悬停卡只留一个**：`RowAction` 用 `MutationObserver` 监听悬停槽位挂载（悬停卡打开时宿主才挂载 `sidebar.session.row.hover` 槽位，`contract/slots.ts:160-163`），悬停卡可见时行内面板自动收起、点击行内图标不再开第二个浮层；悬停卡关闭后行内面板恢复。
- **插件市场元数据补齐 8 种语言**：新增 `locale/{zh,ja,es,fr,de,ru,pt}.json`（`meta.title`/`meta.description`），插件市场与插件页在对应语言界面显示本地化名称与描述（此前只有英文）。

### 验证

- 111 项测试全绿（27 套件，新增 `tests/copy-guard.test.mjs` 9 例）。
- dev4090（DSH 0.2.2-rc.3）真实页面复核（CDP）：浅色主题悬停卡空白点击（标题行、卡底部）不出现「已复制」、卡保持打开；选中文本后点击不复制且选区保留（「标记会话为完成」）；深色主题悬停卡整卡 `rgb(44,44,46)`、标题 `rgb(249,250,251)`、空白点击同样不复制；悬停卡打开时点行内图标不开第二个浮层（popover=1 且为悬停卡前已开的面板收起后重开路径）；行内面板 214×110、8 格、摘要「Manual: Blocked」、备注「Note: 需要等待上游接口确认后再继续」、清除齐全。截图 `.drafts/shots/v123-card-guard.png`、`v123-panel-light.png`、`v123-dark-card.png`。

### 发布

- GitHub Release v1.2.3-rc.1（prerelease 标记）附 tgz（81,880 B）；npm 以 `--tag rc` 发布 `1.2.3-rc.1`，`latest` 保持 1.2.2 不动。npm 对预发布版本强制要求显式 `--tag`（不带 `--tag` 直接报错退出），这是对 1.2.2 发布流程的补充认知。

## [1.2.2] - 2026-11-20

修复用户在 1.2.1 上反馈的四个交互问题：行内入口是文字按钮而非图标、点开后是行内展开一排按钮而非浮窗、面板里看不到备注、点击仍会触发整卡复制。

### 修复

- **行内入口改图标按钮**：`RowAction` 的触发按钮从 22×18 的「状态」文字按钮改为官方 iconButton 规格（24×24、`margin:-4px`、无边框、`--dsw-radius-xs`），内容是随当前状态变化的状态图标（未标记时显示清单图标），不再有文字（`Rows.module.css:453-470` 的官方按钮规格）。
- **行内面板改浮窗**：点开后的面板从行内下方展开的一排格子改为卡片式浮窗（214px 宽、`--dsw-alias-bg-layer-2` 表面、`--dsw-radius-lg` 圆角、大阴影），与悬停卡同构。
- **浮窗补备注与清除**：`StatusPicker` 新增 `showSummary`，渲染与悬停卡一致的摘要行（`hover.loading`/`hover.empty`/`hover.auto`/`hover.manual`）、备注行（`hover.note`，截断 64 字符）与「清除」按钮；触屏设备（悬停卡不可达，`HoverCard.tsx:326-327` 忽略 touch 指针）由此也能看到备注并清除标记。新增 `clearSessionStatus` 导出。
- **菜单项补图标与官方字号**：`MenuStatusItem` 的「设置状态」入口补 14px 前置图标（随当前状态变化），按钮规格对齐官方菜单 `.item`（`min-height:34px`、`padding:6px 8px`、`gap:6px`、13px/20px 字号），图标颜色用 `--dsw-alias-menu-icon`。
- **插件页图标改填充渐变**：`icon.svg` 从 16px `currentColor` 空心勾改为 36×36 填充渐变（蓝紫渐变圆角方块 + 白色勾），浅色背景下不再显示为黑色勾；对齐官方 `auto-review`/`badge-skill-bundle` 的图标范式。

### 验证

- 102 项测试全绿（25 套件，新增 `tests/touch-icon.test.mjs` 6 例）。
- dev4090（DSH 0.2.2-rc.3）真实页面复核：触发按钮 24×24/16px svg/无文字；浮窗 214×91、8 格单行、白底圆角阴影；摘要行「Manual: Done/Blocked」、备注行「Note: 需要等待上游接口确认后再继续」、清除按钮齐全；浅色与深色主题表面/文字/状态色均随主题切换；点面板文本区与状态格均不触发整卡复制；触屏模拟（hover:none）下面板可达；点击状态格写入成功且面板收起。
- 「已复制」回归的桌面端个案：v1.2.1 的 `HoverCard.tsx` guard 代码与 1.2.2 相同（`git show v1.2.1:src/client/HoverCard.tsx` 核对），复发根因是桌面端激活层未更新（旧 client.js 残留），不是 1.2.1 代码缺陷；重装后已消失。

## [1.2.1] - 2026-11-19

修复 DSH 预发布版（0.2.2-rc.x）无法从插件市场安装 1.2.0 的问题。

> **状态说明（2026-11-20 更新）**：代码经 dev4090（DSH 0.2.2-rc.3，与用户桌面同版本）CLI 安装后 CDP 全流程验收通过，功能完好。用户桌面报「图标全无、点击出现已复制」的根因在桌面端安装状态而非本包：desktop profile 的 bundles 与配置层均无插件条目但 node_modules 残留依赖（孤儿安装）。用户桌面清理残留重装后运行正常（2026-11-20 确认），两个版本的 deprecated 标记已解除，`latest` dist-tag 恢复指向 1.2.1，GitHub Release v1.2.0/v1.2.1 已恢复正式版状态并移除故障说明。

### 修复

- **`engines.dsh` 下限恢复为 `>=0.2.2-rc.1 <0.3.0`**：npm 语义化版本规则中，预发布标签（如 `0.2.2-rc.3`）排在正式版 `0.2.2` 之前，而 `>=0.2.2` 这种不带预发布标志的范围永远匹配不到预发布版本——DSH 0.2.2-rc.3 的插件市场因此拒绝安装 1.2.0（提示「与 DSH 0.2.2-rc.3 不兼容」）。1.2.0 的全部功能（`row.action` / `menu.item` / trailing 槽位）依赖的是 0.2.2-rc.1 引入的槽位体系，下限回到 `0.2.2-rc.1` 语义完全等价，同时覆盖所有 0.2.2-rc.x 与正式版。已安装 1.2.0 且运行正常的用户无需升级；运行在 0.2.2 正式版及以上、或 rc.1 至 rc.5 任意预发布版的用户均可直接安装。

### 发布

- 测试与 1.2.0 相同（95 项 / 23 套件全绿）；`engines.dsh` 变更是唯一的包元数据改动。
- **rc.3 桌面端故障调查与处置**：npm `unpublish` 对 granular token 一律 E403，改用 `npm deprecate` 标记 1.2.0/1.2.1（文案说明桌面端激活层问题与恢复路径）；`npm dist-tag add ... latest` 把 latest 回指 1.1.6；GitHub Release v1.2.0/v1.2.1 补故障说明并标记 prerelease。另发现 rc.3 的 CLI `dsh plugin add` 在依赖已存在（Already up to date）时不写 bundles，必须先 `plugin remove` 再 `plugin add` 走全新安装路径。

## [1.2.0] - 2026-11-19

新增不依赖悬停的状态入口、行操作顺序可配置，悬停卡默认直接展示八格状态选择，条件刷新减少无变化的重绘，并修复若干对比度与主题跟随问题。

### 新增

- **会话行行内状态按钮（触屏/键盘入口）**：新 slot `sidebar.workspaces.session.row.action`（id `session-status-row-action`），悬停行时显示行内状态选择按钮；同一状态选择器同时以 `sidebar.workspaces.session.menu.item`（id `session-status-menu-item`）贡献到行菜单，覆盖触屏与键盘场景（官方 `row.action` 在 `hover: none` 下隐藏）。两个入口此前在 1.1.x 列为「不依赖悬停的入口」未完成项。
- **行操作顺序可配置**：Host 配置新增 `rowActionOrder` 与 `menuItemOrder`（`z.natural()`，默认 300，排在官方 archive=100 / pin=200 之后），`cordis.patch.yml` 同步写入。Host 通过 `webserver/index-inject` 以全局 `__DSH_SESSION_MARKER_CONFIG__` 下发（动态加载的 client row 没有逐条配置通道，这是官方 index-inject 模式），client 在 `apply` 时读取，缺失或非法值回退默认 300。
- **条件列表刷新**：`GET /api/session-status-marker.list` 支持 `?since=<revision>`。服务端按行内容计算 revision，无变化时返回 `{marks: [], revision, unchanged: true}`，浏览器跳过重绘；变化或首次读取返回全量并带 `unchanged: false`。客户端保留 2 秒轮询兜底，仅在无变化时跳过分发；标签页重新可见、以及首次订阅且本地无缓存时会强制一次全量读取。减少无变化时的组件重绘与网络负载。
- **悬停卡默认展示八格**：已标记会话的悬停卡默认直接展示八个状态图标（此前需要先点「修改状态」展开），当前状态高亮，已标记时保留「清除」按钮；未标记会话行为不变（八格始终可见）。

### 变更

- **`awaiting-answer` 对比度**：状态色从 `--dsw-alias-state-idle-primary` 改为 `--dsw-alias-label-secondary`。实测旧值仅 1.48:1（浅色）/ 1.87:1（深色），均低于 WCAG 图形对象 3:1 门槛；新值 5.80:1（浅色）/ 9.25:1（深色），两主题均达标。
- **`set_session_status` 工具描述重写**：按 WHEN TO USE / WHEN NOT TO USE / DO NOT USE FOR / USAGE / EXAMPLES 重写，明确「模型正常结束会话不应自动标记为 done」「已有手动标记时不覆盖」，减少模型误调用与漏调用。
- **`engines.dsh` 提升为 `>=0.2.2 <0.3.0`**：`row.action` / `menu.item` 槽位与侧栏行尾徽标（`sidebar.session.row.trailing`）均要求 0.2.2-rc.1 起引入的槽位体系，下限从 `0.2.2-rc.1` 提到稳定版 `0.2.2`。

### 修复

- **悬停卡整卡主题接管加固**：新版 DSH 构建的悬停卡底色改用 `--dsw-alias-hovercard-bg`（固定深底别名）绘制，旧版用 `--dsw-hovercard-bg`。1.1.2 起只覆盖了后者，在较新构建上整卡主题接管失效。现在 `[class*='card']:has([data-status-slot])` 同时覆盖两个变量指向 `--dsw-alias-bg-layer-2`，两个构建都跟随主题。

### 发布

- 95 项测试 / 23 套件全绿（目录形式另计入 4 个 `.test.ts` 薄壳，报告 99/23）；`pnpm pack` → `dsh-session-status-marker-1.2.0.tgz`（70,350 B）。

## [1.1.6] - 2026-11-19

按官方发布包的依赖声明规范重写 `package.json` 的依赖字段：运行时与宿主共享的依赖放 `peerDependencies`，第三方运行时依赖放 `dependencies`，开发期只保留类型检查与构建实际需要的包。

### 变更

- **`peerDependencies` 用区间而非精确版本**：此前写死 `0.2.2-rc.1`，DSH 更新到 rc.2 或 rc.3 就会被版本检查拒装。现在每个宿主共享的包（`@deepseek-ai/cordis`、`dsh-client-connection`、`dsh-client-locale`、`dsh-client-ui-renderer`、`dsh-client-ui-slots`、`dsh-client-ui-workspace`、`dsh-session`、`dsh-storage-domain`、`dsh-tools`）用 `>=0.2.2-rc.1 <0.3.0`，与 `engines.dsh` 范围一致；`@deepseek-ai/schemastery` 保持 `^3.19.0`。
- **新增 `dependencies`**：`zod 4.4.3` 与 `@deepseek-ai/schemastery ~3.19.0` 是插件自身运行时必须拿到的独立包，按官方范式（`docs/user/develop/basic/publish.md:105`）从 `devDependencies` 移到 `dependencies`，不再依赖宿主提供。
- **`devDependencies` 只留开发实际需要**：删除 `cosmokit`、`dsh-agent`、`dsh-brand`、`dsh-client-ui-primitives`、`dsh-llm`、`dsh-scope`、`dsh-system-prompt`、`dsh-user-approval`、`dsh-util-values`、`esbuild`、`@esbuild/win32-x64`、`react-dom`、`@types/react-dom`、`vitest` 共 14 个源码里没有引用的包（测试实际走 `node --test`，构建走 TypeScript compiler API）。保留类型检查与构建所需的镜像依赖。
- 行为与产物不变，73 项测试全部通过。

## [1.1.5] - 2026-11-18

修两个问题：README 的预览图没展示核心功能，以及 1.1.2 把 DSH 版本下限放宽到了核心功能不可用的版本。

### 修复

- **恢复 DSH 版本下限为 `>=0.2.2-rc.1`**：1.1.2 曾把下限放宽到 `>=0.2.0-rc.2`，理由是 dev4090 上的验收通过。但侧栏标题旁的状态图标挂在 `sidebar.session.row.trailing` 槽位上，而这个槽位是 `@deepseek-ai/dsh-client-ui-workspace` 0.2.2-rc.1 才加入的：逐个下载 npm 上的 tarball 检查，`0.2.0-rc.2`、`0.2.1-rc.1`、`0.2.1-rc.2`、`0.2.1-rc.3` 都没有这个槽位名，`0.2.2-rc.1` 起才有。也就是说在 0.2.0-rc.2 上插件只能显示悬停卡里的状态格子，侧栏图标不会渲染。当时的「验收通过」只覆盖了悬停卡，没有覆盖侧栏图标，结论下早了。
- **README 增加侧栏图标的预览图**：新增 `docs/images/sidebar-badge.png`，展示侧栏会话标题后面的状态图标（完成是紫色对勾、待办是蓝色清单）。原来的两张图都是悬停卡展开状态，看不到核心功能。开头改成「侧栏每个会话标题后面显示一个状态图标」，先给图标图，再给悬停卡图。
- README 的版本要求改成「`0.2.2-rc.1` 到 `0.3.0`」，并注明低于 `0.2.2-rc.1` 的版本没有侧栏标题旁的插槽，状态图标不会显示。

### 关于悬停卡贴顶

有反馈说悬停卡看起来贴在页面顶部。查过官方源码与真实页面几何后确认这不是本插件的布局问题：官方 `HoverCard` 用 `position: fixed`，`top` 直接取锚点行的 `getBoundingClientRect().top`（`.research/dsh-repo/packages/client/ui-primitives/src/HoverCard.tsx:223-224`），卡片高度超出视口底部时才整体上推。实测悬停第二行会话（`anchorTop=242`）时卡片 `cardTop=276`、`deltaTopFromAnchor=34`、`position=fixed`、`hostTag=BODY.`，卡片顶端始终跟着锚点行走。看起来贴顶是因为被悬停的是侧栏最上面那一行。

## [1.1.4] - 2026-11-18

按用户反馈修 README 的两处问题：预览图构图不合适，正文有机器味。

### 修复

- **预览图改成局部裁切**：原来用的是 1576×861 的整窗截图，悬停卡只占左上角一小块，右侧和下方大片空白，当预览图看不清内容。现在从同一张截图裁出侧栏三行会话加整张悬停卡的范围（1200×530，放大两倍），浅色与深色各一张，卡片、八个状态格和按钮都看得清。
- **正文按去 AI 味规则润色**：检测报告里顿号并列从 7.62 处/千字降到 2.16 处/千字（人类参考约 1.78）。具体改动是把三处三项以上并列改成更自然的说法，例如开头「待办、已完成、被中断，还是卡住了」改成「待办、已完成，还是被中断或者卡住了」，语言清单拆成两个短句，限制说明里「日文、西班牙文、法文、德文、俄文、葡萄牙文」改成「除简体中文和英文之外的六种语言」。
- 「开发」一节里「DSH 宿主侧的数据文件」改成「DeepSeek Harness 自己的数据目录」，去掉内部简称。
- 按检测规则的 X 级清单，没有改动「空转句引列表」这类实测不是 AI 特征的地方（安装段的「然后：」「装完核对一下是否生效：」等保留）。

## [1.1.3] - 2026-11-18

重写 README，让第一次接触这个插件的人能读懂。此前的 README 把内部实现术语写在项目介绍里（「架构红线」「完整证据与取舍」「明令禁止」等），普通读者看不懂。

### 变更

- README 改用面向用户的语言：先说明插件做什么、怎么用、八种状态各自用在哪，再给安装与配置。内部实现细节移到仓库文档，README 只保留一句必要说明（独立安装包、数据不进会话日志）。
- README 里的文档链接全部改成 GitHub 绝对地址。此前用的是 `./docs/...` 相对路径，在 npm 页面会指向 `npmjs.com/package/.../docs/...` 这个不存在的路径。
- README 增加两张真实界面截图（`docs/images/hover-light.png`、`docs/images/hover-dark.png`），用 `raw.githubusercontent.com` 绝对地址引用。
- npm 包内容不变：`package.json` 的 `files` 只包含 `lib/`、`locale/`、`cordis.patch.yml`、`icon.svg`，`docs/` 与截图不进包，安装体积不受影响。

## [1.1.2] - 2026-11-18

彻底修复浅色主题悬停卡不跟随 DSH 主题：1.1.1 的「融入官方固定深色卡」方案被用户否决——它在两个主题下都显示深色浮窗，等于没有跟随主题。真正的根因是官方会话行 hover card 的表面与标题/时间/状态行颜色全部写死（深底浅字、两主题一致），插件只改自己的面板无论怎么调都无法让整张卡跟随主题。

### 修复

- 从我们的 slot 用 `:has([data-status-slot])` 覆盖**宿主整张卡**：卡片背景变量 `--dsw-hovercard-bg` 改指向 `--dsw-alias-bg-layer-2`，宿主的标题/路径/时间/状态行改指向 `--dsw-alias-label-primary/secondary`。属性选择器在 CSS-module 构建中不会被哈希，`:has()` + `!important` 保证特异性高于官方样式，且只命中包含我们 slot 的那张卡，不影响其它 HoverCard。
- 我们自己的面板保持透明、文字与状态图标全部回到主题别名（`hoverTone` 与徽标 `tone` 同源），hover/active 用 `--dsw-alias-interactive-bg-hover/active`。
- 真实页面复核：**light 整卡 `rgb(255,255,255)` 白底、标题 `rgb(15,17,21)` 近黑；dark 整卡 `rgb(44,44,46)` 深灰、标题 `rgb(249,250,251)` 近白**；8 格单行、状态图标两主题都可读。截图 `.drafts/shots/v112-light-picker.png` / `v112-dark-picker.png`（已目检）。
- `tests/theme.test.mjs` 改为断言整卡主题接管（surface + 每个宿主文字行 + `:has` 作用域 + 主题别名 hoverTone）；73 项测试全绿；`pnpm pack` → `dsh-session-status-marker-1.1.2.tgz`（56,683 B）。

### 发布

- `engines.dsh` 下限从 `>=0.2.2-rc.1` 放宽到 `>=0.2.0-rc.2`（dev4090 真实验收环境是常规安装的 0.2.0-rc.2）。tarball 重打包为 **56,921 B**（shasum `a6cb9c1848edeb3c8a96d2df72214b10212fc574`）。
- **GitHub 已发布**：`sterraMind/dsh-session-status-marker`（public），tag `v1.1.2` 与 Release 已推送，Release 附 `dsh-session-status-marker-1.1.2.tgz`（sha256 `f5d0edec8fe24a75633d2bd65d70226bed08a0938c308d308ffe02a29313778a`）。地址：<https://github.com/sterraMind/dsh-session-status-marker/releases/tag/v1.1.2>。
- **npm 已发布**：<https://www.npmjs.com/package/dsh-session-status-marker/v/1.1.2>。发布走的是 staged publishing 路径——`npm publish` 输出 `+ dsh-session-status-marker@1.1.2`、publish 日志 `PUT 202`（非 201），registry 先公开占位版本 `0.0.0-stage`，约 11 分钟后 staged→publish 完成，`latest` 变为 `1.1.2`、tarball HEAD 200（integrity `sha512-3ws7itHa9zP5M...`，与 dry-run 的 shasum `a6cb9c1848edeb3c8a96d2df72214b10212fc574` 一致）。判据与延迟窗口见 [项目记忆](./docs/project-memory.md) §6 教训 28 与 [验收与回归](./docs/acceptance-and-regression.md) §3.13。

## [1.1.1] - 2026-11-18（已被 1.1.2 取代）

> 该版本的方案被用户否决：见下方记录与 1.1.2。它解决了「白块割裂」，但把整张卡留在深色，浅色主题下仍是黑色浮窗，没有满足「跟随 DSH 主题」的诉求。

修复浅色主题下悬停卡割裂：1.0.3 起给状态面板单独涂了随主题变化的背景（`--dsw-alias-bg-layer-2`，浅色主题下是白），但 DSH 会话行悬停卡本身在两个主题下都是固定深色、宿主标题/时间/状态行都是深底浅字，于是浅色主题出现「上黑 + 中白 + 下黑」的割裂。

### 修复

- 状态面板改回融入官方固定深色卡：背景透明、文字用固定白色 token（`--dsw-static-neutral-00`）、状态图标用 400 级静态色板（`--dsw-static-*-400`）、hover/active 与按钮用半透明白；侧栏徽标仍用主题别名 `tone`（徽标在随主题变化的侧栏表面上）。
- `tests/theme.test.mjs` 的三条悬停卡断言改为验证「融入深色卡 + 静态浅色文字/图标」。
- 真实页面复核：浅色（`bodyBg rgb(255,255,255)`）与深色（`rgb(21,21,23)`）两主题下，卡片均为 `rgb(44,44,46)`、面板背景透明、文字白色、8 格单行；截图 `.drafts/shots/v111-light-picker.png` / `v111-dark-picker.png`。
- 72 项测试全绿；`pnpm pack` → `dsh-session-status-marker-1.1.1.tgz`。

## [1.1.0] - 2026-11-18

竞品差异化轮：三个同类插件（dream12347 / hkkz9522 / TOBYCAI，见 `docs/research/07-competitive-session-managers.md`）全部落在「生命周期 + 注意力 + 组织」赛道，没有人在「按工作状态分组查看全部会话」这个点上有产品。本版本落地该独占痛点。

### 新增

- **跨会话状态总览（设置页）**：在 DSH 设置面板新增 `会话状态` 一节（`settings.section`，order 60）。页面按 8 个状态分组列出全部已标记会话，每组带计数，组内按更新时间降序。数据来自新的 Host 路由 `GET /api/session-status-marker.overview`（返回 `{ groups, totalMarked, refreshIntervalMs }`），标题通过 `ctx.sessions.list()` + `ctx.sessionTitle.get(session)?.title` 关联，读不到的标题回退为「未命名会话」。客户端组件 `src/client/StatusOverview.tsx` 按 `refreshIntervalMs` 轮询，页面隐藏时暂停、恢复可见立即刷新（与 `marks.ts` 同模式）。
- **Host overview 路由**：`src/service.ts` 新增 `#handleOverview()`，把 `storageDomain` 的标记表按状态分组、按 `STATUS_VALUES` 顺序输出、仅保留非空组。服务 `static inject` 增补 `sessions` / `sessionTitle`（connection 仍懒注入）。
- **8 语言总览文案**：`src/client/locales.ts` 每个语言新增 6 键（`overview.nav/title/empty/count/updatedAt/noTitle`），`DICTIONARIES` 一次注册。

### 变更

- `src/contracts.ts` / `src/types.ts`：新增 `OverviewEntry`、`StatusGroup`、`OverviewResponse` 类型与 `MARKER_OVERVIEW_PATH` / `MARKER_OVERVIEW_ROUTE`。
- `src/client/index.ts`：注册 `settings.section` 槽位占据者（inject face 提供 `t` 与 `fetchOverview`，`t` 经 `ctx.locale.bind(NS)` 绑定，语言切换时导航标签随之刷新）。
- 测试 72 项（17 套件）全绿：`tests/overview.test.mjs` 5 例（分组排序 / 仅非空组 / 标题关联 / null 回退 / 空态）+ `tests/theme.test.mjs` 新增总览页主题断言 + `tests/expect.mjs` 补 `toHaveLength`。
- `pnpm pack` → `dsh-session-status-marker-1.1.0.tgz`。

## [1.0.3] - 2026-11-12

针对用户反馈「主题还是黑色没有同步 dsh 本身主题」的修复轮。

### 修复

- **悬停卡表面跟随主题**：官方 HoverCard 的 `.card` 背景色在 `ui-primitives/src/HoverCard.module.css:9-19` 里直接写死为深色常量，浅色和深色主题解析结果相同。内容区 `.root` 通过负边距 `-12px -16px` 覆盖整张卡片面积，自绘 `background: var(--dsw-alias-bg-layer-2)`（浅色主题白色、深色主题深灰），再以 `padding: 18px 24px` 恢复视觉缩进。
- **文字与图标跟随主题**：`.root` 前景色改用 `--dsw-alias-label-primary`（浅色近黑、深色近白）；状态图标 `hoverTone` 从静态色板改回 `--dsw-alias-state-*-primary`（与侧栏徽标一致，随主题切换）。
- **交互面响应主题**：悬停格、选中格、按钮悬停底色分别改用 `--dsw-alias-interactive-bg-hover` 与 `--dsw-alias-interactive-bg-active`（浅色主题半透明深色叠加、深色主题半透明白色叠加），两主题下均有明确视觉反馈。
- **桥接命中区收窄**：根节点已用负边距外扩至卡片边缘，`.root::before` 宽度从 24px 收窄为 8px（仅覆盖锚点间隙）。

### 变更

- `tests/theme.test.mjs`：三条断言改为主题化——要求 CSS 含 `--dsw-alias-label-primary` 与 `--dsw-alias-bg-layer-2` 且不含 `--dsw-static-neutral-00`；`hoverTone` 匹配 `^var\(--dsw-alias-(state|label)-[a-z0-9-]+\)$`；`.cell:hover` / `.cell.active` 分别使用 `--dsw-alias-interactive-bg-hover` / `--dsw-alias-interactive-bg-active`；桥接断言从 `left: -24px; width: 24px` 改为 `left: -8px; width: 8px`。
- 测试合计 66 项（16 套件）全绿，其中 theme 套件 9 例。

## [1.0.2] - 2026-11-12

针对 2026-11-12 用户验收反馈的修复轮，详见 `docs/research/08-hover-interaction.md`。

### 修复

- 点击悬停卡里的按钮却弹出「已复制」：DSH 自己的悬停卡把整张卡设为可点复制（官方 `ui-primitives/HoverCard.tsx:293-303` 在 `onClick` 复制标题，`:304` 在 Enter/Space 也复制，复制后整卡内容被替换成提示文字）。插件内容区根节点现在接管 `onClick` 与 `onKeyDown` 并 `stopPropagation()`，状态改写不再误触复制。
- 鼠标从会话行挪到悬停卡时卡片会消失：官方 compact 悬停卡只用 200ms 指针宽限跨过 8px 锚点间隙，且这个分支不生成 bridge 元素（`HoverCard.tsx:222-224`、`pointer-grace.ts:8`）。插件在内容区加了一条透明命中区（`.root::before`），指针经过它会冒泡到宿主卡片的 `onPointerEnter` 取消关闭，等效官方 `inline` 分支的 bridge。
- 悬停卡文案在切换语言后没变：插件此前只注册了中英两种字典，而 DSH 提供 8 种语言（`locale/src/client/index.ts:23`），切到其余 6 种时本命名空间按回退链掉回英文。现在 `src/client/locales.ts` 补齐 `zh`/`en`/`ja`/`es`/`fr`/`de`/`ru`/`pt` 并以 `DICTIONARIES` 一次注册。
- 悬停卡外观在切换主题后没变：卡片表面是官方固定深色（两主题一致），文字与状态图标为可读性必须保持静态色板（避免重演 1.0.0 的不可见文字）。本次让交互面响应主题：格子悬停/选中底色与按钮悬停底色改用随主题变化的 `--dsw-alias-tooltip-key-bg`（浅色主题派生自 neutral-bluish-850、深色派生自 neutral-bluish-750），它坐在静态色内容之下，不影响可读性。
- 八个状态图标缺内边距且会换行：格子此前 24px + 4px 间距合计 220px，超出官方卡 212px 内容宽导致换行。现在格子 22px、`box-sizing: border-box`、内边距 2px、间距 2px（8×22 + 7×2 = 190px）。真实页面复核发现 root 自身 6px/8px 内边距后可用宽约 196px，197px（3px 间距）仍会换行，故收窄到 2px。

### 变更

- 8 个状态格新增 `aria-label` 与 `aria-pressed`，屏幕阅读器与键盘可读。

### 测试

- 新增 3 条语言字典断言（覆盖 Shell 全部 8 种语言、与 `zh` 键集合一致、占位符保留）与 3 条样式断言（悬停/选中格用 tooltip 背景令牌、跨间隙命中区存在、8 格在 212px 内单行）。测试合计 66 项。
- 在 dev4090 真实页面复核五项修复：点「修改状态」不再触发复制（`copiedLabelShown: false`、`cardStillOpen: true`）；8 格 `distinctRows: 1` 全部 y=458、22×22px、`padding: 2px`；`.root::before` 命中区 `left: -8px` / `width: 8px`；`--dsw-alias-tooltip-key-bg` 在浅/深主题下解析为不同颜色；语言切换 `T+0` 生效。

### 前端验收（2026-11-17）

通过真实 DSH 主题（`ui-theme preference: system`，不依赖 CDP 媒体模拟）验证悬停卡主题同步：

- **浅色主题**：`rootBg = rgb(255,255,255)`（白）、`rootColor = rgb(15,17,21)`（近黑）、`activeColor = rgb(65,118,230)`（浅色主题状态色）；截图 `.drafts/shots/v103-system-light-picker.png` 显示白色卡片表面 + 深色文字。
- **深色主题**：`rootBg = rgb(44,44,46)`（深灰）、`rootColor = rgb(249,250,251)`（近白）、`activeColor = rgb(122,170,255)`（深色主题状态色）；截图 `.drafts/shots/v103-system-dark-picker.png` 显示深灰卡片表面 + 浅色文字。
- 两个主题下 `cardBox` 尺寸一致（244×214px）、`.root::before` 命中区 `left: -8px / width: 8px`、8 格单行（`cellRows: [458]`、22px 宽、`padding: 2px`）。

语言持久化根因（2026-11-17 补充）：`dsh-home/profiles/smoke/cordis.patch.yml` 头部含 UTF-8 BOM（3 字节），导致 config-editor 写入路径解析失败，设置（语言、主题）写入均被拒绝。移除 BOM 并在 `cordis.patch.yml` 里补上 `- id: locale` / `- id: ui-theme` 两段配置后，语言（`lang=en`）和主题（`data-ds-theme-source`）均跨重启保持。属环境侧修复，插件代码无需改动。

## [1.0.1] - 2026-11-11

### 修复

- 悬停卡在浅色主题下看不清：DSH 的悬停浮层固定是深色表面（官方 `ui-primitives/HoverCard.module.css` 给 `--dsw-hovercard-bg` 写死了深色常量，两个主题都一样），而插件之前用 `--dsw-alias-label-primary` 等主题别名取色，浅色主题下解析成近黑色，按钮与标签落在深色浮层上几乎不可见。现在悬停卡的文字、边框、悬停底色改用 `--dsw-static-neutral-*` 静态色板，8 个状态图标改用 `--dsw-static-*-400` 二级色板（新增 `StatusMeta.hoverTone` 字段）。侧栏徽标仍在主题表面上显示，继续用主题别名，不受影响。

### 测试

- 新增两条样式断言：悬停卡不得引用 `--dsw-alias-label-primary` 与 `--dsw-alias-interactive-bg-hover`，且每个状态的 `hoverTone` 必须来自 `--dsw-static-*` 静态色板。测试合计 60 项。

## [1.0.0] - 2026-11-11

第一个前端验收通过、已知明显缺陷清零的版本。

### 新增

- 会话状态标记：8 种状态（`todo` / `done` / `stopped` / `blocked` / `review` / `pending-subagent` / `awaiting-answer` / `feedback`），手动标记优先于自动推断。
- Host 服务 `SessionStatusService`：`ctx.storageDomain` 持久化（域 `session_status_marker`，表 `marks`），跨进程重启保留。
- 两个 AI 工具：`set_session_status`、`get_session_status`，模型可自主标记当前会话。
- 自动推断：监听 `session/event`（只读），按 `turn/end` 原因与工具调用路径推断状态；自动标记不覆盖手动标记，可按 `autoExpireMs` 过期。
- 三条 exact HTTP route：`/api/session-status-marker.state`、`.list`、`.mutate`，注册走 `ctx.inject(['connection'], ...)`。
- Client UI：侧栏行尾徽标（`sidebar.session.row.trailing`）与悬停卡（`sidebar.session.row.hover`），8 个官方风格 inline SVG 图标，颜色跟随 `--dsw-alias-state-*-primary` 主题 token。
- 全页共享的标记读取器 `src/client/marks.ts`：按 Host 下发的 `refreshIntervalMs`（新配置字段，默认 2000ms，最小 250ms）读取列表并分发给订阅组件，本地写入做写透；页面隐藏时暂停，恢复可见时立即再读。标记写入后无需刷新页面。
- `useMark()` React 绑定，徽标与悬停卡统一从这里取状态。

### 变更

- 版本从 `0.1.0` 升到 `1.0.0`。
- `Config` 新增 `refreshIntervalMs`；`cordis.patch.yml` 同步写入 `2000`。

### 修复

- exact route 未注册：`ctx.get('connection')` 在 `[Service.init]` 时机返回 undefined，改用 `ctx.inject`。
- 图标查表键与官方 glyph id 不一致导致徽标空白。
- 未标记会话的悬停卡没有可点状态格，手动标记对新会话不可用。
- inline SVG 在弹性盒内塌成 0×0。
- 选中状态格用 `background: currentColor` 吃掉图标字形。
- 选择器格子过密，改为 21px 格 + 3px 间距，8 格同一行显示。

### 测试

- `node --test --test-isolation=none`：58 项断言、15 个套件全部通过（`tests/*.test.mjs`，`*.test.ts` 为薄壳）。
- 在 dev4090 的真实 DSH 进程与真实 Web 页面上完成验收：tarball 装载、`--dump-config` 生效、三条 route、跨进程持久化、侧栏徽标、悬停卡选择/改写/清除、AI 自主标记、外部变更经轮询自动显示。

## [0.1.0] - 2026-11-10

内部开发版本，未发布。Host 与 Client 骨架、单测与文档初稿；前端验收发现并修复多处只在真实页面暴露的缺陷。
