/**
 * Emballé : le programme qui garde les listes de Noël dans ce Google Sheets.
 *
 * À coller dans Extensions > Apps Script. Le mode d'emploi est dans INSTALLATION.md.
 * La ligne ci-dessous limite le programme à CE fichier : il ne peut pas voir le reste du Drive.
 *
 * @OnlyCurrentDoc
 */

const ONGLETS = {
  listes: { nom: 'Listes', entete: ['Liste', 'Clé du propriétaire', 'Contenu'] },
  cadeaux: { nom: 'Cadeaux', entete: ['Cadeau', 'Liste', 'Contenu'] },
  // Cet onglet est masqué, pour ne pas voir par accident qui t'offre quoi.
  reservations: { nom: 'Réservations (surprise)', entete: ['Cadeau', 'Liste', 'Contenu'], masque: true },
};

const LIMITES = {
  listes: 1000,
  creationsParHeure: 40,
  cadeauxParListe: 150,
  prenom: 40,
  mot: 280,
  nom: 140,
  prix: 30,
  note: 400,
  adresse: 1500,
  tome: 999,
};

const PAPIERS = ['sapins', 'baies', 'rayures', 'etoiles', 'flocons', 'confettis'];

/* ---------- Entrées ---------- */

/** À lancer une fois à la main : crée les onglets et demande l'autorisation. */
function installer() {
  Object.keys(ONGLETS).forEach(ouvrirOnglet);
  SpreadsheetApp.flush();
}

/** Ouvrir l'adresse du programme dans un navigateur affiche cette phrase : c'est le test d'installation. */
function doGet() {
  return ContentService.createTextOutput('Le programme Emballé fonctionne. Copie cette adresse dans config.js.');
}

/** Toutes les demandes du site passent par ici. La réponse est toujours du JSON, même en cas d'erreur. */
function doPost(e) {
  let reponse;
  try {
    const demande = JSON.parse(e.postData.contents);
    if (!Object.prototype.hasOwnProperty.call(ACTIONS, demande.action)) {
      throw refus('inconnu', 'Cette demande n’existe pas.');
    }
    const action = ACTIONS[demande.action];
    const donnees = action.ecrit ? unParUn(function () { return action.faire(demande); }) : action.faire(demande);
    reponse = { ok: true, donnees: donnees };
  } catch (erreur) {
    if (!erreur.code) console.error(erreur && erreur.stack ? erreur.stack : erreur);
    reponse = {
      ok: false,
      code: erreur.code || 'panne',
      message: erreur.code ? erreur.message : 'Le programme a eu un problème. Réessaie dans un instant.',
    };
  }
  return ContentService.createTextOutput(JSON.stringify(reponse)).setMimeType(ContentService.MimeType.JSON);
}

const ACTIONS = {
  creer: { ecrit: true, faire: creerListe },
  lire: { ecrit: false, faire: lireListe },
  modifier: { ecrit: true, faire: modifierListe },
  supprimer: { ecrit: true, faire: supprimerListe },
  enregistrerCadeau: { ecrit: true, faire: enregistrerCadeau },
  retirerCadeau: { ecrit: true, faire: function (d) { return basculerRetrait(d, true); } },
  remettreCadeau: { ecrit: true, faire: function (d) { return basculerRetrait(d, false); } },
  reserver: { ecrit: true, faire: reserver },
  annuler: { ecrit: true, faire: annuler },
  choisirTomes: { ecrit: true, faire: choisirTomes },
};

/* ---------- Le propriétaire ---------- */

function creerListe(d) {
  const cache = CacheService.getScriptCache();
  const recentes = Number(cache.get('creations') || 0);
  if (recentes >= LIMITES.creationsParHeure || lignes('listes').length >= LIMITES.listes) {
    throw refus('plein', 'Trop de listes ont été créées. Réessaie dans une heure.');
  }
  cache.put('creations', String(recentes + 1), 3600);

  const id = 'L' + hasard(16);
  const cle = 'K' + hasard(32);
  ouvrirOnglet('listes').appendRow([id, cle, JSON.stringify(ficheListe(d))]);
  return { id: id, cle: cle };
}

