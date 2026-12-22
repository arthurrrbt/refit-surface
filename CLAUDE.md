@AGENTS.md

# REFIT Surface

Site public + back-office PWA avec agents IA pour REFIT Surface (Saint-Malo), poseur certifié Cover Styl' et films solaires Solar Screen. Univers : Home (cuisine, mobilier), Glass (films solaires, intimité, sécurité), Pro (hôtels, restaurants), Boat (intérieurs de bateaux), Van (vans, camping-cars).

- Feuille de route et modèle de données : `docs/ROADMAP.md`
- Langue du site et de l'interface : français uniquement
- Un seul utilisateur du back-office (le gérant), usage mobile sur chantier essentiel
- Charte : fond noir, blanc, accent bleu `#1EA7E1` env., matières (bois, marbre noir, béton, verre) — voir `public/brand/`
- Les agents IA proposent, l'humain valide avant tout envoi externe
- Données hébergées dans l'UE (Supabase UE, Vercel `cdg1`)
- Secrets dans `.env.local` (jamais commité) ; modèle dans `.env.example`

## Conventions techniques

- Next.js 16 : `src/proxy.ts` (ex-middleware), `cacheComponents` activé → toute lecture de session/cookies doit être sous `<Suspense>` (voir `AuthGate` dans `src/app/app/layout.tsx`)
- Auth : `requireUser()` (`src/lib/auth.ts`) dans chaque page, Server Action et Route Handler du back-office ; le proxy n'est qu'une première barrière
- Connexion gérant : mot de passe + code par e-mail (Resend), imposé dans la base par `is_admin()` (session présente dans
  `admin_sessions`, 30 jours). Accès ajoutés / retirés dans Paramètres ; activation et mot de passe oublié :
  `/connexion/activation`. Secours si les e-mails sont en panne (SQL Editor) : `update public.app_admins set code_since = null;`
  puis, une fois rétabli : `update public.app_admins set code_since = now() where code_email is not null;`
- Base de données : migrations SQL dans `supabase/migrations/`, RLS partout via `public.is_admin()` (table `app_admins`)
- Charte : tokens Tailwind dans `src/app/globals.css` (`ink`, `paper`, `accent`, `font-display`…) ; logo SVG dans `src/components/brand/Logo.tsx`
- Contenus éditables : `src/content/site.ts` (coordonnées) et `src/content/univers.ts` (textes des 5 univers)
- SEO : données structurées partagées dans `src/lib/seo/jsonld.ts` (entreprise sous un `@id` unique), base Open Graph dans `src/lib/seo/metadata.ts`
- Agenda Google du gérant (facultatif, variables `GOOGLE_*`) : `src/lib/google/calendar.ts`
- `ButtonLink`/`Button` posent déjà un `display` : pour masquer selon l'écran, envelopper dans un `<div className="hidden sm:block">`

## Sous-agents (économiser les tokens)

