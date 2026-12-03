// Entry level for true beginners: the sound inventory itself (vowels, consonants, combined
// sounds, the alphabet). All drills are self-rated: the app cannot judge single sounds yet.
// Articulation notes compare each sound with the nearest Vietnamese one.

import { listen, pairs } from './make.js';

const row = (kana, romaji, vi, note) => listen(kana, romaji, vi, { tts: [...kana.matchAll(/.[ゃゅょ]?/gu)].map((m) => m[0]).join('、'), note });
const zh = (hanzi, py, tone, vi, note) => listen(hanzi, py, vi, { py: [py], tones: [tone], note });
const en = (text, ipa, vi, note, tts) => listen(text, ipa, vi, { note, ...(tts ? { tts } : {}) });

const JA = {
  id: 'foundation',
  goal: 'Đọc đúng từng chữ kana: 5 nguyên âm, các hàng phụ âm, âm đục và âm ghép, mỗi chữ đúng một nhịp.',
  units: [
    {
      id: 'f1',
      title: 'Năm nguyên âm',
      desc: 'あ い う え お: ngắn, rõ, không lướt.',
      concept: [
        'Tiếng Nhật chỉ có năm nguyên âm và chúng không đổi dù đứng ở đâu. Mỗi nguyên âm là một nhịp (mora) dài bằng nhau.',
        'Hai chỗ người Việt hay lệch: う không chu môi như "u", và え, お không kéo thành "ây", "âu".',
        'Khi hai nguyên âm đứng cạnh nhau, đọc đủ cả hai, mỗi âm một nhịp: あい là a-i, không gộp thành "ai" một nhịp.',
      ],
      items: [
        listen('あ', 'a', 'nguyên âm a', { note: 'Miệng mở vừa, gần "a" tiếng Việt nhưng ngắn gọn.' }),
        listen('い', 'i', 'nguyên âm i', { note: 'Như "i" tiếng Việt, môi hơi kéo ngang.' }),
        listen('う', 'u', 'nguyên âm u', { note: 'Môi thả lỏng, không chu tròn. Nghe nằm giữa "u" và "ư".' }),
        listen('え', 'e', 'nguyên âm e', { note: 'Nằm giữa "e" và "ê". Giữ nguyên khẩu hình đến hết, không trượt sang "i".' }),
        listen('お', 'o', 'nguyên âm o', { note: 'Gần "ô", môi tròn nhẹ. Không trượt sang "u".' }),
        listen('あいうえお', 'a i u e o', 'cả hàng あ', { tts: 'あ、い、う、え、お', note: 'Đọc đều năm nhịp, nhịp nào cũng dài bằng nhau.' }),
        listen('愛', 'あい', 'tình yêu', { note: 'Hai nhịp a-i.' }),
        listen('家', 'いえ', 'nhà', { note: 'Hai nhịp i-e.' }),
        listen('上', 'うえ', 'phía trên', { note: 'Hai nhịp u-e, う không chu môi.' }),
        listen('青い', 'あおい', 'màu xanh', { note: 'Ba nhịp a-o-i.' }),
      ],
    },
    {
      id: 'f2',
      title: 'Các hàng phụ âm',
      desc: 'か さ た な は ま や ら わ và ん.',
      concept: [
        'Bảng 50 âm xếp theo hàng: mỗi hàng là một phụ âm ghép lần lượt với a, i, u, e, o. Học theo hàng giúp nhớ cả chữ lẫn âm.',
        'Ba hàng có chữ đọc lệch quy tắc: し là shi, ち là chi, つ là tsu, ふ là fu. Đây là các âm người Việt cần luyện kỹ nhất.',
        'Hàng ら không phải "r" rung cũng không phải "l": đầu lưỡi gõ nhẹ một lần lên lợi trên rồi buông ngay.',
      ],
      items: [
        row('かきくけこ', 'ka ki ku ke ko', 'hàng か', 'Gần "c/k" tiếng Việt, đầu từ có bật hơi nhẹ.'),
        row('さしすせそ', 'sa shi su se so', 'hàng さ', 'し là "shi": mặt lưỡi nâng sát vòm miệng, môi không chu. Bốn chữ còn lại dùng "x" tiếng Việt.'),
        row('たちつてと', 'ta chi tsu te to', 'hàng た', 'ち là "chi". つ là "tsu": bật "t" rồi xì ra "x" ngay, coi như một âm.'),
        row('なにぬねの', 'na ni nu ne no', 'hàng な', 'Như "n" tiếng Việt.'),
        row('はひふへほ', 'ha hi fu he ho', 'hàng は', 'ふ: hai môi khép hờ rồi thổi hơi qua, răng không chạm môi như "ph".'),
        row('まみむめも', 'ma mi mu me mo', 'hàng ま', 'Như "m" tiếng Việt.'),
        row('やゆよ', 'ya yu yo', 'hàng や', 'Một "i" rất ngắn lướt sang a, u, o, như "y" trong "yêu".'),
        row('らりるれろ', 'ra ri ru re ro', 'hàng ら', 'Đầu lưỡi gõ một lần lên lợi trên rồi buông. Không rung, không giữ lưỡi.'),
        row('わをん', 'wa o n', 'hàng わ và ん', 'を đọc như お. ん chiếm trọn một nhịp; ở cuối từ đầu lưỡi không chạm lợi, âm mũi vang ở sâu trong miệng.'),
      ],
    },
    {
      id: 'f3',
      title: 'Âm đục và âm bán đục',
      desc: 'Thêm ゛ và ゜: が ざ だ ば ぱ.',
      concept: [
        'Hai dấu chấm ゛ biến phụ âm thành âm có rung thanh: か thành が, さ thành ざ, た thành だ, は thành ば. Vòng tròn ゜ chỉ dùng cho hàng は, thành ぱ.',
        'じ và ぢ đọc giống nhau, ず và づ đọc giống nhau. Khi viết, gần như luôn dùng じ và ず.',
      ],
      items: [
        row('がぎぐげご', 'ga gi gu ge go', 'hàng が', 'Như "g" trong "ga". Ở giữa từ, nhiều người Nhật đọc thành âm mũi "ng"; cả hai cách đều đúng.'),
        row('ざじずぜぞ', 'za ji zu ze zo', 'hàng ざ', 'じ là "ji": như ち nhưng có rung thanh. ざ ず ぜ ぞ gần "d" giọng Bắc.'),
        row('だぢづでど', 'da ji zu de do', 'hàng だ', 'だ で ど gần "đ". ぢ và づ đọc giống hệt じ và ず.'),
        row('ばびぶべぼ', 'ba bi bu be bo', 'hàng ば', 'Gần "b" tiếng Việt.'),
        row('ぱぴぷぺぽ', 'pa pi pu pe po', 'hàng ぱ', 'Như "p" trong "pin", bật hơi nhẹ.'),
      ],
    },
    {
      id: 'f4',
      title: 'Âm ghép (拗音)',
      desc: 'きゃ しゅ ちょ: hai chữ, một nhịp.',
      concept: [
        'Chữ hàng い đi với ゃ ゅ ょ viết nhỏ tạo thành một âm ghép và chỉ chiếm một nhịp: きゃ là "kya", không phải "ki-ya".',
        'Số nhịp làm đổi nghĩa: びょういん (bệnh viện) có bốn nhịp, びよういん (tiệm làm tóc) có năm nhịp.',
      ],
      items: [
        row('きゃきゅきょ', 'kya kyu kyo', 'ghép với き', 'Một nhịp mỗi âm: "k" rồi lướt ngay qua "i" rất ngắn.'),
        row('しゃしゅしょ', 'sha shu sho', 'ghép với し', 'Dùng đúng âm "sh" của し, môi không chu.'),
        row('ちゃちゅちょ', 'cha chu cho', 'ghép với ち', 'Gần "ch" tiếng Việt nhưng bật rõ hơn.'),
        row('にゃにゅにょ', 'nya nyu nyo', 'ghép với に', 'Gần "nh" tiếng Việt.'),
        row('ひゃひゅひょ', 'hya hyu hyo', 'ghép với ひ', 'Hơi xát mạnh ở vòm miệng rồi lướt sang nguyên âm.'),
        row('みゃみゅみょ', 'mya myu myo', 'ghép với み', 'Một nhịp, không tách thành "mi-ya".'),
        row('りゃりゅりょ', 'rya ryu ryo', 'ghép với り', 'Lưỡi gõ một lần rồi lướt ngay. Đây là nhóm khó nhất, tập chậm trước.'),
        row('ぎゃぎゅぎょ', 'gya gyu gyo', 'ghép với ぎ', 'Như きゃ nhưng có rung thanh.'),
        row('じゃじゅじょ', 'ja ju jo', 'ghép với じ', 'Như ちゃ nhưng có rung thanh.'),
        row('びゃびゅびょ', 'bya byu byo', 'ghép với び', 'Một nhịp mỗi âm.'),
        row('ぴゃぴゅぴょ', 'pya pyu pyo', 'ghép với ぴ', 'Một nhịp mỗi âm.'),
        ...pairs('kyaku', listen('客', 'きゃく', 'khách', { note: 'Hai nhịp: きゃ-く.' }), listen('規約', 'きやく', 'quy ước', { note: 'Ba nhịp: き-や-く.' })),
      ],
    },
  ],
};

