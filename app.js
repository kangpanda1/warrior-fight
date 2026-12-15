'use strict';
/* Warrior Fight - tap idle + parry. Palet flat: latar teal gelap, emas, merah. */
var cv = document.getElementById('cv');
var cx = cv.getContext('2d');
var W = 0, H = 0, DPR = 1;
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  cv.width = W * DPR; cv.height = H * DPR;
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
}
window.addEventListener('resize', resize); resize();

/* ---------- save ---------- */
var SAVE_KEY = 'wf-save-v1';
function defaults() {
  return { coins: 0, wave: 1, hp: 100, combo: 0, parries: 0, kills: 0,
    lvl: { sword: 0, auto: 0, crit: 0, parry: 0, coin: 0, regen: 0 },
    lastSeen: Date.now() };
}
var S = (function () {
  try {
    var raw = localStorage.getItem(SAVE_KEY);
    if (raw) { var s = JSON.parse(raw); var d = defaults();
      for (var k in d) { if (!(k in s)) s[k] = d[k]; }
      for (k in d.lvl) { if (!(k in s.lvl)) s.lvl[k] = 0; }
      return s; }
  } catch (e) {}
  return defaults();
})();
function saveNow() { S.lastSeen = Date.now(); try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {} }
setInterval(saveNow, 5000);
window.addEventListener('visibilitychange', function () { if (document.hidden) saveNow(); });

/* ---------- stat turunan ---------- */
function tapDmg() { return 5 * Math.pow(1.6, S.lvl.sword); }
function autoDps() { return 2.2 * Math.pow(1.55, S.lvl.auto); }
function critCh() { return Math.min(0.05 + 0.02 * S.lvl.crit, 0.6); }
function parryWin() { return 0.35 + 0.05 * S.lvl.parry; }
function maxHp() { return 100 + 25 * S.lvl.regen; }
function regen() { return 2 + 1.5 * S.lvl.regen; }
function coinMult() { return (1 + 0.10 * S.lvl.coin) * (1 + 0.05 * Math.min(S.combo, 20)); }
function eHp(w) { return 40 * Math.pow(1.33, w - 1) * (w % 5 === 0 ? 6 : 1); }
var UPS = [
  { k: 'sword', name: 'Pedang', base: 20, g: 1.7, info: function (l) { return 'damage tap ' + fmt(5 * Math.pow(1.6, l)) + ' (+' + Math.round((Math.pow(1.6, l + 1) - Math.pow(1.6, l)) * 50) + '%)'; } },
  { k: 'auto', name: 'Auto', base: 30, g: 1.75, info: function (l) { return fmt(2.2 * Math.pow(1.55, l)) + ' dps pas idle'; } },
  { k: 'crit', name: 'Kritikal', base: 120, g: 2.4, info: function (l) { return Math.round(100 * Math.min(0.05 + 0.02 * l, 0.6)) + '% peluang x3'; } },
  { k: 'parry', name: 'Parry', base: 90, g: 2.0, info: function (l) { return 'jendela ' + Math.round((0.35 + 0.05 * l) * 1000) + 'ms'; } },
  { k: 'coin', name: 'Koin', base: 150, g: 2.1, info: function (l) { return 'koin x' + (1 + 0.10 * l).toFixed(1); } },
  { k: 'regen', name: 'Pulih', base: 80, g: 1.9, info: function (l) { return fmt(100 + 25 * l) + ' hp, pulih ' + (2 + 1.5 * l).toFixed(1) + '/dtk'; } }
];
function upCost(u) { return Math.ceil(u.base * Math.pow(u.g, S.lvl[u.k])); }

/* ---------- format ---------- */
function fmt(n) {
  if (n < 1000) return '' + Math.floor(n);
  if (n < 1e6) { var a = n / 1e3; return (a < 10 ? a.toFixed(2) : a < 100 ? a.toFixed(1) : a.toFixed(0)).replace('.', ',') + 'rb'; }
  if (n < 1e9) { var b = n / 1e6; return (b < 10 ? b.toFixed(2) : b < 100 ? b.toFixed(1) : b.toFixed(0)).replace('.', ',') + 'jt'; }
  return (n / 1e9).toFixed(2).replace('.', ',') + 'M';
}

