import {deviceAuth,rest,errorResponse,json,ApiError} from '../../../../lib/server';
const number=(v:unknown,min:number,max:number)=>v===null||(typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max);
export async function POST(req:Request){try{
 const id=await deviceAuth(req);const b=await json(req);const t=b?.reading;
 if(!t||!number(t.temperature,-40,80)||!number(t.humidity,0,100)||!number(t.soil,0,100)||!number(t.raw,0,1023)||!Array.isArray(b.relays)||b.relays.length!==2||!b.relays.every((v:unknown)=>typeof v==='boolean')||typeof b.rtc_valid!=='boolean'||typeof b.ready!=='boolean')throw new ApiError(400,'Invalid telemetry');
 const ack=b.ack??null;if(ack&&(!/^[0-9a-f-]{36}$/.test(ack.id)||!['completed','failed'].includes(ack.status)))throw new ApiError(400,'Invalid acknowledgement');
 const result=await rest('rpc/sw_sync','POST',{p_device:id,p_reading:{temperature:t.temperature,humidity:t.humidity,soil:t.soil,raw:t.raw},p_relays:b.relays,p_rtc_valid:b.rtc_valid,p_ready:b.ready,p_ack:ack});return Response.json(result,{headers:{'Cache-Control':'no-store'}});
 }catch(e){return errorResponse(e)}}
