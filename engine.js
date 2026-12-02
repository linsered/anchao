/* ============================================================
   《暗潮》网页游戏 —— 引擎（纯逻辑，不触碰 DOM）
   状态 / 时间天气季节 / 地图导航 / 行动 / 技能 / 打工 /
   NPC交互与好感 / 随机事件与奇遇 / 任务系统 / 主线 / 结局 / 存档
   所有界面交互通过 ui.js 调用本引擎，引擎只负责“状态与规则”。

   ==== 文件地图（按顺序，搜索右侧关键词可定位）====
     § 工具与状态        clamp / freshState / migrate / save / load
     § 时间与推进        beginDay / advance / forceSleep
     § 状态与技能        blockedByState / growSkill / dailyTrainDecay / growthCoeff
     § 世界数据          sceneText / timetableOf / npcLoc / npcWhere
     § 社交核心          fav / addFav / pickChat / pickGiftReact / npcAct
     § 支线与主线        startSidequest / continueSidequest / playArc
     § 打工与地图        work / go / explore
     § 穿搭              ensureWardrobe / recalcOutfit / npcOutfitReact / buyItem
     § 事件与抉择        choose / maybeRandomEvent / tryChance
     § 一、经济体系      econDef / settleWallets / askMoneyState / decencyGate
     § 二、政治文化      ensurePolity / addRep / polityTick / checkReq / chooseRoute
     § 三、学校体系      ensureSchool / todayPeriods / attendPeriod / schoolDailyTick
     § 框架统一层        unifyNpcVoice / unifyNpcTier / 数据完整性守卫
     § 启动自检          selfCheck()
     § 公开 API          window.Engine = { ... }

   分层约定：数据层（data_*.js）只提供常量与文案；本文件只做状态与规则；
   ui.js 只做渲染与事件绑定。三者不得互相越界。
   ============================================================ */
(function () {
  "use strict";
  var D = (typeof DATA !== "undefined") ? DATA : {};

  /* ---------------- 工具 ---------------- */
  var rnd = Math.random;
  function ri(a, b) { return Math.floor(rnd() * (b - a + 1)) + a; }
  function pick(arr) { return arr[Math.floor(rnd() * arr.length)]; }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  var WEATHERS = [
    { name: "晴", p: 35 }, { name: "多云", p: 25 }, { name: "小雨", p: 15 },
    { name: "大雨", p: 10 }, { name: "雾", p: 10 }, { name: "雷暴", p: 5 }
  ];
  function rollWeather() { var r = rnd() * 100, acc = 0; for (var i = 0; i < WEATHERS.length; i++) { acc += WEATHERS[i].p; if (r <= acc) return WEATHERS[i].name; } return "晴"; }
  var SEASONS = ["春", "夏", "秋", "冬"];
  function seasonOf(day) { return SEASONS[Math.floor((day - 1) / 90) % 4]; }
  function blockOf(min) {
    if (min >= 300 && min < 540) return "清晨";
    if (min >= 540 && min < 720) return "上午";
    if (min >= 720 && min < 840) return "中午";
    if (min >= 840 && min < 1020) return "下午";
    if (min >= 1020 && min < 1140) return "傍晚";
    if (min >= 1140 && min < 1380) return "夜晚";
    if (min >= 1380 || min < 120) return "深夜";
    return "凌晨";
  }
  function fmtTime(min) {
    min = ((min % 1440) + 1440) % 1440;
    var h = Math.floor(min / 60), m = min % 60;
    return (h < 10 ? "0" : "") + h + ":" + (m < 10 ? "0" : "") + m;
  }
  function weekdayOf(day) { return ((day - 1) % 7) + 1; }
  var WK = ["", "周一", "周二", "周三", "周四", "周五", "周六", "周日"];

  /* ---------------- 存储（兼容浏览器 / Node 测试） ---------------- */
  var memoryStore = {};
  var storage = (typeof localStorage !== "undefined") ? localStorage : {
    getItem: function (k) { return memoryStore[k] != null ? memoryStore[k] : null; },
    setItem: function (k, v) { memoryStore[k] = String(v); },
    removeItem: function (k) { delete memoryStore[k]; }
  };

  /* ---------------- 状态 ---------------- */
  var S = null;
  var ui = { view: "title", npc: null, npcLine: null, event: null, eventFrom: null, district: "oldharbor", questTab: "主线", outfit: false };

  function freshState(name, gender) {
    return {
      /* 名字统一在这里收口：去首尾空格，全空就用「孩子」。
         别指望调用方都记得 trim——UI 改了、别处调用就漏了。 */
      name: String(name || "").trim() || "孩子",
      gender: gender || "ta",
      day: 1, minute: 360,   // 06:00 醒（必须与 DAY_START 一致，否则开局 7 点、睡醒 6 点）
      weather: rollWeather(),
      stats: { 体力: 100, 压力: 0, 清洁: 100, 饱食: 100 },
      injury: "无伤",
      money: 200, dirty: 0,   // dirty 已废弃（灰钱取消），保留字段仅为兼容旧档
      bank: { deposit: 0, loan: 0, loanRate: 0, loanDay: 0, lastSettle: 1, history: [] },
      gray: { gigs: 0, risks: 0, level: 0, done: {} },
      intel: {},
      knowledge: {},   // 你从谁那里听说了什么（信息分层）
      docs: {},        // 你手里有几份卢先生的文书（文书痕迹）
      crackSeen: {},   // 已经看过的裂缝剧情
      crackQueue: [],  // 待看的裂缝剧情
      togetherSeen: {}, // 一起做过的事
      relSeen: {},     // 关系节点看过哪些
      relQueue: [],    // 待看的关系节点
      echoSeen: {},    // 前后呼应进度
      echoQueue: [],   // 待看的呼应
      viewHeard: {},   // 你听过谁怎么评价谁（"从|到" 为键，听过就不再重复说）
      festDone: {},    // 节日限时活动做过哪些（"天|节日|序号" 为键，当天不重复）
      home: { rooms: {}, soloSeen: {}, visitDay: {}, visitCount: {}, lastVisit: 0, clashes: [] },  // 家：改建 / 独处看过 / 来访
      /* 生活技能：独立于六项主技能。主技能决定「你能不能」，
         生活技能决定「你一个人过得好不好」。 */
      life: { cook: 0, craft: 0, fish: 0 },
      lifeBag: { dish: 0, goodDish: 0, motherDish: 0, gadget: 0, fakeDoc: 0, fishNormal: 0, fishGood: 0 },
      lifeSeen: {},
      /* 死神支线：进度 / 六件失传之物 / 埋点 / 仪式 */
      /* 神殿发掘链：每座神殿的进度与计次 */
      /* 收集品：拿到过的 + 摆上墙的 */
      collect: { got: {}, shown: {} },
      sideChurch: { wo: 0, helan: 0, vik: 0, mara: 0, sorn: 0 },
      templeChain: { wo: 0, helan: 0, vik: 0, mara: 0, sorn: 0, nameless: 0 },
      templeTimes: {},
      deathQ: {
        act: 0,            // 0 未开始 1 读书 2 找六件 3 凑齐 4 复活
        relics: {},        // 已得到的失传之物
        hints: {},         // 触发过的「祂在看」埋点
        favDone: {},       // 100+ 走过的节点
        ending: null,      // 最后选了哪个结局
        laid: 0,           // 六件东西摆开了几件
        ritualDone: false,
        godGender: null,   // 复活时玩家选的
        godName: null      // 复活时玩家起的
      },
      blackBook: { found: false, read: 0, traces: {}, discarded: false },
      faith: { wo: 0, helan: 0, vik: 0, mara: 0, sorn: 0, jing: 0, nameless: 0 },
      faithLast: { wo: 0, helan: 0, vik: 0, mara: 0, sorn: 0, jing: 0, nameless: 0 },  // 上次去是哪天
      faithDev: null,      // 献给过哪一位（供奉）
      church: {
        joined: false,     // 来过没有
        faith: 0,          // 心里的信（0-100）
        followers: 0,      // 信徒数
        leader: false,     // 站上去了没有
        preach: null,      // 布道方向
        secrets: {},       // 听过的秘密
        leverage: 0,       // 手里的把柄
        politics: null,    // 站了哪一边
        buff: 0,           // 希望 buff 到哪天
        donations: 0       // 累计捐款
      },
      biz: {
        clinic: { stage: 0, since: 0, lastWeek: -1, weeks: 0, fame: 0, specialDone: {} },
        ring:   { stage: 0, since: 0, lastWeek: -1, weeks: 0, fame: 0, specialDone: {} },
        fence:  { stage: 0, since: 0, lastWeek: -1, weeks: 0, fame: 0, specialDone: {} }
      },
      fix: { unionHall: 0, dockyard: 0, unionClean: 0, dockHelp: 0, dockClients: 0 },
      titles: {
        current: null,      // 现在的头衔 id
        since: 0,          // 什么时候挂上的
        streak: 0,         // 连续多少天不达标
        seen: {},          // 挂过的头衔（不重复播报）
        counts: { loading: 0, northJob: 0, refused: 0 },
        helped: {},        // 好感到过 20 的人（算「帮过」）
        lastAsk: 0         // 上次遇到求助是哪天
      },
      welfare: { seen: false, tier: null, since: 0, paidTotal: 0, countMonth: 0, lastPayMonth: -1, workIncomeMonth: 0, declaredDead: false, stopped: null, stoppedDay: 0, refunded: 0, annualDay: 0 },  // 社会福利
      skills: { 体格: 1.0, 嘴皮: 1.0, 手巧: 1.0, 脑子: 2.0, 胆量: 1.0, 魅力: 1.0 },
      outfit: clone(D.outfits.initial),
      warmth: 2, breath: 3, style: "休闲", dressBonus: 0,
      loc: "home",
      fav: {},
      met: {},
      inventory: [],
      flags: {},
      mainClues: [],
      main: { stage: 0, lastStageDay: 0, homeFound: {}, arcSeen: {}, fork: null, beatSeen: {} },
      quests: {},
      eventsDone: {},
      eventCooldown: {},
      chanceDone: {},
      log: [],
      ending: null,
      endingVariant: null,
      seenEpilogue: {},
      fsPlanted: {},
      fsPaid: {},
      sceneSeen: {},
      encounterSeen: {},   // 偶遇记录：locId → { npcId: true }（该地点是否已与某人初见）
      wanderLast: {},      // 各地点上一次闲逛用的段落下标（避免连续重复）
      wardrobe: [],        // 已拥有的衣物（商店购买 + 他人赠送）
      worn: {},            // 当前穿着：slot → 衣物对象（覆盖 outfit）
      giftsGot: {},        // 已收到的赠送衣物 id
      restCount: 0,
      warnings: [],
      wallets: {},        // 每个 NPC 的钱包（现金随时间和剧情变动）
      school: null,       // 学生档案（平时分/豁免/竞赛），首次用时初始化
      // —— 恋爱系统 ——
      lovers: [],         // 已成恋人的 npcId（可多个）
      courting: {},       // 表白成功前的交往标记
      confessTried: {},   // 表白记录
      favStorySeen: {},   // 已解锁的好感剧情
      plotFav: {},        // 由剧情（主线/支线/奇遇共同经历）累计的好感，用于展示"羁绊"
      dates: [],          // 约会历史
      dateCount: {},      // 每人约会次数
      lastDateDay: 0,
      gifts: {},
      romanceUI: null,
      hotelStay: null,    // 酒店房态：{ npc, day0, slept, paid } —— 进行中时对方按"请假"处理
      deco: null,         // 退相干世界（首次进入时初始化，见 ensureDeco）
      inst: null,         // 封闭场所（医院/精神病院/监狱），见 ensureInst
      // —— 政治文化系统 ——
      polity: {
        rep: {},          // 势力声望：factionId → -100~100
        heat: 0,          // 通缉度 0~100
        decency: 30,      // 体面 0~100
        culture: {},      // 区域文化认同：districtId → 0~100
        opinion: 0,       // 舆论 -100~100
        power: {},        // 势力值覆盖：factionId → 0~100（缺省用 D.factions 的初始值）
        mood: {},         // 区域民意覆盖
        lastMeet: {}      // 各势力上次接触的天数（用于衰减）
      }
    };
  }

  /* ---------------- 状态迁移（兼容旧存档） ---------------- */
  /* ---------------- 存档迁移：注册框架 ----------------
     migrate() 主体只保留"字段兜底"（集中一处，一眼看完）。
     各系统的"结构性迁移"一律 registerMigrate(name, fn) 独立注册，
     migrate() 末尾统一执行。单个迁移失败只告警，不拖垮整份存档。 */
  var migrations = [];
  function registerMigrate(name, fn) { migrations.push({ name: name, fn: fn }); }
  function runMigrations(st) {
    for (var i = 0; i < migrations.length; i++) {
      try { migrations[i].fn(st); }
      catch (e) {
        if (typeof console !== "undefined" && console.warn) {
          console.warn("[暗潮·迁移] " + migrations[i].name + " 失败：", e);
        }
      }
    }
  }

  function migrate(st) {
    if (!st) return st;
    if (!st.main) st.main = { stage: 0, lastStageDay: 0, homeFound: {} };
    if (!st.main.homeFound) st.main.homeFound = {};
    if (!st.main.arcSeen) st.main.arcSeen = {};
    if (!st.main.beatSeen) st.main.beatSeen = {};
    if (st.main.fork === undefined) st.main.fork = null;
    if (!st.quests) st.quests = {};
    if (!st.eventsDone) st.eventsDone = {};
    if (!st.eventCooldown) st.eventCooldown = {};
    if (!st.chanceDone) st.chanceDone = {};
    if (!st.flags) st.flags = {};
    if (st.hotelStay === undefined) st.hotelStay = null;
    if (!st.met) st.met = {};
    if (!st.seen) st.seen = {};
    if (!st.readSeen) st.readSeen = {};
    if (!st.fav) st.fav = {};
    if (!st.skills) st.skills = {};
    if (!st.stats) st.stats = { 体力: 100, 压力: 0, 清洁: 100, 饱食: 100 };
    if (!st.inventory) st.inventory = [];
    if (!st.mainClues) st.mainClues = [];
    if (!st.knowledge) st.knowledge = {};
    if (!st.docs) st.docs = {};
    if (!st.crackSeen) st.crackSeen = {};
    if (!st.crackQueue) st.crackQueue = [];
    if (!st.togetherSeen) st.togetherSeen = {};
    if (!st.relSeen) st.relSeen = {};
    if (!st.relQueue) st.relQueue = [];
    if (!st.echoSeen) st.echoSeen = {};
    if (!st.echoQueue) st.echoQueue = [];
    if (!st.viewHeard) st.viewHeard = {};
    if (!st.festDone) st.festDone = {};
    if (!st.home) st.home = { rooms: {}, soloSeen: {}, visitDay: {}, visitCount: {}, lastVisit: 0, clashes: [] };
    if (!st.home.rooms) st.home.rooms = {};
    if (!st.home.soloSeen) st.home.soloSeen = {};
    if (!st.home.visitDay) st.home.visitDay = {};
    if (!st.home.clashes) st.home.clashes = [];
    if (!st.home.visitCount) st.home.visitCount = {};
    if (!st.life) st.life = { cook: 0, craft: 0, fish: 0 };
    if (!st.lifeBag) st.lifeBag = { dish: 0, goodDish: 0, motherDish: 0, gadget: 0, fakeDoc: 0, fishNormal: 0, fishGood: 0 };
    if (!st.lifeSeen) st.lifeSeen = {};
    if (!st.collect) st.collect = { got: {}, shown: {} };
    if (!st.collect.got) st.collect.got = {};
    if (!st.collect.shown) st.collect.shown = {};
    if (!st.sideChurch) st.sideChurch = { wo: 0, helan: 0, vik: 0, mara: 0, sorn: 0 };
    if (!st.templeChain) st.templeChain = { wo: 0, helan: 0, vik: 0, mara: 0, sorn: 0, nameless: 0 };
    if (!st.templeTimes) st.templeTimes = {};
    /* 神的性别从存档里来 */
    try { syncNamelessGender(); } catch (err) {}
    if (!st.deathQ) st.deathQ = { act: 0, relics: {}, hints: {}, ritualDone: false, godGender: null, godName: null };
    if (!st.deathQ.relics) st.deathQ.relics = {};
    if (!st.deathQ.favDone) st.deathQ.favDone = {};
    if (st.deathQ.laid == null) st.deathQ.laid = 0;
    if (!st.deathQ.hints) st.deathQ.hints = {};
    if (!st.blackBook) st.blackBook = { found: false, read: 0, traces: {}, discarded: false };
    if (!st.faith) st.faith = { wo: 0, helan: 0, vik: 0, mara: 0, sorn: 0, jing: 0, nameless: 0 };
    if (!st.faithLast) st.faithLast = { wo: 0, helan: 0, vik: 0, mara: 0, sorn: 0, jing: 0, nameless: 0 };
    ["wo", "helan", "vik", "mara", "sorn", "jing", "nameless"].forEach(function (g) {
      if (st.faith[g] == null) st.faith[g] = 0;
      if (st.faithLast[g] == null) st.faithLast[g] = 0;
    });
    if (!st.church) st.church = { joined: false, faith: 0, followers: 0, leader: false, preach: null, secrets: {}, leverage: 0, politics: null, buff: 0, donations: 0 };
    if (!st.church.secrets) st.church.secrets = {};
    if (!st.biz) st.biz = {
      clinic: { stage: 0, since: 0, lastWeek: -1, weeks: 0, fame: 0, specialDone: {} },
      ring:   { stage: 0, since: 0, lastWeek: -1, weeks: 0, fame: 0, specialDone: {} },
      fence:  { stage: 0, since: 0, lastWeek: -1, weeks: 0, fame: 0, specialDone: {} }
    };
    ["clinic", "ring", "fence"].forEach(function (k) {
      if (!st.biz[k]) st.biz[k] = { stage: 0, since: 0, lastWeek: -1, weeks: 0, fame: 0, specialDone: {} };
      if (!st.biz[k].specialDone) st.biz[k].specialDone = {};
    });
    if (!st.fix) st.fix = { unionHall: 0, dockyard: 0, unionClean: 0, dockHelp: 0, dockClients: 0 };
    if (!st.titles) st.titles = { current: null, since: 0, streak: 0, seen: {}, counts: { loading: 0, northJob: 0, refused: 0 }, helped: {}, lastAsk: 0 };
    if (!st.titles.counts) st.titles.counts = { loading: 0, northJob: 0, refused: 0 };
    if (!st.titles.helped) st.titles.helped = {};
    if (!st.titles.seen) st.titles.seen = {};
    if (!st.welfare) st.welfare = { seen: false, tier: null, since: 0, paidTotal: 0, countMonth: 0, lastPayMonth: -1, workIncomeMonth: 0, declaredDead: false, stopped: null, stoppedDay: 0, refunded: 0, annualDay: 0 };
    if (st.welfare.lastPayMonth == null) st.welfare.lastPayMonth = -1;
    if (st.welfare.workIncomeMonth == null) st.welfare.workIncomeMonth = 0;
    if (!st.gray) st.gray = { gigs: 0, risks: 0, level: 0, done: {} };
    if (!st.bank) st.bank = { deposit: 0, loan: 0, loanRate: 0, loanDay: 0, lastSettle: 1, history: [] };
    if (!st.intel) st.intel = {};
    if (!st.log) st.log = [];
    if (!st.wallets) st.wallets = {};
    if (st.school === undefined) st.school = null;
    if (!st.seenEpilogue) st.seenEpilogue = {};
    if (!st.fsPlanted) st.fsPlanted = {};
    if (!st.fsPaid) st.fsPaid = {};
    if (!st.sceneSeen) st.sceneSeen = {};
    if (!st.encounterSeen) st.encounterSeen = {};
    if (!st.wanderLast) st.wanderLast = {};
    if (!st.wardrobe) st.wardrobe = [];
    if (!st.worn) st.worn = {};
    if (st.dressBonus === undefined) st.dressBonus = 0;
    if (!st.wallets) st.wallets = {};
    if (!st.giftsGot) st.giftsGot = {};
    if (st.restCount === undefined) st.restCount = 0;
    if (!st.warnings) st.warnings = [];
    if (st.ending === undefined) st.ending = null;
    if (st.endingVariant === undefined) st.endingVariant = null;
    if (st.ap !== undefined) delete st.ap;  // 行动点已废弃，改用真实小时制
    // （恋爱系统的迁移已注册为 "romance"，见下方 registerMigrate）
    // （政治文化系统的迁移已注册为 "polity"，见下方 registerMigrate）
    if (st.minute === undefined) st.minute = 360;
    if (st.day === undefined) st.day = 1;
    if (st.money === undefined) st.money = 200;
    // 灰钱已取消：旧档里的 dirty 一次性并入 money，然后归零
    if (st.dirty === undefined) st.dirty = 0;
    if (st.dirty > 0) { st.money = (st.money || 0) + st.dirty; st.dirty = 0; }
    runMigrations(st);
    return st;
  }

  registerMigrate("polity", function (st) {
    if (!st.polity) st.polity = {};
    if (!st.polity.rep) st.polity.rep = {};
    if (st.polity.heat == null) st.polity.heat = 0;
    if (st.polity.decency == null) st.polity.decency = 30;
    if (!st.polity.culture) st.polity.culture = {};
    if (st.polity.opinion == null) st.polity.opinion = 0;
    if (!st.polity.power) st.polity.power = {};
    if (!st.polity.mood) st.polity.mood = {};
    if (!st.polity.lastMeet) st.polity.lastMeet = {};
  });
  registerMigrate("gray", function (st) {
    if (!st.gray) st.gray = { gigs: 0, risks: 0, level: 0, done: {} };
    if (st.gray.gigs == null) st.gray.gigs = 0;
    if (st.gray.risks == null) st.gray.risks = 0;
    if (st.gray.level == null) st.gray.level = 0;
    if (!st.gray.done) st.gray.done = {};
    if (!st.intel) st.intel = {};
  });
  registerMigrate("bank", function (st) {
    if (!st.bank) st.bank = { deposit: 0, loan: 0, loanRate: 0, loanDay: 0, lastSettle: st.day || 1, history: [] };
    if (st.bank.deposit == null) st.bank.deposit = 0;
    if (st.bank.loan == null) st.bank.loan = 0;
    if (st.bank.lastSettle == null) st.bank.lastSettle = st.day || 1;
    if (!st.bank.history) st.bank.history = [];
  });
  registerMigrate("romance", function (st) {
    if (!st.lovers) st.lovers = [];
    if (!st.courting) st.courting = {};
    if (!st.confessTried) st.confessTried = {};
    if (!st.favStorySeen) st.favStorySeen = {};
    if (!st.plotFav) st.plotFav = {};
    if (!st.dates) st.dates = [];
    if (!st.dateCount) st.dateCount = {};
    if (st.lastDateDay === undefined) st.lastDateDay = 0;
    if (!st.gifts) st.gifts = {};
    if (st.romanceUI === undefined) st.romanceUI = null;
  });

  /* ============================================================
     退相干世界（系统一）
     ------------------------------------------------------------
     · 独立于港城的异质空间，**不绑主线**（和父母失踪无关）
     · 触发：雾 + 深夜(23:00~02:00) + 四个地点 + 独处 + 独处型动作
     · 带不进去任何东西，除了一件锚点；锚点会磨损
     · 退相干 0~100，玩家看不到数字，只能从文本感觉到
     · 三种出来：选对门 / 满足条件 / 退相干满（坏结局）
     ============================================================ */
  function ensureDeco(st) {
    st = st || S;
    if (!st) return { active: false, region: 0, coh: 0, ash: 0, anchor: null, wear: 1,
      seen: {}, acts: 0, times: 0, fearFog: false, memoryLoss: false, ended: null,
      loot: [], wound: 0, pending: false };
    if (!st.deco) st.deco = {};
    var d = st.deco;
    if (typeof d.active !== "boolean") d.active = false;
    if (typeof d.region !== "number") d.region = 0;
    if (typeof d.coh !== "number") d.coh = 0;
    if (typeof d.ash !== "number") d.ash = 0;
    if (!("anchor" in d)) d.anchor = null;
    if (typeof d.wear !== "number") d.wear = 1;
    if (typeof d.wound !== "number") d.wound = 0;
    if (!d.seen) d.seen = {};
    if (typeof d.acts !== "number") d.acts = 0;
    if (typeof d.times !== "number") d.times = 0;
    if (typeof d.fearFog !== "boolean") d.fearFog = false;
    if (typeof d.memoryLoss !== "boolean") d.memoryLoss = false;
    if (!("ended" in d)) d.ended = null;
    if (!d.loot) d.loot = [];
    if (!("pending" in d)) d.pending = false;
    if (!("doorPick" in d)) d.doorPick = null;
    return d;
  }
  registerMigrate("deco", ensureDeco);

  function decoRegions() { return (D.deco && D.deco.regions) || []; }
  function decoRegion() { return decoRegions()[ensureDeco().region] || null; }

  function decoAnchorOf(id) {
    var A = (D.deco && D.deco.anchors) || {};
    if (id && A[id]) return A[id];
    return A.generic || { loss: 2, flash: ["你想起了点什么。"] };
  }

  /* 锚点候选：三件固有物（父母的信 / 家里的钥匙 / 铜扣）+ 身上带的 */
  function decoAnchorList() {
    var A = (D.deco && D.deco.anchors) || {};
    var out = [];
    ["letter", "key", "button"].forEach(function (k) { if (A[k]) out.push(A[k]); });
    (S.inventory || []).slice(0, 3).forEach(function (it, i) {
      var nm = (it && (it.name || it)) + "";
      if (!nm || nm === "undefined") return;
      out.push({
        id: "inv_" + i, name: nm, desc: "你身上带着的东西。",
        loss: (A.generic && A.generic.loss) || 2,
        flash: (A.generic && A.generic.flash) || ["你想起了点什么。"]
      });
    });
    if (A.generic) out.push(A.generic);
    return out;
  }

  /* 触发条件：雾 + 深夜 + 四地点 + 独处 + 当天没触发过 */
  function decoTriggerReady() {
    var d = ensureDeco();
    if (d.active) return false;
    /* 没有「结局」这回事：去过的人可以再去。 */
    if (S.ending) return false;
    var R = (D.deco && D.deco.rule) || {};
    if ((S.weather || "").indexOf(R.weather || "雾") < 0) return false;
    var m = ((S.minute % 1440) + 1440) % 1440;
    if (!(m >= 23 * 60 || m < 2 * 60)) return false;
    if ((R.locs || []).indexOf(S.loc) < 0) return false;
    if (S.flags && S.flags["deco_" + S.day]) return false;
    var here = [];
    try { here = hereNPCs() || []; } catch (e) { here = []; }
    if (here.length) return false;
    return true;
  }

  /* 只有「一个人待着」的动作才会触发。买东西、打架、见人不会。
     这样玩家不会在做事做到一半被拽走。 */
  var DECO_ACTS = ["看海", "想事", "一个人走夜路", "散步", "躲人", "看渔船"];
  function decoTriggerAct(a) { return DECO_ACTS.indexOf(a) >= 0; }

  function decoOpenAnchor() {
    var d = ensureDeco();
    d.pending = true;
    ui.view = "deco";
    ui.decoStage = "anchor";
    ui.decoEvent = null;
    ui.decoFlash = "";
    ui.decoLine = "雾比刚才浓了。\n你想往前走，可脚底下的地不太对——不是不平，是「不属于这儿」。\n\n你摸了摸口袋。有一样东西还在。";
    save();
  }

  function decoStart(anchorId) {
    var d = ensureDeco();
    d.active = true;
    d.pending = false;
    d.region = 0;
    d.coh = 0;
    d.ash = 0;
    d.anchor = anchorId || "generic";
    d.wear = 1;
    d.wound = 0;
    d.seen = {};
    d.acts = 0;
    d.loot = [];
    d.doorPick = null;
    d.times = (d.times || 0) + 1;
    S.flags["deco_" + S.day] = true;
    ui.view = "deco";
    ui.decoStage = "map";
    ui.decoEvent = null;
    ui.decoFlash = "";
    ui.decoLine = (d.times > 1 && D.deco.enterAgain)
      ? D.deco.enterAgain
      : ((D.deco.rule && D.deco.rule.enterText) || "");
    log("【退相干】雾把你带走了。", "deco");
    save();
  }

  /* 每次在里面的动作都推一格：退相干 + 区域速率、饱食 -3、体力 -2、压力 +2 */
  function decoTick() {
    var d = ensureDeco();
    var R = decoRegion() || { rate: 2 };
    d.acts++;
    d.coh = clamp(d.coh + (R.rate || 2), 0, 100);
    if (R.ash) { d.ash = clamp(d.ash + 3, 0, 100); d.coh = clamp(d.coh + 1, 0, 100); }
    S.stats.饱食 = clamp(S.stats.饱食 - 3, 0, 100);
    S.stats.体力 = clamp(S.stats.体力 - 2, 0, 100);
    S.stats.压力 = clamp(S.stats.压力 + 2, 0, 100);
    if (S.stats.饱食 <= 0) d.coh = clamp(d.coh + 5, 0, 100);
    if (d.wound >= 3) d.coh = clamp(d.coh + 3, 0, 100);
    /* 锚点：每 N 个动作闪回一次，退相干回落，但锚点本身在磨损 */
    var every = (D.deco.rule && D.deco.rule.anchorEvery) || 2;
    if (d.anchor && d.wear > 0.1 && d.acts % every === 0) {
      var A = decoAnchorOf(d.anchor);
      var loss = Math.round((A.loss || 3) * d.wear);
      d.coh = clamp(d.coh - loss, 0, 100);
      d.wear = Math.max(0, Math.round((d.wear - 0.1) * 100) / 100);
      if (A.flash && A.flash.length) {
        ui.decoFlash = A.flash[Math.floor(rnd() * A.flash.length)];
      }
    }
    if (d.coh >= 100 && d.active) { decoDragged(); return false; }
    return true;
  }

  /* 退相干到底：不是结局，是「这一次被人拽回来了」。
     主角还能再去——所以这里不能设任何终点状态。 */
  function decoDragged() {
    var d = ensureDeco();
    if (d.ended === "dragged") return;
    d.active = false;
    d.pending = "dragged";
    d.ended = "dragged";
    var E2 = (D.deco && D.deco.exits) || {};
    var body = (d.times > 1 && E2.dragged && E2.dragged.again) ? E2.dragged.again
      : ((E2.dragged && E2.dragged.text) || "");
    /* 那双手是谁的：有好感够的人在港城，就是他；否则是路人 */
    var who = null;
    (S.lovers || []).forEach(function (id) { if (!who && fav(id) >= 70) who = id; });
    if (!who) {
      Object.keys(S.met || {}).forEach(function (id) {
        if (who || !S.met[id]) return;
        if (npcGone(id)) return;
        if (fav(id) >= 70) who = id;
      });
    }
    var hands = ((D.deco && D.deco.hands) || {})[who ? "friend" : "none"] || "";
    if (who && hands) hands = hands.replace("是你认识的人", "是" + ((D.npcs[who] || {}).name || "他"));
    ui.view = "deco";
    ui.decoStage = "dragged";
    /* 名字已经拼进 hands 文本里，不再单独存一份 ui 字段 */
    ui.decoLine = body + (hands ? "\n\n" + hands : "");
    log("【退相干】你在海堤上醒过来。有人一直在拍你的脸。", "deco");
    save();
  }

  /* 探索一个点 */
  function decoSpot(id) {
    var d = ensureDeco();
    var R = decoRegion();
    if (!R || !d.active) return;
    var sp = null;
    (R.spots || []).forEach(function (s) { if (s.id === id) sp = s; });
    if (!sp) return;

    if (sp.go != null) {
      if (!decoTick()) return;
      d.region = sp.go;
      ui.decoStage = "map";
      ui.decoLine = sp.text || "";
      save(); return;
    }
    if (sp.exit) {
      if (!decoTick()) return;
      ui.decoStage = "door";
      ui.decoLine = sp.text || "";
      save(); return;
    }
    if (sp.event) {
      if (!decoTick()) return;
      decoEventShow(sp.event, sp.text);
      return;
    }

    if (!decoTick()) return;
    /* 退相干满会直接进坏结局，后面这些不能再覆盖它 */
    if (d.ended === "bad") return;
    var key = d.region + ":" + id;
    var first = !d.seen[key];
    d.seen[key] = true;
    var out = "";

    if (sp.kind === "搜") {
      out = (sp.text || "") + "\n\n";
      if (first && sp.loot && sp.loot.length) {
        var got = [];
        sp.loot.forEach(function (l) {
          got.push(l.name);
          if (l.hunger) S.stats.饱食 = clamp(S.stats.饱食 + l.hunger, 0, 100);
          if (l.warm) S.stats.压力 = clamp(S.stats.压力 - 3, 0, 100);
        });
        d.loot = d.loot.concat(got);
        out += "你拿走了：" + got.join("、") + "。";
      } else {
        out += "剩下的都翻过了。只有灰。";
      }
    } else {
      var okk = true;
      if (sp.skill) okk = (skillLv(sp.skill) + ri(0, 3)) >= (sp.dc || 5);
      out = okk ? (sp.text || "") : (sp.fail || sp.text || "");
      if (!okk && sp.kind === "跳") {
        S.stats.体力 = clamp(S.stats.体力 - 20, 0, 100);
        d.coh = clamp(d.coh + 10, 0, 100);
        d.wound = Math.max(d.wound || 0, 1);
      }
    }
    ui.decoLine = out;
    ui.decoStage = "line";
    save();
  }

  function decoEventShow(id, pre) {
    var ev = ((D.deco || {}).events || {})[id];
    if (!ev) return;
    ui.decoStage = "event";
    ui.decoEvent = id;
    ui.decoPre = pre || "";
    ui.decoLine = "";
    save();
  }

  function decoEventChoose(i) {
    var ev = ((D.deco || {}).events || {})[ui.decoEvent];
    if (!ev) return;
    var c = (ev.choices || [])[i];
    if (!c) return;
    ui.decoLine = (ui.decoPre ? ui.decoPre + "\n\n" : "") + (c.r || "");
    ui.decoStage = "line";
    ui.decoEvent = null;
    ui.decoPre = "";
    save();
  }

  function decoTalk(npcId, i) {
    var res = ((D.deco || {}).residents || {})[npcId];
    if (!res || !res.talk || !res.talk[i]) return;
    if (!decoTick()) return;
    ui.decoLine = res.talk[i].r || "";
    ui.decoStage = "line";
    save();
  }

  /* 出口：三扇门。
     判断依据：脑子 ≥6 看得出来 / 锚点是钥匙可以试 / 门口的人说一半 / 否则瞎猜 */
  function decoDoorPick(idx) {
    var d = ensureDeco();
    if (!d.active) return;
    var truth = d.seen["door:truth"] || 0;
    if (d.doorPick === null) {
      /* 第一次走到这儿才生成「哪扇是真的」 */
      truth = Math.floor(rnd() * 3);
      d.seen["door:truth"] = truth;
      d.doorPick = truth;
    }
    if (!decoTick()) return;
    var know = false;
    if (skillLv("脑子") >= 6) know = true;
    if (d.anchor === "key") know = true;
    if (d.seen["door:half"] && rnd() < 0.5) know = true;
    var pick = know ? truth : idx;
    if (pick === truth) {
      d.pending = "walk";
      ui.decoStage = "confirmOut";
      ui.decoLine = "你推开门。\n门里的光和港城的灯是一样的——不是那种好看的光，是那种「有点脏」的暖光。\n你走进去。";
      save();
      return;
    }
    /* 走错：回到滩头，前功尽弃 */
    d.region = 0;
    d.coh = clamp(d.coh + 15, 0, 100);
    ui.decoStage = "line";
    ui.decoLine = "你推开门。\n门里是沙滩。\n\n你回头，那扇门不见了。\n你站在滩头，脚印还在原地。";
    if (d.coh >= 100) { decoDragged(); return; }
    save();
  }

  /* 回来：结算时间差 + 余韵 */
  /* 出来。method：
       "walk"    自己推门走的——代价最小
       "dragged" 被人拽回来的——丢一段记忆、十天半人、时间差取最大档
     ⚠️ 这里不写结局。出去只是「这一次结束」，随时可以再进。 */
  function decoReturn(method) {
    var d = ensureDeco();
    if (!d.active && !d.pending) return;
    method = method || d.pending || "walk";
    d.active = false;
    d.pending = false;
    d.ended = method;

    var gaps = (D.deco.after && D.deco.after.timeGap) || [{ h: 1, p: 100, text: "" }];
    var gap = gaps[0];
    if (method === "dragged") {
      /* 被拽回来的人，时间流得更狠 */
      gap = gaps[gaps.length - 1];
    } else {
      var roll = rnd() * 100, acc = 0;
      for (var i = 0; i < gaps.length; i++) {
        acc += gaps[i].p || 0;
        if (roll < acc) { gap = gaps[i]; break; }
      }
    }

    ui.view = "location";
    ui.decoStage = null;
    ui.decoEvent = null;

    advance(gap.h || 1, { noDecay: true, noSchoolTick: true });
    var EX = (D.deco && D.deco.exits) || {};
    var last = (method === "dragged") ? ((EX.dragged || {}).text || "") : ((EX.walk || {}).text || "");
    log((D.deco.rule && D.deco.rule.leaveText) || "你回来了。", "deco");
    if (gap.text) log(gap.text, "deco");

    if (!d.fearFog) {
      d.fearFog = true;
      log((D.deco.after && D.deco.after.fearFog) || "", "deco");
    }

    if (method === "dragged") {
      /* 彻底被抽走一段。这比「死了」难受，但人还在，还能再去。 */
      d.memoryLoss = true;
      S.flags.deco_hollow_until = S.day + 10;
      try { illCatch("hollow"); } catch (err) {}
      S.stats.压力 = clamp(S.stats.压力 + 25, 0, 100);
      S.stats.体力 = clamp(S.stats.体力 - 20, 0, 100);
      log((D.deco.after && D.deco.after.memoryLoss) || "", "deco");
      log("（接下来这些天，你会一直觉得自己有点不对。）", "deco");
      /* 被拽回来的人，手里总攥着什么 */
      log("你松手的时候，掌心有一道口子。\n血里嵌着一粒灰的沙——港城的沙不是这个颜色。\n你把它抠出来，放进了口袋。", "deco");
    } else {
      /* 雾还没散。你可以现在转身走回去——
         这是「没有结局」唯一需要说出口的一句。 */
      log("雾还没散。\n转身走回去，你还能回去。\n你没有。", "deco");
    }
    if (d.coh >= 60 && !d.memoryLoss && method !== "dragged") {
      d.memoryLoss = true;
      log((D.deco.after && D.deco.after.memoryLoss) || "", "deco");
      log((D.deco.after && D.deco.after.cohHigh) || "", "deco");
    }
    save();
  }

  /* 雾天的后遗症：一天一次，出门压力 +10 */
  function decoFogAche() {
    var d = ensureDeco();
    if (!d.fearFog) return;
    if ((S.weather || "").indexOf("雾") < 0) return;
    if (S.flags["deco_fog_" + S.day]) return;
    S.flags["deco_fog_" + S.day] = true;
    S.stats.压力 = clamp(S.stats.压力 + 10, 0, 100);
    log("【雾】雾一上来，你下意识找了个墙角。你自己也觉得这反应没道理。", "warn");
  }


  /* ============================================================
     处置链（系统二）
     ------------------------------------------------------------
     让一个 NPC 从主角的世界里消失：六个节点逐步推进。
       察觉 → 试探 → 推演 → 决定 → 执行 → 余波
     核心不是「点一下杀了他」，是**他被更大的东西压垮，主角推了一把**。
     好感越高，他越不怪你——不是他傻，是他太信你。
     ⚠️ 本项目没有特质系统。代价一律走 heat / 压力 / 体面 / 声望 / flags。
     ============================================================ */
  function ensureDisposal(st) {
    st = st || S;
    if (!st) return {};
    if (!st.disposal) st.disposal = {};
    return st.disposal;
  }
  registerMigrate("disposal", ensureDisposal);

  function disposalData() { return D.disposal || {}; }
  function disposalOf(id) { return ensureDisposal()[id] || null; }
  function npcGone(id) { return !!(S.flags && S.flags["gone_" + id]); }

  function disposalCan(id) {
    if (!id || !D.npcs[id]) return false;
    if (npcGone(id)) return false;
    if (!S.met[id]) return false;
    if (disposalOf(id)) return false;
    if (!(disposalData().perNpc || {})[id]) return false;
    if (fav(id) < ((disposalData().rule || {}).startFav || 40)) return false;
    return true;
  }

  function favToneKey(f) {
    if (f >= 80) return 80;
    if (f >= 60) return 60;
    if (f >= 40) return 40;
    if (f >= 20) return 20;
    return 0;
  }

  function disposalStart(id) {
    if (!disposalCan(id)) return;
    var d = ensureDisposal();
    d[id] = { node: "notice", day: S.day, method: null, done: false,
      unique: false, tone: favToneKey(fav(id)) };
    ui.view = "disposal";
    ui.dispNpc = id;
    save();
  }

  function disposalNext(node) {
    var order = ((disposalData().rule || {}).order) || ["notice", "probe", "reckon", "decide", "exec", "after"];
    var i = order.indexOf(node);
    return (i >= 0 && i + 1 < order.length) ? order[i + 1] : null;
  }

  /* 每天推进：notice → probe → reckon → decide 自动往前走，
     到 decide 就停住，等玩家自己选。 */
  function disposalTick() {
    var d = ensureDisposal();
    var gap = (disposalData().rule || {}).gap || {};
    Object.keys(d).forEach(function (id) {
      var st = d[id];
      if (!st || st.done) return;
      if (st.node === "decide") return;
      if (st.node === "exec") {
        if (S.day - (st.day || 0) >= (gap.after || 3)) {
          st.node = "after";
          st.day = S.day;
          st.done = true;
          /* ⚠️ 以前这里只改状态、不打字。
             可人已经消失了，处置页再也打不开——「余波」那段（摊子空了、椅子还在）
             就永远读不到。它是这段剧情唯一的收尾，必须落到日志里。 */
          var P0 = (disposalData().perNpc || {})[id] || {};
          var nm0 = (D.npcs[id] || {}).name || "他";
          if (P0.after) {
            st.after = P0.after;
            log("【" + nm0 + "】" + P0.after, "npc");
          }
        }
        return;
      }
      var nx = disposalNext(st.node);
      if (!nx) return;
      if (st.node === "notice" || st.node === "probe" || st.node === "reckon") {
        if (S.day - (st.day || 0) >= (gap[nx] || 3)) {
          st.node = nx;
          st.day = S.day;
          var nm = (D.npcs[id] || {}).name || "他";
          /* 每个节点说自己的那句。以前四个节点全印「你觉得他最近不太对」——
             玩家会以为卡住了。 */
          var _PP = (disposalData().perNpc || {})[id] || {};
          var _txt = _PP[nx];
          if (_txt && typeof _txt === "string") log("【" + nm + "】" + _txt, "npc");
          else log("【" + nm + "】你觉得他最近不太对。", "npc");
        }
      }
    });
  }

  /* 决定节点：选一种处置 */
  function disposalChoose(id, key) {
    var st = disposalOf(id);
    if (!st || st.node !== "decide") return;
    var M = disposalData().methods || {};
    var P = (disposalData().perNpc || {})[id] || {};
    if (key === "unique") {
      if (!P.unique) return;
      st.unique = true;
      st.method = "unique";
    } else if (M[key]) {
      st.method = key;
    } else return;

    st.node = "exec";
    st.day = S.day;

    /* 代价：没有特质，全部落到现有数值上 */
    var costKey = st.unique ? "exile" : st.method;
    var cost = (disposalData().rule.cost || {})[costKey] || {};
    if (cost.heat) addHeat(cost.heat);
    if (cost.pressure) S.stats.压力 = clamp(S.stats.压力 + cost.pressure, 0, 100);
    if (cost.decency) addDecency(cost.decency);
    if (cost.rep) { for (var f in cost.rep) { if (cost.rep.hasOwnProperty(f)) addRep(f, cost.rep[f]); } }

    S.flags["gone_" + id] = true;
    S.flags["disp_" + id] = st.unique ? "unique" : st.method;
    if (st.unique || st.method === "kill") {
      S.flags.disp_hard = (S.flags.disp_hard || 0) + 1;
    }
    S.fav[id] = 0;
    if (S.lovers && S.lovers.indexOf(id) >= 0) {
      S.lovers = S.lovers.filter(function (x) { return x !== id; });
    }
    if (S.courting) delete S.courting[id];
    log("【" + ((D.npcs[id] || {}).name || "他") + "】这个人从这座城里消失了。", "warn");
    save();
  }

  function disposalView(id) {
    var st = disposalOf(id);
    if (!st) return null;
    var P = (disposalData().perNpc || {})[id] || {};
    var N = disposalData().nodes || {};
    var tone = (disposalData().tone || {})[st.tone == null ? 40 : st.tone] || "";
    var body = "";
    if (st.node === "notice") body = P.notice || (N.notice || {}).text || "";
    else if (st.node === "probe") body = P.probe || (N.probe || {}).text || "";
    else if (st.node === "reckon") body = P.reckon || (N.reckon || {}).text || "";
    else if (st.node === "decide") body = P.decide || (N.decide || {}).text || "";
    else if (st.node === "exec") {
      body = st.unique ? ((P.unique || {}).text || "") : (((disposalData().methods || {})[st.method] || {}).text || "");
    } else if (st.node === "after") {
      body = st.unique ? ((P.unique || {}).after || "") : (P.after || (N.after || {}).text || "");
    }
    return { id: id, npc: (D.npcs[id] || {}).name || "", node: st.node,
      body: body, tone: tone, trouble: P.trouble || "", st: st,
      nodeName: ((N[st.node] || {}).name) || "" };
  }

  /* 处置之后，这个人不再出现在任何地方 */
  function disposalHide(id) { return npcGone(id); }

  /* ============================================================
     分手 · 复合（系统三）
     ------------------------------------------------------------
     分手是一条线：预兆 → 摊牌 → 余波（六种状态）。
     复合有三道门槛：冷却 7 天 / 分手时好感 ≥40 / 玩家主动去找他。
     复合后不是回到过去，是进入另一种关系（三种模式）。
     ============================================================ */
  function ensureBreakup(st) {
    st = st || S;
    if (!st) return {};
    if (!st.breakup) st.breakup = {};
    return st.breakup;
  }
  registerMigrate("breakup", ensureBreakup);

  function breakupData() { return D.breakup || {}; }
  function breakupOf(id) { return ensureBreakup()[id] || null; }

  /* 复合过（calmer）的人，好感上限降到 150 —— 淡了，但也稳了 */
  function breakupCap(id) {
    var b = S.breakup && S.breakup[id];
    if (b && b.reconciled && b.mode === "calmer") return 150;
    return 200;
  }

  function breakupCanStart(id) {
    if (!id || !D.npcs[id]) return false;
    if (!isLover(id)) return false;
    if (breakupOf(id)) return false;
    return true;
  }

  function breakupBegin(id) {
    if (!breakupCanStart(id)) return;
    ui.view = "breakup";
    ui.brkNpc = id;
    ui.brkStage = "omen";
    save();
  }

  /* 摊牌：定下原因、落一个余波状态、把人从恋人列表里摘掉 */
  function breakupDo(id, reasonKey) {
    if (!breakupCanStart(id)) return;
    var R = (breakupData().reasons || {})[reasonKey];
    if (!R) return;
    var b = ensureBreakup();
    b[id] = {
      type: R.type, reason: R.id, state: R.state,
      day: S.day, favSnap: fav(id),
      reconciled: false, mode: null
    };
    S.lovers = S.lovers.filter(function (x) { return x !== id; });
    if (S.courting) delete S.courting[id];
    if (S.favStorySeen && S.favStorySeen[id]) { /* 好感剧情记录保留，人还是那个人 */ }
    ui.brkStage = "confront";
    log("你和" + ((D.npcs[id] || {}).name || "他") + "分开了。", "npc");
    save();
  }

  function breakupAfter(id) {
    var b = breakupOf(id);
    if (!b) return "";
    var P = (breakupData().perNpc || {})[id] || {};
    return P.after || ((breakupData().states || {})[b.state] || {}).text || "";
  }

  /* 复合能不能谈 */
  function reconcileGate(id) {
    var b = breakupOf(id);
    if (!b) return { ok: false, why: "你们没有分开过。" };
    if (b.reconciled) return { ok: false, why: "已经复合了。" };
    var rule = breakupData().rule || {};
    var passed = S.day - (b.day || 0);
    if (passed < (rule.cooldown || 7)) {
      /* 以前写「才过了 1 天。太快了。」——像系统在催，不像人在想。
         分手之后的时间感是模糊的，不该报数。 */
      return { ok: false, why: passed < 3 ? "还太近。说什么都像赌气。" : "再等等。有些话，现在说不出口。", days: passed };
    }
    if ((b.favSnap || 0) < (rule.residual || 40)) {
      return { ok: false, why: "分开的时候，你们之间已经没剩什么了。" };
    }
    return { ok: true, why: "" };
  }

  /* 复合：三种方式 */
  function reconcileDo(id, method) {
    var b = breakupOf(id);
    if (!b) return;
    var g = reconcileGate(id);
    if (!g.ok) { ui.brkLine = g.why; save(); return; }
    var M = (breakupData().reconcile || {})[method];
    if (!M) return;
    if (method === "talk" && fav(id) < 60) { ui.brkLine = "你们还没到能说这句话的程度。"; save(); return; }
    if (method === "confess" && fav(id) < 70) { ui.brkLine = "这句话现在说出来，太轻了。"; save(); return; }
    if (method === "forced" && b.type !== "forced") { ui.brkLine = "你们不是那种分开。这句话不适用。"; save(); return; }

    b.reconciled = true;
    b.mode = M.mode;
    b.reconcileDay = S.day;
    if (S.lovers.indexOf(id) < 0) S.lovers.push(id);
    S.fav[id] = Math.max(fav(id), 50);
    ui.brkStage = "done";
    ui.brkLine = M.text + "\n\n" + (((breakupData().modes || {})[M.mode] || {}).text || "");
    log("你和" + ((D.npcs[id] || {}).name || "他") + "又在一起了。", "npc");
    save();
  }


  /* ============================================================
     囚禁（系统四）
     ------------------------------------------------------------
     两个方向：
       npc —— 他把你关起来（触发条件：分手后处于「恨意」状态）
       me  —— 你把他关起来（门槛低，代价重）
     被囚期间是**生存玩法**：每天两次行动，体力掉、压力涨、清洁掉。
     ⚠️ 没有特质系统：「怕封闭空间」走压力 + flag；「心够硬」用已处置人数。
     ============================================================ */
  function ensureCaptivity(st) {
    st = st || S;
    if (!st) return { active: false };
    if (!st.captivity) {
      st.captivity = { active: false, by: null, npc: null, level: null,
        day: 0, startDay: 0, acts: 0, alert: 0, found: {},
        escaped: null, claustro: false };
    }
    var c = st.captivity;
    if (typeof c.active !== "boolean") c.active = false;
    if (typeof c.day !== "number") c.day = 0;
    if (typeof c.acts !== "number") c.acts = 0;
    if (typeof c.alert !== "number") c.alert = 0;
    if (!c.found) c.found = {};
    if (!("escaped" in c)) c.escaped = null;
    if (typeof c.claustro !== "boolean") c.claustro = false;
    return c;
  }
  registerMigrate("captivity", ensureCaptivity);

  function captivityData() { return D.captivity || {}; }
  function captivityOf() { return ensureCaptivity(); }
  function captivityState() { return ensureCaptivity(); }

  /* 今天被关到第几天 → 处于哪个阶段 */
  function captivityStage(day) {
    var st = (captivityData().stages || []);
    for (var i = 0; i < st.length; i++) { if (day <= st[i].until) return st[i]; }
    return st[st.length - 1] || { name: "", text: "" };
  }

  /* 谁能来救你：好感 ≥70 的恋人，或备份名单里的人 */
  function captivityRescuer() {
    var c = captivityOf();
    var list = [];
    (S.lovers || []).forEach(function (id) {
      if (id !== c.npc && fav(id) >= ((captivityData().rule || {}).rescueFav || 70)) list.push(id);
    });
    Object.keys((captivityData().rescue || {})).forEach(function (id) {
      if (id === c.npc) return;
      if (list.indexOf(id) >= 0) return;
      if (S.met[id] && fav(id) >= 60) list.push(id);
    });
    return list.length ? list[Math.floor(rnd() * list.length)] : null;
  }

  /* 触发检查：恨意状态，或者组织扣人 */
  /* ---------------- 安全屋 ----------------
     某人给的。灰色交易做到第三次，他把钥匙放在桌上，只说了一句：
     「这地方，谁也不会来。」 */
  function safehouseHas() {
    return !!(S.safehouse && S.safehouse.has);
  }
  function safehouseCheck() {
    if (safehouseHas()) return false;
    /* 两条路都通向这把钥匙：
       ① 走完克瑞斯那条支线（他欠你一个人情，人情是他用房子还的）
       ② 或者灰色交易做到五次（你自己挣出来的） */
    var _bySide = !!(S.sideDone && S.sideDone.kerui);
    var _byGray = ((S.gray || {}).deals || 0) >= 5;
    if (_bySide || _byGray) {
      S.safehouse = S.safehouse || {};
      S.safehouse.has = true;
      S.safehouse.givenDay = S.day;
      log("【安全屋】" + ((D.safehouse || {}).lead || "有人给了你一把钥匙。"), "good");
      return true;
    }
    return false;
  }
  function safehouseHeld() {
    return ((S.safehouse || {}).held) || null;
  }

  /* 关一个人进去。只能一个。 */
  function cageLover(id) {
    if (captivityOf().active) return { ok: false, why: "你自己现在都顾不上。" };
    if (!safehouseHas()) return { ok: false, why: "没有地方。" };
    var held = safehouseHeld();
    if (held && held !== id) {
      return { ok: false, why: "里面已经有一个了。你只有一间屋子。" };
    }
    var L = ((D.loverCage || {})[id]) || null;
    if (!L) return { ok: false, why: "这个人关不住。" };
    /* 祂不在这套系统里。没有名字的人进不了名册。 */
    if (L.cannotCage) {
      ui.shLine = L.cannotText || "关不住。";
      save();
      return { ok: false, why: "关不住。" };
    }
    captivityStart(id, "me", "short");
    S.safehouse = S.safehouse || {};
    S.safehouse.held = id;
    S.safehouse.sinceDay = S.day;
    /* 外面得有个说法。说法不是你想出来的，是他平时的日子给你的。 */
    log("【" + L.name + "】" + L.cover, "warn");
    /* 关完直接进安全屋自己的界面，不是普通囚禁页 */
    ui.view = "safehouse";
    save();
    return { ok: true };
  }

  /* 在安全屋跟他说话。好感会涨——涨到 70 以上，他说话的方式就变了。 */
  function cageTalk(id) {
    if (!id) return;
    var L = ((D.loverCage || {})[id]) || null;
    if (!L) return;
    addFav(id, 2);
    advance(1);
    save();
  }

  /* 在安全屋问他 / 只是坐着。两段都不一样。 */
  function cageSay(id, kind) {
    if (!id) return;
    var L = ((D.loverCage || {})[id]) || null;
    if (!L) return;
    ui.shLine = (kind === "reason" ? L.reason : L.quiet) || "";
    advance(1);
    save();
  }

  function openSafehouse() {
    ui.view = "safehouse";
    save();
  }

  function cageRelease(id) {
    var c = captivityOf();
    if (!c.active || c.by === "npc") return false;
    captivityEnd("released");
    S.safehouse = S.safehouse || {};
    S.safehouse.held = null;
    S.safehouse.released = (S.safehouse.released || 0) + 1;
    ui.view = "safehouse";
    save();
    return true;
  }

  /* 里面那个人现在什么样。按好感分两种。 */
  function cageMoodLine(id) {
    var L = ((D.loverCage || {})[id]) || null;
    if (!L) return "";
    return fav(id) >= 70 ? L.high : L.low;
  }

  /* ---------------- 去他家 ----------------
     平时可以串门。这是黑化值唯一的降法之一。
     每次都要花时间，而且降得不多——他要的不是你偶尔来一次。 */
  function visitHome(id) {
    var H = (D.npcHomes || {})[id];
    if (!H) return;
    var npc = D.npcs[id];
    ui.view = "npcHome";
    ui.homeNpc = id;
    ui.homeLine = "";
    var drop = ((D.dark || {}).drop || {});
    addDark(id, -(drop.visit || 6));
    addFav(id, 3);
    S.darkSeen = S.darkSeen || {};
    S.darkSeen[id] = S.day;
    advance(1);
    log("【" + (npc ? npc.name : "他") + "】" + H.name + "。", "info");
    save();
  }

  function homeAct(id, key) {
    var H = (D.npcHomes || {})[id];
    if (!H) return;
    if (key === "leave") {
      ui.view = "map";
      ui.homeNpc = null;
      ui.homeLine = "";
      save();
      return;
    }
    if (key === "night") {
      ui.homeLine =
        "他让你睡床，自己拿了被子去外面。\n" +
        "你说不用，他说「你在别人家睡不着」。\n" +
        "第二天早上你起来，桌上放着早饭，他已经出门了。";
      addDark(id, -(((D.dark || {}).drop || {}).stayNight || 10));
      addFav(id, 5);
      S.lastNightHome = id;
      /* 睡一夜，身体得回来——以前只加好感，体力一点不动 */
      advance(8);
      S.stats.体力 = 100;
      S.stats.压力 = clamp(S.stats.压力 - 25, 0, 100);
      S.stats.饱食 = clamp(S.stats.饱食 - 10, 0, 100);
      save();
      return;
    }
    var A = (H.acts || {})[key];
    if (!A) return;
    var lines = A.lines || [];
    ui.homeLine = lines.length ? lines[Math.floor(rnd() * lines.length)] : "";
    var drop = ((D.dark || {}).drop || {});
    if (key === "eat") addDark(id, -(drop.meal || 4));
    else addDark(id, -((drop.visit || 6) / 2));

    /* 在人家家里吃的这顿饭、洗的这把手，得算数。
       以前只加好感，饱食和清洁都不动——玩家吃完了还是「饿得发慌」。 */
    if (key === "eat") {
      S.stats.饱食 = clamp(S.stats.饱食 + 45, 0, 100);
      S.stats.体力 = clamp(S.stats.体力 + 10, 0, 100);
      S.stats.心情 = clamp((S.stats.心情 || 50) + 5, 0, 100);
    } else if (key === "wash") {
      S.stats.清洁 = clamp(S.stats.清洁 + 50, 0, 100);
      S.stats.压力 = clamp(S.stats.压力 - 5, 0, 100);
    }
    addFav(id, 1);
    S.darkSeen = S.darkSeen || {};
    S.darkSeen[id] = S.day;
    advance(key === "eat" ? 1 : 2);
    save();
  }

  /* ---------------- 黑化值 ----------------
     0-100。不是「分手过一次」，是一天一天攒出来的。
     到了 100，他自己会动手——不需要任何别的条件。 */
  function darkOf(id) {
    return ((S.darkness || {})[id] || 0);
  }
  function darkTierOf(id) {
    var v = darkOf(id), tiers = ((D.dark || {}).tiers || []), out = tiers[0];
    for (var i = 0; i < tiers.length; i++) if (v >= tiers[i].at) out = tiers[i];
    return out;
  }
  function addDark(id, n) {
    if (!id || !D.npcs[id]) return 0;
    S.darkness = S.darkness || {};
    var before = S.darkness[id] || 0;
    S.darkness[id] = clamp(before + n, 0, 100);
    /* 到 100：立刻动手。不等第二天。 */
    if (S.darkness[id] >= 100 && before < 100) {
      var c = captivityOf();
      if (!c.active && ((D.npcHomes || {})[id] || (D.captivity.npcSide || {})[id])) {
        /* 先动手，再念。日志是 unshift，最后写的最前——
           这样玩家读到的是「他把门关上」，然后才是「你被关起来了」。 */
        captivityStart(id, "npc");
        var _st = ((D.darkStory || {})[id] || {})[100];
        if (_st && _st.text) log("【" + (D.npcs[id].name || "他") + "】\n" + _st.text, "warn");
        else {
          var line = (((D.npcHomes || {})[id] || {}).darkLine) || ((D.dark || {}).triggerLine) || null;
          if (line) log("【" + (D.npcs[id].name || "他") + "】" + line, "warn");
        }
      }
    }
    return S.darkness[id];
  }
  /* 黑化档位：到了就念一次。念过记在 S.darkStorySeen 里。 */
  function darkStoryCheck(id) {
    var st = ((D.darkStory || {})[id]) || null;
    if (!st) return;
    var v = darkOf(id);
    S.darkStorySeen = S.darkStorySeen || {};
    var seen = S.darkStorySeen[id] = S.darkStorySeen[id] || {};
    [20, 40, 60, 80].forEach(function (at) {
      if (v >= at && !seen[at] && st[at]) {
        seen[at] = true;
        log("【" + ((D.npcs[id] || {}).name || "他") + "】\n" + st[at].text, "warn");
      }
    });
  }

  /* 每天：好感高却长期不见，他会开始想 */
  function darkTick() {
    var g = ((D.dark || {}).gain) || {};
    var met = S.met || {}, favMap = S.fav || {};
    Object.keys(D.npcHomes || {}).forEach(function (id) {
      var f = favMap[id] || 0;
      if (f < 60) return;
      var seenDay = (S.darkSeen || {})[id] || 0;
      if (S.day - seenDay >= 30) {
        S.darkSeen = S.darkSeen || {};
        S.darkSeen[id] = S.day;
        addDark(id, g.longAbsence || 12);
      }
      darkStoryCheck(id);
    });
  }

  function captivityTrigger() {
    var c = captivityOf();
    if (c.active) return null;
    var rule = captivityData().rule || {};
    var bs = S.breakup || {};
    for (var id in bs) {
      if (!bs.hasOwnProperty(id)) continue;
      var b = bs[id];
      if (b.captivityDone) continue;
      if (!(captivityData().npcSide || {})[id]) continue;
      /* 黑化到 100 的那一下已经在 addDark 里直接触发了。
         这里只兜底：分手后恨意 + 黑化值够高，也会动手。 */
      if (b.state !== "hate") continue;
      if (darkOf(id) < 60) continue;
      if (S.day - (b.day || 0) < (rule.hateDelay || 3)) continue;
      if (rnd() * 100 < (rule.hateChance || 15)) return id;
    }
    /* 这里原有一条「组织扣人」：通缉度够高时冯五把你关进拳场地下室。
       那不是恋爱线——「他在乎你所以不放你走」和「上头让他看着你」
       是两件事，混在一起，前者也被拖脏了。已删。 */
    return null;
  }

  function captivityStart(npcId, by, level) {
    var c = ensureCaptivity();
    if (c.active) return;
    var P = ((captivityData().npcSide || {})[npcId]) || null;
    if (by === "npc" && !P) return;
    if (by === "me" && !((captivityData().mySide || {})[npcId]) && !((D.loverCage || {})[npcId])) return;
    /* 地点分流：独居就关在他自己家；不独居（跟家人/别人住）
       就在外面临时租一间，那间平时不存在，只有这时候能进。 */
    var _H = (D.npcHomes || {})[npcId];
    if (_H && by === "npc") {
      P = Object.assign({}, P);
      if (_H.solo) {
        P.where = _H.name + "（" + (_H.where || "") + "）";
        P.look = _H.desc;
        P.roomUse = "own";
      } else if (_H.rent) {
        P.where = _H.rent.name + "（临时租的）";
        P.look = _H.rent.desc;
        P.roomUse = "rent";
        P.rentScale = _H.rent.scale;
      }
    }
    c.active = true;
    c.by = by || "npc";
    c.npc = npcId;
    c.level = level || null;
    c.day = 1;
    c.startDay = S.day;
    c.acts = 0;
    c.alert = 0;
    c.found = {};
    c.escaped = null;
    ui.view = "captivity";
    ui.capStage = "main";
    /* 开场白由 UI 单独渲染（第一天）。这里再塞一次就是双份。 */
    ui.capLine = "";
    if (by === "npc") {
      if (npcId === "fengwu") S.flags.cap_fengwu_done = true;
      else if (S.breakup && S.breakup[npcId]) S.breakup[npcId].captivityDone = true;
      log("【" + ((D.npcs[npcId] || {}).name || "他") + "】你被关起来了。", "warn");
    } else {
      var L = ((captivityData().levels || {})[c.level] || {});
      if (L.heat) addHeat(L.heat);
      if (L.pressure) S.stats.压力 = clamp(S.stats.压力 + L.pressure, 0, 100);
      if (L.decency) addDecency(L.decency);
      S.flags.cap_taken = (S.flags.cap_taken || 0) + 1;
      log("你把" + ((D.npcs[npcId] || {}).name || "他") + "关起来了。", "warn");
    }
    save();
  }

  /* 每天：掉状态、阶段推进、救援判定 */
  function captivityTick() {
    var c = ensureCaptivity();
    if (!c.active) return;
    var rule = captivityData().rule || {};
    var daily = rule.daily || {};
    c.day++;
    c.acts = 0;

    /* ① 他自己心软了：黑化降到 40 以下，他开门 */
    /* 只有「本来是黑的，后来被你劝下来了」才叫心软。
       一开始就不黑的人，关两天就放，那不叫黑化——那是没理由关你。 */
    if (!c.darkAtStart) c.darkAtStart = darkOf(c.npc);
    if (c.by === "npc" && c.npc && c.day > 2 && c.darkAtStart >= 60 && darkOf(c.npc) <= 40) {
      S.cageEndedBy = "softened";
      captivityEnd("softened");
      /* 结束之后再写台词——captivityEnd 会把它重置掉 */
      ui.capStage = "out";
      ui.capLine =
        "他把门打开，站在一边。\n" +
        "「你走吧。」\n" +
        "「……」\n" +
        "「我没事。」他说，「真的。」\n" +
        "他说话的时候没有看你。\n" +
        "门开着。你走出去，他没有跟上来。";
      save();
      return;
    }

    /* ② 外面有人找到你了。
          关满五天以后才可能——第一天就来太便宜了。 */
    (function () {
      var R = D.cageRescue || {};
      if (c.by !== "npc" || !c.npc) return;
      if (c.npc === "nameless") return;      /* 那地方没人找得到 */
      if (c.day < (R.minDays || 5)) return;
      var cands = [];
      Object.keys(D.romance || {}).forEach(function (id) {
        if (id === c.npc) return;
        if (!(D.npcHomes || {})[id]) return;
        if (fav(id) < (R.needFav || 80)) return;
        cands.push(id);
      });
      if (!cands.length) return;
      if (rnd() * 100 >= (R.chance || 12)) return;
      var savior = cands[Math.floor(rnd() * cands.length)];
      var nm = (D.npcs[savior] || {}).name || "他";
      S.cageEndedBy = "rescued";
      S.cageRescuedBy = savior;
      /* 有人找上门来了，事情就瞒不住了。罚多重看他是谁。 */
      try { applyPunish(c.npc); } catch (e2) {}
      captivityEnd("rescued");
      ui.capStage = "out";
      ui.capLine =
        (R.line || "门被推开了。\n") +
        nm + "站在那儿，喘着气。\n" +
        "「走。」\n" +
        "你不知道他找了多久。他的鞋上全是灰。";
      save();
    })();
    S.stats.体力 = clamp(S.stats.体力 + (daily.ti || -10), 0, 100);
    /* 扣：压力 +3、清洁 -5、饱食 -6
       给：他端进来的饭 +4、一盆水 +2
       净：饱食 -2、清洁 -3、压力 +3
       他关着你，但没打算饿死你——这比「什么也不给」更难受。 */
    S.stats.压力 = clamp(S.stats.压力 + (daily.stress || 3), 0, 100);
    S.stats.清洁 = clamp(S.stats.清洁 + (daily.clean || -5), 0, 100);
    S.stats.饱食 = clamp(S.stats.饱食 - 6, 0, 100);
    S.stats.饱食 = clamp(S.stats.饱食 + 4, 0, 100);
    S.stats.清洁 = clamp(S.stats.清洁 + 2, 0, 100);
    var _capP = (((D.captivity || {}).npcSide || {})[c.npc] || {});
    log((_capP.meal ||
      "他端进来一份饭。\n放在门口的地上，退后两步，等你来拿。\n\n后来又端进来一盆水。\n「擦一擦。」他说。"), "npc");

    if (c.by === "npc" && c.day >= (rule.claustroDay || 7) && !c.claustro) {
      c.claustro = true;
      S.flags.fear_closed = true;
      log((captivityData().after || {}).claustro || "", "warn");
    }

    /* 他关的你：有人来救 */
    if (c.by === "npc" && rnd() * 100 < (rule.rescueChance || 20)) {
      var who = captivityRescuer();
      if (who) { captivityEnd("rescued", who); return; }
    }

    /* 你关的人：到日子就放 */
    if (c.by === "me") {
      var L = ((captivityData().levels || {})[c.level] || {});
      if (c.day >= (L.days || 3)) { captivityEnd("released"); return; }
    }
  }

  function captivityAct(kind) {
    var c = ensureCaptivity();
    if (!c.active) return;
    if (c.acts >= 3) { ui.capLine = "今天能做的都做完了。天黑了。"; save(); return; }
    c.acts++;

    if (kind === "explore") {
      var P = ((captivityData().npcSide || {})[c.npc]) || {};
      var spots = P.spots || [];
      var idx = -1;
      for (var i = 0; i < spots.length; i++) {
        if (!c.found[spots[i].id]) { idx = i; break; }
      }
      if (idx < 0) { ui.capLine = "能翻的地方都翻过了。"; save(); return; }
      var sp = spots[idx];
      c.found[sp.id] = true;
      var out = sp.name + "\n" + (sp.text || "");
      if (sp.risk && rnd() * 100 < 30) {
        c.alert++;
        out += "\n\n门外有脚步。你退了回去。\n他进来的时候，你坐在床上。\n这件事他记下了。";
      }
      ui.capLine = out;
      save(); return;
    }

    var A = ((captivityData().acts || {})[kind]) || null;
    /* 这个人自己的活动（问他为什么 / 不说话 / 听外面 / 求他）。
       数据是 low/high 两套，按好感挑一套当 lines。 */
    if (!A) {
      var _mine = (((D.capActs || {})[c.npc]) || {})[kind] || null;
      if (_mine) {
        A = { lines: (fav(c.npc) >= 70 ? (_mine.high || _mine.low) : (_mine.low || _mine.high)) || [] };
      }
    }
    if (!A) return;
    /* 这两件事不只是文本：得真的把状态拉回来一点 */
    if (A.fx) {
      if (A.fx["清洁"]) S.stats["清洁"] = clamp(S.stats["清洁"] + A.fx["清洁"], 0, 100);
      if (A.fx["饱食"]) S.stats["饱食"] = clamp(S.stats["饱食"] + A.fx["饱食"], 0, 100);
      if (A.fx["压力"]) S.stats["压力"] = clamp(S.stats["压力"] + A.fx["压力"], 0, 100);
      if (A.fx["体力"]) S.stats["体力"] = clamp(S.stats["体力"] + A.fx["体力"], 0, 100);
    }
    var lines = A.lines || [];
    /* 说话 / 试探 / 求情不只是念句子——它们在改变他怎么看这件事。
       以前这三条线只换文本、不动任何数值，玩家说什么结局都一样，
       关在里面就成了纯等出口。这一层是「在里面也能做事」的地基。 */
    if (A.cap) {
      /* 关着的时候跟他说话，他自己那口气会松一点。
         降到 40 以下，他就不忍心了——会放你走。 */
      if (kind === "talk" && c.by === "npc" && c.npc) addDark(c.npc, -3);
      if (A.cap.trust) c.trust = (c.trust || 0) + A.cap.trust;
      if (A.cap.alert) c.alert = (c.alert || 0) + A.cap.alert;
      if (A.cap.hate) c.hate = Math.max(0, (c.hate || 0) + A.cap.hate);
      if (A.cap.intel) c.intel = (c.intel || 0) + A.cap.intel;
    }

    /* 关在里面才说得出的话。按天数解锁，挑最新的那条。
       出了这间屋子就不会再提。 */
    if (kind === "talk" && c.by === "npc" && c.npc) {
      var _cc = ((D.capChat || {})[c.npc]) || null;
      if (_cc && _cc.length) {
        var _pick = null;
        for (var _i = 0; _i < _cc.length; _i++) if (c.day >= _cc[_i].day) _pick = _cc[_i];
        if (_pick && _pick.text) {
          ui.capLine = _pick.text;
          S.capChatSeen = S.capChatSeen || {};
          S.capChatSeen[c.npc] = S.capChatSeen[c.npc] || {};
          S.capChatSeen[c.npc][_pick.day] = true;
          save();
          return;
        }
      }
    }
    if (A.seq && lines.length) {
      /* 洗、吃这类天天做的事：按顺序念，念完一轮再从头。
         随机取的话，两周里会有三四天撞上同一段。 */
      S.capSeq = S.capSeq || {};
      var _k2 = "seq_" + kind;
      S.capSeq[_k2] = (S.capSeq[_k2] || 0) % lines.length;
      ui.capLine = lines[S.capSeq[_k2]];
      S.capSeq[_k2]++;
    } else {
      ui.capLine = lines.length ? lines[Math.floor(rnd() * lines.length)] : "";
    }
    save();
  }

  /* 逃：三种走法 */
  function captivityEscape(method) {
    var c = ensureCaptivity();
    if (!c.active || c.by !== "npc") return;
    var P = ((captivityData().npcSide || {})[c.npc]) || {};
    var esc = P.escape || {};
    var ok = false;
    var why = "";

    /* 祂把你带到的地方没有门，也没有墙。
       偷跑和硬闯都是往前走——走很久，光还是在那么远。 */
    if (c.npc === "nameless" && (method === "sneak" || method === "force")) {
      /* 用祂自己那两段（三步远 / 回到原地），不要另写一句盖掉它 */
      var _NS = (((D.captivity || {}).npcSide || {}).nameless || {}).escape || {};
      ui.capLine = (method === "sneak" ? _NS.sneak : _NS.force) ||
        "你往前走。走了很久，远方的光还是那么远。\n" +
        "回头看，那个地方还在原地。\n" +
        "这地方没有门。也没有墙。你只能往回走。";
      c.alert = (c.alert || 0) + 1;
      save();
      return;
    }

    /* 这地方关得住吗。
       有钱人的房子是真好——院墙、门禁、十九层，逃出去要更高的本事。
       莫尔那种半地下室，门锁是旧的，一拧就开：
       他不靠锁留人，他靠站在门口。 */
    var _lockAdd = 0;
    var _H = (D.npcHomes || {})[c.npc] || null;
    if (_H && _H.rent) {
      /* 别墅和高层：翻墙、撬门这些都别想了。
         那种地方你只剩一条路——跟他谈，或者等他松口。 */
      if (_H.rent.escape === "hard") _lockAdd = 99;
      else if (_H.rent.escape === "medium") _lockAdd = 2;
    }

    if (method === "trust") {
      ok = (c.trust || 0) >= 3;
      why = "你没有再提走的事。";
    } else if (method === "talk") {
      ok = (skillLv("嘴皮") >= 6) || fav(c.npc) >= 70;
      why = "你说了很久。";
    } else if (method === "sneak") {
      ok = (skillLv("手巧") + ri(0, 2)) >= 5 + _lockAdd;
      why = "你等到最安静的时候。";
    } else {
      /* ⚠️ 这里原本写的是 skillLv("体力")，但体力是 stats 不是 skills，
         查出来恒为 0——「硬闯」这条线因此是死路。改成体格。 */
      ok = (skillLv("体格") + ri(0, 2)) >= 5 + _lockAdd;
      why = "你决定不等了。";
    }
    /* 警觉越高越难 */
    if (ok && c.alert >= 2 && rnd() < 0.5) { ok = false; why = "他已经防着这一手了。"; }

    if (ok) {
      ui.capStage = "out";
      ui.capLine = (esc[method] || "") || "你走了出去。";
      captivityEnd("escaped");
      return;
    }
    /* 「跟他开口」没到火候时，不该说成「被防住了」——那不是同一件事 */
    if (method === "trust") {
      ui.capLine = "你开了口。他听完，没有回答。\n过了一会儿他说：「再等等。」\n你不知道这个「再等等」是敷衍，还是他真的在想。";
      save();
      return;
    }
    c.alert++;
    S.stats.压力 = clamp(S.stats.压力 + 10, 0, 100);
    ui.capLine = why + "\n没有走成。\n他没有发火，只是把门看了一会儿，然后坐下了。";
    save();
  }

  /* 结束：逃 / 被救 / 放人 / 熬满 */
  function captivityEnd(reason, who) {
    /* 江雪、孙栀关过你，外面就是「请病假」。
       这件事得留下痕迹——不然那句话就只是嘴上说说。 */
    try {
      var _cc = captivityOf();
      if (_cc && _cc.active && _cc.by === "npc" && (_cc.npc === "chair" || _cc.npc === "sunzhi")) {
        S.flags = S.flags || {};
        S.flags.schoolLeave = { by: _cc.npc, until: S.day + 14, since: S.day };
      }
    } catch (e1) {}
    var c = ensureCaptivity();
    if (!c.active) return;
    var npcId = c.npc;
    var by = c.by;
    c.active = false;
    c.escaped = reason;
    ui.view = "captivity";
    ui.capStage = "done";

    if (reason === "rescued") {
      var R = ((captivityData().rescue || {})[who] || {});
      ui.capLine = (R.text || "有人把你带出去了。");
      S.fav[who] = clamp((S.fav[who] || 0) + 6, 0, 200);
      S.flags["owe_rescue_" + who] = true;
      log("【" + ((D.npcs[who] || {}).name || "有人") + "】把你带出去了。", "npc");
    } else if (reason === "escaped") {
      ui.capLine = (ui.capLine || "") + "\n\n你出来了。";
      S.stats.压力 = clamp(S.stats.压力 - 5, 0, 100);
    } else if (reason === "released") {
      var P = ((captivityData().mySide || {})[npcId]) || {};
      ui.capLine = (P.end || "你把他放了。");
      S.stats.压力 = clamp(S.stats.压力 + 10, 0, 100);
    } else {
      ui.capLine = "这件事结束了。";
    }
    if (by === "npc") {
      S.flags.cap_escaped = (S.flags.cap_escaped || 0) + 1;
      if (S.breakup && S.breakup[npcId]) S.breakup[npcId].captivityOver = true;
    }
    save();
  }

  /* 主角能不能关某个人 */
  function captivityCanTake(id) {
    if (!id || !D.npcs[id]) return false;
    if (!S.met[id]) return false;
    if (npcGone(id)) return false;
    var c = captivityOf();
    if (c.active) return false;
    if (!(captivityData().mySide || {})[id]) return false;
    if (fav(id) < ((captivityData().rule || {}).minFav || 20)) return false;
    return true;
  }

  function captivityLevelOk(level) {
    if (level !== "forever") return true;
    return (S.flags.disp_hard || 0) >= 2;
  }

  /* 被关着也要睡觉：直接翻到第二天，让 beginDay 去推 captivityTick */
  function captivityNextDay() {
    var c = ensureCaptivity();
    if (!c.active) return;
    var m = ((S.minute % 1440) + 1440) % 1440;
    beginDay(m);
    ui.view = "captivity";
    ui.capStage = "main";
    save();
  }

  /* 玩家是自己捏的人：名字自己起，性别自己选。
     所以正文里不能写死「林」或「小伙子」，一律用占位符：
       {name}     → 玩家名字
       {boygirl}  → 小伙子 / 姑娘
       {kid}      → 小子 / 丫头
       {ta}       → 他 / 她（指玩家自己时用）
     放在 log 之前，因为所有正文最终都会经过 log。 */
  function fillVars(txt) {
    if (typeof txt !== "string") return txt;
    var out = txt;
    if (out.indexOf("{name}") >= 0) {
      var nm = (S && S.name) ? String(S.name) : "";
      if (!nm) nm = "你";
      out = out.split("{name}").join(nm);
    }
    if (out.indexOf("{boygirl}") >= 0) {
      out = out.split("{boygirl}").join((S && S.gender === "女") ? "姑娘" : "小伙子");
    }
    if (out.indexOf("{kid}") >= 0) {
      out = out.split("{kid}").join((S && S.gender === "女") ? "丫头" : "小子");
    }
    if (out.indexOf("{ta}") >= 0) {
      out = out.split("{ta}").join((S && S.gender === "女") ? "她" : "他");
    }
    return out;
  }

  function log(msg, kind) {
    var _t = fillVars(msg);
    var _k = kind || "sys";
    S.log.unshift({ text: _t, kind: _k });
    if (S.log.length > 60) S.log.pop();
    /* 这个游戏没有常驻日志栏：地点页的「近况」只取非 npc 的那条，
       独立视图（教堂/银行/事业/典当…）干脆什么都不显示。
       结果就是很多动作「点了没反应」。这里留一份「最近一次有意义的事」，
       由 UI 在页面顶部显示；换地方会清掉，避免串台。 */
    /* 除了「时间流逝」这类纯时间日志，其它都值得在页面上留一句。
       银行的「你存了…」、商店的「你买下…」用的都是默认 sys，
       以前它们也看不到。 */
    if (_k !== "time") ui.lastLine = _t;
  }

  /* ---------------- 存档 ---------------- */
  /* 浏览器端走 storage.js（localStorage + IndexedDB 双写，超 5MB 不丢档）；
     Node 测试桩没有 window.Storage，自动退回内部 storage 桩——两条路径语义一致。 */
  var SAVE_KEY = "anchao_save_v1";
  /* 事件快照：只留基本类型字段。
     为什么需要它：剧情是先从队列里 take 出来、再放进 ui.event 的，
     而 ui 不入存档——玩家中途刷新，那条剧情就永久消失了。
     为什么不能整个存：sqchoice 的 ev 里挂着 sq/node 的引用，
     JSON 会把整条支线复制进存档（体积暴涨）。 */
  var SNAP_EVENT_TYPES = {
    favstory: 1, relnode: 1, echo: 1, crack: 1, together: 1,
    confess: 1, date: 1, outfitreact: 1, encounter: 1
  };
  function snapEvent(ev) {
    if (!ev || !SNAP_EVENT_TYPES[ev.type]) return null;
    var o = { type: ev.type };
    for (var k in ev) {
      var v = ev[k];
      if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") o[k] = v;
    }
    return o;
  }

  /* 多槽位存档：
       save()        → 自动存档位（slot 0），每回合走存，不覆盖玩家手动存的槽
       save(n)       → 手动存到槽 n（1..6）
       load()        → 载入最近一次存档
       load(n)       → 载入指定槽
       老存档（anchao_save_v1）自动成为槽 1，不用迁移。 */
  function save(slot) {
    var manual = (typeof slot === "number" && slot > 0);
    var sl = manual ? slot : 0;
    try {
      S.savedAt = Date.now();
      S.saveSlot = sl;
      S.uiSnap = {
        view: ui.view, npc: ui.npc, eventFrom: ui.eventFrom,
        event: snapEvent(ui.event), npcLine: ui.npcLine
      };
      var json = JSON.stringify(S);
      var meta = {
        name: S.name || "无名",
        day: S.day || 1,
        place: (D.locations && D.locations[S.loc] && D.locations[S.loc].name) || "",
        money: (typeof S.money === "number") ? S.money : 0,
        term: (S.school && S.school.term) || "",
        savedAt: S.savedAt
      };
      if (typeof window !== "undefined" && window.Storage && window.Storage.save) {
        var r = window.Storage.save(sl, json, meta);
        S.saveKB = r.kb;   // 记录体积，侧栏显示
        return true;
      }
      storage.setItem(SAVE_KEY, json);
      return true;
    } catch (e) { return false; }
  }
  function load(slot) {
    var sl = (slot === undefined || slot === null) ? latestSlot() : slot;
    if (sl === undefined || sl === null || sl < 0) return false;
    try {
      var t = null;
      if (typeof window !== "undefined" && window.Storage && window.Storage.load) t = window.Storage.load(sl);
      if (!t) t = storage.getItem(SAVE_KEY);
      if (!t) return false;
      S = migrate(JSON.parse(t));
      S.saveSlot = sl;
      return true;
    } catch (e) { return false; }
  }
  function hasSave(slot) {
    try {
      if (typeof window !== "undefined" && window.Storage && window.Storage.hasSave) {
        /* 无参：标题页「继续游戏」——任意槽（含自动位）有档就能继续 */
        if (slot === undefined) return latestSlot() >= 0;
        return window.Storage.hasSave(slot);
      }
      return !!storage.getItem(SAVE_KEY);
    } catch (e) { return false; }
  }
  /* 给存档写一句备注 */
  function setSaveNote(slot, note) {
    try {
      if (typeof window !== "undefined" && window.Storage && window.Storage.setNote) return window.Storage.setNote(slot, note);
      return false;
    } catch (e) { return false; }
  }
  /* 删除一个槽（不动自动存档，除非传 0） */
  function deleteSave(slot) {
    try {
      if (typeof window !== "undefined" && window.Storage && window.Storage.clear) window.Storage.clear(slot);
      else storage.removeItem(SAVE_KEY);
      return true;
    } catch (e) { return false; }
  }
  /* 列出 1..6 号手动槽 */
  function listSaves() {
    if (typeof window !== "undefined" && window.Storage && window.Storage.list) return window.Storage.list();
    return [{ slot: 1, exists: !!storage.getItem(SAVE_KEY), meta: null, kb: 0 }];
  }
  /* 自动存档位的信息 */
  function autoSaveInfo() {
    if (typeof window !== "undefined" && window.Storage && window.Storage.auto) return window.Storage.auto();
    var has = !!storage.getItem(SAVE_KEY);
    return { slot: 0, exists: has, meta: null, kb: 0 };
  }
  /* 最近一次存档所在的槽（-1 = 没有任何存档） */
  function latestSlot() {
    if (typeof window !== "undefined" && window.Storage && window.Storage.latestSlot) return window.Storage.latestSlot();
    return storage.getItem(SAVE_KEY) ? 0 : -1;
  }

  /* ---------------- 时间与推进（24 小时制） ---------------- */
  // 一天从 06:00 清醒开始；行为按"小时数"推进真实时间。
  var DAY_START = 360;      // 06:00（18 岁学生的作息：6 点起，8 点第一节课，中间两小时留给吃饭/洗澡/晨跑）
  var DAY_END = 1560;       // 26:00（即次日 02:00），过了这个点算熬夜

  // atMinute：进入新一天时的钟表分钟（默认 06:00）。
  // 熬夜跨午夜时传入真实分钟（如 02:30 = 150），让时间保持连续；睡觉则用默认 06:00。
  function beginDay(atMinute) {
    // 进入新的一天
    var finishedDay = S.day;
    S.day += 1;
    S.minute = (atMinute == null) ? DAY_START : ((atMinute % 1440) + 1440) % 1440;
    S.weather = rollWeather();
    S.restCount = 0;
    if (typeof settleWallets === "function") { try { settleWallets(); } catch (e) {} } else if (typeof engineSettleWallets === "function") { try { engineSettleWallets(); } catch (e) {} }
    // 政治文化：文化认同/体面/声望衰减/通缉回落/节日
    try { if (typeof polityTick === "function") polityTick(); } catch (e) {}
    // 银行：存款利息 / 贷款计息（30 天一期）
    try { if (typeof bankSettle === "function") bankSettle(); } catch (e) {}
    // 传导：到期的风声今天听说
    try { if (typeof relayTick === "function") relayTick(); } catch (e) {}
    // 裂缝：某个人身上该裂的地方，今天裂了
    try { if (typeof crackTick === "function") crackTick(); } catch (e) {}
    /* 处置链：他最近不太对 → 一天一天往前走 */
    try { if (typeof disposalTick === "function") disposalTick(); } catch (e) {}
    /* 囚禁：掉状态 / 阶段推进 / 救援判定 */
    try { if (typeof captivityTick === "function") captivityTick(); } catch (e) {}
    /* 病情：症状扣状态、疗程推进 */
    try { if (typeof illTick === "function") illTick(); } catch (e) {}
    try { if (typeof illDailyCheck === "function") illDailyCheck(); } catch (e) {}
    /* 主线线索够了，K 先生会打来一次 */
    try { if (typeof maybeKPhone === "function") maybeKPhone(); } catch (e) {}
    /* 囚禁触发：分手后处于「恨意」状态，或组织扣人 */
    try {
      if (typeof captivityTrigger === "function" && !(S.captivity && S.captivity.active)) {
        var _capId = captivityTrigger();
        if (_capId) captivityStart(_capId, "npc");
      }
    } catch (e) {}
    /* 社会福利：新月发放 / 停发判定 / 年度复核 */
    try { if (typeof welfareTick === "function") { welfareTick(); welfareAnnual(); } } catch (e) {}
    /* 社交与声望：头衔该上就上，该退就退 */
    try { if (typeof titleTick === "function") titleTick(); } catch (e) {}
    try { if (typeof ensureSchool === "function") ensureSchool(); } catch (e) {}
    // 学务结算：针对刚过去的那一天（finishedDay）判定出勤与期末考核
    if (typeof schoolDailyTick === "function") { try { schoolDailyTick(finishedDay); } catch (e) {} }
    var k;
    for (k in S.eventCooldown) if (S.eventCooldown[k] > 0) S.eventCooldown[k]--;
    for (k in S.chanceDone) if (S.chanceDone[k] > 0) S.chanceDone[k]--;
    var sz = seasonOf(S.day);
    if (sz !== seasonOf(S.day - 1)) {
      log("【季节】" + sz + "天来了。港城的空气换了一种味道。");
      var pool = D.seasonEvents && D.seasonEvents[sz];
      if (pool && pool.length && rnd() < 0.8) {
        ui.event = { type: "season", ev: pick(pool) };
    if (ui.view !== "event") ui.eventFrom = ui.view;
        ui.view = "event";
      }
    }
    /* 通缉每天自然衰减：不主动作事，风头会慢慢过去 */
    try {
      if (S.polity && S.polity.heat > 0) {
        var _d = ((D.wanted || {}).decay || {}).perDay || 1;
        S.polity.heat = clamp(S.polity.heat - _d, 0, 100);
      }
    } catch (err) {}
    log("【新的一天】第" + S.day + "天 · " + WK[weekdayOf(S.day)] + " · " + fmtTime(S.minute) + " · " + S.weather);
  }
  function newDay() { beginDay(); }

  // 推进 hours 小时（可以是小数，如 0.5 = 半小时）。返回实际经过的小时数。
  /* —— 酒店房态兜底 ——
     退房手续只在房间视图里办；而离开房间视图后（点「回到酒店大堂」或顶栏导航），
     如果一直没回房，过了退房时限的房态会永远挂着——npcWhere 一直返回
     「请了假，在酒店房间里」，对方看起来永远不上班（殿下遇到的正是这个）。
     每次行动/时间推进前自动结清：不搬家（人在哪儿就在哪儿），只结账 + 清房态。 */
  function ensureHotelSettled() {
    var hs = S.hotelStay;
    if (!hs) return;
    if (ui.view === "hotelroom") return;   // 在房间里：交给 hotelRoomAct 的强制退房流程（有完整结账差分）
    if (!hotelRoomOverdue()) return;
    var id = hs.npc, npc = D.npcs[id], cfg = hotelCfg(id) || {};
    var pr = npc && npc.gender === "女" ? "她" : "他";
    var nm = npc ? npc.name : "那位";
    var payLine;
    if (cfg.pay === "aa" && S.money >= 75) {
      moneySafe(S.money - 75);
      payLine = "前台按你们说好的把账结了：你那份 ¥75 从账上划走，" + nm + "的那份" + pr + "自己付了。";
    } else if (cfg.pay === "aa") {
      payLine = "你不在房间里，你那份没能付——" + nm + "看了一眼账单，把整单都结了：「下次一起补上。」";
    } else {
      payLine = "你不在房间里。" + nm + "把账结了：「这种地方，本就该我付。」";
    }
    log("过了退房时限，临海酒店的房间收走了。\n" + payLine + "\n（" + nm + "回去上班了——请掉的假，到此刻为止。）");
    S.hotelStay = null;
  }

  function advance(hours, opts) {
    opts = opts || {};
    if (!hours || hours <= 0) return 0;
    ensureHotelSettled();
    var before = S.minute;
    var beforeDay = S.day;
    S.minute += Math.round(hours * 60);
    if (!opts.noDecay) {
      S.stats.饱食 = clamp(S.stats.饱食 - hours * 2.4, 0, 100);
      S.stats.清洁 = clamp(S.stats.清洁 - hours * 1.6, 0, 100);
      S.stats.体力 = clamp(S.stats.体力 - hours * 3.0, 0, 100);
      // 饿着更累：饱食低于 20 时体力掉得更快、压力涨得更快（不直接死，但撑不久）
      if (S.stats.饱食 < 20) {
        S.stats.体力 = clamp(S.stats.体力 - hours * 2.0, 0, 100);
        S.stats.压力 = clamp(S.stats.压力 + hours * 1.5, 0, 100);
      }
      // 穿着影响：天气冷/下雨时，保暖不足会额外掉体力、涨压力（穿得暖能顶住）
      var cold = coldStress();
      if (cold > 0) {
        S.stats.体力 = clamp(S.stats.体力 - hours * cold * 1.5, 0, 100);
        S.stats.压力 = clamp(S.stats.压力 + hours * cold * 1.1, 0, 100);
      }
      // 透气不足、天气闷热时也会难受
      var hot = hotStress();
      if (hot > 0) {
        S.stats.清洁 = clamp(S.stats.清洁 - hours * hot * 1.8, 0, 100);
        S.stats.压力 = clamp(S.stats.压力 + hours * hot * 0.8, 0, 100);
      }
    }
    // 跨天：每超过 24:00 就翻到新的一天，但钟表时间保持连续
    // （如 23:30 再走 3 小时 = 次日 02:30，而不是被重置成早上 06:00）
    var guard = 0;
    var crossed = 0;
    while (S.minute >= 1440 && guard++ < 8) {
      S.minute -= 1440;
      crossed++;
      var wake = S.minute;                       // 保留真实的钟表分钟
      log("【过零点】钟敲过了午夜，第" + S.day + "天结束了，进入第" + (S.day + 1) + "天。");
      beginDay(wake);                            // 用真实分钟开新的一天（不再是 06:00）
      // 注意：不 break —— 若一次推进跨了两天（如睡 20 小时），循环会继续处理
    }
    if (crossed > 0) {
      log("【熬夜】" + fmtTime(S.minute) + "，你还在外面。第" + S.day + "天已经开始，别熬太狠。", "time");
    }
    // 同一日内，时间自然走过某些"已下课但没上"的节 → 自动记旷课（课程不等人）
    if (!opts.noSchoolTick && S.day === beforeDay) {
      try { schoolClockTick(before % 1440, S.minute % 1440); } catch (e) {}
    }
    /* 留宿的客人：到了他自己那个点就走（上学日有人送你到校） */
    try { homeGuestTick(); } catch (e) {}
    if (!opts.noPressure) applyStatePressure();
    if (!opts.noClock) log("（时间流逝 · " + fmtSpan(hours) + "）现在是 " + fmtTime(S.minute) + "。", "time");
    /* 通缉盘查：挂在时间推进上。act() 里太多提前 return，只有这里能收全。 */
    if (!opts.noPatrol) { try { patrolTry(); } catch (err) {} }
    return hours;
  }

  // 时间从 fromMin 走到 toMin（同一天内的分钟数）时，把"已经下课却没上"的节记为旷课。
  // 这样玩家不去上课、时间照样流逝，错过了就是错过了——课程不因玩家不选择而暂停。
  function schoolClockTick(fromMin, toMin) {
    if (toMin <= fromMin) return;
    if (typeof isSchoolDay === "function" && !isSchoolDay()) return;
    if (S.school && S.school.exempt) return;
    var wd = weekdayOf(S.day);
    if (wd >= 6) return;
    var periods;
    try { periods = todayPeriods(); } catch (e) { return; }
    for (var i = 0; i < periods.length; i++) {
      var p = periods[i];
      if (p.done) continue;
      if (p.type === "self" || p.type === "club") continue;   // 自习/社团不算硬性考勤
      var toMinAbs = p.to * 60;
      // 这一节的"下课时刻"落在本次推进区间内，且此前没上 → 旷课
      if (toMinAbs > fromMin && toMinAbs <= toMin) miisPeriod(p, "错过");
    }
  }

  // 当前是否深夜（22:00 之后）
  function isLateNight() { var m = ((S.minute % 1440) + 1440) % 1440; return m >= 1320 || m < 300; }

  // 寒冷压力：天气寒冷 + 保暖不足 → 额外损耗（0~2）
  function coldStress() {
    var w = S.weather || "晴", need = 0;
    var m = seasonOf(S.day);
    if (m === "冬") need = 5; else if (m === "秋") need = 3;
    if (w.indexOf("大雨") >= 0 || w.indexOf("雷暴") >= 0) need = Math.max(need, 5);
    else if (w.indexOf("小雨") >= 0 || w.indexOf("雾") >= 0) need = Math.max(need, 4);
    else if (w.indexOf("多云") >= 0) need = Math.max(need, 2);
    if (need <= 0) return 0;
    var lack = need - (S.warmth || 0);
    return lack > 0 ? Math.min(2, lack * 0.3) : 0;
  }
  // 闷热压力：夏季 + 透气不足
  function hotStress() {
    var w = S.weather || "晴", need = 0;
    var m = seasonOf(S.day);
    if (m === "夏") need = 4;
    if (w === "晴") need = Math.max(need, 4);
    else if (w.indexOf("多云") >= 0) need = Math.max(need, 2);
    if (need <= 0) return 0;
    var lack = need - (S.breath || 0);
    return lack > 0 ? Math.min(2, lack * 0.25) : 0;
  }

  // 各行动的耗时（小时）——供 UI 在按钮上显示"约 N 小时"
  /* 每个动作要花多久。
     照现实排：递个东西不该三小时，买盒药不该一个钟头。
     没列出来的按 actionHours() 里的分类兜底，不再一律算 1 小时。 */
  var ACTION_HOURS = {
    /* —— 整块时间 —— */
    "睡觉": 8, "住一晚": 8, "过夜": 8,
    "接活": 3, "接私活": 3, "接零工": 3,   /* 一天短工就这么长 */
    "打工（店员）": 4, "打工（夜班）": 4, "打工（助手）": 3,
    "打工（打手/荷官）": 3, "打工（拳手）": 2, "打工（黑客）": 3,
    "打工（侍应生/舞者）": 3, "打工": 3, "拆船": 3, "帮忙": 2,

    /* —— 正经事 —— */
    "查资料": 2, "自学": 2, "写作业": 2, "补课": 2, "参加社团": 2,
    "体育课": 2, "练体格": 1.5, "翻找锁着的房间": 2, "整理屋子": 1,
    "见不该见的人": 1.5, "交易": 1, "藏东西": 0.5,
    "打理生意": 2, "看店": 2,

    /* —— 一会儿的事 —— */
    "赌钱": 1.5, "下注": 1.5,
    "打架": 1, "找人打架": 1,
    "跑步": 0.75, "沿堤跑步": 0.75,
    "吃饭": 0.5, "吃夜宵": 0.5, "买吃的": 0.5,
    "查看父母遗物": 1, "治伤": 1,
    "听社区八卦": 0.5, "听消息": 0.5, "打听消息": 0.5, "套情报": 0.5, "观察人": 0.5,
    "看人下棋": 0.5, "观察邻居": 0.5,
    "和老板娘闲聊": 0.5, "和常叔闲聊": 0.5, "找老板聊": 0.5, "找医生聊天": 0.5, "找老郑聊天": 0.5,

    /* —— 顺手的事 —— */
    "买药": 0.25, "洗澡": 0.5, "整理仪容": 0.25, "洗把手": 0.25,
    "偶遇NPC": 0.25, "碰碰运气": 0.25, "办事": 0.5, "社会福利": 1,
    "看公告": 0.25, "看船": 0.25, "帮忙递工具": 0.5
  };
  function actionHours(a) {
    if (!a) return 0.5;
    if (ACTION_HOURS[a] != null) return ACTION_HOURS[a];
    /* 没列出来的，按字面猜一个合理值 */
    if (a.indexOf("买") === 0) return 0.25;          /* 买样东西 */
    if (a.indexOf("看") === 0) return 0.25;          /* 看一眼 */
    if (a.indexOf("问") === 0) return 0.25;          /* 问句话 */
    if (a.indexOf("找") === 0 || a.indexOf("拜访") === 0) return 0.5;
    if (a.indexOf("打工") === 0 || a.indexOf("干") === 0) return 3;
    if (a.indexOf("练") === 0 || a.indexOf("学") === 0) return 2;
    if (a.indexOf("聊") >= 0) return 0.5;
    return 0.5;
  }
  // 把小时数格式化成人类可读的时长
  function fmtSpan(h) {
    if (!h) return "0 分钟";
    var mins = Math.round(h * 60);
    var hh = Math.floor(mins / 60), mm = mins % 60;
    if (hh && mm) return hh + " 小时 " + mm + " 分";
    if (hh) return hh + " 小时";
    return mm + " 分钟";
  }

  /* ============================================================
     位置感：一个动作「此刻能不能做」
     ------------------------------------------------------------
     以前地点页的动作表是死的：凌晨三点也能「找孙栀」，周日上午也能「参加社团」，
     点下去时间照走，人根本没来。「找孙栀/罗维尔」更糟——两个都不在时，
     代码会落回第一个候选，于是永远只见到孙栀。
     这里把判断集中到一处，ui.js 只管照着渲染：
       · 找人类的动作：只看此刻真在场的人，谁都不在就不出现
       · 有时段的活动（社团/认识同学）：不在时段就显灰，并写清楚为什么
     ============================================================ */
  var NPC_FIND = {
    "找莫尔聊天": "moer", "找小蝶/白月夜": ["xiaodie", "baiyeyue"], "找周太太": "zhou",
    "找孙栀/罗维尔": ["sunzhi", "luowei"], "找顾冬": "gudong", "找克瑞斯": "kerui",
    "见老郑": "laozheng", "见守塔人": "shou_ta",
    "找科伦/陆警官": ["kelun", "lu"], "找陆警官": "lu", "找科伦": "kelun",
    "找白月夜": "baiyeyue", "找小蝶": "xiaodie",
    "拜访周太太": "zhou", "找罗维尔": "luowei", "找孙栀": "sunzhi"
  };

  /* 店主/摊主这类没有作息表的人，默认守在自己的地方 */
  function npcPresentAt(id, loc) {
    if (!id) return false;
    if (npcLoc(id) === loc) return true;
    var tb = D.timetable && D.timetable[id];
    if (!tb || !tb.length) return true;
    return false;
  }

  var CHAT_BY_LOC = {
    restaurant: "n_rest_boss", friedchicken: "n_friedchicken_boss", convenience: "n_conv_owner",
    pawn: "fanglaoban", netbar: "n_netbar_boss", stalls: "n_stall_vendor",
    snackstall: "n_snackstall_boss", repair: "n_repair_boss", dock: "laozheng", clinic: "xuyisheng"
  };
  function chatNpcFor(a) {
    if (a === "找老郑聊天") return "laozheng";
    if (S.loc && CHAT_BY_LOC[S.loc]) return CHAT_BY_LOC[S.loc];
    return null;
  }

  function whereaboutsLine(ids) {
    var names = [];
    for (var i = 0; i < ids.length; i++) {
      var n = (D.npcs || {})[ids[i]];
      if (n && n.name) names.push(n.name);
    }
    var h = hourOf();
    var when = (h >= 22 || h < 6) ? "这个点" : (h < 9 ? "这么早" : "这会儿");
    return "（" + names.join("、") + when + "不在这儿。要找人，得按他的作息来——人不会为了等你，把自己的日子停在那儿。）";
  }

  /* 校园此刻有没有学生 */
  function campusOpen() {
    var wd = todayWeekday(), h = hourOf();
    var t = (D.termOf ? D.termOf(S.day) : null);
    if (t && t.holiday) return { ok: false, why: "放假，学校里没人" };
    if (wd < 1 || wd > 5) return { ok: false, why: "周末，学校里没人" };
    if (h < 7.5 || h >= 19) return { ok: false, why: "这个点学校里没人" };
    return { ok: true };
  }

  /* 社团：周二下午两节（15:00-17:00）；活动室放学到晚上八点都有人 */
  function clubWindow() {
    var wd = todayWeekday(), h = hourOf();
    var t = (D.termOf ? D.termOf(S.day) : null);
    if (t && t.holiday) return { ok: false, why: "假期，社团不开" };
    if (wd < 1 || wd > 5) return { ok: false, why: "周末没有社团活动" };
    if (S.loc === "school") {
      if (wd !== 2) return { ok: false, why: "社团在周二下午" };
      if (h < 15 || h >= 17) return { ok: false, why: "社团 15:00 才开始" };
      return { ok: true };
    }
    if (S.loc === "clubroom") {
      if (h < 15 || h >= 20) return { ok: false, why: "活动室 15:00 后才有人" };
      return { ok: true };
    }
    return { ok: false, why: "这儿没有社团" };
  }

  /* 给 UI：某个动作此刻该不该出现、叫什么名字、能不能点 */
  function actionInfo(a) {
    var hrs = actionHours(a);
    if (NPC_FIND[a]) {
      var cands = Array.isArray(NPC_FIND[a]) ? NPC_FIND[a] : [NPC_FIND[a]];
      var here = [];
      for (var i = 0; i < cands.length; i++) { if (npcPresentAt(cands[i], S.loc)) here.push(cands[i]); }
      if (!here.length) return null;          // 人不在，就别摆这个按钮
      var label = "找" + here.map(function (id) { return (D.npcs[id] || {}).name || id; }).join(" / ");
      return { name: label, hours: hrs, disabled: false, why: "" };
    }
    if (a === "参加社团") {
      var cw = clubWindow();
      return { name: a, hours: hrs, disabled: !cw.ok, why: cw.why || "" };
    }
    if (a === "认识同学") {
      if (!campusOpen().ok) return null;
      return { name: a, hours: hrs, disabled: false, why: "" };
    }
    /* 找人闲聊类：人不在就别摆出来。
       只有这四个动作要查在场——以前这里不分动作一律查，结果在炸鸡店
       凌晨把「打工」「吃饭」也一起藏了（店主那个点不在店里）。 */
    if (a === "和老板娘闲聊" || a === "和常叔闲聊" || a === "找老板聊" || a === "找医生聊天" || a === "找老郑聊天") {
      var chatId = chatNpcFor(a);
      if (chatId && !npcPresentAt(chatId, S.loc)) return null;
    }
    return { name: a, hours: hrs, disabled: false, why: "" };
  }

  /* 自学/写作业这一类，按地点给具体的一句，不再一律「你认真做了一阵」 */
  function pickStudyFlavor(a, sk) {
    var F = (D.studyFlavor || {});
    var byLoc = F[S.loc] || {};
    var pool = byLoc[a] || byLoc[sk] || F[a] || F[sk] || null;
    if (pool && pool.length) return pick(pool) + "（" + sk + "经验+）";
    return "你认真做了一阵。" + sk + "经验+。";
  }


  // 入睡：恢复量随"当天已睡次数"递减，杜绝刷属性；凌晨前睡恢复更完整
  function restRestore(mult) {
    S.stats.体力 = clamp(S.stats.体力 + 52 * mult, 0, 100);
    /* 压力也调了一点：日间约 +20，原来只回 25，等于每天都在往上爬。
       一次深度睡眠要能把它压回去，不然「压力」不叫状态，叫计时器。 */
    S.stats.压力 = clamp(S.stats.压力 - 32 * mult, 0, 100);
    S.stats.饱食 = clamp(S.stats.饱食 + 20 * mult, 0, 100);
    S.stats.清洁 = clamp(S.stats.清洁 + 10 * mult, 0, 100);
    S.restCount = (S.restCount || 0) + 1;
    if (S.injury === "轻伤" && rnd() < 0.6) S.injury = "无伤";
  }

  function forceSleep() {
    var m = ((S.minute % 1440) + 1440) % 1440;
    var h = Math.floor(m / 60);
    var mult = S.restCount === 0 ? 1 : (S.restCount === 1 ? 0.55 : 0.3);
    restRestore(mult);
    if (mult < 1) log("【补觉】你打了个盹。睡是睡了，可白天补的觉，总归不如夜里沉。");
    else if (h >= 22 || h < 5) log("【入睡】" + h + " 点了，你睡下。夜深了，这一觉睡得沉，体力恢复、压力消散。");
    else log("【睡了一觉】你在 " + h + " 点睡下了。白天睡觉浅，恢复有限，但时间照样溜走。");
    beginDay();
  }

  /* ---------------- 状态警示与压力 ---------------- */
  function warnCheck() {
    var st = S.stats;
    var msgs = [];
    if (st.饱食 < 15) msgs.push("饥饿：你饿得前胸贴后背，做什么都没力气。（去吃点东西）");
    if (st.清洁 < 15) msgs.push("邋遢：你身上一股味，别人看你的眼神都变了。（回家整理或去便利店）");
    if (st.压力 > 85) msgs.push("濒临界：压力快把你压垮了，去海边走走、睡一觉，别再硬撑。");
    if (st.体力 < 15) msgs.push("虚脱：你四肢发软，再透支下去会出事。（睡觉或吃东西）");
    for (var i = 0; i < msgs.length; i++) {
      if (S.warnings.indexOf(msgs[i]) < 0) {
        S.warnings.push(msgs[i]);
        log("【状态警示】" + msgs[i], "warn");
      }
    }
    if (msgs.length === 0) S.warnings = [];
  }
  // 每推进一段时间后按状态微调：低饱食低清洁低体力累积压力
  function applyStatePressure() {
    var st = S.stats;
    if (st.饱食 < 20) S.stats.压力 = clamp(S.stats.压力 + 3, 0, 100);
    if (st.清洁 < 20) S.stats.压力 = clamp(S.stats.压力 + 2, 0, 100);
    if (st.体力 < 20) S.stats.压力 = clamp(S.stats.压力 + 3, 0, 100);
    if (S.injury === "轻伤") S.stats.压力 = clamp(S.stats.压力 + 1, 0, 100);
    warnCheck();
  }

  /* ---------------- 技能成长 ---------------- */
  // 统一技能上限（此前各处 clamp 上限 5/20 混用，导致"打工/自学练不上去""属性加成没加上"的观感）
  var SKILL_CAP = 8;
  function skillLv(name) { return clamp((S.skills && S.skills[name]) || 0, 0, SKILL_CAP); }
  // 属性联动系数：0 级 = ×1.0，满级(8) = ×1.6。集中定义，各系统统一取用，
  // 让属性不只当门槛卡数值，而是真正影响成长/收益/社交速率。
  function skillFactor(name) { return 1 + (skillLv(name) / SKILL_CAP) * 0.6; }
  function growSkill(skill, base) {
    var st = S.stats;
    var injFactor = (S.injury === "重伤") ? 0.1 : 1;
    var raw = Math.min(st.体力, 100 - st.压力, st.清洁, st.饱食) / 100;
    // 状态系数：保底 0.35（状态再差也能慢慢练），全满 1.0。
    // 旧版是纯乘法，饱食归零时成长直接归零，玩家找不到原因——这是"隐形规则"，改成软惩罚。
    var stateCoeff = (0.35 + clamp(raw, 0, 1) * 0.65) * injFactor;
    var r = rnd();
    var luck = r < 0.2 ? 1.2 : (r < 0.8 ? 1.0 : 0.8);
    var gain = base * stateCoeff * luck;
    S.skills[skill] = clamp(S.skills[skill] + gain, 0, SKILL_CAP);
    // 状态差时明确告诉玩家"为什么练不动"，每天最多提示一次
    if (stateCoeff < 0.6 && !S.flags["growHint_" + S.day]) {
      S.flags["growHint_" + S.day] = true;
      var why = [];
      if (st.饱食 < 45) why.push("饿");
      if (st.体力 < 45) why.push("累");
      if (st.清洁 < 45) why.push("身上不干净");
      if (st.压力 > 55) why.push("心里乱");
      log("（你" + (why.join("、") || "状态不好") + "，学东西比平时吃力。先去吃口东西、洗个澡，或者睡一觉。）", "hint");
    }
  }
  /* 日常锻炼的当日衰减：同一天反复练同一项，收益依次 1 / 0.5 / 0.25 / 0.125。
     防止"站在海边跑一整天"把属性刷满，同时保证零门槛成长路径始终存在。 */
  function dailyTrainDecay(key) {
    var k = "train_" + key + "_" + S.day;
    var n = S.flags[k] || 0;
    S.flags[k] = n + 1;
    return Math.pow(0.5, n);
  }
  // 成长状态系数（供 UI 显示"你现在练得进去吗"）
  function growthCoeff() {
    var st = S.stats;
    var injFactor = (S.injury === "重伤") ? 0.1 : 1;
    return Math.min(st.体力, 100 - st.压力, st.清洁, st.饱食) / 100 * injFactor;
  }

  /* ---------------- 场景文案 ---------------- */
  function sceneText(locId) {
    var L = D.locations[locId];
    if (!L) return "";
    var blk = blockOf(S.minute), w = S.weather, sz = seasonOf(S.day);
    var parts = [L.scene.base];
    if (L.scene.time && L.scene.time[blk]) parts.push(L.scene.time[blk]);
    if (L.scene.weather && L.scene.weather[w]) parts.push(L.scene.weather[w]);
    if (L.scene.season && L.scene.season[sz]) parts.push(L.scene.season[sz]);
    return parts.join("\n\n");
  }

  /* ---------------- NPC 作息表（小时级） ---------------- */
  // 依据 D.timetable 判定：今天(星期) × 此刻(小时) → 地点 + 在做什么
  // 相比旧的"时段"粒度，这里精确到点，作息更像活人。
  function hourOf() { var m = ((S.minute % 1440) + 1440) % 1440; return Math.floor(m / 60); }
  function todayWeekday() { return weekdayOf(S.day); }
  // 返回 { loc, act }，不在场则返回 null
  /* ---------------- 惩罚：落到日程上 ----------------
     不是剧情里说一句"他停职了"就完了——他得真的不在警局。
     拘留在里面的时候，谁都碰不到他。 */
  function punishOf(id) {
    var p = (S.punish || {})[id];
    if (!p) return null;
    if (p.until && S.day >= p.until) {
      delete S.punish[id];
      return null;
    }
    return p;
  }
  function applyPunish(id) {
    var fx = ((D.punishFx || {})[id]) || null;
    if (!fx) return null;
    S.punish = S.punish || {};
    S.punish[id] = {
      kind: fx.kind,
      from: S.day,
      until: fx.days ? (S.day + fx.days) : 0,
      where: fx.where || null,
      note: fx.note || ""
    };
    return S.punish[id];
  }

  function npcWhere(id) {
    /* 死神不走普通作息表：祂的在场由 deathScheduleAt 单独判断，
       否则会同时出现在「NPC 列表」和「作息卡」两个地方。 */
    if (id === "nameless") return null;
    // 酒店房态：共度的那位 NPC 视作请了假——原本的固定行程（上班/上课）当天取消，
    // 退房离开后 S.hotelStay 清空，自动恢复日常行程。
    // ⚠️ 已过退房时限（次日 12:00）却还没办退房手续（玩家一直没回房间）的：
    //    按已退房处理，行程立即恢复——否则 NPC 会永远「挂在酒店」不上班。
    if (S.hotelStay && S.hotelStay.npc === id && !hotelRoomOverdue()) {
      return { loc: "hotel", act: "请了假，在酒店房间里" };
    }
    var tb = D.timetable && D.timetable[id];
    if (!tb || !tb.length) { return legacyWhere(id); }
    var wk = todayWeekday(), h = hourOf();
    for (var i = 0; i < tb.length; i++) {
      var e = tb[i];
      if (e.days && e.days.indexOf(wk) < 0) continue;
      /* 条件作息：有些行程不是「几点到几点」，而是「到哪一天才成立」。
         小蝶的白天在校，是她还清债转学之后才有的事；
         没有这一条，一个还没认识你的舞女会提前坐在你教室最后一排。 */
      if (e.need && !timetableNeed(e.need)) continue;
      if (e.notNeed && timetableNeed(e.notNeed)) continue;
      var from = e.from, to = e.to;
      // 支持跨午夜：from=21,to=24 表示 21:00-24:00；from=24,to=48 表示次日 00:00-24:00
      // 判定统一按"当日小时"做区间匹配，跨午夜时用 or。
      var hit;
      if (from <= to) hit = (h >= from && h < to);
      else hit = (h >= from || h < to);
      if (hit) return { loc: e.loc, act: e.act || "" };
    }
    return null;
  }
  // 兜底：极少数未写进 timetable 的 NPC 走旧逻辑（此处直接返回 null）
  function legacyWhere(id) { return null; }

  /* 作息条目上的附加条件
     need:    { quest: "小蝶的债", stage: 5 }  支线推进到第几段才算数
              { questDone: "小蝶的债" }        支线走完才算数
              { flag: "xxx" }                 有旗才算数
     notNeed: 反过来，满足就不算（用来收掉旧行程） */
  function timetableNeed(nd) {
    if (!nd) return true;
    if (nd.flag && !(S.flags && S.flags[nd.flag])) return false;
    if (nd.quest || nd.questDone) {
      var name = nd.quest || nd.questDone;
      var q = (S.quests && S.quests[name]) || null;
      var stage = q ? (q.stage || 0) : 0;
      var done = !!(q && q.done);
      if (nd.questDone && !done) return false;
      if (nd.stage != null && stage < nd.stage) return false;
      if (nd.notDone && done) return false;
    }
    return true;
  }

  // 兼容旧调用：只取地点
  // 处置掉的人不再出现在任何地方
  function npcLoc(id) {
    if (npcGone(id)) return null;
    /* 惩罚改日程：拘留的不在，停职/停课的换了地方 */
    var p = punishOf(id);
    if (p) {
      /* 拘留在里面，人还在——在监狱，能去看 */
      if (p.kind === "detain") return "prison";
      if (p.where) return p.where;
    }
    var w = npcWhere(id);
    return w ? w.loc : null;
  }
  // 当前在场 NPC 的"在做什么"文案
  function npcDoing(id) { if (npcGone(id)) return ""; var w = npcWhere(id); return w ? w.act : ""; }

  // 已认识的在场 NPC（用于地点页"这里的人"）
  function hereNPCs() {
    return hereNPCsRaw().filter(function (id) {
      var np = D.npcs[id];
      return !(np && np.invisible);   // 卢先生这类：在场但不可见
    });
  }
  function hereNPCsRaw() {
    var out = [];
    for (var id in D.npcs) { if (!S.met[id]) continue; if (npcLoc(id) === S.loc) out.push(id); }
    return out;
  }
  // 未认识、但此刻在场的 NPC（用于"偶遇"——主角可以借此初次认识他们）
  function hereStrangers() {
    var out = [];
    for (var id in D.npcs) { if (S.met[id]) continue; if (D.npcs[id].common) continue; if (D.npcs[id].invisible) continue; if (D.npcs[id].hidden) continue; if (npcLoc(id) === S.loc) out.push(id); }
    return out;
  }
  // 地点在场一览：所有此刻在该地点的 NPC + 在做什么（含未认识的）
  function hereRoster() {
    var out = [];
    for (var id in D.npcs) {
      if (D.npcs[id] && D.npcs[id].invisible) continue;   // 卢先生：在场但见不到本人
      if (D.npcs[id] && D.npcs[id].hidden && !S.met[id]) continue;   // 死神这类：复活前哪儿都不在
      if (npcLoc(id) === S.loc) out.push({ id: id, name: D.npcs[id].name, color: D.npcs[id].color, doing: npcDoing(id), met: !!S.met[id] });
    }
    return out;
  }

  /* ---------------- 偶遇对话（Encounter） ---------------- */
  // 每个 NPC × 每个地点：首见 / 之后，按好感分层；返回 { text, first }
  function pickEncounter(id, locId, tier) {
    var enc = (D.encounters && D.encounters[id] && D.encounters[id][locId]) || null;
    if (!enc) return null;
    var firsts = S.encounterSeen[locId] || {};
    var isFirst = !firsts[id];
    var bucket = isFirst ? enc.first : enc.later;
    if (!bucket) bucket = enc.later || enc.first;
    if (!bucket) return null;
    // 从高到低找第一个不高于当前好感的档位
    var order = [80, 60, 40, 20, 0], text = null;
    for (var i = 0; i < order.length; i++) {
      if (order[i] <= tier && bucket[order[i]]) { text = bucket[order[i]]; break; }
    }
    // 兜底：若当前好感低于所有已写档位（如 later 只写了 20/60/80），取【最低档】而不是 null
    if (!text) {
      var avail = [];
      for (var k in bucket) { if (bucket[k] && !isNaN(parseInt(k, 10))) avail.push(parseInt(k, 10)); }
      if (avail.length) { avail.sort(function (a, b) { return a - b; }); text = bucket[avail[0]]; }
    }
    if (!text) text = bucket[0] || null;
    if (!text) return null;
    if (!S.encounterSeen[locId]) S.encounterSeen[locId] = {};
    S.encounterSeen[locId][id] = true;
    return { text: text, first: isFirst };
  }

  // 主角进入地点时，若在场有"已认识"的 NPC，做一次偶遇（每地点每次进入最多 1 段）
  // 若在场有"未认识"的 NPC，则提示可以上前认识。
  function tryEncounterOnEnter() {
    if (ui.view === "event") return false;
    var here = hereNPCs();
    // 优先进展：已认识者的偶遇对话
    var seenBefore = S.encounterSeen[S.loc] || {};
    var fresh = here.filter(function (id) { return !seenBefore[id] || true; }); // 首次与之后都可能触发
    if (!fresh.length) return false;
    // 避免同一地点短时间内反复触发：当天第一次进入即可
    var key = "enc_" + S.loc + "_" + S.day + "_" + here.join("-");
    if (S.flags[key]) return false;
    S.flags[key] = true;
    var id = pick(fresh);
    var e = pickEncounter(id, S.loc, favTier(id));
    if (!e) return false;
    var npc = D.npcs[id];
    var doing = npcDoing(id);
    var body = (doing ? "（" + npc.name + "正" + doing.replace(/^在/, "") + "。）\n" : "") + e.text;
    ui.event = { type: "encounter", npc: id, text: body, first: e.first };
    if (ui.view !== "event") ui.eventFrom = ui.view;
    ui.view = "event";
    save();
    return true;
  }

  // 人物档案：小传 + 隐藏往事(60) + 随好感解锁的观察 + 人物复杂度层(语言/立场/阴暗面)
  /* 数据里有一批字段写的是「无。她自己的事。」这种占位符。
     以前 UI 只看「有没有值」，于是没有隐藏往事的人，档案里反而挂着
     「无。她自己的事。」——而且还把 bio / hook 的内容复述了一遍。
     这里统一判一次：以「无。」「没有。」开头的，当空处理。 */
  function _nlField(v) {
    if (!v) return "";
    var s = String(v).trim();
    if (/^无[。.]/.test(s) || /^没有[。.]/.test(s) || s === "无" || s === "没有") return "";
    return s;
  }

  function npcProfile(id) {
    var npc = D.npcs[id], deep = (D.npcDeep && D.npcDeep[id]) || {};
    var moral = (D.npcMoral && D.npcMoral[id]) || null;
    var tier = favTier(id), f = fav(id);
    var out = { name: npc.name, title: npc.title, intro: npc.intro, color: npc.color, age: npc.age, gender: npc.gender, tier: tier, fav: f };
    out.bio = deep.bio || "";
    out.hook = (tier >= 60) ? (deep.hook || "") : "";
    out.lore = (tier >= 60) ? (deep.lore || "") : "";
    out.observe = (deep.observe && deep.observe[tier]) ? deep.observe[tier] : "";
    out.favText = (npc.fav && npc.fav[tier]) ? npc.fav[tier] : "";
    // —— 人物复杂度层 ——
    if (moral) {
      // 语言指纹：认识之后即可察觉得到（20+）
      out.voice = (tier >= 20 && moral.voice) ? moral.voice : null;
      // 私心/立场：熟悉之后才看得清（40+）
      out.agenda = (tier >= 40) ? (moral.agenda || "") : "";
      // 阴暗面：信任之后才肯露真（60+）
      out.shadow = (tier >= 60) ? (moral.shadow || "") : "";
      // 撕扯点：亲密之后才敢正视（80）
      out.friction = (tier >= 80) ? (moral.friction || "") : "";
      // 谎言：只有抓到对应的线索，才会在档案里被标注
      out.lie = "";
      if (moral.lieClue && S.mainClues.some(function (c) { return c.indexOf(moral.lieClue) >= 0; })) out.lie = moral.lie || "";
      // 关系网：她/他与旁人的牵绊（认识即可见，20+）
      out.relations = (tier >= 20) ? (moral.relations || null) : null;
    }
    // —— 校园小传（若有）——
    var sdeep = (D.schoolDeep && D.schoolDeep[id]) || null;
    if (sdeep) {
      if (!out.bio && sdeep.bio) out.bio = sdeep.bio;
      out.schoolTie = (tier >= 40) ? (sdeep.tie || "") : "";
    }
    return out;
  }
  // 线索链：把已收集线索按幕归类
  function clueChainView() {
    var chain = (D.clueChain && D.clueChain.acts) || [];
    var out = [];
    for (var i = 0; i < chain.length; i++) {
      var act = chain[i], items = [];
      for (var j = 0; j < S.mainClues.length; j++) {
        var clue = S.mainClues[j];
        for (var k = 0; k < act.keys.length; k++) {
          if (clue.indexOf(act.keys[k]) >= 0) { items.push(clue); break; }
        }
      }
      out.push({ stage: act.stage, name: act.name, desc: act.desc, items: items, unlocked: i <= S.main.stage });
    }
    return out;
  }

  /* ---------------- 人物关系网（草灰蛇线） ---------------- */
  // 只展示"已认识双方"的关系，避免开局剧透全局
  function relationsView() {
    var list = (D.relations || []), out = [];
    for (var i = 0; i < list.length; i++) {
      var r = list[i], a = D.npcs[r.a], b = D.npcs[r.b];
      if (!a || !b) continue;
      var aMet = !!S.met[r.a], bMet = !!S.met[r.b];
      if (!aMet && !bMet) continue;
      out.push({
        a: r.a, b: r.b, an: a.name, bn: b.name, ac: a.color, bc: b.color,
        type: r.type, text: r.text,
        full: aMet && bMet
      });
    }
    return out;
  }
  // 两人同时在场时，插入一段"互相看不顺眼/有旧账"的立场冲突
  function pickClash(ids) {
    var list = (D.clashes || []);
    var pool = [];
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (ids.indexOf(c.a) >= 0 && ids.indexOf(c.b) >= 0) pool.push(c);
    }
    if (!pool.length) return null;
    var c2 = pick(pool), a = D.npcs[c2.a], b = D.npcs[c2.b];
    // 只有双方都已认识，才会当着你的面把话说到这个份上
    if (!a || !b) return null;
    return { text: c2.text, a: a.name, b: b.name };
  }
  // 两人同时在场且有一段"同场戏"时，优先搬出那段戏（比单句冲突更有剧情厚度）
  function pickScene(ids) {
    var list = (D.scenes || []);
    var pool = [];
    for (var i = 0; i < list.length; i++) {
      var sc = list[i];
      if (S.sceneSeen && S.sceneSeen[sc.a + "_" + sc.b]) continue;
      if (ids.indexOf(sc.a) >= 0 && ids.indexOf(sc.b) >= 0) pool.push(sc);
    }
    if (!pool.length) return null;
    var sc2 = pick(pool);
    if (!S.sceneSeen) S.sceneSeen = {};
    S.sceneSeen[sc2.a + "_" + sc2.b] = true;
    var an = (D.npcs[sc2.a] || {}).name || sc2.a, bn = (D.npcs[sc2.b] || {}).name || sc2.b;
    return { title: sc2.title, text: sc2.text, an: an, bn: bn };
  }

  /* ---------------- 伏笔（plant → payoff） ---------------- */
  // 伏笔埋下：随线索推进自然触发。返回被埋下的伏笔（供 UI 提示）
  function plantForeshadows() {
    var list = (D.foreshadows || []), planted = [];
    for (var i = 0; i < list.length; i++) {
      var f = list[i];
      if (S.fsPlanted[f.id]) continue;
      if (S.mainClues.length >= (f.plantAt || 1)) {
        S.fsPlanted[f.id] = S.day;
        planted.push(f);
        log("【伏笔】" + f.plantText, "clue");
      }
    }
    return planted;
  }
  // 伏笔回收：当条件（线索数/好感/天数）满足且已埋下，触发 payoff
  function payForeshadows() {
    var list = (D.foreshadows || []), paid = [];
    for (var i = 0; i < list.length; i++) {
      var f = list[i];
      if (!S.fsPlanted[f.id] || S.fsPaid[f.id]) continue;
      var ok = true;
      if (f.payAtClues && S.mainClues.length < f.payAtClues) ok = false;
      if (f.payFav && !Object.keys(S.fav).some(function (k) { return S.fav[k] >= f.payFav; })) ok = false;
      if (!ok) continue;
      S.fsPaid[f.id] = S.day;
      paid.push(f);
      /* 没有 payoff 的伏笔不加线索，免得日志里出现「undefined」 */
      if (f.payoff) addMainClue("【伏笔回收】" + f.payoff);
    }
    return paid;
  }
  function foreshadowView() {
    var list = (D.foreshadows || []), out = [];
    for (var i = 0; i < list.length; i++) {
      var f = list[i];
      if (!S.fsPlanted[f.id]) continue;
      out.push({ id: f.id, clue: f.clue, plantText: f.plantText, paid: !!S.fsPaid[f.id], payoff: S.fsPaid[f.id] ? f.payoff : "" });
    }
    return out;
  }

  /* ---------------- 灰色抉择（道德灰色地带） ---------------- */
  function openGray(id) {
    var list = (D.grays || []), g = null;
    for (var i = 0; i < list.length; i++) { if (list[i].id === id) { g = list[i]; break; } }
    if (!g) return false;
    ui.event = { type: "gray", g: g };
    if (ui.view !== "event") ui.eventFrom = ui.view;
    ui.view = "event";
    save();
    return true;
  }
  function maybeGray() {
    // 主线推进到一定阶段后，逐步放出灰色抉择（每次只放一个未处理过的）
    var list = (D.grays || []);
    if (S.main.stage < 1) return false;
    for (var i = 0; i < list.length; i++) {
      var g = list[i];
      if (S.flags["gray_" + g.id]) continue;
      if (S.mainClues.length < (g.at || 0)) continue;
      if (rnd() < 0.35) return openGray(g.id);
    }
    return false;
  }

  /* ---------------- 好感 ---------------- */
  function fav(id) { return S.fav[id] || 0; }
  // 好感增加：受"魅力"技能联动（魅力越高，好感获取越快，×1.0~×1.6）；
  // 穿着（S.dressBonus）对好感是比例加成；清洁过低会打折。
  function addFav(id, n) {
    var v = n;
    if (n > 0) {
      v = n * skillFactor("魅力");
      // 穿得讲究/邋遢都会影响别人看你的眼神：最多 +45%，最少 -15%
      if (n <= 8) v *= (1 + (S.dressBonus || 0) * 0.3);
      // 体面：身上干不干净、像不像话，决定别人愿不愿意多看你一眼
      try { if (typeof decencyTier === "function") v *= decencyTier().favMul; } catch (e) {}
      /* 头衔：热心人 +10%，冷面人 -10% */
      try { v *= titleFavMul(); } catch (e) {}
      v = Math.round(v * 10) / 10;
    }
    // 极端邋遢/穿得太离谱时会略微打折（清洁过低）
    if (n > 0 && S.stats && S.stats.清洁 < 12) v = Math.max(1, v - 1);
    var before = S.fav[id] || 0;
    /* 复合过（淡了）的人，上限 150：还能好，但好不到从前 */
    var cap = 200;
    try { if (typeof breakupCap === "function") cap = breakupCap(id); } catch (e) {}
    S.fav[id] = clamp(before + v, 0, cap);
    /* 「帮过」的判定：好感第一次到 20，就算帮过一个人。
       放在 addFav 而不是 plotFav —— 送礼、聊天、事件奖励都会走这里。 */
    try {
      ensureTitles();
      var _cap = (D.titleRule ? D.titleRule.favCap : 20);
      if (S.fav[id] >= _cap) S.titles.helped[id] = true;
    } catch (e) {}
    // 好感跨过剧情节点 → 触发专属好感剧情（队列化，避免同一时刻叠加）
    if (v > 0) {
      maybeFavStory(id, before, S.fav[id]);
      // 关系节点（关系定性变了）—— 会让路给好感剧情
      try { if (typeof maybeRelationNode === "function") maybeRelationNode(id, S.fav[id]); } catch (err) {}
      // 前后呼应：埋 / 收 / 认
      try {
        // 先推进已经埋下的（收/认），再埋新的 —— 否则一次跳级会变成插叙
        if (typeof maybeEchoPay === "function") maybeEchoPay(id, S.fav[id]);
        if (typeof maybeEchoPlant === "function") maybeEchoPlant(id, S.fav[id]);
      } catch (err) {}
    }
  }
  // 好感剧情：若有未看过的节点被越过，排入队列
  function maybeFavStory(id, before, now) {
    // 第一层（20/40/60/80）+ 拓展包第二层（30/50/70/90）合并，按阈值升序排列
    var a = (D.favStory && D.favStory[id]) || [];
    var b = (D.favStory2 && D.favStory2[id]) || [];
    var list = a.concat(b).sort(function (x, y) { return x.at - y.at; });
    if (!list.length) return;
    if (!S.favStorySeen[id]) S.favStorySeen[id] = {};
    var pend = [];
    for (var i = 0; i < list.length; i++) {
      var st = list[i];
      if (S.favStorySeen[id][st.at]) continue;
      if (now >= st.at && before < st.at) pend.push(st);
    }
    if (!pend.length) return;
    /* ⚠️ 以前只取最低的一个（pend[0]），其余「留到下次」。
       但下次进来时 before 已经越过那些阈值了，判定条件 before < at 不再成立，
       所以一次涨太多、跨过两档时，**第二档会永久丢失**。
       送礼、剧情奖励、事件结算都可能一次加 10~20 点，这个洞是会踩到的。
       现在：跨了几档就入队几段，按阈值升序排队播放（不会同时刷，队列本来就是一条一条放）。 */
    S.favStoryQueue = S.favStoryQueue || [];
    pend.sort(function (x, y) { return x.at - y.at; });
    pend.forEach(function (s0) {
      S.favStorySeen[id][s0.at] = true;
      /* 弧线：同一段的「前因」和「后果」 */
      var arc = (D.npcArc && D.npcArc[id] && D.npcArc[id].fav) ? D.npcArc[id].fav[s0.at] : null;
      S.favStoryQueue.push({
        npc: id, at: s0.at, title: s0.title,
        before: arc && arc.before ? arc.before : "",
        text: diffText(s0, "text"),
        after: arc && arc.after ? arc.after : "",
        note: s0.note || ""
      });
    });
    // 若剧情解锁了"可以表白"，在此提示
    var rm = D.romance && D.romance[id];
    if (rm && now >= rm.threshold && !S.courting[id] && S.lovers.indexOf(id) < 0) {
      S.flags["can_confess_" + id] = true;
    }
  }
  /* ============================================================
     裂缝剧情（data_npc_arc.js 的 cracks）
     ------------------------------------------------------------
     让 shadow / friction / agenda 真正在剧情里出现，
     而不是只写在档案页里给玩家看。
     触发：好感到了 + 条件满足 + 没看过，在每天结算时排队。
     ============================================================ */
  function crackOf(npcId) {
    return (D.npcArc && D.npcArc[npcId] && D.npcArc[npcId].cracks) || [];
  }

  /* 这段裂缝现在能不能触发 */
  function crackCanRun(npcId, ck) {
    if (!ck) return false;
    if (!S.met[npcId]) return false;
    if (!S.crackSeen) S.crackSeen = {};
    if (S.crackSeen[ck.id]) return false;
    if (fav(npcId) < (ck.at || 0)) return false;
    if (ck.when) { var r = checkReq(ck.when); if (!r.ok) return false; }
    return true;
  }

  /* 每天结算时检查一次（beginDay 调用） */
  function crackTick() {
    if (!S.crackQueue) S.crackQueue = [];
    var ids = Object.keys(D.npcArc || {});
    for (var i = 0; i < ids.length; i++) {
      var npcId = ids[i];
      var list = crackOf(npcId);
      for (var j = 0; j < list.length; j++) {
        if (!crackCanRun(npcId, list[j])) continue;
        // 一天最多排一段，避免一次涌出来
        if (S.crackQueue.length) return;
        S.crackQueue.push({ npc: npcId, id: list[j].id, title: list[j].title });
        return;
      }
    }
  }

  function hasCrack() { return !!(S.crackQueue && S.crackQueue.length); }

  function takeCrack() {
    if (!S.crackQueue || !S.crackQueue.length) return null;
    var q = S.crackQueue.shift();
    var ck = null;
    crackOf(q.npc).forEach(function (x) { if (x.id === q.id) ck = x; });
    if (!ck) return null;
    if (!S.crackSeen) S.crackSeen = {};
    S.crackSeen[ck.id] = S.day;
    return {
      npc: q.npc, id: ck.id, title: ck.title,
      text: ck.text, after: ck.after || ""
    };
  }

  /* 某个 NPC 的弧线进度（给档案页用） */
  function arcOf(npcId) {
    var a = D.npcArc && D.npcArc[npcId];
    if (!a) return null;
    var seen = (S.favStorySeen && S.favStorySeen[npcId]) || {};
    var cr = (S.crackSeen || {});
    var list = (a.cracks || []).map(function (c) {
      return { id: c.id, title: c.title, at: c.at, seen: !!cr[c.id] };
    });
    return { axis: a.axis || "", cracks: list };
  }

    /* ============================================================
     关系节点（data_relation.js）
     ------------------------------------------------------------
     好感剧情写「发生了什么」，这里写「关系变了」。
     阈值故意错开（15/55/75），并且不抢好感剧情的队。
     ============================================================ */
  var REL_AT = { close: 15, trust: 55, bond: 75 };

  function relSeen() {
    if (!S.relSeen) S.relSeen = {};
    return S.relSeen;
  }

  /* 关系节点现在能不能出（不抢好感剧情的队） */
  function maybeRelationNode(id, now) {
    var set = D.relationNode && D.relationNode[id];
    if (!set) return;
    var seen = relSeen();
    if (!seen[id]) seen[id] = {};

    var order = ["close", "trust", "bond"];
    for (var i = 0; i < order.length; i++) {
      var k = order[i];
      if (seen[id][k]) continue;
      if (now < REL_AT[k]) continue;
      // 有未看的好感剧情 → 让路（好感剧情更重要）
      if (hasFavStory()) return;
      seen[id][k] = S.day;
      S.relQueue = S.relQueue || [];
      S.relQueue.push({ id: id, kind: k, text: set[k] });
      return;
    }
  }

  /* 初识：第一次 met 时出（不在 addFav 里，单独调用） */
  function maybeMeetNode(id) {
    var set = D.relationNode && D.relationNode[id];
    if (!set || !set.meet) return false;
    var seen = relSeen();
    if (!seen[id]) seen[id] = {};
    if (seen[id].meet) return false;
    seen[id].meet = S.day;
    S.relQueue = S.relQueue || [];
    S.relQueue.push({ id: id, kind: "meet", text: set.meet });
    return true;
  }

  /* 和解：裂缝看完之后出 */
  function maybeReconcileNode(npcId) {
    var set = D.relationNode && D.relationNode[npcId];
    if (!set || !set.reconcile) return false;
    var seen = relSeen();
    if (!seen[npcId]) seen[npcId] = {};
    if (seen[npcId].reconcile) return false;
    seen[npcId].reconcile = S.day;
    S.relQueue = S.relQueue || [];
    S.relQueue.push({ id: npcId, kind: "reconcile", text: set.reconcile });
    return true;
  }

  function hasRelNode() { return !!(S.relQueue && S.relQueue.length); }

  function takeRelNode() {
    if (!S.relQueue || !S.relQueue.length) return null;
    var q = S.relQueue.shift();
    return { npc: q.id, kind: q.kind, text: q.text };
  }

  /* 关系节点看完了什么（给档案页） */
  function relView(id) {
    var set = D.relationNode && D.relationNode[id];
    if (!set) return null;
    var seen = (S.relSeen || {})[id] || {};
    var out = [];
    ["meet", "close", "trust", "bond", "reconcile"].forEach(function (k) {
      if (!set[k]) return;
      out.push({ kind: k, seen: !!seen[k] });
    });
    return out;
  }

  /* ============================================================
     前后呼应（data_echo.js）
     ------------------------------------------------------------
     一个细节三次出现：埋 → 从别人那里知道原因 → 他自己承认。
     这是「他的过去」唯一被允许出现的正确方式：作为被你问出来的答案。
     ============================================================ */
  function echoSeen() {
    if (!S.echoSeen) S.echoSeen = {};
    return S.echoSeen;
  }

  /* 埋：好感到了就出 */
  function maybeEchoPlant(id, now) {
    var list = (D.echo && D.echo[id]) || [];
    var seen = echoSeen();
    if (!seen[id]) seen[id] = {};
    for (var i = 0; i < list.length; i++) {
      var ec = list[i];
      if (seen[id][ec.id]) continue;
      if (now < ec.plant.at) continue;
      // 手上还有没讲完的老线索 → 先让老的走完
      var hasPending = false;
      for (var pi = 0; pi < list.length; pi++) {
        var pst = seen[id][list[pi].id];
        if (pst && pst.plant && !pst.admit) { hasPending = true; break; }
      }
      if (hasPending) continue;
      seen[id][ec.id] = { plant: S.day };
      S.echoQueue = S.echoQueue || [];
      S.echoQueue.push({ npc: id, echoId: ec.id, kind: "plant", text: ec.plant.text });
      return;
    }
  }

  /* 收 / 认：跟着好感走 */
  function maybeEchoPay(id, now) {
    var list = (D.echo && D.echo[id]) || [];
    var seen = echoSeen();
    if (!seen[id]) return;
    for (var i = 0; i < list.length; i++) {
      var ec = list[i];
      var st = seen[id][ec.id];
      if (!st || !st.plant) continue;
      if (st.reveal || st.admit) {
        if (!st.admit && now >= ec.admit.at) {
          st.admit = S.day;
          S.echoQueue = S.echoQueue || [];
          S.echoQueue.push({ npc: id, echoId: ec.id, kind: "admit", text: ec.admit.text });
        }
        continue;
      }
      if (now >= ec.reveal.at) {
        // 得认识能说这件事的人，才听得到 —— 否则先压着
        var canHear = !ec.reveal.from || !ec.reveal.from.length;
        for (var fi = 0; fi < (ec.reveal.from || []).length; fi++) {
          if (S.met[ec.reveal.from[fi]]) { canHear = true; break; }
        }
        if (!canHear) continue;
        st.reveal = S.day;
        S.echoQueue = S.echoQueue || [];
        S.echoQueue.push({ npc: id, echoId: ec.id, kind: "reveal", text: ec.reveal.text, from: ec.reveal.from || [] });
        return;
      }
    }
  }

  function hasEcho() { return !!(S.echoQueue && S.echoQueue.length); }

  function takeEcho() {
    if (!S.echoQueue || !S.echoQueue.length) return null;
    var q = S.echoQueue.shift();
    var list = (D.echo && D.echo[q.npc]) || [];
    var ec = null;
    list.forEach(function (x) { if (x.id === q.echoId) ec = x; });
    return {
      npc: q.npc, kind: q.kind, text: q.text,
      item: ec ? ec.item : "",
      from: q.from || []
    };
  }

  /* 这个 NPC 身上还有几个细节没讲完 */
  function echoProgress(id) {
    var list = (D.echo && D.echo[id]) || [];
    var seen = (S.echoSeen || {})[id] || {};
    var done = 0;
    list.forEach(function (ec) {
      var st = seen[ec.id];
      if (st && st.admit) done++;
    });
    return { done: done, total: list.length };
  }

  /* ============================================================
     他者评价（data_others.js）
     ------------------------------------------------------------
     同一个人的三个版本，从别人嘴里说出来。
     你必须认识说话的人（没法凭空听到陌生人评价）。
     ============================================================ */
  /* 关于 target 这个人，你听说过的所有说法 */
  function othersAbout(targetId) {
    var list = (D.othersView && D.othersView[targetId]) || [];
    var out = [];
    list.forEach(function (o) {
      if (!o.from) return;
      if (!S.met[o.from]) return;                 // 不认识说话的人，就听不到
      out.push({ from: o.from, text: o.text });
    });
    return out;
  }

  /* 说话的人怎么看 target（如果 target 已经认识） */
  function viewOfBetween(speakerId, targetId) {
    var list = (D.othersView && D.othersView[targetId]) || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].from === speakerId) return list[i].text;
    }
    return null;
  }

  /* 闲聊时，自然带出一句「他怎么看别人」——只给一次，之后不再提。
     以前这些评价是挂在 NPC 页上的一个长列表，谁看谁都在那儿摆着；
     现在改成"说出口的话"：说完就没了，听到的人记着。 */
  function maybeOthersViewLine(speakerId) {
    var heard = S.viewHeard || (S.viewHeard = {});
    var cands = [];
    Object.keys(D.othersView || {}).forEach(function (target) {
      if (target === speakerId) return;
      if (!S.met[target]) return;             // 你还不认识的人，他没道理提
      var key = speakerId + "|" + target;
      if (heard[key]) return;                 // 这句说过了
      var t = viewOfBetween(speakerId, target);
      if (t) cands.push({ target: target, text: t, key: key });
    });
    if (!cands.length) return "";
    var pick = cands[Math.floor(Math.random() * cands.length)];
    heard[pick.key] = S.day;                  // 只这一次
    return pick.text;
  }

  /* 这个人认识谁（说得出几个人的名字） */
  function whoDoesKnow(speakerId) {
    var out = [];
    Object.keys(D.othersView || {}).forEach(function (target) {
      if (viewOfBetween(speakerId, target)) out.push(target);
    });
    return out;
  }

    // 取出下一段好感剧情（UI 展示用）
  function takeFavStory() {
    if (!S.favStoryQueue || !S.favStoryQueue.length) return null;
    /* 一天最多一段。
       以前队列里有几条就一口气连着放，玩家刚看完「码头的旧船」，
       下一个动作又弹「父母的事」，两段重的挤在一起，读着就麻木了。
       现在隔一天。排队不会丢，只是慢一点。 */
    if (S.favStoryDay === S.day) return null;
    S.favStoryDay = S.day;
    return S.favStoryQueue.shift();
  }
  function hasFavStory() { return !!(S.favStoryQueue && S.favStoryQueue.length); }
  /* 真·清空（测试/调试用）。takeFavStory 受「一天一段」限制，清不干净。 */
  function clearFavStory() { S.favStoryQueue = []; S.favStoryDay = -1; }
  // 对外展示：打扮对社交的说明
  function charmLabel() {
    var c = S.dressBonus || 0;
    return c >= 1.1 ? "光鲜夺目" : c >= 0.7 ? "整洁体面" : c >= 0.35 ? "还算清爽" : "朴素随意";
  }
  function favTier(id) {
    var f = fav(id);
    if (f >= 80) return 80; if (f >= 60) return 60; if (f >= 40) return 40; if (f >= 20) return 20; return 0;
  }

  /* ---------------- 行动分派 ---------------- */
  // 行动前置检查：状态过低时的阻断与提示（返回 true 表示被拦下）
  function blockedByState(need) {
    need = need || {};
    var st = S.stats;
    if (st.体力 < (need.体力 || 8)) { log("你太累了，连抬手都费劲。先歇歇吧。"); return true; }
    if (st.饱食 < (need.饱食 || 8)) { log("你饿得发慌，眼前发黑。先吃点东西。"); return true; }
    return false;
  }

  function moneySafe(v) { S.money = clamp(v, 0, 99999); }

  function act(a) {
    /* 有人来过是「一次的事」：玩家做了别的动作，就当作看过了。
       以前不清，页面上的「陆警官来过」会一直挂着，像是人还没走。 */
    if (a !== "__home") {
      ui.visitText = null; ui.visitNpc = null; ui.visitClash = null; ui.visitAfter = null;
    }
    /* 在机构里：外面的动作一律拉回机构页 */
    if (S.inst && S.inst.active) { ui.view = "inst"; save(); return; }
    /* 被关起来了：外面的事一概做不了 */
    if (S.captivity && S.captivity.active) { ui.view = "captivity"; save(); return; }
    /* 酒店房态兜底：过了退房时限还没办退房（人不在房间）——自动结清，恢复对方行程 */
    ensureHotelSettled();
    /* 退相干：雾夜 + 四地点 + 独处 + 独处型动作 —— 在执行之前把玩家带走 */
    if (a.indexOf("__") !== 0 && !(S.deco && S.deco.active) && decoTriggerAct(a) && decoTriggerReady()) {
      decoOpenAnchor();
      return;
    }
    if (a === "__work" || a.indexOf("打工") === 0) { ui.view = "work"; save(); return; }
    if (a === "__explore") { explore(); return; }
    if (a === "__home") { go("home"); return; }
    if (a === "__sleep") { forceSleep(); save(); return; }
    if (a === "回房间") {
      /* 房态进行中：回酒店房间。不耗时——人已在大堂，推门就进。
         房态已被兜底结清时（见 ensureHotelSettled），这里只补一句说明。 */
      if (!S.hotelStay) { ui.npcLine = "房已经退了。前台把海景房收走了。"; save(); return; }
      ui.view = "hotelroom";
      ui.roomLine = null;
      save();
      return;
    }
    if (a === "__shop") { ui.view = "shop"; save(); return; }
    if (a === "__giftshop") { ui.view = "shop"; ui.shopTab = "gift"; save(); return; }
    if (a === "__romance") { ui.view = "romance"; save(); return; }
    if (a === "__wardrobe") { ui.view = "wardrobe"; save(); return; }
    if (a.indexOf("__attend:") === 0) { attendPeriod(parseInt(a.slice(9), 10)); return; }
    if (a === "__skip") { skipSchool(); return; }
    if (a.indexOf("__skip:") === 0) { skipSchool(parseInt(a.slice(7), 10)); return; }
    if (a === "__school") { ui.view = "school"; ui.schoolTab = ui.schoolTab || "status"; ui.schoolLine = null; save(); return; }
    if (a === "__contest") { ui.view = "contest"; save(); return; }
    if (a === "__exempt") { ui.view = "exempt"; save(); return; }
    if (a === "__askmoney") { ui.view = "askmoney"; ui.askLine = null; save(); return; }
    // —— 新地点的主功能入口 ——
    if (a === "存取款" || a === "借钱" || a === "查账") { ui.view = "bank"; save(); return; }
    // "moneysrc:" 前缀长度是 11（两个下划线的 "__" + "moneysrc" 9 字 + ":" 1 字）
    // 旧代码 slice(10) 会切出 "c:xxx"，导致 doMoneySource 匹配不到 id → 5 条收入途径全部静默失效
    if (a.indexOf("__moneysrc:") === 0) { doMoneySource(a.slice(11)); return; }
    if (a === "__examprep") { usePrincipalSecret(); return; }

    /* 三个机构：在门口点动作就进去 */
    if (a === "看病" && S.loc === "hospital") {
      /* 身上的伤，市立医院也能治——比诊所贵，但不会把你推出去。
         以前这里只看「病」，重伤进来照样被告知「你没病」。 */
      if (S.injury && S.injury !== "无伤") {
        var _if = S.injury === "重伤" ? 400 : 150;
        if (S.money < _if) {
          log("【急诊】护士看了一眼你的伤，报了个价：「¥" + _if + "。」\n你摸了摸口袋，不够。\n「先去筹钱。」她说，「伤拖不得。」", "warn");
          save(); return;
        }
        S.money = clamp(S.money - _if, 0, 99999);
        advance(2, { noDecay: true });
        S.injury = "无伤";
        S.stats.体力 = clamp(S.stats.体力 + 25, 0, 100);
        S.stats.压力 = clamp(S.stats.压力 - 10, 0, 100);
        log("【急诊】市立医院的灯是白的，照得伤口发凉。\n医生缝得很仔细，缝完把镜片推上去看了你一眼：「下次别拖。」\n（¥" + _if + "　伤好了　体力+）", "scene");
        save(); return;
      }

      var _rt = hospitalRoute();
      if (_rt === "none") {
        advance(0.5, { noDecay: true });
        /* 先走时间，再说话——不然「时间流逝」会把它顶下去 */
        log("【挂号】你把症状说了。\n窗口后面的人抬头看了你一眼：「你没病。」\n「那我该怎么办。」\n「回去睡觉。别占床位。」", "scene");
        save(); return;
      }
      if (_rt === "asylum") {
        log("文森特看了你一会儿，把一张纸条推过来。\n「我们这儿治不了这个。」他说，「去这个地方。」\n纸条上印着一行小字：海岸线精神卫生中心。", "scene");
        save(); return;
      }
      if (_rt === "outpatient") { illOutpatient("hospital"); return; }
      instEnter("hospital", "self"); return;
    }
    /* ⚠️ 「探视」是去看别人，不是自己去坐牢。
       以前这两行直接 instEnter——主角一进门就被关起来，不管有没有罪。 */
    if (a === "探视" && S.loc === "asylum") {
      advance(0.5, { noDecay: true });
      log("登记簿上写着一行行名字。你翻到最近的一页。\n「探视谁。」窗口后面的人问。\n你报了名字。\n「今天不是探视日。」" + ((S.flags.deco_hollow_until || 0) > S.day ? "\n他抬头看了你一眼，「你自己倒是该来一趟。」" : ""), "scene");
      save(); return;
    }
    if (a === "在门外站一会儿" && S.loc === "asylum") {
      advance(0.5, { noDecay: true });
      log("墙很高，三面是海。\n楼上有一扇窗开着，有人在数数，数到七就重新开始。\n你站了一会儿，风把衣服吹得贴在身上。", "scene");
      save(); return;
    }
    if (a === "求诊" && S.loc === "asylum") {
      var _ill0 = illOf();
      var _need = (S.flags.deco_hollow_until || 0) > S.day || S.stats.压力 >= 80 ||
        (_ill0 && (_ill0.id === "hollow" || _ill0.id === "collapse"));
      if (!_need) {
        log("「你哪里不舒服。」\n你说了半天。\n「睡眠不好，压力大。」他记下来，「这个不用住院。」\n他把本子合上，「回去吧。」", "scene");
        advance(0.5, { noDecay: true });
        save(); return;
      }
      instEnter("asylum", "self"); return;
    }
    if (a === "探视" && S.loc === "prison") {
      advance(0.5, { noDecay: true });
      var _jl = jailedList();
      if (!_jl.length) {
        log("「探视谁。」\n你报了个名字。\n他翻了翻册子，摇头：「没这个人。」\n你在门口站了一会儿，走了。", "scene");
        save(); return;
      }
      var _who = _jl[Math.floor(rnd() * _jl.length)];
      var _nm = (D.npcs[_who] || {}).name || "他";
      var _fv = fav(_who);
      log("隔着玻璃，你拿起话筒。\n" + _nm + "在对面坐下，看了一会儿才认出来。", "npc");
      if (_fv >= 40) log("「你还来。」" + _nm + "说。\n话筒里有电流声，把这句话磨得很薄。「我以为没人会来。」", "npc");
      else log("「你来干什么。」" + _nm + "说。\n他没有把话筒拿近，声音隔着玻璃传过来，听不太清。", "npc");
      addFav(_who, 3);
      save(); return;
    }
    if (a === "在门口等" && S.loc === "prison") {
      advance(1, { noDecay: true });
      log("门口的水泥台阶被晒得很烫。\n你坐了一会儿，看见有人进去，有人出来。\n出来的人都不说话。", "scene");
      save(); return;
    }
    if (a === "劫狱" && S.loc === "prison") {
      var _jb = jailbreakCan();
      if (!_jb) { log("（牢里没有你要捞的人。）", "scene"); save(); return; }
      ui.view = "jailbreak";
      ui.jbNpc = _jb[0];
      ui.jbLine = "";
      save(); return;
    }
    if (a === "自首" && S.loc === "prison") {
      var _heat = (S.polity && S.polity.heat) || 0;
      if (_heat < 40) {
        log("「自首？」\n窗口后面的人笑了一下，「你犯了什么事。」\n你说了。\n「这个不算。」他说，「回去吧。」", "scene");
        save(); return;
      }
      instEnter("prison", "self"); return;
    }

    if (a === "接活" || a === "接私活" || a === "接零工") {
      if (blockedByState()) { save(); return; }
      advance(3); var pay = ri(30, 90); moneySafe(S.money + pay); S.stats.压力 = clamp(S.stats.压力 + 4, 0, 100);
      /* 体力活干久了，身上会长一点东西 */
      try { growSkill("体格", 0.05); } catch (e) {}
      addDecency(-1);
      log("你接了一单活，拿到¥" + pay + "。有些事做了就不能说。压力+，体面-。");
      save(); return;
    }
    if (a === "赌钱" || a === "下注") {
      if (S.money < 20) { log("你摸了摸口袋，连最低的下注都凑不齐。"); save(); return; }
      advance(1.5); var win = rnd() < 0.45; var amt = ri(20, Math.min(80, Math.max(20, S.money)));
      if (win) { moneySafe(S.money + amt); log("手气不错，赢了¥" + amt + "。"); }
      else { moneySafe(S.money - amt); log("运气差了点，输了¥" + amt + "。"); }
      if (rnd() < 0.12) { S.stats.压力 = clamp(S.stats.压力 + 5, 0, 100); log("赌桌边有人盯上了你，你后背发凉。压力+。"); }
      save(); return;
    }
    if (a === "打架" || a === "找人打架") {
      var res = resolveFight();
      save(); return res;
    }
    if (a === "见不该见的人" || a === "交易") {
      resolveShadyDeal();
      save(); return;
    }
    /* —— 老发船坞：拆船（独特的"从废船里翻历史"）—— */
    if (a === "拆船") {
      if (blockedByState({ 体力: 20 })) { save(); return; }
      advance(3);
      S.stats.体力 = clamp(S.stats.体力 - 12, 0, 100);
      growSkill("体格", 0.18); growSkill("手巧", 0.12);
      var pay = ri(45, 75);
      moneySafe(S.money + pay);
      var found = rnd() < 0.35;
      if (found) {
        var finds = [
          "一块锈板，背面刻着几个字。锈吃掉了一半，剩下的还能认：「……四十七」。",
          "一枚铜扣，扣面是个船锚。和老发说的一样：「每条船都记得自己是怎么沉的。」",
          "一个铁盒，锁死了，摇起来里面有东西在响。",
          "半张票根，印着「临港—港城」，日期那一栏磨得看不清了。",
          "一小段缆绳，编法很特别，现在没人这么编了。"
        ];
        log("你在「拆船」干了三个钟头，拿到 " + moneyText(pay) + "。\n拆到一半，从船底夹层里掉出一样东西——" + pick(finds), "npc");
        try { addMainClue("线索：从废船里拆出来的旧物"); } catch (e) {}
        try { secularClue("dockyard", 0.5); } catch (err) {}
      } else {
        log("你在「拆船」干了三个钟头，拿到 " + moneyText(pay) + "。今天拆出来的只有锈和铁。", "npc");
      }
      save(); return;
    }
    if (a === "看船") {
      advance(1, { noDecay: true });
      log("你在船坞里走了一圈。船底朝天地搁着，一条挨着一条，像一排翻过来的死鱼。\n老发说：「新船出海，旧船回来。回来的那条，总有点故事。」", "scene");
      save(); return;
    }
    /* —— 海记水产：帮忙不赚钱，换消息与好感 --- */
    if (a === "帮忙") {
      advance(3);
      S.stats.清洁 = clamp(S.stats.清洁 - 15, 0, 100);
      S.stats.体力 = clamp(S.stats.体力 - 8, 0, 100);
      growSkill("手巧", 0.15);
      var gotIntel = rnd() < 0.45;
      if (S.met.n_fish_boss) addFav("n_fish_boss", 3);
      log("你在海记帮了三个钟头，手上全是鱼鳞味。海记没提钱，只说「以后饿了来」。", "npc");
      if (gotIntel) {
        var intelPick = pick(["intel_dock_schedule", "intel_pawn_ledger", "intel_yajing_debt"]);
        if (gainIntel(intelPick)) { /* gainIntel 自带日志 */ }
        else log("（你在分级台边听了一下午，大多是抱怨，没什么有用的。）", "hint");
      }
      save(); return;
    }
    /* —— 旧书店：淘书 / 问旧事 --- */
    if (a === "淘书") {
      if (S.money < 20) { log("（最便宜的一本也要 ¥20。）"); save(); return; }
      advance(1, { noDecay: true });
      moneySafe(S.money - 20);
      /* ⚠️ 这里原来叫 bookFind —— 和函数 bookFind() 同名，把这唯一的入口挡住了。
         结果是：全项目最完整的那条死神支线，游戏里谁都进不去（只有测试脚本能调）。
         改名，并让它有概率真的淘到那本书。 */
      if (!bookEnsure().found && rnd() < 0.18) { bookFind(); return; }
      var found = pick([
        "一本三十年前的港城年鉴。翻到最后，有一页被人撕掉了。",
        "一本旧账册，纸都脆了。里面记的是货，不是钱。",
        "一本诗集，扉页上写着一个名字，后面画了一道横线。",
        "一叠旧报纸，其中一张头版写着你父母的旧姓。"
      ]);
      log("你花了 ¥20，在旧书店翻了一下午。找到：" + found, "scene");
      if (rnd() < 0.4) { try { addMainClue("线索：旧书店里的旧纸"); } catch (e) {} }
      save(); return;
    }
    if (a === "问旧事") {
      advance(1, { noDecay: true });
      if (S.met.n_book_owner) addFav("n_book_owner", 2);
      log("你问裘伯一些旧事。他没有立刻答，先掸了掸书脊上的灰。\n「书比人诚实。」他说，「因为书不会改口。可纸会烂。」", "scene");
      if (rnd() < 0.3) gainIntel("intel_quay_47");
      save(); return;
    }
    /* —— 市政厅：办事 / 旁听 --- */
    if (a === "办事") {
      advance(2);
      S.stats.压力 = clamp(S.stats.压力 + 5, 0, 100);
      log("你在市政厅办了件事。排了两小时队，窗口关了三次，最后盖了一个章。\n严姐说：「下次材料带齐。」", "npc");
      if (S.met.n_cityhall_front) addFav("n_cityhall_front", 2);
      /* 窗口边上的报表，办得多了总会瞥见一次 */
      try { docFindBySrc("cityhall", 0.45); } catch (err) {}
      save(); return;
    }
    if (a === "旁听会议") {
      advance(2, { noDecay: true });
      log("你在旁听席坐了两个钟头。会上的话你大半听不懂，只记住一句：「这一批，按迁出处理。」\n没有人问「迁出」是什么意思。", "scene");
      addHeat(1);
      /* 旁听席离主席台不远，桌上那本用印登记簿翻着 */
      try { docFindBySrc("cityhall", 0.5); } catch (err) {}
      save(); return;
    }
    if (a === "去打点" && S.loc === "police") { fixWanted(); return; }
    /* ⚠️ 「查档案」以前只写在 data.js 的动作栏里，引擎没有分支 —— 点了没反应，是个死按钮。 */
    if (a === "查档案" && S.loc === "police") {
      advance(1);
      log("档案室在一楼尽头，门牌是手写的。\n管档案的人问你要查什么，你说不清楚，因为你还不知道自己该找什么。\n「那就按年份翻。」他把一串钥匙推过来，「翻完自己放回去。」", "scene");
      try { secularClue("police", 0.65); } catch (err) {}
      if (ui.view !== "event") save();
      return;
    }
    if (a === "看看公告" || a === "看公告") {
      advance(0.5, { noDecay: true });
      log("公告栏上贴着一排通知：征地、招标、迁出名单。\n迁出名单那一张被人撕了一半，剩下的名字里，有一个你觉得眼熟。", "scene");
      /* 撕掉的那半张，边角还留在玻璃框里 */
      try { docFindBySrc("cityhall", 0.55); } catch (err) {}
      /* 公告栏本身就是主线的合法来源：不走宗教也能推 */
      try { secularClue("cityhall", 0.6); } catch (err) {}
      save(); return;
    }
    if (a === "藏东西") {
      advance(0.5); S.flags.hasStash = true;
      log("你把随身的东西塞进松动的藏匿处。港城的夜会替你守住秘密。");
      save(); return;
    }

    if (S.loc === "home") {
      if (a === "睡觉") { forceSleep(); save(); return; }
      if (a === "整理屋子") { advance(2); S.stats.清洁 = clamp(S.stats.清洁 + 8, 0, 100); log("你擦了桌子、拖了地，屋里清爽了些。清洁+。"); maybeRandomEvent(); save(); return; }
      if (a === "洗澡") { advance(0.5, { noDecay: true, noPressure: true }); S.stats.清洁 = clamp(S.stats.清洁 + 45, 0, 100); S.stats.压力 = clamp(S.stats.压力 - 6, 0, 100); log("你在家里那个小浴室冲了个热水澡，水不大，但足够把一身黏腻冲掉。清洁+ 压力-。"); maybeRandomEvent(); save(); return; }
      if (a === "查看父母遗物") { viewMemories(); return; }
      if (a === "翻找锁着的房间") { searchLockedRoom(); return; }
      /* —— 老发船坞：拆船（独特的"从废船里翻历史"）—— */
    if (a === "拆船") {
      if (blockedByState({ 体力: 20 })) { save(); return; }
      advance(3);
      S.stats.体力 = clamp(S.stats.体力 - 12, 0, 100);
      growSkill("体格", 0.18); growSkill("手巧", 0.12);
      var pay = ri(45, 75);
      moneySafe(S.money + pay);
      var found = rnd() < 0.35;
      if (found) {
        var finds = [
          "一块锈板，背面刻着几个字。锈吃掉了一半，剩下的还能认：「……四十七」。",
          "一枚铜扣，扣面是个船锚。和老发说的一样：「每条船都记得自己是怎么沉的。」",
          "一个铁盒，锁死了，摇起来里面有东西在响。",
          "半张票根，印着「临港—港城」，日期那一栏磨得看不清了。",
          "一小段缆绳，编法很特别，现在没人这么编了。"
        ];
        log("你在「拆船」干了三个钟头，拿到 " + moneyText(pay) + "。\n拆到一半，从船底夹层里掉出一样东西——" + pick(finds), "npc");
        try { addMainClue("线索：从废船里拆出来的旧物"); } catch (e) {}
      } else {
        log("你在「拆船」干了三个钟头，拿到 " + moneyText(pay) + "。今天拆出来的只有锈和铁。", "npc");
      }
      save(); return;
    }
    if (a === "看船") {
      advance(1, { noDecay: true });
      log("你在船坞里走了一圈。船底朝天地搁着，一条挨着一条，像一排翻过来的死鱼。\n老发说：「新船出海，旧船回来。回来的那条，总有点故事。」", "scene");
      save(); return;
    }
    /* —— 海记水产：帮忙不赚钱，换消息与好感 --- */
    if (a === "帮忙") {
      advance(3);
      S.stats.清洁 = clamp(S.stats.清洁 - 15, 0, 100);
      S.stats.体力 = clamp(S.stats.体力 - 8, 0, 100);
      growSkill("手巧", 0.15);
      var gotIntel = rnd() < 0.45;
      if (S.met.n_fish_boss) addFav("n_fish_boss", 3);
      log("你在海记帮了三个钟头，手上全是鱼鳞味。海记没提钱，只说「以后饿了来」。", "npc");
      if (gotIntel) {
        var intelPick = pick(["intel_dock_schedule", "intel_pawn_ledger", "intel_yajing_debt"]);
        if (gainIntel(intelPick)) { /* gainIntel 自带日志 */ }
        else log("（你在分级台边听了一下午，大多是抱怨，没什么有用的。）", "hint");
      }
      save(); return;
    }
    /* —— 旧书店：淘书 / 问旧事 --- */
    if (a === "淘书") {
      if (S.money < 20) { log("（最便宜的一本也要 ¥20。）"); save(); return; }
      advance(1, { noDecay: true });
      moneySafe(S.money - 20);
      /* ⚠️ 这里原来叫 bookFind —— 和函数 bookFind() 同名，把这唯一的入口挡住了。
         结果是：全项目最完整的那条死神支线，游戏里谁都进不去（只有测试脚本能调）。
         改名，并让它有概率真的淘到那本书。 */
      if (!bookEnsure().found && rnd() < 0.18) { bookFind(); return; }
      var found = pick([
        "一本三十年前的港城年鉴。翻到最后，有一页被人撕掉了。",
        "一本旧账册，纸都脆了。里面记的是货，不是钱。",
        "一本诗集，扉页上写着一个名字，后面画了一道横线。",
        "一叠旧报纸，其中一张头版写着你父母的旧姓。"
      ]);
      log("你花了 ¥20，在旧书店翻了一下午。找到：" + found, "scene");
      if (rnd() < 0.4) { try { addMainClue("线索：旧书店里的旧纸"); } catch (e) {} }
      save(); return;
    }
    if (a === "问旧事") {
      advance(1, { noDecay: true });
      if (S.met.n_book_owner) addFav("n_book_owner", 2);
      log("你问裘伯一些旧事。他没有立刻答，先掸了掸书脊上的灰。\n「书比人诚实。」他说，「因为书不会改口。可纸会烂。」", "scene");
      if (rnd() < 0.3) gainIntel("intel_quay_47");
      save(); return;
    }
    /* —— 市政厅：办事 / 旁听 --- */
    if (a === "办事") {
      advance(2);
      S.stats.压力 = clamp(S.stats.压力 + 5, 0, 100);
      log("你在市政厅办了件事。排了两小时队，窗口关了三次，最后盖了一个章。\n严姐说：「下次材料带齐。」", "npc");
      if (S.met.n_cityhall_front) addFav("n_cityhall_front", 2);
      /* 窗口边上的报表，办得多了总会瞥见一次 */
      try { docFindBySrc("cityhall", 0.45); } catch (err) {}
      save(); return;
    }
    if (a === "旁听会议") {
      advance(2, { noDecay: true });
      log("你在旁听席坐了两个钟头。会上的话你大半听不懂，只记住一句：「这一批，按迁出处理。」\n没有人问「迁出」是什么意思。", "scene");
      addHeat(1);
      /* 旁听席离主席台不远，桌上那本用印登记簿翻着 */
      try { docFindBySrc("cityhall", 0.5); } catch (err) {}
      save(); return;
    }
    if (a === "看看公告" || a === "看公告") {
      advance(0.5, { noDecay: true });
      log("公告栏上贴着一排通知：征地、招标、迁出名单。\n迁出名单那一张被人撕了一半，剩下的名字里，有一个你觉得眼熟。", "scene");
      /* 撕掉的那半张，边角还留在玻璃框里 */
      try { docFindBySrc("cityhall", 0.55); } catch (err) {}
      save(); return;
    }
    if (a === "藏东西") { S.flags.hasStash = true; log("你把随身的东西塞进地板下那个松动的木板缝里。没人会找到。"); save(); return; }
    }

    /* ---- 零门槛成长行动 ----
       设计意图：此前 体格/魅力 只能靠"有前置条件的工作"来练，形成死锁。
       这里给三条不花钱、不看属性的日常路径，收益随当天次数衰减（1/0.5/0.25）。
       代价是时间 + 体力/压力，所以不会比正经干活更划算，只是"不会彻底卡死"。 */
    if (a === "整理仪容") {
      advance(0.5, { noDecay: true });
      S.stats.压力 = clamp(S.stats.压力 - 2, 0, 100);
      var decC = dailyTrainDecay("groom");
      growSkill("魅力", 0.18 * decC);
      log("你对着镜子把头发理顺，衣领压平，练了几遍该怎么看人。" +
        (decC < 0.5 ? "（已经收拾过一回了，再多也看不出差别。）" : "（镜子里的自己，好像精神了一点。）"));
      save(); return;
    }
    if (a === "沿着海堤跑步" || a === "晨跑") {
      if (blockedByState({ 体力: 15 })) { save(); return; }
      advance(1);
      S.stats.体力 = clamp(S.stats.体力 - 8, 0, 100);
      S.stats.压力 = clamp(S.stats.压力 - 6, 0, 100);
      var decR = dailyTrainDecay("run");
      growSkill("体格", 0.22 * decR);
      log("你沿着海堤跑了一段，风把汗吹干，肺里像被冷水洗过。" +
        (decR < 0.5 ? "（腿已经沉了，再跑只是磨自己。）" : "（身体慢慢记住了这个节奏。）"));
      if (rnd() < 0.2 && ui.view !== "event") maybeRandomEvent();
      save(); return;
    }
    if (a === "一个人走夜路") {
      var hh = Math.floor(((S.minute || 0) % 1440) / 60);
      if (!(hh >= 22 || hh < 4)) { log("（这种事得等天黑了再做。现在 " + fmtTime(S.minute) + "。）"); save(); return; }
      advance(1);
      S.stats.压力 = clamp(S.stats.压力 + 4, 0, 100);
      var decN = dailyTrainDecay("night");
      growSkill("胆量", 0.20 * decN);
      log("你挑最暗的那条路走。路灯坏了两盏，脚步声在墙之间来回撞。" +
        (decN < 0.5 ? "（走第二遍，心跳就没那么快了。）" : "（走到亮处，你发现自己的手没有抖。）"));
      if (rnd() < 0.3) { addHeat(1); log("（拐角处有个人影，看了你一眼，又缩回去了。）", "hint"); }
      if (rnd() < 0.15 && ui.view !== "event") maybeRandomEvent();
      save(); return;
    }

    // —— 新地点：望港饭店（饱食）/ 老港洗浴中心（清洁）/ 临海酒店（休息·约会·恋人） ——
    if (a === "吃碗面" || a === "吃顿好的" || a === "打包带走") {
      var mealCost = a === "吃顿好的" ? 70 : (a === "吃碗面" ? 25 : 18);
      if (S.money < mealCost) { log("你翻了翻口袋，钱不够。老板娘什么也没说，给你续了杯热茶。"); save(); return; }
      advance(a === "吃顿好的" ? 1 : 0.5, { noDecay: true, noPressure: true });
      moneySafe(S.money - mealCost);
      if (a === "吃顿好的") { S.stats.饱食 = clamp(S.stats.饱食 + 60, 0, 100); S.stats.压力 = clamp(S.stats.压力 - 12, 0, 100); S.stats.体力 = clamp(S.stats.体力 + 10, 0, 100); log("你点了一桌硬菜，吃得心满意足。饱食+ 压力- 体力+。"); }
      else if (a === "吃碗面") { S.stats.饱食 = clamp(S.stats.饱食 + 40, 0, 100); S.stats.压力 = clamp(S.stats.压力 - 4, 0, 100); S.stats.体力 = clamp(S.stats.体力 + 8, 0, 100); log("一大碗热汤面下肚，胃里暖了，腿也有劲了。饱食+ 压力- 体力+。"); }
      else { S.stats.饱食 = clamp(S.stats.饱食 + 25, 0, 100); S.stats.体力 = clamp(S.stats.体力 + 5, 0, 100); log("你打包了两份炒饭带走，路上吃正好。饱食+ 体力+。"); }
      if (ui.view !== "event") maybeRandomEvent();
      save(); return;
    }
    if (a === "泡澡" || a === "搓澡" || a === "汗蒸") {
      var bCost = a === "搓澡" ? 50 : (a === "泡澡" ? 30 : 20);
      if (S.money < bCost) { log("柜台师傅瞥了你一眼：「¥" + bCost + "，先付后泡。」你默默退了出去。"); save(); return; }
      advance(a === "泡澡" ? 1.5 : 1);
      moneySafe(S.money - bCost);
      if (a === "搓澡") { S.stats.清洁 = clamp(S.stats.清洁 + 55, 0, 100); S.stats.压力 = clamp(S.stats.压力 - 10, 0, 100); S.stats.体力 = clamp(S.stats.体力 - 4, 0, 100); log("搓澡师傅手劲很大，搓完你像褪了一层壳，浑身发轻。清洁+ 压力- 体力-。"); }
      else if (a === "泡澡") { S.stats.清洁 = clamp(S.stats.清洁 + 50, 0, 100); S.stats.压力 = clamp(S.stats.压力 - 8, 0, 100); log("热水没过肩膀的那一刻，你差点睡着。清洁+ 压力-。"); }
      else { S.stats.清洁 = clamp(S.stats.清洁 + 25, 0, 100); S.stats.压力 = clamp(S.stats.压力 - 12, 0, 100); log("汗蒸房里你出了一身透汗，烦心事好像也跟着蒸掉了。清洁+ 压力-。"); }
      if (ui.view !== "event") maybeRandomEvent();
      save(); return;
    }
    if (a === "开个房间休息" || a === "住一晚") {
      var hCost = a === "住一晚" ? 150 : 80;
      if (S.money < hCost) { log("前台报了个价：「¥" + hCost + "。」你看了看余额，笑了笑，转身走进夜色里。"); save(); return; }
      moneySafe(S.money - hCost);
      if (a === "住一晚") { log("你开了间海景房。床很软，窗帘很厚。"); forceSleep(); }
      else { advance(2); S.stats.体力 = clamp(S.stats.体力 + 40, 0, 100); S.stats.清洁 = clamp(S.stats.清洁 + 20, 0, 100); S.stats.压力 = clamp(S.stats.压力 - 10, 0, 100); log("你在酒店的大床上睡了一觉，醒来时天已经偏了。三个小时的觉，两个小时的价钱。体力+ 清洁+ 压力-。", "good"); maybeRandomEvent(); }
      save(); return;
    }
    if (a === "在大堂坐坐") { advance(1); S.stats.压力 = clamp(S.stats.压力 - 4, 0, 100); log("你在大堂角落坐了一个钟头，听那台钢琴把同一支曲子弹了四遍。什么也没发生，但很舒服。压力-。"); if (ui.view !== "event") maybeRandomEvent(); save(); return; }

    var L = D.locations[S.loc];
    if (!L) { explore(); return; }
    if (a === "吃饭" || a === "吃夜宵" || a === "买吃的") {
      var _mp = (typeof mealPrice === "function") ? mealPrice() : 15;
      if (S.money < _mp) { log("你摸了摸口袋，钱不够。还差 ¥" + (_mp - Math.round(S.money)) + "。只能咽咽口水。"); save(); return; }
      advance(0.5, { noDecay: true, noPressure: true }); moneySafe(S.money - _mp);
      S.stats.饱食 = clamp(S.stats.饱食 + 30, 0, 100);
      /* 吃饱了身上就该有劲：以前只加饱食，吃了一顿照样半死不活 */
      S.stats.体力 = clamp(S.stats.体力 + 8, 0, 100);
      log("你吃了点东西，胃里踏实了。饱食+ 体力+。（这顿 ¥" + _mp + "）" +
        (_mp > 15 ? "\n比平时贵。老板娘说天冷，菜是从外头运进来的。" :
          (_mp < 15 ? "\n比平时便宜。这个季节东西多，卖不完。" : "")));
      if (ui.view !== "event") maybeRandomEvent();
      save(); return;
    }
        /* ---- 购买类行动 ----
       旧版是一条通吃的空泛分支（"花了点钱买了点东西"），看不到货。
       现在：有真实货架的地点直接打开商店页；小吃/海鲜改成有具体效果的小额购买。 */
    if (a === "买衣服" && S.loc === "mall") { ui.view = "shop"; ui.shopTab = "cloth"; save(); return; }
    if (a === "买东西" && S.loc === "stalls") { ui.view = "shop"; ui.shopTab = "cloth"; save(); return; }
    if (a === "买灰色物品" && S.loc === "blackmarket") { ui.view = "shop"; ui.shopTab = "cloth"; save(); return; }
    if (a === "买二手货" && S.loc === "pawn") { ui.view = "shop"; ui.shopTab = "cloth"; save(); return; }
    /* B3 修复：典当行的「典当」「鉴定」以前是死按钮——动作栏挂着，引擎没有分支，
       点了静默落进兜底 explore()，白白散步 1 小时。这里补最小闭环。 */
    if (a === "典当" && S.loc === "pawn") {
      advance(1);
      ensureWardrobe();
      var wornIds = {};
      for (var ws in (S.worn || {})) if (S.worn[ws]) wornIds[S.worn[ws].id] = true;
      var idleP = (S.wardrobe || []).filter(function (w) { return !wornIds[w.id]; });
      if (!idleP.length) {
        log("老板把你从头看到脚，又看回柜台。\n「你身上没有能当的东西。」他说，「衣服穿在身上不算，那是你的皮。」", "npc");
        save(); return;
      }
      var itP = idleP[0];
      var shopP = (D.shop || []).filter(function (x) { return x.id === itP.id; })[0];
      var base = shopP ? shopP.price : 30;
      var price = Math.max(10, Math.round(base * 0.45));
      S.wardrobe = (S.wardrobe || []).filter(function (w) { return w !== itP; });
      moneySafe(S.money + price);
      log("你把「" + itP.name + "」递上柜台。\n老板翻来覆去看了两遍，又对着灯照了照，才报了个数：「¥" + price + "。死当。」\n比买的时候贱得多，但你点头了。", "npc");
      save(); return;
    }
    if (a === "鉴定" && S.loc === "pawn") {
      advance(0.5);
      ensureWardrobe();
      var wornIds2 = {};
      for (var ws2 in (S.worn || {})) if (S.worn[ws2]) wornIds2[S.worn[ws2].id] = true;
      var idleJ = (S.wardrobe || []).filter(function (w) { return !wornIds2[w.id]; });
      if (!idleJ.length) {
        log("「要鉴定什么，得先把东西放到我柜台上。」老板说。\n你翻了翻，身上没有能拿出来的。", "npc");
        save(); return;
      }
      var itJ = idleJ[0];
      log("老板把「" + itJ.name + "」凑到灯下，用指节敲了敲。\n" + (itJ.desc || "他看了很久，只啧了一声：「真的，但不算好货。") + "\n「" + (itJ.name || "这东西") + "，年头是有的，就是不值几个钱。」", "npc");
      save(); return;
    }
    if (a === "买海鲜") {
      if (S.money < 30) { log("你摸了摸口袋，钱不够。摊主摆摆手说下回再来。"); save(); return; }
      advance(0.5, { noDecay: true }); moneySafe(S.money - 30);
      S.stats.饱食 = clamp(S.stats.饱食 + 45, 0, 100);
      log("你在码头挑了几条最鲜的，摊主帮你收拾干净。饱食+。钱 -¥30。"); save(); return;
    }
    if (a === "买日用品") {
      if (S.money < 15) { log("你摸了摸口袋，钱不够。"); save(); return; }
      advance(0.5, { noDecay: true }); moneySafe(S.money - 15);
      S.stats.清洁 = clamp(S.stats.清洁 + 15, 0, 100); S.stats.体力 = clamp(S.stats.体力 + 5, 0, 100);
      log("你买了些毛巾、肥皂和小杂物。清洁+ 体力+。钱 -¥15。"); save(); return;
    }
    if (a.indexOf("买") === 0 && a !== "买药") {   // "买药"走后面的治伤分支
      var cost = a.indexOf("衣服") >= 0 ? 120 : 20;
      if (S.money < cost) { log("你看了看价签，钱不够，默默放下。"); save(); return; }
      advance(1); moneySafe(S.money - cost); log("你花了¥" + cost + "买了点东西。"); save(); return;
    }
    if (a === "治伤" || a === "买药") {
      /* 没伤也能买常备药——买药这个按钮不该在开局就是死的 */
      if (S.injury === "无伤") {
        if (a === "买药") {
          if (S.money < 25) { log("你看了看价签，二十五块，口袋不够。", "warn"); save(); return; }
          S.money = clamp(S.money - 25, 0, 99999);
          advance(0.5);
          S.stats.体力 = clamp(S.stats.体力 + 6, 0, 100);
          S.stats.压力 = clamp(S.stats.压力 - 2, 0, 100);
          S.flags = S.flags || {};
          S.flags.has_medicine = true;
          log("你买了一小盒常备药，二十五块。不治伤，但夜里发烧能顶一下。（钱−25 体力+）", "warn");
          save(); return;
        }
        log("医生看了你一眼：「你没伤，别浪费钱。」");
        save(); return;
      }
      /* 小诊所接不住重伤——要治就去市立医院，那边贵，但什么都治得了 */
      if (S.injury === "重伤" && S.loc === "clinic") {
        log("【诊所】医生看了你的伤，摇了摇头。\n「这个我这儿弄不了。」他说，「去市立医院。急诊，二十四小时。」\n他塞给你两片止痛药：「先顶一下。」", "warn");
        S.stats.体力 = clamp(S.stats.体力 - 2, 0, 100);
        save(); return;
      }
      var fee = S.injury === "重伤" ? 120 : 40;
      if (S.money < fee) { log("你拿不出治疗的钱。医生叹了口气，塞给你两片止痛药：“先挺着。”体力-2。"); S.stats.体力 = clamp(S.stats.体力 - 2, 0, 100); save(); return; }
      advance(1); moneySafe(S.money - fee); S.injury = "无伤";
      log("医生给你处理了伤，手法又轻又准。你花了¥" + fee + "，伤好了。");
      save(); return;
    }
    if (a === "社会福利") { openWelfare(); return; }
    /* 神殿：六个地方各有自己的做法 */
    if (templeAct(a)) return;

    if (a === "听社区八卦" || a === "听消息" || a === "打听消息" || a === "套情报" || a === "观察人" || a === "看人下棋" || a === "偶遇NPC" || a === "碰碰运气" || a === "观察邻居") {
      advance(1); log(pickGossip());
      /* 铁信：同一件事，五种人五种说法。玩家听到哪一版，取决于碰上谁。 */
      if (D.ironVersions && rnd() < 0.25) {
        var iv = pick(D.ironVersions);
        if (iv.who !== "主角父母") log("（铁信 · " + iv.who + "的说法）" + iv.text, "scene");
      }
      try { secularClue("street", 0.4); } catch (err) {}
      if (ui.view !== "event") maybeRandomEvent(); save(); return;
    }
    if (a === "和老板娘闲聊" || a === "和常叔闲聊" || a === "找老板聊" || a === "找医生聊天" || a === "找老郑聊天") {
      /* 人不在，就没有这几句闲话。以前不论几点、人在不在，
         点一下都给一句「你跟对方闲聊了几句」——时间照走，人根本没露面。 */
      var chatId = chatNpcFor(a);
      if (chatId && npcLoc(chatId) !== S.loc) {
        log("（" + (D.npcs[chatId] || {}).name + "不在这儿。这个点，他大概在别处。）");
        save(); return;
      }
      advance(0.5);
      /* 人在，就把人请出来：只写一句「你跟对方闲聊了几句」，
         等于把一整个 NPC 挡在一行字后面。 */
      if (chatId) { tryMeet(chatId); return; }
      log("你跟对方闲聊了几句，听了几句旧港区的闲话。");
      if (ui.view !== "event") maybeRandomEvent(); save(); return;
    }
    if (a === "参加社团") {
      /* 社团只在学校开着、且在社团时段才成立。误点也给一句解释，不白耗时间。 */
      var cw0 = clubWindow();
      if (!cw0.ok) { log("（" + cw0.why + "）"); save(); return; }
      if (startScene(pickRotatingKey("club_activity_", "clubSceneN"))) return;
    }
    if (a === "认识同学") {
      if (!campusOpen().ok) { log("（学校里这会儿没人。上课日再来。）"); save(); return; }
      if (startScene(pickCampusMeetKey())) return;
    }
    if (a === "查资料" || a === "自学" || a === "写作业" || a === "补课" || a === "参加社团" || a === "练体格" || a === "跑步" || a === "体育课") {
      advance(2);
      var sk = (a === "练体格" || a === "跑步" || a === "体育课") ? "体格" : "脑子";
      growSkill(sk, 0.25);
      /* 以前所有地方、所有时段都是同一句「你认真做了一阵」。同一张桌子坐一下午，
         总得有一两件具体的东西落进眼里。 */
      log(pickStudyFlavor(a, sk));
      /* 旧报纸：在图书馆查资料时，偶尔从合订本里翻出一张 */
      if (a === "查资料" && D.newspaperOf && rnd() < 0.3) {
        var np = D.newspaperOf();
        log("（旧报纸）N.E. " + np.year + " · " + np.title + "\n" + np.line, "scene");
      }
      if (ui.view !== "event") maybeRandomEvent();
      save(); return;
    }

    if (NPC_FIND[a]) {
      // 多候选行动（如「找科伦/陆警官」）：只见此刻真在场的那位。
      // 谁都不在，就不该把人凭空叫出来——以前会落回第一候选，
      // 于是「找孙栀/罗维尔」永远只见到孙栀，哪怕凌晨三点她在家睡觉。
      var cands = Array.isArray(NPC_FIND[a]) ? NPC_FIND[a] : [NPC_FIND[a]];
      var who = null;
      for (var ci = 0; ci < cands.length; ci++) { if (npcLoc(cands[ci]) === S.loc) { who = cands[ci]; break; } }
      if (!who) {
        log(whereaboutsLine(cands));
        save(); return;
      }
      tryMeet(who); return;
    }

    explore();
  }

  /* 打架：按体格/胆量结算，结果影响伤势与灰色收入或压力 */
  function resolveFight() {
    advance(1);
    var power = S.skills.体格 * 0.7 + S.skills.胆量 * 0.3 + (rnd() * 1.2 - 0.6);
    if (power >= 2.0) {
      var w = ri(60, 160); moneySafe(S.money + w); addDecency(-2);
      log("你干净利落地放倒了对方，拿到¥" + w + "（灰色钱）。但港城的拳头，从来不免费。");
    } else if (power >= 1.2) {
      S.injury = "轻伤"; S.stats.压力 = clamp(S.stats.压力 + 8, 0, 100);
      log("你挨了几下，对方也没讨到好。你挂了彩（轻伤），勉强站住。");
    } else {
      S.injury = "重伤"; S.stats.体力 = clamp(S.stats.体力 - 25, 0, 100); S.stats.压力 = clamp(S.stats.压力 + 15, 0, 100);
      log("你被打得很惨，倒在巷子里。有人把你拖到了暗诊所门口。（重伤：需治疗才能恢复）");
    }
  }

  /* 灰色交易：高收益伴随风险 */
  function resolveShadyDeal() {
    /* 递个东西不该占掉三小时。等对方是要时间，但一个半钟头够了。 */
    advance(1.5);
    var ok = rnd();
    if (ok < 0.55) {
      var g = ri(80, 260); moneySafe(S.money + g); addDecency(-3);
      log("交易成了。你把东西交出去，拿到¥" + g + "（灰色钱），全程没说一句话。");
    } else if (ok < 0.85) {
      S.stats.压力 = clamp(S.stats.压力 + 12, 0, 100);
      log("对方临时变卦，你什么也没拿到，还白等了一个多钟头。压力+。");
    } else {
      var loss = Math.min(S.money, ri(20, 60)); S.money -= loss; addDecency(-1);
      log("交易出了岔子，有人认出你。你赔进去 ¥" + loss + "，才把事情按下去。（钱-，压力+，体面-）");
      S.stats.压力 = clamp(S.stats.压力 + 10, 0, 100);
    }
  }

  function pickGossip() {
    var pool = D.gossip || [
      "“你听说了吗？码头那边又不太平了。”",
      "“金雀夜总会换台柱子了，听说新来的舞跳得邪乎。”",
      "“老市场那桩命案，到现在都没个说法。”",
      "“警察局新来的小警官，天天往旧港区跑。”",
      "“临港市那边的人，最近常来咱们港城。”",
      "“K先生……嘘，这名字少提。”"
    ];
    return pick(pool);
  }

  /* ---------------- 好感保护：高好感角色绝不背叛/伤害主角 ----------------
     凡是"要出卖你/拿你换/推你去死"这类句子，无论它藏在哪一层，
     一律不允许在好感 ≥ 60（信任及以上）时出现。
     这是对作者手写文本的兜底护栏——内容层已全部清洗，这里是双保险。 */
  var BETRAY_RE = /出卖你|背叛你|把你卖|拿你换|拿你去换|拿你的[性]?命|牺牲你|用你去做饵|拿你当饵|当诱饵|做诱饵|你的行踪(?!我)|害死你|坑死你/;
  function isBetrayalLine(s) {
    return !!(s && BETRAY_RE.test(s));
  }
  // 从候选池里剔除会伤害主角的台词；若剔除后为空，返回空数组
  function filterSafe(pool, tier) {
    if (!pool || !pool.length) return [];
    if (tier < 60) return pool;
    return pool.filter(function (t) { return !isBetrayalLine(t); });
  }

  // 按好感度层级选取 NPC 闲聊对话（逐级向下回落到已有层级）
  // 优先级：情境台词 → 人物语言指纹层(voiceChat) → 基础闲聊
  /* 语言指纹的"追加层"：同一句台词，按势力/穿搭/时辰补一拍动作或半句心里话。
     每个 NPC 每档只随机追加一条，避免一段闲聊变成长篇独白。 */
  function voiceAddLine(line, id, tier) {
    if (!line || !D.npcVoiceAdd || !D.npcVoiceAdd[id]) return line;
    var A = D.npcVoiceAdd[id], order = [80, 60, 40, 20, 0];
    for (var i = 0; i < order.length; i++) {
      var t = order[i];
      if (t > tier || !A[t] || !A[t].length) continue;
      var cands = [];
      for (var j = 0; j < A[t].length; j++) {
        var a = A[t][j];
        if (!a.when || checkReq(a.when).ok) cands.push(a);
      }
      if (cands.length) return line + "\n" + pick(cands).text;
      break;
    }
    return line;
  }
  /* pickChat 对外仍返回字符串（外面很多地方直接当字符串拼）。
     pickChatPack 才带 ambient 标记：为真表示这句是环境旁白，
     不是这个人说的话，拼「XX：」的时候要跳过。 */
  var _chatAmbient = null;   // 本次闲聊是不是环境旁白（用完即清）
  function pickChat(npc, tier, id) { return pickChatPack(npc, tier, id).text; }
  function pickChatPack(npc, tier, id) {
    id = id || ui.npc;
    var raw = pickChatCore(npc, tier, id);
    if (_chatAmbient) {
      var a = _chatAmbient;
      _chatAmbient = null;
      return { text: a, ambient: true };
    }
    return { text: voiceAddLine(raw, id, tier), ambient: false };
  }
  function pickChatCore(npc, tier, id) {
    id = id || ui.npc;
    /* 节日差分：这一天的第一句话不一样。
       优先级最高——节日感先于「他平时怎么说」。 */
    if (D.festivalNpc && typeof festivalsToday === "function") {
      var festsC = festivalsToday();
      for (var fi2 = 0; fi2 < festsC.length; fi2++) {
        var fobj = D.festivalNpc[festsC[fi2].id];
        if (fobj && fobj[id] && rnd() < 0.5) return fobj[id];
      }
    }
    /* 污名：你领着救济，他知道。这句话只说一次，而且不解释。 */
    if (rnd() < 0.35) {
      var wl = "";
      try { wl = welfareNpcLine(id); } catch (e) { wl = ""; }
      if (wl) return wl;
    }
    /* 触发式对话：特殊 ambient 在满足条件时多说一句更具体的话。
       优先级最高——玩家查得越深，他们说得越透。 */
    var trig = (D.npcTriggerChat && D.npcTriggerChat[id]) || null;
    if (trig && trig.length) {
      for (var ti = 0; ti < trig.length; ti++) {
        var tr = trig[ti];
        if (!tr.when) continue;
        var chk = null;
        try { chk = checkReq(tr.when); } catch (e) { chk = null; }
        if (chk && chk.ok && tr.lines && tr.lines.length) {
          // 与普通台词交替出现，避免每次都是同一句
          if (rnd() < 0.55) return pick(tr.lines);
          break;
        }
      }
    }
    var moral = (D.npcMoral && D.npcMoral[id]) || null;
    // 约 22% 概率采用"情境台词"，让对话贴合此刻的天气/时段。
    // noGenericChat 的人（秤/阿宝/卢先生/老鬼）跳过——他们的台词必须纯，
    // 一句"早上的港城真干净"会把他们的人设稀释掉。
    if (D.situational && !npc.noGenericChat && rnd() < 0.22) {
      var blk = blockOf(S.minute), w = S.weather;
      var pool = [];
      if (D.situational.weather && D.situational.weather[w]) pool = pool.concat(D.situational.weather[w]);
      if (D.situational.block && D.situational.block[blk]) pool = pool.concat(D.situational.block[blk]);
      /* 校园专属情境：只有人在 campus 才加。
         否则科伦站在码头上会说「你开始收拾书包」。 */
      var _inCampus = !!(D.locations && D.locations[S.loc] && D.locations[S.loc].district === "campus");
      if (_inCampus) {
        if (D.situational.schoolWeather && D.situational.schoolWeather[w]) pool = pool.concat(D.situational.schoolWeather[w]);
        if (D.situational.schoolBlock && D.situational.schoolBlock[blk]) pool = pool.concat(D.situational.schoolBlock[blk]);
      }
      pool = filterSafe(pool, tier);
      /* 情境台词是「环境/氛围」，不是这个人说的话。
         用 ui.chatAmbient 单独带出去，别混进台词里——
         否则会显示成「陆警官：上午的课容易犯困」。 */
      if (pool.length) { _chatAmbient = pick(pool); return ""; }
    }
    // 语言指纹层：该 NPC 独有的语气与立场，避免千人一腔
    if (moral && moral.voiceChat) {
      var order = [80, 60, 40, 20, 0];
      for (var i = 0; i < order.length; i++) {
        var t = order[i], vc = moral.voiceChat[t];
        if (t <= tier && vc && vc.length) {
          var safeVc = filterSafe(vc, tier);
          // 高好感时偶发"裂缝台词"：她/他忽然露出一句藏不住的悔意或挣扎（绝不伤你）
          if (t >= 60 && moral.crackLines && moral.crackLines.length && rnd() < 0.28) {
            var cl = filterSafe(moral.crackLines, tier);
            if (cl.length) return pick(cl);
          }
          if (safeVc.length) return pick(safeVc);
        }
      }
    }
    var order2 = [80, 60, 40, 20, 0];
    for (var j = 0; j < order2.length; j++) {
      var tt = order2[j];
      if (tt <= tier && npc.chat && npc.chat[tt] && npc.chat[tt].length) {
        var safeChat = filterSafe(npc.chat[tt], tier);
        if (safeChat.length) return pick(safeChat);
      }
    }
    return "你们有一搭没一搭地聊了会儿，时间不咸不淡地过去了。";
  }
  // 按好感度层级选取 NPC 收礼反应
  function pickGiftReact(npc, tier) {
    var order = [80, 60, 40, 20, 0];
    for (var i = 0; i < order.length; i++) {
      var t = order[i];
      if (t <= tier && npc.giftReact && npc.giftReact[t] && npc.giftReact[t].length) return pick(npc.giftReact[t]);
    }
    return npc.name + "接过了礼物，礼貌地道了谢。";
  }

  /* ---------------- 探索：触发随机事件/奇遇 ---------------- */
  /* ---------------- 生活事件（系统来找玩家） ----------------
     三个池子：经济（钱的事）/ 政治（外面的事）/ 文化（人的事）。
     只弹事件，不拦任何既有流程；一天最多一次。 */
  function liveEventOk(ev) {
    var w = ev.when || {};
    if (w.once && S.eventsDone["lv_" + ev.id]) return false;
    if (w.loc) {
      var ls = typeof w.loc === "string" ? [w.loc] : w.loc;
      if (ls.indexOf(S.loc) < 0) return false;
    }
    var hh = ((((S.minute % 1440) + 1440) % 1440) / 60);
    if (w.hourFrom != null && hh < w.hourFrom) return false;
    if (w.hourTo != null && hh >= w.hourTo) return false;
    if (w.minMoney != null && S.money < w.minMoney) return false;
    if (w.maxMoney != null && S.money > w.maxMoney) return false;
    if (w.heatMin != null && ((S.polity && S.polity.heat) || 0) < w.heatMin) return false;
    if (w.heatMax != null && ((S.polity && S.polity.heat) || 0) > w.heatMax) return false;
    if (w.flag && !S.flags[w.flag]) return false;
    if (w.notFlag && S.flags[w.notFlag]) return false;
    return true;
  }

  function tryLiveEvent() {
    if (!D.liveEvents) return false;
    var R = D.liveEvents.rule || {};
    if (S.flags["lv_" + S.day]) return false;
    if (rnd() * 100 >= (R.chance || 20)) return false;
    var pool = D.liveEvents.pool || {};
    var all = [];
    Object.keys(pool).forEach(function (k) {
      (pool[k] || []).forEach(function (ev) { if (liveEventOk(ev)) all.push(ev); });
    });
    if (!all.length) return false;
    var total = 0, i;
    for (i = 0; i < all.length; i++) total += (all[i].weight || 1);
    var r = rnd() * total, acc = 0, ev0 = all[0];
    for (i = 0; i < all.length; i++) {
      acc += (all[i].weight || 1);
      if (r < acc) { ev0 = all[i]; break; }
    }
    S.flags["lv_" + S.day] = true;
    S.eventsDone["lv_" + ev0.id] = true;
    ui.event = { type: "econev", ev: ev0 };
    if (ui.view !== "event") ui.eventFrom = ui.view;
    ui.view = "event";
    return true;
  }

  /* ============================================================
     封闭场所（市立医院 / 精神病院 / 看守所）
     ------------------------------------------------------------
     三个地方结构一样：进去了出不来 + 每天几个固定时段 + 一个隐藏进度 + 一种走法。
     所以一套代码，三份数据（D.inst.places / data_inst_*.js）。

     和「囚禁」的区别：囚禁是私刑，这里是**机构**——
     有流程、有记录、有编制。同样关着你，一个是「他坐在门口」，
     一个是「周一到周五，早八点查房」。
     ============================================================ */
  function ensureInst(st) {
    st = st || S;
    if (!st) return { active: false, id: null, day: 1, slot: 0, score: 0, done: {}, freeUsed: false };
    if (!st.inst) st.inst = { active: false, id: null, day: 1, slot: 0, score: 0, done: {}, freeUsed: false, reason: null, ended: null };
    var i = st.inst;
    if (typeof i.active !== "boolean") i.active = false;
    if (typeof i.day !== "number") i.day = 1;
    if (typeof i.slot !== "number") i.slot = 0;
    if (typeof i.score !== "number") i.score = 0;
    if (!i.done) i.done = {};
    if (typeof i.freeUsed !== "boolean") i.freeUsed = false;
    if (!("ended" in i)) i.ended = null;
    return i;
  }
  registerMigrate("inst", ensureInst);

  function instPlace(id) {
    var P = ((D.inst || {}).places) || {};
    return P[id || ensureInst().id] || null;
  }
  function instOf() { return ensureInst(); }

  /* 进入。reason: "injury" | "faint" | "asylum" | "prison" | "self" */
  function instEnter(id, reason) {
    var P = instPlace(id);
    if (!P) return;
    var i = ensureInst();
    if (i.active) return;
    i.active = true;
    i.id = id;
    i.day = 1;
    i.slot = 0;
    i.score = P.gaugeStart || 0;
    i.done = {};
    i.freeUsed = false;
    i.reason = reason || "self";
    i.ended = null;
    ui.view = "inst";
    ui.instStage = "main";
    ui.instLine = P.intro || "";
    log("【" + P.name + "】你进去了。", "warn");
    save();
  }

  function instSlotObj() {
    var P = instPlace();
    if (!P) return null;
    var i = ensureInst();
    var sl = (P.slots || [])[i.slot] || null;
    if (!sl) return null;
    /* 同一个时段，不同的病看到的东西不一样 */
    var ill = illOf ? illOf() : null;
    if (ill && sl.alt && sl.alt[ill.id]) {
      var a = sl.alt[ill.id];
      return { id: sl.id, h: sl.h, title: a.title || sl.title, who: a.who || sl.who,
        text: a.text || sl.text, opts: a.opts || sl.opts };
    }
    return sl;
  }

  function instApply(fx, ctx) {
    if (!fx) return;
    var i = ensureInst();
    if (fx.score) i.score += fx.score;
    if (fx.susp) i.susp = (i.susp || 0) + fx.susp;
    if (fx.体力) S.stats.体力 = clamp(S.stats.体力 + fx.体力, 0, 100);
    if (fx.压力) S.stats.压力 = clamp(S.stats.压力 + fx.压力, 0, 100);
    if (fx.清洁) S.stats.清洁 = clamp(S.stats.清洁 + fx.清洁, 0, 100);
    if (fx.饱食) S.stats.饱食 = clamp(S.stats.饱食 + fx.饱食, 0, 100);
    if (fx.钱) { try { moneySafe(S.money + fx.钱); } catch (e) { S.money = Math.max(0, S.money + fx.钱); } }
    if (fx.heat) { try { addHeat(fx.heat); } catch (e) {} }
    /* 院内好感：fx.fav 是数值，fx.to 是对象（不给就用这一步的 who） */
    if (fx.fav) {
      var _to = fx.to || (ctx && ctx.who) || null;
      if (_to) {
        if (!i.fav) i.fav = {};
        i.fav[_to] = clamp((i.fav[_to] || 0) + fx.fav, 0, 100);
      }
    }
    if (fx.flag) {
      S.flags["inst_" + fx.flag] = true;
      if (!i.flags) i.flags = {};
      i.flags[fx.flag] = true;   /* 彩蛋条件读的是 i.flags，这里必须同步 */
    }
    if (fx.end) { instEnd(fx.end); }
  }

  /* 选一个时段选项 */
  function instChoose(idx) {
    var i = ensureInst();
    if (!i.active) return;
    var sl = instSlotObj();
    if (!sl) return;
    var op = (sl.opts || [])[idx];
    if (!op) return;
    i.done[sl.id] = true;
    /* op.r 可以是一串：按「第几天 + 时段」轮换，免得天天读同一段。 */
    var _rl = op.r;
    if (Array.isArray(_rl)) {
      var _k = ((i.day || 1) + (sl.idx || 0)) % _rl.length;
      _rl = _rl[_k];
    }
    ui.instLine = _rl || "";
    ui.instStage = "line";
    var before = i.active;
    instApply(op.fx, sl);   /* 把「这一步是谁」传进去，选项才能加这个人的好感 */
    if (!before) return;
    save();
  }

  /* 往下走一个时段；走完就结算一天 */
  function instNext() {
    var i = ensureInst();
    if (!i.active) return;
    var P = instPlace();
    i.slot++;
    if (i.slot >= (P.slots || []).length) { instDayEnd(); return; }
    ui.instStage = "main";
    ui.instLine = "";
    save();
  }

  function instDayEnd() {
    var i = ensureInst();
    var P = instPlace();
    if (!P) return;
    i.day++;
    i.slot = 0;
    i.freeUsed = false;
    i.done = {};
    S.stats.体力 = clamp(S.stats.体力 + 10, 0, 100);
    /* 每天扣的和给的，直接写净值：
       扣——清洁 -6、饱食 -12
       给——放饭 +10、洗漱 +4、放风（压力 -2）
       净——清洁 -2、饱食 -2、压力 -2
       意思是：饿不死，也吃不饱；干净得了，但每天只干净一点。
       想快一点，就得拿自由时间换（帮工、加餐）。 */
    S.stats.压力 = clamp(S.stats.压力 - 1, 0, 100);
    S.stats.清洁 = clamp(S.stats.清洁 - 2, 0, 100);
    S.stats.饱食 = clamp(S.stats.饱食 - 2, 0, 100);
    /* ⚠️ 阶段文本（第 2/5/9 天各一段）以前写在数据里、从来没人念。
       那四段是这段刑期唯一在写「人怎么变钝」的东西，必须落到日志。 */
    var _stg = null;
    (P.stages || []).forEach(function (s2) { if (!_stg && i.day <= s2.until) _stg = s2; });
    if (_stg && _stg.text && i.day !== 1) {
      var _stKey = "inst_stage_" + P.id + "_" + (_stg.until || 0);
      if (!S.flags[_stKey]) {
        S.flags[_stKey] = true;
        log("【第 " + i.day + " 天】" + _stg.text, "scene");
      }
    }
    if (P.id === "prison") {
      /* 每天轮着说，别天天念同一句 */
      var _dl = (P.dayLines && P.dayLines.length) ? P.dayLines : [];
      /* ⚠️ 步长要和条数互质，否则只会抽到其中一部分：
         24 条 × 步长 3 → 只走 0,3,6…共 8 条，另外 16 条永远不出现。 */
      var _pick2 = _dl.length ? _dl[(i.day * 7 + 3) % _dl.length] : "（放饭。铁盘里一勺糊的、一块硬的、半碗汤。）";
      log(_pick2, "scene");
    } else if (P.id === "asylum") {
      log("（早饭。粥、一片面包、一杯水。\n\n（洗漱。镜子被擦得很干净，你能看清自己。\n\n（活动室的门开了一个钟头。）", "scene");
    } else {
      log("（病号饭。清淡，没味道，但热。\n\n（护工推着车过来，扶你下床走了几步。）", "scene");
    }
    var stage = null;
    (P.stages || []).forEach(function (st2) { if (!stage && i.day <= st2.until) stage = st2; });
    ui.instLine = (stage ? stage.text : "");
    ui.instStage = "main";

    /* 结束条件 */
    var rel = ((P.ways || {}).release || {});
    var _rq = rel.req || {};
    var req = _rq.score;
    /* ⚠️ 只认分数的话，精神病院三四天就把人放了（每天涨 3 分、门槛 8 分），
       而病房的剧情分段在 2/5/9 天——后半段玩家根本看不到。
       所以还要有一个「最少住几天」。 */
    var _minD = _rq.days || 0;
    if (req != null && i.score >= req && (i.day || 1) >= _minD) { instEnd("release"); return; }
    if (P.loseAt != null && i.score <= P.loseAt) { instEnd("kicked"); return; }
    save();
  }

  /* 自由时间 */
  function instFree(poolId) {
    var i = ensureInst();
    if (!i.active || i.freeUsed) return;
    var P = instPlace();
    var pool = null;
    (P.free || []).forEach(function (f) { if (f.id === poolId) pool = f; });
    if (!pool) return;
    var ev = (pool.events || [])[Math.floor(rnd() * (pool.events || []).length)];
    if (!ev) return;
    i.freeUsed = true;
    ui.instStage = "free";
    ui.instEvent = ev;
    ui.instLine = ev.text || "";
    save();
  }

  function instFreeChoose(idx) {
    var ev = ui.instEvent;
    if (!ev) return;
    var op = (ev.opts || [])[idx];
    if (!op) return;
    ui.instStage = "line";
    ui.instLine = op.r || "";
    ui.instEvent = null;
    instApply(op.fx, { who: (ev && ev.who) || null });
    save();
  }

  /* 结束：release 出院 / leave 自己走 / kicked 被赶 / escape 逃出 */
  function instEnd(kind) {
    var i = ensureInst();
    if (!i.active) return;
    var P = instPlace();
    var W = (P.ways || {})[kind] || {};
    i.active = false;
    i.ended = kind;
    ui.moveLine = null;   /* 出来以后别再挂着「你出不去」 */

    /* 钱：住院类按天结 */
    var bill = 0;
    if (P.fee) {
      bill = (P.fee.er || 0) + (P.fee.day || 0) * (i.day || 1);
      if (kind === "kicked") bill = Math.round(bill * 0.6);
      if (S.money >= bill) {
        S.money -= bill;
        S.flags["inst_" + P.id + "_paid"] = true;
      } else {
        S.money = 0;
        S.flags.inst_debt = (S.flags.inst_debt || 0) + 1;
        try { addDecency(-5); } catch (e) {}
      }
    }
    ui.view = "inst";
    ui.instStage = "done";
    ui.instLine = (W.text || "") +
      (bill ? "\n\n（账单 ¥" + bill + "。" + (S.flags.inst_debt ? "你付不清，记了一笔欠费。" : "你付清了。") + "）" : "");
    if (S.flags.inst_debt) ui.instLine += "\n" + (((P.settle || {}).poor) || "");
    log("【" + P.name + "】" + (kind === "release" ? "你出来了。" : kind === "kicked" ? "你被请出来了。" : "你走了。"), "warn");
    save();
  }

  /* ---------------- 临港集团：组织线 ----------------
     玩家看不出「他为什么这么做」的时候，其实是没看见他被什么指标压着。 */
  function orgOf(id) {
    var k = D.orgOfNpc && D.orgOfNpc[id];
    return k && D.orgLines ? D.orgLines[k] : null;
  }

  /* K先生：电话里的声音。他不出现，只在主线线索到位以后打过来。 */
  function maybeKPhone() {
    var P = D.kPhone;
    if (!P || !P.calls) return false;
    for (var i = 0; i < P.calls.length; i++) {
      var c = P.calls[i];
      if (S.flags["kp_" + c.id]) continue;
      var need = c.need || {};
      if (need.clue != null && (S.mainClues || []).length < need.clue) continue;
      if (rnd() * 100 > 30) return false;
      S.flags["kp_" + c.id] = true;
      ui.event = { type: "kphone", ev: c };
      if (ui.view !== "event") ui.eventFrom = ui.view;
      ui.view = "event";
      log("【电话】一个陌生号码。", "npc");
      return true;
    }
    return false;
  }

  /* ---------------- 越狱 / 彩蛋 ----------------
     精神卫生中心一条路（三次判定）；看守所六条路（条件各不相同）。 */
  function instEscData() {
    var P = instPlace();
    return (P && P.escape) ? P.escape : null;
  }

  function instEscTry(idx) {
    var i = ensureInst();
    if (!i.active) return;
    var E2 = instEscData();
    if (!E2) return;
    var st = (E2.steps || [])[idx];
    if (!st) return;
    var ok = (skillLv(st.skill) + ri(0, 2)) >= st.dc;
    if (idx === 0 && E2.helper && ((i.fav && i.fav[E2.helper]) || 0) >= (E2.needFav || 40)) ok = true;
    ui.instStage = "line";
    if (ok) {
      i.escStep = (i.escStep || 0) + 1;
      if (i.escStep >= (E2.steps || []).length) {
        i.escStep = 0;
        instEnd("escape");
        return;
      }
      ui.instLine = st.ok + "\n\n（下一步：" + ((E2.steps[i.escStep] || {}).name || "") + "）";
    } else {
      var P0 = instPlace();
      i.score = clamp((i.score || 0) - 3, (P0 && P0.loseAt != null ? P0.loseAt : -10), 999);
      i.escStep = 0;
      ui.instLine = st.bad + (E2.fail ? "\n" + E2.fail : "");
    }
    save();
  }

  function instEggOk(eg) {
    var i = ensureInst();
    if (!eg) return false;
    var nd = eg.need || {};
    if (nd.day && (i.day || 1) < nd.day) return false;
    if (nd.score && (i.score || 0) < nd.score) return false;
    if (nd.money && S.money < nd.money) return false;
    if (nd.festival && !festivalToday()) return false;
    /* 彩蛋也可以要好感（院内那套 i.fav，不是全局 S.fav） */
    if (nd.fav && i.fav) {
      for (var _fk in nd.fav) {
        if ((i.fav[_fk] || 0) < nd.fav[_fk]) return false;
      }
    }
    return true;
  }

  function instEggTry(id) {
    var i = ensureInst();
    if (!i.active) return;
    var P = instPlace();
    if (!P || !P.eggs) return;
    var eg = null;
    P.eggs.forEach(function (x) { if (x.id === id) eg = x; });
    if (!eg) return;
    ui.instStage = "line";
    if (!instEggOk(eg)) { ui.instLine = eg.lock || "这条路现在走不通。"; save(); return; }
    var ok = true;
    if (eg.skill && eg.skill.length) ok = (skillLv(eg.skill[0]) + ri(0, 2)) >= eg.skill[1];
    if (ok && eg.skill2) ok = (skillLv(eg.skill2[0]) + ri(0, 2)) >= eg.skill2[1];
    if (ok && eg.skill3) ok = (skillLv(eg.skill3[0]) + ri(0, 2)) >= eg.skill3[1];
    if (ok && eg.needFavAny) {
      var any = false;
      Object.keys(S.fav || {}).forEach(function (k) { if ((S.fav[k] || 0) >= eg.needFavAny) any = true; });
      ok = any;
    }
    if (ok) {
      if (eg.need && eg.need.money) S.money -= eg.need.money;
      if (eg.heat) addHeat(eg.heat);
      if (eg.dirty) S.stats.清洁 = clamp(S.stats.清洁 - eg.dirty, 0, 100);
      ui.instLine = eg.ok;
      instEnd("escape");
      return;
    }
    i.score = clamp((i.score || 0) + (eg.penalty || -3), (P.loseAt != null ? P.loseAt : -10), 999);
    ui.instLine = eg.bad;
    save();
  }

  /* ---------------- 疾病 / 伤情 ----------------
     一条病一个 id，同时只得一种。症状按 tier 每天扣，疗程走完自愈。
     没病进医院是门诊，不是住院——这是之前最大的逻辑错。 */
  function ensureIll(st) {
    st = st || S;
    if (!st) return null;
    if (!("ill" in st)) st.ill = null;
    return st.ill;
  }
  registerMigrate("ill", function (st) { if (!("ill" in st)) st.ill = null; });

  function illDef(id) { return ((D.illness || {}).list || {})[id] || null; }

  function illOf() {
    var cur = ensureIll();
    if (!cur || !cur.id) return null;
    var def = illDef(cur.id);
    if (!def) return null;
    return { id: cur.id, def: def, daysLeft: cur.daysLeft, since: cur.since };
  }
  function illTier() { var x = illOf(); return x ? (x.def.tier || 0) : -1; }
  function illName() { var x = illOf(); return x ? x.def.name : ""; }

  /* 得病。已经有更重的病就不覆盖 */
  function illCatch(id) {
    var def = illDef(id);
    if (!def) return false;
    var cur = illOf();
    if (cur && (cur.def.tier || 0) > (def.tier || 0)) return false;
    S.ill = { id: id, since: S.day, daysLeft: def.days || 3 };
    log("【病】" + def.name + "。\n" + (def.feel || ""), "warn");
    return true;
  }

  function illCure() {
    var x = illOf();
    if (!x) return;
    S.ill = null;
    log("（" + x.def.name + "好了。）");
  }

  /* 每天：症状扣状态 + 疗程推进。住院时恢复更快 */
  function illTick() {
    var x = illOf();
    if (!x) return;
    var R = (D.illness || {}).rule || {};
    var sym = (R.symptom || [])[Math.min(3, x.def.tier || 0)] || {};
    if (sym.体力) S.stats.体力 = clamp(S.stats.体力 + sym.体力, 0, 100);
    if (sym.压力) S.stats.压力 = clamp(S.stats.压力 + sym.压力, 0, 100);
    if (sym.饱食) S.stats.饱食 = clamp(S.stats.饱食 + sym.饱食, 0, 100);
    var inHosp = (ensureInst().active && instPlace() && instPlace().id === "hospital");
    var dec = (R.recoverBase || 1) + (inHosp ? (R.recoverInHospital || 2) : 0);
    S.ill.daysLeft = (S.ill.daysLeft || 0) - dec;
    if (S.ill.daysLeft <= 0) illCure();
  }

  /* 门诊：tier 0-1 当场处理；tier>=2 必须住院 */
  function illOutpatient(loc) {
    var x = illOf();
    if (!x) return { ok: false, why: "none" };
    if ((x.def.tier || 0) >= 2) return { ok: false, why: "hospital", def: x.def };
    var fee = (x.def.tier === 0) ? 20 : 45;
    if (loc === "clinic") fee = Math.round(fee * 0.6);
    if (S.money < fee) return { ok: false, why: "poor", fee: fee, def: x.def };
    S.money -= fee;
    advance(0.5, { noDecay: true });
    var line = (loc === "clinic" ? (x.def.clinic || "") : (x.def.clinic || ""));
    log("【门诊】" + line + "\n（¥" + fee + "）", "scene");
    illCure();
    save();
    return { ok: true, fee: fee };
  }

  /* 医院「看病」到底走哪条路 */
  function hospitalRoute() {
    var x = illOf();
    if (!x) return "none";                       /* 没病 */
    if ((x.def.dept || "hospital") === "asylum") return "asylum";
    if ((x.def.tier || 0) >= 2) return "inpatient";
    return "outpatient";
  }

  /* 病从哪来：不是随机抽，是状态逼出来的。
     饿到 5 以下会得胃病，压力到 95 会崩，体力见底会发烧，雨天没处躲会着凉。 */
  function illDailyCheck() {
    if (illOf()) return;
    if (S.stats.饱食 <= 5 && rnd() < 0.25) { illCatch("stomach"); return; }
    if (S.stats.压力 >= 95 && rnd() < 0.20) { illCatch("collapse"); return; }
    if (S.stats.体力 <= 8 && rnd() < 0.20) { illCatch("fever"); return; }
    if ((S.weather || "").indexOf("雨") >= 0 && S.stats.清洁 <= 30 && rnd() < 0.10) {
      illCatch("fever"); return;
    }
  }

  /* ---------------- 人身自由 ----------------
     被关着的时候，不能靠「换个地点」走出去。返回 null 表示自由。 */
  function freedomLock() {
    if (S.captivity && S.captivity.active) {
      return { kind: "captivity", text: "门在外面锁着。你出不去。" };
    }
    if (S.deco && S.deco.active) {
      return { kind: "deco", text: "雾还没散。你走不回那条街上。" };
    }
    var i = ensureInst();
    if (i.active) {
      var P = instPlace();
      if (P && (P.id === "asylum" || P.id === "prison")) {
        return { kind: "inst", text: "你出不去。" };
      }
      /* 医院不锁：想走随时可以办出院 */
    }
    return null;
  }

  /* 谁在牢里（处置链送进去的） */
  function jailedList() {
    var out = [];
    Object.keys(S.flags || {}).forEach(function (k) {
      if (k.indexOf("gone_") !== 0) return;
      var id = k.slice(5);
      var d = S.disposal && S.disposal[id];
      if (d && (d.method === "jail" || d.exec === "jail")) out.push(id);
    });
    return out;
  }

  /* 在精神病院的人（这里的病人不是全局 NPC，只给一句交代） */
  function asylumInmates() { return ["阿黛尔", "老周"]; }

  /* 关系档：送礼时接东西的样子不一样。
     以前 lifeGift 里 typeof relTier === "function" 永远 false，
     所以 close / cold 两套台词一次都没出现过。 */
  function relTier(npcId) {
    if (!npcId) return null;
    var f = fav(npcId);
    if ((S.lovers || []).indexOf(npcId) >= 0) return { key: "close", fav: f };
    if (f <= 0) return { key: "cold", fav: f };
    return { key: "normal", fav: f };
  }

  /* ---------------- 劫狱 ----------------
     把被送进监狱的人捞出来。四条路，门槛与代价各不相同。
     和处置链对称：那边送进去，这边捞出来。 */
  function jailbreakCan() {
    if (S.loc !== "prison") return null;
    var j = jailedList();
    return j.length ? j : null;
  }
  function jailbreakWays() {
    return ((D.jailbreak || {}).ways) || [];
  }
  function jailbreakView() {
    if (ui.jbNpc && jailedList().indexOf(ui.jbNpc) < 0) ui.jbNpc = null;
    var j = jailbreakCan();
    return {
      here: j || [],
      npc: ui.jbNpc || (j && j[0]) || null,
      ways: jailbreakWays(),
      line: ui.jbLine || ""
    };
  }
  function jailbreakPick(id) {
    if (jailedList().indexOf(id) < 0) return;
    ui.jbNpc = id;
    ui.jbLine = "";
    save();
  }
  function jailbreakTry(wayId) {
    var npcId = ui.jbNpc || (jailedList()[0] || null);
    if (!npcId) { ui.jbLine = "（牢里没有你要找的人。）"; save(); return false; }
    var w = null;
    jailbreakWays().forEach(function (x) { if (x.id === wayId) w = x; });
    if (!w) return false;

    /* 门槛 */
    var req = w.req || {};
    if (req["钱"] && S.money < req["钱"]) {
      ui.jbLine = "（你要拿 ¥" + req["钱"] + " 出来。你现在只有 ¥" + Math.floor(S.money) + "。）";
      save(); return false;
    }
    if (req.skill && skillLv(req.skill[0]) < req.skill[1]) {
      ui.jbLine = "（" + req.skill[0] + " 不够——你得至少 " + req.skill[1] + " 级。）";
      save(); return false;
    }
    if (req.skill2 && skillLv(req.skill2[0]) < req.skill2[1]) {
      ui.jbLine = "（" + req.skill2[0] + " 不够——你得至少 " + req.skill2[1] + " 级。）";
      save(); return false;
    }
    if (req.stat && S.stats[req.stat[0]] < req.stat[1]) {
      ui.jbLine = "（" + req.stat[0] + " 只剩 " + Math.round(S.stats[req.stat[0]]) + "，撑不住。）";
      save(); return false;
    }

    /* 判定：门槛达标后再掷一次，越勉强越容易失手 */
    var base = 0.55;
    if (req.skill) base += (skillLv(req.skill[0]) - req.skill[1]) * 0.1;
    if (req.skill2) base += (skillLv(req.skill2[0]) - req.skill2[1]) * 0.05;
    base = Math.max(0.25, Math.min(0.92, base));
    var ok = rnd() < base * 100;

    if (ok) {
      if (w.cost) moneySafe(S.money - w.cost);
      if (w.heat) addHeat(w.heat);
      /* 把人放回来 */
      delete S.flags["gone_" + npcId];
      delete S.flags["disp_" + npcId];
      var st = (S.disposal || {})[npcId];
      if (st) {
        st.node = "freed"; st.done = true; st.method = "freed";
        st.after = "他被你捞出来了。";
      }
      var before = (st && st.favBefore) || 40;
      S.fav[npcId] = clamp(Math.max(before, 40) + 15, 0, 100);
      var nm = (D.npcs[npcId] || {}).name || "他";
      ui.jbLine = w.ok + "\n\n（" + nm + "出来了。好感回到 " + Math.round(S.fav[npcId]) + "。）";
      log("【劫狱】" + nm + "从看守所出来了。", "warn");
    } else {
      if (w.failHeat) addHeat(w.failHeat);
      if (w.failDays) S.flags.jbCooldownUntil = S.day + w.failDays;
      ui.jbLine = w.bad;
      log("【劫狱】没成。", "warn");
    }
    save();
    return ok;
  }

  /* ---------------- 人身自由：统一守卫 ----------------
     ⚠️ 之前只锁了 go()。结果是：人在看守所里，点左边人物栏还能打开克瑞斯，
     还能约他去酒店——「被关着」这件事在界面上是个笑话。

     这里收一个总入口，凡是「出去」「见人」「约会」的动作都先问它。 */
  function custodyLock() {
    var i = ensureInst();
    if (i.active) {
      var P = instPlace();
      /* 医院不锁：住院是自己进去治病的，随时能办出院 */
      if (P && (P.id === "prison" || P.id === "asylum")) {
        return { kind: "inst", place: P.id, text: "你出不去。" };
      }
    }
    if (S.captivity && S.captivity.active) {
      return { kind: "captivity", text: "门在外面锁着。" };
    }
    /* 退相干：这里不是「出门」的问题，是根本没有那条街 */
    if (S.deco && S.deco.active) {
      return { kind: "deco", text: "雾还在。这条街上没有别人。" };
    }
    return null;
  }
  function custodyBlocked(where) {
    var lk = custodyLock();
    if (!lk) return false;
    ui.moveLine = lk.text;
    if (lk.kind === "inst") ui.view = "inst";
    else if (lk.kind === "captivity") ui.view = "captivity";
    else if (lk.kind === "deco") ui.view = "deco";
    log("（" + (where ? where + "：" : "") + lk.text + "）", "warn");
    save();
    return true;
  }

  /* ---------------- 看守所：出狱申请 ----------------
     四条路：保释（钱+担保人）/ 申诉（嘴+线索）/ 病保（身体）/ 服刑期满（时间）。
     以前只有「到日子」一种，而且「自己走」根本没有入口。 */
  function instReleaseWays() {
    var P = instPlace();
    return (P && P.releaseWays) || [];
  }
  function instReleaseOk(w) {
    var i = ensureInst();
    var req = w.req || {};
    if (req["钱"] && S.money < req["钱"]) return { ok: false, why: "要 ¥" + req["钱"] + "，你只有 ¥" + Math.floor(S.money) };
    if (req.favAny) {
      var best = 0;
      Object.keys(S.met || {}).forEach(function (id) { if (S.met[id]) best = Math.max(best, fav(id)); });
      if (best < req.favAny) return { ok: false, why: "没有愿意替你签字的人（好感需 ≥" + req.favAny + "）" };
    }
    if (req.skill && skillLv(req.skill[0]) < req.skill[1]) {
      return { ok: false, why: req.skill[0] + " 需 ≥" + req.skill[1] + " 级" };
    }
    if (req.clue && (S.mainClues || []).length < req.clue) {
      return { ok: false, why: "手里的线索不够（需 " + req.clue + " 条）" };
    }
    if (req.stat && S.stats[req.stat[0]] > req.stat[1]) {
      return { ok: false, why: req.stat[0] + " 还撑得住（要低于 " + req.stat[1] + " 才够条件）" };
    }
    if (req.score && (i.score || 0) < req.score) {
      return { ok: false, why: "评估分数不够（" + Math.round(i.score || 0) + "/" + req.score + "）" };
    }
    if (req.days && (i.day || 1) < req.days) {
      return { ok: false, why: "才关了 " + (i.day || 1) + " 天，要 " + req.days + " 天" };
    }
    return { ok: true };
  }
  function instReleaseView() {
    var i = ensureInst();
    var ways = instReleaseWays();
    return {
      ways: ways.map(function (w) {
        var r = instReleaseOk(w);
        return { id: w.id, name: w.name, desc: w.desc, ok: r.ok, why: r.why || "" };
      }),
      line: ui.relLine || ""
    };
  }
  function instReleaseTry(id) {
    var i = ensureInst();
    if (!i.active) return false;
    var w = null;
    instReleaseWays().forEach(function (x) { if (x.id === id) w = x; });
    if (!w) return false;
    var r = instReleaseOk(w);
    if (!r.ok) {
      ui.relLine = "（" + w.name + "）" + (r.why || "现在办不了") + "。";
      log("（" + w.name + "）他翻了一下册子，摇头：「" + (r.why || "现在办不了") + "。」", "warn");
      save();
      return false;
    }
    if (w.req && w.req["钱"]) moneySafe(S.money - w.req["钱"]);
    ui.relLine = w.ok;
    ui.instStage = "released";
    log("（" + w.name + "）" + w.ok, "scene");
    instEnd(id === "serve" ? "release" : id);
    save();
    return true;
  }

  /* ---------------- 通缉与追捕 ----------------
     一次盘查 = 一段话 + 一次判定 + 一个后果。
     触发条件：在街上 + 有通缉 + 档位有巡逻概率。屋里不查。 */
  function wantedData() { return D.wanted || {}; }
  function isStreet(loc) {
    var w = wantedData();
    if (!loc) return false;
    if ((w.safe || []).indexOf(loc) >= 0) return false;
    return (w.streets || []).indexOf(loc) >= 0;
  }
  function patrolTry() {
    if (custodyLock()) return false;
    if (ui.view === "event") return false;
    var w = wantedData();
    if (!w.check) return false;
    if (!isStreet(S.loc)) return false;
    var t = heatTier();
    if (!t || !t.patrol) return false;
    if (rnd() > t.patrol * 100) return false;
    /* 一天最多查一次，别把玩家按在地上摩擦 */
    if (S.flags["patrol_" + S.day]) return false;
    S.flags["patrol_" + S.day] = true;
    ui.event = { type: "patrol", text: pick(w.check.intro || ["（有人叫住你。）"]), from: S.loc };
    if (ui.view !== "event") ui.eventFrom = ui.view;
    ui.view = "event";
    save();
    return true;
  }
  /* 盘查的三个结果 */
  function patrolChoose(idx) {
    var w = wantedData();
    var ev = ui.event || {};
    if (ev.type !== "patrol") return;
    var C = w.check || {};
    var R = C.rule || {};
    var opt = (C.opts || [])[idx];
    if (!opt) { ui.event = null; ui.view = "location"; save(); return; }
    var heat = S.polity.heat;
    var out = "", arre = false;

    if (opt.key === "comply") {
      if (heat >= (R.arrestLine || 60)) {
        out = "他听完，把手放在你肩上。\n「跟我走一趟。」\n不是问句。";
        arre = true;
      } else if (heat >= (R.cleanLine || 40)) {
        var fine = ri((R.fine || {}).min || 30, (R.fine || {}).max || 80);
        out = String(opt.dirty || "");
        moneySafe(Math.max(0, S.money - fine));
        out += "\n（罚了 ¥" + fine + "。）";
      } else {
        out = String(opt.clean || "");
        addHeat(-2);
      }
    } else if (opt.key === "bluff") {
      var lv = skillLv(R.bluffSkill || "嘴皮");
      if (lv + ri(0, 2) >= 4 + Math.floor(heat / 25)) {
        out = String(opt.ok || "");
        addHeat(-3);
        growSkill("嘴皮", 0.05);
      } else {
        out = String(opt.bad || "");
        addHeat(6);
        if (heat >= (R.arrestLine || 60)) arre = true;
      }
    } else {
      var lv2 = skillLv(R.runSkill || "体力");
      if (lv2 + ri(0, 2) >= 4 + Math.floor(heat / 30)) {
        out = String(opt.ok || "");
        addHeat(-1);
        growSkill("体力", 0.05);
      } else {
        out = String(opt.bad || "");
        addHeat(8);
        if (heat >= (R.arrestLine || 60)) arre = true;
      }
    }

    ui.event = null;
    ui.eventFrom = null;
    log("【盘查】" + out, "warn");
    if (arre) {
      log("（你被带走了。）", "warn");
      S.flags.patrolArrest = (S.flags.patrolArrest || 0) + 1;
      ui.view = "inst";
      instEnter("prison", "arrest");
      save();
      return;
    }
    ui.view = "location";
    save();
  }

  /* 打点：拿钱把事压下去 */
  function fixWanted() {
    var w = wantedData();
    var F = w.fix || {};
    var heat = S.polity.heat;
    if (heat <= 0) { log("（没什么要打点的。）", "hint"); save(); return false; }
    var cost = Math.max(F.minCost || 120, Math.round(heat * (F.perPoint || 12)));
    if (S.money < cost) {
      log("（要 ¥" + cost + " 才压得住。你只有 ¥" + Math.floor(S.money) + "。）", "warn");
      save();
      return false;
    }
    /* 太干净的人，对方不收——你得先「有记录」 */
    if (heat < 10) {
      log("（" + (F.refuse || "「我这儿不办这个。」") + "）", "warn");
      save();
      return false;
    }
    moneySafe(S.money - cost);
    var cut = Math.max(5, Math.round(heat * 0.5));
    addHeat(-cut);
    log((F.text || "（钱推过去，他收了。）") + "\n（通缉 -" + cut + "，花了 ¥" + cost + "。）", "scene");
    save();
    return true;
  }

  /* ---------------- 世俗线索：城市自己给的线索 ----------------
     主线要 14 条线索。之前大半只能从宗教线拿（书页/教会/失传），
     等于「不走宗教，主线推不动」——这是错的。

     宗教是可选大支线。走它有更多东西看、多几个选项；
     不走，主线也必须是完整的。

     这里按地点发线索：公告、档案、码头闲话、旧报纸、拆船。
     每条文本都不一样（addMainClue 按文本去重），所以是真·14 条。 */
  function secularClue(src, chance) {
    var pool = ((D.clueSecular || {})[src] || []).slice();
    if (!pool.length) return false;
    /* 已经拿过的划掉 */
    var left = pool.filter(function (t) { return (S.mainClues || []).indexOf(t) < 0; });
    if (!left.length) return false;
    if (chance != null && rnd() >= chance * 100) return false;
    var t = pick(left);
    try { addMainClue(t); } catch (e) {}
    return true;
  }

  function explore() {
    advance(1);
    /* 一个人在外面转，见的东西多了，胆子会长一点（幅度很小） */
    try { growSkill("胆量", 0.03); } catch (e) {}
    if (ui.view === "event") { save(); return; }
    // ⓪ 生活事件：钱的事 / 外面的事 / 人的事，自己找上门
    if (tryLiveEvent()) { save(); return; }
    // ① 特殊奇遇（按时间/地点/好感）
    if (tryChance()) { return; }
    // ② 灰色抉择
    if (maybeGray()) { return; }
    // ③ 地点随机事件（带选项的完整事件）
    if (maybeRandomEvent()) { return; }
    // ④ 闲逛小剧情：保证几乎每次都有内容，体现风土人情
    wanderText();
    save();
  }

  // 闲逛：从 D.wander[地点] 抽一段，避免与上次重复
  function wanderText() {
    var pool = (D.wander && D.wander[S.loc]) || null;
    if (!pool || !pool.length) {
      // 兜底：用通用市井片段
      log("你在这一带走了走。街边的声音忽远忽近，日子就这样一天天过去。");
      return;
    }
    var last = S.wanderLast[S.loc];
    var idx = ri(0, pool.length - 1);
    if (pool.length > 1 && idx === last) idx = (idx + 1) % pool.length;
    S.wanderLast[S.loc] = idx;
    var seg = pool[idx];
    log("（闲逛）" + seg.t);
    if (seg.fx) applyFX(seg.fx);
    // 小概率附带一点"额外收获"，让闲逛更有实感
    if (rnd() < 0.14) {
      var extras = [
        "你还在路边捡到几枚零钱。", "你顺手帮了个忙，人家硬塞给你一点钱。",
        "你发现口袋里不知何时多了张传单，上面印着“北境”两个字，角落里被人划了去。",
        "你路过一面墙，上面贴着寻人启事，照片上的人你从没见过。"
      ];
      var ex = pick(extras);
      log("（顺带）" + ex);
      if (ex.indexOf("零钱") >= 0 || ex.indexOf("一点钱") >= 0) moneySafe(S.money + ri(2, 9));
      else if (ex.indexOf("北境") >= 0) { S.stats.压力 = clamp(S.stats.压力 + 2, 0, 100); }
    }
  }

  // 随机事件池：先取本地点专属，再并入所在城区的通用池。
  // （D.randomEvents 里既有以 location id 为 key 的，也有以 district 为 key 的通用事件；
  //   过去只查 S.loc，导致按城区写的 32 条事件全部无法触发，成了死数据。此处补齐。）
  function randomPool(loc) {
    var pool = (D.randomEvents && D.randomEvents[loc]) ? D.randomEvents[loc].slice() : [];
    /* 限时事件：到日子了才进池子，只出现一次。
       现在只有一条——克瑞斯三天后来取袋子。 */
    (function () {
      var T = D.timedEvents || {};
      if (loc === "blackmarket" && T.kerui_bag_back &&
          S.flags && S.flags.kerui_bag_day &&
          !S.flags.kerui_bag_back &&
          S.day >= S.flags.kerui_bag_day + 3) {
        pool.push(T.kerui_bag_back);
      }
    })();
    var dist = (D.locations[loc] && D.locations[loc].district) || null;
    if (dist && D.randomEvents && D.randomEvents[dist]) {
      var extra = D.randomEvents[dist];
      for (var i = 0; i < extra.length; i++) {
        var dup = false;
        for (var j = 0; j < pool.length; j++) { if (pool[j].id === extra[i].id) { dup = true; break; } }
        if (!dup) pool.push(extra[i]);
      }
    }
    return pool;
  }

  function maybeRandomEvent() {
    if (ui.view === "event") return false;
    var pool = randomPool(S.loc);
    if (!pool || !pool.length) return false;
    if (S.eventCooldown[S.loc] > 0) { S.eventCooldown[S.loc]--; return false; }
    // 带选项的事件更有剧情厚度：约 55% 触发，其余留给"闲逛小剧情"
    if (rnd() > 0.55) return false;
    var avail = pool.filter(function (e) { return !S.eventsDone[e.id]; });
    var ev = avail.length ? pick(avail) : pick(pool);
    S.eventsDone[ev.id] = true;
    S.eventCooldown[S.loc] = ri(2, 4);
    ui.event = { type: "random", ev: ev };
    ui.view = "event";
    return true;
  }

  function tryChance() {
    if (ui.view === "event") return false;
    var blk = blockOf(S.minute);
    var list = D.chances || [];
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (S.chanceDone[c.id] > 0) continue;
      if (c.loc !== S.loc) continue;
      /* 「白天」不是 blockOf 的词——数据里有 7 条这么写，
         以前永远匹配不上。这里让它按「上午+下午」算。 */
      if (c.time === "白天") {
        if (blk !== "上午" && blk !== "下午" && blk !== "中午") continue;
      } else if (c.time !== blk) continue;
      if (fav(c.npc) < (c.fav || 0)) continue;
      if (!S.met[c.npc]) continue;
      S.chanceDone[c.id] = 2;
      ui.event = { type: "chance", ev: c };
    if (ui.view !== "event") ui.eventFrom = ui.view;
      ui.view = "event";
      return true;
    }
    return false;
  }

  /* ---------------- NPC 交互 ---------------- */
  function tryMeet(id) {
    if (!S.met[id]) {
      S.met[id] = true;
      addFav(id, 5);
      var npc = D.npcs[id];
      log("【初见】你认识了" + npc.name + "。" + (npc.intro || ""));
    }
    openNPC(id);
  }
  function openNPC(id) { if (custodyBlocked("见人")) return; ui.npc = id; ui.npcLine = null; ui.view = "npc"; save(); }

  function npcAct(a) {
    var id = ui.npc, npc = D.npcs[id];
    if (!npc) { ui.view = "location"; return; }
    if (a === "leave") { ui.npcLine = null; ui.view = "location"; save(); return; }
    if (a === "profile") { ui.npcLine = null; ui.view = "npcprofile"; save(); return; }
    if (a === "backnpc") { ui.view = "npc"; save(); return; }
    if (a === "gohome") { visitHome(id); return; }
    if (a === "cage") {
      var _r = cageLover(id);
      if (_r && _r.ok) { ui.view = "safehouse"; }
      else { ui.npcLine = (_r && _r.why) || "关不住。"; }
      save();
      return;
    }
    if (a === "chat") {
      advance(0.5);
      /* 他在拘留里：这段不是闲聊，是探望。
         注意 return 必须在 npcAct 这一层，写在里面那层是退不出去的。 */
      var _pp = punishOf(id);
      var _PFX = ((D.punishFx || {})[id]) || null;
      if (_pp && _pp.kind === "detain" && _PFX && _PFX.visit) {
        ui.npcLine = _PFX.visit;
        addFav(id, 2);
        save();
        return;
      }
      /* —— 心事自己浮上来 ——
         以前「信任事件 / 亲密事件」是页面上两个按钮，点一下才发生，
         像任务清单。现在改成：好感到了，某次闲聊里他自己开口。
         不用点，也不能重复。 */
      S.flags = S.flags || {};
      /* 亲密事件必须在信任事件之后——先有「他愿意跟你讲一件事」，
         才有「他把最重的那件讲给你」。好感一口气冲到 85 也不会跳级。 */
      if (npc.intimate_event && !S.flags["ie_" + id] && S.flags["te_" + id] && fav(id) >= 80 && rnd() < 0.30) {
        S.flags["ie_" + id] = 1;
        advance(1);
        addFav(id, 3);
        ui.npcLine = "（他忽然不说话了。过了一会儿，才开口。）\n" +
          npc.intimate_event.text + "\n" + (npc.intimate_event.result || "");
        log("（那件事，他自己说出来了。）", "scene");
        checkGiftOutfits(id);
        save();
        return;
      }
      if (npc.trust_event && !S.flags["te_" + id] && fav(id) >= 60 && rnd() < 0.28) {
        S.flags["te_" + id] = 1;
        advance(1);
        addFav(id, 3);
        ui.npcLine = "（话说到一半，他停了一下。）\n" +
          npc.trust_event.text + "\n" + (npc.trust_event.result || "");
        log("（他跟你说了件事。）", "scene");
        checkGiftOutfits(id);
        save();
        return;
      }

      // 属性联动：嘴皮越高，闲聊越能聊到点子上（+0/+1/+2 好感），闲聊本身也练嘴皮
      var chatFav = ri(1, 3) + (skillLv("嘴皮") >= 5 ? 1 : 0) + (skillLv("嘴皮") >= 8 ? 1 : 0);
      addFav(id, chatFav);
      growSkill("嘴皮", 0.06);
      var _chatPack = pickChatPack(npc, fav(id), id);
      /* 情境旁白不加「XX：」前缀——它不是这个人说的话 */
      var chatLine = _chatPack.ambient
        ? "（" + _chatPack.text + "）"
        : npc.name + "：" + _chatPack.text;
      /* 聊着聊着，他顺口提起某个人——这句只说一次，说完就过去了。
         以前 45% 概率硬拼在后面，读起来像"刚说完作业就问你觉得某人怎么样"，
         很突兀。降到 18%，并且空一行，让它读起来是话题自己转开了。 */
      var vLine = "";
      /* 好感 40 以上才会跟你说别人——初识的人忽然点评第三方，很怪。 */
      try { if (fav(id) >= 40 && Math.random() < 0.18) vLine = maybeOthersViewLine(id); } catch (err) {}
      if (vLine) chatLine += "\n\n" + vLine;
      ui.npcLine = chatLine;
      log(chatLine, "npc");
      save();
      // 好感剧情一旦被触发（跨过节点），立刻引出，不淹没在闲聊里
      if (hasFavStory()) { popFavStoryToEvent(); }
      return;
    }
    if (a === "gift") {
      // 打开礼物选择面板（若身上有可送礼物）；否则走旧逻辑（背包里 giftable 的旧物）
      var selectable = giftSelectable();
      if (selectable.length) { ui.view = "giftpick"; save(); return; }
      var item = null;
      for (var i = 0; i < S.inventory.length; i++) { if (S.inventory[i].giftable) { item = S.inventory[i]; break; } }
      if (!item) { ui.npcLine = "你身上没有能送人的东西。（可在商场/摊位/便利店买些小心意，或去滨海区拾取贝壳、旧书摊淘小物件）"; log("（送礼）身上没有可送的礼物。"); save(); return; }
      advance(0.5); addFav(id, 8);
      S.inventory = S.inventory.filter(function (x) { return x !== item; });
      var giftLine = "你把「" + item.name + "」送给了" + npc.name + "。\n" + npc.name + "：" + pickGiftReact(npc, fav(id));
      ui.npcLine = giftLine;
      log("（送礼）" + giftLine, "npc");
      var gGift = checkGiftOutfits(id);
      save(); return;
    }
    if (a === "giftopen") { ui.view = "giftpick"; save(); return; }
    if (a === "confess") { ui.view = "confess"; save(); return; }
    if (a === "askhotel") { startHotelStay(id); return; }
    /* 被关着的时候，人物页最多看看资料——约会、送礼、一起去哪儿全部不成立 */
    if (custodyLock() && a !== "profile" && a !== "backnpc" && a !== "leave") {
      custodyBlocked("人物");
      return;
    }
    if (a === "date") { ui.view = "datepick"; save(); return; }
    if (a === "together") { togetherAct(ui.npc); return; }
    if (a === "loverdaily") { loverDailyAct(); return; }
    if (a === "chat") {
      // 已在上方处理，此处仅防重复
    }
    if (a === "trust") {
      if (!npc.trust_event) { ui.npcLine = npc.name + "还没有把心事讲到那个份上。"; log(ui.npcLine); save(); return; }
      /* 一次性。以前没标记，同一个故事能反复放，好感还能无限刷。 */
      S.flags = S.flags || {};
      if (S.flags["te_" + id]) { ui.npcLine = "（那件事，他已经跟你说过了。）"; save(); return; }
      S.flags["te_" + id] = 1;
      advance(2); addFav(id, 6);
      ui.npcLine = "（信任事件 · " + npc.trust_event.title + "）\n" + npc.trust_event.text + "\n" + (npc.trust_event.result || "");
      log("（信任事件）" + npc.trust_event.text + "\n" + (npc.trust_event.result || ""));
      checkGiftOutfits(id);
      save(); return;
    }
    if (a === "intimate") {
      if (!npc.intimate_event) { ui.npcLine = npc.name + "和你之间，还差那么一点火候。"; log(ui.npcLine); save(); return; }
      S.flags = S.flags || {};
      if (S.flags["ie_" + id]) { ui.npcLine = "（那件事，他已经跟你说过了。）"; save(); return; }
      S.flags["ie_" + id] = 1;
      advance(2); addFav(id, 6);
      ui.npcLine = "（亲密事件 · " + npc.intimate_event.title + "）\n" + npc.intimate_event.text + "\n" + (npc.intimate_event.result || "");
      log("（亲密事件）" + npc.intimate_event.text + "\n" + (npc.intimate_event.result || ""));
      checkGiftOutfits(id);
      save(); return;
    }
    if (a === "askmoney") {
      askMoney(id);
      /* 原来这里用 S.log[0].text 覆盖 npcLine——而 askMoney 最后一条日志往往是
         「（这周不好再开口了…）」这类 time 提示，把刚说好的对话盖掉了。
         askMoney 内部已经设了 ui.npcLine，这里不再覆盖。 */
      return;
    }
    if (a === "digprincipal") { digPrincipal(); return; }
    if (a === "wearReact") {
      var rt = npcOutfitReact(id);
      var wpr = npc && npc.gender === "女" ? "她" : "他";
      ui.npcLine = rt || (npc.name + "看了你一眼，没说什么。");
      log("（" + npc.name + "看你穿着）" + (rt || (wpr + "没说什么。")), "npc");
      save(); return;
    }
    /* 当着他/她的面换一件衣服，然后马上看反应。
       —— 这是"穿搭差分"最直接的体验：同一件衣服，换个人反应就不一样。 */
    if (a.indexOf("wear2:") === 0) {
      var wid = a.slice(6);
      var before = S.style;
      wearItem(wid);
      var nm2 = "";
      for (var wi = 0; wi < S.wardrobe.length; wi++) { if (S.wardrobe[wi].id === wid) { nm2 = S.wardrobe[wi].name; break; } }
      var rt2 = npcOutfitReact(id);
      ui.npcLine = "（你当着" + npc.name + "的面换上了「" + nm2 + "」。）\n" + (rt2 || (npc.name + "看了你一眼，没说什么。"));
      if (before !== S.style) log("（风格：" + styleLabel(before) + " → " + styleLabel(S.style) + "）", "time");
      save(); return;
    }
    if (a === "startsq") {
      var sq0 = npc.sidequest;
      if (!sq0) return;
      startSidequest(sq0);
      // 把开场白放到 NPC 页的对话区，别只留在日志里
      ui.npcLine = "【支线开启】" + sq0.name + "\n" + (sq0.intro || "");
      return;
    }
    if (a === "sq") {
      var sq1 = npc.sidequest;
      if (!sq1) return;
      var okSq = continueSidequest(sq1);
      if (okSq && ui.event && ui.event.type === "sqchoice") {
        // 走到了抉择节点：视图已切到事件页，正文随 ui.sqLine 展示
        ui.npcLine = null;
        return;
      }
      // 成功推进：显示新剧情；未到时间：显示原因——都别只写一句"（支线推进）"
      ui.npcLine = (okSq && ui.sqLine) ? ui.sqLine
        : ((S.log[0] && S.log[0].text) || "（现在还没有新的进展。）");
      return;
    }
  }

  /* ============================================================
     恋爱 / 礼物 / 约会 系统
     ============================================================ */
  // 该 NPC 是否可发展恋情
  function isRomanceable(id) { return !!(D.romance && D.romance[id]); }
  function isLover(id) { return S.lovers.indexOf(id) >= 0; }
  function isCourting(id) { return !!S.courting[id]; }
  // 恋爱状态标签（供 UI）—— 文案统一取自 D.loverStatus，避免硬编码散落
  function romanceStatus(id) {
    var t = D.loverStatus || { single: "单身", dating: "在意中人", lover: "恋人" };
    if (isLover(id)) return t.lover;
    if (isCourting(id)) return t.dating;
    return "";
  }
  // 是否已达到可表白的条件
  function canConfess(id) {
    var rm = D.romance && D.romance[id];
    if (!rm) return false;
    if (isLover(id)) return false;
    return fav(id) >= rm.threshold;
  }
  // 恋人列表（UI 用）
  function loverList() {
    var out = [];
    for (var i = 0; i < S.lovers.length; i++) {
      var id = S.lovers[i];
      if (D.npcs[id]) out.push({ id: id, name: D.npcs[id].name, color: D.npcs[id].color, kind: (D.romance[id] || {}).kind || "" });
    }
    return out;
  }
  // 恋人数量对世界的影响（多恋人时世界会"看见"）
  function loverCount() { return S.lovers.length; }

  /* ============================================================
     任务追踪器（燕云式任务清单）：给 主线/支线/奇遇 各生成
     「状态 + 目标 + 下一步指引」的结构化条目，UI 直接渲染。
     原则：未认识的 NPC 的支线/奇遇不剧透（显示为？？？）。
     ============================================================ */
  /* 地点显示名：正式地点 → 私宅（她家/他家） → 原样回 id */
  function placeName(id) {
    if (!id) return "";
    var L = D.locations && D.locations[id];
    if (L && L.name) return L.name;
    var P = D.privateLocs && D.privateLocs[id];
    if (P && P.name) return P.name;
    return "";
  }
  function locName(locId) { return placeName(locId) || locId || "？"; }

  /* 有些地方不是「城市公共设施」，是别人的门。
     没见过那个人，它就不该出现在你的地图上——更不该让你推门进去。 */
  function locOpen(locId) {
    var L = D.locations && D.locations[locId];
    if (!L) return false;
    var nd = L.need;
    if (!nd) return true;
    if (nd.flag && !(S.flags && S.flags[nd.flag])) return false;
    if (nd.met && !S.met[nd.met]) return false;
    if (nd.metAny) {
      var any = false;
      for (var i = 0; i < nd.metAny.length; i++) if (S.met[nd.metAny[i]]) { any = true; break; }
      if (!any) return false;
    }
    return true;
  }
  function questTracker() {
    var out = { main: [], sides: [], chances: [], chanceDone: 0, chanceTotal: 0 };
    // —— 主线 ——
    var sn = D.mainStory.stages, st = S.main.stage;
    var homeList = D.mainStory.home_clues || [];
    var homeFound = 0;
    homeList.forEach(function (hc) { if (S.main.homeFound[hc.id]) homeFound++; });
    if (st >= 4) {
      out.main.push({ status: "进行中", title: "终章 · 彼岸", obj: "做出你的选择", hint: "回「家」选择「整理思路」——追查 / 等待 / 放下 / 离开", hot: true });
    } else {
      if (st === 0) {
        out.main.push({
          status: homeFound >= 3 ? "可推进" : "进行中", hot: homeFound >= 3,
          title: "家中残章",
          obj: "寻找父母留下的痕迹（" + homeFound + "/" + homeList.length + "）",
          hint: homeFound >= 3 ? "线索齐了——回「家」选择「整理思路」，推进主线" : "在家使用「查看父母遗物」「翻找锁着的房间」"
        });
      }
      var need = [0, 2, 3, 4, 5][st + 1] || 2;
      var arc = D.mainStory.arcs && D.mainStory.arcs[sn[st]];
      var forkPending = arc && arc.fork && !S.main.arcSeen["fork_" + st];
      out.main.push({
        status: st === 0 ? "后续" : (forkPending ? "可推进" : "进行中"), hot: forkPending || (st > 0 && S.mainClues.length >= need),
        title: "当前幕 · " + sn[st] + (arc && arc.title ? "「" + arc.title + "」" : ""),
        obj: "收集线索推进到下一幕（" + S.mainClues.length + "/" + need + "）",
        hint: forkPending ? "上一幕还有抉择未面对——「整理思路」时会先弹出抉择"
          : (S.mainClues.length < need
            ? "线索不足：多去各地点「打听消息」「查资料」，与认识的人深聊，家里也别放过"
            : "线索够了——回「家」选择「整理思路」（两次推进需间隔 2 天）")
      });
      sn.forEach(function (s, i) { if (i < st) out.main.push({ status: "已完成", title: s, obj: "", hint: "", dim: true }); });
    }
    if (S.main.fork) out.main.push({ status: "备注", title: "抉择倾向", obj: String(S.main.fork), hint: "", dim: true });
    // —— 支线 ——
    for (var id in D.npcs) {
      var npc = D.npcs[id];
      if (!npc.sidequest) continue;
      var sq = npc.sidequest, prog = S.quests[sq.name];
      var trigger = sq.trigger_fav || 40;
      var where = npcLoc(id);
      var whereTxt = where ? locName(where) : "行踪不定";
      if (!prog) {
        if (!S.met[id]) {
          out.sides.push({ status: "？？？", title: sq.name, who: "", hint: "你还不知道这件事的存在。多认识城里的人吧。", color: npc.color, dim: true });
        } else if (fav(id) >= trigger) {
          out.sides.push({ status: "可接取", hot: true, title: sq.name, who: npc.name, hint: sq.intro ? String(sq.intro).slice(0, 30) + "…" : "", go: "找到" + npc.name + "（" + whereTxt + "）对话开启", color: npc.color });
        } else {
          out.sides.push({ status: "未触发", title: sq.name, who: npc.name, hint: "与" + npc.name + "提升关系到 " + trigger + "（当前 " + fav(id) + "）", color: npc.color, dim: true });
        }
      } else if (!prog.done) {
        var node = sq.nodes[prog.stage];
        out.sides.push({
          status: "进行中", hot: true, title: sq.name, who: npc.name,
          hint: (node && node.text ? String(node.text).slice(0, 26) + "…" : (sq.intro || "")),
          go: "去" + whereTxt + "找" + npc.name + "继续（节点 " + (prog.stage + 1) + "/" + sq.nodes.length + "）", color: npc.color
        });
      } else {
        out.sides.push({ status: "已完成", title: sq.name, who: npc.name, hint: "", dim: true, color: npc.color });
      }
    }
    // —— 奇遇 ——
    var list = D.chances || [];
    out.chanceTotal = list.length;
    var blk = blockOf(S.minute);
    list.forEach(function (c) {
      if (S.chanceDone[c.id] > 0) { out.chanceDone++; return; }
      if (!S.met[c.npc]) return;   // 未认识的人的奇遇不剧透
      var npcN = D.npcs[c.npc].name;
      var ready = c.loc === S.loc && c.time === blk && fav(c.npc) >= (c.fav || 0);
      out.chances.push({
        status: ready ? "现在就能触发" : "待发生", hot: ready,
        title: npcN + " · " + locName(c.loc),
        hint: ready ? "你正站在对的时间和对的地点——在此「闲逛」就会遇到。"
          : "在「" + locName(c.loc) + "」的" + c.time + "，与" + npcN + "再靠近一些" + (fav(c.npc) < (c.fav || 0) ? "（好感需 " + c.fav + "，当前 " + fav(c.npc) + "）" : "")
      });
    });
    out.chances.sort(function (a, b) { return (b.hot ? 1 : 0) - (a.hot ? 1 : 0); });
    return out;
  }

  /* ============================================================
     酒店房态系统（全角色差分）
     —— 提议开房：好感达到个人门槛即可（不必到表白线），
        kerui / lu / zhou 这类守规矩或处境特殊的角色须已是恋人。
     —— 房态期间：对方视作请假，固定行程（上班/上课）当天取消，
        退房离开后自动恢复。
     —— 共眠后可在房间待到次日 12:00，12:00 必须退房到大堂。
     —— 退房差分：pay="pay" 对方全付；"aa" 弱势一方（学生/舞者）提出 AA。
     —— 离开差分：上学日 car/moto 送你到校、taxi 同学同行、goodbye 告别；
        周末节假日 car/moto 送你回家、goodbye 告别。
     ============================================================ */
  function hotelCfg(id) { return (D.hotelStayCfg && D.hotelStayCfg[id]) || null; }
  function canProposeHotel(id) {
    if (D.npcs[id] && D.npcs[id].noHotel) return false;   /* 祂不去酒店 */
    if (S.hotelStay) return false;
    var cfg = hotelCfg(id);
    if (!cfg) return false;
    if (cfg.needLover && !isLover(id)) return false;
    return fav(id) >= cfg.threshold;
  }
  function startHotelStay(id) {
    var cfg = hotelCfg(id);
    var npc = D.npcs[id];
    if (!cfg || !npc) return;
    if (!canProposeHotel(id)) { ui.npcLine = "（你们之间的关系，还没到那一步。）"; ui.view = "npc"; save(); return; }
    advance(1);   // 一同过去、办入住
    if (ui.view === "event") { save(); return; }
    S.hotelStay = { npc: id, day0: S.day, slept: false };
    S.loc = "hotel";
    ui.view = "hotelroom";
    ui.npcLine = null;
    ui.roomLine = null;   // 上一次开房说过的话，不能带进这一次
    log("你向" + npc.name + "开了口。" + npc.name + "应了。\n" + (cfg.ask || "你们一起进了临海酒店的房间。窗外是海。"));
    addFav(id, 2);
    save();
  }
  // 是否已过退房时限（入住次日 12:00）
  function hotelRoomOverdue() {
    var hs = S.hotelStay;
    if (!hs) return false;
    var m = ((S.minute % 1440) + 1440) % 1440;
    if (S.day > hs.day0 + 1) return true;
    if (S.day === hs.day0 + 1 && m >= 720) return true;
    return false;
  }
  function hotelRoomAct(a) {
    var hs = S.hotelStay;
    if (!hs) { ui.view = "location"; save(); return; }
    var id = hs.npc, npc = D.npcs[id], cfg = hotelCfg(id) || {};
    if (a === "leaveRoom" || hotelRoomOverdue()) { checkoutHotel(); return; }
    function roomText(arr) { return Array.isArray(arr) ? arr[ri(0, arr.length - 1)] : (arr || ""); }
    if (a === "bath") {
      advance(1, { noDecay: true, noPressure: true });
      S.stats.清洁 = clamp(S.stats.清洁 + 55, 0, 100);
      S.stats.压力 = clamp(S.stats.压力 - 10, 0, 100);
      ui.roomLine = "（浴室很大，热水很足。你们轮流把一天的疲惫冲掉了。" + npc.name + "的头发湿着，看起来比平时年轻。）清洁+ 压力-。";
      addFav(id, 1);
      save(); return;
    }
    if (a === "dress") {
      advance(0.5, { noDecay: true, noPressure: true });
      S.stats.压力 = clamp(S.stats.压力 - 4, 0, 100);
      ui.roomLine = "（你换了一身干净衣服。" + npc.name + "上下打量了你一遍，别过脸轻咳了一声：「……好看。」）压力-。";
      addFav(id, 1);
      save(); return;
    }
    if (a === "chat") {
      advance(1);
      S.stats.压力 = clamp(S.stats.压力 - 6, 0, 100);
      ui.roomLine = roomText(cfg.room) || "你们窝在沙发里有一搭没一搭地聊，窗外一直是海。压力-。";
      addFav(id, 2);
      growSkill("嘴皮", 0.08);
      save(); return;
    }
    if (a === "idle") {
      advance(1);
      ui.roomLine = roomText(cfg.room) || "你们各自待了一会儿，偶尔说一句话。这样的安静，比什么都贵。压力-。";
      S.stats.压力 = clamp(S.stats.压力 - 4, 0, 100);
      save(); return;
    }
    if (a === "sleep") {
      if (hs.slept) { ui.roomLine = "（天已经亮了。" + npc.name + "说：再赖床，前台就要来敲门了。）"; save(); return; }
      hs.slept = true;
      S.restCount = 0;   // 酒店的大床：完整恢复
      log("灯灭了。海在窗外一遍遍地涨。\n——夜里的事，属于你们自己。" + (cfg.night ? "\n" + cfg.night : ""));
      forceSleep();
      S.stats.体力 = clamp(S.stats.体力 + 20, 0, 100);
      S.stats.压力 = clamp(S.stats.压力 - 25, 0, 100);
      addFav(id, 4);
      ui.roomLine = (cfg.morning ? "（翌晨）" + cfg.morning : "（翌晨）你醒来时，阳光落在枕头之间。体力充沛，压力消散。") + "\n（在中午十二点退房之前，房间还是你们的。）";
      save(); return;
    }
    save();
  }
  function checkoutHotel() {
    var hs = S.hotelStay;
    if (!hs) { ui.view = "location"; save(); return; }
    var id = hs.npc, npc = D.npcs[id], cfg = hotelCfg(id) || {};
    var pr = npc.gender === "女" ? "她" : "他";
    // —— 房费差分 ——
    var payLine;
    if (cfg.pay === "aa") {
      if (S.money >= 75) {
        moneySafe(S.money - 75);
        payLine = "结账时" + npc.name + "按住了你的手，掏出自己的那份：" + (cfg.payNote || "「说好的，一人一半。」") + "\n（你付了 ¥75，" + pr + "付了 ¥75。）";
      } else {
        payLine = "你的钱不够自己那一半。" + npc.name + "看了一眼账单，把整单都结了，只说：「下次一起补上。」\n（" + pr + "全付了 ¥150。）";
      }
    } else {
      payLine = npc.name + "把账结了：" + (cfg.payNote || "「这种地方，本就该我付。」") + "\n（你分文未出。）";
    }
    log(payLine);
    // —— 离开差分 ——
    var wk = todayWeekday();
    var schoolDay = (wk >= 1 && wk <= 5);
    var mode = schoolDay ? (cfg.schoolDay || "goodbye") : (cfg.holiday || "goodbye");
    var weekendTxt = !schoolDay && cfg.weekend;
    S.hotelStay = null;   // 行程恢复
    if (mode === "car" || mode === "moto") {
      var toLoc = schoolDay ? "school" : "home";
      S.loc = toLoc;
      var line = (weekendTxt ? weekendTxt : (mode === "car" ? cfg.exitCar : cfg.exitMoto)) || (npc.name + "送你到了" + (toLoc === "school" ? "校门口" : "家楼下") + "。");
      log(line + "\n（" + (toLoc === "school" ? "你到了学校，新的一天开始了。" : "你到了家。") + "）");
      addFav(id, 1);
    } else if (mode === "taxi" && schoolDay) {
      S.loc = "school";
      if (S.money >= 20) moneySafe(S.money - 20);
      log((cfg.exitTaxi || ("你们打了辆车，" + npc.name + "和你一起去学校。")) + "\n（车费 ¥20，你到了学校。）");
      addFav(id, 1);
    } else {
      log((weekendTxt || cfg.exitGoodbye || ("你们在酒店门口道别。" + npc.name + "说：「路上小心。」")) + "\n（你们在酒店门口分别了。）");
      addFav(id, 1);
    }
    ui.view = "location";
    ui.roomLine = null;
    maybeRandomEvent();
    save();
  }

  /* —— 礼物：可送清单（背包里的 gift 道具 + 剧情拾取物）—— */
  function giftSelectable() {
    var out = [];
    for (var i = 0; i < S.inventory.length; i++) {
      var it = S.inventory[i];
      if (it.gift) out.push(it);
    }
    return out;
  }
  // 该礼物是否为该 NPC 的喜好
  function isLikedGift(id, giftId) {
    var arr = (D.likeGifts && D.likeGifts[id]) || [];
    if (arr.indexOf(giftId) >= 0) return true;
    if ((D.universalLike || []).indexOf(giftId) >= 0) return true;
    return false;
  }
  // 送礼物（带选择）：giftId 必须在背包里
  function giveGift(id, giftId) {
    if (!isRomanceable(id) && !D.npcs[id]) return;
    var idx = -1;
    for (var i = 0; i < S.inventory.length; i++) { if (S.inventory[i].gift && S.inventory[i].id === giftId) { idx = i; break; } }
    if (idx < 0) { ui.npcLine = "你身上没有这件礼物。"; save(); return; }
    var it = S.inventory[idx];
    var npc = D.npcs[id];
    var liked = isLikedGift(id, giftId);
    var tier = (D.giftTier ? D.giftTier(it.price || 30) : 2);
    var base = (D.giftBaseFav && D.giftBaseFav[tier]) || 5;
    var gain = liked ? base * ((D.giftLikeMul) || 2) : base;
    // 恋人状态下送礼物额外亲昵一点
    if (isLover(id)) gain = Math.round(gain * 1.15);
    advance(0.5);
    addFav(id, gain);
    S.inventory.splice(idx, 1);
    if (!S.gifts[id]) S.gifts[id] = {};
    S.gifts[id][giftId] = (S.gifts[id][giftId] || 0) + 1;

    var react = pickGiftReact(npc, fav(id));
    // 命中喜好 → 专属“眼前一亮”的补充文本
    var likedLine = "";
    if (liked) {
      likedLine = "\n（" + likeGiftLine(id, it.name) + "）";
    }
    // 送对了心意（喜好礼物）且已成为恋人/可表白 → 追加一段"收进心里"的专属反应
    var heartLine = "";
    if (liked && D.giftHeart && D.giftHeart[id]) {
      heartLine = "\n（" + D.giftHeart[id] + "）";
    }
    var gpr = npc.gender === "女" ? "她" : "他";
    var giftLine = "你把「" + it.name + "」送给了" + npc.name + "。" + (liked ? "（正合" + gpr + "的心意）" : "") + "\n" + npc.name + "：" + react + likedLine + heartLine + "\n【好感 +" + gain + (liked ? " · 喜好双倍" : "") + "】";
    ui.npcLine = giftLine;
    log("（送礼）" + giftLine, "npc");
    checkGiftOutfits(id);
    ui.view = "npc";
    save();
  }
  // 命中喜好时的专属反应句
  function likeGiftLine(id, giftName) {
    var map = {
      kerui: "他盯着「" + giftName + "」看了两秒。「……你怎么知道。」他很少露出这种表情。",
      zhou: "她接过去，指尖停了一下：「这个牌子……我年轻时也喜欢。」她低头笑了笑，是那种真的笑。",
      moer: "「嘿！」他眼睛一下就亮了，「这个我一直想要！」他攥在手里，翻来覆去地看。",
      lu: "他愣了一下：「你记得。」上次他只是在路过时多看了两眼。",
      kelun: "他没说什么，只是把东西收进了内侧口袋，那个离心脏最近的位置。",
      sunzhi: "她捧着「" + giftName + "」，脸一点点红了：「你、你怎么知道我想要这个……」",
      chair: "她看清是什么之后，睫毛颤了颤：「你观察得真细。」她别过脸去，嘴角没压住。",
      gudong: "「你居然还记得。」他把东西攥紧了，眼眶有点红，又赶紧笑：「我这人真是……」",
      baiyeyue: "他挑了挑眉，那点懒散没了：「你送我这个，是认真的？」他把东西收好，很郑重。",
      xiaodie: "她捧着礼物，眼睛弯起来，笑着笑着，忽然安静了：「……第一次有人送我这个。」"
    };
    var lpr = ((D.npcs[id] || {}).gender === "女") ? "她" : "他";
    return map[id] || ("（" + lpr + "显然很喜欢这件东西。）");
  }

  /* —— 表白 —— */
  function confess(opts) {
    var id = ui.npc, npc = D.npcs[id];
    var rm = D.romance && D.romance[id];
    if (!npc || !rm) { ui.npcLine = "（你们之间，还不是那种关系。）"; ui.view = "npc"; save(); return; }
    var c = D.confess[id] || {};
    if (isLover(id)) { ui.npcLine = c.already || (npc.name + "：" + "又说一遍？"); ui.view = "npc"; save(); return; }
    advance(1);
    S.confessTried[id] = true;
    var ok = canConfess(id) && !(opts && opts.forceNo);
    var text;
    if (ok) {
      S.lovers.push(id);
      if (ui.npcLine === undefined) ui.npcLine = "";
      S.courting[id] = true;
      delete S.flags["can_confess_" + id];
      text = "（表白）" + (c.ask || "") + "\n\n" + npc.name + "：" + (c.yes || "……好。");
      log("【表白成功】你与" + npc.name + "成为了恋人。" + (loverCount() > 1 ? "（你现在有 " + loverCount() + " 位恋人）" : ""), "npc");
    } else {
      text = "（表白）" + (c.ask || "") + "\n\n" + npc.name + "：" + (c.no || "……现在还不到时候。");
      log("【表白未果】" + npc.name + "没有答应。", "npc");
    }
    ui.event = { type: "confess", npc: id, text: text, ok: ok, voice: (S.lovers.indexOf(id) >= 0 ? (c.voice || "") : "") };
    if (ui.view !== "event") ui.eventFrom = ui.view;
    ui.view = "event";
    save();
  }
  // 与恋人分手（允许玩家选择结束某段关系）
  function breakUp(id) {
    var idx = S.lovers.indexOf(id);
    if (idx < 0) return;
    S.lovers.splice(idx, 1);
    delete S.courting[id];
    var npc = D.npcs[id];
    log("你与" + npc.name + "分开了。有些话，说出口就收不回了。", "npc");
    save();
  }

  /* —— 约会 —— */
  // 可约的地点：该 NPC 偏好的约会地点（且当前开放）
  function dateSpotList(id) {
    var rm = D.romance && D.romance[id];
    if (!rm) return [];
    var out = [], seen = {};
    // 1) 该 NPC 的偏好地点优先
    var pref = (rm.dateLike || []).concat(rm.dateLike2 || []);
    for (var i = 0; i < pref.length; i++) {
      var key = pref[i], sp = D.dateSpots[key];
      if (!sp || seen[key]) continue;
      seen[key] = 1;
      out.push({ loc: key, name: sp.name, hours: sp.hours, need: sp.need, open: (fav(id) >= sp.need), like: true });
    }
    // 2) 其余通用约会地点（只要到了门槛也能约，给玩家更多选择）
    for (var k in D.dateSpots) {
      var sp2 = D.dateSpots[k];
      if (!sp2 || seen[k]) continue;
      seen[k] = 1;
      if (fav(id) >= (sp2.need || 0)) {
        out.push({ loc: k, name: sp2.name, hours: sp2.hours, need: sp2.need, open: true, like: false });
      }
    }
    return out;
  }
  function canDate(id) {
    if (!isRomanceable(id)) return false;
    if (S.lastDateDay === S.day) return false;   // 一天只能约一次
    var list = dateSpotList(id);
    for (var i = 0; i < list.length; i++) if (list[i].open) return true;
    return false;
  }
  // 发起约会
  function goDate(id, locKey) {
    var rm = D.romance && D.romance[id], sp = D.dateSpots[locKey], npc = D.npcs[id];
    if (!rm || !sp || !npc) { ui.view = "npc"; return; }
    if (fav(id) < sp.need) { ui.npcLine = npc.name + "：" + "（" + (rm.call[0] || "") + "）" + "现在还不行。再熟一些吧。"; ui.view = "npc"; save(); return; }
    if (S.lastDateDay === S.day) { ui.npcLine = "今天已经约过一次了。明天再说吧。"; ui.view = "npc"; save(); return; }
    // 约会要花时间；若地点在当前城市可达，直接演出（不做地图强制）
    advance(sp.hours);
    S.lastDateDay = S.day;
    S.dates.push({ npc: id, loc: locKey, day: S.day });
    S.dateCount[id] = (S.dateCount[id] || 0) + 1;
    addFav(id, 10);
    /* 约会也是降黑化的路。两个人待了一下午，他心里的那根弦松一点。 */
    addDark(id, -(((D.dark || {}).drop || {}).date || 8));
    // 随机抽一段差分文本（按好感挑最高可用的）
    var scenes = sp.scenes, best = null;
    for (var i = 0; i < scenes.length; i++) {
      if (scenes[i].min <= fav(id)) best = scenes[i];
    }
    if (!best) best = scenes[0];
    var pr = npc.gender === "女" ? "她" : "他";
    var body = (sp.open + "\n\n" + (best.text || "")).replace(/\{npc\}/g, npc.name).replace(/\{name\}/g, npc.name).replace(/他\/她/g, pr);
    // 夏季/雨天微调
    if (seasonOf(S.day) === "夏") body += "\n\n（天热，你们买了冰的东西。" + pr + "替你擦掉了额角的汗，动作很自然。）";
    if ((S.weather || "").indexOf("雨") >= 0) body += "\n\n（下雨了。你们挤在一把伞下，肩膀贴着肩膀。伞有点小，{name}把伞往你这边偏了一整路。）".replace(/\{name\}/g, npc.name);
    if (isLover(id)) {
      var ld = D.loverDaily[id] || [];
      if (ld.length) body += "\n\n（" + ld[Math.floor(Math.random() * ld.length)] + "）";
    } else if (canConfess(id)) {
      body += "\n\n（分别的时候，" + npc.name + "站了很久。你们之间隔着一句谁都没说出口的话。）";
    }
    // 约会余韵：每次约会后追加一句回响，让约会不是刷好感的按钮
    if (D.dateAfterglow && D.dateAfterglow.length) {
      body += "\n\n" + pick(D.dateAfterglow).replace(/\{npc\}/g, npc.name);
    }
    ui.event = { type: "date", npc: id, loc: locKey, text: body };
    if (ui.view !== "event") ui.eventFrom = ui.view;
    ui.view = "event";
    save();
  }
  // 与恋人"陪一陪"
  function loverDailyAct() { if (custodyBlocked("恋人日常")) return;
    var id = ui.npc, npc = D.npcs[id];
    if (!isLover(id)) { ui.npcLine = "（你们还不是那种关系。）"; save(); return; }
    var ld = D.loverDaily[id] || [];
    if (!ld.length) { ui.npcLine = npc.name + "：" + "（陪你待了一会儿。）"; save(); return; }
    advance(1); addFav(id, 3);
    var t = ld[Math.floor(Math.random() * ld.length)];
    ui.npcLine = npc.name + "：" + t;
    log("（陪伴）" + ui.npcLine, "npc");
    // 多恋人时，偶尔触发擦肩/吃醋
    if (loverCount() > 1 && rnd() < 0.35) {
      var clpr = npc.gender === "女" ? "她" : "他";
      var clash = D.loverClash[Math.floor(Math.random() * D.loverClash.length)]
        .replace(/\{npc\}/g, npc.name).replace(/\{name\}/g, npc.name).replace(/他\/她/g, clpr);
      var tag = (D.loverClashTags && D.loverClashTags[id]) || "";
      ui.npcLine += "\n\n（今天有点不一样。）" + clash + (tag ? "\n（" + tag + "）" : "");
    }
    save();
  }
  /* ============================================================
     一起待会儿（data_together.js）
     ------------------------------------------------------------
     不是剧情，是相处。好感 ≥20 就能用，每次 1 小时。
     每档只出对应好感的那几条，看过的不再重复——所以是"你们一起做过的事"，
     做得越多，这段关系越像真的。
     ============================================================ */
  function togetherPool(id) {
    var list = (D.together && D.together[id]) || [];
    var f = fav(id);
    var seen = (S.togetherSeen && S.togetherSeen[id]) || {};
    return list.filter(function (x) {
      return f >= (x.at || 20) && !seen[x.t];
    });
  }

  function togetherLeft(id) {
    return togetherPool(id).length;
  }

  /* 能不能一起待会儿 */
  function canTogether(id) {
    if (!S.met[id]) return { ok: false, why: "你还不认识" + ((D.npcs[id] || {}).name || "") };
    var rule = D.togetherRule || { minFav: 20, hours: 1, favGain: 2 };
    if (fav(id) < rule.minFav) return { ok: false, why: "还不够熟（好感 " + rule.minFav + "）" };
    if (!togetherPool(id).length) return { ok: false, why: "能一起做的事都做过了" };
    return { ok: true };
  }

  function togetherAct(id) { if (custodyBlocked("一起待会儿")) return;
    id = id || ui.npc;
    var npc = D.npcs[id];
    if (!npc) return false;
    var chk = canTogether(id);
    if (!chk.ok) { ui.npcLine = "（" + chk.why + "）"; save(); return false; }
    if (blockedByState()) { save(); return false; }

    var rule = D.togetherRule || { hours: 1, favGain: 2 };
    advance(rule.hours || 1);

    var pool = togetherPool(id);
    var pick1 = pool[Math.floor(Math.random() * pool.length)];
    if (!S.togetherSeen) S.togetherSeen = {};
    if (!S.togetherSeen[id]) S.togetherSeen[id] = {};
    S.togetherSeen[id][pick1.t] = S.day;

    addFav(id, rule.favGain || 2);

    /* 以前这段文本挂在 NPC 页上（ui.togetherText），做一次就永久留在那儿，
       换个人打开还会看见上一个人的——串页。现在改成一页一次性的事件。 */
    log("（一起 · " + pick1.t + "）" + pick1.x, "npc");
    ui.eventFrom = "npc";
    ui.event = {
      type: "together", npc: id, title: pick1.t,
      text: pick1.x, left: togetherLeft(id)
    };
    ui.view = "event";
    save();
    return true;
  }

    // 恋爱总览（侧边栏/面板用）
  function romanceView() {
    var out = { lovers: [], courting: [], other: [] };
    for (var id in D.romance) {
      if (!S.met[id]) continue;
      var npc = D.npcs[id]; if (!npc) continue;
      var row = {
        id: id, name: npc.name, color: npc.color, kind: D.romance[id].kind,
        fav: fav(id), tier: favTier(id), threshold: D.romance[id].threshold,
        lover: isLover(id), courting: isCourting(id), canConfess: canConfess(id),
        dates: S.dateCount[id] || 0
      };
      if (row.lover) out.lovers.push(row);
      else if (row.canConfess) out.other.push(row);
      else out.other.push(row);
    }
    return out;
  }

  /* ---------------- 支线 ---------------- */
  // 支线节点文本：兼容 {text} 与 {t} 两种写法（data_school.js 里江雪等用的是 t）
  // 同时支持 variants / add —— 让同一个支线节点能按势力、好感、属性给不同版本
  function sqNodeText(node) {
    if (!node) return "";
    var base = node.text != null ? node.text : (node.t != null ? node.t : "");
    return diffText({ text: base, add: node.add, variants: node.variants }, "text");
  }
  /* 选项条件解析（保留旧名，内部走统一的 checkReq）。
     支持：技能 / 钱 / flag / clue / met / fav / rep / heat / decency /
           culture / stat / time / style / item / rank
     返回 { ok, why } —— why 用来告诉玩家"为什么选不了"，而不是静默失败。 */
  function sqReqCheck(req) {
    return checkReq(req);
  }
  // 当前节点可见的选项（过滤掉条件不满足的），保留原始下标用于 choose
  function sqVisibleChoices(node) {
    if (!node || !node.choices) return [];
    var out = [];
    node.choices.forEach(function (c, i) {
      var r = sqReqCheck(c.req);
      out.push({ idx: i, t: c.t, ok: r.ok, why: r.why });
    });
    return out;
  }
  function startSidequest(sq) {
    if (!sq) return;
    if (S.quests[sq.name] && S.quests[sq.name].done) { log("（「" + sq.name + "」已经走完了。）"); save(); return; }
    if (!S.quests[sq.name]) S.quests[sq.name] = { stage: 0, done: false, lastDay: S.day, branch: [] };
    advance(1);
    log("【支线开启】" + sq.name + "：" + sq.intro);
    save();
  }
  /* 推进支线。
     重要修复：
       1) 只有真正"走了一段"才 ++stage（此前进度不足/未选选项时 UI 仍显示下一节，看着像错乱）；
       2) 节点文本读取兼容 text / t；
       3) 带选项的节点把可见选项一起塞进事件，条件不满足的选项会被标灰而不是消失。 */
  function continueSidequest(sq) {
    if (!sq) return false;
    ui.sqLine = null;
    var prog = S.quests[sq.name];
    if (!prog || prog.done) { log("（「" + sq.name + "」已经走完了。）"); save(); return false; }
    var node = sq.nodes[prog.stage];
    if (!node) { prog.done = true; save(); return false; }
    var wait = node.wait ? node.wait[0] : 2;
    var gap = S.day - (prog.lastDay || 0);
    if (gap < wait) {
      log("（" + sq.name + "）时候还没到。再过 " + (wait - gap) + " 天，也许会有新的进展。", "time");
      save(); return false;
    }
    advance(2);
    if (node.choices && node.choices.length) {
      ui.sqLine = sqNodeText(node);
      ui.event = { type: "sqchoice", sq: sq, node: node, prog: prog, npc: ui.npc, opts: sqVisibleChoices(node) };
    if (ui.view !== "event") ui.eventFrom = ui.view;
      ui.view = "event";
      save(); return true;
    }
    ui.sqLine = sqNodeText(node);
    log("（" + sq.name + "）" + ui.sqLine + (node.reward ? "\n奖励：" + node.reward : ""));
    if (node.reward && node.reward.indexOf("主线线索") >= 0) addMainClue(node.reward);
    if (node.fx) applyFX(node.fx);
    if (ui.npc) { plotFav(ui.npc, 4, true); checkGiftOutfits(ui.npc); }
    prog.stage++; prog.lastDay = S.day;
    if (prog.stage >= sq.nodes.length) {
      prog.done = true;
      var epi = "";
      if (D.epilogues && D.epilogues[sq.name] && !S.seenEpilogue[sq.name]) { S.seenEpilogue[sq.name] = true; epi = "\n（尾声）" + D.epilogues[sq.name]; }
      ui.sqLine += epi;
      log("【支线完成】" + sq.name + " 告一段落。");
      if (ui.npc) plotFav(ui.npc, 8, true);
      playEpilogue(sq.name);
    } else {
      log("（下一段：「" + sq.name + "」推进到 " + (prog.stage + 1) + "/" + sq.nodes.length + "，过些日子再来。）", "time");
    }
    save(); return true;
  }

  /* ---------------- 主线 ---------------- */
    function viewMemories() {
      advance(1);
      var ms = D.mainStory.home_clues;
      /* 窗台那碗水：母亲说那是海，每天要换。她走了以后，没人换了。 */
      var h = "你走到窗台前，那碗水还在。已经不太清了。\n\n你打开父母的旧物盒。\n\n";
    for (var i = 0; i < ms.length; i++) { if (S.main.homeFound[ms[i].id]) h += "✔ " + ms[i].name + "\n"; }
    h += "\n（你已找到的线索会记录在这里。去“翻找锁着的房间”揭开更多。）";
    log(h);
    save();
  }
  function searchLockedRoom() {
    advance(2);
    var ms = D.mainStory.home_clues;
    var next = null;
    for (var i = 0; i < ms.length; i++) { if (!S.main.homeFound[ms[i].id]) { next = ms[i]; break; } }
    if (!next) {
      if (S.main.stage < 4) {
        log("锁着的房间你已经翻遍了。你坐下来，把找到的东西在桌上排开，试图把它们连成一条线……\n【你可以选择“整理思路”，推进对父母下落的追查。】");
      } else {
        log("你又看了一眼那面照片墙。真相你大致拼出了轮廓，剩下的，是你要做的选择。");
      }
      save(); return;
    }
    S.main.homeFound[next.id] = true;
    addMainClue("发现「" + next.name + "」");
    log("【家中线索】" + next.text + "\n\n" + next.reward);
    var found = 0;
    for (var j = 0; j < ms.length; j++) { if (S.main.homeFound[ms[j].id]) found++; }
    if (found >= 3 && S.main.stage === 0) {
      log("（提示：你已找到家中所有线索。回“家”选择“整理思路”可推进主线阶段。）");
    }
    save();
  }
  function addMainClue(text) { if (S.mainClues.indexOf(text) < 0) { S.mainClues.push(text); log("【主线线索】" + text); plantForeshadows(); payForeshadows(); } }

  // 播放当前幕的分幕剧情（旁白 + 氛围 + 已解锁节拍）
  /* 剧情文本差分：同一段文字，按玩家的势力/好感/属性/穿搭给不同版本。
       variants: [{ when, text }] —— 从上往下取第一个满足的，替换基础文本
       add:      [{ when, text }] —— 满足条件的追加在末尾（可多条）
     没有 conditions 时原样返回，旧数据完全兼容。 */
  function diffText(o, baseKey) {
    if (!o) return "";
    var out = o[baseKey || "text"] || "";
    var i;
    if (o.variants && o.variants.length) {
      for (i = 0; i < o.variants.length; i++) {
        var v = o.variants[i];
        if (!v.when || checkReq(v.when).ok) { out = v.text || out; break; }
      }
    }
    if (o.add && o.add.length) {
      for (i = 0; i < o.add.length; i++) {
        var a = o.add[i];
        // 无 when 视为"无条件追加"——用来给旧文本补细节，不必重写整段
        if (!a.when || checkReq(a.when).ok) out += "\n" + a.text;
      }
    }
    return out;
  }

  function playArc(stage) {
    var arc = D.mainStory.arcs && D.mainStory.arcs[D.mainStory.stages[stage]];
    if (!arc) return;
    var txt = "【" + arc.title + "】\n" + diffText(arc, "narration");
    log(txt);
    if (arc.pressure) log("（城市侧写）" + diffText(arc, "pressure"));
    // 主线推进时，凡是这一幕牵涉到的人，都在跟着你一起往前走
    if (arc.fav) { for (var afk in arc.fav) plotFav(afk, arc.fav[afk], true); }
    if (arc.npcs && arc.npcs.length) {
      for (var ai = 0; ai < arc.npcs.length; ai++) plotFav(arc.npcs[ai], 4, true);
    }
    // 幕间插曲：为这一幕添一笔众生相，让世界有厚度
    var interKey = D.mainStory.stages[stage];
    if (D.interludes && D.interludes[interKey] && D.interludes[interKey].length) {
      log("（插曲）" + pick(D.interludes[interKey]), "scene");
    }
    // 节拍按已收集线索数量逐个浮现
    if (arc.beats) {
      for (var i = 0; i < arc.beats.length; i++) {
        var b = arc.beats[i];
        var key = stage + "_" + i;
        if (!S.main.beatSeen[key] && S.mainClues.length >= b.at + 1) {
          S.main.beatSeen[key] = true;
          log("（新进展）" + diffText(b, "text"));
        }
      }
    }
    // 进入新一幕，回收此前埋下的伏笔
    payForeshadows();
    // 你在打听旧事 —— 这种事会顺着圈子往上走
    try { if (stage >= 2) relayPublish("rl_dig_ledger"); } catch (e) {}
  }

  function thinkMain() {
    if (S.main.stage >= 4) { openEndingChoice(); return; }
    if (S.day - S.main.lastStageDay < 2) { log("（你刚想过这件事，再沉淀几天吧。）"); return; }
    // 每幕所需线索数递增
    var need = [0, 2, 3, 4, 5][S.main.stage + 1] || 2;
    if (S.mainClues.length < need) {
      log("（你手里的线索还不够——已有" + S.mainClues.length + "条，需" + need + "条才能推进。多去探查、多结识人吧。）");
      return;
    }
    var prevStage = S.main.stage;
    var prevArc = D.mainStory.arcs && D.mainStory.arcs[D.mainStory.stages[prevStage]];
    // 进入新幕前，若上一幕有抉择且未做过，先弹出抉择
    if (prevArc && prevArc.fork && !S.main.arcSeen["fork_" + prevStage]) {
      S.main.arcSeen["fork_" + prevStage] = true;
      ui.event = { type: "fork", arc: prevArc, stage: prevStage };
    if (ui.view !== "event") ui.eventFrom = ui.view;
      ui.view = "event";
      return;
    }
    S.main.stage++;
    S.main.lastStageDay = S.day;
    var sn = D.mainStory.stages;
    // 优先使用深化包的旁白；否则回落原 stage_intro
    var arc = D.mainStory.arcs && D.mainStory.arcs[sn[S.main.stage]];
    if (arc) playArc(S.main.stage);
    else log("【主线 · " + sn[S.main.stage] + "】\n" + D.mainStory.stage_intro[sn[S.main.stage]]);
    if (S.main.stage === 4) log("（你已抵达彼岸。现在，你可以做出选择：追查 / 等待 / 放下 / 离开。）");
    save();
  }
  function openEndingChoice() { ui.event = { type: "ending" }; ui.view = "event"; }

  /* ---------------- 打工 ---------------- */
  function work(jobId) {
    if (jobId === "back") { ui.view = "location"; save(); return; }
    var j = null;
    for (var i = 0; i < D.jobs.length; i++) { if (D.jobs[i].id === jobId) { j = D.jobs[i]; break; } }
    if (!j) { ui.view = "location"; return; }
    if (S.stats.体力 < 20) { log("体力太低，今天干不动了。"); save(); return; }
    if (j.req) { for (var k in j.req) { if (S.skills[k] < j.req[k]) { log("（" + j.name + "）要求" + k + "≥" + j.req[k] + "，你还不够格。"); save(); return; } } }
    if (j.styleReq && j.styleReq.indexOf(S.style) < 0) { log("（" + j.name + "）你的穿搭不符合要求（需" + j.styleReq.join("/") + "）。"); save(); return; }
    /* 营业时间：活是有作息的地方给的，不是自动售货机 */
    var _h = hourOf(S.minute);
    var _op = j.open;
    if (_op) {
      var _open = (_op[0] <= _op[1])
        ? (_h >= _op[0] && _h < _op[1])
        : (_h >= _op[0] || _h < _op[1]);
      if (!_open) { log("（" + j.name + "）" + (j.shut || "这个点没开门。")); save(); return; }
    }
    var hours = j.hours || j.ap || 3;
    advance(hours);
    var pay = j.pay + ri(-10, 15);
    // 属性联动：越熟练越值钱——主技能加成吃六成权重（满级 ×1.36）
    pay = Math.round(pay * (1 + (skillFactor(j.skills[0]) - 1) * 0.6));
    // 危险溢价：黑工同样时间来得快得多（×1.4），代价是通缉度与名声
    if (j.type === "黑") pay = Math.round(pay * 1.4);
    // 势力抽成：在谁的地盘挣钱，就分谁一口（关系够好抽得轻）
    var cut = 0, cutRule = (D.econRules && D.econRules.cut) || {};
    if (cutRule[j.loc]) {
      var cRate = cutRule[j.loc].rate;
      if (typeof repOf === "function" && repOf(cutRule[j.loc].faction) >= 50) cRate *= 0.5;
      cut = Math.round(pay * cRate);
      pay = Math.max(0, pay - cut);
    }
    // 主角打工按次结钱：干一次拿一次（周结/月结是 NPC 钱包的逻辑，与主角无关）
    moneySafe(S.money + pay);
    /* 社会福利：低保只认「没有稳定收入」。这里记下本月打工挣了多少，
       超过 welfareRule.basicWorkCap 就停发（或被举报）。 */
    try { ensureWelfare(); S.welfare.workIncomeMonth += pay; } catch (e) {}
    /* 头衔埋点：在码头卸货算一次装卸；给北境相关的活干三次算「为北境办事」 */
    try {
      ensureTitles();
      var _jid = S.loc + "|" + (j.id || "") + "|" + (j.name || "");
      if (S.loc === "dock" || S.loc === "warehouse" || /码头|卸货|搬运/.test(j.name || "")) S.titles.counts.loading = (S.titles.counts.loading || 0) + 1;
      if (j.type === "黑" && (S.loc === "blackmarket" || /北境|北岸/.test(j.name || ""))) S.titles.counts.northJob = (S.titles.counts.northJob || 0) + 1;
    } catch (e) {}
    // 灰钱取消后，黑活的代价改为「体面 + 通缉」双降：
    // 白工不加体面（那是本分），黑工明确扣体面——这是灰色路线真正的价格
    if (j.type === "黑") { addHeat(2); addDecency(-4); }
    else if (j.type === "灰") { addHeat(1); addDecency(-2); }
    S.stats.压力 = clamp(S.stats.压力 + 6, 0, 100);
    growSkill(j.skills[0], 0.3);
    if (j.skills[1]) growSkill(j.skills[1], 0.15);
    log("你在「" + j.name + "」干了 " + hours + " 小时，拿到¥" + pay +
      (cut ? "（" + (D.factions[cutRule[j.loc].faction] || {}).short + "抽走 ¥" + cut + "）" : "") +
      "。" + j.skills[0] + "经验+。现在 " + fmtTime(S.minute) + "。");
    if (j.type === "黑" && rnd() < 0.25) addHeat(1);   // 黑工做得勤，风声也会紧
    // 黑活/灰活会被圈子看见：传出去，可能传到白叔耳朵里
    try { if (j.type === "黑") relayPublish(S.loc === "dock" ? "rl_carry_dock" : "rl_blackmarket_fight"); } catch (e) {}
    if (rnd() < 0.25 && ui.view !== "event") maybeRandomEvent();
    save();
  }

  /* ---------------- 地图 ---------------- */
  function go(locId) {
    /* ⚠️ 上一次被拦时留下的提示必须先清掉。
       不清的话，出狱以后走到哪儿都挂着一句「你出不去。」——
       玩家会以为还在被关着。 */
    ui.moveLine = null;
    /* 人身自由被限制时，换地点这件事本身就不成立 */
    var _lk = (typeof freedomLock === "function") ? freedomLock() : null;
    if (_lk) {
      ui.moveLine = _lk.text;
      if (_lk.kind === "captivity") ui.view = "captivity";
      else if (_lk.kind === "inst") ui.view = "inst";
      else if (_lk.kind === "deco") ui.view = "deco";
      save(); return;
    }
    /* 没门路的地方：别让人站在门口才发现进不去 */
    if (!locOpen(locId) && locId !== S.loc) {
      log("（那扇门不是给你开的。你连里面是谁都不知道。）");
      save();
      return;
    }
    S.loc = locId; ui.view = "location";
    try { decoFogAche(); } catch (e) {}
    /* 这些是「刚刚发生的一件事」的反馈，只属于当时那个地方。
       换地方不清，就会出现「我人在码头，还挂着商场店主那句话」。 */
    ui.shopLine = null;
    ui.wearLine = null;
    ui.roomLine = null;
    ui.sqLine = null;
    ui.npcLine = null;
    ui.lastLine = null;
    ui.homeLine = null;
    ui.homeClashText = null;
    ui.homeText = null;
    ui.homeKind = null;
    ui.visitText = null;
    ui.visitNpc = null;
    ui.visitClash = null;
    if (D.locations[locId]) ui.district = D.locations[locId].district;
    /* 走过的地方，见过的人记一笔。
       以前只有「主动搭话」才算认识，人物关系里永远只有几个人——
       可玩家明明在街上见过他们。现在见过就进列表，标「未交谈」。 */
    try {
      if (!S.seen) S.seen = {};
      hereRoster().forEach(function (r) { if (r && r.id && !S.seen[r.id]) S.seen[r.id] = { day: S.day }; });
    } catch (e) {}
    /* 教堂有自己的整页（避难/仪式/主持/忏悔/立场），进去就直接切过去，
       免得玩家先看到一串普通动作、再点一次才进去。 */
    if (locId === "church") { try { churchEnter(); } catch (err) {} ui.view = "church"; ui.churchTab = "main"; }
    log("你来到「" + D.locations[locId].name + "」。" + fmtTime(S.minute) + "。");
    // 进场偶遇：在场有认识的人 → 触发一段偶遇对话（按首见/之后 × 好感差分）
    if (rnd() < 0.62 && tryEncounterOnEnter()) { return; }
    // 两人同时在场且彼此有旧账/立场相左时，偶发一段当面的暗流（草灰蛇线）
    var present = hereNPCs();
    if (present.length >= 2 && rnd() < 0.5) {
      var scn = pickScene(present);
      if (scn) {
        log("（同场戏 · " + scn.title + "）" + diffText(scn, "text"), "scene");
      } else if (rnd() < 0.6) {
        var cl = pickClash(present);
        if (cl) log("（暗流）" + cl.a + "与" + cl.b + "：“" + cl.text + "”");
      }
    }
    if (rnd() < 0.35) tryChance();
    // 势力博弈：城里的事会自己找上门
    if (rnd() < 0.20 && typeof tryPolityEvent === "function" && tryPolityEvent()) { save(); return; }
    // 在场有未认识的人时，给一句提示（主角可上前认识）
    var strangers = hereStrangers();
    if (strangers.length) {
      var names = strangers.map(function (id) { return D.npcs[id].name; }).join("、");
      log("（你注意到这里还有面生的人：" + names + "。可以上前搭话。）", "hint");
    }
    /* 回到家：屋子里可能有点事（独处），也可能有人来过。
       这两件事不占事件页——就发生在家这一页上。 */
    if (locId === "home") {
      try { homeTick(); } catch (e) {}
      try { maybeVisit(); } catch (e) {}
    }
    /* 街头求助：帮或不帮，都会决定别人怎么叫你。 */
    try { if (tryStreetAsk()) { save(); return; } } catch (e) {}
    /* 领着救济的人，出门会遇到几件很小的事。不是事件，只是被看见。 */
    try { welfareLifeTick(); } catch (e) {}
    save();
    // 若有好感剧情排队（如偶遇/同场戏里好感增长），引出
    if (hasFavStory()) popFavStoryToEvent();
  }

  /* ---------------- 穿搭系统 ---------------- */
  // 衣物对象统一化：补齐 slot/name/style 等字段，保证从任何来源进来的衣服都能穿
  function normItem(it) {
    if (!it) return null;
    var o = {};
    for (var k in it) o[k] = it[k];
    o.slot = o.slot || "上装";
    o.name = o.name || "一件旧衣服";
    o.style = o.style || "休闲";
    o.warmth = Number(o.warmth || 0);
    o.breath = Number(o.breath || 0);
    o.charm = Number(o.charm || 0);
    if (!o.id) o.id = "it_" + Math.random().toString(36).slice(2, 8);
    return o;
  }
  /* 衣橱初始化：新档把初始那身旧衣服真正放进衣橱并穿上。
     此前 S.worn 是空的、S.outfit 只是名字字符串，于是「衣橱 → 换上」永远找不到东西穿。 */
  function ensureWardrobe() {
    if (!S.wardrobe) S.wardrobe = [];
    if (!S.worn) S.worn = {};
    var init = D.outfits && D.outfits.initial;
    if (init) {
      ["外套", "上装", "下装", "鞋", "配饰"].forEach(function (slot) {
        var name = init[slot];
        if (!name) return;
        var has = S.wardrobe.some(function (w) { return w.name === name && w.slot === slot; });
        if (!has) {
          var seed = (D.outfits.wardrobe_extra || []).filter(function (w) { return w.name === name; })[0];
          var item = seed ? normItem(seed) : normItem({ id: "init_" + slot, slot: slot, name: name, style: "休闲", warmth: slot === "外套" ? 2 : 1, breath: 2, charm: 0, desc: "穿了很多年，洗得发白，但还合身。" });
          item.initial = true;
          S.wardrobe.push(item);
        }
      });
    }
    // 旧存档：S.outfit 有名字但 S.worn 空 → 按名字回填
    if (!wornList().length && S.outfit) {
      ["外套", "上装", "下装", "鞋", "配饰"].forEach(function (slot) {
        var name = S.outfit[slot];
        if (!name) return;
        var w = S.wardrobe.filter(function (x) { return x.name === name; })[0];
        if (w) S.worn[slot] = w;
      });
    }
    recalcOutfit();
  }
  // 应用一件衣物到主角身上
  function applyOutfitItem(item) {
    item = normItem(item);
    if (!item) return;
    S.worn[item.slot] = item;
    S.outfit[item.slot] = item.name;
    recalcOutfit();
  }
  /* 重算保暖/透气/风格/魅力。
     设计：衣服的 charm 不再直接加到「魅力」属性上（那会让一件外套顶掉半年社交），
     而是换算成「打扮加成」S.dressBonus，好感获取时按比例折算、NPC 反应也据此差分。 */
  function recalcOutfit() {
    var slots = wearSlotList();
    var warmth = 0, breath = 0, charm = 0, styles = {};
    var cross = 0;
    for (var i = 0; i < slots.length; i++) {
      var it = S.worn[slots[i]];
      if (!it) continue;
      warmth += it.warmth || 0; breath += it.breath || 0; charm += it.charm || 0;
      if (it.style) styles[it.style] = (styles[it.style] || 0) + 1 + (it.charm || 0) * 0.5;
      /* 穿反了：男穿女装 / 女穿男装。中性（u）不算 */
      /* 只有「男穿明显女装」才算穿反。
         女生穿男装其实看不出来——除非是燕尾服那种，但那也只是「好看」，不是「不对」。
         所以这里只判一个方向。 */
      var _f = it.fit || "u";
      if (S.gender === "男" && _f === "f" && (it.ob || 0) === 1) cross++;
    }
    S.crossScore = cross;
    S.cross = cross >= 1;
    S.crossDir = (S.gender === "男") ? "m2f" : "f2m";
    var best = "休闲", bestV = -1;
    for (var s in styles) { if (styles[s] > bestV) { bestV = styles[s]; best = s; } }
    S.warmth = warmth; S.breath = breath; S.style = best;
    S.dressCharm = charm;
    // 打扮加成：0 ~ 1.5 的系数，用于好感与 NPC 反应
    S.dressBonus = Math.round(Math.min(1.5, charm / 8) * 100) / 100;
    S.dressBonus = S.dressBonus || 0;
    if (!S.outfit) S.outfit = {};
    for (var j = 0; j < slots.length; j++) {
      S.outfit[slots[j]] = S.worn[slots[j]] ? S.worn[slots[j]].name : null;
    }
  }
  // 当前穿着描述（供 NPC 反应与 UI 展示）
  /* 槽位总表：优先读数据里的 D.wearSlots（12 个），没有就退回老的 5 个 */
  function wearSlotList() {
    return (D.wearSlots && D.wearSlots.length) ? D.wearSlots : ["上装", "下装", "外套", "鞋", "配饰"];
  }
  function wornList() {
    var slots = wearSlotList(), out = [];
    for (var i = 0; i < slots.length; i++) { var it = S.worn[slots[i]]; if (it) out.push(it); }
    return out;
  }
  function hasWorn(id) { for (var s in S.worn) { if (S.worn[s] && S.worn[s].id === id) return true; } return false; }
  // 风格标签（供 UI）
  function styleLabel(st) { return (D.styleLabel && D.styleLabel[st]) || (D.styleLabel && D.styleLabel["休闲"]) || ""; }

  // 商店：购买
  function buyItem(id) {
    var item = null, list = D.shop || [];
    for (var i = 0; i < list.length; i++) { if (list[i].id === id) { item = list[i]; break; } }
    if (!item) { log("（店里没有这件东西。）"); save(); return; }
    if (item.loc !== S.loc) { log("（这件东西不在你此刻的地方卖。）"); save(); return; }
    if ((S.wardrobe || []).some(function (w) { return w.id === item.id; })) { log("（这件你已经有了一件。）"); save(); return; }
    // 区域物价：同一条街的东西，价钱不一样
    var price = (typeof priceOf === "function") ? priceOf(item.price, S.loc, "cloth") : item.price;
    if (S.money < price) { log("（你摸了摸口袋——钱不够。这件要 ¥" + price + "。）"); save(); return; }
    S.money -= price;
    var copy = normItem({ id: item.id, slot: item.slot, name: item.name, style: item.style, warmth: item.warmth, breath: item.breath, charm: item.charm, desc: item.desc });
    S.wardrobe.push(copy);
    log("你买下了「" + item.name + "」（-¥" + price + "）。" + item.desc + "\n（已放进衣橱，随时可以换。）");
    ui.shopBuy = item.id;
    ui.shopLine = "（店主替你把它叠好，装进纸袋）「穿出来给人看看。」";
    save();
  }
  // 穿上衣橱里的某件
  function wearItem(id) {
    ensureWardrobe();
    var item = null;
    for (var i = 0; i < S.wardrobe.length; i++) { if (S.wardrobe[i].id === id) { item = S.wardrobe[i]; break; } }
    if (!item) { log("（你没有这件衣服。）"); save(); return; }
    applyOutfitItem(item);
    log("你换上了「" + item.name + "」。整体风格：" + styleLabel(S.style) + "。");
    ui.wearLine = "（你对着镜子把衣服拉平。镜子里的人有点陌生；" + styleLabel(S.style) + "。）";
    if (S.cross) {
      ui.wearLine += (S.gender === "男")
        ? "\n（这件是女装。你看了很久，还是把它穿出去了。）"
        : "\n（这件是男装。肩线宽了一点，但你穿得住。）";
    }
    save();
  }
  // 脱下某件
  function takeOff(slot) {
    ensureWardrobe();
    if (S.worn[slot]) {
      var nm = S.worn[slot].name;
      delete S.worn[slot];
      if (S.outfit) S.outfit[slot] = null;
      recalcOutfit();
      log("你脱下了" + nm + "。");
    }
    save();
  }

  // 购买礼物（心意小物）：走同一套钱与库存逻辑
  function buyGift(id) {
    var g = D.giftDef ? D.giftDef(id) : null;
    if (!g) { log("（没有这件礼物。）"); save(); return; }
    if (g.where && g.where.indexOf(S.loc) < 0) { log("（这里买不到「" + g.name + "」。）"); save(); return; }
    if (S.money < g.price) { log("（你翻了翻口袋——钱不够。「" + g.name + "」要 ¥" + g.price + "。）"); save(); return; }
    S.money -= g.price;
    S.inventory.push({ id: g.id, name: g.name, gift: true, price: g.price, desc: g.desc });
    log("你买下了「" + g.name + "」（-¥" + g.price + "）。" + g.desc + "（可送给在意的人）");
    ui.shopBuy = "gift_" + g.id;
    save();
  }

  /* 用掉一件随身物品（吃的、喝的）。不能吃的东西 return false。 */
  function useItem(idx) {
    var it = (S.inventory || [])[idx];
    if (!it) return false;
    if (!it.use) {
      log("（「" + it.name + "」用不上——留着吧，或者送给谁。）", "hint");
      save(); return false;
    }
    var parts = [];
    for (var k in it.use) {
      S.stats[k] = clamp((S.stats[k] || 0) + it.use[k], 0, 100);
      parts.push(k + (it.use[k] > 0 ? "+" : "") + it.use[k]);
    }
    S.inventory.splice(idx, 1);
    var msg = "你把「" + it.name + "」用掉了。（" + parts.join(" · ") + "）";
    log(msg, "good");
    ui.lastLine = msg;
    save();
    return true;
  }
  /* 随身物品列表（给物品页用） */
  function inventoryList() {
    return (S.inventory || []).map(function (it, i) {
      return {
        idx: i, id: it.id, name: it.name, desc: it.desc || "",
        from: it.from || "", price: it.price || 0,
        usable: !!it.use, gift: !!it.gift
      };
    });
  }

  // 剧情角色赠送衣物：在推进好感/线索时检查是否满足条件
  function checkGiftOutfits(npcId) {
    var list = D.giftOutfits || [], got = [];
    for (var i = 0; i < list.length; i++) {
      var g = list[i];
      if (g.npc !== npcId) continue;
      if (S.giftsGot[g.id]) continue;
      var c = g.cond || {};
      if (c.fav && fav(npcId) < c.fav) continue;
      if (c.flag && !S.flags[c.flag]) continue;
      if (c.clue && !S.mainClues.some(function (x) { return x.indexOf(c.clue) >= 0; })) continue;
      S.giftsGot[g.id] = true;
      var copy = normItem({ id: g.id, slot: g.slot, name: g.name, style: g.style, warmth: g.warmth, breath: g.breath, charm: g.charm, desc: g.desc, from: npcId });
      S.wardrobe.push(copy);
      var cpr = ((D.npcs[npcId] || {}).gender === "女") ? "她" : "他";
      log("（" + cpr + "送了你一件衣服）" + g.give, "npc");
      got.push(g);
    }
    return got;
  }
  // NPC 对主角穿着的专属反应（返回一段文本或 null）
  /* 穿搭差分反应表。
     优先级：① 对方送的那件衣服（专属台词）→ ② 风格×NPC 专属台词 → ③ 风格通用台词。
     设计意图：衣服不是数值，是"你以什么姿态出现在谁面前"。 */
  function npcOutfitReact(npcId) {
    ensureWardrobe();
    var npc0 = D.npcs[npcId];
    // 先判"什么也没穿"：ensureWardrobe 会回填，所以必须在回填之后用原始判定
    var stripped = !wornList().length && !(S.outfit && S.outfit["上装"]);
    var list = D.giftOutfits || [];
    for (var i = 0; i < list.length; i++) {
      var g = list[i];
      if (!S.giftsGot[g.id]) continue;
      if (g.react && g.react[npcId] && hasWorn(g.id)) return g.react[npcId];
    }
    var npc = D.npcs[npcId];
    if (!npc) return null;
    if (stripped) {
      return "（" + npc.name + "的目光在你身上停了一下，又移开了——你身上什么也没穿出个样子来。）";
    }
    var style = S.style || "休闲";
    var pr = npc.gender === "女" ? "她" : "他";
    var R = D.wearReact || {};
    var pool = null, crossStage = null;
    /* 穿反了性别：优先用专门的池子 */
    if (S.cross && R.cross && R.cross[S.crossDir]) {
      var CD = R.cross[S.crossDir];
      pool = (CD.byNpc && CD.byNpc[npcId]) || CD.generic || null;
      if (CD.stage && CD.stage[npcId]) crossStage = CD.stage[npcId];
    }
    if (!pool) {
      /* 单品级：这件衣服本身有话说，就先听这件衣服的。
         身上可能同时穿着好几件「有话说」的，取最贵的那件——贵的更惹眼。 */
      var _bi = R.byItem || {};
      var _sig = null;
      var _slots2 = wearSlotList();
      for (var _k = 0; _k < _slots2.length; _k++) {
        var _it = S.worn[_slots2[_k]];
        if (!_it || !_bi[_it.id]) continue;
        if (!_sig || (_it.price || 0) > (_sig.price || 0)) _sig = _it;
      }
      if (_sig) {
        var _rec = _bi[_sig.id];
        pool = _rec[npcId] || _rec._gen || null;
      }
    }
    if (!pool) {
      pool = (R.byNpc && R.byNpc[npcId] && R.byNpc[npcId][style]) ||
             (R.byStyle && R.byStyle[style]) || null;
    }
    if (!pool) return null;
    var line = pool[Math.floor(rnd() * pool.length)];
    // 好感够深时，对方还会多说一句心里话（按 20/60 两档，取够得着的最高档）
    var extra = "";
    var S2 = crossStage || (R.stage && R.stage[npcId] && R.stage[npcId][style]);
    if (S2) {
      var tiers = Object.keys(S2).map(Number).sort(function (a, b) { return b - a; });
      for (var ti = 0; ti < tiers.length; ti++) {
        if (fav(npcId) >= tiers[ti]) { extra = S2[tiers[ti]]; break; }
      }
    }
    return (String(line) + (extra ? "\n" + extra : ""))
      .replace(/\{npc\}/g, npc.name).replace(/\{ta\}/g, pr);
  }

  /* ---------------- 穿搭（旧接口兼容） ---------------- */
  function outfit(a) {
    if (a === "back") { ui.view = "location"; save(); return; }
    if (a === "add") {
      var item = { id: "father_jacket", slot: "外套", name: "父亲的旧皮夹克", style: "街头", warmth: 4, breath: 1, charm: 1, desc: "熟悉的机油味裹住你，像他还在。" };
      S.wardrobe.push(item); applyOutfitItem(item);
      log("你穿上父亲那件旧皮夹克。熟悉的机油味裹住你，像他还在。保暖提升，风格变为街头。");
      save(); return;
    }
    if (a === "shop") {
      if (S.loc !== "mall" && S.loc !== "stalls" && S.loc !== "snackstreet" && S.loc !== "blackmarket") {
        log("（要添置衣物，去新都心的商场、老市场的摊位区，或校门口小吃街看看。）"); save(); return;
      }
      ui.view = "shop"; save(); return;
    }
  }

  /* ---------------- 事件选择 ---------------- */
  // 剧情好感：把"与剧情角色共同经历"折算成好感。
  // 规则：主线/支线/奇遇里凡是和某个 NPC 有关的节点，都会给该 NPC 加好感；
  // 好感值还可能来自：抉择里的 fx.fav、选项自带的 c.fav、以及"在场的旁观者"。
  // 这样好感就不再只靠送礼堆，而是被你和他/她一起经历的事本身推着走。
  function plotFav(npcId, n, tag) {
    if (!npcId || !D.npcs[npcId]) return 0;
    if (n <= 0) return 0;
    var before = fav(npcId);
    addFav(npcId, n);
    var got = fav(npcId) - before;

    if (got > 0) {
      // 记一笔"共同经历"的分量，供侧边栏展示羁绊深度
      if (!S.plotFav) S.plotFav = {};
      S.plotFav[npcId] = (S.plotFav[npcId] || 0) + got;
      if (tag !== false) {
        var nm = D.npcs[npcId].name;
        log("（共同经历 · " + nm + "）好感 +" + got + "。", "time");
      }
    }
    return got;
  }
  // 从 fx / 选项对象里解析好感奖励。
  // 数据约定（已核对全部数据文件，无字段冲突）：
  //   · fork option / sq node 用 fav: { npcId: n } —— 显式写死的多方好感（如"替谁说话"）
  //   · D.chances 里的 c.fav 是"好感门槛"（要够熟才触发），不是奖励，绝不在此读取
  //   · choice.fx 里不放 fav（fx 只承载 体力/压力/清洁/饱食/钱/xp/clue）
  function favFrom(o, npcId) {
    return 0;
  }
  // 显式 fav map 的通用施加：{ npcId: n }
  function applyFavMap(m) {
    if (!m) return;
    for (var k in m) {
      if (typeof m[k] === "number") plotFav(k, m[k], true);
    }
  }
  // 一个事件节点是否"和某个 NPC 有关"，有关就按其重量给基础好感
  function plotFavFor(npcId, weight) {
    // weight: 1=顺带一提 2=共同经历 3=并肩同担
    var base = { 1: 3, 2: 6, 3: 10 }[weight] || 4;
    return base;
  }

  function choose(idx) {
    var ev = ui.event;
    if (!ev) return;
    if (ev.type === "patrol") { patrolChoose(idx); return; }
    /* 场景脚本（教堂/校园）挂在普通事件页上，推进由 sceneChoose 负责 */
    if (ev.sceneKey) { sceneChoose(idx); return; }
    if (ev.type === "random" || ev.type === "chance" || ev.type === "season" || ev.type === "econev" || ev.type === "kphone") {
      var c = ev.ev.choices[idx];
      if (c) {
        if (c.fx) applyFX(c.fx);
        if (c.item) S.inventory.push({ name: c.item, giftable: true });
        if (c.clue) addMainClue("线索：" + c.clue);
        log("（" + (ev.type === "chance" ? "奇遇" : ev.type === "season" ? "时令" : ev.type === "econev" ? "生活" : ev.type === "kphone" ? "电话" : "事件") + "）" + diffText(c, "r"));
        // 剧情角色相关的事件：把共同经历折算成好感
        var cNpc = ev.ev.npc;
        if (cNpc) {
          var w = c.weight || (ev.type === "chance" ? 2 : 1);
          plotFav(cNpc, plotFavFor(cNpc, w), true);
          checkGiftOutfits(cNpc);
        }
        // 抉择里显式写死的多方好感（比如"替谁说话"）
        applyFavMap(c.fav);
      }
    } else if (ev.type === "encounter") {
      // 偶遇对话：0=离开，1=上前搭话（加深认识/好感）
      if (idx === 1) {
        if (!S.met[ev.npc]) {
          S.met[ev.npc] = true;
          addFav(ev.npc, 5);
          log("【初见】你认识了" + D.npcs[ev.npc].name + "。" + (D.npcs[ev.npc].intro || ""));
        } else {
          addFav(ev.npc, 2);
          log("（偶遇）你和" + D.npcs[ev.npc].name + "多说了两句。好感+。");
        }
        checkGiftOutfits(ev.npc);
      } else {
        log("（偶遇）你没多停留，继续走自己的路。");
      }
    } else if (ev.type === "sqchoice") {
      var node = ev.node, prog = ev.prog, sq = ev.sq, c2 = node.choices[idx];
      if (!c2) { log("（你没有做出选择。）"); }
      else {
        var chk = sqReqCheck(c2.req);
        if (!chk.ok) {
          // 条件不足：不消耗这一节，直接把原因说清楚，玩家可以回去补条件
          log("（" + sq.name + "）这一步你现在还做不到：" + chk.why + "。", "warn");
          ui.npcLine = "（这一步现在还做不到：" + chk.why + "）";
          returnFromEvent(); return;
        }
        log("（" + sq.name + "）" + c2.r);
        if (c2.fx) applyFX(c2.fx);
        // 记录选择：支线的岔口会留下来，后面的人物对白/结局可以据此差分
        prog.branch = prog.branch || [];
        prog.branch.push({ stage: prog.stage, t: c2.t });
        prog.stage++; prog.lastDay = S.day;
        var sqNpc = ev.npc || sq.npc || node.npc;
        if (sqNpc) {
          var depth = 2 + Math.min(2, Math.floor((prog.stage || 0) / 3));
          plotFav(sqNpc, plotFavFor(sqNpc, depth), true);
          checkGiftOutfits(sqNpc);
        }
        applyFavMap(c2.fav);
        if (prog.stage >= sq.nodes.length) {
          prog.done = true;
          log("【支线完成】" + sq.name + " 告一段落。");
          if (sqNpc) plotFav(sqNpc, 8, true);
          playEpilogue(sq.name);
        } else {
          log("（「" + sq.name + "」推进到 " + (prog.stage + 1) + "/" + sq.nodes.length + "，过些日子再来。）", "time");
        }
      }
    } else if (ev.type === "polity") {
      // 势力博弈：选完了由 choosePolity 结算，不再往下走
      choosePolity(idx);
      return;
    } else if (ev.type === "fork") {
      var arc = ev.arc, opt = arc.fork && arc.fork.options[idx];
      if (opt) {
        S.main.fork = opt.key;
        log("（抉择 · " + opt.t + "）" + diffText(opt, "r"));
        // 主线抉择里站在谁那一边，好感就长在谁身上
        applyFavMap(opt.fav);
        if (opt.fx) applyFX(opt.fx);
      }
      // 抉择做完后正式推进一幕
      S.main.stage++;
      S.main.lastStageDay = S.day;
      var sn2 = D.mainStory.stages;
      var arc2 = D.mainStory.arcs && D.mainStory.arcs[sn2[S.main.stage]];
      if (arc2) playArc(S.main.stage);
      else log("【主线 · " + sn2[S.main.stage] + "】\n" + D.mainStory.stage_intro[sn2[S.main.stage]]);
      if (S.main.stage === 4) log("（你已抵达彼岸。现在，你可以做出选择：追查 / 等待 / 放下 / 离开。）");
    } else if (ev.type === "gray") {
      var g = ev.g, opt2 = g.options[idx];
      if (opt2) {
        S.flags["gray_" + g.id] = opt2.key;
        log("（灰色抉择 · " + opt2.t + "）" + opt2.r);
        if (opt2.fx) applyFX(opt2.fx);
        if (opt2.clue) addMainClue("线索：" + opt2.clue);
        if (opt2.fav) { for (var fid in opt2.fav) addFav(fid, opt2.fav[fid]); }
      }
    } else if (ev.type === "ending") {
      var keys = ["追查", "等待", "放下", "离开"];
      var key = keys[idx];
      if (key) {
        S.ending = key;
        // 依关系深度与线索完整度选取结局变体
        var metCount = 0, deepCount = 0;
        for (var nid in S.met) { if (S.met[nid]) { metCount++; if (fav(nid) >= 60) deepCount++; } }
        var clues = S.mainClues.length;
        var variant = (deepCount >= 3 && clues >= 6) ? "high" : (clues >= 3 || deepCount >= 1) ? "mid" : "low";
        S.endingVariant = variant;
        var tail = (D.endingVariants && D.endingVariants[key]) ? D.endingVariants[key][variant] : "";
        log("【结局 · " + key + "】\n" + D.endings.main[key] + (tail ? "\n\n" + tail : ""));
        var label = variant === "high" ? "（羁绊深厚 · 你不是一个人）" : variant === "mid" ? "（有得有失 · 你留下了痕迹）" : "（孤身一人 · 你走得很轻）";
        log("【结局评述】" + label);
        log(D.endings.note);
      }
    } else if (ev.type === "streetask") {
      streetAskChoose(idx === 0);
      return;
    } else if (ev.type === "builderesist") {
      /* 扩建时的阻力：花钱 / 说通 / 不理。三种代价不同。 */
      resolveBuildResist(ev.rid, idx === 0 ? "pay" : idx === 1 ? "talk" : "ignore");
      return;
    } else if (ev.type === "confess" || ev.type === "date" || ev.type === "outfitreact") {
      /* 「看完就关」的三种。以前它们没有分支，会落到末尾按默认逻辑处理，
         虽然也能关掉，但「从哪来的」这条信息丢了 —— 在人物页表白完被扔回地点页。 */
      ui.event = null;
      if (hasFavStory() && popFavStoryToEvent()) return;
      returnFromEvent();
      return;
    } else if (ev.type === "schoolfinal") {
      settleSchoolFinale(idx);
      ui.event = null;
      var sfn = D.schoolFinale && D.schoolFinale.options[idx];
      if (sfn) log("（" + sfn.t + "）", "npc");
      returnFromEvent();
      return;
    } else if (ev.type === "favstory") {
      /* 好感剧情看完：能接着放下一段就接着放，放不出来就回到来的那一页。
         ⚠️ 这里以前写的是 hasFavStory() 就 pop 然后 return，可 popFavStoryToEvent
         会撞上「一天最多一段」的限流（takeFavStory 同日返回 null），
         结果 ui.event 已经清空、ui.view 还停在 event —— 玩家看到的是一整页空白。
         孙栀连跨两档时必现。现在 pop 不成功就落回 returnFromEvent。 */
      ui.event = null;
      if (continueStoryQueue()) return;
      returnFromEvent();
      return;
    }
    if (ev.type === "relnode" || ev.type === "echo" || ev.type === "together") {
      ui.event = null;
      if (continueStoryQueue()) return;
      returnFromEvent();
      return;
    }
    if (ev.type === "crack") {
      var crackNpc = ev.npc;
      ui.event = null;
      // 裂缝之后：这个 NPC 若有和解节点，紧接着出（吵完怎么重新站到一起）
      try { if (crackNpc && maybeReconcileNode(crackNpc)) { if (popRelToEvent()) return; } } catch (err) {}
      if (continueStoryQueue()) return;
      returnFromEvent();
      return;
    }
    returnFromEvent();
    // 离开事件后，若有好感剧情排队，自动引出
    if (hasFavStory()) popFavStoryToEvent();
  }
  /* ---------------- 事件进出（统一出入口） ----------------
     两个老问题，都在这里解决：
       ① 事件被覆盖：闲聊里刚触发好感剧情，玩家正在看的另一段就被顶掉了。
       ② 看完回不去：以前一律 ui.view = "location"，人在克瑞斯那儿聊着，
          看完剧情被扔回地点页，得重新点进去——这就是「打断」的手感。
     现在：正在显示事件时，新的剧情只排队不抢屏；结束时回到来的那一页。 */
  function enterEvent(ev) {
    if (ui.event) return false;               // 有事件在显示，排队等它结束
    /* 连续剧情（一起→好感→呼应）时保留最初那一页；
       平时一律以"此刻在哪一页"为准——否则上一次的 npc 会残留，
       人在地点页触发的事件会被错误地送回某个人物页。 */
    if (ui.view !== "event") ui.eventFrom = ui.view;
    ui.event = ev;
    ui.view = "event";
    save();
    return true;
  }

  /* 事件结束：回到它被打开时的那一页 */
  /* ---------------- 已读记录（重玩时用） ----------------
     63 万字，重玩如果必须逐字重看，多结局就等于白做。
     这里只用「文本指纹」记一笔，不存原文——4000 条也就几十 KB。 */
  function hashStr(s) {
    var h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  }
  function readKey(t) { return hashStr(String(t || "").slice(0, 200)); }
  function isRead(t) {
    try { return !!(S.readSeen && S.readSeen[readKey(t)]); } catch (e) { return false; }
  }
  function markRead(t) {
    try {
      if (!S.readSeen) S.readSeen = {};
      var k = readKey(t);
      if (S.readSeen[k]) return;
      S.readSeen[k] = 1;
      /* 无限长会把存档撑大：超过 6000 条就丢掉最早的一半 */
      var keys = Object.keys(S.readSeen);
      if (keys.length > 6000) {
        keys.slice(0, 3000).forEach(function (x) { delete S.readSeen[x]; });
      }
    } catch (e) {}
  }
  /* 跳过当前事件：不执行任何选项，直接回到来处 */
  function skipEvent() {
    if (!ui.event) return false;
    try { returnFromEvent(); } catch (e) { ui.event = null; ui.view = "location"; }
    save();
    return true;
  }

  function returnFromEvent() {
    var from = ui.eventFrom || "";
    ui.event = null;
    ui.eventFrom = null;
    if (from === "npc" && ui.npc && D.npcs[ui.npc]) ui.view = "npc";
    else if (from === "npcprofile" && ui.npc && D.npcs[ui.npc]) ui.view = "npc";
    else if (from === "school") ui.view = "school";
    else if (from === "hotelroom") ui.view = "hotelroom";
    else if (from === "romance") ui.view = "romance";
    else if (from === "map") ui.view = "map";
    else ui.view = "location";
    save();
  }

  /* 当前是否有「剧情类」事件占着屏幕（随机事件不算，它本来就是一页） */
  function storyEventOpen() {
    return !!(ui.event && ui.event.type !== "random" && ui.event.type !== "chance");
  }

  // 把下一段好感剧情推成事件
  /* 一段剧情结束后，按优先级续播：好感 → 关系 → 呼应 → 裂缝。
     每个 pop 只有真的抢到屏幕才返回 true。返回 false 说明队列空了、
     或被「一天一段」的限流挡住——这时候不能就此收手，否则 ui.view 停在
     event、ui.event 已清空，玩家看到的是一整页空白。 */
  function continueStoryQueue() {
    if (hasFavStory() && popFavStoryToEvent()) return true;
    if (hasRelNode() && popRelToEvent()) return true;
    if (hasEcho() && popEchoToEvent()) return true;
    if (hasCrack() && popCrackToEvent()) return true;
    return false;
  }

  /* ============================================================
     场景脚本（D.sceneScripts）
     ------------------------------------------------------------
     教堂那几件事、校园里的社团和同学，原来都是一段静态文本：
     点一次，读一段，时间走了，没有下一句。玩家能做的只有「再点一次」。
     这里给它们一个小的分拍结构：
        beat[0] 叙述+对话 → 两个选项 → 结果 → beat[1] → … → 收束
     选项写在对话里，按下去才会往下走，而不是在外面点「多问一句」。
     ============================================================ */
  function sceneScript(key) {
    return (D.sceneScripts || {})[key] || null;
  }

  function applySceneFx(fx, god) {
    if (!fx) return;
    if (fx.flag) S.flags[fx.flag] = true;
    if (fx.faith && god) { try { faithGain(god, fx.faith); } catch (e) {} }
    if (fx.money) S.money = clamp(S.money + fx.money, 0, 999999);
    if (fx.rep) { try { addRep("street", fx.rep); } catch (e) {} }
    if (fx.stats) for (var k in fx.stats) S.stats[k] = clamp((S.stats[k] || 0) + fx.stats[k], 0, 100);
    if (fx.skill) { try { growSkill(fx.skill[0], fx.skill[1]); } catch (e) {} }
    if (fx.fav) for (var id in fx.fav) { try { addFav(id, fx.fav[id]); } catch (e) {} }
    if (fx.decency) { try { addDecency(fx.decency); } catch (e) {} }
  }

  /* 校园「认识同学」「社团」：轮着来，不连着同一段 */
  function pickRotatingKey(prefix, flagName) {
    var keys = [];
    for (var k in (D.sceneScripts || {})) { if (k.indexOf(prefix) === 0) keys.push(k); }
    if (!keys.length) return null;
    keys.sort();
    var n = S.flags[flagName] || 0;
    S.flags[flagName] = n + 1;
    return keys[n % keys.length];
  }
  /* 先从「这个点最可能发生的地方」开始，再往后轮：
     中午先撞食堂，下午先撞走廊——但不会永远是同一段。 */
  function pickCampusMeetKey() {
    var keys = ["campus_meet_1", "campus_meet_2", "campus_meet_3"]; // 教室 / 走廊 / 食堂
    var h = hourOf();
    var start = h < 11 ? 0 : (h < 14 ? 2 : 1);
    var n = S.flags.campusMeetN || 0;
    S.flags.campusMeetN = n + 1;
    for (var i = 0; i < keys.length; i++) {
      var k = keys[(start + n + i) % keys.length];
      if (sceneScript(k)) return k;
    }
    return null;
  }

  /* 场景脚本走的是现成的事件页（type:"random" 那一套），
     不另做界面：标题、正文、选项、结算，全是玩家已经见过的那一页。
     一拍一拍往下走的方式是——选完把结果接在下一拍前面，继续同一个事件。 */
  function beatText(b) {
    var t = b.text || "";
    (b.dialogs || []).forEach(function (d) {
      var line = d.t || "";
      if (!line) return;
      t += "\n" + (d.who ? d.who + "：" : "") + line;
    });
    return t;
  }

  function startScene(key) {
    var sc = sceneScript(key);
    if (!sc || !sc.beats || !sc.beats.length) return false;
    if (ui.event) return false;
    /* 同一天同一段看第二遍时，不再把整段重播一遍：
       教堂那几件事写的是「某一天来的某个人」，重播会显得人不长记性。
       给一句重访的短句 + 一点信仰，就够了。 */
    var seen = S.flags["sc_" + key] || 0;
    S.flags["sc_" + key] = seen + 1;
    /* 有些场景本身就给一个事实（比如「跟他送过一次饭」）。
       第二遍走短句时也要给——否则第一遍没记上的存档永远卡在「还差一步」。 */
    if (sc.alwaysFlags) sc.alwaysFlags.forEach(function (f) { S.flags[f] = true; });
    if (seen > 0 && sc.re) {
      advance(sc.hours == null ? 1 : sc.hours);
      log(sc.re, "scene");
      if (sc.god) { try { faithGain(sc.god, 1); } catch (e) {} }
      save();
      return true;
    }
    advance(sc.hours == null ? 1 : sc.hours);
    /* 到场本身算一份诚意：旧版单段文本里也是 act 一按就涨。
       选项里的 faith 是在此之上再加的。 */
    if (sc.god) { try { faithGain(sc.god, 2); } catch (e) {} }
    var b0 = sc.beats[0];
    enterEvent({
      type: "random", sceneKey: key, beat: 0,
      ev: { id: "scene_" + key, title: sc.title || "", text: beatText(b0), choices: b0.choices || [] }
    });
    save();
    return true;
  }

  function sceneChoose(idx) {
    var ev = ui.event;
    if (!ev || !ev.sceneKey) return false;
    /* 收束页上那一下「好」：关掉，回到来的那一页 */
    if (ev.sceneDone) {
      ui.event = null;
      if (continueStoryQueue()) return true;
      returnFromEvent();
      return true;
    }
    var sc = sceneScript(ev.sceneKey);
    if (!sc) { ui.event = null; returnFromEvent(); return false; }
    var b = (sc.beats || [])[ev.beat];
    var c = b && (b.choices || [])[idx];
    if (!c) return false;

    /* 要花钱的选项：钱不够就停在原处，不硬扣成 0 还把话说满 */
    if (c.fx && c.fx.money < 0 && (S.money || 0) < -c.fx.money) {
      log("（你身上的钱不够。先想办法凑一凑。）", "warn");
      save();
      return true;
    }

    applySceneFx(c.fx, sc.god);
    if (c.t || c.r) log("（" + c.t + "）" + (c.r || ""), "npc");

    var nb = (sc.beats || [])[ev.beat + 1];
    if (nb) {
      ev.beat++;
      ev.ev.text = (c.r || "") + "\n\n" + beatText(nb);
      ev.ev.choices = nb.choices || [];
    } else {
      var tail = c.r || "";
      if (sc.end) { tail += (tail ? "\n\n" : "") + sc.end; log(sc.end, "scene"); }
      ev.sceneDone = true;
      ev.ev.text = tail;
      ev.ev.choices = [{ t: "好", r: "" }];
    }
    ui.event = ev;
    save();
    return true;
  }

  function popFavStoryToEvent() {
    var fs = takeFavStory();
    if (!fs) return false;
    var npc = D.npcs[fs.npc] || {};
    var ok = enterEvent({
      type: "favstory", npc: fs.npc, title: fs.title,
      before: fs.before || "", text: fs.text, after: fs.after || "",
      note: fs.note
    });
    if (!ok) {           // 抢不到屏：放回队首，等这一段结束再说
      S.favStoryQueue.unshift(fs);
      return false;
    }
    log("（好感剧情 · " + (npc.name || "") + "）" + fs.title, "npc");
    return true;
  }

  /* 把下一段关系节点推成事件 */
  function popRelToEvent() {
    if (!S.relQueue || !S.relQueue.length) return false;
    var raw = S.relQueue[0];               // 抢不到屏时要原样放回去
    var r = takeRelNode();
    if (!r) return false;
    var npc = D.npcs[r.npc] || {};
    var ok = enterEvent({ type: "relnode", npc: r.npc, kind: r.kind, text: r.text });
    if (!ok) { S.relQueue.unshift(raw); return false; }
    log("（和" + (npc.name || "他") + "之间，有一点不一样了）", "npc");
    return true;
  }

  /* 把下一条前后呼应推成事件 */
  function popEchoToEvent() {
    if (!S.echoQueue || !S.echoQueue.length) return false;
    var raw = S.echoQueue[0];
    var x = takeEcho();
    if (!x) return false;
    var ok = enterEvent({ type: "echo", npc: x.npc, kind: x.kind, text: x.text, item: x.item });
    if (!ok) { S.echoQueue.unshift(raw); return false; }
    return true;
  }

    /* 把下一段裂缝剧情推成事件 */
  function popCrackToEvent() {
    if (!S.crackQueue || !S.crackQueue.length) return false;
    var raw = S.crackQueue[0];
    var ck = takeCrack();
    if (!ck) return false;
    var npc = D.npcs[ck.npc] || {};
    var ok = enterEvent({ type: "crack", npc: ck.npc, title: ck.title, text: ck.text, after: ck.after });
    if (!ok) { S.crackQueue.unshift(raw); return false; }
    log("（" + (npc.name || "") + " · " + ck.title + "）", "npc");
    return true;
  }

    // 支线尾声：完成后给出世界余韵
  function playEpilogue(name) {
    if (S.seenEpilogue[name]) return;
    var ep = D.epilogues && D.epilogues[name];
    if (ep) { S.seenEpilogue[name] = true; log("（尾声）" + ep); }
  }

  function applyFX(fx) {
    if (!fx || typeof fx !== "object") return;

    /* ---- 状态条 ---- */
    ["体力", "压力", "清洁", "饱食", "心情"].forEach(function (k) {
      if (typeof fx[k] === "number" && S.stats[k] !== undefined) {
        S.stats[k] = clamp(S.stats[k] + fx[k], 0, 100);
      }
    });
    /* stat 是「按名字加」的写法：{压力:10} */
    if (fx.stat && typeof fx.stat === "object") {
      Object.keys(fx.stat).forEach(function (k) {
        if (S.stats[k] !== undefined) S.stats[k] = clamp(S.stats[k] + (fx.stat[k] || 0), 0, 100);
      });
    }

    /* ---- 钱 ---- */
    if (typeof fx.钱 === "number") S.money = clamp(S.money + fx.钱, 0, 99999);
    if (typeof fx.money === "number") S.money = clamp(S.money + fx.money, 0, 99999);

    /* ---- 技能 ---- */
    ["脑子", "魅力", "胆量", "体格", "手巧", "嘴皮"].forEach(function (k) {
      if (fx[k + "_xp"]) growSkill(k, 0.2 * (typeof fx[k + "_xp"] === "number" ? Math.max(1, fx[k + "_xp"]) : 1));
      /* 直接写技能名（不给 _xp）也认，按小份加 */
      if (typeof fx[k] === "number") growSkill(k, 0.05 * fx[k]);
    });

    /* ---- 势力声望 {street:2} ---- */
    ["rep", "rep2"].forEach(function (rk) {
      if (fx[rk] && typeof fx[rk] === "object") {
        Object.keys(fx[rk]).forEach(function (f) { try { addRep(f, fx[rk][f]); } catch (e) {} });
      }
    });
    if (typeof fx.rep === "number") { try { addRep("street", fx.rep); } catch (e) {} }

    /* ---- 通缉度 / 体面 ---- */
    if (typeof fx.heat === "number") { try { addHeat(fx.heat); } catch (e) {} }
    if (typeof fx.decency === "number") { try { addDecency(fx.decency); } catch (e) {} }

    /* ---- 信仰 {helan:2} ---- */
    if (fx.faith && typeof fx.faith === "object") {
      S.faith = S.faith || {};
      Object.keys(fx.faith).forEach(function (g) {
        S.faith[g] = clamp((S.faith[g] || 0) + (fx.faith[g] || 0), 0, 100);
      });
    }

    /* ---- 好感 {sansao:-3} ---- */
    if (fx.fav && typeof fx.fav === "object") {
      try { applyFavMap(fx.fav); } catch (e) {}
    }

    /* ---- 区域文化认同 {oldharbor:-5} ---- */
    if (fx.mood && typeof fx.mood === "object") {
      try {
        ensurePolity();
        Object.keys(fx.mood).forEach(function (d) {
          S.polity.culture[d] = clamp((S.polity.culture[d] || 0) + (fx.mood[d] || 0), 0, 100);
        });
      } catch (e) {}
    }

    /* ---- 区文化 {oldmarket:5} ---- */
    if (fx.culture && typeof fx.culture === "object") {
      try {
        ensurePolity();
        Object.keys(fx.culture).forEach(function (d) {
          S.polity.culture[d] = clamp((S.polity.culture[d] || 0) + (fx.culture[d] || 0), 0, 100);
        });
      } catch (e) {}
    }

    /* ---- 标记 / 线索 ---- */
    if (fx.flag) {
      S.flags = S.flags || {};
      if (typeof fx.flag === "string") S.flags[fx.flag] = true;
      else if (typeof fx.flag === "object") {
        Object.keys(fx.flag).forEach(function (k) { S.flags[k] = fx.flag[k]; });
      }
    }
    /* flagDay：不是 true，是「这一天的日期」——给限时事件用 */
    if (fx.flagDay) {
      S.flags = S.flags || {};
      if (typeof fx.flagDay === "string") S.flags[fx.flagDay] = S.day;
    }
    if (fx.clue) addMainClue("线索：" + fx.clue);
  }

  /* ---------------- 公开 API ---------------- */
  function startNew(name, gender) {
    S = freshState(name, gender);
    if (typeof ensureSchool === "function") { try { ensureSchool(); } catch (e) {} }
    try { ensureWardrobe(); } catch (e) {}
    try { ensureEconomy(); } catch (e) {}
    try { ensurePolity(); } catch (e) {}
    ui.view = "map";
    ui.npc = null; ui.npcLine = null; ui.event = null; ui.eventFrom = null;
    /* 新游戏要把这些一次性反馈也清掉，否则会带着上一局的残留文本进来 */
    ui.homeText = null; ui.homeKind = null; ui.visitText = null; ui.visitNpc = null;
    ui.visitClash = null; ui.visitAfter = null; ui.welfareStage = null; ui.welfareTier = null;
    /* 事业页的三个打断态：出事 / 特殊抉择 / 当前是哪条线。
       不清的话，上一局没处理完的「出事」会盖在新游戏的第一屏上。 */
    ui.bizId = null; ui.bizRaid = null; ui.bizSpecial = null;
    ui.welfareAnswers = []; ui.shopLine = null; ui.wearLine = null; ui.roomLine = null; ui.sqLine = null;
    ui.district = (D.locations[S.loc] && D.locations[S.loc].district) || "oldharbor";
    ui.questTab = "主线";
    log("【开始】" + D.mainStory.opening);
    save();
  }
  function continueGame() {
    if (!load()) return false;
    try { ensureWardrobe(); } catch (e) {}
    try { ensureEconomy(); } catch (e) {}
    try { ensurePolity(); } catch (e) {}
    /* 存档里有「刚才正在看的那一页」就照原样接着看：
       剧情已经从那几个队列里 take 出来了，不给它留个位置就等于吞掉。 */
    var sn = S.uiSnap || null;
    if (sn && sn.event && SNAP_EVENT_TYPES[sn.event.type]) {
      ui.npc = sn.npc || null;
      ui.npcLine = sn.npcLine || null;
      ui.event = sn.event;
      ui.eventFrom = sn.eventFrom || "location";
      ui.view = "event";
    } else if (sn && (sn.view === "npc" || sn.view === "npcprofile") && sn.npc && D.npcs[sn.npc]) {
      ui.npc = sn.npc;
      ui.npcLine = sn.npcLine || null;
      ui.view = sn.view;
    } else {
      ui.view = "location";
    }
    return true;
  }

/* ============================================================
   引擎扩展：经济体系 + 学校体系（由 patch 脚本注入到 exports 之前）
   ============================================================ */

  /* ================= 一、经济体系 ================= */
  // NPC 钱包：保证每个 NPC 都有钱包对象
  // （walletOf / moneyText 已在新经济模型中定义）
  // NPC 每日/每周结算收入
  /* —— 经济模型总述（写在这里，方便日后调平衡）——
     每个人的钱按「月」走账：
       月收入 income.monthly  → 进来
       月开销 expense.monthly → 出去（房租、饭、烟、体面、还债）
       月结余 = 收入 - 开销，进现金池 cash，但不超过 cap（这人不爱存钱/存不住）
     所以：
       · 领死工资的人（陆警官）月结余小，给不了几次大钱；
       · 灰色收入的人（克瑞斯/白月夜）结余大但现金要周转，一次也不会掏空；
       · 穷人（孙栀/守塔人）结余几乎为零，给的是"命"；
       · 有钱但吝啬/有原则的人（周太太/陆警官/白月夜）不会因为你有钱就随便给。
     给钱上限 askCap = 月结余 × 性格系数 × 好感系数，并且有"人情冷却"。
  */
  var ECON_DAY = 30;   // 一个月按 30 天
  var ECON_WEEK = 7;

  function econDef(id) {
    return (D.npcWallet && D.npcWallet[id]) || null;
  }
  // 月收入（兼容旧数据的 income.amount + cycle）
  function econIncome(def) {
    if (!def) return 0;
    if (def.income) {
      var inc = def.income, a = inc.amount || 0;
      if (inc.cycle === "week") return Math.round(a * ECON_DAY / ECON_WEEK);
      return Math.round(a);
    }
    return Math.round(def.incomeMonthly || 0);
  }
  // 月开销：优先显式 monthly，否则按收入的一定比例 + 最低生活成本
  function econExpense(def) {
    if (!def) return 0;
    if (typeof def.expenseMonthly === "number") return def.expenseMonthly;
    var inc = econIncome(def);
    // 默认：收入越高，维持"体面"的成本越高（灰色收入者尤甚）
    var ratio = def.lifeRatio != null ? def.lifeRatio : 0.62;
    return Math.round(inc * ratio + (def.baseCost || 300));
  }
  // 月结余（可支配）
  function econSurplus(def) {
    if (!def) return 0;
    return Math.max(0, econIncome(def) - econExpense(def));
  }
  // 现金上限：不是所有钱都放在身上
  function econCap(def) {
    if (!def) return 1000;
    if (def.cashCap) return def.cashCap;
    var surplus = econSurplus(def);
    return Math.max(600, Math.round(surplus * (1.6 - (def.stingy || 50) / 100) + (def.give ? def.give[1] * 2 : 600)));
  }
  // 保证 NPC 钱包存在（同时把旧档的钱包结构升级）
  function ensureEconWallet(id) {
    if (!S.wallets) S.wallets = {};
    var def = econDef(id);
    var W = S.wallets[id];
    if (!W) {
      var seed = def ? Math.min(econCap(def), Math.round(econSurplus(def) * 0.9) + (def.give ? def.give[0] : 100)) : 600;
      W = S.wallets[id] = {
        cash: Math.max(80, seed), cap: def ? econCap(def) : 1200,
        totalIn: 0, totalOut: 0,
        lastMonth: 0, lastWeek: 0,     // 上次结算的月/周序号
        givenMonth: 0, givenWeek: 0,   // 本月/本周已给主角多少
        gaveCount: 0,                  // 一共给过几次（用来做"人情淡了"的差分）
        lastAskDay: -999,              // 上次开口的日子（无论给没给）
        refuseDay: -999                // 上次被拒的日子（冷却）
      };
    }
    if (W.cap == null) W.cap = def ? econCap(def) : 1200;
    if (W.givenMonth == null) W.givenMonth = 0;
    if (W.givenWeek == null) W.givenWeek = 0;
    if (W.gaveCount == null) W.gaveCount = 0;
    if (W.refuseDay == null) W.refuseDay = -999;
    if (W.lastAskDay == null) W.lastAskDay = -999;
    if (W.lastWeek == null) W.lastWeek = 0;
    if (W.lastMonth == null) W.lastMonth = 0;
    return W;
  }
  function ensureEconomy() {
    for (var id in D.npcs) ensureEconWallet(id);
  }
  function walletOf(id) {
    ensureEconWallet(id);
    return S.wallets[id];
  }
  // 格式化金额，带一点"钱的质感"
  function moneyText(n) {
    n = Math.floor(n);
    if (n <= 0) return "没钱";
    var bill = null, bills = (D.currency && D.currency.bills) || [];
    for (var i = bills.length - 1; i >= 0; i--) { if (n >= bills[i].v) { bill = bills[i]; break; } }
    return "¥" + n + (bill ? "（" + bill.t + "）" : "");
  }
  // 结算：所有 NPC 按月（30 天）/按周（7 天）走账
  function settleWallets() {
    var monthIdx = Math.floor((S.day - 1) / ECON_DAY);
    var weekIdx = Math.floor((S.day - 1) / ECON_WEEK);
    var reports = [];
    for (var id in D.npcs) {
      if (!S.wallets[id]) continue;
      var W = S.wallets[id], def = econDef(id);
      if (!def) continue;
      if (W.lastWeek !== weekIdx) { W.lastWeek = weekIdx; W.givenWeek = 0; }
      if (W.lastMonth === monthIdx) continue;
      W.lastMonth = monthIdx; W.givenMonth = 0;
      var inc = econIncome(def), exp = econExpense(def);
      // 收入不固定的人：有 variance 就抖一下（比如打手、舞者、掮客）
      if (def.variance) inc = Math.round(inc * (1 + ri(-def.variance, def.variance) / 100));
      var net = inc - exp;
      var cap = econCap(def);
      var before = W.cash;
      if (net >= 0) W.cash = Math.min(cap, W.cash + net);
      else W.cash = Math.max(0, W.cash + net);   // 入不敷出，钱包被生活咬掉一块
      W.cap = cap;
      if (net >= 0) W.totalIn += net; else W.totalOut += -net;
      // 只把"你自己的熟人"的账目留在叙事里，避免刷屏
      if (S.met[id]) reports.push({ id: id, npc: D.npcs[id].name, net: net, cash: W.cash, inc: inc, exp: exp });
    }
    // 随机收支事件（额外的人情/意外）
    if (D.walletEvents && D.walletEvents.length && rnd() < 0.55) {
      var ev = pick(D.walletEvents);
      if (ev && S.wallets[ev.npc] && (!ev.when || !ev.when.chance || rnd() < ev.when.chance)) {
        var W2 = ensureEconWallet(ev.npc);
        var delta = ev.delta;
        W2.cash = clamp(W2.cash + delta, 0, W2.cap * 1.4);
        W2["total" + (delta >= 0 ? "In" : "Out")] += Math.abs(delta);
        if (W2.cash > W2.cap) W2.cash = W2.cap;   // 意外之财也会先补回自己的生活窟窿
        if (S.met[ev.npc] && S.met[ev.npc] && Math.random() < 0.5) log("（城里的事）" + ev.text, "scene");
      }
    }
    // 主角的生活开销：每月房租水电（经济压力"中等"档：¥300/月）
    // 白工一天一次约 ¥63，月入约 ¥1890；扣房租 300 + 伙食 750 + 洗澡 450 ≈ 1500，
    // 结余约 400——够活着，但攒不下买衣服/送礼的钱。想宽裕就得接灰活或开口要钱。
    if (S.day > 1 && (S.day - 1) % ECON_DAY === 0) {
      var rent = 300;
      if (S.money >= rent) {
        moneySafe(S.money - rent);
        log("【月末】房东来收了租金和水电，¥" + rent + "。（你剩下的：¥" + Math.floor(S.money) + "）", "time");
      } else {
        S.flags.rentOverdue = (S.flags.rentOverdue || 0) + 1;
        log("【月末】你交不出这个月的房租。房东在门口站了一会儿，说「下个月一起给」，眼神却没离开过你。", "warn");
      }
    }
    return reports;
  }
  // 要钱：好感门槛 + 钱包状态
  /* 问一句"现在能不能开口"。
     返回对象，UI 直接拿来渲染：
       { ok, reason, need, favNow, weekLeft, monthLeft, cash, canGive, refuse } */
  function weekCapOf(def, W, monthCap) {
    // 周限 = 月限的四成：一周最多给月限的 40%，别一次掏空整个人情
    var base = Math.max(20, Math.round(monthCap * 0.4));
    return Math.max(20, Math.min(base, Math.max(20, Math.round(W.cash * 0.4))));
  }
  function monthCapOf(def, W) {
    // 月限 = 月结余 × 慷慨系数。慷慨系数 0.45 - 吝啬度/250，落在 0.09~0.39 之间。
    // 也就是说：一个月结余 500 的普通人（stingy 50）最多匀你 125 块左右——「一两百」的量级。
    // 越吝啬（stingy 高）留得越多；越穷越慷慨（孙栀 stingy 20）则近乎倾其所有。
    var generous = 0.45 - (def.stingy || 55) / 250;
    var base = Math.round(econSurplus(def) * generous);
    var m = Math.max(40, base);
    // 再受"身上现金"约束：没有现钱，谈不上额度
    return Math.min(m, Math.max(40, Math.round(W.cash * 0.8)));
  }
  function askMoneyState(id) {
    var def = econDef(id);
    if (!def) return { ok: false, reason: "这个人和钱没什么关系。", canGive: false };
    var W = ensureEconWallet(id), f = fav(id);
    var need = def.allow || 40;
    var weekIdx = Math.floor((S.day - 1) / ECON_WEEK);
    if (W.lastWeek !== weekIdx) { W.lastWeek = weekIdx; W.givenWeek = 0; }
    var mc = monthCapOf(def, W), wc = weekCapOf(def, W, mc);
    var st = {
      ok: false, need: need, favNow: f, cash: W.cash, cap: W.cap,
      weekCap: wc, monthCap: mc,
      weekLeft: Math.max(0, wc - W.givenWeek),
      monthLeft: Math.max(0, mc - W.givenMonth),
      givenWeek: W.givenWeek, givenMonth: W.givenMonth,
      gaveCount: W.gaveCount, def: def, wallet: W
    };
    if (f < need) { st.reason = "还开不了口（好感 " + f + " / " + need + "）"; return st; }
    // 现金见底（先判这个：连自己都紧，谈不上周额度）
    if (W.cash < 60) { st.reason = "他/她自己也在等钱"; st.cooldown = "month"; return st; }
    // 本月总额度用完
    if (W.givenMonth >= mc) { st.reason = "这个月的份，已经用完了"; st.cooldown = "month"; return st; }
    // 本周人情额度用完
    if (W.givenWeek >= wc) { st.reason = "这周已经开过口了"; st.cooldown = "week"; return st; }
    // 冷淡期：连着被拒过一次，得缓一缓
    if (W.refuseDay >= 0 && S.day - W.refuseDay < 2) { st.reason = "上次没成，先别提了"; st.cooldown = "week"; return st; }
    st.ok = true; st.reason = "";
    st.amount = askMoneyAmount(id);
    if (st.amount < 20) {
      st.ok = false; st.cooldown = "week";
      st.reason = (W.givenWeek > 0)
        ? "这周的份已经给得差不多了，下周再来吧"
        : "实在拿不出多少了";
    }
    return st;
  }
  function canAskMoney(id) { return askMoneyState(id).ok; }
  /* 能给的金额：
     基础 = 月结余 × (好感区间 0.5~1.0) × (1 - 吝啬度/200)
     上限 = min(本周剩余人情额度, 现金的 40%)
     取整到"有点像手里真数出来的"数字 */
  function askMoneyAmount(id) {
    var def = econDef(id);
    if (!def) return 0;
    var W = ensureEconWallet(id);
    var t = clamp((fav(id) - (def.allow || 40)) / 60, 0, 1);
    var weekIdx = Math.floor((S.day - 1) / ECON_WEEK);
    if (W.lastWeek !== weekIdx) W.givenWeek = 0;
    var mc = monthCapOf(def, W);
    var wc = weekCapOf(def, W, mc);
    var weekLeft = Math.max(0, wc - W.givenWeek);
    var monthLeft = Math.max(0, mc - W.givenMonth);
    // 单次给周限的 6~10 成：好感刚到门槛给六成，好感拉满给足这一周
    var base = wc * (0.6 + 0.4 * t);
    var amt = Math.min(base, weekLeft, monthLeft, W.cash * 0.4);
    // 手感：凑个零头，别总是整百
    if (amt < 20) return 0;   // 剩下这点零钱，不值得开口
    if (amt >= 100) amt = Math.floor(amt / 10) * 10 - ri(0, 9);
    else amt = Math.floor(amt);
    return Math.max(0, amt);
  }
  // 文本替换的小工具
  function fillTpl(t, id) {
    var npc = D.npcs[id] || { name: "对方", gender: "" };
    var he = npc.gender === "女" ? "她" : "他";
    var def = econDef(id) || {};
    return String(t)
      .replace(/{npc}/g, npc.name)
      .replace(/{ta}/g, he).replace(/{he}/g, he)
      .replace(/{why}/g, def.why || "")
      .replace(/{note}/g, def.note || "");
  }
  /* 生成要钱剧情文本。
     kind: "ok" | "refuse" | "cooldown_week" | "cooldown_month" | "broke" | "cold" */
  function askMoneyLines(id, kind, amt) {
    var L = D.askMoneyLines || {};
    var npc = D.npcs[id] || { name: "对方", gender: "" };
    var he = npc.gender === "女" ? "她" : "他";
    var R = D.wearReact || {};
    // ① 角色专属口吻：放在最先，让每个 NPC 说话都不一样
    var flavor = (L.flavorByKind && L.flavorByKind[id] && L.flavorByKind[id][kind]) ||
                 (L.flavor && L.flavor[id]) || "";
    var out = "";
    if (flavor) out += fillTpl(flavor, id) + "\n";
    if (kind === "ok") {
      var ft = favTier(id);
      var pool = (L.give && (L.give[ft] || L.give[40] || L.give[20])) || ["（{npc}把钱给了你。）"];
      out += fillTpl(pick(pool), id);
      return out;
    }
    if (kind === "cold") {
      var poolC = (L.cold && L.cold[favTier(id)]) || L.cold && L.cold[20] || ["（{npc}沉默了一会儿，把话岔开了。）"];
      out += fillTpl(pick(poolC), id);
      return out;
    }
    // 拒绝类：按 reason 分池，再按好感分档
    var tier = fav(id) >= 60 ? 60 : fav(id) >= 20 ? 20 : 0;
    var key = kind === "cooldown_month" ? "refuseMonth" : "refuse";
    var pool2 = (L[key] && (L[key][tier] || L[key][20] || L[key][0])) || ["（{npc}摇了摇头。）"];
    out += fillTpl(pick(pool2), id);
    return out;
  }
  // 一次真实的开口
  function askMoney(id) {
    if (!S.met[id]) { log("（你还不认识对方。）"); save(); return; }
    var npc = D.npcs[id], st = askMoneyState(id);
    var W = ensureEconWallet(id);
    W.lastAskDay = S.day;
    /* 要钱对话以前只进日志（log kind="npc"），「开口要钱」视图不渲染 —— 同 B1 追问。
       这里用一个局部 say，把结果同时落到面板与要钱视图。 */
    function mSay(s) { ui.npcLine = s; ui.askLine = s; log(s, "npc"); }
    if (st.ok) {
      var amt = st.amount;
      if (amt < 20) {
        mSay("（你向" + npc.name + "开口要钱）\n" + askMoneyLines(id, "cooldown_week", 0));
        log("（剩下这点零钱，开口都嫌难看。）", "time");
        advance(0.5); save(); return;
      }
      W.cash = Math.max(0, W.cash - amt);
      W.totalOut += amt;
      W.givenWeek += amt;
      W.givenMonth += amt;
      W.gaveCount++;
      moneySafe(S.money + amt);
      var text = askMoneyLines(id, "ok", amt);
      mSay("（你向" + npc.name + "开口要钱）\n" + text +
        "\n（你拿到 " + moneyText(amt) + "。好感没有变化——" + (npc.gender === "女" ? "她" : "他") + "给的是交情，不是交易。）");
      // 大额要钱会留下人情账：以后他/她可不会忘
      if (amt >= 400) {
        S.flags["askbig_" + id] = (S.flags["askbig_" + id] || 0) + 1;
        if (!S.flags["askbig_hint_" + id]) {
          S.flags["askbig_hint_" + id] = true;
          log("（你收下这笔钱的时候，" + npc.name + "看了你很久。这笔账，他/她记下了。）", "scene");
        }
      }
    } else {
    // 冷处理：还开不了口 → 只尴尬，不算"被拒"（不占下次机会）
    if (st.reason && /还开不了口/.test(st.reason)) {
      mSay("（你向" + npc.name + "张了张嘴，又停住）\n" + askMoneyLines(id, "cold", 0));
      advance(0.5); save(); return;
    }
    W.refuseDay = S.day;
    if (/拿不出多少|这周的份/.test(st.reason)) {
      // 额度只剩零钱 / 这周给得差不多了：不是不肯，是真的到底了
      mSay("（你向" + npc.name + "开口要钱）\n" + askMoneyLines(id, "cooldown_week", 0));
      log("（剩下这点零钱，开口都嫌难看。这周先别说了。）", "time");
    } else if (/等钱/.test(st.reason)) {
      mSay("（你向" + npc.name + "开口要钱）\n" + askMoneyLines(id, "cooldown_month", 0));
      log("（" + npc.name + "自己也在等钱——下个月再看吧。）", "time");
    } else {
      var k = st.cooldown === "month" ? "cooldown_month" : "cooldown_week";
      mSay("（你向" + npc.name + "开口要钱）\n" + askMoneyLines(id, k, 0));
      if (st.cooldown === "month") log("（这个月的份已经到底了。下个月再来吧——人情也要按月花。）", "time");
      else log("（这周不好再开口了。下周再说。）", "time");
    }
    }
    advance(0.5);
    save();
  }

  // 主角额外收入途径
  function doMoneySource(id) {
    var list = D.moneySources || [];
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      if (m.id !== id) continue;
      if (m.loc && m.loc !== S.loc) { log("（这里做不了这件事。）"); save(); return; }
      if (blockedByState()) { save(); return; }
      advance(m.hours);
      var amt = ri(m.amt[0], m.amt[1]);
      if (m.kind === "white") { moneySafe(S.money + amt); log(m.text + "（+" + moneyText(amt) + "）"); }
      else { moneySafe(S.money + amt); addDecency(-1); log(m.text + "（+" + moneyText(amt) + "，体面-）"); }
      save(); return;
    }
    log("（没找到这样的活。）"); save();
  }
  function moneySourcesHere() {
    return (D.moneySources || []).filter(function (m) { return m.loc === S.loc; });
  }

  /* ================= 二、政治文化系统（data_polity.js） ================= */
  /* 设计见 design/gdd/polity-culture.md
     S.polity = { rep, heat, decency, culture, opinion, power, mood, lastMeet }
       rep      势力声望 -100~100（不是善恶，是"这一边怎么看你"）
       heat     通缉度 0~100（不看善恶，只看你留了多少痕迹）
       decency  体面 0~100（进不进得去某些场合）
       culture  区域文化认同 0~100（谁把你当自己人）
       opinion  舆论 -100~100（城里怎么议论你）
       power    势力值覆盖（缺省用 D.factions[id].power）
       mood     区域民意覆盖（缺省用 D.polityDistrict[id].mood）
       lastMeet 各势力上次接触天数（用于人情衰减） */

  function ensurePolity() {
    if (!S) return;
    if (!S.polity) S.polity = {};
    var P = S.polity;
    if (!P.rep) P.rep = {};
    if (P.heat == null) P.heat = 0;
    if (P.decency == null) P.decency = 30;
    if (!P.culture) P.culture = {};
    if (P.opinion == null) P.opinion = 0;
    if (!P.power) P.power = {};
    if (!P.mood) P.mood = {};
    if (!P.lastMeet) P.lastMeet = {};
    var id, d;
    if (D.factions) for (id in D.factions) {
      if (P.rep[id] == null) P.rep[id] = 0;
      if (P.lastMeet[id] == null) P.lastMeet[id] = S.day || 1;
    }
    if (D.polityDistrict) for (d in D.polityDistrict) {
      if (P.culture[d] == null) P.culture[d] = 0;
    }
  }

  /* ---- 声望 ---- */
  function repOf(faction) {
    ensurePolity();
    return clamp(S.polity.rep[faction] || 0, -100, 100);
  }
  function rankOf(faction) {
    var v = repOf(faction), order = D.rankOrder || [];
    for (var i = 0; i < order.length; i++) if (v >= order[i].min) return order[i];
    return order[order.length - 1] || { name: "中立", tone: "cold" };
  }
  // 改声望：跨过档位时给一句差分提示（玩家能感觉到"关系变了"）
  function addRep(faction, n, why) {
    if (!D.factions || !D.factions[faction] || !n) return 0;
    ensurePolity();
    var P = S.polity, before = repOf(faction), bRank = rankOf(faction).name;
    P.rep[faction] = clamp(before + n, -100, 100);
    P.lastMeet[faction] = S.day;
    var after = P.rep[faction], aRank = rankOf(faction).name;
    if (aRank !== bRank) {
      log("（" + D.factions[faction].short + "）对你的态度变了：" + aRank + "。" +
        ((D.factions[faction].rankLines && D.factions[faction].rankLines[aRank]) || ""), "scene");
    } else if (why && Math.abs(n) >= 5) {
      log("（" + D.factions[faction].short + " · " + aRank + "）" + why, "scene");
    }
    return after - before;
  }

  /* ---- 通缉度 ---- */
  function heatTier() {
    ensurePolity();
    var h = S.polity.heat, t = D.heatTiers || [];
    for (var i = 0; i < t.length; i++) if (h <= t[i].max) return t[i];
    return t[t.length - 1] || { name: "干净", patrol: 0, text: "" };
  }
  function addHeat(n) {
    if (!n) return S.polity.heat;
    ensurePolity();
    var before = heatTier().name;
    S.polity.heat = clamp(S.polity.heat + n, 0, 100);
    var after = heatTier().name;
    if (before !== after && after !== "干净") log("【风紧】" + after + "——" + heatTier().text, "warn");
    return S.polity.heat;
  }

  /* ---- 体面 ---- */
  function decencyTier() {
    ensurePolity();
    var v = S.polity.decency, t = D.decencyTiers || [];
    for (var i = 0; i < t.length; i++) if (v >= t[i].min) return t[i];
    return t[t.length - 1] || { name: "一般", favMul: 1, discount: 0 };
  }
  function addDecency(n) {
    if (!n) return S.polity.decency;
    ensurePolity();
    S.polity.decency = clamp(S.polity.decency + n, 0, 100);
    return S.polity.decency;
  }

  /* ---- 区域文化认同 ---- */
  function cultureOf(district) {
    ensurePolity();
    return clamp(S.polity.culture[district] || 0, 0, 100);
  }
  function cultureTierOf(district) {
    var v = cultureOf(district), t = D.cultureTiers || [];
    for (var i = 0; i < t.length; i++) if (v >= t[i].min) return t[i];
    return t[t.length - 1] || { name: "外人", chatBonus: 0, shopDiscount: 0, helpChance: 0 };
  }
  function addCulture(district, n) {
    if (!district || !n) return 0;
    ensurePolity();
    S.polity.culture[district] = clamp(cultureOf(district) + n, 0, 100);
    return S.polity.culture[district];
  }

  /* ---- 舆论 ---- */
  function opinionOf() { ensurePolity(); return clamp(S.polity.opinion || 0, -100, 100); }
  function addOpinion(n) {
    if (!n) return 0;
    ensurePolity();
    S.polity.opinion = clamp(opinionOf() + n, -100, 100);
    return S.polity.opinion;
  }

  /* ---- 势力值 / 区域民意 ---- */
  function powerOf(faction) {
    ensurePolity();
    if (S.polity.power[faction] != null) return clamp(S.polity.power[faction], 0, 100);
    var f = D.factions && D.factions[faction];
    return f ? f.power : 0;
  }
  function addPower(faction, n) {
    if (!faction || !n) return 0;
    ensurePolity();
    S.polity.power[faction] = clamp(powerOf(faction) + n, 0, 100);
    return S.polity.power[faction];
  }
  function moodOf(district) {
    ensurePolity();
    if (S.polity.mood[district] != null) return clamp(S.polity.mood[district], -100, 100);
    var p = D.polityDistrict && D.polityDistrict[district];
    return p ? p.mood : 0;
  }
  function addMood(district, n) {
    if (!district || !n) return 0;
    ensurePolity();
    S.polity.mood[district] = clamp(moodOf(district) + n, -100, 100);
    return S.polity.mood[district];
  }
  function orderOf(district) {
    var p = D.polityDistrict && D.polityDistrict[district];
    return p ? p.order : 50;
  }
  // 统一处理事件/选项里的政治后果
  function applyPolityFx(fx) {
    if (!fx) return;
    var k;
    if (fx.rep) for (k in fx.rep) addRep(k, fx.rep[k]);
    if (fx.rep2) for (k in fx.rep2) addRep(k, fx.rep2[k]);
    if (fx.heat) addHeat(fx.heat);
    if (fx.decency) addDecency(fx.decency);
    if (fx.opinion) addOpinion(fx.opinion);
    if (fx.power) for (k in fx.power) addPower(k, fx.power[k]);
    if (fx.mood) for (k in fx.mood) addMood(k, fx.mood[k]);
    if (fx.culture) for (k in fx.culture) addCulture(k, fx.culture[k]);
  }

  /* ---- 节日 ---- */
  /* 同一天可能有多个节日（清算日+放船日、开埠日+大罢工纪念日），
     所以这里返回数组；festivalToday() 保留为"取第一个"的兼容接口。 */
  function festivalsToday() {
    var list = D.festivals || [], out = [];
    for (var i = 0; i < list.length; i++) {
      var f = list[i];
      if (S.day >= f.day && S.day < f.day + (f.days || 1)) out.push(f);
    }
    return out;
  }
  function festivalToday() { return festivalsToday()[0] || null; }

  /* ================= 节日第二层：地点限时活动 =================
     到了节日这天，某些地点会多出一件「只有今天能做」的事。
     这里只提供「此地在今天有哪些活动」和「做一次」，UI 只负责画按钮。 */
  function festivalEventsHere() {
    var out = [];
    var fests = festivalsToday();
    for (var i = 0; i < fests.length; i++) {
      var list = (D.festivalEvents && D.festivalEvents[fests[i].id]) || [];
      for (var j = 0; j < list.length; j++) {
        if (list[j].loc === S.loc) {
          out.push({ festId: fests[i].id, festName: fests[i].name || "", idx: j, act: list[j].act });
        }
      }
    }
    return out;
  }

  /* 做一次节日活动。同一天同一项只算一次，避免刷状态。 */
  function festivalAct(festId, idx) {
    var list = (D.festivalEvents && D.festivalEvents[festId]) || [];
    var fe = list[idx];
    if (!fe) return false;
    if (!S.festDone) S.festDone = {};
    var key = S.day + "|" + festId + "|" + idx;
    if (S.festDone[key]) { log("（今天这件事已经做过了。）"); save(); return false; }
    S.festDone[key] = true;
    advance(0.5);
    if (fe.text) {
      /* 日志里要写中文节日名，不能把 settlement 这种 id 直接给玩家看 */
      var fname = "";
      var fl = D.festivals || [];
      for (var q = 0; q < fl.length; q++) { if (fl[q].id === festId) { fname = fl[q].name || ""; break; } }
      log("（" + (fname || festId) + " · " + fe.act + "）" + fe.text, "scene");
    }
    if (fe.fx) applyFX(fe.fx);
    save();
    return true;
  }

  /* ---- 每日结算 ---- */
  function polityTick() {
    ensurePolity();
    var P = S.polity, d = S.day;
    // 文化认同：在当前区域自然积累（上限 50 靠日常，往上要靠支线）
    var dist = (D.locations[S.loc] && D.locations[S.loc].district);
    if (dist && cultureOf(dist) < 50) addCulture(dist, 1);
    // 体面：穿正式/复古出门，慢慢养出来（上限 60）
    if ((S.style === "正式" || S.style === "复古") && P.decency < 60) addDecency(1);
    // 声望：30 天不接触，人情会淡（每月回 1 点）
    for (var f in P.rep) {
      var last = P.lastMeet[f] || 1;
      if (d - last > 30 && P.rep[f] !== 0) {
        P.rep[f] += P.rep[f] > 0 ? -1 : 1;
        if (Math.abs(P.rep[f]) < 1) P.rep[f] = 0;
      }
    }
    // 通缉度：连 quietN 天不碰灰，风声会松一点
    if (P._dirtySnap == null) P._dirtySnap = S.money;
    // 灰钱取消后，这里改为"这三天钱没暴涨"≈ 没接灰色大活
    if (S.money <= (P._dirtySnap || 0) && P.heat > 0) {
      P._quietDays = (P._quietDays || 0) + 1;
      if (P._quietDays >= 3) { addHeat(-1); P._quietDays = 0; }
    } else { P._quietDays = 0; }
    P._dirtySnap = S.money;
    // 民意向基准缓慢回归
    for (var dd in P.mood) {
      var base = (D.polityDistrict[dd] && D.polityDistrict[dd].mood) || 0;
      if (P.mood[dd] > base) P.mood[dd] = Math.max(base, P.mood[dd] - 1);
      else if (P.mood[dd] < base) P.mood[dd] = Math.min(base, P.mood[dd] + 1);
    }
    // 节日（同一天可能有两个：官方一个、民间一个）
    var fests = festivalsToday();
    for (var fi = 0; fi < fests.length; fi++) {
      var fest = fests[fi];
      if (S.flags["fest_" + fest.id]) continue;
      S.flags["fest_" + fest.id] = true;
      log("【" + fest.name + "】" + fest.text, "scene");
      // 习俗短句：每次节日随机抽一句，第二年不会一模一样
      var flines = (D.festivalLines || {})[fest.id];
      if (flines && flines.length) log("（" + pick(flines) + "）", "scene");
      if (fest.effects && fest.effects.mood) for (var fd in fest.effects.mood) addMood(fd, fest.effects.mood[fd]);
      if (fest.effects && fest.effects.culture) for (var fc in fest.effects.culture) addCulture(fc, fest.effects.culture[fc]);
      if (fest.fav) for (var fn in fest.fav) { if (S.met[fn]) addFav(fn, fest.fav[fn]); }
      if (fest.taboo) log("（" + fest.taboo + "）", "hint");
    }
  }

  /* ---- 状态系数与成功率（属性联动的核心） ---- */
  function stateFactor() {
    var st = S.stats;
    var v = 0.7 + ((st.体力 || 0) + (st.饱食 || 0) + (st.清洁 || 0)) / 300 - (st.压力 || 0) / 250;
    return clamp(v, 0.4, 1.1);
  }
  /* 统一判定：
     chance = 0.50 + (属性 - 难度)×0.08 + 好感加成 + 打扮加成 + 状态修正
     返回 { ok, roll, chance }，并调用 onSuccess/onFail */
  function tryAction(opt) {
    opt = opt || {};
    var lv = opt.skill ? (S.skills[opt.skill] || 0) : 0;
    var diff = opt.diff || 3;
    var npcBonus = (opt.npc && S.fav[opt.npc]) ? Math.min(0.12, fav(opt.npc) / 500) : 0;
    var dressB = (S.dressBonus || 0) * 0.06;
    var sf = (stateFactor() - 1) * 0.5;
    var chance = clamp(0.5 + (lv - diff) * 0.08 + npcBonus + dressB + sf, 0.05, 0.95);
    var roll = rnd();
    var ok = roll < chance;
    if (opt.log !== false) {
      log("（" + (opt.skill || "此") + " " + (ok ? "过关" : "失手") + "：成功率 " +
        Math.round(chance * 100) + "%，掷出 " + Math.round(roll * 100) + "）", "time");
    }
    if (ok && opt.onSuccess) opt.onSuccess();
    if (!ok && opt.onFail) opt.onFail();
    return { ok: ok, roll: Math.round(roll * 100) / 100, chance: Math.round(chance * 100) / 100 };
  }

  /* ---- 物价与抽成 ---- */
  function districtPriceMul(loc) {
    loc = loc || S.loc;
    var d = null;
    // 既接受地点 id（dock），也接受区域 id（oldharbor）
    if (D.polityDistrict && D.polityDistrict[loc]) d = loc;
    else {
      var L = D.locations && D.locations[loc];
      d = L && L.district;
    }
    var p = d && D.polityDistrict && D.polityDistrict[d];
    return (p && p.priceMul) || 1;
  }
  /* 季节性物价：同一件东西，夏天和冬天不是一个价。
     cat: "meal"（一顿饭）/ "sea"（海鲜）/ "cloth"（衣服）；不传就是 1，不影响任何老调用。 */
  function priceMulOf(cat) {
    var mul = 1, note = "";
    var sea = (D.priceSeason || {})[seasonOf(S.day)];
    if (sea && sea[cat] != null) { mul = sea[cat]; note = sea.note || ""; }
    (D.priceEvents || []).forEach(function (ev) {
      var hit = false;
      if (ev.day != null) {
        var sp = ev.span || 1;
        hit = S.day >= ev.day - sp && S.day <= ev.day + sp;
      } else if (ev.from != null) {
        hit = S.day >= ev.from && S.day <= ev.to;
      }
      if (!hit) return;
      if (ev[cat] != null) mul *= ev[cat];
      if (ev.note) note = ev.note;
    });
    return { mul: Math.round(mul * 100) / 100, note: note };
  }

  function priceNoteToday() {
    var m = priceMulOf("meal");
    var s2 = priceMulOf("sea");
    var parts = [];
    if (m.note) parts.push(m.note);
    if (s2.note && s2.note !== m.note) parts.push(s2.note);
    return parts.join("\n");
  }

  /* 一顿饭的价钱：随季节浮动，但穷的时候压到最低档——
     不然「冬天菜贵 × 没找到活」会把人直接饿死，那不是难度，是死锁。 */
  function mealPrice() {
    var R = D.priceRule || {};
    var base = R.mealBase || 15;
    var p = Math.round(base * priceMulOf("meal").mul);
    p = Math.max(R.mealMin || 9, Math.min(R.mealMax || 26, p));
    if (S.money < (R.poorLine || 40)) p = Math.min(p, R.mealMin || 9);
    return p;
  }

  function priceOf(base, loc, cat) {
    var mul = districtPriceMul(loc);
    if (cat) mul *= priceMulOf(cat).mul;
    return Math.max(1, Math.round((base || 0) * mul));
  }
  // 势力抽成：在谁的地盘打工，就得分谁一口
  function jobCutOf(job) {
    if (!job) return { rate: 0, faction: null, cut: 0 };
    var rules = (D.econRules && D.econRules.cut) || {};
    var c = rules[job.loc];
    if (!c) return { rate: 0, faction: null, cut: 0 };
    var rate = c.rate;
    if (repOf(c.faction) >= 50) rate = rate * 0.5;   // 自己人，抽得轻
    return { rate: rate, faction: c.faction, cut: Math.round((job.pay || 0) * rate) };
  }

  /* ============================================================
     传导机制（data_relay.js）
     ------------------------------------------------------------
     一件事要传下去，必须过三道闸门：
       ① 话题闸门 —— 目标圈子关心这个 kind 吗（D.relayTopics）
       ② 分量闸门 —— 按圈子的 gossip 概率掷一次（越日常越传不动）
       ③ 渠道闸门 —— 圈内成员可传；跨圈必须经过桥（D.relayBridges）
     传三层必失真：每个传播者按自己的立场改写（D.relayDistort）。
     白叔只收四类事（D.relayBaishuFilter），其余到他那一步就断。
     ============================================================ */

  function relayCircleOf(npcId) {
    var cs = D.relayCircles || {};
    for (var k in cs) if (cs[k].members && cs[k].members.indexOf(npcId) >= 0) return k;
    return null;
  }
  function relayBridgeOf(npcId) {
    var bs = D.relayBridges || [];
    for (var i = 0; i < bs.length; i++) if (bs[i].npc === npcId) return bs[i];
    return null;
  }
  function relayCirclesInterested(kind) {
    return (D.relayTopics && D.relayTopics[kind]) || [];
  }

  /* ============================================================
     确定性传导（data_relay2.js）
     ------------------------------------------------------------
     每条事件自带 chain：传几层、传给谁、在哪断，都是设计好的。
     不用概率抽圈子——那是上一版的错误（把传导做成了随机事件）。

     白叔不是"终点"，是"闸门"：
       · directToBaishu / self 的链，他能直接知道
       · 其他链即使传到他门口，若 kind 不在四类（money/iron/threat/own）内，
         他也当没听见，不记 flag
     ============================================================ */

  /* 找一条链 */
  function relayChainOf(id) {
    var list = D.relayChains || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    // 兼容旧模板 id（help_move / carry_goods 等）
    var legacyMap = {
      help_move: 'rl_help_stranger', work_shift: 'rl_formal_at_dock',
      help_moer_win: 'rl_help_moer', carry_goods: 'rl_carry_dock',
      change_car: 'rl_repair_tune', blackmarket_hands: 'rl_blackmarket_fight',
      school_fight: 'rl_school_fight', touch_beijing: 'rl_hit_beijing',
      find_ledger: 'rl_dig_ledger'
    };
    if (legacyMap[id]) return relayChainOf(legacyMap[id]);
    return null;
  }

  /* 跑一条链。返回 { id, level, kind, hops, reachedBaishu, note }
     每一跳按 delay 排到未来的某一天 —— 玩家要过几天才"听说"。 */
  function relayRun(chainId, opts) {
    opts = opts || {};
    var C = relayChainOf(chainId);
    if (!C) return null;

    S.relayFeed = S.relayFeed || [];
    S.relayPending = S.relayPending || [];

    var hops = [], reachedBaishu = false;
    (C.chain || []).forEach(function (h) {
      if (opts.silent) return;
      var dueDay = S.day + (h.delay || 0);
      var text = h.text || C.text;
      // 跳到白叔门口：先看闸门
      var isBaishu = (h.npc === 'baishu');
      // toBaishu: 这一跳的信息会送到白叔桌上（即使说话的人不是他本人）
      var goesToBaishu = isBaishu || h.toBaishu;
      var gateOK = !!(D.baishuGate && D.baishuGate[C.kind]);
      if (goesToBaishu && !gateOK) {
        // 传到了，但白叔不记 —— 这一跳等于断在门口
        return;
      }
      if (goesToBaishu && gateOK) reachedBaishu = true;
      hops.push({
        npc: h.npc,
        day: dueDay,
        text: text,
        from: h.from || null
      });
      S.relayPending.push({
        npc: h.npc, dueDay: dueDay, text: text,
        kind: C.kind, level: C.level, chainId: C.id
      });
    });

    // 白叔真的知道了（且 kind 在四类里）→ 留 flag
    if (reachedBaishu) S.flags['baishu_knows_' + C.kind] = true;
    if (C.effects && C.effects.flag) S.flags[C.effects.flag] = true;
    if (C.effects && C.effects.baishuImpressed) S.flags.baishu_impressed = true;

    return {
      id: C.id, level: C.level, kind: C.kind,
      hops: hops, reachedBaishu: reachedBaishu,
      note: C.note || '',
      reachedNpcs: hops.map(function (x) { return x.npc; })
    };
  }

  /* 把到期的那条风声放进 feed（beginDay 调用） */
  function relayTick() {
    S.relayPending = S.relayPending || [];
    S.relayFeed = S.relayFeed || [];
    var keep = [];
    for (var i = 0; i < S.relayPending.length; i++) {
      var p2 = S.relayPending[i];
      if (p2.dueDay <= S.day) {
        var nm = (D.npcs[p2.npc] || {}).name || p2.npc;
        S.relayFeed.unshift({
          day: p2.dueDay, kind: p2.kind, level: p2.level,
          text: p2.text, via: nm
        });
      } else keep.push(p2);
    }
    S.relayPending = keep;
    while (S.relayFeed.length > 6) S.relayFeed.pop();
  }

  /* 兼容旧接口：relayPublish 转调 relayRun */
  function relayPublish(tplId, opts) {
    var r = relayRun(tplId, opts);
    return r || { id: tplId, hops: [], reachedBaishu: false, missing: true };
  }

  /* 按模板 id 批量（给测试与调试） */
  function relaySim(tplId, times) {
    var out = [];
    for (var i = 0; i < (times || 20); i++) out.push(relayRun(tplId, { silent: false }));
    return out;
  }

  /* 让所有未到期的风声立即到期（调试用） */
  function relayFlush() {
    S.relayPending = S.relayPending || [];
    S.relayPending.forEach(function (x) { x.dueDay = Math.min(x.dueDay, S.day); });
    relayTick();
  }

  /* 按模板 id 批量（给测试与调试） */
  function relaySim(tplId, times) {
    var out = [];
    for (var i = 0; i < (times || 20); i++) out.push(relayPublish(tplId));
    return out;
  }

  /* UI：城里的风声 */
  function relayFeedView() { return (S.relayFeed || []).slice(0, 5); }

  /* 白叔现在记住了什么（供剧情差分） */
  function baishuKnows(kind) { return !!(S.flags && S.flags["baishu_knows_" + kind]); }

  /* ============================================================
     主动追问（data_infolayer.js）
     ------------------------------------------------------------
     信息不是"打听到"的，是"问出来"的。
     没问，他们不会主动说；问错了，他们也不会说。
     ============================================================ */
  function ensureKnowledge() { if (!S.knowledge) S.knowledge = {}; }

  /* 这个人现在能被问什么 */
  /* 追问的前置条件：支持 clueCount（"线索攒到 N 条"），其余交给 checkReq */
  function askWhenOK(when) {
    if (!when) return true;
    var w = {}, hasClueCount = false, need = 0;
    for (var k in when) {
      if (k === "clueCount") { hasClueCount = true; need = when[k]; }
      else w[k] = when[k];
    }
    if (hasClueCount && (S.mainClues || []).length < need) return false;
    for (var k2 in w) { if (!checkReq((function () { var o = {}; o[k2] = w[k2]; return o; })()).ok) return false; }
    return true;
  }

  function askTopicsOf(npcId) {
    var out = [];
    var list = (D.askTopics || {})[npcId] || [];
    for (var i = 0; i < list.length; i++) {
      var t = list[i];
      if (t.once && S.flags["ask_" + t.id]) continue;
      if (!askWhenOK(t.when)) continue;
      out.push({ id: t.id, label: t.label });
    }
    /* 通用话题：问家里的事。
       ⚠️ 只给「真的知道点什么」的人（信息层级 ≥1，共 18 人）。
       以前是每个人都能问——111 个 lv0 的人也能被问「你知道我父母的事吗」，
       主角像个逢人就打听的傻子，这件事也变成了全城皆知的八卦。
       问法按层级递进：不熟的人面前只探半句，别一开口就掀底。 */
    var _ie = (typeof D.infoLevelOf === "function") ? D.infoLevelOf(npcId) : { lv: 0 };
    var _PL = {
      1: "问：我家里的事，你听说过什么",
      2: "问：当年这条街上的事",
      3: "问：那件事，你知道多少",
      4: "问：我父母的事"
    };
    /* 知道点什么的人：好感 10 就够开口。
       什么都不知道的人：要好感 60 才问得出口——那是「问朋友」，朋友答「不知道」。
       陌生人面前问这个，是失礼，也不像主角会做的事。 */
    var _askOK = (_ie.lv >= 1) ? (fav(npcId) >= 10) : (fav(npcId) >= 60);
    if (S.met[npcId] && _askOK && !S.flags["ask_parents_" + npcId]) {
      out.push({ id: "__parents", label: _PL[_ie.lv] || _PL[1] });
    }
    return out;
  }

  /* 问这个人这件事 */
  function askNpc(npcId, topicId) {
    var npc = D.npcs[npcId];
    if (!npc) return false;
    var pr = (npc.gender === "女") ? "她" : "他";
    if (!S.met[npcId]) { log("（你还没跟" + pr + "说过话。）", "hint"); save(); return false; }
    var avail = askTopicsOf(npcId);
    var found = null;
    for (var k = 0; k < avail.length; k++) if (avail[k].id === topicId) found = avail[k];
    if (!found) { log("（这话现在问不出口。）", "hint"); save(); return false; }

    advance(0.2);

    /* ---- 通用：问父母，按信息层级作答 ---- */
    if (topicId === "__parents") {
      ensureKnowledge();
      var e = D.infoLevelOf(npcId);
      var L = D.infoLayers[e.lv] || D.infoLayers[0];
      S.flags["ask_parents_" + npcId] = true;
      log("你问起父母的事。", "scene");
      if (e.lv >= 4) {
        log(e.say || e.know, "npc");
      } else {
        log(L.ask || L.line, "npc");
      }
      /* B1 修复：父母话题的回答同样要落到面板上 */
      ui.npcLine = npc.name + "：" + (e.lv >= 4 ? (e.say || e.know) : (L.ask || L.line));
      if (e.limit) log("（" + e.limit + "）", "hint");
      S.knowledge[npcId] = { lv: e.lv, know: e.know, limit: e.limit, day: S.day };
      // 被问过的人会记住：这事有人问
      if (e.lv >= 2) { try { relayRun("rl_ask_iron"); } catch (err) {} }
      save();
      return true;
    }

    /* ---- 专属话题 ---- */
    var t = null;
    var list = (D.askTopics || {})[npcId] || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === topicId) t = list[i];
    if (!t) return false;
    if (!askWhenOK(t.when)) { log("（这话现在问不出口。）", "hint"); save(); return false; }

    S.flags["ask_" + t.id] = true;
    /* set 可以是字符串，也可以是数组：问一句话同时记两件事很常见
       （比如「问过秤」同时等于「开始打听失踪的人」）。 */
    if (t.set) {
      if (Array.isArray(t.set)) t.set.forEach(function (x) { S.flags[x] = true; });
      else S.flags[t.set] = true;
    }
    log("你问起这件事。", "scene");
    log(t.text, "npc");
    /* B1 修复：追问的回答以前只进日志，NPC 面板的 npc-line 不渲染，
       近况栏又故意过滤 kind==="npc"，导致回答从头到尾没有任何界面展示过。 */
    ui.npcLine = npc.name + "：" + t.text + (t.note ? "\n（" + t.note + "）" : "");
    if (t.note) log(t.note, "hint");
    if (t.give) {
      try {
        // "doc:xxx" 给文书，其余当消息 id
        if (String(t.give).indexOf("doc:") === 0) docFind(String(t.give).slice(4));
        else gainIntel(t.give);
      } catch (err) {}
    }
    if (t.giveDoc) { try { docFind(t.giveDoc); } catch (err) {} }
    if (t.fav) { for (var fn in t.fav) { if (S.met[fn]) addFav(fn, t.fav[fn]); } }
    // 关键话题会往外传（问过秤、问过老鬼，风声会走）
    if (t.id === "t_scale_3") { try { relayRun("rl_dig_ledger"); } catch (err) {} }
    if (t.id === "t_ghost_2" || t.id === "t_lin_2") { try { relayRun("rl_ask_iron"); } catch (err) {} }
    save();
    return true;
  }

  /* ============================================================
     文书痕迹（data_doc.js）
     ------------------------------------------------------------
     卢先生永远不出场。玩家能碰到他的唯一方式，是他的纸。
     八份文书散在城里，没有一份是答案——拼起来才是。
     ============================================================ */
  function ensureDocs() { if (!S.docs) S.docs = {}; }

  /* 拿到一份文书 */
  function docFind(id, quiet) {
    ensureDocs();
    var def = null;
    (D.docTraces || []).forEach(function (d) { if (d.id === id) def = d; });
    if (!def) return false;
    if (S.docs[id]) return false;
    // 先记下加入前的结论数，否则前后都算在"已加入"之后，永远相等
    var before = docConclusionCount();
    S.docs[id] = { day: S.day, name: def.name };
    if (!quiet) {
      log("（文书 · " + def.name + "）" + def.text, "scene");
      if (def.insight) log("（" + def.insight + "）", "hint");
    }
    // 拿到新文书时，看有没有解锁新的结论
    var after = docConclusionCount();
    if (after > before) {
      var c = D.docConclusions[after - 1];
      if (c) log("（你把这些纸摊在一起，忽然想通一件事——" + c.title + "）", "hint");
    }
    return true;
  }

  /* 按来源找一份还没拿到的（用于"办事时顺手瞥见"） */
  function docFindBySrc(src, chance) {
    ensureDocs();
    var pool = (D.docTraces || []).filter(function (d) {
      return d.src === src && !S.docs[d.id];
    });
    if (!pool.length) return false;
    if (chance != null && rnd() >= chance) return false;
    return docFind(pick(pool).id);
  }

  /* 已经有几份 */
  function docCount() { ensureDocs(); return Object.keys(S.docs).length; }

  /* 按门槛算，已解锁几条结论 */
  function docConclusionCount() {
    ensureDocs();
    var n = docCount(), c = 0;
    (D.docConclusions || []).forEach(function (x) { if (n >= x.need) c++; });
    return c;
  }

  /* 全部已解锁的结论 */
  function docConclusionList() {
    ensureDocs();
    var n = docCount();
    return (D.docConclusions || []).filter(function (x) { return n >= x.need; });
  }

  /* 拼图视图（给 UI） */
  function docView() {
    ensureDocs();
    var got = [], missing = [];
    (D.docTraces || []).forEach(function (d) {
      if (S.docs[d.id]) got.push({ id: d.id, name: d.name, how: d.how, text: d.text, insight: d.insight, lv: d.lv, day: S.docs[d.id].day });
      else missing.push({ id: d.id, name: d.name, how: d.how, lv: d.lv });
    });
    // 缺的那几份不显示名字，只显示"还有几份没找到"和模糊提示
    return {
      got: got,
      missingCount: missing.length,
      total: (D.docTraces || []).length,
      conclusions: docConclusionList(),
      nextNeed: (function () {
        var n = docCount();
        var c = D.docConclusions || [];
        for (var i = 0; i < c.length; i++) if (n < c[i].need) return c[i].need - n;
        return 0;
      })(),
      complete: docCount() >= (D.docTraces || []).length
    };
  }

  /* 看那份永远看不到的办公桌（凑齐八份后解锁） */
  function docLastLook() {
    ensureDocs();
    if (docCount() < (D.docTraces || []).length) {
      log("（你还没有足够的纸。）", "hint"); save(); return false;
    }
    if (S.flags.doc_last_seen) { log("（你已经看过一次了。）", "hint"); save(); return false; }
    S.flags.doc_last_seen = true;
    log(D.docLast.text, "scene");
    save();
    return true;
  }

    /* 你现在知道谁掌握什么（给 UI 一张拼图） */
  function knowledgeView() {
    ensureKnowledge();
    var out = [];
    for (var id in S.knowledge) {
      var k = S.knowledge[id], n = D.npcs[id];
      out.push({ id: id, name: n ? n.name : id, lv: k.lv, know: k.know, limit: k.limit, day: k.day });
    }
    out.sort(function (a, b) { return b.lv - a.lv; });
    return out;
  }

  /* 总共有几个层级的人被你问过 */
  function knowledgeDepth() {
    var seen = {}, n = 0;
    for (var id in (S.knowledge || {})) { var lv = S.knowledge[id].lv; if (!seen[lv]) { seen[lv] = 1; n++; } }
    return n;
  }

  /* ============================================================
     灰色玩法（data_gray2.js）
     ------------------------------------------------------------
     五级身份光谱：学生 → 打零工的 → 混熟的 → 说得上话的 → 有位置的。
     级别不显示在 UI 上（文档要求）。主角永远到不了"老大"。
     ============================================================ */
  function ensureGray() {
    if (!S.gray) S.gray = { gigs: 0, risks: 0, level: 0, done: {} };
    if (S.gray.gigs == null) S.gray.gigs = 0;
    if (S.gray.risks == null) S.gray.risks = 0;
    if (S.gray.level == null) S.gray.level = 0;
    if (!S.gray.done) S.gray.done = {};
    if (!S.intel) S.intel = {};
  }

  /* 当前身份等级：由"做过的活 + 圈内好感"推导，不单独存 */
  function grayLevel() {
    ensureGray();
    var g = S.gray, L = 0;
    if (g.gigs >= 3) L = 1;
    var favMax = 0;
    var repMap = (S.polity && S.polity.rep) ? S.polity.rep : {};
    for (var f in repMap) favMax = Math.max(favMax, repMap[f]);
    if (L >= 1 && favMax >= 40) L = 2;
    if (L >= 2 && g.risks >= 3 && favMax >= 60) L = 3;
    if (L >= 3 && favMax >= 70 && (S.flags.grayTrusted || S.flags.routeChosen)) L = 4;
    g.level = L;
    return L;
  }

  /* 这一级能做什么（给 UI 用；级别数字不显示） */
  function grayCan() {
    var L = grayLevel(), d = (D.grayLadder || [])[L];
    return d ? d.can : "只能看";
  }

  /* 能接这个活吗。
     0 级也能接零活——否则"完成 3 次零活才能升 1 级"会锁死（0 级接不了→永远升不了）。
     0 级接零活 = 试水；升到 1 级才算真的混进去了。 */
  function grayJobCheck(job) {
    if (!job) return { ok: false, why: "没有这个活" };
    ensureGray();
    var L = grayLevel();
    if (job.kind === "risk" && L < 2) return { ok: false, why: "这种活，得先混熟。" };
    if (job.skill && job.reqSkill && skillLv(job.skill) < job.reqSkill) {
      return { ok: false, why: "需要" + job.skill + " ≥" + job.reqSkill };
    }
    return { ok: true };
  }

  /* 接活：判定 → 收益 → 代价 → 钩子 */
  function grayJobTake(jobId) {
    ensureGray();
    var job = null, list = D.grayJobs || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === jobId) job = list[i];
    if (!job) { log("（没有这个活。）"); save(); return false; }
    if (job.loc && job.loc !== S.loc) { log("（这里接不了这个活。）"); save(); return false; }
    var chk = grayJobCheck(job);
    if (!chk.ok) { log("（" + chk.why + "）", "hint"); save(); return false; }
    if (blockedByState()) { save(); return false; }
    advance(job.hours || 2);
    var lv = job.skill ? skillLv(job.skill) : 1;
    var chance = clamp(0.5 + (lv - (job.diff || 1)) * 0.08 + stateFactor() * 0.15, 0.15, 0.95);
    var ok = rnd() < chance;
    var pay = ri(job.pay[0], job.pay[1]);
    if (!ok) pay = Math.floor(pay * 0.4);
    moneySafe(S.money + pay);
    if (job.cost) {
      if (job.cost.heat) addHeat(job.cost.heat);
      if (job.cost.decency) addDecency(job.cost.decency);
      if (job.cost["压力"]) S.stats["压力"] = clamp(S.stats["压力"] + job.cost["压力"], 0, 100);
      if (job.cost["体力"]) S.stats["体力"] = clamp(S.stats["体力"] + job.cost["体力"], 0, 100);
    }
    // 计数按"做过"算，不按"成功"算——体力花了就是干了，钱多钱少看运气。
    // 否则判定一失手就不计数，"完成 3 次零活"会变成要刷很多次。
    if (job.kind === "gig") S.gray.gigs++;
    else S.gray.risks++;
    S.gray.done[job.id] = (S.gray.done[job.id] || 0) + 1;
    if (job.skill) growSkill(job.skill, 0.2);
    var head = ok ? ("你在「" + job.name + "」干完了") : ("「" + job.name + "」出了点岔子，只拿到一部分");
    log(head + "，拿到 " + moneyText(pay) + "。" + (job.hook ? ("\n" + job.hook) : ""), "npc");
    if (job.kind === "risk") {
      try { relayPublish(job.loc === "dock" ? "rl_carry_dock" : "rl_blackmarket_fight"); } catch (e) {}
    }
    grayLevel();
    save();
    return ok;
  }

  /* 本地点能接的活（给 UI） */
  function grayJobsHere() {
    var out = [];
    (D.grayJobs || []).forEach(function (j) {
      if (j.loc !== S.loc) return;
      var chk = grayJobCheck(j);
      out.push({
        id: j.id, name: j.name, kind: j.kind, desc: j.desc,
        hours: j.hours, pay: j.pay, skill: j.skill, ok: chk.ok, why: chk.why,
        done: (S.gray && S.gray.done && S.gray.done[j.id]) || 0
      });
    });
    return out;
  }

  /* ============================================================
     高级身份：办事（data_deal.js）
     ------------------------------------------------------------
     3 级起能替人办事/压事，4 级能担保/让人给面子。
     和打工的区别：打工花时间换钱，办事花位置换人情。
     ============================================================ */
  function dealById(id) {
    var out = null;
    (D.grayDeals || []).forEach(function (d) { if (d.id === id) out = d; });
    return out;
  }

  /* 这个活现在能不能接（等级 + 地点 + 状态） */
  function dealCheck(d) {
    if (!d) return { ok: false, why: "没有这件事" };
    var L = grayLevel();
    if (L < (d.lv || 3)) {
      return { ok: false, why: "你现在还办不了这种事（要 " + (d.lv || 3) + " 级）" };
    }
    if (d.loc && d.loc !== S.loc) return { ok: false, why: "这件事不在这里" };
    if (S.flags["deal_done_" + d.id]) return { ok: false, why: "这件事已经办过了" };
    if (d.from && !S.met[d.from]) return { ok: false, why: "你还不认识开口的那个人" };
    return { ok: true };
  }

  /* 这里现在能办的事（给 UI） */
  function grayDealsHere() {
    var out = [];
    (D.grayDeals || []).forEach(function (d) {
      if (d.loc !== S.loc) return;
      var c = dealCheck(d);
      out.push({
        id: d.id, name: d.name, kind: d.kind, lv: d.lv, desc: d.desc,
        hours: d.hours, ok: c.ok, why: c.why,
        kindName: (D.dealKinds && D.dealKinds[d.kind] ? D.dealKinds[d.kind].name : d.kind)
      });
    });
    return out;
  }

  /* 办一件事 */
  function grayDealTake(id) {
    ensureGray();
    var d = dealById(id);
    var c = dealCheck(d);
    if (!c.ok) { log("（" + c.why + "）", "hint"); save(); return false; }
    if (blockedByState()) { save(); return false; }

    /* 先给他看"对方开口说了什么" */
    log(d.brief || d.desc, "scene");

    advance(d.hours || 2);
    var lv = d.skill ? skillLv(d.skill) : 1;
    var chance = clamp(0.45 + (lv - (d.diff || 2)) * 0.09 + stateFactor() * 0.15
      + (S.dressBonus || 0) * 0.05, 0.15, 0.92);
    var ok = rnd() < chance;
    var R = ok ? d.ok : d.fail;

    /* 代价（不论成败都要付） */
    if (d.cost) {
      if (d.cost.heat) addHeat(d.cost.heat);
      if (d.cost.decency) addDecency(d.cost.decency);
      if (d.cost.压力) S.stats.压力 = clamp(S.stats.压力 + d.cost.压力, 0, 100);
      if (d.cost.体力) S.stats.体力 = clamp(S.stats.体力 + d.cost.体力, 0, 100);
    }
    if (R.heat) addHeat(R.heat);
    if (R.decency) addDecency(R.decency);

    /* 钱 */
    var money = R.money || d.money || 0;
    var shortBy = 0;
    if (money < 0 && (S.money + money) < 0) { shortBy = -(S.money + money); }  // 不够付
    if (money) moneySafe(S.money + money);
    if (d.risk && !ok) moneySafe(S.money - d.risk);   // 担保失败要赔

    /* 好感 / 声望 */
    if (R.fav) for (var f in R.fav) { if (S.met[f]) addFav(f, R.fav[f]); }
    if (R.rep) for (var r in R.rep) addRep(r, R.rep[r]);

    /* flag */
    if (R.flag) S.flags[R.flag] = true;
    if (shortBy > 0) S.flags["deal_debt"] = (S.flags["deal_debt"] || 0) + shortBy;
    S.flags["deal_done_" + d.id] = ok ? "ok" : "fail";
    if (d.kind === "guarantee") S.gray.risks++; else S.gray.gigs++;

    /* 结算：钱 + 结果文本 */
    var head = money > 0 ? "（+" + Math.floor(money) + " 元）"
      : money < 0 ? "（" + Math.floor(money) + " 元）" : "";
    if (shortBy > 0) head += "（你身上的钱不够，差 " + Math.floor(shortBy) + " 元——这笔欠着。）";
    // 担保类不是"办没办成"的问题，是"你担不担"的问题，所以不加失败前缀
    var prefix = (!ok && d.kind !== "guarantee") ? "（没办成）" : "";
    log(prefix + R.text + (head ? "\n" + head : ""), "npc");
    if (d.hook) log(d.hook, "hint");

    /* 压事/担保会走风声——这种事一定有人看见 */
    try {
      if (d.kind === "suppress") relayPublish("rl_blackmarket_fight");
      else if (d.kind === "guarantee") relayPublish("rl_dig_ledger");
      else if (d.kind === "face") relayPublish("rl_blackmarket_fight");
    } catch (err) {}

    grayLevel();
    save();
    return ok;
  }

  /* 办事统计（给 UI 显示身份的分量） */
  function dealStats() {
    ensureGray();
    var n = 0, ok = 0, byKind = {};
    (D.grayDeals || []).forEach(function (d) {
      var st = S.flags["deal_done_" + d.id];
      if (!st) return;
      n++; if (st === "ok") ok++;
      byKind[d.kind] = (byKind[d.kind] || 0) + 1;
    });
    return { done: n, ok: ok, byKind: byKind, total: (D.grayDeals || []).length };
  }

    /* 收到一条消息（不卖钱，是钥匙） */
  function gainIntel(id) {
    ensureGray();
    var def = null;
    (D.intelDefs || []).forEach(function (d) { if (d.id === id) def = d; });
    if (!def) return false;
    if (S.intel[id]) return false;
    S.intel[id] = { day: S.day, name: def.name };
    log("（消息 · " + def.name + "）" + def.text, "scene");
    return true;
  }

  function hasIntel(id) { return !!(S.intel && S.intel[id]); }
  function intelList() {
    var out = [];
    for (var id in (S.intel || {})) {
      var d = null;
      (D.intelDefs || []).forEach(function (x) { if (x.id === id) d = x; });
      if (d) out.push({ id: id, name: d.name, text: d.text, unlock: d.unlock, day: S.intel[id].day });
    }
    return out;
  }

  /* ============================================================
     银行（data_bank.js）
     ------------------------------------------------------------
     存钱：月息 1.5%，30 天结算
     借钱：有抵押 2% / 有存款记录 3% / 都没有 → 借不到
     查账：能看到不该看的，代价是通缉 +1
     ============================================================ */
  function ensureBank() {
    if (!S.bank) S.bank = { deposit: 0, loan: 0, loanRate: 0, loanDay: 0, lastSettle: 0, history: [] };
    if (S.bank.deposit == null) S.bank.deposit = 0;
    if (S.bank.loan == null) S.bank.loan = 0;
    if (S.bank.loanRate == null) S.bank.loanRate = 0;
    if (S.bank.lastSettle == null) S.bank.lastSettle = S.day;
    if (!S.bank.history) S.bank.history = [];
  }

  /* 存款结算：每 30 天给一次利息 */
  function bankSettle() {
    ensureBank();
    var B = S.bank, R = D.bankRules || {};
    var gap = S.day - (B.lastSettle || 0);
    if (gap < (R.settleDays || 30)) return 0;
    var periods = Math.floor(gap / (R.settleDays || 30));
    var interest = 0;
    for (var i = 0; i < periods; i++) {
      var add = Math.floor(B.deposit * (R.depositRate || 0.015));
      if (add <= 0) break;
      B.deposit += add;
      interest += add;
    }
    B.lastSettle = S.day;
    if (interest > 0) {
      log("【银行】这几个月存款利息到账：+" + moneyText(interest) + "。现在账上有 " + moneyText(B.deposit) + "。", "time");
    }
    // 贷款计息
    if (B.loan > 0) {
      var ladd = Math.floor(B.loan * (B.loanRate || 0.03) * periods);
      if (ladd > 0) {
        B.loan += ladd;
        log("【银行】贷款利息滚进来了：+" + moneyText(ladd) + "。现在还欠 " + moneyText(B.loan) + "。", "warn");
      }
    }
    return interest;
  }

  /* 存钱 */
  function bankDeposit(amount) {
    ensureBank();
    var R = D.bankRules || {};
    amount = Math.floor(amount || 0);
    if (amount <= 0) { log("（存多少？）"); save(); return false; }
    if (amount < (R.minDeposit || 50)) { log("（最少存 ¥" + (R.minDeposit || 50) + "。）"); save(); return false; }
    if (S.money < amount) { log("（钱不够。）"); save(); return false; }
    advance(0.5, { noDecay: true });
    moneySafe(S.money - amount);
    S.bank.deposit += amount;
    S.bank.history.unshift({ day: S.day, type: "存", amount: amount });
    log("你把 " + moneyText(amount) + " 存了进去。柜台后面的人数了两遍，记在本子上。现在账上有 " + moneyText(S.bank.deposit) + "。");
    // 有存款记录 → 解锁无抵押贷款
    if (S.bank.deposit >= 200) S.flags.bankRecord = true;
    save(); return true;
  }

  /* 取钱 */
  function bankWithdraw(amount) {
    ensureBank();
    amount = Math.floor(amount || 0);
    if (amount <= 0) { log("（取多少？）"); save(); return false; }
    if (S.bank.deposit < amount) { log("（账上只有 " + moneyText(S.bank.deposit) + "。）"); save(); return false; }
    /* 身上的钱有上限（99999）。以前是先全扣存款、再 clamp 身上的钱，
       超出上限的那一截就凭空没了——玩家取一次款少几万。 */
    var room = 99999 - S.money;
    if (room <= 0) {
      log("（身上带不了更多了。先花掉一些，或者就让它存在账上。）");
      save(); return false;
    }
    if (amount > room) {
      log("（身上最多还能带 " + moneyText(room) + "。这次先取这么多。）");
      amount = room;
    }
    advance(0.5, { noDecay: true });
    S.bank.deposit -= amount;
    moneySafe(S.money + amount);
    S.bank.history.unshift({ day: S.day, type: "取", amount: amount });
    log("你取了 " + moneyText(amount) + "。账上还剩 " + moneyText(S.bank.deposit) + "。");
    save(); return true;
  }

  /* 能不能借、能借多少 */
  function bankLoanOptions() {
    ensureBank();
    var R = D.bankRules || {};
    var out = [];
    var hasCollateral = hasBankCollateral();
    (R.loans || []).forEach(function (L) {
      var ok = true, why = "";
      if (L.needCollateral && !hasCollateral) { ok = false; why = "没有可押的东西"; }
      if (L.needRecord && !S.flags.bankRecord) { ok = false; why = "账上没有存款记录"; }
      if (L.limit <= 0) { ok = false; why = "不符合条件"; }
      if (ok && S.bank.loan > 0) { ok = false; why = "旧账还没还清"; }
      out.push({ id: L.id, name: L.name, rate: L.rate, limit: L.limit, desc: L.desc, ok: ok, why: why });
    });
    return out;
  }

  function hasBankCollateral() {
    var R = D.bankRules || {};
    var list = R.collateral || [];
    for (var i = 0; i < list.length; i++) {
      for (var j = 0; j < (S.wardrobe || []).length; j++) {
        if (S.wardrobe[j].id === list[i]) return true;
      }
    }
    return false;
  }

  /* 借钱 */
  function bankBorrow(loanId, amount) {
    ensureBank();
    var opts = bankLoanOptions();
    var pickOpt = null;
    for (var i = 0; i < opts.length; i++) if (opts[i].id === loanId) pickOpt = opts[i];
    if (!pickOpt) { log("（没有这一档。）"); save(); return false; }
    if (!pickOpt.ok) { log("（" + pickOpt.name + "：" + pickOpt.why + "。）"); save(); return false; }
    amount = Math.floor(amount || pickOpt.limit);
    if (amount > pickOpt.limit) amount = pickOpt.limit;
    if (amount <= 0) { log("（借多少？）"); save(); return false; }
    advance(1, { noDecay: true });
    S.bank.loan = amount;
    S.bank.loanRate = pickOpt.rate;
    S.bank.loanDay = S.day;
    moneySafe(S.money + amount);
    S.bank.history.unshift({ day: S.day, type: "借", amount: amount });
    log("你借了 " + moneyText(amount) + "，月息 " + Math.round(pickOpt.rate * 100) + "%。何经理把单子推过来，说：「按日子算，一天都不少。」", "npc");
    save(); return true;
  }

  /* 还钱 */
  function bankRepay() {
    ensureBank();
    if (S.bank.loan <= 0) { log("（你不欠银行钱。）"); save(); return false; }
    if (S.money < S.bank.loan) { log("（你手上不够 " + moneyText(S.bank.loan) + "。）"); save(); return false; }
    advance(0.5, { noDecay: true });
    var paid = S.bank.loan;
    moneySafe(S.money - paid);
    S.bank.loan = 0; S.bank.loanRate = 0;
    S.bank.history.unshift({ day: S.day, type: "还", amount: paid });
    log("你把 " + moneyText(paid) + " 还清了。何经理在单子上划了一道，划得很用力。");
    save(); return true;
  }

  /* 查账：能看到不该看的，但会涨通缉 */
  function bankAudit() {
    ensureBank();
    var R = D.bankRules || {};
    advance(1, { noDecay: true });
    addHeat(R.auditHeat || 1);
    var got = rnd() < (R.auditChanceGood || 0.35);
    if (got) {
      var line = pick(D.bankAuditLines || ["（一堆数字，看不出什么。）"]);
      log("（查账）你翻到一页，上面写着：" + line, "scene");
      log("（你合上册子的时候，柜台后面的人抬头看了你一眼。）", "hint");
      /* 旧档案里夹着市政厅的批文，签名在背面 */
      try { if (rnd() < 0.5) docFindBySrc("bank"); } catch (err) {}
      S.flags.bankAuditSeen = (S.flags.bankAuditSeen || 0) + 1;
      // 看到的东西可以变成线索
      if (S.flags.bankAuditSeen % 2 === 0) {
        try { addMainClue("线索：银行旧账里的一笔转账"); } catch (e) {}
      }
    } else {
      log("（查账）你翻了很久，全是数字。有些行被人用尺子划掉了。", "scene");
    }
    save();
    return got;
  }

  /* UI 视图数据 */
  function bankView() {
    ensureBank();
    var R = D.bankRules || {};
    return {
      deposit: S.bank.deposit,
      loan: S.bank.loan,
      loanRate: S.bank.loanRate,
      dayToSettle: Math.max(0, (R.settleDays || 30) - (S.day - (S.bank.lastSettle || 0))),
      rate: R.depositRate,
      options: bankLoanOptions(),
      hasCollateral: hasBankCollateral(),
      history: (S.bank.history || []).slice(0, 6)
    };
  }

  /* ---- 统一条件检查（全项目共用） ----
     支持：技能×6 / 钱 / flag / clue / met / fav / rep / heat / decency /
           culture / stat / time / style / item / rank
     返回 { ok, why }，why 是给玩家看的人话。 */
  function checkOne(k, v) {
    // 六技能优先（$S.skills 里有的键就是技能）
    if (S.skills && S.skills[k] !== undefined) {
      if ((S.skills[k] || 0) < v) {
        return { ok: false, why: k + " 需要 " + v + "（你 " + (S.skills[k] || 0).toFixed(1) + "）" };
      }
      return { ok: true };
    }
    var kk;
    switch (k) {
      case "钱": case "money":
        if (S.money < v) return { ok: false, why: "需要 ¥" + v + "（你有 ¥" + Math.floor(S.money) + "）" };
        break;
      case "灰钱":   // 灰钱已取消，旧数据按普通钱判定
        if ((S.money || 0) < v) return { ok: false, why: "需要 ¥" + v + "（你有 ¥" + Math.floor(S.money || 0) + "）" };
        break;
      case "flag":
        if (!S.flags[v]) return { ok: false, why: "还缺一个前提" };
        break;
      case "clue":
        if (!(S.mainClues || []).some(function (x) { return String(x).indexOf(v) >= 0; })) {
          return { ok: false, why: "你还没掌握这条线索" };
        }
        break;
      case "met":
        if (!S.met[v]) return { ok: false, why: "你还不认识" + ((D.npcs[v] || {}).name || v) };
        break;
      case "fav":
        for (kk in v) if (fav(kk) < v[kk]) {
          return { ok: false, why: ((D.npcs[kk] || {}).name || kk) + " 好感不足 " + v[kk] };
        }
        break;
      case "rep":
        for (kk in v) if (repOf(kk) < v[kk]) {
          return { ok: false, why: (D.factions[kk] ? D.factions[kk].short : kk) + " 声望不足（" + Math.round(repOf(kk)) + " / " + v[kk] + "）" };
        }
        break;
      case "heat":
        if (v && v.max != null && S.polity.heat > v.max) {
          return { ok: false, why: "风声太紧（通缉度 " + Math.round(S.polity.heat) + "，需 ≤ " + v.max + "）" };
        }
        if (v && v.min != null && S.polity.heat < v.min) {
          return { ok: false, why: "还不够惹眼（通缉度 " + Math.round(S.polity.heat) + "，需 ≥ " + v.min + "）" };
        }
        break;
      case "decency":
        if (S.polity.decency < v) return { ok: false, why: "不够体面（" + Math.round(S.polity.decency) + " / " + v + "）" };
        break;
      case "culture":
        for (kk in v) {
          var dis = null;
          (D.districts || []).forEach(function (x) { if (x.id === kk) dis = x; });
          if (cultureOf(kk) < v[kk]) {
            return { ok: false, why: "在" + (dis ? dis.name : kk) + "还没混熟（" + cultureOf(kk) + " / " + v[kk] + "）" };
          }
        }
        break;
      case "stat":
        for (kk in v) {
          var cond = v[kk] || {}, cur = S.stats[kk] || 0;
          if (cond.max != null && cur > cond.max) return { ok: false, why: kk + " 太高（" + Math.round(cur) + " / ≤" + cond.max + "）" };
          if (cond.min != null && cur < cond.min) return { ok: false, why: kk + " 太低（" + Math.round(cur) + " / ≥" + cond.min + "）" };
        }
        break;
      case "time":
        var h = Math.floor(((S.minute || 0) % 1440) / 60);
        var isNight = (h >= 19 || h < 5);
        var isDeep = (h >= 23 || h < 4);
        if (v === "night" && !isNight) return { ok: false, why: "得是晚上（现在 " + fmtTime(S.minute) + "）" };
        if (v === "deepnight" && !isDeep) return { ok: false, why: "得是深夜（现在 " + fmtTime(S.minute) + "）" };
        if (v === "day" && (h < 6 || h > 18)) return { ok: false, why: "得是白天（现在 " + fmtTime(S.minute) + "）" };
        break;
      case "style":
        if ((v || []).indexOf(S.style) < 0) return { ok: false, why: "穿搭不对（需 " + (v || []).join("/") + "，你现在是" + S.style + "）" };
        break;
      case "item":
        var has = (S.wardrobe || []).some(function (w) { return w.id === v; }) ||
                  (S.inventory || []).some(function (i) { return i.id === v; });
        if (!has) return { ok: false, why: "你还没有这件东西" };
        break;
      case "rank":
        for (kk in v) {
          var curRank = rankOf(kk).name;
          if (curRank !== v[kk]) {
            return { ok: false, why: (D.factions[kk] ? D.factions[kk].short : kk) + " 需要「" + v[kk] + "」（现在「" + curRank + "」）" };
          }
        }
        break;
      case "metAny":
        /* 认识其中一个就算数（会所这种「有人带你进去」的地方） */
        var anyMet = false;
        for (var mi = 0; mi < (v || []).length; mi++) if (S.met[v[mi]]) { anyMet = true; break; }
        if (!anyMet) return { ok: false, why: "你还没有能带你进去的人" };
        break;
      case "questDone":
        var qD = (S.quests || {})[v];
        if (!(qD && qD.done)) return { ok: false, why: "「" + v + "」还没走完" };
        break;
      case "questStage":
        /* { 支线名: 段数 } —— 推进到第几段才算数 */
        for (kk in v) {
          var qS = (S.quests || {})[kk];
          if (!qS || (qS.stage || 0) < v[kk]) return { ok: false, why: "「" + kk + "」还没到那一步" };
        }
        break;
      default:
        // 未知键不拦，避免旧数据被误锁
        break;
    }
    return { ok: true };
  }
  function checkReq(req) {
    if (!req) return { ok: true, why: "" };
    for (var k in req) {
      var r = checkOne(k, req[k]);
      if (!r.ok) return r;
    }
    return { ok: true, why: "" };
  }

  /* ---- 势力博弈事件 ---- */
  function polityEventPool() {
    var list = D.polityEvents || [], out = [];
    for (var i = 0; i < list.length; i++) {
      var e = list[i], w = e.when || {};
      if (S.eventsDone["pol_" + e.id]) continue;
      if (w.day && S.day < w.day) continue;
      if (w.flag && !S.flags[w.flag]) continue;      // 路线节点等需要前置标记
      if (w.noFlag && S.flags[w.noFlag]) continue;
      if (w.heat) {
        if (w.heat.min != null && S.polity.heat < w.heat.min) continue;
        if (w.heat.max != null && S.polity.heat > w.heat.max) continue;
      }
      if (w.rep) {
        var okr = true;
        for (var f in w.rep) if (repOf(f) < w.rep[f]) okr = false;
        if (!okr) continue;
      }
      out.push(e);
    }
    return out;
  }
  function polityOpts(e) {
    var out = [];
    var cs = (e && e.choices) || [];
    for (var i = 0; i < cs.length; i++) {
      var r = checkReq(cs[i].req);
      out.push({ idx: i, t: cs[i].t, ok: r.ok, why: r.why });
    }
    return out;
  }
  function tryPolityEvent() {
    var pool = polityEventPool();
    if (!pool.length) return false;
    if (rnd() > 0.55) return false;
    var e = pick(pool);
    /* 深夜、心里还算静的时候，屋子会响一下。不算事件，是住在这儿的感觉。 */
    if (D.homeSounds && D.homeSounds.length && S.stats.压力 < 40 && rnd() < 0.35) {
      log("（屋子）" + pick(D.homeSounds), "scene");
    }
    ui.event = { type: "polity", ev: e, opts: polityOpts(e) };
    if (ui.view !== "event") ui.eventFrom = ui.view;
    ui.view = "event";
    return true;
  }
  function choosePolity(idx) {
    var ev = ui.event;
    if (!ev || ev.type !== "polity") return;
    var e = ev.ev, c = (e.choices || [])[idx];
    if (!c) { ui.event = null; ui.view = "location"; return; }
    var r = checkReq(c.req);
    if (!r.ok) {
      log("（" + e.title + "）这一步你现在还做不到：" + r.why + "。", "warn");
      /* ⚠️ 以前这里直接 return，事件不清、页面不关。
         如果三个选项全都做不了，玩家会永久卡在这一页——没有出口。
         所以：一项都做不了的时候，把这一页关掉。 */
      var _any = false;
      (e.choices || []).forEach(function (cc) {
        if (_any || !cc) return;
        try { if (checkReq(cc.req).ok) _any = true; } catch (err) {}
      });
      if (!_any) {
        log("（这件事你现在插不上手。你退开了。）", "hint");
        ui.event = null; ui.eventFrom = null; ui.view = "location";
      }
      save();
      return;
    }
    S.eventsDone["pol_" + e.id] = true;
    // 路线节点：完成第 N 环，解锁第 N+1 环
    var rm = String(e.id).match(/^route_(\w+)_(\d+)$/);
    if (rm) S.flags["route_" + rm[1] + "_s" + rm[2]] = true;
    if (c.fx && c.fx["钱"]) moneySafe(S.money + c.fx["钱"]);
    if (c.fx && c.fx["灰钱"]) moneySafe(S.money + c.fx["灰钱"]);   // 灰钱已取消，并入普通钱
    applyPolityFx(c.fx);
    if (c.r) log("（" + e.title + "）" + diffText(c, "r"), "scene");
    ui.event = null; ui.view = "location";
    save();
  }

  /* 选择一条主线路线（卧底 / 反抗 / 交易）。
     门槛见 D.orgRouteReq；选定后置 route_<缩写> 标记，对应节点事件才会进池。 */
  function chooseRoute(key) {
    var R = (D.orgRouteReq || {})[key];
    if (!R) { log("（没有这条路。）"); save(); return false; }
    var fl = "route_" + (R.flag || key);
    if (S.flags[fl]) { log("（你已经选了另一条路，不能再改。）", "hint"); save(); return false; }
    var r = checkReq(R.req);
    if (!r.ok) { log("（这条路你现在还走不了：" + r.why + "。）", "warn"); save(); return false; }
    S.flags[fl] = true;
    S.flags.routeChosen = key;
    var info = (D.orgRoutes || {})[key];
    log("【路线抉择】你选了「" + (info ? info.title : key) + "」。" + (info ? info.desc : ""), "scene");
    if (info && info.steps) {
      for (var i = 0; i < info.steps.length; i++) log("  · " + info.steps[i], "hint");
    }
    save();
    return true;
  }

  /* 路线进度视图（给 UI） */
  function routeView() {
    var out = [], reqs = D.orgRouteReq || {}, infos = D.orgRoutes || {};
    for (var k in reqs) {
      var R = reqs[k], fl = "route_" + (R.flag || k);
      var chosen = !!S.flags[fl];
      var done = 0, total = 0;
      for (var i = 0; i < (D.polityEvents || []).length; i++) {
        var e = D.polityEvents[i];
        if (!new RegExp("^route_" + (R.flag || k) + "_").test(e.id)) continue;
        total++;
        if (S.eventsDone["pol_" + e.id]) done++;
      }
      var chk = checkReq(R.req);
      out.push({
        key: k, flag: R.flag || k, chosen: chosen,
        title: (infos[k] && infos[k].title) || k,
        desc: (infos[k] && infos[k].desc) || "",
        steps: (infos[k] && infos[k].steps) || [],
        hint: R.hint || "", req: R.req,
        ok: chk.ok, why: chk.why,
        done: done, total: total
      });
    }
    return out;
  }

  /* ---- 给 UI 的数据 ---- */
  function factionView() {
    ensurePolity();
    var out = [];
    for (var id in D.factions) {
      var f = D.factions[id], r = rankOf(id);
      out.push({
        id: id, name: f.name, short: f.short, core: f.core, domain: f.domain,
        color: f.color, values: f.values, intro: f.intro, note: f.note,
        power: powerOf(id), powerBase: f.power,
        rep: repOf(id), rank: r.name, tone: r.tone,
        rankLine: (f.rankLines && f.rankLines[r.name]) || "",
        rivals: f.rivals || [], allies: f.allies || [],
        controlled: (function () {
          var ds = [];
          for (var d in D.polityDistrict) if (D.polityDistrict[d].control === id) {
            (D.districts || []).forEach(function (x) { if (x.id === d) ds.push(x.name); });
          }
          return ds;
        })()
      });
    }
    // 按声望从高到低排，玩家一眼看到"谁最认你"
    out.sort(function (a, b) { return b.rep - a.rep; });
    return out;
  }
  function politySummary() {
    ensurePolity();
    var dist = (D.locations[S.loc] && D.locations[S.loc].district) || null;
    return {
      heat: S.polity.heat, heatTier: heatTier(),
      decency: S.polity.decency, decencyTier: decencyTier(),
      opinion: opinionOf(),
      district: dist,
      districtName: dist ? ((D.districts || []).filter(function (x) { return x.id === dist; })[0] || {}).name : "",
      culture: cultureOf(dist),
      cultureTier: dist ? cultureTierOf(dist) : null,
      festival: festivalToday(),
      factions: factionView()
    };
  }

  /* ================= 三、学校体系 ================= */
  // 当前学期对象 + 是否假期
  function termNow() { return D.termOf ? D.termOf(S.day) : { id: "spring", name: "春学期", from: 1, to: 90, examDay: 88, holiday: false }; }
  function isHoliday() {
    if (termNow().holiday) return true;
    /* 节日三层的第一层：放假规则。
       school:"free" 整天不上课；"half"（校庆）照常到校，只影响考勤统计。 */
    var fests = (typeof festivalsToday === "function") ? festivalsToday() : [];
    for (var i = 0; i < fests.length; i++) {
      if (fests[i].school === "free") return true;
    }
    return false;
  }
  function isSchoolDay() {
    if (isHoliday()) return false;
    if (!S.school || S.school.exempt) return false;   // 有豁免则不必上课（但考勤仍记录）
    var wd = weekdayOf(S.day);
    return wd >= 1 && wd <= 5;
  }
  // 今天的课表（含午休说明）
  function todaySlots() {
    var T = D.schoolTimetable; if (!T) return [];
    if (T.buildDay) return T.buildDay(weekdayOf(S.day));
    return T.morning.concat(T.afternoon);
  }
  // 今天每一节的完整信息（含是否已上 + 相对当前时间的阶段），供 UI 按节渲染按钮
  function todayPeriods() {
    var list = todaySlots();
    ensureSchool();
    var done = (S.school.todayDay === S.day) ? (S.school.todayDone || []) : [];
    var nowMin = ((S.minute % 1440) + 1440) % 1440;
    var wd = weekdayOf(S.day);
    var holiday = false;
    try { holiday = isHoliday(); } catch (e) {}
    return list.map(function (p) {
      var fromMin = p.from * 60, toMin = p.to * 60;
      var isDone = done.indexOf(p.slot) >= 0;
      // phase：done（已上）/ past（已错过）/ now（正在上，可中途加入）/ future（未开始）
      var phase;
      if (isDone) phase = "done";
      else if (wd >= 6 || holiday) phase = "future";
      else if (nowMin >= toMin) phase = "past";
      else if (nowMin >= fromMin) phase = "now";
      else phase = "future";
      return {
        slot: p.slot, from: p.from, to: p.to, subj: p.subj, type: p.type || "class",
        teacher: p.teacher || null, teacherName: (p.teacher && D.npcs[p.teacher]) ? D.npcs[p.teacher].name : "",
        note: p.note || "",
        time: pad2(p.from) + ":" + pad2(0) + "–" + pad2(p.to) + ":00",
        done: isDone, phase: phase
      };
    });
  }
  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  // 今天还剩几节未上
  function todayLeftPeriods() {
    return todayPeriods().filter(function (p) { return !p.done; });
  }
  // 学生档案初始化
  function ensureSchool() {
    if (!S.school) {
      S.school = { attendScore: 70, absentSlots: 0, attendedSlots: 0, terms: {}, exempt: null, exemptReason: "", contestWin: {}, contestPrep: {}, contestsEntered: {}, lastExamTerm: "", principalClue: 0, lastAttendDay: 0, todayDone: [], todayDay: 0, termAttended: 0, termAbsent: 0, lastTermId: "", termDays: 0, perfectDays: 0 };
    }
    if (!S.school.contestWin) S.school.contestWin = {};
    if (!S.school.contestPrep) S.school.contestPrep = {};
    if (!S.school.contestsEntered) S.school.contestsEntered = {};
    if (S.school.principalClue == null) S.school.principalClue = 0;
    if (!S.school.todayDone) S.school.todayDone = [];
    if (S.school.todayDay == null) S.school.todayDay = 0;
    if (!S.school.termAttended) S.school.termAttended = 0;
    if (!S.school.termAbsent) S.school.termAbsent = 0;
    if (!S.school.termDays) S.school.termDays = 0;
    if (!S.school.perfectDays) S.school.perfectDays = 0;
    if (!S.school.terms) S.school.terms = {};
    /* 学校终局：老存档没有这两个字段，补上并统一成 null/""
       （UI 和 canSchoolFinale 都会读，undefined 会让判断变得含糊） */
    if (S.school.ending === undefined) S.school.ending = null;
    if (S.school.endingTitle === undefined) S.school.endingTitle = "";
    if (S.school.dropped === undefined) S.school.dropped = false;
    // 跨学期：只有真正进入新的一学期时，才重置本学期累计；同一天内不重复清零
    var t = termNow();
    var tid = t.id + "-" + Math.floor((S.day - 1) / 360);
    if (S.school.lastTermId !== tid) {
      S.school.lastTermId = tid;
      S.school.todayDone = [];
      S.school.todayDay = 0;
      S.school.termAttended = 0;
      S.school.termAbsent = 0;
      S.school.termDays = 0;
      S.school.perfectDays = 0;
    }
  }
  // 今天到目前为至的已上课节数（只在同一天内有效；跨天自动视为 0，但不清空累计）
  function todayDoneCount() {
    ensureSchool();
    if (S.school.todayDay !== S.day) return 0;
    return (S.school.todayDone || []).length;
  }
  // 标记今天已记录过出勤（写 todayDone 时同步锁天）
  // 参数可以是"节数 n"（兼容旧调用），也可以是具体的节号数组
  function markTodayAttend(n) {
    if (S.school.todayDay !== S.day) { S.school.todayDone = []; S.school.todayDay = S.day; }
    if (Array.isArray(n)) {
      n.forEach(function (slot) { if (S.school.todayDone.indexOf(slot) < 0) S.school.todayDone.push(slot); });
      return;
    }
    for (var i = 0; i < n; i++) {
      var v = "s" + (S.school.todayDone.length + 1);
      if (S.school.todayDone.indexOf(v) < 0) S.school.todayDone.push(v);
    }
  }
  // 按"节号"标记某节已上（去重）
  function markPeriodDone(slot) {
    if (S.school.todayDay !== S.day) { S.school.todayDone = []; S.school.todayDay = S.day; }
    if (S.school.todayDone.indexOf(slot) < 0) S.school.todayDone.push(slot);
  }
  // 白天推进跨天时调用：判定旷课
  function schoolDailyTick(finishedDay) {
    ensureSchool();
    var d = (typeof finishedDay === "number" && finishedDay > 0) ? finishedDay : (S.day - 1);
    var wd = weekdayOf(d);
    var t = D.termOf ? D.termOf(d) : termNow();
    var tNow = termNow();
    // 期末考核：只要"当前这一天"已经到达（或越过）本学期 examDay，且尚未结算，就立刻结算
    if (!tNow.holiday && tNow.examDay && (((S.day - 1) % 360) + 1) >= tNow.examDay) {
      settleExam(tNow, tNow.examDay);
    }
    if (t.holiday) { S.school.todayDone = []; S.school.todayDay = 0; return; }
    /* 校庆这类半天假：当天照常到校，但不计入出勤统计——
       既不算旷课，也不给满勤奖励。先清当天的记录再退出。 */
    var festsD = (typeof festivalsToday === "function") ? festivalsToday() : [];
    var halfDay = false;
    for (var _fi = 0; _fi < festsD.length; _fi++) { if (festsD[_fi].school === "half") { halfDay = true; break; } }
    if (halfDay) { S.school.todayDone = []; S.school.todayDay = 0; return; }
    if (wd >= 6) { S.school.todayDone = []; S.school.todayDay = 0; return; }  // 周末不上课
    // 昨日出勤判定（只有真正记录在"昨天"的出勤才算数）
    var doneCount = (S.school.todayDay === d) ? (S.school.todayDone || []).length : 0;
    var slots = todaySlots().length;
    S.school.termDays += 1;
    if (!S.school.exempt) {
      if (doneCount < Math.ceil(slots * 0.5)) {
        // 严重旷课
        var miss = slots - doneCount;
        S.school.absentSlots += miss;
        S.school.termAbsent += miss;
        S.school.attendScore = clamp(S.school.attendScore - miss * 0.8, 0, 100);
        if (miss >= 3) log("【学校】你昨天旷了 " + miss + " 节课。平时分-" + (miss * 0.8).toFixed(1) + "。", "warn");
      } else {
        S.school.attendScore = clamp(S.school.attendScore + 1, 0, 100);
        if (doneCount >= slots) S.school.perfectDays += 1;
      }
    }
    S.school.todayDone = [];
    S.school.todayDay = 0;
    // 平时分过低警告
    if (S.school.attendScore < 40 && !S.flags["school_warned"]) {
      S.flags["school_warned"] = true;
      log("【学校】班主任找你谈话：“你的平时分快见底了。再这样，期末要出事。”", "warn");
    }
  }
  // 按"节"上课：上一节具体的课（slot 为节号）。
  // 课程表是"固定钟点"的——不随玩家选择而转移：
  //   · 当前时间 < 本节开始        → 还没到点，上不了（可以等，或做别的）
  //   · 本节开始 ≤ 当前 < 本节结束 → 中途加入：只消耗到本节下课
  //   · 当前 ≥ 本节结束            → 已经错过，不能再上（本节算旷课）
  // 每节记 1 节出勤；中途加入同样记满 1 节（老师不计较你几点进的教室）。
  function attendPeriod(slot) {
    ensureSchool();
    if (isHoliday()) { log("（现在是" + termNow().name + "，学校空着。）"); save(); return; }
    var wd = weekdayOf(S.day);
    if (wd >= 6) { log("（周末不上课。校园里很安静。）"); save(); return; }
    if (blockedByState()) { save(); return; }
    var periods = todayPeriods();
    var p = null;
    for (var i = 0; i < periods.length; i++) { if (periods[i].slot === slot) { p = periods[i]; break; } }
    if (!p) { log("（今天没有这一节课。）"); save(); return; }
    if (p.done) { log("（这节课你已经上过了。）"); save(); return; }
    // 固定钟点判定（分种粒度，避免整点边界误差）
    var nowMin = S.minute % 1440;
    var fromMin = p.from * 60, toMin = p.to * 60;
    if (nowMin < fromMin) {
      log("【学校】第 " + p.slot + " 节「" + p.subj + "」还没到点（" + p.time + "）。你可以在学校等一等，或者先去忙别的。");
      save(); return;
    }
    if (nowMin >= toMin) {
      log("【学校】第 " + p.slot + " 节「" + p.subj + "」已经下课了（" + p.time + "）。这节课你错过了。", "warn");
      if (S.school.todayDone.indexOf(p.slot) < 0) miisPeriod(p, "错过");
      save(); return;
    }
    // 中途加入：消耗到本节下课
    var deltaH = (toMin - nowMin) / 60;
    if (deltaH < 0.05) deltaH = 0.05;
    // 先标记本节已上，避免 advance 内的自动旷课判定把它误记为旷课
    markPeriodDone(p.slot);
    advance(deltaH, { noClock: false });
    S.school.attendedSlots += 1;
    S.school.termAttended += 1;
    // 属性联动：脑子越高，课堂吸收越好——平时分获取速率 ×1.0~×1.6
    var attendGain = Math.round(0.6 * skillFactor("脑子") * 10) / 10;
    S.school.attendScore = clamp(S.school.attendScore + attendGain, 0, 100);
    // 智力/精神收益（每节）：上课本身也随理解力加速
    S.skills.脑子 = clamp((S.skills.脑子 || 1) + 0.04 * skillFactor("脑子"), 0, SKILL_CAP);
    S.stats.压力 = clamp(S.stats.压力 + 0.6, 0, 100);
    // 分科风味 + 该科老师在场时的额外刻画
    var flavor = pickClassFlavor(p);
    var late = nowMin > fromMin + 5;   // 迟到了几分钟
    log("（上课）" + (late ? "你从后门溜进去，找了个座位坐下。老师瞥了你一眼，没说什么。" : "") + flavor);
    log("【学校】第 " + p.slot + " 节 · " + p.subj + "（" + p.time + "）。今日 " + todayDoneCount() + "/" + periods.length + " · 累计出勤 " + S.school.attendedSlots + " 节。平时分+" + attendGain.toFixed(1) + "，现在 " + S.school.attendScore.toFixed(1) + "。");
    if (ui.view !== "event") maybeRandomEvent();
    save();
  }
  // 记一次"错过/旷课"（不动时间，时间早被自然流逝带过了）
  // 注：扣分放缓（0.7→0.35）。教学节奏下一天 7 节，错过一整天不该直接毁掉学期平时分。
  function miisPeriod(p, why) {
    S.school.absentSlots += 1;
    S.school.termAbsent += 1;
    S.school.attendScore = clamp(S.school.attendScore - 0.35, 0, 100);
    log("【学校】" + (why || "错过") + "第 " + p.slot + " 节「" + p.subj + "」（" + p.time + "）。平时分-0.35，现在 " + S.school.attendScore.toFixed(1) + "。", "warn");
  }
  // 分科目/类型的课堂风味文本
  function pickClassFlavor(p) {
    var F = D.classFlavor || {};
    var pool = F[p.subj] || F[p.type] || F["通用"] || D.schoolFlavor.attendTired;
    return pick(pool);
  }
  // 说明：旧的「一键上课（上半天 / 上完全天，一次跳 2 小时以上）」入口已废弃。
  // 课程现在是固定钟点制：只能通过课表逐节的「中途加入」上课（见 attendPeriod），
  // 时间自然流逝时错过某节会自动记旷课（见 schoolClockTick / miisPeriod）。
  // 旷课（主动不去）：按节逃，每逃一节扣分并记旷课
  function skipSchool(slot) {
    ensureSchool();
    var wd = weekdayOf(S.day);
    if (isHoliday() || wd >= 6) { log("（今天不用上课。）"); save(); return; }
    var left = todayLeftPeriods();
    if (!left.length) { log("（今天的课你已经上完了，没必要再翘。）"); save(); return; }
    var p = null;
    if (typeof slot === "number") { for (var i = 0; i < left.length; i++) if (left[i].slot === slot) { p = left[i]; break; } }
    if (!p) p = left[0];
    advance(1);
    // 主动逃课比"错过"稍重，但同样放缓（0.7→0.45），避免一两次翘课就毁掉平时分
    S.school.attendScore = clamp(S.school.attendScore - 0.45, 0, 100);
    S.school.absentSlots += 1;
    S.school.termAbsent += 1;
    log("（旷课）你逃了第 " + p.slot + " 节「" + p.subj + "」。" + pick(D.schoolFlavor.skipNote) + "平时分-0.45，现在 " + S.school.attendScore.toFixed(1) + "。");
    save();
  }
  // 期末考核结算
  function settleExam(t, examDay) {
    ensureSchool();
    var d = examDay || S.day;
    var idx = t.id + "-" + Math.floor((d - 1) / 360);
    if (S.school.terms[idx] && S.school.terms[idx].done) return;
    var base = S.school.attendScore;
    // 智力加成：脑子高，考试分高
    var brain = S.skills.脑子 || 1;
    var examPart = clamp(brain * 8, 0, 55);
    var total = clamp(base * 0.6 + examPart, 0, 100);
    var gr = (D.schoolRules.grades || []).filter(function (g) { return total >= g.min; })[0] || { label: "差", text: "" };
    var passed = total >= (D.schoolRules.passLine || 60);
    S.school.terms[idx] = { done: true, total: Math.round(total), grade: gr.label, passed: passed, examPart: Math.round(examPart) };
    log("【期末考核】" + t.name + "结束。平时分 " + base.toFixed(1) + " + 卷面 " + Math.round(examPart) + " → 综合 " + Math.round(total) + " 分，评定「" + gr.label + "」。" + gr.text);
    if (!passed) {
      log("【期末考核】你没有及格。补考通知贴在了公告栏上，上面有你的名字。", "warn");
      S.flags.school_failed = true;
      S.stats.压力 = clamp(S.stats.压力 + 12, 0, 100);
    } else if (total >= 90) {
      log("【期末考核】你进了红榜。班主任把喜报捎回你家门口，虽然那屋子空着。", "good");
      S.skills.魅力 = clamp(S.skills.魅力 + 0.3, 0, SKILL_CAP);
      moneySafe(S.money + 300);
      log("（你拿到了一笔奖学金 ¥300。）");
    }
    S.school.attendScore = 70; S.school.absentSlots = 0;
  }
  /* 学校页是独立的 tab 视图（status/exempt/contest），它不渲染日志。
     豁免渠道那几个按钮以前只 log 不落界面 —— 玩家点完什么都没变，就像死按钮。
     统一从这里说一句话，学校页顶部会显示。 */
  function schoolSay(s, kind) {
    ui.schoolLine = s;
    log(s, kind || "npc");
  }
  // 豁免判定：任一途径达成即永久豁免日常考勤
  function checkExemption() {
    ensureSchool();
    if (S.school.exempt) return S.school.exempt;
    var list = D.schoolExemptions || [];
    for (var i = 0; i < list.length; i++) {
      var e = list[i], n = e.needs || {};
      if (n.flag && !S.flags[n.flag]) continue;
      if (n.skill && (S.skills[n.skill] || 0) < n.value) continue;
      if (n.npc && fav(n.npc) < (n.fav || 0)) continue;
      if (n.money && S.money < n.money) continue;
      if (n.contestWin && Object.keys(S.school.contestWin || {}).length < n.contestWin) continue;
      // 全部条件满足 → 授予豁免
      S.school.exempt = e.id;
      S.school.exemptReason = e.name;
      schoolSay("【学校豁免】你取得了「" + e.name + "」——从今往后，日常考勤不再拦着你。" + e.desc, "good");
      return e.id;
    }
    return null;
  }
  // 关系打点（孙栀）：走豁免途径的主动动作
  function askTeacherFavor(npcId) {
    ensureSchool();
    if (S.school.exempt) { schoolSay("（你已经有豁免了。）"); save(); return; }
    var e = null, list = D.schoolExemptions || [];
    for (var i = 0; i < list.length; i++) { if (list[i].needs.npc === npcId) { e = list[i]; break; } }
    if (!e) { schoolSay("（对方帮不上这个忙。）"); save(); return; }
    if (fav(npcId) < e.needs.fav) { schoolSay("（你和" + D.npcs[npcId].name + "还不够熟，开不了这个口。）"); save(); return; }
    advance(1);
    S.flags["favor_asked_" + npcId] = true;
    // 让班主任在平时分上"通融"
    S.school.attendScore = clamp(S.school.attendScore + 20, 0, 100);
    schoolSay("（你找" + D.npcs[npcId].name + "帮忙）\n" + D.npcs[npcId].name + "答应在老师面前替你说好话。你的平时分被悄悄提了上来（+20）。");
    /* 以前这里只加平时分、不判豁免——好感够了的玩家点了「去找她帮忙」也不会拿到豁免。 */
    checkExemption();
    save();
  }
  // 买豁免权（老康）
  function buyExemption() {
    ensureSchool();
    var e = null, list = D.schoolExemptions || [];
    for (var i = 0; i < list.length; i++) { if (list[i].id === "ex_bribe") { e = list[i]; break; } }
    if (!e) return;
    if (S.school.exempt) { schoolSay("（你已经有豁免了。）"); save(); return; }
    if (!S.met.fixer) { schoolSay("（你还不认识老康。）"); save(); return; }
    var price = e.needs.money;
    if (S.money < price) { schoolSay("（老康摊手：“¥" + price + "，少一分都不行。你现在有 ¥" + S.money + "。”）"); save(); return; }
    advance(1);
    moneySafe(S.money - price);
    S.flags["bought_exemption"] = true;
    S.school.attendScore = 100;
    /* ⚠️ 不能调 checkExemption()：它会再判一次「钱够不够」，
       而钱刚被扣掉，必然判不过 —— 于是「买了不生效」。
       这里直接授予。 */
    S.school.exempt = e.id;
    S.school.exemptReason = e.name;
    schoolSay("（你找到老康，把钱推过去）\n老康数了数：\"行。你们班的出勤表，我改。以后你不用天天来，成绩……我尽量给你圆着。\"（-¥" + price + "）\n【学校豁免】你取得了「" + e.name + "」——日常考勤不再拦着你。", "npc");
    save();
  }
  // 竞赛报名
  function enterContest(cid) {
    ensureSchool();
    var c = null, list = D.contests || [];
    for (var i = 0; i < list.length; i++) { if (list[i].id === cid) { c = list[i]; break; } }
    if (!c) return;
    var t = termNow();
    if (c.term !== t.id) { log("（这项比赛不在本" + (t.holiday ? "假期" : "学期") + "举办。）"); save(); return; }
    if (S.school.contestWin[cid]) { log("（这项比赛你已经拿过奖了。）"); save(); return; }
    if (S.school.contestsEntered[cid]) { log("（你已经报名了，可以继续准备。）"); save(); return; }
    if ((S.skills[c.skill] || 0) < c.need - 2) { log("（你的「" + c.skill + "」还差些火候，先练练再来报名。）"); save(); return; }
    if (c.entryFee && S.money < c.entryFee) { log("（报名费 ¥" + c.entryFee + "，你的钱不够。）"); save(); return; }
    if (c.entryFee) moneySafe(S.money - c.entryFee);
    S.school.contestsEntered[cid] = true;
    advance(1);
    log("（你报名了「" + c.name + "」）\n" + c.intro + (c.entryFee ? "（-¥" + c.entryFee + "）" : ""), "good");
    save();
  }
  // 准备竞赛
  function prepContest(cid) {
    ensureSchool();
    var c = null, list = D.contests || [];
    for (var i = 0; i < list.length; i++) { if (list[i].id === cid) { c = list[i]; break; } }
    if (!c) return;
    if (!S.school.contestsEntered[cid]) { log("（你还没报名。）"); save(); return; }
    if (S.school.contestWin[cid]) { log("（已经拿奖了。）"); save(); return; }
    advance(c.prepHours);
    S.school.contestPrep[cid] = (S.school.contestPrep[cid] || 0) + 1;
    S.skills[c.skill] = clamp((S.skills[c.skill] || 0) + 0.25, 0, SKILL_CAP);
    log("（备战「" + c.name + "」）" + pick(c.lines) + "准备度 " + S.school.contestPrep[cid] + " 次，「" + c.skill + "」+0.25。");
    // 准备到位即可去参赛（由 competeContest 决定成败）
    save();
  }
  // 参赛（决定胜负）
  function competeContest(cid) {
    ensureSchool();
    var c = null, list = D.contests || [];
    for (var i = 0; i < list.length; i++) { if (list[i].id === cid) { c = list[i]; break; } }
    if (!c) return;
    if (!S.school.contestsEntered[cid]) { log("（你还没报名。）"); save(); return; }
    if (S.school.contestWin[cid]) { log("（已经拿奖了。）"); save(); return; }
    var prep = S.school.contestPrep[cid] || 0;
    var skillV = S.skills[c.skill] || 0;
    // 胜率：技能(相对门槛) + 准备次数
    var rate = clamp((skillV - c.need) * 0.12 + prep * 0.16 + 0.25, 0.05, 0.95);
    advance(3);
    if (rnd() < rate) {
      S.school.contestWin[cid] = true;
      moneySafe(S.money + c.prize);
      S.skills[c.skill] = clamp(skillV + 0.6, 0, SKILL_CAP);
      log("（" + c.name + "）你拿下了奖项。\n" + c.reward + "\n奖金 " + moneyText(c.prize) + "，「" + c.skill + "」+0.6。", "good");
      checkExemption();
    } else {
      log("（" + c.name + "）你差了一点。名次出来时，你在人群后面站了很久。", "warn");
      S.stats.压力 = clamp(S.stats.压力 + 6, 0, 100);
      // 失败也可以再战：清空准备
      S.school.contestPrep[cid] = 0;
    }
    save();
  }
  // 校长把柄支线推进
  function digPrincipal() {
    ensureSchool();
    if (S.school.principalClue >= 4) { schoolSay("（你已经拿到了全部证据。）"); save(); return; }
    if (S.loc !== "principalroom" && S.loc !== "auditorium" && S.loc !== "backhill") { schoolSay("（要查校长，得先到校长室、礼堂或后山——站在学务处翻不出东西。）"); save(); return; }
    advance(2);
    S.school.principalClue += 1;
    var nodes = (D.npcs.principal.sidequest && D.npcs.principal.sidequest.nodes) || [];
    var nd = nodes[S.school.principalClue - 1];
    schoolSay("（你开始留意校长）" + (nd ? nd.t : "你又查到了一点东西。"), "npc");
    if (S.school.principalClue >= 4) {
      S.flags.principal_secret = true;
      schoolSay("【你把柄到手】现在，只要你愿意，你随时可以让校长在考勤表上签字。", "good");
      checkExemption();
    }
    save();
  }
  // 用把柄要豁免（主动）
  function usePrincipalSecret() {
    ensureSchool();
    if (!S.flags.principal_secret) { schoolSay("（你手上没有校长的把柄。）"); save(); return; }
    advance(1);
    S.school.attendScore = 100;
    schoolSay("（你走进校长室，把东西放在桌上）\n校长的笑僵在脸上。他沉默了很久，签了字。\n\"……以后考勤的事，不用担心了。\"（你现在可以不出席日常课。）", "npc");
    checkExemption();
  }

  /* ============================================================
     社会福利：填表 → 面谈 → 等 → 到账
     ------------------------------------------------------------
     这一套的设计原则：**钱是流程的产品，不是按钮的产品。**
     玩家要填三页表、答三个问题，然后等下个月一号。
     批准之后也不能「当场拿钱」——这中间的那段等待，就是污名的形状。
     ============================================================ */
  /* ============================================================
     社交与声望：头衔
     ------------------------------------------------------------
     头衔不是选出来的，是长出来的。由你做过的事决定；
     连续两周不再符合，它就退掉——退掉的时候也有一句话。
     ============================================================ */
  /* ============================================================
     社区中心修复链
     ------------------------------------------------------------
     两个地方，一共九道坎。每一道都卡在不同东西上：
     技能、体力、人情、钱、一句话。没有一个能靠刷数值过去。
     ============================================================ */
  /* ============================================================
     黑色 / 灰色事业：三条线
     ------------------------------------------------------------
     开张要钱和信任；运营每周一次，每次都在「赚多少」和「被谁盯上」之间换；
     开满三十天没出事，才算站稳。
     ============================================================ */
  /* ============================================================
     生活技能：厨艺 / 制造 / 钓鱼
     ------------------------------------------------------------
     学 → 做 → 开小灶。
     学只看次数，不看状态：手艺是磨出来的，不是心情好的时候才磨。
     ============================================================ */
  function ensureLife() {
    if (!S.life) S.life = { cook: 0, craft: 0, fish: 0 };
    if (!S.lifeBag) S.lifeBag = { dish: 0, goodDish: 0, motherDish: 0, gadget: 0, fakeDoc: 0, fishNormal: 0, fishGood: 0 };
    if (!S.lifeSeen) S.lifeSeen = {};
    ["cook", "craft", "fish"].forEach(function (k) { if (S.life[k] == null) S.life[k] = 0; });
    return S.life;
  }

  /* 学一次：+0.1，按等级取一句差分 */
  function lifeLearn(kind) {
    ensureLife();
    var def = (D.life || {})[kind];
    if (!def) return false;
    var cap = (D.lifeRule && D.lifeRule.cap) || 8;
    if (S.life[kind] >= cap) { log("（" + def.name + "已经到顶了。再练也就这样。）"); save(); return false; }
    advance(2);
    S.stats.体力 = clamp(S.stats.体力 - 8, 0, 100);
    S.stats.压力 = clamp(S.stats.压力 + 2, 0, 100);
    var before = S.life[kind];
    S.life[kind] = Math.min(cap, Math.round((before + ((D.lifeRule && D.lifeRule.perLearn) || 0.1)) * 10) / 10);
    /* 学一次的文本：先看加厚版（12 条），没有再用基础版 */
    var lines = (D.lifeLearnMore || {})[kind] || (def.learn && def.learn.lines) || [];
    if (lines.length) {
      var li = Math.min(Math.floor(before), lines.length - 1);
      log("（" + def.name + "）" + lines[li], "scene");
    }
    if (Math.floor(S.life[kind]) > Math.floor(before)) {
      log("（" + def.name + " 升到 " + Math.floor(S.life[kind]) + " 级）", "good");
      /* 三级和六级是两道坎，各有一句 */
      var miles = (D.lifeMile || {})[kind] || [];
      miles.forEach(function (m) {
        if (Math.floor(S.life[kind]) === m.lv && !S.flags["mile_" + kind + "_" + m.lv]) {
          S.flags["mile_" + kind + "_" + m.lv] = true;
          log(m.text, "npc");
        }
      });
    } else {
      log("（" + def.name + " " + S.life[kind].toFixed(1) + " / " + cap + "）", "hint");
    }
    save();
    return true;
  }

  /* 做一件东西 */
  function lifeMake(kind, key) {
    ensureLife();
    var def = (D.life || {})[kind];
    if (!def) return false;
    var mk = null;
    (def.make || []).forEach(function (m) { if (m.key === key) mk = m; });
    if (!mk) return false;
    if (S.life[kind] < (mk.lv || 0)) { log("（" + def.name + "还不够（" + S.life[kind].toFixed(1) + " / " + mk.lv + "））"); save(); return false; }
    if (mk.cost && S.money < mk.cost) { log("（钱不够，需要 ¥" + mk.cost + "）"); save(); return false; }
    if (mk.cost) S.money = clamp(S.money - mk.cost, 0, 999999);
    advance(2);
    S.stats.体力 = clamp(S.stats.体力 - 6, 0, 100);
    S.stats.压力 = clamp(S.stats.压力 - 3, 0, 100);
    /* 拼上「手上在做什么」——技能文本最容易写成说明书，这一段负责把它写成动作 */
    var mmMore = ((D.lifeMakeMore || {})[kind] || {})[mk.key];
    var mmPick = "";
    if (mmMore && mmMore.length) {
      /* 按做过几次轮换，别每次都是同一段 */
      S.lifeSeen = S.lifeSeen || {};
      var cnt = S.lifeSeen["mk_" + kind + "_" + mk.key] || 0;
      mmPick = mmMore[Math.min(cnt, mmMore.length - 1)] || "";
      S.lifeSeen["mk_" + kind + "_" + mk.key] = cnt + 1;
    }
    log("（" + def.name + " · " + mk.name + "）" + mk.text + (mmPick ? "\n" + mmPick : ""), "scene");
    if (mk.bag) {
      S.lifeBag[mk.bag] = (S.lifeBag[mk.bag] || 0) + (mk.n || 1);
      log("（做好了「" + ((D.lifeBagName || {})[mk.bag] || mk.bag) + "」，收起来了。）", "good");
    }
    if (mk.save) { var sv = ri(mk.save[0], mk.save[1]); log("（省下 ¥" + sv + "）", "good"); }
    /* 第一次做成一件事，比做到第一百次更值得写一句 */
    var fk = "first_" + kind;
    if (!S.flags[fk] && D.lifeFirst && D.lifeFirst[kind]) {
      S.flags[fk] = true;
      log(D.lifeFirst[kind], "npc");
    }
    if (mk.mod) { S.flags["mod_" + mk.mod] = true; log("（改造完成，" + mk.mod + "判定 +1）", "good"); }
    /* 「母亲的味道」：做完会空一下 */
    if (mk.memory) {
      S.stats.压力 = clamp(S.stats.压力 - 20, 0, 100);
      if (D.motherDishStory && D.motherDishStory.after) {
        log(D.motherDishStory.after, "npc");
      } else {
        log("（你把碗端到窗台，站了很久。）", "npc");
      }
      try { addMainClue("线索：母亲那道菜的做法"); } catch (err) {}
    }
    save();
    return true;
  }

  /* 吃自己做的 */
  function lifeEat(item) {
    ensureLife();
    if (!S.lifeBag[item]) { log("（没有了。）"); save(); return false; }
    S.lifeBag[item] -= 1;
    var rule = D.lifeRule || {};
    var hunger = item === "goodDish" ? (rule.goodEatHunger || 50) : (rule.cookEatHunger || 30);
    S.stats.饱食 = clamp(S.stats.饱食 + hunger, 0, 100);
    S.stats.压力 = clamp(S.stats.压力 - (item === "goodDish" ? 10 : 5), 0, 100);
    /* 自己做的热菜下肚，体力要回来一点，不然「吃饭」只是填数字 */
    S.stats.体力 = clamp(S.stats.体力 + (item === "goodDish" ? 15 : 8), 0, 100);
    var line = (D.life.cook.eatLines || {})[item] || "你吃完了。";
    log("（吃）" + line, "scene");
    save();
    return true;
  }

  /* 卖掉 */
  function lifeSell(item) {
    ensureLife();
    if (!S.lifeBag[item]) { log("（没有了。）"); save(); return false; }
    S.lifeBag[item] -= 1;
    var rule = D.lifeRule || {};
    var price = 0;
    if (item === "dish") price = rule.dishSell || 15;
    else if (item === "goodDish") price = rule.goodDishSell || 40;
    else if (item === "fishNormal") price = ri(10, 30);
    else if (item === "fishGood") price = ri(50, 100);
    else if (item === "gadget") price = ri(20, 50);
    else if (item === "fakeDoc") price = ri(120, 200);
    else price = 20;
    moneySafe(S.money + price);
    log("（卖了「" + ((D.lifeBagName || {})[item] || item) + "」，得到 ¥" + price + "）", "good");
    save();
    return true;
  }

  /* 送人 */
  function lifeGift(item, npcId) {
    ensureLife();
    if (!S.lifeBag[item]) { log("（没有了。）"); save(); return false; }
    if (!npcId || !D.npcs[npcId]) return false;
    S.lifeBag[item] -= 1;
    var rule = D.lifeRule || {};
    var favN = (item === "goodDish" || item === "fishGood") ? (rule.goodGiftFav || 6) : (rule.giftFav || 3);
    addFav(npcId, favN);
    var nm = D.npcs[npcId].name;
    var gl = (D.lifeGiftLine || {})[item] || "你把东西给了" + nm + "。\n他/她看了你一眼，收下了。";
    log("（送 " + nm + "）" + gl, "npc");
    /* 关系不同，接东西的样子也不同 */
    var gm = (D.lifeGiftMore || {});
    var rel = (typeof relTier === "function") ? (function () { try { return relTier(npcId); } catch (x) { return null; } })() : null;
    if (rel && rel.key === "close" && gm.close) log(gm.close, "npc");
    else if (rel && rel.key === "cold" && gm.cold) log(gm.cold, "npc");
    else if (gm.first) log(gm.first, "npc");
    log("（" + nm + " 好感 +" + favN + "）", "good");
    save();
    return true;
  }

  /* 钓鱼 */
  function lifeFish() {
    ensureLife();
    var def = D.life.fish;
    if (S.life.fish < 0.1) { log("（你还不太会。先在旁边看几次。）"); save(); return false; }
    advance(3);
    S.stats.体力 = clamp(S.stats.体力 - 4, 0, 100);
    S.stats.压力 = clamp(S.stats.压力 - 8, 0, 100);
    /* 等级越高，钓到好鱼的几率越大 */
    /* 钓鱼到 5 级，守塔人/老郑会有共同话题。
       这一段必须放在掷结果之前——不然钓到旧物就提前 return，永远说不上话。 */
    var bd0 = (def.bond || {});
    if (S.life.fish >= (bd0.lv || 5) && !S.flags.fish_bond && S.met[(bd0.npcs || [])[0]]) {
      S.flags.fish_bond = true;
      log(bd0.text, "npc");
      (bd0.npcs || []).forEach(function (id2) { if (S.met[id2]) { try { addFav(id2, 5); } catch (err) {} } });
    }
    var lv = S.life.fish;
    var roll = rnd();
    var goodW = 0.3 + lv * 0.04;
    var oldW = 0.15 + lv * 0.01;
    var got = null;
    if (roll < oldW) got = "old";
    else if (roll < oldW + goodW) got = "good";
    else got = "normal";

    if (got === "old") {
      var relics = def.relics || [];
      var rl = pick(relics);
      log("（钓鱼）竿沉了一下，你以为是大鱼。\n拉上来的是一个铁盒，锈得厉害，还挂着水草。", "scene");
      log(rl.text, "npc");
      try { addMainClue("线索：" + rl.clue); } catch (err) {}
      S.flags["relic_" + rl.id] = true;
      save();
      return true;
    }

    var c = null;
    (def.catch || []).forEach(function (x) { if (x.key === got) c = x; });
    if (!c) c = (def.catch || [])[0];
    /* 地方不一样，钓起来也不一样 */
    var fp = ((D.fishPlace || {})[S.loc] || []);
    if (fp.length) log("（钓鱼）" + pick(fp), "scene");
    var fm = (D.fishMore || []);
    if (fm.length) log("（钓鱼）" + pick(fm), "scene");
    log("（钓鱼）" + c.text, "scene");
    if (got === "good") S.lifeBag.fishGood = (S.lifeBag.fishGood || 0) + 1;
    else S.lifeBag.fishNormal = (S.lifeBag.fishNormal || 0) + 1;
    log("（钓到「" + c.name + "」）", "good");

    save();
    return true;
  }

  /* 开小灶：夜宵摊 / 私房菜 */
  function lifeStall(kind) {
    ensureLife();
    var ck = D.life.cook;
    var which = (kind === "private") ? ck.private : ck.stall;
    if (!which) return false;
    if (S.life.cook < (which.lv || 6)) { log("（厨艺还不够（" + S.life.cook.toFixed(1) + " / " + which.lv + "））"); save(); return false; }
    /* 夜宵摊限定地点；私房菜是别人上门，不挑地方 */
    if (which.site && which.site.length && which.site.indexOf(S.loc) < 0) { log("（这儿摆不开。）"); save(); return false; }
    advance(4);
    S.stats.体力 = clamp(S.stats.体力 - 15, 0, 100);
    S.stats.清洁 = clamp(S.stats.清洁 - 6, 0, 100);
    var g = which.gain || [0, 0];
    var pay = ri(g[0], g[1]);
    moneySafe(S.money + pay);
    log("（" + which.name + "）" + which.r, "scene");
    log("（进账 ¥" + pay + "）", "good");
    save();
    return true;
  }

  /* 给 UI 的一页 */
  function lifeView() {
    ensureLife();
    var out = { cook: S.life.cook, craft: S.life.craft, fish: S.life.fish, bag: {}, canEat: [], canSell: [], canGift: [] };
    for (var k in S.lifeBag) {
      if (S.lifeBag[k] > 0) out.bag[k] = { n: S.lifeBag[k], name: (D.lifeBagName || {})[k] || k };
    }
    return out;
  }

  /* ============================================================
     教堂与信仰
     ------------------------------------------------------------
     这里不卖东西，也不给任务。它只做三件事：
     让你坐一会儿、让你信点什么、让你拿别人的秘密去换东西。
     ============================================================ */
  /* ============================================================
     多神信仰：信仰值
     ------------------------------------------------------------
     七位各有各的分。可以同时信，也可以谁都不信。
     「谁都不信」不是空手——不在册的人，诸神看不见。
     ============================================================ */
  var GOD_IDS = ["wo", "helan", "vik", "mara", "sorn", "jing", "nameless"];

  /* ============================================================
     神殿动作：六个地方，六种做事的方式
     ------------------------------------------------------------
     每个动作都只在那个地方有意义，所以按地点分派。
     ============================================================ */
  var TEMPLE_MAP = {
    tidehouse: "wo", forgehall: "helan", gatehouse: "vik",
    hearth: "mara", luckhouse: "sorn", nameless_seat: "nameless"
  };

  /* ============================================================
     那本书：死神支线的入口
     ------------------------------------------------------------
     捡到之后可以丢掉（支线关闭），也可以一章一章读下去。
     读完，就是记住。记住，就是复活的第一步。
     ============================================================ */
  /* ============================================================
     死神支线
     ------------------------------------------------------------
     重点在「发掘」，不在「复活」。
     六座神殿各有一件失传之物，六件拼起来才是同一个故事。
     而玩家做这些的时候，祂一直在。玩家不知道。
     ============================================================ */
  /* ============================================================
     神殿发掘链
     ------------------------------------------------------------
     每座神殿有一个人，他知道一点，但不会白说。
     失物不是找到的，是被人让出来的。
     ============================================================ */
  /* ============================================================
     六座教堂的支线
     ------------------------------------------------------------
     每条支线是「这个教派的教义，落到一个具体的人身上会变成什么」。
     门槛是信仰值：你来得够勤，执事才跟你说这些。
     ============================================================ */
  /* ============================================================
     收集品
     ------------------------------------------------------------
     四套，每套六件。不值钱，不加属性。
     摆在墙上，来的人会看见。
     ============================================================ */
  function ensureCollect() {
    if (!S.collect) S.collect = { got: {}, shown: {} };
    if (!S.collect.got) S.collect.got = {};
    if (!S.collect.shown) S.collect.shown = {};
    return S.collect;
  }

  function collectItems() {
    var out = [];
    (D.collections || []).forEach(function (set) {
      set.items.forEach(function (it) { out.push({ set: set.id, setName: set.name, item: it }); });
    });
    return out;
  }

  /* 这个地点有没有能捡的 */
  function collectHere() {
    var c = ensureCollect();
    var here = [];
    collectItems().forEach(function (x) {
      if (x.item.where === S.loc && !c.got[x.item.id]) here.push(x);
    });
    return here;
  }

  /* 捡起来 */
  function collectTake(itemId) {
    var c = ensureCollect();
    var found = null;
    collectItems().forEach(function (x) { if (x.item.id === itemId) found = x; });
    if (!found || c.got[itemId]) return false;
    advance(1);
    log("（" + found.item.name + "）\n" + found.item.how, "scene");
    log(found.item.desc, "npc");
    c.got[itemId] = true;
    try { addMainClue("【收集】" + found.item.name); } catch (err) {}
    S.stats.压力 = clamp(S.stats.压力 - 2, 0, 100);
    save();
    return true;
  }

  /* 摆上墙 */
  function showItem(itemId) {
    var c = ensureCollect();
    if (!c.got[itemId]) { log("（你还没有这一件。）"); save(); return false; }
    if (c.shown[itemId]) return false;
    var slots = (D.showWall && D.showWall.slots) || 8;
    var shownCount = Object.keys(c.shown).length;
    if (shownCount >= slots) { log("（墙满了。先收一收。）"); save(); return false; }
    c.shown[itemId] = true;
    var found = null;
    collectItems().forEach(function (x) { if (x.item.id === itemId) found = x; });
    log("（你把「" + (found ? found.item.name : "东西") + "」挂上墙。）", "scene");
    save();
    return true;
  }

  function collectCount() {
    var c = ensureCollect();
    return Object.keys(c.got).length;
  }

  function shownCount() {
    var c = ensureCollect();
    return Object.keys(c.shown).length;
  }

  /* 某一套收了几件 */
  function setCount(setId) {
    var c = ensureCollect();
    var set = null;
    (D.collections || []).forEach(function (s) { if (s.id === setId) set = s; });
    if (!set) return 0;
    var k = 0;
    set.items.forEach(function (it) { if (c.got[it.id]) k++; });
    return k;
  }

  /* 墙的等级 */
  function wallLevel() {
    var L = (D.showWall && D.showWall.levels) || [];
    var n = shownCount();
    var cur = L[0] || null;
    L.forEach(function (x) { if (n >= x.need) cur = x; });
    return cur;
  }

  /* 给 UI */
  function collectView() {
    var c = ensureCollect();
    return {
      total: collectItems().length,
      got: collectCount(),
      shown: shownCount(),
      slots: (D.showWall && D.showWall.slots) || 8,
      wall: wallLevel(),
      here: collectHere(),
      sets: (D.collections || []).map(function (s) {
        return {
          id: s.id, name: s.name, god: s.god, color: s.color, note: s.note,
          got: setCount(s.id), total: s.items.length,
          items: s.items.map(function (it) {
            return { id: it.id, name: it.name, desc: it.desc, got: !!c.got[it.id], shown: !!c.shown[it.id], where: it.where };
          })
        };
      })
    };
  }

  function ensureSide() {
    if (!S.sideChurch) S.sideChurch = { wo: 0, helan: 0, vik: 0, mara: 0, sorn: 0 };
    return S.sideChurch;
  }

  function sideOf(godId) {
    return (D.templeSide || {})[godId] || null;
  }

  function sideStep(godId) {
    var s = sideOf(godId);
    if (!s) return null;
    ensureSide();
    return s.steps[S.sideChurch[godId] || 0] || null;
  }

  function sideDone(godId) {
    var s = sideOf(godId);
    if (!s) return true;
    ensureSide();
    return (S.sideChurch[godId] || 0) >= s.steps.length;
  }

  /* 能不能开：信仰值够、还没做完 */
  function sideCheck(godId) {
    var s = sideOf(godId);
    if (!s) return { ok: false, why: "这里没有支线" };
    if (sideDone(godId)) return { ok: false, why: "这条已经过去了" };
    var need = (s.need && s.need.fav) || 20;
    if (faithOf(godId) < need) return { ok: false, why: "你来得还不够勤（" + Math.round(faithOf(godId)) + " / " + need + "）" };
    return { ok: true };
  }

  /* 推进一幕：播叙述和对话，等玩家选 */
  function sideTalk(godId) {
    var chk = sideCheck(godId);
    if (!chk.ok) { log("（" + chk.why + "）"); save(); return false; }
    var st = sideStep(godId);
    if (!st) return false;
    advance(1);
    log("（" + st.name + "）" + st.text, "scene");
    (st.dialogs || []).forEach(function (d) {
      log("（" + d.who + "）" + d.t, "npc");
    });
    ui.sideGod = godId;
    ui.sideStep = (S.sideChurch[godId] || 0);
    ui.view = "side";
    save();
    return true;
  }

  /* 选一个 */
  function sideChoose(godId, key) {
    var s = sideOf(godId);
    if (!s) return false;
    ensureSide();
    var idx = S.sideChurch[godId] || 0;
    var st = s.steps[idx];
    if (!st) return false;
    var c = null;
    (st.choices || []).forEach(function (x) { if (x.key === key) c = x; });
    if (!c) return false;

    advance(1);
    log(c.r, "npc");
    var fx = c.fx || {};
    if (fx.flag) S.flags[fx.flag] = true;
    if (fx.faith) { try { faithGain(godId, fx.faith); } catch (err) {} }
    if (fx.fav) { /* 执事不是 NPC，好感记在信仰上 */ try { faithGain(godId, 2); } catch (err) {} }
    if (fx.money) S.money = clamp(S.money + fx.money, 0, 999999);
    if (fx.rep) { try { addRep("street", fx.rep); } catch (err) {} }

    S.sideChurch[godId] = idx + 1;
    ui.sideGod = godId;
    ui.sideStep = null;
    ui.view = "side";

    if (sideDone(godId)) {
      if (s.after) log(s.after, "scene");
      try { addMainClue("【教会】" + s.name + " 已了"); } catch (err) {}
    }
    save();
    return true;
  }

  /* 给 UI */
  function sideView(godId) {
    var s = sideOf(godId);
    if (!s) return null;
    var chk = sideCheck(godId);
    var st = sideStep(godId);
    ensureSide();
    return {
      id: s.id,
      name: s.name,
      keeper: s.keeper,
      intro: s.intro,
      step: st,
      stepName: st ? st.name : "",
      choices: st ? st.choices : null,
      progress: (S.sideChurch[godId] || 0),
      total: s.steps.length,
      done: sideDone(godId),
      canStart: chk.ok,
      why: chk.why || ""
    };
  }

  function ensureChain() {
    if (!S.templeChain) S.templeChain = { wo: 0, helan: 0, vik: 0, mara: 0, sorn: 0, nameless: 0 };
    if (!S.templeTimes) S.templeTimes = {};
    return S.templeChain;
  }

  function chainOf(godId) {
    ensureChain();
    return (D.templeChain || {})[godId] || null;
  }

  function chainStep(godId) {
    var c = chainOf(godId);
    if (!c) return null;
    ensureChain();
    var i = S.templeChain[godId] || 0;
    return c.steps[i] || null;
  }

  function chainDone(godId) {
    var c = chainOf(godId);
    if (!c) return true;
    ensureChain();
    return (S.templeChain[godId] || 0) >= c.steps.length;
  }

  /* 条件检查：返回 { ok, why } */
  function chainCheck(godId) {
    var st = chainStep(godId);
    if (!st) return { ok: false, why: "这里没有要问的了" };
    var need = st.need || {};
    if (need.skill) {
      var sk = need.skill[0], lv = need.skill[1];
      if ((S.skills[sk] || 0) < lv) return { ok: false, why: sk + "不够（" + (S.skills[sk] || 0).toFixed(0) + " / " + lv + "）" };
    }
    if (need.stat) {
      var sname = need.stat[0], sv = need.stat[1];
      if ((S.stats[sname] || 0) < sv) return { ok: false, why: sname + "不够（" + Math.round(S.stats[sname] || 0) + " / " + sv + "）" };
    }
    if (need.cost && S.money < need.cost) return { ok: false, why: "钱不够（需要 ¥" + need.cost + "）" };
    if (need.time) {
      var hh = Math.floor(S.minute / 60) % 24;
      /* 傍晚放宽到 17-21 点：这个时段本来就是一个模糊的说法 */
      var isEvening = (hh >= 18 || hh < 5);   /* 「他一个人的时候」：天黑了就算 */
      if (need.time === "傍晚" && !isEvening) return { ok: false, why: "得等到天黑——他一个人的时候" };
    }
    if (need.flag && !S.flags[need.flag]) return { ok: false, why: st.hint || "还差一步" };
    return { ok: true };
  }

  /* 推进一次 */
  /* ============================================================
     执事的闲聊
     ------------------------------------------------------------
     不推进任何东西。就是熟了你，愿意多说两句。
     按信仰值解锁，每段只听一次。
     ============================================================ */
  function keeperIdleList(godId) {
    var c = chainOf(godId);
    return (c && c.idle) || [];
  }

  function keeperIdleNext(godId) {
    var list = keeperIdleList(godId);
    var f = faithOf(godId);
    for (var i = 0; i < list.length; i++) {
      if (S.flags["idle_" + godId + "_" + i]) continue;
      if (f >= (list[i].need || 0)) return { idx: i, item: list[i] };
    }
    return null;
  }

  function keeperIdleTalk(godId) {
    var nx = keeperIdleNext(godId);
    if (!nx) { log("（他好像没什么要说的了。）"); save(); return false; }
    var it = nx.item;
    var c = chainOf(godId);
    advance(1);
    log("（" + c.keeper.name + " · " + it.name + "）" + it.text, "scene");
    (it.lines || []).forEach(function (l) {
      log("（" + l.who + "）" + l.t, "npc");
    });
    S.flags["idle_" + godId + "_" + nx.idx] = true;
    S.stats.压力 = clamp(S.stats.压力 - 3, 0, 100);
    try { faithGain(godId, 2); } catch (err) {}
    save();
    return true;
  }

  /* 给 UI：还有几段能听 */
  function keeperIdleView(godId) {
    var list = keeperIdleList(godId);
    if (!list.length) return null;
    var f = faithOf(godId);
    var total = 0, unlocked = 0;
    for (var i = 0; i < list.length; i++) {
      total++;
      if (f >= (list[i].need || 0)) unlocked++;
    }
    var nx = keeperIdleNext(godId);
    return {
      total: total,
      unlocked: unlocked,
      hasNext: !!nx,
      nextName: nx ? nx.item.name : null,
      nextNeed: nx ? nx.item.need : null,
      faith: Math.round(f)
    };
  }

  function chainTalk(godId) {
    var c = chainOf(godId);
    if (!c) return false;
    var st = chainStep(godId);
    if (!st) { log("（他没有更多要说的了。）"); save(); return false; }
    var need = st.need || {};

    /* 计次型：先累计，够了才过 */
    if (need.times) {
      var key = godId + "_" + st.id;
      S.templeTimes[key] = (S.templeTimes[key] || 0) + 1;
      var cur = S.templeTimes[key];
      if (cur < need.times) {
        advance(2);
        log("（" + (c.keeper.name) + " · " + st.name + "）第 " + cur + " / " + need.times + " 次。", "scene");
        S.stats.体力 = clamp(S.stats.体力 - 6, 0, 100);
        save();
        return true;
      }
      /* 最后一次：走完整文本 */
      advance(2);
      log("（" + (c.keeper.name) + "）" + st.text + "\n" + st.done, "npc");
      S.templeChain[godId] = (S.templeChain[godId] || 0) + 1;
      S.flags["chain_" + godId + "_" + st.id] = true;
      try { faithGain(godId, 5); } catch (err) {}
      save();
      return true;
    }

    var chk = chainCheck(godId);
    if (!chk.ok) { log("（" + chk.why + "）"); save(); return false; }

    advance((need.hours || 1));
    if (need.stat) S.stats[need.stat[0]] = clamp(S.stats[need.stat[0]] - 8, 0, 100);
    log("（" + (c.keeper.name) + "）" + st.text + "\n" + st.done, "npc");
    S.templeChain[godId] = (S.templeChain[godId] || 0) + 1;
    S.flags["chain_" + godId + "_" + st.id] = true;
    try { faithGain(godId, 5); } catch (err) {}

    /* 走完最后一步：他才肯让出那件东西 */
    if (chainDone(godId) && c.reveal) {
      log(c.reveal, "npc");
      log("（他没有再拦你。）", "hint");
    }
    save();
    return true;
  }

  /* 现在能不能取那件东西：必须先把话说完 */
  function chainReady(godId) {
    return chainDone(godId);
  }

  /* 给 UI */
  function chainView(godId) {
    var c = chainOf(godId);
    if (!c) return null;
    var st = chainStep(godId);
    var chk = chainCheck(godId);
    ensureChain();
    var need = (st && st.need) || {};
    var times = 0, needT = 0;
    if (need.times) {
      needT = need.times;
      times = S.templeTimes[godId + "_" + st.id] || 0;
    }
    return {
      keeper: c.keeper,
      step: st,
      done: chainDone(godId),
      progress: (S.templeChain[godId] || 0),
      total: c.steps.length,
      canTalk: st ? chk.ok : false,
      why: st ? (chk.why || "") : "",
      times: times,
      needTimes: needT
    };
  }

  /* 读档时把神的性别/名字同步回 NPC 卡（D 是全局，不存盘） */
  function syncNamelessGender() {
    try {
      var d = S.deathQ;
      if (!d || !D.npcs || !D.npcs.nameless) return;
      if (d.godGender) D.npcs.nameless.gender = d.godGender;
      if (d.godName) D.npcs.nameless.name = d.godName;
      if (d.godGender && D.romance && D.romance.nameless) D.romance.nameless.gender = d.godGender;
    } catch (e) {}
  }

  function ensureDeathQ() {
    if (!S.deathQ) S.deathQ = { act: 0, relics: {}, hints: {}, ritualDone: false, godGender: null, godName: null };
    var d = S.deathQ;
    if (!d.relics) d.relics = {};
    if (!d.favDone) d.favDone = {};
    if (d.laid == null) d.laid = 0;
    if (!d.hints) d.hints = {};
    return d;
  }

  function deathAct() {
    var d = ensureDeathQ();
    var b = bookEnsure();
    if (d.ritualDone) return 4;
    if (relicCount() >= 6) return 3;
    if (relicCount() > 0 || (b.found && b.read > 0)) return 2;
    if (b.found) return 1;
    return 0;
  }

  function relicCount() {
    var d = ensureDeathQ();
    var n = 0;
    for (var k in d.relics) if (d.relics[k]) n++;
    return n;
  }

  /* 这个地点有没有还等着被发现的东西 */
  function relicHere() {
    var d = ensureDeathQ();
    var b = bookEnsure();
    if (!b.found || b.discarded) return null;
    var list = D.lostThings || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].loc === S.loc && !d.relics[list[i].id]) return list[i];
    }
    return null;
  }

  /* 取走一件 */
  function relicTake(relicId) {
    var d = ensureDeathQ();
    var b = bookEnsure();
    if (!b.found || b.discarded) return false;
    var item = null;
    (D.lostThings || []).forEach(function (x) { if (x.id === relicId) item = x; });
    if (!item || d.relics[relicId]) return false;
    /* 话没说完，他不让你动 */
    if (!chainReady(item.god)) {
      var cv = chainView(item.god);
      log("（" + (cv && cv.keeper ? cv.keeper.name : "有人") + "拦住了你：「你还没问完。」）");
      save();
      return false;
    }
    advance(2);
    log("（" + item.name + "）" + item.find, "npc");
    log("（你把它记下来了。）\n" + item.piece, "hint");
    d.relics[relicId] = true;
    try { addMainClue("【失传】" + item.name); } catch (err) {}
    S.stats.压力 = clamp(S.stats.压力 - 4, 0, 100);
    if (relicCount() >= 6) {
      log("（六件东西，凑齐了。）\n你把它们摆在桌上，看了很久。\n它们不是六个答案。\n它们是同一句话的六个部分。", "npc");
      try { addMainClue("【禁术】六件失传之物已凑齐"); } catch (err) {}
    }
    save();
    return true;
  }

  /* 埋点：祂一直在 */
  function watchHint(id) {
    var d = ensureDeathQ();
    if (d.hints[id]) return false;
    var h = null;
    (D.watchingHints || []).forEach(function (x) { if (x.id === id) h = x; });
    if (!h) return false;
    d.hints[id] = true;
    log(h.text, "scene");
    save();
    return true;
  }

  /* 按条件自动触发埋点（玩家不会注意到这是个系统） */
  function watchTick(locId) {
    var d = ensureDeathQ();
    var b = bookEnsure();
    if (!b.found || b.discarded) return false;
    var hh = Math.floor(S.minute / 60) % 24;
    var isNight = (hh >= 20 || hh < 5);

    /* 1. 第一次离开潮汐堂 */
    if (locId !== "tidehouse" && S.flags.visited_tidehouse && !d.hints.wh_coat) return watchHint("wh_coat");
    /* 2. 钱很少但还在跑 */
    if (S.money < 12 && relicCount() >= 1 && !d.hints.wh_money) return watchHint("wh_money");
    /* 3. 夜里赶路 */
    if (isNight && relicCount() >= 2 && !d.hints.wh_light) return watchHint("wh_light");
    /* 4. 第一次进门厅 */
    if (locId === "gatehouse" && !d.hints.wh_door) return watchHint("wh_door");
    /* 5. 凑到四件、夜里 */
    if (relicCount() >= 4 && isNight && !d.hints.wh_dream) return watchHint("wh_dream");
    return false;
  }

  /* 仪式 */
  /* ============================================================
     第三幕：把六件东西摆开
     ------------------------------------------------------------
     摆到第六件，玩家会自己发现：这不是材料，是六句话。
     ============================================================ */
  function hasRelic(id) { return !!(ensureDeathQ().relics[id]); }

  /* 给 UI：下一件缺的那件，去哪儿找、找谁问
     —— 以前只回一句「这一件你还没找到」，玩家只能满城乱转。 */
  function relicHint(id) {
    var it = null;
    (D.lostThings || []).forEach(function (x) { if (x.id === id) it = x; });
    if (!it) return null;
    var c = (D.templeChain || {})[it.god] || {};
    var keeper = (c.keeper && c.keeper.name) || "执事";
    return {
      id: it.id, name: it.name, where: it.where || "", loc: it.loc,
      locName: locName(it.loc), keeper: keeper, chainDone: chainReady(it.god)
    };
  }

  function layNext() {
    var d = ensureDeathQ();
    var L = D.ritualLay || {};
    var steps = L.steps || [];
    if (d.ritualDone) return null;
    if ((d.laid || 0) >= steps.length) return null;
    return steps[d.laid];
  }

  function ritualLay() {
    var d = ensureDeathQ();
    var b = bookEnsure();
    if (!b.found || b.discarded) { log("（你没有那本书。）"); save(); return false; }
    if (S.loc !== "nameless_seat") { log("（得在教堂遗址那儿摆。）"); save(); return false; }
    var st = layNext();
    if (!st) { log("（已经摆完了。）"); save(); return false; }
    if (!d.relics[st.relic]) {
      var _rh = relicHint(st.relic);
      log("（这一件你还没找到。线索：" + (_rh ? _rh.where : "") + ("" + (_rh ? "\n去「" + _rh.locName + "」找一找。" : "")) + "）");
      save();
      return false;
    }

    /* 摆放不耗时：这是同一口气里做完的事，不该摆完天就亮了 */
    log("（摆开 · " + (D.lostThings.filter(function (x) { return x.id === st.relic; })[0] || {}).name + "）" + st.text, "npc");
    log("(老约瑟) " + st.keeper, "npc");
    d.laid = (d.laid || 0) + 1;

    /* 第六件摆完：揭示 */
    if (d.laid >= (D.ritualLay.steps || []).length) {
      var R = D.ritualLay;
      advance(2);
      (R.reveal || []).forEach(function (t) { if (t) log(t, "scene"); });
      (R.one || []).forEach(function (t) { if (t) log(t, "npc"); });
      (R.two || []).forEach(function (t) { if (t) log(t, "npc"); });
      (R.three || []).forEach(function (t) { if (t) log(t, "npc"); });
      (R.four || []).forEach(function (t) { if (t) log(t, "npc"); });
      (R.five || []).forEach(function (t) { if (t) log(t, "npc"); });
      (R.six || []).forEach(function (t) { if (t) log(t, "npc"); });
      (R.after || []).forEach(function (t) { if (t) log(t, "scene"); });
      S.flags.lay_all = true;
      S.stats.压力 = clamp(S.stats.压力 - 10, 0, 100);
      try { addMainClue("【真相】六位神各自留了一个位置"); } catch (err) {}
      try { faithGain("nameless", 12); } catch (err) {}
      /* 摆完不等于做完。以前到这儿就断了，玩家不知道还要等天黑再回来。 */
      log("（六件都摆开了。剩下的一步不在白天做——等天黑，回到这块空地，把仪式做完。）", "hint");
    }
    save();
    return true;
  }

  function ritualCanStart() {
    var d = ensureDeathQ();
    var b = bookEnsure();
    if (d.ritualDone) return { ok: false, why: "已经做过了" };
    if (!b.found || b.discarded) return { ok: false, why: "你手里没有那本书" };
    if (!S.flags.book_read_all) {
      var bv = bookView();
      var left = Math.max(0, bv.total - bv.read);
      return { ok: false, why: "书还没读完。随身那本书还剩 " + left + " 章——在地点页「那本书」里一章一章读下去" };
    }
    if (relicCount() < 6) return { ok: false, why: "还差 " + (6 - relicCount()) + " 件东西（" + relicCount() + " / 6）" };
    if (!S.flags.lay_all) return { ok: false, why: "六件齐了，但它们还散着——先在空位摆开" };
    var hh = Math.floor(S.minute / 60) % 24;
    if (S.loc !== "nameless_seat") return { ok: false, why: "得在空位那儿做" };
    if (hh >= 5 && hh < 20) {
      var wait = 20 - hh;
      return { ok: false, why: "得等天黑。还有 " + wait + " 个钟头——去别处走走，天黑了再回来" };
    }
    return { ok: true };
  }

  function ritualStart() {
    var chk = ritualCanStart();
    if (!chk.ok) { log("（" + chk.why + "）"); save(); return false; }
    var R = D.ritual || {};
    advance(1);
    log("（复活仪式）" + R.prep, "npc");
    for (var i = 0; i < (R.blank || []).length; i++) log(R.blank[i], "scene");
    for (var j = 0; j < (R.click || []).length; j++) log(R.click[j], "npc");
    for (var k = 0; k < (R.turn || []).length; k++) {
      if (R.turn[k]) log(R.turn[k], "npc");
    }
    var d = ensureDeathQ();
    d.act = 4;
    S.flags.death_appeared = true;
    S.flags.inspiration_seen = true;   /* 世界的灵感：只显形这一次 */
    ui.view = "deathq";
    ui.deathStage = "gender";
    try { addMainClue("【异神】祂回来了"); } catch (err) {}
    save();
    return true;
  }

  /* 玩家给祂选样子 */
  function ritualSetGender(g) {
    var d = ensureDeathQ();
    if (!S.flags.death_appeared) return false;
    d.godGender = (g === "女") ? "女" : "男";
    /* 神的性别是玩家给的，同步到 NPC 卡，全项目统一从这里取 */
    try {
      if (D.npcs && D.npcs.nameless) {
        D.npcs.nameless.gender = d.godGender;
        D.npcs.nameless.name = d.godName || D.npcs.nameless.name;
      }
    } catch (err) {}
    var R = D.ritual || {};
    log("（你说了一个字。）", "npc");
    log("雾里的人形慢慢清楚了。\n祂变成了你说的那个样子。\n不是变成——是本来就有，只是你不知道。", "npc");
    ui.deathStage = "name";
    save();
    return true;
  }

  function ritualSetName(nm) {
    var d = ensureDeathQ();
    if (!d.godGender) return false;
    nm = String(nm || "").trim().slice(0, 8);
    if (!nm) nm = "无名";
    d.godName = nm;
    /* 同步到 NPC 卡：之后所有「她/他」「名字」都跟着变 */
    try {
      if (D.npcs && D.npcs.nameless) {
        D.npcs.nameless.name = nm;
        D.npcs.nameless.gender = (d.godGender || "女");
        D.npcs.nameless.hidden = false;
      }
    } catch (err) {}
    d.ritualDone = true;
    var R = D.ritual || {};
    /* 复活不是终点，是这条线换了个玩法：祂有自己的作息，会在城里出现。 */
    log("（祂现在有去的地方了。城里某些地方，你会遇见祂——不是每次都在海边等。）", "hint");
    log("（" + nm + "）\n" + (R.ask2 || ""), "npc");
    log((R.done || "").split("{name}").join(S.name || "你"), "npc");
    /* 好感：直接 100（殿下定的） */
    try {
      S.fav["nameless"] = 100;
      S.met["nameless"] = true;
      S.flags.death_lover_ready = true;
    } catch (err) {}
    ui.deathStage = null;
    ui.view = "deathq";
    save();
    return true;
  }

  /* 给 UI */
  /* 复活之后：跟祂说话（第一版只有几句，后续接 100+ 剧情） */
  /* ============================================================
     好感 100 以上的八段
     ------------------------------------------------------------
     不是「感情加深」，是「神性在退，人性在长」。
     每一段都是祂本来不该有、现在有了的东西。
     ============================================================ */
  /* ============================================================
     祂的作息
     ------------------------------------------------------------
     复活之后，祂不是跟着你的挂件。祂有自己的事。
     每个时段在城里一个地方，做一件自己的事。
     ============================================================ */
  function deathScheduleAt() {
    var d = ensureDeathQ();
    if (!d.ritualDone) return null;
    var hh = Math.floor(S.minute / 60) % 24;
    var list = D.deathSchedule || [];
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      var inRange;
      if (s.from <= s.to) inRange = (hh >= s.from && hh < s.to);
      else inRange = (hh >= s.from || hh < s.to);   /* 跨零点 */
      if (inRange && s.loc === S.loc) return s;
    }
    return null;
  }

  /* 祂现在在哪儿（给 UI 提示用） */
  function deathWhereNow() {
    var d = ensureDeathQ();
    if (!d.ritualDone) return null;
    var hh = Math.floor(S.minute / 60) % 24;
    var list = D.deathSchedule || [];
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      var inRange;
      if (s.from <= s.to) inRange = (hh >= s.from && hh < s.to);
      else inRange = (hh >= s.from || hh < s.to);
      if (inRange) return s;
    }
    return null;
  }

  /* 跟祂说一句（地点对应） */
  function deathMeetTalk() {
    var s = deathScheduleAt();
    if (!s) return false;
    advance(1);
    var d = ensureDeathQ();
    var nm = d.godName || "祂";
    log("（" + nm + " · " + s.doing + "）" + s.text, "scene");
    log("（" + nm + "）" + s.line, "npc");
    if (s.extra) log(s.extra, "npc");
    /* 码头夜里：偶尔有人来问 */
    if (s.loc === "dock" && (D.deathPreach || []).length && rnd() < 0.5) {
      var pq = pick(D.deathPreach);
      log(pq.q, "npc");
      log("（" + nm + "）" + pq.a, "npc");
    }
    try { addFav("nameless", 1); } catch (err) {}
    save();
    return true;
  }

  function deathFavNext() {
    var d = ensureDeathQ();
    if (!d.ritualDone) return null;
    var list = D.deathFav || [];
    for (var i = 0; i < list.length; i++) {
      if (d.favDone[list[i].id]) continue;
      if (fav("nameless") >= list[i].at) return list[i];
    }
    return null;
  }

  /* 能不能在这里触发（有的节点指定地点） */
  function deathFavReady() {
    var nx = deathFavNext();
    if (!nx) return null;
    if (nx.where && S.loc !== nx.where) return null;
    return nx;
  }

  function deathFavStart() {
    var d = ensureDeathQ();
    var nx = deathFavReady();
    if (!nx) { log("（现在还没有什么可说的。）"); save(); return false; }
    advance(1);
    log("（" + nx.title + "）" + nx.text, "scene");
    (nx.lines || []).forEach(function (l) { log("（" + l.who + "）" + l.t, "npc"); });
    (nx.after || []).forEach(function (t) { if (t) log(t, "scene"); });
    if (nx.next) log("（" + nx.next.who + "）" + nx.next.t, "npc");
    if (nx.tail) log(nx.tail, "npc");

    if (nx.choices && nx.choices.length) {
      ui.deathFavId = nx.id;
      ui.view = "deathfav";
      save();
      return true;
    }

    /* 没有选择：直接记完成 */
    d.favDone[nx.id] = true;
    try { addFav("nameless", nx.gain || 10); } catch (err) { S.fav["nameless"] = (S.fav["nameless"] || 0) + (nx.gain || 10); }
    save();
    return true;
  }

  function deathFavChoose(key) {
    var d = ensureDeathQ();
    var list = D.deathFav || [];
    var nx = null;
    list.forEach(function (x) { if (x.id === ui.deathFavId) nx = x; });
    if (!nx || !nx.choices) return false;
    var c = null;
    nx.choices.forEach(function (x) { if (x.key === key) c = x; });
    if (!c) return false;

    advance(1);
    log(c.r, "npc");
    d.favDone[nx.id] = true;
    try { addFav("nameless", c.gain || 10); } catch (err) { S.fav["nameless"] = (S.fav["nameless"] || 0) + (c.gain || 10); }
    if (c.flag) S.flags[c.flag] = true;
    if (c.end) {
      d.ending = c.end;
      var ed = (D.deathEnding || {})[c.end];
      if (ed) {
        log("（" + ed.title + "）" + ed.text, "npc");
      }
      try { addMainClue("【结局】" + (ed ? ed.title : c.end)); } catch (err) {}
    }
    ui.deathFavId = null;
    ui.view = "deathq";
    save();
    return true;
  }

  /* 带祂走走 */
  function deathWalk() {
    var d = ensureDeathQ();
    if (!d.ritualDone) return false;
    var rule = D.deathFavRule || {};
    var pool = rule.walkLocs || [];
    if (pool.indexOf(S.loc) < 0) { log("（这里没什么可看的。）"); save(); return false; }
    if (S.flags["walk_" + S.loc + "_" + S.day]) { log("（今天已经来过了。）"); save(); return false; }
    S.flags["walk_" + S.loc + "_" + S.day] = true;
    advance(1);
    var nm = d.godName || "祂";
    var lines = [
      "（你带" + nm + "在这儿走了一圈。）",
      "祂走得很慢，一直在看两边的东西。",
      "「这里变过。」祂说，「以前不是这样。」",
      "「以前什么样。」",
      "「以前……」祂想了想，「我记不清了。我只记得它不对劲。」"
    ];
    lines.forEach(function (t) { log(t, "npc"); });
    try { addFav("nameless", rule.walkGain || 5); } catch (err) { S.fav["nameless"] = (S.fav["nameless"] || 0) + 5; }
    save();
    return true;
  }

  function deathFavView() {
    var d = ensureDeathQ();
    var nx = deathFavReady();
    var list = D.deathFav || [];
    return {
      fav: Math.round(fav("nameless")),
      done: Object.keys(d.favDone || {}).length,
      total: list.length,
      next: nx,
      nextTitle: nx ? nx.title : null,
      choices: nx && nx.choices ? nx.choices : null,
      ending: d.ending,
      pending: !!(nx && nx.choices)
    };
  }

  function deathTalk() {
    var d = ensureDeathQ();
    if (!d.ritualDone) return false;
    var nm = d.godName || "祂";
    var lines = [
      "「你来了。」\n祂坐在那块空地上，不是坐着——是那种，看起来像坐着的姿势。",
      "「这里以前有七块石头。」祂说，「现在是六块。」",
      "「我不记得自己长什么样了。」祂说，「现在这副是你给的。」",
      "「你每天都在做什么。」祂问。\n你说了一遍。\n祂听完，点点头，像是要记住。",
      "「他们把我划掉的时候，」祂说，「我以为我会很难过。结果没有。就是安静了一下。」"
    ];
    advance(1);
    log("（" + nm + "）" + pick(lines), "npc");
    S.stats.压力 = clamp(S.stats.压力 - 6, 0, 100);
    try { addFav("nameless", (D.deathFavRule || {}).talkGain || 2); } catch (err) {}
    save();
    return true;
  }

  function deathQView() {
    var d = ensureDeathQ();
    var b = bookEnsure();
    var list = D.lostThings || [];
    return {
      act: deathAct(),
      relicCount: relicCount(),
      relicTotal: list.length,
      relics: list.map(function (x) {
        return { id: x.id, name: x.name, god: x.god, got: !!d.relics[x.id], loc: x.loc };
      }),
      here: relicHere(),
      canRitual: ritualCanStart(),
      ritualDone: d.ritualDone,
      godGender: d.godGender,
      godName: d.godName,
      hintCount: Object.keys(d.hints || {}).length,
      bookRead: b.read,
      readAll: !!S.flags.book_read_all
    };
  }

  function bookEnsure() {
    if (!S.blackBook) S.blackBook = { found: false, read: 0, traces: {}, discarded: false };
    if (!S.blackBook.traces) S.blackBook.traces = {};
    return S.blackBook;
  }

  function bookFind() {
    var b = bookEnsure();
    if (b.found) return false;
    b.found = true;
    var bk = D.blackBook || {};
    log("（旧书店）" + (bk.found || ""), "scene");
    log("（你翻开它。）\n" + (bk.look || "") + "\n\n（书脊上有烧过的痕迹，某一页的页边有一行铅笔字：）\n「他不在。我找过了。」", "npc");
    /* 主角的动机：不是慈悲，是野心。这一段要埋在开头。 */
    log("（你翻了两页，心里想的其实是另一件事。）\n如果这书上写的是真的——如果神是真的——\n那有没有一种可能，能让我借到一点那种东西。\n（你想变强。你想知道那些你原本问不到的事。你想找到他们。）\n（你把这个念头按住，翻到了第一页。）", "scene");
    try { addMainClue("线索：一本没有封面的书"); } catch (err) {}
    save();
    return true;
  }

  /* 读一章 */
  function bookRead() {
    var b = bookEnsure();
    var bk = D.blackBook || {};
    if (!b.found || b.discarded) return false;
    var chs = bk.chapters || [];
    if (b.read >= chs.length) {
      log("（书已经读完了。最后一页是空的。）", "scene");
      save();
      return false;
    }
    var ch = chs[b.read];
    advance((bk.readCost) || 1);
    log("（第 " + ch.n + " 章 · " + ch.title + "）\n" + ch.pages, "npc");
    b.read += 1;
    if (ch.n === 1 || ch.n === 3 || ch.n === 5) {
      try { addMainClue("书页：「" + ch.title + "」"); } catch (err) {}
    }
    /* 读到关键章节，会想起一些不属于自己的东西 */
    if (b.read === chs.length) {
      log("（你把书合上。）\n书里说的那个名字，你现在记住了。\n不是背下来的那种记住——是那种，闭上眼还能想起来。", "npc");
      S.flags.book_read_all = true;
      try { addMainClue("【禁术】那本书读完了"); } catch (err) {}
    }
    save();
    return true;
  }

  /* 扔掉 */
  function bookDiscard() {
    var b = bookEnsure();
    if (!b.found || b.discarded) return false;
    b.discarded = true;
    advance(1);
    log("（你把书放回了架子上，或者扔进了箱子。\n反正没有再拿出来。）", "scene");
    log("（有些东西，捡起来过就够了。）", "hint");
    save();
    return true;
  }

  function bookView() {
    var b = bookEnsure();
    var bk = D.blackBook || {};
    return {
      found: b.found,
      read: b.read,
      total: (bk.chapters || []).length,
      discarded: !!b.discarded,
      readAll: !!S.flags.book_read_all
    };
  }

  function templeAct(actName) {
    ensureFaith();
    var god = TEMPLE_MAP[S.loc];
    if (!god) return false;
    /* 有场景脚本的，走「叙述 → 对话 → 选项 → 后续」那一套；
       没有的再落到下面这些单段文本。 */
    if (startScene("temple_" + god + "_" + actName)) return true;
    var def = (D.pantheon || {})[god] || {};
    var gain = 2;
    var clue = false;
    var txt = "";

    /* ---- 渥：立约 / 作证 / 听念条款 / 看存档架 ---- */
    if (god === "wo") {
      if (actName === "立约") {
        advance(1);
        txt = "你在长桌这头坐下，对面是一个船行的伙计。\n「条款你念一遍。」公证人说。\n你念了。念到第三款的时候，对方抬头看了你一眼。\n「这一款我不认。」\n「不认就别签。」\n他签了。";
        gain = 3;
      } else if (actName === "作证") {
        advance(1);
        txt = "有人立约，要一个见证。\n你站在旁边，听完两遍，说了一句「我听见了」。\n就这么一句话，算数。";
        gain = 2;
      } else if (actName === "听人念条款") {
        advance(1);
        txt = "一个老人坐在桌边念条款，念得很慢，一字不落。\n没有人催他。\n渥派的规矩：念错了要重念，所以谁都不催。";
        gain = 1;
      } else if (actName === "看契约石") {
        advance(1);
        txt = "存档架从地板顶到屋顶，一层一层全是契约。\n最早的一摞纸已经黄了，字还看得清。\n你抽出一份看，是八十年前两个人立的约——一个卖船，一个买船。\n两个人都死了。契约还在。";
        gain = 1;
      }
    }

    /* ---- 赫兰：守炉 / 受一场 / 看人锻打 / 问炉派的事 ---- */
    if (god === "helan") {
      if (actName === "守火") {
        advance(3);
        S.stats.体力 = clamp(S.stats.体力 - 8, 0, 100);
        txt = "你守着炉子，一夜。\n火不能灭，也不能太旺——太旺了铁会脆。\n半夜有一次，火矮下去，你添了炭。\n天亮的时候，你的眼睛很酸，但脑子是清的。";
        gain = 4;
      } else if (actName === "受一场") {
        advance(2);
        S.stats.体力 = clamp(S.stats.体力 - 15, 0, 100);
        S.injury = S.injury || "轻伤";
        txt = "「受一场。」炉厅的人说。\n你不知道规矩，跟着做了：赤手握住烧红的铁，数到三。\n一。二。三。\n松手的时候，掌心是白的，很快就红了。\n没有人过来扶你。\n过了一会儿，有人递给你一块湿布。";
        gain = 6;
      } else if (actName === "看人锻打") {
        advance(1);
        txt = "一个人打了两个小时，一块铁在他手里变了三次形状。\n最后成了什么东西，你看不出来。\n他把成品扔进水里，「嗤」的一声。\n「成了。」他说。";
        gain = 1;
      } else if (actName === "问苦修的事") {
        advance(1);
        txt = "「炉派住在哪儿。」\n「后面。」那人往厂房那头抬了抬下巴，「冬天不生火的那个。」\n「为什么。」\n「因为生了火，就不算守。」";
        gain = 1;
      }
    }

    /* ---- 维克：登记 / 申领通行 / 看名册 / 旁听裁定 ---- */
    if (god === "vik") {
      if (actName === "登记") {
        advance(1);
        txt = "「姓名。」\n你报了。\n「住处。」\n你报了。\n「信谁。」\n你停了一下。窗口里的人抬起头：「这一项可以空着。」\n「空着会怎么样。」\n「不会怎么样。」他说，「只是空着。」";
        gain = 3;
      } else if (actName === "申领通行") {
        advance(2);
        txt = "你要一张通行。\n填表，交钱，等。\n等了两个钟头，窗口里递出一张纸，上面盖了章。\n「这张能用多久。」\n「一个月。」\n「过期了怎么办。」\n「再来。」";
        gain = 2;
      } else if (actName === "看名册") {
        advance(1);
        txt = "名册摊在桌上，笔栓在旁边。\n你翻了几页，都是名字、日期、去处。\n翻到某一页，有一行被划掉了——不是划错，是刻意划的，划得很重。\n上面的名字看不清了。";
        gain = 1,
        clue = true;
      } else if (actName === "旁听裁定") {
        advance(2);
        txt = "两个人站在堂中，一个执事坐在高处念条文。\n念了半个钟头，一句没听懂。\n最后执事说：「按第七条，驳回。」\n两个人一起鞠躬，退出去。\n赢的那个脸上没有高兴。";
        gain = 1;
      }
    }

    /* ---- 玛拉：吃一顿 / 帮着做 / 送饭 / 坐灶边 ---- */
    if (god === "mara") {
      if (actName === "领一份") {
        advance(1);
        S.stats.饱食 = clamp(S.stats.饱食 + 40, 0, 100);
        S.stats.压力 = clamp(S.stats.压力 - 6, 0, 100);
        txt = "一块面包，一杯奶。\n没有人问你从哪儿来，也没有人跟你搭话。\n你坐下来吃。\n面包有点硬，但掰开里面是软的。\n吃完把杯子放回木架上，架子上已经堆了一排。";
        gain = 3;
      } else if (actName === "帮着做") {
        advance(2);
        S.stats.体力 = clamp(S.stats.体力 - 8, 0, 100);
        txt = "你被派去劈柴。\n劈了一个钟头，手上起了泡。\n有个老太太过来看了看，说：「劈得细一点。」\n你劈得更细了。\n她点点头，走了。";
        gain = 2;
      } else if (actName === "送面包") {
        advance(3);
        S.stats.体力 = clamp(S.stats.体力 - 10, 0, 100);
        S.flags.sent_food = true;
        txt = "你提着一篮面包，跟着温黛走。\n她走得很快，路线很熟。\n敲了七家门。\n第三家没人应，她把面包放在门口，压了一块石头。\n「他会来拿的。」她说。\n「你怎么知道。」\n「他一直都来拿。」";
        gain = 5;
      } else if (actName === "坐在堂里") {
        advance(1);
        S.stats.压力 = clamp(S.stats.压力 - 8, 0, 100);
        txt = "你在最后一排坐下。\n前面有人在低声说话，听不清。\n烛台上的蜡烛烧到一半，火苗很稳。\n没有人来问你，也没有人赶你。";
        gain = 1;
      }
    }

    /* ---- 索恩：投一枚 / 押一把 / 看人记账 / 问账 ---- */
    if (god === "sorn") {
      if (actName === "投一枚") {
        advance(1);
        if (S.money < 1) { log("（你身上没有自己挣的钱。）"); save(); return true; }
        S.money = clamp(S.money - 1, 0, 999999);
        txt = "你把一枚硬币投进盒子。\n规矩是：必须是自己挣的，借的不算。\n投完要说一句你要什么。\n你想了想，说了一句。\n说完自己都觉得有点难为情。";
        gain = 3;
      } else if (actName === "押一把") {
        advance(1);
        if (S.money < 20) { log("（押注至少要二十。）"); save(); return true; }
        S.money -= 20;
        if (rnd() < 0.45) { moneySafe(S.money + 45); txt = "押中了。\n四十五块推过来，你没有马上拿。\n记账的人看了你一眼：「不拿？」\n「拿。」\n你把钱收起来，手很稳。"; }
        else { txt = "输了。\n二十块推过去，记账的人把它归到另一边。\n「还押吗。」\n「不押了。」\n「嗯。」他说，「知道什么时候停，比押中难。」"; }
        gain = 2;
      } else if (actName === "看人记数") {
        advance(1);
        txt = "记账的人写字很慢，一笔一划。\n他记的不是钱，是「谁欠谁」。\n写完抬头：「你看什么。」\n「看你怎么记。」\n「记清楚。」他说，「记不清楚，就要出人命。」";
        gain = 1;
      } else if (actName === "问账") {
        advance(1);
        txt = "「我能查我自己的账吗。」\n「能。」他把账本翻到最后，「你欠三笔，别人欠你一笔。」\n「哪一笔。」\n他指了一行：「这个。你自己都忘了。」\n你看了很久，确实忘了。";
        gain = 1,
        clue = true;
      }
    }

    /* ---- 无名者：站着 / 念一个名字 / 看地上 ---- */
    if (god === "nameless") {
      if (actName === "站着") {
        advance(1);
        S.stats.压力 = clamp(S.stats.压力 - 6, 0, 100);
        txt = "你站在那块空地中间。\n什么也没有。\n风从海上过来，穿过你，走了。\n你站了很久，久到腿有点麻。";
        gain = 2;
      } else if (actName === "念一个名字") {
        S.flags.nameless_talked = true;
        advance(1);
        txt = "你念了一个名字。\n念完，空地还是空地。\n但你听见自己的声音回来了——从石头那边回来的，比你说的时候轻。\n你又说了一遍，这次大声一点。";
        gain = 4;
      } else if (actName === "看地基") {
        advance(1);
        txt = "地上有脚印，很旧，被雨冲得只剩下一个轮廓。\n不止一个。\n你数了数，大概有七八个人的鞋印，都朝着中间。\n中间什么都没有。";
        gain = 1,
        clue = true;
      }
    }

    if (!txt) return false;
    if (gain) faithGain(god, gain);
    log("（" + (def.name || "") + " · " + actName + "）" + txt, "npc");
    if (clue) { try { addMainClue("线索：「" + actName + "」时看到的东西"); } catch (err) {} }
    save();
    return true;
  }

  function ensureFaith() {
    if (!S.faith) S.faith = { wo: 0, helan: 0, vik: 0, mara: 0, sorn: 0, jing: 0, nameless: 0 };
    if (!S.faithLast) S.faithLast = { wo: 0, helan: 0, vik: 0, mara: 0, sorn: 0, jing: 0, nameless: 0 };
    GOD_IDS.forEach(function (g) {
      if (S.faith[g] == null) S.faith[g] = 0;
      if (S.faithLast[g] == null) S.faithLast[g] = 0;
    });
    return S.faith;
  }

  function faithOf(godId) {
    ensureFaith();
    return S.faith[godId] || 0;
  }

  /* 加信仰值。n 可以是负数（破戒）。 */
  function faithGain(godId, n) {
    ensureFaith();
    if (GOD_IDS.indexOf(godId) < 0) return 0;
    var cap = (D.faithRule && D.faithRule.cap) || 100;
    S.faith[godId] = clamp((S.faith[godId] || 0) + n, 0, cap);
    if (n > 0) S.faithLast[godId] = S.day;
    /* 第一次跨过「在册」门槛：播一句 */
    var mainAt = (D.faithRule && D.faithRule.mainAt) || 30;
    if (n > 0 && S.faith[godId] >= mainAt && !S.flags["faithentered_" + godId]) {
      S.flags["faithentered_" + godId] = true;
      var def = (D.pantheon || {})[godId];
      if (def) log("（" + def.name + " · 在册）\n你的名字被写进了那一册。\n从那以后，祂看得见你了。", "npc");
    }
    save();
    return S.faith[godId];
  }

  /* 阶段名 */
  function faithTier(godId) {
    var v = faithOf(godId);
    var tiers = D.faithTiers || [];
    var name = tiers.length ? tiers[0].name : "";
    for (var i = 0; i < tiers.length; i++) {
      if (v >= tiers[i].min) name = tiers[i].name;
    }
    return name;
  }

  /* 主信：最高的那一位（≥30 才算） */
  function mainFaith() {
    ensureFaith();
    var mainAt = (D.faithRule && D.faithRule.mainAt) || 30;
    var best = null, bestV = -1;
    GOD_IDS.forEach(function (g) {
      if ((S.faith[g] || 0) >= mainAt && (S.faith[g] || 0) > bestV) { best = g; bestV = S.faith[g]; }
    });
    return best;
  }

  /* 谁都不信（全部低于「在册」门槛） */
  function isFaithless() {
    return mainFaith() === null;
  }

  /* 十天不去，慢慢淡。淡到 0 不代表被除名，只是「好久没去了」。 */
  function faithTick() {
    ensureFaith();
    var rule = D.faithRule || {};
    var after = rule.decayAfterDays || 10;
    var dec = rule.decayPerDay || 0.2;
    GOD_IDS.forEach(function (g) {
      var v = S.faith[g] || 0;
      var last = S.faithLast[g] || 0;
      if (v > 0 && last && (S.day - last) >= after) {
        S.faith[g] = Math.max(0, v - dec);
      }
    });
    return false;
  }

  /* 给 UI */
  function faithStatus() {
    ensureFaith();
    var main = mainFaith();
    var list = GOD_IDS.map(function (g) {
      var def = (D.pantheon || {})[g] || {};
      return {
        id: g,
        name: def.name || g,
        title: def.title || "",
        v: Math.round(S.faith[g] || 0),
        tier: faithTier(g),
        color: def.color || "#888780",
        hidden: !!def.hidden
      };
    });
    return {
      main: main,
      mainName: main ? ((D.pantheon || {})[main] || {}).name : null,
      faithless: main === null,
      list: list,
      note: (D.faithRule && D.faithRule.noneBonus) || ""
    };
  }

  function ensureChurch() {
    if (!S.church) S.church = { joined: false, faith: 0, followers: 0, leader: false, preach: null, secrets: {}, leverage: 0, politics: null, buff: 0, donations: 0 };
    var c = S.church;
    if (c.faith == null) c.faith = 0;
    if (c.followers == null) c.followers = 0;
    if (c.leverage == null) c.leverage = 0;
    if (c.donations == null) c.donations = 0;
    if (!c.secrets) c.secrets = {};
    return c;
  }

  function churchEnter() {
    var c = ensureChurch();
    if (!c.joined) {
      c.joined = true;
      c.faith = 5;
      log("（滨海小教堂）" + (D.church ? (D.church.name + "。\n" + D.locations.church.scene.base) : ""), "scene");
      save();
    }
  }

  /* 坐一会儿 */
  /* 教义详解：老执事讲三句，一次讲一句 */
  function churchTeach(key) {
    var c = ensureChurch();
    var d = null;
    (D.church.creedDeep || []).forEach(function (x) { if (x.key === key) d = x; });
    if (!d) return false;
    advance(1);
    log("（教堂 · " + d.title + "）\n" + d.lines.join("\n"), "npc");
    c.faith = clamp(c.faith + 6, 0, 100);
    S.flags["creed_" + key] = true;
    save();
    return true;
  }

  /* 这栋楼的历史：按信的程度一段一段讲 */
  function churchHistory() {
    var c = ensureChurch();
    var all = D.church.history || [];
    for (var i = 0; i < all.length; i++) {
      if (!S.flags["chh_" + i]) {
        S.flags["chh_" + i] = true;
        advance(1);
        log("（这栋楼 · " + all[i].t + "）\n" + all[i].text, "npc");
        c.faith = clamp(c.faith + 4, 0, 100);
        save();
        return true;
      }
    }
    log("（老执事说：「我知道的就这些了。」）");
    save();
    return false;
  }

  function churchSit() {
    var c = ensureChurch();
    churchEnter();
    advance(1);
    var s = D.church.sit;
    log("（教堂 · 坐一会儿）" + s.text + "\n" + s.r, "scene");
    S.stats.压力 = clamp(S.stats.压力 + (s.fx.压力 || -10), 0, 100);
    c.faith = clamp(c.faith + 2, 0, 100);

    /* 老执事：坐得越多，他越愿意说 */
    var kp = D.churchKeeper;
    if (kp && kp.talks) {
      for (var ki = 0; ki < kp.talks.length; ki++) {
        var kt = kp.talks[ki];
        if (c.faith >= kt.need && !S.flags["keeper_" + kt.need]) {
          S.flags["keeper_" + kt.need] = true;
          log("（老执事）" + kt.text, "npc");
          break;
        }
      }
    }
    save();
    return true;
  }

  /* 听布道 */
  function churchSermon() {
    var c = ensureChurch();
    churchEnter();
    advance(2);
    var s = D.church.sermon;
    /* 方向定了以后，布道念的是自己那一套；没定就念通用的 */
    var full = c.preach && (D.churchSermonFull || {})[c.preach];
    if (full && full.length && rnd() < 0.5) {
      log("（教堂 · 布道）\n" + full.join("\n"), "scene");
    } else {
    log("（教堂 · 布道）" + s.text + "\n" + s.r, "scene");
    }
    S.stats.压力 = clamp(S.stats.压力 + (s.fx.压力 || -8), 0, 100);
    c.faith = clamp(c.faith + 5, 0, 100);
    c.buff = S.day + (s.days || 3);
    /* 来的人越多，堂里的事越多 */
    var fl = D.churchFollowerLines || [];
    for (var fi = 0; fi < fl.length; fi++) {
      if (c.followers >= fl[fi].need && !S.flags["chf_" + fl[fi].need]) {
        S.flags["chf_" + fl[fi].need] = true;
        log(fl[fi].text, "npc");
        break;
      }
    }
    log("（你心里踏实了一点。这三天里，压力涨得慢一些。）", "good");
    save();
    return true;
  }

  /* 捐款 */
  function churchDonate(n) {
    var c = ensureChurch();
    churchEnter();
    n = n || 10;
    if (S.money < n) { log("（钱不够。）"); save(); return false; }
    S.money = clamp(S.money - n, 0, 999999);
    c.donations += n;
    c.faith = clamp(c.faith + Math.round(n / 10), 0, 100);
    var line = (D.church.donate.gain || {})[n] || ("你投了 " + n + " 块。");
    log("（教堂 · 捐款）" + line, "scene");
    try { addRep("cityhall", 2); addRep("campus", 2); } catch (err) {}
    save();
    return true;
  }

  /* 三种仪式 */
  function churchRite(key) {
    var c = ensureChurch();
    churchEnter();
    var rite = null;
    (D.church.rites || []).forEach(function (r) { if (r.key === key) rite = r; });
    if (!rite) return false;
    if (S.money < (rite.cost || 0)) { log("（钱不够。）"); save(); return false; }
    S.money = clamp(S.money - (rite.cost || 0), 0, 999999);
    advance(1);
    var det = (D.church.riteDetail || {})[key];
    if (det && det.before) log("（教堂 · " + rite.name + "）" + det.before, "scene");
    log("（教堂 · " + rite.name + "）" + rite.text + "\n" + rite.r, "scene");
    if (det && det.after) log(det.after, "npc");
    if (det && det.rule) log("（" + det.rule + "）", "hint");
    for (var k in (rite.fx || {})) {
      if (k === "压力") S.stats.压力 = clamp(S.stats.压力 + rite.fx[k], 0, 100);
      else if (k === "体力") S.stats.体力 = clamp(S.stats.体力 + rite.fx[k], 0, 100);
    }
    c.faith = clamp(c.faith + 4, 0, 100);
    save();
    return true;
  }

  /* 能不能当领袖 */
  function churchCanLead() {
    var c = ensureChurch();
    var r = D.churchRule || {};
    if (c.leader) return { ok: false, why: "你已经站在上面了" };
    if (c.followers < (r.leadFollowers || 3)) return { ok: false, why: "信徒不够（" + c.followers + " / " + (r.leadFollowers || 3) + "）" };
    if (S.skills.嘴皮 < (r.leadTalk || 6)) return { ok: false, why: "嘴皮不够（" + S.skills.嘴皮 + " / " + (r.leadTalk || 6) + "）" };
    return { ok: true };
  }

  function churchLead() {
    var chk = churchCanLead();
    if (!chk.ok) { log("（" + chk.why + "）"); save(); return false; }
    var c = ensureChurch();
    advance(3);
    log("（教堂 · 站上去）" + D.church.lead.ask, "npc");
    c.leader = true;
    c.faith = clamp(c.faith + 10, 0, 100);
    try { addMainClue("【信仰】你站上了教堂的讲台"); } catch (err) {}
    save();
    return true;
  }

  /* 布道（定方向） */
  function churchPreach(key) {
    var c = ensureChurch();
    if (!c.leader) { log("（你还没站上去。）"); save(); return false; }
    if (c.preach) { log("（这个方向已经定下了，改不了。）"); save(); return false; }
    var p = null;
    (D.church.lead.preach || []).forEach(function (x) { if (x.key === key) p = x; });
    if (!p) return false;
    advance(2);
    log("（教堂 · 布道）" + p.text + "\n" + p.r, "npc");
    c.preach = key;
    var fx = p.fx || {};
    if (fx.loyal) c.followers = Math.max(0, c.followers + fx.loyal);
    if (fx.brave) S.stats.胆量 = clamp((S.stats.胆量 || 0) + 0, 0, 100);
    if (fx.loseFollowers) c.followers = Math.max(1, Math.round(c.followers * (1 - fx.loseFollowers)));
    save();
    return true;
  }

  /* 主持仪式赚钱 */
  function churchHost(key) {
    var c = ensureChurch();
    if (!c.leader) { log("（你还主持不了。）"); save(); return false; }
    var h = null;
    (D.church.lead.host || []).forEach(function (x) { if (x.key === key) h = x; });
    if (!h) return false;
    advance(2);
    var g = h.gain || [0, 0];
    var pay = ri(g[0], g[1]);
    moneySafe(S.money + pay);
    log("（教堂 · " + h.name + "）" + h.r, "npc");
    log("（收到 ¥" + pay + "）", "good");
    save();
    return true;
  }

  /* 处理异端 */
  function churchHeresy(key) {
    var c = ensureChurch();
    if (!c.leader) return false;
    var o = null;
    (D.church.lead.heresy.options || []).forEach(function (x) { if (x.key === key) o = x; });
    if (!o) return false;
    if (o.need && S.skills.嘴皮 < o.need) { log("（嘴皮不够，说不服他。）"); save(); return false; }
    advance(2);
    log("（教堂 · 异端）" + o.r, "npc");
    var fx = o.fx || {};
    if (fx.loyal) c.followers += fx.loyal;
    if (fx.heat) { try { addHeat(fx.heat); } catch (err) {} }
    if (fx.dark) S.flags.church_dark = true;
    S.flags.church_heresy_done = true;
    save();
    return true;
  }

  /* 派系斗争 */
  function churchFaction(key) {
    var c = ensureChurch();
    if (!c.leader) return false;
    if (S.flags.church_faction_done) { log("（这件事已经过去了。）"); save(); return false; }
    var o = null;
    (D.church.lead.faction.options || []).forEach(function (x) { if (x.key === key) o = x; });
    if (!o) return false;
    advance(2);
    log("（教堂 · 派系）" + o.r, "npc");
    S.flags.church_faction_done = true;
    S.flags["church_faction_" + key] = true;
    save();
    return true;
  }

  /* 忏悔室 */
  function churchConfess() {
    var c = ensureChurch();
    if (!c.leader) { log("（忏悔室不对外人开。）"); save(); return false; }
    var pool = (D.church.confess.secrets || []).filter(function (s) { return !c.secrets[s.id]; });
    if (!pool.length) { log("（今天格栅那边没有人。）"); save(); return false; }
    var sec = pick(pool);
    c.currentSecret = sec.id;
    ui.view = "church";
    ui.churchTab = "confess";
    advance(2);
    log("（忏悔室）" + (D.church.confess.intro || ""), "scene");
    log((sec.who || "有人") + "：" + sec.text, "npc");
    save();
    return true;
  }

  function churchConfessChoose(key) {
    var c = ensureChurch();
    if (!c.currentSecret) return false;
    var o = null;
    (D.church.confess.options || []).forEach(function (x) { if (x.key === key) o = x; });
    if (!o) return false;
    log("（忏悔室）" + o.r, "npc");
    var aft = ((D.churchConfessAfter || {})[key] || []);
    if (aft.length) log(pick(aft), "npc");
    c.secrets[c.currentSecret] = key;
    var fx = o.fx || {};
    if (fx.trust) c.faith = clamp(c.faith + 4, 0, 100);
    if (fx.leverage) c.leverage += 1;
    if (fx.money) { moneySafe(S.money + ri(120, 260)); log("（换来了点钱。）", "good"); }
    if (fx.heat) { try { addHeat(fx.heat); } catch (err) {} }
    c.currentSecret = null;
    save();
    return true;
  }

  /* 政治立场 */
  function churchPolitics(key) {
    var c = ensureChurch();
    if (!c.leader) return false;
    if (c.politics) { log("（立场已经定了。）"); save(); return false; }
    var o = null;
    (D.church.politics.options || []).forEach(function (x) { if (x.key === key) o = x; });
    if (!o) return false;
    if (o.need && S.skills.嘴皮 < o.need) { log("（嘴皮不够，谈不下来。）"); save(); return false; }
    advance(3);
    log("（教堂 · 立场）" + o.r, "npc");
    c.politics = key;
    var paft = (D.churchPoliticsAfter || {})[key];
    if (paft) log(paft, "npc");
    var fx = o.fx || {};
    if (fx.rep) { try { addRep(fx.rep, fx.v || 10); } catch (err) {} }
    if (fx.money) moneySafe(S.money + fx.money);
    if (fx.heat) { try { addHeat(fx.heat); } catch (err) {} }
    if (fx.legal) S.flags.church_legal = true;
    if (fx.northFlag) S.flags.church_north = true;
    if (fx.free) S.flags.church_free = true;
    save();
    return true;
  }

  /* 信徒增长：信得越深，来的人越多 */
  function churchTick() {
    var c = ensureChurch();
    if (!c.joined) return false;
    if (c.faith >= 40 && !c.leader && S.day % 3 === 0) {
      c.followers += 1;
    }
    if (c.buff && S.day > c.buff) c.buff = 0;
    return false;
  }

  /* 给 UI */
  /* ⚠️ 旧的「海信仰」教堂（D.church）已经整体删除，六神体系不再走这个视图。
     这里必须早退，否则 D.church.creed 会直接抛异常——教堂页一打开就白屏。 */
  function churchView() {
    if (!D.church) return null;
    var c = ensureChurch();
    return {
      joined: c.joined,
      faith: c.faith,
      followers: c.followers,
      leader: c.leader,
      preach: c.preach,
      politics: c.politics,
      leverage: c.leverage,
      secretCount: Object.keys(c.secrets || {}).length,
      buff: c.buff > S.day ? (c.buff - S.day) : 0,
      canLead: churchCanLead().ok,
      leadWhy: churchCanLead().why || "",
      weather: (D.churchWeather || {})[S.weather] || "",
      doctrine: D.church.creed,
      creed: D.church.creedDetail
    };
  }

  function ensureBiz() {
    if (!S.biz) S.biz = {};
    ["clinic", "ring", "fence"].forEach(function (k) {
      if (!S.biz[k]) S.biz[k] = { stage: 0, since: 0, lastWeek: -1, weeks: 0, fame: 0, specialDone: {} };
      var b = S.biz[k];
      if (b.stage == null) b.stage = 0;
      if (b.lastWeek == null) b.lastWeek = -1;
      if (b.weeks == null) b.weeks = 0;
      if (b.fame == null) b.fame = 0;
      if (!b.specialDone) b.specialDone = {};
    });
    return S.biz;
  }

  function bizWeek() { return Math.floor((S.day - 1) / ((D.bizRule && D.bizRule.weekDays) || 7)); }

  /* 能不能开张 */
  function bizCheckOpen(id) {
    ensureBiz();
    var def = (D.biz || {})[id];
    if (!def) return { ok: false, why: "没有这条线" };
    var b = S.biz[id];
    if (b.stage >= 1) return { ok: false, why: "已经开起来了", opened: true };
    var need = def.open || {};
    if (S.money < (need.money || 0)) return { ok: false, why: "钱不够（¥" + S.money + " / ¥" + (need.money || 0) + "）" };
    if (fav(def.who) < (need.fav || 0)) return { ok: false, why: (D.npcs[def.who] || {}).name + "还没信你到这一步（好感 " + Math.round(fav(def.who)) + " / " + (need.fav || 0) + "）" };
    return { ok: true };
  }

  /* 开张 */
  function bizOpen(id) {
    ensureBiz();
    var chk = bizCheckOpen(id);
    if (!chk.ok) { log("（" + chk.why + "）"); save(); return false; }
    var def = D.biz[id];
    var need = def.open || {};
    S.money = clamp(S.money - (need.money || 0), 0, 999999);
    var b = S.biz[id];
    b.stage = 1;
    b.since = S.day;
    b.weeks = 0;
    /* 开张当周就能做第一次，否则玩家要白等七天 */
    b.lastWeek = -1;
    advance(4);
    if (need.ask) log("（" + def.name + " · 谈）" + need.ask, "npc");
    if (need.done) log(need.done, "good");
    try { addMainClue("【事业】" + def.name + " 开起来了"); } catch (err) {}
    save();
    return true;
  }

  /* 这周还能不能操作 */
  function bizCanOperate(id) {
    ensureBiz();
    var b = S.biz[id];
    if (b.stage < 1) return false;
    if (b.stage >= 2) return false;
    return b.lastWeek !== bizWeek();
  }

  /* 每周经营：定价 / 安排比赛 / 收货 */
  function bizOperate(id, key) {
    ensureBiz();
    var def = (D.biz || {})[id];
    if (!def) return false;
    var b = S.biz[id];
    if (!bizCanOperate(id)) { log("（这周已经做过一次了。）"); save(); return false; }
    var wk = def.weekly || {};
    var opt = null;
    (wk.options || []).forEach(function (o) { if (o.key === key) opt = o; });
    if (!opt) return false;

    b.lastWeek = bizWeek();
    b.weeks = (b.weeks || 0) + 1;
    /* 第十一周：这条线开始反过来看着你 */
    if (b.weeks === 11 && D.bizLate && D.bizLate[id] && !S.flags["biz_late_" + id]) {
      S.flags["biz_late_" + id] = true;
      log(D.bizLate[id], "npc");
    }
    advance(3);

    /* 收益 */
    var g = opt.gain || [0, 0];
    var pay = ri(g[0], g[1]);
    moneySafe(S.money + pay);
    /* 同一套流程跑到第五周会腻，所以每周开头按周数换一句 */
    var intros = (D.bizWeekIntro || {})[id] || [];
    if (intros.length) {
      var wi = Math.min(b.weeks - 1, intros.length - 1);
      if (wi >= 0) log("（" + def.name + "）" + intros[wi], "scene");
    }
    log("（" + def.name + " · " + wk.name + " · " + opt.t + "）" + opt.r, "npc");
    log("（这周进账 ¥" + pay + "）", "good");

    /* 副作用 */
    if (opt.heat) { try { addHeat(opt.heat); } catch (err) {} }
    if (opt.rep) {
      var fac = (id === "clinic") ? "street" : (id === "ring" ? "street" : "street");
      try { addRep(fac, opt.rep); } catch (err) {}
    }
    if (opt.northRep) { try { addRep("beijing", opt.northRep); } catch (err) {} }
    if (opt.policeRep) { try { addRep("police", opt.policeRep); } catch (err) {} }
    if (opt.fame) b.fame = (b.fame || 0) + opt.fame;
    if (opt.flag) S.flags[opt.flag] = true;
    if (opt.clue) { try { addMainClue("线索：" + opt.clue); } catch (err) {} }

    /* 站稳判定 */
    var settleDays = (D.bizRule && D.bizRule.settleDays) || 30;
    if (b.stage === 1 && (S.day - b.since) >= settleDays) {
      b.stage = 2;
      if (def.settle && def.settle.text) log(def.settle.text, "npc");
    }

    /* 风险：经营完掷一次 */
    try { bizRiskRoll(id); } catch (err) {}
    save();
    return true;
  }

  /* 每周的特殊抉择（不该接的病人 / 不听话的拳手 / 铁盒） */
  function bizSpecial(id) {
    ensureBiz();
    var def = (D.biz || {})[id];
    if (!def || !def.weekly || !def.weekly.special) return false;
    var b = S.biz[id];
    if (b.stage < 1) return false;
    if (b.specialDone[def.weekly.special.name]) return false;
    var sp = def.weekly.special;
    b.specialDone[sp.name] = true;
    ui.bizSpecial = { id: id, sp: sp };
    ui.view = "biz";
    ui.bizId = id;
    save();
    return true;
  }

  function bizSpecialChoose(id, key) {
    ensureBiz();
    var def = (D.biz || {})[id];
    if (!def || !def.weekly || !def.weekly.special) return false;
    var sp = def.weekly.special;
    var opt = null;
    (sp.options || []).forEach(function (o) { if (o.key === key) opt = o; });
    if (!opt) return false;
    var b = S.biz[id];
    advance(2);
    log("（" + def.name + " · " + sp.name + "）" + opt.r, "npc");
    if (opt.heat) { try { addHeat(opt.heat); } catch (err) {} }
    if (opt.rep) { try { addRep("street", opt.rep); } catch (err) {} }
    if (opt.northRep) { try { addRep("beijing", opt.northRep); } catch (err) {} }
    if (opt.policeRep) { try { addRep("police", opt.policeRep); } catch (err) {} }
    if (opt.fame) b.fame = (b.fame || 0) + opt.fame;
    if (opt.flag) S.flags[opt.flag] = true;
    if (opt.clue) { try { addMainClue("线索：" + opt.clue); } catch (err) {} }
    ui.bizSpecial = null;
    ui.view = "biz";
    save();
    return true;
  }

  /* 风险：查抄 */
  function bizRiskRoll(id) {
    var def = (D.biz || {})[id];
    if (!def || !def.raid) return false;
    var b = S.biz[id];
    var r = def.raid;
    if (rnd() > (r.chance || 0.1)) return false;
    ui.bizRaid = { id: id, raid: r };
    ui.bizId = id;
    ui.view = "biz";
    log("（" + def.name + " · 出事）", "warn");
    save();
    return true;
  }

  function bizRaidChoose(id, key) {
    ensureBiz();
    var def = (D.biz || {})[id];
    if (!def || !def.raid) return false;
    var r = def.raid;
    var b = S.biz[id];
    var opt = r[key];
    if (!opt) return false;
    advance(3);
    /* 打点要钱 */
    if (opt.cost) {
      if (S.money < opt.cost) { log("（钱不够，打点不了。）", "warn"); ui.bizRaid = null; save(); return false; }
      S.money = clamp(S.money - opt.cost, 0, 999999);
    }
    /* 要技能 */
    if (opt.need && S.skills.嘴皮 < opt.need) {
      log("（嘴皮不够，说不通。）", "warn");
      opt = r.run;
      key = "run";
    }
    log("（" + def.name + " · 出事）" + (opt.r || ""), "npc");
    if (opt.loseAll) {
      b.stage = 0; b.since = 0; b.weeks = 0; b.lastWeek = -1;
      log("（" + def.name + " · 全没了）", "warn");
    }
    if (opt.loseWeek) { b.lastWeek = bizWeek(); }
    if (opt.partial) { try { addHeat(2); } catch (err) {} }
    /* 出事之后不是结束，是第二天还得开门 */
    var aft = ((D.bizRaidAfter || {})[id] || {})[key];
    if (aft) log(aft, "npc");
    ui.bizRaid = null;
    ui.view = "biz";
    save();
    return true;
  }

  /* 给 UI 一页 */
  /* 三条线之间的交叉：都开到一定阶段才会出现 */
  function bizCrossReady() {
    ensureBiz();
    var out = [];
    (D.bizCrossEvent || []).forEach(function (cx) {
      if (S.flags["bizcx_" + cx.id]) return;
      var ok = cx.need.every(function (k) { return S.biz[k] && S.biz[k].stage >= 1; });
      if (ok) out.push(cx);
    });
    return out;
  }

  function bizCrossDo(cxId) {
    ensureBiz();
    var cx = null;
    (D.bizCrossEvent || []).forEach(function (c) { if (c.id === cxId) cx = c; });
    if (!cx) return false;
    if (S.flags["bizcx_" + cx.id]) return false;
    S.flags["bizcx_" + cx.id] = true;
    advance(2);
    log("（" + cx.title + "）" + cx.r, "npc");
    save();
    return true;
  }

  function bizView(id) {
    ensureBiz();
    var def = (D.biz || {})[id];
    if (!def) return null;
    var b = S.biz[id];
    var chk = bizCheckOpen(id);
    var settleDays = (D.bizRule && D.bizRule.settleDays) || 30;
    return {
      id: id,
      name: def.name,
      color: def.color,
      intro: def.intro,
      stage: b.stage,
      opened: b.stage >= 1,
      settled: b.stage >= 2,
      weeks: b.weeks || 0,
      days: b.stage >= 1 ? (S.day - b.since) : 0,
      needDays: settleDays,
      canOpen: chk.ok,
      why: chk.why || "",
      canOperate: bizCanOperate(id),
      weekly: def.weekly,
      hasSpecial: !!(def.weekly && def.weekly.special && !b.specialDone[def.weekly.special.name]),
      fame: b.fame || 0
    };
  }

  function ensureFix() {
    if (!S.fix) S.fix = { unionHall: 0, dockyard: 0, unionClean: 0, dockHelp: 0, dockClients: 0 };
    var f = S.fix;
    if (f.unionHall == null) f.unionHall = 0;
    if (f.dockyard == null) f.dockyard = 0;
    if (f.unionClean == null) f.unionClean = 0;
    if (f.dockHelp == null) f.dockHelp = 0;
    if (f.dockClients == null) f.dockClients = 0;
    return f;
  }

  /* 现在能不能推进，不能的话为什么 */
  function fixCheck(chainId) {
    ensureFix();
    var rule = D.fixChainRule || {};
    var chain = (D.unionHall && D.unionHall.id === chainId) ? D.unionHall : D.dockyard;
    if (!chain || chain.id !== chainId) return { ok: false, why: "没有这条线" };
    var done = S.fix[chainId] || 0;
    var st = chain.stages[done];
    if (!st) return { ok: false, why: "已经修完了", finished: true };

    /* 逐阶段的门槛 */
    if (chainId === "unionHall") {
      if (st.key === "lock") {
        if (S.skills.手巧 < (rule.unionLockSkill || 4)) return { ok: false, why: "手巧不够（" + S.skills.手巧 + " / " + (rule.unionLockSkill || 4) + "）——得先找把工具" };
      }
      if (st.key === "clean") {
        return { ok: true, cleanLeft: Math.max(0, 3 - (S.fix.unionClean || 0)) };
      }
      if (st.key === "story") {
        /* 以前这里硬性要求「经历过铁信的人」（老郑/守塔人/科伦）。
           铁信只是港城的文化氛围，不该成为每个玩法的必备钥匙。
           改成：任何一个愿意跟你聊旧事的熟人（好感 ≥40）都可以。 */
        var okFav = Object.keys(S.met || {}).some(function (id) {
          return S.met[id] && fav(id) >= 40 && id !== "nameless";
        });
        if (!okFav) return { ok: false, why: "还没有一个愿意跟你聊旧事的熟人（任意认识的人 好感 ≥40）" };
      }
      if (st.key === "roof") {
        if (S.money < (rule.unionRoof || 2000)) return { ok: false, why: "钱不够（¥" + S.money + " / ¥" + (rule.unionRoof || 2000) + "）" };
      }
      if (st.key === "open") {
        if (S.skills.嘴皮 < (rule.unionTalk || 6) && !(S.met.zhou && fav("zhou") >= 60)) {
          return { ok: false, why: "压不住市政厅来的人（嘴皮 " + S.skills.嘴皮 + " / " + (rule.unionTalk || 6) + "，或者请周太太出面）" };
        }
      }
    } else {
      if (st.key === "help") {
        if ((S.fix.dockHelp || 0) < (rule.dockHelpTimes || 3)) return { ok: false, why: "还得在船坞干 " + ((rule.dockHelpTimes || 3) - (S.fix.dockHelp || 0)) + " 次活" };
      }
      if (st.key === "clients") {
        if (S.skills.嘴皮 < (rule.dockTalk || 5)) return { ok: false, why: "嘴皮不够（" + S.skills.嘴皮 + " / " + (rule.dockTalk || 5) + "）" };
        if ((S.fix.dockClients || 0) < (rule.dockClients || 3)) return { ok: false, why: "还得拉 " + ((rule.dockClients || 3) - (S.fix.dockClients || 0)) + " 个客户" };
      }
      if (st.key === "money") {
        if (S.money < (rule.dockMoney || 3000)) return { ok: false, why: "钱不够（¥" + S.money + " / ¥" + (rule.dockMoney || 3000) + "）" };
      }
      if (st.key === "open") {
        if (S.skills.嘴皮 < (rule.dockTalk || 5)) return { ok: false, why: "嘴皮不够（" + S.skills.嘴皮 + " / " + (rule.dockTalk || 5) + "）" };
      }
    }
    return { ok: true };
  }

  /* 推进一个阶段 */
  function fixStage(chainId, choice) {
    ensureFix();
    var rule = D.fixChainRule || {};
    var chain = (D.unionHall && D.unionHall.id === chainId) ? D.unionHall : D.dockyard;
    if (!chain || chain.id !== chainId) return false;
    var done = S.fix[chainId] || 0;
    var st = chain.stages[done];
    if (!st) { log("（这里已经修好了。）"); save(); return false; }
    var chk = fixCheck(chainId);
    if (!chk.ok) { log("（" + chk.why + "）"); save(); return false; }

    /* 清理阶段要分三次 */
    if (st.key === "clean") {
      S.fix.unionClean = (S.fix.unionClean || 0) + 1;
      advance(2);
      S.stats.体力 = clamp(S.stats.体力 - 12, 0, 100);
      S.stats.清洁 = clamp(S.stats.清洁 - 15, 0, 100);
      if (S.fix.unionClean < 3) {
        log("（工会大楼 · 清理）第 " + S.fix.unionClean + " 遍。\n垃圾清出去，地还是黑的。\n还要再清。", "scene");
        save();
        return true;
      }
      if (choice && choice.r) log(choice.r, "npc");
      log("（工会大楼 · 清理）" + st.ok, "scene");
      log(st.done, "good");
      S.fix[chainId] = done + 1;
      save();
      return true;
    }

    /* 其他阶段：先扣钱/时间，再写文本 */
    if (st.key === "roof") { S.money = clamp(S.money - (rule.unionRoof || 2000), 0, 999999); advance(4); }
    if (st.key === "money") { S.money = clamp(S.money - (rule.dockMoney || 3000), 0, 999999); advance(3); }
    if (st.key === "lock") { advance(1); S.stats.体力 = clamp(S.stats.体力 - 6, 0, 100); }
    if (st.key === "open") { advance(2); }

    if (st.ok) log("（" + chain.name + " · " + st.name + "）" + st.ok, "scene");
    if (st.done) log(st.done, "good");
    S.fix[chainId] = done + 1;

    /* 修完最后一段 */
    if (S.fix[chainId] >= chain.stages.length) {
      var rw = chain.reward || {};
      if (rw.text) log(rw.text, "npc");
      if (rw.rep) { for (var k in rw.rep) { try { addRep(k, rw.rep[k]); } catch (err) {} } }
      if (rw.fav) { for (var k2 in rw.fav) { try { addFav(k2, rw.fav[k2]); } catch (err) {} } }
      try { addMainClue("【据点】" + chain.name + " 重新开起来了"); } catch (err) {}
    }
    save();
    return true;
  }

  /* 船坞短工：一边挣钱一边攒「帮过老发」的次数 */
  function dockyardShift() {
    ensureFix();
    if (S.stats.体力 < 20) { log("（体力太低，干不动了。）"); save(); return false; }
    advance(3);
    var pay = ri(50, 70);
    moneySafe(S.money + pay);
    S.stats.体力 = clamp(S.stats.体力 - 18, 0, 100);
    S.stats.清洁 = clamp(S.stats.清洁 - 12, 0, 100);
    S.fix.dockHelp = (S.fix.dockHelp || 0) + 1;
    log("（船坞短工）你帮着扶板、递工具、打扫木屑。\n老发没说什么，把工钱塞给你：¥" + pay + "。", "scene");
    var rule = D.fixChainRule || {};
    if (S.fix.dockHelp === (rule.dockHelpTimes || 3) && S.met.laofa) {
      log("（老发）\n「明天还来吗。」他问。\n「来。」\n他点点头，转过身去。", "npc");
    }
    save();
    return true;
  }

  /* 拉客户：一次一个，靠嘴皮 */
  function dockyardClient() {
    ensureFix();
    var rule = D.fixChainRule || {};
    if (S.skills.嘴皮 < (rule.dockTalk || 5)) { log("（嘴皮不够，说不通。）"); save(); return false; }
    if ((S.fix.dockClients || 0) >= (rule.dockClients || 3)) { log("（客户够了。）"); save(); return false; }
    advance(2);
    S.stats.压力 = clamp(S.stats.压力 + 4, 0, 100);
    S.fix.dockClients = (S.fix.dockClients || 0) + 1;
    var lines = [
      "（第一个客户）码头的老张。你说了半天，他说「行吧，看在你的面上」。",
      "（第二个客户）渔市的王姐。她来看了一圈，说「比我想的干净」。",
      "（第三个客户）这个人不信老发。你带着他把船坞里的活看了个遍。\n最后他说：「你担保，我就来。」"
    ];
    log("（拉客户）" + (lines[S.fix.dockClients - 1] || lines[0]), "scene");
    save();
    return true;
  }

  /* 给 UI 的一页 */
  function fixView(chainId) {
    ensureFix();
    var chain = (D.unionHall && D.unionHall.id === chainId) ? D.unionHall : D.dockyard;
    if (!chain || chain.id !== chainId) return null;
    var done = S.fix[chainId] || 0;
    var st = chain.stages[done] || null;
    var chk = fixCheck(chainId);
    return {
      id: chain.id,
      name: chain.name,
      intro: chain.intro,
      done: done,
      total: chain.stages.length,
      stage: st,
      canDo: chk.ok,
      why: chk.why || "",
      finished: done >= chain.stages.length,
      cleanLeft: chk.cleanLeft,
      steps: chain.stages.map(function (s, i) {
        return { n: s.n, name: s.name, done: i < done, now: i === done };
      })
    };
  }

  function ensureTitles() {
    if (!S.titles) S.titles = { current: null, since: 0, streak: 0, seen: {}, counts: { loading: 0, northJob: 0, refused: 0 }, helped: {}, lastAsk: 0 };
    var t = S.titles;
    if (!t.counts) t.counts = { loading: 0, northJob: 0, refused: 0 };
    if (!t.helped) t.helped = {};
    if (!t.seen) t.seen = {};
    if (t.current === undefined) t.current = null;
    if (t.streak == null) t.streak = 0;
    return t;
  }

  /* 帮过多少人（好感 ≥ 20） */
  function helpedCount() {
    ensureTitles();
    var cnt = 0;
    for (var id in S.titles.helped) if (S.titles.helped[id]) cnt++;
    return cnt;
  }

  /* 当前符合哪些头衔，按优先级排 */
  function titleCandidates() {
    ensureTitles();
    var rule = D.titleRule || {};
    var rep = (S.polity && S.polity.rep) || {};
    var out = [];
    if ((rep.street || 0) >= (rule.dockerRep || 60) && (S.titles.counts.loading || 0) >= (rule.dockLoading || 2)) out.push("docker");
    if ((rep.beijing || 0) >= (rule.northRep || 60) && (S.titles.counts.northJob || 0) >= (rule.northJob || 3)) out.push("north");
    if ((S.titles.counts.refused || 0) >= (rule.refuseCount || 5)) out.push("cold");
    if (helpedCount() >= (rule.helpedNpc || 10)) out.push("warm");
    if (S.main && S.main.stage >= 1) out.push("child");
    if (!out.length) out.push("loner");
    /* 冲突：码头压过北境，热心压过冷面 */
    if (out.indexOf("docker") >= 0) out = out.filter(function (x) { return x !== "north"; });
    if (out.indexOf("warm") >= 0) out = out.filter(function (x) { return x !== "cold"; });
    return out;
  }

  /* 每天算一次：该上就上，该退就退 */
  function titleTick() {
    ensureTitles();
    var t = S.titles;
    var cand = titleCandidates();
    var rule = D.titleRule || {};
    var cur = t.current;

    if (cur && cand.indexOf(cur) >= 0) { t.streak = 0; return false; }

    if (cur) {
      /* 独行客是「还没有名号」的默认态，不该有 14 天粘性——
         今天帮了人，明天就该被叫成「热心人」。 */
      if (cur === "loner" && cand.length && cand[0] !== "loner") {
        var nid = cand[0];
        var ndef = (D.titles || {})[nid];
        t.current = nid; t.since = S.day; t.streak = 0;
        if (ndef && !t.seen[nid]) {
          t.seen[nid] = S.day;
          /* 独行客的登场文案写的是「走夜路」。白天拿到它的时候说这句就穿帮了 */
          var _hh = Math.floor((((S.minute % 1440) + 1440) % 1440) / 60);
          var _gt = (nid === "loner" && _hh >= 5 && _hh < 18 && ndef.gainDay) ? ndef.gainDay : ndef.gain;
          if (_gt) log(_gt, "npc");
        }
        save();
        return true;
      }
      t.streak = (t.streak || 0) + 1;
      if (t.streak < (rule.decayDays || 14)) return false;
      var oldDef = (D.titles || {})[cur];
      if (oldDef && oldDef.lose) log(oldDef.lose, "npc");
      t.current = null;
      t.streak = 0;
      /* 退掉之后立刻重算：不能留一个「还没有名号」的空窗期，
         那会让玩家以为自己出 bug 了。 */
      var nxt = titleCandidates();
      if (nxt.length && nxt[0] !== cur) {
        var nd = (D.titles || {})[nxt[0]];
        t.current = nxt[0]; t.since = S.day;
        if (nd && !t.seen[nxt[0]]) { t.seen[nxt[0]] = S.day; if (nd.gain) log(nd.gain, "npc"); }
      }
      save();
      return true;
    }

    var pickId = cand[0];
    if (!pickId) return false;
    var def = (D.titles || {})[pickId];
    if (!def) return false;
    t.current = pickId;
    t.since = S.day;
    t.streak = 0;
    if (!t.seen[pickId]) {
      t.seen[pickId] = S.day;
      if (def.gain) log(def.gain, "npc");
    }
    save();
    return true;
  }

  /* 头衔给的好感倍率 */
  function titleFavMul() {
    ensureTitles();
    if (S.titles.current === "cold") return 0.9;
    if (S.titles.current === "warm") return 1.1;
    if (S.titles.current === "child") return 1.05;
    return 1;
  }

  /* 给 UI 的一页 */
  function titleView() {
    ensureTitles();
    var t = S.titles;
    var def = t.current ? (D.titles || {})[t.current] : null;
    return {
      id: t.current,
      name: def ? def.name : "还没有名号",
      desc: def ? def.effect : "这城里暂时还没有人这么叫你。",
      cost: def ? def.cost : "",
      since: t.since,
      days: def ? (S.day - t.since + 1) : 0,
      next: titleCandidates()[0] || null,
      helped: helpedCount(),
      refused: t.counts.refused || 0
    };
  }

  /* 街头求助：头衔的输入来源 */
  function tryStreetAsk() {
    ensureTitles();
    var r = D.streetAskRule || {};
    if (S.day < (r.minDay || 3)) return false;
    if (ui.event) return false;
    if (S.titles.lastAsk === S.day) return false;
    if (rnd() > (r.chance || 0.14)) return false;
    var pool = (D.streetAsk || []).filter(function (a) {
      if (S.flags["sa_" + a.id]) return false;
      if (a.where && a.where.indexOf(S.loc) < 0) return false;
      return true;
    });
    if (!pool.length) return false;
    var ev = pick(pool);
    S.titles.lastAsk = S.day;
    S.flags["sa_" + ev.id] = true;
    if (ui.view !== "event") ui.eventFrom = ui.view;
    ui.event = { type: "streetask", ask: ev };
    ui.view = "event";
    save();
    return true;
  }

  /* 选「帮」或「不帮」 */
  function streetAskChoose(help) {
    ensureTitles();
    var ev = ui.event;
    if (!ev || ev.type !== "streetask") return false;
    var a = ev.ask;
    var branch = help ? a.help : a.refuse;
    if (!branch) return false;
    log(branch.r, "npc");
    if (branch.money) S.money = clamp(S.money + branch.money, 0, 999999);
    if (branch.fx) {
      for (var k in branch.fx) {
        if (k === "压力") S.stats.压力 = clamp(S.stats.压力 + branch.fx[k], 0, 100);
        else if (k === "体力") S.stats.体力 = clamp(S.stats.体力 + branch.fx[k], 0, 100);
        else if (k === "清洁") S.stats.清洁 = clamp(S.stats.清洁 + branch.fx[k], 0, 100);
        else if (k === "胆量_xp") { try { growSkill("胆量", branch.fx[k] / 10); } catch (err) {} }
      }
    }
    if (help) {
      S.titles.counts.refused = Math.max(0, (S.titles.counts.refused || 0) - 1);
      S.titles.counts.helped = (S.titles.counts.helped || 0) + 1;
    } else {
      S.titles.counts.refused = (S.titles.counts.refused || 0) + 1;
    }
    ui.event = null;
    returnFromEvent();
    save();
    return true;
  }

  function ensureWelfare() {
    if (!S.welfare) {
      S.welfare = {
        seen: false,          // 来过窗口没有
        tier: null,           // 正在领的档位
        since: 0,             // 从哪天开始领
        paidTotal: 0,         // 累计领了多少
        countMonth: 0,        // 本月已领次数（应急钱用）
        lastPayMonth: -1,     // 上次发钱是第几个月
        workIncomeMonth: 0,   // 本月打工收入
        declaredDead: false,  // 是否签过「确认死亡」
        stopped: null,        // 停发原因（heat/work/fraud）
        stoppedDay: 0,
        refunded: 0,          // 退回过几次
        annualDay: 0          // 下次年度复核
      };
    }
    var w = S.welfare;
    if (w.tier === undefined) w.tier = null;
    if (w.countMonth == null) w.countMonth = 0;
    if (w.lastPayMonth == null) w.lastPayMonth = -1;
    if (w.workIncomeMonth == null) w.workIncomeMonth = 0;
    if (w.paidTotal == null) w.paidTotal = 0;
    if (w.refunded == null) w.refunded = 0;
    if (w.payCount == null) w.payCount = 0;
    if (w.appliedTimes == null) w.appliedTimes = 0;
    if (w.stopped === undefined) w.stopped = null;
    return w;
  }

  /* 当前是第几个月（30 天一期） */
  function welfareMonth() { return Math.floor((S.day - 1) / 30); }

  /* 现在能不能申请，能申请哪一档 */
  function welfareStatus() {
    var w = ensureWelfare();
    var rule = D.welfareRule;
    var dec = S.polity ? S.polity.decency : 0;
    var heat = S.polity ? S.polity.heat : 0;
    var hasPensionRecord = !!(S.main && S.main.stage >= 1) || !!S.flags.welfare_pension; // 第一幕之后才有迁出记录

    var out = {
      seen: w.seen,
      tier: w.tier,
      tierName: w.tier ? (D.welfare.tiers[w.tier] || {}).name : "",
      stopped: w.stopped,
      stoppedReason: w.stopped ? ((D.welfare.stopReason[w.stopped] || {}).title || "") : "",
      decency: dec, heat: heat,
      workIncomeMonth: w.workIncomeMonth,
      workCap: rule.basicWorkCap,
      paidTotal: w.paidTotal,
      countMonth: w.countMonth,
      maxPerMonth: (D.welfare.tiers.emergency || {}).perMonth || 2,
      canEmergency: false, canBasic: false, canPension: false,
      whyEmergency: "", whyBasic: "", whyPension: ""
    };

    /* 应急钱：有住址，体面 ≥10 */
    if (dec < rule.decencyMinEmergency) out.whyEmergency = "体面太低（" + Math.round(dec) + " / " + rule.decencyMinEmergency + "）";
    else if (w.countMonth >= rule.emergencyPerMonth) out.whyEmergency = "这个月已经领过两次了";
    else if (heat >= 60) out.whyEmergency = "你这个状态，窗口不会给";
    else out.canEmergency = true;

    /* 低保：体面 ≥20，无正式工作，通缉 ≤30 */
    if (dec < rule.decencyMinBasic) out.whyBasic = "体面不够（" + Math.round(dec) + " / " + rule.decencyMinBasic + "）";
    else if (heat > 30) out.whyBasic = "通缉度太高（" + Math.round(heat) + " / 30）";
    else if (w.workIncomeMonth > rule.basicWorkCap) out.whyBasic = "本月有收入（¥" + w.workIncomeMonth + " / ¥" + rule.basicWorkCap + "）";
    else out.canBasic = true;

    /* 抚恤：父母迁出记录在案（主线第一幕之后） */
    if (!hasPensionRecord) out.whyPension = "系统里没有你父母的迁出记录";
    else if (heat >= rule.heatStop) out.whyPension = "通缉度过高，停发状态";
    else out.canPension = true;

    return out;
  }

  /* 打开窗口（第一次来时先看闻科长） */
  /* 领救济期间，出门偶尔会遇到的那几次「被看见」。
     每次只出一条，看过就不再出。这不是惩罚，是生活的质地。 */
  function welfareLifeTick() {
    var w = ensureWelfare();
    if (!w.tier) return false;
    var list = (D.welfare.lifeScenes || {})[w.tier] || [];
    if (!list.length) return false;
    if (!w.seenLife) w.seenLife = {};
    var pool = [];
    for (var i = 0; i < list.length; i++) { if (!w.seenLife[i]) pool.push(i); }
    if (!pool.length) return false;
    if (rnd() > 0.22) return false;
    var idx = pick(pool);
    w.seenLife[idx] = true;
    log("（" + (list[idx].at || "") + "）" + list[idx].text, "scene");
    save();
    return true;
  }

  /* 走出市政厅：外面那句 */
  function welfareLeave() {
    var w = ensureWelfare();
    var out = D.welfare.windowOutside || [];
    if (out.length && rnd() < 0.6) log(pick(out), "scene");
    ui.view = "location";
    ui.welfareStage = null;
    ui.welfareTalk = null;
    ui.welfareReapply = null;
    save();
  }

  function openWelfare() {
    var w = ensureWelfare();
    w.seen = true;
    /* 来过几次，她自己会多说一点。这里挑一句，UI 只负责显示。 */
    w.visits = (w.visits || 0) + 1;
    if (w.visits === 8 && D.welfare.clerkStory && !S.flags.clerk_story) {
      S.flags.clerk_story = true;
      ui.welfareTalk = fillVars(D.welfare.clerkStory);
    }
    ui.welfareTalk = null;
    var talks = D.welfare.clerkTalks || [];
    for (var ti = 0; ti < talks.length; ti++) {
      if (w.visits >= talks[ti].times && !S.flags["clerk_talk_" + talks[ti].times]) {
        S.flags["clerk_talk_" + talks[ti].times] = true;
        ui.welfareTalk = fillVars(talks[ti].text);
      }
    }
    ui.welfareStage = "intro";
    /* 停发过又来了：她自己会说一句 */
    ui.welfareReapply = (!w.tier && w.stopped && w.appliedTimes > 0 && D.welfare.reapplyText) ? fillVars(D.welfare.reapplyText) : null;
    ui.welfarePage = 0;
    ui.welfareQ = 0;
    ui.welfareAnswers = [];
    ui.view = "welfare";
    save();
  }

  /* 开始填表（从开场或失败重来） */
  function welfareStart() {
    ensureWelfare();
    ui.welfareStage = "form";
    ui.welfarePage = 0;
    ui.view = "welfare";
    save();
  }

  /* 填表：翻到第几页 */
  function welfareFormNext() {
    var w = ensureWelfare();
    var total = (D.welfare.form || []).length;
    if (ui.welfarePage == null) ui.welfarePage = 0;
    if (ui.welfarePage < total - 1) { ui.welfarePage++; save(); return; }
    /* 三页填完 → 面谈 */
    ui.welfareStage = "interview";
    ui.welfareQ = 0;
    ui.welfareAnswers = [];
    save();
  }

  /* 面谈：回答第 q 个问题 */
  function welfareAnswer(qIdx, optIdx) {
    var w = ensureWelfare();
    var q = (D.welfare.interview || [])[qIdx];
    if (!q) return false;
    var opt = q.options[optIdx];
    if (!opt) return false;

    if (!ui.welfareAnswers) ui.welfareAnswers = [];
    ui.welfareAnswers[qIdx] = opt.key;

    /* 「这不关你的事」——中止，表格留下 */
    if (opt.abort) {
      log("（社会福利窗口 · 面谈中止）\n" + opt.r, "npc");
      w.tier = null;
      ui.welfareStage = "aborted";
      save();
      return true;
    }

    log("（社会福利窗口 · 面谈）\n" + opt.r + (opt.more ? "\n" + opt.more : ""), "npc");

    /* 撒谎被记一笔：体面掉一点，通缉不变，但审核员记住了你 */
    if (opt.lie) { try { addDecency(-1); } catch (e) {} }

    if (qIdx >= (D.welfare.interview || []).length - 1) {
      /* 三问答完 → 判定 */
      finishWelfareInterview();
      return true;
    }
    ui.welfareQ = qIdx + 1;
    save();
    return true;
  }

  /* 三问答完：按最后一问的答案分档 */
  function finishWelfareInterview() {
    var w = ensureWelfare();
    var ans = ui.welfareAnswers || [];
    var lastKey = ans[2];      // parents 那一问
    var tierKey = null;

    if (lastKey === "unknown") tierKey = "emergency";
    else if (lastKey === "missing" || lastKey === "dead") tierKey = "pension";

    /* 第七问（父母）之外，如果「钱够花」答了「够」，会当场被推回去 */
    if (ans[1] === "enough" && tierKey === "emergency") {
      ui.welfareStage = "refused";
      log("（社会福利窗口）\n她把表推回来，说：「够就不用来了。」", "npc");
      save();
      return;
    }

    if (!tierKey) { ui.welfareStage = "refused"; save(); return; }

    /* 抚恤需要迁出记录（主线第一幕）。没有的话只能给应急钱。 */
    var hasPensionRecord = !!(S.main && S.main.stage >= 1);
    if (tierKey === "pension" && !hasPensionRecord) {
      tierKey = "emergency";
      log("（社会福利窗口）\n她翻了翻册子，说：「你父母的迁出记录还没归档。这一次，只能先给应急的。」", "npc");
    }

    w.tier = tierKey;
    w.since = S.day;
    w.stopped = null;
    w.countMonth = 0;
    w.lastPayMonth = welfareMonth();     // 本月不算，下个月才发
    if (lastKey === "dead") { w.declaredDead = true; S.flags.welfare_dead_declared = true; }
    if (tierKey === "pension") S.flags.welfare_pension = true;

    ui.welfareStage = "done";
    ui.welfareTier = tierKey;
    w.appliedTimes = (w.appliedTimes || 0) + 1;
    if (D.welfare.afterInterview) log(D.welfare.afterInterview, "npc");
    var resTxt = D.welfare.results[tierKey] || "";
    if (D.welfare.resultsMore && D.welfare.resultsMore[tierKey]) resTxt += "\n" + D.welfare.resultsMore[tierKey];
    log(resTxt, "npc");
    ui.welfareResultText = resTxt;
    if (D.welfare.moneySense && D.welfare.moneySense[tierKey]) ui.welfareResultText += "\n\n" + D.welfare.moneySense[tierKey];
    try { addRep("cityhall", 2); } catch (e) {}
    save();
  }

  /* 每月发放（挂在 beginDay） */
  function welfareTick() {
    var w = ensureWelfare();
    var m = welfareMonth();
    if (w.lastPayMonth === m) return false;

    /* 新月：先结算上个月的状态，再决定这个月发不发 */
    w.lastPayMonth = m;
    var prevIncome = w.workIncomeMonth;
    w.workIncomeMonth = 0;              // 月度收入清零（本月重新计）
    w.countMonth = 0;                   // 应急钱次数重置

    if (!w.tier) return false;
    var rule = D.welfareRule;
    var dec = S.polity ? S.polity.decency : 0;
    var heat = S.polity ? S.polity.heat : 0;

    /* ① 通缉过高：停 */
    if (heat >= rule.heatStop) {
      if (w.stopped !== "heat") {
        w.stopped = "heat"; w.stoppedDay = S.day; w.tier = null;
        log((D.welfare.stopReason.heat || {}).text || "（救济停发）", "warn");
        if (D.welfare.stopAfter && D.welfare.stopAfter.heat) log(D.welfare.stopAfter.heat, "warn");
      }
      return false;
    }

    /* ② 低保 + 上月打工超线：被人举报（有概率），否则只是停发 */
    if (w.tier === "basic" && prevIncome > rule.basicWorkCap) {
      if (rnd() < 0.45) {
        var snitch = pick(D.welfareSnitch || ["有人举报了你。"]);
        log("（社会福利窗口）\n" + snitch, "warn");
        w.stopped = "fraud"; w.stoppedDay = S.day;
        w.tier = null;
        var back = Math.min(S.money, w.paidTotal);
        S.money = clamp(S.money - back, 0, 999999);
        try { addHeat(rule.fraudHeat); } catch (e) {}
        try { addRep("cityhall", rule.fraudRep); } catch (e) {}
        log((D.welfare.stopReason.fraud || {}).text || "（救济停发）", "warn");
        if (D.welfare.fraudVisit) log(D.welfare.fraudVisit, "warn");
        if (D.welfare.stopAfter && D.welfare.stopAfter.fraud) log(D.welfare.stopAfter.fraud, "warn");
        log("（追回 ¥" + Math.round(back) + "，通缉 +" + rule.fraudHeat + "）", "warn");
        save();
        return false;
      }
      w.stopped = "work"; w.stoppedDay = S.day; w.tier = null;
      if (D.welfare.afterStop) log(D.welfare.afterStop, "warn");
      if (D.welfare.stopNext && D.welfare.stopNext.work) S.flags.welfare_stop_next = "work";
      log((D.welfare.stopReason.work || {}).text || "（救济停发）", "warn");
      if (D.welfare.stopAfter && D.welfare.stopAfter.work) log(D.welfare.stopAfter.work, "warn");
      return false;
    }

    /* ③ 正常发放 */
    var t = D.welfare.tiers[w.tier];
    if (!t) return false;
    var amt = t.amount;
    moneySafe(S.money + amt);
    w.paidTotal += amt;
    w.countMonth += 1;
    w.annualDay = S.day + 360;
    w.payCount = (w.payCount || 0) + 1;
    var payTxt = (D.welfare.payLines || {})[w.tier] || ("（救济到账）¥" + amt);
    var pm = (D.welfare.payMore || {})[w.tier];
    if (pm && pm.length) {
      var pi = Math.min(w.payCount - 1, pm.length - 1);
      payTxt += "\n" + pm[pi];
    }
    log(payTxt, "good");
    save();
    return true;
  }

  /* 临时救济：当天再领一次（应急钱可以一个月两次） */
  function welfareEmergencyAgain() {
    var w = ensureWelfare();
    var st = welfareStatus();
    if (!st.canEmergency) { log("（" + (st.whyEmergency || "现在领不了") + "）"); save(); return false; }
    if (w.tier !== "emergency") { log("（你现在领的不是应急钱。）"); save(); return false; }
    w.countMonth += 1;
    var amt = (D.welfare.tiers.emergency || {}).amount || 80;
    moneySafe(S.money + amt); w.paidTotal += amt;
    log("（应急钱 · 第二次）¥" + amt + "。她数钱的动作和上次一样，只是这次没抬头。", "good");
    save();
    return true;
  }

  /* 退回（反悔）：记录消不掉，钱可以退 */
  function welfareRefund() {
    var w = ensureWelfare();
    if (!w.tier) { log("（你现在没有领救济。）"); save(); return false; }
    var back = Math.min(S.money, w.paidTotal);
    if (back <= 0) { log("（你手上一分钱都没有，退不了。）"); save(); return false; }
    S.money = clamp(S.money - back, 0, 999999);
    w.refunded += 1;
    w.tier = null;
    w.paidTotal = 0;
    log(D.welfare.refundText || "（你把钱退回去了）", "npc");
    try { addRep("cityhall", -2); } catch (e) {}
    save();
    return true;
  }

  /* 每年复核（领抚恤的人要被提醒一次） */
  function welfareAnnual() {
    var w = ensureWelfare();
    if (!w.tier) return false;
    if (!w.annualDay || S.day < w.annualDay) return false;
    w.annualDay = S.day + 360;
    log(D.welfare.annualText || "（年度复核）", "npc");
    save();
    return true;
  }

  /* NPC 的污名台词：你领着救济，他知道 */
  function welfareNpcLine(id) {
    var w = ensureWelfare();
    if (!w.tier) return "";
    var list = (D.welfareNpcLines && D.welfareNpcLines[id]) || null;
    if (!list || !list.length) return "";
    var f = fav(id);
    for (var i = 0; i < list.length; i++) {
      if (f >= list[i].fav) {
        var key = "welfare_" + id;
        if (S.flags[key]) return "";     // 说过一次就够了
        S.flags[key] = true;
        return list[i].text;
      }
    }
    return "";
  }

  /* ============================================================
     家 = 营地
     ------------------------------------------------------------
     一个人回到家，屋子里会发生三件事之一：
       独处（想点什么）/ 有人来 / 什么都没发生
     这些不是「玩法」，是「你一个人的时候在干什么」。
     ============================================================ */
  function ensureHome() {
    if (!S.home) S.home = { rooms: {}, soloSeen: {}, visitDay: {}, lastVisit: 0, clashes: [] };
    if (!S.home.rooms) S.home.rooms = {};
    if (!S.home.soloSeen) S.home.soloSeen = {};
    if (!S.home.visitDay) S.home.visitDay = {};
    if (!S.home.clashes) S.home.clashes = [];
    if (!S.home.visitCount) S.home.visitCount = {};
    /* 今晚谁留宿：{ ids: ["lu"], day: 12 }。留宿当晚家里会多出一排共同活动的按钮。 */
    if (!S.home.guest) S.home.guest = { ids: [], day: 0 };
    /* 修罗场待选：{ ids: ["lu","moer"], day: 12 } —— 玩家还没选谁留下 */
    if (!S.home.clashPend) S.home.clashPend = null;
    /* 玩家出门错过客人离开：回来时能看到留的话 */
    if (!("leftNote" in S.home)) S.home.leftNote = null;
    return S.home;
  }
  /* ---------- 留宿 ---------- */
  function homeStayCfg(id) { return (D.homeStay || {})[id] || null; }
  function homeGuests() {
    ensureHome();
    var g = S.home.guest;
    if (!g || !g.ids || !g.ids.length) return [];
    /* 不按 day 过滤：客人第二天早上还没走的时候，他还在屋里，
       界面上得看得见、活动按钮也得在。走不走由 homeGuestTick 按时间决定。 */
    return g.ids.slice();
  }
  function hasGuest() { return homeGuests().length > 0; }
  /* 客人今晚能一起做的事：每个 NPC 有自己的差分，没写的落通用池 */
  function homeActList() {
    var ids = homeGuests();
    if (!ids.length) return [];
    var out = [];
    Object.keys(D.homeActs || {}).forEach(function (k) {
      var base = D.homeActs[k];
      var owner = ids[0];
      var cfg = homeStayCfg(owner) || {};
      var own = (cfg.acts || {})[k];
      out.push({ key: k, name: base.name, hours: base.hours || 1, hasOwn: !!own });
    });
    return out;
  }
  /* 做一次共同活动 */
  function homeGuestAct(key) {
    var ids = homeGuests();
    if (!ids.length) return false;
    var id = ids[0], cfg = homeStayCfg(id) || {};
    var base = (D.homeActs || {})[key];
    if (!base) return false;
    var npc = D.npcs[id] || {};
    advance(base.hours || 1);
    var fx = base.fx || {};
    for (var k in fx) S.stats[k] = clamp((S.stats[k] || 0) + fx[k], 0, 100);
    var text = (cfg.acts && cfg.acts[key]) || base.text;
    ui.homeLine = fillVars(text);
    log("（你和" + (npc.name || "客人") + "）" + ui.homeLine, "scene");
    addFav(id, 1);
    save();
    return true;
  }
  /* 修罗场：玩家选了谁留下 */
  function homeClashChoose(pickId) {
    ensureHome();
    var cp = S.home.clashPend;
    if (!cp || !cp.ids) return false;
    var other = cp.ids.filter(function (x) { return x !== pickId; })[0];
    var E2 = D.homeClash && D.homeClash.each || {};
    var pn = (D.npcs[pickId] || {}).name || "";
    var on = (D.npcs[other] || {}).name || "";
    S.home.guest = { ids: [pickId], day: cp.day };
    S.home.clashPend = null;
    var chosen = (E2[pickId] && E2[pickId].chosen) || (pn + "留了下来。");
    var left = (E2[other] && E2[other].left) || (on + "走了。");
    ui.homeClashText = "（你留下" + pn + "）\n" + chosen + "\n\n（" + on + "走了）\n" + left +
      "\n\n" + ((D.homeClash && D.homeClash.after) || "");
    log(ui.homeClashText, "scene");
    /* 走的人心里会记一笔 */
    try { addFav(other, -3); } catch (e) {}
    S.home.clashes.push({ pick: pickId, left: other, day: cp.day });
    save();
    return true;
  }
  /* 客人离开：到了他自己那个点就走，上学日有人会送你去学校 */
  function homeGuestTick() {
    ensureHome();
    var g = S.home.guest;
    if (!g || !g.ids || !g.ids.length) return;
    if (g.day === S.day) return;          // 还是当天，没到第二天
    var id = g.ids[0], cfg = homeStayCfg(id) || {};
    var npc = D.npcs[id] || {};
    var pr = npc.gender === "女" ? "她" : "他";
    var now = ((S.minute % 1440) + 1440) % 1440;
    var leaveMin = (cfg.leave == null ? 7 : cfg.leave) * 60 + (cfg.leaveMin || 0);
    if (now < leaveMin) return;           // 还没到走的时候
    /* —— 走 —— */
    g.ids = [];
    var wk = todayWeekday();
    /* 只有「第二天是上学日」才送学校：周末、假期都不送 */
    var schoolDay = (wk >= 1 && wk <= 5) && !isHoliday();
    var atHome = (S.loc === "home");
    /* 玩家不在家：人走了，留个话（每人不一样） */
    if (!atHome) {
      S.home.leftNote = { id: id, day: S.day };
      var nline = (cfg.note || "（" + npc.name + "走了。桌上留了一张纸条，字迹很潦草。）");
      log("（" + npc.name + "走了，你不在家。）\n" + nline, "scene");
      ui.homeLine = nline;
      save();
      return;
    }
    if (schoolDay && cfg.school) {
      var how = cfg.school;
      var toSchool = "school";
      S.loc = toSchool;
      ui.view = "location";
      ui.homeLine = (how === "car" ? "他开车送你到校门口。" : how === "moto" ? "他骑车载你到校门口，头盔有点大。" : "他陪你走到校门口。") +
        "\n一路上没说什么。到门口他停住：「进去吧。」\n（你到了学校。）";
      log("（" + npc.name + "送你上学）" + ui.homeLine, "scene");
      addFav(id, 2);
    } else {
      ui.homeLine = (cfg.morning || "（" + npc.name + "走了。）") + "\n（" + pr + "把门带上，屋子里又只剩你一个人。）";
      log(ui.homeLine, "scene");
    }
    save();
  }

  /* 家的当前状态：干净 / 脏乱 / 被监视 */
  function homeStateNow() {
    ensureHome();
    var clean = S.stats.清洁;
    var heat = S.polity ? S.polity.heat : 0;
    var st = [];
    if (heat >= 50) st.push("watched");
    if (clean < 30) st.push("messy");
    else if (clean >= 60) st.push("clean");
    return st;
  }

  /* 独处事件池：按条件筛选，未看过的才进池 */
  function solitudePool(kind) {
    ensureHome();
    var list = (D.solitude && D.solitude[kind]) || [];
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (S.home.soloSeen[e.id]) continue;
      if (e.by) {
        if (e.by.npc && !(fav(e.by.npc) >= (e.by.fav || 0))) continue;
        if (e.by.npc && !S.met[e.by.npc]) continue;
        if (e.by.flag && !S.flags[e.by.flag]) continue;
      }
      out.push(e);
    }
    return out;
  }

  /* 回家时掷一次：今天屋子里有没有事 */
  function homeTick() {
    ensureHome();
    if (S.loc !== "home") return null;

    /* ① 独处：压力高 → 回忆；有线索 → 线索；否则情绪 */
    var kind = null;
    if (S.stats.压力 >= 50) kind = "memory";
    else if ((S.mainClues || []).length >= 2 && rnd() < 0.5) kind = "clue";
    else kind = "mood";

    var pool = solitudePool(kind);
    /* 这一类没有了，试另外两类 */
    if (!pool.length) {
      var order = ["memory", "clue", "mood"];
      for (var q = 0; q < order.length; q++) {
        var p2 = solitudePool(order[q]);
        if (p2.length) { pool = p2; kind = order[q]; break; }
      }
    }
    if (!pool.length) return null;

    /* 不是每次回家都有事——大约三成 */
    if (rnd() > 0.32) return null;

    var e = pick(pool);
    S.home.soloSeen[e.id] = S.day;
    ui.homeText = fillVars(e.text + (e.more ? "\n" + e.more : ""));
    ui.homeKind = kind;
    if (e.fx) applyFX(e.fx);
    if (e.after) {
      /* 「空一下」：减压之后会有一点反扑 */
      for (var k in e.after) {
        if (k === "压力") S.stats.压力 = clamp(S.stats.压力 + e.after[k], 0, 100);
        if (k === "体力") S.stats.体力 = clamp(S.stats.体力 + e.after[k], 0, 100);
      }
    }
    if (e.clue) {
      addMainClue("线索：" + e.clue);
      log("（家里 · 你多看了一眼）" + e.clue, "scene");
    }
    save();
    return e;
  }

  /* 有人来过：页面上给一份，日志里也留一份（离开家以后还翻得到） */
  function showVisit(text, npcId, clashId, after) {
    ui.visitText = fillVars(text);
    ui.visitNpc = npcId || null;
    ui.visitClash = clashId || null;
    ui.visitAfter = after || "";
    try { log(ui.visitText, "scene"); } catch (e) {}
  }

  /* 谁来过了：好感最高的那个人，今天没见过，就有机会来 */
  function maybeVisit() {
    ensureHome();
    /* 每次回家里先把上一次的拜访清掉。
       以前不清：这次没人来，页面上还挂着「陆警官来过」——玩家会以为他赖着不走。 */
    ui.visitText = null;
    ui.visitNpc = null;
    ui.visitClash = null;
    ui.visitAfter = null;
    ui.visitKind = null;
    if (S.loc !== "home") return null;
    /* 出门错过了客人走：回来先看见他留的话 */
    if (S.home.leftNote) {
      var ln = S.home.leftNote;
      var nn = (D.npcs[ln.id] || {}).name || "";
      var noteTxt = ((homeStayCfg(ln.id) || {}).note) ||
        ("（" + nn + "走了。桌上留着一张纸条，字迹很潦草。）");
      ui.visitKind = "note";
      ui.visitText = "（" + nn + "走了，你不在家。桌上留着话）\n" + noteTxt;
      ui.visitNpc = ln.id;
      log(ui.visitText, "scene");
      S.home.leftNote = null;
      save();
      return { id: ln.id, note: true };
    }
    var st = homeStateNow();
    /* 被监视时，来的人明显变少 */
    var baseChance = (st.indexOf("watched") >= 0) ? 0.18 : 0.42;
    if (rnd() > baseChance) return null;

    var cands = [];
    Object.keys(D.visitStyle || {}).forEach(function (id) {
      var vs = D.visitStyle[id];
      if (!S.met[id]) return;
      if (fav(id) < vs.threshold) return;
      if (S.home.visitDay[id] === S.day) return;   // 今天见过
      cands.push({ id: id, vs: vs, f: fav(id) });
    });
    if (!cands.length) return null;
    cands.sort(function (a, b) { return b.f - a.f; });

    /* ---- 多人同时来：好感 ≥60 的有 3 人以上时，有小概率撞上 ---- */
    var deep = cands.filter(function (c) { return c.f >= 60; });
    if (deep.length >= 3 && rnd() < 0.22 && (D.visitClash || []).length) {
      /* 先筛出「两个人都可能在场」的组合，再抽。
         以前是先抽再判断，抽到不可能的组就白掷一次——撞车会变得很稀。 */
      var ids = deep.map(function (c) { return c.id; });
      var pool = (D.visitClash || []).filter(function (c) {
        return ids.indexOf(c.a) >= 0 && ids.indexOf(c.b) >= 0;
      });
      if (pool.length) {
        var pair = pick(pool);
        var hasA = true;
        var hasB = true;
        S.home.visitDay[pair.a] = S.day;
        S.home.visitDay[pair.b] = S.day;
        S.home.clashes.push({ id: pair.id, day: S.day });
        showVisit(pair.text + (pair.body2 ? "\n" + pair.body2 : "") + (pair.body3 ? "\n" + pair.body3 : ""), pair.a, pair.id, pair.after || "");
        S.flags.had_visit_clash = true;
        try { plotFav(pair.a, 2, true); plotFav(pair.b, 2, true); } catch (e) {}
        save();
        return { id: pair.a, clash: pair };
      }
    }

    var c = cands[0];
    var v = c.vs;

    /* ---- 脏乱时，有些人不上来 ---- */
    if (st.indexOf("messy") >= 0 && (D.homeState.messy.refuse || []).indexOf(c.id) >= 0) {
      showVisit("楼下有人站了一会儿，又走了。\n你下楼去看，地上有一小片干净的地方，像是有人在那儿站过很久。", c.id);
      S.home.visitDay[c.id] = S.day;
      save();
      return { id: c.id, refused: true };
    }

    /* ---- 留宿判定：好感够了、关系到了，就可能不走 ----
       （短访是「放下东西就走」，留宿是「今晚住这儿」） */
    var stayCfg = homeStayCfg(c.id);
    var wantStay = stayCfg && fav(c.id) >= stayCfg.threshold &&
      (isLover(c.id) || fav(c.id) >= stayCfg.threshold + 8) && rnd() < 0.55;
    if (wantStay) {
      S.home.visitDay[c.id] = S.day;
      S.home.visitCount[c.id] = (S.home.visitCount[c.id] || 0) + 1;
      /* 还有别人今晚也够格留下 → 有小概率撞上（修罗场） */
      var rivals = cands.filter(function (x) {
        if (x.id === c.id) return false;
        var sc = homeStayCfg(x.id);
        return sc && x.f >= sc.threshold;
      });
      if (rivals.length && rnd() < 0.35) {
        var rv = pick(rivals);
        S.home.clashPend = { ids: [c.id, rv.id], day: S.day };
        S.home.visitDay[rv.id] = S.day;
        ui.homeClashText = (D.homeClash && D.homeClash.open) || "";
        ui.visitNpc = c.id;
        log("（门口 · 两个人）" + ui.homeClashText, "scene");
        save();
        return { id: c.id, clash: true };
      }
      /* 一个人留下 */
      S.home.guest = { ids: [c.id], day: S.day };
      var nm = (D.npcs[c.id] || {}).name || "";
      ui.homeLine = fillVars(stayCfg.ask || "");
      ui.visitText = null;
      ui.visitNpc = c.id;
      /* 留下来过夜的人也会带东西——第一次必带 */
      var vgS = (D.visitGifts || {})[c.id];
      if (vgS && (S.home.visitCount[c.id] || 0) <= 1) {
        S.inventory.push({
          id: vgS.id, name: vgS.name, gift: true, price: vgS.price || 0,
          desc: vgS.desc || "", from: vgS.from || "", use: vgS.use || null, fromNpc: c.id
        });
      }
      log("（" + nm + "今晚留下）\n" + ui.homeLine, "scene");
      addFav(c.id, 3);
      save();
      return { id: c.id, stay: true };
    }

    /* ---- 正常来访 ---- */
    S.home.visitDay[c.id] = S.day;
    S.home.lastVisit = S.day;
    var seenN = S.home.visitCount[c.id] || 0;
    var bodyText = v.text;
    if (seenN > 0 && v.more && v.more.length) {
      bodyText = v.more[Math.min(seenN - 1, v.more.length - 1)];
    }
    S.home.visitCount[c.id] = seenN + 1;
    /* 拼上「下文」：这一趟留了什么在心里 */
    /* 屋子是干净还是脏乱，会让同一句话说得不一样 */
    var flav = "";
    var fKey = st.indexOf("clean") >= 0 ? "clean" : (st.indexOf("messy") >= 0 ? "messy" : (st.indexOf("watched") >= 0 ? "watched" : ""));
    if (fKey && D.visitFlavor && D.visitFlavor[fKey] && D.visitFlavor[fKey].length) flav = "\n" + pick(D.visitFlavor[fKey]);
    var enhIdx = (seenN === 0) ? 0 : (seenN === 1 ? 1 : 2);
    var enh = (v.enh && v.enh[enhIdx]) || "";
    var bye = v.bye ? "\n\n" + v.bye : "";
    showVisit(bodyText + (enh ? "\n" + enh : "") + (flav || "") + bye, c.id);
    /* 带东西来：文本里写的「他带了两个包子」，得真的进背包才算数。
       第一次必带，之后四成概率带。 */
    var vg = (D.visitGifts || {})[c.id];
    if (vg) {
      var bringIt = (seenN === 0) || (rnd() < 0.4);
      if (bringIt) {
        S.inventory.push({
          id: vg.id, name: vg.name, gift: true, price: vg.price || 0,
          desc: vg.desc || "", from: vg.from || "", use: vg.use || null, fromNpc: c.id
        });
        var dn = (D.npcs[c.id] || {}).name || "";
        log("（" + dn + "留下了「" + vg.name + "」。在「物品」页可以看到。）", "good");
      }
    }
    S.flags.had_visit = true;
    var gain = (v.fav || 2);
    if (st.indexOf("clean") >= 0) gain += (D.homeState.clean.visitFav || 0);
    if (st.indexOf("messy") >= 0) gain += (D.homeState.messy.visitFav || 0);
    try { plotFav(c.id, gain, true); } catch (e) {}
    save();
    return { id: c.id, style: v };
  }

  /* 扩建房间 */
  function canBuildRoom(rid) {
    ensureHome();
    var r = (D.homeRooms || {})[rid];
    if (!r) return { ok: false, why: "没有这个房间" };
    if (S.home.rooms[rid]) return { ok: false, why: "已经弄好了" };
    if (S.money < r.price) return { ok: false, why: "钱不够（需要 ¥" + r.price + "）" };
    return { ok: true, room: r };
  }

  function startBuildRoom(rid) {
    ensureHome();
    var chk = canBuildRoom(rid);
    if (!chk.ok) { log("（" + chk.why + "）"); save(); return false; }
    var r = chk.room;
    /* 房东/邻居会来问——先弹出阻力，玩家选怎么应付 */
    ui.eventFrom = "location";
    ui.event = { type: "builderesist", rid: rid, room: r };
    ui.view = "event";
    save();
    return true;
  }

  /* 应付阻力：花钱 / 说通 */
  function resolveBuildResist(rid, how) {
    ensureHome();
    var r = (D.homeRooms || {})[rid];
    if (!r) return false;
    var res = r.resist || {};
    if (how === "pay") {
      var need = res.pay || 200;
      if (S.money < need + r.price) { log("（钱不够。）"); save(); return false; }
      addFXMoney(-need);
      log("（" + (res.who || "他") + "）\n" + (res.payText || ""), "npc");
    } else if (how === "talk") {
      log("（" + (res.who || "他") + "）\n" + (res.talk || ""), "npc");
    } else if (how === "ignore") {
      log("（你没理。他站了一会儿，走了。）", "npc");
      try { addDecency(-2); } catch (e) {}
    }
    addFXMoney(-r.price);
    S.home.rooms[rid] = S.day;
    log("（家 · 改建）" + (r.done || "") + (r.after ? "\n" + r.after : ""), "good");
    ui.event = null;
    ui.view = "location";
    save();
    return true;
  }

  /* 金钱增减的小工具（避免各处重复写 clamp） */
  function addFXMoney(n) {
    S.money = clamp(S.money + n, 0, 999999);
  }

  /* 家的一页：给 UI */
  function homeStatus() {
    ensureHome();
    var st = homeStateNow();
    var list = st.map(function (k) { return (D.homeState[k] || {}).name || k; });
    return {
      states: st,
      stateNames: list,
      clean: S.stats.清洁,
      heat: S.polity ? S.polity.heat : 0,
      rooms: S.home.rooms,
      ageText: (function () {
        var arr = D.homeAge || [];
        for (var i = 0; i < arr.length; i++) {
          if (S.day >= arr[i].from && S.day <= arr[i].to) return arr[i].text;
        }
        return "";
      })(),
      scene: (function () {
        var hs = D.homeScene || {};
        var first = st[0] || "";
        var obj = hs[first];
        if (!obj) return "";
        var hh = Math.floor((((S.minute % 1440) + 1440) % 1440) / 60);
        return (hh >= 19 || hh < 6) ? (obj.night || obj.day || "") : (obj.day || "");
      })(),
      canBuild: Object.keys(D.homeRooms || {}).filter(function (k) { return !S.home.rooms[k]; })
    };
  }

  /* ---------------- 学校终局：摊牌 ----------------
     四份证据到手之后，学校这条线要有个了断。
     三个分支对应 D.schoolEndings 里的三条结局——
     这三条以前被写进 endings.main 却没有任何入口，玩家永远看不到。 */
  function canSchoolFinale() {
    ensureSchool();
    return !!(S.flags.principal_secret && D.schoolFinale && !(S.school && S.school.ending));
  }
  function openSchoolFinale() {
    ensureSchool();
    if (!S.flags.principal_secret) { log("（你手上还没有能摊出去的东西。）"); save(); return; }
    if (S.school.ending) { log("（这件事已经了结了。）"); save(); return; }
    ui.eventFrom = "school";
    ui.event = { type: "schoolfinal", lead: D.schoolFinale.lead };
    ui.view = "event";
    save();
  }
  function settleSchoolFinale(idx) {
    ensureSchool();
    var opts = (D.schoolFinale && D.schoolFinale.options) || [];
    var o = opts[idx];
    if (!o) return;
    var sc = o.school || {};
    S.school.ending = sc.ending || o.key;
    S.school.endingTitle = sc.title || "";
    S.school.endingDay = S.day;
    if (o.fx) applyFX(o.fx);
    // 势力声望按分支给不同方向（校方/市井/警局看到的不是同一件事）
    if (sc.rep) {
      for (var f in sc.rep) { try { addRep(f, sc.rep[f]); } catch (e) {} }
    }
    if (sc.decency) { try { addDecency(sc.decency); } catch (e) {} }
    if (sc.heat) { try { addHeat(sc.heat); } catch (e) {} }
    if (sc.exempt) { S.school.exempt = true; S.school.exemptReason = "校长签的字"; S.school.attendScore = 100; }
    if (sc.drop) { S.school.exempt = true; S.school.exemptReason = "你已经不在那所学校了"; S.school.dropped = true; }

    var body = (D.schoolEndings && D.schoolEndings[o.key]) || "";
    log("【学校结局 · " + o.key + "】\n" + body);
    if (o.note) log(o.note);
    if (sc.title) log("（从此，港城有人这样说起你：" + sc.title + "。）");
    S.flags["school_end_" + idx] = true;
    save();
  }
  // 学校状态（供 UI）
  function schoolStatus() {
    ensureSchool();
    /* 被关着的时候，外面得有个说法。江雪请的病假是真的——
       学校那边认了，你就算出去了，这半个月也进不了校门。 */
    var _lv = (S.flags && S.flags.schoolLeave) || null;
    var _onLeave = !!(_lv && S.day <= (_lv.until || 0));
    var t = termNow();
    var left = t.holiday ? 0 : Math.max(0, t.examDay - (((S.day - 1) % 360) + 1));
    var periods = todayPeriods();
    var slots = periods.length;
    var done = todayDoneCount();
    return {
      term: t.name, holiday: !!t.holiday, isSchoolDay: isSchoolDay(),
      onLeave: _onLeave, leaveBy: _onLeave ? (_lv.by || null) : null,
      attendScore: Math.round(S.school.attendScore * 10) / 10,
      absentSlots: S.school.absentSlots,
      exempt: S.school.exempt, exemptReason: S.school.exemptReason,
      examInDays: left, examDay: t.examDay,
      contestWin: Object.keys(S.school.contestWin || {}).length,
      principalClue: S.school.principalClue,
      todayDone: done, todayTotal: slots,
      periods: periods,
      attendedSlots: S.school.attendedSlots,
      termAttended: S.school.termAttended,
      termAbsent: S.school.termAbsent,
      termDays: S.school.termDays,
      perfectDays: S.school.perfectDays,
      termTotal: termSchoolDays(t),
      todayLeft: Math.max(0, slots - done),
      canAttend: isSchoolDay() && !S.school.exempt && done < slots,
      canSkip: isSchoolDay() && !S.school.exempt && done < slots,
      termDaysElapsed: Math.min(t.examDay ? t.examDay - 1 : 0, (((S.day - 1) % 360) + 1))
    };
  }
  // 本学期共有多少个上课日（按周一~周五估算）
  function termSchoolDays(t) {
    if (!t) return 0;
    var last = Math.min(t.examDay ? t.examDay - 1 : 0, (t.to || 360) - (t.from || 1) + 1);
    var n = 0;
    for (var d = (t.from || 1); d <= (t.from || 1) + last; d++) {
      var wd = (((d - 1) % 7) + 1);  // 第 d 天（从学期起点算）对应星期
      if (wd >= 1 && wd <= 5) n++;
    }
    return Math.max(n, 1);
  }
  // 学校此刻该不该有课（供地点/时间显示）
  function classNow() {
    if (!isSchoolDay()) return null;
    var nowMin = ((S.minute % 1440) + 1440) % 1440;
    var T = D.schoolTimetable;
    if (!T) return null;
    if (nowMin >= T.lunchFrom * 60 && nowMin < T.lunchTo * 60) return { phase: "lunch", text: "午休" };
    // 用逐日的真实课表（旧实现用 morning.concat → 丢失周二社团 / 周五自习）
    var all = T.buildDay ? T.buildDay(weekdayOf(S.day)) : T.morning.concat(T.afternoon);
    for (var i = 0; i < all.length; i++) {
      if (nowMin >= all[i].from * 60 && nowMin < all[i].to * 60) {
        return { phase: "class", subj: all[i].subj, slot: all[i].slot, from: all[i].from, to: all[i].to };
      }
    }
    if (nowMin < T.start * 60) {
      // 下一节还有多久
      var nxt = null;
      for (var j = 0; j < all.length; j++) { if (all[j].from * 60 > nowMin) { nxt = all[j]; break; } }
      return { phase: "before", text: nxt ? ("下一节 " + nxt.subj + " " + pad2(nxt.from) + ":00 开始") : "还没上课" };
    }
    if (nowMin >= T.end * 60) return { phase: "after", text: "已经放学" };
    return { phase: "break", text: "课间" };
  }
  // 本周学务概览（供 UI 课表展示）
  // 注意：必须逐日调用 buildDay(wd)，旧实现用 T.morning.concat(T.afternoon)
  // 会丢掉「周二社团 / 周五自习」这类按天差异。
  function weekSchedule() {
    var T = D.schoolTimetable, out = [];
    if (!T) return out;
    var names = ["", "周一", "周二", "周三", "周四", "周五"];
    for (var w = 1; w <= 5; w++) {
      var list = T.buildDay ? T.buildDay(w) : T.morning.concat(T.afternoon);
      var items = list.map(function (s) { return pad2(s.from) + ":00 " + s.subj; });
      out.push({ day: names[w], items: items, note: (T.daily[w] && T.daily[w].note) || "" });
    }
    return out;
  }

  /* ===== 校园扩容层接线 ===== */
  // 把 schoolVoiceChat 并入 npcMoral[id].voiceChat，让闲聊走"语言指纹"路径
  (function () {
    try {
      var d = D;
      if (d.schoolVoiceChat) {
        d.npcMoral = d.npcMoral || {};
        for (var id in d.schoolVoiceChat) {
          var m = d.npcMoral[id] || (d.npcMoral[id] = {});
          var vc = m.voiceChat || (m.voiceChat = {});
          var src = d.schoolVoiceChat[id];
          for (var k in src) { if (!vc[k] || !vc[k].length) vc[k] = src[k]; }
        }
      }
      // 把 schoolDeep 并入 npcDeep，使校园 NPC 的档案页有小传/观察
      if (d.schoolDeep) {
        d.npcDeep = d.npcDeep || {};
        for (var sid in d.schoolDeep) {
          var sd = d.schoolDeep[sid], nd = d.npcDeep[sid] || (d.npcDeep[sid] = {});
          if (!nd.bio && sd.bio) nd.bio = sd.bio;
          // 隐藏往事按好感解锁，塞进 hook/lore
          if (!nd.hook && sd.secret) nd.hook = sd.secret;
          if (!nd.lore && sd.tie) nd.lore = sd.tie;
        }
      }
    } catch (e) {}
  })();

  /* ===== NPC 双轨制归一 =====
     剧情 NPC（story）  = 有完整小传/好感剧情/语言指纹/支线/恋爱线的角色
     普通 NPC（ambient）= 只为填充场景的"工具性角色"，schema 刻意做轻
     判定以 D.npcTier 为准（data_ambient.js 写入 ambient 标记），
     未标记者一律视为 story，避免任何旧数据被误降级。 */
  (function unifyNpcTier() {
    try {
      var d = D;
      d.npcTier = d.npcTier || {};
      for (var id in (d.npcs || {})) {
        var n = d.npcs[id];
        if (!n) continue;
        if (n.ambient) { d.npcTier[id] = "ambient"; continue; }
        if (!d.npcTier[id]) d.npcTier[id] = "story";
      }
    } catch (e) {}
  })();
  function npcTierOf(id) { return (D.npcTier && D.npcTier[id]) || "story"; }
  function isAmbientNpc(id) { return npcTierOf(id) === "ambient"; }

  /* ===== 框架统一层：闲聊 / 收礼反应的唯一标准 =====
     历史上数据分期分文件追加，出现了两套并行 schema：
       · data_extra.js  → 直接写 npc.chat / npc.giftReact   （世界层 12 人）
       · data_school.js → 写 D.npcChat[id] / D.npcGift[id]  （校园 8 人，引擎从不读取）
       · D.commonChat / D.commonGiftReact                   （通用兜底，从未被消费）
     这里做一次性归一化：把三路数据合并进唯一的规范路径 npc.chat / npc.giftReact，
     并保留 commonChat/commonGiftReact 作为全 NPC 的最终兜底。此后引擎只认这一套。 */
  (function unifyNpcVoice() {
    try {
      var d = D;
      function mergeTier(dst, src) {
        if (!src) return dst;
        dst = dst || {};
        for (var t in src) {
          var arr = src[t];
          if (!arr || !arr.length) continue;
          if (!dst[t]) dst[t] = [];
          // 去重合并：同档位多来源（校园包 + 世界包）内容都要保留
          for (var i = 0; i < arr.length; i++) {
            if (dst[t].indexOf(arr[i]) < 0) dst[t].push(arr[i]);
          }
        }
        return dst;
      }
      // 1) D.npcChat / D.npcGift → npc.chat / npc.giftReact
      for (var id in (d.npcs || {})) {
        var npc = d.npcs[id];
        if (!npc) continue;
        if (d.npcChat && d.npcChat[id]) npc.chat = mergeTier(npc.chat, d.npcChat[id]);
        if (d.npcGift && d.npcGift[id]) npc.giftReact = mergeTier(npc.giftReact, d.npcGift[id]);
      }
      // 2) 通用闲聊 / 收礼兜底：作为每个 NPC 的最后一档（tier 0），
      //    使任何没有专属台词的 NPC 也不会吐出干巴巴的占位符。
      //    注意：通用文案里写的是「他/她」占位，合入时按该 NPC 性别落成具体代词——
      //    此前原样合入，导致闲聊出现「（他/她冲你点了点头。）」的错乱。
      var pronOf = function (n) { return (n && n.gender === "女") ? "她" : "他"; };
      var genericChat = d.commonChat || [];
      var genericGift = d.commonGiftReact || [];
      for (var id2 in (d.npcs || {})) {
        var n2 = d.npcs[id2];
        if (!n2) continue;
        // 有分量的 ambient（秤/阿宝/卢先生/老鬼）不吃通用兜底——
        // 那三句"今天天气不错"会把人设稀释掉，他们的吓人全靠文本纯度。
        if (n2.noGenericChat) continue;
        var pr = pronOf(n2);
        if (genericChat.length) {
          n2.chat = mergeTier(n2.chat, { 0: genericChat.map(function (s) { return s.replace(/他\/她/g, pr); }) });
        }
        if (genericGift.length) {
          n2.giftReact = mergeTier(n2.giftReact, { 0: genericGift.map(function (s) { return s.replace(/他\/她/g, pr); }) });
        }
      }
      // 3) 保留规范映射供调试 / 视图使用
      d._npcVoiceUnified = true;
    } catch (e) {}
  })();

  /* ===== 数据完整性守卫（防"后期内容未融入"复发）=====
     每次开局做一次轻量自检，只统计不阻断；有问题在控制台留痕，
     让"新加的 data 文件忘了接线"这类问题当场可见。 */
  (function integrityGuard() {
    try {
      var d = D, warn = [];
      // 每个 NPC 必须有 chat 与 giftReact（归一化后应恒真）
      for (var id in (d.npcs || {})) {
        var n = d.npcs[id];
        if (!n.chat) warn.push("NPC " + id + " 缺 chat");
        if (!n.giftReact) warn.push("NPC " + id + " 缺 giftReact");
      }
      // timetable / encounters / wander / randomEvents 的键合法性
      for (var tid in (d.timetable || {})) {
        if (!d.npcs[tid]) warn.push("timetable 键 " + tid + " 非 NPC");
        (d.timetable[tid] || []).forEach(function (s) {
          if (s && s.loc && !d.locations[s.loc]) warn.push("timetable[" + tid + "] 指向未知地点 " + s.loc);
        });
      }
      for (var lid in (d.locations || {})) {
        if (!d.wander[lid]) warn.push("地点 " + lid + " 缺 wander");
        var dist = d.locations[lid].district;
        if (!d.randomEvents[lid] && !d.randomEvents[dist]) warn.push("地点 " + lid + " 无随机事件");
      }
      if (warn.length) console.warn("[暗潮·完整性自检] " + warn.length + " 项待修：", warn.slice(0, 12));
      else console.log("[暗潮·完整性自检] 通过：NPC 台词 / 作息 / 闲逛 / 随机事件 全部接线完整");
      d._integrityReport = warn;
    } catch (e) {}
  })();

  // 校园支线 / 小传 / 线索 只读视图
  function schoolArcsView() {
    var arcs = D.schoolArcs || {}, out = [];
    for (var id in arcs) {
      var a = arcs[id], nodes = a.nodes || [], shown = [];
      var total = nodes.length;
      var revealed = (S.flags["arc_" + id]) ? total : Math.min(total, 1 + Math.floor((S.fav[a.npc] || 0) / 25));
      for (var i = 0; i < revealed && i < total; i++) shown.push(nodes[i]);
      out.push({ id: id, name: a.name, desc: a.desc, trigger: a.trigger, nodes: shown, total: total });
    }
    return out;
  }
  function schoolDeepOf(id) { return (D.schoolDeep && D.schoolDeep[id]) || null; }
  function schoolCluesView() {
    var list = D.schoolClues || [], out = [];
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      var got = S.mainClues.some(function (x) { return x.indexOf(c.name) >= 0; });
      out.push({ name: c.name, from: c.from, text: got ? c.text : "", got: got });
    }
    return out;
  }
  function schoolArcsOf(id) {
    var arcs = D.schoolArcs || {}, out = [];
    for (var k in arcs) { if (arcs[k].npc === id) out.push(arcs[k]); }
    return out;
  }

  /* ================= 启动自检 =================
     只读检查，不改任何状态。用来在开发/加载时尽早发现问题：
       · 必需数据是否齐全
       · 剧情 NPC 的聊天 / 语言指纹 / 作息是否缺
       · 商品部位与风格是否合法、每种风格是否有足够单品穿得出来
       · 势力事件结构是否完整
     返回 { ok, issues[], npcCount, styleReach }。 */
  function selfCheck() {
    var issues = [];
    var need = ["npcs", "locations", "districts", "jobs", "shop", "npcWallet",
      "factions", "polityDistrict", "festivals", "polityEvents", "wearReact", "styleList"];
    for (var ni = 0; ni < need.length; ni++) {
      if (!D[need[ni]]) issues.push("缺少数据：D." + need[ni]);
    }
    /* B2 修复：部位白名单以前硬编码 5 个（外套/上装/下装/鞋/配饰），
       但穿搭系统实际有 12 个槽位（头/颈/内搭/手/腰/袜/携带…），
       于是 7 个槽位的商品全被误报「部位非法」。改用权威定义 D.wearSlots。 */
    var slots = D.wearSlots || ["外套", "上装", "下装", "鞋", "配饰"];
    var styles = D.styleList || [];
    var id, i;

    // NPC 完整性
    var n = 0;
    for (id in (D.npcs || {})) {
      n++;
      var npc = D.npcs[id];
      if (!npc.name) issues.push("NPC 缺 name：" + id);
      /* B2 修复：nameless 等隐藏神祇带 noSchedule / noGenericChat 标记，
         它们有自己的对话系统（deathTalk/deathFav），不进常规作息与语言指纹，
         自检以前不认这些标记，误报「缺作息 / 缺语言指纹」。 */
      if (!npc.noSchedule && (!D.timetable || !D.timetable[id])) issues.push("NPC 缺作息：" + id);
      var isStory = !D.npcTier || D.npcTier[id] !== "ambient";
      if (isStory) {
        var hasChat = npc.chat || (D.npcChat && D.npcChat[id]);
        if (!hasChat && !npc.noGenericChat) issues.push("剧情 NPC 缺闲聊：" + id);
        if (!npc.noGenericChat && (!D.npcMoral || !D.npcMoral[id] || !D.npcMoral[id].voiceChat)) {
          issues.push("剧情 NPC 缺语言指纹：" + id);
        }
      }
    }

    // 商品合法性与风格可达性
    var reach = {};
    for (i = 0; i < styles.length; i++) reach[styles[i]] = { slots: {}, covered: 0 };
    for (i = 0; i < (D.shop || []).length; i++) {
      var it = D.shop[i];
      if (slots.indexOf(it.slot) < 0) issues.push("商品部位非法：" + it.id + " → " + it.slot);
      if (!it.style) issues.push("商品缺风格：" + it.id);
      else if (reach[it.style]) reach[it.style].slots[it.slot] = true;
    }
    for (var st in reach) {
      var cov = 0;
      for (var si = 0; si < slots.length; si++) if (reach[st].slots[slots[si]]) cov++;
      reach[st].covered = cov;
      // 少于 2 个部位的单品基本不可能成为主导风格（charm 权重再高也压不住）
      if (cov < 2) issues.push("风格「" + st + "」的单品只覆盖 " + cov + "/" + slots.length + " 个部位，可能永远穿不出来");
    }

    // 势力事件结构
    for (i = 0; i < (D.polityEvents || []).length; i++) {
      var e = D.polityEvents[i];
      if (!e.id || !e.title || !e.text) issues.push("势力事件缺字段：" + (e.id || "(无 id)"));
      if (!e.choices || !e.choices.length) issues.push("势力事件缺选项：" + e.id);
    }

    // 路线节点：id 前缀必须能从 flag 推出来
    for (i = 0; i < (D.polityEvents || []).length; i++) {
      var re = D.polityEvents[i];
      if (/^route_/.test(re.id) && !(re.when && re.when.flag)) {
        issues.push("路线节点缺 when.flag：" + re.id);
      }
    }

    return { ok: issues.length === 0, issues: issues, npcCount: n, styleReach: reach };
  }

window.Engine = {
    get S() { return S; },
    set S(v) { S = v; },
    ui: ui,
    DATA: D,
    startNew: startNew,
    continueGame: continueGame,
    hasSave: hasSave,
    /* 多槽位存档 */
    saveSlot: save,
    loadSlot: load,
    isRead: isRead,
    markRead: markRead,
    skipEvent: skipEvent,
    useItem: useItem,
    homeGuestAct: homeGuestAct,
    homeActList: homeActList,
    homeGuests: homeGuests,
    homeClashChoose: homeClashChoose,
    homeStayCfg: homeStayCfg,
    homeGuestTick: homeGuestTick,
    inventoryList: inventoryList,
    setSaveNote: setSaveNote,
    deleteSave: deleteSave,
    listSaves: listSaves,
    autoSaveInfo: autoSaveInfo,
    latestSlot: latestSlot,
    save: save,
    load: load,
    act: act,
    explore: explore,
    go: go,
    meet: tryMeet,
    openNPC: openNPC,
    tryMeet: tryMeet,
    npcAct: npcAct,
    work: work,
    thinkMain: thinkMain,
    choose: choose,
    outfit: outfit,
    setView: function (v) { ui.view = v; },
    setQuestTab: function (t) { ui.questTab = t; },
    setDistrict: function (d) { ui.district = d; },
    // 工具（供 UI 渲染使用）
    sceneText: sceneText,
    hereNPCs: hereNPCs,
    hereStrangers: hereStrangers,
    hereRoster: hereRoster,
    npcLoc: npcLoc,
    npcDoing: npcDoing,
    npcWhere: npcWhere,
    placeName: placeName,
    locName: locName,
    locOpen: locOpen,
    // 动作此刻是否成立（地点页按它渲染：找不到人的不出现，时段外的显灰）
    actionInfo: actionInfo,
    clubWindow: clubWindow,
    campusOpen: campusOpen,
    // 场景脚本（教堂／校园）
    startScene: startScene,
    sceneChoose: sceneChoose,
    sceneScript: sceneScript,
    // 属性联动（供 UI 说明与测试）
    skillLv: skillLv,
    skillFactor: skillFactor,
    growSkill: growSkill,
    growthCoeff: growthCoeff,
    dailyTrainDecay: dailyTrainDecay,
    // 该 NPC 此刻的即时位置描述（供地图/侧栏提示）
    positionOf: function (id) {
      var w = npcWhere(id); if (!w) return "";
      return (placeName(w.loc) || w.loc) + (w.act ? "（" + w.act + "）" : "");
    },
    // 作息表一览（供 UI 展示某 NPC 今天/全局作息）
    timetableOf: function (id) { return (D.timetable && D.timetable[id]) || null; },
    punishOf: punishOf,
    applyPunish: applyPunish,
    // 穿搭
    buyItem: buyItem,
    wearItem: wearItem,
    takeOff: takeOff,
    wornList: wornList,
    freedomLock: freedomLock,
    custodyLock: custodyLock,
    secularClue: secularClue,
    patrolTry: patrolTry,
    patrolChoose: patrolChoose,
    isStreet: isStreet,
    fixWanted: fixWanted,
    instReleaseView: instReleaseView,
    instReleaseTry: instReleaseTry,
    custodyBlocked: custodyBlocked,
    jailbreakCan: jailbreakCan,
    jailbreakView: jailbreakView,
    jailbreakPick: jailbreakPick,
    jailbreakTry: jailbreakTry,
    relTier: relTier,
    jailedList: jailedList,
    wearSlotList: wearSlotList,
    hasWorn: hasWorn,
    npcOutfitReact: npcOutfitReact,
    checkGiftOutfits: checkGiftOutfits,
    // 剧情好感（主线/支线/奇遇共同经历 → 好感）
    plotFav: plotFav,
    applyFavMap: applyFavMap,
    // 随机事件池（本地点专属 + 所在城区通用）
    randomPool: randomPool,
    maybeRandomEvent: maybeRandomEvent,
    styleLabel: function (s) { return (D.styleLabel && D.styleLabel[s]) || s || ""; },
    // 衣橱 / 经济：供 UI 直接调用的完整接口
    ensureWardrobe: ensureWardrobe,
    ensureEconomy: ensureEconomy,
    recalcOutfit: recalcOutfit,
    askMoneyState: askMoneyState,
    econInfo: function (id) {
      var def = econDef(id);
      if (!def) return null;
      var W = ensureEconWallet(id);
      return {
        income: econIncome(def), expense: econExpense(def), surplus: econSurplus(def),
        cash: Math.floor(W.cash), cap: W.cap, stingy: def.stingy || 50,
        givenWeek: W.givenWeek || 0, givenMonth: W.givenMonth || 0, gaveCount: W.gaveCount || 0,
        nature: def.nature || "", why: def.why || "", note: def.note || "",
        wallet: W, def: def
      };
    },
    charmLabel: charmLabel,
    // ===== 政治文化系统（data_polity.js） =====
    ensurePolity: ensurePolity,
    repOf: repOf,
    rankOf: function (f) { var r = rankOf(f); return r.name; },
    addRep: addRep,
    heatTier: heatTier,
    addHeat: addHeat,
    decencyTier: decencyTier,
    addDecency: addDecency,
    cultureOf: cultureOf,
    cultureTierOf: cultureTierOf,
    addCulture: addCulture,
    opinionOf: opinionOf,
    addOpinion: addOpinion,
    powerOf: powerOf,
    addPower: addPower,
    moodOf: moodOf,
    addMood: addMood,
    orderOf: orderOf,
    applyPolityFx: applyPolityFx,
    festivalToday: festivalToday,
    festivalsToday: festivalsToday,
    festivalEventsHere: festivalEventsHere,
    festivalAct: festivalAct,
    openWelfare: openWelfare,
    welfareStart: welfareStart,
    welfareStatus: welfareStatus,
    welfareFormNext: welfareFormNext,
    welfareAnswer: welfareAnswer,
    welfareEmergencyAgain: welfareEmergencyAgain,
    welfareRefund: welfareRefund,
    welfareTick: welfareTick,
    welfareNpcLine: welfareNpcLine,
    welfareLeave: welfareLeave, welfareLifeTick: welfareLifeTick,
    fillVars: fillVars,
    titleView: titleView,
    fixView: fixView,
    bizView: bizView,
    churchView: churchView,
    faithStatus: faithStatus,
    templeAct: templeAct,
    chainTalk: chainTalk,
    keeperIdleTalk: keeperIdleTalk,
    collectTake: collectTake, collectView: collectView, collectHere: collectHere,
    showItem: showItem, collectCount: collectCount, shownCount: shownCount,
    setCount: setCount, wallLevel: wallLevel, ensureCollect: ensureCollect, keeperIdleView: keeperIdleView, keeperIdleNext: keeperIdleNext,
    sideTalk: sideTalk, sideChoose: sideChoose, sideView: sideView,
    sideCheck: sideCheck, sideDone: sideDone, ensureSide: ensureSide, chainView: chainView, chainCheck: chainCheck,
    chainStep: chainStep, chainDone: chainDone, chainReady: chainReady, ensureChain: ensureChain,
    deathTalk: deathTalk, syncNamelessGender: syncNamelessGender,
    deathFavStart: deathFavStart,
    deathScheduleAt: deathScheduleAt, deathWhereNow: deathWhereNow, deathMeetTalk: deathMeetTalk, deathFavChoose: deathFavChoose, deathFavView: deathFavView,
    deathFavNext: deathFavNext, deathFavReady: deathFavReady, deathWalk: deathWalk, deathQView: deathQView, deathAct: deathAct, relicCount: relicCount,
    relicHere: relicHere, relicTake: relicTake, watchHint: watchHint,
    ritualCanStart: ritualCanStart,
    ritualLay: ritualLay, layNext: layNext, ritualStart: ritualStart,
    hasRelic: hasRelic, relicHint: relicHint,
    ritualSetGender: ritualSetGender, ritualSetName: ritualSetName, ensureDeathQ: ensureDeathQ, bookFind: bookFind, bookRead: bookRead,
    bookDiscard: bookDiscard, bookView: bookView, bookEnsure: bookEnsure, faithGain: faithGain, faithOf: faithOf,
    faithTier: faithTier, mainFaith: mainFaith, isFaithless: isFaithless, ensureFaith: ensureFaith,
    churchTeach: churchTeach, churchHistory: churchHistory, churchSit: churchSit, churchSermon: churchSermon,
    churchDonate: churchDonate, churchRite: churchRite, churchLead: churchLead,
    churchPreach: churchPreach, churchHost: churchHost, churchHeresy: churchHeresy,
    churchFaction: churchFaction, churchConfess: churchConfess,
    churchConfessChoose: churchConfessChoose, churchPolitics: churchPolitics, ensureChurch: ensureChurch,
    lifeView: lifeView, lifeLearn: lifeLearn, lifeMake: lifeMake, lifeEat: lifeEat,
    lifeSell: lifeSell, lifeGift: lifeGift, lifeFish: lifeFish, lifeStall: lifeStall, ensureLife: ensureLife,
    bizCrossReady: bizCrossReady, bizCrossDo: bizCrossDo, bizOpen: bizOpen, bizOperate: bizOperate, bizCheckOpen: bizCheckOpen,
    bizSpecial: bizSpecial, bizSpecialChoose: bizSpecialChoose,
    bizRaidChoose: bizRaidChoose, ensureBiz: ensureBiz, fixStage: fixStage, fixCheck: fixCheck,
    dockyardShift: dockyardShift, dockyardClient: dockyardClient, ensureFix: ensureFix, titleTick: titleTick, titleCandidates: titleCandidates,
    tryStreetAsk: tryStreetAsk, streetAskChoose: streetAskChoose, helpedCount: helpedCount,
    fillName: fillVars,
    homeTick: homeTick, maybeVisit: maybeVisit, homeStatus: homeStatus,
    canBuildRoom: canBuildRoom, startBuildRoom: startBuildRoom, resolveBuildResist: resolveBuildResist,
    polityTick: polityTick,
    stateFactor: stateFactor,
    tryAction: tryAction,
    districtPriceMul: districtPriceMul,
    priceOf: priceOf,
    jobCutOf: jobCutOf,
    checkReq: checkReq,
    polityEventPool: polityEventPool,
    tryPolityEvent: tryPolityEvent,
    polityOpts: polityOpts,
    choosePolity: choosePolity,
    chooseRoute: chooseRoute,
    routeView: routeView,
    registerMigrate: registerMigrate,
    // ===== 传导机制（data_relay.js）=====
    // ===== 银行（data_bank.js）=====
    bankView: bankView, bankDeposit: bankDeposit, bankWithdraw: bankWithdraw,
    bankBorrow: bankBorrow, bankRepay: bankRepay, bankAudit: bankAudit,
    bankLoanOptions: bankLoanOptions, bankSettle: bankSettle,
    // ===== 灰色玩法（data_gray2.js）=====
    grayLevel: grayLevel, grayCan: grayCan, grayJobsHere: grayJobsHere, grayJobTake: grayJobTake,
    gainIntel: gainIntel, hasIntel: hasIntel, intelList: intelList,
    hereNPCsRaw: hereNPCsRaw,
    grayDealTake: grayDealTake, grayDealsHere: grayDealsHere, dealStats: dealStats,
    crackTick: crackTick, hasCrack: hasCrack, takeCrack: takeCrack, arcOf: arcOf,
    docFind: docFind, docFindBySrc: docFindBySrc, docCount: docCount,
    docView: docView, docLastLook: docLastLook, docConclusionCount: docConclusionCount,
    askNpc: askNpc, askTopicsOf: askTopicsOf, knowledgeView: knowledgeView, knowledgeDepth: knowledgeDepth,
    relayRun: relayRun, relayTick: relayTick, relayFlush: relayFlush,
    relayPublish: relayPublish,
    relayCircleOf: relayCircleOf,
    relayFeedView: relayFeedView,
    baishuKnows: baishuKnows,
    selfCheck: selfCheck,
    diffText: diffText,

    /* —— 退相干世界 —— */
    ensureDeco: ensureDeco,
    decoTriggerReady: decoTriggerReady,
    decoTriggerAct: decoTriggerAct,
    decoOpenAnchor: decoOpenAnchor,
    decoStart: decoStart,
    decoSpot: decoSpot,
    decoEventChoose: decoEventChoose,
    decoTalk: decoTalk,
    decoDoorPick: decoDoorPick,
    decoReturn: decoReturn,
    decoDragged: decoDragged,
    decoAnchorList: decoAnchorList,
    decoAnchorOf: decoAnchorOf,
    decoRegion: decoRegion,
    decoRegions: decoRegions,
    decoTick: decoTick,
    decoFogAche: decoFogAche,

    /* —— 处置链 —— */
    ensureDisposal: ensureDisposal,
    disposalCan: disposalCan,
    disposalOf: disposalOf,
    disposalStart: disposalStart,
    disposalTick: disposalTick,
    disposalChoose: disposalChoose,
    disposalView: disposalView,
    npcGone: npcGone,
    tryLiveEvent: tryLiveEvent,
    priceMulOf: priceMulOf,
    orgOf: orgOf,
    ensureInst: ensureInst,
    instEnter: instEnter,
    instOf: instOf,
    instPlace: instPlace,
    instSlotObj: instSlotObj,
    instChoose: instChoose,
    instNext: instNext,
    instDayEnd: instDayEnd,
    instFree: instFree,
    instFreeChoose: instFreeChoose,
    instEnd: instEnd,
    illOf: illOf,
    illCatch: illCatch,
    illCure: illCure,
    illTick: illTick,
    illTier: illTier,
    illName: illName,
    illOutpatient: illOutpatient,
    hospitalRoute: hospitalRoute,
    illDef: illDef,
    illDailyCheck: illDailyCheck,
    instEscData: instEscData,
    instEscTry: instEscTry,
    instEggOk: instEggOk,
    instEggTry: instEggTry,
    maybeKPhone: maybeKPhone,
    priceNoteToday: priceNoteToday,
    mealPrice: mealPrice,
    liveEventOk: liveEventOk,
    favToneKey: favToneKey,

    /* —— 分手 · 复合 —— */
    ensureBreakup: ensureBreakup,
    breakupCanStart: breakupCanStart,
    breakupBegin: breakupBegin,
    breakupDo: breakupDo,
    breakupOf: breakupOf,
    breakupAfter: breakupAfter,
    breakupCap: breakupCap,
    reconcileGate: reconcileGate,
    reconcileDo: reconcileDo,

    /* —— 囚禁 —— */
    ensureCaptivity: ensureCaptivity,
    captivityOf: captivityOf,
    captivityState: captivityState,
    captivityStage: captivityStage,
    captivityTrigger: captivityTrigger,
    captivityStart: captivityStart,
    visitHome: visitHome,
    homeAct: homeAct,
    safehouseHas: safehouseHas,
    safehouseCheck: safehouseCheck,
    safehouseHeld: safehouseHeld,
    cageLover: cageLover,
    cageRelease: cageRelease,
    cageMoodLine: cageMoodLine,
    openSafehouse: openSafehouse,
    cageTalk: cageTalk,
    cageSay: cageSay,
    cageAfterOf: function (id) { return ((D.cageAfter || {})[id]) || null; },
    applyFX: applyFX,
    darkOf: darkOf,
    darkStoryCheck: darkStoryCheck,
    darkTierOf: darkTierOf,
    addDark: addDark,
    captivityTick: captivityTick,
    captivityAct: captivityAct,
    captivityEscape: captivityEscape,
    captivityEnd: captivityEnd,
    captivityCanTake: captivityCanTake,
    captivityLevelOk: captivityLevelOk,
    captivityNextDay: captivityNextDay,
    captivityRescuer: captivityRescuer,
    factionView: factionView,
    politySummary: politySummary,
    coldStress: coldStress,
    hotStress: hotStress,
    shopAt: function (loc) { return (D.shop || []).filter(function (x) { return x.loc === loc; }); },
    npcProfile: npcProfile,
    // NPC 双轨制：剧情 / 普通（工具性）
    npcTierOf: npcTierOf,
    isAmbientNpc: isAmbientNpc,
    clueChainView: clueChainView,
    relationsView: relationsView,
    foreshadowView: foreshadowView,
    openGray: openGray,
    pickScene: pickScene,
    pickClash: pickClash,
    fav: fav,
    addFav: addFav,
    favTier: favTier,
    // ---- 恋爱 / 礼物 / 约会 ----
    isRomanceable: isRomanceable,
    isLover: isLover,
    isCourting: isCourting,
    romanceStatus: romanceStatus,
    canConfess: canConfess,
    confess: confess,
    breakUp: breakUp,
    loverList: loverList,
    loverCount: loverCount,
    // ---- 酒店房态 ----
    hotelStayCfg: hotelCfg,
    canProposeHotel: canProposeHotel,
    startHotelStay: startHotelStay,
    hotelRoomAct: hotelRoomAct,
    checkoutHotel: checkoutHotel,
    hotelRoomOverdue: hotelRoomOverdue,
    questTracker: questTracker,
    romanceView: romanceView,
    giftSelectable: giftSelectable,
    isLikedGift: isLikedGift,
    giveGift: giveGift,
    dateSpotList: dateSpotList,
    canDate: canDate,
    goDate: goDate,
    maybeMeetNode: maybeMeetNode, maybeReconcileNode: maybeReconcileNode,
    popRelToEvent: popRelToEvent, popEchoToEvent: popEchoToEvent,
    hasRelNode: hasRelNode, takeRelNode: takeRelNode, relView: relView,
    hasEcho: hasEcho, takeEcho: takeEcho, echoProgress: echoProgress,
    othersAbout: othersAbout, viewOfBetween: viewOfBetween, whoDoesKnow: whoDoesKnow,
    togetherAct: togetherAct, canTogether: canTogether, togetherLeft: togetherLeft,
    loverDailyAct: loverDailyAct,
    takeFavStory: takeFavStory,
    hasFavStory: hasFavStory,
    clearFavStory: clearFavStory,
    popFavStoryToEvent: popFavStoryToEvent,
    // 在商城/摊位购买礼物（走同一套钱与库存逻辑）
    buyGift: buyGift,
    giftsAt: function (loc) { return (D.giftShop || []).filter(function (x) { return x.where && x.where.indexOf(loc) >= 0; }); },
    blockOf: blockOf,
    seasonOf: seasonOf,
    fmtTime: fmtTime,
    isLateNight: isLateNight,
    DAY_START: DAY_START,
    actionHours: actionHours,
    fmtSpan: fmtSpan,
    weekdayOf: weekdayOf,
    WK: WK,
    mainArc: function (stage) { return (D.mainStory.arcs || {})[D.mainStory.stages[stage]] || null; },
    districtName: function (id) { for (var i = 0; i < D.districts.length; i++) { if (D.districts[i].id === id) return D.districts[i].name; } return ""; },
    // ---- 经济体系 ----
    askMoney: askMoney,
    canAskMoney: canAskMoney,
    walletOf: walletOf,
    askMoneyAmount: askMoneyAmount,
    moneyText: moneyText,
    doMoneySource: doMoneySource,
    moneySourcesHere: moneySourcesHere,
    settleWallets: settleWallets,
    currency: D.currency,
    // ---- 学校体系 ----
    termNow: termNow,
    isHoliday: isHoliday,
    isSchoolDay: isSchoolDay,
    todaySlots: todaySlots,
    weekSchedule: weekSchedule,
    classNow: classNow,
    attendPeriod: attendPeriod,
    todayPeriods: todayPeriods,
    todayLeftPeriods: todayLeftPeriods,
    skipSchool: skipSchool,
    schoolStatus: schoolStatus,    schoolSlotsPerDay: function () { return todaySlots().length; },
    todayDoneCount: todayDoneCount,
    termSchoolDays: termSchoolDays,
    pickChat: pickChat,
    pickGiftReact: pickGiftReact,
    checkExemption: checkExemption,
    askTeacherFavor: askTeacherFavor,
    buyExemption: buyExemption,
    enterContest: enterContest,
    prepContest: prepContest,
    competeContest: competeContest,
    digPrincipal: digPrincipal,
    usePrincipalSecret: usePrincipalSecret,
    canSchoolFinale: canSchoolFinale,
    openSchoolFinale: openSchoolFinale,
    setSchoolTab: function (t) { ui.schoolTab = t; },
    schoolArcsView: schoolArcsView,
    schoolDeepOf: schoolDeepOf,
    schoolCluesView: schoolCluesView,
    schoolArcsOf: schoolArcsOf,
    // 固定课表：漏课判定 / 旷课工具
    schoolClockTick: schoolClockTick,
    miisPeriod: miisPeriod,
    // 测试钩子
    _seedState: function (st) { S = st; },
    _roll: function () { return rnd(); }
  };
})();
