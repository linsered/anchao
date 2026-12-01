/* 补完计划 · 恋人日常（9 处）——最后一批
   ------------------------------------------------------------
   恋人日常 168 条，质量很高，绝大多数以对话收尾，本来就说完了。
   这 9 条是真正停在动作上的。
   ------------------------------------------------------------ */
(function () {
  var D = window.DATA = window.DATA || {};
  if (!D.loverDaily) return;


  /* 原文里 5 组「不是…是」，两种说法各改一遍 */
  var FIXW = [
    ["不是捏，是拨。", "不捏。拨。"],
    ["不是不体面，是明显穿了很久", "体面还是体面的。只是明显穿了很久"],
    ["不是那种给所有人的笑，是那种眼睛也跟着弯的笑", "那种笑他很少给。眼睛跟着一起弯的那种"],
    ["不是结痂，是「没有了」", "伤口没有结痂。它就那么没了"],
    ["不是流动的水，是那种放在罐子里、一直不动的水", "那种水不流。像装在罐子里，一直不动"]
  ];
  var ADD = [
    ["loverDaily", "kerui", 1, "\n你在门口站了一会儿才回屋。"],
    ["loverDaily", "kerui", 2, "\n他大概是在你低头的时候续的。"],
    ["loverDaily", "kerui", 6, "\n呼吸很快就匀了。他大概真的很累。"],
    ["loverDaily", "moer", 7, "\n洗完他把碗倒扣在架子上，摆得整整齐齐。"],
    ["loverDaily", "gudong", 6, "\n你没有动。又过了很久，它又挪了半寸。"],
    ["loverDaily", "baiyeyue", 3, "\n压住之后，他没有松手。"],
    ["loverDaily2", "kerui", 0, "\n他没提，你也没解释。那十分钟就那么过去了。"],
    ["loverDaily2", "kerui", 3, "\n他自己大概不知道。"],
    ["loverDaily2", "chair", 0, "\n她低下头继续看那本名册。翻页的声音比刚才轻。"]
  ];

  [D.loverDaily, D.loverDaily2].forEach(function (bucket) {
    if (!bucket) return;
    Object.keys(bucket).forEach(function (id) {
      (bucket[id] || []).forEach(function (t, i) {
        if (typeof t !== "string") return;
        FIXW.forEach(function (w) {
          bucket[id][i] = bucket[id][i].split(w[0]).join(w[1]);
        });
      });
    });
  });

  ADD.forEach(function (f) {
    var bucket = D[f[0]];
    if (!bucket || !bucket[f[1]] || bucket[f[1]][f[2]] === undefined) return;
    var cur = String(bucket[f[1]][f[2]] || "");
    if (cur.indexOf(f[3].trim()) >= 0) return;
    bucket[f[1]][f[2]] = cur + f[3];
  });
})();
