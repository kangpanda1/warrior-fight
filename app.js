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
  { nm: 'monster', hpMul: 1, spdMul: 1, body: '#c0392b', dark: '#5e1d16', helm: '#8e2b20', horns: '#f0e0c0' },
  { nm: 'green orc', hpMul: 1.25, spdMul: 0.92, body: '#4c9a4c', dark: '#2c5e2e', helm: '#2f6b31', horns: null },
  { nm: 'purple shaman', hpMul: 0.85, spdMul: 1.3, body: '#8e44ad', dark: '#4a235a', helm: '#5b2c6f', horns: '#e9e2cf' },
  { nm: 'stone guardian', hpMul: 1.55, spdMul: 0.75, body: '#8b8f8d', dark: '#4a4f50', helm: '#5d6a6b', horns: '#aab7b8' }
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
function exX() { return W * 0.62; }
function groundY() { return H * 0.74; }
function pxX() { return W * 0.20; }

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
function drawWarrior(x, y, s, flip, cols, pose) {
  cx.save(); cx.translate(x, y); cx.scale(flip ? -s : s, s);
  var sw = pose.swing || 0, raise = pose.raise || 0, hurt = pose.hurt || 0;
  var main = hurt > 0 ? '#ffffff' : cols.body;
  cx.lineCap = 'round'; cx.lineJoin = 'round';
  if (cols.monster) {
    /* ===== monster: badan gemuk organik, bukan stickman ===== */
    if (cols.cape) { /* tidak ada */ }
    cx.strokeStyle = cols.dark; cx.lineWidth = 10;
    cx.beginPath(); cx.moveTo(-10, -30); cx.lineTo(-12, -10); cx.stroke();
    cx.beginPath(); cx.moveTo(8, -30); cx.lineTo(10, -10); cx.stroke();
    cx.fillStyle = cols.dark;
    cx.beginPath(); cx.ellipse(-8, -4, 9, 5, 0, 0, Math.PI * 2); cx.fill();
    cx.beginPath(); cx.ellipse(14, -4, 9, 5, 0, 0, Math.PI * 2); cx.fill();
    cx.fillStyle = main;
    cx.beginPath(); cx.ellipse(2, -44, 21, 19, 0, 0, Math.PI * 2); cx.fill();
    cx.fillStyle = cols.skin;
    cx.beginPath(); cx.ellipse(6, -40, 11, 9, 0, 0, Math.PI * 2); cx.fill();
    cx.fillStyle = main;
    cx.beginPath(); cx.ellipse(-2, -62, 17, 13, -0.2, 0, Math.PI * 2); cx.fill();
    cx.strokeStyle = main; cx.lineWidth = 10;
    cx.beginPath(); cx.moveTo(10, -60); cx.quadraticCurveTo(26, -52, 22, -34); cx.stroke();
    cx.beginPath(); cx.moveTo(-8, -60); cx.quadraticCurveTo(-20, -52, -16, -36); cx.stroke();
    cx.fillStyle = '#f2ead6';
    for (var ci = 0; ci < 3; ci++) {
      cx.beginPath(); cx.moveTo(18 + ci * 3, -32); cx.lineTo(20 + ci * 3, -24 - Math.abs(ci - 1) * 2); cx.lineTo(23 + ci * 3, -32); cx.closePath(); cx.fill();
    }
    cx.fillStyle = main;
    cx.beginPath(); cx.arc(8, -76, 13, 0, Math.PI * 2); cx.fill();
    cx.fillStyle = cols.skin;
    cx.beginPath(); cx.ellipse(13, -69, 8, 5, 0.2, 0, Math.PI * 2); cx.fill();
    cx.fillStyle = '#ffffff';
    for (var ti = 0; ti < 3; ti++) { cx.beginPath(); cx.moveTo(7 + ti * 4, -66); cx.lineTo(9 + ti * 4, -61); cx.lineTo(11 + ti * 4, -66); cx.closePath(); cx.fill(); }
    cx.fillStyle = '#ffdf6b'; cx.beginPath(); cx.arc(14, -79, 3.4, 0, Math.PI * 2); cx.fill();
    cx.fillStyle = '#c0392b'; cx.beginPath(); cx.arc(14.6, -79, 1.4, 0, Math.PI * 2); cx.fill();
    cx.strokeStyle = cols.dark; cx.lineWidth = 3;
    cx.beginPath(); cx.moveTo(8, -85); cx.lineTo(18, -82); cx.stroke();
    if (cols.horns) {
      cx.fillStyle = cols.horns;
      cx.beginPath(); cx.moveTo(2, -87); cx.quadraticCurveTo(-6, -96, -2, -100); cx.quadraticCurveTo(2, -95, 6, -87); cx.closePath(); cx.fill();
      cx.beginPath(); cx.moveTo(14, -87); cx.quadraticCurveTo(20, -97, 17, -101); cx.quadraticCurveTo(12, -96, 9, -87); cx.closePath(); cx.fill();
    } else {
      cx.fillStyle = cols.dark;
      cx.beginPath(); cx.moveTo(-2, -82); cx.lineTo(-10, -92); cx.lineTo(-4, -78); cx.closePath(); cx.fill();
    }
    cx.fillStyle = cols.helm;
    cx.beginPath(); cx.ellipse(0, -78, 8, 11, 0.3, 0, Math.PI * 2); cx.fill();
  } else {
    /* ===== knight hero ===== */
    if (cols.cape) {
      cx.fillStyle = cols.cape;
      cx.beginPath();
      cx.moveTo(-6, -62);
      cx.quadraticCurveTo(-20 - sw * 6, -46, -14 - sw * 10, -14);
      cx.quadraticCurveTo(-6 - sw * 4, -10, -4, -30);
      cx.closePath();
      cx.fill();
    }
    cx.strokeStyle = cols.dark; cx.lineWidth = 8;
    cx.beginPath(); cx.moveTo(-4, -34); cx.lineTo(-8, -18); cx.lineTo(-9, -6); cx.stroke();
    cx.beginPath(); cx.moveTo(6, -34); cx.lineTo(9, -18); cx.lineTo(10, -6); cx.stroke();
    cx.fillStyle = cols.dark;
    cx.beginPath(); cx.moveTo(-13, -8); cx.quadraticCurveTo(-14, 0, -4, 0); cx.lineTo(-3, -8); cx.closePath(); cx.fill();
    cx.beginPath(); cx.moveTo(6, -8); cx.quadraticCurveTo(5, 0, 15, 0); cx.lineTo(15, -8); cx.closePath(); cx.fill();
    cx.fillStyle = main;
    cx.beginPath();
    cx.moveTo(-15, -62);
    cx.quadraticCurveTo(-13, -70, 0, -70);
    cx.quadraticCurveTo(13, -70, 15, -62);
    cx.lineTo(11, -36);
    cx.quadraticCurveTo(0, -32, -11, -36);
    cx.closePath(); cx.fill();
    cx.strokeStyle = 'rgba(0,0,0,.25)'; cx.lineWidth = 2;
    cx.beginPath(); cx.moveTo(0, -66); cx.lineTo(0, -38); cx.stroke();
    cx.beginPath(); cx.moveTo(-11, -50); cx.lineTo(11, -50); cx.stroke();
    cx.fillStyle = cols.dark; cx.fillRect(-12, -40, 24, 5);
    cx.fillStyle = cols.accent; cx.fillRect(-2, -40, 4, 5);
    cx.fillStyle = cols.helm;
    cx.beginPath(); cx.arc(-13, -60, 7, 0, Math.PI * 2); cx.fill();
    cx.beginPath(); cx.arc(13, -60, 7, 0, Math.PI * 2); cx.fill();
    cx.fillStyle = cols.accent;
    cx.beginPath(); cx.arc(-13, -60, 3, 0, Math.PI * 2); cx.fill();
    cx.beginPath(); cx.arc(13, -60, 3, 0, Math.PI * 2); cx.fill();
    cx.strokeStyle = cols.dark; cx.lineWidth = 6;
    cx.beginPath(); cx.moveTo(-10, -56); cx.quadraticCurveTo(-14, -46, -6, -42); cx.stroke();
    cx.fillStyle = cols.skin; cx.beginPath(); cx.arc(-5, -42, 4, 0, Math.PI * 2); cx.fill();
    cx.fillStyle = cols.skin; cx.fillRect(-3, -70, 6, 4);
    cx.fillStyle = cols.helm;
    cx.beginPath(); cx.arc(0, -76, 11, Math.PI, 0); cx.lineTo(11, -70); cx.lineTo(-11, -70); cx.closePath(); cx.fill();
    cx.fillRect(-11, -78, 22, 8);
    cx.fillStyle = '#101a16'; cx.fillRect(1, -76, 9, 3);
    cx.fillStyle = cols.accent; cx.fillRect(1, -80, 2, 8);
    cx.fillStyle = cols.accent;
    cx.beginPath();
    cx.moveTo(-2, -87);
    cx.quadraticCurveTo(-4, -97, 6, -99);
    cx.quadraticCurveTo(2, -93, 4, -86);
    cx.closePath(); cx.fill();
    var ang = -0.7 - sw * 1.8 - raise * 1.6;
    cx.save(); cx.translate(11, -58); cx.rotate(ang);
    cx.strokeStyle = cols.dark; cx.lineWidth = 6;
    cx.beginPath(); cx.moveTo(-4, 0); cx.lineTo(12, 2); cx.stroke();
    cx.fillStyle = cols.skin; cx.beginPath(); cx.arc(14, 2, 4, 0, Math.PI * 2); cx.fill();
    cx.fillStyle = '#5b4a2f'; cx.fillRect(8, -1, 10, 5);
    cx.fillStyle = cols.accent; cx.fillRect(17, -7, 4, 14);
    cx.fillStyle = '#d7dedd';
    cx.beginPath(); cx.moveTo(21, -3); cx.lineTo(58, -1.6); cx.lineTo(64, 0); cx.lineTo(58, 1.6); cx.lineTo(21, 3); cx.closePath(); cx.fill();
    cx.fillStyle = 'rgba(255,255,255,.5)'; cx.fillRect(22, -1, 40, 1);
    cx.fillStyle = cols.accent; cx.beginPath(); cx.arc(6, 2, 3, 0, Math.PI * 2); cx.fill();
    cx.restore();
  }
  cx.restore();
}
function render() {
  cx.setTransform(DPR, 0, 0, DPR, 0, 0);
  var sx = 0, sy = 0;
  if (trauma > 0) { var t2 = trauma * trauma; sx = (Math.random() * 2 - 1) * 14 * t2; sy = (Math.random() * 2 - 1) * 10 * t2; }
  /* langit siang + lembah, band flat gaya tap titans */
  cx.fillStyle = '#d8ecef'; cx.fillRect(0, 0, W, H);
  cx.fillStyle = '#c3e2e8'; cx.fillRect(0, H * 0.22, W, H * 0.18);
  cx.fillStyle = '#b0d6df'; cx.fillRect(0, H * 0.40, W, H * 0.20);
  cx.fillStyle = '#f7d774'; cx.beginPath(); cx.arc(W * 0.84, H * 0.13, 26, 0, Math.PI * 2); cx.fill();
  cx.fillStyle = 'rgba(255,255,255,.85)';
  for (var ci = 0; ci < clouds.length; ci++) { var cl = clouds[ci]; cx.beginPath(); cx.arc(cl.x * W, cl.y * H, cl.s * 0.6, 0, Math.PI * 2); cx.arc(cl.x * W + cl.s * 0.7, cl.y * H + 4, cl.s * 0.45, 0, Math.PI * 2); cx.arc(cl.x * W - cl.s * 0.6, cl.y * H + 5, cl.s * 0.4, 0, Math.PI * 2); cx.fill(); }
  for (var mi = 0; mi < mountains.length; mi++) { var m = mountains[mi]; cx.fillStyle = m.far ? '#9dc2ab' : '#7dab8f'; cx.beginPath(); cx.moveTo((m.x - m.w) * W, groundY()); cx.lineTo(m.x * W, groundY() - m.h * H); cx.lineTo((m.x + m.w) * W, groundY()); cx.closePath(); cx.fill(); }
  cx.fillStyle = '#5d9a4e'; cx.fillRect(0, groundY(), W, H - groundY());
  cx.fillStyle = '#4c8540'; cx.fillRect(0, groundY() + 26, W, H - groundY() - 26);
  cx.save(); cx.translate(sx, sy);
  cx.fillStyle = '#e6b23c'; cx.fillRect(0, groundY() - 3, W, 3);

  var gy = groundY();
  /* player */
  var pl = pxX(), el = exX();
  var plunge = Math.sin(Math.min(pSwing, 1) * Math.PI) * 26;
  drawWarrior(pl + plunge, gy, 0.95, false, { body: '#e6b23c', dark: '#8a6a24', accent: '#e9e2cf', skin: '#d9b38c', helm: '#b98a2e', cape: '#a23b2a' }, { swing: pSwing, hurt: 0 });
  /* enemy */
  var raise = enemy && enemy.phase === 'windup' ? Math.min(1, enemy.t / enemy.windup) : 0;
  var eslunge = enemy && enemy.phase === 'strike' ? Math.sin(Math.min(enemy.t / 0.35, 1) * Math.PI) * -34 : 0;
  if (enemy) {
    var esc = enemy.boss ? 3.0 : 2.2;
    var stunned = enemy.stunned > 0;
    if (enemy.boss) { var tnow = performance.now() / 1000, pul = 1 + Math.sin(tnow * 3) * 0.06; cx.strokeStyle = 'rgba(224,86,60,.3)'; cx.lineWidth = 12; cx.beginPath(); cx.arc(el, gy - 70 * esc, 62 * esc * pul, 0, Math.PI * 2); cx.stroke(); }
    cx.save();
    if (stunned) { cx.translate(el, gy); cx.rotate(Math.sin(enemy.stunned * 22) * 0.08); cx.translate(-el, -gy); }
    drawWarrior(el + eslunge, gy, esc * (1 + enemy.hurt * 0.06), true, { body: enemy.boss ? '#a02c20' : enemy.ty.body, dark: enemy.boss ? '#5e1d16' : enemy.ty.dark, accent: '#e9e2cf', skin: '#c98f6d', helm: enemy.boss ? '#6b2018' : enemy.ty.helm, horns: enemy.ty.horns, monster: true }, { raise: stunned ? 0 : raise, hurt: enemy.hurt > 0 ? 1 : 0 });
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
    var bw = Math.min(340, W * 0.7), byy = 96;
    cx.fillStyle = 'rgba(0,0,0,.25)'; cx.fillRect(W / 2 - bw / 2 - 2, byy - 2, bw + 4, 16);
    cx.fillStyle = '#e74c3c'; cx.fillRect(W / 2 - bw / 2, byy, bw * Math.max(0, enemy.hp / enemy.maxHp), 12);
    cx.fillStyle = '#3a4a42'; cx.font = '700 12px system-ui'; cx.textAlign = 'center'; cx.fillText(enemy.boss ? 'BOS wave ' + S.wave : enemy.ty.nm + ' wave ' + S.wave, W / 2, byy + 28);
  }
  /* partikel + floater */
  for (var i = 0; i < parts.length; i++) { var p = parts[i]; cx.globalAlpha = Math.max(0, Math.min(1, p.life * 3)); cx.fillStyle = p.col; cx.fillRect(p.x, p.y, p.size, p.size); }
  cx.globalAlpha = 1;
  cx.textAlign = 'center';
  for (var i = 0; i < floaters.length; i++) { var f2 = floaters[i]; cx.globalAlpha = Math.max(0, Math.min(1, f2.life * 2)); cx.fillStyle = f2.col; cx.font = '800 ' + f2.size + 'px system-ui'; cx.lineWidth = 4; cx.strokeStyle = 'rgba(20,30,25,.7)'; cx.strokeText(f2.txt, f2.x, f2.y); cx.fillText(f2.txt, f2.x, f2.y); }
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
