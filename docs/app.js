import { PAPIERS, habiller, noeud, papierDuCadeau } from './papiers.js';
import { demander, estRelie } from './google.js';

const racine = document.getElementById('appli');
const annonces = document.getElementById('annonces');
const REPOS = 1500; // Après chaque réponse, le bouton reste inactif ce temps-là.

const DESSINS = {
  cadeau: 'Surprise', livre: 'Livre', jeu: 'Jeu vidéo', jouet: 'Jouet', puzzle: 'Jeu de société', vetement: 'Vêtement',
  chaussures: 'Chaussures', bijou: 'Bijou', montre: 'Montre', musique: 'Musique', telephone: 'Téléphone', photo: 'Photo',
  cuisine: 'Cuisine', maison: 'Maison', plante: 'Plante', art: 'Dessin', sport: 'Sport', velo: 'Vélo', voyage: 'Voyage', billet: 'Sortie',
};
const TEINTES = ['glace', 'rose', 'miel', 'menthe'];

/* ---------- Petits outils ---------- */

/** Crée un élément. Les textes passent par append : jamais lus comme du HTML. */
function h(balise, attributs, ...enfants) {
  const el = document.createElement(balise);
  for (const [cle, valeur] of Object.entries(attributs || {})) {
    if (valeur === null || valeur === undefined || valeur === false) continue;
    if (cle.startsWith('on')) el.addEventListener(cle.slice(2), valeur);
    else el.setAttribute(cle, valeur === true ? '' : valeur);
  }
  el.append(...enfants.flat().filter((e) => e !== null && e !== undefined && e !== false));
  return el;
}

function dessin(id, classe = 'icone') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', classe);
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `dessins.svg#${id}`);
  svg.append(use);
  return svg;
}

