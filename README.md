# 黑曜棱镜 Obsidian Prism (`dsh-obsidian-prism`)

**中文** | [English](#english-documentation) · [纯中文文档 (README.zh-CN.md)](./README.zh-CN.md)

**黑曜棱镜 (Obsidian Prism)** 是一款专为 **DeepSeek Harness (DSH)** 桌面端与 Web 端打造的零运行时依赖 **WebGL2 光学与二维物理视觉引擎插件**。

> **灵感来源与致谢 (Inspiration & Credits)**
>
> 本插件的设计与光学视觉概念灵感源自 **Google Antigravity 同款外观插件 [Obsidian Prism](https://github.com/RMvdesi/obsidian-prism)**，特此向原作者 **GitHub [@RMvdesi](https://github.com/RMvdesi)**（**Bilibili UP主：@泷MvI-ng**）致谢！
>
> Inspired by the **Google Antigravity Obsidian Prism** appearance plugin ([RMvdesi/obsidian-prism](https://github.com/RMvdesi/obsidian-prism)) created by **[@RMvdesi](https://github.com/RMvdesi)** (Bilibili UP: **@泷MvI-ng**).

---

## 核心特性 (6 大光学与物理模块)

| 模块 | 键名 | 核心能力 |
| :--- | :--- | :--- |
| **二维波动方程字符涟漪矩阵** | `rippleMatrix` | `1/180s` 固定步长二维阻尼波动方程（`440 px/s` 波速）、输入框四壁与顶部状态栏实心墙波纹反射（`0.90` 恢复系数）、约 `10%` 物理等比例渐变常驻深浅字符云、输入框外围实心彩色微方块渐变与 `3000ms` 周期微涟漪、严格避障区保护（顶部状态栏、侧边栏、输入框内部、设置/插件/正文区零字符侵入） |
| **直连数据库硼硅玻璃上下文试管** | `contextVial` | 直连 `~/.dsh/sessions/*.v7.json` 实时读取 DSH `1,000,000` (1M) 上下文窗口占用、有效上下文 Token、累计会话 Token 与工作区统计；内置二阶弹簧阻尼液面晃动求解器与菲涅尔折射玻璃着色器；停靠于侧边栏左下角并自动避让原生弹窗 |
| **常驻地平线极光渐变** | `horizonAurora` | 底部 `36vh` 域扭曲 fBm 极光帷幕 + 交错梯度噪声（IGN）抖动消除色带；在 WebGL2 与 2D Canvas 中同步对 `[data-composer-card]` 输入框内部区域进行精确遮罩挖空 |
| **近场镜面棱镜边缘光** | `prismRim` | 指针近场锥形光谱折射边框，全程缓存几何包围盒，零 `pointermove` 同步重排开销 |
| **柯西色散 Voronoi 水晶滑块** | `crystalSlider` | 3D Voronoi 水晶切面法线、柯西波长色散与内部深空星群视差 |
| **首页舞台与赛博故障 + 像素伙伴** | `homeStage` / `whaleCompanions` | 「探索未至之境」黄金比例上移、笔画边缘柔和模糊羽化微光（无矩形底框，鲸鱼与「预览版」完全透明抠净）；悬停触发 **RGB 通道偏移 + 青色扫描线 + VHS 磁带跟踪线 + 种子 512 轻量块状数据损坏**（`2000ms` 低频节奏）；输入框顶边 4 只像素海洋伙伴（鲸鱼娘、河豚、章鱼、海星）互动与叠高高彩蛋 |

---

## 安装方式

### 方式一：通过 DeepSeek Harness 插件管理器安装（推荐）

1. 打开 DeepSeek Harness -> **插件 (Plugins)** -> **安装插件 (Install Plugin)**。
2. 输入本仓库地址：
   - `github:xzjhhh/dsh-obsidian-prism`
   - 或 `https://github.com/xzjhhh/dsh-obsidian-prism`
   - 或选择本地打包产物 `dsh-obsidian-prism-1.0.0.tgz` 安装。

### 方式二：本地一键注入到 DeepSeek Harness 桌面端 Profile

```bash
# 1. 构建单文件客户端运行时 bundle (lib/client.js)
npm run build

# 2. 一键安装到 ~/.dsh/profiles/desktop 并自动备份原配置
npm run install:dsh

# 如需卸载并完整恢复原配置：
npm run uninstall:dsh
```

---

## 开发与测试

```bash
# 构建 lib/client.js 并执行语法校验
npm run build

# 运行完整单元测试套件 (Node.js 内置 test runner)
npm test

# 生成符合 DSH 规范的 npm 插件发布包 (dsh-obsidian-prism-1.0.0.tgz)
npm pack
```

---

## 致谢与灵感来源 (Credits & Acknowledgments)

- **灵感原型**：Google Antigravity 同款外观插件 **[Obsidian Prism (`RMvdesi/obsidian-prism`)](https://github.com/RMvdesi/obsidian-prism)**
- **原版作者**：GitHub **[@RMvdesi](https://github.com/RMvdesi)** · Bilibili UP主：**@泷MvI-ng**
- **DeepSeek Harness 适配与扩展仓库**：[https://github.com/xzjhhh/dsh-obsidian-prism](https://github.com/xzjhhh/dsh-obsidian-prism)

---

<a id="english-documentation"></a>

## English Documentation

**Obsidian Prism (`dsh-obsidian-prism`)** is a zero-dependency **WebGL2 optical and 2D physics visual engine plugin** built natively for **DeepSeek Harness (DSH)**.

> **Inspiration & Credits**: Inspired by the **Google Antigravity Obsidian Prism** appearance plugin ([RMvdesi/obsidian-prism](https://github.com/RMvdesi/obsidian-prism)) originally created by GitHub **[@RMvdesi](https://github.com/RMvdesi)** (Bilibili UP: **@泷MvI-ng**).

### Key Highlights
- **2D Wave-Equation ASCII Ripple Matrix (`rippleMatrix`)**: Isotropic `1/180s` fixed-timestep wave physics (`440 px/s`) with 4-sided solid wall reflection off the composer card and top status bar line, ~10% isotropic graduated depth clouds, solid micro-square morphing near the composer, 3-second perimeter micro-pulses, and strict calm-zone protection.
- **Live Borosilicate Context Usage Vial (`contextVial`)**: Reads real DeepSeek Harness session telemetry from `~/.dsh/sessions/*.v7.json` (`1M` token window, active context tokens, session cumulative tokens, and workspace totals) rendered inside a 2D spring-damper sloshing borosilicate glass vial docked at the bottom-left of the sidebar.
- **Resident Horizon Aurora (`horizonAurora`)**: Bottom `36vh` domain-warped fBm aurora with IGN dithering and automatic `[data-composer-card]` interior cutout mask.
- **Specular Prism Rim (`prismRim`) & Voronoi Crystal Slider (`crystalSlider`)**: Near-field conic rim lighting and 3D Voronoi crystal facet dispersion.
- **Home Stage & Cyberpunk Datamosh Hover Glitch (`homeStage` & `whaleCompanions`)**: Cleanly cut-out hero title with blurred stroke-edge mist, Seed-512 rectangular datamosh + RGB channel split + cyan scanlines + VHS tracking sweep on hover (`2000ms` cadence), and 4 interactive pixel sea companions.
- **True `0fps` Idle Sleep & 2D Canvas Fallback**: Every engine automatically cancels its `requestAnimationFrame` loop once settled (`0%` idle CPU/GPU overhead) and degrades gracefully to 2D Canvas if WebGL2 is unavailable.

### Installation & Packaging

```bash
# Install in DeepSeek Harness Plugin Manager via GitHub:
# github:xzjhhh/dsh-obsidian-prism  OR  https://github.com/xzjhhh/dsh-obsidian-prism

# Build syntax-checked lib/client.js bundle
npm run build

# Run all 80+ automated unit tests
npm test

# Install directly into local DeepSeek Harness desktop profile (~/.dsh/profiles/desktop)
npm run install:dsh

# Package into a distributable DSH plugin tarball (dsh-obsidian-prism-1.0.0.tgz)
npm pack
```

---

## License

[MIT](./LICENSE)
