// Présence des candidats dans les médias (onglet Citations de l'application) :
//  1. les articles de presse dont le titre nomme le candidat : fichiers bruts de GDELT (presse en ligne en
//     français, relevée tous les quarts d'heure, avec le ton de chaque article), complétés par les flux RSS
//     politiques des journaux ;
//  2. ses passages à la télévision et à la radio : épisodes de podcasts des émissions (annuaire Apple Podcasts
//     et flux RSS des émissions). « invité » quand il est interviewé, « sujet » quand l'émission parle de lui.
//
// Écrit data/medias/index.json (compteurs par semaine) et data/medias/<candidat>.json (listes complètes, lues par
// l'app quand on ouvre l'onglet), ainsi que data/medias/tonalite.json (ton des 30 derniers jours) et sa copie
// data/tonalite.json, que le script du Google Sheet recopie dans le classeur. Chaque passage ajoute les nouveautés à ce qui est déjà enregistré. Exécuté chaque jour par
// .github/workflows/donnees-quotidiennes.yml.
//
// Usage : node scripts/importer-medias.mjs [data]
//   MEDIAS_BUDGET_MIN : durée maximale de la lecture de GDELT, en minutes (15 par défaut ; la suite est reprise le lendemain)
//   MEDIAS_SANS_FLUX=1 : ne pas lire les flux RSS des journaux
import fs from "node:fs";
import path from "node:path";
import { lireFichier, quarts, nomFichier, dateFichier, decoder } from "./gdelt.mjs";

export const SEUIL_NEGATIF = -2, SEUIL_POSITIF = 2; // ton (en %) à partir duquel un article est dit négatif ou positif
const EXEMPLES = 6;
export const ENTETE_TONALITE = ["personnalite", "periode_debut", "periode_fin", "articles", "negatifs", "neutres", "positifs", "ton_moyen", "mis_a_jour"];
export const ENTETE_TONALITE_ARTICLES = ["personnalite", "sens", "ton", "titre", "media", "lien"];

export const DEBUT = "2026-09-01"; // les articles sont relevés depuis cette date

export const sansAccents = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’‘ʼ]/g, "'").replace(/[\s\u00a0\u202f]+/g, " ").toLowerCase().trim();
const mots = (s) => " " + sansAccents(s).replace(/[^a-z0-9]+/g, " ").trim() + " ";

// Contexte politique exigé quand le nom de famille seul est ambigu (Philippe, Roussel, Hollande…).
const POLITIQUE = / (presidentielle|candidat\w*|primaire|elysee|matignon|gauche|droite|centre|sondage\w*|macron|lecornu|attal|retailleau|lisnard|bardella|le pen|melenchon|glucksmann|zemmour|ps|lr|rn|lfi|pcf|insoumis\w*|communiste\w*|socialiste\w*|horizons|renaissance) /;
const P = (cle, nom, sur, ambigu, sauf) => ({ cle, nom, sur, ambigu, sauf });
/** cle = identifiant de l'onglet « fiches » ; sur : suffit à reconnaître la personne ; ambigu : demande un contexte politique. */
export const PERSONNES = [
  P("lepen", "Marine Le Pen", / le pen /, null, / (jean marie|marion|marion marechal|yann|pierrette|caroline|marie caroline) le pen /g),
  P("bardella", "Jordan Bardella", / bardella /),
  P("melenchon", "Jean-Luc Mélenchon", / melenchon /),
  P("philippe", "Édouard Philippe", / edouard philippe /, "Philippe"),
  P("glucksmann", "Raphaël Glucksmann", / glucksmann /, null, / andre glucksmann /g),
  P("retailleau", "Bruno Retailleau", / retailleau /),
  P("attal", "Gabriel Attal", / attal /, null, / (yvan|ben|sylvain|jose|jean pierre|maurice|charles) attal /g),
  P("lisnard", "David Lisnard", / lisnard /),
  P("zemmour", "Éric Zemmour", / zemmour /),
  P("tondelier", "Marine Tondelier", / tondelier /),
  P("roussel", "Fabien Roussel", / fabien roussel /, "Roussel"),
  P("nda", "Nicolas Dupont-Aignan", / dupont aignan /),
  P("arthaud", "Nathalie Arthaud", / nathalie arthaud /, "Arthaud"),
  P("villepin", "Dominique de Villepin", / villepin /),
  P("hollande", "François Hollande", / francois hollande /, "Hollande"),
  P("ruffin", "François Ruffin", / francois ruffin /, "Ruffin"),
  P("bertrand", "Xavier Bertrand", / xavier bertrand /),
  P("asselineau", "François Asselineau", / francois asselineau /, "Asselineau"),
  P("lagarde", "Christine Lagarde", / christine lagarde /),
  P("polony", "Natacha Polony", / polony /),
  P("riner", "Teddy Riner", / riner /),
  P("bouamrane", "Karim Bouamrane", / bouamrane /),
];

