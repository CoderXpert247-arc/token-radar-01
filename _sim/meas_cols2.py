import asyncio, json
from playwright.async_api import async_playwright

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 1440, 'height': 1200})
        page = await ctx.new_page()
        cdp = await ctx.new_cdp_session(page)
        await cdp.send('Network.setCacheDisabled', {'cacheDisabled': True})
        await page.goto('http://127.0.0.1:8765/dashboard/index.html?bust=geo2', wait_until='networkidle')
        await page.wait_for_timeout(700)
        out = await page.evaluate('''() => {
          const q = s => document.querySelector(s);
          const r = e => { const b = e.getBoundingClientRect(); return {h: Math.round(b.height), top: Math.round(b.top)}; };
          const before = { tableTop: r(q('.ledger')).top, topband: r(q('.topband')).h };
          const panels = [...document.querySelectorAll('.topband > .panel')];
          const cols = panels.map(p => ({h: Math.round(p.scrollHeight), client: Math.round(p.clientHeight)}));
          const rangeCard = panels[1] ? panels[1].querySelector('div[style]') : null;
          if (rangeCard) rangeCard.style.display = 'none';
          const afterHide = { tableTop: r(q('.ledger')).top, topband: r(q('.topband')).h };
          if (rangeCard) rangeCard.style.display = '';
          return { before, cols, rangeCardFound: !!rangeCard, afterHide };
        }''')
        print(json.dumps(out, indent=1))
        await b.close()

asyncio.run(main())
