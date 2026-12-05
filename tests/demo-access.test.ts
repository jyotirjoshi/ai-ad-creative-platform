import test from 'node:test';
import assert from 'node:assert/strict';
import {demoCookie,demoAuthorized,equalSecret,sameOrigin} from '../src/lib/demo/access';
test('demo cookies require the private access secret and reject forged values',()=>{
 const previous=process.env.DEMO_ACCESS_TOKEN;
 try{
 process.env.DEMO_ACCESS_TOKEN='demo-test-secret-with-at-least-32-characters';
 assert.equal(equalSecret('bad',process.env.DEMO_ACCESS_TOKEN),false);
 assert.equal(demoAuthorized(new Request('https://example.com/api/demo')),false);
 assert.equal(demoAuthorized(new Request('https://example.com/api/demo',{headers:{cookie:'inbff_demo=forged'}})),false);
 const cookie=demoCookie();assert.equal(demoAuthorized(new Request('https://example.com/api/demo',{headers:{cookie:'inbff_demo='+cookie}})),true);
 process.env.DEMO_ACCESS_TOKEN='a-different-test-secret-with-32-characters';assert.equal(demoAuthorized(new Request('https://example.com/api/demo',{headers:{cookie:'inbff_demo='+cookie}})),false);
 assert.equal(sameOrigin(new Request('https://example.com/api/demo',{headers:{origin:'https://attacker.example'}})),false);
 assert.equal(sameOrigin(new Request('https://example.com/api/demo',{headers:{origin:'https://example.com'}})),true);
 }finally{if(previous===undefined)delete process.env.DEMO_ACCESS_TOKEN;else process.env.DEMO_ACCESS_TOKEN=previous;}
});
