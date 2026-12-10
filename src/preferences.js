export const PREFERENCES_KEY = 'saramu_preferences'
const defaults = { music: 55, effects: 70, muted: false, hints: true, moved: false, cast: false }

export function readPreferences(storage) {
  const prefs = { ...defaults }
  try {
    const saved = JSON.parse(storage.getItem(PREFERENCES_KEY))
    for (const [key, fallback] of Object.entries(defaults)) {
      const value = saved?.[key]
      if (typeof fallback === 'boolean' && typeof value === 'boolean') prefs[key] = value
      if (typeof fallback === 'number' && Number.isFinite(value)) prefs[key] = Math.max(0, Math.min(100, value))
    }
  } catch { /* Audio and hints also work with in-memory settings. */ }
  return prefs
}

export function changePreferences(storage, prefs, changes) {
  Object.assign(prefs, changes)
  try { storage.setItem(PREFERENCES_KEY, JSON.stringify(prefs)) } catch { /* Keep the session settings. */ }
}
