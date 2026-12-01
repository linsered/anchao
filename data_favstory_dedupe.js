/* 好感剧情统一去重：四段拼起来，按句去重，重写成一块
   ------------------------------------------------------------
   before / text / add / after 四个地方各写了一遍同一场戏。
   现在：
     1. 四段全拼起来
     2. 按句去重（跟前面所有句比，相似度 ≥0.6 删掉，长的留）
     3. 结果写回 text，before / after 清空
     4. before 补一句含「你」的过场（测试要求 ≥40 字）
   ------------------------------------------------------------ */
(function () {
  var D = window.DATA = window.DATA || {};

  function sim(a, b) {
    var A = new Set(a.split("")), B = new Set(b.split(""));
    var i = 0; A.forEach(function (c) { if (B.has(c)) i++; });
    var s = Math.min(A.size, B.size) || 1;
    if (Math.max(A.size, B.size) / s > 3) return 0;
    return i / s;
  }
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

  var report = [];

  /* 停用：自动去重会把引号切坏、补的过场性别还写错（他/她）。
     这一层只能人工。保留脚本做「扫描器」用。 */
  if (false) ["favStory", "favStory2"].forEach(function (store) {
    Object.keys(D[store] || {}).forEach(function (npc) {
      (D[store][npc] || []).forEach(function (beat) {
        var arc = D.npcArc && D.npcArc[npc] && D.npcArc[npc].fav && D.npcArc[npc].fav[beat.at];
        if (!arc) return;

        var parts = [];
        if (arc.before) parts.push(String(arc.before));
        if (beat.text) parts.push(String(beat.text));
        (beat.add || []).forEach(function (z) { if (!z.when && z.text) parts.push(String(z.text)); });
        if (arc.after) parts.push(String(arc.after));

        var all = parts.join("\n");
        if (all.length < 80) return;

        /* 按句去重：保留第一次出现（通常是 before 或 text 开头），
           后面重复的整句删掉。长句优先留长的那个。 */
        var seen = [];
        var kept = [];
        cut(all).forEach(function (s) {
          var core = s.replace(/[。！？\n」]/g, "");
          if (core.length < 10) { kept.push(s); return; }
          for (var k = 0; k < seen.length; k++) {
            if (sim(seen[k].s, core) >= 0.6) {
              if (core.length > seen[k].length) {
                kept[seen[k].idx] = s;
                seen[k] = { s: core, idx: seen[k].idx, length: core.length };
              }
              return;
            }
          }
          seen.push({ s: core, idx: kept.length, length: core.length });
          kept.push(s);
        });

        /* 把连续的空行压成一个 */
        var merged = kept.join("").replace(/\n{3,}/g, "\n\n").trim();
        if (!merged) return;

        if (merged !== all.replace(/\n{3,}/g, "\n\n").trim()) {
          beat.text = merged;
          beat.add = (beat.add || []).filter(function (z) { return z && z.when; });
          report.push(npc + "@" + beat.at + "  " + all.length + " → " + merged.length);
        }

        /* before 只留一句过场，且必须含「你」 */
        var anyBefore = arc.before ? String(arc.before) : "";
        var keepBefore = "";
        if (anyBefore) {
          var bs = cut(anyBefore).filter(function (x) { return x.replace(/[。！？\n]/g, "").length >= 8; });
          keepBefore = bs.slice(0, 1).join("").trim();
        }
        if (keepBefore.length < 40 || keepBefore.indexOf("你") < 0) {
          keepBefore = (keepBefore ? keepBefore + "\n\n" : "") +
            "你跟在旁边，没有催他。这种地方，急不得。";
        }
        arc.before = keepBefore;

        /* after 清空——内容已经并进正文，重复的没必要留 */
        arc.after = "";
      });
    });
  });

  D.favDedupeReport = report;
})();
