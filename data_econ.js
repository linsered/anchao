/* ============================================================
   《暗潮》经济体系层  data_econ.js
   世界观货币「湾币」双轨制 + NPC 收支账本 + 要钱差分
   ------------------------------------------------------------
   设计原则（回应"经济体系不合理"）：
   1. 每个能要钱的 NPC 都是"过日子的人"，不是提款机。
      月收入严格贴合身份：贵妇 2.8 万、拳场老板 2.2 万、刑警死工资 7 千、
      码头工 4 千、教师 6.5 千、学生零花 4 百、守塔人津贴 1.2 千……
      有人领月薪（警察、老师、码头工），有人收入不稳定（打手、舞者、掮客，靠 variance 浮动）。
   2. 钱按「月」结算：月收入 - 月开销 = 月结余。**能匀给主角的，只是月结余的一小部分**
      （慷慨系数 0.45 - 吝啬度/250，约结余的 10%~40%），不是把整个结余都掏出来。
      所以：
        · 月赚 4000、开销 3500、结余 500 的普通人，一个月最多匀你一百来块；
        · 富不等于给得多——周太太有钱但要体面、要回报；
        · 穷不等于给不出——孙栀把最后几十块掏给你，那是她全部的余量；
        · 收入高不等于现金多——克瑞斯的钱要周转，白月夜的钱来路不明、随时要跑。
   3. 每月给主角的钱有三重上限：月结余人情额、每周额度、身上现金。
      用完了就只能等下周/下月——并且有"拒绝"的差分，不是静默失败。
   4. 说话口吻按人分：同一个动作，24 个人有 24 种说法。
   ============================================================ */
