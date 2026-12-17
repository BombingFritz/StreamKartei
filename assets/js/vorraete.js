/* RimWorld-Unterseite: Vorräte der Kolonie aus rimworld/colony.json (Nutzer, 17.12.2026: Summen je Sorte). */
(function () {
    'use strict';
    var K = window.Kartei;
    var el = K.el;
    var wurzel = new URL('../../', location.href);

    var hinweise = document.getElementById('hinweise');
    var seite = document.getElementById('seite');

    // Links behalten den Beispielmodus.
    [['zur-akten', '../'], ['zur-akten-sprung', '../'], ['zur-akten-fuss', '../'], ['zur-kolonie-sprung', '../kolonie/'],
        ['zur-kolonie-fuss', '../kolonie/'], ['zum-geflecht-sprung', '../geflecht/'], ['zur-start-fuss', '../../']].forEach(function (l) {
        var a = document.getElementById(l[0]);
        if (a) a.setAttribute('href', K.mitModus(l[1]));
    });

    /** Gesamtwert groß, Nahrung in Tagen, darunter je Sorte Stückzahl, Wert und Anteil am Wert als Balken. */
    function zeigeVorraete(v, kolonisten) {
        var ziel = document.getElementById('vorraete-inhalt');
        ziel.textContent = '';
        var summe = v.groups.reduce(function (s, g) { return s + (g.value || 0); }, 0);
        ziel.appendChild(el('p', { className: 'wohlstand-gesamt' },
            el('span', { className: 'kennzahl-wert', text: K.formatZahl(Math.round(summe)) }),
            el('span', { className: 'kennzahl-zusatz', text: ' Silber Wert im Lager' })));
        var tage = K.nahrungTage(v.nutrition, kolonisten);
        if (v.nutrition !== null) {
            ziel.appendChild(el('p', { className: 'vorrat-nahrung', text: 'Nährwert ' + K.formatZahl(Math.round(v.nutrition)) +
                (tage !== null ? ': reicht für ' + kolonisten + (kolonisten === 1 ? ' Kolonisten' : ' Kolonisten') + ' etwa ' + K.formatZahl(tage) + (tage === 1 ? ' Tag.' : ' Tage.') : '.') }));
        }
        if (!v.groups.length) {
            ziel.appendChild(el('p', { className: 'vorrat-leer', text: 'Das Lager ist leer.' }));
            return;
        }
        var liste = el('ul', { className: 'wohlstand-teile vorrat-liste' });
        v.groups.forEach(function (g) {
            var anteil = summe > 0 && g.value !== null ? Math.max(0, Math.min(100, g.value / summe * 100)) : 0;
            var fuellung = el('span', { className: 'wohlstand-fuellung' });
            fuellung.style.width = anteil.toFixed(1) + '%';
            liste.appendChild(el('li', { className: 'vorrat-' + g.key },
                el('span', { className: 'wohlstand-name', text: g.label }),
                el('span', { className: 'vorrat-anzahl', text: g.key === 'silver' ? '' : K.formatZahl(g.count) + ' Stück' }),
                el('span', { className: 'wohlstand-balken', 'aria-hidden': 'true' }, fuellung),
                el('span', { className: 'wohlstand-wert', text: g.value !== null ? K.formatZahl(Math.round(g.value)) + ' Silber' : '' })));
        });
        ziel.appendChild(liste);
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
        if (!k.supplies) {
            hinweise.appendChild(K.hinweis('info', 'Noch keine Vorräte.', 'Der aktuelle Stand enthält die Vorräte noch nicht. Sie erscheinen, sobald die Mod sie mitschickt.'));
            seite.hidden = true;
            return;
        }
        zeigeVorraete(k.supplies, k.colonists);
        seite.hidden = false;
    }

    function lade() {
        hinweise.textContent = '';
        hinweise.appendChild(el('p', { className: 'laedt', text: 'Lade die Vorräte der Kolonie …' }));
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
