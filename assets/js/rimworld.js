/* RimWorld-Seite: Personalakten der Kolonisten und „Wir gedenken“ aus rimworld/pawns.json. */
(function () {
    'use strict';
    var K = window.Kartei;
    var el = K.el;
    var wurzel = new URL('../', location.href);

    var hinweise = document.getElementById('hinweise');
    var seite = document.getElementById('seite');
    var kolonistenZiel = document.getElementById('kolonisten-liste');
    var verstorbeneZiel = document.getElementById('verstorbene');
    // Wiki-Wörterbücher (Mod-Spec kartei.md, „Wiki-Links“): Begriffe der Akten bzw. der Kolonie.
    var wikiAkten = null, wikiKolonie = null;
    var geflecht = null;       // Auswertung von K.rimworldGeflecht für die Beziehungen in den Akten

    // Links behalten den Beispielmodus.
    [['zur-start', '../'], ['zur-start-fuss', '../'], ['zur-kolonie', 'kolonie/'], ['zur-kolonie-fuss', 'kolonie/'], ['zum-geflecht', 'geflecht/'], ['zum-geflecht-fuss', 'geflecht/']].forEach(function (l) {
        var a = document.getElementById(l[0]);
        if (a) a.setAttribute('href', K.mitModus(l[1]));
    });

    // ------------------------------------------------------------ Kopf

    function zeigeKopf(daten, kolonie) {
        K.setzeMeldung(kolonie ? kolonie.dateLabel : null, daten.generatedAt, daten.publishedAt);
        if (daten.gameVersion) {
            document.getElementById('stand-version').textContent = daten.gameVersion;
            document.getElementById('stand-version-zeile').hidden = false;
        }
    }

    /** Kennzahl: Beschriftung, Wert, optional Zusatz. */
    function kennzahl(beschriftung, wert, zusatz) {
        return el('div', { className: 'kennzahl' },
            el('dt', { text: beschriftung }),
            el('dd', null, el('span', { className: 'kennzahl-wert', text: wert }),
                zusatz ? el('span', { className: 'kennzahl-zusatz', text: ' ' + zusatz }) : null));
    }

    /**
     * Kolonie oben als Karte, wie die Bootskarte bei UBOAT (Nutzer, 2.12.2026):
     * Name, Fraktion und Tag seit der Landung, darunter Erzähler,
     * Schwierigkeit und Biom, dann die Bewohner. Wohlstand und Mods stehen
     * auf der Unterseite „Reichtum & Tierzucht“.
     */
    function zeigeKolonie(k) {
        var abschnitt = document.getElementById('kolonie');
        var karte = document.getElementById('kolonie-karte');
        karte.textContent = '';
        abschnitt.hidden = !k;
        document.getElementById('sprung-kolonie').hidden = !k;
        if (!k) return;

        var kopf = el('div', { className: 'kolonie-kopf' },
            el('p', { className: 'kolonie-name', text: k.colonyName || 'Kolonie ohne Namen' }));
        if (k.factionName) kopf.appendChild(el('p', { className: 'kolonie-fraktion', text: k.factionName }));
        if (k.daysPassed !== null) {
            kopf.appendChild(el('p', { className: 'kolonie-tag' },
                el('span', { className: 'kolonie-tag-wort', text: 'Tag' }), ' ',
                el('span', { className: 'kolonie-tag-nr', text: K.formatZahl(k.daysPassed) })));
        }
        karte.appendChild(kopf);

        var welt = el('p', { className: 'kolonie-welt' });
        var weltTeile = 0;
        [[k.storyteller, 'Erzähler '], [k.difficulty, ''], [k.biome, '']].forEach(function (t) {
            if (!t[0]) return;
            if (weltTeile++) welt.appendChild(document.createTextNode(' · '));
            welt.appendChild(document.createTextNode(t[1]));
            welt.appendChild(K.begriff(t[0], wikiKolonie));
        });
        if (weltTeile) karte.appendChild(welt);

        var zahlen = el('dl', { className: 'kennzahlen kolonie-zahlen' });
        var dazu = function (beschriftung, wert, zusatz) {
            if (wert === null || wert === undefined || wert === '') return;
            zahlen.appendChild(kennzahl(beschriftung, wert, zusatz));
        };
        dazu('Kolonisten', k.colonists !== null ? K.formatZahl(k.colonists) : null);
        dazu('Gefangene', k.prisoners !== null ? K.formatZahl(k.prisoners) : null);
        dazu('Tiere', k.animals !== null ? K.formatZahl(k.animals) : null);
        dazu('Verstorbene', k.deceased !== null ? K.formatZahl(k.deceased) : null);
        dazu('Stimmung im Schnitt', k.averageMood !== null ? K.formatZahl(Math.round(k.averageMood)) : null, '%');
        if (k.colonyKarma) {
            dazu('Karma der Kolonie', k.colonyKarma.value !== null ? K.formatZahl(k.colonyKarma.value) : k.colonyKarma.label,
                k.colonyKarma.value !== null ? k.colonyKarma.label : null);
        }
        // Silbergesamtwert auch hier; ein Klick führt zu Reichtum & Tierzucht
        // mit den Anteilen (Nutzer, 2.12.2026).
        if (k.wealth && k.wealth.total !== null) {
            zahlen.appendChild(el('div', { className: 'kennzahl kennzahl-link' },
                el('dt', null, 'Wohlstand ', el('span', { className: 'kennzahl-pfeil', 'aria-hidden': 'true', text: '→' })),
                el('dd', null, el('a', { href: K.mitModus('kolonie/') + '#wohlstand', title: 'Zu Reichtum & Tierzucht' },
                    el('span', { className: 'kennzahl-wert', text: K.formatZahl(Math.round(k.wealth.total)) }),
                    el('span', { className: 'kennzahl-zusatz', text: ' Silber' })))));
        }
        if (zahlen.childNodes.length) karte.appendChild(zahlen);
    }

    // ------------------------------------------------------- Bausteine

    function formularZeile(nr, beschriftung, wert) {
        return el('div', { className: 'zeile' },
            el('dt', null, el('span', { className: 'zeile-nr', 'aria-hidden': 'true', text: String(nr) }), el('span', { text: beschriftung })),
            el('dd', null, wert));
    }

    /** Stimmung als Zahl mit kleinem Balken. */
    function stimmungWert(mood) {
        var p = Math.max(0, Math.min(100, Math.round(mood)));
        var art = p < 25 ? 'schlecht' : (p < 50 ? 'mittel' : 'gut');
        return el('span', { className: 'stimmung' },
            el('span', { className: 'stimmung-balken', 'aria-hidden': 'true' },
                el('span', { className: 'stimmung-fuellung stimmung-' + art, style: null, 'data-wert': String(p) })),
            el('span', { text: p + ' %' }));
    }

    function abschuesseText(p) {
        var teile = [];
        if (p.killsHumanlike !== null) teile.push(p.killsHumanlike + (p.killsHumanlike === 1 ? ' Mensch' : ' Menschen'));
        if (p.killsAnimals !== null) teile.push(p.killsAnimals + (p.killsAnimals === 1 ? ' Tier' : ' Tiere'));
        return teile.length ? teile.join(', ') : null;
    }

    function gesundheitText(p) {
        if (!p.health.length) return null;
        var span = el('span');
        K.fasseGesundheitZusammen(p.health).forEach(function (h, i) {
            if (i) span.appendChild(document.createTextNode(', '));
            span.appendChild(K.begriff(h.label, wikiAkten));
            span.appendChild(document.createTextNode((h.part ? ' (' + h.part + ')' : '') + (h.anzahl > 1 ? ' ×' + h.anzahl : '')));
        });
        return span;
    }

    function beziehungenText(p) {
        if (!p.relations.length) return null;
        return p.relations.map(function (r) { return r.label + ': ' + r.otherName; }).join(', ');
    }

    /**
     * Beziehungen als gegliederte, aufklappbare Liste: Partnerschaft, Familie, Freunde, Feinde
     * (Nutzer, 22.12.2026). Ältere Stände ohne Geflecht zeigen die Zeile „Beziehungen“ in den Angaben.
     */
    function bande(p) {
        if (!geflecht || !p.hatGeflecht) return null;
        var gruppen = K.rimworldBande(geflecht, p.id);
        if (!gruppen.length) return null;
        var kurz = gruppen.map(function (g) {
            var n = g.eintraege.length;
            if (g.art === 'partner') return g.eintraege.map(function (e) { return e.label + ' ' + e.name; }).join(', ');
            if (g.art === 'familie') return n + (n === 1 ? ' Verwandter' : ' Verwandte');
            if (g.art === 'freunde') return n + (n === 1 ? ' Freund' : ' Freunde');
            if (g.art === 'feinde') return n + (n === 1 ? ' Feind' : ' Feinde');
            return n + ' zwiespältig';
        }).join(' · ');
        return el('details', { className: 'akte bande-block' },
            el('summary', null, el('span', { className: 'akte-wort', text: 'Beziehungen' }), ' ', el('span', { className: 'akte-inhalt', text: kurz })),
            K.bandeListe(gruppen));
    }

    /** Fertigkeiten als Liste mit Balken (Stufe 0–20) und Leidenschaft. */
    function fertigkeiten(p) {
        if (!p.skills.length) return null;
        var liste = el('ul', { className: 'fertigkeiten' });
        p.skills.forEach(function (s) {
            var stufe = K.leidenschaft(s.passion);
            var level = s.level === null ? 0 : Math.max(0, Math.min(20, s.level));
            var zeile = el('li', { className: 'fertigkeit' + (s.disabled ? ' fertigkeit-gesperrt' : '') + (stufe ? ' fertigkeit-leidenschaft-' + stufe : '') },
                el('span', { className: 'fertigkeit-name' }, K.begriff(s.name, wikiAkten)),
                el('span', { className: 'fertigkeit-balken', 'aria-hidden': 'true' },
                    el('span', { className: 'fertigkeit-fuellung', 'data-wert': String(level) })),
                el('span', { className: 'fertigkeit-wert', text: s.disabled ? 'gesperrt' : (s.level === null ? '–' : String(s.level)) }),
                el('span', { className: 'fertigkeit-flamme', title: s.passion || '', text: stufe === 2 ? '▲▲' : (stufe === 1 ? '▲' : '') }));
            if (stufe && s.passion) zeile.setAttribute('aria-label', s.name + ': ' + (s.disabled ? 'gesperrt' : 'Stufe ' + s.level) + ', ' + s.passion);
            liste.appendChild(zeile);
        });
        // Aufklappbar und beim Laden zu, damit die Akten kürzer werden (Nutzer, 2.12.2026).
        var besteListe = p.skills.filter(function (s) { return !s.disabled && s.level !== null; })
            .sort(function (a, b) { return b.level - a.level; }).slice(0, 3)
            .map(function (s) { return s.name + ' ' + s.level; });
        return el('details', { className: 'akte fertigkeiten-block' },
            el('summary', null, el('span', { className: 'akte-wort', text: 'Fertigkeiten' }), ' ',
                el('span', { className: 'akte-inhalt', text: besteListe.length ? 'beste: ' + besteListe.join(', ') : p.skills.length + ' Werte' })),
            el('div', null,
                liste,
                el('p', { className: 'fertigkeiten-legende', text: '▲ Interesse · ▲▲ Leidenschaft' })));
    }

    /** Balken nach dem Einhängen setzen (Breite aus data-wert, ohne Inline-HTML). */
    function setzeBalken(wurzelKnoten) {
        wurzelKnoten.querySelectorAll('.fertigkeit-fuellung').forEach(function (f) {
            f.style.width = (Number(f.getAttribute('data-wert')) / 20 * 100) + '%';
        });
        wurzelKnoten.querySelectorAll('.stimmung-fuellung').forEach(function (f) {
            f.style.width = Number(f.getAttribute('data-wert')) + '%';
        });
    }

    /** Aufklappbare Akte: Lebenslauf (Kindheit, Erwachsenenalter). */
    function akte(p, extraKlasse) {
        var abschnitte = [['Kindheit', p.childhood], ['Erwachsenenalter', p.adulthood]].filter(function (a) { return a[1]; });
        if (!abschnitte.length) return null;
        var inhalt = el('div', { className: 'lebenslauf' });
        abschnitte.forEach(function (a) {
            inhalt.appendChild(el('h4', { className: 'merkmale-titel' }, a[0] + (a[1].title ? ': ' : ''), a[1].title ? el('span', { className: 'lebenslauf-titel', text: a[1].title }) : null));
            a[1].description.forEach(function (absatz) { inhalt.appendChild(el('p', { text: absatz })); });
        });
        return el('details', { className: 'akte' + (extraKlasse ? ' ' + extraKlasse : '') },
            el('summary', null, el('span', { className: 'akte-wort', text: 'Akte' }), ' ', el('span', { className: 'akte-inhalt', text: 'Lebenslauf' })),
            inhalt);
    }

    function stempel(p) {
        var reihe = el('ul', { className: 'stempel-reihe' });
        if (p.statusLabel && p.statusLabel !== 'in der Kolonie' && p.statusLabel !== 'verstorben') {
            reihe.appendChild(el('li', { className: 'stempel stempel-unterwegs', text: p.statusLabel }));
        }
        // Kein Stempel „Zuschauerfigur“: trifft auf fast alle zu (Nutzer, 2.12.2026).
        return reihe.childNodes.length ? reihe : null;
    }

    /** Personalakte eines Kolonisten. */
    function karte(p) {
        var zeilen = [];
        var voll = K.vollerName(p);
        if (voll) zeilen.push(['Name', voll]);
        if (p.genderLabel) zeilen.push(['Geschlecht', p.genderLabel]);
        var alter = K.alterText(p);
        if (alter) zeilen.push(['Biologisches Alter', alter]);
        if (p.xenotype) zeilen.push(['Xenotyp', K.begriff(p.xenotype, wikiAkten)]);
        if (p.mood !== null) zeilen.push(['Stimmung', stimmungWert(p.mood)]);
        var tage = K.tageText(p.daysAsColonist);
        if (tage) zeilen.push(['In der Kolonie', tage]);
        if (p.traits.length) zeilen.push(['Eigenschaften', K.begriffe(p.traits, wikiAkten)]);
        var gesundheit = gesundheitText(p);
        if (gesundheit) zeilen.push(['Gesundheit', gesundheit]);
        if (p.weapon) zeilen.push(['Waffe', K.begriff(p.weapon, wikiAkten)]);
        if (p.apparel.length) zeilen.push(['Kleidung', K.begriffe(p.apparel, wikiAkten)]);
        var bandeTeil = bande(p);
        var beziehungen = bandeTeil ? null : beziehungenText(p);
        if (beziehungen) zeilen.push(['Beziehungen', beziehungen]);
        var abschuesse = abschuesseText(p);
        if (abschuesse) zeilen.push(['Getötet', abschuesse]);
        var formular = el('dl', { className: 'formular' });
        zeilen.forEach(function (z, i) { formular.appendChild(formularZeile(i + 1, z[0], z[1])); });

        // Angaben aufklappbar und beim Laden zu, damit auch 20 und mehr
        // Kolonisten übersichtlich bleiben (Nutzer, 2.12.2026). Im Titel das Wichtigste.
        var kurz = [];
        if (p.ageBiological !== null) kurz.push(p.ageBiological + (p.ageBiological === 1 ? ' Jahr' : ' Jahre'));
        if (p.mood !== null) kurz.push('Stimmung ' + Math.max(0, Math.min(100, Math.round(p.mood))) + ' %');
        if (tage) kurz.push(tage + ' dabei');
        var angaben = zeilen.length ? el('details', { className: 'akte angaben-block' },
            el('summary', null, el('span', { className: 'akte-wort', text: 'Angaben' }), ' ',
                el('span', { className: 'akte-inhalt', text: kurz.join(' · ') || zeilen.length + ' Zeilen' })),
            el('div', null, formular)) : null;

        // Klick auf den Namen klappt alle Teile der Akte auf bzw. wieder zu (Nutzer, 2.12.2026).
        var name = el('button', { type: 'button', className: 'karte-name-knopf', 'aria-expanded': 'false',
            title: 'Alles auf- oder zuklappen', text: p.anzeigeName || p.name });

        var artikel = el('article', { className: 'karte' },
            el('div', { className: 'karte-kopf' },
                el('p', { className: 'karte-formular', 'aria-hidden': 'true', text: 'Personalakte' }),
                stempel(p)),
            el('h3', { className: 'karte-name' }, name),
            p.title ? el('p', { className: 'karte-titel-rolle', text: p.title }) : null,
            angaben,
            bandeTeil,
            fertigkeiten(p),
            akte(p));
        var teile = artikel.querySelectorAll('details');
        if (!teile.length) {
            name.disabled = true;
            name.removeAttribute('title');
            name.removeAttribute('aria-expanded');
            return artikel;
        }
        var alleOffen = function () { return Array.prototype.every.call(teile, function (d) { return d.open; }); };
        name.addEventListener('click', function () {
            var auf = !alleOffen();
            Array.prototype.forEach.call(teile, function (d) { d.open = auf; });
            name.setAttribute('aria-expanded', String(auf));
        });
        Array.prototype.forEach.call(teile, function (d) {
            d.addEventListener('toggle', function () { name.setAttribute('aria-expanded', String(alleOffen())); });
        });
        return artikel;
    }

    /**
     * Grab auf dem Friedhof unter „Wir gedenken“ (Nutzer, 2.12.2026): oben der
     * Grabstein mit Namen und Todestag, darunter der Erdhügel, dann die Angaben.
     * Eigene Zeichnung aus CSS, keine Spielgrafik.
     */
    function gedenkEintrag(p) {
        var zeile = [];
        if (p.title) zeile.push(p.title);
        var alter = K.alterText(p);
        if (alter) zeile.push('biologisches Alter ' + alter);
        var tage = K.tageText(p.daysAsColonist);
        var merkmale = p.traits.slice();
        var abschuesse = abschuesseText(p);
        return el('li', { className: 'tafel grab' },
            el('div', { className: 'grab-bild' },
                el('div', { className: 'grab-stein' },
                    el('p', { className: 'tafel-name', text: p.anzeigeName || p.name }),
                    el('p', { className: 'grab-tod', text: '† ' + (p.diedLabel || 'unbekannt') })),
                el('div', { className: 'grab-erde', 'aria-hidden': 'true' })),
            K.vollerName(p) ? el('p', { className: 'tafel-dienst', text: K.vollerName(p) }) : null,
            zeile.length ? el('p', { className: 'tafel-dienst', text: zeile.join(' · ') }) : null,
            tage ? el('p', { className: 'tafel-feindfahrten', text: tage + ' in der Kolonie' }) : null,
            merkmale.length ? el('p', { className: 'tafel-merkmale' }, K.begriffe(merkmale, wikiAkten)) : null,
            abschuesse ? el('p', { className: 'tafel-merkmale', text: 'Getötet: ' + abschuesse }) : null,
            akte(p, 'akte-tafel'));
    }

    // ------------------------------------------------------- Aufbau

    function zeigeKolonisten(liste) {
        kolonistenZiel.textContent = '';
        document.getElementById('kolonisten-anzahl').textContent = liste.length ? '(' + liste.length + ')' : '';
        if (!liste.length) {
            kolonistenZiel.appendChild(K.hinweis('info', 'Keine Kolonisten im Stand.', 'Die Mod hat keine Kolonisten gemeldet.'));
            return;
        }
        liste.forEach(function (p) { kolonistenZiel.appendChild(karte(p)); });
        setzeBalken(kolonistenZiel);
    }

    function zeigeVerstorbene(liste) {
        var abschnitt = document.getElementById('gedenken');
        verstorbeneZiel.textContent = '';
        abschnitt.hidden = liste.length === 0;
        document.getElementById('sprung-gedenken').hidden = liste.length === 0;
        if (!liste.length) return;
        // Nach Todestag, wenn er bei allen lesbar ist; sonst Reihenfolge der Daten.
        var tage = liste.map(function (p) { return K.rimworldTag(p.diedLabel); });
        if (tage.every(function (t) { return t !== null; })) {
            liste = liste.map(function (p, i) { return { p: p, t: tage[i], i: i }; })
                .sort(function (a, b) { return a.t - b.t || a.i - b.i; })
                .map(function (x) { return x.p; });
        }
        document.getElementById('gedenken-satz').textContent = 'Wir gedenken: ' + liste.map(function (p) { return p.anzeigeName || p.name; }).join(', ') + '.';
        liste.forEach(function (p) { verstorbeneZiel.appendChild(gedenkEintrag(p)); });
    }

    /**
     * Bodycount (Nutzer, 17.12.2026, zuerst „Totenkopfliste“): Rangliste der Kolonisten und
     * Verstorbenen nach Kills, umschaltbar zwischen Menschen und Tieren; je
     * Zeile nur der passende Totenkopf und die Zahl. Quelle sind die Zähler des
     * Spiels (killsHumanlike, killsAnimals).
     */
    var TOTENKOPF = '\u2620\uFE0E';
    var KILL_ARTEN = {
        mensch: { feld: 'menschen', ohne: 'Noch niemand hat einen Menschen getötet.' },
        tier: { feld: 'tiere', ohne: 'Noch niemand hat ein Tier getötet.' }
    };
    var totenkopfEintraege = [];

    function getoetetText(menschen, tiere) {
        var teile = [];
        if (menschen) teile.push(menschen + (menschen === 1 ? ' Mensch' : ' Menschen'));
        if (tiere) teile.push(tiere + (tiere === 1 ? ' Tier' : ' Tiere'));
        return teile.join(' und ');
    }

    function zeigeRangliste(art) {
        var ziel = document.getElementById('totenkopf-liste');
        var feld = KILL_ARTEN[art].feld;
        ziel.textContent = '';
        Array.prototype.forEach.call(document.querySelectorAll('.totenkopf-wahl button'), function (k) {
            k.setAttribute('aria-pressed', String(k.getAttribute('data-art') === art));
        });
        var liste = totenkopfEintraege.filter(function (e) { return e[feld] > 0; })
            .sort(function (a, b) { return b[feld] - a[feld] || a.i - b.i; });
        if (!liste.length) {
            ziel.appendChild(el('li', { className: 'totenkopf-leer', text: KILL_ARTEN[art].ohne }));
            return;
        }
        var rang = 0;
        liste.forEach(function (e, i) {
            if (i === 0 || liste[i - 1][feld] !== e[feld]) rang = i + 1; // Gleichstand: gleicher Rang
            ziel.appendChild(el('li', { className: 'totenkopf-eintrag' + (rang === 1 ? ' totenkopf-erster' : '') },
                el('span', { className: 'totenkopf-rang', text: rang + '.' }),
                el('span', { className: 'totenkopf-name', text: (e.p.anzeigeName || e.p.name) + (e.tot ? ' †' : '') }),
                el('span', { className: 'totenkopf-wert' },
                    el('span', { className: 'schaedel schaedel-' + art, 'aria-hidden': 'true', text: TOTENKOPF }),
                    el('span', { className: 'totenkopf-zahl', text: String(e[feld]) }))));
        });
    }

    function zeigeBodycount(kolonisten, verstorbene) {
        var abschnitt = document.getElementById('totenkopf');
        var zahl = function (w) { return typeof w === 'number' && w > 0 ? Math.floor(w) : 0; };
        totenkopfEintraege = kolonisten.map(function (p) { return { p: p, tot: false }; })
            .concat(verstorbene.map(function (p) { return { p: p, tot: true }; }))
            .map(function (e, i) { e.menschen = zahl(e.p.killsHumanlike); e.tiere = zahl(e.p.killsAnimals); e.i = i; return e; })
            .filter(function (e) { return e.menschen + e.tiere > 0; });
        var leer = totenkopfEintraege.length === 0;
        abschnitt.hidden = leer;
        document.getElementById('sprung-totenkopf').hidden = leer;
        if (leer) return;
        var summe = totenkopfEintraege.reduce(function (s, e) { s[0] += e.menschen; s[1] += e.tiere; return s; }, [0, 0]);
        document.getElementById('totenkopf-satz').textContent = 'Die Kolonie hat ' + getoetetText(summe[0], summe[1]) +
            ' getötet. Gezählt sind die Kolonisten und Verstorbenen dieser Seite.';
        zeigeRangliste('mensch');
    }

    Array.prototype.forEach.call(document.querySelectorAll('.totenkopf-wahl button'), function (k) {
        k.addEventListener('click', function () { zeigeRangliste(k.getAttribute('data-art')); });
    });

    /** Mods: bei RimWorld nur Namen (ohne die offiziellen Inhalte), bekannte mit Link zu Steam, Reihenfolge wie geliefert. */
    function zeigeMods(mods) {
        var abschnitt = document.getElementById('mods');
        var ziel = document.getElementById('mods-inhalt');
        ziel.textContent = '';
        abschnitt.hidden = mods.length === 0;
        document.getElementById('sprung-mods').hidden = mods.length === 0;
        if (!mods.length) return;
        document.getElementById('mods-anzahl').textContent = '(' + mods.length + ')';
        ziel.appendChild(el('p', { className: 'mods-satz', text: 'Aktiv im Spiel, ohne die offiziellen Inhalte, Reihenfolge der Ladeliste.' }));
        ziel.appendChild(el.apply(null, ['ol', { className: 'mods-liste' }].concat(mods.map(function (m) {
            var link = K.rimworldModLink(m);
            return el('li', null, link
                ? el('a', { href: link, target: '_blank', rel: 'noopener noreferrer', title: 'Im Steam Workshop ansehen', text: m })
                : el('span', { text: m }));
        }))));
    }

    // ------------------------------------------------------- Laden

    function zeige(ergebnisse) {
        var ergebnis = ergebnisse[0];
        var daten = K.normalisiereRimworld(ergebnis.json);
        wikiAkten = daten.wiki;
        var kolonie = null;
        // Keine Beispiel-Kolonie über echten Kolonisten (und umgekehrt).
        if (ergebnisse[1] && !!ergebnisse[1].beispiel === !!ergebnis.beispiel) {
            try { kolonie = K.normalisiereKolonie(ergebnisse[1].json); } catch (e) { kolonie = null; }
        }
        hinweise.textContent = '';
        if (ergebnis.beispiel) hinweise.appendChild(K.beispielHinweis(ergebnis.grund));
        var schema = K.schemaHinweis(daten.schema);
        if (schema) hinweise.appendChild(schema);
        if (K.istAlt(daten.generatedAt)) {
            hinweise.appendChild(K.hinweis('info', 'Länger nicht gespielt.',
                daten.generatedAt
                    ? 'Der letzte Stand ist vom ' + K.formatZeitpunkt(daten.generatedAt) + ' (' + K.formatVorher(daten.generatedAt) + '). Seitdem kann sich in der Kolonie einiges geändert haben.'
                    : 'Wann der Stand erstellt wurde, ist nicht bekannt.'));
        }
        K.nummeriereNamen(daten.colonists, daten.deceased);
        K.loeseBeziehungenAuf(daten.colonists, daten.deceased);
        geflecht = K.rimworldGeflecht(daten);
        zeigeKopf(daten, kolonie);
        wikiKolonie = kolonie ? kolonie.wiki : null;
        zeigeKolonie(kolonie);
        zeigeKolonisten(daten.colonists);
        zeigeVerstorbene(daten.deceased);
        zeigeBodycount(daten.colonists, daten.deceased);
        zeigeMods(kolonie ? kolonie.mods : []);
        seite.hidden = false;
    }

    function lade() {
        hinweise.textContent = '';
        hinweise.appendChild(el('p', { className: 'laedt', text: 'Lade die Personalakten …' }));
        // colony.json ist freiwillig: fehlt sie, bleibt die Kolonie-Karte weg.
        var kolonie = K.ladeDaten('rimworld/colony.json', wurzel).catch(function () { return null; });
        Promise.all([K.ladeDaten('rimworld/pawns.json', wurzel), kolonie]).then(zeige, function (fehler) {
            hinweise.textContent = '';
            seite.hidden = true;
            ['stand-gespeichert', 'stand-veroeffentlicht'].forEach(function (id) {
                document.getElementById(id).textContent = 'unbekannt';
            });
            hinweise.appendChild(K.fehlerHinweis(fehler, lade));
            if (window.console) console.warn('Stream-Kartei:', fehler);
        });
    }

    lade();
})();