/* ---------- audio kecil (sintesis sendiri) ---------- */
var AC = null;
function ac() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } if (AC && AC.state === 'suspended') { try { AC.resume(); } catch (e) {} } return AC; }
function blip(f, d, type, vol) { var a = ac(); if (!a) return; var o = a.createOscillator(), g = a.createGain(); o.type = type || 'square'; o.frequency.value = f; g.gain.setValueAtTime(vol || 0.06, a.currentTime); g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + d); o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime + d); }

/* ---------- efek ---------- */
var trauma = 0, hitstopUntil = 0;
function shake(t) { trauma = Math.min(1, Math.max(trauma, t)); }
var floaters = [], parts = [];
function addFloater(x, y, txt, col, size) { floaters.push({ x: x, y: y, txt: txt, col: col || '#fff', size: size || 16, life: 0.9, vy: -60 }); }
function burst(x, y, col, n, spd) { for (var i = 0; i < n; i++) { var a = Math.random() * Math.PI * 2, v = (0.4 + Math.random() * 0.6) * (spd || 220); parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80, life: 0.4 + Math.random() * 0.3, col: col, size: 2 + Math.random() * 3 }); } }
function hitstop(s) { var now = performance.now() / 1000; if (now + s > hitstopUntil) hitstopUntil = now + s; }

/* ---------- musuh ---------- */
var enemy = null;
function spawnEnemy() {
  var boss = S.wave % 5 === 0;
  enemy = { maxHp: eHp(S.wave), hp: eHp(S.wave), boss: boss, phase: 'idle', t: 0,
    windup: Math.max(1.2, 2.6 - S.wave * 0.03) * (boss ? 0.8 : 1),
    strikeCd: 1.4 + Math.random() * 1.6, struck: false, everParried: false,
    stunned: 0, hurt: 0, x: 0 };
}
function killEnemy() {
  var c = enemy.maxHp * 0.5 * coinMult() * (enemy.everParried ? 2 : 1);
  S.coins += c; S.kills++;
  var ex = exX(), ey = groundY() - 90;
  addFloater(ex, ey - 40, '+' + fmt(c), '#e6b23c', 20);
  burst(ex, ey, enemy.boss ? '#e74c3c' : '#c0392b', enemy.boss ? 26 : 14, 260);
  blip(520, 0.14, 'triangle', 0.09);
  shake(enemy.boss ? 0.7 : 0.35);
  S.wave++;
  spawnEnemy();
  saveNow();
  renderPanel();
}
function dealDamage(dmg, crit, silent) {
  enemy.hp -= dmg; enemy.hurt = 0.15;
  var ex = exX() + (Math.random() - 0.5) * 40, ey = groundY() - 120 + (Math.random() - 0.5) * 40;
  addFloater(ex, ey, (crit ? '' : '') + fmt(dmg), crit ? '#e6b23c' : '#e9e2cf', crit ? 24 : 16);
  burst(ex, ey, crit ? '#e6b23c' : '#e9e2cf', crit ? 10 : 5, 160);
  if (!silent) { blip(crit ? 320 : 160, crit ? 0.09 : 0.05, 'square', crit ? 0.07 : 0.045); }
  shake(crit ? 0.45 : 0.15);
  if (crit) hitstop(0.05);
  if (enemy.hp <= 0) killEnemy();
}
function exX() { return W * 0.72; }
function groundY() { return H * 0.74; }
function pxX() { return W * 0.28; }

