/* ============================================================
   《暗潮》网页游戏 —— 界面层（渲染 + 路由）
   只负责把 Engine 的状态画成界面，并把点击转交 Engine。
   样式全部来自 index.html 中的莫奈配色 / 磨砂玻璃 CSS。
   ============================================================ */
(function () {
  "use strict";
  var E = window.Engine;
  var D = E.DATA;

  function el(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  /* 数值显示统一入口：最多保留 d 位小数（默认 1），并吃掉浮点误差尾数。
     此前好感度经多轮系数累加后可能出现 71.90000000000001 这类长尾。 */
  function fmt(v, d) {
    var p = Math.pow(10, d == null ? 1 : d);
    return String(Math.round((Number(v) || 0) * p) / p);
  }
  /* 名字是玩家自己起的。正文里一律写 {name}，不要硬编码「林」——
     玩家可能叫任何名字。这里在渲染必经之路上统一替换，
     UI 直接读 E.S.name，不依赖引擎有没有替这处做过处理。 */
  function fillVars(t) {
    if (typeof t !== "string") return t;
    var out = t;
    if (out.indexOf("{name}") >= 0) {
      var nm = (E.S && E.S.name) ? String(E.S.name) : "你";
      out = out.split("{name}").join(nm);
    }
    if (out.indexOf("{boygirl}") >= 0) {
      out = out.split("{boygirl}").join((E.S && E.S.gender === "女") ? "姑娘" : "小伙子");
    }
    if (out.indexOf("{kid}") >= 0) {
      out = out.split("{kid}").join((E.S && E.S.gender === "女") ? "丫头" : "小子");
    }
    if (out.indexOf("{ta}") >= 0) {
      out = out.split("{ta}").join((E.S && E.S.gender === "女") ? "她" : "他");
    }
    return out;
  }
  function nl(s) { return esc(fillVars(s)).replace(/\n/g, "<br>"); }

  /* ---------------- 标题屏 ---------------- */
  function titleHTML() {
    return '<div class="title-screen">' +
      '<div class="title-logo">暗潮</div>' +
      '<div class="title-sub">' + esc((D.meta && D.meta.subtitle) || "港城 · 一个十八岁少年的生存与追查") + '</div>' +
      '<div class="title-desc">' + nl((D.meta && D.meta.blurb) ||
        "父母在一个雨夜失踪，只留下一栋旧港区的老房子、一笔说不清来历的债，和一个没人肯回答的问题。\n\n港城很大，潮水每天涨落两次。你要在这里活下去——念书、打工、认识人，也要一寸一寸地，把那个雨夜重新拼起来。") + '</div>' +
      '<div class="title-actions">' +
        (E.hasSave() ? '<button class="btn primary" data-t="continue">继续游戏</button>' : '') +
        '<button class="btn" data-t="new">新的开始</button>' +
        '<button class="btn ghost" data-t="about">关于本作</button>' +
      '</div></div>';
  }
  function bindTitle() {
    document.querySelectorAll('[data-t]').forEach(function (b) {
      b.onclick = function () {
        var t = b.getAttribute("data-t");
        if (t === "continue") { if (E.continueGame()) render(); }
        else if (t === "new") { E.ui.view = "newgame"; render(); }
        else if (t === "about") {
          alert("《暗潮》\n\n" + ((D.meta && D.meta.about) ||
            "一座潮湿的南方港城，一个十八岁的少年，一个没有答案的雨夜。\n\n" +
            "你会在学校里遇见道貌岸然的师长，在旧港区遇见认命的、也有不认命的人；\n" +
            "会攒下钱、也会欠下债；会被人记住，也会被人利用。\n\n" +
            "游戏没有存档点，也没有标准答案——你怎么选，港城就长成什么样子。"));
        }
      };
    });
  }

  function newGameHTML() {
    return '<div class="title-screen" style="padding-top:8vh">' +
      '<div class="glass" style="max-width:480px;margin:0 auto;padding:28px 26px;text-align:left">' +
        '<div style="font-size:22px;font-weight:800;text-align:center;color:var(--ink)">新的开始</div>' +
        '<div class="muted" style="text-align:center;margin:6px 0 18px">给自己起个名字，选好视角，踏入港城。</div>' +
        '<label class="kv">名字</label>' +
        '<input id="ng-name" class="ng-input" maxlength="12" placeholder="留空则父母唤你“孩子”" />' +
        '<div class="kv" style="margin-top:14px">视角</div>' +
        '<div style="display:flex;gap:10px;margin-top:8px">' +
          '<button class="act" data-gender="他" style="border-color:var(--lilac)">男生（他）</button>' +
          '<button class="act" data-gender="她">女生（她）</button>' +
        '</div>' +
        '<div style="text-align:center;margin-top:22px">' +
          '<button class="btn primary" data-start>进入港城</button>' +
          '<button class="btn ghost" data-back>返回</button>' +
        '</div>' +
      '</div></div>';
  }
  function bindNewGame() {
    var gender = "他";
    document.querySelectorAll('[data-gender]').forEach(function (b) {
      b.onclick = function () {
        gender = b.getAttribute("data-gender");
        document.querySelectorAll('[data-gender]').forEach(function (x) { x.style.borderColor = ""; });
        b.style.borderColor = "var(--lilac)";
      };
    });
    var back = document.querySelector('[data-back]'); if (back) back.onclick = function () { E.ui.view = "title"; render(); };
    var start = document.querySelector('[data-start]');
    if (start) start.onclick = function () {
      var name = (el("ng-name") && el("ng-name").value || "").trim();
      E.startNew(name, gender); render();
    };
  }

  /* ---------------- 顶栏 ---------------- */
  function topbarHTML() {
    var S = E.S, blk = E.blockOf(S.minute), sz = E.seasonOf(S.day);
    var late = E.isLateNight() ? ' style="color:#e08a5a"' : '';
    return '<div class="topbar glass">' +
      '<div class="tb-left"><span class="tb-name">' + esc(S.name) + '</span>' +
        '<span class="tb-meta">第' + S.day + '天 · ' + E.WK[E.weekdayOf(S.day)] + ' · ' + sz + '</span></div>' +
      '<div class="tb-mid">' +
        '<span class="tb-clock"' + late + '>' + E.fmtTime(S.minute) + '</span>' +
        '<span class="chip">' + blk + '</span>' +
        '<span class="chip">' + S.weather + '</span>' +
      '</div>' +
      '<div class="tb-right">' +
        '<button class="mini" data-g="map">地图</button>' +
        '<button class="mini" data-g="quest">任务</button>' +
        '<button class="mini" data-g="polity">城里</button>' +
        '<button class="mini" data-g="outfit">穿搭</button>' +
        '<button class="mini" data-g="items">物品</button>' +
        '<button class="mini" data-g="saves">存档</button>' +
        '<button class="mini" data-g="help">？</button>' +
      '</div></div>';
  }

  /* ---------------- 侧栏 ---------------- */
  function statRow(k, v) {
    var col = v < 20 ? "#e05a5a" : v < 40 ? "#e0a85a" : "#7ec98f";
    return '<div class="kv row"><span style="flex:0 0 auto">' + k + '</span><span class="bar" style="flex:1 1 auto"><i style="width:' + v + '%;background:' + col + '"></i></span><b style="flex:0 0 auto;min-width:34px;text-align:right">' + v.toFixed(1) + '</b></div>';
  }
  function skRow(k, v) { return '<div class="kv row"><span style="flex:0 0 auto">' + k + '</span><span class="bar" style="flex:1 1 auto"><i style="width:' + (v / 8 * 100) + '%;background:#9b7ede"></i></span><b style="flex:0 0 auto;min-width:34px;text-align:right">' + v.toFixed(1) + '</b></div>'; }

  // 侧栏的"城里"小条：风声（通缉）与体面
  function skillGrowthHint() {
    try {
      if (!E.growthCoeff) return "";
      var c = E.growthCoeff();
      var bad = c < 0.6;
      return '<div class="kv dim" style="margin-top:6px">当前成长 <b style="color:' + (bad ? "#b85a5a" : "#5f9a6f") + '">×' +
        c.toFixed(2) + '</b>' + (bad ? ' · 状态差，先吃饭洗澡' : '') + '</div>';
    } catch (e) { return ""; }
  }
  // 存档体积与存储后端（IndexedDB 不可用时提示）
  function saveMetaHTML() {
    try {
      var st = (typeof window !== "undefined" && window.Storage && window.Storage.stats) ? window.Storage.stats() : null;
      if (!st) return "";
      var kb = Math.round((E.S.saveKB || st.kb) * 10) / 10;
      return '<div class="kv dim">存档 ' + kb + ' KB ｜ ' + (st.idb ? 'IndexedDB 已启用' : '仅本地存储') + '</div>';
    } catch (e) { return ""; }
  }
  function polityMiniHTML() {
    try {
      if (!E.politySummary) return "";
      var ps = E.politySummary();
      var heatCol = ps.heat >= 60 ? "#e05a5a" : ps.heat >= 40 ? "#e0a85a" : "#7ec98f";
      var decCol = ps.decency >= 60 ? "#7ec98f" : ps.decency < 20 ? "#e05a5a" : "#9b7ede";
      return '<div class="kv row"><span style="flex:0 0 auto">风声</span>' +
        '<span class="bar" style="flex:1 1 auto"><i style="width:' + Math.min(100, ps.heat) + '%;background:' + heatCol + '"></i></span>' +
        '<b style="flex:0 0 auto;min-width:46px;text-align:right;font-size:11px">' + esc(ps.heatTier.name) + '</b></div>' +
        '<div class="kv row"><span style="flex:0 0 auto">体面</span>' +
        '<span class="bar" style="flex:1 1 auto"><i style="width:' + ps.decency + '%;background:' + decCol + '"></i></span>' +
        '<b style="flex:0 0 auto;min-width:46px;text-align:right;font-size:11px">' + esc(ps.decencyTier.name) + '</b></div>';
    } catch (e) { return ""; }
  }

  // 侧栏 = 时钟 / 状态 / 技能 / 人物关系 / 主角信息
  /* 侧栏「场景」那一块的内容：
     地点本身的描写 + （在家时）屋子现在的样子。
     以前这两样都摆在中栏，中栏被撑得很长，玩家往下翻才看得到能做什么。 */
  function sideSceneText(S) {
    var out = E.sceneText(S.loc) || "";
    if (S.loc === "home" && E.homeStatus) {
      try {
        var hs = E.homeStatus();
        if (hs.scene) out += "\n" + hs.scene;
        if (hs.ageText) out += "\n" + hs.ageText;
      } catch (e) {}
    }
    return out;
  }

  function sideHTML() {
    var S = E.S, st = S.stats, sk = S.skills, L = D.locations[S.loc];
    var late = E.isLateNight();
    // —— 关系列表：认识的按好感排前面；见过没搭过话的排后面（标「未交谈」）——
    var met = [];
    for (var id in D.npcs) { if (S.met[id]) met.push(id); }
    met.sort(function (a, b) { return E.fav(b) - E.fav(a); });
    var seenOnly = [];
    for (var id2 in D.npcs) { if (!S.met[id2] && S.seen && S.seen[id2]) seenOnly.push(id2); }
    /* 只见过的人按名字排，稳定一点 */
    seenOnly.sort(function (a, b) { return String(D.npcs[a].name).localeCompare(String(D.npcs[b].name), "zh"); });
    var allRel = met.concat(seenOnly);
    /* 搜索：按名字匹配（不分大小写，中文无所谓）。搜的时候不分页，一次看全。 */
    var relQ = (E.ui.relQuery || "").trim();
    var relFiltered = relQ
      ? allRel.filter(function (x) { return String(D.npcs[x].name || "").indexOf(relQ) >= 0; })
      : allRel;
    var REL_PER = 5;
    var relPages = Math.max(1, Math.ceil(relFiltered.length / REL_PER));
    var relPage = Math.min(Math.max(0, E.ui.relPage || 0), relPages - 1);
    E.ui.relPage = relPage;
    var relSlice = relQ ? relFiltered : relFiltered.slice(relPage * REL_PER, relPage * REL_PER + REL_PER);
    var relOpen = E.ui.relOpen !== false;
    var favList = "";
    if (relOpen) relSlice.forEach(function (id) {
      var npc = D.npcs[id];
      var isMet = !!S.met[id];
      var f = isMet ? E.fav(id) : 0, tier = isMet ? E.favTier(id) : 0;
      var label = !isMet ? "未交谈" : tier >= 80 ? "亲密" : tier >= 60 ? "信任" : tier >= 40 ? "熟悉" : tier >= 20 ? "认识" : "陌生";
      var col = npc.color || "#9b7ede";
      // invisible 的人（卢先生）永远不标"就在这里"——他在，但你见不到
      var here = E.npcLoc(id) === S.loc && !npc.invisible;
      var rtag = (E.isRomanceable && E.isRomanceable(id)) ? (E.isLover(id) ? '<span class="rel-heart" title="恋人">♥</span>' : (E.canConfess(id) ? '<span class="rel-heart dimh" title="可以表白了">♡</span>' : '')) : '';
      // 剧情羁绊：这个人有多少好感是"一起经历"来的，而不是送礼堆出来的
      var bond = (S.plotFav && S.plotFav[id]) || 0;
      var bondTag = bond >= 30 ? '<i class="rel-bond t3" title="生死之交：共同经历加的好感 ' + Math.round(bond) + '">✦✦✦</i>'
        : bond >= 15 ? '<i class="rel-bond t2" title="交情不浅：共同经历加的好感 ' + Math.round(bond) + '">✦✦</i>'
        : bond >= 5 ? '<i class="rel-bond t1" title="有过交集：共同经历加的好感 ' + Math.round(bond) + '">✦</i>' : '';
      var ambientTag = (E.isAmbientNpc && E.isAmbientNpc(id)) ? '<i class="rel-ambient" title="背景人物">背景</i>' : '';
      /* 被关着的时候，人物列表只作参考：点不进去（进去也没用） */
      var _cl = (E.custodyLock && E.custodyLock()) ? ' rel-locked' : '';
      var _dn = (E.custodyLock && E.custodyLock()) ? '' : ' data-npc="' + id + '"';
      favList += '<div class="rel-row' + (here ? ' rel-here' : '') + _cl + '"' + _dn + '>' +
        '<span class="rel-ava" style="background:' + col + '">' + esc(npc.name.slice(0, 1)) + '</span>' +
        '<span class="rel-name">' + esc(npc.name) + rtag + bondTag + ambientTag + (here ? '<i class="rel-dot" title="就在这里"></i>' : '') + '</span>' +
        '<span class="fav-bar"><i style="width:' + Math.min(100, f / 2) + '%"></i></span>' +
        '<span class="rel-meta">' + label + '</span></div>';
    });
    if (!favList) favList = relQ
      ? '<div class="muted">没找到「' + esc(relQ) + '」。</div>'
      : '<div class="muted">还没有认识谁。去城里走走。</div>';
    /* 搜索框 + 翻页 */
    var relSearch = '<div class="rel-search"><input type="text" data-relq placeholder="搜名字…" value="' + esc(relQ) + '">' +
      (relQ ? '<button class="mini" data-relclear>×</button>' : '') + '</div>';
    var relPager = "";
    if (!relQ && relPages > 1) {
      relPager = '<div class="rel-pager">' +
        '<button class="mini" data-relpage="' + (relPage - 1) + '"' + (relPage <= 0 ? ' disabled' : '') + '>‹</button>' +
        '<span class="dim">' + (relPage + 1) + ' / ' + relPages + '</span>' +
        '<button class="mini" data-relpage="' + (relPage + 1) + '"' + (relPage >= relPages - 1 ? ' disabled' : '') + '>›</button>' +
        '</div>';
    }
    // —— 状态警示 ——
    var wm = [];
    if (st.饱食 < 20) wm.push("饿得发慌");
    if (st.清洁 < 20) wm.push("身上发味");
    if (st.压力 > 80) wm.push("压力濒临崩溃");
    if (st.体力 < 20) wm.push("体力透支");
    if (S.injury === "重伤") wm.push("重伤未愈");
    var warn = wm.length ? '<div class="warn-box">⚠ ' + wm.join(" ｜ ") + '</div>' : "";
    // —— 结局状态 ——
    var endBox = "";
    if (S.ending) {
      var vlabel = S.endingVariant === "high" ? "羁绊深厚" : S.endingVariant === "mid" ? "有得有失" : "孤身一人";
      endBox = '<div class="end-box">已抵达的彼岸：<b>' + esc(S.ending) + '</b><br><span class="dim">结局成色：' + vlabel + '</span></div>';
    }
    return '<div class="panel glass"><div class="panel-h">现在</div>' +
        '<div class="side-clock"><div class="sc-time">' + E.fmtTime(S.minute) + '</div>' +
        '<div class="sc-day">第' + S.day + '天 · ' + E.WK[E.weekdayOf(S.day)] + ' · ' + E.seasonOf(S.day) +
        (late ? ' · <span style="color:#e08a5a">深夜</span>' : '') + '</div></div>' +
        '<div class="side-here">你在 <b>' + esc(L ? L.name : "路上") + '</b></div>' +
        '<div class="kv" style="margin-top:8px"><span class="chip">' + S.weather + '</span></div>' +
      '</div>' +
      '<div class="panel glass">' +
        '<div class="panel-h">场景</div>' +
        sideSceneArtHTML() +
        '<div class="side-scene">' + nl(sideSceneText(S)) + '</div>' +
      '</div>' +
      '<div class="panel glass">' +
        '<div class="panel-h">状态</div>' +
        statRow("体力", st.体力) + statRow("压力", st.压力) + statRow("清洁", st.清洁) + statRow("饱食", st.饱食) +
        '<div class="kv">伤势：<b>' + S.injury + '</b></div>' +
        '<div class="kv">金钱：<b>¥' + S.money + '</b></div>' +
        '<div class="kv dim">' + esc(D.currency ? D.currency.bankNote : "") + '</div>' +
        polityMiniHTML() +
        saveMetaHTML() +
        warn + endBox +
      '</div>' +
      schoolPanelHTML() +
      romancePanelHTML() +
      '<div class="panel glass"><div class="panel-h rel-head">人物关系 ' +
        '<span class="rel-count">' + relFiltered.length + '</span>' +
        '<button class="mini rel-toggle" data-reltoggle>' + (relOpen ? "收起" : "展开") + '</button></div>' +
        (relOpen ? relSearch + favList + relPager : '') +
        (relOpen && D.plotFavNote ? '<div class="plot-note">' + esc(D.plotFavNote) + '</div>' : '') + '</div>' +
      outfitPanelHTML() +
      '<div class="panel glass"><div class="panel-h">技能</div>' +
        skRow("体格", sk.体格) + skRow("嘴皮", sk.嘴皮) + skRow("手巧", sk.手巧) +
        skRow("脑子", sk.脑子) + skRow("胆量", sk.胆量) + skRow("魅力", sk.魅力) +
        skillGrowthHint() +
        '<div class="kv" style="margin-top:8px">保暖' + S.warmth + ' ｜ 透气' + S.breath + ' ｜ ' + esc(S.style) + '</div>' +
      '</div>';
  }

  // 侧栏 · 恋爱小结（恋人 / 可表白 / 在意中）
  function romancePanelHTML() {
    if (!E.romanceView) return "";
    var rv = E.romanceView();
    var n = rv.lovers.length + (rv.other || []).length;
    if (!n) return "";
    var h = '<div class="panel glass"><div class="panel-h">心 · 恋爱</div>';
    if (rv.lovers.length) {
      h += '<div class="kv">恋人 <b>' + rv.lovers.length + '</b> 位' + (rv.lovers.length > 1 ? ' <span class="dim">· 你要照顾好每一份</span>' : '') + '</div>';
      rv.lovers.forEach(function (r) {
        h += '<div class="rel-row" data-npc="' + r.id + '"><span class="rel-ava" style="background:' + (r.color || "#d98cb3") + '">' + esc(r.name.slice(0, 1)) + '</span>' +
          '<span class="rel-name">' + esc(r.name) + '<span class="rel-heart">♥</span></span>' +
          '<span class="rel-meta">' + esc(r.kind) + '</span></div>';
      });
    } else {
      h += '<div class="muted">你还没有恋人。</div>';
    }
    var cl = (rv.other || []).filter(function (r) { return r.canConfess; });
    if (cl.length) {
      h += '<div class="kv" style="margin-top:8px;color:#c2508a">已经可以表白了：</div>';
      cl.forEach(function (r) {
        h += '<div class="rel-row" data-npc="' + r.id + '"><span class="rel-ava" style="background:' + (r.color || "#d98cb3") + '">' + esc(r.name.slice(0, 1)) + '</span>' +
          '<span class="rel-name">' + esc(r.name) + '<span class="rel-heart dimh">♡</span></span>' +
          '<span class="rel-meta">好感 ' + fmt(r.fav) + '</span></div>';
      });
    }
    h += '</div>';
    return h;
  }

  // 侧栏 · 穿搭小结（当前所穿 + 风格）
  function outfitPanelHTML() {
    var worn = E.wornList();
    var lines = "";
    if (worn.length) {
      worn.forEach(function (it) { lines += '<div class="kv"><span class="dim">' + esc(it.slot) + '</span> ' + esc(it.name) + '</div>'; });
    } else {
      lines = '<div class="muted">（穿着一身旧衣服）</div>';
    }
    var stl = E.styleLabel(E.S.style);
    // 冷暖提示：穿得不够暖/不够透气时给一句提醒，体现"穿搭有用"
    var tips = "";
    var cold = E.coldStress ? E.coldStress() : 0;
    var hot = E.hotStress ? E.hotStress() : 0;
    if (cold > 0.2) tips += '<div class="kv" style="color:#b06a4a">❄ 这身不够暖，在外待久了会又冷又累。</div>';
    if (hot > 0.2) tips += '<div class="kv" style="color:#b06a4a">☀ 这身不透气，走一会儿就一身汗。</div>';
    return '<div class="panel glass"><div class="panel-h">穿搭</div>' + lines +
      '<div class="kv" style="margin-top:6px">风格：<b>' + esc(E.S.style) + '</b> <span class="dim">· ' + esc(stl) + '</span></div>' +
      '<div class="kv">打扮 <b>+' + Math.round((E.S.dressBonus || 0) * 100) + '%</b> <span class="dim">· ' + esc(E.charmLabel ? E.charmLabel() : "") + '</span>' +
      ' ｜ 暖' + E.S.warmth + ' ｜ 透' + E.S.breath + '</div>' + tips +
      '<div class="kv dim">衣橱共 ' + ((E.S.wardrobe || []).length) + ' 件</div>' +
      '<div class="actions" style="margin-top:6px"><button class="act mini" data-g="outfit">打开衣橱</button></div>' +
      '</div>';
  }

  // 侧栏 · 学务概览（只留"一行摘要"，细节全部进学务中心）
  function schoolPanelHTML() {
    if (!E.schoolStatus) return "";
    var st = E.schoolStatus();
    var cls = E.classNow();
    var score = st.attendScore;
    var cls2 = score >= 75 ? "" : score >= 60 ? "warning" : "danger";
    var line;
    if (st.exempt) line = "考勤已豁免";
    else if (st.holiday) line = "假期中";
    else if (cls && cls.phase === "class") line = "正上「" + cls.subj + "」";
    else if (st.isSchoolDay) line = st.todayLeft > 0 ? "今日还剩 " + st.todayLeft + " 节" : "今日课程已上满";
    else line = "今天不用上课";
    return '<div class="panel glass"><div class="panel-h">学务</div>' +
      '<div class="kv">' + esc(st.term) + (st.holiday ? ' <span class="chip">假期</span>' : ' <span class="chip">' + esc(wdNow()) + '</span>') + '</div>' +
      '<div class="school-bar"><span class="sb-label">平时分</span><span class="sb-track"><i class="' + cls2 + '" style="width:' + Math.min(100, score) + '%"></i></span><b>' + score + '</b></div>' +
      '<div class="kv dim">' + esc(line) + (st.holiday ? '' : ' · 距期末 ' + st.examInDays + ' 天') + '</div>' +
      '<div class="kv dim">累计出勤 <b>' + st.termAttended + '</b> 节</div>' +
      '<div class="actions" style="margin-top:6px"><button class="act mini" data-g="school">学务中心</button></div>' +
      '</div>';
  }

  /* ---------------- 城里：势力与政治 ---------------- */
  function heatTone(v) { return v >= 60 ? "bad" : v >= 40 ? "warn" : "ok"; }
  function opinionLabel(v) {
    if (v >= 60) return "有人念你的好";
    if (v >= 20) return "听说过你";
    if (v > -20) return "没人提你";
    if (v > -60) return "有些闲话";
    return "避着你";
  }
  /* 银行（存取款 / 借钱 / 查账） */
  function bankHTML() {
    if (!E.bankView) return '<div class="muted">银行还没开。</div>';
    var b = E.bankView();
    var h = '<div class="loc-nav"><button class="mini" data-g="backloc">← 返回</button>' +
      '<span class="loc-district">银行 · 柜台</span></div>';
    h += '<div class="scene-title">柜台前</div>';
    h += '<div class="kv">手上的钱：<b>' + esc(E.moneyText(E.S.money)) + '</b></div>';
    h += '<div class="kv">账上存款：<b>' + esc(E.moneyText(b.deposit)) + '</b> ｜ 月息 ' + Math.round(b.rate * 1000) / 10 + '%' +
      (b.deposit > 0 ? '（还有 ' + b.dayToSettle + ' 天结算）' : '') + '</div>';
    if (b.loan > 0) {
      h += '<div class="kv" style="color:#a33">欠款：<b>' + esc(E.moneyText(b.loan)) + '</b> ｜ 月息 ' + Math.round(b.loanRate * 100) + '%</div>';
      h += '<div class="actions"><button class="act" data-bank="repay">还清欠款</button></div>';
    }
    h += '<div class="panel-h" style="margin-top:18px">存款</div>';
    h += '<div class="actions">';
    [50, 200, 500, 1000].forEach(function (v) {
      h += '<button class="act" data-bankdep="' + v + '">存 ¥' + v + '</button>';
    });
    h += '</div>';
    if (b.deposit > 0) {
      h += '<div class="actions">';
      [50, 200, 500].forEach(function (v) {
        h += '<button class="act" data-bankwd="' + v + '">取 ¥' + v + '</button>';
      });
      h += '</div>';
    }
    h += '<div class="panel-h" style="margin-top:18px">借钱</div>';
    h += '<div class="ask-list">';
    b.options.forEach(function (o) {
      h += '<div class="ask-card glass' + (o.ok ? '' : ' locked') + '">' +
        '<div class="ask-row"><span class="ask-name">' + esc(o.name) + '</span>' +
        '<span class="ask-tier">月息 ' + Math.round(o.rate * 100) + '%</span></div>' +
        '<div class="ask-why">' + esc(o.desc) + (o.limit ? ' ｜ 上限 ¥' + o.limit : '') + '</div>' +
        (o.ok ? '<button class="mini-wear" data-bankloan="' + esc(o.id) + '">借这一档</button>'
              : '<span class="rt-why">' + esc(o.why) + '</span>') +
        '</div>';
    });
    h += '</div>';
    h += '<div class="panel-h" style="margin-top:18px">查账</div>';
    h += '<div class="scene-text dim">让柜员调旧账看。有些账不该被看——看的人会被记住。</div>';
    h += '<div class="actions"><button class="act" data-bankaudit="1">要求调阅旧账</button></div>';
    if (b.history.length) {
      h += '<div class="panel-h" style="margin-top:18px">流水</div><div class="relay-list">';
      b.history.forEach(function (x) {
        h += '<div class="relay-item glass"><div class="relay-text">第 ' + x.day + ' 天 · ' + esc(x.type) + ' ¥' + x.amount + '</div></div>';
      });
      h += '</div>';
    }
    return h;
  }

  /* 本地点能接的灰活 */
  function grayJobsHTML() {
    if (!E.grayJobsHere) return '';
    var list = E.grayJobsHere();
    if (!list.length) return '';
    var h = '<div class="panel-h" style="margin-top:18px">能接的活</div>';
    h += '<div class="scene-text dim">你现在' + esc(E.grayCan ? E.grayCan() : '') + '。</div>';
    h += '<div class="ask-list">';
    list.forEach(function (j) {
      var tag = j.kind === 'risk' ? '有风险' : '零活';
      h += '<div class="ask-card glass' + (j.ok ? '' : ' locked') + '">' +
        '<div class="ask-row"><span class="ask-name">' + esc(j.name) + '</span>' +
        '<span class="ask-tier">' + tag + ' ｜ ¥' + j.pay[0] + '–' + j.pay[1] + '</span></div>' +
        '<div class="ask-why">' + esc(j.desc) + ' ｜ ' + j.hours + ' 小时' + (j.skill ? ' ｜ 看' + esc(j.skill) : '') + '</div>' +
        (j.ok ? '<button class="mini-wear" data-grayjob="' + esc(j.id) + '">接这个活</button>'
              : '<span class="rt-why">' + esc(j.why) + '</span>') +
        '</div>';
    });
    h += '</div>';
    return h;
  }

  /* ---------------- 能办的事（3~4 级高级身份内容） ---------------- */
  function dealsHTML() {
    if (!E.grayDealsHere) return '';
    var list = E.grayDealsHere();
    if (!list.length) return '';
    // 一件都办不了、而且全是等级不够的时候，不占版面（避免 0 级就看到一堆锁）
    var anyOk = list.some(function (d) { return d.ok; });
    var L = E.grayLevel ? E.grayLevel() : 0;
    if (!anyOk && L < 3) return '';

    var st = E.dealStats ? E.dealStats() : { done: 0, ok: 0, total: 0 };
    var h = '<div class="panel-h" style="margin-top:18px">能办的事' +
      '<span class="dim">已办 ' + st.done + ' / ' + st.total + '</span></div>';
    h += '<div class="scene-text dim">办事不花时间换钱，是花位置换人情。</div>';
    h += '<div class="ask-list">';
    list.forEach(function (d) {
      var kn = d.kindName || d.kind;
      h += '<div class="ask-card glass' + (d.ok ? '' : ' locked') + '">' +
        '<div class="ask-row"><span class="ask-name">' + esc(d.name) + '</span>' +
        '<span class="ask-tier">' + esc(kn) + ' ｜ ' + d.hours + ' 小时</span></div>' +
        '<div class="ask-why">' + esc(d.desc) + '</div>' +
        (d.ok ? '<button class="mini-wear" data-deal="' + esc(d.id) + '">接这件事</button>'
              : '<span class="rt-why">' + esc(d.why) + '</span>') +
        '</div>';
    });
    h += '</div>';
    return h;
  }

    /* 消息：不卖钱，是钥匙 */
  function intelHTML() {
    if (!E.intelList) return '';
    var list = E.intelList();
    var h = '';
    /* 消息和"谁知道什么"是两块独立的内容：没有消息不代表没问过人 */
    if (list.length) {
      h += '<div class="panel-h" style="margin-top:20px">你听到的</div>';
      h += '<div class="relay-list">';
      list.forEach(function (x) {
        h += '<div class="relay-item glass"><div class="relay-text">' + esc(x.text) + '</div>' +
          '<div class="relay-meta dim">' + esc(x.name) + ' ｜ 第 ' + x.day + ' 天' + (x.unlock ? ' ｜ ' + esc(x.unlock) : '') + '</div></div>';
      });
      h += '</div>';
    }
    /* 谁知道什么：你问过的人，按信息层级排 */
    if (E.knowledgeView) {
      var kvAll = E.knowledgeView();
      if (kvAll.length) {
        // 0 层的人只会说"你一个人住"，全列出来会变成流水账，收成一行
        var kv = kvAll.filter(function (k) { return k.lv >= 1; });
        var zero = kvAll.length - kv.length;
        h += '<div class="sec-h">谁知道什么 <span class="dim">已问过 ' + kvAll.length + ' 人 · 覆盖 ' + E.knowledgeDepth() + ' 层</span></div>';
        if (kv.length) {
          h += '<div class="relay-list">';
          kv.forEach(function (k) {
            h += '<div class="relay-item glass"><div class="relay-text"><b>' + esc(k.name) + '</b>' +
              '<span class="lv-badge lv' + k.lv + '">' + k.lv + ' 层</span><br>' + esc(k.know) +
              (k.limit ? '<br><span class="dim">' + esc(k.limit) + '</span>' : '') + '</div></div>';
          });
          h += '</div>';
        }
        if (zero) {
          h += '<div class="relay-meta dim" style="margin-top:6px">另有 ' + zero + ' 个人，只知道你是一个人住。' +
            '（这城里，大多数人什么都不知道。）</div>';
        }
      }
    }
    return h;
  }

  /* ---------------- 卢先生的纸（文书痕迹） ---------------- */
  function docHTML() {
    if (!E.docView) return "";
    var v = E.docView();
    if (!v.got.length && !v.complete) return "";   // 一份都没有就不占地方
    var h = '<div class="panel-h" style="margin-top:20px">卢先生的纸 <span class="dim">' + v.got.length + ' / ' + v.total + '</span></div>';

    h += '<div class="relay-list">';
    v.got.forEach(function (d) {
      h += '<div class="relay-item glass">' +
        '<div class="relay-text"><b>' + esc(d.name) + '</b>' +
        '<span class="lv-badge">第 ' + d.day + ' 天</span><br>' +
        nl(d.text) +
        (d.insight ? '<br><span class="dim">' + esc(d.insight) + '</span>' : '') +
        '</div></div>';
    });
    h += '</div>';

    if (v.missingCount > 0) {
      h += '<div class="relay-meta dim" style="margin-top:6px">还有 ' + v.missingCount + ' 份没找到。' +
        (v.nextNeed > 0 ? '再找到 ' + v.nextNeed + ' 份，你能想通下一件事。' : '') + '</div>';
    }

    if (v.conclusions.length) {
      h += '<div class="sec-h">你已经想通的</div>';
      v.conclusions.forEach(function (c) {
        h += '<div class="relay-item glass doc-concl">' +
          '<div class="relay-text"><b>' + esc(c.title) + '</b><br>' + nl(c.text) + '</div></div>';
      });
    }

    if (v.complete) {
      h += E.S.flags.doc_last_seen
        ? '<div class="relay-meta dim" style="margin-top:8px">（你已经看过那张桌子了。）</div>'
        : '<button class="act hl" data-docact="last" style="margin-top:8px">去看看那张桌子 <span class="act-cost">你永远不会见到他</span></button>';
    }
    return h;
  }

    /* 城里的风声：玩家做过的事，传成了什么样 */
  function relayHTML() {
    if (!E.relayFeedView) return "";
    var list = E.relayFeedView();
    if (!list.length) return "";
    var h = '<div class="panel-h" style="margin-top:20px">城里的风声</div>' +
      '<div class="scene-text dim">你做过的事，会顺着圈子传出去。传到你耳朵里的时候，往往已经不是原来的样子。</div>' +
      '<div class="relay-list">';
    list.forEach(function (r) {
      h += '<div class="relay-item glass">' +
        '<div class="relay-text">' + esc(r.text) + '</div>' +
        '<div class="relay-meta dim">第 ' + r.day + ' 天 ｜ 从' + esc(r.via) + '那儿听到</div>' +
        '</div>';
    });
    h += '</div>';
    return h;
  }

  /* 三条主线路线（卧底/反抗/交易） */
  function routeHTML() {
    if (!E.routeView) return "";
    var list = E.routeView();
    if (!list.length) return "";
    var h = '<div class="panel-h" style="margin-top:20px">你的路</div>' +
      '<div class="scene-text dim">三条路，只能选一条。选之前看清门槛，选了就不能改。</div>' +
      '<div class="route-list">';
    list.forEach(function (r) {
      var cls = r.chosen ? " chosen" : (r.ok ? "" : " locked");
      h += '<div class="route-card glass' + cls + '">' +
        '<div class="rt-top"><span class="rt-name">' + esc(r.title) + '</span>' +
        (r.chosen ? '<span class="rt-tag">已选定 ' + r.done + '/' + r.total + '</span>' : '') + '</div>' +
        '<div class="rt-desc dim">' + esc(r.desc) + '</div>' +
        '<div class="rt-hint">' + esc(r.hint) + '</div>' +
        (r.chosen
          ? '<div class="rt-steps">' + r.steps.map(function (s, i) {
              var cur = i < r.done ? " done" : (i === r.done ? " now" : "");
              return '<div class="rt-step' + cur + '">' + (i < r.done ? "✓ " : "· ") + esc(s) + '</div>';
            }).join("") + '</div>'
          : (r.ok
              ? '<button class="mini-wear" data-route="' + esc(r.key) + '">走这条路</button>'
              : '<span class="rt-why">' + esc(r.why) + '</span>')) +
        '</div>';
    });
    h += '</div>';
    return h;
  }

  function polityHTML() {
    var ps = E.politySummary ? E.politySummary() : null;
    if (!ps) return '<div class="muted">城里的事还没铺开。</div>';
    var h = '<div class="loc-nav"><button class="mini" data-g="backloc">← 返回</button>' +
      '<span class="loc-district">港城 · ' + esc(ps.districtName || "") + '</span></div>' +
      '<div class="scene-title">城里</div>' +
      '<div class="scene-text dim">这座城由五股力量撑着。你在谁那儿说得上话，在谁那儿就是「要处理的人」。</div>';

    /* —— 头衔：这城里的人怎么叫你 ——
       不是选出来的，是长出来的。所以放在最上面，
       因为它比声望更接近「你在这里是谁」。 */
    if (E.titleView) {
      var tv = E.titleView();
      var tdef = tv.id ? (D.titles || {})[tv.id] : null;
      h += '<div class="title-card glass" style="border-left:2px solid ' + (tdef ? tdef.color : "var(--line)") + '">' +
        '<div class="tc-name">' + esc(tv.name) + '</div>' +
        (tv.id ? '<div class="tc-days">挂了 ' + tv.days + ' 天</div>' : '') +
        '<div class="tc-desc">' + nl(tv.desc) + '</div>' +
        (tv.cost ? '<div class="tc-cost">代价：' + nl(tv.cost) + '</div>' : '') +
        '<div class="tc-meta dim">帮过 ' + tv.helped + ' 人 ｜ 拒绝过 ' + tv.refused + ' 次</div>' +
        (tv.next && tv.next !== tv.id ? '<div class="tc-next dim">再往前，可能会被叫作「' +
          esc(((D.titles || {})[tv.next] || {}).name || "") + '」</div>' : '') +
        '</div>';
    }

    h += '<div class="pol-overview glass">' +
      '<div class="po-item"><span class="po-k">风声</span><b class="po-v tone-' + heatTone(ps.heat) + '">' + esc(ps.heatTier.name) + '</b>' +
      '<span class="dim">通缉 ' + Math.round(ps.heat) + '</span></div>' +
      '<div class="po-item"><span class="po-k">体面</span><b class="po-v">' + esc(ps.decencyTier.name) + '</b>' +
      '<span class="dim">' + Math.round(ps.decency) + ' / 100</span></div>' +
      '<div class="po-item"><span class="po-k">舆论</span><b class="po-v">' + opinionLabel(ps.opinion) + '</b>' +
      '<span class="dim">' + Math.round(ps.opinion) + '</span></div>' +
      '<div class="po-item"><span class="po-k">这带</span><b class="po-v">' + esc(ps.cultureTier ? ps.cultureTier.name : "外人") + '</b>' +
      '<span class="dim">' + esc(ps.districtName || "") + ' 认同 ' + Math.round(ps.culture) + '</span></div>' +
      (ps.festival ? '<div class="po-fest">今日 · ' + esc(ps.festival.name) + '</div>' : '') +
      '</div>';

    h += '<div class="pol-grid">';
    (ps.factions || []).forEach(function (f) {
      var rep = f.rep, w = Math.min(100, Math.abs(rep));
      var col = rep >= 50 ? "#7ec98f" : rep >= 20 ? "#8fbfa0" : rep <= -50 ? "#e05a5a" : rep <= -20 ? "#d08a6a" : "#9aa7b5";
      h += '<div class="pol-card glass">' +
        '<div class="pc-top"><span class="pc-name" style="color:' + (f.color || "#8a6f9e") + '">' + esc(f.short) + '</span>' +
        '<span class="pc-power">势力 ' + Math.round(f.power) + '</span></div>' +
        '<div class="pc-core dim">' + esc(f.core) + ' · ' + esc(f.domain) + '</div>' +
        '<div class="pc-rep"><span class="pc-rank tone-' + (f.tone || "cold") + '">' + esc(f.rank) + '</span>' +
        '<span class="pc-bar"><i style="width:' + w + '%;background:' + col + '"></i></span>' +
        '<b>' + (rep > 0 ? "+" : "") + Math.round(rep) + '</b></div>' +
        '<div class="pc-line">' + esc(f.rankLine || "") + '</div>' +
        '<div class="pc-meta dim">' + esc(f.values) +
        (f.controlled && f.controlled.length ? ' ｜ 控 ' + esc(f.controlled.join("、")) : "") + '</div>' +
        '</div>';
    });
    h += '</div>';

    h += grayJobsHTML();
    h += intelHTML();
    h += docHTML();
    h += relayHTML();
    h += routeHTML();
    return h;
  }

  /* ---------------- 主视图 ---------------- */
  function mainHTML() {
    var v = E.ui.view;
    if (v === "npc") return npcHTML(E.ui.npc);
    if (v === "npcprofile") return npcProfileHTML(E.ui.npc);
    if (v === "npcHome") return npcHomeHTML(E.ui.homeNpc);
    if (v === "safehouse") return safehouseHTML();
    if (v === "event") {
      /* 兜底：事件已经被清掉、视图还挂在 event 上时，不再渲染空白页，
         直接落回当前地点。之前任何一条漏掉 returnFromEvent 的分支都会
         让玩家对着一整页白屏，只能刷新读档。 */
      if (!E.ui.event) { E.ui.view = "location"; return locationHTML(); }
      return injectEventCG(eventHTML());
    }
    if (v === "work") return workHTML();
    if (v === "map") return mapHTML();
    if (v === "quest") return questHTML();
    if (v === "polity") return polityHTML();
    if (v === "outfit") return outfitHTML();
    if (v === "shop") return shopHTML();
    if (v === "bank") return bankHTML();
    if (v === "wardrobe") return wardrobeHTML();
    if (v === "school") return schoolHTML();
    if (v === "contest") return contestHTML();
    if (v === "exempt") return exemptHTML();
    if (v === "askmoney") return askMoneyHTML();
    if (v === "giftpick") return giftPickHTML();
    if (v === "confess") return confessHTML();
    if (v === "datepick") return datePickHTML();
    if (v === "hotelroom") return hotelRoomHTML();
    if (v === "romance") return romanceHTML();
    if (v === "welfare") return welfareHTML();
    if (v === "saves") return savesHTML();
    if (v === "items") return itemsHTML();
    if (v === "biz") return bizHTML();
    if (v === "deathq") return deathQHTML();
    if (v === "side") return churchSideHTML();
    if (v === "wall") return wallHTML();
    if (v === "deco") return decoHTML();
    if (v === "disposal") return disposalHTML();
    if (v === "breakup") return breakupHTML();
    if (v === "captivity") return captivityHTML();
    if (v === "inst") return instHTML();
    if (v === "jailbreak") return jailbreakHTML();
    if (v === "deathfav") return deathFavHTML();
    if (v === "church") return churchHTML();
    if (v === "help") return helpHTML();
    return locationHTML();
  }

  /* ============================================================
     社会福利窗口
     ------------------------------------------------------------
     三个阶段：填表（三页）→ 面谈（三问）→ 结果。
     每一步都要玩家自己点，不给「一键领钱」。
     ============================================================ */
  /* ============================================================
     灰色事业：开张 / 每周经营 / 出事
     ------------------------------------------------------------
     这一页的所有选项都有代价。没有「最优解」——
     只有「你现在更愿意对不起谁」。
     ============================================================ */
  /* ============================================================
     滨海小教堂
     ------------------------------------------------------------
     四块：避难（坐/布道/捐款/仪式）、主持（成为领袖之后）、
           忏悔室（听秘密）、政治（站边）。
     ============================================================ */
  function churchHTML() {
    var S2 = E.S;
    var v = E.churchView ? E.churchView() : null;
    if (!v) return '<div class="muted">（教堂还没开门。）</div>';
    var C = D.church || {};
    var tab = E.ui.churchTab || "main";

    var h = '<div class="loc-nav"><button class="mini" data-g="backloc">← 出去</button>' +
      '<span class="loc-district">滨海小教堂</span></div>';
    h += '<div class="scene-title">滨海小教堂</div>';
    h += '<div class="church-creed">' + esc(v.doctrine || "") + '</div>';
    if (v.weather) h += '<div class="scene-text dim">' + nl(v.weather) + '</div>';
    h += '<div class="church-stat dim">信 ' + Math.round(v.faith) + ' ｜ 信徒 ' + v.followers +
      (v.leverage ? ' ｜ 把柄 ' + v.leverage : '') +
      (v.buff ? ' ｜ 希望 ' + v.buff + ' 天' : '') + '</div>';

    /* ---- 忏悔室：先处理打断 ---- */
    if (tab === "confess" && S2.church && S2.church.currentSecret) {
      var sec = null;
      (C.confess.secrets || []).forEach(function (s) { if (s.id === S2.church.currentSecret) sec = s; });
      if (sec) {
        h += '<div class="scene-title" style="font-size:14px">格栅那边</div>';
        h += '<div class="scene-text">' + nl(sec.who + "：" + sec.text) + '</div>';
        h += '<div class="actions">';
        (C.confess.options || []).forEach(function (o) {
          h += '<button class="act" data-cf="' + esc(o.key) + '">' + esc(o.t) + '</button>';
        });
        h += '</div>';
        return h;
      }
    }

    /* ---- 页签 ---- */
    h += '<div class="church-tabs">';
    [['main', '避难'], ['rite', '仪式'], ['teach', '教义'], ['lead', '主持'], ['confess', '地下室'], ['pol', '立场']].forEach(function (t) {
      h += '<button class="mini' + (tab === t[0] ? ' on' : '') + '" data-ctab="' + t[0] + '">' + t[1] + '</button>';
    });
    h += '</div>';

    /* ---- 避难 ---- */
    if (tab === "main") {
      h += '<div class="scene-text dim">' + nl((C.sit || {}).text || "") + '</div>';
      h += '<div class="actions">';
      h += '<button class="act" data-act="坐一会儿">坐一会儿 <span class="act-cost">1 小时 · 压力 -10</span></button>';
      h += '<button class="act" data-act="听布道">听布道 <span class="act-cost">2 小时 · 三天心安</span></button>';
      h += '<button class="act" data-ct="donate10">捐款 ¥10</button>';
      h += '<button class="act" data-ct="donate50">捐款 ¥50</button>';
      h += '<button class="act" data-ct="donate100">捐款 ¥100</button>';
      h += '</div>';
      /* 教义 */
      h += '<div class="church-creed-list">';
      (v.creed || []).forEach(function (c) {
        h += '<div class="cc-item"><div class="cc-t">' + esc(c.t) + '</div><div class="cc-r">' + nl(c.r) + '</div></div>';
      });
      h += '</div>';
      h += '<div class="kv dim" style="margin-top:10px">禁忌：' + nl(C.taboo || "") + '</div>';
      return h;
    }

    /* ---- 仪式 ---- */
    if (tab === "rite") {
      h += '<div class="scene-text dim">三种仪式，对着三种人。</div>';
      h += '<div class="actions">';
      (C.rites || []).forEach(function (r) {
        h += '<button class="act" data-crt="' + esc(r.key) + '">' + esc(r.name) +
          ' <span class="act-cost">' + esc(r.forWhom) + (r.cost ? ' · ¥' + r.cost : '') + '</span></button>';
      });
      h += '</div>';
      return h;
    }

    /* ---- 教义 ---- */
    if (tab === "teach") {
      h += '<div class="scene-text dim">三句话，各讲一遍。讲完就不再讲了。</div>';
      h += '<div class="actions">';
      (C.creedDeep || []).forEach(function (d) {
        var done = S2.flags["creed_" + d.key];
        h += '<button class="act' + (done ? ' ghost' : ' hl') + '" data-cteach="' + esc(d.key) + '">' +
          esc(d.title) + (done ? ' <span class="act-cost">讲过了</span>' : '') + '</button>';
      });
      h += '</div>';
      h += '<div class="act-group"><div class="act-group-h">这栋楼</div><div class="actions">' +
        '<button class="act" data-chist="1">问老执事这楼以前的事</button></div></div>';
      return h;
    }

    /* ---- 主持 ---- */
    if (tab === "lead") {
      if (!v.leader) {
        h += '<div class="scene-text">' + nl((C.lead || {}).ask || "") + '</div>';
        if (!v.canLead) h += '<div class="fc-why">' + esc(v.leadWhy) + '</div>';
        h += '<div class="actions">';
        if (v.canLead) h += '<button class="act hl" data-clead="1">站上去</button>';
        h += '</div>';
        return h;
      }
      /* 已经是领袖 */
      if (!v.preach) {
        h += '<div class="scene-text">第一次布道，讲什么，以后就是什么。</div>';
        h += '<div class="actions">';
        (C.lead.preach || []).forEach(function (p) {
          h += '<button class="act hl" data-cpr="' + esc(p.key) + '">' + esc(p.name) + '</button>';
        });
        h += '</div>';
        return h;
      }
      h += '<div class="kv dim">布道方向：' + esc(v.preach) + ' ｜ 信徒 ' + v.followers + '</div>';
      h += '<div class="actions">';
      (C.lead.host || []).forEach(function (o) {
        h += '<button class="act" data-chost="' + esc(o.key) + '">' + esc(o.name) +
          ' <span class="act-cost">¥' + (o.gain || [0, 0]).join('-') + '</span></button>';
      });
      h += '</div>';
      /* 异端 & 派系，各只出一次 */
      if (!S2.flags.church_heresy_done) {
        h += '<div class="act-group"><div class="act-group-h">堂里出了件事</div><div class="actions">' +
          '<button class="act" data-csp="heresy">有人说「海会还」</button></div></div>';
      }
      if (!S2.flags.church_faction_done && v.leader) {
        h += '<div class="act-group"><div class="act-group-h">两拨人</div><div class="actions">' +
          '<button class="act" data-csp="faction">顺从派和激进派</button></div></div>';
      }
      return h;
    }

    /* ---- 地下室 ---- */
    if (tab === "confess") {
      h += '<div class="scene-text dim">' + nl((C.confess || {}).intro || "") + '</div>';
      if (!v.leader) {
        h += '<div class="fc-why">忏悔室只对主持的人开。</div>';
        return h;
      }
      h += '<div class="kv dim">听过 ' + v.secretCount + ' 个秘密 ｜ 手里的把柄 ' + v.leverage + '</div>';
      h += '<div class="actions"><button class="act hl" data-ccf="1">坐到格栅这边</button></div>';
      return h;
    }

    /* ---- 异端 / 派系：单独一屏 ---- */
    if (tab === "heresy") {
      var hz = C.lead.heresy;
      h += '<div class="scene-title" style="font-size:14px">有人说「海会还」</div>';
      h += '<div class="scene-text">' + nl(hz.text) + '</div>';
      h += '<div class="actions">';
      hz.options.forEach(function (o) {
        h += '<button class="act" data-csp-ch="' + esc(o.key) + '">' + esc(o.t) +
          (o.need ? ' <span class="act-cost">嘴皮 ' + o.need + '</span>' : '') + '</button>';
      });
      h += '</div>';
      return h;
    }
    if (tab === "faction") {
      var fc = C.lead.faction;
      h += '<div class="scene-title" style="font-size:14px">两拨人</div>';
      h += '<div class="scene-text">' + nl(fc.text) + '</div>';
      h += '<div class="actions">';
      fc.options.forEach(function (o) {
        h += '<button class="act" data-csp-ch="' + esc(o.key) + '">' + esc(o.t) + '</button>';
      });
      h += '</div>';
      return h;
    }

    /* ---- 立场 ---- */
    if (tab === "pol") {
      h += '<div class="scene-text dim">' + nl((C.politics || {}).intro || "") + '</div>';
      if (v.politics) {
        h += '<div class="kv">你的立场已经定了。</div>';
        return h;
      }
      if (!v.leader) { h += '<div class="fc-why">得先站上讲台。</div>'; return h; }
      h += '<div class="actions">';
      (C.politics.options || []).forEach(function (o) {
        h += '<button class="act" data-cpol="' + esc(o.key) + '">' + esc(o.t) +
          (o.need ? ' <span class="act-cost">嘴皮 ' + o.need + '</span>' : '') + '</button>';
      });
      h += '</div>';
      return h;
    }

    return h;
  }

  /* ============================================================
     死神支线：复活之后的三个屏（样子 / 名字 / 完成）
     ============================================================ */
  /* 教堂支线：一幕一屏，看完再选 */
  /* 好感 100+ 的选择屏 */
  function deathFavHTML() {
    var v = E.deathFavView ? E.deathFavView() : null;
    if (!v) return '<div class="muted">（这里什么也没有。）</div>';
    var h = '<div class="loc-nav"><button class="mini" data-g="backloc">← 回去</button>' +
      '<span class="loc-district">空位</span></div>';
    h += '<div class="scene-title">' + esc(v.nextTitle || "") + '</div>';
    h += '<div class="scene-text dim">（上面的事，已经发生了。）</div>';
    h += '<div class="actions">';
    (v.choices || []).forEach(function (c) {
      h += '<button class="act hl" data-dfc="' + esc(c.key) + '">' + esc(c.t) + '</button>';
    });
    h += '</div>';
    return h;
  }

  /* 陈列墙：四套收集品，摆上去才算数 */
  function wallHTML() {
    var v = E.collectView ? E.collectView() : null;
    if (!v) return '<div class="muted">（还没有东西可摆。）</div>';
    var h = '<div class="loc-nav"><button class="mini" data-g="backloc">← 回去</button>' +
      '<span class="loc-district">陈列墙</span></div>';
    h += '<div class="scene-title">' + esc((v.wall && v.wall.name) || "墙") + '</div>';
    h += '<div class="scene-text">' + nl((v.wall && v.wall.text) || "") + '</div>';
    h += '<div class="kv dim">已收 ' + v.got + ' / ' + v.total + '　摆出 ' + v.shown + ' / ' + v.slots + '</div>';

    v.sets.forEach(function (s) {
      h += '<div class="act-group"><div class="act-group-h">' + esc(s.name) + '　<span class="dim">' +
        s.got + ' / ' + s.total + '</span></div>';
      h += '<div class="wall-set-note">' + nl(s.note || "") + '</div>';
      s.items.forEach(function (it) {
        var cls = it.shown ? 'wi on' : (it.got ? 'wi got' : 'wi');
        var label = it.shown ? '已摆' : (it.got ? '摆上去' : '未找到');
        h += '<div class="' + cls + '">' +
          '<span class="wi-name">' + esc(it.name) + '</span>' +
          (it.got && !it.shown
            ? '<button class="mini" data-show="' + esc(it.id) + '">摆上去</button>'
            : '<span class="wi-tag dim">' + label + '</span>') +
          '</div>';
      });
      h += '</div>';
    });

    return h;
  }

  /* 退相干世界：里面没有数字。
     玩家看不到「退相干 67」，只能从这一句里感觉到自己在散掉。 */
  function decoMood(d) {
    var c = (d && d.coh) || 0;
    if (c < 30) return "你记得自己是谁。";
    if (c < 60) return "你有点记不清今天是几号。";
    if (c < 90) return "有两个声音在说话，你只听得清一个。";
    return "你不太确定自己叫什么。";
  }

  function decoHTML() {
    var d = (E.ensureDeco ? E.ensureDeco() : ((E.S && E.S.deco) || {}));
    var stage = E.ui.decoStage || "map";
    var h = '<div class="loc-nav"><span class="loc-district">雾里</span></div>';

    /* 被拽回来 —— 不是结局，是这一次的经过 */
    if (stage === "dragged") {
      h += '<div class="scene-title">被人拽回来的</div>';
      h += '<div class="scene-text">' + nl(E.ui.decoLine || "") + '</div>';
      h += '<div class="actions"><button class="act hl" data-deco-out="1">睁开眼</button></div>';
      return h;
    }

    if (stage === "anchor") {
      h += '<div class="scene-title">摸到一样东西</div>';
      h += '<div class="scene-text">' + nl(E.ui.decoLine || "") + '</div>';
      h += '<div class="kv dim">带不进去任何东西。只能带一样。</div>';
      var list = E.decoAnchorList ? E.decoAnchorList() : [];
      h += '<div class="act-group"><div class="act-group-h">选一件</div>';
      list.forEach(function (a) {
        h += '<div class="deco-anchor">' +
          '<div class="da-name">' + esc(a.name) + '</div>' +
          '<div class="da-desc dim">' + nl(a.desc || "") + '</div>' +
          '<button class="mini" data-deco-anchor="' + esc(a.id) + '">带着它</button></div>';
      });
      h += '</div>';
      return h;
    }

    /* 顶部：状态（退相干是隐的，其余是显的） */
    var wd = ["", "轻伤", "重伤", "感染"][Math.min(3, d.wound || 0)];
    h += '<div class="kv dim">' + esc(decoMood(d)) +
      '　体力 ' + Math.round(E.S.stats.体力) +
      '　饱食 ' + Math.round(E.S.stats.饱食) +
      (wd ? '　' + wd : '') +
      '　带回 ' + ((d.loot || []).length) + ' 样</div>';

    if (stage === "event") {
      var ev = ((D.deco || {}).events || {})[E.ui.decoEvent] || null;
      if (!ev) { h += '<div class="muted">（什么都没有。）</div>'; return h; }
      h += '<div class="scene-title">' + esc(ev.name || "") + '</div>';
      if (E.ui.decoPre) h += '<div class="scene-text">' + nl(E.ui.decoPre) + '</div>';
      h += '<div class="scene-text">' + nl(ev.text || "") + '</div>';
      h += '<div class="actions">';
      (ev.choices || []).forEach(function (c, i) {
        h += '<button class="act" data-deco-ev="' + i + '">' + esc(c.t || "") + '</button>';
      });
      h += '</div>';
      return h;
    }

    if (stage === "door") {
      h += '<div class="scene-title">三扇门</div>';
      h += '<div class="scene-text">' + nl(E.ui.decoLine || "") + '</div>';
      h += '<div class="scene-text dim">门后面都有光。光都是一样的黄。</div>';
      h += '<div class="actions">';
      ["左边那扇", "中间那扇", "右边那扇"].forEach(function (n, i) {
        h += '<button class="act" data-deco-door="' + i + '">' + n + '</button>';
      });
      h += '</div>';
      return h;
    }

    if (stage === "confirmOut") {
      h += '<div class="scene-text">' + nl(E.ui.decoLine || "") + '</div>';
      h += '<div class="actions"><button class="act hl" data-deco-out="1">走进去</button></div>';
      return h;
    }

    if (stage === "line") {
      h += '<div class="scene-text">' + nl(E.ui.decoLine || "") + '</div>';
      if (E.ui.decoFlash) h += '<div class="deco-flash">' + nl(E.ui.decoFlash) + '</div>';
      h += '<div class="actions"><button class="act hl" data-deco-back="1">继续</button></div>';
      return h;
    }

    /* map */
    var R = E.decoRegion ? E.decoRegion() : null;
    if (!R) { h += '<div class="muted">（什么都没有。）</div>'; return h; }
    h += '<div class="scene-title">' + esc(R.name) +
      '　<span class="dim">威胁 ' + esc(R.threat || "") + '</span></div>';
    h += '<div class="scene-text">' + nl(R.desc || "") + '</div>';
    if (E.ui.decoLine) h += '<div class="scene-text">' + nl(E.ui.decoLine) + '</div>';
    if (E.ui.decoFlash) h += '<div class="deco-flash">' + nl(E.ui.decoFlash) + '</div>';

    var A = E.decoAnchorOf ? E.decoAnchorOf(d.anchor) : null;
    if (A && A.name) {
      h += '<div class="kv dim">锚点：' + esc(A.name) +
        '　磨损 ' + Math.round((1 - (d.wear == null ? 1 : d.wear)) * 100) + '%</div>';
    }

    h += '<div class="act-group"><div class="act-group-h">这里有什么</div>';
    (R.spots || []).forEach(function (s) {
      var seen = d.seen && d.seen[d.region + ":" + s.id];
      var tag = (s.go != null || s.exit) ? "走" : (s.event ? "看" : (s.kind || "看"));
      h += '<button class="act" data-deco-spot="' + esc(s.id) + '">' + esc(s.name) +
        ' <span class="dim">' + esc(tag) + (seen ? "·看过" : "") + '</span></button>';
    });
    h += '</div>';

    var ppl = [];
    Object.keys((D.deco || {}).residents || {}).forEach(function (k) {
      var r = D.deco.residents[k];
      if (r && r.where === R.id) ppl.push(r);
    });
    if (ppl.length) {
      h += '<div class="act-group"><div class="act-group-h">有人在</div>';
      ppl.forEach(function (r) {
        h += '<div class="deco-res"><div class="dr-name">' + esc(r.name) + '</div>' +
          '<div class="dr-look dim">' + nl(r.look || "") + '</div>';
        (r.talk || []).forEach(function (t, i) {
          h += '<button class="mini" data-deco-talk="' + esc(r.id) + ':' + i + '">' + esc(t.t) + '</button>';
        });
        h += '</div>';
      });
      h += '</div>';
    }
    return h;
  }

  /* 处置链：六节点。文本全部来自数据，这里只负责呈现。 */
  function disposalHTML() {
    var id = E.ui.dispNpc;
    var v = (E.disposalView && id) ? E.disposalView(id) : null;
    if (!v) return '<div class="muted">（没有这件事。）</div>';
    var h = '<div class="loc-nav"><button class="mini" data-disp-back="1">← 回去</button>' +
      '<span class="loc-district">' + esc(v.npc) + '</span></div>';
    var order = ["notice", "probe", "reckon", "decide", "exec", "after"];
    var names = { notice: "察觉", probe: "试探", reckon: "推演", decide: "决定", exec: "执行", after: "余波" };
    var cur = order.indexOf(v.node);
    h += '<div class="disp-steps">';
    order.forEach(function (k, i) {
      h += '<span class="ds' + (i < cur ? ' done' : (i === cur ? ' on' : '')) + '">' + names[k] + '</span>';
    });
    h += '</div>';

    if (v.tone) h += '<div class="scene-text dim">' + nl(v.tone) + '</div>';
    if (v.trouble && (v.node === "notice" || v.node === "probe")) {
      h += '<div class="kv dim">他最近摊上的事：' + esc(v.trouble) + '</div>';
    }
    h += '<div class="scene-text">' + nl(v.body || "") + '</div>';

    if (v.node === "decide") {
      var M = (D.disposal || {}).methods || {};
      var P = ((D.disposal || {}).perNpc || {})[id] || {};
      h += '<div class="act-group"><div class="act-group-h">你要怎么做</div>';
      ["exile", "kill", "farewell", "jail"].forEach(function (k) {
        if (!M[k]) return;
        h += '<button class="act" data-disp-do="' + k + '">' + esc(M[k].name) +
          ' <span class="dim">' + esc(M[k].tag || "") + '</span></button>';
      });
      if (P.unique) {
        h += '<button class="act hl" data-disp-do="unique">' + esc(P.unique.name) +
          ' <span class="dim">' + esc(P.unique.req || "") + '</span></button>';
      }
      h += '</div>';
      h += '<div class="kv dim">这一步做了就不能回头。</div>';
    } else if (v.node === "exec" || v.node === "after") {
      h += '<div class="kv dim">这件事已经做完了。</div>';
    } else {
      h += '<div class="kv dim">还没到那一步。过几天再说。</div>';
    }
    return h;
  }

  /* 机构（医院 / 精神病院 / 看守所）：每天几个固定时段，走完结算一天。 */
  function instHTML() {
    var i = (E.instOf ? E.instOf() : {});
    var P = (E.instPlace ? E.instPlace() : null) || {};
    var stage = E.ui.instStage || 'main';
    var h = '<div class="loc-nav"><span class="loc-district">' + esc(P.name || '') + '</span></div>';

    if (!P || !P.id) return '<div class="muted">（不在这儿。）</div>';

    if (stage === 'done') {
      h += '<div class="scene-text">' + nl(E.ui.instLine || '') + '</div>';
      h += '<div class="actions"><button class="act hl" data-inst-close="1">出去</button></div>';
      return h;
    }

    var gauge = '';
    if (P.gaugeShow) {
      var gv = Math.max(0, i.score || 0), gm = (P.gaugeMax || 10);
      gauge = '<div class="kv dim">' + esc(P.gaugeName || '') + '：' + gv + ' / ' + gm + '</div>';
    }
    h += '<div class="kv dim">第 ' + (i.day || 1) + ' 天</div>' + gauge;

    if (stage === 'line') {
      h += '<div class="scene-text">' + nl(E.ui.instLine || '') + '</div>';
      h += '<div class="actions"><button class="act hl" data-inst-next="1">继续</button></div>';
      return h;
    }

    if (stage === 'free') {
      var ev = E.ui.instEvent || null;
      if (!ev) { E.ui.instStage = 'main'; return instHTML(); }
      h += '<div class="scene-text">' + nl(ev.text || '') + '</div>';
      h += '<div class="actions">';
      (ev.opts || []).forEach(function (o, k) {
        h += '<button class="act" data-inst-fev="' + k + '">' + esc(o.t || '') + '</button>';
      });
      h += '</div>';
      return h;
    }

    /* main */
    var sl = (E.instSlotObj ? E.instSlotObj() : null);
    if (!sl) {
      h += '<div class="scene-text">' + nl(E.ui.instLine || '') + '</div>';
      h += '<div class="actions"><button class="act hl" data-inst-day="1">过完这一天</button></div>';
      return h;
    }
    var who = (P.npcs || {})[sl.who];
    h += '<div class="scene-title">' + esc(sl.title || '') + (who ? '　<span class="dim">' + esc(who.name) + '</span>' : '') + '</div>';
    if (E.ui.instLine) h += '<div class="scene-text">' + nl(E.ui.instLine) + '</div>';
    h += '<div class="scene-text">' + nl(sl.text || '') + '</div>';
    h += '<div class="actions">';
    (sl.opts || []).forEach(function (o, k) {
      h += '<button class="act" data-inst-opt="' + k + '">' + esc(o.t || '') + '</button>';
    });
    h += '</div>';

    /* 自由时间 */
    if (!i.freeUsed) {
      h += '<div class="act-group"><div class="act-group-h">还有一点时间</div>';
      (P.free || []).forEach(function (f) {
        if (f.need && f.need.flag && !E.S.flags['inst_' + f.need.flag]) return;
        h += '<button class="act" data-inst-free="' + esc(f.id) + '">' + esc(f.name) + '</button>';
      });
      h += '</div>';
    }

    /* 出去：四条正路（保释 / 申诉 / 病保 / 服刑期满） */
    if (P.releaseWays && P.releaseWays.length && E.instReleaseView) {
      var _rv = E.instReleaseView();
      h += '<div class="act-group"><div class="act-group-h">出去</div>';
      _rv.ways.forEach(function (w) {
        h += '<button class="act' + (w.ok ? '' : ' dim') + '" data-inst-rel="' + esc(w.id) + '">' +
          esc(w.name) + (w.ok ? '' : ' <span class="dim">（' + esc(w.why) + '）</span>') + '</button>';
      });
      h += '</div>';
      var _rl = E.ui.relLine;
      if (_rl) h += '<div class="scene-text">' + nl(_rl) + '</div>';
    }

    /* 越狱 / 彩蛋 */
    if (P.escape && (P.escape.steps || []).length) {
      var step = (P.escape.steps || [])[i.escStep || 0] || {};
      h += '<div class="act-group"><div class="act-group-h">走</div>' +
        '<button class="act" data-inst-esc="' + (i.escStep || 0) + '">' + esc(step.name || P.escape.name || '走') +
        ' <span class="dim">' + esc(step.skill || '') + ' ' + (step.dc || '') + '</span></button></div>';
    }
    if (P.eggs && P.eggs.length) {
      h += '<div class="act-group"><div class="act-group-h">别的路</div>';
      P.eggs.forEach(function (eg) {
        var ok = E.instEggOk ? E.instEggOk(eg) : false;
        h += '<button class="act' + (ok ? '' : ' dim') + '" data-inst-egg="' + esc(eg.id) + '">' +
          esc(eg.name) + (ok ? '' : ' <span class="dim">（还不行）</span>') + '</button>';
      });
      h += '</div>';
    }
    return h;
  }

  /* 囚禁：被囚期间是生存玩法，不是恋爱玩法。每天只有两次行动。 */
  /* ---------------- 安全屋 ---------------- */
  function safehouseHTML() {
    var S = (E.S && E.S.safehouse) || {};
    var held = (E.safehouseHeld && E.safehouseHeld()) || null;
    var npc = held ? (D.npcs[held] || {}) : null;
    var L = held ? ((D.loverCage || {})[held] || {}) : null;

    var h = '';
    h += '<div class="loc-nav"><button class="mini" data-sh-act="leave">← 出去</button></div>';
    h += '<div class="scene-title">安全屋</div>';
    h += '<div class="kv dim">旧港区，一栋没人住的楼，四层</div>';
    h += '<div class="scene-text">' + nl(((D.safehouse || {}).desc) || '') + '</div>';

    if (!held) {
      h += '<div class="kv dim">屋子是空的。</div>';
      h += '<div class="act-group"><div class="act-group-h">可以</div><div class="actions">';
      h += '<button class="act ghost" data-sh-act="leave">关上门，出去</button>';
      h += '</div></div>';
      return h;
    }

    /* 里面有人 */
    h += '<div class="scene-title" style="font-size:15px;margin-top:14px">' + esc(npc.name || '') + '</div>';
    h += '<div class="scene-text">' + nl(((D.loverCage || {})[held] || {}).cover || '') + '</div>';
    if (E.ui.shLine) h += '<div class="npc-line">' + nl(E.ui.shLine) + '</div>';
    else if (E.cageMoodLine) h += '<div class="npc-line">' + nl(E.cageMoodLine(held)) + '</div>';

    /* 关了几天 */
    /* 天数是记在 S.safehouse.sinceDay 上的，不是 S.sinceDay——
       读错了会永远显示「关了 1 天」。 */
    var since = (S.safehouse && S.safehouse.sinceDay) || E.S.day;
    var days = Math.max(1, E.S.day - since + 1);
    h += '<div class="kv dim">关了 ' + days + ' 天。</div>';

    h += '<div class="act-group"><div class="act-group-h">你可以</div><div class="actions">';
    h += '<button class="act" data-sh-act="talk">跟他说说话</button>';
    h += '<button class="act" data-sh-act="reason">问他要什么</button>';
    h += '<button class="act" data-sh-act="quiet">不说话，坐着</button>';
    h += '<button class="act" data-sh-act="letgo">放他走</button>';
    h += '<button class="act ghost" data-sh-act="leave">关上门，出去</button>';
    h += '</div></div>';
    return h;
  }

  function bindSafehouse() {
    document.querySelectorAll('[data-sh-act]').forEach(function (b) {
      b.onclick = function () {
        var a = b.getAttribute("data-sh-act");
        if ((a === "reason" || a === "quiet") && E.cageSay) E.cageSay(E.safehouseHeld(), a);
        else if (a === "letgo" && E.cageRelease) E.cageRelease(E.safehouseHeld());
        else if (a === "leave") { E.ui.view = "map"; }
        else if (a === "talk" && E.cageTalk) E.cageTalk(E.safehouseHeld());
        render();
      };
    });
  }

  /* ---------------- 去他家 ---------------- */
  function npcHomeHTML(id) {
    var H = (D.npcHomes || {})[id];
    var npc = D.npcs[id] || {};
    if (!H) return '<div class="scene-text">（这地方找不到。）</div>';

    var h = '';
    h += '<div class="loc-nav"><button class="mini" data-home-act="leave">← 离开</button></div>';
    h += '<div class="scene-title">' + esc(npc.name || '') + '家 · ' + esc(H.name || '') + '</div>';
    h += '<div class="kv dim">' + esc(H.where || '') + '</div>';
    h += '<div class="scene-text">' + nl(H.desc || '') + '</div>';
    if (H.note) h += '<div class="kv dim">' + nl(H.note) + '</div>';
    if (E.ui.homeLine) h += '<div class="npc-line">' + nl(E.ui.homeLine) + '</div>';

    /* 他现在什么样——黑化值直接变成一句话给玩家读 */
    if (E.darkOf && E.darkTierOf) {
      var d = E.darkOf(id), t = E.darkTierOf(id);
      if (t && t.at > 0) h += '<div class="kv dim">' + nl(t.text) + '</div>';
    }

    h += '<div class="act-group"><div class="act-group-h">在这儿可以</div><div class="actions">';
    Object.keys(H.acts || {}).forEach(function (k) {
      var A = H.acts[k];
      h += '<button class="act" data-home-act="' + esc(k) + '">' + esc(A.label || k) + '</button>';
    });
    h += '<button class="act" data-home-act="night">在这儿过一夜 <span class="act-cost">到明早</span></button>';
    h += '</div></div>';

    return h;
  }

  function captivityHTML() {
    var c = (E.captivityOf ? E.captivityOf() : {});
    var stage = E.ui.capStage || 'main';
    var P = ((D.captivity || {}).npcSide || {})[c.npc] || {};
    var M = ((D.captivity || {}).mySide || {})[c.npc] || {};
    var h = '<div class="loc-nav"><span class="loc-district">' +
      (c.by === 'npc' ? '被关着' : '关着人') + '</span></div>';

    if (stage === 'done') {
      h += '<div class="scene-title">结束了</div>';
      h += '<div class="scene-text">' + nl(E.ui.capLine || '') + '</div>';
      h += '<div class="actions"><button class="act hl" data-cap-close="1">继续</button></div>';
      return h;
    }

    var ST = E.captivityStage ? E.captivityStage(c.day || 1) : { name: '', text: '' };
    h += '<div class="kv dim">第 ' + (c.day || 1) + ' 天' +
      (c.by === 'npc' ? '　' + esc(ST.name || '') : '') + '</div>';

    if (c.by === 'npc') {
      if (P.where) h += '<div class="kv dim">' + esc(P.where) + '</div>';
      if ((c.day || 1) === 1 && P.open) h += '<div class="scene-text">' + nl(P.open) + '</div>';
      h += '<div class="scene-text">' + nl(P.look || '') + '</div>';
      h += '<div class="scene-text">' + nl(ST.text || '') + '</div>';
      if (P.key) h += '<div class="fr-key">' + esc(P.key) + '</div>';
      if (E.ui.capLine) h += '<div class="cap-line">' + nl(E.ui.capLine) + '</div>';

      h += '<div class="kv dim">体力 ' + Math.round(E.S.stats.体力) + '　压力 ' +
        Math.round(E.S.stats.压力) + '　清洁 ' + Math.round(E.S.stats.清洁) +
        '　今天还能做 ' + (2 - (c.acts || 0)) + ' 件事</div>';

      h += '<div class="act-group"><div class="act-group-h">今天</div>';
      /* 按钮从数据里取，别写死——写死的话，新加的「洗一洗」「要口吃的」永远出不来 */
      (Object.keys(D.captivity.acts || {})).forEach(function (k) {
        var A = D.captivity.acts[k];
        if (!A) return;
        h += '<button class="act" data-cap-act="' + esc(k) + '">' + esc(A.name || k) + '</button>';
      });
      /* 他这个人专属的四个动作。别人关你的时候没有这些。 */
      (function () {
        var mine = ((D.capActs || {})[c.npc]) || null;
        if (!mine) return;
        ["ask", "silent", "listen", "beg"].forEach(function (k) {
          var A = mine[k];
          if (!A) return;
          h += '<button class="act" data-cap-act="' + k + '">' + esc(A.label || k) + '</button>';
        });
      })();
      h += '<button class="act" data-cap-act="explore">看看这间屋子</button>';
      h += '<button class="act" data-cap-next="1">睡过去</button>';
      h += '</div>';

      h += '<div class="act-group"><div class="act-group-h">走</div>';
      h += '<button class="act" data-cap-esc="talk">跟他谈 <span class="dim">嘴皮 6 / 好感 70</span></button>';
      h += '<button class="act" data-cap-esc="sneak">趁夜走 <span class="dim">手巧 5</span></button>';
      h += '<button class="act" data-cap-esc="force">硬闯 <span class="dim">体格 5</span></button>';
      /* 信任够了才出现：这不是你逃出去的，是他让你走的 */
      if ((c.trust || 0) >= 3) {
        h += '<button class="act" data-cap-esc="trust">跟他开口 <span class="dim">他会听</span></button>';
      }
      h += '</div>';
      if (c.trust) h += '<div class="kv dim">他跟你说话的时候，看你的次数多了一点（信任 ' + c.trust + '）。</div>';
      if (c.intel) h += '<div class="kv dim">你摸到的几件事，记在心里了（线索 ' + c.intel + '）。</div>';
      if (c.alert) h += '<div class="kv dim">他已经防着你了（警觉 ' + c.alert + '）。</div>';
    } else {
      h += '<div class="scene-title">' + esc(M.name || '') + '</div>';
      h += '<div class="scene-text">' + nl(M.why || '') + '</div>';
      if (E.ui.capLine) h += '<div class="cap-line">' + nl(E.ui.capLine) + '</div>';
      h += '<div class="act-group"><div class="act-group-h">你要问的</div>';
      h += '<button class="act" data-cap-ask="1">' + esc(M.ask || '问他') + '</button>';
      h += '<button class="act" data-cap-next="1">过一天</button>';
      h += '<button class="act hl" data-cap-free="1">放了他</button>';
      h += '</div>';
      h += '<div class="kv dim">已经关了 ' + (c.day || 1) + ' 天。</div>';
    }
    return h;
  }

  /* 劫狱：把送进监狱的人捞出来。四条路，四条代价。 */
  function jailbreakHTML() {
    var v = (E.jailbreakView ? E.jailbreakView() : null);
    if (!v || !v.here.length) return '<div class="muted">（牢里没有你要捞的人。）</div>';
    var h = '<div class="loc-nav"><button class="mini" data-jb-close="1">← 回去</button>' +
      '<span class="loc-district">看守所 · 劫狱</span></div>';
    h += '<div class="scene-text">' + nl((D.jailbreak && D.jailbreak.intro) || '') + '</div>';
    var here = v.here || [];
    h += '<div class="act-group"><div class="act-group-h">里面的人</div>';
    here.forEach(function (id) {
      var nm = (D.npcs[id] || {}).name || id;
      var on = ((E.ui.jbNpc || v.npc) === id) ? ' hl' : '';
      h += '<button class="act' + on + '" data-jb-pick="' + esc(id) + '">' + esc(nm) + '</button>';
    });
    h += '</div>';
    h += '<div class="act-group"><div class="act-group-h">办法</div>';
    (v.ways || []).forEach(function (w) {
      h += '<div class="deco-anchor">' +
        '<div class="da-name">' + esc(w.name) + '</div>' +
        '<div class="da-desc dim">' + nl(w.desc || '') + '</div>' +
        '<button class="mini" data-jb-way="' + esc(w.id) + '">就这么办</button></div>';
    });
    h += '</div>';
    var _jl = E.ui.jbLine || v.line || '';
    if (_jl) h += '<div class="scene-text">' + nl(_jl) + '</div>';
    return h;
  }
  /* 分手 · 复合：一条线，不是一个按钮。 */
  function breakupHTML() {
    var id = E.ui.brkNpc;
    var npc = (D.npcs || {})[id] || {};
    var stage = E.ui.brkStage || "omen";
    var h = '<div class="loc-nav"><button class="mini" data-brk-back="1">← 回去</button>' +
      '<span class="loc-district">' + esc(npc.name || "") + '</span></div>';

    if (stage === "omen") {
      h += '<div class="scene-title">这几天他不太对</div>';
      h += '<div class="scene-text">不是明显的反常——还是那个坐姿、那个语速。\n只是话说完之后，他会多看你一眼。\n\n你知道有些话说出来就收不回去了。</div>';
      h += '<div class="act-group"><div class="act-group-h">你要说哪一句</div>';
      var R = (D.breakup || {}).reasons || {};
      Object.keys(R).forEach(function (k) {
        h += '<button class="act" data-brk-reason="' + k + '">' + esc(R[k].name) +
          ' <span class="dim">' + esc(R[k].line) + '</span></button>';
      });
      h += '</div>';
      return h;
    }

    if (stage === "confront") {
      var b = (E.breakupOf ? E.breakupOf(id) : null) || {};
      var P = ((D.breakup || {}).perNpc || {})[id] || {};
      var RS = (((D.breakup || {}).reasons) || {})[b.reason] || {};
      h += '<div class="scene-title">' + esc(RS.name || "摊牌") + '</div>';
      if (RS.text) h += '<div class="scene-text">' + nl(RS.text) + '</div>';
      if (P.confront) h += '<div class="scene-text">' + nl(P.confront) + '</div>';
      h += '<div class="actions"><button class="act hl" data-brk-back="1">走开</button></div>';
      return h;
    }

    if (stage === "done") {
      h += '<div class="scene-title">又在一起了</div>';
      h += '<div class="scene-text">' + nl(E.ui.brkLine || "") + '</div>';
      h += '<div class="actions"><button class="act hl" data-brk-back="1">好</button></div>';
      return h;
    }

    var bb = (E.breakupOf ? E.breakupOf(id) : null);
    if (!bb) { h += '<div class="muted">（你们没有分开过。）</div>'; return h; }
    var ST = ((D.breakup || {}).states || {})[bb.state] || {};
    h += '<div class="scene-title">' + esc(ST.name || "分开") + '</div>';
    h += '<div class="scene-text">' + nl(ST.text || "") + '</div>';
    h += '<div class="scene-text">' + nl(E.breakupAfter ? E.breakupAfter(id) : "") + '</div>';
    var g = (E.reconcileGate ? E.reconcileGate(id) : { ok: false, why: "" });
    if (bb.reconciled) {
      var _md = (((D.breakup || {}).modes) || {})[bb.mode] || {};
      h += '<div class="kv dim">你们又在一起了（' + esc(_md.name || "") + '）。</div>';
    } else if (g.ok) {
      h += '<div class="act-group"><div class="act-group-h">去找他</div>';
      ["talk", "confess", "forced"].forEach(function (k) {
        var M = (((D.breakup || {}).reconcile) || {})[k];
        if (!M) return;
        h += '<button class="act" data-brk-do="' + k + '">' + esc(M.name) +
          ' <span class="dim">' + esc(M.req) + '</span></button>';
      });
      h += '</div>';
    } else {
      h += '<div class="kv dim">' + esc(g.why) + '</div>';
    }
    if (E.ui.brkLine) h += '<div class="scene-text">' + nl(E.ui.brkLine) + '</div>';
    return h;
  }

  function churchSideHTML() {
    var g = E.ui.sideGod;
    var v = E.sideView ? E.sideView(g) : null;
    if (!v) return '<div class="muted">（这里没有事。）</div>';
    var h = '<div class="loc-nav"><button class="mini" data-g="backloc">← 回去</button>' +
      '<span class="loc-district">' + esc(v.name) + '</span></div>';

    if (E.ui.sideStep == null && v.progress === 0 && !v.done) {
      h += '<div class="scene-title">' + esc(v.name) + '</div>';
      h += '<div class="scene-text">' + nl(v.intro || "") + '</div>';
      h += '<div class="actions"><button class="act hl" data-side-talk="' + esc(g) + '">看看</button></div>';
      return h;
    }

    if (E.ui.sideStep != null && v.choices) {
      h += '<div class="scene-title" style="font-size:14px">' + esc(v.stepName) + '</div>';
      h += '<div class="scene-text dim">（上面的事，已经发生了。）</div>';
      h += '<div class="actions">';
      v.choices.forEach(function (c) {
        h += '<button class="act hl" data-side-pick="' + esc(c.key) + '">' + esc(c.t) + '</button>';
      });
      h += '</div>';
      return h;
    }

    if (v.done) {
      h += '<div class="scene-title">' + esc(v.name) + '</div>';
      h += '<div class="scene-text">这件事过去了。</div>';
      h += '<div class="actions"><button class="act" data-g="backloc">走</button></div>';
      return h;
    }

    h += '<div class="scene-title">' + esc(v.name) + '</div>';
    h += '<div class="kv dim">第 ' + (v.progress + 1) + ' / ' + v.total + ' 幕</div>';
    h += '<div class="actions"><button class="act hl" data-side-talk="' + esc(g) + '">继续</button></div>';
    return h;
  }

  function deathQHTML() {
    var v = E.deathQView ? E.deathQView() : null;
    if (!v) return '<div class="muted">（这里什么也没有。）</div>';
    var st = E.ui.deathStage;
    var h = '';

    if (st === "gender") {
      h += '<div class="scene-title">祂在你对面</div>';
      h += '<div class="scene-text">' + nl((D.ritual || {}).ask1 || "") + '</div>';
      h += '<div class="actions">';
      h += '<button class="act hl" data-dgen="男">一个男人</button>';
      h += '<button class="act hl" data-dgen="女">一个女人</button>';
      h += '</div>';
      return h;
    }

    if (st === "name") {
      h += '<div class="scene-title">祂在等你开口</div>';
      h += '<div class="scene-text">' + nl((D.ritual || {}).ask2 || "") + '</div>';
      h += '<div class="dc-input"><input id="dname" maxlength="8" placeholder="写一个名字">' +
        '<button class="act hl" data-dname="1">就叫这个</button></div>';
      return h;
    }

    /* 完成后的一页 */
    h += '<div class="loc-nav"><button class="mini" data-g="backloc">← 回去</button>' +
      '<span class="loc-district">空位</span></div>';
    h += '<div class="scene-title">' + esc(v.godName || "祂") + '</div>';
    h += '<div class="scene-text">祂站在那块空地中间，看着你。\n风从海上过来，穿过祂，没有带走什么。</div>';
    h += '<div class="kv dim">祂站在这里，已经很久没有动过了。</div>';
    h += '<div class="actions">';
    h += '<button class="act" data-dtalk="1">跟祂说话</button>';
    h += '<button class="act ghost" data-g="backloc">先走</button>';
    h += '</div>';
    return h;
  }

  function bizHTML() {
    var S2 = E.S;
    /* 出事/特殊抉择会自己指定是哪条线；bizId 丢了就从那儿取，别让页面空白 */
    var bid = E.ui.bizId || (E.ui.bizRaid && E.ui.bizRaid.id) || (E.ui.bizSpecial && E.ui.bizSpecial.id);
    var v = E.bizView ? E.bizView(bid) : null;
    if (!v) return '<div class="muted">（这里还没有事业。）</div>';
    var h = '<div class="loc-nav"><button class="mini" data-g="backloc">← 返回</button>' +
      '<span class="loc-district">' + esc(v.name) + '</span></div>';

    /* ---- 出事：优先打断 ---- */
    if (E.ui.bizRaid) {
      var rd = E.ui.bizRaid.raid;
      h += '<div class="scene-title warn-tag">出事了</div>';
      h += '<div class="scene-text">' + nl(rd.text || "") + '</div>';
      h += '<div class="actions">';
      if (rd.pay) h += '<button class="act" data-raid="pay">' + esc(rd.pay.t) +
        ' <span class="act-cost">¥' + rd.pay.cost + '</span></button>';
      if (rd.talk) h += '<button class="act" data-raid="talk">' + esc(rd.talk.t) +
        ' <span class="act-cost">嘴皮 ' + rd.talk.need + '</span></button>';
      h += '<button class="act ghost" data-raid="run">' + esc((rd.run || {}).t || "跑") + '</button>';
      h += '</div>';
      return h;
    }

    /* ---- 特殊抉择 ---- */
    if (E.ui.bizSpecial) {
      var sp = E.ui.bizSpecial.sp;
      h += '<div class="scene-title">' + esc(sp.name) + '</div>';
      h += '<div class="scene-text">' + nl(sp.text || "") + '</div>';
      h += '<div class="actions">';
      (sp.options || []).forEach(function (o) {
        h += '<button class="act" data-bsp="' + esc(o.key) + '">' + esc(o.t) + '</button>';
      });
      h += '</div>';
      return h;
    }

    /* ---- 常规 ---- */
    h += '<div class="scene-title">' + esc(v.name) + '</div>';
    h += '<div class="scene-text dim">' + nl(v.intro || "") + '</div>';

    if (!v.opened) {
      /* 还没开张 */
      var def = D.biz[bid];
      var need = def.open || {};
      var who = def.who ? D.npcs[def.who] : null;
      h += '<div class="biz-card glass">' +
        '<div class="bz-row"><span>投入</span><b>¥' + (need.money || 0) + '</b></div>' +
        '<div class="bz-row"><span>需要</span><b>' + esc((who || {}).name || "") + ' 好感 ' + (need.fav || 0) + '</b></div>' +
        '</div>';
      if (need.ask) h += '<div class="bz-ask">' + nl(need.ask) + '</div>';
      if (!v.canOpen) h += '<div class="fc-why">' + esc(v.why) + '</div>';
      h += '<div class="actions">';
      if (v.canOpen) h += '<button class="act hl" data-bopen="1">开起来</button>';
      h += '<button class="act ghost" data-g="backloc">再想想</button></div>';
      return h;
    }

    /* 已开张：进度 */
    h += '<div class="biz-card glass">' +
      '<div class="bz-row"><span>状态</span><b>' + (v.settled ? "站稳了" : "运营中") + '</b></div>' +
      '<div class="bz-row"><span>开了</span><b>' + v.days + ' / ' + v.needDays + ' 天</b></div>' +
      '<div class="bz-row"><span>做了</span><b>' + v.weeks + ' 周</b></div>' +
      '<div class="bz-row"><span>口碑</span><b>' + (v.fame > 0 ? "+" : "") + v.fame + '</b></div>' +
      '</div>';

    if (v.settled) {
      h += '<div class="scene-text">这里已经站稳了。每周还是会进账，但不用你天天盯着。</div>';
      h += '<div class="actions"><button class="act" data-g="backloc">走</button></div>';
      return h;
    }

    /* 每周经营 */
    var wk = v.weekly || {};
    if (!v.canOperate) {
      h += '<div class="scene-text dim">这周已经安排过了。下周再来。</div>';
    } else {
      h += '<div class="scene-title" style="font-size:14px">' + esc(wk.name || "") + '</div>';
      h += '<div class="scene-text dim">' + nl(wk.text || "") + '</div>';
      h += '<div class="actions">';
      (wk.options || []).forEach(function (o) {
        var g = o.gain || [0, 0];
        h += '<button class="act" data-bop="' + esc(o.key) + '">' + esc(o.t) +
          ' <span class="act-cost">¥' + g[0] + '-' + g[1] + '</span></button>';
      });
      h += '</div>';
    }

    /* 特殊抉择入口 */
    if (v.hasSpecial && wk.special) {
      h += '<div class="act-group"><div class="act-group-h">额外一件事</div><div class="actions">' +
        '<button class="act hl" data-bsp-open="1">' + esc(wk.special.name) + '</button>' +
        '</div></div>';
    }
    /* 三条线之间的交叉：都开着才会出现 */
    if (E.bizCrossReady) {
      var cxs = E.bizCrossReady();
      if (cxs.length) {
        h += '<div class="act-group"><div class="act-group-h">三条线之间</div><div class="actions">';
        cxs.forEach(function (cx) {
          h += '<button class="act" data-bcx="' + esc(cx.id) + '">' + esc(cx.title) + '</button>';
        });
        h += '</div></div>';
      }
    }
    return h;
  }

  /* ---------------- 随身物品 ---------------- */
  function itemsHTML() {
    var list = E.inventoryList ? E.inventoryList() : [];
    var h = '<div class="loc-nav"><button class="mini" data-g="backloc">← 返回</button>' +
      '<span class="loc-district">随身物品</span></div>';
    h += '<div class="scene-title">物品</div>';
    if (!list.length) {
      h += '<div class="scene-text dim">你身上什么也没有。' +
        '别人来的时候会留下点东西；商店、摊位、海边捡的，也会进这里。</div>';
      return h;
    }
    h += '<div class="scene-text dim">能吃的可以点「用掉」；不能吃的留着，送给谁。</div>';
    h += '<div class="slot-grid">';
    list.forEach(function (it) {
      h += '<div class="slot-card glass">';
      h += '<div class="slot-head"><b>' + esc(it.name) + '</b>' +
        (it.price ? '<span class="slot-when">值 ¥' + it.price + '</span>' : '') + '</div>';
      if (it.desc) h += '<div class="slot-meta">' + esc(it.desc) + '</div>';
      if (it.from) h += '<div class="slot-meta dim" style="margin-top:4px">' + esc(it.from) + '</div>';
      h += '<div class="slot-acts" style="margin-top:8px">';
      if (it.usable) {
        h += '<button class="mini hl" data-use="' + it.idx + '">用掉</button>';
      } else {
        h += '<span class="dim" style="font-size:12.5px">用不上 · 可以送人</span>';
      }
      h += '</div></div>';
    });
    h += '</div>';
    return h;
  }

  /* ---------------- 存档 / 读档 ---------------- */
  function saveTimeText(ts) {
    if (!ts) return "";
    var d = new Date(ts);
    var p = function (n) { return (n < 10 ? "0" : "") + n; };
    return (d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes());
  }
  function saveRowHTML(r, kind) {
    var m = r.meta || {};
    var h = '<div class="slot-card glass' + (r.exists ? "" : " empty") + '">';
    h += '<div class="slot-head"><b>' + (kind === "auto" ? "自动存档" : "存档 " + r.slot) + '</b>';
    if (r.exists) {
      h += '<span class="slot-when">' + esc(saveTimeText(m.savedAt)) + ' · ' + r.kb + ' KB</span>';
    } else {
      h += '<span class="slot-when dim">空</span>';
    }
    h += '</div>';
    if (r.exists) {
      h += '<div class="slot-main"><span class="slot-name">' + esc(m.name || "无名") + '</span>' +
        '<span class="slot-meta">第 ' + (m.day || 1) + ' 天' +
        (m.place ? ' · ' + esc(m.place) : "") +
        (m.term ? ' · ' + esc(m.term) : "") +
        ' · ¥' + (m.money || 0) + '</span></div>';
    if (m.note) h += '<div class="slot-note">「' + esc(m.note) + '」</div>';
    /* 备注编辑：点「备注」才出现，输入时不重渲染（跟搜索框不一样） */
    if (E.ui.noteEdit === r.slot) {
      h += '<div class="slot-note-edit"><input data-noteinput="' + r.slot + '" maxlength="24" value="' + esc(m.note || "") + '" placeholder="一句话认档，比如：第30天·仪式前">' +
        '<button class="mini hl" data-notesave="' + r.slot + '">存</button>' +
        '<button class="mini" data-notecancel="1">取消</button></div>';
    }
    } else {
      h += '<div class="slot-main dim">还没有存档</div>';
    }
    h += '<div class="slot-acts">';
    if (kind !== "auto") {
      h += '<button class="mini" data-save="' + r.slot + '">' + (r.exists ? "覆盖" : "存档") + '</button>';
    }
    if (r.exists) {
      h += '<button class="mini hl" data-load="' + r.slot + '">读档</button>';
      if (kind !== "auto") h += '<button class="mini ghost" data-note="' + r.slot + '">备注</button>';
      if (kind !== "auto") h += '<button class="mini ghost" data-del="' + r.slot + '">删除</button>';
    }
    h += '</div></div>';
    return h;
  }
  function savesHTML() {
    var h = '<div class="loc-nav"><button class="mini" data-g="backloc">← 返回</button>' +
      '<span class="loc-district">存档</span></div>';
    h += '<div class="scene-title">存档</div>';
    h += '<div class="scene-text dim">游戏会随时自动存档（自动存档位，不会覆盖你手动存的槽）。' +
      '手动存档有 6 个槽，读档会从那个时点重新开始。</div>';

    var auto = E.autoSaveInfo ? E.autoSaveInfo() : null;
    if (auto) h += saveRowHTML(auto, "auto");

    h += '<div class="slot-grid">';
    (E.listSaves ? E.listSaves() : []).forEach(function (r) { h += saveRowHTML(r, "manual"); });
    h += '</div>';

    var st = (typeof window !== "undefined" && window.Storage && window.Storage.stats) ? window.Storage.stats() : null;
    if (st) {
      h += '<div class="ec-note">已用 ' + st.used + ' / ' + st.slots + ' 个槽 · 共 ' + st.kb + ' KB' +
        (st.idb ? ' · 已启用 IndexedDB 备份' : '') + '</div>';
    }
    return h;
  }

  function welfareHTML() {
    var W = D.welfare || {}, S = E.S;
    var st = E.welfareStatus ? E.welfareStatus() : {};
    var stage = E.ui.welfareStage || "intro";
    var h = '<div class="loc-nav"><button class="mini" data-g="backloc">← 离开窗口</button>' +
      '<span class="loc-district">市政厅 · 一楼</span></div>';

    /* ---- 开场：闻科长的第一句 ---- */
    if (stage === "intro") {
      h += '<div class="scene-title">社会福利窗口</div>';
      h += '<div class="scene-text">' + nl(W.clerkIntro || "") + '</div>';
      if (E.ui.welfareReapply) h += '<div class="scene-text">' + nl(E.ui.welfareReapply) + '</div>';
      /* 排队时听见的：窗口不是只有你和审核员 */
      if (W.queueLines && W.queueLines.length) {
        var qi2 = (S.day + (st.paidTotal || 0)) % W.queueLines.length;
        h += '<div class="welfare-queue dim">' + nl(W.queueLines[qi2]) + '</div>';
      }
      /* 去过几次之后，她自己会说话（在 openWelfare 里已经挑好了，这里只显示） */
      if (E.ui.welfareTalk) h += '<div class="scene-text">' + nl(E.ui.welfareTalk) + '</div>';
      /* 已经在领的人，再进来看到的是自己的档案 */
      if (st.tier) {
        h += '<div class="welfare-card glass">' +
          '<div class="wc-row"><span>正在领</span><b>' + esc(st.tierName) + '</b></div>' +
          '<div class="wc-row"><span>累计</span><b>¥' + Math.round(st.paidTotal) + '</b></div>' +
          '<div class="wc-row"><span>本月打工</span><b>¥' + Math.round(st.workIncomeMonth) +
            (st.tier === "basic" ? ' <span class="dim">（上限 ¥' + st.workCap + '）</span>' : '') + '</b></div>' +
          '</div>';
        if (st.stopped) {
          h += '<div class="kv warn-tag">已停发：' + esc(st.stoppedReason) + '</div>';
        }
        h += '<div class="actions">';
        if (st.tier === "emergency" && st.canEmergency && st.countMonth < st.maxPerMonth) {
          h += '<button class="act hl" data-wel="again">再领一次应急钱 <span class="act-cost">¥80 · 本月还剩 ' +
            Math.max(0, st.maxPerMonth - st.countMonth) + ' 次</span></button>';
        }
        h += '<button class="act" data-wel="refund">把钱退回去</button>';
        h += '<button class="act ghost" data-wel="leave">走</button>';
        h += '</div>';
        h += '<div class="kv dim" style="margin-top:10px">（记录消不掉。退钱只是把钱还回去。）</div>';
        return h;
      }

      h += '<div class="scene-text dim">窗口边贴着一张纸，上面列着三行字，字很小：</div>';
      ["临时救济 · 应急钱 · ¥80 / 次，每月最多两次　（" + (D.welfare.tiers.emergency.req) + "）",
       "长期救济 · 低保 · ¥180 / 月　（" + (D.welfare.tiers.basic.req) + "）",
       "特殊救济 · 抚恤 · ¥300 / 月　（" + (D.welfare.tiers.pension.req) + "）"
      ].forEach(function (t) {
        h += '<div class="welfare-tier dim">· ' + esc(t) + '</div>';
      });
      if (W.tierDetail) {
        h += '<div class="welfare-tier-detail">';
        ['emergency', 'basic', 'pension'].forEach(function (k) {
          if (W.tierDetail[k]) h += '<div class="wtd-item">' + nl(W.tierDetail[k]) + '</div>';
        });
        h += '</div>';
      }
      /* 体面不够的人，坐下去也办不成——先把话说在前头 */
      if (!st.canEmergency && !st.canBasic && !st.canPension && W.refuseScene) {
        h += '<div class="scene-text dim">' + nl(W.refuseScene) + '</div>';
      }
      h += '<div class="actions">' +
        '<button class="act hl" data-wel="start">「我填表。」</button>' +
        '<button class="act ghost" data-wel="leave">「我再想想。」</button>' +
        '</div>';
      return h;
    }

    /* ---- 中止 ---- */
    if (stage === "aborted") {
      h += '<div class="scene-title">表，还留在桌角</div>';
      h += '<div class="scene-text">你走到门口，回头看了一眼。\n那个牛皮纸夹还在桌角，最上面。\n她没叫你。</div>';
      h += '<div class="actions"><button class="act" data-wel="start">回去把表填完</button>' +
        '<button class="act ghost" data-wel="leave">出去</button></div>';
      return h;
    }

    /* ---- 被推回来 ---- */
    if (stage === "refused") {
      h += '<div class="scene-title">表被推了回来</div>';
      h += '<div class="scene-text">「够就不用来了。」\n她把表往边上推了推，推得很轻，但推得很远。\n你站在窗口前，后面的人已经往前挪了一步。</div>';
      h += '<div class="actions"><button class="act" data-wel="start">重新填一次</button>' +
        '<button class="act ghost" data-wel="leave">走</button></div>';
      return h;
    }

    /* ---- 填表 ---- */
    if (stage === "form") {
      var pages = W.form || [];
      var pg = pages[E.ui.welfarePage || 0] || pages[0];
      h += '<div class="scene-title">' + esc(pg.title) + '</div>';
      var pgMore = (W.formMore && W.formMore[E.ui.welfarePage || 0]) || "";
      h += '<div class="welfare-form">' + nl(pg.text + (pgMore ? "\n" + pgMore : "")) + '</div>';
      h += '<div class="kv dim">第 ' + ((E.ui.welfarePage || 0) + 1) + ' / ' + pages.length + ' 页</div>';
      h += '<div class="actions"><button class="act hl" data-wel="page">' +
        ((E.ui.welfarePage || 0) < pages.length - 1 ? '翻到下一页' : '把表交上去') + '</button></div>';
      return h;
    }

    /* ---- 面谈 ---- */
    if (stage === "interview") {
      var qs = W.interview || [];
      var qi = E.ui.welfareQ || 0;
      var q = qs[qi];
      if (!q) { h += '<div class="scene-text dim">（面谈结束了。）</div>'; return h; }
      h += '<div class="scene-title">第 ' + (qi + 1) + ' 问</div>';
      h += '<div class="welfare-ask">' + esc(q.q) + '</div>';
      if (q.note) h += '<div class="dim">' + nl(q.note) + '</div>';
      h += '<div class="actions">';
      q.options.forEach(function (o, i) {
        h += '<button class="act" data-wel="ans:' + qi + ':' + i + '">' + esc(o.t) + '</button>';
      });
      h += '</div>';
      return h;
    }

    /* ---- 结果 ---- */
    if (stage === "done") {
      var tk = E.ui.welfareTier || st.tier;
      var tinfo = (W.tiers || {})[tk] || {};
      h += '<div class="scene-title">办好了</div>';
      h += '<div class="scene-text">' + nl(E.ui.welfareResultText || W.results[tk] || "") + '</div>';
      h += '<div class="welfare-card glass">' +
        '<div class="wc-row"><span>档位</span><b>' + esc(tinfo.name || "") + '</b></div>' +
        '<div class="wc-row"><span>金额</span><b>¥' + (tinfo.amount || 0) + ' / 月</b></div>' +
        '<div class="wc-row"><span>到账</span><b>下个月一号</b></div>' +
        '</div>';
      h += '<div class="actions"><button class="act" data-wel="leave">走出市政厅</button></div>';
      return h;
    }

    h += '<div class="scene-text dim">（窗口后面没人。）</div>';
    h += '<div class="actions"><button class="act ghost" data-wel="leave">走</button></div>';
    return h;
  }

  /* ---------------- 校园：学务中心 ---------------- */
  function schoolHTML() {
    var S = E.S;
    var st = E.schoolStatus();
    var tab = E.ui.schoolTab || "status";
    var h = '<div class="loc-nav"><button class="mini" data-g="backloc">← 返回</button>' +
      '<span class="loc-district">' + esc(st.term) + (st.holiday ? ' · 假期' : ' · 学期中') + '</span></div>';
    h += '<div class="scene-title">学务</div>';
    /* 豁免渠道（找老师/买豁免/查校长/出示把柄）都是在这个页面上点的，
       但它们以前只写日志、页面上没有任何回音 —— 看起来像死按钮。
       这里把最近一次结果放到页面顶部。 */
    if (E.ui.schoolLine) h += '<div class="scene-text">' + nl(E.ui.schoolLine) + '</div>';
    h += '<div class="tabs">' +
      tabBtn("status", "出勤", tab) + tabBtn("schedule", "课表", tab) +
      tabBtn("contest", "竞赛", tab) + tabBtn("exempt", "豁免", tab) +
      tabBtn("arc", "校园线", tab) + tabBtn("clue", "学校线索", tab) + '</div>';

    if (tab === "arc") {
      h += '<div class="scene-text dim">这所学校里，每个人都在走自己的那条线。走得够近，你才看得见。</div>';
      var arcs = E.schoolArcsView();
      if (!arcs.length) h += '<div class="muted">还没有接触到的校园线。</div>';
      h += '<div class="exempt-list">';
      arcs.forEach(function (a) {
        var done = a.nodes.length >= a.total;
        h += '<div class="exempt-card glass' + (done ? ' done' : '') + '">' +
          '<div class="ex-h"><div class="ex-name">' + esc(a.name) + '</div>' +
          '<div class="ex-state' + (done ? ' done' : '') + '">' + a.nodes.length + ' / ' + a.total + '</div></div>' +
          '<div class="ex-way">' + esc(a.desc) + '</div>' +
          '<div class="ex-prog dim">触发：' + esc(a.trigger) + '</div>';
        a.nodes.forEach(function (n) { h += '<div class="sched-item"><span class="nn">' + esc(n.t) + '</span></div>'; });
        if (!done) h += '<div class="sched-note dim">（还有 ' + (a.total - a.nodes.length) + ' 段没走到。多去见见这个人。）</div>';
        h += '</div>';
      });
      h += '</div>';
      return h;
    }
    if (tab === "clue") {
      h += '<div class="scene-text dim">学校不只是上课的地方。有些人把秘密，藏在了课桌、档案和走廊里。</div>';
      var cl = E.schoolCluesView();
      var got = cl.filter(function (c) { return c.got; }).length;
      h += '<div class="kv" style="margin-bottom:8px">学校线索：<b>' + got + ' / ' + cl.length + '</b></div>';
      h += '<div class="exempt-list">';
      cl.forEach(function (c) {
        h += '<div class="exempt-card glass' + (c.got ? ' done' : ' locked') + '">' +
          '<div class="ex-h"><div class="ex-name">' + (c.got ? esc(c.name) : '？？？') + '</div>' +
          '<div class="ex-state' + (c.got ? ' done' : ' lock') + '">' + (c.got ? '已掌握' : '未发现') + '</div></div>' +
          (c.got ? '<div class="ex-way">' + esc(c.text) + '</div>' : '') +
          '<div class="ex-prog dim">来源：' + esc(c.from) + '</div>' +
          '</div>';
      });
      h += '</div>';
      return h;
    }

    if (tab === "schedule") {
      h += '<div class="scene-text dim">' + esc(D.schoolTimetable.desc) + '</div>';
      var wk = E.weekSchedule();
      h += '<div class="sched-grid">';
      wk.forEach(function (d) {
        h += '<div class="sched-col glass"><div class="sched-h">' + esc(d.day) + '</div>';
        d.items.forEach(function (it) { h += '<div class="sched-item">' + esc(it) + '</div>'; });
        if (d.note) h += '<div class="sched-note dim">' + esc(d.note) + '</div>';
        h += '</div>';
      });
      h += '</div>';
      h += '<div class="kv" style="margin-top:8px">午休 12:00–14:00 ｜ 下午 14:00–17:00 放学</div>';
      return h;
    }
    if (tab === "contest") {
      h += '<div class="scene-text dim">每学期有不同的竞赛。拿一个奖，学校就会给你「特殊培养」的名义——日常考勤，从此不再是事。</div>';
      var cts = (D.contests || []).filter(function (c) { return c.term === E.termNow().id; });
      if (!cts.length) h += '<div class="muted">本' + (E.termNow().holiday ? '假期' : '学期') + '没有安排竞赛。看看别的吧。</div>';
      h += '<div class="contest-list">';
      cts.forEach(function (c) {
        var won = S.school.contestWin[c.id];
        var entered = S.school.contestsEntered[c.id];
        var prep = S.school.contestPrep[c.id] || 0;
        h += '<div class="contest-card glass' + (won ? ' won' : '') + '">' +
          '<div class="cc-name">' + esc(c.name) + '<span class="cc-subj">' + esc(c.subj) + '</span></div>' +
          '<div class="cc-intro">' + esc(c.intro) + '</div>' +
          '<div class="cc-meta">考「' + esc(c.skill) + '」≥' + c.need + ' ｜ 备战每次 ' + c.prepHours + 'h' +
          (c.entryFee ? ' ｜ 报名费 ¥' + c.entryFee : ' ｜ 免报名费') + ' ｜ 奖金 ¥' + c.prize + '</div>' +
          '<div class="cc-prep">备战 ' + prep + ' 次' + (prep >= 3 ? '（状态不错）' : prep > 0 ? '（还需练练）' : '') + '</div>' +
          '<div class="cc-acts">' +
          (won ? '<span class="sc-owned">已获奖 · 已豁免</span>' :
            (entered ?
              '<button class="mini-wear" data-contest="prep:' + c.id + '">备战（' + c.prepHours + 'h）</button>' +
              '<button class="mini-buy" data-contest="go:' + c.id + '">参赛（3h）</button>'
              : '<button class="mini-buy" data-contest="enter:' + c.id + '">报名</button>')) +
          '</div></div>';
      });
      h += '</div>';
      return h;
    }
    if (tab === "exempt") {
      h += '<div class="scene-text dim">' + esc(D.schoolRules.desc) + '</div>';
      if (st.exempt) h += '<div class="exempt-done glass">你已取得豁免：<b>' + esc(st.exemptReason) + '</b><br><span class="dim">日常考勤不再拦着你（但期末考核照旧）。</span></div>';
      h += '<div class="exempt-list">';
      (D.schoolExemptions || []).forEach(function (e) {
        var n = e.needs || {}, met = false, prog = "";
        if (n.skill) { met = (S.skills[n.skill] || 0) >= n.value; prog = esc(n.skill) + ' ' + (S.skills[n.skill] || 0).toFixed(1) + ' / ' + n.value; }
        else if (n.flag) { met = !!S.flags[n.flag]; prog = met ? '已到手' : '尚未查到（进度 ' + (S.school.principalClue || 0) + '/4）'; }
        else if (n.npc && n.money) { met = S.money >= n.money && !!S.met[n.npc]; prog = '需认识' + esc((D.npcs[n.npc] || {}).name || n.npc) + '，并有 ¥' + n.money; }
        else if (n.npc) { met = E.fav(n.npc) >= (n.fav || 0); prog = esc((D.npcs[n.npc] || {}).name || n.npc) + ' 好感 ' + fmt(E.fav(n.npc)) + '/' + (n.fav || 0); }
        else if (n.contestWin) { met = Object.keys(S.school.contestWin || {}).length >= n.contestWin; prog = '已获奖 ' + Object.keys(S.school.contestWin || {}).length + '/' + n.contestWin; }
        h += '<div class="exempt-card glass' + (met || st.exempt === e.id ? ' ok' : '') + '">' +
          '<div class="ex-name">' + esc(e.name) + '<span class="ex-kind">' + esc(e.kind) + '</span>' +
          (st.exempt === e.id ? '<span class="sc-owned">生效中</span>' : met ? '<span class="ex-met">条件已满足</span>' : '') + '</div>' +
          '<div class="ex-desc">' + esc(e.desc) + '</div>' +
          '<div class="ex-prog dim">进度：' + prog + '</div>' +
          exAction(e, met) +
          '</div>';
      });
      h += '</div>';
      return h;
    }
    // status tab
    h += '<div class="school-status glass">' +
      '<div class="ss-row"><span>平时分</span><b class="' + (st.attendScore >= 60 ? '' : 'ss-bad') + '">' + st.attendScore + ' / 100</b></div>' +
      '<div class="ss-row"><span>状态</span><b>' + (st.holiday ? "假期" : st.isSchoolDay ? "上课日" : "非上课日") + ' · ' + esc(wdNow()) + '</b></div>' +
      '<div class="ss-row"><span>今日已上</span><b class="' + (st.todayDone > 0 ? 'ss-ok' : '') + '">' + st.todayDone + ' / ' + st.todayTotal + ' 节</b></div>' +
      '<div class="ss-row"><span>本学期累计出勤</span><b>' + st.termAttended + ' 节 <span class="dim">（满勤约 ' + st.termTotal + ' 天 × ' + st.todayTotal + ' 节）</span></b></div>' +
      '<div class="ss-row"><span>本学期旷课</span><b class="' + (st.termAbsent > 0 ? 'ss-bad' : '') + '">' + st.termAbsent + ' 节</b></div>' +
      '<div class="ss-row"><span>历史累计出勤</span><b>' + st.attendedSlots + ' 节</b></div>' +
      '<div class="ss-row"><span>全勤天数</span><b>' + st.perfectDays + ' 天</b></div>' +
      (st.holiday ? '' : '<div class="ss-row"><span>距期末考核</span><b>' + st.examInDays + ' 天</b></div>') +
      '<div class="ss-row"><span>竞赛获奖</span><b>' + st.contestWin + ' 项</b></div>' +
      (st.exempt ? '<div class="ss-row"><span>考勤豁免</span><b style="color:#2f7a55">' + esc(st.exemptReason) + '</b></div>' : '') +
      '</div>';
    h += '<div class="scene-text dim">' + esc(D.schoolRules.desc) + '</div>';
    var cls = E.classNow();
    h += '<div class="kv">此刻：<b>' + (st.holiday ? "假期中" : wdNow()) + '</b>' +
      (cls ? ' · ' + esc(cls.phase === "class" ? "正在上「" + cls.subj + "」" : cls.text || "") : '') +
      (st.isSchoolDay && !st.exempt ? ' · 今日还剩 <b>' + st.todayLeft + '</b> 节未上' : '') + '</div>';
    h += '<div class="kv dim">课程表是固定的：到点就上课，不等你。上课期间可以「中途加入」；过了下课时间，这节课就错过了。</div>';
    // —— 今日课表：按节呈现，点哪节上哪节 ——
    if (!st.holiday && st.isSchoolDay && !st.exempt) {
      h += '<div class="sec-h">今日课表 · 固定钟点（每节 1 小时）</div>';
      h += '<div class="period-list">';
      (st.periods || []).forEach(function (p) {
        var tn = p.teacherName ? esc(p.teacherName) : "";
        var badge = p.type === "club" ? '<span class="pr-badge club">社团</span>'
          : p.type === "self" ? '<span class="pr-badge self">自习</span>'
          : p.type === "meeting" ? '<span class="pr-badge meet">集会</span>' : "";
        var acts;
        if (p.done) acts = '<span class="pr-state ok">已上</span>';
        else if (p.phase === "past") acts = '<span class="pr-state miss">已错过</span>';
        else if (p.phase === "future") acts = '<span class="pr-state wait">未开始</span>';
        else if (p.phase === "now") acts = '<span class="pr-acts">' +
            '<button class="act mini hl" data-act="__attend:' + p.slot + '">中途加入</button>' +
            '<button class="act mini ghost" data-act="__skip:' + p.slot + '">不去</button>' +
          '</span>';
        else acts = '<span class="pr-acts">' +
            '<button class="act mini" data-act="__attend:' + p.slot + '">上' + esc(p.subj) + '</button>' +
            '<button class="act mini ghost" data-act="__skip:' + p.slot + '">逃课</button>' +
          '</span>';
        h += '<div class="period-row' + (p.done ? ' done' : p.phase === 'past' ? ' missed' : p.phase === 'now' ? ' live' : '') + '">' +
          '<span class="pr-time">' + esc(p.time) + '</span>' +
          '<span class="pr-subj">' + esc(p.subj) + badge + (tn ? '<span class="pr-t">' + tn + '</span>' : '') + '</span>' +
          acts +
          '</div>';
        if (!p.done && p.note) h += '<div class="pr-note dim">' + esc(p.note) + '</div>';
      });
      h += '</div>';
      // 连上：只对"正在进行中"的节有意义（固定钟点下，未开始的课要等，已错过的补不回）
      var live = (st.periods || []).filter(function (p) { return p.phase === "now"; }).length;
      var future = (st.periods || []).filter(function (p) { return p.phase === "future"; }).length;
      var hint = "";
      if (live > 0) hint = "第 " + (st.periods.filter(function (p) { return p.phase === "now"; })[0].slot) + " 节正在进行，可以中途加入。";
      else if (future > 0) hint = "下一节还没到点。去别处转转，到点了再回来——课不会等你。";
      else if (st.todayLeft > 0) hint = "今天的课已经全部过点，剩下的补不回来了。";
      if (hint) h += '<div class="kv dim" style="margin-top:10px">' + esc(hint) + '</div>';
    } else {
      h += '<div class="actions">' +
        '<button class="act" disabled>' + (st.holiday ? '假期中，无需上课' : !st.isSchoolDay ? '今天不用上课' : st.exempt ? '已获考勤豁免' : '今日课已上满') + '</button>' +
        '</div>';
    }
    return h;
  }
  function tabBtn(id, label, cur) { return '<button class="tab ' + (cur === id ? "on" : "") + '" data-stab="' + id + '">' + label + '</button>'; }
  function wdNow() { return E.WK[E.weekdayOf(E.S.day)]; }
  function exAction(e, met) {
    if (e.id === "ex_relation") return '<button class="mini-wear" data-exempt="favor:' + e.needs.npc + '">去找' + esc((D.npcs[e.needs.npc] || {}).name || "") + '帮忙</button>';
    if (e.id === "ex_bribe") return '<button class="mini-buy" data-exempt="bribe">找老康买豁免（¥' + e.needs.money + '）</button>';
    if (e.id === "ex_principal") return '<button class="mini-buy" data-exempt="dig">继续查校长（2h）</button>' +
      (E.S.flags.principal_secret ? '<button class="mini-buy" data-exempt="use">出示把柄</button>' : '') +
      /* 四份证据齐了，学校这条线要有个了断 */
      (E.canSchoolFinale && E.canSchoolFinale() ? '<button class="mini-buy hl" data-exempt="finale">摊牌</button>' : '');
    if (e.id === "ex_brain") return '<span class="dim">把「脑子」练到 ' + e.needs.value + ' 即自动生效。</span>';
    if (e.id === "ex_contest") return '<button class="mini" data-stab-contest="1">去看看竞赛</button>';
    return "";
  }

  /* ---------------- 竞赛（独立视图，兼容入口） ---------------- */
  function contestHTML() { E.ui.schoolTab = "contest"; return schoolHTML(); }

  /* ---------------- 豁免（独立视图） ---------------- */
  function exemptHTML() { E.ui.schoolTab = "exempt"; return schoolHTML(); }

  /* ---------------- 要钱 ---------------- */
  function askMoneyHTML() {
    var S = E.S;
    var h = '<div class="loc-nav"><button class="mini" data-g="backloc">← 返回</button>' +
      '<span class="loc-district">向人开口</span></div>';
    h += '<div class="scene-title">开口要钱</div>';
    /* 刚开过口的结果：显示在上方，否则玩家只看见列表、看不见对方到底答了什么 */
    if (E.ui.askLine) h += '<div class="scene-text">' + nl(E.ui.askLine) + '</div>';
    h += '<div class="scene-text dim">这城里没有人是提款机。每个人自己也有房租、有人要养、有账要还。' +
      '愿不愿意给、能给多少，看的是交情，也看的是他/她这个月还剩多少。</div>';
    h += '<div class="kv">你手上的钱：<b>' + esc(E.moneyText(S.money)) + '</b></div>';
    var met = [];
    for (var id in D.npcs) { if (S.met[id] && D.npcWallet && D.npcWallet[id]) met.push(id); }
    if (!met.length) h += '<div class="muted">你还谁都不认识。</div>';
    else {
      // 能开口的排前面，其次按好感
      met.sort(function (a, b) {
        var sa = E.askMoneyState(a), sb2 = E.askMoneyState(b);
        if (sa.ok !== sb2.ok) return sa.ok ? -1 : 1;
        return E.fav(b) - E.fav(a);
      });
      h += '<div class="ask-list">';
      met.forEach(function (id) {
        var n = D.npcs[id], def = D.npcWallet[id] || {};
        var st = E.askMoneyState(id);
        var W = E.walletOf(id);
        var cashPct = Math.max(0, Math.min(100, Math.round(W.cash / Math.max(1, W.cap) * 100)));
        var allowPct = Math.max(0, Math.min(100, Math.round(E.fav(id) / Math.max(1, st.need) * 100)));
        h += '<div class="ask-card glass' + (st.ok ? ' ready' : ' locked') + '">' +
          '<div class="ask-name" style="color:' + (n.color || "var(--ink)") + '">' + esc(n.name) +
          '<span class="ask-tier">' + esc(n.title || "") + '</span></div>' +
          '<div class="ask-why">' + esc(def.nature || def.why || "") + '</div>' +
          '<div class="ask-wallet">' +
            '<div class="ask-give"><span class="dim">他/她身上的现金</span><span>¥' + Math.floor(W.cash) + ' <span class="dim">/ ¥' + Math.floor(W.cap) + '</span></span></div>' +
            '<div class="ask-bar"><i class="' + (cashPct < 25 ? "low" : "") + '" style="width:' + cashPct + '%"></i></div>' +
            '<div class="ask-give"><span class="dim">交情（开口门槛 ' + st.need + '）</span><span>' + fmt(E.fav(id)) + '</span></div>' +
            '<div class="ask-bar"><i class="' + (allowPct < 100 ? "low" : "") + '" style="width:' + allowPct + '%"></i></div>' +
            '<div class="ask-give"><span class="dim">本周已拿</span><span>¥' + (st.givenWeek || 0) + ' <span class="dim">/ 周限 ¥' + st.weekCap + '</span></span></div>' +
            '<div class="ask-give"><span class="dim">本月已拿</span><span>¥' + (st.givenMonth || 0) + ' <span class="dim">/ 月限 ¥' + st.monthCap + '</span></span></div>' +
          '</div>';
        if (st.ok) {
          h += '<div class="ask-give"><span>这次大概能给</span><b>' + esc(E.moneyText(st.amount)) + '</b></div>' +
            '<div class="ask-req dim">开口后不扣好感 —— 给的是交情。但他/她会记住。</div>' +
            '<button class="ask-cta" data-ask="' + id + '">开口</button>';
        } else {
          h += '<div class="ask-req">' + esc(st.reason || "这会儿开不了口") + '</div>' +
            '<button class="ask-cta cool" disabled>' +
            (st.cooldown === "month" ? "下个月再来" : st.cooldown === "week" ? "下周再说" : "开不了口") + '</button>';
        }
        h += '</div>';
      });
      h += '</div>';
      h += '<div class="ec-note">这座城市的经济很简单：<b>工资按月进，日子按月花，剩下的才是可以给人的。</b>' +
        '所以同一个数字，对码头工人是一个月的汗，对周太太只是一次不难看的出手——' +
        '但谁都不会一直给。钱给多了，人情就淡了；人情淡了，门就关了。</div>';
    }
    return h;
  }

  /* ---------------- 商店：添置衣物 / 买礼物 ---------------- */
  function shopHTML() {
    var S = E.S, L = D.locations[S.loc];
    var items = E.shopAt ? E.shopAt(S.loc) : [];
    var gifts = E.giftsAt ? E.giftsAt(S.loc) : [];
    var tab = E.ui.shopTab || "cloth";
    if (tab === "gift" && !gifts.length) tab = "cloth";
    var h = '<div class="loc-nav"><button class="mini" data-g="backloc">← 返回</button>' +
      '<span class="loc-district">' + esc(L ? L.name : "") + ' · ' + (tab === "gift" ? "买些小礼物" : "添置衣物") + '</span></div>';
    h += '<div class="scene-title">' + (tab === "gift" ? "挑一份心意" : "挑一件") + '</div>';
    h += '<div class="kv">你的钱：<b>¥' + S.money + '</b></div>';
    /* 刚买完的那句话（店主替你叠好、装进纸袋）以前是写在引擎里、没有任何地方读 */
    if (E.ui.shopLine) h += '<div class="ec-note">' + esc(E.ui.shopLine) + '</div>';
    if (gifts.length) {
      h += '<div class="tabs">' +
        '<button class="tabbtn' + (tab === "cloth" ? ' on' : '') + '" data-shoptab="cloth">穿在身上</button>' +
        '<button class="tabbtn' + (tab === "gift" ? ' on' : '') + '" data-shoptab="gift">送给人</button></div>';
    }
    if (tab === "cloth") {
      h += '<div class="scene-text">' + (S.loc === "mall" ? "商场的橱窗亮得晃眼。价签上那些数字，提醒你这里不属于你——但偶尔，人也该给自己添点什么。" :
        S.loc === "stalls" ? "摊位区的旧货摊什么都卖，得自己翻。" :
        S.loc === "blackmarket" ? "黑市里没人问来路。这里的衣服，也带着别人的故事。" :
        "校门口的小摊，便宜，但款式够野。") + '</div>';
      h += '<div class="shop-grid">';
      if (!items.length) h += '<div class="muted">这里没有卖衣服的。</div>';
      items.forEach(function (it) {
        var owned = (S.wardrobe || []).some(function (w) { return w.id === it.id; });
        var afford = S.money >= it.price;
        h += '<div class="shop-card glass' + (owned ? ' owned' : '') + '">' +
          '<div class="sc-name">' + esc(it.name) + '<span class="sc-slot">' + esc(it.slot) + '</span></div>' +
          '<div class="sc-desc">' + esc(it.desc) + '</div>' +
          '<div class="sc-meta">风格 <b>' + esc(it.style) + '</b> ｜ 暖' + it.warmth + ' ｜ 透' + it.breath + ' ｜ 魅力+' + it.charm + '</div>' +
          '<div class="sc-buy">' +
          (owned ? '<span class="sc-owned">已拥有</span>' :
            '<button class="act mini-buy" data-buy="' + it.id + '"' + (afford ? '' : ' disabled') + '>' + (afford ? '买下 ¥' + it.price : '钱不够 ¥' + it.price) + '</button>') +
          '</div></div>';
      });
      h += '</div>';
    } else {
      h += '<div class="scene-text">心意这东西，不看贵贱，看对不对路。送对了，事半功倍；送错了，也只是白搭。</div>';
      h += '<div class="shop-grid">';
      gifts.forEach(function (g) {
        var afford = S.money >= g.price;
        var ownedN = (S.inventory || []).filter(function (x) { return x.id === g.id; }).length;
        h += '<div class="shop-card glass">' +
          '<div class="sc-name">' + esc(g.name) + (ownedN ? '<span class="sc-slot">已有 ' + ownedN + '</span>' : '') + '</div>' +
          '<div class="sc-desc">' + esc(g.desc) + '</div>' +
          '<div class="sc-buy">' +
          '<button class="act mini-buy" data-buygift="' + g.id + '"' + (afford ? '' : ' disabled') + '>' + (afford ? '买下 ¥' + g.price : '钱不够 ¥' + g.price) + '</button>' +
          '</div></div>';
      });
      h += '</div>';
    }
    return h;
  }

  /* ---------------- 衣橱：换衣服 ---------------- */
  function wardrobeHTML() {
    var S = E.S;
    var worn = E.wornList();
    var slots = ["外套", "上装", "下装", "鞋", "配饰"];
    var stl = E.styleLabel(S.style);
    var h = '<div class="loc-nav"><button class="mini" data-g="backloc">← 返回</button>' +
      '<span class="loc-district">衣橱 · 换装</span></div>';
    h += '<div class="scene-title">你的衣橱</div>';
    // —— 顶部：当前形象 ——
    h += '<div class="wd-top">' +
      '<div class="wd-ava" style="background:linear-gradient(135deg,#b9cbe4,#c9b6e2)">' +
      esc(String(S.name || "我").slice(0, 1)) + '</div>' +
      '<div class="wd-meta">' +
        '<div><span class="wd-style">' + esc(S.style) + '</span><b>' + esc(stl) + '</b></div>' +
        '<div>保暖 <b>' + S.warmth + '</b> ｜ 透气 <b>' + S.breath + '</b> ｜ 打扮加成 <b>+' + Math.round((S.dressBonus || 0) * 100) + '%</b>' +
          ' <span class="dim">（会影响别人对你的第一反应）</span></div>' +
        '<div class="dim">衣橱共 ' + (S.wardrobe || []).length + ' 件 ｜ 穿在身上 ' + worn.length + ' 件</div>' +
      '</div></div>';
    h += '<div class="scene-text">穿什么，会被这城的人看在眼里。同一件衣服，在克瑞斯面前、在陆警官面前、在孙栀面前，都不是同一件衣服。</div>';
    // —— 按部位分栏（12 个槽位，分三块）——
    var groups = (D.wearGroups && D.wearGroups.length) ? D.wearGroups
      : [{ name: "", slots: ["外套", "上装", "下装", "鞋", "配饰"] }];
    groups.forEach(function (G) {
      h += '<div class="wd-group-h">' + esc(G.name) + '</div>';
      h += '<div class="wd-grid">';
      G.slots.forEach(function (slot) {
        var cur = S.worn[slot];
        var list = (S.wardrobe || []).filter(function (w) { return w.slot === slot; });
        h += '<div class="wd-slot">';
        h += '<div class="wd-slot-h"><span>' + esc(slot) + '：' + (cur ? '<b>' + esc(cur.name) + '</b>' : '<span class="dim">空着</span>') + '</span>' +
          (cur ? '<button class="wd-off" data-off="' + esc(slot) + '">脱下</button>' : '') + '</div>';
        if (!list.length) h += '<div class="wd-empty">（这一格还什么都没有）</div>';
        list.forEach(function (w) {
          var isOn = cur && cur.id === w.id;
          h += '<div class="wd-item' + (isOn ? ' on' : '') + '">' +
            '<div class="wd-name"><span>' + esc(w.name) + '</span>' +
            (isOn ? '<span class="wd-gift-tag">穿着中</span>' :
              '<button class="wd-wear" data-wear="' + esc(w.id) + '">换上</button>') + '</div>' +
            (w.desc ? '<div class="wd-desc">' + esc(w.desc) + '</div>' : '') +
            '<div class="wd-attrs">' +
              '<i>' + esc(w.style || "休闲") + '</i><i>暖 ' + (w.warmth || 0) + '</i><i>透 ' + (w.breath || 0) + '</i>' +
              (w.fit === 'f' ? '<i class="wd-fit">女装</i>' : w.fit === 'm' ? '<i class="wd-fit">男装</i>' : '') +
              ((w.charm || 0) ? '<i>打扮 +' + w.charm + '</i>' : '') +
              (w.from ? '<i>来自 ' + esc((D.npcs[w.from] || {}).name || w.from) + '</i>' : '') +
            '</div></div>';
        });
        h += '</div>';
      });
      h += '</div>';
    });
    /* 换装反馈在引擎里写的是 ui.wearLine，这里以前读 S.wearLine——
       两个字段名不一致，所以「对着镜子把衣服拉平」从来没显示过。 */
    if (E.ui.wearLine) h += '<div class="ec-note">' + esc(E.ui.wearLine) + '</div>';
    if (!(S.wardrobe || []).length) {
      h += '<div class="ec-note">衣橱是空的。去<b>新都心的商场</b>、<b>老市场的摊位区</b>、<b>校门口小吃街</b>或<b>黑市</b>买一件；' +
        '也有人会送——把关系处到位，衣服会自己找上门。</div>';
    }
    return h;
  }
  /* ---------------- 礼物选择 ---------------- */
  function giftPickHTML() {
    var S = E.S, id = E.ui.npc, npc = D.npcs[id];
    if (!npc) return "";
    var list = E.giftSelectable ? E.giftSelectable() : [];
    var h = '<div class="loc-nav"><button class="mini" data-npcact="backnpc">← 返回</button>' +
      '<span class="loc-district">把心意递过去</span></div>';
    h += '<div class="scene-title">送礼物给 ' + esc(npc.name) + '</div>';
    h += '<div class="kv">好感：<b>' + fmt(E.fav(id)) + '</b> ｜ 关系：<b>' + esc(E.romanceStatus(id) || "朋友") + '</b></div>';
    // 提示喜好（好感≥20 才显示线索，避免直接查表）
    if (E.isRomanceable && E.isRomanceable(id) && E.fav(id) >= 20) {
      var rm = D.romance[id];
      h += '<div class="gift-hint dim">你隐约知道，' + esc(npc.name) + '会喜欢：' + esc(rm.giftLike || "……说不准") + '（命中喜好，好感双倍）</div>';
    } else {
      h += '<div class="gift-hint dim">送对东西，比送贵东西更重要。多相处，你会慢慢摸清他/她的喜好。（命中喜好，好感双倍）</div>';
    }
    h += '<div class="shop-grid">';
    if (!list.length) h += '<div class="muted">你身上没有可送的礼物。去商场、摊位或便利店买些小心意吧。</div>';
    list.forEach(function (it) {
      var liked = E.isLikedGift && E.isLikedGift(id, it.id);
      h += '<div class="shop-card glass' + (liked ? ' liked' : '') + '">' +
        '<div class="sc-name">' + esc(it.name) + (liked ? '<span class="sc-slot liked">合心意</span>' : '') + '</div>' +
        '<div class="sc-desc">' + esc(it.desc || "") + '</div>' +
        '<div class="sc-buy"><button class="act mini-buy" data-give="' + esc(it.id) + '">送出去</button></div>' +
        '</div>';
    });
    h += '</div>';
    return h;
  }

  /* ---------------- 酒店房间（房态） ---------------- */
  function hotelRoomHTML() {
    var S = E.S, hs = S.hotelStay;
    if (!hs) return "";
    var npc = D.npcs[hs.npc];
    if (!npc) return "";
    var overdue = E.hotelRoomOverdue ? E.hotelRoomOverdue() : false;
    var pr = npc.gender === "女" ? "她" : "他";
    var h = '<div class="loc-nav"><button class="mini" data-locgoto="hotel">← 回到酒店大堂</button>' +
      '<span class="loc-district">临海酒店 · 海景房</span></div>';
    h += '<div class="scene-title" style="color:' + (npc.color || "var(--ink)") + '">房间 · 与 ' + esc(npc.name) + '</div>';
    h += '<div class="date-note">现在：' + E.fmtTime(S.minute) + ' · ' + E.WK[E.weekdayOf(S.day)] +
      ' ｜ 退房时限：次日 12:00' +
      (hs.slept ? ' ｜ <b>已共眠</b>' : '') +
      (overdue ? ' ｜ <b class="warn-tag">已过退房时间，必须退房</b>' : '') + '</div>';
    h += '<div class="scene-text">落地窗外是海，房间的隔音很好，好到像全世界只剩你们两个人。</div>';
    if (E.ui.roomLine) h += '<div class="npc-line">' + nl(E.ui.roomLine) + '</div>';
    var acts = '';
    if (!overdue) {
      acts += '<button class="act" data-hr="bath">一起洗浴 <span class="act-cost">1 小时</span></button>';
      acts += '<button class="act" data-hr="dress">换装 <span class="act-cost">半小时</span></button>';
      acts += '<button class="act" data-hr="chat">聊聊天 <span class="act-cost">1 小时</span></button>';
      acts += '<button class="act" data-hr="idle">就这样待着 <span class="act-cost">1 小时</span></button>';
      acts += hs.slept
        ? '<div class="muted">（天亮了。共眠只有一次。）</div>'
        : '<button class="act hl" data-hr="sleep">共眠 <span class="act-cost">一夜 · 好感+4</span></button>';
    }
    acts += '<button class="act' + (overdue ? ' hl' : ' ghost') + '" data-hr="leaveRoom">收拾退房</button>';
    h += '<div class="actions" style="margin-top:14px">' + acts + '</div>';
    h += '<div class="scene-text dim">' + esc(npc.name) + '在这段时间请了假——原本的行程都停了，退房后' + (pr === "她" ? "她" : "他") + '会回到自己的生活。</div>';
    return h;
  }
  function bindHotelRoom() {
    document.querySelectorAll('[data-hr]').forEach(function (b) { b.onclick = function () { E.hotelRoomAct(b.getAttribute("data-hr")); render(); }; });
    // 地点跳转：E.ui.loc 不存在，地点在 E.S.loc；走 go() 才能正确算路程/耗时
    document.querySelectorAll('[data-locgoto]').forEach(function (b) {
      b.onclick = function () { E.go(b.getAttribute("data-locgoto")); render(); };
    });
  }

  /* ---------------- 表白 ---------------- */
  function confessHTML() {
    var id = E.ui.npc, npc = D.npcs[id];
    if (!npc) return "";
    var rm = D.romance[id], c = (D.confess && D.confess[id]) || {};
    var ok = E.canConfess(id);
    var h = '<div class="loc-nav"><button class="mini" data-npcact="backnpc">← 返回</button>' +
      '<span class="loc-district">该说出口了</span></div>';
    h += '<div class="scene-title">向 ' + esc(npc.name) + ' 表白</div>';
    h += '<div class="confess-ask">' + nl(c.ask || "你想好了。有些话，再不说，就要烂在心里了。") + '</div>';
    h += '<div class="kv">好感：<b>' + fmt(E.fav(id)) + '</b> ｜ 表白线：<b>' + rm.threshold + '</b> ｜ ' +
      (ok ? '<b class="ok-tag">时机到了</b>' : '<b class="warn-tag">还差一些</b>') + '</div>';
    h += '<div class="scene-text dim">' + esc(rm.oldTag || "") + '</div>';
    h += '<div class="scene-text dim">成为恋人后，你仍可以选择别人——但每个人对此的态度不同。有些人会装作不知，有些人不会。</div>';
    h += '<div class="actions">' +
      '<button class="act hl" data-inner="confess_go">说出口</button>' +
      '<button class="act ghost" data-npcact="backnpc">再等等</button></div>';
    return h;
  }

  /* ---------------- 约会地点选择 ---------------- */
  function datePickHTML() {
    var S = E.S, id = E.ui.npc, npc = D.npcs[id];
    if (!npc) return "";
    var rm = D.romance[id], list = E.dateSpotList ? E.dateSpotList(id) : [];
    var h = '<div class="loc-nav"><button class="mini" data-npcact="backnpc">← 返回</button>' +
      '<span class="loc-district">约出来走走</span></div>';
    h += '<div class="scene-title">去哪里</div>';
    h += '<div class="scene-text dim">' + esc(rm.dateNote || "") + '</div>';
    h += '<div class="date-note">今天：' + E.fmtTime(S.minute) + ' · ' + E.WK[E.weekdayOf(S.day)] + ' · ' + S.weather +
      (E.isLover(id) ? ' ｜ 你们已经在一起了' : '') + '</div>';
    h += '<div class="spot-grid">';
    if (!list.length) h += '<div class="muted">你们还没熟到能约出去的程度。</div>';
    list.forEach(function (sp) {
      h += '<div class="spot-card glass' + (sp.open ? '' : ' locked') + (sp.like ? ' liked' : '') + '">' +
        '<div class="sp-name">' + esc(sp.name) + (sp.like ? '<span class="spot-pref" title="他/她喜欢的地方">偏爱</span>' : '') + '</div>' +
        '<div class="sp-meta dim">需要好感 ' + sp.need + ' ｜ 约 ' + E.fmtSpan(sp.hours) + '</div>' +
        (sp.open ? '<button class="act mini-buy" data-date="' + esc(sp.loc) + '">就这儿</button>'
                 : '<span class="sc-owned">' + (E.fav(id) < sp.need ? '还没到那个火候' : '不合时宜') + '</span>') +
        '</div>';
    });
    h += '</div>';
    return h;
  }

  /* ---------------- 恋爱总览 ---------------- */
  function romanceHTML() {
    var rv = E.romanceView ? E.romanceView() : { lovers: [], other: [] };
    var h = '<div class="loc-nav"><button class="mini" data-g="backloc">← 返回</button>' +
      '<span class="loc-district">你的心，和你的选择</span></div>';
    h += '<div class="scene-title">恋爱</div>';
    h += '<div class="scene-text dim">这城里的好看的人不止一个。你可以只认定一个，也可以贪心地都留在身边——只是每份在意，都要还。</div>';
    h += '<div class="kv">恋人：<b>' + rv.lovers.length + '</b> 人</div>';
    if (rv.lovers.length) {
      h += '<div class="lover-grid">';
      rv.lovers.forEach(function (r) {
        h += '<div class="lover-card glass" style="border-color:' + (r.color || "#aaa") + '">' +
          '<div class="lc-name" style="color:' + (r.color || "var(--ink)") + '">' + esc(r.name) +
          '</div>' +
          '<div class="lc-meta dim">好感 ' + fmt(r.fav) + ' ｜ 约会 ' + r.dates + ' 次</div>' +
          '<button class="mini" data-brk-begin="' + r.id + '">谈一谈</button>' +
          '</div>';
      });
      h += '</div>';
    } else {
      h += '<div class="muted">你还没有恋人。</div>';
    }
    // 可发展 / 在意中
    var others = rv.other || [];
    var cl = others.filter(function (r) { return r.canConfess; });
    if (cl.length) {
      h += '<div class="sec-h">已经可以表白的人</div><div class="lover-grid">';
      cl.forEach(function (r) {
        h += '<div class="lover-card glass can" style="border-color:' + (r.color || "#aaa") + '">' +
          '<div class="lc-name" style="color:' + (r.color || "var(--ink)") + '">' + esc(r.name) +
          '</div>' +
          '<div class="lc-meta dim">好感 ' + fmt(r.fav) + ' / ' + r.threshold + ' ｜ 约会 ' + r.dates + ' 次</div>' +
          '</div>';
      });
      h += '</div>';
    }
    var rest = others.filter(function (r) { return !r.canConfess; });
    if (rest.length) {
      h += '<div class="sec-h">还在走近的人</div><div class="lover-grid">';
      rest.forEach(function (r) {
        h += '<div class="lover-card glass dim" style="border-color:' + (r.color || "#aaa") + '">' +
          '<div class="lc-name" style="color:' + (r.color || "var(--ink)") + '">' + esc(r.name) +
          '</div>' +
          '<div class="lc-meta">好感 ' + fmt(r.fav) + ' / 表白线 ' + r.threshold + '</div>' +
          '<div class="lc-prog"><i style="width:' + Math.min(100, Math.round(r.fav / r.threshold * 100)) + '%"></i></div>' +
          '</div>';
      });
      h += '</div>';
    }
    return h;
  }

  /* 宗教痕迹：每个地方都有神留下的东西，按天轮换，不随重绘变化 */
  function faithTraceOf(loc) {
    var T = (D && D.faithTraces) || null;
    if (!T) return null;
    var MAP = {
      dock: "wo", small_dock: "wo", tidehouse: "wo",
      coast: "helan", forgehall: "helan",
      newtown: "vik", gatehouse: "vik", cityhall: "vik",
      hearth: "mara", residents: "mara",
      oldmarket: "sorn", luckhouse: "sorn", blackmarket: "sorn",
      nameless_seat: "nameless"
    };
    var god = MAP[loc];
    if (!god || !T[god] || !T[god].length) return null;
    var day = (E.S && E.S.day) || 1;
    return T[god][day % T[god].length];
  }

  function locationHTML() {
    var S = E.S, L = D.locations[S.loc];
    if (!L) return mapHTML();
    var h = '<div class="loc-nav"><button class="mini" data-g="map">← 回到地图</button>' +
      '<span class="loc-district">' + esc(E.districtName(L.district)) + '</span></div>';
    h += '<div class="scene-title">' + esc(L.name) + '</div>';
    /* 场景描写挪到左边侧栏了（见 sideHTML 的「场景」块）——
       主区域留给「这里能做什么」，不再重复一遍。 */
    /* 出不去的时候，先说清楚为什么，别让玩家去点地图白跑一趟 */
    /* 只有真被锁着才显示这句，免得旧提示串页 */
    if (E.ui.moveLine && (!E.custodyLock || E.custodyLock())) h += '<div class="kill-note">' + esc(E.ui.moveLine) + '</div>';
    /* 身上带着的病：看得见，才知道该去哪儿 */
    if (E.illOf) {
      var _il = E.illOf();
      if (_il) {
        h += '<div class="ill-tag">病：' + esc(_il.def.name) +
          '　<span class="dim">还剩 ' + Math.max(0, Math.ceil(_il.daysLeft)) + ' 天 · 该去' +
          (_il.def.dept === "asylum" ? "精神卫生中心" : "医院") + '</span></div>';
      }
    }
    /* 今日行情：只在价格真的浮动时才出现，平时不占版面 */
    if (E.priceNoteToday) {
      var _pn = E.priceNoteToday();
      if (_pn) h += '<div class="price-note">' + nl(_pn) + '</div>';
    }
    // 在场一览：认识的 → 可点开；未认识的 → 可上前搭话（偶遇认识）
    var roster = E.hereRoster ? E.hereRoster() : [];
    if (roster.length) {
      h += '<div class="here-npcs"><span class="muted">此刻在这里：</span>';
      roster.forEach(function (r) {
        h += '<button class="npc-chip ' + (r.met ? '' : 'npc-stranger') + '" data-npc="' + r.id + '" style="border-color:' + (r.color || "#aaa") + '">' +
          esc(r.name) + (r.met ? '' : ' <span class="dim">（面生）</span>') +
          (r.doing ? '<span class="chip-do">' + esc(r.doing) + '</span>' : '') + '</button>';
      });
      h += '</div>';
    } else {
      h += '<div class="muted" style="margin:6px 0">此刻这里没有你认识的人。</div>';
    }
    h += '<div class="actions">';
    L.actions.forEach(function (a) {
      /* 动作表是死的，人是活的：找人只列在场的人，社团不在时段就写明原因。
         以前这里一律照抄 D.locations[].actions，于是凌晨三点也能「找孙栀」。 */
      var inf = E.actionInfo ? E.actionInfo(a) : { name: a, hours: E.actionHours(a) };
      if (!inf) return;
      if (inf.disabled) {
        h += '<span class="act disabled">' + esc(inf.name) +
          ' <span class="act-cost">' + esc(inf.why || "现在不行") + '</span></span>';
        return;
      }
      h += '<button class="act" data-act="' + esc(a) + '">' + esc(inf.name) +
        ' <span class="act-cost">' + E.fmtSpan(inf.hours) + '</span></button>';
    });
    /* 酒店房态进行中：大堂加「回房间」入口——否则离开房间视图后就回不去了，
       房态只能一直挂着，对方会永远「请了假，在酒店房间里」（殿下遇到的正是这个）。 */
    if (S.loc === "hotel" && S.hotelStay) {
      h += '<button class="act hl" data-act="回房间">回房间 <span class="act-cost">与 ' +
        esc((D.npcs[S.hotelStay.npc] || {}).name || "那位") + '共处</span></button>';
    }
    /* 社会福利窗口：市政厅专属。
       不走 D.locations[].actions —— 那张数组会被后面的数据包重建，
       push 进去的项会悄悄消失。 */
    if (S.loc === "cityhall" && E.welfareStatus) {
      var wst = E.welfareStatus();
      var wtag = wst.tier ? ("在领：" + wst.tierName)
        : wst.stopped ? ("已停发：" + wst.stoppedReason)
        : "填表 · 面谈 · 等";
      h += '<button class="act hl" data-act="社会福利">社会福利窗口 <span class="act-cost">' + esc(wtag) + '</span></button>';
    }
    h += '</div>';

    /* —— 生活技能：在哪儿干什么 —— */
    if (E.lifeView) {
      var lv0 = E.lifeView();
      var LK = D.life || {};
      var lh = '';
      /* 学 */
      ['cook', 'craft', 'fish'].forEach(function (k) {
        var def = LK[k];
        if (!def || !def.learn) return;
        if ((def.learn.where || []).indexOf(S.loc) < 0) return;
        lh += '<button class="act" data-lifelearn="' + k + '">' +
          (k === 'cook' ? '学做饭' : k === 'craft' ? '学修东西' : '学钓鱼') +
          ' <span class="act-cost">' + def.name + ' ' + lv0[k].toFixed(1) + '/8</span></button>';
      });
      /* 做 */
      if (S.loc === 'home' || S.loc === 'restaurant') {
        ((LK.cook || {}).make || []).forEach(function (m) {
          if (lv0.cook < (m.lv || 0)) return;
          lh += '<button class="act" data-lifemake="cook:' + m.key + '">' + esc(m.name) +
            (m.cost ? ' <span class="act-cost">¥' + m.cost + '</span>' : '') + '</button>';
        });
      }
      if (S.loc === 'dockyard' || S.loc === 'warehouse') {
        ((LK.craft || {}).make || []).forEach(function (m) {
          if (lv0.craft < (m.lv || 0)) return;
          lh += '<button class="act" data-lifemake="craft:' + m.key + '">' + esc(m.name) +
            (m.cost ? ' <span class="act-cost">¥' + m.cost + '</span>' : '') + '</button>';
        });
      }
      /* 钓 */
      if (['seawalk', 'lighthouse', 'dock'].indexOf(S.loc) >= 0 && lv0.fish >= 0.1) {
        lh += '<button class="act" data-lifefish="1">钓鱼 <span class="act-cost">3 小时</span></button>';
      }
      /* 开小灶 */
      var stall = (LK.cook || {}).stall;
      if (stall && lv0.cook >= (stall.lv || 6) && (stall.site || []).indexOf(S.loc) >= 0) {
        lh += '<button class="act hl" data-lifestall="1">' + esc(stall.name) +
          ' <span class="act-cost">¥' + stall.gain[0] + '-' + stall.gain[1] + '</span></button>';
      }
      var pv = (LK.cook || {}).private;
      if (pv && lv0.cook >= (pv.lv || 7) && S.loc === 'home') {
        lh += '<button class="act hl" data-lifestall="private">' + esc(pv.name) +
          ' <span class="act-cost">¥' + pv.gain[0] + '-' + pv.gain[1] + '</span></button>';
      }
      if (lh) h += '<div class="act-group"><div class="act-group-h">手上功夫</div><div class="actions">' + lh + '</div></div>';

      /* 存着的东西：只有在家才看得到 */
      if (S.loc === 'home') {
        var bk = Object.keys(lv0.bag);
        if (bk.length) {
          var bh2 = '';
          bk.forEach(function (k2) {
            var it = lv0.bag[k2];
            if (k2 === 'dish' || k2 === 'goodDish' || k2 === 'motherDish') {
              bh2 += '<button class="act" data-lifeeat="' + k2 + '">吃「' + esc(it.name) + '」 <span class="act-cost">×' + it.n + '</span></button>';
            }
            bh2 += '<button class="act ghost" data-lifesell="' + k2 + '">卖「' + esc(it.name) + '」 <span class="act-cost">×' + it.n + '</span></button>';
          });
          h += '<div class="act-group"><div class="act-group-h">家里存着</div><div class="actions">' + bh2 + '</div></div>';
        }
      }
    }

    /* —— 教堂支线：这里还有一件事 —— */
    if (E.sideView) {
      var SMAP = { tidehouse: "wo", forgehall: "helan", gatehouse: "vik",
        hearth: "mara", luckhouse: "sorn" };
      var sg = SMAP[S.loc];
      if (sg) {
        var sv = E.sideView(sg);
        if (sv && !sv.done) {
          if (sv.canStart) {
            h += '<div class="act-group"><div class="act-group-h">这里还有一件事</div><div class="actions">' +
              '<button class="act" data-side-open="' + esc(sg) + '">' + esc(sv.name) +
              ' <span class="act-cost">' + (sv.progress + 1) + ' / ' + sv.total + '</span></button></div></div>';
          } else if (sv.why) {
            h += '<div class="act-group"><div class="act-group-h">这里还有一件事</div>' +
              '<div class="fc-why">' + esc(sv.why) + '</div></div>';
          }
        }
      }
    }

    /* —— 神殿发掘链：这人知道点东西 —— */
    if (E.chainView) {
      var CMAP = { tidehouse: "wo", forgehall: "helan", gatehouse: "vik",
        hearth: "mara", luckhouse: "sorn", nameless_seat: "nameless" };
      var cg = CMAP[S.loc];
      if (cg) {
        var cv = E.chainView(cg);
        if (cv && cv.keeper) {
          h += '<div class="keeper-box glass">' +
            '<div class="kb-name">' + esc(cv.keeper.name) + '　<span class="dim">' + esc(cv.keeper.title) + '</span></div>' +
            '<div class="kb-intro">' + nl(cv.keeper.intro) + '</div>';
          if (cv.step) {
            h += '<div class="kb-step">第 ' + (cv.progress + 1) + ' / ' + cv.total + ' 步 · ' + esc(cv.step.name) +
              (cv.needTimes ? ' <span class="dim">' + cv.times + ' / ' + cv.needTimes + '</span>' : '') + '</div>';
            if (!cv.canTalk && cv.why) h += '<div class="fc-why">' + esc(cv.why) + '</div>';
            h += '<div class="actions"><button class="act hl" data-chain="' + esc(cg) + '">' +
              esc(cv.canTalk ? "跟他说话" : "再问问") + '</button></div>';
          } else {
            h += '<div class="kb-step dim">他没有更多要说的了。</div>';
          }
          /* 闲聊：不管主线走没走完，只要熟了就都能听 */
          var iv = E.keeperIdleView ? E.keeperIdleView(cg) : null;
          if (iv && iv.hasNext) {
            h += '<div class="actions"><button class="act" data-idle="' + esc(cg) + '">' +
              esc(iv.nextName) + ' <span class="act-cost">聊两句</span></button></div>';
          }
          h += '</div>';
        }
      }
    }

    /* —— 这里好像有东西可以捡 —— */
    if (E.collectHere) {
      var ch = E.collectHere();
      if (ch && ch.length) {
        h += '<div class="act-group"><div class="act-group-h">角落里</div><div class="actions">' +
          '<button class="act" data-collect="' + esc(ch[0].item.id) + '">留意一下 <span class="act-cost">1 小时</span></button>' +
          '</div></div>';
      }
    }
    /* 在家才能看墙 */
    if (S.loc === "home" && E.collectView && E.collectView().got > 0) {
      h += '<div class="act-group"><div class="actions">' +
        '<button class="act" data-g="wall">看看墙上那些东西</button></div></div>';
    }

    /* —— 神留下的东西 —— */
    if (typeof faithTraceOf === "function") {
      var ft = faithTraceOf(S.loc);
      if (ft) {
        h += '<div class="faith-trace">' + nl(ft) + '</div>';
      }
    }

    /* —— 祂在这个地方，做着自己的事 —— */
    if (E.deathScheduleAt) {
      var ds = E.deathScheduleAt();
      if (ds) {
        var gname = (S.deathQ && S.deathQ.godName) || "祂";
        h += '<div class="keeper-box glass">' +
          '<div class="kb-name">' + esc(gname) + '　<span class="dim">' + esc(ds.doing) + '</span></div>' +
          '<div class="kb-intro">' + nl(ds.text) + '</div>' +
          '<div class="actions"><button class="act hl" data-dmeet="1">走过去</button></div>' +
          '</div>';
      }
    }

    /* —— 祂在这儿，有话要说 —— */
    if (E.deathFavReady && E.deathFavView) {
      var dfv = E.deathFavView();
      if (dfv && dfv.next && !dfv.pending) {
        h += '<div class="act-group"><div class="act-group-h">' + esc(E.S.deathQ.godName || "祂") + '在这儿</div><div class="actions">' +
          '<button class="act hl" data-dfav="1">' + esc(dfv.nextTitle) + '</button>' +
          '</div></div>';
      }
    }
    /* 带祂走走 */
    if (E.deathWalk && S.deathQ && S.deathQ.ritualDone) {
      var WL = ((D.deathFavRule || {}).walkLocs) || [];
      if (WL.indexOf(S.loc) >= 0) {
        h += '<div class="act-group"><div class="actions">' +
          '<button class="act" data-dwalk="1">带祂走一圈</button></div></div>';
      }
    }

    /* —— 随身那本没有封面的书：一章一章读 ——
       以前这本书只在数据里，玩家找不到地方读，仪式永远卡在「书还没读完」。 */
    if (E.bookView) {
      var bv = E.bookView();
      if (bv && bv.found && !bv.discarded) {
        h += '<div class="act-group"><div class="act-group-h">那本书</div><div class="actions">';
        if (bv.readAll) {
          h += '<span class="act disabled">已经读完 <span class="act-cost">最后一页是空的</span></span>';
        } else {
          h += '<button class="act" data-bookread="1">读下一章 <span class="act-cost">第 ' +
            (bv.read + 1) + ' / ' + bv.total + ' 章 · 1 小时</span></button>';
        }
        h += '</div></div>';
      }
    }

    /* —— 死神支线：这里还有没被挖出来的东西 —— */
    if (E.relicHere) {
      var rh = E.relicHere();
      if (rh) {
        h += '<div class="act-group"><div class="act-group-h">这里的某个地方</div><div class="actions">' +
          '<button class="act hl" data-relic="' + esc(rh.id) + '">找一找 <span class="act-cost">2 小时</span></button>' +
          '</div></div>';
      }
    }
    /* 第三幕：把六件东西摆开 */
    if (E.layNext && S.loc === "nameless_seat") {
      var nx = E.layNext();
      if (nx) {
        var _laid = (E.S.deathQ && E.S.deathQ.laid) || 0;
        var _owned = E.hasRelic ? E.hasRelic(nx.relic) : false;
        if (_owned) {
          h += '<div class="act-group"><div class="act-group-h">六件东西还散着</div><div class="actions">' +
            '<button class="act hl" data-lay="1">摆开下一件 <span class="act-cost">' +
            (_laid + 1) + ' / 6</span></button></div></div>';
        } else {
          /* 缺的那件：把「去哪儿找」写出来，而不是让玩家对着一句
             「这一件你还没找到」满城乱转。 */
          var rh = E.relicHint ? E.relicHint(nx.relic) : null;
          if (rh) {
            h += '<div class="act-group"><div class="act-group-h">下一件还差着 · ' + esc(rh.name) + '</div>' +
              '<div class="scene-text">' + nl(rh.where) + '</div>' +
              '<div class="kv dim">' + (rh.chainDone
                ? (rh.loc === S.loc ? '就在这儿，找一找' : '去「' + esc(rh.locName) + '」，在堂里找一找')
                : (rh.loc === S.loc
                  ? '先把' + esc(rh.keeper) + '的话问完——话没问完，他不会让你动那件东西'
                  : '先去「' + esc(rh.locName) + '」跟' + esc(rh.keeper) + '把话说完——话没问完，他不会让你动那件东西')) +
              '</div></div>';
          }
        }
      }
    }

    /* 仪式：六件齐了、夜里、人在空位。
       没到条件也得说清楚差什么——以前只在「完全能做」时才出现，
       玩家摆完东西回到这儿，看到的是一片空白，以为支线断了。 */
    if (E.ritualCanStart) {
      var rc = E.ritualCanStart();
      var _layAll = !!(S.flags && S.flags.lay_all);
      var _done = !!(E.S.deathQ && E.S.deathQ.ritualDone);
      if (rc.ok) {
        h += '<div class="act-group"><div class="act-group-h">六件东西都在这儿</div><div class="actions">' +
          '<button class="act hl" data-ritual="1">开始仪式</button></div></div>';
      } else if (S.loc === "nameless_seat" && (_layAll || _done)) {
        h += '<div class="act-group"><div class="act-group-h">六件东西都摆开了</div>' +
          '<div class="fc-why">' + esc(rc.why) + '</div>' +
          '<div class="actions"><span class="act disabled">开始仪式 <span class="act-cost">时候未到</span></span></div></div>';
      }
    }

    /* —— 灰色事业：三个地方，各有一摊事 —— */
    if (E.bizView) {
      var bizMap = { clinic: "clinic", ring: "ring", blackmarket: "fence" };
      var bizId = bizMap[S.loc];
      if (bizId) {
        var bv = E.bizView(bizId);
        if (bv) {
          var btag = bv.settled ? "站稳了" : bv.opened ? ("运营中 · " + bv.days + "/" + bv.needDays + " 天") : (bv.canOpen ? "可以开起来" : "还差一点");
          h += '<div class="act-group"><div class="act-group-h">这里有一摊事</div><div class="actions">' +
            '<button class="act hl" data-biz="' + esc(bizId) + '">' + esc(bv.name) +
            ' <span class="act-cost">' + esc(btag) + '</span></button>' +
            '</div></div>';
        }
      }
    }

    /* —— 修复链：这两处地方有活要干 ——
       不是一次点击就修好，是一个阶段一个阶段磨过去。 */
    if (E.fixView) {
      var chainId = (S.loc === "stalls") ? "unionHall" : (S.loc === "dockyard" ? "dockyard" : null);
      if (chainId) {
        var fv = E.fixView(chainId);
        if (fv) {
          h += '<div class="fix-card glass">' +
            '<div class="fc-name">' + esc(fv.name) + ' <span class="dim">' + fv.done + ' / ' + fv.total + '</span></div>';
          /* 进度点 */
          h += '<div class="fc-steps">';
          fv.steps.forEach(function (s) {
            h += '<span class="fc-dot' + (s.done ? ' on' : s.now ? ' now' : '') + '" title="' + esc(s.name) + '"></span>';
          });
          h += '</div>';
          if (fv.finished) {
            h += '<div class="fc-text">已经修好了。门开着，里面有人。</div>';
          } else {
            h += '<div class="fc-stage">第 ' + fv.stage.n + ' 步 · ' + esc(fv.stage.name) + '　<span class="dim">' + esc(fv.stage.need) + '</span></div>';
            h += '<div class="fc-text">' + nl(fv.stage.text) + '</div>';
            if (!fv.canDo) h += '<div class="fc-why">' + esc(fv.why) + '</div>';
            /* 可做的动作 */
            h += '<div class="actions">';
            if (fv.stage.key === "clean") {
              h += '<button class="act hl" data-fix="' + chainId + '">清理一遍 <span class="act-cost">2 小时 · 还剩 ' +
                (fv.cleanLeft == null ? 3 : fv.cleanLeft) + ' 遍</span></button>';
            } else if (fv.canDo) {
              h += '<button class="act hl" data-fix="' + chainId + '">' + esc(fv.stage.name) +
                (fv.stage.key === "roof" ? ' <span class="act-cost">¥2000</span>' :
                  fv.stage.key === "money" ? ' <span class="act-cost">¥3000</span>' : '') + '</button>';
            }
            /* 船坞的日常活计：修不修得好都得干 */
            if (chainId === "dockyard") {
              h += '<button class="act" data-dockshift="1">船坞短工 <span class="act-cost">3 小时 · ¥50-70</span></button>';
              if ((S.fix.dockClients || 0) < 3) {
                h += '<button class="act" data-dockclient="1">去拉个客户 <span class="act-cost">2 小时</span></button>';
              }
            }
            h += '</div>';
          }
          h += '</div>';
        }
      }
    }

    /* —— 家里：独处 / 有人来过 / 家的状态 / 扩建 ——
       这些不占事件页。回家就是这样：你先看见屋子，再看见屋里的事。 */
    if (S.loc === "home" && E.homeStatus) {
      var hs = E.homeStatus();
      if (E.ui.visitText) {
        var vn = D.npcs[E.ui.visitNpc] || {};
        h += '<div class="visit-box glass">' +
          '<div class="visit-ttl">' + esc(E.ui.visitClash ? "有人来了 · 不止一个" : E.ui.visitKind === "note" ? (vn.name || "") + "走了 · 留了话" : (vn.name || "") + "来过") + '</div>' +
          '<div class="visit-text">' + nl(E.ui.visitText) + '</div>' +
          (E.ui.visitAfter ? '<div class="visit-after dim">' + nl(E.ui.visitAfter) + '</div>' : '') +
          '</div>';
      }
      /* —— 修罗场：两个人都留下来了，只能留一个 —— */
      var cp = S.home && S.home.clashPend;
      if (cp && cp.ids && cp.ids.length) {
        h += '<div class="visit-box glass clash-box">' +
          '<div class="visit-ttl">今晚只能留一个</div>' +
          '<div class="visit-text">' + nl(E.ui.homeClashText || "") + '</div>' +
          (D.homeClash && D.homeClash.pick ? '<div class="visit-after dim">' + nl(D.homeClash.pick) + '</div>' : '') +
          '<div class="actions">';
        cp.ids.forEach(function (gid) {
          var gn = D.npcs[gid] || {};
          h += '<button class="act hl" data-clash="' + esc(gid) + '">留下' + esc(gn.name || "") + '</button>';
        });
        h += '</div></div>';
      }
      /* —— 客人在家：共同活动（只有他留宿的这晚才出现）—— */
      var gs = E.homeGuests ? E.homeGuests() : [];
      if (gs.length) {
        var g0 = D.npcs[gs[0]] || {};
        var gcfg = (E.homeStayCfg && E.homeStayCfg(gs[0])) || {};
        h += '<div class="guest-box glass">' +
          '<div class="visit-ttl">' + esc(g0.name || "") + '今晚留下</div>' +
          '<div class="guest-sub dim">' + (gcfg.leave != null
            ? '明天 ' + (gcfg.leave < 10 ? "0" : "") + gcfg.leave + ':' + ((gcfg.leaveMin || 0) < 10 ? "0" : "") + (gcfg.leaveMin || 0) + ' 走'
            : '明天早上走') + '</div>';
        if (E.ui.homeLine) h += '<div class="visit-text">' + nl(E.ui.homeLine) + '</div>';
        var acts = E.homeActList ? E.homeActList() : [];
        var ah = '';
        acts.forEach(function (a) {
          ah += '<button class="act" data-homeact="' + esc(a.key) + '">' + esc(a.name) +
            ' <span class="act-cost">' + a.hours + ' 小时</span></button>';
        });
        if (ah) h += '<div class="act-group"><div class="act-group-h">有他在</div><div class="actions">' + ah + '</div></div>';
        h += '</div>';
      }
      if (E.ui.homeText) {
        h += '<div class="solo-box">' +
          '<div class="solo-tag">' +
          (E.ui.homeKind === "memory" ? "想起来了" : E.ui.homeKind === "clue" ? "多看了一眼" : "一个人的时候") +
          '</div>' +
          '<div class="solo-text">' + nl(E.ui.homeText) + '</div></div>';
      }
      /* 家的状态 */
      var stLine = hs.stateNames.join(" · ") || "普通";
      h += '<div class="kv dim">屋子：<b>' + esc(stLine) + '</b> ｜ 清洁 ' + Math.round(hs.clean) +
        (hs.heat >= 50 ? ' ｜ <span class="warn-tag">巷口有生面孔</span>' : '') + '</div>';
      /* 扩建 */
      if (hs.canBuild && hs.canBuild.length) {
        var bh = '';
        hs.canBuild.forEach(function (rid) {
          var r = D.homeRooms[rid];
          bh += '<button class="act" data-room="' + esc(rid) + '">改出「' + esc(r.name) + '」 <span class="act-cost">¥' +
            r.price + ' · ' + esc(r.effect) + '</span></button>';
        });
        h += '<div class="act-group"><div class="act-group-h">改房子</div><div class="actions">' + bh + '</div></div>';
      }
    }
    /* —— 节日限时活动：只有节日当天、只有在这个地点，才会多出这一件 ——
       不是常驻按钮，过了今天就没了。 */
    var festsHere = (E.festivalEventsHere ? E.festivalEventsHere() : []) || [];
    if (festsHere.length) {
      var fh = '';
      festsHere.forEach(function (fe) {
        fh += '<button class="act hl" data-fest="' + esc(fe.festId) + ':' + fe.idx + '">' +
          esc(fe.act) + ' <span class="act-cost">' + esc(fe.festName) + ' · 半小时</span></button>';
      });
      h += '<div class="act-group"><div class="act-group-h">今天才有</div><div class="actions">' + fh + '</div></div>';
    }

    // —— 通用行动：按类别分组，避免一长串按钮堆在一起找不到重点 ——
    var genSchool = '', genMoney = '', genLife = '';
    // 学校
    if (L.district === "campus" || S.loc === "school") {
      var st0 = E.schoolStatus();
      var stTxt = st0.holiday ? "假期" : st0.exempt ? "已豁免" : (st0.isSchoolDay
        ? "今日已上 " + st0.todayDone + "/" + st0.todayTotal + " 节 · 本学期累计 " + st0.termAttended + " 节"
        : "今天不用上课");
      genSchool += '<button class="act" data-act="__school">学务中心 <span class="act-cost">' + esc(stTxt) + '</span></button>';
      // 按课表一节一节地呈现（固定钟点：正在上→中途加入；未开始/已错过→不可点）
      if (st0.canAttend && st0.periods) {
        st0.periods.forEach(function (p) {
          if (p.done) return;
          var tn = p.teacherName ? ' · ' + p.teacherName : '';
          if (p.phase === 'now') {
            genSchool += '<button class="act hl" data-act="__attend:' + p.slot + '">中途加入「' + esc(p.subj) + '」<span class="act-cost">正在上 ' + esc(p.time) + tn + ' · 上到下课</span></button>';
          } else if (p.phase === 'future') {
            genSchool += '<span class="act disabled">「' + esc(p.subj) + '」未开始<span class="act-cost">' + esc(p.time) + tn + '</span></span>';
          } else {
            genSchool += '<span class="act disabled">「' + esc(p.subj) + '」已错过<span class="act-cost">' + esc(p.time) + '</span></span>';
          }
        });
      }
    }
    // 钱
    var askCount = 0; for (var qid in D.npcs) { if (S.met[qid]) askCount++; }
    if (askCount) genMoney += '<button class="act" data-act="__askmoney">开口要钱 <span class="act-cost">0.5 小时</span></button>';
    var ms = E.moneySourcesHere ? E.moneySourcesHere() : [];
    ms.forEach(function (m) {
      genMoney += '<button class="act" data-act="__moneysrc:' + m.id + '">' + esc(m.name) + ' <span class="act-cost">' + E.fmtSpan(m.hours) + ' · 约¥' + m.amt[0] + '~' + m.amt[1] + '</span></button>';
    });
    genMoney += '<button class="act" data-act="__work">打工 <span class="act-cost">按工作 3~4 小时</span></button>';
    // 生活
    genLife += '<button class="act" data-act="__explore">闲逛 / 四处走走 <span class="act-cost">1 小时</span></button>';
    if (E.shopAt && E.shopAt(S.loc).length) genLife += '<button class="act" data-act="__shop">添置衣物 <span class="act-cost">按件</span></button>';
    if (E.giftsAt && E.giftsAt(S.loc).length) genLife += '<button class="act" data-act="__giftshop">买些小礼物 <span class="act-cost">按件</span></button>';
    if (S.wardrobe && S.wardrobe.length) genLife += '<button class="act" data-act="__wardrobe">换衣服</button>';
    var rc = 0; for (var rid in D.romance) if (S.met[rid]) rc++;
    if (rc) genLife += '<button class="act" data-act="__romance">恋爱 <span class="act-cost">' + (E.loverList().length ? E.loverList().length + " 位恋人" : "看看心动的对象") + '</span></button>';

    if (genSchool) h += '<div class="act-group"><div class="act-group-h">学务</div><div class="actions">' + genSchool + '</div></div>';
    if (genMoney) h += '<div class="act-group"><div class="act-group-h">生计</div><div class="actions">' + genMoney + '</div></div>';
    if (genLife) h += '<div class="act-group"><div class="act-group-h">生活</div><div class="actions">' + genLife + '</div></div>';

    // —— 离开/休整：单独一块，永远在最显眼的位置 ——
    h += '<div class="act-group"><div class="act-group-h">离开</div><div class="actions">' +
      (S.loc !== "home" ? '<button class="act" data-act="__home">回旧港区的家</button>' : '') +
      '<button class="act hl" data-act="__sleep">睡觉 <span class="act-cost">到次日清晨</span></button>' +
      '</div></div>';
    h += grayJobsHTML();
    h += dealsHTML();
    h += currentStatusHTML();
    return h;
  }

  /* ---------------- 实时动态（近况）面板：只展示当前状态，不展示历史对话 ---------------- */
  function currentStatusHTML() {
    var S = E.S, L = D.locations[S.loc];
    var here = E.hereNPCs();
    // 取最近一条“非 NPC 对话”的日志作为当前动作反馈（不显示历史对话记录）
    var now = "";
    for (var i = 0; i < S.log.length; i++) {
      var e = S.log[i];
      var kind = (typeof e === "string") ? "sys" : e.kind;
      var text = (typeof e === "string") ? e : e.text;
      if (kind !== "npc") { now = text; break; }
    }
    var h = '<div class="current-status">';
    h += '<div class="cs-head">近况 · 实时动态</div>';
    h += '<div class="cs-loc">📍 你现在在 <b>' + esc(L.name) + '</b> <span class="loc-district">· ' + esc(E.districtName(L.district)) + '</span></div>';
    /* 场景描写在左侧「场景」栏，这里只放时间/天气/在场的人/最近一条动态 */
    h += '<div class="cs-meta"><span class="cs-clock">' + E.fmtTime(S.minute) + '</span>' +
         '第' + S.day + '天 · ' + E.WK[E.weekdayOf(S.day)] +
         ' · <span class="chip">' + S.weather + '</span> · <span class="chip">' + E.seasonOf(S.day) + '</span> · <span class="chip">' + E.blockOf(S.minute) + '</span></div>';
    if (here.length) {
      h += '<div class="cs-here"><span class="muted">这里的人：</span>';
      here.forEach(function (id) { var n = D.npcs[id]; h += '<span class="cs-chip" style="border-color:' + (n.color || "#aaa") + '">' + esc(n.name) + '</span>'; });
      h += '</div>';
    }
    if (now) h += '<div class="cs-now">› ' + nl(now) + '</div>';
    h += '</div>';
    return h;
  }

  /* 外观不再拆两层（intro + look），overlapLen 没有别的用处，已随旧 UI 一起移除。 */

  function npcHTML(id) {
    var S = E.S, npc = D.npcs[id];
    if (!npc) return "";
    var f = E.fav(id), tier = E.favTier(id);
    var ambient = E.isAmbientNpc ? E.isAmbientNpc(id) : false;
    var label = tier >= 80 ? "亲密" : tier >= 60 ? "信任" : tier >= 40 ? "熟悉" : tier >= 20 ? "认识" : "陌生";
    var prof = E.npcProfile ? E.npcProfile(id) : null;
    /* 人物简介在左半侧，人物 CG 在右半侧。
       没配图时右栏根本不渲染，左栏自然占满，版面不变。 */
    var _portrait = portraitHTML(id);
    var h = '<div class="npc-head' + (_portrait ? ' with-art' : '') + '">';
    h += '<div class="npc-head-txt">';
    h += '<div class="scene-title" style="color:' + (npc.color || "var(--ink)") + '">' + esc(npc.name) + ' <span class="loc-district">· ' + esc(npc.title || "") + '</span>' +
      (ambient ? '<span class="npc-tier-badge">背景人物</span>' : '') + '</div>';
    h += '<div class="scene-text">' + nl(npc.intro || "") + '</div>';
    h += '</div>';
    if (_portrait) h += '<div class="npc-head-art">' + _portrait + '</div>';
    h += '</div>';
    h += '<div class="kv">好感：<b>' + f + '</b> ｜ 关系：<b>' + label + '</b>' + (npc.age ? ' ｜ 年龄：<b>' + npc.age + '</b>' : '') + '</div>';
    // 此刻的行踪（作息表）
    var where = E.npcLoc(id);
    var whereName = where ? ((E.placeName && E.placeName(where)) || (D.locations[where] || {}).name || "") : "";
    if (where && whereName) {
      h += '<div class="kv dim">此刻：' + esc(whereName) + (E.npcDoing(id) ? '（' + esc(E.npcDoing(id)) + '）' : '') +
        (where === S.loc ? ' <b class="here-tag">就在这里</b>' : '') + '</div>';
    } else {
      /* 作息表没排到这一段时间 —— 深夜、清晨、或者他自己也不知道去哪儿的时候。
         以前这里直接空着，玩家会以为数据坏了。 */
      var hNow = Math.floor((((S.minute % 1440) + 1440) % 1440) / 60);
      h += '<div class="kv dim">此刻：' + (hNow >= 23 || hNow < 6 ? '这个点，他大概已经回去了' : '这会儿不在这一带') + '</div>';
    }
    /* 关系台词：普通 NPC 靠这一句体现交情深了。
       恋爱对象另有一套更细的心声（loveVoice / clue / observe），
       再叠一句同义的关系台词就只是重复，所以这里跳过。 */
    var isRom = E.isRomanceable && E.isRomanceable(id);
    if (npc.fav && npc.fav[tier] && !isRom) h += '<div class="scene-text dim">' + nl(npc.fav[tier]) + '</div>';
    // —— 恋爱：可发展对象的气质与提示（普通NPC 天然不在 D.romance 中，自动跳过）——
    if (isRom) {
      var rm = D.romance[id];
      var rstat = E.romanceStatus(id);
      /* 过线之后就别再报「好感 70 / 表白线 55」了，像在算指标 */
      var _canSay = f >= rm.threshold && !(E.isLover && E.isLover(id));
      h += '<div class="romance-badge glass">' +
        (rstat ? '<span class="rb-state">' + esc(rstat) + '</span>'
               : '<span class="rb-state dim">' + (_canSay ? "有些话，可以说了" : "还没到时候") + '</span>') +
        (_canSay ? '' : '<span class="rb-fav">好感 ' + f + ' / ' + rm.threshold + '</span>') + '</div>';
      /* 外观只出现一次：长相（含走近才看得见的细处）全部写在 npc.intro 里，
         不再在下面另起一块 romance-look——同一个人不该有两块外观 UI。 */
      /* clue 挪去档案页了——它是「你记得的一件事」，
         不是「你每次见他都要先读一遍」的东西。 */
      /* 心声也移到档案了。人物页只留进度和状态。 */
    }
    // 观察：随好感层级解锁的细致描写
    /* 「你看他……」这类判断句挪去档案了。
       人物页只留能直接看见的东西——长相、在不在、能不能说话。 */
    if (E.ui.npcLine) h += '<div class="npc-line">' + nl(E.ui.npcLine) + '</div>';
    /* 「一起待会儿」现在是一页一次性事件，不再挂在页面上——
       以前它留在这儿，换个人打开还会看见上一个人的内容。 */
    /* 关系回顾（「从X到Y」+「你们之间有过」）挪去档案页了。
       人物页上堆这个，等于每次见面前先让你读一遍感情史。 */

    /* 集团身份也去档案了。它是「这个人为什么这么做」的注脚，
       不是「你今天来找他」要看的东西。 */

    /* 你可以把他关起来 —— 门槛很低，代价很重 */
    if (E.captivityCanTake && E.captivityCanTake(id)) {
      h += '<div class="disp-entry glass"><div class="de-t">你可以把他关起来。</div>' +
        '<div class="de-d dim">关几天，问清楚。不用谁同意。</div>' +
        '<button class="mini" data-cap-take="short" data-cap-npc="' + esc(id) + '">关几天</button>' +
        '<button class="mini" data-cap-take="long" data-cap-npc="' + esc(id) + '">关到他说</button>' +
        (E.captivityLevelOk && E.captivityLevelOk('forever') ? '<button class="mini" data-cap-take="forever" data-cap-npc="' + esc(id) + '">不放</button>' : '') +
        '</div>';
    }

    /* 分手之后的解释（「你们分开过」「还太近」）挪去档案。
       这里只留一个入口——想找他就点，不想找就当没看见。 */
    if (E.breakupOf && E.breakupOf(id) && !E.breakupOf(id).reconciled) {
      var _g = E.reconcileGate ? E.reconcileGate(id) : { ok: false, why: '' };
      if (_g.ok) {
        h += '<div class="act-group"><div class="act-group-h">有些话还搁着</div>' +
          '<button class="act" data-brk-open="' + esc(id) + '">去找他</button></div>';
      }
    }

    /* 处置链：他最近不太对 */
    if (E.disposalCan && E.disposalCan(id)) {
      h += '<div class="disp-entry glass"><div class="de-t">他最近不太对。</div>' +
        '<div class="de-d dim">你可以问一句。</div>' +
        '<button class="mini" data-disp-start="' + esc(id) + '">问一句</button></div>';
    } else if (E.disposalOf && E.disposalOf(id)) {
      h += '<div class="disp-entry glass"><div class="de-t">那件事，还悬着。</div>' +
        '<button class="mini" data-disp-open="' + esc(id) + '">接着说</button></div>';
    }

    // —— 行动区：分组呈现，常用操作放在最前，剧情/次要操作放后面 ——
    // 1) 日常
    var daily = '';
    daily += '<button class="act" data-npcact="chat">闲聊</button>';
    daily += '<button class="act" data-npcact="gift">送礼物</button>';
    if (E.wornList && E.wornList().length) daily += '<button class="act" data-npcact="wearReact">让' + (npc.gender === "女" ? "她" : "他") + '看看你的穿着</button>';
    daily += '<button class="act" data-npcact="profile">查看档案</button>';
    if (E.canTogether && E.canTogether(id).ok) {
      daily += '<button class="act hl" data-npcact="together">一起待会儿 <span class="act-cost">1 小时 · 好感+2</span></button>';
    }
    /* 关起来：有安全屋、里面空着、这个人是恋情角色 */
    if (E.safehouseHas && E.safehouseHas() && !E.safehouseHeld() &&
        D.loverCage && D.loverCage[id] && E.fav(id) >= 30) {
      daily += '<button class="act" data-npcact="cage">把他关起来 <span class="act-cost">安全屋 · 只有一间</span></button>';
    }
    /* 去他家：这是黑化值唯一能降下来的地方之一 */
    if (D.npcHomes && D.npcHomes[id]) {
      daily += '<button class="act" data-npcact="gohome">去他家 <span class="act-cost">1 小时 · 他会高兴一点</span></button>';
    }
    h += '<div class="act-group"><div class="act-group-h">日常</div><div class="actions">' + daily + '</div></div>';
    /* 追问：只有特定的人有话题（信息不是打听到的，是问出来的） */
    if (E.askTopicsOf) {
      var asks = E.askTopicsOf(id);
      if (asks.length) {
        var ak = '';
        asks.forEach(function (t) {
          ak += '<button class="act' + (t.id === "__parents" ? '' : ' hl') + '" data-npcask="' + esc(t.id) + '" data-npcid="' + esc(id) + '">' + esc(t.label) + '</button>';
        });
        h += '<div class="act-group"><div class="act-group-h">追问 <span class="dim">问一句 · 12 分钟</span></div><div class="actions">' + ak + '</div></div>';
      }
    }

    // 2) 关系与感情
    var rel = '';
    if (E.isRomanceable && E.isRomanceable(id)) {
      if (E.isLover(id)) {
        rel += '<button class="act hl" data-npcact="loverdaily">陪一陪</button>';
        if (E.canDate(id)) rel += '<button class="act" data-npcact="date">约出来走走 <span class="act-cost">半天</span></button>';
      } else {
        if (E.canConfess(id)) rel += '<button class="act hl" data-npcact="confess">向' + (npc.gender === "女" ? "她" : "他") + '表白</button>';
        if (E.canDate(id)) rel += '<button class="act" data-npcact="date">约出来走走 <span class="act-cost">半天</span></button>';
        else if (f < 20) rel += '<div class="muted">（再熟一些，也许能约' + (npc.gender === "女" ? "她" : "他") + '出去。）</div>';
      }
      // 酒店提议：好感达到个人门槛（低于表白线亦可，因人而异）→ 临海酒店开房
      if (E.canProposeHotel && E.canProposeHotel(id) && !S.hotelStay) {
        var hcfg = D.hotelStayCfg && D.hotelStayCfg[id];
        rel += '<button class="act hl" data-npcact="askhotel">提议去临海酒店 <span class="act-cost">1 小时 · ¥150</span></button>';
        if (hcfg && hcfg.needLover) rel += '<div class="muted">（他/她只和确定了关系的人住一间。）</div>';
      }
    }
    if (E.canAskMoney && E.canAskMoney(id)) {
      var ast = E.askMoneyState ? E.askMoneyState(id) : null;
      rel += '<button class="act hl" data-npcact="askmoney">开口要点钱 <span class="act-cost">约' + esc(E.moneyText(E.askMoneyAmount(id))) + '</span></button>';
    } else if (E.askMoneyState && D.npcWallet && D.npcWallet[id] && S.met[id]) {
      var ast2 = E.askMoneyState(id);
      if (ast2 && ast2.need && E.fav(id) >= ast2.need) {
        rel += '<div class="muted">（这时候开口，他/她大概也给不出来——' + esc(ast2.reason) + '。）</div>';
      }
    }
    if (rel) h += '<div class="act-group"><div class="act-group-h">关系</div><div class="actions">' + rel + '</div></div>';

    // 3) 剧情与支线
    var plot = '';
    if (S.loc === "principalroom" && id === "principal") plot += '<button class="act" data-npcact="digprincipal">继续追查他 <span class="act-cost">2 小时</span></button>';
    /* 信任 / 亲密事件不再做成按钮了。
       好感到了，他自己会在闲聊里说出来——那是「他愿意讲」，
       不是「你点一下让他讲」。 */
    var _fl = (E.S && E.S.flags) || {};
    var _hasTe = npc.trust_event && !_fl["te_" + id];
    var _hasIe = npc.intimate_event && !_fl["ie_" + id];
    if (_hasTe && tier >= 60) plot += '<div class="kv dim">（他好像有话想说。多聊聊。）</div>';
    if (npc.sidequest) {
      var sq = npc.sidequest, prog = S.quests[sq.name];
      if (!prog && f >= (sq.trigger_fav || 40)) plot += '<button class="act" data-npcact="startsq">开启支线：' + esc(sq.name) + '</button>';
      else if (prog && !prog.done) plot += '<button class="act" data-npcact="sq">继续支线：' + esc(sq.name) + '（' + (prog.stage + 1) + '/' + sq.nodes.length + '）</button>';
      else if (prog && prog.done) plot += '<div class="muted">支线「' + esc(sq.name) + '」已完成。</div>';
    }
    if (plot) h += '<div class="act-group"><div class="act-group-h">剧情</div><div class="actions">' + plot + '</div></div>';

    // 3.5) 穿搭：让这个人看看你现在穿的，或者当场换一件
    var wearGrp = '';
    if (E.S.wardrobe && E.S.wardrobe.length) {
      var wornNow = E.wornList();
      wearGrp += '<button class="act" data-npcact="wearReact">让他/她看看我这一身 <span class="act-cost">10 分钟</span></button>';
      // 只列"没穿在身上"的、且与当前不同的衣服，最多 6 件，避免按钮刷屏
      var cand = E.S.wardrobe.filter(function (w) {
        return !(E.S.worn[w.slot] && E.S.worn[w.slot].id === w.id);
      }).slice(0, 6);
      cand.forEach(function (w) {
        wearGrp += '<button class="act ghost" data-npcact="wear2:' + esc(w.id) + '">换上「' + esc(w.name) + '」再看他/她 <span class="act-cost">' + esc(w.style || "休闲") + '</span></button>';
      });
      if (!cand.length) wearGrp += '<div class="muted">（衣橱里没有别的可换了。去添置几件吧。）</div>';
      wearGrp += '<div class="muted">此刻：' + (wornNow.length ? wornNow.map(function (x) { return esc(x.name); }).join(" · ") : "（什么都没穿出个样子）") + '</div>';
    }
    if (wearGrp) h += '<div class="act-group"><div class="act-group-h">穿搭</div><div class="actions">' + wearGrp + '</div></div>';

    // 4) 离开（始终单独一行，醒目且不会被侧栏挡住）
    h += '<div class="actions" style="margin-top:16px"><button class="act ghost" data-npcact="leave">← 离开</button></div>';
    return h;
  }

  /* 人物档案：小传 + 隐藏往事(60) + 与主线的勾连(60) */
  function npcProfileHTML(id) {
    var npc = D.npcs[id];
    if (!npc) return "";
    var p = E.npcProfile(id);
    /* 占位符过滤：「无。她自己的事。」这类不该当成内容显示 */
    if (p) {
      ["lore", "hook", "agenda", "shadow", "friction", "lie", "bio", "observe"].forEach(function (k) {
        if (!p[k]) return;
        var v = String(p[k]).trim();
        if (/^无[。.]/.test(v) || /^没有[。.]/.test(v) || v === "无" || v === "没有") p[k] = "";
      });
    }
    var tier = p.tier;
    var ambient = E.isAmbientNpc ? E.isAmbientNpc(id) : false;
    var label = tier >= 80 ? "亲密" : tier >= 60 ? "信任" : tier >= 40 ? "熟悉" : tier >= 20 ? "认识" : "陌生";
    var h = '<div class="scene-title" style="color:' + (npc.color || "var(--ink)") + '">档案 · ' + esc(npc.name) +
      (ambient ? '<span class="npc-tier-badge">背景人物</span>' : '') + '</div>';
    h += '<div class="kv">' + esc(npc.title) + (npc.age ? ' ｜ ' + npc.age + '岁' : '') + ' ｜ 关系：<b>' + label + '</b> ｜ 好感 <b>' + p.fav + '</b></div>';
    // —— 背景人物：只给「这个人是谁」的必要信息，不摆剧情系统的空锁 ——
    if (ambient) {
      h += '<div class="arc-block"><div class="arc-block-h">人物速写</div>' + nl(p.intro || "（一个在这座城里过日子的人。）") + '</div>';
      if (npc.role) h += '<div class="arc-block"><div class="arc-block-h">身份</div>' + esc(npc.role) + '</div>';
      h += '<div class="arc-block locked"><div class="arc-block-h">关于他/她</div>这只是城里一个过日子的普通人——你可以和他/她闲聊、送点小心意，但他/她的故事不在这条主线里。</div>';
      h += '<div class="actions"><button class="act ghost" data-npcact="backnpc">返回</button></div>';
      return h;
    }
    h += '<div class="arc-block"><div class="arc-block-h">人物小传</div>' + nl(p.bio || "（还没有更多可说的。）") + '</div>';
    if (p.lore) h += '<div class="arc-block lore"><div class="arc-block-h">隐藏往事 · 信任后可见</div>' + nl(p.lore) + '</div>';
    else h += '<div class="arc-block locked"><div class="arc-block-h">隐藏往事</div>关系达到「信任」后，' + (npc.gender === "女" ? "她" : "他") + '或许会告诉你。</div>';
    if (p.hook) h += '<div class="arc-block hook"><div class="arc-block-h">与主线的牵连</div>' + nl(p.hook) + '</div>';
    else h += '<div class="arc-block locked"><div class="arc-block-h">与主线的牵连</div>信任之后，你会看清' + (npc.gender === "女" ? "她" : "他") + '在这场追查里的位置。</div>';
    /* 「此刻的你看见」删了。
       observe 那句判断和小传里的话说的是一回事（顾冬：小传写「他把所有说不出口的话
       都拧进了螺丝里」，observe 又写「每拧一下都是在说我在」），
       放在一起就是同一句话说两遍。小传已经够了。 */

    /* 分手：状态、原因、还要等多久 */
    if (E.breakupOf && E.breakupOf(id)) {
      var _bb = E.breakupOf(id);
      var _st = ((D.breakup || {}).states || {})[_bb.state] || {};
      var _rs = ((D.breakup || {}).reasons || {})[_bb.reason] || {};
      h += '<div class="arc-block"><div class="arc-block-h">你们之间的事</div>';
      h += '<div>分开的原因：' + esc(_rs.name || "说不清") + '</div>';
      if (_st.text) h += '<div class="dim" style="margin-top:6px">' + nl(_st.text) + '</div>';
      if (_bb.reconciled) {
        h += '<div class="dim" style="margin-top:6px">（又在一起了）</div>';
      } else {
        var _g2 = E.reconcileGate ? E.reconcileGate(id) : { ok: false, why: '' };
        h += '<div class="dim" style="margin-top:6px">' + esc(_g2.ok ? "也许还能谈一谈。" : _g2.why) + '</div>';
      }
      h += '</div>';
    }

    /* 关系回顾：从哪走到哪、一起经历过什么 */
    if (E.arcOf) {
      var _arc = E.arcOf(id);
      var _seen = (_arc && _arc.cracks) ? _arc.cracks.filter(function (c) { return c.seen; }) : [];
      if (_arc && _seen.length) {
        h += '<div class="arc-block"><div class="arc-block-h">你们之间</div>';
        if (_arc.axis) h += '<div class="arc-axis">' + esc(_arc.axis) + '</div>';
        h += '<div class="arc-cracks dim">' + _seen.map(function (c) { return esc(c.title); }).join(' ｜ ') + '</div></div>';
      }
    }

    /* 集团身份 */
    if (E.orgOf) {
      var _ol = E.orgOf(id);
      if (_ol) {
        h += '<div class="arc-block"><div class="arc-block-h">他是谁的人</div>' +
          '<div class="ol-name">临港集团 · ' + esc(_ol.name) + '</div>' +
          '<div class="ol-kpi dim">他要保的：' + esc(_ol.kpi || '') + '</div>' +
          '<div class="ol-why dim">' + esc(_ol.why || '') + '</div></div>';
      }
    }
    /* 「他/她的声音」整块删了。
       口头禅、忌讳、节奏——那是写角色时用的说明，不是玩家该读到的东西。
       玩家应该从他说的话里听出来，而不是被列一张表。 */
    if (p.relations) {
      var rh = '<div class="arc-block rel"><div class="arc-block-h">他/她的关系网</div>';
      for (var rid in p.relations) {
        var rn = (D.npcs[rid] && D.npcs[rid].name) || rid;
        rh += '<div class="rel-line"><b style="color:' + ((D.npcs[rid] && D.npcs[rid].color) || "var(--ink)") + '">' + esc(rn) + '</b>：' + esc(p.relations[rid]) + '</div>';
      }
      rh += '</div>';
      h += rh;
    }
    if (p.agenda) h += '<div class="arc-block agenda"><div class="arc-block-h">他/她真正想要的 · 熟悉后可见</div>' + nl(p.agenda) + '</div>';
    else h += '<div class="arc-block locked"><div class="arc-block-h">他/她真正想要的</div>关系达到「熟悉」后，你才看得出一件事：每个人都有自己的算盘。</div>';
    if (p.shadow) h += '<div class="arc-block shadow"><div class="arc-block-h">见不得光的那一面 · 信任后可见</div>' + nl(p.shadow) + '</div>';
    if (p.friction) h += '<div class="arc-block friction"><div class="arc-block-h">你们迟早要撞上的那面墙 · 亲密后可见</div>' + nl(p.friction) + '</div>';
    if (p.lie) h += '<div class="arc-block lie"><div class="arc-block-h">被你自己抓住的一句谎</div>' + nl(p.lie) + '</div>';
    if (p.schoolTie) h += '<div class="arc-block hook"><div class="arc-block-h">他/她与这所学校的牵连 · 熟悉后可见</div>' + nl(p.schoolTie) + '</div>';
    h += '<div class="actions"><button class="act ghost" data-npcact="backnpc">返回</button></div>';
    return h;
  }

  function eventHTML() {
    var ev = E.ui.event;
    if (!ev) return "";
    if (ev.type === "random" || ev.type === "chance" || ev.type === "season" || ev.type === "econev" || ev.type === "kphone") {
      var e = ev.ev;
      var title = e.title || (ev.type === "chance" ? "奇遇" : ev.type === "season" ? "时令" : ev.type === "econev" ? "生活" : ev.type === "kphone" ? "电话" : "事件");
      var bodyTxt = E.diffText ? E.diffText(e) : e.text;
      /* 先判断「以前看过没有」，再记一笔——顺序反了会永远显示已读 */
      var seenAlready = E.isRead ? E.isRead(bodyTxt) : false;
      if (E.markRead) E.markRead(bodyTxt);
      var h = '<div class="scene-title">' + title + (seenAlready ? ' <span class="read-tag">已读</span>' : '') + '</div>';
      h += '<div class="scene-text">' + nl(bodyTxt) + '</div>';
      h += '<div class="actions">';
      (e.choices || []).forEach(function (c, i) { h += '<button class="act" data-ev="' + i + '">' + esc(c.t) + '</button>'; });
      /* 看过的才给跳过：没看过的跳过等于跳剧情 */
      if (seenAlready) h += '<button class="act ghost" data-evskip="1">跳过这段（看过）</button>';
      h += '</div>';
      return h;
    }
    if (ev.type === "patrol") {
      var W = (D.wanted && D.wanted.check) || {};
      var hp = '<div class="scene-title">盘查</div>';
      hp += '<div class="scene-text">' + nl(ev.text || "") + '</div>';
      hp += '<div class="actions">';
      (W.opts || []).forEach(function (o, i) { hp += '<button class="act" data-ev="' + i + '">' + esc(o.t) + '</button>'; });
      hp += '</div>';
      return hp;
    }
    if (ev.type === "sqchoice") {
      var node = ev.node, sq = ev.sq;
      var prog0 = ev.prog || (E.S.quests && E.S.quests[sq.name]) || {};
      var total = sq.nodes.length;
      var h2 = '<div class="sq-wrap">';
      h2 += '<div class="sq-head"><div class="scene-title">' + esc(sq.name) + '</div>' +
        '<div class="sq-prog">第 ' + ((prog0.stage || 0) + 1) + ' / ' + total + ' 段</div></div>';
      /* 支线正文必须走 diffText：node.add 是叙事主体（环境/动作/没说出口的话），
         直接读 node.text 会把它整层丢掉——历史上这个 bug 让支线一直只有一句话。 */
      var nodeBody = (node.text != null ? node.text : node.t);
      if (E.diffText) {
        nodeBody = E.diffText({ text: nodeBody, add: node.add, variants: node.variants }, "text");
      }
      h2 += '<div class="scene-text">' + nl(nodeBody) + '</div>';
      h2 += '<div class="actions">';
      var opts = ev.opts && ev.opts.length ? ev.opts : node.choices.map(function (c, i) { return { idx: i, t: c.t, ok: true, why: "" }; });
      opts.forEach(function (o) {
        h2 += '<button class="act' + (o.ok ? '' : ' ghost locked') + '" data-ev="' + o.idx + '"' + (o.ok ? '' : ' disabled') + '>' +
          esc(o.t) + (o.ok ? '' : '<span class="act-cost">' + esc(o.why) + '</span>') + '</button>';
      });
      h2 += '</div></div>';
      return h2;
    }
    if (ev.type === "polity") {
      var pe = ev.ev, fac = (D.factions || {})[pe.faction];
      var hp = '<div class="sq-wrap">';
      hp += '<div class="sq-head"><div class="scene-title">' + esc(pe.title || "城里的事") + '</div>' +
        (fac ? '<div class="sq-prog" style="color:' + (fac.color || "var(--ink)") + '">' + esc(fac.short) + '</div>' : '') +
        '</div>';
      hp += '<div class="scene-text">' + nl(E.diffText ? E.diffText(pe) : pe.text) + '</div>';
      hp += '<div class="actions">';
      (ev.opts || []).forEach(function (o) {
        hp += '<button class="act' + (o.ok ? '' : ' ghost locked') + '" data-ev="' + o.idx + '"' +
          (o.ok ? '' : ' disabled') + '>' + esc(o.t) +
          (o.ok ? '' : '<span class="act-cost">' + esc(o.why) + '</span>') + '</button>';
      });
      hp += '</div></div>';
      return hp;
    }
    if (ev.type === "fork") {
      var arc = ev.arc;
      var h4 = '<div class="scene-title">抉择 · ' + esc(arc.title) + '</div>';
      h4 += '<div class="scene-text">' + nl(arc.fork.q) + '</div>';
      h4 += '<div class="actions">';
      arc.fork.options.forEach(function (o, i) { h4 += '<button class="act hl" data-ev="' + i + '">' + esc(o.t) + '</button>'; });
      h4 += '</div>';
      return h4;
    }
    if (ev.type === "gray") {
      var g = ev.g;
      var hg = '<div class="scene-title gray-title">灰色抉择 · ' + esc(g.title) + '</div>';
      hg += '<div class="scene-text">' + nl(g.text) + '</div>';
      hg += '<div class="warn-box">这一步没有正确答案。你选什么，都会失去点什么。</div>';
      hg += '<div class="actions">';
      g.options.forEach(function (o, i) { hg += '<button class="act hl" data-ev="' + i + '">' + esc(o.t) + '</button>'; });
      hg += '</div>';
      return hg;
    }
    if (ev.type === "encounter") {
      var np = D.npcs[ev.npc] || { name: "一个人", color: "var(--ink)" };
      var he = np.gender === "女" ? "她" : "他";
      var where0 = E.npcLoc(ev.npc);
      var he2 = "";
      he2 += '<div class="scene-title" style="color:' + (np.color || "var(--ink)") + '">偶遇 · ' + esc(np.name) + '</div>';
      var where0Name = where0 ? ((E.placeName && E.placeName(where0)) || (D.locations[where0] || {}).name || "") : "";
      he2 += '<div class="kv dim">' + (where0Name ? esc(where0Name) + ' ｜ ' : '') +
        E.fmtTime(E.S.minute) + ' ｜ ' + E.WK[E.weekdayOf(E.S.day)] + '</div>';
      he2 += '<div class="scene-text">' + nl(ev.text) + '</div>';
      if (ev.first) he2 += '<div class="kv dim" style="margin-top:4px">（这是你在这个地方第一次遇见' + he + '。）</div>';
      he2 += '<div class="actions">';
      he2 += '<button class="act hl" data-ev="1">上前搭话</button>';
      he2 += '<button class="act ghost" data-ev="0">装作没看见，走开</button>';
      he2 += '</div>';
      return he2;
    }
    if (ev.type === "outfitreact") {
      var on = D.npcs[ev.npc] || { name: "一个人", color: "var(--ink)" };
      var ho = '<div class="scene-title" style="color:' + (on.color || "var(--ink)") + '">' + esc(on.name) + ' 看见了你</div>';
      ho += '<div class="scene-text">' + nl(ev.text) + '</div>';
      ho += '<div class="actions"><button class="act" data-ev="0">好</button></div>';
      return ho;
    }
    if (ev.type === "confess") {
      var cn = D.npcs[ev.npc] || { name: "一个人", color: "var(--ink)" };
      var hc = '<div class="scene-title" style="color:' + (cn.color || "var(--ink)") + '">' + (ev.ok ? "在一起了" : "说出口的话") + '</div>';
      hc += '<div class="scene-text">' + nl(ev.text) + '</div>';
      if (ev.voice) hc += '<div class="confess-voice dim">' + esc(ev.voice) + '</div>';
      if (ev.ok) hc += '<div class="kv ok-tag">你们成为了恋人。' + (E.loverCount() > 1 ? '（你现在有 ' + E.loverCount() + ' 位恋人——每份在意，都要还。）' : '') + '</div>';
      hc += '<div class="actions"><button class="act" data-ev="0">好</button></div>';
      return hc;
    }
    if (ev.type === "date") {
      var dn = D.npcs[ev.npc] || { name: "一个人", color: "var(--ink)" };
      var hd = '<div class="scene-title" style="color:' + (dn.color || "var(--ink)") + '">一起走过 · ' + esc((D.dateSpots[ev.loc] || {}).name || "") + '</div>';
      hd += '<div class="scene-text">' + nl(ev.text) + '</div>';
      hd += '<div class="kv dim">好感 +10 ｜ 时间已推进</div>';
      hd += '<div class="actions"><button class="act" data-ev="0">好</button></div>';
      return hd;
    }
    if (ev.type === "favstory") {
      var fn = D.npcs[ev.npc] || { name: "一个人", color: "var(--ink)" };
      var hf = '<div class="scene-title" style="color:' + (fn.color || "var(--ink)") + '">好感剧情 · ' + esc(ev.title || "") + '</div>';
      /* 三段式：前因（他为什么会这样）→ 当下（名场面）→ 后果（他变了什么） */
      if (ev.before) hf += '<div class="arc-before">' + nl(ev.before) + '</div>';
      hf += '<div class="scene-text">' + nl(ev.text) + '</div>';
      if (ev.after) hf += '<div class="arc-after">' + nl(ev.after) + '</div>';
      if (ev.note) hf += '<div class="favstory-note dim">' + esc(ev.note) + '</div>';
      hf += '<div class="actions"><button class="act hl" data-ev="0">继续</button></div>';
      return hf;
    }
    if (ev.type === "streetask") {
      var sa = ev.ask || {};
      var hs = '<div class="scene-title">路上</div>';
      hs += '<div class="scene-text">' + nl(sa.text || "") + '</div>';
      hs += '<div class="actions">';
      hs += '<button class="act hl" data-sa="1">' + esc((sa.help || {}).t || "帮他") + '</button>';
      hs += '<button class="act ghost" data-sa="0">' + esc((sa.refuse || {}).t || "算了") + '</button>';
      hs += '</div>';
      return hs;
    }
    if (ev.type === "builderesist") {
      var br = ev.room || {};
      var bre = br.resist || {};
      var hb = '<div class="scene-title">有人来问了</div>';
      hb += '<div class="scene-text">' + nl(bre.text || "") + '</div>';
      hb += '<div class="kv dim">改「' + esc(br.name || "") + '」需要 ¥' + (br.price || 0) +
        (bre.pay ? '（再加 ¥' + bre.pay + ' 打点）' : '') + '</div>';
      hb += '<div class="actions">';
      if (bre.pay) hb += '<button class="act" data-br="pay">塞点钱过去 <span class="act-cost">¥' + bre.pay + '</span></button>';
      hb += '<button class="act hl" data-br="talk">跟他说清楚</button>';
      hb += '<button class="act ghost" data-br="ignore">不理他，照样动工</button>';
      hb += '</div>';
      return hb;
    }
    if (ev.type === "schoolfinal") {
      var sfh = '<div class="scene-title">摊牌</div>';
      sfh += '<div class="scene-text">' + nl(ev.lead) + '</div>';
      sfh += '<div class="actions">';
      ((D.schoolFinale && D.schoolFinale.options) || []).forEach(function (o, i) {
        sfh += '<button class="act hl" data-ev="' + i + '">' + esc(o.t) + '</button>';
      });
      sfh += '</div>';
      return sfh;
    }
    if (ev.type === "together") {
      var tg = D.npcs[ev.npc] || { name: "一个人", color: "var(--ink)" };
      var ht = '<div class="scene-title" style="color:' + (tg.color || "var(--ink)") + '">' +
        esc(ev.title || "一起") + '</div>';
      ht += '<div class="scene-text">' + nl(ev.text) + '</div>';
      if (ev.left > 0) ht += '<div class="kv dim">还能一起做 ' + ev.left + ' 件事。</div>';
      else ht += '<div class="kv dim">能一起做的事，都做过了。</div>';
      ht += '<div class="actions"><button class="act hl" data-ev="0">继续</button></div>';
      return ht;
    }
    if (ev.type === "relnode") {
      var rn = D.npcs[ev.npc] || { name: "一个人", color: "var(--ink)" };
      var hr = '<div class="relnode-box">' + nl(ev.text) + '</div>';
      hr += '<div class="actions"><button class="act hl" data-ev="0">嗯</button></div>';
      return hr;
    }
    if (ev.type === "echo") {
      var en = D.npcs[ev.npc] || { name: "一个人", color: "var(--ink)" };
      var tag = ev.kind === "plant" ? "" : (ev.kind === "reveal" ? "（你听说了这件事的来历）" : "（他自己说的）");
      var he = '<div class="scene-title">' + esc(ev.item || "") + (tag ? ' <span class="loc-district">' + tag + '</span>' : '') + '</div>';
      he += '<div class="scene-text">' + nl(ev.text) + '</div>';
      he += '<div class="actions"><button class="act hl" data-ev="0">记下了</button></div>';
      return he;
    }
    if (ev.type === "crack") {
      var ckn = D.npcs[ev.npc] || { name: "一个人", color: "var(--ink)" };
      var hk = '<div class="scene-title" style="color:' + (ckn.color || "var(--ink)") + '">· ' + esc(ev.title || "") + ' ·</div>';
      hk += '<div class="scene-text">' + nl(ev.text) + '</div>';
      if (ev.after) hk += '<div class="arc-after">' + nl(ev.after) + '</div>';
      hk += '<div class="actions"><button class="act hl" data-ev="0">合上这一页</button></div>';
      return hk;
    }
    if (ev.type === "ending") {
      var keys = ["追查", "等待", "放下", "离开"];
      var h3 = '<div class="scene-title">彼岸 · 你的选择</div>';
      h3 += '<div class="scene-text">潮水退去，你站在岸上。关于父母，关于这座城，你终于要自己决定。<br>这不仅是四选一——你一路结识的人、查到的线索，会决定这个结局的成色。<br>这不会结束游戏，只是你选择的一种活法。</div>';
      h3 += '<div class="actions">';
      keys.forEach(function (k, i) { h3 += '<button class="act hl" data-ev="' + i + '">' + esc(k) + '</button>'; });
      h3 += '</div>';
      return h3;
    }
    return "";
  }

  function workHTML() {
    var S = E.S, jobs = D.jobs.filter(function (j) { return j.loc === S.loc; });
    var h = '<div class="scene-title">打工 · ' + esc(D.locations[S.loc].name) + '</div>';
    if (!jobs.length) { h += '<div class="scene-text dim">这里没有你能做的工作。</div>'; }
    else {
      jobs.forEach(function (j) {
        var req = "";
        if (j.req) for (var k in j.req) req += k + "≥" + j.req[k] + " ";
        if (j.styleReq) req += "需" + j.styleReq.join("/") + "风格 ";
        var tlabel = j.type === "白" ? "白" : j.type === "灰" ? "灰" : "黑";
        h += '<div class="job-card">' +
          '<div class="job-name">' + esc(j.name) + ' <span class="job-type type-' + j.type + '">' + tlabel + '</span></div>' +
          '<div class="job-meta">主技能：' + j.skills.join("/") + ' ｜ 耗时' + (j.hours || 0) + ' 小时 ｜ 报酬¥' + j.pay + ' ｜ ' + (req || "无门槛") + '</div>' +
          '<button class="act" data-job="' + j.id + '">开始打工</button>' +
        '</div>';
      });
    }
    h += '<div class="actions"><button class="act ghost" data-job="back">返回</button></div>';
    return h;
  }

  function mapHTML() {
    var S = E.S;
    var cur = D.locations[S.loc] || {};
    var curDist = E.ui.district || cur.district || "oldharbor";
    var h = '<div class="scene-title">港城地图</div>';
    h += '<div class="scene-text dim">选择街区，再点地点进入。故事都在地点里发生——你去哪儿，就遇见谁、撞见什么事。</div>';
    // 街区网格
    h += '<div class="map">';
    D.districts.forEach(function (d) {
      var n = 0;
      for (var k in D.locations) {
        if (D.locations[k].district !== d.id) continue;
        if (E.locOpen && !E.locOpen(k)) continue;   // 没解锁的不算，也不显示
        n++;
      }
      h += '<div class="district ' + (curDist === d.id ? "active" : "") + '" data-dist="' + d.id + '">' +
        '<div class="dist-name">' + esc(d.name) + '</div><div class="dist-tone">' + esc(d.tone) + '</div>' +
        '<div class="dist-count">' + n + ' 处地点</div></div>';
    });
    h += '</div>';
    // 当前街区的地点卡片
    var locs = [];
    for (var k2 in D.locations) {
      if (D.locations[k2].district !== curDist) continue;
      /* 安全屋没到手之前，地图上不该有这个地方 */
      if (k2 === "safehouse" && !(E.safehouseHas && E.safehouseHas())) continue;
      /* 别人的办公室、公寓、铺面：认识那个人之后才出现在地图上 */
      if (E.locOpen && !E.locOpen(k2)) continue;
      locs.push(k2);
    }
    if (!locs.length) { h += '<div class="map-empty">这个街区暂时没什么可去的地方。</div>'; }
    else {
      h += '<div class="loc-grid">';
      locs.forEach(function (lid) {
        var L = D.locations[lid];
        // 该地点此刻有哪些已认识的人
        var npcsHere = [];
        for (var nid in D.npcs) { if (S.met[nid] && E.npcLoc(nid) === lid) npcsHere.push(nid); }
        var here = (S.loc === lid);
        h += '<button class="loc-card' + (here ? " cur" : "") + '" data-go="' + lid + '">' +
          '<div class="loc-name">' + esc(L.name) + (here ? '<span class="loc-here-badge">你在这里</span>' : '') + '</div>';
        if (npcsHere.length) {
          h += '<div class="loc-npc">';
          npcsHere.forEach(function (nid) {
            var n = D.npcs[nid];
            h += '<span><span class="loc-dot" style="background:' + (n.color || "#999") + '"></span>' + esc(n.name) + '</span>';
          });
          h += '</div>';
        } else {
          h += '<div class="loc-hint">此刻无人</div>';
        }
        h += '</button>';
      });
      h += '</div>';
    }
    return h;
  }

  /* 任务条目（燕云十六声式：状态章 + 标题 + 目标 + 下一步指引） */
  function questRow(t, idx) {
    var COLORS = {
      "可接取": "#c9a24e", "可推进": "#c9a24e", "现在就能触发": "#c9a24e",
      "进行中": "#6f9bb8", "后续": "#6f9bb8", "待发生": "#8a93a8",
      "已完成": "#7d8288", "未触发": "#7d8288", "？？？": "#7d8288", "备注": "#7d8288"
    };
    var c = COLORS[t.status] || "#8a93a8";
    var h = '<div class="q-item' + (t.hot ? " cur" : "") + (t.dim ? " done" : "") + '"' +
      (idx ? ' style="margin-top:8px"' : '') + '>';
    h += '<span style="display:inline-block;font-size:11px;padding:1px 7px;border-radius:9px;border:1px solid ' + c + ';color:' + c + ';margin-right:8px;white-space:nowrap">' + esc(t.status) + '</span>';
    h += '<b>' + esc(t.title || "") + '</b>' + (t.who ? ' <span class="dim">· ' + esc(t.who) + '</span>' : '');
    if (t.obj) h += '<br><span style="margin-left:2px">' + nl(t.obj) + '</span>';
    if (t.hint) h += '<br><span class="dim" style="margin-left:2px">↳ ' + nl(t.hint) + '</span>';
    if (t.go) h += '<br><span style="color:#c9a24e;margin-left:2px">▸ ' + nl(t.go) + '</span>';
    h += '</div>';
    return h;
  }

  function questHTML() {
    var S = E.S;
    var h = '<div class="scene-title">任务</div><div class="tabs">' +
      '<button class="tab ' + (E.ui.questTab === "主线" ? "on" : "") + '" data-qt="主线">主线</button>' +
      '<button class="tab ' + (E.ui.questTab === "支线" ? "on" : "") + '" data-qt="支线">支线</button>' +
      '<button class="tab ' + (E.ui.questTab === "奇遇" ? "on" : "") + '" data-qt="奇遇">奇遇</button>' +
      '<button class="tab ' + (E.ui.questTab === "线索" ? "on" : "") + '" data-qt="线索">线索</button>' +
      '<button class="tab ' + (E.ui.questTab === "关系网" ? "on" : "") + '" data-qt="关系网">关系网</button>' +
      '<button class="tab ' + (E.ui.questTab === "伏笔" ? "on" : "") + '" data-qt="伏笔">伏笔</button>' +
      '</div><div class="quest-body">';
    if (E.ui.questTab === "主线") {
      var tr = E.questTracker ? E.questTracker() : { main: [] };
      var sn = D.mainStory.stages;
      var arc = E.mainArc ? E.mainArc(S.main.stage) : null;
      if (arc) h += '<div class="arc-block cur-arc"><div class="arc-block-h">当前幕 · ' + esc(arc.title) + '</div>' + nl(arc.narration) + '</div>';
      h += '<div class="arc-track">';
      sn.forEach(function (s, i) {
        h += '<span class="arc-dot ' + (i < S.main.stage ? "done" : i === S.main.stage ? "cur" : "") + '">' + esc(s) + '</span>';
        if (i < sn.length - 1) h += '<span class="arc-link"></span>';
      });
      h += '</div>';
      h += '<div class="sec-h" style="margin-top:10px">任务清单</div>';
      tr.main.forEach(function (t, i) { h += questRow(t, i); });
      h += '<div class="q-act"><button class="act" data-q="think">整理思路（推进主线）</button></div>';
    } else if (E.ui.questTab === "支线") {
      var tr2 = E.questTracker ? E.questTracker() : { sides: [] };
      var order = { "可接取": 0, "进行中": 1, "未触发": 2, "？？？": 3, "已完成": 4 };
      var sides = tr2.sides.slice().sort(function (a, b) { return (order[a.status] || 9) - (order[b.status] || 9); });
      var active = sides.filter(function (t) { return t.status === "可接取" || t.status === "进行中"; });
      h += '<div class="dim" style="margin-bottom:8px">这座城里，有心事的人不止你一个。关系到了，他们会开口。</div>';
      if (active.length) {
        h += '<div class="sec-h">进行中 / 可接取（' + active.length + '）</div>';
        active.forEach(function (t, i) { h += questRow(t, i); });
      } else {
        h += '<div class="muted" style="margin:6px 0">暂时没有可推进的支线。多聊天、多送礼，好感到了，支线自然会找上门。</div>';
      }
      var rest = sides.filter(function (t) { return t.status !== "可接取" && t.status !== "进行中"; });
      if (rest.length) {
        h += '<div class="sec-h" style="margin-top:12px">其他</div>';
        rest.forEach(function (t, i) { h += questRow(t, i); });
      }
    } else if (E.ui.questTab === "奇遇") {
      var tr3 = E.questTracker ? E.questTracker() : { chances: [], chanceDone: 0, chanceTotal: 0 };
      h += '<div class="dim" style="margin-bottom:8px">奇遇藏在特定的时间与地点里。已撞见 ' + tr3.chanceDone + ' / ' + tr3.chanceTotal + '（只列出你认识的人相关的那部分，其余的要自己遇见）。</div>';
      var now = tr3.chances.filter(function (t) { return t.hot; });
      if (now.length) {
        h += '<div class="sec-h">就在此刻</div>';
        now.forEach(function (t, i) { h += questRow(t, i); });
      }
      var later = tr3.chances.filter(function (t) { return !t.hot; });
      if (later.length) {
        h += '<div class="sec-h" style="margin-top:12px">有迹可循（' + later.length + '）</div>';
        later.forEach(function (t, i) { h += questRow(t, i); });
      }
      if (!tr3.chances.length) h += '<div class="muted" style="margin:6px 0">还没有可循的迹。奇遇会在特定时间、地点、与特定的人相遇时悄然发生。</div>';
    } else if (E.ui.questTab === "关系网") {
      var rel = E.relationsView ? E.relationsView() : [];
      h += '<div class="dim" style="margin-bottom:8px">这座城里，人和人之间都是一笔账。认识的人越多，越能看清谁和谁在一条线上。</div>';
      if (!rel.length) h += '<div class="muted">你还谁都不认识。先去城里走走，认识几个人吧。</div>';
      else {
        rel.forEach(function (r) {
          h += '<div class="rel-card' + (r.full ? "" : " partial") + '">' +
            '<div class="rel-head"><span style="color:' + r.ac + '">' + esc(r.an) + '</span>' +
            '<span class="rel-type">' + esc(r.type) + '</span>' +
            '<span style="color:' + r.bc + '">' + esc(r.bn) + '</span></div>' +
            '<div class="rel-text">' + (r.full ? nl(r.text) : '<span class="dim">（你还没同时认识这二人，关系全貌尚未浮现。）</span>') + '</div>' +
            '</div>';
        });
      }
    } else if (E.ui.questTab === "伏笔") {
      var fs = E.foreshadowView ? E.foreshadowView() : [];
      h += '<div class="dim" style="margin-bottom:8px">有些细节你看时没在意，后来才想起——它们其实早就埋在那里了。</div>';
      if (!fs.length) h += '<div class="muted">你还没有察觉到任何埋下的细节。多收集线索吧。</div>';
      else {
        fs.forEach(function (f) {
          h += '<div class="arc-block' + (f.paid ? " hook" : "") + '"><div class="arc-block-h">' + (f.paid ? "已回收 · " : "埋下 · ") + esc(f.clue) + '</div>';
          h += '<div>' + nl(f.plantText) + '</div>';
          if (f.paid) h += '<div class="fs-payoff">↳ ' + nl(f.payoff) + '</div>';
          else h += '<div class="dim" style="margin-top:6px">（这条线还没有接上——继续查下去，它会回来的。）</div>';
          h += '</div>';
        });
      }
    } else {
      if (!S.mainClues.length) h += '<div class="muted">你还没有收集到任何关于父母下落的线索。</div>';
      else {
        var chain = E.clueChainView ? E.clueChainView() : [];
        if (chain.length) {
          chain.forEach(function (c) {
            if (!c.unlocked) return;
            h += '<div class="arc-block' + (c.items.length ? "" : " locked") + '"><div class="arc-block-h">' + esc(c.name) + ' · ' + c.items.length + ' 条</div>';
            h += '<div class="dim" style="margin-bottom:6px">' + esc(c.desc) + '</div>';
            if (c.items.length) c.items.forEach(function (it) { h += '<div class="q-item">' + nl(it) + '</div>'; });
            else h += '<div class="muted">这一环还没有线索。</div>';
            h += '</div>';
          });
        } else {
          S.mainClues.forEach(function (c) { h += '<div class="q-item">' + nl(c) + '</div>'; });
        }
      }
    }
    h += '</div><div class="actions"><button class="act ghost" data-g="backloc">返回</button></div>';
    return h;
  }

  /* 顶栏「穿搭」入口：直接进衣橱（旧版只有一个空壳菜单） */
  function outfitHTML() {
    return wardrobeHTML();
  }

  function helpHTML() {
    return '<div class="scene-title">玩法说明</div>' +
      '<div class="scene-text">' +
      '· 你扮演一名18岁的学生，父母失踪后独自在港城谋生。<br>' +
      '· <b>时间采用 24 小时制</b>：每个行为消耗真实时间（如打工 3 小时、闲聊 30 分钟、睡觉到次日清晨）。做一件事，钟表就走一段。<br>' +
      '· 左侧边栏实时显示此刻几点、你的状态、技能与每个人对你的好感。<br>' +
      '· 主界面是港城地图：先选街区，再点地点进入。<b>剧情、事件、遇见的人，都在地点里触发。</b><br>' +
      '· 状态：体力/压力/清洁/饱食过低会限制行动；灰色钱不能直接存银行。<br>' +
      '· <b>属性是活的，不是死门槛</b>：脑子越高上课平时分涨得越快；魅力越高好感涨得越快；嘴皮越滑闲聊越讨喜；体格越壮打工越值钱。技能越高，成长越快——滚雪球，但每一级都看得见。<br>' +
      '· 技能永不下降，靠打工、学习、特殊事件提升。<br>' +
      '· 结识有故事的人，提升好感解锁信任/亲密事件与支线。<br>' +
      '· 主线是你的父母下落——可追查，也可放下，永不强制。<br>' +
      '· 进度自动存档（localStorage）。本作无“游戏结束”。' +
      '</div><div class="actions"><button class="act ghost" data-g="backloc">返回</button></div>';
  }

  /* ---------------- 图：两种，三个位置 ----------------
     ① 场景图 = pixel-scene.js 现场合成的像素动态图 → 侧栏「场景」面板
        随 地点 × 天气 × 时段 × 季节 变化，不用图片文件
     ② 人物 CG = agnes 静态图 → 人物页简介右侧（左文右图）
     ③ 剧情 CG = agnes 静态图 → 事件页正文下、选项上
     各自独立降级：没配图 / node 沙箱里都返回空串，页面与无图版本一致。 */
  function sideSceneArtHTML() {
    var P = (typeof window !== "undefined") ? window.PixelScene : null;
    if (!P || !P.html || !E.S) return "";
    var S = E.S, L = D.locations ? D.locations[S.loc] : null;
    if (!L) return "";
    /* 全局空间状态优先：退相干世界 / 囚禁 会复用普通地点的 S.loc，
       必须用 mode 强制特殊构图，否则画出的是普通街区。 */
    var mode = null, captor = null, captorName = null;
    if (S.deco && S.deco.active) mode = "deco";
    else if (S.captivity && S.captivity.active) {
      mode = "captive";
      captor = S.captivity.by || null;
      if (captor && D.npcs[captor]) captorName = D.npcs[captor].name;
    }
    try {
      return P.html(S.loc, {
        weather: S.weather || "晴",
        time: E.blockOf ? E.blockOf(S.minute) : "上午",
        season: E.seasonOf ? E.seasonOf(S.day) : "春",
        district: L.district || "oldharbor",
        mode: mode,
        captor: captor,
        captorName: captorName
      });
    } catch (e) { return ""; }
  }

  function portraitHTML(id) {
    var A = (typeof window !== "undefined") ? window.Art : null;
    if (!A || !A.imgHTML || !id) return "";
    var npc = D.npcs ? D.npcs[id] : null;
    var variant = null;
    try { variant = E.blockOf && E.S ? E.blockOf(E.S.minute) : null; } catch (e) {}
    return A.imgHTML("portraits", id, { alt: npc ? npc.name : "", variant: variant });
  }

  function eventCGHTML() {
    var A = (typeof window !== "undefined") ? window.Art : null;
    if (!A || !A.imgHTMLAny) return "";
    var ev = E.ui.event || {}, ids = [];
    if (ev.id) ids.push(ev.id);
    if (ev.ev && ev.ev.id) ids.push(ev.ev.id);
    if (ev.ev && ev.ev.key) ids.push(ev.ev.key);
    /* 好感剧情没有独立 id，给两个可登记的候选 */
    if (ev.type === "favstory" && ev.npc) {
      if (ev.at != null) ids.push(ev.npc + "_" + ev.at);
      if (ev.title) ids.push(ev.npc + "_" + ev.title);
    }
    if (!ids.length) return "";
    return A.imgHTMLAny("cg", ids);
  }

  /* 剧情 CG 插在「正文之后、选项之前」。
     eventHTML() 有十几个分支各自拼 actions，逐个改太碎，
     这里在 mainHTML 层对结果做一次注入，一处覆盖全部事件类型。 */
  function injectEventCG(html) {
    var cg = eventCGHTML();
    if (!cg) return html;
    if (html.indexOf('<div class="actions">') >= 0) {
      return html.replace('<div class="actions">', cg + '<div class="actions">');
    }
    return html + cg;   /* 没有选项的纯展示事件，就接在正文后 */
  }

  /* ---------------- 外壳 ---------------- */
  function shellHTML() {
    return topbarHTML() +
      '<div class="layout"><div class="side">' + sideHTML() + '</div>' +
      '<div class="main glass">' + feedbackBar() + mainHTML() + '</div></div>';
  }

  /* 「刚刚发生了什么」——这个游戏没有日志栏，
     地点页的近况只显示非对话类，独立视图（教堂/银行/事业/典当…）什么都不显示。
     于是很多动作点完像没反应。这里统一在页面顶部给一条回音。
     自己有更强显示方式的视图（NPC 面板/事件页/学校/要钱）不重复。 */
  function feedbackBar() {
    var v = E.ui && E.ui.view;
    if (v === "npc" || v === "event" || v === "school" || v === "contest" ||
        v === "exempt" || v === "askmoney") return "";
    var line = E.ui && E.ui.lastLine;
    if (!line) return "";
    /* 地点页本来就有「近况」面板，但它故意跳过 npc 类——
       而教堂动作、"跟人搭话"恰恰都是 npc 类，于是地点页也漏。
       这里只在「最新一条是 npc」时补一条，别的交给近况面板。 */
    if (v === "location") {
      var l0 = E.S && E.S.log && E.S.log[0];
      if (!l0 || l0.kind !== "npc") return "";
    }
    return '<div class="fb-bar">' + nl(line) + '</div>';
  }

  /* ---------------- 绑定 ---------------- */
  function bindCommon() {
    /* ---- 人物关系：搜索 / 翻页 / 折叠 ---- */
    document.querySelectorAll('[data-relq]').forEach(function (inp) {
      /* ⚠️ 中文输入法：拼音还在组合里的时候 oninput 也会触发，
         这时一旦 render()，输入框被重建，组合就断了——只能打出字母。
         所以组合期间（compositionstart → compositionend）绝不重渲染，
         等组合结束、字定下来了，再搜。 */
      var composing = false;
      function applyRelSearch() {
        var v = inp.value;
        if (v === (E.ui.relQuery || "")) return;
        E.ui.relQuery = v;
        E.ui.relPage = 0;
        render();
        var again = document.querySelector('[data-relq]');
        if (again) {
          again.focus();
          try { again.setSelectionRange(v.length, v.length); } catch (e) {}
        }
      }
      inp.addEventListener('compositionstart', function () { composing = true; });
      inp.addEventListener('compositionend', function () { composing = false; applyRelSearch(); });
      inp.oninput = function (e) {
        if (composing || (e && e.isComposing)) return;   // 还在拼，别动
        applyRelSearch();
      };
    });
    document.querySelectorAll('[data-relclear]').forEach(function (b) {
      b.onclick = function () { E.ui.relQuery = ""; E.ui.relPage = 0; render(); };
    });
    document.querySelectorAll('[data-relpage]').forEach(function (b) {
      b.onclick = function () {
        var p = parseInt(b.getAttribute("data-relpage"), 10);
        if (isNaN(p) || p < 0) return;
        E.ui.relPage = p;
        render();
      };
    });
    document.querySelectorAll('[data-reltoggle]').forEach(function (b) {
      b.onclick = function () { E.ui.relOpen = !(E.ui.relOpen !== false); render(); };
    });
    /* ---- 事件页：跳过已读的那段 ---- */
    document.querySelectorAll('[data-evskip]').forEach(function (b) {
      b.onclick = function () { E.skipEvent(); render(); };
    });
    /* ---- 那本书：读下一章 ---- */
    document.querySelectorAll('[data-bookread]').forEach(function (b) {
      b.onclick = function () { if (E.bookRead) E.bookRead(); render(); };
    });
    /* ---- 家里的客人：共同活动 / 修罗场选择 ---- */
    document.querySelectorAll('[data-homeact]').forEach(function (b) {
      b.onclick = function () {
        E.homeGuestAct(b.getAttribute("data-homeact"));
        render();
      };
    });
    document.querySelectorAll('[data-clash]').forEach(function (b) {
      b.onclick = function () {
        E.homeClashChoose(b.getAttribute("data-clash"));
        render();
      };
    });
    /* ---- 物品：用掉 ---- */
    document.querySelectorAll('[data-use]').forEach(function (b) {
      b.onclick = function () {
        var i = parseInt(b.getAttribute("data-use"), 10);
        E.useItem(i);
        render();
      };
    });
    document.querySelectorAll('[data-note]').forEach(function (b) {
      b.onclick = function () {
        E.ui.noteEdit = parseInt(b.getAttribute("data-note"), 10);
        render();
      };
    });
    document.querySelectorAll('[data-notesave]').forEach(function (b) {
      b.onclick = function () {
        var slot = parseInt(b.getAttribute("data-notesave"), 10);
        var inp = document.querySelector('[data-noteinput="' + slot + '"]');
        E.setSaveNote(slot, inp ? inp.value : "");
        E.ui.noteEdit = null;
        render();
      };
    });
    document.querySelectorAll('[data-notecancel]').forEach(function (b) {
      b.onclick = function () { E.ui.noteEdit = null; render(); };
    });
    /* ---- 存档页：存 / 读 / 删 ---- */
    document.querySelectorAll('[data-save]').forEach(function (b) {
      b.onclick = function () {
        var slot = parseInt(b.getAttribute("data-save"), 10);
        var has = (E.listSaves() || []).some(function (r) { return r.slot === slot && r.exists; });
        if (has && !confirm("覆盖存档 " + slot + "？这个槽里原来的进度会没有。")) return;
        E.saveSlot(slot);
        render();
      };
    });
    document.querySelectorAll('[data-load]').forEach(function (b) {
      b.onclick = function () {
        var slot = parseInt(b.getAttribute("data-load"), 10);
        if (!confirm("读取存档 " + (slot === 0 ? "（自动存档）" : slot) + "？当前的进度没存就没了。")) return;
        if (E.loadSlot(slot)) { E.ui.view = "location"; }
        render();
      };
    });
    document.querySelectorAll('[data-del]').forEach(function (b) {
      b.onclick = function () {
        var slot = parseInt(b.getAttribute("data-del"), 10);
        if (!confirm("删除存档 " + slot + "？删了就找不回来了。")) return;
        E.deleteSave(slot);
        render();
      };
    });

    // 侧边栏人物关系：点谁都能打开谁的页面
    document.querySelectorAll('.rel-row[data-npc]').forEach(function (b) {
      /* 走 tryMeet：点一个「未交谈」的人，就是第一次搭话（顺便记成认识） */
      b.onclick = function () { (E.tryMeet || E.openNPC)(b.getAttribute("data-npc")); render(); };
    });
    document.querySelectorAll('[data-g]').forEach(function (b) {
      b.onclick = function () {
        var g = b.getAttribute("data-g");
        if (g === "map") { E.ui.view = "map"; if (D.locations[E.S.loc]) E.ui.district = D.locations[E.S.loc].district; }
        else if (g === "quest") { E.ui.view = "quest"; E.ui.questTab = "主线"; }
        else if (g === "polity") E.ui.view = "polity";
        else if (g === "outfit") E.ui.view = "wardrobe";
        else if (g === "school") { E.ui.view = "school"; E.ui.schoolTab = E.ui.schoolTab || "status"; }
        else if (g === "help") E.ui.view = "help";
        else if (g === "saves") { E.ui.view = "saves"; }
        else if (g === "items") { E.ui.view = "items"; }
        else if (g === "backloc") E.ui.view = (E.ui.view === "saves") ? "location" : "map";
        render();
      };
    });
    // 学务页签
    document.querySelectorAll('[data-stab]').forEach(function (b) {
      b.onclick = function () { E.ui.view = "school"; E.setSchoolTab(b.getAttribute("data-stab")); render(); };
    });
    // 竞赛操作
    document.querySelectorAll('[data-contest]').forEach(function (b) {
      b.onclick = function () {
        var v = b.getAttribute("data-contest"), i = v.indexOf(":");
        var op = v.slice(0, i), cid = v.slice(i + 1);
        if (op === "enter") E.enterContest(cid);
        else if (op === "prep") E.prepContest(cid);
        else if (op === "go") E.competeContest(cid);
        render();
      };
    });
    // 豁免操作
    document.querySelectorAll('[data-exempt]').forEach(function (b) {
      b.onclick = function () {
        var v = b.getAttribute("data-exempt"), i = v.indexOf(":");
        var op = i < 0 ? v : v.slice(0, i), arg = i < 0 ? "" : v.slice(i + 1);
        if (op === "favor") E.askTeacherFavor(arg);
        else if (op === "bribe") E.buyExemption();
        else if (op === "dig") E.digPrincipal();
        else if (op === "use") E.usePrincipalSecret();
        else if (op === "finale") E.openSchoolFinale();
        render();
      };
    });
    // 银行
    document.querySelectorAll('[data-bank]').forEach(function (b) {
      b.onclick = function () {
        var k = b.getAttribute('data-bank');
        if (k === 'repay' && E.bankRepay) E.bankRepay();
        render();
      };
    });
    document.querySelectorAll('[data-bankdep]').forEach(function (b) {
      b.onclick = function () { if (E.bankDeposit) E.bankDeposit(+b.getAttribute('data-bankdep')); render(); };
    });
    document.querySelectorAll('[data-bankwd]').forEach(function (b) {
      b.onclick = function () { if (E.bankWithdraw) E.bankWithdraw(+b.getAttribute('data-bankwd')); render(); };
    });
    document.querySelectorAll('[data-bankloan]').forEach(function (b) {
      b.onclick = function () { if (E.bankBorrow) E.bankBorrow(b.getAttribute('data-bankloan')); render(); };
    });
    document.querySelectorAll('[data-bankaudit]').forEach(function (b) {
      b.onclick = function () { if (E.bankAudit) E.bankAudit(); render(); };
    });
    /* 「去看看那张桌子」——引擎里 docLastLook 一直都有，只是这个按钮从没绑过 */
    document.querySelectorAll('[data-docact]').forEach(function (b) {
      b.onclick = function () {
        if (b.getAttribute("data-docact") === "last" && E.docLastLook) E.docLastLook();
        render();
      };
    });
    // 灰活
    document.querySelectorAll('[data-grayjob]').forEach(function (b) {
      b.onclick = function () { if (E.grayJobTake) E.grayJobTake(b.getAttribute('data-grayjob')); render(); };
    });
    // 主线路线选择
    document.querySelectorAll('[data-route]').forEach(function (b) {
      b.onclick = function () {
        if (E.chooseRoute) E.chooseRoute(b.getAttribute("data-route"));
        render();
      };
    });
    document.querySelectorAll('[data-stab-contest]').forEach(function (b) {
      b.onclick = function () { E.ui.view = "school"; E.setSchoolTab("contest"); render(); };
    });
    // 要钱
    document.querySelectorAll('[data-ask]').forEach(function (b) {
      b.onclick = function () { E.askMoney(b.getAttribute("data-ask")); render(); };
    });
  }
  function flash(msg) {
    var t = document.createElement("div");
    t.textContent = msg;
    t.style.cssText = "position:fixed;left:50%;top:18px;transform:translateX(-50%);padding:8px 18px;background:rgba(40,30,70,.8);color:#fff;border-radius:20px;font-size:13px;z-index:50;backdrop-filter:blur(8px)";
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 1400);
  }
  function bindView() {
    var v = E.ui.view;
    if (v === "location") bindLocation();
    else if (v === "hotelroom") bindHotelRoom();
    else if (v === "npc") bindNPC();
    else if (v === "npcprofile") bindNPC();
    else if (v === "npcHome") bindNPC();
    else if (v === "safehouse") bindSafehouse();
    else if (v === "event") bindEvent();
    else if (v === "work") bindWork();
    else if (v === "map") bindMap();
    else if (v === "quest") bindQuest();
    else if (v === "outfit") bindOutfit();
    else if (v === "shop") bindShop();
    else if (v === "wardrobe") bindWardrobe();
    // 商店 / 衣橱按钮可能出现在任何视图（如地点页的「买衣服」）→ 兜底绑定。
    // 但要排除已经绑过的两种视图，否则同一次渲染会重复挂两遍 onclick。
    if (v !== "shop" && v !== "wardrobe") { bindShop(); bindWardrobe(); }
    // 表白确认
    document.querySelectorAll('[data-inner]').forEach(function (b) {
      b.onclick = function () {
        var v2 = b.getAttribute("data-inner");
        if (v2 === "confess_go") E.confess();
        render();
      };
    });

    /* ⚠️ 这一条是修「按钮点不动」的。
       bindLocation() 里除了地点页的按钮，还塞着教堂执事、死神支线、收藏墙、
       退相干、处置链、分手复合、囚禁这几个页面的全部绑定。
       但上面那句 `if (v === "location")` 把它们全挡在门外——
       结果是：那些页面能画出来，但所有按钮都没有 onclick。
       绑定是幂等的（同一个元素重复赋值同一个 onclick，不会触发两次），
       所以这里补跑一次全量绑定，代价只有几十次 querySelectorAll。 */
    if (v !== "location") bindLocation();

    /* 人身自由被限制时：所有「去哪儿」的按钮都锁住。
       引擎那边 go() 已经会拦，这里是把话说在前面，别让玩家白点。 */
    if (E.freedomLock) {
      var lk = E.freedomLock();
      if (lk) {
        var _navs = [].slice.call(document.querySelectorAll('[data-g]'))
          .concat([].slice.call(document.querySelectorAll('[data-go]')));
        _navs.forEach(function (btn) {
          btn.classList.add('dim');
          btn.onclick = function () { E.ui.moveLine = lk.text; render(); };
        });
      }
    }
  }
  function bindShop() {
    document.querySelectorAll('[data-buy]').forEach(function (b) {
      b.onclick = function () { E.buyItem(b.getAttribute("data-buy")); render(); };
    });
    document.querySelectorAll('[data-buygift]').forEach(function (b) {
      b.onclick = function () { E.buyGift(b.getAttribute("data-buygift")); render(); };
    });
    document.querySelectorAll('[data-shoptab]').forEach(function (b) {
      b.onclick = function () { E.ui.shopTab = b.getAttribute("data-shoptab"); render(); };
    });
    document.querySelectorAll('[data-give]').forEach(function (b) {
      b.onclick = function () { E.giveGift(E.ui.npc, b.getAttribute("data-give")); render(); };
    });
    document.querySelectorAll('[data-date]').forEach(function (b) {
      b.onclick = function () { E.goDate(E.ui.npc, b.getAttribute("data-date")); render(); };
    });
    document.querySelectorAll('[data-breakup]').forEach(function (b) {
      b.onclick = function () { if (E.breakupBegin) E.breakupBegin(b.getAttribute('data-brk-begin')); render(); };
    });
  }
  function bindWardrobe() {
    document.querySelectorAll('[data-wear]').forEach(function (b) {
      b.onclick = function () { E.wearItem(b.getAttribute("data-wear")); render(); };
    });
    document.querySelectorAll('[data-off]').forEach(function (b) {
      b.onclick = function () { E.takeOff(b.getAttribute("data-off")); render(); };
    });
  }
  function bindLocation() {
    document.querySelectorAll('[data-deal]').forEach(function (b) {
      b.onclick = function () { E.grayDealTake(b.getAttribute('data-deal')); render(); };
    });
    // 地点页 NPC 名片：未认识的（面生）→ 上前认识（tryMeet：标记认识+初见+好感+5）；
    // 已认识的 → 直接打开。此前绑的是 openNPC，陌生人永远无法被正式认识（S.met 一直为 false），
    // 导致绝大多数 NPC「遇不到」——这是系统性 Bug。
    document.querySelectorAll('[data-npc]').forEach(function (b) { b.onclick = function () { E.meet(b.getAttribute("data-npc")); render(); }; });
    document.querySelectorAll('[data-act]').forEach(function (b) { b.onclick = function () { E.act(b.getAttribute("data-act")); render(); }; });
    /* 节日限时活动 */
    document.querySelectorAll('[data-fest]').forEach(function (b) {
      b.onclick = function () {
        var v = b.getAttribute("data-fest"), i = v.indexOf(":");
        if (i < 0) return;
        if (E.festivalAct) E.festivalAct(v.slice(0, i), parseInt(v.slice(i + 1), 10));
        render();
      };
    });
    /* 社会福利窗口 */
    document.querySelectorAll('[data-wel]').forEach(function (b) {
      b.onclick = function () {
        var v = b.getAttribute("data-wel");
        if (v === "start") { E.welfareStart(); }
        else if (v === "page") { E.welfareFormNext(); }
        else if (v === "again") { E.welfareEmergencyAgain(); }
        else if (v === "refund") { E.welfareRefund(); }
        else if (v === "leave") { if (E.welfareLeave) E.welfareLeave(); else E.ui.view = "location"; }
        else if (v.indexOf("ans:") === 0) {
          var parts = v.split(":");
          E.welfareAnswer(parseInt(parts[1], 10), parseInt(parts[2], 10));
        }
        render();
      };
    });
    /* 改房子 */
    document.querySelectorAll('[data-room]').forEach(function (b) {
      b.onclick = function () { if (E.startBuildRoom) E.startBuildRoom(b.getAttribute("data-room")); render(); };
    });
    /* 扩建阻力：直接按动作名走，不依赖按钮顺序 */
    document.querySelectorAll('[data-br]').forEach(function (b) {
      b.onclick = function () {
        var ev = E.ui.event;
        if (ev && ev.type === "builderesist" && E.resolveBuildResist) {
          E.resolveBuildResist(ev.rid, b.getAttribute("data-br"));
        }
        render();
      };
    });
    /* 街头求助：帮 / 不帮 */
    document.querySelectorAll('[data-sa]').forEach(function (b) {
      b.onclick = function () {
        if (E.streetAskChoose) E.streetAskChoose(b.getAttribute("data-sa") === "1");
        render();
      };
    });
    /* 生活技能 */
    document.querySelectorAll('[data-lifelearn]').forEach(function (b) {
      b.onclick = function () { if (E.lifeLearn) E.lifeLearn(b.getAttribute('data-lifelearn')); render(); };
    });
    document.querySelectorAll('[data-lifemake]').forEach(function (b) {
      b.onclick = function () {
        var v = b.getAttribute('data-lifemake').split(':');
        if (E.lifeMake) E.lifeMake(v[0], v[1]);
        render();
      };
    });
    document.querySelectorAll('[data-lifefish]').forEach(function (b) {
      b.onclick = function () { if (E.lifeFish) E.lifeFish(); render(); };
    });
    document.querySelectorAll('[data-lifeeat]').forEach(function (b) {
      b.onclick = function () { if (E.lifeEat) E.lifeEat(b.getAttribute('data-lifeeat')); render(); };
    });
    document.querySelectorAll('[data-lifesell]').forEach(function (b) {
      b.onclick = function () { if (E.lifeSell) E.lifeSell(b.getAttribute('data-lifesell')); render(); };
    });
    document.querySelectorAll('[data-lifestall]').forEach(function (b) {
      b.onclick = function () { if (E.lifeStall) E.lifeStall(b.getAttribute('data-lifestall')); render(); };
    });

    /* 教堂 */
    document.querySelectorAll('[data-ctab]').forEach(function (b) {
      b.onclick = function () { E.ui.churchTab = b.getAttribute('data-ctab'); render(); };
    });
    document.querySelectorAll('[data-ct]').forEach(function (b) {
      b.onclick = function () {
        var v = b.getAttribute('data-ct');
        var amt = parseInt(v.replace('donate', ''), 10) || 10;
        if (E.churchDonate) E.churchDonate(amt);
        render();
      };
    });
    document.querySelectorAll('[data-crt]').forEach(function (b) {
      b.onclick = function () { if (E.churchRite) E.churchRite(b.getAttribute('data-crt')); render(); };
    });
    document.querySelectorAll('[data-clead]').forEach(function (b) {
      b.onclick = function () { if (E.churchLead) E.churchLead(); render(); };
    });
    document.querySelectorAll('[data-cpr]').forEach(function (b) {
      b.onclick = function () { if (E.churchPreach) E.churchPreach(b.getAttribute('data-cpr')); render(); };
    });
    document.querySelectorAll('[data-chost]').forEach(function (b) {
      b.onclick = function () { if (E.churchHost) E.churchHost(b.getAttribute('data-chost')); render(); };
    });
    document.querySelectorAll('[data-csp]').forEach(function (b) {
      b.onclick = function () { E.ui.churchTab = b.getAttribute('data-csp'); render(); };
    });
    document.querySelectorAll('[data-ccf]').forEach(function (b) {
      b.onclick = function () { if (E.churchConfess) E.churchConfess(); render(); };
    });
    document.querySelectorAll('[data-cf]').forEach(function (b) {
      b.onclick = function () { if (E.churchConfessChoose) E.churchConfessChoose(b.getAttribute('data-cf')); render(); };
    });
    document.querySelectorAll('[data-csp-ch]').forEach(function (b) {
      b.onclick = function () {
        var k = b.getAttribute('data-csp-ch');
        if (E.ui.churchTab === 'heresy' && E.churchHeresy) E.churchHeresy(k);
        else if (E.churchFaction) E.churchFaction(k);
        E.ui.churchTab = 'lead';
        render();
      };
    });
    document.querySelectorAll('[data-cteach]').forEach(function (b) {
      b.onclick = function () { if (E.churchTeach) E.churchTeach(b.getAttribute('data-cteach')); render(); };
    });
    document.querySelectorAll('[data-chist]').forEach(function (b) {
      b.onclick = function () { if (E.churchHistory) E.churchHistory(); render(); };
    });
    document.querySelectorAll('[data-cpol]').forEach(function (b) {
      b.onclick = function () { if (E.churchPolitics) E.churchPolitics(b.getAttribute('data-cpol')); render(); };
    });

    document.querySelectorAll('[data-lay]').forEach(function (b) {
      b.onclick = function () { if (E.ritualLay) E.ritualLay(); render(); };
    });

    document.querySelectorAll('[data-dmeet]').forEach(function (b) {
      b.onclick = function () { if (E.deathMeetTalk) E.deathMeetTalk(); render(); };
    });

    document.querySelectorAll('[data-dfav]').forEach(function (b) {
      b.onclick = function () { if (E.deathFavStart) E.deathFavStart(); render(); };
    });
    document.querySelectorAll('[data-dwalk]').forEach(function (b) {
      b.onclick = function () { if (E.deathWalk) E.deathWalk(); render(); };
    });
    document.querySelectorAll('[data-dfc]').forEach(function (b) {
      b.onclick = function () { if (E.deathFavChoose) E.deathFavChoose(b.getAttribute('data-dfc')); render(); };
    });

    document.querySelectorAll('[data-side-open]').forEach(function (b) {
      b.onclick = function () { E.ui.sideGod = b.getAttribute('data-side-open'); E.ui.sideStep = null; E.ui.view = 'side'; render(); };
    });
    document.querySelectorAll('[data-side-talk]').forEach(function (b) {
      b.onclick = function () { if (E.sideTalk) E.sideTalk(b.getAttribute('data-side-talk')); render(); };
    });
    document.querySelectorAll('[data-side-pick]').forEach(function (b) {
      b.onclick = function () { if (E.sideChoose) E.sideChoose(E.ui.sideGod, b.getAttribute('data-side-pick')); render(); };
    });

    /* 神殿发掘链 */
    document.querySelectorAll('[data-collect]').forEach(function (b) {
      b.onclick = function () { if (E.collectTake) E.collectTake(b.getAttribute('data-collect')); render(); };
    });
    document.querySelectorAll('[data-show]').forEach(function (b) {
      b.onclick = function () { if (E.showItem) E.showItem(b.getAttribute('data-show')); render(); };
    });

    /* 机构（医院/精神病院/看守所） */
    document.querySelectorAll('[data-inst-opt]').forEach(function (b) {
      b.onclick = function () { if (E.instChoose) E.instChoose(parseInt(b.getAttribute('data-inst-opt'), 10)); render(); };
    });
    document.querySelectorAll('[data-inst-next]').forEach(function (b) {
      b.onclick = function () { if (E.instNext) E.instNext(); render(); };
    });
    document.querySelectorAll('[data-inst-day]').forEach(function (b) {
      b.onclick = function () { if (E.instNext) E.instNext(); render(); };
    });
    document.querySelectorAll('[data-inst-free]').forEach(function (b) {
      b.onclick = function () { if (E.instFree) E.instFree(b.getAttribute('data-inst-free')); render(); };
    });
    document.querySelectorAll('[data-inst-fev]').forEach(function (b) {
      b.onclick = function () { if (E.instFreeChoose) E.instFreeChoose(parseInt(b.getAttribute('data-inst-fev'), 10)); render(); };
    });
    document.querySelectorAll('[data-inst-close]').forEach(function (b) {
      b.onclick = function () { E.ui.view = 'location'; E.ui.instStage = null; E.ui.instLine = ''; render(); };
    });
    /* 劫狱 */
    document.querySelectorAll('[data-jb-pick]').forEach(function (b) {
      b.onclick = function () { if (E.jailbreakPick) E.jailbreakPick(b.getAttribute('data-jb-pick')); render(); };
    });
    document.querySelectorAll('[data-jb-way]').forEach(function (b) {
      b.onclick = function () { if (E.jailbreakTry) E.jailbreakTry(b.getAttribute('data-jb-way')); render(); };
    });
    document.querySelectorAll('[data-jb-close]').forEach(function (b) {
      b.onclick = function () { E.ui.view = 'location'; E.ui.jbLine = ''; render(); };
    });
    document.querySelectorAll('[data-inst-rel]').forEach(function (b) {
      b.onclick = function () { if (E.instReleaseTry) E.instReleaseTry(b.getAttribute('data-inst-rel')); render(); };
    });
    document.querySelectorAll('[data-inst-esc]').forEach(function (b) {
      b.onclick = function () { if (E.instEscTry) E.instEscTry(parseInt(b.getAttribute('data-inst-esc'), 10)); render(); };
    });
    document.querySelectorAll('[data-inst-egg]').forEach(function (b) {
      b.onclick = function () { if (E.instEggTry) E.instEggTry(b.getAttribute('data-inst-egg')); render(); };
    });

    /* 囚禁 */
    document.querySelectorAll('[data-cap-act]').forEach(function (b) {
      b.onclick = function () { if (E.captivityAct) E.captivityAct(b.getAttribute('data-cap-act')); render(); };
    });
    document.querySelectorAll('[data-cap-esc]').forEach(function (b) {
      b.onclick = function () { if (E.captivityEscape) E.captivityEscape(b.getAttribute('data-cap-esc')); render(); };
    });
    document.querySelectorAll('[data-cap-next]').forEach(function (b) {
      b.onclick = function () { if (E.captivityNextDay) E.captivityNextDay(); render(); };
    });
    document.querySelectorAll('[data-cap-ask]').forEach(function (b) {
      b.onclick = function () {
        var _c = E.captivityOf ? E.captivityOf() : {};
        var Mx = ((D.captivity || {}).mySide || {})[_c.npc] || {};
        E.ui.capLine = '你问了：' + (Mx.ask || '') + String.fromCharCode(10) + String.fromCharCode(10) + (Mx.end || '');
        render();
      };
    });
    document.querySelectorAll('[data-cap-free]').forEach(function (b) {
      b.onclick = function () { if (E.captivityEnd) E.captivityEnd('released'); render(); };
    });
    document.querySelectorAll('[data-cap-close]').forEach(function (b) {
      b.onclick = function () { E.ui.view = 'location'; E.ui.capStage = null; E.ui.capLine = ''; render(); };
    });
    document.querySelectorAll('[data-cap-take]').forEach(function (b) {
      b.onclick = function () {
        if (E.captivityStart) E.captivityStart(b.getAttribute('data-cap-npc'), 'me', b.getAttribute('data-cap-take'));
        render();
      };
    });

    /* 分手 · 复合 */
    document.querySelectorAll('[data-brk-begin]').forEach(function (b) {
      b.onclick = function () { if (E.breakupBegin) E.breakupBegin(b.getAttribute('data-brk-begin')); render(); };
    });
    document.querySelectorAll('[data-brk-reason]').forEach(function (b) {
      b.onclick = function () { if (E.breakupDo) E.breakupDo(E.ui.brkNpc, b.getAttribute('data-brk-reason')); render(); };
    });
    document.querySelectorAll('[data-brk-open]').forEach(function (b) {
      b.onclick = function () { E.ui.brkNpc = b.getAttribute('data-brk-open'); E.ui.view = 'breakup'; E.ui.brkStage = 'now'; E.ui.brkLine = ''; render(); };
    });
    document.querySelectorAll('[data-brk-do]').forEach(function (b) {
      b.onclick = function () { if (E.reconcileDo) E.reconcileDo(E.ui.brkNpc, b.getAttribute('data-brk-do')); render(); };
    });
    document.querySelectorAll('[data-brk-back]').forEach(function (b) {
      b.onclick = function () { E.ui.view = 'npc'; E.ui.brkStage = null; render(); };
    });

    /* 处置链 */
    document.querySelectorAll('[data-disp-start]').forEach(function (b) {
      b.onclick = function () { if (E.disposalStart) E.disposalStart(b.getAttribute('data-disp-start')); render(); };
    });
    document.querySelectorAll('[data-disp-open]').forEach(function (b) {
      b.onclick = function () { E.ui.dispNpc = b.getAttribute('data-disp-open'); E.ui.view = 'disposal'; render(); };
    });
    document.querySelectorAll('[data-disp-do]').forEach(function (b) {
      b.onclick = function () { if (E.disposalChoose) E.disposalChoose(E.ui.dispNpc, b.getAttribute('data-disp-do')); render(); };
    });
    document.querySelectorAll('[data-disp-back]').forEach(function (b) {
      b.onclick = function () { E.ui.view = 'npc'; render(); };
    });

    /* 退相干世界 */
    document.querySelectorAll('[data-deco-anchor]').forEach(function (b) {
      b.onclick = function () { if (E.decoStart) E.decoStart(b.getAttribute('data-deco-anchor')); render(); };
    });
    document.querySelectorAll('[data-deco-spot]').forEach(function (b) {
      b.onclick = function () { if (E.decoSpot) E.decoSpot(b.getAttribute('data-deco-spot')); render(); };
    });
    document.querySelectorAll('[data-deco-talk]').forEach(function (b) {
      b.onclick = function () {
        var v = b.getAttribute('data-deco-talk').split(':');
        if (E.decoTalk) E.decoTalk(v[0], parseInt(v[1], 10));
        render();
      };
    });
    document.querySelectorAll('[data-deco-ev]').forEach(function (b) {
      b.onclick = function () { if (E.decoEventChoose) E.decoEventChoose(parseInt(b.getAttribute('data-deco-ev'), 10)); render(); };
    });
    document.querySelectorAll('[data-deco-door]').forEach(function (b) {
      b.onclick = function () { if (E.decoDoorPick) E.decoDoorPick(parseInt(b.getAttribute('data-deco-door'), 10)); render(); };
    });
    document.querySelectorAll('[data-deco-out]').forEach(function (b) {
      b.onclick = function () { if (E.decoReturn) E.decoReturn(); render(); };
    });
    document.querySelectorAll('[data-deco-back]').forEach(function (b) {
      b.onclick = function () { E.ui.decoStage = 'map'; E.ui.decoLine = ''; E.ui.decoFlash = ''; render(); };
    });
    document.querySelectorAll('[data-deco-close]').forEach(function (b) {
      b.onclick = function () { E.ui.view = 'location'; E.ui.decoStage = null; render(); };
    });

    document.querySelectorAll('[data-idle]').forEach(function (b) {
      b.onclick = function () { if (E.keeperIdleTalk) E.keeperIdleTalk(b.getAttribute('data-idle')); render(); };
    });

    document.querySelectorAll('[data-chain]').forEach(function (b) {
      b.onclick = function () { if (E.chainTalk) E.chainTalk(b.getAttribute('data-chain')); render(); };
    });

    /* 死神支线 */
    document.querySelectorAll('[data-relic]').forEach(function (b) {
      b.onclick = function () { if (E.relicTake) E.relicTake(b.getAttribute('data-relic')); render(); };
    });
    document.querySelectorAll('[data-ritual]').forEach(function (b) {
      b.onclick = function () { if (E.ritualStart) E.ritualStart(); render(); };
    });
    document.querySelectorAll('[data-dtalk]').forEach(function (b) {
      b.onclick = function () { if (E.deathTalk) E.deathTalk(); render(); };
    });
    document.querySelectorAll('[data-dgen]').forEach(function (b) {
      b.onclick = function () { if (E.ritualSetGender) E.ritualSetGender(b.getAttribute('data-dgen')); render(); };
    });
    document.querySelectorAll('[data-dname]').forEach(function (b) {
      b.onclick = function () {
        var el = document.getElementById('dname');
        if (E.ritualSetName) E.ritualSetName(el ? el.value : '');
        render();
      };
    });

    /* 灰色事业 */
    document.querySelectorAll('[data-biz]').forEach(function (b) {
      b.onclick = function () { E.ui.bizId = b.getAttribute('data-biz'); E.ui.view = 'biz'; render(); };
    });
    document.querySelectorAll('[data-bopen]').forEach(function (b) {
      b.onclick = function () { if (E.bizOpen) E.bizOpen(E.ui.bizId); render(); };
    });
    document.querySelectorAll('[data-bop]').forEach(function (b) {
      b.onclick = function () { if (E.bizOperate) E.bizOperate(E.ui.bizId, b.getAttribute('data-bop')); render(); };
    });
    document.querySelectorAll('[data-bsp-open]').forEach(function (b) {
      b.onclick = function () { if (E.bizSpecial) E.bizSpecial(E.ui.bizId); render(); };
    });
    document.querySelectorAll('[data-bsp]').forEach(function (b) {
      b.onclick = function () { if (E.bizSpecialChoose) E.bizSpecialChoose(E.ui.bizId, b.getAttribute('data-bsp')); render(); };
    });
    document.querySelectorAll('[data-bcx]').forEach(function (b) {
      b.onclick = function () { if (E.bizCrossDo) E.bizCrossDo(b.getAttribute('data-bcx')); render(); };
    });
    document.querySelectorAll('[data-raid]').forEach(function (b) {
      b.onclick = function () { if (E.bizRaidChoose) E.bizRaidChoose(E.ui.bizId, b.getAttribute('data-raid')); render(); };
    });
    /* 修复链 */
    document.querySelectorAll('[data-fix]').forEach(function (b) {
      b.onclick = function () {
        if (E.fixStage) E.fixStage(b.getAttribute("data-fix"));
        render();
      };
    });
    document.querySelectorAll('[data-dockshift]').forEach(function (b) {
      b.onclick = function () { if (E.dockyardShift) E.dockyardShift(); render(); };
    });
    document.querySelectorAll('[data-dockclient]').forEach(function (b) {
      b.onclick = function () { if (E.dockyardClient) E.dockyardClient(); render(); };
    });
  }
  function bindNPC() {
    document.querySelectorAll('[data-npcact]').forEach(function (b) { b.onclick = function () { E.npcAct(b.getAttribute("data-npcact")); render(); }; });
    /* 在他家：吃饭、洗脸、坐着、过夜、走 */
    document.querySelectorAll('[data-home-act]').forEach(function (b) {
      b.onclick = function () {
        if (E.homeAct) E.homeAct(E.ui.homeNpc, b.getAttribute("data-home-act"));
        render();
      };
    });
    document.querySelectorAll('[data-npcask]').forEach(function (b) {
      b.onclick = function () {
        E.askNpc(b.getAttribute("data-npcid"), b.getAttribute("data-npcask"));
        render();
      };
    });
  }
  function bindEvent() {
    document.querySelectorAll('[data-ev]').forEach(function (b) { b.onclick = function () { E.choose(parseInt(b.getAttribute("data-ev"), 10)); render(); }; });
  }
  function bindWork() {
    document.querySelectorAll('[data-job]').forEach(function (b) { b.onclick = function () { E.work(b.getAttribute("data-job")); render(); }; });
  }
  function bindMap() {
    document.querySelectorAll('[data-dist]').forEach(function (b) { b.onclick = function () { E.setDistrict(b.getAttribute("data-dist")); render(); }; });
    document.querySelectorAll('[data-go]').forEach(function (b) { b.onclick = function () { E.go(b.getAttribute("data-go")); render(); }; });
  }
  function bindQuest() {
    document.querySelectorAll('[data-qt]').forEach(function (b) { b.onclick = function () { E.setQuestTab(b.getAttribute("data-qt")); render(); }; });
    var q = document.querySelector('[data-q="think"]'); if (q) q.onclick = function () { E.thinkMain(); render(); };
  }
  function bindOutfit() {
    document.querySelectorAll('[data-out]').forEach(function (b) { b.onclick = function () { E.outfit(b.getAttribute("data-out")); render(); }; });
  }

  /* ---------------- 启动 ---------------- */
  function render() {
    var app = el("app");
    if (!app) return;
    var v = E.ui.view;
    if (v === "title") { app.innerHTML = titleHTML(); bindTitle(); return; }
    if (v === "newgame") { app.innerHTML = newGameHTML(); bindNewGame(); return; }
    if (!E.S) { app.innerHTML = titleHTML(); bindTitle(); return; }
    app.innerHTML = shellHTML();
    bindCommon();
    bindView();
  }

  window.UI = { render: render };

  // 启动自检（只在控制台输出，不干扰玩家）
  try {
    var _warn = (typeof console !== "undefined" && console.warn) ? console.warn : function () {};
    var _sc = E.selfCheck && E.selfCheck();
    if (_sc && !_sc.ok) _warn.call(console, "[暗潮·自检] 发现 " + _sc.issues.length + " 个问题：", _sc.issues);
    else if (_sc) console.log("[暗潮·自检] 通过：" + _sc.npcCount + " 个 NPC，数据齐全。");
  } catch (e) {
    if (typeof console !== "undefined" && console.warn) console.warn("[暗潮·自检] 执行失败：", e);
  }

  /* 关键：render 必须等整个 IIFE 求值完毕（所有函数声明都已初始化）之后再调用。
     此前在 IIFE 顶层同步调用 render()，那一刻 bindShop / bindWardrobe / bindHotelRoom
     等函数声明尚未赋值（严格模式下甚至为 undefined），导致所有页面按钮的 onclick 都没挂上。 */
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { setTimeout(render, 0); });
  else setTimeout(render, 0);
})();