/** Candidats nommés dans un titre. */
export function nommes(titre) {
  const m = mots(titre), out = [];
  for (const p of PERSONNES) {
    const t = p.sauf ? m.replace(p.sauf, " ") : m;
    if (p.sur.test(t)) { out.push(p.cle); continue; }
    // nom de famille seul : avec majuscule, sans prénom devant ni autre nom derrière, dans un titre politique
    if (p.ambigu && new RegExp(`(?:^|[^\\p{L}-])(?<!(?:roi|prince|saint|père|frère)\\s)${p.ambigu}(?=(?! de )$|[^\\p{L}\\s-]|\\s+[^\\p{Lu}\\s])`, "u").test(titre)
      && !new RegExp(`\\p{Lu}[\\p{L}.]*[\\s-]+${p.ambigu}`, "u").test(titre) && POLITIQUE.test(t)) out.push(p.cle);
  }
  return out;
}

/* ---- articles ---- */
export const domaine = (u) => { try { return new URL(u).hostname.replace(/^(www|m|amp|mobile)\./, ""); } catch (e) { return ""; } };
/** Adresse sans paramètres ni protocole : sert à reconnaître deux fois le même article. */
export const cleLien = (u) => String(u || "").replace(/^https?:\/\/(www|m|amp|mobile)?\.?/, "").replace(/[?#].*$/, "").replace(/\/(amp)?\/?$/, "").toLowerCase();

/** Retire le nom du site à la fin du titre (« … - Le Parisien », « … | TF1 INFO »). */
export function titreSansSite(titre, media) {
  let t = String(titre || "").replace(/[\s\u00a0]+/g, " ").trim();
  const site = sansAccents(media).replace(/\.[a-z]+$/, "").replace(/[^a-z0-9]/g, "");
  for (let i = 0; i < 3; i++) {
    const m = /^(.{15,}?)\s*(?:[|•·]|\s[-–—:])\s*([^|•·]{2,45})$/.exec(t.replace(/^(.*)(\s[-–—|•·]\s)/, "$1$2"));
    const k = t.match(/^(.*\S)\s*(?:[|•·]|\s[-–—])\s+([^|•·–—]{2,45})$/) || m;
    if (!k) break;
    const fin = sansAccents(k[2]).replace(/[^a-z0-9]/g, ""), court = fin.replace(/^(le|la|les|l)/, "");
    if (k[1].length >= 15 && fin.length > 1 && (site.includes(fin) || fin.includes(site) || (court.length > 3 && site.includes(court)) || /^(actualites?|politique|france|video|direct|elections?|presidentielle2027|infosnews|news|info|abonnes)$/.test(fin))) t = k[1].trim();
    else break;
  }
  return t;
}
const cleTitre = (t) => mots(t).trim().slice(0, 90);
const jourParis = (d) => d.toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });

/** Article brut → {date, titre, media, lien, ton} ; null s'il est plus ancien que le début du relevé. */
export function article(a) {
  const vu = dateFichier(a.vu), pub = a.publie ? dateFichier(a.publie) : null;
  const d = pub && pub <= vu && pub > new Date("2000-01-01") ? pub : vu, date = jourParis(d);
  if (date < DEBUT) return null;
  const media = domaine(a.lien) || a.media;
  return { date, titre: titreSansSite(a.titre, media), media, lien: a.lien, ton: a.ton ?? null };
}

/**
 * Ajoute des articles à la liste d'un candidat. Une ligne = [date, titre, média, lien, ton, autres médias].
 * Le même titre publié ailleurs à trois jours près (dépêche reprise, journaux d'un même groupe) est regroupé.
 */
export function ajouterArticles(liste, nouveaux) {
  const parLien = new Map(), parTitre = new Map();
  for (const l of liste) { parLien.set(cleLien(l[3]), l); parTitre.set(cleTitre(l[1]), l); }
  let n = 0;
  for (const a of nouveaux) {
    const u = cleLien(a.lien), deja = parLien.get(u);
    if (deja) { if (deja[4] == null && a.ton != null) deja[4] = a.ton; continue; }
    const k = cleTitre(a.titre), meme = parTitre.get(k);
    if (meme && Math.abs(Date.parse(meme[0]) - Date.parse(a.date)) <= 3 * 864e5) {
      if (meme[2] !== a.media && !meme[5].includes(a.media)) meme[5].push(a.media);
      if (a.date < meme[0]) meme[0] = a.date;
      if (meme[4] == null) meme[4] = a.ton;
      parLien.set(u, meme);
      continue;
    }
    const l = [a.date, a.titre, a.media, a.lien, a.ton, []];
    liste.push(l); parLien.set(u, l); parTitre.set(k, l); n++;
  }
  liste.sort((x, y) => y[0].localeCompare(x[0]));
  return n;
}

