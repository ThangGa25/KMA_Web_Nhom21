# Hỏi Windows: cửa sổ game là cửa sổ nào, phần ruột to bao nhiêu? (QD-15) Người làm: Thăng + Mây (01/12)
# src/services/chay-game.js gọi file này rồi bảo ffmpeg (gfxcapture) quay ĐÚNG cửa sổ đó theo mã số hwnd.
#
# In ra 1 dòng JSON: { "hwnd": mã số cửa sổ, "rong", "cao": kích thước PHẦN RUỘT (không tính thanh tiêu đề, viền) }
# hoặc { "loi": "..." }. Kích thước là điểm ảnh THẬT (không bị Windows co giãn 125%, 150%...).
#
# Vì sao quay theo cửa sổ (Windows Graphics Capture) mà không quay màn hình (ddagrab)?
#   Quay màn hình thì cửa sổ nào nằm đè lên game cũng lọt vào hình -> người chơi thấy cửa sổ khác của máy chủ
#   (lỗi thật gặp khi thử 01/12: lộ cả trang quản trị CSDL). Quay theo cửa sổ thì bị che vẫn ra đúng game,
#   giống "Window Capture" của OBS.
param([Parameter(Mandatory = $true)][string]$TienTrinh)

Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class ViTri {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr l);

  // Cửa sổ ĐANG HIỆN có vùng ruột lớn nhất của các tiến trình cho trước.
  // (MainWindowHandle có thể là cửa sổ ẩn 0x0 – gặp thật khi chạy thử với HTA; launcher game cũng hay như vậy)
  public static IntPtr TimCuaSoLonNhat(uint[] cacPid) {
    IntPtr tot = IntPtr.Zero; long dienTich = 0;
    EnumWindows(delegate (IntPtr h, IntPtr l) {
      uint pid; GetWindowThreadProcessId(h, out pid);
      if (Array.IndexOf(cacPid, pid) < 0 || !IsWindowVisible(h)) return true;
      RECT r; GetClientRect(h, out r);
      long s = (long)r.Right * r.Bottom;
      if (s > dienTich) { dienTich = s; tot = h; }
      return true;
    }, IntPtr.Zero);
    return tot;
  }
}
'@
[void][ViTri]::SetProcessDPIAware() # phải gọi TRƯỚC khi hỏi kích thước

$cacPid = @(Get-Process -Name $TienTrinh -ErrorAction SilentlyContinue | ForEach-Object { [uint32]$_.Id })
if (-not $cacPid.Count) { '{"loi":"Không thấy tiến trình game"}'; exit }
$h = [ViTri]::TimCuaSoLonNhat([uint32[]]$cacPid)
if ($h -eq [IntPtr]::Zero) {
  # Không có cửa sổ nào đang hiện: thử cửa sổ chính (có thể đang thu nhỏ – đoạn dưới sẽ mở ra)
  $p = Get-Process -Name $TienTrinh | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1
  if (-not $p) { '{"loi":"Không thấy cửa sổ game"}'; exit }
  $h = $p.MainWindowHandle
}

# Cửa sổ đang thu nhỏ thì Windows không vẽ nó -> không có gì để quay. Mở ra trước.
if ([ViTri]::IsIconic($h)) { [void][ViTri]::ShowWindow($h, 9); Start-Sleep -Milliseconds 500 }

$r = New-Object ViTri+RECT
[void][ViTri]::GetClientRect($h, [ref]$r)
[pscustomobject]@{ hwnd = [int64]$h; rong = $r.Right; cao = $r.Bottom } | ConvertTo-Json -Compress
