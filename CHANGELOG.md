# Changelog

按日期记录功能变更（设计规范见 [docs/design.md](./docs/design.md)，当前计划见 [docs/plans.md](./docs/plans.md)）。

## 2026-12-25

- **朗读页 localStorage 持久化 + 非章节页隐藏胶囊按钮 + 仅播放按钮 loading**：`PlayerProvider` 将会话/正文、展示态（min/max）、句进度 `qi` 与定时写入 `localStorage` 的 `reader-player-state`，刷新后恢复浮层与进度但保持暂停（浏览器 TTS 需用户手势，点播放续播），关闭即清除；`Reader.tsx` 同步 `onReaderPage`，「去朗读页 / 从本页读」仅在章节阅读页显示；加载态封面位改为静态 📕 占位，只有播放按钮转圈。设计文档 §6 已同步。
- **悬浮朗读框底边对齐 + 点朗读秒出加载态**：「去朗读页」「从本页读」与封面、控制面板全部底边对齐（外层 `items-end`）。`loadSession` 改为先同步 `setMode` + `loading=true` 再请求数据，点阅读器「朗读」立即出悬浮框并显示旋转 loading 占位（封面位与按钮位转圈、关闭可用），数据回来后替换；最大化页同步显示加载态，`seq` 防竞态、`close` 清零 loading，并在用户手势栈内先抢 iOS 音频会话。设计文档 §6 已同步。
- **悬浮朗读框封面尺寸与底距联动**：封面改为 `w-10 h-12`（`calc(var(--spacing) * 10)` × `calc(var(--spacing) * 12)`，40×48px）并与右侧控制面板底边对齐；悬浮朗读框底距随阅读器工具栏显隐联动——工具栏显示时 `bottom-20`，隐藏时减去底部章节进度条高度降到 `bottom-8`（`PlayerProvider` 新增 `readerChrome`/`setReaderChrome`，由 `Reader.tsx` 同步 `active && chrome`）。设计文档 §6 已同步。
- **全屏朗读页与悬浮框布局微调**：全屏页底部设置行（定时 / 语速 / 音色）移到进度上方，音色独占一行以完整显示当前选中的发音人名称。左下角悬浮框上移到 `bottom-20`，与阅读器章节进度条留出间隙；封面独立在左、无背景框，右侧背景框只框播放/暂停与关闭（高度 36px 小于封面 40px，左直角右圆角）；「去朗读页」「从本页读」在**暂停朗读时依然保留**。设计文档 §6 已同步。
- **朗读入口与手机侧栏微调**：「去朗读页」「从本页读」从阅读器右侧移到左下角悬浮框，仅在**正在朗读**时与悬浮框水平排列显示；悬浮框**不再显示小说名与章节**，只留封面 + 播放/暂停 + 关闭。阅读器通过 `setPageOrigin()` 注册当前选中/可视句起点供「从本页读」实时取用（不在阅读器时退化为当前句重播并最大化）。手机左侧仅剩的「缓存下载」移到右侧浮动组，竖直排列在「朗读」下面、「设置」上面；设计文档 §3/§4/§6 已同步。
- **书架点书直达阅读器 + 阅读器详情入口 + 全局朗读页**：
  - `Shelf.tsx`：点书从 `nav('/book/:id')` 改为 `nav('/book/:id/read/' + (progress?.chapterIdx ?? 0))`，有进度续读、没读过从第 0 章开始；长按/右键移出书架后吞掉本次 click 不变。
  - `Reader.tsx`：手机顶栏与 PC 左栏「目录」左边新增「详情」icon（`nav('/book/:id')` PUSH），移除原悬浮「书籍详情」按钮（手机左栏只剩缓存下载并上移到 `bottom-36`，让开左下角悬浮球）；右侧新增「去朗读页」「从本页读」胶囊钮，原「朗读」icon 保留为就地高亮跟读。原内联 TTS 引擎与「失活停朗读」逻辑整体移除，改由全局播放器驱动句子高亮与跟读滚动。
  - 新增 `web/src/player.tsx`（`PlayerProvider` + `PlayerOverlay`）：`App.tsx` 用它包住 `PageLayers` 并在外层渲染浮层。全站唯一 TTS 引擎（沿用按句队列、`runId` 防旧回调、3s 起播看门狗、估时兜底、iOS 音频会话与自动续章），跨页续播、不进历史栈、不受层栈转场/`inert`/`transform` 影响。最大化页顶部显示章节名+小说名与最小化/关闭，中部封面+当前句，底部含句级进度滑块（拖动即定位重播）+「重播本章」、上一章/播放暂停/下一章/目录、定时（关闭/15/30/45/60 分钟/本章结束，倒计时到点停播）、语速、系统中文发音人下拉（与阅读器设置同源持久化）；左下角 `bottom-12 left-3` 最小化悬浮球显示封面（点开最大化）+ 播放/暂停 + 关闭。刷新不恢复，关闭即停播清会话。
  - 设计文档已同步：`docs/design.md` §7 路由表/层栈副作用、§4.3 导航工具栏、§4.6 朗读与全局朗读页、§4.7/§11 相关表述。

## 2026-11-18

- **前端加构建版本号，发版后可直接看出是否更新**：`web/vite.config.ts` 用 `define` 注入 `__APP_VERSION__`（构建时本地时间，精确到秒），`vite-env.d.ts` 补声明；`Shelf.tsx` 在「书架」标题后显示 `vYYYY.MM.DD HH:mm:ss`（灰色小字，title="前端构建版本"）。每次 `vite build` 值都会变，发布后打开书架对照即可确认前端资源更新到位，配合排查 PWA 缓存旧版问题。验证：tsc 前后端干净、176/176、产物重建到 `web/reader/` 且字面量确认注入，Playwright 端到端确认书架标题渲染 `v2026.11.18 10:37:44`、无运行时错误。
- **修复：iOS 独立 PWA 侧滑返回偶尔「同一页滑出两次」**：
  - 根因不是 Web 动画播了两遍，而是第二次 `popstate` **取消**了第一遍：WebKit 边缘侧滑偶尔对同一历史条目连发两次 `popstate`；React Router 每次 new 一个 `location` 对象，`layers.tsx` 的 `lastLoc.current === location` 引用比较挡不住。第二次 key 相同 → `nextStack` 判成 `found.id === fromId`（`transition: null`）→ 转场 effect `cancel()` 掉刚起播的动画，视觉上就是滑两次/滑一半跳走。
  - 两道防线：① location effect 对 `POP` 且 `key + pathname + search` 全同的连续事件直接丢弃（history key 唯一，重复投递才会连着出现两次）；② 转场 effect 用 `lastPlay` 记录最近一场 `fromId>toId:forward` 签名，同一场仍在 `running` 时重复到达就忽略，不 cancel 不重播。自然结束的 `cancel()` 是撤 transform 的正常清理，此时签名清空。
  - 验证：新增 Playwright 实测 **10 项全过**（模拟真实 POP + 紧接着派发同 key `popstate`：只产生 1 条动画对象、该动画未被 cancel 且跑完、层栈复用不重建、静止态干净；回归正常返回只播 1 条）；原有转场 49 项 + 探索 18 项 + 点击锁 22 项全过。前后端 tsc 干净、`bun test` 176/176、产物重建 `web/reader/`。

## 2026-11-16

- **修复：探索/搜索点书进详情再返回后，列表点不动了**：
  - 复现（Playwright）：返回后第 1 本书卡片仍 `opacity: 0.5`；再点第 2 本 URL 不变、`/api/books/import` 请求数为 0；`data-animating`、`inert`、`pointer-events` 全部正常，排除转场遮罩残留。
  - 根因是**层栈保活的副作用**：页面不再卸载 → 组件 state 不会自动归零。`Explore.openBook` 的 `opening` 只在 `catch` 里清空，成功 `nav('/book/:id')` 后永久残留，`if (opening) return` 把整张列表锁死（以前返回会重新挂载，所以看不出来）。`Search.openBook` 的 `adding`、`Sources.addBookFromDebug` 的 `addingBook` 是同一模式。
  - 三处统一改成 `try/catch/finally`，在 `finally` 清空一次性状态（成功/失败一视同仁）；`Search.addToShelf` 本来就有 `finally`，保持不动。
  - 验证：新增 Playwright 实测 **22 项全过** —— 探索页返回后 8 张卡片 opacity 全 1、点第 2 本与重复点同一本都能进详情且各发一次 import、页码第 2 页 + 列表滚动 248 保活、搜索页同样链路（3 组结果返回后全部可点、点第 2 组能进详情）、无运行时错误；原有转场回归 49 项 + 探索链路 18 项全过。前后端 tsc 干净、`bun test` 176/176、产物重建 `web/reader/`。

