import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { shaders } from "./shaders/index.js";
import { highlightShader } from "./highlight.js";

// ---------- Three.js セットアップ ----------
const canvas = document.getElementById("viewport");
// preserveDrawingBuffer: サムネイル生成でcanvasから読み出すため
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  stencil: true,
  preserveDrawingBuffer: true,
});
renderer.setPixelRatio(window.devicePixelRatio);

const scene = new THREE.Scene();
scene.background = new THREE.Color("#101013");

const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
camera.position.set(0, 0.6, 3.2);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.minDistance = 1.5;
controls.maxDistance = 10;

// グリッド床（プレビューの空間把握用）
const grid = new THREE.GridHelper(10, 20, 0x3a3a44, 0x26262d);
grid.position.y = -1.1;
scene.add(grid);

// ---------- 環境オブジェクト（Depth Fade / Distortion / Fullscreen用の背景） ----------
const envGroup = new THREE.Group();
{
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.MeshStandardMaterial({ color: 0x1d2027, roughness: 1 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -1.1;
  envGroup.add(ground);

  const wall = new THREE.Mesh(
    new THREE.BoxGeometry(7, 3.2, 0.3),
    new THREE.MeshStandardMaterial({ color: 0x4a4a5c, roughness: 0.9 })
  );
  wall.position.set(0, 0.5, -3.5);
  envGroup.add(wall);

  const pillars = [
    { size: [0.7, 2.4, 0.7], pos: [-1.9, -1.1 + 1.2, -1.6], color: 0x4a5a78 },
    { size: [0.6, 1.5, 0.6], pos: [1.7, -1.1 + 0.75, -2.0], color: 0x7a4a58 },
    { size: [0.9, 0.9, 0.9], pos: [2.3, -1.1 + 0.45, 0.6], color: 0x4f7a58 },
  ];
  for (const p of pillars) {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(...p.size),
      new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.8 })
    );
    box.position.set(...p.pos);
    envGroup.add(box);
  }

  const sun = new THREE.DirectionalLight(0xfff2e0, 2.8);
  sun.position.set(3, 6, 3);
  envGroup.add(sun);
  envGroup.add(new THREE.HemisphereLight(0x8090b0, 0x202028, 1.3));
}
envGroup.visible = false;
scene.add(envGroup);

// ---------- ステンシルマスク（マスク領域内だけ描画のデモ用） ----------
const maskGroup = new THREE.Group();
{
  const maskGeo = new THREE.PlaneGeometry(1.35, 1.35);
  const maskMat = new THREE.MeshBasicMaterial();
  maskMat.colorWrite = false;
  maskMat.depthWrite = false;
  maskMat.stencilWrite = true;
  maskMat.stencilRef = 1;
  maskMat.stencilFunc = THREE.AlwaysStencilFunc;
  maskMat.stencilZPass = THREE.ReplaceStencilOp;
  const maskMesh = new THREE.Mesh(maskGeo, maskMat);
  maskMesh.renderOrder = -1; // 必ずオブジェクトより先に描画
  maskGroup.add(maskMesh);

  // マスク領域がわかるように枠線を表示
  const border = new THREE.LineSegments(
    new THREE.EdgesGeometry(maskGeo),
    new THREE.LineBasicMaterial({ color: 0xd97650 })
  );
  maskGroup.add(border);
  maskGroup.position.set(0, 0, 0.8);
}
maskGroup.visible = false;
scene.add(maskGroup);

// ---------- X-Ray用: 遮蔽パネル（手前の壁） ----------
const occluderPanel = new THREE.Mesh(
  new THREE.BoxGeometry(1.3, 2.8, 0.15),
  new THREE.MeshBasicMaterial({ color: 0x454857 })
);
occluderPanel.position.set(-0.55, 0, 1.5);
occluderPanel.visible = false;
scene.add(occluderPanel);

