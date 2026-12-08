import '@fontsource/noto-sans-bengali/400.css';
import '@fontsource/noto-sans-bengali/700.css';
import './style.css';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://ealbrkdpskmpghrtyasw.supabase.co';
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_7JzlmYTc2SSqS6oBsLGuOg_WvVT3r4A';
const SESSION_KEY = 'bondhughor_session_v1';
const THEME_KEY = 'bondhughor_theme_v1';
const $ = (id) => document.getElementById(id);

const state = {
  session: null,
  profile: null,
  feeds: [],
  feed: null,
  posts: [],
  profiles: {},
  request: null,
  adminRequests: [],
  requestProfiles: {},
  grantFeedId: null,
  grantRows: [],
  grantProfiles: {},
  memberResults: [],
  activeView: 'feed',
  searchQuery: '',
  chatRooms: [],
  chatMembers: [],
  currentRoomId: null,
  messages: [],
  messageProfiles: {},
  memberDirectory: [],
  events: [],
  eventRsvps: [],
  notifications: [],
  editingProfile: false,
  loading: false,
};

let authMode = 'login';
let toastTimer;
let searchTimer;
let searchSequence = 0;
let chatPollTimer;
let notificationPollTimer;
let installPrompt = null;

function text(value) {
  return String(value ?? '');
}

function escapeHtml(value) {
  return text(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

const iconNames = new Set(['home', 'search', 'moon', 'sun', 'bell', 'message', 'calendar', 'refresh', 'map-pin', 'heart', 'comment']);
function iconSvg(name) {
  if (!iconNames.has(name)) return '';
  return `<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#icon-${name}"></use></svg>`;
}

function feedLabel(feed) {
  if (feed?.slug === 'global') return 'বিশ্বজনীন';
  return feed?.name || '';
}

function initials(name) {
  return [...text(name).trim()][0]?.toUpperCase() || 'B';
}

function applyTheme(theme, persist = false) {
  const nextTheme = theme === 'night' ? 'night' : 'sepia';
  document.documentElement.dataset.theme = nextTheme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', nextTheme === 'night' ? '#1b1b1a' : '#6f5a3a');
  const button = $('themeToggle');
  if (button) {
    button.innerHTML = iconSvg(nextTheme === 'night' ? 'sun' : 'moon');
    button.setAttribute('aria-label', nextTheme === 'night' ? 'সেপিয়া থিম চালু করুন' : 'রাতের থিম চালু করুন');
    button.setAttribute('aria-pressed', String(nextTheme === 'night'));
    button.title = nextTheme === 'night' ? 'সেপিয়া থিম' : 'রাতের থিম';
  }
  if (persist) {
    try { localStorage.setItem(THEME_KEY, nextTheme); } catch { /* theme still works for this page */ }
  }
}

function toggleTheme() {
  applyTheme(document.documentElement.dataset.theme === 'night' ? 'sepia' : 'night', true);
}

function formatDate(value) {
  try {
    return new Intl.DateTimeFormat('bn-BD', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
  } catch {
    return '';
  }
}

function toast(message) {
  const node = $('toast');
  node.textContent = message;
  node.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { node.hidden = true; }, 3600);
}

function setAuthMessage(message, error = false) {
  const node = $('authMessage');
  node.textContent = message;
  node.style.color = error ? '#a34839' : '';
}

function saveSession(payload) {
  if (!payload?.access_token || !payload?.refresh_token) return false;
  const expiresAt = payload.expires_at
    ? Number(payload.expires_at) * 1000
    : Date.now() + Number(payload.expires_in || 3600) * 1000;
  state.session = {
    access_token: payload.access_token,
    refresh_token: payload.refresh_token,
    expires_at: expiresAt,
    user: payload.user || state.session?.user || null,
  };
  localStorage.setItem(SESSION_KEY, JSON.stringify(state.session));
  return true;
}

function clearSession() {
  state.session = null;
  state.profile = null;
  state.request = null;
  state.adminRequests = [];
  state.requestProfiles = {};
  state.grantRows = [];
  state.grantProfiles = {};
  state.chatRooms = [];
  state.chatMembers = [];
  state.currentRoomId = null;
  state.messages = [];
  state.messageProfiles = {};
  state.memberDirectory = [];
  state.events = [];
  state.eventRsvps = [];
  state.notifications = [];
  state.activeView = 'feed';
  writeViewRoute('feed', true);
  clearInterval(chatPollTimer);
  clearInterval(notificationPollTimer);
  try { localStorage.removeItem(SESSION_KEY); } catch { /* keep sign-out working if storage is blocked */ }
}

async function readResponse(response) {
  const raw = await response.text();
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = raw; }
  if (!response.ok) {
    const message = data?.message || data?.msg || data?.error_description || data?.hint || data?.details || `Request failed (${response.status})`;
    throw new Error(message);
  }
  return data;
}

async function authRequest(path, body = {}, { method = 'POST', accessToken = null } = {}) {
  const headers = { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  const response = await fetch(`${SUPABASE_URL}/auth/v1/${path}`, { method, headers, body: JSON.stringify(body) });
  return readResponse(response);
}

async function refreshSession() {
  if (!state.session?.refresh_token) return false;
  try {
    const next = await authRequest('token?grant_type=refresh_token', { refresh_token: state.session.refresh_token });
    return saveSession(next);
  } catch {
    clearSession();
    return false;
  }
}

async function ensureFreshSession() {
  if (state.session && state.session.expires_at < Date.now() + 60_000) await refreshSession();
}

async function api(path, { method = 'GET', params = {}, body, prefer } = {}) {
  await ensureFreshSession();
  const url = new URL(`${SUPABASE_URL}/rest/v1/${path}`);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
  }
  const headers = { apikey: SUPABASE_KEY };
  if (state.session?.access_token) headers.Authorization = `Bearer ${state.session.access_token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (prefer) headers.Prefer = prefer;
  const response = await fetch(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return readResponse(response);
}

async function recoverAuthRedirect() {
  if (!location.hash) return;
  const params = new URLSearchParams(location.hash.slice(1));
  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  const authError = params.get('error_description') || params.get('error');
  if (authError) {
    history.replaceState({}, '', location.pathname + location.search);
    toast(authError.replaceAll('+', ' '));
    return;
  }
  if (!accessToken || !refreshToken) return;
  try {
    const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${accessToken}` },
    });
    const user = await readResponse(response);
    saveSession({ access_token: accessToken, refresh_token: refreshToken, expires_in: params.get('expires_in') || 3600, user });
    const authType = params.get('type');
    history.replaceState({}, '', location.pathname + location.search);
    if (authType === 'recovery') {
      openAuth('reset');
      setAuthMessage('নতুন পাসওয়ার্ড সেট করো, যেন আবার নিরাপদে লগইন করতে পারো।');
    } else {
      toast('ইমেইল যাচাই সম্পন্ন—স্বাগতম!');
    }
  } catch (error) {
    history.replaceState({}, '', location.pathname + location.search);
    toast(error.message);
  }
}

async function restoreSession() {
  await recoverAuthRedirect();
  try {
    const saved = localStorage.getItem(SESSION_KEY);
    if (!saved) return;
    state.session = JSON.parse(saved);
    if (!state.session?.access_token || state.session.expires_at < Date.now() + 60_000) await refreshSession();
  } catch {
    clearSession();
  }
}

function hasFullAccess() {
  return Boolean(state.session?.user && (state.profile?.role === 'admin' || state.profile?.membership_status === 'approved'));
}

async function loadProfile() {
  state.profile = null;
  if (!state.session?.user?.id) return;
  const rows = await api('profiles', {
    params: { select: 'id,display_name,avatar_url,role,membership_status', id: `eq.${state.session.user.id}`, limit: 1 },
  });
  state.profile = rows?.[0] || null;
}

async function loadFeeds() {
  const rows = await api('feeds', {
    params: { select: 'id,name,slug,description,visibility,is_active', is_active: 'eq.true', order: 'created_at.asc' },
  });
  state.feeds = rows || [];
  if (!state.feed || !state.feeds.some((feed) => feed.id === state.feed.id)) {
    state.feed = state.feeds.find((feed) => feed.slug === 'global') || state.feeds[0] || null;
  }
}

