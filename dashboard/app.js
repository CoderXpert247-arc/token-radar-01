(function () {
'use strict';
var DATA = window.RADAR;
function byId(id) { return document.getElementById(id); }
var app = byId('screen');
var main = byId('board');
var state = {
q: '', category: 'all', chain: 'all', tab: 'pre', sort: 'rank', dir: 1, selected: null, tier: 'all',
plan: DATA ? {
deposit: DATA.plan.deposit,
drop: DATA.plan.drop_share,
weeks: DATA.plan.horizon_weeks,
wage: DATA.plan.wage
} : null
};
var bySlug = {};
if (DATA) DATA.rows.concat(DATA.live || []).forEach(function (r) { bySlug[r.slug] = r; });
var recomputed = 0;
// The value model, recomputed here from the snapshot's own figures: implied = tvl_usd x base x size x age x growth.
if (DATA) {
var M = DATA.model, E = DATA.evidence;
function r4(x) { return Math.round(x * 10000) / 10000; }
DATA.rows.forEach(function (r) {
var pct = Math.min(M.growth_cap, Math.max(M.growth_floor, isFinite(r.change_7d) ? r.change_7d : 0));
var age = r.age_days == null ? M.unknown_age_days : r.age_days;
var mat = M.maturity_floor + Math.min(Math.max(age, 0), M.maturity_days) / M.maturity_days * M.maturity_range;
var size = Math.exp(E.size_slope_raw * (Math.log(Math.max(1, r.tvl_usd)) - E.size_center_raw));
var grow = 1 + (pct / 100) * E.growth_weight;
var v = Math.max(1, Math.round(r.tvl_usd * r4(E.base) * r4(size) * r4(mat) * r4(grow)));
if (v === r.implied_value_usd) recomputed++;
});
}
function sealText() {
if (!DATA) return '';
var covered = DATA.rows.filter(function (r) { return r.watchlist; }).length;
var watch = covered === DATA.watchlist_size ? '' : ' watchlist ' + covered + ' of ' + DATA.watchlist_size;
return DATA.copy.seal.replace(DATA.board_size + ' of ' + DATA.board_size, recomputed + ' of ' + DATA.board_size) + watch;
}
function fmtUsd(n) {
if (n === null || n === undefined || !isFinite(n)) return 'n/a';
var sign = n < 0 ? '-' : '';
n = Math.abs(n);
if (n >= 1e9) return sign + '$' + (n / 1e9).toFixed(2) + 'B';
if (n >= 1e6) return sign + '$' + (n / 1e6).toFixed(1) + 'M';
if (n >= 1e3) return sign + '$' + Math.round(n / 1e3) + 'K';
return sign + '$' + Math.round(n);
}
function fmtCash(n) {
if (!isFinite(n)) return 'n/a';
var sign = n < 0 ? '-' : '';
return sign + '$' + Math.round(Math.abs(n)).toLocaleString('en-US');
}
function fmtSigned(n) { return (n >= 0 ? '+' : '') + fmtCash(n); }
function fmtCents(n) {
if (!isFinite(n)) return 'n/a';
var sign = n < 0 ? '-' : '';
return sign + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function fmtPct(n) {
if (n === null || n === undefined || !isFinite(n)) return 'n/a';
return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
}
function fmtAge(days) {
if (days === null || days === undefined) return 'unknown';
if (days >= 365) return (days / 365).toFixed(1) + 'y';
return Math.max(0, Math.round(days)) + 'd';
}
function fmtMiss(n) { return n.toFixed(1) + 'x'; }
function fmtBrier(n) { return n.toFixed(4); }
function fmtOdds(n) { return Math.round(n * 100) + '%'; }
function el(tag, attrs) {
var node = document.createElement(tag);
if (attrs) {
Object.keys(attrs).forEach(function (k) {
if (k === 'class') node.className = attrs[k];
else if (k === 'text') node.textContent = attrs[k];
else if (k === 'html') node.innerHTML = attrs[k];
else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
});
}
for (var i = 2; i < arguments.length; i++) {
var child = arguments[i];
if (child === null || child === undefined) continue;
if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
else node.appendChild(child);
}
return node;
}
function verdictOfPlan(r, weeks, deposit) {
var p = state.plan;
var share = deposit / (deposit + DATA.plan.farmer_pool);
var pool = r.implied_value_usd * r.odds * p.drop * share;
var gas = (r.tx_one_off + r.tx_per_week * weeks) * r.fee_per_tx;
var hours = r.hours_one_off + r.hours_per_week * weeks;
var interest = deposit * DATA.plan.t_bill * weeks / 52;
var cost = gas + hours * p.wage + interest;
var net = pool - cost;
var per = hours > 0 ? net / hours : 0;
return {
call: net <= 0 ? 'SKIP' : per >= p.wage ? 'FARM' : 'MARGINAL',
pool: pool, gas: gas, hours: hours, interest: interest, cost: cost, net: net, per: per,
tx: r.tx_one_off + r.tx_per_week * weeks
};
}
function rowVerdict(r) { return verdictOfPlan(r, state.plan.weeks, state.plan.deposit); }
function planSum(r, v) { return r.farm_steps.length + ' steps, ' + Math.round(v.hours * 60) + ' min, ' + v.tx + ' fees'; }
function planCounts() {
var c = { FARM: 0, MARGINAL: 0, SKIP: 0 };
DATA.rows.forEach(function (r) { c[rowVerdict(r).call]++; });
return c;
}
function matches(r) {
if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
var q = state.q.trim().toLowerCase();
if (!q) return true;
var hay = [r.name, r.slug, r.category || '', (r.chains || []).join(' ')].join(' ').toLowerCase();
return hay.indexOf(q) >= 0;
}
function sortedRows() {
var list = DATA.rows.filter(matches);
if (state.tier !== 'all') {
list = list.filter(function (r) { return rowVerdict(r).call === state.tier; });
}
var key = state.sort;
return list.sort(function (a, b) {
var av, bv;
if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
else if (key === 'odds') { av = a.odds; bv = b.odds; }
else if (key === 'net') { av = rowVerdict(a).net; bv = rowVerdict(b).net; }
else if (key === 'launch') { av = rowVerdict(a).pool; bv = rowVerdict(b).pool; }
else if (key === 'per') { av = rowVerdict(a).per; bv = rowVerdict(b).per; }
else if (key === 'implied') { av = a.implied_value_usd; bv = b.implied_value_usd; }
else { av = a.rank; bv = b.rank; }
if (av < bv) return -state.dir;
if (av > bv) return state.dir;
return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
});
}
function reading(value, label, tone) {
return el('div', { class: 'reading' + (tone ? ' ' + tone : '') }, el('b', { text: value }), el('span', { text: label }));
}
function readings(c) {
var out = byId('readings');
out.textContent = '';
DATA.copy.rdStats.forEach(function (r) {
out.appendChild(reading(r[0] === null ? String(c.FARM) : r[0], r[1], r[2]));
});
}
function bar() {
var facts = byId('facts');
facts.textContent = '';
[
el('span', { class: 'chip', text: DATA.copy.asOf }),
el('span', { class: 'chip', text: DATA.model_version }),
el('span', { class: 'chip', text: fmtUsd(DATA.floor_usd) + ' watchlist floor' }),
el('span', { class: 'chip cool', text: DATA.copy.sealShort })
].forEach(function (c) { facts.appendChild(c); });
readings(planCounts());
}
function optionSets() {
var all = state.tab === 'live' ? DATA.live : DATA.rows;
return {
categories: Array.from(new Set(all.map(function (r) { return r.category || 'Other'; }))).sort(),
chains: Array.from(new Set(all.reduce(function (acc, r) { return acc.concat(r.chains || []); }, []))).sort()
};
}
var LIVE_KEYS = { name: 1, tvl: 1, growth: 1, mcap: 1, ratio: 1 };
var PRE_KEYS = { rank: 1, name: 1, tvl: 1, growth: 1, age: 1, odds: 1, implied: 1, net: 1, per: 1 };
function controls(shown, total, hint, list) {
var sets = optionSets();
var search = el('input', { type: 'search', id: 'q', placeholder: DATA.copy.qPh, value: state.q, 'aria-label': 'Search the board' });
search.addEventListener('input', function () { state.q = search.value; render(); });
var cat = el('select', { id: 'category', 'aria-label': 'Filter by category' },
el('option', { value: 'all', text: 'All categories' }),
sets.categories.map(function (c) { return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null }); })
);
cat.addEventListener('change', function () { state.category = cat.value; render(); });
var ch = el('select', { id: 'chain', 'aria-label': 'Filter by chain' },
el('option', { value: 'all', text: 'All chains' }),
sets.chains.map(function (c) { return el('option', { value: c, text: c, selected: c === state.chain ? 'selected' : null }); })
);
ch.addEventListener('change', function () { state.chain = ch.value; render(); });
var preBtn = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre' ? 'true' : 'false', text: 'Pre-token ' + DATA.board_size, onclick: function () {
state.tab = 'pre';
state.category = 'all'; state.chain = 'all';
if (!PRE_KEYS[state.sort]) { state.sort = 'rank'; state.dir = 1; }
render();
} });
var liveBtn = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Token already trades ' + DATA.live_size, onclick: function () {
state.tab = 'live';
state.category = 'all'; state.chain = 'all';
if (!LIVE_KEYS[state.sort]) { state.sort = 'mcap'; state.dir = -1; }
render();
} });
var tierLabels = DATA.copy.tiers;
var tierBtns = Object.keys(tierLabels).map(function (t) {
return el('button', { type: 'button', 'aria-pressed': state.tier === t ? 'true' : 'false', 'data-tier': t, disabled: state.tab === 'live' ? '' : null, text: tierLabels[t], onclick: function () { state.tier = t; render(); } });
});
var csvBtn = el('button', { type: 'button', class: 'btn btn-quiet', text: 'CSV', onclick: function () {
downloadBlob(exportRows(false), 'radar-' + DATA.as_of + '.csv', 'text/csv');
} });
var jsonBtn = el('button', { type: 'button', class: 'btn btn-quiet', text: 'JSON', onclick: function () {
downloadBlob(exportRows(true), 'radar-' + DATA.as_of + '.json', 'application/json');
} });
var reset = el('button', { class: 'btn btn-quiet', type: 'button', text: 'Reset', onclick: function () {
state.q = ''; state.category = 'all'; state.chain = 'all'; state.tier = 'all'; render();
} });
var tvl = 0, imp = 0;
(list || []).forEach(function (r) { tvl += r.tvl_usd || 0; imp += r.implied_value_usd || 0; });
var tot = list && list.length ? ', ' + fmtUsd(tvl) + ' TVL' + (imp ? ', ' + fmtUsd(imp) + ' implied' : '') : '';
var count = el('span', { class: 'count', role: 'status', text: shown + ' of ' + total + ' rows' + tot + ', sorted by ' + (DATA.copy.sorts[state.sort] || state.sort) + (state.dir < 0 ? ', high to low' : ', low to high') });
var mix = el('div', { class: 'mix', id: 'mix', role: 'status' });
mixInto(mix, planCounts());
return el('div', { class: 'controls' },
el('div', { class: 'ctl-row' },
el('div', { class: 'field row' }, el('div', { class: 'tabs', role: 'group', 'aria-label': 'Token status' }, preBtn, liveBtn)),
el('div', { class: 'field row' }, el('div', { class: 'tabs tiers', role: 'group', 'aria-label': 'Verdict tier' }, tierBtns)),
el('div', { class: 'field row' }, csvBtn, jsonBtn),
mix,
el('span', { class: 'count hintline', text: (hint || '').replace(/^.\s/, '') })
),
el('div', { class: 'ctl-row' },
el('div', { class: 'field search' }, search),
el('div', { class: 'field' }, cat),
el('div', { class: 'field' }, ch),
el('div', { class: 'field row' }, reset),
count
)
);
}
var EXPORT_COLS = [
['rank', function (r) { return r.rank; }],
['protocol', function (r) { return r.name; }],
['farm_plan', function (r) { return r.farm_plan; }],
['tvl', function (r) { return fmtUsd(r.tvl_usd); }],
['d7_pct', function (r) { return fmtPct(r.change_7d); }],
['no_token_for', function (r) { return fmtAge(r.age_days); }],
['farm_odds', function (r) { return fmtOdds(r.odds); }],
['implied_value', function (r) { return fmtUsd(r.implied_value_usd); }],
['if_it_launches', function (r, v) { return fmtCents(v.pool); }],
['verdict', function (r, v) { return v.call; }],
['net', function (r, v) { return fmtSigned(v.net); }],
['net_per_hour', function (r, v) { return fmtCash(v.per); }],
['cost', function (r, v) { return fmtCents(v.cost); }],
['hours', function (r, v) { return v.hours.toFixed(2); }]
];
function exportRows(asJson) {
var objs = sortedRows().map(function (r) {
var v = rowVerdict(r);
var o = {};
EXPORT_COLS.forEach(function (c, i) { o[c[0]] = c[1](r, v); });
return o;
});
if (asJson) return JSON.stringify(objs, null, 1);
var keys = EXPORT_COLS.map(function (c) { return c[0]; });
return [keys.join(',')].concat(objs.map(function (o) {
return keys.map(function (k) {
var s = String(o[k]);
return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}).join(',');
})).join('\n');
}
function downloadBlob(content, name, mime) {
var url = URL.createObjectURL(new Blob([content], { type: mime }));
var a = el('a', { href: url, download: name });
document.body.appendChild(a);
a.click();
a.remove();
setTimeout(function () { URL.revokeObjectURL(url); }, 0);
}
function setPlan(id, v) {
if (id === 'p-deposit') state.plan.deposit = v;
else if (id === 'p-drop') state.plan.drop = v / 100;
else if (id === 'p-weeks') state.plan.weeks = v;
else state.plan.wage = v;
updatePlan();
}
function planStrip() {
var p = state.plan;
function slider(id, label, min, max, step, value, fmt) {
var input = el('input', { type: 'range', id: id, min: String(min), max: String(max), step: String(step), value: String(value), 'aria-label': label });
var out = el('output', { for: id, text: fmt(value) });
input.addEventListener('input', function () {
var v = Number(input.value);
out.textContent = fmt(v);
setPlan(id, v);
});
input.addEventListener('change', function () { render(); });
return el('div', { class: 'range-field' },
el('label', { for: id, text: label }),
el('div', { class: 'range-row' }, input, out)
);
}
var money = function (v) { return '$' + Number(v).toLocaleString('en-US'); };
var fields = el('div', { class: 'plan-fields' },
slider('p-deposit', 'Deposit', 100, 10000, 100, p.deposit, money),
slider('p-drop', 'Share of the drop', 0.5, 10, 0.5, Math.round(p.drop * 1000) / 10, function (v) { return v + '%'; }),
slider('p-weeks', 'Horizon', 4, 26, 1, p.weeks, function (v) { return v + ' weeks'; }),
slider('p-wage', 'Wage per hour', 10, 100, 5, p.wage, function (v) { return '$' + v + '/h'; })
);
return el('div', { class: 'plan' }, fields);
}
function mixInto(node, c) {
node.textContent = '';
[
el('b', { class: 'f', text: String(c.FARM) }), el('span', { text: 'farm' }),
el('b', { class: 'm', text: String(c.MARGINAL) }), el('span', { text: 'marginal' }),
el('b', { class: 's', text: String(c.SKIP) }), el('span', { text: 'skip' })
].forEach(function (n) { node.appendChild(n); });
}
function updatePlan() {
var c = planCounts();
var mix = byId('mix');
if (mix) mixInto(mix, c);
readings(c);
var cells = document.querySelectorAll('td[data-verdict]');
for (var i = 0; i < cells.length; i++) {
var cell = cells[i];
var row = bySlug[cell.getAttribute('data-verdict')];
if (!row) continue;
var v = rowVerdict(row);
var chip = cell.querySelector('.call');
chip.textContent = v.call;
chip.className = 'call call-' + v.call.toLowerCase();
var net = cell.querySelector('.net');
net.textContent = fmtSigned(v.net);
net.className = 'net ' + (v.net >= 0 ? 'grow-pos' : 'grow-neg');
var psum = cell.querySelector('.psum');
if (psum) psum.textContent = v.hours.toFixed(2) + ' h, ' + fmtCents(v.cost);
var trow = cell.closest('tr');
if (trow) {
var netCol = trow.querySelector('td.per-hour');
if (netCol) netCol.textContent = fmtCash(v.per);
var gist = trow.querySelector('.gist');
if (gist) gist.textContent = planSum(row, v);
}
}
}
function th(key, label, numeric) {
var active = state.sort === key;
return el('th', { scope: 'col', class: (numeric ? 'num' : '') + (key === 'implied' ? ' imp' : '') || null, 'aria-sort': active ? (state.dir < 0 ? 'descending' : 'ascending') : 'none' },
el('button', { type: 'button', onclick: function () {
if (active) state.dir = -state.dir; else { state.sort = key; state.dir = key === 'rank' || key === 'name' ? 1 : -1; }
render();
} }, label, active ? el('span', { class: 'sort', 'aria-hidden': 'true', text: state.dir < 0 ? '▼' : '▲' }) : null)
);
}
function boardTable() {
var list = sortedRows();
var maxP = DATA.rows.reduce(function (m, r) { return Math.max(m, r.p75); }, 1);
var head = controls(list.length, DATA.board_size, DATA.copy.hint, list);
if (list.length === 0) return el('div', { class: 'panel' }, head, emptyMessage());
var tbody = el('tbody');
list.forEach(function (r) {
var g = r.change_7d;
var gClass = g === null ? 'grow-flat' : g > 0 ? 'grow-pos' : g < 0 ? 'grow-neg' : 'grow-flat';
var v = rowVerdict(r);
var chains = (r.chains || []).slice(0, 2).join(', ') + ((r.chains || []).length > 2 ? ' +' + (r.chains.length - 2) : '');
var tr = el('tr', {
class: r.rank === 1 ? 'p1' : r.rank <= 3 ? 'p23' : null,
'aria-selected': state.selected === r.slug ? 'true' : 'false',
tabindex: '0',
onclick: function () { openDetail(r.slug); },
onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
},
el('td', null, el('div', { class: 'name' },
el('b', { text: r.name }),
el('span', { class: 'sub' },
el('span', { class: 'rk' + (r.rank === 1 ? ' rk-first' : r.rank <= 3 ? ' rk-podium' : ''), text: '#' + r.rank }),
el('span', { class: 'tag ' + (r.watchlist ? 'tag-wl' : 'tag-early'), text: r.watchlist ? 'watchlist' : 'early find' }),
el('span', { text: r.category || 'Other' }),
el('span', { text: chains || 'chain unlisted' })
)
)),
el('td', { class: 'plan-cell' },
el('span', { class: 'venue', text: r.venue }),
el('span', { class: 'gist', text: planSum(r, v) })
),
el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
el('td', { class: 'num ' + gClass },
el('span', { text: fmtPct(g) }),
g === null ? null : el('span', { class: 'gbar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.min(100, Math.round(Math.abs(g) * 4)) + '%' }))
),
el('td', { class: 'num' + (r.age_days === null ? ' age-unknown' : ''), text: fmtAge(r.age_days) }),
el('td', { class: 'num cool odds' },
el('span', { text: fmtOdds(r.odds) }),
el('span', { class: 'meter', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.round(r.odds * 100) + '%' }))
),
el('td', { class: 'num imp' }, el('div', { class: 'value' },
el('b', { text: fmtUsd(r.implied_value_usd) }),
el('span', { class: 'band', text: '#' + r.rank + ' / ' + r.rank_lo + '-' + r.rank_hi }),
el('span', { class: 'band', text: fmtUsd(r.p25) + ' to ' + fmtUsd(r.p75) }),
el('span', { class: 'vbar', 'aria-hidden': 'true' }, el('i', { style: 'left:' + Math.round(100 * r.p25 / maxP) + '%;width:' + Math.max(2, Math.round(100 * (r.p75 - r.p25) / maxP)) + '%' }))
)),
el('td', { class: 'num launch', text: fmtCents(v.pool) }),
el('td', { class: 'verdict', 'data-verdict': r.slug },
el('span', { class: 'call call-' + v.call.toLowerCase(), text: v.call }),
el('span', { class: 'net ' + (v.net >= 0 ? 'grow-pos' : 'grow-neg'), text: fmtSigned(v.net) }),
el('span', { class: 'psum', text: v.hours.toFixed(2) + ' h, ' + fmtCents(v.cost) })
),
el('td', { class: 'num per-hour', text: fmtCash(v.per) })
);
tbody.appendChild(tr);
});
return el('div', { class: 'panel' },
head,
planStrip(),
formulaBar(),
el('div', { class: 'table-wrap' },
el('table', { class: 'ledger' },
el('thead', null, el('tr', null,
th('name', 'Protocol'), el('th', { scope: 'col', text: 'Farm plan' }), th('tvl', 'TVL', true),
th('growth', '7d', true), th('age', 'No token for', true), th('odds', 'Farm odds', true),
th('implied', 'Implied value', true), th('launch', 'If it launches', true), th('net', 'Verdict', true),
th('per', 'Net/h', true)
)),
tbody
)
)
);
}
function formulaBar() {
return el('div', { class: 'fbar' },
el('span', { class: 'flabel', text: 'Formula' }),
el('span', { class: 'formula', html: DATA.copy.formula })
);
}
function sortedLive() {
var list = DATA.live.filter(matches);
var key = state.sort;
return list.sort(function (a, b) {
var av, bv;
if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
else if (key === 'ratio') { av = a.mcap_to_tvl === null ? Infinity : a.mcap_to_tvl; bv = b.mcap_to_tvl === null ? Infinity : b.mcap_to_tvl; }
else { av = a.mcap_usd === null ? -Infinity : a.mcap_usd; bv = b.mcap_usd === null ? -Infinity : b.mcap_usd; }
if (av < bv) return -state.dir;
if (av > bv) return state.dir;
return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
});
}
function liveTable() {
var list = sortedLive();
var head = controls(list.length, DATA.live.length, '', list);
if (list.length === 0) return el('div', { class: 'panel' }, head, emptyMessage());
var tbody = el('tbody');
list.forEach(function (r) {
var g = r.change_7d;
var gClass = g === null ? 'grow-flat' : g > 0 ? 'grow-pos' : g < 0 ? 'grow-neg' : 'grow-flat';
tbody.appendChild(el('tr', {
'aria-selected': state.selected === r.slug ? 'true' : 'false',
tabindex: '0',
onclick: function () { openDetail(r.slug); },
onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
},
el('td', null, el('div', { class: 'name' },
el('b', { text: r.name }),
el('span', { class: 'sub' },
el('span', { class: 'tag tag-live', text: 'already trades' }),
el('span', { text: r.category || 'Other' }),
el('span', { text: (r.chains || []).join(', ') || 'chain unlisted' })
)
)),
el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
el('td', { class: 'num ' + gClass, text: fmtPct(g) }),
el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
el('td', { class: 'num cool', text: r.mcap_to_tvl === null ? 'n/a' : r.mcap_to_tvl + 'x' })
));
});
return el('div', { class: 'panel' },
head,
el('div', { class: 'table-wrap' },
el('table', { class: 'ledger' },
el('caption', { class: 'caption', text: DATA.copy.liveCaption }),
el('thead', null, el('tr', null,
th('name', 'Protocol'), th('tvl', 'TVL', true),
th('growth', '7d', true), th('mcap', 'Market cap', true),
th('ratio', 'Mcap/TVL', true)
)),
tbody
)
)
);
}
function emptyMessage() {
return el('div', { class: 'empty' },
el('h2', { text: DATA.copy.emptyH }),
el('p', { text: DATA.copy.emptyP }),
el('button', { class: 'btn btn-primary', type: 'button', text: 'Clear filters', onclick: function () {
state.q = ''; state.category = 'all'; state.chain = 'all'; state.tier = 'all'; render();
} })
);
}
function errorState() {
main.setAttribute('aria-busy', 'false');
app.textContent = '';
app.appendChild(el('div', { class: 'panel empty' },
el('h2', { text: DATA.copy.errH }),
el('p', { text: DATA.copy.errP })
));
}
function etable(head, rows) {
return el('table', { class: 'etab' },
el('thead', null, el('tr', null, head.map(function (h, i) {
return el('th', { scope: 'col', class: i ? 'num' : null, text: h });
}))),
el('tbody', null, rows)
);
}
function outcome(i, kept) {
var text = i === 0 ? 'baseline' : kept ? 'kept' : 'not kept';
return el('td', null, el('span', { class: 'out ' + (i === 0 || kept ? 'kept' : 'dropped'), text: text }));
}
function evidenceSection() {
var e = DATA.evidence;
var o = DATA.odds;
var valueRows = e.terms.map(function (t, i) {
return el('tr', null,
el('td', { text: t.term }),
el('td', { class: 'num', text: fmtMiss(t.loo) }),
el('td', { class: 'num', text: fmtMiss(t.walk) }),
el('td', { class: 'num', text: t.sign_holds ? '+' : '−' }),
outcome(i, t.kept)
);
});
var oddsRows = o.terms.map(function (t, i) {
return el('tr', null,
el('td', { text: t.term }),
el('td', { class: 'num', text: fmtBrier(t.loo) }),
el('td', { class: 'num', text: fmtBrier(t.walk) }),
el('td', { class: 'num', text: t.sign_holds ? '+' : '−' }),
outcome(i, t.kept)
);
});
return el('section', { class: 'panel section' },
el('h2', { text: DATA.copy.evidH }),
el('div', { class: 'evidence-grid' },
el('div', { class: 'ecard' },
el('h3', { text: DATA.copy.valueTitle }),
etable(['Term', 'LOO miss', 'Walk-forward miss', 'Sign holds', 'Outcome'], valueRows),
el('p', { class: 'note', text: DATA.copy.valueNote })
),
el('div', { class: 'ecard' },
el('h3', { text: DATA.copy.oddsTitle }),
etable(['Term', 'Ten-fold Brier', 'Walk-forward Brier', 'Sign holds', 'Outcome'], oddsRows),
el('p', { class: 'note', text: DATA.copy.oddsNote })
)
)
);
}
var TONES = ['accent', 'cool', 'ok'];
var pageBar = el('div', { class: 'abar', 'aria-hidden': 'true' }, DATA.lanes.map(function (l, i) {
return el('i', { style: 'flex-grow:' + l.count + ';background:var(--color-' + TONES[i % TONES.length] + ')' });
}));
function accountingSection() {
var groups = [];
var totals = {};
DATA.lanes.forEach(function (l) {
if (!totals[l.group]) { totals[l.group] = 0; groups.push(l.group); }
totals[l.group] += l.count;
});
var chips = [];
groups.forEach(function (g) {
chips.push(el('span', { class: 'lg', text: g + ' ' + totals[g] }));
DATA.lanes.filter(function (l) { return l.group === g; }).forEach(function (l) {
chips.push(el('span', { class: 'lchip' }, el('b', { text: String(l.count) }), el('span', { text: l.label })));
});
});
chips.push(el('span', { class: 'lchip total' },
el('b', { text: String(DATA.protocol_count) }),
el('span', { text: DATA.copy.laneNote })));
var checks = el('div', { class: 'pills band-checks' }, DATA.checks.map(function (c) {
return el('span', { class: 'pill' + (c.ok ? '' : ' bad') },
el('span', { class: 'tick', 'aria-hidden': 'true', text: c.ok ? '✓' : '×' }),
el('b', { text: c.label }),
el('span', { text: c.label === 'seal' ? sealText().replace('seal ', '') : c.detail }));
}));
return [el('section', { class: 'panel section' },
el('h2', { text: DATA.copy.acctH }),
el('p', { class: 'sub', text: DATA.copy.acctSub }),
el('div', { class: 'lchips' }, chips),
el('div', { html: DATA.copy.rangeCard })
), checks];
}
var detail = el('div', { class: 'detail-page', id: 'detail', 'aria-labelledby': 'detail-title', hidden: '' });
function closeDetail() {
detail.hidden = true;
state.selected = null;
render();
}
document.addEventListener('keydown', function (e) {
if (e.key === 'Escape' && !detail.hidden) closeDetail();
});
function splitStep(s) {
var at = s.indexOf(' Cost: ');
if (at < 0) return { text: s, cost: '', time: '' };
var rest = s.slice(at + 7);
var tAt = rest.indexOf('. Time: ');
if (tAt < 0) return { text: s.slice(0, at), cost: rest.replace(/\.$/, ''), time: '' };
return { text: s.slice(0, at), cost: rest.slice(0, tAt), time: rest.slice(tAt + 8).replace(/\.$/, '') };
}
function eqCell(label, value, model, final) {
return el('div', { class: 'cell' + (model ? ' model' : '') + (final ? ' final' : '') },
el('span', { text: label }), el('b', { text: value }));
}
function record(term, value) {
return el('div', null, el('dt', { text: term }), el('dd', { text: value }));
}
function openDetail(slug) {
var row = bySlug[slug];
if (!row) return;
if (row.rank == null) return liveDetail(slug);
state.selected = slug;
var v = rowVerdict(row);
var p = state.plan;
var steps = row.farm_steps.map(function (s, i) {
var part = splitStep(s);
return el('li', null,
el('span', { class: 'step-n', text: String(i + 1) }),
el('div', { class: 'step-body' },
el('p', { text: part.text }),
(part.cost || part.time) ? el('div', { class: 'step-meta' },
part.cost ? el('span', { class: 'cost', text: part.cost }) : null,
part.time ? el('span', { class: 'time', text: part.time }) : null
) : null
)
);
});
detail.textContent = '';
detail.appendChild(el('div', { class: 'detail-head' },
el('div', null,
el('h2', { id: 'detail-title', text: row.name }),
el('div', { class: 'byline' },
el('span', { class: 'rankline', text: 'rank ' + row.rank + ' of ' + DATA.board_size }),
el('span', { text: DATA.copy.sealShort }),
el('span', { text: row.category || 'Other' }),
el('span', { text: (row.chains || []).join(', ') || 'chain unlisted' }),
el('span', { class: 'tag ' + (row.watchlist ? 'tag-wl' : 'tag-early'), text: row.watchlist ? 'watchlist' : 'early find' })
)
),
el('button', { class: 'btn btn-quiet', type: 'button', id: 'back', 'aria-label': 'Back to the board', text: '← Board', onclick: closeDetail })
));
detail.appendChild(el('div', { class: 'detail-cols' },
el('div', { class: 'detail-col' },
el('section', { class: 'detail-section' },
el('h3', { text: DATA.copy.verdictH }),
el('div', { class: 'plan-line', text: DATA.copy.planLine.replace('{0}', fmtCash(p.deposit)).replace('{1}', Math.round(p.drop * 1000) / 10).replace('{2}', p.weeks).replace('{3}', p.weeks * 7).replace('{4}', fmtCash(p.wage)).replace('{5}', (DATA.plan.t_bill * 100).toFixed(1)) }),
el('div', { class: 'equation' },
eqCell('Farm odds', fmtOdds(row.odds), true, false),
eqCell('Pool to you', fmtCents(v.pool), true, false),
eqCell('Fees, ' + v.tx + ' tx', fmtCents(v.gas), false, false),
eqCell('Hours', v.hours.toFixed(2) + ' h', false, false),
eqCell('Work at ' + fmtCash(p.wage) + '/h', fmtCents(v.hours * p.wage), false, false),
eqCell('T-bill interest', fmtCents(v.interest), false, false),
eqCell('Cost', fmtCents(v.cost), false, false),
eqCell('Net', fmtSigned(v.net), false, true)
),
el('p', { class: 'basis', text: DATA.copy.poolBasis }),
el('p', { class: 'basis', text: DATA.copy.tieA + fmtUsd(Math.max(1, Math.round(row.tvl_usd * row.base_multiple * row.size_multiplier * row.maturity_multiplier * row.growth_multiplier))) + DATA.copy.tieB + fmtUsd(row.implied_value_usd) + DATA.copy.tieC + row.rank }),
el('p', { class: 'basis', text: DATA.copy.oddsLead + row.odds_line }),
el('p', { class: 'basis', text: row.ladder }),
el('p', { class: 'verdict-line' },
el('span', { class: 'call call-' + v.call.toLowerCase(), text: v.call }),
el('span', { class: 'net ' + (v.net >= 0 ? 'grow-pos' : 'grow-neg'), text: fmtSigned(v.net) + DATA.copy.vLine.replace('{0}', p.weeks).replace('{1}', fmtCash(v.per)).replace('{2}', (v.per >= p.wage ? Math.round(v.per / p.wage) + '× your ' : 'under your ') + fmtCash(p.wage) + '/h wage') })
)
),
el('section', { class: 'detail-section' },
el('h3', { text: DATA.copy.ledgerH }),
el('div', { html: row.ledger }),
el('p', { class: 'basis', text: DATA.copy.ledgerNote })
),
el('section', { class: 'detail-section' },
el('h3', { text: DATA.copy.peersH }),
el('div', { html: row.peers }),
el('p', { class: 'basis', text: DATA.copy.peersNote }),
el('p', { class: 'basis', text: DATA.copy.rejected })
)
),
el('div', { class: 'detail-col' },
el('section', { class: 'detail-section' },
el('h3', { text: DATA.copy.planH }),
el('ol', { class: 'steps' }, steps),
el('p', { class: 'basis', text: DATA.copy.addsUp.replace('{0}', Math.round(v.hours * 60)).replace('{1}', fmtCash(p.wage)).replace('{2}', fmtCents(v.hours * p.wage)).replace('{3}', v.tx).replace('{4}', fmtCents(v.gas)).replace('{5}', fmtCents(v.interest)).replace('{6}', fmtCents(v.cost)) })
),
el('section', { class: 'detail-section' },
el('h3', { text: DATA.copy.sensH }),
el('table', { class: 'etab' },
el('thead', null, el('tr', null,
el('th', { text: 'Deposit \\ Horizon' }),
el('th', { class: 'num', text: '4 wks' }),
el('th', { class: 'num', text: '8 wks' }),
el('th', { class: 'num', text: '12 wks' }),
el('th', { class: 'num', text: '26 wks' })
)),
el('tbody', null, [100, 250, 500, 1000, 2500, 5000, 10000].map(function (d) {
return el('tr', null,
el('td', { text: fmtCash(d) }),
[4, 8, 12, 26].map(function (w) {
var v2 = verdictOfPlan(row, w, d);
return el('td', { class: 'num ' + (v2.net >= 0 ? 'grow-pos' : 'grow-neg'), text: fmtSigned(v2.net).replace('+', '') });
})
);
}),
el('tr', null, el('td', { text: DATA.copy.sensT + fmtCash(p.deposit) }), [4, 8, 12, 26].map(function (w) {
return el('td', { class: 'num grow-neg', text: fmtCents(-(p.deposit * DATA.plan.t_bill * w / 52)) });
})),
el('tr', null, el('td', { text: DATA.copy.sensF }), [4, 8, 12, 26].map(function (w) {
var v2 = verdictOfPlan(row, w, p.deposit);
var sh = p.deposit / (p.deposit + DATA.plan.farmer_pool);
var thp = (v2.gas / (row.implied_value_usd * row.odds * sh)) * 100;
return el('td', { class: 'num ' + (thp <= p.drop * 100 ? 'grow-pos' : 'grow-neg'), text: (thp >= 0.01 ? (thp < 0.1 ? thp.toFixed(2) : thp.toFixed(1)) : thp.toPrecision(1)) + '%' });
}))
),
),
el('p', { class: 'basis', text: DATA.copy.sensA + fmtCash(p.wage) + DATA.copy.sensB })
)
)
)
);
detail.appendChild(el('section', { class: 'detail-section' },
el('h3', { text: DATA.copy.rangeH }),
el('div', { class: 'equation' },
eqCell('p10', fmtUsd(row.p10), true, false),
eqCell('p25', fmtUsd(row.p25), true, false),
eqCell('p75', fmtUsd(row.p75), true, false),
eqCell('p90', fmtUsd(row.p90), true, false),
eqCell('Rank band', row.rank_lo + ' to ' + row.rank_hi, true, true)
),
el('p', { class: 'basis', text: DATA.copy.rangeBasis })
));
detail.appendChild(el('section', { class: 'detail-section' },
el('h3', { text: DATA.copy.recH }),
el('dl', { class: 'record' },
record('Seven-day change', fmtPct(row.change_7d)),
record('Listed', row.listed_text),
record('No token for', fmtAge(row.age_days)),
record('Market cap', 'none on record'),
record('Slug', row.slug),
el('div', { style: 'grid-column: 1 / -1' }, el('dt', { text: DATA.copy.mcapH }),
el('dd', { class: 'plain', text: DATA.copy.recordNote }))
)
));
detail.hidden = false;
window.scrollTo(0, 0);
var back = byId('back');
if (back) back.focus();
}
function liveDetail(slug) {
var r = bySlug[slug];
if (!r) return;
state.selected = slug;
detail.textContent = '';
detail.appendChild(el('div', { class: 'detail-head' },
el('div', null,
el('h2', { id: 'detail-title', text: r.name }),
el('div', { class: 'byline' },
el('span', { class: 'rankline', text: DATA.copy.liveRank }),
el('span', { text: r.category || 'Other' }),
el('span', { text: (r.chains || []).join(', ') || 'chain unlisted' })
)),
el('button', { class: 'btn btn-quiet', type: 'button', id: 'back', 'aria-label': 'Back to the board', text: '← Board', onclick: closeDetail })
));
detail.appendChild(el('section', { class: 'detail-section' },
el('h3', { text: DATA.copy.recH }),
el('dl', { class: 'record' },
record('Total value locked', fmtUsd(r.tvl_usd)),
record('Market cap', r.mcap_usd === null ? 'none on record' : fmtUsd(r.mcap_usd)),
record('Seven-day change', fmtPct(r.change_7d)),
record('Mcap / TVL', r.mcap_to_tvl === null ? 'n/a' : r.mcap_to_tvl + 'x'),
record('Slug', r.slug)
),
el('p', { class: 'basis', text: DATA.copy.liveNote })
));
detail.hidden = false;
window.scrollTo(0, 0);
var back = byId('back');
if (back) back.focus();
}
function render() {
if (!DATA) return;
var active = document.activeElement;
var keepId = active && active.id ? active.id : null;
var keepPos = null;
if (active && typeof active.selectionStart === 'number') keepPos = active.selectionStart;
main.setAttribute('aria-busy', 'false');
app.textContent = '';
app.appendChild(el('div', { class: 'topband' }, evidenceSection(), accountingSection()));
app.appendChild(el('div', { class: 'pagebar' }, pageBar));
if (state.tab === 'live') app.appendChild(liveTable());
else app.appendChild(boardTable());
if (state.selected && detail.hidden) openDetail(state.selected);
if (keepId) {
var again = byId(keepId);
if (again) {
again.focus();
if (keepPos !== null && typeof again.setSelectionRange === 'function') {
try { again.setSelectionRange(keepPos, keepPos); } catch (e) { /* a field that cannot hold a caret */ }
}
}
}
}
if (!DATA) { errorState(); return; }
bar();
[DATA.copy.foot1, DATA.copy.foot2].forEach(function (t) { byId('foot').appendChild(el('p', { text: t })); });
document.body.appendChild(detail);
render();
})();
