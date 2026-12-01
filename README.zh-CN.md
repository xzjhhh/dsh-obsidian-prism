# 黑曜棱镜 Obsidian Prism (`dsh-obsidian-prism`)

[English & Bilingual README](./README.md) | [插件详情文档 (docs/DETAIL.zh.md)](./docs/DETAIL.zh.md)

**黑曜棱镜 (Obsidian Prism)** 是一款专为 **DeepSeek Harness (DSH)** 打造的零运行时依赖 **WebGL2 光学与二维物理视觉引擎插件**。

> **灵感来源与致谢**
>
> 本插件灵感源自 **Google Antigravity 同款外观插件 [Obsidian Prism (`RMvdesi/obsidian-prism`)](https://github.com/RMvdesi/obsidian-prism)**，特此向原作者 **GitHub [@RMvdesi](https://github.com/RMvdesi)**（**Bilibili UP主：@泷MvI-ng**）致谢！

## 目录结构

```text
dsh-obsidian-prism/
├── assets/
│   └── icon.svg              # 插件管理器独立 SVG 图标
├── docs/
│   ├── DETAIL.md             # 插件管理器英文详情文档
│   └── DETAIL.zh.md          # 插件管理器中文详情文档
├── lib/
│   ├── index.js              # Cordis 宿主端入口（注册 /dsh-obsidian-prism/usage 会话遥测路由）
│   └── client.js             # 构建生成的单文件 Web 客户端 bundle
├── locale/
│   ├── en.json               # 英文插件元数据 (meta.title / description / detail)
│   └── zh.json               # 中文插件元数据 (meta.title / description / detail)
├── scripts/
│   ├── build.mjs             # 零依赖单文件打包器
│   ├── install-dsh.mjs       # 本地 DSH 桌面端 Profile 安全安装脚本
│   └── uninstall-dsh.mjs     # 本地 DSH 桌面端 Profile 卸载与备份恢复脚本
├── src/
│   ├── core/config.js        # 响应式配置存储、4 套调色板、5 组强调色与 3 档预设
│   ├── theme/palettes.js     # DSH 壳层 CSS 变量映射与直角顶栏/输入框纯净背景样式
│   ├── engines/              # 6 大 WebGL2 / 2D Canvas 光学与物理引擎
│   ├── ui/settings-panel.js  # React 与原生 DOM 双模设置面板
│   └── client-entry.js       # DSH __ModuleLoader__ 客户端挂载入口
├── test/                     # Node.js 自动化单元测试套件
├── cordis.patch.yml          # DSH Cordis 插件补丁清单
└── package.json              # DSH 标准插件 Bundle 清单
```

## 快速命令

- `npm run build`：从 `src/` 构建 `lib/client.js` 并校验语法。
- `npm test`：运行全部单元测试。
- `npm run install:dsh`：将构建好的插件安装到本地 `~/.dsh/profiles/desktop`。
- `npm run uninstall:dsh`：从本地 `~/.dsh/profiles/desktop` 卸载并恢复原配置。
- `npm pack`：打包生成标准的 `dsh-obsidian-prism-1.1.0.tgz` 插件包。

## 致谢与仓库链接

- **灵感原型**：Google Antigravity 同款外观插件 **[Obsidian Prism](https://github.com/RMvdesi/obsidian-prism)**
- **原版作者**：GitHub **[@RMvdesi](https://github.com/RMvdesi)**（**Bilibili UP主：@泷MvI-ng**）
- **本插件 GitHub 仓库**：[https://github.com/xzjhhh/dsh-obsidian-prism](https://github.com/xzjhhh/dsh-obsidian-prism)
