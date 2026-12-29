// The passage read aloud in the 30-second voice check (src/ui/voice-screen.js), one per language,
// written for the app. Each packs in the sounds that Vietnamese speakers are reported to find hard
// (data/vi-errors.js), several times each where the text allows, so that one slip does not decide.
//
// A sentence is { vi, words }. A word is [text as shown, what is said, text that follows it]:
//   en: phoneme symbols of the English model. Words said weakly in running speech are written that
//       way ("and" is ə n), and a t or d that natives usually drop between consonants is left out.
//   ja: kana per phrase, as spelled; a final は or へ is the particle.
//   zh: pinyin, one syllable per character. 一 and 不 carry the tone they are said with.

const s = (vi, ...words) => ({ vi, words });

export const PASSAGES = {
  en: [
    s('Thứ Năm tuần trước, tôi gặp ba người bạn cũ ở một quán trà nhỏ.',
      ['Last', 'l æ s'], ['Thursday', 'θ ɜː z d eɪ', ','], ['I', 'aɪ'], ['met', 'm ɛ t'], ['three', 'θ ɹ iː'], ['old', 'oʊ l d'], ['friends', 'f ɹ ɛ n z'],
      ['at', 'æ t'], ['a', 'ɐ'], ['small', 's m ɔː l'], ['tea', 't iː'], ['shop', 'ʃ ɑː p', '.']),
    s('Jack vừa đổi việc, và trông anh ấy rất hài lòng.',
      ['Jack', 'dʒ æ k'], ['just', 'dʒ ʌ s'], ['changed', 'tʃ eɪ n dʒ d'], ['jobs', 'dʒ ɑː b z', ','], ['and', 'ə n'], ['he', 'h iː'], ['looked', 'l ʊ k t'],
      ['very', 'v ɛ ɹ i'], ['pleased', 'p l iː z d', '.']),
    s('Chúng tôi ăn chung cá và khoai tây chiên, rồi nói về kế hoạch cho mùa đông.',
      ['We', 'w iː'], ['shared', 'ʃ ɛɹ d'], ['some', 's ʌ m'], ['fish', 'f ɪ ʃ'], ['and', 'ə n'], ['chips', 'tʃ ɪ p s', ','], ['then', 'ð ɛ n'], ['we', 'w iː'],
      ['talked', 't ɔː k t'], ['about', 'ɐ b aʊ t'], ['plans', 'p l æ n z'], ['for', 'f ɚ'], ['the', 'ð ə'], ['winter', 'w ɪ n t ɚ', '.']),
    s('"Tôi thấy năm nay trôi nhanh quá," anh ấy nói.',
      ['"I', 'aɪ'], ['think', 'θ ɪ ŋ k'], ['this', 'ð ɪ s'], ['year', 'j ɪɹ'], ['went', 'w ɛ n t'], ['fast', 'f æ s t', ',"'], ['he', 'h iː'], ['said', 's ɛ d', '.']),
    s('"Tháng sau tất cả lại gặp nhau nhé."',
      ['"Let\'s', 'l ɛ t s'], ['all', 'ɔː l'], ['meet', 'm iː t'], ['again', 'ɐ ɡ ɛ n'], ['next', 'n ɛ k s'], ['month', 'm ʌ n θ', '."']),
  ],
  ja: [
    s('Thứ Bảy tuần trước, tôi cùng bạn đi đến một quán cà phê mới.',
      ['先週の', 'せんしゅうの'], ['土曜日', 'どようび', '、'], ['友達と', 'ともだちと'], ['一緒に', 'いっしょに'], ['新しい', 'あたらしい'], ['喫茶店へ', 'きっさてんへ'], ['行きました', 'いきました', '。']),
    s('Vì mưa kéo dài mãi, chúng tôi ngồi thong thả và uống nước ép lạnh.',
      ['雨が', 'あめが'], ['ずっと', 'ずっと'], ['続いたので', 'つづいたので', '、'], ['ゆっくり', 'ゆっくり'], ['座って', 'すわって', '、'], ['冷たい', 'つめたい'], ['ジュースを', 'じゅーすを'], ['飲みました', 'のみました', '。']),
    s('Bà chủ quán lúc nào cũng hiền.',
      ['お店の', 'おみせの'], ['おばあさんは', 'おばあさんは', '、'], ['いつも', 'いつも'], ['優しいです', 'やさしいです', '。']),
    s('Lúc về, tôi mua ba con tem và viết thư cho gia đình.',
      ['帰りに', 'かえりに'], ['切手を', 'きってを'], ['三枚', 'さんまい'], ['買って', 'かって', '、'], ['家族に', 'かぞくに'], ['手紙を', 'てがみを'], ['書きました', 'かきました', '。']),
  ],
  zh: [
    s('Chủ nhật tuần trước, tôi và bạn đi đến một quán trà mới mở.',
      ['上个', 'shàng ge'], ['星期天', 'xīng qī tiān', '，'], ['我', 'wǒ'], ['和', 'hé'], ['朋友', 'péng you'], ['去了', 'qù le'], ['一家', 'yì jiā'], ['新开的', 'xīn kāi de'], ['茶馆', 'chá guǎn', '。']),
    s('Hôm đó trời mưa, đường ít người, chúng tôi ngồi bên cửa sổ uống trà nóng.',
      ['那天', 'nà tiān'], ['下雨', 'xià yǔ', '，'], ['街上', 'jiē shang'], ['人', 'rén'], ['很少', 'hěn shǎo', '，'], ['我们', 'wǒ men'], ['坐在', 'zuò zài'], ['窗边', 'chuāng biān'], ['喝', 'hē'], ['热茶', 'rè chá', '。']),
    s('Ông chủ là người Trùng Khánh, nói rất nhanh, cũng rất nhiệt tình.',
      ['老板', 'lǎo bǎn'], ['是', 'shì'], ['重庆人', 'chóng qìng rén', '，'], ['说话', 'shuō huà'], ['很快', 'hěn kuài', '，'], ['也', 'yě'], ['很', 'hěn'], ['热情', 'rè qíng', '。']),
    s('Ông mời chúng tôi ăn bánh tự làm, vị ngon thật.',
      ['他', 'tā'], ['请', 'qǐng'], ['我们', 'wǒ men'], ['吃', 'chī'], ['自己', 'zì jǐ'], ['做的', 'zuò de'], ['点心', 'diǎn xin', '，'], ['味道', 'wèi dao'], ['真', 'zhēn'], ['不错', 'bú cuò', '。']),
    s('Lúc về nhà, tôi mua ba vé tàu, chuẩn bị tháng sau đi du lịch.',
      ['回家的', 'huí jiā de'], ['时候', 'shí hou', '，'], ['我', 'wǒ'], ['买了', 'mǎi le'], ['三张', 'sān zhāng'], ['车票', 'chē piào', '，'], ['准备', 'zhǔn bèi'], ['下个月', 'xià ge yuè'], ['去', 'qù'], ['旅行', 'lǚ xíng', '。']),
  ],
};
