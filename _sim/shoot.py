import asyncio, os
from playwright.async_api import async_playwright

OUT = r'C:\Users\HP\makefun\radar-repo\screenshots'
URL = 'http://127.0.0.1:8765/dashboard/index.html?bust=shots'
BAND_LO, BAND_HI = 307200, 358400
TARGET = (BAND_LO + BAND_HI) // 2

async def shoot_band(page, path, start_q, scroll=None):
    """Capture a JPEG, walking the quality down until it lands in the byte band."""
    if scroll is not None:
        await page.evaluate('window.scrollTo(0, %d)' % scroll)
        await page.wait_for_timeout(200)
    chosen = None
    for q in range(start_q, 55, -2):
        buf = await page.screenshot(type='jpeg', quality=q)
        chosen = (q, buf)
        if len(buf) <= BAND_HI:
            break
    q, buf = chosen
    if not (BAND_LO <= len(buf) <= BAND_HI):
        raise SystemExit('%s: quality %d gives %d bytes, outside the band' % (os.path.basename(path), q, len(buf)))
    with open(path, 'wb') as f:
        f.write(buf)
    return q, len(buf)

async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 1440, 'height': 1440})
        page = await ctx.new_page()
        cdp = await ctx.new_cdp_session(page)
        await cdp.send('Network.setCacheDisabled', {'cacheDisabled': True})
        await page.goto(URL, wait_until='networkidle')
        await page.wait_for_timeout(900)

        # 1-board: default board, top of page, tall frame shows more rows
        q, n = await shoot_band(page, os.path.join(OUT, '1-board.jpg'), 84, scroll=0)
        print('1-board.jpg', n, 'bytes (quality', q, ')')

        # 2-detail: rank 1 row, whole detail page fits the tall frame
        await page.evaluate('''() => { const tr = document.querySelector('.ledger tbody tr'); if (tr) tr.click(); }''')
        await page.wait_for_timeout(500)
        q, n = await shoot_band(page, os.path.join(OUT, '2-detail.jpg'), 84)
        print('2-detail.jpg', n, 'bytes (quality', q, ')')
        await page.evaluate('''() => { const b = document.getElementById('back'); if (b) b.click(); }''')
        await page.wait_for_timeout(300)

        # 3-filtered: search + tier filter + non-default sort (net/h, high to low)
        await page.evaluate('window.scrollTo(0, 0)')
        box = page.locator('.field input[type="search"], .field input[type="text"], #q, input[type="search"]').first
        await box.fill('base')
        await page.wait_for_timeout(300)
        await page.evaluate('''() => { const b = document.querySelectorAll('.tiers button')[1]; if (b) b.click(); }''')
        await page.wait_for_timeout(300)
        await page.evaluate('''() => { const ths = document.querySelectorAll('.ledger thead th'); const t = ths[ths.length - 1]; if (t) (t.firstElementChild || t).click(); }''')
        await page.wait_for_timeout(600)
        q, n = await shoot_band(page, os.path.join(OUT, '3-filtered.jpg'), 81)
        print('3-filtered.jpg', n, 'bytes (quality', q, ')')
        await b.close()

    from PIL import Image
    for f in ['1-board.jpg', '2-detail.jpg', '3-filtered.jpg']:
        pth = os.path.join(OUT, f)
        im = Image.open(pth)
        sz = os.path.getsize(pth)
        band = BAND_LO <= sz <= BAND_HI
        print(f, sz, 'bytes', im.size, 'BAND OK' if band else '*** OUT OF BAND ***')

asyncio.run(main())
