// Each gesture has a short pitch envelope. Tower and revival cues cut through dense hits.
const cues = {
  cast: ['sine', 430, 820, .11], hit: ['triangle', 760, 280, .09], splash: ['triangle', 240, 75, .19],
  wall: ['square', 126, 69, .05], hurt: ['sawtooth', 190, 65, .18], gather: ['sine', 710, 1320, .24],
  egg: ['sawtooth', 360, 57, .56], reward: ['sine', 440, 1320, .52], revive: ['triangle', 196, 784, .55],
  wave: ['sine', 294, 392, .19], clear: ['triangle', 392, 784, .32], enter: ['sine', 260, 520, .28],
  victory: ['sine', 523, 1568, .64], defeat: ['triangle', 262, 98, .64],
}
const castPitch = { bolt: 430, fireball: 260, water: 590, thorn: 340, blade: 860, stone: 155, heal: 660 }
const priority = new Set(['egg', 'reward', 'revive', 'victory', 'defeat', 'hurt'])

export function createAudio(prefs) {
  let context, musicGain, effectsGain
  let scene = null
  let requested = null
  let music = null
  const buffers = new Map()
  const voices = new Set()
  const recent = new Map()

  function stopMusic() {
    requested = null
    if (music) {
      music.stop()
      music.disconnect()
      music = null
    }
  }

  async function playMusic(name) {
    const ticket = { name }
    requested = ticket
    try {
      if (!buffers.has(name)) {
        const loading = fetch(new URL(`../assets/${name}.wav`, import.meta.url))
          .then(response => {
            if (!response.ok) throw new Error('Missing score')
            return response.arrayBuffer()
          }).then(bytes => context.decodeAudioData(bytes))
        buffers.set(name, loading)
      }
      const buffer = await buffers.get(name)
      if (requested !== ticket) return
      music = context.createBufferSource()
      music.buffer = buffer
      music.loop = true
      music.connect(musicGain)
      music.start()
    } catch {
      buffers.delete(name)
      if (requested === ticket) requested = null
    }
  }

  function stopVoice(voice) {
    voice.tone.onended = null
    voice.tone.stop()
    voice.tone.disconnect()
    voice.gain.disconnect()
    voices.delete(voice)
  }

  function sync() {
    if (!context) return
    musicGain.gain.value = prefs.muted ? 0 : prefs.music / 100
    effectsGain.gain.value = prefs.muted ? 0 : prefs.effects / 100
    const track = !prefs.muted && prefs.music && (scene === 'explore' || scene === 'battle') ? scene : null
    if (track !== (requested?.name ?? null)) {
      stopMusic()
      if (track) playMusic(track)
    }
    if (!scene || prefs.muted || !prefs.effects) {
      for (const voice of voices) stopVoice(voice)
      recent.clear()
    }
    if (!scene || prefs.muted) context.suspend().catch(() => {})
    else context.resume().catch(() => {})
  }

  return {
    unlock() {
      if (!context) {
        if (!window.AudioContext) return
        try { context = new AudioContext() } catch { return }
        musicGain = context.createGain()
        effectsGain = context.createGain()
        musicGain.connect(context.destination)
        effectsGain.connect(context.destination)
        sync()
      } else if (scene && !prefs.muted && context.state !== 'running') {
        context.resume().catch(() => {})
      }
    },
    scene(next) {
      if (scene === next) return
      scene = next
      sync()
    },
    settings: sync,
    play(events) {
      if (!context || !scene || prefs.muted || !prefs.effects) return
      const now = context.currentTime
      for (const event of events) {
        const kind = event.kind === 'result' ? event.outcome : event.kind === 'death' ? 'defeat' : event.kind
        const cue = cues[kind]
        if (!cue || now - (recent.get(kind) ?? -1) < .045) continue
        if (voices.size >= 6) {
          if (!priority.has(kind)) continue
          const weakest = [...voices].find(voice => !priority.has(voice.kind))
          if (!weakest) continue
          stopVoice(weakest)
        }
        const [wave, start, end, length] = cue
        const pitch = kind === 'cast' ? castPitch[event.spell] ?? start : start
        const tone = context.createOscillator()
        const gain = context.createGain()
        tone.type = wave
        tone.frequency.setValueAtTime(pitch, now)
        tone.frequency.exponentialRampToValueAtTime(end * pitch / start, now + length)
        gain.gain.setValueAtTime(.0001, now)
        gain.gain.exponentialRampToValueAtTime(wave === 'sawtooth' || wave === 'square' ? .07 : .16, now + .009)
        gain.gain.exponentialRampToValueAtTime(.0001, now + length)
        tone.connect(gain).connect(effectsGain)
        const voice = { kind, tone, gain }
        voices.add(voice)
        recent.set(kind, now)
        tone.onended = () => { voices.delete(voice); tone.disconnect(); gain.disconnect() }
        tone.start(now)
        tone.stop(now + length)
      }
    },
  }
}
