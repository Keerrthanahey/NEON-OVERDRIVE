// NEON OVERDRIVE - Game Orchestrator & State Controller (game.js)
// Act as a Principal Software Engineer & Arcade Game Designer

// Global States
let gameState = 'START'; // START, GARAGE, PLAYING, CRASHED, GAMEOVER
let activeMode = 'classic'; // classic, endless, timeattack, zen
let playerShip = null;
let crashTime = 0;
let autoRestartTimer = null;

// Stats & Economy
let score = 0;
let coins = parseInt(localStorage.getItem('neon_coins') || '0');
let xp = parseInt(localStorage.getItem('neon_xp') || '0');
let level = parseInt(localStorage.getItem('neon_level') || '1');
let highScore = parseInt(localStorage.getItem('neon_high_score_' + activeMode) || '0');

// Gameplay trackers
let speed = 0;
const baseSpeed = 45;
let survivalTime = 0;
let nearMissCount = 0;
let lastTime = 0;

// Lanes System
let currentLane = 1; // 0: Left (-6), 1: Center (0), 2: Right (6)
let targetX = 0;

// Spawning intervals
let obstacleSpawnTimer = 0;
let coinSpawnTimer = 0;
let weatherCycleTimer = 0;
let trafficSpawnTimer = 0;
let bossSpawnTimer = 0;

// Time Attack variables
let timeAttackRemaining = 35.0; // 35 seconds to start

// Combo system
let comboCount = 0;
let comboTimer = 0.0;
const maxComboDuration = 3.0; // combo resets if inactive for 3s

// Power-ups structures
const powerups = {
  shield: { active: false, time: 0, duration: 8.0, htmlId: 'pow-shield' },
  magnet: { active: false, time: 0, duration: 10.0, htmlId: 'pow-magnet' },
  double: { active: false, time: 0, duration: 12.0, htmlId: 'pow-double' },
  hyper:  { active: false, time: 0, duration: 5.0,  htmlId: 'pow-hyper' }
};

// Garage Unlocks
const unlocks = JSON.parse(localStorage.getItem('neon_unlocks') || JSON.stringify({
  ships: ['falcon'],
  trails: ['plasma']
}));

// Setup Game Loop on Load
window.addEventListener('load', () => {
  // Check if user is logged in
  const loggedUser = localStorage.getItem('neon_logged_user');
  if (!loggedUser) {
    window.location.href = 'login.html';
    return;
  }

  // Wait for Three.js to load
  if (typeof THREE === 'undefined') {
    console.error('Three.js not loaded');
    return;
  }

  const container = document.getElementById('canvas-container');
  if (!container) {
    console.error('Canvas container not found');
    return;
  }

  try {
    gameEngine.init(container);
    audioEngine.init();
    
    // Create first player ship
    rebuildPlayerShip();
    
    // UI setups
    loadGarageStatus();
    setupTiltMenu();
    setupUIEventListeners();
    
    // Start animate frame tick
    requestAnimationFrame(gameLoop);
  } catch (e) {
    console.error('Game initialization error:', e);
  }
});

// Rebuilds 3D ship mesh inside scene depending on selected garage model
function rebuildPlayerShip() {
  const scene = gameEngine.getScene();
  if (playerShip) scene.remove(playerShip);
  
  const shipType = gameEntities.getSelectedShip();
  playerShip = gameEntities.buildShip(shipType);
  scene.add(playerShip);
}

// 3D Card Mouse Tilt Parallax for the main menu card
function setupTiltMenu() {
  const card = document.getElementById('menu-tilt-card');
  if (!card) return;
  const inner = card.querySelector('.tilt-inner');
  
  window.addEventListener('mousemove', (e) => {
    if (gameState !== 'START') return;
    const xAxis = (window.innerWidth / 2 - e.clientX) / 28;
    const yAxis = (window.innerHeight / 2 - e.clientY) / 28;
    inner.style.transform = `rotateY(${xAxis}deg) rotateX(${yAxis}deg)`;
  });

  window.addEventListener('mouseleave', () => {
    inner.style.transition = 'all 0.5s ease';
    inner.style.transform = `rotateY(0deg) rotateX(0deg)`;
  });

  window.addEventListener('mouseenter', () => {
    inner.style.transition = 'none';
  });
}

