// English labs (General American, like the course). Spelling rules are tendencies with exceptions, so
// each rule says "thường" where it is one. Pronunciations and stress are checked against CMUdict by
// tools/lab-pron.py, which also writes en-pron.js. Sources: docs/practice-labs.md.

import { beatGroup, soundGroup, stressWord } from './make.js';

// How to say each sound, compared with the nearest Vietnamese one, and its mouth diagram.
export const HOW = {
  '/æ/': ['Há miệng rộng, khoé môi kéo sang ngang, nằm giữa "a" và "e".', 'openFront'],
  '/eɪ/': ['Bắt đầu ở "ê" rồi trượt về "i", đừng dừng ở "ê".'],
  '/ɔː/': ['Môi tròn, hàm hạ thấp, gần "o" kéo dài.'],
  '/ɑː/': ['Mở miệng rộng như "a", lưỡi hạ thấp, kéo dài, môi không tròn.'],
  '/ə/': ['Thật ngắn và lỏng, như "ơ" đọc lướt.'],
  '/ɪ/': ['Ngắn, thả lỏng, nằm giữa "i" và "ê".'],
  '/iː/': ['Căng và dài, khoé môi kéo ngang.'],
  '/e/': ['Gần "e" tiếng Việt, ngắn.'],
  '/aɪ/': ['"a" mở rộng rồi trượt về "i".'],
  '/oʊ/': ['Bắt đầu ở "ô" rồi tròn môi trượt về "u", đừng dừng ở "ô".'],
  '/ʌ/': ['Ngắn, miệng mở vừa, gần "ă".'],
  '/uː/': ['Môi chu tròn, căng và dài.', 'roundBack'],
  '/juː/': ['Lướt qua "i" thật ngắn rồi vào "u" dài.', 'roundBack'],
  '/ʊ/': ['Ngắn và lỏng, môi chỉ tròn nhẹ, nằm giữa "u" và "ơ".'],
  '/aʊ/': ['"a" mở rộng rồi tròn môi trượt về "u".'],
  '/ɝː/': ['Một âm duy nhất: lưỡi rút về sau và cuộn lên ngay từ đầu, không đọc "ơ" rồi mới thêm "r".', 'bunched'],
  '/ɑːr/': ['Mở miệng "a" rồi cuộn lưỡi về sau.', 'bunched'],
  '/ɔːr/': ['Tròn môi "o" rồi cuộn lưỡi về sau.', 'bunched'],
  '/er/': ['"e" rồi cuộn lưỡi về sau.', 'bunched'],
  '/ɪr/': ['"i" lỏng rồi cuộn lưỡi về sau.', 'bunched'],
  '/k/': ['Gốc lưỡi chặn ở ngạc mềm rồi bật hơi mạnh.', 'velar'],
  '/s/': ['Xì hơi qua khe đầu lưỡi và lợi, không rung cổ họng.', 'alveolar'],
  '/z/': ['Như /s/ nhưng cổ họng rung.', 'alveolar'],
  '/ʃ/': ['Như bảo người khác im lặng "suỵt": môi hơi tròn, lưỡi lùi sau /s/.', 'palatal'],
  '/ʒ/': ['Như /ʃ/ nhưng cổ họng rung.', 'palatal'],
  '/tʃ/': ['Chặn hơi như "t" rồi xì ra /ʃ/, môi hơi tròn.', 'palatal'],
  '/dʒ/': ['Như /tʃ/ nhưng cổ họng rung; phải có phần chặn hơi ở đầu.', 'palatal'],
  '/ɡ/': ['Gốc lưỡi chặn ở ngạc mềm rồi bật, cổ họng rung. Chặn hẳn hơi, không xát như "g" tiếng Việt.', 'velar'],
  '/ks/': ['Bật /k/ rồi xì /s/ ngay. Đừng bỏ mất /k/.'],
  '/ɡz/': ['Như /ks/ nhưng cổ họng rung cả hai âm.'],
  '/θ/': ['Đầu lưỡi giữa hai hàm răng, đẩy hơi qua, không rung.', 'dental'],
  '/ð/': ['Đầu lưỡi giữa hai hàm răng, cổ họng rung.', 'dental'],
  '/t/': ['Đầu lưỡi chạm lợi trên rồi bật ra.', 'alveolar'],
  '/d/': ['Đầu lưỡi chạm lợi trên, cổ họng rung.', 'alveolar'],
  '/f/': ['Răng trên chạm môi dưới, thổi hơi.', 'lipTeeth'],
  '/h/': ['Thở nhẹ ra từ cổ họng.'],
  'câm': ['Không đọc chữ này.'],
  'có đọc': ['Chữ này được đọc đủ.'],
  '/ɪd/': ['Thêm hẳn một âm tiết: /ɪd/.'],
  '/ɪz/': ['Thêm hẳn một âm tiết: /ɪz/.'],
  '/ʃən/': ['"sh" rồi /ən/ thật nhẹ.', 'palatal'],
  '/ʒən/': ['"sh" có rung cổ họng rồi /ən/ thật nhẹ.', 'palatal'],
  '/tʃən/': ['"ch" bật hơi rồi /ən/ thật nhẹ.', 'palatal'],
  '/eɪt/': ['Đọc đủ "ê-i" và bật /t/ cuối.'],
  '/ət/': ['Đọc lướt, nguyên âm gần như "ơ" rất ngắn.'],
  '/tʃər/': ['"ch" bật hơi rồi /ər/ nhẹ, lưỡi cuộn về sau.', 'palatal'],
  '/ʒər/': ['"sh" có rung cổ họng rồi /ər/ nhẹ.', 'palatal'],
  '/ʃər/': ['"sh" rồi /ər/ nhẹ.', 'palatal'],
  '/aɪs/': ['"ai" rồi kết thúc bằng tiếng xì /s/ rõ.'],
  '/ɪs/': ['Ngắn và nhẹ, kết thúc bằng /s/.'],
  '/iːs/': ['"i" dài rồi /s/.'],
  '/ʌf/': ['"ă" ngắn, răng trên chạm môi dưới ở cuối.', 'lipTeeth'],
  '/ɔːf/': ['"o" dài, răng trên chạm môi dưới ở cuối.', 'lipTeeth'],
  '/ɔːt/': ['"o" dài rồi bật /t/. Chữ gh câm.'],
};
const g = (id, sec, title, rules, table) => soundGroup(id, sec, title, rules, table.map(([label, words]) => [label, HOW[label][0], words, HOW[label][1]]));
const V = 'Một chữ nguyên âm', VV = 'Hai chữ nguyên âm', C = 'Phụ âm', E = 'Đuôi từ';

