/* 好感剧情：before / text / after 融成一个 text
   ------------------------------------------------------------
   殿下要的是「一个 UI 一个块」，不是三段。

   做法：
     1. 按 【before】【text】【after】 的顺序拼起来
     2. 按段切，段内按句切
     3. 逐句去重——**只删整句，不改写、不重排**
        这样引号永远配对，不会像上一版那样切坏
     4. 去重后写回 text，before / after 清空
   ------------------------------------------------------------ */
(function () {
  var D = window.DATA = window.DATA || {};

  function norm(s) {
    return String(s).replace(/[\s。！？\n」』，、…—：；]/g, "");
  }
  /* 按句切，句末符号跟着走，右引号一起收 */
  function cut(t) {
    var out = [], buf = "";
    for (var i = 0; i < t.length; i++) {
      buf += t[i];
      var ch = t[i];
      if (ch === "。" || ch === "！" || ch === "？" || ch === "\n") {
        if (t[i + 1] === "」") { buf += t[i + 1]; i++; }
        out.push(buf);
        buf = "";
      }
    }
    if (buf.trim()) out.push(buf);
    return out;
  }

  /* 两句像不像：完全相同，或者短的那句被长的包住 */
  function dup(a, b) {
    var A = norm(a), B = norm(b);
    if (A.length < 8 || B.length < 8) return false;
    if (A === B) return true;
    var small = A.length <= B.length ? A : B;
    var big = A.length <= B.length ? B : A;
    if (small.length / big.length < 0.7) return false;
    /* 短句里 85% 以上的字在长句里出现过，就算重复 */
    var hit = 0;
    for (var i = 0; i < small.length; i++) {
      if (big.indexOf(small[i]) >= 0) hit++;
    }
    return hit / small.length >= 0.85;
  }

  var report = [];

  ["favStory", "favStory2"].forEach(function (store) {
    Object.keys(D[store] || {}).forEach(function (npc) {
      (D[store][npc] || []).forEach(function (beat) {
        var arc = D.npcArc && D.npcArc[npc] && D.npcArc[npc].fav && D.npcArc[npc].fav[beat.at];
        if (!arc) return;
        if (!arc.before && !arc.after) return;   /* 已经合过 */

        var blocks = [];
        if (arc.before) blocks.push(String(arc.before));
        if (beat.text) blocks.push(String(beat.text));
        (beat.add || []).forEach(function (z) { if (!z.when && z.text) blocks.push(String(z.text)); });
        if (arc.after) blocks.push(String(arc.after));

        var seen = [];
        var outBlocks = [];
        var dropped = 0;

        blocks.forEach(function (blk) {
          var keep = [];
          cut(blk).forEach(function (s) {
            var isDup = false;
            for (var k = 0; k < seen.length; k++) {
              if (dup(seen[k], s)) { isDup = true; break; }
            }
            if (isDup) { dropped++; return; }
            if (norm(s).length >= 8) seen.push(s);
            keep.push(s);
          });
          var joined = keep.join("").trim();
          if (joined) outBlocks.push(joined);
        });

        var merged = outBlocks.join("\n\n").trim();
        if (!merged) return;

        beat.text = merged;
        beat.add = (beat.add || []).filter(function (z) { return z && z.when; });
        arc.before = "";
        arc.after = "";
        if (dropped) report.push(npc + "@" + beat.at + " 去掉 " + dropped + " 句");
      });
    });
  });

  D.favMergeReport = report;
})();
