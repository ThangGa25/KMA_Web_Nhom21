# THỬ NHANH cách A: bấm phím/chuột giả bằng SendInput của Windows (QD-11). Người làm: Thăng + Mây (30/11)
#
# Chạy (trong thư mục code):
#   powershell -ExecutionPolicy Bypass -File scripts\thu-sendinput.ps1 -TienTrinh notepad
#   powershell -ExecutionPolicy Bypass -File scripts\thu-sendinput.ps1 -TienTrinh ItTakesTwo
#
# Script làm gì: tìm cửa sổ của tiến trình -> đưa lên trước -> giữ W 2 giây, bấm Space,
# di chuột sang phải rồi trái, bấm chuột trái. Notepad: gõ thêm chữ "xin chao" để nhìn thấy.
#
# Vì sao dùng "scan code" (mã phím vật lý) thay vì mã ảo (VK)? Nhiều game (Unreal, DirectInput)
# đọc mã vật lý; gửi VK thì Notepad nhận nhưng game có thể lờ đi.
param(
  [Parameter(Mandatory = $true)][string]$TienTrinh,
  [int]$ChoGiay = 3
)

Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;

public static class BamGia {
  [StructLayout(LayoutKind.Sequential)] struct MOUSEINPUT { public int dx, dy; public uint mouseData, dwFlags, time; public IntPtr extra; }
  [StructLayout(LayoutKind.Sequential)] struct KEYBDINPUT { public ushort wVk, wScan; public uint dwFlags, time; public IntPtr extra; }
  [StructLayout(LayoutKind.Explicit)] struct UNION { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
  [StructLayout(LayoutKind.Sequential)] struct INPUT { public uint type; public UNION u; }

  [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint n, INPUT[] inputs, int size);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, IntPtr pid);
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint a, uint b, bool gan);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();

  const uint KEYEVENTF_EXTENDEDKEY = 0x1, KEYEVENTF_KEYUP = 0x2, KEYEVENTF_SCANCODE = 0x8;
  const uint MOUSEEVENTF_MOVE = 0x1, MOUSEEVENTF_LEFTDOWN = 0x2, MOUSEEVENTF_LEFTUP = 0x4;

  static void Gui(INPUT i) {
    if (SendInput(1, new[] { i }, Marshal.SizeOf(typeof(INPUT))) != 1)
      throw new Exception("SendInput bi tu choi, ma loi " + Marshal.GetLastWin32Error());
  }

  // Phím: scan = mã phím vật lý (W = 0x11, Space = 0x39...)
  public static void Phim(ushort scan, bool xuong) {
    var i = new INPUT { type = 1 };
    i.u.ki.wScan = scan;
    i.u.ki.dwFlags = KEYEVENTF_SCANCODE | (xuong ? 0 : KEYEVENTF_KEYUP);
    Gui(i);
  }

  // Chuột: di TƯƠNG ĐỐI dx, dy (game 3D xoay camera theo độ dịch)
  public static void Di(int dx, int dy) {
    var i = new INPUT { type = 0 };
    i.u.mi.dx = dx; i.u.mi.dy = dy; i.u.mi.dwFlags = MOUSEEVENTF_MOVE;
    Gui(i);
  }

  public static void ChuotTrai(bool xuong) {
    var i = new INPUT { type = 0 };
    i.u.mi.dwFlags = xuong ? MOUSEEVENTF_LEFTDOWN : MOUSEEVENTF_LEFTUP;
    Gui(i);
  }

  // Đưa cửa sổ lên trước. Windows chặn chương trình nền "giật" focus,
  // mẹo: tạm gắn luồng của mình vào luồng cửa sổ đang ở trước rồi mới gọi.
  public static bool DuaLenTruoc(IntPtr h) {
    uint luongTruoc = GetWindowThreadProcessId(GetForegroundWindow(), IntPtr.Zero);
    uint luongMinh = GetCurrentThreadId();
    AttachThreadInput(luongMinh, luongTruoc, true);
    ShowWindow(h, 9); // 9 = khôi phục nếu đang thu nhỏ
    BringWindowToTop(h);
    SetForegroundWindow(h);
    AttachThreadInput(luongMinh, luongTruoc, false);
    return GetForegroundWindow() == h;
  }
}
'@

$p = Get-Process -Name $TienTrinh -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1
if (-not $p) { Write-Host "Khong thay cua so cua tien trinh '$TienTrinh'. Mo no truoc da."; exit 1 }
$h = $p.MainWindowHandle
Write-Host "Thay cua so: '$($p.MainWindowTitle)'. Bat dau sau $ChoGiay giay..."
Start-Sleep -Seconds $ChoGiay

if (-not [BamGia]::DuaLenTruoc($h)) { Write-Host 'Khong dua duoc cua so len truoc -> DUNG, khong bam gi (tranh go nham).'; exit 2 }

# Trước MỖI lần bấm đều kiểm tra lại cửa sổ trước có còn đúng không
function Test-DungCuaSo { if ([BamGia]::GetForegroundWindow() -ne $h) { Write-Host 'Cua so doi -> DUNG.'; exit 3 } }

$W = 0x11; $SPACE = 0x39
Test-DungCuaSo; Write-Host 'Giu W 2 giay'
[BamGia]::Phim($W, $true); Start-Sleep -Milliseconds 2000; [BamGia]::Phim($W, $false)

Test-DungCuaSo; Write-Host 'Bam Space'
[BamGia]::Phim($SPACE, $true); Start-Sleep -Milliseconds 80; [BamGia]::Phim($SPACE, $false)

Test-DungCuaSo; Write-Host 'Di chuot phai roi trai'
1..30 | ForEach-Object { [BamGia]::Di(10, 0); Start-Sleep -Milliseconds 16 }
1..30 | ForEach-Object { [BamGia]::Di(-10, 0); Start-Sleep -Milliseconds 16 }

# Chuột bấm vào chỗ con trỏ đang đứng -> với Notepad có thể trúng cửa sổ khác, nên bỏ qua.
# Game toàn màn hình giữ con trỏ trong game nên bấm được.
if ($TienTrinh -ne 'notepad') {
  Test-DungCuaSo; Write-Host 'Bam chuot trai'
  [BamGia]::ChuotTrai($true); Start-Sleep -Milliseconds 80; [BamGia]::ChuotTrai($false)
}

if ($TienTrinh -eq 'notepad') {
  # x i n Space c h a o  (scan code)
  Test-DungCuaSo; Write-Host 'Go "xin chao"'
  foreach ($s in 0x2D, 0x17, 0x31, 0x39, 0x2E, 0x23, 0x1E, 0x18) { [BamGia]::Phim($s, $true); [BamGia]::Phim($s, $false); Start-Sleep -Milliseconds 30 }
}
Write-Host 'XONG.'
