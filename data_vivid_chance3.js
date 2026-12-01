/* 补完计划 · 奇遇第三批（65–95 条里的 31 处） */
(function () {
  var D = window.DATA = window.DATA || {};
  var list = D.chances;
  if (!Array.isArray(list)) return;

  var ADD = {
    crush_lu_badge: {
      0: "\n捏得指节都白了。他大概在心里练习要说的话。",
      1: "\n掌心朝上，空的。等了很久。"
    },
    crush_kelun_list: { 1: "\n收起来之后，他脸上什么也没有了。" },
    crush_kelun_pocket: { 2: "\n他没有回头。你跟上去了。" },
    crush_kelun_rain: {
      0: "\n你说了两回。两回他都说「没歪」。",
      1: "\n那一眼停了两秒。他很少看人看这么久。"
    },
    crush_sunzhi_book: { 2: "\n她笑得眼睛都弯了。你第一次见她这样笑。" },
    crush_sunzhi_porridge: { 0: "\n她抱得很紧。杯子还是烫的，她没松手。" },
    crush_sunzhi_draft: {
      0: "\n折成很小的一块，塞进了笔袋最里层。",
      1: "\n拉完她把笔袋按在桌上，按了一会儿。",
      2: "\n她没有扔。她把它夹回了书里。"
    },
    crush_chair_lie: {
      0: "\n她没有解释。她等你说点什么。",
      1: "\n她坐在那儿，把那杯奶茶从头捧到尾。",
      2: "\n到地方的时候，她把剩下的倒了。"
    },
    crush_chair_medicine: { 0: "\n那不像她。她平时连一根头发歪了都要理。" },
    crush_chair_list: { 2: "\n她收得很快。收完就再没看第二眼。" },
    crush_gudong_wash: { 0: "\n「帮我按着。」他说。按了半个钟头。" },
    crush_gudong_noodle: {
      0: "\n他笑了很久，久到你都跟着笑了。",
      1: "\n锅是干净的。他刷了三遍。"
    },
    crush_gudong_oldcar: { 2: "\n摆得很齐。他做什么都摆得齐。" },
    crush_bai_drink: { 1: "\n调小之后他又觉得太静，调回来一点。" },
    crush_bai_ring: {
      1: "\n停了之后，他笑得比刚才用力。",
      2: "\n他看了那枚戒指很久。久到你以为他要说什么。"
    },
    crush_bai_dont: {
      0: "\n近到你能闻见他身上的烟味。他没有再说话。",
      1: "\n笑得眼睛都皱起来了。他平时不这么笑。"
    },
    crush_xiaodie_nomakeup: { 1: "\n长到她自己都发现了，赶紧别开头。" },
    crush_xiaodie_shoes: { 0: "\n她看完就低头了。鞋还在手里。" },
    flaw_kerui_shake: { 1: "\n他看了很久。确认没事，才松口气。" },
    flaw_moer_anger: { 2: "\n他没有说话。肩膀在抖。" },
    flaw_kelun_tired: { 2: "\n他把烟抽完了。抽完才说「回去吧」。" },
    flaw_sunzhi_cry: { 0: "\n她没有哭出声。肩膀一直在动。" },
    flaw_gudong_inferior: { 2: "\n他笑完，把手往身后藏了藏。" }
  };

  /* 视角错误：「抵在我肩上」——这里是第二人称 */
  var FIX = [["flaw_moer_anger", 2, "把额头抵在我肩上", "把额头抵在你肩上"]];

  list.forEach(function (e) {
    var p = ADD[e.id];
    if (p && e.choices) {
      Object.keys(p).forEach(function (i) {
        var c = e.choices[+i];
        var add = p[i];
        if (!c || !c.r || !add) return;
        if (String(c.r).indexOf(add.trim()) >= 0) return;
        c.r = String(c.r) + add;
      });
    }
    FIX.forEach(function (f) {
      if (f[0] !== e.id || !e.choices || !e.choices[f[1]]) return;
      e.choices[f[1]].r = String(e.choices[f[1]].r).split(f[2]).join(f[3]);
    });
  });
})();
