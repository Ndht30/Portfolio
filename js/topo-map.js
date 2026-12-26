// Carte topographique 3D de la page d'accueil (reprise de designs/topo/topo-map.js).
// La page garde la main sur le contenu : elle dit seulement à la carte
// où regarder (vue d'ensemble ↔ tracé, et à quel endroit du tracé).
// Ajout : une étape peut porter un sous-titre (s.sub) à la place de « km … ».
import * as THREE from 'three';

/* ---------- relief procédural ---------- */
const SIZE = 220, WATER = 4.2;
function hash(i, j){
  let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  n ^= n >>> 16;
  return (n >>> 0) / 4294967295;
}
function vnoise(x, y){
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf*xf*(3-2*xf), v = yf*yf*(3-2*yf);
  const a = hash(xi,yi), b = hash(xi+1,yi), c = hash(xi,yi+1), d = hash(xi+1,yi+1);
  return a + (b-a)*u + (c-a)*v + (a-b-c+d)*u*v;
}
function fbm(x, y, oct = 5){
  let s = 0, a = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++){ s += a * vnoise(x*f, y*f); n += a; a *= 0.5; f *= 2.03; }
  return s / n;
}
export function height(x, z){
  const base = fbm(x*0.0105 + 3.1, z*0.0105 - 1.7);
  const ridge = 1 - Math.abs(fbm(x*0.02 + 9.3, z*0.02 + 4.4, 3)*2 - 1);
  const valley = Math.exp(-Math.pow((z + 0.35*x - 8 + 10*Math.sin(x*0.03)) / 16, 2));
  return Math.max(0.5, 1.35 * (46 * Math.pow(base, 1.75) + 7*ridge*base - 9*valley));
}

/* ---------- défilement → vue ---------- */
// p ∈ [0, sections-1] : position de lecture, la section 0 étant l'ouverture.
export function scrollProgress(sections){
  const mid = innerHeight * 0.5; let p = 0;
  sections.forEach((s, i) => {
    const r = s.getBoundingClientRect();
    if (r.top <= mid) p = i + Math.min(1, (mid - r.top) / Math.max(1, r.height)) - .5;
  });
  return Math.min(sections.length - 1, Math.max(0, p));
}
// Ouverture = vue d'ensemble, puis chaque section = une étape du tracé.
export function progressToView(p, stops){
  if (p < 1) return { mix: p, t: 0 };
  const i = Math.min(stops.length - 2, Math.floor(p - 1));
  const f = Math.min(1, p - 1 - i);
  const e = f < .5 ? 2*f*f : 1 - Math.pow(-2*f + 2, 2) / 2;
  return { mix: 1, t: stops[i].t + (stops[i+1].t - stops[i].t) * e };
}