// ---------- ポータル用の別世界シーン ----------
const portalScene = new THREE.Scene();
portalScene.background = new THREE.Color("#170a28");
portalScene.fog = new THREE.Fog(0x170a28, 4, 16);
const portalWorld = new THREE.Group();
{
  // ヴェイパーウェイブ調の異空間: 夕日・浮遊オブジェクト・マゼンタのグリッド
  const sun = new THREE.Mesh(
    new THREE.SphereGeometry(2.2, 32, 24),
    new THREE.MeshBasicMaterial({ color: 0xff6a3d, fog: false })
  );
  sun.position.set(0, 1.2, -9);
  portalWorld.add(sun);

  const palette = [0xff4dd2, 0x4dffea, 0xffc14d, 0x8a5cf5, 0x4d9fff];
  const placements = [
    { pos: [-2.2, 0.6, -3.0], size: 0.5 },
    { pos: [1.8, -0.2, -2.4], size: 0.4 },
    { pos: [0.4, 1.4, -4.2], size: 0.6 },
    { pos: [-1.2, -0.6, -1.8], size: 0.3 },
    { pos: [2.6, 1.0, -5.0], size: 0.7 },
    { pos: [-2.8, 1.8, -5.5], size: 0.5 },
    { pos: [0.9, 0.2, -1.2], size: 0.25 },
  ];
  placements.forEach((p, i) => {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(p.size, p.size, p.size),
      new THREE.MeshBasicMaterial({ color: palette[i % palette.length] })
    );
    box.position.set(...p.pos);
    box.rotation.set(i * 0.7, i * 1.3, 0);
    portalWorld.add(box);
  });

  const torus = new THREE.Mesh(
    new THREE.TorusGeometry(1.1, 0.12, 16, 64),
    new THREE.MeshBasicMaterial({ color: 0x4dffea })
  );
  torus.position.set(0, 0.4, -3.5);
  torus.rotation.x = Math.PI / 3;
  portalWorld.add(torus);

  const portalGrid = new THREE.GridHelper(24, 48, 0xcc44ff, 0x3a1a5e);
  portalGrid.position.y = -1.4;
  portalWorld.add(portalGrid);
}
portalScene.add(portalWorld);

let portalRT = null;

function ensurePortalRT() {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  if (portalRT && portalRT.width === size.x && portalRT.height === size.y) return;
  if (portalRT) portalRT.dispose();
  portalRT = new THREE.WebGLRenderTarget(size.x, size.y);
}

// ---------- シーンRT（シーンカラー / シーン深度のプリパス） ----------
let sceneRT = null;

function ensureSceneRT() {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  if (sceneRT && sceneRT.width === size.x && sceneRT.height === size.y) return;
  if (sceneRT) {
    sceneRT.depthTexture.dispose();
    sceneRT.dispose();
  }
  const depthTexture = new THREE.DepthTexture(size.x, size.y);
  sceneRT = new THREE.WebGLRenderTarget(size.x, size.y, { depthTexture });
}

// ---------- フルスクリーンエフェクト用クアッド ----------
const fsScene = new THREE.Scene();
const fsCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const fsQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
fsQuad.frustumCulled = false;
fsScene.add(fsQuad);

// ---------- プレビューメッシュ ----------
const geometries = {
  sphere: () => new THREE.SphereGeometry(1, 64, 48),
  box: () => new THREE.BoxGeometry(1.4, 1.4, 1.4),
  torusknot: () => new THREE.TorusKnotGeometry(0.7, 0.26, 200, 32),
  cylinder: () => new THREE.CylinderGeometry(0.7, 0.7, 1.6, 48),
  quad: () => new THREE.PlaneGeometry(1.8, 1.8, 48, 48), // 頂点アニメ用に分割
};

let mesh = null;
let outlineMesh = null;
let material = null;
let autoRotate = true;
let currentShader = null;
let activeFileIndex = 0;

// アウトライン用マテリアル（反転ハル: 法線方向に押し出した裏面を描画）
const outlineMaterial = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  vertexShader: /* glsl */ `
    uniform float uOutlineWidth;
    void main() {
      vec3 p = position + normal * uOutlineWidth;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 uOutlineColor;
    void main() {
      gl_FragColor = vec4(pow(uOutlineColor, vec3(1.0 / 2.2)), 1.0);
    }
  `,
  uniforms: {
    uOutlineWidth: { value: 0.03 },
    uOutlineColor: { value: new THREE.Vector3(0.05, 0.04, 0.05) },
  },
});

// X-Ray用: 実体表示（通常深度）の子メッシュ。本体マテリアルはゴースト側
const solidBaseMaterial = new THREE.MeshStandardMaterial({
  color: 0x9aa0ad,
  roughness: 0.6,
  // ゴースト（ZTest Greater）と同一ジオメトリのためZファイトを避ける
  polygonOffset: true,
  polygonOffsetFactor: 1,
  polygonOffsetUnits: 1,
});
let baseMesh = null;

