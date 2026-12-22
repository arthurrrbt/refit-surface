"""Détourage côté serveur pour le simulateur REFIT (service serveur.py, sur le VPS).

Deux modèles libres (Apache 2.0), sur processeur, sans carte graphique ni API :
  1. Grounding DINO lit des mots (« kitchen cabinet », « wall »…) et encadre chaque élément trouvé ;
  2. SAM 2.1 transforme chaque cadre en contour exact, au pixel près.
On regroupe ensuite les contours par surface du simulateur (façades, crédence, murs…), en retirant
des murs tout ce qui n'en est pas (sol, plafond, fenêtres, placards…).
"""

from __future__ import annotations

import time
from dataclasses import dataclass, field

import cv2
import numpy as np
import torch
from PIL import Image
from scipy import ndimage
from transformers import (
    AutoModelForZeroShotObjectDetection,
    AutoProcessor,
    Sam2Model,
    Sam2Processor,
)

# Ce que Grounding DINO doit chercher selon la pièce choisie par le client, et la surface du simulateur à laquelle
# chaque mot correspond. « None » = jamais proposé au client et retiré des autres surfaces (sol, plafond, personnes,
# sièges, plantes…). Les mots restent en anglais : c'est la langue dans laquelle le modèle a appris.
_JAMAIS = {"floor": None, "ceiling": None, "person": None, "plant": None}
VOCABULAIRES: dict[str, dict[str, str | None]] = {
    "cuisine": {
        "kitchen cabinet door": "facades", "base cabinet": "facades", "cupboard": "facades", "drawer": "facades", "backsplash": "credence",
        "countertop": "plan-de-travail", "kitchen island": "ilot", "door": "portes", "window": "vitrage",
        "refrigerator": "electromenager", "oven": "electromenager", "range hood": "electromenager", **_JAMAIS,
    },
    "salle-de-bain": {
        "bathroom cabinet": "facades", "vanity unit": "mobilier", "door": "portes", "window": "vitrage",
        "mirror": None, "bathtub": None, "shower": None, "toilet": None, "sink": None, **_JAMAIS,
    },
    "salon": {
        "cabinet": "mobilier", "sideboard": "mobilier", "shelf": "etageres", "table": "mobilier", "door": "portes",
        "window": "vitrage", "sofa": None, "armchair": None, "rug": None, "television": None, **_JAMAIS,
    },
    "chambre": {
        "wardrobe door": "facades", "headboard": "tete-de-lit", "chest of drawers": "mobilier", "nightstand": "mobilier",
        "door": "portes", "window": "vitrage", "bed": None, "pillow": None, "rug": None, **_JAMAIS,
    },
    "entree": {
        "cabinet": "facades", "shoe cabinet": "mobilier", "door": "portes", "window": "vitrage", "coat": None, **_JAMAIS,
    },
    "commerce": {
        "bar counter": "mobilier", "reception desk": "mobilier", "counter": "mobilier", "column": "murs",
        "cabinet": "facades", "door": "portes", "window": "vitrage", "table": None, "chair": None, "stool": None,
        "lamp": None, **_JAMAIS,
    },
    "bateau": {
        "cabinet door": "facades", "locker": "facades", "countertop": "plan-de-travail", "table": "mobilier",
        "bulkhead": "murs", "door": "portes", "porthole": "vitrage", "hatch": "vitrage", "window": "vitrage",
        "cushion": None, "seat": None, **_JAMAIS,
    },
}
VOCABULAIRE = VOCABULAIRES["cuisine"]
# Les murs sont cherchés à part : noyés parmi les autres mots, Grounding DINO ne les voit presque jamais.
MOTS_MURS = ["wall"]
# Seuils de confiance propres à certains mots (une tache de soleil ressemble vite à une fenêtre).
SEUILS = {"window": 0.42, "backsplash": 0.22}
SEUIL_DEFAUT = 0.3
# Surfaces « minces » : SAM a tendance à prendre tout le meuble du dessous ; on choisit parmi ses propositions
# celle qui empiète le moins sur les éléments déjà détourés (façades, électroménager…).
MINCES = {"plan-de-travail", "credence"}

# En cas de chevauchement, la surface la plus précise l'emporte (une façade posée devant un mur reste une façade).
PRIORITE = ["vitrage", "electromenager", "plan-de-travail", "credence", "facades", "tete-de-lit", "etageres", "ilot", "mobilier", "portes", "murs"]

