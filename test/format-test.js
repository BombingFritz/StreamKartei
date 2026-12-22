#!/usr/bin/env node
/*
 * Prüft die Beispieldaten gegen das Datenformat (Spec stream-kartei.md im
 * Server-Repository) und die Hilfen in assets/js/kartei.js.
 * Ohne Abhängigkeiten: node test/format-test.js
 * Optional eine echte Datei mitprüfen: node test/format-test.js <crew.json> [<index.json>]
 */
'use strict';

const fs = require('fs');
const path = require('path');
const K = require('../assets/js/kartei.js');

const WURZEL = path.join(__dirname, '..');
let fehler = 0;
let geprueft = 0;

function pruefe(bedingung, text) {
    geprueft++;
    if (bedingung) return;
    fehler++;
    console.log('FAIL ' + text);
}
function ok(text) { console.log('OK   ' + text); }

function lies(datei) {
    return JSON.parse(fs.readFileSync(datei, 'utf8'));
}

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
const TAG = /^\d{4}-\d{2}-\d{2}$/;
const TYPEN = ['Kommandant', 'Offizier', 'Matrose'];
const ORTE = ['an Bord', 'in Reserve'];
const WUNDEN = ['verwundet', 'im Krankenhaus'];
// Laut Spec nicht in den Daten:
const VERBOTEN = ['type', 'characterClass', 'status', 'wounded', 'login', 'twitch', 'twitchLogin', 'twitchName', 'userLogin', 'userName', 'displayName', 'source', 'file', 'fileName'];

function istIso(w) { return typeof w === 'string' && ISO.test(w) && !isNaN(new Date(w).getTime()); }
function istTag(w) { return typeof w === 'string' && TAG.test(w) && K.kalenderdatum(w) !== null; }
function istZahlOderNull(w) { return w === null || (typeof w === 'number' && isFinite(w)); }
function istTextOderNull(w) { return w === null || typeof w === 'string'; }
function istTextListe(w) { return Array.isArray(w) && w.every(x => typeof x === 'string' && x.trim() !== ''); }

function pruefeVerboten(obj, wo) {
    VERBOTEN.forEach(k => pruefe(!Object.prototype.hasOwnProperty.call(obj, k), wo + ': Feld „' + k + '“ gehört nicht in die Daten'));
}

function pruefePerson(p, wo, gefallen) {
    pruefe(typeof p.name === 'string' && p.name.trim() !== '', wo + ': name ist Text');
    pruefe(TYPEN.includes(p.typeLabel), wo + ': typeLabel bekannt (' + p.typeLabel + ')');
    pruefe(istTextOderNull(p.classLabel), wo + ': classLabel Text oder null');
    pruefe(istZahlOderNull(p.level), wo + ': level Zahl oder null');
    pruefe(p.born === null || istTag(p.born), wo + ': born JJJJ-MM-TT oder null');
    pruefe(istZahlOderNull(p.decorations), wo + ': decorations Zahl oder null');
    pruefe(istTextListe(p.traits), wo + ': traits Textliste');
    pruefe(istTextListe(p.skills), wo + ': skills Textliste');
    pruefeVerboten(p, wo);
    // Stufe 1c: Feindfahrten der Person (Anzahl, 0 möglich; null ohne Verlauf)
    pruefe(p.patrols === null || (Number.isInteger(p.patrols) && p.patrols >= 0), wo + ': patrols ganze Zahl ab 0 oder null');
    // Stufe 1b: Akte
    pruefe(p.background === null || (typeof p.background === 'string' && p.background.trim() !== ''), wo + ': background Text oder null');
    pruefe(istTextListe(p.decorationNames), wo + ': decorationNames Textliste');
    pruefe(Array.isArray(p.decorationNames) && p.decorations !== null && p.decorationNames.length <= p.decorations, wo + ': nicht mehr Ordensnamen als decorations');
    pruefe(Array.isArray(p.accomplishments) && p.accomplishments.every(a =>
        a && typeof a === 'object' && istTextOderNull(a.kind) && typeof a.text === 'string' && a.text.trim() !== ''), wo + ': accomplishments [{kind, text}]');
    if (gefallen) {
        pruefe(istTag(p.died), wo + ': died JJJJ-MM-TT');
    } else {
        pruefe(istZahlOderNull(p.experiencePoints), wo + ': experiencePoints Zahl oder null');
        pruefe(istZahlOderNull(p.experiencePointsFromLastPatrol), wo + ': experiencePointsFromLastPatrol Zahl oder null');
        pruefe(ORTE.includes(p.statusLabel), wo + ': statusLabel an Bord/in Reserve (' + p.statusLabel + ')');
        pruefe(p.woundLabel === null || WUNDEN.includes(p.woundLabel), wo + ': woundLabel bekannt oder null');
        pruefe(!p.died, wo + ': Lebende haben kein died');
    }
}

function rang(p) { return TYPEN.indexOf(p.typeLabel); }

const BOOT_ZAHLEN = ['tonnageSunk', 'merchantShipsSunk', 'warshipsSunk', 'aircraftShotDown'];
const KARRIERE_ZAHLEN = ['currentPatrol', 'torpedoesFired', 'torpedoHits', 'farthestTorpedoHitM', 'deckGunShots', 'deckGunHits',
    'flakShots', 'flakHits', 'distanceTravelled', 'fuelConsumedLitres', 'maximumDepthM', 'hoursUnderWater', 'hoursAtSea', 'casualties'];

/** Stufe 1b: boat, career, plaques, sinkings. */
function pruefeBootUndKarriere(j, name) {
    const b = j.boat;
    pruefe(b === null || (typeof b === 'object' && !Array.isArray(b)), name + ': boat Objekt oder null');
    if (b) {
        pruefe(istTextOderNull(b.name) && istTextOderNull(b.typeLabel), name + ': boat name/typeLabel Text oder null');
        pruefe(b.commissioned === null || istTag(b.commissioned), name + ': boat.commissioned JJJJ-MM-TT oder null');
        BOOT_ZAHLEN.forEach(f => pruefe(istZahlOderNull(b[f]), name + ': boat.' + f + ' Zahl oder null'));
    }
    const c = j.career;
    pruefe(c === null || (typeof c === 'object' && !Array.isArray(c)), name + ': career Objekt oder null');
    if (c) {
        pruefe(c.startDate === null || istTag(c.startDate), name + ': career.startDate JJJJ-MM-TT oder null');
        KARRIERE_ZAHLEN.forEach(f => pruefe(istZahlOderNull(c[f]), name + ': career.' + f + ' Zahl oder null'));
        pruefe(c.torpedoHits === null || c.torpedoesFired === null || c.torpedoHits <= c.torpedoesFired, name + ': nicht mehr Torpedotreffer als Schüsse');
    }
    pruefe(Array.isArray(j.plaques) && j.plaques.every(t => t && istTextOderNull(t.boat) && istTextOderNull(t.port)), name + ': plaques [{boat, port}]');
    pruefe(Array.isArray(j.sinkings), name + ': sinkings Liste');
    (j.sinkings || []).forEach((s, i) => {
        const wo = name + ' sinkings[' + i + ']';
        pruefe(istTextOderNull(s.name), wo + ': name Text oder null');
        pruefe(istZahlOderNull(s.grt) && istZahlOderNull(s.patrol), wo + ': grt/patrol Zahl oder null');
        ['kindLabel', 'cargoLabel', 'convoy', 'destination'].forEach(f => pruefe(istTextOderNull(s[f]), wo + ': ' + f + ' Text oder null'));
        pruefe(s.date === null || istTag(s.date), wo + ': date JJJJ-MM-TT oder null');
        pruefe(typeof s.damagedOnly === 'boolean', wo + ': damagedOnly Wahrheitswert');
    });

    // Aktive Mods (Spec „Aktive Mods“): Liste oder null; Feld darf in alten Veröffentlichungen fehlen
    if (j.mods !== undefined && j.mods !== null) {
        pruefe(Array.isArray(j.mods), name + ': mods Liste oder null');
        (Array.isArray(j.mods) ? j.mods : []).forEach((m, i) => {
            const wo = name + ' mods[' + i + '] ' + (m && m.id);
            pruefe(m && typeof m.id === 'string' && m.id !== '' && typeof m.name === 'string' && m.name !== '', wo + ': id und name');
            pruefe(['game', 'dlc', 'workshop', 'other'].includes(m.kind), wo + ': kind bekannt');
            pruefe(m.workshopId === null || /^\d+$/.test(m.workshopId), wo + ': workshopId Ziffern oder null');
            pruefe((m.kind === 'workshop') === /^steam:\d+$/.test(m.id), wo + ': workshop genau bei steam:-ID');
            if (m.kind === 'workshop') pruefe(m.id === 'steam:' + m.workshopId, wo + ': workshopId passt zur id');
            if (m.kind === 'dlc') pruefe(/^uboat\.dlc\./.test(m.id), wo + ': DLC-ID beginnt mit uboat.dlc.');
            if (m.kind === 'game') pruefe(m.id === 'uboat', wo + ': Spiel hat id uboat');
        });
        pruefe(Array.isArray(j.mods) && j.mods.some(m => m.id === 'uboat'), name + ': mods enthält uboat');
    }
}

