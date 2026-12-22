// Projet joint à une demande de rendez-vous : photos du client et finitions choisies (surface + référence),
// qu'elles viennent du simulateur ou d'un ajout manuel. Partagé navigateur / serveur.
//
// Le serveur ne fait confiance qu'aux identifiants : la surface doit être une surface connue et la finition une
// finition du catalogue. Noms et références sont relus dans le catalogue, jamais repris du navigateur : l'e-mail de
// confirmation et la fiche prospect n'affichent ainsi que des textes maîtrisés.

import { z } from "zod";
import { getFinition, referenceFinition } from "@/content/simulateur/finitions";
import { LIBELLES, PIECES } from "@/lib/simulateur/libelles";
import type { Piece, SurfaceType } from "@/lib/simulateur/types";

export const MAX_PHOTOS_RDV = 6;
export const MAX_FINITIONS_RDV = 8;

const SURFACES = Object.keys(LIBELLES) as [SurfaceType, ...SurfaceType[]];
const LISTE_PIECES = Object.keys(PIECES) as [Piece, ...Piece[]];

/** Rôle d'une photo jointe : photo d'origine et simulation (simulateur) ou photo ajoutée par le client. */
export const ROLES_PHOTO = ["originale", "simulation", "client"] as const;
export type RolePhoto = (typeof ROLES_PHOTO)[number];

export const projetRdvSchema = z.object({
  source: z.enum(["simulateur", "manuel"]),
  piece: z.enum(LISTE_PIECES).optional(),
  finitions: z
    .array(z.object({ surface: z.enum(SURFACES), finitionId: z.string().trim().max(12) }))
    .max(MAX_FINITIONS_RDV)
    .refine((l) => l.every((x) => getFinition(x.finitionId)), { message: "Finition inconnue : rechargez la page." }),
  uploadId: z.uuid().optional(),
  photos: z.array(z.object({ path: z.string().max(200), role: z.enum(ROLES_PHOTO) })).max(MAX_PHOTOS_RDV + 2),
});

export type ProjetRdvInput = z.input<typeof projetRdvSchema>;

/** Finition relue dans le catalogue (seule forme enregistrée et affichée). */
export type FinitionRdv = { surface: SurfaceType; libelle: string; finitionId: string; nom: string; reference: string };

export function resoudreFinitions(liste: { surface: SurfaceType; finitionId: string }[]): FinitionRdv[] {
  return liste.flatMap((x) => {
    const f = getFinition(x.finitionId);
    return f ? [{ surface: x.surface, libelle: LIBELLES[x.surface], finitionId: f.id, nom: f.nom, reference: referenceFinition(f) }] : [];
  });
}

/** Légende enregistrée avec chaque photo (visible dans l'espace gérant). */
export function legendePhoto(role: RolePhoto, finitions: FinitionRdv[]): string {
  if (role === "originale") return "Photo du client (avant), envoyée depuis le simulateur";
  if (role === "client") return "Photo ajoutée par le client";
  const detail = finitions.map((f) => `${f.libelle} : ${f.nom} (${f.finitionId})`).join(" · ");
  return `Simulation REFIT${detail ? ` — ${detail}` : ""}`.slice(0, 300);
}
