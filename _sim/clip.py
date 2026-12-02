import asyncio, os
from playwright.async_api import async_playwright

URL = 'http://127.0.0.1:8765/dashboard/index.html?bust=clip'
OUT = r'C:\Users\HP\makefun\radar-repo\_sim\clipshots'
os.makedirs(OUT, exist_ok=True)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 1440, 'height': 900})
        page = await ctx.new_page()
        cdp = await ctx.new_cdp_session(page)
        await cdp.send('Network.setCacheDisabled', {'cacheDisabled': True})
        await page.goto(URL, wait_until='networkidle')
        await page.wait_for_timeout(700)
        for y in [600, 700, 800, 1000]:
            await page.evaluate(f'window.scrollTo(0, {y})')
            await page.wait_for_timeout(250)
            await page.screenshot(path=os.path.join(OUT, f'scroll{y}.jpg'), type='jpeg', quality=90)
        await b.close()

asyncio.run(main())
