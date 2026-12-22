"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useRef, useState, useSyncExternalStore, type ComponentProps } from "react";
import { CalendarCheck, CalendarPlus, Check, Loader2 } from "lucide-react";
import { AddressAutocomplete } from "@/components/AddressAutocomplete";
import { Button } from "@/components/ui/Button";
import { univers as universList } from "@/content/univers";
import { finishGroups } from "@/content/finishes";
import { getFinition } from "@/content/simulateur/finitions";
import type { Slot, SlotDay } from "@/lib/booking/config";
import { buildIcs } from "@/lib/booking/ics";
import type { ProjetRdvInput, RolePhoto } from "@/lib/booking/projet";
import { photoExtension, preparePhoto } from "@/lib/devis/photos";
import { effacerProjet, lireProjet, versFichier } from "@/lib/simulateur/projet";
import { createClient } from "@/lib/supabase/client";
import { bookAppointment, prepareBookingUpload, type BookingResult } from "./actions";
import { ProjetRdv, type EtatProjet } from "./ProjetRdv";

const input =
  "mt-1.5 block w-full rounded-sm border bg-ink px-3 py-2.5 text-paper placeholder:text-paper/30 focus:outline-none aria-[invalid=true]:border-red-400/70 border-line focus:border-accent";

const dateTimeFr = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
});

// ─── Validation en direct (les mêmes règles sont revérifiées par le serveur) ───
const CHAMPS = ["firstName", "lastName", "company", "email", "phone", "address", "city"] as const;
type Champ = (typeof CHAMPS)[number];

function verifier(nom: Champ, valeur: string, pro: boolean): string | null {
  const v = valeur.trim();
  switch (nom) {
    case "firstName":
      return v ? null : "Indiquez votre prénom.";
    case "lastName":
      return v ? null : "Indiquez votre nom.";
    case "company":
      return !pro || v ? null : "Indiquez le nom de votre établissement.";
    case "email":
      return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? null : "Adresse e-mail incomplète (exemple : prenom@domaine.fr).";
    case "phone":
      return v.replace(/\D/g, "").length >= 9 ? null : "Numéro incomplet : 10 chiffres attendus.";
    case "address":
      return v.length >= 3 ? null : "Indiquez l'adresse du rendez-vous.";
    case "city":
      return v ? null : "Indiquez la ville.";
  }
}

// Projet du simulateur gardé dans l'onglet (lu après l'affichage : rien côté serveur)
const sAbonner = () => () => {};
const projetServeur = () => null;

type Photo = { file: () => Promise<File>; role: RolePhoto; apercu: string; cle: string };
type Envoi = { cle: string; uploadId: string; photos: { path: string; role: RolePhoto }[] };
type Reserve = Extract<BookingResult, { ok: true }> & { apercus: string[] };