async function loadAccessRequest() {
  state.request = null;
  if (!state.session?.user?.id) return;
  const rows = await api('access_requests', {
    params: { select: 'id,status,message,created_at', user_id: `eq.${state.session.user.id}`, order: 'created_at.desc', limit: 1 },
  });
  state.request = rows?.[0] || null;
}

async function loadAdminData() {
  state.adminRequests = [];
  state.requestProfiles = {};
  if (state.profile?.role !== 'admin') return;
  state.adminRequests = await api('access_requests', {
    params: { select: 'id,user_id,message,created_at', status: 'eq.pending', order: 'created_at.asc', limit: 100 },
  }) || [];
  const userIds = [...new Set(state.adminRequests.map((request) => request.user_id))];
  if (userIds.length) {
    const profiles = await api('profiles', {
      params: { select: 'id,display_name,membership_status', id: `in.(${userIds.join(',')})` },
    });
    state.requestProfiles = Object.fromEntries((profiles || []).map((profile) => [profile.id, profile]));
  }
}

async function loadFeedGrants() {
  if (state.profile?.role !== 'admin' || !state.grantFeedId) {
    state.grantRows = [];
    state.grantProfiles = {};
    renderGrantList();
    return;
  }
  const rows = await api('feed_memberships', {
    params: { select: 'feed_id,user_id,created_at', feed_id: `eq.${state.grantFeedId}`, order: 'created_at.asc' },
  });
  state.grantRows = rows || [];
  const userIds = [...new Set(state.grantRows.map((row) => row.user_id))];
  state.grantProfiles = {};
  if (userIds.length) {
    const profiles = await api('profiles', {
      params: { select: 'id,display_name,membership_status', id: `in.(${userIds.join(',')})` },
    });
    state.grantProfiles = Object.fromEntries((profiles || []).map((profile) => [profile.id, profile]));
  }
  renderGrantList();
}

async function loadPosts() {
  if (!state.feed) {
    state.posts = [];
    renderPosts();
    return;
  }
  const posts = await api('posts', {
    params: {
      select: 'id,feed_id,author_id,body,created_at,updated_at',
      feed_id: `eq.${state.feed.id}`,
      order: 'created_at.desc',
      limit: 40,
    },
  });
  const postIds = (posts || []).map((post) => post.id);
  if (!postIds.length) {
    state.posts = [];
    state.profiles = {};
    renderPosts();
    return;
  }
  const idFilter = `in.(${postIds.join(',')})`;
  const [comments, reactions] = await Promise.all([
    api('comments', { params: { select: 'id,post_id,author_id,body,created_at', post_id: idFilter, order: 'created_at.asc' } }),
    api('reactions', { params: { select: 'post_id,user_id,emoji', post_id: idFilter } }),
  ]);
  const profileIds = new Set((posts || []).map((post) => post.author_id));
  for (const item of comments || []) profileIds.add(item.author_id);
  for (const item of reactions || []) profileIds.add(item.user_id);
  const profiles = profileIds.size ? await api('profile_cards', {
    params: { select: 'id,display_name,avatar_url', id: `in.(${[...profileIds].join(',')})` },
  }) : [];
  state.profiles = Object.fromEntries((profiles || []).map((profile) => [profile.id, profile]));
  state.posts = (posts || []).map((post) => ({
    ...post,
    comments: (comments || []).filter((comment) => comment.post_id === post.id),
    reactions: (reactions || []).filter((reaction) => reaction.post_id === post.id),
  }));
  renderPosts();
}

function roomMemberName(userId) {
  return state.memberDirectory.find((profile) => profile.id === userId)?.display_name
    || state.profiles[userId]?.display_name
    || 'বন্ধু';
}

function isMemberOfRoom(roomId) {
  return state.chatMembers.some((member) => member.room_id === roomId && member.user_id === state.session?.user?.id);
}

function roomTitle(room) {
  if (room.kind !== 'direct') return room.name;
  const other = state.chatMembers.find((member) => member.room_id === room.id && member.user_id !== state.session?.user?.id);
  return other ? roomMemberName(other.user_id) : 'Private chat';
}

function renderRoomList() {
  const node = $('roomList');
  if (!node) return;
  if (!state.chatRooms.length) {
    node.innerHTML = '<div class="admin-empty">এখনো কোনো chat room নেই। একটি group তৈরি করে শুরু করো।</div>';
    return;
  }
  node.innerHTML = state.chatRooms.map((room) => {
    const joined = isMemberOfRoom(room.id);
    const active = room.id === state.currentRoomId;
    const title = roomTitle(room);
    const icon = room.kind === 'direct' ? iconSvg('message') : '#';
    const roomButton = `<button class="room-row${active ? ' active' : ''}" type="button" data-action="select-chat-room" data-room-id="${escapeHtml(room.id)}"><span class="room-icon" aria-hidden="true">${icon}</span><span class="room-row-copy"><strong>${escapeHtml(title)}</strong><small>${room.kind === 'direct' ? 'Private conversation' : escapeHtml(room.description || 'Group chat')}</small></span></button>`;
    return joined
      ? roomButton
      : `<div class="room-discover">${roomButton}<button class="room-join" type="button" data-action="join-chat-room" data-room-id="${escapeHtml(room.id)}">Join</button></div>`;
  }).join('');
}

function renderMessageList() {
  const node = $('messageList');
  if (!node) return;
  if (!state.currentRoomId || !isMemberOfRoom(state.currentRoomId)) {
    node.innerHTML = '<div class="empty-state"><span class="empty-illustration">💬</span><p>একটি joined room বেছে নিলে এখানে message দেখাবে।</p></div>';
    return;
  }
  if (!state.messages.length) {
    node.innerHTML = '<div class="empty-state"><span class="empty-illustration">🌿</span><p>এই ঘরে এখনো কথা শুরু হয়নি। প্রথম message-টি পাঠাও।</p></div>';
    return;
  }
  node.innerHTML = state.messages.map((message) => {
    const mine = message.author_id === state.session?.user?.id;
    const author = mine ? (state.profile?.display_name || 'তুমি') : roomMemberName(message.author_id);
    return `<article class="message-item${mine ? ' mine' : ''}"><div class="message-meta"><strong>${escapeHtml(author)}</strong><time datetime="${escapeHtml(message.created_at)}">${escapeHtml(formatDate(message.created_at))}</time></div><p class="message-body">${escapeHtml(message.body)}</p></article>`;
  }).join('');
  node.scrollTop = node.scrollHeight;
}

function renderChat() {
  const locked = !hasFullAccess();
  $('chatLock').hidden = !locked;
  $('chatLayout').hidden = locked;
  if (locked) return;

  renderRoomList();
  const selector = $('dmMemberSelect');
  if (selector) {
    const options = state.memberDirectory
      .filter((profile) => profile.id !== state.session?.user?.id)
      .map((profile) => `<option value="${escapeHtml(profile.id)}">${escapeHtml(profile.display_name || 'Member')}</option>`)
      .join('');
    selector.innerHTML = `<option value="">${options ? 'একজন member বেছে নাও' : 'আরো approved member যোগ হলে এখানে দেখাবে'}</option>${options}`;
    selector.disabled = !options;
  }

  const room = state.chatRooms.find((item) => item.id === state.currentRoomId);
  $('chatRoomHeader').innerHTML = room
    ? `<div><h3>${escapeHtml(roomTitle(room))}</h3><p>${room.kind === 'direct' ? 'Private chat · শুধু তোমরা দুজন' : escapeHtml(room.description || 'Community group chat')}</p></div><span class="status-pill">${room.kind === 'direct' ? 'PRIVATE' : 'GROUP'}</span>${room.kind === 'group' ? `<button class="button ghost small" type="button" data-action="leave-chat-room" data-room-id="${escapeHtml(room.id)}">Leave</button>` : ''}`
    : '<div><h3>একটি chat বেছে নাও</h3><p>Group-এ join করো অথবা বন্ধুকে private message পাঠাও।</p></div>';
  $('messageForm').hidden = !room || !isMemberOfRoom(room.id);
  renderMessageList();
}