const SOUND = [
  g('a', V, 'Chữ a', [
    'Âm tiết đóng (kết thúc bằng phụ âm) thường đọc /æ/: cat, hand.',
    'Có e câm ở cuối, hoặc a đứng cuối âm tiết: /eɪ/, như cake, paper.',
    'Trước l thường là /ɔː/ (ball); sau w thường là /ɑː/ hoặc /ɔː/ (watch, water).',
    'Âm tiết không nhấn: thường thành /ə/ (about); đuôi -age đọc /ɪ/ (village).',
  ], [
    ['/æ/', ['c[a]t|con mèo', 'h[a]nd|bàn tay', 'bl[a]ck|màu đen', '[a]pple|quả táo', 'f[a]mily|gia đình', 'tr[a]vel|du lịch']],
    ['/eɪ/', ['c[a]ke|bánh ngọt', 't[a]ble|cái bàn', 'n[a]me|tên', 'st[a]tion|nhà ga', 'p[a]per|giấy', 'l[a]te|muộn']],
    ['/ɔː/', ['b[a]ll|quả bóng', 't[a]lk|nói chuyện', 'w[a]ter|nước', 'sm[a]ll|nhỏ', 't[a]ll|cao']],
    ['/ɑː/', ['f[a]ther|bố', 'w[a]tch|đồng hồ, xem', 'w[a]nt|muốn', 'sw[a]p|đổi']],
    ['/ə/', ['[a]bout|về, khoảng', '[a]go|trước đây', 'sof[a]|ghế sofa', 'Chin[a]|Trung Quốc', '[a]gree|đồng ý']],
    ['/ɪ/', ['vill[a]ge|ngôi làng', 'mess[a]ge|tin nhắn', 'lugg[a]ge|hành lý', 'im[a]ge|hình ảnh']],
  ]),
  g('e', V, 'Chữ e', [
    'Âm tiết đóng có nhấn: /e/ (bed, seven).',
    'Đứng cuối âm tiết có nhấn, hoặc có e câm ở cuối từ: /iː/ (he, these).',
    'Âm tiết không nhấn: /ɪ/ hoặc /ə/ (enjoy, open).',
  ], [
    ['/e/', ['b[e]d|cái giường', 'p[e]n|cái bút', 'l[e]mon|quả chanh', 's[e]ven|bảy', 'h[e]lp|giúp', '[e]very|mỗi']],
    ['/iː/', ['h[e]|anh ấy', 'th[e]se|những cái này', 'm[e]ter|mét', '[e]vening|buổi tối', 'comp[e]te|cạnh tranh']],
    ['/ɪ/', ['pr[e]tty|xinh, khá', '[E]nglish|tiếng Anh', '[e]njoy|tận hưởng', 'b[e]gin|bắt đầu', 'd[e]cide|quyết định']],
    ['/ə/', ['op[e]n|mở', 'tak[e]n|đã lấy', 'childr[e]n|trẻ em', 'stud[e]nt|học sinh']],
  ]),
  g('i', V, 'Chữ i', [
    'Âm tiết đóng: /ɪ/, ngắn và lỏng (sit, big).',
    'Có e câm ở cuối, hoặc trước -nd, -ld, -gh: /aɪ/ (time, find, child, night).',
    'Một số từ mượn (thường từ tiếng Pháp, Ý) giữ /iː/: machine, pizza.',
  ], [
    ['/ɪ/', ['s[i]t|ngồi', 'b[i]g|to', 'c[i]ty|thành phố', 'f[i]nish|kết thúc', 'm[i]lk|sữa', 'w[i]nter|mùa đông']],
    ['/aɪ/', ['t[i]me|thời gian', 'f[i]nd|tìm thấy', 'ch[i]ld|đứa trẻ', 'k[i]nd|tốt bụng', 'l[i]brary|thư viện', 'n[i]ght|ban đêm']],
    ['/iː/', ['mach[i]ne|máy móc', 'pol[i]ce|cảnh sát', 'p[i]zza|bánh pizza', 'sk[i]|trượt tuyết', 'magaz[i]ne|tạp chí']],
  ]),
  g('o', V, 'Chữ o', [
    'Âm tiết đóng, giọng Mỹ: /ɑː/ (hot, stop). Giọng Anh đọc /ɒ/, môi tròn.',
    'Có e câm ở cuối, hoặc o đứng cuối âm tiết: /oʊ/ (home, open).',
    'Trước m, n, v, th, nhiều từ thông dụng đọc /ʌ/: money, love, mother.',
    'Vài từ phải nhớ đọc /uː/: do, who, move, lose.',
  ], [
    ['/ɑː/', ['h[o]t|nóng', 'j[o]b|công việc', 'st[o]p|dừng', 'd[o]ctor|bác sĩ', 'b[o]ttle|cái chai', 'sh[o]p|cửa hàng']],
    ['/oʊ/', ['g[o]|đi', 'h[o]me|nhà', '[o]pen|mở', 'ph[o]ne|điện thoại', 'h[o]tel|khách sạn', 'n[o]te|ghi chú']],
    ['/ʌ/', ['l[o]ve|yêu', 'm[o]ney|tiền', 'm[o]ther|mẹ', 'm[o]nth|tháng', 's[o]n|con trai', 'c[o]me|đến']],
    ['/uː/', ['d[o]|làm', 'wh[o]|ai', 'm[o]ve|di chuyển', 'l[o]se|làm mất', 'pr[o]ve|chứng minh']],
  ]),
  g('u', V, 'Chữ u', [
    'Âm tiết đóng: /ʌ/ (cup, bus).',
    'Có e câm hoặc u đứng cuối âm tiết: /juː/ (music, cute); sau r, l, j, s chỉ còn /uː/ (rule, June).',
    'Vài từ sau p, b, f đọc /ʊ/: put, full, push.',
  ], [
    ['/ʌ/', ['c[u]p|cái cốc', 'b[u]s|xe buýt', 's[u]n|mặt trời', 'l[u]nch|bữa trưa', 'n[u]mber|số', 's[u]mmer|mùa hè']],
    ['/uː/', ['r[u]le|quy tắc', 'J[u]ne|tháng Sáu', 'fl[u]te|cây sáo', 's[u]per|tuyệt, siêu', 'r[u]by|hồng ngọc']],
    ['/juː/', ['m[u]sic|âm nhạc', 'c[u]te|dễ thương', 'h[u]man|con người', '[u]nit|đơn vị', '[u]niform|đồng phục', 'h[u]ge|khổng lồ']],
    ['/ʊ/', ['p[u]t|đặt', 'f[u]ll|đầy', 'p[u]sh|đẩy', 'p[u]ll|kéo', 's[u]gar|đường']],
  ]),
  g('ea', VV, 'ea', ['Thường đọc /iː/ (tea, clean).', 'Nhiều từ thông dụng đọc /e/ (bread, head).', 'Ba từ hay gặp đọc /eɪ/: great, break, steak.'], [
    ['/iː/', ['t[ea]|trà', '[ea]t|ăn', 'm[ea]t|thịt', 'cl[ea]n|sạch', 't[ea]ch|dạy', 's[ea]son|mùa']],
    ['/e/', ['br[ea]d|bánh mì', 'h[ea]d|cái đầu', 'w[ea]ther|thời tiết', 'h[ea]vy|nặng', 'br[ea]kfast|bữa sáng', 'h[ea]lth|sức khoẻ']],
    ['/eɪ/', ['gr[ea]t|tuyệt vời', 'br[ea]k|nghỉ, làm vỡ', 'st[ea]k|bít tết']],
  ]),
  g('ai', VV, 'ai', ['Thường đọc /eɪ/ (rain, train).', 'Trước r đọc /er/ (hair, chair).', 'Ngoại lệ thông dụng: said và again đọc /e/.'], [
    ['/eɪ/', ['r[ai]n|mưa', 'tr[ai]n|tàu hoả', 'w[ai]t|chờ', 'p[ai]nt|sơn, vẽ', 'm[ai]l|thư', 'expl[ai]n|giải thích']],
    ['/e/', ['s[ai]d|đã nói', 'ag[ai]n|lần nữa']],
  ]),
  g('ie', VV, 'ie', ['Ở cuối từ ngắn: /aɪ/ (pie, tie).', 'Ở giữa từ: thường /iː/ (piece, field).', 'Ngoại lệ: friend đọc /e/.'], [
    ['/aɪ/', ['p[ie]|bánh nướng', 't[ie]|cà vạt, buộc', 'l[ie]|nói dối, nằm', 'd[ie]|chết']],
    ['/iː/', ['p[ie]ce|mẩu, miếng', 'f[ie]ld|cánh đồng', 'ch[ie]f|người đứng đầu', 'bel[ie]ve|tin', 'th[ie]f|kẻ trộm']],
    ['/e/', ['fr[ie]nd|bạn bè']],
  ]),
  g('oo', VV, 'oo', ['Thường đọc /uː/ (food, moon).', 'Trước k và trong good, foot, wood: /ʊ/ (book, look).', 'Ngoại lệ: blood và flood đọc /ʌ/.'], [
    ['/uː/', ['f[oo]d|đồ ăn', 'm[oo]n|mặt trăng', 'sch[oo]l|trường học', 'c[oo]l|mát', 'r[oo]m|căn phòng', 't[oo]th|cái răng']],
    ['/ʊ/', ['b[oo]k|quyển sách', 'g[oo]d|tốt', 'f[oo]t|bàn chân', 'l[oo]k|nhìn', 'c[oo]k|nấu ăn', 'w[oo]d|gỗ']],
    ['/ʌ/', ['bl[oo]d|máu', 'fl[oo]d|lũ lụt']],
  ]),
  g('ou', VV, 'ou', ['Thường đọc /aʊ/ (house, about).', 'Một số từ đọc /ʌ/ (young, country), /uː/ (soup, group) hoặc /oʊ/ (shoulder).', 'could, would, should đọc /ʊ/ và chữ l câm.'], [
    ['/aʊ/', ['h[ou]se|ngôi nhà', 'ab[ou]t|về, khoảng', 'cl[ou]d|đám mây', 'm[ou]th|cái miệng', 's[ou]th|phía nam', '[ou]t|ra ngoài']],
    ['/ʌ/', ['c[ou]ntry|đất nước', 'y[ou]ng|trẻ', 'c[ou]sin|anh chị em họ', 'd[ou]ble|gấp đôi', 't[ou]ch|chạm']],
    ['/uː/', ['s[ou]p|súp', 'gr[ou]p|nhóm', 'y[ou]|bạn', 'thr[ou]gh|xuyên qua']],
    ['/oʊ/', ['s[ou]l|tâm hồn', 'sh[ou]lder|vai', 'th[ou]gh|mặc dù']],
    ['/ʊ/', ['c[ou]ld|có thể', 'w[ou]ld|sẽ (lịch sự)', 'sh[ou]ld|nên']],
  ]),
  g('ow', VV, 'ow', ['Hai cách đọc ngang nhau: /aʊ/ (now, town) và /oʊ/ (snow, know).', 'Ở cuối từ hai âm tiết không nhấn luôn là /oʊ/: window, yellow.'], [
    ['/aʊ/', ['n[ow]|bây giờ', 't[ow]n|thị trấn', 'fl[ow]er|bông hoa', 'd[ow]n|xuống', 'br[ow]n|màu nâu', 'h[ow]|như thế nào']],
    ['/oʊ/', ['sn[ow]|tuyết', 'kn[ow]|biết', 'wind[ow]|cửa sổ', 'yell[ow]|màu vàng', 'sl[ow]|chậm', 'sh[ow]|cho xem']],
  ]),
  g('vr', VV, 'Nguyên âm + r', [
    'er, ir, ur và or sau w cùng đọc một âm /ɝː/: her, bird, nurse, work.',
    'ar thường đọc /ɑːr/ (car); or, oor đọc /ɔːr/ (door).',
    'are, air đọc /er/ (care, hair); ear, eer thường đọc /ɪr/ (ear, beer).',
  ], [
    ['/ɝː/', ['h[er]|cô ấy', 'b[ir]d|con chim', 'n[ur]se|y tá', 'w[or]k|làm việc', 'l[ear]n|học', 'f[ir]st|đầu tiên']],
    ['/ɑːr/', ['c[ar]|xe hơi', 'p[ar]k|công viên', 'st[ar]t|bắt đầu', 'h[ear]t|trái tim']],
    ['/ɔːr/', ['m[or]e|nhiều hơn', 'd[oor]|cánh cửa', 'f[our]|bốn', 'w[ar]|chiến tranh', 'sh[or]t|ngắn']],
    ['/er/', ['c[are]|quan tâm', 'h[air]|tóc', 'b[ear]|con gấu', 'th[eir]|của họ', 'sh[are]|chia sẻ']],
    ['/ɪr/', ['[ear]|cái tai', 'h[ere]|ở đây', 'b[eer]|bia', 'y[ear]|năm']],
  ]),
  g('c', C, 'Chữ c', ['Trước e, i, y đọc /s/ (city, bicycle); còn lại đọc /k/ (cat, cool).', 'ci, ce trước một nguyên âm nữa thường đọc /ʃ/: social, ocean.'], [
    ['/k/', ['[c]at|con mèo', '[c]up|cái cốc', '[c]offee|cà phê', 'be[c]ome|trở thành', 'pi[c]nic|dã ngoại']],
    ['/s/', ['[c]ity|thành phố', 'ni[c]e|dễ chịu', 'pen[c]il|bút chì', 'dan[c]e|nhảy múa', '[c]enter|trung tâm']],
    ['/ʃ/', ['o[c]ean|đại dương', 'so[c]ial|thuộc xã hội', 'spe[c]ial|đặc biệt', 'deli[c]ious|ngon', 'musi[c]ian|nhạc sĩ']],
  ]),
  g('g', C, 'Chữ g', ['Trước e, i, y thường đọc /dʒ/ (page, giant), nhưng get, give, girl đọc /ɡ/.', 'gn ở cuối hoặc đầu từ: g câm (sign, foreign).', 'Từ mượn tiếng Pháp giữ /ʒ/: massage, beige.'], [
    ['/ɡ/', ['[g]o|đi', '[g]arden|khu vườn', '[g]et|lấy, nhận', '[g]irl|cô gái', 'a[g]ain|lần nữa']],
    ['/dʒ/', ['pa[g]e|trang giấy', '[g]iant|khổng lồ', 'oran[g]e|quả cam', 'en[g]ine|động cơ', '[g]ym|phòng tập']],
    ['/ʒ/', ['massa[g]e|mát xa', 'bei[g]e|màu be', 'gara[g]e|nhà để xe']],
    ['câm', ['si[g]n|biển hiệu, ký', 'forei[g]n|nước ngoài', 'desi[g]n|thiết kế']],
  ]),
  g('s', C, 'Chữ s', ['Ở đầu từ gần như luôn là /s/.', 'Giữa hai nguyên âm thường là /z/ (music, easy).', 'su đôi khi đọc /ʃ/ (sugar, sure); -sual, -sure thường đọc /ʒ/ (usual).'], [
    ['/s/', ['[s]un|mặt trời', 'bu[s]|xe buýt', '[s]ister|chị, em gái', 'ba[s]ic|cơ bản', 'per[s]on|người']],
    ['/z/', ['mu[s]ic|âm nhạc', 'bu[s]y|bận', 'no[s]e|cái mũi', 'ea[s]y|dễ', 'rea[s]on|lý do', 'vi[s]it|thăm']],
    ['/ʃ/', ['[s]ugar|đường', '[s]ure|chắc chắn', 'in[s]urance|bảo hiểm']],
    ['/ʒ/', ['u[s]ual|thông thường', 'lei[s]ure|thời gian rảnh', 'plea[s]ure|niềm vui', 'televi[s]ion|tivi']],
  ]),
  g('x', C, 'Chữ x', ['Thường đọc /ks/ (box, taxi).', 'ex- đứng trước một nguyên âm có nhấn đọc /ɡz/ (exam, exact).'], [
    ['/ks/', ['bo[x]|cái hộp', 'si[x]|sáu', 'ta[x]i|xe taxi', 'ne[x]t|tiếp theo', 'e[x]ercise|bài tập', 'mi[x]|trộn']],
    ['/ɡz/', ['e[x]am|kỳ thi', 'e[x]ample|ví dụ', 'e[x]act|chính xác', 'e[x]ist|tồn tại']],
  ]),
  g('ch', C, 'ch', ['Thường đọc /tʃ/ (chair).', 'Từ gốc Hy Lạp đọc /k/ (chemistry, stomach).', 'Từ gốc Pháp đọc /ʃ/ (chef, machine).'], [
    ['/tʃ/', ['[ch]air|cái ghế', 'lun[ch]|bữa trưa', 'tea[ch]er|giáo viên', '[ch]eap|rẻ', 'mu[ch]|nhiều']],
    ['/k/', ['s[ch]ool|trường học', '[ch]emistry|hoá học', 'stoma[ch]|dạ dày', '[Ch]ristmas|Giáng sinh', 'te[ch]nology|công nghệ']],
    ['/ʃ/', ['[ch]ef|đầu bếp', 'ma[ch]ine|máy móc', 'para[ch]ute|dù nhảy', 'bro[ch]ure|tờ rơi']],
  ]),
  g('th', C, 'th', ['Từ mang nghĩa (danh từ, động từ, số) thường đọc /θ/: think, three.', 'Từ chức năng (this, they, then) và -ther đọc /ð/: mother.', 'Vài tên riêng đọc /t/: Thomas, Thailand.'], [
    ['/θ/', ['[th]ink|nghĩ', '[th]ree|ba', 'mon[th]|tháng', 'heal[th]y|khoẻ mạnh', 'bir[th]day|sinh nhật', 'no[th]ing|không có gì']],
    ['/ð/', ['[th]is|cái này', '[th]ey|họ', 'mo[th]er|mẹ', 'wea[th]er|thời tiết', 'toge[th]er|cùng nhau']],
    ['/t/', ['[Th]omas|tên Thomas', '[Th]ailand|Thái Lan']],
  ]),
  g('gh', C, 'gh', ['Sau i và trước t: câm (night, eight).', 'Ở cuối một số từ đọc /f/ (laugh, enough).', 'Ở đầu từ đọc /ɡ/ (ghost).'], [
    ['câm', ['ni[gh]t|ban đêm', 'hi[gh]|cao', 'ei[gh]t|tám', 'dau[gh]ter|con gái', 'strai[gh]t|thẳng']],
    ['/f/', ['lau[gh]|cười', 'enou[gh]|đủ', 'cou[gh]|ho', 'rou[gh]|thô ráp']],
    ['/ɡ/', ['[gh]ost|con ma', 'spa[gh]etti|mì Ý']],
  ]),
  g('h', C, 'Chữ h', ['Đầu từ thường đọc /h/.', 'h câm trong hour, honest, honor; vì vậy viết "an hour", không viết "a hour".', 'Sau g, r, và trong wh- thường câm (ghost, rhythm, what).'], [
    ['/h/', ['[h]ouse|ngôi nhà', '[h]appy|vui', 'be[h]ind|phía sau', '[h]otel|khách sạn', '[h]ospital|bệnh viện']],
    ['câm', ['[h]our|giờ', '[h]onest|trung thực', '[h]onor|danh dự', 'r[h]ythm|nhịp điệu', 'w[h]at|cái gì']],
  ]),
  g('silent', C, 'Chữ câm', ['kn-, wr-: chữ đầu câm (know, write).', '-mb: b câm (climb). -st- trước -en, -le: t câm (listen).', 'l câm trong walk, talk, half, could.'], [
    ['câm', ['[k]now|biết', '[w]rite|viết', 'clim[b]|leo', 'lis[t]en|nghe', 'wa[l]k|đi bộ', 'i[s]land|hòn đảo']],
    ['có đọc', ['[k]ey|chìa khoá', '[w]inter|mùa đông', 'num[b]er|số', 'sis[t]er|chị, em gái', 'mi[l]k|sữa', 'per[s]on|người']],
  ]),
  g('ed', E, 'Đuôi -ed', ['Sau /t/ hoặc /d/: /ɪd/, thêm một âm tiết (wanted).', 'Sau âm vô thanh khác (p, k, f, s, sh, ch): /t/ (worked).', 'Sau nguyên âm và âm hữu thanh: /d/ (played). Xét theo âm, không theo chữ: laughed kết thúc bằng /f/.'], [
    ['/t/', ['work[ed]|đã làm việc', 'wash[ed]|đã rửa', 'stopp[ed]|đã dừng', 'laugh[ed]|đã cười', 'watch[ed]|đã xem']],
    ['/d/', ['play[ed]|đã chơi', 'open[ed]|đã mở', 'call[ed]|đã gọi', 'liv[ed]|đã sống', 'chang[ed]|đã thay đổi']],
    ['/ɪd/', ['want[ed]|đã muốn', 'need[ed]|đã cần', 'start[ed]|đã bắt đầu', 'decid[ed]|đã quyết định', 'visit[ed]|đã thăm']],
  ]),
  g('es', E, 'Đuôi -s, -es', ['Sau âm xì (s, z, sh, ch, j): /ɪz/, thêm một âm tiết (watches).', 'Sau âm vô thanh khác (p, t, k, f): /s/ (books).', 'Sau nguyên âm và âm hữu thanh: /z/ (dogs).'], [
    ['/s/', ['book[s]|những quyển sách', 'cat[s]|những con mèo', 'stop[s]|dừng', 'laugh[s]|cười', 'week[s]|những tuần']],
    ['/z/', ['dog[s]|những con chó', 'play[s]|chơi', 'room[s]|những căn phòng', 'friend[s]|những người bạn', 'know[s]|biết']],
    ['/ɪz/', ['watch[es]|những chiếc đồng hồ', 'box[es]|những cái hộp', 'bus[es]|những xe buýt', 'dish[es]|những cái đĩa', 'class[es]|những lớp học']],
  ]),
  g('tion', E, '-tion, -sion', ['-tion thường đọc /ʃən/ (nation).', '-stion đọc /tʃən/ (question).', '-sion sau nguyên âm đọc /ʒən/ (vision); sau n hoặc viết -ssion đọc /ʃən/ (mission).'], [
    ['/ʃən/', ['na[tion]|quốc gia', 'sta[tion]|nhà ga', 'discus[sion]|cuộc thảo luận', 'mis[sion]|nhiệm vụ', 'informa[tion]|thông tin']],
    ['/ʒən/', ['vi[sion]|tầm nhìn', 'televi[sion]|tivi', 'deci[sion]|quyết định', 'conclu[sion]|kết luận']],
    ['/tʃən/', ['ques[tion]|câu hỏi', 'sugges[tion]|gợi ý', 'diges[tion]|sự tiêu hoá']],
  ]),
  g('ate', E, '-ate', ['Động từ đọc /eɪt/ (create).', 'Danh từ, tính từ thường đọc /ət/ (private).', 'Cùng một chữ có thể có cả hai cách, tuỳ từ loại: to separate /eɪt/, separate rooms /ət/.'], [
    ['/eɪt/', ['cre[ate]|tạo ra', 'celebr[ate]|ăn mừng', 'decor[ate]|trang trí', 'educ[ate]|giáo dục', 'transl[ate]|dịch']],
    ['/ət/', ['chocol[ate]|sô cô la', 'clim[ate]|khí hậu', 'priv[ate]|riêng tư', 'accur[ate]|chính xác']],
  ]),
  g('ture', E, '-ture, -sure', ['-ture đọc /tʃər/ (picture), không đọc "tu-rơ".', '-sure sau nguyên âm thường đọc /ʒər/ (measure); viết -ssure đọc /ʃər/ (pressure).'], [
    ['/tʃər/', ['pic[ture]|bức tranh', 'na[ture]|thiên nhiên', 'fu[ture]|tương lai', 'cul[ture]|văn hoá', 'adven[ture]|cuộc phiêu lưu']],
    ['/ʒər/', ['mea[sure]|đo', 'plea[sure]|niềm vui', 'trea[sure]|kho báu']],
    ['/ʃər/', ['pres[sure]|áp lực']],
  ]),
  g('ice', E, '-ice', ['Trong âm tiết có nhấn: /aɪs/ (price, advice).', 'Không nhấn: /ɪs/ (office).', 'police đọc /iːs/.'], [
    ['/aɪs/', ['r[ice]|gạo, cơm', 'pr[ice]|giá', 'adv[ice]|lời khuyên', 'dev[ice]|thiết bị', 'tw[ice]|hai lần']],
    ['/ɪs/', ['off[ice]|văn phòng', 'serv[ice]|dịch vụ', 'not[ice]|thông báo', 'pract[ice]|luyện tập']],
    ['/iːs/', ['pol[ice]|cảnh sát']],
  ]),
  g('ough', E, '-ough', ['Nhóm khó đoán nhất, nên học theo từ.', '-ought luôn đọc /ɔːt/ (thought).'], [
    ['/ʌf/', ['en[ough]|đủ', 'r[ough]|thô ráp', 't[ough]|dai, khó']],
    ['/oʊ/', ['th[ough]|mặc dù', 'alth[ough]|mặc dù', 'd[ough]|bột nhào']],
    ['/ɔːt/', ['th[ought]|đã nghĩ', 'b[ought]|đã mua', 'br[ought]|đã mang']],
    ['/uː/', ['thr[ough]|xuyên qua']],
    ['/ɔːf/', ['c[ough]|ho']],
  ]),
];