// 頂点カラー（RGBA）を手続き的にベイク: R=上向き, G=ノイズ汚れ, B=正面, A=発光スポット
function bakeVertexColors(geometry) {
  const pos = geometry.attributes.position;
  const n = pos.count;
  const vcol = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.min(Math.max(y * 0.5 + 0.5, 0), 1);
    const g = Math.sin(x * 3.1 + 1.0) * Math.sin(y * 2.7 + 2.0) * Math.sin(z * 3.3) * 0.5 + 0.5;
    const b = Math.min(Math.max(z * 0.5 + 0.5, 0), 1);
    const a = Math.sin(x * 6.0) * Math.cos(y * 5.0) * Math.sin(z * 5.5) > 0.35 ? 1 : 0;
    vcol[i * 4] = r;
    vcol[i * 4 + 1] = g;
    vcol[i * 4 + 2] = b;
    vcol[i * 4 + 3] = a;
  }
  geometry.setAttribute("vcol", new THREE.BufferAttribute(vcol, 4));
}

function setGeometry(kind) {
  let geometry = geometries[kind]();
  // ワイヤーフレーム等: 非インデックス化してバリセントリック座標を付与
  if (currentShader?.preview?.barycentric) {
    const nonIndexed = geometry.toNonIndexed();
    geometry.dispose();
    geometry = nonIndexed;
    const count = geometry.attributes.position.count;
    const bary = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) bary[i * 3 + (i % 3)] = 1;
    geometry.setAttribute("barycentric", new THREE.BufferAttribute(bary, 3));
  }
  if (currentShader?.preview?.vertexColors) bakeVertexColors(geometry);
  if (mesh) {
    mesh.geometry.dispose();
    mesh.geometry = geometry;
  } else {
    mesh = new THREE.Mesh(geometry, material ?? undefined);
    outlineMesh = new THREE.Mesh(geometry, outlineMaterial);
    outlineMesh.visible = false;
    mesh.add(outlineMesh);
    baseMesh = new THREE.Mesh(geometry, solidBaseMaterial);
    baseMesh.visible = false;
    mesh.add(baseMesh);
    scene.add(mesh);
  }
  outlineMesh.geometry = geometry;
  baseMesh.geometry = geometry;
}

// ---------- ファー用シェル描画（InstancedMesh + shellIndex属性） ----------
let shellMesh = null;

function disposeShells() {
  if (!shellMesh) return;
  scene.remove(shellMesh);
  shellMesh.geometry.dispose();
  shellMesh.dispose();
  shellMesh = null;
}

function setupShells() {
  disposeShells();
  const p = currentShader?.preview;
  if (!p?.shells || !mesh) return;
  const count = p.shells;
  const geo = mesh.geometry.clone();
  const indices = new Float32Array(count);
  for (let i = 0; i < count; i++) indices[i] = i / (count - 1);
  geo.setAttribute("shellIndex", new THREE.InstancedBufferAttribute(indices, 1));
  shellMesh = new THREE.InstancedMesh(geo, material, count);
  const identity = new THREE.Matrix4();
  for (let i = 0; i < count; i++) shellMesh.setMatrixAt(i, identity);
  scene.add(shellMesh);
  mesh.visible = false; // シェルが本体（shell 0 = 地肌）を兼ねる
}

// ---------- GPU Instancing用のインスタンスフィールド ----------
// 同一マテリアルのまま個体差を出すデモ（iColor / iRandom 属性を各インスタンスに付与）
let instanceFieldMesh = null;

function disposeInstanceField() {
  if (!instanceFieldMesh) return;
  scene.remove(instanceFieldMesh);
  instanceFieldMesh.geometry.dispose();
  instanceFieldMesh = null;
}

