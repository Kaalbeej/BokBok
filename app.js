'use strict';
(() => {
const URL_ = 'https://lvjojyjumghwkercsqqj.supabase.co', KEY = 'sb_publishable_yem1MbbtaU5manGreWVUZQ_1p0caLzI';
const $ = (s, r = document) => r.querySelector(s);
function el(tag, p, ...kids) {
  const e = document.createElement(tag);
  if (p) for (const k in p) {
    const v = p[k]; if (v == null || v === false) continue;
    if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v;
    else if (k === 'style') e.style.cssText = v; else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  kids.flat(9).forEach(c => { if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c)); });
  return e;
}
const ls = {
  get(k, d) { try { const v = localStorage.getItem('bokbok:' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('bokbok:' + k, JSON.stringify(v)); } catch (e) {} }
};
const S = {
  sess: ls.get('session', null), me: null, tab: ls.get('tab', 'chats'), chat: null, chats: [], filter: 'all',
  cfg: Object.assign({ theme: 'system', size: 'm', sound: 'on', volume: 'mid', vibrate: 'off', motion: 'on' }, ls.get('settings', {})),
  cid: ls.get('cid', null), guest: ls.get('guest', ''), rtOk: false
};
if (!S.cid) { S.cid = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'c' + Math.random().toString(36).slice(2) + Date.now().toString(36); ls.set('cid', S.cid); }
const uid = () => S.sess && S.sess.user_id;
const isAdmin = () => !!(S.me && (S.me.role === 'owner' || S.me.role === 'admin'));
const isStaff = () => !!(S.me && ['owner', 'admin', 'moderator'].includes(S.me.role));

/* ---------- icons ---------- */
const IC = {
  chats: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.3A8 8 0 1 1 21 12z"/>',
  people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><circle cx="17.5" cy="9" r="2.5"/><path d="M17 14.6c2.5.2 4.1 1.9 4.5 4.4"/>',
  channels: '<path d="M5 9h15M4 15h15M10 3 8 21M16 3l-2 18"/>',
  me: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4.2 4-6.5 8-6.5s7.2 2.3 8 6.5"/>',
  shield: '<path d="M12 3 4 6v6c0 4.5 3.2 7.8 8 9 4.8-1.2 8-4.5 8-9V6z"/>',
  back: '<path d="m15 5-7 7 7 7"/>',
  more: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
  send: '<path d="M3 11.5 21 3l-8.5 18-2.2-7.3z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>'
};
const icon = (n, s = 22) => { const d = el('span', { class: 'ic' }); d.innerHTML = '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + IC[n] + '</svg>'; return d; };

/* ---------- theme, sound, feedback ---------- */
const THEMES = { sepia: ['Sepia', '#f3e4cf', '#9a5a2c'], night: ['Night', '#1e1610', '#d99a5a'], black: ['Black', '#000000', '#b3c5a2'], paper: ['Paper', '#f6f1e7', '#64755c'], mist: ['Mist', '#eef2f1', '#5f8f88'], 'morrow-light': ['Morrow Light', '#f1eee5', '#58754e'], 'morrow-dark': ['Morrow Dark', '#171c19', '#c4d5a7'] };
const mq = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
function themeName() { const t = S.cfg.theme === 'system' ? (mq && mq.matches ? 'night' : 'sepia') : S.cfg.theme; return THEMES[t] ? t : 'sepia'; }
function applyCfg() {
  const t = themeName();
  document.documentElement.dataset.theme = t;
  const m = $('meta[name=theme-color]'); if (m) m.content = THEMES[t][1];
  document.documentElement.style.fontSize = { s: '14px', m: '16px', l: '18px' }[S.cfg.size] || '16px';
  document.body.classList.toggle('no-motion', S.cfg.motion === 'off');
}
try { mq && mq.addEventListener('change', applyCfg); } catch (e) {}
const saveCfg = () => ls.set('settings', S.cfg);
let ac = null;
const NOTES = { send: [[660, 0], [880, .09]], recv: [[523, 0], [659, .09]], notify: [[784, 0], [988, .1], [1175, .2]], ok: [[587, 0], [880, .1]], error: [[220, 0], [196, .1]] };
function sfx(k) {
  try {
    if (S.cfg.sound !== 'on' || !NOTES[k]) return;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ac = ac || new AC(); if (ac.state === 'suspended') ac.resume();
    const vol = { low: .04, mid: .09, high: .18 }[S.cfg.volume] || .09, t0 = ac.currentTime;
    NOTES[k].forEach(n => {
      const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = n[0];
      g.gain.setValueAtTime(.0001, t0 + n[1]); g.gain.exponentialRampToValueAtTime(vol, t0 + n[1] + .015); g.gain.exponentialRampToValueAtTime(.0001, t0 + n[1] + .16);
      o.connect(g); g.connect(ac.destination); o.start(t0 + n[1]); o.stop(t0 + n[1] + .18);
    });
  } catch (e) {}
}
const buzz = () => { try { if (S.cfg.vibrate === 'on' && navigator.vibrate) navigator.vibrate(15); } catch (e) {} };

/* ---------- helpers ---------- */
const pad = n => String(n).padStart(2, '0');
const hue = s => { let h = 0; s = String(s || ''); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h; };
const avatar = (name, key, size) => { const a = el('div', { class: 'av', style: '--h:' + hue(key || name) + (size ? ';--s:' + size + 'px' : '') }); a.textContent = String(name || '?').trim().charAt(0).toUpperCase(); return a; };
function fmt(ts) { const d = new Date(ts), n = new Date(); return d.toDateString() === n.toDateString() ? pad(d.getHours()) + ':' + pad(d.getMinutes()) : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); }
function dayLabel(ts) { const d = new Date(ts), n = new Date(), y = new Date(); y.setDate(n.getDate() - 1); if (d.toDateString() === n.toDateString()) return 'Today'; if (d.toDateString() === y.toDateString()) return 'Yesterday'; return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' }); }
let tt; function toast(m, bad) { const t = $('#toast'); t.textContent = m; t.className = 'show' + (bad ? ' bad' : ''); clearTimeout(tt); tt = setTimeout(() => { t.className = ''; }, 2600); if (bad) sfx('error'); }
function closeSheet() { $('#sheet').hidden = true; }
function sheet(title, build) {
  const w = $('#sheet'); w.textContent = '';
  const body = el('div'); w.append(el('div', { class: 'sheet', role: 'dialog', 'aria-label': title }, el('div', { class: 'sh-head' }, el('h2', { text: title }), el('button', { class: 'btn sm', onclick: closeSheet, text: 'Done' })), body));
  w.hidden = false; w.onclick = e => { if (e.target === w) closeSheet(); }; build(body); return body;
}
const copy = t => { try { navigator.clipboard.writeText(t).then(() => toast('Copied'), () => toast('Copy failed', true)); } catch (e) { toast('Copy failed', true); } };
function seg(label, key, opts, onchange) {
  const g = el('div', { class: 'seg' });
  opts.forEach(o => { const b = el('button', { type: 'button', text: o[1], class: S.cfg[key] === o[0] ? 'on' : '', onclick: () => { S.cfg[key] = o[0]; saveCfg(); applyCfg(); [...g.children].forEach(c => c.classList.toggle('on', c === b)); if (key === 'sound' || key === 'volume') sfx('ok'); if (key === 'vibrate') buzz(); if (onchange) onchange(); } }); g.append(b); });
  return el('div', { class: 'row' }, el('span', { text: label }), g);
}

/* ---------- api ---------- */
let refreshing = null;
function auth(path, body) {
  return fetch(URL_ + '/auth/v1/' + path, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .then(r => r.json().then(j => { if (!r.ok) throw new Error(j.msg || j.error_description || j.message || ('Error ' + r.status)); return j; }));
}
function setSess(j) {
  S.sess = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at || Math.floor(Date.now() / 1000) + (j.expires_in || 3600), user_id: j.user.id, email: j.user.email };
  ls.set('session', S.sess); try { rtSend(TOPIC, 'access_token', { access_token: S.sess.access_token }); } catch (e) {}
}
function fresh() {
  const s = S.sess; if (!s || s.expires_at * 1000 - Date.now() > 60000) return Promise.resolve();
  if (!refreshing) refreshing = auth('token?grant_type=refresh_token', { refresh_token: s.refresh_token }).then(setSess).catch(() => { S.sess = null; S.me = null; ls.set('session', null); }).then(() => { refreshing = null; });
  return refreshing;
}
function sb(path, o = {}) {
  return fresh().then(() => {
    o.headers = Object.assign({ apikey: KEY }, S.sess ? { Authorization: 'Bearer ' + S.sess.access_token } : {}, o.headers || {});
    return fetch(URL_ + '/rest/v1/' + path, o);
  }).then(r => r.text().then(t => {
    if (!r.ok) { let m = t; try { m = JSON.parse(t).message || t; } catch (e) {} const er = new Error(m); er.status = r.status; throw er; }
    return t ? JSON.parse(t) : null;
  }));
}
const JH = { 'Content-Type': 'application/json', Prefer: 'return=representation' };
const post = (p, b) => sb(p, { method: 'POST', headers: JH, body: JSON.stringify(b) });
const patch = (p, b) => sb(p, { method: 'PATCH', headers: JH, body: JSON.stringify(b) });
const del = p => sb(p, { method: 'DELETE', headers: { Prefer: 'return=representation' } });
const rpc = (n, a) => sb('rpc/' + n, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(a || {}) });
const PF = 'id,display_name,username,uid,bio,role';
async function loadMe() { if (!S.sess) { S.me = null; return; } const r = await sb('profiles?select=' + PF + '&id=eq.' + uid()); S.me = r[0] || null; }
async function profilesOf(ids) { const o = {}; ids = [...new Set(ids)].filter(Boolean); if (ids.length) (await sb('profiles?select=' + PF + '&id=in.(' + ids.join(',') + ')')).forEach(p => { o[p.id] = p; }); return o; }

/* ---------- realtime ---------- */
const TOPIC = 'realtime:bokbok'; let ws = null, hbt = null, rtRef = 1;
function rtSend(topic, event, payload) { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ topic, event, payload, ref: String(rtRef++) })); }
function rtConnect() {
  try {
    ws = new WebSocket(URL_.replace('https://', 'wss://') + '/realtime/v1/websocket?apikey=' + KEY + '&vsn=1.0.0'); const mine = ws;
    ws.onopen = () => {
      rtSend(TOPIC, 'phx_join', { config: { broadcast: { self: false }, presence: { key: '' }, postgres_changes: [{ event: 'INSERT', schema: 'public', table: 'messages' }, { event: 'DELETE', schema: 'public', table: 'messages' }, { event: '*', schema: 'public', table: 'message_reactions' }] }, access_token: S.sess ? S.sess.access_token : KEY });
      clearInterval(hbt); hbt = setInterval(() => rtSend('phoenix', 'heartbeat', {}), 25000);
    };
    ws.onmessage = ev => {
      let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.event === 'phx_reply' && m.topic === TOPIC && m.payload) { S.rtOk = m.payload.status === 'ok'; return; }
      if (m.event === 'postgres_changes' && m.payload && m.payload.data) onRT(m.payload.data);
    };
    ws.onclose = () => { if (ws === mine) { S.rtOk = false; clearInterval(hbt); setTimeout(rtConnect, 5000); } };
  } catch (e) { S.rtOk = false; }
}
function rtReset() { try { if (ws) ws.close(); } catch (e) {} }
function onRT(d) {
  if (d.table === 'message_reactions') { if (C) loadReacts(C); return; }
  if (d.type === 'INSERT' && d.record) {
    const m = d.record;
    if (C && m.room_id === C.room.id) { const fresh1 = addMsgs([m]); if (fresh1 && !isMine(m)) { sfx('recv'); markRead(); } }
    else if (S.sess && m.user_id !== uid()) { sfx('notify'); loadChatsSoon(); }
  } else if (d.type === 'DELETE' && d.old_record && C) dropMsg(d.old_record.id);
}

