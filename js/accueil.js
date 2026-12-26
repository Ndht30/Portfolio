// Page d'accueil : la carte de droite suit la lecture.
// Le tracé est le parcours « objectif officier » ; ses étapes sont celles de la frise.
// Chaque bloc marqué data-step (et chaque étape de la frise, data-stop) dit où regarder.
import { createTopoMap, scrollProgress } from './topo-map.js';

const stops = [
  { key: 'declic', t: 0.00, label: 'Le déclic',    sub: 'en 4e' },
  { key: 'cadets', t: 0.17, label: 'Cadets',       sub: '2023-2024' },
  { key: 'now',    t: 0.34, label: 'BUT 3 + L3',   sub: 'aujourd’hui' },
  { key: 'pmg',    t: 0.50, label: 'PMG',          sub: 'févr. 2027' },
  { key: 'stage',  t: 0.65, label: 'Stage',        sub: 'avril 2027' },
  { key: 'master', t: 0.81, label: 'Master IAE',   sub: 'après le BUT' },
  { key: 'og',     t: 1.00, label: 'Concours OG',  sub: 'l’arrivée' },
];
const byKey = Object.fromEntries(stops.map(s => [s.key, s]));

// Les blocs suivis, dans l'ordre du document : sections data-step et étapes de la frise.
const steps = [...document.querySelectorAll('main section[data-step], .frise li[data-stop]')];
// Vue de chaque bloc : sans data-stop, vue d'ensemble (le repère reste sur « aujourd'hui »).
const views = steps.map(el => {
  const s = byKey[el.dataset.stop];
  return s ? { mix: 1, t: s.t, label: s.label } : { mix: 0, t: byKey.now.t, label: 'vue d’ensemble' };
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
    signBottom: 110, drift: true, totalKm: 25,
    onUpdate: ({ km, alt }) => { kmEl.textContent = km.toFixed(1).replace('.', ',') + ' km'; altEl.textContent = alt + ' m'; },
  });
  onScroll();
}

const ease = f => f < .5 ? 2*f*f : 1 - Math.pow(-2*f + 2, 2) / 2;
function onScroll(){
  if (map){
    const p = scrollProgress(steps);
    const i = Math.min(steps.length - 1, Math.floor(p)), f = ease(Math.min(1, p - i));
    const a = views[i], b = views[Math.min(views.length - 1, i + 1)];
    map.set({ mix: a.mix + (b.mix - a.mix) * f, t: a.t + (b.t - a.t) * f });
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
