// Les papiers cadeaux : un fond, un motif dessiné ici, un ruban assorti.

const repeter = (n, angle, forme) => Array.from({ length: n }, (_, i) => `<g transform="rotate(${i * angle})">${forme}</g>`).join('');
const poser = (x, y, forme, tour = 0) => `<g transform="translate(${x} ${y}) rotate(${tour})">${forme}</g>`;

function sapins() {
  const etages = '<path fill="#F5C6CE" d="M0-26 10-11H5L15 4H8L18 19H-18L-8 4H-15L-5-11H-10Z"/><path fill="#D9A03A" d="M-3 19H3V27H-3Z"/>';
  const feuille = '<path fill="#2C6B58" d="M0-27C13-12 15 2 11 11 8 18-8 18-11 11-15 2-13-12 0-27Z"/><path fill="none" stroke="#F5C6CE" stroke-width="1.8" stroke-linecap="round" d="M0-16V27M0-4 6-10M0-4-6-10M0 6 7-1M0 6-7-1"/>';
  const point = '<circle r="2.4" fill="#D9A03A"/>';
  return poser(35, 36, etages) + poser(105, 106, etages) + poser(105, 36, feuille) + poser(35, 106, feuille)
    + poser(70, 14, point) + poser(70, 84, point) + poser(0, 70, point) + poser(140, 70, point);
}

function baies() {
  const rameau = '<path fill="none" stroke="#0F4236" stroke-width="2" stroke-linecap="round" d="M0 26C-2 10 2-6 0-22"/>'
    + [[-1, 14, -58], [1, 6, 58], [-1, -4, -52], [1, -12, 52]].map(([s, y, a]) => `<g transform="translate(0 ${y}) rotate(${a})"><path fill="#0F4236" d="M0 0C6-5 6-14 0-20-6-14-6-5 0 0Z"/></g>`).join('')
    + '<g fill="#BE1E3C"><circle cx="0" cy="-26" r="5"/><circle cx="-8" cy="-20" r="4"/><circle cx="8" cy="-20" r="4"/></g>';
  const baie = '<circle r="3.4" fill="#BE1E3C"/>';
  return poser(35, 38, rameau, 14) + poser(105, 108, rameau, -14) + poser(105, 34, baie) + poser(94, 44, baie) + poser(35, 104, baie) + poser(46, 114, baie);
}

function rayures() {
  return '<path fill="#F5C6CE" d="M20 0H48V140H20ZM90 0H118V140H90Z"/><path fill="#8E1029" d="M4 0H8V140H4ZM60 0H64V140H60ZM74 0H78V140H74ZM130 0H134V140H130Z"/>';
}

function etoiles() {
  const rose = (c) => repeter(8, 45, `<path fill="${c}" d="M0-3 6-12 0-25-6-12Z"/>`);
  const petite = repeter(4, 45, '<path stroke="#F5C6CE" stroke-width="2" stroke-linecap="round" d="M0-6V6"/>');
  return poser(35, 35, rose('#E9B949')) + poser(105, 105, rose('#E9B949')) + poser(105, 35, petite) + poser(35, 105, petite);
}

function flocons() {
  const branche = '<path fill="none" stroke-width="2.6" stroke-linecap="round" d="M0 0V-24M0-10 7-17M0-10-7-17"/>';
  const flocon = (c) => `<g stroke="${c}">${repeter(6, 60, branche)}</g>`;
  const point = (c) => `<circle r="3" fill="${c}"/>`;
  return poser(35, 35, flocon('#24506B')) + poser(105, 105, flocon('#fff')) + poser(105, 35, point('#fff')) + poser(35, 105, point('#24506B'));
}

