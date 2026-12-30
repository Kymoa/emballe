// node --test outils/tests.js
const test = require('node:test');
const assert = require('node:assert/strict');
const { creerGoogle } = require('./faux-google.js');

const MAMIE = 'appareil-de-mamie-0001';
const PAPA = 'appareil-de-papa-00002';

function preparer() {
  const google = creerGoogle();
  const lea = google.demander('creer', { prenom: 'Léa', papier: 'baies' }).donnees;
  const vue = google.demander('enregistrerCadeau', { ...lea, cadeau: { nom: 'Un vélo', prix: '200 €', coeur: true } }).donnees;
  return { google, lea, velo: vue.cadeaux[0].id };
}
const reserver = (google, lea, cadeau, nom, appareil) => google.demander('reserver', { id: lea.id, cadeau, nom, appareil });
const voir = (google, lea, appareil) => google.demander('lire', { id: lea.id, appareil }).donnees;

test('créer une liste donne un code public et une clé secrète différents', () => {
  const { google, lea } = preparer();
  assert.match(lea.id, /^L[0-9a-f]{16}$/);
  assert.match(lea.cle, /^K[0-9a-f]{32}$/);
  const vue = voir(google, lea, MAMIE);
  assert.equal(vue.liste.prenom, 'Léa');
  assert.equal(vue.liste.papier, 'baies');
  assert.ok(!JSON.stringify(vue).includes(lea.cle), 'la clé ne doit jamais partir vers un proche');
});

test('deux personnes sur le même cadeau : une seule l’obtient', () => {
  const { google, lea, velo } = preparer();
  assert.equal(reserver(google, lea, velo, 'Mamie', MAMIE).ok, true);
  const second = reserver(google, lea, velo, 'Papa', PAPA);
  assert.equal(second.ok, false);
  assert.equal(second.code, 'deja');
  assert.match(second.message, /Mamie/);
  assert.deepEqual(voir(google, lea, PAPA).cadeaux[0].reserve, { par: 'Mamie', moi: false });
  assert.deepEqual(voir(google, lea, MAMIE).cadeaux[0].reserve, { par: 'Mamie', moi: true });
});

test('demande renvoyée après une coupure : confirmée, sans doublon', () => {
  const { google, lea, velo } = preparer();
  reserver(google, lea, velo, 'Mamie', MAMIE);
  assert.equal(reserver(google, lea, velo, 'Mamie', MAMIE).ok, true);
  assert.equal(google.feuilles.get('Réservations (surprise)').cases.length, 2); // en-tête + une réservation
});

test('seul l’appareil qui a réservé peut annuler', () => {
  const { google, lea, velo } = preparer();
  reserver(google, lea, velo, 'Mamie', MAMIE);
  assert.equal(google.demander('annuler', { id: lea.id, cadeau: velo, appareil: PAPA }).code, 'autre');
  assert.equal(google.demander('annuler', { id: lea.id, cadeau: velo, appareil: MAMIE }).ok, true);
  assert.equal(voir(google, lea, PAPA).cadeaux[0].reserve, null);
  assert.equal(reserver(google, lea, velo, 'Papa', PAPA).ok, true);
});

test('le propriétaire ne reçoit aucun indice de réservation', () => {
  const { google, lea, velo } = preparer();
  const avant = JSON.stringify(google.demander('lire', lea));
  reserver(google, lea, velo, 'Mamie', MAMIE);
  assert.equal(JSON.stringify(google.demander('lire', lea)), avant);
});

test('retirer un cadeau : même réponse pour le propriétaire, réservé ou non', () => {
  const libre = preparer();
  const pris = preparer();
  reserver(pris.google, pris.lea, pris.velo, 'Mamie', MAMIE);
  const a = libre.google.demander('retirerCadeau', { ...libre.lea, cadeau: libre.velo });
  const b = pris.google.demander('retirerCadeau', { ...pris.lea, cadeau: pris.velo });
  assert.deepEqual(a.donnees.cadeaux, []);
  assert.deepEqual(b.donnees.cadeaux, []);
  assert.deepEqual(Object.keys(a.donnees), Object.keys(b.donnees));
  // Libre : il disparaît pour tout le monde. Réservé : la personne qui l'offre est prévenue.
  assert.deepEqual(voir(libre.google, libre.lea, MAMIE).cadeaux, []);
  assert.equal(voir(pris.google, pris.lea, MAMIE).cadeaux[0].retire, true);
});

test('un cadeau retiré peut être remis, mais pas réservé entre-temps', () => {
  const { google, lea, velo } = preparer();
  google.demander('retirerCadeau', { ...lea, cadeau: velo });
  assert.equal(reserver(google, lea, velo, 'Papa', PAPA).code, 'retire');
  assert.equal(google.demander('remettreCadeau', { ...lea, cadeau: velo }).donnees.cadeaux.length, 1);
  assert.equal(reserver(google, lea, velo, 'Papa', PAPA).ok, true);
});

test('sans la bonne clé, impossible de modifier quoi que ce soit', () => {
  const { google, lea, velo } = preparer();
  const autre = google.demander('creer', { prenom: 'Tom' }).donnees;
  for (const cle of [undefined, '', 'Kfaux', autre.cle, { toString: () => lea.cle }]) {
    const acces = { id: lea.id, cle };
    for (const [action, plus] of [
      ['modifier', { prenom: 'Pirate' }], ['supprimer', {}], ['enregistrerCadeau', { cadeau: { nom: 'X' } }],
      ['enregistrerCadeau', { cadeau: { id: velo, nom: 'X' } }], ['retirerCadeau', { cadeau: velo }], ['remettreCadeau', { cadeau: velo }],
    ]) assert.equal(google.demander(action, { ...acces, ...plus }).code, 'cle', action);
  }
  assert.equal(voir(google, lea, MAMIE).cadeaux[0].nom, 'Un vélo');
});

