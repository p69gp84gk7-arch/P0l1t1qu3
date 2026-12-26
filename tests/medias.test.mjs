// Articles et passages des candidats dans les médias (scripts/importer-medias.mjs, scripts/gdelt.mjs).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import zlib from "node:zlib";
import { dezipper, articlesFrancais, quarts, nomFichier, dateFichier, decoder } from "../scripts/gdelt.mjs";
import { PERSONNES, nommes, titreSansSite, cleLien, article, ajouterArticles, lireFlux, estInvite, chaineSignalee, chaineDe, jourEmission, ajouterPassages, fusionnerPassages, classer, construireIndex, construireTonalite, ENTETE_TONALITE } from "../scripts/importer-medias.mjs";

const P = (cle) => PERSONNES.find((p) => p.cle === cle), nom = (cle) => P(cle).nom;
const vides = () => Object.fromEntries(PERSONNES.map((p) => [p.cle, { cle: p.cle, nom: p.nom, articles: [], passages: [] }]));

/** Archive zip minimale à un fichier. */
function zip(contenu) {
  const nomF = Buffer.from("a.csv"), brut = Buffer.from(contenu), d = zlib.deflateRawSync(brut);
  const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(8, 8); l.writeUInt32LE(d.length, 18); l.writeUInt32LE(brut.length, 22); l.writeUInt16LE(nomF.length, 26);
  const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(d.length, 20); c.writeUInt32LE(brut.length, 24); c.writeUInt16LE(nomF.length, 28);
  const e = Buffer.alloc(22), pos = 30 + nomF.length + d.length; e.writeUInt32LE(0x06054b50, 0); e.writeUInt32LE(46 + nomF.length, 12); e.writeUInt32LE(pos, 16);
  return Buffer.concat([l, nomF, d, c, nomF, e]);
}
const ligne = (vu, url, ton, titre, langue = "fra") => { const c = Array(27).fill(""); c[1] = vu; c[3] = "x"; c[4] = url; c[15] = `${ton},1,2`; c[25] = `srclc:${langue};eng:GT-FRA 1.0`; c[26] = `<PAGE_TITLE>${titre}</PAGE_TITLE>`; return c.join("\t"); };

test("GDELT : lecture d'un fichier compressé, articles français seulement", () => {
  const csv = [ligne("20261217101500", "https://www.lci.fr/a", -2.34, "Marine Le Pen &#xE0; l&#x2019;&amp;quot;antenne&amp;quot;"), ligne("20261217101500", "https://elpais.es/b", 1, "Le Pen", "spa")].join("\n");
  const L = articlesFrancais(dezipper(zip(csv)));
  assert.deepEqual(L, [{ vu: "20261217101500", publie: "", media: "x", lien: "https://www.lci.fr/a", ton: -2.3, titre: "Marine Le Pen à l’\"antenne\"" }]);
  assert.equal(decoder("L&#39;&eacute;t&eacute;"), "L'été");
});

test("GDELT : quarts d'heure à lire depuis le dernier passage", () => {
  const d = dateFichier("20261231234500");
  assert.equal(nomFichier(d), "20261231234500");
  assert.deepEqual(quarts(d, new Date(+d + 31 * 60000)), ["20270101000000", "20270101001500"]);
});

test("noms : le bon candidat, sans les homonymes", () => {
  const cas = [["Marine Le Pen et Jordan Bardella à Rome", ["lepen", "bardella"]], ["Le testament de Jean-Marie Le Pen", []], ["Marion Maréchal-Le Pen, l'héritière", []],
    ["Edouard Philippe lance sa campagne", ["philippe"]], ["Présidentielle 2027 : Philippe et Attal au coude-à-coude", ["philippe", "attal"]], ["Le roi Philippe de Belgique à gauche", []],
    ["Philippe Aghion critique la gauche", []], ["Coupe du monde en Hollande", []], ["Présidentielle : Hollande se tient prêt", ["hollande"]], ["Yvan Attal au cinéma", []],
    ["Fabien Roussel à la Fête de l'Huma", ["roussel"]], ["Présidentielle : Ruffin rallie Glucksmann", ["glucksmann", "ruffin"]], ["Dupont-Aignan candidat", ["nda"]]];
  for (const [t, attendu] of cas) assert.deepEqual(nommes(t), attendu, t);
});

