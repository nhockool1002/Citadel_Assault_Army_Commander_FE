/**
 * Signing gateway between the game and dev1002-api-center.
 *
 * Every api-center call must carry an HMAC signature made with the app secret. The secret cannot
 * ship inside the game (a web bundle or an APK can be read by anyone), so the game calls this
 * function instead; it adds the signature on the server and forwards the request.
 *
 * Deployed as a Vercel Function at /api/gc. Reads three server-only environment variables:
 * GAMECONGTHANH_APP_ID, GAMECONGTHANH_APP_SECRET, GAMECONGTHANH_API_BASE_URL.
 * Optional: GAMECONGTHANH_ALLOWED_ORIGINS (comma-separated) for builds served from another origin.
 *
 * The game asks for `/api/gc?path=/city`; only the routes listed below are forwarded.
 */
declare const process: { env: Record<string, string | undefined> };

export interface GatewayEnv { appId?: string; appSecret?: string; baseUrl?: string; allowedOrigins?: string }

/** The game's own endpoints. Anything else is refused, so this cannot be used to sign arbitrary calls. */
const ROUTES: Record<string, readonly string[]> = {
  '/auth/register': ['POST'], '/auth/login': ['POST'], '/auth/refresh': ['POST'], '/auth/logout': ['POST'],
  '/time': ['GET'], '/city': ['GET', 'PUT'], '/city/identity': ['POST'], '/camps': ['GET'],
  '/wallet': ['GET'], '/wallet/grants/claim': ['POST'], '/shop/premium/buy': ['POST'], '/battles': ['POST'],
  '/world/players': ['GET'], '/world/scout': ['POST'], '/world/attack': ['POST'], '/ranking': ['GET'],
};
/** A saved city may be up to 256 KB; leave room for the envelope around it. */
const MAX_BODY_BYTES = 320 * 1024;
/** The native shells load the game from these origins. */
const NATIVE_ORIGINS = ['capacitor://localhost', 'https://localhost', 'http://localhost'];

const hex = (bytes: ArrayBuffer): string => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
const encoder = new TextEncoder();
export const sha256Hex = async (text: string): Promise<string> => hex(await crypto.subtle.digest('SHA-256', encoder.encode(text)));
export async function hmacSha256Hex(secret: string, text: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, encoder.encode(text)));
}
/** METHOD, PATH, SORTED_QUERY, timestamp, nonce and SHA-256 of the raw body, one per line (api-center, section 5.2). */
export const canonicalString = (method: string, path: string, sortedQuery: string, timestamp: string, nonce: string, bodyHash: string): string =>
  [method, path, sortedQuery, timestamp, nonce, bodyHash].join('\n');

const failure = (status: number, code: string, message: string, headers: HeadersInit): Response =>
  new Response(JSON.stringify({ success: false, code, message, timestamp: Math.floor(Date.now() / 1000) }), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers } });

export async function handleGateway(request: Request, env: GatewayEnv, upstream: typeof fetch = fetch): Promise<Response> {
  const url = new URL(request.url), origin = request.headers.get('Origin');
  // Browsers send Origin on cross-site calls. Same-origin calls pass; others must be on the list.
  const allowed = [...NATIVE_ORIGINS, ...(env.allowedOrigins ?? '').split(',').map((o) => o.trim()).filter(Boolean)];
  const sameOrigin = !origin || origin === url.origin, cors: Record<string, string> = sameOrigin || !allowed.includes(origin!) ? {}
    : { 'Access-Control-Allow-Origin': origin!, 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS', 'Access-Control-Max-Age': '600', Vary: 'Origin' };
  if (!sameOrigin && !allowed.includes(origin!)) return failure(403, 'GATEWAY_ORIGIN_DENIED', 'Nguồn gọi không được phép.', {});
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

  const path = url.searchParams.get('path') ?? '', methods = ROUTES[path];
  if (!methods) return failure(404, 'GATEWAY_ROUTE_NOT_FOUND', 'Đường dẫn không được hỗ trợ.', cors);
  if (!methods.includes(request.method)) return failure(405, 'GATEWAY_METHOD_NOT_ALLOWED', 'Phương thức không được hỗ trợ.', cors);
  if (!env.appId || !env.appSecret || !env.baseUrl) return failure(503, 'GATEWAY_NOT_CONFIGURED', 'Máy chủ game chưa được cấu hình. Vui lòng thử lại sau.', cors);

  const body = request.method === 'GET' ? '' : await request.text();
  if (encoder.encode(body).length > MAX_BODY_BYTES) return failure(413, 'GATEWAY_BODY_TOO_LARGE', 'Dữ liệu gửi lên quá lớn.', cors);

  const target = new URL(env.baseUrl.replace(/\/+$/, '') + path);
  const timestamp = String(Math.floor(Date.now() / 1000)), nonce = crypto.randomUUID();
  const signature = await hmacSha256Hex(env.appSecret, canonicalString(request.method, target.pathname, '', timestamp, nonce, await sha256Hex(body)));
  const headers: Record<string, string> = { 'X-App-ID': env.appId, 'X-Timestamp': timestamp, 'X-Nonce': nonce, 'X-Signature': signature, Accept: 'application/json' };
  if (body) headers['Content-Type'] = 'application/json';
  const authorization = request.headers.get('Authorization');
  if (authorization) headers.Authorization = authorization;

  try {
    const answer = await upstream(target, { method: request.method, headers, body: body || undefined, signal: request.signal });
    return new Response(await answer.text(), { status: answer.status, headers: { 'Content-Type': answer.headers.get('Content-Type') ?? 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors } });
  } catch {
    return failure(502, 'GATEWAY_UPSTREAM_UNREACHABLE', 'Không kết nối được máy chủ game. Vui lòng thử lại.', cors);
  }
}

export const gatewayEnv = (source: Record<string, string | undefined>): GatewayEnv => ({
  appId: source.GAMECONGTHANH_APP_ID, appSecret: source.GAMECONGTHANH_APP_SECRET, baseUrl: source.GAMECONGTHANH_API_BASE_URL, allowedOrigins: source.GAMECONGTHANH_ALLOWED_ORIGINS,
});

export const config = { runtime: 'nodejs', maxDuration: 15 };
export default { fetch: (request: Request): Promise<Response> => handleGateway(request, gatewayEnv(process.env)) };