function pruefeCrewDatei(datei, alsBeispiel) {
    const name = path.relative(WURZEL, datei) || datei;
    const j = lies(datei);
    const vorher = fehler;
    pruefe(j.schemaVersion === 1, name + ': schemaVersion 1');
    pruefe(j.game === 'uboat', name + ': game uboat');
    pruefe(istIso(j.savedAt), name + ': savedAt ISO');
    pruefe(istIso(j.publishedAt), name + ': publishedAt ISO');
    pruefe(istTextOderNull(j.gameVersion), name + ': gameVersion Text oder null');
    pruefe(Array.isArray(j.crew), name + ': crew Liste');
    pruefe(Array.isArray(j.fallen), name + ': fallen Liste');
    pruefeVerboten(j, name);
    (j.crew || []).forEach((p, i) => pruefePerson(p, name + ' crew[' + i + '] ' + p.name, false));
    (j.fallen || []).forEach((p, i) => pruefePerson(p, name + ' fallen[' + i + '] ' + p.name, true));
    pruefeBootUndKarriere(j, name);
    // Neuere Felder (rückwärtskompatibel): fehlen dürfen sie, sonst in der Form der Spec
    pruefe(!('modsSavedAt' in j) || j.modsSavedAt === null || istIso(j.modsSavedAt), name + ': modsSavedAt ISO oder null');
    for (const feld of ['skillDescriptions', 'traitDescriptions']) {
        const w = j[feld];
        pruefe(w === undefined || w === null || (typeof w === 'object' && !Array.isArray(w) && Object.values(w).every(t => typeof t === 'string' && t.trim() !== '' && !/<[a-z\/]/i.test(t))),
            name + ': ' + feld + ' Texte ohne Auszeichnungen oder null');
    }

    // Sortierung laut Spec: Kommandant, Offiziere, Matrosen; innerhalb nach Name.
    const crew = j.crew || [];
    for (let i = 1; i < crew.length; i++) {
        const a = crew[i - 1], b = crew[i];
        const inOrdnung = rang(a) < rang(b) ||
            (rang(a) === rang(b) && a.name.localeCompare(b.name, 'de', { sensitivity: 'base' }) <= 0);
        pruefe(inOrdnung, name + ': Sortierung bei ' + a.name + ' → ' + b.name);
    }
    // Niemand gleichzeitig in crew und fallen.
    const lebende = new Set(crew.map(p => p.name));
    (j.fallen || []).forEach(p => pruefe(!lebende.has(p.name), name + ': ' + p.name + ' steht nicht in crew und fallen'));

    if (alsBeispiel) {
        pruefe(crew.length >= 20 && crew.length <= 30, name + ': etwa 25 Crewmitglieder (' + crew.length + ')');
        pruefe((j.fallen || []).length === 3, name + ': 3 Gefallene');
        pruefe(crew.some(p => p.typeLabel === 'Kommandant'), name + ': mit Kommandant');
        pruefe(crew.some(p => p.statusLabel === 'in Reserve'), name + ': mit Reserve');
        pruefe(crew.some(p => p.woundLabel === 'verwundet') && crew.some(p => p.woundLabel === 'im Krankenhaus'), name + ': mit beiden Verwundungen');
        // Stufe 1b: die Beispiele decken die Sonderfälle ab
        const kommandant = crew.find(p => p.typeLabel === 'Kommandant');
        pruefe(kommandant && kommandant.accomplishments.length >= 20, name + ': Kommandant mit langer Liste von Leistungen');
        pruefe(crew.some(p => p.background) && crew.some(p => p.background === null), name + ': mit und ohne Lebenslauf');
        pruefe(crew.some(p => p.background && p.background.includes('\n')), name + ': Lebenslauf mit Absätzen');
        pruefe(crew.some(p => p.decorations > 0 && p.decorationNames.length === 0), name + ': Orden ohne Namen (Rückfall auf Anzahl)');
        pruefe(crew.some(p => p.accomplishments.some(a => !['Sunk Ship Freighter', 'Sunk Ship Tanker', 'Sunk Ship Destroyer', 'Sunk Ship Participation',
            'Torpedo Course', 'Assignment Completed', 'Medical'].includes(a.kind))), name + ': Leistung unbekannter Art');
        pruefe(j.boat && j.career && j.plaques.length > 0, name + ': mit Boot, Karriere und Gedenktafel');
        // Stufe 1c: alle Fälle von patrols
        const fahrten = crew.map(p => p.patrols);
        pruefe(fahrten.includes(0) && fahrten.includes(1) && fahrten.some(n => n > 1) && fahrten.includes(null), name + ': patrols mit 0, 1, mehreren und null');
        pruefe(crew.every(p => p.patrols === null || p.patrols <= j.career.currentPatrol), name + ': niemand hat mehr Feindfahrten als das Boot');
        pruefe((j.fallen || []).every(p => 'patrols' in p), name + ': auch Gefallene haben patrols');
        // Beschreibungen (Server #225): mit und ohne Text, mit Absatz; Mods aus älterem Stand (Server #215)
        const alleSkills = new Set(crew.concat(j.fallen || []).flatMap(p => p.skills));
        pruefe([...alleSkills].some(n => j.skillDescriptions[n]) && [...alleSkills].some(n => !j.skillDescriptions[n]), name + ': Fähigkeiten mit und ohne Beschreibung');
        pruefe(Object.values(j.skillDescriptions).some(t => t.includes('\n')), name + ': Beschreibung mit Absatz');
        pruefe(Object.keys(j.traitDescriptions).length > 0, name + ': Beschreibungen der Charakterzüge');
        pruefe(K.modsAusAelteremStand(K.normalisiereUboat(j)) !== null, name + ': Mod-Liste aus älterem Spielstand');
        // Aktive Mods: alle Arten vertreten
        const arten = (j.mods || []).map(m => m.kind);
        pruefe(['game', 'dlc', 'workshop', 'other'].every(a => arten.includes(a)), name + ': mods mit allen Arten');
        const s = j.sinkings || [];
        pruefe(s.length >= 8, name + ': mehrere Versenkungen');
        pruefe(s.some(x => x.name === null) && s.some(x => x.damagedOnly) && s.some(x => x.date === null) && s.some(x => x.convoy === null) && s.some(x => x.kindLabel === null),
            name + ': Versenkungen mit fehlenden Werten und nur beschädigt');
        const versenkt = s.filter(x => !x.damagedOnly);
        pruefe(j.boat.tonnageSunk === versenkt.reduce((a, x) => a + (x.grt || 0), 0), name + ': Tonnage passt zu den Versenkungen');
        pruefe(K.summeBrt(K.normalisiereUboat(j).sinkings) === j.boat.tonnageSunk, name + ': summeBrt passt');
    }
    if (fehler === vorher) ok(name + ' (' + crew.length + ' Crew, ' + (j.fallen || []).length + ' Gefallene)');
    return j;
}

function pruefeIndexDatei(datei) {
    const name = path.relative(WURZEL, datei) || datei;
    const j = lies(datei);
    const vorher = fehler;
    pruefe(j.schemaVersion === 1, name + ': schemaVersion 1');
    pruefe(istIso(j.publishedAt), name + ': publishedAt ISO');
    pruefe(Array.isArray(j.games) && j.games.length > 0, name + ': games nicht leer');
    (j.games || []).forEach((g, i) => {
        const wo = name + ' games[' + i + ']';
        pruefe(typeof g.game === 'string' && /^[a-z0-9-]+$/.test(g.game), wo + ': game Schlüssel');
        pruefe(typeof g.title === 'string' && g.title !== '', wo + ': title');
        pruefe(typeof g.path === 'string' && !g.path.startsWith('/') && !g.path.includes('..'), wo + ': path relativ');
        pruefe(istIso(g.savedAt), wo + ': savedAt ISO');
        pruefe(istIso(g.publishedAt), wo + ': publishedAt ISO');
    });
    if (fehler === vorher) ok(name + ' (' + (j.games || []).length + ' Spiele)');
    return j;
}

// ------------------------------------------------------------ Beispieldaten

const index = pruefeIndexDatei(path.join(WURZEL, 'beispiel', 'index.json'));
const crew = pruefeCrewDatei(path.join(WURZEL, 'beispiel', 'uboat', 'crew.json'), true);
index.games.forEach(g => {
    const datei = path.join(WURZEL, 'beispiel', g.path);
    pruefe(fs.existsSync(datei), 'beispiel/' + g.path + ' existiert');
    if (g.game === 'uboat') {
        pruefe(g.savedAt === crew.savedAt, 'index.json und crew.json: gleiches savedAt');
    }
    pruefe(Object.prototype.hasOwnProperty.call(K.SPIELSEITEN, g.game), 'Seite für ' + g.game + ' vorhanden');
});

// ------------------------------------------------------------ RimWorld (Stufe 2)
// Vertrag: Server-Spec stream-kartei.md, „Stufe 2: RimWorld“.

const VERBOTEN_RIMWORLD = ['linkedUserId', 'twitchLogin', 'twitchName', 'login', 'userLogin', 'userName', 'displayName', 'file', 'fileName'];

