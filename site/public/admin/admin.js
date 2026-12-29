// Operator page for the requests sent from the app. The server checks on every call
// that the signed-in account is in app_admin; this page only shows the result.
// Everything users wrote is inserted as text (never as HTML).
'use strict';

const SERVER = 'https://azcqveebyvkprggiwexp.supabase.co';
const KEY_NAME = 'travel_guide_publishable_key';
const PAGE_SIZE = 100;
const STATUSES = [['new', '접수'], ['doing', '확인 중'], ['done', '완료']];
const KINDS = { fix: '오류·수정', improve: '보완·제안', other: '기타' };
const SCREENS = {
  home: '홈·여행 목록', course: '일정', map: '지도·길 안내', search: '검색·추천',
  saved: '보관함', english: '영어 카드', help: '긴급 도움', account: '로그인·프로필',
};

const $ = (id) => document.getElementById(id);

let token = null; // Kept in memory only: a reload asks for the password again.
let filter = 'new';
let items = [];
let generation = 0; // Drops answers of a list request that is no longer wanted.

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function notice(text) {
  $('notice').textContent = text || '';
  $('notice').hidden = !text;
}

function show(id) {
  for (const view of ['setup', 'login', 'board']) $(view).hidden = view !== id;
  $('logout').hidden = id !== 'board';
}

/** True for keys that must never be typed into a web page. */
function isSecretKey(key) {
  if (key.startsWith('sb_secret_')) return true;
  const part = key.split('.')[1];
  if (!part) return false;
  try {
    return JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/'))).role !== 'anon';
  } catch {
    return false;
  }
}

