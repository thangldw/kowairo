// Small drawing of the pitch movement an item asks for, or of another pattern it could have (`id`).
import { DRIVERS } from '../scoring/langs.js';
import { buildTemplate } from '../scoring/template.js';

export function sparkline(lang, item, id = null) {
  if (item.kind === 'listen' || item.kind === 'focus' || item.kind === 'chunk') return '';
  if (item.kind === 'terminal') {
    const up = item.expect === 'rise' || item.expect === 'raised';
    return `<svg class="spark" viewBox="0 0 100 36" aria-hidden="true"><path d="M6 20 H62 L94 ${up ? 6 : 32}" /></svg>`;
  }
  const d = DRIVERS[lang];
  const tpl = buildTemplate(d.units(item, id ?? d.expectedId(item)), 40, d.smoothing);
  const y = (st) => (18 - Math.max(-5.5, Math.min(5.5, st)) * 2.7).toFixed(1);
  const pts = Array.from(tpl.st, (st, i) => `${(4 + (i * 92) / 39).toFixed(1)},${y(st)}`).join(' ');
  const ticks = tpl.edges.slice(1).map(([e]) => `<line x1="${(4 + e * 92).toFixed(1)}" y1="3" x2="${(4 + e * 92).toFixed(1)}" y2="33" />`).join('');
  return `<svg class="spark" viewBox="0 0 100 36" aria-hidden="true">${ticks}<polyline points="${pts}" /></svg>`;
}
