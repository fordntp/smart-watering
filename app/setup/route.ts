export const dynamic='force-dynamic'
export function GET(){
 const url=new URL(process.env.SUPABASE_URL!).origin
 const key=process.env.SUPABASE_PUBLISHABLE_KEY!
 if(!/^[\w.-]+$/.test(key))return new Response('Configuration error',{status:503})
 return new Response(`<!doctype html><html lang="th"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Smart Watering · ตั้งรหัสผ่าน</title>
<style>body{background:#eff5ee;color:#173f30;font:16px system-ui;margin:8vh auto;padding:20px;max-width:420px}main{padding:28px;background:white;border-radius:20px}input,button{box-sizing:border-box;width:100%;padding:14px;margin:8px 0;border-radius:10px;border:1px solid #ccdacf;font:inherit}button{background:#226443;color:white}a{color:#226443}</style>
<main>SMART WATERING<h2>ตั้งรหัสผ่าน</h2><p id="msg" role="status">กำลังตรวจบัญชี…</p>
<form hidden><label>รหัสผ่านใหม่ อย่างน้อย 12 ตัว<input required minlength="12" type="password" autocomplete="new-password"></label>
<label>ยืนยันรหัสผ่าน<input required type="password" autocomplete="new-password"></label><button>บันทึก</button></form><a href="/">กลับไปเข้าสู่ระบบ</a></main>
<script>
let token=new URLSearchParams(location.hash.slice(1)).get('access_token')
history.replaceState(null,'','/setup')
const form=document.querySelector('form'), msg=document.querySelector('#msg')
async function user(password){
 const res=await fetch('${url}/auth/v1/user',{method:password?'PUT':'GET',headers:{apikey:'${key}',Authorization:'Bearer '+token,'Content-Type':'application/json'},body:password?JSON.stringify({password}):undefined,redirect:'error',cache:'no-store'})
 if(!res.ok)throw Error()
 return res.json()
}
if(token)user().then(u=>{msg.textContent=u.email;form.hidden=false}).catch(()=>msg.textContent='ลิงก์ไม่ถูกต้องหรือหมดอายุ')
else msg.textContent='กรุณาเปิดจากลิงก์ยืนยันอีเมล'
form.onsubmit=async e=>{
 e.preventDefault()
 if(form[0].value!==form[1].value){msg.textContent='รหัสผ่านไม่ตรงกัน';return}
 form[2].disabled=true
 try{await user(form[0].value);token=null;form.reset();form.hidden=true;msg.textContent='บันทึกแล้ว กลับไปเข้าสู่ระบบที่เมนูการเชื่อมต่อ'}
 catch{msg.textContent='บันทึกไม่ได้ ตรวจรหัสผ่านและอายุลิงก์';form[2].disabled=false}
}
</script></html>`,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; form-action 'none'; frame-ancestors 'none'; connect-src "+url}})
}
