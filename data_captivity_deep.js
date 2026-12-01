/* 囚禁：让「在里面做的事」有后果
   ------------------------------------------------------------
   原来 talk / probe / plead 各有 5 段台词，但只换文本——
   说什么都不影响结局，玩家只能等出口。

   现在：
     talk   → trust +1（他跟你说话多了，态度松一点）
     probe  → alert +1、intel +1（试探有风险，但能摸到东西）
     plead  → hate -1（求情让他没那么想为难你）

   trust 到 3，「跟他谈」之外会多出一条路：他放你走。
   ——那不是你逃出去的，是他让你走的。两条路的文本完全不同。
   ------------------------------------------------------------ */
(function () {
  var D = window.DATA = window.DATA || {};
  var A = (D.captivity || {}).acts || {};
  if (!Object.keys(A).length) return;

  if (A.talk) {
    A.talk.cap = { trust: 1 };
    A.talk.label = A.talk.label || "跟他说话";
  }
  if (A.probe) {
    A.probe.cap = { alert: 1, intel: 1 };
    A.probe.label = A.probe.label || "试着试探";
  }
  if (A.plead) {
    A.plead.cap = { hate: -1 };
    A.plead.label = A.plead.label || "求他";
  }
})();
