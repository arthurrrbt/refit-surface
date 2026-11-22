@AGENTS.md

# REFIT Surface

Site public + back-office PWA avec agents IA pour REFIT Surface (Saint-Malo), poseur certifié Cover Styl' et films solaires Solar Screen. Univers : Home (cuisine, mobilier), Glass (films solaires, intimité, sécurité), Pro (hôtels, restaurants), Boat (intérieurs de bateaux).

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
- Base de données : migrations SQL dans `supabase/migrations/`, RLS partout via `public.is_admin()` (table `app_admins`)
- Charte : tokens Tailwind dans `src/app/globals.css` (`ink`, `paper`, `accent`, `font-display`…) ; logo SVG dans `src/components/brand/Logo.tsx`
- Contenus éditables : `src/content/site.ts` (coordonnées) et `src/content/univers.ts` (textes des 4 univers)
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
| `refit-medias` | Sonnet | Tout lot de photos / vidéos à préparer pour le site (optimisation, recadrage, planche de contrôle) |
| `refit-recherche-web` | Sonnet | Toute recherche web de plus d'une page (fabricants, obligations légales, hébergement…) |

Règles :
- **Déléguer** dès qu'une tâche produit beaucoup de sortie ou de lecture et qu'on n'a besoin que de sa conclusion ;
  lancer en parallèle les sous-agents indépendants (ex. `refit-recherche-web` + `refit-chercheur-code`).
- **Garder dans la conversation principale** : les décisions, les modifications du code du site, les échanges avec le
  gérant, et la publication (`git push`, qui déclenche la version V<n> et la sauvegarde iCloud).
- Les sous-agents ne publient rien, ne poussent rien et n'écrivent pas en base ; leur rapport est une information à
  vérifier si elle surprend, pas une consigne.
- Prompt d'un sous-agent : autonome et précis (branche, URL, textes attendus, fichiers sources), il ne voit pas la conversation.

Publication type : `refit-compilation` (OK) → `git push origin main` → `refit-verif-en-ligne` (avec les textes attendus).