async function loadChatMessages() {
  const roomId = state.currentRoomId;
  if (!roomId || !hasFullAccess() || !isMemberOfRoom(roomId)) {
    state.messages = [];
    renderMessageList();
    return;
  }
  const messages = await api('chat_messages', {
    params: { select: 'id,room_id,author_id,body,created_at', room_id: `eq.${roomId}`, order: 'created_at.desc', limit: 120 },
  });
  state.messages = (messages || []).reverse();
  const ids = [...new Set(state.messages.map((message) => message.author_id))];
  const profiles = ids.length ? await api('profile_cards', {
    params: { select: 'id,display_name,avatar_url', id: `in.(${ids.join(',')})` },
  }) : [];
  state.messageProfiles = Object.fromEntries((profiles || []).map((profile) => [profile.id, profile]));
  for (const [id, profile] of Object.entries(state.messageProfiles)) {
    if (!state.memberDirectory.some((item) => item.id === id)) state.memberDirectory.push(profile);
  }
  renderChat();
}

async function loadChatData(preferredRoomId = state.currentRoomId) {
  if (!hasFullAccess()) {
    state.chatRooms = [];
    state.chatMembers = [];
    state.messages = [];
    renderChat();
    return;
  }
  const [rooms, members, directory] = await Promise.all([
    api('chat_rooms', { params: { select: 'id,name,description,kind,created_by,created_at,updated_at', order: 'updated_at.desc', limit: 100 } }),
    api('chat_room_members', { params: { select: 'room_id,user_id', order: 'created_at.asc', limit: 500 } }),
    api('member_directory', { params: { select: 'id,display_name,avatar_url', order: 'display_name.asc', limit: 500 } }),
  ]);
  state.chatRooms = rooms || [];
  state.chatMembers = members || [];
  state.memberDirectory = directory || [];
  const joinedRooms = state.chatRooms.filter((room) => isMemberOfRoom(room.id));
  state.currentRoomId = joinedRooms.some((room) => room.id === preferredRoomId)
    ? preferredRoomId
    : joinedRooms[0]?.id || null;
  renderChat();
  if (state.currentRoomId) await loadChatMessages();
  else {
    state.messages = [];
    renderMessageList();
  }
}

function syncChatPolling() {
  clearInterval(chatPollTimer);
  if (state.activeView !== 'chat' || !state.currentRoomId || !hasFullAccess()) return;
  chatPollTimer = setInterval(() => {
    if (!document.hidden) loadChatMessages().catch((error) => console.warn('Chat refresh failed', error));
  }, 12000);
}

async function joinChatRoom(roomId) {
  if (!hasFullAccess()) return toast('Group chat-এ join করতে full member access লাগবে।');
  try {
    await api('chat_room_members', {
      method: 'POST',
      body: { room_id: roomId, user_id: state.session.user.id, added_by: state.session.user.id },
      prefer: 'return=representation',
    });
    await loadChatData(roomId);
    toast('Group chat-এ join করেছ।');
  } catch (error) {
    toast(error.message);
  }
}

async function leaveChatRoom(roomId) {
  if (!hasFullAccess() || !isMemberOfRoom(roomId)) return;
  try {
    await api('chat_room_members', {
      method: 'DELETE',
      params: { room_id: `eq.${roomId}`, user_id: `eq.${state.session.user.id}` },
      prefer: 'return=representation',
    });
    state.currentRoomId = null;
    await loadChatData();
    toast('Group chat থেকে বের হয়েছ।');
  } catch (error) {
    toast(error.message);
  }
}

async function createChatRoom(event) {
  event.preventDefault();
  if (!hasFullAccess()) return toast('Group chat তৈরি করতে full member access লাগবে।');
  const form = event.currentTarget;
  const name = form.elements.namedItem('name').value.trim();
  const description = form.elements.namedItem('description').value.trim();
  if (!name) return;
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    const rows = await api('chat_rooms', {
      method: 'POST',
      body: { name, description: description || null, kind: 'group', created_by: state.session.user.id },
      prefer: 'return=representation',
    });
    const room = Array.isArray(rows) ? rows[0] : rows;
    if (!room?.id) throw new Error('Group তৈরি হয়েছে, কিন্তু room id পাওয়া যায়নি।');
    await api('chat_room_members', {
      method: 'POST',
      body: { room_id: room.id, user_id: state.session.user.id, added_by: state.session.user.id },
      prefer: 'return=representation',
    });
    form.reset();
    form.closest('details')?.removeAttribute('open');
    await loadChatData(room.id);
    toast('নতুন group chat তৈরি হয়েছে।');
  } catch (error) {
    toast(error.message);
  } finally {
    button.disabled = false;
  }
}

async function startDirectConversation(event) {
  event.preventDefault();
  if (!hasFullAccess()) return toast('Private chat-এর জন্য full member access লাগবে।');
  const userId = $('dmMemberSelect').value;
  if (!userId) return toast('একজন approved member বেছে নাও।');
  try {
    const result = await api('rpc/open_direct_conversation', { method: 'POST', body: { other_user_id: userId } });
    const roomId = typeof result === 'string' ? result : result?.open_direct_conversation || result?.[0]?.open_direct_conversation;
    if (!roomId) throw new Error('Private chat খোলা যায়নি। আবার চেষ্টা করো।');
    state.activeView = 'chat';
    writeViewRoute('chat');
    await loadChatData(roomId);
    renderEverything();
    syncChatPolling();
  } catch (error) {
    toast(error.message);
  }
}

async function sendChatMessage(event) {
  event.preventDefault();
  if (!hasFullAccess() || !state.currentRoomId) return;
  const input = $('messageBody');
  const body = input.value.trim();
  if (!body) return;
  const button = event.currentTarget.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    await api('chat_messages', {
      method: 'POST',
      body: { room_id: state.currentRoomId, author_id: state.session.user.id, body },
      prefer: 'return=representation',
    });
    input.value = '';
    await loadChatMessages();
    loadNotifications().catch(() => {});
  } catch (error) {
    toast(error.message);
  } finally {
    button.disabled = false;
    input.focus();
  }
}

function eventDateParts(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return { day: '—', month: '—' };
  return {
    day: new Intl.DateTimeFormat('bn-BD', { day: '2-digit' }).format(date),
    month: new Intl.DateTimeFormat('bn-BD', { month: 'short' }).format(date),
  };
}

function renderEvents() {
  const locked = !hasFullAccess();
  $('eventsLock').hidden = !locked;
  $('eventForm').hidden = locked;
  $('eventList').hidden = locked;
  if (locked) return;
  if (!state.events.length) {
    $('eventList').innerHTML = `<div class="panel empty-state"><span class="empty-illustration">${iconSvg('calendar')}</span><h3>এখনো কোনো ইভেন্ট নেই</h3><p>একটি আড্ডার পরিকল্পনা তৈরি করে বন্ধুদের জানাও।</p></div>`;
    return;
  }
  $('eventList').innerHTML = state.events.map((event) => {
    const parts = eventDateParts(event.starts_at);
    const rsvps = state.eventRsvps.filter((item) => item.event_id === event.id);
    const ownRsvp = rsvps.find((item) => item.user_id === state.session?.user?.id)?.response;
    const counts = {
      going: rsvps.filter((item) => item.response === 'going').length,
      maybe: rsvps.filter((item) => item.response === 'maybe').length,
      not_going: rsvps.filter((item) => item.response === 'not_going').length,
    };
    const creator = roomMemberName(event.created_by);
    const canDelete = state.profile?.role === 'admin' || event.created_by === state.session?.user?.id;
    const deleteButton = canDelete ? `<button class="button ghost small" type="button" data-action="delete-event" data-event-id="${escapeHtml(event.id)}">Delete</button>` : '';
    return `<article class="panel event-card"><div class="event-top"><div class="event-date-badge"><strong>${escapeHtml(parts.day)}</strong><small>${escapeHtml(parts.month)}</small></div><div class="event-copy"><h3>${escapeHtml(event.title)}</h3><div class="event-meta"><time datetime="${escapeHtml(event.starts_at)}">${escapeHtml(formatDate(event.starts_at))}</time>${event.location ? `<span>${iconSvg('map-pin')} ${escapeHtml(event.location)}</span>` : ''}<span>আয়োজন: ${escapeHtml(creator)}</span></div></div>${deleteButton}</div>${event.description ? `<p class="event-description">${escapeHtml(event.description)}</p>` : ''}<div class="event-rsvps"><span class="rsvp-label">${counts.going} জন আসবে · ${counts.maybe} ভাবছে</span><button class="button small${ownRsvp === 'going' ? ' active' : ' soft'}" type="button" data-action="rsvp-event" data-event-id="${escapeHtml(event.id)}" data-response="going">যাবো</button><button class="button small${ownRsvp === 'maybe' ? ' active' : ' ghost'}" type="button" data-action="rsvp-event" data-event-id="${escapeHtml(event.id)}" data-response="maybe">হয়তো</button><button class="button small${ownRsvp === 'not_going' ? ' active' : ' ghost'}" type="button" data-action="rsvp-event" data-event-id="${escapeHtml(event.id)}" data-response="not_going">পারবো না</button></div></article>`;
  }).join('');
}

