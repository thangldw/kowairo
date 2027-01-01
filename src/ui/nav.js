// The three main places, as a bottom bar on phones and a side rail on wide screens.
const ICONS = {
  today: '<path d="M3 15c3 0 3-9 7-9s3 12 7 12 3-5 4-5"/>',
  voice: '<path d="M5 10v4M9 6v12M13 3v18M17 7v10M21 10v4"/>',
  library: '<path d="M5 4v16M10 4v16M15 5l4 15"/>',
};
const GEAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M17 7h3M4 17h3M11 17h9" fill="none"/><circle cx="15" cy="7" r="2" fill="none"/><circle cx="9" cy="17" r="2" fill="none"/></svg>';

export const navHtml = (active, lang) => `<nav class="tabs" aria-label="Các mục chính">${[['today', `#/${lang}`, lang === 'ja' ? 'Lộ trình' : 'Hôm nay'], ['voice', `#/${lang}/voice`, 'Giọng của bạn'], ['library', `#/${lang}/library`, 'Thư viện']]
  .map(([id, href, label]) => `<a href="${href}" ${id === active ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[id]}</svg><span>${label}</span></a>`).join('')}</nav>`;

// The line above every main screen: the language (with the way to change it) and the settings.
export const topHtml = (name, others) => `<div class="top">
  <details class="menu" id="menu"><summary aria-label="Đổi ngôn ngữ, đang học ${name.replace(/<[^>]*>/g, "")}">${name}</summary><div class="menu-items">${others}</div></details>
  <a class="settings-link" href="#/settings" aria-label="Cài đặt">${GEAR}</a></div>`;
