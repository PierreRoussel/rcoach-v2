const KEY = 'workout-voice'

export function readVoiceEnabled(): boolean {
  try {
    return localStorage.getItem(KEY) === 'on'
  } catch {
    return false
  }
}

export function saveVoiceEnabled(enabled: boolean) {
  try {
    localStorage.setItem(KEY, enabled ? 'on' : 'off')
  } catch {
    // Stockage indisponible : le choix vaut pour cet écran seulement.
  }
}

/** Prototype : voix du navigateur. La WebView Android n'en a pas, voir la spec (voix native). */
export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window

export function stopSpeaking() {
  if (canSpeak()) window.speechSynthesis.cancel()
}

export function speak(text: string) {
  if (!canSpeak()) return
  const synthesis = window.speechSynthesis
  synthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = 'fr-FR'
  utterance.voice = synthesis.getVoices().find((voice) => voice.lang.replace('_', '-') === 'fr-FR') ?? null
  synthesis.speak(utterance)
}
