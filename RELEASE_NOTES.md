Kowairo 1.0.0-rc.5: a free pronunciation trainer for Japanese, Mandarin and English, for Vietnamese speakers.

**New in this version**
- Measure your voice first: about three minutes of listening and repeating, then a profile of five sides
  of your speech with the one thing to fix first. Skip it with "Tôi mới bắt đầu".
- Three main places: Hôm nay (one exercise chosen for you), Giọng của bạn (your profile and progress) and
  Thư viện (the course and everything else).
- Sentence practice: words stand on the native speaker's melody, your line is drawn as you speak, and
  each take ends with one thing to change. Say the sentence, drill the phrases that came out weakest, say it
  again and hear the difference; finished sentences come back after some days.
- Measure again after 30 and 90 days: Hôm nay asks for it, and Giọng của bạn plays your first recording next
  to the new one.
- Practice labs, two per language, in Thư viện: how letters, kana, pinyin and characters are read, and the
  rules of stress, pitch accent and tone, in ten-question rounds without a microphone.
- "Đọc một đoạn 30 giây": read one passage and see which sounds give the accent away.
- Other native readers for many practice sentences ("Giọng khác"), each with their own melody.
- Mandarin sentences you add, and free speech, are scored with the tones people say: 一 and 不 change with
  the next syllable and the particle 地 is "de". Sentences added earlier are read again by themselves.
- The screen no longer freezes while the sounds of a longer recording are scored.
- Shadowing stars now reward moving your voice like the speaker. The old score favoured flat voices, so
  personal bests start again; stars already earned still count towards badges.
- Clearer Vietnamese text in Be Vietnam Pro, and a new first screen.
- A new look: blue on a warm cream background, with a matching dark mode, shared with thangldw.github.io.
- Settings (theme, voice, people, reminder, sync, backup, install) moved to their own Cài đặt screen.
- "Sửa lỗi nhanh": about two minutes on the five items you miss most, offered in Hôm nay. Fixing
  weak spots is the shortest way to improve.
- Kowa, a small songbird, sits in Hôm nay and reacts at the end of each session.
- Shadowing stars: every library phrase earns up to three stars from its intonation score and keeps
  your best; the library list shows stars and takes per clip. A new personal best gets a small
  celebration. Shadowing takes now count towards the daily streak.
- "Nghe mẫu rồi nghe bạn": hear the model phrase and your own take back to back.
- Badges in Giọng của bạn (streaks, takes, practice days, shadowing, dictation, stories, all three
  languages), each with its progress; a new one is announced once.
- A good session ends with confetti
  (turned off when the system asks for reduced motion).
- Windows and Linux builds (x64), a notice when a newer version is out (daily check, or "Kiểm tra bản
  mới" in Cài đặt; nothing is downloaded by the app), and a light/dark theme and text size setting.

**Which file to download**
- Mac: `mac-arm64` for Apple Silicon, `mac-x64` for Intel.
- Windows: `windows-x64`. Linux: `linux-x64`.
- These are `-light` builds: each model downloads once, the first time it is needed, and then works
  offline. A `-full` build with the models inside can be made with `tools/desktop-build.sh`.

**Install (Mac).** Unzip and double-click `Cai-dat.command`. The build is not signed with an Apple
Developer ID, so macOS first refuses to open the script: click Done, then System Settings → Privacy &
Security → Open Anyway (next to the message about `Cai-dat.command`), and confirm with your password.

**Install (Windows).** Unzip and run `Kowairo.exe`. If SmartScreen warns, click More info → Run anyway.

**Install (Linux).** Unzip and run `./Kowairo`. If it stops at the sandbox, run `./Kowairo --no-sandbox`.

**Mandarin per-sound scoring.** The model is not included because its licence is not stated. On a Mac run
`Tao-model-tieng-Trung.command` once; on Windows or Linux see "Install" in README.md. Tones are scored from
pitch without it.

Everything runs on your computer; recordings are never uploaded. See PRIVACY.md and THIRD_PARTY_NOTICES.md.

---

Kowairo 1.0.0-rc.5 — app luyện phát âm tiếng Nhật, tiếng Trung, tiếng Anh cho người Việt, miễn phí.

Mới: giao diện màu xanh trên nền kem (có chế độ tối), màn Cài đặt riêng, "Sửa lỗi nhanh" (khoảng 2 phút cho các mục bạn hay sai nhất), chim Kowa chào bạn và cổ vũ sau mỗi buổi, vòng tròn mục tiêu
20 lượt mỗi ngày; sao và kỷ lục cho từng câu shadowing trong thư viện, nút "Nghe mẫu rồi nghe bạn", huy hiệu trên trang chính
(chuỗi ngày, số lượt nói, shadowing, nghe chép, truyện ngắn) và hiệu ứng chúc mừng khi lập kỷ lục hoặc xong một buổi tốt.
Cũng mới: có bản Windows và Linux, báo phiên bản mới, chọn nền sáng/tối và cỡ chữ.

Cài trên Mac: tải file zip đúng loại máy (arm64 cho Apple Silicon, x64 cho Intel; model được tải một lần khi
dùng lần đầu, sau đó chạy không cần mạng), giải nén, bấm đúp `Cai-dat.command`. Lần đầu macOS sẽ từ
chối mở vì bản này chưa được Apple ký: bấm Xong, vào Cài đặt hệ thống → Quyền riêng tư & Bảo mật, bấm Vẫn
mở và nhập mật khẩu máy. Trên Windows: giải nén, chạy `Kowairo.exe` (nếu Windows cảnh báo, bấm Thông tin
thêm → Vẫn chạy). Muốn chấm từng âm tiếng Trung, trên Mac chạy `Tao-model-tieng-Trung.command` một lần.