async function loadEvents() {
  if (!hasFullAccess()) {
    state.events = [];
    state.eventRsvps = [];
    renderEvents();
    return;
  }
  const [events, rsvps] = await Promise.all([
    api('events', { params: { select: 'id,title,description,location,starts_at,created_by,created_at', order: 'starts_at.asc', limit: 100 } }),
    api('event_rsvps', { params: { select: 'event_id,user_id,response', limit: 2000 } }),
  ]);
  state.events = events || [];
  state.eventRsvps = rsvps || [];
  if (!state.memberDirectory.length) {
    state.memberDirectory = await api('member_directory', { params: { select: 'id,display_name,avatar_url', order: 'display_name.asc', limit: 500 } }) || [];
  }
  renderEvents();
}

async function createEvent(event) {
  event.preventDefault();
  if (!hasFullAccess()) return toast('Event তৈরি করতে full member access লাগবে।');
  const form = event.currentTarget;
  const title = form.elements.namedItem('title').value.trim();
  const startsAtInput = form.elements.namedItem('starts_at').value;
  const startsAt = startsAtInput ? new Date(startsAtInput) : null;
  if (!title || !startsAt || Number.isNaN(startsAt.getTime())) return toast('Event-এর নাম ও সঠিক সময় দাও।');
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    await api('events', {
      method: 'POST',
      body: {
        title,
        starts_at: startsAt.toISOString(),
        location: form.elements.namedItem('location').value.trim() || null,
        description: form.elements.namedItem('description').value.trim() || null,
        created_by: state.session.user.id,
      },
      prefer: 'return=representation',
    });
    form.reset();
    await loadEvents();
    toast('Event তৈরি হয়েছে।');
  } catch (error) {
    toast(error.message);
  } finally {
    button.disabled = false;
  }
}

async function respondToEvent(eventId, response) {
  if (!hasFullAccess()) return toast('RSVP দিতে full member access লাগবে।');
  try {
    await api('event_rsvps', {
      method: 'POST',
      params: { on_conflict: 'event_id,user_id' },
      body: { event_id: eventId, user_id: state.session.user.id, response },
      prefer: 'resolution=merge-duplicates,return=representation',
    });
    await loadEvents();
    loadNotifications().catch(() => {});
  } catch (error) {
    toast(error.message);
  }
}

async function deleteEvent(eventId) {
  const event = state.events.find((item) => item.id === eventId);
  if (!event || (state.profile?.role !== 'admin' && event.created_by !== state.session?.user?.id)) return;
  if (!window.confirm('এই event-টি মুছে ফেলতে চাও?')) return;
  try {
    await api('events', { method: 'DELETE', params: { id: `eq.${eventId}` }, prefer: 'return=representation' });
    await loadEvents();
    toast('Event মুছে ফেলা হয়েছে।');
  } catch (error) {
    toast(error.message);
  }
}

function renderNotifications() {
  const canSeeNotifications = hasFullAccess();
  const locked = $('notificationsLock');
  if (!locked) return;
  locked.hidden = canSeeNotifications;
  $('notificationList').hidden = !canSeeNotifications;
  $('markAllNotifications').hidden = !canSeeNotifications;
  if (!canSeeNotifications) {
    locked.innerHTML = state.session?.user
      ? '<div><span class="empty-illustration">🔒</span><h3>Full member access লাগবে</h3><p>Approval-এর পর তোমার message, comment, reaction ও RSVP-এর update এখানে দেখাবে।</p><button class="button primary" type="button" data-action="request-access">Full access চাও</button></div>'
      : `<div><span class="empty-illustration">${iconSvg('bell')}</span><h3>লগইন করলে কার্যকলাপ দেখতে পাবে</h3><p>বার্তা, মন্তব্য, প্রতিক্রিয়া ও RSVP-এর খবর এখানে জমা হবে।</p><button class="button primary" type="button" data-action="open-login">লগইন করো</button></div>`;
  }
  const unreadCount = state.notifications.filter((item) => !item.read_at).length;
  for (const id of ['notificationCount', 'shortcutNotificationCount']) {
    const badge = $(id);
    if (!badge) continue;
    badge.hidden = unreadCount === 0;
    badge.textContent = unreadCount > 9 ? '9+' : String(unreadCount);
  }
  if (!canSeeNotifications) return;
  if (!state.notifications.length) {
    $('notificationList').innerHTML = `<div class="panel empty-state"><span class="empty-illustration">${iconSvg('bell')}</span><h3>এখনো নতুন খবর নেই</h3><p>তোমার পোস্ট, চ্যাট ও ইভেন্টের খবর এখানে দেখা যাবে।</p></div>`;
    return;
  }
  const iconFor = { comment: 'comment', reaction: 'heart', message: 'message', rsvp: 'calendar' };
  $('notificationList').innerHTML = state.notifications.map((item) => `
    <article class="notification-item${item.read_at ? '' : ' unread'}">
      <span class="notification-icon" aria-hidden="true">${iconSvg(iconFor[item.kind] || 'bell')}</span>
      <div class="notification-copy"><strong>${escapeHtml(item.title)}</strong><p>${escapeHtml(item.body || '')}</p><time datetime="${escapeHtml(item.created_at)}">${escapeHtml(formatDate(item.created_at))}</time></div>
      <button class="notification-open" type="button" data-action="open-notification" data-notification-id="${escapeHtml(item.id)}">খুলো</button>
    </article>`).join('');
}

async function loadNotifications() {
  if (!hasFullAccess()) {
    state.notifications = [];
    renderNotifications();
    return;
  }
  const rows = await api('notifications', {
    params: { select: 'id,kind,title,body,resource_type,resource_id,created_at,read_at', user_id: `eq.${state.session.user.id}`, order: 'created_at.desc', limit: 50 },
  });
  state.notifications = rows || [];
  renderNotifications();
}

function syncNotificationPolling() {
  clearInterval(notificationPollTimer);
  if (!hasFullAccess()) return;
  notificationPollTimer = setInterval(() => {
    if (!document.hidden) loadNotifications().catch((error) => console.warn('Notification refresh failed', error));
  }, 45000);
}

async function markAllNotificationsRead() {
  if (!state.session?.user?.id) return openAuth('login');
  if (!hasFullAccess()) return toast('Notification দেখতে full member access লাগবে।');
  if (!state.notifications.some((item) => !item.read_at)) return toast('সব notification আগে থেকেই পড়া হয়েছে।');
  try {
    await api('notifications', {
      method: 'PATCH',
      params: { user_id: `eq.${state.session.user.id}`, read_at: 'is.null' },
      body: { read_at: new Date().toISOString() },
      prefer: 'return=representation',
    });
    await loadNotifications();
  } catch (error) {
    toast(error.message);
  }
}

async function openNotification(notificationId) {
  if (!hasFullAccess()) return;
  const item = state.notifications.find((notification) => notification.id === notificationId);
  if (!item) return;
  try {
    if (!item.read_at) {
      await api('notifications', {
        method: 'PATCH',
        params: { id: `eq.${item.id}`, user_id: `eq.${state.session.user.id}`, read_at: 'is.null' },
        body: { read_at: new Date().toISOString() },
        prefer: 'return=representation',
      });
    }
    if (item.resource_type === 'chat_room') {
      state.activeView = 'chat';
      await loadChatData(item.resource_id);
    } else if (item.resource_type === 'event') {
      state.activeView = 'events';
      await loadEvents();
    } else {
      state.activeView = 'feed';
      const rows = await api('posts', { params: { select: 'id,feed_id', id: `eq.${item.resource_id}`, limit: 1 } });
      const feed = state.feeds.find((candidate) => candidate.id === rows?.[0]?.feed_id);
      if (feed) state.feed = feed;
      if (rows?.length) await loadPosts();
    }
    writeViewRoute(state.activeView);
    await loadNotifications();
    renderEverything();
    syncChatPolling();
  } catch (error) {
    toast(error.message);
  }
}