/* ---------- aksi ---------- */
function attack() {
  if (!enemy || panelOpen()) return;
  var dmg = tapDmg(), crit = Math.random() < critCh();
  if (enemy.everParried && !enemy.parriedUsed) { dmg *= 3; crit = true; enemy.parriedUsed = true; }
  else if (crit) dmg *= 3;
  dealDamage(dmg, crit);
  pSwing = 1;
}
var parryCd = 0;
function tryParry() {
  if (!enemy || parryCd > 0 || panelOpen()) return;
  var ok = false;
  if (enemy.phase === 'windup') {
    var remain = enemy.windup - enemy.t;
    if (remain <= parryWin()) ok = true;
    else parryCd = 0.35;
  } else parryCd = 0.6;
  if (!ok) {
    if (enemy.phase === 'windup') addFloater(exX(), groundY() - 170, 'meleset!', 'rgba(233,226,207,.6)', 14);
    blip(110, 0.08, 'sawtooth', 0.04);
    return;
  }
  enemy.stunned = 1.5; enemy.phase = 'idle'; enemy.t = 0; enemy.strikeCd = 2.6;
  enemy.everParried = true; enemy.parriedUsed = false; enemy.struck = false;
  S.combo++; S.parries++;
  var bonus = enemy.maxHp * 0.15 * coinMult();
  S.coins += bonus;
  addFloater(exX(), groundY() - 200, 'PARRY!', '#e6b23c', 30);
  addFloater(exX(), groundY() - 160, '+' + fmt(bonus), '#e6b23c', 16);
  burst(exX(), groundY() - 110, '#e6b23c', 18, 300);
  hitstop(0.09); shake(0.7);
  blip(880, 0.12, 'triangle', 0.12);
  S.hp = Math.min(maxHp(), S.hp + maxHp() * 0.15);
  saveNow(); renderPanel();
}
function KO() {
  S.hp = maxHp(); S.combo = 0;
  if (enemy) { enemy.hp = enemy.maxHp; enemy.phase = 'idle'; enemy.strikeCd = 2; enemy.struck = false; enemy.t = 0; }
  addFloater(W / 2, H * 0.45, 'TUMBANG! combo ilang', '#e74c3c', 22);
  shake(0.7); hitstop(0.1);
  blip(90, 0.3, 'sawtooth', 0.1);
  saveNow();
}

/* ---------- offline ---------- */
var pendingToast = '';
(function offline() {
  var dt = Math.min((Date.now() - S.lastSeen) / 1000, 7200);
  if (dt < 90 || autoDps() < 1) return;
  var budget = dt, gained = 0, waves = 0;
  while (budget > 0 && waves < 40) {
    var hp = eHp(S.wave), need = hp / Math.max(autoDps(), 1);
    if (budget < need) break;
    budget -= need; gained += hp * 0.5 * coinMult(); S.wave++; waves++;
  }
  if (gained > 0) { S.coins += gained; pendingToast = 'selagi away +' + fmt(gained) + ' koin (' + Math.round(dt / 60) + ' mnt, ' + waves + ' wave)'; }
})();
spawnEnemy();

/* ---------- update ---------- */
var pSwing = 0, autoTick = 0, dpsShow = 0, saveTick = 0, vignT = 0;
function update(dt) {
  parryCd = Math.max(0, parryCd - dt);
  pSwing = Math.max(0, pSwing - dt * 4);
  trauma = Math.max(0, trauma - dt * 1.6);
  vignT = Math.max(0, vignT - dt);
  vign.style.opacity = (vignT > 0 ? 0.22 : 0);
  document.getElementById('parryBtn').className = parryCd > 0 ? 'cd' : '';
  S.hp = Math.min(maxHp(), S.hp + regen() * dt);

  if (enemy) {
    enemy.hurt = Math.max(0, enemy.hurt - dt);
    if (enemy.stunned > 0) {
      enemy.stunned -= dt;
      if (enemy.stunned <= 0) { enemy.phase = 'idle'; enemy.strikeCd = 1.5; enemy.struck = false; enemy.t = 0; }
    } else if (enemy.phase === 'idle') {
      enemy.strikeCd -= dt;
      if (enemy.strikeCd <= 0) { enemy.phase = 'windup'; enemy.t = 0; enemy.struck = false; }
    } else if (enemy.phase === 'windup') {
      enemy.t += dt;
      if (enemy.t >= enemy.windup) { enemy.phase = 'strike'; enemy.t = 0; }
    } else if (enemy.phase === 'strike') {
      enemy.t += dt;
      if (enemy.t >= 0.12 && !enemy.struck) {
        enemy.struck = true;
        var dmg = (10 + 2 * S.wave) * (enemy.boss ? 1.5 : 1);
        S.hp -= dmg; vignT = 0.25; shake(0.35);
        addFloater(pxX(), groundY() - 150, '-' + fmt(dmg), '#e74c3c', 18);
        blip(120, 0.12, 'sawtooth', 0.08);
        if (S.hp <= 0) KO();
      }
      if (enemy.t >= 0.35) { enemy.phase = 'idle'; enemy.strikeCd = 2.2 + Math.random() * 1.6; }
    }
    /* auto dps */
    autoTick += dt;
    if (autoTick >= 0.1) {
      var chunk = autoDps() * autoTick; autoTick = 0;
      if (enemy.hp > 0) {
        enemy.hp -= chunk; enemy.hurt = 0.08;
        dpsShow += chunk;
        if (enemy.hp <= 0) killEnemy();
      }
    }
  }
  for (var i = floaters.length - 1; i >= 0; i--) { var f = floaters[i]; f.life -= dt; f.y += f.vy * dt; f.vy *= 0.92; if (f.life <= 0) floaters.splice(i, 1); }
  for (i = parts.length - 1; i >= 0; i--) { var p = parts[i]; p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 500 * dt; if (p.life <= 0) parts.splice(i, 1); }
  saveTick += dt;
  if (saveTick > 5) { saveTick = 0; saveNow(); }
  if (pendingToast) { toast(pendingToast); pendingToast = ''; }
}

