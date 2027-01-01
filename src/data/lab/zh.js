// Mandarin labs (Putonghua). Sound: pinyin letters with several values, and characters with several
// readings. Beat: the tones as spoken. Checked by tools/lab-check.py. Sources: docs/practice-labs.md.

import { beatGroup, soundGroup } from './make.js';

const VI = { labels: 'vi' };   // the readings are named in Vietnamese
const HIDE = { hide: true };   // the pinyin gives the answer away

// 'nǐ hǎo23|你好|xin chào': citation pinyin with the tones as spoken (0 = neutral), characters, gloss.
const word = (src) => {
  const [r, hanzi, vi, note] = src.split('|');
  const [, py, tones] = r.match(/^(.+?)(\d+)$/);
  return { id: `${hanzi}${tones}`, hanzi, py: py.split(' '), tones: [...tones].map(Number), vi, ...(note ? { note } : {}) };
};
const words = (...list) => list.map(word);

const SOUND = [
  soundGroup('i', 'Chữ cái pinyin', 'Chữ i', [
    'Sau zh ch sh r: không phải "i". Giữ lưỡi cong ở chỗ của phụ âm rồi rung cổ họng (chī, shí).',
    'Sau z c s: cũng không phải "i". Giữ lưỡi phẳng sau răng rồi rung cổ họng (zì, sì).',
    'Sau các phụ âm khác, kể cả j q x: đọc "i" rõ (nǐ, qī).',
  ], [
    ['i', 'Kéo khoé môi, đọc như "i" tiếng Việt.', ['n[ǐ]|你|bạn', 'm[ǐ]|米|gạo', 'q[ī]|七|bảy', 'j[ī]|鸡|gà', 'x[ī]|西|phía tây', 'd[ì]|地|đất']],
    ['ư, lưỡi cong', 'Phụ âm xong thì giữ nguyên đầu lưỡi cong, chỉ rung cổ họng. Đừng đưa lưỡi ra trước thành "i".', ['ch[ī]|吃|ăn', 'sh[í]|十|mười', 'zh[ǐ]|纸|giấy', 'r[ì]|日|ngày', 'sh[ì]|是|là'], 'retroflex'],
    ['ư, lưỡi phẳng', 'Giữ đầu lưỡi sau răng trên như đang nói "s", chỉ thêm tiếng rung.', ['z[ì]|字|chữ', 'c[ì]|次|lần', 's[ì]|四|bốn', 'c[í]|词|từ'], 'alveolar'],
  ], VI),
  soundGroup('u', 'Chữ cái pinyin', 'Chữ u', [
    'Sau j q x y, chữ u là ü viết bỏ hai chấm: qù, yú, xū.',
    'Sau các phụ âm khác là "u" tròn môi: lù, shū.',
    'Chỉ sau n và l mới viết đủ hai chấm: nǚ khác nǔ, lǜ khác lù.',
  ], [
    ['u', 'Tròn môi, lưỡi rút về sau.', ['sh[ū]|书|sách', 'l[ù]|路|đường', 'zh[ù]|住|ở', 't[ǔ]|土|đất', 'k[ū]|哭|khóc', 'w[ǔ]|五|năm'], 'roundBack'],
    ['ü', 'Đọc "i", giữ nguyên lưỡi rồi tròn môi. Gần với "uy" nhưng chỉ một âm, không trượt.', ['q[ù]|去|đi', 'y[ú]|鱼|cá', 'y[ǔ]|雨|mưa', 'j[ù]|句|câu', 'x[ū]|需|cần'], 'roundFront'],
  ], VI),
  soundGroup('e', 'Chữ cái pinyin', 'Chữ e', [
    'e đứng một mình: như "ơ" nhưng lưỡi lùi và cao hơn (hē, chē).',
    'Trong ie và üe: như "e" (xiè, xué). Trong ei: như "ê" (fēi).',
    'Trong en và eng: "ơ" ngắn (hěn, lěng).',
  ], [
    ['ơ, lưỡi cao', 'Bắt đầu gần "ư" rồi mở ra "ơ", môi không tròn.', ['h[ē]|喝|uống', 'ch[ē]|车|xe', 'g[ē]|歌|bài hát', 'r[è]|热|nóng', '[è]|饿|đói'], 'backSpread'],
    ['e', 'Trượt nhanh từ "i" hoặc "ü" sang "e" mở.', ['xi[è]|谢|cảm ơn', 'ji[ě]|姐|chị', 'xu[é]|学|học', 'yu[è]|月|tháng, trăng']],
    ['ê', '"ê" rồi khép dần về "i".', ['f[ē]i|飞|bay', 'b[ě]i|北|phía bắc', 'h[ē]i|黑|đen', 'l[è]i|累|mệt']],
    ['ơ ngắn', '"ơ" ngắn rồi khép nhanh vào n hoặc ng.', ['h[ě]n|很|rất', 'm[é]n|门|cửa', 'l[ě]ng|冷|lạnh', 'f[ē]ng|风|gió']],
  ], VI),
  soundGroup('a', 'Chữ cái pinyin', 'Chữ a', [
    'Trong ian (và yan): đọc gần "iên", không phải "i-an" (tiān, qián).',
    'Trong ao và ang: "a" lùi sâu về sau (hǎo, máng).',
    'Trong a, ai, an: "a" ở phía trước (mā, lái, sān).',
  ], [
    ['a trước', 'Miệng mở, lưỡi nằm phía trước.', ['m[ā]|妈|mẹ', 'l[á]i|来|đến', 's[ā]n|三|ba', 'sh[ā]n|山|núi', 'k[à]n|看|nhìn'], 'openFront'],
    ['a sau', 'Miệng mở, gốc lưỡi lùi về sau, tiếng trầm hơn.', ['h[ǎ]o|好|tốt', 'g[ā]o|高|cao', 'm[á]ng|忙|bận', 't[á]ng|糖|đường']],
    ['ê hoặc e', 'Khép miệng lại một nửa: "iên", đừng mở to thành "i-an".', ['ti[ā]n|天|trời', 'qi[á]n|钱|tiền', 'mi[à]n|面|mì', 'di[ǎ]n|点|điểm, giờ']],
  ], VI),
  soundGroup('o', 'Chữ cái pinyin', 'Chữ o', [
    'Sau b p m f, chữ o thực ra là "uô": bō, mō. Âm này cũng có trong uo: duō.',
    'Trong ong: gần "u" hơi mở, không phải "ong" tiếng Việt (zhōng, dōng).',
    'Trong ou: "ô" rồi khép về "u" (gǒu, zǒu).',
  ], [
    ['uô', 'Tròn môi bắt đầu từ "u" rồi mở ra "ô".', ['b[ō]|波|sóng', 'm[ō]|摸|sờ', 'p[ò]|破|rách, vỡ', 'd[uō]|多|nhiều', 'g[uó]|国|nước']],
    ['u hơi mở', 'Tròn môi như "u", mở hơn một chút, rồi nâng gốc lưỡi thành "ng". Cuối âm môi không ngậm lại như "ong" tiếng Việt.', ['zh[ō]ng|中|giữa', 'd[ō]ng|东|phía đông', 'h[ó]ng|红|đỏ', 'l[ó]ng|龙|rồng'], 'roundBack'],
    ['ô', '"ô" rồi khép môi dần về "u".', ['g[ǒ]u|狗|chó', 'z[ǒ]u|走|đi bộ', 'sh[ǒ]u|手|tay', 't[ó]u|头|đầu']],
  ], VI),
  soundGroup('hid', 'Chữ cái pinyin', 'Nguyên âm bị giấu', [
    'Pinyin viết tắt ba vần: iu là i-ô-u, ui là u-ê-i, un là u-ơ-n. Nguyên âm giữa không viết nhưng vẫn phải đọc.',
    'Sau j q x y, un là ü + n, không có nguyên âm giữa (jūn, yún).',
    'Người học hay bỏ mất nguyên âm giữa vì đọc theo mặt chữ.',
  ], [
    ['i-ô-u', 'Lướt qua "ô" ở giữa, rõ nhất ở thanh 3 và thanh 4.', ['j[iǔ]|九|chín', 'l[iù]|六|sáu', 'n[iú]|牛|bò', 'q[iú]|球|bóng']],
    ['u-ê-i', 'Lướt qua "ê" ở giữa: shuǐ gần "suẩy" hơn là "sủi".', ['sh[uǐ]|水|nước', 'd[uì]|对|đúng', 'g[uì]|贵|đắt', 'h[uí]|回|về']],
    ['u-ơ-n', 'Lướt qua "ơ" ở giữa trước khi khép "n".', ['ch[ūn]|春|mùa xuân', 'c[ūn]|村|làng', 'k[ùn]|困|buồn ngủ', 'l[ún]|轮|bánh xe']],
    ['ü-n', 'Giữ môi tròn ở "ü" rồi khép "n".', ['j[ūn]|军|quân đội', 'q[ún]|裙|váy', 'y[ún]|云|mây'], 'roundFront'],
  ], VI),

  ...[
    ['xing', '行', ['Nghĩa "đi, được": xíng. Nghĩa "hàng, ngành nghề": háng.'],
      ['xíng', 'x mặt lưỡi, "ing", giọng đi lên.', ['旅[行]|lǚ xíng|du lịch', '自[行]车|zì xíng chē|xe đạp', '[行]动|xíng dòng|hành động', '不[行]|bù xíng|không được']],
      ['háng', '"h" xát ở cổ, "a" lùi sau, "ng".', ['银[行]|yín háng|ngân hàng', '[行]业|háng yè|ngành nghề', '排[行]|pái háng|xếp hạng']]],
    ['chang', '长', ['Tính từ "dài": cháng. Động từ "lớn lên" và chức danh đứng đầu: zhǎng.'],
      ['cháng', 'ch cong lưỡi, bật hơi mạnh, giọng đi lên.', ['[长]城|cháng chéng|Vạn Lý Trường Thành', '[长]江|cháng jiāng|sông Trường Giang', '特[长]|tè cháng|sở trường', '[长]期|cháng qī|dài hạn'], 'retroflex'],
      ['zhǎng', 'zh cong lưỡi, không bật hơi, giọng xuống thấp.', ['校[长]|xiào zhǎng|hiệu trưởng', '[长]大|zhǎng dà|lớn lên', '家[长]|jiā zhǎng|phụ huynh', '成[长]|chéng zhǎng|trưởng thành'], 'retroflex']],
    ['le', '乐', ['Nghĩa "vui": lè. Nghĩa "âm nhạc": yuè.'],
      ['lè', '"l" rồi "ơ" lưỡi cao, giọng rơi mạnh.', ['快[乐]|kuài lè|vui vẻ', '可[乐]|kě lè|cô ca', '[乐]观|lè guān|lạc quan']],
      ['yuè', 'Tròn môi "ü" rồi trượt sang "e", giọng rơi mạnh.', ['音[乐]|yīn yuè|âm nhạc', '[乐]队|yuè duì|ban nhạc', '[乐]器|yuè qì|nhạc cụ'], 'roundFront']],
    ['jue', '觉', ['Nghĩa "cảm thấy, nhận ra": jué. Nghĩa "giấc ngủ": jiào.'],
      ['jué', 'j mặt lưỡi, môi tròn "ü" rồi "e", giọng đi lên.', ['感[觉]|gǎn jué|cảm giác', '自[觉]|zì jué|tự giác', '[觉]得|jué de|cảm thấy'], 'roundFront'],
      ['jiào', 'j mặt lưỡi, "i-ao", giọng rơi mạnh.', ['睡[觉]|shuì jiào|ngủ', '午[觉]|wǔ jiào|giấc ngủ trưa', '睡懒[觉]|shuì lǎn jiào|ngủ nướng']]],
    ['hai', '还', ['Phó từ "vẫn, còn": hái. Động từ "trả lại": huán.'],
      ['hái', '"h" xát ở cổ, "ai", giọng đi lên.', ['[还]是|hái shì|vẫn là, hay là', '[还]有|hái yǒu|còn có', '[还]在|hái zài|vẫn đang']],
      ['huán', '"hu-an" liền một hơi, giọng đi lên.', ['[还]书|huán shū|trả sách', '[还]钱|huán qián|trả tiền', '归[还]|guī huán|hoàn trả']]],
    ['dou', '都', ['Phó từ "đều": dōu. Nghĩa "thành phố lớn, thủ đô": dū.'],
      ['dōu', '"đ" không rung cổ họng, "ôu", giọng cao và bằng.', ['[都]是|dōu shì|đều là', '[都]有|dōu yǒu|đều có', '全[都]|quán dōu|tất cả đều']],
      ['dū', '"đ" không rung cổ họng, "u" tròn môi, giọng cao và bằng.', ['首[都]|shǒu dū|thủ đô', '成[都]|chéng dū|Thành Đô', '[都]市|dū shì|đô thị'], 'roundBack']],
    ['zhong', '重', ['Nghĩa "nặng, quan trọng": zhòng. Nghĩa "lặp lại": chóng.'],
      ['zhòng', 'zh cong lưỡi, không bật hơi, giọng rơi mạnh.', ['[重]要|zhòng yào|quan trọng', '体[重]|tǐ zhòng|cân nặng', '[重]点|zhòng diǎn|trọng điểm'], 'retroflex'],
      ['chóng', 'ch cong lưỡi, bật hơi mạnh, giọng đi lên.', ['[重]复|chóng fù|lặp lại', '[重]新|chóng xīn|làm lại từ đầu', '[重]庆|chóng qìng|Trùng Khánh'], 'retroflex']],
    ['hao', '好', ['Tính từ "tốt": hǎo. Động từ "thích" và trong 爱好: hào.'],
      ['hǎo', 'Giọng xuống thấp nhất.', ['[好]看|hǎo kàn|đẹp', '[好]吃|hǎo chī|ngon', '[好]听|hǎo tīng|hay (để nghe)']],
      ['hào', 'Giọng rơi mạnh từ cao xuống.', ['爱[好]|ài hào|sở thích', '[好]奇|hào qí|tò mò', '[好]学|hào xué|ham học']]],
    ['fa', '发', ['Nghĩa "phát ra, xảy ra": fā. Nghĩa "tóc": fà.', 'Riêng 头发 thường đọc nhẹ: tóufa.'],
      ['fā', 'Giọng cao và bằng.', ['[发]现|fā xiàn|phát hiện', '出[发]|chū fā|xuất phát', '[发]烧|fā shāo|sốt', '[发]生|fā shēng|xảy ra']],
      ['fà', 'Giọng rơi mạnh từ cao xuống.', ['理[发]|lǐ fà|cắt tóc', '[发]型|fà xíng|kiểu tóc', '短[发]|duǎn fà|tóc ngắn']]],
    ['shao', '少', ['Nghĩa "ít": shǎo. Nghĩa "trẻ tuổi": shào.'],
      ['shǎo', 'Giọng xuống thấp nhất.', ['多[少]|duō shǎo|bao nhiêu', '[少]数|shǎo shù|thiểu số', '缺[少]|quē shǎo|thiếu']],
      ['shào', 'Giọng rơi mạnh từ cao xuống.', ['[少]年|shào nián|thiếu niên', '[少]女|shào nǚ|thiếu nữ', '青[少]年|qīng shào nián|thanh thiếu niên']]],
    ['zhong2', '中', ['Nghĩa "giữa, trong": zhōng. Nghĩa "trúng, mắc phải": zhòng.'],
      ['zhōng', 'Giọng cao và bằng.', ['[中]国|zhōng guó|Trung Quốc', '[中]间|zhōng jiān|ở giữa', '[中]午|zhōng wǔ|buổi trưa', '其[中]|qí zhōng|trong đó'], 'retroflex'],
      ['zhòng', 'Giọng rơi mạnh từ cao xuống.', ['[中]奖|zhòng jiǎng|trúng thưởng', '[中]毒|zhòng dú|ngộ độc', '看[中]|kàn zhòng|ưng ý'], 'retroflex']],
    ['zhong3', '种', ['Danh từ và lượng từ "loại": zhǒng. Động từ "trồng": zhòng.'],
      ['zhǒng', 'Giọng xuống thấp nhất.', ['[种]类|zhǒng lèi|chủng loại', '各[种]|gè zhǒng|các loại', '[种]子|zhǒng zi|hạt giống'], 'retroflex'],
      ['zhòng', 'Giọng rơi mạnh từ cao xuống.', ['[种]树|zhòng shù|trồng cây', '[种]花|zhòng huā|trồng hoa', '[种]地|zhòng dì|làm ruộng'], 'retroflex']],
    ['de', '得', ['Nghĩa "được, đạt": dé. Đứng sau động từ: đọc nhẹ, de.', 'Nghĩa "phải": děi, như 我得去 (tôi phải đi).'],
      ['dé', '"đ" không rung cổ họng, "ơ" lưỡi cao, giọng đi lên.', ['[得]到|dé dào|đạt được', '取[得]|qǔ dé|giành được', '获[得]|huò dé|thu được', '[得]意|dé yì|đắc ý'], 'backSpread'],
      ['de', 'Ngắn và nhẹ, không có thanh riêng.', ['觉[得]|jué de|cảm thấy', '记[得]|jì de|nhớ', '懂[得]|dǒng de|hiểu được']]],
  ].map(([id, title, rules, ...readings]) => soundGroup(id, 'Một chữ Hán, hai cách đọc', title, rules, readings, HIDE)),
];

