# 参考项目：桌宠的美术与骨骼

> **Xinglong Runtime 实现状态（2026-11-09）：** Pet 源码现已具备可选且经过校验的角色动画数据格式、纯关键帧与层级求值器，以及 Canvas2D 姿态矩阵绘制路径。循环轨道在首尾关键帧未覆盖完整周期时会跨周期插值。未声明 `model.animation` 的现有皮肤仍保持静态。本 Worktree 尚无 Xinglong 生产分层素材或已核验 Pivot，因此本次实现不启用或宣称通过星珑动画播放、Zero Pose、Tail Sway 和原生窗口点击区域验证。

`lattice.pet` 的素材不是我们画的。这一页记三件事：**素材从哪来、许可到哪儿、骨骼怎么在棂里跑起来**。
先读结论：

[Local development path omitted from public archive.]
- 更早还有一份 **DaFeiYu-ZhuoChong-Alpha**（`github.com/kiven72/DaFeiYu-ZhuoChong-Alpha`，
[Local development path omitted from public archive.]
  只当参考留着。
- **鲸鱼贴图不在任何一个开源许可里**（见 §4）。它们曾经被提交进仓库（`git ls-files
  public/widgets/lattice.pet | grep -c png` 数出来是 **84 张**，`dist/` 里也有），
  这是 LAT-0041 §1.1 记下来的那条矛盾；现在已从工作树移除，只留在 `pets/` 里，**不进 git**。
  历史里还在 —— 要真正清掉得改写历史，那是另一件事。

---

## 0. 两个上游

| | DaFeiYu-ZhuoChong-Alpha | Coopanion |
| --- | --- | --- |
| 是什么 | 同一套鲸鱼美术的 Electron 44 外壳，`pet-core.js` + `whale/figure.js` + `rig/` | 完整的桌宠项目：`web/kit/rig.js`（WebGL2）、`web/kit/body.js`（54 KB 状态机）、`web/whale/figure.js`、`web/coo/`（另一只角色） |
| 代码许可 | MIT（`Copyright (c) 2026 Phantivia`），自称 Coopanion 的离线衍生版 | **AGPL-3.0-or-later**，`LICENSE` 里写明覆盖"整个仓库、含它的各个 package" |
| 角色 | 只有鲸鱼 | 鲸鱼 + Coo（Coo 是**纯程序化**画的，没有任何贴图） |
| 现在的用途 | 只读参考（`canvas-rig.js` 77 行是读它最省时间的入口） | **`lattice.pet` 的 `model.json` / 贴图 / 三套服装都从这里来** |

克隆踩过一条：这台机器上 HTTPS 会 `curl 56`（连接被重置），**用 SSH 克隆**。`git clone` 退出码 1
是 stderr 的噪声，文件是齐的。

---

## 1. 骨骼长什么样

三层，互相之间只有窄接口（Coopanion 形状相同，只是底层换成了 WebGL2）：

```
body.js / pet-core.js   状态机 + 物理 + 表情语义
   │  figure.draw(ctx, face, frame)
   ▼
whale/figure.js   25 个部件的变形参数、11 个弹簧、程序化画脸
   │  createRig(canvas, {parts, deformers, view})
   ▼
kit/rig.js        WebGL2 网格变形；canvas-rig.js 是 Canvas2D 版
```

**不是骨骼蒙皮。** 一个部件 = 一张 PNG + 一个均匀网格（`grid: [8,12]`）+ 一个矩形（`box`）。
每帧对每个顶点跑一条**变形器链**：

- `rot`：`p' = pivot + t + R(a)·S·(p − pivot)`（身体、四肢、尾、鳍、呆毛）
- `warp`：`p' = p + fn(u, v)`，`u/v` 是点在矩形内的归一化坐标（头发、裙、头部视差）

25 个部件合计约 1000 顶点 / 1450 三角形。**没有顶点数据落盘** —— `model.json` 只存
`box + grid + z + parent + tex`，网格是启动时现算的。所以一整套 rig 只要 8 KB 描述。

**弹簧是标量的，不是质点链。** 每个通道只有 `x` 和 `v` 两个数（半隐式欧拉），
"头发像一串珠子"来自网格细分 + warp 场按 `v^1.6` 加权，不是物理模拟：

