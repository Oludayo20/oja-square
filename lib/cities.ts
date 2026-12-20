/**
 * Nigerian cities for "{product} in {city}" pages, Jiji's strongest
 * search pattern ("iphone 13 in lagos", "ankara in abuja").
 *
 * A store's city is whatever the merchant typed at onboarding
 * (`businessCity`: "Ikeja", "Lagos State", "FCT", "PH"). `cityOf` maps that
 * text onto one city here by whole-word aliases, so "Ikeja" and "lekki
 * phase 1" both land on Lagos, and "Aba" never matches "Calabar".
 *
 * Neighbourhoods map to their city on purpose: shoppers search "in Lagos"
 * far more than "in Ikeja", and one strong Lagos page beats ten thin ones.
 */

export interface City {
  slug: string;
  name: string;
  /** Lowercase whole words or phrases that mean this city. */
  aliases: string[];
}

export const CITIES: City[] = [
  {
    slug: "lagos",
    name: "Lagos",
    aliases: [
      "lagos", "ikeja", "lekki", "yaba", "surulere", "ikorodu", "victoria island", "vi", "ajah", "festac",
      "ikoyi", "oshodi", "maryland", "gbagada", "magodo", "ojota", "apapa", "agege", "egbeda", "ogba",
      "isolo", "ojo", "badagry", "epe", "ikotun", "alimosho", "mushin", "ketu", "sangotedo", "ilupeju",
      "ogudu", "obalende", "lagos island", "lagos mainland", "ebute metta", "idumota", "oniru", "chevron",
    ],
  },
  {
    slug: "abuja",
    name: "Abuja",
    aliases: [
      "abuja", "fct", "garki", "wuse", "maitama", "gwarinpa", "kubwa", "lugbe", "asokoro", "jabi", "utako",
      "lokogoma", "kado", "gwagwalada", "karu", "nyanya", "apo", "life camp", "jahi", "katampe", "dutse",
    ],
  },
  { slug: "port-harcourt", name: "Port Harcourt", aliases: ["port harcourt", "portharcourt", "ph", "phc", "rivers", "rumuokoro", "trans amadi", "gra port harcourt", "eleme", "obio akpor"] },
  { slug: "ibadan", name: "Ibadan", aliases: ["ibadan", "bodija", "dugbe", "ring road ibadan", "challenge ibadan", "akobo", "ojoo", "oyo"] },
  { slug: "kano", name: "Kano", aliases: ["kano"] },
  { slug: "benin-city", name: "Benin City", aliases: ["benin", "benin city", "edo", "ugbowo", "ekenwan"] },
  { slug: "enugu", name: "Enugu", aliases: ["enugu", "nsukka", "independence layout", "new haven"] },
  { slug: "abeokuta", name: "Abeokuta", aliases: ["abeokuta", "ogun"] },
  { slug: "owerri", name: "Owerri", aliases: ["owerri", "imo"] },
  { slug: "kaduna", name: "Kaduna", aliases: ["kaduna", "zaria"] },
  { slug: "jos", name: "Jos", aliases: ["jos", "plateau"] },
  { slug: "ilorin", name: "Ilorin", aliases: ["ilorin", "kwara"] },
  { slug: "warri", name: "Warri", aliases: ["warri", "effurun"] },
  { slug: "asaba", name: "Asaba", aliases: ["asaba"] },
  { slug: "uyo", name: "Uyo", aliases: ["uyo", "akwa ibom", "eket"] },
  { slug: "calabar", name: "Calabar", aliases: ["calabar", "cross river"] },
  { slug: "onitsha", name: "Onitsha", aliases: ["onitsha"] },
  { slug: "awka", name: "Awka", aliases: ["awka", "anambra", "nnewi"] },
  { slug: "aba", name: "Aba", aliases: ["aba", "ariaria"] },
  { slug: "umuahia", name: "Umuahia", aliases: ["umuahia", "abia"] },
  { slug: "akure", name: "Akure", aliases: ["akure", "ondo"] },
  { slug: "osogbo", name: "Osogbo", aliases: ["osogbo", "oshogbo", "osun", "ile ife", "ife"] },
  { slug: "ado-ekiti", name: "Ado-Ekiti", aliases: ["ado ekiti", "ado-ekiti", "ekiti"] },
  { slug: "abakaliki", name: "Abakaliki", aliases: ["abakaliki", "ebonyi"] },
  { slug: "makurdi", name: "Makurdi", aliases: ["makurdi", "benue"] },
  { slug: "lokoja", name: "Lokoja", aliases: ["lokoja", "kogi"] },
  { slug: "minna", name: "Minna", aliases: ["minna", "niger state"] },
  { slug: "sokoto", name: "Sokoto", aliases: ["sokoto"] },
  { slug: "maiduguri", name: "Maiduguri", aliases: ["maiduguri", "borno"] },
  { slug: "bauchi", name: "Bauchi", aliases: ["bauchi"] },
  { slug: "yola", name: "Yola", aliases: ["yola", "adamawa"] },
  { slug: "ota", name: "Ota", aliases: ["ota", "sango ota", "sango-ota"] },
  { slug: "sagamu", name: "Sagamu", aliases: ["sagamu", "shagamu"] },
  { slug: "ogbomoso", name: "Ogbomoso", aliases: ["ogbomoso", "ogbomosho"] },
];

const BY_SLUG = new Map(CITIES.map((c) => [c.slug, c]));

/** Longest aliases first, so "benin city" beats "benin" and "lagos island" beats "lagos". */
const ALIAS_PATTERNS: Array<{ re: RegExp; city: City; len: number }> = CITIES.flatMap((city) =>
  city.aliases.map((alias) => ({
    re: new RegExp(`(^|[^a-z])${alias.replace(/[-\s]+/g, "[-\\s]+")}([^a-z]|$)`),
    city,
    len: alias.length,
  })),
).sort((a, b) => b.len - a.len);

/** The city a merchant's typed `businessCity` means, or null when it names none of ours. */
export function cityOf(businessCity: string | null | undefined): City | null {
  const text = (businessCity ?? "").toLowerCase().trim();
  if (!text) return null;
  for (const { re, city } of ALIAS_PATTERNS) if (re.test(text)) return city;
  return null;
}

export function getCity(slug: string): City | null {
  return BY_SLUG.get(slug) ?? null;
}