// Customization Bay Loaders
function loadGarageStatus() {
  document.getElementById('garage-coins').textContent = `$${coins}`;
  
  // Ship lists unlocks
  document.querySelectorAll('[data-ship]').forEach(card => {
    const ship = card.dataset.ship;
    if (unlocks.ships.includes(ship)) {
      card.classList.remove('locked');
      const lockInfo = card.querySelector('.card-lock-info');
      lockInfo.textContent = (gameEntities.getSelectedShip() === ship) ? "ACTIVE" : "EQUIP";
      lockInfo.style.color = "var(--neon-cyan)";
    } else {
      card.classList.add('locked');
    }
  });

  // Trails lists unlocks
  document.querySelectorAll('[data-trail]').forEach(card => {
    const trail = card.dataset.trail;
    if (unlocks.trails.includes(trail)) {
      card.classList.remove('locked');
      const lockInfo = card.querySelector('.card-lock-info');
      lockInfo.textContent = (gameEntities.getSelectedTrail() === trail) ? "ACTIVE" : "EQUIP";
      lockInfo.style.color = "var(--neon-cyan)";
    } else {
      card.classList.add('locked');
    }
  });
}

// UI buttons routing triggers
function setupUIEventListeners() {
  // Start Screen mode selectors
  document.querySelectorAll('.mode-selector').forEach(selector => {
    selector.addEventListener('click', () => {
      document.querySelectorAll('.mode-selector').forEach(s => s.classList.remove('active'));
      selector.classList.add('active');
      activeMode = selector.dataset.mode;
      
      // Load respective high score record
      highScore = parseInt(localStorage.getItem('neon_high_score_' + activeMode) || '0');
    });
  });

  // START ENGINE Button click
  document.getElementById('start-btn').addEventListener('click', () => {
    document.getElementById('start-screen').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');
    
    // Set theme according to game mode/defaults
    if (activeMode === 'zen') {
      gameEngine.setTheme('cyberpunk');
    } else {
      gameEngine.setTheme('synthwave');
    }
    
    startGame();
  });

  // Customization garage panel trigger
  document.getElementById('garage-btn').addEventListener('click', () => {
    document.getElementById('start-screen').classList.add('hidden');
    document.getElementById('garage-screen').classList.remove('hidden');
    gameState = 'GARAGE';
  });

  // Save & close Customization Garage
  document.getElementById('garage-close-btn').addEventListener('click', () => {
    document.getElementById('garage-screen').classList.add('hidden');
    document.getElementById('start-screen').classList.remove('hidden');
    gameState = 'START';
    rebuildPlayerShip();
  });

  // Select garage ship card
  document.querySelectorAll('[data-ship]').forEach(card => {
    card.addEventListener('click', () => {
      const ship = card.dataset.ship;
      // check unlock status
      const neededXP = ship === 'nova' ? 1000 : (ship === 'phantom' ? 2500 : 0);
      
      if (unlocks.ships.includes(ship)) {
        gameEntities.setSelectedShip(ship);
        localStorage.setItem('neon_selected_ship', ship);
        loadGarageStatus();
      } else if (xp >= neededXP) {
        // Unlock
        unlocks.ships.push(ship);
        localStorage.setItem('neon_unlocks', JSON.stringify(unlocks));
        gameEntities.setSelectedShip(ship);
        loadGarageStatus();
        audioEngine.playPowerupSFX('shield');
      } else {
        // play buzz
        audioEngine.playNearMissSFX();
      }
    });
  });

  // Select garage trail card
  document.querySelectorAll('[data-trail]').forEach(card => {
    card.addEventListener('click', () => {
      const trail = card.dataset.trail;
      const coinCost = trail === 'rainbow' ? 200 : (trail === 'binary' ? 500 : 0);

      if (unlocks.trails.includes(trail)) {
        gameEntities.setSelectedTrail(trail);
        localStorage.setItem('neon_selected_trail', trail);
        loadGarageStatus();
      } else if (coins >= coinCost) {
        // Buy & Unlock
        coins -= coinCost;
        localStorage.setItem('neon_coins', coins);
        unlocks.trails.push(trail);
        localStorage.setItem('neon_unlocks', JSON.stringify(unlocks));
        gameEntities.setSelectedTrail(trail);
        loadGarageStatus();
        audioEngine.playPowerupSFX('magnet');
      } else {
        // buzz
        audioEngine.playNearMissSFX();
      }
    });
  });

  // Mute / Unmute
  const soundBtn = document.getElementById('sound-btn');
  soundBtn.addEventListener('click', () => {
    const enabled = audioEngine.toggleMute();
    if (enabled) {
      soundBtn.textContent = 'MUTE';
      soundBtn.style.color = 'var(--neon-cyan)';
      soundBtn.style.borderColor = 'var(--neon-cyan)';
    } else {
      soundBtn.textContent = 'UNMUTE';
      soundBtn.style.color = '#777';
      soundBtn.style.borderColor = '#777';
    }
  });

  // Themes change dots inside HUD
  document.getElementById('theme-btn-synth').addEventListener('click', () => gameEngine.setTheme('synthwave'));
  document.getElementById('theme-btn-city').addEventListener('click', () => gameEngine.setTheme('cyberpunk'));
  document.getElementById('theme-btn-void').addEventListener('click', () => gameEngine.setTheme('digitalvoid'));
  document.getElementById('theme-btn-lava').addEventListener('click', () => gameEngine.setTheme('lavaworld'));

  // Game over retry / back buttons
  document.getElementById('retry-btn').addEventListener('click', () => {
    if (autoRestartTimer) clearTimeout(autoRestartTimer);
    document.getElementById('game-over-screen').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');
    startGame();
  });

  document.getElementById('menu-btn').addEventListener('click', () => {
    if (autoRestartTimer) clearTimeout(autoRestartTimer);
    document.getElementById('game-over-screen').classList.add('hidden');
    document.getElementById('start-screen').classList.remove('hidden');
    gameState = 'START';
  });

  // Controls bindings (Keyboard)
  window.addEventListener('keydown', (e) => {
    if (gameState !== 'PLAYING') return;

    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      switchLane('left');
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      switchLane('right');
    }
  });

  // Mobile Touch control overlays
  const handleLeftTouch = (e) => { e.preventDefault(); switchLane('left'); };
  const handleRightTouch = (e) => { e.preventDefault(); switchLane('right'); };
  
  document.getElementById('left-mobile-btn').addEventListener('touchstart', handleLeftTouch);
  document.getElementById('left-mobile-btn').addEventListener('click', handleLeftTouch);
  document.getElementById('right-mobile-btn').addEventListener('touchstart', handleRightTouch);
  document.getElementById('right-mobile-btn').addEventListener('click', handleRightTouch);
}

