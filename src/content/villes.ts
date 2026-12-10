import type { UniversSlug } from "./univers";

// Pages locales « prestation × ville » (ex. /glass/rennes) : la page de l'univers, adaptée à la ville.
// Chaque page doit apporter un contenu propre à la ville (contexte, angle de la prestation, questions locales,
// trajet réel) : des pages identiques au nom de ville près sont traitées comme du spam par Google.
// Trajets : voiture depuis le centre de Saint-Malo (site.base), IGN Géoplateforme (itinéraire BD TOPO),
// coordonnées des communes geo.api.gouv.fr — calculés le 10/12/2026.

export type Ville = {
  slug: string;
  name: string;
  /** « à Rennes », « au Mont-Saint-Michel »… */
  in: string;
  department: "Ille-et-Vilaine" | "Côtes-d'Armor" | "Manche";
  km: number;
  minutes: number;
  /** Communes voisines desservies au passage. */
  near: string[];
  /** Contexte local, affiché en tête de chaque page de la ville. */
  context: string;
  /** Angle de chaque prestation proposée dans la ville. Une prestation absente = pas de page. */
  univers: Partial<Record<UniversSlug, string>>;
  /** Questions propres à la ville (ajoutées aux questions de la prestation). */
  faq: { q: string; a: string }[];
};

// Réponses réutilisées par plusieurs villes (même situation, même réponse honnête)
const FAQ_SECTEUR_PROTEGE = {
  q: "Mon logement est en secteur protégé : est-ce possible ?",
  a: "À l'intérieur (cuisine, meubles, portes), rien ne change en façade. Pour un film sur une fenêtre visible de la rue, en secteur protégé ou aux abords d'un monument historique, l'aspect extérieur peut être encadré : renseignez-vous en mairie avant un film teinté ou miroir. Nous vous orientons vers une référence discrète.",
};
const FAQ_BORD_DE_MER = {
  q: "Les revêtements conviennent-ils en bord de mer ?",
  a: "À l'intérieur, oui : nous choisissons la référence d'après sa fiche technique, selon l'humidité de la pièce et l'usage. Pour une surface exposée directement aux intempéries, nous vous disons lors de la visite si un revêtement convient.",
};
const FAQ_SAISON = {
  q: "Quand rénover un établissement saisonnier ?",
  a: "Hors saison, de préférence : la pose est courte et l'établissement est prêt pour la reprise. Les horaires décalés se discutent selon le chantier.",
};