const pluriel = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`;
const pareil = (a, b) => a.trim().localeCompare(b.trim(), 'fr', { sensitivity: 'base' }) === 0;
const listeDe = (prenom) => (/^([aeiouhàâéèêëîïôöùûü]|y[^aeiouéèê])/i.test(prenom) ? `La liste d’${prenom}` : `La liste de ${prenom}`);
const afficherPrix = (prix) => (/^\d+([.,]\d{1,2})?$/.test(prix) ? `${prix.replace('.', ',').replace(/,(\d)$/, ',$10')} €` : prix);

function siteDe(lien) {
  try { return new URL(lien).hostname.replace(/^www\./, ''); } catch { return 'le site'; }
}

function joursAvantNoel() {
  const jour = new Date();
  const debut = Date.UTC(jour.getFullYear(), jour.getMonth(), jour.getDate());
  let noel = Date.UTC(jour.getFullYear(), 11, 25);
  if (noel < debut) noel = Date.UTC(jour.getFullYear() + 1, 11, 25);
  const reste = Math.round((noel - debut) / 86400000);
  return reste === 0 ? 'C’est Noël' : reste === 1 ? 'Noël, c’est demain' : `Noël dans ${reste} jours`;
}

let minuteurAnnonce;
function annoncer(message, action) {
  clearTimeout(minuteurAnnonce);
  const bulle = h('div', { class: 'annonce' }, h('span', {}, message),
    action && h('button', { type: 'button', class: 'lien-clair', onclick: () => { annonces.replaceChildren(); action.faire(); } }, action.texte));
  // Une fenêtre ouverte passe devant toute la page : le message doit être dedans pour se voir.
  (document.querySelector('dialog[open]') || document.body).append(annonces);
  annonces.replaceChildren(bulle);
  minuteurAnnonce = setTimeout(() => annonces.replaceChildren(), action ? 9000 : 5000);
}

async function copier(texte, message) {
  try {
    await navigator.clipboard.writeText(texte);
    annoncer(message);
    return true;
  } catch {
    annoncer('La copie est bloquée ici. Sélectionne le lien et copie-le à la main.');
    return false;
  }
}

/** Grise le bouton dès le clic, puis encore un instant après la réponse. */
function occuper(bouton, texte) {
  const etiquette = bouton.querySelector('.texte') || bouton;
  const avant = etiquette.textContent;
  bouton.disabled = true;
  etiquette.textContent = texte;
  return () => {
    etiquette.textContent = avant;
    setTimeout(() => { bouton.disabled = false; }, REPOS);
  };
}

/* ---------- Ce que ce navigateur retient ---------- */

const RANGEMENT = 'emballe';
let memoire = relire();

function relire() {
  try {
    const garde = JSON.parse(localStorage.getItem(RANGEMENT));
    if (garde && garde.appareil) return { nom: '', listes: {}, ...garde };
  } catch { /* Rangement vide ou bloqué : on repart de zéro. */ }
  const octets = crypto.getRandomValues(new Uint8Array(18));
  return { nom: '', listes: {}, appareil: Array.from(octets, (o) => o.toString(16).padStart(2, '0')).join('') };
}
function garder() {
  try { localStorage.setItem(RANGEMENT, JSON.stringify(memoire)); } catch { /* Navigation privée : on garde en mémoire vive. */ }
}
function retenirListe(id, details) {
  memoire.listes[id] = { ...memoire.listes[id], ...details };
  garder();
}
garder();
addEventListener('storage', (e) => { if (e.key === RANGEMENT) memoire = relire(); });

/* ---------- La boîte : elle s'emballe quand on réserve ---------- */

function creerBoite(cadeau, papier) {
  const teinte = TEINTES[cadeau.id.charCodeAt(cadeau.id.length - 1) % TEINTES.length];
  const contenu = h('div', { class: 'contenu', 'data-teinte': teinte });
  const etiquette = h('div', { class: 'petite-etiquette' });
  const boite = h('div', { class: 'boite', 'data-etat': 'nu' }, contenu,
    h('div', { class: 'emballage', 'aria-hidden': 'true' },
      h('i', { class: 'ombre-pan' }, h('i', { class: 'pan pan-g' })), h('i', { class: 'ombre-pan' }, h('i', { class: 'pan pan-d' })),
      h('i', { class: 'ruban ruban-h' }), h('i', { class: 'ruban ruban-v' }), noeud()),
    etiquette);
  habiller(boite, papier);
  remplirBoite(contenu, cadeau);
  return { boite, contenu, etiquette };
}

function remplirBoite(contenu, cadeau) {
  const parDefaut = () => contenu.replaceChildren(dessin(DESSINS[cadeau.dessin] ? cadeau.dessin : 'cadeau', 'grand-dessin'));
  if (!cadeau.image) return parDefaut();
  const image = h('img', { alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer', src: cadeau.image.replace(/^http:/i, 'https:') });
  image.addEventListener('error', parDefaut);
  contenu.replaceChildren(image);
}

/* ---------- Décor commun : le haut de page est un paquet cadeau ---------- */

function bandeau(papier, classe, etiquette) {
  const fond = h('div', { class: 'papier', 'aria-hidden': 'true' }, h('i', { class: 'ruban ruban-h' }), h('i', { class: 'ruban ruban-v' }), noeud());
  const el = h('header', { class: `bandeau ${classe}` }, fond,
    h('a', { class: 'marque', href: '#/' }, 'Emballé'),
    h('div', { class: 'suspendue' }, h('i', { class: 'ficelle', 'aria-hidden': 'true' }), etiquette));
  habiller(el, papier);
  const couleur = document.querySelector('meta[name="theme-color"]');
  couleur.content = (PAPIERS[papier] || PAPIERS.sapins).fond;
  return el;
}

const etiquette = (...enfants) => h('div', { class: 'etiquette' }, ...enfants);

const mouvementReduit = matchMedia('(prefers-reduced-motion: reduce)');
async function afficher(titre, ...noeuds) {
  document.title = titre ? `${titre} – Emballé` : 'Emballé';
  const peindre = () => racine.replaceChildren(...noeuds);
  if (!document.startViewTransition || mouvementReduit.matches || document.hidden || !racine.children.length) return peindre();
  let peint = false;
  const passage = document.startViewTransition(() => { peint = true; peindre(); });
  // Le fondu attend une image du navigateur. S'il n'en vient pas, on affiche sans fondu.
  setTimeout(() => { if (!peint) passage.skipTransition(); }, 500);
  passage.ready.catch(() => {});
  passage.finished.catch(() => {});
  await passage.updateCallbackDone;
}

function champ(texte, saisie, aide) {
  const id = `champ-${Math.random().toString(36).slice(2)}`;
  saisie.id = id;
  if (aide) saisie.setAttribute('aria-describedby', `${id}-aide`);
  return h('div', { class: 'champ' }, h('label', { for: id }, texte), saisie, aide && h('p', { class: 'aide', id: `${id}-aide` }, aide));
}

function choixPapier(actuel, auChoix) {
  return h('fieldset', { class: 'choix-papier' }, h('legend', {}, 'Ton papier'),
    h('div', { class: 'papiers' }, Object.entries(PAPIERS).map(([id, papier]) => {
      const echantillon = habiller(h('span', { class: 'echantillon' }), id);
      return h('label', { title: papier.nom },
        h('input', { type: 'radio', name: 'papier', value: id, checked: id === actuel, 'aria-label': papier.nom, onchange: () => auChoix(id) }), echantillon);
    })));
}

function zoneErreur() { return h('p', { class: 'erreur', role: 'alert' }); }

/* ---------- Accueil ---------- */

function montrerAccueil() {
  const miennes = Object.entries(memoire.listes).sort(([, a], [, b]) => (b.cle ? 1 : 0) - (a.cle ? 1 : 0) || (b.vu || 0) - (a.vu || 0));
  let haut;
  let papier = 'sapins';

  const prenom = h('input', { name: 'prenom', required: true, maxlength: 40, autocomplete: 'given-name', value: memoire.nom || null });
  const erreur = zoneErreur();
  const bouton = h('button', { class: 'bouton principal' }, 'Créer ma liste');
  const formulaire = h('form', { class: 'pile', novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    if (!prenom.value.trim()) { erreur.textContent = 'Écris ton prénom : tes proches sauront que c’est ta liste.'; prenom.focus(); return; }
    erreur.textContent = '';
    const fin = occuper(bouton, 'Création…');
    try {
      const { id, cle } = await demander('creer', { prenom: prenom.value, papier });
      memoire.nom = prenom.value.trim();
      retenirListe(id, { cle, prenom: memoire.nom, papier, vu: Date.now() });
      location.hash = `#/liste/${id}`;
    } catch (refus) { erreur.textContent = refus.message; } finally { fin(); }
  } },
  champ('Ton prénom', prenom),
  choixPapier(papier, (id) => {
    papier = id;
    habiller(haut, id);
    document.querySelector('meta[name="theme-color"]').content = PAPIERS[id].fond;
  }),
  erreur, bouton);

  let contenu;
  if (!estRelie) {
    contenu = [h('h1', {}, 'Encore une étape'),
      h('p', { class: 'chapeau' }, 'Le site n’est pas relié à Google. Colle l’adresse de ton programme dans le fichier config.js : tout est expliqué dans INSTALLATION.md.')];
  } else if (miennes.length) {
    const nouvelle = h('button', { type: 'button', class: 'bouton secondaire', onclick: () => { nouvelle.replaceWith(formulaire); prenom.focus(); } }, 'Créer une autre liste');
    contenu = [h('h1', {}, 'Tes listes'),
      h('ul', { class: 'mes-listes' }, miennes.map(([id, l]) => h('li', {}, h('a', { href: `#/liste/${id}` },
        habiller(h('span', { class: 'echantillon' }), l.papier), h('span', {}, h('strong', {}, listeDe(l.prenom)), h('small', {}, l.cle ? 'La tienne' : 'Partagée avec toi')))))),
      nouvelle];
  } else {
    contenu = [h('h1', {}, 'Fais ta liste, garde la surprise'),
      h('p', { class: 'chapeau' }, 'Tes proches réservent ce qu’ils t’offrent. Toi, tu ne vois rien.'), formulaire];
  }
  haut = bandeau(papier, 'plein', etiquette(...contenu));
  return afficher('', haut, demonstration(), h('footer', { class: 'pied' }, joursAvantNoel()));
}

