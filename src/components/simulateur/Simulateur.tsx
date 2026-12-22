"use client";

import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Brush,
  CalendarCheck,
  Check,
  CircleCheck,
  Columns3,
  Download,
  Eraser,
  Expand,
  ImageUp,
  Info,
  LoaderCircle,
  ShieldCheck,
  MousePointerClick,
  Plus,
  Shrink,
  Trash2,
  Undo2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getFinition, referenceFinition } from "@/content/simulateur/finitions";
import { LIBELLES, PIECES, SURFACES_PAR_PIECE, quadZone } from "@/lib/simulateur/analyse";
import { detourageEnvisageable, detoureur, type EtatDetourage } from "@/lib/simulateur/detoureur";
import { exemples, type ExempleSimulateur } from "@/lib/simulateur/exemples";
import { moteur, NOM_MOTEUR } from "@/lib/simulateur/moteur";
import { chargerPhoto, ErreurPhoto, libererCanevas } from "@/lib/simulateur/photo";
import { enregistrerProjet } from "@/lib/simulateur/projet";
import type { CoucheDemande, ImageRGBA, ResultatAnalyse, ResultatRendu } from "@/lib/simulateur/protocole";
import type { Controle } from "@/lib/simulateur/controle";
import { finitionsPour, suggerer } from "@/lib/simulateur/suggestions";
import { ATTENTE_MAX_SERVEUR_MS, detourerSurServeur, versJpeg, zonePrincipale } from "@/lib/simulateur/serveur";
import { calculInterrompu, choixPhotoInterrompu, noterCalcul, pageQuittee, signalerIncident } from "@/lib/simulateur/incident";
import { deposerPhoto, oublierPhoto, purgerPhotoPerimee, reprendrePhoto } from "@/lib/simulateur/transfert";
import type { CarteParcelles, Piece, PieceDetouree, Point, SurfaceType, Zone } from "@/lib/simulateur/types";
import { formeGrille, grilleZone, niveauParDefaut, repartir } from "@/lib/simulateur/zones";
import { AvantApres } from "./AvantApres";
import { CarteSurfaces, type ActionPoint, type ModeRetouche } from "./CarteSurfaces";
import { ChoixFinition } from "./ChoixFinition";
import { EtapePhoto } from "./EtapePhoto";
import { Pastille } from "./Pastille";

type Etape = "photo" | "analyse" | "surfaces" | "finitions" | "rendu" | "resultat";
/** Origine des surfaces : analyse du navigateur, contours du serveur REFIT, ou exemple préparé */
type Source = "navigateur" | "serveur" | "exemples";

const ETAPES: { id: Etape; nom: string }[] = [
  { id: "photo", nom: "Photo" },
  { id: "surfaces", nom: "Surfaces" },
  { id: "finitions", nom: "Finitions" },
  { id: "resultat", nom: "Résultat" },
];

const DUREE_MIN_ANALYSE = 900;
/** Adresse du simulateur réécrite seulement s'il est affiché : jamais sur une autre page quittée entre-temps. */
function remplacerAdresse(adresse: string) {
  if (location.pathname === "/simulateur") history.replaceState(null, "", adresse);
}

const MESSAGE_MEMOIRE =
  "Votre appareil a manqué de mémoire pendant l'analyse et a rechargé la page. Fermez quelques onglets ou applications, puis réessayez, ou choisissez une photo plus légère (une capture d'écran de la photo convient).";
const MESSAGE_PRISE_DE_VUE =
  "Votre téléphone a rechargé la page pendant la prise de vue. Prenez la photo avec l'appareil photo du téléphone, puis choisissez-la ici dans vos photos.";
/** Étapes affichées pendant le détourage sur le serveur (quelques secondes chacune) */
const ETAPES_SERVEUR = [
  "Repérage des placards, des murs et des plans de travail",
  "Tracé des contours au pixel près",
  "Séparation du plan de travail, de la crédence et des façades",
  "Mise à l'écart du sol, du plafond et des objets posés",
  "Vérification de chaque surface",
];
/** Durée minimale de l'écran de calcul : le temps de lire quelques étapes, sans faire attendre pour rien */
const DUREE_MIN_RENDU = 3000;
// Une surface de l'analyse passe en « contour précis » si les éléments de la segmentation automatique qui lui reviennent
// en recouvrent au moins cette part ; sinon elle reste telle que l'analyse l'a trouvée.
const COUVERTURE_MIN = 0.5;

// Images calculées gardées en mémoire avec leur adresse blob: (la politique de sécurité du site interdit fetch("blob:…"))
const images = new Map<string, Blob>();

/** Pixels → adresse d'image affichable (JPEG). */
function versUrl(img: ImageRGBA): Promise<string> {
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0);
  return new Promise((ok, ko) =>
    c.toBlob((b) => {
      libererCanevas(c);
      if (!b) return ko(new Error("Image illisible"));
      const url = URL.createObjectURL(b);
      images.set(url, b);
      ok(url);
    }, "image/jpeg", 0.9),
  );
}

function liberer(url: string) {
  URL.revokeObjectURL(url);
  images.delete(url);
}

async function versDataUrl(url: string): Promise<string> {
  const blob = images.get(url);
  if (!blob) throw new Error("Image introuvable");
  return new Promise((ok, ko) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => ko(r.error);
    r.readAsDataURL(blob);
  });
}

/** Copie d'un objet sans une de ses clés. */
const sans = (o: Record<string, string>, cle: string) => Object.fromEntries(Object.entries(o).filter(([k]) => k !== cle));

const doux = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth") as ScrollBehavior;

/** La surface a-t-elle une forme (contour détouré, parcelles ou contours) ? */
const aUneForme = (z: Zone) => Boolean(z.detoure?.pieces.some((p) => !p.retire) || z.parcelles?.length || z.polygones?.length);

/** Perspective et étendue d'une surface recalculées d'après ses cases (inchangées si elle est vide). */
function avecForme(z: Zone, carte: CarteParcelles): Zone {
  const g = grilleZone(carte, z);
  if (!g.some((v) => v === 1)) return z;
  return { ...z, ...formeGrille(g, carte.largeur, carte.hauteur) };
}

const nomZone = (z: Zone) => z.nom ?? LIBELLES[z.type];

const plusUn = (v: Record<string, number>, ids: string[]) =>
  Object.fromEntries([...Object.entries(v), ...ids.map((id) => [id, (v[id] ?? 0) + 1])]);

