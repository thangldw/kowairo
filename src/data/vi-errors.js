// Sounds that Vietnamese speakers are widely reported to find hard, per language, as sound keys
// (see scoring/sound-profile.js) with a one-line reason in Vietnamese. The list comes from teaching
// literature and contrastive descriptions, not from measurements made with this app; a learner's own
// "weak sounds" list, once it exists, is the better guide.
export const VI_ERRORS = {
  ja: [
    { key: 'つ', why: 'Tiếng Việt không có âm đầu /ts/, nên つ dễ thành ちゅ hoặc す.' },
    { key: 'ー', why: 'Tiếng Việt không phân biệt nguyên âm dài ngắn; おばさん và おばあさん dễ đọc như nhau.' },
    { key: 'っ', why: 'Âm ngắt là một nhịp im lặng; người Việt hay bỏ, きって thành きて.' },
    { key: 'ん', why: 'ん chiếm trọn một nhịp và đổi vị trí lưỡi theo âm sau; hay bị đọc ngắn như âm cuối tiếng Việt.' },
    { key: 'や', why: 'Hàng や hay bị đọc thành じゃ (nhất là giọng Bắc đọc d, gi, r như /z/).' },
    { key: 'ざ', why: 'ざ じ ず ぜ ぞ dễ lẫn với じゃ じゅ じょ và với hàng や.' },
    { key: 'し', why: 'し là âm xát vòm lợi, khác cả s và x tiếng Việt; hay lẫn với す hoặc ち.' },
  ],
  zh: [
    { key: 'i:zh', why: 'Âm quặt lưỡi không bật hơi; hay lẫn với z và j.' },
    { key: 'i:ch', why: 'Âm quặt lưỡi bật hơi; tiếng Việt không đối lập bật hơi ở vị trí này nên hay thành zh.' },
    { key: 'i:r', why: 'r tiếng Trung là âm quặt lưỡi xát, khác r rung và r /z/ của tiếng Việt.' },
    { key: 'i:q', why: 'q bật hơi mạnh, mặt lưỡi; hay bị đọc như ch tiếng Việt, thiếu hơi.' },
    { key: 'i:x', why: 'x mặt lưỡi, khác x và s tiếng Việt; hay lẫn với sh.' },
    { key: 'i:z', why: 'z là âm tắc xát đầu lưỡi; hay bị đọc thành /z/ xát như d, gi giọng Bắc.' },
    { key: 'i:c', why: 'c là /tsʰ/ bật hơi; tiếng Việt không có, hay thành s hoặc x.' },
    { key: 'f:yu', why: 'ü phải tròn môi với lưỡi ở vị trí i; hay thành u hoặc uy.' },
    { key: 't:1', why: 'Thanh 1 cao và phẳng suốt; người Việt hay hạ giọng cuối âm tiết, nghe thành thanh 4.' },
    { key: 't:3', why: 'Thanh 3 trong câu chủ yếu là giọng thấp; hay bị đọc như thanh hỏi rồi lẫn với thanh 2.' },
  ],
  en: [
    { key: 'θ', why: 'Tiếng Việt không có /θ/; think hay bị đọc bằng "th" bật hơi của tiếng Việt hoặc /t/.' },
    { key: 'ð', why: 'this, that hay thành /d/ hoặc /z/.' },
    { key: 'ʃ', why: 'she và see dễ đọc như nhau, nhất là giọng Bắc không phân biệt s và x.' },
    { key: 'dʒ', why: 'job, age: hay thành /z/ hoặc âm "gi" tiếng Việt, mất phần tắc ở đầu.' },
    { key: 'tʃ', why: 'ch tiếng Anh có bật hơi và xát rõ hơn "ch" tiếng Việt; ở cuối từ (watch) hay bị nuốt.' },
    { key: 'z', why: '/z/ cuối từ (is, days) hay thành /s/ hoặc bị bỏ, vì tiếng Việt không có âm xát cuối.' },
    { key: 'æ', why: 'cat, bad: hay thành "e" hoặc "a", lẫn với bed.' },
    { key: 'ɪ', why: 'ship và sheep: /ɪ/ ngắn và lỏng, hay bị đọc thành "i" căng.' },
    { key: 'l', why: 'l cuối từ (feel, well) hay thành "n" hoặc "u", hoặc bị bỏ.' },
  ],
};
