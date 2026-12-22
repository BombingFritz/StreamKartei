/*
 * RimWorld-Unterseite: Statistik der Kolonie aus rimworld/colony.json, Bindungen der Tiere
 * über rimworld/pawns.json. Vorräte und Tiere stehen seit dem 22.12.2026 mit hier (Wunsch des Nutzers).
 */
(function () {
    'use strict';
    var K = window.Kartei;
    var el = K.el;
    var wurzel = new URL('../../', location.href);

    var hinweise = document.getElementById('hinweise');
    var seite = document.getElementById('seite');

    // Links behalten den Beispielmodus.
    [['zur-akten', '../'], ['zur-akten-sprung', '../'], ['zur-akten-fuss', '../'], ['zur-start-fuss', '../../'], ['zum-geflecht', '../geflecht/']].forEach(function (l) {
        var a = document.getElementById(l[0]);
        if (a) a.setAttribute('href', K.mitModus(l[1]));
    });

    // Kolonie und Bewohner stehen seit dem 2.12.2026 oben auf der Hauptseite
    // (Wunsch des Nutzers); hier bleiben Wohlstand, Vorräte, Tiere und Mods.

    function abschnitt(id, sichtbar) {
        document.getElementById(id).hidden = !sichtbar;
        document.getElementById('sprung-' + id).hidden = !sichtbar;
    }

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

    /** Gesamtwert groß, Nahrung in Tagen, darunter je Sorte Stückzahl, Wert und Anteil am Wert als Balken. */
    function zeigeVorraete(v, kolonisten) {
        var ziel = document.getElementById('vorraete-inhalt');
        ziel.textContent = '';
        abschnitt('vorraete', !!v);
        if (!v) return;
        var summe = v.groups.reduce(function (s, g) { return s + (g.value || 0); }, 0);
        ziel.appendChild(el('p', { className: 'wohlstand-gesamt' },
            el('span', { className: 'kennzahl-wert', text: K.formatZahl(Math.round(summe)) }),
            el('span', { className: 'kennzahl-zusatz', text: ' Silber Wert im Lager' })));
        var tage = K.nahrungTage(v.nutrition, kolonisten);
        if (v.nutrition !== null) {
            ziel.appendChild(el('p', { className: 'vorrat-nahrung', text: 'Nährwert ' + K.formatZahl(Math.round(v.nutrition)) +
                (tage !== null ? ': reicht für ' + kolonisten + ' Kolonisten' + ' etwa ' + K.formatZahl(tage) + (tage === 1 ? ' Tag.' : ' Tage.') : '.') }));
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
        abschnitt('tiere', !!k.colonyAnimals && k.colonyAnimals.length > 0);
        if (!k.colonyAnimals) return;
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
        if (!k.colonyAnimals) { abschnitt('stammbaeume', false); return; }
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
        zeigeWohlstand(k.wealth);
        zeigeVorraete(k.supplies, k.colonists);
        zeigeTiere(k, menschen);
        zeigeStammbaeume(k);
        zeigeMods(k.mods);
        seite.hidden = false;
        // Die Abschnitte gibt es erst jetzt: Sprungziel aus der Adresse nachholen (z. B. #tiere).
        var sprungziel = location.hash.length > 1 ? document.getElementById(location.hash.slice(1)) : null;
        if (sprungziel) sprungziel.scrollIntoView();
    }

    function lade() {
        hinweise.textContent = '';
        hinweise.appendChild(el('p', { className: 'laedt', text: 'Lade die Statistik der Kolonie …' }));
        // pawns.json ist freiwillig: fehlt sie, entfallen nur die Bindungen der Tiere.
        var akten = K.ladeDaten('rimworld/pawns.json', wurzel).catch(function () { return null; });
        Promise.all([K.ladeDaten('rimworld/colony.json', wurzel), akten]).then(zeige, function (fehler) {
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
