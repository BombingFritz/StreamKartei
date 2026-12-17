/* RimWorld-Unterseite: Tiere der Kolonie aus rimworld/colony.json, Bindungen über rimworld/pawns.json. */
(function () {
    'use strict';
    var K = window.Kartei;
    var el = K.el;
    var wurzel = new URL('../../', location.href);

    var hinweise = document.getElementById('hinweise');
    var seite = document.getElementById('seite');

    // Links behalten den Beispielmodus.
    [['zur-akten', '../'], ['zur-akten-sprung', '../'], ['zur-akten-fuss', '../'], ['zur-kolonie-sprung', '../kolonie/'],
        ['zur-kolonie-fuss', '../kolonie/'], ['zur-start-fuss', '../../']].forEach(function (l) {
        var a = document.getElementById(l[0]);
        if (a) a.setAttribute('href', K.mitModus(l[1]));
    });

    function abschnitt(id, sichtbar) {
        document.getElementById(id).hidden = !sichtbar;
        document.getElementById('sprung-' + id).hidden = !sichtbar;
    }

    function alter(t) {
        var teile = [];
        if (t.ageBiological !== null) teile.push(t.ageBiological + (t.ageBiological === 1 ? ' Jahr' : ' Jahre'));
        if (t.lifeStage) teile.push(t.lifeStage);
        return teile.join(', ');
    }

    /** Name eines Elternteils: Tier aus den Listen, sonst „nicht mehr in der Kolonie“. */
    function elternName(id, tiere, verstorbene) {
        if (!id) return null;
        var t = tiere.filter(function (x) { return x.id === id; })[0];
        if (t) return t.name || 'ohne Namen';
        var v = verstorbene.filter(function (x) { return x.id === id; })[0];
        if (v) return (v.name || 'ohne Namen') + ' †';
        return 'nicht mehr in der Kolonie';
    }

    function tierKarte(t, k, menschen) {
        var zeilen = [];
        var kopf = [t.genderLabel, alter(t)].filter(Boolean).join(' · ');
        if (kopf) zeilen.push(['', kopf]);
        // Bindung nur an Figuren, die auf der Seite stehen (Mod #57)
        if (t.bondedWithId && menschen[t.bondedWithId]) zeilen.push(['Gebunden an', menschen[t.bondedWithId]]);
        var mutter = elternName(t.motherId, k.colonyAnimals, k.colonyAnimalsDeceased);
        var vater = elternName(t.fatherId, k.colonyAnimals, k.colonyAnimalsDeceased);
        if (mutter || vater) zeilen.push(['Eltern', 'Mutter: ' + (mutter || 'unbekannt') + ' · Vater: ' + (vater || 'unbekannt')]);
        if (t.trainings.length) zeilen.push(['Training', K.begriffe(t.trainings, k.wiki)]);
        if (t.health.length) {
            var gesundheit = el('span');
            K.fasseGesundheitZusammen(t.health).forEach(function (h, i) {
                if (i) gesundheit.appendChild(document.createTextNode(', '));
                gesundheit.appendChild(K.begriff(h.label, k.wiki));
                gesundheit.appendChild(document.createTextNode((h.part ? ' (' + h.part + ')' : '') + (h.anzahl > 1 ? ' ×' + h.anzahl : '')));
            });
            zeilen.push(['Gesundheit', gesundheit]);
        }
        return el('li', { className: 'tier' },
            el('span', { className: 'tier-name', text: t.name }),
            el.apply(null, ['dl', { className: 'tier-angaben' }].concat(zeilen.map(function (z) {
                return el('div', null, z[0] ? el('dt', { text: z[0] }) : null, el('dd', null, z[1]));
            }))));
    }

    function zeigeTiere(k, menschen) {
        var ziel = document.getElementById('tiere-liste');
        ziel.textContent = '';
        abschnitt('tiere', k.colonyAnimals.length > 0);
        document.getElementById('tiere-anzahl').textContent = k.colonyAnimals.length ? '(' + k.colonyAnimals.length + ')' : '';
        K.tiereNachArt(k.colonyAnimals).forEach(function (art) {
            var blatt = el('div', { className: 'geflecht-blatt tier-art' },
                el('h3', { className: 'tier-art-titel' }, K.begriff(art.species, k.wiki), ' (' + (art.benannt.length + art.unbenannt.length) + ')'));
            if (art.benannt.length) {
                blatt.appendChild(el.apply(null, ['ul', { className: 'tier-liste' }].concat(art.benannt.map(function (t) { return tierKarte(t, k, menschen); }))));
            }
            if (art.unbenannt.length) {
                var geschlechter = {};
                art.unbenannt.forEach(function (t) { var g = t.genderLabel || 'unbekannt'; geschlechter[g] = (geschlechter[g] || 0) + 1; });
                var teile = Object.keys(geschlechter).map(function (g) { return geschlechter[g] + ' ' + g.toLowerCase(); });
                blatt.appendChild(el('p', { className: 'tier-unbenannt', text: (art.benannt.length ? 'Dazu ' : '') + art.unbenannt.length +
                    ' ohne Namen (' + teile.join(', ') + ')' }));
            }
            ziel.appendChild(blatt);
        });
        if (k.colonyAnimalsTruncated) ziel.appendChild(K.hinweis('info', 'Gekürzt.', 'Die Kolonie hat sehr viele Tiere; gezeigt sind höchstens 300, benannte und gebundene zuerst.'));
    }

    function zeigeStammbaeume(k) {
        var ziel = document.getElementById('stammbaeume-liste');
        ziel.textContent = '';
        var familien = K.tierStammbaeume(k.colonyAnimals, k.colonyAnimalsDeceased);
        abschnitt('stammbaeume', familien.length > 0);
        familien.forEach(function (f, i) {
            var baum = el('div', { className: 'geflecht-blatt stammbaum', role: 'group', 'aria-label': 'Stammbaum ' + (i + 1) + ': ' + f.species });
            f.stufen.forEach(function (stufe, g) {
                var reihe = el('ul', { className: 'stammbaum-reihe', 'aria-label': 'Generation ' + (g + 1) });
                stufe.forEach(function (n) {
                    reihe.appendChild(el('li', { className: 'stammbaum-person' + (n.fehlt ? ' stammbaum-aussen' : '') + (n.tot ? ' stammbaum-tot' : '') },
                        el('span', { className: 'stammbaum-name', text: (n.fehlt ? 'unbekannt' : n.name || 'ohne Namen') + (n.tot ? ' †' : '') }),
                        el('span', { className: 'stammbaum-ort', text: n.fehlt ? 'nicht mehr in der Kolonie' : n.species }),
                        n.rollen && n.rollen.length ? el('span', { className: 'stammbaum-rolle', text: n.rollen.join(' · ') }) : null));
                });
                baum.appendChild(reihe);
            });
            ziel.appendChild(baum);
        });
    }

    function zeige(ergebnisse) {
        var ergebnis = ergebnisse[0];
        var k = K.normalisiereKolonie(ergebnis.json);
        // Namen der Kolonisten für Bindungen; keine Beispiel-Akten zu echten Tieren (und umgekehrt).
        var menschen = {};
        if (ergebnisse[1] && !!ergebnisse[1].beispiel === !!ergebnis.beispiel) {
            try {
                var p = K.normalisiereRimworld(ergebnisse[1].json);
                K.nummeriereNamen(p.colonists, p.deceased);
                p.colonists.concat(p.deceased).forEach(function (x) { if (x.id) menschen[x.id] = x.anzeigeName || x.name; });
            } catch (e) { menschen = {}; }
        }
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
        if (!k.colonyAnimals) {
            hinweise.appendChild(K.hinweis('info', 'Noch keine Tierliste.', 'Der aktuelle Stand enthält die Tiere noch nicht. Sie erscheinen, sobald die Mod sie mitschickt.'));
            seite.hidden = true;
            return;
        }
        if (!k.colonyAnimals.length) hinweise.appendChild(K.hinweis('info', 'Keine Tiere.', 'Die Kolonie hat zurzeit keine Tiere.'));
        zeigeTiere(k, menschen);
        zeigeStammbaeume(k);
        seite.hidden = false;
    }

    function lade() {
        hinweise.textContent = '';
        hinweise.appendChild(el('p', { className: 'laedt', text: 'Lade die Tiere der Kolonie …' }));
        var akten = K.ladeDaten('rimworld/pawns.json', wurzel).catch(function () { return null; });
        Promise.all([K.ladeDaten('rimworld/colony.json', wurzel), akten]).then(zeige).catch(function (fehler) {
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
