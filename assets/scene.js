/* BAROD v2 — WebGL stage (three.js r170, loaded from the jsDelivr CDN).
   One continuous world the camera travels through as you scroll:
     hero    → an obsidian "payload" that breaches open, red core inside
     recon   → orbit the breach
     certs   → a corridor of 7 monoliths, one per certification (lit by the ledger)
     labs    → a 3-ring gyroscope, one ring per HTB Pro Lab
     terminal/journey → an attack-graph constellation with a moving packet
     contact → pull up and out over the grid
   Text never lives in the canvas; it is decoration only (aria-hidden). */
(function () {
  'use strict';
  var canvas = document.getElementById('stage');
  if (!canvas) return;
  var root = document.documentElement;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';

  function supportsWebGL2() {
    try {
      var c = document.createElement('canvas');
      var gl = window.WebGL2RenderingContext && c.getContext('webgl2');
      if (!gl) return false;
      var lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
      return true;
    } catch (e) { return false; }
  }
  function fallback() { root.classList.add('no-webgl'); }
  if (!supportsWebGL2()) { fallback(); return; }

  import(THREE_URL).then(start).catch(fallback);

  function start(THREE) {
    var W = window.innerWidth, H = window.innerHeight;
    var coarse = window.matchMedia('(pointer: coarse)').matches;
    var small = Math.min(W, H) < 700 || coarse;
    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: !small, alpha: true, powerPreference: 'high-performance' });
    } catch (e) { fallback(); return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.5 : 1.75));
    renderer.setSize(W, H, false);
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    var scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x060507, 0.04);
    var camera = new THREE.PerspectiveCamera(35, W / H, 0.1, 160);

    var RED = 0xff3b30, EMBER = 0xff6a3d, COLD = 0x8fd8ff, HTB = 0x9fef00;
    var V = THREE.Vector3;

    /* ── Procedural studio environment (reflections only, never visible) ── */
    var pmrem = new THREE.PMREMGenerator(renderer);
    var envScene = new THREE.Scene();
    function strip(hex, k, w, h, x, y, z) {
      var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), side: THREE.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); envScene.add(m);
    }
    strip(RED, 7, 1.6, 14, -7, 1, 3);
    strip(0xffffff, 2.2, 9, 1.4, 0, 8, 1);
    strip(COLD, 3, 1.2, 12, 7, 0, -4);
    strip(EMBER, 2, 12, 0.6, 0, -5, 5);
    scene.environment = pmrem.fromScene(envScene, 0.03).texture;
    pmrem.dispose();

    /* ── Shared bits ── */
    function glowTexture() {
      var c = document.createElement('canvas'); c.width = c.height = 128;
      var g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.22, 'rgba(255,255,255,.5)'); gr.addColorStop(0.55, 'rgba(255,255,255,.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      var t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    }
    var GLOW = glowTexture();
    function glow(color, scale, opacity) {
      var s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: color, transparent: true, opacity: opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      s.scale.set(scale, scale, 1); return s;
    }
    var obsidian = new THREE.MeshPhysicalMaterial({ color: 0x0d0b0f, metalness: 0.85, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.12, flatShading: true, side: THREE.DoubleSide, envMapIntensity: 1.25 });

    /* ── 1 · The payload: faceted shell of shards around a red core ── */
    var core = new THREE.Group(); scene.add(core);
    var shards = [];
    (function buildShards() {
      var ico = new THREE.IcosahedronGeometry(1.25, 1).toNonIndexed();
      var p = ico.attributes.position;
      for (var f = 0; f < p.count; f += 3) {
        var a = new V().fromBufferAttribute(p, f), b = new V().fromBufferAttribute(p, f + 1), c = new V().fromBufferAttribute(p, f + 2);
        var m = a.clone().add(b).add(c).divideScalar(3), n = m.clone().normalize();
        var A = a.sub(m), B = b.sub(m), C = c.sub(m), apex = n.clone().multiplyScalar(-0.52);
        var g = new THREE.BufferGeometry().setFromPoints([A, B, C, A, apex, B, B, apex, C, C, apex, A]);
        g.computeVertexNormals();
        var mesh = new THREE.Mesh(g, obsidian);
        mesh.position.copy(m);
        mesh.userData = { base: m.clone(), dir: n, k: 0.45 + Math.random() * 1.35, axis: new V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), spin: (Math.random() - 0.5) * 2.6 };
        core.add(mesh); shards.push(mesh);
      }
      ico.dispose();
    })();
    var heart = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 3), new THREE.MeshBasicMaterial({ color: 0xff2a1f, toneMapped: false }));
    core.add(heart);
    var heartGlow = glow(RED, 3.2, 0.35); core.add(heartGlow);
    var halo = glow(RED, 11, 0.22); halo.position.set(0, 0, -2.2); scene.add(halo);
    var shell = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(2.05, 1)), new THREE.LineBasicMaterial({ color: RED, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false }));
    scene.add(shell);
    var orbit = new THREE.Mesh(new THREE.TorusGeometry(2.7, 0.006, 6, 220), new THREE.MeshBasicMaterial({ color: new THREE.Color(RED).multiplyScalar(1.6), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    orbit.rotation.set(Math.PI * 0.42, 0.25, 0); scene.add(orbit);
    var beads = [0, 2.1, 4.2].map(function (o) { var s = glow(EMBER, 0.34, 0.95); s.userData.o = o; scene.add(s); return s; });

    /* ── Ground: an additive grid with a radar pulse ── */
    var gridMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color(RED) }, uCam: { value: new V() }, uOrigin: { value: new V() }, uTime: { value: 0 } },
      vertexShader: 'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.0);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: [
        'uniform vec3 uColor;uniform vec3 uCam;uniform vec3 uOrigin;uniform float uTime;varying vec3 vW;',
        'float gl1(vec2 p,float s,float w){vec2 q=p/s;vec2 g=abs(fract(q-0.5)-0.5)/(fwidth(q)*w);return 1.0-min(min(g.x,g.y),1.0);}',
        'void main(){',
        '  float d=length(vW.xz-uCam.xz);',
        '  float g=gl1(vW.xz,1.0,1.0)*0.22+gl1(vW.xz,6.0,1.3)*0.5;',
        '  float fade=exp(-pow(d*0.055,1.7));',
        '  float r=length(vW.xz-uOrigin.xz);',
        '  float w=fract(r*0.05-uTime*0.11);',
        '  float pulse=smoothstep(0.0,0.03,w)*smoothstep(0.1,0.03,w)*exp(-r*0.04);',
        '  float a=g*(0.5+pulse*2.2)*fade;',
        '  gl_FragColor=vec4(uColor*a,a);',
        '}'].join('\n')
    });
    var ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), gridMat);
    ground.rotation.x = -Math.PI / 2; ground.position.set(0, -2.4, -30); scene.add(ground);

    /* ── 2 · Arsenal: seven monoliths, one per certification ── */
    var CERT_COLORS = ['#ff6b35', '#fb7185', '#00e5ff', '#bf5af2', '#ffd60a', '#ff2d55', '#00e5ff'];
    var monoliths = [];
    var slabGeo = new THREE.BoxGeometry(1.15, 5.2, 0.22), seamGeo = new THREE.PlaneGeometry(0.035, 5.0);
    CERT_COLORS.forEach(function (hex, i) {
      var side = i % 2 ? 1 : -1, col = new THREE.Color(hex);
      var g = new THREE.Group();
      g.position.set(side * 2.65, 0.25, -8 - i * 2.9);
      g.rotation.y = side * -0.42;
      var slab = new THREE.Mesh(slabGeo, obsidian); g.add(slab);
      var seam = new THREE.Mesh(seamGeo, new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(1.3), transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false }));
      seam.position.set(-side * 0.6, 0, 0.12); g.add(seam);
      var shaft = glow(col, 1, 0.12); shaft.scale.set(1.1, 6.4, 1); shaft.position.copy(seam.position); g.add(shaft);
      var foot = glow(col, 2.2, 0.15); foot.position.set(-side * 0.6, -2.55, 0.2); foot.scale.set(2.6, 0.7, 1); g.add(foot);
      scene.add(g);
      monoliths.push({ g: g, seam: seam, shaft: shaft, foot: foot, h: 0, y: g.position.y, color: col });
    });

    /* ── 3 · Proving grounds: three-ring gyroscope, one ring per Pro Lab ── */
    var gyro = new THREE.Group(); gyro.position.set(3.2, 1.0, -38); scene.add(gyro);
    var ringMetal = new THREE.MeshStandardMaterial({ color: 0x15130f, metalness: 1, roughness: 0.22, envMapIntensity: 1.4 });
    var rings = [3.1, 2.3, 1.55].map(function (r, i) {
      var holder = new THREE.Group();
      var band = new THREE.Mesh(new THREE.TorusGeometry(r, 0.07, 16, 220), ringMetal);
      var line = new THREE.Mesh(new THREE.TorusGeometry(r, 0.012, 6, 260), new THREE.MeshBasicMaterial({ color: new THREE.Color(HTB).multiplyScalar(1.5), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
      line.scale.setScalar(1.03);
      var bead = glow(HTB, 0.55, 1);
      holder.add(band, line, bead);
      holder.rotation.set(i * 0.9 + 0.3, i * 0.6, i * 0.35);
      gyro.add(holder);
      return { holder: holder, bead: bead, r: r, sp: [0.22, -0.3, 0.42][i] };
    });
    var flag = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), obsidian); gyro.add(flag);
    var flagGlow = glow(HTB, 4.5, 0.28); gyro.add(flagGlow);

    /* ── 4 · Attack graph constellation ── */
    var graph = new THREE.Group(); graph.position.set(0, 0.6, -56); scene.add(graph);
    var NODES = small ? 90 : 150, nodes = [], i;
    while (nodes.length < NODES) {
      var v = new V(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1);
      if (v.lengthSq() <= 1) nodes.push(v.multiplyScalar(6.8).multiply(new V(1.25, 0.6, 1)));
    }
    var nPos = new Float32Array(NODES * 3), nCol = new Float32Array(NODES * 3), cRed = new THREE.Color(RED).multiplyScalar(1.6), cCold = new THREE.Color(COLD);
    nodes.forEach(function (n, k) { nPos.set([n.x, n.y, n.z], k * 3); var cc = Math.random() < 0.12 ? cRed : cCold; nCol.set([cc.r, cc.g, cc.b], k * 3); });
    var nGeo = new THREE.BufferGeometry();
    nGeo.setAttribute('position', new THREE.BufferAttribute(nPos, 3));
    nGeo.setAttribute('color', new THREE.BufferAttribute(nCol, 3));
    graph.add(new THREE.Points(nGeo, new THREE.PointsMaterial({ size: 0.22, map: GLOW, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
    var ePos = [];
    nodes.forEach(function (n, k) {
      var near = nodes.map(function (m, j) { return { j: j, d: j === k ? 1e9 : n.distanceToSquared(m) }; }).sort(function (x, y) { return x.d - y.d; }).slice(0, 2);
      near.forEach(function (o) { var m = nodes[o.j]; ePos.push(n.x, n.y, n.z, m.x, m.y, m.z); });
    });
    var eGeo = new THREE.BufferGeometry(); eGeo.setAttribute('position', new THREE.Float32BufferAttribute(ePos, 3));
    graph.add(new THREE.LineSegments(eGeo, new THREE.LineBasicMaterial({ color: COLD, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false })));
    // an "attack path" hopping across the graph, with a packet travelling along it
    var path = [nodes[0]];
    for (i = 0; i < 7; i++) {
      var last = path[path.length - 1];
      var nxt = nodes.filter(function (n) { return path.indexOf(n) < 0; }).sort(function (x, y) { return x.distanceToSquared(last) - y.distanceToSquared(last); })[2];
      path.push(nxt);
    }
    graph.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(path), new THREE.LineBasicMaterial({ color: new THREE.Color(RED).multiplyScalar(1.4), transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false })));
    var packet = glow(RED, 0.9, 1); graph.add(packet);

    /* ── Dust ── */
    var DUST = small ? 700 : 1600, dPos = new Float32Array(DUST * 3);
    for (i = 0; i < DUST; i++) dPos.set([(Math.random() - 0.5) * 30, -2.2 + Math.random() * 10, 10 - Math.random() * 82], i * 3);
    var dGeo = new THREE.BufferGeometry(); dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
    var dust = new THREE.Points(dGeo, new THREE.PointsMaterial({ size: 0.05, map: GLOW, color: 0xffd9c9, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
    scene.add(dust);

    /* ── Lighting: red key, cold rim, a roaming practical that follows the shot ── */
    scene.add(new THREE.HemisphereLight(0x3b2a33, 0x060406, 0.5));
    var key = new THREE.SpotLight(RED, 260, 32, Math.PI / 5, 0.55, 1.4);
    key.position.set(-5.5, 6.5, 5.5); scene.add(key, key.target);
    var rim = new THREE.DirectionalLight(0xa8dcff, 2.4); rim.position.set(6, 3, -6); scene.add(rim);
    var fill = new THREE.DirectionalLight(0xffe0cc, 0.3); fill.position.set(1, 2, 8); scene.add(fill);
    var coreLight = new THREE.PointLight(RED, 0, 9, 1.6); scene.add(coreLight);
    var roam = new THREE.PointLight(RED, 0, 24, 1.5); scene.add(roam);

    /* ── Camera path: one key per [data-scene] section ── */
    var secs = Array.prototype.slice.call(document.querySelectorAll('[data-scene]'));
    var KP, KT, curveP, curveT, N;
    var SEC_COL = [RED, EMBER, RED, HTB, COLD, RED, RED].map(function (h) { return new THREE.Color(h); });
    function buildPath() {
      var aspect = W / H, portrait = aspect < 1;
      var hx = -2.35 * Math.min(1, Math.max(0, (aspect - 0.8) / 0.8));
      KP = [[0, 0.3, portrait ? 9.4 : 8.6], [6.4, 2.1, 7.6], [0, 0.9, -2.6], [-1.5, 2.6, -28.5], [-2.5, 1.6, -46], [-3.6, 2.3, -51.5], [0, 11.5, -44]];
      KT = [[hx, portrait ? -2.75 : 0.05, 0], [0.4, 0.1, -1], [0, 0.7, -16], [2.0, 0.9, -38], [0, 0.4, -56], [0.6, 0.2, -58], [0, -0.6, -58]];
      if (portrait) { KP[1] = [5.2, 2.4, 8.6]; KP[2] = [0, 0.9, -4.2]; KP[3] = [0.6, 2.8, -25]; KT[3] = [3.2, 0.9, -38]; }
      N = Math.min(secs.length, KP.length);
      curveP = new THREE.CatmullRomCurve3(KP.slice(0, N).map(function (p) { return new V(p[0], p[1], p[2]); }), false, 'centripetal');
      curveT = new THREE.CatmullRomCurve3(KT.slice(0, N).map(function (p) { return new V(p[0], p[1], p[2]); }), false, 'centripetal');
      camera.aspect = aspect;
      camera.fov = aspect >= 1 ? 35 : 35 + (1 - aspect) * 40;
      camera.updateProjectionMatrix();
    }
    buildPath();

    var anchors = [];
    function measure() {
      var vh = window.innerHeight, max = Math.max(0, document.documentElement.scrollHeight - vh), y = window.scrollY;
      anchors = secs.slice(0, N).map(function (s, k) {
        if (k === 0) return 0;
        return Math.min(Math.max(0, s.getBoundingClientRect().top + y - vh * 0.22), max);
      });
      for (var k = 1; k < anchors.length; k++) if (anchors[k] <= anchors[k - 1]) anchors[k] = anchors[k - 1] + 1;
    }
    function scrollF() {
      var y = window.scrollY;
      for (var k = anchors.length - 1; k >= 0; k--) {
        if (y >= anchors[k]) return k === anchors.length - 1 ? k : k + (y - anchors[k]) / (anchors[k + 1] - anchors[k]);
      }
      return 0;
    }
    measure();
    window.addEventListener('load', measure);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
    if ('ResizeObserver' in window) new ResizeObserver(measure).observe(document.body);

    var resizeQueued = false;
    window.addEventListener('resize', function () {
      if (resizeQueued) return; resizeQueued = true;
      requestAnimationFrame(function () {
        resizeQueued = false;
        W = window.innerWidth; H = window.innerHeight;
        renderer.setSize(W, H, false); buildPath(); measure();
        if (!running) renderOnce();
      });
    });

    var certI = -1;
    window.addEventListener('barod:cert', function (e) { certI = typeof e.detail === 'number' ? e.detail : -1; });
    var mx = 0, my = 0, tmx = 0, tmy = 0;
    if (!coarse && !reduced) window.addEventListener('pointermove', function (e) { tmx = e.clientX / W * 2 - 1; tmy = e.clientY / H * 2 - 1; }, { passive: true });

    /* ── Frame ── */
    var clock = new THREE.Clock(), fS = reduced ? scrollF() : 0, vP = new V(), vT = new V(), tmpC = new THREE.Color(), q = new THREE.Quaternion();
    function smooth(a, b, x) { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); }
    function step(dt, t) {
      fS += ((reduced ? 0 : scrollF()) - fS) * (1 - Math.exp(-dt * 3.2));
      mx += (tmx - mx) * (1 - Math.exp(-dt * 2.5)); my += (tmy - my) * (1 - Math.exp(-dt * 2.5));
      var u = N > 1 ? fS / (N - 1) : 0;
      curveP.getPoint(u, vP); curveT.getPoint(u, vT);
      vP.x += mx * 0.35; vP.y -= my * 0.2;
      camera.position.copy(vP); camera.lookAt(vT);

      // breach: the shell cracks open as the hero leaves
      var e = Math.max(0.075 + 0.03 * Math.sin(t * 0.8), smooth(0.04, 0.95, fS));
      shards.forEach(function (s) {
        var d = s.userData;
        s.position.copy(d.base).addScaledVector(d.dir, e * d.k * 0.95);
        s.quaternion.setFromAxisAngle(d.axis, e * d.spin);
      });
      core.rotation.y += dt * 0.12; core.rotation.x = Math.sin(t * 0.21) * 0.12;
      shell.rotation.y -= dt * 0.05; shell.rotation.z = Math.sin(t * 0.13) * 0.2;
      orbit.rotation.z += dt * 0.15;
      beads.forEach(function (b) {
        var a = t * 0.55 + b.userData.o;
        b.position.set(Math.cos(a) * 2.7, 0, Math.sin(a) * 2.7).applyEuler(orbit.rotation);
      });
      heart.scale.setScalar(0.85 + e * 0.35 + Math.sin(t * 2.2) * 0.03);
      heartGlow.material.opacity = 0.3 + e * 0.55;
      coreLight.intensity = 3 + e * 30;
      halo.material.opacity = 0.16 + e * 0.12;

      // monoliths respond to the certificate in focus
      var nearCerts = 1 - smooth(0.9, 1.6, Math.abs(fS - 2.2));
      monoliths.forEach(function (m, k) {
        var target = (k === certI ? 1 : 0) * Math.max(nearCerts, 0.35);
        m.h += (target - m.h) * (1 - Math.exp(-dt * 6));
        m.seam.material.opacity = 0.22 + 0.2 * nearCerts + 0.6 * m.h;
        m.shaft.material.opacity = 0.05 + 0.2 * m.h;
        m.foot.material.opacity = 0.08 + 0.3 * m.h;
        m.g.position.y = m.y + m.h * 0.22;
      });

      rings.forEach(function (r, k) {
        r.holder.rotation.x += dt * r.sp; r.holder.rotation.y += dt * r.sp * 0.6;
        var a = t * (0.6 + k * 0.25);
        r.bead.position.set(Math.cos(a) * r.r * 1.03, Math.sin(a) * r.r * 1.03, 0);
      });
      flag.rotation.y += dt * 0.5; flag.rotation.x = Math.sin(t * 0.4) * 0.3;
      graph.rotation.y += dt * 0.025;
      var pp = (t * 0.22) % 1 * (path.length - 1), pi = Math.floor(pp);
      packet.position.lerpVectors(path[pi], path[Math.min(pi + 1, path.length - 1)], pp - pi);
      dust.rotation.y = t * 0.008; dust.position.y = Math.sin(t * 0.15) * 0.25;

      // roaming practical light + grid tint follow the chapter colour
      var si = Math.min(SEC_COL.length - 2, Math.floor(fS)), sf = fS - si;
      tmpC.copy(SEC_COL[si]).lerp(SEC_COL[si + 1], smooth(0, 1, sf));
      if (certI >= 0 && nearCerts > 0.05) tmpC.lerp(monoliths[certI].color, nearCerts * 0.85);
      roam.color.copy(tmpC); roam.intensity = 38;
      roam.position.set(vT.x + 1.5, vT.y + 2.4, vT.z + 3);
      gridMat.uniforms.uColor.value.copy(tmpC).multiplyScalar(0.85);
      gridMat.uniforms.uCam.value.copy(camera.position);
      gridMat.uniforms.uOrigin.value.copy(vT);
      gridMat.uniforms.uTime.value = t;
    }

    var running = false, raf = 0, shown = false;
    function draw() {
      renderer.render(scene, camera);
      if (!shown) { shown = true; canvas.classList.add('ready'); }
    }
    function loop() {
      if (!running) return;
      var dt = Math.min(clock.getDelta(), 0.05);
      step(dt, clock.elapsedTime);
      draw();
      raf = requestAnimationFrame(loop);
    }
    function renderOnce() { step(1, 2.0); draw(); }
    function play() { if (running || reduced) return; running = true; clock.getDelta(); raf = requestAnimationFrame(loop); }
    function pause() { running = false; cancelAnimationFrame(raf); }

    if (reduced) {
      // Still, composed frame: the closed payload under its key light. No camera travel.
      fS = 0;
      renderOnce();
    } else {
      play();
      document.addEventListener('visibilitychange', function () { if (document.hidden) pause(); else play(); });
    }
    window.BAROD_SCENE = { ready: true };
  }
})();
