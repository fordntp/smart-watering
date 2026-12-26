import {authRequest,configured,errorResponse,json,ApiError} from '../../../lib/server';
export async function GET(){return Response.json({configured:configured()})}
export async function POST(req:Request){try{const b=await json(req);if(typeof b?.email!=='string'||typeof b?.password!=='string')throw new ApiError(400,'Email and password required');const s=await authRequest('token?grant_type=password','POST',{email:b.email,password:b.password});return Response.json({access_token:s.access_token},{headers:{'Cache-Control':'no-store'}})}catch(e){return errorResponse(e)}}
