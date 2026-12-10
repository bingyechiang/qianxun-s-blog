import {
  GOVS, POLICIES, newGame, tick, applyOption, declareWar, conscript,
  buildFactory, pi, legitimacy, fmtNum,
} from './engine.js';

const $ = (sel) => document.querySelector(sel);
const NS = 'http://www.w3.org/2000/svg';

let WORLD = null;
let ORDER = [];
let GAME = null;
let SEL = [];
let VB = { x: 0, y: 95, w: 1000, h: 810 };
const AREA_CAP = 1200000;
const BASE = { ...VB };
let paths = {};

// ---------- 投影 ----------
function proj(lon, lat) {
  const l = Math.max(-85, Math.min(85, lat));
  const x = ((lon + 180) / 360) * 1000;
  const y = (1 - Math.log(Math.tan(Math.PI / 4 + (l * Math.PI) / 360)) / Math.PI) / 2 * 1000;
  return [x, y];
}

function ringPath(ring) {
  const segs = [];
  let cur = [];
  let prevLon = null;
  for (let i = 0; i < ring.length; i++) {
    const lon = ring[i][0], lat = ring[i][1];
    const [x, y] = proj(lon, lat);
    // 跨越 180 度经线：切断，避免出现横穿地图的假边
    if (prevLon !== null && Math.abs(lon - prevLon) > 180 && cur.length) {
      segs.push(cur); cur = [];
    }
    cur.push([x.toFixed(1), y.toFixed(1)]);
    prevLon = lon;
  }
  if (cur.length) segs.push(cur);
  return segs.map((sg) => 'M' + sg.map((p) => p[0] + ' ' + p[1]).join('L') + 'Z').join('');
}

function geomPath(g) {
  if (g.type === 'Polygon') return g.coordinates.map(ringPath).join('');
  if (g.type === 'MultiPolygon') return g.coordinates.map((p) => p.map(ringPath).join('')).join('');
  return '';
}

// ---------- 启动 ----------
async function boot() {
  const res = await fetch('./data/countries.json');
  const data = await res.json();
  WORLD = {};
  ORDER = data.countries;
  for (const c of ORDER) WORLD[c.id] = c;
  renderMap();
  bindMap();
  renderSide();
  bindHeader();
  tryLoad();

  if (!GAME && new URLSearchParams(location.search).get('demo')) {
    randomStart();
    setTimeout(() => { if (!GAME) createNation(); }, 60);
  }
}

