/* Hero 3D car turntable — three.js (barcha fayllar lokal: assets/three/) */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const PAINT = 0x9ae02a;        // kuzov rangi — yashil
const CAR_LENGTH = 4.6;        // sahnadagi mashina uzunligi (birlik)
/* element hali tahlil qilinmagan bo'lsa ham kutib turamiz (DOMContentLoaded'ni kutmasdan) */
waitForMount().then(init);

function waitForMount() {
  return new Promise((res) => {
    const found = () => document.getElementById('carStage3d');
    if (found()) return res(found());
    const mo = new MutationObserver(() => { const el = found(); if (el) { mo.disconnect(); res(el); } });
    mo.observe(document.documentElement, { childList: true, subtree: true });
    addEventListener('DOMContentLoaded', () => { const el = found(); if (el) { mo.disconnect(); res(el); } });
  });
}

function fail(reason) {
  console.warn('[car3d] 3D ishga tushmadi:', reason);
  document.querySelector('.hero-stage')?.classList.add('no3d');
}

/* canvas radial-gradient teksturasi (glow / soya uchun) */
function radialTexture(stops) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  stops.forEach(([o, col]) => g.addColorStop(o, col));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function init(mount) {
  // platforma/yoritish rangi sayt temasidan olinadi (--lime o'zgarsa, 3D ham moslashadi)
  const cssAccent = getComputedStyle(document.documentElement).getPropertyValue('--lime').trim();
  const ACCENT = new THREE.Color(cssAccent || '#c7ff3d');
  const rgba = (a) => `rgba(${Math.round(ACCENT.r * 255)},${Math.round(ACCENT.g * 255)},${Math.round(ACCENT.b * 255)},${a})`;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (e) { return fail(e); }

  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(mount.clientWidth, mount.clientHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  mount.appendChild(renderer.domElement);
  mount.closest('.hero-stage')?.classList.add('live');   // sahna tayyor — platforma darrov ko'rinadi

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, mount.clientWidth / mount.clientHeight, 0.1, 100);
  camera.position.set(-3.6, 1.3, 3.8);    // old-yon rakurs, mashina kadrni to'ldiradi

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const key = new THREE.DirectionalLight(0xffffff, 2.4);
  key.position.set(5, 8, 5);
  scene.add(key);
  const limeRim = new THREE.DirectionalLight(ACCENT, 1.3);
  limeRim.position.set(-5, 1.2, -4);
  scene.add(limeRim);
  const under = new THREE.PointLight(ACCENT, 5, 7, 2);   // pastdan lime yorug'lik
  under.position.set(0, -0.6, 0);
  scene.add(under);
  scene.add(new THREE.AmbientLight(0xffffff, 0.45));

  // lime "platforma" — mashina tagidagi yorqin ellips
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: radialTexture([[0, rgba(0.95)], [0.42, rgba(0.45)], [0.75, rgba(0.10)], [1, 'rgba(0,0,0,0)']]),
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
    })
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.012;
  glow.scale.set(CAR_LENGTH * 1.5, CAR_LENGTH * 0.85, 1);
  scene.add(glow);

  // kontakt soya
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: radialTexture([[0, 'rgba(0,0,0,0.85)'], [0.5, 'rgba(0,0,0,0.35)'], [1, 'rgba(0,0,0,0)']]),
      transparent: true, depthWrite: false, toneMapped: false
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  shadow.scale.set(CAR_LENGTH * 1.05, CAR_LENGTH * 0.52, 1);
  scene.add(shadow);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.55, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.minPolarAngle = Math.PI / 3.5;
  controls.maxPolarAngle = Math.PI / 2.1;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 1.5;
  controls.update();

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) controls.autoRotate = false;

  // model
  const draco = new DRACOLoader().setDecoderPath('./assets/three/jsm/libs/draco/gltf/');
  const loader = new GLTFLoader().setDRACOLoader(draco);
  const src = mount.dataset.model || './assets/three/models/ferrari.glb';

  loader.load(src, (gltf) => {
    const car = gltf.scene;

    // kuzov rangi — yashil metallik (model qaysi bo'lishidan qat'i nazar)
    car.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      const isBody = /^body$|^main$/i.test(o.name);
      if (/^glass$|windscreen|windshield/i.test(o.name)) {   // oynani shaffof qilamiz
        o.material = new THREE.MeshPhysicalMaterial({
          color: 0x15171a, metalness: 0.25, roughness: 0.02, transmission: 0.92,
          transparent: true, opacity: 0.55, envMapIntensity: 1.6
        });
        return;
      }
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        m.envMapIntensity = 1.35;
        const paintMat = /^body_color$|carpaint/i.test(m.name || '') && !/plastic|alumini/i.test(m.name || '');
        if (isBody || paintMat) {
          m.color = new THREE.Color(PAINT);
          m.metalness = 0.9;
          m.roughness = 0.26;
          if ('clearcoat' in m) { m.clearcoat = 1; m.clearcoatRoughness = 0.04; }
          m.needsUpdate = true;
        }
      }
    });

    // har qanday model uchun avto-o'lcham: uzunligi CAR_LENGTH, tagi y=0 da
    const box = new THREE.Box3().setFromObject(car);
    const size = new THREE.Vector3(), center = new THREE.Vector3();
    box.getSize(size); box.getCenter(center);
    const s = CAR_LENGTH / Math.max(size.x, size.z);
    car.scale.setScalar(s);
    car.position.set(-center.x * s, -box.min.y * s, -center.z * s);
    // uzunroq tomoni kameraga yonboshlab tursin
    if (size.z > size.x) car.rotation.y = Math.PI / 2;

    const pivot = new THREE.Group();   // markaz atrofida aylanishi uchun
    pivot.add(car);
    scene.add(pivot);

    controls.target.set(0, size.y * s * 0.45, 0);
    controls.update();

    mount.closest('.hero-stage')?.classList.add('ready');

    // kirish animatsiyasi
    const t0 = performance.now();
    (function intro() {
      const k = Math.min((performance.now() - t0) / 900, 1);
      const e = 1 - Math.pow(1 - k, 3);
      car.scale.setScalar(s * (0.94 + 0.06 * e));
      glow.material.opacity = e;
      if (k < 1) requestAnimationFrame(intro);
    })();
  }, undefined, (err) => fail(err));

  // ko'rinmasa render qilinmaydi
  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0.05 }).observe(mount);

  renderer.setAnimationLoop(() => {
    if (!visible) return;
    controls.update();
    renderer.render(scene, camera);
  });

  // ekran o'lchamiga qarab kadrni moslash
  const BASE_DIST = camera.position.distanceTo(controls.target);
  const onResize = () => {
    const w = mount.clientWidth, h = mount.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    const k = Math.min(Math.max(Math.sqrt(2.37 / camera.aspect), 1), 1.5);
    const dir = camera.position.clone().sub(controls.target).normalize();
    camera.position.copy(controls.target).addScaledVector(dir, BASE_DIST * k);
    controls.update();
  };
  addEventListener('resize', onResize);
  new ResizeObserver(onResize).observe(mount);

  // torting -> avto-aylanish to'xtaydi, 2.5s dan keyin qayta boshlanadi
  let resume;
  controls.addEventListener('start', () => { controls.autoRotate = false; clearTimeout(resume); });
  controls.addEventListener('end', () => { resume = setTimeout(() => { controls.autoRotate = !reduced; }, 2500); });
}
