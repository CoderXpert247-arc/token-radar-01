import asyncio, json
from playwright.async_api import async_playwright

URL = 'http://127.0.0.1:8765/dashboard/index.html?bust=etcrop'

JS = '''() => {
  const card = document.querySelector('.topband .ecard');
  const tab = card.querySelector('.etab');
  const lastTh = tab.querySelector('th:last-child');
  const lastTd = tab.querySelector('td:last-child');
  const r = (e) => { const b = e.getBoundingClientRect(); return { left: Math.round(b.left), right: Math.round(b.right), w: Math.round(b.width) }; };
  return { card: r(card), cardScrollW: card.scrollWidth, cardClientW: card.clientWidth,
    tab: r(tab), tabScrollW: tab.scrollWidth,
    lastTh: r(lastTh), lastTd: r(lastTd),
    band: r(document.querySelector('.topband')),
    leftCol: r(document.querySelector('.topband .panel')),
    rightCol: r(document.querySelectorAll('.topband .panel')[1]) };
}'''

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 1440, 'height': 1200})
        page = await ctx.new_page()
        cdp = await ctx.new_cdp_session(page)
        await cdp.send('Network.setCacheDisabled', {'cacheDisabled': True})
        await page.goto(URL, wait_until='networkidle')
        await page.wait_for_timeout(600)
        print(json.dumps(await page.evaluate(JS), indent=1))
        await b.close()

asyncio.run(main())
