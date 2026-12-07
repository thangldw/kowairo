Kowairo, a free pronunciation trainer for Japanese, Mandarin and English, for Vietnamese speakers.

**Install (Mac).** Pick `arm64` for Apple Silicon or `x64` for Intel, and `-light` (about 180 MB; models
download once on first use, then work offline) or `-full` (models inside, works offline from the start). Download it, unzip, double-click
`Cai-dat.command`. This build is not signed with an Apple Developer ID, so macOS first refuses to open
the script: click Done, then System Settings → Privacy & Security → Open Anyway (next to the message
about `Cai-dat.command`), and confirm with your password. The app opens normally after that.

**Mandarin per-sound scoring.** The model is not included because its licence is not stated. Run
`Tao-model-tieng-Trung.command` once to build it on your Mac from its authors' original (needs python3,
about 6 GB of free memory and a 1.5 GB download). Tones are scored from pitch without it.

Everything runs on your Mac; recordings are never uploaded. See PRIVACY.md and THIRD_PARTY_NOTICES.md.

---

Kowairo là app luyện phát âm tiếng Nhật, tiếng Trung, tiếng Anh cho người Việt, miễn phí. Cài trên Mac:
tải file zip đúng loại máy (arm64 cho Apple Silicon, x64 cho Intel; bản light nhẹ hơn và tải model khi dùng lần đầu, bản full có sẵn model), giải nén, bấm đúp `Cai-dat.command`.
Lần đầu macOS sẽ từ chối mở vì bản này chưa được Apple ký: bấm Xong, vào Cài đặt hệ thống → Quyền riêng
tư & Bảo mật, kéo xuống chỗ báo về `Cai-dat.command`, bấm Vẫn mở và nhập mật khẩu máy. Muốn chấm từng âm tiếng Trung, chạy
`Tao-model-tieng-Trung.command` một lần.