function renderMap() {
  const svg = $('#map');
  const g = document.createElementNS(NS, 'g');
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const c of ORDER) {
    const p = document.createElementNS(NS, 'path');
    const d = geomPath(c.geom);
    p.setAttribute('d', d);
    p.setAttribute('class', 'country');
    p.dataset.id = c.id;
    p.setAttribute('vector-effect', 'non-scaling-stroke');
    g.appendChild(p);
    paths[c.id] = p;
    const nums = d.match(/-?\d+(\.\d+)?/g) || [];
    for (let i = 0; i < nums.length; i += 2) {
      const x = +nums[i], y = +nums[i + 1];
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  svg.appendChild(g);
  // 按实际内容定视窗，避免上下留白
  CONTENT = { x: x0 - 6, y: y0 - 6, w: x1 - x0 + 12, h: y1 - y0 + 12 };
  fitView();
  paint();
}

let CONTENT = null;
function fitView() {
  if (!CONTENT) return;
  const svg = $('#map');
  const rect = svg.getBoundingClientRect();
  const aspect = rect.width / Math.max(1, rect.height);
  let { x, y, w, h } = CONTENT;
  if (w / h < aspect) { const nw = h * aspect; x -= (nw - w) / 2; w = nw; }
  else { const nh = w / aspect; y -= (nh - h) / 2; h = nh; }
  VB = { x, y, w, h };
  BASE.x = x; BASE.y = y; BASE.w = w; BASE.h = h;
  svg.setAttribute('viewBox', `${VB.x} ${VB.y} ${VB.w} ${VB.h}`);
}

function paint() {
  const owned = new Set(GAME ? GAME.nation.provinces : []);
  const atWar = new Set(GAME ? GAME.wars.map((w) => w.enemy) : []);
  const sel = new Set(SEL.map((c) => c.id));
  for (const c of ORDER) {
    const p = paths[c.id];
    let cls = 'country';
    if (owned.has(c.id)) cls += ' owned';
    else if (sel.has(c.id)) cls += ' sel';
    if (atWar.has(c.id)) cls += ' war';
    p.setAttribute('class', cls);
    p.style.fill = owned.has(c.id) && GAME ? GAME.nation.color : '';
  }
}

// ---------- 地图交互 ----------
function bindMap() {
  const svg = $('#map');
  let drag = null;

  svg.addEventListener('mousedown', (e) => {
    drag = { x: e.clientX, y: e.clientY, vx: VB.x, vy: VB.y, moved: false };
  });
  window.addEventListener('mousemove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
    const scale = VB.w / svg.clientWidth;
    VB.x = drag.vx - dx * scale;
    VB.y = drag.vy - dy * scale;
    svg.setAttribute('viewBox', `${VB.x} ${VB.y} ${VB.w} ${VB.h}`);
  });
  window.addEventListener('mouseup', () => { setTimeout(() => { drag = null; }, 0); });
  window.addEventListener('resize', () => { fitView(); });

  svg.addEventListener('wheel', (e) => {
    e.preventDefault();
    const rect = svg.getBoundingClientRect();
    const mx = VB.x + ((e.clientX - rect.left) / rect.width) * VB.w;
    const my = VB.y + ((e.clientY - rect.top) / rect.height) * VB.h;
    const k = e.deltaY > 0 ? 1.12 : 1 / 1.12;
    const nw = Math.max(40, Math.min(1000, VB.w * k));
    const nh = nw * (BASE.h / BASE.w);
    VB.x = mx - (mx - VB.x) * (nw / VB.w);
    VB.y = my - (my - VB.y) * (nh / VB.h);
    VB.w = nw; VB.h = nh;
    svg.setAttribute('viewBox', `${VB.x} ${VB.y} ${VB.w} ${VB.h}`);
  }, { passive: false });

  svg.addEventListener('click', (e) => {
    if (drag && drag.moved) return;
    const id = e.target.dataset && e.target.dataset.id;
    if (!id) return;
    if (GAME) { toast('建国后不能重选领土，请重开一局。'); return; }
    toggleSelect(id);
  });

  svg.addEventListener('mousemove', (e) => {
    const id = e.target.dataset && e.target.dataset.id;
    const tip = $('#tip');
    if (!id) { tip.style.display = 'none'; return; }
    const c = WORLD[id];
    tip.style.display = 'block';
    tip.style.left = e.clientX + 14 + 'px';
    tip.style.top = e.clientY + 14 + 'px';
    tip.innerHTML = `<b>${c.name}</b><span>${fmtNum(c.area)} km² · ${c.pop} 百万 · 工业 ${c.ind}</span>`;
  });
}

function toggleSelect(id) {
  const i = SEL.findIndex((c) => c.id === id);
  if (i >= 0) { SEL.splice(i, 1); paint(); renderSide(); return; }

  const c = WORLD[id];
  const err = checkAdd(c);
  if (err) { toast(err); return; }
  SEL.push(c);
  paint();
  renderSide();
}

function checkAdd(c) {
  if (SEL.length >= 3) return '最多跨越 3 个国家。';
  if (SEL.length === 0) return c.area > AREA_CAP ? `单块领土不得超过 ${AREA_CAP/10000} 万 km²。` : null;
  const total = SEL.reduce((s, x) => s + x.area, 0) + c.area;
  if (total > AREA_CAP) return `面积超限：${fmtNum(total)} > ${AREA_CAP/10000} 万 km²`;
  const adj = SEL.some((s) => s.adj.includes(c.id));
  if (!adj) {
    return `【${c.name}】与已选领土不相邻（陆地不接壤，且海上间距 > 10 海里）。`;
  }
  return null;
}

// ---------- 侧栏 ----------
function renderSide() {
  const side = $('#side');
  if (!GAME) side.innerHTML = selPanel();
  else side.innerHTML = dashPanel();
  bindSide();
}

