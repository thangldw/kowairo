// Badges: milestones computed from what is already stored (see badgeFacts in store.js), so they
// need no separate bookkeeping and stay right after a backup is imported. Each has a target; the
// home screen shows earned ones in colour and the next ones with their progress.

export const BADGES = [
  { id: 'streak-3', icon: '🔥', name: 'Ba ngày liền', how: 'Luyện 3 ngày liên tiếp', fact: 'bestStreak', goal: 3 },
  { id: 'streak-7', icon: '🔥', name: 'Một tuần không nghỉ', how: 'Luyện 7 ngày liên tiếp', fact: 'bestStreak', goal: 7 },
  { id: 'streak-30', icon: '🏆', name: 'Một tháng bền bỉ', how: 'Luyện 30 ngày liên tiếp', fact: 'bestStreak', goal: 30 },
  { id: 'takes-50', icon: '🎙️', name: '50 lượt nói', how: 'Thu âm 50 lượt', fact: 'takes', goal: 50 },
  { id: 'takes-500', icon: '🎙️', name: '500 lượt nói', how: 'Thu âm 500 lượt', fact: 'takes', goal: 500 },
  { id: 'days-20', icon: '📅', name: '20 ngày luyện', how: 'Luyện trong 20 ngày khác nhau', fact: 'activeDays', goal: 20 },
  { id: 'shadow-20', icon: '🌊', name: 'Bóng theo giọng', how: 'Shadowing 20 lượt trong thư viện', fact: 'shadowTakes', goal: 20 },
  { id: 'stars-15', icon: '⭐', name: 'Mười lăm sao', how: 'Gom 15 sao shadowing', fact: 'shadowStars', goal: 15 },
  { id: 'dict-10', icon: '👂', name: 'Tai thính', how: 'Nghe chép đúng từ 80% ở 10 đoạn', fact: 'dictation', goal: 10 },
  { id: 'story-3', icon: '📖', name: 'Người kể chuyện', how: 'Hoàn thành 3 truyện ngắn', fact: 'stories', goal: 3 },
  { id: 'polyglot', icon: '🌏', name: 'Đa ngữ', how: 'Luyện cả ba thứ tiếng', fact: 'languages', goal: 3 },
];

// [{ ...badge, have, earned }] in list order.
export function badgeStatus(facts) {
  return BADGES.map((b) => { const have = Math.min(facts[b.fact] || 0, b.goal); return { ...b, have, earned: have >= b.goal }; });
}

// Earned badges not yet announced.
export function newBadges(facts, seen) {
  const s = new Set(seen);
  return badgeStatus(facts).filter((b) => b.earned && !s.has(b.id));
}