- **修复：从探索进详情后返回直接跳到书架（跳过探索页）**：
  - 先实测澄清：书架 → 探索 → 详情的 history 是 `2 → 3 → 4`、层栈 `L1/L2/L3` 三层都在，**探索进详情本来就是 PUSH**（`Explore.tsx` 的 `nav('/book/:id')`），浏览器返回也确实回探索页；唯一 replace 到详情的是旧链接兼容页 `/preview`。真正跳过探索页的是上一轮改的详情页「← 书架」`backTo("/")`：它按 pathname 找最近的 `/` 层，一次 `navigate(-2)` 直奔书架。
  - `layers.tsx` 的 `backTo` 支持**不传目标 = 只退一层**（`navigate(-1)`；单层时 replace 到 `/` 兜底）。`Book.tsx` 的返回按钮改成 `<button onClick={() => backTo()}>← 返回`，回到用户实际来的那一页（探索/搜索/书源调试/书架都适用），文字也改成不带误导的「← 返回」。跨层 `backTo(to)` 保留给语义明确的「书架 / 返回书源列表」按钮，阅读器「书架」一次退两层的行为不变。
  - 验证：新增 Playwright 探索链路实测 **18 项全过** —— 探索进详情是 PUSH 且探索层仍在栈里、点「← 返回」落在 `/explore`（不是书架）、POP 且 `history.length` 不变、复用原探索层、**页码仍第 2 页 + 列表滚动 300 保活**、滑出层 `0 → 776 → 1000` 左→右且探索层静止、`goForward/goBack` 历史正常、探索页「← 书架」仍回书架；原有转场回归 49 项全过（仅把点击文本同步为「← 返回」）。前后端 tsc 干净、`bun test` 176/176、产物重建 `web/reader/`。

- **修复：点页面「返回」按钮仍播放进入动画（右→左）**：
  - 根因不在动画代码：各页「← 书架 / 回搜索 / 返回列表」写的是 `<Link to="/">` 或 `navigate("/")`，React Router 按 **PUSH** 处理，层栈据此判 `forward: true`，于是返回也播右→左动画，还会往栈里堆新层、丢掉原页保活。浏览器后退按钮（`POP`）方向一直是对的。
  - `web/src/layers.tsx` 新增 `BackContext` + `useBackTo()` + `BackLink`：`backTo(to)` 从当前层往前找 `loc.pathname === to` 的最近一层，用 `navigate(i - idx)` 走真正的 **POP**（可一次跨多层，forward history 保留）；找不到（刷新后单层、外部深链直达）就 `navigate(to, { replace: true })` 兜底，不播转场、也不 `history.back()` 退出应用。`BackLink` 保留 `<Link>` 的 href / 修饰键新标签行为，只接管普通左键。
  - 8 个文件共 9 处返回入口改为 `BackLink` / `backTo`（Book / Search / Explore / Settings / Preview / SourceList / Sources / Reader×2）；进入类导航（书架顶部菜单、点书进详情等）仍是 PUSH，不受影响。
  - 验证：Playwright（系统 Chrome + mock API）全部通过 —— 新增「点 ← 书架是 POP：`history.length` 不变」「滑出层 `0 → 1000` 左→右」「不新增层、顶层 id 就是原书架层」「不重新请求 `/api/books`」「跨两层返回（书架→详情→阅读器→书架）」「刷新后单层 replace 兜底不退出应用」；原有进入/前进/连点打断/REPLACE/reduced-motion/fixed 元素/无运行时错误回归全过。前后端 tsc 干净、`bun test` 176/176、产物重建 `web/reader/`。

- **转场改为原生压栈/出栈模型：底层不动 + 层容器不透明底色**：
  - 反馈：底层 page view 不该跟着平移，push 应是新页面从右**覆盖**过来、back 是最上层退出；而且层容器透明时两层同时可见，文字会直接透叠。
  - `web/src/layers.tsx`：去掉 `PARALLAX` 视差，**只给最上层跑一条** WAAPI 动画（进入 `100% → 0`、返回 `0 → 100%`）；底层 `x` 全程 0、连动画对象都不创建。`from` 层动画期间仍临时 `visibility:visible`（上层滑开时露出的区域必须有内容），返回时 `z-index: 2` 盖在目标层上方不变。
  - 层容器加 `bg-neutral-900`（与 `body` 的 Tailwind 同源，实测 computed 都是 `oklch(0.205 0 none)`），两层都不透明 → 不再看到内容重叠；阅读器自带主题底色（羊皮纸/护眼绿等）会自己铺满盖住它。根容器 `overflow-hidden` 继续裁剪滑入层。
  - 验证：Playwright **39 项全过**（新增「底层 x 全程 0 且无动画对象」「静止态底色 = body」「进入/返回全程两层底色不透明」），并截取进入与返回的中途帧目视确认：左侧底层静止、右侧上层覆盖/退出、分界干净无透叠；前后端 tsc 干净、`bun test` 176/176、产物已构建 `web/reader/`。

## 2026-11-12

- **页面转场动画：模拟原生 push / pop**（进入从右往左、返回从左往右）：
  - `web/src/layers.tsx` 的 `Stack` 增加 `transition: { fromId, toId, forward }`：PUSH 或 POP 到栈中更靠后的层（浏览器前进）= 进入，POP 回前面的层 = 返回；REPLACE / 刷新 / POP 降级单层都不打动画（跳章、预览入库跳详情不受影响）
  - Web Animations API 给参与的两层各跑一条 **320ms `cubic-bezier(.4,0,.2,1)`** 的 transform 动画：进入时新页 `100% → 0` + 旧页 `0 → -24%` 视差；返回时当前页 `0 → 100%` 滑出（z-index 临时 2）+ 下层 `-24% → 0` 归位。`fill: both` 保证起始帧绘制前生效，不闪一帧终点画面
  - 动画期间离开的层临时 `visibility:visible`，上层挂 `.layer-elevated` 静态投影，根容器 `data-animating` 生成透明触摸遮罩（吃掉转场期连点）；系统开启「减少动态效果」时直接切换
  - **只动画 transform**：投影用静态 CSS class，不写进 keyframes —— 把 `box-shadow` 逐帧动画时，大列表页实测 450ms 才走完 1/3（整层每帧重绘）；曲线也从 `.32,.72,0,1`（半程走完 95% 位移、像瞬间弹到位）换成 `.4,0,.2,1`
  - 结束用 `Promise.all(finished)` + `cancel()` 撤掉 transform 并收回 visibility/z-index/投影/遮罩 —— 静止态层容器仍无 transform，保护 `fixed inset-0` 的阅读器与编辑弹层；快速连点/REPLACE 打断时先取消上一场并按新栈重置所有层
  - `index.css` 加 `.page-layers[data-animating="1"]::after` 遮罩与 `.layer-elevated`；根容器加 `overflow-hidden` 裁剪滑入的层
  - 验证：Playwright（系统 Chrome + mock API，`/tmp/br-anim-test.mjs`）**39 项全过**——用 `Element.prototype.animate` 打补丁在动画创建瞬间暂停、手动拨 `currentTime` 到 0/160/320 精确断言方向与中间帧；覆盖进入/返回/前进方向、旧层可见性与视差、遮罩、结束后无残留 transform/动画/阴影、自然结束自清、快速连点打断、REPLACE/刷新无动画、阅读器 fixed 元素仍贴视口、reduced-motion、保活滚动 600→600、无运行时错误。前后端 tsc 干净、`bun test` 176/176、产物已构建 `web/reader/`
  - 明确不做：可拖拽的边缘侧滑返回手势

