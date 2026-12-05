import sharp from 'sharp';
import {get,put,del,list} from '@vercel/blob';
import {readRecord,writeRecord} from '@/lib/demo/store';
export type StudioAsset={id:string;kind:'face'|'product';name:string;createdAt:string;consent:boolean;path:string};
export async function normalizeImage(bytes:Buffer){
 const image=sharp(bytes,{limitInputPixels:16000000,animated:false});
 const meta=await image.metadata();
 if(!['jpeg','png','webp'].includes(meta.format||'') || !meta.width || !meta.height || meta.width<128 || meta.height<128)throw new Error('Choose a JPEG, PNG, or WebP image at least 128 × 128 pixels.');
 return image.rotate().resize({width:1280,height:1280,fit:'inside',withoutEnlargement:true}).jpeg({quality:85}).toBuffer();
}
export async function saveAsset(bytes:Buffer,kind:StudioAsset['kind'],name:string,consent:boolean){
 const normalized=await normalizeImage(bytes);const id=crypto.randomUUID();const path=`studio/images/${id}.jpg`;
 await put(path,normalized,{access:'private',addRandomSuffix:false,contentType:'image/jpeg'});
 const asset={id,kind,name:name.slice(0,100),consent,path,createdAt:new Date().toISOString()};
 await writeRecord(`studio/assets/${id}.json`,asset);return asset;
}
export async function getAsset(id:string){return readRecord<StudioAsset>(`studio/assets/${id}.json`);}
export async function assetBytes(asset:StudioAsset){const r=await get(asset.path,{access:'private',useCache:false});if(!r||r.statusCode!==200)throw new Error('Image no longer available. Upload it again.');return Buffer.from(await new Response(r.stream).arrayBuffer());}
export async function listAssets(){const result=await list({prefix:'studio/assets/',limit:1000});return (await Promise.all(result.blobs.map(b=>readRecord<StudioAsset>(b.pathname)))).filter((a):a is StudioAsset=>!!a).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));}
export async function removeAsset(asset:StudioAsset){await del([asset.path,`studio/assets/${asset.id}.json`]);}