function modifierListe(d) {
  const liste = listeDuProprietaire(d);
  ouvrirOnglet('listes').getRange(liste.ligne, 3).setValue(JSON.stringify(ficheListe(d)));
  return vueProprietaire(trouverListe(d.id));
}

function supprimerListe(d) {
  const liste = listeDuProprietaire(d);
  ['reservations', 'cadeaux'].forEach(function (onglet) {
    const feuille = ouvrirOnglet(onglet);
    // De bas en haut : effacer une ligne décale toutes celles du dessous.
    lignes(onglet).filter(function (l) { return l.b === liste.a; }).reverse()
      .forEach(function (l) { feuille.deleteRow(l.ligne); });
  });
  ouvrirOnglet('listes').deleteRow(liste.ligne);
  return {};
}

function enregistrerCadeau(d) {
  const liste = listeDuProprietaire(d);
  const feuille = ouvrirOnglet('cadeaux');
  const fiche = ficheCadeau(d.cadeau || {});

  if (d.cadeau && d.cadeau.id) {
    const ancien = trouverCadeau(liste.a, d.cadeau.id);
    fiche.retire = Boolean(ancien.contenu.retire);
    // Une page ouverte avant l'arrivée des séries n'envoie pas ce champ : on garde l'ancien.
    if (d.cadeau.serie === undefined) fiche.serie = ancien.contenu.serie || null;
    // Refusé dans tous les cas, réservé ou non : le propriétaire ne doit rien pouvoir en déduire.
    if (Boolean(fiche.serie) !== Boolean(ancien.contenu.serie)) {
      throw refus('type', 'Une idée ne peut pas devenir une série, ni l’inverse. Retire-la et ajoute-la à nouveau.');
    }
    feuille.getRange(ancien.ligne, 3).setValue(JSON.stringify(fiche));
  } else {
    const visibles = cadeauxDe(liste.a).filter(function (c) { return !c.contenu.retire; });
    if (visibles.length >= LIMITES.cadeauxParListe) {
      throw refus('plein', 'Ta liste est pleine : ' + LIMITES.cadeauxParListe + ' cadeaux maximum.');
    }
    feuille.appendRow(['C' + hasard(16), liste.a, JSON.stringify(fiche)]);
  }
  return vueProprietaire(liste);
}

/**
 * Un cadeau retiré n'est pas effacé : s'il était réservé, la personne qui l'offre doit l'apprendre.
 * La réponse est la même dans les deux cas, sinon le propriétaire devinerait la réservation.
 */
function basculerRetrait(d, retire) {
  const liste = listeDuProprietaire(d);
  const cadeau = trouverCadeau(liste.a, d.cadeau);
  cadeau.contenu.retire = retire;
  ouvrirOnglet('cadeaux').getRange(cadeau.ligne, 3).setValue(JSON.stringify(cadeau.contenu));
  return vueProprietaire(liste);
}

/* ---------- Les proches ---------- */

function reserver(d) {
  const liste = trouverListe(d.id);
  const appareil = jeton(d.appareil);
  const par = texte(d.nom, LIMITES.prenom);
  if (!par) throw refus('prenom', 'Écris ton prénom pour réserver.');

  const cadeau = trouverCadeau(liste.a, d.cadeau);
  if (cadeau.contenu.serie) throw refus('recharge', 'Recharge la page pour choisir tes tomes.');
  const deja = (reservationsDe(liste.a)[cadeau.a] || [])[0];
  if (deja && deja.contenu.appareil !== appareil) {
    throw refus('deja', deja.contenu.par + ' vient de réserver ce cadeau.');
  }
  if (!deja) {
    if (cadeau.contenu.retire) throw refus('retire', 'Ce cadeau vient d’être retiré de la liste.');
    ouvrirOnglet('reservations').appendRow([cadeau.a, liste.a, JSON.stringify({ par: par, appareil: appareil })]);
  }
  // Même appareil, même cadeau : c'est une demande renvoyée après une coupure. On confirme sans rien ajouter.
  return vueProche(liste, appareil);
}

