/* RimWorld-Unterseite: Statistik der Kolonie aus rimworld/colony.json. */
(function () {
    'use strict';
    var K = window.Kartei;
    var el = K.el;
    var wurzel = new URL('../../', location.href);

    var hinweise = document.getElementById('hinweise');
    var seite = document.getElementById('seite');

    // Links behalten den Beispielmodus.
    [['zur-akten', '../'], ['zur-akten-fuss', '../'], ['zur-start-fuss', '../../']].forEach(function (l) {
        var a = document.getElementById(l[0]);
        if (a) a.setAttribute('href', K.mitModus(l[1]));
    });

    function setzeZeit(id, datum, mitAlter) {
        var dd = document.getElementById(id);
        dd.textContent = '';
        if (!datum) { dd.textContent = 'unbekannt'; return; }
        dd.appendChild(el('time', { datetime: datum.toISOString(), text: K.formatZeitpunkt(datum) }));
        if (mitAlter) dd.appendChild(el('span', { className: 'alter', text: ' (' + K.formatVorher(datum) + ')' }));
    }

    function kennzahl(beschriftung, wert, zusatz) {
        return el('div', { className: 'kennzahl' },
            el('dt', { text: beschriftung }),
            el('dd', null, el('span', { className: 'kennzahl-wert', text: wert }),
                zusatz ? el('span', { className: 'kennzahl-zusatz', text: ' ' + zusatz }) : null));
    }

    function liste(paare) {
        var dl = el('dl', { className: 'kennzahlen kennzahlen-klein' });
        paare.forEach(function (p) { if (p[1] !== null && p[1] !== undefined && p[1] !== '') dl.appendChild(kennzahl(p[0], p[1], p[2])); });
        return dl.childNodes.length ? dl : null;
    }

    function zeigeKolonie(k) {
        var karte = document.getElementById('kolonie-karte');
        karte.textContent = '';
        karte.appendChild(el('p', { className: 'kolonie-name', text: k.colonyName || 'Kolonie ohne Namen' }));
        if (k.factionName) karte.appendChild(el('p', { className: 'kolonie-fraktion', text: k.factionName }));
        if (k.dateLabel) karte.appendChild(el('p', { className: 'kolonie-datum', text: k.dateLabel }));
        var daten = liste([
            ['Erzähler', k.storyteller],
            ['Schwierigkeit', k.difficulty],
            ['Biom', k.biome],
            ['Tage seit der Landung', k.daysPassed !== null ? K.formatZahl(k.daysPassed) : null]
        ]);
        if (daten) karte.appendChild(daten);
    }

    function zeigeBewohner(k) {
        var ziel = document.getElementById('bewohner-inhalt');
        ziel.textContent = '';
        var karma = k.colonyKarma
            ? [k.colonyKarma.value !== null ? K.formatZahl(k.colonyKarma.value) : null, k.colonyKarma.label].filter(Boolean).join(' · ')
            : null;
        var daten = liste([
            ['Kolonisten', k.colonists !== null ? K.formatZahl(k.colonists) : null],
            ['Gefangene', k.prisoners !== null ? K.formatZahl(k.prisoners) : null],
            ['Tiere', k.animals !== null ? K.formatZahl(k.animals) : null],
            ['Verstorbene', k.deceased !== null ? K.formatZahl(k.deceased) : null],
            ['Stimmung im Schnitt', k.averageMood !== null ? K.formatZahl(Math.round(k.averageMood)) : null, '%'],
            ['Karma der Kolonie', karma]
        ]);
        if (daten) ziel.appendChild(daten);
        document.getElementById('bewohner').hidden = !daten;
    }

    /** Wohlstand: Gesamtwert groß, darunter die Anteile als Balken. */
    function zeigeWohlstand(w) {
        var abschnitt = document.getElementById('wohlstand');
        var ziel = document.getElementById('wohlstand-inhalt');
        ziel.textContent = '';
        if (!w || w.total === null) { abschnitt.hidden = true; return; }
        ziel.appendChild(el('p', { className: 'wohlstand-gesamt' },
            el('span', { className: 'kennzahl-wert', text: K.formatZahl(Math.round(w.total)) }),
            el('span', { className: 'kennzahl-zusatz', text: ' Silber Gesamtwert' })));
        var teile = [['Gegenstände', w.items], ['Gebäude', w.buildings], ['Bewohner', w.pawns]].filter(function (t) { return t[1] !== null; });
        if (teile.length) {
            var balken = el('ul', { className: 'wohlstand-teile' });
            teile.forEach(function (t) {
                var anteil = w.total > 0 ? Math.max(0, Math.min(100, t[1] / w.total * 100)) : 0;
                var fuellung = el('span', { className: 'wohlstand-fuellung' });
                fuellung.style.width = anteil.toFixed(1) + '%';
                balken.appendChild(el('li', null,
                    el('span', { className: 'wohlstand-name', text: t[0] }),
                    el('span', { className: 'wohlstand-balken', 'aria-hidden': 'true' }, fuellung),
                    el('span', { className: 'wohlstand-wert', text: K.formatZahl(Math.round(t[1])) + ' (' + Math.round(anteil) + ' %)' })));
            });
            ziel.appendChild(balken);
        }
        abschnitt.hidden = false;
    }

    /** Mods: bei RimWorld nur Namen (ohne die offiziellen Inhalte), Reihenfolge wie geliefert. */
    function zeigeMods(mods) {
        var abschnitt = document.getElementById('mods');
        var ziel = document.getElementById('mods-inhalt');
        ziel.textContent = '';
        abschnitt.hidden = mods.length === 0;
        if (!mods.length) return;
        document.getElementById('mods-anzahl').textContent = '(' + mods.length + ')';
        ziel.appendChild(el('p', { className: 'mods-satz', text: 'Aktiv im Spiel, ohne die offiziellen Inhalte, Reihenfolge der Ladeliste.' }));
        ziel.appendChild(el.apply(null, ['ol', { className: 'mods-liste' }].concat(mods.map(function (m) {
            return el('li', null, el('span', { text: m }));
        }))));
    }

    function zeige(ergebnis) {
        var k = K.normalisiereKolonie(ergebnis.json);
        hinweise.textContent = '';
        if (ergebnis.beispiel) hinweise.appendChild(K.beispielHinweis(ergebnis.grund));
        var schema = K.schemaHinweis(k.schema);
        if (schema) hinweise.appendChild(schema);
        if (K.istAlt(k.generatedAt)) {
            hinweise.appendChild(K.hinweis('info', 'Länger nicht gespielt.',
                k.generatedAt
                    ? 'Der letzte Stand ist vom ' + K.formatZeitpunkt(k.generatedAt) + ' (' + K.formatVorher(k.generatedAt) + ').'
                    : 'Wann der Stand erstellt wurde, ist nicht bekannt.'));
        }
        setzeZeit('stand-gespeichert', k.generatedAt, true);
        setzeZeit('stand-veroeffentlicht', k.publishedAt, false);
        if (k.gameVersion) {
            document.getElementById('stand-version').textContent = k.gameVersion;
            document.getElementById('stand-version-zeile').hidden = false;
        }
        zeigeKolonie(k);
        zeigeBewohner(k);
        zeigeWohlstand(k.wealth);
        zeigeMods(k.mods);
        seite.hidden = false;
    }

    function lade() {
        hinweise.textContent = '';
        hinweise.appendChild(el('p', { className: 'laedt', text: 'Lade die Statistik der Kolonie …' }));
        K.ladeDaten('rimworld/colony.json', wurzel).then(zeige).catch(function (fehler) {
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