```js
this.v += ((target - this.x) * k - this.v * c) * dt;
this.x += this.v * dt;
if (Math.abs(this.x) > lim) { this.x = Math.sign(this.x) * lim; this.v = 0; }  // 防翻折
```

**表情不是换整张脸。** 睁眼三件套（眼白 / 虹膜 / 睫毛）画进一张 390×252 的离屏 canvas，
再用二次曲线（`feat[*].lidFit`）把眼睑以上 `destination-out` 擦掉 —— "半闭眼、眯眼"都不需要贴图，
6 种极端表情（happy / sleep / drag / love / dizzy / surprised）才有整只眼的贴图。

---

## 2. 在棂里怎么落地（已实现的部分）

| 上游的做法 | 棂里的做法 | 为什么 |
| --- | --- | --- |
| 每帧按包围盒 `setBounds` 裁窗口 | **不动窗口形状**，一次 `window.setRegion` 裁出轮廓，走动 = 整个窗口平移 | 每帧调 Win32 重建区域会掉帧；区域相对窗口是常量 |
| `setIgnoreMouseEvents(!interactive, {forward:true})` | 不需要：区域外的像素**根本不存在** | `SetWindowRgn` 连命中测试一起裁了 |
| 主进程 `screen.getCursorScreenPoint()` 拖动 | 组件自己算位移 → `window.moveBy`（主线，见 WIDGET_SPEC §2.6） | 宿主页看不到沙箱 iframe 里的指针 |
| 常驻 rAF 自循环 | 画帧用 rAF；**心跳类判断**走 `schedule.every`（INV-10） | 窗口不可见时整条时间轴要能停 |
| `localStorage` 存偏好 | 清单的 `config`（按实例）+ `storage` 桥 | INV-5 / 13 |
| `pet://local/` + CSP | 平台已经包好（`protocol.rs` / `csp.rs` / `egress.rs`） | — |
| 托盘 / 自启动 / 单实例 | 平台已经有，组件别再要 | — |

五处**必须改**的地方，都是"沙箱里没有宿主 DOM"造成的：

1. **整身变换**原本是 `setAttribute('transform')`；canvas 里自己 `setTransform`，并把逆变换留着 ——
   命中测试（点她身上 / 点气泡）和气泡定位都靠它。
2. **后端**：上游默认 WebGL2 且没有降级路径。我们**直接只做 Canvas2D**：实测整只 26 部件 / 560×560
   一帧 **3.46 ms**，60 fps 够用 —— 换来的是不用在 WebView2 里赌 WebGL2 可用。
3. **资源**：沙箱文档是 **opaque origin**，`getImageData` 抛 SecurityError、`fetch` 自己的 JSON 也受限，
   所以骨骼和轮廓都在**构建期**算好，以 `art/rig-data.js`（`window.__PET_RIG_DATA = {model, masks}`）
   这种 classic script 交进去。
4. **窗口尺寸固定**（**420×340**，最小 340×280；0.9.1 之前是 560×420），不像上游窗口跟着宠物裁。所以 canvas 铺满窗口，
   宠物在窗口里的位置由 `figure.layout()` 自己算：`S=0.19`、脚底 `y=1363`、
   `U(x)=128+(x−650)·S`、`V(y)=256−(1363−y)·S`。
5. **轮廓**要按服装算（披风的围巾、店员的马尾都伸出身体），所以 `art/build-masks.py`
   对每套服装跑一遍并集：`MARGIN=6` rig 单位、`GRID=6`、`ALPHA=8`、`SCALE=2`。

---

## 3. 素材现在放在哪

桌宠**不再是组件**（[LAT-0041](./design/LAT-0041-desktop-pet-as-platform-feature.md)），
素材也跟着从 `public/widgets/lattice.pet/` 搬进了**皮肤目录** —— 平台自己的那套约定，
和 `pets/<id>/pet.json` 一一对应：