async function post(path, body) {
  const headers = { apikey: localStorage.getItem(KEY_NAME), 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  let response;
  try {
    response = await fetch(SERVER + path, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new Error('네트워크 연결을 확인하고 다시 시도해 주세요.');
  }
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // Not JSON: handled by the status below.
  }
  if (response.ok) return data;
  const detail = `${data?.error_code ?? ''} ${data?.message ?? ''} ${data?.msg ?? ''}`;
  if (detail.includes('invalid_credentials')) throw new Error('이메일 또는 비밀번호가 맞지 않아요.');
  if (detail.includes('email_not_confirmed')) throw new Error('이메일 인증을 먼저 마쳐 주세요.');
  if (detail.includes('Invalid API key')) throw new Error('공개 키가 맞지 않아요. 키를 지우고 다시 입력해 주세요.');
  if (detail.includes('feedback_not_admin')) throw new Error('운영자 계정이 아니에요.');
  if (detail.includes('feedback_not_found')) throw new Error('이미 지워진 요청이에요.');
  if (detail.includes('feedback_invalid')) throw new Error('답변은 1,000자 이하로 적어 주세요.');
  if (detail.includes('affiliate_not_admin')) throw new Error('운영자 계정이 아니에요.');
  if (detail.includes('affiliate_bad_url')) throw new Error('링크 주소가 고른 제휴사의 https 주소가 아니에요.');
  if (detail.includes('affiliate_duplicate')) throw new Error('이미 등록한 상품이에요.');
  if (detail.includes('affiliate_not_found')) throw new Error('이미 지워진 상품이에요.');
  if (detail.includes('affiliate_invalid')) throw new Error('지역 코드와 상품 이름(80자 이하)을 확인해 주세요.');
  if (response.status === 401 && token) {
    signedOut();
    throw new Error('로그인 시간이 지났어요. 다시 로그인해 주세요.');
  }
  throw new Error(`처리하지 못했어요 (${response.status}). 잠시 후 다시 시도해 주세요.`);
}

const rpc = (name, params) => post(`/rest/v1/rpc/${name}`, params);

function signedOut() {
  token = null;
  items = [];
  generation += 1;
  $('list').replaceChildren();
  $('password').value = '';
  if (typeof clearProducts === 'function') clearProducts();
  show('login');
}

async function load(append) {
  const mine = ++generation;
  const last = append ? items[items.length - 1] : null;
  $('more').disabled = true;
  if (!append) {
    items = [];
    $('list').replaceChildren(el('p', '불러오는 중', 'meta'));
    $('more').hidden = true;
  }
  try {
    const rows = await rpc('admin_list_feedback', {
      p_status: filter,
      p_before: last?.created_at ?? null,
      p_before_id: last?.id ?? null,
    });
    if (mine !== generation) return;
    notice('');
    if (!append) $('list').replaceChildren();
    items.push(...rows);
    for (const item of rows) $('list').append(card(item));
    if (!items.length) $('list').append(el('p', '여기에 해당하는 요청이 없어요.', 'meta'));
    $('more').hidden = rows.length < PAGE_SIZE;
  } catch (error) {
    if (mine !== generation) return;
    if (!append) $('list').replaceChildren();
    notice(error.message);
  } finally {
    $('more').disabled = false;
  }
}

function card(item) {
  const box = el('article', '', 'card');
  const details = [
    KINDS[item.kind] ?? item.kind,
    SCREENS[item.screen],
    new Date(item.created_at).toLocaleString('ko-KR'),
    `앱 ${item.app_version}`,
    item.platform,
  ].filter(Boolean).join(' · ');
  box.append(el('p', details, 'meta'), el('p', item.message, 'message'));

  const status = el('select');
  for (const [value, label] of STATUSES) status.append(new Option(label, value));
  status.value = item.status;
  const statusLabel = el('label', '진행 상태');
  statusLabel.append(status);

  const reply = el('textarea');
  reply.rows = 3;
  reply.maxLength = 1000;
  reply.value = item.reply ?? '';
  const replyLabel = el('label', '답변 (비워 두면 답변 없음)');
  replyLabel.append(reply);

  const save = el('button', '저장', 'button');
  save.type = 'button';
  const result = el('span', '', 'meta');
  result.setAttribute('role', 'status');
  save.addEventListener('click', async () => {
    save.disabled = true;
    result.textContent = '저장하는 중';
    try {
      await rpc('admin_answer_feedback', {
        p_id: item.id,
        p_status: status.value,
        p_reply: reply.value,
      });
      item.status = status.value;
      item.reply = reply.value;
      result.textContent = '저장했어요';
    } catch (error) {
      result.textContent = error.message;
    } finally {
      save.disabled = false;
    }
  });
  const actions = el('div', '', 'actions');
  actions.append(save, result);
  box.append(statusLabel, replyLabel, actions);
  return box;
}

$('setup').addEventListener('submit', (event) => {
  event.preventDefault();
  const key = $('key').value.trim();
  $('key').value = '';
  if (isSecretKey(key)) {
    notice('비밀 키는 넣으면 안 돼요. publishable(anon) 키를 넣어 주세요.');
    return;
  }
  localStorage.setItem(KEY_NAME, key);
  notice('');
  show('login');
});

$('login').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  notice('');
  try {
    const session = await post('/auth/v1/token?grant_type=password', {
      email: $('email').value.trim(),
      password: $('password').value,
    });
    token = session.access_token;
    $('password').value = '';
    if (!(await rpc('is_app_admin', {}))) {
      signedOut();
      notice('운영자로 등록되지 않은 계정이에요. Supabase의 app_admin에 등록해 주세요.');
      return;
    }
    show('board');
    await load(false);
  } catch (error) {
    token = null;
    notice(error.message);
  } finally {
    button.disabled = false;
  }
});

$('forget').addEventListener('click', () => {
  localStorage.removeItem(KEY_NAME);
  notice('');
  show('setup');
});

$('logout').addEventListener('click', async () => {
  try {
    await post('/auth/v1/logout?scope=local', {});
  } catch {
    // The token is dropped below either way.
  }
  signedOut();
});

for (const [value, label] of [...STATUSES, [null, '전체']]) {
  const chip = el('button', label);
  chip.type = 'button';
  chip.setAttribute('aria-pressed', String(value === filter));
  chip.addEventListener('click', () => {
    filter = value;
    for (const other of $('filters').children) {
      other.setAttribute('aria-pressed', String(other === chip));
    }
    load(false);
  });
  $('filters').append(chip);
}

$('reload').addEventListener('click', () => load(false));
$('more').addEventListener('click', () => load(true));

show(localStorage.getItem(KEY_NAME) ? 'login' : 'setup');