function selPanel() {
  const total = SEL.reduce((s, c) => s + c.area, 0);
  const pop = SEL.reduce((s, c) => s + c.pop, 0);
  const ind = SEL.reduce((s, c) => s + c.ind, 0);
  const efi = (() => {
    if (!SEL.length) return 0;
    const t = SEL.reduce((s, c) => s + c.pop, 0) || 1;
    return 1 - SEL.reduce((s, c) => s + (c.pop / t) ** 2, 0);
  })();
  const list = SEL.map((c) => `<li><span>${c.name}</span><em>${fmtNum(c.area)} km²</em><button data-rm="${c.id}">×</button></li>`).join('');
  const ok = SEL.length > 0;

  return `
  <div class="panel">
    <h2>框选建国</h2>
    <p class="hint">在地图上点击国家。要求：陆地接壤，或海上间距 ≤ 10 海里；最多 3 国；总面积 ≤ 120 万 km²（国家级地图的等效尺度）。</p>
    <ul class="sellist">${list || '<li class="empty">尚未选择领土</li>'}</ul>
    <div class="stats">
      <div><span>面积</span><b>${fmtNum(total)} km²</b></div>
      <div><span>人口</span><b>${pop.toFixed(1)} 百万</b></div>
      <div><span>工业</span><b>${ind.toFixed(1)}</b></div>
      <div><span>碎片化</span><b class="${efi > 0.5 ? 'bad' : ''}">${efi.toFixed(2)}</b></div>
    </div>
    ${efi > 0.3 ? `<p class="warn">民族碎片化 ${efi.toFixed(2)}：稳定度上限 −${efi > 0.7 ? 18 : efi > 0.5 ? 12 : 5}，分离主义事件概率上升。</p>` : ''}
    <label>国名<input id="f-name" maxlength="12" placeholder="给你的国家起个名字"></label>
    <label>政体<select id="f-gov">${Object.entries(GOVS).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join('')}</select></label>
    <p class="hint" id="gov-desc">${GOVS.republic.desc}</p>
    <label>民族政策<select id="f-policy">${Object.entries(POLICIES).map(([k, v]) => `<option value="${k}">${v.name} —— ${v.note}</option>`).join('')}</select></label>
    <label>旗帜色<input id="f-color" type="color" value="#b03a2e"></label>
    <button id="btn-create" class="primary" ${ok ? '' : 'disabled'}>宣告建国</button>
    <button id="btn-random" class="ghost">手气不错：随机邻接三块地</button>
  </div>`;
}

function dashPanel() {
  const s = GAME;
  const gov = GOVS[s.nation.gov];
  const slots = Object.keys(gov.slots).map((k) => {
    const v = Math.round(s.pol.slots[k] ?? 50);
    return `<div class="slot"><span>${gov.labels[k]}</span><div class="bar"><i style="width:${v}%"></i></div><b>${v}</b></div>`;
  }).join('');

  const res = [
    ['钢铁', s.eco.steelPool, Math.max(1, s.nation.steel * 12)],
    ['石油', s.eco.oilPool, Math.max(1, s.nation.oil * 12)],
    ['粮食', s.eco.food, Math.max(1, s.nation.pop * 1.2)],
    ['淡水', s.nation.water, 3],
  ].map(([n, v, max]) => {
    const pct = Math.min(100, (v / max) * 100);
    const cls = pct < 30 ? 'bad' : pct < 60 ? 'mid' : '';
    return `<div class="res"><span>${n}</span><div class="bar ${cls}"><i style="width:${pct}%"></i></div><b>${v.toFixed(1)}</b></div>`;
  }).join('');

  const wars = s.wars.map((w) => `
    <div class="war">
      <div class="warhead"><b>对 ${w.enemy} 作战</b><span>第 ${w.weeks} 周</span></div>
      <div class="front"><i style="left:${w.front}%"></i></div>
      <div class="warlab"><span>我方</span><span>战线 ${Math.round(w.front)}</span><span>敌方</span></div>
    </div>`).join('');

  const log = s.log.slice(0, 14).map((l) => `<div class="logline ${l.kind}"><span>T${l.turn}</span>${l.text}</div>`).join('');

  const a = s.eco.alloc;
  const civCost = 1500 + s.eco.civ * 30;
  const milCost = 2200 + s.eco.mil * 40;
  return `
  <div class="panel">
    <div class="nationhead" style="border-color:${s.nation.color}">
      <h2>${s.nation.name}</h2>
      <div class="sub">${gov.name} · ${POLICIES[s.nation.policy].name} · ${s.year} 年第 ${s.week} 周</div>
    </div>

    <div class="grid4">
      <div><span>战力指数</span><b>${pi(s)}</b></div>
      <div><span>师</span><b>${s.army.divisions}</b></div>
      <div><span>人力</span><b>${fmtNum(s.eco.manpower)}k</b></div>
      <div><span>国库</span><b>${fmtNum(s.eco.treasury)}</b></div>
    </div>

    <h3>合法性 ${s.pol.legit}</h3>
    <div class="slots">${slots}</div>
    <div class="grid2">
      <div><span>稳定度</span><b class="${s.pol.stab < 35 ? 'bad' : ''}">${s.pol.stab.toFixed(0)}</b></div>
      <div><span>战争支持</span><b class="${s.pol.ws < 30 ? 'bad' : ''}">${s.pol.ws.toFixed(0)}</b></div>
    </div>

    <h3>资源</h3>
    <div class="reslist">${res}</div>

    <h3>工业</h3>
    <div class="grid2">
      <div><span>民用工厂</span><b>${s.eco.civ}</b></div>
      <div><span>军用工厂</span><b>${s.eco.mil}</b></div>
    </div>
    <div class="alloc">
      <label>消费品 <b id="lb-c">${Math.round(a.consumer * 100)}%</b>
        <input type="range" id="sl-c" min="0" max="100" value="${Math.round(a.consumer * 100)}"></label>
      <label>建设 <b id="lb-b">${Math.round(a.build * 100)}%</b>
        <input type="range" id="sl-b" min="0" max="100" value="${Math.round(a.build * 100)}"></label>
      <label>军工 <b id="lb-m">${Math.round(a.mil * 100)}%</b>
        <input type="range" id="sl-m" min="0" max="100" value="${Math.round(a.mil * 100)}"></label>
    </div>
    <p class="hint">消费品不足会掉稳定度；建设与军工按比例分配剩余产能。</p>

    <div class="actions">
      <button data-act="conscript">征兵 2 个师</button>
      <button data-act="civ">建民用厂 ${civCost}</button>
      <button data-act="mil">建军用厂 ${milCost}</button>
      <button data-act="war" class="danger">宣战…</button>
    </div>

    ${wars ? `<h3>战争</h3>${wars}` : ''}

    <button id="btn-end" class="primary big">结束回合</button>
    <div class="log">${log}</div>
  </div>`;
}