function pruefeRimworldPerson(p, wo, verstorben) {
    pruefe(p && typeof p === 'object', wo + ': Objekt');
    pruefe(typeof p.name === 'string' && p.name.trim() !== '', wo + ': name nicht leer');
    ['nameFirst', 'nameNick', 'nameLast', 'title', 'genderLabel', 'xenotype', 'statusLabel', 'weapon', 'diedLabel'].forEach(f =>
        pruefe(p[f] === undefined || istTextOderNull(p[f]), wo + ': ' + f + ' Text oder null'));
    ['ageBiological', 'ageChronological', 'mood', 'killsHumanlike', 'killsAnimals', 'daysAsColonist'].forEach(f =>
        pruefe(p[f] === undefined || istZahlOderNull(p[f]), wo + ': ' + f + ' Zahl oder null'));
    ['childhood', 'adulthood'].forEach(f => pruefe(p[f] === undefined || p[f] === null ||
        (typeof p[f] === 'object' && istTextOderNull(p[f].title) && istTextOderNull(p[f].description)), wo + ': ' + f + ' {title, description} oder null'));
    pruefe(p.traits === undefined || istTextListe(p.traits), wo + ': traits Textliste');
    pruefe(p.apparel === undefined || istTextListe(p.apparel), wo + ': apparel Textliste');
    pruefe(p.skills === undefined || (Array.isArray(p.skills) && p.skills.every(s => typeof s.name === 'string' && istZahlOderNull(s.level) && typeof s.disabled === 'boolean')), wo + ': skills [{name, level, passion, disabled}]');
    pruefe(p.health === undefined || (Array.isArray(p.health) && p.health.every(h => typeof h.label === 'string' && istTextOderNull(h.part))), wo + ': health [{label, part}]');
    pruefe(p.relations === undefined || (Array.isArray(p.relations) && p.relations.every(r => typeof r.label === 'string' && (typeof r.otherId === 'string' || typeof r.other === 'string'))), wo + ': relations [{label, otherId}] (früher other)');
    pruefe(p.id === undefined || typeof p.id === 'string', wo + ': id Text');
    pruefe(p.social === undefined || (Array.isArray(p.social) && p.social.every(x => typeof x.otherId === 'string' && (x.opinion === null || Number.isInteger(x.opinion)) && Array.isArray(x.relations))), wo + ': social [{otherId, opinion, relations}]');
    pruefe(p.familyOutside === undefined || (Array.isArray(p.familyOutside) && p.familyOutside.every(f => typeof f.ref === 'string' && typeof f.label === 'string' && typeof f.dead === 'boolean')), wo + ': familyOutside [{ref, name, def, label, dead}]');
    pruefe(p.viewerLinked === undefined || typeof p.viewerLinked === 'boolean', wo + ': viewerLinked Wahrheitswert');
    VERBOTEN_RIMWORLD.forEach(f => pruefe(!Object.prototype.hasOwnProperty.call(p, f), wo + ': Feld „' + f + '“ gehört nicht in die veröffentlichten Daten'));
    if (verstorben) pruefe(p.mood === null || p.mood === undefined, wo + ': Verstorbene ohne Stimmung');
}

function pruefeRimworldDateien(pawnsDatei, colonyDatei, alsBeispiel) {
    const vorher = fehler;
    const pn = path.relative(WURZEL, pawnsDatei) || pawnsDatei;
    const cn = path.relative(WURZEL, colonyDatei) || colonyDatei;
    const p = lies(pawnsDatei);
    const c = lies(colonyDatei);
    [[p, pn], [c, cn]].forEach(([j, n]) => {
        pruefe(j.schemaVersion === 1 && j.game === 'rimworld', n + ': schemaVersion 1, game rimworld');
        pruefe(j.generatedAt === undefined || j.generatedAt === null || istIso(j.generatedAt), n + ': generatedAt ISO');
        pruefe(istIso(j.publishedAt), n + ': publishedAt ISO');
        pruefe(!/linkedUserId/.test(JSON.stringify(j)), n + ': nirgends linkedUserId');
    });
    pruefe(Array.isArray(p.colonists) && Array.isArray(p.deceased), pn + ': colonists und deceased Listen');
    (p.colonists || []).forEach((x, i) => pruefeRimworldPerson(x, pn + ' colonists[' + i + '] ' + x.name, false));
    (p.deceased || []).forEach((x, i) => pruefeRimworldPerson(x, pn + ' deceased[' + i + '] ' + x.name, true));
    ['colonyName', 'factionName', 'dateLabel', 'storyteller', 'difficulty', 'biome'].forEach(f => pruefe(c[f] === undefined || istTextOderNull(c[f]), cn + ': ' + f + ' Text oder null'));
    ['daysPassed', 'colonists', 'prisoners', 'animals', 'deceased', 'averageMood'].forEach(f => pruefe(c[f] === undefined || istZahlOderNull(c[f]), cn + ': ' + f + ' Zahl oder null'));
    pruefe(c.wealth === undefined || c.wealth === null || ['total', 'items', 'buildings', 'pawns'].every(f => istZahlOderNull(c.wealth[f])), cn + ': wealth Zahlen');
    pruefe(c.colonyKarma === undefined || c.colonyKarma === null || (istZahlOderNull(c.colonyKarma.value) && istTextOderNull(c.colonyKarma.label)), cn + ': colonyKarma {value, label} oder null');
    pruefe(c.mods === undefined || istTextListe(c.mods), cn + ': mods Textliste');
    if (alsBeispiel) {
        pruefe(p.colonists.length >= 3 && p.deceased.length >= 1, pn + ': mehrere Kolonisten und mindestens ein Verstorbener');
        pruefe(p.colonists.some(x => x.viewerLinked) && p.colonists.some(x => !x.viewerLinked), pn + ': mit und ohne Zuschauerfigur');
        pruefe(p.colonists.some(x => x.statusLabel && x.statusLabel !== 'in der Kolonie'), pn + ': jemand unterwegs');
        pruefe(p.colonists.some(x => (x.skills || []).some(s => s.disabled)), pn + ': gesperrte Fertigkeit');
        pruefe(c.colonists === p.colonists.length && c.deceased === p.deceased.length, cn + ': Zahlen passen zu pawns.json');
    }
    if (fehler === vorher) ok(pn + ' und ' + cn + ' (' + (p.colonists || []).length + ' Kolonisten, ' + (p.deceased || []).length + ' verstorben)');
}

pruefeRimworldDateien(path.join(WURZEL, 'beispiel', 'rimworld', 'pawns.json'), path.join(WURZEL, 'beispiel', 'rimworld', 'colony.json'), true);
(function rimworldIndex() {
    const r = index.games.find(g => g.game === 'rimworld');
    pruefe(!!r, 'beispiel/index.json: Eintrag rimworld');
    if (r) {
        pruefe(r.path === 'rimworld/pawns.json' && r.colonyPath === 'rimworld/colony.json', 'beispiel/index.json: Pfade für RimWorld wie im Vertrag');
        pruefe(r.savedAt === lies(path.join(WURZEL, 'beispiel', 'rimworld', 'pawns.json')).generatedAt, 'beispiel/index.json: savedAt = generatedAt von pawns.json');
    }
})();

// Optional echte Dateien vom Server prüfen.
const extra = process.argv.slice(2);
if (extra[0]) pruefeCrewDatei(path.resolve(extra[0]), false);
if (extra[1]) pruefeIndexDatei(path.resolve(extra[1]));

// ------------------------------------------------------------ Hilfen