function setupInstanceField() {
  disposeInstanceField();
  const p = currentShader?.preview;
  if (!p?.instanceField) return;

  const side = 7;
  const count = side * side;
  const geo = new THREE.SphereGeometry(0.14, 20, 14);

  // 個体ごとの色（ランダム色相）と乱数値を属性として持たせる
  const iColor = new Float32Array(count * 3);
  const iRandom = new Float32Array(count);
  const tmp = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const r = Math.random();
    iRandom[i] = r;
    tmp.setHSL(r, 0.6, 0.55);
    iColor[i * 3] = tmp.r;
    iColor[i * 3 + 1] = tmp.g;
    iColor[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute("iColor", new THREE.InstancedBufferAttribute(iColor, 3));
  geo.setAttribute("iRandom", new THREE.InstancedBufferAttribute(iRandom, 1));

  instanceFieldMesh = new THREE.InstancedMesh(geo, material, count);
  const m = new THREE.Matrix4();
  const spacing = 0.46;
  const half = (side - 1) * spacing * 0.5;
  let n = 0;
  for (let z = 0; z < side; z++) {
    for (let x = 0; x < side; x++) {
      m.makeTranslation(x * spacing - half, 0, z * spacing - half);
      instanceFieldMesh.setMatrixAt(n++, m);
    }
  }
  instanceFieldMesh.instanceMatrix.needsUpdate = true;
  scene.add(instanceFieldMesh);
  mesh.visible = false;
}

// ---------- 粒子化（Dissolve To Particles）用のパーティクル ----------
const particleMaterial = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  uniforms: {
    uDissolve: { value: 0 },
    uMode: { value: 1 },
    uSpread: { value: 1 },
    uPointSize: { value: 26 },
    uColor: { value: new THREE.Vector3(1.0, 0.6, 0.2) },
  },
  vertexShader: /* glsl */ `
    attribute float aRelease;
    attribute vec3 aDir;
    attribute float aSeed;
    uniform float uDissolve;
    uniform float uMode;
    uniform float uSpread;
    uniform float uPointSize;
    varying float vAlpha;
    void main() {
      float life = 0.5;
      float age = uDissolve - aRelease;
      if (age < 0.0 || age > life) {
        vAlpha = 0.0;
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        gl_PointSize = 0.0;
        return;
      }
      // mode 0=外側へ放散 / 1=上方向へ上昇（aSeedで散らす）
      vec3 motion = mix(aDir * 1.3, vec3(0.0, 1.8, 0.0), uMode) + aDir * 0.3;
      vec3 p = position + motion * age * uSpread;
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      vAlpha = 1.0 - age / life;
      gl_PointSize = uPointSize * (0.4 + vAlpha) * (8.0 / max(-mv.z, 0.1));
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 uColor;
    varying float vAlpha;
    void main() {
      float d = 1.0 - length(gl_PointCoord - 0.5) * 2.0;
      if (d <= 0.0) discard;
      gl_FragColor = vec4(uColor, vAlpha * d);
    }
  `,
});

let particleMesh = null;

function disposeParticles() {
  if (!particleMesh) return;
  scene.remove(particleMesh);
  particleMesh.geometry.dispose();
  particleMesh = null;
}

function setupParticles() {
  disposeParticles();
  const p = currentShader?.preview;
  if (!p?.particles || !mesh) return;

  const src = mesh.geometry.attributes.position;
  const count = Math.min(2500, src.count);
  const pos = new Float32Array(count * 3);
  const release = new Float32Array(count);
  const dir = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  const v = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const idx = Math.floor(Math.random() * src.count);
    const x = src.getX(idx);
    const y = src.getY(idx);
    const z = src.getZ(idx);
    pos[i * 3] = x;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = z;
    // 解放しきい値 = 高さ（下から上へ粒子化）
    release[i] = Math.min(Math.max(y * 0.5 + 0.5, 0), 1);
    v.set(x, y, z).normalize();
    dir[i * 3] = v.x;
    dir[i * 3 + 1] = v.y;
    dir[i * 3 + 2] = v.z;
    seed[i] = Math.random();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aRelease", new THREE.BufferAttribute(release, 1));
  geo.setAttribute("aDir", new THREE.BufferAttribute(dir, 3));
  geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
  particleMesh = new THREE.Points(geo, particleMaterial);
  particleMesh.frustumCulled = false;
  scene.add(particleMesh);
}

// ---------- シェーダー切り替え ----------
function buildUniforms(def) {
  const uniforms = {};
  for (const [key, u] of Object.entries(def.preview.uniforms)) {
    const v = u.value;
    let value = v;
    if (Array.isArray(v)) {
      value = v.length === 2 ? new THREE.Vector2(...v) : new THREE.Vector3(...v);
    }
    uniforms[key] = { value };
  }
  return uniforms;
}

