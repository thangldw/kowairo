// Sentence-level units added to the advanced level of each course: where the emphasis falls and
// where to pause. Weights are morae (Japanese) or syllables (English) per part.

import { chunk, focus, pairs } from './make.js';

const JA = [
  {
    id: 'a4',
    title: 'Nhấn từ mang ý chính',
    desc: 'Cùng một câu, nhấn chỗ khác thì trả lời câu hỏi khác.',
    concept: [
      'Tiếng Nhật nhấn một từ bằng cách đẩy cao độ của từ đó lên rõ hơn (プロミネンス) và nén thấp phần đứng sau, không phải bằng cách nói to hay kéo dài như tiếng Anh.',
      'Kiểu cao độ của từng từ không đổi: từ có chỗ hạ giọng vẫn hạ đúng chỗ đó, chỉ là đỉnh của nó cao hơn.',
      'Phần được nhấn là thông tin mới. 「明日、行きます」 nhấn 明日 khi người nghe hỏi "bao giờ", nhấn 行きます khi họ hỏi "có đi không".',
    ],
    items: [
      ...pairs('ashita', ...[0, 1, 2].map((k) => focus('私は明日東京に行きます。', 'わたしは あした とうきょうに いきます', ['tôi (chứ không phải người khác) sẽ đi', 'ngày mai (chứ không phải hôm nay) tôi đi', 'tôi đi Tokyo (chứ không phải nơi khác)'][k], ['私は', '明日', '東京に', '行きます。'], [4, 3, 5, 4], k))),
      ...pairs('shiryou', ...[0, 1].map((k) => focus('この資料を今日中に送ってください。', 'このしりょうを きょうじゅうに おくってください', ['gửi tài liệu này (chứ không phải tài liệu khác)', 'gửi trong hôm nay (chứ không phải ngày mai)'][k], ['この資料を', '今日中に', '送ってください。'], [6, 5, 8], k))),
      ...pairs('kaigi', ...[0, 1].map((k) => focus('会議は三時からです。', 'かいぎは さんじからです', ['cuộc họp (chứ không phải việc khác) bắt đầu lúc ba giờ', 'cuộc họp bắt đầu lúc ba giờ (chứ không phải giờ khác)'][k], ['会議は', '三時からです。'], [4, 7], k))),
    ],
  },
  {
    id: 'a5',
    title: 'Ngắt cụm trong câu',
    desc: 'Ngắt đúng chỗ thì câu dài vẫn dễ nghe.',
    concept: [
      'Câu tiếng Nhật được nói thành từng cụm (文節): một từ chính kèm trợ từ của nó. Chỗ ngắt chỉ nằm giữa các cụm, không bao giờ nằm giữa từ và trợ từ.',
      'Sau mỗi chỗ ngắt, cao độ được đặt lại lên cao rồi mới hạ dần. Nói liền quá dài thì cuối câu bị thấp và mờ.',
      'Khi nói chuyện công việc, ngắt sau phần nêu chủ đề hoặc thời gian, và trước phần đề nghị.',
    ],
    items: [
      chunk('よろしくお願いします。', 'よろしく おねがいします', 'rất mong được giúp đỡ'),
      chunk('昨日 / 東京で会議がありました。', 'きのう / とうきょうで かいぎが ありました', 'hôm qua có cuộc họp ở Tokyo'),
      chunk('すみません / もう一度お願いします。', 'すみません / もういちど おねがいします', 'xin lỗi, xin nói lại một lần nữa'),
      chunk('資料を確認して / 明日までに / ご連絡します。', 'しりょうを かくにんして / あしたまでに / ごれんらくします', 'tôi sẽ xem tài liệu và liên lạc trước ngày mai'),
      chunk('お忙しいところ / 申し訳ありませんが / 少しお時間をいただけますか。', 'おいそがしいところ / もうしわけありませんが / すこし おじかんを いただけますか', 'xin lỗi đã làm phiền lúc anh chị đang bận, cho tôi xin chút thời gian được không'),
    ],
  },
];

const ZH = [
  {
    id: 'a5',
    title: 'Ngắt cụm trong câu',
    desc: 'Ngắt theo cụm ý, không ngắt giữa một từ.',
    concept: [
      'Tiếng Trung nói theo từng cụm ý (意群). Chỗ ngắt nằm sau chủ đề, sau trạng ngữ thời gian, và trước mệnh đề thứ hai; không bao giờ nằm giữa hai âm tiết của một từ.',
      'Ngắt đúng giúp giữ thanh điệu: khi hết hơi giữa cụm, các thanh cuối bị bẹt và người nghe khó nhận ra từ.',
      'Chỗ có dấu phẩy thường ngắt. Câu ngắn không có dấu phẩy thì nói liền một hơi.',
    ],
    items: [
      chunk('谢谢你的帮助。', 'xièxie nǐ de bāngzhù', 'cảm ơn sự giúp đỡ của bạn'),
      chunk('对不起 / 我来晚了。', 'duìbuqǐ / wǒ lái wǎn le', 'xin lỗi, tôi đến muộn'),
      chunk('我们今天开会 / 明天出发。', 'wǒmen jīntiān kāihuì / míngtiān chūfā', 'hôm nay chúng ta họp, ngày mai xuất phát'),
      chunk('如果有时间 / 我们再讨论一下。', 'rúguǒ yǒu shíjiān / wǒmen zài tǎolùn yíxià', 'nếu có thời gian, chúng ta bàn thêm một chút'),
      chunk('请问 / 洗手间 / 在哪儿？', 'qǐngwèn / xǐshǒujiān / zài nǎr', 'xin hỏi, nhà vệ sinh ở đâu'),
    ],
  },
];

