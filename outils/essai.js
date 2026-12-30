// node outils/essai.js   puis ouvrir http://localhost:5178
// Le vrai site et le vrai programme Google, sur ce PC. Tout est oublié à l'arrêt.
// Avec « node outils/essai.js --vrai », le site utilise l'adresse de docs/config.js, donc le vrai Google.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { creerGoogle } = require('./faux-google.js');

const PORT = Number(process.env.PORT || 5178);
const DELAI = Number(process.env.DELAI || 900); // Google répond en une à trois secondes.
const SITE = path.join(__dirname, '..', 'docs');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.txt': 'text/plain' };
const google = creerGoogle();
const VRAI = process.argv.includes('--vrai');

http.createServer((demande, reponse) => {
  const chemin = decodeURIComponent(new URL(demande.url, 'http://localhost').pathname);
  const envoyer = (code, type, corps) => {
    reponse.writeHead(code, { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-store' });
    reponse.end(corps);
  };

  if (chemin === '/google') {
    let corps = '';
    demande.on('data', (morceau) => { corps += morceau; });
    demande.on('end', () => setTimeout(() => envoyer(200, 'application/json', google.poster(corps)), DELAI));
    return;
  }
  if (chemin === '/config.js' && !VRAI) return envoyer(200, TYPES['.js'], "export const ADRESSE_GOOGLE = '/google';");

  const fichier = path.join(SITE, chemin === '/' ? 'index.html' : chemin);
  if (!fichier.startsWith(SITE + path.sep) || !fs.existsSync(fichier)) return envoyer(404, 'text/plain', 'Introuvable');
  envoyer(200, TYPES[path.extname(fichier)] || 'application/octet-stream', fs.readFileSync(fichier));
}).listen(PORT, '127.0.0.1', () => console.log(`Essai prêt : http://localhost:${PORT}`));
