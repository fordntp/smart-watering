import {authRequest,configured,errorResponse,json,ApiError,user} from '../../../lib/server';
import {ACCESS,REFRESH,cookie,sameOrigin,sessionResponse} from '../../../lib/session';
export async function GET(req:Request){
 if(!configured())return sessionResponse(req,{configured:false,authenticated:false});
 try{await user(req);return sessionResponse(req,{configured:true,authenticated:true})}
 catch(e){if(e instanceof ApiError&&e.status===401)return sessionResponse(req,{configured:true,authenticated:false,canRefresh:!!cookie(req,REFRESH)});return errorResponse(e)}
}
export async function POST(req:Request){try{
 sameOrigin(req);const b=await json(req);
 if(b?.action==='logout'){
  const token=cookie(req,ACCESS);
  if(token)try{await authRequest('logout?scope=local','POST',undefined,token)}catch{}
  else if(cookie(req,REFRESH))try{const s=await authRequest('token?grant_type=refresh_token','POST',{refresh_token:cookie(req,REFRESH)});await authRequest('logout?scope=local','POST',undefined,s.access_token)}catch{}
  return sessionResponse(req,{ok:true},null);
 }
 if(b?.action==='refresh'){
  const refresh=cookie(req,REFRESH);if(!refresh)throw new ApiError(401,'Login required');
  try{const s=await authRequest('token?grant_type=refresh_token','POST',{refresh_token:refresh});return sessionResponse(req,{authenticated:true},s)}
  catch(e){if(e instanceof ApiError&&e.status===401){const res=sessionResponse(req,{error:'Session expired'},null);return new Response(res.body,{headers:res.headers,status:401})}throw e}
 }
 if(typeof b?.email!=='string'||typeof b?.password!=='string'||b.email.length>254||b.password.length>256)throw new ApiError(400,'Email and password required');
 const email=b.email.trim(),password=b.password;
 if(b.action==='register'){
  if(password.length<8)throw new ApiError(400,'รหัสผ่านอย่างน้อย 8 ตัวอักษร');
  const s=await authRequest('signup?redirect_to='+encodeURIComponent(new URL(req.url).origin+'/'),'POST',{email,password});
  if(s.access_token&&s.refresh_token)return sessionResponse(req,{authenticated:true},s);
  return sessionResponse(req,{authenticated:false,confirmEmail:true});
 }
 const s=await authRequest('token?grant_type=password','POST',{email,password});
 return sessionResponse(req,{authenticated:true},s);
 }catch(e){return errorResponse(e)}}
