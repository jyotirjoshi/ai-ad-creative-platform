import { get, put, list } from '@vercel/blob';
export async function readRecord<T>(path: string): Promise<T | null> {
 const result=await get(path,{access:'private',useCache:false});
 if (!result || result.statusCode!==200) return null;
 return JSON.parse(await new Response(result.stream).text()) as T;
}
export async function writeRecord(path:string,value:unknown,overwrite=false) {
 return put(path,JSON.stringify(value),{access:'private',contentType:'application/json',addRandomSuffix:false,allowOverwrite:overwrite});
}
export async function reserve(path:string,value:unknown) {
 try {await writeRecord(path,value);return true;} catch(e) {
  if(e instanceof Error && /already exists/i.test(e.message))return false;
  throw e;
 }
}
export async function takeSlot(kind:string,limit:number) {
 const day=new Date().toISOString().slice(0,10);
 for(let i=0;i<limit;i++)if(await reserve(`demo/limits/${kind}/${day}/${i}.json`,{at:Date.now()}))return;
 throw new Error(`Today's ${kind} limit is reached. Try again tomorrow.`);
}
export async function historyPaths(){return (await list({prefix:'demo/jobs/',limit:1000})).blobs.sort((a,b)=>b.uploadedAt.getTime()-a.uploadedAt.getTime()).slice(0,30).map(b=>b.pathname);}
