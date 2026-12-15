'use strict';
/* Warrior Fight - tap idle + parry. Palet flat: latar teal gelap, emas, merah. */
var cv = document.getElementById('cv');
var cx = cv.getContext('2d');
var W = 0, H = 0, DPR = 1;
var stage = document.getElementById('stage');
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = stage.clientWidth; H = stage.clientHeight;
  cv.width = W * DPR; cv.height = H * DPR;
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
}
window.addEventListener('resize', resize); resize();

/* ---------- save ---------- */
var SAVE_KEY = 'wf-save-v1';
function defaults() {
  return { coins: 0, wave: 1, hp: 100, combo: 0, parries: 0, kills: 0, relics: 0, mute: 0,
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
function tapDmg() { return 5 * Math.pow(1.6, S.lvl.sword) * relicDmg(); }
function autoDps() { return 2.2 * Math.pow(1.55, S.lvl.auto) * relicDmg(); }
function critCh() { return Math.min(0.05 + 0.02 * S.lvl.crit, 0.6); }
function parryWin() { return 0.35 + 0.05 * S.lvl.parry; }
function maxHp() { return 100 + 25 * S.lvl.regen; }
function regen() { return 2 + 1.5 * S.lvl.regen; }
function coinMult() { return (1 + 0.10 * S.lvl.coin) * (1 + 0.05 * Math.min(S.combo, 20)) * relicCoin(); }
function eHp(w) { return 40 * Math.pow(1.33, w - 1) * (w % 5 === 0 ? 6 : 1); }
var UPS = [
  { k: 'sword', name: 'Sword', base: 20, g: 1.7, info: function (l) { return 'tap damage ' + fmt(5 * Math.pow(1.6, l)) + ' (+' + Math.round((Math.pow(1.6, l + 1) - Math.pow(1.6, l)) * 50) + '%)'; } },
  { k: 'auto', name: 'Auto', base: 30, g: 1.75, info: function (l) { return fmt(2.2 * Math.pow(1.55, l)) + ' dps while idle'; } },
  { k: 'crit', name: 'Crit', base: 120, g: 2.4, info: function (l) { return Math.round(100 * Math.min(0.05 + 0.02 * l, 0.6)) + '% chance x3'; } },
  { k: 'parry', name: 'Parry', base: 90, g: 2.0, info: function (l) { return 'window ' + Math.round((0.35 + 0.05 * l) * 1000) + 'ms'; } },
  { k: 'coin', name: 'Coins', base: 150, g: 2.1, info: function (l) { return 'coins x' + (1 + 0.10 * l).toFixed(1); } },
  { k: 'regen', name: 'Recover', base: 80, g: 1.9, info: function (l) { return fmt(100 + 25 * l) + ' hp, heals ' + (2 + 1.5 * l).toFixed(1) + '/s'; } }
];
function upCost(u) { return Math.ceil(u.base * Math.pow(u.g, S.lvl[u.k])); }
function relicDmg() { return Math.pow(1.15, S.relics || 0); }
function relicCoin() { return Math.pow(1.05, S.relics || 0); }
/* variasi musuh */
var ETYPES = [
  { nm: 'goblin', anim: 'm_goblin', hpMul: 0.9, spdMul: 1.22, body: '#4c9a4c', dark: '#2c5e2e', helm: '#2f6b31', horns: null },
  { nm: 'orc', anim: 'm_orc', hpMul: 1.3, spdMul: 0.9, body: '#6a8f3f', dark: '#3a5423', helm: '#4a6a2a', horns: null },
  { nm: 'slime', anim: 'm_slime', hpMul: 0.75, spdMul: 1.05, body: '#3aa0e8', dark: '#1d5f96', helm: '#2a7fc0', horns: null },
  { nm: 'skeleton', anim: 'm_skeleton', hpMul: 1.05, spdMul: 1.0, body: '#e8e2d2', dark: '#9a927e', helm: '#cfc7b2', horns: null },
  { nm: 'demon', anim: 'm_demon', hpMul: 1.5, spdMul: 0.85, body: '#a02c20', dark: '#5e1d16', helm: '#6b2018', horns: '#f0e0c0' }
];
function pickType(w) { return ETYPES[(w + Math.floor(w / 7)) % ETYPES.length]; }
/* amuk: skill aktif, tap x2 selama 8 dtk, cd 60 dtk */
var rageT = 0, rageCd = 0;
function rageMult() { return rageT > 0 ? 2 : 1; }
function useRage() {
  hideHowto();
  if (rageCd > 0 || !enemy || panelOpen()) return;
  rageT = 8; rageCd = 60;
  addFloater(W / 2, H * 0.4, 'RAGE! tap x2 (8s)', '#e8890c', 28);
  blip(440, 0.25, 'sawtooth', 0.09); shake(0.4);
  flashWhite(0.25); syncSkill();
}
/* naik: prestige, tiap 10 wave = 1 relik (+15% damage, +5% koin permanen) */
var ascArm = 0;
function relicGain() { return Math.floor(S.wave / 10); }
function canAscend() { return relicGain() > 0; }
function doAscend() {
  var g = relicGain(); S.relics += g;
  S.coins = 0; S.wave = 1; S.combo = 0; S.hp = maxHp();
  S.lvl = { sword: 0, auto: 0, crit: 0, parry: 0, coin: 0, regen: 0 };
  rageT = 0; rageCd = 0; ascArm = 0;
  spawnEnemy(); floaters.length = 0; parts.length = 0;
  addFloater(W / 2, H * 0.42, 'ASCEND! +' + g + ' relics', '#e6b23c', 30);
  toast('relics total ' + S.relics + ' (damage x' + relicDmg().toFixed(2).replace('.', ',') + ', coins x' + relicCoin().toFixed(2).replace('.', ',') + ')');
  blip(660, 0.2, 'triangle', 0.1); flashWhite(0.4); shake(0.5);
  renderPanel(); hud(); saveNow(); syncSkill();
}
function syncSkill() {
  var rb = document.getElementById('rageBtn');
  rb.textContent = rageCd > 0 ? 'RAGE ' + Math.ceil(rageCd) + 's' : 'RAGE (Q)';
  rb.className = rageCd > 0 ? 'cd' : '';
  var ab = document.getElementById('ascBtn');
  ab.style.display = canAscend() ? '' : 'none';
  ab.textContent = 'ASCEND +' + relicGain() + ' relics';
  ab.className = ascArm > 0 ? 'arm' : '';
}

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
function blip(f, d, type, vol) { if (S.mute) return; var a = ac(); if (!a) return; var o = a.createOscillator(), g = a.createGain(); o.type = type || 'square'; o.frequency.value = f; g.gain.setValueAtTime(vol || 0.06, a.currentTime); g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + d); o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime + d); }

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
  var ty = boss ? ETYPES[0] : pickType(S.wave);
  var hp = eHp(S.wave) * ty.hpMul;
  enemy = { maxHp: hp, hp: hp, boss: boss, ty: ty, phase: 'idle', t: 0,
    windup: Math.max(1.2, 2.6 - S.wave * 0.03) * (boss ? 0.8 : 1) / ty.spdMul,
    strikeCd: 1.4 + Math.random() * 1.6, struck: false, everParried: false,
    stunned: 0, hurt: 0, x: 0 };
  syncSkill();
  if (boss) addFloater(W / 2, H * 0.3, 'BOSS WAVE!', '#e74c3c', 34);
}
function killEnemy() {
  var c = enemy.maxHp * 0.5 * coinMult() * (enemy.everParried ? 2 : 1);
  S.coins += c; S.kills++;
  var ex = exX(), ey = groundY() - 90;
  addFloater(ex, ey - 50, '+' + fmt(c) + ' coins', '#e6b23c', 26);
  burst(ex, ey - 20, '#f2c94c', 10, 240);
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
  addFloater(ex, ey, fmt(dmg), crit ? '#e8890c' : '#ffffff', crit ? 34 : 22);
  burst(ex, ey, crit ? '#e6b23c' : '#e9e2cf', crit ? 10 : 5, 160);
  if (!silent) { blip(crit ? 320 : 160, crit ? 0.09 : 0.05, 'square', crit ? 0.07 : 0.045); }
  shake(crit ? 0.45 : 0.15);
  if (crit) hitstop(0.05);
  if (enemy.hp <= 0) killEnemy();
}
function exX() { return W * 0.65; }
function groundY() { return H * 0.80; }
function pxX() { return W * 0.23; }

