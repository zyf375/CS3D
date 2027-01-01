// v4.47 地铁站内交互系统：售票机 / 售货机 / 垃圾桶 / 消火栓箱 / 候车长椅 / 问询处 / 发车信息屏 / 广告灯箱 / 站台大钟 / 检票闸机 / 线路图导览屏 / 行李寄存柜
// 站内所有设备都由 map.underground.inter 注册（含 6 座地面入口 + B2 中央换乘站 + 4 座中途站 + 终点站 + B1 商业街）
export function createStationLife({ map, player, hud, sfx }) {
  const raw = (map.underground && map.underground.inter) || [];
  const items = raw.map((r, i) => ({ ...r, idx: i, cool: 0, state: 0, anim: 0 }));
  const S = {
    map, player, hud, sfx, items, near: null, time: 0, tickets: 0, lockers: 0,
    stats: { used: 0, tickets: 0, rides: 0 },
  };

  const notify = (t, k = '') => { if (hud && hud.notify) hud.notify(t, k); };
  const play = (n, o = {}) => { if (sfx && sfx.play) sfx.play(n, o); };

  const _nearest = () => {
    const p = player.pos; let best = null, bd = Infinity;
    for (const it of items) {
      if (Math.abs(p.y - it.y) > 1.9) continue;
      const d2 = (p.x - it.x) ** 2 + (p.z - it.z) ** 2;
      if (d2 < it.r * it.r && d2 < bd) { bd = d2; best = it; }
    }
    return best;
  };

  S.update = (dt, t) => {
    S.time = t || 0;
    for (const it of items) { if (it.cool > 0) it.cool = Math.max(0, it.cool - dt); if (it.anim > 0) it.anim = Math.max(0, it.anim - dt); }
    S.near = (player.alive && !player.sit && !player.ride && !player.elevator && !player.inVehicle) ? _nearest() : null;
  };

  S.promptText = () => {
    const it = S.near; if (!it) return '';
    switch (it.kind) {
      case 'tvm': return it.cool > 0 ? `自动售票机（出票中 ${Math.ceil(it.cool)}s）` : '按 F 自动售票机购票（￥3 · 单程票）';
      case 'vending': return it.cool > 0 ? `自动售货机（补货中 ${Math.ceil(it.cool)}s）` : '按 F 自动售货机买饮料（+15 生命）';
      case 'trash': return it.state ? '按 F 把垃圾桶扶正 🗑' : '按 F 踢翻垃圾桶 🗑';
      case 'firebox': return it.state ? '按 F 关上消火栓箱' : '按 F 打开消火栓箱 🧯';
      case 'seat': return '按 F 坐下候车';
      case 'info': return '按 F 向问询处咨询（线路 / 换乘 / 票务）';
      case 'dep': return '按 F 查看发车信息屏 🚇';
      case 'ad': return '按 F 阅读广告灯箱';
      case 'clock': return '按 F 校准站台时钟 🕐';
      case 'gate': return `按 F 检票进站（持票 ${S.tickets} 张）`;
      case 'board': return '按 F 查看线路图导览';
      case 'locker': return it.state ? '按 F 取回寄存的行李' : '按 F 使用行李寄存柜';
      default: return '';
    }
  };

  S.tryUse = () => {
    if (player.sit) return false;
    const it = S.near; if (!it) return false;
    const p = player;
    S.stats.used++;
    switch (it.kind) {
      case 'tvm': {
        if (it.cool > 0) { play('deny', { vol: 0.5 }); return true; }
        it.cool = 3.0; it.anim = 1;
        S.tickets++; S.stats.tickets++;
        play('buy', { vol: 0.6 });
        notify(`🎫 自动售票机：出票成功 · 单程票 ×1（￥3 · 全线路当日有效，持票 ${S.tickets} 张）`, 'kill');
        return true;
      }
      case 'vending': {
        if (it.cool > 0) { play('deny', { vol: 0.6 }); return true; }
        it.cool = 20; it.anim = 1;
        const mh = p.maxHp || 100; if (p.hp < mh) p.hp = Math.min(mh, p.hp + 15);
        if (hud && hud.setVital) hud.setVital(p.hp, p.armor || 0, p.helmet || false);
        play('pickup', { vol: 0.7 });
        notify('🥤 咣当——一罐冰镇饮料掉进取货口：+15 生命', 'kill');
        return true;
      }
      case 'trash': {
        it.state = it.state ? 0 : 1; it.anim = 1;
        if (it.state) {
          play('explosion', { vol: 0.22 });
          notify('🗑 哐当——垃圾桶被踢翻了，纸杯和车票滚了一地（再按 F 扶正）', '');
        } else { play('pickup', { vol: 0.4 }); notify('🗑 垃圾桶扶正了', ''); }
        return true;
      }
      case 'firebox': {
        it.state = it.state ? 0 : 1; it.anim = 1;
        play('door', { vol: 0.45, rate: 1.35 });
        notify(it.state ? '🧯 打开消火栓箱：消防水带、水枪、灭火器一应俱全（再按 F 关上）' : '🧯 消火栓箱已关好', '');
        return true;
      }
      case 'seat': {
        const d = it.data;
        p.sit = { type: 'bench', item: it, x: d.sx, z: d.sz, sy: d.sy, y: d.sy, eyeH: 1.2, exit: { x: d.sx - Math.sin(d.yaw) * 0.85, z: d.sz - Math.cos(d.yaw) * 0.85, y: it.y, yaw: d.yaw } };
        if (d.w > d.d) p.sit.exit.z = d.sz + (Math.cos(d.yaw) < 0 ? -1 : 1) * 0.85;   // 沿长边侧（x 向长椅）站起
        p.yaw = d.yaw; p.pitch = 0; p.eyeH = 1.2; p.eyeH0 = 1.2;
        p.pos.set(d.sx, d.sy, d.sz); p.vel.set(0, 0, 0);
        play('pickup', { vol: 0.3 });
        notify('🪑 坐下候车 —— 按 F 或移动键起身（下一班地铁马上进站）', '');
        return true;
      }
      case 'info': {
        const tips = [
          '👩‍💼 站务员：「1 号线南北向、2 号线东西向，中央站十字换乘，跟着青色 / 橙色地标走就对啦。」',
          '👩‍💼 站务员：「地面 1–4 号口都设有楼梯和无障碍电梯，东 / 西地下街入口也有直达 B1 的玻璃电梯。」',
          '👩‍💼 站务员：「去黑箱研究所坐 B2→B3 实验电梯；去远古遗迹，从东地下街深井电梯下到泵房再换 B3→B4 升降机。」',
          '👩‍💼 站务员：「没有车票的话，先到自动售票机买一张单程票（￥3），再走检票闸机进站台。」',
        ];
        notify(tips[Math.floor(Math.random() * tips.length)], '');
        play('click', { vol: 0.45 });
        return true;
      }
      case 'dep': {
        const sub = map.subway;
        let s = '📟 发车信息屏：';
        if (sub && sub.trains) {
          const t1 = sub.trains.find(t => t.axis === 'z'), t2 = sub.trains.find(t => t.axis === 'x');
          const eta = (tr) => { if (!tr) return '—'; const sec = Math.abs(tr.s) / 13 + Math.max(0, tr.dwell || 0); return sec < 4 ? '即将进站' : `约 ${Math.max(1, Math.round(sec))} 秒后进站`; };
          s += `1 号线（往南）${eta(t1)} ｜ 2 号线（往东）${eta(t2)}`;
        } else s += '1 号线 运行正常 ｜ 2 号线 运行正常';
        notify(s, 'kill');
        play('beep', { vol: 0.4 });
        return true;
      }
      case 'ad': {
        const msg = (it.data && it.data.msg) || '霓虹城地铁';
        notify(`🪧 广告灯箱：${msg} · 霓虹城地铁欢迎您`, '');
        play('click', { vol: 0.35 });
        return true;
      }
      case 'clock': {
        const now = new Date();
        const hh = String(now.getHours()).padStart(2, '0'), mm = String(now.getMinutes()).padStart(2, '0'), ss = String(now.getSeconds()).padStart(2, '0');
        notify(`🕐 站台时钟已校准：${hh}:${mm}:${ss}（全站统一授时）`, '');
        play('beep', { vol: 0.35 });
        return true;
      }
      case 'gate': {
        if (S.tickets > 0) {
          S.tickets--; S.stats.rides++;
          notify('🎫 嘀——车票有效，闸机放行：请进站候车', 'kill');
          play('unlock', { vol: 0.5 });
        } else {
          notify('⛔ 嘀——请先到自动售票机购票（￥3 单程票）再检票进站', 'warn');
          play('deny', { vol: 0.6 });
        }
        return true;
      }
      case 'board': {
        const d = it.data || {};
        notify(`🗺 ${d.name || '线路图导览'}：${(d.lines || ['1 号线', '2 号线']).join(' ｜ ')}`, 'kill');
        play('click', { vol: 0.4 });
        return true;
      }
      case 'locker': {
        it.state = it.state ? 0 : 1;
        if (it.state) { S.lockers++; notify('🧳 行李寄存柜：柜门弹开——行李已存入 07 号柜（按 F 取回）', 'kill'); play('door', { vol: 0.45 }); }
        else { S.lockers = Math.max(0, S.lockers - 1); notify('🧳 行李寄存柜：07 号柜已打开，行李取回', 'kill'); play('door', { vol: 0.45, rate: 0.85 }); }
        return true;
      }
    }
    return false;
  };

  S.info = () => ({ items: items.length, byKind: items.reduce((o, it) => { o[it.kind] = (o[it.kind] || 0) + 1; return o; }, {}), tickets: S.tickets, lockers: S.lockers, stats: S.stats });
  return S;
}
