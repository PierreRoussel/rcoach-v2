/**
 * Cohérence des versions Android téléphone / montre (SPEC-DISP-003).
 *
 * Source unique : `android/variables.gradle` (appVersionCode, appVersionName,
 * wearVersionCodeOffset). Les modules `:app` et `:wear` partagent l'applicationId
 * `com.rcoach.app` (Data Layer + fiche Play unique) : Google Play exige alors un
 * versionCode distinct par APK/AAB, d'où l'offset montre. Le versionName reste identique.
 */

/** Plafond versionCode accepté par Google Play. */
export const PLAY_MAX_VERSION_CODE = 2100000000

function stripComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
}

function unquote(value) {
  const match = value.match(/^(['"])(.*)\1$/)
  return match ? match[2] : value
}

/** Valeurs `ext { clé = valeur }` de variables.gradle (chaînes déquotées, entiers parsés). */
export function parseGradleExt(text) {
  const out = {}
  for (const match of stripComments(text).matchAll(/^\s*(\w+)\s*=\s*(.+?)\s*$/gm)) {
    const raw = unquote(match[2])
    out[match[1]] = /^\d+$/.test(raw) ? Number(raw) : raw
  }
  return out
}

/** Expressions brutes de `defaultConfig { … }` : applicationId, versionCode, versionName. */
export function parseDefaultConfig(text) {
  const clean = stripComments(text)
  const start = clean.indexOf('defaultConfig')
  if (start < 0) return {}
  const block = clean.slice(start, clean.indexOf('}', start))
  const pick = (key) => block.match(new RegExp(`\\b${key}\\s*=?\\s*(.+?)\\s*$`, 'm'))?.[1]
  return {
    applicationId: pick('applicationId') && unquote(pick('applicationId')),
    versionCode: pick('versionCode'),
    versionName: pick('versionName'),
  }
}

/** Évalue `rootProject.ext.a + rootProject.ext.b` / littéraux avec les valeurs ext. */
export function resolveGradleExpression(expression, ext) {
  if (expression == null) return undefined
  const terms = expression.split('+').map((term) => term.trim())
  const values = terms.map((term) => {
    const ref = term.match(/^(?:rootProject\.)?(?:ext\.)?(\w+)$/)
    if (/^\d+$/.test(term)) return Number(term)
    if (/^(['"]).*\1$/.test(term)) return unquote(term)
    if (ref && ref[1] in ext) return ext[ref[1]]
    throw new Error(`expression Gradle non résolue : ${expression}`)
  })
  return values.length === 1 ? values[0] : values.reduce((acc, value) => acc + value)
}

/**
 * @param {{ variables: string, app: string, wear: string }} sources contenu des fichiers Gradle
 */
export function checkAndroidVersions(sources) {
  const ext = parseGradleExt(sources.variables)
  const errors = []
  const resolveModule = (label, text) => {
    const config = parseDefaultConfig(text)
    try {
      return {
        applicationId: config.applicationId,
        versionCode: resolveGradleExpression(config.versionCode, ext),
        versionName: resolveGradleExpression(config.versionName, ext),
        raw: config,
      }
    } catch (error) {
      errors.push(`${label} : ${error.message}`)
      return { applicationId: config.applicationId, raw: config }
    }
  }
  const phone = resolveModule('app', sources.app)
  const wear = resolveModule('wear', sources.wear)

  if (!Number.isInteger(ext.appVersionCode) || ext.appVersionCode <= 0) {
    errors.push('variables.gradle : appVersionCode doit être un entier > 0.')
  }
  if (typeof ext.appVersionName !== 'string' || !/^\d+\.\d+\.\d+$/.test(ext.appVersionName)) {
    errors.push('variables.gradle : appVersionName doit suivre le format X.Y.Z.')
  }
  // Source unique : les modules ne doivent pas coder en dur leurs numéros.
  for (const [label, mod] of [
    ['app', phone],
    ['wear', wear],
  ]) {
    if (!/appVersionCode/.test(mod.raw.versionCode ?? '')) {
      errors.push(`${label}/build.gradle : versionCode doit dériver de rootProject.ext.appVersionCode.`)
    }
    if (!/appVersionName/.test(mod.raw.versionName ?? '')) {
      errors.push(`${label}/build.gradle : versionName doit être rootProject.ext.appVersionName.`)
    }
    if (Number.isInteger(mod.versionCode) && mod.versionCode > PLAY_MAX_VERSION_CODE) {
      errors.push(`${label} : versionCode ${mod.versionCode} dépasse le plafond Play (${PLAY_MAX_VERSION_CODE}).`)
    }
  }
  if (phone.versionName !== undefined && phone.versionName !== wear.versionName) {
    errors.push(`versionName différent : téléphone ${phone.versionName} ≠ montre ${wear.versionName}.`)
  }
  if (phone.applicationId === wear.applicationId && phone.applicationId) {
    if (!(Number.isInteger(ext.wearVersionCodeOffset) && ext.wearVersionCodeOffset > 0)) {
      errors.push('variables.gradle : wearVersionCodeOffset doit être un entier > 0 (applicationId partagé).')
    }
    if (Number.isInteger(phone.versionCode) && phone.versionCode === wear.versionCode) {
      errors.push(`versionCode identique (${phone.versionCode}) pour téléphone et montre sous le même applicationId.`)
    }
    if (
      Number.isInteger(ext.appVersionCode) &&
      Number.isInteger(ext.wearVersionCodeOffset) &&
      ext.appVersionCode >= ext.wearVersionCodeOffset
    ) {
      errors.push('appVersionCode a rattrapé wearVersionCodeOffset : les plages téléphone/montre se chevauchent.')
    }
  }

  return { ok: errors.length === 0, errors, phone, wear }
}
