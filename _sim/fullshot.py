import asyncio, os
from playwright.async_api import async_playwright

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 1440, 'height': 1000})
        page = await ctx.new_page()
        cdp = await ctx.new_cdp_session(page)
        await cdp.send('Network.setCacheDisabled', {'cacheDisabled': True})
        await page.goto('http://127.0.0.1:8765/dashboard/index.html?bust=full', wait_until='networkidle')
        await page.wait_for_timeout(900)
        await page.screenshot(path=r'C:\Users\HP\AppData\Local\Temp\opencode\covers\full_page.jpg',
                              type='jpeg', quality=70, full_page=True)
        h = await page.evaluate('document.body.scrollHeight')
        print('full page height', h)
        # also measure big empty vertical gaps: positions of main blocks
        info = await page.evaluate('''() => {
          const out = [];
          document.querySelectorAll('main > *, .panel, .detail-section, footer').forEach(e => {
            const r = e.getBoundingClientRect();
            out.push({cls: (e.className||'').toString().slice(0,30), top: Math.round(r.top + scrollY), h: Math.round(r.height)});
          });
          return out;
        }''')
        for i in info: print(i)
        await b.close()

asyncio.run(main())