COULEURS = {
    "facades": (0, 180, 239),
    "credence": (255, 170, 0),
    "plan-de-travail": (230, 60, 60),
    "ilot": (160, 90, 230),
    "murs": (60, 200, 110),
    "portes": (240, 220, 60),
    "vitrage": (120, 200, 255),
    "electromenager": (150, 150, 150),
    "mobilier": (255, 120, 200),
    "etageres": (200, 160, 90),
    "tete-de-lit": (90, 120, 255),
    "exclu": (40, 40, 40),
}


@dataclass
class Resultat:
    surfaces: dict[str, np.ndarray]  # masque booléen par surface du simulateur
    exclu: np.ndarray  # sol, plafond…
    detections: list[dict] = field(default_factory=list)
    temps: dict[str, float] = field(default_factory=dict)


class Detoureur:
    def __init__(self, dino_id: str, sam_id: str, fils: int = 4, cote_dino: int = 800):
        self.cote_dino = cote_dino
        torch.set_num_threads(fils)
        t = time.perf_counter()
        self.dino_proc = AutoProcessor.from_pretrained(dino_id)
        self.dino = AutoModelForZeroShotObjectDetection.from_pretrained(dino_id).eval()
        self.sam_proc = Sam2Processor.from_pretrained(sam_id)
        self.sam = Sam2Model.from_pretrained(sam_id).eval()
        self.chargement = time.perf_counter() - t

    @torch.inference_mode()
    def detecter(self, image: Image.Image, mots: list[str], seuil: float = 0.3, cote: int | None = None, vocabulaire: dict | None = None) -> list[dict]:
        cote = cote or self.cote_dino
        entrees = self.dino_proc(images=image, text=[mots], return_tensors="pt", size={"shortest_edge": cote, "longest_edge": int(cote * 1.667)})
        sorties = self.dino(**entrees)
        res = self.dino_proc.post_process_grounded_object_detection(
            sorties, entrees.input_ids, threshold=min([seuil, *SEUILS.values()]), text_threshold=0.25,
            target_sizes=[image.size[::-1]], text_labels=[mots],
        )[0]
        detections = []
        for boite, score, mot in zip(res["boxes"].tolist(), res["scores"].tolist(), res["text_labels"]):
            surface = "murs" if mots == MOTS_MURS else associer(mot, vocabulaire or VOCABULAIRE)
            if surface == "?" or score < SEUILS.get(mot.strip(), seuil):
                continue
            detections.append({"mot": mot, "surface": surface, "score": round(score, 3), "boite": [round(v) for v in boite]})
        return detections

    @torch.inference_mode()
    def contours(self, image: Image.Image, detections: list[dict]) -> None:
        """Ajoute à chaque détection son contour (« masque ») et la note de confiance de SAM."""
        entrees = self.sam_proc(images=image, input_boxes=[[d["boite"] for d in detections]], return_tensors="pt")
        emb = self.sam.get_image_embeddings(entrees["pixel_values"])  # la photo n'est lue qu'une fois
        sorties = self.sam(image_embeddings=emb, input_boxes=entrees["input_boxes"], multimask_output=False)
        masques = self.sam_proc.post_process_masks(sorties.pred_masks, entrees["original_sizes"])[0][:, 0].numpy().astype(bool)
        for d, m, q in zip(detections, masques, sorties.iou_scores[0, :, 0].tolist()):
            d["masque"], d["qualite"] = m, round(q, 3)
        minces = [i for i, d in enumerate(detections) if d["surface"] in MINCES]
        if not minces:
            return
        # Pour un plan de travail ou une crédence, SAM propose 3 contours (partie, élément, ensemble). On compare ces
        # 3 propositions et le contour simple : on garde celui qui couvre le plus de surface propre en empiétant le
        # moins sur les éléments déjà reconnus (chaque pixel empiété compte double).
        autres = np.zeros_like(masques[0])
        for d in detections:
            if d["surface"] not in MINCES and d["surface"] not in (None, "murs") and d["qualite"] >= 0.5:
                autres |= d["masque"]
        sorties = self.sam(image_embeddings=emb, input_boxes=entrees["input_boxes"][:, minces], multimask_output=True)
        multi = self.sam_proc.post_process_masks(sorties.pred_masks, entrees["original_sizes"])[0].numpy().astype(bool)
        for j, i in enumerate(minces):
            notes = sorties.iou_scores[0, j].tolist()
            candidats = [(detections[i]["masque"], detections[i]["qualite"])]
            candidats += [(multi[j, k], round(notes[k], 3)) for k in range(3) if notes[k] >= 0.6]
            m, q = max(candidats, key=lambda c: int((c[0] & ~autres).sum()) - 2 * int((c[0] & autres).sum()))
            detections[i]["masque"], detections[i]["qualite"] = m, q

    def detourer(self, image: Image.Image, piece: str = "cuisine") -> Resultat:
        temps = {}
        vocabulaire = VOCABULAIRES.get(piece, VOCABULAIRES["cuisine"])
        t = time.perf_counter()
        detections = self.detecter(image, list(vocabulaire), seuil=SEUIL_DEFAUT, vocabulaire=vocabulaire)
        temps["reconnaissance"] = time.perf_counter() - t
        t = time.perf_counter()
        detections = dedoublonner(detections + self.detecter(image, MOTS_MURS, seuil=0.25, cote=448))  # un mur est grand : une photo réduite suffit
        temps["murs"] = time.perf_counter() - t

        h, w = image.size[1], image.size[0]
        surfaces = {s: np.zeros((h, w), bool) for s in PRIORITE}
        exclu = np.zeros((h, w), bool)
        if detections:
            t = time.perf_counter()
            self.contours(image, detections)
            temps["contours"] = time.perf_counter() - t
            for d in detections:
                m = d.pop("masque")
                if d["qualite"] < 0.5:  # SAM lui-même doute de ce contour : on l'écarte
                    continue
                if d["surface"] is None:
                    exclu |= m
                else:
                    surfaces[d["surface"]] |= m

        t = time.perf_counter()
        if surfaces["plan-de-travail"].any():
            pdt, dessous = separer_dessus(np.asarray(image.convert("RGB")), surfaces["plan-de-travail"])
            surfaces["plan-de-travail"] = pdt
            if piece in ("cuisine", "bateau"):
                surfaces["facades"] |= dessous
            surfaces["plan-de-travail"] = prolonger(np.asarray(image.convert("RGB")), surfaces["plan-de-travail"], surfaces["facades"])
        surfaces, exclu = arbitrer(surfaces, exclu)
        temps["nettoyage"] = time.perf_counter() - t
        return Resultat(surfaces=surfaces, exclu=exclu, detections=detections, temps=temps)


