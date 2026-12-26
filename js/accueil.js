// Page d'accueil : la carte de droite suit la lecture.
// Le tracé est le parcours « objectif officier » ; ses étapes sont celles de la frise.
// Chaque bloc marqué data-step (et chaque étape de la frise, data-stop) dit où regarder.
// ?v=… : même numéro ici et dans index.html, à changer à chaque modification (sinon le navigateur garde l'ancien fichier).
import { createTopoMap, scrollProgress } from './topo-map.js?v=20261226g';

const stops = [
  { key: 'declic',   t: 0.00, label: 'Le déclic',    sub: 'en 4e' },
  { key: 'cadets',   t: 0.15, label: 'Cadets',       sub: '2023-2024' },
  { key: 'now',      t: 0.30, label: 'BUT 3 + L3',   sub: 'aujourd’hui' },
  { key: 'pmg',      t: 0.44, label: 'PMG',          sub: 'févr. 2027' },
  { key: 'stage',    t: 0.57, label: 'Stage',        sub: 'avril 2027' },
  { key: 'master',   t: 0.71, label: 'Master IAE',   sub: 'après le BUT' },
  { key: 'og',       t: 0.86, label: 'Concours OG',  sub: 'après le master' },
  { key: 'officier', t: 1.00, label: 'Officier de gendarmerie', short: 'Officier', sub: 'le sommet' },
];
const byKey = Object.fromEntries(stops.map(s => [s.key, s]));

// Les blocs suivis, dans l'ordre du document : sections data-step et étapes de la frise.
const steps = [...document.querySelectorAll('main section[data-step], .frise li[data-stop]')];
// Le parcours ne se fait que dans la frise, toujours dans le même sens : avant elle, vue
// d'ensemble au départ ; après elle, vue d'ensemble au sommet. La carte ne revient jamais en arrière.
let reached = 0;
const views = steps.map(el => {
  const s = el.matches('.frise li') && byKey[el.dataset.stop];
  if (s){ reached = s.t; return { mix: 1, t: s.t, label: s.label }; }
  return { mix: 0, t: reached, label: 'vue d’ensemble' };
});

const narrow = matchMedia('(max-width:900px)');
const hereEl = document.getElementById('here');
const navLinks = [...document.querySelectorAll('.topbar nav a')];
const sections = [...document.querySelectorAll('main > section[id]')];
let map = null;

function startMap(){
  // Sur mobile, la carte est masquée : on ne charge pas le relief 3D.
  if (map || narrow.matches) return;
  const kmEl = document.getElementById('km'), altEl = document.getElementById('alt');
  map = createTopoMap(document.getElementById('map'), {
    stops, signLayer: document.getElementById('signs'), profileSvg: document.getElementById('prof'),
    signBottom: 110, totalKm: 25,
    onUpdate: ({ km, alt }) => { kmEl.textContent = km.toFixed(1).replace('.', ',') + ' km'; altEl.textContent = alt + ' m'; },
  });
  onScroll();
}

// Vue voulue pour la position de défilement actuelle : on interpole entre des repères placés
// au centre de chaque bloc, donc la carte avance un peu à chaque pixel, sans accélérer d'un coup.
function viewAt(){
  const mid = innerHeight * .5, keys = [];
  steps.forEach((el, i) => {
    const b = el.getBoundingClientRect(), v = views[i], before = views[i - 1], after = views[i + 1];
    if (v.mix === 0 && before?.mix === 1) keys.push([b.top + Math.min(700, b.height / 2), v]);  // sortie de la frise
    else keys.push([v.t === 1 && v.mix ? b.top : b.top + b.height / 2, v]);
    if (v.mix === 1 && after?.mix === 0) keys.push([b.bottom + 260, v]);                         // on reste au sommet
  });
  const at = y => {
    let i = 0;
    while (i < keys.length - 1 && keys[i + 1][0] <= y) i++;
    const [ya, a] = keys[i], [yb, b] = keys[Math.min(keys.length - 1, i + 1)];
    const f = yb > ya ? Math.min(1, Math.max(0, (y - ya) / (yb - ya))) : 0;
    return [a.mix + (b.mix - a.mix) * f, a.t + (b.t - a.t) * f];
  };
  // Moyenne sur ±200 px de page : les blocs n'ont pas la même hauteur, sans cela la carte
  // changerait brusquement de vitesse à chaque étape.
  let mix = 0, t = 0, n = 0;
  for (let k = -10; k <= 10; k++){
    const g = 11 - Math.abs(k), [m, u] = at(mid + k * 20);
    mix += g * m; t += g * u; n += g;
  }
  return { mix: mix / n, t: t / n };
}

function onScroll(){
  if (map){
    const p = scrollProgress(steps);
    map.set(viewAt());
    hereEl.textContent = views[Math.round(p)].label;
  }
  // lien actif dans la barre de navigation
  const mid = innerHeight * 0.4;
  let current = '';
  sections.forEach(s => { if (s.getBoundingClientRect().top <= mid) current = s.id; });
  navLinks.forEach(a => a.setAttribute('aria-current', a.getAttribute('href') === '#' + current ? 'true' : 'false'));
}

addEventListener('scroll', onScroll, { passive: true });
narrow.addEventListener('change', () => { startMap(); onScroll(); });
startMap();
onScroll();
