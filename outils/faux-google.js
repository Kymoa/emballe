// Fait tourner le vrai google/Code.gs sur le PC, avec un faux Google Sheets en mémoire.
// Sert aux tests et à l'essai local. Rien ici n'est envoyé en ligne.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');

// Google Sheets transforme ce qu'on écrit : une formule est calculée, un nombre devient un nombre.
// Le faux fait pareil, pour que les tests attrapent ces pièges.
function commeSheets(valeur) {
  if (typeof valeur !== 'string') return valeur;
  if (/^[=+]/.test(valeur)) return '#FORMULE!';
  if (valeur.trim() !== '' && !Number.isNaN(Number(valeur))) return Number(valeur);
  if (valeur.length > 50000) throw new Error('Plus de 50 000 caractères dans une case');
  return valeur;
}

class Feuille {
  constructor(nom) { this.nom = nom; this.cases = []; this.masquee = false; }
  appendRow(ligne) { this.cases.push(ligne.map(commeSheets)); return this; }
  deleteRow(n) {
    if (n < 1 || n > this.cases.length) throw new Error('Ligne hors du tableau : ' + n);
    this.cases.splice(n - 1, 1);
  }
  getDataRange() { return { getValues: () => this.cases.map((l) => l.slice()) }; }
  getRange(l, c) { return { setValue: (v) => { this.cases[l - 1][c - 1] = commeSheets(v); } }; }
  setFrozenRows() {}
  hideSheet() { this.masquee = true; }
}

function creerGoogle() {
  const feuilles = new Map();
  const cache = new Map();
  const etat = { verrouPris: false, verrouRefuse: false, ecrituresValidees: 0 };

  const contexte = vm.createContext({
    console: { error() {}, warn() {}, log() {} },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ({
        getSheetByName: (nom) => feuilles.get(nom) || null,
        insertSheet: (nom) => { const f = new Feuille(nom); feuilles.set(nom, f); return f; },
      }),
      flush: () => { if (etat.verrouPris) etat.ecrituresValidees++; },
    },
    LockService: {
      getScriptLock: () => ({
        tryLock: () => { if (etat.verrouRefuse || etat.verrouPris) return false; etat.verrouPris = true; return true; },
        releaseLock: () => { etat.verrouPris = false; },
      }),
    },
    CacheService: {
      getScriptCache: () => ({ get: (k) => cache.get(k) ?? null, put: (k, v) => { cache.set(k, v); } }),
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (contenu) => ({ contenu, setMimeType() { return this; } }),
    },
    Utilities: { getUuid: () => crypto.randomUUID() },
  });

  const source = fs.readFileSync(path.join(__dirname, '..', 'google', 'Code.gs'), 'utf8');
  vm.runInContext(source, contexte, { filename: 'Code.gs' });

  return {
    etat, feuilles, cache,
    poster: (corps) => vm.runInContext('doPost', contexte)({ postData: { contents: corps } }).contenu,
    demander(action, donnees = {}) { return JSON.parse(this.poster(JSON.stringify({ action, ...donnees }))); },
    ouvrir: () => vm.runInContext('doGet', contexte)().contenu,
    installer: () => vm.runInContext('installer', contexte)(),
  };
}

module.exports = { creerGoogle };
