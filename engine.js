// NEON OVERDRIVE - 3D Render Pipeline & Environment (engine.js)
// Act as a Principal Software Engineer & Expert Three.js Developer

const gameEngine = (function() {
  let scene, camera, renderer;
  let roadGrid, gridTexture, leftRail, rightRail;
  let ambientLight, directionalLight;
  
  // Environment Props
  let instancedCityLeft, instancedCityRight;
  const numBuildings = 16;
  const buildingMatrix = new THREE.Matrix4();
  
  // Parallax Scenery
  let starField;
  let sunMesh;
  let mountains = [];
  
  // Camera Shake & Dynamic FOV
  let baseFov = 60;
  let targetFov = 60;
  let currentFov = 60;
  let shakeTime = 0;
  let shakeDuration = 0;
  let shakeMagnitude = 0;
  let shakeOffset = new THREE.Vector3();
  
  // Weather & Time of Day Cycles
  let timeOfDay = 0.0; // 0.0 -> 1.0 (Sunset -> Midnight -> Sunrise -> Golden Hour -> loop)
  let currentWeather = 'clear'; // clear, rain, fog
  let lightningTimer = 0;
  let rainParticles = null;
  const maxRainCount = 1000;
  
  // Active Theme Configs
  let currentTheme = 'synthwave';
  const THEMES = {
    synthwave: {
      bgColor: 0x0c011e,
      fogColor: 0x0c011e,
      gridPink: '#ff007f',
      gridCyan: '#00f0ff',
      railColor: 0x00f0ff,
      lightColor: 0xff007f,
      ambColor: 0x24043b,
      fogDensity: 0.015
    },
    cyberpunk: {
      bgColor: 0x030712,
      fogColor: 0x030712,
      gridPink: '#00ffcc',
      gridCyan: '#ff0055',
      railColor: 0xff0055,
      lightColor: 0x00ffcc,
      ambColor: 0x050f24,
      fogDensity: 0.012
    },
    digitalvoid: {
      bgColor: 0x000802,
      fogColor: 0x000802,
      gridPink: '#00ff33',
      gridCyan: '#00ff33',
      railColor: 0x00ff33,
      lightColor: 0x00ff33,
      ambColor: 0x001402,
      fogDensity: 0.018
    },
    lavaworld: {
      bgColor: 0x140200,
      fogColor: 0x140200,
      gridPink: '#ff3700',
      gridCyan: '#ffbb00',
      railColor: 0xff3700,
      lightColor: 0xff3700,
      ambColor: 0x260500,
      fogDensity: 0.02
    }
  };

  function init(container) {
    const width = window.innerWidth;
    const height = window.innerHeight;

    // 1. Scene
    scene = new THREE.Scene();
    scene.background = new THREE.Color(THEMES.synthwave.bgColor);
    scene.fog = new THREE.FogExp2(THEMES.synthwave.bgColor, THEMES.synthwave.fogDensity);

    // 2. Camera with base positioning
    camera = new THREE.PerspectiveCamera(baseFov, width / height, 0.1, 1000);
    camera.position.set(0, 4.5, 16);
    camera.lookAt(0, 1.2, -15);

    // 3. Renderer
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    // 4. Lights
    ambientLight = new THREE.AmbientLight(THEMES.synthwave.ambColor, 1.6);
    scene.add(ambientLight);

    directionalLight = new THREE.DirectionalLight(THEMES.synthwave.lightColor, 1.3);
    directionalLight.position.set(0, 20, 15);
    scene.add(directionalLight);

    // 5. Road Grid
    const roadWidth = 18;
    const roadLength = 450;
    const roadGeom = new THREE.PlaneGeometry(roadWidth, roadLength);
    gridTexture = createThemeGridTexture(THEMES.synthwave);
    
    const roadMat = new THREE.MeshBasicMaterial({ map: gridTexture, side: THREE.DoubleSide });
    roadGrid = new THREE.Mesh(roadGeom, roadMat);
    roadGrid.rotation.x = -Math.PI / 2;
    roadGrid.position.set(0, 0, -200);
    scene.add(roadGrid);

    // 6. Glowing rails
    const railGeom = new THREE.BoxGeometry(0.2, 0.45, roadLength);
    const railMat = new THREE.MeshStandardMaterial({
      color: THEMES.synthwave.railColor,
      emissive: THEMES.synthwave.railColor,
      emissiveIntensity: 1.5
    });
    
    leftRail = new THREE.Mesh(railGeom, railMat);
    leftRail.position.set(-9, 0.22, -200);
    scene.add(leftRail);

    rightRail = new THREE.Mesh(railGeom, railMat);
    rightRail.position.set(9, 0.22, -200);
    scene.add(rightRail);

    // 7. Background Assets
    sunMesh = createSunMesh();
    scene.add(sunMesh);
    initStarfield();
    initMountains();
    initInstancedBuildings();
    initRainParticles();

    // Resize Handler
    window.addEventListener('resize', handleResize);
  }

  function handleResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  // Generates canvas texture themed dynamically
  function createThemeGridTexture(theme) {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    // Base background
    ctx.fillStyle = '#' + theme.bgColor.toString(16).padStart(6, '0');
    ctx.fillRect(0, 0, size, size);

    // Horizontal grids
    ctx.strokeStyle = theme.gridPink;
    ctx.lineWidth = 6;
    ctx.shadowBlur = 12;
    ctx.shadowColor = theme.gridPink;
    ctx.beginPath();
    ctx.moveTo(0, size/2); ctx.lineTo(size, size/2);
    ctx.moveTo(0, 0); ctx.lineTo(size, 0);
    ctx.moveTo(0, size); ctx.lineTo(size, size);
    ctx.stroke();

    // Dash dividers (Cyan / alternate theme color)
    ctx.strokeStyle = theme.gridCyan;
    ctx.lineWidth = 4;
    ctx.shadowBlur = 8;
    ctx.shadowColor = theme.gridCyan;
    ctx.setLineDash([22, 22]);
    ctx.beginPath();
    ctx.moveTo(size/3, 0); ctx.lineTo(size/3, size);
    ctx.moveTo((size/3)*2, 0); ctx.lineTo((size/3)*2, size);
    ctx.stroke();

    // Border solid lines
    ctx.setLineDash([]);
    ctx.strokeStyle = theme.gridPink;
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(0, size);
    ctx.moveTo(size, 0); ctx.lineTo(size, size);
    ctx.stroke();

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(1, 45);
    return texture;
  }

  // Procedural Sun
  function createSunMesh() {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, size, size);

    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, '#ffea00');
    grad.addColorStop(0.5, '#ff007f');
    grad.addColorStop(1, '#6b00b3');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(size/2, size/2, size/2 - 12, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000000';
    const startY = size / 2;
    const numCuts = 12;
    for (let i = 0; i < numCuts; i++) {
      const y = startY + (i / numCuts) * (size/2);
      const h = 4 + (i / numCuts) * 18;
      ctx.fillRect(0, y, size, h);
    }

    const texture = new THREE.CanvasTexture(canvas);
    const sunGeom = new THREE.PlaneGeometry(90, 90);
    const sunMat = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false });
    const sun = new THREE.Mesh(sunGeom, sunMat);
    sun.position.set(0, 16, -260);
    return sun;
  }

  // Instanced Meshes for repeating skyscrapers (City Props)
  function initInstancedBuildings() {
    // 4x4 segments of boxes to represent glowing low-poly skyscrapers
    const geom = new THREE.BoxGeometry(4.5, 36, 4.5);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x050015,
      metalness: 0.85,
      roughness: 0.15,
      wireframe: false
    });

    instancedCityLeft = new THREE.InstancedMesh(geom, mat, numBuildings);
    instancedCityRight = new THREE.InstancedMesh(geom, mat, numBuildings);

    // Initialize positions
    for (let i = 0; i < numBuildings; i++) {
      const zPos = -30 - i * 25;
      const scaleY = 0.4 + Math.random() * 0.8;
      const height = 18 * scaleY;

      // Left building position
      buildingMatrix.makeScale(1, scaleY, 1);
      buildingMatrix.setPosition(-15 - Math.random() * 6, height, zPos);
      instancedCityLeft.setMatrixAt(i, buildingMatrix);

      // Right building position
      buildingMatrix.makeScale(1, scaleY, 1);
      buildingMatrix.setPosition(15 + Math.random() * 6, height, zPos);
      instancedCityRight.setMatrixAt(i, buildingMatrix);
    }
    
    instancedCityLeft.instanceMatrix.needsUpdate = true;
    instancedCityRight.instanceMatrix.needsUpdate = true;
    
    scene.add(instancedCityLeft);
    scene.add(instancedCityRight);
  }

  function initStarfield() {
    const count = 300;
    const geom = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 180;
      positions[i * 3 + 1] = 10 + Math.random() * 80;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 350 - 100;
    }
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.35, transparent: true, opacity: 0.8 });
    starField = new THREE.Points(geom, mat);
    scene.add(starField);
  }

  function initMountains() {
    const mountGeom = new THREE.ConeGeometry(22, 38, 4);
    mountGeom.rotateY(Math.PI / 4);
    const mountMat = new THREE.MeshStandardMaterial({
      color: 0x0a0022, roughness: 0.9, flatShading: true, emissive: 0x050015
    });

    for (let i = 0; i < 8; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const zPos = -40 - Math.floor(i / 2) * 90;
      const mountGroup = new THREE.Group();
      const mesh = new THREE.Mesh(mountGeom, mountMat);
      mountGroup.add(mesh);

      const wireframe = new THREE.WireframeGeometry(mountGeom);
      const lineMat = new THREE.LineBasicMaterial({ color: 0xff007f });
      const line = new THREE.LineSegments(wireframe, lineMat);
      mountGroup.add(line);

      const xPos = side * (34 + Math.random() * 10);
      const yScale = 0.55 + Math.random() * 0.7;
      mountGroup.scale.set(1.2, yScale, 1.2);
      mountGroup.position.set(xPos, 19 * yScale, zPos);
      
      scene.add(mountGroup);
      mountains.push({ group: mountGroup, xPos, baseZ: zPos, lineMat });
    }
  }

  // Optimized Rain Particle System
  function initRainParticles() {
    const geom = new THREE.BufferGeometry();
    const positions = new Float32Array(maxRainCount * 3);
    const velocities = [];

    for (let i = 0; i < maxRainCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 40;
      positions[i * 3 + 1] = Math.random() * 40;
      positions[i * 3 + 2] = -Math.random() * 200;
      velocities.push(18 + Math.random() * 12); // falling speed
    }

    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0x00f0ff,
      size: 0.15,
      transparent: true,
      opacity: 0.0 // starts invisible, fades in on weather trigger
    });

    rainParticles = new THREE.Points(geom, mat);
    rainParticles.userData = { velocities };
    scene.add(rainParticles);
  }

  // Dynamic Time of Day Light Color Sweep
  function updateLightingCycle(dt) {
    timeOfDay = (timeOfDay + dt * 0.01) % 1.0; // full cycle every 100 seconds
    
    // We only cycle lighting in non-void/non-lava levels
    if (currentTheme !== 'synthwave' && currentTheme !== 'cyberpunk') return;

    let ambientColor, directionalColor, fogColor;
    
    if (timeOfDay < 0.25) { 
      // 1. Sunset -> Midnight
      const t = timeOfDay / 0.25;
      ambientColor = new THREE.Color(THEMES[currentTheme].ambColor).lerp(new THREE.Color(0x060012), t);
      directionalColor = new THREE.Color(THEMES[currentTheme].lightColor).lerp(new THREE.Color(0x0044ff), t);
      fogColor = new THREE.Color(THEMES[currentTheme].bgColor).lerp(new THREE.Color(0x03000b), t);
    } else if (timeOfDay < 0.5) {
      // 2. Midnight -> Sunrise
      const t = (timeOfDay - 0.25) / 0.25;
      ambientColor = new THREE.Color(0x060012).lerp(new THREE.Color(0x330022), t);
      directionalColor = new THREE.Color(0x0044ff).lerp(new THREE.Color(0xffaa00), t);
      fogColor = new THREE.Color(0x03000b).lerp(new THREE.Color(0x19001b), t);
    } else if (timeOfDay < 0.75) {
      // 3. Sunrise -> Golden Hour
      const t = (timeOfDay - 0.5) / 0.25;
      ambientColor = new THREE.Color(0x330022).lerp(new THREE.Color(0x380a00), t);
      directionalColor = new THREE.Color(0xffaa00).lerp(new THREE.Color(0xff7700), t);
      fogColor = new THREE.Color(0x19001b).lerp(new THREE.Color(0x160500), t);
    } else {
      // 4. Golden Hour -> Sunset loop
      const t = (timeOfDay - 0.75) / 0.25;
      ambientColor = new THREE.Color(0x380a00).lerp(new THREE.Color(THEMES[currentTheme].ambColor), t);
      directionalColor = new THREE.Color(0xff7700).lerp(new THREE.Color(THEMES[currentTheme].lightColor), t);
      fogColor = new THREE.Color(0x160500).lerp(new THREE.Color(THEMES[currentTheme].bgColor), t);
    }

    ambientLight.color.copy(ambientColor);
    directionalLight.color.copy(directionalColor);
    scene.background.copy(fogColor);
    scene.fog.color.copy(fogColor);
  }

  // Dynamic Weather Engine
  function updateWeather(dt) {
    // 1. Rain particles translation
    if (currentWeather === 'rain' && rainParticles) {
      const positions = rainParticles.geometry.attributes.position.array;
      const vels = rainParticles.userData.velocities;
      
      rainParticles.material.opacity = THREE.MathUtils.lerp(rainParticles.material.opacity, 0.6, 2 * dt);

      for (let i = 0; i < maxRainCount; i++) {
        positions[i * 3 + 1] -= vels[i] * dt; // fall down
        positions[i * 3 + 2] += (targetFov > 60 ? 80 : 35) * dt; // relative driving speed
        
        // Reset coordinate boundaries
        if (positions[i * 3 + 1] < 0 || positions[i * 3 + 2] > 20) {
          positions[i * 3] = (Math.random() - 0.5) * 40;
          positions[i * 3 + 1] = 40;
          positions[i * 3 + 2] = -Math.random() * 200;
        }
      }
      rainParticles.geometry.attributes.position.needsUpdate = true;
    } else if (rainParticles && rainParticles.material.opacity > 0) {
      rainParticles.material.opacity = THREE.MathUtils.lerp(rainParticles.material.opacity, 0.0, 3 * dt);
    }

    // 2. Heavy Fog setting transitions
    const targetFogDensity = currentWeather === 'fog' ? THEMES[currentTheme].fogDensity * 2.3 : THEMES[currentTheme].fogDensity;
    scene.fog.density = THREE.MathUtils.lerp(scene.fog.density, targetFogDensity, 0.8 * dt);

    // 3. Lightning Flash triggers (only during rain/fog)
    if ((currentWeather === 'rain' || currentWeather === 'fog') && Math.random() < 0.003) {
      triggerLightningFlash();
    }
  }

  function triggerLightningFlash() {
    const flashEl = document.getElementById('lightning-flash');
    if (!flashEl) return;
    
    // Play lightning flash animation
    flashEl.style.opacity = '0.9';
    directionalLight.intensity = 5.0;
    
    setTimeout(() => {
      flashEl.style.opacity = '0';
      directionalLight.intensity = THEMES[currentTheme].lightColor === 0x00ff33 ? 1.0 : 1.3;
    }, 60);
  }

  function setWeather(weatherName) {
    currentWeather = weatherName;
    const rainOverlay = document.getElementById('rain-screen-effect');
    if (rainOverlay) {
      rainOverlay.style.opacity = weatherName === 'rain' ? '1' : '0';
    }
  }

  // Camera Shake Engine
  function triggerScreenShake(duration, magnitude) {
    shakeTime = duration;
    shakeDuration = duration;
    shakeMagnitude = magnitude;
  }

  function updateCameraShake(dt) {
    if (shakeTime > 0) {
      shakeTime -= dt;
      const decay = shakeTime / shakeDuration;
      const mag = shakeMagnitude * decay;
      
      shakeOffset.set(
        (Math.random() - 0.5) * mag,
        (Math.random() - 0.5) * mag,
        (Math.random() - 0.5) * mag
      );
    } else {
      shakeOffset.set(0, 0, 0);
    }
  }

  // Main render update cycle called by game.js
  function update(dt, speed, targetShipX) {
    // 1. Scroll grid road texture
    gridTexture.offset.y -= (speed / 10) * dt;

    // 2. Camera screenshake and FOV dynamic dilation
    updateCameraShake(dt);
    
    currentFov = THREE.MathUtils.lerp(currentFov, targetFov, 5 * dt);
    if (camera.fov !== currentFov) {
      camera.fov = currentFov;
      camera.updateProjectionMatrix();
    }

    // Camera updates target position with shake offset
    camera.position.set(0, 4.5, 16).add(shakeOffset);
    camera.lookAt(targetShipX * 0.15, 1.2, -15);

    // 3. Side Mountain Parallax translation
    mountains.forEach(mount => {
      mount.group.position.z += speed * dt;
      if (mount.group.position.z > 25) {
        mount.group.position.z = -335;
        mount.group.position.x = mount.xPos + (Math.random() * 8 - 4);
      }
    });

    // 4. Background Star parallax
    const starPos = starField.geometry.attributes.position.array;
    for (let i = 0; i < starPos.length; i += 3) {
      starPos[i + 2] += (speed * 0.08) * dt;
      if (starPos[i + 2] > 20) starPos[i + 2] = -240;
    }
    starField.geometry.attributes.position.needsUpdate = true;

    // 5. Instanced Skyscrapers translation along sides
    // We update instanced matrix array elements manually to scroll buildings
    const tempMatrix = new THREE.Matrix4();
    const tempPos = new THREE.Vector3();
    const tempScale = new THREE.Vector3();
    const tempRot = new THREE.Quaternion();

    [instancedCityLeft, instancedCityRight].forEach(instances => {
      for (let i = 0; i < numBuildings; i++) {
        instances.getMatrixAt(i, tempMatrix);
        tempMatrix.decompose(tempPos, tempRot, tempScale);
        
        tempPos.z += speed * dt;
        if (tempPos.z > 30) {
          tempPos.z = -350 + (Math.random() * 20);
        }
        
        tempMatrix.compose(tempPos, tempRot, tempScale);
        instances.setMatrixAt(i, tempMatrix);
      }
      instances.instanceMatrix.needsUpdate = true;
    });

    // 6. Audio updates speedometer speed
    audioEngine.setSpeed(speed);

    // 7. Update lighting cycle & weather
    updateLightingCycle(dt);
    updateWeather(dt);

    // 8. Render Scene
    renderer.render(scene, camera);
  }

  // Dynamic Theme Swapper Engine (Zero refresh, instant changes)
  function setTheme(themeName) {
    if (!THEMES[themeName]) return;
    currentTheme = themeName;
    const config = THEMES[themeName];

    // Swap skybox, fog colors, density
    scene.background.setHex(config.bgColor);
    scene.fog.color.setHex(config.fogColor);
    scene.fog.density = config.fogDensity;

    // Recolor ambient / directional spotlights
    ambientLight.color.setHex(config.ambColor);
    directionalLight.color.setHex(config.lightColor);

    // Re-generate canvas textures and assign to materials
    gridTexture.dispose();
    gridTexture = createThemeGridTexture(config);
    roadGrid.material.map = gridTexture;

    // Recolor glowing rails
    leftRail.material.color.setHex(config.railColor);
    leftRail.material.emissive.setHex(config.railColor);
    rightRail.material.color.setHex(config.railColor);
    rightRail.material.emissive.setHex(config.railColor);

    // Swap mountains outlines color
    mountains.forEach(mount => {
      mount.lineMat.color.setHex(config.gridPink === '#ff007f' ? (mount.side === -1 ? 0xff007f : 0x00f0ff) : config.railColor);
    });

    // Toggle sun mesh visibility depending on theme (no sun in Digital Void/Lava)
    if (themeName === 'digitalvoid' || themeName === 'lavaworld') {
      sunMesh.visible = false;
    } else {
      sunMesh.visible = true;
    }
  }

  function setSpeedBoostActive(active) {
    targetFov = active ? 75 : 60;
  }

  return {
    init,
    update,
    setTheme,
    setWeather,
    triggerScreenShake,
    setSpeedBoostActive,
    getScene: () => scene,
    getCamera: () => camera,
    getRenderer: () => renderer,
    getCurrentTheme: () => currentTheme
  };
})();
