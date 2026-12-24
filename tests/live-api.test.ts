import { createHash, createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { handleGateway, type GatewayEnv } from '../api/gc';
import { createHttpApi } from '../src/api/http';
import { ApiError } from '../src/api/types';
import { createInitialState } from '../src/game/state';

const ENV: GatewayEnv = { appId: 'app-test', appSecret: 'test-secret-not-real', baseUrl: 'https://center.test/api/v1/gamecongthanh' };
const T0 = new Date(2026, 11, 24, 10, 0, 0).getTime();
const memory = () => { const data = new Map<string, string>(); return { data, get: async (k: string) => data.get(k) ?? null, set: async (k: string, v: string) => { data.set(k, v); } }; };
const ok = (data: unknown, status = 200) => new Response(JSON.stringify({ success: true, code: 'SUCCESS', message: 'OK', data }), { status, headers: { 'Content-Type': 'application/json' } });
const fail = (status: number, code: string, message: string) => new Response(JSON.stringify({ success: false, code, message }), { status, headers: { 'Content-Type': 'application/json' } });

/**
 * A stand-in for dev1002-api-center that checks the signature the way the real gateway middleware
 * does (written here independently, with node:crypto), then answers like the gamecongthanh workspace.
 */
function fakeCenter() {
  const seen: Array<{ method: string; path: string; body: string }> = [], nonces = new Set<string>();
  const db = { city: null as null | { revision: number; state: Record<string, unknown> }, kimNgan: 0, grants: [{ id: 'g1', kim_ngan: 100, reason: 'Quà admin', source: 'admin', created_at: 'x' }], tokens: 0, identity: null as null | Record<string, string>, access: 1 };
  const upstream = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input)), method = init?.method ?? 'GET', body = typeof init?.body === 'string' ? init.body : '', h = new Headers(init?.headers);
    const canonical = [method, url.pathname, '', h.get('X-Timestamp'), h.get('X-Nonce'), createHash('sha256').update(body).digest('hex')].join('\n');
    if (h.get('X-App-ID') !== ENV.appId || h.get('X-Signature') !== createHmac('sha256', ENV.appSecret!).update(canonical).digest('hex')) return fail(401, 'SIG_VERIFICATION_FAILED', 'Chữ ký không hợp lệ.');
    if (Math.abs(Date.now() / 1000 - Number(h.get('X-Timestamp'))) > 300) return fail(401, 'SIG_TIMESTAMP_EXPIRED', 'Hết hạn.');
    if (nonces.has(h.get('X-Nonce')!)) return fail(401, 'SIG_NONCE_REUSED', 'Trùng nonce.');
    nonces.add(h.get('X-Nonce')!);
    const path = url.pathname.replace('/api/v1/gamecongthanh', ''), json = body ? JSON.parse(body) : {};
    seen.push({ method, path, body });
    const user = { id: 'u1', username: 'kang', email: 'kang@example.com', display_name: 'Kang', created_at: 'x' };
    const pair = () => ({ access_token: `access-${db.access}`, refresh_token: `refresh-${db.access}`, expires_in: 3600 });
    if (path === '/time') return ok({ now: 1798088400000 });
    if (path === '/auth/register') return json.username === 'taken' ? fail(409, 'CITADEL_AUTH_USERNAME_TAKEN', 'Tên đăng nhập này đã có người dùng.') : ok({ user, ...pair(), first_login: true });
    if (path === '/auth/login') return json.password === 'secret1' ? ok({ user, ...pair(), first_login: !db.identity }) : fail(401, 'CITADEL_AUTH_BAD_CREDENTIALS', 'Sai tên đăng nhập hoặc mật khẩu.');
    if (path === '/auth/refresh') { if (json.refresh_token !== `refresh-${db.access}`) return fail(401, 'CITADEL_AUTH_REFRESH_EXPIRED', 'Phiên đã hết hạn.'); db.access++; return ok(pair()); }
    if (h.get('Authorization') !== `Bearer access-${db.access}`) return fail(401, 'AUTH_USER_TOKEN_INVALID', 'Phiên không hợp lệ.');
    if (path === '/auth/logout') return ok({ logged_out: true });
    if (path === '/city' && method === 'GET') return ok({ city: db.city && { version: 3, revision: db.city.revision, updated_at: 'x', state: { ...db.city.state, kimNgan: db.kimNgan } } });
    if (path === '/city' && method === 'PUT') {
      if (json.base_revision !== (db.city?.revision ?? 0)) return fail(409, 'CITADEL_CITY_CONFLICT', 'Thành đã được cập nhật ở thiết bị khác. Vui lòng tải lại.');
      db.city = { revision: (db.city?.revision ?? 0) + 1, state: json.state };
      return ok({ revision: db.city.revision, updated_at: 'x' });
    }
    if (path === '/camps') return ok({ camps: [{ id: 'doi_sim', name: 'Trại cướp Đồi Sim', level: 1, marchSec: 30, army: { militia: 2 }, gateHp: 200, cover: 0.6, loot: { gold: [70, 130], resources: {}, items: {} }, respawnMin: 10 }] });
    if (path === '/wallet') return ok({ kim_ngan: db.kimNgan, pending_grants: db.grants });
    if (path === '/wallet/grants/claim') { const g = db.grants.find((x) => x.id === json.grant_id); if (!g) return fail(409, 'CITADEL_GRANT_ALREADY_CLAIMED', 'Đã nhận.'); db.grants = db.grants.filter((x) => x !== g); db.kimNgan += g.kim_ngan; return ok({ kim_ngan: db.kimNgan, claimed: g }); }
    if (path === '/shop/premium/buy') { if (db.kimNgan < 50) return fail(402, 'CITADEL_SHOP_INSUFFICIENT_FUNDS', 'Không đủ Kim Ngân.'); db.kimNgan -= 50; db.tokens++; return ok({ kim_ngan: db.kimNgan, item: json.item, owned: db.tokens }); }
    if (path === '/city/identity') { if (db.identity && !db.tokens) return fail(409, 'CITADEL_IDENTITY_LOCKED', 'Cờ hiệu đã khoá.'); if (db.identity) db.tokens--; db.identity = json; return ok({ colours: json, identity_locked: true, identity_tokens_left: db.tokens }); }
    if (path === '/battles') return ok({ accepted: true, battle_id: 'b1' });
    return fail(404, 'WSP_ENDPOINT_NOT_FOUND', 'Không có.');
  }) as typeof fetch;
  return { upstream, seen, db };
}

