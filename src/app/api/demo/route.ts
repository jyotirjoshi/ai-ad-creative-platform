import {voiceForLanguage,disclosedScript} from '@/lib/studio/language';
import {getAsset,assetBytes} from '@/lib/studio/assets';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createHash } from 'node:crypto';
import { demoAuthorized, demoCookie, equalSecret, sameOrigin } from '@/lib/demo/access';
import { readRecord, writeRecord, reserve, takeSlot, historyPaths } from '@/lib/demo/store';
import { demoCreators } from '@/lib/demo/creators';
import { claimWarning } from '@/lib/ai-video/security';
import { draftScript } from '@/lib/ai-video/providers';
import { videoTypeSchema } from '@/lib/ai-video/contracts';
export const runtime='nodejs';
export const maxDuration=60;
const productSchema=z.object({name:z.string().trim().min(2).max(100),description:z.string().trim().min(10).max(1200),brand:z.string().trim().max(80).default(''),format:videoTypeSchema,language:z.enum(['en','es-419']).default('en'),imageId:z.string().uuid().optional()});
type Job={id:string;name:string;script:string;creator:string;createdAt:string;status:string;providerId?:string;fingerprint:string;error?:string};
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'no-store'}});
async function heygen(path:string,body?:unknown){
 const r=await fetch('https://api.heygen.com/v3/'+path,{method:body?'POST':'GET',headers:{'X-Api-Key':process.env.HEYGEN_API_KEY||'','Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(45000),cache:'no-store'});
 if(!r.ok)throw new Error(`HeyGen returned ${r.status}. Check API credit balance and model access in HeyGen.`);
 return (await r.json()).data;
}
export async function GET(req:Request){
 if(!demoAuthorized(req))return reply({error:'Open your private Studio link to unlock the Studio.'},401);
 try {
  const id=new URL(req.url).searchParams.get('id');
  if(!id){const paths=await historyPaths();const jobs=await Promise.all(paths.map(p=>readRecord<Job>(p)));return reply({creators:demoCreators,jobs:jobs.filter(Boolean)});}
  if(!z.string().uuid().safeParse(id).success)return reply({error:'Invalid job'},400);
  const job=await readRecord<Job>(`demo/jobs/${id}.json`);if(!job)return reply({error:'Job not found'},404);
  if(!job.providerId)return reply({job});
  const data=await heygen('videos/'+encodeURIComponent(job.providerId));
  const url=data.video_url;
  const videoUrl=data.status==='completed' && typeof url==='string' && url.startsWith('https://')?url:null;
  return reply({job:{...job,status:data.status,error:data.status==='failed'?'HeyGen could not complete this video. Check the job in your HeyGen dashboard.':job.error},videoUrl});
 }catch(e){return reply({error:e instanceof Error?e.message:'Unable to read video status'},502);}
}
export async function POST(req:Request){
 if(!sameOrigin(req))return reply({error:'Same-origin requests required'},403);
 if(Number(req.headers.get('content-length')||0)>16000)return reply({error:'Request too large'},413);
 try {
  const raw=await req.text();if(raw.length>16000)return reply({error:'Request too large'},413);
  const body=JSON.parse(raw);
  if(body.action==='unlock'){
   if(typeof body.token!=='string'||!equalSecret(body.token,process.env.DEMO_ACCESS_TOKEN||''))return reply({error:'Invalid demo access link'},401);
   const r=reply({ok:true});r.cookies.set('inbff_demo',demoCookie(),{httpOnly:true,secure:true,sameSite:'strict',path:'/',maxAge:604800});return r;
  }
  if(!demoAuthorized(req))return reply({error:'Private Studio access required'},401);
  if(body.action==='script'){
   const p=productSchema.parse(body.product);await takeSlot('scripts',20);
   const image=p.imageId?await getAsset(p.imageId):null;
   if(p.imageId && (!image || image.kind!=='product'))return reply({error:'Product image not found'},400);
   const imageData=image?'data:image/jpeg;base64,'+(await assetBytes(image)).toString('base64'):undefined;
   const result=await draftScript({id:'demo',brandProfileId:'demo',brandName:p.brand,name:p.name,description:p.description,features:[],imageUrl:'',brandColor:'#6366f1'},p.format,imageData,p.language);
   return reply(result);
  }
  if(body.action!=='generate')return reply({error:'Unknown action'},400);
  const input=z.object({spanishVoice:z.string().optional(),faceAssetId:z.string().uuid().optional(),requestId:z.string().uuid(),product:productSchema,creatorId:z.string(),script:z.string().trim().min(20).max(900),approved:z.literal(true),rightsConfirmed:z.literal(true)}).parse(body);
  if(input.script.split(/\s+/).length>100)return reply({error:'Keep the script to 100 words or fewer.'},400);
  const warning=claimWarning(input.script);if(warning)return reply({error:warning},400);
  const creator=demoCreators.find(c=>c.id===input.creatorId);if(!creator)return reply({error:'Select a creator'},400);
  const voice=voiceForLanguage(input.product.language,input.spanishVoice,creator.voiceId);
  const face=input.faceAssetId?await getAsset(input.faceAssetId):null;
  if(input.faceAssetId && (!face || face.kind!=='face' || !face.consent))return reply({error:'Upload a face photo with permission confirmed.'},400);
  const faceData=face?(await assetBytes(face)).toString('base64'):null;
  const fingerprint=createHash('sha256').update(JSON.stringify(input)).digest('hex');
  const path=`demo/jobs/${input.requestId}.json`;
  const existing=await readRecord<Job>(path);
  if(existing)return existing.fingerprint===fingerprint?reply({job:existing}):reply({error:'Request ID already used. Start a new video.'},409);
  const job:Job={id:input.requestId,name:input.product.name,script:input.script,creator:face?"Uploaded face":creator.name,createdAt:new Date().toISOString(),status:'needs_review',fingerprint,error:'Submission may be in progress. Do not resubmit; check HeyGen before starting another video.'};
  if(!await reserve(path,job))return reply({error:'Submission already in progress. Check history.'},409);
  try {await takeSlot('videos',3);} catch(e){job.status='failed';job.error=e instanceof Error?e.message:'Generation limit reached';await writeRecord(path,job,true);return reply({job},429);}
  // Reserve first. Never retry a paid POST after any ambiguous failure.
  try {
   const data=await heygen('videos',{...(faceData?{type:'image',image:{type:'base64',media_type:'image/jpeg',data:faceData}}:{type:'avatar',avatar_id:creator.lookId}),...voice,script:disclosedScript(input.script,input.product.language),title:`InBFF: ${input.product.name}`,aspect_ratio:'9:16',resolution:'1080p'});
   if(typeof data.video_id!=='string')throw new Error('HeyGen did not return a video ID');
   job.providerId=data.video_id;job.status='pending';delete job.error;await writeRecord(path,job,true);
   return reply({job},202);
  }catch(e){return reply({job,error:`${e instanceof Error?e.message:'Submission interrupted'} Do not retry automatically: check HeyGen's dashboard first.`},502);}
 }catch(e){return reply({error:e instanceof z.ZodError?'Check product details, script approval, and rights confirmation.':e instanceof Error?e.message:'Request failed'},400);}
}
