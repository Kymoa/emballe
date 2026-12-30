// node outils/verifier.js   (ou suivi d'une adresse)
// Essaie le programme Google en vrai, avec une liste d'essai effacée à la fin.
const fs = require('node:fs');
const path = require('node:path');

const config = fs.readFileSync(path.join(__dirname, '..', 'docs', 'config.js'), 'utf8');
const adresse = process.argv[2] || /ADRESSE_GOOGLE = '([^']*)'/.exec(config)?.[1];
if (!adresse) { console.error('Colle d’abord l’adresse de Google dans docs/config.js.'); process.exit(1); }

let echecs = 0;
const verifier = (texte, vrai) => { console.log(`${vrai ? 'OK    ' : 'ÉCHEC '} ${texte}`); if (!vrai) echecs++; };

async function demander(action, donnees) {
  const depart = Date.now();
  const reponse = await fetch(adresse, { method: 'POST', body: JSON.stringify({ action, ...donnees }), signal: AbortSignal.timeout(40000) });
  const texte = await reponse.text();
  try {
    return { ...JSON.parse(texte), duree: Date.now() - depart, cors: reponse.headers.get('access-control-allow-origin') };
  } catch {
    throw new Error('Google a renvoyé une page au lieu d’une réponse. Vérifie « Qui a accès : Tout le monde » et l’adresse en /exec.');
  }
}

(async () => {
  const creation = await demander('creer', { prenom: 'Essai' });
  if (!creation.ok) throw new Error(creation.message);
  const liste = creation.donnees;
  try {
    verifier('Une liste se crée dans le Google Sheets', Boolean(liste.id && liste.cle));
    if (adresse.startsWith('https://script.google.com/')) verifier('Le site a le droit de lire la réponse (CORS)', creation.cors === '*');
    const ajout = await demander('enregistrerCadeau', { ...liste, cadeau: { nom: '=1+1' } });
    verifier('Un texte qui ressemble à une formule reste du texte', ajout.donnees?.cadeaux[0].nom === '=1+1');
    const cadeau = ajout.donnees.cadeaux[0].id;

    const ensemble = await Promise.all(['Mamie', 'Papa'].map((nom) =>
      demander('reserver', { id: liste.id, cadeau, nom, appareil: `verification-${nom.toLowerCase()}-0001` })));
    verifier('Deux réservations en même temps : une seule passe',
      ensemble.filter((r) => r.ok).length === 1 && ensemble.filter((r) => r.code === 'deja').length === 1);

    const avecSerie = await demander('enregistrerCadeau', { ...liste, cadeau: { nom: 'Série', serie: { de: 6, a: 10 } } });
    const serie = avecSerie.donnees?.cadeaux.find((c) => c.serie);
    verifier('Le programme Google connaît les séries de tomes', Boolean(serie));
    if (serie) {
      const choisir = (nom, prendre) => demander('choisirTomes', { id: liste.id, cadeau: serie.id, nom, prendre, appareil: `verification-${nom.toLowerCase()}-0001` });
      const tomes = await Promise.all([choisir('Mamie', [6]), choisir('Papa', [6]), choisir('Tonton', [7])]);
      verifier('Le même tome demandé deux fois en même temps : un seul passe, les autres tomes restent libres',
        tomes.slice(0, 2).filter((r) => r.ok).length === 1 && tomes[2].ok);
    } else {
      console.log('       Colle le nouveau Code.gs, puis : Gérer les déploiements > crayon > Nouvelle version > Déployer.');
    }

    const proprietaire = await demander('lire', liste);
    verifier('Le propriétaire ne voit aucune réservation', proprietaire.ok && !/reserve|pris"|Mamie|Papa|Tonton/.test(JSON.stringify(proprietaire.donnees)));
    console.log(`       Temps de réponse : ${(proprietaire.duree / 1000).toFixed(1)} s`);
  } finally {
    verifier('La liste d’essai est effacée', (await demander('supprimer', liste)).ok);
  }
  console.log(echecs ? `\n${echecs} problème(s).` : '\nTout fonctionne.');
  process.exitCode = echecs ? 1 : 0;
})().catch((erreur) => { console.error(`ÉCHEC  ${erreur.message}`); process.exitCode = 1; });