/* ---------- aksi ---------- */
function attack() {
  if (!enemy || panelOpen()) return;
  var dmg = tapDmg() * rageMult(), crit = Math.random() < critCh();
  if (enemy.everParried && !enemy.parriedUsed) { dmg *= 3; crit = true; enemy.parriedUsed = true; }
  else if (crit) dmg *= 3;
  dealDamage(dmg, crit);
  pSwing = 1;
}
var parryCd = 0;
function tryParry() {
  hideHowto();
  if (!enemy || parryCd > 0 || panelOpen()) return;
  var ok = false;
  if (enemy.phase === 'windup') {
    var remain = enemy.windup - enemy.t;
    if (remain <= parryWin()) ok = true;
    else parryCd = 0.35;
  } else parryCd = 0.6;
  if (!ok) {
    if (enemy.phase === 'windup') addFloater(exX(), groundY() - 170, 'missed!', 'rgba(233,226,207,.6)', 14);
    blip(110, 0.08, 'sawtooth', 0.04);
    return;
  }
  enemy.stunned = 1.5; enemy.phase = 'idle'; enemy.t = 0; enemy.strikeCd = 2.6;
  enemy.everParried = true; enemy.parriedUsed = false; enemy.struck = false;
  S.combo++; S.parries++;
  var bonus = enemy.maxHp * 0.15 * coinMult();
  S.coins += bonus;
  addFloater(exX(), groundY() - 200, 'PARRY!', '#e6b23c', 38);
  addFloater(exX(), groundY() - 160, '+' + fmt(bonus), '#e6b23c', 16);
  burst(exX(), groundY() - 110, '#e6b23c', 18, 300);
  hitstop(0.09); shake(0.7); flashWhite(0.5);
  blip(880, 0.12, 'triangle', 0.12);
  S.hp = Math.min(maxHp(), S.hp + maxHp() * 0.15);
  saveNow(); renderPanel();
}
function KO() {
  S.hp = maxHp(); S.combo = 0;
  if (enemy) { enemy.hp = enemy.maxHp; enemy.phase = 'idle'; enemy.strikeCd = 2; enemy.struck = false; enemy.t = 0; }
  addFloater(W / 2, H * 0.45, 'KNOCKED OUT! combo lost', '#e74c3c', 22);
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
  if (gained > 0) { S.coins += gained; pendingToast = 'while away +' + fmt(gained) + ' coins (' + Math.round(dt / 60) + 'm, ' + waves + ' waves)'; }
})();
spawnEnemy();