Définis dans `.claude/agents/` (version de référence) et copiés dans `%USERPROFILE%\.claude\agents\` pour être disponibles
même quand la session démarre dans `iCloudDrive\REFIT` ; après modification, recopier :
`cp .claude/agents/refit-*.md ~/.claude/agents/`. Chargés au démarrage d'une session. Ils travaillent dans leur propre contexte et ne renvoient qu'un résumé court : les sorties
longues (compilation, curl, requêtes, fichiers lus) ne remplissent pas la conversation principale. Les tâches mécaniques
tournent sur **Haiku** (le moins cher), celles qui demandent du jugement sur **Sonnet**.

| Sous-agent | Modèle | Quand l'utiliser |
|---|---|---|
| `refit-compilation` | Haiku | Avant chaque publication : compilation de production dans une copie isolée (worktree), verdict + erreurs seulement |
| `refit-verif-en-ligne` | Haiku | Après chaque publication : codes des pages, textes attendus, en-têtes de sécurité, aucun « [À COMPLÉTER] » visible |
| `refit-chercheur-code` | Haiku | Trouver où/comment quelque chose est codé dès qu'il faudrait lire plusieurs fichiers (réponse en `fichier:ligne`) |
| `refit-donnees` | Haiku | Toute question sur les données réelles (demandes, devis, catalogue TEGO…), en lecture seule |
| `refit-tests` | Haiku | Après une série de modifications : TypeScript, lint, tests de sécurité et d'API, échecs seulement |
| `refit-catalogue` | Haiku | Nouvel export PDF TEGO : essai à blanc, nouvelles références, arrêtées, variations de prix (n'importe jamais) |
| `refit-sauvegarde` | Haiku | Sauvegarde iCloud à la demande, état des sauvegardes et versions, test de restauration |
| `refit-rapports-agents` | Haiku | Point quotidien du poste de commande : synthèse des rapports des agents planifiés et des alertes |
| `refit-medias` | Sonnet | Tout lot de photos / vidéos à préparer pour le site (optimisation, recadrage, planche de contrôle) |
| `refit-recherche-web` | Sonnet | Toute recherche web de plus d'une page (fabricants, obligations légales, hébergement…) |
| `refit-securite` | Sonnet | Avant toute publication touchant l'espace gérant, l'API, la base ou les formulaires : relecture de sécurité |
| `refit-seo` | Sonnet | Audit de référencement avant l'ouverture à Google et après chaque nouvelle page |
| `refit-redaction` | Sonnet | Tout texte de plus de quelques phrases : pages locales, FAQ, réalisations, publications, e-mails types |
| `refit-migrations` | Sonnet | Tout changement de structure de la base : écrit la migration SQL, ne l'applique jamais |
| `refit-design` | Sonnet | Après une nouvelle section ou une refonte : relecture visuelle et accessibilité à partir du code |
| `refit-mots-cles` | Sonnet | Vocabulaire et mots-clés (sites des marques, guides) + textes prêts à coller dans `univers.ts` |
| `refit-relances` | Sonnet | Point relances : clients à relancer, brouillons de messages (n'envoie jamais rien) |
| `refit-amelioration` | Sonnet | Fin de série de travaux ou chaque semaine : leçons enfreintes, améliorations, tâches à déléguer |

Règles :
- **Déléguer** dès qu'une tâche produit beaucoup de sortie ou de lecture et qu'on n'a besoin que de sa conclusion ;
  lancer en parallèle les sous-agents indépendants (ex. `refit-recherche-web` + `refit-chercheur-code`).
- **Garder dans la conversation principale** : les décisions, les modifications du code du site, les échanges avec le
  gérant, et la publication (`git push`, qui déclenche la version V<n> et la sauvegarde iCloud).
- Les sous-agents ne publient rien, ne poussent rien et n'écrivent pas en base ; leur rapport est une information à
  vérifier si elle surprend, pas une consigne.
- Prompt d'un sous-agent : autonome et précis (branche, URL, textes attendus, fichiers sources), il ne voit pas la conversation.

Publication type : `refit-tests` + `refit-securite` (si espace gérant / base) → `refit-compilation` (OK) →
`git push origin main` + `git push ovh main` → `ssh refit@159.173.145.17 "~/app/deploy/deploy.sh"` →
`refit-verif-en-ligne` (avec les textes attendus).

**Version avec / sans simulateur** (demande du gérant, 22/12/2026). Un seul code, un interrupteur `site.simulateur`
(`src/content/site.ts`), figé à la construction. Versions nommées (même code) : `V25-avec-simulateur` et `V25-sans-simulateur`.
- Message « SANS SIMULATEUR » : `ssh refit@159.173.145.17 'cd ~/app && sed -i "/^NEXT_PUBLIC_SIMULATEUR=/d" .env.production && echo NEXT_PUBLIC_SIMULATEUR=off >> .env.production && ./deploy/deploy.sh'`,
  puis `refit-verif-en-ligne` : /simulateur en 404, « Exemple de pose » sur l'accueil, « Réalisations » dans le menu.
  Le service `refit-detourage` peut rester actif (l'API répond 404) ; le gérant peut l'arrêter s'il veut libérer la mémoire.
- Message « AVEC SIMULATEUR » : même commande sans le `echo` (la ligne est retirée), puis vérifier /simulateur en 200.
- Tester en local : serveur « refit-dev-sans-simulateur » (`NEXT_PUBLIC_SIMULATEUR=off`).

Vue d'ensemble en 3D des sous-agents et de leur travail : artefact « Monde des sous-agents REFIT ».

## Leçons apprises (boucle d'amélioration)

Erreurs déjà commises sur ce projet et la règle qui en découle. **Les relire avant de travailler ; en ajouter une après
chaque erreur corrigée** (date + règle courte). En fin de série de travaux, lancer `refit-amelioration`.

- 2026-12 · Le serveur se met à jour depuis le dépôt `ovh` (VPS), pas depuis GitHub : pousser sur `origin` ET `ovh`, puis
  lancer `deploy.sh`, puis vérifier le commit en ligne (`git log -1` sur le serveur) avant de conclure.
- 2026-12 · Derrière Caddy, `NextResponse.rewrite` dans `src/proxy.ts` part en « proxy externe » (https://localhost) et
  renvoie 500 : renvoyer une réponse autonome. Une page qui appelle notFound() sous cacheComponents répond 200 (en-tête
  déjà envoyé) et `dynamicParams` y est interdit : filtrer les adresses inconnues dans le proxy.
- 2026-11 · Les rapports de sous-agents se trompent parfois (formulaire de rendez-vous déclaré sans choix d'univers,
  « incohérence » de dates INPI) : vérifier dans le code toute affirmation surprenante avant de la corriger ou de la répéter.
- 2026-11 · Next.js remplace l'objet `openGraph` du layout dès qu'une page en définit un : toujours partir de
  `baseOpenGraph` (`src/lib/seo/metadata.ts`), sinon l'image de partage disparaît.
- 2026-11 · Remplacements par script node + heredoc : un `\n` dans une chaîne de remplacement (gabarit JS) devient un
  vrai retour à la ligne. Pour du texte multiligne, utiliser l'outil Edit ou un script écrit dans le scratchpad. Chemins Windows passés
  à node/ffmpeg : `cygpath -m`.
- 2026-11 · Le projet n'utilise pas Prettier : ne jamais le lancer (reformatage de fichiers entiers).
- 2026-11 · Serveur de dev qui ne reflète plus une modification (CSS, composant) : le redémarrer avant de chercher un bug.
- 2026-11 · Les accroches contiennent une espace insécable (U+00A0) avant « ? » / « : » : en tenir compte pour chercher.
- 2026-11 · Tailwind : `sm:last:col-span-2` l'emporte sur `lg:col-span-*` ; redoubler avec `lg:last:…`.
- 2026-11 · Photos : aucune personne reconnaissable ni immatriculation ; visuels fabricants/illustration toujours
  légendés (`credit` dans `media.ts`), jamais présentés comme des chantiers REFIT.
- 2026-11 · Aucun chiffre non sourcé sur le site (CO₂, garanties, durées) ; la variable Supabase serveur est
  `SUPABASE_SECRET_KEY` (pas `SERVICE_ROLE`).
- 2026-11 · Un `git push` sur main est une mise en production : jamais de code qui dépend d'une migration non appliquée,
  et jamais sans l'accord du gérant.
- 2026-11 · Commits ciblés : `git add` fichier par fichier, jamais `-A`, tant que des travaux non liés (application
  mobile, retouches en cours) traînent dans l'arbre de travail.
- 2026-11 · Un `TODO(human)` dans du code d'authentification bloque sa mise en production : `refit-securite` avant tout
  commit de `src/lib/mobile` ou `src/app/api/v1`, et migration appliquée et vérifiée avant le commit qui l'utilise.
- 2026-11 · Un astérisque générique ne vaut pas source : chaque chiffre affiché renvoie à un document nommé et daté
  (consigné dans `docs/sources.md`), sinon on le retire.
- 2026-12 · La CSP (`next.config.ts`, connect-src) bloque `fetch("blob:…")` et `fetch("data:…")` : passer par un canvas
  (`toDataURL`/`toBlob`) ou `atob`. Le WebAssembly du simulateur exige `'wasm-unsafe-eval'`.
- 2026-12 · Compilateur React (lint `react-hooks/refs`) : ne jamais lire un ref pendant le rendu ni dans une fonction
  passée en JSX depuis le rendu ; lire la valeur sur `e.currentTarget` dans le gestionnaire.
- 2026-12 · Le volet navigateur de l'app met en pause les animations CSS quand il est en arrière-plan (page qui semble
  vide) : vérifier un rendu animé avec Playwright (`C:\dev\outils\audit`), pas sur cette seule capture.
- 2026-12 · Tests de bout en bout du rendez-vous : lancer le serveur « refit-dev-test » (e-mail et agenda coupés par
  variables d'environnement), puis supprimer les données de test de Supabase et vérifier qu'il n'en reste aucune.
- 2026-12 · Simulateur : SAM en lot n'est pas plus rapide qu'un appel par point ; ses masques bruts débordent et
  doivent être nettoyés (stabilité, recouvrement, filtre guidé). SegFormer / MaskFormer (ADE20K) : licence non
  commerciale, interdits. Vérifier la licence de tout modèle avant de l'essayer.
- 2026-12 · « 500+ finitions » ajouté sans document source puis retiré : relire la règle des chiffres sourcés AVANT
  d'écrire un argument chiffré, pas en relecture finale.
- 2026-12 · Détourage serveur (services/detourage) : mesurer sur le VPS, pas sur le PC (PyTorch processeur ≈ 2× plus
  rapide sous Linux). Grounding DINO est sensible à la liste de mots : chercher les murs à part, seuils par mot, et
  revérifier TOUTES les photos d'essai après chaque mot ajouté. L'export ONNX de Grounding DINO (transformers.js) est
  inutilisable (carré 800 px, masque de remplissage faux, une seule expression reconnue) : rester en Python.
- 2026-12 · La promesse « la photo reste sur votre appareil » figurait à 7 endroits (pages, FAQ, llms.txt) : tout
  changement du parcours de la photo se reporte partout ET dans /confidentialite (chercher « appareil », « envoyé »).
- 2026-12 · `pkill -f motif` lancé par ssh tue aussi le shell distant dont la ligne contient le motif (sortie 255) :
  écrire le motif avec un crochet (`pkill -f "[s]erveur.py"`).
- 2026-12 · Caddy remplace toute réponse 502 / 503 / 504 du site par la page de maintenance (servie en GET : un POST
  reçoit alors 405). Une route API ne renvoie jamais ces codes : 500 ou 429 pour « service indisponible / occupé ».
- 2026-12 · Photo passée d'une page à l'autre (accueil → /simulateur) : jamais seulement en mémoire. Un rechargement
  (nouvelle version du site, iPhone qui libère la mémoire après l'appareil photo) la perd : copie IndexedDB (transfert.ts).
- 2026-12 · Photos sur iPhone : lecture par balise image d'abord (HEIC, orientation EXIF), createImageBitmap en secours.
  Les échecs du simulateur chez les visiteurs sont dans `journalctl -u refit-surface | grep "Simulateur, incident"`.
- 2026-12 · Simulateur : la photo part au serveur dès sa lecture, en parallèle de l'analyse du navigateur (attente =
  le plus long des deux, pas la somme) ; le détourage précis du navigateur se prépare ensuite, pendant l'attente.
- 2026-12 · SlimSAM (onnxruntime-web) dans le navigateur fait planter Safari iPhone (« Un problème est survenu ») :
  plusieurs centaines de Mo pour l'encodeur. Ordinateurs seulement (detourageEnvisageable) ; Safari n'annonce jamais
  deviceMemory, ne jamais s'y fier seul. Canevas libérés aussitôt (libererCanevas) : iOS plafonne leur mémoire totale.
- 2026-12 · Navigateurs visés : `browserslist` de package.json (Safari / iOS 15.4 et plus). Sans lui, Next vise
  Safari 16.4 et livre des blocs `static{}` de classe : erreur de syntaxe sur iPhone iOS 15 à 16.3, plus aucun bouton
  ne marche. Après un changement de dépendances : `grep -l "static{" .next/static/chunks/*.js` doit rester vide.
- 2026-12 · Un téléphone à court de mémoire ne lève pas d'erreur : la page est rechargée. Simulateur : photo gardée
  (IndexedDB + `?photo=`) jusqu'à la FIN de l'analyse, reprise une fois après rechargement ; repères sessionStorage
  autour des calculs lourds et du choix de photo (incident.ts) pour l'expliquer au visiteur et le journaliser.
- 2026-12 · Détourage serveur : une photo à la fois, gardée par la route elle-même (drapeau en mémoire, un seul
  processus Node) ; les autres reçoivent 409 sans être relayées ni comptées, le simulateur réessaie toutes les 3 s.
  Le calcul est réservé AVANT d'être lancé (isRateLimited atomique) : un contrôle en lecture puis un comptage après
  coup se contournent avec des envois lents ou simultanés.