(function () {
  var D = window.DATA = window.DATA || {};

  /* ---------- 1. 货币世界观 ---------- */
  /* 唯一法定货币：湾币。单币制——不再分白钱/来路不正的钱。
     灰色行当的收入也是湾币，代价不体现在"钱干不干净"，而体现在
     体面（decency）与通缉（heat）上：钱能花，人会被记住。 */
  D.currency = {
    name: "湾币",
    symbol: "¥",
    desc: "港城通行湾币。北岸来的、南岸来的，到了这儿都得换成湾币才能过手。钱只有一种，人分很多种。",
    bankNote: "湾币能存银行，但存钱要登记来路。",
    bills: [
      { v: 1, t: "一元的硬币，被无数双手磨得发亮" },
      { v: 10, t: "十元纸钞，边角卷了" },
      { v: 50, t: "五十元，便利店最常找的开面" },
      { v: 100, t: "百元大钞，够在食堂吃半个月" },
      { v: 500, t: "五百元，攥在手里有点重" },
      { v: 1000, t: "千元钞，寻常人家一个月见不着几张" }
    ]
  };

  /* ---------- 2. NPC 收支账本 ----------
     income:  { amount, cycle:'week'|'month', from }  —— 收入（week 会换算成月）
     expenseMonthly: 月开销（房租/饭/烟/还债/体面）
     lifeRatio: 没写 expenseMonthly 时，按收入比例推算生活成本
     cashCap: 身上现金上限（不是所有钱都在兜里）
     give: [下沿, 上沿]  —— 一次给人的"手面"参考（会被月结余二次约束）
     stingy: 吝啬度 0~100  —— 越高越难松手（不是坏，是观念）
     allow:  愿意谈钱的最低好感
     variance: 收入波动百分比（0~40）
     nature: 一句话说清这人的钱从哪来、为什么给/不给 */
  D.npcWallet = {
    kerui: {
      income: { amount: 16000, cycle: "month", from: "几笔不方便见光的生意抽成" },
      expenseMonthly: 12000, lifeRatio: 0.55, cashCap: 9000,
      give: [120, 220], stingy: 82, allow: 60, variance: 25,
      nature: "现金多，但每一分都要算回报。",
      why: "他不做亏本买卖——给你钱，是把你算进了他的账里。",
      note: "他的抽屉里常年压着几叠现金，边上用橡皮筋分好类。"
    },
    zhou: {
      income: { amount: 28000, cycle: "month", from: "丈夫那边的家用与她自己名下的小铺租金" },
      expenseMonthly: 22000, lifeRatio: 0.62, cashCap: 12000,
      give: [300, 600], stingy: 55, allow: 60, variance: 10,
      nature: "体面人家的钱，出手讲究「不难看」。",
      why: "她给得爽快，却总要你用别的方式还——人情，比钱贵。",
      note: "她的钱包从不装零钱。"
    },
    moer: {
      income: { amount: 5000, cycle: "month", from: "帮人「平事」的辛苦钱，常常被拖账" },
      expenseMonthly: 3800, lifeRatio: 0.8, cashCap: 1400,
      give: [80, 150], stingy: 40, allow: 40, variance: 45,
      nature: "打手的钱，来得急、去得快。",
      why: "他钱不多，但你开口，他多半就翻口袋——兄弟之间的算法不一样。",
      note: "他兜里的钱总是皱的，还带着烟味。"
    },
    lu: {
      income: { amount: 7000, cycle: "month", from: "刑警的死工资" },
      expenseMonthly: 5500, lifeRatio: 0.6, cashCap: 2600,
      give: [40, 80], stingy: 90, allow: 60, variance: 5,
      nature: "公家的钱，账目清楚，动一分都得有个说法。",
      why: "他掏钱时总是别扭——不是舍不得，是怕你觉得他在可怜你。",
      note: "他每个月要寄一笔钱给乡下的母亲。"
    },
    kelun: {
      income: { amount: 8000, cycle: "month", from: "警队工资，外加一点见不得光的「线人费」" },
      expenseMonthly: 6000, lifeRatio: 0.7, cashCap: 3200,
      give: [60, 140], stingy: 75, allow: 40, variance: 30,
      nature: "钱都锁在抽屉里，像他这个人。",
      why: "他给钱要问用途——不是不信你，是他习惯先想最坏的结果。",
      note: "他有记账的习惯，连买烟都写。"
    },
    sunzhi: {
      income: { amount: 400, cycle: "month", from: "家里给的零花钱，攒得很慢" },
      expenseMonthly: 280, lifeRatio: 0.9, cashCap: 400,
      give: [20, 40], stingy: 20, allow: 40, variance: 10,
      nature: "同班同学，钱包里最多也就几张零钞。",
      why: "她把口袋里最后一点都掏给你，还怕你不要——这才是最沉的那份钱。",
      note: "她的钱都夹在课本里，一张一张压平。"
    },
    luowei: {
      income: { amount: 1800, cycle: "month", from: "家里条件不错，零花钱宽裕" },
      expenseMonthly: 1400, lifeRatio: 0.85, cashCap: 3000,
      give: [30, 60], stingy: 45, allow: 20, variance: 35,
      nature: "手头松，但要面子，给钱也带着点显摆。",
      why: "他给得大方，眼睛却在看你收没收——他要的是那句「你够意思」。",
      note: "他总在月底喊穷，因为月初已经花完了。"
    },
    gudong: {
      income: { amount: 6000, cycle: "month", from: "修车铺的手艺钱，有一单没一单" },
      expenseMonthly: 3800, lifeRatio: 0.75, cashCap: 2200,
      give: [150, 350], stingy: 15, allow: 0, variance: 40,
      nature: "青梅竹马，钱在他那儿从来不是问题。",
      why: "你还没开口他就把钱塞过来了——从小到大都是这样，他甚至会嫌给少了。",
      note: "他抽屉里有个铁盒，写着「给你存着」。"
    },
    baiyeyue: {
      income: { amount: 24000, cycle: "month", from: "来路不明的进项，他不说，你也不问" },
      expenseMonthly: 20000, lifeRatio: 0.6, cashCap: 15000,
      give: [200, 450], stingy: 70, allow: 60, variance: 35,
      nature: "钱对他来说只是数字，但数字背后有代价。",
      why: "他把钱推过来时笑得很轻——可你知道，他给的从来不只是钱。",
      note: "他从不数钱，也从不找零。"
    },
    xiaodie: {
      income: { amount: 6000, cycle: "month", from: "夜总会的小费与舞资，还要还债" },
      expenseMonthly: 5200, lifeRatio: 0.9, cashCap: 900,
      give: [50, 100], stingy: 35, allow: 40, variance: 40,
      nature: "钱要还债，剩下的才是自己的。",
      why: "她一边数着钱一边叹气，还是塞了一叠给你——「拿着吧，我还能挣。」",
      note: "她钱包里夹着一张还款单。"
    },
    laozheng: {
      income: { amount: 4000, cycle: "month", from: "码头工人的力气钱" },
      expenseMonthly: 3300, lifeRatio: 0.8, cashCap: 1500,
      give: [30, 70], stingy: 60, allow: 20, variance: 30,
      nature: "码头工人的钱，一分一厘都是汗。",
      why: "他把钱折了又折塞进你手里，粗糙的手掌磨得你手心疼。",
      note: "他腰上挂着一个旧皮夹，磨得发亮。"
    },
    shou_ta: {
      income: { amount: 1200, cycle: "month", from: "灯塔看守的微薄津贴" },
      expenseMonthly: 950, lifeRatio: 0.95, cashCap: 400,
      give: [20, 40], stingy: 50, allow: 20, variance: 5,
      nature: "孤身老人，钱少，心事多。",
      why: "他摸出皱巴巴的零钱，说「买两个包子，别饿着」——像在对很多年前的谁说话。",
      note: "他把钱放在一个铁皮饼干盒里。"
    },
    // —— 深城九人：有钱的、没钱的、给不了的，各有各的道理 ——
    baishu: {
      income: { amount: 9000, cycle: "month", from: "替北境管账，抽水很薄，但稳" },
      expenseMonthly: 5800, lifeRatio: 0.55, cashCap: 4200,
      give: [100, 200], stingy: 78, allow: 60, variance: 8,
      nature: "账是别人的，命是自己的。他给人钱像在做一笔平衡账。",
      why: "他递钱的手法像递一张收据——给你可以，但账上会多一行字。",
      note: "他的钱分三层：明账、暗账、和谁也不知道的第三本。"
    },
    sansao: {
      income: { amount: 4200, cycle: "month", from: "码头小摊的流水，摊上还养着一个儿子" },
      expenseMonthly: 3600, lifeRatio: 0.85, cashCap: 1100,
      give: [40, 80], stingy: 42, allow: 40, variance: 30,
      nature: "摊贩的钱是一分一分刨出来的，给出去要少卖几十碗。",
      why: "她给钱时手在围裙上蹭了蹭，好像是怕把油污沾给你。",
      note: "她的钱罐子藏在米缸里。"
    },
    fengwu: {
      income: { amount: 12000, cycle: "month", from: "替人「看场子」的份子钱" },
      expenseMonthly: 9000, lifeRatio: 0.75, cashCap: 3600,
      give: [150, 280], stingy: 62, allow: 50, variance: 40,
      nature: "打手头子的钱一半是面子，一半是给人看的。",
      why: "他给钱要当着人给——他要的不是你谢他，是别人看见你谢他。",
      note: "他从不带钱包，钱都在手下的兜里。"
    },
    yanjing: {
      income: { amount: 5000, cycle: "month", from: "网吧的机位费和一点「消息费」" },
      expenseMonthly: 3600, lifeRatio: 0.7, cashCap: 1600,
      give: [50, 110], stingy: 68, allow: 50, variance: 35,
      nature: "情报贩子，钱少事多，什么都得算清。",
      why: "他给你钱之前会先问一句：「这事，值多少？」",
      note: "他的收银台下面压着一沓便签，写满了别人的名字。"
    },
    agui: {
      income: { amount: 7000, cycle: "month", from: "跑单的差价，风险高，跑不掉就得填" },
      expenseMonthly: 5800, lifeRatio: 0.8, cashCap: 2400,
      give: [60, 120], stingy: 55, allow: 40, variance: 50,
      nature: "掮客的钱是垫出来的，收不回来就得自己扛。",
      why: "他一边给你钱一边东张西望——给钱这件事，他自己都觉得心虚。",
      note: "他身上永远有现金，也永远有欠条。"
    },
    daoba: {
      income: { amount: 22000, cycle: "month", from: "拳场的抽水，好月份和坏月份差一半" },
      expenseMonthly: 16000, lifeRatio: 0.7, cashCap: 6000,
      give: [250, 450], stingy: 66, allow: 60, variance: 45,
      nature: "拳场老板，钱厚，但场子里每天都有窟窿要补。",
      why: "他给钱带着笑意，像在看一场已经下注的比赛。",
      note: "他不收零钱，也不给人零钱。"
    },
    linyi: {
      income: { amount: 15000, cycle: "month", from: "场子的抽成和姑娘们的份钱，扣掉打点的剩不下多少" },
      expenseMonthly: 11500, lifeRatio: 0.75, cashCap: 3200,
      give: [150, 320], stingy: 58, allow: 50, variance: 30,
      nature: "妈妈桑的钱看着多，其实都是在人情里转。",
      why: "她给钱的时候在算别的事——这笔钱换来的，是你以后别给她惹事。",
      note: "她给钱从不给整，永远带着零头。"
    },
    fanglaoban: {
      income: { amount: 9000, cycle: "month", from: "典当行的死当差价，一个月总有几笔烂账" },
      expenseMonthly: 5500, lifeRatio: 0.65, cashCap: 5200,
      give: [80, 170], stingy: 84, allow: 60, variance: 40,
      nature: "当铺老板，最懂一件东西值多少，最不轻易给。",
      why: "他看你的眼神，和看你押在柜台上那件东西一样——先估个价。",
      note: "他只信现钱，不信人。"
    },
    xuyisheng: {
      income: { amount: 7000, cycle: "month", from: "地下诊所的诊金，多数是欠着的" },
      expenseMonthly: 4800, lifeRatio: 0.8, cashCap: 1800,
      give: [80, 170], stingy: 64, allow: 40, variance: 45,
      nature: "地下医生的账本上，一半是钱，一半是命。",
      why: "他给钱时会问一句：「你身上没伤吧？」——像是把钱和命放在同一边。",
      note: "他的抽屉里锁着别人的病历，也锁着自己的。"
    },
    fixer: {
      income: { amount: 10000, cycle: "month", from: "「办事」的跑腿费和收来的好处" },
      expenseMonthly: 7000, lifeRatio: 0.6, cashCap: 4000,
      give: [120, 220], stingy: 70, allow: 50, variance: 40,
      nature: "老康的每一笔钱，都要换回点什么。",
      why: "他掏钱之前会先笑一下，那笑里写着「你欠我的」。",
      note: "他把钱分装在好几个口袋里。"
    },
    headteacher: {
      income: { amount: 6500, cycle: "month", from: "教师的死工资，奖金看升学率" },
      expenseMonthly: 5200, lifeRatio: 0.7, cashCap: 1800,
      give: [40, 80], stingy: 80, allow: 60, variance: 5,
      nature: "秦老师的钱要养家，也要维持一个老师的体面。",
      why: "她给钱的时候在叹气——她大概在想自己的孩子。",
      note: "她的包里有一个贴着名字的饭盒。"
    },
    coach: {
      income: { amount: 4500, cycle: "month", from: "体育代课和带私教的辛苦钱" },
      expenseMonthly: 3800, lifeRatio: 0.8, cashCap: 1500,
      give: [40, 80], stingy: 55, allow: 40, variance: 25,
      nature: "郝教练的钱一半买了护具，一半请了学生吃饭。",
      why: "他给钱时先骂你两句，再塞过来——他觉得骂了才算给得体面。",
      note: "他的钱包里有张旧合照。"
    }
  };

  /* ---------- 3. 要钱差分：按「情况 × 好感」分池 ----------
     占位符：{npc} {ta} {he} {why} {note} */
  D.askMoneyLines = {
    // ① 好感够、真的给了
    give: {
      20: [
        "（{npc}犹豫了一下，还是掏出几张。）「就这些。省着点。」",
        "（{npc}看了看你，又看了看天。）「……拿去吧，别说是我给的。」"
      ],
      40: [
        "（{npc}叹了口气，把钱塞进你手心。）「我这儿也不宽裕。缺了再说。」",
        "（{npc}没多问，数了数钱。）「先拿着。以后还我，或者不还，都行。」"
      ],
      60: [
        "（{npc}直接把钱递过来，没有一句多余的话。）「够不够？不够再拿。」",
        "（{npc}把钱拍在你手里。）「跟我还客气什么。」{ta}顿了顿，「有事就来找我。」"
      ],
      80: [
        "（{npc}听你说完，只说了两个字。）「拿去。」{ta}把一整叠都塞给你，「我的就是你的。」",
        "（{npc}笑了。「早该跟我说。」{ta}数都没数，「这种话以后别憋着。」"
      ]
    },
    // ② 好感差得远：不是钱的问题
    cold: {
      20: ["（{npc}皱了下眉。）「不是不肯……只是我们还没熟到能开口的地步。」",
           "（{npc}摇了摇头）「你先自己扛扛看。真过不去，再找我。」"],
      60: ["（{npc}沉默了一会儿，把话岔开了。）「……你最近，是不是遇上什么事了？」"]
    },
    // ③ 这周已经开过口了（周额度用完）
    refuse: {
      0: [
        "（{npc}没接话，手在口袋里停了一下。）「这个星期……不行。」",
        "（{npc}摇了摇头。）「上次才给过你。钱不是这么花的。」"
      ],
      20: [
        "（{npc}把手从口袋里抽出来。）「这周已经给过你了。下周吧。」",
        "（{npc}笑了一下，笑得有点为难。）「你这是把我当取款机了？」"
      ],
      60: [
        "（{npc}看着你，眼神没变。）「这周我先留着。下周要，再跟我说。」",
        "（{npc}把钱袋按回口袋里。）「我不是不肯给你。是这周我自己也紧。」"
      ]
    },
    // ④ 这个月的份用完了（月额度用完 / 自己也见底）
    refuseMonth: {
      0: [
        "（{npc}别过脸去。）「我这个月，实在没有了。」",
        "（{npc}沉默很久才开口。）「你以为我有多少？」"
      ],
      20: [
        "（{npc}把口袋翻给你看。）「真没了。这个月的都用完了。」",
        "（{npc}叹了口气。）「我也有我自己的日子要过。下个月吧。」"
      ],
      60: [
        "（{npc}把钱袋倒过来给你看，只剩下几张零钞。）「不是藏你。是真到底了。」",
        "（{npc}摇了摇头，却把最后几十块塞给你。）「这个月只能到这儿了。下个月，我留着。」"
      ]
    },
    // ⑤ 每个人开口/谈钱的专属口吻（会拼在上面几句话之前）
    flavor: {
      kerui: "（他没有立刻掏钱，先看着你。）「开口了？行。你记住，我这儿没有白拿的东西。」",
      zhou: "（她拢了拢包，动作很慢。）「钱不是问题。只是——你要想清楚，收了谁的钱，就是站了谁那边。」",
      moer: "（他一把把口袋掏空。）「拿去！哥们儿之间说这个干嘛。你缺多少？」",
      lu: "（他侧过脸，声音压低。）「别在这儿说。」{ta}把钱折好塞给你，「……以后别乱花。」",
      kelun: "（他盯着你看了三秒。）「为什么缺钱？说实话。」— 听完，他才把钱拿出来。",
      sunzhi: "（她慌忙翻书包，脸都红了。）「我……我只有这么多，你先拿着好不好？」",
      luowei: "（他挑了挑眉。）「哟，你也会开口啊。」随手抽出几张，「别用那种眼神看我，接了就没事。」",
      gudong: "（他头都没抬，直接从围裙口袋里抓了一把钱。）「早说啊。你跟我还客气。」",
      baiyeyue: "（他笑得温柔，指尖却凉。）「钱我给你。但你要记得——欠我的，可不只是钱。」",
      xiaodie: "（她数出几张，又添了一张。）「拿着。我今晚多跳一支就回来了。」",
      laozheng: "（他先啐了一口，再掏钱。）「又是钱。」还是塞过来了，「读书要紧，别学我。」",
      shou_ta: "（他颤着手从铁盒里摸钱。）「拿去吧。反正我一个人，花不了几个。」",
      baishu: "（他先翻账本，再翻抽屉。）「钱有。但你得让我记一笔。」",
      sansao: "（她在围裙上擦了擦手才接你的话。）「钱不多……你可别嫌少。」",
      fengwu: "（他抬手，身边的小弟就把钱递过来。）「拿去花。别问哪来的。」",
      yanjing: "（他推了推眼镜。）「钱可以。拿什么换？」",
      agui: "（他一边摸口袋一边看门口。）「快说多少。这儿不能久留。」",
      daoba: "（他靠在椅背上笑。）「你倒是敢开口。」指节敲了敲桌面，「记着，拳场的钱烫手。」",
      linyi: "（她摇着扇子。）「小妹妹，钱是要还的——不是还给我，是还给命。」",
      fanglaoban: "（他从抽屉里拈出几张，像在估价。）「先说说，你拿什么押。」",
      xuyisheng: "（他把器械放下，先看你一眼。）「先伸手，我看看脉。」— 然后才谈钱。",
      fixer: "（老康笑了，笑得很慢。）「钱我这儿有。事，你打算怎么办？」",
      headteacher: "（她的手指在桌面上顿了顿。）「……你家里，出事了？」",
      coach: "（他骂了一句粗话，还是从护具包里翻出钱。）「拿去！别耽误训练。」"
    },
    // ⑥ 不同"拒绝情境"的专属口吻（可选，没有就用通用池）
    flavorByKind: {
      gudong: {
        cooldown_week: "（他挠了挠头。）「这周真没了。你等等，我接两个单子就有。」",
        cooldown_month: "（他有点急。）「我这个月的工钱都填进去了。你怎么不早说？」"
      },
      lu: {
        cooldown_month: "（他沉默了一会儿，把钱袋收回去。）「我这个月寄回家的还没寄。」",
        cold: "（他把帽子往下压了压。）「这种事，我们之间还不到。」"
      },
      kerui: {
        cooldown_month: "（他合上抽屉。）「这个月的额度用完了。下个月，我给你留一笔。」",
        cooldown_week: "（他把橡皮筋重新套上那叠钱。）「这周不行。你别让我难做。」"
      },
      zhou: {
        refuseMonth: "（她把包合上。）「这个月我那边也不好过。钱的事，别急。」",
        cooldown_week: "（她笑了一下。）「一次一次地要，可就不好看了。」",
        cold: "（她没接你的话，只把杯子推近了一点。）「先把茶喝了。」"
      },
      baiyeyue: {
        refuseMonth: "（他笑着摇头。）「我这个月的数，已经有人替我算好了。下个月吧。」",
        cooldown_week: "（他弹了下你面前的杯沿。）「急什么。我这条命都是按周结的。」",
        cold: "（他把烟按灭。）「开口之前，先想想你能拿什么换。」"
      },
      sunzhi: {
        refuseMonth: "（她把书包翻了个底朝天，声音很小。）「真的……没有了。对不起。」",
        cooldown_week: "（她有点慌。）「我、我上周刚给过你……是不是我记错了？」",
        cold: "（她怔了一下，低下头。）「我们……好像还没那么熟。」"
      },
      xiaodie: {
        refuseMonth: "（她咬着嘴唇算了算。）「这个月的债还差一点。下个月，我先留给你。」",
        cooldown_week: "（她把手按在钱包上，笑得很勉强。）「不是不给你。我明天要交房租。」"
      },
      moer: {
        refuseMonth: "（他把口袋翻出来给你看，空的。）「真没了，兄弟。这个月我连烟都省着抽。」",
        cooldown_week: "（他拍了拍空口袋。）「刚给过你。你当我是印钞的？」"
      },
      kelun: {
        cooldown_month: "（他把抽屉关上，锁好。）「这个月的线人费，我自己也要活。」",
        cold: "（他盯着你。）「先告诉我，你要这笔钱干什么。」"
      },
      baishu: {
        cooldown_month: "（他翻着账本，头也不抬。）「你这一笔，记到已支里了。下个月再说。」",
        cooldown_week: "（他在纸上划了一道。）「账要平。这周不能再支了。」"
      },
      sansao: {
        refuseMonth: "（她搓着手，声音发抖。）「孩子下个月的学费还没凑上……」",
        cooldown_week: "（她把钱罐往米缸里推了推。）「等这船卸完，我再看能不能匀出点。」"
      },
      fengwu: {
        cooldown_week: "（他手一挥，让小弟退下。）「这周给过了。你当我这条街是开善堂的？」",
        cooldown_month: "（他的笑凉下来。）「次数太密了。兄弟之间也讲个规矩。」"
      },
      daoba: {
        cooldown_month: "（他把账本拍在桌上。）「这个月的窟窿还没补上。下个月再说。」",
        cooldown_week: "（他吐了口烟。）「你倒是来得勤。场子也要留本钱。」"
      },
      fanglaoban: {
        refuseMonth: "（他放下放大镜。）「这个月我不往外借了。要钱，拿东西来押。」",
        cooldown_week: "（他摇头。）「刚给过。典当行也只开门收东西，不开门送钱。」"
      },
      linyi: {
        cooldown_week: "（她笑着摇头。）「小妹妹，钱不是这么用的。」她拿扇子轻轻点了下桌面，「省着些。」",
        cold: "（她打量你。）「我这儿不是学校。开口之前，得先有交情。」"
      },
      agui: {
        cooldown_month: "（他一摊手。）「货压手里了。等这批出掉，我第一个找你。」",
        cooldown_week: "（他压低声音。）「这周去了两趟。你让我歇口气，行不行？」"
      },
      xuyisheng: {
        cooldown_month: "（他把药箱关上。）「这个月的药钱都还没付清。」",
        cooldown_week: "（他看了你一眼，眼神有点累。）「我这儿收的病人，多半是没钱的人。」"
      },
      fixer: {
        cooldown_week: "（老康笑着摊手。）「小妹妹，你当我是印钞机？这周到此为止。」",
        cooldown_month: "（他的笑收了。）「这个月我没白给你。下个月，得看你办成什么事。」"
      },
      headteacher: {
        cold: "（她的手指在桌面上停住。）「这件事，老师不能帮你。」",
        cooldown_month: "（她叹了口气。）「老师也是拿工资的人。」"
      },
      coach: {
        cooldown_week: "（他一瞪眼。）「刚给过！你要钱还是要练？」",
        cooldown_month: "（他摸了摸后颈。）「这个月的花在你们身上了。等下个月发钱。」"
      },
      laozheng: {
        cooldown_month: "（他把皱巴巴的票子收回去。）「码头这阵子没活。你等我缓过这阵。」"
      },
      shou_ta: {
        cooldown_month: "（他把铁盒推回去。）「政府这个月的钱还没到。我也在等。」"
      }
    }
  };

  /* ---------- 4. NPC 收支事件（让钱包随时间与剧情变动）---------- */
  D.walletEvents = [
    { id: "w_kerui_deal", npc: "kerui", text: "克瑞斯这个星期又成了两笔生意，抽屉里的现金厚了一层。", delta: 1500, when: { chance: 0.5 } },
    { id: "w_zhou_salon", npc: "zhou", text: "周太太名下那家小铺这个月生意不错，她换了新的包。", delta: 2500, when: { chance: 0.3 } },
    { id: "w_moer_bad", npc: "moer", text: "莫尔替人顶了一场架，工钱被拖了半个月——他没提，但烟抽得更凶了。", delta: -400, when: { chance: 0.35 } },
    { id: "w_xiaodie_debt", npc: "xiaodie", text: "小蝶把这一周的小费大半还了债，剩下的数了又数。", delta: -500, when: { chance: 0.4 } },
    { id: "w_laozheng_ship", npc: "laozheng", text: "港口来了条大船，老郑连着加了几天班，工钱比平时多了些。", delta: 300, when: { chance: 0.45 } },
    { id: "w_gudong_order", npc: "gudong", text: "顾冬接了个大修的单子，赚了点，说要请你吃顿好的。", delta: 900, when: { chance: 0.4 } },
    { id: "w_baiyeyue_wind", npc: "baiyeyue", text: "白月夜那边进了一笔大钱。他只说「放心用，不干净的部分我处理了」。", delta: 3000, when: { chance: 0.25 } },
    { id: "w_kelun_case", npc: "kelun", text: "科伦这个月的线人费下来了，他把大部分锁进了抽屉最底层。", delta: 800, when: { chance: 0.4 } },
    { id: "w_lu_fine", npc: "lu", text: "陆警官破了个小案子，队里发了笔奖金。他把钱塞进了旧钱包。", delta: 600, when: { chance: 0.35 } },
    { id: "w_shou_ta_ration", npc: "shou_ta", text: "守塔人的津贴发下来了，照旧是那么薄的一叠。", delta: 260, when: { chance: 0.6 } },
    { id: "w_sunzhi_save", npc: "sunzhi", text: "孙栀把省下的零花钱夹进了课本——她说得攒着，以备不时之需。", delta: 120, when: { chance: 0.5 } },
    { id: "w_luowei_new", npc: "luowei", text: "罗维尔家里刚给了他新的零花，他转身就买了个用不上的东西。", delta: 200, when: { chance: 0.4 } },
    { id: "w_baishu_book", npc: "baishu", text: "白叔的账房进了批货，他连夜盘了一遍，脸色好了一点。", delta: 1600, when: { chance: 0.45 } },
    { id: "w_agui_lost", npc: "agui", text: "阿贵有一单货打了水漂，这两天见谁都说「快了快了」。", delta: -600, when: { chance: 0.5 } },
    { id: "w_daoba_night", npc: "daoba", text: "拳场昨晚爆了场，刀疤数钱数到手抽筋，笑了一整晚。", delta: 3200, when: { chance: 0.35 } },
    { id: "w_fengwu_take", npc: "fengwu", text: "冯五收了条街的份子钱，手下们那天走路都带风。", delta: 1200, when: { chance: 0.4 } }
  ];

  /* ---------- 5. 主角额外收入途径 ---------- */
  D.moneySources = [
    { id: "ms_recycle", loc: "residents", name: "收废品换钱", amt: [5, 20], hours: 1, text: "你在楼道里翻出些纸壳和旧铁，拖去废品站换了几块零钱。", kind: "white" },
    { id: "ms_bottle", loc: "seawalk", name: "捡瓶子", amt: [3, 12], hours: 1, text: "退潮后沙滩上留下不少瓶子，你一个个捡起来。", kind: "white" },
    { id: "ms_courier", loc: "snackstreet", name: "帮店家送外卖", amt: [15, 45], hours: 1.5, text: "小吃街的老板喊住你，顺路让你送几份外卖，给了跑腿钱。", kind: "white" },
    { id: "ms_delivery", loc: "repair", name: "帮修车铺跑腿买件", amt: [10, 30], hours: 1, text: "师傅让你去五金店买个配件，找零揣进了兜里。", kind: "white" },
    { id: "ms_lost_found", loc: "park", name: "帮人找走失的狗", amt: [20, 60], hours: 1.5, text: "一位阿姨急得直哭，你陪她找回了跑丢的小狗，她硬塞给你酬谢。", kind: "white" }
  ];

  console.log("[暗潮] 经济层已加载：" + Object.keys(D.npcWallet).length + " 个 NPC 账本 + 货币「" + D.currency.name + "」双轨制 + 要钱差分");
})();