- **页面层栈（保活路由）：返回不再重新加载数据**：
  - 新增 `web/src/layers.tsx` 的 `PageLayers`：维护 `layers[] + activeId`，**同一份路由表渲染到每一层**，按 React `key = layer.id` 保持组件实例；`App.tsx` 把 `<Routes>` 抽成 `PageRoutes` 并由 `PageLayers` 包裹，`main.tsx` 的 `BrowserRouter basename="/reader"` 不动，页面里现有 `navigate()` / `<Link>` 零改动
  - history 同步（`useLayoutEffect` + `useNavigationType`）：PUSH 截断后续层再追加；REPLACE 只改当前层 `loc`/`key`、id 不变（阅读器跳章=同组件保实例，预览入库跳详情=换组件正常替换）；POP 按 `location.key` 找回原层、后续层保留所以浏览器前进也秒回；找不到 key（刷新前的旧历史条目）降级为单层；刷新时初始 key=`default` 天然只有一层
  - location 隔离：每层用 `UNSAFE_LocationContext.Provider` 覆盖成自己那次的 `loc`，`<Routes>` 直接读它，避免隐藏层的 `useLocation`/`useSearchParams`/`useParams` 串到顶层 URL。**这是 react-router 内部 API，锁 7.6.x，升级大版本要复查**
  - 隐藏层 `absolute inset-0 overflow-y-auto` + `visibility:hidden + inert + aria-hidden + pointer-events:none`（不用 `display:none`，实测会丢 `scrollTop`）；层容器不加 `transform`/`contain`，保护 `fixed inset-0` 的阅读器与编辑弹层；容器带 `data-layer-id`/`data-active` 便于调试
  - `Guard` 与 `*` fallback 改用 `ActiveRedirect`（只在顶层生效），防止多个隐藏层同时 `<Navigate>` 搅乱 history；阅读器失活主动 `stopTts()`；换源后跳章补 `replace`，避免层栈多一层阅读器
  - 取舍：**纯保活、无失效广播**（返回后数据可能陈旧，本轮已接受）；不设层数上限；层栈不持久化到 sessionStorage
  - 验证：Playwright + mock API 实测 **26 项全过**（单层初始化 / PUSH 追加 / 隐藏层 location 隔离 / POP 零请求 / 滚动位置 600→600 / 前进恢复 / 刷新只一层 / 刷新后 POP 降级 / 两种 REPLACE / 无运行时错误）；`bunx tsc --noEmit` 干净、`bun test` 176/176、前端产物已构建 `web/reader/`

- **书籍级分组（shelf.group）：书源分组只作默认值，用户可手动改**：
  - 数据：`shelf` 加 `"group" TEXT NOT NULL DEFAULT '默认'`（CREATE 为事实来源 + v4 `hasColumn` 幂等迁移）；存量行按各自书源分组回填，无源/源已删归「默认」。构造旧库实测回填正确。**分组放 shelf 不放 books**——books 全局共享，一个用户改分组会影响所有人
  - 默认值：`POST /books/import`（onShelf）与 `POST /books/:id/shelf` 写入当前书源分组快照；之后改书源分组不会重刷已有书架；换源合并保留各自分组
  - 接口：`GET /books` 每条带 `group`（另留 `sourceGroup` 参考）、`GET /books/:id` 带 `myGroup`、`GET /books/groups`（我用过的 + 启用书源的分组候选）、`PATCH /books/:id/shelf`（trim + ≤50 字，空串=未分组，未收藏 404，只改当前用户一行）
  - 前端：书架 chips 改用 `group` 过滤（`null`=全部、`""`=未分组，避免两者冲突），封面右下角显示当前分组小标；详情页编辑弹层加「书架分组」输入（16px + datalist，未加入书架禁用），保存时元数据走 `PATCH /books/:id`、分组走 `PATCH /books/:id/shelf`
  - 验证：tsc 干净、176/176 测试过（新增 5 例含多用户隔离）、产物已构建 `web/reader/`

- **finished → status（可扩展整数枚举）+ 分组过滤改横滚 chips**：
  - 数据：`books.finished` 布尔列用 `ALTER TABLE RENAME COLUMN` 平移成 `status INTEGER`（0 连载 / 1 完结 / 2 太监断更 / 3 下架，0/1 原值不变；构造旧库实测值保留）；CREATE 为事实来源，迁移用 `hasColumn` 幂等
  - 规则：`ruleSearch.status` / `ruleBookInfo.status` 替换 finished（`normalizeSource` 自动把旧字段改名兼容，存量书源无需手改）；`parseStatus` 按关键词判 0/1/2/3（连载优先防「未完结」误判），`statusFromValue` 兼容数字/旧布尔/文案；未命中 = undefined 仍保护手动标记
  - 接口/引擎：`BookItem` / `BookInfoResult` / 脚本源统一 status；`PATCH /api/books/:id` 与 `POST /import` 接受 status（兼容旧 finished 布尔）；四处入库统一「number 才覆盖」；巡检改为只跑 `isActiveStatus(0)`
  - 前端：书架角标按状态配色（完结绿/断更橙/下架红，连载不显示）、详情书名旁状态小标、编辑弹层勾选框改状态下拉（`text-base`）；书源规则表单搜索/详情区字段改名
  - 分组过滤：下拉改**水平 chips**，与排序 tab 同一行右侧 `flex-1 min-w-0 overflow-x-auto no-scrollbar`（复用全局 `.no-scrollbar`），可横滚但不显示滚动条，分组 ≤1 仍隐藏
  - 验证：tsc 干净、171/171 测试过（状态判定 5 例 + 旧字段兼容 2 例）、前端产物已构建 `web/reader/`

- **书架按分组过滤**：`GET /api/books` 联表带出书源分组（`sourceGroup`，源已删归「未分组」）；书架排序 tab 行**右侧**加分组下拉（tab 左、下拉右，同一行不增加页面高度；分组 ≤1 时不显示）。选右侧而非下方的理由：排序和过滤是同层操作放一行视觉一致，分组数多时下拉可扩展，也不把书籍网格往下挤
- **完结状态（finished）全链路**：
  - 数据：`books` 加 `finished` 列（CREATE 为事实来源 + `hasColumn` 幂等 ALTER 迁移 v2）
  - 规则：`ruleSearch.finished` / `ruleBookInfo.finished`（RULE_FIELDS 纳入，Legado 原生写法自动转换），取文本按关键词判定——「连载/未完/太监/更新中」=false（优先，防「未完结」误伤）、「完结/完本/已完/全集/大结局」=true、匹配不上=undefined（**入库不动已有值，保护手动标记**）；`parseFinished` 导出，搜索/探索共用 `mapBooks` 带出 `finished`
  - 接口：`PATCH /api/books/:id` 支持 `finished`（boolean 才生效）；入库 `POST /import` info 可带 finished；检查更新/换源/巡检四处统一「boolean 才覆盖」
  - 定时巡检：**finished=1 的书直接跳过**，日志汇总显示「跳过完结 N 本」
  - 前端：书架封面左上角绿色「完结」角标；详情页书名旁完结小标；编辑弹层加「已完结」勾选框；规则表单搜索/详情区加 finished 输入
  - 测试：`parseFinished` 3 例 + BookItem 字段断言更新，167/167 过

## 2026-10-31

- **正文额外删标签 `dropTags`（源级）**：默认删除清单（`script/style/iframe/ins/svg/video…`）**不含 `span`**——正文常整段包在 span 里，按标签删会把字一起删掉。所以「某站用 `span` / `font` 包广告水印」这类需求给源级开关 `ruleContent.dropTags`（脚本源对应 `dropTags` 成员），逗号分隔，**删标签连同内容**，只作用于正文、`stripTags=false` 时也不生效。非法标签名（`</div>`、`#content`）静默忽略：拼坏选择器会让整个清洗失效且极难排查。书源编辑页「正文」新增一个输入框，脚本源表单同步
- **「加入书架后目录一直抓不到、前端一直发请求」：三处根因一起修**。现象是详情报「目录为空」、页面每 2 秒发一次 `/category`，刷新也停不下来。实测 `m.rousewu.in`：详情/目录单页要 15~17s，偶发 60s，还会返回 `200 + Content-Length: 0`（IIS 限流）。
  - **超时 10s → 20s，错误带人话**：`请求超时（上限 20s，已等 20.0s）：<url>`，不再是裸 `AbortError: The operation was aborted.`。目录页单独给 25s（`TOC_TIMEOUT`）。
  - **`200 + 0 字节` 当失败重试**（最多 2 次，0.8s/1.6s 退避）。原来把它当正常空页面 → 规则解析出 0 个元素 → 上层报「目录为空」，看着像规则写错，实际是被站点拦了。
  - **目录页抓取 3 次重试**（`fetchTocPage`：超时 / 网络错误 / 空内容都算失败）；详情页仍为空时直说「详情页内容为空（HTTP 200，0 字节）：站点限流，或该书需登录/已下架」。
  - **目录抓取状态可见**（`tocStates`：`fetching/done/failed/idle`）：`/category` 与 `/import` 返回 `toc: {status, error}`；`PUT /:id/refresh` 失败返回 **502 + 可读原因**（不再 500）。前端轮询从「无条件 `setInterval` 2s 跑满 2 分钟」改成**串行 + 状态驱动**（间隔 1.5→3→5→8→10s 封顶，最长 5 分钟），`failed` 立刻停、显示原因 + 「重试抓目录」按钮；目录为空且没有任务时显示「抓取目录」，不再空转。
  - **后台抓目录的日志接出来**（`snapshotToc(eng, url, onLog)`）：`[toc] 第 2 页请求失败（请求超时…），重试 1/2`。原来 `fillToc` 不传 log，只剩一句「目录抓取失败」。
  - 实测：同一本书首抓超时失败 → 状态 `failed` 且原因明确；手工重试拿到 105 章；另一本第 2 页超时 25s 后重试成功，80 章/4 页就绪（96s）。测试 144 → 148（`test/toc-failure.test.ts` 4 例：空响应重试、详情空报错、失败状态、502 文案）。
