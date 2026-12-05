import test from 'node:test';
import assert from 'node:assert/strict';
import {voiceForLanguage,disclosedScript} from '../src/lib/studio/language';
test('Spanish uses verified Latin American accent engine and allowlisted voices',()=>{
 const v=voiceForLanguage('es-419','paola','english');assert.equal(v.voice_settings?.locale,'es-419');assert.equal(v.voice_settings?.engine_settings.engine_type,'mockingbird');assert.notEqual(v.voice_id,'english');assert.throws(()=>voiceForLanguage('es-419','forged','english'));
 assert.deepEqual(voiceForLanguage('en',undefined,'english'),{voice_id:'english'});
});
test('Spanish disclosure stays Spanish and is not repeated',()=>{
 const s=disclosedScript('Descubre este producto.','es-419');assert.match(s,/inteligencia artificial/);assert.equal(disclosedScript(s,'es-419'),s);assert.ok(!s.includes('AI-presented'));
});
