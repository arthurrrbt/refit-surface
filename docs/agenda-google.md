# Brancher l'agenda Google du gérant (gratuit, instantané)

Un petit script **Google Apps Script**, hébergé gratuitement dans le compte Google du gérant, fait le pont :

- le **planning du site** (rendez-vous pris en ligne, événements ajoutés à la main, poses de chantier) est recopié
  **instantanément** dans Google Agenda ; une modification ou une suppression sur le site est répercutée ;
- les **heures occupées** de Google Agenda sont retirées des créneaux proposés en ligne (le site ne lit ni titres ni lieux).

Pas de Google Cloud, pas de carte bancaire, pas de fichier de clé. Code du site : `src/lib/google/calendar.ts`.
Code du script : `docs/agenda-google-apps-script.gs`. Tant que les variables ci-dessous sont vides, rien ne change.

## 1. Créer le script (sur ordinateur, ~5 minutes)

1. Ouvrir **https://script.google.com** avec le compte Google de l'agenda → **Nouveau projet**.
2. Renommer le projet « REFIT agenda » (en haut à gauche).
3. Effacer le contenu de `Code.gs` et coller tout le fichier `agenda-google-apps-script.gs`
   (version avec le code secret déjà rempli : fichier fourni dans iCloud Drive › REFIT).
4. Enregistrer (icône disquette).
5. Choisir la fonction **autoriser** dans la liste en haut, cliquer **▶ Exécuter**, puis autoriser l'accès à l'agenda.
   Google affiche « Google n'a pas validé cette application » : c'est normal pour un script personnel →
   *Paramètres avancés → Accéder à REFIT agenda (non sécurisé) → Autoriser*.

## 2. Le publier en « Application Web »

1. **Déployer → Nouveau déploiement** → roue dentée → **Application Web**.
2. *Exécuter en tant que* : **Moi** ; *Qui a accès* : **Tout le monde** (le code secret protège l'accès).
3. **Déployer** → copier l'**URL de l'application Web** (elle se termine par `/exec`).

Après une modification du script : *Déployer → Gérer les déploiements → crayon → Version : Nouvelle version*,
pour garder la même URL.

## 3. Renseigner les variables

Hébergeur : Vercel → *Settings → Environment Variables* aujourd'hui (fichier `.env` du serveur IONOS après la
migration ; `.env.local` en local). Environnement **Production**, option **Sensitive** pour le secret.

| Variable | Valeur |
|---|---|
| `GOOGLE_AGENDA_URL` | l'URL `/exec` de l'étape 2 |
| `GOOGLE_AGENDA_SECRET` | le même code secret que la ligne `const SECRET = "…"` du script |

Puis redéployer le site (*Deployments → ⋯ → Redeploy*).

## 4. Vérifier

- Espace gérant → **Planning** : « Agenda Google : Branché à … ». Cliquer **Synchroniser maintenant** pour recopier
  le planning existant.
- Créer un événement dans Google Agenda la semaine prochaine : le créneau disparaît de `/rendez-vous` (sous 1 minute).
- Une fois branché, **retirer l'abonnement par URL** « REFIT Surface — Planning » de Google Agenda s'il a été ajouté :
  sinon chaque événement apparaît en double.
- En cas de problème, la page Planning affiche l'erreur (code secret différent, script non déployé en « Tout le
  monde »…). Le site continue alors de proposer les créneaux de son propre planning.

## Limites

- Les événements créés par le site portent le préfixe « REFIT · ». Les modifier dans Google ne change pas le site :
  la prochaine synchronisation les remet comme dans le planning du site (qui fait foi).
- Le script ne touche jamais aux autres événements de l'agenda.
