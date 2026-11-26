# Brancher l'agenda Google du gérant

Le site lit les heures occupées de l'agenda Google du gérant (elles disparaissent des créneaux proposés en ligne) et,
si on l'active, y inscrit chaque rendez-vous pris sur le site. Code : `src/lib/google/calendar.ts`.

Le site ne connaît **aucun mot de passe Google** : il passe par un « compte de service », un compte technique auquel le
gérant partage son agenda. Tant que les variables ci-dessous sont vides, rien ne change.

## 1. Créer le compte de service (une fois, environ 10 minutes)

1. Ouvrir https://console.cloud.google.com avec le compte Google du gérant, puis créer un projet « REFIT Surface ».
2. *API et services → Bibliothèque* : activer **Google Calendar API**.
3. *API et services → Identifiants → Créer des identifiants → Compte de service* : nom « refit-site », sans rôle.
4. Ouvrir le compte de service → onglet *Clés* → *Ajouter une clé → JSON*. Un fichier se télécharge : il contient
   `client_email` et `private_key`. **C'est un secret** : ne pas l'envoyer par e-mail, le supprimer après l'étape 3.

## 2. Partager l'agenda avec le compte de service

Dans Google Agenda (ordinateur) : *Paramètres → l'agenda du gérant → Partager avec des personnes spécifiques →
Ajouter* l'adresse `client_email` (…@….iam.gserviceaccount.com) avec le droit :

- **« Voir uniquement les disponibilités (masquer les détails) »** : le site bloque les créneaux occupés, sans voir
  ni titres ni lieux ;
- ou **« Modifier les événements »** : en plus, les rendez-vous pris en ligne s'inscrivent dans l'agenda.

## 3. Renseigner les variables (hébergeur : Vercel → Settings → Environment Variables aujourd'hui, fichier `.env` du serveur IONOS après la migration ; `.env.local` en local)

| Variable | Valeur |
|---|---|
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | `client_email` du fichier JSON |
| `GOOGLE_SERVICE_ACCOUNT_KEY` | `private_key` du fichier JSON, telle quelle (avec les `\n`) |
| `GOOGLE_CALENDAR_ID` | l'adresse Gmail de l'agenda partagé |
| `GOOGLE_CALENDAR_WRITE` | `1` pour inscrire les rendez-vous, vide sinon |

Puis redéployer le site pour qu'il lise les nouvelles variables.

## 4. Vérifier

- Créer un événement de test dans Google Agenda sur un créneau de la semaine prochaine : il doit disparaître de
  `/rendez-vous` (délai : immédiat).
- En cas de problème, les journaux Vercel affichent `getGoogleBusy` (agenda non partagé, clé invalide) ou
  `addGoogleEvent`. Le site continue alors de proposer les créneaux de son propre planning.

## Dans l'autre sens : le planning du site dans Google Agenda

Le planning complet (poses, indisponibilités…) est déjà disponible en abonnement : dans l'espace gérant, page
*Planning*, copier l'adresse d'abonnement, puis dans Google Agenda *Autres agendas → + → À partir de l'URL*.
Google le relit toutes les quelques heures.
