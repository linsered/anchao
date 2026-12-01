/* ============================================================
   《暗潮》灰色玩法  data_gray2.js
   ------------------------------------------------------------
   ① 五级身份光谱（学生 → 打零工的 → 混熟的 → 说得上话的 → 有位置的）
      主角永远到不了"老大"级别。级别不显示在 UI 上。
   ② 八个地点的灰色活计：零活（级别 1）/ 有风险的活（级别 2）
      每个活计有判定、收益、代价、剧情钩子。
   ③ 消息：不卖钱，是钥匙——解锁对话或事件选项。
   ============================================================ */
(function () {
  var D = window.DATA = window.DATA || {};

  /* ---------- ① 五级身份光谱 ---------- */
  D.grayLadder = [
    { lv: 0, name: "学生", can: "只能看", how: "初始" },
    { lv: 1, name: "打零工的", can: "接零活", how: "完成 3 次零活" },
    { lv: 2, name: "混熟的", can: "接有风险的活", how: "某圈子好感 ≥40" },
    { lv: 3, name: "说得上话的", can: "能替人办事、压事", how: "完成 3 次风险活 + 好感 ≥60" },
    { lv: 4, name: "有位置的", can: "能替人担保、让人给面子", how: "某圈子好感 ≥70 + 一个 flag" }
  ];

  /* ---------- ② 八地点的灰色活计 ----------
     kind: gig 零活（lv1 可接）/ risk 风险活（lv2 可接）
     req: 额外门槛（技能/好感/其他）
     roll: 判定难度（走 tryAction，属性 vs 难度）
     pay: [最小, 最大]
     cost: 失败或成功的代价（heat/decency/压力/fav）
     hook: 剧情钩子（一句话，写在日志里）
  ---------------------------------------- */
  D.grayJobs = [
    /* —— 赌场 —— */
    {
      id: "gj_casino_clear", loc: "casino", kind: "gig", name: "清桌",
      desc: "把客人走后的桌子收拾干净，筹码归位。", hours: 2, pay: [25, 35],
      skill: "手巧", diff: 0, cost: {}, hook: "荷官说：「手别抖。桌上丢的东西，都得对上数。」"
    },
    {
      id: "gj_casino_watch", loc: "casino", kind: "gig", name: "看场",
      desc: "站在门口，看见有人闹事就喊人。", hours: 3, pay: [40, 60],
      skill: "胆量", diff: 1, cost: { 压力: 4 }, hook: "一晚上没什么事。你发现最难的是不打哈欠。"
    },
    {
      id: "gj_casino_companion", loc: "casino", kind: "risk", name: "押注陪坐",
      desc: "陪客人坐着，看他们赢、看他们输。抽一成。", hours: 4, pay: [60, 160],
      skill: "嘴皮", diff: 2, cost: { heat: 2, decency: -2 },
      hook: "有个输了的人一直看你。你没敢看他第二眼。"
    },
    {
      id: "gj_casino_book", loc: "casino", kind: "risk", name: "记账",
      desc: "把这一晚的进出记下来。数目不能错。", hours: 3, pay: [70, 90],
      skill: "脑子", diff: 2, cost: { heat: 3 },
      hook: "记到第三页，你看见一个名字被划掉了。划得很用力。"
    },

    /* —— 黑市 —— */
    {
      id: "gj_bm_stall", loc: "blackmarket", kind: "gig", name: "看摊",
      desc: "替人看一会儿摊子，有人来问就说不清楚。", hours: 2, pay: [18, 25],
      skill: "嘴皮", diff: 0, cost: {}, hook: "来了三个人问价，你都说不知道。他们居然买了。"
    },
    {
      id: "gj_bm_pass", loc: "blackmarket", kind: "gig", name: "递东西",
      desc: "把一个包从这头递到那头。别打开。", hours: 1, pay: [12, 20],
      skill: "手巧", diff: 0, cost: {}, hook: "包不重，但你一路都没敢晃。"
    },
    {
      id: "gj_bm_check", loc: "blackmarket", kind: "risk", name: "验货",
      desc: "看看这批东西对不对版。对不上要说话。", hours: 2, pay: [50, 90],
      skill: "眼力", diff: 2, cost: { heat: 3, decency: -1 },
      hook: "你发现有一件的编号不对。摊主看了你一眼，把那一件收回去了。"
    },
    {
      id: "gj_bm_guide", loc: "blackmarket", kind: "risk", name: "带路",
      desc: "带一个生面孔进来，别让他在里面乱走。", hours: 2, pay: [25, 40],
      skill: "胆量", diff: 2, cost: { heat: 2 },
      hook: "那个人一路都在记路。你假装没看见。"
    },

    /* —— 拳场 —— */
    {
      id: "gj_ring_spar", loc: "ring", kind: "gig", name: "陪练",
      desc: "戴上护具，让拳手练手。挨打是工作的一部分。", hours: 2, pay: [35, 50],
      skill: "体格", diff: 1, cost: { 体力: -10 }, hook: "你今天挨了十七下。拳手说：「你抗得住。」"
    },
    {
      id: "gj_ring_water", loc: "ring", kind: "gig", name: "递水",
      desc: "在回合之间递水、擦汗、递护齿。", hours: 2, pay: [20, 30],
      skill: "手巧", diff: 0, cost: {}, hook: "有个拳手的护齿是断的，他自己用线缝过。"
    },
    {
      id: "gj_ring_after", loc: "ring", kind: "risk", name: "赛后处理",
      desc: "把台上的血擦干净，把人扶下去。", hours: 2, pay: [50, 70],
      skill: "胆量", diff: 2, cost: { 压力: 8, heat: 2 },
      hook: "你扶的那个人一直在说胡话。他说的是别人的名字。"
    },
    {
      id: "gj_ring_errand", loc: "ring", kind: "risk", name: "押注跑腿",
      desc: "把钱和注单在两个场子之间跑一趟。", hours: 2, pay: [60, 100],
      skill: "体格", diff: 2, cost: { heat: 4 }, hook: "路上有人跟着你。你多绕了两条巷子。"
    },

    /* —— 夜总会 —— */
    {
      id: "gj_club_serve", loc: "club", kind: "gig", name: "送酒",
      desc: "端托盘，穿人群，别洒。", hours: 3, pay: [20, 30],
      skill: "手巧", diff: 0, cost: {}, hook: "有个客人多给了小费，说：「你手稳。」"
    },
    {
      id: "gj_club_watch", loc: "club", kind: "gig", name: "看场",
      desc: "站在角落，看有没有人喝多了动手。", hours: 4, pay: [35, 50],
      skill: "胆量", diff: 1, cost: { 压力: 3 }, hook: "今晚没人闹事。你看了四个小时别人的热闹。"
    },
    {
      id: "gj_club_talk", loc: "club", kind: "risk", name: "陪聊",
      desc: "陪客人说话。说什么都行，除了真话。", hours: 3, pay: [30, 200],
      skill: "嘴皮", diff: 2, cost: { heat: 2, decency: -3 },
      hook: "有个客人说了很多。你不知道哪句是真的，哪句是给你听的。"
    },
    {
      id: "gj_club_block", loc: "club", kind: "risk", name: "挡事",
      desc: "挡在门口，让不该进的人进不来。", hours: 2, pay: [60, 100],
      skill: "胆量", diff: 3, cost: { heat: 5, decency: -2 },
      hook: "那个人走的时候说：「记住你的脸了。」"
    },

    /* —— 当铺 —— */
    {
      id: "gj_pawn_shop", loc: "pawn", kind: "gig", name: "看店",
      desc: "有人来当东西就喊掌眼的。", hours: 3, pay: [22, 30],
      skill: "嘴皮", diff: 0, cost: {}, hook: "来了个当怀表的。你注意到表背刻着字。"
    },
    {
      id: "gj_pawn_wipe", loc: "pawn", kind: "gig", name: "擦柜台",
      desc: "玻璃柜要擦到能照见人。", hours: 2, pay: [12, 18],
      skill: "手巧", diff: 0, cost: {}, hook: "你擦到一半，看见柜子里有枚戒指内壁刻着字母。"
    },
    {
      id: "gj_pawn_appraise", loc: "pawn", kind: "risk", name: "掌眼学徒",
      desc: "替掌眼的先看一眼，说出个大概。", hours: 2, pay: [40, 80],
      skill: "眼力", diff: 2, cost: { heat: 2 },
      hook: "你说错了一次。掌眼的没纠正，只是把那件东西自己收了起来。"
    },
    {
      id: "gj_pawn_ledger", loc: "pawn", kind: "risk", name: "过账",
      desc: "把一笔账记在另一本册子上。", hours: 2, pay: [60, 90],
      skill: "脑子", diff: 3, cost: { heat: 4, decency: -2 },
      hook: "那本册子上的名字，有好几个你在码头听过。"
    },

    /* —— 诊所 —— */
    {
      id: "gj_clinic_pass", loc: "clinic", kind: "gig", name: "递器械",
      desc: "站在旁边，医生要什么递什么。", hours: 3, pay: [35, 45],
      skill: "手巧", diff: 1, cost: { 压力: 4 }, hook: "你看见了一次缝合。手一直没抖。"
    },
    {
      id: "gj_clinic_watch", loc: "clinic", kind: "gig", name: "望风",
      desc: "站在巷口，看见有人来就敲两下门。", hours: 3, pay: [25, 35],
      skill: "胆量", diff: 1, cost: {}, hook: "今晚没人来。你数了路过的车，一共十七辆。"
    },
    {
      id: "gj_clinic_night", loc: "clinic", kind: "risk", name: "接不明来路的病人",
      desc: "不问是谁，不问怎么伤的，只负责按住。", hours: 3, pay: [80, 140],
      skill: "胆量", diff: 3, cost: { heat: 5, 压力: 12 },
      hook: "那个人一直不肯摘帽子。医生的手很稳，你的不是。"
    },

    /* —— 码头 —— */
    {
      id: "gj_dock_night", loc: "dock", kind: "gig", name: "夜班卸货",
      desc: "从船到仓库，一趟一趟地搬。", hours: 4, pay: [70, 90],
      skill: "体格", diff: 1, cost: { 体力: -15 }, hook: "有人在你旁边说：「这批货，别问。」"
    },
    {
      id: "gj_dock_book", loc: "dock", kind: "gig", name: "记账",
      desc: "把进出码头的货记下来，箱子数不能差。", hours: 3, pay: [40, 60],
      skill: "脑子", diff: 1, cost: {}, hook: "你记到一箱，编号是重复的。"
    },
    {
      id: "gj_dock_guard", loc: "dock", kind: "risk", name: "押货",
      desc: "跟着一趟货，从码头到仓库，路上别出事。", hours: 4, pay: [100, 140],
      skill: "胆量", diff: 3, cost: { heat: 4 },
      hook: "路上有一辆车跟了你们三条街。到仓库门口，它拐弯走了。"
    },
    {
      id: "gj_dock_msg", loc: "dock", kind: "risk", name: "传话",
      desc: "把一句话从这条船传到那条船。话不能变。", hours: 2, pay: [25, 40],
      skill: "嘴皮", diff: 2, cost: { heat: 2 },
      hook: "那句话很短，你复述了三遍。对方听完只点了点头。"
    },

    /* —— 修车铺 —— */
    {
      id: "gj_repair_tool", loc: "repair", kind: "gig", name: "递工具",
      desc: "蹲在旁边，师傅说几号就递几号。", hours: 2, pay: [18, 25],
      skill: "手巧", diff: 0, cost: {}, hook: "你递错了三次。第四次递对了，师傅嗯了一声。"
    },
    {
      id: "gj_repair_wash", loc: "repair", kind: "gig", name: "洗车",
      desc: "把车洗到能照见人。", hours: 2, pay: [12, 20],
      skill: "手巧", diff: 0, cost: {}, hook: "洗到后座的时候，你看见座位底下有个东西。"
    },
    {
      id: "gj_repair_tune", loc: "repair", kind: "risk", name: "改车",
      desc: "把一辆车的记认都改掉。发动机号、漆色、车架号。", hours: 4, pay: [90, 130],
      skill: "手巧", diff: 3, cost: { heat: 5, decency: -3 },
      hook: "师傅说：「改完这辆，你就不能说见过它。」"
    }
  ];

  /* ---------- ③ 消息（不卖钱，是钥匙） ---------- */
  /* 玩家听到的消息会进 S.intel；有 key 的消息能解锁特定选项 */
  /* 注意：必须 concat，不能硬赋值 —— data_infolayer.js 已经先写了 4 条追问得来的消息 */
  D.intelDefs = (D.intelDefs || []).concat([
    { id: "intel_dock_schedule", name: "码头的船期", kind: "money", level: 2,
      text: "有批货逢单数日半夜靠岸，不报关。", unlock: "码头上多一个「等那条船」的选项" },
    { id: "intel_pawn_ledger", name: "当铺的第二本账", kind: "iron", level: 3,
      text: "当铺除了明账，还有一本记「过账」的。", unlock: "典当行可以问「过账」" },
    { id: "intel_bank_transfer", name: "三十年前的一笔转账", kind: "money", level: 4,
      text: "四十七万，收款方名字被划掉。", unlock: "银行查账时更容易查到东西" },
    { id: "intel_yajing_debt", name: "眼镜欠的债", kind: "iron", level: 2,
      text: "眼镜欠的不是钱，是一个人。", unlock: "可以和眼镜谈条件" },
    { id: "intel_quay_47", name: "那四十七道线", kind: "iron", level: 3,
      text: "仓库墙上的四十七道粉笔线，一道一个人。", unlock: "铁信日有额外选项" }
  ]);

  /* 判定：能不能接这个活 */
  D.grayGate = {
    1: { needGigs: 3, note: "完成 3 次零活就能升到这一级" },
    2: { needFav: 40, note: "某个圈子好感 ≥40" },
    3: { needRisks: 3, needFav: 60, note: "完成 3 次风险活 + 好感 ≥60" },
    4: { needFav: 70, needFlag: true, note: "好感 ≥70 + 一个 flag" }
  };
})();
