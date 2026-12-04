// Mini-stories for listen-and-answer practice (the TPRS / Effortless English routine): a short
// story, its new words, many easy questions answered aloud, then the same story from another point
// of view (another tense or person). `key` is the part of the answer that must be heard.
// Stories made later with Claude follow the same shape and are kept in the progress store.

const L = (t, vi) => ({ t, vi });
const W = (w, vi, r = '') => ({ w, r, vi });
const Q = (q, a, key) => ({ q, a, key });

export const STORIES = {
  en: [
    {
      id: 'cat', title: 'The cat in the meeting', vi: 'Con mèo trong cuộc họp',
      lines: [
        L('Ken works at a small company in Tokyo.', 'Ken làm việc ở một công ty nhỏ tại Tokyo.'),
        L('Every morning, he drinks three cups of coffee.', 'Mỗi sáng anh uống ba cốc cà phê.'),
        L('One day, his cat walks into an online meeting.', 'Một hôm, con mèo của anh bước vào một cuộc họp trực tuyến.'),
        L('The cat sits on the keyboard and sends a message to the boss.', 'Con mèo ngồi lên bàn phím và gửi một tin nhắn cho sếp.'),
        L('The message says, "I want more fish."', 'Tin nhắn viết: "Tôi muốn thêm cá."'),
        L('The boss laughs and buys fish for the whole team.', 'Sếp bật cười và mua cá cho cả nhóm.'),
      ],
      words: [W('company', 'công ty'), W('every morning', 'mỗi sáng'), W('cup', 'cốc'), W('walk into', 'bước vào'), W('keyboard', 'bàn phím'), W('send a message', 'gửi tin nhắn'), W('boss', 'sếp'), W('laugh', 'cười'), W('the whole team', 'cả nhóm')],
      qa: [
        Q('Where does Ken work?', 'He works at a small company in Tokyo.', 'Tokyo'),
        Q('Does Ken work at a big company?', 'No, he works at a small company.', 'small'),
        Q('What does he drink every morning?', 'He drinks three cups of coffee.', 'coffee'),
        Q('How many cups of coffee does he drink?', 'He drinks three cups.', 'three'),
        Q('Who walks into the meeting?', 'His cat walks into the meeting.', 'cat'),
        Q('Where does the cat sit?', 'The cat sits on the keyboard.', 'keyboard'),
        Q('What does the cat want?', 'The cat wants more fish.', 'fish'),
        Q('Does the boss get angry?', 'No, the boss laughs.', 'laughs'),
        Q('What does the boss buy?', 'The boss buys fish for the whole team.', 'fish'),
      ],
      pov: { label: 'Kể lại ở thì quá khứ', lines: ['Last year, Ken worked at a small company in Tokyo.', 'Every morning, he drank three cups of coffee.', 'One day, his cat walked into an online meeting.', 'The cat sat on the keyboard and sent a message to the boss.', 'The message said, "I want more fish."', 'The boss laughed and bought fish for the whole team.'] },
    },
    {
      id: 'umbrella', title: 'Two umbrellas', vi: 'Hai cái ô',
      lines: [
        L('Mai is always late for work.', 'Mai lúc nào cũng đi làm muộn.'),
        L('Today it is raining, and she has no umbrella.', 'Hôm nay trời mưa, và cô không có ô.'),
        L('She runs to the station and takes the wrong train.', 'Cô chạy tới ga và lên nhầm tàu.'),
        L('On the train, she meets her new manager.', 'Trên tàu, cô gặp người quản lý mới.'),
        L('He is late too, and he has two umbrellas.', 'Anh ấy cũng muộn, và anh có hai cái ô.'),
        L('They arrive together, and nobody is angry.', 'Họ đến nơi cùng nhau, và không ai giận cả.'),
      ],
      words: [W('late', 'muộn'), W('umbrella', 'cái ô'), W('station', 'nhà ga'), W('the wrong train', 'nhầm tàu'), W('manager', 'quản lý'), W('arrive', 'đến nơi'), W('nobody', 'không ai'), W('angry', 'giận')],
      qa: [
        Q('Is Mai early for work?', 'No, she is always late.', 'late'),
        Q('What is the weather like today?', 'It is raining.', 'raining'),
        Q('Does she have an umbrella?', 'No, she has no umbrella.', 'no umbrella'),
        Q('Where does she run?', 'She runs to the station.', 'station'),
        Q('Does she take the right train?', 'No, she takes the wrong train.', 'wrong'),
        Q('Who does she meet on the train?', 'She meets her new manager.', 'manager'),
        Q('How many umbrellas does he have?', 'He has two umbrellas.', 'two'),
        Q('Is anybody angry?', 'No, nobody is angry.', 'nobody'),
      ],
      pov: { label: 'Kể lại ở thì tương lai', lines: ['Tomorrow, Mai will be late for work again.', 'It will rain, and she will have no umbrella.', 'She will run to the station and take the wrong train.', 'On the train, she will meet her new manager.', 'He will be late too, and he will have two umbrellas.', 'They will arrive together, and nobody will be angry.'] },
    },
  ],
  ja: [
    {
      id: 'cat', title: '会議に来た猫', vi: 'Con mèo trong cuộc họp',
      lines: [
        L('健さんは東京の小さい会社で働いています。', 'Anh Ken làm việc ở một công ty nhỏ tại Tokyo.'),
        L('毎朝、コーヒーを三杯飲みます。', 'Mỗi sáng anh uống ba cốc cà phê.'),
        L('ある日、健さんの猫がオンライン会議に入ってきました。', 'Một hôm, con mèo của anh Ken bước vào cuộc họp trực tuyến.'),
        L('猫はキーボードの上に座って、部長にメッセージを送りました。', 'Con mèo ngồi lên bàn phím và gửi tin nhắn cho trưởng phòng.'),
        L('メッセージには「もっと魚がほしい」と書いてありました。', 'Trong tin nhắn viết: "Tôi muốn thêm cá."'),
        L('部長は笑って、チームのみんなに魚を買いました。', 'Trưởng phòng bật cười và mua cá cho cả nhóm.'),
      ],
      words: [W('会社', 'công ty', 'かいしゃ'), W('働く', 'làm việc', 'はたらく'), W('毎朝', 'mỗi sáng', 'まいあさ'), W('三杯', 'ba cốc', 'さんばい'), W('会議', 'cuộc họp', 'かいぎ'), W('座る', 'ngồi', 'すわる'), W('部長', 'trưởng phòng', 'ぶちょう'), W('送る', 'gửi', 'おくる'), W('笑う', 'cười', 'わらう')],
      qa: [
        Q('健さんはどこで働いていますか。', '東京の小さい会社で働いています。', '東京'),
        Q('健さんの会社は大きいですか。', 'いいえ、小さいです。', '小さい'),
        Q('毎朝、何を飲みますか。', 'コーヒーを飲みます。', 'コーヒー'),
        Q('コーヒーを何杯飲みますか。', '三杯飲みます。', '三杯'),
        Q('誰が会議に入ってきましたか。', '健さんの猫が入ってきました。', '猫'),
        Q('猫はどこに座りましたか。', 'キーボードの上に座りました。', 'キーボード'),
        Q('猫は何がほしいですか。', '魚がほしいです。', '魚'),
        Q('部長は怒りましたか。', 'いいえ、笑いました。', '笑いました'),
        Q('部長は何を買いましたか。', '魚を買いました。', '魚'),
      ],
      pov: { label: 'Kể lại ở ngôi thứ nhất (私)', lines: ['私は東京の小さい会社で働いています。', '毎朝、コーヒーを三杯飲みます。', 'ある日、私の猫がオンライン会議に入ってきました。', '猫はキーボードの上に座って、部長にメッセージを送りました。', 'メッセージには「もっと魚がほしい」と書いてありました。', '部長は笑って、チームのみんなに魚を買ってくれました。'] },
    },
    {
      id: 'umbrella', title: '二本の傘', vi: 'Hai cái ô',
      lines: [
        L('マイさんはいつも会社に遅れます。', 'Chị Mai lúc nào cũng đến công ty muộn.'),
        L('今日は雨ですが、傘がありません。', 'Hôm nay trời mưa nhưng chị không có ô.'),
        L('駅まで走って、違う電車に乗りました。', 'Chị chạy tới ga rồi lên nhầm tàu.'),
        L('電車の中で、新しい課長に会いました。', 'Trên tàu, chị gặp trưởng nhóm mới.'),
        L('課長も遅れていて、傘を二本持っていました。', 'Trưởng nhóm cũng đang muộn, và mang theo hai cái ô.'),
        L('二人は一緒に会社に着きましたが、誰も怒りませんでした。', 'Hai người cùng đến công ty, nhưng không ai giận cả.'),
      ],
      words: [W('いつも', 'luôn luôn'), W('遅れる', 'muộn', 'おくれる'), W('傘', 'cái ô', 'かさ'), W('駅', 'nhà ga', 'えき'), W('違う', 'khác, nhầm', 'ちがう'), W('電車', 'tàu điện', 'でんしゃ'), W('課長', 'trưởng nhóm', 'かちょう'), W('二本', 'hai cái (vật dài)', 'にほん'), W('着く', 'đến nơi', 'つく')],
      qa: [
        Q('マイさんは早く会社に来ますか。', 'いいえ、いつも遅れます。', '遅れます'),
        Q('今日の天気はどうですか。', '雨です。', '雨'),
        Q('マイさんは傘がありますか。', 'いいえ、ありません。', 'ありません'),
        Q('どこまで走りましたか。', '駅まで走りました。', '駅'),
        Q('正しい電車に乗りましたか。', 'いいえ、違う電車に乗りました。', '違う'),
        Q('電車の中で誰に会いましたか。', '新しい課長に会いました。', '課長'),
        Q('課長は傘を何本持っていましたか。', '二本持っていました。', '二本'),
        Q('誰か怒りましたか。', 'いいえ、誰も怒りませんでした。', '怒りません'),
      ],
      pov: { label: 'Kể lại chuyện ngày mai (でしょう)', lines: ['明日もマイさんは会社に遅れるでしょう。', '明日は雨ですが、傘がありません。', '駅まで走って、違う電車に乗るでしょう。', '電車の中で、新しい課長に会うでしょう。', '課長も遅れていて、傘を二本持っているでしょう。', '二人は一緒に会社に着きますが、誰も怒らないでしょう。'] },
    },
  ],
  zh: [
    {
      id: 'cat', title: '开会的猫', vi: 'Con mèo trong cuộc họp',
      lines: [
        L('小明在东京的一家小公司工作。', 'Tiểu Minh làm việc ở một công ty nhỏ tại Tokyo.'),
        L('他每天早上喝三杯咖啡。', 'Mỗi sáng anh uống ba cốc cà phê.'),
        L('有一天，他的猫走进了线上会议。', 'Một hôm, con mèo của anh bước vào cuộc họp trực tuyến.'),
        L('猫坐在键盘上，给老板发了一条消息。', 'Con mèo ngồi lên bàn phím và gửi cho sếp một tin nhắn.'),
        L('消息上写着："我要更多的鱼。"', 'Tin nhắn viết: "Tôi muốn thêm cá."'),
        L('老板笑了，给大家都买了鱼。', 'Sếp bật cười và mua cá cho mọi người.'),
      ],
      words: [W('公司', 'công ty', 'gōngsī'), W('每天早上', 'mỗi sáng', 'měi tiān zǎoshang'), W('杯', 'cốc', 'bēi'), W('会议', 'cuộc họp', 'huìyì'), W('键盘', 'bàn phím', 'jiànpán'), W('老板', 'sếp', 'lǎobǎn'), W('消息', 'tin nhắn', 'xiāoxi'), W('笑', 'cười', 'xiào'), W('大家', 'mọi người', 'dàjiā')],
      qa: [
        Q('小明在哪里工作？', '他在东京的一家小公司工作。', '东京'),
        Q('他的公司大吗？', '不大，是一家小公司。', '小公司'),
        Q('他每天早上喝什么？', '他喝咖啡。', '咖啡'),
        Q('他喝几杯咖啡？', '他喝三杯。', '三杯'),
        Q('谁走进了会议？', '他的猫走进了会议。', '猫'),
        Q('猫坐在哪里？', '猫坐在键盘上。', '键盘'),
        Q('猫要什么？', '猫要更多的鱼。', '鱼'),
        Q('老板生气了吗？', '没有，老板笑了。', '笑了'),
        Q('老板买了什么？', '老板买了鱼。', '鱼'),
      ],
      pov: { label: 'Kể lại ở ngôi thứ nhất (我)', lines: ['我在东京的一家小公司工作。', '我每天早上喝三杯咖啡。', '有一天，我的猫走进了线上会议。', '猫坐在键盘上，给老板发了一条消息。', '消息上写着："我要更多的鱼。"', '老板笑了，给大家都买了鱼。'] },
    },
    {
      id: 'umbrella', title: '两把伞', vi: 'Hai cái ô',
      lines: [
        L('小梅上班总是迟到。', 'Tiểu Mai đi làm lúc nào cũng muộn.'),
        L('今天下雨，她没有伞。', 'Hôm nay trời mưa, cô không có ô.'),
        L('她跑到车站，坐错了车。', 'Cô chạy tới ga và lên nhầm tàu.'),
        L('在车上，她遇到了新来的经理。', 'Trên tàu, cô gặp người quản lý mới đến.'),
        L('经理也迟到了，他带了两把伞。', 'Quản lý cũng muộn, và anh mang theo hai cái ô.'),
        L('他们一起到了公司，谁也没有生气。', 'Họ cùng đến công ty, không ai giận cả.'),
      ],
      words: [W('上班', 'đi làm', 'shàngbān'), W('总是', 'luôn luôn', 'zǒngshì'), W('迟到', 'đến muộn', 'chídào'), W('伞', 'cái ô', 'sǎn'), W('车站', 'nhà ga', 'chēzhàn'), W('坐错', 'đi nhầm (xe)', 'zuò cuò'), W('遇到', 'gặp', 'yùdào'), W('经理', 'quản lý', 'jīnglǐ'), W('两把', 'hai cái (vật có cán)', 'liǎng bǎ'), W('生气', 'giận', 'shēngqì')],
      qa: [
        Q('小梅上班早吗？', '不早，她总是迟到。', '迟到'),
        Q('今天天气怎么样？', '今天下雨。', '下雨'),
        Q('她有伞吗？', '她没有伞。', '没有'),
        Q('她跑到哪里？', '她跑到车站。', '车站'),
        Q('她坐对车了吗？', '没有，她坐错了车。', '坐错'),
        Q('她在车上遇到了谁？', '她遇到了新来的经理。', '经理'),
        Q('经理带了几把伞？', '他带了两把伞。', '两把'),
        Q('有人生气吗？', '没有，谁也没有生气。', '没有'),
      ],
      pov: { label: 'Kể lại chuyện ngày mai (会)', lines: ['明天小梅上班又会迟到。', '明天会下雨，她没有伞。', '她会跑到车站，坐错车。', '在车上，她会遇到新来的经理。', '经理也会迟到，他会带两把伞。', '他们会一起到公司，谁也不会生气。'] },
    },
  ],
};

// A story from elsewhere (Claude): true when it has the shape the screen needs.
export function validStory(s) {
  const str = (x) => typeof x === 'string' && x.trim().length > 0;
  return !!s && str(s.title) && Array.isArray(s.lines) && s.lines.length >= 3 && s.lines.every((l) => str(l?.t) && str(l?.vi))
    && Array.isArray(s.words) && s.words.every((w) => str(w?.w) && str(w?.vi))
    && Array.isArray(s.qa) && s.qa.length >= 3 && s.qa.every((q) => str(q?.q) && str(q?.a) && str(q?.key) && q.a.includes(q.key))
    && !!s.pov && str(s.pov.label) && Array.isArray(s.pov.lines) && s.pov.lines.length >= 3 && s.pov.lines.every(str);
}
