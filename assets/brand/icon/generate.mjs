// Génère toutes les déclinaisons du logo RCoach (jauge en C + R monoligne) depuis une seule géométrie :
// - sources SVG/PNG de marque (assets/brand/icon)
// - Android téléphone + Wear : icône adaptative, monochrome (Android 13+), PNG mipmap de repli
// - Web / PWA : favicon SVG + PNG, apple-touch-icon, icônes PWA any + maskable, logo in-app
// Usage : npm run generate:brand-assets
import { copyFile, mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '../../..')
const PUBLIC = path.join(ROOT, 'public')
const ANDROID_RES = [
  path.join(ROOT, 'android/app/src/main/res'),
  path.join(ROOT, 'android/wear/src/main/res'),
]
const IOS_APPICON = path.join(ROOT, 'ios/App/App/Assets.xcassets/AppIcon.appiconset')
const IOS_SPLASH = path.join(ROOT, 'ios/App/App/Assets.xcassets/Splash.imageset')

const COLORS = {
  bg: '#1E232C', // Obsidienne
  gold: '#D8B26E', // champagne
  cream: '#F3EFE8',
  trackAlpha: 0.22,
}

// Variante thème clair (Crème) : logo in-app quand l'app est en light.
const LIGHT = {
  bg: '#F2ECDF',
  gold: '#9E7C36', // --accent-ui clair, contraste suffisant sur crème
  ink: '#1A1B1F',
  trackAlpha: 0.12,
}

// Canevas adaptatif Android : 108 × 108 dp, zone visible ≈ 72 dp centrés, zone sûre = cercle Ø66.
// La jauge occupe ~63 % de la zone visible (Ø extérieur 45,5 dp) : marge confortable sous tous les masques.
const C = 54
const GAUGE = { r: 20, width: 5.5 }
const R_STROKE = 3

const pt = (deg, r = GAUGE.r) => {
  const a = (deg * Math.PI) / 180
  return [+(C + r * Math.cos(a)).toFixed(2), +(C - r * Math.sin(a)).toFixed(2)]
}
const [sx, sy] = pt(45) // départ en haut à droite, ouverture du C à droite
const [ex, ey] = pt(-45)
const [gx, gy] = pt(240) // fin du remplissage or (~2/3)

const PATHS = {
  track: `M${sx},${sy} A${GAUGE.r},${GAUGE.r} 0 1,0 ${ex},${ey}`,
  gauge: `M${sx},${sy} A${GAUGE.r},${GAUGE.r} 0 1,0 ${gx},${gy}`,
  // R sans fût : barre haute, boucle, barre basse décalée, jambe en diagonale
  bowl: 'M45.7,45.1 H56.45 A5,5 0 0,1 56.45,55.1 H51.7',
  leg: 'M58,55.2 L62.4,62.9',
}

/** Recadrages (unités du canevas 108) selon l'usage. */
const CROP = {
  adaptive: 108, // calque Android complet
  visible: 72, // ce que montre un lanceur Android / iOS / Play Store
  maskable: 90, // PWA maskable : glyphe dans la zone sûre (cercle 80 %)
  favicon: 60, // petites tailles : glyphe agrandi pour rester lisible
}

function layers({ track, gauge, r, trackAlpha = COLORS.trackAlpha }) {
  const s = (d, color, w, opacity = 1) =>
    `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${opacity < 1 ? ` stroke-opacity="${opacity}"` : ''}/>`
  return [
    s(PATHS.track, track, GAUGE.width, trackAlpha),
    s(PATHS.gauge, gauge, GAUGE.width),
    s(PATHS.bowl, r, R_STROKE),
    s(PATHS.leg, r, R_STROKE),
  ].join('\n  ')
}

const BRAND = layers({ track: COLORS.cream, gauge: COLORS.gold, r: COLORS.cream })

/**
 * @param {{ crop?: number, size?: number, background?: string, radius?: number, glyph?: string }} o
 * radius : arrondi du fond en fraction du côté (0 = carré plein, sans coins).
 */
function svg({ crop = CROP.adaptive, size, background, radius = 0, glyph = BRAND }) {
  const o = (108 - crop) / 2
  const sizeAttr = size ? ` width="${size}" height="${size}"` : ''
  const bg = background
    ? `<rect x="${o}" y="${o}" width="${crop}" height="${crop}"${radius ? ` rx="${+(crop * radius).toFixed(2)}"` : ''} fill="${background}"/>\n  `
    : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${o} ${o} ${crop} ${crop}"${sizeAttr}>
  ${bg}${glyph}
</svg>
`
}

// ---------- Android ----------

function vectorDrawable(colors) {
  const p = (d, color, w, alpha = 1) => `    <path
        android:pathData="${d}"
        android:strokeColor="${color}"
        android:strokeWidth="${w}"${alpha < 1 ? `\n        android:strokeAlpha="${alpha}"` : ''}
        android:strokeLineCap="round"
        android:strokeLineJoin="round" />`
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- Généré par assets/brand/icon/generate.mjs — ne pas éditer à la main. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
${p(PATHS.track, colors.track, GAUGE.width, COLORS.trackAlpha)}
${p(PATHS.gauge, colors.gauge, GAUGE.width)}
${p(PATHS.bowl, colors.r, R_STROKE)}
${p(PATHS.leg, colors.r, R_STROKE)}
</vector>
`
}

const ADAPTIVE = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@drawable/ic_launcher_foreground"/>
    <monochrome android:drawable="@drawable/ic_launcher_monochrome"/>