```
<app_data_dir>/pets/whale/          Windows 上是 %APPDATA%\com.iron-tom.lattice\pets\whale\
  pet.json                  皮肤描述符：格式、尺寸、六个姿态各画哪张脸、点她干什么
  model.json                25 个部件 + pivots + feat + outfits（3 套）
  tex/                      30 张（身体拆件，deepseek 配色）
  feat/                     25 张（表情：眼球 / 虹膜 / 睫毛 / 整张的嘴）
```

`app_data_dir` 由 Tauri 给：Windows 是 `%APPDATA%\<bundle id>`，macOS 是
`~/Library/Application Support/<bundle id>`，Linux 是 `~/.local/share/<bundle id>`。

- 合计 **1.9 MB**（55 张 PNG + 两份 JSON）。
- **这份素材不进仓库**（理由见 §4）—— 换句话说"装了才有，clone 下来没有"。
  换机器时从旧机器拷一份过去，或者换成自己的形象。
- 服装（`outfits/cape`、`outfits/crew`）**没有一起搬**：现在的渲染器只画基础那一套，
  换装属于动画那一层。要用就把这两个目录拷进 `pets/whale/outfits/` ——
  `model.json` 里那几条 `outfits` 原样有效，渲染器按 `partsFor(model, "cape")` 取。
- 换素材的三档代价见 LAT-0041 §5：**换贴图 = 只改这个目录**（不重新构建、不改一行代码），
  换结构 = 换 `model.json`，换画法 = 才需要加一个渲染器 id。

---

## 4. 许可（结论明确，别踩）

- **Coopanion 的代码是 AGPL-3.0-or-later**，`LICENSE` 开头那句把"整个仓库、含它的各个 package"
  都算进去了。`web/kit/rig.js` 之类**不要整段复制**进棂 —— 我们是按 §1 的描述重写的
  （`pet-rig.js`，接口形状按 `window.__PET_RIG_DATA` 重新设计）。
- **鲸鱼贴图明确不在 AGPL 内**：`README` 的 License 一节与
  `packages/cortico-world-desktop-pet/THIRD_PARTY_NOTICES.md` 都写明"贴图版权归原作者，
  想在别处使用请自行确认原设与各家标志的权利"。涉及的有：角色原设「溟月」（上善无形）、
  二创 ZipZipPipe、围裙上 **7 家公司的商标**。没有任何一句授权再分发。
- **Coo 的美术是 AGPL 覆盖的**（它没有贴图，是代码画出来的）—— 换句话说 Coo 反而是"能合法再用"的那一只。
- **气泡也一样是重画的，不是搬的**。它的圆角/厚描边/指向她的尾巴/投影/弹出来那一下，
  是按 `pet-app.js` + `pet.css` 里 `.bubble` 那一族规则**看懂之后用棂的令牌重写**的
  （`style.css` 的 `#bubble`、`pet.js` 的 `placeBubble`）：坐标、`clip-path` 的三角形、
  缓动曲线都是自己算的，没有一段是从上游复制的。理由和上面那条一样 —— 棂是 MIT，
  抄一段 AGPL 进来等于给整个项目换许可证。
- 所以：**代码结论可查，贴图只在本地**。素材活在 `pets/` 里、不进 git，
  仓库里那 84 张也已经从工作树移除（历史里还在，见 §3 开头那条）。
  要公开发布形象就换成原创的一套拆件 —— 按 LAT-0041 §5，那件事的成本是"改一个目录"。

---

## 5. 已经做到的 / 还差什么

已完成（**到 0.9.1**；括号里是落地的那一版）：

- **骨骼**：25 部件、网格按链变形、11 组弹簧（后发、刘海、裙、尾、双鳍、呆毛、手臂、抬头）。
- **脸**：眼睑二次曲线裁切 + 眨眼（20% 短眨，否则 2.2–5.2s）+ 腮红 + 6 种表情。
- **服装**：女仆 / 冬装 / 店员三套，切换即换件 + 换轮廓 + 换该服装自带的变形器。
- **动**：按住拖（4px 阈值、`movementX` 算位移、吃掉补发的 click）、自己散步（`roam` 三档，
  撞工作区边缘转身）、拖动时身体前倾。
- **轮廓**：`window.setRegion` 按 `masks` 出矩形，气泡打开时把自己的矩形（连同投影和尾巴
  要的那圈边距）并进去。
