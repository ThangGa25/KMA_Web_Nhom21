# AGENT bấm phím/chuột giả trên máy chủ game (QD-11, cách A). Người làm: Thăng + Mây (30/11)
#
# Không chạy tay file này: src/services/agent-input.js tự bật nó khi phiên chơi sẵn sàng, rồi gửi lệnh
# qua stdin, mỗi dòng một lệnh. Node đã kiểm tra + đổi phím sang scan code; ở đây chỉ việc bấm.
#
#   k <scan> <ext 0|1> <xuong 0|1>   phím (scan = mã phím vật lý, ext = phím mở rộng như mũi tên)
#   b <nut 0|1|2> <xuong 0|1>        nút chuột (0 trái, 1 giữa, 2 phải – giống e.button của trình duyệt)
#   m <dx> <dy>                      di chuột TƯƠNG ĐỐI (game 3D xoay camera)
#   p <x> <y>                        đặt chuột TUYỆT ĐỐI, x y là tỉ lệ 0–1 trên cửa sổ game (game 2D bấm vào ô)
#   w <delta>                        lăn chuột (120 = một nấc)
#   nha                              nhả hết phím + nút đang giữ
#   ping / tim                       để kiểm thử: trả "pong" / "co-cua-so" hoặc "khong-cua-so"
#
# AN TOÀN: chỉ bấm khi cửa sổ ĐANG Ở TRƯỚC thuộc tiến trình game. Không thì thử đưa game lên trước;
# vẫn không được thì BỎ lệnh (không bao giờ bấm vào cửa sổ khác). Riêng lệnh nhả thì luôn gửi.
param([Parameter(Mandatory = $true)][string]$TienTrinh)

Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.Runtime.InteropServices;

