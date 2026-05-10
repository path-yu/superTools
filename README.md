# SuperTools - 极速截图工具

基于 Electrobun + React + Tailwind CSS 构建的高性能截图工具，支持毫秒级截图响应。

## ✨ 功能特性

### 核心功能
- **快捷键截图**：按下 `Shift+A` 即可快速启动截图
- **选区截图**：支持自由选择截图区域
- **标注工具**：提供矩形、椭圆、箭头、画笔、文字等标注工具
- **实时预览**：截图后即时显示标注工具栏
- **一键保存**：支持下载截图并自动复制到剪贴板

### 性能优化
- **持久化进程**：PowerShell 进程常驻内存，避免重复启动开销
- **预加载优化**：程序启动时预加载 .NET 程序集
- **内存处理**：图片直接在内存中转换，无需写入磁盘
- **JPEG 格式**：使用 JPEG 格式比 PNG 快数倍

### 用户体验
- **极速响应**：首次截图响应 < 200ms，后续几乎瞬时响应
- **智能定位**：工具栏自动根据选区位置调整显示方向
- **拖拽支持**：工具栏支持自由拖拽定位
- **ESC 退出**：按 ESC 键快速关闭截图窗口

## 🚀 快速开始

### 安装依赖

```bash
# 安装依赖
bun install
```

### 开发模式

```bash
# 开发模式（无热更新）
bun run dev

# 开发模式（带热更新，推荐）
bun run dev:hmr
```

### 生产构建

```bash
# 构建生产版本
bun run build

# 构建发布版本
bun run build:prod
```

## 🎯 使用说明

### 基本操作

1. **启动截图**：按下 `Shift+A` 快捷键
2. **选择区域**：拖动鼠标选择要截图的区域
3. **调整选区**：拖动选区边框或角点调整大小
4. **添加标注**：使用工具栏中的工具添加标注
5. **保存截图**：点击绿色下载按钮保存并复制到剪贴板
6. **取消截图**：按 `ESC` 键或点击红色关闭按钮

### 标注工具

| 工具 | 功能 | 说明 |
|------|------|------|
| 🖱️ 选择 | 选择工具 | 用于移动和调整选区 |
| ▢ 矩形 | 矩形标注 | 绘制矩形框 |
| ○ 椭圆 | 椭圆标注 | 绘制椭圆/圆形 |
| ↗ 箭头 | 箭头标注 | 绘制箭头 |
| ✏️ 画笔 | 画笔工具 | 自由绘制 |
| T 文字 | 文字标注 | 添加文字 |

### 快捷键

| 快捷键 | 功能 |
|--------|------|
| `Shift+A` | 启动截图 |
| `ESC` | 退出截图 |

## 🏗️ 技术架构

### 项目结构

```
├── src/
│   ├── bun/
│   │   └── index.ts          # 主进程（截图逻辑、窗口管理、快捷键）
│   └── mainview/
│       ├── App.tsx            # 主应用组件
│       ├── main.tsx           # React 入口
│       ├── screenShotApp.tsx  # 截图应用组件（画布、标注、工具栏）
│       ├── screenshot.html    # 截图窗口 HTML
│       ├── type.ts            # TypeScript 类型定义
│       ├── index.html         # 主窗口 HTML
│       └── index.css          # Tailwind CSS
├── electrobun.config.ts       # Electrobun 配置
├── vite.config.ts             # Vite 配置
├── tailwind.config.js         # Tailwind 配置
└── package.json               # 项目依赖
```

### 核心技术栈

| 技术 | 版本 | 用途 |
|------|------|------|
| Electrobun | ^1.0 | 桌面应用框架 |
| React | ^18 | UI 框架 |
| Tailwind CSS | ^3 | 样式框架 |
| Vite | ^6 | 构建工具 |
| Bun | ^1 | 运行时和包管理 |

### 性能优化原理

**为什么截图速度能达到毫秒级？**

1. **常驻 PowerShell 进程**
   - 程序启动时启动 PowerShell 进程并保持运行
   - 避免每次截图都启动新进程（节省 ~500ms）

2. **预加载 .NET 程序集**
   - `System.Drawing` 和 `System.Windows.Forms` 只加载一次
   - 避免重复加载开销（节省 ~300ms）

3. **内存中处理**
   - 使用 `MemoryStream` 直接在内存中转换为 Base64
   - 完全避免文件 I/O（节省 ~200ms）

4. **JPEG 格式**
   - JPEG 压缩比 PNG 快数倍
   - 适合截图场景，视觉质量损失可接受

### 窗口管理策略

- **单例模式**：截图窗口只创建一次，隐藏而非销毁
- **预创建**：程序启动时预创建窗口
- **透明窗口**：使用透明背景实现全屏遮罩效果

## 📝 代码说明

### 主进程核心逻辑

**文件**: `src/bun/index.ts`

1. **截图函数** (`fastCapture`)
   - 调用常驻 PowerShell 进程执行截图
   - 返回 Base64 编码的图片数据

2. **窗口管理** (`initScreenshotWindow`)
   - 创建透明全屏窗口
   - 设置 RPC 通信处理

3. **快捷键注册** (`handleCapture`)
   - 响应 `Shift+A` 快捷键
   - 执行截图并显示窗口

### 渲染进程核心逻辑

**文件**: `src/mainview/screenShotApp.tsx`

1. **画布绘制**
   - 显示原始截图
   - 绘制遮罩层和选区

2. **标注系统**
   - 支持多种标注工具
   - 实时绘制标注

3. **工具栏定位**
   - 智能判断显示位置
   - 支持拖拽移动

## 🔧 配置说明

### 窗口配置

在 `src/bun/index.ts` 中可以调整：

```typescript
screenWindow = new BrowserWindow({
  title: "Screenshot",
  frame: {
    width: 1920,   // 窗口宽度
    height: 1080,  // 窗口高度
    x: 0,
    y: 0,
  },
  transparent: true,      // 透明背景
  titleBarStyle: "hidden", // 隐藏标题栏
});
```

### 快捷键配置

默认快捷键为 `Shift+A`，可在 `src/bun/index.ts` 中修改：

```typescript
GlobalShortcut.register("Shift+A", handleCapture);
```

## 📄 许可证

MIT License

## 🤝 贡献

欢迎提交 Issue 和 Pull Request！