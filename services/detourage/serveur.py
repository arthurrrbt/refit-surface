"""Service de détourage du simulateur REFIT.

Écoute uniquement sur la machine elle-même (127.0.0.1) : seul le site Next.js, sur le même serveur, peut l'appeler
(route /api/simulateur/detourage, qui limite le nombre d'appels par visiteur).

  POST /detourer?piece=cuisine   corps : la photo en JPEG (1024 px de côté au plus)
  → 200 {"zones": [...], "dureeMs": 18500}     contours des surfaces (voir detourer.vers_zones)
  → 503 {"erreur": "occupe"}                     une photo est déjà en cours : le simulateur garde son propre résultat
  GET /sante                                     → 200 {"ok": true} quand les modèles sont chargés

La photo n'est jamais écrite sur le disque : elle reste en mémoire le temps du calcul, puis elle est oubliée.
Une seule photo à la fois, pour ne pas ralentir le site qui tourne sur le même serveur.
"""

from __future__ import annotations

import io
import json
import os
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

from PIL import Image, ImageOps

from detourer import VOCABULAIRES, Detoureur, vers_zones

HOTE = "127.0.0.1"
PORT = int(os.environ.get("DETOURAGE_PORT", "8100"))
TAILLE_MAX = 4 * 1024 * 1024  # octets
COTE_MAX = 1024
Image.MAX_IMAGE_PIXELS = 16_000_000  # protège contre les images « bombes » (dimensions démesurées)

detoureur: Detoureur | None = None
verrou = threading.Lock()


class Gestionnaire(BaseHTTPRequestHandler):
    server_version = "refit-detourage"
    sys_version = ""

    def repondre(self, code: int, corps: dict) -> None:
        donnees = json.dumps(corps, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(donnees)))
        self.end_headers()
        self.wfile.write(donnees)

    def do_GET(self) -> None:
        if urlparse(self.path).path == "/sante":
            self.repondre(200 if detoureur else 503, {"ok": detoureur is not None})
        else:
            self.repondre(404, {"erreur": "introuvable"})

    def do_POST(self) -> None:
        url = urlparse(self.path)
        if url.path != "/detourer":
            return self.repondre(404, {"erreur": "introuvable"})
        piece = parse_qs(url.query).get("piece", ["cuisine"])[0]
        if piece not in VOCABULAIRES:
            piece = "cuisine"
        taille = int(self.headers.get("Content-Length") or 0)
        if not 0 < taille <= TAILLE_MAX:
            return self.repondre(413, {"erreur": "taille"})
        corps = self.rfile.read(taille)
        if detoureur is None:
            return self.repondre(503, {"erreur": "demarrage"})
        if not verrou.acquire(blocking=False):
            return self.repondre(503, {"erreur": "occupe"})
        try:
            debut = time.perf_counter()
            try:
                brute = Image.open(io.BytesIO(corps), formats=["JPEG"])
                if max(brute.size) > 8000:
                    raise ValueError("photo trop grande")
                image = ImageOps.exif_transpose(brute).convert("RGB")
            except Exception:
                return self.repondre(400, {"erreur": "image"})
            image.thumbnail((COTE_MAX, COTE_MAX), Image.LANCZOS)
            res = detoureur.detourer(image, piece)
            zones = vers_zones(res, image)
            duree = round((time.perf_counter() - debut) * 1000)
            self.log_message("piece=%s zones=%d duree=%dms", piece, len(zones), duree)
            self.repondre(200, {"zones": zones, "piece": piece, "dureeMs": duree})
        except Exception as e:  # le simulateur retombe sur son propre résultat : on journalise et on répond proprement
            self.log_message("erreur : %s", e)
            self.repondre(500, {"erreur": "calcul"})
        finally:
            del corps
            verrou.release()

    def log_message(self, format: str, *args) -> None:  # pas d'adresse IP dans les journaux
        print(time.strftime("%Y-%m-%d %H:%M:%S"), format % args, flush=True)


def main() -> None:
    global detoureur
    serveur = ThreadingHTTPServer((HOTE, PORT), Gestionnaire)
    print(f"Détourage : chargement des modèles…", flush=True)
    detoureur = Detoureur(
        os.environ.get("DETOURAGE_DINO", "IDEA-Research/grounding-dino-base"),
        os.environ.get("DETOURAGE_SAM", "facebook/sam2.1-hiera-base-plus"),
        fils=int(os.environ.get("DETOURAGE_FILS", "4")),
        cote_dino=int(os.environ.get("DETOURAGE_COTE_DINO", "640")),
    )
    print(f"Détourage prêt en {detoureur.chargement:.0f} s sur http://{HOTE}:{PORT}", flush=True)
    serveur.serve_forever()


if __name__ == "__main__":
    main()
