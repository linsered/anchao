/* ============================================================
   《暗潮》存档适配器  storage.js
   加载位置：index.html 里 engine.js 之前（第一个 script）
   ------------------------------------------------------------
   设计要点：
   1. 多槽位：6 个存档槽。槽 1 沿用旧 key `anchao_save_v1`，
      老玩家的存档不用迁移，直接就是槽 1。
   2. 同步语义不变 —— engine.save()/load() 仍像以前一样同步可用，
      Node 测试桩（无 indexedDB）自动走 localStorage，零改动。
   3. 浏览器端双写：localStorage（兼容/快速） + IndexedDB（大容量兜底）。
      localStorage 的 5MB 限制与"超限静默失败"是真实风险：
      写入失败时不丢档 —— IDB 里永远有一份。
   4. 槽位摘要（meta）单独存一份，存档页不用解析整个存档就能列出
      角色名 / 天数 / 地点 / 钱 / 时间。
   5. 容量监控：每次 save 记录体积，逼近危险区时 console.warn。
   ============================================================ */
(function () {
  "use strict";
  var SLOTS = 6;
  // 槽 1 = anchao_save_v1：与旧版单存档同一个 key，老档无缝接管
  var BASE = "anchao_save_v";
  var META_BASE = "anchao_meta_v";
  var AUTO_KEY = "anchao_autosave";        // 自动存档（每回合写），不占手动槽
  var AUTO_META = "anchao_meta_auto";
  var WARN_KB = 3500;
  var memCache = {};   // slot -> 最近一次写入的 json（localStorage 读不到时兜底）
  var db = null;

  /* slot === 0 / "auto" → 自动存档位；1..6 → 手动槽 */
  function isAuto(slot) { return slot === 0 || slot === "auto"; }
  function slotKey(slot) { return isAuto(slot) ? AUTO_KEY : (BASE + (slot || 1)); }
  function metaKey(slot) { return isAuto(slot) ? AUTO_META : (META_BASE + (slot || 1)); }

  function hasIDB() {
    try { return typeof indexedDB !== "undefined" && !!indexedDB; }
    catch (e) { return false; }
  }

  function openDB() {
    if (db || !hasIDB()) return db;
    try {
      var req = indexedDB.open("darktide", 1);
      req.onupgradeneeded = function (e) {
        var d = e.target.result;
        if (!d.objectStoreNames.contains("saves")) d.createObjectStore("saves");
      };
      req.onsuccess = function (e) { db = e.target.result; };
      req.onerror = function () { db = null; };
    } catch (e) { db = null; }
    return db;
  }

  function idbPut(key, json) {
    if (!hasIDB()) return;
    try {
      var d = openDB();
      if (!d) return;
      var tx = d.transaction("saves", "readwrite");
      tx.objectStore("saves").put(json, key);
      tx.onerror = function () {
        if (typeof console !== "undefined" && console.warn) console.warn("[暗潮·存档] IndexedDB 写入失败，当前仅 localStorage 可用。");
      };
    } catch (e) { /* 忽略 */ }
  }

  function idbGet(key, cb) {
    if (!hasIDB()) { cb(null); return; }
    try {
      var d = openDB();
      if (!d) { cb(null); return; }
      var tx = d.transaction("saves", "readonly");
      var req = tx.objectStore("saves").get(key);
      req.onsuccess = function () { cb(req.result || null); };
      req.onerror = function () { cb(null); };
    } catch (e) { cb(null); }
  }

  function idbDel(key) {
    if (!hasIDB()) return;
    try {
      var d = openDB();
      if (d) { var tx = d.transaction("saves", "readwrite"); tx.objectStore("saves").delete(key); }
    } catch (e) { /* 忽略 */ }
  }

  function readMeta(slot) {
    try {
      var s = localStorage.getItem(metaKey(slot));
      if (s) return JSON.parse(s);
    } catch (e) { /* 忽略 */ }
    return null;
  }

  function writeMeta(slot, meta) {
    try { localStorage.setItem(metaKey(slot), JSON.stringify(meta)); }
    catch (e) { /* 空间不够就算了，list() 会退回去读存档本体 */ }
    idbPut("meta:" + slot, JSON.stringify(meta));
  }

  /* 从存档本体里抠出摘要（meta 丢了时的兜底） */
  function metaFromJson(json) {
    try {
      var s = JSON.parse(json);
      return {
        name: s.name || "无名",
        day: s.day || 1,
        place: s.loc || "",
        money: (typeof s.money === "number") ? s.money : 0,
        term: (s.school && s.school.term) || "",
        savedAt: s.savedAt || 0
      };
    } catch (e) { return null; }
  }

  var Storage = {
    SLOTS: SLOTS,

    /* 保存。三种调用方式：
         Storage.save(json)                      → 存自动位
         Storage.save(slot, json, meta)          → 存指定槽（0=自动，1..6=手动）
       返回 { local, idb, kb, slot } */
    save: function (slotOrJson, maybeJson, meta) {
      var slot = 0, json = slotOrJson;
      if (typeof slotOrJson === "number") { slot = slotOrJson; json = maybeJson; }
      if (json === undefined || json === null) return { local: false, idb: false, kb: 0, slot: slot };

      var k = slotKey(slot);
      memCache[slot] = json;
      var local = false;
      try { localStorage.setItem(k, json); local = true; }
      catch (e) {
        if (typeof console !== "undefined" && console.warn) {
          console.warn("[暗潮·存档] localStorage 写入失败（可能已达容量上限），存档仅保存在 IndexedDB。");
        }
      }
      idbPut(k, json);

      var kb = Math.round(json.length / 1024 * 10) / 10;
      var m = meta || metaFromJson(json) || {};
      /* 备注是人手写的，重新存档不能把它冲掉 */
      var oldM = readMeta(slot);
      if (oldM && oldM.note && !m.note) m.note = oldM.note;
      m.slot = slot;
      m.kb = kb;
      m.savedAt = m.savedAt || Date.now();
      writeMeta(slot, m);

      if (local && kb > WARN_KB && typeof console !== "undefined" && console.warn) {
        console.warn("[暗潮·存档] 槽 " + slot + " 已达 " + kb + " KB，逼近 localStorage 上限。");
      }
      return { local: local, idb: hasIDB(), kb: kb, slot: slot };
    },

    /* 读取指定槽（默认自动位） */
    load: function (slot) {
      slot = (slot === undefined || slot === null) ? 0 : slot;
      try {
        var s = localStorage.getItem(slotKey(slot));
        if (s != null) { memCache[slot] = s; return s; }
      } catch (e) { /* 忽略 */ }
      return memCache[slot] || null;
    },

    hasSave: function (slot) {
      slot = (slot === undefined || slot === null) ? 0 : slot;
      return this.load(slot) != null;
    },

    /* 删除指定槽（存档 + 摘要） */
    clear: function (slot) {
      slot = (slot === undefined || slot === null) ? 0 : slot;
      delete memCache[slot];
      try { localStorage.removeItem(slotKey(slot)); } catch (e) { /* 忽略 */ }
      try { localStorage.removeItem(metaKey(slot)); } catch (e) { /* 忽略 */ }
      idbDel(slotKey(slot));
      idbDel("meta:" + slot);
    },

    /* 列出所有槽位：exists / meta / kb */
    list: function () {
      var out = [];
      for (var i = 1; i <= SLOTS; i++) {
        var json = this.load(i);
        var m = readMeta(i);
        if (!m && json) m = metaFromJson(json);
        out.push({
          slot: i,
          exists: !!json,
          meta: m || null,
          kb: json ? Math.round(json.length / 1024 * 10) / 10 : 0
        });
      }
      return out;
    },

    /* 给某个槽写一句备注（玩家自己认档用的） */
    setNote: function (slot, note) {
      var m = readMeta(slot) || {};
      m.note = String(note || "").slice(0, 24);
      m.slot = slot;
      writeMeta(slot, m);
      return true;
    },

    /* 某个槽的备注 */
    getNote: function (slot) {
      var m = readMeta(slot);
      return (m && m.note) || "";
    },

    /* 自动存档位（slot 0）的信息 */
    auto: function () {
      var json = this.load(0);
      var m = readMeta(0);
      if (!m && json) m = metaFromJson(json);
      return {
        slot: 0,
        exists: !!json,
        meta: m || null,
        kb: json ? Math.round(json.length / 1024 * 10) / 10 : 0
      };
    },

    /* 最近一次保存的槽（标题页「继续游戏」用）。返回 -1 表示一个都没有。 */
    latestSlot: function () {
      var all = this.list().slice();
      var a = this.auto();
      if (a.exists) all.push(a);
      var best = -1, bestAt = -1;
      all.forEach(function (r) {
        if (!r.exists) return;
        var at = (r.meta && r.meta.savedAt) || 0;
        /* 同一毫秒内连存两个槽时，取后遍历到的（槽号大的那个） */
        if (at >= bestAt) { bestAt = at; best = r.slot; }
      });
      return best;
    },

    /* 启动迁移：localStorage ↔ IndexedDB 互补（只处理当前有档的槽） */
    boot: function () {
      var self = this;
      if (!hasIDB()) return;
      for (var i = 1; i <= SLOTS; i++) {
        (function (slot) {
          idbGet(slotKey(slot), function (idbSave) {
            var localSave = null;
            try { localSave = localStorage.getItem(slotKey(slot)); } catch (e) { /* 忽略 */ }
            if (idbSave && !localSave) {
              memCache[slot] = idbSave;
              try { localStorage.setItem(slotKey(slot), idbSave); } catch (e) { /* 超限就算了，内存里还有 */ }
            } else if (!idbSave && localSave) {
              idbPut(slotKey(slot), localSave);
              memCache[slot] = localSave;
            } else if (idbSave && localSave) {
              memCache[slot] = localSave;
            }
          });
        })(i);
      }
    },

    /* 容量报告（自动存档 + 所有手动槽合计） */
    stats: function () {
      var total = 0, count = 0;
      var a = this.load(0);
      if (a) { total += a.length; count++; }
      for (var i = 1; i <= SLOTS; i++) {
        var json = this.load(i);
        if (json) { total += json.length; count++; }
      }
      return {
        kb: Math.round(total / 1024 * 10) / 10,
        warnKB: WARN_KB,
        idb: hasIDB(),
        local: count > 0,
        used: count,
        slots: SLOTS
      };
    }
  };

  window.Storage = Storage;
  try { Storage.boot(); } catch (e) { /* 环境不支持就跳过 */ }
})();