/* ---------- render ---------- */
var stars = [];
(function () { for (var i = 0; i < 26; i++) stars.push({ x: Math.random(), y: Math.random() * 0.5, s: Math.random() * 1.5 + 0.5 }); })();
function drawWarrior(x, y, s, flip, cols, pose) {
  cx.save(); cx.translate(x, y); cx.scale(flip ? -s : s, s);
  var sw = pose.swing || 0, raise = pose.raise || 0, hurt = pose.hurt || 0;
  /* kaki */
  cx.fillStyle = cols.dark;
  cx.fillRect(-14, -30, 10, 30); cx.fillRect(4, -30, 10, 30);
  /* torso */
  cx.fillStyle = hurt > 0 ? '#ffffff' : cols.body;
  cx.fillRect(-16, -62, 32, 34);
  cx.fillStyle = cols.accent; cx.fillRect(-16, -50, 32, 6);
  /* kepala */
  cx.fillStyle = hurt > 0 ? '#ffffff' : cols.skin;
  cx.beginPath(); cx.arc(0, -74, 11, 0, Math.PI * 2); cx.fill();
  cx.fillStyle = cols.helm; cx.fillRect(-12, -88, 24, 10);
  cx.fillStyle = '#0e1a17'; cx.fillRect(flip ? 4 : -9, -76, 5, 3);
  /* pedang: bahu (0,-58), sudut dari swing/raise */
  var ang = -0.6 - sw * 1.8 - raise * 1.6;
  cx.save(); cx.translate(10, -58); cx.rotate(ang);
  cx.fillStyle = cols.accent; cx.fillRect(0, -3, 44, 6);
  cx.fillStyle = '#5b4a2f'; cx.fillRect(-8, -4, 10, 8);
  cx.restore();
  cx.restore();
}
function render() {
  cx.setTransform(DPR, 0, 0, DPR, 0, 0);
  var sx = 0, sy = 0;
  if (trauma > 0) { var t2 = trauma * trauma; sx = (Math.random() * 2 - 1) * 14 * t2; sy = (Math.random() * 2 - 1) * 10 * t2; }
  /* langit 3 band flat */
  cx.fillStyle = '#0e1a17'; cx.fillRect(0, 0, W, H);
  cx.fillStyle = '#13231f'; cx.fillRect(0, H * 0.28, W, H * 0.2);
  cx.fillStyle = '#182c26'; cx.fillRect(0, H * 0.48, W, H * 0.26);
  cx.fillStyle = '#1f3a30'; cx.fillRect(0, groundY(), W, H - groundY());
  cx.save(); cx.translate(sx, sy);
  cx.fillStyle = 'rgba(233,226,207,.25)';
  for (var i = 0; i < stars.length; i++) { var st = stars[i]; cx.fillRect(st.x * W, st.y * H, st.s, st.s); }
  /* garis tanah */
  cx.fillStyle = '#e6b23c'; cx.fillRect(0, groundY() - 3, W, 3);

  var gy = groundY();
  /* player */
  var pl = pxX(), el = exX();
  var plunge = Math.sin(Math.min(pSwing, 1) * Math.PI) * 26;
  drawWarrior(pl + plunge, gy, 1.15, false, { body: '#e6b23c', dark: '#8a6a24', accent: '#e9e2cf', skin: '#d9b38c', helm: '#b98a2e' }, { swing: pSwing, hurt: 0 });
  /* enemy */
  var raise = enemy && enemy.phase === 'windup' ? Math.min(1, enemy.t / enemy.windup) : 0;
  var eslunge = enemy && enemy.phase === 'strike' ? Math.sin(Math.min(enemy.t / 0.35, 1) * Math.PI) * -34 : 0;
  if (enemy) {
    var esc = enemy.boss ? 1.45 : 1;
    var stunned = enemy.stunned > 0;
    cx.save();
    if (stunned) { cx.translate(el, gy); cx.rotate(Math.sin(enemy.stunned * 22) * 0.08); cx.translate(-el, -gy); }
    drawWarrior(el + eslunge, gy, esc, true, { body: enemy.boss ? '#8e2b20' : '#c0392b', dark: '#5e1d16', accent: '#e9e2cf', skin: '#d9b38c', helm: enemy.boss ? '#6b2018' : '#8e2b20' }, { raise: stunned ? 0 : raise, hurt: enemy.hurt > 0 ? 1 : 0 });
    cx.restore();
    /* ring telegraph */
    if (enemy.phase === 'windup') {
      var prog = Math.min(1, enemy.t / enemy.windup);
      var r = 26 + (1 - prog) * 74;
      var inWin = (enemy.windup - enemy.t) <= parryWin();
      cx.beginPath(); cx.arc(el, gy - 90 * esc, r, 0, Math.PI * 2);
      cx.lineWidth = inWin ? 7 : 4;
      cx.strokeStyle = inWin ? '#e6b23c' : 'rgba(233,226,207,.55)';
      cx.stroke();
    }
    if (stunned) { addStars(el, gy - 150); }
    /* hp bar musuh */
    var bw = enemy.boss ? 180 : 120;
    cx.fillStyle = 'rgba(0,0,0,.4)'; cx.fillRect(el - bw / 2, gy - 210 * esc, bw, 10);
    cx.fillStyle = enemy.boss ? '#e74c3c' : '#c0392b'; cx.fillRect(el - bw / 2, gy - 210 * esc, bw * Math.max(0, enemy.hp / enemy.maxHp), 10);
    if (enemy.boss) { cx.fillStyle = '#e9e2cf'; cx.font = '700 13px system-ui'; cx.textAlign = 'center'; cx.fillText('BOS', el, gy - 216 * esc); }
  }
  /* partikel + floater */
  for (i = 0; i < parts.length; i++) { var p = parts[i]; cx.globalAlpha = Math.max(0, Math.min(1, p.life * 3)); cx.fillStyle = p.col; cx.fillRect(p.x, p.y, p.size, p.size); }
  cx.globalAlpha = 1;
  cx.textAlign = 'center';
  for (i = 0; i < floaters.length; i++) { var f2 = floaters[i]; cx.globalAlpha = Math.max(0, Math.min(1, f2.life * 2)); cx.fillStyle = f2.col; cx.font = '800 ' + f2.size + 'px system-ui'; cx.fillText(f2.txt, f2.x, f2.y); }
  cx.globalAlpha = 1;
  cx.restore();
}
var starParts = [];
function addStars(x, y) {
  if (Math.random() < 0.3) parts.push({ x: x + (Math.random() - 0.5) * 50, y: y, vx: 0, vy: -30, life: 0.5, col: '#e6b23c', size: 3 });
}