export function BookingForm({ days }: { days: SlotDay[] }) {
  const params = useSearchParams();
  // Univers présélectionné quand on arrive depuis une page univers (ex. /rendez-vous?univers=glass)
  const fromUrl = params.get("univers");
  // Finition choisie dans le nuancier de l'accueil (ex. ?finition=Bois) : reprise dans le message, si elle existe
  const finish = params.get("finition");
  const finishNote = finishGroups.some((g) => g.items.some((i) => i.name === finish)) ? `Finition souhaitée : ${finish}` : undefined;

  const projetSimulateur = useSyncExternalStore(sAbonner, lireProjet, projetServeur);
  const [choixProjet, setChoixProjet] = useState<EtatProjet | null>(null);
  const etatProjet: EtatProjet = choixProjet ?? (projetSimulateur ? { mode: "simulateur", projet: projetSimulateur } : { mode: "question" });

  const [dayIndex, setDayIndex] = useState(0);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [pro, setPro] = useState(false);
  const [erreurs, setErreurs] = useState<Partial<Record<Champ, string>>>({});
  const [progres, setProgres] = useState<{ part: number; texte: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [booked, setBooked] = useState<Reserve | null>(null);
  const form = useRef<HTMLFormElement>(null);
  // Photos déjà envoyées : une nouvelle tentative (créneau pris entre-temps) ne les renvoie pas
  const dejaEnvoye = useRef<Envoi | null>(null);

  // Univers déduit du projet du simulateur (films pour vitrage → Glass), sauf choix venu de l'adresse
  const universProjet =
    etatProjet.mode === "simulateur"
      ? etatProjet.projet.choix.every((c) => getFinition(c.finitionId)?.famille === "verre")
        ? "glass"
        : "home"
      : "";
  const defaultUnivers = universList.some((u) => u.slug === fromUrl) ? fromUrl! : universProjet;

  if (!days.length) {
    return (
      <p className="rounded-sm border border-dashed border-line bg-ink-2 p-8 text-paper/60">
        Aucun créneau disponible pour le moment. Appelez-nous ou faites une demande de devis : nous vous recontactons.
      </p>
    );
  }

  if (booked) return <Recapitulatif booked={booked} />;

  /** Photos à joindre, dans l'ordre : simulateur (avant, simulation) ou photos ajoutées par le client. */
  const photosAJoindre = (): Photo[] => {
    if (etatProjet.mode === "simulateur") {
      const p = etatProjet.projet;
      return [
        { role: "originale", apercu: p.photoOriginale, cle: `o-${p.creeLe}`, file: () => preparePhoto(versFichier(p.photoOriginale, "avant.png")) },
        { role: "simulation", apercu: p.photoSimulee, cle: `s-${p.creeLe}`, file: () => preparePhoto(versFichier(p.photoSimulee, "simulation.png")) },
      ];
    }
    if (etatProjet.mode === "manuel") return etatProjet.photos.map((p) => ({ role: "client", apercu: p.apercu, cle: p.id, file: async () => p.file }));
    return [];
  };

  const valider = (nom: Champ, valeur: string) => {
    const message = verifier(nom, valeur, pro);
    setErreurs((e) => ({ ...e, [nom]: message ?? undefined }));
  };

  async function handleSubmit(formData: FormData) {
    if (!slot) return setError("Choisissez un créneau.");
    const text = (name: string) => String(formData.get(name) ?? "").trim();
    const estPro = text("kind") === "professionnel";

    // Contrôle complet avant tout envoi : on montre toutes les erreurs et on place le curseur sur la première
    const trouvees: Partial<Record<Champ, string>> = {};
    for (const c of CHAMPS) {
      const m = verifier(c, text(c), estPro);
      if (m) trouvees[c] = m;
    }
    setErreurs(trouvees);
    const premier = CHAMPS.find((c) => trouvees[c]);
    if (premier) {
      (form.current?.elements.namedItem(premier) as HTMLElement | null)?.focus();
      return setError("Quelques informations sont à compléter.");
    }

    setError(null);
    setProgres({ part: 0.04, texte: "Préparation de votre demande…" });
    try {
      // 1. Photos : envoyées directement au stockage privé (sauf si déjà envoyées lors d'une tentative précédente)
      const photos = photosAJoindre();
      let envoi: Envoi | null = null;
      if (photos.length) {
        const cle = photos.map((p) => p.cle).join("|");
        if (dejaEnvoye.current?.cle === cle) envoi = dejaEnvoye.current;
        else {
          const fichiers: File[] = [];
          for (const [i, p] of photos.entries()) {
            setProgres({ part: 0.05 + (0.15 * i) / photos.length, texte: `Préparation des photos (${i + 1}/${photos.length})…` });
            fichiers.push(await p.file());
          }
          const prep = await prepareBookingUpload(fichiers.map(photoExtension));
          if ("error" in prep) throw new Error(prep.error);
          const storage = createClient().storage.from("lead-photos");
          let faites = 0;
          setProgres({ part: 0.22, texte: `Envoi des photos (0/${photos.length})…` });
          const resultats = await Promise.all(
            prep.slots.map(async (s, i) => {
              const r = await storage.uploadToSignedUrl(s.path, s.token, fichiers[i], { contentType: fichiers[i].type || "image/jpeg" });
              faites++;
              setProgres({ part: 0.22 + (0.58 * faites) / photos.length, texte: `Envoi des photos (${faites}/${photos.length})…` });
              return r;
            }),
          );
          if (resultats.some((r) => r.error)) throw new Error("L'envoi des photos a échoué. Vérifiez votre connexion et réessayez.");
          envoi = { cle, uploadId: prep.uploadId, photos: prep.slots.map((s, i) => ({ path: s.path, role: photos[i].role })) };
          dejaEnvoye.current = envoi;
        }
      }

      // 2. Rendez-vous, avec le projet (finitions : surface + référence)
      setProgres({ part: 0.85, texte: "Réservation du créneau…" });
      const finitions =
        etatProjet.mode === "simulateur"
          ? etatProjet.projet.choix.map((c) => ({ surface: c.surface, finitionId: c.finitionId }))
          : etatProjet.mode === "manuel"
            ? etatProjet.finitions
            : [];
      const projet: ProjetRdvInput | undefined =
        etatProjet.mode === "question" && !envoi
          ? undefined
          : {
              source: etatProjet.mode === "simulateur" ? "simulateur" : "manuel",
              piece: etatProjet.mode === "simulateur" ? etatProjet.projet.piece : undefined,
              finitions,
              uploadId: envoi?.uploadId,
              photos: envoi?.photos ?? [],
            };
      const universValue = text("univers");
      const result = await bookAppointment({
        start: slot.start,
        univers: universValue ? (universValue as "home") : undefined,
        kind: estPro ? "professionnel" : "particulier",
        company: text("company"),
        firstName: text("firstName"),
        lastName: text("lastName"),
        email: text("email"),
        phone: text("phone"),
        address: text("address"),
        postalCode: text("postalCode"),
        city: text("city"),
        message: text("message"),
        marketingConsent: formData.get("marketingConsent") === "on",
        website: text("website"),
        projet,
      });
      if (!result.ok) throw new Error(result.error);
      setProgres({ part: 1, texte: "Rendez-vous confirmé" });
      if (etatProjet.mode === "simulateur") effacerProjet();
      setBooked({ ...result, apercus: photos.slice(0, result.projet.photos).map((p) => p.apercu) });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setError(e instanceof Error ? e.message : "La réservation n'a pas abouti. Réessayez ou appelez-nous.");
      setProgres(null);
    }
  }

  const day = days[dayIndex];
  const envoiEnCours = progres !== null;
  const erreurDe = (nom: Champ) => erreurs[nom];
  const surChamp = (nom: Champ) => ({
    onBlur: (e: { currentTarget: HTMLInputElement }) => valider(nom, e.currentTarget.value),
    // Une erreur affichée disparaît dès que le champ devient correct
    onInput: (e: { currentTarget: HTMLInputElement }) => {
      if (erreurs[nom]) valider(nom, e.currentTarget.value);
    },
    erreur: erreurDe(nom),
  });

  return (
    <form ref={form} action={handleSubmit} noValidate className="space-y-10">
      <fieldset className="min-w-0">
        <legend className="font-display text-lg font-semibold">1. Votre projet</legend>
        <div className="mt-4">
          <ProjetRdv etat={etatProjet} onChange={setChoixProjet} />
        </div>
      </fieldset>

      <fieldset className="min-w-0">
        <legend className="font-display text-lg font-semibold">2. Choisissez un jour</legend>
        <div className="mt-4 flex gap-2 overflow-x-auto pb-2">
          {days.map((d, i) => (
            <button
              key={d.date}
              type="button"
              aria-pressed={i === dayIndex}
              onClick={() => {
                setDayIndex(i);
                setSlot(null);
              }}
              className={`shrink-0 rounded-sm border px-4 py-3 text-left text-sm transition-colors first-letter:uppercase ${
                i === dayIndex ? "border-accent bg-accent/10" : "border-line hover:border-paper/40"
              }`}
            >
              {d.label}
              <span className="block text-xs text-paper/50">{d.slots.length} créneau{d.slots.length > 1 ? "x" : ""}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="min-w-0">
        <legend className="font-display text-lg font-semibold">3. Choisissez une heure</legend>
        <p className="mt-1 text-sm text-paper/50">Visite et métrage d&apos;environ une heure, chez vous ou sur site.</p>
        <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6">
          {day.slots.map((s) => (
            <button
              key={s.start}
              type="button"
              aria-pressed={slot?.start === s.start}
              onClick={() => setSlot(s)}
              className={`rounded-sm border py-3 text-sm font-semibold transition-colors ${
                slot?.start === s.start ? "border-accent bg-accent text-ink" : "border-line hover:border-paper/40"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset hidden={!slot} className="min-w-0 space-y-4">
        <legend className="font-display text-lg font-semibold">4. Vos coordonnées</legend>
        {slot && (
          <p className="flex items-center gap-2 rounded-sm bg-ink-2 p-3 text-sm">
            <CalendarCheck className="size-4 text-accent" /> {capitalize(dateTimeFr.format(new Date(slot.start)))}
          </p>
        )}
        <div className="flex gap-6 text-sm">
          <label className="flex min-h-11 items-center gap-2">
            <input type="radio" name="kind" value="particulier" defaultChecked onChange={() => setPro(false)} className="accent-accent" /> Particulier
          </label>
          <label className="flex min-h-11 items-center gap-2">
            <input type="radio" name="kind" value="professionnel" onChange={() => setPro(true)} className="accent-accent" /> Professionnel
          </label>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Prénom" name="firstName" required autoComplete="given-name" {...surChamp("firstName")} />
          <Field label="Nom" name="lastName" required autoComplete="family-name" {...surChamp("lastName")} />
          {pro && <Field label="Société / établissement" name="company" required autoComplete="organization" className="sm:col-span-2" {...surChamp("company")} />}
          <Field label="E-mail" name="email" type="email" required autoComplete="email" inputMode="email" {...surChamp("email")} />
          <Field label="Téléphone" name="phone" type="tel" required autoComplete="tel" {...surChamp("phone")} />
          <label className="block text-sm text-paper/80 sm:col-span-2">
            Adresse du rendez-vous<span className="text-accent"> *</span>
            <AddressAutocomplete
              name="address"
              required
              fill={{ postcode: "postalCode", city: "city" }}
              className={input}
              aria-invalid={Boolean(erreurs.address)}
              onBlur={(e) => valider("address", e.currentTarget.value)}
            />
            {erreurs.address && <span className="mt-1 block text-xs text-red-300">{erreurs.address}</span>}
          </label>
          <Field label="Code postal" name="postalCode" autoComplete="postal-code" inputMode="numeric" />
          <Field label="Ville" name="city" required autoComplete="address-level2" {...surChamp("city")} />
          <label className="block text-sm text-paper/80 sm:col-span-2">
            Votre projet concerne
            <select key={defaultUnivers} name="univers" defaultValue={defaultUnivers} className={input}>
              <option value="">Je ne sais pas encore</option>
              {universList.map((u) => (
                <option key={u.slug} value={u.slug}>
                  {u.name} — {u.title}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm text-paper/80 sm:col-span-2">
            Précisions (facultatif)
            <textarea name="message" defaultValue={finishNote} rows={3} maxLength={2000} className={input} placeholder="Accès, code portail, étage…" />
          </label>
        </div>
        <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
        <label className="flex items-start gap-3 text-sm text-paper/75">
          <input type="checkbox" name="marketingConsent" className="mt-1 accent-accent" />
          <span>Facultatif : je souhaite recevoir occasionnellement des conseils et réalisations REFIT Surface (désinscription à tout moment).</span>
        </label>
        <p className="text-xs leading-relaxed text-paper/70">
          Les informations marquées d&apos;un astérisque et les photos jointes servent uniquement à organiser ce rendez-vous et à
          préparer votre devis ; elles sont conservées 3 ans sans suite donnée. Vos droits et le détail des traitements :{" "}
          <Link href="/confidentialite" className="underline hover:text-accent">
            politique de confidentialité
          </Link>
          .
        </p>
      </fieldset>

      {error && (
        <p role="alert" className="rounded-sm border border-red-400/40 bg-red-400/10 p-3 text-sm text-red-300">
          {error}
        </p>
      )}

      {slot && (
        <div className="space-y-3">
          <Button type="submit" disabled={envoiEnCours}>
            {envoiEnCours && <Loader2 className="size-4 animate-spin" />}
            {envoiEnCours ? "Envoi en cours…" : "Confirmer le rendez-vous"}
          </Button>
          {progres && (
            <div aria-live="polite">
              <div
                role="progressbar"
                aria-label="Avancement de la réservation"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(progres.part * 100)}
                className="h-1.5 w-full max-w-md overflow-hidden rounded-full bg-line"
              >
                <div className="h-full rounded-full bg-accent transition-[width] duration-300 ease-out motion-reduce:transition-none" style={{ width: `${progres.part * 100}%` }} />
              </div>
              <p className="mt-2 text-sm text-paper/65">{progres.texte}</p>
            </div>
          )}
        </div>
      )}
    </form>
  );
}

/** Confirmation : date, adresse, photos et finitions transmises (telles qu'enregistrées). */
function Recapitulatif({ booked }: { booked: Reserve }) {
  const { event, projet, apercus } = booked;
  return (
    <div className="rounded-sm border border-accent/40 bg-ink-2 p-6 sm:p-8">
      <div className="text-center">
        <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-accent text-ink">
          <Check className="size-6" />
        </span>
        <h2 className="mt-6 font-display text-2xl font-semibold">Rendez-vous confirmé</h2>
        <p className="mt-3 text-paper/80">{capitalize(dateTimeFr.format(new Date(event.start)))}</p>
        <p className="mt-1 text-sm text-paper/60">{event.location}</p>
      </div>

      {(projet.finitions.length > 0 || apercus.length > 0) && (
        <div className="mt-8 border-t border-line pt-6">
          <h3 className="font-display font-semibold">Transmis avec votre demande</h3>
          {apercus.length > 0 && (
            <ul className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6">
              {apercus.map((src, i) => (
                <li key={i}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- aperçu local de la photo envoyée */}
                  <img src={src} alt={`Photo transmise ${i + 1}`} className="aspect-square w-full rounded-sm object-cover" />
                </li>
              ))}
            </ul>
          )}
          {projet.finitions.length > 0 && (
            <ul className="mt-4 divide-y divide-line text-sm">
              {projet.finitions.map((f, i) => (
                <li key={i} className="flex flex-wrap justify-between gap-x-4 gap-y-0.5 py-2">
                  <span className="text-paper/65">{f.libelle}</span>
                  <span className="text-right">
                    <span className="font-semibold">{f.nom}</span>
                    <span className="block text-xs text-paper/50">{f.reference}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-paper/55">
            {projet.photos} photo{projet.photos > 1 ? "s" : ""} transmise{projet.photos > 1 ? "s" : ""} à Arnaud, qui viendra avec les échantillons correspondants.
          </p>
        </div>
      )}

      <div className="mt-8 text-center">
        <p className="text-sm text-paper/60">
          Un e-mail de confirmation vous a été envoyé. Nous vous appellerons la veille pour confirmer. Pensez à préparer l&apos;accès aux surfaces à rénover.
        </p>
        <button
          type="button"
          onClick={() => downloadIcs(event)}
          className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-sm border border-paper/30 px-5 py-3 font-display text-xs font-semibold uppercase tracking-[0.18em] hover:border-accent hover:text-accent"
        >
          <CalendarPlus className="size-4" /> Ajouter à mon agenda
        </button>
      </div>
    </div>
  );
}

function Field({ label, className = "", erreur, ...props }: { label: string; className?: string; erreur?: string } & ComponentProps<"input">) {
  const id = `champ-${props.name}`;
  return (
    <label className={`block text-sm text-paper/80 ${className}`}>
      {label}
      {props.required && <span className="text-accent"> *</span>}
      <input {...props} id={id} aria-invalid={Boolean(erreur)} aria-describedby={erreur ? `${id}-erreur` : undefined} className={input} />
      {erreur && (
        <span id={`${id}-erreur`} className="mt-1 block text-xs text-red-300">
          {erreur}
        </span>
      )}
    </label>
  );
}

function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function downloadIcs(event: { id: string; start: string; end: string; location: string }) {
  const ics = buildIcs(
    [
      {
        uid: `${event.id}@refitsurface.fr`,
        start: event.start,
        end: event.end,
        summary: "Visite & métrage REFIT Surface",
        location: event.location,
        description: "Rendez-vous avec REFIT Surface pour la visite et le métrage de vos surfaces.",
      },
    ],
    "REFIT Surface",
  );
  const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "rendez-vous-refit-surface.ics";
  a.click();
  URL.revokeObjectURL(url);
}