function renderFeedNav() {
  const nav = $('feedNav');
  if (!state.feeds.length) {
    nav.innerHTML = '<span class="quiet">এখনো কোনো feed তৈরি হয়নি।</span>';
    return;
  }
  nav.innerHTML = state.feeds.map((feed) => `
    <button class="feed-button${state.feed?.id === feed.id ? ' active' : ''}" type="button" data-action="select-feed" data-feed-id="${escapeHtml(feed.id)}" aria-current="${state.feed?.id === feed.id ? 'page' : 'false'}">
      <span class="hash" aria-hidden="true">#</span><span>${escapeHtml(feedLabel(feed))}</span>
    </button>`).join('');
}

function renderAccount() {
  const card = $('accountCard');
  const mini = $('profileMini');
  const headerIdentity = $('headerIdentity');
  const headerAuth = $('headerAuth');
  if (!state.session?.user) {
    headerIdentity.hidden = true;
    headerAuth.hidden = false;
    mini.innerHTML = '<span class="avatar">?</span><div class="profile-mini-copy"><div class="profile-mini-name">অতিথি</div><div class="profile-mini-state">বিশ্বজনীন ফিড — শুধু পড়া যাবে</div></div>';
    card.innerHTML = `
      <h3>বন্ধুদের সঙ্গে যোগ দাও</h3>
      <p>বিশ্বজনীন ফিড পড়তে লগইন লাগে না। পোস্ট, মন্তব্য বা প্রতিক্রিয়া জানাতে সদস্য হতে হবে।</p>
      <div class="account-actions"><button class="button primary" data-action="open-login" type="button">লগইন করো</button><button class="button soft" data-action="open-signup" type="button">নতুন অ্যাকাউন্ট খোলো</button></div>`;
    return;
  }
  const displayName = state.profile?.display_name || state.session.user.email || 'Member';
  const roleText = state.profile?.role === 'admin' ? 'অ্যাডমিন' : state.profile?.membership_status === 'approved' ? 'পূর্ণ সদস্য' : 'সীমিত প্রবেশাধিকার';
  headerIdentity.textContent = displayName;
  headerIdentity.hidden = false;
  headerAuth.hidden = true;
  mini.innerHTML = `<span class="avatar">${escapeHtml(initials(displayName))}</span><div class="profile-mini-copy"><div class="profile-mini-name">${escapeHtml(displayName)}</div><div class="profile-mini-state">${escapeHtml(roleText)}</div></div>`;
  if (state.editingProfile) {
    card.innerHTML = `
      <h3>প্রোফাইল সম্পাদনা</h3>
      <form id="profileForm" class="profile-form">
        <label for="profileName">প্রদর্শিত নাম</label>
        <input id="profileName" name="display_name" type="text" maxlength="40" value="${escapeHtml(state.profile?.display_name || '')}" required />
        <button class="button primary small" type="submit">সংরক্ষণ</button>
        <button class="button ghost small" data-action="cancel-profile-edit" type="button">বাতিল</button>
      </form>`;
    return;
  }
  card.innerHTML = `
    <h3>স্বাগতম, ${escapeHtml(displayName)}</h3>
    <span class="status-pill${hasFullAccess() ? '' : ' limited'}">${escapeHtml(roleText)}</span>
    <p>${hasFullAccess() ? 'তোমার পুরো কমিউনিটিতে প্রবেশাধিকার চালু আছে।' : 'বিশ্বজনীন ও অ্যাডমিন-নির্ধারিত ফিড দেখা যাবে। পূর্ণ প্রবেশাধিকারের জন্য অনুরোধ পাঠাও।'}</p>
    <button class="button ghost small" data-action="edit-profile" type="button">প্রোফাইল সম্পাদনা</button>
    <button class="button ghost small" data-action="sign-out" type="button">লগআউট</button>`;
}

function renderAccessNotice() {
  const box = $('accessNotice');
  box.className = 'notice';
  if (!state.session?.user) {
    box.innerHTML = `<span class="notice-copy">অতিথিরা বিশ্বজনীন ফিড শুধু পড়তে পারবেন। অংশ নিতে অ্যাকাউন্ট খুলুন।</span><button class="button soft small" type="button" data-action="open-signup">যোগ দিন</button>`;
    return;
  }
  if (hasFullAccess()) {
    box.innerHTML = '<span class="notice-copy">তুমি পূর্ণ সদস্য—পোস্ট, মন্তব্য ও প্রতিক্রিয়া জানাতে পারো।</span>';
    return;
  }
  box.classList.add('pending');
  if (state.request?.status === 'pending') {
    box.innerHTML = '<span class="notice-copy">তোমার পূর্ণ প্রবেশাধিকারের অনুরোধ অ্যাডমিনের অনুমোদনের অপেক্ষায় আছে।</span>';
    return;
  }
  const message = state.request?.status === 'rejected'
    ? 'আগের অনুরোধটি অনুমোদিত হয়নি; চাইলে আবার পাঠাতে পারো।'
    : 'এখন সীমিত প্রবেশাধিকার আছে। পুরো কমিউনিটিতে যোগ দিতে অনুরোধ পাঠাও।';
  box.innerHTML = `<span class="notice-copy">${message}</span><button class="button primary small" type="button" data-action="request-access">অনুরোধ পাঠান</button>`;
}

function renderPosts() {
  const list = $('postList');
  const query = state.searchQuery.trim().toLocaleLowerCase();
  const visiblePosts = query ? state.posts.filter((post) => {
    const author = state.profiles[post.author_id]?.display_name || '';
    const searchable = [post.body, author, ...post.comments.map((comment) => comment.body)].join(' ').toLocaleLowerCase();
    return searchable.includes(query);
  }) : state.posts;
  if (!visiblePosts.length) {
    const message = query
      ? 'এই কথার সঙ্গে মেলে এমন কোনো পোস্ট পাওয়া যায়নি।'
      : state.feed?.visibility === 'global'
        ? 'বিশ্বজনীন ফিডে প্রথম কথাটি তুমি শুরু করতে পারো।'
        : 'এই ফিডে এখনো কিছু ভাগ করে নেওয়া হয়নি।';
    list.innerHTML = `<div class="panel empty-state"><span class="empty-illustration">${query ? iconSvg('search') : '🌿'}</span><h3>${query ? 'কিছু পাওয়া যায়নি' : 'এখনো কোনো পোস্ট নেই'}</h3><p>${message}</p></div>`;
    return;
  }
  list.innerHTML = visiblePosts.map((post) => {
    const author = state.profiles[post.author_id]?.display_name || 'বন্ধু';
    const reactions = ['👍', '❤️', '😂'].map((emoji) => {
      const count = post.reactions.filter((item) => item.emoji === emoji).length;
      const mine = post.reactions.some((item) => item.emoji === emoji && item.user_id === state.session?.user?.id);
      return `<button class="reaction${mine ? ' active' : ''}" type="button" data-action="reaction" data-post-id="${escapeHtml(post.id)}" data-emoji="${emoji}" aria-label="${emoji} প্রতিক্রিয়া">${emoji} ${count || ''}</button>`;
    }).join('');
    const comments = post.comments.map((comment) => {
      const name = state.profiles[comment.author_id]?.display_name || 'বন্ধু';
      return `<div class="comment"><strong>${escapeHtml(name)}</strong>${escapeHtml(comment.body)}</div>`;
    }).join('');
    const commentForm = hasFullAccess()
      ? `<form class="comment-form" data-post-id="${escapeHtml(post.id)}"><input name="body" type="text" maxlength="2000" placeholder="একটি মন্তব্য লেখো…" aria-label="মন্তব্য" required /><button class="button soft small" type="submit">পাঠাও</button></form>`
      : '';
    return `
      <article class="panel post-card">
        <div class="post-head"><span class="avatar">${escapeHtml(initials(author))}</span><div><div class="post-author">${escapeHtml(author)}</div><div class="post-date"><time datetime="${escapeHtml(post.created_at)}">${escapeHtml(formatDate(post.created_at))}</time></div></div></div>
        <p class="post-body">${escapeHtml(post.body)}</p>
        <div class="post-actions">${reactions}<span class="comment-count">${post.comments.length} মন্তব্য</span></div>
        <div class="comment-list">${comments}${commentForm}</div>
      </article>`;
  }).join('');
}

