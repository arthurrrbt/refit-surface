# Mise en ligne sur un VPS (OVH, installé le 27/11/2026)

> **Serveur en service** : VPS-2 OVHcloud, Gravelines (France), Ubuntu 26.04, IP `159.173.145.17`
> (IPv6 `2001:41d0:305:2100::1:a289`), nom technique `vps-991ec316.vps.ovh.net`.
> Différences avec le pas-à-pas ci-dessous, écrit pour IONOS :
> - administration avec l'utilisateur **`ubuntu`** + `sudo` (pas de `root`) ; connexion par clé uniquement
>   (`/etc/ssh/sshd_config.d/00-refit-securite.conf`) ; clé du PC : `C:UsersPULSE.sshid_ed25519` ;
> - **pas de clé GitHub sur le serveur** : le PC envoie le code directement au dépôt `/home/refit/refit-surface.git`
>   (remote git `ovh`), que `~/app` suit (étape 5 remplacée) ;
> - **npm 11.6.2** installé sur le serveur, comme sur le PC (npm 11.19 refuse le package-lock.json) ;
> - **Caddy multi-sites** : `/etc/caddy/Caddyfile` ne fait que `import /etc/caddy/sites/*.caddy` ; le site REFIT est
>   `/etc/caddy/sites/refitsurface.caddy` (copie de `deploy/Caddyfile`). Un autre projet = un autre fichier dans ce dossier,
>   son propre utilisateur Linux et son propre port.
> - Variables : `/home/refit/app/.env.production` (droits 600), copie de `.env.local` sans les clés inutilisées,
>   + `CLIENT_IP_HEADER=x-real-ip` et `GOOGLE_AGENDA_*`.
>
> **Publier** (depuis le PC) : `git push origin main` (GitHub = version nommée + sauvegarde iCloud), puis
> `git push ovh main` et `ssh refit@159.173.145.17 "~/app/deploy/deploy.sh"`.

---

## Pas-à-pas d'installation (écrit pour IONOS, valable pour tout VPS Ubuntu)

Le site tourne sur votre serveur, derrière **Caddy** (HTTPS automatique). La base de données et les fichiers
restent chez **Supabase**, les e-mails chez **Resend** : rien à déménager de ce côté.

```
Visiteur ──HTTPS──▶ Caddy (ports 80/443) ──▶ Site Next.js (127.0.0.1:3000, invisible d'Internet)
                                                   │
                                                   ├──▶ Supabase (base, fichiers)
                                                   └──▶ Resend, MET Norway, IGN
```

Les commandes précédées de `$` se tapent sur le serveur, celles marquées **PC** dans PowerShell sur votre ordinateur.
Comptez une heure pour la première installation.

---

## 1. Commander le serveur

Dans l'espace client IONOS, commandez un **VPS Linux** :

- système : **Ubuntu 24.04 LTS** ;
- au moins **2 Go de mémoire** (la construction du site en a besoin) ;
- centre de données en **France** ou, à défaut, dans l'Union européenne.

## 2. Votre clé de connexion (sur le PC)

**PC** — créez une clé SSH si vous n'en avez pas (appuyez sur Entrée aux questions, choisissez une phrase de passe) :

```
ssh-keygen -t ed25519
```

Ajoutez le contenu de `C:\Users\<vous>\.ssh\id_ed25519.pub` dans l'espace IONOS (clés SSH du serveur),
puis notez l'**adresse IP** du serveur.

**Pare-feu IONOS** (Cloud Panel → Réseau → Stratégies de pare-feu) : n'autorisez que les ports **22**, **80** et **443**.

## 3. Sécuriser le serveur

**PC** :

```
ssh root@ADRESSE_IP
```

Sur le serveur :

```
$ apt update && apt upgrade -y
$ apt install -y unattended-upgrades ufw git curl
$ dpkg-reconfigure -plow unattended-upgrades        # répondez « Oui » : mises à jour de sécurité automatiques
$ ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw --force enable

# Compte qui fait tourner le site (sans mot de passe, sans droits d'administration)
$ adduser --disabled-password --gecos "" refit
$ mkdir -p /home/refit/.ssh && cp /root/.ssh/authorized_keys /home/refit/.ssh/
$ chown -R refit:refit /home/refit/.ssh && chmod 700 /home/refit/.ssh

# Seul droit accordé : redémarrer le site
$ echo 'refit ALL=(root) NOPASSWD: /usr/bin/systemctl restart refit-surface' > /etc/sudoers.d/refit
$ chmod 440 /etc/sudoers.d/refit

# Connexion par clé uniquement (plus de mot de passe)
$ sed -i 's/^#\?PasswordAuthentication.*/PasswordAuthentication no/' /etc/ssh/sshd_config
$ systemctl restart ssh
```

> Vérifiez dans une **autre** fenêtre que `ssh root@ADRESSE_IP` fonctionne encore avant de fermer la première.

## 4. Installer Node.js 24 et Caddy

```
$ curl -fsSL https://deb.nodesource.com/setup_24.x -o nodesource_setup.sh
$ bash nodesource_setup.sh && apt install -y nodejs
$ node -v                                            # doit afficher v24.x

$ apt install -y debian-keyring debian-archive-keyring apt-transport-https
$ curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
$ curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | tee /etc/apt/sources.list.d/caddy-stable.list
$ chmod o+r /usr/share/keyrings/caddy-stable-archive-keyring.gpg /etc/apt/sources.list.d/caddy-stable.list
$ apt update && apt install -y caddy
```

