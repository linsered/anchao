/* 通缉与追捕
   ------------------------------------------------------------
   现状：heat 有五个档位，数据里连「巡逻概率 patrol」都写好了，
   但引擎从来没读过——通缉只是一串数字加一句提示。

   这里补的不是「警察满街追人」的动作戏，是**文字游戏该有的追捕**：
   一次盘查 = 一段话 + 一次判定 + 一个后果。
   三条活路（钱 / 嘴 / 腿），失败也不至于当场毁档。

   三个取舍：
   ① 街上才查，屋里不查。想躲就回屋，但回屋赚不到钱——这是权衡，不是倒霉。
   ② 三种应对对应三种人，没有「正确答案」，都得付点什么。
   ③ 通缉必须能降，否则组织路线（要求 heat ≤40）会永久不可达。
   ------------------------------------------------------------ */
(function () {
  var D = window.DATA = window.DATA || {};
  function L() { return Array.prototype.slice.call(arguments).join("\n"); }

  D.wanted = {
    streets: [
      "dock", "dockyard", "seawalk", "small_dock", "stalls", "snackstreet",
      "snackstall", "repair", "park", "playground", "backhill", "cityhall",
      "police", "fishplant", "factory"
    ],
    safe: [
      "home", "apartment", "studenthome", "friedchicken", "casino", "ring",
      "clinic", "mall", "netbar", "cafe", "restaurant", "hotel", "school",
      "library", "bank", "pawn", "bookstore", "hospital", "asylum", "prison",
      "bathhouse", "club", "warehouse", "office"
    ],

    check: {
      intro: [
        L("前面路口站着两个人，制服没穿整，袖子卷到肘上。",
          "其中一个抬了抬下巴，示意你过去。"),
        L("有人在你背后喊了一声「喂」。",
          "回头看，是两个穿制服的，手按在腰上，但没掏出来。"),
        L("岗亭边上有个人在翻本子。",
          "翻到某一页停住了，抬头看你。",
          "「你。」他说，「过来。」")
      ],
      opts: [
        {
          key: "comply",
          t: "配合，让他查",
          clean: L("他看了你的证件，又看了看你，把本子合上。",
            "「走吧。」",
            "你走出去十几步，才听见自己心跳。"),
          dirty: L("他翻了你的口袋，把里面的钱数了一遍。",
            "「哪来的。」",
            "你没有答。",
            "他把钱塞进自己口袋，「下次别让我看见你。」")
        },
        {
          key: "bluff",
          t: "糊弄过去",
          ok: L("「我不是你要找的那个。」你说得很稳，「我姓周，住新都心。」",
            "他盯着你看了两秒。",
            "「走吧。」",
            "你转身，走得不快。"),
          bad: L("「你叫什么。」",
            "你报了个名字。",
            "他低头翻本子，翻到某一页，抬起头。",
            "「这个名字，」他说，「上个月也有人用过。」")
        },
        {
          key: "run",
          t: "转身就走",
          ok: L("你没有跑。",
            "你只是走，走得很快，拐进第一条巷子才跑起来。",
            "身后有人喊，但没有追。"),
          bad: L("你跑了三步，前面又拐出来一个。",
            "两只手按住你的肩膀。",
            "「跑什么。」他说，「跑就是有事。」")
        }
      ],
      rule: {
        bluffSkill: "嘴皮",
        runSkill: "体力",
        cleanLine: 40,
        arrestLine: 60,
        fine: { min: 30, max: 80 }
      }
    },

    fix: {
      name: "去打点",
      text: L("你把钱推过去。",
        "他没有马上收，先把桌上的本子合上。",
        "「多少。」",
        "你报了数。",
        "他数了一遍，抽出两张推回来：「多了。」",
        "「多的算下个月。」你说。",
        "他看了你一眼，把钱收下了。"),
      refuse: L("「你找错人了。」",
        "他把手从桌上收回去。",
        "「我这儿不办这个。」",
        "他说这话的时候，眼睛没看你。"),
      perPoint: 12,
      minCost: 120
    },

    decay: { perDay: 1 }
  };
})();
