// Carte topographique 3D de la page d'accueil (reprise de designs/topo/topo-map.js).
// La page garde la main sur le contenu : elle dit seulement à la carte
// où regarder (vue d'ensemble ↔ tracé, et à quel endroit du tracé).
// Ajout : une étape peut porter un sous-titre (s.sub) à la place de « km … ».
import * as THREE from 'three';

/* ---------- relief procédural ---------- */
const SIZE = 220, WATER = 4.2, SUMMIT = [-14, -24];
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
  let h = 1.35 * (46 * Math.pow(base, 1.75) + 7*ridge*base - 9*valley);
  // Montagnes : plus hautes, et creusées de crêtes et de ravins. La plaine ne change pas.
  const m = Math.min(1, Math.max(0, (h - 20) / 24));
  h += 0.2 * Math.max(0, h - 12);
  const crest = 1 - Math.abs(fbm(x*0.042 + 1.7, z*0.042 + 8.2, 3)*2 - 1);
  // Le sommet de l'arrivée : un pic à trois arêtes, qui domine tout le relief.
  const dx = x - SUMMIT[0], dz = z - SUMMIT[1];
  h += m * 26 * (crest*crest - 0.68) * (1 - Math.exp(-(dx*dx + dz*dz) / 500));   // sans ravin au sommet même
  const r = Math.hypot(dx, dz) * (0.72 + 0.26 * Math.cos(3 * Math.atan2(dz, dx) + 1.2) + 0.56 * fbm(x*0.09, z*0.09, 3));
  h += 23 * Math.exp(-Math.pow(r / 14, 1.25));
  return Math.max(0.5, h);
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
    totalKm = 28,
    onUpdate = null,
  } = opts;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const host = canvas.parentElement;
  let dirty = true;   // vrai = il faut redessiner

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
  const dpr = { value: renderer.getPixelRatio() }, pxUp = { value: 0.004 };
  scene.add(new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: { fogNear, fogFar, water: { value: WATER }, dpr },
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
      uniform float fogNear, fogFar, water, dpr;
      varying float vH; varying float vF; varying vec3 vN; varying vec3 vW; varying float vD;
      // ligne d'épaisseur constante à l'écran (w en pixels CSS), quelle que soit la distance
      float iso(float v, float w){
        float d = abs(fract(v - 0.5) - 0.5) / max(fwidth(v), 1e-4);
        return 1.0 - smoothstep(w*dpr*0.5 - 0.5, w*dpr*0.5 + 0.5, d);
      }
      // 1 = lignes bien séparées, 0 = trop serrées (on les efface avant qu'elles fassent du moiré)
      float room(float v){ return 1.0 - smoothstep(0.16, 0.34, fwidth(v) * dpr); }
      void main(){
        vec3 paper = vec3(0.949, 0.933, 0.878), forest = vec3(0.804, 0.863, 0.698);
        vec3 brown = vec3(0.52, 0.26, 0.09), blue = vec3(0.357, 0.561, 0.725), waterC = vec3(0.725, 0.835, 0.902);
        vec3 col = paper;
        float isWater = 1.0 - smoothstep(water - 0.05, water + 0.05, vH);
        float f = smoothstep(0.53, 0.56, vF) * (1.0 - smoothstep(29.0, 34.0, vH));
        col = mix(col, forest, f);
        vec2 cell = fract(vW.xz / 3.0) - 0.5;
        col = mix(col, vec3(0.62,0.73,0.5), f * (1.0 - smoothstep(0.12, 0.16, length(cell))) * 0.6);
        float shade = dot(normalize(vN), normalize(vec3(-0.55, 0.75, -0.4)));
        // estompage : versants à l'ombre bruns, versants au soleil clairs
        col = mix(col, vec3(0.47, 0.36, 0.27), smoothstep(0.62, -0.25, shade) * 0.62);
        col = mix(col, vec3(1.0, 0.99, 0.95), smoothstep(0.75, 1.0, shade) * 0.45);
        float minor = vH / 2.5, major = vH / 12.5;
        col = mix(col, brown, max(iso(minor, 0.9) * 0.62 * room(minor), iso(major, 2.1) * 0.95) * (1.0 - isWater));
        col = mix(col, waterC, isWater);
        col = mix(col, blue, (1.0 - smoothstep(0.0, 0.25, abs(vH - water))) * 0.9);
        col = mix(col, blue, max(iso(vW.x / 27.5, 0.8), iso(vW.z / 27.5, 0.8)) * 0.35);
        col = mix(col, paper, smoothstep(fogNear, fogFar, vD));
        gl_FragColor = vec4(col, 1.0);
      }`
  })));
  // Trait des crêtes : le même relief, à l'encre, décalé d'un peu plus d'un pixel vers le haut
  // et repoussé en profondeur. Il ne dépasse que là où une montagne se détache du fond.
  scene.add(new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: { pxUp },
    vertexShader: `
      uniform float pxUp;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vec4 c = projectionMatrix * mv, back = projectionMatrix * (mv - vec4(0.0, 0.0, 5.0, 0.0));
        gl_Position = vec4(c.x, c.y + pxUp * c.w, back.z / back.w * c.w, c.w);
      }`,
    fragmentShader: `void main(){ gl_FragColor = vec4(0.24, 0.15, 0.09, 1.0); }`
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
  // Le tracé reste sur la terre ferme et finit au point culminant (SUMMIT).
  const ctrl = [[50,96],[36,84],[16,84],[-4,72],[-6,54],[6,44],[19,40],[26,31],[19,21],[10,12],[5,0],[-1,-12],SUMMIT];
  const rough = new THREE.CatmullRomCurve3(ctrl.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  const trail = new THREE.CatmullRomCurve3(rough.getSpacedPoints(900).map(p => new THREE.Vector3(p.x, Math.max(height(p.x, p.z), WATER) + 0.45, p.z)));
  trail.arcLengthDivisions = 3000;   // avance régulière le long du tracé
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
      s.el.innerHTML = `<div class="plate"><span class="long">${s.label}</span><span class="short">${s.short ?? s.label}</span><small>${s.sub ?? 'km ' + s.km}</small></div><div class="pole"></div>`;
      signLayer.appendChild(s.el);
    }
  });
  if (signLayer) signLayer.setAttribute('aria-hidden', 'true');
  // Trois tailles de panneau : complet, sans sous-titre, nom court. On garde la plus grande qui tient.
  const SIZES = ['', 'nosub', 'nosub mini'];
  function measure(){
    stops.forEach(s => {
      if (!s.el) return;
      s.widths = SIZES.map(c => { s.el.className = 'sign ' + c; return s.el.offsetWidth; });
      s.el.className = 'sign'; s.h = s.el.offsetHeight; s.plateH = s.el.firstChild.offsetHeight; s.fit = null;
    });
    dirty = true;
  }
  measure();
  document.fonts?.ready.then(measure);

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
  // La carte suit le défilement avec un amorti (GLIDE, en secondes) qui efface les crans de la molette,
  // puis freine et se fige, sans saut final.
  // Pendant un défilement rapide, le zoom est freiné : traverser la page ne fait pas plonger la caméra.
  const GLIDE = 0.38, ZOOM = 0.6;
  const view = { mix: 0, t: 0 };
  let tCur = 0, mixCur = 0, moved = 0, paused = false, visible = true, last = performance.now();
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
  const vel = { t: 0, mix: 0 };
  const clamp01 = v => Math.min(1, Math.max(0, v));
  const smooth = v => { v = clamp01(v); return v * v * (3 - 2 * v); };
  // Suivi amorti à vitesse plafonnée : ni à-coup, ni bond, même si on défile très vite.
  function follow(cur, target, key, time, max, dt){
    const om = 2 / time, x = om * dt, exp = 1 / (1 + x + 0.48*x*x + 0.235*x*x*x);
    const lim = max * time, d = Math.min(lim, Math.max(-lim, cur - target));
    const tmp = (vel[key] + om * d) * dt;
    vel[key] = (vel[key] - om * tmp) * exp;
    return cur - d + (d + tmp) * exp;
  }
  // Fin de course : un freinage régulier (brake) remplace la longue traîne de l'amorti,
  // la vitesse descend jusqu'à zéro et la carte s'arrête pour de bon.
  const landing = { t: false, mix: false };
  function approach(cur, target, key, max, brake, stopping, dt){
    const d = target - cur, v = Math.sqrt(2 * brake * Math.abs(d));
    if (!stopping) landing[key] = false;
    else if (Math.abs(vel[key]) <= v) landing[key] = true;   // une fois le freinage commencé, on le garde
    if (!landing[key]) return clamp01(follow(cur, target, key, GLIDE, max, dt));
    if (Math.abs(d) <= Math.max(v * dt, 2e-5)){ vel[key] = 0; return target; }
    // on n'accélère jamais d'un coup en entrant dans le freinage
    const go = Math.min(v, Math.abs(vel[key]) + 0.25 * dt);
    vel[key] = Math.sign(d) * go;
    return cur + vel[key] * dt;
  }
  let first = true;

  function overview(w, h){
    const aspect = w / h, s = overviewShift(w, h), far = aspect < 0.8 ? Math.max(1.4, 0.8 / aspect) : aspect < 1.4 ? 1.15 : 1;
    const look = new THREE.Vector3(14 + s, 15, 18);
    const off = new THREE.Vector3(-34, 152, 192).multiplyScalar(far);
    return { pos: look.clone().add(off), look };
  }
  // Ligne suivie par le regard : le tracé, très lissé, pour que la caméra ignore les bosses.
  const RAIL = 200, raw = trail.getSpacedPoints(RAIL), rail = raw.map((_, i) => {
    const p = new THREE.Vector3(); let n = 0;
    for (let k = -24; k <= 24; k++){
      const g = Math.exp(-k * k / 200);
      p.addScaledVector(raw[Math.min(RAIL, Math.max(0, i + k))], g); n += g;
    }
    return p.divideScalar(n);
  });
  // En suivant le tracé, la caméra garde la même orientation : elle glisse, elle ne pivote pas.
  function trailCam(t, w, h){
    const u = clamp01(t) * RAIL, i = Math.min(RAIL - 1, Math.floor(u));
    const s = side(w, h), far = w / h < 1 ? 1.8 : 1.4;
    const look = rail[i].clone().lerp(rail[i + 1], u - i);
    look.x += s; look.z -= 4;
    // à l'approche du sommet, la caméra descend : le pic se découpe sur le ciel
    const low = smooth((t - 0.66) / 0.34);
    look.y -= 3 * low;
    return { pos: look.clone().add(new THREE.Vector3(-18, 78 - 38 * low, 96 + 14 * low).multiplyScalar(far)), look };
  }

  function resize(){
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    pxUp.value = 2 * 1.6 / h;        // 1,6 pixel, en unités d'écran
    dirty = true;
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas); resize();
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(canvas);

  function frame(now){
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (paused || !visible) return;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    // rien n'a bougé : on ne redessine pas, l'image reste strictement fixe
    if (!dirty && !first && tCur === view.t && mixCur === view.mix) return;
    dirty = false;
    if (reduce || first){ tCur = view.t; mixCur = view.mix; first = false; }
    else if (dt > 0){
      const idle = (now - moved) / 1000;
      const zoomMax = ZOOM + 2 * smooth((idle - 0.1) / 0.5);   // le frein se relâche en douceur
      const stopping = idle > 0.25;   // plus long que l'écart entre deux crans de molette
      tCur = approach(tCur, view.t, 't', 9, 0.2, stopping, dt);
      mixCur = approach(mixCur, view.mix, 'mix', zoomMax, 0.5, stopping, dt);
    }
    const o = overview(w, h), c = trailCam(tCur, w, h), m = smooth(mixCur);
    camPos.lerpVectors(o.pos, c.pos, m); camLook.lerpVectors(o.look, c.look, m);
    const dist = camPos.distanceTo(camLook);
    fogNear.value = dist * 1.7; fogFar.value = dist * 4;   // brume légère, seulement au loin
    camera.position.copy(camPos); camera.lookAt(camLook);

    progressU.value = tCur;
    const here = trail.getPointAt(tCur);
    me.position.copy(here);
    if (doneRect){ doneRect.setAttribute('width', tCur * PW); cursor.setAttribute('x1', tCur * PW); cursor.setAttribute('x2', tCur * PW); }
    onUpdate && onUpdate({ t: tCur, km: tCur * totalKm, alt: Math.round(120 + here.y * 18) });

    renderer.render(scene, camera);

    let active = -1, best = 1;
    if (mixCur > 0.5) stops.forEach((s, i) => { const d = Math.abs(s.t - tCur); if (d < best && d < 0.07){ best = d; active = i; } });
    // Panneaux : l'étape en cours d'abord, puis l'arrivée ; un panneau qui en couvrirait un autre s'efface.
    const placed = [];
    const rank = i => i === active ? -2 : i === stops.length - 1 ? -1 : Math.abs(stops[i].t - tCur);
    stops.map((s, i) => i).filter(i => stops[i].el).sort((a, b) => rank(a) - rank(b)).forEach(i => {
      const s = stops[i], v = s.pos.clone().add(new THREE.Vector3(0, 3, 0)).project(camera);
      const x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h, top = y - s.h;
      // on garde la disposition en cours tant qu'elle tient, sinon la première qui tient
      const box = f => { const ew = s.widths[f.k]; return [f.flip ? x - ew : x, top, f.flip ? x : x + ew, top + s.plateH]; };
      const ok = f => { const b = box(f); return b[0] > 6 && b[2] < w - 6; };
      const all = [];
      for (let k = 0; k < 3; k++) all.push({ k, flip: false }, { k, flip: true });
      const fit = s.fit && s.fit.k === 0 && ok(s.fit) ? s.fit : all.find(ok);
      let vis = !!fit && v.z < 1 && top > 50 && y < h - signBottom;
      if (vis){
        const b = box(fit), pole = [x - 2, top, x + 2, y];
        const hit = (p, q, g) => p[0] < q[2] + g && p[2] > q[0] - g && p[1] < q[3] + g && p[3] > q[1] - g;
        if (placed.some(o => hit(b, o.b, 3) || hit(b, o.pole, 1) || hit(pole, o.b, 1))) vis = false;
        else placed.push({ b, pole });
        s.fit = fit;
        s.el.style.transform = `translate(${b[0] + (fit.flip ? 1.5 : -1.5)}px, ${top}px)`;
        s.el.className = 'sign ' + SIZES[fit.k] + (fit.flip ? ' flip' : '') + (i === active ? ' on' : '');
      }
      s.el.style.opacity = vis ? 1 : 0;
    });
  }
  requestAnimationFrame(frame);

  return {
    set(v){
      if (v.mix === view.mix && v.t === view.t) return;
      view.mix = v.mix ?? view.mix; view.t = v.t ?? view.t; moved = performance.now();
    },
    pause(b){ paused = !!b; if (!b) last = performance.now(); },
    trail, stops,
  };
}