/** The game's fetch, pointed at the gateway function instead of the network. */
const throughGateway = (upstream: typeof fetch): typeof fetch => ((input: RequestInfo | URL, init?: RequestInit) => handleGateway(new Request(`https://game.test${String(input)}`, init), ENV, upstream)) as typeof fetch;

describe('signing gateway', () => {
  it('signs a request the way api-center verifies it, and passes the answer back', async () => {
    const center = fakeCenter();
    const answer = await handleGateway(new Request('https://game.test/api/gc?path=/time'), ENV, center.upstream);
    expect(answer.status).toBe(200);
    expect((await answer.json()).data.now).toBe(1798088400000);
    expect(center.seen).toEqual([{ method: 'GET', path: '/time', body: '' }]);
  });

  it('never returns or forwards the secret, and refuses routes and methods outside the game', async () => {
    const center = fakeCenter();
    const text = await (await handleGateway(new Request('https://game.test/api/gc?path=/time'), ENV, center.upstream)).text();
    expect(text).not.toContain(ENV.appSecret);
    expect((await handleGateway(new Request('https://game.test/api/gc?path=/admin/wallet/grant', { method: 'POST', body: '{}' }), ENV, center.upstream)).status).toBe(404);
    expect((await handleGateway(new Request('https://game.test/api/gc?path=/time', { method: 'POST', body: '{}' }), ENV, center.upstream)).status).toBe(405);
    expect((await handleGateway(new Request('https://game.test/api/gc?path=/../../other/app'), ENV, center.upstream)).status).toBe(404);
    expect(center.seen.length).toBe(1);
  });

  it('says so plainly when the keys are not set, and turns away other websites', async () => {
    const center = fakeCenter();
    const unset = await handleGateway(new Request('https://game.test/api/gc?path=/time'), { baseUrl: ENV.baseUrl }, center.upstream);
    expect(unset.status).toBe(503);
    expect((await unset.json()).code).toBe('GATEWAY_NOT_CONFIGURED');
    const foreign = await handleGateway(new Request('https://game.test/api/gc?path=/time', { headers: { Origin: 'https://evil.example' } }), ENV, center.upstream);
    expect(foreign.status).toBe(403);
    const native = await handleGateway(new Request('https://game.test/api/gc?path=/time', { headers: { Origin: 'capacitor://localhost' } }), ENV, center.upstream);
    expect(native.headers.get('Access-Control-Allow-Origin')).toBe('capacitor://localhost');
    expect(center.seen.length).toBe(1);
  });
});