function switchLane(dir) {
  let nextL = currentLane;
  if (dir === 'left') nextL = Math.max(0, currentLane - 1);
  else if (dir === 'right') nextL = Math.min(2, currentLane + 1);

  if (nextL !== currentLane) {
    currentLane = nextL;
    targetX = (currentLane - 1) * 6; // spacing lanes
    audioEngine.playLaneSwitchSFX();
  }
}

// Starts game run loops
function startGame() {
  gameState = 'PLAYING';
  lastTime = 0;
  
  // reset statistics
  score = 0;
  survivalTime = 0;
  nearMissCount = 0;
  currentLane = 1;
  targetX = 0;
  speed = baseSpeed;
  comboCount = 0;
  
  // Spawners timers
  obstacleSpawnTimer = 0;
  coinSpawnTimer = 0;
  weatherCycleTimer = 0;
  trafficSpawnTimer = 0;
  bossSpawnTimer = 0;
  
  timeAttackRemaining = 35.0; // reset chronometers

  // Reset Ship coordinate levels
  playerShip.position.set(0, 1.0, 8);
  playerShip.rotation.set(0, 0, 0);

  // Re-init variables
  gameEntities.clearAll();
  gameEntities.initParticles();
  
  // Power-ups resets
  for (let key in powerups) {
    powerups[key].active = false;
    powerups[key].time = 0;
    document.getElementById(powerups[key].htmlId).classList.remove('active');
  }

  // HUD fields mapping
  document.getElementById('score-val').textContent = "000000";
  document.getElementById('coins-val').textContent = `$${coins}`;
  document.getElementById('level-val').textContent = level;
  updateXpHUDBars();

  // Audio start chord sweeps & background music
  audioEngine.playStartSFX();
  audioEngine.start();
}

