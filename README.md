# 📖 DocSite Builder

本地文档/电子书网站生成器。支持 **桌面应用**（Electron）和 **浏览器访问**（Express）双模式。

---

## ✨ 功能特色

- 📝 **实时 Markdown 编辑** — 左栏编辑、右栏实时预览，支持代码高亮
- 🌲 **智能文件树** — 目录递归展开，中文排序，自动隐藏 `.md` 后缀
- 🎨 **5 套主题** — 深蓝 / 暗夜绿 / 暖棕 / 紫罗兰 / 浅色，一键切换，自动记忆
- 🔨 **一键构建** — 生成纯静态 HTML 站点，可部署到任意服务器
- 👁 **本地预览** — 内置预览服务器，边写边看
- 📦 **多格式打包** — Windows exe / macOS dmg / Linux AppImage

---

## 🚀 快速开始

### 1. 安装依赖

```bash
npm install
```

### 2. 启动

#### 桌面模式（Electron 窗口）

```bash
npm run dev
```

自动打开 Electron 窗口，同时启动 Express API + Vite 热更新。

#### 浏览器模式（推荐）

```bash
npm run server
```

然后浏览器打开 **http://127.0.0.1:5288**

> 首次启动默认工作目录为 `C:\剧本`，可在界面右上角工具栏修改。

---

## 📂 项目结构

```
doc-site-builder/
├── src/
│   ├── main/index.ts              # Electron 主进程（文件操作、构建、预览）
│   ├── preload/index.ts           # IPC 桥接层
│   └── renderer/
│       ├── index.html             # 入口 HTML
│       ├── inject.js              # 浏览器模式 API 注入（自动检测）
│       └── src/
│           ├── App.vue            # 主界面（三栏布局）
│           ├── main.ts            # Vue 入口
│           ├── components/
│           │   └── FileTree.vue   # 文件树组件（递归、懒加载）
│           └── styles/
│               └── global.css     # 全局样式 + 5 套主题变量
├── server.js                      # Express 服务器（浏览器模式后端）
├── electron.vite.config.ts        # 构建配置
├── package.json                   # 依赖 + 打包配置
└── tsconfig.json                  # TypeScript 配置
```

---

## 🎯 使用方法

### 新建项目

1. 点击工具栏 **「新建项目」** 按钮
2. 选择一个空文件夹作为项目目录
3. 自动创建 `content/`、`static/`、`themes/default/` 子目录
4. 自动生成示例 `README.md` 和 `.docsite.json` 配置

### 打开项目

1. 点击 **「打开项目」** 按钮（Electron 模式弹出文件夹选择）
2. 浏览器模式下从工作目录项目列表中选择
3. 也可以修改工作目录后自动加载

### 编辑文件

1. 左侧文件树点击文件名打开
2. 中间编辑区编写 Markdown（支持 Tab 缩进、Ctrl+S 保存）
3. 右侧预览区实时渲染
4. 属性面板可编辑 frontmatter（标题、描述、标签、排序、封面）

### 文件管理

| 操作 | 方式 |
|------|------|
| 新建文件 | 工具栏「新建文件」按钮 |
| 新建文件夹 | 工具栏「新建文件夹」按钮 |
| 重命名 | 右键点击文件 → 选择重命名 |
| 删除 | 右键点击文件 → 选择删除 |

### 切换主题

点击工具栏右侧的主题图标（🔵/🟢/🟤/🟣/⚪），从下拉菜单选择。

---

## 🌐 服务器部署

### 构建 + 启动

```bash
# 1. 构建前端
npm run build

# 2. 启动服务器（本地）
npm run server

# 3. 启动服务器（公网/局域网）
npm run server:deploy
```

### 环境变量

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `PORT` | `5288` | 服务端口 |
| `HOST` | `127.0.0.1` | 监听地址，公网部署设为 `0.0.0.0` |
| `WORKDIR` | `C:\剧本` | 默认工作目录 |

---

## 📦 打包成安装包

```bash
npm run package:win     # Windows 安装包 (.exe) + 便携版
npm run package:mac     # macOS (.dmg)，需在 Mac 上运行
npm run package:linux   # Linux (.AppImage + .deb)，需在 Linux 上运行
```

产出目录：`dist/`

---

## 🏗 双模式架构

```
桌面模式 (Electron)                    服务器模式 (浏览器)
┌─────────────────────┐               ┌─────────────────────┐
│   Electron 窗口      │               │   任意浏览器          │
│   ┌───────────────┐ │               │   ┌───────────────┐ │
│   │  Vue3 渲染     │ │               │   │  Vue3 渲染     │ │
│   │  (preload IPC) │ │               │   │  (inject.js)  │ │
│   └───────┬───────┘ │               │   └───────┬───────┘ │
│           │         │               │           │ HTTP     │
│   ┌───────▼───────┐ │               │   ┌───────▼───────┐ │
│   │  Electron 主进程│ │               │   │  Express 服务器│ │
│   │  文件读写/构建  │ │               │   │  文件读写/构建  │ │
│   └───────────────┘ │               │   └───────────────┘ │
└─────────────────────┘               └─────────────────────┘
```

核心代码完全共用，通过 `inject.js` 自动检测运行环境：

- 检测到 Electron → 使用 IPC 通道
- 检测到浏览器 → 注入 HTTP API 模拟层

---

## 🔌 API 端点

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/workdir` | 获取工作目录 |
| POST | `/api/workdir` | 设置工作目录 |
| GET | `/api/fs/readDir?dirPath=` | 读取目录内容 |
| GET | `/api/fs/readFile?filePath=` | 读取文件 |
| POST | `/api/fs/writeFile` | 写入文件 |
| POST | `/api/fs/createDir` | 创建目录 |
| POST | `/api/fs/deleteItem` | 删除文件/目录 |
| POST | `/api/fs/rename` | 重命名 |
| POST | `/api/fs/copyFile` | 复制文件 |
| GET | `/api/project/list?workDir=` | 列出项目 |
| GET | `/api/project/scanMdFiles?dirPath=` | 扫描 Markdown 文件 |
| GET | `/api/config/load?configPath=` | 加载配置 |
| POST | `/api/config/save` | 保存配置 |
| POST | `/api/site/build` | 构建站点 |
| POST | `/api/preview/start` | 启动预览服务器 |
| POST | `/api/preview/stop` | 停止预览服务器 |

> ⚠️ 中文路径参数使用双重 URL 编解码（前端 `encodeURIComponent(encodeURIComponent(...))`），
> 后端 `decodeURIComponent(decodeURIComponent(...))`），确保中文不乱码。

---

## 🛠 技术栈

| 层级 | 技术 |
|------|------|
| 框架 | Electron 33 + Vue 3.4 |
| 构建 | electron-vite 2 + Vite 5 |
| 语言 | TypeScript 5.3 |
| 样式 | CSS 变量主题系统 |
| Markdown | marked 11 + highlight.js 11 |
| 后端 | Express 5 + CORS |
| 打包 | electron-builder 26 |

---

## 📄 License

MIT
