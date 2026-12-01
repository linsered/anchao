/* before 精确去重：只删和正文完全相同的句子，不重排、不改正文 */
(function () {
  var D = window.DATA = window.DATA || {};

  function norm(s) { return String(s).replace(/[\s。！？\n」』，、…—]/g, ""); }

  function split(t) {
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

  ["favStory", "favStory2"].forEach(function (store) {
    Object.keys(D[store] || {}).forEach(function (npc) {
      (D[store][npc] || []).forEach(function (beat) {
        var arc = D.npcArc && D.npcArc[npc] && D.npcArc[npc].fav && D.npcArc[npc].fav[beat.at];
        if (!arc || !arc.before) return;

        var body = String(beat.text || "");
        (beat.add || []).forEach(function (z) { if (!z.when && z.text) body += "\n" + z.text; });
        if (!body) return;

        var bodySet = {};
        split(body).forEach(function (s) {
          var k = norm(s);
          if (k.length >= 8) bodySet[k] = true;
        });

        var bs = split(String(arc.before));
        var kept = bs.filter(function (s) {
          var k = norm(s);
          if (k.length < 8) return true;      /* 短句留着，可能是动作 */
          return !bodySet[k];                 /* 长的、和正文完全一样 → 删 */
        });

        if (kept.length === bs.length) return;   /* 没删东西 */

        var joined = kept.join("").trim();
        if (joined.length < 45) {
          var pr = (D.npcs && D.npcs[npc] && D.npcs[npc].gender === "女") ? "她" : "他";
          joined = (joined ? joined + "\n\n" : "") +
            "你在旁边站着，没有说话。" + pr + "也没有看你，可你知道" + pr + "在等——等你先开口，或者等你走。";
        }
        arc.before = joined;
        report.push(npc + "@" + beat.at + " 删了 " + (bs.length - kept.length) + " 句");
      });
    });
  });

  D.beforeCutReport = report;

  /* 兜底：女性 NPC 的 before 里残留的「他」改掉 */
  (function () {
    ["chair", "sunzhi", "xiaodie", "zhou"].forEach(function (id) {
      var fav = (D.npcArc && D.npcArc[id] && D.npcArc[id].fav) || {};
      Object.keys(fav).forEach(function (at) {
        var b = fav[at] && fav[at].before;
        if (typeof b === "string" && b.indexOf("他也没有看你") >= 0) {
          fav[at].before = b
            .replace(/他也没有看你/g, "她也没有看你")
            .replace(/可你知道他在等/g, "可你知道她在等");
        }
      });
    });
  })();
})();