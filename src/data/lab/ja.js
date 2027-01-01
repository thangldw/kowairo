// Japanese labs (Tokyo). Sound: what a kana or a kanji becomes in a word. Beat: rules for where the
// pitch drops. Every accent and reading is checked by tools/lab-check.py. Sources: docs/practice-labs.md.

import { beatGroup, soundGroup } from './make.js';

const VI = { labels: 'vi' };       // the readings are named in Vietnamese
const HIDE = { hide: true };       // the kana gives the answer away

// 'かいしゃ0|会社|công ty': kana with the mora after which the pitch drops, spelling, gloss.
const item = (src, particle) => {
  const [r, k, vi, note] = src.split('|');
  const [, kana, accent] = r.match(/^(.+?)(\d+)$/);
  return { id: `${k}${accent}`, k, kana, accent: Number(accent), ...(particle ? { particle } : {}), vi, ...(note ? { note } : {}) };
};
const nouns = (...list) => list.map((s) => item(s, 'が'));
const words = (...list) => list.map((s) => item(s));

const NASAL = 'Cho hơi ra mũi trọn một nhịp, lưỡi không chạm vào đâu ở phía trước.';

const SOUND = [
  soundGroup('n', 'Kana đọc theo âm sau', 'ん', [
    'ん luôn dài trọn một nhịp, nhưng khẩu hình đi theo âm đứng sau nó.',
    'Trước p b m: khép môi (さんぽ). Trước t d n r z: đầu lưỡi chạm lợi (おんな). Trước k g: như "ng" (りんご).',
    'Cuối câu, hoặc trước nguyên âm, y, w, s, h: lưỡi không chạm phía trước. Vì thế ほんや không đọc thành "ho-nya".',
  ], [
    ['m', 'Khép hai môi như chữ "m", giữ đủ một nhịp.', ['さ[ん]ぽ|散歩|đi dạo', 'し[ん]ぶん|新聞|báo', 'せ[ん]ぱい|先輩|đàn anh, đàn chị', 'か[ん]ぱい|乾杯|cạn ly', 'こ[ん]ばん|今晩|tối nay', 'て[ん]ぷら|天ぷら|tempura']],
    ['n', 'Đầu lưỡi chạm lợi sau răng trên như chữ "n", giữ đủ một nhịp.', ['お[ん]な|女|phụ nữ', 'べ[ん]とう|弁当|cơm hộp', 'う[ん]どう|運動|vận động', 'あ[ん]ない|案内|hướng dẫn', 'ほ[ん]とう|本当|thật'], 'alveolar'],
    ['ng', 'Gốc lưỡi nâng lên như "ng" cuối từ tiếng Việt, giữ đủ một nhịp.', ['り[ん]ご|林檎|quả táo', 'げ[ん]き|元気|khoẻ', 'お[ん]がく|音楽|âm nhạc', 'で[ん]き|電気|điện', 'ぎ[ん]こう|銀行|ngân hàng'], 'velar'],
    ['mũi, lưỡi không chạm', NASAL, ['ほ[ん]や|本屋|hiệu sách', 'で[ん]わ|電話|điện thoại', 'き[ん]えん|禁煙|cấm hút thuốc', 'れ[ん]あい|恋愛|yêu đương', 'ほ[ん]|本|sách', 'にほ[ん]|日本|Nhật Bản']],
  ], VI),
  soundGroup('dev', 'Kana đọc theo âm sau', 'i và u câm', [
    'Nguyên âm i và u thường mất tiếng, chỉ còn hơi, khi kẹp giữa hai phụ âm vô thanh (k s sh t ch ts h f p): きた, くつ, つき.',
    'です và ます ở cuối câu cũng vậy: す chỉ còn "s".',
    'Trước phụ âm hữu thanh (g z d b m n r) hoặc nguyên âm thì đọc rõ: つぎ, くび, しま.',
    'Mất tiếng nhưng không mất nhịp: きた vẫn dài hai mora.',
  ], [
    ['chỉ còn hơi', 'Đặt miệng sẵn cho i hoặc u nhưng đừng rung cổ họng; giữ đủ một nhịp rồi sang âm sau.', ['[き]た|北|phía bắc', '[く]つ|靴|giày', '[く]さ|草|cỏ', '[つ]き|月|mặt trăng', '[し]た|下|bên dưới', '[ふ]た|蓋|cái nắp', 'が[く]せい|学生|sinh viên', 'で[す]||là (lịch sự)']],
    ['đọc rõ', 'Rung cổ họng như bình thường. u của tiếng Nhật không tròn môi.', ['[く]に|国|đất nước', '[く]び|首|cổ', '[つ]ぎ|次|tiếp theo', '[し]ま|島|hòn đảo', '[ふ]ね|船|thuyền', '[ち]ず|地図|bản đồ', '[き]みどり|黄緑|xanh nõn chuối']],
  ], VI),
  soundGroup('ei', 'Kana ghi trường âm', 'えい', [
    'Trong từ gốc Hán và nhiều từ khác, えい đọc thành "ê" kéo dài hai nhịp: えいが là "êê-ga".',
    'Khi え và い thuộc hai phần nghĩa khác nhau thì đọc tách: 毛 + 糸 là け・いと.',
  ], [
    ['ê kéo dài', 'Giữ nguyên miệng "ê" trong hai nhịp, đừng trượt sang "i".', ['え[い]が|映画|phim', 'せんせ[い]|先生|giáo viên', 'とけ[い]|時計|đồng hồ', 'え[い]ご|英語|tiếng Anh', 'へ[い]わ|平和|hoà bình', 'け[い]ざい|経済|kinh tế']],
    ['i tách riêng', 'Đọc い thành một nhịp i rõ ràng.', ['け[い]と|毛糸|len', 'て[い]れ|手入れ|chăm sóc, bảo dưỡng', 'で[い]り|出入り|ra vào']],
  ], VI),
  soundGroup('ou', 'Kana ghi trường âm', 'おう', [
    'お đoạn (お こ と の よ...) cộng う thường là "ô" kéo dài hai nhịp: とうきょう, がっこう.',
    'Đuôi う của động từ thì đọc tách: おも・う. Hai phần nghĩa khác nhau cũng tách: 子 + 牛 là こ・うし.',
  ], [
    ['ô kéo dài', 'Giữ nguyên miệng "ô" trong hai nhịp, đừng trượt sang "u".', ['がっこ[う]|学校|trường học', 'きの[う]|昨日|hôm qua', 'おと[う]さん|お父さん|bố', 'ひこ[う]き|飛行機|máy bay', 'りょ[う]り|料理|món ăn', 'ありがと[う]||cảm ơn']],
    ['u tách riêng', 'Đọc う thành một nhịp u, môi không tròn.', ['おも[う]|思う|nghĩ', 'まよ[う]|迷う|phân vân, lạc đường', 'ひろ[う]|拾う|nhặt', 'さそ[う]|誘う|rủ', 'こ[う]し|子牛|con bê']],
  ], VI),
  soundGroup('wa', 'Trợ từ viết khác đọc', 'は', [
    'は là trợ từ chủ đề thì đọc "wa": わたしは.',
    'こんにちは và こんばんは vốn kết thúc bằng trợ từ đó nên cũng đọc "wa".',
    'Trong mọi từ khác, は đọc "ha".',
  ], [
    ['wa', 'Môi hơi chụm rồi mở ra "a", nối liền với từ trước.', ['わたし[は]|私は|tôi thì', 'こんにち[は]||xin chào', 'こんばん[は]||chào buổi tối', 'きょう[は]|今日は|hôm nay thì', 'これ[は]||cái này thì']],
    ['ha', 'Thở nhẹ ra rồi mở miệng "a".', ['[は]な|花|hoa', '[は]し|橋|cầu', 'は[は]|母|mẹ (tôi)', 'ご[は]ん|ご飯|cơm', '[は]る|春|mùa xuân']],
  ], VI),
  soundGroup('e', 'Trợ từ viết khác đọc', 'へ', [
    'へ là trợ từ chỉ hướng thì đọc "e": がっこうへ. Trong từ khác, へ đọc "he".',
    'Trợ từ を cũng đọc "o", giống hệt お.',
  ], [
    ['e', 'Đọc "ê" không có hơi "h", nối liền với từ trước.', ['がっこう[へ]|学校へ|đến trường', 'にほん[へ]|日本へ|đến Nhật', 'うち[へ]||về nhà', 'えき[へ]|駅へ|đến ga']],
    ['he', 'Thở nhẹ ra rồi đọc "ê".', ['[へ]や|部屋|căn phòng', '[へ]た|下手|kém, vụng', '[へ]いわ|平和|hoà bình', '[へ]び|蛇|con rắn']],
  ], VI),

  soundGroup('rendaku', 'Ghép từ', 'Âm đục khi ghép', [
    'Khi ghép hai từ thuần Nhật, phụ âm đầu của từ sau thường thành âm đục: かみ → てがみ, そら → あおぞら. Hiện tượng này gọi là 連濁.',
    'Không đục hoá nếu từ sau đã có sẵn âm đục: かぜ → はるかぜ (luật Lyman).',
    'Ghép kiểu "A và B" thường cũng không đục hoá: しろくろ (trắng và đen).',
    'Đây là xu hướng mạnh nhưng vẫn có ngoại lệ, nên gặp từ mới hãy nghe lại.',
  ], [
    ['đục hoá', 'Rung cổ họng ngay từ phụ âm đầu của từ sau: k → g, s → z, t → d, h → b.', ['手[紙]|てがみ|thư', '花[火]|はなび|pháo hoa', '本[棚]|ほんだな|giá sách', '青[空]|あおぞら|trời xanh', '恋[人]|こいびと|người yêu', '三日[月]|みかづき|trăng lưỡi liềm']],
    ['giữ nguyên', 'Giữ phụ âm trong như khi từ đứng một mình.', ['春[風]|はるかぜ|gió xuân', '合[鍵]|あいかぎ|chìa khoá dự phòng', '長[袖]|ながそで|tay dài', '紙[屑]|かみくず|giấy vụn', '白[黒]|しろくろ|trắng đen', '草[木]|くさき|cây cỏ']],
  ], { ...VI, ...HIDE }),

  soundGroup('ichi', 'Số đếm', '一', [
    'Trước từ đếm gốc Hán bắt đầu bằng k, s, t, h: いっ (一回, 一本). Trước âm khác: いち (一年, 一番).',
    'Với cách đếm thuần Nhật: ひと (一つ, 一人).',
  ], [
    ['いち', 'Hai nhịp i-chi, đọc rõ cả hai.', ['[一]年|いちねん|một năm', '[一]番|いちばん|số một, nhất', '[一]度|いちど|một lần', '[一]月|いちがつ|tháng một']],
    ['いっ', 'Đọc i, rồi nín hơi trọn một nhịp trước phụ âm sau.', ['[一]回|いっかい|một lần', '[一]本|いっぽん|một cái (vật dài)', '[一]緒|いっしょ|cùng nhau', '[一]週間|いっしゅうかん|một tuần', '[一]杯|いっぱい|một cốc, đầy']],
    ['ひと', 'Hai nhịp hi-to; i gần như chỉ còn hơi.', ['[一]つ|ひとつ|một cái', '[一]人|ひとり|một người', '[一]口|ひとくち|một miếng', '[一]晩|ひとばん|một đêm']],
  ], HIDE),
  soundGroup('hon', 'Số đếm', '本 (đếm vật dài)', [
    'Sau いっ, ろっ, はっ, じゅっ: ぽん. Sau さん, せん, なん: ぼん. Còn lại: ほん.',
    'Các từ đếm bắt đầu bằng h khác cũng đổi tương tự, như 杯 (はい, ぱい, ばい) và 匹 (ひき, ぴき, びき).',
  ], [
    ['ほん', 'Thở nhẹ ra "h" rồi "ôn".', ['二[本]|にほん|hai cái', '四[本]|よんほん|bốn cái', '五[本]|ごほん|năm cái', '七[本]|ななほん|bảy cái']],
    ['ぽん', 'Nín hơi một nhịp, môi khép, rồi bật "p".', ['一[本]|いっぽん|một cái', '六[本]|ろっぽん|sáu cái', '八[本]|はっぽん|tám cái', '十[本]|じゅっぽん|mười cái']],
    ['ぼん', 'ん khép môi thành "m", rồi "b" rung cổ họng.', ['三[本]|さんぼん|ba cái', '何[本]|なんぼん|mấy cái', '千[本]|せんぼん|một nghìn cái']],
  ], HIDE),
  soundGroup('fun', 'Số đếm', '分 (phút)', [
    'Sau いっ, さん, よん, ろっ, はっ, じゅっ, なん: ぷん. Sau に, ご, なな, きゅう: ふん.',
    'Khác với 本: sau さん là ぷん, không phải âm đục; và 四分 là よんぷん.',
  ], [
    ['ふん', 'Thổi hơi qua hai môi khép hờ, răng không chạm môi.', ['二[分]|にふん|hai phút', '五[分]|ごふん|năm phút', '七[分]|ななふん|bảy phút', '九[分]|きゅうふん|chín phút'], 'lipsNarrow'],
    ['ぷん', 'Khép môi rồi bật "p".', ['一[分]|いっぷん|một phút', '三[分]|さんぷん|ba phút', '四[分]|よんぷん|bốn phút', '六[分]|ろっぷん|sáu phút', '何[分]|なんぷん|mấy phút']],
  ], HIDE),

  soundGroup('hito', 'Một chữ Hán, nhiều cách đọc', '人', [
    'Quốc tịch, kiểu người: じん (日本人). Đếm từ ba người trở lên và một số từ ghép: にん (三人, 人気).',
    'Đứng một mình: ひと. Riêng một người, hai người: ひとり, ふたり.',
  ], [
    ['じん', 'j mềm, lưỡi áp ngạc, rồi "in".', ['日本[人]|にほんじん|người Nhật', '外国[人]|がいこくじん|người nước ngoài', '[人]口|じんこう|dân số', '[人]生|じんせい|cuộc đời']],
    ['にん', 'Đọc "ni" rồi giữ ん một nhịp.', ['三[人]|さんにん|ba người', '何[人]|なんにん|mấy người', '[人]気|にんき|được yêu thích', '[人]形|にんぎょう|búp bê']],
    ['ひと', 'Hai nhịp hi-to; i gần như chỉ còn hơi.', ['[人]|ひと|người', '女の[人]|おんなのひと|người phụ nữ', '[人]前|ひとまえ|trước mặt người khác']],
    ['り', 'Đầu lưỡi gõ nhẹ một lần vào lợi.', ['一[人]|ひとり|một người', '二[人]|ふたり|hai người'], 'tap'],
  ], HIDE),
  soundGroup('hi', 'Một chữ Hán, nhiều cách đọc', '日', [
    'Ngày 2 đến ngày 10: か (二日). Ngày khác: にち (十一日).',
    'Ngoại lệ phải nhớ: ngày 1 là ついたち, ngày 14 là じゅうよっか, ngày 20 là はつか, ngày 24 là にじゅうよっか.',
    'Cuối tên thứ và 誕生日: び. Trong 平日, 休日, 祝日: じつ. Đứng riêng: ひ.',
  ], [
    ['にち', 'Hai nhịp ni-chi.', ['[日]時|にちじ|ngày giờ', '毎[日]|まいにち|hằng ngày', '十一[日]|じゅういちにち|ngày 11', '一[日]中|いちにちじゅう|cả ngày']],
    ['か', '"k" không bật hơi mạnh, một nhịp.', ['二[日]|ふつか|ngày 2, hai ngày', '三[日]|みっか|ngày 3, ba ngày', '四[日]|よっか|ngày 4, bốn ngày', '十[日]|とおか|ngày 10, mười ngày']],
    ['び', '"b" rung cổ họng, một nhịp.', ['日曜[日]|にちようび|chủ nhật', '誕生[日]|たんじょうび|sinh nhật', '土曜[日]|どようび|thứ bảy']],
    ['じつ', 'Hai nhịp ji-tsu.', ['平[日]|へいじつ|ngày thường', '休[日]|きゅうじつ|ngày nghỉ', '祝[日]|しゅくじつ|ngày lễ']],
  ], HIDE),
  soundGroup('sei', 'Một chữ Hán, nhiều cách đọc', '生', [
    'Trong từ ghép gốc Hán thường là せい (学生, 生活).',
    'Nghĩa "sống, tươi" trước danh từ: なま. Động từ sinh ra: う(まれる). Sống: い(きる).',
  ], [
    ['せい', 'Giữ "ê" hai nhịp, không trượt sang "i".', ['学[生]|がくせい|sinh viên', '先[生]|せんせい|giáo viên', '[生]活|せいかつ|đời sống', '人[生]|じんせい|cuộc đời']],
    ['なま', 'Hai nhịp na-ma.', ['[生]ビール|なまビール|bia tươi', '[生]卵|なまたまご|trứng sống', '[生]放送|なまほうそう|phát trực tiếp']],
    ['う', '"u" không tròn môi.', ['[生]まれる|うまれる|được sinh ra', '[生]む|うむ|sinh, đẻ'], 'backSpread'],
    ['い', 'Một nhịp i.', ['[生]きる|いきる|sống', '[生]き物|いきもの|sinh vật', '[生]け花|いけばな|nghệ thuật cắm hoa']],
  ], HIDE),
];