export const villes: Ville[] = [
  {
    slug: "rennes",
    name: "Rennes",
    in: "à Rennes",
    department: "Ille-et-Vilaine",
    km: 69,
    minutes: 65,
    near: ["Cesson-Sévigné", "Saint-Grégoire", "Bruz", "Pacé", "Betton", "Chantepie"],
    context:
      "À Rennes, beaucoup de logements sont des appartements, des immeubles anciens du centre aux résidences récentes, et une grande partie est louée. Rénover sans gros travaux y a du sens : pas de gravats à descendre, pas de bruit qui dure pour les voisins, un logement immobilisé peu de temps.",
    univers: {
      home: "En appartement, remplacer une cuisine est un chantier lourd : dépose, évacuation, plomberie. L'habiller garde l'implantation et l'électroménager en place. Une solution appréciée des propriétaires bailleurs, entre deux locations.",
      glass:
        "Les grandes baies des résidences récentes et les vérandas chauffent vite l'été. Les rez-de-chaussée sur rue manquent d'intimité. Un film solaire limite la chaleur et l'éblouissement. Un film dépoli ou occultant protège des regards, sans changer les vitrages.",
      pro: "Commerces du centre, restaurants, bureaux et cabinets : nous rafraîchissons comptoirs, mobilier et vitrines sans longue fermeture, en planifiant le chantier avec vous.",
      van: "Nous venons chez vous dans la métropole rennaise : meubles, plan de travail, crédence et parois de votre van ou camping-car sont habillés sans démonter l'aménagement.",
    },
    faq: [
      {
        q: "Faut-il l'accord de la copropriété ?",
        a: "Pour l'intérieur de votre logement (cuisine, portes, placards), en général non : rien n'est démoli et les parties communes ne sont pas touchées. Pour un film posé sur des fenêtres, le règlement de copropriété peut encadrer l'aspect des façades : vérifiez-le avant un film teinté ou miroir.",
      },
      {
        q: "Est-ce adapté à un logement mis en location ?",
        a: "Oui : la pose est courte, se fait entre deux locataires, et le logement retrouve un aspect neuf sans travaux lourds. Nous indiquons le délai exact sur le devis.",
      },
    ],
  },
  {
    slug: "saint-brieuc",
    name: "Saint-Brieuc",
    in: "à Saint-Brieuc",
    department: "Côtes-d'Armor",
    km: 91,
    minutes: 89,
    near: ["Plérin", "Langueux", "Trégueux", "Ploufragan", "Hillion"],
    context:
      "Préfecture des Côtes-d'Armor, Saint-Brieuc s'étend du centre-ville jusqu'à la baie et au port du Légué. Maisons de l'agglomération, appartements du centre, commerces et bateaux : nous intervenons dans toute la baie de Saint-Brieuc.",
    univers: {
      home: "Beaucoup de cuisines de l'agglomération briochine sont encore saines mais datées. Nous changeons l'aspect des façades, du plan de travail et de la crédence sans remplacer les meubles.",
      glass:
        "Façades tournées vers la baie, vérandas, bureaux vitrés : un film solaire réduit la surchauffe et l'éblouissement. Un film d'intimité ou de sécurité protège les rez-de-chaussée sur rue.",
      pro: "Commerces du centre-ville, restaurants du Légué, bureaux et cabinets : comptoirs, tables et mobilier retrouvent un aspect neuf, sans démolition.",
      boat: "Au port du Légué et dans les ports de la baie, nous rénovons carré, cabines et boiseries pendant l'hivernage, à quai ou au sec.",
      van: "Nous venons chez vous dans l'agglomération briochine pour habiller meubles, plan de travail et parois de votre van ou camping-car.",
    },
    faq: [FAQ_BORD_DE_MER],
  },
  {
    slug: "granville",
    name: "Granville",
    in: "à Granville",
    department: "Manche",
    km: 101,
    minutes: 106,
    near: ["Donville-les-Bains", "Saint-Pair-sur-Mer", "Jullouville", "Bréhal"],
    context:
      "Port de pêche et de plaisance, station balnéaire et haute ville fortifiée : Granville mêle résidences principales, maisons de vacances, commerces et établissements saisonniers. Nous y venons depuis Saint-Malo, par la baie du Mont-Saint-Michel.",
    univers: {
      home: "Résidence principale ou maison de vacances : une cuisine relookée sans travaux est prête rapidement, sans gravats ni artisan à coordonner pendant votre absence.",
      glass:
        "Face à la mer, la lumière et la réverbération sont fortes. Un film solaire limite la chaleur et l'éblouissement derrière les baies. Un film d'intimité protège les rez-de-chaussée des rues passantes.",
      pro: "Hôtels, restaurants et commerces du port ou de la haute ville : nous rénovons hors saison, pour que l'établissement soit prêt à la reprise.",
      boat: "Au port de Granville, nous rénovons l'intérieur de votre bateau pendant l'hivernage : carré, cabines, cuisine de bord, boiseries.",
      van: "Nous venons chez vous autour de Granville pour habiller l'intérieur de votre van ou camping-car avant la saison.",
    },
    faq: [FAQ_BORD_DE_MER, FAQ_SAISON],
  },
  {
    slug: "dinan",
    name: "Dinan",
    in: "à Dinan",
    department: "Côtes-d'Armor",
    km: 33,
    minutes: 43,
    near: ["Lanvallay", "Quévert", "Taden", "Léhon", "Plélan-le-Petit"],
    context:
      "Cité médiévale au bord de la Rance, Dinan compte de nombreuses maisons anciennes, à pans de bois ou en pierre, et un port de plaisance. Dans l'ancien, rénover sans démolir préserve ce qui fait le charme des lieux.",
    univers: {
      home: "Dans une maison ancienne, changer une cuisine ou des placards abîme souvent murs et sols. L'habillage change l'aspect des meubles en place et laisse le bâti intact.",
      glass:
        "Fenêtres sur rue étroite, vitrines de commerçants, vérandas : un film dépoli ou occultant préserve l'intimité, un film solaire limite la chaleur l'été, sans toucher aux menuiseries.",
      pro: "Restaurants, crêperies, boutiques et chambres d'hôtes du centre historique : nous rafraîchissons comptoirs, tables et mobilier hors saison ou en horaires décalés.",
      boat: "Au port de Dinan, sur la Rance, nous rénovons l'intérieur de votre bateau à quai : carré, cabines, boiseries.",
      van: "Nous venons chez vous autour de Dinan pour habiller l'intérieur de votre van ou camping-car.",
    },
    faq: [FAQ_SECTEUR_PROTEGE],
  },
  {
    slug: "dinard",
    name: "Dinard",
    in: "à Dinard",
    department: "Ille-et-Vilaine",
    km: 11,
    minutes: 27,
    near: ["Saint-Lunaire", "Saint-Briac-sur-Mer", "Pleurtuit", "La Richardais"],
    context:
      "Station balnéaire face à Saint-Malo, Dinard est connue pour ses villas et compte de nombreuses résidences secondaires et locations saisonnières. C'est notre zone la plus proche, de l'autre côté de la Rance.",
    univers: {
      home: "Villas, appartements et locations saisonnières : une cuisine ou une salle de bain relookée entre deux saisons, sans travaux lourds, pour retrouver un intérieur neuf avant l'été.",
      glass:
        "Baies face à la mer, vérandas, rez-de-jardin : un film solaire limite la chaleur et l'éblouissement. Un film d'intimité protège des regards sur les promenades.",
      pro: "Hôtels, restaurants et commerces de la station : nous rénovons hors saison, chambre par chambre si besoin, pour garder l'établissement prêt.",
      boat: "Au port de plaisance de Dinard et sur la Rance, nous rénovons l'intérieur de votre bateau pendant l'hivernage, à quai ou au sec.",
      van: "Nous venons chez vous autour de Dinard pour habiller meubles, plan de travail et parois de votre van ou camping-car.",
    },
    faq: [FAQ_BORD_DE_MER, FAQ_SAISON],
  },
  {
    slug: "cancale",
    name: "Cancale",
    in: "à Cancale",
    department: "Ille-et-Vilaine",
    km: 16,
    minutes: 26,
    near: ["Saint-Coulomb", "Saint-Méloir-des-Ondes", "La Gouesnière"],
    context:
      "Sur la baie du Mont-Saint-Michel, Cancale vit de ses huîtres, de son port de la Houle et de ses nombreux restaurants. Beaucoup d'établissements travaillent avec la saison : le bon moment pour rénover, c'est quand ils sont au calme.",
    univers: {
      home: "Maisons de pêcheurs, résidences secondaires, locations saisonnières : cuisine et mobilier relookés sans travaux, prêts avant les vacances.",
      glass:
        "Façades exposées au soleil et à la réverbération de la baie : un film solaire limite la chaleur. Un film d'intimité protège les rez-de-chaussée sur le port.",
      pro: "Restaurants et commerces du port de la Houle : tables, comptoirs et mobilier rénovés hors saison, sans démolition et sans fermer longtemps.",
      boat: "À Cancale et autour de la baie, nous rénovons l'intérieur de votre bateau là où il hiverne : carré, cabines, boiseries.",
      van: "Nous venons chez vous autour de Cancale pour habiller l'intérieur de votre van ou camping-car.",
    },
    faq: [FAQ_SAISON, FAQ_BORD_DE_MER],
  },
  {
    slug: "combourg",
    name: "Combourg",
    in: "à Combourg",
    department: "Ille-et-Vilaine",
    km: 43,
    minutes: 53,
    near: ["Tinténiac", "Pleugueneuc", "Meillac", "Dingé"],
    context:
      "Entre Saint-Malo et Rennes, Combourg et sa campagne comptent surtout des maisons individuelles, souvent avec des cuisines et des menuiseries d'origine. Elles se prêtent bien à une rénovation sans démolition.",
    univers: {
      home: "Cuisine, placards, portes intérieures et escalier : nous changeons l'aspect de l'existant sans le remplacer. Les meubles en bon état restent en place.",
      glass:
        "Vérandas et baies exposées plein sud : un film solaire limite la surchauffe l'été. Un film dépoli ou occultant préserve l'intimité côté rue.",
      pro: "Commerces, restaurants et gîtes du pays de Combourg : mobilier et comptoirs rénovés sans fermeture prolongée.",
      van: "Nous venons chez vous autour de Combourg pour habiller l'intérieur de votre van ou camping-car.",
    },
    faq: [
      {
        q: "Peut-on habiller des menuiseries anciennes ?",
        a: "Souvent oui, si le support est sain et stable. Nous vérifions l'état des portes, placards et escaliers lors de la visite avant de vous le confirmer.",
      },
    ],
  },
  {
    slug: "fougeres",
    name: "Fougères",
    in: "à Fougères",
    department: "Ille-et-Vilaine",
    km: 92,
    minutes: 87,
    near: ["Lécousse", "Javené", "Laignelet", "Beaucé"],
    context:
      "Ville de caractère autour de son château médiéval, Fougères mêle maisons anciennes du centre, pavillons et commerces. Nous y intervenons pour les particuliers comme pour les professionnels.",
    univers: {
      home: "Cuisines et meubles datés mais solides : un revêtement change leur aspect sans les remplacer, en quelques jours.",
      glass:
        "Vitrines, bureaux et vérandas : un film solaire limite la chaleur l'été. Un film d'intimité ou de sécurité protège les rez-de-chaussée sur rue.",
      pro: "Commerces du centre, restaurants, bureaux : comptoirs, mobilier et vitrines rénovés sans démolition.",
      van: "Nous venons chez vous autour de Fougères pour habiller l'intérieur de votre van ou camping-car.",
    },
    faq: [FAQ_SECTEUR_PROTEGE],
  },
  {
    slug: "avranches",
    name: "Avranches",
    in: "à Avranches",
    department: "Manche",
    km: 67,
    minutes: 70,
    near: ["Saint-Martin-des-Champs", "Ponts", "Marcey-les-Grèves", "Saint-Quentin-sur-le-Homme"],
    context:
      "Face à la baie du Mont-Saint-Michel, Avranches et son sud-Manche comptent des maisons, des commerces et de nombreux hébergements touristiques. Nous y venons depuis Saint-Malo en traversant la baie.",
    univers: {
      home: "Cuisine, salle de bain, placards : un intérieur relooké sans travaux, pour votre résidence ou pour un logement loué aux visiteurs de la baie.",
      glass:
        "Baies tournées vers la baie, vérandas, bureaux vitrés : un film solaire limite la chaleur et l'éblouissement. Un film d'intimité protège les pièces sur rue.",
      pro: "Hôtels, restaurants et commerces : nous rénovons hors saison, pour que l'établissement soit prêt quand les visiteurs reviennent.",
      van: "Nous venons chez vous autour d'Avranches pour habiller l'intérieur de votre van ou camping-car.",
    },
    faq: [FAQ_SAISON],
  },
  {
    slug: "lamballe",
    name: "Lamballe",
    in: "à Lamballe",
    department: "Côtes-d'Armor",
    km: 75,
    minutes: 67,
    near: ["Noyal", "Landéhen", "Andel", "Pléneuf-Val-André"],
    context:
      "Au cœur du Penthièvre, entre Saint-Brieuc et la côte, Lamballe-Armor compte surtout des maisons individuelles, des commerces et des entreprises. Nous y intervenons sur la route de la baie de Saint-Brieuc.",
    univers: {
      home: "Cuisine, placards, portes : nous changeons l'aspect de vos meubles en place, sans les remplacer et sans gravats.",
      glass:
        "Vérandas, baies et bureaux vitrés : un film solaire limite la chaleur l'été. Un film dépoli ou occultant préserve l'intimité.",
      pro: "Commerces, restaurants et bureaux : comptoirs, mobilier et agencements rénovés sans démolition ni longue fermeture.",
      van: "Nous venons chez vous autour de Lamballe pour habiller l'intérieur de votre van ou camping-car.",
    },
    faq: [],
  },
  {
    slug: "saint-cast-le-guildo",
    name: "Saint-Cast-le-Guildo",
    in: "à Saint-Cast-le-Guildo",
    department: "Côtes-d'Armor",
    km: 32,
    minutes: 47,
    near: ["Saint-Jacut-de-la-Mer", "Matignon", "Pléboulle", "Fréhel"],
    context:
      "Station balnéaire de la Côte d'Émeraude, Saint-Cast-le-Guildo compte beaucoup de résidences secondaires, de locations de vacances et un port de plaisance. La rénovation se fait idéalement hors saison.",
    univers: {
      home: "Maison de vacances ou location saisonnière : cuisine et salle de bain relookées sans travaux, prêtes avant l'été.",
      glass:
        "Baies face à la mer et vérandas : un film solaire limite la chaleur et l'éblouissement. Un film d'intimité protège des regards côté plage.",
      pro: "Hôtels, restaurants et commerces de la station : nous rénovons hors saison, sans démolition.",
      boat: "Au port de Saint-Cast et alentour, nous rénovons l'intérieur de votre bateau pendant l'hivernage : carré, cabines, boiseries.",
      van: "Nous venons chez vous autour de Saint-Cast pour habiller l'intérieur de votre van ou camping-car.",
    },
    faq: [FAQ_BORD_DE_MER, FAQ_SAISON],
  },
  {
    slug: "pontorson",
    name: "Pontorson",
    in: "à Pontorson et au Mont-Saint-Michel",
    department: "Manche",
    km: 50,
    minutes: 48,
    near: ["Le Mont-Saint-Michel", "Beauvoir", "Sacey", "Saint-Georges-de-Gréhaigne"],
    context:
      "Porte d'entrée du Mont-Saint-Michel, Pontorson et ses environs accueillent de nombreux hôtels, restaurants, commerces et hébergements de visiteurs. Des établissements très fréquentés, qui doivent rester impeccables.",
    univers: {
      home: "Maisons, gîtes et logements loués aux visiteurs : cuisine et salle de bain relookées sans travaux, pour un aspect neuf en peu de temps.",
      glass:
        "Vitrines, salles de restaurant, vérandas : un film solaire limite la chaleur et l'éblouissement. Un film décoratif ou dépoli habille et protège les vitrages.",
      pro: "Hôtels, restaurants et boutiques : chambres, salles et comptoirs rénovés hors saison ou par zones, pour garder l'établissement ouvert.",
      van: "Nous venons chez vous autour de Pontorson pour habiller l'intérieur de votre van ou camping-car.",
    },
    faq: [FAQ_SAISON, FAQ_SECTEUR_PROTEGE],
  },
];

export const getVille = (slug: string) => villes.find((v) => v.slug === slug);

/** Villes où une prestation est proposée. */
export const villesFor = (u: UniversSlug) => villes.filter((v) => v.univers[u]);

/** « environ 1 h 05 de route » (arrondi aux 5 minutes supérieures). */
export function trajet(v: Ville) {
  const m = Math.ceil(v.minutes / 5) * 5;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return h ? `${h} h${rest ? ` ${String(rest).padStart(2, "0")}` : ""}` : `${m} min`;
}
