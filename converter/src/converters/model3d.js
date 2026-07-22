// model3d.js — STL · OBJ · PLY · GLTF · GLB (+ STEP import) via three.js.
// Also provides a live WebGL preview of the loaded model.
const OCCT = 'https://cdn.jsdelivr.net/npm/occt-import-js@0.0.23/dist/occt-import-js.js';
const OCCT_WASM = 'https://cdn.jsdelivr.net/npm/occt-import-js@0.0.23/dist/occt-import-js.wasm';

const formats = {
  stl:  { label: 'STL',  ext: 'stl',  mime: 'model/stl' },
  obj:  { label: 'OBJ',  ext: 'obj',  mime: 'model/obj' },
  ply:  { label: 'PLY',  ext: 'ply',  mime: 'model/ply' },
  gltf: { label: 'glTF', ext: 'gltf', mime: 'model/gltf+json' },
  glb:  { label: 'GLB',  ext: 'glb',  mime: 'model/gltf-binary' },
  step: { label: 'STEP', ext: 'step', mime: 'model/step' }, // import only
};
const EXT2ID = { stl: 'stl', obj: 'obj', ply: 'ply', gltf: 'gltf', glb: 'glb', step: 'step', stp: 'step' };
const OUT = ['stl', 'obj', 'ply', 'gltf', 'glb'];

export default {
  category: 'model3d',
  icon: '🧊',
  formats,
  detect(file, ext, mime) { return EXT2ID[ext] || null; },
  targets(from) { return OUT.filter(t => t !== from); },
  async convert(file, from, to, opts = {}, onProgress, onStatus) {
    onStatus?.('Loading 3D engine…');
    onProgress?.(0.15);
    const object = await loadModel(file, from);
    onProgress?.(0.55);
    onStatus?.('Exporting…');
    const { blob, ext } = await exportModel(object, to);
    onProgress?.(1);
    const base = file.name.replace(/\.[^.]+$/, '') || 'model';
    return { blob, filename: `${base}.${ext}` };
  },
};

/* ================= loading ================= */
export async function loadModel(file, from) {
  const THREE = await import('three');
  from = from || EXT2ID[extOf(file.name)];
  let object;
  if (from === 'stl') {
    const { STLLoader } = await import('three/addons/loaders/STLLoader.js');
    const geo = new STLLoader().parse(await file.arrayBuffer());
    object = meshFrom(THREE, geo);
  } else if (from === 'ply') {
    const { PLYLoader } = await import('three/addons/loaders/PLYLoader.js');
    const geo = new PLYLoader().parse(await file.arrayBuffer());
    object = meshFrom(THREE, geo);
  } else if (from === 'obj') {
    const { OBJLoader } = await import('three/addons/loaders/OBJLoader.js');
    object = new OBJLoader().parse(await file.text());
  } else if (from === 'gltf' || from === 'glb') {
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    const loader = new GLTFLoader();
    const buf = await file.arrayBuffer();
    const gltf = await new Promise((res, rej) => loader.parse(buf, '', res, rej));
    object = gltf.scene || gltf.scenes?.[0];
  } else if (from === 'step') {
    object = await loadStep(THREE, file);
  } else {
    throw new Error('Unsupported 3D format');
  }
  normalize(THREE, object);
  return object;
}

function meshFrom(THREE, geo) {
  if (!geo.getAttribute('normal')) geo.computeVertexNormals();
  const hasColor = !!geo.getAttribute('color');
  const mat = new THREE.MeshStandardMaterial({
    color: hasColor ? 0xffffff : 0x9fb2ff, vertexColors: hasColor,
    metalness: 0.05, roughness: 0.75, flatShading: false,
  });
  return new THREE.Mesh(geo, mat);
}
function normalize(THREE, object) {
  object.traverse?.((o) => {
    if (o.isMesh) {
      if (o.geometry && !o.geometry.getAttribute('normal')) o.geometry.computeVertexNormals();
      if (!o.material) o.material = new THREE.MeshStandardMaterial({ color: 0x9fb2ff, roughness: 0.75 });
    }
  });
}