describe('live API client, through the gateway', () => {
  const setup = () => { const center = fakeCenter(), store = memory(); let clock = T0; return { center, store, api: createHttpApi(store, '/api/gc', throughGateway(center.upstream), () => clock), tick: (ms: number) => { clock += ms; } }; };

  it('registers, creates the city with revision 0, and reloads it with the server\'s figures', async () => {
    const { api, center } = setup();
    expect(await api.serverTime()).toBe(1798088400000);
    const session = await api.register({ username: 'kang', email: 'kang@example.com', password: 'secret1', displayName: 'Kang' });
    expect(session.firstLogin).toBe(true);
    expect(session.account.displayName).toBe('Kang');
    expect(await api.loadCity(session)).toBeNull();
    const state = createInitialState(T0); state.treasury = 777;
    await api.saveCity(session, state, true);
    expect(JSON.parse(center.seen.at(-1)!.body).base_revision).toBe(0);
    center.db.kimNgan = 40;
    const loaded = (await api.loadCity(session))!;
    expect(loaded.treasury).toBe(777);
    expect(loaded.kimNgan).toBe(40);
    expect((await api.listCamps(session))[0].id).toBe('doi_sim');
  });

  it('shows the server\'s refusal as an ApiError with its code and message', async () => {
    const { api } = setup();
    await expect(api.register({ username: 'taken', email: 'a@b.co', password: 'secret1' })).rejects.toMatchObject({ code: 'CITADEL_AUTH_USERNAME_TAKEN', status: 409, message: 'Tên đăng nhập này đã có người dùng.' });
    await expect(api.login({ login: 'kang', password: 'wrong-one' })).rejects.toBeInstanceOf(ApiError);
  });

  it('batches city saves, keeps the newest, and advances the revision each time', async () => {
    const { api, center, tick } = setup(), session = await api.login({ login: 'kang', password: 'secret1' });
    const state = createInitialState(T0);
    await api.saveCity(session, state, true);
    const puts = () => center.seen.filter((r) => r.method === 'PUT').length;
    for (let i = 0; i < 5; i++) { state.treasury = 100 + i; void api.saveCity(session, state); } // five quick changes
    expect(puts()).toBe(1);
    tick(9000);
    await api.saveCity(session, state);
    expect(puts()).toBe(2);
    expect(center.db.city).toMatchObject({ revision: 2 });
    expect(center.db.city!.state.treasury).toBe(104);
  });

  it('stops saving and tells the game when another device has moved the city on', async () => {
    const { api, center } = setup(), session = await api.login({ login: 'kang', password: 'secret1' });
    await api.saveCity(session, createInitialState(T0), true);
    center.db.city!.revision = 9; // someone else saved
    let conflicts = 0;
    api.onCityConflict(() => { conflicts++; });
    await api.saveCity(session, createInitialState(T0), true);
    await api.saveCity(session, createInitialState(T0), true);
    expect(conflicts).toBe(1);
    expect(center.db.city!.revision).toBe(9);
  });

  it('resets a player by overwriting the city with a brand-new one', async () => {
    const { api, center } = setup(), session = await api.login({ login: 'kang', password: 'secret1' });
    const state = createInitialState(T0); state.treasury = 99999;
    await api.saveCity(session, state, true);
    await api.resetPlayer(session);
    expect(center.db.city!.state.treasury).toBe(createInitialState(T0).treasury);
    expect(center.db.city!.revision).toBe(2);
  });

  it('renews an expired access token once and carries on', async () => {
    const { api, center } = setup(), session = await api.login({ login: 'kang', password: 'secret1' });
    center.db.access = 5; // every token issued so far is now stale
    await expect(api.listCamps(session)).rejects.toMatchObject({ code: 'AUTH_USER_TOKEN_INVALID' }); // refresh token is stale too
    const fresh = setup(), s2 = await fresh.api.login({ login: 'kang', password: 'secret1' });
    const realUpstream = fresh.center.upstream; let expireOnce = true;
    const flaky = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (expireOnce && String(input).endsWith('/camps')) { expireOnce = false; return fail(401, 'AUTH_USER_TOKEN_INVALID', 'Phiên không hợp lệ.'); }
      return realUpstream(input, init);
    }) as typeof fetch;
    const api2 = createHttpApi(fresh.store, '/api/gc', throughGateway(flaky));
    expect((await api2.resume())!.playerId).toBe(s2.playerId);
    expect((await api2.listCamps(s2)).length).toBe(1);
    expect(fresh.center.seen.filter((r) => r.path === '/auth/refresh').length).toBe(2); // once to resume, once for the expired token
  });

  it('collects waiting Kim ngân, buys a token, and sets then changes the banner on the server', async () => {
    const { api, center, store } = setup(), session = await api.login({ login: 'kang', password: 'secret1' });
    expect(await api.syncWallet(session)).toEqual({ kimNgan: 100, claimed: [{ id: 'g1', kimNgan: 100, reason: 'Quà admin' }] });
    expect(await api.syncWallet(session)).toEqual({ kimNgan: 100, claimed: [] });
    const pick = { emblem: 'lotus', flag: 'azure', uniform: 'jade' };
    expect(await api.setIdentity(session, pick)).toEqual({ colours: pick, identityLocked: true, tokensLeft: 0 });
    await expect(api.setIdentity(session, { ...pick, emblem: 'sun' })).rejects.toMatchObject({ code: 'CITADEL_IDENTITY_LOCKED' });
    expect(await api.buyPremiumItem(session, 'identity_token')).toEqual({ kimNgan: 50, item: 'identity_token', owned: 1 });
    expect((await api.setIdentity(session, { ...pick, emblem: 'sun' })).tokensLeft).toBe(0);
    expect(center.db.identity).toMatchObject({ emblem: 'sun' });
    expect((await api.submitBattle(session, { kind: 'assault', input: { seed: 1, defenders: [], attackers: [], gateHp: 1, cover: 1, ram: false, ladders: 1, exposedCivilians: 0 }, winner: 'attacker', ticks: 9, campId: 'doi_sim' })).accepted).toBe(true);
    expect(JSON.parse(center.seen.at(-1)!.body).camp_id).toBe('doi_sim');
    expect([...store.data.values()].join('')).not.toContain('secret1'); // the password is never kept on the device
    await api.logout(session);
    expect(await api.resume()).toBeNull();
  });
});
