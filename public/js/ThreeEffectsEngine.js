// =================================================================
// CLASSE THREEEFFECTSENGINE - WebGL 3D (Single + Dual 1v1 Split)
// =================================================================
class ThreeEffectsEngine {
  constructor(containerId = 'three-container', width = 860, height = 640) {
    this.containerId = containerId;
    this.width = width;
    this.height = height;
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.clock = new THREE.Clock();

    // Gruppi 3D per Single Player (centro) e per Versus 1v1 (sinistra P1, destra P2)
    this.auraGroupsSingle = {};
    this.auraGroupsP1 = {};
    this.auraGroupsP2 = {};

    this.comboBurstShards = [];
  }

  init() {
    const container = document.getElementById(this.containerId);
    if (!container) return;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(55, this.width / this.height, 0.1, 1000);
    this.camera.position.z = 22;

    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    this.renderer.setSize(this.width, this.height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(this.renderer.domElement);

    this.scene.add(new THREE.AmbientLight(0xffffff, 0.85));
    const dirLight = new THREE.DirectionalLight(0xffe600, 1.2);
    dirLight.position.set(10, 15, 20);
    this.scene.add(dirLight);

    // Costruisce i 3 set di gruppi (Single al centro, P1 a sinistra, P2 a destra)
    this._populateAuraSet(this.auraGroupsSingle, 0, 1.0);
    this._populateAuraSet(this.auraGroupsP1, -5.6, 0.62);
    this._populateAuraSet(this.auraGroupsP2, 5.6, 0.62);
  }

  _populateAuraSet(targetDict, offsetX, scaleFactor) {
    targetDict['Six-Seven (67)'] = this._buildSixSeven();
    targetDict['Siuuu'] = this._buildSiuuu();
    targetDict['Mewing'] = this._buildMewing();
    targetDict['Aura Walk'] = this._buildAuraWalk();
    targetDict['Double Biceps'] = this._buildDoubleBiceps();
    targetDict['Floor Move / Emote'] = this._buildFloorMove();
    targetDict['Il Mezzo Sorriso'] = this._buildMezzoSorriso();
    targetDict['Calmo nel caos'] = this._buildCalmoNelCaos();

    Object.values(targetDict).forEach(g => {
      g.position.x = offsetX;
      g.scale.set(scaleFactor, scaleFactor, scaleFactor);
      g.userData.baseScale = scaleFactor;
      g.visible = false;
      this.scene.add(g);
    });
  }

  _createTextTexture(text, fillStyle, strokeStyle) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    ctx.save();
    ctx.translate(128, 128);
    ctx.rotate(-0.12);
    ctx.font = 'bold 130px "Permanent Marker", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = '#000000';
    ctx.fillText(text, 10, 10);
    ctx.lineWidth = 12;
    ctx.strokeStyle = strokeStyle;
    ctx.strokeText(text, 0, 0);
    ctx.fillStyle = fillStyle;
    ctx.fillText(text, 0, 0);
    ctx.restore();

    return new THREE.CanvasTexture(canvas);
  }

  _createStarTexture(colorHex) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');

