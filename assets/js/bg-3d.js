/**
 * Cenario 3D WebGL interativo (Three.js carregado de forma assincrona)
 * Cria profundidade espacial futurista atras do palco principal sem travar o LCP.
 * Respeita prefers-reduced-motion e pausa quando modais ou aba estao inativos.
 */

export async function initBackground3D(canvas) {
  if (!canvas) return { setPaused: () => {} };

  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

  let THREE;
  try {
    THREE = await import("https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js");
  } catch {
    // Se offline ou bloqueado, mantem o fallback CSS 3D silenciosamente
    return { setPaused: () => {} };
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: "high-performance"
    });
  } catch {
    return { setPaused: () => {} };
  }

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x07080c, 0.055);

  const camera = new THREE.PerspectiveCamera(
    52,
    window.innerWidth / Math.max(1, window.innerHeight),
    0.1,
    100
  );
  camera.position.set(0, 2.2, 11.5);

  // Grade espacial em perspectiva (oculta a pedido para manter fotos de fundo limpas)
  const gridMain = new THREE.GridHelper(48, 34, 0xe11d2e, 0x1e2538);
  gridMain.position.set(0, -3.1, -6);
  gridMain.visible = false;
  scene.add(gridMain);

  // Grupo orbital 3D (linhas ocultas para preservar apenas particulas de profundidade)
  const sculptureGroup = new THREE.Group();
  sculptureGroup.position.set(4.1, 0.35, -1.8);
  sculptureGroup.visible = false;
  scene.add(sculptureGroup);

  const ringOuterGeo = new THREE.TorusGeometry(2.55, 0.018, 12, 96);
  const ringOuterMat = new THREE.MeshBasicMaterial({
    color: 0xe11d2e,
    transparent: true,
    opacity: 0.55
  });
  const ringOuter = new THREE.Mesh(ringOuterGeo, ringOuterMat);
  ringOuter.rotation.x = Math.PI * 0.38;
  sculptureGroup.add(ringOuter);

  const ringInnerGeo = new THREE.TorusGeometry(1.9, 0.014, 10, 72);
  const ringInnerMat = new THREE.MeshBasicMaterial({
    color: 0xf5f4f0,
    transparent: true,
    opacity: 0.24
  });
  const ringInner = new THREE.Mesh(ringInnerGeo, ringInnerMat);
  ringInner.rotation.y = Math.PI * 0.28;
  sculptureGroup.add(ringInner);

  const coreGeo = new THREE.IcosahedronGeometry(1.15, 1);
  const coreWire = new THREE.WireframeGeometry(coreGeo);
  const coreMat = new THREE.LineBasicMaterial({
    color: 0xe11d2e,
    transparent: true,
    opacity: 0.28
  });
  const coreMesh = new THREE.LineSegments(coreWire, coreMat);
  sculptureGroup.add(coreMesh);

  // Particulas de profundidade
  const particleCount = window.innerWidth < 768 ? 140 : 240;
  const positions = new Float32Array(particleCount * 3);
  const colors = new Float32Array(particleCount * 3);
  const crimson = new THREE.Color(0xe11d2e);
  const ivory = new THREE.Color(0xc4c9d6);

  for (let i = 0; i < particleCount; i += 1) {
    const i3 = i * 3;
    positions[i3] = (Math.random() - 0.5) * 26;
    positions[i3 + 1] = (Math.random() - 0.35) * 14;
    positions[i3 + 2] = (Math.random() - 0.5) * 22 - 3;

    const c = i % 4 === 0 ? crimson : ivory;
    colors[i3] = c.r;
    colors[i3 + 1] = c.g;
    colors[i3 + 2] = c.b;
  }

  const particleGeo = new THREE.BufferGeometry();
  particleGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  particleGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

  const particleMat = new THREE.PointsMaterial({
    size: 0.065,
    vertexColors: true,
    transparent: true,
    opacity: 0.72
  });
  const particles = new THREE.Points(particleGeo, particleMat);
  scene.add(particles);

  const syncSize = () => {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();

    // Centraliza levemente o objeto 3D no mobile
    if (w < 900) {
      sculptureGroup.position.set(0.6, 0.85, -3.2);
    } else {
      sculptureGroup.position.set(4.1, 0.35, -1.8);
    }
  };

  syncSize();
  window.addEventListener("resize", syncSize, { passive: true });

  // Parallax suave seguindo o ponteiro
  const target = { x: 0, y: 0 };
  if (!reducedMotion) {
    window.addEventListener(
      "pointermove",
      (event) => {
        target.x = (event.clientX / Math.max(1, window.innerWidth) - 0.5) * 1.4;
        target.y = (event.clientY / Math.max(1, window.innerHeight) - 0.5) * -0.9;
      },
      { passive: true }
    );
  }

  canvas.classList.add("is-ready");

  if (reducedMotion) {
    renderer.render(scene, camera);
    return { setPaused: () => {} };
  }

  let paused = false;
  let rafId = 0;
  let elapsed = 0;
  let lastTs = performance.now();

  const renderFrame = (now) => {
    if (paused || document.hidden) {
      rafId = 0;
      return;
    }

    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;
    elapsed += dt;

    ringOuter.rotation.z += dt * 0.22;
    ringOuter.rotation.y += dt * 0.12;
    ringInner.rotation.x -= dt * 0.18;
    ringInner.rotation.z -= dt * 0.14;
    coreMesh.rotation.y += dt * 0.16;
    coreMesh.rotation.x += dt * 0.08;

    particles.rotation.y = elapsed * 0.025;
    gridMain.position.z = -6 + ((elapsed * 0.45) % 1.41);

    camera.position.x += (target.x - camera.position.x) * 0.04;
    camera.position.y += (2.2 + target.y - camera.position.y) * 0.04;
    camera.lookAt(0, 0, -2);

    renderer.render(scene, camera);
    rafId = window.requestAnimationFrame(renderFrame);
  };

  rafId = window.requestAnimationFrame(renderFrame);

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && !paused && !rafId) {
      lastTs = performance.now();
      rafId = window.requestAnimationFrame(renderFrame);
    }
  });

  return {
    setPaused(nextPaused) {
      paused = Boolean(nextPaused);
      if (!paused && !document.hidden && !rafId) {
        lastTs = performance.now();
        rafId = window.requestAnimationFrame(renderFrame);
      }
    }
  };
}