/** Un vrai cadeau à réserver, sans rien enregistrer : montre ce que voit chacun. */
function demonstration() {
  const pull = { id: 'exemple-1', dessin: 'vetement' };
  const ailleurs = creerBoite(pull, 'etoiles');
  const chezToi = creerBoite(pull, 'etoiles');
  ailleurs.etiquette.append('Réservé par', h('strong', {}, 'Mamie'));
  const bouton = h('button', { type: 'button', class: 'bouton principal', onclick: () => {
    const emballe = ailleurs.boite.dataset.etat !== 'emballe';
    ailleurs.boite.dataset.etat = emballe ? 'emballe' : 'nu';
    bouton.textContent = emballe ? 'Déballer' : 'Réserver';
  } }, 'Réserver');
  return h('section', { class: 'demonstration' },
    h('div', { class: 'demo-texte' }, h('h2', {}, 'Réserver, c’est emballer'),
      h('p', {}, 'Un cadeau réservé s’emballe sous les yeux de tes proches, et personne ne l’achète en double. Sur ton écran, rien ne bouge.'), bouton),
    h('figure', {}, ailleurs.boite, h('figcaption', {}, 'Chez tes proches')),
    h('figure', {}, chezToi.boite, h('figcaption', {}, 'Chez toi')));
}

/* ---------- Une liste ---------- */

let ecran = null; // La liste affichée : { id, vue, cartes, ordre, grille… }
let changements = 0; // Une lecture partie avant un changement est périmée.
let file = Promise.resolve();

const acces = (id) => (memoire.listes[id]?.cle ? { id, cle: memoire.listes[id].cle } : { id, appareil: memoire.appareil });

/** Les changements partent un par un, dans l'ordre des clics. */
function changer(id, action, donnees) {
  changements++;
  const tour = file.then(() => demander(action, { ...acces(id), ...donnees })).finally(() => { changements++; });
  file = tour.catch(() => {});
  return tour;
}

async function ouvrirListe(id) {
  const connue = memoire.listes[id];
  ecran = { id };
  const ici = ecran;
  afficher(connue ? listeDe(connue.prenom) : '',
    bandeau(connue?.papier || 'sapins', connue ? 'liste' : 'plein attente',
      etiquette(connue ? h('h1', {}, listeDe(connue.prenom)) : null, h('p', { class: 'chapeau', role: 'status' }, 'Ouverture de la liste…'))),
    connue && h('main', { class: 'corps' }, h('div', { class: 'grille', 'aria-hidden': 'true' }, Array.from({ length: 4 }, () => h('div', { class: 'vide-boite' })))));
  try {
    const vue = await demander('lire', acces(id));
    if (ecran !== ici) return;
    retenirListe(id, { prenom: vue.liste.prenom, papier: vue.liste.papier, vu: Date.now() });
    if (vue.role === 'proche' && !memoire.listes[id].accepte) montrerPorte(vue);
    else montrerListe(vue);
  } catch (refus) {
    if (ecran === ici) montrerProbleme(refus, id);
  }
}

