// NEON OVERDRIVE - 3D Entities, Pooling, AI & Combat (entities.js)
// Act as a Principal Software Engineer & Arcade Game Designer

const gameEntities = (function() {
  // Active Entities Arrays
  let activeCoins = [];
  let activeObstacles = [];
  let activeTraffic = [];
  
  // Object Pools (Recycling memory arrays)
  const poolCoins = { common: [], rare: [], epic: [], legendary: [], mythic: [] };
  const poolObstacles = { barrier: [], cube: [], blade: [] };
  const poolTraffic = { car: [], drone: [] };

  // Customization Garage selections
  let selectedShipType = 'falcon';
  let selectedTrailType = 'plasma';

  // Combat State
  let currentBoss = null;
  let energyCoresCollected = 0;

  // Shared geometries to save GPU memory
  const geometries = {
    coin: new THREE.TorusGeometry(0.5, 0.12, 8, 16),
    energyCore: new THREE.SphereGeometry(0.65, 8, 8),
    blade: new THREE.CylinderGeometry(0.1, 0.1, 4.5, 8),
    car: new THREE.BoxGeometry(1.6, 0.7, 3.2),
    drone: new THREE.OctahedronGeometry(0.8, 0)
  };

  // --- HIGH-PERFORMANCE PARTICLE SYSTEM (GPU Buffer Simulation) ---
  const maxParticles = 600; // Reduced from 1200 to 600
  let particleGeo, particleMat, particlePoints;
  const particleData = []; // holds { vx, vy, vz, life, decay }
  let particleIndex = 0; // circular pointer
  
  function initParticles() {
    const scene = gameEngine.getScene();
    particleGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(maxParticles * 3);
    const colors = new Float32Array(maxParticles * 3);

    // Initialize all as buried/dead
    for (let i = 0; i < maxParticles; i++) {
      positions[i*3] = 0; positions[i*3+1] = -999; positions[i*3+2] = 0;
      colors[i*3] = 1; colors[i*3+1] = 1; colors[i*3+2] = 1;
      particleData.push({ vx: 0, vy: 0, vz: 0, life: 0.0, decay: 0.0 });
    }

    particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    particleGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    // Custom circular points texture
    const canvas = document.createElement('canvas');
    canvas.width = 16; canvas.height = 16;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(8, 8, 0, 8, 8, 8);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0,0,16,16);
    const texture = new THREE.CanvasTexture(canvas);

    particleMat = new THREE.PointsMaterial({
      size: 0.75,
      map: texture,
      vertexColors: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    particlePoints = new THREE.Points(particleGeo, particleMat);
    scene.add(particlePoints);
  }

  function spawnParticle(x, y, z, vx, vy, vz, r, g, b, startSize, decay, sizeChange = 0.0) {
    if (!particlePoints) return;
    
    // Circular allocation pointer: O(1) complexity
    const idx = particleIndex;
    particleIndex = (particleIndex + 1) % maxParticles;

    const positions = particleGeo.attributes.position.array;
    const colors = particleGeo.attributes.color.array;
    
    positions[idx*3] = x;
    positions[idx*3+1] = y;
    positions[idx*3+2] = z;

    colors[idx*3] = r;
    colors[idx*3+1] = g;
    colors[idx*3+2] = b;

    particleGeo.attributes.position.needsUpdate = true;
    particleGeo.attributes.color.needsUpdate = true;

    particleData[idx].vx = vx;
    particleData[idx].vy = vy;
    particleData[idx].vz = vz;
    particleData[idx].life = 1.0;
    particleData[idx].decay = decay;
  }

  function updateParticles(dt) {
    if (!particlePoints) return;
    const positions = particleGeo.attributes.position.array;
    let needsPosUpdate = false;

    for (let i = 0; i < maxParticles; i++) {
      const p = particleData[i];
      if (p.life > 0) {
        positions[i*3] += p.vx * dt;
        positions[i*3+1] += p.vy * dt;
        positions[i*3+2] += p.vz * dt;
        
        p.life -= p.decay * dt;
        
        if (p.life <= 0) {
          positions[i*3+1] = -999; // bury dead particle
        }
        needsPosUpdate = true;
      }
    }

    if (needsPosUpdate) {
      particleGeo.attributes.position.needsUpdate = true;
    }
  }

  function spawnExplosion(pos, colorHex, particleCount = 8) {
    const color = new THREE.Color(colorHex);
    const count = particleCount; // Reduced default from 35 to 8
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const pitch = Math.random() * Math.PI;
      const speed = 4 + Math.random() * 12;
      spawnParticle(
        pos.x + (Math.random() - 0.5) * 0.5,
        pos.y + (Math.random() - 0.5) * 0.5,
        pos.z,
        Math.sin(pitch) * Math.cos(angle) * speed,
        Math.cos(pitch) * speed + 1,
        Math.sin(pitch) * Math.sin(angle) * speed,
        color.r, color.g, color.b,
        0.0,
        1.0 + Math.random() * 0.8
      );
    }
  }

  // --- PROCEDURAL SHIP GEOMETRY CREATION ---

  function buildShip(type) {
    const ship = new THREE.Group();
    const shipMat = new THREE.MeshStandardMaterial({
      color: type === 'falcon' ? 0x050118 : (type === 'nova' ? 0x180108 : 0x021815),
      metalness: 0.85,
      roughness: 0.15
    });

    if (type === 'falcon') {
      // Balanced standard wedge
      const fuse = new THREE.Mesh(new THREE.ConeGeometry(0.8, 3.5, 4), shipMat);
      fuse.rotateX(Math.PI / 2);
      fuse.scale.set(1, 0.5, 1.2);
      ship.add(fuse);

      // Cyan glowing canopy
      const canopyMat = new THREE.MeshStandardMaterial({ color: 0x00f0ff, emissive: 0x00f0ff, emissiveIntensity: 1.5 });
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.3, 1.0), canopyMat);
      canopy.position.set(0, 0.22, 0.1);
      ship.add(canopy);

      // Swept wing side flaps
      const wingL = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 1.0), shipMat);
      wingL.position.set(-1.3, -0.05, -0.3);
      wingL.rotation.y = -0.15; wingL.rotation.z = -0.08;
      ship.add(wingL);

      const wingR = wingL.clone();
      wingR.position.x = 1.3;
      wingR.rotation.y = 0.15; wingR.rotation.z = 0.08;
      ship.add(wingR);

      // Wingtips
      const tipMat = new THREE.MeshStandardMaterial({ color: 0x00f0ff, emissive: 0x00f0ff, emissiveIntensity: 2.0 });
      const tipL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 0.7), tipMat);
      tipL.position.set(-2.4, -0.1, -0.3);
      ship.add(tipL);
      const tipR = tipL.clone();
      tipR.position.x = 2.4;
      ship.add(tipR);

    } else if (type === 'nova') {
      // Heavy fighter, wide profile, double collector wings
      const fuse = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.5, 3.6), shipMat);
      ship.add(fuse);

      // Red canopy
      const canopyMat = new THREE.MeshStandardMaterial({ color: 0xff0055, emissive: 0xff0055, emissiveIntensity: 1.5 });
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.35, 1.3), canopyMat);
      canopy.position.set(0, 0.3, 0.2);
      ship.add(canopy);

      // Magnetic field collection rings on wings
      const wingL = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.1, 1.4), shipMat);
      wingL.position.set(-1.6, 0.0, -0.1);
      ship.add(wingL);
      const wingR = wingL.clone();
      wingR.position.x = 1.6;
      ship.add(wingR);

      // Magnetic collector horns (glowing gold)
      const collectorMat = new THREE.MeshStandardMaterial({ color: 0xffea00, emissive: 0xffea00, emissiveIntensity: 2.5 });
      const hornL = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.8, 6), collectorMat);
      hornL.rotation.x = Math.PI / 2;
      hornL.position.set(-2.8, 0, 0.3);
      ship.add(hornL);
      const hornR = hornL.clone();
      hornR.position.x = 2.8;
      ship.add(hornR);

    } else if (type === 'phantom') {
      // Sleek, swept-forward interceptor, smaller collision profile
      const fuse = new THREE.Mesh(new THREE.ConeGeometry(0.6, 3.2, 3), shipMat);
      fuse.rotateX(Math.PI / 2);
      fuse.scale.set(1, 0.45, 1.2);
      ship.add(fuse);

      // Purple canopy
      const canopyMat = new THREE.MeshStandardMaterial({ color: 0xbd00ff, emissive: 0xbd00ff, emissiveIntensity: 2.0 });
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.28, 1.0), canopyMat);
      canopy.position.set(0, 0.2, 0.2);
      ship.add(canopy);

      // Swept forward wings
      const wingL = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.06, 0.9), shipMat);
      wingL.position.set(-1.1, -0.05, 0.2);
      wingL.rotation.y = 0.25; wingL.rotation.z = -0.15; // swept forward!
      ship.add(wingL);

      const wingR = wingL.clone();
      wingR.position.x = 1.1;
      wingR.rotation.y = -0.25; wingR.rotation.z = 0.15;
      ship.add(wingR);

      // Glowing tips
      const tipMat = new THREE.MeshStandardMaterial({ color: 0xbd00ff, emissive: 0xbd00ff, emissiveIntensity: 2.0 });
      const tipL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 0.6), tipMat);
      tipL.position.set(-2.0, -0.18, 0.5);
      ship.add(tipL);
      const tipR = tipL.clone();
      tipR.position.x = 2.0;
      ship.add(tipR);
    }

    // Add dual engine exhausts (conical)
    const exhaustMat = new THREE.MeshStandardMaterial({
      color: 0xff007f, emissive: 0xff007f, emissiveIntensity: 3.0, transparent: true, opacity: 0.8
    });
    const exhaustL = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.4, 6), exhaustMat);
    exhaustL.name = "exhaustL";
    exhaustL.position.set(-0.3, -0.05, -1.8);
    if (type === 'nova') exhaustL.position.set(-0.5, 0, -1.8);
    exhaustL.rotation.x = -Math.PI / 2;
    ship.add(exhaustL);

    const exhaustR = exhaustL.clone();
    exhaustR.name = "exhaustR";
    exhaustR.position.x = -exhaustL.position.x;
    ship.add(exhaustR);

    // Apply scaling factor (Phantom has smaller hitboxes)
    if (type === 'phantom') ship.scale.set(0.85, 0.85, 0.85);

    return ship;
  }

  // --- ENTITY POOLERS & SPAWNERS ---

  // Coins Spawning & Recycling
  function spawnCoin(laneX, z, rarity = 'common', isEnergyCore = false) {
    const scene = gameEngine.getScene();
    let mesh;

    if (isEnergyCore) {
      // Boss Energy Core Orb (Glowing Golden Orb)
      const coreMat = new THREE.MeshStandardMaterial({ color: 0xffea00, emissive: 0xffea00, emissiveIntensity: 2.5 });
      mesh = new THREE.Mesh(geometries.energyCore, coreMat);
      mesh.position.set(laneX, 1.1, z);
      scene.add(mesh);
      
      activeCoins.push({ mesh, rarity: 'energy', isEnergyCore: true, boundingBox: new THREE.Box3() });
      return;
    }

    // Rarity Color definitions
    const rarityConfig = {
      common: { color: 0x00f0ff, intensity: 1.5 },
      rare: { color: 0xff007f, intensity: 2.0 },
      epic: { color: 0xbd00ff, intensity: 2.5 },
      legendary: { color: 0xffea00, intensity: 3.0 },
      mythic: { color: 0xff003c, intensity: 4.0 }
    };

    const conf = rarityConfig[rarity] || rarityConfig.common;

    // Pull from pool if available
    if (poolCoins[rarity].length > 0) {
      mesh = poolCoins[rarity].pop();
      mesh.position.set(laneX, 1.0, z);
      mesh.visible = true;
    } else {
      // Create new coin torus
      const coinMat = new THREE.MeshStandardMaterial({
        color: conf.color,
        emissive: conf.color,
        emissiveIntensity: conf.intensity,
        metalness: 0.9,
        roughness: 0.1
      });
      mesh = new THREE.Mesh(geometries.coin, coinMat);
      mesh.position.set(laneX, 1.0, z);
      scene.add(mesh);
    }

    activeCoins.push({ mesh, rarity, isEnergyCore: false, boundingBox: new THREE.Box3() });
  }

  function recycleCoin(coinObj, idx) {
    const scene = gameEngine.getScene();
    if (!scene || !coinObj || !coinObj.mesh) return; // Safety check
    coinObj.mesh.visible = false;
    if (coinObj.isEnergyCore) {
      try {
        scene.remove(coinObj.mesh);
      } catch (e) {
        console.error('Error removing energy core:', e);
      }
    } else {
      if (coinObj.rarity && poolCoins[coinObj.rarity]) {
        poolCoins[coinObj.rarity].push(coinObj.mesh);
      }
    }
    activeCoins.splice(idx, 1);
  }

  // Obstacles Spawning & Pools
  function spawnObstacle(laneX, z, type) {
    const scene = gameEngine.getScene();
    let mesh;

    // Pull from pool
    if (poolObstacles[type].length > 0) {
      mesh = poolObstacles[type].pop();
      mesh.position.set(laneX, mesh.position.y, z);
      mesh.visible = true;
    } else {
      // Create new obstacle mesh
      if (type === 'barrier') {
        const geom = new THREE.BoxGeometry(5.4, 2.4, 0.5);
        const mat = new THREE.MeshStandardMaterial({
          color: 0xff003c, emissive: 0xff003c, emissiveIntensity: 2.2, transparent: true, opacity: 0.85
        });
        mesh = new THREE.Mesh(geom, mat);
      } else if (type === 'cube') {
        mesh = new THREE.Group();
        const core = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.8, 1.8), new THREE.MeshStandardMaterial({
          color: 0xff5500, emissive: 0xff3700, emissiveIntensity: 1.8, metalness: 0.8, roughness: 0.2
        }));
        core.name = "core";
        mesh.add(core);

        const ring = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.25, 2.3), new THREE.MeshStandardMaterial({
          color: 0xbd00ff, emissive: 0xbd00ff, emissiveIntensity: 1.5
        }));
        ring.name = "ring";
        mesh.add(ring);
      } else if (type === 'blade') {
        // Spinning blade geometry
        mesh = new THREE.Group();
        const core = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 8), new THREE.MeshStandardMaterial({
          color: 0x111111, metalness: 0.9, roughness: 0.1
        }));
        mesh.add(core);

        const bladesMat = new THREE.MeshStandardMaterial({ color: 0xff3700, emissive: 0xff3700, emissiveIntensity: 2.0 });
        const blade = new THREE.Mesh(geometries.blade, bladesMat);
        blade.name = "blade";
        mesh.add(blade);
      }
      scene.add(mesh);
    }

    // Set Y offset sit-level
    let yPos = 1.0;
    if (type === 'barrier') yPos = 1.2;
    mesh.position.set(laneX, yPos, z);

    activeObstacles.push({
      mesh,
      type,
      boundingBox: new THREE.Box3(),
      update: function(dt, speed) {
        this.mesh.position.z += (speed + 28) * dt;
        if (this.type === 'cube') {
          const core = this.mesh.getObjectByName('core');
          const ring = this.mesh.getObjectByName('ring');
          if (core) core.rotation.y += 2.0 * dt;
          if (ring) ring.rotation.x += 1.5 * dt;
        } else if (this.type === 'blade') {
          const blade = this.mesh.getObjectByName('blade');
          if (blade) blade.rotation.y += 10.0 * dt; // fast spin
        }
        this.boundingBox.setFromObject(this.mesh);
      }
    });
  }

  function recycleObstacle(obsObj, idx) {
    if (!obsObj || !obsObj.mesh) return; // Safety check
    obsObj.mesh.visible = false;
    if (obsObj.type && poolObstacles[obsObj.type]) {
      poolObstacles[obsObj.type].push(obsObj.mesh);
    }
    activeObstacles.splice(idx, 1);
  }

  // AI Traffic Dodging Obstacles (Raycast emulation)
  function spawnTrafficCar(laneX, z) {
    const scene = gameEngine.getScene();
    let mesh;
    const type = Math.random() < 0.6 ? 'car' : 'drone';

    if (poolTraffic[type].length > 0) {
      mesh = poolTraffic[type].pop();
      mesh.position.set(laneX, mesh.position.y, z);
      mesh.visible = true;
    } else {
      if (type === 'car') {
        const mat = new THREE.MeshStandardMaterial({ color: 0x555555, metalness: 0.8, roughness: 0.2 });
        mesh = new THREE.Group();
        const body = new THREE.Mesh(geometries.car, mat);
        mesh.add(body);
        
        // Add headlights
        const lightMat = new THREE.MeshBasicMaterial({ color: 0xffea00 });
        const headlightL = new THREE.Mesh(new THREE.SphereGeometry(0.15, 6, 6), lightMat);
        headlightL.position.set(-0.6, 0, -1.6);
        const headlightR = headlightL.clone();
        headlightR.position.x = 0.6;
        mesh.add(headlightL); mesh.add(headlightR);
      } else {
        // Police drone
        const mat = new THREE.MeshStandardMaterial({ color: 0x050505, metalness: 0.9, roughness: 0.1 });
        mesh = new THREE.Group();
        const body = new THREE.Mesh(geometries.drone, mat);
        mesh.add(body);
        
        // Siren lights blinking red/blue
        const sirenMat = new THREE.MeshBasicMaterial({ color: 0xff0000 });
        const siren = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.2, 0.4), sirenMat);
        siren.name = "siren";
        siren.position.set(0, 0.9, 0);
        mesh.add(siren);
      }
      scene.add(mesh);
    }

    const yVal = type === 'car' ? 0.35 : 1.6;
    mesh.position.set(laneX, yVal, z);

    activeTraffic.push({
      mesh,
      type,
      laneIdx: (laneX === -6) ? 0 : ((laneX === 0) ? 1 : 2),
      targetX: laneX,
      sirenTimer: 0,
      boundingBox: new THREE.Box3(),
      update: function(dt, speed) {
        // AI cars run slightly slower than obstacles, appearing to drive with player
        this.mesh.position.z += (speed - 12) * dt;

        // Blinking police sirens
        if (this.type === 'drone') {
          const siren = this.mesh.getObjectByName('siren');
          if (siren) {
            this.sirenTimer += dt;
            if (this.sirenTimer > 0.15) {
              siren.material.color.setHex(siren.material.color.getHex() === 0xff0000 ? 0x0000ff : 0xff0000);
              this.sirenTimer = 0;
            }
          }
        }

        // --- AI DODGING LOGIC ---
        // Raycast check: search if there are obstacles ahead in our lane (Z range: ourZ - 45 to ourZ)
        let obstacleAhead = false;
        const currentZ = this.mesh.position.z;
        const currentX = (this.laneIdx - 1) * 6;

        for (let o of activeObstacles) {
          const obsX = o.mesh.position.x;
          const obsZ = o.mesh.position.z;
          // Obstacle is in same lane, and located ahead
          if (Math.abs(obsX - currentX) < 2 && obsZ < currentZ && obsZ > currentZ - 42) {
            obstacleAhead = true;
            break;
          }
        }

        if (obstacleAhead) {
          // Dodging: pick adjacent lane that is empty
          const leftLaneIndex = this.laneIdx - 1;
          const rightLaneIndex = this.laneIdx + 1;
          let possibleLanes = [];
          if (leftLaneIndex >= 0) possibleLanes.push(leftLaneIndex);
          if (rightLaneIndex <= 2) possibleLanes.push(rightLaneIndex);

          // Select first available lane not blocked
          for (let l of possibleLanes) {
            const checkX = (l - 1) * 6;
            let laneBlocked = false;
            for (let o of activeObstacles) {
              if (Math.abs(o.mesh.position.x - checkX) < 2 && o.mesh.position.z < currentZ && o.mesh.position.z > currentZ - 42) {
                laneBlocked = true;
                break;
              }
            }
            if (!laneBlocked) {
              this.laneIdx = l;
              this.targetX = checkX;
              break;
            }
          }
        }

        // Smooth side slide movement
        this.mesh.position.x += (this.targetX - this.mesh.position.x) * 6 * dt;

        // Recompute bounds
        this.boundingBox.setFromObject(this.mesh);
      }
    });
  }

  function recycleTraffic(trafficObj, idx) {
    if (!trafficObj || !trafficObj.mesh) return; // Safety check
    trafficObj.mesh.visible = false;
    if (trafficObj.type && poolTraffic[trafficObj.type]) {
      poolTraffic[trafficObj.type].push(trafficObj.mesh);
    }
    activeTraffic.splice(idx, 1);
  }

  // --- MINIBOSS & COMBAT LOOPS ---

  function spawnBoss() {
    const scene = gameEngine.getScene();
    
    // Create a large futuristic combat drone swarm boss
    const bossGroup = new THREE.Group();
    
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x050012, metalness: 0.9, roughness: 0.1 });
    const coreMat = new THREE.MeshStandardMaterial({ color: 0xff003c, emissive: 0xff003c, emissiveIntensity: 2.2 });
    
    const body = new THREE.Mesh(new THREE.BoxGeometry(6, 2, 4), bodyMat);
    body.name = 'bossbody';
    bossGroup.add(body);
    
    // Glowing central red eye/cannon
    const eye = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 1, 8), coreMat);
    eye.name = 'bosseye';
    eye.rotation.x = Math.PI / 2;
    eye.position.set(0, 0, 2);
    bossGroup.add(eye);

    // Wing thruster pods
    const podL = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.8, 3), bodyMat);
    podL.position.set(-3.8, 0, -0.5);
    bossGroup.add(podL);
    
    const podR = podL.clone();
    podR.position.x = 3.8;
    bossGroup.add(podR);

    // Position Boss far down the highway at Z = -160, floating 4.5 units high
    bossGroup.position.set(0, 4.5, -160);
    scene.add(bossGroup);

    currentBoss = {
      mesh: bossGroup,
      health: 100,
      maxHealth: 100,
      attackTimer: 0,
      hoverTimer: 0,
      targetLane: 1, // 0, 1, 2
      laneChangeTimer: 0,
      damageFlashTimer: 0,
      energyCoreTimer: 0,
      boundingBox: new THREE.Box3(),
      update: function(dt, speed) {
        this.hoverTimer += dt;
        
        // 1. Smoothly follow player lane (glide left/right slowly)
        this.laneChangeTimer += dt;
        if (this.laneChangeTimer > 3.0) {
          // Randomly change target lane
          this.targetLane = Math.floor(Math.random() * 3);
          this.laneChangeTimer = 0;
        }
        const destX = (this.targetLane - 1) * 6;
        this.mesh.position.x += (destX - this.mesh.position.x) * 2 * dt;

        // Dynamic hover bobbing
        this.mesh.position.y = 4.0 + Math.sin(this.hoverTimer * 3) * 0.4;
        
        // Draw boss closer (Z = -55) when spawning, keep it in front of player
        if (this.mesh.position.z < -55) {
          this.mesh.position.z += 25 * dt;
        } else {
          // Match grid scroll velocity to stay in fixed frame
          this.mesh.position.z = -55;
        }

        // Damage flash reset
        if (this.damageFlashTimer > 0) {
          this.damageFlashTimer -= dt;
          if (this.damageFlashTimer <= 0) {
            const bodyMesh = this.mesh.getObjectByName('bossbody');
            if (bodyMesh) bodyMesh.material.color.setHex(0x050012);
          }
        }

        // 2. Boss Attack Sequences
        this.attackTimer += dt;
        if (this.attackTimer > 2.8) {
          // Attack: Spawn a fast red energy beam wall in boss's current lane!
          const attackLaneX = Math.round(this.mesh.position.x / 6) * 6;
          spawnObstacle(attackLaneX, this.mesh.position.z + 4, 'barrier');
          
          // Flash eye cannon blue briefly
          const eyeMesh = this.mesh.getObjectByName('bosseye');
          if (eyeMesh) {
            eyeMesh.material.color.setHex(0x00f0ff);
            eyeMesh.material.emissive.setHex(0x00f0ff);
            setTimeout(() => {
              if (eyeMesh) {
                eyeMesh.material.color.setHex(0xff003c);
                eyeMesh.material.emissive.setHex(0xff003c);
              }
            }, 250);
          }

          this.attackTimer = 0;
        }

        // 3. Spawner for player "Energy Cores"
        this.energyCoreTimer += dt;
        if (this.energyCoreTimer > 4.5) {
          // Drop a gold energy orb onto the grid floor in a random lane
          const coreLaneX = [-6, 0, 6][Math.floor(Math.random() * 3)];
          spawnCoin(coreLaneX, -180, 'common', true);
          this.energyCoreTimer = 0;
        }

        this.boundingBox.setFromObject(this.mesh);
      },
      takeDamage: function(amount) {
        this.health -= amount;
        this.damageFlashTimer = 0.15;
        const bodyMesh = this.mesh.getObjectByName('bossbody');
        if (bodyMesh) bodyMesh.material.color.setHex(0xffffff); // flash white

        // Update Boss HP panel UI
        const fill = document.getElementById('boss-bar-fill');
        if (fill) {
          fill.style.width = `${Math.max(0, this.health)}%`;
        }

        // Particle sparks on damage
        for (let i = 0; i < 20; i++) {
          spawnParticle(
            this.mesh.position.x + (Math.random() - 0.5) * 2,
            this.mesh.position.y + (Math.random() - 0.5) * 1,
            this.mesh.position.z + 1,
            (Math.random() - 0.5) * 10,
            (Math.random() - 0.5) * 10,
            20 + Math.random() * 15,
            1.0, 0.9, 0.0,
            1.0, 1.5, -1.0
          );
        }

        if (this.health <= 0) {
          destroyBoss();
        }
      }
    };

    // Slide Health bar overlay in
    const hb = document.getElementById('boss-health-bar');
    if (hb) {
      hb.style.display = 'flex';
      document.getElementById('boss-bar-fill').style.width = '100%';
    }
    
    // Crossfade audio music to boss theme
    audioEngine.setBossActive(true);
  }

  function destroyBoss() {
    if (!currentBoss) return;
    const scene = gameEngine.getScene();
    
    // Massive explosions
    spawnExplosion(currentBoss.mesh.position, 0xff003c);
    spawnExplosion(currentBoss.mesh.position.clone().addScalar(1), 0xffea00);
    audioEngine.playCrashSFX();

    scene.remove(currentBoss.mesh);
    currentBoss = null;
    energyCoresCollected = 0;

    // Remove Health bar
    const hb = document.getElementById('boss-health-bar');
    if (hb) hb.style.display = 'none';

    // Crossfade track back to classic progression
    audioEngine.setBossActive(false);

    // Reward player: spawn legendary coins drops
    const spawnZ = -80;
    spawnCoin(-6, spawnZ, 'legendary');
    spawnCoin(0, spawnZ, 'mythic');
    spawnCoin(6, spawnZ, 'legendary');
    
    // Trigger screen notifications
    triggerFloatingMessage("BOSS DESTROYED! +1000 XP", "var(--neon-yellow)");
  }

  // --- UPDATE LOOPS ---

  function updateEntities(dt, speed, playerPos) {
    const scene = gameEngine.getScene();
    
    // 1. Particles update
    updateParticles(dt);

    // 2. Mini-Boss update
    if (currentBoss) {
      currentBoss.update(dt, speed);
    }

    // 3. Obstacles pool updates
    for (let i = activeObstacles.length - 1; i >= 0; i--) {
      const obs = activeObstacles[i];
      obs.update(dt, speed);
      
      // Recycle obstacles behind player camera
      if (obs.mesh.position.z > 22) {
        recycleObstacle(obs, i);
      }
    }

    // 4. Autonomous Traffic updates
    for (let i = activeTraffic.length - 1; i >= 0; i--) {
      const tr = activeTraffic[i];
      tr.update(dt, speed);

      // Dodging cleanups or crashes
      if (tr.mesh.position.z > 22) {
        recycleTraffic(tr, i);
      }
    }

    // 5. Coins & Magnetism updates
    const magnetRadius = selectedShipType === 'nova' ? 14.5 : 9.5; // Nova has larger magnet pull range
    const isMagnetPowerupActive = document.getElementById('pow-magnet').classList.contains('active');

    for (let i = activeCoins.length - 1; i >= 0; i--) {
      const coin = activeCoins[i];
      
      // Spin coin
      coin.mesh.rotation.y += 2.2 * dt;
      coin.mesh.rotation.x = Math.sin(Date.now() * 0.003) * 0.2;

      // Magnet pull logic toward player center
      const dist = coin.mesh.position.distanceTo(playerPos);
      
      // Pull coin if magnet powerup is on, or if within ship passive radius
      if (isMagnetPowerupActive || dist < magnetRadius) {
        const pullDir = new THREE.Vector3().subVectors(playerPos, coin.mesh.position).normalize();
        // The closer, the stronger the pull force velocity
        const pullForce = Math.min(45, (400 / (dist * dist + 0.1)));
        coin.mesh.position.addScaledVector(pullDir, pullForce * dt);
      } else {
        // Standard highway scroll
        coin.mesh.position.z += (speed + 2) * dt;
      }

      coin.boundingBox.setFromObject(coin.mesh);

      // Clean off-screen coins
      if (coin.mesh.position.z > 22) {
        recycleCoin(coin, i);
      }
    }
  }

  // --- TRAIL PARTICLE ENGINE EMISSIONS ---

  function emitShipTrail(exhaustLWorld, exhaustRWorld, dt) {
    if (selectedTrailType === 'plasma') {
      // Blue plasma trail (high speed ticks)
      const color = new THREE.Color(0x00f0ff);
      [exhaustLWorld, exhaustRWorld].forEach(pos => {
        spawnParticle(
          pos.x + (Math.random() - 0.5) * 0.1,
          pos.y + (Math.random() - 0.5) * 0.1,
          pos.z,
          (Math.random() - 0.5) * 0.8,
          (Math.random() - 0.5) * 0.8,
          gameEngine.getScene().fog.density > 0.02 ? 55 : 30, // shoot back fast
          color.r, color.g, color.b,
          0.85, // start size
          1.8 + Math.random() * 1.5 // decay rate
        );
      });
    } else if (selectedTrailType === 'rainbow') {
      // Color spectrum shifting trail
      const timeSec = Date.now() * 0.0025;
      const color = new THREE.Color();
      color.setHSL(timeSec % 1.0, 1.0, 0.5); // cycle HSL hue spectrum
      [exhaustLWorld, exhaustRWorld].forEach(pos => {
        spawnParticle(
          pos.x, pos.y, pos.z,
          (Math.random() - 0.5) * 0.8,
          (Math.random() - 0.5) * 0.8,
          35,
          color.r, color.g, color.b,
          0.9, 1.4, -0.6
        );
      });
    } else if (selectedTrailType === 'binary') {
      // Streams green digital zeros and ones (binary code particles)
      const isOne = Math.random() < 0.5;
      const color = new THREE.Color(0x00ff33); // Digital Matrix green
      [exhaustLWorld, exhaustRWorld].forEach(pos => {
        spawnParticle(
          pos.x + (Math.random() - 0.5) * 0.15,
          pos.y + (Math.random() - 0.5) * 0.15,
          pos.z,
          (Math.random() - 0.5) * 0.4,
          (Math.random() - 0.5) * 0.4,
          28,
          color.r, color.g, color.b,
          isOne ? 0.7 : 0.45, // size variation represents 0 or 1
          1.2, -0.2
        );
      });
    }
  }

  // --- FLOATING TEXT GRAPHICS POPUPS ---

  function triggerFloatingMessage(text, colorCss) {
    const box = document.getElementById('alert-message');
    if (!box) return;

    box.textContent = text;
    box.style.color = colorCss;
    box.style.textShadow = `0 0 10px ${colorCss}`;
    box.classList.add('active');

    setTimeout(() => {
      box.classList.remove('active');
    }, 1200);
  }

  function clearAllCoinsEnergy() {
    const scene = gameEngine.getScene();
    for (let i = activeCoins.length - 1; i >= 0; i--) {
      if (activeCoins[i].isEnergyCore) {
        scene.remove(activeCoins[i].mesh);
        activeCoins.splice(i, 1);
      }
    }
  }

  return {
    clearAllCoinsEnergy,
    initParticles,
    updateEntities,
    emitShipTrail,
    buildShip,
    spawnCoin,
    spawnObstacle,
    spawnTrafficCar,
    spawnBoss,
    spawnExplosion,
    spawnParticle,
    triggerFloatingMessage,
    getActiveCoins: () => activeCoins,
    getActiveObstacles: () => activeObstacles,
    getActiveTraffic: () => activeTraffic,
    getCurrentBoss: () => currentBoss,
    getEnergyCores: () => energyCoresCollected,
    incrementEnergyCores: () => { energyCoresCollected++; },
    clearEnergyCores: () => { energyCoresCollected = 0; },
    setSelectedShip: (ship) => { selectedShipType = ship; },
    getSelectedShip: () => selectedShipType,
    setSelectedTrail: (trail) => { selectedTrailType = trail; },
    getSelectedTrail: () => selectedTrailType,
    // clear arrays on resets
    clearAll: () => {
      const scene = gameEngine.getScene();
      
      // Clear coins
      activeCoins.forEach(c => scene.remove(c.mesh));
      activeCoins = [];

      // Clear obstacles
      activeObstacles.forEach(o => scene.remove(o.mesh));
      activeObstacles = [];

      // Clear traffic
      activeTraffic.forEach(t => scene.remove(t.mesh));
      activeTraffic = [];

      // Remove Boss
      if (currentBoss) {
        scene.remove(currentBoss.mesh);
        currentBoss = null;
        const hb = document.getElementById('boss-health-bar');
        if (hb) hb.style.display = 'none';
        audioEngine.setBossActive(false);
      }
    }
  };
})();
