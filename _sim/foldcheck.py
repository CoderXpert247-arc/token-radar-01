import asyncio, json
from playwright.async_api import async_playwright

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 1440, 'height': 1200})
        page = await ctx.new_page()
        cdp = await ctx.new_cdp_session(page)
        await cdp.send('Network.setCacheDisabled', {'cacheDisabled': True})
        await page.goto('http://127.0.0.1:8765/dashboard/index.html?bust=fold', wait_until='networkidle')
        await page.wait_for_timeout(600)
        await page.evaluate("() => document.querySelector('.ledger tbody tr').click()")
        await page.wait_for_timeout(400)
        out = await page.evaluate('''() => {
          const r = [];
          document.querySelectorAll('#detail h3').forEach(h => {
            const s = h.closest('section');
            const b = s.getBoundingClientRect();
            r.push({t: h.textContent, top: Math.round(b.top), bottom: Math.round(b.bottom)});
          });
          document.querySelectorAll('#detail .detail-col').forEach((c, i) => {
            const b = c.getBoundingClientRect();
            r.push({t: 'col' + i, top: Math.round(b.top), bottom: Math.round(b.bottom)});
          });
          return r;
        }''')
        print(json.dumps(out, indent=1))
        await b.close()

asyncio.run(main())
