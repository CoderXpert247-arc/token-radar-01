import asyncio, os, json
from playwright.async_api import async_playwright

URL = 'http://127.0.0.1:8765/dashboard/index.html?bust=inspect'
OUT = r'C:\Users\HP\makefun\radar-repo\_sim\clipshots'
os.makedirs(OUT, exist_ok=True)

JS = '''() => {
  const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height) }; };
  const bar = document.querySelector('.bar');
  const fbar = document.querySelector('.fbar');
  const th = document.querySelector('.ledger thead th');
  const wrap = document.querySelector('.table-wrap');
  const rows = [...document.querySelectorAll('.ledger tbody tr')].slice(0, 3).map(r);
  // what text sits in the 8px strip right below the sticky bar?
  const barBottom = r(bar).bottom;
  let strip = [];
  document.querySelectorAll('.ledger tbody tr td .name b, .ledger thead th').forEach(el => {
    const b = el.getBoundingClientRect();
    if (b.top < barBottom + 24 && b.bottom > barBottom - 24 && b.top > -50) strip.push({ t: el.textContent.slice(0, 24), top: Math.round(b.top), bottom: Math.round(b.bottom) });
  });
  const cs = th ? getComputedStyle(th) : null;
  return { scrollY: Math.round(scrollY), bar: r(bar), fbar: r(fbar), th: r(th), thPos: cs ? cs.position + ' top:' + cs.top : null,
    wrap: wrap ? { ...r(wrap), ox: getComputedStyle(wrap).overflowX, oy: getComputedStyle(wrap).overflowY, clientH: wrap.clientHeight, scrollH: wrap.scrollHeight } : null,
    rows, strip };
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
        # find the table top, then sit just after it (where user's clip happens)
        ttop = await page.evaluate("() => Math.round(document.querySelector('.table-wrap').getBoundingClientRect().top + scrollY)")
        print('table document top:', ttop)
        for y in [ttop - 300, ttop - 100, ttop + 50, ttop + 400]:
            await page.evaluate(f'window.scrollTo(0, {y})')
            await page.wait_for_timeout(250)
            info = await page.evaluate(JS)
            print(json.dumps(info, indent=1))
            await page.screenshot(path=os.path.join(OUT, f'insp{y}.jpg'), type='jpeg', quality=90)
        await b.close()

asyncio.run(main())