/* ---------- HUD ---------- */
var vign = document.getElementById('vign');
var coinsEl = document.getElementById('coins'), waveEl = document.getElementById('waveline'), comboEl = document.getElementById('combo');
var hpFill = document.getElementById('hpfill'), hpText = document.getElementById('hptext'), dpsLine = document.getElementById('dpsline');
var hudTick = 0;
function hud() {
  coinsEl.textContent = fmt(S.coins);
  waveEl.textContent = 'Wave ' + S.wave + (S.wave % 5 === 0 ? ' (BOS)' : '');
  comboEl.textContent = S.combo > 0 ? 'combo parry ' + S.combo + ' (koin +' + Math.round(5 * Math.min(S.combo, 20)) + '%)' : '';
  hpFill.style.width = Math.max(0, 100 * S.hp / maxHp()) + '%';
  hpText.textContent = Math.ceil(Math.max(0, S.hp)) + '/' + maxHp();
  dpsLine.textContent = 'auto ' + fmt(autoDps()) + '/dtk';
}
function toast(txt) { var t = document.getElementById('toast'); t.textContent = txt; t.style.opacity = 1; clearTimeout(toast._t); toast._t = setTimeout(function () { t.style.opacity = 0; }, 4000); }

/* ---------- panel ---------- */
var panel = document.getElementById('panel'), rowsEl = document.getElementById('rows');
var rowEls = [];
function buildPanel() {
  rowsEl.innerHTML = '';
  UPS.forEach(function (u) {
    var row = document.createElement('div'); row.className = 'row';
    var left = document.createElement('div');
    var nm = document.createElement('div'); nm.className = 'rname';
    var inf = document.createElement('div'); inf.className = 'rinfo';
    left.appendChild(nm); left.appendChild(inf);
    var btn = document.createElement('button'); btn.className = 'buy';
    btn.addEventListener('click', function (ev) { ev.stopPropagation(); buyUp(u); });
    row.appendChild(left); row.appendChild(btn);
    rowsEl.appendChild(row);
    rowEls.push({ u: u, nm: nm, inf: inf, btn: btn });
  });
}
function buyUp(u) {
  var c = upCost(u);
  if (S.coins < c) { blip(110, 0.07, 'sawtooth', 0.04); return; }
  S.coins -= c; S.lvl[u.k]++; blip(660, 0.08, 'triangle', 0.08);
  saveNow(); renderPanel(); hud();
}
function renderPanel() {
  rowEls.forEach(function (r) {
    r.nm.textContent = r.u.name + '  Lv ' + S.lvl[r.u.k];
    r.inf.textContent = r.u.info(S.lvl[r.u.k] + 1);
    var c = upCost(r.u), can = S.coins >= c;
    r.btn.textContent = fmt(c);
    r.btn.disabled = !can;
  });
}
buildPanel(); renderPanel();
var panelOpen = function () { return panel.classList.contains('open'); };
document.getElementById('upBtn').addEventListener('click', function () { panel.classList.add('open'); renderPanel(); });
document.getElementById('closeBtn').addEventListener('click', function (e) { e.stopPropagation(); panel.classList.remove('open'); });
panel.addEventListener('pointerdown', function (e) { e.stopPropagation(); });

/* ---------- input ---------- */
cv.addEventListener('pointerdown', function (e) { e.preventDefault(); attack(); });
document.getElementById('parryBtn').addEventListener('click', function (e) { e.stopPropagation(); tryParry(); });
window.addEventListener('keydown', function (e) {
  if (e.code === 'Space') { e.preventDefault(); attack(); }
  else if (e.code === 'KeyP') tryParry();
  else if (e.code === 'KeyU') panel.classList.toggle('open');
});

/* ---------- loop ---------- */
var last = performance.now();
function frame(now) {
  var dt = Math.min((now - last) / 1000, 0.1); last = now;
  var t = now / 1000;
  if (t < hitstopUntil) { dt = 0; }
  update(dt);
  render();
  hudTick += dt;
  if (hudTick > 0.12) { hudTick = 0; hud(); if (panelOpen()) renderPanel(); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
if (pendingToast) toast(pendingToast);