/* ---- flux RSS des journaux ---- */
// Flux publiés par les journaux pour être repris (titre et lien) ; ils complètent GDELT, qui ne lit pas tout
// (ni Le Monde ni Libération, par exemple). Seuls figurent ici ceux dont le robots.txt autorise les programmes.
export const FLUX = [
  "https://www.lemonde.fr/politique/rss_full.xml", "https://www.lemonde.fr/election-presidentielle-2027/rss_full.xml",
  "https://www.lefigaro.fr/rss/figaro_politique.xml", "https://www.liberation.fr/arc/outboundfeeds/rss/category/politique/?outputType=xml",
  "https://www.20minutes.fr/feeds/rss-politique.xml", "https://www.franceinfo.fr/politique.rss", "https://www.bfmtv.com/rss/politique/",
  "https://feeds.leparisien.fr/leparisien/rss/politique", "https://www.nouvelobs.com/politique/rss.xml",
  "https://www.lexpress.fr/arc/outboundfeeds/rss/politique.xml",
  "https://www.huffingtonpost.fr/politique/rss_headline.xml", "https://www.france24.com/fr/france/rss", "https://lcp.fr/rss.xml",
  "https://www.ladepeche.fr/actu/politique/rss.xml", "https://www.latribune.fr/feed.xml",
  "https://www.ledauphine.com/politique/rss", "https://www.mediapart.fr/articles/feed", "https://www.sudradio.fr/feed",
];
const balise = (x, k) => { const m = new RegExp(`<${k}(?:\\s[^>]*)?>([\\s\\S]*?)</${k}>`).exec(x); return m ? decoder(decoder(m[1].replace(/<!\[CDATA\[|\]\]>/g, ""))).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : ""; };
// Le Parisien n'écrit pas la date dans son flux, mais dans l'adresse de l'article (…-25-12-2026-A2Q6….php).
const dateAdresse = (u) => { const m = /-(\d\d)-(\d\d)-(20\d\d)-/.exec(u); return m ? `${m[3]}-${m[2]}-${m[1]}T12:00:00Z` : NaN; };
/** Éléments d'un flux RSS ou Atom : [{titre, lien, date, description}]. */
export function lireFlux(xml) {
  return (String(xml).match(/<(item|entry)[\s>][\s\S]*?<\/\1>/g) || []).map((x) => ({
    titre: balise(x, "title"), lien: balise(x, "link") || (/<link[^>]*href="([^"]+)"/.exec(x) || [])[1] || "",
    date: new Date(balise(x, "pubDate") || balise(x, "published") || balise(x, "dc:date") || balise(x, "updated") || dateAdresse(balise(x, "link"))),
    description: balise(x, "description") || balise(x, "itunes:summary") || balise(x, "summary"),
    audio: (/<enclosure[^>]*url="([^"]+)"/.exec(x) || [])[1] || "",
  })).filter((e) => e.titre && !isNaN(e.date));
}

