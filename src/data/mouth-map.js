// Which mouth diagram (src/ui/mouth.js) goes with which sound drill, by item id.

const set = (shape, ...texts) => texts.map((t) => [`L:${t}`, shape]);

export const MOUTH_OF = {
  ja: Object.fromEntries([
    ...set('backSpread', 'う'),
    ...set('palatal', 'さしすせそ', 'しゃしゅしょ', 'ひゃひゅひょ', '知る', '好き'),
    ...set('alveolar', 'たちつてと', '月', '通信', '散る'),
    ...set('lipsNarrow', 'はひふへほ', '富士山'),
    ...set('tap', 'らりるれろ', 'りゃりゅりょ', '来年', '料理'),
    ...set('velar', 'わをん'),
  ]),
  zh: Object.fromEntries([
    ...set('roundFront', '语', '女', '绿', '鱼', '去', '学', '句', '远'),
    ...set('backSpread', '鹅', '喝'),
    ...set('retroflex', '猪', '出', '日', '热', '二', '十', '知', '吃', '山', '少', '知道', '日本'),
    ...set('palatal', '见', '欠', '西', '鸡', '七', '小'),
    ...set('alveolar', '在', '菜', '四', '资', '词', '三', '自己'),
    ...set('velar', '科', '京', '明', '仍'),
  ]),
  en: Object.fromEntries([
    ...set('bunched', 'R', 'bird', 'car', 'more', 'right', 'correct', 'try', 'dream'),
    ...set('dental', 'think', 'three', 'they', 'throw'),
    ...set('alveolar', 'ten', 'light', 'collect', 'sink', 'tree', 'day', 'see'),
    ...set('palatal', 'she', 'chair', 'job', 'vision', 'yes'),
    ...set('lipTeeth', 'vest'),
    ...set('roundBack', 'west', 'quick', 'fool', 'pool'),
    ...set('velar', 'sing', 'key'),
    ...set('openFront', 'cat', 'bad', 'man'),
  ]),
};
