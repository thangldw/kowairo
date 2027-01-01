Kowairo 1.0.0-rc.7: a free pronunciation trainer for Japanese, Mandarin and English, for Vietnamese speakers.

**New in 1.0.0-rc.7: a learning path for Japanese**
- Japanese opens on Lộ trình: 16 units over four levels, showing where you are and what comes next. Nothing is locked.
- Each unit has five steps: how it is said, telling it apart by ear, words, sentences, a short test (80% to pass).
- The voice check proposes the unit to start from and says why; you can pick another. Units whose items you had
  mostly said right in an earlier version count as done.
- Each day is one button: items due for review, the next step of your unit, one weak spot.
- With per-sound scoring on (63 MB, in Giọng của bạn), the app also judges items of the path you had to rate yourself.
- Mandarin and English still open on Hôm nay.

**New in 1.0.0-rc.6**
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
- Speech to text is TinyASR: 35 to 41 MB per language instead of 240 MB, about a second per sentence, and it writes
  nothing when nobody speaks.
- Mandarin per-sound scoring works like the other languages: switch it on and the app downloads its own
  model (241 MB). Nothing to build by hand; an old `models/zh/` folder can be deleted.
- The app asks before it downloads a per-sound model.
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

**Good to know.** The 73 sentences of the Japanese path are written for the app, read by your computer's voice, and not yet
checked by a native speaker; the proposed starting unit is an estimate. Scores were checked on native speakers and system voices, not yet on Vietnamese learners: treat
them as hints. About 4% of Mandarin syllables said by natives are still flagged, and a second tone said for a third
is the slip most often missed.

Everything runs on your computer; recordings are never uploaded. With your own Anthropic API key, conversation features
send text (never audio) to Anthropic. See PRIVACY.md and THIRD_PARTY_NOTICES.md.

**Credits.** Kowairo is a free, personal, non-commercial project. Its Japanese pitch-accent scoring was fitted on the JSUT
corpus by Ryosuke Sonobe, Shinnosuke Takamichi and Hiroshi Saruwatari (University of Tokyo,
[arXiv:1711.00354](https://arxiv.org/abs/1711.00354)); no JSUT audio is included, and commercial use needs the
authors' consent. All models, recordings and licences: THIRD_PARTY_NOTICES.md.

---

Kowairo 1.0.0-rc.7 — app luyện phát âm tiếng Nhật, tiếng Trung, tiếng Anh cho người Việt, miễn phí.

**Mới ở 1.0.0-rc.7: lộ trình học tiếng Nhật**
- **Mở tiếng Nhật là thấy lộ trình** 16 bài qua bốn cấp, biết mình đang ở đâu và sắp học gì. Không khoá bài nào.
- **Mỗi bài năm bước:** hiểu cách đọc, nghe phân biệt, nói từ, nói câu, kiểm tra (đạt từ 80%).
- **Bài đo giọng đề xuất chỗ bắt đầu** và nói rõ lý do. Bài nào bạn đã nói đúng phần lớn ở bản trước thì tính là xong.
- **Mỗi ngày một nút:** ôn mục đến hạn, học tiếp, sửa một điểm yếu.
- Nên bật **Chấm từng âm** (63 MB, trong Giọng của bạn) để app tự chấm được hết phần nói.
- Tiếng Trung và tiếng Anh vẫn mở ở Hôm nay.

**Mới ở 1.0.0-rc.6**
- **Đo giọng trước:** khoảng ba phút nghe và nói theo, app chỉ ra điều nên sửa đầu tiên. Sau 30 và 90 ngày đo lại
  và nghe bản thu đầu tiên bên cạnh bản mới.
- **Ba mục chính:** Hôm nay (một bài chọn sẵn cho bạn), Giọng của bạn (hồ sơ và tiến bộ), Thư viện (mọi bài còn lại).
- **Luyện câu trên giai điệu của người bản ngữ:** đường giọng của bạn hiện ra ngay khi nói, mỗi lượt chỉ sửa một điều.
- **Phòng luyện** về cách đọc, trọng âm, cao độ và thanh điệu, không cần micro. **Đọc một đoạn 30 giây** để biết âm nào
  làm lộ giọng.
- **Chép lời nhanh và nhẹ hơn:** tải 35 đến 41 MB mỗi tiếng thay vì 240 MB, mỗi câu khoảng một giây.
- **Chấm từng âm tiếng Trung** giờ chỉ cần bật lên (tải 241 MB), không phải tự tạo model. Chữ 一, 不, 地 được chấm theo
  cách đọc thật.
- Màn hình không còn đứng khi chấm đoạn dài. App hỏi trước khi tải model chấm âm.
- Giao diện mới, có chế độ tối; có bản Windows và Linux.

**Nên biết.** 73 câu luyện trong lộ trình do người làm app soạn, chưa có người Nhật đọc lại, và dùng giọng máy. Điểm số mới được kiểm tra với người bản ngữ và giọng máy, chưa có người học Việt Nam, nên hãy coi là gợi ý.

**Cài trên Mac.** Tải file zip đúng loại máy (`mac-arm64` cho chip Apple, `mac-x64` cho Intel), giải nén, bấm đúp
`Cai-dat.command`. Lần đầu macOS sẽ từ chối mở vì bản này chưa được Apple ký: bấm Xong, vào Cài đặt hệ thống → Quyền
riêng tư & Bảo mật, bấm Vẫn mở và nhập mật khẩu máy.

**Cài trên Windows.** Giải nén, chạy `Kowairo.exe`; nếu Windows cảnh báo, bấm Thông tin thêm → Vẫn chạy.

Model được tải một lần khi dùng lần đầu, sau đó chạy không cần mạng.

**Ghi công.** Kowairo là dự án cá nhân, miễn phí, phi thương mại. Phần chấm cao độ tiếng Nhật được tinh chỉnh bằng bộ
JSUT của Ryosuke Sonobe, Shinnosuke Takamichi và Hiroshi Saruwatari (Đại học Tokyo). App không chứa bản ghi âm nào của
JSUT; muốn dùng thương mại phải xin phép các tác giả.
