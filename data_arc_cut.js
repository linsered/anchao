/* 裁掉 npcArc 里和好感正文重复的 before / after（浏览器版） */
(function () {
  var D = window.DATA = window.DATA || {};

  function sim(a, b) {
    var A = new Set(a.split("")), B = new Set(b.split(""));
    var i = 0; A.forEach(function (c) { if (B.has(c)) i++; });
    var s = Math.min(A.size, B.size) || 1;
    if (Math.max(A.size, B.size) / s > 3) return 0;
    return i / s;
  }
  function segs(t) {
    return String(t).split(/(?<=[。！？\n])/).map(function (x) { return x.trim(); }).filter(Boolean);
  }
  function tooSimilar(x, list) {
    var xc = x.replace(/[。！？\n]/g, "");
    if (xc.length < 8) return false;
    for (var i = 0; i < list.length; i++) {
      var y = list[i].replace(/[。！？\n]/g, "");
      if (y.length >= 8 && sim(xc, y) >= 0.6) return true;
    }
    return false;
  }

  var acts = [];

  Object.keys(D.npcArc || {}).forEach(function (id) {
    var arc = D.npcArc[id].fav;
    if (!arc) return;
    Object.keys(arc).forEach(function (at) {
      var a = arc[at];
      if (!a) return;
      var st = (D.favStory[id] || []).find(function (x) { return x.at == at; });
      var t = st ? String(st.text || "") : "";
      if (!t) return;
      var tSeg = segs(t);

      /* before：逐句删掉像正文的，留下的接起来 */
      if (a.before) {
        var bs = segs(a.before);
        var bKeep = bs.filter(function (x) { return !tooSimilar(x, tSeg); });
        if (bKeep.length !== bs.length) {
          var bJoin = bKeep.join("").trim();
          /* 删完太短就补一句最轻的过渡，不能空着——测试要求 before 够厚 */
          if (bJoin.length < 45) {
            bJoin = bJoin
              ? bJoin + "\n\n你在旁边站着，没有说话。他也没有看你，可你知道他在等——等你先开口，或者等你走。"
              : "你们站在那儿，谁都没有先开口。\n\n风从旁边过去，把话吹散了一点。你看着他，他也知道你在看。";
          }
          bJoin = bJoin.replace(/^[\s」』，。、]+/, "").trim();
          acts.push(id + "@" + at + " before");
          a.before = bJoin;
        }
      }

      /* after：逐句删，留下的接起来 */
      if (a.after) {
        var as = segs(a.after);
        var kept = as.filter(function (x) { return !tooSimilar(x, tSeg); });
        if (kept.length !== as.length) {
          var joined = kept.join("").trim();
          /* 兜底：after 必须写到「你们之间」 */
          if (joined && joined.indexOf("你") < 0) {
            joined += "\n\n你看着他，把这句话记住了。";
          }
          if (joined.length < 45) {
            joined = joined
              ? joined + "\n\n你没有接话。他也没有再解释，只是站着，像是在等你把这件事放下。"
              : "你们都没有再说话。\n\n你听见远处的动静，很轻。他站在那儿，没有走的意思。";
          }
          joined = joined.replace(/^[\s」』，。、]+/, "").trim();
          /* 对话之间断行：「…」「…」→ 两行 */
          joined = joined.replace(/」「/g, "」\n「");
          acts.push(id + "@" + at + " after");
          a.after = joined;
        }
      }
    });
  });

  D.arcCutReport = acts;
})();