public static class AgentInput {
  [StructLayout(LayoutKind.Sequential)] struct MOUSEINPUT { public int dx, dy; public uint mouseData, dwFlags, time; public IntPtr extra; }
  [StructLayout(LayoutKind.Sequential)] struct KEYBDINPUT { public ushort wVk, wScan; public uint dwFlags, time; public IntPtr extra; }
  [StructLayout(LayoutKind.Explicit)] struct UNION { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
  [StructLayout(LayoutKind.Sequential)] struct INPUT { public uint type; public UNION u; }
  [StructLayout(LayoutKind.Sequential)] struct RECT { public int Left, Top, Right, Bottom; }

  [DllImport("user32.dll")] static extern uint SendInput(uint n, INPUT[] inputs, int size);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint a, uint b, bool gan);
  [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
  [StructLayout(LayoutKind.Sequential)] struct POINT { public int X, Y; }
  [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr h, ref POINT p);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();

  const uint KEYEVENTF_EXTENDEDKEY = 0x1, KEYEVENTF_KEYUP = 0x2, KEYEVENTF_SCANCODE = 0x8;
  const uint MOUSE_MOVE = 0x1, MOUSE_WHEEL = 0x800;
  // Cờ xuống/lên của nút trái, phải, giữa
  static readonly uint[] NUT_XUONG = { 0x2, 0x20, 0x8 };
  static readonly uint[] NUT_LEN = { 0x4, 0x40, 0x10 };
  static readonly int[] DOI_NUT = { 0, 2, 1 }; // e.button: 0 trái, 1 giữa, 2 phải -> chỉ số mảng trên

  static string tenTienTrinh;
  static IntPtr cuaSo = IntPtr.Zero;
  static DateTime lanDuaLenCuoi = DateTime.MinValue;
  static DateTime lanBaoBo = DateTime.MinValue;
  static readonly HashSet<string> phimDangGiu = new HashSet<string>(); // "scan ext"
  static readonly HashSet<int> nutDangGiu = new HashSet<int>();

  static void Gui(INPUT i) { SendInput(1, new[] { i }, Marshal.SizeOf(typeof(INPUT))); }

  static void Phim(ushort scan, bool ext, bool xuong) {
    var i = new INPUT { type = 1 };
    i.u.ki.wScan = scan;
    i.u.ki.dwFlags = KEYEVENTF_SCANCODE | (ext ? KEYEVENTF_EXTENDEDKEY : 0) | (xuong ? 0 : KEYEVENTF_KEYUP);
    Gui(i);
    string khoa = scan + " " + (ext ? 1 : 0);
    if (xuong) phimDangGiu.Add(khoa); else phimDangGiu.Remove(khoa);
  }

  static void Nut(int nutTrinhDuyet, bool xuong) {
    int n = DOI_NUT[nutTrinhDuyet];
    var i = new INPUT { type = 0 };
    i.u.mi.dwFlags = xuong ? NUT_XUONG[n] : NUT_LEN[n];
    Gui(i);
    if (xuong) nutDangGiu.Add(nutTrinhDuyet); else nutDangGiu.Remove(nutTrinhDuyet);
  }

  static void NhaHet() {
    foreach (var k in new List<string>(phimDangGiu)) {
      var t = k.Split(' ');
      Phim(ushort.Parse(t[0]), t[1] == "1", false);
    }
    foreach (var n in new List<int>(nutDangGiu)) Nut(n, false);
  }

  // Tìm cửa sổ chính của game theo tên tiến trình (game tắt/mở lại thì tìm lại)
  static IntPtr TimCuaSo() {
    if (cuaSo != IntPtr.Zero && IsWindow(cuaSo)) return cuaSo;
    cuaSo = IntPtr.Zero;
    foreach (var p in Process.GetProcessesByName(tenTienTrinh)) {
      if (p.MainWindowHandle != IntPtr.Zero) { cuaSo = p.MainWindowHandle; break; }
    }
    return cuaSo;
  }

  // Cửa sổ đang ở trước có thuộc tiến trình game không? (so theo tiến trình, vì game có thể mở hộp thoại con)
  static bool GameDangOTruoc() {
    uint pid;
    GetWindowThreadProcessId(GetForegroundWindow(), out pid);
    if (pid == 0) return false;
    try { return Process.GetProcessById((int)pid).ProcessName.Equals(tenTienTrinh, StringComparison.OrdinalIgnoreCase); }
    catch { return false; }
  }

  // Windows chặn chương trình nền "giật" focus -> tạm gắn luồng mình vào luồng cửa sổ đang ở trước rồi mới gọi
  static void DuaLenTruoc(IntPtr h) {
    uint bo;
    uint luongTruoc = GetWindowThreadProcessId(GetForegroundWindow(), out bo);
    uint luongMinh = GetCurrentThreadId();
    AttachThreadInput(luongMinh, luongTruoc, true);
    if (IsIconic(h)) ShowWindow(h, 9); // đang thu nhỏ -> khôi phục
    BringWindowToTop(h);
    SetForegroundWindow(h);
    AttachThreadInput(luongMinh, luongTruoc, false);
  }

  static bool SanSangBam() {
    if (GameDangOTruoc()) return true;
    IntPtr h = TimCuaSo();
    if (h == IntPtr.Zero) return false;
    // Không thử dồn dập (mỗi lần di chuột là một lệnh): tối đa 3 lần/giây
    if ((DateTime.Now - lanDuaLenCuoi).TotalMilliseconds < 300) return false;
    lanDuaLenCuoi = DateTime.Now;
    DuaLenTruoc(h);
    return GameDangOTruoc();
  }

  // PHẦN RUỘT của cửa sổ (không thanh tiêu đề, không viền), tính theo tọa độ màn hình.
  // Đúng phần ffmpeg gfxcapture quay (capture_border=0, QD-15) -> x, y tỉ lệ 0–1 của người chơi khớp với game.
  static RECT KhungCuaSo(IntPtr h) {
    RECT r;
    GetClientRect(h, out r); // góc trái trên luôn là (0, 0) của chính cửa sổ
    var goc = new POINT();
    ClientToScreen(h, ref goc); // đổi (0, 0) đó ra tọa độ trên màn hình
    r.Left += goc.X; r.Right += goc.X; r.Top += goc.Y; r.Bottom += goc.Y;
    return r;
  }

  static void XuLy(string dong) {
    string[] t = dong.Split(' ');
    var so = CultureInfo.InvariantCulture;
    switch (t[0]) {
      case "ping": Console.WriteLine("pong"); return;
      case "tim": Console.WriteLine(TimCuaSo() != IntPtr.Zero ? "co-cua-so" : "khong-cua-so"); return;
      case "nha": NhaHet(); return;
    }
    // Lệnh NHẢ (phím/nút lên) luôn gửi để không bao giờ kẹt phím. Còn lại phải đúng cửa sổ game.
    bool laLenhNha = (t[0] == "k" || t[0] == "b") && t[t.Length - 1] == "0";
    if (!laLenhNha && !SanSangBam()) {
      // Báo cho người coi máy chủ biết vì sao game không nhận (tối đa 1 lần / 3 giây cho đỡ rối log)
      if ((DateTime.Now - lanBaoBo).TotalSeconds >= 3) {
        lanBaoBo = DateTime.Now;
        Console.WriteLine("bo-lenh: cua so game khong o truoc (co nguoi dang dung may chu? Windows khong cho game gianh focus)");
      }
      return;
    }

    switch (t[0]) {
      case "k": Phim(ushort.Parse(t[1]), t[2] == "1", t[3] == "1"); break;
      case "b": Nut(int.Parse(t[1]), t[2] == "1"); break;
      case "m": {
        var i = new INPUT { type = 0 };
        i.u.mi.dx = int.Parse(t[1]); i.u.mi.dy = int.Parse(t[2]); i.u.mi.dwFlags = MOUSE_MOVE;
        Gui(i);
        break;
      }
      case "p": {
        RECT r = KhungCuaSo(TimCuaSo());
        double x = double.Parse(t[1], so), y = double.Parse(t[2], so);
        SetCursorPos(r.Left + (int)(x * (r.Right - r.Left - 1)), r.Top + (int)(y * (r.Bottom - r.Top - 1)));
        break;
      }
      case "w": {
        var i = new INPUT { type = 0 };
        i.u.mi.mouseData = unchecked((uint)int.Parse(t[1])); i.u.mi.dwFlags = MOUSE_WHEEL;
        Gui(i);
        break;
      }
    }
  }

  public static void Chay(string ten) {
    // Tọa độ thật (không bị Windows co giãn theo tỉ lệ màn hình 125%, 150%...), để đặt chuột đúng chỗ
    SetProcessDPIAware();
    tenTienTrinh = ten;
    Console.WriteLine("san-sang");
    string dong;
    while ((dong = Console.In.ReadLine()) != null) {
      dong = dong.Trim();
      if (dong.Length == 0) continue;
      try { XuLy(dong); } catch (Exception e) { Console.WriteLine("loi " + dong + ": " + e.Message); }
    }
    NhaHet(); // Node đóng kết nối (hết phiên) -> nhả hết trước khi thoát
  }
}
'@

[AgentInput]::Chay($TienTrinh)
