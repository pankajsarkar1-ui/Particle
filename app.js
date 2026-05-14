// ---- Config ----
const PARTICLE_COUNT = 12000;
const EARTH_RADIUS = 3;
const STAR_COUNT = 2000;
const LERP_SPEED = 0.03;
const SCATTER_FORCE = 0.6;
const SCATTER_DECAY = 0.98;
const NOISE_STRENGTH = 0.08;
const NOISE_SPEED = 0.3;
const SCATTER_RADIUS = 0.6;

const EARTH_TEXTURE_URL = 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/9d/Solarsystemscope_texture_2k_earth_daymap.jpg/1024px-Solarsystemscope_texture_2k_earth_daymap.jpg';

let scene, camera, renderer, earthMesh, geometry;
let basePositions, targetPositions, velocities, scatteredFlags;
let time = 0;
let isDragging = false, prevMouse = { x: 0, y: 0 }, dragDist = 0, pointerDownTime = 0;
let camTheta = 0, camPhi = 0.3, camDist = 8;
let textureData = null, texW = 0, texH = 0;

// ---- Noise ----
function hash(x, y, z) {
  let h = x * 374761393 + y * 668265263 + z * 1274126177;
  h = (h ^ (h >> 13)) * 1274126177;
  return (h ^ (h >> 16)) / 2147483648;
}
function noise3D(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const sx = fx*fx*(3-2*fx), sy = fy*fy*(3-2*fy), sz = fz*fz*(3-2*fz);
  const a=hash(ix,iy,iz),b=hash(ix+1,iy,iz),c=hash(ix,iy+1,iz),d=hash(ix+1,iy+1,iz);
  const e=hash(ix,iy,iz+1),f=hash(ix+1,iy,iz+1),g=hash(ix,iy+1,iz+1),h2=hash(ix+1,iy+1,iz+1);
  return a*(1-sx)*(1-sy)*(1-sz)+b*sx*(1-sy)*(1-sz)+c*(1-sx)*sy*(1-sz)+d*sx*sy*(1-sz)+
         e*(1-sx)*(1-sy)*sz+f*sx*(1-sy)*sz+g*(1-sx)*sy*sz+h2*sx*sy*sz;
}

// ---- Region database ----
const REGIONS = [
  { name: 'North America', emoji: '🗽', sub: 'Continent', lat: 45, lng: -100, radius: 35,
    facts: [
      'The Grand Canyon is over 6 million years old and 446 km long.',
      'Canada has more lakes than all other countries combined.',
      'Mexico City was built on top of the ancient Aztec capital Tenochtitlan.',
    ]},
  { name: 'South America', emoji: '🌿', sub: 'Continent', lat: -15, lng: -60, radius: 30,
    facts: [
      'The Amazon Rainforest produces about 20% of the world\'s oxygen.',
      'Angel Falls in Venezuela is the world\'s highest uninterrupted waterfall at 979m.',
      'The Atacama Desert in Chile is the driest place on Earth.',
    ]},
  { name: 'Europe', emoji: '🏰', sub: 'Continent', lat: 50, lng: 15, radius: 25,
    facts: [
      'Vatican City is the smallest country in the world at just 0.44 km².',
      'Norway has the longest coastline in Europe at over 25,000 km.',
      'The Danube River flows through 10 different countries.',
    ]},
  { name: 'Africa', emoji: '🦁', sub: 'Continent', lat: 5, lng: 25, radius: 35,
    facts: [
      'Africa is home to the world\'s longest river, the Nile, at 6,650 km.',
      'The Sahara Desert is roughly the same size as the entire United States.',
      'Madagascar has wildlife that exists nowhere else on Earth — 90% is unique.',
    ]},
  { name: 'Asia', emoji: '🏯', sub: 'Continent', lat: 35, lng: 90, radius: 40,
    facts: [
      'Mount Everest grows about 4mm taller every year due to tectonic activity.',
      'Japan has over 6,800 islands and experiences about 1,500 earthquakes per year.',
      'The Great Wall of China spans over 21,000 km across northern China.',
    ]},
  { name: 'Oceania', emoji: '🐨', sub: 'Region', lat: -25, lng: 135, radius: 25,
    facts: [
      'Australia\'s Great Barrier Reef is the largest living structure on Earth.',
      'New Zealand was the last major landmass to be settled by humans around 1250 AD.',
      'Papua New Guinea has over 800 languages — the most linguistically diverse country.',
    ]},
  { name: 'Antarctica', emoji: '🧊', sub: 'Continent', lat: -80, lng: 0, radius: 20,
    facts: [
      'Antarctica contains about 70% of the planet\'s fresh water, locked in ice.',
      'The lowest temperature ever recorded was -89.2°C at Vostok Station.',
      'Antarctica is technically a desert — it receives less than 200mm of precipitation yearly.',
    ]},
  { name: 'Pacific Ocean', emoji: '🌊', sub: 'Ocean', lat: 0, lng: -160, radius: 35,
    facts: [
      'The Pacific Ocean is larger than all of Earth\'s land area combined.',
      'The Mariana Trench reaches nearly 11 km deep — deeper than Everest is tall.',
      'There are over 25,000 islands in the Pacific Ocean.',
    ]},
  { name: 'Atlantic Ocean', emoji: '⛵', sub: 'Ocean', lat: 15, lng: -35, radius: 25,
    facts: [
      'The Atlantic Ocean is getting wider by about 2.5 cm every year.',
      'The Mid-Atlantic Ridge is the longest mountain range on Earth at 65,000 km.',
      'The Bermuda Triangle covers about 1.3 million km² of ocean.',
    ]},
  { name: 'Indian Ocean', emoji: '🐋', sub: 'Ocean', lat: -15, lng: 75, radius: 25,
    facts: [
      'The Indian Ocean is the warmest ocean in the world.',
      'About 40% of the world\'s offshore oil comes from the Indian Ocean.',
      'The Indian Ocean is home to a high concentration of hydrothermal vents.',
    ]},
  { name: 'Arctic', emoji: '❄️', sub: 'Region', lat: 80, lng: 0, radius: 20,
    facts: [
      'The Arctic has 24 hours of sunlight in summer and 24 hours of darkness in winter.',
      'Polar bears are found only in the Arctic, not Antarctica.',
      'Arctic sea ice has declined by about 13% per decade since 1979.',
    ]},
];