def separer_dessus(rgb: np.ndarray, m: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Un plan de travail est d'une seule matière. Si son contour en mélange deux très différentes (dessus blanc +
    portes noires), on garde celle du dessus comme plan de travail et on rend l'autre (le meuble du dessous)."""
    ys, xs = np.nonzero(m)
    px = rgb[ys, xs].astype(np.float32)
    centres = np.percentile(px, [15, 85], axis=0)  # départ : une teinte sombre et une claire
    for _ in range(8):  # k-moyennes à 2 groupes
        groupe = np.argmin(((px[:, None] - centres[None]) ** 2).sum(-1), axis=1)
        centres = np.stack([px[groupe == g].mean(0) if (groupe == g).any() else centres[g] for g in (0, 1)])
    part = np.bincount(groupe, minlength=2) / len(groupe)
    if np.linalg.norm(centres[0] - centres[1]) < 120 or part.min() < 0.15:
        return m, np.zeros_like(m)  # une seule matière (un évier inox ne compte pas) : rien à séparer
    # Le dessus est la matière qu'on rencontre en premier en descendant chaque colonne (vote sur toutes les colonnes) :
    # la moyenne des hauteurs tromperait, un plan de travail vu en perspective descendant parfois très bas.
    ordre = np.lexsort((ys, xs))
    premiers = np.r_[True, xs[ordre][1:] != xs[ordre][:-1]]
    haut = int(np.bincount(groupe[ordre][premiers], minlength=2).argmax())
    dessus = np.zeros_like(m)
    dessus[ys[groupe == haut], xs[groupe == haut]] = True
    dessus = ndimage.binary_opening(dessus, iterations=2)
    return dessus, m & ~dessus


def prolonger(rgb: np.ndarray, pdt: np.ndarray, voisins: np.ndarray, ecart: float = 38) -> np.ndarray:
    """Le contour d'un placard déborde parfois sur le plan de travail posé dessus : on rend au plan de travail les
    pixels voisins de la même couleur que lui (en restant collé à lui, de proche en proche)."""
    if not pdt.any():
        return pdt
    px = rgb.astype(np.float32)
    teinte = np.median(px[pdt], axis=0)
    proche = voisins & (np.linalg.norm(px - teinte, axis=-1) < ecart)
    return pdt | ndimage.binary_propagation(pdt, mask=pdt | proche)