const ZH = {
  id: 'foundation',
  goal: 'Đọc đúng mọi âm tiết viết bằng pinyin: vận mẫu đơn, thanh mẫu bật hơi và không bật hơi, vận mẫu ghép.',
  units: [
    {
      id: 'f1',
      title: 'Các vận mẫu đơn',
      desc: 'a o e i u ü và er.',
      concept: [
        'Một âm tiết tiếng Trung gồm thanh mẫu (âm đầu), vận mẫu (vần) và thanh điệu. Pinyin dùng chữ Latin nhưng nhiều chữ đọc khác tiếng Việt, nên phải học lại từng chữ.',
        'Hai vận mẫu dễ sai nhất: e không phải "e" tiếng Việt mà gần "ơ", và ü là "i" đọc với môi chu tròn.',
        'i, u, ü khi đứng một mình được viết là yi, wu, yu. Cách đọc không đổi.',
      ],
      items: [
        zh('啊', 'ā', 1, 'a', 'a: miệng mở rộng, như "a" tiếng Việt.'),
        zh('波', 'bō', 1, 'sóng', 'o: môi tròn, gần "ô". Sau b p m f nghe như có "u" rất ngắn đi trước.'),
        zh('鹅', 'é', 2, 'con ngỗng', 'e: gần "ơ" nhưng lưỡi lùi về sau và nâng cao hơn, môi không tròn.'),
        zh('衣', 'yī', 1, 'áo', 'i: như "i" tiếng Việt.'),
        zh('乌', 'wū', 1, 'màu đen', 'u: như "u" tiếng Việt, môi chu tròn.'),
        zh('语', 'yǔ', 3, 'ngôn ngữ', 'ü: giữ lưỡi ở vị trí "i" rồi chu tròn môi. Tiếng Việt không có âm này.'),
        zh('二', 'èr', 4, 'hai', 'er: đọc "ơ" rồi cuốn đầu lưỡi lên, lưỡi không chạm vòm.'),
      ],
    },
    {
      id: 'f2',
      title: 'Bật hơi và không bật hơi',
      desc: 'b/p, d/t, g/k, j/q, zh/ch, z/c.',
      concept: [
        'Tiếng Trung phân biệt sáu cặp thanh mẫu bằng luồng hơi, không phải bằng rung thanh. b d g j zh z không bật hơi; p t k q ch c bật hơi mạnh.',
        'Đối chiếu với tiếng Việt: b pinyin gần "p" trong "pin", d gần "t", g gần "c/k". p, t, k pinyin là chính các âm đó kèm luồng hơi mạnh; t pinyin gần "th".',
        'Cách tự kiểm tra: để tờ giấy mỏng trước miệng. Đọc âm bật hơi thì giấy phải rung, đọc âm không bật hơi thì giấy gần như đứng yên.',
      ],
      items: [
        ...pairs('ba', zh('爸', 'bà', 4, 'bố', 'b: không bật hơi, gần "p" trong "pin".'), zh('怕', 'pà', 4, 'sợ', 'p: hai môi bật ra kèm luồng hơi mạnh.')),
        ...pairs('du', zh('读', 'dú', 2, 'đọc', 'd: không bật hơi, gần "t" tiếng Việt.'), zh('图', 'tú', 2, 'bức tranh', 't: bật hơi, gần "th" tiếng Việt.')),
        ...pairs('ge', zh('哥', 'gē', 1, 'anh trai', 'g: không bật hơi, gần "c/k" tiếng Việt.'), zh('科', 'kē', 1, 'khoa, môn', 'k: chặn hơi ở gốc lưỡi rồi bật mạnh. Không xát kéo dài như "kh".')),
        ...pairs('jian', zh('见', 'jiàn', 4, 'gặp', 'j: mặt lưỡi áp vòm cứng, không bật hơi, gần "ch" tiếng Việt.'), zh('欠', 'qiàn', 4, 'nợ, thiếu', 'q: cùng vị trí với j nhưng bật hơi mạnh.')),
        ...pairs('zhu', zh('猪', 'zhū', 1, 'con lợn', 'zh: cong đầu lưỡi lên, không bật hơi, gần "tr" giọng Nam.'), zh('出', 'chū', 1, 'ra', 'ch: cùng vị trí với zh nhưng bật hơi mạnh.')),
        ...pairs('zai', zh('在', 'zài', 4, 'ở', 'z: đầu lưỡi sau răng trên, "t" và "x" dính liền, không bật hơi.'), zh('菜', 'cài', 4, 'rau, món ăn', 'c: như z nhưng bật hơi mạnh. Không đọc thành "c/k".')),
      ],
    },
    {
      id: 'f3',
      title: 'Các thanh mẫu còn lại',
      desc: 'm f n l h r.',
      concept: [
        'm, n, l đọc như tiếng Việt. f đọc như "ph".',
        'h không phát ra từ họng như "h" tiếng Việt: gốc lưỡi nâng gần ngạc mềm tạo tiếng xát, gần "kh" đọc nhẹ.',
        'r không rung lưỡi: cong đầu lưỡi như khi đọc sh rồi thêm rung thanh.',
      ],
      items: [
        zh('门', 'mén', 2, 'cửa', 'm: như "m" tiếng Việt.'),
        zh('饭', 'fàn', 4, 'cơm', 'f: như "ph" tiếng Việt.'),
        zh('年', 'nián', 2, 'năm', 'n: như "n" tiếng Việt. Vần ian đọc gần "i-en".'),
        zh('来', 'lái', 2, 'đến', 'l: như "l" tiếng Việt.'),
        zh('喝', 'hē', 1, 'uống', 'h: xát ở gốc lưỡi, gần "kh" đọc nhẹ.'),
        zh('日', 'rì', 4, 'ngày, mặt trời', 'r: cong đầu lưỡi, có rung thanh, không rung lưỡi.'),
        zh('热', 'rè', 4, 'nóng', 'Giữ đầu lưỡi cong ngay từ đầu, không đọc thành "d" hay "l".'),
      ],
    },
    {
      id: 'f4',
      title: 'Vận mẫu ghép',
      desc: 'ai ei ao ou và các vần viết rút gọn.',
      concept: [
        'Vận mẫu ghép lướt từ nguyên âm này sang nguyên âm khác trong một âm tiết: ai gần "ai", ei gần "ây", ao gần "ao", ou gần "âu".',
        'Ba vần được viết rút gọn: iu thật ra là iou, ui là uei, un là uen. Phải đọc cả nguyên âm bị lược.',
        'Sau j, q, x, y, chữ u luôn là ü: ju, qu, xu, yu, yuan, xue đều đọc với ü.',
      ],
      items: [
        zh('爱', 'ài', 4, 'yêu', 'ai: gần "ai".'),
        zh('黑', 'hēi', 1, 'màu đen', 'ei: gần "ây".'),
        zh('高', 'gāo', 1, 'cao', 'ao: gần "ao".'),
        zh('口', 'kǒu', 3, 'miệng', 'ou: gần "âu".'),
        zh('多', 'duō', 1, 'nhiều', 'uo: "u" lướt sang "ô".'),
        zh('六', 'liù', 4, 'sáu', 'iu = iou: "i" lướt sang "âu".'),
        zh('对', 'duì', 4, 'đúng', 'ui = uei: "u" lướt sang "ây".'),
        zh('春', 'chūn', 1, 'mùa xuân', 'un = uen: "u" lướt sang "ân".'),
        zh('天', 'tiān', 1, 'trời, ngày', 'ian: đọc gần "i-en", không phải "i-an".'),
        zh('学', 'xué', 2, 'học', 'xue: chữ u ở đây là ü.'),
        zh('句', 'jù', 4, 'câu', 'ju: j cộng ü, không phải "u".'),
        zh('远', 'yuǎn', 3, 'xa', 'yuan: bắt đầu bằng ü.'),
      ],
    },
  ],
};