- **正文规则不用再写 `.textBlocks()`**：正文规则一般长 `.articlebody'.textBlocks()`，忘写就整章压成一行、还带着 `<script>`/隐藏广告。现在**只写选择器**（`'#content'` / `.articlebody`）即可——引擎选到节点后先做结构清洗（删 `script/style/ins/…`、删隐藏节点、删「只含链接的短块」、**独占一块的短链接 `<a>` 整块删**、夹在散文里的 `<a>` 解包保留文字），再按块分段：
  - `contentRule()`（`src/source/rule.ts`）：`||` 每一段、`##` 后处理之前，链上没有任何取值调用（`text/textNodes/textBlocks/ownText/html/all/attr/trim`）就补 `.textBlocks()`；显式写了取值调用的原样生效，**存量源零改动**
  - 规则源引擎、脚本源新增的 `ruleContent(ns, 规则)`、Legado→脚本转换器三处共用同一套默认值；转换器生成的 `getContent` 改用 `ruleContent`
  - `<a>` 处理从「一律解包」改成「独占一块的短链接整块删，夹在散文里的解包」：广告词不再留在正文里，而万一站点把整段正文包在 `<a>` 里也不会丢字
  - 实测思兔首章：只写 `'#content'` 与 `'.readcontent'.textBlocks()` 结果一致（71 段 / 2172 字，无脚本残留）
- **书源调试：把首章正文全文打进调试流**。原来只报「首章正文 2172 字」，看不出段落有没有被压成一行、广告/拼音残留落在哪。现在目录跑完后先报「首章《x》正文全文 · N 段」+ 首章地址，再把正文按段落逐条推给前端（空行显示 `·（空行）`，首尾有 `正文开始/结束` 分隔），正文行不打 `[step]` 前缀、独立中性配色（新增日志级别 `text`），读起来就是一篇文章。实测思兔源：71 段全部铺开，与抓取结果一致
- **正文替换净化：`##正则##` 写法生效 + 默认不区分大小写 + 支持 `(?i)`**。三处叠加导致「配了替换规则但正文里广告还在」：
  1. `##www.*?com##` 这种两端 `##` 包裹的删除写法，解析时 `split("##")` 得到 `["", "www.*?com", ""]`，正则取到空串 → 直接跳过不替换（而书源编辑页的提示恰恰是这么教的）；
  2. 正则只带 `g` 不带 `i`，站点用大小写混淆规避过滤（`www.qUAnbEn-xIaosHuo.CoM`）时匹配不到；
  3. Java/Legado 的 `(?i)` 前缀在 JS 里是 `Invalid group`，异常被 catch 吞掉，**静默失效且没有任何提示**。
  现在：解析支持 `正则##替换` / `##正则##`（删除）/ `##正则##替换` / 无 `##` 整行即正则删除，**多行 = 多条规则**；正则默认不敏感（要严格区分写 `(?-i)`），`(?i)`/`(?im)` 剥成真正的 flags（只映射 i/m/s）
- 解析与编译收敛到 `src/source/regex.ts`，规则源正文、脚本源正文、字段规则 `##` 后处理、规则→脚本转换四处共用；转换器不再把第二行起的规则当成上一行的替换文本
- 前端「替换净化」两处提示同步说明三种写法与默认不敏感
- 测试 83→104（新增 `test/replace-rules.test.ts` 21 例：格式解析、大小写、`(?i)/(?-i)`、字段后处理、转换器多行、端到端正文净化）

## 2026-10-31（续）

- **正文净化改成固定顺序的管线**（`src/source/clean.ts`）：① DOM 结构清洗 → ② 文本抽取 → ③ 整行删除 → ④ 行内替换 → ⑤ 词典替换 → ⑥ 规范化 → ⑦ 质检。段序写死，因为「整行必须早于行内」「词典必须晚于删除」这类约束换一下就失效
- **结构清洗进 DOM 阶段**，治「多余的 a / script 标签」：`script/style/iframe/ins/svg/video…` 在解析后立刻删除（cheerio 的 `.text()` 会把脚本源码拼进正文，实测 `正文<script>var ad="广告"</script>` → `正文var ad="广告"`）；`.textBlocks()` 另做容器级清洗——删 `[hidden]`/`display:none`/`visibility:hidden`、删「只含链接 + ≤12 字 + 无句末标点」的推广块（「最新章节」「下载APP」）、`<a>` 解包保留文字。`ruleContent.stripTags=false` 可关
- **规则语法扩展**（旧写法零改动）：`line:正则` 整行删、`line!:字面量` 整行删（不用写转义）、`re:正则##替换` 行内、`map:原词=新词` 词典、`map?:原词=新词` 低频保护（全章 ≥2 次才换）、`//` 注释；字段 `ruleContent.replaceMap` / class `replaceMap` 可单独写词表
- **拼音化 / 反义词替换不自动还原**：这两类是信息丢失（`de` 可能是的/得/地/德，`高兴↔难过` 判定不出原文），引擎只给显式 `map:` 词表 + 「汉字夹拼音」「中文占比过低」告警，人工核对。`map?` 用「站点批量污染必然高频」做低频保护，把误伤压住
- **整章一次净化**：翻页循环只拼接原文，合并后净化一次 —— 分页边界上的「本章未完，请点击下一页」「接上页」以前每页各净化一次，永远删不掉
- **缓存存原文、读时净化**：`fetchAndSave` 落盘 `Engine.contentRaw`，`GET /:id/content/:idx` 命中缓存后再 `cleanText`。**改规则立即对历史章节生效**，不用整本重抓。`chapter_cache.size/is_placeholder` 仍按净化结果算
- **可观测**：每章日志输出「净化命中 x/y 条：规则×次数」；坏正则进 `warnings`（`N 条规则正则非法已跳过`）不再静默；质检告警覆盖删过头（<40%）、中文占比过低、残留 JS、汉字夹拼音
- **编译缓存**：`compilePipeline` 按（规则原文 + 词表）缓存，全本 2000 章不会重复编译同一条正则
- **转换器**：`rulesToScript` 遇到 `line:/re:/map:` 时输出多行原文（转成 `{regex}` 数组会把 `line:广告` 当字面量正则）；同时生成 `replaceMap` 成员
- **前端**：规则源「正文」区块拆成「净化规则 + 词表替换」两个输入框并更新提示；脚本源表单加 `replaceMap`，`replace` 改为发送原文（前端不再自己拆 `{regex,replacement}`，否则新语法前缀会丢）
- 测试 104→135（新增 `test/clean-pipeline.test.ts` 31 例：结构清洗、语法、段序、词典长词优先/单次扫描/低频保护、规范化与四类质检告警、跨页广告端到端、脚本源 replaceMap、缓存回炉）。真实站点冒烟：思兔阅读首章 raw 2172 字 → clean 2172 字、零误告警

## 2026-10-30（续 2）

- **规则源可就地切成脚本源**：`PUT /api/sources/script/:id` 不再对 `type=rules` 的行返回「规则源请编辑规则表单」，而是直接切换（`type=script`、`json` 换脚本表单、`code` 重新生成），**id 保持不变**，书籍/书架按 `source_id` 的引用不受影响；返回体多一个 `converted: true`。`base` 为空时沿用原 `book_url` 作为身份
- **69书吧（69shuba.tw）脚本源重写**：搜索/详情/目录/正文全部走远程浏览器（站点 WAF 对普通 fetch 恒 403，搜索还是 POST 表单）。修掉的三个问题：①搜索结果书名取的是 `highlight` 片段（每本都显示成关键词本身），改为 `.article > a:eq(0)` 全标题；②作者带「作者:」前缀，入库后作者列脏；③封面是 `//p.69shuba.tw/…` 协议相对地址，统一补 `https:`。目录改用 `.last9 > li:not(.title)`（原来 `ul > li` 会扫到页内其它列表），正文取 `#nr1 p` 逐段拼接
- 源表单落盘到 `sources/69shuba.script.json`（`name/group/base/methods` 四方法），既可作为接口推送的载荷，也当源的版本存档