const EN = [
  {
    id: 'a6',
    title: 'Nhấn từ mang ý chính',
    desc: 'Cùng một câu, nhấn từ khác thì nghĩa khác.',
    concept: [
      'Trong mỗi câu tiếng Anh có một từ được nhấn mạnh nhất: cao hơn, dài hơn và to hơn các từ còn lại. Mặc định đó là từ mang nghĩa cuối cùng của câu.',
      'Dời chỗ nhấn sang từ khác là cách sửa lại hoặc đối chiếu thông tin: "I sent the report on MONDAY" trả lời "khi nào", "I sent the REPORT on Monday" trả lời "gửi cái gì".',
      'Người Việt hay nhấn đều mọi từ. Muốn một từ nổi lên thì phải đọc nhẹ và nhanh các từ còn lại.',
    ],
    items: [
      ...pairs('report', ...[0, 2, 3].map((k) => focus('I sent the report on Monday.', '/aɪ sent ðə rɪˈpɔːrt ɑːn ˈmʌndeɪ/', { 0: 'tôi gửi (chứ không phải người khác)', 2: 'gửi bản báo cáo (chứ không phải thứ khác)', 3: 'gửi vào thứ Hai (chứ không phải hôm khác)' }[k], ['I', 'sent', 'the report', 'on Monday.'], [1, 1, 3, 3], k))),
      ...pairs('days', ...[2, 3].map((k) => focus('We need two more days.', '/wi niːd tuː mɔːr deɪz/', { 2: 'cần hai ngày (chứ không phải một)', 3: 'cần thêm ngày (chứ không phải thêm giờ)' }[k], ['We', 'need', 'two', 'more days.'], [1, 1, 1, 2], k))),
      ...pairs('meeting', ...[0, 2].map((k) => focus('The meeting is at three.', '/ðə ˈmiːtɪŋ ɪz æt θriː/', { 0: 'cuộc họp (chứ không phải bữa trưa) là lúc ba giờ', 2: 'cuộc họp lúc ba giờ (chứ không phải hai giờ)' }[k], ['The meeting', 'is', 'at three.'], [3, 1, 2], k))),
    ],
  },
  {
    id: 'a7',
    title: 'Ngắt cụm trong câu',
    desc: 'Chỗ ngắt cho người nghe biết ý nào đi với ý nào.',
    concept: [
      'Người bản ngữ nói theo từng cụm ý (thought group), mỗi cụm một hơi và có một từ được nhấn. Chỗ ngắt nằm giữa các cụm.',
      'Chỗ ngắt có thể đổi nghĩa: "The manager said / the engineer is late" (kỹ sư đến muộn) khác "The manager / said the engineer / is late" (quản lý đến muộn).',
      'Khi thuyết trình, ngắt sau cụm mở đầu và trước ý chính. Đừng ngắt giữa mạo từ và danh từ, hay giữa giới từ và từ theo sau.',
    ],
    items: [
      chunk('Thank you for your time.', '/θæŋk juː fɔːr jʊr taɪm/', 'cảm ơn anh chị đã dành thời gian'),
      chunk('If you have time / let\'s review the plan.', '/ɪf juː hæv taɪm / lets rɪˈvjuː ðə plæn/', 'nếu anh chị có thời gian, ta cùng xem lại kế hoạch'),
      ...pairs('manager',
        chunk('The manager said / the engineer is late.', '/ðə ˈmænɪdʒər sed / ði ˌendʒɪˈnɪr ɪz leɪt/', 'quản lý nói rằng kỹ sư đến muộn'),
        chunk('The manager / said the engineer / is late.', '/ðə ˈmænɪdʒər / sed ði ˌendʒɪˈnɪr / ɪz leɪt/', 'kỹ sư nói rằng quản lý đến muộn')),
      chunk('First / we test the change. / Then / we ship it.', '/fɝːst / wi test ðə tʃeɪndʒ / ðen / wi ʃɪp ɪt/', 'trước hết ta kiểm thử thay đổi, sau đó mới phát hành'),
    ],
  },
];

export const SENTENCE_UNITS = { ja: JA, zh: ZH, en: EN };
