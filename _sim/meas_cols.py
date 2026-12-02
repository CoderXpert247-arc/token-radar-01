import asyncio, json
from playwright.async_api import async_playwright

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 1440, 'height': 1200})
        page = await ctx.new_page()
        cdp = await ctx.new_cdp_session(page)
        await cdp.send('Network.setCacheDisabled', {'cacheDisabled': True})
        await page.goto('http://127.0.0.1:8765/dashboard/index.html?bust=geo', wait_until='networkidle')
        await page.wait_for_timeout(700)
        out = await page.evaluate('''() => {
          const q = s => document.querySelector(s);
          const h = e => e ? Math.round(e.getBoundingClientRect().height) : null;
          const t = e => e ? Math.round(e.getBoundingClientRect().top) : null;
          const tb = q('.topband');
          const kids = tb ? [...tb.children].map(c => ({cls: c.className, h: h(c), top: t(c)})) : [];
          const acct = q('.topband .panel:last-of-type');
          return {
            tableTop: t(q('.ledger')),
            topband: h(tb),
            kids,
            acctKids: acct ? [...acct.children].map(c => ({cls: c.className || c.tagName, h: h(c)})) : [],
            evidGrid: h(q('.evidence-grid')),
            ecards: [...document.querySelectorAll('.evidence-grid .ecard')].map(h),
            acctCard: h(q('.topband .panel .ecard')),
            checks: h(q('.band-checks')),
            readings: h(q('.readings')),
            countTop: t(q('.count'))
          };
        }''')
        print(json.dumps(out, indent=1))
        await b.close()

asyncio.run(main())
