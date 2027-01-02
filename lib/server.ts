import {createHash,timingSafeEqual} from 'node:crypto';
export class ApiError extends Error{constructor(public status:number,message:string){super(message)}}
export const configured=()=>!!(process.env.SUPABASE_URL&&process.env.SUPABASE_PUBLISHABLE_KEY&&process.env.SUPABASE_SERVICE_ROLE_KEY);
function env(){if(!configured())throw new ApiError(503,'Supabase ยังไม่ได้ตั้งค่า');return {url:process.env.SUPABASE_URL!,pub:process.env.SUPABASE_PUBLISHABLE_KEY!,secret:process.env.SUPABASE_SERVICE_ROLE_KEY!}}
export async function rest(path:string,method='GET',body?:unknown){
 const {url,secret}=env();const response=await fetch(url+'/rest/v1/'+path,{method,headers:{apikey:secret,Authorization:'Bearer '+secret,'Content-Type':'application/json',Prefer:'return=representation'},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw new ApiError(502,'Database request failed');
 return response.status===204?null:response.json();
}
export async function authRequest(path:string,method='GET',body?:unknown,token?:string){
 const {url,pub}=env();const res=await fetch(url+'/auth/v1/'+path,{method,headers:{apikey:pub,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',signal:AbortSignal.timeout(10000)});
 if(!res.ok)throw new ApiError(res.status===429?429:res.status>=500?503:401,res.status===429?'ลองใหม่ภายหลัง':res.status>=500?'Authentication service unavailable':'Authentication failed');return res.status===204?null:res.json();
}
export async function user(req:Request){const token=req.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1]||req.headers.get('cookie')?.split(';').map(v=>v.trim()).find(v=>v.startsWith('sw_access='))?.slice(10);if(!token)throw new ApiError(401,'Login required');const u=await authRequest('user','GET',undefined,token);if(!u.id)throw new ApiError(401,'Invalid user');return u.id as string}
export async function deviceAuth(req:Request){
 const id=req.headers.get('x-device-id')||'',token=req.headers.get('x-device-token')||'';
 if(!/^[a-zA-Z0-9-]{1,64}$/.test(id)||!/^[a-f0-9]{64}$/.test(token))throw new ApiError(401,'Invalid device credentials');
 const rows=await rest('sw_devices?id=eq.'+encodeURIComponent(id)+'&select=id,token_hash,enabled,profile,panel');const row=rows[0];
 const hash=createHash('sha256').update(token).digest();const expected=Buffer.from(row?.token_hash||'0'.repeat(64),'hex');
 if(!row?.enabled||expected.length!==32||!timingSafeEqual(hash,expected))throw new ApiError(401,'Invalid device credentials');return {id,profile:row.profile as string,panel:row.panel};
}
export function errorResponse(e:unknown){return Response.json({error:e instanceof ApiError?e.message:'Request failed'},{status:e instanceof ApiError?e.status:500})}
export async function json(req:Request){const raw=await req.text();if(raw.length>16000)throw new ApiError(413,'Payload too large');try{return JSON.parse(raw)}catch{throw new ApiError(400,'Invalid JSON')}}