function annuler(d) {
  const liste = trouverListe(d.id);
  const appareil = jeton(d.appareil);
  const reservation = (reservationsDe(liste.a)[d.cadeau] || [])[0];
  if (reservation) {
    if (reservation.contenu.tomes) throw refus('recharge', 'Recharge la page pour choisir tes tomes.');
    if (reservation.contenu.appareil !== appareil) {
      throw refus('autre', 'Seule la personne qui a réservé peut annuler, depuis le même appareil.');
    }
    ouvrirOnglet('reservations').deleteRow(reservation.ligne);
  }
  return vueProche(liste, appareil);
}

/**
 * Dans une série, chacun prend ses tomes. Le site envoie seulement ce qui change :
 * une demande envoyée deux fois, ou depuis un vieil onglet, n'efface donc rien d'autre.
 * Tout est vérifié avant d'écrire : si un seul tome est déjà pris, rien n'est enregistré.
 */
function choisirTomes(d) {
  const liste = trouverListe(d.id);
  const appareil = jeton(d.appareil);
  const cadeau = trouverCadeau(liste.a, d.cadeau);
  const serie = cadeau.contenu.serie;
  if (!serie) throw refus('recharge', 'Recharge la page, puis réessaie.');

  const lignesPrises = reservationsDe(liste.a)[cadeau.a] || [];
  const pris = tomesPris(lignesPrises);
  const demandes = numeros(d.prendre);
  const prendre = demandes.filter(function (n) { return !pris[n] || pris[n].appareil !== appareil; });
  const rendre = numeros(d.rendre).filter(function (n) { return demandes.indexOf(n) < 0; });

  if (prendre.length) {
    const par = texte(d.nom, LIMITES.prenom);
    if (!par) throw refus('prenom', 'Écris ton prénom pour réserver.');
    if (cadeau.contenu.retire) throw refus('retire', 'Cette série vient d’être retirée de la liste.');
    const occupe = prendre.find(function (n) { return pris[n]; });
    if (occupe) throw refus('deja', pris[occupe].par + ' vient de réserver le tome ' + occupe + '. Rien n’est enregistré pour l’instant.');
    const horsListe = prendre.find(function (n) { return n < serie.de || (serie.a && n > serie.a); });
    if (horsListe) throw refus('retire', 'Le tome ' + horsListe + ' n’est plus demandé.');
    ouvrirOnglet('reservations').appendRow([cadeau.a, liste.a, JSON.stringify({ par: par, appareil: appareil, tomes: prendre })]);
  }

  // De bas en haut : effacer une ligne décale toutes celles du dessous.
  lignesPrises.slice().reverse().forEach(function (l) {
    if (l.contenu.appareil !== appareil || !l.contenu.tomes) return;
    const gardes = l.contenu.tomes.filter(function (n) { return rendre.indexOf(n) < 0; });
    if (gardes.length === l.contenu.tomes.length) return;
    if (gardes.length) {
      l.contenu.tomes = gardes;
      ouvrirOnglet('reservations').getRange(l.ligne, 3).setValue(JSON.stringify(l.contenu));
    } else {
      ouvrirOnglet('reservations').deleteRow(l.ligne);
    }
  });
  return vueProche(liste, appareil);
}

/** Pour chaque tome réservé : qui l'offre. */
function tomesPris(lignesPrises) {
  const pris = {};
  lignesPrises.forEach(function (l) {
    (l.contenu.tomes || []).forEach(function (n) { pris[n] = l.contenu; });
  });
  return pris;
}

/* ---------- Ce que chacun a le droit de voir ---------- */

function lireListe(d) {
  if (d.cle) return vueProprietaire(listeDuProprietaire(d));
  return vueProche(trouverListe(d.id), jeton(d.appareil));
}

/** Aucune information de réservation ici : ni nom, ni nombre, ni indice. */
function vueProprietaire(liste) {
  return {
    role: 'proprietaire',
    liste: presenterListe(liste),
    cadeaux: cadeauxDe(liste.a).filter(function (c) { return !c.contenu.retire; }).map(presenterCadeau),
  };
}