(function hilfen() {
    const vorher = fehler;
    // Aufbereitung verträgt fehlende und unbekannte Felder.
    const d = K.normalisiereUboat({
        schemaVersion: 2, neuesFeld: { x: 1 },
        crew: [{ name: 'A', typeLabel: 'Matrose', traits: null, skills: ['  ', 'Gutes Gehör'], extra: 'egal' }, null, 'Unsinn', { typeLabel: 'Passagier' }],
        fallen: 'keine Liste'
    });
    pruefe(d.schema.neuer === true && d.schema.version === 2, 'schemaVersion 2 wird als neuer erkannt');
    pruefe(d.crew.length === 2, 'ungültige Personen werden übersprungen');
    pruefe(d.crew[0].traits.length === 0 && d.crew[0].skills.length === 1, 'Listen werden bereinigt');
    pruefe(d.crew[1].name === 'Unbekannt', 'fehlender Name wird „Unbekannt“');
    pruefe(d.fallen.length === 0, 'fallen ohne Liste wird leer');
    pruefe(d.savedAt === null, 'fehlendes savedAt wird null');
    pruefe(K.istAlt(null), 'unbekanntes Alter gilt als alt');

    const g = K.gruppiereCrew(d.crew);
    pruefe(g.length === 2 && g[0].schluessel === 'matrosen' && g[1].schluessel === 'weitere', 'unbekannter Typ landet unter „Weitere“');
    pruefe(g[0].titel === 'Matrose', 'Gruppentitel in der Einzahl bei einer Person');

    const voll = K.gruppiereCrew(K.normalisiereUboat(crew).crew);
    pruefe(voll.map(x => x.schluessel).join(',') === 'kommandant,offiziere,matrosen', 'Gruppen in fester Reihenfolge');
    pruefe(voll[0].titel === 'Kommandant' && voll[1].titel === 'Offiziere', 'Gruppentitel');
    // Reserve je Gruppe am Ende, sonst nach Name (Nutzer, 22.11.2026)
    voll.forEach(gr => {
        const reserveAb = gr.personen.findIndex(p => K.istReserve(p) === 1);
        pruefe(reserveAb === -1 || gr.personen.slice(reserveAb).every(p => K.istReserve(p) === 1), 'Gruppe ' + gr.schluessel + ': Reserve am Ende');
    });
    const gemischt = K.gruppiereCrew(K.normalisiereUboat({ crew: [
        { name: 'Anton', typeLabel: 'Matrose', statusLabel: 'in Reserve' },
        { name: 'Berta', typeLabel: 'Matrose', statusLabel: 'an Bord' },
        { name: 'Cäsar', typeLabel: 'Matrose', statusLabel: 'in Reserve' },
        { name: 'Dora', typeLabel: 'Matrose', statusLabel: 'an Bord' },
        { name: 'Emil', typeLabel: 'Matrose', statusLabel: null }
    ] }).crew)[0].personen.map(p => p.name).join(',');
    pruefe(gemischt === 'Berta,Dora,Emil,Anton,Cäsar', 'Reihenfolge: an Bord und ohne Angabe nach Name, dann Reserve nach Name (' + gemischt + ')');
    pruefe(voll[2].personen.some(p => K.istReserve(p) === 1), 'Beispiel: Matrosen mit Reserve');

    let warfFehler = false;
    try { K.normalisiereUboat([]); } catch (e) { warfFehler = true; }
    pruefe(warfFehler, 'crew.json als Liste wird abgelehnt');
    warfFehler = false;
    try { K.normalisiereIndex(null); } catch (e) { warfFehler = true; }
    pruefe(warfFehler, 'index.json null wird abgelehnt');

    const idx = K.normalisiereIndex({ schemaVersion: 1, games: [{ game: 'uboat', title: 'UBOAT' }, { game: 'stellaris' }, { game: 'constructor' }, { game: 'rimworld', title: 'RimWorld' }] });
    pruefe(idx.games[0].seite === 'uboat/', 'UBOAT hat eine Seite');
    pruefe(idx.games[1].seite === null && idx.games[1].title === 'stellaris', 'unbekanntes Spiel ohne Seite, Titel aus Schlüssel');
    pruefe(idx.games[2].seite === null, 'kein Zugriff auf Object-Prototyp über game');
    pruefe(idx.games[3].seite === 'rimworld/', 'RimWorld hat eine Seite');

    // Datum und Zeit
    pruefe(K.formatKalenderdatum(K.kalenderdatum('1942-03-02')) === '2. März 1942', 'Kalenderdatum deutsch');
    pruefe(K.kalenderdatum('1942-13-02') === null && K.kalenderdatum('Unsinn') === null, 'ungültiges Kalenderdatum wird null');
    pruefe(K.formatZeitpunkt(new Date('2026-11-20T21:47:12.000Z')) === '20. November 2026, 22:47 Uhr', 'Zeitpunkt in deutscher Zeit (Winter)');
    pruefe(K.formatZeitpunkt(new Date('2026-07-01T10:05:00.000Z')) === '1. Juli 2026, 12:05 Uhr', 'Zeitpunkt in deutscher Zeit (Sommer)');
    const jetzt = new Date('2026-11-21T12:00:00Z');
    pruefe(K.formatVorher(new Date('2026-11-21T11:59:40Z'), jetzt) === 'gerade eben', 'vorher: gerade eben');
    pruefe(K.formatVorher(new Date('2026-11-21T11:00:00Z'), jetzt) === 'vor 1 Stunde', 'vorher: Stunde');
    pruefe(K.formatVorher(new Date('2026-11-18T12:00:00Z'), jetzt) === 'vor 3 Tagen', 'vorher: Tage');
    pruefe(!K.istAlt(new Date('2026-11-15T12:00:00Z'), jetzt), '6 Tage: nicht alt');
    pruefe(K.istAlt(new Date('2026-11-14T11:59:00Z'), jetzt), 'über 7 Tage: alt');

    // Suche
    pruefe(K.suchform('Möwe') === 'moewe' && K.suchform('MOEWE') === 'moewe', 'Suche: Umlaute');
    pruefe(K.suchform('Kombüsen König!') === 'kombuesenkoenig', 'Suche: Leer- und Satzzeichen');
    pruefe(K.suchform('Schraubenschlüssel').indexOf(K.suchform('schlüssel')) >= 0, 'Suche: Teilwort');

    // Stufe nur bei Offizieren und Kommandant
    pruefe(K.zeigtStufe({ typeLabel: 'Offizier' }) && K.zeigtStufe({ typeLabel: 'Kommandant' }) && !K.zeigtStufe({ typeLabel: 'Matrose' }), 'Stufe nur bei Offizieren und Kommandant');

    // Ehrentafel: zuletzt Gefallene zuerst
    const tafel = K.sortiereGefallene(K.normalisiereUboat(crew).fallen).map(p => p.name);
    pruefe(tafel.join(',') === 'Morsezeichen,Wellenbrecher,Klabautermann', 'Ehrentafel-Reihenfolge');

    pruefe(K.auszeichnungenText(0) === null && K.auszeichnungenText(1) === '1 Auszeichnung' && K.auszeichnungenText(3) === '3 Auszeichnungen', 'Auszeichnungen');
    pruefe(K.beispielErzwungen('?beispiel') && K.beispielErzwungen('?a=1&beispiel=1') && !K.beispielErzwungen('?x=1'), 'Beispielmodus aus der Adresse');

    // Stufe 1b: alte Daten ohne die neuen Felder bleiben lesbar
    const alt = K.normalisiereUboat({ schemaVersion: 1, crew: [{ name: 'A', typeLabel: 'Matrose', decorations: 1 }] });
    pruefe(alt.boat === null && alt.career === null && alt.plaques.length === 0 && alt.sinkings.length === 0, 'ohne Boot und Karriere: null bzw. leer');
    pruefe(alt.crew[0].lebenslauf.length === 0 && alt.crew[0].decorationNames.length === 0 && alt.crew[0].accomplishments.length === 0, 'ohne Akte: leer');

    // Stufe 1c: Feindfahrten je Person
    pruefe(alt.crew[0].patrols === null, 'ohne patrols: null');
    const pf = K.normalisiereUboat({ crew: [{ name: 'A', patrols: 3 }, { name: 'B', patrols: 0 }, { name: 'C', patrols: -1 }, { name: 'D', patrols: 1.5 }, { name: 'E', patrols: '2' }] }).crew.map(p => p.patrols);
    pruefe(pf.join(',') === '3,0,,,2', 'patrols: ganze Zahlen ab 0, sonst null (' + pf.join(',') + ')');
    pruefe(K.feindfahrtenText(3) === '3 Feindfahrten' && K.feindfahrtenText(1) === '1 Feindfahrt' && K.feindfahrtenText(0) === 'noch keine Feindfahrt' && K.feindfahrtenText(null) === null, 'Feindfahrten als Text');

    // Lebenslauf: _x000D_ aus dem Spiel und Zeilenumbrüche
    const abs = K.absaetze('Erster Satz._x000D__x000D__x000D_\r\nZweiter   Absatz.\n\n_x000D_');
    pruefe(abs.length === 2 && abs[0] === 'Erster Satz.' && abs[1] === 'Zweiter Absatz.', 'Lebenslauf: _x000D_ entfernt, Absätze getrennt');
    pruefe(K.absaetze(null).length === 0 && K.absaetze('   ').length === 0, 'Lebenslauf leer');

    // Leistungen gruppieren
    const lg = K.gruppiereLeistungen([
        { kind: 'Torpedo Course', text: 'T1' }, { kind: 'Sunk Ship Freighter', text: 'V1' },
        { kind: 'Assignment Completed', text: 'Auftrag abgeschlossen.' }, { kind: 'Assignment Completed', text: 'Auftrag abgeschlossen.' },
        { kind: 'Sunk Ship Participation', text: 'B1' }, { kind: 'Sunk Ship Submarine', text: 'V2' },
        { kind: 'Neu', text: 'X' }, { kind: null, text: 'Y' }, { kind: 'Medical', text: 'M' }
    ]);
    pruefe(lg.map(g => g.schluessel).join(',') === 'versenkung,beteiligung,torpedo,auftrag,medizin,weitere', 'Leistungen: feste Reihenfolge, Unbekanntes zuletzt');
    pruefe(lg[0].anzahl === 2, 'Leistungen: neue „Sunk Ship …“-Arten zählen als Versenkung');
    pruefe(lg[3].anzahl === 2 && lg[3].eintraege.length === 1 && lg[3].eintraege[0].anzahl === 2, 'Leistungen: gleiche Texte zusammengefasst');
    pruefe(lg[5].anzahl === 2, 'Leistungen: unbekannte und fehlende Art unter „Weitere“');
    const leist = K.normalisiereUboat({ crew: [{ name: 'A', accomplishments: [null, { kind: 'X' }, { kind: 'Y', text: ' ok ' }, 'Unsinn'] }] }).crew[0].accomplishments;
    pruefe(leist.length === 1 && leist[0].text === 'ok', 'Leistungen ohne Text werden übersprungen');

    // Boot, Karriere, Versenkungen
    const bk = K.normalisiereUboat({ boat: { name: 'U-1', commissioned: 'Unsinn', tonnageSunk: '12' }, career: [], plaques: [null, {}, { port: 'Kiel' }],
        sinkings: [{ name: null, grt: null, damagedOnly: 'ja' }, { name: 'B', grt: 100 }, { name: 'C', grt: 50, damagedOnly: true }, 'Unsinn'] });
    pruefe(bk.boat.name === 'U-1' && bk.boat.commissioned === null && bk.boat.tonnageSunk === 12, 'Boot: Werte aufbereitet');
    pruefe(bk.career === null, 'Karriere als Liste wird null');
    pruefe(bk.plaques.length === 1 && bk.plaques[0].port === 'Kiel', 'Gedenktafeln: leere Einträge entfallen');
    pruefe(bk.sinkings.length === 3 && bk.sinkings[0].damagedOnly === false, 'Versenkungen: damagedOnly nur bei true');
    pruefe(K.schiffsname(bk.sinkings[0]) === 'unbekanntes Schiff' && K.schiffsname(bk.sinkings[1]) === 'B', 'Schiff ohne Namen');
    pruefe(K.summeBrt(bk.sinkings) === 100, 'BRT ohne beschädigte und unbekannte');
    pruefe(K.formatZahl(1057.4, 1) === '1.057,4' && K.formatZahl(209034) === '209.034' && K.formatZahl(null) === '–', 'Zahlen deutsch');
    pruefe(K.quote(35, 51) === 69 && K.quote(1, 0) === null && K.quote(null, 5) === null, 'Trefferquote');

    // Aktive Mods
    pruefe(K.normalisiereUboat({}).mods === null && K.normalisiereUboat({ mods: null }).mods === null && K.normalisiereUboat({ mods: 'x' }).mods === null, 'mods fehlt/null/kaputt: null');
    const md = K.normalisiereUboat({ mods: [
        { id: 'uboat', name: 'uboat', kind: 'game', workshopId: null },
        { id: 'uboat.dlc.type-ix', kind: 'dlc' },
        { id: 'steam:42', name: 'Eine Mod', kind: 'workshop', workshopId: '42' },
        { id: 'steam:43', name: 'Falsche Nummer', kind: 'workshop', workshopId: '43; javascript:' },
        { id: 'lokal', kind: 'neu' }, null, { name: 'ohne id' }
    ] }).mods;
    pruefe(md.length === 5, 'mods: Einträge ohne id entfallen');
    pruefe(md[1].name === 'uboat.dlc.type-ix' && md[4].kind === 'other' && md[3].workshopId === null, 'mods: Name aus id, unbekannte Art „other“, ungültige workshopId null');
    pruefe(K.dlcName('uboat.dlc.type-ix') === 'Typ IX' && K.dlcName('uboat.dlc.type-viic41') === 'Typ VIIC41' && K.dlcName('uboat.dlc.wolf-pack') === 'Wolf Pack', 'DLC-Namen hübsch');
    pruefe(K.steamLink('42') === 'https://steamcommunity.com/sharedfiles/filedetails/?id=42' && K.steamLink(null) === null, 'Steam-Link');
    const mg = K.gruppiereMods(md);
    pruefe(mg.map(g => g.schluessel).join(',') === 'dlc,workshop,other', 'Mods gruppiert: DLC, Workshop, Sonstige; Spiel entfällt');
    pruefe(mg[0].mods[0].name === 'Typ IX' && mg[1].mods[0].link && !mg[1].mods[1].link, 'Mods: DLC-Name, Link nur mit gültiger Nummer');
    pruefe(K.gruppiereMods(null).length === 0, 'Mods null: keine Gruppen');

    // Versenkte Ladung: Schätzung über Laderaum und Staufaktor, gedeckelt (Nutzer, 21.12.2026)
    const nah = (a, b) => Math.abs(a - b) < 0.5;
    pruefe(nah(K.ladungTonnen(7000, 'Tee'), 7000 * 2.0 / 2.8), 'Ladung: Tee über Raum');
    pruefe(nah(K.ladungTonnen(10000, 'Öl'), 14000), 'Ladung: Öl durch Tragfähigkeit des Tankers begrenzt');
    pruefe(nah(K.ladungTonnen(5000, 'Unbekannte Ware'), 5000 * 2.0 / 1.8), 'Ladung: unbekannte Art als Stückgut');
    pruefe(K.ladungTonnen(null, 'Tee') === null && K.ladungTonnen(5000, null) === null, 'Ladung: ohne BRT oder Art keine Schätzung');
    pruefe(nah(K.ladungTonnen(7000, 'Tee', 1941), 7000 * 2.0 / 2.8) && nah(K.ladungTonnen(7000, 'Tee', 1942), 7000 * 2.0 / 2.8 * 0.85),
        'Ladung: ab 1942 geringerer Beladungsgrad');
    // Abgleich mit versenkten Schiffen (Jahr, Art, Tonnage, Ladung in Tonnen)
    const vergleich = [
        [1941, 'Lebensmittel', 5351, 8400], [1940, 'Lebensmittel', 5834, 8730], [1940, 'Lebensmittel', 5556, 8720],
        [1940, 'Lebensmittel', 5911, 7966], [1940, 'Lebensmittel', 5155, 8500], [1939, 'Lebensmittel', 5193, 8870],
        [1941, 'Öl', 8516, 11700], [1941, 'Öl', 8190, 11200], [1941, 'Öl', 6593, 8935], [1941, 'Öl', 9552, 15000], [1941, 'Öl', 10516, 14500],
        [1940, 'Werkzeuge', 4624, 8000],
        [1942, 'Lebensmittel', 2342, 3438], [1942, 'Werkzeuge', 5920, 8539], [1942, 'Werkzeuge', 7291, 6214], [1942, 'Werkzeuge', 2572, 2705],
        [1943, 'Werkzeuge', 7176, 8000], [1942, 'Lebensmittel', 167, 180], [1942, 'Rohstoffe', 5221, 5758], [1942, 'Rohstoffe', 3391, 5150],
        [1942, 'Rohstoffe', 5273, 1900]
    ];
    const summe = (liste, f) => liste.reduce((a, x) => a + f(x), 0);
    for (const [name, teil] of [['bis 1941', vergleich.filter(v => v[0] <= 1941)], ['ab 1942', vergleich.filter(v => v[0] >= 1942)], ['alle', vergleich]]) {
        const geschaetzt = summe(teil, v => K.ladungTonnen(v[2], v[1], v[0])), echt = summe(teil, v => v[3]);
        pruefe(Math.abs(geschaetzt / echt - 1) <= 0.1, 'Ladung: Summe der Vergleichsschiffe ' + name + ' höchstens 10 % daneben');
    }
    const lb = K.ladungsBilanz([
        { cargoLabel: 'Tee', grt: 7000, damagedOnly: false },
        { cargoLabel: 'Tee', grt: 3000, damagedOnly: false },
        { cargoLabel: 'Öl', grt: 10000, damagedOnly: false },
        { cargoLabel: 'Öl', grt: 9000, damagedOnly: true },
        { cargoLabel: null, grt: 900, damagedOnly: false },
        { cargoLabel: 'Holz', grt: null, damagedOnly: false }
    ]);
    pruefe(lb.zeilen.map(z => z.ladung).join() === 'Öl,Tee,Holz', 'Ladung: nach Tonnen sortiert, Beschädigte ohne Zählung');
    pruefe(lb.zeilen[0].tonnen === 14000 && lb.zeilen[1].tonnen === 7100 && lb.zeilen[1].schiffe === 2 && lb.zeilen[2].tonnen === 0, 'Ladung: Summen gerundet');
    pruefe(lb.unbekannt.schiffe === 1 && lb.unbekannt.brt === 900 && lb.tonnen === 21100, 'Ladung: unbekannte Ladung getrennt, Gesamtsumme');
    pruefe(K.ladungsBilanz(null).zeilen.length === 0 && K.ladungsBilanz([]).tonnen === 0, 'Ladung: leere Liste');

    // Beschreibungen: nur Texte, Schlüssel ohne Prototyp; Mods aus älterem Stand
    const bt = K.beschreibungen({ 'Führung': ' Text ', leer: '', zahl: 3, liste: ['x'], constructor: 'Konstruktor' });
    pruefe(bt['Führung'] === 'Text' && !('leer' in bt) && bt.zahl === '3' && !('toString' in bt) && bt.constructor === 'Konstruktor',
        'Beschreibungen: Texte bereinigt, ohne Prototyp');
    pruefe(Object.keys(K.beschreibungen(null)).length === 0 && Object.keys(K.beschreibungen([1])).length === 0, 'Beschreibungen: null und Liste leer');
    const ms = (mods, saved, modsSaved) => K.modsAusAelteremStand(K.normalisiereUboat({ crew: [], fallen: [], mods, savedAt: saved, modsSavedAt: modsSaved }));
    pruefe(ms([], '2026-12-21T22:00:00Z', '2026-12-20T10:00:00Z') !== null, 'Mods: älterer Stand erkannt');
    pruefe(ms([], '2026-12-21T22:00:00Z', '2026-12-21T22:00:00Z') === null && ms([], '2026-12-21T22:00:00Z', null) === null && ms(null, '2026-12-21T22:00:00Z', '2026-12-20T10:00:00Z') === null,
        'Mods: gleicher Stand, ohne Zeit oder ohne Liste nicht als älter');

    // Beschreibungen passend zur Rolle: Matrose statt Offizier, nur Einzahl (Nutzer, 22.12.2026)
    pruefe(K.textFuerRolle('Der Offizier spricht Spanisch. Dem Offizier kann ein Matrose zugeteilt werden.', 'Matrose')
        === 'Der Matrose spricht Spanisch. Dem Matrosen kann ein Matrose zugeteilt werden.', 'Rolle: Nominativ und Dativ');
    pruefe(K.textFuerRolle('Wenn dieser Offizier an der Station ist; die Anwesenheit des Offiziers', 'Matrose')
        === 'Wenn dieser Matrose an der Station ist; die Anwesenheit des Matrosen', 'Rolle: Kleinschreibung und Genitiv');
    pruefe(K.textFuerRolle('Er hat zu Offizieren gute Beziehungen. Torpedooffizier. Offiziersmesse.', 'Matrose')
        === 'Er hat zu Offizieren gute Beziehungen. Torpedooffizier. Offiziersmesse.', 'Rolle: Mehrzahl und Zusammensetzungen bleiben');
    pruefe(K.textFuerRolle('Der Offizier lädt schneller.', 'Offizier') === 'Der Offizier lädt schneller.'
        && K.textFuerRolle('Der Offizier lädt schneller.', 'Kommandant') === 'Der Offizier lädt schneller.'
        && K.textFuerRolle(null, 'Matrose') === null, 'Rolle: Offiziere und Kommandant unverändert');

    // Versionskennung: alle Seiten laden Skripte und Stile mit dem aktuellen Prüfwert, Notfall-Skript zuerst (Nutzer, 22.12.2026)
    const Stand = require('../tools/stand.js');
    const v = Stand.stand();
    for (const seite of Stand.seiten()) {
        const html = fs.readFileSync(seite, 'utf8');
        const rel = path.relative(WURZEL, seite);
        const verweise = [...html.matchAll(/(?:src|href)="((?:\.\.\/)*assets\/(?:js|css)\/[^"]+)"/g)].map(m => m[1]);
        pruefe(verweise.length > 0 && verweise.every(a => a.endsWith('?v=' + v)), rel + ': Skripte und Stile mit aktueller Kennung (sonst „node tools/stand.js“ ausführen)');
        if (/http-equiv="refresh"/.test(html)) continue; // reine Weiterleitung ohne Skripte
        const skripte = verweise.filter(a => /\.js\?/.test(a));
        pruefe(/assets\/js\/notfall\.js\?/.test(skripte[0] || '') && /assets\/js\/kartei\.js\?/.test(skripte[1] || ''), rel + ': erst notfall.js, dann kartei.js');
    }

    // Turmembleme: jede Datei aus TURMEMBLEME in uboat.js liegt vor und ist klein
    const uboatJs = fs.readFileSync(path.join(__dirname, '..', 'assets', 'js', 'uboat.js'), 'utf8');
    const embleme = [...uboatJs.matchAll(/bild: '([^']+)'/g)].map(m => m[1]);
    pruefe(embleme.length > 0 && embleme.every(b => {
        const datei = path.join(__dirname, '..', 'assets', 'img', 'turm', b);
        return fs.existsSync(datei) && fs.statSync(datei).size < 60000;
    }), 'Turmembleme vorhanden und unter 60 KB');

    // Ordensbilder: eigene Piktogramme, Zuordnung über den Namen (Nutzer, 21.12.2026)
    const art = n => K.ordenArt(n).art;
    pruefe(art('Eisernes Kreuz 2. Klasse') === 'ek2' && art('Eisernes Kreuz 1. Klasse') === 'ek1', 'Orden: Stufen');
    pruefe(art('Deutsches Kreuz in Gold') === 'dk' && art('U-Boot-Kriegsabzeichen') === 'uka', 'Orden: Stern und Boot');
    pruefe(art('U-Boot-Frontspange') === 'frontspange' && art('Verwundetenabzeichen in Schwarz') === 'verwundet', 'Orden: Spange und Herz');
    const rk = K.ordenArt('Ritterkreuz mit Eichenlaub, Schwertern und Brillanten');
    pruefe(rk.art === 'ritterkreuz' && rk.zusaetze.join() === 'schwerter,eichenlaub,brillanten', 'Orden: Ritterkreuz mit Zusätzen');
    pruefe(art('') === 'medaille' && art(null) === 'medaille' && art('Unbekannt') === 'medaille', 'Orden: Unbekanntes als Medaille');
    const formen = ['Eisernes Kreuz 2. Klasse', 'Eisernes Kreuz 1. Klasse', 'Deutsches Kreuz in Gold', 'U-Boot-Kriegsabzeichen',
        'Ritterkreuz mit Eichenlaub, Schwertern und Brillanten', 'U-Boot-Frontspange', 'Verwundetenabzeichen', 'Unbekannt'].map(K.ordenFormen);
    const ERLAUBT = ['polygon', 'line', 'circle', 'ellipse', 'path', 'rect'];
    pruefe(formen.every(f => f.length > 0 && f.every(x => ERLAUBT.includes(x[0]) && Object.keys(x[1]).every(k => !/^on/i.test(k) && !/href/i.test(k)))),
        'Orden: nur einfache Formen, keine Ereignisse oder Verweise');

    // RimWorld: Aufbereitung verträgt fehlende und kaputte Felder
    const rw = K.normalisiereRimworld({ schemaVersion: 1, colonists: [
        { name: 'Kiwi', nameFirst: 'Karla', nameNick: 'Kiwi', nameLast: 'Weber', ageBiological: 31, ageChronological: 95, mood: 64,
          skills: [{ name: 'Pflanzen', level: 9, passion: 'Leidenschaft' }, { level: 3 }, null], health: [{ label: 'Narbe', part: null }, {}],
          relations: [{ label: 'Schwester', other: 'Rolf' }, { label: 'x' }], childhood: { title: 'Bauernkind', description: 'A\nB' }, adulthood: {},
          viewerLinked: 'ja', linkedUserId: '123', unbekannt: 1 },
        null, { nameFirst: 'Ohne' }
    ], deceased: 'kaputt' });
    pruefe(rw.colonists.length === 2 && rw.deceased.length === 0, 'RimWorld: ungültige Einträge und Listen entfallen');
    const kiwi = rw.colonists[0];
    pruefe(kiwi.skills.length === 1 && kiwi.health.length === 1 && kiwi.relations.length === 1, 'RimWorld: Teil-Listen bereinigt');
    pruefe(kiwi.childhood.description.length === 2 && kiwi.adulthood === null, 'RimWorld: Lebenslauf in Absätzen, leerer Abschnitt null');
    pruefe(kiwi.viewerLinked === false && !('linkedUserId' in kiwi), 'RimWorld: viewerLinked nur bei true, linkedUserId nie übernommen');
    pruefe(rw.colonists[1].name === 'Unbekannt', 'RimWorld: fehlender Name wird „Unbekannt“');
    // Beziehungen über Kennungen (Mod #57): Name aus der Liste, fehlende Figur = keine Beziehung, alte Stände mit Namen
    const rel = K.normalisiereRimworld({ schemaVersion: 1, colonists: [
        { id: 'p1', name: 'Anna', relations: [{ label: 'Ehemann', otherId: 'p2' }, { label: 'Bruder', otherId: 'p9', other: 'Geheim' }, { label: 'Ich', otherId: 'p1' }] },
        { id: 'p2', name: 'Bert', relations: [{ label: 'Ehefrau', otherId: 'p1' }] },
        { name: 'Alt', relations: [{ label: 'Schwester', other: 'Rolf' }] }
    ], deceased: [{ id: 'p3', name: 'Bert', relations: [] }] });
    K.nummeriereNamen(rel.colonists, rel.deceased);
    K.loeseBeziehungenAuf(rel.colonists, rel.deceased);
    pruefe(rel.colonists[0].relations.length === 1 && rel.colonists[0].relations[0].otherName === 'Bert II', 'RimWorld: Beziehung zeigt den Namen der Kennung (mit Nummer)');
    pruefe(!JSON.stringify(rel.colonists[0].relations).includes('Geheim'), 'RimWorld: Kennung ohne Figur im Stand: Beziehung entfällt, auch mit Namen');
    pruefe(rel.colonists[2].relations[0].otherName === 'Rolf', 'RimWorld: ältere Stände mit Namen (other) gehen weiter');
    // Soziales Geflecht (Mod-Spec kartei.md, Nutzer 17.12.2026)
    const gf = K.normalisiereRimworld({ schemaVersion: 1, socialThresholds: { friend: 20, rival: -20 }, colonists: [
        { id: 'p1', name: 'Anna', social: [{ otherId: 'p2', opinion: 70, relations: [{ def: 'Spouse', label: 'Ehemann' }] }, { otherId: 'p3', opinion: -30, relations: [] },
            { otherId: 'p9', opinion: 50, relations: [{ def: 'Lover', label: 'Geliebter' }] }],
          familyOutside: [{ ref: 'x1', name: 'Hilde', def: 'Parent', label: 'Mutter', dead: true }, { ref: 'x2', name: null, def: 'Child', label: 'Sohn' }] },
        { id: 'p2', name: 'Bert', social: [{ otherId: 'p1', opinion: 80, relations: [{ def: 'Spouse', label: 'Ehefrau' }] }, { otherId: 'p3', opinion: 'kaputt' }] },
        { id: 'p3', name: 'Carl', social: [{ otherId: 'p1', opinion: 25 }] }
    ], deceased: [{ id: 'p4', name: 'Dora', social: [{ otherId: 'p1', opinion: null, relations: [{ def: 'Sibling', label: 'Schwester' }] }] }] });
    K.nummeriereNamen(gf.colonists, gf.deceased);
    const gg = K.rimworldGeflecht(gf);
    pruefe(gg.vorhanden && gg.paare.length === 1 && gg.paare[0].art === 'verheiratet' && gg.paare[0].a.name === 'Anna', 'Geflecht: Paar einmal, Kennung ohne Figur entfällt');
    pruefe(gg.familien.length === 1 && gg.familien[0].stufen.length === 3, 'Geflecht: eine Familie über drei Generationen');
    pruefe(gg.familien[0].stufen[0][0].name === 'Hilde' && gg.familien[0].stufen[2][0].name === 'Name unbekannt', 'Geflecht: Mutter oben, Kind ohne Namen unten');
    pruefe(gg.familien[0].stufen[1].some(k => k.name === 'Dora' && k.tot), 'Geflecht: Verstorbene in der Familie');
    pruefe(gg.beziehungen.length === 2 && gg.beziehungen.some(b => b.a.name === 'Anna' && b.b.name === 'Carl' && b.art === 'gemischt'), 'Geflecht: Freunde und Rivalen in beide Richtungen');
    pruefe(K.rimworldModLink(' Harmony') === 'https://steamcommunity.com/sharedfiles/filedetails/?id=2009463077' && K.rimworldModLink('Unbekannt') === null && K.rimworldModLink('constructor') === null, 'RimWorld: Mods mit Steam-Link, unbekannte ohne (Nutzer, 22.12.2026)');
    // Organigramm und gegliederte Beziehungen (Nutzer, 22.12.2026)
    const og = K.rimworldOrganigramm(gg);
    pruefe(og.personen.length === 3 && !og.personen.some(p => p.tot), 'Organigramm: alle Lebenden, keine Verstorbenen');
    const linie = (a, b) => og.linien.find(l => [l.a.name, l.b.name].sort().join() === [a, b].sort().join());
    pruefe(og.linien.length === 2 && linie('Anna', 'Bert').paar === 'Spouse' && linie('Anna', 'Bert').staerke === 75, 'Organigramm: Ehe und Freundschaft auf einer Linie');
    pruefe(linie('Anna', 'Carl').art === 'gemischt' && !linie('Anna', 'Carl').totenkopf, 'Organigramm: zwiespältig ohne Totenkopf');
    const feind = (ab, ba) => K.rimworldOrganigramm(K.rimworldGeflecht(K.normalisiereRimworld({ colonists: [
        { id: 'a', name: 'A', social: [{ otherId: 'b', opinion: ab }] }, { id: 'b', name: 'B', social: [{ otherId: 'a', opinion: ba }] }] }))).linien[0];
    pruefe(feind(-40, -20).totenkopf && !feind(-30, -29).totenkopf && !feind(-90, null).totenkopf, 'Organigramm: Totenkopf nur bei beidseitiger, schlimmer Feindschaft');
    const bd = K.rimworldBande(gg, 'p1');
    pruefe(bd.map(x => x.art).join() === 'partner,familie,gemischt', 'Beziehungen: gegliedert, Partner nicht doppelt unter Freunde');
    pruefe(bd[0].eintraege[0].label === 'Ehemann' && bd[0].eintraege[0].von === 70 && bd[0].eintraege[0].zu === 80, 'Beziehungen: Meinung in beide Richtungen');
    pruefe(bd[1].eintraege.length === 2 && bd[1].eintraege[0].aussen && bd[1].eintraege[0].von === undefined, 'Beziehungen: Verwandte außerhalb ohne Meinung');
    pruefe(K.rimworldBande(gg, 'p3')[0].eintraege[0].von === 25 && K.rimworldBande(gg, 'p3')[0].eintraege[0].zu === -30, 'Beziehungen: aus Sicht der jeweiligen Person');
    pruefe(K.rimworldBande(gg, null).length === 0, 'Beziehungen: ohne Kennung leer');
    pruefe(!K.rimworldGeflecht(K.normalisiereRimworld({ colonists: [{ id: 'p1', name: 'A' }] })).vorhanden, 'Geflecht: ältere Stände ohne social');
    // Vorräte (Mod-Spec kartei.md, Summen je Sorte, Nutzer 17.12.2026)
    const vk = K.normalisiereKolonie({ schemaVersion: 1, colonists: 4, supplies: { nutrition: 100, groups: [
        { key: 'silver', label: 'Silber', count: 50, value: 50 }, { key: 'food', count: 10, value: 'kaputt' }, { key: 'unbekannt', count: 1 }, { key: 'meals', count: -3 }, null] } });
    pruefe(vk.supplies.groups.map(g => g.key).join(',') === 'food,silver', 'Vorräte: bekannte Sorten in fester Reihenfolge, Unsinn entfällt');
    pruefe(vk.supplies.groups[0].label === 'Nahrung' && vk.supplies.groups[0].value === null, 'Vorräte: Name als Ersatz, kaputter Wert null');
    pruefe(K.nahrungTage(100, 4) === 15 && K.nahrungTage(null, 4) === null && K.nahrungTage(100, 0) === null, 'Vorräte: Nahrung in Tagen');
    pruefe(K.vorratNaehrwert(vk.supplies) === null && K.vorratPortionen(vk.supplies.groups[0]) === null, 'Vorräte: ohne Einzelposten keine Aufteilung');
    const vp = K.normalisiereKolonie({ supplies: { nutrition: 60, groups: [
        { key: 'meals', count: 330, value: 5, items: [{ label: 'Einfache Mahlzeit', count: 10, value: 5, nutrition: 9 }, { label: 'Pemmikan', count: 320, nutrition: 16 }, { label: '', count: 3 }, 'x'] },
        { key: 'food', count: 200, items: [{ label: 'Reis', count: 100, nutrition: 5 }, { label: 'Heu', count: 100 }] }] } }).supplies;
    const mz = vp.groups.find(g => g.key === 'meals');
    pruefe(mz.items.length === 2 && K.stueckJePortion(mz.items[1]) === 16 && K.stueckJePortion(mz.items[0]) === 1, 'Vorräte: Pemmikan 16 Stück je Portion, Unsinn entfällt (Nutzer, 22.12.2026)');
    pruefe(K.vorratPortionen(mz) === 30, 'Vorräte: Mahlzeiten in Portionen');
    pruefe(K.vorratNaehrwert(vp).mahlzeiten === 25 && K.vorratNaehrwert(vp).gesamt === 30, 'Vorräte: Nährwert getrennt nach Mahlzeiten und roher Nahrung');
    pruefe(K.normalisiereKolonie({ schemaVersion: 1 }).supplies === null, 'Vorräte: ältere Stände ohne supplies');
    // Tiere (Mod-Spec kartei.md, „Tiere“)
    const tk = K.normalisiereKolonie({ schemaVersion: 1, colonyAnimals: [
        { id: 'a1', name: 'Flocke', species: 'Husky', motherId: 'a0', fatherId: 'a9' }, { id: 'a2', species: 'Husky', motherId: 'a1' },
        { id: 'a3', species: 'Huhn' }, { name: 'ohne Kennung' }, null], colonyAnimalsDeceased: [{ id: 'a0', name: 'Luna', species: 'Husky' }] });
    pruefe(tk.colonyAnimals.length === 3 && tk.colonyAnimals[1].name === null, 'Tiere: ohne Kennung entfällt, unbenannte bleiben');
    const tb = K.tierStammbaeume(tk.colonyAnimals, tk.colonyAnimalsDeceased);
    pruefe(tb.length === 1 && tb[0].stufen.length === 3, 'Tiere: ein Stammbaum über drei Generationen');
    pruefe(tb[0].stufen[0].some(n => n.name === 'Luna' && n.tot) && tb[0].stufen[0].some(n => n.fehlt), 'Tiere: verstorbene und unbekannte Eltern oben');
    pruefe(K.tiereNachArt(tk.colonyAnimals).map(a => a.species + a.benannt.length + a.unbenannt.length).join(',') === 'Husky11,Huhn01', 'Tiere: je Art benannt und unbenannt');
    pruefe(K.normalisiereKolonie({ schemaVersion: 1 }).colonyAnimals === null, 'Tiere: ältere Stände ohne colonyAnimals');
    // Wiki-Links (Mod-Spec kartei.md, „Wiki-Links“)
    const wk = K.normalisiereRimworld({ schemaVersion: 1, colonists: [], wiki: { 'Revolver (gut)': 'Revolver', 'Leer': '', 'Zahl': 5, 'Lang': 'x'.repeat(81), 'Fleißig': 'Industrious' } }).wiki;
    pruefe(Object.keys(wk).join(',') === 'Revolver (gut),Fleißig', 'Wiki: nur Texte, unsinnige Einträge entfallen');
    pruefe(K.wikiLink('Revolver (gut)', wk) === 'https://rimworldwiki.com/index.php?title=Special:Search&go=Go&search=Revolver', 'Wiki: Link mit Direktsprung');
    pruefe(K.wikiLink('Fleißig', { 'Fleißig': 'Night owl & co' }).endsWith('search=Night%20owl%20%26%20co'), 'Wiki: englischer Name kodiert');
    pruefe(K.wikiLink('Kittel', wk) === null && K.wikiLink('constructor', wk) === null && K.wikiLink('x', null) === null, 'Wiki: unbekannter Begriff ohne Link');
    pruefe(Object.keys(K.normalisiereKolonie({ schemaVersion: 1 }).wiki).length === 0, 'Wiki: ältere Stände ohne wiki');
    pruefe(K.vollerName(kiwi) === 'Karla „Kiwi“ Weber' && K.vollerName({ name: 'A', nameFirst: 'A' }) === null, 'RimWorld: voller Name');

    // Farbcodes aus dem Spiel entfernen (Nutzer, 7.12.2026)
    pruefe(K.ohneSpielTags('<color=#D09B61FF>Xkyo</color>s Eltern') === 'Xkyos Eltern' && K.ohneSpielTags('<b>a</b> < b') === 'a < b', 'Farbcodes aus Texten entfernt');
    {
        const p = K.normalisiereRimworld({ schemaVersion: 1, colonists: [{ name: 'X', childhood: { title: '<i>Kind</i>', description: '<color=#FF0000FF>X</color>s Eltern\n\nHandwerk: +3' } }], deceased: [] }).colonists[0];
        pruefe(p.childhood.title === 'Kind' && p.childhood.description[0] === 'Xs Eltern' && p.childhood.description[1] === 'Handwerk: +3', 'Lebenslauf ohne Farbcodes');
    }
    // Gesundheit wie im Spiel: nur der oberste fehlende Teil (Nutzer, 7.12.2026)
    {
        const h = [['Bissnarbe (quälend)', 'Torso'], ['Schnitt (Ikwa, Klinge)', 'Rechtes Bein'], ['Abgeschnitten', 'Rechter Arm'],
            ['Zertrümmert', 'Rechter Oberarmknochen'], ['Zertrümmert', 'Rechte Speiche'], ['Abgeschnitten', 'Rechte Hand'],
            ['Abgeschnitten', 'Rechter kleiner Finger'], ['Abgeschnitten', 'Rechter Daumen'], ['Prellung', 'Linke Hand'],
            ['Lebensmittelvergiftung (stark)', null], ['Prellung (Keule, Kopf)', 'Torso'], ['Prellung (Keule, Kopf)', 'Torso']]
            .map(x => ({ label: x[0], part: x[1] }));
        const z = K.fasseGesundheitZusammen(h).map(x => x.label + (x.part ? ' (' + x.part + ')' : '') + (x.anzahl > 1 ? ' ×' + x.anzahl : ''));
        pruefe(z.join('; ') === 'Bissnarbe (quälend) (Torso); Schnitt (Ikwa, Klinge) (Rechtes Bein); Abgeschnitten (Rechter Arm); Prellung (Linke Hand); Lebensmittelvergiftung (stark); Prellung (Keule, Kopf) (Torso) ×2',
            'Gesundheit: Teile unter einem fehlenden Arm entfallen, andere Seite bleibt, Doppelte ×2');
        const zeh = K.fasseGesundheitZusammen([{ label: 'Abgeschlagen', part: 'Rechter Fuß' }, { label: 'Abgeschlagen', part: 'Rechter Ringzeh' }, { label: 'Schnitt', part: 'Rechtes Schienbein' }]);
        pruefe(zeh.length === 2 && zeh[0].part === 'Rechter Fuß' && zeh[1].part === 'Rechtes Schienbein', 'Gesundheit: Zehen unter fehlendem Fuß entfallen, Schienbein bleibt');
    }

    // Gleiche Namen durchnummerieren (Nutzer, 2.12.2026)
    pruefe(K.roemisch(1) === 'I' && K.roemisch(4) === 'IV' && K.roemisch(14) === 'XIV', 'römische Zahlen');
    pruefe(K.rimworldTag('7. Aprimay 5501') < K.rimworldTag('1. Jugust 5501') && K.rimworldTag('15th of Decembary, 5500') < K.rimworldTag('1. Aprimay 5501'), 'RimWorld-Datum vergleichbar');
    pruefe(K.rimworldTag(null) === null && K.rimworldTag('gestern') === null, 'RimWorld-Datum unlesbar: null');
    {
        const tot = [{ name: 'Rübe', diedLabel: '3. Jugust 5501' }, { name: 'Kiwi', diedLabel: null }, { name: 'Rübe', diedLabel: '9. Aprimay 5501' }];
        const leb = [{ name: 'Rübe' }, { name: 'Möhre' }];
        K.nummeriereNamen(leb, tot);
        pruefe(tot[2].anzeigeName === 'Rübe I' && tot[0].anzeigeName === 'Rübe II' && leb[0].anzeigeName === 'Rübe III', 'gleiche Namen: Verstorbene nach Todestag, dann die Lebenden');
        pruefe(tot[1].anzeigeName === 'Kiwi' && leb[1].anzeigeName === 'Möhre', 'einzelne Namen bleiben ohne Nummer');
        const tot2 = [{ name: 'Rübe', diedLabel: null }, { name: 'rübe', diedLabel: '1. Aprimay 5501' }];
        K.nummeriereNamen([], tot2);
        pruefe(tot2[0].anzeigeName === 'Rübe I' && tot2[1].anzeigeName === 'rübe II', 'ohne lesbaren Todestag: Reihenfolge der Daten');
    }
    pruefe(K.alterText(kiwi) === '31 Jahre' && K.alterText({ ageBiological: 1, ageChronological: 1 }) === '1 Jahr', 'RimWorld: nur biologisches Alter (Nutzer, 17.12.2026)');
    pruefe(K.leidenschaft('Leidenschaft') === 2 && K.leidenschaft('Interesse') === 1 && K.leidenschaft('keine') === 0 && K.leidenschaft(null) === 0, 'RimWorld: Leidenschaft');
    pruefe(K.tageText(37.24) === '37 Tage' && K.tageText(37.8) === '37 Tage' && K.tageText(1.9) === '1 Tag' && K.tageText(0.4) === '0 Tage' && K.tageText(null) === null, 'RimWorld: nur abgelaufene Tage');
    let rwFehler = false;
    try { K.normalisiereRimworld([]); } catch (e) { rwFehler = true; }
    pruefe(rwFehler, 'RimWorld: pawns.json als Liste wird abgelehnt');
    const ko = K.normalisiereKolonie({ colonyName: 'Spargelhof', wealth: { total: '100', items: 'x' }, colonyKarma: { label: null, value: null }, mods: ['A', '', 3], colonists: 4.5 });
    pruefe(ko.wealth.total === 100 && ko.wealth.items === null && ko.colonyKarma === null && ko.mods.join(',') === 'A,3' && ko.colonists === null, 'Kolonie: Werte aufbereitet');
    pruefe(K.normalisiereKolonie({}).wealth === null && K.normalisiereKolonie({}).mods.length === 0, 'Kolonie: fehlende Felder');

    if (fehler === vorher) ok('Hilfen in assets/js/kartei.js');
})();

