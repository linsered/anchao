/* ============================================================
   《暗潮》传导系统 v2  data_relay2.js
   ------------------------------------------------------------
   上一版的问题：用概率抽圈子，等于把传导做成随机事件。
   真实的传导是确定的——"传几层、传给谁、在哪断"都是设计好的。

   本版：每条事件自带 chain（明确链路），传导按链走，不用抽签。
   白叔不是"终点"，是"闸门"：大多数事根本到不了他面前。

   三道闸门（写在各条链的 stopReason 里，让设计意图可读）：
     ① 话题闸门 —— 这事在不在传播者关心的话题里
     ② 分量闸门 —— 这事够不够格让他开口
     ③ 渠道闸门 —— 他有没有渠道传给下一个人
   ============================================================ */
(function () {
  var D = window.DATA = window.DATA || {};

  /* ============================================================
     15 条事件链（按级别分层），每条都写明"在哪断、为什么断"
     ============================================================ */
  D.relayChains = [

    /* ---------- L1 日常：不传 ---------- */
    {
      id: "rl_help_stranger", level: 1, kind: "kindness",
      text: "你帮一个陌生摊贩搬了货。",
      chain: [],
      note: "陌生人不认识你，也不会专门去告诉谁。只影响他自己对你的态度。",
      effects: {}
    },
    {
      id: "rl_formal_at_dock", level: 1, kind: "daily",
      text: "你穿正式装去了码头。",
      chain: [{ npc: "laozheng", delay: 0, text: "老郑看了你一眼：「今天穿得挺讲究。」" }],
      note: "穿衣服是日常，不值得传。只有老郑这一句。",
      effects: {}
    },

    /* ---------- L2 圈子内：传 1-2 层就断 ---------- */
    {
      id: "rl_help_moer", level: 2, kind: "labor",
      text: "你帮莫尔处理了赌场里闹事的人。",
      chain: [
        { npc: "moer", delay: 0, text: "「那孩子挺有种，敢上手。」" },
        { npc: "daoba", delay: 1, text: "「行，那孩子我看一眼。」" }
      ],
      note: "刀疤不会报给白叔——赌场里谁打架，不是北境的事。",
      effects: { fav: { moer: 8, daoba: 2 } }
    },
    {
      id: "rl_carry_dock", level: 2, kind: "labor",
      text: "你帮三嫂押了一次货。",
      chain: [
        { npc: "sansao", delay: 1, text: "「那孩子押货挺稳。」" },
        { npc: "laozheng", delay: 2, text: "「三嫂说那孩子稳当。」" }
      ],
      note: "押货是码头日常，三嫂不会专门报给克瑞斯。",
      effects: { fav: { sansao: 5, laozheng: 2 } }
    },
    {
      id: "rl_ring_win", level: 2, kind: "labor",
      text: "你在拳场打赢了一场。",
      chain: [
        { npc: "daoba", delay: 0, text: "「那孩子赢了，打得不错。」" },
        { npc: "moer", delay: 0, text: "「那孩子能打。」" },
        { npc: "fengwu", delay: 1, text: "「能打的人多。」" }
      ],
      note: "冯五不会报给白叔——「能打」的人多了，这不叫事。",
      effects: { fav: { daoba: 5, moer: 5, fengwu: 3 } }
    },
    {
      id: "rl_blackmarket_fight", level: 2, kind: "threat",
      text: "你在黑市跟人动了手。",
      chain: [
        { npc: "n_blackmarket_dealer", delay: 0, text: "「黑市有人动手，疤脸压下来了。」" },
        { npc: "agui", delay: 1, text: "「黑市出了点事。」" },
        { npc: "kerui", delay: 1, text: "（他记下了，但没报。）" }
      ],
      note: "黑市打架是常事，克瑞斯不报。除非后来发现动手的人针对北境的货。",
      effects: { fav: { agui: -3, kerui: -2 } }
    },
    {
      id: "rl_help_xiaodie", level: 2, kind: "scandal",
      text: "你在夜总会帮小蝶挡了客人。",
      chain: [
        { npc: "xiaodie", delay: 0, text: "「那孩子帮我挡了。」" },
        { npc: "linyi", delay: 1, text: "「那孩子不错。」" }
      ],
      note: "这是夜场的私事，林姨不会报给克瑞斯。",
      effects: { fav: { xiaodie: 8, linyi: 5 } }
    },
    {
      id: "rl_school_fight", level: 2, kind: "school",
      text: "你在校门口跟人打了架。",
      /* 两条线并行，不是串成一条：
         ① 校方圈内：教导主任 → 校长（到此为止，市政厅不会知道细节）
         ② 校方圈 → 市政圈：罗维尔跟他爸提了一句 → 市政厅记一笔（止于市政厅） */
      chain: [
        { npc: "dean", delay: 0, text: "「有个孩子在校门口打架。」" },
        { npc: "principal", delay: 0, text: "（他记了一笔，压下了。这事到不了了。）" },
        { npc: "luowei", delay: 0, text: "「我们学校有个孩子能打。」", branch: true },
        { npc: "n_cityhall_front", delay: 1, text: "（市政厅的收文簿上多了一行，没人细看。）" }
      ],
      note: "学校打架是校方的事。市政厅可能知道，但不会报到北境。",
      effects: { rep: { campus: -5 }, fav: { luowei: 3, chair: 1 } }
    },

    /* ---------- L3 跨圈：传 2-3 层，跨圈要过闸门 ---------- */
    {
      id: "rl_help_police", level: 3, kind: "threat",
      text: "你把一条案子线索给了陆警官。",
      chain: [
        { npc: "lu", delay: 3, text: "「那孩子给了条线索。」" },
        { npc: "kelun", delay: 2, text: "（他记下了，没往下传。）" },
        { npc: "kerui", delay: 4, text: "「那孩子在帮警局。」", toBaishu: true }
      ],
      note: "案子若跟北境有关，这是 L4 的事——所以最后这一跳能到白叔。",
      effects: { rep: { police: 5, beijing: -3 }, fav: { lu: 5, kerui: -2 } }
    },
    {
      id: "rl_refuse_baishu", level: 3, kind: "own", directToBaishu: true,
      text: "白叔让你做一件事，你拒绝了。",
      chain: [
        { npc: "baishu", delay: 0, text: "「那孩子没接。」", self: true },
        { npc: "yanjing", delay: 0, text: "「那孩子没接白叔的活。」" },
        { npc: "agui", delay: 1, text: "「听说那孩子没接白叔的活。」" },
        { npc: "kerui", delay: 1, text: "「你胆子不小。」" }
      ],
      note: "白叔自己的事，他不用「传」，他直接就知道。",
      effects: { fav: { baishu: -3, kerui: 3, yanjing: 2 } }
    },
    {
      id: "rl_dock_for_police", level: 3, kind: "threat",
      text: "你在码头帮警局查案。",
      chain: [
        { npc: "lu", delay: 3, text: "「那孩子在码头帮了忙。」" },
        { npc: "sansao", delay: 3, text: "「那孩子最近跟警局走得近。」", from: "dock_rumor" },
        { npc: "kerui", delay: 0, text: "「那孩子在码头帮警局。」", toBaishu: true }
      ],
      note: "在自己人地盘上帮外人 —— 这是 L4 的事，能到白叔。",
      effects: { rep: { beijing: -3 }, fav: { sansao: -5, lu: 5 } }
    },
    {
      id: "rl_bet_fixed", level: 3, kind: "money",
      text: "你在赌场发现有人出千，告诉了莫尔。",
      chain: [
        { npc: "moer", delay: 0, text: "「那孩子眼尖，看出有人出千。」" },
        { npc: "daoba", delay: 1, text: "「查一下出千的人是谁。」" },
        { npc: "baishu", delay: 2, text: "「赌场有人出千，是北岸的人。」", from: "beijing_side" }
      ],
      note: "出千的人跟北岸有关 —— 这就成了 L4 的事。",
      effects: { fav: { moer: 5, daoba: 5 }, baishuImpressed: true }
    },

    /* ---------- L4 高层：能到白叔 ---------- */
    {
      id: "rl_dig_ledger", level: 4, kind: "iron", directToBaishu: true,
      text: "你在翻北境的旧账。",
      chain: [
        { npc: "n_blackmarket_dealer", delay: 0, text: "「有人在翻旧账。」", toBaishu: true },
        { npc: "baishu", delay: 2, text: "「你在找什么？」", confront: true }
      ],
      note: "翻旧账是北境的禁区。白叔直接介入，你会被盯上。",
      effects: { flag: "baishu_watching" }
    },
    {
      id: "rl_ask_iron", level: 4, kind: "iron", directToBaishu: true,
      text: "你在打听铁信的事。",
      chain: [
        { npc: "laozheng", delay: 0, text: "（他没传，但记下了。）" },
        { npc: "sansao", delay: 1, text: "「那孩子在打听以前的事。」" },
        { npc: "kerui", delay: 0, text: "「那孩子在打听铁信。」", toBaishu: true }
      ],
      note: "铁信是北境的禁区 —— 三条渠道同时收紧。",
      effects: { fav: { sansao: -3, kerui: -2 }, flag: "baishu_watching" }
    },
    {
      id: "rl_hit_beijing", level: 4, kind: "threat", directToBaishu: true,
      text: "你打了北境的人。",
      chain: [
        { npc: "fengwu", delay: 0, text: "（被打的人报给了冯五。）" },
        { npc: "baishu", delay: 0, text: "（冯五当天就报上去了。）", self: true }
      ],
      note: "动北境的人 —— 没有闸门，直通。",
      effects: { rep: { beijing: -10 }, fav: { baishu: -5 }, flag: "baishu_watching" }
    }
  ];

  /* ---------- 白叔只收四类事（闸门定义） ---------- */
  D.baishuGate = {
    money: "和北境的钱有关（账目异常、有人动北境的货、有人欠北境的钱）",
    iron: "和铁信旧事有关（有人翻旧账、有人打听清算、有人提到 K 先生）",
    threat: "有人明显在威胁北境（警局查北境、码头有人串联、有人动了北境的人）",
    own: "他自己经手的事（他让你做的事，你做没做、做没做成）"
  };

  /* ---------- 三类事件的"分量"说明（给玩家/调试看） ---------- */
  D.relayLevelDesc = {
    1: "日常。鸡毛蒜皮，不传。",
    2: "圈子内。某个圈子里有分量，传一两层就断。",
    3: "跨圈。涉及两个圈子，过闸门才传得动。",
    4: "高层。涉及北境/铁信/K 先生，能到白叔。"
  };
})();
