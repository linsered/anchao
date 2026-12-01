/* 句级去重：同一场戏写两遍，重复的是句子不是段落
   ------------------------------------------------------------
   zhou.4 的例子：
     段1「她站在花房门口，忽然把一样东西塞进你手里」
     段2「花房门口有一张石凳……她把东西塞进你手里，动作很快」
   整段相似度低（段2多了石凳、牛皮纸），但**句子**是重的。

   所以按句切，跟前面所有句比。
   短句（<12 字）不参与比较——「他说。」「你走了。」这种重复是正常的。

   保留更长的那个（信息多）。
   ------------------------------------------------------------ */
(function () {
  var D = window.DATA = window.DATA || {};

  /* 分母用「较小者」：短句被长句包含时，才算重复。
     用较大者做分母会漏判——长句里塞了短句的全部内容，比例还是低。 */
  function sim(a, b) {
    var A = new Set(a.split("")), B = new Set(b.split(""));
    var inter = 0;
    A.forEach(function (c) { if (B.has(c)) inter++; });
    var small = Math.min(A.size, B.size) || 1;
    var big = Math.max(A.size, B.size) || 1;
    /* 长度差太多就不比（一个是长段一个是半句，容易误判） */
    if (big / small > 4) return 0;
    return inter / small;
  }

  var STAT = { scanned: 0, dropped: 0 };

  function dedupe(o, depth) {
    if (!o || typeof o !== "object" || depth > 8) return;

    if (typeof o.text === "string" && o.text.length > 60) {
      STAT.scanned++;
      /* 按句切，句末符号保留 */
      var parts = o.text.split(/(?<=[。！？」\n])/).map(function (s) { return s.trim(); }).filter(Boolean);
      var keep = [];
      var changed = false;

      parts.forEach(function (p) {
        var core = p.replace(/[。！？」\n]/g, "");
        if (core.length < 12) { keep.push(p); return; }

        for (var i = 0; i < keep.length; i++) {
          var kc = keep[i].replace(/[。！？」\n]/g, "");
          if (kc.length < 12) continue;
          if (sim(kc, core) >= 0.7) {
            if (core.length > kc.length) keep[i] = p;
            STAT.dropped++;
            changed = true;
            return;
          }
        }
        keep.push(p);
      });

      if (changed) {
        o.text = keep.join("").replace(/\n{3,}/g, "\n\n");
      }
    }

    Object.keys(o).forEach(function (k) { dedupe(o[k], depth + 1); });
  }

  /* 停用：这一版会吃掉换行，由 data_dedupe3.js 接手 */
  if (false) dedupe(D, 0);
  D.dedupeSentence = STAT;
})();
