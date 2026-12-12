"""Renders docs/report/Project_Report.html to docs/Project_Report.pdf (needs: pip install playwright && playwright install chromium).
Alternative without Python: open the HTML in Chrome/Edge -> Ctrl+P -> Save as PDF (A4, background graphics on)."""
import asyncio, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        page = await b.new_page()
        await page.goto((ROOT / 'docs/report/Project_Report.html').as_uri())
        await page.wait_for_load_state('networkidle')
        await page.pdf(path=str(ROOT / 'docs/Project_Report.pdf'), format='A4', print_background=True, prefer_css_page_size=True,
                       display_header_footer=True, header_template='<span></span>',
                       footer_template='<div style="font-size:8px;width:100%;text-align:center;color:#5b6878;font-family:Arial">SRTD project report &nbsp;|&nbsp; page <span class="pageNumber"></span> of <span class="totalPages"></span></div>')
        await b.close()
asyncio.run(main())
