/* 补完计划 · 奇遇第二批（30–65 条里的 33 处） */
(function () {
  var D = window.DATA = window.DATA || {};
  var list = D.chances;
  if (!Array.isArray(list)) return;

  var ADD = {
    sc2_transfer: {
      0: "\n跑得很快。他知道自己跑起来不好看。",
      1: "\n他也没主动开口。就那么坐了一天。",
      2: "\n抱了一整节课。下课也没有松开。"
    },
    sc2_principal_car: { 0: "\n连轮胎印都没有。像那儿从来没人停过车。" },
    sc2_test_paper: { 0: "\n你没敢碰。那杯茶凉了以后，还是那样摆着。" },
    sc2_canteen_help: { 1: "\n她一个人搬完了剩下的。搬完坐下来，揉了揉腰。" },
    sc2_gym_lost: { 0: "\n铁圈硌手。你换了两回手。" },
    sc2_library_key: { 0: "\n你把钥匙握紧了一点。铜是凉的。" },
    sc2_dean_query: { 2: "\n他走得很快。手里的本子夹在腋下，夹得很紧。" },
    sc2_doctor_secret: { 0: "\n他揣得很慢。那个兜里还有别的东西。" },
    sc2_auditorium_song: { 0: "\n还是那一首。还是唱到一半停一下。" },
    gc_night_bus: { 1: "\n站台上只剩你一个。你等的是下一班。" },
    gc_dock_night: { 1: "\n他搬得比刚才慢了一点。也许是我看错了。" },
    gc_market_photo: { 1: "\n那只手上戴着一枚戒指。和你在别处见过的很像。" },
    gc_old_paper: {
      1: "\n你收得很平。这大概是唯一有用的东西。",
      2: "\n没有人捡。你也没有。"
    },
    gc_park_stranger: { 1: "\n地址在东边。你去过一次，那边拆了一半。" },
    baishu_ledger: { 2: "\n他没有回头。他一直在看那本账。" },
    fengwu_kid: { 2: "\n他没有回头。那孩子也没有叫他。" },
    yanjing_grandma: { 0: "\n他吃得很慢。吃到一半，停下来了。" },
    agui_sister: { 2: "\n那袋米不轻。他走得很慢，但一直提着。" },
    daoba_watch: {
      0: "\n拳套落地的声音很闷。他没有再捡。",
      2: "\n他走得很慢。血还在往下滴。"
    },
    linyi_photo: { 2: "\n她没有抬头。那张照片她一直拿在手里。" },
    fanglaoban_walnut: { 2: "\n他转着转着停了。停了很久才又转起来。" },
    crush_zhou_earring: {
      0: "\n浅到不仔细看会错过。你看了很久。",
      2: "\n那半寸它挪得很慢。"
    },
    crush_zhou_painting: {
      0: "\n按得很轻。她自己可能都没察觉。",
      2: "\n你也没有走。两个人隔着几步，谁都没有先动。"
    },
    crush_lu_note: { 2: "\n喝完他自己也笑了一下。" }
  };

  list.forEach(function (e) {
    var p = ADD[e.id];
    if (!p || !e.choices) return;
    Object.keys(p).forEach(function (i) {
      var c = e.choices[+i];
      var add = p[i];
      if (!c || !c.r || !add) return;
      if (String(c.r).indexOf(add.trim()) >= 0) return;
      c.r = String(c.r) + add;
    });
  });
})();
