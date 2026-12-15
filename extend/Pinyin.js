/**
 * 唯一CMS (WeiyiCMS) 汉字转拼音工具 (对应 frphp/extend/pinyin.php)
 */
const PINYIN_MAP = {
  '公': 'gong', '司': 'si', '产': 'chan', '品': 'pin', '新': 'xin', '闻': 'wen',
  '关': 'guan', '于': 'yu', '我': 'wo', '们': 'men', '联': 'lian', '系': 'xi',
  '常': 'chang', '见': 'jian', '问': 'wen', '题': 'ti', '免': 'mian', '费': 'fei',
  '模': 'mo', '板': 'ban', '商': 'shang', '业': 'ye', '站': 'zhan', '内': 'nei',
  '行': 'hang', '技': 'ji', '术': 'shu', '支': 'zhi', '持': 'chi', '隐': 'yin',
  '私': 'si', '协': 'xie', '议': 'yi', '广': 'guang', '告': 'gao', '合': 'he',
  '作': 'zuo', '唯': 'wei', '一': 'yi', '极': 'ji', '致': 'zhi', '首': 'shou',
  '页': 'ye', '文': 'wen', '章': 'zhang', '动': 'dong', '态': 'tai', '案': 'an',
  '例': 'li', '服': 'fu', '务': 'wu', '下': 'xia', '载': 'zai', '帮': 'bang',
  '助': 'zhu', '中': 'zhong', '心': 'xin', '博': 'bo', '客': 'ke', '社': 'she',
  '区': 'qu', '会': 'hui', '员': 'yuan', '商': 'shang', '城': 'cheng'
};

function pinyin(str, isFirst = false) {
  const s = String(str || '').trim();
  if (!s) return '';
  let out = '';
  for (const ch of s) {
    if (/[a-zA-Z0-9_-]/.test(ch)) {
      out += ch.toLowerCase();
    } else if (PINYIN_MAP[ch]) {
      out += isFirst ? PINYIN_MAP[ch][0] : PINYIN_MAP[ch];
    } else if (/[\u4e00-\u9fa5]/.test(ch)) {
      // Unicode 编码哈希兜底，保证任意生僻中文也能生成稳定合法的 URL 标识
      const code = ch.charCodeAt(0).toString(36);
      out += isFirst ? code[0] : code;
    }
  }
  return out || 'col' + Date.now().toString(36).slice(-4);
}

pinyin.getPinyin = pinyin;
module.exports = pinyin;