function montrerProbleme(refus, id) {
  const partie = refus.code === 'absente';
  if (partie) { delete memoire.listes[id]; garder(); }
  afficher('Problème', bandeau('sapins', 'plein', etiquette(
    h('h1', {}, partie ? 'Liste introuvable' : 'La liste ne s’ouvre pas'),
    h('p', { class: 'chapeau' }, partie ? 'Elle a été supprimée, ou le lien est incomplet. Demande-le à nouveau à la personne qui te l’a envoyé.' : refus.message),
    partie ? h('a', { class: 'bouton principal', href: '#/' }, 'Aller à l’accueil')
      : h('button', { type: 'button', class: 'bouton principal', onclick: () => ouvrirListe(id) }, 'Réessayer'))));
}

/** Première visite d'un proche. Demander son prénom évite aussi au propriétaire de tomber sur ses réservations. */
function montrerPorte(vue) {
  const { id, prenom, mot, papier } = vue.liste;
  const saisie = h('input', { name: 'nom', required: true, maxlength: 40, autocomplete: 'given-name', value: memoire.nom && !pareil(memoire.nom, prenom) ? memoire.nom : null });
  const erreur = zoneErreur();
  const entrer = () => {
    memoire.nom = saisie.value.trim();
    retenirListe(id, { accepte: true });
    montrerListe(vue);
  };
  let averti = false;
  const bouton = h('button', { class: 'bouton principal' }, 'Voir la liste');
  afficher(listeDe(prenom), bandeau(papier, 'plein', etiquette(
    h('h1', { class: 'pour' }, h('span', {}, 'Pour'), ` ${prenom}`),
    mot && h('p', { class: 'mot' }, mot),
    h('form', { class: 'pile', novalidate: true, onsubmit: (e) => {
      e.preventDefault();
      if (!saisie.value.trim()) { erreur.textContent = 'Écris ton prénom : les autres sauront qui offre quoi.'; saisie.focus(); return; }
      if (pareil(saisie.value, prenom) && !averti) {
        averti = true;
        erreur.textContent = `Si tu es ${prenom}, arrête-toi ici : la suite montre qui t’offre quoi. Ouvre plutôt ta liste avec ton lien à toi.`;
        bouton.textContent = 'Ce n’est pas ma liste';
        return;
      }
      entrer();
    } },
    champ('De la part de', saisie), erreur, bouton,
    h('p', { class: 'aide' }, `${prenom} ne verra ni ton prénom ni ce que tu réserves.`)))));
}

function montrerListe(vue) {
  const mienne = vue.role === 'proprietaire';
  const { id, prenom, mot, papier } = vue.liste;
  const ordre = vue.cadeaux.map((c, i) => ({ c, i }))
    .sort((a, b) => (mienne ? 0 : Boolean(a.c.reserve) - Boolean(b.c.reserve)) || b.c.coeur - a.c.coeur || a.i - b.i).map(({ c }) => c.id);
  ecran = { id, vue, ordre, cartes: new Map(), lu: Date.now(),
    grille: h('ul', { class: 'grille' }), resume: h('div', { class: 'resume' }) };

  const haut = bandeau(papier, 'liste', etiquette(
    h('h1', {}, listeDe(prenom)), mot && h('p', { class: 'mot' }, mot), h('p', { class: 'jours' }, joursAvantNoel()),
    mienne && h('div', { class: 'rangee' },
      h('button', { type: 'button', class: 'bouton principal', onclick: ouvrirPartage }, dessin('i-partager'), 'Partager'),
      h('button', { type: 'button', class: 'bouton secondaire', onclick: ouvrirReglages }, 'Modifier'))));
  const fait = afficher(listeDe(prenom), haut, h('main', { class: 'corps' }, ecran.resume, ecran.grille));
  actualiser(vue);
  return fait;
}

