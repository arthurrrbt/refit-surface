import { ConfirmSubmit } from "@/components/ui/ConfirmSubmit";
import { requireUser } from "@/lib/auth";
import { getAccess, SESSION_DAYS } from "@/lib/security/access";
import { cutDevice, removeManager } from "./acces";
import { AddManagerForm } from "./AddManagerForm";

const date = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
const states = {
  actif: { label: "Actif, protégé par code", className: "text-emerald-700" },
  "en attente": { label: "En attente d'activation", className: "text-ink/60" },
  "sans code": { label: "Mot de passe seul, sans code", className: "text-amber-700" },
};
const kinds = { site: "Site", application: "Application", claude: "Connecteur Claude" };

export async function AccessSection() {
  const user = await requireUser();
  const { managers, devices } = await getAccess(user);

  return (
    <>
      <section id="acces" className="scroll-mt-20 rounded-sm bg-paper p-5 text-sm shadow-sm">
        <h2 className="font-display font-semibold">Accès gérants</h2>
        <p className="mt-1 text-ink/60">
          Chaque personne a son mot de passe. Un code lui est envoyé par e-mail à chaque connexion, et au plus tard tous les {SESSION_DAYS} jours.
        </p>
        <ul className="mt-4 divide-y divide-ink/10">
          {managers.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="font-semibold break-all">
                  {m.email}
                  {m.self && <span className="font-normal text-ink/60"> (vous)</span>}
                </p>
                <p className={states[m.state].className}>{states[m.state].label}</p>
              </div>
              {!m.self && (
                <form action={removeManager.bind(null, m.id)}>
                  <ConfirmSubmit message={`Retirer l'accès de ${m.email} ? Tous ses appareils et son connecteur Claude seront déconnectés.`}>Retirer</ConfirmSubmit>
                </form>
              )}
            </li>
          ))}
        </ul>
        <AddManagerForm />
      </section>

      <section className="rounded-sm bg-paper p-5 text-sm shadow-sm">
        <h2 className="font-display font-semibold">Mes appareils connectés</h2>
        {devices.length === 0 && <p className="mt-2 text-ink/60">Aucun appareil enregistré pour ce compte.</p>}
        <ul className="mt-2 divide-y divide-ink/10">
          {devices.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="font-semibold">{d.name}</p>
                <p className="text-ink/60">
                  {kinds[d.kind]}, {d.kind === "site" ? "connecté le" : "utilisé le"} {date.format(new Date(d.since))}
                </p>
              </div>
              {d.current ? (
                <span className="text-emerald-700">Cet appareil</span>
              ) : (
                <form action={cutDevice.bind(null, d.kind, d.id)}>
                  <ConfirmSubmit message={`Déconnecter « ${d.name} » ?`}>Déconnecter</ConfirmSubmit>
                </form>
              )}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
