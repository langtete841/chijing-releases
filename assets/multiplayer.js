// 《驰境》联机第一版（最小版）：注册/登录、匹配真人（15 秒没人 AI 补位）、
// 对手位置同步、积分排行榜。最小侵入：不改原游戏逻辑，只往 traffic 数组里
// 塞一台"远端车"，复用原 traffic 的渲染/碰撞/超车判定（和 rivals.js 同一通道）。
//
// 车辆状态（drive.js 全局）：X/Z 世界坐标、yaw 朝向、speed 速度(m/s)、
// idx 当前赛道采样点、progress 本圈采样进度、laps 圈数、mode 状态机。
// 同步量选 sample(=progress 的赛道坐标) + lane(横向偏移) + speed：
// 对手车在 traffic 里本来就以 {sample,lane,speed,target,gap,paint} 表示，
// moveCars() 每帧按 speed 推进 sample、重算 gap，渲染按 gap/sample/lane 画。
// 所以远端车只要持续把插值后的 sample/lane 写回，渲染就自动接通。
'use strict';

// ★★★ 服务器地址改这里 ★★★
// 部署到 Altare 后把 CHANGE-ME 换成服务器公网 IP 或域名，端口与 server.py 一致。
// 也可以在联机界面里改（存 localStorage），或用 ?mp=ws://IP:18765 临时覆盖，
// 不必为了换地址重新打包。默认是占位地址，连不上时会明确报错，不会假装在线。
const MP_DEFAULT_SERVER = 'wss://langtete841-ubuntu-sg-26264.go.altare.global';
const MP_SEND_HZ = 12;          // 位置上报频率（约 10-15Hz）
const MP_INTERP_MS = 130;       // 插值延迟：渲染 130ms 前的对手位置换取平滑

