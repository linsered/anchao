/* art.js —— 静态 CG 映射层（agnes 生成的那一类）
   ------------------------------------------------------------
   图分两种，这里只管第二种：
     ① 场景图 = 代码生成的像素风动态图，见 pixel-scene.js，不用文件
     ② 人物 CG / 剧情 CG = 静态图，放 assets/art/，由本文件按 id 找

   职责只有一件：把「数据 id」翻译成「图片地址」。
   不碰 D / Engine / S，不改任何游戏逻辑。

   约定优于配置：
     portraits / assets/art/portraits/<npcId>.<ext>   人物 CG（人物页简介右侧）
     cg        / assets/art/cg/<eventId>.<ext>        剧情 CG（事件页正文下、选项上）

   有清单才出图（见 manifest.js 注释）——没配图时返回 null，
   UI 层就不渲染任何 DOM，页面跟现在一模一样。

   变体（以后用得上）：manifest 的值可以写成对象
     "kelun": { "default": "kelun.webp", "夜晚": "kelun@夜晚.webp" }
   url(kind, id, variant) 会优先取 variant 对应的那张。
   ------------------------------------------------------------ */
(function () {
  var M = (typeof window !== "undefined" && window.ART_MANIFEST) ? window.ART_MANIFEST : null;
  var BASE = (M && M.base) || "assets/art/";
  var DIR = { portraits: "portraits/", cg: "cg/" };

  function table(kind) { return (M && M[kind]) || {}; }
  function norm(p) { return String(p).replace(/^\/+/, ""); }

  /* 取一张图的地址。没登记 / 参数缺失 → null */
  function url(kind, id, variant) {
    if (!kind || !DIR[kind] || !id) return null;
    var v = table(kind)[id];
    if (!v) return null;
    var file;
    if (typeof v === "string") file = v;
    else if (v && typeof v === "object") {
      file = (variant && v[variant]) || v["default"] || v.default || null;
    }
    if (!file) return null;
    return norm(BASE + DIR[kind] + file);
  }

  function has(kind, id) { return !!url(kind, id); }

  /* 生成图片 HTML。无图时返回空串，不产生任何 DOM */
  function imgHTML(kind, id, opts) {
    opts = opts || {};
    var src = url(kind, id, opts.variant);
    if (!src) return "";
    var cls = "art-frame art-" + kind + (opts.cls ? " " + opts.cls : "");
    var alt = String(opts.alt || "").replace(/"/g, "&quot;");
    /* loading=lazy：侧栏/长页面不阻塞首屏 */
    return '<div class="' + cls + '">' +
      '<img src="' + src + '" alt="' + alt + '" loading="lazy" decoding="async">' +
      (opts.caption ? '<div class="art-cap">' + String(opts.caption) + '</div>' : '') +
      '</div>';
  }

  /* 多候选：事件 CG 的 id 来源不唯一（奇遇用 ev.id、好感剧情用 npc+标题…），
     依次问，第一个登记过的就出图 */
  function imgHTMLAny(kind, ids, opts) {
    if (!ids || !ids.length) return "";
    for (var i = 0; i < ids.length; i++) {
      var h = imgHTML(kind, ids[i], opts);
      if (h) return h;
    }
    return "";
  }

  /* 统计：给调试 / 以后做「收集度」用 */
  function stats() {
    var o = {};
    Object.keys(DIR).forEach(function (k) { o[k] = Object.keys(table(k)).length; });
    return o;
  }

  var Art = { url: url, has: has, imgHTML: imgHTML, imgHTMLAny: imgHTMLAny, stats: stats, manifest: M };
  if (typeof window !== "undefined") window.Art = Art;
  if (typeof module !== "undefined" && module.exports) module.exports = Art;
})();
