/* ============================================================
   《暗潮》传导机制  data_relay.js
   加载位置：data_interlude2.js 之后、engine.js 之前
   ------------------------------------------------------------
   设计依据：一件事要传下去，必须过三道闸门——
     ① 话题闸门：这事在不在传播者关心的话题里？
     ② 分量闸门：这事够不够格让他开口？
     ③ 渠道闸门：他有没有渠道传给下一个人？
   三道都过才传。大多数事过不了第二道，传一层就断。

   圈子：圈内传得快、失真小；跨圈要过闸门、传得慢、失真大。
   桥：只有少数人能跨圈。其他人不能跨圈。
   ============================================================ */
(function () {
  var D = window.DATA = window.DATA || {};

  /* ---------- 1. 五个圈子 ---------- */
  /* interest：这个圈子关心什么话题（话题闸门）
     gossip：传播意愿（0-1，分量闸门的概率系数） */
  D.relayCircles = {
    dock: {
      name: "码头圈",
      members: ["laozheng", "sansao", "n_dock_foreman", "n_smalldock_fisher", "n_smalldock_girl", "shou_ta", "n_warehouse_watch"],
      interest: ["money", "iron", "labor", "sea"],
      gossip: 0.55,
      note: "码头上的事，一个上午能传遍三个泊位。"
    },
    beijing: {
      name: "北境圈",
      members: ["baishu", "kerui", "daoba", "agui", "n_ring_bookie", "n_club_manager"],
      interest: ["money", "threat", "iron", "product"],
      gossip: 0.35,
      note: "北境的人话少，但每句话都有分量。"
    },
    police: {
      name: "警局圈",
      members: ["lu", "kelun", "n_police_clerk", "n_police_rookie"],
      interest: ["threat", "crime", "iron"],
      gossip: 0.45,
      note: "警局的消息不外流，流出来的都是有人故意的。"
    },
    campus: {
      name: "校方圈",
      members: ["principal", "dean", "headteacher", "chair", "coach", "school_doctor", "canteen_auntie"],
      interest: ["school", "threat", "reputation"],
      gossip: 0.6,
      note: "学校里的事传得最快，也最容易被说变形。"
    },
    nightlife: {
      name: "夜场圈",
      members: ["linyi", "xiaodie", "baiyeyue", "n_club_waiter", "n_bartender"],
      interest: ["money", "scandal", "product", "threat"],
      gossip: 0.65,
      note: "夜场没有秘密，只有还没被卖掉的秘密。"
    }
  };

  /* ---------- 2. 五个桥（能跨圈的人） ---------- */
  /* 只有这里列出的人可以跨圈；其他人只能在圈内传。 */
  D.relayBridges = [
    { npc: "kerui", name: "克瑞斯", across: ["dock", "beijing", "nightlife"], cost: "帮派中间人，两头都说话" },
    { npc: "yanjing", name: "眼镜", across: ["beijing", "blackmarket"], cost: "北境与黑市之间的技术口" },
    { npc: "lu", name: "陆警官", across: ["police", "campus"], cost: "警局会漏，但只漏他愿意漏的" },
    { npc: "luowei", name: "罗维尔", across: ["campus", "cityhall"], cost: "校方到市政厅的传声筒" },
    { npc: "sansao", name: "三嫂", across: ["dock", "nightlife"], cost: "码头的女主人，夜场也给她面子" }
  ];

  /* ---------- 3. 事件分级 ---------- */
  /* L1 不传；L2 圈内 1-2 层；L3 跨圈 2-3 层；L4 能到白叔 */
  D.relayLevels = {
    1: { name: "日常", maxHops: 0, crossCircle: false, note: "鸡毛蒜皮，不传" },
    2: { name: "圈子内", maxHops: 2, crossCircle: false, note: "某圈子有分量，传一两层就断" },
    3: { name: "跨圈", maxHops: 3, crossCircle: true, note: "涉及两个圈子，过闸门才传得动" },
    4: { name: "高层", maxHops: 4, crossCircle: true, note: "涉及北境/铁信/K先生，能到白叔" }
  };

  /* ---------- 4. 失真滤镜（按传播者立场改写消息） ---------- */
  /* 传三层必失真。方向取决于传播者是谁。 */
  D.relayDistort = {
    laozheng: { style: "事实", rewrite: function (t) { return t; } },
    sansao: { style: "护短", rewrite: function (t) { return t.replace(/打了|揍了|动了手/g, "挡了一下") + "（三嫂说的时候，把话往轻里说）"; } },
    kerui: { style: "生意", rewrite: function (t) { return t + "（克瑞斯记住的是这事值多少钱）"; } },
    luowei: { style: "爱吹", rewrite: function (t) { return t.replace(/帮|搭手/g, "摆平了") + "（罗维尔说的时候，添了三分）"; } },
    yanjing: { style: "怕事", rewrite: function (t) { return t + "（眼镜说的时候，声音压得很低）"; } },
    dean: { style: "规矩", rewrite: function (t) { return t + "（教导主任只记住了「违纪」两个字）"; } },
    canteen_auntie: { style: "街坊", rewrite: function (t) { return t + "（打饭阿姨说完，又叹了口气）"; } }
  };

  /* ---------- 5. 白叔只收四类事 ---------- */
  /* 除这四类，其他事到他那一步就断，他"不知道"。 */
  D.relayBaishuFilter = {
    money: "和北境的钱有关",
    iron: "和铁信旧事有关",
    threat: "有人明显在威胁北境",
    own: "他自己经手的事"
  };

  /* ---------- 6. 话题判定 ---------- */
  /* kind → 哪些圈子关心 */
  D.relayTopics = {
    money: ["dock", "beijing", "nightlife"],
    iron: ["dock", "beijing", "police"],
    threat: ["beijing", "police", "campus", "nightlife"],
    labor: ["dock"],
    sea: ["dock"],
    crime: ["police"],
    school: ["campus"],
    reputation: ["campus"],
    scandal: ["nightlife"],
    product: ["beijing", "nightlife"],
    kindness: [],     // 帮陌生人这种小事：没有任何圈子关心 → 永远传不出去
    daily: []         // 打工/吃饭/洗澡：不传
  };

  /* ---------- 7. 几个典型事件的传播模板 ---------- */
  /* 供剧情/系统调用：relayPublish(templateId) */
  D.relayTemplates = [
    { id: "help_move", level: 1, kind: "kindness", text: "你帮老郑搬了半船货。" },
    { id: "work_shift", level: 1, kind: "daily", text: "你在码头干了夜班。" },
    { id: "help_moer_win", level: 2, kind: "labor", text: "你在拳场帮莫尔撑住了场面。", origin: "moer" },
    { id: "school_fight", level: 2, kind: "school", text: "你在学校和人动了手。", origin: "dean" },
    { id: "carry_goods", level: 3, kind: "money", text: "你替三嫂押了一趟货。", origin: "sansao" },
    { id: "change_car", level: 3, kind: "product", text: "你替人改了一辆车。", origin: "gudong" },
    { id: "blackmarket_hands", level: 3, kind: "threat", text: "你在黑市动了手。", origin: "agui" },
    { id: "touch_beijing", level: 4, kind: "threat", text: "你动了北境的人。", origin: "baishu" },
    { id: "find_ledger", level: 4, kind: "iron", text: "有人在打听四十年前那批货的账。", origin: "shou_ta" }
  ];
})();