export function createTopoMap(canvas, opts = {}){
  const {
    stops = [],
    signLayer = null,        // calque HTML posé sur le canvas, pour les panneaux
    profileSvg = null,       // <svg> du profil altimétrique
    side = () => 0,          // décalage latéral du regard en suivant le tracé
    overviewShift = () => 0, // décalage horizontal de la vue d'ensemble
    signBottom = 120,        // marge basse sous laquelle on cache les panneaux
    drift = false,           // lente rotation de la vue d'ensemble
    totalKm = 28,
    onUpdate = null,
  } = opts;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const host = canvas.parentElement;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  } catch (e) {
    host.classList.add('no-webgl');
    return null;
  }
  const small = Math.min(innerWidth, screen.width || innerWidth) < 820;
  renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.5 : 2));
  renderer.setClearColor(0xf2eee0);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 900);

  /* terrain */
  const SEG = small ? 150 : 240;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI/2);
  const P = geo.attributes.position, forest = new Float32Array(P.count);
  for (let i = 0; i < P.count; i++){
    const x = P.getX(i), z = P.getZ(i);
    P.setY(i, height(x, z));
    forest[i] = fbm(x*0.028 + 20, z*0.028 - 7, 4);
  }
  geo.setAttribute('forest', new THREE.BufferAttribute(forest, 1));
  geo.computeVertexNormals();
  const fogNear = { value: 120 }, fogFar = { value: 320 };
  scene.add(new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: { fogNear, fogFar, water: { value: WATER } },
    vertexShader: `
      attribute float forest;
      varying float vH; varying float vF; varying vec3 vN; varying vec3 vW; varying float vD;
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz; vH = position.y; vF = forest; vN = normal;
        vec4 mv = viewMatrix * w; vD = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float fogNear, fogFar, water;
      varying float vH; varying float vF; varying vec3 vN; varying vec3 vW; varying float vD;
      float iso(float v, float w){ float d = abs(fract(v - 0.5) - 0.5) / max(fwidth(v), 1e-4); return 1.0 - smoothstep(w*0.5, w*0.5 + 1.0, d); }
      void main(){
        vec3 paper = vec3(0.949, 0.933, 0.878), forest = vec3(0.804, 0.863, 0.698);
        vec3 brown = vec3(0.659, 0.376, 0.173), blue = vec3(0.357, 0.561, 0.725), waterC = vec3(0.725, 0.835, 0.902);
        vec3 col = paper;
        float isWater = 1.0 - smoothstep(water - 0.05, water + 0.05, vH);
        float f = smoothstep(0.53, 0.56, vF) * (1.0 - smoothstep(26.0, 30.0, vH));
        col = mix(col, forest, f);
        vec2 cell = fract(vW.xz / 3.0) - 0.5;
        col = mix(col, vec3(0.62,0.73,0.5), f * (1.0 - smoothstep(0.12, 0.16, length(cell))) * 0.6);
        float shade = dot(normalize(vN), normalize(vec3(-0.55, 0.75, -0.4)));
        col *= 0.82 + 0.24 * shade;
        col = mix(col, brown, max(iso(vH / 2.0, 0.9) * 0.55, iso(vH / 10.0, 2.0)) * (1.0 - isWater));
        col = mix(col, waterC, isWater);
        col = mix(col, blue, (1.0 - smoothstep(0.0, 0.25, abs(vH - water))) * 0.9);
        col = mix(col, blue, max(iso(vW.x / 27.5, 0.8), iso(vW.z / 27.5, 0.8)) * 0.35);
        col = mix(col, paper, smoothstep(fogNear, fogFar, vD));
        gl_FragColor = vec4(col, 1.0);
      }`
  })));
  // socle du bloc-relief
  {
    const sideMat = new THREE.MeshBasicMaterial({ color: 0xd9cfb4, side: THREE.DoubleSide });
    const lineMat = new THREE.LineBasicMaterial({ color: 0x1d1d1b });
    const h = SIZE/2, N = 120;
    for (const [ax, sgn] of [['x',1],['x',-1],['z',1],['z',-1]]){
      const top = [], verts = [], idx = [];
      for (let i = 0; i <= N; i++){
        const t = -h + SIZE*i/N, x = ax === 'x' ? sgn*h : t, z = ax === 'x' ? t : sgn*h, y = height(x, z);
        top.push(new THREE.Vector3(x, y, z)); verts.push(x, y, z, x, -8, z);
        if (i < N){ const a = i*2; idx.push(a, a+1, a+2, a+1, a+3, a+2); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3)); g.setIndex(idx);
      scene.add(new THREE.Mesh(g, sideMat), new THREE.Line(new THREE.BufferGeometry().setFromPoints(top), lineMat));
    }
  }

  /* tracé balisé */
  const ctrl = [[-82,62],[-58,48],[-52,22],[-30,6],[-8,18],[14,4],[22,-20],[44,-30],[58,-12],[78,-40],[70,-72]];
  const rough = new THREE.CatmullRomCurve3(ctrl.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  const trail = new THREE.CatmullRomCurve3(rough.getSpacedPoints(900).map(p => new THREE.Vector3(p.x, Math.max(height(p.x, p.z), WATER) + 0.45, p.z)));
  const progressU = { value: 0 };
  scene.add(new THREE.Mesh(new THREE.TubeGeometry(trail, small ? 800 : 1400, 0.42, 6), new THREE.ShaderMaterial({
    uniforms: { progress: progressU, fogNear, fogFar },
    vertexShader: `varying float vU; varying float vD; void main(){ vU = uv.x; vec4 mv = modelViewMatrix * vec4(position,1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `
      uniform float progress, fogNear, fogFar; varying float vU; varying float vD;
      void main(){
        vec3 red = vec3(0.784, 0.141, 0.169);
        vec3 col = vU < progress ? red : mix(red, vec3(1.0), step(0.5, fract(vU * 140.0)));
        col = mix(col, vec3(0.949,0.933,0.878), smoothstep(fogNear, fogFar, vD) * 0.8);
        gl_FragColor = vec4(col, 1.0);
      }`
  })));

  /* « vous êtes ici » */
  const me = new THREE.Group();
  const pin = new THREE.Mesh(new THREE.SphereGeometry(1.3, 20, 14), new THREE.MeshBasicMaterial({ color: 0xc8242b }));
  pin.position.y = 5;
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.6, 2.2, 32), new THREE.MeshBasicMaterial({ color: 0xc8242b, side: THREE.DoubleSide, transparent: true }));
  ring.rotation.x = -Math.PI/2; ring.position.y = 0.2;
  me.add(pin, ring, new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 5, 0)]), new THREE.LineBasicMaterial({ color: 0x1d1d1b })));
  scene.add(me);

  /* étapes : losanges 3D + panneaux HTML */
  const markerMat = new THREE.MeshBasicMaterial({ color: 0xf4c51c }), edgeMat = new THREE.LineBasicMaterial({ color: 0x1d1d1b });
  const diamond = new THREE.OctahedronGeometry(1.1), diamondEdges = new THREE.EdgesGeometry(diamond);
  stops.forEach(s => {
    s.pos = trail.getPointAt(s.t);
    s.mesh = new THREE.Mesh(diamond, markerMat);
    s.mesh.position.copy(s.pos).add(new THREE.Vector3(0, 1.4, 0));
    s.mesh.add(new THREE.LineSegments(diamondEdges, edgeMat));
    scene.add(s.mesh);
    if (signLayer){
      s.el = document.createElement('div');
      s.el.className = 'sign';
      s.el.innerHTML = `<div class="plate">${s.label}<small>${s.sub ?? 'km ' + s.km}</small></div><div class="pole"></div>`;
      signLayer.appendChild(s.el);
    }
  });
  if (signLayer) signLayer.setAttribute('aria-hidden', 'true');

  /* profil altimétrique */
  let doneRect = null, cursor = null;
  const PW = 1000, PH = 100;
  if (profileSvg){
    const samples = 240, hs = [];
    for (let i = 0; i <= samples; i++) hs.push(trail.getPointAt(i / samples).y);
    const lo = Math.min(...hs) - 2, hi = Math.max(...hs) + 4;
    const d = `M0 ${PH} ` + hs.map((h, i) => `L${(i / samples * PW).toFixed(1)} ${(PH - 8 - (h - lo) / (hi - lo) * (PH - 22)).toFixed(1)}`).join(' ') + ` L${PW} ${PH} Z`;
    const id = 'p' + Math.random().toString(36).slice(2, 7);
    profileSvg.setAttribute('viewBox', `0 0 ${PW} ${PH}`);
    profileSvg.setAttribute('preserveAspectRatio', 'none');
    profileSvg.innerHTML = `
      <defs><pattern id="${id}h" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#a8602c" stroke-width="1" opacity=".45"/></pattern>
      <clipPath id="${id}c"><rect x="0" y="0" width="0" height="${PH}"/></clipPath></defs>
      <path d="${d}" fill="url(#${id}h)" stroke="#1d1d1b" stroke-width="1.5" vector-effect="non-scaling-stroke"/>
      <path d="${d}" fill="#c8242b" opacity=".85" clip-path="url(#${id}c)"/>
      ${stops.map(s => `<line x1="${s.t*PW}" x2="${s.t*PW}" y1="0" y2="${PH}" stroke="#1d1d1b" stroke-width="1" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>`).join('')}
      <line class="cur" x1="0" x2="0" y1="0" y2="${PH}" stroke="#1d1d1b" stroke-width="2.5" vector-effect="non-scaling-stroke"/>`;
    doneRect = profileSvg.querySelector('clipPath rect'); cursor = profileSvg.querySelector('.cur');
  }

  /* caméra */
  const view = { mix: 0, t: 0 };
  let tCur = 0, mixCur = 0, paused = false, visible = true, clock = 0, last = performance.now();
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), tp = new THREE.Vector3(), tl = new THREE.Vector3();
  let first = true;

  function overview(w, h){
    const aspect = w / h, s = overviewShift(w, h), far = aspect < 1 ? 1.45 : aspect < 1.4 ? 1.15 : 1;
    const look = new THREE.Vector3(8 + s, 0, -6);
    let off = new THREE.Vector3(-40, 172, 192).multiplyScalar(far);
    if (drift && !reduce) off.applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.sin(clock * 0.06) * 0.35);
    return { pos: look.clone().add(off), look };
  }
  function trailCam(t, w, h){
    const p = trail.getPointAt(t);
    const dir = trail.getPointAt(Math.min(1, t + 0.05)).sub(trail.getPointAt(Math.max(0, t - 0.05))).setY(0).normalize();
    const lat = new THREE.Vector3(-dir.z, 0, dir.x), s = side(w, h), far = w / h < 1 ? 1.25 : 1;
    const pos = p.clone().addScaledVector(dir, -62 * far).addScaledVector(lat, -s * 0.85);
    pos.y = Math.max(p.y + 52 * far, height(pos.x, pos.z) + 20);
    const look = p.clone().addScaledVector(dir, 14).addScaledVector(lat, s);
    return { pos, look };
  }

  function resize(){
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas); resize();
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(canvas);

  const ease = t => t < .5 ? 2*t*t : 1 - Math.pow(-2*t + 2, 2) / 2;
  function frame(now){
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (paused || !visible) return;
    clock += dt;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const k = reduce || first ? 1 : 1 - Math.pow(0.002, dt);
    tCur += (view.t - tCur) * (reduce || first ? 1 : Math.min(1, dt * 4));
    mixCur += (view.mix - mixCur) * (reduce || first ? 1 : Math.min(1, dt * 5));
    first = false;
    const o = overview(w, h), m = ease(Math.min(1, Math.max(0, mixCur)));
    if (m > 0.001){ const c = trailCam(tCur, w, h); tp.lerpVectors(o.pos, c.pos, m); tl.lerpVectors(o.look, c.look, m); }
    else { tp.copy(o.pos); tl.copy(o.look); }
    camPos.lerp(tp, k); camLook.lerp(tl, k);
    if (k === 1){ camPos.copy(tp); camLook.copy(tl); }
    camera.position.copy(camPos); camera.lookAt(camLook);

    progressU.value = tCur;
    const here = trail.getPointAt(tCur);
    me.position.copy(here);
    const pulse = reduce ? 0 : (clock * 0.8) % 1;
    ring.scale.setScalar(1 + pulse * 1.8); ring.material.opacity = 1 - pulse;
    if (doneRect){ doneRect.setAttribute('width', tCur * PW); cursor.setAttribute('x1', tCur * PW); cursor.setAttribute('x2', tCur * PW); }
    onUpdate && onUpdate({ t: tCur, km: tCur * totalKm, alt: Math.round(120 + here.y * 18) });

    renderer.render(scene, camera);

    let active = -1, best = 1;
    if (mixCur > 0.5) stops.forEach((s, i) => { const d = Math.abs(s.t - tCur); if (d < best && d < 0.06){ best = d; active = i; } });
    stops.forEach((s, i) => {
      if (!reduce) s.mesh.rotation.y = clock * 0.8;
      if (!s.el) return;
      const v = s.pos.clone().add(new THREE.Vector3(0, 3, 0)).project(camera);
      const x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h;
      const vis = v.z < 1 && x > 20 && x < w - 40 && y > 40 && y < h - signBottom;
      s.el.style.opacity = vis ? 1 : 0;
      s.el.style.transform = `translate(${x - 1.5}px, ${y - s.el.offsetHeight}px)`;
      s.el.classList.toggle('on', i === active);
    });
  }
  requestAnimationFrame(frame);

  return {
    set(v){ if (v.mix != null) view.mix = v.mix; if (v.t != null) view.t = v.t; },
    pause(b){ paused = !!b; if (!b) last = performance.now(); },
    trail, stops,
  };
}
