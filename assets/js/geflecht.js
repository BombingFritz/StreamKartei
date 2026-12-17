/* RimWorld-Unterseite: soziales Geflecht der Kolonie aus rimworld/pawns.json (Nutzer, 17.12.2026). */
(function () {
    'use strict';
    var K = window.Kartei;
    var el = K.el;
    var wurzel = new URL('../../', location.href);

    var hinweise = document.getElementById('hinweise');
    var seite = document.getElementById('seite');

    // Links behalten den Beispielmodus.
    [['zur-akten', '../'], ['zur-akten-sprung', '../'], ['zur-akten-fuss', '../'], ['zur-kolonie-sprung', '../kolonie/'],
        ['zur-kolonie-fuss', '../kolonie/'], ['zur-start-fuss', '../../'], ['zu-vorraeten-sprung', '../vorraete/']].forEach(function (l) {
        var a = document.getElementById(l[0]);
        if (a) a.setAttribute('href', K.mitModus(l[1]));
    });

    function name(p) { return p.name + (p.tot ? ' †' : ''); }

    function abschnitt(id, sichtbar) {
        document.getElementById(id).hidden = !sichtbar;
        document.getElementById('sprung-' + id).hidden = !sichtbar;
    }

    function zeigePaare(paare) {
        var ziel = document.getElementById('paare-liste');
        ziel.textContent = '';
        abschnitt('paare', paare.length > 0);
        paare.forEach(function (p) {
            var ehemals = p.def === 'ExSpouse' || p.def === 'ExLover';
            ziel.appendChild(el('li', { className: 'paar' + (ehemals ? ' paar-ehemals' : '') },
                el('span', { className: 'paar-name', text: name(p.a) }),
                el('span', { className: 'paar-zeichen', 'aria-hidden': 'true', text: ehemals ? '⚮' : '⚭' }),
                el('span', { className: 'paar-name', text: name(p.b) }),
                el('span', { className: 'paar-art', text: p.art })));
        });
    }

    function zeigeFamilien(familien) {
        var ziel = document.getElementById('familien-liste');
        ziel.textContent = '';
        abschnitt('familien', familien.length > 0);
        familien.forEach(function (f, i) {
            var baum = el('div', { className: 'geflecht-blatt stammbaum', role: 'group', 'aria-label': 'Familie ' + (i + 1) });
            f.stufen.forEach(function (stufe, g) {
                var reihe = el('ul', { className: 'stammbaum-reihe', 'aria-label': 'Generation ' + (g + 1) });
                stufe.forEach(function (k) {
                    reihe.appendChild(el('li', { className: 'stammbaum-person' + (k.innen ? '' : ' stammbaum-aussen') + (k.tot ? ' stammbaum-tot' : '') },
                        el('span', { className: 'stammbaum-name', text: name(k) }),
                        k.innen ? null : el('span', { className: 'stammbaum-ort', text: 'außerhalb der Kolonie' }),
                        k.beschriftung.length ? el('span', { className: 'stammbaum-rolle', text: k.beschriftung.join(' · ') }) : null));
                });
                baum.appendChild(reihe);
            });
            ziel.appendChild(baum);
        });
    }

    var ARTEN = {
        'freunde': 'Freunde',
        'einseitig-freund': 'einseitig',
        'gemischt': 'zwiespältig',
        'einseitig-rivale': 'einseitig',
        'rivalen': 'Rivalen'
    };

    function meinung(w) {
        if (w === null) return 'neutral';
        return (w > 0 ? '+' : w < 0 ? '−' : '') + Math.abs(w);
    }

    function zeigeFreunde(beziehungen, grenzen) {
        var ziel = document.getElementById('freunde-liste');
        ziel.textContent = '';
        abschnitt('freunde', beziehungen.length > 0);
        document.getElementById('freunde-satz').textContent = 'Meinung voneinander, wie im Spiel von −100 bis +100. Freund ab +' +
            grenzen.friend + ', Rivale ab −' + Math.abs(grenzen.rival) + '. Nur Lebende.';
        beziehungen.forEach(function (b) {
            var gut = b.art === 'freunde' || b.art === 'einseitig-freund';
            var klasse = gut ? 'freund' : b.art === 'gemischt' ? 'gemischt' : 'rivale';
            ziel.appendChild(el('li', { className: 'freunde-eintrag freunde-' + klasse },
                el('span', { className: 'freunde-art', text: ARTEN[b.art] }),
                el('span', { className: 'freunde-paar', text: b.a.name + ' und ' + b.b.name }),
                el('span', { className: 'freunde-meinung' },
                    el('span', { text: b.a.name + ' → ' + b.b.name + ': ' + meinung(b.ab) }),
                    el('span', { text: b.b.name + ' → ' + b.a.name + ': ' + meinung(b.ba) }))));
        });
    }

    function zeige(ergebnis) {
        var daten = K.normalisiereRimworld(ergebnis.json);
        hinweise.textContent = '';
        if (ergebnis.beispiel) hinweise.appendChild(K.beispielHinweis(ergebnis.grund));
        var schema = K.schemaHinweis(daten.schema);
        if (schema) hinweise.appendChild(schema);
        if (K.istAlt(daten.generatedAt)) {
            hinweise.appendChild(K.hinweis('info', 'Länger nicht gespielt.',
                daten.generatedAt
                    ? 'Der letzte Stand ist vom ' + K.formatZeitpunkt(daten.generatedAt) + ' (' + K.formatVorher(daten.generatedAt) + ').'
                    : 'Wann der Stand erstellt wurde, ist nicht bekannt.'));
        }
        K.setzeMeldung(null, daten.generatedAt, daten.publishedAt);
        if (daten.gameVersion) {
            document.getElementById('stand-version').textContent = daten.gameVersion;
            document.getElementById('stand-version-zeile').hidden = false;
        }
        K.nummeriereNamen(daten.colonists, daten.deceased);
        var g = K.rimworldGeflecht(daten);
        if (!g.vorhanden) {
            hinweise.appendChild(K.hinweis('info', 'Noch kein Geflecht.', 'Der aktuelle Stand enthält die Beziehungen noch nicht. Sie erscheinen, sobald die Mod sie mitschickt.'));
            seite.hidden = true;
            return;
        }
        zeigePaare(g.paare);
        zeigeFamilien(g.familien);
        zeigeFreunde(g.beziehungen, g.grenzen);
        if (!g.paare.length && !g.familien.length && !g.beziehungen.length) {
            hinweise.appendChild(K.hinweis('info', 'Noch keine engen Bande.', 'In der Kolonie gibt es noch keine Paare, Verwandten, Freunde oder Rivalen.'));
        }
        seite.hidden = false;
    }

    function lade() {
        hinweise.textContent = '';
        hinweise.appendChild(el('p', { className: 'laedt', text: 'Lade das Geflecht der Kolonie …' }));
        K.ladeDaten('rimworld/pawns.json', wurzel).then(zeige).catch(function (fehler) {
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
