# Portfolio – Nathan Duhaut

Portfolio personnel d'étudiant en BUT Informatique (IUT Montpellier-Sète, parcours IAMSI) :
présentation, compétences, CV et détail des projets réalisés.

Site statique en HTML, CSS et JavaScript, sans framework ni étape de build.

## Structure

```
index.html                    Accueil (à propos, compétences, projets phares, CV, contact)
realisations.html             Liste des réalisations
projet-*.html                 Pages de détail des projets
script.js                     Défilement, animations, lightbox des captures, compteurs
css/
  base.css                    Variables, reset, typographie, boutons
  layout.css                  Navigation, sections de l'accueil, pied de page
  home.css                    Styles propres à l'accueil
  project-pages.css           Pages projet (sections, carrousel, lightbox)
  realisations-list.css       Page des réalisations
img/                          Captures (WebP) et favicon
docs/NATHAN_DUHAUT_CV.pdf     CV affiché et téléchargeable
```

## Ouvrir en local

Ouvrir `index.html` dans un navigateur suffit. Pour que l'aperçu du CV et les chemins
relatifs se comportent comme en ligne, servir le dossier avec un petit serveur :

```bash
python3 -m http.server 8000
```

puis aller sur <http://localhost:8000>.