function updateXpHUDBars() {
  const xpNeeded = level * 1000;
  const pct = Math.min(100, (xp / xpNeeded) * 100);
  document.getElementById('xp-hud-fill').style.width = `${pct}%`;
}

// Master RequestAnimationFrame Tick Orchestration
function gameLoop(time) {
  requestAnimationFrame(gameLoop);

  const dt = Math.min(0.04, (time - lastTime) / 1000);
  lastTime = time;

  if (gameState === 'PLAYING') {
    survivalTime += dt;
    
    // Scale speed acceleration
    let targetSpeed = baseSpeed + (survivalTime * 0.7);
    if (powerups.hyper.active) targetSpeed += 40.0; // Hyper speed boost
    speed = Math.min(95, targetSpeed);

    // Dynamic FOV boosters
    gameEngine.setSpeedBoostActive(powerups.hyper.active);

    // Survival Mode score metrics
    if (activeMode !== 'zen') {
      score += Math.floor((1 + speed / 10) * (comboCount > 0 ? comboCount : 1) * (dt * 10));
      document.getElementById('score-val').textContent = String(score).padStart(6, '0');
    } else {
      // Zen mode score does not accumulate automatically
      document.getElementById('score-val').textContent = "ZEN RUN";
    }

    // Time Attack countdowns
    if (activeMode === 'timeattack') {
      timeAttackRemaining -= dt;
      document.getElementById('speed-val').textContent = `TIME: ${Math.max(0, timeAttackRemaining).toFixed(1)}s`;
      document.getElementById('speed-val').classList.add('neon-text-yellow');
      
      if (timeAttackRemaining <= 0) {
        triggerCrash();
      }
    } else {
      document.getElementById('speed-val').textContent = `${Math.floor(speed * 3.6)} MPH`;
      document.getElementById('speed-val').classList.remove('neon-text-yellow');
    }

    // Combo multiplier clock
    if (comboCount > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) {
        comboCount = 0;
        document.getElementById('combo-text').classList.remove('active');
      } else {
        document.getElementById('combo-text').textContent = `${comboCount}X COMBO`;
      }
    }

    // Smooth ship lateral lane switches
    playerShip.position.x += (targetX - playerShip.position.x) * 16 * dt;
    playerShip.rotation.z = -(targetX - playerShip.position.x) * 0.15; // banking tilt

    // Idling bobbing movement
    playerShip.position.y = 1.0 + Math.sin(survivalTime * 5) * 0.1;
    playerShip.rotation.x = Math.sin(survivalTime * 2) * 0.02;

    // Pulse ship flames
    const scalePulse = 0.9 + Math.sin(survivalTime * 20) * 0.1;
    const exL = playerShip.getObjectByName('exhaustL');
    const exR = playerShip.getObjectByName('exhaustR');
    if (exL) exL.scale.set(1, scalePulse, 1);
    if (exR) exR.scale.set(1, scalePulse, 1);

    // Custom Engine trail emissions
    if (exL && exR && Math.random() < 0.45) {
      const wL = new THREE.Vector3().setFromMatrixPosition(exL.matrixWorld);
      const wR = new THREE.Vector3().setFromMatrixPosition(exR.matrixWorld);
      gameEntities.emitShipTrail(wL, wR, dt);
    }

    // Spawner timers clocks
    updateSpawners(dt);

    // Power-ups timers HUD circles tick
    updatePowerupTimers(dt);

    // Collisions and Near Miss physics checks
    checkCollisionsAndNearMisses(dt);
  }

  // Animate weather, time of day and parallax building grids (skip if already done in GAMEOVER)
  if (gameState !== 'GAMEOVER') {
    const targetXVal = playerShip ? playerShip.position.x : 0;
    gameEngine.update(dt, speed, targetXVal);
    gameEntities.updateEntities(dt, speed, playerShip ? playerShip.position : new THREE.Vector3());
  }

  if (gameState === 'CRASHED') {
    crashTime += dt;
    playerShip.rotation.x += 10 * dt;
    playerShip.rotation.y += 14 * dt;
    playerShip.position.y += Math.sin(crashTime * 6) * 1.5 * dt;
    playerShip.position.z += 12 * dt;

    speed = THREE.MathUtils.lerp(speed, 0, 3.5 * dt);
    
    if (crashTime >= 2.0) {
      gameState = 'GAMEOVER';
      showGameOver();
    }
  }

  // Keep rendering even in GAMEOVER state
  if (gameState === 'GAMEOVER') {
    // Continue rendering world in background
    const targetXVal = playerShip ? playerShip.position.x : 0;
    gameEngine.update(dt, speed * 0.3, targetXVal); // Slow motion
    gameEntities.updateEntities(dt, speed * 0.3, playerShip ? playerShip.position : new THREE.Vector3());
  }
}

