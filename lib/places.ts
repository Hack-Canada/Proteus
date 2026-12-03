import { bandOf, kmFromVenue } from "./travel";

import { adminLines, cityLines, countryLines } from "./places-data";

export type Place = {
  label: string;
  city: string;
  countryCode: string | null;
  km: number;
};

type City = {
  name: string;
  cc: string;
  admin: string;
  lat: number;
  lon: number;
  pop: number;
};

type Point = { name: string; lat: number; lon: number };
type Region = { cc: string; admin: string };

const CA_REGION: Record<string, string> = {
  ab: "01",
  alberta: "01",
  bc: "02",
  "b c": "02",
  "british columbia": "02",
  mb: "03",
  manitoba: "03",
  nb: "04",
  "new brunswick": "04",
  nl: "05",
  newfoundland: "05",
  "newfoundland and labrador": "05",
  ns: "07",
  "nova scotia": "07",
  on: "08",
  ont: "08",
  ontario: "08",
  ontartio: "08",
  pe: "09",
  pei: "09",
  "prince edward island": "09",
  qc: "10",
  quebec: "10",
  sk: "11",
  saskatchewan: "11",
  yt: "12",
  yukon: "12",
  nt: "13",
  nwt: "13",
  "northwest territories": "13",
  nu: "14",
  nunavut: "14",
};

const US_REGION: Record<string, string> = {
  al: "AL",
  alabama: "AL",
  ak: "AK",
  alaska: "AK",
  az: "AZ",
  arizona: "AZ",
  ar: "AR",
  arkansas: "AR",
  ca: "CA",
  california: "CA",
  co: "CO",
  colorado: "CO",
  ct: "CT",
  connecticut: "CT",
  dc: "DC",
  "washington dc": "DC",
  "district of columbia": "DC",
  de: "DE",
  delaware: "DE",
  fl: "FL",
  florida: "FL",
  ga: "GA",
  georgia: "GA",
  hi: "HI",
  hawaii: "HI",
  id: "ID",
  idaho: "ID",
  il: "IL",
  illinois: "IL",
  in: "IN",
  indiana: "IN",
  ia: "IA",
  iowa: "IA",
  ks: "KS",
  kansas: "KS",
  ky: "KY",
  kentucky: "KY",
  la: "LA",
  louisiana: "LA",
  me: "ME",
  maine: "ME",
  md: "MD",
  maryland: "MD",
  ma: "MA",
  massachusetts: "MA",
  mi: "MI",
  michigan: "MI",
  mn: "MN",
  minnesota: "MN",
  ms: "MS",
  mississippi: "MS",
  mo: "MO",
  missouri: "MO",
  mt: "MT",
  montana: "MT",
  ne: "NE",
  nebraska: "NE",
  nv: "NV",
  nevada: "NV",
  nh: "NH",
  "new hampshire": "NH",
  nj: "NJ",
  "new jersey": "NJ",
  nm: "NM",
  "new mexico": "NM",
  ny: "NY",
  "new york": "NY",
  nc: "NC",
  "north carolina": "NC",
  nd: "ND",
  "north dakota": "ND",
  oh: "OH",
  ohio: "OH",
  ok: "OK",
  oklahoma: "OK",
  or: "OR",
  oregon: "OR",
  pa: "PA",
  pennsylvania: "PA",
  ri: "RI",
  "rhode island": "RI",
  sc: "SC",
  "south carolina": "SC",
  sd: "SD",
  "south dakota": "SD",
  tn: "TN",
  tennessee: "TN",
  tx: "TX",
  texas: "TX",
  ut: "UT",
  utah: "UT",
  vt: "VT",
  vermont: "VT",
  va: "VA",
  virginia: "VA",
  wa: "WA",
  washington: "WA",
  wv: "WV",
  "west virginia": "WV",
  wi: "WI",
  wisconsin: "WI",
  wy: "WY",
  wyoming: "WY",
};

const GB_REGION: Record<string, string> = {
  england: "ENG",
  scotland: "SCT",
  wales: "WLS",
  "northern ireland": "NIR",
};

