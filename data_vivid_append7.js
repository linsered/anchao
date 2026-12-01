/* 补完计划 · 第七批（零食街 / 天台 / 校长室 / 教研室，32 个选项） */
(function () {
  var D = window.DATA = window.DATA || {};
  if (!D.randomEvents) return;

  var ADD = {
    /* ---------- 零食街 ---------- */
    s2_snack_money: {
      0: "\n他把钱压回桌角，用一个空碗扣住。",
      1: "\n你没再拿出来。一直没拿出来。"
    },
    s2_snack_classmate: {
      0: "\n他没有抬过一次头。你也没有再往那边看。",
      2: "\n找零的时候也没有。你走的时候他还在炒。"
    },
    s2_snack_rain: {
      0: "\n他摆了摆手，接着去压那块布。",
      1: "\n他们几个人，五分钟就收完了。"
    },
    s2_snack_talk: {
      0: "\n但你记住了其中一个人的脸。"
    },

    /* ---------- 天台 ---------- */
    sc_rumor: {
      0: "\n三件事各自都对得上，凑在一起就不对了。",
      1: "\n他念得比平时慢。慢得像在等你听清。"
    },
    s2_roof_smoke: {
      0: "\n他没有说谢谢。站了一会儿就走了。",
      1: "\n他说完就下楼了。烟头还在地上，他用脚踩灭了。",
      2: "\n他递过来一根，自己也点了一根。两个人都没说话。"
    },
    s2_roof_edge: {
      0: "\n他转过头看你。眼睛很红。他说了句「我没事」。",
      1: "\n老师跑上来的时候，栏杆边已经空了。",
      2: "\n你下了两层楼，脚步停在楼梯口。你还是回去了。"
    },
    s2_roof_city: {
      0: "\n站起来的时候你数了数，这城里有几千盏灯。没有一盏是为你的。",
      1: "\n那扇窗一直黑着。你不知道里面有没有人。"
    },
    s2_roof_graffiti: {
      0: "\n被涂掉的那行是「有人看见我吗」。",
      1: "\n那颜色渗进去了。过了半个月才掉干净。"
    },
    s2_roof_reunion: {
      0: "\n门轴响了一声。他们回头看了一眼，没有回来。",
      1: "\n那几句连起来，是一件事的中间。开头和结尾你都没有听到。",
      2: "\n走在前面的那个回头看了你一眼。你认得他。"
    },

    /* ---------- 校长室 ---------- */
    s2_pr_door: {
      0: "\n秘书说「进去吧」，说的时候没有抬头。"
    },
    s2_pr_cup: {
      0: "\n那个男人没有看你。他知道有人在看。",
      1: "\n你不懂茶。你只知道那味道不该出现在学校。"
    },
    s2_pr_award: {
      2: "\n走出去的时候你听见他在里面翻纸。翻得很慢。"
    },
    s2_pr_frame: {
      1: "\n玻璃里什么也没有出来。"
    },

    /* ---------- 教研室 ---------- */
    s2_office_grade: {
      0: "\n退出去的时候，你听见里面又吵起来了。",
      1: "\n你没听全。听到的那几句，够你难受一阵。"
    },
    s2_office_replace: {
      2: "\n那一步没有人擦。第二天还在。"
    },
    s2_office_letter: {
      0: "\n你没有看第二眼。信封上的空白你记住了。",
      1: "\n你什么也没看清。你只是知道那封信不该在那儿。"
    }
  };

  Object.keys(D.randomEvents).forEach(function (loc) {
    var list = D.randomEvents[loc];
    if (!Array.isArray(list)) return;
    list.forEach(function (e) {
      var p = ADD[e.id];
      if (!p || !e.choices) return;
      Object.keys(p).forEach(function (i) {
        var c = e.choices[+i];
        var add = p[i];
        if (!c || !c.r || !add) return;
        if (String(c.r).indexOf(add.trim()) >= 0) return;
        c.r = String(c.r) + add;
      });
    });
  });
})();
