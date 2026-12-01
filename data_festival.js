/* ============================================================
   《暗潮》节日体系  data_festival.js
   加载位置：data_relay.js 之后、engine.js 之前
   ------------------------------------------------------------
   14 个节日全部虚构，去中式化。
   三个关键设计：
     · day 45  结账日（沉默）+ 放船日（热闹）同日 → 刺眼对比
     · day 120 开埠日（官方大庆）+ 大罢工纪念日（码头暗过）同日 → 全年最紧张
     · day 311 铁信日：官方严禁，码头一定有动静
   节日只影响"氛围与差分"，不弹事件——事件仍由随机池决定。
   ============================================================ */
(function () {
  var D = window.DATA = window.DATA || {};

  /* days：持续天数；school：放假规则（none/free/half）
     kind：official 官方 / folk 民俗 / mixed 官方与民间过法不同 / forbidden 官方禁
     mood：对各区情绪的影响；fav：当天更容易亲近谁 */
  D.festivals = [
    {
      id: "takeover", name: "换约日", day: 8, days: 1, kind: "official",
      school: "none",
      text: "换约日。旧年码头合约到期的日子，商户换招牌、老字号盘账、新东家请人吃饭。市政厅照例挂旗，广场上摆着长桌，酒是免费的。码头那边热闹归热闹，老人们这天话少——他们说，换一次约，就有一批人不再来了。",
      effects: { mood: { cityhall: 10, newtown: 8, dock: -12, oldharbor: -8 } },
      taboo: "今天在码头大声说笑，会被人瞪。"
    },
    {
      id: "settlement", name: "结账日", day: 45, days: 1, kind: "forbidden",
      school: "none",
      text: "结账日。一年两度，欠的、赊的、替人担的，这一天都要说清楚。码头上不出摊，当铺照旧开门，只是一整天都不挂灯。街上比平时安静，只有风照常从海上过来。",
      effects: { mood: { oldharbor: -12, dock: -10, oldmarket: -6 } },
      taboo: "这一天在市场里提「清算」两个字，摊主会当场收摊。"
    },
    {
      id: "set_sail", name: "放船日", day: 45, days: 1, kind: "folk",
      school: "none",
      text: "放船日。渔民把船推下水，船头洒一碗酒，说「海收下了」。岸上有人笑，有人哭，鞭炮和哭声混在一起——和城里那个沉默的节日，在同一天。",
      effects: { mood: { coast: 10, dock: 6 }, culture: { coast: 6, dock: 4 } },
      fav: { laozheng: 4, sansao: 3, n_smalldock_fisher: 4 }
    },
    {
      id: "monsoon", name: "风季日", day: 60, days: 1, kind: "official",
      school: "none",
      text: "风季日。商会办酒会，新都心的写字楼放半天假，商场里全是人。旧港区的人照常上工——风季跟他们没什么关系。",
      effects: { mood: { newtown: 12, cityhall: 6 }, priceMul: { newtown: 1.1 } },
      fav: { zhou: 4, baishu: 3 }
    },
    {
      id: "school_fair", name: "校庆", day: 90, days: 1, kind: "official",
      school: "half",
      text: "校庆。操场上搭了台子，红榜贴满一整面墙。校方今天格外在意「看起来像不像样」。荣誉墙上那个空相框，又被擦了一遍。",
      effects: { mood: { campus: 12 } },
      fav: { headteacher: 4, chair: 4, principal: 3, dean: 2 }
    },
    {
      id: "opening", name: "开埠日", day: 120, days: 1, kind: "official",
      school: "free",
      text: "开埠日。官方大庆：纪念碑献花、游行、广播里念一串名字。码头照常卸货——货不等人，节也一样。",
      effects: { mood: { cityhall: 14, newtown: 10, oldharbor: -6 } },
      fav: { baishu: 3 }
    },
    {
      id: "strike_memorial", name: "大罢工纪念日", day: 120, days: 1, kind: "forbidden",
      school: "none",
      text: "大罢工纪念日。码头今天慢工——不快，也不停。仓库的墙上有人用粉笔画了四十七道线，一道一道，很整齐。警察在街口站着，不说话。",
      effects: { mood: { dock: -8, oldharbor: -6 } },
      taboo: "不要问那四十七道线是什么意思。"
    },
    {
      id: "sea_rite", name: "海祭日", day: 150, days: 1, kind: "folk",
      school: "none",
      text: "海祭日。船头放一碗清水，把第一网鱼放回去，说「海记得」。老人说，今天不下网，海会记你一年。",
      effects: { mood: { coast: 8, dock: 6 }, culture: { coast: 8, dock: 6 } },
      fav: { shou_ta: 4, n_smalldock_girl: 3 }
    },
    {
      id: "loading_day", name: "装卸日", day: 180, days: 1, kind: "folk",
      school: "none",
      text: "装卸日。码头停工一天。工人们凑几桌，谁家有难就凑钱——不记名字，只记个数。今天不问出身，只问是不是干这行的。",
      effects: { mood: { dock: 10, oldharbor: 6 } },
      fav: { sansao: 5, laozheng: 4, n_dock_foreman: 3 }
    },
    {
      id: "restructure", name: "市政厅改组日", day: 200, days: 1, kind: "official",
      school: "none",
      text: "市政厅改组日。市政厅有个小仪式，新都心挂旗，广播里念一段话。老市场照常——那边的人今天该卖菜还是卖菜。",
      effects: { mood: { cityhall: 10, newtown: 6 } },
      fav: { zhou: 3, luowei: 3 }
    },
    {
      id: "lamp_return", name: "归灯日", day: 240, days: 1, kind: "folk",
      school: "none",
      text: "归灯日。海边放灯，不烧纸，只点灯。灯漂出去，越来越小，最后和远处渔船的灯混在一起，分不清哪个是哪个。",
      effects: { mood: { coast: 6, oldharbor: 4 }, culture: { coast: 8, oldharbor: 6 } },
      fav: { shou_ta: 5, kelun: 4, gudong: 3 }
    },
    {
      id: "lamp_moon", name: "灯月节", day: 270, days: 1, kind: "mixed",
      school: "free",
      text: "灯月节。官方在海边办灯会，彩灯扎成各种样子；民间在自己家门口挂一盏，有人在灯上写字——写的多半是名字。两种过法，同一条街。",
      effects: { mood: { newtown: 10, oldharbor: 8, coast: 8 } },
      fav: { sunzhi: 4, xiaodie: 4, gudong: 4 }
    },
    {
      id: "iron_day", name: "铁信日", day: 311, days: 1, kind: "forbidden",
      school: "none",
      text: "铁信日。官方严禁，提都不许提。可码头上今天一定有人画锚——用粉笔，画在墙角、门框、货箱底下。警察会来擦，擦完，第二天又有了。",
      effects: { mood: { dock: -10, oldharbor: -6 } },
      taboo: "今天在码头说「铁信」两个字，会被当场带走。"
    },
    {
      id: "year_end", name: "岁末", day: 355, days: 2, kind: "mixed",
      school: "free",
      text: "岁末。官方致辞、烟火、广播里的倒计时。民间一家人吃饭，给走了的人留一副碗筷——不多，就一副。",
      effects: { mood: { oldharbor: 10, oldmarket: 10, newtown: 8, coast: 8 } },
      fav: { gudong: 5, laozheng: 4, sansao: 4 }
    }
  ];

  /* 节日习俗短句：进节日时随机抽一句，避免每年一模一样 */
  D.festivalLines = {
    takeover: ["市政厅的旗升到顶。", "广场上摆着长桌，酒是免费的，喝的人不多。", "码头今天不卸货，吊机停着，绳子垂下来。"],
    settlement: ["街上没有摊子。", "当铺的门关着，卷帘门上贴着一张纸，没写字。", "灯塔今天不亮。有人说是坏了，有人说是别的。"],
    set_sail: ["一碗酒洒在船头，很快就渗进木头里。", "「海收下了。」老人说完，把碗倒扣在船板上。", "鞭炮响的时候，有人在哭，也有人在笑。"],
    monsoon: ["商会门口铺了红毯。", "写字楼的灯关了一半，人都在楼下喝酒。", "旧港区的风比新都心大，可那边没人放假。"],
    school_fair: ["红榜上的名字，一个比一个大。", "操场上的音响在试音，试了三遍。", "那个空相框又被擦了一遍。"],
    opening: ["纪念碑前摆了一圈花。", "游行队伍从市政厅出发，绕了三圈。", "码头照常卸货，汽笛响得比音乐还亮。"],
    strike_memorial: ["墙上又多了几道粉笔线。", "码头的活干得很慢，没人催。", "警察在街口站着，看，不说话。", "「那十一个月，米价没涨过一次。」老人说完，不再说了。"],
    sea_rite: ["第一网鱼放回去了，鱼在水里打了个转才走。", "船头那碗清水，到傍晚还是满的。", "「海记得。」老人说完，看了看海。"],
    loading_day: ["桌上摆着几碗菜，谁都能坐下吃。", "有人往碗里放了钱，没说话，也没留名。", "今天不问出身，只问是不是干这行的。"],
    restructure: ["市政厅门口挂了一排新旗。", "广播里念了一段话，不到两分钟。", "老市场的菜价没变。"],
    lamp_return: ["灯漂出去，越来越小。", "有个孩子问灯会漂到哪儿，他妈妈说：漂到该去的地方。", "海面上全是光，分不清哪个是灯，哪个是船。"],
    lamp_moon: ["海边的彩灯扎成了一只船的样子。", "有人在灯上写了名字，写完就放下去。", "官方灯会在左边，家灯在右边，中间隔一条街。"],
    iron_day: ["墙角有个粉笔画的锚，很小。", "警察擦掉了一处，转身走开，另一处又有了。", "码头上今天没人说那个词。", "粉笔画的锚，码头人说这是「搭信」的记号。"],
    year_end: ["桌上多摆了一副碗筷。", "烟火放了很久，天上全是灰。", "广播里在倒计时，数到一的时候，有人哭了。"]
  };

  /* ======================================================================
     节日第二层：地点限时活动
     ----------------------------------------------------------------------
     节日不能只是""今天有个名字""。到了这一天，某几个地方会多出一件能做的事。
     只在对应地点出现，一天一次，做完给一点状态变化。
     ====================================================================== */
  D.festivalEvents = {
    takeover: [
      { loc: "cityhall", act: "看升旗", text: "广场上只有献花的那一队人，站得很直。广播里念着稿子。", fx: { 压力: 2 } }
    ],
    settlement: [
      { loc: "dock", act: "站在码头看", text: "码头今天不出摊。海面很平。没有人提这一天。", fx: { 压力: 3 } }
    ],
    set_sail: [
      { loc: "seawalk", act: "看放船", text: "船头洒一碗酒，很快就渗进木头里。老人说：「海收下了。」", fx: { 压力: -5 } }
    ],
    opening: [
      { loc: "cityhall", act: "看游行", text: "游行队伍从市政厅出发，绕了三圈。码头照常卸货。", fx: { 压力: 1 } }
    ],
    strike_memorial: [
      { loc: "dock", act: "看墙上的粉笔线", text: "仓库墙上的粉笔线又多了几道。警察在街口站着，不说话。", fx: { 压力: 4 } }
    ],
    sea_rite: [
      { loc: "seawalk", act: "看放鱼", text: "第一网鱼放回去了。老人说：「海记得。」", fx: { 压力: -6 } }
    ],
    iron_day: [
      { loc: "dock", act: "找粉笔的锚", text: "墙角有个粉笔画的锚，很小。警察刚擦掉一处，另一处又有了。", fx: { 压力: 3, 胆量_xp: 1 } }
    ],
    year_end: [
      { loc: "home", act: "看窗外的烟火", text: "烟火放了很久。桌上多摆了一副碗筷。", fx: { 压力: -5 } }
    ]
  };

  /* ======================================================================
     节日第三层：NPC 差分台词
     ----------------------------------------------------------------------
     同一个人，在节日这天说的第一句话会不一样。
     不覆盖原台词——只是在闲聊时以 50% 概率优先返回这一天该说的话。
     ====================================================================== */
  D.festivalNpc = {
    takeover: {
      laozheng: "今天不干活。你看那边，旗子挂了，吊机停着。",
      kerui: "今天不谈生意。今天谁谈生意，谁不体面。"
    },
    settlement: {
      laozheng: "今天码头不出摊。你也别问。",
      shou_ta: "今晚灯塔不点灯。有人说是坏了，有人说是别的。"
    },
    set_sail: {
      laozheng: "「海收下了。」你听，老人都这么说。",
      sansao: "今天放船，码头的人都在。你要不要来看看。"
    },
    iron_day: {
      laozheng: "今天别提那个词。",
      sansao: "（她压低声。）今天你走大路。"
    },
    year_end: {
      sansao: "桌上多摆一副碗筷。给走了的人。",
      gudong: "今年就剩我一个人过了。你要不要来。"
    }
  };
})();
