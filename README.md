# 暗潮

单页浏览器文字游戏。纯静态：直接打开 `index.html` 即可运行，无需构建、无需安装、无需联网。

## 本地运行

```
python3 -m http.server 8000
```

浏览器访问 http://localhost:8000 。直接双击 `index.html` 也能玩，但部分浏览器对 `file://` 的限制可能影响存档，建议用上面这条命令。

## 目录

- `index.html` —— 入口，按顺序加载全部脚本
- `engine.js` —— 时间、状态、条件判定、剧情流转
- `ui.js` —— 全部界面渲染
- `data*.js` —— 数据层（地点、NPC、剧情、事件、道具等）
- `pixel-scene.js` / `art.js` —— 像素场景与配图
- `assets/` —— 静态图清单（当前未配图）

## 存档

存档写在浏览器 localStorage，换设备或清缓存即丢失。
