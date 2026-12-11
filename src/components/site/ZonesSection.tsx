import { villes, type Ville } from "@/content/villes";

const DEPARTMENTS: Ville["department"][] = ["Ille-et-Vilaine", "Côtes-d'Armor", "Manche"];

/** Zones d'intervention : les départements, et en petit les villes desservies (Saint-Malo, notre base, en tête). */
export function ZonesSection() {
  return (
    <section id="zones" className="scroll-mt-20 border-t border-line bg-ink-2">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <p data-reveal className="eyebrow">
          Zones d&apos;intervention
        </p>
        <div className="mt-8 grid gap-8 sm:grid-cols-3">
          {DEPARTMENTS.map((dep) => {
            const names = villes
              .filter((v) => v.department === dep)
              .sort((a, b) => a.minutes - b.minutes)
              .map((v) => v.name);
            return (
              <div key={dep} data-reveal>
                <h3 className="font-display text-lg font-medium">{dep}</h3>
                <p className="mt-2 text-sm leading-relaxed text-paper/60">
                  {(dep === "Ille-et-Vilaine" ? ["Saint-Malo", ...names] : names).join(" · ")}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