</adaptive-icon>
`

const BACKGROUND_COLOR = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">${COLORS.bg}</color>
</resources>
`

const DENSITIES = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 }

async function writeAndroid(page, res) {
  const w = async (rel, content) => {
    await mkdir(path.dirname(path.join(res, rel)), { recursive: true })
    await writeFile(path.join(res, rel), content)
  }
  await w(
    'drawable/ic_launcher_foreground.xml',
    vectorDrawable({ track: COLORS.cream, gauge: COLORS.gold, r: COLORS.cream }),
  )
  await w(
    'drawable/ic_launcher_monochrome.xml',
    vectorDrawable({ track: '#FFFFFFFF', gauge: '#FFFFFFFF', r: '#FFFFFFFF' }),
  )
  await w('mipmap-anydpi-v26/ic_launcher.xml', ADAPTIVE)
  await w('mipmap-anydpi-v26/ic_launcher_round.xml', ADAPTIVE)
  await w('values/ic_launcher_background.xml', BACKGROUND_COLOR)

  // PNG de repli (lanceurs qui ignorent l'adaptatif)
  for (const [density, px] of Object.entries(DENSITIES)) {
    const dir = path.join(res, `mipmap-${density}`)
    await mkdir(dir, { recursive: true })
    const base = { crop: CROP.visible, size: px, background: COLORS.bg }
    await render(page, svg({ ...base, radius: 0.22 }), path.join(dir, 'ic_launcher.png'), px)
    await render(page, svg({ ...base, radius: 0.5 }), path.join(dir, 'ic_launcher_round.png'), px)
  }
}

// ---------- Rendu ----------

async function render(page, markup, outPath, size) {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(
    `<!doctype html><style>*{margin:0}body{background:transparent}svg{display:block}</style>${markup}`,
  )
  await page.screenshot({ path: outPath, omitBackground: true })
}

async function main() {
  const brand = (f) => path.join(HERE, f)
  const pub = (f) => path.join(PUBLIC, f)

  // Sources de marque
  await writeFile(brand('rcoach-icon.svg'), svg({ background: COLORS.bg }))
  await writeFile(brand('rcoach-icon-foreground.svg'), svg({}))
  await writeFile(
    brand('rcoach-icon-monochrome.svg'),
    svg({ glyph: layers({ track: '#000', gauge: '#000', r: '#000' }) }),
  )

  // Web : logo in-app (carré plein, arrondi en CSS) + favicon vectoriel
  const logoSvg = svg({ crop: CROP.visible, background: COLORS.bg })
  const faviconSvg = svg({ crop: CROP.favicon, background: COLORS.bg, radius: 0.22 })
  await writeFile(pub('logo.svg'), logoSvg)
  await writeFile(
    pub('logo-light.svg'),
    svg({
      crop: CROP.visible,
      background: LIGHT.bg,
      glyph: layers({ track: LIGHT.ink, gauge: LIGHT.gold, r: LIGHT.ink, trackAlpha: LIGHT.trackAlpha }),
    }),
  )
  await writeFile(pub('favicon.svg'), faviconSvg)

  const browser = await chromium.launch()
  const page = await browser.newPage()

  for (const res of ANDROID_RES) await writeAndroid(page, res)
  await writeIos(page)

  const visible = (size, radius = 0) => svg({ crop: CROP.visible, size, background: COLORS.bg, radius })
  const pngs = [
    // Carrés pleins : l'OS / la plateforme applique son propre masque
    [brand('rcoach-icon-1024.png'), svg({ size: 1024, background: COLORS.bg }), 1024],
    [brand('play-store-512.png'), visible(512), 512],
    [pub('logo.png'), visible(512), 512],
    [pub('apple-touch-icon.png'), visible(180), 180],
    [pub('pwa-maskable-512.png'), svg({ crop: CROP.maskable, size: 512, background: COLORS.bg }), 512],
    // PWA « any » : affichée telle quelle (bureau, Chrome) → coins arrondis intégrés
    [pub('pwa-192.png'), visible(192, 0.22), 192],
    [pub('pwa-512.png'), visible(512, 0.22), 512],
    [pub('favicon-32x32.png'), svg({ crop: CROP.favicon, size: 32, background: COLORS.bg, radius: 0.22 }), 32],
    [pub('favicon-16x16.png'), svg({ crop: CROP.favicon, size: 16, background: COLORS.bg, radius: 0.22 }), 16],
  ]
  for (const [out, markup, size] of pngs) await render(page, markup, out, size)

  await browser.close()
  console.log('Icônes générées (Android, Wear, iOS, web/PWA, sources).')
}

async function writeIos(page) {
  await mkdir(IOS_APPICON, { recursive: true })
  await mkdir(IOS_SPLASH, { recursive: true })
  await render(
    page,
    svg({ crop: CROP.visible, size: 1024, background: COLORS.bg }),
    path.join(IOS_APPICON, 'AppIcon-512@2x.png'),
    1024,
  )

  const splashSize = 2732
  const splashMarkup = `<svg xmlns="http://www.w3.org/2000/svg" width="${splashSize}" height="${splashSize}" viewBox="0 0 ${splashSize} ${splashSize}">
  <rect width="100%" height="100%" fill="${COLORS.bg}"/>
</svg>`
  const splashPath = path.join(IOS_SPLASH, 'splash-2732x2732.png')
  await render(page, splashMarkup, splashPath, splashSize)
  await copyFile(splashPath, path.join(IOS_SPLASH, 'splash-2732x2732-1.png'))
  await copyFile(splashPath, path.join(IOS_SPLASH, 'splash-2732x2732-2.png'))
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
