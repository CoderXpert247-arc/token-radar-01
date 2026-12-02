import asyncio, json
from playwright.async_api import async_playwright

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 1440, 'height': 900})
        page = await ctx.new_page()
        cdp = await ctx.new_cdp_session(page)
        await cdp.send('Network.setCacheDisabled', {'cacheDisabled': True})
        await page.goto('http://127.0.0.1:8765/dashboard/index.html?bust=m1', wait_until='networkidle')
        await page.wait_for_timeout(400)
        out = await page.evaluate('''() => {
          const r = (e) => { if (!e) return null; const b = e.getBoundingClientRect(); return {top: Math.round(b.top + scrollY), h: Math.round(b.height)}; };
          const secs = [...document.querySelectorAll('#app > *')].map((e, i) => ({i, tag: e.tagName, cls: e.className, ...r(e)}));
          const acct = document.querySelector('.section');
          const acctParts = acct ? [...acct.children].map(e => ({cls: e.className || e.tagName, ...r(e)})) : [];
          const evid = [...document.querySelectorAll('.section')][1];
          const evidParts = evid ? [...evid.children].map(e => ({cls: e.className || e.tagName, ...r(e)})) : [];
          const etab = document.querySelector('.etab');
          const chips = document.querySelector('.lchips');
          const pills = document.querySelector('.pills');
          const formula = document.querySelector('.formula');
          const egrid = document.querySelector('.evidence-grid');
          return {secs, acctParts, evidParts,
            etab: r(etab), chips: r(chips), pills: r(pills), formula: r(formula), egrid: r(egrid)};
        }''')
        print(json.dumps(out, indent=1))
        await b.close()

asyncio.run(main())