function bindSide() {
  const rm = document.querySelectorAll('[data-rm]');
  rm.forEach((b) => b.onclick = () => { SEL = SEL.filter((c) => c.id !== b.dataset.rm); paint(); renderSide(); });

  const govSel = $('#f-gov');
  if (govSel) govSel.onchange = () => { $('#gov-desc').textContent = GOVS[govSel.value].desc; };

  const create = $('#btn-create');
  if (create) create.onclick = createNation;

  const rnd = $('#btn-random');
  if (rnd) rnd.onclick = () => { randomStart(); };

  document.querySelectorAll('[data-act]').forEach((b) => b.onclick = () => doAction(b.dataset.act));
  const end = $('#btn-end');
  if (end) end.onclick = endTurn;

  const sc = $('#sl-c'), sb = $('#sl-b'), sm = $('#sl-m');
  if (sc) {
    const sync = () => {
      let c = +sc.value, b = +sb.value, m = +sm.value;
      const t = c + b + m || 1;
      GAME.eco.alloc = { consumer: c / t, build: b / t, mil: m / t };
      $('#lb-c').textContent = Math.round((c / t) * 100) + '%';
      $('#lb-b').textContent = Math.round((b / t) * 100) + '%';
      $('#lb-m').textContent = Math.round((m / t) * 100) + '%';
    };
    [sc, sb, sm].forEach((x) => (x.oninput = sync));
  }
}

function createNation() {
  const name = ($('#f-name').value || '').trim();
  if (!name) { toast('请给国家起个名字。'); return; }
  GAME = newGame(WORLD, SEL, {
    name,
    gov: $('#f-gov').value,
    policy: $('#f-policy').value,
    color: $('#f-color').value,
    seed: Math.floor(Math.random() * 1e9),
  });
  paint();
  renderSide();
  save();
  toast('建国成功。点“结束回合”开始推进历史。');
}

const NAMES = ['北境联邦', '铁砧共和国', '灰港王国', '上河合众国', '黎明公国', '三河联邦'];
function randomStart() {
  const pool = ORDER.filter((c) => c.area > 60000 && c.area < 420000 && c.adj.length > 1 && c.ind >= 3);
  if (!pool.length) { toast('没有合适的地块。'); return; }
  for (let attempt = 0; attempt < 40; attempt++) {
    // 工业越强越容易被抽中，避免开局就是穷国
    const weighted = pool.concat(pool.filter((c) => c.ind >= 8));
    const seed = weighted[Math.floor(Math.random() * weighted.length)];
    const pick = [seed];
    let guard = 0;
    while (pick.length < 3 && guard++ < 60) {
      const cands = [];
      for (const p of pick) for (const a of p.adj) {
        if (!pick.some((x) => x.id === a) && !cands.includes(WORLD[a])) cands.push(WORLD[a]);
      }
      if (!cands.length) break;
      const c = cands[Math.floor(Math.random() * cands.length)];
      if (pick.reduce((s, x) => s + x.area, 0) + c.area > AREA_CAP) break;
      pick.push(c);
    }
    if (pick.length >= 2) {
      SEL = pick;
      paint(); renderSide();
      const name = NAMES[Math.floor(Math.random() * NAMES.length)];
      const el = $('#f-name');
      if (el) el.value = name;
      return;
    }
  }
  toast('没找到合适的地块，手动选吧。');
}