## 2026-10-30（续）

- **书源分组角标统一显示**：列表原来只在 `group !== "默认"` 时显示分组，导入的 Legado 源自带 `bookSourceGroup`（常见「自制」「网络文学」）看着有、自建源（默认分组）看着没有。现在一律显示分组角标（空值按「默认」），脚本源表单补 `源分组` 字段（原来硬编码 `group="脚本"`，保存时 `PUT /sources/script/:id` 一并更新）
- **书源编辑页新增「分类」区块**（位于**搜索与详情之间**）：`exploreUrl`（每行 `分类名::分类地址`，可含 `{{page}}`）+ `ruleExplore` 的列表/书名/作者/封面/详情地址（留空复用搜索规则）。填了才会出现在「探索」页
- **探索页不再过滤书源**：`GET /api/sources/explore` 返回**全部启用的源**（以前只返回能解析出分类的，新建/导入完分类没填的源直接消失）；前端默认选第一个有分类的源，选中无分类的源时显示「还没有探索分类 → 书源列表 → 编辑 →「分类」填 exploreUrl」，脚本源提示暂不支持
- **探索页顶栏拆两行**：①`← 书架` + 标题独占一行 ②书源 select + 分类胶囊一行；分类横滚**隐藏滚动条**（`no-scrollbar`）；搜索页同样把 `← 书架` 提到第一行，输入框 + 搜索按钮第二行
- **书籍详情页定高布局**：`flex h-dvh flex-col overflow-hidden`，信息/按钮/缓存 `flex-none`，目录区 `min-h-0 flex-1` **内部滚动并隐藏滚动条**，分页条 `flex-none` **贴在底部**（不再被几千章目录推到页面末尾）；翻页/切排序后目录回到顶部
- **阅读器 PC 左栏补「返回」**：`返回 / 书架 / 书源 / 目录`，返回在最前面（PC 没有手机顶栏，原来只能靠浏览器后退）
- 截图核对（1280×800 / 390×844）：书源列表分组角标、「分类」区块顺序、探索分类横向滚、详情页目录滚动 + 分页贴底、PC 左栏返回，`bun test` 83 全绿、`bun run check` 通过

## 2026-10-30

- **规则导航链压缩**：`legadoToOurs` 自动把 `.find('sel')`/`.eq(n)`/`.first()`/`.last()` 并进选择器（空格相接、`:eq(n)`），整段引号包裹——`p.eq(1).find('a').text()` → `'p:eq(1) a'.text()`，`.itemtxt.find('p').eq(1).find('a').text()` → `'.itemtxt p:eq(1) a'.text()`；children/parent/next/prev 与取值调用断开保留，相对链开头的 `.eq` 不压缩；幂等（存量已转换规则同样吃进去）。依据：`:eq(N)` 与 `.eq(N)` 同为结果集全局索引（cheerio 1.2 实测单/多容器一致）+ 引擎按项求值
- **`.trim()` 后处理**：跟在 `.text()`/`.textBlocks()`/`.attr()` 等取值调用后；无参=去两端空白，`.trim('简介：')`/`.trim('作者：')` 再去两端字面量（标签前缀清理）。引擎 `splitLatestChapter` 互换取值调用时保留尾部 trim 链
- **书源编辑表单折叠**：左栏规则源 基本/搜索/详情/目录/正文 区块改为折叠面板（缺省展开），点标题行收放，箭头旋转 + 高度 200ms 过渡（grid-rows 0fr↔1fr），收起不丢表单值

- **浏览器抓取远程化**：`browser.ts` 不再本地拉起 chromium，改为 `chromium.connectOverCDP` 连接部署好的 `kasmweb/chrome` 容器（compose 见 `notes/docker/chromium-vnc`），默认 `http://127.0.0.1:9222`，`CDP_URL` 环境变量可覆盖
  - 持久化 profile 移到容器侧（`./profile` 卷），cookie 验证一次全后续复用；人机验证可开 VNC 网页（`:6901`）在同一窗口手动完成
  - **绝不能 `browser.close()`**（共享实例，close 即断连清上下文）：`closeBrowser()` 只关本进程打开的 tab 并丢弃连接；容器重启后自动重连
  - headed/headless 双模式、channel 探测、UA 覆写、本地 profile 锁全部删除——远程即真实 Chrome（实测 `navigator.webdriver=false`）；`runWithBrowserMode` 随之移除，`books.ts` 调用点改为直接调用
  - supervisord 示例环境变量 `BROWSER_HEADLESS` → `CDP_URL`；EADDRINUSE/profile 锁等历史退出问题随远程化消失

- **修复「搜索 HTTP 500、详情却正常」**：根因是站点换域名的 301 Location 是绝对路径且不带查询串（`www.sudugu.org → www.shudugu.org → www.suduguu.com`，`?key=` 被丢），跟随重定向后落到新域名的空参数搜索页 → 500；详情/目录靠 path 不靠 query，所以不受影响。`fetcher.ts` 加兜底：GET + 无 body + 跨域名跳转 + 最终 URL 无查询串 + 响应 ≥400 时，用「最终域名 + 原查询串」重试一次（命中打 warn 日志）；同域名重定向与 POST 不触发。HTTP 报错信息补上最终 URL（原来只有 `HTTP 500 · utf-8`，看不出落在哪个域名）。新增 `test/fetcher.test.ts` 4 例（真实本地 server 模拟跨域名丢参），57/57 通过
- **书源「速读谷」域名更新**：`www.sudugu.org` → `www.suduguu.com`（bookSourceUrl / searchUrl），旧域名现在靠上面兜底也能work，但存库的书 URL 直接指向新域名更稳（改前已备份 db 到 `/tmp/book.db.bak.*`）
- **探索（分类浏览）**：书架顶栏新增「探索」入口，新页面 `/explore` 上下结构——顶部书源 select + 分类按钮单行横滚，下方 `flex-1` 滚动书籍列表 + 底部翻页（空页即到底）；点卡片与搜索页一致跳 `/preview`
  - 后端：`parseExploreGroups`（exploreUrl 的 `标题::模板` / 旧式 `标题,http…` / 裸模板行，JS 生成的不支持）+ `exploreSource`（复用 buildReq 替换 `{{page}}`，`ruleExplore` 缺省回退 `ruleSearch`，搜索/探索共用 `mapBooks` 字段映射）；路由 `GET /api/sources/explore`（探索源清单）+ `GET /api/sources/:id/explore?url=&page=`；`normalizeSource` 补上 `ruleExplore` 组的规则转换
  - 前端：`Explore.tsx`（列表区 `min-h-0 flex-1 overflow-y-auto`，换源/分类/页自动回顶；select 同输入框 16px 规则）；Shelf 顶栏加「探索」；App 路由 `/explore`
  - 实测速读谷：14 个分类，玄幻第 1/2 页各 10 条，书名/作者/链接/封面解析正常；新增 `test/explore.test.ts` 8 例，65/65 过

## 2026-10-30

- **预览即入库：书籍页与预览页合一**（数据模型 v1 迁移）
  - `books` 去掉 `user_id` 改为**全局唯一的书**（唯一键 `(book_url, source_id)`）；新增 `shelf(user_id, book_id, created_at)` 书架关联表；`progress` 主键改为 `(user_id, book_id)`——书是共享的，进度各人一份
  - 启动时按 `PRAGMA user_version` 幂等迁移存量数据：同一 (book_url, source_id) 的重复书籍合并（保留章节最多的一行），旧行的书架/进度迁到保留行，全程单事务 + `foreign_keys` 临时关闭；本地实测 6 本书 → 5 本、shelf 6 行、progress 3 行全对
  - 新接口 `POST /api/books/import`：搜索/探索/调试页点开书先入库（目录后台补），拿 id 直接进详情页；`POST /api/books/:id/shelf` 加书架、`DELETE /api/books/:id/shelf` 移出（`DELETE /api/books/:id` 保留为别名）
  - 详情页（`/book/:id`）未收藏时按钮是「＋ 加入书架」，收藏后是「移出书架」，移出后留在本页不跳走；`/preview` 退化为「入库 → replace 跳详情」的兼容入口
  - 读接口（详情/目录/正文/刷新/缓存/换源/编辑）不再按用户过滤，只有书架列表和进度按 uid
  - **换源**改为原地改行 + 目标书已存在时合并 shelf/progress 再删目标行，避免撞 `books_url_src` 唯一索引；书架、进度、书籍 id 全程不变