function vueProche(liste, appareil) {
  const reservations = reservationsDe(liste.a);
  return {
    role: 'proche',
    liste: presenterListe(liste),
    cadeaux: cadeauxDe(liste.a)
      .filter(function (c) { return !c.contenu.retire || reservations[c.a]; })
      .map(function (c) {
        const prises = reservations[c.a] || [];
        const quiOffre = function (r) { return { par: r.par, moi: r.appareil === appareil }; };
        const cadeau = presenterCadeau(c);
        cadeau.retire = Boolean(c.contenu.retire);
        if (cadeau.serie) {
          const pris = tomesPris(prises);
          cadeau.reserve = null;
          cadeau.pris = Object.keys(pris).map(function (n) { return Object.assign({ tome: Number(n) }, quiOffre(pris[n])); });
        } else {
          cadeau.reserve = prises.length ? quiOffre(prises[0].contenu) : null;
        }
        return cadeau;
      }),
  };
}

function presenterListe(liste) {
  const c = liste.contenu;
  return { id: liste.a, prenom: c.prenom, mot: c.mot, papier: c.papier };
}

function presenterCadeau(cadeau) {
  const c = cadeau.contenu;
  return {
    id: cadeau.a, nom: c.nom, prix: c.prix, lien: c.lien, image: c.image, note: c.note, dessin: c.dessin, coeur: c.coeur,
    serie: c.serie || null,
  };
}

/* ---------- Vérification de ce qui arrive ---------- */

function ficheListe(d) {
  const prenom = texte(d.prenom, LIMITES.prenom);
  if (!prenom) throw refus('prenom', 'Écris ton prénom.');
  return {
    prenom: prenom,
    mot: texte(d.mot, LIMITES.mot),
    papier: PAPIERS.indexOf(d.papier) >= 0 ? d.papier : PAPIERS[0],
  };
}

function ficheCadeau(c) {
  const nom = texte(c.nom, LIMITES.nom);
  if (!nom) throw refus('nom', 'Donne un nom à ce cadeau.');
  return {
    nom: nom,
    prix: texte(c.prix, LIMITES.prix),
    lien: adresse(c.lien, 'Le lien du cadeau'),
    image: adresse(c.image, 'Le lien de la photo'),
    note: texte(c.note, LIMITES.note),
    dessin: /^[a-z]{1,20}$/.test(c.dessin || '') ? c.dessin : 'cadeau',
    coeur: c.coeur === true,
    serie: c.serie ? ficheSerie(c.serie) : null,
  };
}

/** Une série : les tomes voulus vont de « de » à « a ». Sans « a », la série continue. */
function ficheSerie(s) {
  const de = numero(s.de);
  const a = s.a === null || s.a === undefined ? null : numero(s.a);
  if (a !== null && a < de) throw refus('tomes', 'Le dernier tome voulu doit venir après ceux que tu as déjà.');
  return { de: de, a: a };
}

function numero(valeur) {
  if (typeof valeur !== 'number' || valeur % 1 !== 0 || valeur < 1 || valeur > LIMITES.tome) {
    throw refus('tomes', 'Un numéro de tome va de 1 à ' + LIMITES.tome + '.');
  }
  return valeur;
}

/** Une suite de tomes, sans doublon et dans l'ordre. */
function numeros(valeurs) {
  if (!Array.isArray(valeurs)) return [];
  return valeurs.slice(0, LIMITES.tome).map(numero)
    .filter(function (n, i, tous) { return tous.indexOf(n) === i; })
    .sort(function (x, y) { return x - y; });
}

function texte(valeur, maximum) {
  const propre = String(valeur === undefined || valeur === null ? '' : valeur)
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F\u200B\u202A-\u202E\u2066-\u2069]/g, ' ')
    .trim();
  return Array.from(propre).slice(0, maximum).join('');
}

