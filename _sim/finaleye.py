import asyncio, os
from playwright.async_api import async_playwright

URL = 'http://127.0.0.1:8765/dashboard/index.html?bust=final'
OUT = r'C:\Users\HP\makefun\radar-repo\_sim\clipshots'
os.makedirs(OUT, exist_ok=True)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        # 1440: sticky header + no clip
        ctx = await b.new_context(viewport={'width': 1440, 'height': 900})
        page = await ctx.new_page()
        cdp = await ctx.new_cdp_session(page)
        await cdp.send('Network.setCacheDisabled', {'cacheDisabled': True})
        await page.goto(URL, wait_until='networkidle')
        await page.wait_for_timeout(700)
        await page.evaluate('window.scrollTo(0, 1600)')
        await page.wait_for_timeout(250)
        await page.screenshot(path=os.path.join(OUT, 'final1440-scrolled.jpg'), type='jpeg', quality=90)
        await page.evaluate('window.scrollTo(0, 0)')
        await page.wait_for_timeout(250)
        await page.screenshot(path=os.path.join(OUT, 'final1440-top.jpg'), type='jpeg', quality=90)
        await ctx.close()
        # 1300: scrollbar must exist
        ctx = await b.new_context(viewport={'width': 1300, 'height': 900})
        page = await ctx.new_page()
        cdp = await ctx.new_cdp_session(page)
        await cdp.send('Network.setCacheDisabled', {'cacheDisabled': True})
        await page.goto(URL, wait_until='networkidle')
        await page.wait_for_timeout(700)
        has_sb = await page.evaluate("() => { const w = document.querySelector('.table-wrap'); return { scrollable: w.scrollWidth > w.clientWidth, ox: getComputedStyle(w).overflowX, docOverflow: document.documentElement.scrollWidth > window.innerWidth }; }")
        print('1300:', has_sb)
        await page.evaluate('window.scrollTo(0, 900)')
        await page.wait_for_timeout(250)
        await page.screenshot(path=os.path.join(OUT, 'final1300.jpg'), type='jpeg', quality=90)
        await b.close()

asyncio.run(main())