- **每日孤儿清理**：`CLEANUP_INTERVAL_MS`（默认 24h，0 关闭）扫「没有任何 shelf 引用且入库超过 24h（`CLEANUP_GRACE_MS`）」的书，删 books/chapters/progress，并按 `sha1(bookUrl)` 释放正文缓存与 cache_jobs；顺带清掉没有任何书引用的孤儿缓存目录（换源残留）。书籍巡检也改为只巡检书架里的书
- **探索页**：书源 select 与分类**左右排列**在同一行（返回 | select | 分类横向滚动），不再各占一行；点卡片 = 入库后进详情页
- **书籍详情目录分页**：页码改为 select，几千章可直接跳到最后一页
- 测试 74→83（新增 `test/shelf.test.ts`：加/移书架、书架隔离、进度按用户隔离、孤儿清理）；`bun run check` 通过

## 2026-10-29（续 6）

- **重启仍报「端口 8094 被占用」：定位到进程树 + 退出流程两处**
  - 真凶不是 chromium 本身（浏览器是客户端，不监听端口），而是 `supervisord → bun run start → bun run src/index.ts` 的**两层进程**：SIGTERM 只打到 wrapper，真正监听端口的子进程被收养继续跑；旧实例不退，新实例永远 bind 失败。日志特征：`waiting for reader to stop` × 5 → `SIGKILL` → `reaped unknown pid ...` → 新 pid 立刻 EADDRINUSE
  - `src/index.ts` 退出流程改为固定顺序：`server.stop(true)`（端口立刻释放）→ `await closeBrowser()`（≤2.5s）→ `exit 0`，另有 4s 兜底强退
  - `src/source/browser.ts` 新增可 await 的 `closeBrowser()`：真正关掉持久化 context 再退出，避免 chromium 子进程被 init 收养后继续占用 `data/browser-profile` 锁、甚至带着继承来的监听 fd 不放
  - 端口绑定加**重试**（`BIND_RETRIES`，默认 3 次 / 1s 间隔），吃掉旧进程刚退出那一小段释放窗口；仍失败时打印 `ss -lptn` / `lsof -i` 查到的占用者再 exit 1
  - `docs/design.md` 新增「五、部署与运维」：supervisord 用 `command=bun src/index.ts` + `stopasgroup/killasgroup`，别再套 `bun run start`
  - 实测：同端口第二个实例会打 `端口 8098 被占用，1s 后重试（1/3）`→（2/3）→ `监听失败…` 后 exit 1，第一个实例不受影响；测试 74 全绿，`tsc --noEmit` 通过

## 2026-10-29（续 5）

- **启动顺序调整：先监听端口，再做耗时初始化**（重启失败的根因）
  - `Bun.serve()` 提到最前，`listening` 日志紧跟其后；脚本源落盘重建（逐条查库 + 读写文件 + 编译校验）与书籍巡检注册改为**监听成功后延迟 1s** 执行——以前它们在 `Bun.serve` 之前启动，端口就绪被推迟，部署脚本/反代的健康检查等不到端口就判定「启动失败」并杀进程
  - 延迟期间若有请求打到脚本源，`ensureScriptFile` 仍会惰性补出单个脚本，不必等全量重建
  - 端口占用不再抛整段栈：改为一行 `端口 8095 监听失败：…（是否已有实例在运行？）` 并 `exit 1`
  - 补 **优雅退出**：SIGTERM/SIGINT 时 `server.stop(true)` 立即释放端口再退出，避免重启时新进程 bind 撞上旧进程还没退干净的 EADDRINUSE
  - 实测（本地 8095）：`listening` → 1s 后落盘/巡检日志；占用端口时一行明确报错；退出后端口立即可再次绑定

## 2026-10-29（续 4）

- **支持 Legado 的 `text.xxx`（按文字找元素）**：`text.下一页@href` 以前转换器原样保留（CSS 无文本伪类），选择器无效 → 正文翻页静默失效，next 永远取到空
  - 转换 `text.xxx` → `*:contains("xxx"):not(:has(*:contains("xxx")))`：取「自身含该文本、子孙不再含」的最内层元素，近似 `//*[text()="xxx"]`；不加最内层限制会连 body/html 一起命中
  - 支持索引写法 `text.下一页.-1@href`；中间段也能用（`class.pager@text.下一页@href` → `.pager.find('*:contains(...)')`）
  - `attr('href')` 求值时若命中元素自身没有 href（如 `<a href><span>下一页</span></a>` 命中 span），向上取最近带 href 的祖先，取文本时行为不变
  - **存量兼容**：老转换器把规则原样存成了 `text.下一页.attr('href')`，现在 `normalizeSource` 会识别「text.段 + 已是 v2 调用链」并替换成正确选择器；脚本源 `runtime.ruleText/ruleSel` 也统一先过 `legadoToOurs`，已生成的旧脚本不用重新生成即可恢复
  - 前端正文分组「章节内翻页」提示补一行 `text.下一页@href（按文字找，Legado 写法）`
  - 测试 69→74（规则转换/求值/幂等/存量、规则源三页翻页、转换器脚本一致性、旧脚本存量兼容）

## 2026-10-29（续 3）

- **调试日志按「一行一条」输出**：详情解析后不再把书名/最新章节/目录地址拼成一行，改为逐条推送——`书名:` `作者:` `封面:` `简介:` `最新章节:` `目录地址:`，缺失项标 `⚠️未取到`，一眼看出哪条规则没配好（规则源与脚本源 `getDetail` 均如此）
- **没翻页也打日志**：目录/正文以前只在「有翻页」时输出过程日志，单页章节或规则没命中时一片空白，分不清是「本来不分页」还是「规则没配」
  - 目录：`目录无翻页：未配置 nextTocUrl（按单页处理）` / `目录无翻页：下一页规则未命中链接…` / 多页结束时 `目录翻页结束：第 N 页没有下一页链接`
  - 正文：`正文无翻页：未配置 nextContentUrl（按单页处理）` / `正文无翻页：nextContentUrl 未命中下一页链接…`（脚本源为 `源未返回 next`）/ 多页结束时 `正文翻页结束：第 N 页…`
- `test/content-paging.test.ts` 补 3 例（单页目录、翻页规则未命中、详情字段分行），测试 66→69

## 2026-10-29（续 2）

- **书源规则支持章节内翻页（正文分页）**：很多站点正文一页放不下、末尾带「下一页」，现在可配置
  - 规则表单「正文」分组新增 **章节内翻页**（`ruleContent.nextContentUrl`）——之前引擎支持但表单没有输入框，等于配不了
  - 两种写法：下一页链接 `'.bottem a:eq(3)'.attr('href')`（取到空即结束、地址已抓过即停、上限 50 页）；分页地址有规律时用 `{page}` 模板 `{{bookUrl}}##_?\d*\.html$##_{page}.html`（首次求值识破为模板，之后不依赖页内链接，按页码 2,3,4… 展开）
  - `{{bookUrl}}` 在正文里语义是**当前页地址**（base 传本页 URL）；模板 URL 不过 `new URL()`，避免 `{page}` 被编码成 `%7Bpage%7D`
  - **收口**：新页正文与上一页完全相同 → 判定站点对任意页码返回同一页，停止（模板盲试必须靠这条）；第 2 页起失败保留已抓页，不整章报废
  - 脚本源 `getContent` 返回的 `next` 同样支持 `{page}` 模板；第 2 页起抓取失败改为保留已抓部分（原来整章失败）
  - 转换器：`nextContentUrl` 生成 `{text, next}` 时把 `res.url` 作为 `ruleText` 的 base，`{{bookUrl}}` 语义与规则引擎一致
  - 新增 `test/content-paging.test.ts`（10 例）+ 转换器一致性用例（测试 56→66）

## 2026-10-29（续）