const BEAT = [
  beatGroup('kata', 'Bốn kiểu cao độ', 'Bốn kiểu', [
    '平板 [0]: lên ở mora hai rồi giữ cao, cả trợ từ. 頭高 [1]: cao ở mora đầu rồi hạ ngay.',
    '中高: hạ ở giữa từ. 尾高: hạ ngay sau từ, nên chỉ thấy khi có trợ từ.',
    'Mỗi từ hạ nhiều nhất một lần; đã hạ thì không lên lại.',
  ], nouns('みず0|水|nước', 'さかな0|魚|cá', 'ともだち0|友達|bạn bè', 'かいしゃ0|会社|công ty', 'うみ1|海|biển', 'ねこ1|猫|mèo', 'かぞく1|家族|gia đình', 'てんき1|天気|thời tiết',
    'せんせい3|先生|giáo viên', 'おかし2|お菓子|bánh kẹo', 'ひこうき2|飛行機|máy bay', 'やま2|山|núi', 'いぬ2|犬|chó', 'おとこ3|男|đàn ông', 'いもうと4|妹|em gái', 'あたま3|頭|đầu')),
  beatGroup('pair', 'Bốn kiểu cao độ', 'Cùng âm, khác chỗ hạ', [
    'Kana giống hệt nhau, chỉ chỗ hạ giọng phân biệt nghĩa. Nhìn chữ Hán rồi nhớ chỗ hạ.',
  ], nouns('はし1|箸|đũa', 'はし2|橋|cây cầu', 'はし0|端|mép, rìa', 'あめ1|雨|mưa', 'あめ0|飴|kẹo', 'はな2|花|hoa', 'はな0|鼻|mũi', 'かみ2|紙|giấy', 'かみ1|神|thần', 'さけ0|酒|rượu', 'さけ1|鮭|cá hồi', 'かき0|柿|quả hồng', 'かき1|牡蠣|con hàu')),

  beatGroup('loan3', 'Từ ngoại lai', 'Hạ ở mora thứ ba từ cuối', [
    'Từ ngoại lai thường hạ sau mora thứ ba tính từ cuối: ク・リ・ス＼マ・ス, バ＼ナ・ナ.',
    'Nếu mora đó là ー, ン, ッ hoặc nửa sau của nguyên âm đôi thì lùi về trước một mora: エ・レ・ベ＼ー・ター.',
    'Đừng đọc theo trọng âm tiếng Anh. Có ngoại lệ hay gặp: レ＼ストラン, タ＼クシー, プレ＼ゼント.',
  ], nouns('クリスマス3|クリスマス|Giáng sinh', 'ストレス2|ストレス|căng thẳng', 'バナナ1|バナナ|chuối', 'パイナップル3|パイナップル|dứa', 'デパート2|デパート|trung tâm thương mại', 'テスト1|テスト|bài kiểm tra', 'ホテル1|ホテル|khách sạn', 'エレベーター3|エレベーター|thang máy', 'チョコレート3|チョコレート|sô cô la', 'スーパー1|スーパー|siêu thị', 'カレンダー2|カレンダー|lịch', 'スプーン2|スプーン|thìa', 'サンドイッチ4|サンドイッチ|bánh kẹp', 'アイスクリーム5|アイスクリーム|kem')),
  beatGroup('loan0', 'Từ ngoại lai', 'Không hạ', [
    'Nhiều từ ngoại lai bốn mora kết thúc bằng hai mora nhẹ là 平板: アメリカ, ベトナム.',
    'Từ rút gọn bốn mora cũng hay là 平板: パソコン, コンビニ, và một số từ mượn đã lâu: ガラス, ボタン.',
  ], nouns('アメリカ0|アメリカ|Mỹ', 'ベトナム0|ベトナム|Việt Nam', 'パソコン0|パソコン|máy tính cá nhân', 'コンビニ0|コンビニ|cửa hàng tiện lợi', 'リモコン0|リモコン|điều khiển từ xa', 'ガラス0|ガラス|kính, thuỷ tinh', 'ボタン0|ボタン|nút', 'ピアノ0|ピアノ|đàn piano', 'アイロン0|アイロン|bàn là', 'テーブル0|テーブル|bàn', 'アルコール0|アルコール|cồn, rượu bia')),

  beatGroup('verb', 'Động từ, tính từ', 'Động từ thể từ điển', [
    'Động từ chỉ có hai nhóm: không hạ (い・く, つ・か・う), hoặc hạ ngay trước mora cuối: た・べ＼る, の＼む.',
    'Vài động từ hạ sớm hơn một mora vì mora đó là nguyên âm liền sau: か＼え・る, は＼い・る, と＼お・る.',
    'Nhớ mỗi động từ thuộc nhóm nào thì suy ra được các thể khác.',
  ], words('いく0|行く|đi', 'かう0|買う|mua', 'きく0|聞く|nghe, hỏi', 'つかう0|使う|dùng', 'あそぶ0|遊ぶ|chơi', 'はたらく0|働く|làm việc', 'おしえる0|教える|dạy, chỉ', 'はじめる0|始める|bắt đầu',
    'のむ1|飲む|uống', 'かく1|書く|viết', 'よむ1|読む|đọc', 'たべる2|食べる|ăn', 'はなす2|話す|nói', 'おきる2|起きる|thức dậy', 'あるく2|歩く|đi bộ', 'かえる1|帰る|về', 'はいる1|入る|vào', 'おぼえる3|覚える|nhớ', 'てつだう3|手伝う|giúp')),
  beatGroup('masu', 'Động từ, tính từ', 'ます, ました, ません', [
    'Mọi động từ, dù thuộc nhóm nào, đều hạ ngay sau ま của ます và ました: い・き・ま＼す.',
    'ません hạ sau せ: い・き・ま・せ＼ん. ましょう hạ sau しょ.',
    'す ở cuối ます chỉ còn hơi, gần như "mas".',
  ], words('いきます3|行きます|đi', 'たべます3|食べます|ăn', 'のみます3|飲みます|uống', 'はたらきます5|働きます|làm việc', 'いきました3|行きました|đã đi', 'たべました3|食べました|đã ăn', 'のみました3|飲みました|đã uống',
    'いきません4|行きません|không đi', 'たべません4|食べません|không ăn', 'のみません4|飲みません|không uống', 'かえりません5|帰りません|không về', 'いきましょう4|行きましょう|đi thôi', 'たべましょう4|食べましょう|cùng ăn nào')),
  beatGroup('adj', 'Động từ, tính từ', 'Tính từ đuôi い', [
    'Cũng hai nhóm: không hạ (あかい), hoặc hạ ngay trước い: た・か＼い, あ・た・ら・し＼い.',
    'Nhóm không hạ ít hơn nhiều, nên học thuộc: 赤い, 甘い, 暗い, 遠い, 軽い, 冷たい.',
    'Người trẻ ngày nay có khi đọc cả nhóm không hạ theo kiểu có hạ; hãy học theo từ điển trước.',
  ], words('あかい0|赤い|đỏ', 'あまい0|甘い|ngọt', 'くらい0|暗い|tối', 'とおい0|遠い|xa', 'かるい0|軽い|nhẹ', 'つめたい0|冷たい|lạnh (khi chạm)', 'たかい2|高い|cao, đắt', 'しろい2|白い|trắng', 'やすい2|安い|rẻ', 'さむい2|寒い|lạnh (thời tiết)', 'はやい2|早い|sớm', 'おおきい3|大きい|to', 'ちいさい3|小さい|nhỏ', 'うれしい3|嬉しい|vui', 'あたらしい4|新しい|mới', 'おもしろい4|面白い|thú vị')),

  beatGroup('comp', 'Từ ghép', 'Phần sau dài', [
    'Khi phần sau có từ ba mora trở lên, cả từ ghép chỉ hạ một lần, thường ngay sau mora đầu của phần sau: に・ほ・ん・りょ＼う・り.',
    'Nếu phần sau vốn hạ ở giữa thì giữ chỗ hạ đó.',
    'Chỗ hạ của phần trước biến mất. Đừng hạ hai lần.',
  ], nouns('にほんりょうり4|日本料理|món Nhật', 'しゅうがくりょこう5|修学旅行|chuyến đi của trường', 'けいたいでんわ5|携帯電話|điện thoại di động', 'えいかいわ3|英会話|hội thoại tiếng Anh', 'あさごはん3|朝ご飯|bữa sáng', 'ばんごはん3|晩ご飯|bữa tối', 'なつやすみ3|夏休み|nghỉ hè', 'こうつうじこ5|交通事故|tai nạn giao thông', 'たんじょうび3|誕生日|sinh nhật|び chỉ có một mora nên thuộc kiểu "phần sau ngắn": hạ ngay trước nó.', 'けいざいせいちょう5|経済成長|tăng trưởng kinh tế', 'てんきよほう4|天気予報|dự báo thời tiết')),
  beatGroup('suf', 'Từ ghép', 'Phần sau ngắn', [
    'Khi phần sau chỉ một hoặc hai mora, từ ghép thường hạ ngay sau mora cuối của phần trước: え・い・が＼か・ん.',
    'Nếu mora đó là ん, ー hoặc nửa sau của trường âm thì lùi về trước một mora: ゆ・う・び＼ん・きょ・く, に・ち・よ＼う・び.',
  ], nouns('としょかん2|図書館|thư viện', 'えいがかん3|映画館|rạp phim', 'かいしゃいん3|会社員|nhân viên công ty', 'ゆうびんきょく3|郵便局|bưu điện', 'アメリカじん4|アメリカ人|người Mỹ', 'がいこくじん4|外国人|người nước ngoài', 'びじゅつかん3|美術館|bảo tàng mỹ thuật', 'たいしかん3|大使館|đại sứ quán', 'にちようび3|日曜日|chủ nhật', 'たいいくかん4|体育館|nhà thi đấu', 'そうじき3|掃除機|máy hút bụi')),
  beatGroup('flat', 'Từ ghép', 'Hậu tố làm mất chỗ hạ', [
    'Các hậu tố 語, 的, 色, 家, 中 (じゅう) khiến cả từ thành 平板, dù phần trước vốn có hạ: に・ほ＼ん nhưng に・ほ・ん・ご không hạ.',
    'Giữ giọng cao đến hết cả trợ từ.',
  ], nouns('にほんご0|日本語|tiếng Nhật', 'えいご0|英語|tiếng Anh', 'ちゅうごくご0|中国語|tiếng Trung', 'ベトナムご0|ベトナム語|tiếng Việt', 'ちゃいろ0|茶色|màu nâu', 'きいろ0|黄色|màu vàng', 'オレンジいろ0|オレンジ色|màu cam', 'せんもんか0|専門家|chuyên gia', 'しょうせつか0|小説家|nhà văn', 'せかいじゅう0|世界中|khắp thế giới', 'いちにちじゅう0|一日中|cả ngày')),
];

export const JA_LAB = {
  sound: { title: 'Phòng âm', lead: 'Một chữ, nhiều cách đọc: ん, i u câm, trường âm, biến âm và chữ Hán.', groups: SOUND },
  beat: { title: 'Phòng cao độ', lead: 'Giọng hạ ở đâu? Có quy tắc cho từ ngoại lai, động từ, tính từ và từ ghép.', groups: BEAT },
};
