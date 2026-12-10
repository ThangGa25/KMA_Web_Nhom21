// BỘ THÍCH ỨNG BITRATE THEO MẠNG (09/12). Người làm: Thăng + Mây
//
// Ví dụ đời thường: bạn đổ nước (video) qua một cái ống (mạng). Ống nhỏ mà đổ mạnh thì tràn (rớt gói, giật).
// Bộ này làm việc của người đứng vặn vòi: thấy tràn thì vặn nhỏ NGAY, thấy ống thông suốt một lúc lâu thì vặn lớn từ từ.
//
// Mỗi giây người chơi gửi về 1 "mẫu": { mat, rtt }
//   mat = tỉ lệ gói mất trong giây vừa rồi (0–1), rtt = ping đi + về (ms)
// Bộ này trả về bitrate mới (vd '4M') nếu cần đổi, không thì trả null.
//
// Cách ngoài kia làm (GeForce NOW, Google Meet...): giảm nhanh – tăng chậm (AIMD / "thận trọng khi tăng"),
// vì giảm trễ thì người chơi giật, còn tăng trễ chỉ hình kém nét hơn một chút.
// File này KHÔNG đụng ffmpeg hay WebRTC: chỉ là phép tính -> test được bằng npm test.

const BAC_MBPS = [1, 2, 4, 8, 15]; // các mức bitrate (Mbps) từ thấp lên cao

const NGUONG = {
  matXau: 0.05,        // mất >= 5% gói trong 1 giây = xấu
  matRatXau: 0.15,     // mất >= 15% = rất xấu -> hạ 2 mức
  rttXau: 300,         // ping >= 300 ms = xấu (hàng đợi mạng đang đầy)
  matTot: 0.01,        // mất < 1% ...
  rttTot: 120,         // ... và ping < 120 ms = tốt
};
const SO_MAU_XAU_DE_HA = 2;     // xấu liên tiếp 2 giây mới hạ (tránh hạ vì 1 giây nhiễu)
const SO_MAU_NGHI = 5;          // sau khi đổi bitrate, bỏ qua 5 giây (ffmpeg khởi động lại, số đo lộn xộn)
const CHO_TANG_MAC_DINH = 15;   // phải tốt liên tục 15 giây mới tăng 1 mức
const CHO_TANG_TOI_DA = 120;
const SO_MAU_THU_TANG = 30;     // vừa tăng mà 30 giây sau đã phải hạ = tăng hố -> lần sau chờ lâu gấp đôi

// '15M' -> 15 ; '800k' -> 0.8 ; sai định dạng -> null
function docMbps(chu) {
  const m = /^(\d+(?:\.\d+)?)([kKmM])$/.exec(String(chu).trim());
  if (!m) return null;
  const so = Number(m[1]);
  return m[2].toLowerCase() === 'k' ? so / 1000 : so;
}

function veChu(mbps) {
  return mbps < 1 ? `${Math.round(mbps * 1000)}k` : `${mbps}M`;
}

// Các mức được dùng = các bậc <= trần; trần (cấu hình trong may-chu-game.json) luôn là mức cao nhất
function taoDanhSachBac(tranChu) {
  const tran = docMbps(tranChu) || 15;
  const bac = BAC_MBPS.filter((b) => b < tran);
  bac.push(tran);
  return bac;
}

// tranChu: bitrate tối đa, vd '15M'. Bắt đầu ở mức tối đa (mạng LAN tốt thì khỏi chờ), mạng yếu thì tự hạ sau ~2 giây.
function taoBoThichUng(tranChu = '15M') {
  const bac = taoDanhSachBac(tranChu);
  let muc = bac.length - 1;
  let mauXau = 0;
  let mauTot = 0;
  let nghi = 0;
  let choTang = CHO_TANG_MAC_DINH;
  let conThuTang = 0; // > 0: vừa tăng, đang theo dõi xem có phải hạ lại không

  function doiMuc(mucMoi) {
    muc = Math.max(0, Math.min(bac.length - 1, mucMoi));
    mauXau = 0;
    mauTot = 0;
    nghi = SO_MAU_NGHI;
    return veChu(bac[muc]);
  }

  function nap({ mat = 0, rtt = null } = {}) {
    if (conThuTang > 0) {
      conThuTang--;
      if (conThuTang === 0) choTang = CHO_TANG_MAC_DINH; // tăng xong ổn định -> bình thường lại
    }
    if (nghi > 0) {
      nghi--;
      return null;
    }

    const rat = mat >= NGUONG.matRatXau;
    const xau = rat || mat >= NGUONG.matXau || (rtt !== null && rtt >= NGUONG.rttXau);
    const tot = mat < NGUONG.matTot && (rtt === null || rtt < NGUONG.rttTot);

    if (xau) {
      mauTot = 0;
      mauXau++;
      if ((mauXau >= SO_MAU_XAU_DE_HA || rat) && muc > 0) {
        if (conThuTang > 0) choTang = Math.min(choTang * 2, CHO_TANG_TOI_DA); // tăng hố
        conThuTang = 0;
        return doiMuc(muc - (rat ? 2 : 1));
      }
      return null;
    }

    mauXau = 0;
    mauTot = tot ? mauTot + 1 : 0;
    if (mauTot >= choTang && muc < bac.length - 1) {
      conThuTang = SO_MAU_THU_TANG;
      return doiMuc(muc + 1);
    }
    return null;
  }

  return {
    nap,
    bitrate: () => veChu(bac[muc]),
    bac: () => bac.map(veChu),
  };
}

module.exports = { taoBoThichUng, docMbps, taoDanhSachBac, NGUONG };