/* ---- télévision et radio ---- */
// Émissions d'interview : [motif du nom de l'émission, chaîne ou station].
const CHAINES = [
  [/^(face a face|bfm politique|face a bfm|bourdin direct|apolline matin|100% mabrouk|fauvelle|good morning business)/, "BFMTV / RMC"], [/^les grandes gueules|^estelle midi|morning rmc/, "BFMTV / RMC"],
  [/^la grande interview|^le grand rendez-vous|europe 1|pascal praud|^christine kelly|cnews/, "CNews / Europe 1"],
  [/^le grand jury( rtl.*)?$|\brtl\b|^l'invite d'anne-sophie lapix/, "RTL"], [/radio j$/, "Radio J"],
  [/^8h30 franceinfo|^l'invite politique franceinfo/, "franceinfo"], [/8h20|7h50|^questions politiques/, "France Inter"],
  [/sud radio|^bourdin -/, "Sud Radio"], [/^l'invite de la matinale/, "Radio Classique"], [/^c a vous|^c ce soir|^c dans l'air/, "France 5"],
  [/^quotidien/, "TMC"], [/rincquesen/, "RCF"], [/^mardi politique/, "France 24 / RFI"], [/^(dimanche|invite) politique/, "RFI"],
  [/^l'evenement du dimanche|gindre|carrouer/, "LCI"], [/^bonjour chez vous|^sens public/, "Public Sénat"], [/^legend$/, "Legend"], [/^le crayon/, "Le Crayon"],
  [/geopolitique profonde/, "Géopolitique Profonde (web)"], [/^la parole de jean-luc melenchon/, "podcast du candidat"], [/^asselineau decrypte/, "podcast du candidat"],
];
const INTERVIEW = /face a face|interview|grand rendez-vous|grand jury|invite|bourdin|bfm politique|face a bfm|8h30 franceinfo|questions politiques|radio j$|parlons vrai|mardi politique|evenement du dimanche/;
const HUMOUR = /humour|edito|billet|chronique|l'oeil d|imitat|canteloup|pastureau|vizorek|caveriviere|blind test|grosses tetes|mailhot|du rire|personnage principal/;
export const chaineDe = (emission, editeur) => { const e = sansAccents(emission), c = CHAINES.find(([re]) => re.test(e)); if (c) return c[1]; const t = TELE.find(([k]) => new RegExp(`^(?:${k})$`).test(sansAccents(editeur).replace(/^radioj$/, "radio j"))); return t ? t[1] : editeur || ""; };

const PAROLE = "affirme|assure|dit|declare|confie|tranche|lance|denonce|deplore|estime|explique|previent|promet|repond|replique|reagit|martele|s'indigne|s'inquiete|se rejouit|se defend|regrette|juge|considere|pointe|fustige|admet|reconnait|souligne|insiste|annonce|plaide|selon|pour|ironise|avertit|alerte|accuse|revendique|propose|balance|avoue|raconte|precise|resume|soutient|appelle";
const DEVANT = "(?:^|[:,»\"”!?.|] ?|\\b(?:" + PAROLE + ") )";
/** Vrai si la personne est l'invitée de l'épisode (et non le sujet dont on parle). */
export function estInvite(nom, titre, description, emission) {
  const n = sansAccents(nom), N = n.replace(/-/g, "[- ]"), t = sansAccents(titre), d = sansAccents(description).slice(0, 700), e = sansAccents(emission), itv = INTERVIEW.test(e);
  const horsGuillemets = t.replace(/[«"“][^»"”]*[»"”]/g, " "); // ce qui est dit entre guillemets ne décrit pas l'émission
  if (new RegExp(`, ?(?:${PAROLE}|note|analyse|observe|decrypte) (?!${N})[a-z'-]+ [a-z'-]+`).test(horsGuillemets) && !new RegExp(`(?:${PAROLE}) (?:[a-z'-]+ )?${N}`).test(horsGuillemets)) return false; // « … », admet quelqu'un d'autre
  const T = (re) => new RegExp(re).test(horsGuillemets), D = (re) => new RegExp(re).test(d);
  if (HUMOUR.test(e) || /\b(personnage principal|edito|chronique|imitation|parodie|blind test|debrief|bilan)\b/.test(horsGuillemets)) return false;
  // titres explicites
  if (T(`(?:grand jury (?:de |: ?|- ?)|grande interview (?:de |: ?|- ?)|entretien avec |interview (?:de |avec |: ?)|invitee?(?: du [a-z ]{3,20}| de [a-z ]{3,25})? ?: ?)${N}\\b`)) return true;
  if (/invité/i.test(titre) && T(`\\b${N}(?:,| est| etait)? ?(?:l'|notre )?invitee?\\b`)) return true;
  if (T(`\\b${N} (?:face aux? (?:gg|grandes gueules|auditeurs|francais)|au jt )`)) return true;
  // descriptions : « X, candidat…, était l'invité de… », « … reçoit X », « Avec : X »
  const debut = "(?:^|[.!?|] |- |: |aujourd'hui, (?:c'est au tour de )?|ce (?:matin|soir|jour|dimanche|lundi|mardi|mercredi|jeudi|vendredi|samedi)[^.?!]{0,20}, )";
  if (D(`${debut}${N}\\b[^.?!]{0,200}\\b(?:est|etait|sera|a ete|fut)\\b(?: donc| aussi)? (?:l'|notre |le |la |un |une )?(?:grand |grande |premier |premiere )?invitee?s?\\b`)) return true;
  if (D(`${debut}${N}\\b[^.?!]{0,200}\\b(?:repond(?:ait|ra)? aux? questions?|etait interroge|est interroge|etait face a|est face a|fait face aux)`)) return true;
  if (D(`(?:recoit|recevait|recoivent|recevions|recevons|accueille|accueillait|accueillons|avec :|avec comme invitee?|invitee? ?:|interviewe|interrogent?|interview (?:de|avec)|entretien avec)(?: nous recevons)? ?:? ?${N}\\b`)) return true;
  if (!itv) return new RegExp(`^${N} ?: ?[«"“][^»"”]+[»"”]?(?: ?[-–] ?[\\d/]+)?$`).test(t);
  // émissions d'interview : le titre donne souvent la phrase de l'invité puis son nom, ou son nom seul
  const autre = /^(?:aujourd'hui, |ce matin, )?((?:[a-z'-]+ ){1,3}[a-z'-]+), [^.?!]{0,260}(?:repond(?:ait)? aux? questions?|(?:est|etait) (?:l'|notre )?invitee?)/.exec(d);
  if (autre && autre[1] !== n) return false;
  const nomme = new RegExp(`^${N}\\b`).test(horsGuillemets.trim());
  if (nomme && new RegExp(`^${N}(?:, (?:candidat|president|depute|eurodepute|maire|senat|ancien|secretaire|ministre|porte|fondat|leader|chef|tete)| ?:|$| (?:${PAROLE})\\b)`).test(horsGuillemets.trim())) return !/\?/.test(titre) || /[«"“]/.test(titre);
  if (T(`(?:^|[,:] ?| {2,})(?:${PAROLE})(?: [a-z'-]+)? ${N}(?: (?:sur|dans|chez) [a-z0-9 ]+)?$`)) return true;
  if (T(`^[^a-z]*sur rtl, ${N}\\b`)) return true;
  return !/[«"“?]/.test(titre) && t.split(/\s[-–|]\s|\s?:\s|, /).some((x) => new RegExp(`^${N}$`).test(x.trim()));
}

// Chaînes et émissions reconnues dans les titres de presse : [motif, chaîne, émission].
const TELE = [["route nationale", "TF1"], ["(?:20 ?h(?:eures)?|jt|journal) de tf1", "TF1"], ["tf1", "TF1"], ["lci", "LCI"], ["bfm ?tv|bfm", "BFMTV / RMC"], ["rmc", "BFMTV / RMC"], ["cnews", "CNews / Europe 1"], ["europe 1", "CNews / Europe 1"],
  ["(?:grand jury|rtl)", "RTL"], ["(?:l')?heure de verite", "France 2"], ["(?:20 ?h(?:eures)?|jt|journal) de france 2", "France 2"], ["france 2", "France 2"], ["france 3", "France 3"], ["c a vous", "France 5"], ["france 5", "France 5"], ["france inter", "France Inter"],
  ["france ?info", "franceinfo"], ["m6", "M6"], ["sud radio", "Sud Radio"], ["radio j", "Radio J"], ["france culture", "France Culture"], ["rfi", "RFI"], ["france 24", "France 24 / RFI"], ["tmc|quotidien", "TMC"], ["public senat", "Public Sénat"], ["lcp", "LCP"], ["radio classique", "Radio Classique"], ["telematin", "France 2"], ["legend", "Legend"]];
const NOMS_TELE = TELE.map(([m]) => m).join("|");
/** Chaîne où un titre de presse dit que la personne a parlé (« sur RTL, X assure… », « …, dit X sur LCI »), sinon null. */
export function chaineSignalee(nom, titre) {
  const N = sansAccents(nom).replace(/-/g, "[- ]").replace("dominique de villepin", "(?:dominique )?de villepin"), brut = sansAccents(titre);
  if (/\b(audiences?|posez vos questions|sera l'invitee?|sera invitee?|recevra|affiche|programme tv|jeu|jeux|manquer|absente?|renonce)\b/.test(brut)) return null;
  const t = brut.replace(/[«"“][^»"”]*[»"”]/g, "\""), lien = `(?: l'emission| le plateau de| l'antenne de| le| la)? ?["«“]? ?`;
  const trouve = [
    new RegExp(`(?:^|[^a-z])sur ${lien}(${NOMS_TELE})\\b["»”]?,? ${N}\\b(?! (?:attaque|critique|cible|vise|moque|etrille|compare)e?\\b)`),
    new RegExp(`${DEVANT}${N}\\b([^:"«»?!.…|]{0,70}?) (?:sur|invitee? (?:de|du|sur)|au micro de|sur le plateau de|au|dans|face a [a-z -]{3,30} sur)${lien}(${NOMS_TELE})\\b`),
    new RegExp(`(?:recoit|interview de|interview d'|interroge|accueille) ${N}\\b[^:"«»?!.|]{0,20}? (?:sur|au|dans)${lien}(${NOMS_TELE})\\b`),
  ];
  for (const re of trouve) {
    const m = re.exec(t);
    if (!m) continue;
    if (/^["»” ]* par /.test(t.slice(m.index + m[0].length))) return null; // « X taclé sur LCI par… »
    const milieu = m.length > 2 ? m[1] : "", ch = m[m.length - 1];
    if (/ (par|contre|apres|selon|que|qui|dont|et|ou) /.test(milieu + " ") || /\b(attaque|critique|cible|vise|moque|etrille|compare|deprogramme|boycotte|remplace|annule|refuse)e?s?$/.test(milieu)) return null;
    return TELE.find(([k]) => new RegExp(`^(?:${k})$`).test(ch))[1];
  }
  return null;
}
const enFrancais = (s) => (mots(s).match(/ (le|la|les|des|est|du|une|pour|dans|avec|et|sur|au) /g) || []).length >= 2 && !/ (the|and|with|of) .* (the|and|with|of) /.test(mots(s));

const MOIS = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];
/** Jour de l'émission : la date écrite dans le titre (« du 31 août 2026 », « 03/05/2026 ») prime sur la mise en ligne, parfois tardive. */
export function jourEmission(titre, publie) {
  const t = sansAccents(titre), a = new RegExp(`\\b(\\d{1,2})(?:er)? (${MOIS.join("|")}) (20\\d\\d)\\b`).exec(t), b = /\b(\d\d)\/(\d\d)\/(?:20)?(\d\d)\b/.exec(t), pub = jourParis(publie);
  const d = a ? `${a[3]}-${String(MOIS.indexOf(a[2]) + 1).padStart(2, "0")}-${a[1].padStart(2, "0")}` : b ? `20${b[3]}-${b[2]}-${b[1]}` : pub;
  return !isNaN(Date.parse(d)) && d <= pub && ecartJours(d, pub) < 400 ? d : pub;
}
/** Épisodes → passages d'un candidat : [date, émission, chaîne, titre, lien, "invité"|"sujet"]. */
export function ajouterPassages(liste, episodes, personne) {
  const nouveaux = [];
  for (const e of episodes) {
    const inv = estInvite(personne.nom, e.titre, e.description, e.emission);
    if (!inv && !(nommes(e.titre).includes(personne.cle) && enFrancais(`${e.titre} ${e.description}`))) continue;
    nouveaux.push([jourEmission(e.titre, e.date), e.emission, chaineDe(e.emission, e.editeur), e.titre.slice(0, 220), e.lien, inv ? "invité" : "sujet"]);
  }
  return fusionnerPassages(liste, nouveaux);
}
const ecartJours = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;
const PRESSE = "relevé par ";
/**
 * Ajoute des passages sans doublon : une seule interview par jour et par chaîne (ses extraits et rediffusions ne
 * comptent pas), et une interview signalée par la presse est écartée si l'émission elle-même est déjà notée à un jour près.
 */
export function fusionnerPassages(liste, nouveaux) {
  const tous = [...liste, ...nouveaux], avant = liste.length, presse = (x) => x[1].startsWith(PRESSE);
  const inv = tous.filter((x) => x[5] === "invité").sort((a, b) => presse(a) - presse(b) || a[0].localeCompare(b[0])), garde = [];
  for (const x of inv) {
    const meme = (y) => (x[2] && x[2] === y[2] && (presse(x) ? ecartJours(x[0], y[0]) <= 1 : x[0] === y[0])) || (!x[2] && x[1] === y[1] && x[0] === y[0]) || (cleTitre(x[3]) === cleTitre(y[3]) && ecartJours(x[0], y[0]) <= 7);
    if (!garde.some(meme)) garde.push(x);
  }
  const vus = new Set(), sujets = [];
  for (const x of tous.filter((y) => y[5] === "sujet")) {
    const k = cleTitre(x[3]);
    if (vus.has(k) || garde.some((y) => x[0] === y[0] && (y[2] ? x[2] === y[2] : x[1] === y[1]))) continue;
    vus.add(k); sujets.push(x);
  }
  liste.splice(0, liste.length, ...[...garde, ...sujets].sort((a, b) => b[0].localeCompare(a[0]) || a[5].localeCompare(b[5])));
  return liste.length - avant;
}

// Émissions dont on lit le flux ou l'historique complet, en plus de la recherche par nom.
export const FLUX_EMISSIONS = [
  ["Face à Face", "https://feeds.simplecast.com/0H53ly_3"], ["BFM Politique", "https://feeds.simplecast.com/jGeeHPr8"],
  ["La Grande interview Europe 1 - CNews", "https://feeds.audiomeans.fr/feed/7dd2a532-d19a-46bb-9ac7-a5eefff10b62.xml"],
  ["La grande interview", "https://feeds.acast.com/public/shows/64ec52ca55e02c001170839b"], ["Le Grand Rendez-Vous", "https://feeds.acast.com/public/shows/624d6ca2cc8fb6001324f3d3"],
  ["L'invité RTL de 7h40", "https://feeds.audiomeans.fr/feed/bc8743c2-c669-4743-b58e-f689951a261b.xml"], ["Les invités de RTL", "https://feeds.audiomeans.fr/feed/bd84bb2f-2f24-44a5-87ec-4851ba856c6a.xml"],
  ["L'invité d'Anne-Sophie Lapix", "https://feeds.audiomeans.fr/feed/62b7ca04-d68b-42e6-bbbd-26bb11e39c97.xml"], ["Le grand jury", "https://feeds.audiomeans.fr/feed/88220a28-7275-4bd1-bd6c-49d0835d5a98.xml"],
  ["Le Grand Jury RTL-Public Sénat", "https://feeds.acast.com/public/shows/677d2d933888e2bd7ec7535d"], ["Le Forum Radio J", "https://feeds.audiomeans.fr/feed/c6ddcd83-652d-4744-b34f-30ecd3dec1e8.xml"],
  ["L’invité de la matinale", "https://feeds.audiomeans.fr/feed/cd0adf86-2502-4d13-820e-a0fcb873fd2b.xml"], ["BOURDIN - Les yeux dans les yeux", "https://feeds.audiomeans.fr/feed/06e39601-2057-4ed8-aad4-d6a894b92f5e.xml"],
];
export const IDS_EMISSIONS = [413088869, 1150937227, 1528197269, 1716332131]; // émissions sans flux RSS public (France Inter…), lues dans l'annuaire

export const episodeApple = (r) => ({ emission: r.collectionName || "", idEmission: r.collectionId, editeur: r.artistName || "", titre: r.trackName || "", description: r.description || r.shortDescription || "", date: new Date(r.releaseDate), lien: r.trackViewUrl || r.collectionViewUrl || "" });

/* ---- fichiers ---- */
const lundi = (d) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() - (x.getUTCDay() + 6) % 7); return x.toISOString().slice(0, 10); };
const plusJours = (d, n) => new Date(Date.parse(d + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);

export function charger(dossier) {
  const f = (n) => path.join(dossier, "medias", n), lire = (n) => (fs.existsSync(f(n)) ? JSON.parse(fs.readFileSync(f(n), "utf8")) : null);
  return { index: lire("index.json") || {}, fiches: Object.fromEntries(PERSONNES.map((p) => [p.cle, lire(p.cle + ".json") || { cle: p.cle, nom: p.nom, articles: [], passages: [] }])) };
}

/** Compteurs par semaine et totaux, pour les graphiques qui comparent les candidats. */
export function construireIndex(fiches, jusqua, maintenant = new Date()) {
  const fin = jourParis(jusqua ? dateFichier(jusqua) : maintenant), semaines = [];
  for (let s = lundi(DEBUT); s <= fin; s = plusJours(s, 7)) semaines.push(s);
  const mois = plusJours(fin, -30), an = plusJours(fin, -365);
  return { version: 1, genere_le: maintenant.toISOString(), gdelt_jusqua: jusqua || null, debut: DEBUT, fin, semaines,
    candidats: PERSONNES.map(({ cle, nom }) => {
      const { articles, passages } = fiches[cle], parSem = new Map(semaines.map((s) => [s, 0])), itv = new Map(parSem);
      for (const a of articles) { const s = lundi(a[0]); if (parSem.has(s)) parSem.set(s, parSem.get(s) + 1); }
      const inv = passages.filter((x) => x[5] === "invité");
      for (const x of inv) { const s = lundi(x[0]); if (itv.has(s)) itv.set(s, itv.get(s) + 1); }
      return { cle, nom, articles: articles.length, articles_30j: articles.filter((a) => a[0] > mois).length, invite_12m: inv.filter((x) => x[0] > an).length,
        invite_30j: inv.filter((x) => x[0] > mois).length, articles_semaine: [...parSem.values()], invite_semaine: [...itv.values()] };
    }) };
}

/** Onglets « tonalite » et « tonalite_articles » : ton des articles des 30 derniers jours. */
export function construireTonalite(fiches, fin) {
  const debut = plusJours(fin, -30), T = [ENTETE_TONALITE], A = [ENTETE_TONALITE_ARTICLES];
  for (const { cle, nom } of PERSONNES) {
    const L = fiches[cle].articles.filter((a) => a[0] > debut && a[4] != null), n = L.length;
    const neg = L.filter((a) => a[4] <= SEUIL_NEGATIF), pos = L.filter((a) => a[4] >= SEUIL_POSITIF);
    T.push([nom, debut, fin, n, neg.length, n - neg.length - pos.length, pos.length, n ? Math.round(L.reduce((s, a) => s + a[4], 0) / n * 10) / 10 : null, fin]);
    for (const [sens, l, o] of [["négatif", neg, 1], ["positif", pos, -1]])
      for (const a of [...l].sort((x, y) => o * (x[4] - y[4])).slice(0, EXEMPLES)) A.push([nom, sens, a[4], a[1], a[2], a[3]]);
  }
  return { version: 1, genere_le: new Date().toISOString(), source: "GDELT Project (fichiers GKG) : articles en français dont le titre nomme la personne, 30 derniers jours", onglets: { tonalite: T, tonalite_articles: A } };
}

export function enregistrer(dossier, fiches, jusqua) {
  fs.mkdirSync(path.join(dossier, "medias"), { recursive: true });
  const index = construireIndex(fiches, jusqua);
  // une ligne par article ou passage : les différences d'un jour à l'autre restent petites dans l'historique git
  const lignes = (L) => (L.length ? "[\n" + L.map((x) => JSON.stringify(x)).join(",\n") + "\n]" : "[]");
  for (const { cle, nom } of PERSONNES) fs.writeFileSync(path.join(dossier, "medias", cle + ".json"), `{"cle":${JSON.stringify(cle)},"nom":${JSON.stringify(nom)},\n"passages":${lignes(fiches[cle].passages)},\n"articles":${lignes(fiches[cle].articles)}}\n`);
  fs.writeFileSync(path.join(dossier, "medias", "index.json"), JSON.stringify(index) + "\n");
  // le même contenu deux fois : data/medias/tonalite.json pour l'application, data/tonalite.json pour le Google Sheet
  const ton = JSON.stringify(construireTonalite(fiches, index.fin));
  for (const f of ["medias/tonalite.json", "tonalite.json"]) fs.writeFileSync(path.join(dossier, f), ton);
  return index;
}

/** Range des articles bruts dans les listes des candidats qu'ils nomment. */
export function classer(fiches, bruts) {
  const par = {};
  for (const b of bruts) { const a = article(b); if (a && a.media && !EXCLUS.test(a.media)) for (const c of nommes(a.titre)) (par[c] = par[c] || []).push(a); }
  let n = 0;
  for (const p of PERSONNES) {
    const tele = (par[p.cle] || []).map((a) => [a, chaineSignalee(p.nom, a.titre)]).filter(([, ch]) => ch).map(([a, ch]) => [a.date, PRESSE + a.media, ch, a.titre, a.lien, "invité"]);
    if (tele.length) fusionnerPassages(fiches[p.cle].passages, tele);
  }
  for (const c of Object.keys(par)) n += ajouterArticles(fiches[c].articles, par[c].sort((x, y) => x.date.localeCompare(y.date)));
  return n;
}
// Sites sans rapport avec la politique française ou qui republient automatiquement les articles des autres.
export const EXCLUS = /^(msn\.com|news\.google\.|flipboard\.com)/;

/* ---- exécution ---- */
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = { "User-Agent": "presidentielles-sondages (mise a jour quotidienne)" };
async function texte(url, essais = 3) {
  for (let i = 0; ; i++) {
    try { const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(30000) }); if (r.ok) return await r.text(); throw new Error(`${r.status}`); }
    catch (e) { if (i >= essais - 1) throw new Error(`${url.slice(0, 90)} : ${e.message}`); await attendre(5000 * (i + 1)); }
  }
}
/** Demande à l'annuaire l'éditeur (chaîne, station) des émissions d'interview qu'on ne reconnaît pas. */
export function emissionsSansEditeur(episodes, personne) {
  return [...new Set(episodes.filter((e) => e.idEmission && !chaineDe(e.emission, e.editeur) && estInvite(personne.nom, e.titre, e.description, e.emission)).map((e) => e.idEmission))];
}
const apple = async (chemin) => (JSON.parse(await texte("https://itunes.apple.com/" + chemin, 4)).results || []);

async function executer(dossier) {
  const { index, fiches } = charger(dossier), t0 = Date.now(), budget = (+process.env.MEDIAS_BUDGET_MIN || 15) * 60000;
  let jusqua = index.gdelt_jusqua || nomFichier(new Date(Date.now() - 2 * 864e5));
  // 1. GDELT : tous les quarts d'heure depuis le dernier passage (dans l'ordre, pour pouvoir reprendre le lendemain)
  const aLire = quarts(dateFichier(jusqua), new Date(Date.now() - 45 * 60000));
  let lus = 0, nouveaux = 0;
  try {
    while (aLire.length && Date.now() - t0 < budget) {
      const lot = aLire.splice(0, 6), r = await Promise.all(lot.map(lireFichier));
      nouveaux += classer(fiches, r.flat().filter(Boolean));
      lus += lot.length; jusqua = lot[lot.length - 1];
    }
  } catch (e) { console.warn("GDELT interrompu :", e.message); }
  console.log(`GDELT : ${lus} fichiers, ${nouveaux} nouveaux articles, jusqu'à ${jusqua}${aLire.length ? ` (${aLire.length} fichiers restants pour demain)` : ""}`);
  // 2. flux RSS des journaux
  const flux = process.env.MEDIAS_SANS_FLUX ? [] : FLUX;
  const rss = await Promise.allSettled(flux.map(async (u) => lireFlux(await texte(u, 2))));
  const maintenant = nomFichier(new Date());
  rss.forEach((r, i) => { if (r.status === "rejected" || !r.value.length) console.warn("flux vide :", flux[i]); });
  const n = classer(fiches, rss.flatMap((r) => r.value || []).map((e) => ({ vu: maintenant, publie: e.date.toISOString().replace(/\D/g, "").slice(0, 14), lien: e.lien, ton: null, titre: e.titre })));
  console.log(`Flux des journaux : ${n} nouveaux articles`);
  enregistrer(dossier, fiches, jusqua); // les articles sont gardés même si la suite échoue
  // 3. télévision et radio
  const episodes = [];
  for (const r of await Promise.allSettled(FLUX_EMISSIONS.map(async ([emission, u]) => lireFlux(await texte(u, 2)).map((e) => ({ ...e, emission, lien: e.lien || e.audio })))))
    if (r.status === "fulfilled") episodes.push(...r.value); else console.warn("émission non lue :", r.reason.message);
  for (const id of IDS_EMISSIONS) { try { episodes.push(...(await apple(`lookup?id=${id}&entity=podcastEpisode&limit=200&country=FR`)).filter((r) => r.wrapperType === "podcastEpisode").map(episodeApple)); } catch (e) { console.warn(e.message); } await attendre(3200); }
  const editeurs = {};
  let pannes = 0; // l'annuaire est abandonné après trois échecs de suite : les flux des émissions suffisent pour la journée
  for (const p of PERSONNES) {
    let trouves = [];
    if (pannes < 3) try { trouves = (await apple(`search?term=${encodeURIComponent(p.nom)}&media=podcast&entity=podcastEpisode&country=FR&limit=200`)).map(episodeApple); pannes = 0; } catch (e) { pannes++; console.warn(e.message); }
    const inconnues = emissionsSansEditeur(trouves, p).filter((id) => !(id in editeurs)).slice(0, 150);
    if (inconnues.length) { await attendre(3200); try { for (const r of await apple(`lookup?id=${inconnues.join(",")}&country=FR`)) editeurs[r.collectionId] = r.artistName || ""; } catch (e) { console.warn(e.message); } }
    for (const e of trouves) e.editeur = e.editeur || editeurs[e.idEmission] || "";
    const k = ajouterPassages(fiches[p.cle].passages, [...episodes, ...trouves], p);
    if (k) console.log(`${p.nom} : ${k} nouveaux passages`);
    if (pannes < 3) await attendre(3200); // l'annuaire accepte une vingtaine de recherches par minute
  }
  const i = enregistrer(dossier, fiches, jusqua);
  console.log(i.candidats.map((c) => `${c.nom} : ${c.articles} articles, ${c.invite_12m} interviews en un an`).join("\n"));
}

if (import.meta.url === `file://${process.argv[1]}`) await executer(process.argv[2] || "data");