test('la clé d’une liste ne permet pas de toucher aux cadeaux d’une autre', () => {
  const { google, velo } = preparer();
  const tom = google.demander('creer', { prenom: 'Tom' }).donnees;
  assert.equal(google.demander('enregistrerCadeau', { ...tom, cadeau: { id: velo, nom: 'Volé' } }).code, 'retire');
  assert.equal(google.demander('reserver', { id: tom.id, cadeau: velo, nom: 'Papa', appareil: PAPA }).code, 'retire');
});

test('modifier un cadeau réservé garde la réservation', () => {
  const { google, lea, velo } = preparer();
  reserver(google, lea, velo, 'Mamie', MAMIE);
  google.demander('enregistrerCadeau', { ...lea, cadeau: { id: velo, nom: 'Un vélo bleu' } });
  const cadeau = voir(google, lea, PAPA).cadeaux[0];
  assert.equal(cadeau.nom, 'Un vélo bleu');
  assert.equal(cadeau.reserve.par, 'Mamie');
});

test('les textes pièges restent du texte', () => {
  const { google, lea } = preparer();
  for (const nom of ['=IMPORTXML("http://x.fr")', '+33 6', '-5', '@truc', '12', '1e5', '<img src=x onerror=alert(1)>', '1/2']) {
    const vue = google.demander('enregistrerCadeau', { ...lea, cadeau: { nom } }).donnees;
    assert.equal(vue.cadeaux.at(-1).nom, nom);
  }
});

test('les liens dangereux sont refusés, les bons passent', () => {
  const { google, lea } = preparer();
  const essai = (lien) => google.demander('enregistrerCadeau', { ...lea, cadeau: { nom: 'X', lien } });
  for (const lien of ['javascript:alert(1)', 'data:text/html,x', 'ftp://x.fr', 'https://x.fr/"onclick', 'bonjour']) {
    assert.equal(essai(lien).code, 'lien', lien);
  }
  assert.equal(essai('https://www.fnac.com/a123/livre?x=1&y=é').ok, true);
  assert.equal(essai('').ok, true);
});

test('les textes trop longs sont coupés, la liste a un maximum', () => {
  const { google, lea } = preparer();
  const long = google.demander('enregistrerCadeau', { ...lea, cadeau: { nom: '🎁'.repeat(500), note: 'x'.repeat(9999) } }).donnees.cadeaux.at(-1);
  assert.equal(Array.from(long.nom).length, 140);
  assert.equal(long.note.length, 400);
  let derniere;
  for (let i = 0; i < 160; i++) derniere = google.demander('enregistrerCadeau', { ...lea, cadeau: { nom: 'n' + i } });
  assert.equal(derniere.code, 'plein');
});

test('supprimer une liste n’efface que la sienne', () => {
  const { google, lea, velo } = preparer();
  reserver(google, lea, velo, 'Mamie', MAMIE);
  const tom = google.demander('creer', { prenom: 'Tom' }).donnees;
  const livre = google.demander('enregistrerCadeau', { ...tom, cadeau: { nom: 'Livre' } }).donnees.cadeaux[0].id;
  google.demander('enregistrerCadeau', { ...lea, cadeau: { nom: 'Autre' } });
  reserver(google, tom, livre, 'Papa', PAPA);
  assert.equal(google.demander('supprimer', lea).ok, true);
  assert.equal(google.demander('lire', { id: lea.id, appareil: MAMIE }).code, 'absente');
  const reste = voir(google, tom, PAPA);
  assert.equal(reste.cadeaux.length, 1);
  assert.deepEqual(reste.cadeaux[0].reserve, { par: 'Papa', moi: true });
});

test('toute erreur revient en JSON et libère le verrou', () => {
  const { google, lea } = preparer();
  for (const corps of ['', 'pas du json', 'null', '{}', '{"action":"constructor"}', '{"action":"lire"}']) {
    const reponse = JSON.parse(google.poster(corps));
    assert.equal(reponse.ok, false, corps);
    assert.ok(reponse.message);
  }
  assert.equal(google.demander('modifier', { ...lea, prenom: '' }).code, 'prenom');
  assert.equal(google.etat.verrouPris, false);
  google.etat.verrouRefuse = true;
  assert.equal(google.demander('modifier', { ...lea, prenom: 'Léa' }).code, 'occupe');
});

test('une ligne abîmée à la main ne bloque pas les autres listes', () => {
  const { google, lea } = preparer();
  google.feuilles.get('Cadeaux').cases.splice(1, 0, ['', '', 'n’importe quoi']);
  const vue = voir(google, lea, MAMIE);
  assert.equal(vue.cadeaux.length, 1);
  assert.equal(reserver(google, lea, vue.cadeaux[0].id, 'Mamie', MAMIE).ok, true);
});

test('le nombre de listes créées par heure est limité', () => {
  const google = creerGoogle();
  let derniere;
  for (let i = 0; i < 41; i++) derniere = google.demander('creer', { prenom: 'Robot' });
  assert.equal(derniere.code, 'plein');
});

test('installer crée les onglets et masque les réservations', () => {
  const google = creerGoogle();
  google.installer();
  assert.deepEqual([...google.feuilles.keys()], ['Listes', 'Cadeaux', 'Réservations (surprise)']);
  assert.equal(google.feuilles.get('Réservations (surprise)').masquee, true);
  assert.match(google.ouvrir(), /fonctionne/);
});
