'use strict';
(() => {
  // ===== 基本設定 =====
  const W = 960, H = 540;          // 論理解像度（16:9）
  const HORIZON = 255;             // 地平線
  const TOP = 300, BOTTOM = 505;   // プレイヤーが移動できる範囲（足元のy）
  const PX = 210;                  // プレイヤーのx座標
  const MOVE_SPEED = 340;          // 上下移動速度(px/s)
  const MAX_HP = 100;
  const FONT = '"Hiragino Kaku Gothic ProN","Hiragino Sans","Noto Sans JP","Yu Gothic",Meiryo,sans-serif';

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  let pixelScale = 1;

  function resize() {
    const vw = window.innerWidth, vh = window.innerHeight;
    const s = Math.min(vw / W, vh / H);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.style.width = Math.floor(W * s) + 'px';
    canvas.style.height = Math.floor(H * s) + 'px';
    canvas.width = Math.round(W * s * dpr);
    canvas.height = Math.round(H * s * dpr);
    pixelScale = canvas.width / W;
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 200));
  resize();

  // ===== ユーティリティ =====
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;

  function loadBest() {
    try { return Number(localStorage.getItem('ninjaHorseDashBest')) || 0; } catch (e) { return 0; }
  }
  function saveBest(v) {
    try { localStorage.setItem('ninjaHorseDashBest', String(v)); } catch (e) { /* 保存できなくても続行 */ }
  }
  function vibrate(ms) {
    try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* noop */ }
  }

  // ===== 背景レイヤー =====
  function makeRidge(width, step, base, amp, seed) {
    const pts = [];
    const n = Math.round(width / step);
    for (let i = 0; i <= n; i++) {
      const x = (i / n) * Math.PI * 2;
      pts.push(base + amp * (0.55 * Math.sin(x * 2 + seed) + 0.3 * Math.sin(x * 5 + seed * 2) + 0.15 * Math.sin(x * 11 + seed * 3)));
    }
    return { width, step: width / n, pts };
  }
  const ridgeFar = makeRidge(1600, 20, 120, 60, 1.3);
  const ridgeNear = makeRidge(1300, 20, 60, 35, 4.1);

  const trees = [];
  for (let x = 0; x < 1400; x += rand(40, 110)) trees.push({ x, h: rand(30, 70), w: rand(14, 24) });
  const TREE_TILE = 1400;

  const tufts = [];
  for (let i = 0; i < 70; i++) tufts.push({ x: rand(0, 1200), y: rand(HORIZON + 12, H - 4), s: rand(0.6, 1.3) });
  const TUFT_TILE = 1200;

  function drawRidge(layer, offset, baseY, color) {
    const o = -(offset % layer.width);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(o, baseY);
    for (let rep = 0; rep < 2; rep++) {
      for (let i = 0; i < layer.pts.length; i++) {
        ctx.lineTo(o + rep * layer.width + i * layer.step, baseY - layer.pts[i]);
      }
    }
    ctx.lineTo(o + layer.width * 2, baseY);
    ctx.closePath();
    ctx.fill();
  }

  function drawBackground(worldX) {
    // 空
    const sky = ctx.createLinearGradient(0, 0, 0, HORIZON);
    sky.addColorStop(0, '#2b1d4e');
    sky.addColorStop(0.55, '#a8456b');
    sky.addColorStop(1, '#f6a65a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, HORIZON + 2);

    // 夕日
    const sunX = 640, sunY = HORIZON - 70;
    const glow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 180);
    glow.addColorStop(0, 'rgba(255,230,160,0.9)');
    glow.addColorStop(0.3, 'rgba(255,170,90,0.35)');
    glow.addColorStop(1, 'rgba(255,140,80,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 180, sunY - 180, 360, 360);
    ctx.fillStyle = '#ffe3a3';
    ctx.beginPath(); ctx.arc(sunX, sunY, 46, 0, Math.PI * 2); ctx.fill();

    // 山
    drawRidge(ridgeFar, worldX * 0.06, HORIZON, '#6a3a6e');
    drawRidge(ridgeNear, worldX * 0.15, HORIZON, '#4a2a55');

    // 木々のシルエット
    ctx.fillStyle = '#2d1b38';
    const to = -((worldX * 0.4) % TREE_TILE);
    for (let rep = 0; rep < 2; rep++) {
      for (const t of trees) {
        const x = to + rep * TREE_TILE + t.x;
        if (x < -40 || x > W + 40) continue;
        ctx.beginPath();
        ctx.moveTo(x, HORIZON - t.h);
        ctx.lineTo(x + t.w, HORIZON + 2);
        ctx.lineTo(x - t.w, HORIZON + 2);
        ctx.closePath();
        ctx.fill();
      }
    }

    // 地面
    const ground = ctx.createLinearGradient(0, HORIZON, 0, H);
    ground.addColorStop(0, '#7a5a3a');
    ground.addColorStop(0.3, '#a07a4c');
    ground.addColorStop(1, '#c49a62');
    ctx.fillStyle = ground;
    ctx.fillRect(0, HORIZON, W, H - HORIZON);

    // 地面の筋（スピード感）
    ctx.strokeStyle = 'rgba(90,60,30,0.25)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const y = HORIZON + 18 + i * i * 7;
      const len = 120 + i * 40;
      const gap = 320 + i * 60;
      const off = -((worldX * (0.6 + i * 0.1)) % gap);
      ctx.beginPath();
      for (let x = off; x < W; x += gap) { ctx.moveTo(x, y); ctx.lineTo(x + len, y); }
      ctx.stroke();
    }

    // 草むら
    ctx.strokeStyle = '#6b7a32';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    const go = -(worldX % TUFT_TILE);
    ctx.beginPath();
    for (let rep = 0; rep < 2; rep++) {
      for (const g of tufts) {
        const x = go + rep * TUFT_TILE + g.x;
        if (x < -20 || x > W + 20) continue;
        const s = g.s * (0.6 + (g.y - HORIZON) / (H - HORIZON) * 0.6);
        ctx.moveTo(x - 5 * s, g.y - 9 * s); ctx.lineTo(x, g.y);
        ctx.lineTo(x + 1 * s, g.y - 12 * s); ctx.moveTo(x, g.y);
        ctx.lineTo(x + 6 * s, g.y - 8 * s);
      }
    }
    ctx.stroke();
  }

  // ===== 馬の描画（右向き・足元が原点） =====
  const PLAYER_HORSE = { body: '#8b5a2b', shade: '#6e431d', far: '#5a3616', mane: '#2a1a10', hoof: '#1d1410', belly: '#a06c38' };
  const BIG_HORSE = { body: '#efe9dc', shade: '#cfc5b2', far: '#b3a893', mane: '#fffaf0', hoof: '#4a4038', belly: '#fbf8f0' };

  function drawLeg(hx, hy, ph, color, hoof, width) {
    const L1 = 24, L2 = 27;
    const a = Math.sin(ph) * 0.7;
    const la = a - Math.max(0, Math.cos(ph)) * 1.3 - 0.05;
    const kx = hx + Math.sin(a) * L1, ky = hy + Math.cos(a) * L1;
    const fx = kx + Math.sin(la) * L2, fy = ky + Math.cos(la) * L2;
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = width + 4;
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(kx, ky); ctx.stroke();
    ctx.lineWidth = width;
    ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(fx, fy); ctx.stroke();
    ctx.fillStyle = hoof;
    ctx.beginPath(); ctx.arc(fx, fy, width * 0.62, 0, Math.PI * 2); ctx.fill();
  }

  function drawHorse(phase, pal) {
    const bob = Math.sin(phase * 2) * 3;
    const hipY = -50 + bob;

    // 奥の脚
    drawLeg(-30, hipY, phase + 0.55, pal.far, pal.hoof, 8);
    drawLeg(30, hipY, phase + Math.PI + 0.55, pal.far, pal.hoof, 8);

    // しっぽ
    const tw = Math.sin(phase * 2.2) * 7;
    ctx.strokeStyle = pal.mane;
    ctx.lineCap = 'round';
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(-44, -72 + bob);
    ctx.quadraticCurveTo(-70, -78 + bob + tw * 0.4, -92, -60 + bob + tw);
    ctx.stroke();
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-50, -70 + bob);
    ctx.quadraticCurveTo(-78, -66 + bob + tw * 0.6, -100, -48 + bob + tw * 1.3);
    ctx.stroke();

    // 胴体
    ctx.fillStyle = pal.body;
    ctx.beginPath(); ctx.ellipse(0, -62 + bob, 46, 19, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(-30, -64 + bob, 21, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(30, -62 + bob, 20, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = pal.belly;
    ctx.globalAlpha = 0.5;
    ctx.beginPath(); ctx.ellipse(2, -52 + bob, 34, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = pal.shade;
    ctx.beginPath(); ctx.ellipse(-30, -60 + bob, 14, 12, 0.3, 0, Math.PI * 2); ctx.fill();

    // 首と頭
    ctx.fillStyle = pal.body;
    ctx.beginPath();
    ctx.moveTo(22, -74 + bob);
    ctx.lineTo(44, -104 + bob);
    ctx.lineTo(60, -98 + bob);
    ctx.lineTo(48, -60 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.save();
    ctx.translate(62, -98 + bob);
    ctx.rotate(0.55);
    ctx.beginPath(); ctx.ellipse(6, 0, 20, 9.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = pal.shade;
    ctx.beginPath(); ctx.ellipse(20, 2, 6, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // 耳
    ctx.fillStyle = pal.body;
    ctx.beginPath();
    ctx.moveTo(50, -104 + bob); ctx.lineTo(52, -118 + bob); ctx.lineTo(58, -105 + bob);
    ctx.closePath(); ctx.fill();
    // 目
    ctx.fillStyle = '#111';
    ctx.beginPath(); ctx.arc(62, -101 + bob, 2, 0, Math.PI * 2); ctx.fill();
    // たてがみ
    ctx.strokeStyle = pal.mane;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(48, -106 + bob);
    ctx.quadraticCurveTo(32, -96 + bob + tw * 0.3, 20, -78 + bob);
    ctx.stroke();

    // 手前の脚
    drawLeg(-30, hipY, phase, pal.shade, pal.hoof, 9);
    drawLeg(30, hipY, phase + Math.PI, pal.shade, pal.hoof, 9);
  }

  // ===== 忍者 =====
  function drawNinja(phase, time) {
    const bob = Math.sin(phase * 2) * 3 - Math.sin(phase * 2 + 0.6) * 1.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 背中の刀
    ctx.strokeStyle = '#3a2a1e';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-4, -92 + bob); ctx.lineTo(-24, -124 + bob); ctx.stroke();
    ctx.strokeStyle = '#c9a43a';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-14, -112 + bob); ctx.lineTo(-20, -108 + bob); ctx.stroke();

    // 脚
    ctx.strokeStyle = '#1a1d36';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(-6, -80 + bob); ctx.lineTo(8, -70 + bob); ctx.lineTo(4, -54 + bob);
    ctx.stroke();

    // 胴
    ctx.lineWidth = 17;
    ctx.strokeStyle = '#232846';
    ctx.beginPath(); ctx.moveTo(-6, -82 + bob); ctx.lineTo(6, -104 + bob); ctx.stroke();
    // 帯
    ctx.strokeStyle = '#7a1f2b';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-12, -86 + bob); ctx.lineTo(2, -84 + bob); ctx.stroke();

    // 腕と手綱
    ctx.strokeStyle = '#232846';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(6, -102 + bob); ctx.lineTo(18, -92 + bob); ctx.lineTo(30, -90 + bob); ctx.stroke();
    ctx.strokeStyle = '#3b2412';
    ctx.lineWidth = 1.5;
    const hb = Math.sin(phase * 2) * 3;
    ctx.beginPath(); ctx.moveTo(31, -90 + bob); ctx.lineTo(64, -94 + hb); ctx.stroke();

    // はちまきのたなびき
    const w1 = Math.sin(time * 18) * 4, w2 = Math.sin(time * 18 + 1.4) * 5;
    ctx.strokeStyle = '#d93636';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(2, -122 + bob);
    ctx.quadraticCurveTo(-14, -124 + bob + w1, -32, -118 + bob + w2);
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(2, -121 + bob);
    ctx.quadraticCurveTo(-12, -116 + bob + w2, -28, -110 + bob + w1);
    ctx.stroke();

    // 頭
    ctx.fillStyle = '#232846';
    ctx.beginPath(); ctx.arc(10, -116 + bob, 10.5, 0, Math.PI * 2); ctx.fill();
    // 目元
    ctx.fillStyle = '#f2cba0';
    ctx.beginPath();
    ctx.ellipse(15, -117 + bob, 6, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111';
    ctx.beginPath(); ctx.arc(17, -117 + bob, 1.6, 0, Math.PI * 2); ctx.fill();
    // はちまき
    ctx.strokeStyle = '#d93636';
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(10, -116 + bob, 10.5, Math.PI * 1.05, Math.PI * 1.85); ctx.stroke();
  }

  // ===== 岩・アイテム =====
  function makeRock(x, y, big) {
    const r = big ? rand(29, 36) : rand(19, 25);
    const verts = [];
    const n = 9;
    for (let i = 0; i < n; i++) verts.push(rand(0.78, 1.05));
    return { x, y, r, verts, big, dmg: big ? 30 : 18, tint: rand(-12, 12) };
  }

  function drawRock(rk) {
    const { x, y, r } = rk;
    ctx.fillStyle = 'rgba(40,25,10,0.35)';
    ctx.beginPath(); ctx.ellipse(x + 4, y, r * 1.15, r * 0.28, 0, 0, Math.PI * 2); ctx.fill();
    const cy = y - r * 0.6;
    const c = 120 + rk.tint;
    const grd = ctx.createLinearGradient(x - r, cy - r, x + r, cy + r);
    grd.addColorStop(0, `rgb(${c + 50},${c + 46},${c + 40})`);
    grd.addColorStop(1, `rgb(${c - 50},${c - 52},${c - 55})`);
    ctx.fillStyle = grd;
    ctx.beginPath();
    const n = rk.verts.length;
    for (let i = 0; i < n; i++) {
      const a = Math.PI + (i / (n - 1)) * Math.PI; // 上半分を作る
      const rr = r * rk.verts[i];
      const px = x + Math.cos(a) * rr * 1.1;
      const py = cy + Math.sin(a) * rr * 0.85;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.lineTo(x + r * 1.05, y - 2);
    ctx.lineTo(x - r * 1.05, y - 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(30,25,20,0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // ひび
    ctx.beginPath();
    ctx.moveTo(x - r * 0.1, cy - r * 0.5);
    ctx.lineTo(x + r * 0.1, cy - r * 0.1);
    ctx.lineTo(x - r * 0.05, cy + r * 0.25);
    ctx.stroke();
    // ハイライト
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.ellipse(x - r * 0.4, cy - r * 0.45, r * 0.25, r * 0.12, -0.5, 0, Math.PI * 2); ctx.fill();
  }

  function drawOnigiri(it, time) {
    const x = it.x, y = it.y;
    const float = Math.sin(time * 4 + it.seed) * 4;
    ctx.fillStyle = 'rgba(40,25,10,0.3)';
    ctx.beginPath(); ctx.ellipse(x, y, 16, 5, 0, 0, Math.PI * 2); ctx.fill();
    const cy = y - 30 + float;
    const glow = ctx.createRadialGradient(x, cy, 4, x, cy, 34);
    glow.addColorStop(0, 'rgba(255,255,200,0.6)');
    glow.addColorStop(1, 'rgba(255,255,200,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 34, cy - 34, 68, 68);
    ctx.fillStyle = '#fffdf5';
    ctx.strokeStyle = '#d8d2c0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, cy - 17);
    ctx.quadraticCurveTo(x + 4, cy - 18, x + 17, cy + 9);
    ctx.quadraticCurveTo(x + 18, cy + 14, x + 12, cy + 14);
    ctx.lineTo(x - 12, cy + 14);
    ctx.quadraticCurveTo(x - 18, cy + 14, x - 17, cy + 9);
    ctx.quadraticCurveTo(x - 4, cy - 18, x, cy - 17);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#1e2b22';
    ctx.fillRect(x - 7, cy + 2, 14, 12);
  }

  // ===== ゲーム状態 =====
  let state = 'title';   // title | play | over
  let paused = false;
  let time = 0;          // 全体時間（演出用）
  let runTime = 0;       // プレイ時間
  let speed = 220;
  let worldX = 0;
  let dist = 0;
  let best = loadBest();
  let newBest = false;
  let overTime = 0;
  let player, bigHorse, rocks, items, parts, texts, speedLines;
  let spawnT, itemT, shake, flash;

  function reset() {
    runTime = 0;
    speed = 330;
    dist = 0;
    player = { y: (TOP + BOTTOM) / 2, target: null, hp: MAX_HP, shownHp: MAX_HP, inv: 0, phase: 0 };
    bigHorse = { y: TOP + 40, ty: TOP + 40, phase: 1.3, retarget: 1, xOff: 0 };
    rocks = [];
    items = [];
    parts = [];
    texts = [];
    speedLines = [];
    spawnT = 1.4;
    itemT = rand(9, 14);
    shake = 0;
    flash = 0;
    newBest = false;
  }
  reset();

  function startGame() {
    reset();
    state = 'play';
    paused = false;
  }

  function gameOver() {
    state = 'over';
    overTime = 0;
    const d = Math.floor(dist);
    if (d > best) { best = d; newBest = true; saveBest(best); }
    vibrate([60, 40, 120]);
  }

  function action() {
    if (state === 'title') startGame();
    else if (state === 'over' && overTime > 0.7) startGame();
    else if (state === 'play' && paused) paused = false;
  }

  function togglePause() {
    if (state === 'play') paused = !paused;
  }

  // ===== 入力 =====
  const keys = {};
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'Space', 'KeyW', 'KeyS'].includes(e.code)) e.preventDefault();
    if (!keys[e.code]) {
      if (e.code === 'Space' || e.code === 'Enter') action();
      if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
    }
    keys[e.code] = true;
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

  function toLocal(e) {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  }

  const PAUSE_BTN = { x: W - 62, y: 12, w: 48, h: 48 };
  let drag = null;
  let triedFullscreen = false;

  function tryFullscreenLandscape(e) {
    if (triedFullscreen || e.pointerType !== 'touch') return;
    triedFullscreen = true;
    try {
      const el = document.documentElement;
      const req = el.requestFullscreen || el.webkitRequestFullscreen;
      if (req) {
        const p = req.call(el);
        if (p && p.then) {
          p.then(() => {
            try { screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {}); } catch (err) { /* noop */ }
          }).catch(() => {});
        }
      }
    } catch (err) { /* noop */ }
  }

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const p = toLocal(e);
    if (state === 'play' && p.x > PAUSE_BTN.x - 10 && p.y < PAUSE_BTN.y + PAUSE_BTN.h + 10) {
      togglePause();
      return;
    }
    if (state !== 'play' || paused) {
      if (state === 'title') tryFullscreenLandscape(e);
      action();
      return;
    }
    drag = { id: e.pointerId, sy: p.y, py: player.y };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id || state !== 'play') return;
    const p = toLocal(e);
    player.target = clamp(drag.py + (p.y - drag.sy) * 1.4, TOP, BOTTOM);
  });
  const endDrag = (e) => { if (drag && e.pointerId === drag.id) drag = null; };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'play') paused = true;
  });
  document.addEventListener('contextmenu', (e) => e.preventDefault());

  // ===== パーティクル =====
  function addDust(x, y, n, vxBase) {
    for (let i = 0; i < n; i++) {
      parts.push({
        x: x + rand(-6, 6), y: y - rand(0, 6), vx: vxBase + rand(-40, 40), vy: rand(-50, -10),
        life: rand(0.35, 0.7), max: 0.7, r: rand(4, 9), color: '160,120,80', grow: 18,
      });
    }
  }
  function addShards(x, y, n) {
    for (let i = 0; i < n; i++) {
      parts.push({
        x, y, vx: rand(-260, 120), vy: rand(-320, -80), g: 900,
        life: rand(0.5, 0.9), max: 0.9, r: rand(3, 6), color: '110,105,100', square: true,
      });
    }
  }
  function addSparkles(x, y) {
    for (let i = 0; i < 14; i++) {
      const a = rand(0, Math.PI * 2), s = rand(60, 180);
      parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.4, 0.7), max: 0.7, r: rand(2, 4), color: '255,240,150' });
    }
  }

  // ===== 岩の出現 =====
  const LANES = 5;
  function laneY(i) { return TOP + 12 + (i / (LANES - 1)) * (BOTTOM - TOP - 24); }

  function spawnWave() {
    let count = 1;
    if (runTime > 20 && Math.random() < 0.45) count = 2;
    if (runTime > 50 && Math.random() < 0.3) count = 3;
    // 必ず通れる隙間が残るように、レーンを重複なしで選ぶ（最大3つ / 5レーン）
    const lanes = [0, 1, 2, 3, 4].sort(() => Math.random() - 0.5).slice(0, count);
    lanes.forEach((ln, i) => {
      const big = Math.random() < clamp(0.2 + runTime * 0.006, 0.2, 0.5);
      const x = W + 60 + (count === 3 ? i * 140 : rand(0, 50));
      rocks.push(makeRock(x, laneY(ln) + rand(-10, 10), big));
    });
    rocks.sort((a, b) => a.x - b.x);
  }

  // ===== 更新 =====
  function update(dt) {
    time += dt;
    const playing = state === 'play' && !paused;

    if (state === 'play' && paused) return;

    if (playing) {
      runTime += dt;
      speed = Math.min(980, 330 + runTime * 9);
    } else if (state === 'title') {
      speed = 300;
    } else if (state === 'over') {
      overTime += dt;
      speed = Math.max(0, speed - 500 * dt);
    }

    worldX += speed * dt;
    if (playing) dist += (speed * dt) / 32;

    // プレイヤー移動
    const up = keys.ArrowUp || keys.KeyW;
    const down = keys.ArrowDown || keys.KeyS;
    if (playing) {
      if (up || down) {
        player.target = null;
        player.y += (down ? 1 : -1) * MOVE_SPEED * dt;
      } else if (player.target !== null) {
        const d = player.target - player.y;
        const step = MOVE_SPEED * 1.4 * dt;
        player.y += Math.abs(d) < step ? d : Math.sign(d) * step;
      }
      player.y = clamp(player.y, TOP, BOTTOM);
    } else if (state === 'title') {
      player.y = lerp(player.y, (TOP + BOTTOM) / 2 + Math.sin(time * 0.8) * 50, 0.03);
    }
    const gallopRate = state === 'over' ? speed / 60 : speed / 38;
    player.phase += dt * Math.max(gallopRate, state === 'over' ? 0 : 6);
    if (player.inv > 0) player.inv -= dt;
    player.shownHp = lerp(player.shownHp, player.hp, Math.min(1, dt * 6));

    // 大きな馬（ゆらゆら上下に走る）
    bigHorse.phase += dt * 9.5;
    bigHorse.retarget -= dt;
    if (bigHorse.retarget <= 0) {
      bigHorse.ty = rand(TOP - 10, BOTTOM - 60);
      bigHorse.retarget = rand(1.2, 2.8);
    }
    bigHorse.y = lerp(bigHorse.y, bigHorse.ty, Math.min(1, dt * 1.5));
    if (state === 'over') bigHorse.xOff += dt * 160 * Math.min(1, overTime);

    // 土ぼこり
    if (speed > 50 && Math.random() < dt * 30) addDust(PX - 40, player.y, 1, -speed * 0.35);
    if (Math.random() < dt * 20) addDust(W - 90 + bigHorse.xOff, bigHorse.y, 1, -speed * 0.35);

    // スピード線
    if (playing && speed > 550 && Math.random() < dt * (speed - 500) / 18) {
      speedLines.push({ x: W + 20, y: rand(20, H - 20), len: rand(60, 160), life: 1 });
    }
    for (const s of speedLines) { s.x -= speed * 2.2 * dt; }
    speedLines = speedLines.filter((s) => s.x + s.len > -10);

    if (playing) {
      // 岩の出現
      spawnT -= dt;
      if (spawnT <= 0) {
        spawnWave();
        const base = clamp(1.25 - runTime * 0.012, 0.45, 1.25);
        spawnT = base * rand(0.75, 1.25);
      }
      // おにぎり（回復）
      itemT -= dt;
      if (itemT <= 0) {
        items.push({ x: W + 60, y: laneY(Math.floor(rand(0, LANES))), seed: rand(0, 6) });
        itemT = rand(10, 17);
      }
    }

    // 岩とアイテムの移動・当たり判定
    for (const rk of rocks) {
      rk.x -= speed * dt;
      if (playing && !rk.dead && player.inv <= 0 &&
          Math.abs(rk.x - PX) < rk.r * 0.8 + 46 &&
          Math.abs(rk.y - player.y) < rk.r * 0.45 + 16) {
        rk.dead = true;
        player.hp = Math.max(0, player.hp - rk.dmg);
        player.inv = 1.1;
        shake = 0.35;
        flash = 0.3;
        addShards(rk.x, rk.y - rk.r * 0.6, 14);
        texts.push({ x: PX, y: player.y - 140, text: `-${rk.dmg}`, color: '#ff5a5a', life: 0.9 });
        vibrate(80);
        if (player.hp <= 0) gameOver();
      }
    }
    rocks = rocks.filter((rk) => !rk.dead && rk.x > -80);

    for (const it of items) {
      it.x -= speed * dt;
      if (playing && !it.got && Math.abs(it.x - PX) < 50 && Math.abs(it.y - player.y) < 30) {
        it.got = true;
        const heal = Math.min(20, MAX_HP - player.hp);
        player.hp += heal;
        addSparkles(it.x, it.y - 30);
        texts.push({ x: PX, y: player.y - 140, text: '+20 回復!', color: '#7dff8a', life: 0.9 });
      }
    }
    items = items.filter((it) => !it.got && it.x > -60);

    for (const p of parts) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.g) p.vy += p.g * dt;
      if (p.grow) p.r += p.grow * dt;
    }
    parts = parts.filter((p) => p.life > 0);

    for (const t of texts) { t.life -= dt; t.y -= 50 * dt; }
    texts = texts.filter((t) => t.life > 0);

    if (shake > 0) shake -= dt;
    if (flash > 0) flash -= dt;
  }

  // ===== 描画 =====
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawShadow(x, y, rx, ry) {
    ctx.fillStyle = 'rgba(40,25,10,0.3)';
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
  }

  function drawPlayer() {
    const blink = player.inv > 0 && Math.floor(player.inv * 12) % 2 === 0;
    drawShadow(PX, player.y + 2, 60, 9);
    ctx.save();
    if (blink) ctx.globalAlpha = 0.35;
    ctx.translate(PX, player.y);
    drawHorse(player.phase, PLAYER_HORSE);
    drawNinja(player.phase, time);
    ctx.restore();
  }

  function drawBigHorse() {
    const s = 2.5;
    const x = W + 15 + bigHorse.xOff;
    drawShadow(x - 40, bigHorse.y + 3, 150, 18);
    ctx.save();
    ctx.translate(x, bigHorse.y);
    ctx.scale(s, s);
    drawHorse(bigHorse.phase, BIG_HORSE);
    ctx.restore();
  }

  function drawWorld() {
    drawBackground(worldX);

    // スピード線（背景寄り）
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const s of speedLines) { ctx.moveTo(s.x, s.y); ctx.lineTo(s.x + s.len, s.y); }
    ctx.stroke();

    // yの小さい順に描いて奥行きを出す
    const list = [];
    list.push({ y: player.y, draw: drawPlayer });
    list.push({ y: bigHorse.y, draw: drawBigHorse });
    for (const rk of rocks) list.push({ y: rk.y, draw: () => drawRock(rk) });
    for (const it of items) list.push({ y: it.y, draw: () => drawOnigiri(it, time) });
    list.sort((a, b) => a.y - b.y);
    for (const o of list) o.draw();

    for (const p of parts) {
      const a = Math.max(0, p.life / p.max);
      ctx.fillStyle = `rgba(${p.color},${(a * 0.7).toFixed(3)})`;
      if (p.square) ctx.fillRect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
      else { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); }
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const t of texts) {
      ctx.globalAlpha = Math.min(1, t.life * 2);
      ctx.font = `bold 26px ${FONT}`;
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }

  function outlinedText(text, x, y, size, color, align = 'center', weight = 'bold') {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(3, size * 0.18);
    ctx.strokeStyle = 'rgba(20,10,30,0.85)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  function drawHUD() {
    // 体力バー
    const bx = 20, by = 18, bw = 260, bh = 24;
    outlinedText('体力', bx, by + bh / 2, 20, '#fff', 'left');
    const x0 = bx + 50;
    roundRect(x0 - 3, by - 3, bw + 6, bh + 6, 8);
    ctx.fillStyle = 'rgba(20,10,30,0.75)';
    ctx.fill();
    const ratio = player.hp / MAX_HP;
    const shown = player.shownHp / MAX_HP;
    if (shown > ratio) {
      ctx.fillStyle = '#ffd36b';
      roundRect(x0, by, Math.max(0, bw * shown), bh, 6); ctx.fill();
    }
    if (ratio > 0) {
      const col = ratio > 0.5 ? '#4cd964' : ratio > 0.25 ? '#ffb030' : '#ff4b4b';
      ctx.fillStyle = col;
      roundRect(x0, by, Math.max(10, bw * ratio), bh, 6); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      roundRect(x0 + 3, by + 3, Math.max(4, bw * ratio - 6), bh * 0.3, 3); ctx.fill();
    }
    outlinedText(`${Math.ceil(player.hp)}`, x0 + bw / 2, by + bh / 2 + 1, 16, '#fff');

    // 距離
    outlinedText(`${Math.floor(dist)} m`, W / 2, 32, 34, '#fff8e0');
    outlinedText(`ベスト ${best} m`, W / 2, 62, 15, '#ffd9a0', 'center', 'normal');

    // スピード
    outlinedText(`${Math.round(speed / 32 * 3.6)} km/h`, PAUSE_BTN.x - 14, 36, 18, '#ffffff', 'right');

    // ポーズボタン
    const b = PAUSE_BTN;
    roundRect(b.x, b.y, b.w, b.h, 10);
    ctx.fillStyle = 'rgba(20,10,30,0.55)';
    ctx.fill();
    ctx.fillStyle = '#fff';
    if (paused) {
      ctx.beginPath();
      ctx.moveTo(b.x + 18, b.y + 13); ctx.lineTo(b.x + 36, b.y + 24); ctx.lineTo(b.x + 18, b.y + 35);
      ctx.closePath(); ctx.fill();
    } else {
      ctx.fillRect(b.x + 15, b.y + 13, 6, 22);
      ctx.fillRect(b.x + 27, b.y + 13, 6, 22);
    }
  }

  function dim(a) {
    ctx.fillStyle = `rgba(15,8,25,${a})`;
    ctx.fillRect(0, 0, W, H);
  }

  const isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;

  function drawTitle() {
    dim(0.35);
    const y = 150 + Math.sin(time * 2) * 4;
    outlinedText('忍者ホースダッシュ', W / 2, y, 64, '#ffe9b0');
    outlinedText('〜 巨大な白馬を追いかけろ！ 〜', W / 2, y + 56, 22, '#ffd0d0', 'center', 'normal');

    roundRect(W / 2 - 280, 268, 560, 120, 16);
    ctx.fillStyle = 'rgba(20,10,30,0.6)';
    ctx.fill();
    outlinedText('PC：↑↓ キー（W / S）で上下に移動', W / 2, 296, 20, '#fff', 'center', 'normal');
    outlinedText('スマホ：画面を上下にドラッグして移動', W / 2, 326, 20, '#fff', 'center', 'normal');
    outlinedText('岩をよけて、おにぎりで体力回復！', W / 2, 356, 20, '#bfffc4', 'center', 'normal');

    if (Math.floor(time * 2) % 2 === 0) {
      outlinedText(isTouch ? 'タップしてスタート' : 'クリック / Space でスタート', W / 2, 430, 30, '#ffffff');
    }
    if (best > 0) outlinedText(`ベスト記録：${best} m`, W / 2, 480, 20, '#ffd9a0', 'center', 'normal');
  }

  function drawPause() {
    dim(0.55);
    outlinedText('一時停止中', W / 2, H / 2 - 20, 48, '#fff');
    outlinedText(isTouch ? 'タップで再開' : 'クリック / Space / P で再開', W / 2, H / 2 + 36, 22, '#ffd9a0', 'center', 'normal');
  }

  function drawOver() {
    dim(Math.min(0.6, overTime));
    if (overTime < 0.3) return;
    outlinedText('ゲームオーバー', W / 2, 150, 60, '#ff7070');
    outlinedText('走った距離', W / 2, 225, 22, '#fff', 'center', 'normal');
    outlinedText(`${Math.floor(dist)} m`, W / 2, 275, 64, '#fff2c0');
    if (newBest) {
      const s = 1 + Math.sin(time * 6) * 0.05;
      ctx.save();
      ctx.translate(W / 2, 335);
      ctx.scale(s, s);
      outlinedText('★ 新記録！ ★', 0, 0, 30, '#ffd84a');
      ctx.restore();
    } else {
      outlinedText(`ベスト記録：${best} m`, W / 2, 335, 22, '#ffd9a0', 'center', 'normal');
    }
    if (overTime > 0.7 && Math.floor(time * 2) % 2 === 0) {
      outlinedText(isTouch ? 'タップでリトライ' : 'クリック / Space でリトライ', W / 2, 420, 28, '#ffffff');
    }
  }

  function render() {
    ctx.setTransform(pixelScale, 0, 0, pixelScale, 0, 0);
    ctx.save();
    if (shake > 0 && !paused) {
      const m = shake * 26;
      ctx.translate(rand(-m, m), rand(-m, m));
    }
    drawWorld();
    ctx.restore();

    if (flash > 0) {
      ctx.fillStyle = `rgba(255,40,40,${(flash * 1.1).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    }
    // 体力が少ないときは画面の縁を赤く
    if (state === 'play' && player.hp <= 30) {
      const pulse = 0.25 + Math.sin(time * 6) * 0.12;
      const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, W * 0.65);
      g.addColorStop(0, 'rgba(255,0,0,0)');
      g.addColorStop(1, `rgba(255,0,0,${pulse.toFixed(3)})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }

    if (state === 'play' || state === 'over') drawHUD();
    if (state === 'title') drawTitle();
    if (state === 'play' && paused) drawPause();
    if (state === 'over') drawOver();
  }

  // ===== メインループ =====
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