def dedoublonner(dets: list[dict]) -> list[dict]:
    """Le même placard trouvé comme « tiroir » et comme « porte » : un seul cadre suffit (le plus sûr)."""
    garde: list[dict] = []
    for d in sorted(dets, key=lambda d: -d["score"]):
        if not any(g["surface"] == d["surface"] and iou(g["boite"], d["boite"]) > 0.8 for g in garde):
            garde.append(d)
    return garde


def iou(a, b) -> float:
    x = max(0, min(a[2], b[2]) - max(a[0], b[0]))
    y = max(0, min(a[3], b[3]) - max(a[1], b[1]))
    inter = x * y
    return inter / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter + 1e-9)


def associer(mot: str, vocabulaire: dict[str, str | None]) -> str | None:
    """Grounding DINO renvoie parfois un morceau de phrase (« cabinet door ») : on le rattache au mot le plus proche."""
    mot = mot.strip().lower()
    if mot in vocabulaire:
        return vocabulaire[mot]
    candidats = [m for m in vocabulaire if mot in m or m in mot]
    if not candidats:
        return "?"
    return vocabulaire[max(candidats, key=len)]


def arbitrer(surfaces: dict[str, np.ndarray], exclu: np.ndarray) -> tuple[dict[str, np.ndarray], np.ndarray]:
    """Un pixel n'appartient qu'à une seule surface ; sol et plafond ne sont jamais proposés."""
    deja = exclu.copy()
    propres = {}
    for s in PRIORITE:
        m = surfaces[s] & ~deja
        m = nettoyer(m, aire_min=int(0.002 * m.size))
        propres[s] = m
        deja |= m
    return {s: m for s, m in propres.items() if m.any()}, exclu


def nettoyer(m: np.ndarray, aire_min: int) -> np.ndarray:
    """Retire les miettes et bouche les petits trous (poignées, reflets) pour un contour net."""
    if not m.any():
        return m
    etiquettes, n = ndimage.label(m)
    if n:
        aires = ndimage.sum(m, etiquettes, range(1, n + 1))
        garder = np.isin(etiquettes, 1 + np.flatnonzero(aires >= aire_min))
        m = garder
    trous, n = ndimage.label(~m)
    if n:
        aires = ndimage.sum(~m, trous, range(1, n + 1))
        petits = np.isin(trous, 1 + np.flatnonzero(aires < aire_min // 2))
        m = m | petits
    return m


def superposer(image: Image.Image, res: Resultat) -> Image.Image:
    base = np.asarray(image.convert("RGB")).astype(np.float32)
    sortie = base.copy()
    for s, m in [*res.surfaces.items(), ("exclu", res.exclu & ~np.any(list(res.surfaces.values()) or [res.exclu & False], axis=0))]:
        c = np.array(COULEURS[s], np.float32)
        a = 0.75 if s == "exclu" else 0.5
        sortie[m] = sortie[m] * (1 - a) + c * a
        # liseré pour bien voir la précision du contour
        bord = m & ~ndimage.binary_erosion(m, iterations=2)
        sortie[bord] = c
    return Image.fromarray(sortie.clip(0, 255).astype(np.uint8))


def vers_zones(res: Resultat, image: Image.Image) -> list[dict]:
    """Surfaces → zones du simulateur : contours en coordonnées relatives (0 à 1), remplissage pair-impair
    (un contour intérieur fait un trou), couleur moyenne actuelle et part de la photo couverte."""
    w, h = image.size
    rgb = np.asarray(image.convert("RGB"))
    aire_min = 0.001 * w * h
    zones = []
    for surface, m in res.surfaces.items():
        contours, _ = cv2.findContours(m.astype(np.uint8), cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE)
        polygones = []
        for c in contours:
            if cv2.contourArea(c) < aire_min:
                continue
            c = cv2.approxPolyDP(c, 1.2, True)[:, 0]
            if len(c) >= 3:
                polygones.append([{"x": round(float(x) / w, 4), "y": round(float(y) / h, 4)} for x, y in c])
        if not polygones:
            continue
        scores = [d["score"] for d in res.detections if d["surface"] == surface and d.get("qualite", 0) >= 0.5]
        couleur = rgb[m].mean(0).round().astype(int)
        zones.append({
            "type": surface,
            "polygones": polygones,
            "aire": round(float(m.mean()), 4),
            "confiance": round(min(0.95, 0.55 + max(scores, default=0.3)), 2),
            "couleur": "#%02x%02x%02x" % tuple(couleur),
        })
    return sorted(zones, key=lambda z: -z["aire"])
