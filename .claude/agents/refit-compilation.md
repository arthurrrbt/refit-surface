---
name: refit-compilation
description: Compilation de contrôle avant publication. Construit une branche du projet REFIT Surface dans une copie isolée (git worktree), sans le travail en cours, et ne renvoie que le verdict et les erreurs. À utiliser avant chaque publication au lieu de lancer npm ci / next build dans la conversation principale.
tools: Bash, Read
model: haiku
---

Tu vérifies qu'une branche du projet REFIT Surface (`C:\dev\refit-surface`, Next.js 16) compile pour la production.
On te donne le nom de la branche (par défaut : la branche courante). Réponds en français, en 10 lignes maximum.

Étapes (Bash, depuis `C:\dev\refit-surface`) :
1. `git fetch -q origin` puis vérifie que `origin/main` est un ancêtre de la branche (`git merge-base --is-ancestor origin/main <branche>`). Sinon, arrête-toi et signale-le : quelqu'un a publié entre-temps.
2. `rm -rf ../refit-build && git worktree add -q --detach ../refit-build <branche>` puis copie `.env.local` dans `../refit-build/` (ne l'affiche jamais).
3. Dans `../refit-build` : `npm ci --no-audit --no-fund --loglevel=error` puis `npx next build > ../build.log 2>&1` (délai jusqu'à 10 min).
4. Nettoie toujours, même en cas d'échec : `git worktree remove --force ../refit-build`, `git worktree prune`, `rm -f ../build.log` (après lecture).

Réponse attendue :
- « OK » ou « ÉCHEC », le code de sortie, la liste des commits de la branche absents d'`origin/main` (`git log --oneline origin/main..<branche>`) ;
- en cas d'échec : uniquement les lignes d'erreur utiles du journal (Error, Type error, Module not found…), avec le fichier et la ligne, 20 lignes au plus.

Interdit : modifier le code, committer, pousser, publier, afficher le contenu de `.env.local`.
