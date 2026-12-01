/* pixel-scene.js —— 代码生成的像素风动态场景图
   ------------------------------------------------------------
   场景图不用图片文件：它要随 天气 × 时段 × 地点 × 季节 变，
   60 个地点 × 6 种天气 × 7 个时段，存静态图不现实，也不该存。

   做法：纯 SVG 字符串，低分辨率 viewBox(96×54) + shape-rendering="crispEdges"
   放大后就是像素画。所有坐标取整。

   构图分两类：
   ① 普通地点：5 套地区构图（旧港/新城/校园/老市场/海岸），按 district 选。
   ② 特殊场景：独立构图，绝不退化成普通街区——
      · 按地点 id 命中的：hotel(临海酒店) / police(警察局) /
        asylum(精神卫生中心) / prison(看守所)
      · 按全局「空间状态」命中的（S.loc 此时是复用的普通地点）：
        deco  → 退相干世界（灰海深处「另一个港城」，诡异、无暖光）
        captive → 囚禁（上锁的房间，高窗、铁门）

   天气/时段/季节对特殊场景同样生效：室内场景靠「窗」透出天光，
   雨丝/雾带/雷暴仍是全屏动效。

   无 DOM 依赖，输出纯字符串，node 沙箱里也能安全调用。
   ------------------------------------------------------------ */
