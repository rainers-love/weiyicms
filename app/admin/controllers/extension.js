/**
 * ExtensionController 模板管理与微信公众号
 */
const fs = require('fs');
const path = require('path');
const config = require('../../../conf/config');
const { M } = require('../../../core/db');
const funcs = require('../../../conf/functions');

async function handle(req, res, { ctrl, controller, action }) {
  await ctrl.initCommonVars();

  if (controller === 'Template') {
    ctrl.assign({ lists: [{ name: 'cms', title: '默认响应式企业模板 (cms)', author: 'WeiyiCMS', version: '2.0' }], sum: 1 });
    return ctrl.display('template-list');
  }

  if (controller === 'Wechat') {
    const act = (action || 'wxcaidan').toLowerCase();
    const webconf = funcs.webConfSync();
    const hasWechatCreds = Boolean(webconf.wx_login_appid && webconf.wx_login_appsecret);
    const menuFile = path.join(config.paths.cache, 'data', 'wechat_menu.json');

    // 1. 公众号自定义菜单 (Wechat/wxcaidan)
    if (act === 'wxcaidan' || act === 'caidan') {
      if (ctrl.frparam('go') == 1 || req.method === 'POST') {
        const caidan_name = ctrl.frparam('caidan_name', 2) || [];
        const caidan_type = ctrl.frparam('caidan_type', 2) || [];
        const caidan_key = ctrl.frparam('caidan_key', 2) || [];
        const caidan_url = ctrl.frparam('caidan_url', 2) || [];
        const caidan_media_id = ctrl.frparam('caidan_media_id', 2) || [];
        const caidan_sort = ctrl.frparam('caidan_sort', 2) || [];

        const menuData = { button: [] };
        const buttonIndexes = Object.keys(caidan_name).map(k => parseInt(k, 10)).sort((a, b) => (parseInt(caidan_sort[a] || 0, 10) - parseInt(caidan_sort[b] || 0, 10)));

        for (let i = 0; i < buttonIndexes.length; i++) {
          const k = buttonIndexes[i];
          const name = caidan_name[k];
          if (!name) continue;
          const type = caidan_type[k] || 'view';
          const btn = { name, type, sort: i + 1 };
          if (type === 'miniprogram') {
            btn.appid = caidan_key[k] || '';
            btn.pagepath = caidan_url[k] || '';
            btn.url = 'https://mp.weixin.qq.com/';
          } else {
            if (caidan_key[k]) btn.key = caidan_key[k];
            if (caidan_url[k]) btn.url = caidan_url[k];
            if (caidan_media_id[k]) btn.media_id = caidan_media_id[k];
          }

          const subNameKey = 'caidan_name_' + (k + 1);
          const sub_names = ctrl.frparam(subNameKey, 2);
          if (sub_names && typeof sub_names === 'object') {
            const sub_types = ctrl.frparam('caidan_type_' + (k + 1), 2) || [];
            const sub_keys = ctrl.frparam('caidan_key_' + (k + 1), 2) || [];
            const sub_urls = ctrl.frparam('caidan_url_' + (k + 1), 2) || [];
            const sub_medias = ctrl.frparam('caidan_media_id_' + (k + 1), 2) || [];
            const sub_sorts = ctrl.frparam('caidan_sort_' + (k + 1), 2) || [];

            const subIndexes = Object.keys(sub_names).map(x => parseInt(x, 10)).sort((a, b) => (parseInt(sub_sorts[a] || 0, 10) - parseInt(sub_sorts[b] || 0, 10)));
            btn.sub_button = [];
            for (let j = 0; j < subIndexes.length; j++) {
              const sk = subIndexes[j];
              const sname = sub_names[sk];
              if (!sname) continue;
              const stype = sub_types[sk] || 'view';
              const subBtn = { name: sname, type: stype, sort: j + 1 };
              if (stype === 'miniprogram') {
                subBtn.appid = sub_keys[sk] || '';
                subBtn.pagepath = sub_urls[sk] || '';
                subBtn.url = 'https://mp.weixin.qq.com/';
              } else {
                if (sub_keys[sk]) subBtn.key = sub_keys[sk];
                if (sub_urls[sk]) subBtn.url = sub_urls[sk];
                if (sub_medias[sk]) subBtn.media_id = sub_medias[sk];
              }
              btn.sub_button.push(subBtn);
            }
          } else {
            btn.sub_button = [];
          }
          menuData.button.push(btn);
        }

        const dataDir = path.dirname(menuFile);
        if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
        fs.writeFileSync(menuFile, JSON.stringify({ menu: menuData }, null, 2), 'utf8');

        let syncMsg = '（已成功保存至本地快照）';
        if (hasWechatCreds) {
          syncMsg = '并已保存，微信凭证已就绪！';
        } else {
          syncMsg = '（已保存至本地快照。尚未绑定公众号凭据，待配置后可一键发布微信）';
        }
        return ctrl.Success(funcs.JZLANG('微信菜单更新成功！' + syncMsg), funcs.U('Wechat/wxcaidan'));
      }

      let menuJson = null;
      if (fs.existsSync(menuFile)) {
        try {
          menuJson = JSON.parse(fs.readFileSync(menuFile, 'utf8'));
        } catch (e) {}
      }
      if (!menuJson || !menuJson.menu || !Array.isArray(menuJson.menu.button)) {
        const domain = funcs.get_domain();
        menuJson = {
          menu: {
            button: [
              {
                name: funcs.JZLANG('网站首页'),
                type: 'view',
                url: domain,
                sort: 1,
                sub_button: []
              },
              {
                name: funcs.JZLANG('产品服务'),
                type: 'view',
                url: `${domain}/product.html`,
                sort: 2,
                sub_button: [
                  { name: funcs.JZLANG('最新产品'), type: 'view', url: `${domain}/product.html`, sort: 1 },
                  { name: funcs.JZLANG('新闻资讯'), type: 'view', url: `${domain}/news.html`, sort: 2 }
                ]
              },
              {
                name: funcs.JZLANG('个人中心'),
                type: 'view',
                url: `${domain}/login.html`,
                sort: 3,
                sub_button: []
              }
            ]
          }
        };
      }

      ctrl.assign({
        lists: menuJson,
        hasWechatCreds
      });
      return ctrl.display('wechat-caidan');
    }

    // 2. 素材管理 (Wechat/sucai)
    if (act === 'sucai') {
      const type = ctrl.frparam('type', 1, 'news');
      const offset = ctrl.frparam('offset', 6, 0);
      const count = 20;

      ctrl.assign({
        data: { type, offset, count },
        lists: [],
        total_count: 0,
        item_count: 0,
        hasWechatCreds
      });
      return ctrl.display('wechat-sucai');
    }
  }
}

module.exports = {
  handle
};
