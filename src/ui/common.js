// Strings and icons shared by the practice and shadowing screens.

export const ICON = {
  speaker: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 8.5a5 5 0 010 7" fill="none"/></svg>',
  melody: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 16c3 0 3-8 6-8s3 8 6 8 3-5 6-5" fill="none"/></svg>',
  replay: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5v14l12-7z"/></svg>',
  next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none"/></svg>',
  prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none"/></svg>',
  swap: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h13l-3-3M20 16H7l3 3" fill="none"/></svg>',
};

export const QUALITY_TEXT = {
  too_quiet: 'Âm lượng quá nhỏ. Đưa máy lại gần miệng hơn rồi thu lại.',
  no_voice: 'Không nghe thấy giọng nói. Bấm thu rồi đọc to.',
  clipping: 'Âm thanh bị vỡ vì quá to. Giữ máy xa hơn một chút rồi thu lại.',
  noisy: 'Xung quanh quá ồn nên chưa chấm được. Tìm chỗ yên tĩnh hơn rồi thu lại.',
};

// "2026-12-29" as "29/12", or "hôm nay" for today.
export const dayLabel = (day, now = new Date()) => {
  const d = new Date(`${day}T12:00:00`);
  return d.toDateString() === now.toDateString() ? 'hôm nay' : d.toLocaleDateString('vi-VN', { day: 'numeric', month: 'numeric' });
};

export function micErrorText(err) {
  if (err.name === 'NotAllowedError' || err.name === 'SecurityError') {
    return 'Trang chưa được phép dùng micro. Cho phép micro trong cài đặt trình duyệt rồi bấm Thu âm lại.';
  }
  if (err.name === 'NotFoundError') return 'Không tìm thấy micro nào trên thiết bị này.';
  return `Lỗi: ${err.message}`;
}
