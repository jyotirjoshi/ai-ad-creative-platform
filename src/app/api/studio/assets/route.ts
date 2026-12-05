import {NextResponse} from 'next/server';
import {z} from 'zod';
import {demoAuthorized,sameOrigin} from '@/lib/demo/access';
import {assetBytes,getAsset,listAssets,removeAsset,saveAsset} from '@/lib/studio/assets';
import {takeSlot} from '@/lib/demo/store';
export const runtime='nodejs';
export const maxDuration=60;
const json=(v:unknown,status=200)=>NextResponse.json(v,{status,headers:{'Cache-Control':'no-store'}});
export async function GET(req:Request){
 if(!demoAuthorized(req))return json({error:'Private Studio access required'},401);
 try{const id=new URL(req.url).searchParams.get('id');if(!id)return json({assets:await listAssets()});if(!z.string().uuid().safeParse(id).success)return json({error:'Invalid image'},400);const asset=await getAsset(id);if(!asset)return json({error:'Image not found'},404);return new Response(new Uint8Array(await assetBytes(asset)),{headers:{'Content-Type':'image/jpeg','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});}catch{return json({error:'Could not load image'},500);}
}
export async function POST(req:Request){
 if(!demoAuthorized(req))return json({error:'Private Studio access required'},401);
 if(!sameOrigin(req))return json({error:'Same-origin request required'},403);
 if(Number(req.headers.get('content-length')||0)>3400000)return json({error:'Maximum image size is 3 MB'},413);
 try{const data=await req.formData();const file=data.get('file');const kind=z.enum(['face','product']).parse(data.get('kind'));const consent=data.get('consent')==='true';if(!consent)return json({error:'Confirm ownership or permission before uploading.'},400);if(!(file instanceof File)||file.size>3000000)return json({error:'Choose an image smaller than 3 MB'},400);await takeSlot('uploads',30);const asset=await saveAsset(Buffer.from(await file.arrayBuffer()),kind,file.name,consent);return json({asset});}catch(e){return json({error:e instanceof Error?e.message:'Upload failed'},400);}
}
export async function DELETE(req:Request){
 if(!demoAuthorized(req))return json({error:'Private Studio access required'},401);
 if(!sameOrigin(req))return json({error:'Same-origin request required'},403);
 const id=new URL(req.url).searchParams.get('id');if(!z.string().uuid().safeParse(id).success)return json({error:'Invalid image'},400);
 const asset=await getAsset(id!);if(asset)await removeAsset(asset);return json({ok:true});
}
