/** 9×9 pixel icons, drawn as crisp SVG so they scale by whole pixels with the rest of the art. */
const COLOURS: Record<string, string> = {
  k: '#1a1420', y: '#ffd96a', o: '#f7b23e', w: '#f4efe2', s: '#a8958c', d: '#645866', b: '#7a5433', n: '#be8f52',
  r: '#b8352a', e: '#8fb552', t: '#3f7a70', u: '#4a6494', p: '#eab98c',
};

const MAPS: Record<string, string> = {
  coin: '..kkkkk..|.kyyyyyk.|kyyoooyyk|kyoyyyoyk|kyoyyyoyk|kyoyyyoyk|kyyoooyyk|.kyyyyyk.|..kkkkk..',
  food: '...e.e...|..e.e.e..|...e.e...|kkkkkkkkk|kwwwwwwwk|kwwwwwwwk|.kwwwwwk.|..kkkkk..|.........',
  wood: '.........|.kkkkkk..|kbbbbbbkk|kbnbbnbkn|kbbbbbbkn|kbnbbnbkn|kbbbbbbkk|.kkkkkk..|.........',
  stone: '.........|...kkk...|..kssskk.|.ksswssdk|kssssssdk|kssssddk.|kdsssddk.|.kkkkkk..|.........',
  people: '...kkk...|..kpppk..|..kpppk..|...kkk...|.kkuuukk.|kuuuuuuuk|kuuuuuuuk|kuuuuuuuk|.kkkkkkk.',
  shield: '.kkkkkkk.|kuuuwuuuk|kuuuwuuuk|kwwwwwwwk|kuuuwuuuk|kuuuwuuuk|.kuuwuuk.|..kuwuk..|...kkk...',
  bag: '...kkk...|..kb.bk..|.kkkkkkk.|kbbbbbbbk|kbnbbbnbk|kbbbybbbk|kbbbbbbbk|kbbbbbbbk|.kkkkkkk.',
  scroll: '.kkkkkkk.|kwwwwwwwk|.kwkkkwk.|.kwwwwwk.|.kwkkkwk.|.kwwwwwk.|.kwkkwwk.|kwwwwwwwk|.kkkkkkk.',
  chest: '.kkkkkkk.|kbbbbbbbk|kbnnnnnbk|kkkkykkkk|kbbbybbbk|kbbbbbbbk|kbnnnnnbk|kbbbbbbbk|kkkkkkkkk',
  hammer: '.kkkkk...|kdddddk..|kdddddk..|.kkbkk...|...kbk...|....kbk..|.....kbk.|......kbk|.......k.',
  hourglass: 'kkkkkkkkk|.kwwwwwk.|..kyyyk..|...kyk...|....k....|...kwk...|..kwywk..|.kyyyyyk.|kkkkkkkkk',
  seed: '....e....|...eee...|....e.e..|..e.e....|...ee....|..kkkkk..|.kbbbbbk.|.kbnbnbk.|..kkkkk..',
  fish: '.........|..kkkk..k|.kttttkkt|kttwtttkt|ktkttttt.|ktttttkkt|.kttttk.k|..kkkk...|.........',
  hide: 'k.kkkkk.k|kkbbbbbkk|.kbnnnbk.|.kbnnnbk.|kkbnnnbkk|kbbnnnbbk|.kbnnnbk.|kkbbbbbkk|k.kkkkk.k',
  egg: '.........|...kkk...|..kwwwk..|.kwwwwwk.|.kwwwwwk.|kwwwwwwwk|kwwwwwwwk|.kwwwwwk.|..kkkkk..',
  barn: '....k....|...krk...|..krrrk..|.krrrrrk.|krrrrrrrk|kwkkkkkwk|kwkbbbkwk|kwkbbbkwk|kkkkkkkkk',
  shop: 'kkkkkkkkk|krwrwrwrk|krwrwrwrk|.kkkkkkk.|.kbbbbbk.|.kbnnnbk.|.kbnnnbk.|.kbbbbbk.|.kkkkkkk.',
  gem: '.........|..kkkkk..|.kwuuutk.|kwuuuuutk|.kuuuttk.|..kuutk..|...ktk...|....k....|.........',
  sword: '.......kk|......kwk|.....kwk.|....kwk..|k..kwk...|.kkwk....|.kbk.....|kbkkk....|kk.......',
  flag: 'kk.......|kkrrrrr..|kkrryrrrr|kkrrrrrr.|kkrrrr...|kk.......|kk.......|kk.......|kk.......',
};

export function icon(name: string, size = 18): string {
  const rows = (MAPS[name] ?? MAPS.coin).split('|');
  let rects = '';
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.') rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${COLOURS[ch]}"/>`; }));
  return `<svg class="px-icon" width="${size}" height="${size}" viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
}
