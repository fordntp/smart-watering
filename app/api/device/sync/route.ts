import {currentRelease,otaReady,installing,pending,calibrated,telemetry,type Panel} from '../../../../lib/panel';
import {deviceAuth,rest,errorResponse,json,ApiError} from '../../../../lib/server';
const number=(v:unknown,min:number,max:number)=>v===null||(typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max);
export async function POST(req:Request){try{
 const {id,profile,panel:settings}=await deviceAuth(req);const b=await json(req);const t=b?.reading;
 if(!t||!number(t.temperature,-40,80)||!number(t.humidity,0,100)||!number(t.soil,0,100)||!number(t.raw,0,1023)||!Array.isArray(b.relays)||b.relays.length!==2||!b.relays.every((v:unknown)=>typeof v==='boolean')||typeof b.rtc_valid!=='boolean'||typeof b.ready!=='boolean')throw new ApiError(400,'Invalid telemetry');
 const ack=b.ack??null;if(ack&&(!/^[0-9a-f-]{36}$/.test(ack.id)||!['completed','failed'].includes(ack.status)))throw new ApiError(400,'Invalid acknowledgement');
 if(id==='mock-002')throw new ApiError(409,'Cloud simulator only');
 if((b.profile??(id==='mock-001'?'DUAL_ZONE':'LOCKED'))!==profile)throw new ApiError(409,'Device profile mismatch');
 const meta=profile==='SINGLE_PUMP'?telemetry(b.meta):null;
 if(b.meta!=null&&!meta)throw new ApiError(400,'Invalid sensor state');
 const panel:Panel=meta?(settings||{}):{};
 const ota=panel.action==='ota';
 const safe=id==='watering-001'&&!b.ready&&!b.relays.some(Boolean)&&meta&&!meta.armed&&!meta.auto&&!meta.ready;
 const install=meta&&safe&&installing(panel,meta,Date.now())&&meta.fw==='5.0'&&meta.ack===panel.rev&&meta.ok&&meta.ota==='download';
 const deliver=meta&&pending(panel,meta,Date.now())&&(!ota||(safe&&otaReady(meta)&&panel.target===currentRelease.build));
 const result=await rest('rpc/sw_sync','POST',{p_device:id,p_reading:{temperature:t.temperature,humidity:t.humidity,soil:meta?calibrated(t.raw,panel):t.soil,raw:t.raw,...(meta?{meta}:{})},p_relays:b.relays,p_rtc_valid:b.rtc_valid,p_ready:!deliver&&profile!=='LOCKED'&&b.ready,p_ack:ack});return Response.json({...result,profile,...(install?{install:panel.rev}:{}),...(deliver?{control:{...(ota?{target:panel.target}:{}),id:panel.rev,action:panel.action,boot:panel.boot,ttl:Math.max(0,(panel.expires||0)-Date.now())}}:{}),schedules:profile==='LOCKED'?[]:result.schedules},{headers:{'Cache-Control':'no-store'}});
 }catch(e){return errorResponse(e)}}
