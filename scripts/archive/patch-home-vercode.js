const fs = require('fs');

// Patch interactive.js
let inter = fs.readFileSync('./app/home/controllers/interactive.js', 'utf8');

// 1. routes for vercode
inter = inter.replace(
  `  router.all(['/common/vercode', '/common/vercode.html', '/login/vercode'], (req, res) => {\n    const codeName = req.query.name || req.query.code_name || 'frcode';\n    const { code, svg } = Vercode.generate({ width: 100, height: 38, length: 4 });\n    req.session[codeName] = code.toLowerCase();\n    req.session.frcode = code.toLowerCase();\n    res.setHeader('Content-Type', 'image/svg+xml');\n    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');\n    return res.send(svg);\n  });`,
  `  router.all([\n    '/common/vercode',\n    '/common/vercode.html',\n    '/common/vercode/name/:name',\n    '/common/vercode/:name',\n    '/login/vercode'\n  ], (req, res) => {\n    const codeName = req.params.name || req.query.name || req.query.code_name || 'frcode';\n    const { code, svg } = Vercode.generate({ width: 100, height: 38, length: 4 });\n    const c = code.toLowerCase();\n    req.session[codeName] = c;\n    req.session.frcode = c;\n    req.session.message_vercode = c;\n    req.session.login_vercode = c;\n    req.session.reg_vercode = c;\n    res.setHeader('Content-Type', 'image/svg+xml');\n    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');\n    return res.send(svg);\n  });`
);

// 2. message vercode check
inter = inter.replace(
  `      const vercode = ctrl.frparam('vercode', 1, '').toLowerCase();\n      if (Number(webconf.ismsgcode) === 1 && vercode !== ctrl.session.frcode) {\n        return ctrl.Error(funcs.JZLANG('验证码错误！'));\n      }`,
  `      const vercode = ctrl.frparam('vercode', 1, '').toLowerCase();\n      const needMsgCode = Number(webconf.ismsgcode) === 1 || Number(webconf.messageyzm) === 1;\n      if (needMsgCode) {\n        const validCodes = [ctrl.session.frcode, ctrl.session.message_vercode].filter(Boolean);\n        if (!vercode || !validCodes.includes(vercode)) {\n          return ctrl.Error(funcs.JZLANG('验证码错误！'));\n        }\n      }`
);

fs.writeFileSync('./app/home/controllers/interactive.js', inter, 'utf8');
console.log('interactive.js patched');

// Patch login.js
let login = fs.readFileSync('./app/home/controllers/login.js', 'utf8');

login = login.replace(
  `        if (Number(webconf.islogincode) === 1 && vercode !== ctrl.session.frcode) {\n          return ctrl.Error(funcs.JZLANG('验证码错误！'));\n        }`,
  `        const needLoginCode = Number(webconf.islogincode) === 1 || Number(webconf.closehomevercode) !== 1;\n        if (needLoginCode) {\n          const validCodes = [ctrl.session.frcode, ctrl.session.login_vercode].filter(Boolean);\n          if (!vercode || !validCodes.includes(vercode)) {\n            return ctrl.Error(funcs.JZLANG('验证码错误！'));\n          }\n        }`
);

login = login.replace(
  `        if (Number(webconf.isregistercode) === 1 && vercode !== ctrl.session.frcode) {\n          return ctrl.Error(funcs.JZLANG('验证码错误！'));\n        }`,
  `        const needRegCode = Number(webconf.isregistercode) === 1 || Number(webconf.closehomevercode) !== 1;\n        if (needRegCode) {\n          const validCodes = [ctrl.session.frcode, ctrl.session.reg_vercode].filter(Boolean);\n          if (!vercode || !validCodes.includes(vercode)) {\n            return ctrl.Error(funcs.JZLANG('验证码错误！'));\n          }\n        }`
);

fs.writeFileSync('./app/home/controllers/login.js', login, 'utf8');
console.log('login.js patched');
