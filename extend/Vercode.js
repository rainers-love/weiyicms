/**
 * 唯一CMS (WeiyiCMS) 图形验证码生成器 (Vercode)
 * 生成轻量 SVG 图形验证码，无需外部 C++ 图像库依赖，100% 跨平台兼容
 */
const crypto = require('crypto');

class Vercode {
  static generate(options = 4) {
    const opts = typeof options === 'number' ? { length: options } : (options || {});
    const length = Number(opts.length) || 4;
    const width = Number(opts.width) || 120;
    const height = Number(opts.height) || 45;

    const chars = '23456789abcdefghjkmnpqrstuvwxyz';
    let code = '';
    for (let i = 0; i < length; i++) {
      const idx = crypto.randomInt(0, chars.length);
      code += chars[idx];
    }
    let lines = '';
    for (let i = 0; i < 5; i++) {
      const x1 = crypto.randomInt(0, width);
      const y1 = crypto.randomInt(0, height);
      const x2 = crypto.randomInt(0, width);
      const y2 = crypto.randomInt(0, height);
      const color = `rgb(${crypto.randomInt(120, 200)},${crypto.randomInt(120, 200)},${crypto.randomInt(120, 200)})`;
      lines += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="1.2"/>`;
    }

    let texts = '';
    for (let i = 0; i < code.length; i++) {
      const x = 16 + i * 22;
      const y = crypto.randomInt(25, 32);
      const rot = crypto.randomInt(-18, 18);
      const color = `rgb(${crypto.randomInt(20, 130)},${crypto.randomInt(20, 130)},${crypto.randomInt(20, 130)})`;
      texts += `<text x="${x}" y="${y}" fill="${color}" font-size="22" font-family="Arial,sans-serif" font-weight="bold" transform="rotate(${rot},${x},${y})">${code[i]}</text>`;
    }

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <rect width="100%" height="100%" fill="#f4f6f9"/>
      ${lines}
      ${texts}
    </svg>`;

    return {
      code: code.toLowerCase(),
      svg
    };
  }
}

module.exports = Vercode;
