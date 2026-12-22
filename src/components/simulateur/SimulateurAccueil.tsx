"use client";

// Bloc simulateur du haut de l'accueil : un avant / après animé (simulation sur une photo d'illustration, contours
// tracés par Grounding DINO + SAM 2.1 puis ajustés aux bords des meubles, voir C:\dev\outils\avant-apres) et l'envoi
// direct d'une photo, déposée ou choisie, vers la page /simulateur.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ImageUp, LoaderCircle } from "lucide-react";
import avant from "@/assets/simulateur/exemple-cuisine-blanche.jpg";
import apres from "@/assets/simulateur/exemple-cuisine-blanche-vert-foret.jpg";
import { choixPhotoInterrompu, finChoixPhoto, noterChoixPhoto, signalerIncident } from "@/lib/simulateur/incident";
import { deposerPhoto, purgerPhotoPerimee } from "@/lib/simulateur/transfert";
import { AvantApres } from "./AvantApres";

export function SimulateurAccueil({ priorite = false }: { priorite?: boolean }) {
  const router = useRouter();
  const entree = useRef<HTMLInputElement>(null);
  const [survol, setSurvol] = useState(false);
  const [ouverture, setOuverture] = useState(false);
  const [alerte, setAlerte] = useState<string | null>(null);

  // Page du simulateur chargée d'avance : l'ouverture est immédiate une fois la photo choisie (utile sur téléphone)
  useEffect(() => {
    router.prefetch("/simulateur");
    purgerPhotoPerimee();
    // Page rechargée par le téléphone pendant la prise de vue (mémoire) : on l'explique, la photo n'a pas pu arriver
    const t = setTimeout(() => {
      if (!choixPhotoInterrompu()) return;
      setAlerte("Votre téléphone a rechargé la page pendant la prise de vue. Prenez la photo avec l'appareil photo du téléphone, puis choisissez-la ici dans vos photos.");
      signalerIncident("photo-perdue", "page d'accueil rechargée pendant le choix de la photo (appareil photo)");
    }, 0);
    // Accueil quitté : Next le garde en mémoire et le réaffiche tel quel au retour. On remet le bouton en état
    // pour une deuxième photo (sinon il resterait bloqué sur « Ouverture du simulateur… »).
    return () => {
      clearTimeout(t);
      setOuverture(false);
    };
  }, [router]);

  const envoyer = async (f: File | undefined) => {
    if (!f || !(f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name))) return;
    setAlerte(null);
    setOuverture(true);
    const id = await deposerPhoto(f);
    router.push(`/simulateur?photo=${id}`);
    // Ouverture qui n'aboutit pas (réseau coupé) : le bouton redevient utilisable
    setTimeout(() => setOuverture(false), 15_000);
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setSurvol(true);
      }}
      onDragLeave={() => setSurvol(false)}
      onDrop={(e) => {
        e.preventDefault();
        setSurvol(false);
        void envoyer(e.dataTransfer.files[0]);
      }}
      className={`overflow-hidden rounded-xl border bg-ink/85 shadow-2xl shadow-black/40 backdrop-blur-sm transition-colors duration-200 ${
        survol ? "border-accent" : "border-line"
      }`}
    >
      <div className="px-4 pt-4 sm:px-5 sm:pt-5">
        <p className="font-display text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">Simulateur gratuit</p>
        <p className="mt-1.5 font-display text-lg font-medium sm:mt-2 sm:text-xl leading-snug text-balance">Visualisez votre cuisine rénovée en 30 secondes</p>
      </div>
      <div className="px-4 pt-3 sm:px-5 sm:pt-4">
        <AvantApres
          avant={avant}
          apres={apres}
          altAvant="Colonnes de cuisine aux façades blanches, four et micro-ondes encastrés"
          altApres="Les mêmes colonnes simulées avec des façades vert forêt, poignées et électroménager inchangés"
          demo
          priorite={priorite}
          tailles="(min-width: 1280px) 25rem, (min-width: 1024px) 22rem, (min-width: 448px) 28rem, 100vw"
        />
        <p className="mt-2 text-xs text-stone">Simulation sur une photo d’illustration : façades en Vert forêt, poignées et électroménager inchangés.</p>
      </div>
      <div className="p-4 sm:p-5">
        {alerte && (
          <p role="alert" className="mb-3 rounded-md border border-accent/40 bg-accent/10 px-3 py-2 text-xs leading-relaxed text-paper">
            {alerte}
          </p>
        )}
        <button
          type="button"
          onClick={() => {
            noterChoixPhoto(entree.current);
            entree.current?.click();
          }}
          disabled={ouverture}
          aria-busy={ouverture}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-md bg-accent px-5 py-3 font-display text-xs font-semibold uppercase tracking-[0.16em] text-ink transition-colors duration-150 hover:bg-paper active:scale-[0.99]"
        >
          {ouverture ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <ImageUp className="size-4" aria-hidden />}
          {ouverture ? "Ouverture du simulateur…" : "Essayer avec ma photo"}
        </button>
        <p className="mt-2.5 text-center text-xs text-paper/55">
          <span className="hidden lg:inline">ou glissez une photo ici · </span>photo effacée après l’analyse ·{" "}
          <Link href="/simulateur" className="underline underline-offset-2 hover:text-accent">
            ouvrir le simulateur
          </Link>
        </p>
        <input ref={entree} type="file" accept="image/*,.heic,.heif" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => {
            finChoixPhoto();
            const f = e.target.files?.[0];
            // Champ vidé : choisir de nouveau la même photo déclenchera bien un envoi
            e.target.value = "";
            void envoyer(f);
          }}
        />
      </div>
    </div>
  );
}