function confettis() {
  const demi = (c) => `<path fill="${c}" d="M-15 0A15 15 0 0 1 15 0Z"/>`;
  const arc = (c) => `<path fill="none" stroke="${c}" stroke-width="5" d="M-11 0A11 11 0 0 1 11 0"/>`;
  const rond = (c) => `<circle r="6" fill="${c}"/>`;
  return poser(30, 32, demi('#BE1E3C'), 24) + poser(104, 26, arc('#0F4236'), -40) + poser(68, 66, demi('#0F4236'), 200)
    + poser(22, 100, arc('#fff'), 120) + poser(112, 96, demi('#fff'), -70) + poser(66, 116, arc('#BE1E3C'), 10)
    + poser(66, 14, rond('#fff')) + poser(116, 62, rond('#BE1E3C')) + poser(20, 66, rond('#0F4236'));
}

export const PAPIERS = {
  sapins: { nom: 'Sapins', fond: '#0F4236', ruban: '#BE1E3C', surRuban: '#FFFFFF', motif: sapins() },
  baies: { nom: 'Baies', fond: '#F5C6CE', ruban: '#0F4236', surRuban: '#FFFFFF', motif: baies() },
  rayures: { nom: 'Rayures', fond: '#BE1E3C', ruban: '#0F4236', surRuban: '#FFFFFF', motif: rayures() },
  etoiles: { nom: 'Étoiles', fond: '#1B3350', ruban: '#D9A03A', surRuban: '#12241E', motif: etoiles() },
  flocons: { nom: 'Flocons', fond: '#B5D3E1', ruban: '#BE1E3C', surRuban: '#FFFFFF', motif: flocons() },
  confettis: { nom: 'Confettis', fond: '#E8B44B', ruban: '#0F4236', surRuban: '#FFFFFF', motif: confettis() },
};

const noms = Object.keys(PAPIERS);

/** Donne à un élément les couleurs d'un papier. Le CSS s'occupe du reste. */
export function habiller(element, nom) {
  const papier = PAPIERS[nom] || PAPIERS.sapins;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="140" height="140" viewBox="0 0 140 140">${papier.motif}</svg>`;
  element.style.setProperty('--fond', papier.fond);
  element.style.setProperty('--ruban', papier.ruban);
  element.style.setProperty('--sur-ruban', papier.surRuban);
  element.style.setProperty('--motif', `url("data:image/svg+xml,${encodeURIComponent(svg)}")`);
  return element;
}

/** Toujours le même papier pour le même cadeau, mais jamais celui de la liste, déjà en haut de page. */
export function papierDuCadeau(id, papierListe) {
  const choix = noms.filter((n) => n !== papierListe);
  let somme = 0;
  for (const lettre of id) somme = (somme * 31 + lettre.charCodeAt(0)) >>> 0;
  return choix[somme % choix.length];
}

export function noeud() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 240 170');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('noeud');
  // Dessin fixe, sans texte venant de quelqu'un.
  const boucle = '<path class="n-base" d="M118 74C96 34 52 6 26 14 4 21 6 62 24 80 44 100 92 92 118 80Z"/>'
    + '<path class="n-creux" d="M108 74C88 50 56 32 40 36 26 40 28 62 40 70 56 80 88 80 108 76Z"/>'
    + '<path class="n-clair" d="M26 14C52 6 96 34 118 74 92 46 58 26 34 28 20 30 14 40 12 50 8 32 12 18 26 14Z"/>';
  const pan = '<path class="n-base" d="M112 82C100 110 78 134 46 156L70 152 78 168C104 144 122 114 126 86Z"/>'
    + '<path class="n-sombre" d="M112 82C108 92 103 101 97 110 108 104 118 96 124 90L126 86Z"/>';
  svg.innerHTML = `${pan}<g transform="translate(240 0) scale(-1 1)">${pan}</g>${boucle}<g transform="translate(240 0) scale(-1 1)">${boucle}</g>`
    + '<path class="n-base" d="M104 62C110 57 130 57 136 62 140 72 140 86 136 96 130 101 110 101 104 96 100 86 100 72 104 62Z"/>'
    + '<path class="n-clair" d="M108 62C113 59 121 59 124 61 119 70 118 88 122 99 114 100 108 98 106 95 103 84 103 72 108 62Z"/>';
  return svg;
}