test("articles : titre nettoyé, date, doublons et dépêches reprises", () => {
  assert.equal(titreSansSite("Bardella à Nice : ce qu'il a dit - Le Parisien", "leparisien.fr"), "Bardella à Nice : ce qu'il a dit");
  assert.equal(titreSansSite("Bardella à Nice, un meeting sous tension - et après", "leparisien.fr"), "Bardella à Nice, un meeting sous tension - et après");
  assert.equal(cleLien("https://www.bfmtv.com/a/b.html?at=1#x"), cleLien("http://bfmtv.com/a/b.html"));
  assert.equal(article({ vu: "20260801101500", publie: "", lien: "https://a.fr/x", ton: 1, titre: "Un vieux titre" }), null);
  assert.equal(article({ vu: "20261217231500", publie: "", lien: "https://a.fr/x", ton: 1, titre: "Un titre" }).date, "2026-12-18"); // heure de Paris
  const l = [], a = (date, titre, media, lien, ton) => ({ date, titre, media, lien, ton });
  assert.equal(ajouterArticles(l, [a("2026-12-17", "Attal à Lyon pour un meeting", "a.fr", "https://a.fr/1", null), a("2026-12-18", "Attal à Lyon pour un meeting", "b.fr", "https://b.fr/1", -3), a("2026-12-17", "Autre titre", "a.fr", "https://a.fr/1?utm=1", 2)]), 1);
  assert.deepEqual(l, [["2026-12-17", "Attal à Lyon pour un meeting", "a.fr", "https://a.fr/1", -3, ["b.fr"]]]);
  assert.equal(ajouterArticles(l, [a("2026-12-18", "Attal à Lyon pour un meeting", "b.fr", "https://b.fr/1", -3)]), 0);
  assert.deepEqual(l[0][5], ["b.fr"]);
});

test("flux RSS", () => {
  const f = lireFlux(`<rss><item><title><![CDATA[Lisnard &amp; co]]></title><link>https://a.fr/1</link><pubDate>Thu, 17 Dec 2026 08:00:00 +0100</pubDate></item><item><title>Sans date</title></item></rss>`);
  assert.equal(f.length, 1); assert.equal(f[0].titre, "Lisnard & co"); assert.equal(f[0].date.toISOString(), "2026-12-17T07:00:00.000Z");
  const p = lireFlux(`<item><title>Riner à Saint-Ouen</title><link>https://www.leparisien.fr/x/riner-a-saint-ouen-25-12-2026-A2Q6N3.php</link></item>`);
  assert.equal(p[0].date.toISOString(), "2026-12-25T12:00:00.000Z");
});

test("émissions : invité ou simple sujet", () => {
  const cas = [
    ["philippe", "Face à Face : Édouard Philippe - 09/12", "Avec : Édouard Philippe, candidat à l'élection présidentielle. - Chaque matin…", "Face à Face", true],
    ["tondelier", "Le Grand Jury de Marine Tondelier", "Ecoutez Le grand jury avec Olivier Bost.", "Le grand jury", true],
    ["retailleau", "2027 : «Ça sera le sursaut ou le chaos», prévient Bruno Retailleau", "Bruno Retailleau, candidat, président des LR, répond aux questions de Laurence Ferrari.", "La Grande interview Europe 1 - CNews", true],
    ["bertrand", "Xavier Bertrand, Président LR de la région Hauts-de-France - Le Forum Radio J", "Hébergé par Audiomeans.", "Le Forum Radio J", true],
    ["arthaud", "Nathalie Arthaud : \"la misère récolte la colère\" – 28/11", "", "Hammett Week-end", true],
    ["lisnard", "David Lisnard : «Sur le diagnostic, nous nous rejoignons», admet Bruno Le Maire", "Bruno Le Maire, ancien ministre, répond aux questions de Laurence Ferrari.", "La Grande interview Europe 1 - CNews", false],
    ["bardella", "Jean-François Copé dit attendre les preuves de \"Mediapart\" sur les propos prêtés à Jordan Bardella", "Au lendemain des sénatoriales…", "L'invité RTL de 7h40", false],
    ["lisnard", "David Lisnard : succès d'audience mais combien de convaincus ?", "C dans l’air du 11 décembre : David Lisnard : succès d'audience ? Nos experts : Yves Thréard est notre invité.", "C dans l'air", false],
    ["lisnard", "François Bayrou, ancien Premier ministre, dit ne pas vouloir \"qu'on passe le code du travail à la broyeuse\" comme le propose David Lisnard", "", "L'invité RTL de 7h40", false],
    ["roussel", "Fabien Roussel invite un évêque au siège du PCF !", "", "Radio du clocher", false],
    ["philippe", "\"Qui, quand Edouard Philippe a dit 'je vais devenir Président'\"", "Céline Landreau recevait Edouard Philippe.", "RTL Humour", false]];
  for (const [c, t, d, e, attendu] of cas) assert.equal(estInvite(nom(c), t, d, e), attendu, t);
  assert.equal(chaineDe("L'invité RTL de 7h40", ""), "RTL"); assert.equal(chaineDe("Le Forum Radio J", ""), "Radio J"); assert.equal(chaineDe("Inconnue", "Radio Nova"), "Radio Nova");
});

test("passages signalés par un titre de presse", () => {
  const cas = [["attal", "\"Pas une nuit de plus\" : sur RTL, Gabriel Attal constate \"une faillite\"", "RTL"], ["lepen", "Bardella ? \"C'est du bullshit\", répond Marine Le Pen sur LCI", "LCI"], ["tondelier", "Marine Tondelier invitée du 20H de TF1 ce lundi", "TF1"],
    ["bardella", "\"Une violence\", réagit Lilian Thuram sur RTL à propos de Jordan Bardella", null], ["melenchon", "Jean-Luc Mélenchon renonce au 20 heures de TF1", null], ["attal", "Gabriel Attal taclé sur LCI par une responsable de l'UNI", null], ["attal", "Gabriel Attal : la chute des audiences sur France 2", null]];
  for (const [c, t, attendu] of cas) assert.equal(chaineSignalee(nom(c), t), attendu, t);
});