const COUNTRY_ALIAS: Record<string, string> = {
  "united states of america": "US",
  "united states": "US",
  "united state": "US",
  usa: "US",
  us: "US",
  "united kingdom of great britain and northern ireland": "GB",
  "united kingdom": "GB",
  uk: "GB",
  britain: "GB",
  "great britain": "GB",
  turkiye: "TR",
  turkey: "TR",
};

const CITY_ALIAS: Record<string, string> = {
  "new york": "new york city",
  "quebec city": "quebec",
};

function normalize(raw: string) {
  const text = raw
    .trim()
    .toLowerCase()
    .replaceAll("ã¼", "u")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\u0131/g, "i")
    .replace(/\([^)]*\)/g, " ")
    .replace(/[\\/|]/g, ",")
    .replace(/[.'’]/g, "")
    .replace(/-/g, " ")
    .replace(/[^a-z0-9, ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return text.replace(/^university of /, "");
}

function points(lines: string) {
  const map = new Map<string, Point>();
  for (const line of lines.split("\n")) {
    if (!line) continue;
    const [key, name, lat, lon] = line.split("\t");
    map.set(key, { name, lat: Number(lat), lon: Number(lon) });
  }
  return map;
}

const countries = points(countryLines);
const admins = points(adminLines);

const countryByName = new Map<string, string>();
for (const [code, point] of countries) countryByName.set(normalize(point.name), code);
for (const [name, code] of Object.entries(COUNTRY_ALIAS)) countryByName.set(name, code);

const byName = new Map<string, City[]>();
for (const line of cityLines.split("\n")) {
  if (!line) continue;
  const [name, key, cc, admin, lat, lon, pop] = line.split("\t");
  const city: City = {
    name,
    cc,
    admin,
    lat: Number(lat),
    lon: Number(lon),
    pop: Number(pop),
  };
  const folded = normalize(key);
  const list = byName.get(folded);
  if (list) list.push(city);
  else byName.set(folded, [city]);
}

function regionOf(part: string): Region | null {
  if (CA_REGION[part]) return { cc: "CA", admin: CA_REGION[part] };
  if (US_REGION[part]) return { cc: "US", admin: US_REGION[part] };
  if (GB_REGION[part]) return { cc: "GB", admin: GB_REGION[part] };
  return null;
}

function citiesNamed(name: string) {
  const alias = CITY_ALIAS[name];
  if (alias && byName.has(alias)) return byName.get(alias) ?? [];
  return byName.get(name) ?? [];
}

function countryCode(raw: string | null) {
  if (!raw) return null;
  return countryByName.get(normalize(raw)) ?? null;
}

function toPlace(name: string, area: string | null, cc: string, lat: number, lon: number): Place {
  const country = countries.get(cc)?.name ?? null;
  return {
    label: [name, area && area !== name ? area : null, country !== name ? country : null]
      .filter(Boolean)
      .join(", "),
    city: name,
    countryCode: cc,
    km: kmFromVenue(lat, lon),
  };
}

function fromCity(city: City) {
  const area = admins.get(`${city.cc}.${city.admin}`)?.name ?? null;
  return toPlace(city.name, area, city.cc, city.lat, city.lon);
}

function fromAdmin(region: Region) {
  const point = admins.get(`${region.cc}.${region.admin}`);
  if (!point) return null;
  return toPlace(point.name, null, region.cc, point.lat, point.lon);
}

function fromCountry(cc: string) {
  const point = countries.get(cc);
  if (!point) return null;
  return toPlace(point.name, null, cc, point.lat, point.lon);
}

function peel(phrase: string) {
  const tokens = phrase.split(" ").filter(Boolean);
  for (let len = Math.min(4, tokens.length - 1); len >= 1; len--) {
    const tail = tokens.slice(-len).join(" ");
    const head = tokens.slice(0, -len).join(" ");
    if (tail === "ca" || regionOf(tail) || countryByName.has(tail)) return [head, tail];
  }
  return [phrase];
}

type Parsed = { cities: string[]; regions: Region[]; countries: string[] };

function consume(part: string, appCountry: string | null, into: Parsed) {
  if (part === "ca") {
    if (appCountry === "US") into.regions.push({ cc: "US", admin: "CA" });
    else into.countries.push("CA");
    return;
  }
  const region = regionOf(part);
  const country = countryByName.get(part);
  const named = citiesNamed(part);
  // "Gatineau, Quebec": Quebec is both a city and a province. Once a city is
  // already chosen, a later province name only narrows it.
  if (region && (named.length === 0 || into.cities.length > 0)) {
    into.regions.push(region);
    return;
  }
  if (country && !region && named.length === 0) {
    into.countries.push(country);
    return;
  }
  if (part) into.cities.push(part);
}

// ponytail: local gazetteer, no network on the reimbursements page. Towns under 10k
// outside Canada use their state center; under 80k outside the US use the country
// center. Upgrade path: lower those cutoffs in places-data.ts.
export function findPlace(travelFrom: string | null, country: string | null): Place | null {
  const text = normalize(travelFrom ?? "");
  if (!text) return null;
  const appCountry = countryCode(country);

  let parts = text.split(",").map((part) => part.trim()).filter(Boolean);
  if (parts.length === 1) {
    const region = regionOf(parts[0]);
    if (region && citiesNamed(parts[0]).length === 0) return fromAdmin(region);
    parts = peel(parts[0]);
  }

  const parsed: Parsed = { cities: [], regions: [], countries: [] };
  for (const part of parts) consume(part, appCountry, parsed);

  let best: { score: number; city: City } | null = null;
  for (const name of parsed.cities) {
    for (const hit of citiesNamed(name)) {
      const regionOk = parsed.regions.some((region) => region.cc === hit.cc && region.admin === hit.admin);
      if (parsed.regions.length > 0 && !regionOk) continue;
      let score = Math.log10(hit.pop + 10);
      if (regionOk) score += 5;
      if (parsed.countries.includes(hit.cc)) score += 3;
      if (appCountry && hit.cc === appCountry) score += 2;
      if (
        parsed.regions.length === 0 &&
        parsed.countries.length === 0 &&
        appCountry &&
        hit.cc !== appCountry
      ) {
        score -= 3;
      }
      if (!best || score > best.score) best = { score, city: hit };
    }
  }
  if (best) return fromCity(best.city);

  for (const region of parsed.regions) {
    const place = fromAdmin(region);
    if (place) return place;
  }
  for (const cc of parsed.countries) {
    const place = fromCountry(cc);
    if (place) return place;
  }
  return null;
}

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(`places: ${message}`);
}

function check(from: string, country: string, band: string, label: string) {
  const place = findPlace(from, country);
  assert(!!place, `missing ${from}`);
  assert(bandOf(place!.km) === band, `${from} -> ${place!.label} ${place!.km}km`);
  assert(place!.label.includes(label), `${from} label ${place!.label}`);
}

function selfCheck() {
  check("Vancouver, BC", "Canada", "Far", "British Columbia");
  check("Waterloo, ON", "Canada", "Nearby", "Ontario");
  check("London, ON", "Canada", "Nearby", "Ontario");
  check("London, UK", "United Kingdom of Great Britain and Northern Ireland", "Very far", "London");
  check("Toronto", "Canada", "Local", "Toronto");
  check("Montreal, CA", "Canada", "Regional", "Quebec");
  check("Waterloo, CA", "Canada", "Nearby", "Ontario");
  check("Los Angeles, CA", "United States of America", "Far", "California");
  check("India", "India", "Very far", "India");
  check("Alberta", "Canada", "Far", "Alberta");
  check("University of Waterloo", "Canada", "Nearby", "Waterloo");
  check("Ottawa, Ontartio", "Canada", "Regional", "Ontario");
  check("Madison, SD, USA", "United States of America", "Far", "South Dakota");
  check("Türkiye", "TÃ¼rkiye", "Very far", "Turkey");
  assert(
    findPlace(
      "I don't need reimbursement I just saw the 67 and wanted to mark down my appreciation for that.",
      "United States of America",
    ) === null,
    "junk should stay unmatched",
  );
}

selfCheck();
