#!/usr/bin/env node
/*
 * Versionskennung der Skripte und Gestaltung („?v=…“ in allen Seiten).
 * Sie ist ein kurzer Prüfwert über assets/js/*.js und assets/css/*.css.
 * Ändert sich eine dieser Dateien, ändert sich die Adresse, und der Browser
 * lädt alle Teile neu, statt alte und neue zu mischen (Nutzer, 22.12.2026).
 *   node tools/stand.js           → Kennung in allen Seiten setzen
 *   node tools/stand.js --pruefen → nur prüfen (Exit-Code 1 bei Abweichung)
 * Kein Build-Schritt: die Seiten bleiben, wie sie im Repository liegen.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const WURZEL = path.resolve(__dirname, '..');

function dateien(ordner, endung) {
    const voll = path.join(WURZEL, ordner);
    return fs.readdirSync(voll).filter(n => n.endsWith(endung)).sort().map(n => path.join(voll, n));
}

/** Prüfwert über alle Skripte und Stile, 10 Zeichen. */
function stand() {
    const hash = crypto.createHash('sha256');
    for (const datei of dateien('assets/js', '.js').concat(dateien('assets/css', '.css'))) {
        hash.update(path.relative(WURZEL, datei).replace(/\\/g, '/'));
        hash.update('\0');
        hash.update(fs.readFileSync(datei, 'utf8').replace(/\r\n/g, '\n'));
        hash.update('\0');
    }
    return hash.digest('hex').slice(0, 10);
}

/** Alle Seiten (index.html), ohne Beispieldaten und .git. */
function seiten(ordner = WURZEL, liste = []) {
    for (const eintrag of fs.readdirSync(ordner, { withFileTypes: true })) {
        if (eintrag.name.startsWith('.') || eintrag.name === 'beispiel' || eintrag.name === 'node_modules') continue;
        const voll = path.join(ordner, eintrag.name);
        if (eintrag.isDirectory()) seiten(voll, liste);
        else if (eintrag.name === 'index.html') liste.push(voll);
    }
    return liste;
}

// Verweise auf eigene Skripte und Stile, mit oder ohne Kennung
const VERWEIS = /((?:src|href)="(?:\.\.\/)*assets\/(?:js|css)\/[\w.-]+\.(?:js|css))(?:\?v=[\w-]*)?"/g;

function setze(inhalt, v) {
    return inhalt.replace(VERWEIS, (m, adresse) => adresse + '?v=' + v + '"');
}

if (require.main === module) {
    const v = stand();
    const nurPruefen = process.argv.includes('--pruefen');
    let abweichend = 0;
    for (const seite of seiten()) {
        const alt = fs.readFileSync(seite, 'utf8');
        const neu = setze(alt, v);
        if (alt === neu) continue;
        abweichend++;
        if (nurPruefen) console.log('Kennung veraltet: ' + path.relative(WURZEL, seite));
        else fs.writeFileSync(seite, neu);
    }
    if (nurPruefen) {
        console.log(abweichend ? 'Bitte „node tools/stand.js“ ausführen (Kennung ' + v + ').' : 'Kennung aktuell: ' + v);
        process.exit(abweichend ? 1 : 0);
    }
    console.log('Kennung ' + v + ' in ' + abweichend + ' Seite(n) gesetzt.');
}

module.exports = { stand, seiten, setze, VERWEIS };