function actualiser(vue) {
  ecran.vue = vue;
  ecran.lu = Date.now();
  const mienne = vue.role === 'proprietaire';
  const parId = new Map(vue.cadeaux.map((c) => [c.id, c]));
  // L'ordre ne bouge pas pendant la visite : un cadeau qu'on vient de réserver reste sous le doigt.
  ecran.ordre = [...ecran.ordre.filter((id) => parId.has(id)), ...vue.cadeaux.map((c) => c.id).filter((id) => !ecran.ordre.includes(id))];

  for (const [id, carte] of ecran.cartes) if (!parId.has(id)) { carte.el.remove(); ecran.cartes.delete(id); }
  const places = ecran.ordre.map((id) => {
    if (!ecran.cartes.has(id)) ecran.cartes.set(id, creerCarte(parId.get(id), mienne));
    const carte = ecran.cartes.get(id);
    carte.montrer(parId.get(id));
    return carte.el;
  });
  if (mienne) places.unshift(carteAjout(vue.cadeaux.length === 0));
  // Remettre un élément déjà à sa place couperait son animation : on ne touche qu'à ce qui a changé.
  const actuelles = [...ecran.grille.children];
  if (places.length !== actuelles.length || places.some((p, i) => p !== actuelles[i])) {
    if (mienne) ecran.grille.replaceChildren(...places);
    else places.forEach((p, i) => { if (ecran.grille.children[i] !== p) ecran.grille.insertBefore(p, ecran.grille.children[i] || null); });
  }
  ecran.resume.replaceChildren(...(mienne ? resumeProprietaire() : resumeProche(vue)));
}

function resumeProprietaire() {
  if (!memoire.listes[ecran.id]?.lienGarde) {
    return [h('div', { class: 'rappel' },
      h('p', {}, h('strong', {}, 'Garde ton lien à toi. '), 'Si ce navigateur oublie la page, c’est le seul moyen de modifier ta liste.'),
      h('button', { type: 'button', class: 'bouton secondaire', onclick: copierLienPrive }, dessin('i-copier'), 'Copier mon lien'))];
  }
  return [h('p', {}, 'Tes proches voient qui offre quoi. Ici, rien n’est marqué, pour garder la surprise.')];
}

function resumeProche(vue) {
  const enListe = vue.cadeaux.filter((c) => !c.retire);
  if (!vue.cadeaux.length) {
    return [h('div', { class: 'rien' }, h('h2', {}, 'Rien pour l’instant'), h('p', {}, `${vue.liste.prenom} n’a pas encore ajouté d’idée. Reviens avec le même lien.`))];
  }
  const libres = enListe.filter((c) => !c.reserve).length;
  const offerts = vue.cadeaux.filter((c) => c.reserve?.moi).map((c) => c.nom);
  return [
    h('p', { class: 'compte' }, libres ? `${pluriel(libres, 'cadeau encore libre', 'cadeaux encore libres')} sur ${enListe.length}` : 'Tout est réservé'),
    offerts.length ? h('p', {}, h('strong', {}, 'Tu offres : '), offerts.join(', ')) : null,
    h('p', { class: 'qui' }, `Tu réserves en tant que ${memoire.nom}. `, h('button', { type: 'button', class: 'lien', onclick: ouvrirPrenom }, 'Changer')),
  ].filter(Boolean);
}

function carteAjout(premiere) {
  return h('li', { class: 'carte' }, h('button', { type: 'button', class: 'ajout', onclick: () => ouvrirCadeau() },
    dessin('i-plus'), h('span', {}, premiere ? 'Ajouter ma première idée' : 'Ajouter une idée')));
}

function creerCarte(cadeau, mienne) {
  const { boite, contenu, etiquette: marque } = creerBoite(cadeau, papierDuCadeau(cadeau.id, ecran.vue.liste.papier));
  const coeur = h('span', { class: 'coeur', title: 'Coup de cœur' }, dessin('i-coeur'), h('span', { class: 'lu' }, 'Coup de cœur'));
  const texte = h('div', { class: 'details' });
  const pied = h('div', { class: 'action' });
  boite.append(coeur);
  const el = h('li', { class: 'carte' }, boite, texte, pied);
  let precedent = '';
  let etat = null;

  const carte = { el, montrer(c) {
    const fiche = JSON.stringify([c.nom, c.prix, c.lien, c.image, c.note, c.dessin, c.coeur]);
    if (fiche !== precedent) {
      if (precedent) remplirBoite(contenu, c);
      precedent = fiche;
      el.classList.toggle('grande', c.coeur);
      coeur.hidden = !c.coeur;
      texte.replaceChildren(...[
        h('div', { class: 'ligne-titre' }, h('h2', {}, c.nom), c.prix && h('p', { class: 'prix' }, afficherPrix(c.prix))),
        c.note && h('p', { class: 'note' }, c.note),
        c.lien && h('a', { class: 'lien', href: c.lien, target: '_blank', rel: 'noopener noreferrer' }, `Voir sur ${siteDe(c.lien)}`, dessin('i-lien')),
      ].filter(Boolean));
    }
    if (mienne) {
      if (!pied.children.length) {
        pied.append(
          h('button', { type: 'button', class: 'lien', onclick: () => ouvrirCadeau(ecran.vue.cadeaux.find((x) => x.id === c.id)) }, dessin('i-crayon'), 'Modifier'),
          h('button', { type: 'button', class: 'lien', onclick: (e) => retirer(c.id, e.currentTarget) }, dessin('i-poubelle'), h('span', { class: 'texte' }, 'Retirer')));
      }
      return;
    }
    const nouvelEtat = JSON.stringify([c.reserve, c.retire]);
    // Sa propre demande est peut-être encore en route : la réponse d'un autre cadeau ne doit pas la déballer.
    if (nouvelEtat === etat) return;
    const premierAffichage = etat === null;
    etat = nouvelEtat;
    el.classList.toggle('prise', Boolean(c.reserve));
    boite.dataset.etat = c.reserve ? 'emballe' : 'nu';
    if (c.reserve) marque.replaceChildren('Réservé par', h('strong', {}, c.reserve.moi ? 'toi' : c.reserve.par));
    const parti = c.retire && h('p', { class: 'note' }, `${ecran.vue.liste.prenom} l’a retiré de sa liste.`);
    if (!c.reserve) {
      pied.replaceChildren(h('button', { type: 'button', class: 'bouton principal large', onclick: (e) => reserver(c, carte, boite, e.currentTarget) }, 'Réserver'));
    } else if (c.reserve.moi) {
      const statut = h('p', { class: 'statut', tabindex: '-1' }, 'C’est toi qui l’offres');
      const annuler = h('button', { type: 'button', class: 'lien', onclick: (e) => rendre(c, e.currentTarget) }, 'Annuler');
      pied.replaceChildren(...[parti, statut, annuler].filter(Boolean));
      if (!premierAffichage) { // Un double appui sur « Réserver » ne doit pas tomber sur « Annuler ».
        annuler.disabled = true;
        setTimeout(() => { annuler.disabled = false; }, REPOS);
        statut.focus({ preventScroll: true });
      }
    } else {
      pied.replaceChildren(...[parti, h('p', { class: 'statut' }, `${c.reserve.par} s’en occupe`)].filter(Boolean));
    }
  } };
  return carte;
}

