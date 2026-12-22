// Questions générales (page À propos, données structurées FAQPage, /llms.txt).
// Uniquement des réponses vraies et vérifiables : rien d'inventé (ni chiffres, ni avis, ni délais garantis).

import { site } from "./site";

const faq: { q: string; a: string }[] = [
  {
    q: "Qui réalise la pose ?",
    a: `${site.manager} lui-même, poseur certifié Cover Styl'. Il vient voir vos surfaces, établit le devis et réalise la pose : vous gardez le même interlocuteur du premier appel à la fin du chantier.`,
  },
  {
    q: "Le devis est-il gratuit ?",
    a: "Oui. Lors de la visite, nous mesurons vos surfaces et vous présentons les échantillons de finitions ; le devis détaillé suit, à signer en ligne.",
  },
  {
    q: "Combien de temps dure la pose ?",
    a: "Quelques jours en général : on habille l'existant, sans démolition. La durée exacte dépend des surfaces et figure sur le devis.",
  },
  {
    q: "Où intervenez-vous ?",
    a: `À ${site.areaServed.join(", ")}, chez les particuliers comme chez les professionnels (hôtels, restaurants, commerces, bateaux, vans).`,
  },
  {
    q: "Le simulateur en ligne est-il gratuit ?",
    a: "Oui, sans inscription. Vous prenez une photo de votre pièce : notre serveur, en France, repère les surfaces (placards, murs, plan de travail…) puis efface la photo, et vous essayez nos finitions dessus dans votre navigateur. La photo n'est conservée que si vous demandez ensuite un rendez-vous avec ce projet.",
  },
  {
    q: "Le rendu du simulateur est-il exact ?",
    a: "Il donne une idée fidèle de la teinte et du motif, calculée sur votre photo et sa lumière. Les couleurs et reflets réels se valident sur échantillon, chez vous, lors de la visite.",
  },
];

// Version « sans simulateur » (site.simulateur à false) : les questions sur le simulateur disparaissent aussi.
export const faqGenerale = site.simulateur ? faq : faq.filter((f) => !/simulateur/i.test(f.q));