function findRegion(lat, lng) {
  let best = null, bestDist = Infinity;
  for (const r of REGIONS) {
    const dlat = lat - r.lat;
    const dlng = Math.min(Math.abs(lng - r.lng), 360 - Math.abs(lng - r.lng));
    const dist = Math.sqrt(dlat * dlat + dlng * dlng);
    if (dist < r.radius && dist < bestDist) { bestDist = dist; best = r; }
  }
  return best || REGIONS[7];
}

// ---- Lat/Lng helpers ----
function latLngToVec3(lat, lng, r) {
  const phi = (90 - lat) * Math.PI / 180;
  const theta = (lng + 180) * Math.PI / 180;
  return new THREE.Vector3(
    -r * Math.sin(phi) * Math.cos(theta),
    r * Math.cos(phi),
    r * Math.sin(phi) * Math.sin(theta)
  );
}
function vec3ToLatLng(v) {
  const r = v.length();
  const lat = 90 - Math.acos(v.y / r) * 180 / Math.PI;
  const lng = Math.atan2(v.z, -v.x) * 180 / Math.PI - 180;
  return { lat, lng: ((lng + 540) % 360) - 180 };
}

// ---- Texture sampling ----
function sampleTexture(lat, lng) {
  if (!textureData) return [0.15, 0.3, 0.8]; // fallback ocean blue
  // Equirectangular: u = (lng+180)/360, v = (90-lat)/180
  const u = ((lng + 180) % 360) / 360;
  const v = (90 - lat) / 180;
  const px = Math.floor(u * texW) % texW;
  const py = Math.floor(v * texH) % texH;
  const idx = (py * texW + px) * 4;
  return [
    textureData[idx] / 255,
    textureData[idx + 1] / 255,
    textureData[idx + 2] / 255,
  ];
}

// ---- Load texture then init ----
function loadTexture() {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      textureData = ctx.getImageData(0, 0, img.width, img.height).data;
      texW = img.width;
      texH = img.height;
      resolve();
    };
    img.onerror = () => {
      console.warn('Texture failed to load, using fallback colors');
      resolve();
    };
    img.src = EARTH_TEXTURE_URL;
  });
}