- **阅读器 PC 右下设置钮不再被底栏压住**：右侧浮动栏底距由 12px 抬到 56px（`bottom-14`），底栏约 33px 高，原来设置钮下半截被盖住
- **章末衔接条可点**：正文末尾 `— 本章完 · 下一章继续 —` 改为按钮，行为与底栏「下一章」一致（含末章提示）；点击 `stopPropagation`，避免顺带切换工具栏
- **书籍详情页按钮排与书源标识**：开始阅读/继续阅读不再 `flex-1` 拉满，与移出书架/检查更新/编辑一样按内容定宽、**整排左对齐**；缓存信息与缓存全本/停止/释放从页头移到**阅读按钮下方一排**，该排左侧显示**本书所属书源名**（前端靠 `GET /api/books/:id` 新增的 `sourceName`）

## 2026-10-29

- **脚本源落盘改为「自动生成」**：`data/sources/{id}.js` 只是产物，数据库 `code` 列才是真相
  - 启动时 `materializeScripts()` 扫描 `type=script` 的源，文件缺失或头部不是相对路径 → 按 `code` 重新生成（日志「脚本源落盘重建 n/N」）；删掉整个 `data/sources` 重启即可恢复
  - 运行时 `loadInst` 前先 `ensureScriptFile()`：文件被删也当场补出来，不用重启；调用方没带 code 时回查数据库
  - 不再做「路径自愈」（改旧文件里的路径），一律按 `code` 重新生成
- **修复脚本源跨平台加载失败**：脚手架曾把保存时那台机器的绝对路径写死（`file:///D:/projects/bun-reader/src/source/runtime.ts`），随库搬到 Linux 后被解析成 `/D:/projects/...`，定时巡检报 `Cannot find module ... imported from data:text/javascript`
  - 脚手架改为**只写相对路径** `"../../src/source/runtime.ts"`，数据文件从此机器无关
  - 加载时把该说明符改写成本机 `pathToFileURL(runtime.ts)`；runtime 位置按 `BUN_READER_RUNTIME` → `import.meta.dir` → `PROJECT_ROOT/src/source` 依次探测
  - 新增 `test/script-runtime-path.test.ts`：文件缺失自动生成、老格式按 code 重建、无 code 明确报错、启动扫描幂等（测试 51→56）

## 2026-10-28（续 3）

- **书源列表页与编辑页拆分**：`/sources` 现在是列表页（顶栏左=返回书架 icon、右=新建；每行=源名称+角标+该源书籍数+调试 icon+删除 icon，筛选/导入/导出也移到这里）；`/sources/new` 新建、`/sources/:id` 编辑，`?tab=debug` 直接从调试进入（列表的调试 icon 就带这个参数）；新建保存后 `history.replaceState` 把 URL 换成 `/sources/:id`（保留 `/reader` 前缀、不进历史）
- **`GET /api/sources` 增加 `bookCount`**：按 `books.book_url` 去重统计该源下书籍数
- **危险操作统一确认弹层**：新增 `web/src/Confirm.tsx`（`useConfirm()`），替换书架移出、详情页释放缓存/移出书架、书源删除、阅读器换源的 `window.confirm`（iOS PWA 下 confirm 样式不可控、可能被静默吞掉）；`desc` 写明影响范围与能否恢复；书源编辑页带未保存改动返回列表也会先确认

## 2026-10-28（续 2）

- **修复 iOS 升级后朗读只耳机有声**：iOS 上 Web Speech 走环境音（ambient）会话，侧边静音开关打开就无外放、耳机仍正常。新增 `web/src/tts-audio.ts`：朗读期间 `navigator.audioSession.type = "playback"`（iOS 17+）+ 循环播放 1s 静音 WAV 兜底抬会话；停止/读完/报错/离开阅读器时归还，章节自动续读期间保持不清理。仅 iOS 生效

## 2026-10-28（续）

- **新增定时巡检任务（后端）**：服务启动后启用后台定时器，默认每 6 小时（`UPDATE_INTERVAL_MS`，置 0 关闭）遍历全部书籍逐本重抓目录比对章节数；仅新增章节才置 `updatedAt`（影响书架「最近更新」排序）。复用检查更新逻辑，按书源限速器限流、两本间隔 800ms；用户本地上传封面（data: 开头）不被源站封面覆盖
- **新增书籍编辑（封面/元信息）**：`PATCH /api/books/:id` 仅更新传入字段，封面校验 data: 图片（≤2MB）或 http(s) URL；书籍详情页加「编辑」按钮 → 底部弹层，书名/作者/简介/最新章节文本框 + **封面 URL 输入与上传图片**（canvas 压缩至 360px JPEG 转 dataURL 预览），保存后重加载

## 2026-10-28

- **阅读器导航去重**：顶栏与 PC 左栏移除「首页」入口——首页路由 `/` 即书架，两个入口指向同一页面功能重叠；现为「返回 + 书架/书源/目录」
- **目录弹层点透彻底修复**：采用**结构层根治**——目录/换源弹层改为头部（标题+关闭钮）与列表上下排列、列表内部滚动（`flex h-full flex-col`，列表区 `flex-1 overflow-y-auto`），「×」下面是面板容器而不是章节行，点透无从发生；当前章居中定位不变（`tocRef` 指向列表滚动容器）。`SheetClose`（touchend preventDefault）与时间戳护栏（`tapGuard` 500ms，兜底「关闭后合成 click 重定位到弹层外元素」的极端场景）保留作双保险
- **朗读（TTS）增强**：
  - **选中即起点**：正文中选中文本后点「朗读」，从选中所在句开始读（Selection 偏移映射到段落/句下标）；无选中则维持原「从当前可视位置开始」
  - **语速/发音人改动下一句生效**：每句创建 Utterance 时从 `prefsRef`/`voicesRef` 实时读取偏好（原来在开始朗读时闭包捕获，改设置不生效），调整后当前句读完即换新值，无需停止重启
  - **发音人过滤 Eloquence 系列**（iOS 内置机械音）；系统里新下载的中文发音人（增强版/Siri 声音等）随 `voiceschanged` 自动出现在列表，直接可用
  - **同名发音人去歧义**：「婷婷」与「婷婷优化版」等两条语音 `name` 相同（只有 `voiceURI` 不同）时不去重，改为从 URI 提取标签区分（enhanced→优化版 / premium→高级版 / siri→Siri / compact→标准版，兜底取 URI 末段）；另按 voiceURI 整体去重防重复条目
- 设计文档同步：§3 导航工具栏（去首页）、§6 朗读（选中起点/实时偏好/发音人过滤）、§9 弹层关闭（时间戳护栏两层防线）

- **设置功能改版**：设置弹层**遮罩去掉背景色**（透明点击层，面板保留主题背景，不再整屏压暗）；主题**移除「纯黑」并下线整个自定义主题**（色相圆盘/透明度一并移除，历史遗留取值自动落到暗色）
- **数据层收敛**：`db.ts` 移除启动期 `ALTER TABLE` 补列代码（users.nickname/avatar、books.updated_at、sources.type/code 已并入 `CREATE TABLE`，存量库已手动迁移过）——表结构以 CREATE 语句为唯一事实来源，启动更快、日志更干净
- **朗读卡死自愈**：修「点朗读一直没声音、刷新无效、重启浏览器才恢复」的 Web Speech 引擎假死——①打断统一先 `resume()` 再 `cancel()`（paused 队列直接 cancel 无效，假死最常见成因）；②持有当前 Utterance 引用防 GC（无声且 onend 不触发的 Chrome 旧 bug）；③起播看门狗：3s 无 onstart 自动 cancel 重试本句一次，仍失败提示重启浏览器；④onend 丢失时按文本长度估时自动放行下一句，朗读链不中断

## 2026-10-27

- **PWA 发版不生效修复（Cloudflare CDN + NAS nginx）**：根因是 /reader 静态文件由 NAS nginx 直接服务且从不发 Cache-Control，Cloudflare 默认按扩展名缓存 js——sw.js 被边缘缓存旧版后，浏览器每次导航都拿不到新 SW，更新检测永不触发，index.html 被 SW precache（NavigationRoute）一直供旧页。修复：nginx 按 `/reader/assets/*`（内容 hash，一年 immutable）与 sw.js/index.html/manifest/workbox（no-cache）分层发缓存头（配置见 design.md §9）；后端 `cacheStatic`/`noStore` 兜底（/api、/auth 及网关别名 no-store）。**发版后需在 CF 清一次缓存（至少 /reader/sw.js），此后不会再犯**

