/* 打工的营业时间
   ------------------------------------------------------------
   之前 23 点还能在炸鸡店干三小时、拿更多钱；而场景写着「还没开门」。
   活是有作息的地方给的，不是自动售货机。

   跨零点的写法：open:[20,2] = 二十点到次日两点。
   全天：[0,24]
   ------------------------------------------------------------ */
(function () {
  var D = window.DATA = window.DATA || {};
  var OPEN = {
    friedchicken_job: [8, 22],   /* 炸鸡店：早八开门，晚十打烊 */
    tutor: [15, 21],             /* 家教：放学后 */
    club_waiter: [18, 4],        /* 夜总会：到半夜三点 */
    club_dancer: [18, 4],
    pawn_clerk: [9, 18],         /* 当铺：白天 */
    clinic_asst: [9, 21],        /* 诊所：上午到夜里 */
    enforcer: [18, 4],           /* 赌场的活：天黑以后 */
    hacker: [0, 24],             /* 网吧：二十四小时 */
    boxer: [18, 4],              /* 拳场：晚上开打 */
    dealer: [18, 4]
  };
  var SHUT = {
    friedchicken_job: "卷帘门还拉着。这个点不营业。",
    tutor: "学生还没放学。",
    club_waiter: "夜总会还没开场。",
    club_dancer: "台上是空的，灯还没亮。",
    pawn_clerk: "当铺的闸门落着。",
    clinic_asst: "诊所关了门，里面还亮着一盏灯。",
    enforcer: "这个点，赌桌上还没人。",
    boxer: "拳场空着。台上还有上一场的印子。",
    dealer: "牌桌还没开。"
  };
  (D.jobs || []).forEach(function (j) {
    if (!j.open) j.open = OPEN[j.id] || [8, 21];
    if (!j.shut) j.shut = SHUT[j.id] || "这个点没开门。";
  });
})();
