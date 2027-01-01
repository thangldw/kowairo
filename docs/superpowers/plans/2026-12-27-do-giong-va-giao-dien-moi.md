# Đợt 1: kế hoạch thực hiện

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** bài đo giọng → hồ sơ giọng → bài hôm nay, trong khung ba mục mới, chữ nằm trên giai điệu.
**Architecture:** logic thuần trong `src/scoring/profile.js` và `src/data/probe.js`; mỗi màn một file trong `src/ui/`; `src/app.js` giữ router và màn luyện từ.
**Tech Stack:** JavaScript thuần (ES modules), không bước build, `node --test`; Python qua `uv` chỉ cho công cụ căn chữ và e2e.
**Spec:** `docs/superpowers/specs/2026-12-27-do-giong-va-giao-dien-moi-design.md`

## Global Constraints
- Không thêm phụ thuộc npm; bản thu không rời máy; dữ liệu cũ đọc được nguyên vẹn; mọi route cũ vẫn chạy.
- Mức: dưới 50% cần tập, 50 đến 79% đang lên, từ 80% tốt; ngữ điệu 60/75; dưới 2 kết quả là "chưa đo".
- Vùng chạm từ 44px, WCAG AA, `prefers-reduced-motion`, sáng/tối, ba cỡ chữ. Sau mỗi thay đổi `src/`: `npm run sw`.

## Review Focus
1. Từ chối micro giữa bài đo: vẫn vào được app, có hồ sơ phần Nghe.
2. Bỏ qua cả hai câu: ngữ điệu và nhịp ghi "chưa đo", không bị chọn làm điều sửa trước.
3. Bỏ dở rồi mở lại hôm sau: làm lại từ đầu, không trộn hai ngày.
4. Đổi ngôn ngữ: hồ sơ và mốc tách theo từng tiếng.
5. `localStorage` hoặc IndexedDB bị chặn: vẫn đo và xem được trong phiên.

## Tasks
- [x] 1. Căn chữ: `tools/melody-align.py`, `tools/melody-build.mjs` → `MELODY[file] = { t0, t1, units: [text, start, end, db, space][], pitch: [t, st][] }`. Test: mọi câu đo có dữ liệu, thời điểm tăng dần, ghép lại đúng lời câu.
- [x] 2. `src/data/probe.js`: `PROBE = { version, ja|zh|en: { ears: id[4], words: id[8], clips: file[2] } }`. `src/scoring/profile.js`: `ratioLevel(right, n)`, `sentenceLevels(cmps)`, `buildLevels(results)` → `{ word, intonation, rhythm, ear, sounds }` (0 chưa đo, 1 đến 3), `firstFix(levels)`. Test từng mốc, thiếu dữ liệu, bằng điểm.
- [x] 3. `store.js`: `getVoice(lang)`, `saveVoice(lang, entry)`, `getMeasureDraft`, `saveMeasureDraft`; `takes.js`: `saveProbeTake`, `loadProbeTake`, `removeTakes(profileId)`. Test: dữ liệu cũ, tách theo tiếng, bản nháp hết hạn.
- [x] 4. `src/ui/melody.js`: `melodyRows(units, width, measure)` thuần, `mountMelody(el, data, opts)` → `{ seek, drawUser, destroy }`. Test chia dòng không tràn.
- [x] 5. Font và khung: `vendor/be-vietnam-pro/`, `src/ui/nav.js`, `today-screen.js`, `voice-screen.js`, `library-screen.js`; tách thẻ khỏi `app.js`.
- [x] 6. `src/ui/measure-screen.js`, màn chào mới, `src/ui/sentence-screen.js`; đường giọng trực tiếp qua `onChunk` của recorder; màn luyện từ gọn lại.
- [x] 7. e2e (`tools/e2e.py`), ảnh chụp 390/1440 sáng/tối, README, DESIGN, RELEASE_NOTES, giấy phép font.
