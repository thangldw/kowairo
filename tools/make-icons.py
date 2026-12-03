"""Renders the app icons from an inline SVG using headless Chrome (via Playwright)."""
import sys
from playwright.sync_api import sync_playwright

MARK = '''<path d="M96 316 C150 316 160 176 232 176 S 316 330 416 330" fill="none" stroke="#7FE3D8" stroke-width="44" stroke-linecap="round" opacity=".45"/>
<path d="M96 300 C160 300 176 204 240 204 S 330 318 416 318" fill="none" stroke="#FF7AA8" stroke-width="18" stroke-linecap="round"/>'''

def svg(size, scale):
    inner = f'<g transform="translate(256 256) scale({scale}) translate(-256 -256)">{MARK}</g>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 512 512"><rect width="512" height="512" fill="#14212B"/>{inner}</svg>'

out = sys.argv[1]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for name, size, scale in [('icon-180', 180, 1.0), ('icon-192', 192, 1.0), ('icon-512', 512, 1.0), ('icon-maskable-512', 512, 0.72)]:
        page = b.new_page(viewport={'width': size, 'height': size})
        page.set_content(f'<body style="margin:0">{svg(size, scale)}</body>')
        page.screenshot(path=f'{out}/{name}.png')
        page.close()
    b.close()