/** N'accepte que http et https : un lien « javascript: » pourrait piéger tes proches. */
function adresse(valeur, quoi) {
  const lien = String(valeur || '').trim();
  if (!lien) return '';
  if (lien.length > LIMITES.adresse) throw refus('lien', quoi + ' est trop long.');
  if (!/^https?:\/\/[^\s<>"'`\\]+\.[^\s<>"'`\\]+$/i.test(lien)) {
    throw refus('lien', quoi + ' doit commencer par https://');
  }
  return lien;
}

function jeton(valeur) {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(valeur || '')) throw refus('appareil', 'Recharge la page, puis réessaie.');
  return valeur;
}

/* ---------- Lecture et écriture du Google Sheets ---------- */

function listeDuProprietaire(d) {
  const liste = trouverListe(d.id);
  if (!d.cle || liste.b !== d.cle) throw refus('cle', 'Cet appareil n’a pas le droit de modifier cette liste.');
  return liste;
}

function trouverListe(id) {
  const liste = lignes('listes').find(function (l) { return l.a === id; });
  if (!liste) throw refus('absente', 'Cette liste n’existe pas ou a été supprimée.');
  return liste;
}

function cadeauxDe(idListe) {
  return lignes('cadeaux').filter(function (l) { return l.b === idListe; });
}

function trouverCadeau(idListe, idCadeau) {
  const cadeau = cadeauxDe(idListe).find(function (l) { return l.a === idCadeau; });
  if (!cadeau) throw refus('retire', 'Ce cadeau n’est plus dans la liste.');
  return cadeau;
}

/** Pour chaque cadeau, ses lignes de réservation : une seule en général, plusieurs pour une série. */
function reservationsDe(idListe) {
  const parCadeau = Object.create(null);
  lignes('reservations').forEach(function (l) {
    if (l.b === idListe) (parCadeau[l.a] = parCadeau[l.a] || []).push(l);
  });
  return parCadeau;
}

/**
 * Chaque ligne a trois cases : deux codes, puis tout le contenu en JSON.
 * Le JSON commence par « { » : un texte comme « =1+1 » ne peut donc jamais devenir une formule.
 */
function lignes(onglet) {
  const valeurs = ouvrirOnglet(onglet).getDataRange().getValues();
  const resultat = [];
  for (let i = 1; i < valeurs.length; i++) {
    try {
      resultat.push({ ligne: i + 1, a: String(valeurs[i][0]), b: String(valeurs[i][1]), contenu: JSON.parse(valeurs[i][2]) });
    } catch (erreur) {
      // Une ligne abîmée à la main ne doit pas bloquer toutes les autres listes.
      console.warn('Ligne ' + (i + 1) + ' illisible dans ' + ONGLETS[onglet].nom);
    }
  }
  return resultat;
}

function ouvrirOnglet(onglet) {
  const modele = ONGLETS[onglet];
  const classeur = SpreadsheetApp.getActiveSpreadsheet();
  let feuille = classeur.getSheetByName(modele.nom);
  if (!feuille) {
    feuille = classeur.insertSheet(modele.nom);
    feuille.appendRow(modele.entete);
    feuille.setFrozenRows(1);
    if (modele.masque) feuille.hideSheet();
  }
  return feuille;
}

/** Une seule écriture à la fois : deux personnes ne peuvent pas réserver le même cadeau. */
function unParUn(faire) {
  const verrou = LockService.getScriptLock();
  if (!verrou.tryLock(15000)) {
    throw refus('occupe', 'Beaucoup de monde en même temps. Réessaie dans quelques secondes.');
  }
  try {
    const resultat = faire();
    // Écrit vraiment dans le fichier avant de laisser passer la demande suivante.
    SpreadsheetApp.flush();
    return resultat;
  } finally {
    verrou.releaseLock();
  }
}

function hasard(longueur) {
  let code = '';
  while (code.length < longueur) code += Utilities.getUuid().replace(/-/g, '');
  return code.slice(0, longueur);
}

function refus(code, message) {
  const erreur = new Error(message);
  erreur.code = code;
  return erreur;
}
