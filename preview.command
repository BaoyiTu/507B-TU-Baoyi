#!/bin/zsh
# 双击这个文件：在作品集根目录起一个静态服务器，然后用默认浏览器打开首页。
# 这样所有页面（含 3D 模型、游戏 iframe）都能正常加载。
cd "$(dirname "$0")" || exit 1
PORT=8080

python3 -m http.server "$PORT" >/dev/null 2>&1 &
SERVER_PID=$!
trap 'kill $SERVER_PID 2>/dev/null' EXIT INT TERM

sleep 1
open "http://localhost:$PORT/index.html"
echo "作品集已在 http://localhost:$PORT 运行。"
echo "关掉这个窗口（或按 Ctrl+C）即可停止服务器。"
wait $SERVER_PID