const ORDINAL = 'Số thứ tự: giữ thanh 1.';

const BEAT = [
  beatGroup('one', 'Bốn thanh', 'Bốn thanh', [
    'Thanh 1 cao và bằng. Thanh 2 đi lên. Thanh 3 xuống thấp nhất. Thanh 4 rơi mạnh từ cao xuống.',
    'Thanh 4 phải bắt đầu thật cao. Bắt đầu thấp thì nghe thành thanh huyền tiếng Việt.',
    'Thanh 3 đứng một mình có thể hơi nhấc lên ở cuối; phần chính là thấp.',
  ], words('shū1|书|sách', 'tiān1|天|trời', 'sān1|三|ba', 'bā1|八|tám', 'rén2|人|người', 'chá2|茶|trà', 'qián2|钱|tiền', 'shí2|十|mười', 'shuǐ3|水|nước', 'wǔ3|五|năm', 'mǎi3|买|mua', 'hǎo3|好|tốt', 'sì4|四|bốn', 'qù4|去|đi', 'dà4|大|to', 'fàn4|饭|cơm')),
  beatGroup('t1', 'Từ hai âm tiết', 'Thanh 1 đứng đầu', [
    'Bắt đầu ở mức cao nhất và giữ bằng, rồi mới sang âm tiết sau.',
    '1 + 1: âm tiết thứ hai cao ngang âm tiết đầu, đừng để rơi xuống ở cuối từ.',
  ], words('jīn tiān11|今天|hôm nay', 'fēi jī11|飞机|máy bay', 'kā fēi11|咖啡|cà phê', 'chū zū11|出租|cho thuê', 'zhōng guó12|中国|Trung Quốc', 'yīng guó12|英国|nước Anh', 'gōng yuán12|公园|công viên', 'shēn tǐ13|身体|cơ thể', 'hē shuǐ13|喝水|uống nước', 'qiān bǐ13|铅笔|bút chì', 'gōng zuò14|工作|công việc', 'gāo xìng14|高兴|vui', 'shēng rì14|生日|sinh nhật')),
  beatGroup('t2', 'Từ hai âm tiết', 'Thanh 2 đứng đầu', [
    'Đi lên hẳn đến mức cao rồi mới sang âm tiết sau.',
    '2 + 2: hạ về mức giữa rồi lên lại lần nữa. Người Việt hay đọc thanh 2 quá ngắn vì quen thanh sắc.',
  ], words('míng tiān21|明天|ngày mai', 'shí jiān21|时间|thời gian', 'fáng jiān21|房间|căn phòng', 'xué xí22|学习|học tập', 'yín háng22|银行|ngân hàng', 'zú qiú22|足球|bóng đá', 'niú nǎi23|牛奶|sữa', 'méi yǒu23|没有|không có', 'píng guǒ23|苹果|quả táo', 'xué xiào24|学校|trường học', 'zá zhì24|杂志|tạp chí', 'yóu piào24|邮票|tem thư')),
  beatGroup('t4', 'Từ hai âm tiết', 'Thanh 4 đứng đầu', [
    'Bắt đầu cao nhất rồi rơi nhanh; âm tiết sau phải lấy lại độ cao của chính nó.',
    '4 + 4: cả hai đều rơi, âm tiết đầu rơi chưa hết đã sang âm tiết sau. Đừng đọc âm tiết sau thành thấp và bằng.',
  ], words('miàn bāo41|面包|bánh mì', 'dà jiā41|大家|mọi người', 'wèn tí42|问题|vấn đề', 'yuè nán42|越南|Việt Nam', 'dì tú42|地图|bản đồ', 'rì běn43|日本|Nhật Bản', 'hàn yǔ43|汉语|tiếng Hán', 'diàn nǎo43|电脑|máy tính', 'zài jiàn44|再见|tạm biệt', 'diàn huà44|电话|điện thoại', 'shuì jiào44|睡觉|ngủ', 'yùn dòng44|运动|vận động')),
  beatGroup('t3', 'Biến điệu', 'Thanh 3 đứng trước', [
    'Trước một thanh 3 khác, thanh 3 đọc thành thanh 2: 你好 là ní hǎo. Pinyin vẫn viết nǐ hǎo.',
    'Trước thanh 1, 2, 4 và thanh nhẹ, thanh 3 chỉ xuống thấp và ở đó, không nhấc lên.',
    'Câu hỏi "đọc thanh mấy" ở đây hỏi âm tiết đầu.',
  ], words('nǐ hǎo23|你好|xin chào', 'shuǐ guǒ23|水果|hoa quả', 'kě yǐ23|可以|có thể', 'shǒu biǎo23|手表|đồng hồ đeo tay', 'yǔ sǎn23|雨伞|ô', 'xǐ zǎo23|洗澡|tắm', 'liǎo jiě23|了解|hiểu rõ', 'lǎo shī31|老师|giáo viên', 'huǒ chē31|火车|tàu hoả', 'měi guó32|美国|Mỹ', 'lǚ yóu32|旅游|du lịch', 'mǐ fàn34|米饭|cơm', 'kě ài34|可爱|đáng yêu', 'nǐ men30|你们|các bạn'), { at: 0, cite: true }),
  beatGroup('bu', 'Biến điệu', '不', [
    '不 vốn là thanh 4 (bù). Trước một thanh 4 khác, nó thành thanh 2: 不是 là bú shì.',
    'Trước thanh 1, 2, 3 vẫn đọc bù: 不好, 不来.',
  ], words('bù shì24|不是|không phải', 'bù duì24|不对|không đúng', 'bù qù24|不去|không đi', 'bù huì24|不会|không biết làm', 'bù yào24|不要|không muốn', 'bù chī41|不吃|không ăn', 'bù gāo41|不高|không cao', 'bù lái42|不来|không đến', 'bù xíng42|不行|không được', 'bù hǎo43|不好|không tốt', 'bù xiǎng43|不想|không muốn'), { at: 0, cite: true }),
  beatGroup('yi', 'Biến điệu', '一', [
    '一 vốn là thanh 1 (yī). Trước thanh 4 thành thanh 2: 一样 là yí yàng. 一个 cũng vậy, vì 个 vốn là thanh 4.',
    'Trước thanh 1, 2, 3 thành thanh 4: 一天 là yì tiān.',
    'Khi là số thứ tự hoặc đọc từng chữ số thì giữ thanh 1: 一月, 一号, 一楼.',
  ], words('yī yàng24|一样|giống nhau', 'yī dìng24|一定|nhất định', 'yī cì24|一次|một lần', 'yī ge20|一个|một cái|个 ở đây đọc nhẹ, nhưng 一 vẫn đổi theo thanh 4 gốc của nó.', 'yī tiān41|一天|một ngày', 'yī bēi41|一杯|một cốc', 'yī nián42|一年|một năm', 'yī qǐ43|一起|cùng nhau', 'yī diǎn43|一点|một chút', `yī yuè14|一月|tháng một|${ORDINAL}`, `yī hào14|一号|ngày mùng một, số một|${ORDINAL}`, `yī lóu12|一楼|tầng một|${ORDINAL}`), { at: 0, cite: true }),
  beatGroup('qing', 'Thanh nhẹ', 'Thanh nhẹ', [
    'Thanh nhẹ ngắn, yếu, không có hướng riêng: thấp sau thanh 1, 2, 4, và hơi cao sau thanh 3.',
    'Hay gặp ở hậu tố 子, 们, ở từ lặp chỉ người thân (妈妈), và ở một số từ quen thuộc (朋友, 东西).',
    '子 giữ thanh 3 khi còn mang nghĩa riêng: 电子 (điện tử), 男子 (nam).',
  ], words('mā ma10|妈妈|mẹ', 'gē ge10|哥哥|anh trai', 'zhuō zi10|桌子|cái bàn', 'dōng xi10|东西|đồ vật', 'xiū xi10|休息|nghỉ ngơi', 'péng you20|朋友|bạn bè', 'hái zi20|孩子|đứa trẻ', 'míng bai20|明白|hiểu', 'jiě jie30|姐姐|chị gái', 'yǐ zi30|椅子|cái ghế', 'wǒ men30|我们|chúng tôi', 'xǐ huan30|喜欢|thích', 'bà ba40|爸爸|bố', 'dì di40|弟弟|em trai', 'piào liang40|漂亮|đẹp', 'diàn zǐ43|电子|điện tử', 'nán zǐ23|男子|nam giới'), { at: 1 }),
  beatGroup('tri', 'Từ ba âm tiết', 'Ba âm tiết', [
    'Tách từng âm tiết cho đúng thanh rồi ghép lại; thường âm tiết giữa hay bị đọc lướt nhất.',
    'Biến điệu vẫn áp dụng: 洗手间 là xí shǒu jiān.',
  ], words('tú shū guǎn213|图书馆|thư viện', 'huǒ chē zhàn314|火车站|ga tàu', 'diàn yǐng yuàn434|电影院|rạp phim', 'fú wù yuán242|服务员|nhân viên phục vụ', 'chū zū chē111|出租车|taxi', 'bàn gōng shì414|办公室|văn phòng', 'xǐ shǒu jiān231|洗手间|nhà vệ sinh', 'zì xíng chē421|自行车|xe đạp', 'zhōng guó rén122|中国人|người Trung Quốc', 'yuè nán rén422|越南人|người Việt', 'xīng qī yī111|星期一|thứ hai', 'dà xué shēng421|大学生|sinh viên', 'xìn yòng kǎ443|信用卡|thẻ tín dụng', 'chāo shì lǐ143|超市里|trong siêu thị')),
];

export const ZH_LAB = {
  sound: { title: 'Phòng âm', lead: 'Một chữ pinyin hay một chữ Hán, nhiều cách đọc. Xem quy tắc rồi chọn.', groups: SOUND },
  beat: { title: 'Phòng thanh điệu', lead: 'Thanh khi nói thật, sau biến điệu: thanh 3, 不, 一, thanh nhẹ.', groups: BEAT },
};
