"use client";

import { useEffect, useState } from "react";
import { getFinition } from "@/content/simulateur/finitions";
import { moteur } from "@/lib/simulateur/moteur";

// Pastilles de matière (petits carrés du nuancier), dessinées par le Web Worker puis gardées en mémoire.
const cache = new Map<string, string>();
const enCours = new Set<string>();
const abonnes = new Set<() => void>();

// Les pastilles demandées au même moment (une par tuile du nuancier) partent ensemble, par lots de 12 : elles
// s'affichent au fur et à mesure et le calcul en arrière-plan reste disponible entre deux lots.
const LOT = 12;
const file: string[] = [];
let vidage = false;

async function vider() {
  if (vidage) return;
  vidage = true;
  await new Promise((ok) => setTimeout(ok, 0)); // laisse toutes les tuiles du même affichage s'inscrire
  while (file.length) {
    const lot = file.splice(0, LOT);
    try {
      const res = await moteur.pastilles(lot, 144);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 144;
      const c = canvas.getContext("2d")!;
      for (const { id, data } of res) {
        c.putImageData(new ImageData(new Uint8ClampedArray(data), 144, 144), 0, 0);
        cache.set(id, canvas.toDataURL("image/jpeg", 0.9));
      }
    } catch {
      // La tuile garde sa couleur unie
    }
    lot.forEach((id) => enCours.delete(id));
    abonnes.forEach((f) => f());
  }
  vidage = false;
}

function demander(ids: string[]) {
  const manquantes = ids.filter((id) => !cache.has(id) && !enCours.has(id));
  if (!manquantes.length) return;
  manquantes.forEach((id) => enCours.add(id));
  file.push(...manquantes);
  void vider();
}

/** Demande des pastilles et redessine le composant quand elles arrivent. */
export function usePastilles(ids: string[]) {
  const [, rafraichir] = useState(0);
  const cle = ids.join();
  useEffect(() => {
    const f = () => rafraichir((n) => n + 1);
    abonnes.add(f);
    demander(cle ? cle.split(",") : []);
    return () => void abonnes.delete(f);
  }, [cle]);
}

/** `taille` en pixels, ou null pour laisser la classe CSS décider (ex. pleine largeur dans une grille). */
export function Pastille({ id, taille = 48, className = "" }: { id: string; taille?: number | null; className?: string }) {
  usePastilles([id]);
  const f = getFinition(id);
  const src = cache.get(id);
  return (
    <span
      aria-hidden
      className={`inline-block shrink-0 overflow-hidden rounded-sm bg-ink-3 ring-1 ring-paper/15 ${className}`}
      style={{
        ...(taille ? { width: taille, height: taille } : {}),
        backgroundColor: f?.couleurs[0],
        backgroundImage: src ? `url(${src})` : undefined,
        backgroundSize: "cover",
      }}
    />
  );
}
