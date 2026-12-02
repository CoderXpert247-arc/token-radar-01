import asyncio, json
from playwright.async_api import async_playwright

URL = 'http://127.0.0.1:8765/dashboard/index.html?bust=gap'

JS = '''() => {
  const bar = document.querySelector('.bar');
  const th = document.querySelector('.ledger thead th');
  const br = bar.getBoundingClientRect();
  const tr = th ? th.getBoundingClientRect() : null;
  const barStyle = getComputedStyle(bar);
  const thStyle = th ? getComputedStyle(th) : null;
  // any row content visible in the gap between bar bottom and header top?
  let peeking = [];
  if (tr) {
    document.querySelectorAll('.ledger tbody tr').forEach(row => {
      const r = row.getBoundingClientRect();
      if (r.bottom > br.bottom && r.top < tr.top) peeking.push({ top: Math.round(r.top), bottom: Math.round(r.bottom) });
    });
  }
  return {
    bar: { top: Math.round(br.top), bottom: Math.round(br.bottom), h: Math.round(br.height), z: barStyle.zIndex, pos: barStyle.position },
    th: tr ? { top: Math.round(tr.top), h: Math.round(tr.height), z: thStyle.zIndex, bg: thStyle.backgroundColor, pos: thStyle.position } : null,
    gap: tr ? Math.round(tr.top - br.bottom) : null,
    peeking: peeking.slice(0, 3),
    scrollY: Math.round(window.scrollY)
  };
}'''

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 1440, 'height': 900})
        page = await ctx.new_page()
        cdp = await ctx.new_cdp_session(page)
        await cdp.send('Network.setCacheDisabled', {'cacheDisabled': True})
        await page.goto(URL, wait_until='networkidle')
        await page.wait_for_timeout(600)
        for y in [0, 400, 900, 3000]:
            await page.evaluate(f'window.scrollTo(0, {y})')
            await page.wait_for_timeout(200)
            r = await page.evaluate(JS)
            print(y, json.dumps(r))
        await b.close()

asyncio.run(main())