/* ---------- chat screen ---------- */
const MF = 'id,name,text,created_at,client_id,reply_to,room_id,user_id', EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
const GLOBAL = { id: 1, name: 'Global', type: 'channel', is_global: true };
let C = null;
const isMine = m => (S.sess ? m.user_id === uid() : m.client_id === S.cid);
const isChan = r => r.type === 'channel' || r.type === 'announcement';
const chatTitle = r => r.type === 'direct' ? (r.peer_name || r.name) : r.type === 'saved' ? 'Saved Messages' : isChan(r) ? '# ' + r.name : r.name;
const chatSub = r => r.type === 'direct' ? (r.peer_username ? '@' + r.peer_username : 'Direct chat') : r.type === 'announcement' ? 'Announcements' : r.type === 'saved' ? 'Only you' : r.type === 'group' ? 'Group' : 'Channel';
function canPost(r) { if (!S.sess) return r.id === 1; return r.type === 'announcement' ? isAdmin() : true; }
function hidePop() { $('#pop').hidden = true; }
document.addEventListener('click', e => { const p = $('#pop'); if (!p.hidden && !p.contains(e.target)) hidePop(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { hidePop(); closeSheet(); } });

function openChat(room, opts = {}) {
  closeChat(true); hidePop();
  const c = C = { room, guest: !!opts.guest, msgs: [], by: {}, last: 0, reacts: {}, sig: '', reply: null, enter: {}, ready: false, lastSend: 0, t1: null, t2: null };
  S.chat = room;
  const ov = $('#chat'); ov.textContent = ''; ov.hidden = false;
  c.box = el('div', { id: 'msgs' }); c.rb = el('div', { id: 'replybar', hidden: true });
  const right = c.guest ? el('button', { class: 'btn sm primary', type: 'button', text: 'Sign in', onclick: () => { closeChat(true); showWelcome('in'); } })
    : el('button', { class: 'icon', type: 'button', 'aria-label': 'Chat options', onclick: () => chatMenu(c) }, icon('more'));
  ov.append(el('div', { class: 'chead' },
    c.guest ? null : el('button', { class: 'icon', type: 'button', 'aria-label': 'Back', onclick: () => closeChat() }, icon('back')),
    avatar(chatTitle(room).replace(/^# /, ''), room.peer_id || room.id, 40),
    el('div', { class: 'mid' }, el('div', { class: 't', text: chatTitle(room) }), el('div', { class: 's', text: chatSub(room) })), right), c.box, c.rb);
  if (canPost(room)) {
    const inp = el('input', { class: 'fld', type: 'text', placeholder: 'Message…', maxlength: '1000', autocomplete: 'off', enterkeyhint: 'send', 'aria-label': 'Message' });
    const sendB = el('button', { class: 'send', type: 'submit', disabled: true, 'aria-label': 'Send' }, icon('send', 20));
    sendB.addEventListener('pointerdown', e => e.preventDefault());
    inp.addEventListener('input', () => { sendB.disabled = !inp.value.trim(); });
    ov.append(el('form', { class: 'comp', onsubmit: e => {
      e.preventDefault(); const v = inp.value.trim(); if (!v) return;
      if (Date.now() - c.lastSend < 1200) { toast('Slow down a little'); return; }
      c.lastSend = Date.now(); inp.value = ''; sendB.disabled = true; sendMsg(c, v);
    } }, inp, sendB));
  } else ov.append(el('div', { class: 'ro', text: room.type === 'announcement' ? 'Only admins can post in this channel.' : 'Sign in to post here.' }));
  requestAnimationFrame(() => requestAnimationFrame(() => ov.classList.add('open')));
  sb('messages?select=' + MF + '&room_id=eq.' + room.id + '&order=id.desc&limit=100').then(rows => {
    if (C !== c) return; addMsgs(rows, true); c.ready = true; drawMsgs(c, true); markRead();
  }).catch(() => { if (C === c) c.box.append(el('div', { class: 'empty', text: "Couldn't load messages. Check your connection." })); });
  loadReacts(c); c.t2 = setInterval(() => loadReacts(c), 6000); poll(c);
}
function closeChat(silent) {
  const c = C; if (!c) return;
  clearTimeout(c.t1); clearInterval(c.t2); C = null; S.chat = null;
  const ov = $('#chat'); ov.classList.remove('open'); hidePop();
  setTimeout(() => { if (!C) { ov.hidden = true; ov.textContent = ''; } }, 330);
  if (!silent) loadChats();
}
function addMsgs(rows, initial) {
  const c = C; if (!c) return false; let added = false;
  rows.forEach(r => { if (c.by[r.id] || r.room_id !== c.room.id) return; c.by[r.id] = r; c.msgs.push(r); added = true; if (r.id > c.last) c.last = r.id; if (!initial && c.ready) c.enter[r.id] = 1; });
  if (added) { c.msgs.sort((a, b) => a.id - b.id); if (!initial) drawMsgs(c); }
  return added;
}
function dropMsg(id) { const c = C; if (!c || !c.by[id]) return; delete c.by[id]; c.msgs = c.msgs.filter(x => x.id !== id); drawMsgs(c); }
function drawMsgs(c, force) {
  if (C !== c) return; const b = c.box, near = b.scrollHeight - b.scrollTop - b.clientHeight < 90;
  b.textContent = '';
  if (!c.msgs.length) { b.append(el('div', { class: 'empty', text: c.ready ? 'No messages yet. Say hello.' : '' })); return; }
  const quiet = c.room.type === 'direct' || c.room.type === 'saved'; let prev = null;
  c.msgs.forEach(m => {
    const mine = isMine(m), key = m.user_id || m.client_id || m.name;
    if (!prev || dayLabel(prev.created_at) !== dayLabel(m.created_at)) { b.append(el('div', { class: 'day', text: dayLabel(m.created_at) })); prev = null; }
    const first = !prev || (prev.user_id || prev.client_id || prev.name) !== key || (new Date(m.created_at) - new Date(prev.created_at)) > 300000;
    const q = m.reply_to && c.by[m.reply_to], rs = c.reacts[m.id]; let chips = null;
    if (rs && rs.length) {
      const cnt = {}; rs.forEach(x => { cnt[x.emoji] = (cnt[x.emoji] || 0) + 1; });
      chips = el('div', { class: 'rx' }, Object.keys(cnt).map(emo => el('button', { type: 'button', class: S.sess && rs.some(x => x.emoji === emo && x.user_id === uid()) ? 'me' : '', text: emo + ' ' + cnt[emo], onclick: e => { e.stopPropagation(); react(m.id, emo); } })));
    }
    const bub = el('div', { class: 'msg', onclick: e => { e.stopPropagation(); showPop(c, m); } },
      !mine && first && !quiet ? el('span', { class: 'who', text: m.name }) : null,
      q ? el('div', { class: 'quote' }, el('b', { text: q.name }), q.text.length > 70 ? q.text.slice(0, 70) + '…' : q.text) : null,
      m.text, chips, el('span', { class: 'time', text: fmt(m.created_at) }));
    b.append(el('div', { class: 'mrow ' + (mine ? 'mine' : 'theirs') + (c.enter[m.id] ? ' enter' : '') + (first ? ' gap' : ''), style: '--h:' + hue(key) },
      !mine && !quiet ? (first ? avatar(m.name, key, 30) : el('div', { style: 'width:30px;flex:none' })) : null, bub));
    prev = m;
  });
  c.enter = {}; if (near || force) b.scrollTop = b.scrollHeight;
}
function poll(c) {
  const go = () => {
    if (C !== c) return;
    if (document.hidden) { c.t1 = setTimeout(go, 4000); return; }
    sb('messages?select=' + MF + '&room_id=eq.' + c.room.id + '&order=id.asc&limit=200&id=gt.' + c.last).then(rows => {
      if (C === c && addMsgs(rows) && rows.some(r => !isMine(r))) { sfx('recv'); markRead(); }
    }).catch(() => {}).then(() => { if (C === c) c.t1 = setTimeout(go, S.rtOk ? 20000 : 3500); });
  };
  c.t1 = setTimeout(go, S.rtOk ? 20000 : 3500);
}
function loadReacts(c) {
  return sb('message_reactions?select=message_id,user_id,emoji&room_id=eq.' + c.room.id + '&limit=1000').then(rows => {
    if (C !== c) return; const sig = JSON.stringify(rows); if (sig === c.sig) return; c.sig = sig;
    c.reacts = {}; rows.forEach(x => { (c.reacts[x.message_id] = c.reacts[x.message_id] || []).push(x); }); drawMsgs(c);
  }).catch(() => {});
}
let mrT;
function markRead() { if (!C || !S.sess || C.room.id === 1) return; const id = C.room.id; clearTimeout(mrT); mrT = setTimeout(() => { rpc('mark_read', { rid: id }).then(loadChatsSoon).catch(() => {}); }, 500); }
async function sendMsg(c, v) {
  const body = { name: S.me ? S.me.display_name : (S.guest || 'Guest'), text: v, client_id: S.cid, room_id: c.room.id };
  if (c.reply) body.reply_to = c.reply.id;
  try {
    const rows = await post('messages', body); if (C !== c) return;
    clearReply(c); addMsgs(rows); c.box.scrollTop = c.box.scrollHeight; sfx('send'); buzz(); markRead();
  } catch (e) { toast(/too fast/.test(e.message) ? 'Slow down a little' : /row-level|policy|permission/i.test(e.message) ? "You can't post here." : "Couldn't send. Try again.", true); }
}
function setReply(c, m) {
  c.reply = m; c.rb.textContent = ''; c.rb.hidden = false;
  c.rb.append(el('span', { text: 'Replying to ' + m.name + ': ' + (m.text.length > 50 ? m.text.slice(0, 50) + '…' : m.text) }), el('button', { type: 'button', 'aria-label': 'Cancel reply', text: '×', onclick: () => clearReply(c) }));
  const i = $('#chat .comp .fld'); if (i) i.focus();
}
function clearReply(c) { c.reply = null; c.rb.hidden = true; c.rb.textContent = ''; }
function showPop(c, m) {
  const p = $('#pop'); p.textContent = '';
  EMOJIS.forEach(e => p.append(el('button', { type: 'button', text: e, onclick: () => { hidePop(); react(m.id, e); } })));
  p.append(el('button', { class: 'txt', type: 'button', text: 'Reply', onclick: () => { hidePop(); setReply(c, m); } }));
  if (S.sess && (m.user_id === uid() || (isStaff() && isChan(c.room)))) p.append(el('button', { class: 'txt bad', type: 'button', text: 'Delete', onclick: () => { hidePop(); delMsg(m); } }));
  p.hidden = false;
}
function react(id, emo) {
  const c = C; if (!c) return; if (!S.sess) { toast('Sign in to react'); return; }
  const mine = (c.reacts[id] || []).some(x => x.user_id === uid() && x.emoji === emo);
  (mine ? del('message_reactions?message_id=eq.' + id + '&user_id=eq.' + uid() + '&emoji=eq.' + encodeURIComponent(emo))
        : post('message_reactions', { message_id: id, emoji: emo, room_id: c.room.id })).then(() => loadReacts(c)).catch(() => toast("Couldn't react", true));
}
function delMsg(m) { del('messages?id=eq.' + m.id).then(rows => { if (!rows || !rows.length) throw new Error('no'); dropMsg(m.id); sfx('ok'); }).catch(() => toast("Couldn't delete", true)); }
function chatMenu(c) {
  const r = c.room, info = S.chats.find(x => x.room_id === r.id);
  sheet(chatTitle(r), b => {
    if (info) [['pinned', 'Pin chat', 'Unpin chat'], ['muted', 'Mute chat', 'Unmute chat'], ['archived', 'Archive chat', 'Unarchive chat']].forEach(f => {
      b.append(el('button', { class: 'btn wide', type: 'button', style: 'margin-bottom:8px', text: info[f[0]] ? f[2] : f[1], onclick: () => {
        patch('room_members?room_id=eq.' + r.id + '&user_id=eq.' + uid(), { [f[0]]: !info[f[0]] }).then(() => { info[f[0]] = !info[f[0]]; toast('Done'); closeSheet(); loadChats(); }).catch(() => toast("Couldn't update", true));
      } }));
    });
    if (r.type === 'direct' && r.peer_id) b.append(el('button', { class: 'btn wide bad', type: 'button', text: 'Block ' + (r.peer_name || 'user'), onclick: () => {
      post('blocks', { blocked: r.peer_id }).then(() => { toast('Blocked'); closeSheet(); closeChat(); }).catch(() => toast("Couldn't block", true));
    } }));
    if (!b.children.length) b.append(el('p', { class: 'note', text: 'No options for this chat.' }));
  });
}

/* ---------- chats list ---------- */
async function loadChats() { if (!S.sess) return; try { S.chats = (await rpc('my_chats')) || []; } catch (e) {} updBadges(); if (S.tab === 'chats' && $('#clist')) drawChatList(); }
let lcT; const loadChatsSoon = () => { clearTimeout(lcT); lcT = setTimeout(loadChats, 700); };
function setBadge(tab, n) {
  const b = $('#tabs [data-tab="' + tab + '"]'); if (!b) return; let x = b.querySelector('.badge');
  if (!n) { if (x) x.remove(); return; } if (!x) { x = el('span', { class: 'badge' }); b.append(x); } x.textContent = n > 99 ? '99+' : n;
}
function updBadges() { setBadge('chats', S.chats.filter(c => !c.archived && !c.muted).reduce((a, c) => a + Number(c.unread || 0), 0)); setBadge('people', S.reqCount || 0); setBadge('admin', S.pendCount || 0); }
const top = (title, ...actions) => el('div', { class: 'top' }, el('h1', { text: title }), actions);
function quick(title, sub, ic, fn, i) {
  return el('button', { class: 'item', type: 'button', style: '--i:' + i, onclick: fn }, ic ? el('div', { class: 'av', style: '--h:' + hue(title) + ';--s:44px' }, icon(ic, 20)) : avatar(title, title),
    el('div', { class: 'mid' }, el('div', { class: 't', text: title }), el('div', { class: 's', text: sub })));
}
function chatRow(c, i) {
  const room = { id: c.room_id, type: c.type, name: c.name, peer_id: c.peer_id, peer_name: c.peer_name, peer_username: c.peer_username };
  return el('button', { class: 'item', type: 'button', style: '--i:' + i, onclick: () => openChat(room) },
    avatar(c.type === 'direct' ? c.peer_name : c.name, c.peer_id || c.room_id),
    el('div', { class: 'mid' }, el('div', { class: 't' }, chatTitle(room), c.pinned ? '📌' : null, c.muted ? '🔕' : null),
      el('div', { class: 's', text: c.last_text ? ((c.type !== 'direct' && c.last_sender ? c.last_sender + ': ' : '') + c.last_text) : 'No messages yet' })),
    el('div', { class: 'meta' }, c.last_at ? fmt(c.last_at) : null, Number(c.unread) > 0 ? el('span', { class: 'unread', text: c.unread }) : null));
}
function drawChatList() {
  const l = $('#clist'); if (!l) return; l.textContent = ''; let i = 0; const f = S.filter;
  if (f === 'all') {
    l.append(quick('Global', 'Community chat', null, () => openChat(GLOBAL), i++));
    l.append(quick('Saved Messages', 'Your private notes', 'bookmark', () => rpc('ensure_saved').then(id => openChat({ id, type: 'saved', name: 'Saved Messages' })).catch(() => toast("Couldn't open", true)), i++));
  }
  const rows = S.chats.filter(c => c.type !== 'saved' && (f === 'archived' ? c.archived : !c.archived && (f !== 'unread' || Number(c.unread) > 0)));
  rows.forEach(c => l.append(chatRow(c, i++)));
  if (!rows.length) l.append(el('div', { class: 'empty', text: f === 'all' ? 'No conversations yet. Add someone in People to start one.' : f === 'unread' ? 'Nothing unread.' : 'No archived chats.' }));
}
function viewChats(scr) {
  scr.append(top('Chats'), el('div', { class: 'chips' }, [['all', 'All'], ['unread', 'Unread'], ['archived', 'Archived']].map(f => el('button', { class: 'chip' + (S.filter === f[0] ? ' on' : ''), type: 'button', text: f[1], onclick: () => { S.filter = f[0]; go('chats'); } }))), el('div', { class: 'list', id: 'clist' }));
  drawChatList(); loadChats();
}

/* ---------- welcome / auth ---------- */
function showWelcome(mode) {
  mode = mode || 'in'; closeChat(true);
  const app = $('#app'); app.textContent = '';
  const msg = el('p', { class: 'note' });
  const email = el('input', { class: 'fld', type: 'email', placeholder: 'Email', autocomplete: 'email' });
  const pw = el('input', { class: 'fld', type: 'password', placeholder: 'Password (6+ characters)', autocomplete: mode === 'up' ? 'new-password' : 'current-password' });
  const dn = el('input', { class: 'fld', type: 'text', placeholder: 'Display name', maxlength: '24' });
  const un = el('input', { class: 'fld', type: 'text', placeholder: 'Username (optional)', maxlength: '20', autocapitalize: 'none' });
  const goB = el('button', { class: 'btn primary wide', type: 'button', text: mode === 'up' ? 'Create account' : 'Sign in' });
  goB.onclick = async () => {
    const e = email.value.trim(), p = pw.value, d = dn.value.trim(), u = un.value.trim().replace(/^@/, '').toLowerCase();
    if (!e || p.length < 6 || (mode === 'up' && !d)) { msg.className = 'note err'; msg.textContent = 'Fill every field. Password needs 6+ characters.'; return; }
    goB.disabled = true; msg.className = 'note'; msg.textContent = 'Please wait…';
    try {
      const j = await auth(mode === 'up' ? 'signup' : 'token?grant_type=password', { email: e, password: p });
      if (!j.access_token) throw new Error('Check your email to confirm your account, then sign in.');
      setSess(j);
      if (mode === 'up') {
        await post('profiles', { id: uid(), display_name: d });
        if (u) { try { await patch('profiles?id=eq.' + uid(), { username: u }); } catch (x) { setTimeout(() => toast('That username is not available. Change it in Me.'), 700); } }
      }
      await loadMe(); if (!S.me) throw new Error('Profile missing. Try signing in again.');
      rtReset(); sfx('ok'); showApp();
    } catch (err) { goB.disabled = false; msg.className = 'note err'; msg.textContent = err.message; if (!S.me) { S.sess = null; ls.set('session', null); } }
  };
  const gname = el('input', { class: 'fld', type: 'text', placeholder: 'Guest name', maxlength: '24', value: S.guest || '' });
  app.append(el('div', { class: 'welcome' },
    el('div', { class: 'logo' }, 'Bok', el('span', { text: 'Bok' })), el('p', { class: 'tag', text: 'Chat with your people.' }),
    el('div', { class: 'card' }, email, pw, mode === 'up' ? dn : null, mode === 'up' ? un : null, goB, msg,
      el('button', { class: 'btn wide', type: 'button', style: 'margin-top:6px', text: mode === 'up' ? 'I already have an account' : 'Create a new account', onclick: () => showWelcome(mode === 'up' ? 'in' : 'up') })),
    el('div', { class: 'card' }, el('p', { class: 'note', style: 'margin-top:0', text: 'Just looking? Join the Global chat as a guest. Direct chats and private channels need an account.' }), gname,
      el('button', { class: 'btn wide', type: 'button', text: 'Continue as guest', onclick: () => { const n = gname.value.trim(); if (!n) { gname.focus(); return; } S.guest = n; ls.set('guest', n); showGuest(); } }))));
}
function showGuest() { $('#app').textContent = ''; openChat(GLOBAL, { guest: true }); }

/* ---------- app shell ---------- */
function go(tab) {
  if (tab) S.tab = tab; if (S.tab === 'admin' && !isAdmin()) S.tab = 'chats'; ls.set('tab', S.tab);
  const scr = $('#screen'); if (!scr) return;
  scr.textContent = ''; scr.scrollTop = 0; scr.classList.remove('view-in'); void scr.offsetWidth; scr.classList.add('view-in');
  [...$('#tabs').children].forEach(b => b.classList.toggle('on', b.dataset.tab === S.tab));
  ({ chats: viewChats, people: viewPeople, channels: viewChannels, me: viewMe, admin: viewAdmin }[S.tab] || viewChats)(scr);
}
function showApp() {
  const app = $('#app'); app.textContent = '';
  const tabs = [['chats', 'Chats', 'chats'], ['people', 'People', 'people'], ['channels', 'Channels', 'channels'], ['me', 'Me', 'me']];
  if (isAdmin()) tabs.push(['admin', 'Admin', 'shield']);
  app.append(el('main', { id: 'screen' }), el('nav', { id: 'tabs' }, tabs.map(t => el('button', { type: 'button', 'data-tab': t[0], onclick: () => go(t[0]) }, icon(t[2], 22), t[1]))));
  go(); loadChats(); refreshCounts();
}
async function refreshCounts() {
  if (!S.sess) return;
  try { S.reqCount = (await sb('contacts?select=id&addressee=eq.' + uid() + '&status=eq.pending')).length; } catch (e) {}
  if (isAdmin()) { try { S.pendCount = (await sb('room_members?select=user_id&status=eq.pending')).length; } catch (e) {} }
  updBadges();
}

/* ---------- people ---------- */
async function loadPeople() {
  const [cts, bls] = await Promise.all([sb('contacts?select=id,requester,addressee,status,created_at&order=created_at.desc'), sb('blocks?select=blocked,created_at')]);
  const ids = []; cts.forEach(c => ids.push(c.requester, c.addressee)); bls.forEach(b => ids.push(b.blocked));
  return { cts, bls, prof: await profilesOf(ids.filter(i => i !== uid())) };
}
function prow(p, i, ...actions) {
  return el('div', { class: 'item', style: '--i:' + i }, avatar(p.display_name, p.id), el('div', { class: 'mid' }, el('div', { class: 't', text: p.display_name }), el('div', { class: 's', text: '@' + p.username + ' · ' + p.uid })), el('div', { class: 'seg' }, actions));
}
async function openDM(p) {
  try { const id = await rpc('create_direct', { other: p.id }); openChat({ id, type: 'direct', name: p.display_name, peer_id: p.id, peer_name: p.display_name, peer_username: p.username }); }
  catch (e) { toast(/blocked/.test(e.message) ? "You can't message this person." : /not a contact/.test(e.message) ? 'Add them as a contact first.' : "Couldn't open chat", true); }
}
async function viewPeople(scr) {
  const me = S.me; scr.append(top('People'));
  scr.append(el('div', { class: 'card' }, el('div', { class: 'row', style: 'margin:0' }, el('div', {}, el('div', { style: 'font-weight:700', text: 'Your ID' }), el('div', { class: 'note', style: 'margin:0', text: me.uid + ' · @' + me.username })),
    el('div', { class: 'seg' }, el('button', { type: 'button', text: 'Copy ID', onclick: () => copy(me.uid) }), el('button', { type: 'button', text: 'Share link', onclick: () => copy(location.origin + location.pathname + '?add=' + me.uid) })))));
  const sInp = el('input', { class: 'fld', type: 'search', placeholder: 'Find by ID (BB-…) or @username', autocapitalize: 'none', style: 'margin:0;flex:1' });
  const res = el('div', { class: 'list', style: 'margin:10px 0' }); let data = null;
  const search = async () => {
    const q = sInp.value.trim().replace(/^@/, ''); res.textContent = ''; if (!q) return;
    try {
      const rows = await sb('profiles?select=' + PF + '&' + (/^bb-/i.test(q) ? 'uid=eq.' + q.toUpperCase() : 'username=eq.' + q.toLowerCase()) + '&limit=1');
      if (!rows.length) { res.append(el('p', { class: 'note', text: 'No one found with that ID or username.' })); return; }
      const p = rows[0], rel = data && data.cts.find(c => c.requester === p.id || c.addressee === p.id);
      if (p.id === me.id) { res.append(el('p', { class: 'note', text: "That's you." })); return; }
      res.append(prow(p, 0, rel ? el('button', { type: 'button', disabled: true, text: rel.status === 'accepted' ? 'Contact' : 'Pending' })
        : el('button', { class: 'on', type: 'button', text: 'Add', onclick: () => post('contacts', { addressee: p.id }).then(() => { sfx('ok'); toast('Request sent'); go('people'); }).catch(e => toast(/policy|row-level/i.test(e.message) ? "Can't add this person." : "Couldn't send request", true)) })));
    } catch (e) { res.append(el('p', { class: 'note err', text: "Search failed. Try again." })); }
  };
  scr.append(el('form', { style: 'display:flex;gap:8px', onsubmit: e => { e.preventDefault(); search(); } }, sInp, el('button', { class: 'btn primary', type: 'submit', text: 'Find' })), res);
  const body = el('div', {}, el('div', { class: 'empty', text: 'Loading…' })); scr.append(body);
  try {
    data = await loadPeople(); body.textContent = '';
    const { cts, bls, prof } = data, other = c => prof[c.requester === me.id ? c.addressee : c.requester];
    const inc = cts.filter(c => c.status === 'pending' && c.addressee === me.id && other(c)), out = cts.filter(c => c.status === 'pending' && c.requester === me.id && other(c)), acc = cts.filter(c => c.status === 'accepted' && other(c));
    S.reqCount = inc.length; updBadges();
    const sec = (t, rows, mk) => { if (!rows.length) return; body.append(el('h2', { class: 'sec', text: t })); const l = el('div', { class: 'list' }); rows.forEach((r, i) => l.append(mk(r, i))); body.append(l); };
    sec('Requests', inc, (c, i) => prow(other(c), i,
      el('button', { class: 'on', type: 'button', text: 'Accept', onclick: () => patch('contacts?id=eq.' + c.id, { status: 'accepted' }).then(() => { sfx('ok'); go('people'); }).catch(() => toast("Couldn't accept", true)) }),
      el('button', { type: 'button', text: 'Decline', onclick: () => del('contacts?id=eq.' + c.id).then(() => go('people')).catch(() => toast("Couldn't decline", true)) })));
    sec('Sent', out, (c, i) => prow(other(c), i, el('button', { type: 'button', text: 'Cancel', onclick: () => del('contacts?id=eq.' + c.id).then(() => go('people')).catch(() => toast("Couldn't cancel", true)) })));
    sec('Contacts', acc, (c, i) => { const p = other(c); return prow(p, i,
      el('button', { class: 'on', type: 'button', text: 'Message', onclick: () => openDM(p) }),
      el('button', { type: 'button', text: 'More', onclick: () => sheet(p.display_name, b => {
        b.append(el('button', { class: 'btn wide', type: 'button', style: 'margin-bottom:8px', text: 'Remove contact', onclick: () => del('contacts?id=eq.' + c.id).then(() => { closeSheet(); go('people'); }).catch(() => toast("Couldn't remove", true)) }),
          el('button', { class: 'btn wide bad', type: 'button', text: 'Block ' + p.display_name, onclick: () => post('blocks', { blocked: p.id }).then(() => { closeSheet(); toast('Blocked'); go('people'); }).catch(() => toast("Couldn't block", true)) }));
      }) })); });
    sec('Blocked', bls.filter(b => prof[b.blocked]), (b, i) => prow(prof[b.blocked], i, el('button', { type: 'button', text: 'Unblock', onclick: () => del('blocks?blocked=eq.' + b.blocked).then(() => { toast('Unblocked'); go('people'); }).catch(() => toast("Couldn't unblock", true)) })));
    if (!inc.length && !out.length && !acc.length) body.append(el('div', { class: 'empty', text: 'No contacts yet. Find someone by their ID or username above.' }));
  } catch (e) { body.textContent = ''; body.append(el('div', { class: 'empty', text: "Couldn't load. Check your connection." })); }
  if (S.pendingAdd) { sInp.value = S.pendingAdd; S.pendingAdd = ''; search(); }
}

/* ---------- channels ---------- */
function requestAccess(r) {
  sheet('Join # ' + r.name, b => {
    const ta = el('textarea', { class: 'fld', rows: '3', maxlength: '500', placeholder: 'Your answer' }), msg = el('p', { class: 'note' });
    const go1 = el('button', { class: 'btn primary wide', type: 'button', text: 'Send request', onclick: () => {
      if (r.ask_info && !ta.value.trim()) { msg.className = 'note err'; msg.textContent = 'Please answer the question.'; return; }
      go1.disabled = true; post('room_members', { room_id: r.id, info: ta.value.trim() || null }).then(() => { sfx('ok'); closeSheet(); toast('Request sent'); go('channels'); }).catch(e => { go1.disabled = false; msg.className = 'note err'; msg.textContent = "Couldn't send: " + e.message; });
    } });
    b.append(r.ask_info ? el('p', { text: r.ask_info }) : null, ta, go1, msg, el('p', { class: 'note', text: 'Only admins can see your answer.' }));
  });
}
function newChannel() {
  sheet('New channel', b => {
    let type = 'channel'; const n = el('input', { class: 'fld', placeholder: 'Channel name', maxlength: '40' }), q = el('input', { class: 'fld', placeholder: 'Question for people who ask to join (optional)', maxlength: '200' }), msg = el('p', { class: 'note' });
    const g = el('div', { class: 'seg', style: 'margin-bottom:10px' }); [['channel', 'Everyone can post'], ['announcement', 'Announcements (admins post)']].forEach(o => { const bt = el('button', { type: 'button', text: o[1], class: type === o[0] ? 'on' : '', onclick: () => { type = o[0]; [...g.children].forEach(x => x.classList.toggle('on', x === bt)); } }); g.append(bt); });
    const go1 = el('button', { class: 'btn primary wide', type: 'button', text: 'Create channel', onclick: () => {
      if (!n.value.trim()) { msg.className = 'note err'; msg.textContent = 'Give it a name.'; return; }
      go1.disabled = true; post('rooms', { name: n.value.trim(), ask_info: q.value.trim() || null, type }).then(() => { sfx('ok'); closeSheet(); toast('Channel created'); go(S.tab); }).catch(e => { go1.disabled = false; msg.className = 'note err'; msg.textContent = "Couldn't create: " + e.message; });
    } });
    b.append(n, q, g, go1, msg);
  });
}
async function viewChannels(scr) {
  scr.append(top('Channels', isAdmin() ? el('button', { class: 'btn sm primary', type: 'button', text: 'New', onclick: newChannel }) : null));
  const list = el('div', { class: 'list' }, el('div', { class: 'empty', text: 'Loading…' })); scr.append(list);
  try {
    const [rooms, mem] = await Promise.all([sb('rooms?select=id,name,type,is_global,ask_info&type=in.(channel,announcement)&order=id.asc'), sb('room_members?select=room_id,status&user_id=eq.' + uid())]);
    const st = {}; mem.forEach(m => { st[m.room_id] = m.status; }); list.textContent = '';
    rooms.forEach((r, i) => {
      const can = r.is_global || isAdmin() || st[r.id] === 'approved';
      list.append(el('button', { class: 'item', type: 'button', style: '--i:' + i, onclick: () => { if (can) openChat(r); else if (st[r.id] === 'pending') toast('Waiting for approval'); else if (st[r.id] === 'rejected') toast('Your request was not approved', true); else requestAccess(r); } },
        avatar(r.name, r.id), el('div', { class: 'mid' }, el('div', { class: 't', text: '# ' + r.name }),
          el('div', { class: 's', text: r.type === 'announcement' ? 'Announcements · admins post' : can ? 'Open' : st[r.id] === 'pending' ? 'Waiting for approval' : st[r.id] === 'rejected' ? 'Not approved' : 'Request access' })),
        can ? null : el('div', { class: 'meta', text: st[r.id] === 'pending' ? '⏳' : '🔒' })));
    });
  } catch (e) { list.textContent = ''; list.append(el('div', { class: 'empty', text: "Couldn't load channels." })); }
}

/* ---------- me ---------- */
function editProfile() {
  const m = S.me;
  sheet('Edit profile', b => {
    const dn = el('input', { class: 'fld', value: m.display_name, maxlength: '24', placeholder: 'Display name' }), un = el('input', { class: 'fld', value: m.username, maxlength: '20', placeholder: 'Username', autocapitalize: 'none' }), bio = el('textarea', { class: 'fld', rows: '2', maxlength: '160', placeholder: 'Bio (optional)' }), msg = el('p', { class: 'note' });
    bio.value = m.bio || '';
    const save = el('button', { class: 'btn primary wide', type: 'button', text: 'Save', onclick: () => {
      const d = dn.value.trim(), u = un.value.trim().replace(/^@/, '').toLowerCase(); if (!d || !/^[a-z0-9_]{3,20}$/.test(u)) { msg.className = 'note err'; msg.textContent = 'Name is required. Username: 3-20 letters, numbers or _.'; return; }
      save.disabled = true; patch('profiles?id=eq.' + m.id, { display_name: d, username: u, bio: bio.value.trim() || null }).then(r => { S.me = Object.assign(m, r[0] || {}); sfx('ok'); closeSheet(); toast('Saved'); go('me'); })
        .catch(e => { save.disabled = false; msg.className = 'note err'; msg.textContent = /duplicate|unique|409/i.test(e.message) || e.status === 409 ? 'That username is already taken.' : "Couldn't save. Try again."; });
    } });
    b.append(dn, un, bio, save, msg, el('p', { class: 'note', text: 'Your ID ' + m.uid + ' is permanent and cannot be changed.' }));
  });
}
function viewMe(scr) {
  const m = S.me; scr.append(top('Me'));
  scr.append(el('div', { class: 'card', style: 'display:flex;gap:14px;align-items:center' }, avatar(m.display_name, m.id, 64),
    el('div', { style: 'flex:1;min-width:0' }, el('div', { style: 'font-weight:700;font-size:1.15rem', text: m.display_name }), el('div', { class: 'note', style: 'margin:0', text: '@' + m.username + ' · ' + m.uid + (m.role !== 'member' ? ' · ' + m.role : '') }), m.bio ? el('div', { class: 'note', text: m.bio }) : null),
    el('button', { class: 'btn sm', type: 'button', text: 'Edit', onclick: editProfile })));
  const grid = el('div', { class: 'themes' });
  [['system', 'System', '#f6f1e7', '#1e1610']].concat(Object.keys(THEMES).map(k => [k, THEMES[k][0], THEMES[k][1], THEMES[k][2]])).forEach(t => {
    const sw = el('i', { class: 'sw' }); sw.style.background = t[0] === 'system' ? 'linear-gradient(135deg,' + t[2] + ' 50%,' + t[3] + ' 50%)' : t[2]; sw.style.setProperty('--c', t[0] === 'system' ? '#9a5a2c' : t[3]);
    const b = el('button', { type: 'button', class: S.cfg.theme === t[0] ? 'on' : '', onclick: () => { S.cfg.theme = t[0]; saveCfg(); applyCfg(); [...grid.children].forEach(x => x.classList.toggle('on', x === b)); } }, sw, t[1]); grid.append(b);
  });
  const OO = [['on', 'On'], ['off', 'Off']];
  scr.append(el('h2', { class: 'sec', text: 'Appearance' }), el('div', { class: 'card' }, grid, el('div', { style: 'height:12px' }), seg('Text size', 'size', [['s', 'Small'], ['m', 'Medium'], ['l', 'Large']])),
    el('h2', { class: 'sec', text: 'Sound and feedback' }), el('div', { class: 'card' }, seg('Sound effects', 'sound', OO), seg('Volume', 'volume', [['low', 'Low'], ['mid', 'Medium'], ['high', 'High']]), seg('Vibrate on send', 'vibrate', OO), seg('Animations', 'motion', OO)),
    el('h2', { class: 'sec', text: 'Privacy and safety' }), el('div', { class: 'card' },
      el('p', { class: 'note', style: 'margin-top:0', text: 'Blocked people are managed in People. A blocked person cannot message you or send contact requests.' }),
      el('p', { class: 'note', text: 'Chats are not end-to-end encrypted. The person who runs this server can technically read stored messages, including direct chats.' })),
    el('h2', { class: 'sec', text: 'Account' }), el('div', { class: 'card' }, el('p', { class: 'note', style: 'margin-top:0', text: S.sess.email }),
      el('button', { class: 'btn wide bad', type: 'button', text: 'Sign out', onclick: () => { S.sess = null; S.me = null; S.chats = []; ls.set('session', null); rtReset(); closeChat(true); showWelcome('in'); } })));
}

/* ---------- admin ---------- */
async function viewAdmin(scr) {
  scr.append(top('Admin', el('button', { class: 'btn sm primary', type: 'button', text: 'New channel', onclick: newChannel })), el('h2', { class: 'sec', text: 'Join requests' }));
  const rq = el('div', { class: 'list' }, el('div', { class: 'empty', text: 'Loading…' })), pl = el('div', { class: 'list' });
  scr.append(rq, el('h2', { class: 'sec', text: 'Everyone' }), pl);
  try {
    const rows = await sb('room_members?select=room_id,user_id,info,created_at&status=eq.pending&order=created_at.asc');
    const rooms = await sb('rooms?select=id,name&type=in.(channel,announcement)'), rn = {}; rooms.forEach(r => { rn[r.id] = r.name; });
    const pr = await profilesOf(rows.map(r => r.user_id)); S.pendCount = rows.length; updBadges(); rq.textContent = '';
    if (!rows.length) rq.append(el('div', { class: 'empty', text: 'No pending requests.' }));
    rows.forEach(x => {
      const card = el('div', { class: 'card', style: 'margin:0' }), cm = el('p', { class: 'note' });
      const decide = (status, btn) => { btn.disabled = true; patch('room_members?room_id=eq.' + x.room_id + '&user_id=eq.' + x.user_id, { status }).then(() => { sfx('ok'); card.remove(); S.pendCount = Math.max(0, (S.pendCount || 1) - 1); updBadges(); }).catch(e => { btn.disabled = false; cm.className = 'note err'; cm.textContent = 'Failed: ' + e.message; }); };
      const ap = el('button', { class: 'btn primary sm', type: 'button', text: 'Approve', onclick: () => decide('approved', ap) }), rj = el('button', { class: 'btn sm', type: 'button', text: 'Reject', onclick: () => decide('rejected', rj) });
      card.append(el('div', { style: 'font-weight:700', text: (pr[x.user_id] ? pr[x.user_id].display_name : 'Unknown') + ' → # ' + (rn[x.room_id] || x.room_id) }), x.info ? el('p', { class: 'note', text: x.info }) : null, el('div', { class: 'seg' }, ap, rj), cm);
      rq.append(card);
    });
  } catch (e) { rq.textContent = ''; rq.append(el('div', { class: 'empty', text: "Couldn't load requests." })); }
  try { (await sb('profiles?select=' + PF + '&order=created_at.asc')).forEach((p, i) => pl.append(el('div', { class: 'item', style: '--i:' + i }, avatar(p.display_name, p.id), el('div', { class: 'mid' }, el('div', { class: 't', text: p.display_name }), el('div', { class: 's', text: '@' + p.username + ' · ' + p.uid })), p.role !== 'member' ? el('div', { class: 'meta', text: p.role }) : null))); } catch (e) {}
}

/* ---------- boot ---------- */
(async function boot() {
  applyCfg();
  const add = new URLSearchParams(location.search).get('add'); if (add) { S.pendingAdd = add; try { history.replaceState(null, '', location.pathname); } catch (e) {} }
  if (S.sess) { try { await loadMe(); } catch (e) {} }
  if (S.sess && S.me) { if (S.pendingAdd) S.tab = 'people'; showApp(); } else if (S.guest) showGuest(); else showWelcome('in');
  rtConnect();
  setInterval(() => { if (!document.hidden && S.me) { refreshCounts(); loadChats(); } }, 60000);
})();
})();