(function () {
  var W = 96, H = 54;

  /* ---------- 确定性随机：同一地点同一条件，画面不晃 ---------- */
  function hash(s) {
    var h = 2166136261;
    s = String(s || "");
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 16777619) >>> 0; }
    return h >>> 0;
  }
  function rng(seed) {
    var x = seed >>> 0;
    return function () { x = (x * 1664525 + 1013904223) >>> 0; return x / 4294967296; };
  }
  function ri(r, a, b) { return a + Math.floor(r() * (b - a + 1)); }

  /* ---------- 调色板：时段 ---------- */
  var TIME = {
    "凌晨": { sky: ["#171733", "#232347", "#33335c"], far: "#2c2b4c", near: "#1c1c38", ground: "#191932", sun: null, moon: "#e8e2c8", glow: "#4a4870", dark: 0.30 },
    "清晨": { sky: ["#c9b9dd", "#e4cdd6", "#f3dcc4"], far: "#a89bbd", near: "#6f6689", ground: "#5d5872", sun: "#f6e3bd", moon: null, glow: "#f0d7b0", dark: 0.02 },
    "上午": { sky: ["#a9c9e6", "#c3d9ec", "#dfeaf1"], far: "#9fb3c9", near: "#64788f", ground: "#5a6b7d", sun: "#fbf1d6", moon: null, glow: "#eaf1f6", dark: 0 },
    "中午": { sky: ["#9fc4e4", "#bcd7ec", "#dcecf2"], far: "#93aec2", near: "#5c7186", ground: "#52677a", sun: "#fff8dc", moon: null, glow: "#f2f7f8", dark: 0 },
    "下午": { sky: ["#b8b6d9", "#dcc0cf", "#f0cfae"], far: "#9a90ad", near: "#6c6179", ground: "#5c5567", sun: "#f7d9a6", moon: null, glow: "#f2d2ae", dark: 0.04 },
    "夜晚": { sky: ["#3a3358", "#51446e", "#6b5780"], far: "#3b3557", near: "#262341", ground: "#211f38", sun: null, moon: "#efe6c6", glow: "#8a779c", dark: 0.24 },
    "深夜": { sky: ["#141430", "#1d1d3d", "#29294c"], far: "#232244", near: "#161630", ground: "#141428", sun: null, moon: "#dcd6bd", glow: "#3a3860", dark: 0.40 }
  };
  var WEATHER = {
    "晴": { cloud: 0.15, rain: 0, fog: 0, dim: 0, bolt: 0 },
    "多云": { cloud: 0.55, rain: 0, fog: 0, dim: 0.08, bolt: 0 },
    "小雨": { cloud: 0.75, rain: 14, fog: 0.10, dim: 0.16, bolt: 0 },
    "大雨": { cloud: 0.92, rain: 34, fog: 0.14, dim: 0.28, bolt: 0 },
    "雾": { cloud: 0.35, rain: 0, fog: 0.55, dim: 0.10, bolt: 0 },
    "雷暴": { cloud: 0.98, rain: 40, fog: 0.18, dim: 0.36, bolt: 1 }
  };
  function pick(o, k, dflt) { return o[k] || o[dflt]; }

  function rect(x, y, w, h, fill, extra) {
    return '<rect x="' + (x | 0) + '" y="' + (y | 0) + '" width="' + (w | 0) +
      '" height="' + (h | 0) + '" fill="' + fill + '"' + (extra || '') + '/>';
  }

  /* ---------- 室内「窗」：透出天光，夜里出月，barred=铁栏 ---------- */
  function winView(x, y, w, h, pal, r, night, barred) {
    var s = rect(x, y, w, h, pal.sky[0]);
    s += rect(x, y, w, (h * 0.55) | 0, pal.sky[1] || pal.sky[0]);
    if (night && pal.moon) s += rect(x + w - 7, y + 2, 3, 3, pal.moon);
    else if (pal.sun) s += rect(x + w - 6, y + 2, 3, 3, pal.sun);
    if (barred) {
      for (var bx = x + 2; bx < x + w - 1; bx += 5) s += rect(bx, y, 1, h, "#0c0c0c", ' opacity=".7"');
      s += rect(x, y + ((h / 2) | 0), w, 1, "#0c0c0c", ' opacity=".6"');
    }
    return s;
  }

  /* ---------- 天空 / 天体 / 云（室外场景用）---------- */
  function sky(pal, wx, r) {
    var s = "";
    var bands = [0, 12, 24, 34];
    for (var i = 0; i < bands.length; i++) {
      var top = bands[i], bot = (i + 1 < bands.length ? bands[i + 1] : 40);
      s += rect(0, top, W, bot - top, pal.sky[Math.min(i, pal.sky.length - 1)]);
    }
    if (pal.sun) {
      s += rect(74, 8, 7, 7, pal.glow, ' opacity=".35"');
      s += rect(76, 10, 4, 4, pal.sun);
    }
    if (pal.moon) {
      s += rect(12, 7, 5, 5, pal.glow, ' opacity=".30"');
      s += rect(13, 8, 3, 3, pal.moon);
      for (var k = 0; k < 9; k++) s += rect(ri(r, 2, 92), ri(r, 2, 20), 1, 1, "#e8e2d0", ' opacity=".55"');
    }
    var n = Math.round(wx.cloud * 7);
    for (var c = 0; c < n; c++) {
      var cx = ri(r, 0, 88), cy = ri(r, 3, 22), cw = ri(r, 8, 18);
      var col = wx.dim > 0.2 ? "#5b5872" : "#f2eef6";
      s += rect(cx, cy, cw, 2, col, ' opacity="' + (wx.cloud > 0.8 ? 0.55 : 0.35) + '"');
      s += rect(cx + 3, cy - 1, Math.max(3, cw - 7), 1, col, ' opacity=".30"');
    }
    return s;
  }

  /* ---------- 五套地区构图（普通地点）---------- */
  function districtArt(kind, pal, r, night) {
    var s = "", i, x, w, h;
    var F = pal.far, N = pal.near, G = pal.ground;
    var lamp = night ? "#f0d9a0" : "#8b93a6";

    if (kind === "oldharbor" || kind === "coast") {
      s += rect(0, 32, W, 8, F, ' opacity=".55"');
      s += rect(0, 40, W, 14, G);
      for (i = 0; i < 16; i++) { x = ri(r, 0, 92); s += rect(x, ri(r, 42, 51), ri(r, 3, 8), 1, pal.glow, ' opacity=".22"'); }
      var bx = 4;
      for (i = 0; i < ri(r, 3, 5); i++) {
        w = ri(r, 10, 18); h = ri(r, 8, 16);
        s += rect(bx, 40 - h, w, h, N);
        s += rect(bx + 2, 40 - h - 1, Math.max(2, w - 4), 1, F);
        if (night && r() > 0.45) s += rect(bx + ri(r, 2, w - 3), 40 - h + 3, 2, 2, lamp, ' opacity=".85"');
        bx += w + ri(r, 2, 5);
        if (bx > 88) break;
      }
      var cx = ri(r, 55, 82);
      s += rect(cx, 18, 1, 22, N);
      s += rect(cx, 18, ri(r, 9, 16), 1, N);
      s += rect(cx + 11, 19, 1, 6, N, ' opacity=".7"');
      s += rect(ri(r, 20, 50), 41, 14, 3, "#2a2942");
      s += rect(ri(r, 24, 54), 36, 1, 5, "#2a2942");
      if (kind === "coast") {
        s += rect(78, 16, 5, 24, N);
        s += rect(77, 14, 7, 3, F);
        s += rect(79, 15, 3, 2, night ? "#f6e6b0" : "#c9c2d8", ' opacity=".9"');
      }
    } else if (kind === "newtown") {
      s += rect(0, 40, W, 14, G);
      var nx = 2;
      for (i = 0; i < 9; i++) {
        w = ri(r, 7, 13); h = ri(r, 14, 30);
        s += rect(nx, 40 - h, w, h, i % 2 ? F : N);
        for (var wy = 40 - h + 3; wy < 38; wy += 4) {
          for (var wxx = nx + 2; wxx < nx + w - 1; wxx += 3) {
            if (night && r() > 0.45) s += rect(wxx, wy, 1, 2, lamp, ' opacity="' + (0.55 + r() * 0.4).toFixed(2) + '"');
            else if (r() > 0.7) s += rect(wxx, wy, 1, 2, "#c8d3dd", ' opacity=".35"');
          }
        }
        nx += w + ri(r, 1, 3);
        if (nx > 92) break;
      }
      for (i = 8; i < 92; i += 24) { s += rect(i, 38, 1, 5, N); if (night) s += rect(i - 1, 37, 3, 1, lamp, ' opacity=".8"'); }
    } else if (kind === "campus") {
      s += rect(0, 39, W, 15, "#6f7f76");
      s += rect(0, 45, W, 9, G, ' opacity=".35"');
      s += rect(20, 16, 52, 23, F);
      s += rect(18, 14, 56, 2, N);
      for (i = 0; i < 6; i++) {
        s += rect(24 + i * 8, 20, 4, 5, night ? (r() > 0.5 ? lamp : "#4d5870") : "#cfd9e0", ' opacity=".8"');
        s += rect(24 + i * 8, 28, 4, 5, night ? (r() > 0.5 ? lamp : "#4d5870") : "#cfd9e0", ' opacity=".8"');
      }
      s += rect(43, 32, 7, 7, N);
      for (i = 0; i < 4; i++) {
        var tx = ri(r, 2, 88);
        if (tx > 18 && tx < 74) continue;
        s += rect(tx, 33, 2, 8, "#3f4a45");
        s += rect(tx - 3, 28, 8, 6, "#556b5c", ' opacity=".9"');
        s += rect(tx - 2, 26, 6, 3, "#637a68", ' opacity=".85"');
      }
    } else { /* oldmarket */
      s += rect(0, 38, W, 16, G);
      var mx = 1;
      for (i = 0; i < 7; i++) {
        w = ri(r, 10, 16); h = ri(r, 9, 15);
        s += rect(mx, 38 - h, w, h, N);
        s += rect(mx - 1, 38 - h - 2, w + 2, 2, F);
        s += rect(mx + 2, 38 - h + 3, Math.max(3, w - 5), 3, F, ' opacity=".8"');
        if (night || r() > 0.5) {
          s += rect(mx + w - 4, 38 - h, 2, 3, "#d98f7a", ' opacity=".9"');
          s += rect(mx + w - 4, 38 - h + 3, 2, 1, "#e8b4cf", ' opacity=".8"');
        }
        mx += w + 1;
        if (mx > 92) break;
      }
      s += rect(30, 41, 34, 2, pal.glow, ' opacity=".35"');
    }
    return s;
  }

  /* ================= 特殊场景：独立构图 ================= */

  /* 临海酒店 · 客房内部（陆警官请假时在此）*/
  function hotelArt(pal, wx, r, night) {
    var s = rect(0, 0, W, 40, "#2e2b44");        // 墙
    s += rect(0, 40, W, 14, "#241f38");          // 地板
    // 海景窗
    var wx0 = 58, wy = 6, ww = 30, wh = 20;
    s += rect(wx0 - 1, wy - 1, ww + 2, wh + 2, "#15131f");
    s += winView(wx0, wy, ww, wh, pal, r, night, false);
    s += rect(wx0 - 1, wy - 1, 4, wh + 2, "#4a3f63");     // 窗帘
    s += rect(wx0 + ww - 3, wy - 1, 4, wh + 2, "#4a3f63");
    // 床
    s += rect(4, 30, 34, 10, "#3b3357");
    s += rect(4, 28, 11, 4, "#cfc6e6");                   // 枕头
    s += rect(15, 29, 23, 9, "#6f5d96");                  // 被
    s += rect(15, 29, 23, 2, "#8472ad");
    // 床头柜 + 灯
    s += rect(42, 32, 7, 8, "#332c4a");
    if (night) { s += rect(43, 27, 5, 6, "#f3d98a", ' opacity=".9"'); s += rect(45, 24, 1, 4, "#f3d98a", ' opacity=".5"'); }
    else { s += rect(43, 27, 5, 6, "#d8c9a0"); }
    // 行李箱（请假在外）
    s += rect(52, 34, 10, 6, "#5a4a36");
    s += rect(52, 34, 10, 2, "#6e5a40");
    s += rect(56, 33, 2, 2, "#3a301f");
    return s;
  }

  /* 警察局（陆警官上班时在此）*/
  function policeArt(pal, wx, r, night) {
    var s = rect(0, 0, W, 40, "#33414f");        // 蓝灰墙
    s += rect(0, 40, W, 14, "#222a33");          // 地板
    // 后方铁窗
    var wx0 = 4, wy = 6, ww = 20, wh = 16;
    s += rect(wx0 - 1, wy - 1, ww + 2, wh + 2, "#1a222b");
    s += winView(wx0, wy, ww, wh, pal, r, night, true);
    // 证件照灯箱 / 标志蓝带
    s += rect(64, 28, 26, 4, "#1d4e89");
    s += rect(64, 31, 26, 1, "#3a78c2");
    // 徽章（盾形简笔）
    s += rect(60, 7, 11, 10, "#1f3a5c");
    s += rect(64, 5, 3, 14, "#2f5a8c");
    s += rect(58, 12, 15, 2, "#2f5a8c");
    // 柜台
    s += rect(30, 26, 60, 14, "#2c3845");
    s += rect(30, 26, 60, 2, "#3d4d5d");
    for (var d = 0; d < 5; d++) s += rect(36 + d * 11, 30, 1, 8, "#1c2530");   // 抽屉缝
    // 文件柜（柜后竖条）
    for (var c = 0; c < 3; c++) s += rect(28 - c * 8, 14, 5, 12, "#27323d", ' opacity=".8"');
    return s;
  }

  /* 精神卫生中心（海岸线精神卫生中心）*/
  function asylumArt(pal, wx, r, night) {
    var wall = night ? "#3b4a4a" : "#546764";
    var floor = night ? "#2c3a39" : "#41514e";
    var s = rect(0, 0, W, 40, wall);
    s += rect(0, 40, W, 14, floor);
    // 走廊透视：地面收束到中心
    s += rect(20, 40, 56, 14, night ? "#263431" : "#39473f");
    s += rect(34, 40, 28, 14, night ? "#222e2b" : "#33413c");
    // 尽头铁窗（通往「外面」）
    var ex = 40, ey = 12, ew = 16, eh = 20;
    s += rect(ex - 1, ey - 1, ew + 2, eh + 2, "#1c2827");
    s += winView(ex, ey, ew, eh, pal, r, night, true);
    // 顶部荧光灯（即便夜里也亮）
    for (var l = 0; l < 4; l++) s += rect(14 + l * 20, 4, 12, 1, "#eaf6f0", ' opacity=".85"');
    // 两侧房门（逐渐变小）
    var doors = [[2, 14, 14, 22], [78, 14, 14, 22], [16, 20, 10, 16], [70, 20, 10, 16]];
    for (var i = 0; i < doors.length; i++) {
      var dr = doors[i];
      s += rect(dr[0], dr[1], dr[2], dr[3], night ? "#2f3d3c" : "#46584f");
      s += rect(dr[0] + 2, dr[1] + 2, dr[2] - 4, dr[3] - 4, night ? "#243130" : "#3a4942");
      s += rect(dr[0] + dr[2] - 3, dr[1] + dr[3] / 2, 1, 2, "#9aa0a6", ' opacity=".7"'); // 小观察窗
    }
    return s;
  }

  /* 看守所（港城看守所）*/
  function prisonArt(pal, wx, r, night) {
    var s = rect(0, 0, W, 40, "#3a3a40");        // 水泥墙
    s += rect(0, 40, W, 14, "#26262b");
    // 高窗（透天光）
    var wx0 = 62, wy = 5, ww = 22, wh = 11;
    s += rect(wx0 - 1, wy - 1, ww + 2, wh + 2, "#161619");
    s += winView(wx0, wy, ww, wh, pal, r, night, true);
    // 牢门铁栏
    s += rect(6, 14, 18, 26, "#2a2a30");
    for (var b = 0; b < 5; b++) s += rect(8 + b * 4, 14, 1, 26, "#7c7c84", ' opacity=".85"');
    s += rect(6, 14, 18, 1, "#5a5a62");
    s += rect(6, 39, 18, 1, "#5a5a62");
    // 双层床
    s += rect(34, 24, 30, 3, "#4a4a52");         // 上铺板
    s += rect(34, 38, 30, 2, "#4a4a52");         // 下铺板
    s += rect(34, 27, 3, 11, "#3a3a42");         // 床柱
    s += rect(61, 27, 3, 11, "#3a3a42");
    s += rect(37, 22, 24, 3, "#5a5a64");         // 上铺褥
    s += rect(37, 36, 24, 3, "#5a5a64");         // 下铺褥
    return s;
  }

  /* 退相干世界（灰海深处「另一个港城」）—— 诡异、无暖光、无星 */
  function decoArt(pal, wx, r, night) {
    var s = rect(0, 0, W, 12, "#4a4d54");        // 洗白的天
    s += rect(0, 12, W, 22, "#565a61");
    s += rect(0, 34, W, 6, "#6a6e74", ' opacity=".5"');   // 海平线
    s += rect(0, 40, W, 14, "#3f434a");                   // 死水（无倒影）
    // 一座「本该有灯却没灯」的灯塔
    s += rect(74, 16, 5, 24, "#9aa0a6");
    s += rect(73, 13, 7, 3, "#7d838a");
    // 一栋镜像般「不对」的建筑
    s += rect(8, 30, 14, 12, "#8b9097");
    s += rect(10, 20, 3, 10, "#9aa0a6");
    // 悬在半空的残骸（诡异感来源）
    s += rect(30, 18, 8, 3, "#7d838a", ' opacity=".7"');
    s += rect(48, 24, 6, 2, "#7d838a", ' opacity=".6"');
    s += rect(58, 14, 5, 3, "#8b9097", ' opacity=".6"');
    s += rect(20, 26, 4, 2, "#7d838a", ' opacity=".5"');
    // 浓雾带（刻意比普通雾更厚、无温度）
    s += '<g opacity="0.5">' + rect(0, 30, W, 8, "#c9ccd1") + rect(0, 38, W, 6, "#bcc0c6") +
      '<animate attributeName="opacity" values="0.5;0.22;0.5" dur="6s" repeatCount="indefinite"/></g>';
    return s;
  }

  /* 囚禁（上锁的房间）—— 按关押者微调 */
  function captiveArt(pal, wx, r, night, opts) {
    var captor = (opts && opts.captor) || "";
    var wall = night ? "#2a2622" : "#3a342c";
    var s = rect(0, 0, W, 40, wall);
    s += rect(0, 40, W, 14, night ? "#1f1c18" : "#2c2820");
    // 高处小窗（铁栏）
    var wx0 = 64, wy = 6, ww = 20, wh = 12;
    s += rect(wx0 - 1, wy - 1, ww + 2, wh + 2, "#14110d");
    s += winView(wx0, wy, ww, wh, pal, r, night, true);
    // 铁门 + 锁
    s += rect(8, 14, 16, 26, "#241f18");
    s += rect(8, 14, 16, 2, "#332b20");
    s += rect(8, 39, 16, 1, "#332b20");
    s += rect(20, 26, 2, 3, "#caa84a");           // 锁
    // 光脚褥子
    s += rect(34, 36, 22, 4, "#4a4034");
    s += rect(34, 35, 22, 1, "#5a4e3e");
    // 水桶/锁链暗示
    s += rect(60, 38, 6, 3, "#2e2820");
    // 关押者微调：冯五=地下室（更暗更低），克瑞斯=套房（有地毯）
    if (captor === "fengwu") { s += rect(0, 0, W, 3, "#0d0b08"); }       // 低顶
    else if (captor === "kerui") { s += rect(0, 40, W, 14, "#3a2f3a"); } // 暗红地毯
    else if (captor === "kelun") { s += rect(30, 18, 30, 16, "#2e2a22", ' opacity=".5"'); } // 仓库阴影
    return s;
  }

  /* 特殊地点 id → 构图类型 + 标签 */
  var SPECIAL = { hotel: "hotel", police: "police", asylum: "asylum", prison: "prison" };
  var SPECIAL_TAG = { hotel: "临海酒店", police: "警察局", asylum: "精神卫生中心", prison: "看守所" };

  function specialArt(kind, pal, wx, r, night, opts) {
    if (kind === "hotel") return hotelArt(pal, wx, r, night);
    if (kind === "police") return policeArt(pal, wx, r, night);
    if (kind === "asylum") return asylumArt(pal, wx, r, night);
    if (kind === "prison") return prisonArt(pal, wx, r, night);
    return districtArt(opts.district || "oldharbor", pal, r, night);
  }

  /* ---------- 天气：会动的粒子 ---------- */
  function weatherArt(wx, pal, r, weatherName) {
    var s = "", i, x, y;
    if (wx.rain) {
      var drops = '<g opacity="' + (weatherName === "小雨" ? 0.55 : 0.8) + '">';
      for (i = 0; i < wx.rain; i++) {
        x = ri(r, 0, W + 10); y = ri(r, 0, H);
        drops += '<line x1="' + x + '" y1="' + y + '" x2="' + (x - 2) + '" y2="' + (y + 4) +
          '" stroke="#dbe4f0" stroke-width="0.6" shape-rendering="crispEdges"/>';
      }
      drops += '<animateTransform attributeName="transform" type="translate" from="0 -8" to="-6 8" dur="' +
        (weatherName === "小雨" ? "1.4s" : "0.7s") + '" repeatCount="indefinite"/></g>';
      s += drops;
      for (i = 0; i < 8; i++) s += rect(ri(r, 0, 92), ri(r, 45, 52), ri(r, 3, 7), 1, "#cdd8e8", ' opacity=".18"');
    }
    if (wx.fog) {
      var op = wx.fog.toFixed(2);
      s += '<g opacity="' + op + '">' +
        rect(0, 30, W, 7, "#e8e6ef") + rect(0, 38, W, 5, "#dedde8") + rect(0, 44, W, 4, "#d5d4e2") +
        '<animate attributeName="opacity" values="' + op + ';' + (wx.fog * 0.6).toFixed(2) + ';' + op +
        '" dur="5s" repeatCount="indefinite"/></g>';
    }
    if (wx.bolt) {
      s += rect(0, 0, W, H, "#f3eeda", ' opacity="0">' +
        '<animate attributeName="opacity" values="0;0;0.42;0;0;0.25;0" dur="7s" repeatCount="indefinite"/></rect>');
    }
    if (wx.dim) s += rect(0, 0, W, H, "#1a1830", ' opacity="' + wx.dim.toFixed(2) + '"');
    return s;
  }

  /* ---------- 主入口 ---------- */
  function html(locId, opts) {
    opts = opts || {};
    var time = opts.time || "上午";
    var weatherName = opts.weather || "晴";
    var season = opts.season || "春";
    var kind = opts.district || "oldharbor";
    var pal = pick(TIME, time, "上午");
    var wx = pick(WEATHER, weatherName, "晴");
    var night = !!pal.moon;

    /* 种子：空间状态 > 地点 id > district。
       特殊场景用固定种子，保证每次画得一样、且不与普通地点撞脸。 */
    var seedKey = (opts.mode === "deco") ? "deco"
      : (opts.mode === "captive") ? ("captive|" + (opts.captor || ""))
        : (SPECIAL[locId] ? ("special|" + locId) : kind);
    var r = rng(hash(locId + "|" + seedKey + "|" + season));

    var body, tagOverride = null;

    if (opts.mode === "deco") {
      body = decoArt(pal, wx, r, night);
      tagOverride = "退相干世界 · 雾";
    } else if (opts.mode === "captive") {
      body = captiveArt(pal, wx, r, night, opts);
      tagOverride = "囚禁 · " + (opts.captorName || "何处");
    } else if (SPECIAL[locId]) {
      body = specialArt(SPECIAL[locId], pal, wx, r, night, opts);
      tagOverride = SPECIAL_TAG[locId] || null;
    } else {
      body = sky(pal, wx, r) + districtArt(kind, pal, r, night);
    }

    /* 季节：秋加暖调、冬加冷调、夏加亮 —— 一层薄滤镜 */
    var seasonTint = { "春": null, "夏": "#f6e9b8", "秋": "#e8b98c", "冬": "#c9d8e8" }[season];
    if (seasonTint) body += rect(0, 0, W, H, seasonTint, ' opacity="0.07"');
    body += weatherArt(wx, pal, r, weatherName);
    /* 暗角，收一下边 */
    body += rect(0, 0, W, 1, "#000000", ' opacity=".10"') + rect(0, H - 1, W, 1, "#000000", ' opacity=".12"');

    var tag = tagOverride || (esc(weatherName) + " · " + esc(time));
    return '<div class="scene-pixel" aria-hidden="true">' +
      '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid slice" ' +
      'shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">' + body + '</svg>' +
      '<div class="sp-tag">' + tag + '</div>' +
      '</div>';
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  var PS = { html: html, times: Object.keys(TIME), weathers: Object.keys(WEATHER), special: SPECIAL };
  if (typeof window !== "undefined") window.PixelScene = PS;
  if (typeof module !== "undefined" && module.exports) module.exports = PS;
})();
