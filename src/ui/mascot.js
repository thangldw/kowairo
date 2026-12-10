// Kowa, the app's mascot: a small round songbird drawn inline (original artwork). The mood changes
// the eyes, beak and a floating note; the speech bubble carries one short line.
const EYES = {
  happy: '<path d="M38 44q4-5 8 0M58 44q4-5 8 0" fill="none" stroke="var(--kowa-ink)" stroke-width="3" stroke-linecap="round"/>',
  calm: '<circle cx="42" cy="44" r="3.4" fill="var(--kowa-ink)"/><circle cx="62" cy="44" r="3.4" fill="var(--kowa-ink)"/><circle cx="43.2" cy="42.8" r="1.1" fill="#fff"/><circle cx="63.2" cy="42.8" r="1.1" fill="#fff"/>',
  sleepy: '<path d="M38 45h8M58 45h8" stroke="var(--kowa-ink)" stroke-width="3" stroke-linecap="round"/>',
};
const BEAK = {
  open: '<path d="M47 51l5 9 5-9z" fill="var(--kowa-beak)"/><path d="M48.5 53.5h7" stroke="#c0392b" stroke-width="1.5"/>',
  closed: '<path d="M47 51l5 6 5-6z" fill="var(--kowa-beak)"/>',
};

// mood: 'happy' (open beak, note), 'cheer' (happy eyes, closed beak), 'calm', 'sleepy'.
export function kowaSvg(mood = 'calm', size = 72) {
  const eyes = mood === 'happy' || mood === 'cheer' ? EYES.happy : EYES[mood] || EYES.calm;
  const beak = mood === 'happy' ? BEAK.open : BEAK.closed;
  return `<svg class="kowa kowa-${mood}" width="${size}" height="${size}" viewBox="0 0 104 104" aria-hidden="true">
    <ellipse cx="52" cy="96" rx="24" ry="4" fill="var(--kowa-shadow)"/>
    <path d="M34 22q6-14 18-8q-6 2-6 8" fill="var(--kowa-body)"/>
    <circle cx="52" cy="54" r="34" fill="var(--kowa-body)"/>
    <ellipse cx="52" cy="66" rx="21" ry="18" fill="var(--kowa-belly)"/>
    <path d="M19 58q-9 6-5 16q8-2 12-10z" fill="var(--kowa-wing)"/>
    <path d="M85 58q9 6 5 16q-8-2-12-10z" fill="var(--kowa-wing)"/>
    <circle cx="33" cy="54" r="5" fill="var(--kowa-cheek)"/><circle cx="71" cy="54" r="5" fill="var(--kowa-cheek)"/>
    ${eyes}${beak}
    <path d="M44 88l-3 6M60 88l3 6" stroke="var(--kowa-beak)" stroke-width="3" stroke-linecap="round"/>
    ${mood === 'happy' ? '<g class="kowa-note" fill="var(--kowa-ink)"><circle cx="90" cy="26" r="4"/><path d="M93.5 26V10l7-2v5l-7 2" stroke="var(--kowa-ink)" stroke-width="2" fill="none"/></g>' : ''}
    ${mood === 'sleepy' ? '<text x="80" y="24" font-size="14" font-weight="700" fill="var(--kowa-ink)">z</text>' : ''}
  </svg>`;
}

// The mascot with a speech bubble.
export function kowaSays(text, mood = 'calm') {
  return `<div class="kowa-row">${kowaSvg(mood)}<p class="kowa-bubble">${text}</p></div>`;
}