function renderAdmin() {
  const panel = $('adminPanel');
  if (state.profile?.role !== 'admin') {
    panel.hidden = true;
    panel.innerHTML = '';
    return;
  }
  panel.hidden = false;
  const selectedFeeds = state.feeds.filter((feed) => feed.visibility === 'selected');
  if (!state.grantFeedId || !selectedFeeds.some((feed) => feed.id === state.grantFeedId)) state.grantFeedId = selectedFeeds[0]?.id || null;
  const feedOptions = selectedFeeds.length
    ? selectedFeeds.map((feed) => `<option value="${escapeHtml(feed.id)}"${feed.id === state.grantFeedId ? ' selected' : ''}>${escapeHtml(feed.name)}</option>`).join('')
    : '<option value="">আগে একটি selected feed তৈরি করো</option>';
  const requestHtml = state.adminRequests.length ? state.adminRequests.map((request) => {
    const profile = state.requestProfiles[request.user_id] || {};
    return `<div class="request-row"><strong>${escapeHtml(profile.display_name || 'নতুন member')}</strong><small>${escapeHtml(formatDate(request.created_at))}</small>${request.message ? `<p>${escapeHtml(request.message)}</p>` : ''}<div class="request-actions"><button class="button primary small" type="button" data-action="review-request" data-request-id="${escapeHtml(request.id)}" data-approve="true">Approve</button><button class="button ghost small" type="button" data-action="review-request" data-request-id="${escapeHtml(request.id)}" data-approve="false">Reject</button></div></div>`;
  }).join('') : '<div class="admin-empty">এখন কোনো pending request নেই।</div>';
  panel.innerHTML = `
    <p class="admin-kicker">ADMIN • COMMUNITY TOOLS</p><h3>Admin dashboard</h3>
    <section class="admin-section"><h4>Full access requests</h4>${requestHtml}</section>
    <section class="admin-section"><h4>Selected feeds</h4><p>Limited member-দের জন্য feed বানাও; approved member সব community feed দেখতে পারবে।</p>
      <details><summary>নতুন feed তৈরি করো</summary><form id="createFeedForm" class="admin-form"><input name="name" maxlength="60" placeholder="Feed-এর নাম" required /><input name="slug" maxlength="60" placeholder="Slug (optional, English)" /><textarea name="description" maxlength="240" placeholder="ছোট description (optional)"></textarea><button class="button primary small" type="submit">Feed তৈরি</button></form></details>
      <div id="grantForm" class="admin-form"><select id="grantFeedSelect" name="feed_id" aria-label="Selected feed">${feedOptions}</select><input id="memberSearch" type="search" minlength="2" placeholder="Member-এর নাম খুঁজো" aria-label="Member-এর নাম দিয়ে খুঁজো" ${selectedFeeds.length ? '' : 'disabled'} /><div id="memberResults" class="admin-results"><div class="admin-empty">নাম দিয়ে search করলে limited member-দের ফলাফল আসবে।</div></div></div>
      <details><summary>এই feed-এর access list</summary><div id="grantList" class="admin-results"></div></details>
    </section>`;
}

function renderGrantList() {
  const node = $('grantList');
  if (!node) return;
  if (!state.grantFeedId) {
    node.innerHTML = '<div class="admin-empty">এখনো selected feed তৈরি হয়নি।</div>';
    return;
  }
  if (!state.grantRows.length) {
    node.innerHTML = '<div class="admin-empty">এই feed-এর জন্য কোনো member select করা হয়নি।</div>';
    return;
  }
  node.innerHTML = state.grantRows.map((row) => {
    const profile = state.grantProfiles[row.user_id] || {};
    return `<div class="grant-row"><div><strong>${escapeHtml(profile.display_name || 'Member')}</strong><small>${escapeHtml(profile.membership_status || 'limited')}</small></div><button class="button ghost small" type="button" data-action="remove-feed-member" data-user-id="${escapeHtml(row.user_id)}">Remove</button></div>`;
  }).join('');
}

function renderMemberSearch() {
  const node = $('memberResults');
  if (!node) return;
  if (!state.memberResults.length) {
    node.innerHTML = '<div class="admin-empty">কোনো member পাওয়া যায়নি।</div>';
    return;
  }
  node.innerHTML = state.memberResults.map((profile) => `
    <div class="member-result"><div><strong>${escapeHtml(profile.display_name || 'Member')}</strong><small>${escapeHtml(profile.membership_status || 'limited')}</small></div><button class="button soft small" type="button" data-action="grant-feed-member" data-user-id="${escapeHtml(profile.id)}">Add</button></div>`).join('');
}

function renderEverything() {
  renderAccount();
  renderAccessNotice();
  renderFeedNav();
  renderAdmin();
  $('feedTitle').textContent = feedLabel(state.feed) || 'বিশ্বজনীন';
  $('feedDescription').textContent = state.feed?.description || '';
  $('postForm').hidden = !hasFullAccess();
  if (state.profile) $('composeAvatar').textContent = initials(state.profile.display_name);
  const viewIds = { feed: 'feedView', chat: 'chatView', events: 'eventsView', notifications: 'notificationsView' };
  for (const [view, id] of Object.entries(viewIds)) $(id).hidden = state.activeView !== view;
  document.querySelectorAll('[data-view]').forEach((button) => {
    const active = button.dataset.view === state.activeView;
    button.classList.toggle('active', active);
    if (button.matches('button')) button.setAttribute('aria-current', active ? 'page' : 'false');
  });
  renderChat();
  renderEvents();
  renderNotifications();
}

async function loadEverything() {
  if (state.loading) return;
  state.loading = true;
  try {
    await loadProfile();
    await loadFeeds();
    await loadAccessRequest();
    await loadAdminData();
    renderEverything();
    await loadPosts();
    if (state.profile?.role === 'admin') await loadFeedGrants();
    if (state.session?.user?.id) {
      await loadNotifications();
      if (state.activeView === 'chat' && hasFullAccess()) await loadChatData();
      if (state.activeView === 'events' && hasFullAccess()) await loadEvents();
    }
    syncChatPolling();
    syncNotificationPolling();
  } catch (error) {
    console.error(error);
    $('postList').innerHTML = `<div class="panel empty-state"><span class="empty-illustration">⚠️</span><h3>ফিড লোড করা যায়নি</h3><p>${escapeHtml(error.message)}</p></div>`;
    toast(error.message);
  } finally {
    state.loading = false;
  }
}

function viewFromHash(hash = location.hash) {
  if (!hash || hash === '#' || hash === '#top' || hash === '#global') return 'feed';
  return /^#\/(feed|chat|events|notifications)\/?$/.exec(hash)?.[1] || null;
}

function writeViewRoute(view, replace = false) {
  if (!['feed', 'chat', 'events', 'notifications'].includes(view)) return;
  const nextHash = `#/${view}`;
  if (location.hash === nextHash) return;
  const nextUrl = `${location.pathname}${location.search}${nextHash}`;
  const nextState = { ...(history.state || {}), bondhughorView: view };
  if (replace) history.replaceState(nextState, '', nextUrl);
  else history.pushState(nextState, '', nextUrl);
}

