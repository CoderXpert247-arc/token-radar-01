import asyncio, json
from playwright.async_api import async_playwright

URL = 'http://127.0.0.1:8765/dashboard/index.html?bust=geo'

JS = '''() => {
  const out = { selects: [], overlaps: [], truncated: [] };
  document.querySelectorAll('select').forEach(s => {
    const r = s.getBoundingClientRect();
    out.selects.push({ id: s.id, w: Math.round(r.width), h: Math.round(r.height), visible: r.width > 0 });
  });
  const search = document.getElementById('q');
  if (search) {
    const r = search.getBoundingClientRect();
    out.search = { w: Math.round(r.width), ph: search.placeholder,
      clipped: search.scrollWidth > search.clientWidth + 1 };
  }
  const count = document.querySelector('.count');
  if (count) out.count = { text: count.textContent, clipped: count.scrollWidth > count.clientWidth + 1 };
  // overlap check across controls row children
  const rows = document.querySelectorAll('.ctl-row');
  rows.forEach((row, i) => {
    const kids = [...row.children].map(k => k.getBoundingClientRect()).filter(r => r.width > 0);
    for (let a = 0; a < kids.length; a++) for (let b = a + 1; b < kids.length; b++) {
      const x = kids[a], y = kids[b];
      const ox = Math.min(x.right, y.right) - Math.max(x.left, y.left);
      const oy = Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top);
      if (ox > 2 && oy > 2) out.overlaps.push({ row: i, ox: Math.round(ox), oy: Math.round(oy) });
    }
  });
  // every control inside viewport width
  const overflow = document.documentElement.scrollWidth > 1441;
  out.hOverflow = overflow;
  const table = document.querySelector('.table-wrap') || document.querySelector('table');
  out.tableTop = table ? Math.round(table.getBoundingClientRect().top) : null;
  const rowsVisible = [...document.querySelectorAll('.ledger tbody tr')].filter(tr => tr.getBoundingClientRect().top < 900 && tr.getBoundingClientRect().bottom > 0).length;
  out.rowsAboveFold = rowsVisible;
  return out;
}'''

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 1440, 'height': 900})
        page = await ctx.new_page()
        cdp = await ctx.new_cdp_session(page)
        await cdp.send('Network.setCacheDisabled', {'cacheDisabled': True})
        await page.goto(URL, wait_until='networkidle')
        await page.wait_for_timeout(700)
        res = await page.evaluate(JS)
        print(json.dumps(res, indent=1))
        bad = [s for s in res['selects'] if s['w'] < 100]
        problems = []
        if bad: problems.append(f'selects under 100px: {bad}')
        if res['overlaps']: problems.append(f"overlaps: {res['overlaps']}")
        if res.get('search', {}).get('clipped'): problems.append('search placeholder clipped')
        if res.get('count', {}).get('clipped'): problems.append('count clipped')
        if res['hOverflow']: problems.append('horizontal overflow')
        if res['rowsAboveFold'] < 3: problems.append(f"rows above fold: {res['rowsAboveFold']}")
        print('PROBLEMS:', problems if problems else 'none')
        await b.close()

asyncio.run(main())
