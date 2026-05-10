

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