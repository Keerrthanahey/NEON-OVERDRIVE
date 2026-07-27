// OPTIMIZED COLLISION DETECTION ONLY - Replace checkCollisionsAndNearMisses function

// Collisions & Near-Miss mathematical bounds checker - OPTIMIZED
function checkCollisionsAndNearMisses(dt) {
  const playerBox = new THREE.Box3();
  playerBox.setFromObject(playerShip);
  playerBox.expandByScalar(gameEntities.getSelectedShip() === 'phantom' ? -0.22 : -0.15);

  const shipZ = playerShip.position.z;
  const shipX = playerShip.position.x;

  // COINS - Early exit for distance check (skip far coins)
  const coinList = gameEntities.getActiveCoins();
  for (let i = coinList.length - 1; i >= 0; i--) {
    const c = coinList[i];
    const coinZ = c.mesh.position.z;
    const coinX = c.mesh.position.x;
    
    // Skip if too far away (optimization)
    if (Math.abs(coinZ - shipZ) > 5 || Math.abs(coinX - shipX) > 8) continue;
    
    if (playerBox.intersectsBox(c.boundingBox)) {
      if (c.isEnergyCore) {
        gameEntities.incrementEnergyCores();
        audioEngine.playCoinSFX('epic');
        const count = gameEntities.getEnergyCores();
        if (count >= 3) {
          const boss = gameEntities.getCurrentBoss();
          if (boss) fireCannonAtBoss(boss);
          gameEntities.clearAllCoinsEnergy();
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
        const mult = powerups.double.active ? 2 : 1;
        const rarityCoinVals = { common: 1, rare: 5, epic: 10, legendary: 25, mythic: 100 };
        const val = (rarityCoinVals[c.rarity] || 1) * mult;
        coins += val;
        document.getElementById('coins-val').textContent = `$${coins}`;
        audioEngine.playCoinSFX(c.rarity);
        comboCount++;
        comboTimer = maxComboDuration;
        document.getElementById('combo-text').classList.add('active');
      }
      gameEntities.spawnExplosion(c.mesh.position, c.isPowerup ? 0xffffff : 0xffea00, 6); // Reduced particles
      gameEntities.recycleCoin(c, i);
    }
  }

  // OBSTACLES - Early exit + reduced particle spawning
  const obsList = gameEntities.getActiveObstacles();
  for (let i = obsList.length - 1; i >= 0; i--) {
    const o = obsList[i];
    const obsZ = o.mesh.position.z;
    const obsX = o.mesh.position.x;
    
    if (Math.abs(obsZ - shipZ) > 5 || Math.abs(obsX - shipX) > 8) continue;
    
    if (playerBox.intersectsBox(o.boundingBox)) {
      if (powerups.hyper.active) {
        gameEntities.spawnExplosion(o.mesh.position, 0xff3700, 6);
        score += 200;
        audioEngine.playCrashSFX();
        gameEntities.recycleObstacle(o, i);
        gameEngine.triggerScreenShake(0.2, 0.45);
      } else if (powerups.shield.active) {
        powerups.shield.active = false;
        document.getElementById('pow-shield').classList.remove('active');
        gameEntities.spawnExplosion(o.mesh.position, 0x00f0ff, 6);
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

    // NEAR MISS - Only check if in range
    if (!o.nearMissChecked && obsZ > shipZ - 1.2 && obsZ < shipZ + 2.5) {
      const lateralDist = Math.abs(obsX - shipX);
      if (lateralDist > 1.25 && lateralDist < 3.25) {
        o.nearMissChecked = true;
        nearMissCount++;
        score += 150;
        comboCount += 2;
        comboTimer = maxComboDuration;
        document.getElementById('combo-text').classList.add('active');
        audioEngine.playNearMissSFX();
        gameEngine.triggerScreenShake(0.18, 0.25);
        gameEntities.triggerFloatingMessage("PERFECT DODGE! +150", "var(--neon-yellow)");
      }
    }
  }

  // TRAFFIC - Early exit optimization
  const trafficList = gameEntities.getActiveTraffic();
  for (let i = trafficList.length - 1; i >= 0; i--) {
    const t = trafficList[i];
    if (Math.abs(t.mesh.position.z - shipZ) > 5 || Math.abs(t.mesh.position.x - shipX) > 8) continue;
    
    if (playerBox.intersectsBox(t.boundingBox)) {
      if (powerups.hyper.active) {
        gameEntities.spawnExplosion(t.mesh.position, 0xffffff, 6);
        score += 300;
        audioEngine.playCrashSFX();
        gameEntities.recycleTraffic(t, i);
      } else {
        triggerCrash();
      }
    }
  }
}