async function reserver(cadeau, carte, boite, bouton) {
  const ici = ecran;
  const fin = occuper(bouton, 'Réservation…');
  boite.dataset.etat = 'pose'; // Le papier se lève tout de suite, le ruban attend la réponse.
  try {
    const vue = await changer(ici.id, 'reserver', { cadeau: cadeau.id, nom: memoire.nom });
    if (ecran === ici) actualiser(vue);
    annoncer(`C’est réservé : tu offres « ${cadeau.nom} ».`);
  } catch (refus) {
    annoncer(refus.message);
    // Pris par quelqu'un d'autre : le papier reste levé, puis se ferme avec le bon prénom.
    if (refus.code === 'deja' || refus.code === 'retire') await rafraichir(true);
    if (boite.dataset.etat === 'pose') boite.dataset.etat = 'nu';
  } finally { fin(); }
}

async function rendre(cadeau, bouton) {
  const ici = ecran;
  const fin = occuper(bouton, 'Annulation…');
  try {
    const vue = await changer(ici.id, 'annuler', { cadeau: cadeau.id });
    if (ecran === ici) actualiser(vue);
    annoncer(`« ${cadeau.nom} » est de nouveau libre.`);
  } catch (refus) { annoncer(refus.message); } finally { fin(); }
}

async function retirer(id, bouton) {
  const ici = ecran;
  const nom = ici.vue.cadeaux.find((c) => c.id === id)?.nom;
  const fin = occuper(bouton, 'Retrait…');
  try {
    const vue = await changer(ici.id, 'retirerCadeau', { cadeau: id });
    if (ecran === ici) actualiser(vue);
    annoncer(`« ${nom} » est retiré de ta liste.`, { texte: 'Remettre', faire: async () => {
      try {
        const retour = await changer(ici.id, 'remettreCadeau', { cadeau: id });
        if (ecran === ici) actualiser(retour);
        annoncer(`« ${nom} » est de retour.`);
      } catch (refus) { annoncer(refus.message); }
    } });
  } catch (refus) { annoncer(refus.message); } finally { fin(); }
}

async function rafraichir(force) {
  const ici = ecran;
  if (!ici?.grille || (!force && Date.now() - ici.lu < 15000)) return;
  const depart = changements;
  try {
    const vue = await demander('lire', acces(ici.id));
    if (ecran === ici && depart === changements) actualiser(vue);
  } catch { /* La page garde ce qu'elle montre ; le prochain clic dira ce qui ne va pas. */ }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) rafraichir(); });
addEventListener('focus', () => rafraichir());

/* ---------- Fenêtres ---------- */

function ouvrirFenetre(titre, ...enfants) {
  const id = `titre-${Date.now()}`;
  const fenetre = h('dialog', { class: 'fenetre', 'aria-labelledby': id },
    h('div', { class: 'fenetre-haut' }, h('h2', { id }, titre),
      h('button', { type: 'button', class: 'fermer', 'aria-label': 'Fermer', onclick: () => fenetre.close() }, dessin('i-fermer'))),
    ...enfants);
  fenetre.addEventListener('close', () => {
    if (fenetre.contains(annonces)) document.body.append(annonces);
    fenetre.remove();
  });
  document.body.append(fenetre);
  fenetre.showModal();
  return fenetre;
}

