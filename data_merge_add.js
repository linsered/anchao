/* 全库整合：所有带 add 的文本，合成一整段
   ------------------------------------------------------------
   殿下要的：「所有有 add 的都整合」。

   add 本来分两种：
     有 when  → 条件差分（跟北边走得近、跟别人在一起…）。**留着**。
     没 when  → 加厚层，本来会被 diffText 拼在后面。
                拼出来的效果是「原文一段、加厚一段、再一段」——读着像三个 UI。

   整合 = 把无条件的 add 吸收进 text（用空行分隔），从此 text 就是一整段。
   条件差分不动，该触发的时候还是会出现。

   ⚠️ 这一步只解决「排版散」，不解决「同一句说两遍」。
      重复要另外扫、另外改。
   ------------------------------------------------------------ */
(function () {
  var D = window.DATA = window.DATA || {};

  var MERGED = 0;
  var SEEN = 0;

  function merge(o, depth) {
    if (!o || typeof o !== "object" || depth > 8) return;

    /* 这个对象本身带 text + add */
    if (typeof o.text === "string" && Array.isArray(o.add)) {
      SEEN++;
      var keep = [];
      var absorb = [];
      o.add.forEach(function (a) {
        if (!a) return;
        if (a.when) keep.push(a);
        else if (a.text) absorb.push(String(a.text));
      });
      if (absorb.length) {
        /* 用空行接，保持段落感；原文结尾已经有空行就不再加 */
        var base = o.text.replace(/\s+$/, "");
        o.text = base + "\n\n" + absorb.join("\n\n");
        MERGED++;
      }
      o.add = keep;
    }

    Object.keys(o).forEach(function (k) {
      merge(o[k], depth + 1);
    });
  }

  merge(D, 0);

  D.mergeReport = { scanned: SEEN, merged: MERGED };
})();