- **说话（0.6.0）**：`llm.chat` 走平台的 assistant（`tools: null`），key 不进组件；没配 key /
  没授权 / 老平台缺方法各有各的话，不把内部错误甩给用户。
- **气泡（0.7.0）**：圆角 16px + 2px 描边 + 指向她的两层三角尾巴 + 投影，弹出来时从尾巴尖
  弹一下；她的话是正文（逐字显示 + 闪的竖条），你的话是右边一颗无边框小胶囊；输入行是
  虚线浅槽，聚焦亮成强调色；高度随内容长、封顶五行后自己滚。
- **接地（0.7.0）**：脚下一圈径向渐变的影子（黑 30% → 透明，跟着 `view.k` 缩放）。
  上游的 Coo 也是这么干的（`body.js` 的 `shadowEl`）—— 一只剪贴画有没有影子，就是
  "站在桌面上"和"贴在壁纸上"的全部区别。影子比身体宽，所以区域要多报一块矩形。
- **她能动桌面（0.8.0）**：清单多一条 `desktop:control`（属性面板里叫「替我调整桌面」）。
  勾上之后，在气泡里说"把 lattice.pet#… 挪到 700, 240 并置顶"会**真的发生** ——
  走的是 `assistant.ask` → 平台那八个桌面动作，不是组件自己调窗口（组件手里没有
  `window.moveBy` 之外的东西）。没勾就是一句拒绝，不静默失败。
- **窗口收小（0.9.1）**：560×420 → **420×340**（最小 340×280），`大小` 出厂 0.55。
  动机是"桌面上那只太大了"——她本来就不该占掉四分之一个屏幕。
- **轮廓多长 1 个设备像素（0.9.1）**：`pushRegion()` 里 `grow = 1`。区域是**系统剪裁**，
  相邻块各自 `Math.round` 之后完全可能差 1 像素，动画里部件也会挪进块之间的空档
  （实测拖动 / 松手那几帧有 2–3 个像素露在外面）—— 症状是"她的边上有一道一像素的缝"。
  多长 1 像素不改形状，只把这道缝抹平，代价是点透的区域少一像素宽，值。

**一条被推翻的（0.7.0 → 0.9.1）**：0.7.0 把 `大小` 的下限从 0.4 提到 0.6，理由是
"0.4 时她只有 80×105 像素、五官糊成一团，那不是调大小，是缩略图"。0.9.1 又把下限
放回 **0.4** —— 因为**窗口本身小了**：同样 0.4，在 420×340 的窗口里她已经比当年
560×420 时那只"缩略图"大。结论没变（别靠压这个数把角色缩没），变的是**实现那个结论的
地方**：先改窗口尺寸，再考虑调比例。清单里那句 help 就是这么写的。

没做（按价值排序）：

1. **摸头 / 抛出去**：`body.js` 里现成的（累计拖动 > 320px 算摸头、松手速度 → 抛物线）。
   纯逻辑，直接翻译。**"戳"只做了一半**：现在是"单击开气泡 / 双击睡醒 / 两秒内点四次生气"，
   不是上游那条"按下不到 400ms 就抬起"的判据 —— 后者才能区分"戳她一下"和"按住不放"。
2. **视线跟随**：`pointermove` 时眼白 / 虹膜按指针相对头心的偏移偏一点，二十行。
3. **坐在任务栏上**：拖到工作区下沿时 `squash` 一下坐住。
4. **气泡的"旁人看"形态**：现在是一整块对话气泡；真要做成她头顶浮着的几条（一条一句、
   旧的那条淡下去、点一下就收），得给每条单独上报区域矩形（`window.setRegion` 的 parts
   已经是多块，够用），代价是每次长高都要重摆一遍。

---

## 6. 落地时最容易踩的九个坑

1. **别每帧重报 `window.setRegion`**。轮廓只在"形状真的变了"时上报（窗宽、服装、气泡开合）；
   走动是整体平移，轮廓相对窗口没变。每帧重报 = 每帧一次 GDI 区域重建。
2. **Canvas2D 的网格封顶是 6×8**（`buildMesh` 里夹的）。上游 WebGL 用 8×12 的头发，
   Canvas2D 下会被压到 6×8，弯曲会略微变棱角 —— 构建期就把网格定成 ≤6×8，省得中间形态来回变。