async function loadStep(THREE, file) {
  const factory = (await import(OCCT)).default;
  const occt = await factory({ locateFile: () => OCCT_WASM });
  const buf = new Uint8Array(await file.arrayBuffer());
  const result = occt.ReadStepFile(buf, null);
  if (!result || !result.success || !result.meshes?.length) throw new Error('Could not read STEP file');
  const group = new THREE.Group();
  for (const m of result.meshes) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(m.attributes.position.array, 3));
    if (m.attributes.normal) geo.setAttribute('normal', new THREE.Float32BufferAttribute(m.attributes.normal.array, 3));
    if (m.index) geo.setIndex(new THREE.Uint32BufferAttribute(m.index.array, 1));
    if (!m.attributes.normal) geo.computeVertexNormals();
    group.add(meshFrom(THREE, geo));
  }
  return group;
}

/* ================= exporting ================= */
async function exportModel(object, to) {
  if (to === 'stl') {
    const { STLExporter } = await import('three/addons/exporters/STLExporter.js');
    const data = new STLExporter().parse(object, { binary: true });
    return { blob: new Blob([data], { type: 'model/stl' }), ext: 'stl' };
  }
  if (to === 'obj') {
    const { OBJExporter } = await import('three/addons/exporters/OBJExporter.js');
    const str = new OBJExporter().parse(object);
    return { blob: new Blob([str], { type: 'model/obj' }), ext: 'obj' };
  }
  if (to === 'ply') {
    const { PLYExporter } = await import('three/addons/exporters/PLYExporter.js');
    const data = await new Promise((res) => new PLYExporter().parse(object, res, { binary: true }));
    return { blob: new Blob([data], { type: 'model/ply' }), ext: 'ply' };
  }
  if (to === 'gltf' || to === 'glb') {
    const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
    const binary = to === 'glb';
    const result = await new Promise((res, rej) =>
      new GLTFExporter().parse(object, res, rej, { binary }));
    if (binary) return { blob: new Blob([result], { type: 'model/gltf-binary' }), ext: 'glb' };
    return { blob: new Blob([JSON.stringify(result, null, 2)], { type: 'model/gltf+json' }), ext: 'gltf' };
  }
  throw new Error(`Unsupported target: ${to}`);
}

/* ================= live preview ================= */
export async function renderPreview(object, container) {
  const THREE = await import('three');
  const { OrbitControls } = await import('three/addons/controls/OrbitControls.js');

  const w = container.clientWidth || 640, h = container.clientHeight || 400;
  const scene = new THREE.Scene();
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(w, h);
  container.innerHTML = '';
  container.append(renderer.domElement);

  const camera = new THREE.PerspectiveCamera(45, w / h, 0.01, 10000);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x334455, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 1.4); key.position.set(3, 5, 4); scene.add(key);
  const fill = new THREE.DirectionalLight(0x88aaff, 0.5); fill.position.set(-4, -2, -3); scene.add(fill);

  scene.add(object);

  // frame the object
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z) || 1;
  object.position.sub(center);
  const dist = maxDim * 2.2;
  camera.position.set(dist * 0.6, dist * 0.5, dist);
  camera.near = maxDim / 100; camera.far = maxDim * 100; camera.updateProjectionMatrix();

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.autoRotate = true; controls.autoRotateSpeed = 1.6;
  controls.target.set(0, 0, 0);

  let raf, alive = true;
  const loop = () => { if (!alive) return; controls.update(); renderer.render(scene, camera); raf = requestAnimationFrame(loop); };
  loop();

  const onResize = () => {
    const nw = container.clientWidth, nh = container.clientHeight;
    if (!nw || !nh) return;
    camera.aspect = nw / nh; camera.updateProjectionMatrix(); renderer.setSize(nw, nh);
  };
  window.addEventListener('resize', onResize);

  const stats = { triangles: countTriangles(object), size: [round(size.x), round(size.y), round(size.z)] };
  const dispose = () => {
    alive = false; cancelAnimationFrame(raf);
    window.removeEventListener('resize', onResize);
    controls.dispose(); renderer.dispose();
    renderer.domElement.remove();
  };
  return { dispose, stats };
}

function countTriangles(object) {
  let n = 0;
  object.traverse?.((o) => {
    if (o.isMesh && o.geometry) {
      const g = o.geometry;
      n += g.index ? g.index.count / 3 : (g.getAttribute('position')?.count || 0) / 3;
    }
  });
  return Math.round(n);
}
const round = (n) => Math.round(n * 1000) / 1000;
function extOf(n = '') { const m = /\.([a-z0-9]+)$/i.exec(n); return m ? m[1].toLowerCase() : ''; }
