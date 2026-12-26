// Lecture des fichiers bruts de GDELT (projet GDELT, base mondiale d'articles de presse, fichiers ouverts) :
// un fichier toutes les 15 minutes, « GKG 2.1 translingue », avec pour chaque article son média, son adresse,
// son titre exact et son ton (mots positifs moins mots négatifs, en % du texte).
import zlib from "node:zlib";

const BASE = "https://data.gdeltproject.org/gdeltv2/";

/** Archive zip à un seul fichier : lit le répertoire central puis décompresse. */
export function dezipper(b) {
  let e = b.length - 22;
  while (e >= 0 && b.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error("archive zip illisible");
  const c = b.readUInt32LE(e + 16), taille = b.readUInt32LE(c + 20), l = b.readUInt32LE(c + 42);
  const d = l + 30 + b.readUInt16LE(l + 26) + b.readUInt16LE(l + 28), donnees = b.subarray(d, d + taille);
  return b.readUInt16LE(c + 10) === 0 ? donnees : zlib.inflateRawSync(donnees);
}

const NOMMEES = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: "\u00a0", laquo: "«", raquo: "»", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", hellip: "…", ndash: "–", mdash: "—", eacute: "é", egrave: "è", agrave: "à", ccedil: "ç", ecirc: "ê", euml: "ë", Eacute: "É" };
export const decoder = (s) => String(s || "").replace(/&#x([0-9a-f]+);/gi, (_, x) => String.fromCodePoint(parseInt(x, 16)))
  .replace(/&#(\d+);/g, (_, x) => String.fromCodePoint(+x)).replace(/&([a-z]+);/gi, (m, x) => NOMMEES[x] ?? m);

/** Articles en français d'un fichier GKG décompressé : [{vu, publie, media, lien, ton, titre}]. */
export function articlesFrancais(b) {
  const out = [];
  let i = 0;
  while ((i = b.indexOf("srclc:fra", i)) >= 0) {
    const d = b.lastIndexOf(10, i) + 1;
    let f = b.indexOf(10, i);
    if (f < 0) f = b.length;
    const c = b.toString("utf8", d, f).split("\t");
    i = f;
    const extras = c[26] || "", titre = decoder(decoder((/<PAGE_TITLE>([\s\S]*?)<\/PAGE_TITLE>/.exec(extras) || [])[1])).replace(/\s+/g, " ").trim();
    if (!titre || !/^https?:/.test(c[4] || "")) continue;
    out.push({ vu: c[1], publie: (/<PAGE_PRECISEPUBTIMESTAMP>(\d{14})</.exec(extras) || [])[1] || "", media: c[3], lien: c[4], ton: Math.round(parseFloat(c[15]) * 10) / 10 || 0, titre });
  }
  return out;
}

/** Télécharge un fichier (nom AAAAMMJJHHMMSS) ; null s'il n'existe pas (GDELT saute parfois un quart d'heure). */
export async function lireFichier(h) {
  for (let essai = 0; ; essai++) {
    try {
      const r = await fetch(`${BASE}${h}.translation.gkg.csv.zip`, { signal: AbortSignal.timeout(60000) });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(`GDELT ${r.status}`);
      return articlesFrancais(dezipper(Buffer.from(await r.arrayBuffer())));
    } catch (e) { if (essai >= 3) throw new Error(`${h} : ${e.message}`); await new Promise((r) => setTimeout(r, 2000 * 2 ** essai)); }
  }
}

const deuxCh = (n) => String(n).padStart(2, "0");
export const nomFichier = (d) => `${d.getUTCFullYear()}${deuxCh(d.getUTCMonth() + 1)}${deuxCh(d.getUTCDate())}${deuxCh(d.getUTCHours())}${deuxCh(Math.floor(d.getUTCMinutes() / 15) * 15)}00`;
export const dateFichier = (h) => new Date(Date.UTC(+h.slice(0, 4), +h.slice(4, 6) - 1, +h.slice(6, 8), +h.slice(8, 10), +h.slice(10, 12)));

/** Tous les quarts d'heure de `debut` (exclu) à `fin` (inclus). */
export function quarts(debut, fin) {
  const out = [];
  for (let t = +debut + 9e5; t <= +fin; t += 9e5) out.push(nomFichier(new Date(t)));
  return out;
}
