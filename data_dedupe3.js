/* 句级去重（修正版）：按段处理，段落结构不破坏
   ------------------------------------------------------------
   上一版把整段切句再 join("")，换行全丢了——读起来是一大坨。

   这一版：先按空行分段 → 段内切句去重 → 段之间用空行接回去。
   跨段重复也能抓：比较的时候跟「前面所有段落的句子」比。
   ------------------------------------------------------------ */
(function () {
  var D = window.DATA = window.DATA || {};

  function sim(a, b) {
    var A = new Set(a.split("")), B = new Set(b.split(""));
    var inter = 0;
    A.forEach(function (c) { if (B.has(c)) inter++; });
    var small = Math.min(A.size, B.size) || 1;
    var big = Math.max(A.size, B.size) || 1;
    if (big / small > 4) return 0;
    return inter / small;
  }

  var STAT = { scanned: 0, dropped: 0 };

  function cutSentences(para) {
    /* 不破坏引号里的句子，简单按。！？切，保留符号 */
    var out = [];
    var buf = "";
    for (var i = 0; i < para.length; i++) {
      buf += para[i];
      var ch = para[i];
      if (ch === "。" || ch === "！" || ch === "？") {
        /* 后面紧跟右引号的话，一起收进来 */
        if (para[i + 1] === "」") { buf += para[i + 1]; i++; }
        out.push(buf);
        buf = "";
      }
    }
    if (buf.trim()) out.push(buf);
    return out;
  }

  function dedupe(o, depth) {
    if (!o || typeof o !== "object" || depth > 8) return;

    if (typeof o.text === "string" && o.text.length > 60) {
      STAT.scanned++;
      var paras = o.text.split(/\n\s*\n/).map(function (s) { return s.trim(); }).filter(Boolean);
      var seen = [];        /* 已保留的句子核心 */
      var outParas = [];
      var changed = false;

      paras.forEach(function (para) {
        var sents = cutSentences(para);
        var kept = [];

        sents.forEach(function (s) {
          var core = s.replace(/[。！？」\n]/g, "");
          if (core.length < 12) { kept.push(s); return; }

          for (var i = 0; i < seen.length; i++) {
            if (sim(seen[i], core) >= 0.7) {
              STAT.dropped++;
              changed = true;
              return;
            }
          }
          seen.push(core);
          kept.push(s);
        });

        if (kept.length) outParas.push(kept.join(""));
      });

      if (changed && outParas.length) {
        o.text = outParas.join("\n\n");
      }
    }

    Object.keys(o).forEach(function (k) { dedupe(o[k], depth + 1); });
  }

  dedupe(D, 0);
  D.dedupeSentence2 = STAT;
})();