function doAction(act) {
  if (act === 'conscript') {
    const err = conscript(GAME, 2);
    if (err) return toast(err);
  } else if (act === 'civ') {
    const err = buildFactory(GAME, 'civ');
    if (err) return toast(err);
  } else if (act === 'mil') {
    const err = buildFactory(GAME, 'mil');
    if (err) return toast(err);
  } else if (act === 'war') {
    return openWarPicker();
  }
  renderSide();
  save();
}

function openWarPicker() {
  const owned = new Set(GAME.nation.provinces);
  const cands = new Set();
  for (const p of GAME.nation.provinces) {
    const c = WORLD[p];
    if (!c) continue;
    for (const a of c.adj) if (!owned.has(a)) cands.add(a);
  }
  const list = [...cands].map((id) => {
    const c = WORLD[id];
    return `<button class="warcand" data-w="${id}"><b>${id}</b><span>工业 ${c.ind} · 人口 ${c.pop} 百万 · 战力约 ${Math.round(c.ind * 2 + c.pop * 0.45)}</span></button>`;
  }).join('');
  modal('选择宣战对象', `<div class="warlist">${list || '<p class="hint">没有相邻的独立国家。</p>'}</div>`, () => {});
  document.querySelectorAll('[data-w]').forEach((b) => b.onclick = () => {
    declareWar(GAME, WORLD, b.dataset.w);
    closeModal();
    paint();
    renderSide();
    save();
  });
}

function endTurn() {
  const ev = tick(GAME, WORLD);
  paint();
  if (ev) {
    const opts = ev.opts.map((o, i) => `<button data-opt="${i}"><b>${o.label}</b><span>${o.desc}</span></button>`).join('');
    modal(ev.title, `<p class="evtext">${ev.text}</p><div class="opts">${opts}</div>`, () => {});
    document.querySelectorAll('[data-opt]').forEach((b) => b.onclick = () => {
      applyOption(GAME, ev, +b.dataset.opt);
      closeModal();
      renderSide();
      save();
    });
    renderSide();
  } else {
    renderSide();
  }
  save();
}

// ---------- 弹窗 / 提示 ----------
function modal(title, body, cb) {
  closeModal();
  const el = document.createElement('div');
  el.className = 'overlay';
  el.id = 'overlay';
  el.innerHTML = `<div class="modal"><h3>${title}</h3>${body}</div>`;
  document.body.appendChild(el);
  el.addEventListener('click', (e) => { if (e.target === el) closeModal(); });
  cb && cb();
}
function closeModal() { const o = $('#overlay'); if (o) o.remove(); }

let toastTimer;
function toast(msg) {
  let t = $('#toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

// ---------- 存档 ----------
async function save() {
  if (!GAME) return;
  try { localStorage.setItem('q1936.save', JSON.stringify(GAME)); } catch (e) {}
  try {
    await fetch('/api/save', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ slot: slotId(), state: GAME }),
    });
  } catch (e) { /* 离线模式 */ }
}

async function tryLoad() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem('q1936.save') || 'null'); } catch (e) {}
  if (!s) {
    try {
      const r = await fetch('/api/load?slot=' + slotId());
      if (r.ok) s = (await r.json()).state;
    } catch (e) {}
  }
  if (s && s.nation) { GAME = s; paint(); renderSide(); }
}

function slotId() {
  let id = localStorage.getItem('q1936.slot');
  if (!id) { id = 'p' + Math.random().toString(36).slice(2, 10); localStorage.setItem('q1936.slot', id); }
  return id;
}

function bindHeader() {
  $('#btn-reset').onclick = () => {
    if (!confirm('放弃当前存档，重新开局？')) return;
    localStorage.removeItem('q1936.save');
    location.reload();
  };
  $('#btn-export').onclick = () => {
    if (!GAME) return toast('还没有存档。');
    const blob = new Blob([JSON.stringify(GAME)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${GAME.nation.name}-T${GAME.turn}.json`;
    a.click();
  };
}

boot();