    ctx.translate(64, 64);
    ctx.fillStyle = colorHex;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.moveTo(0, 0);
      ctx.lineTo(10, 10);
      ctx.lineTo(0, 58);
      ctx.lineTo(-10, 10);
    }
    ctx.closePath();
    ctx.fill();
    return new THREE.CanvasTexture(canvas);
  }

  _buildSixSeven() {
    const group = new THREE.Group();
    const texYellow = this._createTextTexture('67', '#FFE600', '#E60012');
    const texRed = this._createTextTexture('67', '#E60012', '#FFFFFF');

    group.userData.sprites = [];
    for (let i = 0; i < 14; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: i % 2 === 0 ? texYellow : texRed,
        transparent: true
      }));
      sprite.position.set((Math.random() - 0.5) * 20, (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 14);
      const scale = 2.4 + Math.random() * 2.2;
      sprite.scale.set(scale, scale, 1);
      sprite.userData.speedZ = 0.18 + Math.random() * 0.22;
      sprite.userData.rotSpeed = (Math.random() - 0.5) * 0.08;
      group.add(sprite);
      group.userData.sprites.push(sprite);
    }

    group.userData.slashes = [];
    for (let i = 0; i < 5; i++) {
      const slash = new THREE.Mesh(
        new THREE.PlaneGeometry(24, 0.7),
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0xE60012 : 0xFFE600,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.75,
          blending: THREE.AdditiveBlending
        })
      );
      slash.position.set(0, (i - 2) * 3.5, -2 + i * 0.5);
      slash.rotation.z = i % 2 === 0 ? 0.35 : -0.35;
      group.add(slash);
      group.userData.slashes.push(slash);
    }
    return group;
  }

  _buildSiuuu() {
    const group = new THREE.Group();
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      const points = [];
      for (let s = 0; s <= 6; s++) {
        const r = 1.4 + s * 2.3;
        const jitter = s === 0 ? 0 : (Math.random() - 0.5) * 1.0;
        const perp = angle + Math.PI / 2;
        points.push(new THREE.Vector3(
          Math.cos(angle) * r + Math.cos(perp) * jitter,
          Math.sin(angle) * r + Math.sin(perp) * jitter,
          (Math.random() - 0.5) * 3
        ));
      }
      group.add(new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(points),
        new THREE.LineBasicMaterial({ color: i % 2 === 0 ? 0xFFE600 : 0xFFFFFF, transparent: true, opacity: 0.95 })
      ));
    }

    group.userData.rings = [];
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(2.8 + i * 2.2, 0.22, 12, 48),
        new THREE.MeshBasicMaterial({ color: 0xFFE600, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending })
      );
      ring.userData.phase = i * (Math.PI * 2 / 3);
      group.add(ring);
      group.userData.rings.push(ring);
    }
    return group;
  }

  _buildMewing() {
    const group = new THREE.Group();
    group.userData.crystals = [];
    const crystalGeo = new THREE.OctahedronGeometry(1.1, 0);
    const edgesGeo = new THREE.EdgesGeometry(crystalGeo);

    for (let i = 0; i < 18; i++) {
      const mesh = new THREE.Mesh(crystalGeo, new THREE.MeshBasicMaterial({
        color: 0x00E5FF, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending
      }));
      mesh.add(new THREE.LineSegments(edgesGeo, new THREE.LineBasicMaterial({ color: 0xFFFFFF })));
      const angle = (i / 18) * Math.PI * 2;
      const radius = 7.5 + (i % 3) * 2.0;
      mesh.position.set(Math.cos(angle) * radius * 1.15, Math.sin(angle) * radius * 0.9, (Math.random() - 0.5) * 5);
      mesh.scale.set(0.8, 1.9, 0.8);
      mesh.userData.baseAngle = angle;
      mesh.userData.radius = radius;
      group.add(mesh);
      group.userData.crystals.push(mesh);
    }

    const blade = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 0.55),
      new THREE.MeshBasicMaterial({ color: 0x00E5FF, side: THREE.DoubleSide })
    );
    blade.position.set(0, -3.8, 3);
    blade.rotation.z = 0.08;
    group.add(blade);
    group.userData.blade = blade;
    return group;
  }

  _buildAuraWalk() {
    const group = new THREE.Group();
    group.userData.beams = [];
    const beamGeo = new THREE.BoxGeometry(0.14, 5.5, 0.14);

    for (let i = 0; i < 32; i++) {
      const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xFFFFFF : 0xFFE600,
        transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending
      }));
      beam.position.set((Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20, (Math.random() - 0.5) * 12);
      beam.userData.speedY = 0.35 + Math.random() * 0.45;
      group.add(beam);
      group.userData.beams.push(beam);
    }

    const runway = new THREE.Mesh(
      new THREE.TorusGeometry(7.5, 0.15, 8, 64),
      new THREE.MeshBasicMaterial({ color: 0xFFE600, transparent: true, opacity: 0.7 })
    );
    runway.rotation.x = Math.PI / 2.3;
    runway.position.y = -6.5;
    group.add(runway);
    group.userData.runway = runway;
    return group;
  }

  _buildDoubleBiceps() {
    const group = new THREE.Group();
    const bars = [
      { w: 18.5, h: 0.65, x: 0, y: 7.3 },
      { w: 18.5, h: 0.65, x: 0, y: -7.3 },
      { w: 0.65, h: 15.2, x: -9.0, y: 0 },
      { w: 0.65, h: 15.2, x: 9.0, y: 0 }
    ];

    bars.forEach(cfg => {
      const geo = new THREE.BoxGeometry(cfg.w, cfg.h, 0.8);
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xE60012 }));
      mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0xFFE600 })));
      mesh.position.set(cfg.x, cfg.y, 1.5);
      group.add(mesh);
    });

    group.userData.embers = [];
    const emberGeo = new THREE.OctahedronGeometry(0.45, 0);
    for (let i = 0; i < 40; i++) {
      const ember = new THREE.Mesh(emberGeo, new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xE60012 : 0xFF6A00,
        transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending
      }));
      const side = i % 2 === 0 ? -1 : 1;
      ember.position.set(side * (8.4 + (Math.random() - 0.5) * 2.2), (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 5);
      ember.userData.speedY = 0.15 + Math.random() * 0.25;
      group.add(ember);
      group.userData.embers.push(ember);
    }
    return group;
  }

  _buildFloorMove() {
    const group = new THREE.Group();
    const grid = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 26, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xFF00C8, wireframe: true, transparent: true, opacity: 0.65 })
    );
    grid.rotation.x = -Math.PI / 2.6;
    grid.position.y = -4.5;
    group.add(grid);
    group.userData.grid = grid;

    const icoGeo = new THREE.IcosahedronGeometry(2.4, 0);
    const icoLeft = new THREE.Mesh(icoGeo, new THREE.MeshBasicMaterial({ color: 0x00E5FF, wireframe: true }));
    icoLeft.position.set(-8.5, 1.5, 2);
    const icoRight = new THREE.Mesh(icoGeo, new THREE.MeshBasicMaterial({ color: 0xFF00C8, wireframe: true }));
    icoRight.position.set(8.5, 1.5, 2);

    group.add(icoLeft, icoRight);
    group.userData.icoLeft = icoLeft;
    group.userData.icoRight = icoRight;
    return group;
  }

  _buildMezzoSorriso() {
    const group = new THREE.Group();
    group.userData.rays = [];
    for (let i = 0; i < 6; i++) {
      const ray = new THREE.Mesh(
        new THREE.ConeGeometry(2.5, 22, 16, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0xFFE600, transparent: true, opacity: 0.22,
          side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false
        })
      );
      const fromLeft = i < 3;
      ray.position.set(fromLeft ? -9 : 9, 8, -1);
      ray.rotation.z = fromLeft ? (-0.55 - i * 0.15) : (0.55 + (i - 3) * 0.15);
      ray.userData.baseRot = ray.rotation.z;
      group.add(ray);
      group.userData.rays.push(ray);
    }

    const starTex = this._createStarTexture('#FFE600');
    group.userData.stars = [];
    for (let i = 0; i < 12; i++) {
      const star = new THREE.Sprite(new THREE.SpriteMaterial({
        map: starTex, transparent: true, blending: THREE.AdditiveBlending
      }));
      const side = i % 2 === 0 ? -1 : 1;
      star.position.set(side * (6.5 + Math.random() * 4.5), (Math.random() - 0.5) * 13, 2 + Math.random() * 4);
      star.userData.phase = Math.random() * Math.PI * 2;
      group.add(star);
      group.userData.stars.push(star);
    }
    return group;
  }

  _buildCalmoNelCaos() {
    const group = new THREE.Group();
    const dome = new THREE.Mesh(
      new THREE.IcosahedronGeometry(6.8, 2),
      new THREE.MeshBasicMaterial({ color: 0x8A2BE2, wireframe: true, transparent: true, opacity: 0.45 })
    );
    group.add(dome);
    group.userData.dome = dome;

    group.userData.stasisRings = [];
    for (let i = 0; i < 4; i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(4.2, 0.12, 12, 64),
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0x9D4EDD : 0x00E5FF,
          transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending
        })
      );
      ring.userData.offset = i * 0.25;
      group.add(ring);
      group.userData.stasisRings.push(ring);
    }
    return group;
  }

  // Esplosione schegge 3D (originX = 0 in single player, -5.6 per P1, +5.6 per P2)
  triggerComboExplosion(gestureName, originX = 0) {
    if (!this.scene) return;
    const palette = gestureName === 'Siuuu' ? [0xFFE600, 0xFFFFFF, 0xFF9E00] : [0xE60012, 0xFFE600, 0x00E5FF];
    const shardGeo = new THREE.ConeGeometry(0.6, 1.6, 4);

    for (let i = 0; i < 32; i++) {
      const shard = new THREE.Mesh(shardGeo, new THREE.MeshBasicMaterial({
        color: palette[i % palette.length], transparent: true, opacity: 1.0
      }));
      shard.position.set(originX, 0, 2);

      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 0.22 + Math.random() * 0.42;

      shard.userData = {
        vx: Math.sin(phi) * Math.cos(theta) * speed,
        vy: Math.sin(phi) * Math.sin(theta) * speed,
        vz: Math.cos(phi) * speed * 0.8,
        rx: (Math.random() - 0.5) * 0.25,
        ry: (Math.random() - 0.5) * 0.25,
        life: 1.0
      };
      this.scene.add(shard);
      this.comboBurstShards.push(shard);
    }
  }

  _animateAuraGroup(g, activeGesture, elapsed) {
    if (activeGesture === 'Six-Seven (67)') {
      g.userData.sprites.forEach(s => {
        s.position.z += s.userData.speedZ;
        s.material.rotation += s.userData.rotSpeed;
        if (s.position.z > 14) {
          s.position.z = -12;
          s.position.x = (Math.random() - 0.5) * 20;
          s.position.y = (Math.random() - 0.5) * 16;
        }
      });
      g.userData.slashes.forEach((sl, idx) => {
        sl.scale.x = 0.85 + 0.25 * Math.sin(elapsed * 14 + idx);
      });
    } else if (activeGesture === 'Siuuu') {
      g.rotation.z = Math.sin(elapsed * 25) * 0.15;
      g.userData.rings.forEach(r => {
        const cycle = (elapsed * 2.4 + r.userData.phase) % 1;
        const sc = 0.3 + cycle * 2.6;
        r.scale.set(sc, sc, 1);
        r.material.opacity = 1.0 - cycle;
      });
    } else if (activeGesture === 'Mewing') {
      g.userData.crystals.forEach(c => {
        const a = c.userData.baseAngle + elapsed * 0.9;
        c.position.x = Math.cos(a) * c.userData.radius * 1.15;
        c.position.y = Math.sin(a) * c.userData.radius * 0.9;
        c.rotation.y += 0.04;
      });
      g.userData.blade.scale.x = 0.9 + 0.15 * Math.sin(elapsed * 12);
    } else if (activeGesture === 'Aura Walk') {
      g.userData.beams.forEach(b => {
        b.position.y += b.userData.speedY;
        if (b.position.y > 11) b.position.y = -11;
      });
      g.userData.runway.rotation.z += 0.05;
    } else if (activeGesture === 'Double Biceps') {
      const base = g.userData.baseScale || 1.0;
      const pulse = base * (1.0 + 0.04 * Math.sin(elapsed * 16));
      g.scale.set(pulse, pulse, pulse);
      g.userData.embers.forEach(e => {
        e.position.y += e.userData.speedY;
        e.rotation.x += 0.08;
        e.rotation.y += 0.08;
        if (e.position.y > 9) e.position.y = -9;
      });
    } else if (activeGesture === 'Floor Move / Emote') {
      g.userData.grid.rotation.z += 0.025;
      g.userData.icoLeft.rotation.x += 0.05;
      g.userData.icoLeft.rotation.y += 0.06;
      g.userData.icoRight.rotation.x -= 0.05;
      g.userData.icoRight.rotation.y -= 0.06;
    } else if (activeGesture === 'Il Mezzo Sorriso') {
      g.userData.rays.forEach((r, idx) => {
        r.rotation.z = r.userData.baseRot + Math.sin(elapsed * 3 + idx) * 0.08;
      });
      g.userData.stars.forEach(s => {
        const twinkle = 0.6 + 1.4 * Math.abs(Math.sin(elapsed * 5 + s.userData.phase));
        s.scale.set(twinkle, twinkle, 1);
      });
    } else if (activeGesture === 'Calmo nel caos') {
      g.userData.dome.rotation.y += 0.008;
      g.userData.dome.rotation.x += 0.004;
      g.userData.stasisRings.forEach(r => {
        const cycle = (elapsed * 0.7 + r.userData.offset) % 1;
        const sc = 0.2 + cycle * 2.4;
        r.scale.set(sc, sc, 1);
        r.material.opacity = (1.0 - cycle) * 0.85;
      });
    }
  }

  update(gameState, gestureP1, gestureP2 = 'RIPOSO') {
    if (!this.renderer || !this.scene || !this.camera) return;
    const elapsed = this.clock.getElapsedTime();

    const isSingle = (gameState === 'PLAY');
    const isVersus = (gameState === 'VERSUS_PLAY');

    Object.keys(this.auraGroupsSingle).forEach(key => {
      this.auraGroupsSingle[key].visible = (isSingle && key === gestureP1);
      this.auraGroupsP1[key].visible = (isVersus && key === gestureP1);
      this.auraGroupsP2[key].visible = (isVersus && key === gestureP2);
    });

    if (isSingle && this.auraGroupsSingle[gestureP1]) {
      this._animateAuraGroup(this.auraGroupsSingle[gestureP1], gestureP1, elapsed);
    }
    if (isVersus) {
      if (this.auraGroupsP1[gestureP1]) {
        this._animateAuraGroup(this.auraGroupsP1[gestureP1], gestureP1, elapsed);
      }
      if (this.auraGroupsP2[gestureP2]) {
        this._animateAuraGroup(this.auraGroupsP2[gestureP2], gestureP2, elapsed);
      }
    }

    for (let i = this.comboBurstShards.length - 1; i >= 0; i--) {
      const s = this.comboBurstShards[i];
      s.position.x += s.userData.vx;
      s.position.y += s.userData.vy;
      s.position.z += s.userData.vz;
      s.userData.vy -= 0.008;
      s.rotation.x += s.userData.rx;
      s.rotation.y += s.userData.ry;
      s.userData.life -= 0.025;
      s.material.opacity = Math.max(0, s.userData.life);

      if (s.userData.life <= 0) {
        this.scene.remove(s);
        s.material.dispose();
        this.comboBurstShards.splice(i, 1);
      }
    }

    this.renderer.render(this.scene, this.camera);
  }
}