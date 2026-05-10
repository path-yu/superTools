import {
  BrowserWindow,
  Updater,
  GlobalShortcut,
  BrowserView,
  Tray,
} from "electrobun/bun";
import { join } from "path";
import  {MyWebviewRPCType} from "../mainview/type";
const DEV_SERVER_PORT = 5173;
const DEV_SERVER_URL = `http://localhost:${DEV_SERVER_PORT}`;
const screenshotPath = join(process.cwd(), "screenshot.png");

let screenWindow: BrowserWindow | null = null;

// --- 工具函数：获取视图 URL ---
async function getScreenshotUrl(): Promise<string> {
  const channel = await Updater.localInfo.channel();
  if (channel === "dev") {
    return `http://localhost:${DEV_SERVER_PORT}/screenshot.html`;
  }
  return "views://mainview/screenshot.html";
}

// --- 初始化截图窗口（单例）---
async function initScreenshotWindow() {
  if (screenWindow) return screenWindow;

  const screenUrl = await getScreenshotUrl();
  
  const myWebviewRPC = BrowserView.defineRPC<MyWebviewRPCType>({
    maxRequestTime: 5000,
    handlers: {
      requests: {
        closeScreenshotWindow() {
          // 前端调用关闭时，实际执行隐藏
          screenWindow?.hide();
          GlobalShortcut.unregister("ESC");
          // 恢复定时截图
        },
      },
    },
  });

  screenWindow = new BrowserWindow({
    title: "Screenshot",
    url: screenUrl,
    frame: {
      width: 1920, // 建议动态获取屏幕尺寸，此处为演示
      height: 1080,
      x: 0,
      y: 0,
    },
    rpc: myWebviewRPC,
    transparent: true,
    titleBarStyle: "hidden",
  });
  screenWindow.hide()
  
  // 拦截关闭事件，防止窗口销毁
  // 注意：Electrobun 目前主要通过隐藏来实现"伪关闭"以达到二次唤醒速度
  return screenWindow;
}
// fast-capture.ts
// Bun 极速截图（常驻 PowerShell + 内存返回 + JPEG）
// 比你原来的方案快很多

let ps: Bun.Subprocess<"pipe", "pipe", "inherit"> | null = null;
let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;

// 初始化常驻 PowerShell
async function initPowerShell() {
  if (ps) return;

  ps = Bun.spawn({
    cmd: ["powershell", "-NoProfile", "-NonInteractive", "-Command", "-"],
    stdin: "pipe",
    stdout: "pipe",
    stderr: "inherit",
  });

  reader = ps.stdout.getReader();

  // 预加载程序集（只加载一次）
  const initScript = `
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Windows.Forms
Write-Output "__READY__"
`;

  ps.stdin.write(initScript + "\n");

  await readUntil("__READY__");
}

// 从 stdout 持续读取直到结束标记
async function readUntil(marker: string): Promise<string> {
  if (!reader) throw new Error("reader not initialized");

  let result = "";

  while (true) {
    const { value, done } = await reader.read();

    if (done) break;

    const chunk = new TextDecoder().decode(value);

    result += chunk;

    if (result.includes(marker)) {
      return result.replace(marker, "").trim();
    }
  }

  return result.trim();
}

// 极速截图
export async function fastCapture(): Promise<string> {
  await initPowerShell();

  const start = performance.now();

  // 这里使用 JPEG（比 PNG 快很多）
  // 并且不写磁盘，直接内存输出 base64
  const captureScript = `
$b = New-Object Drawing.Bitmap(
  [Windows.Forms.Screen]::PrimaryScreen.Bounds.Width,
  [Windows.Forms.Screen]::PrimaryScreen.Bounds.Height
)

$g = [Drawing.Graphics]::FromImage($b)

$g.CopyFromScreen(
  0,
  0,
  0,
  0,
  $b.Size
)

$ms = New-Object IO.MemoryStream

# JPEG 比 PNG 快很多
$encoder = [Drawing.Imaging.ImageFormat]::Jpeg

$b.Save($ms, $encoder)

$base64 = [Convert]::ToBase64String($ms.ToArray())

Write-Output $base64
Write-Output "__END__"

$g.Dispose()
$b.Dispose()
$ms.Dispose()
`;
  ps!.stdin.write(captureScript + "\n");

  const base64 = await readUntil("__END__");

  console.log(`截图耗时: ${performance.now() - start}ms`);

  return `data:image/jpeg;base64,${base64}`;
}

// 可选：关闭 PowerShell
export async function disposeCapture() {
  if (!ps) return;

  try {
    ps.stdin.end();
    await ps.exited;
  } catch {}

  ps = null;
  reader = null;
}
// --- 核心截图逻辑 ---
const handleCapture = async () => {
  const win = await initScreenshotWindow();
  
  // 先执行实时截图（强制截图，不使用缓存）
  const dataUrl = await fastCapture();
  
  // 注册 ESC 快捷键
  GlobalShortcut.register("ESC", () => {
    win.hide();
    GlobalShortcut.unregister("ESC");
  });
  
  // 发送数据
 ( win.webview.rpc as any)?.request.receiveScreenshotPath({ path: dataUrl });
  
  // 显示并激活
  win.show();
  win.maximize();
  win.activate(); // 替换掉已弃用的 focus()
};

// --- 程序启动入口 ---
const tray = new Tray({ title: "Tray App" });
tray.setMenu([{ type: "divider" ,},	{ type: "normal", label: "Quit", action: "quit" },]);
// Handle menu item clicks
tray.on("tray-clicked", (event: any) => {
	const action = event.data?.action;

	switch (action) {
		case "quit":
			tray.remove();
			process.exit(0);
			break;
	}
});
// 预创建窗口提高首次打开速度
initScreenshotWindow();

const shortcutRegistered = GlobalShortcut.register("Shift+A", handleCapture);

if (shortcutRegistered) {
  console.log("Screenshot shortcut: Ctrl+Shift+A registered.");
} else {
  console.error("Shortcut registration failed.");
}