// ---- Create Earth particles ----
function createEarth() {
  geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(PARTICLE_COUNT * 3);
  basePositions = new Float32Array(PARTICLE_COUNT * 3);
  targetPositions = new Float32Array(PARTICLE_COUNT * 3);
  velocities = new Float32Array(PARTICLE_COUNT * 3);
  scatteredFlags = new Uint8Array(PARTICLE_COUNT);
  const colors = new Float32Array(PARTICLE_COUNT * 3);
  const sizes = new Float32Array(PARTICLE_COUNT);

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    // Uniform sphere surface distribution
    const phi = Math.acos(2 * Math.random() - 1);
    const theta = Math.random() * Math.PI * 2;
    const r = EARTH_RADIUS * (0.97 + Math.random() * 0.03);

    const x = r * Math.sin(phi) * Math.cos(theta);
    const y = r * Math.cos(phi);
    const z = r * Math.sin(phi) * Math.sin(theta);

    basePositions[i*3] = x;
    basePositions[i*3+1] = y;
    basePositions[i*3+2] = z;
    positions[i*3] = x;
    positions[i*3+1] = y;
    positions[i*3+2] = z;
    targetPositions[i*3] = x;
    targetPositions[i*3+1] = y;
    targetPositions[i*3+2] = z;

    // Sample Earth texture for color
    const v = new THREE.Vector3(x, y, z);
    const ll = vec3ToLatLng(v);
    const col = sampleTexture(ll.lat, ll.lng);

    // Slightly boost saturation for visual pop
    colors[i*3] = col[0] * 1.1;
    colors[i*3+1] = col[1] * 1.1;
    colors[i*3+2] = col[2] * 1.1;
    sizes[i] = 0.12 + Math.random() * 0.14;
  }

  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

  const material = new THREE.ShaderMaterial({
    vertexShader: `
      attribute float size;
      varying vec3 vColor;
      varying float vDepth;
      void main() {
        vColor = color;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = size * (120.0 / -mv.z);
        gl_Position = projectionMatrix * mv;
        vDepth = -mv.z;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vDepth;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        if (d > 1.0) discard;
        float alpha = 1.0 - smoothstep(0.8, 1.0, d);
        float depthFade = clamp(1.0 - (vDepth - 4.0) / 12.0, 0.06, 1.0);
        alpha *= depthFade;
        gl_FragColor = vec4(vColor, alpha);
      }
    `,
    transparent: true, depthWrite: false, depthTest: true,
    vertexColors: true, blending: THREE.NormalBlending,
  });

  earthMesh = new THREE.Points(geometry, material);
  scene.add(earthMesh);
}

