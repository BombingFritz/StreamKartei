/*
 * Stream-Kartei – gemeinsame Hilfen für alle Seiten.
 *
 * Läuft im Browser (als window.Kartei) und in Node (require, für die Tests).
 * Kein Build-Schritt, keine Abhängigkeiten.
 *
 * Das Datenformat gehört dem Server (Spec docs/specs/stream-kartei.md im
 * Repository BombingFritz/Twitch-Companion-JS-server). Hier wird es nur
 * gelesen und vorsichtig aufbereitet; unbekannte Felder werden ignoriert.
 */
(function (root, factory) {
    var api = factory();
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    } else {
        root.Kartei = api;
    }
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    /** Unterstützte Version des Datenformats. Höher: Hinweis anzeigen. */
    var SCHEMA_VERSION = 1;

    /** Hier legt der Server die Daten ab (Zweig `data`). */
    var DATEN_BASIS = 'https://raw.githubusercontent.com/BombingFritz/StreamKartei/data/';

    /** Ab diesem Alter des Spielstands: Hinweis „länger nicht gespielt“. */
    var ALT_AB_MS = 7 * 24 * 60 * 60 * 1000;

    var ZEITZONE = 'Europe/Berlin';

    /** Seiten, die es schon gibt (Schlüssel = `game` aus index.json). */
    var SPIELSEITEN = { uboat: 'uboat/', rimworld: 'rimworld/' };

    // ---------------------------------------------------------------- Werte

    function text(wert) {
        if (wert === null || wert === undefined) return null;
        var s = String(wert).trim();
        return s === '' ? null : s;
    }

    function zahl(wert) {
        if (typeof wert === 'number' && isFinite(wert)) return wert;
        if (typeof wert === 'string' && wert.trim() !== '' && isFinite(Number(wert))) return Number(wert);
        return null;
    }

    function textListe(wert) {
        if (!Array.isArray(wert)) return [];
        var liste = [];
        for (var i = 0; i < wert.length; i++) {
            var t = text(wert[i]);
            if (t !== null) liste.push(t);
        }
        return liste;
    }

    /** ISO-Zeitpunkt → Date oder null. */
    function zeitpunkt(wert) {
        var t = text(wert);
        if (t === null) return null;
        var d = new Date(t);
        return isNaN(d.getTime()) ? null : d;
    }

    /** `JJJJ-MM-TT` → {jahr, monat, tag} oder null (ohne Zeitzonen-Verschiebung). */
    function kalenderdatum(wert) {
        var t = text(wert);
        if (t === null) return null;
        var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
        if (!m) return null;
        var jahr = Number(m[1]), monat = Number(m[2]), tag = Number(m[3]);
        if (monat < 1 || monat > 12 || tag < 1 || tag > 31) return null;
        return { jahr: jahr, monat: monat, tag: tag };
    }

    // ------------------------------------------------------------ Anzeige

    var MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli',
        'August', 'September', 'Oktober', 'November', 'Dezember'];

    /** Date → „21. November 2026, 10:35 Uhr“ (deutsche Zeit). */
    function formatZeitpunkt(datum) {
        if (!datum) return 'unbekannt';
        var teile = {};
        new Intl.DateTimeFormat('de-DE', {
            timeZone: ZEITZONE, day: 'numeric', month: 'long', year: 'numeric',
            hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
        }).formatToParts(datum).forEach(function (p) { teile[p.type] = p.value; });
        return teile.day + '. ' + teile.month + ' ' + teile.year + ', ' +
            teile.hour + ':' + teile.minute + ' Uhr';
    }

    /** {jahr, monat, tag} → „3. Mai 1942“. */
    function formatKalenderdatum(d) {
        if (!d) return 'unbekannt';
        return d.tag + '. ' + MONATE[d.monat - 1] + ' ' + d.jahr;
    }

    /** Abstand zu jetzt → „vor 3 Stunden“, „vor 2 Tagen“, „gerade eben“. */
    function formatVorher(datum, jetzt) {
        if (!datum) return '';
        var ms = (jetzt || new Date()).getTime() - datum.getTime();
        if (ms < 0) ms = 0;
        var min = Math.floor(ms / 60000);
        if (min < 1) return 'gerade eben';
        if (min < 60) return 'vor ' + min + (min === 1 ? ' Minute' : ' Minuten');
        var std = Math.floor(min / 60);
        if (std < 24) return 'vor ' + std + (std === 1 ? ' Stunde' : ' Stunden');
        var tage = Math.floor(std / 24);
        if (tage < 60) return 'vor ' + tage + (tage === 1 ? ' Tag' : ' Tagen');
        var monate = Math.floor(tage / 30);
        if (monate < 24) return 'vor ' + monate + ' Monaten';
        return 'vor ' + Math.floor(tage / 365) + ' Jahren';
    }

    function istAlt(datum, jetzt) {
        if (!datum) return true;
        return (jetzt || new Date()).getTime() - datum.getTime() > ALT_AB_MS;
    }

    /** Für die Suche: Kleinbuchstaben, Umlaute aufgelöst, nur a–z und 0–9. */
    function suchform(wert) {
        return String(wert || '').toLowerCase()
            .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
            .normalize('NFD').replace(/[̀-ͯ]/g, '')
            .replace(/[^a-z0-9]/g, '');
    }

    function vergleicheNamen(a, b) {
        return String(a.name || '').localeCompare(String(b.name || ''), 'de', { sensitivity: 'base' });
    }

    /** 1, wenn die Person in Reserve ist, sonst 0 (zum Sortieren). */
    function istReserve(p) {
        return p && p.statusLabel === 'in Reserve' ? 1 : 0;
    }

    // ------------------------------------------------------ Daten aufbereiten

    function schemaInfo(json) {
        var v = zahl(json && json.schemaVersion);
        return { version: v, neuer: v !== null && v > SCHEMA_VERSION };
    }

    /** index.json → {schema, publishedAt, games: [...]}. Wirft bei unbrauchbarer Form. */
    function normalisiereIndex(json) {
        if (!json || typeof json !== 'object' || Array.isArray(json)) {
            throw new Error('index.json ist kein Objekt');
        }
        var spiele = Array.isArray(json.games) ? json.games : [];
        return {
            schema: schemaInfo(json),
            publishedAt: zeitpunkt(json.publishedAt),
            games: spiele.filter(function (g) { return g && typeof g === 'object'; }).map(function (g) {
                var game = text(g.game);
                return {
                    game: game,
                    title: text(g.title) || game || 'Unbekanntes Spiel',
                    path: text(g.path),
                    savedAt: zeitpunkt(g.savedAt),
                    publishedAt: zeitpunkt(g.publishedAt),
                    seite: game && Object.prototype.hasOwnProperty.call(SPIELSEITEN, game) ? SPIELSEITEN[game] : null
                };
            })
        };
    }

    /**
     * Lebenslauf → Absätze. Entfernt `_x000D_` (so kodiert das Spiel teils
     * Wagenrückläufe) und teilt an Leerzeilen bzw. Zeilenumbrüchen.
     */
    function absaetze(wert) {
        var t = text(wert);
        if (t === null) return [];
        return t.replace(/_x000D_/gi, '\n').replace(/\r\n?/g, '\n')
            .split(/\n+/)
            .map(function (s) { return s.replace(/[ \t]+/g, ' ').trim(); })
            .filter(function (s) { return s !== ''; });
    }

    /** Nicht negative ganze Zahl oder null. */
    /** Ganze Zahl, auch negativ (Meinungen von −100 bis 100), sonst null. */
    function meinungOderNull(wert) {
        var n = zahl(wert);
        return n !== null && Math.floor(n) === n ? Math.max(-100, Math.min(100, n)) : null;
    }

    function ganzzahlOderNull(wert) {
        var n = zahl(wert);
        return n !== null && n >= 0 && Math.floor(n) === n ? n : null;
    }

    /**
     * Feindfahrten einer Person (Feld `patrols`, Stufe 1c): „3 Feindfahrten“,
     * „1 Feindfahrt“, „noch keine Feindfahrt“; null ohne Verlauf → nicht anzeigen.
     */
    function feindfahrtenText(n) {
        if (n === null || n === undefined) return null;
        if (n === 0) return 'noch keine Feindfahrt';
        return n === 1 ? '1 Feindfahrt' : n + ' Feindfahrten';
    }

    function leistungen(liste) {
        if (!Array.isArray(liste)) return [];
        var ergebnis = [];
        liste.forEach(function (a) {
            if (!a || typeof a !== 'object') return;
            var t = text(a.text);
            if (t === null) return;
            ergebnis.push({ kind: text(a.kind), text: t });
        });
        return ergebnis;
    }

    function normalisierePerson(p) {
        return {
            patrols: ganzzahlOderNull(p.patrols),
            lebenslauf: absaetze(p.background),
            decorationNames: textListe(p.decorationNames),
            accomplishments: leistungen(p.accomplishments),
            name: text(p.name) || 'Unbekannt',
            typeLabel: text(p.typeLabel),
            classLabel: text(p.classLabel),
            level: zahl(p.level),
            experiencePoints: zahl(p.experiencePoints),
            experiencePointsFromLastPatrol: zahl(p.experiencePointsFromLastPatrol),
            born: kalenderdatum(p.born),
            died: kalenderdatum(p.died),
            decorations: zahl(p.decorations),
            statusLabel: text(p.statusLabel),
            woundLabel: text(p.woundLabel),
            traits: textListe(p.traits),
            skills: textListe(p.skills)
        };
    }

    function personen(liste) {
        if (!Array.isArray(liste)) return [];
        return liste.filter(function (p) { return p && typeof p === 'object'; }).map(normalisierePerson);
    }

    /** uboat/crew.json → aufbereitete Daten. Wirft bei unbrauchbarer Form. */
    function normalisiereUboat(json) {
        if (!json || typeof json !== 'object' || Array.isArray(json)) {
            throw new Error('crew.json ist kein Objekt');
        }
        return {
            schema: schemaInfo(json),
            game: text(json.game),
            savedAt: zeitpunkt(json.savedAt),
            publishedAt: zeitpunkt(json.publishedAt),
            gameVersion: text(json.gameVersion),
            crew: personen(json.crew),
            fallen: personen(json.fallen),
            boat: boot(json.boat),
            career: karriere(json.career),
            plaques: gedenktafeln(json.plaques),
            sinkings: versenkungen(json.sinkings),
            mods: modListe(json.mods),
            // Speicherzeit des Spielstands, aus dem die Mod-Liste stammt (Issue #215 des Servers)
            modsSavedAt: zeitpunkt(json.modsSavedAt),
            // Beschreibungen aus den Spieltexten (Issue #225 des Servers)
            skillDescriptions: beschreibungen(json.skillDescriptions),
            traitDescriptions: beschreibungen(json.traitDescriptions)
        };
    }

    /**
     * `{ "<Bezeichnung>": "<Text>" }` → Nachschlagetabelle ohne Prototyp
     * (Schlüssel kommen aus dem Spiel). Nur Texte; sonst leer.
     */
    function beschreibungen(wert) {
        var tabelle = Object.create(null);
        if (!istObjekt(wert)) return tabelle;
        Object.keys(wert).forEach(function (k) {
            var t = text(wert[k]);
            if (t !== null) tabelle[k] = t;
        });
        return tabelle;
    }

    /*
     * Die Spieltexte der Fähigkeiten sprechen immer vom Offizier („Der
     * Offizier spricht fließend Spanisch.“). Bei Matrosen (im Spiel sieht man
     * ihre Fähigkeiten sonst nicht) steht stattdessen die passende Form von
     * „Matrose“ (Wunsch Nutzer, 22.12.2026). Nur die Einzahl mit Artikel oder
     * Pronomen davor; die Mehrzahl („zu Offizieren im Hauptquartier“) meint
     * andere Personen und bleibt. Kommandant und Offiziere: Text wie im Spiel.
     */
    var ROLLEN_FORMEN = [
        // [Wort davor (Groß- oder Kleinschreibung wird übernommen), Offizier-Form, Matrose-Form]
        ['der', 'Offizier', 'Matrose'], ['dieser', 'Offizier', 'Matrose'], ['ein', 'Offizier', 'Matrose'],
        ['jeder', 'Offizier', 'Matrose'], ['kein', 'Offizier', 'Matrose'],
        ['den', 'Offizier', 'Matrosen'], ['diesen', 'Offizier', 'Matrosen'], ['einen', 'Offizier', 'Matrosen'],
        ['dem', 'Offizier', 'Matrosen'], ['diesem', 'Offizier', 'Matrosen'], ['einem', 'Offizier', 'Matrosen'],
        ['des', 'Offiziers', 'Matrosen'], ['dieses', 'Offiziers', 'Matrosen'], ['eines', 'Offiziers', 'Matrosen']
    ];

    /** Beschreibung passend zur Rolle der Person (typeLabel aus den Daten). */
    function textFuerRolle(beschreibung, rolle) {
        if (typeof beschreibung !== 'string' || rolle !== 'Matrose') return beschreibung;
        var t = beschreibung;
        ROLLEN_FORMEN.forEach(function (f) {
            var muster = new RegExp('(^|[^A-Za-zÄÖÜäöüß])([' + f[0].charAt(0).toUpperCase() + f[0].charAt(0) + ']' + f[0].slice(1) + ')(\\s+)' + f[1] + '(?![A-Za-zÄÖÜäöüß])', 'g');
            t = t.replace(muster, function (m, vor, wort, raum) { return vor + wort + raum + f[2]; });
        });
        return t;
    }

    /**
     * Mod-Liste aus einem älteren Spielstand derselben Kampagne? Dann die
     * Speicherzeit dieses Spielstands, sonst null.
     */
    function modsAusAelteremStand(daten) {
        if (!daten.mods || !daten.modsSavedAt || !daten.savedAt) return null;
        return daten.modsSavedAt.getTime() < daten.savedAt.getTime() ? daten.modsSavedAt : null;
    }

    // ------------------------------------------------------ Aktive Mods

    var MOD_ARTEN = ['game', 'dlc', 'workshop', 'other'];

    /**
     * `mods` → Liste oder null (Feld fehlt, null oder keine Liste: der Server
     * konnte die Liste nicht sicher lesen). Reihenfolge wie geliefert.
     */
    function modListe(liste) {
        if (!Array.isArray(liste)) return null;
        return liste.filter(istObjekt).map(function (m) {
            var id = text(m.id);
            if (id === null) return null;
            var art = text(m.kind);
            var workshopId = text(m.workshopId);
            return {
                id: id,
                name: text(m.name) || id,
                kind: art && MOD_ARTEN.indexOf(art) >= 0 ? art : 'other',
                workshopId: workshopId && /^\d+$/.test(workshopId) ? workshopId : null
            };
        }).filter(function (m) { return m !== null; });
    }

    /** DLC-ID hübscher: „uboat.dlc.type-ix“ → „Typ IX“. */
    function dlcName(id) {
        var rest = String(id).replace(/^uboat\.dlc\./, '');
        return rest.split(/[-_.\s]+/).filter(Boolean).map(function (wort) {
            if (/^type$/i.test(wort)) return 'Typ';
            if (/^[ivxlc]+$/i.test(wort) || /\d/.test(wort)) return wort.toUpperCase();
            return wort.charAt(0).toUpperCase() + wort.slice(1);
        }).join(' ') || String(id);
    }

    /**
     * Steam-Workshop-Nummern der RimWorld-Mods nach Namen (Nutzer, 22.12.2026). Die Mod schickt nur Namen;
     * eingetragen ist nur, was im Workshop unter genau diesem Namen gefunden wurde. Neue Mods hier ergänzen,
     * unbekannte bleiben ohne Link.
     */
    var RIMWORLD_WORKSHOP = {
        'harmony': '2009463077',
        '[cap] rimworld interactive chat service': '3603078790',
        'i will be back': '3400259397',
        'pick up and haul': '1279012058',
        'treat dying first': '3636672522'
    };

    /** Link zur Steam-Seite einer RimWorld-Mod oder null. */
    function rimworldModLink(name) {
        var schluessel = String(name || '').trim().toLowerCase();
        return RIMWORLD_WORKSHOP.hasOwnProperty(schluessel) ? steamLink(RIMWORLD_WORKSHOP[schluessel]) : null;
    }

    function steamLink(workshopId) {
        return workshopId ? 'https://steamcommunity.com/sharedfiles/filedetails/?id=' + encodeURIComponent(workshopId) : null;
    }

    /**
     * Mods für die Anzeige gruppieren: DLC, Workshop, Sonstige. Das Spiel selbst
     * (`game`) entfällt. Innerhalb der Gruppe Reihenfolge wie im Spielstand.
     */
    function gruppiereMods(mods) {
        var gruppen = [
            { schluessel: 'dlc', titel: 'Erweiterungen (DLC)', mods: [] },
            { schluessel: 'workshop', titel: 'Steam Workshop', mods: [] },
            { schluessel: 'other', titel: 'Sonstige', mods: [] }
        ];
        (mods || []).forEach(function (m) {
            if (m.kind === 'game') return;
            var name = m.kind === 'dlc' ? dlcName(m.id) : m.name;
            for (var i = 0; i < gruppen.length; i++) {
                if (gruppen[i].schluessel === m.kind) { gruppen[i].mods.push({ name: name, link: steamLink(m.workshopId), id: m.id }); return; }
            }
        });
        return gruppen.filter(function (g) { return g.mods.length > 0; });
    }

    // ------------------------------------------------------ RimWorld (Stufe 2)
    // Format: Server-Spec stream-kartei.md, „Stufe 2: RimWorld“; Feldbeschreibungen
    // in der Mod (BombingFritz/TwitchCompanion_RimWorld, docs/specs/kartei.md).

    /**
     * Formatierungen aus RimWorld-Texten entfernen, z. B. „<color=#D09B61FF>Name</color>“
     * im Lebenslauf (Nutzer, 7.12.2026). Nur die bekannten Auszeichnungen des
     * Spiels, nichts anderes; eingesetzt wird ohnehin nur als Text.
     */
    function ohneSpielTags(wert) {
        if (wert === null || wert === undefined) return wert;
        return String(wert).replace(/<\/?(?:color|b|i|u|s|size|material|quad|sup|sub|mark|noparse|nobr|align|font|link)(?:=[^>]*)?>/gi, '');
    }

    function rwText(wert) {
        return text(ohneSpielTags(wert));
    }

    function rwTextListe(wert) {
        return Array.isArray(wert) ? wert.map(rwText).filter(function (t) { return t !== null; }) : [];
    }

    /**
     * Körperteile des Menschen in RimWorld (deutsche Namen ohne Seite) mit
     * ihrem übergeordneten Teil. Nur die Glieder, an denen Teile abgetrennt
     * werden können; Finger und Zehen erkennt teilVorfahren am Wortende.
     */
    var KOERPER_ELTERN = {
        'schlüsselbein': 'schulter', 'arm': 'schulter',
        'oberarmknochen': 'arm', 'speiche': 'arm', 'elle': 'arm', 'hand': 'arm',
        'oberschenkel': 'bein', 'oberschenkelknochen': 'bein', 'schienbein': 'bein', 'fuß': 'bein'
    };

    /** „Rechter kleiner Finger“ → { seite: 'r', teil: 'kleiner finger' }. */
    function koerperteil(name) {
        var t = String(name || '').trim().toLowerCase();
        var m = /^(linke[rsn]?|rechte[rsn]?)\s+(.*)$/.exec(t);
        return { seite: m ? m[1].charAt(0) : '', teil: m ? m[2] : t };
    }

    /** Übergeordnete Teile eines Körperteils (ohne Seite), vom nächsten zum entferntesten. */
    function teilVorfahren(teil) {
        var liste = [];
        var aktuell = teil;
        if (/(finger|daumen)$/.test(aktuell)) {
            aktuell = 'hand';
            liste.push(aktuell);
        } else if (/zehe?$/.test(aktuell)) {
            aktuell = 'fuß';
            liste.push(aktuell);
        }
        while (KOERPER_ELTERN[aktuell]) { aktuell = KOERPER_ELTERN[aktuell]; liste.push(aktuell); }
        return liste;
    }

    /** Befund, der einen Körperteil fehlen lässt (abgetrennt, entfernt …). */
    function istFehlend(label) {
        return /^(abgeschnitten|abgeschlagen|abgebissen|abgerissen|abgetrennt|weggeschossen|weggesprengt|zerfetzt|fehlt|fehlend|entfernt|chirurgisch entfernt|amputiert)\b/i.test(String(label || ''));
    }

    /**
     * Gesundheit wie im Spiel zusammenfassen (Nutzer, 7.12.2026): Fehlt ein
     * Körperteil, entfallen alle Befunde an Teilen, die dazu gehören
     * („Abgeschnitten (Rechter Arm)“ statt zusätzlich Hand, Finger, Knochen).
     * Gleiche Befunde am gleichen Teil werden zu „… ×2“ zusammengefasst.
     */
    function fasseGesundheitZusammen(health) {
        var fehlend = (health || []).filter(function (h) { return h.part && istFehlend(h.label); }).map(function (h) { return koerperteil(h.part); });
        function gehoertZuFehlendem(h) {
            if (!h.part) return false;
            var k = koerperteil(h.part);
            var vorfahren = teilVorfahren(k.teil);
            return fehlend.some(function (f) {
                return f.seite === k.seite && vorfahren.indexOf(f.teil) !== -1;
            });
        }
        var ergebnis = [];
        var schon = {};
        (health || []).forEach(function (h) {
            if (gehoertZuFehlendem(h)) return;
            var schluessel = h.label + '\u0000' + (h.part || '');
            if (schon[schluessel]) { schon[schluessel].anzahl++; return; }
            var eintrag = { label: h.label, part: h.part, anzahl: 1 };
            schon[schluessel] = eintrag;
            ergebnis.push(eintrag);
        });
        return ergebnis;
    }

    function lebenslaufAbschnitt(a) {
        if (!istObjekt(a)) return null;
        var titel = rwText(a.title);
        var beschreibung = absaetze(ohneSpielTags(a.description));
        if (titel === null && !beschreibung.length) return null;
        return { title: titel, description: beschreibung };
    }

    function rimworldPerson(p) {
        var skills = Array.isArray(p.skills) ? p.skills.filter(istObjekt).map(function (s) {
            var name = rwText(s.name);
            if (name === null) return null;
            return { name: name, level: zahl(s.level), passion: rwText(s.passion), disabled: s.disabled === true };
        }).filter(function (s) { return s !== null; }) : [];
        var health = Array.isArray(p.health) ? p.health.filter(istObjekt).map(function (h) {
            return { label: rwText(h.label), part: rwText(h.part) };
        }).filter(function (h) { return h.label !== null; }) : [];
        // Beziehungen verweisen mit otherId auf die Kennung einer anderen Figur (Mod #57); ältere Stände nennen den Namen (other).
        var relations = Array.isArray(p.relations) ? p.relations.filter(istObjekt).map(function (r) {
            return { label: rwText(r.label), otherId: rwText(r.otherId), other: rwText(r.other) };
        }).filter(function (r) { return r.label !== null && (r.otherId !== null || r.other !== null); }) : [];
        // Soziales Geflecht (Mod-Spec kartei.md, „Soziales Geflecht“): nur über Kennungen.
        var social = Array.isArray(p.social) ? p.social.filter(istObjekt).map(function (x) {
            var rel = Array.isArray(x.relations) ? x.relations.filter(istObjekt).map(function (r) {
                return { def: rwText(r.def), label: rwText(r.label) };
            }).filter(function (r) { return r.def !== null || r.label !== null; }) : [];
            return { otherId: rwText(x.otherId), opinion: meinungOderNull(x.opinion), relations: rel };
        }).filter(function (x) { return x.otherId !== null; }) : null;
        var familyOutside = Array.isArray(p.familyOutside) ? p.familyOutside.filter(istObjekt).map(function (f) {
            return { ref: rwText(f.ref), name: rwText(f.name), def: rwText(f.def), label: rwText(f.label), dead: f.dead === true };
        }).filter(function (f) { return f.ref !== null && f.label !== null; }) : [];
        return {
            id: rwText(p.id),
            social: social || [],
            hatGeflecht: social !== null,
            familyOutside: familyOutside,
            name: rwText(p.name) || 'Unbekannt',
            nameFirst: rwText(p.nameFirst),
            nameNick: rwText(p.nameNick),
            nameLast: rwText(p.nameLast),
            title: rwText(p.title),
            genderLabel: rwText(p.genderLabel),
            ageBiological: ganzzahlOderNull(p.ageBiological),
            ageChronological: ganzzahlOderNull(p.ageChronological),
            xenotype: rwText(p.xenotype),
            statusLabel: rwText(p.statusLabel),
            mood: zahl(p.mood),
            childhood: lebenslaufAbschnitt(p.childhood),
            adulthood: lebenslaufAbschnitt(p.adulthood),
            traits: rwTextListe(p.traits),
            skills: skills,
            health: health,
            weapon: rwText(p.weapon),
            apparel: rwTextListe(p.apparel),
            relations: relations,
            killsHumanlike: ganzzahlOderNull(p.killsHumanlike),
            killsAnimals: ganzzahlOderNull(p.killsAnimals),
            daysAsColonist: zahl(p.daysAsColonist),
            viewerLinked: p.viewerLinked === true,
            diedLabel: rwText(p.diedLabel)
        };
    }

    function rimworldPersonen(liste) {
        if (!Array.isArray(liste)) return [];
        return liste.filter(istObjekt).map(rimworldPerson);
    }

    /** rimworld/pawns.json → aufbereitet. Wirft bei unbrauchbarer Form. */
    function normalisiereRimworld(json) {
        if (!istObjekt(json)) throw new Error('pawns.json ist kein Objekt');
        return {
            schema: schemaInfo(json),
            game: text(json.game),
            gameVersion: text(json.gameVersion),
            generatedAt: zeitpunkt(json.generatedAt),
            publishedAt: zeitpunkt(json.publishedAt),
            colonists: rimworldPersonen(json.colonists),
            deceased: rimworldPersonen(json.deceased),
            wiki: wikiWoerterbuch(json.wiki),
            socialThresholds: {
                friend: istObjekt(json.socialThresholds) && meinungOderNull(json.socialThresholds.friend) !== null ? meinungOderNull(json.socialThresholds.friend) : 20,
                rival: istObjekt(json.socialThresholds) && meinungOderNull(json.socialThresholds.rival) !== null ? meinungOderNull(json.socialThresholds.rival) : -20
            }
        };
    }

    // ------------------------------------------------------ Soziales Geflecht

    var PAAR_ARTEN = { Spouse: 'verheiratet', Fiance: 'verlobt', Lover: 'ein Paar', ExSpouse: 'geschieden', ExLover: 'getrennt' };
    var PAAR_REIHENFOLGE = ['Spouse', 'Fiance', 'Lover', 'ExSpouse', 'ExLover'];
    /** Generation der anderen Person relativ zu mir (negativ = älter). Blutsverwandtschaft des Spiels. */
    var GENERATION = {
        Parent: -1, ParentBirth: -1, Child: 1, Sibling: 0, HalfSibling: 0, Grandparent: -2, Grandchild: 2,
        GreatGrandparent: -3, GreatGrandchild: 3, UncleOrAunt: -1, NephewOrNiece: 1, GranduncleOrGrandaunt: -2,
        Cousin: 0, Kin: 0
    };
    var EHEMALS = { ExSpouse: true, ExLover: true };
    var FAMILIE_EHE = { Spouse: 0, Fiance: 0 };

    /**
     * Wertet das Geflecht aus (Seite rimworld/geflecht/). Erwartet aufbereitete Daten nach
     * nummeriereNamen. Verbindungen zu Kennungen, die nicht im Stand stehen, entfallen (Mod #57).
     * Ergebnis: { vorhanden, personen, paare, familien, beziehungen, grenzen }.
     */
    function rimworldGeflecht(daten) {
        var grenzen = daten.socialThresholds || { friend: 20, rival: -20 };
        var personen = {};
        var reihenfolge = [];
        var vorhanden = false;
        [[daten.colonists, false], [daten.deceased, true]].forEach(function (g) {
            (g[0] || []).forEach(function (p) {
                if (p.hatGeflecht) vorhanden = true;
                if (p.id === null || p.id === undefined || personen[p.id]) return;
                personen[p.id] = { id: p.id, name: p.anzeigeName || p.name, tot: g[1], person: p, innen: true };
                reihenfolge.push(p.id);
            });
        });
        var rang = function (id) { return reihenfolge.indexOf(id); };

        // Paare: je Paar und Art einmal
        var paare = [];
        var gesehen = {};
        reihenfolge.forEach(function (id) {
            personen[id].person.social.forEach(function (x) {
                if (!personen[x.otherId] || x.otherId === id) return;
                x.relations.forEach(function (r) {
                    if (!PAAR_ARTEN[r.def]) return;
                    var ab = [id, x.otherId].sort(function (a, b) { return rang(a) - rang(b); });
                    var schluessel = ab.join('|') + '|' + r.def;
                    if (gesehen[schluessel]) return;
                    gesehen[schluessel] = true;
                    paare.push({ a: personen[ab[0]], b: personen[ab[1]], def: r.def, art: PAAR_ARTEN[r.def] });
                });
            });
        });
        paare.sort(function (x, y) {
            return PAAR_REIHENFOLGE.indexOf(x.def) - PAAR_REIHENFOLGE.indexOf(y.def) || rang(x.a.id) - rang(y.a.id);
        });

        // Familien: Blutsverwandte und Ehen, auch mit Verwandten außerhalb der Kolonie
        var knoten = {};
        var kanten = [];
        var blut = {};
        function knotenFuer(id) {
            if (!knoten[id]) {
                var p = personen[id];
                knoten[id] = p ? { id: id, name: p.name, tot: p.tot, innen: true, beschriftung: [] } : null;
            }
            return knoten[id];
        }
        reihenfolge.forEach(function (id) {
            var ich = personen[id];
            ich.person.social.forEach(function (x) {
                if (!personen[x.otherId] || x.otherId === id) return;
                x.relations.forEach(function (r) {
                    var gen = GENERATION.hasOwnProperty(r.def) ? GENERATION[r.def] : (FAMILIE_EHE.hasOwnProperty(r.def) ? 0 : null);
                    if (gen === null) return;
                    knotenFuer(id); var anderer = knotenFuer(x.otherId);
                    kanten.push({ von: id, zu: x.otherId, gen: gen });
                    if (GENERATION.hasOwnProperty(r.def)) { blut[id] = true; blut[x.otherId] = true; }
                    if (r.label) anderer.beschriftung.push(r.label + ' von ' + ich.name);
                });
            });
            ich.person.familyOutside.forEach(function (f) {
                var gen = GENERATION.hasOwnProperty(f.def) ? GENERATION[f.def] : 0;
                var k = 'aussen:' + f.ref;
                if (!knoten[k]) knoten[k] = { id: k, name: f.name || 'Name unbekannt', tot: f.dead, innen: false, beschriftung: [] };
                knotenFuer(id);
                kanten.push({ von: id, zu: k, gen: gen });
                blut[id] = true; blut[k] = true;
                knoten[k].beschriftung.push(f.label + ' von ' + ich.name);
            });
        });
        var nachbarn = {};
        kanten.forEach(function (e) {
            (nachbarn[e.von] = nachbarn[e.von] || []).push({ id: e.zu, gen: e.gen });
            (nachbarn[e.zu] = nachbarn[e.zu] || []).push({ id: e.von, gen: -e.gen });
        });
        var familien = [];
        var besucht = {};
        Object.keys(knoten).sort(function (a, b) {
            var ra = rang(a), rb = rang(b);
            return (ra < 0 ? 1e6 : ra) - (rb < 0 ? 1e6 : rb);
        }).forEach(function (start) {
            if (besucht[start] || !knoten[start]) return;
            var gen = {}; gen[start] = 0; besucht[start] = true;
            var warte = [start], mitglieder = [];
            while (warte.length) {
                var id = warte.shift();
                mitglieder.push(id);
                (nachbarn[id] || []).forEach(function (n) {
                    if (besucht[n.id] || !knoten[n.id]) return;
                    besucht[n.id] = true; gen[n.id] = gen[id] + n.gen; warte.push(n.id);
                });
            }
            if (mitglieder.length < 2 || !mitglieder.some(function (m) { return blut[m]; })) return;
            var kleinste = Math.min.apply(null, mitglieder.map(function (m) { return gen[m]; }));
            var stufen = [];
            mitglieder.forEach(function (m) {
                var g = gen[m] - kleinste;
                (stufen[g] = stufen[g] || []).push(knoten[m]);
            });
            stufen = stufen.filter(function (st) { return st && st.length; }).map(function (st) {
                return st.sort(function (a, b) {
                    return (a.innen === b.innen ? 0 : a.innen ? -1 : 1) || (rang(a.id) - rang(b.id)) || String(a.name).localeCompare(String(b.name), 'de');
                });
            });
            familien.push({ stufen: stufen, groesse: mitglieder.length });
        });
        familien.forEach(function (f) {
            f.stufen.forEach(function (st) { st.forEach(function (k) {
                var doppelt = {};
                k.beschriftung = k.beschriftung.filter(function (b) { if (doppelt[b]) return false; doppelt[b] = true; return true; });
            }); });
        });

        // Freunde und Rivalen: nur Lebende, Meinung in beide Richtungen
        var meinung = {};
        reihenfolge.forEach(function (id) {
            if (personen[id].tot) return;
            personen[id].person.social.forEach(function (x) {
                if (x.opinion !== null && personen[x.otherId] && !personen[x.otherId].tot) meinung[id + '>' + x.otherId] = x.opinion;
            });
        });
        var beziehungen = [];
        var lebende = reihenfolge.filter(function (id) { return !personen[id].tot; });
        lebende.forEach(function (a, i) {
            lebende.slice(i + 1).forEach(function (b) {
                var ab = meinung.hasOwnProperty(a + '>' + b) ? meinung[a + '>' + b] : null;
                var ba = meinung.hasOwnProperty(b + '>' + a) ? meinung[b + '>' + a] : null;
                var stufe = function (w) { return w === null ? 0 : w >= grenzen.friend ? 1 : w <= grenzen.rival ? -1 : 0; };
                var sa = stufe(ab), sb = stufe(ba);
                if (!sa && !sb) return;
                var art = sa === 1 && sb === 1 ? 'freunde' : sa === -1 && sb === -1 ? 'rivalen'
                    : (sa === 1 && sb === -1) || (sa === -1 && sb === 1) ? 'gemischt' : (sa || sb) === 1 ? 'einseitig-freund' : 'einseitig-rivale';
                beziehungen.push({ a: personen[a], b: personen[b], ab: ab, ba: ba, art: art });
            });
        });
        var ordnung = ['freunde', 'einseitig-freund', 'gemischt', 'einseitig-rivale', 'rivalen'];
        beziehungen.sort(function (x, y) { return ordnung.indexOf(x.art) - ordnung.indexOf(y.art); });

        return { vorhanden: vorhanden, personen: reihenfolge.map(function (id) { return personen[id]; }), paare: paare, familien: familien, beziehungen: beziehungen, grenzen: grenzen };
    }

    /** Mittel beider Meinungen, −100 bis +100. Ohne Meinung (neutral) zählt 0. */
    function mittlereMeinung(b) { return ((b.ab || 0) + (b.ba || 0)) / 2; }

    /** Ab diesem Mittel beider Meinungen gilt eine Feindschaft als schlimm (Totenkopf im Organigramm). */
    var SCHLIMME_FEINDSCHAFT = -30;

    /**
     * Organigramm der Kolonie (Nutzer, 22.12.2026): alle Lebenden im Kreis, dazu die Linien.
     * Erwartet das Ergebnis von rimworldGeflecht. Freunde und Paare stehen möglichst nebeneinander,
     * Rivalen möglichst gegenüber; gleiche Daten ergeben immer die gleiche Anordnung.
     * Ergebnis: { personen, linien: [{ a, b, art, ab, ba, staerke, paar, totenkopf }] }.
     */
    function rimworldOrganigramm(g) {
        var linien = [];
        var nachPaar = {};
        function linie(a, b) {
            var schluessel = [a.id, b.id].sort().join('|');
            if (!nachPaar[schluessel]) {
                nachPaar[schluessel] = { a: a, b: b, art: 'neutral', ab: null, ba: null, staerke: 0, paar: null, totenkopf: false };
                linien.push(nachPaar[schluessel]);
            }
            return nachPaar[schluessel];
        }
        g.beziehungen.forEach(function (b) {
            var l = linie(b.a, b.b);
            l.art = b.art; l.ab = b.ab; l.ba = b.ba;
            l.staerke = b.art === 'gemischt' ? (Math.abs(b.ab) + Math.abs(b.ba)) / 2 : Math.abs(mittlereMeinung(b));
            l.totenkopf = b.art === 'rivalen' && mittlereMeinung(b) <= SCHLIMME_FEINDSCHAFT;
        });
        // Paare sind nach Art sortiert (Ehe zuerst); frühere Paare bekommen kein Zeichen.
        g.paare.forEach(function (p) {
            if (p.a.tot || p.b.tot || EHEMALS[p.def]) return;
            var l = linie(p.a, p.b);
            if (!l.paar) l.paar = p.def;
        });

        var kreis = g.personen.filter(function (p) { return !p.tot; });
        var n = kreis.length;
        var platz = {};
        kreis.forEach(function (p, i) { platz[p.id] = i; });
        var gewicht = linien.map(function (l) {
            var w = /rivale/.test(l.art) ? -l.staerke : l.art === 'gemischt' ? 0 : l.staerke;
            return { a: l.a.id, b: l.b.id, w: w + (l.paar ? 200 : 0) };
        });
        function kosten() {
            return gewicht.reduce(function (s, k) { return s + k.w * Math.sin(Math.PI * Math.abs(platz[k.a] - platz[k.b]) / n); }, 0);
        }
        function tausche(i, j) {
            var p = kreis[i]; kreis[i] = kreis[j]; kreis[j] = p;
            platz[kreis[i].id] = i; platz[kreis[j].id] = j;
        }
        var beste = kosten();
        for (var runde = 0, besser = true; besser && runde < 20; runde++) {
            besser = false;
            for (var i = 0; i < n; i++) {
                for (var j = i + 1; j < n; j++) {
                    tausche(i, j);
                    var neu = kosten();
                    if (neu < beste - 1e-6) { beste = neu; besser = true; } else tausche(i, j);
                }
            }
        }
        return { personen: kreis, linien: linien };
    }

    /**
     * Beziehungen einer Figur für die Personalakte, gegliedert (Nutzer, 22.12.2026).
     * Ergebnis: Liste { art, titel, eintraege: [{ label, name, tot, aussen, von, zu }] } ohne leere Gruppen.
     * von = Meinung dieser Figur über die andere, zu = umgekehrt (null = neutral);
     * beide fehlen (undefined), wenn es keine Meinung geben kann (Verstorbene, außerhalb der Kolonie).
     */
    function rimworldBande(g, id) {
        var ich = g.personen.filter(function (p) { return p.id === id; })[0];
        if (!ich) return [];
        var nachId = {};
        g.personen.forEach(function (p) { nachId[p.id] = p; });
        var gruppen = { partner: [], familie: [], freunde: [], gemischt: [], feinde: [] };
        var schonPartner = {};
        function sicht(eintrag, anderer) {
            if (ich.tot || anderer.tot) return eintrag;
            eintrag.von = null; eintrag.zu = null;
            ich.person.social.forEach(function (x) { if (x.otherId === anderer.id) eintrag.von = x.opinion; });
            anderer.person.social.forEach(function (x) { if (x.otherId === id) eintrag.zu = x.opinion; });
            return eintrag;
        }
        ich.person.social.forEach(function (x) {
            var anderer = nachId[x.otherId];
            if (!anderer || x.otherId === id) return;
            x.relations.forEach(function (r) {
                var paar = PAAR_ARTEN.hasOwnProperty(r.def);
                var eintrag = sicht({ label: r.label || PAAR_ARTEN[r.def] || 'verwandt', name: anderer.name, tot: anderer.tot, aussen: false }, anderer);
                gruppen[paar ? 'partner' : 'familie'].push(eintrag);
                if (paar && !EHEMALS[r.def]) schonPartner[anderer.id] = true;
            });
        });
        ich.person.familyOutside.forEach(function (f) {
            gruppen[PAAR_ARTEN.hasOwnProperty(f.def) ? 'partner' : 'familie']
                .push({ label: f.label, name: f.name || 'Name unbekannt', tot: f.dead, aussen: true });
        });
        g.beziehungen.filter(function (b) { return b.a.id === id || b.b.id === id; })
            .sort(function (x, y) { return Math.abs(mittlereMeinung(y)) - Math.abs(mittlereMeinung(x)); })
            .forEach(function (b) {
                var anderer = b.a.id === id ? b.b : b.a;
                var ziel = b.art === 'gemischt' ? 'gemischt' : /freund/.test(b.art) ? 'freunde' : 'feinde';
                // Der Partner steht schon oben, mit Meinung; nur Ärger wird zusätzlich genannt.
                if (ziel === 'freunde' && schonPartner[anderer.id]) return;
                gruppen[ziel].push(sicht({ label: null, name: anderer.name, tot: false, aussen: false }, anderer));
            });
        return [['partner', 'Partnerschaft'], ['familie', 'Familie'], ['freunde', 'Freunde'], ['gemischt', 'Zwiespältig'], ['feinde', 'Feinde und Rivalen']]
            .filter(function (t) { return gruppen[t[0]].length; })
            .map(function (t) { return { art: t[0], titel: t[1], eintraege: gruppen[t[0]] }; });
    }

    /** rimworld/colony.json → aufbereitet. Wirft bei unbrauchbarer Form. */
    function normalisiereKolonie(json) {
        if (!istObjekt(json)) throw new Error('colony.json ist kein Objekt');
        var w = istObjekt(json.wealth) ? json.wealth : null;
        var karma = istObjekt(json.colonyKarma) ? { value: zahl(json.colonyKarma.value), label: text(json.colonyKarma.label) } : null;
        return {
            schema: schemaInfo(json),
            game: text(json.game),
            gameVersion: text(json.gameVersion),
            generatedAt: zeitpunkt(json.generatedAt),
            publishedAt: zeitpunkt(json.publishedAt),
            colonyName: text(json.colonyName),
            factionName: text(json.factionName),
            dateLabel: text(json.dateLabel),
            daysPassed: zahl(json.daysPassed),
            storyteller: text(json.storyteller),
            difficulty: text(json.difficulty),
            biome: text(json.biome),
            wealth: w ? { total: zahl(w.total), items: zahl(w.items), buildings: zahl(w.buildings), pawns: zahl(w.pawns) } : null,
            colonists: ganzzahlOderNull(json.colonists),
            prisoners: ganzzahlOderNull(json.prisoners),
            animals: ganzzahlOderNull(json.animals),
            deceased: ganzzahlOderNull(json.deceased),
            averageMood: zahl(json.averageMood),
            colonyKarma: karma && (karma.value !== null || karma.label) ? karma : null,
            mods: textListe(json.mods),
            supplies: vorraete(json.supplies),
            wiki: wikiWoerterbuch(json.wiki),
            colonyAnimals: Array.isArray(json.colonyAnimals) ? json.colonyAnimals.filter(istObjekt).map(tier).filter(function (t) { return t.id !== null; }) : null,
            colonyAnimalsDeceased: Array.isArray(json.colonyAnimalsDeceased) ? json.colonyAnimalsDeceased.filter(istObjekt).map(function (t) {
                return { id: rwText(t.id), name: rwText(t.name), species: rwText(t.species) };
            }).filter(function (t) { return t.id !== null; }) : [],
            colonyAnimalsTruncated: json.colonyAnimalsTruncated === true
        };
    }

    /** Ein Tier aus colonyAnimals (Mod-Spec kartei.md, „Tiere“). */
    function tier(t) {
        return {
            id: rwText(t.id),
            name: rwText(t.name),
            species: rwText(t.species) || 'Unbekannte Art',
            genderLabel: rwText(t.genderLabel),
            ageBiological: ganzzahlOderNull(t.ageBiological),
            lifeStage: rwText(t.lifeStage),
            trainings: rwTextListe(t.trainings),
            bondedWithId: rwText(t.bondedWithId),
            motherId: rwText(t.motherId),
            fatherId: rwText(t.fatherId),
            health: Array.isArray(t.health) ? t.health.filter(istObjekt).map(function (h) {
                return { label: rwText(h.label), part: rwText(h.part) };
            }).filter(function (h) { return h.label !== null; }) : []
        };
    }

    /**
     * Stammbäume der Tiere: Gruppen, die über Mutter oder Vater verbunden sind, nach Generationen
     * (älteste oben). Eltern, die in keiner Liste stehen, erscheinen als „nicht mehr in der Kolonie“.
     */
    function tierStammbaeume(tiere, verstorbene) {
        var knoten = {};
        var reihenfolge = [];
        (tiere || []).forEach(function (t) { if (!knoten[t.id]) { knoten[t.id] = { id: t.id, name: t.name, species: t.species, tot: false, fehlt: false }; reihenfolge.push(t.id); } });
        (verstorbene || []).forEach(function (t) { if (!knoten[t.id]) { knoten[t.id] = { id: t.id, name: t.name, species: t.species, tot: true, fehlt: false }; reihenfolge.push(t.id); } });
        var nachbarn = {};
        function kante(kind, eltern, rolle) {
            if (!eltern || eltern === kind) return;
            if (!knoten[eltern]) { knoten[eltern] = { id: eltern, name: null, species: knoten[kind].species, tot: false, fehlt: true }; reihenfolge.push(eltern); }
            knoten[eltern].rollen = knoten[eltern].rollen || [];
            var kindName = knoten[kind].name || ('Jungtier (' + knoten[kind].species + ')');
            knoten[eltern].rollen.push(rolle + ' von ' + kindName);
            (nachbarn[kind] = nachbarn[kind] || []).push({ id: eltern, gen: -1 });
            (nachbarn[eltern] = nachbarn[eltern] || []).push({ id: kind, gen: 1 });
        }
        (tiere || []).forEach(function (t) {
            kante(t.id, t.motherId, 'Mutter');
            kante(t.id, t.fatherId, 'Vater');
        });
        var familien = [];
        var besucht = {};
        reihenfolge.forEach(function (start) {
            if (besucht[start] || !nachbarn[start]) return;
            var gen = {}; gen[start] = 0; besucht[start] = true;
            var warte = [start], mitglieder = [];
            while (warte.length) {
                var id = warte.shift();
                mitglieder.push(id);
                (nachbarn[id] || []).forEach(function (n) {
                    if (besucht[n.id]) return;
                    besucht[n.id] = true; gen[n.id] = gen[id] + n.gen; warte.push(n.id);
                });
            }
            var kleinste = Math.min.apply(null, mitglieder.map(function (m) { return gen[m]; }));
            var stufen = [];
            mitglieder.forEach(function (m) { var g = gen[m] - kleinste; (stufen[g] = stufen[g] || []).push(knoten[m]); });
            stufen = stufen.filter(function (st) { return st && st.length; }).map(function (st) {
                return st.sort(function (a, b) { return reihenfolge.indexOf(a.id) - reihenfolge.indexOf(b.id); });
            });
            familien.push({ species: knoten[start].species, stufen: stufen, groesse: mitglieder.length });
        });
        return familien;
    }

    /** Tiere je Art: benannte einzeln, unbenannte gezählt. Reihenfolge wie geliefert. */
    function tiereNachArt(tiere) {
        var arten = [];
        var index = {};
        (tiere || []).forEach(function (t) {
            if (!index.hasOwnProperty(t.species)) { index[t.species] = arten.length; arten.push({ species: t.species, benannt: [], unbenannt: [] }); }
            arten[index[t.species]][t.name ? 'benannt' : 'unbenannt'].push(t);
        });
        return arten;
    }

    // ------------------------------------------------------ Wiki-Links

    /** wiki aus pawns.json/colony.json: angezeigter Begriff → englischer Name (Mod-Spec kartei.md, „Wiki-Links“). */
    function wikiWoerterbuch(j) {
        var ergebnis = Object.create(null);
        if (!istObjekt(j)) return ergebnis;
        Object.keys(j).slice(0, 3000).forEach(function (k) {
            var deutsch = rwText(k), englisch = typeof j[k] === 'string' ? rwText(j[k]) : null;
            if (deutsch !== null && englisch !== null && englisch.length <= 80) ergebnis[deutsch] = englisch;
        });
        return ergebnis;
    }

    /** Link ins englische RimWorld-Wiki: Suche mit Direktsprung, wenn es eine Seite mit genau dem Namen gibt. */
    function wikiLink(begriff, wiki) {
        if (!wiki || begriff === null || begriff === undefined) return null;
        var englisch = wiki[begriff];
        if (!englisch) return null;
        return 'https://rimworldwiki.com/index.php?title=Special:Search&go=Go&search=' + encodeURIComponent(englisch);
    }

    /** Begriff als Wiki-Link (neuer Tab, ohne Referrer) oder als Text, wenn kein englischer Name bekannt ist. */
    function begriff(text, wiki) {
        var url = wikiLink(text, wiki);
        if (!url) return document.createTextNode(text);
        var a = el('a', { className: 'wiki', href: url, title: 'Im RimWorld-Wiki nachschlagen (englisch)', text: text });
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        return a;
    }

    /** Liste von Begriffen, getrennt (Vorgabe „, “), jeder für sich verlinkt. */
    function begriffe(texte, wiki, trenner) {
        var span = el('span');
        (texte || []).forEach(function (t, i) {
            if (i) span.appendChild(document.createTextNode(trenner === undefined ? ', ' : trenner));
            span.appendChild(begriff(t, wiki));
        });
        return span;
    }

    var VORRAT_SORTEN = ['food', 'meals', 'medicine', 'drugs', 'weapons', 'apparel', 'resources', 'silver'];
    var VORRAT_NAMEN = { food: 'Nahrung', meals: 'Mahlzeiten', medicine: 'Medizin', drugs: 'Drogen', weapons: 'Waffen', apparel: 'Kleidung', resources: 'Rohstoffe', silver: 'Silber' };

    /**
     * Einzelposten einer Sorte (`items`, freiwillig; Vorschlag vom 22.12.2026, die Mod schickt sie noch nicht):
     * { label, count, value, nutrition }, nutrition = Nährwert des ganzen Postens für Menschen.
     */
    function vorratPosten(liste) {
        if (!Array.isArray(liste)) return [];
        return liste.filter(istObjekt).map(function (p) {
            var name = rwText(p.label), anzahl = ganzzahlOderNull(p.count), wert = zahl(p.value), naehr = zahl(p.nutrition);
            if (name === null || anzahl === null || anzahl <= 0) return null;
            return { label: name, count: anzahl, value: wert !== null && wert >= 0 ? wert : null, nutrition: naehr !== null && naehr >= 0 ? naehr : null };
        }).filter(function (p) { return p !== null; });
    }

    /**
     * Stück je Essvorgang (Nutzer, 22.12.2026): Von den üblichen Mahlzeiten isst ein Kolonist eine,
     * von Pemmikan (Nährwert 0,05) 16 Stück, zusammen 0,8 Nährwert. Gilt so für alles Kleinteilige.
     */
    function stueckJePortion(p) {
        if (!p.nutrition) return 1;
        var jeStueck = p.nutrition / p.count;
        return jeStueck < 0.3 ? Math.max(1, Math.round(0.8 / jeStueck)) : 1;
    }

    /** Portionen einer Sorte aus den Einzelposten; null ohne Einzelposten. */
    function vorratPortionen(g) {
        if (!g.items.length) return null;
        return g.items.reduce(function (s, p) { return s + Math.floor(p.count / stueckJePortion(p)); }, 0);
    }

    /** Nährwert { mahlzeiten, gesamt } aus den Einzelposten; null, wenn sie für eine vorhandene Sorte fehlen. */
    function vorratNaehrwert(v) {
        var summe = {};
        var bekannt = ['meals', 'food'].every(function (key) {
            var g = v.groups.filter(function (x) { return x.key === key; })[0];
            summe[key] = 0;
            if (!g || g.count === 0) return true;
            if (!g.items.some(function (p) { return p.nutrition !== null; })) return false;
            g.items.forEach(function (p) { summe[key] += p.nutrition || 0; });
            return true;
        });
        if (!bekannt || !(summe.meals + summe.food)) return null;
        return { mahlzeiten: summe.meals, gesamt: summe.meals + summe.food };
    }

    /** supplies aus colony.json (Mod-Spec kartei.md, „Vorräte“): bekannte Sorten in fester Reihenfolge, sonst null. */
    function vorraete(j) {
        if (!istObjekt(j)) return null;
        var gruppen = Array.isArray(j.groups) ? j.groups.filter(istObjekt).map(function (g) {
            var key = text(g.key);
            var anzahl = ganzzahlOderNull(g.count);
            if (VORRAT_SORTEN.indexOf(key) < 0 || anzahl === null) return null;
            var wert = zahl(g.value);
            return { key: key, label: rwText(g.label) || VORRAT_NAMEN[key], count: anzahl, value: wert !== null && wert >= 0 ? wert : null, items: vorratPosten(g.items) };
        }).filter(function (g) { return g !== null; }) : [];
        gruppen.sort(function (a, b) { return VORRAT_SORTEN.indexOf(a.key) - VORRAT_SORTEN.indexOf(b.key); });
        var naehr = zahl(j.nutrition);
        return { nutrition: naehr !== null && naehr >= 0 ? naehr : null, groups: gruppen };
    }

    /** Ungefähre Tage, die die Nahrung reicht: 1,6 Nährwert je Kolonist und Tag (Mod-Spec, ungefähr). */
    function nahrungTage(nutrition, kolonisten) {
        if (nutrition === null || nutrition === undefined || !kolonisten) return null;
        return Math.floor(nutrition / (1.6 * kolonisten));
    }

    /** „Karla „Kiwi“ Weber“ aus Vor-, Spitz- und Nachname; null, wenn nichts dazukommt. */
    function vollerName(p) {
        var teile = [];
        if (p.nameFirst) teile.push(p.nameFirst);
        if (p.nameNick && p.nameNick !== p.nameFirst && p.nameNick !== p.nameLast) teile.push('„' + p.nameNick + '“');
        if (p.nameLast) teile.push(p.nameLast);
        var t = teile.join(' ');
        return t && t !== p.name ? t : null;
    }

    /** Römische Zahl für 1 bis 3999. */
    function roemisch(n) {
        var werte = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'],
            [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
        var t = '';
        werte.forEach(function (w) { while (n >= w[0]) { t += w[1]; n -= w[0]; } });
        return t;
    }

    /**
     * Tag im RimWorld-Kalender aus einem Datumstext wie „7. Aprimay 5501“
     * (auch englisch „7th of Aprimay, 5501“); null, wenn nicht lesbar.
     * Ein Jahr hat vier Quadrume zu je 15 Tagen.
     */
    function rimworldTag(label) {
        var m = /(\d{1,2})(?:\.|st|nd|rd|th)?\s*(?:of\s+)?(Aprimay|Jugust|Septober|Decembary),?\s*(\d{3,5})/i.exec(String(label || ''));
        if (!m) return null;
        var q = ['aprimay', 'jugust', 'septober', 'decembary'].indexOf(m[2].toLowerCase());
        return Number(m[3]) * 60 + q * 15 + Number(m[1]);
    }

    /**
     * Gleiche Namen durchnummerieren (Nutzer, 2.12.2026): Stirbt eine
     * Zuschauerfigur, bekommt der Zuschauer eine neue mit demselben Namen.
     * Teilen sich mehrere Figuren einen Namen, heißen sie „Rübe I“, „Rübe II“ …:
     * erst die Verstorbenen nach Todestag (diedLabel; ist er nicht bei allen
     * lesbar, in der Reihenfolge der Daten), dann die Lebenden. Setzt
     * `anzeigeName` an jeder Person; einzelne Namen bleiben unverändert.
     */
    function nummeriereNamen(lebende, verstorbene) {
        var gruppen = {};
        var reihenfolge = [];
        function dazu(p, tot, i) {
            p.anzeigeName = p.name;
            var schluessel = String(p.name || '').trim().toLocaleLowerCase('de');
            if (!schluessel) return;
            if (!gruppen[schluessel]) { gruppen[schluessel] = []; reihenfolge.push(schluessel); }
            gruppen[schluessel].push({ p: p, tot: tot, i: i, tag: tot ? rimworldTag(p.diedLabel) : null });
        }
        (verstorbene || []).forEach(function (p, i) { dazu(p, true, i); });
        (lebende || []).forEach(function (p, i) { dazu(p, false, i); });
        reihenfolge.forEach(function (k) {
            var g = gruppen[k];
            if (g.length < 2) return;
            var tote = g.filter(function (x) { return x.tot; });
            var alleMitTag = tote.every(function (x) { return x.tag !== null; });
            tote.sort(function (a, b) { return (alleMitTag ? a.tag - b.tag : 0) || a.i - b.i; });
            tote.concat(g.filter(function (x) { return !x.tot; })).forEach(function (x, n) {
                x.p.anzeigeName = x.p.name + ' ' + roemisch(n + 1);
            });
        });
    }

    /**
     * Setzt in den Beziehungen den Namen der anderen Figur ein (`otherName`, mit Nummer aus nummeriereNamen).
     * Mit otherId zählt nur eine Figur, die im Stand steht; fehlt sie (etwa vom Server wegen !privat
     * ausgeblendet), entfällt die Beziehung, auch wenn ein Name dabeisteht (Mod #57). Ohne otherId: Name aus other.
     */
    function loeseBeziehungenAuf(lebende, verstorbene) {
        var namen = {};
        (verstorbene || []).concat(lebende || []).forEach(function (p) {
            if (p.id !== null && p.id !== undefined) namen[p.id] = p.anzeigeName || p.name;
        });
        (verstorbene || []).concat(lebende || []).forEach(function (p) {
            p.relations = p.relations.map(function (r) {
                var name = r.otherId !== null ? (Object.prototype.hasOwnProperty.call(namen, r.otherId) && r.otherId !== p.id ? namen[r.otherId] : null) : r.other;
                return name === null ? null : { label: r.label, otherId: r.otherId, otherName: name };
            }).filter(function (r) { return r !== null; });
        });
    }

    /** Leidenschaft als Stufe: 0 keine, 1 Interesse, 2 Leidenschaft (Text aus dem Spiel). */
    function leidenschaft(passion) {
        var t = String(passion || '').toLowerCase();
        if (/leidenschaft|burning|major/.test(t)) return 2;
        if (/interesse|minor/.test(t)) return 1;
        return 0;
    }

    /** Biologisches Alter: „31 Jahre“. Das chronologische Alter zeigt die Seite nicht (Nutzer, 17.12.2026). */
    function alterText(p) {
        if (p.ageBiological === null) return null;
        return p.ageBiological + (p.ageBiological === 1 ? ' Jahr' : ' Jahre');
    }

    /** Nur abgelaufene Tage, ohne Nachkommastelle: 37,8 → „37 Tage“ (Nutzer, 2.12.2026). */
    function tageText(tage) {
        if (tage === null) return null;
        var voll = Math.floor(tage);
        return formatZahl(voll) + (voll === 1 ? ' Tag' : ' Tage');
    }

    function istObjekt(wert) {
        return !!wert && typeof wert === 'object' && !Array.isArray(wert);
    }

    /** `boat` → aufbereitet oder null. */
    function boot(b) {
        if (!istObjekt(b)) return null;
        return {
            name: text(b.name),
            typeLabel: text(b.typeLabel),
            commissioned: kalenderdatum(b.commissioned),
            tonnageSunk: zahl(b.tonnageSunk),
            merchantShipsSunk: zahl(b.merchantShipsSunk),
            warshipsSunk: zahl(b.warshipsSunk),
            aircraftShotDown: zahl(b.aircraftShotDown)
        };
    }

    var KARRIERE_ZAHLEN = ['currentPatrol', 'torpedoesFired', 'torpedoHits', 'farthestTorpedoHitM',
        'deckGunShots', 'deckGunHits', 'flakShots', 'flakHits', 'distanceTravelled',
        'fuelConsumedLitres', 'maximumDepthM', 'hoursUnderWater', 'hoursAtSea', 'casualties'];

    /** `career` → aufbereitet oder null. */
    function karriere(c) {
        if (!istObjekt(c)) return null;
        var k = { startDate: kalenderdatum(c.startDate) };
        KARRIERE_ZAHLEN.forEach(function (f) { k[f] = zahl(c[f]); });
        return k;
    }

    function gedenktafeln(liste) {
        if (!Array.isArray(liste)) return [];
        return liste.filter(istObjekt).map(function (t) {
            return { boat: text(t.boat), port: text(t.port) };
        }).filter(function (t) { return t.boat || t.port; });
    }

    /** `sinkings` → aufbereitet, Reihenfolge wie geliefert (Spielreihenfolge). */
    function versenkungen(liste) {
        if (!Array.isArray(liste)) return [];
        return liste.filter(istObjekt).map(function (s) {
            return {
                name: text(s.name),
                grt: zahl(s.grt),
                kindLabel: text(s.kindLabel),
                cargoLabel: text(s.cargoLabel),
                convoy: text(s.convoy),
                destination: text(s.destination),
                patrol: zahl(s.patrol),
                date: kalenderdatum(s.date),
                damagedOnly: s.damagedOnly === true
            };
        });
    }

    // ------------------------------------------- Versenkte Ladung (Schätzung)

    /*
     * Geschätzte Ladung in Tonnen je Ladungsart (Wunsch Nutzer, 21.12.2026).
     * BRT ist ein Raummaß des ganzen umbauten Schiffs (1 Registertonne =
     * 100 Kubikfuß ≈ 2,83 m³), kein Gewicht. Die Laderäume fassen nur einen
     * Teil davon; wie viel Gewicht hineinpasst, hängt vom Staufaktor der
     * Ladung ab (m³ je Tonne). Schwere Ladung begrenzt die Tragfähigkeit.
     *
     * Abgeglichen (21.12.2026) an versenkten Schiffen mit Tonnage und
     * Ladung in Tonnen:
     *   Weizen/Zucker: Athenic 5.351 → 8.400 t, Balmoralwood 5.834 → 8.730 t,
     *     Sedgepool 5.556 → 8.720 t, Empire Conveyor 5.911 → 7.966 t,
     *     Tennessee 2.342 → 3.438 t, Neptunian 5.155 → 8.500 t, Kafiristan 5.193 → 8.870 t
     *   Heizöl (Tanker): Duffield 8.516 → 11.700 t, Capulet 8.190 → 11.200 t,
     *     Ferm 6.593 → 8.935 t, W.C. Teagle 9.552 → 15.000 t
     *   Stückgut: Wade Hampton 7.176 → 8.000 t, Tillie Lykes 2.572 → 2.705 t,
     *     Benmohr 5.920 → 8.539 t, D'Entrecasteaux 7.291 → 6.214 t
     * Daraus: etwa 2 m³ Laderaum je BRT, höchstens 1,6 t je BRT (Frachter)
     * bzw. 1,4 t je BRT (Tanker). Für Tee, Gummi, Sanitätsgut, Munition und
     * Holz fehlen Vergleichsschiffe: dort nur übliche Staufaktoren. Rohstoffe:
     * Peterton, Baron Ogilvy, Alipore (unten).
     *
     * Beladungsgrad (Hinweis Nutzer, 21.12.2026: zu Beginn des Kriegs fuhren
     * die Schiffe so voll wie möglich, später auch deutlich leichter beladene).
     * Weitere Beispiele vom Nutzer: Arthur F. Corwin 1941
     * 10.516 → 14.500 t Benzin, Brandanger 1940 4.624 → 8.000 t Stückgut,
     * Helen Forsey 1942 167 → 180 t Melasse und Rum, Peterton 1942 5.221 →
     * 5.758 t Kohle, Baron Ogilvy 1942 3.391 → 5.150 t Eisenerz, Alipore
     * 1942 5.273 → 1.900 t Chromerz und Olivenöl.
     * Bis 1941 (12 Schiffe) trifft die volle Beladung (Median −3 %); ab 1942
     * (9 Schiffe) trug ein Schiff im Mittel etwa 87 % der Schätzung, mit
     * großer Streuung (Teilladungen). Daher ab 1942: 85 %.
     */
    var LADUNG = {
        laderaumM3JeBrt: 2.0,
        hoechstensJeBrt: 1.6,
        // Beladungsgrad nach Jahr der Versenkung; ohne Datum volle Beladung
        teilbeladenAb: 1942,
        beladungSpaeter: 0.85,
        runden: 100,
        // Staufaktor in m³ je Tonne; deckel: eigene Höchstgrenze in t je BRT
        arten: {
            'Öl': { staufaktor: 1.2, deckel: 1.4, abgeglichen: true },
            'Lebensmittel': { staufaktor: 1.35, abgeglichen: true },
            'Werkzeuge': { staufaktor: 1.8, abgeglichen: true },
            'Rohstoffe': { staufaktor: 1.4, abgeglichen: true },
            'Munition': { staufaktor: 1.6 },
            'Gummi': { staufaktor: 2.0 },
            'Wertsachen': { staufaktor: 2.0 },
            'Holz': { staufaktor: 2.5 },
            'Tee': { staufaktor: 2.8 },
            'medizinische Versorgungsgüter': { staufaktor: 3.0 }
        },
        // Ohne eigenen Wert: gemischtes Stückgut
        stueckgut: { staufaktor: 1.8, abgeglichen: true }
    };

    function ladungsArt(ladung) {
        return Object.prototype.hasOwnProperty.call(LADUNG.arten, ladung) ? LADUNG.arten[ladung] : LADUNG.stueckgut;
    }

    /** Beladungsgrad im Jahr der Versenkung (1 = voll). */
    function beladungsgrad(jahr) {
        return jahr && jahr >= LADUNG.teilbeladenAb ? LADUNG.beladungSpaeter : 1;
    }

    /** Geschätzte Ladung eines Schiffs in Tonnen (ungerundet); null ohne BRT oder Ladungsart. */
    function ladungTonnen(brt, ladung, jahr) {
        if (!brt || brt <= 0 || !ladung) return null;
        var art = ladungsArt(ladung);
        var nachRaum = brt * LADUNG.laderaumM3JeBrt / art.staufaktor;
        return Math.min(nachRaum, brt * (art.deckel || LADUNG.hoechstensJeBrt)) * beladungsgrad(jahr);
    }

    function rundeTonnen(t) {
        return Math.round(t / LADUNG.runden) * LADUNG.runden;
    }

    /**
     * Versenkte Ladung je Art: nur versenkte Schiffe (nicht beschädigte).
     * → { zeilen: [{ladung, schiffe, brt, tonnen, staufaktor, eigenerWert}], unbekannt: {schiffe, brt}, tonnen }
     * Zeilen nach geschätzten Tonnen absteigend; Tonnen gerundet. Unbekannte
     * Ladung zählt nicht mit, ebenso Schiffe ohne BRT.
     */
    function ladungsBilanz(liste) {
        var nachArt = {}, unbekannt = { schiffe: 0, brt: 0 }, gesamt = 0;
        (liste || []).forEach(function (s) {
            if (s.damagedOnly) return;
            if (!s.cargoLabel) {
                unbekannt.schiffe++;
                unbekannt.brt += s.grt || 0;
                return;
            }
            var z = nachArt[s.cargoLabel] || (nachArt[s.cargoLabel] = { ladung: s.cargoLabel, schiffe: 0, brt: 0, roh: 0 });
            z.schiffe++;
            z.brt += s.grt || 0;
            z.roh += ladungTonnen(s.grt, s.cargoLabel, s.date ? s.date.jahr : null) || 0;
        });
        var zeilen = Object.keys(nachArt).map(function (k) {
            var z = nachArt[k];
            gesamt += z.roh;
            var art = ladungsArt(z.ladung);
            return { ladung: z.ladung, schiffe: z.schiffe, brt: z.brt, tonnen: rundeTonnen(z.roh),
                staufaktor: art.staufaktor, eigenerWert: art !== LADUNG.stueckgut, abgeglichen: art.abgeglichen === true };
        }).sort(function (a, b) { return (b.tonnen - a.tonnen) || a.ladung.localeCompare(b.ladung, 'de'); });
        return { zeilen: zeilen, unbekannt: unbekannt, tonnen: rundeTonnen(gesamt) };
    }

    function schiffsname(s) {
        return s.name || 'unbekanntes Schiff';
    }

    /** Summe der BRT der versenkten (nicht nur beschädigten) Schiffe mit bekannter Größe. */
    function summeBrt(liste) {
        return liste.reduce(function (summe, s) {
            return summe + (!s.damagedOnly && s.grt ? s.grt : 0);
        }, 0);
    }

    /** Arten der Leistungen (englischer Schlüssel des Spiels) → Gruppe auf der Seite. */
    var LEISTUNGS_GRUPPEN = [
        { schluessel: 'versenkung', titel: 'Versenkungen', passt: function (k) { return /^Sunk Ship /.test(k) && k !== 'Sunk Ship Participation'; } },
        { schluessel: 'beteiligung', titel: 'Beteiligung an Versenkungen', passt: function (k) { return k === 'Sunk Ship Participation'; } },
        { schluessel: 'torpedo', titel: 'Torpedo-Ziellösungen', passt: function (k) { return k === 'Torpedo Course'; } },
        { schluessel: 'auftrag', titel: 'Abgeschlossene Aufträge', passt: function (k) { return k === 'Assignment Completed'; } },
        { schluessel: 'medizin', titel: 'Sanitätsdienst', passt: function (k) { return k === 'Medical'; } }
    ];

    /**
     * Leistungen → [{schluessel, titel, anzahl, eintraege: [{text, anzahl}]}].
     * Feste Reihenfolge, Unbekanntes unter „Weitere Leistungen“.
     * Gleiche Texte werden zusammengefasst („12 ×“).
     */
    function gruppiereLeistungen(liste) {
        var gruppen = LEISTUNGS_GRUPPEN.map(function (g) {
            return { schluessel: g.schluessel, titel: g.titel, passt: g.passt, anzahl: 0, eintraege: [] };
        });
        var weitere = { schluessel: 'weitere', titel: 'Weitere Leistungen', passt: null, anzahl: 0, eintraege: [] };
        (liste || []).forEach(function (a) {
            var ziel = weitere;
            for (var i = 0; i < gruppen.length; i++) {
                if (a.kind && gruppen[i].passt(a.kind)) { ziel = gruppen[i]; break; }
            }
            ziel.anzahl++;
            for (var j = 0; j < ziel.eintraege.length; j++) {
                if (ziel.eintraege[j].text === a.text) { ziel.eintraege[j].anzahl++; return; }
            }
            ziel.eintraege.push({ text: a.text, anzahl: 1 });
        });
        gruppen.push(weitere);
        return gruppen.filter(function (g) { return g.anzahl > 0; }).map(function (g) {
            return { schluessel: g.schluessel, titel: g.titel, anzahl: g.anzahl, eintraege: g.eintraege };
        });
    }

    /** Zahl deutsch, z. B. 1.057,4. */
    function formatZahl(n, nachkomma) {
        if (n === null || n === undefined || !isFinite(n)) return '–';
        var stellen = nachkomma || 0;
        return Number(n).toLocaleString('de-DE', { minimumFractionDigits: stellen, maximumFractionDigits: stellen });
    }

    /** Anteil in Prozent, gerundet, oder null. */
    function quote(treffer, gesamt) {
        if (treffer === null || gesamt === null || !gesamt) return null;
        return Math.round(treffer / gesamt * 100);
    }

    /** Gruppen der UBOAT-Crew in fester Reihenfolge. */
    var UBOAT_GRUPPEN = [
        { schluessel: 'kommandant', typ: 'Kommandant', titel: 'Kommandant', titelMehrzahl: 'Kommandanten' },
        { schluessel: 'offiziere', typ: 'Offizier', titel: 'Offizier', titelMehrzahl: 'Offiziere' },
        { schluessel: 'matrosen', typ: 'Matrose', titel: 'Matrose', titelMehrzahl: 'Matrosen' }
    ];

    /** Crew → [{schluessel, titel, personen}], leere Gruppen entfallen, Unbekanntes unter „Weitere“. */
    function gruppiereCrew(crew) {
        var gruppen = UBOAT_GRUPPEN.map(function (g) {
            return { schluessel: g.schluessel, typ: g.typ, titel: g.titel, titelMehrzahl: g.titelMehrzahl, personen: [] };
        });
        var weitere = { schluessel: 'weitere', typ: null, titel: 'Weitere', titelMehrzahl: 'Weitere', personen: [] };
        crew.forEach(function (p) {
            var ziel = null;
            for (var i = 0; i < gruppen.length; i++) {
                if (gruppen[i].typ === p.typeLabel) { ziel = gruppen[i]; break; }
            }
            (ziel || weitere).personen.push(p);
        });
        gruppen.push(weitere);
        return gruppen.filter(function (g) { return g.personen.length > 0; }).map(function (g) {
            // Erst wer an Bord ist, die Reserve ans Ende; innerhalb nach Name.
            g.personen.sort(function (a, b) {
                return (istReserve(a) - istReserve(b)) || vergleicheNamen(a, b);
            });
            if (g.personen.length > 1) g.titel = g.titelMehrzahl;
            return g;
        });
    }

    /** Stufe und EP nur bei Offizieren und Kommandant. */
    function zeigtStufe(p) {
        return p.typeLabel === 'Offizier' || p.typeLabel === 'Kommandant';
    }

    /** Gefallene: zuletzt Gefallene zuerst, dann nach Name. */
    function sortiereGefallene(liste) {
        function schluessel(p) {
            return p.died ? p.died.jahr * 10000 + p.died.monat * 100 + p.died.tag : -1;
        }
        return liste.slice().sort(function (a, b) {
            return (schluessel(b) - schluessel(a)) || vergleicheNamen(a, b);
        });
    }

    function auszeichnungenText(n) {
        if (!n || n <= 0) return null;
        return n === 1 ? '1 Auszeichnung' : n + ' Auszeichnungen';
    }

    // ------------------------------------------------------- Ordensbilder

    /*
     * Kleine Piktogramme zu den Orden (Wunsch Nutzer, 21.12.2026). Eigene
     * Zeichnungen in Tintenfarbe, im groben Umriss an die echten Orden
     * angelehnt, aber ohne Hakenkreuz, Adler und andere Hoheitszeichen: wo
     * das Original eines trägt, bleibt die Stelle leer oder fällt weg. Keine
     * Farben historischer Orden. Zuordnung nur über den Namen aus den Daten;
     * Unbekanntes bekommt eine allgemeine Medaille.
     * Formen: [Tag, Attribute] im Raster 32 × 32.
     */
    function svgPunkte(liste) {
        return liste.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ');
    }
    function stern(spitzen, aussen, innen, cx, cy) {
        var p = [];
        for (var i = 0; i < spitzen * 2; i++) {
            var r = i % 2 ? innen : aussen;
            var w = Math.PI * i / spitzen - Math.PI / 2;
            p.push([cx + r * Math.cos(w), cy + r * Math.sin(w)]);
        }
        return svgPunkte(p);
    }
    /** Kreuz mit geraden, nach außen breiter werdenden Armen: halbe Länge L, halbe Breite außen e, in der Mitte c. */
    function kreuzEcken(cx, cy, L, e, c) {
        return [[cx - e, cy - L], [cx + e, cy - L], [cx + c, cy - c], [cx + L, cy - e], [cx + L, cy + e], [cx + c, cy + c],
            [cx + e, cy + L], [cx - e, cy + L], [cx - c, cy + c], [cx - L, cy + e], [cx - L, cy - e], [cx - c, cy - c]];
    }
    /** Kreuz mit schmalem Rand wie beim Original, Mitte leer; Maßstab s (1 = 28 breit). */
    function kreuzMitRand(cx, cy, s) {
        return [['polygon', { points: svgPunkte(kreuzEcken(cx, cy, 14 * s, 6.5 * s, 2.9 * s)), 'class': 'flaeche' }],
            ['polygon', { points: svgPunkte(kreuzEcken(cx, cy, 12.2 * s, 4.7 * s, 1.6 * s)), 'class': 'duenn' }]];
    }
    /** Kranz: Blätter entlang eines Ovals, tangential gedreht. */
    function kranz(cx, cy, rx, ry, anzahl, auslassen) {
        var formen = [];
        for (var i = 0; i < anzahl; i++) {
            var w = 2 * Math.PI * i / anzahl;
            var grad = w * 180 / Math.PI;
            if (auslassen && auslassen(grad)) continue;
            var x = cx + rx * Math.sin(w), y = cy - ry * Math.cos(w);
            var tangente = Math.atan2(ry * Math.sin(w), rx * Math.cos(w)) * 180 / Math.PI;
            formen.push(['ellipse', { cx: x.toFixed(2), cy: y.toFixed(2), rx: 2.1, ry: 1.05, transform: 'rotate(' + (tangente + (i % 2 ? 28 : -28)).toFixed(1) + ' ' + x.toFixed(2) + ' ' + y.toFixed(2) + ')', 'class': 'voll' }]);
        }
        return formen;
    }
    /** Boot von der Seite: Rumpf und Turm. */
    function bootForm(x1, x2, y, h) {
        var m = (x1 + x2) / 2;
        return [['path', { d: 'M' + x1 + ' ' + y + ' L' + (x2 - 1) + ' ' + (y - 0.4) + ' L' + x2 + ' ' + (y - h) + ' L' + (x1 + 2) + ' ' + (y - h) + ' Z', 'class': 'voll' }],
            ['path', { d: 'M' + (m - 2.2) + ' ' + (y - h) + ' L' + (m - 1.6) + ' ' + (y - h - 3.2) + ' L' + (m + 2.6) + ' ' + (y - h - 3.2) + ' L' + (m + 3) + ' ' + (y - h) + ' Z', 'class': 'voll' }]];
    }
    var BAND = [['polygon', { points: '12,0.5 20,0.5 20,6.5 12,6.5', 'class': 'flaeche' }], ['line', { x1: 14.5, y1: 0.5, x2: 14.5, y2: 6.5, 'class': 'duenn' }],
        ['line', { x1: 17.5, y1: 0.5, x2: 17.5, y2: 6.5, 'class': 'duenn' }]];
    var ORDEN_FORMEN = {
        // Kreuz am Band (Eisernes Kreuz 2. Klasse)
        ek2: BAND.concat(kreuzMitRand(16, 19, 0.88)),
        // Kreuz zum Anstecken, ohne Band (Eisernes Kreuz 1. Klasse)
        ek1: kreuzMitRand(16, 16, 1.06),
        // Strahlenstern mit Kranz, Mitte leer (Deutsches Kreuz)
        dk: [['polygon', { points: stern(8, 15.5, 8.5, 16, 16), 'class': 'flaeche' }],
            ['polygon', { points: stern(8, 11.5, 8.5, 16, 16), transform: 'rotate(22.5 16 16)', 'class': 'duenn' }],
            ['circle', { cx: 16, cy: 16, r: 7.2, 'class': 'grund' }]]
            .concat(kranz(16, 16, 5.6, 5.6, 12)).concat([['circle', { cx: 16, cy: 16, r: 3.2, 'class': 'duenn' }]]),
        // Ovaler Kranz, Boot quer hindurch; ohne den Adler oben (U-Boot-Kriegsabzeichen)
        uka: [['ellipse', { cx: 16, cy: 16.5, rx: 10.5, ry: 13, 'class': 'grund' }]]
            .concat(kranz(16, 16.5, 9.5, 12.5, 22, function (g) { return g > 62 && g < 118 || g > 242 && g < 298; }))
            .concat(bootForm(1, 31, 20, 3.6)),
        // Kreuz am Halsband (Ritterkreuz); Zusätze oben am Band
        ritterkreuz: [['polygon', { points: '7,0.5 11,0.5 16,6.5 21,0.5 25,0.5 17.5,9 14.5,9', 'class': 'flaeche' }]]
            .concat(kreuzMitRand(16, 20.5, 0.8)),
        // Spange: Eichenlaub links und rechts, in der Mitte ein Kranz mit Boot; ohne den Adler (Frontspange)
        frontspange: [['ellipse', { cx: 16, cy: 16, rx: 6.5, ry: 5.5, 'class': 'grund' }]]
            .concat(kranz(16, 16, 5.6, 4.8, 14)).concat(bootForm(10.5, 21.5, 17.6, 2.2))
            .concat([1.8, 4.6, 7.4].map(function (x, i) {
                return ['ellipse', { cx: x, cy: 16 + (i % 2 ? 1.2 : -1.2), rx: 2.4, ry: 1.25, transform: 'rotate(' + (i % 2 ? 25 : -25) + ' ' + x + ' ' + (16 + (i % 2 ? 1.2 : -1.2)) + ')', 'class': 'voll' }];
            })).concat([24.6, 27.4, 30.2].map(function (x, i) {
                return ['ellipse', { cx: x, cy: 16 + (i % 2 ? -1.2 : 1.2), rx: 2.4, ry: 1.25, transform: 'rotate(' + (i % 2 ? 25 : -25) + ' ' + x + ' ' + (16 + (i % 2 ? -1.2 : 1.2)) + ')', 'class': 'voll' }];
            })),
        // Ovaler Kranz, Helm über gekreuzten Schwertern, Helm ohne Abzeichen (Verwundetenabzeichen)
        verwundet: [['ellipse', { cx: 16, cy: 16, rx: 11, ry: 14, 'class': 'grund' }]].concat(kranz(16, 16, 10, 13, 24))
            .concat([['path', { d: 'M9.5 24 L22.5 9.5 M22.5 24 L9.5 9.5' }],
                ['path', { d: 'M9 19.5 C9 13 11.5 10.5 16 10.5 C20.5 10.5 23 13 23 17.5 L25 20.5 L9 20.5 Z', 'class': 'voll' }]]),
        // Allgemeine Medaille am Band
        medaille: BAND.concat([['circle', { cx: 16, cy: 18.5, r: 9, 'class': 'flaeche' }], ['circle', { cx: 16, cy: 18.5, r: 6.3, 'class': 'duenn' }]])
    };
    // Zusätze zum Ritterkreuz, oben auf dem Band: Eichenlaub, gekreuzte Schwerter, Brillanten
    var ORDEN_ZUSAETZE = {
        schwerter: [['path', { d: 'M9.5 11 L22.5 3 M22.5 11 L9.5 3' }]],
        eichenlaub: [['ellipse', { cx: 13.2, cy: 6.4, rx: 1.4, ry: 2.8, transform: 'rotate(-40 13.2 6.4)', 'class': 'voll' }],
            ['ellipse', { cx: 18.8, cy: 6.4, rx: 1.4, ry: 2.8, transform: 'rotate(40 18.8 6.4)', 'class': 'voll' }],
            ['ellipse', { cx: 16, cy: 5.2, rx: 1.5, ry: 3.2, 'class': 'voll' }]],
        brillanten: [['circle', { cx: 13.2, cy: 6.4, r: 0.8, 'class': 'funkeln' }], ['circle', { cx: 18.8, cy: 6.4, r: 0.8, 'class': 'funkeln' }],
            ['circle', { cx: 16, cy: 4.4, r: 0.8, 'class': 'funkeln' }]]
    };

    /**
     * Name eines Ordens → { art, zusaetze }. Bekannte Namen aus dem Spiel
     * (deutsch), sonst die allgemeine Medaille.
     */
    function ordenArt(name) {
        var n = String(name || '');
        if (/ritterkreuz/i.test(n)) {
            var zusaetze = [];
            if (/schwert/i.test(n)) zusaetze.push('schwerter');
            if (/eichenlaub/i.test(n)) zusaetze.push('eichenlaub');
            if (/brillant/i.test(n)) zusaetze.push('brillanten');
            return { art: 'ritterkreuz', zusaetze: zusaetze };
        }
        if (/kreuz/i.test(n) && /\b1\.|erste/i.test(n)) return { art: 'ek1', zusaetze: [] };
        if (/kreuz/i.test(n) && /\b2\.|zweite/i.test(n)) return { art: 'ek2', zusaetze: [] };
        if (/deutsches kreuz/i.test(n)) return { art: 'dk', zusaetze: [] };
        if (/spange/i.test(n)) return { art: 'frontspange', zusaetze: [] };
        if (/u-?boot/i.test(n) && /abzeichen/i.test(n)) return { art: 'uka', zusaetze: [] };
        if (/verwund/i.test(n)) return { art: 'verwundet', zusaetze: [] };
        return { art: 'medaille', zusaetze: [] };
    }

    /** Formen eines Ordensbilds (Liste aus [Tag, Attribute]). */
    function ordenFormen(name) {
        var a = ordenArt(name);
        var formen = ORDEN_FORMEN[a.art].slice();
        a.zusaetze.forEach(function (z) { formen = formen.concat(ORDEN_ZUSAETZE[z]); });
        return formen;
    }

    /** Ordensbild als SVG-Element (nur im Browser), dekorativ: der Name steht daneben. */
    function ordenBild(name) {
        var ns = 'http://www.w3.org/2000/svg';
        var svg = document.createElementNS(ns, 'svg');
        svg.setAttribute('viewBox', '0 0 32 32');
        svg.setAttribute('class', 'orden-bild orden-' + ordenArt(name).art);
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('focusable', 'false');
        ordenFormen(name).forEach(function (f) {
            var knoten = document.createElementNS(ns, f[0]);
            Object.keys(f[1]).forEach(function (k) { knoten.setAttribute(k, String(f[1][k])); });
            svg.appendChild(knoten);
        });
        return svg;
    }

    /** Orden als Liste: je Orden Bild und Name. */
    function ordenListe(namen, klasse) {
        return el.apply(null, ['ul', { className: 'orden-liste' + (klasse ? ' ' + klasse : '') }].concat(namen.map(function (n) {
            return el('li', { className: 'orden' }, ordenBild(n), el('span', { className: 'orden-name', text: n }));
        })));
    }

    // -------------------------------------------------------------- Laden

    /**
     * Ermittelt die Datenquelle aus der Adresse.
     * `?beispiel` erzwingt die Beispieldaten.
     */
    function beispielErzwungen(suche) {
        return new URLSearchParams(suche || '').has('beispiel');
    }

    function HttpFehler(status, url) {
        var e = new Error('HTTP ' + status + ' für ' + url);
        e.status = status;
        return e;
    }

    function holeJson(url) {
        return fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' }).then(function (antwort) {
            if (!antwort.ok) throw HttpFehler(antwort.status, url);
            return antwort.json();
        });
    }

    /**
     * Lädt eine Datendatei (Pfad relativ zum Zweig `data`, z. B. „uboat/crew.json“).
     * Ergebnis: {json, beispiel: bool, grund: 'erzwungen'|'fehlt'|null}.
     * Fehlt die echte Datei (404), kommen die Beispieldaten aus `beispiel/`.
     * Andere Fehler werden weitergereicht.
     *
     * @param {string} pfad     z. B. 'index.json'
     * @param {string} wurzel   Adresse der Website-Wurzel (für beispiel/), z. B. new URL('../', location.href)
     */
    function ladeDaten(pfad, wurzel) {
        var beispielUrl = new URL('beispiel/' + pfad, wurzel).href;
        if (beispielErzwungen(location.search)) {
            return holeJson(beispielUrl).then(function (json) {
                return { json: json, beispiel: true, grund: 'erzwungen' };
            });
        }
        return holeJson(DATEN_BASIS + pfad).then(function (json) {
            return { json: json, beispiel: false, grund: null };
        }, function (fehler) {
            if (fehler && fehler.status === 404) {
                return holeJson(beispielUrl).then(function (json) {
                    return { json: json, beispiel: true, grund: 'fehlt' };
                });
            }
            throw fehler;
        });
    }

    /** Hängt `?beispiel` an einen Link, wenn die aktuelle Seite im Beispielmodus ist. */
    function mitModus(href) {
        if (typeof location === 'undefined' || !beispielErzwungen(location.search)) return href;
        return href + (href.indexOf('?') >= 0 ? '&' : '?') + 'beispiel';
    }

    // ------------------------------------------------------- DOM-Helfer

    /**
     * Element bauen. Texte immer per textContent, nie als HTML.
     * el('p', {className: 'x'}, 'Text', kindElement)
     */
    function el(tag, eigenschaften) {
        var knoten = document.createElement(tag);
        if (eigenschaften) {
            Object.keys(eigenschaften).forEach(function (k) {
                var v = eigenschaften[k];
                if (v === null || v === undefined || v === false) return;
                if (k === 'className') knoten.className = v;
                else if (k === 'text') knoten.textContent = v;
                else if (k.indexOf('data-') === 0 || k.indexOf('aria-') === 0 || k === 'role' || k === 'title' || k === 'href' || k === 'datetime' || k === 'hidden') knoten.setAttribute(k, v === true ? '' : v);
                else knoten[k] = v;
            });
        }
        for (var i = 2; i < arguments.length; i++) {
            var kind = arguments[i];
            if (kind === null || kind === undefined || kind === false) continue;
            knoten.appendChild(typeof kind === 'string' ? document.createTextNode(kind) : kind);
        }
        return knoten;
    }

    /** Meinung mit Vorzeichen: „+33“, „−20“, ohne Meinung „neutral“. */
    function meinungText(w) {
        if (w === null || w === undefined) return 'neutral';
        return (w > 0 ? '+' : w < 0 ? '−' : '') + Math.abs(w);
    }

    function meinungFarbig(w) {
        return el('span', { className: w > 0 ? 'meinung-gut' : w < 0 ? 'meinung-schlecht' : null, text: meinungText(w) });
    }

    /** Gegliederte Liste der Beziehungen (aus rimworldBande). */
    function bandeListe(gruppen) {
        var ziel = el('div', { className: 'bande' });
        gruppen.forEach(function (g) {
            ziel.appendChild(el('h4', { className: 'merkmale-titel', text: g.titel }));
            ziel.appendChild(el.apply(null, ['ul', { className: 'bande-liste bande-' + g.art }].concat(g.eintraege.map(function (e) {
                return el('li', null,
                    el('span', { className: 'bande-wer' },
                        e.label ? el('span', { className: 'bande-label', text: e.label + ': ' }) : null,
                        el('span', { className: 'bande-name', text: e.name + (e.tot ? ' †' : '') }),
                        e.aussen ? el('span', { className: 'bande-label', text: ' (außerhalb der Kolonie)' }) : null),
                    e.von === undefined ? null : el('span', { className: 'bande-meinung' }, meinungFarbig(e.von), ' / ', meinungFarbig(e.zu)));
            }))));
        });
        if (gruppen.some(function (g) { return g.eintraege.some(function (e) { return e.von !== undefined; }); })) {
            ziel.appendChild(el('p', { className: 'bande-hinweis', text: 'Zahlen: eigene Meinung / Meinung der anderen Person, von −100 bis +100.' }));
        }
        return ziel;
    }

    /** Hinweisfeld: art = 'info' | 'warnung' | 'fehler' | 'beispiel'. */
    function hinweis(art, titel, satz) {
        var kinder = [el('strong', { text: titel })];
        if (satz) kinder.push(typeof satz === 'string' ? el('span', { text: ' ' + satz }) : satz);
        return el.apply(null, ['div', { className: 'hinweis hinweis-' + art, role: art === 'fehler' ? 'alert' : 'status' }].concat(kinder));
    }

    function beispielHinweis(grund) {
        var satz = grund === 'erzwungen'
            ? 'Erfundene Namen und Werte zum Ausprobieren, kein echter Spielstand.'
            : 'Es sind noch keine echten Daten veröffentlicht. Bis dahin zeigt die Seite erfundene Namen und Werte.';
        var box = hinweis('beispiel', 'Beispieldaten.', satz);
        if (grund === 'erzwungen') {
            box.appendChild(document.createTextNode(' '));
            box.appendChild(el('a', { href: location.pathname, text: 'Echte Daten ansehen' }));
        }
        return box;
    }

    function schemaHinweis(schema) {
        if (!schema.neuer) return null;
        return hinweis('warnung', 'Neueres Datenformat.',
            'Die Daten haben Version ' + schema.version + ', diese Seite kennt Version ' + SCHEMA_VERSION +
            '. Vielleicht fehlt etwas oder wird falsch angezeigt, bis die Seite aktualisiert ist.');
    }

    function fehlerText(fehler) {
        if (fehler && fehler.status) return 'Der Abruf ist gescheitert (Fehler ' + fehler.status + ').';
        if (fehler && fehler.name === 'SyntaxError') return 'Die Daten sind beschädigt und ließen sich nicht lesen.';
        return 'Die Daten ließen sich nicht laden. Vielleicht ist gerade keine Verbindung da.';
    }

    function fehlerHinweis(fehler, nochmal) {
        var box = hinweis('fehler', 'Gerade nichts zu sehen.', fehlerText(fehler));
        var leiste = el('p', { className: 'hinweis-aktionen' });
        if (nochmal) {
            var knopf = el('button', { type: 'button', className: 'knopf', text: 'Erneut versuchen' });
            knopf.addEventListener('click', nochmal);
            leiste.appendChild(knopf);
        }
        if (!beispielErzwungen(location.search)) {
            leiste.appendChild(el('a', { href: '?beispiel', text: 'Beispieldaten ansehen' }));
        }
        box.appendChild(leiste);
        return box;
    }

    /**
     * Kopf der RimWorld-Seiten: „Letzte Meldung vom“ mit dem Datum im Spiel
     * (dateLabel aus colony.json), ersatzweise der echten Speicherzeit;
     * „veröffentlicht“ mit echter Zeit und Abstand (Nutzer, 2.12.2026).
     */
    function setzeMeldung(spielDatum, gespeichert, veroeffentlicht) {
        var meldung = document.getElementById('stand-gespeichert');
        var aus = document.getElementById('stand-veroeffentlicht');
        meldung.textContent = '';
        meldung.removeAttribute('title');
        if (spielDatum) {
            meldung.textContent = spielDatum;
            if (gespeichert) meldung.setAttribute('title', 'gespeichert am ' + formatZeitpunkt(gespeichert));
        } else if (gespeichert) {
            meldung.appendChild(el('time', { datetime: gespeichert.toISOString(), text: formatZeitpunkt(gespeichert) }));
        } else {
            meldung.textContent = 'unbekannt';
        }
        aus.textContent = '';
        if (!veroeffentlicht) { aus.textContent = 'unbekannt'; return; }
        aus.appendChild(el('time', { datetime: veroeffentlicht.toISOString(), text: formatZeitpunkt(veroeffentlicht) }));
        aus.appendChild(el('span', { className: 'alter', text: ' (' + formatVorher(veroeffentlicht) + ')' }));
    }

    return {
        SCHEMA_VERSION: SCHEMA_VERSION,
        DATEN_BASIS: DATEN_BASIS,
        ALT_AB_MS: ALT_AB_MS,
        SPIELSEITEN: SPIELSEITEN,
        text: text,
        zahl: zahl,
        zeitpunkt: zeitpunkt,
        kalenderdatum: kalenderdatum,
        formatZeitpunkt: formatZeitpunkt,
        formatKalenderdatum: formatKalenderdatum,
        formatVorher: formatVorher,
        setzeMeldung: setzeMeldung,
        istAlt: istAlt,
        suchform: suchform,
        normalisiereIndex: normalisiereIndex,
        normalisiereUboat: normalisiereUboat,
        beschreibungen: beschreibungen,
        textFuerRolle: textFuerRolle,
        modsAusAelteremStand: modsAusAelteremStand,
        gruppiereCrew: gruppiereCrew,
        istReserve: istReserve,
        zeigtStufe: zeigtStufe,
        sortiereGefallene: sortiereGefallene,
        auszeichnungenText: auszeichnungenText,
        LADUNG: LADUNG,
        ladungTonnen: ladungTonnen,
        ladungsBilanz: ladungsBilanz,
        ordenArt: ordenArt,
        ordenFormen: ordenFormen,
        ordenBild: ordenBild,
        ordenListe: ordenListe,
        absaetze: absaetze,
        feindfahrtenText: feindfahrtenText,
        dlcName: dlcName,
        steamLink: steamLink,
        gruppiereMods: gruppiereMods,
        normalisiereRimworld: normalisiereRimworld,
        normalisiereKolonie: normalisiereKolonie,
        vollerName: vollerName,
        ohneSpielTags: ohneSpielTags,
        fasseGesundheitZusammen: fasseGesundheitZusammen,
        roemisch: roemisch,
        rimworldTag: rimworldTag,
        nummeriereNamen: nummeriereNamen,
        loeseBeziehungenAuf: loeseBeziehungenAuf,
        rimworldModLink: rimworldModLink,
        rimworldGeflecht: rimworldGeflecht,
        rimworldOrganigramm: rimworldOrganigramm,
        rimworldBande: rimworldBande,
        bandeListe: bandeListe,
        nahrungTage: nahrungTage,
        stueckJePortion: stueckJePortion,
        vorratPortionen: vorratPortionen,
        vorratNaehrwert: vorratNaehrwert,
        tierStammbaeume: tierStammbaeume,
        wikiLink: wikiLink,
        begriff: begriff,
        begriffe: begriffe,
        tiereNachArt: tiereNachArt,
        leidenschaft: leidenschaft,
        alterText: alterText,
        tageText: tageText,
        gruppiereLeistungen: gruppiereLeistungen,
        schiffsname: schiffsname,
        summeBrt: summeBrt,
        formatZahl: formatZahl,
        quote: quote,
        beispielErzwungen: beispielErzwungen,
        ladeDaten: ladeDaten,
        mitModus: mitModus,
        el: el,
        hinweis: hinweis,
        beispielHinweis: beispielHinweis,
        schemaHinweis: schemaHinweis,
        fehlerHinweis: fehlerHinweis
    };
});
