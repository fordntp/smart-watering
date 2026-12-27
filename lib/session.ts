import {ApiError} from './server';
export const ACCESS='sw_access', REFRESH='sw_refresh';
export function cookie(req:Request,name:string){
 const value=req.headers.get('cookie')?.split(';').map(v=>v.trim()).find(v=>v.startsWith(name+'='))?.slice(name.length+1);
 try{return value?decodeURIComponent(value):''}catch{return ''}
}
export function sameOrigin(req:Request){
 const origin=req.headers.get('origin');
 if(origin!==new URL(req.url).origin)throw new ApiError(403,'Invalid request origin');
}
export function sessionResponse(req:Request,data:unknown,session?:{access_token:string;refresh_token:string;expires_in:number}|null){
 const headers=new Headers({'Cache-Control':'no-store','Content-Type':'application/json'});
 const secure=new URL(req.url).protocol==='https:'||process.env.NODE_ENV==='production';
 const set=(name:string,value:string,age:number)=>headers.append('Set-Cookie',name+'='+encodeURIComponent(value)+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+age+(secure?'; Secure':''));
 if(session===null){set(ACCESS,'',0);set(REFRESH,'',0)}
 else if(session){set(ACCESS,session.access_token,Math.max(1,Math.floor(session.expires_in||3600)));set(REFRESH,session.refresh_token,30*86400)}
 return new Response(JSON.stringify(data),{headers});
}
