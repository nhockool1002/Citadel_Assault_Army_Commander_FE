// Equal-money duels between the 21 national troop roles and four common units, on open ground.
// npx esbuild tools/modern/balance_duels.ts --bundle --platform=node --format=esm --outfile=/tmp/balance_duels.mjs --log-level=error --loader:.json=json && node /tmp/balance_duels.mjs [budget]
import { ROLE_IDS, ROLES, UNITS, duel } from './balance_lib';
const budget = +(process.argv[2] ?? 3000), commons = ['rifleman', 'mg', 'light_tank', 'mbt'], all = [...ROLE_IDS.map(r => `r_${r}`), ...commons];
const margin: Record<string, Record<string, number>> = {}, stale: string[] = [];
for (const a of all) margin[a] = {};
for (let i = 0; i < all.length; i++) { for (let j = i + 1; j < all.length; j++) {
  const a = all[i], b = all[j]; let m = 0, n = 0, hung = false;
  for (const flip of [false, true]) for (const gap of [14, 20]) { const d = duel(a, b, budget, gap, flip); m += d.left[0] - d.left[1]; n++; if (d.left[0] > 0 && d.left[1] > 0) hung = true; }
  margin[a][b] = m / n; margin[b][a] = -m / n; if (hung) stale.push(`${a}/${b}`);
} process.stderr.write('.'); }
process.stderr.write('\n');
const short = (s: string) => s.replace('r_', '').slice(0, 5).padStart(5);
console.log(`Budget $${budget}. Cell = row's share of money left minus column's (average of 4 stagings); + means row wins.`);
console.log(' '.repeat(11) + all.map(short).join(' '));
for (const a of all) console.log(a.replace('r_', '').padEnd(10) + ' ' + all.map(b => a === b ? '    .' : (margin[a][b] * 100).toFixed(0).padStart(5)).join(' '));
console.log('\nrole        cost   hp  dmg  rng   cd  dps/$100  W-L-D vs roles(20)  mean   rifleman   mg  light_tank  mbt');
const rows = ROLE_IDS.map(r => { const a = `r_${r}`, k = ROLES[r]; let W = 0, L = 0, D = 0, s = 0; for (const o of ROLE_IDS) { if (o === r) continue; const m = margin[a][`r_${o}`]; s += m; if (m > 0.05) W++; else if (m < -0.05) L++; else D++; }
  return { r, k, W, L, D, mean: s / 20, c: commons.map(c => margin[a][c]) }; }).sort((x, y) => y.mean - x.mean);
for (const { r, k, W, L, D, mean, c } of rows) console.log(r.padEnd(10) + `${k.cost}`.padStart(5) + `${k.hp}`.padStart(5) + `${k.damage}`.padStart(5) + `${k.range}`.padStart(5) + `${k.cooldown}`.padStart(5) + (k.damage / k.cooldown * 20 / k.cost * 100).toFixed(1).padStart(9) + `${W}-${L}-${D}`.padStart(14) + (mean * 100).toFixed(0).padStart(12) + c.map(v => (v * 100).toFixed(0).padStart(9)).join(''));
console.log('\ncommons vs roles (mean margin):', commons.map(c => `${c} ${(ROLE_IDS.reduce((s, r) => s + margin[c][`r_${r}`], 0) / 21 * 100).toFixed(0)}`).join(', '));
console.log('duels where both sides still stood at the end (stalemate or time): ' + (stale.join(' ') || 'none'));
void UNITS;
