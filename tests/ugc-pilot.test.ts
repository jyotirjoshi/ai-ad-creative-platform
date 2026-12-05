import test from "node:test";
import assert from "node:assert/strict";
import { pilotAuthorized, pilotIdentity } from "../src/lib/ai-video/pilot";
test("pilot access fails closed and rejects cross-origin writes", async () => {
 const names = ['UGC_PILOT_MODE','UGC_PILOT_PASSWORD','UGC_PILOT_USER_ID','UGC_PILOT_WORKSPACE_ID','NEXT_PUBLIC_APP_URL'];
 const old = Object.fromEntries(names.map(k => [k,process.env[k]]));
 try {
 Object.assign(process.env,{UGC_PILOT_MODE:'true',UGC_PILOT_PASSWORD:'test-private-pilot-password-12345',UGC_PILOT_USER_ID:'c321b37a-c154-43e0-93df-f741a23b9e75',UGC_PILOT_WORKSPACE_ID:'1fd663e6-e1ca-4caa-9350-585ff414a095',NEXT_PUBLIC_APP_URL:'https://example.com'});
 const h = new Headers({authorization:'Basic '+btoa('pilot:'+process.env.UGC_PILOT_PASSWORD)});
 assert.ok(pilotIdentity());
 assert.equal(await pilotAuthorized(h),true);
 h.set('origin','https://attacker.example'); assert.equal(await pilotAuthorized(h),false);
 h.set('origin','https://example.com'); assert.equal(await pilotAuthorized(h),true);
 h.set('authorization','Basic '+btoa('pilot:wrong')); assert.equal(await pilotAuthorized(h),false);
 h.set('authorization','Basic !!!'); assert.equal(await pilotAuthorized(h),false);
 process.env.UGC_PILOT_PASSWORD='short'; assert.equal(await pilotAuthorized(h),false);
 process.env.UGC_PILOT_USER_ID='invalid'; assert.equal(pilotIdentity(),null);
 } finally {for (const k of names) {if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k];}}
});
