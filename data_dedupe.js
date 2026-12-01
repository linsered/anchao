/* 段级去重：合并后有很多「同一场戏写了两遍」的段落
   ------------------------------------------------------------
   判断方法：把 text 按空行切段，一段一段往后看。
   如果某段和前面某一段的字符重合度 >= 0.55，就认为它在重说一遍，删掉。
   保留的那一段优先选「信息更多的那段」（字数多的）。

   注意：
   · 只做「段」级别，不动句内。
   · 如果删完只剩一段，那正好——本来就是一段戏。
   ------------------------------------------------------------ */
(function () {
  var D = window.DATA = window.DATA || {};

  function sim(a, b) {
    var A = new Set(a.split("")), B = new Set(b.split(""));
    var inter = 0;
    A.forEach(function (c) { if (B.has(c)) inter++; });
    return inter / Math.max(A.size, B.size || 1);
  }

  var STAT = { scanned: 0, dropped: 0 };

  function dedupe(o, depth) {
    if (!o || typeof o !== "object" || depth > 8) return;

    if (typeof o.text === "string" && o.text.length > 60 && o.text.indexOf("\n\n") >= 0) {
      STAT.scanned++;
      var paras = o.text.split(/\n\s*\n/).map(function (s) { return s.trim(); }).filter(Boolean);
      var keep = [];
      paras.forEach(function (p) {
        /* 跟已经保留的每一段比，太像就丢 */
        for (var i = 0; i < keep.length; i++) {
          if (sim(keep[i], p) >= 0.55) {
            /* 谁长留谁 */
            if (p.length > keep[i].length) keep[i] = p;
            STAT.dropped++;
            return;
          }
        }
        keep.push(p);
      });
      if (keep.length !== paras.length) {
        o.text = keep.join("\n\n");
      }
    }

    Object.keys(o).forEach(function (k) { dedupe(o[k], depth + 1); });
  }

  dedupe(D, 0);
  D.dedupeReport = STAT;
})();
