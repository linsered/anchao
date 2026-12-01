/* 囚禁：只保留恋爱线，删掉非好感角色
   ------------------------------------------------------------
   原来有个「组织扣人」：冯五（拳场看守，不可恋爱）在你被通缉时把你关起来。
   那不是恋爱线的东西，性质也不同——一个是「他在乎你所以不放你走」，
   一个是「上头让他看着你」。混在一起，前者也被拖脏了。

   删干净：npcSide / 触发分支 / 送饭文本。
   ------------------------------------------------------------ */
(function () {
  var D = window.DATA = window.DATA || {};
  var C = D.captivity;
  if (!C) return;

  /* 1. 从可囚禁名单里去掉 */
  if (C.npcSide) delete C.npcSide.fengwu;

  /* 2. 送饭 / 日常文本里也去掉 */
  ["meal", "meals", "food"].forEach(function (k) {
    if (C[k] && C[k].fengwu) delete C[k].fengwu;
  });

  /* 3. 其它容器里如果按 NPC id 存了囚禁相关的东西，一并清掉 */
  ["after", "levels", "rescue"].forEach(function (k) {
    var o = C[k];
    if (o && typeof o === "object" && !Array.isArray(o) && o.fengwu) delete o.fengwu;
  });

  /* 4. 已经存了「关在冯五那儿」的旧档，放出来——
        否则玩家读档会卡在一个数据已经不存在的状态里 */
  try {
    var E = window.Engine;
    if (E && E.S && E.S.captivity && E.S.captivity.npc === "fengwu") {
      E.S.captivity.active = false;
      E.S.captivity.npc = null;
    }
  } catch (e) {}
})();
