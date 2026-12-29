// "Booking products" tab of the operator page. Uses rpc, el, notice and $ from admin.js; the
// server checks on every call that the account is in app_admin. SPOTS comes from spots.js.
// Product names and addresses are inserted as text (never as HTML).
'use strict';

const ONOFF = [[null, '전체'], [true, '켜짐'], [false, '꺼짐']];
const spotNames = new Map(SPOTS.map(([id, , name]) => [id, name]));
const spotByLabel = new Map(SPOTS.map(([id, region, name]) => [`${name} (${region})`, { id, region }]));

const PAGE = 1000; // The server returns at most this many rows per request.
const SHOWN = 100;

let offers = [];
let brandLabels = new Map();
let onoff = null;
let productRun = 0; // Drops answers of a request that is no longer wanted.

function clearProducts() {
  productRun += 1;
  offers = [];
  $('products').replaceChildren();
  $('add-result').textContent = '';
}

async function allOffers() {
  const rows = [];
  for (let offset = 0; ; offset += PAGE) {
    const page = await rpc(`admin_affiliate_offers?limit=${PAGE}&offset=${offset}`, {});
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
}

async function loadProducts() {
  const mine = ++productRun;
  $('products').replaceChildren(el('p', '불러오는 중', 'meta'));
  try {
    const [brands, rows] = [
      await rpc('admin_affiliate_brands', {}),
      await allOffers(),
    ];
    if (mine !== productRun) return;
    notice('');
    brandLabels = new Map(brands.map((b) => [b.brand, b.label]));
    const select = $('add-brand');
    select.replaceChildren(...brands.map((b) => new Option(`${b.label} (${b.hosts.join(', ')})`, b.brand)));
    offers = rows;
    renderProducts();
  } catch (error) {
    if (mine !== productRun) return;
    $('products').replaceChildren();
    notice(error.message);
  }
}

function renderProducts() {
  const words = $('product-search').value.trim().toLowerCase();
  const shown = offers.filter((o) => {
    if (onoff !== null && o.enabled !== onoff) return false;
    const text = `${o.title} ${o.region_id} ${spotNames.get(o.spot_ref) ?? ''} ${brandLabels.get(o.brand) ?? o.brand}`;
    return text.toLowerCase().includes(words);
  });
  const on = offers.filter((o) => o.enabled).length;
  $('product-count').textContent = `전체 ${offers.length}개 · 켜짐 ${on}개 · 조건에 맞는 것 ${shown.length}개`
    + (shown.length > SHOWN ? ` (앞의 ${SHOWN}개만 보여요. 검색으로 좁혀 주세요)` : '');
  $('products').replaceChildren(...shown.slice(0, SHOWN).map(productCard));
}

/** yyyy-MM-dd in Korea time, or ''. */
function dayOf(iso) {
  return iso ? new Date(new Date(iso).getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10) : '';
}

function productCard(offer) {
  const box = el('article', '', 'card');
  const place = offer.spot_ref ? spotNames.get(offer.spot_ref) ?? offer.spot_ref : '지역 전체';
  const details = [
    brandLabels.get(offer.brand) ?? offer.brand,
    offer.region_id,
    place,
    `최근 30일 클릭 ${offer.clicks}`,
  ].join(' · ');
  box.append(el('p', details, 'meta'), el('p', offer.title, 'message'), el('p', offer.source_url, 'meta'));
  if (offer.valid_until && new Date(offer.valid_until) < new Date()) {
    box.append(el('p', '종료일이 지나 앱에 보이지 않아요.', 'notice'));
  }

  const enabled = el('input');
  enabled.type = 'checkbox';
  enabled.checked = offer.enabled;
  const enabledLabel = el('label', '', 'check');
  enabledLabel.append(enabled, ' 앱에 표시');

  const until = el('input');
  until.type = 'date';
  until.value = dayOf(offer.valid_until);
  const untilLabel = el('label', '표시 종료일 (비우면 계속)');
  untilLabel.append(until);

  const save = el('button', '저장', 'button');
  save.type = 'button';
  const result = el('span', '', 'meta');
  result.setAttribute('role', 'status');
  save.addEventListener('click', async () => {
    save.disabled = true;
    result.textContent = '저장하는 중';
    // Unchanged dates are sent back as they were, so saving does not move them.
    const validUntil = until.value === dayOf(offer.valid_until)
      ? offer.valid_until
      : until.value ? `${until.value}T23:59:59+09:00` : null;
    try {
      await rpc('admin_set_affiliate_offer', {
        p_id: offer.id,
        p_enabled: enabled.checked,
        p_valid_until: validUntil,
      });
      offer.enabled = enabled.checked;
      offer.valid_until = validUntil;
      result.textContent = '저장했어요';
    } catch (error) {
      result.textContent = error.message;
    } finally {
      save.disabled = false;
    }
  });
  const actions = el('div', '', 'actions');
  actions.append(save, result);
  box.append(enabledLabel, untilLabel, actions);
  return box;
}

function showTab(name) {
  for (const tab of ['feedback', 'catalog']) {
    $(`view-${tab}`).hidden = tab !== name;
    $(`tab-${tab}`).setAttribute('aria-pressed', String(tab === name));
  }
}

$('tab-feedback').addEventListener('click', () => showTab('feedback'));
$('tab-catalog').addEventListener('click', () => {
  showTab('catalog');
  loadProducts();
});

for (const [value, label] of ONOFF) {
  const chip = el('button', label);
  chip.type = 'button';
  chip.setAttribute('aria-pressed', String(value === onoff));
  chip.addEventListener('click', () => {
    onoff = value;
    for (const other of $('product-filters').children) {
      other.setAttribute('aria-pressed', String(other === chip));
    }
    renderProducts();
  });
  $('product-filters').append(chip);
}

$('product-search').addEventListener('input', renderProducts);
$('product-reload').addEventListener('click', loadProducts);

$('spot-list').append(...[...spotByLabel.keys()].map((label) => new Option(label)));
$('add-spot').addEventListener('change', () => {
  const spot = spotByLabel.get($('add-spot').value);
  if (spot) $('add-region').value = spot.region;
});

$('add').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = event.submitter;
  const result = $('add-result');
  const typed = $('add-spot').value.trim();
  const spot = spotByLabel.get(typed);
  if (typed && !spot) {
    result.textContent = '장소는 목록에서 골라 주세요. 지역 전체라면 비워 두세요.';
    return;
  }
  button.disabled = true;
  result.textContent = '추가하는 중';
  try {
    await rpc('admin_add_affiliate_offer', {
      p_brand: $('add-brand').value,
      p_region: $('add-region').value.trim(),
      p_spot_ref: spot?.id ?? null,
      p_title: $('add-title').value,
      p_url: $('add-url').value,
    });
    $('add').reset();
    result.textContent = '추가했어요. 꺼진 상태이니 확인한 뒤 "앱에 표시"를 켜 주세요.';
    await loadProducts();
  } catch (error) {
    result.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});
