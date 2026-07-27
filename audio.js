// NEON OVERDRIVE - Procedural Synth Audio Engine (audio.js)
// Act as a Principal Software Engineer & Arcade Audio Designer

const audioEngine = (function() {
  let audioCtx = null;
  let masterGain = null;
  let sfxVolume = 0.5;
  let schedulerTimer = null;
  
  // Track State
  let audioEnabled = true;
  let isPlaying = false;
  let isBossActive = false;
  let currentSpeed = 45;
  
  // Sequencer Settings
  let nextNoteTime = 0.0;
  let currentStep = 0;
  const tempo = 118;
  const secondsPerStep = 60.0 / tempo / 2; // 8th notes
  
  // Noise Buffer Caching
  let noiseBuffer = null;

  // Notes configuration (Frequencies in Hz)
  const NOTES = {
    C2: 65.41, Eb2: 77.78, F2: 87.31, G2: 98.00, Ab2: 103.83, Bb2: 116.54,
    C3: 130.81, Eb3: 155.56, F3: 174.61, G3: 196.00, Ab3: 207.65, Bb3: 233.08,
    C4: 261.63, Eb4: 311.13, F4: 349.23, G4: 392.00, Ab4: 415.30, Bb4: 466.16,
    C5: 523.25, Eb5: 622.25, F5: 698.46, G5: 783.99, Bb5: 932.33, C6: 1046.50
  };

  // Base patterns (16 steps)
  // Bassline patterns (Classic Mode: C minor drive)
  const bassClassic = [
    'C2', 'C3', 'C2', 'C3', 'Eb2', 'Eb3', 'Eb2', 'Eb3',
    'G2', 'G3', 'G2', 'G3', 'Bb2', 'Bb3', 'F2', 'F3'
  ];
  
  // Boss Bassline: Heavy, industrial, minor-second shifts (C -> Db)
  const bassBoss = [
    'C2', 'C2', 'C3', 'C2', 'C2', 'C2', 'Db2', 'Db2',
    'C2', 'C2', 'C3', 'C2', 'C2', 'C2', 'Eb2', 'Db2'
  ];

  // Lead arpeggio melody (only active at high speeds)
  const leadMelody = [
    'C4', 'Eb4', 'G4', 'Bb4', 'C5', 'Bb4', 'G4', 'Eb4',
    'F4', 'Ab4', 'C5', 'Eb5', 'F5', 'Eb5', 'C5', 'Ab4'
  ];

  function init() {
    if (audioCtx) return;
    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      masterGain = audioCtx.createGain();
      masterGain.gain.setValueAtTime(audioEnabled ? 0.35 : 0.0, audioCtx.currentTime);
      masterGain.connect(audioCtx.destination);
      createNoiseBuffer();
    } catch(e) {
      console.error("Web Audio API not supported", e);
      audioCtx = null;
      masterGain = null;
    }
  }

  function createNoiseBuffer() {
    if (!audioCtx) return;
    const bufferSize = audioCtx.sampleRate * 2.0; // 2 seconds
    noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
  }

  function start() {
    init();
    if (!audioCtx || !masterGain) return;
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(e => console.error("Cannot resume audio", e));
    }
    if (isPlaying) return;
    
    isPlaying = true;
    nextNoteTime = audioCtx.currentTime;
    currentStep = 0;
    schedulerTimer = setInterval(scheduler, 40);
  }

  function stop() {
    if (schedulerTimer) {
      clearInterval(schedulerTimer);
      schedulerTimer = null;
    }
    isPlaying = false;
  }

  function scheduler() {
    while (nextNoteTime < audioCtx.currentTime + 0.1) {
      scheduleStep(currentStep, nextNoteTime);
      nextStep();
    }
  }

  function nextStep() {
    currentStep = (currentStep + 1) % 16;
    nextNoteTime += secondsPerStep;
  }

  // Sequencer beat scheduler
  function scheduleStep(step, time) {
    if (isBossActive) {
      scheduleBossRhythm(step, time);
    } else {
      scheduleClassicRhythm(step, time);
    }
  }

  // Classic synthwave progression
  function scheduleClassicRhythm(step, time) {
    // 1. Bassline (Kick/Bass active from start)
    const noteName = bassClassic[step];
    const freq = NOTES[noteName] || 65.41;
    playBassSynth(freq, time, 0.18, 0.2);

    // 2. Kick Drum (Steps 0, 4, 8, 12)
    if (step % 4 === 0) {
      playKickSynth(time, 0.42);
    }

    // 3. Hi-Hats (Faded in based on game speed, active > 52 MPH)
    if (currentSpeed > 52 && step % 2 === 1) {
      playHatSynth(time, 0.05);
    }

    // 4. Snare Drum (Faded in based on game speed, active > 65 MPH, on backbeats 4, 12)
    if (currentSpeed > 65 && (step === 4 || step === 12)) {
      playSnareSynth(time, 0.16);
    }

    // 5. Lead Arpeggio Melody (Faded in at high speeds > 80 MPH)
    if (currentSpeed > 80 && step % 2 === 0) {
      const leadNote = leadMelody[step];
      const leadFreq = NOTES[leadNote] || 261.63;
      playLeadSynth(leadFreq, time, 0.08, 0.18);
    }
  }

  // Industrial Boss Theme rhythm
  function scheduleBossRhythm(step, time) {
    // Heavy minor-second bassline
    const noteName = bassBoss[step];
    const freq = NOTES[noteName] || 65.41;
    playBassSynth(freq, time, 0.25, 0.15, 'sawtooth'); // aggressive saw

    // Double Kick beat (Steps 0, 2, 4, 8, 10, 12)
    if (step === 0 || step === 2 || step === 4 || step === 8 || step === 10 || step === 12) {
      playKickSynth(time, 0.5);
    }

    // Heavy industrial snare on 4, 12, 14
    if (step === 4 || step === 12 || step === 14) {
      playSnareSynth(time, 0.24, 600); // lower resonance filter for heavy slam
    }

    // Fast high-pitch metal ticks (Hi-hats on every step)
    playHatSynth(time, 0.03, 9000);
  }

  // --- SYNTH GENERATORS ---

  function playBassSynth(freq, time, volume, duration, type = 'sawtooth') {
    if (!audioCtx) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const filter = audioCtx.createBiquadFilter();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(350, time);
    filter.frequency.exponentialRampToValueAtTime(140, time + duration);

    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);

    osc.start(time);
    osc.stop(time + duration);
  }

  function playLeadSynth(freq, time, volume, duration) {
    if (!audioCtx) return;
    const osc1 = audioCtx.createOscillator();
    const osc2 = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const filter = audioCtx.createBiquadFilter();

    // Detuned sawtooth oscillators for chorus effect
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(freq - 2, time);
    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(freq + 2, time);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq * 1.8, time);
    filter.frequency.exponentialRampToValueAtTime(freq * 0.9, time + duration);
    filter.Q.setValueAtTime(3.0, time);

    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + duration);
    osc2.stop(time + duration);
  }

  function playKickSynth(time, volume) {
    if (!audioCtx) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, time);
    osc.frequency.exponentialRampToValueAtTime(40, time + 0.12);

    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.12);

    osc.connect(gain);
    gain.connect(masterGain);

    osc.start(time);
    osc.stop(time + 0.12);
  }

  function playSnareSynth(time, volume, filterFreq = 950) {
    if (!audioCtx || !noiseBuffer) return;
    const source = audioCtx.createBufferSource();
    source.buffer = noiseBuffer;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, time);

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.15);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);

    source.start(time);
    source.stop(time + 0.15);
  }

  function playHatSynth(time, volume, filterFreq = 7000) {
    if (!audioCtx || !noiseBuffer) return;
    const source = audioCtx.createBufferSource();
    source.buffer = noiseBuffer;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(filterFreq, time);

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.04);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);

    source.start(time);
    source.stop(time + 0.04);
  }

  // --- SOUND EFFECTS (SFX) ---

  function playCoinSFX(rarity = 'common') {
    if (!audioCtx || !audioEnabled) return;
    
    // Choose base notes depending on coin tier rarity
    let notes = [NOTES.C5, NOTES.E5];
    if (rarity === 'rare') notes = [NOTES.E5, NOTES.G5, NOTES.B5];
    else if (rarity === 'epic') notes = [NOTES.G5, NOTES.B5, NOTES.D6];
    else if (rarity === 'legendary') notes = [NOTES.C6, NOTES.E6, NOTES.G6, NOTES.C6 * 2];
    else if (rarity === 'mythic') notes = [NOTES.E6, NOTES.A6, NOTES.B6, NOTES.E6 * 2, NOTES.A6 * 2];

    const now = audioCtx.currentTime;
    notes.forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.04);

      gain.gain.setValueAtTime(0.12 * sfxVolume, now + i * 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.04 + 0.1);

      osc.connect(gain);
      gain.connect(masterGain);

      osc.start(now + i * 0.04);
      osc.stop(now + i * 0.04 + 0.1);
    });
  }

  function playLaneSwitchSFX() {
    if (!audioCtx || !audioEnabled) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const filter = audioCtx.createBiquadFilter();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(680, audioCtx.currentTime + 0.12);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(800, audioCtx.currentTime);

    gain.gain.setValueAtTime(0.2 * sfxVolume, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.12);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);

    osc.start();
    osc.stop(audioCtx.currentTime + 0.12);
  }

  function playStartSFX() {
    if (!audioCtx || !audioEnabled) return;
    const now = audioCtx.currentTime;
    const chords = [NOTES.C4, NOTES.E4, NOTES.G4, NOTES.C5];
    
    chords.forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      const filter = audioCtx.createBiquadFilter();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + i * 0.06);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(freq * 1.5, now + i * 0.06);

      gain.gain.setValueAtTime(0.12 * sfxVolume, now + i * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.2);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(masterGain);

      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 0.2);
    });
  }

  function playCrashSFX() {
    if (!audioCtx || !audioEnabled) return;
    const now = audioCtx.currentTime;

    // 1. Giant noise explosion
    if (noiseBuffer) {
      const noiseSource = audioCtx.createBufferSource();
      noiseSource.buffer = noiseBuffer;

      const filter = audioCtx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1300, now);
      filter.frequency.exponentialRampToValueAtTime(50, now + 1.5);

      const gain = audioCtx.createGain();
      gain.gain.setValueAtTime(0.8 * sfxVolume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.5);

      noiseSource.connect(filter);
      filter.connect(gain);
      gain.connect(masterGain);

      noiseSource.start(now);
      noiseSource.stop(now + 1.5);
    }

    // 2. Low-frequency sub rumble drop
    const subOsc = audioCtx.createOscillator();
    const subGain = audioCtx.createGain();

    subOsc.type = 'sawtooth';
    subOsc.frequency.setValueAtTime(140, now);
    subOsc.frequency.linearRampToValueAtTime(10, now + 1.2);

    subGain.gain.setValueAtTime(0.6 * sfxVolume, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);

    subOsc.connect(subGain);
    subGain.connect(masterGain);

    subOsc.start(now);
    subOsc.stop(now + 1.2);
  }

  function playNearMissSFX() {
    if (!audioCtx || !audioEnabled) return;
    
    // Quick, high pitch bend that boosts the tempo feeling
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const filter = audioCtx.createBiquadFilter();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(300, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1200, audioCtx.currentTime + 0.08);
    osc.frequency.exponentialRampToValueAtTime(400, audioCtx.currentTime + 0.15);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(800, audioCtx.currentTime);

    gain.gain.setValueAtTime(0.35 * sfxVolume, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.15);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);

    osc.start();
    osc.stop(audioCtx.currentTime + 0.15);
  }

  function playPowerupSFX(type) {
    if (!audioCtx || !audioEnabled) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    if (type === 'shield') {
      // Rising metal gong chime
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.25);
    } else if (type === 'magnet') {
      // Sci-fi pulse
      osc.type = 'sine';
      osc.frequency.setValueAtTime(600, now);
      osc.frequency.linearRampToValueAtTime(300, now + 0.1);
      osc.frequency.linearRampToValueAtTime(900, now + 0.2);
    } else if (type === 'double') {
      // Dual octave beep
      osc.type = 'square';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.setValueAtTime(880, now + 0.08);
    } else if (type === 'hyper') {
      // Fast pitch acceleration swoop
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(100, now);
      osc.frequency.exponentialRampToValueAtTime(2000, now + 0.35);
    }

    gain.gain.setValueAtTime(0.18 * sfxVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    osc.connect(gain);
    gain.connect(masterGain);

    osc.start();
    osc.stop(now + 0.3);
  }

  function setSpeed(speed) {
    currentSpeed = speed;
  }

  function setBossActive(active) {
    if (isBossActive === active) return;
    isBossActive = active;
    // Crossfade: clear note scheduler tracker, restart scheduler beat timing
    if (audioCtx) {
      nextNoteTime = audioCtx.currentTime;
      currentStep = 0;
    }
  }

  function toggleMute() {
    audioEnabled = !audioEnabled;
    if (masterGain && audioCtx) {
      masterGain.gain.setValueAtTime(audioEnabled ? 0.35 : 0.0, audioCtx.currentTime);
    }
    return audioEnabled;
  }

  function playBackgroundMusic() {
    // Background music plays through the scheduler rhythm
  }

  return {
    init,
    start,
    stop,
    playCoinSFX,
    playLaneSwitchSFX,
    playStartSFX,
    playCrashSFX,
    playNearMissSFX,
    playPowerupSFX,
    setSpeed,
    setBossActive,
    toggleMute,
    playBackgroundMusic,
    isEnabled: () => audioEnabled
  };
})();