function applyMaterialOptions(mat, def) {
  const opt = def.preview.material || {};
  if (opt.additive) {
    mat.blending = THREE.AdditiveBlending;
    mat.transparent = true;
    mat.depthWrite = false;
  }
  if (opt.transparent) {
    mat.transparent = true;
    mat.depthWrite = false;
  }
  if (opt.doubleSide) mat.side = THREE.DoubleSide;
  if (opt.derivatives) mat.extensions = { derivatives: true };
  if (opt.xrayGhost) {
    // 遮蔽されている部分にだけ描画（ZTest Greater相当）
    mat.transparent = true;
    mat.depthWrite = false;
    mat.depthFunc = THREE.GreaterDepth;
  }
  if (def.preview.stencilMask) {
    // マスクが書いたステンシル値と一致する領域のみ描画
    mat.stencilWrite = true;
    mat.stencilRef = 1;
    mat.stencilFunc = THREE.EqualStencilFunc;
  }
}

function selectShader(def) {
  currentShader = def;
  activeFileIndex = 0;
  const p = def.preview;
  const isFullscreen = p.mode === "fullscreen";

  const mat = new THREE.ShaderMaterial({
    vertexShader: p.vertex,
    fragmentShader: p.fragment,
    uniforms: buildUniforms(def),
  });
  applyMaterialOptions(mat, def);

  if (material) material.dispose();
  material = mat;

  // メッシュ設定
  const meshSelect = document.getElementById("mesh-select");
  meshSelect.value = p.defaultMesh ?? "sphere";
  setGeometry(meshSelect.value);
  mesh.material = material;
  mesh.position.set(0, p.meshY ?? 0, p.stencilMask ? -0.6 : 0);
  mesh.rotation.set(...(p.meshRotation ?? [0, 0, 0]));
  mesh.scale.setScalar(p.meshScale ?? 1);
  mesh.visible = !isFullscreen;

  // X-Ray: 実体メッシュと遮蔽パネル
  baseMesh.visible = !!p.solidBase && !isFullscreen;
  occluderPanel.visible = !!p.occluder;

  // ファー: シェル構築（不要なら破棄）
  setupShells();

  // GPU Instancing: インスタンスフィールド構築（不要なら破棄）
  setupInstanceField();

  // Dissolve To Particles: パーティクル構築（不要なら破棄）
  setupParticles();

  // アウトライン（Toonなど）
  outlineMesh.visible = !!p.outline && !isFullscreen;
  if (p.outline) {
    outlineMaterial.uniforms.uOutlineWidth.value = p.outline.width;
    const c = new THREE.Color(p.outline.color);
    outlineMaterial.uniforms.uOutlineColor.value.set(c.r, c.g, c.b);
  }

  fsQuad.material = material;

  // シーン構成
  envGroup.visible = !!p.environment;
  maskGroup.visible = !!p.stencilMask;

  // ビューポートコントロール
  const rotateCheck = document.getElementById("rotate-check");
  rotateCheck.checked = p.autoRotate ?? true;
  autoRotate = rotateCheck.checked;
  rotateCheck.disabled = isFullscreen;
  meshSelect.disabled = isFullscreen;

  // UI更新
  document.getElementById("shader-name").textContent = def.name;
  document.getElementById("shader-category").textContent = def.category;
  document.getElementById("shader-description").textContent = def.description;

  renderCodeTab(def);
  renderParams(def);
  renderList();
}

