/* 应用好感剧情补丁：text 整个换掉，add 只留指定的那条 */
(function () {
  var D = window.DATA = window.DATA || {};
  var P = D.favStoryPatch;
  var F = D.favStory;
  if (!P || !F) return;

  Object.keys(P).forEach(function (npc) {
    if (!F[npc]) return;
    Object.keys(P[npc]).forEach(function (i) {
      var p = P[npc][i];
      var s = F[npc][parseInt(i, 10)];
      if (!s || !p || !p.text) return;
      s.text = p.text;
      /* keepAdd: -1 = 全清；>=0 = 只留那一条（一般是条件触发的那条） */
      /* 带 when 的是条件差分，一律留着；无条件的才是重复的加厚层，清掉。
         keepAdd 指定了，就只留那一条。 */
      var _keep = (s.add || []).filter(function (a) { return a && a.when; });
      if (typeof p.keepAdd === "number" && p.keepAdd >= 0 && s.add && s.add[p.keepAdd]) {
        _keep = [s.add[p.keepAdd]];
      }
      s.add = _keep;
    });
  });
})();