## 5. Récupérer le code (dépôt privé)

```
$ su - refit
$ ssh-keygen -t ed25519 -f ~/.ssh/github -N ""
$ cat ~/.ssh/github.pub
```

Copiez la ligne affichée dans GitHub : dépôt **refit-surface → Settings → Deploy keys → Add deploy key**
(laissez **« Allow write access » décoché** : le serveur ne peut que lire).

```
$ printf 'Host github.com\n  IdentityFile ~/.ssh/github\n  IdentitiesOnly yes\n' > ~/.ssh/config
$ git clone git@github.com:arthurrrbt/refit-surface.git ~/app
```

## 6. Les clés du site

**PC** — envoyez votre fichier de configuration sur le serveur :

```
scp C:\dev\refit-surface\.env.local refit@ADRESSE_IP:/home/refit/app/.env.production
```

Sur le serveur (toujours en tant que `refit`) :

```
$ cd ~/app
$ echo 'CLIENT_IP_HEADER=x-real-ip' >> .env.production
$ chmod 600 .env.production
```

`CLIENT_IP_HEADER` est indispensable : sans lui, la limitation de débit lirait une adresse IP falsifiable.

## 7. Construire et lancer le site

```
$ exit                                               # retour en root
$ cp /home/refit/app/deploy/refit-surface.service /etc/systemd/system/
$ systemctl daemon-reload
$ su - refit -c '~/app/deploy/deploy.sh'             # construit le site (quelques minutes)
$ systemctl enable --now refit-surface
$ curl -I http://127.0.0.1:3000/                     # doit répondre 200
```

## 8. HTTPS et nom de domaine

```
$ cp /home/refit/app/deploy/Caddyfile /etc/caddy/Caddyfile
$ systemctl reload caddy
```

Chez IONOS (**Domaines & SSL → refitsurface.fr → DNS**) :

| Type | Nom | Valeur |
|---|---|---|
| A | `@` | ADRESSE_IP (remplace l'enregistrement de la page d'attente) |
| A | `www` | ADRESSE_IP |
| AAAA | `@` et `www` | adresse IPv6 du serveur, si IONOS en fournit une (sinon supprimez les AAAA existants) |

Ne touchez pas aux enregistrements **MX** ni à ceux de **Resend**.
Dès que le DNS pointe vers le serveur (quelques minutes à quelques heures), Caddy obtient le certificat tout seul.

## 9. Vérifications

**PC**, dans le dossier du projet :

```
$env:SECURITY_BASE_URL="https://www.refitsurface.fr"; npm run test:security
```

Puis : une demande de devis test, une connexion au back-office, un envoi de photo de chantier.
Les agents IA ne tournent pas sur le serveur : ce sont des tâches planifiées de l'application Claude, sur votre PC.

## 10. Quitter Vercel

Une fois tout vérifié : Vercel → projet → **Settings → Delete Project** (efface aussi les clés stockées chez Vercel).

---

## Mettre le site à jour

Après chaque modification publiée sur GitHub :

```
ssh refit@ADRESSE_IP "~/app/deploy/deploy.sh"
```

## Service de détourage du simulateur (facultatif)

Repère les surfaces des photos du simulateur avec deux modèles libres (Grounding DINO + SAM 2.1, licence Apache 2.0),
sur le processeur du serveur, sans API ni carte graphique : environ 20 s par photo, une photo à la fois, la photo est
gardée en mémoire puis oubliée. Sans ce service, le simulateur garde son analyse dans le navigateur.

Installation (une fois), depuis votre PC :

```
ssh refit@ADRESSE_IP "bash ~/app/services/detourage/installer.sh"
ssh -t ubuntu@ADRESSE_IP "sudo cp /home/refit/app/deploy/refit-detourage.service /etc/systemd/system/ && sudo systemctl daemon-reload && sudo systemctl enable --now refit-detourage"
ssh refit@ADRESSE_IP "echo DETOURAGE_URL=http://127.0.0.1:8100 >> ~/app/.env.production && ~/app/deploy/deploy.sh"
```

Après une modification de `services/detourage/` : relancer `installer.sh` puis `sudo systemctl restart refit-detourage`.
Vérifier : `curl -s 127.0.0.1:8100/sante` (sur le serveur) et `journalctl -u refit-detourage -n 30`.

## En cas de problème

| Symptôme | Commande |
|---|---|
| Le site ne répond pas | `journalctl -u refit-surface -n 50` |
| Problème de certificat / HTTPS | `journalctl -u caddy -n 50` |
| Redémarrer le site | `sudo systemctl restart refit-surface` |
| Le simulateur n'utilise plus le serveur | `journalctl -u refit-detourage -n 50` puis `sudo systemctl restart refit-detourage` |

## Entretien

- Les **mises à jour de sécurité** s'installent seules ; redémarrez le serveur une fois par mois (`reboot`).
- Les **sauvegardes** concernent Supabase (base et fichiers), pas le serveur : il se reconstruit à l'identique avec ce guide.
- Ne modifiez jamais le code directement sur le serveur : passez par GitHub, puis `deploy.sh`.