// ---------- パラメータパネル ----------
function renderParams(def) {
  const container = document.getElementById("params");
  container.innerHTML = "";

  if (!def.preview.params.length) {
    container.innerHTML =
      '<p style="color: var(--text-dim); font-size: 13px;">調整可能なパラメータはありません</p>';
    return;
  }

  for (const param of def.preview.params) {
    const wrap = document.createElement("div");
    wrap.className = "param";

    const label = document.createElement("label");
    label.textContent = param.label;
    wrap.appendChild(label);

    const row = document.createElement("div");
    row.className = "param-row";

    // outline: true のパラメータはアウトラインマテリアルを操作する
    const uniforms = param.outline ? outlineMaterial.uniforms : material.uniforms;

    if (param.type === "color") {
      const input = document.createElement("input");
      input.type = "color";
      input.value = param.default;
      input.addEventListener("input", () => {
        // sRGB → リニアへ変換してシェーダーに渡す（Unityのリニアワークフローと揃える）
        const c = new THREE.Color(input.value);
        uniforms[param.key].value.set(c.r, c.g, c.b);
      });
      row.appendChild(input);
      // 初期値を反映
      const c = new THREE.Color(param.default);
      uniforms[param.key].value.set(c.r, c.g, c.b);
    } else if (param.type === "range") {
      const input = document.createElement("input");
      input.type = "range";
      input.min = param.min;
      input.max = param.max;
      input.step = param.step;
      input.value = param.default;

      const value = document.createElement("span");
      value.className = "param-value";
      value.textContent = Number(param.default).toFixed(2);

      input.addEventListener("input", () => {
        uniforms[param.key].value = Number(input.value);
        value.textContent = Number(input.value).toFixed(2);
      });
      row.appendChild(input);
      row.appendChild(value);
      uniforms[param.key].value = param.default;
    }

    wrap.appendChild(row);
    container.appendChild(wrap);
  }
}

// ---------- コードタブ（複数ファイル対応） ----------
function renderCodeTab(def) {
  const filesDiv = document.getElementById("code-files");
  filesDiv.innerHTML = "";
  def.unityFiles.forEach((file, i) => {
    const tab = document.createElement("button");
    tab.className = "code-file-tab" + (i === activeFileIndex ? " active" : "");
    tab.textContent = file.fileName;
    tab.addEventListener("click", () => {
      activeFileIndex = i;
      renderCodeTab(def);
    });
    filesDiv.appendChild(tab);
  });
  document.getElementById("unity-code").innerHTML = highlightShader(
    def.unityFiles[activeFileIndex].source
  );
}

// ---------- お気に入り / フィルタ / サムネイル ----------
const thumbs = {};
const favorites = new Set(
  JSON.parse(localStorage.getItem("shaderlib-favorites") ?? "[]")
);
let filterCategory = null; // null=すべて, "__fav"=お気に入り, その他=カテゴリ名

function toggleFavorite(id) {
  if (favorites.has(id)) favorites.delete(id);
  else favorites.add(id);
  localStorage.setItem("shaderlib-favorites", JSON.stringify([...favorites]));
  renderList();
  renderGallery();
}

function visibleShaders() {
  const query = document.getElementById("search").value.trim().toLowerCase();
  return shaders.filter((def) => {
    if (filterCategory === "__fav" && !favorites.has(def.id)) return false;
    if (filterCategory && filterCategory !== "__fav" && def.category !== filterCategory)
      return false;
    if (
      query &&
      !def.name.toLowerCase().includes(query) &&
      !def.category.toLowerCase().includes(query) &&
      !def.description.toLowerCase().includes(query)
    )
      return false;
    return true;
  });
}

function renderChips() {
  const chipsEl = document.getElementById("filter-chips");
  chipsEl.innerHTML = "";
  const categories = [...new Set(shaders.map((s) => s.category))];
  const entries = [
    { key: null, label: "すべて" },
    { key: "__fav", label: "★ お気に入り" },
    ...categories.map((c) => ({ key: c, label: c })),
  ];
  for (const entry of entries) {
    const chip = document.createElement("button");
    chip.className = "chip" + (filterCategory === entry.key ? " active" : "");
    chip.textContent = entry.label;
    chip.addEventListener("click", () => {
      filterCategory = entry.key;
      renderChips();
      renderList();
      renderGallery();
    });
    chipsEl.appendChild(chip);
  }
}

function favSpan(def) {
  return `<span class="item-fav${favorites.has(def.id) ? " faved" : ""}" title="お気に入り">★</span>`;
}

// ---------- サイドバー一覧 ----------
function renderList() {
  const list = document.getElementById("shader-list");
  list.innerHTML = "";

  for (const def of visibleShaders()) {
    const item = document.createElement("div");
    item.className = "shader-item" + (currentShader?.id === def.id ? " active" : "");
    const thumb = thumbs[def.id]
      ? `<img class="item-thumb" src="${thumbs[def.id]}" alt="">`
      : `<div class="item-thumb"></div>`;
    item.innerHTML = `${thumb}<span class="item-text"><span class="item-name">${def.name}</span><span class="item-cat">${def.category}</span></span>${favSpan(def)}`;
    item.addEventListener("click", (e) => {
      if (e.target.classList.contains("item-fav")) {
        toggleFavorite(def.id);
        return;
      }
      selectShader(def);
    });
    list.appendChild(item);
  }
}

