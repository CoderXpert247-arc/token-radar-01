import asyncio, json
from playwright.async_api import async_playwright

URL = 'http://127.0.0.1:8765/dashboard/index.html?bust=probe'

JS = '''() => {
  const w = document.querySelector('.table-wrap');
  const t = document.querySelector('.ledger');
  const res = { inner: window.innerWidth,
    docScroll: document.documentElement.scrollWidth,
    wrapClient: w ? w.clientWidth : null, wrapScroll: w ? w.scrollWidth : null,
    tableScroll: t ? t.scrollWidth : null, tableClient: t ? t.clientWidth : null };
  return res;
}'''

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for width in [1440, 1400, 1366, 1300, 1280, 1200, 1100, 1024, 960, 900, 768]:
            ctx = await b.new_context(viewport={'width': width, 'height': 900})
            page = await ctx.new_page()
            cdp = await ctx.new_cdp_session(page)
            await cdp.send('Network.setCacheDisabled', {'cacheDisabled': True})
            await page.goto(URL, wait_until='networkidle')
            await page.wait_for_timeout(350)
            r = await page.evaluate(JS)
            overflow = r['docScroll'] > width + 1
            clipped = r['tableScroll'] and r['tableScroll'] > r['wrapClient'] + 1
            print(width, json.dumps(r), 'PAGE_OVERFLOW' if overflow else '', 'TABLE_CLIPPED' if clipped and not (r['wrapScroll'] > r['wrapClient'] + 1 and width <= 960) else '')
            await ctx.close()
        await b.close()

asyncio.run(main())
