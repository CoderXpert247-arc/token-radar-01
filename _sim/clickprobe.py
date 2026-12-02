import asyncio, json
from playwright.async_api import async_playwright

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 1440, 'height': 1200})
        page = await ctx.new_page()
        msgs = []
        page.on('pageerror', lambda e: msgs.append('PAGEERROR: ' + str(e)[:300]))
        page.on('console', lambda m: msgs.append('CONSOLE.error: ' + m.text[:200]) if m.type == 'error' else None)
        await page.goto('http://127.0.0.1:8765/dashboard/index.html?bust=probe1', wait_until='networkidle')
        await page.wait_for_timeout(500)
        out = {}

        async def rowcount():
            return await page.evaluate("() => document.querySelectorAll('.ledger tbody tr').length")

        # 1. every board header sorts without error
        heads = []
        n = await page.locator('.ledger thead button').count()
        for i in range(n):
            await page.locator('.ledger thead button').nth(i).click()
            await page.wait_for_timeout(60)
            heads.append({'i': i, 'rows': await rowcount(),
                          'line': (await page.evaluate("() => document.querySelector('.count').textContent"))[:90]})
        out['board_headers'] = {'n': n, 'clicks': heads}

        # 2. live tab: rows clickable -> detail opens (THE audit gap)
        await page.get_by_role('button', name='Token already trades', exact=False).click()
        await page.wait_for_timeout(200)
        out['live_rows'] = await rowcount()
        out['live_cursor'] = await page.evaluate("() => getComputedStyle(document.querySelector('.ledger tbody tr')).cursor")
        await page.locator('.ledger tbody tr').first.click()
        await page.wait_for_timeout(350)
        out['live_detail'] = await page.evaluate("""() => {
          const d = document.getElementById('detail');
          return { hidden: d.hidden, title: d.querySelector('h2') && d.querySelector('h2').textContent,
                   h3: [...d.querySelectorAll('h3')].map(x => x.textContent),
                   terms: [...d.querySelectorAll('dt')].map(x => x.textContent),
                   vals: [...d.querySelectorAll('dd')].map(x => x.textContent.slice(0, 28)),
                   note: (d.querySelector('p.basis') || {}).textContent || null,
                   back: !!d.querySelector('#back') };
        }""")
        await page.keyboard.press('Escape')
        await page.wait_for_timeout(250)
        out['live_detail_escape_closed'] = await page.evaluate("() => document.getElementById('detail').hidden")

        # 3. live headers
        heads2 = []
        n2 = await page.locator('.ledger thead button').count()
        for i in range(n2):
            await page.locator('.ledger thead button').nth(i).click()
            await page.wait_for_timeout(60)
            heads2.append({'i': i, 'rows': await rowcount()})
        out['live_headers'] = {'n': n2, 'clicks': heads2}

        # 4. empty state on live + clear
        await page.fill('#q', 'zzzznotfound')
        await page.wait_for_timeout(250)
        out['live_empty'] = await page.evaluate("""() => ({ empty: !!document.querySelector('.empty'),
          h2: (document.querySelector('.empty h2') || {}).textContent || null,
          clear: !!document.querySelector('.empty button') })""")
        await page.locator('.empty button').click()
        await page.wait_for_timeout(250)
        out['after_clear_rows'] = await rowcount()

        # 5. pre row detail + back button
        await page.get_by_role('button', name='Pre-token', exact=False).click()
        await page.wait_for_timeout(200)
        await page.locator('.ledger tbody tr').nth(2).click()
        await page.wait_for_timeout(350)
        out['pre_detail'] = await page.evaluate("""() => { const d = document.getElementById('detail');
          return { hidden: d.hidden, title: d.querySelector('h2') && d.querySelector('h2').textContent,
                   steps: d.querySelectorAll('.steps li').length, sections: d.querySelectorAll('h3').length }; }""")
        await page.locator('#back').click()
        await page.wait_for_timeout(300)
        out['pre_detail_back_closed'] = await page.evaluate("() => document.getElementById('detail').hidden")

        # 6. tier tabs
        tiers = []
        btns = page.locator('.tabs.tiers button')
        for i in range(await btns.count()):
            t = (await btns.nth(i).text_content()).strip()
            await btns.nth(i).click()
            await page.wait_for_timeout(80)
            tiers.append([t, await rowcount()])
        out['tiers'] = tiers

        # 7. range sliders drive the plan
        sliders = page.locator('input[type=range]')
        sn = await sliders.count()
        await page.evaluate("""() => { document.querySelectorAll('input[type=range]').forEach(el => {
            el.value = el.max; el.dispatchEvent(new Event('input', {bubbles:true}));
            el.dispatchEvent(new Event('change', {bubbles:true})); }); }""")
        await page.wait_for_timeout(200)
        out['sliders'] = {'n': sn, 'count_after': (await page.evaluate("() => document.querySelector('.count').textContent"))[:90]}

        # 8. selects filter
        sels = page.locator('.controls select')
        sel_out = []
        for i in range(await sels.count()):
            opts = await page.evaluate("(i) => [...document.querySelectorAll('.controls select')[i].options].map(o=>o.value)", i)
            if len(opts) > 1:
                await page.evaluate("(i) => { const s = document.querySelectorAll('.controls select')[i]; s.value = s.options[1].value; s.dispatchEvent(new Event('change', {bubbles:true})); }", i)
                await page.wait_for_timeout(150)
                sel_out.append([i, await rowcount()])
        out['selects'] = sel_out

        # 9. control geometry (32-40px controls, 44 hit)
        out['control_sizes'] = await page.evaluate("""() => {
          const r = {};
          for (const s of ['.tabs button', '.btn', 'input[type=search]', 'select', 'input[type=range]']) {
            const e = document.querySelector(s);
            if (e) { const b = e.getBoundingClientRect(); r[s] = Math.round(b.height) + 'x' + Math.round(b.width); }
          }
          return r;
        }""")

        # 10. returns to full board
        await page.get_by_role('button', name='Reset', exact=False).click()
        await page.wait_for_timeout(250)
        out['final_rows'] = await rowcount()
        out['errs'] = msgs
        print(json.dumps(out, indent=1))
        await b.close()

asyncio.run(main())