// ---------- ギャラリー（サムネイル一覧） ----------
function renderGallery() {
  const grid = document.getElementById("gallery-grid");
  grid.innerHTML = "";
  for (const def of visibleShaders()) {
    const card = document.createElement("div");
    card.className = "gallery-card" + (currentShader?.id === def.id ? " active" : "");
    const thumb = thumbs[def.id]
      ? `<img src="${thumbs[def.id]}" alt="">`
      : `<div class="thumb-placeholder"></div>`;
    card.innerHTML = `${thumb}<div class="card-row"><span class="card-name">${def.name}</span>${favSpan(def)}</div><span class="card-cat">${def.category}</span>`;
    card.addEventListener("click", (e) => {
      if (e.target.classList.contains("item-fav")) {
        toggleFavorite(def.id);
        return;
      }
      selectShader(def);
      closeGallery();
    });
    grid.appendChild(card);
  }
}

function openGallery() {
  document.getElementById("gallery").classList.remove("hidden");
  renderGallery();
}

function closeGallery() {
  document.getElementById("gallery").classList.add("hidden");
}

document.getElementById("gallery-btn").addEventListener("click", openGallery);
document.getElementById("gallery-close").addEventListener("click", closeGallery);

// ---------- サムネイル自動生成 ----------
// 起動時に全シェーダーを高速巡回し、実際のプレビュー描画から生成する
async function generateThumbnails() {
  const nextFrame = () => new Promise((r) => requestAnimationFrame(r));
  for (const def of shaders) {
    selectShader(def);
    await nextFrame();
    await nextFrame();
    const thumbCanvas = document.createElement("canvas");
    thumbCanvas.width = 192;
    thumbCanvas.height = 120;
    const ctx = thumbCanvas.getContext("2d");
    // 中央を16:10でクロップ
    const targetAR = thumbCanvas.width / thumbCanvas.height;
    let sw = canvas.width;
    let sh = canvas.height;
    let sx = 0;
    let sy = 0;
    if (sw / sh > targetAR) {
      sw = sh * targetAR;
      sx = (canvas.width - sw) / 2;
    } else {
      sh = sw / targetAR;
      sy = (canvas.height - sh) / 2;
    }
    ctx.drawImage(canvas, sx, sy, sw, sh, 0, 0, thumbCanvas.width, thumbCanvas.height);
    thumbs[def.id] = thumbCanvas.toDataURL("image/jpeg", 0.8);
  }
  selectShader(shaders[0]);
  renderList();
}

// ---------- ダウンロード ----------
document.getElementById("download-btn").addEventListener("click", async () => {
  if (!currentShader) return;
  const files = currentShader.unityFiles;
  const result =
    files.length === 1
      ? await window.shaderlib.saveShader(files[0].fileName, files[0].source)
      : await window.shaderlib.saveShaderMulti(files);
  if (result.saved) {
    showToast(`保存しました: ${result.filePath}`);
  }
});

document.getElementById("copy-btn").addEventListener("click", async () => {
  if (!currentShader) return;
  await navigator.clipboard.writeText(currentShader.unityFiles[activeFileIndex].source);
  showToast("クリップボードにコピーしました");
});

let toastTimer = null;
function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
}

// ---------- タブ ----------
for (const tab of document.querySelectorAll(".tab")) {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
    document.querySelectorAll(".tab-content").forEach((c) => c.classList.remove("active"));
    tab.classList.add("active");
    document.getElementById(`tab-${tab.dataset.tab}`).classList.add("active");
    resize();
  });
}

// ---------- ビューポート操作 ----------
document.getElementById("mesh-select").addEventListener("change", (e) => {
  setGeometry(e.target.value);
  setupShells();
  setupParticles();
});

document.getElementById("rotate-check").addEventListener("change", (e) => {
  autoRotate = e.target.checked;
});

document.getElementById("search").addEventListener("input", () => {
  renderList();
  renderGallery();
});