// ---- Stars ----
function createStars() {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(STAR_COUNT * 3);
  const sz = new Float32Array(STAR_COUNT);
  for (let i = 0; i < STAR_COUNT; i++) {
    pos[i*3] = (Math.random()-0.5)*200;
    pos[i*3+1] = (Math.random()-0.5)*200;
    pos[i*3+2] = (Math.random()-0.5)*200;
    sz[i] = 0.04 + Math.random() * 0.1;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('size', new THREE.BufferAttribute(sz, 1));
  const mat = new THREE.ShaderMaterial({
    vertexShader: `
      attribute float size;
      varying float vA;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = max(size * (60.0 / -mv.z), 1.0);
        gl_Position = projectionMatrix * mv;
        vA = clamp(1.0 - (-mv.z / 120.0), 0.15, 0.8);
      }
    `,
    fragmentShader: `
      varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        if (d > 1.0) discard;
        gl_FragColor = vec4(1.0, 1.0, 1.0, (1.0 - d) * vA);
      }
    `,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  scene.add(new THREE.Points(geo, mat));
}

// ---- Local scatter ----
function scatterAt(hitPoint) {
  const hitNorm = hitPoint.clone().normalize();
  const hitLL = vec3ToLatLng(hitPoint);
  const region = findRegion(hitLL.lat, hitLL.lng);

  const pos = geometry.attributes.position.array;
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const ix = i * 3;
    const px = basePositions[ix], py = basePositions[ix+1], pz = basePositions[ix+2];
    const pNorm = new THREE.Vector3(px, py, pz).normalize();
    const angle = Math.acos(Math.max(-1, Math.min(1, hitNorm.dot(pNorm))));

    if (angle < SCATTER_RADIUS) {
      scatteredFlags[i] = 1;
      const force = SCATTER_FORCE * (1 - angle / SCATTER_RADIUS) * (0.5 + Math.random() * 0.5);
      velocities[ix] = pNorm.x * force + (Math.random()-0.5)*0.3;
      velocities[ix+1] = pNorm.y * force + (Math.random()-0.5)*0.3;
      velocities[ix+2] = pNorm.z * force + (Math.random()-0.5)*0.3;
    }
  }

  setTimeout(() => {
    for (let i = 0; i < PARTICLE_COUNT; i++) scatteredFlags[i] = 0;
  }, 2500);

  showCard(region);
}

// ---- Info card ----
function showCard(region) {
  const card = document.getElementById('info-card');
  document.getElementById('card-emoji').textContent = region.emoji;
  document.getElementById('card-name').textContent = region.name;
  document.getElementById('card-sub').textContent = region.sub;
  document.getElementById('card-fact').textContent =
    region.facts[Math.floor(Math.random() * region.facts.length)];
  card.style.display = 'block';
  card.classList.add('visible');
}
function closeCard() {
  document.getElementById('info-card').classList.remove('visible');
  document.getElementById('info-card').style.display = 'none';
}
window.closeCard = closeCard;

// ---- Init ----
async function init() {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 500);
  camera.position.set(0, 0, camDist);

  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  document.body.prepend(renderer.domElement);

  // Load texture first, then build earth
  await loadTexture();

  createStars();
  createEarth();
  setupEvents();
  animate();
}

function setupEvents() {
  renderer.domElement.addEventListener('pointerdown', (e) => {
    isDragging = true;
    dragDist = 0;
    pointerDownTime = Date.now();
    prevMouse = { x: e.clientX, y: e.clientY };
  });

  window.addEventListener('pointermove', (e) => {
    if (!isDragging) return;
    const dx = e.clientX - prevMouse.x;
    const dy = e.clientY - prevMouse.y;
    dragDist += Math.abs(dx) + Math.abs(dy);
    camTheta -= dx * 0.005;
    camPhi = Math.max(-1.3, Math.min(1.3, camPhi + dy * 0.005));
    prevMouse = { x: e.clientX, y: e.clientY };
  });

  window.addEventListener('pointerup', (e) => {
    const elapsed = Date.now() - pointerDownTime;
    const wasDrag = dragDist > 5 || elapsed > 300;
    isDragging = false;

    if (!wasDrag) {
      // This was a tap/click — do raycast
      const rect = renderer.domElement.getBoundingClientRect();
      const mx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const my = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(new THREE.Vector2(mx, my), camera);

      const origin = raycaster.ray.origin;
      const dir = raycaster.ray.direction;
      const oc = origin.clone();
      const a = dir.dot(dir);
      const b = 2.0 * oc.dot(dir);
      const c = oc.dot(oc) - EARTH_RADIUS * EARTH_RADIUS;
      const disc = b * b - 4 * a * c;
      if (disc >= 0) {
        const t = (-b - Math.sqrt(disc)) / (2 * a);
        if (t > 0) {
          const hit = origin.clone().addScaledVector(dir, t);
          scatterAt(hit);
        }
      }
    }
  });

  renderer.domElement.addEventListener('wheel', (e) => {
    camDist = Math.max(4.5, Math.min(20, camDist + e.deltaY * 0.01));
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });
}

function animate() {
  requestAnimationFrame(animate);
  time += 0.016;

  if (!isDragging) camTheta += 0.001;

  const cx = camDist * Math.sin(camTheta) * Math.cos(camPhi);
  const cy = camDist * Math.sin(camPhi);
  const cz = camDist * Math.cos(camTheta) * Math.cos(camPhi);
  camera.position.set(cx, cy, cz);
  camera.lookAt(0, 0, 0);

  const pos = geometry.attributes.position.array;

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const ix = i * 3;
    if (!scatteredFlags[i]) {
      const bx = basePositions[ix], by = basePositions[ix+1], bz = basePositions[ix+2];
      const dist = Math.sqrt(bx*bx + by*by + bz*bz) || 1;
      const nx = bx/dist, ny = by/dist, nz = bz/dist;
      const n = noise3D(bx*1.5 + time*NOISE_SPEED, by*1.5 + time*NOISE_SPEED*0.7, bz*1.5)*2-1;
      targetPositions[ix] = bx + nx * n * NOISE_STRENGTH;
      targetPositions[ix+1] = by + ny * n * NOISE_STRENGTH;
      targetPositions[ix+2] = bz + nz * n * NOISE_STRENGTH;
    }
  }

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const ix = i * 3;
    if (scatteredFlags[i]) {
      pos[ix] += velocities[ix];
      pos[ix+1] += velocities[ix+1];
      pos[ix+2] += velocities[ix+2];
      velocities[ix] *= SCATTER_DECAY;
      velocities[ix+1] *= SCATTER_DECAY;
      velocities[ix+2] *= SCATTER_DECAY;
    } else {
      pos[ix] += (targetPositions[ix] - pos[ix]) * LERP_SPEED;
      pos[ix+1] += (targetPositions[ix+1] - pos[ix+1]) * LERP_SPEED;
      pos[ix+2] += (targetPositions[ix+2] - pos[ix+2]) * LERP_SPEED;
    }
  }

  geometry.attributes.position.needsUpdate = true;
  renderer.render(scene, camera);
}

init();
