/* Ingebouwde eiwit tabel — indicatieve waarden (NEVO/USDA-achtig).
 * p100 = eiwit per 100 g; pg = gewicht van 1 portie/stuk in gram.
 * perPortie wordt automatisch berekend = p100 * pg / 100. */
const FOODS = [
  { n: 'Kipfilet (gegrild)', a: ['kip', 'kipfilet'], p100: 23, pg: 120 },
  { n: 'Kip (met vel)', a: ['kip met vel', 'dij'], p100: 18, pg: 150 },
  { n: 'Kipgehakt', a: ['gehakt kip'], p100: 20, pg: 100 },
  { n: 'Biefstuk', a: ['bief', 'biefstuk', 'biefstuk'], p100: 26, pg: 150 },
  { n: 'Varkenshaas', a: ['varken', 'varkenshaas'], p100: 22, pg: 130 },
  { n: 'Rundergehaktbal', a: ['gehaktbal', 'balletje'], p100: 20, pg: 70 },
  { n: 'Zalm', a: ['zalm'], p100: 20, pg: 125 },
  { n: 'Haring', a: ['haring'], p100: 18, pg: 100 },
  { n: 'Tonijn (blik, water)', a: ['tonijn'], p100: 26, pg: 150 },
  { n: 'Makreel', a: ['makreel'], p100: 19, pg: 100 },
  { n: 'Ei (gekookt)', a: ['ei', 'eieren', 'eitje'], p100: 13, pg: 50 },
  { n: 'Eiwit', a: ['eiwit'], p100: 11, pg: 30 },
  { n: 'Kaas jong', a: ['kaas jong', 'kaas'], p100: 25, pg: 30 },
  { n: 'Kaas oud', a: ['kaas oud', 'oude kaas'], p100: 27, pg: 30 },
  { n: 'Brie', a: ['brie'], p100: 20, pg: 40 },
  { n: 'Kwark (volle)', a: ['kwark'], p100: 8, pg: 200 },
  { n: 'Yoghurt (volle)', a: ['yoghurt', 'yoghurt vol'], p100: 3.5, pg: 150 },
  { n: 'Griekse yoghurt', a: ['griekse yoghurt', 'griekse'], p100: 10, pg: 170 },
  { n: 'Melk (volle)', a: ['melk', 'glas melk'], p100: 3.4, pg: 250 },
  { n: 'Havermelk', a: ['havermelk'], p100: 1, pg: 250 },
  { n: 'Havermout', a: ['havermout', 'oatmeal'], p100: 13, pg: 40 },
  { n: 'Brood volkoren', a: ['brood', 'snee brood', 'boterham'], p100: 9, pg: 30 },
  { n: 'Pindakaas', a: ['pindakaas'], p100: 25, pg: 15 },
  { n: 'Hummus', a: ['hummus'], p100: 8, pg: 50 },
  { n: 'Tofu', a: ['tofu'], p100: 8, pg: 100 },
  { n: 'Tempeh', a: ['tempeh'], p100: 19, pg: 100 },
  { n: 'Kidneybonen (blik)', a: ['bonen', 'kidneybonen', 'bruine bonen'], p100: 8, pg: 150 },
  { n: 'Linzen (gekookt)', a: ['linzen'], p100: 9, pg: 200 },
  { n: 'Kikkererwten', a: ['kikkererwten'], p100: 9, pg: 150 },
  { n: 'Noten (gemengd)', a: ['noten', 'handje noten', 'amandelen'], p100: 15, pg: 30 },
  { n: 'Amandelen', a: ['amandelen'], p100: 21, pg: 30 },
  { n: 'Chocolade (puur)', a: ['chocolade', 'chocola'], p100: 7, pg: 20 },
  { n: 'Chips', a: ['chips'], p100: 7, pg: 30 },
  { n: 'Rijst (gekookt)', a: ['rijst'], p100: 2.7, pg: 150 },
  { n: 'Pasta (gekookt)', a: ['pasta'], p100: 5, pg: 200 },
  { n: 'Aardappelen (gekookt)', a: ['aardappel', 'aardappelen'], p100: 2, pg: 200 },
  { n: 'Banaan', a: ['banaan'], p100: 1.1, pg: 120 },
  { n: 'Appel', a: ['appel'], p100: 0.3, pg: 150 },
  { n: 'Soep (groente)', a: ['soep'], p100: 2, pg: 300 },
  { n: 'Pizza (stuk)', a: ['pizza'], p100: 11, pg: 100 }
].map(f => ({ ...f, perPortie: +(f.p100 * f.pg / 100).toFixed(1) }));

function findFood(text) {
  const t = text.toLowerCase();
  for (const f of FOODS) {
    if (f.a.some(alias => t.includes(alias))) return f;
  }
  return null;
}