// ---------- リサイズ & ループ ----------
function resize() {
  const wrap = document.getElementById("viewport-wrap");
  const { clientWidth: w, clientHeight: h } = wrap;
  if (w === 0 || h === 0) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

window.addEventListener("resize", resize);
new ResizeObserver(resize).observe(document.getElementById("viewport-wrap"));

const clock = new THREE.Clock();

function updateAutoUniforms() {
  const u = material?.uniforms;
  if (!u) return;
  if (u.uTime) u.uTime.value = clock.elapsedTime;
  if (u.uResolution) {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    u.uResolution.value.set(size.x, size.y);
  }
  if (u.uCameraNear) u.uCameraNear.value = camera.near;
  if (u.uCameraFar) u.uCameraFar.value = camera.far;
}

function animate() {
  requestAnimationFrame(animate);
  const dt = clock.getDelta();
  const p = currentShader?.preview;
  const isFullscreen = p?.mode === "fullscreen";

  if (mesh && autoRotate && !isFullscreen) mesh.rotation.y += dt * 0.5;
  if (shellMesh) {
    shellMesh.position.copy(mesh.position);
    shellMesh.rotation.copy(mesh.rotation);
    shellMesh.scale.copy(mesh.scale);
  }
  if (instanceFieldMesh && autoRotate) instanceFieldMesh.rotation.y += dt * 0.3;

  // パーティクル: ループするdissolve値を本体マテリアルと共有して同期
  if (particleMesh && material.uniforms.uDissolve) {
    const loop = Math.sin(clock.elapsedTime * 0.6) * 0.5 + 0.5;
    material.uniforms.uDissolve.value = loop;
    particleMaterial.uniforms.uDissolve.value = loop;
    const u = material.uniforms;
    if (u.uMode) particleMaterial.uniforms.uMode.value = u.uMode.value;
    if (u.uSpread) particleMaterial.uniforms.uSpread.value = u.uSpread.value;
    if (u.uParticleColor)
      particleMaterial.uniforms.uColor.value.copy(u.uParticleColor.value);
  }
  controls.update();
  updateAutoUniforms();

  // シーンカラー / シーン深度が必要なシェーダーは、自身を除いた
  // シーンを先にRTへ描画する（UnityのOpaque/Depth Texture相当）
  // ポータル: 別世界シーンを同じカメラでRTに描画（Unityの第2カメラ＋RenderTexture相当）
  if (p?.portal) {
    ensurePortalRT();
    portalWorld.rotation.y += dt * 0.05;
    renderer.setRenderTarget(portalRT);
    renderer.render(portalScene, camera);
    renderer.setRenderTarget(null);
    const u = material.uniforms;
    if (u.uPortalScene) u.uPortalScene.value = portalRT.texture;
  }

  if (p && (p.needsScene || isFullscreen)) {
    ensureSceneRT();
    mesh.visible = false;
    renderer.setRenderTarget(sceneRT);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    mesh.visible = !isFullscreen;

    const u = material.uniforms;
    if (u.uSceneColor) u.uSceneColor.value = sceneRT.texture;
    if (u.uSceneDepth) u.uSceneDepth.value = sceneRT.depthTexture;
  }

  if (isFullscreen) {
    renderer.render(fsScene, fsCamera);
  } else {
    renderer.render(scene, camera);
  }
}

// ---------- 初期化 ----------
renderChips();
selectShader(shaders[0]);
resize();
animate();
const thumbnailsReady = generateThumbnails();

// ---------- デバッグ: 全シェーダーを順番に表示してキャプチャ ----------
if (new URLSearchParams(location.search).has("debugcycle")) {
  thumbnailsReady.then(() => {
    let i = 0;
    const timer = setInterval(() => {
      if (i >= shaders.length) {
        clearInterval(timer);
        // コードタブ（シンタックスハイライト）とギャラリーも確認
        selectShader(shaders.find((s) => s.id === "toon") ?? shaders[0]);
        document.querySelector('[data-tab="code"]').click();
        console.log("[cycle] codetab");
        setTimeout(() => {
          document.querySelector('[data-tab="preview"]').click();
          openGallery();
          console.log("[cycle] gallery");
          setTimeout(() => {
            closeGallery();
            console.log("[cycle] done");
          }, 1500);
        }, 1500);
        return;
      }
      selectShader(shaders[i]);
      console.log(`[cycle] ${shaders[i].id}`);
      i++;
    }, 1500);
  });
}
