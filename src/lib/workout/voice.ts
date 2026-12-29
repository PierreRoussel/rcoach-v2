const keyOf = (userId: string | undefined) => (userId ? `workout-voice:${userId}` : 'workout-voice')

export function readVoiceEnabled(userId?: string): boolean {
  try {
    return localStorage.getItem(keyOf(userId)) === 'on'
  } catch {
    return false
  }
}

export function saveVoiceEnabled(enabled: boolean, userId?: string) {
  try {
    localStorage.setItem(keyOf(userId), enabled ? 'on' : 'off')
  } catch {
    // Stockage indisponible : le choix vaut pour cet écran seulement.
  }
}

/** Voix du navigateur. La WebView Android n'en a pas : le réglage y reste masqué (voix native à venir). */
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
