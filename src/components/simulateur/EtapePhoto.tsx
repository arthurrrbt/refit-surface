"use client";

import { Camera, ImageUp, Lightbulb } from "lucide-react";
import { useRef, useState } from "react";
import { finChoixPhoto, noterChoixPhoto } from "@/lib/simulateur/incident";

/** Étape 1 : déposer une photo ou la prendre avec le téléphone. */
export function EtapePhoto({
  onFichier,
  erreur,
}: {
  onFichier: (f: File) => void;
  erreur: string | null;
}) {
  const [survol, setSurvol] = useState(false);
  const fichier = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);

  const choisir = (champ: HTMLInputElement) => {
    finChoixPhoto();
    const f = champ.files?.[0];
    // Champ vidé : reprendre la même photo après une erreur déclenchera bien un nouvel essai
    champ.value = "";
    if (f) onFichier(f);
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr]">
      <div>
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setSurvol(true);
          }}
          onDragLeave={() => setSurvol(false)}
          onDrop={(e) => {
            e.preventDefault();
            setSurvol(false);
            const f = e.dataTransfer.files[0];
            if (f) onFichier(f);
          }}
          className={`flex min-h-72 flex-col items-center justify-center gap-5 rounded-md border-2 border-dashed px-6 py-10 text-center transition-colors duration-200 ${
            survol ? "border-accent bg-accent/10" : "border-line bg-ink-2"
          }`}
        >
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-accent/15 text-accent">
            <ImageUp className="h-7 w-7" aria-hidden />
          </span>
          <div>
            <p className="font-display text-lg font-semibold">Déposez une photo de votre pièce</p>
            <p className="mt-1 text-sm text-paper/60">ou choisissez-la dans vos fichiers</p>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                noterChoixPhoto(fichier.current);
                fichier.current?.click();
              }}
              className="inline-flex min-h-11 items-center gap-2 rounded-md bg-accent px-5 py-3 font-display text-xs font-semibold uppercase tracking-[0.16em] text-ink transition-colors duration-150 hover:bg-paper active:scale-[0.98]"
            >
              <ImageUp className="h-4 w-4" aria-hidden />
              Choisir une photo
            </button>
            <button
              type="button"
              onClick={() => {
                noterChoixPhoto(camera.current);
                camera.current?.click();
              }}
              className="inline-flex min-h-11 items-center gap-2 rounded-md border border-paper/25 px-5 py-3 font-display text-xs font-semibold uppercase tracking-[0.16em] text-paper transition-colors duration-150 hover:border-paper/60 hover:bg-paper/5 active:scale-[0.98] lg:hidden"
            >
              <Camera className="h-4 w-4" aria-hidden />
              Prendre une photo
            </button>
          </div>
          <p className="text-xs text-paper/45">JPG, PNG, WEBP ou HEIC · 20 Mo maximum · photo effacée après l’analyse</p>
          <input ref={fichier} type="file" accept="image/*,.heic,.heif" className="sr-only" tabIndex={-1} onChange={(e) => choisir(e.target)} />
          <input ref={camera} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} onChange={(e) => choisir(e.target)} />
        </div>
        {erreur && (
          <p role="alert" className="mt-4 rounded-sm border border-red-400/40 bg-red-400/10 px-4 py-3 text-sm text-red-200">
            {erreur}
          </p>
        )}
      </div>

      <aside className="rounded-md border border-line bg-ink-2 p-6">
        <p className="flex items-center gap-2 font-display text-sm font-semibold uppercase tracking-[0.14em] text-accent">
          <Lightbulb className="h-4 w-4" aria-hidden />
          Pour un rendu réussi
        </p>
        <ul className="mt-5 space-y-4 text-sm leading-relaxed text-paper/75">
          <li><strong className="text-paper">Photographiez de face</strong>, à hauteur d’yeux, en reculant pour voir toute la surface à changer.</li>
          <li><strong className="text-paper">De la lumière</strong> : en journée, lumières allumées, sans contre-jour trop fort.</li>
          <li><strong className="text-paper">Dégagez si possible</strong> les objets posés devant les placards ou sur la crédence.</li>
          <li><strong className="text-paper">Photo horizontale</strong> pour une cuisine ou un mur entier, verticale pour une porte ou une colonne.</li>
        </ul>
        <p className="mt-6 border-t border-line pt-5 text-xs leading-relaxed text-paper/50">
          Votre photo passe sur notre serveur, en France, le temps de repérer les surfaces (une vingtaine de secondes), puis elle est effacée ; le
          rendu des finitions se calcule sur votre appareil. Elle n’est conservée que si vous demandez ensuite un rendez-vous avec ce projet.
        </p>
      </aside>
    </div>
  );
}
