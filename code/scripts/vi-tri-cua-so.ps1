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
}
'@
[void][ViTri]::SetProcessDPIAware() # phải gọi TRƯỚC khi hỏi kích thước

$p = Get-Process -Name $TienTrinh -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1
if (-not $p) { '{"loi":"Không thấy cửa sổ game"}'; exit }
$h = $p.MainWindowHandle

# Cửa sổ đang thu nhỏ thì Windows không vẽ nó -> không có gì để quay. Mở ra trước.
if ([ViTri]::IsIconic($h)) { [void][ViTri]::ShowWindow($h, 9); Start-Sleep -Milliseconds 500 }

$r = New-Object ViTri+RECT
[void][ViTri]::GetClientRect($h, [ref]$r)
[pscustomobject]@{ hwnd = [int64]$h; rong = $r.Right; cao = $r.Bottom } | ConvertTo-Json -Compress
