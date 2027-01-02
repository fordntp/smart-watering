'use client';
import {Activity, Wifi, LockKeyhole, SlidersHorizontal, CheckCircle2, Radio, Timer} from 'lucide-react';
import type {Device} from '../lib/model';
import {currentRelease,installing,otaReady,pending} from '../lib/panel';
import './device-panel.css';

export function DevicePanel({d,now,busy,send,test}:{d:Device;now:number;busy:boolean;send:(a:string)=>void;test:()=>void}){
 const r=d.reading,m=r?.meta,p=d.panel||{},age=d.last_seen?Math.max(0,Math.floor((now-Date.parse(d.last_seen))/1000)):Infinity;
 const live=age<45, waiting=!!m&&pending(p,m,now),updating=!!m&&installing(p,m,now),blocked=busy||!live||waiting||updating;
 const otaRequest=p.action==='ota'&&p.target===currentRelease.build;
 const installed=otaRequest&&m&&p.boot!==m.boot&&m.fw===currentRelease.version;
 const locked=m&&!m.armed&&!m.auto&&!d.relays.some(Boolean);
 const validRaw=r?.raw!=null&&r.raw>0&&r.raw<1023;
 const sensorName:Record<string,string>={airOn:'เปิด DHT11',airOff:'ปิด DHT11',soilOn:'เปิดเซ็นเซอร์ดิน',soilOff:'ปิดเซ็นเซอร์ดิน',rtcOn:'เปิดนาฬิกา DS1302',rtcOff:'ปิดนาฬิกา DS1302',all:'เปิดเซ็นเซอร์ทั้ง 3 ตัว',none:'ปิดเซ็นเซอร์ทั้งหมด'};
 const sensor=sensorName[p.action||''];
 const failed=sensor?'คำสั่ง'+sensor+' หมดเวลาก่อนเครื่องทำตามคำสั่ง ลองสั่งจากหน้าเครื่องผ่าน SmartWatering-Setup':'เครื่องไม่รับคำสั่ง กรุณาตรวจสถานะล่าสุด';
 const ack=m&&p.rev&&m.boot===p.boot?(waiting?'ส่งคำขอแล้ว กำลังรอเครื่องยืนยัน':p.rev===m.ack?(m.ok?'เครื่องยืนยันการตั้งค่าแล้ว':failed):'คำขอ'+(sensor||'')+' หมดเวลา ยังไม่ได้รับผลจากเครื่อง'):'';
 const ask=(a:string,t:string)=>{if(confirm(t))send(a)};
 const btn=(a:string,t:string,disabled=false)=> <button disabled={blocked||disabled} onClick={()=>send(a)}>{t}</button>;
 const relay=m?.armed?(m.wait?'รออีก '+m.wait+' วินาที':m.ready?'พร้อมรับคำสั่ง':d.relays[0]?'ส่งสัญญาณเปิดอยู่':'รอเครื่องพร้อม'):'ล็อกอยู่';
 const rows=m?[
  ['air','DHT11',r?.temperature==null?'รอค่าอุณหภูมิและความชื้น':r.temperature+' °C · '+r.humidity+' %RH'],
  ['soil','ความชื้นดิน',r?.raw==null?'รอค่า A0':'A0 '+r.raw+' / 1023 · '+(r.soil==null?'ยังไม่เทียบค่า':r.soil+'%')],
  ['rtc','นาฬิกา DS1302',(m.rtc||'')+' '+['รอข้อมูล','เวลาไม่ถูกต้องหรือนาฬิกาหยุดเดิน','ตรวจการเดิน','รอเวลาเน็ต','ตรงเวลาไทย ±2 นาที','เวลาไม่ตรง','เวลาไม่เดิน'][m.tick]]
 ]:[];
 return <div className="swpanel">
 <div className="swcard swconnect" role="status">
 <div className="swline"><h2><Wifi size={20}/>{live?(m&&m.wifiAge>=0&&m.wifiAge<180?'เชื่อมต่อ Wi-Fi สำเร็จ':'เครื่องส่งข้อมูลถึงแอปแล้ว'):'รอข้อมูลจากเครื่อง'}</h2>
 <strong>{m?'v'+m.fw:'รอข้อมูลรุ่น'}</strong></div>
 <p>{d.last_seen?'รับข้อมูลล่าสุด '+new Date(d.last_seen).toLocaleTimeString('th-TH',{timeZone:'Asia/Bangkok'})+' น.':'ยังไม่มีการเชื่อมต่อ'}{m&&' · Wi-Fi '+m.rssi+' dBm · เปิดมา '+Math.floor(m.up/60)+' นาที'}</p>
 <details><summary>เปลี่ยน Wi-Fi หรือแก้ปัญหาเชื่อมต่อ</summary>
 <p>อยู่ใกล้เครื่อง ล็อกปั๊มก่อน แล้วเชื่อมต่อ SmartWatering-Setup ด้วย QR เดิม หากมือถือแจ้งว่าไม่มีอินเทอร์เน็ต ให้เชื่อมต่อต่อไป</p>
 <a href="http://192.168.4.1/wifi" target="_blank" rel="noreferrer">เปิดหน้าตั้งค่า Wi-Fi บนเครื่อง ↗</a>
 <p>เลือก Wi-Fi 2.4 GHz เมื่อเครื่องยืนยันแล้วให้ต่อมือถือกลับอินเทอร์เน็ตและตรวจเวลาล่าสุดด้านบน</p></details></div>
 {!m?<div className="swcard"><h2>เตรียมเครื่องสำหรับการตั้งค่าผ่านแอป</h2><p>ต้องใช้เฟิร์มแวร์ v4 และรอให้เครื่องส่งข้อมูลรอบแรก หากใช้ v3 อยู่ ให้อัปเดตผ่าน Wi-Fi ที่หน้าบอร์ด ขณะปิดโหลดและล็อกปั๊ม</p></div>:<>
 {d.id==='watering-001'&&<section className="swcard" aria-label="อัปเดตเฟิร์มแวร์">
 <div className="swline"><h2>เฟิร์มแวร์</h2><strong>{m?'รุ่น '+m.fw:'รอข้อมูล'}</strong></div>
 {!m||m.fw==='4.0'?<p>ติดตั้งรุ่น 5.0 ที่เครื่องหนึ่งครั้ง เพื่อเปิดใช้งานการอัปเดตจากแอป</p>:
 m.ota==='config'?<p>บันทึกค่าประจำเครื่องไม่สำเร็จ ตรวจไฟล์ตั้งค่าเดิมก่อนอัปเดต</p>:
 m.fw===currentRelease.version?<p role="status">{installed?'อัปเดตสำเร็จ เครื่องยืนยันรุ่น '+m.fw:'เป็นรุ่นล่าสุดแล้ว'}{m.syncMs?' · รอบส่งข้อมูลล่าสุด '+m.syncMs+' มิลลิวินาที':''}</p>:
 updating?<p role="status">{waiting?'ส่งคำขอแล้ว รอเครื่องตอบรับ':'เครื่องรับคำขอแล้ว กำลังรอการดาวน์โหลด ตรวจลายเซ็น และเริ่มใหม่'} โปรดอย่าตัดไฟ</p>:
 <><p>รุ่น {currentRelease.version} · ดูเวลาที่ใช้ส่งข้อมูลแต่ละรอบได้ในแอป</p>
 {otaRequest&&<p role="alert">{m.ota==='failed'?'เครื่องอัปเดตไม่สำเร็จ กรุณาตรวจอินเทอร์เน็ตและพื้นที่ว่าง':'ยังไม่ได้รับการยืนยันรุ่นใหม่ ตรวจว่าเครื่องออนไลน์ก่อนลองอีกครั้ง'}</p>}
 <p>{!live||age>=20?'รอข้อมูลล่าสุดจากเครื่อง':!locked?'หยุดและล็อกปั๊มก่อนอัปเดต':'ตรวจว่าสวิตช์ทั้งสองอยู่ OFF ปั๊มหยุดจริง และมีไฟเลี้ยงเพียงพอจนเครื่องเริ่มใหม่'}</p>
 <button className="swmain" disabled={blocked||age>=20||!locked||!otaReady(m)} onClick={()=>ask('ota','ยืนยันว่าปั๊มหยุด สวิตช์ทั้งสองอยู่ OFF และจะไม่ตัดไฟระหว่างติดตั้งรุ่น '+currentRelease.version+' ใช่ไหม?')}>อัปเดตตอนนี้</button></>}
 </section>}
 {!otaRequest&&ack&&<div className="swack" role="status">{waiting?<Radio size={18}/>:m.ok&&p.rev===m.ack?<CheckCircle2 size={18}/>:<Activity size={18}/>}{ack}</div>}
 <div className="swgrid"><div className="swcard"><h2><SlidersHorizontal size={19}/>เซ็นเซอร์</h2>
 <p>สถานะด้านล่างมาจากบอร์ด การเปิดหรือปิดจากหน้านี้มีผลจนกว่าเครื่องจะเริ่มใหม่</p>
 {rows.map(([a,t,v],i)=>{const on=!!(m.mask&(1<<i));return <div className="swline swrow" key={a}><div><b>{t}</b><p>{on?'เปิดอยู่ · '+v:'ปิดอยู่'}</p></div>
 <button type="button" className={on?'':'swmain'} aria-label={(on?'ปิด':'เปิด')+' '+t} disabled={blocked} onClick={()=>on?send(a+'Off'):ask(a+'On','ยืนยันว่าตรวจขาและแรงดันของ '+t+' แล้ว')}>{on?'ปิด':'เปิด'}</button></div>})}
 <div className="swbuttons"><button disabled={blocked||m.mask===7} onClick={()=>ask('all','ยืนยันว่าตรวจขาและแรงดันเซ็นเซอร์ทั้งสามแล้ว')}>เปิดทั้ง 3 ตัว</button>{btn('none','ปิดทั้งหมด',m.mask===0)}</div>
 <details><summary>เทียบค่าความชื้นดิน</summary><p>วัดตอนดินแห้ง แล้ววัดอีกครั้งตอนดินชื้น ค่าที่บันทึกต้องห่างกันอย่างน้อย 10 หน่วย</p><p>แห้ง {p.dry??'—'} · เปียก {p.wet??'—'}</p>
 <div className="swbuttons">{btn('dry','เก็บค่าแห้ง',!validRaw)}{btn('wet','เก็บค่าเปียก',!validRaw)}{btn('clear','ล้างค่า')}</div></details></div>
 <div className="swcard"><h2><LockKeyhole size={19}/>ปั๊มและรีเลย์</h2><p>{m.known?'ขา D'+m.pin+' · Active '+(m.low?'LOW':'HIGH'):'ต้องยืนยันช่องรีเลย์ที่เครื่องครั้งแรก'}</p>
 <div className="swline swrow"><b>การควบคุม</b><strong>{live?relay:'ข้อมูลเก่า'}</strong></div>
 <div className="swbuttons"><button className="swmain" disabled={blocked||!m.known||m.armed} onClick={()=>ask('arm','ช่องปั๊มผ่านการตรวจที่เครื่องแล้ว น้ำพร้อมและมีผู้ดูแลที่ตู้ใช่ไหม? จะเปิดรับคำสั่งเว็บใน 60 วินาที')}>ปลดล็อก</button>
 <button disabled={busy||!live} className="swred" onClick={()=>send('lock')}>หยุดและล็อก</button></div>
 <button className="swtest" disabled={blocked||!m.ready||!m.armed||m.auto} onClick={()=>{if(confirm('มีน้ำพร้อมและมีคนเฝ้าตู้แล้ว ทดสอบปั๊ม 1 วินาที?'))test()}}>ทดสอบปั๊ม 1 วินาที</button>
 <div className="swline swrow"><b><Timer size={16}/> ทำงานตามตาราง</b>{m.auto?btn('autoOff','ปิดตาราง'):<button disabled={blocked||!m.ready} onClick={()=>ask('autoOn','ให้เครื่องเริ่มปั๊มตามเวลาที่บันทึกไว้เมื่อออนไลน์?')}>เปิดตาราง</button>}</div>
 <p>เว็บรายงานสัญญาณสั่งงาน ไม่มีตัววัดการไหล คำสั่งหยุดอาจล่าช้า ใช้ OFF ที่ตู้เพื่อหยุดทันที โหมด MAN ทำงานแยกจากแอป</p>
 {!m.known&&<details><summary>ทำไมปั๊มยังล็อกอยู่?</summary><p>ให้ผู้ตรวจวงจรยืนยันช่องและระดับสัญญาณ ทดสอบรีเลย์เมื่อแยกโหลดจริง บันทึกขาแล้วเริ่มเครื่องใหม่ จึงจะปลดล็อกในแอปได้</p></details>}
 </div></div></>}
 </div>
}
