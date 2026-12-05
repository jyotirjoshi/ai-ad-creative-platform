import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {normalizeImage} from '../src/lib/studio/assets';
test('image uploads validate real image content and strip metadata',async()=>{
 await assert.rejects(normalizeImage(Buffer.from('<svg onload="alert(1)"></svg>')));
 const tiny=await sharp({create:{width:10,height:10,channels:3,background:'#eee'}}).png().toBuffer();await assert.rejects(normalizeImage(tiny));
 const source=await sharp({create:{width:1600,height:1800,channels:3,background:'#eee'}}).withMetadata().png().toBuffer();
 const output=await normalizeImage(source);const meta=await sharp(output).metadata();assert.equal(meta.format,'jpeg');assert.ok(meta.width!<=1280 && meta.height!<=1280);assert.equal(meta.exif,undefined);
});
