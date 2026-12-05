import { createHmac, timingSafeEqual } from "node:crypto";
export function equalSecret(a: string, b: string) {
 if (a.length > 1024 || !b || b.length < 32) return false;
 const h = (v: string) => createHmac('sha256', b).update(v).digest();
 return timingSafeEqual(h(a), h(b));
}
export function demoCookie() {
 const secret = process.env.DEMO_ACCESS_TOKEN;
 if (!secret || secret.length < 32) throw new Error('Demo access is not configured');
 return createHmac('sha256',secret).update('inbff-demo-session-v1').digest('hex');
}
export function demoAuthorized(req: Request) {
 const cookie = req.headers.get('cookie')?.split(';').map(s=>s.trim()).find(s=>s.startsWith('inbff_demo='))?.slice(11) || '';
 try { return equalSecret(cookie,demoCookie()); } catch { return false; }
}
export function sameOrigin(req: Request) {
 const origin=req.headers.get('origin');
 return origin === new URL(req.url).origin && req.headers.get('sec-fetch-site') !== 'cross-site';
}
