/* build.js —— 把 index.html 的分文件版本打包成单文件 play.html
   ------------------------------------------------------------
   用途：本仓库的 index.html 按顺序加载 260 个脚本（方便改代码），
   但这样在弱网下要发 260 次请求，很慢。play.html 把全部脚本内联成一个文件，
   一次请求即可加载，也可以直接右键另存为离线玩。

   用法：node build.js
   改完任何 data*.js / engine.js / ui.js 后跑一次即可更新 play.html。
   ------------------------------------------------------------ */
const fs = require("fs");
const path = require("path");

const root = __dirname;
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");

/* 1. 按出现顺序收集所有外链脚本 */
const list = [];
html.replace(/<script src="([^"?]+)[^"]*"><\/script>\s*/g, function (_, f) {
  list.push(f);
  return "";
});

/* 2. 逐个读进来，拼成一段 */
const parts = list.map(function (f) {
  const p = path.join(root, f);
  if (!fs.existsSync(p)) {
    console.warn("  跳过（不存在）：" + f);
    return "";
  }
  return "/* ==== " + f + " ==== */\n" + fs.readFileSync(p, "utf8");
});

/* 3. 防止脚本里出现 </script> 提前闭合 */
const bundle = parts.join("\n;\n").replace(/<\/script/gi, "<\\/script");

/* 4. 去掉所有外链标签，把整段插到 </body> 前 */
let single = html.replace(/<script src="[^"]*"><\/script>\s*/g, "");

/* 5. 单文件版没有外链脚本，进度条总数归零（否则会干等到 260） */
single = single.replace(/var TOTAL = \d+; \/\* boot-total \*\//, "var TOTAL = 0; /* boot-total */");

single = single.replace("</body>", "<script>\n" + bundle + "\n</script>\n</body>");

fs.writeFileSync(path.join(root, "play.html"), single, "utf8");
console.log("play.html 已生成：内联 " + list.length + " 个脚本，" + (single.length / 1024 / 1024).toFixed(2) + " MB");