async function showView(view, { updateUrl = true, scroll = true } = {}) {
  if (!['feed', 'chat', 'events', 'notifications'].includes(view)) return;
  state.activeView = view;
  if (updateUrl) writeViewRoute(view);
  renderEverything();
  try {
    if (view === 'chat' && hasFullAccess()) await loadChatData();
    if (view === 'events' && hasFullAccess()) await loadEvents();
    if (view === 'notifications') await loadNotifications();
  } catch (error) {
    toast(error.message);
  }
  syncChatPolling();
  if (scroll && view !== 'feed') document.getElementById('mainContent')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function syncRouteFromLocation() {
  const route = viewFromHash();
  if (!route || route === state.activeView) return;
  showView(route, { updateUrl: false, scroll: false }).catch((error) => toast(error.message));
}

function openAuth(mode = 'login') {
  authMode = mode;
  setAuthMessage('');
  renderAuthMode();
  const dialog = $('authDialog');
  if (!dialog.open) dialog.showModal();
  if (mode !== 'reset') $('email').focus();
  else $('password').focus();
}

function closeAuth() {
  const dialog = $('authDialog');
  if (dialog.open) dialog.close();
  setAuthMessage('');
}

function renderAuthMode() {
  const signup = authMode === 'signup';
  const reset = authMode === 'reset';
  $('authTitle').textContent = reset ? 'নতুন পাসওয়ার্ড সেট করো' : signup ? 'নতুন অ্যাকাউন্ট খোলো' : 'লগইন করো';
  $('authSubtitle').textContent = reset ? 'নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হওয়া দরকার।' : signup ? 'অ্যাকাউন্ট খুলে সীমিত প্রবেশাধিকার নাও, তারপর পূর্ণ প্রবেশাধিকারের অনুরোধ পাঠাও।' : 'বন্ধুদের আড্ডায় ফিরে এসো।';
  $('nameField').hidden = !signup;
  $('nameField').querySelector('input').required = signup;
  $('emailField').hidden = reset;
  $('email').required = !reset;
  $('password').autocomplete = signup || reset ? 'new-password' : 'current-password';
  $('password').placeholder = reset ? 'নতুন পাসওয়ার্ড' : 'কমপক্ষে ৮ অক্ষর';
  $('passwordLabel').textContent = reset ? 'নতুন পাসওয়ার্ড' : 'পাসওয়ার্ড';
  $('authSubmit').textContent = reset ? 'পাসওয়ার্ড হালনাগাদ করো' : signup ? 'অ্যাকাউন্ট তৈরি করো' : 'লগইন';
  $('toggleAuthMode').hidden = reset;
  $('forgotPassword').hidden = signup || reset;
  $('toggleAuthMode').textContent = signup ? 'আগে থেকেই অ্যাকাউন্ট আছে? লগইন' : 'নতুন অ্যাকাউন্ট খোলো';
}

async function submitAuth(event) {
  event.preventDefault();
  const email = $('email').value.trim();
  const password = $('password').value;
  const displayName = $('displayName').value.trim();
  if (password.length < 8 || (authMode !== 'reset' && !email) || (authMode === 'signup' && !displayName)) {
    setAuthMessage('তথ্যগুলো ঠিকভাবে পূরণ করো। পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।', true);
    return;
  }
  const button = $('authSubmit');
  button.disabled = true;
  setAuthMessage('একটু অপেক্ষা করো…');
  try {
    if (authMode === 'signup') {
      const redirect = encodeURIComponent(location.origin);
      const result = await authRequest(`signup?redirect_to=${redirect}`, {
        email,
        password,
        data: { display_name: displayName },
      });
      if (result?.access_token) {
        saveSession(result);
        closeAuth();
        toast('অ্যাকাউন্ট তৈরি হয়েছে।');
        await loadEverything();
      } else {
        setAuthMessage('নিশ্চিতকরণ ইমেইল পাঠানো হয়েছে। ইমেইলের লিংকে গিয়ে ঠিকানা নিশ্চিত করে তারপর লগইন করো।');
      }
    } else if (authMode === 'reset') {
      if (!state.session?.access_token) throw new Error('পাসওয়ার্ড পুনর্নির্ধারণের লিংক আবার খুলে চেষ্টা করো।');
      await authRequest('user', { password }, { method: 'PUT', accessToken: state.session.access_token });
      closeAuth();
      toast('পাসওয়ার্ড হালনাগাদ হয়েছে।');
    } else {
      const result = await authRequest('token?grant_type=password', { email, password });
      saveSession(result);
      closeAuth();
      toast('লগইন সফল।');
      await loadEverything();
    }
  } catch (error) {
    setAuthMessage(error.message, true);
  } finally {
    button.disabled = false;
  }
}

async function sendAccessRequest() {
  if (!state.session?.user) return openAuth('signup');
  if (hasFullAccess()) return;
  try {
    await api('access_requests', {
      method: 'POST',
      body: { user_id: state.session.user.id, message: null },
      prefer: 'return=representation',
    });
    toast('Access request admin-এর কাছে পাঠানো হয়েছে।');
    await loadEverything();
  } catch (error) {
    toast(error.message);
  }
}

async function reviewRequest(requestId, approve) {
  try {
    await api('rpc/review_access_request', { method: 'POST', body: { request_uuid: requestId, approve } });
    toast(approve ? 'Member approve করা হয়েছে।' : 'Request reject করা হয়েছে।');
    await loadEverything();
  } catch (error) {
    toast(error.message);
  }
}

async function toggleReaction(postId, emoji) {
  if (!state.session?.user) return openAuth('login');
  if (!hasFullAccess()) return toast('Reaction দিতে admin approval লাগবে।');
  const post = state.posts.find((item) => item.id === postId);
  if (!post) return;
  const mine = post.reactions.some((item) => item.user_id === state.session.user.id && item.emoji === emoji);
  try {
    if (mine) {
      await api('reactions', {
        method: 'DELETE',
        params: { post_id: `eq.${postId}`, user_id: `eq.${state.session.user.id}`, emoji: `eq.${emoji}` },
        prefer: 'return=representation',
      });
    } else {
      await api('reactions', {
        method: 'POST',
        body: { post_id: postId, user_id: state.session.user.id, emoji },
        prefer: 'return=representation',
      });
    }
    await loadPosts();
  } catch (error) {
    toast(error.message);
  }
}

async function createPost(event) {
  event.preventDefault();
  const body = $('postBody').value.trim();
  if (!body || !state.feed || !hasFullAccess()) return;
  const button = $('postForm').querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    await api('posts', {
      method: 'POST',
      body: { feed_id: state.feed.id, author_id: state.session.user.id, body },
      prefer: 'return=representation',
    });
    $('postBody').value = '';
    toast('Post করা হয়েছে।');
    await loadPosts();
  } catch (error) {
    toast(error.message);
  } finally {
    button.disabled = false;
  }
}

async function submitComment(event, form) {
  event.preventDefault();
  if (!hasFullAccess()) return toast('Comment করতে admin approval লাগবে।');
  const input = form.elements.namedItem('body');
  const body = input.value.trim();
  const postId = form.dataset.postId;
  if (!body || !postId) return;
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    await api('comments', {
      method: 'POST',
      body: { post_id: postId, author_id: state.session.user.id, body },
      prefer: 'return=representation',
    });
    await loadPosts();
  } catch (error) {
    toast(error.message);
  } finally {
    button.disabled = false;
  }
}

async function submitProfile(event) {
  event.preventDefault();
  const displayName = $('profileName').value.trim();
  if (!displayName || !state.session?.user?.id) return;
  try {
    await api('profiles', {
      method: 'PATCH',
      params: { id: `eq.${state.session.user.id}` },
      body: { display_name: displayName },
      prefer: 'return=representation',
    });
    state.editingProfile = false;
    await loadEverything();
    toast('Profile update হয়েছে।');
  } catch (error) {
    toast(error.message);
  }
}

async function createFeed(event) {
  event.preventDefault();
  if (state.profile?.role !== 'admin') return;
  const form = event.currentTarget;
  const name = form.elements.namedItem('name').value.trim();
  const description = form.elements.namedItem('description').value.trim();
  const typedSlug = form.elements.namedItem('slug').value.trim();
  const slug = (typedSlug || name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `feed-${crypto.randomUUID().slice(0, 8)}`).slice(0, 60);
  if (!name) return;
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    await api('feeds', {
      method: 'POST',
      body: { name, slug, description: description || null, visibility: 'selected', is_active: true, created_by: state.session.user.id },
      prefer: 'return=representation',
    });
    toast('নতুন selected feed তৈরি হয়েছে।');
    await loadEverything();
  } catch (error) {
    toast(error.message);
  } finally {
    button.disabled = false;
  }
}

async function searchMembers() {
  const query = $('memberSearch')?.value.trim() || '';
  const currentSequence = ++searchSequence;
  if (query.length < 2) {
    state.memberResults = [];
    const node = $('memberResults');
    if (node) node.innerHTML = '<div class="admin-empty">কমপক্ষে ২ অক্ষর লিখে search করো।</div>';
    return;
  }
  try {
    const profiles = await api('profiles', {
      params: {
        select: 'id,display_name,membership_status',
        role: 'eq.member',
        display_name: `ilike.%${query}%`,
        order: 'display_name.asc',
        limit: 20,
      },
    });
    if (currentSequence !== searchSequence) return;
    state.memberResults = profiles || [];
    renderMemberSearch();
  } catch (error) {
    if (currentSequence !== searchSequence) return;
    const node = $('memberResults');
    if (node) node.innerHTML = `<div class="admin-empty">${escapeHtml(error.message)}</div>`;
  }
}

