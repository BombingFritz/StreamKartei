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

    // ------------------------------------------------------- Organigramm (Nutzer, 22.12.2026)

    var orga = null;          // { plan, geflecht }
    var gewaehlt = null;      // Kennung der angetippten Person
    var gezeichneteBreite = 0;

    /** SVG-Element; Texte nur per textContent. */
    function svg(tag, eigenschaften, text) {
        var knoten = document.createElementNS('http://www.w3.org/2000/svg', tag);
        Object.keys(eigenschaften || {}).forEach(function (k) { knoten.setAttribute(k, String(eigenschaften[k])); });
        if (text !== undefined) knoten.textContent = text;
        return knoten;
    }

    /** Eigene, schlichte Zeichen um den Nullpunkt, etwa 20 Einheiten hoch. */
    var ZEICHEN = {
        herz: [['path', { d: 'M0 9 C-14 -1 -9 -10 -4.5 -10 C-2 -10 0 -8 0 -6 C0 -8 2 -10 4.5 -10 C9 -10 14 -1 0 9 Z', 'class': 'z-herz' }]],
        ringe: [['circle', { cx: -4.5, cy: 0, r: 6.5, 'class': 'z-ring' }], ['circle', { cx: 4.5, cy: 0, r: 6.5, 'class': 'z-ring' }]],
        totenkopf: [['path', { d: 'M0 -11 C-7 -11 -10 -6 -10 -1.5 C-10 2 -8 4 -5.5 5 L-5.5 10 L5.5 10 L5.5 5 C8 4 10 2 10 -1.5 C10 -6 7 -11 0 -11 Z', 'class': 'z-schaedel' }],
            ['circle', { cx: -4, cy: -1.5, r: 2.6, 'class': 'z-loch' }], ['circle', { cx: 4, cy: -1.5, r: 2.6, 'class': 'z-loch' }],
            ['path', { d: 'M0 1.8 L-1.4 4.4 L1.4 4.4 Z', 'class': 'z-loch' }], ['path', { d: 'M-2 6.5 V10 M2 6.5 V10', 'class': 'z-zahn' }]]
    };

    function zeichenFuer(l) {
        var z = [];
        if (l.paar) z.push('herz');
        if (l.paar === 'Spouse') z.push('ringe');
        if (l.totenkopf) z.push('totenkopf');
        return z;
    }

    /** Gruppe mit einem oder mehreren Zeichen nebeneinander auf Papiergrund. */
    function zeichenGruppe(namen, x, y) {
        var breite = 26 * namen.length;
        var g = svg('g', { transform: 'translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ')' });
        g.appendChild(svg('rect', { x: -breite / 2 - 1, y: -14, width: breite + 2, height: 28, rx: 14, 'class': 'z-grund' }));
        namen.forEach(function (n, i) {
            var teil = svg('g', { transform: 'translate(' + (26 * i - breite / 2 + 13) + ' 0)' });
            ZEICHEN[n].forEach(function (f) { teil.appendChild(svg(f[0], f[1])); });
            g.appendChild(teil);
        });
        return g;
    }

    function dicke(staerke) { return Math.max(1.5, Math.min(11, staerke / 7)); }

    function farbe(l, vonA) {
        if (l.art === 'gemischt') return (vonA ? l.ab : l.ba) > 0 ? 'freund' : 'feind';
        return l.art === 'neutral' ? 'neutral' : /freund/.test(l.art) ? 'freund' : 'feind';
    }

    function abstandZurLinie(x, y, p, q) {
        var dx = q.x - p.x, dy = q.y - p.y;
        var t = Math.max(0, Math.min(1, ((x - p.x) * dx + (y - p.y) * dy) / (dx * dx + dy * dy || 1)));
        return Math.hypot(p.x + t * dx - x, p.y + t * dy - y);
    }

    function zeichne() {
        var ziel = document.getElementById('orga-bild');
        var breite = Math.floor(ziel.clientWidth);
        if (!orga || !breite) return;
        gezeichneteBreite = breite;
        var personen = orga.plan.personen, linien = orga.plan.linien, n = personen.length;
        // Breit: Kreis, Namen außen daneben. Reicht der Platz dafür nicht: hochkant in zwei
        // gewölbten Reihen, die Namen am Rand über bzw. unter den Punkten.
        var laengster = personen.reduce(function (m, p) { return Math.max(m, p.name.length); }, 0);
        var rx = Math.min(breite / 2 - laengster * 9 - 26, 330);
        var schmal = rx < 170;
        if (schmal) rx = breite / 2 - 14;
        var ry = Math.max(170, schmal ? n * 24 : Math.min(290, rx));
        var hoehe = 2 * (ry + 42);
        var mx = breite / 2, my = hoehe / 2;
        var orte = {};
        personen.forEach(function (p, i) {
            var w = -Math.PI / 2 + 2 * Math.PI * i / n;
            var c = Math.cos(w), s = Math.sin(w);
            if (schmal) {
                // Gleicher Zeilenabstand, damit sich die Namen nicht überlappen
                s = 4 * Math.min(i, n - i) / n - 1;
                c = Math.abs(c) < 0.01 ? 0 : (c < 0 ? -1 : 1) * (1 - 0.6 * s * s);
            }
            orte[p.id] = { x: mx + rx * c, y: my + ry * s, c: c, s: s };
        });

        var bild = svg('svg', { width: breite, height: hoehe, viewBox: '0 0 ' + breite + ' ' + hoehe, role: 'group',
            'aria-label': 'Organigramm der Kolonie. Eine Person wählen, um ihre Beziehungen zu lesen.' });
        var ebeneLinien = svg('g', { 'aria-hidden': 'true' });
        var ebeneZeichen = svg('g', { 'aria-hidden': 'true' });
        var belegt = [];
        linien.slice().sort(function (a, b) { return a.staerke - b.staerke; }).forEach(function (l) {
            var a = orte[l.a.id], b = orte[l.b.id];
            var mitteX = (a.x + b.x) / 2, mitteY = (a.y + b.y) / 2;
            var g = svg('g', { 'class': 'orga-linie', 'data-a': l.a.id, 'data-b': l.b.id });
            var strecke = function (x1, y1, x2, y2, f) {
                g.appendChild(svg('line', { x1: x1.toFixed(1), y1: y1.toFixed(1), x2: x2.toFixed(1), y2: y2.toFixed(1),
                    'class': 'orga-' + f, 'stroke-width': dicke(l.staerke).toFixed(1) }));
            };
            if (l.art === 'gemischt') {
                // Zwiespältig: jede Hälfte in der Farbe der Meinung der Person an diesem Ende
                strecke(a.x, a.y, mitteX, mitteY, farbe(l, true));
                strecke(mitteX, mitteY, b.x, b.y, farbe(l, false));
            } else strecke(a.x, a.y, b.x, b.y, farbe(l, true));
            ebeneLinien.appendChild(g);

            var zeichen = zeichenFuer(l);
            if (!zeichen.length) return;
            // Platz auf der Linie suchen: nicht auf anderen Zeichen, möglichst nicht auf fremden Linien
            var bester = null;
            for (var schritt = 0; schritt <= 16; schritt++) {
                var t = 0.5 + (schritt % 2 ? 1 : -1) * Math.ceil(schritt / 2) * 0.03;
                var x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
                var zuZeichen = belegt.reduce(function (m, o) { return Math.min(m, Math.hypot(o.x - x, o.y - y)); }, 60);
                var zuLinien = linien.reduce(function (m, o) { return o === l ? m : Math.min(m, abstandZurLinie(x, y, orte[o.a.id], orte[o.b.id])); }, 18);
                var wert = zuZeichen + zuLinien;
                if (!bester || wert > bester.wert + 1) bester = { x: x, y: y, wert: wert };
            }
            belegt.push(bester);
            var zg = zeichenGruppe(zeichen, bester.x, bester.y);
            zg.setAttribute('class', 'orga-zeichen');
            zg.setAttribute('data-a', l.a.id);
            zg.setAttribute('data-b', l.b.id);
            ebeneZeichen.appendChild(zg);
        });
        bild.appendChild(ebeneLinien);
        bild.appendChild(ebeneZeichen);

        personen.forEach(function (p, i) {
            var o = orte[p.id];
            var mitte = Math.abs(o.c) < 0.15;
            var anker = mitte ? 'middle' : (o.c < 0) === schmal ? 'start' : 'end';
            var tx = mitte ? o.x : schmal ? (o.c < 0 ? 2 : breite - 2) : o.x + (o.c < 0 ? -16 : 16);
            var ty = !mitte && !schmal ? o.y + 5 : o.s <= 0.01 ? o.y - 16 : o.y + 26;
            // Sehr lange Namen kürzen, wenn sich links und rechts sonst treffen; ganz steht der Name in der Auswahl.
            var platz = schmal && !mitte ? Math.max(Math.floor((breite / 2 - 6) / 7.9), Math.floor((breite - 12) / 7.9) - personen[(n - i) % n].name.length) : Infinity;
            var kurz = p.name.length > platz ? p.name.slice(0, platz - 1) + '…' : p.name;
            var g = svg('g', { 'class': 'orga-person', 'data-id': p.id, role: 'button', tabindex: '0', 'aria-label': p.name, 'aria-pressed': 'false' });
            g.appendChild(svg('circle', { cx: o.x, cy: o.y, r: 22, 'class': 'orga-treffer' }));
            g.appendChild(svg('circle', { cx: o.x, cy: o.y, r: 9, 'class': 'orga-punkt' }));
            g.appendChild(svg('text', { x: tx, y: ty, 'text-anchor': anker }, kurz));
            g.addEventListener('click', function () { waehle(gewaehlt === p.id ? null : p.id); });
            g.addEventListener('keydown', function (e) {
                if (e.key !== 'Enter' && e.key !== ' ') return;
                e.preventDefault();
                waehle(gewaehlt === p.id ? null : p.id);
            });
            bild.appendChild(g);
        });

        ziel.classList.toggle('orga-schmal', schmal);
        ziel.textContent = '';
        ziel.appendChild(bild);
        hebeHervor();
    }

    /** Linien der gewählten Person hervorheben, alles andere verblassen lassen. */
    function hebeHervor() {
        var ziel = document.getElementById('orga-bild');
        var verbunden = {};
        verbunden[gewaehlt] = true;
        Array.prototype.forEach.call(ziel.querySelectorAll('[data-a]'), function (l) {
            var a = l.getAttribute('data-a'), b = l.getAttribute('data-b');
            var dabei = gewaehlt === null || a === gewaehlt || b === gewaehlt;
            l.classList.toggle('orga-blass', !dabei);
            if (dabei) { verbunden[a] = true; verbunden[b] = true; }
        });
        Array.prototype.forEach.call(ziel.querySelectorAll('.orga-person'), function (g) {
            var id = g.getAttribute('data-id');
            g.classList.toggle('orga-gewaehlt', id === gewaehlt);
            g.classList.toggle('orga-blass', gewaehlt !== null && !verbunden[id]);
            g.setAttribute('aria-pressed', String(id === gewaehlt));
        });
    }

    function waehle(id) {
        gewaehlt = id;
        hebeHervor();
        var ziel = document.getElementById('orga-person');
        ziel.textContent = '';
        var p = orga.plan.personen.filter(function (x) { return x.id === id; })[0];
        if (!p) {
            ziel.appendChild(el('p', { className: 'geflecht-satz', text: 'Tippe auf eine Person, um nur ihre Linien zu sehen und ihre Beziehungen zu lesen.' }));
            return;
        }
        ziel.appendChild(el('h3', { className: 'orga-name', text: p.name }));
        var gruppen = K.rimworldBande(orga.geflecht, id);
        ziel.appendChild(gruppen.length ? K.bandeListe(gruppen) : el('p', { className: 'geflecht-satz', text: 'Noch keine engen Bande.' }));
    }

    function zeigeLegende(grenzen) {
        var ziel = document.getElementById('orga-legende');
        ziel.textContent = '';
        function eintrag(inhalt, text) {
            var bild = svg('svg', { width: 56, height: 28, viewBox: '-28 -14 56 28', 'aria-hidden': 'true' });
            inhalt.forEach(function (k) { bild.appendChild(k); });
            ziel.appendChild(el('li', null, bild, el('span', { text: text })));
        }
        function strich(f, w, x1, x2) { return svg('line', { x1: x1, y1: 0, x2: x2, y2: 0, 'class': 'orga-' + f, 'stroke-width': w }); }
        eintrag([strich('freund', 5, -26, 26)], 'Freundschaft (ab +' + grenzen.friend + ')');
        eintrag([strich('feind', 5, -26, 26)], 'Feindschaft (ab −' + Math.abs(grenzen.rival) + ')');
        eintrag([strich('freund', 5, -26, 0), strich('feind', 5, 0, 26)], 'zwiespältig: einer mag, einer nicht');
        eintrag([strich('freund', 2, -26, -2), strich('freund', 9, 2, 26)], 'je dicker, desto stärker');
        eintrag([zeichenGruppe(['herz'], 0, 0)], 'Liebespaar');
        eintrag([zeichenGruppe(['herz', 'ringe'], 0, 0)], 'verheiratet');
        eintrag([zeichenGruppe(['totenkopf'], 0, 0)], 'schlimme Feindschaft');
    }

    function zeigeOrganigramm(g) {
        orga = { plan: K.rimworldOrganigramm(g), geflecht: g };
        abschnitt('organigramm', orga.plan.linien.length > 0);
        if (!orga.plan.linien.length) return;
        zeigeLegende(g.grenzen);
        waehle(null);
    }

    var warteAufGroesse = null;
    window.addEventListener('resize', function () {
        clearTimeout(warteAufGroesse);
        warteAufGroesse = setTimeout(function () {
            if (document.getElementById('orga-bild').clientWidth !== gezeichneteBreite) zeichne();
        }, 150);
    });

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
        zeigeOrganigramm(g);
        if (!g.paare.length && !g.familien.length && !g.beziehungen.length) {
            hinweise.appendChild(K.hinweis('info', 'Noch keine engen Bande.', 'In der Kolonie gibt es noch keine Paare, Verwandten, Freunde oder Rivalen.'));
        }
        seite.hidden = false;
        zeichne(); // erst jetzt steht die Breite fest
    }

    function lade() {
        hinweise.textContent = '';
        hinweise.appendChild(el('p', { className: 'laedt', text: 'Lade das Geflecht der Kolonie …' }));
        K.ladeDaten('rimworld/pawns.json', wurzel).then(zeige, function (fehler) {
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
