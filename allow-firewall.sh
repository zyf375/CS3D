#!/usr/bin/env bash
# CS3D v4.34：一键放行 Linux 防火墙（ufw / firewalld）—— TCP 8090 游戏/联机端口 + UDP 45654 局域网发现
# 用法： ./allow-firewall.sh           （用 sudo 运行；没装 ufw/firewalld 则直接提示无需处理）
set -u
PORT="${1:-8090}"
UDP=45654
SUDO=""
[ "$(id -u)" != "0" ] && SUDO="sudo"

if command -v ufw >/dev/null 2>&1; then
  ST="$(ufw status 2>/dev/null | head -1 || true)"
  if echo "$ST" | grep -qi "inactive"; then
    echo "[ufw] 防火墙未启用，无需放行（如果开了 ufw 再运行本脚本）。"
  else
    echo "[ufw] 放行 TCP ${PORT} 与 UDP ${UDP} ……（可能需要输入 sudo 密码）"
    $SUDO ufw allow ${PORT}/tcp >/dev/null && echo "  ✓ ufw allow ${PORT}/tcp"
    $SUDO ufw allow ${UDP}/udp >/dev/null && echo "  ✓ ufw allow ${UDP}/udp"
  fi
elif command -v firewall-cmd >/dev/null 2>&1; then
  if ! firewall-cmd --state >/dev/null 2>&1; then
    echo "[firewalld] 防火墙未运行，无需放行。"
  else
    echo "[firewalld] 放行 TCP ${PORT} 与 UDP ${UDP} ……（可能需要输入 sudo 密码）"
    $SUDO firewall-cmd --permanent --add-port=${PORT}/tcp >/dev/null && echo "  ✓ ${PORT}/tcp"
    $SUDO firewall-cmd --permanent --add-port=${UDP}/udp >/dev/null && echo "  ✓ ${UDP}/udp"
    $SUDO firewall-cmd --reload >/dev/null && echo "  ✓ 已重载 firewalld"
  fi
elif command -v nft >/dev/null 2>&1 && nft list ruleset 2>/dev/null | grep -q "hook input"; then
  echo "[nftables] 检测到已有入站规则，请手动放行 TCP ${PORT} / UDP ${UDP}："
  echo "  sudo nft add rule inet filter input tcp dport ${PORT} accept"
  echo "  sudo nft add rule inet filter input udp dport ${UDP} accept"
else
  echo "未检测到已启用的 ufw / firewalld / nftables 入站规则，Linux 本机无需额外放行。"
  echo "（若在云服务器 / 路由器后面，请同时在安全组 / 路由器放行 TCP ${PORT} 与 UDP ${UDP}）"
fi
