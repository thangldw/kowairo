Kowairo 1.0.0-rc.2: a free pronunciation trainer for Japanese, Mandarin and English, for Vietnamese speakers.

**New in this version**
- Windows and Linux builds (x64), alongside the Mac builds.
- The app tells you when a newer version is out: it checks once a day and offers to open the download
  page; the menu also has a "Kiểm tra bản mới" button. It never downloads or installs anything by itself.
- Appearance setting (menu → Giao diện): light, dark or follow the system, and three text sizes.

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

Kowairo 1.0.0-rc.2 — app luyện phát âm tiếng Nhật, tiếng Trung, tiếng Anh cho người Việt, miễn phí.

Mới: có bản cho Windows và Linux; app tự báo khi có phiên bản mới (mỗi ngày kiểm tra một lần, hoặc bấm
"Kiểm tra bản mới" trong menu); thêm mục Giao diện để chọn nền sáng, tối hoặc theo máy và ba cỡ chữ.

Cài trên Mac: tải file zip đúng loại máy (arm64 cho Apple Silicon, x64 cho Intel; model được tải một lần khi
dùng lần đầu, sau đó chạy không cần mạng), giải nén, bấm đúp `Cai-dat.command`. Lần đầu macOS sẽ từ
chối mở vì bản này chưa được Apple ký: bấm Xong, vào Cài đặt hệ thống → Quyền riêng tư & Bảo mật, bấm Vẫn
mở và nhập mật khẩu máy. Trên Windows: giải nén, chạy `Kowairo.exe` (nếu Windows cảnh báo, bấm Thông tin
thêm → Vẫn chạy). Muốn chấm từng âm tiếng Trung, trên Mac chạy `Tao-model-tieng-Trung.command` một lần.