function completerLien(valeur) {
  const lien = valeur.trim();
  return lien && !/^[a-z][a-z0-9+.-]*:/i.test(lien) ? `https://${lien}` : lien;
}

function ouvrirCadeau(cadeau) {
  const ici = ecran;
  const brouillon = { id: cadeau?.id || 'brouillon', dessin: cadeau?.dessin || 'cadeau', image: cadeau?.image || '' };
  const nom = h('input', { required: true, maxlength: 140, value: cadeau?.nom || null, autocomplete: 'off' });
  const prix = h('input', { maxlength: 30, value: cadeau?.prix || null, autocomplete: 'off' });
  const lien = h('input', { type: 'url', maxlength: 1500, value: cadeau?.lien || null, autocomplete: 'off', placeholder: 'https://' });
  const image = h('input', { type: 'url', maxlength: 1500, value: cadeau?.image || null, autocomplete: 'off', placeholder: 'https://' });
  const note = h('textarea', { rows: 2, maxlength: 400 });
  note.value = cadeau?.note || '';
  const coeur = h('input', { type: 'checkbox', checked: cadeau?.coeur });
  const erreur = zoneErreur();
  const apercu = h('div', { class: 'contenu apercu', 'data-teinte': 'glace' });
  const montrerApercu = () => {
    brouillon.image = completerLien(image.value);
    remplirBoite(apercu, brouillon);
  };
  image.addEventListener('change', montrerApercu);
  montrerApercu();

  const bouton = h('button', { class: 'bouton principal large' }, cadeau ? 'Enregistrer' : 'Ajouter à ma liste');
  const fenetre = ouvrirFenetre(cadeau ? 'Modifier l’idée' : 'Nouvelle idée', h('form', { class: 'pile', novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    if (!nom.value.trim()) { erreur.textContent = 'Donne un nom à ton idée.'; nom.focus(); return; }
    erreur.textContent = '';
    const fin = occuper(bouton, 'Enregistrement…');
    try {
      const vue = await changer(ici.id, 'enregistrerCadeau', { cadeau: {
        id: cadeau?.id, nom: nom.value, prix: prix.value, lien: completerLien(lien.value), image: completerLien(image.value),
        note: note.value, coeur: coeur.checked, dessin: brouillon.dessin } });
      if (ecran === ici) actualiser(vue);
      fenetre.close();
      annoncer(cadeau ? 'C’est enregistré.' : `« ${nom.value.trim()} » est dans ta liste.`);
    } catch (refus) { erreur.textContent = refus.message; } finally { fin(); }
  } },
  h('div', { class: 'avec-apercu' }, apercu, h('div', { class: 'pile' }, champ('Ce qui te ferait plaisir', nom), champ('Prix, si tu le connais', prix))),
  champ('Lien vers le magasin', lien),
  champ('Précisions', note, 'Taille, couleur, édition…'),
  h('label', { class: 'case' }, coeur, h('span', {}, h('strong', {}, 'Coup de cœur'), ' : à montrer en grand')),
  h('fieldset', { class: 'choix-dessin' }, h('legend', {}, 'Dessin'),
    h('div', { class: 'dessins' }, Object.entries(DESSINS).map(([id, titre]) => h('label', { title: titre },
      h('input', { type: 'radio', name: 'dessin', value: id, checked: id === brouillon.dessin, 'aria-label': titre, onchange: () => { brouillon.dessin = id; montrerApercu(); } }), dessin(id))))),
  champ('Ou une photo', image, 'Sur le site du magasin : clic droit sur la photo (appui long sur téléphone), puis « Copier l’adresse de l’image ».'),
  erreur, bouton));
  nom.focus();
}

const adresseSite = () => location.href.split('#')[0];
const lienPublic = () => `${adresseSite()}#/liste/${ecran.id}`;
const lienPrive = () => `${adresseSite()}#/a-moi/${ecran.id}/${memoire.listes[ecran.id].cle}`;

async function copierLienPrive() {
  if (await copier(lienPrive(), 'Ton lien est copié. Garde-le dans tes notes, sans l’envoyer.')) {
    retenirListe(ecran.id, { lienGarde: true });
    ecran.resume.replaceChildren(...resumeProprietaire());
  }
}

function ouvrirPartage() {
  const lien = lienPublic();
  const boiteLien = (valeur, nom) => h('input', { class: 'boite-lien', readonly: true, value: valeur, 'aria-label': nom, onfocus: (e) => e.target.select() });
  ouvrirFenetre('Partager ta liste', h('div', { class: 'pile' },
    h('p', {}, 'Envoie ce lien à tes proches. Ils pourront réserver sans créer de compte.'),
    boiteLien(lien, 'Lien pour tes proches'),
    h('div', { class: 'rangee' },
      h('button', { type: 'button', class: 'bouton principal', onclick: () => copier(lien, 'Le lien est copié. Envoie-le à tes proches.') }, dessin('i-copier'), 'Copier le lien'),
      navigator.share && h('button', { type: 'button', class: 'bouton secondaire', onclick: () => navigator.share({ title: listeDe(ecran.vue.liste.prenom), url: lien }).catch(() => {}) }, dessin('i-partager'), 'Envoyer')),
    h('div', { class: 'a-part' }, h('h3', {}, 'Ton lien à toi'),
      h('p', {}, 'Il ouvre ta liste sur un autre appareil pour la modifier. Ne l’envoie à personne.'),
      h('button', { type: 'button', class: 'bouton secondaire', onclick: copierLienPrive }, dessin('i-copier'), 'Copier mon lien'))));
}