export function Simulateur() {
  const router = useRouter();
  const haut = useRef<HTMLDivElement>(null);
  const [etape, setEtape] = useState<Etape>("photo");
  const [erreur, setErreur] = useState<string | null>(null);
  const [progres, setProgres] = useState({ texte: "", part: 0 });
  const [photo, setPhoto] = useState<{ url: string; largeur: number; hauteur: number } | null>(null);
  const [analyse, setAnalyse] = useState<ResultatAnalyse | null>(null);
  const [source, setSource] = useState<Source>("navigateur");
  const [piece, setPiece] = useState<Piece>("cuisine");
  const [zones, setZones] = useState<Zone[]>([]);
  const [versions, setVersions] = useState<Record<string, number>>({});
  const [zoneActive, setZoneActive] = useState<string | null>(null);
  const [mode, setMode] = useState<ModeRetouche>("selection");
  const [choix, setChoix] = useState<Record<string, string>>({});
  const [rendu, setRendu] = useState<{ url: string; cle: string; controles?: Controle[] } | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [precis, setPrecis] = useState<EtatDetourage>({ etat: "inactif" });
  // Détourages en cours (affinage automatique et touchers peuvent se chevaucher : le Worker les traite à la suite)
  const [nbDetourages, setNbDetourages] = useState(0);
  /** Avancement du découpage automatique de la photo (0 à 1), null hors découpage */
  const [decoupage, setDecoupage] = useState<number | null>(null);
  const detourageOccupe = nbDetourages > 0;
  const occuper = (delta: number) => setNbDetourages((n) => Math.max(0, n + delta));
  const generation = useRef(0);
  const touchees = useRef(new Set<string>());
  // Détourage précis : photo en cours (les réponses d'une photo précédente sont ignorées) et état de préparation
  const photoId = useRef(0);
  const precisPret = useRef(0);
  /** Envoi au serveur en cours (une photo) : annulé quand une autre photo démarre ou qu'on recommence. */
  const serveurArret = useRef<AbortController | null>(null);
  const derniereAnalyse = useRef<{ id: number; carte: CarteParcelles; zones: Zone[]; principale?: string } | null>(null);
  // Le visiteur a-t-il déjà choisi ou retouché une surface ? (sinon l'affinage peut encore changer la surface proposée)
  const aChoisi = useRef(false);

  const zone = zones.find((z) => z.id === zoneActive) ?? null;
  const choisirZone = (id: string) => {
    aChoisi.current = true;
    setZoneActive(id);
  };
  const zonesChoisies = zones.filter((z) => choix[z.id] && aUneForme(z));
  const zonesFormees = useMemo(() => zones.filter(aUneForme), [zones]);
  const detourageActif = precis.etat === "pret" && source !== "exemples";
  const dernierePiece = detourageActif ? zone?.detoure?.pieces.at(-1) : undefined;

  const aller = useCallback((e: Etape) => {
    setEtape(e);
    setMode("selection");
    const el = haut.current;
    // Remonte au début du simulateur si la barre d'étapes est passée sous l'en-tête (80 px)
    if (el && el.getBoundingClientRect().top < 80) el.scrollIntoView({ behavior: doux(), block: "start" });
  }, []);

  // ─── Détourage précis : la photo est découpée automatiquement en éléments (méthode « segment everything » de
  // SAM), puis chaque élément rejoint la surface de l'analyse qui en contient la majorité. Les objets posés devant une
  // surface (vaisselle, ustensiles) restent à part : ils ne sont pas habillés.
  const affinerZones = useCallback(async (id: number, carte: CarteParcelles, depart: Zone[], principale?: string) => {
    setNbDetourages((x) => x + 1);
    setDecoupage(0);
    try {
      const seg = await detoureur.segmenterTout((_, part) => photoId.current === id && setDecoupage(part));
      if (photoId.current !== id) return;
      const elements = seg.segments.map((e) => ({ logits: e.logits, point: e.point, couleur: e.couleur, aire: e.aire, grain: e.grain }));
      const { parZone, nouvelles, absorbees } = repartir(carte, depart, elements, seg.lw, seg.lh);
      const precises: Zone[] = [];
      for (const [k, r] of parZone) {
        if (r.couverture < COUVERTURE_MIN) continue; // pas assez sûr : on garde la surface de l'analyse
        const z = depart[k];
        const pieces: PieceDetouree[] = r.elements.map((e) => ({ point: e.point, masques: [e.logits], niveau: 0, retire: false }));
        const precise = avecForme({ ...z, parcelles: undefined, detoure: { pieces, lw: seg.lw, lh: seg.lh } }, carte);
        precises.push(precise);
        // Seulement si le visiteur n'a pas retouché cette surface entre-temps
        setZones((zs) => zs.map((x) => (x.id === z.id && x.parcelles === z.parcelles && !x.detoure ? { ...precise, type: x.type, nom: x.nom } : x)));
        setVersions((v) => plusUn(v, [z.id]));
      }
      // Matières différentes que l'analyse avait mêlées : chacune devient une surface à choisir
      const ajoutees = nouvelles.map((nv, i) => {
        const pieces: PieceDetouree[] = nv.elements.map((e) => ({ point: e.point, masques: [e.logits], niveau: 0, retire: false }));
        const base: Zone = { id: `a${id}-${i}`, type: "autre", detoure: { pieces, lw: seg.lw, lh: seg.lh }, quad: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }], aire: 0, confiance: 0.8 };
        return avecForme(base, carte);
      });
      if (ajoutees.length) setZones((zs) => [...zs, ...ajoutees]);
      const idsAbsorbees = absorbees.map((k) => depart[k].id);
      if (idsAbsorbees.length) setZones((zs) => zs.filter((x) => !(idsAbsorbees.includes(x.id) && !x.detoure)));
      // Surface proposée d'emblée : si elle a disparu ou n'a pas pu être détourée et que le visiteur n'a encore rien
      // choisi, on propose à la place la plus grande surface au contour précis (de même nature si possible)
      if (precises.length && !aChoisi.current) {
        const avant = depart.find((z) => z.id === principale);
        if (!precises.some((z) => z.id === principale)) {
          const memeNature = precises.filter((z) => z.type === avant?.type);
          const choix = (memeNature.length ? memeNature : precises).reduce((x, y) => (y.aire > x.aire ? y : x));
          setZoneActive((actuelle) => (actuelle === principale || idsAbsorbees.includes(actuelle ?? "") ? choix.id : actuelle));
        }
      } else if (idsAbsorbees.length) {
        setZoneActive((actuelle) => (idsAbsorbees.includes(actuelle ?? "") ? (precises[0]?.id ?? null) : actuelle));
      }
    } catch (e) {
      // Le détourage précis reste un plus : les surfaces de l'analyse restent utilisables
      console.warn("Découpage automatique indisponible :", e);
    } finally {
      if (photoId.current === id) {
        setNbDetourages((x) => Math.max(0, x - 1));
        setDecoupage(null);
      }
    }
  }, []);

  /** Lance l'affinage dès que l'analyse ET le détourage précis sont prêts pour la même photo. */
  const tenterAffinage = useCallback(
    (id: number) => {
      const d = derniereAnalyse.current;
      if (!d || d.id !== id || precisPret.current !== id) return;
      void affinerZones(id, d.carte, d.zones, d.principale);
    },
    [affinerZones],
  );

  // ─── Analyse d'une photo (fichier du visiteur ou exemple) ───
  const demarrer = useCallback(
    async (entree: File | ExempleSimulateur, depot?: string) => {
      const exemple = entree instanceof File ? null : entree;
      const id = ++photoId.current;
      // Envoi au serveur de la photo précédente : on cesse de l'attendre
      serveurArret.current?.abort();
      const arret = new AbortController();
      serveurArret.current = arret;
      derniereAnalyse.current = null;
      aChoisi.current = false;
      setErreur(null);
      setEnvoi(false);
      setDecoupage(null);
      setPhoto((ancienne) => {
        if (ancienne) liberer(ancienne.url);
        return null;
      });
      setEtape("analyse");
      setProgres({ texte: "Lecture de la photo", part: 0.04 });
      setNbDetourages(0);
      const debut = performance.now();
      // Photo du visiteur gardée en lieu sûr pendant l'analyse, et son identifiant dans l'adresse : si le téléphone
      // recharge la page (mémoire), l'analyse reprend toute seule. Effacée à la fin de l'analyse, réussie ou non.
      const idPhoto = exemple ? null : (depot ?? (await deposerPhoto(entree as File, true)));
      if (photoId.current === id) remplacerAdresse(idPhoto ? `/simulateur?photo=${idPhoto}` : "/simulateur");
      noterCalcul("analyse");
      const finir = () => {
        if (idPhoto) oublierPhoto(idPhoto);
        if (photoId.current !== id) return;
        noterCalcul(null);
        if (idPhoto) remplacerAdresse("/simulateur");
      };
      try {
        const p = await chargerPhoto(exemple ? exemple.photo.src : (entree as File));
        const url = await versUrl(p.grande); // avant le transfert des pixels au calcul en arrière-plan
        // Copie JPEG pour le détourage sur le serveur, elle aussi avant le transfert (photos du visiteur seulement)
        const jpeg = exemple ? null : await versJpeg(p.detourage).catch(() => null);
        setPhoto((ancienne) => {
          if (ancienne) liberer(ancienne.url);
          return { url, largeur: p.largeur, hauteur: p.hauteur };
        });

        // Détourage sur le serveur REFIT (≈ 20 s), lancé dès maintenant, EN MÊME TEMPS que l'analyse du navigateur :
        // le visiteur n'attend que le plus long des deux, pas leur somme. Pièce envoyée : la cuisine, celle que
        // l'analyse retient par défaut pour une photo de visiteur (voir etiqueter dans analyse.ts).
        const debutServeur = performance.now();
        const surServeur = jpeg ? detourerSurServeur(jpeg, "cuisine", arret.signal) : null;

        const r = await moteur.analyser(p.petite, p.grande, {
          piece: exemple?.piece,
          zonesFournies: exemple?.zones,
          progres: (texte, part) => setProgres({ texte, part }),
        });
        let a: ResultatAnalyse = exemple
          ? { ...r, moteur: "exemples", style: exemple.style, zonePrincipale: exemple.zonePrincipale, pieceDetectee: true }
          : r;
        // Détourage précis du navigateur (retouches au doigt, affinage si le serveur ne répond pas), lancé APRÈS
        // l'analyse pour ne pas lui prendre le processeur : il se prépare pendant l'attente du serveur.
        // Photos du visiteur seulement : les exemples ont des contours préparés.
        if (!exemple && detourageEnvisageable()) {
          setPrecis({ etat: "preparation", texte: "Préparation du détourage précis", part: 0 });
          detoureur
            .preparer(p.detourage, (texte, part) => photoId.current === id && setPrecis({ etat: "preparation", texte, part }))
            .then((r) => {
              if (photoId.current !== id) return;
              precisPret.current = id;
              setPrecis({ etat: "pret", dureeMs: r.dureeMs });
              tenterAffinage(id);
            })
            .catch((e: unknown) => {
              console.warn("Détourage précis indisponible :", e instanceof Error ? e.message : e);
              if (photoId.current === id) setPrecis({ etat: "indisponible", raison: "Détourage précis indisponible sur cet appareil : retouchez au doigt si besoin." });
            });
        } else setPrecis({ etat: "inactif" });
        // Réponse du serveur : si elle arrive à temps, ses contours remplacent ceux du navigateur.
        // Sinon (occupé, trop lent, hors ligne), on garde l'analyse du navigateur, sans message d'erreur.
        let viaServeur = false;
        if (surServeur && r.carte && photoId.current === id) {
          const carte = r.carte;
          const suivre = () => {
            const t = (performance.now() - debutServeur) / 1000;
            setProgres({ texte: ETAPES_SERVEUR[Math.min(ETAPES_SERVEUR.length - 1, Math.floor(t / 4.5))], part: 0.5 + 0.47 * Math.min(1, (t * 1000) / ATTENTE_MAX_SERVEUR_MS) });
          };
          suivre();
          const minuteur = setInterval(suivre, 500);
          try {
            const zs = await surServeur;
            if (zs && photoId.current === id) {
              const adoptees = (await moteur.adopter(zs)).map((z) => avecForme(z, carte));
              a = { ...r, moteur: "serveur", zones: adoptees, zonePrincipale: zonePrincipale(adoptees, r.piece) };
              viaServeur = true;
            }
          } catch {
            // L'analyse du navigateur reste valable
          } finally {
            clearInterval(minuteur);
          }
        }
        const reste = DUREE_MIN_ANALYSE - (performance.now() - debut);
        if (reste > 0) await new Promise((ok) => setTimeout(ok, reste));
        if (photoId.current !== id) return finir(); // analyse remplacée : sa copie de secours est effacée
        generation.current++;
        setAnalyse(a);
        setSource(exemple ? "exemples" : viaServeur ? "serveur" : "navigateur");
        setPiece(a.piece);
        setZones(a.zones);
        setVersions({});
        setChoix({});
        setRendu((ancien) => {
          if (ancien) liberer(ancien.url);
          return null;
        });
        setZoneActive(a.zonePrincipale ?? a.zones[0]?.id ?? null);
        aller("surfaces");
        finir();
        // Affinage par le découpage du navigateur : inutile quand les contours viennent déjà du serveur
        if (a.carte && !exemple && !viaServeur) {
          derniereAnalyse.current = { id, carte: a.carte, zones: a.zones, principale: a.zonePrincipale ?? a.zones[0]?.id };
          tenterAffinage(id);
        }
      } catch (e) {
        if (pageQuittee()) return; // rechargement en cours : la page suivante reprend l'analyse
        arret.abort();
        finir();
        if (!exemple) signalerIncident(e instanceof ErreurPhoto ? "lecture" : "analyse", e instanceof ErreurPhoto ? `${e.message} (${e.detail ?? "sans détail"})` : e instanceof Error ? `${e.name}: ${e.message}` : String(e));
        if (photoId.current !== id) return;
        setErreur(e instanceof ErreurPhoto ? e.message : "L'analyse n'a pas abouti. Essayez avec une autre photo, ou avec l'un des exemples.");
        setEtape("photo");
      }
    },
    [aller, tenterAffinage],
  );

  // Arrivée sur la page : photo déposée (?photo=identifiant, depuis l'accueil ou avant un rechargement), exemple demandé
  // (?exemple=cuisine-creme), ou page rechargée par le téléphone en plein calcul (repères de incident.ts).
  // L'effet tourne aussi quand la page, gardée en mémoire par Next, est réaffichée telle quelle : une adresse déjà
  // traitée est ignorée, et reprendrePhoto ne rend une photo qu'une fois (« deja »).
  const adresseTraitee = useRef<string | null>(null);
  useEffect(() => {
    let actif = true;
    const t = setTimeout(async () => {
      if (adresseTraitee.current === location.search) return;
      adresseTraitee.current = location.search;
      const params = new URLSearchParams(location.search);
      const interrompu = calculInterrompu();
      const idPhoto = params.get("photo");
      if (idPhoto) {
        const r = await reprendrePhoto(idPhoto, interrompu !== null);
        if (r.etat === "deja") return;
        if (r.etat === "finie") return remplacerAdresse("/simulateur");
        if (r.etat === "ok") {
          if (r.apresRechargement && interrompu) signalerIncident("plantage", `page rechargée pendant ${interrompu === "rendu" ? "le rendu" : "l'analyse"} : analyse reprise automatiquement`);
          // Photo reçue : analysée même si la page vient d'être quittée (elle n'est rendue qu'une fois)
          void demarrer(r.fichier, idPhoto);
          return;
        }
        if (!actif) return;
        if (r.etat === "rechargements") {
          setErreur(MESSAGE_MEMOIRE);
          signalerIncident("plantage", "page rechargée deux fois pendant l'analyse de la même photo : abandon");
        } else {
          setErreur("La photo n'a pas pu être transmise. Choisissez-la de nouveau ci-dessous.");
          signalerIncident("photo-perdue", `aucune photo reprise (${interrompu ? `page rechargée pendant ${interrompu}` : "envoi depuis l'accueil"})`);
        }
        // Adresse nettoyée : un rechargement plus tard ne redemande pas la photo
        remplacerAdresse("/simulateur");
        return;
      }
      purgerPhotoPerimee();
      if (!actif) return;
      if (interrompu) {
        setErreur(interrompu === "rendu" ? "Votre appareil a manqué de mémoire pendant le calcul du résultat et a rechargé la page. Fermez quelques onglets ou applications, puis réessayez." : MESSAGE_MEMOIRE);
        signalerIncident("plantage", `page rechargée pendant ${interrompu === "rendu" ? "le rendu" : "l'analyse"}`);
      } else if (choixPhotoInterrompu()) {
        setErreur(MESSAGE_PRISE_DE_VUE);
        signalerIncident("photo-perdue", "page rechargée pendant le choix de la photo (appareil photo)");
      }
      const ex = exemples.find((e) => e.id === params.get("exemple"));
      if (ex) void demarrer(ex); // l'adresse est nettoyée au démarrage (demarrer)
    }, 0);
    return () => {
      actif = false;
      clearTimeout(t);
    };
  }, [demarrer]);

  // ─── Rendu : calculé seulement à la demande (« Voir le résultat »), une fois surfaces et finitions choisies ───
  const couches = useCallback(
    (c: Record<string, string>): CoucheDemande[] =>
      zones
        .filter((z) => c[z.id] && aUneForme(z))
        // Surfaces détourées au toucher en dernier : elles passent devant, comme sur la carte des surfaces
        .sort((a, b) => Number(Boolean(a.detoure)) - Number(Boolean(b.detoure)))
        .map((z) => {
          const v = versions[z.id] ?? 0;
          const d = z.detoure;
          // Contour précis de Claude (exemples) tant que le visiteur ne l'a pas retouché, parcelles ensuite
          const polygones = v === 0 && z.polygones?.length ? z.polygones : undefined;
          return {
            cle: `${generation.current}-${z.id}-${v}`,
            quad: z.quad,
            finitionId: c[z.id],
            surface: z.type,
            parcelles: polygones ? undefined : z.parcelles,
            polygones,
            detoure: d && { lw: d.lw, lh: d.lh, pieces: d.pieces.map((p) => ({ logits: p.masques[p.niveau], retire: p.retire })) },
          };
        }),
    [zones, versions],
  );

  /** Empreinte du projet : le rendu affiché n'est valable que pour ces surfaces (chaque retouche change leur version) et ces finitions. */
  const cleDe = useCallback(
    (c: Record<string, string>) =>
      zones
        .filter((z) => c[z.id] && aUneForme(z))
        .map((z) => `${z.id}:${versions[z.id] ?? 0}:${c[z.id]}`)
        .join("|"),
    [zones, versions],
  );
  const cleActuelle = cleDe(choix);
  const renduAJour = rendu && rendu.cle === cleActuelle ? rendu.url : null;

  const voirResultat = async () => {
    const c = couches(choix);
    if (!c.length) return;
    if (renduAJour) return aller("resultat");
    const cle = cleActuelle;
    const id = photoId.current;
    setErreur(null);
    aller("rendu");
    const debut = performance.now();
    noterCalcul("rendu");
    try {
      const image: ResultatRendu = await moteur.rendre(c);
      const url = await versUrl(image);
      const reste = DUREE_MIN_RENDU - (performance.now() - debut);
      if (reste > 0) await new Promise((ok) => setTimeout(ok, reste));
      // Autre photo choisie pendant le calcul : ce rendu ne sert plus
      if (photoId.current !== id) return liberer(url);
      setRendu((ancien) => {
        if (ancien) liberer(ancien.url);
        return { url, cle, controles: image.controles };
      });
      aller("resultat");
    } catch (e) {
      if (photoId.current !== id) return;
      setErreur(e instanceof Error ? e.message : "Le rendu n'a pas abouti. Réessayez.");
      aller("finitions");
    } finally {
      if (!pageQuittee()) noterCalcul(null);
    }
  };

  // ─── Retouches au doigt (sans détourage précis) ───
  const retoucher = (p: number, m: "ajouter" | "retirer") => {
    if (!zoneActive) return;
    aChoisi.current = true;
    setZones(
      zones.map((z) => {
        const a = z.parcelles ?? [];
        if (z.id === zoneActive) {
          if (m === "ajouter" ? a.includes(p) : !a.includes(p)) return z;
          touchees.current.add(z.id);
          return { ...z, parcelles: m === "ajouter" ? [...a, p] : a.filter((x) => x !== p) };
        }
        if (m === "ajouter" && a.includes(p)) {
          touchees.current.add(z.id);
          return { ...z, parcelles: a.filter((x) => x !== p) };
        }
        return z;
      }),
    );
  };

  const finRetouche = () => {
    const ids = [...touchees.current];
    touchees.current.clear();
    appliquerRetouche(ids);
  };

  /** Après une retouche : nouveau contour (version) et perspective recalculée pour les surfaces modifiées. */
  const appliquerRetouche = (ids: string[]) => {
    const carte = analyse?.carte;
    if (!ids.length || !carte) return;
    setZones((zs) =>
      zs.map((z) =>
        ids.includes(z.id) && z.parcelles?.length && !z.detoure && (source !== "exemples" || z.id.startsWith("m"))
          ? { ...z, quad: quadZone(carte, z.parcelles) }
          : z,
      ),
    );
    setVersions((v) => plusUn(v, ids));
  };

  // Toucher simple : toute la zone de même couleur autour du doigt rejoint la surface active (ou en crée une)
  const toucherBaguette = async (p: number, nouvelle: boolean) => {
    aChoisi.current = true;
    const lot = await moteur.baguette(p).catch(() => [p]);
    const cible = nouvelle ? `m${Date.now().toString(36)}` : zoneActive;
    if (!cible) return;
    const modifiees: string[] = [cible];
    setZones((zs) => {
      const suite = zs.map((z) => {
        if (z.id === cible) return { ...z, parcelles: [...new Set([...(z.parcelles ?? []), ...lot])] };
        const reste = z.parcelles?.filter((q) => !lot.includes(q));
        if (!reste || reste.length === z.parcelles?.length) return z;
        modifiees.push(z.id);
        return { ...z, parcelles: reste };
      });
      return nouvelle
        ? [...suite, { id: cible, type: "autre" as const, parcelles: lot, quad: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }] as Zone["quad"], aire: 0, confiance: 1 }]
        : suite;
    });
    if (nouvelle) {
      setZoneActive(cible);
      setMode("ajouter");
    }
    appliquerRetouche(modifiees);
  };

  // ─── Détourage précis au toucher : chaque toucher détoure l'élément touché, ajouté à la surface ou retiré d'elle ───
  const toucherPrecis = async (point: Point, action: ActionPoint) => {
    const carte = analyse?.carte;
    const cible = action === "nouvelle" ? null : zoneActive;
    if (!carte || (action !== "nouvelle" && !cible)) return;
    const id = photoId.current;
    aChoisi.current = true;
    occuper(1);
    try {
      const r = await detoureur.detourer([{ ...point, positif: true }]);
      if (photoId.current !== id) return;
      const retire = action === "retirer";
      // Un retrait ne vide pas la surface : au plus 70 % de son étendue, s'il existe une proposition plus serrée
      const etendue = zones.find((z) => z.id === cible)?.aire ?? 0;
      const niveau = niveauParDefaut(r.scores, r.aires, retire && etendue > 0 ? { plafond: etendue * 0.7, large: true } : {});
      const piece: PieceDetouree = { point, masques: r.masques, niveau, retire };
      if (cible) {
        setZones((zs) =>
          zs.map((z) => (z.id === cible ? avecForme({ ...z, detoure: { lw: r.lw, lh: r.lh, pieces: [...(z.detoure?.pieces ?? []), piece] } }, carte) : z)),
        );
        setVersions((v) => plusUn(v, [cible]));
      } else {
        const nouvelle = `m${Date.now().toString(36)}`;
        const depart: Zone = { id: nouvelle, type: "autre", detoure: { lw: r.lw, lh: r.lh, pieces: [piece] }, quad: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }], aire: 0, confiance: 1 };
        setZones((zs) => [...zs, avecForme(depart, carte)]);
        setZoneActive(nouvelle);
        setMode("ajouter");
      }
    } catch {
      setErreur("Le détourage n'a pas abouti à cet endroit. Touchez un peu plus au centre de l'élément.");
    } finally {
      if (photoId.current === id) occuper(-1);
    }
  };

  /** Modifie les éléments détourés de la surface active (annuler le dernier, resserrer ou élargir son contour). */
  const changerPieces = (suite: (pieces: PieceDetouree[]) => PieceDetouree[]) => {
    const carte = analyse?.carte;
    if (!zone?.detoure || !carte) return;
    const d = zone.detoure;
    setZones((zs) => zs.map((z) => (z.id === zone.id ? avecForme({ ...z, detoure: { ...d, pieces: suite(d.pieces) } }, carte) : z)));
    setVersions((v) => plusUn(v, [zone.id]));
  };

  const annulerPiece = () => changerPieces((p) => p.slice(0, -1));

  /** Contour plus serré (-1) ou plus large (+1) du dernier élément touché, parmi les propositions du modèle. */
  const changerNiveau = (delta: number) =>
    changerPieces((p) => p.map((x, i) => (i === p.length - 1 ? { ...x, niveau: Math.min(x.masques.length - 1, Math.max(0, x.niveau + delta)) } : x)));

  const changerType = (type: SurfaceType) => {
    if (!zone) return;
    setZones((zs) => zs.map((z) => (z.id === zone.id ? { ...z, type, nom: undefined } : z)));
    if (choix[zone.id] && !finitionsPour(type).some((f) => f.id === choix[zone.id])) {
      setChoix((c) => sans(c, zone.id));
    }
  };

  const ajouterSurface = () => {
    const id = `m${Date.now().toString(36)}`;
    setZones((zs) => [...zs, { id, type: "autre", parcelles: [], quad: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }], aire: 0, confiance: 1 }]);
    setZoneActive(id);
    setMode("ajouter");
  };

  const supprimerSurface = () => {
    if (!zone) return;
    const restantes = zones.filter((z) => z.id !== zone.id);
    setZones(restantes);
    setChoix((c) => sans(c, zone.id));
    setZoneActive(restantes[0]?.id ?? null);
    setMode("selection");
  };

  const changerPiece = async (p: Piece) => {
    setPiece(p);
    if (source === "exemples") return;
    try {
      const r = await moteur.reetiqueter(p);
      generation.current++;
      setSource("navigateur"); // nouvelles surfaces : celles de l'analyse du navigateur, pour la pièce choisie
      setAnalyse((a) => (a ? { ...a, ...r, moteur: a.moteur } : a));
      setZones(r.zones);
      setVersions({});
      setChoix({});
      setZoneActive(r.zonePrincipale ?? r.zones[0]?.id ?? null);
      if (r.carte) {
        aChoisi.current = false;
        derniereAnalyse.current = { id: photoId.current, carte: r.carte, zones: r.zones, principale: r.zonePrincipale ?? r.zones[0]?.id };
        tenterAffinage(photoId.current);
      }
    } catch {
      // On garde les surfaces actuelles
    }
  };

  // ─── Envoi du projet vers la prise de rendez-vous ───
  const prendreRendezVous = async () => {
    if (!photo || !renduAJour) return;
    setEnvoi(true);
    try {
      const [photoOriginale, photoSimulee] = await Promise.all([versDataUrl(photo.url), versDataUrl(renduAJour)]);
      enregistrerProjet({
        creeLe: new Date().toISOString(),
        piece,
        choix: zonesChoisies.map((z) => {
          const f = getFinition(choix[z.id])!;
          return { surface: z.type, libelle: nomZone(z), finitionId: f.id, finitionNom: f.nom, reference: referenceFinition(f) };
        }),
        photoOriginale,
        photoSimulee,
      });
      router.push("/rendez-vous?projet=simulateur");
      // Le simulateur reste en mémoire (Next) : au retour, le bouton doit être de nouveau utilisable
      setTimeout(() => setEnvoi(false), 1500);
    } catch {
      setErreur("Impossible de préparer le projet. Réessayez.");
      setEnvoi(false);
    }
  };

  const recommencer = () => {
    photoId.current++;
    serveurArret.current?.abort();
    noterCalcul(null);
    remplacerAdresse("/simulateur");
    derniereAnalyse.current = null;
    setEnvoi(false);
    setDecoupage(null);
    setPhoto((ancienne) => {
      if (ancienne) liberer(ancienne.url);
      return null;
    });
    setPrecis({ etat: "inactif" });
    setNbDetourages(0);
    setAnalyse(null);
    setZones([]);
    setChoix({});
    setRendu((ancien) => {
      if (ancien) liberer(ancien.url);
      return null;
    });
    setErreur(null);
    aller("photo");
  };

  const indexEtape = etape === "analyse" ? 0.5 : etape === "rendu" ? 3 : ETAPES.findIndex((e) => e.id === etape);
  const ratio = photo ? photo.largeur / photo.hauteur : 4 / 3;
  const occupe = etape === "analyse" || etape === "rendu";

  return (
    <div ref={haut} className="scroll-mt-24">
      {/* Barre d'étapes */}
      <ol className="mb-8 grid grid-cols-4 gap-2" aria-label="Étapes du simulateur">
        {ETAPES.map((e, i) => {
          const faite = i < indexEtape;
          const courante = i === Math.floor(indexEtape) && etape !== "analyse";
          const accessible = faite && analyse && !occupe;
          return (
            <li key={e.id}>
              <button
                type="button"
                disabled={!accessible}
                onClick={() => accessible && (e.id === "photo" ? recommencer() : aller(e.id))}
                aria-current={courante ? "step" : undefined}
                className="group block w-full text-left disabled:cursor-default"
              >
                <span className="block h-1 overflow-hidden rounded-full bg-line">
                  <span
                    className="block h-full rounded-full bg-accent transition-[width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    style={{ width: faite ? "100%" : courante ? "50%" : etape === "analyse" && i === 0 ? "100%" : "0%" }}
                  />
                </span>
                <span className={`mt-2 flex items-center gap-1.5 text-xs font-semibold sm:text-sm ${faite || courante ? "text-paper" : "text-paper/40"}`}>
                  {faite ? <Check className="h-3.5 w-3.5 text-accent" aria-hidden /> : <span className="tabular-nums text-paper/40">{i + 1}.</span>}
                  {e.nom}
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      {erreur && etape !== "photo" && (
        <p role="alert" className="mb-6 rounded-sm border border-red-400/40 bg-red-400/10 px-4 py-3 text-sm text-red-200">
          {erreur}
        </p>
      )}

      {etape === "photo" && <EtapePhoto onFichier={demarrer} erreur={erreur} />}

      {etape === "analyse" && (
        <div className="mx-auto max-w-3xl" aria-live="polite">
          <div className="relative overflow-hidden rounded-md bg-ink-2" style={{ aspectRatio: `${ratio}` }}>
            {photo && (
              // eslint-disable-next-line @next/next/no-img-element -- photo du visiteur, lue dans le navigateur
              <img src={photo.url} alt="Votre photo en cours d'analyse" className="absolute inset-0 h-full w-full object-cover opacity-80" />
            )}
            <span className="sim-balayage pointer-events-none absolute inset-0" aria-hidden />
          </div>
          <div className="mt-5 flex items-center gap-3">
            <LoaderCircle className="h-5 w-5 shrink-0 animate-spin text-accent motion-reduce:animate-none" aria-hidden />
            <p className="text-sm font-semibold">{progres.texte || "Analyse de la photo"}…</p>
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progres.part * 100)}>
            <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${Math.max(4, progres.part * 100)}%` }} />
          </div>
          <p className="mt-3 text-xs text-paper/50">
            Repérage des surfaces, de la lumière et des couleurs de la pièce. Les contours sont tracés sur notre serveur, qui efface la photo aussitôt.
          </p>
        </div>
      )}

      {etape === "surfaces" && analyse?.carte && photo && (
        <div className="grid gap-8 lg:grid-cols-[1.5fr_1fr]">
          <div className="min-w-0">
            <CarteSurfaces
              photo={photo.url}
              largeur={photo.largeur}
              hauteur={photo.hauteur}
              carte={analyse.carte}
              zones={zones}
              zoneActive={zoneActive}
              mode={mode}
              precis={detourageActif}
              occupe={detourageOccupe}
              onChoisir={choisirZone}
              onRetoucher={retoucher}
              onBaguette={(p, nouvelle) => void toucherBaguette(p, nouvelle)}
              onFinRetouche={finRetouche}
              onPoint={(pt, action) => void toucherPrecis(pt, action)}
            />
            <EtatPrecis etat={precis} source={source} decoupage={decoupage} />
          </div>

          <div className="space-y-6">
            <div className="rounded-md border border-line bg-ink-2 p-5">
              <label className="block text-xs font-semibold uppercase tracking-[0.14em] text-paper/60" htmlFor="sim-piece">
                Pièce
              </label>
              <select
                id="sim-piece"
                value={piece}
                onChange={(e) => void changerPiece(e.target.value as Piece)}
                className="mt-2 min-h-11 w-full rounded-md border border-line bg-ink px-3 text-sm"
              >
                {Object.entries(PIECES).map(([id, nom]) => (
                  <option key={id} value={id}>
                    {nom}
                  </option>
                ))}
              </select>
              {!analyse.pieceDetectee && <p className="mt-2 text-xs text-paper/50">Pièce proposée par défaut : changez-la si besoin.</p>}
              <p className="mt-4 text-sm leading-relaxed text-paper/75">{analyse.style.resume}</p>
              <div className="mt-3 flex gap-1.5" aria-label="Couleurs dominantes de la photo">
                {analyse.style.palette.map((c) => (
                  <span key={c} className="h-6 w-6 rounded-full ring-1 ring-paper/20" style={{ backgroundColor: c }} title={c} />
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-paper/60">Surfaces repérées</p>
              {zones.length === 0 && (
                <p className="mt-3 text-sm text-paper/70">
                  Aucune surface reconnue sur cette photo : {detourageActif ? "touchez l'élément à habiller sur la photo." : "ajoutez-en une et coloriez-la au doigt."}
                </p>
              )}
              <ul className="mt-3 space-y-2">
                {zones.map((z) => (
                  <li key={z.id}>
                    <button
                      type="button"
                      onClick={() => {
                        choisirZone(z.id);
                        setMode("selection");
                      }}
                      className={`flex w-full items-center gap-3 rounded-md border px-3 py-2.5 text-left transition-colors duration-150 ${
                        z.id === zoneActive ? "border-accent bg-accent/10" : "border-line hover:border-paper/40"
                      }`}
                    >
                      <span className="h-5 w-5 shrink-0 rounded-sm ring-1 ring-paper/20" style={{ backgroundColor: z.couleur ?? "#555" }} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold">{nomZone(z)}</span>
                        {z.matiereActuelle && <span className="block text-xs text-paper/50">Actuellement : {z.matiereActuelle}</span>}
                      </span>
                      {z.detoure ? (
                        <span className="text-[11px] text-accent">{z.parcelles?.length ? "retouché" : "contour précis"}</span>
                      ) : (
                        z.confiance < 0.5 && <span className="text-[11px] text-paper/45">à vérifier</span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={ajouterSurface}
                className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-md border border-dashed border-line text-sm text-paper/70 transition-colors duration-150 hover:border-paper/40 hover:text-paper"
              >
                <Plus className="h-4 w-4" aria-hidden />
                Ajouter une surface
              </button>
            </div>

            {zone && (
              <div className="rounded-md border border-line bg-ink-2 p-5">
                <label className="block text-xs font-semibold uppercase tracking-[0.14em] text-paper/60" htmlFor="sim-type">
                  Cette surface est
                </label>
                <select
                  id="sim-type"
                  value={zone.type}
                  onChange={(e) => changerType(e.target.value as SurfaceType)}
                  className="mt-2 min-h-11 w-full rounded-md border border-line bg-ink px-3 text-sm"
                >
                  {[...new Set([...SURFACES_PAR_PIECE[piece], zone.type])].map((t) => (
                    <option key={t} value={t}>
                      {LIBELLES[t]}
                    </option>
                  ))}
                </select>
                <p className="mt-5 text-xs font-semibold uppercase tracking-[0.14em] text-paper/60">Ajuster le contour</p>
                <div className="mt-2 grid grid-cols-3 gap-2" role="group" aria-label="Outil de retouche">
                  {(
                    [
                      { id: "selection", nom: "Choisir", Icone: MousePointerClick },
                      { id: "ajouter", nom: "Ajouter", Icone: Brush },
                      { id: "retirer", nom: "Retirer", Icone: Eraser },
                    ] as const
                  ).map(({ id, nom, Icone }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setMode(id)}
                      aria-pressed={mode === id}
                      className={`flex min-h-11 flex-col items-center justify-center gap-1 rounded-md border text-xs font-semibold transition-colors duration-150 ${
                        mode === id ? "border-accent bg-accent text-ink" : "border-line text-paper/75 hover:border-paper/40"
                      }`}
                    >
                      <Icone className="h-4 w-4" aria-hidden />
                      {nom}
                    </button>
                  ))}
                </div>
                {dernierePiece && (
                  <>
                    <div className="mt-2 grid grid-cols-3 gap-2" role="group" aria-label="Ajuster le dernier élément touché">
                      {(
                        [
                          { nom: "Resserrer", Icone: Shrink, action: () => changerNiveau(-1), inactif: dernierePiece.niveau === 0 },
                          { nom: "Élargir", Icone: Expand, action: () => changerNiveau(1), inactif: dernierePiece.niveau >= dernierePiece.masques.length - 1 },
                          { nom: "Annuler", Icone: Undo2, action: annulerPiece, inactif: false },
                        ] as const
                      ).map(({ nom, Icone, action, inactif }) => (
                        <button
                          key={nom}
                          type="button"
                          onClick={action}
                          disabled={inactif || detourageOccupe}
                          className="flex min-h-11 flex-col items-center justify-center gap-1 rounded-md border border-line text-xs font-semibold text-paper/75 transition-colors duration-150 hover:border-paper/40 disabled:opacity-40"
                        >
                          <Icone className="h-4 w-4" aria-hidden />
                          {nom}
                        </button>
                      ))}
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-paper/50">
                      Ces trois boutons agissent sur le dernier élément touché ({dernierePiece.retire ? "retiré" : "ajouté"}).
                    </p>
                  </>
                )}
                <button
                  type="button"
                  onClick={supprimerSurface}
                  className="mt-4 inline-flex items-center gap-1.5 text-xs text-paper/55 transition-colors hover:text-red-300"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden />
                  Ne pas habiller cette surface
                </button>
              </div>
            )}

            <div className="flex flex-wrap gap-3">
              <button type="button" onClick={recommencer} className="inline-flex min-h-11 items-center gap-2 rounded-md px-3 text-xs font-semibold uppercase tracking-[0.14em] text-paper/70 hover:text-paper">
                <ArrowLeft className="h-4 w-4" aria-hidden />
                Autre photo
              </button>
              <button
                type="button"
                disabled={!zones.some(aUneForme)}
                onClick={() => aller("finitions")}
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md bg-accent px-5 font-display text-xs font-semibold uppercase tracking-[0.16em] text-ink transition-colors duration-150 hover:bg-paper active:scale-[0.98] disabled:opacity-50"
              >
                Choisir les finitions
                <ArrowRight className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </div>
        </div>
      )}

      {etape === "finitions" && photo && analyse?.carte && (
        <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr] lg:gap-8">
          {/* min-w-0 : sans lui, la rangée d'onglets (défilante) élargit la colonne et toute la page sur téléphone */}
          <div className="min-w-0 lg:sticky lg:top-24 lg:self-start">
            <div className="mx-auto max-w-[calc(34svh*var(--r))] lg:max-w-none" style={{ "--r": ratio } as React.CSSProperties}>
              <CarteSurfaces
                photo={photo.url}
                largeur={photo.largeur}
                hauteur={photo.hauteur}
                carte={analyse.carte}
                zones={zonesFormees}
                zoneActive={zoneActive}
                mode="selection"
                lectureSeule
                choix={choix}
                onChoisir={choisirZone}
              />
            </div>
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Surface à habiller">
              {zonesFormees.map((z) => {
                const f = choix[z.id] ? getFinition(choix[z.id]) : undefined;
                return (
                  <button
                    key={z.id}
                    type="button"
                    role="tab"
                    aria-selected={z.id === zoneActive}
                    onClick={() => choisirZone(z.id)}
                    className={`flex shrink-0 items-center gap-2 rounded-full border py-1.5 pl-1.5 pr-3.5 text-xs font-semibold transition-colors duration-150 ${
                      z.id === zoneActive ? "border-accent bg-accent/10 text-paper" : "border-line text-paper/70 hover:border-paper/40"
                    }`}
                  >
                    {f ? <Pastille id={f.id} taille={24} className="rounded-full" /> : <span className="h-6 w-6 rounded-full border border-dashed border-paper/30" aria-hidden />}
                    {nomZone(z)}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 flex items-start gap-2 text-xs leading-relaxed text-paper/50">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              Choisissez une finition pour chaque surface à habiller, puis « Voir le résultat » : la simulation se calcule avec toutes vos finitions.
            </p>
          </div>

          <div className="min-w-0">
            {zone && aUneForme(zone) ? (
              <ChoixFinition
                // Les filtres repartent de zéro entre un vitrage et les autres surfaces (nuanciers différents)
                key={zone.type === "vitrage" ? "vitrage" : "matieres"}
                zone={zone}
                style={analyse.style}
                piece={piece}
                choisie={choix[zone.id]}
                onChoisir={(id) => setChoix((c) => (id ? { ...c, [zone.id]: id } : sans(c, zone.id)))}
              />
            ) : (
              <p className="text-sm text-paper/70">Choisissez une surface sur la photo.</p>
            )}
            <div className="sticky bottom-0 z-10 -mx-4 mt-8 flex flex-wrap items-center gap-3 border-t border-line bg-ink/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
              <button type="button" onClick={() => aller("surfaces")} className="inline-flex min-h-11 items-center gap-2 rounded-md px-3 text-xs font-semibold uppercase tracking-[0.14em] text-paper/70 hover:text-paper">
                <ArrowLeft className="h-4 w-4" aria-hidden />
                Surfaces
              </button>
              <button
                type="button"
                disabled={!zonesChoisies.length}
                onClick={() => void voirResultat()}
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md bg-accent px-5 font-display text-xs font-semibold uppercase tracking-[0.16em] text-ink transition-colors duration-150 hover:bg-paper active:scale-[0.98] disabled:opacity-50"
              >
                Voir le résultat
                {zonesChoisies.length > 0 && <span className="tabular-nums opacity-70">({zonesChoisies.length})</span>}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </div>
        </div>
      )}

      {etape === "rendu" && photo && <EcranCalcul photo={photo.url} ratio={ratio} zones={zonesChoisies} choix={choix} />}

      {etape === "resultat" && photo && analyse && renduAJour && (
        <Resultat
          photo={photo}
          rendu={renduAJour}
          controles={rendu?.controles}
          zones={zonesChoisies}
          choix={choix}
          analyse={analyse}
          piece={piece}
          couches={couches}
          onGarder={(zoneId, finitionId, url) => {
            const suite = { ...choix, [zoneId]: finitionId };
            setChoix(suite);
            setRendu((ancien) => {
              if (ancien) liberer(ancien.url);
              return { url, cle: cleDe(suite) };
            });
          }}
          onModifier={() => aller("finitions")}
          onRecommencer={recommencer}
          onRendezVous={prendreRendezVous}
          envoi={envoi}
        />
      )}
    </div>
  );
}

// ─── État du détourage précis, sous la photo ───

function EtatPrecis({ etat, source, decoupage }: { etat: EtatDetourage; source: Source; decoupage: number | null }) {
  if (source === "exemples" || etat.etat === "inactif") {
    return (
      <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-paper/50">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        {NOM_MOTEUR[source]}. Touchez une surface pour la choisir, ou une zone non repérée pour l’ajouter ; corrigez le contour si besoin.
      </p>
    );
  }
  if (etat.etat === "preparation") {
    return (
      <div className="mt-3" aria-live="polite">
        <p className="flex items-center gap-2 text-xs text-paper/70">
          <LoaderCircle className="h-3.5 w-3.5 shrink-0 animate-spin text-accent motion-reduce:animate-none" aria-hidden />
          {etat.texte}… Vous pouvez déjà choisir vos surfaces : les contours s’affineront tout seuls.
        </p>
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-line">
          <div className="h-full rounded-full bg-accent/70 transition-[width] duration-300" style={{ width: `${Math.max(3, etat.part * 100)}%` }} />
        </div>
      </div>
    );
  }
  if (etat.etat === "pret" && decoupage !== null) {
    return (
      <div className="mt-3" aria-live="polite">
        <p className="flex items-center gap-2 text-xs text-paper/70">
          <LoaderCircle className="h-3.5 w-3.5 shrink-0 animate-spin text-accent motion-reduce:animate-none" aria-hidden />
          Découpage précis de chaque élément de la photo ({Math.round(decoupage * 100)} %)… Vous pouvez continuer : les contours s’affinent tout seuls.
        </p>
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-line">
          <div className="h-full rounded-full bg-accent/70 transition-[width] duration-300" style={{ width: `${Math.max(3, decoupage * 100)}%` }} />
        </div>
      </div>
    );
  }
  if (etat.etat === "pret") {
    return (
      <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-paper/60" aria-live="polite">
        <CircleCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" aria-hidden />
        <span>
          Détourage précis actif : touchez un élément de la photo (porte, crédence, pan de mur…) pour le détourer. Un four ou un objet est pris dans la
          surface ? Choisissez « Retirer », puis touchez-le. {source === "serveur" ? `${NOM_MOTEUR.serveur}. ` : ""}
          {NOM_MOTEUR.precis}.
        </span>
      </p>
    );
  }
  return (
    <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-paper/50">
      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
      {etat.raison}
    </p>
  );
}

// ─── Écran de calcul : la simulation se prépare (mots-clés pour patienter) ───

function EcranCalcul({ photo, ratio, zones, choix }: { photo: string; ratio: number; zones: Zone[]; choix: Record<string, string> }) {
  const mots = useMemo(() => {
    const etapes = ["Lecture de la lumière de la pièce", "Repérage des ombres et des reflets"];
    for (const z of zones) {
      const f = getFinition(choix[z.id]);
      etapes.push(`Détourage : ${nomZone(z).toLowerCase()}`);
      if (f) etapes.push(`Pose du ${f.nom} sur ${nomZone(z).toLowerCase()}`);
    }
    etapes.push("Perspective et sens du motif", "Ombres et reflets conservés", "Vérification des bords", "Dernières finitions du rendu");
    return etapes;
  }, [zones, choix]);
  const [indice, setIndice] = useState(0);
  const [avance, setAvance] = useState(false);

  useEffect(() => {
    const debut = setTimeout(() => setAvance(true), 30);
    const t = setInterval(() => setIndice((i) => Math.min(mots.length - 1, i + 1)), Math.max(420, DUREE_MIN_RENDU / mots.length));
    return () => {
      clearTimeout(debut);
      clearInterval(t);
    };
  }, [mots.length]);

  return (
    <div className="mx-auto max-w-3xl">
      <p className="sr-only" role="status">
        Calcul de votre simulation en cours.
      </p>
      <div className="relative overflow-hidden rounded-md bg-ink-2" style={{ aspectRatio: `${ratio}` }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- photo du visiteur, lue dans le navigateur */}
        <img src={photo} alt="" className="absolute inset-0 h-full w-full scale-[1.03] object-cover opacity-60 blur-[3px]" />
        <span className="sim-balayage pointer-events-none absolute inset-0" aria-hidden />
        <div className="absolute inset-0 flex items-center justify-center p-6" aria-hidden>
          <p key={indice} className="sim-mot rounded-md bg-ink/85 px-5 py-3 text-center font-display text-sm font-semibold tracking-wide text-paper shadow-lg sm:text-base">
            {mots[indice]}
          </p>
        </div>
      </div>
      <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-line">
        <div
          className="h-full rounded-full bg-accent transition-[width] ease-out"
          style={{ width: avance ? "94%" : "4%", transitionDuration: `${DUREE_MIN_RENDU}ms` }}
        />
      </div>
      <p className="mt-3 text-xs text-paper/50">Le rendu se calcule sur votre appareil : rien n’est envoyé pendant cette étape.</p>
    </div>
  );
}

// ─── Étape 4 : résultat, comparaison et envoi ───

function Resultat({
  photo,
  rendu,
  controles,
  zones,
  choix,
  analyse,
  piece,
  couches,
  onGarder,
  onModifier,
  onRecommencer,
  onRendezVous,
  envoi,
}: {
  photo: { url: string; largeur: number; hauteur: number };
  rendu: string;
  controles?: Controle[];
  zones: Zone[];
  choix: Record<string, string>;
  analyse: ResultatAnalyse;
  piece: Piece;
  couches: (c: Record<string, string>) => CoucheDemande[];
  onGarder: (zoneId: string, finitionId: string, url: string) => void;
  onModifier: () => void;
  onRecommencer: () => void;
  onRendezVous: () => void;
  envoi: boolean;
}) {
  const ratio = photo.largeur / photo.hauteur;
  const principale = zones[0];
  const [aComparer, setAComparer] = useState<string[]>([]);
  const [variantes, setVariantes] = useState<{ id: string; url: string }[]>([]);
  const [compare, setCompare] = useState(false);
  // Images de comparaison à libérer en quittant l'écran (sauf celle gardée, qui devient le rendu principal)
  const aLiberer = useRef(new Set<string>());
  // Écran affiché : une comparaison en cours s'arrête dès qu'on le quitte
  const visible = useRef(false);

  useEffect(() => {
    const s = aLiberer.current;
    visible.current = true;
    return () => {
      visible.current = false;
      s.forEach(liberer);
      s.clear();
      // Écran caché puis réaffiché (page gardée en mémoire par Next) : ne plus montrer d'images libérées
      setVariantes([]);
    };
  }, []);

  // Propositions de comparaison : la finition choisie + les suggestions pour la même surface
  const propositions = principale
    ? [choix[principale.id], ...suggerer(principale, analyse.style, piece, 5).map((s) => s.finition.id)].filter((v, i, t) => v && t.indexOf(v) === i).slice(0, 5)
    : [];

  const comparer = async () => {
    if (!principale || aComparer.length < 2) return;
    setCompare(true);
    variantes.forEach((v) => {
      liberer(v.url);
      aLiberer.current.delete(v.url);
    });
    const resultats: { id: string; url: string }[] = [];
    setVariantes([]);
    noterCalcul("rendu");
    try {
      for (const id of aComparer) {
        const url = await versUrl(await moteur.rendre(couches({ ...choix, [principale.id]: id })));
        if (!visible.current) {
          liberer(url);
          break;
        }
        aLiberer.current.add(url);
        resultats.push({ id, url });
        setVariantes([...resultats]);
      }
    } finally {
      if (!pageQuittee()) noterCalcul(null);
      setCompare(false);
    }
  };

  const garder = (v: { id: string; url: string }) => {
    if (!principale) return;
    aLiberer.current.delete(v.url);
    setVariantes((l) => l.filter((x) => x.url !== v.url));
    onGarder(principale.id, v.id, v.url);
  };

  return (
    <div className="space-y-10">
      <div className="grid gap-8 lg:grid-cols-[1.5fr_1fr]">
        <div className="min-w-0">
          <AvantApres avant={photo.url} apres={rendu} altAvant="Votre pièce avant" altApres="Simulation avec les finitions choisies" ratio={ratio} />
          <p className="mt-3 text-xs leading-relaxed text-paper/50">
            Faites glisser le curseur pour comparer. Simulation indicative : couleurs et reflets réels se valident sur échantillon, chez vous, avec Arnaud.
          </p>
          {controles?.length ? <ControleQualite controles={controles} /> : null}
        </div>

        <div className="space-y-6">
          <div>
            <h2 className="font-display text-xl font-semibold">Votre projet</h2>
            <ul className="mt-4 space-y-3">
              {zones.map((z) => {
                const f = getFinition(choix[z.id]);
                if (!f) return null;
                return (
                  <li key={z.id} className="flex items-center gap-3 rounded-md border border-line bg-ink-2 p-3">
                    <Pastille id={f.id} taille={48} />
                    <span className="min-w-0">
                      <span className="block text-xs uppercase tracking-[0.12em] text-paper/50">{nomZone(z)}</span>
                      <span className="block text-sm font-semibold">{f.nom}</span>
                      <span className="block text-xs text-paper/50">{referenceFinition(f)}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="space-y-3">
            <button
              type="button"
              onClick={onRendezVous}
              disabled={envoi}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-md bg-accent px-5 font-display text-xs font-semibold uppercase tracking-[0.16em] text-ink transition-colors duration-150 hover:bg-paper active:scale-[0.98] disabled:opacity-60"
            >
              {envoi ? <LoaderCircle className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden /> : <CalendarCheck className="h-4 w-4" aria-hidden />}
              Prendre rendez-vous avec ce projet
            </button>
            <p className="text-xs leading-relaxed text-paper/50">
              Vos deux photos (avant et simulation) et les finitions choisies accompagnent votre demande : rien à ressaisir.
            </p>
            <div className="flex flex-wrap gap-2">
              <a
                href={rendu}
                download="simulation-refit-surface.jpg"
                className="inline-flex min-h-11 items-center gap-2 rounded-md border border-paper/25 px-4 text-xs font-semibold uppercase tracking-[0.14em] text-paper transition-colors hover:border-paper/60"
              >
                <Download className="h-4 w-4" aria-hidden />
                Télécharger
              </a>
              <button type="button" onClick={onModifier} className="inline-flex min-h-11 items-center gap-2 rounded-md px-3 text-xs font-semibold uppercase tracking-[0.14em] text-paper/70 hover:text-paper">
                <ArrowLeft className="h-4 w-4" aria-hidden />
                Modifier
              </button>
              <button type="button" onClick={onRecommencer} className="inline-flex min-h-11 items-center gap-2 rounded-md px-3 text-xs font-semibold uppercase tracking-[0.14em] text-paper/70 hover:text-paper">
                <ImageUp className="h-4 w-4" aria-hidden />
                Autre photo
              </button>
            </div>
          </div>
        </div>
      </div>

      {principale && propositions.length >= 2 && (
        <section className="border-t border-line pt-8">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
            <Columns3 className="h-5 w-5 text-accent" aria-hidden />
            Comparer jusqu&apos;à 3 finitions · {nomZone(principale)}
          </h2>
          <div className="mt-4 flex flex-wrap gap-2">
            {propositions.map((id) => {
              const f = getFinition(id)!;
              const pris = aComparer.includes(id);
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={pris}
                  disabled={!pris && aComparer.length >= 3}
                  onClick={() => setAComparer((l) => (pris ? l.filter((x) => x !== id) : [...l, id]))}
                  className={`flex items-center gap-2 rounded-full border py-1.5 pl-1.5 pr-3.5 text-xs font-semibold transition-colors duration-150 disabled:opacity-40 ${
                    pris ? "border-accent bg-accent/10" : "border-line hover:border-paper/40"
                  }`}
                >
                  <Pastille id={id} taille={24} className="rounded-full" />
                  {f.nom}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => void comparer()}
              disabled={aComparer.length < 2 || compare}
              className="inline-flex min-h-9 items-center gap-2 rounded-md bg-paper px-4 text-xs font-semibold uppercase tracking-[0.14em] text-ink transition-colors hover:bg-accent disabled:opacity-40"
            >
              {compare && <LoaderCircle className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden />}
              Comparer
            </button>
          </div>
          {variantes.length > 0 && (
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {variantes.map((v) => {
                const f = getFinition(v.id)!;
                const actuelle = choix[principale.id] === v.id;
                return (
                  <figure key={v.url} className="overflow-hidden rounded-md border border-line bg-ink-2">
                    {/* eslint-disable-next-line @next/next/no-img-element -- rendu calculé dans le navigateur */}
                    <img src={v.url} alt={`Simulation avec ${f.nom}`} className="w-full object-cover" style={{ aspectRatio: `${ratio}` }} />
                    <figcaption className="flex items-center justify-between gap-3 p-3">
                      <span className="text-sm font-semibold">{f.nom}</span>
                      {actuelle ? (
                        <span className="inline-flex items-center gap-1 text-xs text-accent">
                          <Check className="h-3.5 w-3.5" aria-hidden />
                          Retenue
                        </span>
                      ) : (
                        <button type="button" onClick={() => garder(v)} className="text-xs font-semibold text-accent hover:text-paper">
                          Garder celle-ci
                        </button>
                      )}
                    </figcaption>
                  </figure>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

/** Compte rendu du contrôle qualité fait avant d'afficher la simulation (repliable). */
function ControleQualite({ controles }: { controles: Controle[] }) {
  const corriges = controles.filter((c) => c.corrige).length;
  const aVoir = controles.filter((c) => !c.ok && !c.corrige);
  return (
    <details className="group mt-3 rounded-md border border-line bg-ink-2 px-4 py-3 text-xs text-paper/70">
      <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold text-paper/80">
        <ShieldCheck className="h-4 w-4 shrink-0 text-accent" aria-hidden />
        {controles.length} contrôles qualité avant affichage
        {corriges ? ` · ${corriges} correction${corriges > 1 ? "s" : ""} automatique${corriges > 1 ? "s" : ""}` : " · tout est conforme"}
        {aVoir.length ? ` · ${aVoir.length} point${aVoir.length > 1 ? "s" : ""} à vérifier` : ""}
      </summary>
      <ul className="mt-3 space-y-2">
        {controles.map((c) => (
          <li key={c.nom} className="flex items-start gap-2">
            {c.ok ? (
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" aria-hidden />
            ) : c.corrige ? (
              <CircleCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" aria-hidden />
            ) : (
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden />
            )}
            <span>
              <span className="font-semibold text-paper/85">{c.nom}</span> : {c.detail}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}
