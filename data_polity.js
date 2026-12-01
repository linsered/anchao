/* ============================================================
   《暗潮》政治文化层  data_polity.js
   五势力 / 声望 / 通缉 / 区域政治 / 体面 / 文化认同 / 节日禁忌
   ------------------------------------------------------------
   设计依据：design/gdd/polity-culture.md
   1. 港城是五股力量拉扯出来的平衡，主角每做一件事都在改这个平衡。
   2. 声望不是善恶值：在警局声望高，在北境就是"要处理的人"。
   3. 通缉度不看善恶，只看你留下了多少痕迹。
   4. 文化不是背景板：体面决定你进不进得去，认同决定谁把你当自己人。
   ============================================================ */
(function () {
  var D = window.DATA = window.DATA || {};

  /* ---------- 1. 声望档位 ---------- */
  // 从高到低，engine.rankOf() 取第一个达标档
  D.rankOrder = [
    { min: 80, name: "自己人", tone: "warm" },
    { min: 50, name: "有用的人", tone: "warm" },
    { min: 20, name: "眼熟", tone: "mild" },
    { min: -19, name: "中立", tone: "cold" },
    { min: -49, name: "冷淡", tone: "cold" },
    { min: -79, name: "敌对", tone: "bad" },
    { min: -100, name: "仇敌", tone: "bad" }
  ];

  /* ---------- 2. 五势力 ---------- */
  D.factions = {
    beijing: {
      id: "beijing",
      name: "临港集团",
      short: "北境",
      core: "K先生",
      domain: "码头、黑市、拳场、洗钱",
      power: 70,
      color: "#8a6f9e",
      values: "利益、忠诚、规矩",
      rivals: ["police", "cityhall"],
      allies: [],
      intro: "港城所有见不得光的钱，最后都要从它这里过一手。它不挂招牌，只挂三条线：码头、黑市、拳场。",
      note: "他们不恨你，也不爱你。他们只算你值多少。",
      // 各档台词：站在北境的角度看你
      rankLines: {
        "自己人": "（白叔把账本推过来，没避着你。）「这一笔，记你名下。」",
        "有用的人": "（三嫂朝你抬了抬下巴。）「码头这边，你走就是了。」",
        "眼熟": "（冯五的手下看了你一眼，让开半步。）「找五哥？他在里头。」",
        "中立": "（码头的人照旧搬货，没人多看你。）",
        "冷淡": "（有人在你背后咳了一声。）「这儿不办你的事。」",
        "敌对": "（几个人从阴影里站起来，挡住路。）「回去。这条街今天不走人。」",
        "仇敌": "（还没走近，就有人摸出了家伙。）「K先生说过，见着你，不用问。」"
      }
    },

    police: {
      id: "police",
      name: "港城警局",
      short: "警局",
      core: "陆警官",
      domain: "执法、治安、线人",
      power: 45,
      color: "#5c7fa3",
      values: "秩序、证据、程序",
      rivals: ["beijing"],
      allies: [],
      intro: "警局管着这座城的白天。夜里的事他们也管，只是人手不够、上头不让、账上没钱。",
      note: "他们不是不想抓，是抓了也关不住。",
      rankLines: {
        "自己人": "（陆警官把案卷推给你。）「这上面的名字，你比我熟。」",
        "有用的人": "（值班的警员朝你点了下头。）「有事直接找我，别排队。」",
        "眼熟": "（柜台后的警察抬眼看了看你。）「又是你。什么事？」",
        "中立": "（警局里电话响个不停，没人有空理你。）",
        "冷淡": "（警察把本子合上。）「没什么事就回去吧。」",
        "敌对": "（两个警员一左一右站过来。）「跟我们走一趟。」",
        "仇敌": "（通缉令上印着你的脸。有人在对讲机里念你的名字。）"
      }
    },

    cityhall: {
      id: "cityhall",
      name: "市政厅",
      short: "市政",
      core: "周太太的关系网",
      domain: "批文、地产、舆论",
      power: 55,
      color: "#a08a5c",
      values: "体面、关系、稳定",
      rivals: ["beijing"],
      allies: [],
      intro: "市政厅不管对错，只管好不好看。一纸批文能让一条街消失，一句「影响不好」能让一个人消失得更快。",
      note: "他们最怕的不是你闹，是你闹得让人看见。",
      rankLines: {
        "自己人": "（秘书把一份文件递给你。）「周太太说，这件事你看着办。」",
        "有用的人": "（办事窗口的人笑了一下。）「您的材料，我优先送。」",
        "眼熟": "（窗口后的人认得你，语气客气了半分。）",
        "中立": "（排队、填表、等叫号。没人多看你。）",
        "冷淡": "（窗口关了一半。）「材料不全，下次再来。」",
        "敌对": "（保安拦在门口。）「市政厅不接待你。」",
        "仇敌": "（有人在电话里说：「那个孩子，处理干净点。」）"
      }
    },

    campus: {
      id: "campus",
      name: "学园区校方",
      short: "校方",
      core: "校长",
      domain: "教育、竞赛、升学",
      power: 40,
      color: "#6f8f77",
      values: "规矩、成绩、名声",
      rivals: [],
      allies: [],
      intro: "校方是这座城里最讲规矩的一股势力——因为规矩是他们定的。成绩好，什么都能通融；名声坏，什么都免谈。",
      note: "他们要的不是你听话，是别给他们添麻烦。",
      rankLines: {
        "自己人": "（秦老师把办公室钥匙给你。）「放学后你留下，我给你补。」",
        "有用的人": "（教导主任点了点头。）「这次竞赛，名单上有你。」",
        "眼熟": "（门卫看了你一眼，没拦。）",
        "中立": "（走廊里人来人往，没人注意你。）",
        "冷淡": "（教导主任皱着眉。）「你最近，来得有点少。」",
        "敌对": "（通报栏上贴着你的名字。）",
        "仇敌": "（校长办公室里，桌上摊着你的处分单。）"
      }
    },

    street: {
      id: "street",
      name: "码头帮 · 市井",
      short: "市井",
      core: "三嫂",
      domain: "码头、摊贩、民间互助",
      power: 35,
      color: "#9c6f5c",
      values: "义气、生存、护短",
      rivals: ["cityhall"],
      allies: [],
      intro: "码头帮不是黑帮，是几百个靠海吃饭的人凑在一起活命。他们护短，护到可以把命垫进去。",
      note: "你对他们好一分，他们记你一辈子。",
      rankLines: {
        "自己人": "（三嫂往你碗里多舀了一勺。）「吃。别客气。」",
        "有用的人": "（老郑把烟递过来。）「有事招呼一声。」",
        "眼熟": "（摊子上的人朝你点头。）「来了啊。」",
        "中立": "（市井照旧嘈杂，没人特意看你。）",
        "冷淡": "（摊主把帘子放下来一半。）",
        "敌对": "（有人往你脚边啐了一口。）",
        "仇敌": "（整条街的人都背过身去。你成了这座城里最孤单的人。）"
      }
    }
  };

  /* ---------- 3. 区域政治 ---------- */
  // 控制方 / 治安 0~100 / 民意 -100~100 / 物价系数
  D.polityDistrict = {
    oldharbor: { control: "beijing", order: 35, mood: -10, priceMul: 0.85, note: "警力少，北境说了算。" },
    oldmarket: { control: "street", order: 50, mood: 10, priceMul: 0.90, note: "摊贩自治，讲究规矩。" },
    campus: { control: "campus", order: 75, mood: 20, priceMul: 1.00, note: "校方管得严，外来者被盘问。" },
    newtown: { control: "cityhall", order: 70, mood: 0, priceMul: 1.35, note: "体面，警察多，生面孔扎眼。" },
    coast: { control: null, order: 25, mood: -20, priceMul: 1.10, note: "无人管，适合见不得光的事。" }
  };

  /* ---------- 4. 通缉度分档 ---------- */
  D.heatTiers = [
    { max: 19, name: "干净", patrol: 0.00, text: "城里没人特别注意你。" },
    { max: 39, name: "有记录", patrol: 0.10, text: "警局的档案里，多了你的一页。" },
    { max: 59, name: "被盯上", patrol: 0.25, text: "有人开始跟着你走两条街。" },
    { max: 79, name: "通缉", patrol: 0.45, text: "你的脸出现在派出所的墙上。" },
    { max: 100, name: "全城搜", patrol: 0.30, text: "每条街都有人认得出你。你只能躲。" }
  ];

  /* ---------- 5. 体面分档 ---------- */
  D.decencyTiers = [
    { min: 80, name: "名门", favMul: 1.10, discount: 0.10, text: "走到哪儿，都有人替你开门。" },
    { min: 60, name: "有头有脸", favMul: 1.05, discount: 0.05, text: "体面人家的孩子，说话有人听。" },
    { min: 40, name: "体面", favMul: 1.02, discount: 0, text: "穿得干净，站在人堆里不出错。" },
    { min: 20, name: "一般", favMul: 1.00, discount: 0, text: "没人夸你，也没人说你。" },
    { min: 0, name: "不像话", favMul: 0.80, discount: 0, text: "有人在你背后摇头。" }
  ];

  /* ---------- 6. 文化认同档位 ---------- */
  D.cultureTiers = [
    { min: 90, name: "你的地盘", chatBonus: 2, shopDiscount: 0.12, helpChance: 0.5 },
    { min: 60, name: "混熟了", chatBonus: 1, shopDiscount: 0.10, helpChance: 0.3 },
    { min: 30, name: "脸熟", chatBonus: 1, shopDiscount: 0, helpChance: 0.1 },
    { min: 0, name: "外人", chatBonus: 0, shopDiscount: 0, helpChance: 0 }
  ];

  /* ---------- 7. 节日（文化日历） ----------
     节日已整体迁至 data_festival.js（14 个全虚构节日）。
     这里不再定义，避免两份数据打架。 */


  /* ---------- 8. 禁忌 ---------- */
  D.taboos = [
    {
      id: "dock_sink", loc: ["dock", "pier"], word: "沉",
      text: "你在码头上说了个「沉」字。旁边几个搬货的人同时停下手，看了你一眼。",
      fx: { fav: { sansao: -3, laozheng: -3 } }
    },
    {
      id: "lighthouse_quarrel", loc: ["lighthouse"], word: "吵",
      text: "灯塔下有人起了争执，你夹在中间。来放灯的人皱着眉往后退。",
      fx: { mood: { oldharbor: -5 } }
    },
    {
      id: "lamplight_whistle", loc: ["seawalk", "oldharbor"], word: "口哨",
      text: "你在归灯夜吹了声口哨。风停了一瞬，然后你听见很远的地方，有人也应了一声。",
      fx: { stat: { 压力: 10 }, heat: 3 }
    }
  ];

  /* ---------- 9. 势力博弈事件 ----------
     when: 触发条件（day 最小天 / heat 区间 / rep 门槛）
     choices: req 为条件，fx 为后果（rep/heat/power/mood/decency/money）
     —— 刻意做成"没有纯赚的选项"：帮一边，另一边就记你一笔。 */
  D.polityEvents = [
    {
      id: "pe_dock_share", faction: "beijing", rival: "street",
      when: { day: 8, chance: 0.5 },
      title: "码头的份子",
      text: "三嫂的人在码头收这个月的份子钱。一个卖鱼的老头凑不齐，蹲在船边上抽烟，烟灰掉进水里。",
      choices: [
        { t: "替他垫上（¥150）", req: { 钱: 150 },
          fx: { 钱: -150, rep: { street: 8, beijing: 1 }, mood: { oldharbor: 5 }, decency: 2 },
          r: "老头愣了半天，把烟掐了，说：「你这孩子，记着。」" },
        { t: "帮三嫂说话，让他下月补", req: { 嘴皮: 3 },
          fx: { rep: { beijing: 4, street: 2 }, mood: { oldharbor: -1 } },
          r: "三嫂看了你一眼：「行，看在你的面上。」老头没说话，走了。" },
        { t: "当作没看见", req: null,
          fx: { rep: { street: -2 } },
          r: "你走开了。身后的声音低下去，像什么都没发生过。" }
      ]
    },
    {
      id: "pe_police_raid", faction: "police", rival: "beijing",
      when: { day: 20, heat: { min: 20 }, chance: 0.45 },
      title: "突击检查",
      text: "警局今晚扫场子。陆警官的人在街口设了卡，一个个查身份证。你前两天在码头接的那几趟活，不知道有没有被人报上去。",
      choices: [
        { t: "配合检查，认罚一笔", req: null,
          fx: { heat: -10, 钱: -300, rep: { police: 6 } },
          r: "警察翻着本子看了你一会儿，最后开了一张单子：「罚三百，走吧。」你数钱的时候，他没有看你。" },
        { t: "绕后巷走", req: { 胆量: 3 },
          fx: { heat: 5, rep: { police: -3 } },
          r: "你贴着墙根绕过去，鞋底踩碎了一个玻璃瓶。没人追来。" },
        { t: "给领头的塞点钱", req: { 钱: 300 },
          fx: { 钱: -300, heat: -6, rep: { police: -4, beijing: 2 } },
          r: "那人把钱折好塞进内袋，挥手：「走。」" }
      ]
    },
    {
      id: "pe_school_search", faction: "campus", rival: null,
      when: { day: 30, chance: 0.4 },
      title: "查手机",
      text: "教导主任在走廊上拦人查手机。你手机里有些不该让学校看见的东西。",
      choices: [
        { t: "老老实实交出去", req: null,
          fx: { rep: { campus: 4 }, heat: -3, decency: 1 },
          r: "主任翻了翻，还给你：「下次别带到学校来。」" },
        { t: "提前删掉", req: { 脑子: 3 },
          fx: { rep: { campus: -1 } },
          r: "你手指在口袋里动了几下。轮到你了，屏幕干干净净。" },
        { t: "顶回去：学校没这个权力", req: { 胆量: 4 },
          fx: { rep: { campus: -8 }, rep2: { street: 3 }, heat: 2 },
          r: "主任的脸沉下去：「你再说一遍。」走廊上的人都看着你。" }
      ]
    },
    {
      id: "pe_cityhall_notice", faction: "cityhall", rival: "street",
      when: { day: 40, chance: 0.4 },
      title: "拆迁通知",
      text: "市政厅要在老市场贴拆迁通知。摊贩们围在公告栏前，谁都不说话。",
      choices: [
        { t: "帮摊贩想办法拖一拖", req: { 嘴皮: 4 },
          fx: { rep: { street: 10, cityhall: -5 }, mood: { oldmarket: 10 } },
          r: "你找出通知上的一个程序漏洞。办事的人皱着眉，说「要回去问问」。" },
        { t: "把消息卖给市政厅的人", req: null,
          fx: { 钱: 200, rep: { cityhall: 8, street: -12 }, decency: 1 },
          r: "钱是当场给的。你回头看了一眼公告栏，没敢走近。" },
        { t: "站远点看着", req: null,
          fx: { rep: { street: -3 } },
          r: "风吹得纸响。你站在那里，直到人散了。" }
      ]
    },
    {
      id: "pe_broker_deal", faction: "beijing", rival: "police",
      when: { day: 50, rep: { beijing: 20 }, chance: 0.45 },
      title: "一单跑腿",
      text: "白叔让人带话：有只箱子要在今晚从码头送到新都心，不许多问。",
      choices: [
        { t: "接下这单", req: { 胆量: 3 },
          fx: { 钱: 800, rep: { beijing: 8, police: -4 }, heat: 6 },
          r: "箱子比看上去重。你送到的时候，收货的人连看都没看你。" },
        { t: "问清楚里面是什么", req: { 嘴皮: 5 },
          fx: { rep: { beijing: 4 }, heat: 2 },
          r: "对方笑了一下：「问了，就得自己担着。」箱子还是交给了你。" },
        { t: "拒绝", req: null,
          fx: { rep: { beijing: -6 } },
          r: "带话的人点点头，转身就走。你知道，这事不会就这么过去。" }
      ]
    }
  ];

  /* ---------- 10. 三条主线路线的数值门槛 ---------- */
  D.orgRouteReq = {
    "卧底": { flag: "wd", req: { rep: { beijing: 50 }, fav: { yanjing: 60 }, heat: { max: 40 } },
      hint: "北境得先把你当自己人，眼镜得愿意把存根交给你，你还得干净得不像个卧底。" },
    "反抗": { flag: "ff", req: { 胆量: 5, rep: { street: 50 } },
      hint: "要么市井认你，要么警局认你；胆子得够大，敢把桌子掀了。" },
    "交易": { flag: "jy", req: { rep: { beijing: 30, cityhall: 30 }, 钱: 5000 },
      hint: "两边都得给你面子，手里还得有筹码。" }
  };

  /* ---------- 11. 物价与抽成（经济补完） ---------- */
  D.econRules = {
    // 区域物价系数已并入 D.polityDistrict[].priceMul
    // （来路不正的钱洗白渠道已取消：单币制下钱不分干净与否，代价体现在体面与通缉）
    // 势力抽成（按地点）
    cut: {
      dock: { faction: "beijing", rate: 0.25 },
      blackmarket: { faction: "beijing", rate: 0.25 },
      ring: { faction: "beijing", rate: 0.30 },
      casino: { faction: "beijing", rate: 0.30 },
      club: { faction: "beijing", rate: 0.20 }
    },
    // 通缉度响应：被盘查时的处理
    patrolFine: { min: 0.2, max: 0.4 }
  };

  /* ---------- 12. 给 districts 补政治字段（不覆盖原数据） ---------- */
  if (D.districts && D.polityDistrict) {
    for (var i = 0; i < D.districts.length; i++) {
      var d = D.districts[i], p = D.polityDistrict[d.id];
      if (p) {
        d.control = p.control;
        d.order = p.order;
        d.mood = p.mood;
        d.priceMul = p.priceMul;
      }
    }
  }

  /* ---------- 13. 补全穿搭风格的商业供给 ----------
     问题：甜美只有一条裙子、复古只有一块怀表，而风格判定要求"多数部位同风格"，
     于是这两种风格永远穿不出来——已写好的 54 条 NPC 穿搭台词全部作废。
     这里补齐关键部位，让六种风格都能真正上身。 */
  if (D.shop) {
    var extraWear = [
      // —— 甜美：外套 / 上装 / 鞋 / 配饰 ——
      { id: "sw_cardigan", loc: "mall", slot: "外套", name: "奶白针织开衫", price: 220, style: "甜美", warmth: 3, breath: 2, charm: 2, desc: "袖口有一圈细小的蕾丝，扣子是贝壳做的。" },
      { id: "sw_blouse", loc: "mall", slot: "上装", name: "碎花衬衫", price: 150, style: "甜美", warmth: 1, breath: 3, charm: 2, desc: "小碎花印得密，领口系一根细带。" },
      { id: "sw_shoes", loc: "mall", slot: "鞋", name: "圆头玛丽珍鞋", price: 180, style: "甜美", warmth: 2, breath: 2, charm: 1, desc: "鞋面有一道横带，扣子亮得像糖纸。" },
      { id: "sw_hairpin", loc: "snackstreet", slot: "配饰", name: "草莓发夹", price: 60, style: "甜美", warmth: 0, breath: 3, charm: 1, desc: "塑料的，掉了一颗水钻，但夹在头发上很显眼。" },
      // —— 复古：外套 / 上装 / 下装 / 鞋 ——
      { id: "vg_coat", loc: "stalls", slot: "外套", name: "格纹粗花呢外套", price: 280, style: "复古", warmth: 4, breath: 1, charm: 3, desc: "垫肩挺括，是她母亲那辈的款式。旧，但没走形。" },
      { id: "vg_turtleneck", loc: "stalls", slot: "上装", name: "高领羊毛衫", price: 160, style: "复古", warmth: 3, breath: 1, charm: 2, desc: "领口有点松，洗过很多次，软得像旧书页。" },
      { id: "vg_trousers", loc: "stalls", slot: "下装", name: "灯芯绒长裤", price: 190, style: "复古", warmth: 3, breath: 1, charm: 1, desc: "裤线笔直，坐下时会发出轻微的摩擦声。" },
      { id: "vg_oxford", loc: "stalls", slot: "鞋", name: "牛津皮鞋", price: 240, style: "复古", warmth: 3, breath: 1, charm: 2, desc: "鞋头有一道浅浅的折痕，擦得发亮。" },
      // —— 典当行的二手货（此前"买二手货"按钮是空泛购买，打开商店才有真货看） ——
      { id: "pn_watch", loc: "pawn", slot: "配饰", name: "旧怀表", price: 160, style: "复古", warmth: 0, breath: 2, charm: 2, desc: "表盘发黄，但走得还准。链条上刻着一行看不清的小字。" },
      { id: "pn_ring", loc: "pawn", slot: "配饰", name: "刻字铜戒", price: 110, style: "复古", warmth: 0, breath: 2, charm: 1, desc: "内圈刻着一个字母，像是被人用针一点一点划出来的。" }
    ];
    for (var wi = 0; wi < extraWear.length; wi++) D.shop.push(extraWear[wi]);
  }

  /* ---------- 14. 节日扩充：文化日历补全到 10 个 ---------- */
  if (D.festivals) {
    var moreFest = [
      {
        id: "qingming", name: "清明", day: 30, days: 1,
        text: "清明。海边有人烧纸，灰被风吹得很高。旧港区的老人说，今天该去看看那些没回来的人。",
        effects: { mood: { oldharbor: -5, coast: -8 } },
        taboo: "今天在别人家门口说笑，会被记恨。"
      },
      {
        id: "school_fair", name: "校庆", day: 50, days: 1,
        text: "校庆。操场上搭了台子，红榜贴了一整面墙。校方今天格外在意「看起来像不像样」。",
        effects: { mood: { campus: 12 } },
        fav: { headteacher: 3, chair: 3 }
      },
      {
        id: "duanwu", name: "端午", day: 60, days: 1,
        text: "端午。老市场到处是粽叶的味道，码头的人把艾草挂在船头。三嫂挨家送粽子，谁家都不落。",
        effects: { mood: { oldmarket: 12, oldharbor: 8 } },
        fav: { sansao: 5, laozheng: 3 }
      },
      {
        id: "zhongqiu", name: "中秋", day: 90, days: 1,
        text: "中秋。新都心的橱窗里摆着月饼礼盒，旧港区的人自己在院里支桌子。月亮很大，海面上铺出一条路。",
        effects: { mood: { newtown: 8, oldharbor: 6 } },
        fav: { zhou: 4, gudong: 4 }
      },
      {
        id: "dongzhi", name: "冬至", day: 120, days: 1,
        text: "冬至。天黑得早，家家户户都在煮东西。街上没什么人，风从海上来，带着咸味。",
        effects: { priceMul: { oldmarket: 0.9 } },
        fav: { shou_ta: 3, kelun: 3 }
      },
      {
        id: "chuxi", name: "除夕", day: 150, days: 2,
        text: "除夕。整座城都在响。有人放炮，有人哭，有人在这一天把欠了一年的账还清。",
        effects: { mood: { oldharbor: 10, oldmarket: 10, newtown: 6 } },
        taboo: "除夕上门讨债，是要结死仇的。"
      }
    ];
    for (var fi = 0; fi < moreFest.length; fi++) D.festivals.push(moreFest[fi]);
    D.festivals.sort(function (a, b) { return a.day - b.day; });
  }

  /* ---------- 15. 三条主线路线：可推进的中途节点 ----------
     原来的 orgRoutes 只有 steps 文案，没有门槛也没有推进。
     这里把每条路线拆成 3 环，用 when.flag = "route_<路线>" 串起来：
     玩家在「城里」页选定路线后，第一环进池；完成即置 route_<路线>_s1，下一环才进池。 */
  if (D.polityEvents) {
    var routeEv = [
      // ===== 卧底：混进去，从内部拆墙 =====
      {
        id: "route_wd_1", faction: "beijing", rival: null,
        when: { flag: "route_wd", day: 10 },
        title: "卧底 · 第一环「递话」",
        text: "白叔托人带话：听说你在打听你父母的事。对方没说要什么，只问你「敢不敢来码头一趟」。",
        choices: [
          { t: "去。空手去。", req: { 胆量: 3 },
            fx: { rep: { beijing: 12 }, heat: 4 },
            r: "你一个人走进码头办公室。白叔在算盘上敲了两下，抬头：「有点意思。」" },
          { t: "带上一份在网吧查到的账目复印件", req: { 脑子: 4 },
            fx: { rep: { beijing: 16 }, heat: 6, decency: -1 },
            r: "白叔看了两页，把纸推回来：「你比你爸会做事。可惜，也太像他。」" },
          { t: "托词推掉", req: null,
            fx: { rep: { beijing: -8 } },
            r: "你说了句「改天」。带话的人点点头，走的时候没回头。" }
        ]
      },
      {
        id: "route_wd_2", faction: "beijing", rival: "police",
        when: { flag: "route_wd_s1", day: 25 },
        title: "卧底 · 第二环「走货」",
        text: "三嫂递给你一副手套：「今晚这船，你去押。别问箱子里是什么，也别让警局的人看见。」",
        choices: [
          { t: "押。一个字不问", req: { 胆量: 4 },
            fx: { rep: { beijing: 15, street: 8 }, heat: 10, 钱: 600 },
            r: "船靠岸的时候，天正好要亮。三嫂拍了拍你的肩：「以后这条线，你算半个自己人。」" },
          { t: "押，但偷偷记下船号和箱数", req: { 脑子: 5 },
            fx: { rep: { beijing: 8, police: 10 }, heat: 6 },
            r: "你把船号写在一张烟盒纸上，塞进鞋底。这是你第一次手里同时握着两边的东西。" },
          { t: "拒绝上船", req: null,
            fx: { rep: { beijing: -12, street: -5 } },
            r: "三嫂把手套收回去，笑了笑：「行。那你今晚别在码头出现。」" }
        ]
      },
      {
        id: "route_wd_3", faction: "beijing", rival: null,
        when: { flag: "route_wd_s2", day: 40 },
        title: "卧底 · 第三环「存根」",
        text: "眼镜把一叠存根推过来，手在抖：「拿去吧。但你得答应我——我妹妹还在念书。」",
        choices: [
          { t: "保证他的安全，全部收下", req: { fav: { yanjing: 50 } },
            fx: { rep: { beijing: 10 }, heat: 8, decency: 2 },
            r: "你把存根塞进怀里。眼镜忽然笑了：「我早就知道会有这一天。」" },
          { t: "只拿一半，剩下让他自己留着", req: null,
            fx: { rep: { beijing: 4 }, heat: 3, decency: 3 },
            r: "眼镜愣住：「你……这是为什么？」你没答。有些东西留在他那儿，比在你手里安全。" },
          { t: "不问自取，拿完就走", req: { 胆量: 5 },
            fx: { rep: { beijing: 6 }, heat: 12, decency: -4 },
            r: "你走的时候，眼镜没有拦。但你听见他在身后把抽屉关得很响。" }
        ]
      },

      // ===== 反抗：一条条剪断他们的线 =====
      {
        id: "route_ff_1", faction: "street", rival: "beijing",
        when: { flag: "route_ff", day: 10 },
        title: "反抗 · 第一环「暗桩」",
        text: "阿贵的黑市暗桩就在老市场后巷。那里每晚过手的货，够北境养半个拳场。",
        choices: [
          { t: "直接端掉", req: { 体格: 3, 胆量: 3 },
            fx: { rep: { street: 12, beijing: -15 }, heat: 14, 钱: 200 },
            r: "货架倒了一地。你走的时候，阿贵站在巷口，脸在灯下白得吓人。" },
          { t: "只偷账本，不动货", req: { 手巧: 4 },
            fx: { rep: { street: 8, police: 6, beijing: -8 }, heat: 8 },
            r: "账本上有名字、有日期、有数。这比砸一百个货架都值钱。" },
          { t: "放话：这条巷子以后归市井管", req: { 嘴皮: 4 },
            fx: { rep: { street: 10, beijing: -6 }, heat: 5 },
            r: "第二天，巷口多了一张手写的纸。阿贵没撕，只是站在那儿看了很久。" }
        ]
      },
      {
        id: "route_ff_2", faction: "street", rival: "beijing",
        when: { flag: "route_ff_s1", day: 25 },
        title: "反抗 · 第二环「截货」",
        text: "你知道那艘船的靠岸时间。潮水、灯塔、巡逻的空档，全算好了。",
        choices: [
          { t: "割断缆绳，让船漂走", req: { 手巧: 4 },
            fx: { rep: { street: 10, beijing: -18 }, heat: 16 },
            r: "船在暗处慢慢转了个方向。天亮时，北境的人在海上找了一整天。" },
          { t: "把货换成石头", req: { 手巧: 5, 脑子: 4 },
            fx: { rep: { street: 14, beijing: -20 }, heat: 12, 钱: 0 },
            r: "箱子还是那些箱子，重量也差不多。开箱的人会明白，有人在跟他们玩。" },
          { t: "通知警局来查", req: { rep: { police: 20 } },
            fx: { rep: { police: 15, beijing: -14 }, heat: -4 },
            r: "警灯在码头上亮起来的时候，你站在很远的地方。有些仗，不必自己打。" }
        ]
      },
      {
        id: "route_ff_3", faction: "street", rival: "beijing",
        when: { flag: "route_ff_s2", day: 40 },
        title: "反抗 · 第三环「搅局」",
        text: "拳场的地下账房就在二楼。刀疤今晚不在，只有两个看场的在打瞌睡。",
        choices: [
          { t: "当场把账目念出来", req: { 胆量: 5, 嘴皮: 4 },
            fx: { rep: { street: 15, beijing: -22 }, heat: 20, decency: -3 },
            r: "楼下的人全听见了。有人笑，有人骂，有人悄悄退了出去。" },
          { t: "把账本交给陆警官", req: { rep: { police: 30 } },
            fx: { rep: { police: 20, beijing: -16 }, heat: -6, decency: 4 },
            r: "陆警官翻到第三页，抬头看你：「你知道这东西交上来，会死人的吧。」" },
          { t: "烧了它", req: null,
            fx: { rep: { street: 6, beijing: -10 }, heat: 10 },
            r: "火从账本边角烧起来。你看着那些名字一个个卷曲、发黑。有些账，烧掉比留着更狠。" }
        ]
      },

      // ===== 交易：用他们想要的，换你想要的 =====
      {
        id: "route_jy_1", faction: "cityhall", rival: "beijing",
        when: { flag: "route_jy", day: 10 },
        title: "交易 · 第一环「试探」",
        text: "周太太约你在酒店的茶座。她搅着茶，先开口：「你想要什么？别说你不知道。」",
        choices: [
          { t: "直说：我要我父母的消息", req: { 嘴皮: 3 },
            fx: { rep: { cityhall: 10 }, decency: 2 },
            r: "她放下茶匙：「消息有价。你付得起吗？」" },
          { t: "反问：你们想要什么", req: { 脑子: 4 },
            fx: { rep: { cityhall: 14 }, decency: 1 },
            r: "她笑了：「会问问题的人，通常活得久一点。」" },
          { t: "什么都不说，等她先开价", req: { 胆量: 3 },
            fx: { rep: { cityhall: 6 }, heat: 3 },
            r: "茶凉了。她终于开口：「你比我想的沉得住气。」" }
        ]
      },
      {
        id: "route_jy_2", faction: "beijing", rival: null,
        when: { flag: "route_jy_s1", day: 25 },
        title: "交易 · 第二环「信物」",
        text: "白叔要见那半块信物。他说，只看一眼。",
        choices: [
          { t: "给他看，但不撒手", req: { 胆量: 4 },
            fx: { rep: { beijing: 12 }, heat: 5 },
            r: "白叔的手停在半空，很久才收回去：「你爸当年也是这么拿着它。」" },
          { t: "交出信物换一个承诺", req: null,
            fx: { rep: { beijing: 18 }, heat: 3, 钱: 3000 },
            r: "白叔把信物收进内袋：「三个月内，我给你一个名字。」" },
          { t: "拿一块假的糊弄他", req: { 手巧: 5 },
            fx: { rep: { beijing: 6 }, heat: 10, decency: -2 },
            r: "他没看出破绽。但你走出门的时候，后背全是汗。" }
        ]
      },
      {
        id: "route_jy_3", faction: "beijing", rival: "police",
        when: { flag: "route_jy_s2", day: 40 },
        title: "交易 · 第三环「开价」",
        text: "K 先生的人终于坐在你对面。桌上没有茶，只有一部手机，屏幕亮着。",
        choices: [
          { t: "我要人。活着的。", req: { rep: { beijing: 40 } },
            fx: { rep: { beijing: 10 }, heat: 6, decency: 3 },
            r: "手机那头沉默了很久，然后是一个很轻的声音：「你确定他们还活着？」" },
          { t: "我要钱。一笔够我离开这座城的钱。", req: { rep: { beijing: 30 } },
            fx: { rep: { beijing: -5 }, heat: 4, 钱: 8000 },
            r: "钱第二天就到了。你数了三遍，一次比一次觉得冷。" },
          { t: "我要真相。全部的。", req: { 胆量: 6, decency: 40 },
            fx: { rep: { beijing: 5, cityhall: 8 }, heat: 12 },
            r: "对面的人合上手机：「真相是最贵的东西。你拿什么换？」" }
        ]
      }
    ];
    for (var ri = 0; ri < routeEv.length; ri++) D.polityEvents.push(routeEv[ri]);
  }

  /* ---------- 16. 势力博弈事件扩充（+11，总数 25） ---------- */
  if (D.polityEvents) {
    var moreEv = [
      {
        id: "pe_dock_strike", faction: "beijing", rival: "street",
        when: { day: 18, chance: 0.45 },
        title: "码头停了",
        text: "码头停了两天。三嫂的人不卸货，北境的人站在仓库门口。两边都没动手，但谁也没退。",
        choices: [
          { t: "站到三嫂那边", req: { rep: { street: 10 } },
            fx: { rep: { street: 14, beijing: -12 }, mood: { oldharbor: 8 }, heat: 6 },
            r: "你站在人堆里，没人问你为什么来。有些立场，站着就够了。" },
          { t: "去跟白叔谈，把两边都劝住", req: { 嘴皮: 5, rep: { beijing: 20 } },
            fx: { rep: { beijing: 8, street: 8 }, decency: 3, heat: 2 },
            r: "谈了三个钟头。最后货卸了，工钱也涨了。两边都说这不是你的功劳。" },
          { t: "趁机低价收一批货", req: { 钱: 500 },
            fx: { 钱: 400, rep: { beijing: 6, street: -8 }, heat: 4, decency: -2 },
            r: "你从侧门进去，用一半的价钱拿走两箱。出来的时候，没人拦你——但记住了你的脸。" }
        ]
      },
      {
        id: "pe_loan_shark", faction: "beijing", rival: null,
        when: { day: 22, chance: 0.4 },
        title: "借钱的同学",
        text: "同班的阿罗被放贷的堵在巷口。他借了三百，现在要还一千二。",
        choices: [
          { t: "替他还上（¥1200）", req: { 钱: 1200 },
            fx: { 钱: -1200, rep: { beijing: -6 }, decency: 4, opinion: 6 },
            r: "阿罗哭着说以后一定还。放贷的人收了钱，看了你一眼：「你倒是大方。」" },
          { t: "带人把放贷的堵回去", req: { 体格: 3, 胆量: 3 },
            fx: { rep: { beijing: -12, street: 8 }, heat: 10 },
            r: "巷子里的事没有目击者。第二天，放贷的那伙人换了一条街做生意。" },
          { t: "教阿罗去找陆警官", req: { rep: { police: 10 } },
            fx: { rep: { police: 8, beijing: -4 }, decency: 2 },
            r: "陆警官把笔录做完，说这案子不好办。但放贷的人当天就把借条烧了。" }
        ]
      },
      {
        id: "pe_bet_fixed", faction: "beijing", rival: null,
        when: { day: 26, heat: { min: 10 }, chance: 0.4 },
        title: "这一场，押谁",
        text: "拳场今晚有场大注。有人在你耳边说：「第八回合，会倒。」",
        choices: [
          { t: "押对方赢（¥300）", req: { 钱: 300 },
            fx: { 钱: 900, rep: { beijing: 8 }, heat: 4 },
            r: "第八回合，人真的倒了。你数钱的时候，手有点抖。" },
          { t: "把这事告诉拳手", req: { 胆量: 4 },
            fx: { rep: { beijing: -14, street: 10 }, heat: 8, decency: 3 },
            r: "拳手听完，把护齿吐在地上：「那我今晚就让他们看看，什么叫不倒。」" },
          { t: "不押，也不说", req: null,
            fx: {},
            r: "你站在人群后面看完了整场。倒下的那个人，后来再没在拳场出现过。" }
        ]
      },
      {
        id: "pe_informant", faction: "police", rival: "beijing",
        when: { day: 28, chance: 0.4 },
        title: "线人",
        text: "陆警官把车停在离学校两条街的地方。他没看你：「有些事，警局的人进不去。」",
        choices: [
          { t: "答应", req: { rep: { police: 20 } },
            fx: { rep: { police: 16, beijing: -10 }, heat: -5, 钱: 400 },
            r: "他给了你一个号码，说「只在真有东西的时候打」。号码没有存进手机。" },
          { t: "问清楚要冒多大风险", req: { 嘴皮: 4 },
            fx: { rep: { police: 8 }, heat: -2 },
            r: "他沉默了很久：「最坏的情况，我保不了你。」你点了头，也可能没有。" },
          { t: "拒绝", req: null,
            fx: { rep: { police: -6 } },
            r: "他发动车子，临走前说：「想清楚了随时找我。别等出事。」" }
        ]
      },
      {
        id: "pe_lost_file", faction: "police", rival: "cityhall",
        when: { day: 34, chance: 0.35 },
        title: "少了一页",
        text: "陆警官把一份卷宗摊在你面前。你父母那页，被人撕走了。",
        choices: [
          { t: "帮他查是谁动的", req: { 脑子: 5 },
            fx: { rep: { police: 14, cityhall: -8 }, heat: 4 },
            r: "借阅记录上有一个名字，签得很潦草。陆警官看着那个名字，脸色变了。" },
          { t: "把这事捅到市政厅", req: { rep: { cityhall: 20 } },
            fx: { rep: { cityhall: 6, police: -10 }, heat: 6, decency: 2 },
            r: "市政厅受理了。三天后，卷宗「找到了」，但内容已经不是原来那份。" },
          { t: "自己留着这个发现", req: null,
            fx: { heat: 2, rep: { police: 4 } },
            r: "你记住了那个名字。有些东西，先放在心里比较安全。" }
        ]
      },
      {
        id: "pe_drunk_cop", faction: "police", rival: "street",
        when: { day: 38, chance: 0.35 },
        title: "夜市里的警服",
        text: "一个喝醉的警察在夜市掀了摊子。摊主不敢吭声，围观的人越站越多。",
        choices: [
          { t: "上去劝", req: { 嘴皮: 4 },
            fx: { rep: { street: 10, police: 4 }, mood: { oldmarket: 8 }, decency: 2 },
            r: "你把他的手按住，低声说了几句。他愣了愣，忽然蹲下去哭了。" },
          { t: "拍下来，交给警局", req: { 脑子: 3 },
            fx: { rep: { police: 10, street: 4 }, heat: 5 },
            r: "第二天，那个警察被停职了。夜市的人说，总算有人做了件对的事。" },
          { t: "拉摊主躲开", req: null,
            fx: { rep: { street: 5 } },
            r: "你把人拉到巷子里。摊子还在那儿，碎了满地。" }
        ]
      },
      {
        id: "pe_bribe_offer", faction: "cityhall", rival: "street",
        when: { day: 44, decency: 35, chance: 0.35 },
        title: "听证会",
        text: "有人塞给你一个信封：「明天听证会，你就说老市场那边住着舒服，别拆。」",
        choices: [
          { t: "收下，照说", req: null,
            fx: { 钱: 1500, rep: { cityhall: 10, street: -6 }, decency: -3 },
            r: "你在会上说了三分钟。稿子是别人写的，念起来很顺。" },
          { t: "把钱退回去，说真话", req: { 胆量: 4 },
            fx: { rep: { cityhall: -8, street: 12 }, decency: 5, opinion: 8 },
            r: "你说完，底下有人鼓掌，也有人记下了你的脸。" },
          { t: "收下钱，但在会上反着说", req: { 嘴皮: 5 },
            fx: { 钱: 1500, rep: { cityhall: -14, street: 16 }, heat: 8, decency: -1 },
            r: "会场安静了三秒。散会时，有人在门口等你。" }
        ]
      },
      {
        id: "pe_contest_quota", faction: "campus", rival: null,
        when: { day: 32, chance: 0.4 },
        title: "只有一个名额",
        text: "竞赛名额只有一个。另一个候选人是年级第一，他父亲是校董。",
        choices: [
          { t: "靠成绩硬争", req: { 脑子: 6 },
            fx: { rep: { campus: 14 }, decency: 4 },
            r: "你把模拟卷拍在桌上。教导主任看了很久，说：「按分数，是你。」" },
          { t: "让给他，换一个条件", req: { 嘴皮: 4 },
            fx: { rep: { campus: 6 }, decency: 1, 钱: 500 },
            r: "他父亲给了你一笔「补偿」。你收下了，也记住了这笔钱的重量。" },
          { t: "放弃", req: null,
            fx: { rep: { campus: -4 } },
            r: "名单公布那天，你没有去看。" }
        ]
      },
      {
        id: "pe_teacher_pressure", faction: "campus", rival: "cityhall",
        when: { day: 36, chance: 0.35 },
        title: "老师要你帮个忙",
        text: "秦老师把你叫到办公室，关上门：「班里有份材料，需要家长签字。你能不能……」",
        choices: [
          { t: "帮她把字签了", req: { 手巧: 4 },
            fx: { rep: { campus: 10 }, heat: 4, decency: -2 },
            r: "你把字签得很像。她看着那张纸，说了句「谢谢你」，声音很轻。" },
          { t: "问清楚这份材料是做什么的", req: { 脑子: 4 },
            fx: { rep: { campus: 6 }, heat: 2 },
            r: "她说了实话。你听完，还是签了——但你知道自己在签什么。" },
          { t: "拒绝", req: null,
            fx: { rep: { campus: -8 } },
            r: "她的脸白了一下，然后说「没关系」。从那以后，你的作业被扣得很细。" }
        ]
      },
      {
        id: "pe_market_fight", faction: "street", rival: null,
        when: { day: 24, chance: 0.4 },
        title: "两个摊子",
        text: "老市场两个摊主为了半米宽的位置打起来。一个是三嫂的远亲，一个刚来半年。",
        choices: [
          { t: "帮三嫂的远亲", req: null,
            fx: { rep: { street: 6 }, mood: { oldmarket: -4 } },
            r: "位置保住了。那个新来的摊主蹲在路边收东西，没抬头。" },
          { t: "帮新来的那个", req: { 胆量: 3 },
            fx: { rep: { street: -6 }, mood: { oldmarket: 6 }, decency: 3 },
            r: "三嫂的人没说什么。但第二天，你买鱼的时候没人给你抹零。" },
          { t: "把两个人拉开，重新量位置", req: { 嘴皮: 4 },
            fx: { rep: { street: 8 }, mood: { oldmarket: 8 }, decency: 2 },
            r: "你拿卷尺量了一遍，一人让了五公分。两边都不服气，但都收了手。" }
        ]
      },
      {
        id: "pe_rumor", faction: "street", rival: "cityhall",
        when: { day: 42, chance: 0.4 },
        title: "有人在传",
        text: "菜市场有人压着嗓子说：那年出事的那家人，孩子还在这城里。",
        choices: [
          { t: "当没听见", req: null,
            fx: { heat: 3 },
            r: "你买了半斤菜，走的时候听见身后有人补了一句：「就在这儿上学呢。」" },
          { t: "顺着话问下去", req: { 嘴皮: 4 },
            fx: { heat: 8, rep: { street: 4 }, culture: { oldmarket: 5 } },
            r: "说话的人看了你半天，忽然压低声音：「你问这个做什么？」" },
          { t: "当众把话头岔开", req: { 魅力: 4 },
            fx: { heat: -4, opinion: 4, decency: 2 },
            r: "你笑着说了句别的，把整摊人都逗乐了。话题就这么散了。" }
        ]
      }
    ];
    for (var ei = 0; ei < moreEv.length; ei++) D.polityEvents.push(moreEv[ei]);
  }

  console.log("[暗潮] 政治文化层已加载：" + Object.keys(D.factions).length + " 势力 / " +
    Object.keys(D.polityDistrict).length + " 区域 / " + D.polityEvents.length + " 势力事件 / " +
    (D.festivals || []).length + " 节日（data_festival.js）");
})();