const words = (...list) => list.map((s) => stressWord(s));
// Noun and verb with the same spelling: the reading voice needs "a ..." or "to ..." to pick the right one.
const pair = (noun, viN, verb, viV) => {
  const set = noun.replace(/[.']/g, '');
  return [stressWord(`${noun}|${viN} (danh từ)`, { set, tts: `${/^'?[aeiou]/.test(noun) ? 'an' : 'a'} ${set}` }), stressWord(`${verb}|${viV} (động từ)`, { set, tts: `to ${set}` })];
};
const S2 = 'Từ hai âm tiết', SL = 'Từ dài và đuôi từ', SC = 'Từ ghép và số';

const BEAT = [
  beatGroup('n2', S2, 'Danh từ, tính từ hai âm tiết', [
    'Hầu hết nhấn âm tiết đầu: TAble, HAPpy. Một thống kê trên từ điển cho thấy khoảng 94% danh từ hai âm tiết như vậy.',
    'Khi gặp danh từ lạ, đoán âm đầu là lựa chọn tốt nhất.',
  ], words("'ta.ble|cái bàn", "'win.dow|cửa sổ", "'doc.tor|bác sĩ", "'gar.den|khu vườn", "'cof.fee|cà phê", "'mu.sic|âm nhạc", "'hap.py|vui", "'bus.y|bận", "'sim.ple|đơn giản", "'yel.low|màu vàng", "'moun.tain|núi", "'prob.lem|vấn đề")),
  beatGroup('n2x', S2, 'Ngoại lệ: danh từ, tính từ nhấn âm hai', [
    'Nhiều từ mượn giữ trọng âm cuối: hoTEL, maCHINE, guiTAR.',
    'Tính từ bắt đầu bằng a- nhấn âm hai: aLONE, aSLEEP.',
  ], words("ho.'tel|khách sạn", "ma.'chine|máy móc", "gui.'tar|đàn ghi-ta", "po.'lice|cảnh sát", "ad.'vice|lời khuyên", "mis.'take|lỗi", "e.'vent|sự kiện", "a.'lone|một mình", "a.'sleep|đang ngủ", "a.'fraid|sợ", "a.'live|còn sống", "po.'lite|lịch sự")),
  beatGroup('v2', S2, 'Động từ hai âm tiết', [
    'Đa số nhấn âm hai: beGIN, deCIDE (khoảng 69% theo cùng thống kê), nhất là khi âm đầu là tiền tố như be-, de-, re-, for-.',
  ], words("be.'gin|bắt đầu", "de.'cide|quyết định", "a.'gree|đồng ý", "re.'lax|thư giãn", "for.'get|quên", "ar.'rive|đến nơi", "in.'vite|mời", "pre.'fer|thích hơn", "ex.'plain|giải thích", "be.'lieve|tin", "re.'peat|lặp lại", "for.'give|tha thứ")),
  beatGroup('v2x', S2, 'Động từ nhấn âm đầu', [
    'Khi âm tiết sau yếu (-en, -er, -ish, -ow, -y, -it, -el), động từ nhấn âm đầu: LISten, FINish, FOLlow.',
  ], words("'lis.ten|nghe", "'an.swer|trả lời", "'fin.ish|kết thúc", "'fol.low|đi theo", "'stud.y|học", "'vis.it|thăm", "'trav.el|đi du lịch", "'of.fer|đề nghị", "'hap.pen|xảy ra", "'car.ry|mang", "'o.pen|mở", "'or.der|gọi món, đặt hàng")),
  beatGroup('nv', S2, 'Cùng chữ: danh từ và động từ', [
    'Nhiều cặp viết giống nhau: danh từ nhấn âm đầu, động từ nhấn âm hai. A REcord, to reCORD.',
    'Không phải cặp nào cũng vậy: answer, visit, travel nhấn âm đầu ở cả hai từ loại.',
  ], [
    ...pair("'rec.ord", 'bản ghi', "re.'cord", 'ghi lại'), ...pair("'pres.ent", 'món quà', "pre.'sent", 'trình bày'),
    ...pair("'ob.ject", 'vật thể', "ob.'ject", 'phản đối'), ...pair("'con.tract", 'hợp đồng', "con.'tract", 'co lại'),
    ...pair("'per.mit", 'giấy phép', "per.'mit", 'cho phép'), ...pair("'im.port", 'hàng nhập khẩu', "im.'port", 'nhập khẩu'),
  ]),
  beatGroup('comp', SC, 'Danh từ ghép', [
    'Danh từ ghép nhấn phần đầu: HOMEwork, AIRport, dù viết liền hay rời (BUS stop).',
    'Nhờ vậy phân biệt được a GREENhouse (nhà kính) với a green HOUSE (ngôi nhà màu xanh).',
  ], words("'home.work|bài tập về nhà", "'air.port|sân bay", "'foot.ball|bóng đá", "'bed.room|phòng ngủ", "'key.board|bàn phím", "'soft.ware|phần mềm", "'tooth.brush|bàn chải đánh răng", "'note.book|quyển vở", "'news.pa.per|tờ báo", "'sun.glass.es|kính râm", "'ba.by.sit.ter|người trông trẻ", "'hair.cut|cắt tóc")),
  beatGroup('teen', SC, 'Số -teen và -ty', [
    '-teen nhấn âm cuối khi đọc riêng (thirTEEN); -ty nhấn âm đầu (THIRty). Đây là cách chắc nhất để người nghe không lẫn 13 với 30.',
    'Khi có danh từ theo ngay sau, trọng âm của -teen thường lùi lên đầu: THIRteen BOOKS. Lúc đó hãy đọc rõ /iːn/ ở cuối.',
  ], words("thir.'teen|13", "'thir.ty|30", "four.'teen|14", "'for.ty|40", "fif.'teen|15", "'fif.ty|50", "six.'teen|16", "'six.ty|60", "eight.'een|18", "'eight.y|80", "nine.'teen|19", "'nine.ty|90")),
  beatGroup('pre', SL, 'Nhấn ngay trước đuôi', [
    'Các đuôi -tion, -sion, -ic, -ical, -ity, -ian, -ial, -ious kéo trọng âm về âm tiết ngay trước nó: eduCAtion, elecTRICity.',
  ], words("ed.u.'ca.tion|giáo dục", "in.for.'ma.tion|thông tin", "dis.'cus.sion|cuộc thảo luận", "fan.'tas.tic|tuyệt vời", "e.'lec.tric|thuộc về điện", "a.'bil.i.ty|khả năng", "ac.'tiv.i.ty|hoạt động", "mu.'si.cian|nhạc sĩ", "of.'fi.cial|chính thức", "de.'li.cious|ngon", "e.co.'nom.ic|thuộc về kinh tế", "con.'di.tion|điều kiện")),
  beatGroup('ante', SL, 'Nhấn âm thứ ba từ cuối', [
    'Từ có đuôi -graphy, -logy, -cracy, -phy: đếm ngược ba âm tiết từ cuối, như phoTOgraphy, biOlogy.',
    'Động từ từ ba âm tiết có đuôi -ate cũng vậy: CELebrate, comMUnicate.',
  ], words("bi.'ol.o.gy|sinh học", "ge.'og.ra.phy|địa lý", "tech.'nol.o.gy|công nghệ", "de.'moc.ra.cy|nền dân chủ", "psy.'chol.o.gy|tâm lý học", "phi.'los.o.phy|triết học", "'cel.e.brate|ăn mừng", "'dec.o.rate|trang trí", "'ed.u.cate|giáo dục", "com.'mu.ni.cate|giao tiếp", "co.'op.er.ate|hợp tác", "'con.cen.trate|tập trung")),
  beatGroup('self', SL, 'Đuôi tự mang trọng âm', [
    'Các đuôi -ee, -eer, -ese, -ette, -ique, -oon nhận luôn trọng âm: engiNEER, JapaNESE, uNIQUE.',
    'Ngoại lệ hay gặp: COFfee, comMITtee.',
  ], words("en.gi.'neer|kỹ sư", "vol.un.'teer|tình nguyện viên", "ca.'reer|sự nghiệp", "Jap.a.'nese|người Nhật, tiếng Nhật", "Chi.'nese|người Trung Quốc, tiếng Trung", "cig.a.'rette|điếu thuốc", "u.'nique|độc nhất", "tech.'nique|kỹ thuật", "bal.'loon|bóng bay", "af.ter.'noon|buổi chiều", "train.'ee|thực tập sinh", "guar.an.'tee|bảo đảm")),
  beatGroup('neut', SL, 'Tiền tố, hậu tố không đổi trọng âm', [
    'Thêm -ness, -ment, -ful, -less, -ly, -er, -ing, un-, re-, dis- thì trọng âm của từ gốc giữ nguyên: HAPpy, unHAPpy, unHAPpiness.',
  ], words("'hap.pi.ness|hạnh phúc", "un.'hap.py|không vui", "de.'vel.op.ment|sự phát triển", "a.'gree.ment|thoả thuận", "'beau.ti.ful|đẹp", "'care.less|bất cẩn", "'teach.er|giáo viên", "be.'gin.ner|người mới học", "'quick.ly|nhanh chóng", "re.'mem.ber.ing|đang nhớ", "'man.ag.er|quản lý", "im.'por.tant.ly|một cách quan trọng")),
  beatGroup('fam', SL, 'Một gốc từ, nhiều chỗ nhấn', [
    'Đuôi đổi thì trọng âm có thể dời: PHOtograph, phoTOgraphy, photoGRAPHic. Nguyên âm cũng đổi theo: âm tiết mất nhấn thành /ə/.',
  ], words("'pho.to.graph|bức ảnh", "pho.'tog.ra.phy|nhiếp ảnh", "pho.to.'graph.ic|thuộc về nhiếp ảnh", "'pol.i.tics|chính trị", "po.'lit.i.cal|thuộc về chính trị", "pol.i.'ti.cian|chính trị gia", "'na.tion|quốc gia", "na.tion.'al.i.ty|quốc tịch", "e.'con.o.my|nền kinh tế", "e.lec.'tric.i.ty|điện", "'his.to.ry|lịch sử", "his.'tor.i.cal|thuộc về lịch sử")),
  beatGroup('w3', SL, 'Từ ba âm tiết nên thuộc', [
    'Nhiều danh từ ba âm tiết nhấn âm đầu (HOSpital, ANimal), nhưng không ít từ thông dụng nhấn âm hai: comPUter, toMORrow. Học luôn trọng âm khi học từ.',
  ], words("'hos.pi.tal|bệnh viện", "'an.i.mal|động vật", "'el.e.phant|con voi", "'hol.i.day|kỳ nghỉ", "com.'pu.ter|máy tính", "to.'mor.row|ngày mai", "ba.'nan.a|quả chuối", "Oc.'to.ber|tháng Mười", "re.'mem.ber|nhớ", "ex.'pen.sive|đắt", "un.der.'stand|hiểu", "con.'tin.ue|tiếp tục")),
];

export const EN_LAB = {
  sound: { title: 'Phòng âm', lead: 'Một chữ, nhiều cách đọc. Xem quy tắc, nghe ví dụ, rồi chọn từ đọc khác.', groups: SOUND },
  beat: { title: 'Phòng trọng âm', lead: 'Từ này nhấn âm tiết nào? Học theo quy tắc để đoán được cả từ mới.', groups: BEAT },
};
