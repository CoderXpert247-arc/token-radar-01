// Token Radar's dashboard: reads window.RADAR (written beside dashboard/ by main.ts) and renders
// the ranked board with its held-out evidence and accounting, a farm plan the reader can re-price
// live, sortable columns, a detail view with the model's arithmetic and the farm plan verbatim
// from board.json, and a separate view for protocols whose token already trades. No network:
// every byte it shows arrives in data.js; no fetch, no import, no address.
(function () {
  'use strict';

  var DATA = window.RADAR;
  var app = document.getElementById('screen');
  var main = document.getElementById('board');
  var state = {
    q: '', category: 'all', chain: 'all', tab: 'pre', sort: 'rank', dir: 1, selected: null,
    plan: DATA ? {
      deposit: DATA.plan.deposit,
      drop: DATA.plan.drop_share,
      weeks: DATA.plan.horizon_weeks,
      wage: DATA.plan.wage
    } : null
  };
  var bySlug = {};
  if (DATA) DATA.rows.forEach(function (r) { bySlug[r.slug] = r; });

  // ---------- formatting ----------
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
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function fmtDate(iso) {
    var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var parts = String(iso).split('-');
    if (parts.length !== 3) return String(iso);
    return Number(parts[2]) + ' ' + months[Number(parts[1]) - 1] + ' ' + parts[0];
  }
  function fmtMiss(n) { return n.toFixed(1) + 'x'; }
  function fmtBrier(n) { return n.toFixed(4); }
  function fmtOdds(n) { return Math.round(n * 100) + '%'; }

  // ---------- tiny DOM builder ----------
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

  // ---------- the farm verdict, re-priced from the reader's plan ----------
  // The arithmetic stats.ts verdictOf runs, from the row's own bases, so a slider re-prices rows.
  function rowVerdict(r) {
    var p = state.plan;
    var share = p.deposit / (p.deposit + DATA.plan.farmer_pool);
    var pool = r.implied_value_usd * r.odds * p.drop * share;
    var gas = (r.tx_one_off + r.tx_per_week * p.weeks) * r.fee_per_tx;
    var hours = r.hours_one_off + r.hours_per_week * p.weeks;
    var cost = gas + hours * p.wage;
    var net = pool - cost;
    var per = hours > 0 ? net / hours : 0;
    return {
      call: net <= 0 ? 'SKIP' : per >= p.wage ? 'FARM' : 'MARGINAL',
      pool: pool, gas: gas, hours: hours, cost: cost, net: net, per: per
    };
  }
  function planCounts() {
    var c = { FARM: 0, MARGINAL: 0, SKIP: 0 };
    DATA.rows.forEach(function (r) { c[rowVerdict(r).call]++; });
    return c;
  }

  // ---------- filtering and sorting ----------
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
    var key = state.sort;
    return list.sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else if (key === 'odds') { av = a.odds; bv = b.odds; }
      else if (key === 'net') { av = rowVerdict(a).net; bv = rowVerdict(b).net; }
      else if (key === 'implied') { av = a.implied_value_usd; bv = b.implied_value_usd; }
      else { av = a.rank; bv = b.rank; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  // ---------- bar facts and the head readings ----------
  function reading(value, label, tone) {
    return el('div', { class: 'reading' + (tone ? ' ' + tone : '') }, el('b', { text: value }), el('span', { text: label }));
  }
  function readings(c) {
    var e = DATA.evidence;
    var out = document.getElementById('readings');
    out.textContent = '';
    [
      reading(DATA.watchlist_size + '/' + DATA.watchlist_size, 'watchlist protocols ranked'),
      reading(fmtMiss(e.final_loo) + ' / ' + fmtMiss(e.final_walk), 'held-out miss (flat ' + fmtMiss(e.flat_loo) + ' / ' + fmtMiss(e.flat_walk) + ')', 'cool'),
      reading(Math.round(e.coverage80.share * 100) + '%', 'priced peers inside the 80% band', 'cool'),
      reading(String(c.FARM), 'rows pass the wage test', 'accent')
    ].forEach(function (r) { out.appendChild(r); });
  }
  function bar() {
    var facts = document.getElementById('facts');
    facts.textContent = '';
    [
      el('span', { class: 'chip', text: 'snapshot ' + fmtDate(DATA.as_of) }),
      el('span', { class: 'chip', text: DATA.model_version }),
      el('span', { class: 'chip', text: fmtUsd(DATA.floor_usd) + ' TVL floor' }),
      el('span', { class: 'chip cool', text: 'base ' + DATA.rows[0].base_multiple + 'x mcap/TVL' })
    ].forEach(function (c) { facts.appendChild(c); });
    readings(planCounts());
  }

  // ---------- controls ----------
  function optionSets() {
    var all = DATA.rows.concat(DATA.live);
    return {
      categories: Array.from(new Set(all.map(function (r) { return r.category || 'Other'; }))).sort(),
      chains: Array.from(new Set(all.reduce(function (acc, r) { return acc.concat(r.chains || []); }, []))).sort()
    };
  }
  var LIVE_KEYS = { name: 1, tvl: 1, growth: 1, mcap: 1, ratio: 1 };
  var PRE_KEYS = { rank: 1, name: 1, tvl: 1, growth: 1, age: 1, odds: 1, implied: 1, net: 1 };

  function controls(shown, total) {
    var sets = optionSets();

    var search = el('input', { type: 'search', id: 'q', placeholder: 'name, slug, category or chain', value: state.q, 'aria-label': 'Search the board' });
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
      if (!PRE_KEYS[state.sort]) { state.sort = 'rank'; state.dir = 1; }
      render();
    } });
    var liveBtn = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Token already trades ' + DATA.live_size, onclick: function () {
      state.tab = 'live';
      if (!LIVE_KEYS[state.sort]) { state.sort = 'mcap'; state.dir = -1; }
      render();
    } });

    var count = el('span', { class: 'count', role: 'status', 'aria-live': 'polite', text: shown + ' of ' + total + ' rows' });

    return el('div', { class: 'controls' },
      el('div', { class: 'field search' }, el('label', { for: 'q', text: 'Search' }), search),
      el('div', { class: 'field' }, el('label', { for: 'category', text: 'Category' }), cat),
      el('div', { class: 'field' }, el('label', { for: 'chain', text: 'Chain' }), ch),
      el('div', { class: 'field' }, el('span', { class: 'field-label', id: 'tab-label', text: 'Token status' }), el('div', { class: 'tabs', role: 'group', 'aria-labelledby': 'tab-label' }, preBtn, liveBtn)),
      count
    );
  }

  // ---------- the plan strip: four sliders that re-price every verdict ----------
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
      // On release the board re-sorts if the verdict column is the active sort.
      input.addEventListener('change', function () { render(); });
      return el('div', { class: 'field range-field' },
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
    var mix = el('div', { class: 'mix', id: 'mix', role: 'status', 'aria-live': 'polite' });
    mixInto(mix, planCounts());
    return el('div', { class: 'plan' },
      fields,
      mix
    );
  }
  function mixInto(node, c) {
    node.textContent = '';
    [
      el('b', { class: 'f', text: String(c.FARM) }), el('span', { text: 'farm' }),
      el('b', { class: 'm', text: String(c.MARGINAL) }), el('span', { text: 'marginal' }),
      el('b', { class: 's', text: String(c.SKIP) }), el('span', { text: 'skip' })
    ].forEach(function (n) { node.appendChild(n); });
  }
  // Live updates while a slider is dragged: mix, head reading and every verdict cell in place.
  function updatePlan() {
    var c = planCounts();
    var mix = document.getElementById('mix');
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
    }
  }

  // ---------- sortable head ----------
  function th(key, label, numeric) {
    var active = state.sort === key;
    return el('th', { scope: 'col', class: numeric ? 'num' : null, 'aria-sort': active ? (state.dir < 0 ? 'descending' : 'ascending') : 'none' },
      el('button', { type: 'button', onclick: function () {
        if (active) state.dir = -state.dir; else { state.sort = key; state.dir = key === 'rank' || key === 'name' ? 1 : -1; }
        render();
      } }, label, active ? el('span', { class: 'sort', 'aria-hidden': 'true', text: state.dir < 0 ? '▼' : '▲' }) : null)
    );
  }

  // ---------- the ranked board ----------
  function boardTable() {
    var list = sortedRows();
    var head = controls(list.length, DATA.board_size);
    if (list.length === 0) return el('div', { class: 'panel' }, head, emptyMessage());
    var tbody = el('tbody');
    list.forEach(function (r) {
      var g = r.change_7d;
      var gClass = g === null ? 'grow-flat' : g > 0 ? 'grow-pos' : g < 0 ? 'grow-neg' : 'grow-flat';
      var v = rowVerdict(r);
      var chains = (r.chains || []).slice(0, 2).join(', ') + ((r.chains || []).length > 2 ? ' +' + (r.chains.length - 2) : '');
      var tr = el('tr', {
        'aria-selected': state.selected === r.slug ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'num rank' }, el('div', null,
          el('span', { text: String(r.rank) }),
          r.rank_lo !== r.rank_hi ? el('span', { class: 'band', text: r.rank_lo + '-' + r.rank_hi }) : null
        )),
        el('td', null, el('div', { class: 'name' },
          el('b', { text: r.name }),
          el('span', { class: 'sub' },
            el('span', { class: 'tag ' + (r.watchlist ? 'tag-wl' : 'tag-early'), text: r.watchlist ? 'watchlist' : 'early find' }),
            el('span', { text: r.category || 'Other' }),
            el('span', { text: chains || 'chain unlisted' })
          )
        )),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + gClass, text: fmtPct(g) }),
        el('td', { class: 'num' + (r.age_days === null ? ' age-unknown' : ''), text: fmtAge(r.age_days) }),
        el('td', { class: 'num cool odds' },
          el('span', { text: fmtOdds(r.odds) }),
          el('span', { class: 'meter', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.round(r.odds * 100) + '%' }))
        ),
        el('td', { class: 'num' }, el('div', { class: 'value' },
          el('b', { text: fmtUsd(r.implied_value_usd) }),
          el('span', { class: 'band', text: fmtUsd(r.p25) + ' to ' + fmtUsd(r.p75) })
        )),
        el('td', { class: 'verdict', 'data-verdict': r.slug },
          el('span', { class: 'call call-' + v.call.toLowerCase(), text: v.call }),
          el('span', { class: 'net ' + (v.net >= 0 ? 'grow-pos' : 'grow-neg'), text: fmtSigned(v.net) })
        )
      );
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' },
      head,
      planStrip(),
      el('div', { class: 'pills' }, DATA.checks.map(function (c) {
        return el('span', { class: 'pill' + (c.ok ? '' : ' bad') },
          el('span', { class: 'tick', 'aria-hidden': 'true', text: c.ok ? '✓' : '×' }),
          el('span', { text: c.label }));
      })),
      el('div', { class: 'table-wrap' },
        el('table', { class: 'ledger' },
          el('caption', { class: 'caption', text: 'Select a row for its arithmetic, its band and its farm plan.' }),
          el('thead', null, el('tr', null,
            th('rank', 'Rank', true), th('name', 'Protocol'), th('tvl', 'TVL', true),
            th('growth', '7d', true), th('age', 'No token for', true), th('odds', 'Farm odds', true),
            th('implied', 'Implied value', true), th('net', 'Verdict', true)
          )),
          tbody
        )
      )
    );
  }

  // ---------- protocols whose token already trades ----------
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
    var head = controls(list.length, DATA.live.length);
    if (list.length === 0) return el('div', { class: 'panel' }, head, emptyMessage());
    var tbody = el('tbody');
    list.forEach(function (r) {
      var g = r.change_7d;
      var gClass = g === null ? 'grow-flat' : g > 0 ? 'grow-pos' : g < 0 ? 'grow-neg' : 'grow-flat';
      tbody.appendChild(el('tr', null,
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
          el('caption', { class: 'caption', text: 'These already have a token, so market cap is a fact, not a model. Their market cap to TVL ratios are the prices the base multiple is fitted from.' }),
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

  // ---------- empty and error ----------
  function emptyMessage() {
    return el('div', { class: 'empty' },
      el('h2', { text: 'No row on the board matches that filter' }),
      el('p', { text: 'Search, category and chain apply at once. Widen one to bring rows back, or clear them to see all ' + DATA.board_size + '.' }),
      el('button', { class: 'btn btn-primary', type: 'button', text: 'Clear filters', onclick: function () {
        state.q = ''; state.category = 'all'; state.chain = 'all'; render();
      } })
    );
  }
  function errorState() {
    main.setAttribute('aria-busy', 'false');
    app.textContent = '';
    app.appendChild(el('div', { class: 'panel empty' },
      el('h2', { text: 'The board could not be drawn' }),
      el('p', { text: 'data.js is missing beside this page. Restore it and reload.' })
    ));
  }

  // ---------- the evidence: every term tested, held out ----------
  function etable(head, rows) {
    return el('table', { class: 'etab' },
      el('thead', null, el('tr', null, head.map(function (h, i) {
        return el('th', { scope: 'col', class: i ? 'num' : null, text: h });
      }))),
      el('tbody', null, rows)
    );
  }
  function outcome(i, kept) {
    var text = i === 0 ? 'baseline' : kept ? 'kept' : 'tested, not kept';
    return el('td', null, el('span', { class: 'out ' + (i === 0 || kept ? 'kept' : 'dropped'), text: text }));
  }
  function evidenceSection() {
    var e = DATA.evidence;
    var o = DATA.odds;
    var m = DATA.model;
    var r0 = DATA.rows[0];

    var valueRows = e.terms.map(function (t, i) {
      return el('tr', null,
        el('td', { text: t.term }),
        el('td', { class: 'num', text: fmtMiss(t.loo) }),
        el('td', { class: 'num', text: fmtMiss(t.walk) }),
        outcome(i, t.kept)
      );
    });
    var oddsRows = o.terms.map(function (t, i) {
      return el('tr', null,
        el('td', { text: t.term }),
        el('td', { class: 'num', text: fmtBrier(t.loo) }),
        el('td', { class: 'num', text: fmtBrier(t.walk) }),
        outcome(i, t.kept)
      );
    });

    return el('section', { class: 'panel section' },
      el('h2', { text: 'How implied value is computed' }),
      el('p', { class: 'sub', text: 'One function scores every row from the snapshot’s own figures: TVL, the seven-day change and the listing date go in, the fitted terms below come out.' }),
      el('div', { class: 'formula' },
        el('b', { text: 'implied' }),
        el('span', { html: '= round( tvl_usd × <span class="k">base</span> × <span class="k">size</span> × <span class="k">age</span> × <span class="k">growth</span> )' }),
        el('b', { text: 'base' }),
        el('span', { html: '= <span class="k">' + r0.base_multiple + 'x</span>, the median market cap to TVL of the ' + e.n_comps + ' priced peers' }),
        el('b', { text: 'size' }),
        el('span', { html: '= exp(<span class="k">' + e.size_slope + '</span> × (log tvl_usd − ' + e.size_center + ')): ×1.00 at ' + fmtUsd(Math.exp(e.size_center)) + ' TVL, falling as TVL rises' }),
        el('b', { text: 'age' }),
        el('span', { html: '= <span class="k">' + m.maturity_floor + '</span> + min(age_days, ' + m.maturity_days + ') / ' + m.maturity_days + ' × <span class="k">' + m.maturity_range + '</span> (no listing date: ' + m.unknown_age_days + ' days)' }),
        el('b', { text: 'growth' }),
        el('span', { html: '= 1 + clamp(change_7d, ' + m.growth_floor + ', ' + m.growth_cap + ') / 100 × <span class="k">' + e.growth_weight + '</span>' })
      ),
      el('div', { class: 'evidence-grid' },
        el('div', { class: 'ecard' },
          el('h3', { text: 'The value model, held out' }),
          el('p', { class: 'note', text: 'Miss is the typical factor off a peer’s market cap: leave-one-out over every peer, then walk-forward, fitting the older two thirds and predicting the newest. A term is kept only when it lowers the mean of the two.' }),
          etable(['Term', 'Leave-one-out', 'Walk-forward', 'Outcome'], valueRows),
          el('p', { class: 'note', text: 'Flat median ' + fmtMiss(e.flat_loo) + ' / ' + fmtMiss(e.flat_walk) + ' to the kept model ' + fmtMiss(e.final_loo) + ' / ' + fmtMiss(e.final_walk) + '. Growth weight ' + e.growth_weight + ' from the grid ' + e.growth_grid.join(', ') + '. The category median tested worse and was dropped.' })
        ),
        el('div', { class: 'ecard' },
          el('h3', { text: 'The odds model, held out' }),
          el('p', { class: 'note', text: 'Brier miss on whether a protocol’s record already carries a token, over ' + o.n + ' non-CEX protocols, ten-fold and walk-forward. Lower is better; the base rate alone scores the same tests.' }),
          etable(['Term', 'Ten-fold', 'Walk-forward', 'Outcome'], oddsRows),
          el('p', { class: 'note', text: 'Base rate ' + fmtBrier(o.brier_base) + ' to ' + fmtBrier(o.brier_final) + ', with age, TVL and seven-day growth kept. ' + Math.round(o.rate * 100) + '% of those protocols already record a token. Odds price the farm verdict only: the bounty asks what a token would be worth, not whether one comes.' })
        )
      )
    );
  }

  // ---------- the protocol accounting: every record placed once ----------
  function accountingSection() {
    var groups = [];
    var totals = {};
    DATA.lanes.forEach(function (l) {
      if (!totals[l.group]) { totals[l.group] = 0; groups.push(l.group); }
      totals[l.group] += l.count;
    });
    var lanes = [];
    groups.forEach(function (g) {
      lanes.push(el('div', { class: 'lane-head' },
        el('span', { text: g }),
        el('b', { text: String(totals[g]) })
      ));
      DATA.lanes.filter(function (l) { return l.group === g; }).forEach(function (l) {
        lanes.push(el('div', { class: 'lane' },
          el('b', { text: String(l.count) }),
          el('span', { class: 'll', text: l.label }),
          el('span', { class: 'ln', text: l.note })
        ));
      });
    });
    lanes.push(el('div', { class: 'lane total' },
      el('b', { text: String(DATA.protocol_count) }),
      el('span', { class: 'll', text: 'Placed in a lane' }),
      el('span', { class: 'ln', text: 'the lanes are disjoint and sum to the snapshot' })
    ));

    var checks = el('ul', { class: 'checks' }, DATA.checks.map(function (c) {
      return el('li', { class: c.ok ? 'ok' : 'bad' },
        el('span', { class: 'tick', 'aria-hidden': 'true', text: c.ok ? '✓' : '×' }),
        el('span', { class: 'cl', text: c.label }),
        el('span', { class: 'cd', text: c.detail })
      );
    }));

    return el('section', { class: 'panel section' },
      el('h2', { text: 'Where every protocol went' }),
      el('p', { class: 'sub', text: 'The snapshot’s ' + DATA.protocol_count + ' protocols split into lanes that never overlap, so coverage is counted rather than claimed.' }),
      el('div', { class: 'acct-grid' },
        el('div', { class: 'lanes' }, lanes),
        checks
      )
    );
  }

  // ---------- the detail view ----------
  var dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () { state.selected = null; });

  // The farm plan arrives verbatim from board.json; split the action from its stated cost and time.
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
    state.selected = slug;
    var v = rowVerdict(row);
    var p = state.plan;
    var e = DATA.evidence;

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

    dialog.textContent = '';
    dialog.appendChild(el('div', { class: 'detail-head' },
      el('div', null,
        el('h2', { id: 'detail-title', text: row.name }),
        el('div', { class: 'byline' },
          el('span', { class: 'rankline', text: 'rank ' + row.rank + ' of ' + DATA.board_size }),
          el('span', { text: row.category || 'Other' }),
          el('span', { text: (row.chains || []).join(', ') || 'chain unlisted' }),
          el('span', { class: 'tag ' + (row.watchlist ? 'tag-wl' : 'tag-early'), text: row.watchlist ? 'watchlist' : 'early find' })
        )
      ),
      el('button', { class: 'btn btn-quiet', type: 'button', 'aria-label': 'Close the detail view', text: 'Close', onclick: function () { dialog.close(); } })
    ));

    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'How this figure is made' }),
      el('div', { class: 'equation' },
        eqCell('TVL', fmtUsd(row.tvl_usd), false, false),
        eqCell('Base multiple', '×' + row.base_multiple, true, false),
        eqCell('Size curve', '×' + row.size_multiplier, true, false),
        eqCell('Age credit', '×' + row.maturity_multiplier, true, false),
        eqCell('Growth', '×' + row.growth_multiplier, true, false),
        eqCell('Implied value', fmtUsd(row.implied_value_usd), true, true)
      ),
      el('p', { class: 'basis', text: 'TVL, the seven-day change and the listing date go in; base, size, age and growth come out, each kept only because it lowered the held-out miss: ' + fmtMiss(e.final_loo) + ' / ' + fmtMiss(e.final_walk) + ' against ' + fmtMiss(e.flat_loo) + ' / ' + fmtMiss(e.flat_walk) + ' flat.' })
    ));

    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'The farm verdict at your plan' }),
      el('div', { class: 'plan-line', text: 'Deposit ' + fmtCash(p.deposit) + ', drop ' + Math.round(p.drop * 1000) / 10 + '%, horizon ' + p.weeks + ' weeks, wage ' + fmtCash(p.wage) + '/h.' }),
      el('div', { class: 'equation' },
        eqCell('Farm odds', fmtOdds(row.odds), true, false),
        eqCell('Pool to you', fmtCash(v.pool), true, false),
        eqCell('Gas over horizon', fmtCash(v.gas), false, false),
        eqCell('Hours over horizon', v.hours.toFixed(2) + ' h', false, false),
        eqCell('Cost', fmtCash(v.cost), false, false),
        eqCell('Net', fmtSigned(v.net), false, true)
      ),
      el('p', { class: 'basis', text: 'Your share is the deposit against ' + fmtCash(DATA.plan.farmer_pool) + ' of capital chasing the same drop, times the drop’s slice of the implied value. FARM clears your wage per hour, MARGINAL is net positive, SKIP otherwise. Odds price this verdict only, never the implied value.' }),
      el('p', { class: 'verdict-line' },
        el('span', { class: 'call call-' + v.call.toLowerCase(), text: v.call }),
        el('span', { class: 'net ' + (v.net >= 0 ? 'grow-pos' : 'grow-neg'), text: fmtSigned(v.net) + ' over ' + p.weeks + ' weeks, ' + fmtCash(v.per) + ' per hour' })
      )
    ));

    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan, with what each step costs and how long it takes' }),
      el('ol', { class: 'steps' }, steps)
    ));

    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Where it could land' }),
      el('div', { class: 'equation' },
        eqCell('p10', fmtUsd(row.p10), true, false),
        eqCell('p25', fmtUsd(row.p25), true, false),
        eqCell('p75', fmtUsd(row.p75), true, false),
        eqCell('p90', fmtUsd(row.p90), true, false),
        eqCell('Rank band', row.rank_lo + ' to ' + row.rank_hi, true, true)
      ),
      el('p', { class: 'basis', text: 'Two hundred seeded refits of the same model on the same peers: the band is the fit’s own uncertainty, not a launch forecast.' })
    ));

    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Snapshot record' }),
      el('dl', { class: 'record' },
        record('Seven-day change', fmtPct(row.change_7d)),
        record('Listed', row.listed_at ? fmtDate(row.listed_at) : 'unknown'),
        record('No token for', fmtAge(row.age_days)),
        record('Market cap', 'none on record'),
        record('Slug', row.slug),
        el('div', { style: 'grid-column: 1 / -1' }, el('dt', { text: 'What no market cap means' }),
          el('dd', { class: 'plain', text: 'DefiLlama carries no token for this protocol, which is not proof that none exists.' }))
      )
    ));

    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    var closeBtn = dialog.querySelector('.detail-head button');
    if (closeBtn) closeBtn.blur();
  }

  // ---------- render ----------
  function render() {
    if (!DATA) return;
    var active = document.activeElement;
    var keepId = active && active.id ? active.id : null;
    var keepPos = null;
    if (active && typeof active.selectionStart === 'number') keepPos = active.selectionStart;
    main.setAttribute('aria-busy', 'false');
    app.textContent = '';
    if (state.tab === 'live') app.appendChild(liveTable());
    else app.appendChild(boardTable());
    app.appendChild(evidenceSection());
    app.appendChild(accountingSection());
    if (state.selected && !dialog.open) openDetail(state.selected);
    if (keepId) {
      var again = document.getElementById(keepId);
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
  [
    el('p', { text: 'Sealed snapshot as of ' + fmtDate(DATA.as_of) + ', from DefiLlama. ' + DATA.model_version + ' scores every row on this board.' }),
    el('p', { text: 'Implied value is this board’s own claim, not a prediction of any token launch, and never a make.fun statement.' })
  ].forEach(function (p) { document.getElementById('foot').appendChild(p); });
  document.body.appendChild(dialog);
  render();
})();
