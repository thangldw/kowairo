# Privacy

Kowairo has no server, no accounts, no analytics and no advertising.

- **Your voice** is recorded and analysed on your device. Recordings are never uploaded. The first and
  latest take of each item are kept on the device (IndexedDB) so that you can compare them; clearing
  the app's data removes them.
- **Progress and settings** are stored on the device (browser storage, or the desktop app's profile
  folder). A backup file or the sync folder is written only when you choose to.
- **Claude (optional).** If you enter your own Anthropic API key, the conversation, explanation and
  story features send text to Anthropic's API from your device with your key: what you typed or what
  the on-device recogniser transcribed, plus the lesson text. Audio is never sent. The key stays on the
  device and is left out of backups. Anthropic's handling of that text is covered by Anthropic's own
  terms and privacy policy.
- **Downloads.** On first use the web app fetches model files from Hugging Face and the speech
  recognition library from jsDelivr. These services see your IP address as with any download. Its other
  libraries are served with the app itself (`vendor/`). The desktop app can carry the models with it instead.
- **Desktop shortcut.** The look-up shortcut reads the clipboard only at the moment you press it.

Contact: open an issue on the project's GitHub page.

---

# プライバシーについて

Kowairo にはサーバー、アカウント、アクセス解析、広告がありません。音声は端末内で解析され、送信されません。
学習記録は端末内に保存されます。ご自身の Anthropic API キーを入力した場合に限り、会話・解説・ストーリー機能で
テキスト(音声ではありません)が端末から Anthropic の API に直接送信されます。キーは端末内にのみ保存され、
バックアップには含まれません。

# Quyền riêng tư

Kowairo không có máy chủ, tài khoản, đo lường hay quảng cáo. Giọng nói được phân tích ngay trên máy và
không gửi đi. Tiến độ lưu trên máy. Chỉ khi bạn tự nhập API key của Anthropic, các mục Hội thoại, Giải
thích và Truyện ngắn mới gửi phần chữ (không phải giọng nói) thẳng từ máy tới API của Anthropic. Key chỉ
lưu trên máy và không nằm trong file sao lưu.
