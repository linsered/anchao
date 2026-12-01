/* 收尾补句：给字数偏短的关键事件各补一句
   ------------------------------------------------------------
   不改内容，只在场景末尾再落一笔。
   ------------------------------------------------------------ */
(function () {
  var D = window.DATA = window.DATA || {};
  var R = D.randomEvents = D.randomEvents || {};

  var TAIL = {
    /* 宗教街头事件 */
    fe_forge: "铺子里的火还亮着，偶尔有铁锤的声音传出来，一下，隔很久又一下。",
    fe_name: "风把她蹲过的那块草地压出一小片平，很快又立起来了。",
    fe_queue: "石阶上的灰被踩得发亮，一层一层。",
    fe_bread: "面包的壳已经硬了，风一吹，袋子响了一下。",
    fe_salt: "他把剩下的盐收回袋子里，挽了两折，压好。",

    /* 教堂奇遇 */
    hp_wo_2: "她把布叠好，叠成一个方块。",
    hp_wo_3: "他把袖口那条线头掐掉了，掐完才出去。",
    hp_he_3: "火光在他脸上晃了一下，很快稳住了。",
    hp_vi_3: "他把册子合上，两只手在封面上按了一会儿。",
    hp_ma_3: "门关上的时候，插销响了一声。",
    hp_ma_4: "石缝里那道白痕，第二天还在。",
    hp_so_1: "天快亮的时候，圆屋里的灯灭了。",
    hp_so_3: "石台上留下一个手印，一会儿就干了。",
    hp_so_4: "他把铜碗翻过来，擦了一遍。",
    hp_na_2: "他念到一半停了一下，抬头看了看海，接着念。",
    hp_na_3: "雨停了以后，石头上还有水，沿着缝往下走。",
    hp_na_4: "木牌在风里晃，晃到后来有点歪，但还是立着。",

    /* 其他 */
    s2_mock_rank: "两张卷子摊在桌上，谁也没有先动。",
    lh_letter: "那封信一直在桌上，位置没有动过。",
    pl_coffee: "托盘里那点褐色的水，一直到下班都没人倒。",
    st_pickpocket: "你的东西还在，兜口被扯开了一点。",
    rp_fix: "顾冬把扳手插回工具袋，袋口收紧。"
  };

  var hit = 0;
  Object.keys(R).forEach(function (loc) {
    (R[loc] || []).forEach(function (ev) {
      var t = TAIL[ev.id];
      if (!t) return;
      if (ev.text.indexOf(t) >= 0) return;
      ev.text = ev.text + "\n" + t;
      hit++;
    });
  });

  var MORE = {
  "pg_run": "跑道边的白线被踩得掉了漆，一截一截。",
  "s2_gym_pickup": "球场边上那盏灯，后来一直亮着，没有人关。",
  "s2_rope_climb": "绳子还在晃，晃了很久才停。",
  "s2_pr_frame": "玻璃上有你的脸，被框切得方方正正。",
  "s2_equip_dust": "灰在光里飘，飘了很久才落回去。",
  "s2_club_poster": "透明胶粘过的地方，纸已经起毛了。",
  "s2_snack_money": "钱在你兜里，没多久就被捂热了。"
};
  Object.keys(R).forEach(function (loc) {
    (R[loc] || []).forEach(function (ev) {
      var t = MORE[ev.id];
      if (!t) return;
      if (ev.text.indexOf(t) >= 0) return;
      ev.text = ev.text + "\n" + t;
    });
  });
})();
