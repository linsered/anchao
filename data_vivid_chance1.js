/* 补完计划 · 奇遇第一批（前 30 条里的 33 处） */
(function () {
  var D = window.DATA = window.DATA || {};
  var list = D.chances;
  if (!Array.isArray(list)) return;

  var ADD = {
    laozheng_fish: { 1: "\n他没有留你。下次来，他还是会挑一条扔过来。" },
    xiaodie_shoe: {
      1: "\n她塞得很用力。塞完站了一会儿才走。",
      2: "\n她推完就没再看第二眼。"
    },
    lu_smoke: {
      1: "\n他笑得有点勉强。你知道他今天不想说话。",
      2: "\n你没叫他。他也没回头。"
    },
    kelun_coffee: {
      0: "\n你看他的时候他就低头。你没看的时候他又抬起来。",
      1: "\n他说了句「还行」。这大概是他能说出口的最好听的话。"
    },
    kerui_cat: {
      0: "\n吃得很急。他蹲在旁边看，没有催。",
      1: "\n他没有摸。他只是把脚往里收了收，怕踩到。"
    },
    moer_night: {
      1: "\n喝完他把碗放在桌上，很满足地叹了口气。",
      2: "\n他吃得很快。你看着，觉得他大概很久没吃过热的东西。"
    },
    zhou_flower: {
      1: "\n她扔得很轻，像怕摔着它。",
      2: "\n叫的是你。她在楼下喊了一声，声音比平时响。"
    },
    gudong_car: { 0: "\n他磨得很慢。这块钣金磨了半个钟头。" },
    sunzhi_bento: { 1: "\n洗完她把勺子擦干，放回盒子里。" },
    luowei_car: { 1: "\n走了几步他停了一下，没有回头，继续走。" },
    shouta_tea: { 0: "\n他没有再说话。你也没有。" },
    kerui_deal: { 2: "\n袋子还是热的。你不知道里面是什么，也不打算看。" },
    moer_train: { 1: "\n他打了很久。汗从下巴上滴下来，滴在地上。" },
    zhou_rain: {
      0: "\n她把伞又往你这边偏了一点。她自己半边肩膀是湿的。",
      1: "\n伞她留下了，塞在你手里。"
    },
    kelun_tail: { 0: "\n他没有说要你帮忙。他大概不想让你卷进来。" },
    sunzhi_roof: { 0: "\n你也没有说。两个人就那么坐着，坐到天暗。" },
    gudong_night: { 0: "\n他看了一眼那道划痕，没有再擦。" },
    baiyeyue_roof: { 1: "\n他把烟头捏了很久才扔。手指上有一道烫痕。" },
    xiaodie_dance: { 1: "\n她跳完走过来，坐在你旁边，没有说话。" },
    lu_case: {
      0: "\n你把它合上。合上之后，才发现自己在出汗。",
      1: "\n你摸了好几次。每一次都还在。"
    },
    sc_forgot_lunch: { 0: "\n收完她转身就走。没有找零。" },
    sc_roof_cry: { 1: "\n她转身走了。走到楼梯口，停了一下。" },
    sc_principal_slip: {
      0: "\n你退到楼梯口。门里的声音还在，听不清。",
      1: "\n他手里那个信封不见了。"
    },
    sc_doctor_rest: { 0: "\n水是温的。他没有说是他倒的。" },
    sc_fixer_deal: { 1: "\n他没有再问你。等你走了他才抬头。" },
    sc_library_find: { 1: "\n一张都没剩。管理员说上面要腾地方。" },
    sc_dean_lift: { 1: "\n他松手之后，看了看自己的手，像才发现刚才用了多大力气。" }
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