test("passages : date écrite dans le titre", () => {
  assert.equal(jourEmission("Restons Courtois du 31 août 2026 : rendez-vous", new Date("2026-12-24T10:00:00Z")), "2026-08-31");
  assert.equal(jourEmission("Le Grand Rendez-Vous (Émission du 03/05/2026)", new Date("2026-05-04T10:00:00Z")), "2026-05-03");
  assert.equal(jourEmission("Face à Face : X - 09/12", new Date("2026-12-09T10:00:00Z")), "2026-12-09");
  assert.equal(jourEmission("Le vote du 11 avril 2027", new Date("2026-12-24T10:00:00Z")), "2026-12-24");
});

test("passages : une interview par jour et par chaîne", () => {
  const ep = (date, titre, description, emission) => ({ date: new Date(date), titre, description, emission, lien: "https://x.fr", editeur: "" }), l = [];
  const E = [ep("2026-12-14T07:00:00Z", "La grande interview : David Lisnard", "", "La grande interview"), ep("2026-12-14T08:00:00Z", "«Je gagnerai», assure David Lisnard", "David Lisnard, candidat, répond aux questions", "La Grande interview Europe 1 - CNews"),
    ep("2026-12-15T08:00:00Z", "David Lisnard peut-il gagner la présidentielle dans les urnes ?", "On en parle avec les auditeurs", "Un débat")];
  assert.equal(ajouterPassages(l, E, P("lisnard")), 2);
  assert.equal(ajouterPassages(l, E, P("lisnard")), 0, "relire les mêmes épisodes n'ajoute rien");
  assert.deepEqual(l.map((x) => [x[0], x[5]]), [["2026-12-15", "sujet"], ["2026-12-14", "invité"]]);
  fusionnerPassages(l, [["2026-12-15", "relevé par a.fr", "CNews / Europe 1", "Sur CNews, David Lisnard…", "https://a.fr", "invité"], ["2026-12-20", "relevé par a.fr", "LCI", "David Lisnard sur LCI", "https://a.fr/2", "invité"]]);
  assert.deepEqual(l.map((x) => x[0]), ["2026-12-20", "2026-12-15", "2026-12-14"]);
});

test("index et ton de la presse", () => {
  const F = vides(), b = (vu, titre, ton, lien) => ({ vu, publie: "", media: "a.fr", lien, ton, titre });
  classer(F, [b("20261214101500", "Marine Le Pen à Rome", -4, "https://a.fr/1"), b("20261221101500", "Marine Le Pen à Nice", 3, "https://a.fr/2"), b("20261002101500", "Marine Le Pen à Lille", 0, "https://a.fr/3")]);
  const I = construireIndex(F, "20261225234500"), c = I.candidats.find((x) => x.cle === "lepen");
  assert.equal(I.semaines[0], "2026-08-31"); assert.equal(I.semaines.at(-1), "2026-12-21"); assert.equal(I.fin, "2026-12-26");
  assert.deepEqual([c.articles, c.articles_30j, c.articles_semaine.at(-1), c.articles_semaine.at(-2)], [3, 2, 1, 1]);
  const T = construireTonalite(F, I.fin).onglets;
  assert.deepEqual(T.tonalite[0], ENTETE_TONALITE);
  assert.deepEqual(T.tonalite.find((r) => r[0] === "Marine Le Pen").slice(3, 8), [2, 1, 0, 1, -0.5]);
  assert.deepEqual(T.tonalite_articles.slice(1).map((r) => r[1]), ["négatif", "positif"]);
});

test("fichiers publiés : cohérents entre eux", () => {
  const d = new URL("../data/medias/", import.meta.url), I = JSON.parse(fs.readFileSync(new URL("index.json", d)));
  assert.equal(I.candidats.length, PERSONNES.length);
  for (const c of I.candidats) {
    const F = JSON.parse(fs.readFileSync(new URL(c.cle + ".json", d)));
    assert.equal(F.articles.length, c.articles, c.nom);
    assert.equal(c.articles_semaine.reduce((a, b) => a + b, 0), c.articles, c.nom);
    assert.equal(c.articles_semaine.length, I.semaines.length);
    for (const a of F.articles) assert.ok(a.length === 6 && /^\d{4}-\d\d-\d\d$/.test(a[0]) && a[1] && /^https?:/.test(a[3]), JSON.stringify(a));
    for (const p of F.passages) assert.ok(p.length === 6 && ["invité", "sujet"].includes(p[5]), JSON.stringify(p));
  }
  assert.ok(I.candidats.reduce((s, c) => s + c.articles, 0) > 3000);
  const T = JSON.parse(fs.readFileSync(new URL("../data/medias/tonalite.json", import.meta.url))).onglets.tonalite;
  assert.ok(T.slice(1).filter((r) => r[3] >= 5).length >= 15, "le ton de la presse est mesuré pour la plupart des candidats");
});