// Periodically triggers entities spawning
function updateSpawners(dt) {
  // 1. Coins & Power-ups spawner
  coinSpawnTimer += dt;
  if (coinSpawnTimer > 1.0) {
    const laneX = [-6, 0, 6][Math.floor(Math.random() * 3)];
    // 5% chance of spawning power-up pickup, else coin
    if (Math.random() < 0.05 && activeMode !== 'zen') {
      const pTypes = ['shield', 'magnet', 'double', 'hyper'];
      const chosen = pTypes[Math.floor(Math.random() * 4)];
      gameEntities.spawnCoin(laneX, -180, 'common', false);
      // We set a flag on coin entity inside array to register powerup
      const coinsList = gameEntities.getActiveCoins();
      if (coinsList.length > 0) {
        const lastCoin = coinsList[coinsList.length - 1];
        lastCoin.isPowerup = true;
        lastCoin.powerupType = chosen;
        // recolor coin to represent powerup
        const powColors = { shield: 0x00f0ff, magnet: 0xffea00, double: 0xbd00ff, hyper: 0x39ff14 };
        lastCoin.mesh.material.color.setHex(powColors[chosen]);
        lastCoin.mesh.material.emissive.setHex(powColors[chosen]);
      }
    } else {
      // Spawn Normal Coins based on rarity probability matrix
      const rand = Math.random();
      let rarity = 'common';
      if (rand < 0.01) rarity = 'mythic';
      else if (rand < 0.04) rarity = 'legendary';
      else if (rand < 0.12) rarity = 'epic';
      else if (rand < 0.28) rarity = 'rare';
      
      // If timeattack mode, spawn chronometer orb instead of Epic coins sometimes
      if (activeMode === 'timeattack' && Math.random() < 0.15) {
        gameEntities.spawnCoin(laneX, -180, 'common', false);
        const coinsList = gameEntities.getActiveCoins();
        if (coinsList.length > 0) {
          const c = coinsList[coinsList.length - 1];
          c.isTimeChronometer = true;
          c.mesh.material.color.setHex(0xffea00);
          c.mesh.material.emissive.setHex(0xffea00);
        }
      } else {
        gameEntities.spawnCoin(laneX, -180, rarity, false);
      }
    }
    coinSpawnTimer = 0;
  }

  // Zen Mode skips obstacles and boss combats entirely
  if (activeMode === 'zen') return;

  // 2. Obstacles Spawner
  obstacleSpawnTimer += dt;
  const obSpawnInterval = Math.max(0.65, 1.8 - (survivalTime * 0.018));
  if (obstacleSpawnTimer > obSpawnInterval) {
    const laneX = [-6, 0, 6][Math.floor(Math.random() * 3)];
    const types = ['barrier', 'cube', 'blade'];
    // blades/lasers appear after 30s
    const chosenType = survivalTime > 30 ? types[Math.floor(Math.random() * 3)] : types[Math.floor(Math.random() * 2)];
    gameEntities.spawnObstacle(laneX, -180, chosenType);
    obstacleSpawnTimer = 0;
  }

  // 3. Autonomous Traffic Dodging Spawner
  trafficSpawnTimer += dt;
  if (trafficSpawnTimer > 6.0) {
    const laneX = [-6, 0, 6][Math.floor(Math.random() * 3)];
    gameEntities.spawnTrafficCar(laneX, -170);
    trafficSpawnTimer = 0;
  }

  // 4. Mini-Boss Cinematic Spawner (Every 75s in Endless/Classic modes)
  if (activeMode !== 'timeattack') {
    bossSpawnTimer += dt;
    if (bossSpawnTimer > 75.0 && !gameEntities.getCurrentBoss()) {
      gameEntities.spawnBoss();
      bossSpawnTimer = 0;
    }
  }

  // 5. Dynamic Weather updates spawner (Cycles rain/fog every 40s)
  weatherCycleTimer += dt;
  if (weatherCycleTimer > 40.0) {
    const rand = Math.random();
    if (rand < 0.3) {
      gameEngine.setWeather('rain');
      gameEntities.triggerFloatingMessage("WEATHER // CYBER STORM ENGAGED", "var(--neon-cyan)");
    } else if (rand < 0.6) {
      gameEngine.setWeather('fog');
      gameEntities.triggerFloatingMessage("WEATHER // TOXIC NEON FOG ENGAGED", "var(--neon-purple)");
    } else {
      gameEngine.setWeather('clear');
    }
    weatherCycleTimer = 0;
  }
}

