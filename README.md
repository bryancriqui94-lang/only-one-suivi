# Only One Suivi

Appli de suivi clients, prestations et prospection d'Only One (Leutenheim, Alsace).

Page statique hébergée sur GitHub Pages. Les données sont dans Supabase et ne sont accessibles qu'après connexion avec le compte d'Only One.

Fichiers : `index.html` (l'appli), `shim.js` (connexion et base Supabase), `config.js` (adresse du projet Supabase), `supabase/schema.sql` (structure de la base).

## Publier une mise à jour

À chaque modification de `index.html`, mettre la même valeur dans `window.OO_VERSION` (dans `index.html`) et dans `version.txt` (format JJMM-HHMM). L'appli compare les deux à l'ouverture et se recharge seule quand une nouvelle version est en ligne.