3. **脸每帧重绘是常态，但要能跳过**。逐项比较绘制入参（含取整后的腮红、虹膜位移），
   全等就不重绘那张离屏 canvas。
4. **窗口位置是整数，慢速走路要攒零头**。宿主侧的 `moveBy` 已经做了（`carryX/carryY`，
   撞边缘时清零），组件侧**别再自己四舍五入**。
5. **`window.moveBy` 的位移要用 `movementX/movementY`，不能用 `screenX/screenY`**。
   窗口跟着指针走，`screenX` 本身就在变，两个数在不同帧更新会**放大**位移
   （实测拖 140 px，窗口走了 203 px）；`clientX` 更糟，几乎不变，宠物在你手里立刻停住。
6. **区域窗口必须逐像素透明，而且置顶要建窗口时就定**。两个都不是组件能修的：
   - 窗口不透明时，区域之内没被画到的像素由 WebView2 用窗口底色填，看着就是"她周围一圈黑框"
     （实测亮背景上她身边亮度 23，去掉窗口 234）。所以 `shape: region` 建窗口时要
     `.transparent(true)`，并摘掉非客户区（`desktop::strip_frame` + 非客户区渲染关掉）。
   - 事后调 `set_always_on_top(true)` / `SetWindowPos(HWND_TOPMOST)` 对这类窗口**静默失效**：
     返回 TRUE，`WS_EX_TOPMOST` 始终不出现（同进程的普通窗口反倒正常），她于是被浏览器压住、
     点不到。只有建窗口时 `.always_on_top(true)` 才真的在顶层那一档。
7. **气泡的矩形不是区域的矩形**。区域只有矩形粒度，而圆角、尾巴、投影都画在气泡本体之外：
   - 上报的那块要**比气泡本体大一圈**（`pet.js` 的 `PAD_X` / `PAD_TOP` / `PAD_BOTTOM`），
     少留一圈，投影会在区域边界上被切出一条直线，尾巴尖被切掉一半。
   - 气泡高度是**内容**定的（消息多一行就长一点），所以区域必须跟着重报；判重键里要带
     气泡那块的四个数，只比"开着没有"等于长高的部分被区域切掉。
   - 量高度只能在 `is-open`（`display:flex`）之后做 —— `display:none` 的 `offsetHeight` 是 0，
     收着的时候要提前返回，别拿 0 去算位置。
   - 重摆和 `layout()` 要分开：`layout()` 会重设画布尺寸（等于把她擦掉重画），逐字显示时
     每 24ms 走一次会看见她闪；`placeBubble()` 只量气泡、挪气泡、重报区域，一帧都不碰画布。
8. **影子也得单独上报，而且它是最宽的那一块**。脚底影子的 `rx` 是身体宽度的 0.34 倍，
   比 `masks` 里任何一块都宽 —— 只按身体轮廓报区域，影子两侧会被 `SetWindowRgn` 切掉，
   看着像"影子被剪了两刀"。所以 `region()` 的最后一块是影子的矩形（带 4px 边距）。
   验法：把画布画一遍、`getImageData` 取 alpha，看有没有 alpha > 16 的点落在 `region()`
   的并集之外（`.scratch/pet-draw.html` 就是干这个的）—— `outside` 必须是 0。
9. **窗口尺寸是平台给的，气泡和她抢同一块竖向空间**。"把她调大"和"让气泡撑到五行"是矛盾的：
   长回答会把气泡顶出窗口，或者压在她脑袋上。所以 `placeBubble()` 先按"她头顶还剩多少地方"
   给消息区封顶（`log.style.maxHeight`，34–104px），长到顶就自己滚。
   推论：**别靠压低 `大小` 来做"更小的一只"**。0.9.1 之前窗口是 560×420，0.4 时她只有
   80×105 像素、脸不到 20 像素 —— 那不是"小一号的宠物"，是一张缩略图。0.9.1 的做法是
   把窗口收到 420×340 再把下限放回 0.4：**同一句话，正确的落点是窗口尺寸**。
   清单里 `scale` 的 help 已经把这条写进去了，别在代码里另立一套判断。