// Decays power-ups active times and updates HUD circles
function updatePowerupTimers(dt) {
  for (let key in powerups) {
    const p = powerups[key];
    if (p.active) {
      p.time -= dt;
      const ring = document.querySelector(`#${p.htmlId} circle`);
      if (ring) {
        const pct = Math.max(0, p.time / p.duration);
        ring.style.strokeDashoffset = 88 * (1 - pct);
      }
      if (p.time <= 0) {
        p.active = false;
        document.getElementById(p.htmlId).classList.remove('active');
        if (key === 'hyper') {
          // disable screenshake rumble
          gameEngine.setSpeedBoostActive(false);
        }
      }
    }
  }
}

// Triggers powerup pick activation state
function activatePowerup(type) {
  const p = powerups[type];
  p.active = true;
  p.time = p.duration;
  document.getElementById(p.htmlId).classList.add('active');
  
  // Audio SFX trigger
  audioEngine.playPowerupSFX(type);
  
  // Screen notification
  const titles = { shield: "SHIELD ONLINE", magnet: "MAGNET ACTIVATE", double: "DOUBLE COINS", hyper: "HYPER OVERDRIVE" };
  const colors = { shield: "var(--neon-cyan)", magnet: "var(--neon-yellow)", double: "var(--neon-purple)", hyper: "var(--neon-green)" };
  gameEntities.triggerFloatingMessage(titles[type], colors[type]);
  
  if (type === 'hyper') {
    gameEngine.setSpeedBoostActive(true);
  }
}

