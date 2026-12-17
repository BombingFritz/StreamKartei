/* RimWorld-Unterseite: Statistik der Kolonie aus rimworld/colony.json. */
(function () {
    'use strict';
    var K = window.Kartei;
    var el = K.el;
    var wurzel = new URL('../../', location.href);

    var hinweise = document.getElementById('hinweise');
    var seite = document.getElementById('seite');

    // Links behalten den Beispielmodus.
    [['zur-akten', '../'], ['zur-akten-sprung', '../'], ['zur-akten-fuss', '../'], ['zur-start-fuss', '../../'], ['zum-geflecht', '../geflecht/'], ['zu-vorraeten', '../vorraete/'], ['zu-tieren', '../tiere/']].forEach(function (l) {
        var a = document.getElementById(l[0]);
        if (a) a.setAttribute('href', K.mitModus(l[1]));
    });

    // Kolonie und Bewohner stehen seit dem 2.12.2026 oben auf der Hauptseite
    // (Wunsch des Nutzers); hier bleiben Wohlstand und Mods.

    /** Wohlstand: Gesamtwert groß, darunter die Anteile als Balken. */
    function zeigeWohlstand(w) {
        var abschnitt = document.getElementById('wohlstand');
        var ziel = document.getElementById('wohlstand-inhalt');
        ziel.textContent = '';
        if (!w || w.total === null) { abschnitt.hidden = true; document.getElementById('sprung-wohlstand').hidden = true; return; }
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
        document.getElementById('sprung-wohlstand').hidden = false;
    }

    /** Mods: bei RimWorld nur Namen (ohne die offiziellen Inhalte), Reihenfolge wie geliefert. */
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
        K.setzeMeldung(k.dateLabel, k.generatedAt, k.publishedAt);
        if (k.gameVersion) {
            document.getElementById('stand-version').textContent = k.gameVersion;
            document.getElementById('stand-version-zeile').hidden = false;
        }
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