// ------------------------------------------------------------ Seiten

(function seiten() {
    const vorher = fehler;
    const dateien = ['index.html', 'uboat/index.html', 'rimworld/index.html', 'rimworld/kolonie/index.html',
        'assets/js/kartei.js', 'assets/js/start.js', 'assets/js/uboat.js', 'assets/js/rimworld.js', 'assets/js/kolonie.js', 'rimworld/geflecht/index.html', 'assets/js/geflecht.js', 'rimworld/vorraete/index.html', 'rimworld/tiere/index.html'];
    dateien.forEach(d => {
        const inhalt = fs.readFileSync(path.join(WURZEL, d), 'utf8');
        pruefe(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(inhalt), d + ': kein HTML aus Daten');
        pruefe(!/document\.cookie|localStorage|sessionStorage|navigator\.sendBeacon/.test(inhalt), d + ': keine Cookies, kein Speicher, kein Beacon');
        if (d.endsWith('.html')) {
            const fremd = (inhalt.match(/<(script|link)[^>]+(src|href)="(https?:)?\/\/[^"]+"/g) || []);
            pruefe(fremd.length === 0, d + ': keine fremden Skripte oder Stile');
        }
    });
    // Kopf (Nutzer, 24.11.2026): kein „Stream-Kartei“ mehr als Text, Stempel „Streng geheim“,
    // Überschrift der Startseite „Aktenauskunft der Kriegsmarine“ (Tab-Titel seit 24.11.2026 „Streamkartei - BombingFritz“)
    ['index.html', 'uboat/index.html'].forEach(d => {
        const kopf = (fs.readFileSync(path.join(WURZEL, d), 'utf8').match(/<header[\s\S]*?<\/header>/) || [''])[0];
        pruefe(!/Stream-Kartei/.test(kopf), d + ': kein „Stream-Kartei“ im Kopf');
    });
    pruefe(/<h1>Aktenauskunft der Kriegsmarine<\/h1>/.test(fs.readFileSync(path.join(WURZEL, 'index.html'), 'utf8')), 'Startseite: Titel „Aktenauskunft der Kriegsmarine“');
    pruefe(/content: "Streng geheim"/.test(fs.readFileSync(path.join(WURZEL, 'assets/css/kartei.css'), 'utf8')), 'Stempel „Streng geheim“');

    // Wünsche des Nutzers vom 22.11.2026 für die UBOAT-Seite
    const uboatHtml = fs.readFileSync(path.join(WURZEL, 'uboat/index.html'), 'utf8');
    const uboatJs = fs.readFileSync(path.join(WURZEL, 'assets/js/uboat.js'), 'utf8');
    pruefe(/id="suche"/.test(uboatHtml), 'UBOAT: dezente Namenssuche im Filterblatt (Nutzer, 24.11.2026; ersetzt „keine Namenssuche“ vom 22.11.)');
    pruefe(!/gedenktafel/i.test(uboatHtml) && !/\.plaques\b/.test(uboatJs), 'UBOAT: keine Gedenktafeln');
    pruefe(uboatHtml.includes('Gefallene Besatzungsmitglieder'), 'UBOAT: Text der Ehrentafel');
    pruefe(uboatHtml.indexOf('id="karriere"') < uboatHtml.indexOf('id="besatzung"'), 'UBOAT: Leistungen (Karriere) vor der Besatzung (Nutzer, 24.11.2026)');
    pruefe(!/stempel-(bord|reserve)/.test(uboatJs), 'UBOAT: keine Stempel für an Bord und in Reserve');
    pruefe(/el\('details', \{ className: 'gruppe /.test(uboatJs) && !/'gruppe[^']*', open/.test(uboatJs), 'UBOAT: Gruppen aufklappbar und beim Laden zu');
    pruefe(/currentPatrol/.test(uboatJs) && /Feindfahrt/.test(uboatJs), 'UBOAT: Feindfahrt beim Boot');

    // Bodycount unten auf der RimWorld-Seite (Nutzer, 17.12.2026)
    const rwHtml = fs.readFileSync(path.join(WURZEL, 'rimworld/index.html'), 'utf8');
    pruefe(rwHtml.indexOf('id="totenkopf"') > rwHtml.indexOf('id="gedenken"'), 'RimWorld: Bodycount unten, nach „Wir gedenken“');
    pruefe(/data-art="mensch"/.test(rwHtml) && /data-art="tier"/.test(rwHtml), 'RimWorld: Bodycount nach Menschen oder Tieren sortierbar');
    pruefe(/>Bodycount</.test(rwHtml), 'RimWorld: Liste heißt „Bodycount“ (Nutzer, 17.12.2026)');
    pruefe(/RimWorld-Preisliste/.test(rwHtml.match(/<nav class="sprung"[\s\S]*?<\/nav>/)[0]), 'RimWorld: Regelwerk in der Sprungleiste');

    const kolHtml = fs.readFileSync(path.join(WURZEL, 'rimworld/kolonie/index.html'), 'utf8');
    pruefe(/id="zur-akten-sprung"/.test(kolHtml.match(/<nav class="sprung[\s\S]*?<\/nav>/)[0]), 'Kolonie: Personalakten in der Sprungleiste (Nutzer, 17.12.2026)');

    pruefe(['wohlstand', 'vorraete', 'tiere', 'zuchtlinien'].every(id => kolHtml.includes('<section id="' + id + '"') && kolHtml.includes('id="sprung-' + id + '"')), 'Kolonie: Vorräte und Tiere mit auf der Statistik-Seite (Nutzer, 22.12.2026)');
    pruefe(rwHtml.indexOf('id="mods"') > rwHtml.indexOf('id="totenkopf"') && !/id="mods"/.test(kolHtml), 'RimWorld: Mods unten auf der Hauptseite, nicht in der Statistik (Nutzer, 22.12.2026)');
    pruefe(!/href="(vorraete|tiere)\//.test(rwHtml), 'RimWorld: Vorräte und Tiere nicht in der Hauptnavigation');
    ['vorraete', 'tiere'].forEach(d => pruefe(fs.readFileSync(path.join(WURZEL, 'rimworld', d, 'index.html'), 'utf8').includes('url=../kolonie/#' + d), 'Alte Adresse ' + d + ' leitet weiter'));

    if (fehler === vorher) ok('Seiten ohne innerHTML, Cookies und fremde Skripte; UBOAT-Aufbau wie gewünscht');
})();

console.log((fehler ? 'FEHLER: ' + fehler : 'Alles in Ordnung') + ' (' + geprueft + ' Prüfungen)');
process.exit(fehler ? 1 : 0);
