"""80mm receipt check for both presets in all three languages.
Needs: pip install playwright && playwright install chromium. Run against a FRESH local server:
  npm run build && QR_DATA=/tmp/print.json npm run server"""
from playwright.sync_api import sync_playwright

L = {'ckb': ['ڕێکخستن', 'ڕێکخستنی پسوڵە', 'شێوازی پسوڵە', 'پاشەکەوت', 'پێشبینینی پسوڵە'],
     'bad': ['ڕێکخستن', 'ڕێکخستنا وەسلێ', 'شێوازێ وەسلێ', 'پاراستن', 'پێشدیتنا وەسلێ'],
     'en': ['Settings', 'Receipt settings', 'Template', 'Save', 'Preview receipt']}
CHECK = """() => { const p = document.querySelector('.paper'), box = p.getBoundingClientRect(), s = getComputedStyle(p);
  const out = [...p.querySelectorAll('*')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.left < box.left - 1 || r.right > box.right + 1); });
  const cut = [...p.querySelectorAll('p,dd,dt,span,bdi,h1')].filter(e => e.clientWidth && e.scrollWidth > e.clientWidth + 1);
  return { mm: Math.round(box.width * 254 / 960), outside: out.length, clipped: cut.length, shadow: s.boxShadow, border: s.borderTopWidth }; }"""
failed = 0
with sync_playwright() as p:
    pg = p.chromium.launch().new_page(viewport={'width': 1200, 'height': 1000})
    pg.goto('http://localhost:8080')
    pg.get_by_placeholder('ناو').fill('Test Owner'); pg.get_by_placeholder('PIN', exact=True).fill('804213'); pg.get_by_placeholder('PIN دووبارە').fill('804213')
    pg.get_by_role('button', name='پاشەکەوت').click(); pg.wait_for_selector('text=PIN بنووسە')
    for d in '804213': pg.get_by_role('button', name=d, exact=True).click()
    pg.wait_for_selector('.table-card')
    for lang, (nav, title, template, save, preview) in L.items():
        pg.get_by_role('button', name=nav, exact=True).click()
        sec = pg.locator('section', has_text=title)
        sec.locator('input').nth(0).fill('Very Long Cafe Name کافێی ناوی درێژ')
        sec.locator('input').nth(2).fill('شەقامی بازاڕی گەورە، نزیک پردی دەلال، زاخۆ')
        for preset in ['standard', 'compact']:
            sec.get_by_label(template, exact=True).select_option(preset); sec.get_by_role('button', name=save, exact=True).click()
            sec.get_by_role('button', name=preview).click(); pg.wait_for_selector('.receipt')
            pg.emulate_media(media='print'); r = pg.evaluate(CHECK); pg.locator('.paper').screenshot(path=f'/tmp/print-{lang}-{preset}.png'); pg.emulate_media(media='screen')
            ok = r['mm'] == 80 and not r['outside'] and not r['clipped'] and r['shadow'] == 'none' and r['border'] == '0px'
            failed += not ok
            print('PASS' if ok else 'FAIL', lang, preset, r)
            pg.locator('.print-root .no-print button').nth(1).click()
        # cycle ckb -> bad -> en
        if lang != 'en': pg.get_by_role('button', name={'ckb': 'بادینی', 'bad': 'English'}[lang], exact=True).click()
raise SystemExit(1 if failed else 0)
