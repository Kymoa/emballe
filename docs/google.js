// Le seul endroit qui parle au programme Google.
import { ADRESSE_GOOGLE } from './config.js';

export const estRelie = Boolean(ADRESSE_GOOGLE);
const ATTENTE_MAX = 30000;

export class Refus extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

export async function demander(action, donnees = {}) {
  let texte;
  const arret = new AbortController();
  const minuteur = setTimeout(() => arret.abort(), ATTENTE_MAX);
  try {
    // Le corps part en texte simple, sans en-tête ajouté : Apps Script ne sait pas répondre
    // à la vérification que le navigateur ferait avant d'envoyer du JSON déclaré.
    const reponse = await fetch(ADRESSE_GOOGLE, {
      method: 'POST',
      body: JSON.stringify({ action, ...donnees }),
      redirect: 'follow',
      credentials: 'omit',
      signal: arret.signal,
    });
    texte = await reponse.text();
  } catch (erreur) {
    if (erreur.name === 'AbortError') throw new Refus('lent', 'Google met trop de temps à répondre. Réessaie.');
    throw new Refus('reseau', 'Pas de réponse. Vérifie ta connexion, puis réessaie.');
  } finally {
    clearTimeout(minuteur);
  }

  let resultat;
  try {
    resultat = JSON.parse(texte);
  } catch {
    throw new Refus('panne', 'Google a renvoyé une page d’erreur. Réessaie dans un instant.');
  }
  if (!resultat.ok) throw new Refus(resultat.code, resultat.message);
  return resultat.donnees;
}