const EN = {
  id: 'foundation',
  goal: 'Đọc đúng bảng chữ cái, các nguyên âm và phụ âm tiếng Việt không có, âm ghép đầu từ và nối âm cơ bản (giọng Mỹ).',
  units: [
    {
      id: 'f1',
      title: 'Bảng chữ cái',
      desc: '26 chữ, xếp theo nguyên âm trong tên chữ.',
      concept: [
        'Tên chữ cái dùng hằng ngày khi đánh vần tên, email, mã số. Xếp theo nguyên âm thì dễ nhớ hơn theo thứ tự A đến Z.',
        'Các chữ hay bị đọc lẫn: G /dʒiː/ và J /dʒeɪ/, E /iː/ và I /aɪ/, A /eɪ/ và R /ɑːr/.',
      ],
      items: [
        en('A H J K', '/eɪ/ /eɪtʃ/ /dʒeɪ/ /keɪ/', 'nhóm /eɪ/', 'H là /eɪtʃ/: kết thúc bằng "ch", không có âm "h" ở đầu.', 'A. H. J. K.'),
        en('B C D E G P T V Z', '/biː siː diː iː dʒiː piː tiː viː ziː/', 'nhóm /iː/', 'G là /dʒiː/, đừng lẫn với J. Z giọng Mỹ là /ziː/, giọng Anh là /zed/.', 'B. C. D. E. G. P. T. V. Z.'),
        en('F L M N S X', '/ef el em en es eks/', 'nhóm /e/', 'Đọc rõ phụ âm cuối: S phải có tiếng xì, X có cả /k/ và /s/.', 'F. L. M. N. S. X.'),
        en('I Y', '/aɪ/ /waɪ/', 'nhóm /aɪ/', 'I là /aɪ/, không phải /iː/.', 'I. Y.'),
        en('O', '/oʊ/', 'chữ O', 'Nguyên âm đôi: bắt đầu ở "ô" rồi trượt về "u".', 'O.'),
        en('Q U W', '/kjuː/ /juː/ /ˈdʌbəljuː/', 'nhóm /juː/', 'W đọc là "double-u".', 'Q. U. W.'),
        en('R', '/ɑːr/', 'chữ R', 'Mở miệng "a" rồi cuốn lưỡi về sau, đầu lưỡi không chạm vòm.', 'R.'),
        en('A P I', '/ˌeɪ piː ˈaɪ/', 'đánh vần: API', 'Ba tên chữ đọc liền, nhấn chữ cuối.', 'A. P. I.'),
        en('U R L', '/ˌjuː ɑːr ˈel/', 'đánh vần: URL', 'Ba tên chữ đọc liền, nhấn chữ cuối.', 'U. R. L.'),
      ],
    },
    {
      id: 'f2',
      title: 'Nguyên âm đôi và nguyên âm có r',
      desc: 'say, go, my, now, boy, bird, car.',
      concept: [
        'Nguyên âm đôi trượt từ khẩu hình này sang khẩu hình khác trong cùng một âm tiết. Người Việt hay đọc cụt phần sau: "go" thành "gô", "say" thành "xê".',
        'Giọng Mỹ đọc rõ chữ r sau nguyên âm: bird, car, more. Lưỡi cuốn về sau và không chạm vào đâu.',
      ],
      items: [
        en('say', '/seɪ/', 'nói', '/eɪ/: bắt đầu ở "ê" rồi trượt về "i".'),
        en('go', '/ɡoʊ/', 'đi', '/oʊ/: bắt đầu ở "ô" rồi tròn môi về "u".'),
        en('my', '/maɪ/', 'của tôi', '/aɪ/: "a" mở rộng rồi trượt về "i".'),
        en('now', '/naʊ/', 'bây giờ', '/aʊ/: "a" rồi tròn môi về "u".'),
        en('boy', '/bɔɪ/', 'cậu bé', '/ɔɪ/: "o" rồi trượt về "i".'),
        en('bird', '/bɝːd/', 'con chim', '/ɝː/: chỉ một âm, lưỡi cuốn về sau ngay từ đầu. Không đọc "bơ-d".'),
        en('car', '/kɑːr/', 'xe hơi', '/ɑːr/: "a" mở rộng rồi cuốn lưỡi.'),
        en('more', '/mɔːr/', 'nhiều hơn', '/ɔːr/: "o" tròn môi rồi cuốn lưỡi.'),
        en('cat', '/kæt/', 'con mèo', '/æ/: há miệng như "a" nhưng kéo khoé môi sang ngang như "e".'),
        en('cup', '/kʌp/', 'cái cốc', '/ʌ/: ngắn, gần "ă", miệng mở vừa.'),
      ],
    },
    {
      id: 'f3',
      title: 'Phụ âm cần học lại',
      desc: 'p t k bật hơi, v w z, ch j, ng, y.',
      concept: [
        'Ở đầu âm tiết có trọng âm, /p t k/ tiếng Anh bật hơi mạnh. "t" tiếng Anh đặt đầu lưỡi ở lợi trên, khác cả "t" lẫn "th" tiếng Việt.',
        '/v/ dùng răng trên chạm môi dưới, /w/ chu tròn hai môi và không dùng răng. /z/ là /s/ có rung thanh.',
        '/tʃ/ và /dʒ/ đều chu môi nhẹ; /dʒ/ có rung thanh. Người Việt hay đọc /dʒ/ thành "gi" hoặc "ch".',
      ],
      items: [
        en('pen', '/pen/', 'cái bút', '/p/ bật hơi: để tay trước miệng phải thấy hơi.'),
        en('ten', '/ten/', 'mười', '/t/ bật hơi, đầu lưỡi ở lợi trên.'),
        en('key', '/kiː/', 'chìa khoá', '/k/ bật hơi mạnh.'),
        ...pairs('vw', en('vest', '/vest/', 'áo gi-lê', '/v/: răng trên chạm môi dưới.'), en('west', '/west/', 'phía tây', '/w/: chu tròn hai môi, răng không chạm môi.')),
        en('zoo', '/zuː/', 'vườn thú', '/z/: như /s/ nhưng có rung thanh, không đọc thành "d".'),
        ...pairs('chj', en('chair', '/tʃer/', 'cái ghế', '/tʃ/: chu môi nhẹ, bật hơi.'), en('job', '/dʒɑːb/', 'công việc', '/dʒ/: như /tʃ/ nhưng có rung thanh.')),
        en('vision', '/ˈvɪʒən/', 'tầm nhìn', '/ʒ/: như "sh" nhưng có rung thanh.'),
        en('sing', '/sɪŋ/', 'hát', '/ŋ/ cuối từ: như "ng", không thêm /ɡ/.'),
        en('yes', '/jes/', 'vâng', '/j/: như "y" trong "yêu", không đọc thành "d" hay "gi".'),
      ],
    },
    {
      id: 'f4',
      title: 'Âm ghép đầu từ',
      desc: 'pl, bl, tr, dr, st, sp, sk, str, thr, kw.',
      concept: [
        'Tiếng Việt không có hai phụ âm đứng liền ở đầu âm tiết, nên người Việt hay chèn "ơ" vào giữa: "play" thành "pơ-lay". Hai phụ âm phải dính liền, không có nguyên âm ở giữa.',
        'Sau /s/, các âm /p t k/ không bật hơi: "spy", "stay", "sky".',
        'tr và dr trong giọng Mỹ nghe gần "chr" và "jr".',
      ],
      items: [
        en('play', '/pleɪ/', 'chơi', 'Lưỡi vào vị trí /l/ trước khi môi bật /p/.'),
        en('blue', '/bluː/', 'màu xanh', 'Không chèn "ơ" giữa b và l.'),
        en('try', '/traɪ/', 'thử', 'tr nghe gần "chr".'),
        en('dream', '/driːm/', 'giấc mơ', 'dr nghe gần "jr".'),
        en('stay', '/steɪ/', 'ở lại', '/t/ sau /s/ không bật hơi.'),
        en('speak', '/spiːk/', 'nói', '/p/ sau /s/ không bật hơi.'),
        en('school', '/skuːl/', 'trường học', '/k/ sau /s/ không bật hơi; kết thúc bằng /l/.'),
        en('street', '/striːt/', 'đường phố', 'Ba phụ âm liền nhau, một âm tiết.'),
        en('throw', '/θroʊ/', 'ném', 'Đầu lưỡi giữa hai hàm răng rồi rút về cuốn /r/.'),
        en('quick', '/kwɪk/', 'nhanh', 'qu là /kw/: bật /k/ với môi đã chu sẵn.'),
      ],
    },
    {
      id: 'f5',
      title: 'Nối âm cơ bản',
      desc: 'Phụ âm cuối nối sang nguyên âm đầu.',
      concept: [
        'Khi một từ kết thúc bằng phụ âm và từ sau bắt đầu bằng nguyên âm, phụ âm được đọc dính sang từ sau: "an apple" nghe như "a-napple".',
        'Khi hai nguyên âm gặp nhau, người bản ngữ chèn một âm lướt: /w/ sau âm tròn môi ("go out"), /j/ sau âm kết thúc bằng "i" ("I am").',
        'Trong giọng Mỹ, /t/ nằm giữa hai nguyên âm được đọc nhẹ như một lần gõ lưỡi: "not at all".',
      ],
      items: [
        en('an apple', '/ə‿ˈnæpəl/', 'một quả táo', 'n dính sang "apple".'),
        en('turn off', '/tɝː‿ˈnɔːf/', 'tắt đi', 'n dính sang "off".'),
        en('pick it up', '/ˌpɪ‿kɪ‿ˈtʌp/', 'nhặt nó lên', 'Đọc như "pi-ki-tup"; t ở giữa gõ nhẹ.'),
        en('not at all', '/ˌnɑː‿tə‿ˈtɔːl/', 'không hề', 'Hai chữ t đều nối sang nguyên âm sau.'),
        en('go out', '/ɡoʊ‿ˈwaʊt/', 'đi ra ngoài', 'Chèn /w/ lướt giữa hai nguyên âm.'),
        en('I am', '/aɪ‿ˈjæm/', 'tôi là', 'Chèn /j/ lướt giữa hai nguyên âm.'),
        en('this is it', '/ðɪ‿sɪ‿ˈzɪt/', 'chính là nó', 's của "this" và z của "is" đều nối sang từ sau.'),
      ],
    },
  ],
};

export const FOUNDATION = { ja: JA, zh: ZH, en: EN };