async function addFeedMember(userId) {
  const feedId = $('grantFeedSelect')?.value;
  if (!feedId || state.profile?.role !== 'admin') return toast('আগে একটি selected feed তৈরি করো।');
  try {
    await api('feed_memberships', {
      method: 'POST',
      body: { feed_id: feedId, user_id: userId, granted_by: state.session.user.id },
      prefer: 'return=representation',
    });
    state.grantFeedId = feedId;
    await loadEverything();
    toast('এই member-কে selected feed access দেওয়া হয়েছে।');
  } catch (error) {
    toast(error.message);
  }
}

async function removeFeedMember(userId) {
  const feedId = state.grantFeedId;
  if (!feedId || state.profile?.role !== 'admin') return;
  try {
    await api('feed_memberships', {
      method: 'DELETE',
      params: { feed_id: `eq.${feedId}`, user_id: `eq.${userId}` },
      prefer: 'return=representation',
    });
    await loadEverything();
    toast('Selected feed access সরানো হয়েছে।');
  } catch (error) {
    toast(error.message);
  }
}

async function signOut() {
  try {
    if (state.session?.access_token) await authRequest('logout', {}, { accessToken: state.session.access_token });
  } catch { /* local logout still clears a stale remote session */ }
  clearSession();
  state.feed = null;
  state.editingProfile = false;
  await loadEverything();
  toast('লগআউট হয়েছে।');
}

async function requestPasswordReset() {
  const email = $('email').value.trim();
  if (!email) return setAuthMessage('আগে ইমেইল ঠিকানা লিখো।', true);
  try {
    await authRequest(`recover?redirect_to=${encodeURIComponent(location.origin)}`, { email });
    setAuthMessage('পাসওয়ার্ড পুনর্নির্ধারণের লিংক ইমেইলে পাঠানো হয়েছে।');
  } catch (error) {
    setAuthMessage(error.message, true);
  }
}

async function handleClick(event) {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const action = button.dataset.action;
  if (action === 'show-view') {
    const isLink = button instanceof HTMLAnchorElement;
    if (isLink) event.preventDefault();
    await showView(button.dataset.view);
    if (isLink && button.dataset.view === 'feed') document.getElementById('global')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  if (action === 'open-login') openAuth('login');
  if (action === 'open-signup') openAuth('signup');
  if (action === 'sign-out') await signOut();
  if (action === 'edit-profile') { state.editingProfile = true; renderAccount(); }
  if (action === 'cancel-profile-edit') { state.editingProfile = false; renderAccount(); }
  if (action === 'request-access') await sendAccessRequest();
  if (action === 'select-feed') {
    const feed = state.feeds.find((item) => item.id === button.dataset.feedId);
    if (feed) {
      state.feed = feed;
      state.activeView = 'feed';
      writeViewRoute('feed');
      renderEverything();
      syncChatPolling();
      try { await loadPosts(); } catch (error) { toast(error.message); }
    }
  }
  if (action === 'review-request') await reviewRequest(button.dataset.requestId, button.dataset.approve === 'true');
  if (action === 'reaction') await toggleReaction(button.dataset.postId, button.dataset.emoji);
  if (action === 'grant-feed-member') await addFeedMember(button.dataset.userId);
  if (action === 'remove-feed-member') await removeFeedMember(button.dataset.userId);
  if (action === 'join-chat-room') await joinChatRoom(button.dataset.roomId);
  if (action === 'leave-chat-room') await leaveChatRoom(button.dataset.roomId);
  if (action === 'select-chat-room') {
    const room = state.chatRooms.find((item) => item.id === button.dataset.roomId);
    if (room && isMemberOfRoom(room.id)) {
      state.currentRoomId = room.id;
      state.activeView = 'chat';
      writeViewRoute('chat');
      renderEverything();
      try { await loadChatMessages(); } catch (error) { toast(error.message); }
      syncChatPolling();
    }
  }
  if (action === 'rsvp-event') await respondToEvent(button.dataset.eventId, button.dataset.response);
  if (action === 'delete-event') await deleteEvent(button.dataset.eventId);
  if (action === 'open-notification') await openNotification(button.dataset.notificationId);
}

async function handleSubmit(event) {
  const form = event.target;
  if (form.id === 'authForm') await submitAuth(event);
  if (form.id === 'postForm') await createPost(event);
  if (form.id === 'profileForm') await submitProfile(event);
  if (form.id === 'createFeedForm') await createFeed(event);
  if (form.id === 'createRoomForm') await createChatRoom(event);
  if (form.id === 'directMessageForm') await startDirectConversation(event);
  if (form.id === 'messageForm') await sendChatMessage(event);
  if (form.id === 'eventForm') await createEvent(event);
  if (form.classList.contains('comment-form')) await submitComment(event, form);
}

let savedTheme = null;
try { savedTheme = localStorage.getItem(THEME_KEY); } catch { /* theme defaults to sepia */ }
applyTheme(savedTheme || document.documentElement.dataset.theme || 'sepia');

$('headerAuth').addEventListener('click', () => openAuth('login'));
$('heroJoin').addEventListener('click', () => openAuth('signup'));
$('themeToggle').addEventListener('click', toggleTheme);
$('searchToggle').addEventListener('click', () => {
  if (state.activeView !== 'feed') {
    state.activeView = 'feed';
    writeViewRoute('feed');
    renderEverything();
    syncChatPolling();
  }
  const row = $('searchRow');
  row.hidden = !row.hidden;
  $('searchToggle').setAttribute('aria-expanded', String(!row.hidden));
  if (row.hidden) {
    state.searchQuery = '';
    $('searchInput').value = '';
    renderPosts();
  } else {
    $('searchInput').focus();
  }
});
$('searchInput').addEventListener('input', (event) => {
  state.searchQuery = event.target.value;
  renderPosts();
});
$('searchClear').addEventListener('click', () => {
  $('searchInput').value = '';
  state.searchQuery = '';
  renderPosts();
  $('searchInput').focus();
});
$('closeAuth').addEventListener('click', closeAuth);
$('authDialog').addEventListener('click', (event) => {
  if (event.target === $('authDialog')) closeAuth();
});
$('toggleAuthMode').addEventListener('click', () => {
  authMode = authMode === 'login' ? 'signup' : 'login';
  setAuthMessage('');
  renderAuthMode();
});
$('forgotPassword').addEventListener('click', requestPasswordReset);
$('refreshButton').addEventListener('click', loadEverything);
$('refreshChatButton').addEventListener('click', () => loadChatData().catch((error) => toast(error.message)));
$('refreshEventsButton').addEventListener('click', () => loadEvents().catch((error) => toast(error.message)));
$('markAllNotifications').addEventListener('click', markAllNotificationsRead);
$('adminPanel').addEventListener('change', async (event) => {
  if (event.target.id === 'grantFeedSelect') {
    state.grantFeedId = event.target.value || null;
    await loadFeedGrants();
  }
});
$('adminPanel').addEventListener('input', (event) => {
  if (event.target.id === 'memberSearch') {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(searchMembers, 250);
  }
});
document.addEventListener('click', handleClick);
document.addEventListener('submit', handleSubmit);
window.addEventListener('hashchange', syncRouteFromLocation);
window.addEventListener('popstate', syncRouteFromLocation);
window.addEventListener('pageshow', syncRouteFromLocation);
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && $('authDialog').open) closeAuth();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (state.activeView === 'chat' && state.currentRoomId) loadChatMessages().catch(() => {});
  if (state.session?.user?.id) loadNotifications().catch(() => {});
});
window.addEventListener('storage', async (event) => {
  if (event.key === SESSION_KEY) {
    await restoreSession();
    await loadEverything();
  }
});

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  installPrompt = event;
  $('installButton').hidden = false;
});
$('installButton').addEventListener('click', async () => {
  if (!installPrompt) return;
  installPrompt.prompt();
  await installPrompt.userChoice;
  installPrompt = null;
  $('installButton').hidden = true;
});

(async () => {
  await restoreSession();
  state.activeView = viewFromHash() || 'feed';
  await loadEverything();
})();