/* ---------- update ---------- */
var pSwing = 0, autoTick = 0, dpsShow = 0, saveTick = 0, vignT = 0;
function update(dt) {
  parryCd = Math.max(0, parryCd - dt);
  rageT = Math.max(0, rageT - dt);
  var rcdPrev = Math.ceil(rageCd);
  rageCd = Math.max(0, rageCd - dt);
  ascArm = Math.max(0, ascArm - dt);
  if (Math.ceil(rageCd) !== rcdPrev) syncSkill();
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
var mountains = [], clouds = [];
(function () {
  for (var i = 0; i < 7; i++) mountains.push({ x: i * 0.16 - 0.05 + Math.random() * 0.06, h: 0.10 + Math.random() * 0.09, w: 0.14 + Math.random() * 0.08, far: i % 2 === 0 });
  for (var j = 0; j < 4; j++) clouds.push({ x: 0.05 + Math.random() * 0.85, y: 0.05 + Math.random() * 0.28, s: 20 + Math.random() * 26 });
})();
var SPRITES = {};
(function () {
  var defs = { hero: 'img/hero.png', monster: 'img/monster.png', orc: 'img/orc.png', shaman: 'img/shaman.png', golem: 'img/golem.png' };
  for (var k in defs) { var im = new Image(); im.src = defs[k]; SPRITES[k] = im; }
})();
var MANIFEST = { k_idle:{n:6,w:96,h:88}, k_walk:{n:6,w:89,h:91}, k_run:{n:6,w:96,h:92}, k_attack:{n:6,w:96,h:90}, k_hurt:{n:5,w:96,h:85}, k_die:{n:5,w:110,h:88}, m_goblin:{n:5,w:101,h:89}, m_orc:{n:5,w:134,h:109}, m_slime:{n:5,w:88,h:62}, m_skeleton:{n:5,w:133,h:102}, m_demon:{n:5,w:130,h:112} };
var ANIM = {};
(function () { for (var k in MANIFEST) { var a = new Image(); a.src = 'img/anim/' + k + '.png?v=10'; ANIM[k] = a; } })();
var BGIMG = new Image(); BGIMG.src = 'img/bg.png?v=10';
function drawWarrior(x, y, s, flip, cols, pose) {
  cx.save(); cx.translate(x, y); cx.scale(flip ? -s : s, s);
  var sw = pose.swing || 0, raise = pose.raise || 0, hurt = pose.hurt || 0;
  var main = hurt > 0 ? '#ffffff' : cols.body;
  var dk = hurt > 0 ? '#dcdcdc' : cols.dark;
  var OUT = 'rgba(35,24,14,.55)';
  function rr(x0, y0, w, h, r) { cx.beginPath(); cx.moveTo(x0 + r, y0); cx.arcTo(x0 + w, y0, x0 + w, y0 + h, r); cx.arcTo(x0 + w, y0 + h, x0, y0 + h, r); cx.arcTo(x0, y0 + h, x0, y0, r); cx.arcTo(x0, y0, x0 + w, y0, r); cx.closePath(); }
  function sh() { cx.strokeStyle = OUT; cx.lineWidth = 3; cx.stroke(); }
  cx.lineJoin = 'round'; cx.lineCap = 'round';
  cx.fillStyle = 'rgba(25,17,9,.30)'; cx.beginPath(); cx.ellipse(2, 2, 34, 7, 0, 0, Math.PI * 2); cx.fill();
  var _key = cols.monster ? (cols.etype === 'boss' ? 'm_demon' : (cols.anim || 'm_goblin')) : 'k_idle';
  var _img = ANIM[_key], _mf = MANIFEST[_key];
  if (_img && _mf && _img.complete && _img.naturalWidth > 0) {
    var n = _mf.n, cw = _mf.w, chh = _mf.h, frame = 0;
    if (cols.monster) {
      if (raise > 0.12) frame = n - 1;
      else if (pose.strike) frame = Math.max(0, n - 2);
      else frame = Math.floor(performance.now() / 170) % Math.max(1, n - 2);
    } else {
      if (sw > 0) frame = Math.max(0, Math.min(n - 1, Math.floor((1 - sw) * n)));
      else frame = Math.floor(performance.now() / 125) % n;
    }
    var _hh = cols.monster ? 112 : 124;
    var _w2 = cw / chh * _hh;
    cx.save();
    if (cols.monster) cx.scale(-1, 1);
    var _lean = cols.monster ? raise * 0.13 : sw * 0.16;
    cx.rotate(_lean);
    try { cx.imageSmoothingEnabled = false; } catch (e) {}
    if (hurt > 0) { try { cx.filter = 'brightness(2.6) saturate(.45)'; } catch (e) {} }
    cx.drawImage(_img, frame * cw, 0, cw, chh, -_w2 / 2, -_hh, _w2, _hh);
    try { cx.filter = 'none'; } catch (e) {}
    cx.restore();
    cx.restore();
    return;
  }

  if (cols.monster) {
    /* ---------- hulking monster, bukan stickman ---------- */
    var t = cols.etype || 'monster';
    /* legs + feet */
    cx.fillStyle = dk; rr(-24, -34, 18, 30, 8); cx.fill(); sh();
    rr(8, -34, 18, 30, 8); cx.fill(); sh();
    rr(-29, -9, 27, 11, 5); cx.fill(); sh();
    rr(5, -9, 27, 11, 5); cx.fill(); sh();
    cx.fillStyle = '#f2e7cf';
    for (var fi = 0; fi < 3; fi++) {
      cx.beginPath(); cx.moveTo(-26 + fi * 8.5, -3); cx.lineTo(-22.5 + fi * 8.5, 4); cx.lineTo(-19 + fi * 8.5, -3); cx.closePath(); cx.fill();
      cx.beginPath(); cx.moveTo(7 + fi * 8.5, -3); cx.lineTo(10.5 + fi * 8.5, 4); cx.lineTo(14 + fi * 8.5, -3); cx.closePath(); cx.fill();
    }
    /* back arm */
    cx.strokeStyle = dk; cx.lineWidth = 17;
    cx.beginPath(); cx.moveTo(-16, -78); cx.quadraticCurveTo(-38, -70, -33, -46); cx.stroke();
    cx.fillStyle = dk; cx.beginPath(); cx.arc(-33, -43, 9.5, 0, Math.PI * 2); cx.fill(); sh();
    /* torso */
    var g = cx.createLinearGradient(0, -104, 0, -34);
    g.addColorStop(0, main); g.addColorStop(1, dk);
    cx.fillStyle = g;
    cx.beginPath(); cx.ellipse(2, -66, 33, 37, 0, 0, Math.PI * 2); cx.fill(); sh();
    /* belly */
    cx.fillStyle = cols.skin; cx.globalAlpha = .85;
    cx.beginPath(); cx.ellipse(7, -52, 18, 19, 0, 0, Math.PI * 2); cx.fill();
    cx.globalAlpha = 1; sh();
    /* scars on chest */
    cx.strokeStyle = 'rgba(60,30,20,.45)'; cx.lineWidth = 2.5;
    cx.beginPath(); cx.moveTo(-14, -84); cx.lineTo(-4, -76); cx.stroke();
    cx.beginPath(); cx.moveTo(-16, -78); cx.lineTo(-7, -72); cx.stroke();
    /* head */
    var hx = 9, hy = -100;
    cx.fillStyle = main; cx.beginPath(); cx.arc(hx, hy, 17, 0, Math.PI * 2); cx.fill(); sh();
    /* jaw underbite */
    cx.fillStyle = dk; rr(hx - 17, hy + 2, 27, 13, 5); cx.fill(); sh();
    /* teeth */
    cx.fillStyle = '#f2e7cf';
    for (var ti = 0; ti < 4; ti++) { var tx = hx - 13 + ti * 6; cx.beginPath(); cx.moveTo(tx, hy + 4); cx.lineTo(tx + 2.5, hy - 4); cx.lineTo(tx + 5, hy + 4); cx.closePath(); cx.fill(); }
    /* brow */
    cx.strokeStyle = dk; cx.lineWidth = 5;
    cx.beginPath(); cx.moveTo(hx - 9, hy - 9); cx.lineTo(hx + 12, hy - 13); cx.stroke();
    /* eyes */
    if (t === 'stone guardian') {
      cx.fillStyle = '#7fe3ff'; cx.beginPath(); cx.arc(hx - 1, hy - 3, 3.4, 0, Math.PI * 2); cx.fill();
      cx.beginPath(); cx.arc(hx + 10, hy - 3, 3.4, 0, Math.PI * 2); cx.fill();
    } else {
      cx.fillStyle = 'rgba(255,223,107,.35)'; cx.beginPath(); cx.arc(hx + 7, hy - 2, 7, 0, Math.PI * 2); cx.fill();
      cx.fillStyle = '#ffdf6b'; cx.beginPath(); cx.arc(hx + 7, hy - 2, 4.6, 0, Math.PI * 2); cx.fill();
      cx.fillStyle = '#b3261e'; cx.beginPath(); cx.arc(hx + 8, hy - 2, 1.9, 0, Math.PI * 2); cx.fill();
    }
    /* headgear per type */
    if (t === 'purple shaman') {
      cx.fillStyle = '#3d1f52';
      cx.beginPath(); cx.moveTo(hx - 19, hy - 8); cx.quadraticCurveTo(hx - 4, hy - 34, hx + 16, hy - 16); cx.lineTo(hx + 14, hy - 2); cx.closePath(); cx.fill(); sh();
      cx.fillStyle = cols.horns; cx.beginPath(); cx.arc(hx + 8, hy - 20, 3, 0, Math.PI * 2); cx.fill();
    } else if (t === 'stone guardian') {
      cx.fillStyle = '#6d7472';
      cx.beginPath(); cx.moveTo(hx - 14, hy - 8); cx.lineTo(hx - 8, hy - 22); cx.lineTo(hx - 2, hy - 8); cx.closePath(); cx.fill(); sh();
      cx.beginPath(); cx.moveTo(hx + 2, hy - 12); cx.lineTo(hx + 8, hy - 26); cx.lineTo(hx + 14, hy - 10); cx.closePath(); cx.fill(); sh();
      cx.fillStyle = '#7fe3ff'; cx.fillRect(hx - 6, hy + 6, 14, 2.5);
    } else if (t === 'green orc') {
      cx.fillStyle = '#f2e7cf';
      cx.beginPath(); cx.moveTo(hx - 13, hy + 6); cx.lineTo(hx - 11, hy - 4); cx.lineTo(hx - 7, hy + 6); cx.closePath(); cx.fill(); sh();
      cx.beginPath(); cx.moveTo(hx + 8, hy + 6); cx.lineTo(hx + 10, hy - 3); cx.lineTo(hx + 14, hy + 6); cx.closePath(); cx.fill(); sh();
      cx.fillStyle = dk; cx.beginPath(); cx.moveTo(hx - 14, hy + 8); cx.lineTo(hx - 22, hy + 2); cx.lineTo(hx - 14, hy - 2); cx.lineTo(hx - 10, hy + 4); cx.closePath(); cx.fill(); sh();
    } else {
      /* monster + boss: tanduk */
      var hc = cols.horns || '#f0e0c0';
      cx.fillStyle = hc;
      cx.beginPath(); cx.moveTo(hx - 6, hy - 12); cx.quadraticCurveTo(hx - 20, hy - 26, hx - 12, hy - 38); cx.quadraticCurveTo(hx - 6, hy - 24, hx - 1, hy - 12); cx.closePath(); cx.fill(); sh();
      cx.beginPath(); cx.moveTo(hx + 10, hy - 13); cx.quadraticCurveTo(hx + 22, hy - 28, hx + 15, hy - 40); cx.quadraticCurveTo(hx + 8, hy - 26, hx + 4, hy - 13); cx.closePath(); cx.fill(); sh();
      if (t === 'boss') {
        cx.fillStyle = '#e0b23c';
        cx.beginPath(); cx.moveTo(hx - 16, hy - 16); cx.lineTo(hx - 13, hy - 30); cx.lineTo(hx - 9, hy - 17); cx.lineTo(hx - 5, hy - 32); cx.lineTo(hx - 1, hy - 17); cx.closePath(); cx.fill(); sh();
      }
    }
    /* front arm + weapon */
    var ang = 0.55 - raise * 2.0;
    cx.save(); cx.translate(20, -80); cx.rotate(ang);
    cx.strokeStyle = dk; cx.lineWidth = 16;
    cx.beginPath(); cx.moveTo(-2, 0); cx.lineTo(16, 7); cx.stroke();
    cx.fillStyle = dk; cx.beginPath(); cx.arc(18, 7, 9.5, 0, Math.PI * 2); cx.fill(); sh();
    if (t === 'monster' || t === 'boss') {
      cx.fillStyle = '#6b4a2a'; rr(22, 3, 34, 8, 4); cx.fill(); sh();
      cx.fillStyle = '#4a3520';
      cx.beginPath(); cx.ellipse(56, 7, 12, 9, 0, 0, Math.PI * 2); cx.fill(); sh();
      cx.fillStyle = '#3a2a18';
      cx.beginPath(); cx.moveTo(52, -2); cx.lineTo(56, -14); cx.lineTo(60, -2); cx.closePath(); cx.fill(); sh();
      cx.beginPath(); cx.moveTo(58, 14); cx.lineTo(62, 24); cx.lineTo(66, 14); cx.closePath(); cx.fill(); sh();
    } else if (t === 'green orc') {
      cx.fillStyle = '#6b4a2a'; rr(22, 3, 38, 8, 4); cx.fill(); sh();
      cx.fillStyle = '#b9c4c6';
      cx.beginPath(); cx.moveTo(46, 7); cx.quadraticCurveTo(60, -8, 66, 2); cx.quadraticCurveTo(60, 4, 56, 16); cx.closePath(); cx.fill(); sh();
      cx.fillStyle = '#8a6a24'; rr(48, -2, 8, 14, 3); cx.fill(); sh();
    } else if (t === 'purple shaman') {
      cx.strokeStyle = '#6b4a2a'; cx.lineWidth = 6;
      cx.beginPath(); cx.moveTo(16, 26); cx.lineTo(34, -44); cx.stroke();
      cx.fillStyle = 'rgba(190,120,255,.4)'; cx.beginPath(); cx.arc(34, -48, 12, 0, Math.PI * 2); cx.fill();
      cx.fillStyle = '#c98bff'; cx.beginPath(); cx.arc(34, -48, 7, 0, Math.PI * 2); cx.fill();
      cx.fillStyle = '#f2e7cf'; cx.beginPath(); cx.arc(34, -62, 5.5, 0, Math.PI * 2); cx.fill();
    } else {
      cx.fillStyle = '#6d7472';
      cx.beginPath(); cx.arc(22, 7, 13, 0, Math.PI * 2); cx.fill(); sh();
      cx.fillStyle = '#565d5c';
      cx.beginPath(); cx.arc(14, -3, 6, 0, Math.PI * 2); cx.fill(); sh();
      cx.beginPath(); cx.arc(30, -2, 6, 0, Math.PI * 2); cx.fill(); sh();
      cx.beginPath(); cx.arc(22, 17, 6, 0, Math.PI * 2); cx.fill(); sh();
    }
    cx.restore();
  } else {
    /* ---------- armored knight hero ---------- */
    var cg = cx.createLinearGradient(0, -74, 0, -8);
    cg.addColorStop(0, '#b8452f'); cg.addColorStop(1, '#7d261b');
    cx.fillStyle = cg;
    cx.beginPath();
    cx.moveTo(-4, -74);
    cx.quadraticCurveTo(-24 - sw * 9, -54, -17 - sw * 15, -10);
    cx.quadraticCurveTo(-9 - sw * 5, -5, -6, -36);
    cx.lineTo(-5, -62);
    cx.closePath(); cx.fill(); sh();
    /* legs: greaves + sabatons */
    cx.fillStyle = '#8a6a24'; rr(-15, -40, 12, 30, 5); cx.fill(); sh();
    rr(3, -40, 12, 30, 5); cx.fill(); sh();
    cx.fillStyle = '#e9e2cf';
    cx.beginPath(); cx.arc(-9, -30, 4, 0, Math.PI * 2); cx.fill();
    cx.beginPath(); cx.arc(9, -30, 4, 0, Math.PI * 2); cx.fill();
    cx.fillStyle = '#4a3826'; rr(-19, -10, 18, 11, 4); cx.fill(); sh();
    rr(1, -10, 18, 11, 4); cx.fill(); sh();
    /* back arm + round shield */
    cx.strokeStyle = '#8a6a24'; cx.lineWidth = 11;
    cx.beginPath(); cx.moveTo(-10, -64); cx.quadraticCurveTo(-20, -58, -22, -50); cx.stroke();
    var sg = cx.createLinearGradient(-34, -68, -8, -36);
    sg.addColorStop(0, '#d7dedd'); sg.addColorStop(1, '#8f9a9a');
    cx.fillStyle = sg; cx.beginPath(); cx.arc(-21, -52, 17, 0, Math.PI * 2); cx.fill(); sh();
    cx.strokeStyle = '#e0b23c'; cx.lineWidth = 4;
    cx.beginPath(); cx.arc(-21, -52, 14, 0, Math.PI * 2); cx.stroke();
    cx.fillStyle = '#a23b2a';
    cx.beginPath(); cx.moveTo(-21, -62); cx.lineTo(-13, -52); cx.lineTo(-21, -42); cx.lineTo(-29, -52); cx.closePath(); cx.fill();
    cx.fillStyle = '#e0b23c'; cx.beginPath(); cx.arc(-21, -52, 3.5, 0, Math.PI * 2); cx.fill();
    /* torso: breastplate */
    var tg = cx.createLinearGradient(0, -76, 0, -38);
    tg.addColorStop(0, '#f4cf5e'); tg.addColorStop(1, '#a97b26');
    cx.fillStyle = tg;
    cx.beginPath();
    cx.moveTo(-16, -74);
    cx.quadraticCurveTo(0, -80, 16, -74);
    cx.lineTo(13, -46);
    cx.quadraticCurveTo(0, -40, -13, -46);
    cx.closePath(); cx.fill(); sh();
    cx.strokeStyle = 'rgba(90,60,10,.4)'; cx.lineWidth = 2;
    cx.beginPath(); cx.moveTo(0, -76); cx.lineTo(0, -44); cx.stroke();
    cx.beginPath(); cx.moveTo(-11, -62); cx.lineTo(11, -62); cx.stroke();
    /* chest emblem */
    cx.fillStyle = '#a23b2a';
    cx.beginPath(); cx.moveTo(0, -70); cx.lineTo(5, -63); cx.lineTo(0, -56); cx.lineTo(-5, -63); cx.closePath(); cx.fill();
    /* tabard */
    cx.fillStyle = '#a23b2a';
    cx.beginPath();
    cx.moveTo(-11, -46); cx.lineTo(11, -46); cx.lineTo(8, -18); cx.lineTo(0, -14); cx.lineTo(-8, -18);
    cx.closePath(); cx.fill(); sh();
    cx.strokeStyle = '#e0b23c'; cx.lineWidth = 2;
    cx.beginPath(); cx.moveTo(-9, -44); cx.lineTo(9, -44); cx.stroke();
    /* belt */
    cx.fillStyle = '#5a4520'; rr(-14, -50, 28, 7, 3); cx.fill(); sh();
    cx.fillStyle = '#e0b23c'; rr(-4, -50, 8, 7, 2); cx.fill();
    /* pauldrons */
    cx.fillStyle = '#c9982f';
    cx.beginPath(); cx.arc(-15, -70, 8, 0, Math.PI * 2); cx.fill(); sh();
    cx.beginPath(); cx.arc(15, -70, 8, 0, Math.PI * 2); cx.fill(); sh();
    cx.fillStyle = '#e0b23c';
    cx.beginPath(); cx.arc(-15, -70, 3, 0, Math.PI * 2); cx.fill();
    cx.beginPath(); cx.arc(15, -70, 3, 0, Math.PI * 2); cx.fill();
    /* helm */
    var hg = cx.createLinearGradient(0, -102, 0, -78);
    hg.addColorStop(0, '#f4cf5e'); hg.addColorStop(1, '#a97b26');
    cx.fillStyle = hg;
    cx.beginPath(); cx.arc(0, -88, 12.5, Math.PI, 0); cx.lineTo(12.5, -78); cx.lineTo(-12.5, -78); cx.closePath(); cx.fill(); sh();
    /* visor slit glowing */
    cx.fillStyle = '#1c140c'; rr(-7, -90, 15, 5, 2.5); cx.fill();
    cx.fillStyle = 'rgba(255,190,80,.85)'; rr(-5, -88.6, 11, 2.2, 1.1); cx.fill();
    /* plume */
    cx.fillStyle = '#a23b2a';
    cx.beginPath();
    cx.moveTo(-2, -100);
    cx.quadraticCurveTo(-6, -112, 6, -114);
    cx.quadraticCurveTo(2, -106, 6, -100);
    cx.closePath(); cx.fill(); sh();
    /* sword arm */
    var ka = -0.7 - sw * 1.9 - raise * 1.6;
    cx.save(); cx.translate(14, -62); cx.rotate(ka);
    cx.strokeStyle = '#8a6a24'; cx.lineWidth = 11;
    cx.beginPath(); cx.moveTo(-3, 0); cx.lineTo(13, 3); cx.stroke();
    cx.fillStyle = '#d9b38c'; cx.beginPath(); cx.arc(15, 3, 5, 0, Math.PI * 2); cx.fill(); sh();
    cx.fillStyle = '#5b4a2f'; rr(10, -1, 13, 8, 3); cx.fill(); sh();
    /* crossguard + pommel */
    cx.fillStyle = '#e0b23c'; rr(22, -8, 5, 20, 2); cx.fill(); sh();
    cx.beginPath(); cx.arc(8, 3, 4, 0, Math.PI * 2); cx.fill();
    /* blade */
    cx.shadowColor = 'rgba(255,214,110,.6)'; cx.shadowBlur = 9;
    var bg = cx.createLinearGradient(27, 0, 72, 0);
    bg.addColorStop(0, '#eef2f2'); bg.addColorStop(.5, '#c3cbcb'); bg.addColorStop(1, '#eef2f2');
    cx.fillStyle = bg;
    cx.beginPath();
    cx.moveTo(27, -3.4); cx.lineTo(66, -2.2); cx.lineTo(72, 0); cx.lineTo(66, 2.2); cx.lineTo(27, 3.4);
    cx.closePath(); cx.fill();
    cx.shadowBlur = 0;
    cx.fillStyle = 'rgba(255,255,255,.65)'; cx.fillRect(28, -1.2, 38, 1);
    cx.restore();
  }
  cx.restore();
}

function rrPath(x, y, w, h, r) { cx.beginPath(); cx.moveTo(x + r, y); cx.arcTo(x + w, y, x + w, y + h, r); cx.arcTo(x + w, y + h, x, y + h, r); cx.arcTo(x, y + h, x, y, r); cx.arcTo(x, y, x + w, y, r); cx.closePath(); }
function render() {
  cx.setTransform(DPR, 0, 0, DPR, 0, 0);
  var sx = 0, sy = 0;
  if (trauma > 0) { var t2 = trauma * trauma; sx = (Math.random() * 2 - 1) * 14 * t2; sy = (Math.random() * 2 - 1) * 10 * t2; }
  /* latar lukisan 9:16 (img/bg.png), ikut goyang halus saat trauma */
  if (BGIMG.complete && BGIMG.naturalWidth) {
    var bs = Math.max(W / BGIMG.naturalWidth, H / BGIMG.naturalHeight);
    var bw = BGIMG.naturalWidth * bs, bh = BGIMG.naturalHeight * bs;
    cx.drawImage(BGIMG, (W - bw) / 2 + sx * 0.4, (H - bh) / 2 + sy * 0.4, bw, bh);
  } else {
    cx.fillStyle = '#d8ecef'; cx.fillRect(0, 0, W, H);
    cx.fillStyle = '#5d9a4e'; cx.fillRect(0, groundY(), W, H - groundY());
  }
  cx.save(); cx.translate(sx, sy);

  var gy = groundY();
  /* player */
  var pl = pxX(), el = exX();
  var plunge = Math.sin(Math.min(pSwing, 1) * Math.PI) * 26;
  drawWarrior(pl + plunge, gy, 1.05, false, { body: '#e6b23c', dark: '#8a6a24', accent: '#e9e2cf', skin: '#d9b38c', helm: '#b98a2e', cape: '#a23b2a' }, { swing: pSwing, hurt: 0 });
  /* enemy */
  var raise = enemy && enemy.phase === 'windup' ? Math.min(1, enemy.t / enemy.windup) : 0;
  var eslunge = enemy && enemy.phase === 'strike' ? Math.sin(Math.min(enemy.t / 0.35, 1) * Math.PI) * -34 : 0;
  if (enemy) {
    var esc = enemy.boss ? 2.55 : 1.9;
    var stunned = enemy.stunned > 0;
    if (enemy.boss) { var tnow = performance.now() / 1000, pul = 1 + Math.sin(tnow * 3) * 0.06; cx.strokeStyle = 'rgba(224,86,60,.3)'; cx.lineWidth = 12; cx.beginPath(); cx.arc(el, gy - 70 * esc, 62 * esc * pul, 0, Math.PI * 2); cx.stroke(); }
    cx.save();
    if (stunned) { cx.translate(el, gy); cx.rotate(Math.sin(enemy.stunned * 22) * 0.08); cx.translate(-el, -gy); }
    drawWarrior(el + eslunge, gy, esc * (1 + enemy.hurt * 0.06), true, { body: enemy.boss ? '#a02c20' : enemy.ty.body, dark: enemy.boss ? '#5e1d16' : enemy.ty.dark, accent: '#e9e2cf', skin: '#c98f6d', helm: enemy.boss ? '#6b2018' : enemy.ty.helm, horns: enemy.ty.horns, monster: true, etype: enemy.boss ? 'boss' : enemy.ty.nm, anim: enemy.ty.anim }, { raise: stunned ? 0 : raise, hurt: enemy.hurt > 0 ? 1 : 0, strike: enemy.phase === 'strike' });
    cx.restore();
    /* ring telegraph */
    if (enemy.phase === 'windup') {
      var prog = Math.min(1, enemy.t / enemy.windup);
      var r = 40 + (1 - prog) * 120;
      var inWin = (enemy.windup - enemy.t) <= parryWin();
      cx.beginPath(); cx.arc(el, gy - 110 * esc, r, 0, Math.PI * 2);
      cx.lineWidth = inWin ? 7 : 4;
      cx.strokeStyle = inWin ? '#e6b23c' : 'rgba(233,226,207,.55)';
      cx.stroke();
    }
    if (stunned) { addStars(el, gy - 150); }
    /* hp bar musuh: atas tengah, gaya tap titans */
    var bw = Math.min(340, W * 0.7), byy = 122, frac = Math.max(0, enemy.hp / enemy.maxHp);
    rrPath(W / 2 - bw / 2 - 3, byy - 3, bw + 6, 20, 10); cx.fillStyle = 'rgba(40,26,10,.55)'; cx.fill();
    rrPath(W / 2 - bw / 2, byy, bw, 14, 7); cx.fillStyle = '#f5b73a'; cx.fill();
    cx.save(); rrPath(W / 2 - bw / 2 + 2, byy + 2, bw - 4, 10, 5); cx.clip(); cx.fillStyle = '#d63a2f'; cx.fillRect(W / 2 - bw / 2 + 2, byy + 2, (bw - 4) * frac, 10); cx.restore();
    cx.fillStyle = '#3a2a18'; cx.font = '700 13px "Baloo 2",system-ui'; cx.textAlign = 'center'; cx.fillText(enemy.boss ? 'BOS wave ' + S.wave : enemy.ty.nm + ' wave ' + S.wave, W / 2, byy + 24);
  }
  /* partikel + floater */
  for (var i = 0; i < parts.length; i++) { var p = parts[i]; cx.globalAlpha = Math.max(0, Math.min(1, p.life * 3)); cx.fillStyle = p.col; cx.fillRect(p.x, p.y, p.size, p.size); }
  cx.globalAlpha = 1;
  cx.textAlign = 'center';
  for (var i = 0; i < floaters.length; i++) { var f2 = floaters[i]; cx.globalAlpha = Math.max(0, Math.min(1, f2.life * 2)); cx.fillStyle = f2.col; cx.font = '800 ' + f2.size + 'px "Baloo 2",system-ui'; cx.lineWidth = 4; cx.strokeStyle = 'rgba(20,30,25,.7)'; cx.strokeText(f2.txt, f2.x, f2.y); cx.fillText(f2.txt, f2.x, f2.y); }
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
var hudTick = 0, coinShow = S.coins;
function hud() {
  coinShow += (S.coins - coinShow) * 0.2;
  if (Math.abs(S.coins - coinShow) < 1) coinShow = S.coins;
  coinsEl.textContent = fmt(coinShow);
  waveEl.textContent = 'Wave ' + S.wave + (S.wave % 5 === 0 ? ' (BOSS)' : '');
  comboEl.textContent = S.combo > 0 ? 'combo parry ' + S.combo + ' (coins +' + Math.round(5 * Math.min(S.combo, 20)) + '%)' : '';
  hpFill.style.width = Math.max(0, 100 * S.hp / maxHp()) + '%';
  hpText.textContent = Math.ceil(Math.max(0, S.hp)) + '/' + maxHp();
  dpsLine.textContent = 'auto ' + fmt(autoDps()) + '/s' + (S.relics ? ' \u00b7 relics ' + S.relics : '');
}
function toast(txt) { var t = document.getElementById('toast'); t.textContent = txt; t.style.opacity = 1; clearTimeout(toast._t); toast._t = setTimeout(function () { t.style.opacity = 0; }, 4000); }

/* ---------- panel ---------- */
var panel = document.getElementById('panel'), rowsEl = document.getElementById('rows');
var rowEls = [];
function buildPanel() {
  rowsEl.innerHTML = '';
  UPS.forEach(function (u, idx) {
    var row = document.createElement('div'); row.className = 'row';
    var left = document.createElement('div');
    var nm = document.createElement('div'); nm.className = 'rname';
    var kb = document.createElement('kbd'); kb.textContent = idx + 1; nm.appendChild(kb);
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
cv.addEventListener('pointerdown', function (e) { e.preventDefault(); hideHowto(); attack(); });
document.getElementById('parryBtn').addEventListener('click', function (e) { e.stopPropagation(); tryParry(); });
document.getElementById('rageBtn').addEventListener('click', function (e) { e.stopPropagation(); useRage(); });
document.getElementById('ascBtn').addEventListener('click', function (e) {
  e.stopPropagation();
  if (!canAscend()) return;
  if (ascArm <= 0) { ascArm = 3; toast('click again to ASCEND: progress resets, gain permanent relics'); syncSkill(); return; }
  doAscend();
});
document.getElementById('muteBtn').addEventListener('click', function (e) { e.stopPropagation(); toggleMute(); });
function toggleMute() { S.mute = S.mute ? 0 : 1; document.getElementById('muteBtn').textContent = S.mute ? '\u{1F507}' : '\u{1F50A}'; saveNow(); }
window.addEventListener('keydown', function (e) {
  hideHowto();
  if (e.code === 'Space') { e.preventDefault(); attack(); }
  else if (e.code === 'KeyP') tryParry();
  else if (e.code === 'KeyQ') useRage();
  else if (e.code === 'KeyM') toggleMute();
  else if (e.code === 'KeyU') panel.classList.toggle('open');
  else if (e.code === 'Escape') panel.classList.remove('open');
  else if (panelOpen() && e.code.indexOf('Digit') === 0) { var di = parseInt(e.code.slice(5), 10); if (di >= 1 && di <= UPS.length) buyUp(UPS[di - 1]); }
});

/* ---------- how-to + flash ---------- */
var flashEl = document.getElementById('flash');
function flashWhite(o) { flashEl.style.opacity = o; clearTimeout(flashWhite._t); flashWhite._t = setTimeout(function () { flashEl.style.opacity = 0; }, 60); }
var howto = document.getElementById('howto'), howtoGone = false;
function hideHowto() { if (howtoGone) return; howtoGone = true; howto.style.opacity = 0; setTimeout(function () { howto.style.display = 'none'; }, 350); }
if (S.kills > 0) { howtoGone = true; howto.style.display = 'none'; }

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