// Collisions & Near-Miss mathematical bounds checker
function checkCollisionsAndNearMisses(dt) {
  const scene = gameEngine.getScene();
  const playerBox = new THREE.Box3();
  playerBox.setFromObject(playerShip);
  
  // Custom tight hitbox margins
  playerBox.expandByScalar(gameEntities.getSelectedShip() === 'phantom' ? -0.22 : -0.15);

  const shipZ = playerShip.position.z;
  const shipX = playerShip.position.x;

  // 1. Coins checking
  const coinList = gameEntities.getActiveCoins();
  for (let i = coinList.length - 1; i >= 0; i--) {
    const c = coinList[i];
    
    if (playerBox.intersectsBox(c.boundingBox)) {
      if (c.isEnergyCore) {
        // Collect energy core for boss cannon
        gameEntities.incrementEnergyCores();
        audioEngine.playCoinSFX('epic');
        
        const count = gameEntities.getEnergyCores();
        if (count >= 3) {
          // Fire Cannon!
          const boss = gameEntities.getCurrentBoss();
          if (boss) {
            // Spawn homing plasma projectile particle path
            fireCannonAtBoss(boss);
          }
          gameEntities.clearAllCoinsEnergy(); // custom clean
        } else {
          gameEntities.triggerFloatingMessage(`CORE SECURED [${count}/3]`, "var(--neon-yellow)");
        }
      } else if (c.isPowerup) {
        activatePowerup(c.powerupType);
      } else if (c.isTimeChronometer) {
        timeAttackRemaining = Math.min(60.0, timeAttackRemaining + 8.0);
        audioEngine.playCoinSFX('epic');
        gameEntities.triggerFloatingMessage("TIME CHECKPOINT +8s", "var(--neon-yellow)");
      } else {
        // Normal coin calculations
        const mult = powerups.double.active ? 2 : 1;
        const rarityCoinVals = { common: 1, rare: 5, epic: 10, legendary: 25, mythic: 100 };
        const val = (rarityCoinVals[c.rarity] || 1) * mult;
        
        coins += val;
        document.getElementById('coins-val').textContent = `$${coins}`;
        
        audioEngine.playCoinSFX(c.rarity);
        
        // Combo increment
        comboCount++;
        comboTimer = maxComboDuration;
        document.getElementById('combo-text').classList.add('active');
      }

      gameEntities.spawnExplosion(c.mesh.position, c.isPowerup ? 0xffffff : 0xffea00);
      gameEntities.recycleCoin(c, i);
    }
  }

  // 2. Obstacles checking
  const obsList = gameEntities.getActiveObstacles();
  for (let i = obsList.length - 1; i >= 0; i--) {
    const o = obsList[i];
    
    // Check collisions
    if (playerBox.intersectsBox(o.boundingBox)) {
      if (powerups.hyper.active) {
        // Plow through invincibly
        gameEntities.spawnExplosion(o.mesh.position, 0xff3700);
        score += 200;
        audioEngine.playCrashSFX();
        gameEntities.recycleObstacle(o, i);
        gameEngine.triggerScreenShake(0.2, 0.45);
      } else if (powerups.shield.active) {
        // Shield absorbs impact
        powerups.shield.active = false;
        document.getElementById('pow-shield').classList.remove('active');
        
        gameEntities.spawnExplosion(o.mesh.position, 0x00f0ff);
        audioEngine.playCrashSFX();
        gameEntities.recycleObstacle(o, i);
        gameEngine.triggerScreenShake(0.3, 0.5);
        gameEntities.triggerFloatingMessage("SHIELD DAMAGED", "var(--neon-cyan)");
      } else {
        triggerCrash();
        break;
      }
      continue;
    }

    // --- NEAR MISS CHECKER ---
    // If obstacle is passing the ship Z position, check lateral X proximity
    if (!o.nearMissChecked && o.mesh.position.z > shipZ - 1.2 && o.mesh.position.z < shipZ + 2.5) {
      const obsX = o.mesh.position.x;
      const lateralDist = Math.abs(obsX - shipX);
      
      // Near miss threshold (extremely close passing)
      if (lateralDist > 1.25 && lateralDist < 3.25) {
        o.nearMissChecked = true;
        
        nearMissCount++;
        score += 150;
        
        // combo multiplier boost
        comboCount += 2;
        comboTimer = maxComboDuration;
        document.getElementById('combo-text').classList.add('active');

        // Play near miss sound bend
        audioEngine.playNearMissSFX();
        gameEngine.triggerScreenShake(0.18, 0.25);
        gameEntities.triggerFloatingMessage("PERFECT DODGE! +150", "var(--neon-yellow)");
      }
    }
  }

  // 3. Traffic vehicles checking (dodging police cars)
  const trafficList = gameEntities.getActiveTraffic();
  for (let i = trafficList.length - 1; i >= 0; i--) {
    const t = trafficList[i];
    if (playerBox.intersectsBox(t.boundingBox)) {
      if (powerups.hyper.active) {
        gameEntities.spawnExplosion(t.mesh.position, 0xffffff);
        score += 300;
        audioEngine.playCrashSFX();
        gameEntities.recycleTraffic(t, i);
      } else {
        triggerCrash();
      }
    }
  }
}