function ouvrirReglages() {
  const ici = ecran;
  const avant = ici.vue.liste;
  let papier = avant.papier;
  let enregistre = false;
  const haut = racine.querySelector('.bandeau');
  const prenom = h('input', { required: true, maxlength: 40, value: avant.prenom });
  const mot = h('textarea', { rows: 3, maxlength: 280 });
  mot.value = avant.mot || '';
  const erreur = zoneErreur();
  const bouton = h('button', { class: 'bouton principal large' }, 'Enregistrer');
  const fenetre = ouvrirFenetre('Modifier la liste', h('form', { class: 'pile', novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    if (!prenom.value.trim()) { erreur.textContent = 'Écris ton prénom.'; prenom.focus(); return; }
    const fin = occuper(bouton, 'Enregistrement…');
    try {
      const vue = await changer(ici.id, 'modifier', { prenom: prenom.value, mot: mot.value, papier });
      enregistre = true;
      retenirListe(ici.id, { prenom: vue.liste.prenom, papier: vue.liste.papier });
      fenetre.close();
      if (ecran === ici) montrerListe(vue);
    } catch (refus) { erreur.textContent = refus.message; } finally { fin(); }
  } },
  champ('Ton prénom', prenom), champ('Un mot pour tes proches', mot),
  choixPapier(papier, (id) => { papier = id; habiller(haut, id); }), erreur, bouton,
  h('button', { type: 'button', class: 'lien danger', onclick: () => { fenetre.close(); ouvrirSuppression(); } }, 'Supprimer cette liste')));
  fenetre.addEventListener('close', () => { if (!enregistre) habiller(haut, avant.papier); });
}

function ouvrirSuppression() {
  const { id } = ecran;
  const erreur = zoneErreur();
  const bouton = h('button', { type: 'button', class: 'bouton principal', onclick: async () => {
    const fin = occuper(bouton, 'Suppression…');
    try {
      await changer(id, 'supprimer', {});
      delete memoire.listes[id];
      garder();
      fenetre.close();
      location.hash = '#/';
      annoncer('Ta liste est supprimée.');
    } catch (refus) { erreur.textContent = refus.message; } finally { fin(); }
  } }, 'Supprimer pour toujours');
  const fenetre = ouvrirFenetre('Supprimer cette liste ?', h('div', { class: 'pile' },
    h('p', {}, 'Tes idées et les réservations de tes proches seront effacées. On ne peut pas revenir en arrière.'), erreur,
    h('div', { class: 'rangee' }, bouton, h('button', { type: 'button', class: 'bouton secondaire', onclick: () => fenetre.close() }, 'Garder ma liste'))));
}

function ouvrirPrenom() {
  const saisie = h('input', { required: true, maxlength: 40, value: memoire.nom, autocomplete: 'given-name' });
  const erreur = zoneErreur();
  const fenetre = ouvrirFenetre('Ton prénom', h('form', { class: 'pile', novalidate: true, onsubmit: (e) => {
    e.preventDefault();
    if (!saisie.value.trim()) { erreur.textContent = 'Écris ton prénom.'; saisie.focus(); return; }
    memoire.nom = saisie.value.trim();
    garder();
    fenetre.close();
    ecran.resume.replaceChildren(...resumeProche(ecran.vue));
  } }, champ('Prénom affiché sur tes prochaines réservations', saisie), erreur, h('button', { class: 'bouton principal large' }, 'Enregistrer')));
}

/* ---------- Adresses ---------- */

function aller() {
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  const prive = /^#\/a-moi\/(L[0-9a-f]{16})\/(K[0-9a-f]{32})$/.exec(location.hash);
  if (prive) {
    // La clé quitte tout de suite la barre d'adresse : copier l'adresse ne doit pas la donner.
    retenirListe(prive[1], { cle: prive[2], prenom: memoire.listes[prive[1]]?.prenom || '…', lienGarde: true });
    history.replaceState(null, '', `#/liste/${prive[1]}`);
  }
  const liste = /^#\/liste\/([^/]+)/.exec(location.hash);
  scrollTo(0, 0);
  if (liste && estRelie) {
    if (/^L[0-9a-f]{16}$/.test(liste[1])) ouvrirListe(liste[1]);
    else montrerProbleme({ code: 'absente' }, liste[1]);
    return;
  }
  ecran = null;
  montrerAccueil();
}
addEventListener('hashchange', aller);
aller();
