'use client';
import {pending,currentRelease} from '../lib/panel';
import {DevicePanel} from './DevicePanel';
import {useEffect,useRef,useState} from 'react';
import {Activity,ArrowUpRight,CalendarClock,Check,CircleHelp,Clock,Cloud,CloudOff,Droplets,LayoutDashboard,Leaf,LogOut,Menu,Plus,Power,Settings2,Sprout,Thermometer,Trash2,Wifi,X} from 'lucide-react';
import {profiles,type Profile,DAYS,MAX_SECONDS,isOnline,type Snapshot,type Schedule,type Command,type Device} from '../lib/model';
const fmt=(v:number|null|undefined,d=0)=>v==null?'—':v.toFixed(d);
const time=(s:string)=>new Date(s).toLocaleTimeString('th-TH',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Bangkok'});
const uid=()=>crypto.randomUUID();
type Tab='overview'|'schedule'|'activity'|'settings';
type DeviceChoice=Pick<Device,'id'|'name'|'profile'|'last_seen'>;
type Dashboard=Omit<Snapshot,'device'>&{device:Device|null;devices:DeviceChoice[]};
const emptySnapshot=():Snapshot=>({device:{id:'',name:'ยังไม่มีอุปกรณ์',profile:'LOCKED',last_seen:null,reading:null,relays:[false,false],rtc_valid:false,schedules:[]},history:[],commands:[]});
class RequestError extends Error{constructor(public status:number,message:string){super(message)}}
export default function Home(){
 const [snapshot,setSnapshot]=useState<Snapshot>(emptySnapshot);
 const [tab,setTab]=useState<Tab>('overview'),[mode,setMode]=useState<'signed-out'|'live'>('signed-out'),[configured,setConfigured]=useState(false),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[mobile,setMobile]=useState(false),[duration,setDuration]=useState(15),[now,setNow]=useState(Date.now()),[editing,setEditing]=useState<Schedule|null>(null);
 const [devices,setDevices]=useState<DeviceChoice[]>([]),[selected,setSelected]=useState(''),[register,setRegister]=useState(false),[restoring,setRestoring]=useState(true);
 const selection=useRef(''),generation=useRef(0),refreshing=useRef<Promise<void>|null>(null),live=useRef(false),loading=useRef(false);
 const request=async(path:string,body?:unknown)=>{
  const response=await fetch(path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store'});
  const data=await response.json();if(!response.ok)throw new RequestError(response.status,data.error||'Request failed');return data;
 };
 const refreshSession=()=>{
  if(!refreshing.current)refreshing.current=request('/api/session',{action:'refresh'}).then(()=>{}).finally(()=>{refreshing.current=null});
  return refreshing.current;
 };
 const clearSession=()=>{live.current=false;generation.current++;selection.current='';setSelected('');setDevices([]);setMode('signed-out');setSnapshot(emptySnapshot());setEditing(null);setTab('overview');setMobile(false);setRegister(false);setPassword('')};
 const api=async(path:string,body?:unknown)=>{
  try{return await request(path,body)}catch(e){if(!(e instanceof RequestError)||e.status!==401||!live.current||path==='/api/session')throw e;
   try{await refreshSession()}catch(err){if(err instanceof RequestError&&err.status===401){clearSession()}throw err}
   try{return await request(path,body)}catch(err){if(err instanceof RequestError&&err.status===401)clearSession();throw err}
  }
 };
 const applyDashboard=(data:Dashboard)=>{
  setDevices(data.devices);const id=data.device?.id||'';selection.current=id;setSelected(id);setSnapshot(data.device?{device:data.device,history:data.history,commands:data.commands}:emptySnapshot());
  if(id)try{localStorage.setItem('sw-selected-device',id)}catch{}
 };
 const dashboard=()=>api('/api/dashboard'+(selection.current?'?id='+encodeURIComponent(selection.current):'')) as Promise<Dashboard>;
 const latestRequest=useRef(0);
 const loadDashboard=async()=>{const n=generation.current,seq=++latestRequest.current;const data=await dashboard();if(seq===latestRequest.current&&n===generation.current&&live.current){applyDashboard(data);setNow(Date.now())}};
 const startLive=async()=>{
  live.current=true;generation.current++;selection.current=new URLSearchParams(window.location.search).get('device')||'';
  if(!selection.current)try{selection.current=localStorage.getItem('sw-selected-device')||''}catch{}
  setSnapshot(emptySnapshot());setMode('live');setTab(new URLSearchParams(location.search).has('settings')?'settings':'overview');setEditing(null);
  await loadDashboard();
 };
 useEffect(()=>{
  (async()=>{try{const v=await request('/api/session');setConfigured(v.configured);if(v.authenticated||v.canRefresh){if(!v.authenticated)await refreshSession();await startLive()}}catch(e){if(!(e instanceof RequestError&&e.status===401))setError((e as Error).message)}finally{setRestoring(false)}})();
  const i=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(i)
 },[]);
 const meta=snapshot.device.reading?.meta;
 const awaitingAck=!!meta&&pending(snapshot.device.panel||{},meta,now);
 const refreshMs=2000;
 useEffect(()=>{if(mode!=='live'||restoring||busy)return;let cancelled=false;const refresh=async()=>{if(document.hidden||loading.current||cancelled||!live.current)return;loading.current=true;try{await loadDashboard()}catch(e){if(!cancelled)setError((e as Error).message)}finally{loading.current=false}};const i=setInterval(()=>{if(!document.hidden)void refresh()},refreshMs);
 const resume=()=>{if(!document.hidden)void refresh()};
 document.addEventListener('visibilitychange',resume);
 return()=>{cancelled=true;clearInterval(i);document.removeEventListener('visibilitychange',resume)}},[mode,restoring,busy,refreshMs]);
 async function switchDevice(id:string){if(busy||id===selection.current)return;setStopError('');setBusy(true);generation.current++;selection.current=id;setSelected(id);setSnapshot(emptySnapshot());setEditing(null);setError('');setNotice('');
  try{await loadDashboard()}catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 const deviceSelector=<select aria-label="เลือกอุปกรณ์" disabled={busy||devices.length===0} value={selected} onChange={e=>switchDevice(e.target.value)}>{!selected&&<option value="">ยังไม่มีอุปกรณ์</option>}{devices.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select>;
 const d=snapshot.device,r=d.reading;const online=isOnline(d.last_seen,now);
 const cloud=mode==='live'&&d.id==='mock-002';
 const hasDevice=!!d.id;
 const profile=d.profile??'LOCKED';
 const dual=profile==='DUAL_ZONE',locked=profile==='LOCKED';
 const hasSecond=d.schedules.some(s=>s.channel===2);
 const age=d.last_seen?Math.max(0,Math.floor((now-Date.parse(d.last_seen))/1000)):Infinity;
 const single=hasDevice&&profile==='SINGLE_PUMP'&&!cloud;
 const stoppingPanel=d.panel?.action==='lock'&&d.panel.boot===meta?.boot;
 const stopMessage=stoppingPanel&&meta&&age<45?(awaitingAck?'รอเครื่องตอบรับคำสั่งหยุด':d.panel?.rev===meta.ack&&meta.ok&&!meta.armed&&!d.relays.some(Boolean)?'เครื่องยืนยันหยุดส่งสัญญาณแล้ว':'ยังยืนยันไม่ได้ ใช้ OFF ที่ตู้'):'';
 const running=d.relays.some(Boolean)||snapshot.commands.some(c=>['claimed','pending'].includes(c.status));
 async function changeProfile(next:Profile){
  if(busy||running||profile===next)return;
  setBusy(true);setError('');setNotice('');
  try{
   await api('/api/dashboard',{type:'profile',profile:next,device_id:d.id});
   await loadDashboard();
   setNotice('เปลี่ยนรูปแบบเครื่องจำลองแล้ว');
  }catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 const [stopError,setStopError]=useState('');
 const stopping=useRef(false);
 async function stopNow(){
  if(!live.current||!d.id||stopping.current)return;
  stopping.current=true;setStopError('กำลังขอหยุด · หากเร่งด่วนใช้ OFF ที่ตู้');
  try{
   await api('/api/dashboard',{type:'panel',device_id:d.id,action:'lock',boot:meta?.boot});
   setStopError('');await loadDashboard();
  }catch{setStopError('ยังยืนยันการหยุดไม่ได้ ใช้ OFF ที่ตู้ทันที')}
  finally{stopping.current=false}
 }
 async function panelAction(action:string){
  if(busy||!live.current||!d.id||stopping.current)return;setBusy(true);setError('');setNotice('');
  try{setNotice('กำลังส่งคำสั่ง…');await api('/api/dashboard',{type:'panel',device_id:d.id,action,...(action==='ota'?{target:currentRelease.build}:{}),boot:r?.meta?.boot,rev:d.panel?.rev||''});await loadDashboard();setNotice('');
   if(['dry','wet','clear'].includes(action))setNotice('บันทึกค่าแล้ว รอผลการวัดรอบถัดไป')
  }catch(e){setNotice('');setError((e as Error).message)}finally{setBusy(false)}
 }
 async function command(channel:1|2,action:'start'|'stop',seconds=duration){
  if(busy||!live.current||!d.id)return;setBusy(true);setError('');try{await api('/api/dashboard',{type:'command',device_id:d.id,command:{channel,action,duration:action==='start'?seconds:0}});await loadDashboard();setNotice('ส่งคำสั่งแล้ว · รออุปกรณ์ยืนยัน')}catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 async function saveSchedules(schedules:Schedule[]){if(busy||!live.current||!d.id)return;setBusy(true);setError('');try{await api('/api/dashboard',{type:'schedules',device_id:d.id,schedules});await loadDashboard();setEditing(null);setNotice('บันทึกตารางเวลาแล้ว')}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 async function login(e:React.FormEvent){e.preventDefault();setBusy(true);setError('');setNotice('');try{const a=await request('/api/session',{action:register?'register':'login',email,password});setPassword('');if(a.confirmEmail){setRegister(false);setNotice('ตรวจสอบอีเมลเพื่อยืนยันบัญชี แล้วเข้าสู่ระบบ');return}await startLive()}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 async function logout(){if(busy)return;setBusy(true);generation.current++;try{if(refreshing.current)await refreshing.current.catch(()=>{});await request('/api/session',{action:'logout'});clearSession();setError('');setNotice('')}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 async function removeDevice(){if(busy||!d.id||running)return;
  if(!window.confirm('ลบ '+d.name+' ออกจากบัญชี? ประวัติจะถูกเก็บไว้ แต่การเชื่อมต่อและการสั่งงานจะหยุดลง ต้องปิดปั๊มที่เครื่องจริงและลบตารางรดน้ำทั้งหมดก่อน'))return;
  setBusy(true);setError('');setNotice('');
  try{await api('/api/dashboard',{type:'delete',device_id:d.id,confirm:true});generation.current++;selection.current='';setSelected('');setEditing(null);setSnapshot(emptySnapshot());await loadDashboard();setNotice('ลบอุปกรณ์ออกจากรายการแล้ว')}catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 const nav=[{id:'overview',label:'ภาพรวม',icon:LayoutDashboard},{id:'schedule',label:'ตารางรดน้ำ',icon:CalendarClock},{id:'activity',label:'ประวัติคำสั่ง',icon:Activity},{id:'settings',label:'ตั้งค่าอุปกรณ์',icon:Settings2}] as const;
 const statusText={pending:'รออุปกรณ์',claimed:'กำลังประมวลผล',completed:'สำเร็จ',expired:'หมดอายุ',failed:'ไม่สำเร็จ'};
 const readings=[{label:'ความชื้นในดิน',value:fmt(r?.soil),unit:'%',icon:Sprout,color:'green',sub:'Soil moisture'},{label:'อุณหภูมิอากาศ',value:fmt(r?.temperature,1),unit:'°C',icon:Thermometer,color:'orange',sub:'Air temperature'},{label:'ความชื้นอากาศ',value:fmt(r?.humidity),unit:'%',icon:Droplets,color:'blue',sub:'Air humidity'}];
 if(restoring||mode==='signed-out')return <div className="auth-shell">
 <section className="auth-card" aria-labelledby="auth-title">
 <div className="brand auth-brand"><div className="brand-icon"><Sprout size={25}/></div><div>Smart<span>Watering</span><small>IRRIGATION</small></div></div>
 <h1 id="auth-title">{register?'สมัครสมาชิก':'เข้าสู่ระบบ'}</h1>
 <p>{register?'สร้างบัญชีเพื่อจัดการอุปกรณ์ของคุณ':'เข้าสู่ระบบเพื่อดูข้อมูลและควบคุมเครื่องรดน้ำ'}</p>
 {restoring?<div className="auth-loading" role="status"><span className="auth-spinner"/>กำลังตรวจสอบการเข้าสู่ระบบ…</div>:<>
 {error&&<div className="alert error" role="alert">{error}<button onClick={()=>setError('')} aria-label="ปิด"><X size={16}/></button></div>}
 {notice&&<div className="alert" role="status"><Check size={17}/>{notice}</div>}
 {!configured&&<div className="alert error">ไม่สามารถเชื่อมต่อระบบได้ <button onClick={()=>window.location.reload()}>ลองใหม่</button></div>}
 <form onSubmit={login}>
 <label className="field">อีเมล<input type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com" required/></label>
 <label className="field">รหัสผ่าน<input type="password" autoComplete={register?'new-password':'current-password'} minLength={register?8:undefined} value={password} onChange={e=>setPassword(e.target.value)} required/></label>
 <button className="primary auth-submit" disabled={!configured||busy}>{busy?'กำลังดำเนินการ…':register?'สมัครสมาชิก':'เข้าสู่ระบบ'}</button>
 </form>
 <div className="auth-switch">{register?'มีบัญชีแล้ว?':'ยังไม่มีบัญชี?'} <button type="button" className="text-btn" disabled={busy} onClick={()=>{setRegister(!register);setPassword('');setError('');setNotice('')}}>{register?'เข้าสู่ระบบ':'สมัครสมาชิก'}</button></div>
 </>}
 </section>
 </div>;
 return <div className="shell">
 <aside className={mobile?'sidebar show':'sidebar'}><div className="brand"><div className="brand-icon"><Sprout size={25}/></div><div>Smart<span>Watering</span><small>IRRIGATION</small></div></div>
 <div className="nav-title">Workspace</div><nav>{nav.map(n=><button className={tab===n.id?'nav active':'nav'} key={n.id} onClick={()=>{setTab(n.id);setMobile(false)}}><n.icon size={19}/>{n.label}</button>)}</nav>
 <div className="side-bottom"><div className="device-select"><label>อุปกรณ์ปัจจุบัน</label>{deviceSelector}</div><div className="device-mini"><span className={online?'dot':'dot off'}/><div><strong>{d.name}</strong><small>{cloud?'Cloud Simulator':d.id.startsWith('wokwi')?'Wokwi ESP32':'Live device'}</small></div></div><button className="nav" onClick={()=>{setTab('settings');setMobile(false)}}><CircleHelp size={18}/> ตั้งค่าอุปกรณ์</button></div></aside>
 <main><header><button className="icon-btn hamburger" onClick={()=>setMobile(!mobile)} aria-label="เมนู"><Menu/></button><div className="crumb">Smart Watering <span>/</span> {nav.find(n=>n.id===tab)?.label}</div><div className="header-right">{single&&<button className="panic" onClick={stopNow}><span aria-hidden="true">■</span> หยุดฉุกเฉิน</button>}<span className="mode"><Cloud size={15}/>{cloud?'Cloud Simulator':'Live device'}</span><button className="avatar" onClick={()=>setTab('settings')} aria-label="การตั้งค่า">SW</button></div></header>
 <div className="content"><div className="heading"><div><p className="eyebrow"><Leaf size={15}/> SMART IRRIGATION</p><h1>{tab==='overview'?'ภาพรวมการรดน้ำ':tab==='schedule'?'ตารางรดน้ำ':tab==='activity'?'ประวัติคำสั่ง':'ตั้งค่าอุปกรณ์'}</h1><p>{tab==='overview'?'ตรวจสอบสภาพแวดล้อมและควบคุมการรดน้ำ':tab==='schedule'?'กำหนดวัน เวลา และระยะเวลารดน้ำ (เวลาไทย)':tab==='activity'?'ติดตามสถานะคำสั่งจากแอปถึงอุปกรณ์':'จัดการบัญชีและอุปกรณ์ที่เชื่อมต่อ'}</p></div><div className={online?'connection':'connection disconnected'}>{online?<Wifi size={17}/>:<CloudOff size={17}/>} {online?'Online':'Offline'}</div></div>
 {mode==='live'&&hasDevice&&!single&&<section className="profile-box">
 <div><strong>{cloud?'เครื่องจำลองบนคลาวด์':d.name} · {profiles[profile]}</strong>
 <p>{locked?'ยังไม่เปิดให้สั่งงาน จนกว่าจะยืนยันวงจร':dual?'ควบคุมแยก 2 ช่อง · เปิดทีละช่อง':profile==='PUMP_VALVE'?'คำสั่งเดียวควบคุมปั๊มและวาล์วร่วมกัน':'ใช้ปั๊มเพียงตัวเดียว'}
 {cloud?' · ไม่มีการสั่งบอร์ดจริง':''}</p>
 {cloud&&hasSecond&&<p>แก้หรือลบตารางช่อง 2 ก่อนเลือกแบบปั๊มเดียวหรือปั๊มพร้อมวาล์ว</p>}</div>
 {cloud&&<select aria-label="รูปแบบเครื่องจำลอง" value={profile} disabled={busy||running||!!editing} onChange={e=>changeProfile(e.target.value as Profile)}>
 {(['DUAL_ZONE','SINGLE_PUMP','PUMP_VALVE'] as const).map(p=><option key={p} value={p} disabled={hasSecond&&p!=='DUAL_ZONE'}>{profiles[p]}</option>)}</select>}
 </section>}
 {single&&<section className="station">
 <div><small>SMART WATERING　/　{meta?'v'+meta.fw:'รอข้อมูล'}</small>
 <h2>{d.name}</h2>
 <div className="signals"><span>{age<10?'ออนไลน์':age<45?'ข้อมูลล่าช้า':'ขาดการติดต่อ'}</span>
 {Number.isFinite(age)&&<span>รับข้อมูล {age} วิที่แล้ว</span>}<span>ตรวจทุก 2 วิ</span>{meta&&<span>{meta.rssi} dBm</span>}</div></div>
 <div className="pumpSummary"><b>{age>=10||!meta?'รอสถานะล่าสุด':d.relays[0]?'กำลังส่งสัญญาณเปิด':meta.ready?'พร้อมรับคำสั่ง':meta.armed&&meta.wait?'พักก่อนรับคำสั่งอีก '+meta.wait+' วิ':meta.armed?'พักระหว่างรอบ':'หยุดรับคำสั่งรดน้ำ'}</b>
 <p>{d.id==='watering-001'?'AUTO ยังไม่ยืนยันการจ่ายน้ำ · ':''}ไม่มีเซ็นเซอร์วัดการไหล</p>
 {meta?.armed&&meta.wait>0&&<p>รอให้คำสั่งเก่าหมดอายุก่อน</p>}
 <p>หยุดทันทีใช้ OFF ที่ตู้ · แอปหยุด MAN ไม่ได้</p>
 {tab!=='settings'&&<button onClick={()=>setTab('settings')}>ดูเซ็นเซอร์และการเชื่อมต่อ →</button>}</div>
 {(stopError||stopMessage)&&<strong role="status">{stopError||stopMessage}</strong>}
 </section>}
 {error&&<div className="alert error">{error}<button onClick={()=>setError('')}><X size={16}/></button></div>}{notice&&<div className="alert"><Check size={17}/>{notice}<button onClick={()=>setNotice('')}><X size={16}/></button></div>}
 {!restoring&&!hasDevice&&tab!=='settings'&&<article className="panel"><h2>ยังไม่มีอุปกรณ์</h2><p>บัญชีนี้ยังไม่ได้ลงทะเบียนอุปกรณ์ กรุณาติดต่อผู้ดูแลเพื่อเพิ่มอุปกรณ์</p><button className="secondary" onClick={()=>setTab('settings')}>ตั้งค่าอุปกรณ์</button></article>}
 {restoring&&<article className="panel">กำลังตรวจสอบการเข้าสู่ระบบ…</article>}
 {tab==='overview'&&hasDevice&&!restoring&&<><section className="stats">{readings.map(a=><article className="stat" key={a.label}><div className={'metric-icon '+a.color}><a.icon size={23}/></div><div className="stat-label">{a.label}</div><div className="number">{a.value}<span>{a.unit}</span></div><small>{a.sub}</small></article>)}</section>
 <section className="middle"><article className="panel chart"><div className="panel-head"><div><h2>ความชื้นในดิน</h2><p>ประวัติการวัดล่าสุด</p></div><span className="subtle-tag"><Activity size={14}/> ค่าที่วัดได้</span></div><Chart history={snapshot.history}/></article><article className="panel controls"><div className="panel-head"><div><h2>ควบคุมการรดน้ำ</h2><p>รดน้ำตามเวลาที่กำหนด</p></div><Power size={20}/></div><label className="field">ระยะเวลา<select value={duration} onChange={e=>setDuration(+e.target.value)}>{[5,10,15,20,30].map(s=><option key={s} value={s}>{s} วินาที</option>)}</select></label>{([1,2] as const).filter(ch=>dual||ch===1).map(ch=><div className="valve" key={ch}><div className={'valve-icon '+(d.relays[ch-1]?'running':'')}><Droplets size={21}/></div><div className="grow"><strong>{dual?'โซน '+ch:profiles[profile]}</strong><small>{d.relays[ch-1]?'ส่งสัญญาณเปิด':snapshot.commands.some(c=>c.channel===ch&&c.status==='claimed')?'ส่งถึงอุปกรณ์แล้ว':snapshot.commands.some(c=>c.channel===ch&&c.status==='pending')?'รอคำสั่ง':r?.meta&&!r.meta.armed?'ล็อกอยู่':r?.meta&&!r.meta.ready?'รอเครื่องพร้อม':'พร้อมทำงาน'}</small></div><button className={d.relays[ch-1]?'stop':'primary small'} disabled={busy||locked||!online||(!d.relays[ch-1]&&single&&(!meta?.ready||!meta.armed||!meta.low||age>=10||awaitingAck||!!stopError))||(!d.relays[ch-1]&&(d.relays.some(Boolean)||snapshot.commands.some(c=>c.status==='claimed'||c.status==='pending')))} onClick={()=>single&&d.relays[ch-1]?stopNow():command(ch,d.relays[ch-1]?'stop':'start')}>{d.relays[ch-1]?'หยุด':'เริ่ม'}</button></div>)}<p className="note">{cloud&&profile==='PUMP_VALVE'&&<>ปั๊ม {d.relays[0]?'เปิด':'ปิด'} · วาล์ว {d.relays[1]?'เปิด':'ปิด'}<br/></>}สูงสุด {MAX_SECONDS} วินาทีต่อรอบ · สถานะแสดงคำสั่งที่ส่งไปยังเครื่อง · หยุดฉุกเฉินที่ตู้</p></article></section>
 <section className="middle bottom"><article className="panel"><div className="panel-head"><div><h2>ตารางรดน้ำ</h2><p>รายการที่บันทึกในระบบ</p></div><button className="text-btn" onClick={()=>setTab('schedule')}>จัดการ <ArrowUpRight size={15}/></button></div><Schedules list={d.schedules.slice(0,3)} /></article><article className="panel"><div className="panel-head"><div><h2>สถานะอุปกรณ์</h2><p>{d.id}</p></div><Cloud size={22}/></div><div className="health"><span>Wi-Fi / Cloud</span><strong className={online?'ok':''}>{online?'เชื่อมต่อ':'ไม่เชื่อมต่อ'}</strong></div><div className="health"><span>{cloud?'นาฬิกาจำลอง':'DS1302 RTC'}</span><strong className={d.rtc_valid?'ok':''}>{d.rtc_valid?'เวลาพร้อมใช้':'ยังไม่พร้อม'}</strong></div><div className="health"><span>ข้อมูลล่าสุด</span><strong>{d.last_seen?time(d.last_seen):'—'}</strong></div></article></section></>}
 {tab==='schedule'&&hasDevice&&!restoring&&<article className="panel"><div className="panel-head"><div><h2>รายการรดน้ำ</h2><p>สูงสุด 8 รายการ · 1–30 วินาทีต่อรอบ</p></div><button className="primary" disabled={busy||locked||d.schedules.length>=8} onClick={()=>setEditing({id:uid(),channel:1,time:'07:00',days:[1,2,3,4,5,6,0],duration:15,enabled:true})}><Plus size={17}/> เพิ่มเวลา</button></div><Schedules list={d.schedules} edit={setEditing} remove={s=>saveSchedules(d.schedules.filter(x=>x.id!==s.id))} toggle={s=>saveSchedules(d.schedules.map(x=>x.id===s.id?{...x,enabled:!x.enabled}:x))}/></article>}
 {tab==='activity'&&hasDevice&&!restoring&&<article className="panel"><div className="panel-head"><div><h2>คำสั่งล่าสุด</h2><p>ประวัติการรดน้ำและการยืนยัน</p></div></div>{snapshot.commands.length===0?<div className="empty"><Activity size={28}/>ยังไม่มีคำสั่ง</div>:snapshot.commands.map(c=><div className="activity-row" key={c.id}><div className="valve-icon"><Power size={18}/></div><div className="grow"><strong>{c.action==='start'?'เริ่มรดน้ำ':'หยุดรดน้ำ'} · ช่อง {c.channel}</strong><small>{new Date(c.created_at).toLocaleString('th-TH')} · {c.duration} วินาที</small></div><span className={'status '+c.status}>{statusText[c.status]}</span></div>)}</article>}
 {tab==='settings'&&hasDevice&&profile==='SINGLE_PUMP'&&!cloud&&<DevicePanel key={d.id} d={d} now={now} busy={busy} send={panelAction} test={()=>command(1,'start',1)}/>}
 {tab==='settings'&&<article className="panel account-panel"><h2>บัญชีและอุปกรณ์</h2><p>เลือกและจัดการอุปกรณ์ของคุณ</p><label className="field">เลือกอุปกรณ์{deviceSelector}</label>{devices.length>0&&d.id&&<><p><strong>{d.name}</strong> · {d.id}</p><button className="stop" disabled={busy||running||d.schedules.length>0} onClick={removeDevice}><Trash2 size={16}/> ลบอุปกรณ์</button><p className="note">ลบออกจากรายการและปิดตั้งค่าอุปกรณ์ แต่เก็บประวัติไว้ ต้องหยุดปั๊มและลบตารางรดน้ำก่อน</p></>}<div className="account-logout"><button className="secondary" disabled={busy} onClick={logout}><LogOut size={16}/> ออกจากระบบ</button></div></article>}
 <footer>Smart Watering · ESP8266 MVP <span>Asia/Bangkok (UTC+7)</span></footer></div></main>
 {editing&&hasDevice&&!restoring&&<div className="modal-backdrop"><form className="modal" onSubmit={e=>{e.preventDefault();saveSchedules([...d.schedules.filter(x=>x.id!==editing.id),editing])}}><div className="panel-head"><h2>ตั้งเวลารดน้ำ</h2><button type="button" className="icon-btn" onClick={()=>setEditing(null)} aria-label="ปิด"><X/></button></div><label className="field">การรดน้ำ<select value={editing.channel} onChange={e=>setEditing({...editing,channel:+e.target.value as 1|2})}><option value="1">{dual?'โซน 1':profiles[profile]}</option>{dual&&<option value="2">โซน 2</option>}</select></label><label className="field">เวลา<input type="time" required value={editing.time} onChange={e=>setEditing({...editing,time:e.target.value})}/></label><label className="field">วันที่รดน้ำ</label><div className="days">{DAYS.map((day,i)=><button type="button" key={day} className={editing.days.includes(i)?'selected':''} onClick={()=>setEditing({...editing,days:editing.days.includes(i)?editing.days.filter(x=>x!==i):[...editing.days,i]})}>{day}</button>)}</div><label className="field">ระยะเวลา (วินาที)<input type="number" min="1" max={MAX_SECONDS} required value={editing.duration} onChange={e=>setEditing({...editing,duration:+e.target.value})}/></label><button className="primary" disabled={busy||!editing.days.length}>บันทึก</button></form></div>}
 </div>
}
function Schedules({list,edit,remove,toggle}:{list:Schedule[];edit?:(s:Schedule)=>void;remove?:(s:Schedule)=>void;toggle?:(s:Schedule)=>void}){return list.length?list.map(s=><div className="schedule-row" key={s.id}><div className="clock-icon"><Clock size={19}/></div><div className="grow"><strong className="schedule-time">{s.time}</strong><small>ช่อง {s.channel} · {s.duration} วินาที · {s.days.slice().sort().map(i=>DAYS[i]).join(' ')}</small></div>{toggle?<button aria-label="เปิดปิดตาราง" className={'switch '+(s.enabled?'on':'')} onClick={()=>toggle(s)}><span/></button>:<span className={'status '+(s.enabled?'completed':'expired')}>{s.enabled?'เปิด':'ปิด'}</span>}{edit&&<button className="icon-btn" aria-label="แก้ไข" onClick={()=>edit(s)}><Settings2 size={16}/></button>}{remove&&<button className="icon-btn" aria-label="ลบ" onClick={()=>remove(s)}><Trash2 size={16}/></button>}</div>):<div className="empty">ยังไม่มีตารางรดน้ำ</div>}
function Chart({history}:{history:Snapshot['history']}){const data=history.filter(x=>x.soil!==null);const points=data.map((x,i)=>[46+i*600/Math.max(1,data.length-1),180-(x.soil!)*1.5]);const path=points.map((p,i)=>(i?'L':'M')+p.join(',')).join(' ');return <div className="chart-wrap"><svg viewBox="0 0 670 230" role="img" aria-label="กราฟความชื้นดิน"><defs><linearGradient id="fill" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#4e9d6c" stopOpacity=".3"/><stop offset="1" stopColor="#4e9d6c" stopOpacity=".01"/></linearGradient></defs>{[0,25,50,75,100].map(v=><g key={v}><line x1="46" x2="646" y1={180-v*1.5} y2={180-v*1.5} stroke="#e4e9e2" strokeDasharray="4 5"/><text x="35" y={184-v*1.5} textAnchor="end" fill="#829085" fontSize="11">{v}%</text></g>)}{points.length>0&&<><path d={path+' L'+points.at(-1)![0]+',180 L46,180 Z'} fill="url(#fill)"/><path d={path} stroke="#438b5b" strokeWidth="3" fill="none" strokeLinejoin="round"/><circle cx={points.at(-1)![0]} cy={points.at(-1)![1]} r="5" fill="#438b5b" stroke="white" strokeWidth="2"/></>}{[0,.25,.5,.75,1].map((v,i)=><text key={v} x={46+v*600} y="210" fill="#829085" fontSize="11" textAnchor={i===0?'start':i===4?'end':'middle'}>{data.length?time(data[Math.round((data.length-1)*v)].at):'—'}</text>)}</svg></div>}
