# Installer Emballé

Le site va sur GitHub. Les listes vont dans un Google Sheets à toi. Tout est gratuit.

## 1. Le programme Google

1. Ouvre [sheets.new](https://sheets.new) et nomme le fichier **Emballé**.
2. Menu **Extensions > Apps Script**. Efface ce qui est écrit, colle tout le contenu de `google/Code.gs`, puis enregistre.
3. Facultatif : dans la petite liste déroulante en haut, à côté de **Exécuter**, choisis **installer**, puis clique sur **Exécuter**. Sinon, passe directement à **Déployer** : les onglets se créent à la première liste.
4. À ce moment-là ou pendant le déploiement, Google demande ton autorisation et prévient que l'application n'est pas validée. C'est normal : c'est ton propre programme. Clique sur **Paramètres avancés**, puis **Accéder à…**, puis autorise. Il n'a accès qu'à ce fichier, pas au reste de ton Drive.
5. En haut à droite : **Déployer > Nouveau déploiement**. Avec la roue dentée, choisis **Application Web**, puis :
   - Exécuter en tant que : **Moi**
   - Qui a accès : **Tout le monde** (surtout pas « Tout le monde disposant d'un compte Google », sinon tes proches seront bloqués)
6. Clique sur **Déployer** et copie l'**URL de l'application Web**. Elle finit par `/exec`.

**Vérifie :** ouvre cette adresse dans une fenêtre de navigation privée. Tu dois lire « Le programme Emballé fonctionne ». C'est seulement la mise en ligne : l'étape 4 vérifie le reste.

## 2. Relier le site

Ouvre `docs/config.js` et colle l'adresse entre les guillemets :

```js
export const ADRESSE_GOOGLE = 'https://script.google.com/macros/s/…/exec';
```

Cette adresse n'est pas un secret : elle peut aller sur GitHub.

## 3. Mettre le site sur GitHub

1. Mets le dossier du projet dans un dépôt **public**.
2. Dans le dépôt : **Settings > Pages**. Source : **Deploy from a branch**, branche `main`, dossier `/docs`.
3. Après une minute ou deux, le site est à l'adresse `https://ton-nom.github.io/nom-du-depot/`.

## 4. Vérifier pour de vrai

Depuis le dossier du projet, avec l'adresse déjà collée dans `config.js` :

```powershell
node outils/verifier.js
```

Il crée une liste d'essai dans ton Google Sheets, envoie deux réservations en même temps, vérifie qu'une seule passe, puis efface tout.

Ensuite, sur le site : crée une liste, ouvre le lien des proches en navigation privée, réserve un cadeau, et regarde que rien ne change dans ta liste à toi.

## Les séries (mangas, BD)

Dans **Ajouter une idée**, choisis **Une série**. Écris le nom, puis « J'ai jusqu'au tome 5 ». « Dernier tome voulu » est facultatif : vide, la série continue sans fin.

- Tes proches voient une étagère et cochent les tomes qu'ils offrent. Seuls ces tomes s'emballent, les autres restent libres.
- Quand tu as de nouveaux tomes, change « J'ai jusqu'au tome ». Si quelqu'un avait réservé un tome que tu ne demandes plus, cette personne est prévenue, et toi non.
- Une idée simple ne peut pas devenir une série. Retire-la et ajoute-la à nouveau.

## Garder la surprise

- Les réservations sont dans un onglet masqué du Google Sheets. **Ne l'affiche pas** : tu verrais qui t'offre quoi.
- N'ouvre pas ta propre liste en navigation privée ou sur un autre appareil avec le lien des proches. Utilise **ton lien à toi** (bouton « Copier mon lien »).

## Si quelque chose coince

| Problème | Solution |
|---|---|
| Quelqu'un a perdu son lien à lui | Dans l'onglet **Listes** du Google Sheets, prends son code (`L…`) et sa clé (`K…`). Son lien : `adresse-du-site/#/a-moi/L…/K…` |
| Un proche ne peut plus annuler (autre téléphone, navigateur vidé) | Affiche l'onglet masqué et supprime la ligne de sa réservation (pour une série, il peut y en avoir plusieurs). Si c'est ta liste, demande à quelqu'un d'autre de le faire. |
| Le site dit « Pas de réponse » alors qu'internet marche | Vérifie « Qui a accès : Tout le monde » et que l'adresse finit par `/exec`. |

## Changer le programme Google plus tard

Quand le programme et le site changent ensemble, mets toujours **Google à jour en premier**, lance `node outils/verifier.js`, puis publie le site.

Colle le nouveau code, puis **Déployer > Gérer les déploiements > crayon > Version : Nouvelle version > Déployer**. Ne fais pas « Nouveau déploiement » : l'adresse changerait.

## Essayer sur ton PC

```powershell
node outils/essai.js
```

Puis ouvre http://localhost:5178. Rien n'est envoyé en ligne et tout est oublié à l'arrêt. Les tests : `node --test outils/tests.js`.
