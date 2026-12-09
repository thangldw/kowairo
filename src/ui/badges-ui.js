// Badge strip for the home screen and the one-time announcement of newly earned badges.
import { badgeStatus, newBadges } from '../badges.js';
import { badgeFacts, getSeenBadges, saveSeenBadges } from '../store.js';
import { celebrate, toast } from './celebrate.js';
import { esc } from './notation.js';

export function badgesHtml() {
  const all = badgeStatus(badgeFacts()), earned = all.filter((b) => b.earned).length;
  return `
    <details class="note badges">
      <summary>Huy hiệu <span class="badge-count">${earned}/${all.length}</span>
        <span class="badge-peek" aria-hidden="true">${all.filter((b) => b.earned).map((b) => b.icon).join('') || all.slice(0, 3).map((b) => `<span class="locked">${b.icon}</span>`).join('')}</span></summary>
      <ul class="badge-grid">${all.map((b) => `
        <li class="badge${b.earned ? ' earned' : ''}" title="${esc(b.how)}">
          <span class="badge-icon" aria-hidden="true">${b.icon}</span>
          <span class="badge-name">${esc(b.name)}</span>
          <span class="badge-how">${b.earned ? 'Đã đạt' : `${b.have}/${b.goal} · ${esc(b.how)}`}</span>
          ${b.earned ? '' : `<span class="badge-bar"><span style="width:${(100 * b.have) / b.goal}%"></span></span>`}
        </li>`).join('')}</ul>
    </details>`;
}

// Announces badges earned since the last call: confetti and a toast, once per badge.
export function announceBadges() {
  const fresh = newBadges(badgeFacts(), getSeenBadges());
  if (!fresh.length) return;
  saveSeenBadges(fresh.map((b) => b.id));
  celebrate();
  toast(fresh.map((b) => `<b>${b.icon} Huy hiệu mới: ${esc(b.name)}</b>`).join('<br>'));
}
