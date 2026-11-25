/* TriageMate hero 3D — "the pile, sorted": three ranked stacks of issue cards
   (bugs / questions / duplicates) under a sweeping rank beam.
   Three.js r160 UMD via jsDelivr. Auto-starts on first load; if the CDN is
   unreachable this is a guarded no-op and the page is unchanged. Drag to spin.
   Pauses on prefers-reduced-motion, body.low-motion, or a hidden tab. */
(function () {
  var canvas = document.getElementById('hero3d');
  if (!canvas) return;

  function motionOK() {
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
      !document.body.classList.contains('low-motion');
  }

  function start() {
    if (!window.THREE) return; // CDN unreachable — leave the page as-is
    var THREE = window.THREE;
    var wrap = canvas.parentElement;
    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
    } catch (e) { return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    var scene = new THREE.Scene();
    scene.background = new THREE.Color(0xfaf7f1);
    scene.fog = new THREE.Fog(0xfaf7f1, 14, 26);
    var camera = new THREE.PerspectiveCamera(42, 2, 0.1, 100);
    camera.position.set(0, 5.2, 11.5);
    camera.lookAt(0, 1.2, 0);

    scene.add(new THREE.AmbientLight(0xffffff, 0.85));
    var sun = new THREE.DirectionalLight(0xfff2dd, 1.1);
    sun.position.set(5, 9, 6);
    scene.add(sun);

    var rig = new THREE.Group();
    scene.add(rig);

    // Desk plane
    var desk = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 10),
      new THREE.MeshStandardMaterial({ color: 0xefe7d6, roughness: 1 })
    );
    desk.rotation.x = -Math.PI / 2;
    rig.add(desk);

    // Three ranked stacks: [x, height(cards), card colour, label colour]
    var stacks = [
      { x: -3.1, n: 6, card: 0xc03527, edge: 0x8f2418, label: 'BUGS' },
      { x: 0, n: 4, card: 0xa86a12, edge: 0x7c4d0b, label: 'QUESTIONS' },
      { x: 3.1, n: 3, card: 0x1e7a46, edge: 0x145733, label: 'DUPLICATES' }
    ];
    var cardGeo = new THREE.BoxGeometry(2.3, 0.14, 1.5);
    var plinthGeo = new THREE.BoxGeometry(2.6, 0.22, 1.8);
    stacks.forEach(function (s) {
      var plinth = new THREE.Mesh(plinthGeo, new THREE.MeshStandardMaterial({ color: 0x1d1a16, roughness: 0.8 }));
      plinth.position.set(s.x, 0.11, 0);
      rig.add(plinth);
      for (var i = 0; i < s.n; i++) {
        var card = new THREE.Mesh(cardGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }));
        card.position.set(s.x + (Math.random() - 0.5) * 0.12, 0.3 + i * 0.17, (Math.random() - 0.5) * 0.1);
        card.rotation.y = (Math.random() - 0.5) * 0.14;
        rig.add(card);
        var stripe = new THREE.Mesh(
          new THREE.BoxGeometry(0.5, 0.15, 1.52),
          new THREE.MeshStandardMaterial({ color: s.card, roughness: 0.7 })
        );
        stripe.position.copy(card.position);
        stripe.position.x -= 0.85;
        stripe.rotation.y = card.rotation.y;
        rig.add(stripe);
      }
      // Rank flag on top of each stack
      var pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.03, 1.1, 8),
        new THREE.MeshStandardMaterial({ color: 0x1d1a16 })
      );
      pole.position.set(s.x + 1.0, 0.3 + s.n * 0.17 + 0.5, 0);
      rig.add(pole);
      var flag = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 0.38, 0.04),
        new THREE.MeshStandardMaterial({ color: s.card, roughness: 0.6 })
      );
      flag.position.set(s.x + 1.32, 0.3 + s.n * 0.17 + 0.85, 0);
      rig.add(flag);
    });

    // Sweeping rank beam
    var beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 11, 8),
      new THREE.MeshBasicMaterial({ color: 0xc03527, transparent: true, opacity: 0.55 })
    );
    beam.rotation.z = Math.PI / 2;
    beam.position.y = 3.4;
    rig.add(beam);

    // Drifting issue dots above the pile
    var dots = [];
    var dotGeo = new THREE.SphereGeometry(0.09, 10, 10);
    [0xc03527, 0xa86a12, 0x1e7a46, 0x1d1a16].forEach(function (c, i) {
      for (var k = 0; k < 5; k++) {
        var d = new THREE.Mesh(dotGeo, new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 }));
        d.position.set(-5 + Math.random() * 10, 3.6 + Math.random() * 1.8, -2 + Math.random() * 4);
        d.userData.phase = Math.random() * Math.PI * 2;
        d.userData.speed = 0.4 + Math.random() * 0.6;
        rig.add(d);
        dots.push(d);
      }
    });

    var targetRotY = 0, rotY = 0, dragging = false, lastX = 0, lastY = 0, tiltX = 0, targetTilt = 0;
    canvas.addEventListener('pointerdown', function (e) { dragging = true; lastX = e.clientX; lastY = e.clientY; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      targetRotY += (e.clientX - lastX) * 0.008;
      targetTilt = Math.max(-0.25, Math.min(0.35, targetTilt + (e.clientY - lastY) * 0.004));
      lastX = e.clientX; lastY = e.clientY;
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) {
      canvas.addEventListener(ev, function () { dragging = false; });
    });

    function resize() {
      var w = wrap.clientWidth, h = wrap.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    resize();
    window.addEventListener('resize', resize);

    var clock = new THREE.Clock();
    var raf = null;
    function frame() {
      raf = null;
      var t = clock.getElapsedTime();
      if (!motionOK()) { renderer.render(scene, camera); return; } // one static frame
      rotY += (targetRotY - rotY) * 0.06;
      tiltX += (targetTilt - tiltX) * 0.06;
      rig.rotation.y = rotY + Math.sin(t * 0.12) * 0.06;
      rig.rotation.x = tiltX;
      beam.position.x = Math.sin(t * 0.5) * 2.2;
      beam.material.opacity = 0.35 + Math.sin(t * 1.4) * 0.2;
      dots.forEach(function (d) {
        d.position.y += Math.sin(t * d.userData.speed + d.userData.phase) * 0.0016;
        d.rotation.y = t * 0.4;
      });
      renderer.render(scene, camera);
      if (!document.hidden) raf = requestAnimationFrame(frame);
    }
    function kick() { if (raf === null && !document.hidden) raf = requestAnimationFrame(frame); }
    document.addEventListener('visibilitychange', function () { if (!document.hidden) { clock.getDelta(); kick(); } });
    // Re-render once when the motion toggle flips (static frame under low-motion)
    document.getElementById('motion-toggle').addEventListener('click', function () {
      setTimeout(function () { if (motionOK()) { clock.getDelta(); kick(); } else { renderer.render(scene, camera); } }, 0);
    });
    kick();
    if (!motionOK()) renderer.render(scene, camera);
  }

  if (window.THREE) { start(); return; }
  var s = document.createElement('script');
  s.src = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js';
  s.onload = start;
  s.onerror = function () { /* CDN unreachable — page stays as-is */ };
  document.head.appendChild(s);
})();
