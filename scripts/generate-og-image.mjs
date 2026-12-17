/**
 * Image de partage par défaut (Open Graph / Twitter) — PNG 1200×630, thème Obsidienne.
 * Usage : node scripts/generate-og-image.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { chromium } from 'playwright'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const outFile = path.join(root, 'public/og-share-default.png')
const iconSvg = fs.readFileSync(path.join(root, 'assets/brand/icon/rcoach-icon.svg'), 'utf8')
const phonePng = fs.readFileSync(path.join(root, 'public/marketing/phone-overload.png')).toString('base64')

const html = `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <style>
      * { box-sizing: border-box; margin: 0; }
      body {
        width: 1200px; height: 630px; overflow: hidden;
        background: #1E232C; color: #F3EFE8;
        font-family: 'Hanken Grotesk', 'Segoe UI', system-ui, sans-serif;
        display: flex; align-items: center; justify-content: space-between;
        padding: 0 80px;
      }
      .brand { display: flex; align-items: center; gap: 20px; }
      .brand svg { width: 84px; height: 84px; border-radius: 20px; }
      .brand span { font-size: 44px; font-weight: 800; letter-spacing: -0.5px; }
      h1 { margin-top: 44px; font-size: 68px; line-height: 1.06; font-weight: 800; letter-spacing: -1.5px; max-width: 680px; }
      h1 em { font-style: normal; color: #D8B26E; }
      p { margin-top: 28px; font-size: 30px; color: #CCC8BF; max-width: 640px; line-height: 1.3; }
      .phone { height: 720px; margin-top: 150px; border-radius: 36px; border: 2px solid #404858; }
    </style>
  </head>
  <body>
    <div>
      <div class="brand">${iconSvg}<span>RCoach</span></div>
      <h1>Musculation et nutrition, <em>dans une seule app</em></h1>
      <p>Carnet de séances, calories et macros, objectif de poids. Android et web.</p>
    </div>
    <img class="phone" src="data:image/png;base64,${phonePng}" alt="" />
  </body>
</html>`

const browser = await chromium.launch({ headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
  await page.setContent(html, { waitUntil: 'load' })
  await page.screenshot({ path: outFile, type: 'png' })
  console.log('wrote', path.relative(root, outFile))
} finally {
  await browser.close()
}
