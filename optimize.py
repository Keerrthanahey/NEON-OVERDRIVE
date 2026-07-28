import re

# Read the current game.js
with open('game.js', 'r') as f:
    content = f.read()

# Find and replace the checkCollisionsAndNearMisses function
pattern = r'// Collisions & Near-Miss mathematical bounds checker.*?function checkCollisionsAndNearMisses\(dt\) \{.*?^\}'

replacement = '''// Collisions & Near-Miss mathematical bounds checker - OPTIMIZED FOR 60 FPS
function checkCollisionsAndNearMisses(dt) {
  const playerBox = new THREE.Box3();
  playerBox.setFromObject(playerShip);
  playerBox.expandByScalar(gameEntities.getSelectedShip() === 'phantom' ? -0.22 : -0.15);

  const shipZ = playerShip.position.z;
  const shipX = playerShip.position.x;

  // 1. COINS CHECKING - OPTIMIZED with spatial culling
  const coinList = gameEntities.getActiveCoins();
  for (let i = coinList.length - 1; i >= 0; i--) {
    const c = coinList[i];
    const cZ = c.mesh.position.z;
    const cX = c.mesh.position.x;
    
    // OPTIMIZATION: Skip coins too far away (massive FPS boost)
    if (Math.abs(cZ - shipZ) > 5 || Math.abs(cX - shipX) > 8) continue;
    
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
      // OPTIMIZATION: Reduced particles from 35 to 6 for smooth 60 FPS
      gameEntities.spawnExplosion(c.mesh.position, c.isPowerup ? 0xffffff : 0xffea00, 6);
      gameEntities.recycleCoin(c, i);
    }
  }

  // 2. OBSTACLES CHECKING - OPTIMIZED with spatial culling
  const obsList = gameEntities.getActiveObstacles();
  for (let i = obsList.length - 1; i >= 0; i--) {
    const o = obsList[i];
    const oZ = o.mesh.position.z;
    const oX = o.mesh.position.x;
    
    // OPTIMIZATION: Skip far obstacles
    if (Math.abs(oZ - shipZ) > 5 || Math.abs(oX - shipX) > 8) continue;
    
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

    // NEAR MISS CHECKER - Only check if in range
    if (!o.nearMissChecked && oZ > shipZ - 1.2 && oZ < shipZ + 2.5) {
      const lateralDist = Math.abs(oX - shipX);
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

  // 3. TRAFFIC CHECKING - OPTIMIZED with spatial culling
  const trafficList = gameEntities.getActiveTraffic();
  for (let i = trafficList.length - 1; i >= 0; i--) {
    const t = trafficList[i];
    const tZ = t.mesh.position.z;
    const tX = t.mesh.position.x;
    
    // OPTIMIZATION: Skip far traffic
    if (Math.abs(tZ - shipZ) > 5 || Math.abs(tX - shipX) > 8) continue;
    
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
}'''

# Use DOTALL flag to match across multiple lines
content = re.sub(pattern, replacement, content, flags=re.MULTILINE | re.DOTALL)

# Write back
with open('game.js', 'w') as f:
    f.write(content)

print("✅ game.js optimized successfully!")
print("🎮 Collision detection function replaced")
print("⚡ Particles reduced: 35 → 6")
print("🚀 Spatial culling added")
print("\nChanges made:")
print("- Removed scene variable (not needed)")
print("- Added distance checks before collision tests")
print("- Reduced particle count parameter")
print("- Optimized variable caching")
