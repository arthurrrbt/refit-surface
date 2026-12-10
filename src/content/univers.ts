export type UniversSlug = "home" | "glass" | "pro" | "boat" | "van";

export type Univers = {
  slug: UniversSlug;
  name: string;
  title: string;
  pitch: string;
  intro: string;
  forWho: string;
  services: { title: string; text: string }[];
  benefits: string[];
  seoTitle: string;
  seoDescription: string;
  /** Réponse directe à « Qu'est-ce que… ? », affichée en tête de page (citable par les moteurs et les IA). */
  definition?: { q: string; a: string };
  /** Titre principal de la page (avec la ville) ; à défaut, `title`. */
  heading?: string;
  /** « On rénove quand vous n'en avez pas besoin » : hivernage, basse saison, hiver. */
  season?: { title: string; text: string; points: string[] };
  /** Pourquoi c'est économique (sans chiffre non sourcé). */
  economy?: string[];
  /** Précision honnête affichée sous les prestations (limites, conditions). */
  note?: string;
  faq?: { q: string; a: string }[];
  /** Liens vers les univers voisins. */
  related?: { slug: UniversSlug; text: string }[];
};

export const univers: Univers[] = [
  {
    slug: "home",
    name: "REFIT Home",
    title: "Cuisine & mobilier",
    pitch: "Une cuisine neuve sans changer de cuisine",
    intro:
      "Façades, plans de travail, crédences, portes, placards, salle de bain : nous habillons vos surfaces existantes de revêtements adhésifs Cover Styl'. Bois, marbre, béton, métal, unis mats ou brillants — des centaines de finitions, posées en quelques jours, sans démolition.",
    forWho: "Particuliers, propriétaires bailleurs, locations saisonnières",
    services: [
      { title: "Cuisine", text: "Façades, caissons, plans de travail, crédences, électroménager." },
      { title: "Mobilier & menuiseries", text: "Portes, placards, dressings, escaliers, meubles anciens." },
      { title: "Salle de bain", text: "Meubles vasques, habillages, portes et rangements." },
    ],
    benefits: [
      "Sans dépose ni remplacement des éléments existants",
      "Pose en quelques jours, sans gravats",
      "Moins de déchets : on garde l'existant",
    ],
    heading: "Relooking de cuisine et de mobilier sans travaux à Saint-Malo",
    definition: {
      q: "Qu'est-ce qu'un revêtement adhésif Cover Styl' ?",
      a: "Un film décoratif qui se pose sur des surfaces existantes (façades, portes, plans de travail, placards), sans démolition. Le fabricant propose des familles de finitions bois, pierre, métal, textile et couleur. La tenue dépend de la référence choisie et du support.",
    },
    faq: [
      { q: "Peut-on rénover une cuisine sans la remplacer ?", a: "Oui, si les caissons et les charnières sont en bon état : le revêtement change l'aspect, pas la structure. Nous vérifions les supports lors de la visite." },
      { q: "Quelles surfaces peut-on habiller ?", a: "Façades, caissons, crédences, portes, placards et meubles, selon le support et la référence. Nous confirmons ce qui est réalisable après avoir vu les surfaces." },
      { q: "Combien de temps dure la pose ?", a: "Cela dépend de la taille de la cuisine : le fabricant parle d'une transformation en quelques jours. Le délai exact figure sur le devis." },
      { q: "Comment entretenir un meuble habillé ?", a: "Avec un chiffon doux et de l'eau savonneuse, sans produit abrasif, d'après la fiche technique de la référence choisie." },
      { q: "Combien coûte un relooking de cuisine ?", a: "Le prix dépend des surfaces et des finitions. Le devis est gratuit, établi après la visite sur place." },
    ],
    seoTitle: "Relooking cuisine et meubles à Saint-Malo",
    seoDescription:
      "Relooking de cuisine et de meubles sans travaux à Saint-Malo : revêtements adhésifs Cover Styl' posés par un poseur certifié. Devis gratuit sur place.",
  },
  {
    slug: "glass",
    name: "REFIT Glass",
    title: "Films pour vitrages",
    pitch: "Moins de chaleur, plus d'intimité, plus de sécurité",
    intro:
      "Films solaires Solar Screen posés sur vos vitrages existants : baies vitrées, vérandas, vitrines, bureaux. Ils réduisent la chaleur et l'éblouissement, préservent l'intimité ou renforcent la sécurité, sans changer une seule fenêtre.",
    forWho: "Maisons, vérandas, bureaux, commerces",
    services: [
      { title: "Anti-chaleur & anti-UV", text: "Confort d'été, protection du mobilier contre la décoloration." },
      { title: "Intimité & décoration", text: "Films dépolis, occultants, sablés ou décoratifs." },
      { title: "Sécurité", text: "Films de sécurité (anti-éclats, retardateurs d'effraction selon la référence choisie)." },
    ],
    benefits: [
      "Aide à limiter la chaleur due au soleil à travers les vitrages",
      "Pose rapide, sans dépose des vitrages",
      "Solution réversible",
    ],
    related: [
      { slug: "boat", text: "Hublots et vitrages de bateaux" },
      { slug: "van", text: "Vitres arrière de vans et camping-cars" },
    ],
    heading: "Film solaire, occultant et de sécurité pour vitrages à Saint-Malo",
    definition: {
      q: "Qu'est-ce qu'un film pour vitrage Solar Screen ?",
      a: "Un film adhésif posé sur une vitre existante. Selon la référence, il limite l'apport de chaleur solaire, préserve l'intimité ou renforce la sécurité, sans changer le vitrage. Le fabricant propose des gammes de contrôle solaire, d'intimité, de sécurité et de décoration.",
    },
    faq: [
      { q: "Un film solaire réduit-il la chaleur ?", a: "D'après le fabricant, ses films solaires limitent la chaleur en été. L'effet dépend de la référence et du vitrage : nous vous indiquons la fiche technique de celle que nous proposons." },
      { q: "Peut-on poser un film sur tous les vitrages ?", a: "Pas toujours. Certains films très absorbants peuvent provoquer un choc thermique sur certains vitrages (double vitrage, verre trempé). Nous vérifions le type de vitrage avant de choisir la référence." },
      { q: "Quelle différence entre film occultant et film miroir sans tain ?", a: "Le film occultant limite les vues, jusqu'à l'opacité totale pour certaines références. Le film miroir réfléchit la lumière : son effet dépend de l'éclairage, de jour comme de nuit." },
      { q: "Un film de sécurité empêche-t-il la casse ?", a: "Non, le verre peut toujours se briser. Selon la référence, le film retient les éclats." },
      { q: "Le film est-il retirable ?", a: "Oui, en général : nous le confirmons selon la référence et l'état du vitrage lors de la visite." },
    ],
    seoTitle: "Film solaire pour vitrage à Saint-Malo",
    seoDescription:
      "Pose de film solaire, anti-chaleur, occultant ou de sécurité Solar Screen sur vos vitrages à Saint-Malo, Dinard et Rennes. Devis gratuit après visite.",
  },
  {
    slug: "pro",
    name: "REFIT Pro",
    title: "Hôtels, restaurants & commerces",
    pitch: "Rénover en limitant l'impact sur votre activité",
    intro:
      "Chambres d'hôtel, salles de restaurant, comptoirs, bureaux, boutiques : nous rénovons vos espaces professionnels par l'habillage des surfaces, avec des interventions planifiées pour limiter au maximum l'impact sur votre activité.",
    forWho: "Hôtellerie, restauration, commerces, bureaux, architectes",
    services: [
      { title: "Hôtellerie", text: "Portes, têtes de lit, mobilier de chambre, réception." },
      { title: "Restauration", text: "Comptoirs, bars, tables, habillages muraux." },
      { title: "Commerces & bureaux", text: "Agencements, vitrines, cloisons vitrées, signalétique." },
    ],
    benefits: [
      "Interventions hors saison ou en horaires décalés",
      "Rénovation chambre par chambre",
      "Interlocuteur unique, de l'étude à la pose",
    ],
    heading: "Rénovation d'hôtels, restaurants et commerces à Saint-Malo",
    season: {
      title: "Rénover quand vos clients ne sont pas là",
      text: "À Saint-Malo, l'activité ralentit souvent de novembre à mars. C'est le moment de refaire chambres, salles et comptoirs, sans rien perdre de la haute saison.",
      points: [
        "Chantier pendant la fermeture ou la basse saison",
        "Chambre par chambre, salle par salle",
        "Horaires décalés possibles, selon le site",
      ],
    },
    economy: [
      "Pas de sous-couche ni de peinture à prévoir",
      "Pas de démolition, pas de gravats à évacuer",
      "Chantier court : moins de jours de fermeture",
      "Entretien simple, à l'eau savonneuse",
    ],
    faq: [
      { q: "Pouvez-vous intervenir hors saison ou en horaires décalés ?", a: "Hors saison, oui : c'est le cas le plus simple. Les horaires décalés se discutent selon le site et le chantier." },
      { q: "Peut-on rénover chambre par chambre ?", a: "Oui. Nous planifions avec vous pour garder le reste de l'établissement en service." },
      { q: "Pourquoi pas une peinture ou un remplacement ?", a: "Pas de sous-couche, pas de démolition, un chantier propre et court, un entretien simple. L'existant reste en place, seul son aspect change." },
      { q: "Et en usage intensif ?", a: "La tenue dépend de la référence choisie et de l'usage. Pour les zones très sollicitées, nous recommandons une finition adaptée, d'après la fiche technique du fabricant." },
      { q: "Comment obtenir un devis ?", a: "Nous venons sur place pour voir les surfaces. Le devis est gratuit et détaillé." },
    ],
    related: [{ slug: "glass", text: "Films pour vitrines et cloisons vitrées" }],
    seoTitle: "Rénovation hôtel et restaurant à Saint-Malo",
    seoDescription:
      "Rénovation d'hôtels, restaurants et commerces à Saint-Malo avec revêtement adhésif Cover Styl' : sans démolition, hors saison ou en horaires décalés.",
  },
  {
    slug: "boat",
    name: "REFIT Boat",
    title: "Intérieurs de bateaux",
    pitch: "Un carré refait à neuf, sans alourdir le bateau",
    intro:
      "Carré, cabines, cuisine, boiseries, hublots : nous rénovons l'intérieur de votre bateau avec des revêtements légers et résistants, adaptés aux espaces contraints et à l'environnement marin. Intervention au port de Saint-Malo et alentours.",
    forWho: "Propriétaires, loueurs, brokers, chantiers nautiques",
    services: [
      { title: "Carré & cabines", text: "Boiseries, portes, placards, tables à cartes." },
      { title: "Cuisine de bord", text: "Plans de travail, façades, habillages." },
      { title: "Hublots & vitrages", text: "Films solaires et d'intimité." },
    ],
    benefits: [
      "Matériaux légers et faciles d'entretien",
      "Valorisation avant revente ou location",
      "Intervention à quai",
    ],
    heading: "Rénovation d'intérieurs de bateaux à Saint-Malo",
    season: {
      title: "L'hivernage, le bon moment pour le carré",
      text: "D'octobre à mars, votre bateau navigue peu. Au port ou au sec, nous refaisons l'intérieur pendant que vous n'en avez pas besoin.",
      points: [
        "Intervention au port ou au sec, selon votre hivernage",
        "Les éléments restent à bord, seul leur aspect change",
        "Intérieur refait pour la remise à l'eau",
      ],
    },
    note: "Intérieur uniquement, ni coque ni pont. Références choisies d'après leur fiche technique, selon l'usage à bord.",
    faq: [
      { q: "Pouvez-vous intervenir à quai ou au sec ?", a: "Oui, dans les deux cas. Nous nous déplaçons là où le bateau hiverne, autour de Saint-Malo et de la Côte d'Émeraude. Il faut un accès à bord et, si possible, de l'électricité." },
      { q: "Et l'humidité ?", a: "La tenue dépend de la référence choisie. Nous la sélectionnons avec vous d'après sa fiche technique, selon l'usage et l'endroit à habiller." },
      { q: "Peut-on habiller du bois verni ?", a: "Souvent oui, après préparation du support. Nous le vérifions lors de la visite avant de vous le confirmer." },
      { q: "Combien de temps dure le chantier ?", a: "Cela dépend de la taille du bateau et des éléments traités. Nous indiquons le délai sur le devis, après la visite." },
      { q: "Quel budget prévoir ?", a: "Il dépend des surfaces et des finitions. Le devis est gratuit, établi après visite : nous ne donnons pas de prix sans avoir vu le bateau." },
      { q: "Rénovez-vous aussi la coque ou le pont ?", a: "Non. Nous intervenons uniquement à l'intérieur : carré, cabines, cuisine de bord, boiseries, hublots." },
    ],
    related: [
      { slug: "glass", text: "Films solaires et d'intimité pour hublots" },
      { slug: "van", text: "Vans et camping-cars : les mêmes contraintes d'espace" },
    ],
    seoTitle: "Rénovation intérieur bateau à Saint-Malo et Dinard",
    seoDescription:
      "Rénovation intérieur bateau à Saint-Malo, Dinard, Côte d'Émeraude : boiseries, carré, cabines habillés de revêtement adhésif, à quai ou au sec. Intérieur uniquement.",
  },
  {
    slug: "van",
    name: "REFIT Van",
    title: "Vans & camping-cars",
    heading: "Relooking intérieur de van et camping-car, de Saint-Malo à Rennes",
    pitch: "Un intérieur de van refait à neuf, sans tout démonter",
    intro:
      "Meubles, placards, plan de travail, crédence, parois : nous habillons l'intérieur de votre van ou de votre camping-car de revêtements adhésifs Cover Styl'. Pas de remplacement, pas de menuiserie à refaire. Nous nous déplaçons chez vous, de Saint-Malo à Rennes.",
    forWho: "Vanlifers, propriétaires de fourgons aménagés et de camping-cars, loueurs, aménageurs",
    services: [
      { title: "Meubles & placards", text: "Façades, portes, caissons et rangements habillés d'une nouvelle finition." },
      { title: "Plan de travail & crédence", text: "Coin cuisine remis au goût du jour, sans changer les éléments." },
      { title: "Parois & habillages", text: "Parois, panneaux et surfaces intérieures, selon le support et l'usage." },
    ],
    benefits: [
      "On garde vos meubles, on change leur aspect",
      "Pose souvent en une à deux journées, selon l'ampleur",
      "Nous venons à vous, de Saint-Malo à Rennes",
    ],
    season: {
      title: "L'hiver, votre van dort. Profitez-en.",
      text: "Quand le van roule peu, il reste chez vous le temps de la pose. Vous le retrouvez refait pour la première sortie du printemps.",
      points: [
        "Créneaux plus souples de novembre à mars",
        "Aucun voyage manqué pendant l'immobilisation",
        "Prêt avant la saison des départs",
      ],
    },
    note: "Films teintés : vitres arrière uniquement. Tenue des revêtements selon la référence choisie et l'usage du véhicule.",
    faq: [
      { q: "Faut-il démonter les meubles ?", a: "Non, en général. Le revêtement se pose sur les surfaces en place. Quelques démontages légers (poignées, charnières) peuvent faciliter la pose." },
      { q: "Quels éléments peut-on rénover ?", a: "Façades de placards, meubles, plan de travail, crédence et parois. Nous confirmons ce qui est réalisable après avoir vu le support." },
      { q: "Vous déplacez-vous ?", a: "Oui. Nous intervenons chez vous, sur la Côte d'Émeraude et jusqu'à Rennes, Saint-Brieuc et Granville. Ailleurs, contactez-nous pour en parler." },
      { q: "Combien de temps le véhicule est-il immobilisé ?", a: "Pour un van, la pose se fait souvent en une à deux journées, d'après le fabricant. Le délai exact dépend du projet et figure sur le devis." },
      { q: "Comment l'entretenir ?", a: "Avec un chiffon doux et de l'eau savonneuse. Évitez les produits abrasifs. La tenue dépend de la référence choisie et de l'usage." },
      { q: "Peut-on teinter les vitres ?", a: "Seulement à l'arrière (vitres arrière et latérales arrière). À l'avant, la loi impose au moins 70 % de transmission lumineuse : pas de film teinté sur le pare-brise ni sur les vitres latérales avant." },
    ],
    related: [
      { slug: "glass", text: "Films pour les vitres arrière" },
      { slug: "boat", text: "Intérieurs de bateaux : les mêmes contraintes d'espace" },
    ],
    seoTitle: "Relooking van et camping-car, Saint-Malo et Rennes",
    seoDescription:
      "Relooking intérieur de van et camping-car : meubles, plan de travail, parois en revêtement adhésif Cover Styl'. Poseur à Saint-Malo, déplacement jusqu'à Rennes.",
  },
];

export function getUnivers(slug: UniversSlug): Univers {
  const u = univers.find((item) => item.slug === slug);
  if (!u) throw new Error(`Univers inconnu : ${slug}`);
  return u;
}
