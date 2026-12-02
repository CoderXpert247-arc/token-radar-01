import asyncio, json
from playwright.async_api import async_playwright

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 1440, 'height': 1200})
        page = await ctx.new_page()
        msgs = []
        page.on('console', lambda m: msgs.append(m.type + ': ' + m.text[:300]))
        page.on('pageerror', lambda e: msgs.append('PAGEERROR: ' + str(e)[:500]))
        cdp = await ctx.new_cdp_session(page)
        await cdp.send('Network.setCacheDisabled', {'cacheDisabled': True})
        await page.goto('http://127.0.0.1:8765/dashboard/index.html?bust=err', wait_until='networkidle')
        await page.wait_for_timeout(800)
        has = await page.evaluate("() => ({ledger: !!document.querySelector('.ledger'), rows: document.querySelectorAll('tbody tr').length, seal: (document.querySelector('.chip.cool')||{}).textContent || null})")
        print(json.dumps({'msgs': msgs, 'has': has}, indent=1))
        await b.close()

asyncio.run(main())