// Fires plasma blasters at boss when 3 energy cores are collected
function fireCannonAtBoss(boss) {
  const scene = gameEngine.getScene();
  const startPos = playerShip.position.clone();
  
  // Construct homing projectile sphere
  const projGeom = new THREE.SphereGeometry(0.7, 8, 8);
  const projMat = new THREE.MeshBasicMaterial({ color: 0xffea00 });
  const proj = new THREE.Mesh(projGeom, projMat);
  proj.position.copy(startPos);
  scene.add(proj);

  // Animate homing flight
  const interval = setInterval(() => {
    if (!boss || !gameEntities.getCurrentBoss()) {
      clearInterval(interval);
      scene.remove(proj);
      return;
    }

    const bossPos = boss.mesh.position;
    const dir = new THREE.Vector3().subVectors(bossPos, proj.position).normalize();
    proj.position.addScaledVector(dir, 2.5); // speeds fast

    // Particle trace
    gameEntities.spawnParticle(
      proj.position.x, proj.position.y, proj.position.z,
      (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, 2,
      1.0, 0.8, 0.0,
      1.2, 2.5, -0.6
    );

    if (proj.position.distanceTo(bossPos) < 4) {
      clearInterval(interval);
      scene.remove(proj);
      boss.takeDamage(25); // taking 25% damage
      gameEntities.clearEnergyCores();
    }
  }, 30);
}

function triggerCrash() {
  gameState = 'CRASHED';
  crashTime = 0;
  
  audioEngine.stop();
  audioEngine.playCrashSFX();
  
  gameEntities.spawnExplosion(playerShip.position, 0xff003c);
  gameEngine.triggerScreenShake(0.5, 0.85); // heavy camera shake on impact
}

// Shows stats compilation overlay on Game Over
function showGameOver() {
  // Save High Scores
  if (score > highScore) {
    highScore = score;
    localStorage.setItem('neon_high_score_' + activeMode, highScore);
  }

  // Save Coins
  localStorage.setItem('neon_coins', coins);

  // Calculate XP gained in this run
  const gainedXP = Math.floor((score / 12) + (nearMissCount * 25));
  xp += gainedXP;
  localStorage.setItem('neon_xp', xp);

  // Check Level Ups
  const oldLevel = level;
  let neededXP = level * 1000;
  while (xp >= neededXP) {
    xp -= neededXP;
    level++;
    neededXP = level * 1000;
  }
  if (level > oldLevel) {
    localStorage.setItem('neon_level', level);
    gameEntities.triggerFloatingMessage(`LEVEL UP! LVL ${level}`, "var(--neon-yellow)");
  }

  // Achievements unlocking conditions
  const achievements = JSON.parse(localStorage.getItem('neon_achievements') || JSON.stringify({
    firstFlight: false, dodgeMaster: false, bossSlayer: false, coinTycoon: false
  }));

  if (!achievements.firstFlight) achievements.firstFlight = true;
  if (nearMissCount >= 10) achievements.dodgeMaster = true;
  if (coins >= 800) achievements.coinTycoon = true;
  if (score > 1500 && !gameEntities.getCurrentBoss() && activeMode !== 'zen') {
    achievements.bossSlayer = true;
  }

  localStorage.setItem('neon_achievements', JSON.stringify(achievements));

  // Map DOM values
  document.getElementById('final-score').textContent = String(score).padStart(6, '0');
  document.getElementById('final-coins').textContent = `$${coins}`;
  document.getElementById('final-near-misses').textContent = nearMissCount;
  document.getElementById('high-score').textContent = String(highScore).padStart(6, '0');
  
  document.getElementById('go-level').textContent = level;
  document.getElementById('go-xp-gain').textContent = `+${gainedXP} XP`;
  
  // Animate XP bar fill creep
  const pct = Math.min(100, (xp / (level * 1000)) * 100);
  document.getElementById('go-xp-fill').style.width = '0%';
  setTimeout(() => {
    document.getElementById('go-xp-fill').style.width = `${pct}%`;
  }, 150);

  // Render achievement badges
  document.getElementById('badge-first').className = achievements.firstFlight ? "badge unlocked" : "badge";
  document.getElementById('badge-dodge').className = achievements.dodgeMaster ? "badge unlocked" : "badge";
  document.getElementById('badge-boss').className = achievements.bossSlayer ? "badge unlocked" : "badge";
  document.getElementById('badge-coin').className = achievements.coinTycoon ? "badge unlocked" : "badge";

  document.getElementById('hud').classList.add('hidden');
  document.getElementById('game-over-screen').classList.remove('hidden');
  
  // Auto-restart after 5 seconds if player doesn't click
  autoRestartTimer = setTimeout(() => {
    if (gameState === 'GAMEOVER') {
      startGame();
      document.getElementById('game-over-screen').classList.add('hidden');
      document.getElementById('hud').classList.remove('hidden');
    }
  }, 5000);
}
