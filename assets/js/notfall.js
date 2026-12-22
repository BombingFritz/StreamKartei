/*
 * Notfall: Bricht ein Skript der Seite beim Laden ab (etwa weil der Browser
 * nach einer Aktualisierung alte und neue Dateien mischt), zeigt die Seite
 * einen Hinweis mit „Neu laden“ statt leer zu bleiben (Nutzer, 22.12.2026).
 * Läuft als erstes Skript und hängt von nichts ab.
 */
(function () {
    'use strict';
    var gezeigt = false;
    // Nur Fehler aus den eigenen Skripten der Seite, nicht aus Erweiterungen des Browsers.
    function eigen(ort) {
        return typeof ort === 'string' && ort.indexOf('/assets/js/') !== -1;
    }
    window.addEventListener('error', function (e) {
        if (e && eigen(e.filename)) zeige();
    });
    // Fehler beim Aufbau nach dem Laden der Daten (Ladefehler selbst behandeln die Seiten)
    window.addEventListener('unhandledrejection', function (e) {
        if (e && e.reason && eigen(e.reason.stack)) zeige();
    });
    function zeige() {
        if (gezeigt) return;
        var ziel = document.getElementById('hinweise') || document.querySelector('main');
        if (!ziel) return;
        gezeigt = true;
        var box = document.createElement('div');
        box.className = 'hinweis hinweis-fehler';
        box.setAttribute('role', 'alert');
        var titel = document.createElement('strong');
        titel.textContent = 'Die Seite konnte nicht vollständig geladen werden.';
        var satz = document.createElement('span');
        satz.textContent = ' Vermutlich wurde sie gerade aktualisiert und der Browser hat noch alte Teile gespeichert. ';
        var knopf = document.createElement('button');
        knopf.type = 'button';
        knopf.className = 'knopf';
        knopf.textContent = 'Neu laden';
        knopf.addEventListener('click', function () { location.reload(); });
        box.appendChild(titel);
        box.appendChild(satz);
        box.appendChild(knopf);
        ziel.textContent = '';
        ziel.appendChild(box);
    }
})();
