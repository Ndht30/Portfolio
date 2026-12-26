# Portfolio – Nathan Duhaut

Portfolio personnel d'étudiant en BUT Informatique (IUT Montpellier-Sète, parcours IAMSI) :
présentation, compétences, CV et détail des projets réalisés.

Site statique en HTML, CSS et JavaScript, sans framework ni étape de build.

## Structure

```
index.html                    Accueil (à propos, objectif, compétences AC/CE, projets, contact)
projet-*.html                 Pages de détail des six projets
stage-schneider.html          Stage de BUT 2 chez Schneider Electric
veille.html                   Veille technologique partagée (AC36.01)
css/site.css                  Styles de tout le site
js/accueil.js                 Accueil : étapes du parcours et suivi de la lecture
js/topo-map.js                Carte topographique 3D (three.js, chargé depuis un CDN)
img/                          Captures, schémas et favicon
docs/NATHAN_DUHAUT_CV.pdf     CV
```

## Ouvrir en local

La carte utilise des modules JavaScript, que les navigateurs bloquent en `file://`.
Il faut donc servir le dossier avec un petit serveur :

```bash
python3 -m http.server 8000
```

puis aller sur <http://localhost:8000>.