- **账号体系扩展**：users 表加 nickname/avatar 列（存量库自动补列）；新增 `PUT /auth/profile`（昵称/头像，头像为前端 canvas 压缩的 128px dataURL，≤300KB）与 `PUT /auth/password`（验旧密码改新）；`/auth/me` 返回昵称与头像
- **书架页**：右上角账号区——未登录显示「登录」按钮，登录后显示头像圆钮，下拉含昵称/设置/退出登录；移出书架支持**长按**（移动端无右键），长按后吞 click 不误进详情；书架列表加加载中状态
- **账号设置页（/settings）**：上传头像（本地 128×128 方裁压缩预览）、改昵称、改密码；保存后书架头像即时刷新
- **书籍详情页**：开始阅读/移出书架/检查更新三按钮一排放卡片下方（左图右文结构不变）；缓存信息与缓存全本/停止/释放移到页面右上角；目录**分页每页 100 章**（首次载入定位到「上次读到」所在页），并加目录加载中状态
- **阅读器点透修复**：目录/换源/设置弹层的关闭按钮改用 `SheetClose`（touchend preventDefault 吞合成 click），修掉移动端点「×」误触发下方章节跳转的 bug；滚动收尾（位移>10px）不当作点按
- **搜索页**：`← 书架` 移到左侧；输入框加 × 清空；输入框字号改 16px（text-base）修掉 iOS 聚焦时页面放大；登录/设置页输入框同步 16px
- **阅读器目录居中定位**：打开目录弹层时把当前章自动滚到列表竖直中央（用容器与行的 rect 差值算 `scrollTop`，不用 `scrollIntoView`，避免连带滚动正文阅读位置）；目录异步到达后再定位一次；当前章行加 amber 淡底 + 中等字重，居中后仍能一眼锁定
- **刷新本章旋转动画**：强制刷新（`?refresh=1`）请求期间图标匀速旋转并禁用重复点击，返回即停；旋转施加在图标 `<span>` 上，按钮位置不跳
- **设计文档**：第四部分新增 §9「目录弹层定位与操作动效」（含点透修复模式），§8 目录条目同步指向；第一部分认证/数据模型/前端页面章节随账号体系与页面改版更新

## 2026-10-26

- **调试面板实时化**：调搜索/调书籍统一走一条 SSE 流；底层日志（浏览器启动、人机验证等待、脚本源 `log()`）经 `runWithLogSink` 实时并入；3s 无事件推 `tick` 心跳，前端显示「运行中 · Ns」；SSE 响应加 `X-Accel-Buffering: no`（反代不再缓冲）。此前浏览器启动等长耗时步骤完全没有日志，表现为「等很久然后一次性刷出来」
- **调书籍显示作者/封面**：详情一解析完就推 `bookinfo` 事件（不再等目录+正文跑完），右侧渲染书籍卡片（封面/书名/作者/最新章/简介）；取不到时标「未取到」并提示对应规则名，不再只看到「佚名」
- **API 网关前缀**：前端所有请求统一加 `/gw/reader` 前缀（`api.ts` 的 `API_BASE`，可用 `VITE_API_BASE` 覆盖，置空串直连同源 `/api`）；vite dev 代理 `/gw/reader` → `http://192.168.1.124`（路径原样保留，网关不剥前缀）；后端补 `/gw/reader/api`、`/gw/reader/auth` 别名路由（与 `/api`、`/auth` 等价，网关直接转发也能命中）
- **书架排序 tab**：默认「最近阅读」（按进度更新时间降序），可切「最近更新」（按书籍内容更新时间降序，卡片显示更新日期）；新增 `books.updated_at` 列（首次建目录 / 检查更新发现新章节时写入），存量库启动时自动补列并回填
- **书籍详情页**：封面垂直居中；「检查更新」按钮移到作者名右侧（缓存条只留缓存操作）
- **阅读器**：设置图标改齿轮；发音人列表只列中文（非中文旧设置自动清除）；上一章/下一章/目录跳章改用 `replace` 导航（返回键回书籍详情，不再退成上一章）；朗读从当前阅读位置起读，读完自动续读下一章

## 2026-10-25

- **浏览器单实例双模式**：调试/预览有头、真实抓取（目录后台补/全本缓存/正文/检查更新）无头，`runWithBrowserMode` 注入；同 profile 切换（等空闲→重启，cookie 保留），无头 UA 去 HeadlessChrome 特征
- **69书吧全浏览器链路**：全站 Cloudflare Turnstile + TLS 指纹校验（cookie 提取也不够），转脚本源四方法全走 Playwright；反自动化启动参数让 Turnstile 自动通过（webdriver 特征）；BrowserPage 页内 fetch 支持 POST（搜索表单）；fetchText 自动合并浏览器同域 cookie
- **HTTP 空闲超时放宽**：Bun.serve idleTimeout 10s→255s（目录多页翻页等长请求不再被服务端掐断）
- **阅读器 UI 细化**：底部细线改为章内滚动进度（滚到底 100%，不同步后端）；手机底栏去掉设置（入口移右侧按钮组）；PC 两侧菜单 ≥900px 贴正文边缘；浮动圆钮加半透明底色描边；新增阅读器 UI 设计规范（docs/design.md 第四部分）
- **正文段落换行**：规则引擎新增 `.textBlocks()`（最内层块级元素、嵌套 p 去重、br 转换行、跳过裸广告文本）；思兔/幽香两源规则与脚本已迁移
- **header 统一对象化**：normalizeSource 宽松解析字符串 header（容错 devtools 复制片段）入库为对象；修复思兔坏 JSON header、幽香脚本源 headers 二次编码（展示/生成代码/运行时三处 + 存量数据）
- **进度上报策略**：进章/跳章立即上报；阅读中 5s 定时比对、变化 ≥0.5 才发；滚动只更新细线不发请求
- **阅读抓取计入限速**：正文路由 cache miss 走同源 RateLimiter，与全本缓存共享预算
- **Playwright 导航竞态修复**：page.content() 导航中报错改为等 load 重试（safeContent）
- **幽香书房 Playwright 化**：browser.ts 有头浏览器（持久化 profile 自动存 cookie、Chrome/Edge/chromium 探测、WAF 验证码等待人工通过）；目录抓取走浏览器驱动加密 AJAX，超时放宽 600s
- **缓存自适应限速器**：滑动窗口计频（成功数/60s），失败减半且 high 不可触及，仅「前面成功后失败」才减频；频率按书源持久化 rate_states 表
- **进度/布局/日志**：缓存章节日志回归后端（data/logs）；阅读器工具栏悬浮定位（正文铺满不位移）；书籍详情重排（封面左信息右、缓存条居中）
- **阅读器交互与主题**：chrome 点击正文显隐、主题 6 预设 + 自定义色/透明度、行距加减按钮、语速 0.5–1.5、设置 localStorage 持久化
- **脚本源表单制**：四方法各一表单项（留空=未实现），保存时 formToCode 合并生成 class；存量源恢复 rules 模式不迁移
- **脚本书源引擎上线**：runtime 注入 API + class 加载器（data:URL 直载避 Windows 竞态）+ facade 分流 + 规则→JS 转换器（产出与规则引擎一致）
- **缓存限速**：250ms→1s→自适应（失败翻倍退避）；跳过阅读时已落盘章节不重复请求

## 2026-10-24

- **书源规则语法 v2**：链式调用风格（`h1.text()`/`.attr('href')`/`.find('a')`），去掉 @ 分节器；normalizeSource 幂等迁移，存量源自动兼容；`:eq(N)` 原生透传、选择器引号包裹
- **目录翻页增强**：`{page}` 模板翻页 + 由最新章节链接反推最大页码（精确抓 1..max 不盲试）；最新章节双取（URL 推页码 / 标题入库展示）
- **全本缓存**：后台批量抓取任务（cache_jobs 表、contentKey 共享、可停止）、缓存绿点、释放缓存
- **M3 核心阅读**：聚合搜索 SSE、书架/目录/正文磁盘缓存/进度 API、阅读器（滚动模式/菜单/设置/预加载/TTS/占位刷新提示）
- **换源**：阅读器内换源面板（选源→书名搜索→一键换源，进度保留）
- **加书架秒回**：books 表直接落库，目录后台异步抓取
- **Web 部署细节**：/reader 前缀（Hono 302 无尾斜杠兼容）、vite 局域网访问、BrowserRouter basename
- **正文分页合并**：nextContentUrl 翻页拼接 + 4xx/5xx 重试退避（1s/2s/4s）