const multiplayer = (() => {
  const $id = id => document.getElementById(id);
  const store = {
    get(k) { try { return localStorage.getItem(k) } catch (e) { return null } },
    set(k, v) { try { localStorage.setItem(k, v) } catch (e) {} },
  };
  function migrateServer(url) {
    if (!url || typeof url !== 'string') return MP_DEFAULT_SERVER;
    const s = url.trim();
    if (!s || /^ws:\/\/sg-sgp12\.altare\.global:26264\/?$/i.test(s) ||
        /^ws:\/\/langtete841-ubuntu-sg-26264\.go\.altare\.global(\/|$|:)/i.test(s)) {
      return MP_DEFAULT_SERVER;
    }
    if (typeof location !== 'undefined' && location.protocol === 'https:' &&
        /^ws:\/\//i.test(s) && /altare\.global/i.test(s)) {
      return MP_DEFAULT_SERVER;
    }
    return s;
  }
  function serverUrl() {
    try {
      const q = new URLSearchParams(location.search).get('mp');
      if (q) return migrateServer(q);
    } catch (e) {}
    const saved = store.get('cjMpServer');
    const url = migrateServer(saved);
    if (saved && saved !== url) store.set('cjMpServer', url);
    return url;
  }

  const st = {
    phase: 'idle', summary: '', gridLabel: '', carName: '',
    ws: null, name: null, state: 'idle', // idle|connecting|auth|waiting|racing|done
    opponent: null, vsAi: false, map: null,
    remoteCar: null, snaps: [],          // 对手位置快照缓冲（插值用）
    lastSend: 0, sentFinish: false, peerFinished: false, peerLeft: false,
    waitTimer: null, waitLeft: 0, startLaps: 0, reconnects: 0,
  };

  // ------------------------------------------------------------------ UI
  let ui = null;
  function buildUi() {
    if (ui) return ui;
    const style = document.createElement('style');
    style.textContent =
      '#mpDlg{border:0;border-radius:14px;background:#0a1c2ee8;color:#e8f2fa;padding:20px 22px;' +
      'width:min(92vw,420px);max-height:92dvh;overflow-y:auto;box-sizing:border-box;' +
      'font:15px system-ui}#mpDlg::backdrop{background:#04101e99}' +
      '#mpDlg h2{margin:0 0 4px;font-size:22px}#mpDlg .sub{color:#9fc3dd;font-size:13px;margin-bottom:14px}' +
      '#mpDlg label{display:block;font-size:13px;color:#9fc3dd;margin:10px 0 4px}' +
      '#mpDlg input{width:100%;box-sizing:border-box;padding:10px;border-radius:8px;border:1px solid #2a4a63;' +
      'background:#061626;color:#fff;font-size:16px}' +
      '#mpDlg .row{display:flex;gap:10px;margin-top:16px}' +
      '#mpDlg button{flex:1;padding:11px;border:0;border-radius:8px;font-size:16px;font-weight:700;cursor:pointer}' +
      '#mpDlg .pri{background:#ff8a32;color:#15181e}#mpDlg .sec{background:#1d3a52;color:#d8e6f2}' +
      '#mpMsg{min-height:20px;margin-top:12px;color:#ffcc8b;font-size:14px;white-space:pre-line}' +
      '#mpBoard{margin-top:12px;font-size:14px;line-height:1.7}#mpBoard b{color:#ffcc8b}' +
      '#mpHud{position:fixed;top:64px;left:50%;transform:translateX(-50%);z-index:60;' +
      'background:rgba(6,22,38,.78);color:#d8e6f2;border-radius:10px;padding:6px 14px;' +
      'font:14px system-ui;display:none;align-items:center;gap:12px;max-width:92vw;width:max-content;box-sizing:border-box}' +
      '#mpHudTxt{min-width:0;overflow-wrap:anywhere;max-height:4.5em;overflow:auto}#mpQuit{flex-shrink:0}' +
      '#mpHud button{background:#ff8a32;color:#15181e;border:0;border-radius:8px;' +
      'padding:10px 16px;font-size:15px;font-weight:700;cursor:pointer}';
    document.head.appendChild(style);

    const dlg = document.createElement('dialog');
    dlg.id = 'mpDlg';
    dlg.innerHTML =
      '<h2>联机对战</h2><div class="sub">匹配真人对手，等 15 秒没人就 AI 补位。' +
      '赢真人 +25 分 · 赢 AI +10 分 · 输真人 -15 · 输 AI -5</div>' +
      '<div class="row" style="margin:0 0 6px">' +
      '<button class="sec" id="mpExitTop">← 返回主菜单（退出联机）</button></div>' +
      '<div id="mpAuth">' +
      '<label>昵称</label><input id="mpName" maxlength="24" autocomplete="username">' +
      '<label>密码（至少 4 位；WSS 加密连接，请勿使用常用密码）</label>' +
      '<input id="mpPw" type="password" maxlength="128" autocomplete="current-password">' +
      '<div class="row"><button class="pri" id="mpLogin">登录</button>' +
      '<button class="sec" id="mpRegister">注册新账号</button></div></div>' +
      '<div id="mpLobby" hidden><div id="mpWho"></div>' +
      '<div class="row"><button class="pri" id="mpMatch">开始匹配</button>' +
      '<button class="sec" id="mpBoardBtn">排行榜</button></div></div>' +
      '<div id="mpWaiting" hidden><div id="mpWaitTxt"></div>' +
      '<div class="row"><button class="sec" id="mpCancel">取消匹配</button></div></div>' +
      '<label>服务器地址</label><input id="mpServer" spellcheck="false">' +
      '<div id="mpMsg"></div><div id="mpBoard"></div>' +
      '<div class="row"><button class="sec" id="mpClose">← 返回主菜单（退出联机）</button></div>';
    document.body.appendChild(dlg);

    const hud = document.createElement('div');
    hud.id = 'mpHud';
    hud.innerHTML = '<span id="mpHudTxt"></span>' +
      '<button id="mpQuit">退出联机 · 返回主菜单</button>';
    document.body.appendChild(hud);

    ui = { dlg, hud };
    $id('mpServer').value = serverUrl();
    $id('mpName').value = store.get('cjMpName') || '';
    $id('mpClose').onclick = exitToMenu;
    $id('mpExitTop').onclick = exitToMenu;
    // 安卓返回键 / Esc 触发 dialog cancel：同样走退出（断开 ws），
    // 不能只关弹窗把匹配/连接留在后台。
    dlg.addEventListener('cancel', e => { e.preventDefault(); exitToMenu(); });
    $id('mpLogin').onclick = () => auth('login');
    $id('mpRegister').onclick = () => auth('register');
    $id('mpMatch').onclick = startMatch;
    $id('mpCancel').onclick = cancelMatch;
    $id('mpBoardBtn').onclick = () => send({ type: 'leaderboard' });
    $id('mpQuit').onclick = quitRace;
    const btn = $id('mpBtn');
    if (btn) btn.onclick = open;
    return ui;
  }
  function msg(s) { buildUi(); $id('mpMsg').textContent = s || ''; }
  function showPane(pane) {
    for (const p of ['mpAuth', 'mpLobby', 'mpWaiting'])
      $id(p).hidden = p !== pane;
  }
  function open() {
    buildUi();
    $id('mpServer').value = serverUrl();
    if (!ui.dlg.open) ui.dlg.showModal();
    if (st.name) { showPane('mpLobby'); $id('mpWho').textContent = '已登录：' + st.name; }
    else showPane('mpAuth');
  }
  function toast(s) { try { if (typeof message === 'function') message(s, 2.6) } catch (e) {} }

  // ------------------------------------------------------------------ 连接
  function send(obj) {
    if (st.ws && st.ws.readyState === 1) st.ws.send(JSON.stringify(obj));
  }
  function connect() {
    return new Promise((resolve, reject) => {
      if (st.ws && st.ws.readyState === 1) return resolve();
      if (st.ws) {
        try { st.ws.onclose = null; st.ws.onerror = null; st.ws.onmessage = null; st.ws.close(); } catch (e) {}
        st.ws = null;
      }
      const rawUrl = ($id('mpServer').value || '').trim() || serverUrl();
      const url = migrateServer(rawUrl);
      if (url !== rawUrl) $id('mpServer').value = url;
      store.set('cjMpServer', url);
      if (url.indexOf('CHANGE-ME') >= 0) {
        return reject(new Error('服务器地址还是占位符 CHANGE-ME，请先填服务器 IP/域名'));
      }
      let ws;
      try { ws = new WebSocket(url); } catch (e) { return reject(e); }
      let settled = false;
      st.ws = ws; st.state = 'connecting';
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try { ws.close(); } catch (e) {}
        if (st.ws === ws) st.ws = null;
        reject(new Error('连接超时：' + url));
      }, 8000);
      ws.onopen = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve();
      };
      ws.onerror = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (st.ws === ws) st.ws = null;
        reject(new Error('连不上服务器：' + url));
      };
      ws.onmessage = ev => { try { onMessage(JSON.parse(ev.data)) } catch (e) {} };
      ws.onclose = () => {
        const wasRacing = st.state === 'racing';
        if (st.ws === ws) st.ws = null;
        if (wasRacing) {
          st.peerLeft = true; removeRemoteCar();
          toast('联机断开 · 可继续完赛'); hudText('已离线 · 继续比赛');
        }
        else if (st.state === 'waiting') { stopWaitUi(); showPane('mpLobby'); msg('连接断开，匹配已取消'); }
        if (st.state !== 'racing') st.state = st.name ? 'auth' : 'idle';
      };
    });
  }

  async function auth(kind) {
    buildUi();
    const name = $id('mpName').value.trim(), pw = $id('mpPw').value;
    if (!name || pw.length < 4) return msg('昵称不能为空，密码至少 4 位');
    msg('连接中…');
    try {
      await connect();
      st.pendingAuth = kind;
      send({ type: kind, name, password: pw });
    } catch (e) { msg('⚠ ' + e.message); }
  }

  function currentMap() {
    try { return (typeof MAP !== 'undefined' && MAP.id) || 'car1' } catch (e) { return 'car1' }
  }
  async function startMatch() {
    try { await connect(); } catch (e) { return msg('⚠ ' + e.message); }
    st.map = currentMap();
    st.state = 'waiting';
    showPane('mpWaiting');
    $id('mpWaitTxt').textContent = '正在匹配真人对手（地图 ' + st.map + '）…';
    msg('');
    send({ type: 'match', map: st.map });
  }
  function cancelMatch() {
    send({ type: 'cancel_match' });
    stopWaitUi(); st.state = 'auth'; showPane('mpLobby'); msg('已取消匹配');
  }
  function stopWaitUi() { if (st.waitTimer) { clearInterval(st.waitTimer); st.waitTimer = null; } }

  // ------------------------------------------------------------------ 比赛
  function beginRace(opponent, vsAi, carName) {
    const matchedAt = performance.now();
    st.summary = ''; st.phase = 'orbit'; st.lastSend = 0;
    st.carName = typeof carName === 'string' ? carName.slice(0,40) : '';
    stopWaitUi();
    st.opponent = opponent; st.vsAi = vsAi; st.state = 'racing';
    st.sentFinish = false; st.peerFinished = false; st.peerLeft = false;
    st.snaps = []; st.remoteCar = null;
    if (ui && ui.dlg.open) ui.dlg.close();
    // 走原游戏开局入口：choose(0) 重置到起点、startCars() 生成 traffic+rivals AI、
    // race.start() 3-2-1 倒计时。AI 补位时这就是原单机局（rivals 照常跑）。
    if (typeof choose === 'function') choose(0);
    else if (typeof show === 'function') show('play');
    try { st.startLaps = (typeof laps === 'number') ? laps : 0; } catch (e) { st.startLaps = 0; }
    if (typeof race !== 'undefined' && race.matched) race.matched(matchedAt);
    if (!vsAi) injectRemoteCar();
    const ai = vsAi && typeof rivals !== 'undefined' && rivals.list[0];
    st.gridLabel = vsAi ? 'AI 补位 · '+(ai ? ai.rival.name+' 等 '+rivals.list.length+' 辆' : 'AI 车队')
      : '对手 '+opponent+' · '+(st.carName || '车型未同步');
    hudText('准备 · '+st.gridLabel);
    ui.hud.style.display = 'flex';
  }

  function injectRemoteCar() {
    // 与 rivals 车同构的 traffic 对象。isRival 必须为 false，否则 rivals.step
    // 会按 AI 逻辑改它的 target；isRemote 仅作标记。paint 1-4 决定车漆。
    const car = {
      lane: -1.7, sample: (typeof idx === 'number' ? idx : 0), speed: 0, target: 0,
      gap: 0, paint: 2, blocked: false, cool: 0, isRemote: true, remoteName: st.opponent,
    };
    st.remoteCar = car;
    ensureInTraffic();
    return car;
  }
  function ensureInTraffic() {
    // startCars() 会重建 traffic 数组（重开/换图），远端车被冲掉时重新塞回。
    if (!st.remoteCar || typeof traffic === 'undefined') return;
    if (traffic.indexOf(st.remoteCar) < 0) traffic.push(st.remoteCar);
  }
  function removeRemoteCar() {
    if (st.remoteCar && typeof traffic !== 'undefined') {
      const i = traffic.indexOf(st.remoteCar);
      if (i >= 0) traffic.splice(i, 1);
    }
    st.remoteCar = null; st.snaps = [];
  }

  function localLane() {
    // 与 drive.js advance() 里 offset 同一公式：相对赛道中心线的横向偏移（米）
    try {
      const [a, b] = road(idx), p = at(idx);
      return b * (X - p[0]) - a * (Z - p[2]);
    } catch (e) { return 0; }
  }
  function playerMeters() {
    try { return ((laps || 0) * N + (progress || 0)) * SAMPLE_M; } catch (e) { return 0; }
  }

  function sendPos(now) {
    if (st.vsAi || !st.ws) return;
    send({
      type: 'pos', t: now,
      sample: (typeof progress === 'number' ? progress : 0),
      lane: +localLane().toFixed(2),
      speed: +(typeof speed === 'number' ? speed : 0).toFixed(2),
      prog: Math.round(playerMeters()),
      laps: (typeof laps === 'number' ? laps : 0),
    });
  }

  function onPeerPos(m) {
    if (!Number.isFinite(m.sample)) return;
    const now = performance.now();
    const prev = st.snaps[st.snaps.length - 1];
    // sample 是 [0,N) 的环形坐标，插值前先相对上一帧展开（unwrap），
    // 否则过起点线时车会倒飞一整圈。
    let s = m.sample;
    if (prev && typeof N === 'number' && N > 0) {
      while (s - prev.sample > N / 2) s -= N;
      while (s - prev.sample < -N / 2) s += N;
    }
    st.snaps.push({
      t: now, sample: s,
      lane: typeof m.lane === 'number' ? m.lane : 0,
      speed: typeof m.speed === 'number' ? m.speed : 0,
      prog: typeof m.prog === 'number' ? m.prog : null,
    });
    if (st.snaps.length > 40) st.snaps.splice(0, st.snaps.length - 40);
  }

  // 取 renderT 时刻的对手位置：快照间线性插值；快照不够新时按速度外推
  // 最多 250ms，再久就停住（断线/卡顿时车停在原地，不乱飞）。
  function interpRemote(renderT) {
    const snaps = st.snaps;
    if (!snaps.length) return null;
    if (renderT <= snaps[0].t) return snaps[0];
    for (let i = 1; i < snaps.length; i++) {
      if (renderT <= snaps[i].t) {
        const a = snaps[i - 1], b = snaps[i], span = Math.max(1, b.t - a.t);
        const k = (renderT - a.t) / span;
        return {
          sample: a.sample + (b.sample - a.sample) * k,
          lane: a.lane + (b.lane - a.lane) * k,
          speed: b.speed, prog: b.prog,
        };
      }
    }
    const last = snaps[snaps.length - 1];
    const ahead = Math.min(250, renderT - last.t) / 1000;
    const sm = (typeof SAMPLE_M === 'number' && SAMPLE_M > 0) ? SAMPLE_M : 2;
    return {
      sample: last.sample + last.speed * ahead / sm,
      lane: last.lane, speed: last.speed, prog: last.prog,
    };
  }

  function applyRemote(now) {
    if (st.vsAi || !st.remoteCar) return;
    ensureInTraffic();
    const r = interpRemote(now - MP_INTERP_MS);
    if (!r) return;
    const car = st.remoteCar;
    const n = (typeof N === 'number' && N > 0) ? N : 3200;
    car.sample = ((r.sample % n) + n) % n;
    car.lane = Math.max(-4.5, Math.min(4.5, r.lane));
    // moveCars 每帧把 speed 拉向 target 并按 speed 推进 sample；
    // target=speed 时它只做匀速推进，下一帧我们再用插值覆盖，不打架。
    car.speed = r.speed; car.target = r.speed;
    const myIdx = (typeof idx === 'number' ? idx : 0);
    car.gap = ((car.sample - myIdx + n / 2) % n + n) % n - n / 2;
    if (r.prog != null && !st.summary) {
      const gapM = Math.round(r.prog - playerMeters());
      hudText('对手 ' + st.opponent + ' · ' + (gapM >= 0 ? '领先你 ' + gapM + 'm' : '落后你 ' + (-gapM) + 'm'));
    }
  }

  function hudText(s) { buildUi(); const el = $id('mpHudTxt'); if (el) el.textContent = s; }

  function finishRace() {
    if (st.sentFinish) return;
    st.sentFinish = true;
    let won = false;
    if (st.vsAi) {
      // AI 局胜负：原 rivals 名次里是不是第 1（服务器无从核实，信任自报）
      try { won = rivals.rank().findIndex(r => r.indexOf('你') >= 0) === 0; } catch (e) { won = false; }
    }
    // 真人局 won 由服务器按先 finish 者裁定，这里自报值会被忽略
    send({ type: 'finish', won, vs_ai: st.vsAi });
    hudText('已完赛，等待结算…');
  }
  // 退出联机回主菜单：任何状态（未登录/大厅/匹配中/比赛中/结算后）都能走。
  // 比赛中退出先按负结算、匹配中先取消匹配，然后断开 ws、隐藏全部联机界面。
  function exitToMenu() {
    if (typeof settlement !== 'undefined' && settlement.closeOnline) settlement.closeOnline();
    st.phase = 'idle'; st.summary = '';
    stopWaitUi();
    if (st.state === 'racing' && !st.sentFinish) {
      st.sentFinish = true;
      send({ type: 'finish', won: false, vs_ai: st.vsAi }); // 退出按负结算
    } else if (st.state === 'waiting') {
      send({ type: 'cancel_match' });
    }
    const ws = st.ws;
    st.ws = null;
    if (ws) {
      // 先摘回调再关，避免 onclose 把状态改回 auth/waiting 提示
      try { ws.onclose = null; ws.onerror = null; ws.onmessage = null; } catch (e) {}
      try { if (typeof ws.close === 'function') ws.close(); } catch (e) {}
    }
    removeRemoteCar();
    st.state = 'idle'; st.name = null; st.opponent = null; st.vsAi = false;
    st.sentFinish = false; st.peerFinished = false; st.peerLeft = false;
    if (ui) {
      if (ui.dlg.open) ui.dlg.close();
      ui.hud.style.display = 'none';
    }
    msg('');
    try { if (typeof show === 'function') show('menu'); } catch (e) {}
    toast('已退出联机，回到主菜单');
  }
  function quitRace() { exitToMenu(); }
  function endRaceUi() {
    removeRemoteCar();
    if (ui) ui.hud.style.display = 'none';
    if (st.state === 'racing') st.state = 'done';
  }

  // 主循环：独立 rAF，不动 drive.js 的 animate/advance。
  // 每帧做三件事：节流上报位置、把插值位置写回远端车、检测完赛（laps 增加）。
  function localFinish() {
    if (st.state !== 'racing' || st.phase === 'results') return;
    if (!st.summary) finishRace();
    else st.sentFinish = true;
    st.phase = 'results';
    if (ui) ui.hud.style.display = 'none';
    if (st.summary) endRaceUi();
  }
  function rematch() {
    if (st.phase !== 'results') return;
    const connected = st.ws && st.ws.readyState === 1;
    if (!connected) {
      exitToMenu(); open(); msg('连接已断开，请重新登录匹配'); return;
    }
    settlement.closeOnline(); endRaceUi(); st.phase = 'idle';
    if (typeof show === 'function') show('menu');
    open(); startMatch();
  }
  function tick(now) {
    requestAnimationFrame(tick);
    if (st.state !== 'racing') return;
    if (typeof mode !== 'undefined' && mode !== 'play') return;
    if (st.phase === 'results') return;
    const phase = typeof race !== 'undefined' && race.phase || 'running';
    if (phase !== st.phase) {
      st.phase = phase;
      if (!st.peerLeft && !st.peerFinished) hudText((phase==='running'?'比赛中 · ':phase==='countdown'?'倒计时 · ':'准备 · ')+st.gridLabel);
    }
    if (typeof race !== 'undefined' && race.counting) return;
    if (now - st.lastSend >= 1000 / MP_SEND_HZ) { st.lastSend = now; sendPos(now); }
    if (!st.peerLeft && !st.peerFinished) applyRemote(now);
    try {
      if (!st.sentFinish && typeof laps === 'number' && laps > st.startLaps) finishRace();
    } catch (e) {}
  }

  // ------------------------------------------------------------------ 消息
  function renderBoard(rows) {
    if (!rows || !rows.length) { $id('mpBoard').innerHTML = '排行榜暂无数据'; return; }
    $id('mpBoard').innerHTML = '<b>积分排行榜</b><br>' + rows.map((r, i) =>
      (i + 1) + '. ' + escapeHtml(r.name) + ' · ' + r.score + ' 分 · ' +
      r.wins + ' 胜/' + r.races + ' 场').join('<br>');
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function onMessage(m) {
    switch (m.type) {
      case 'register_result':
      case 'login_result':
        if (m.ok) {
          st.name = m.name; st.state = 'auth';
          store.set('cjMpName', m.name);
          showPane('mpLobby');
          $id('mpWho').textContent = '已登录：' + m.name;
          msg(m.type === 'register_result' ? '注册成功，已自动登录' : '登录成功');
          send({ type: 'leaderboard' });
        } else msg('⚠ ' + (m.error || '登录失败'));
        break;
      case 'waiting': {
        st.waitLeft = Math.round(m.wait_seconds || 15);
        const upd = () => {
          $id('mpWaitTxt').textContent =
            '正在匹配真人对手… 还等 ' + Math.max(0, st.waitLeft) + ' 秒，没人就 AI 补位';
        };
        upd(); stopWaitUi();
        st.waitTimer = setInterval(() => { st.waitLeft--; upd(); }, 1000);
        break;
      }
      case 'matched':
        beginRace(m.opponent, !!m.vs_ai, m.opponent_car);
        break;
      case 'match_cancelled':
        stopWaitUi(); break;
      case 'peer_pos':
        if (st.state==='racing' && !st.peerLeft && !st.peerFinished) onPeerPos(m); break;
      case 'peer_finished':
        if (st.state!=='racing' || st.phase==='results') break;
        st.peerFinished = true;
        if (st.remoteCar && typeof N==='number') {
          st.remoteCar.prog = (st.startLaps+1)*N*SAMPLE_M;
          st.remoteCar.speed = st.remoteCar.target = 0;
        }
        toast('对手已完赛，你跑完本圈结算');
        hudText('对手已完赛 · 跑完本圈结算（或点结束联机）');
        break;
      case 'peer_left':
        if (st.state!=='racing' || st.phase==='results') break;
        st.peerLeft = true;
        if (!st.peerFinished) removeRemoteCar();
        toast('对手已退出，比赛继续');
        hudText('对手已退出 · 继续完赛');
        break;
      case 'settled': {
        if (st.state !== 'racing') break;
        const d = m.delta || 0;
        st.sentFinish = true;
        st.summary = (m.won?'联机获胜':'联机结束')+' · 积分 '+(d>=0?'+':'')+d+(m.ignored?'（本局未计分）':'');
        renderBoard(m.leaderboard);
        // A server result may precede the local finish. Never cover the race
        // or the replay with the lobby dialog.
        if (st.phase === 'results') {
          endRaceUi();
          if (typeof settlement!=='undefined' && settlement.onlineScore) settlement.onlineScore(st.summary);
        } else hudText(st.summary+' · 继续完赛');
        break;
      }
      case 'leaderboard':
        renderBoard(m.rows); break;
      case 'error':
        msg('⚠ ' + (m.error || '服务器错误')); break;
    }
  }

  function init() {
    buildUi();
    requestAnimationFrame(tick);
  }
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading')
      document.addEventListener('DOMContentLoaded', init);
    else init();
  }

  // 暴露给自动化测试与调试（不影响游戏）
  return { open, exitToMenu, localFinish, rematch, state: st, _onMessage: onMessage, _tick: tick,
           _interp: interpRemote, _beginRace: beginRace, _serverUrl: serverUrl };
})();
