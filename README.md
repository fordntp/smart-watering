# Smart Watering MVP

เว็บควบคุมเครื่องรดน้ำ 2 ช่องสำหรับ NodeMCU V3 ESP8266 — Next.js / TypeScript / Supabase PostgreSQL & Auth / Vercel. ไม่ใช้ Blynk หรือ LINE Notify. UI ภาษาไทย รองรับมือถือ.

## 1. เริ่มด้วย Demo (ไม่ต้องใช้บัญชีหรือฮาร์ดแวร์)

Node.js 24 แนะนำ (20.9+ ตาม Next.js ที่ติดตั้ง).
```bash
npm ci
npm run dev
```
เปิด http://localhost:3000. โหมด Simulation จำลองปั๊ม 2 ช่อง (ทีละช่อง), ตารางวันเวลา, เซนเซอร์, Wi-Fi หลุด และ log คำสั่ง. ใช้ localStorage แยกตามเบราว์เซอร์; ไม่เรียกฐานข้อมูลจริง. เปิดหน้า การเชื่อมต่อ เพื่อปรับค่าความชื้นและทดสอบ offline. ต้องเปิดหน้าเว็บไว้เพื่อให้เครื่องจำลองทำงาน; การจำลองไม่ใช่ scheduler จริง.

## 2. เตรียม Supabase จริง (แยก project ใหม่)

1. สร้างโปรเจกต์ใหม่ใน Supabase (ไม่ใช้ฐานข้อมูล production ที่มีอยู่).
2. SQL Editor: รัน `supabase/schema.sql` แล้ว `supabase/profiles.sql` อย่างละครั้ง. ตารางขึ้นต้น sw_. ใช้ RLS ทั้งหมด และ revoke client grants; API ฝั่ง Next.js เป็นผู้ตรวจ owner และ token. SQL functions เป็น SECURITY INVOKER และให้เฉพาะ service_role.
3. Authentication > Users: สร้างบัญชี email/password ให้เจ้าของอุปกรณ์ ทดสอบยืนยันบัญชี. คัดลอก UUID.
4. `node scripts/provision.mjs <USER_UUID> watering-001` สุ่ม Device Token 256-bit และแสดง SQL INSERT ที่มีเฉพาะ SHA-256 hash. รัน SQL ที่ได้. เก็บ token จริงอย่างปลอดภัย; ห้าม commit หรือส่งในแชต.
5. คัดลอก `.env.example` เป็น `.env.local` ตั้ง SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY (publishable หรือ legacy anon key), SUPABASE_SERVICE_ROLE_KEY (legacy service_role JWT สำหรับ REST นี้; ไม่ใช้ secret key format ใหม่). ตัวสุดท้ายเป็น server-only, ห้ามใช้ NEXT_PUBLIC_.
6. restart dev server, หน้า การเชื่อมต่อ > login. ระบบแสดงรายการอุปกรณ์ที่เปิดใช้งานของบัญชีและสลับได้จาก Sidebar หรือหน้า การเชื่อมต่อ; จดจำอุปกรณ์ที่เลือกใน browser. Session ใช้ HttpOnly cookies (refresh token สูงสุด 30 วันต่อรอบการออก token) และต่ออายุเมื่อหมดอายุ. สมัครสมาชิกผ่าน Supabase Auth; ต้องตั้ง Allowed Redirect URLs และเปิด email signup/confirmation ตามต้องการ. รัน supabase/device_management.sql เพื่อเปิดการลบอุปกรณ์แบบปิดการเชื่อมต่อและเก็บประวัติ (ไม่ลบข้อมูลจริง). ต้องหยุดเครื่องและลบตารางก่อนลบ; ปิดเครื่องจริงด้วยตนเองเพื่อป้องกัน schedule offline.

## 3. Vercel

Import repository ที่มี source นี้เป็น Next.js project, Node version 24, ใส่ environment variables ทั้ง 3 ค่า (เฉพาะ server). ใช้ npm ci / npm run build ตาม default. ถ้าไม่ใส่ env, หน้า Simulation ยังใช้ได้ และ API live ไม่เปิดทำงาน. สำหรับ device ต้องมี URL ที่เข้าถึงทาง HTTPS จากบอร์ดได้; อย่าปิด deployment protection จนกว่าจะกำหนดสิทธิ์และตรวจ token ครบ. ตั้ง rate limiting ที่ deployment สำหรับ login/sync และกำหนด retention sensor history; ยังไม่ได้ติดตั้งใน MVP.

## 4. ทดสอบ Mock Device ผ่าน API จริง

หลังเปิด Supabase และ Vercel แล้ว:
```bash
DEVICE_API_URL=https://your-app.vercel.app/api/device/sync DEVICE_ID=watering-001 DEVICE_TOKEN=<TOKEN> npm run mock
```
PowerShell: ตั้ง `$env:DEVICE_API_URL`, `$env:DEVICE_ID`, `$env:DEVICE_TOKEN` แยกก่อน `npm run mock`.
เปิด Web App ในโหมด live, ตรวจว่า online และส่ง start. Mock ทำงานภายใน Node.js ไม่ได้สั่งอุปกรณ์จริง. ทดสอบ token ผิด (401), วาล์ว 1/2, คำสั่งหมดอายุ, offline และตารางเวลาไทย.

### API contract

- GET /api/session: ตรวจ server configuration
- POST /api/session: email/password, ส่ง access token ของ Supabase Auth
- GET /api/dashboard: Authorization Bearer user access token; device + history + commands
- POST /api/dashboard: {type:"command",device_id,command:{channel:1,action:"start",duration:15}} หรือ {type:"schedules",device_id,schedules:[{id,channel,time:"07:00",days:[1,2],duration:15,enabled:true}]}. Sunday=0.
- POST /api/device/sync: X-Device-Id, X-Device-Token; JSON reading {temperature,humidity,soil,raw}, relays [false,false], rtc_valid, ready, ack (optional {id,status}). Response: schedules, command (id,channel,action,duration,ttl_ms) หรือ null, server_time.
- Server claims commands atomically; no auto retry of claimed commands (at-most-once delivery, command may be lost on timeout). Expired pending/claimed cleaned on next sync; no replay after reboot. History sampled every ≥5 minutes.
- Dashboard polls every 4 s, not Supabase Realtime. Online threshold 90 s. Last reported relay state may be stale, especially during runs. Claimed is not physical confirmation. Mock/firmware sends acknowledgement after run; no sensor confirms actual water flow.

## 5. Firmware — ยังไม่อัปโหลดและไม่ได้ทดสอบฮาร์ดแวร์

อ้างอิงค่า Pin จาก Watering_V02.ino ต้นฉบับใน Google Drive (2021): D1/D2 relay active LOW, D3 DHT, A0 soil. โค้ดเดิมใช้ WidgetRTC ไม่ใช่ DS1302. ไม่ทราบ Pin DS1302 หรือ selector switch ในตู้จริง. ยังไม่รองรับสวิตช์หน้าเครื่องที่ไม่ทราบ wiring; หากต่อ bypass รีเลย์ Firmware ควบคุมไม่ได้.

**ห้ามต่อหรือแฟลชทันที**: สำรอง Flash เดิมผ่าน esptool และตรวจ checksum; ตัดไฟภายนอก/โหลดให้ปลอดภัยก่อนเสียบ USB โดยผู้ที่ตรวจสอบวงจรได้. บอร์ด V3 ใช้ logic 3.3V; ห้ามต่อ 12V หรือ 5V เข้าขา GPIO. ตรวจแรงดัน A0 ของบอร์ดจริง, relay 12V input compatibility, pull-up/down boot state, diode/overcurrent protection และปุ่มตัดไฟปั๊ม.

Arduino IDE:
- Board package ESP8266 by ESP8266 Community (เลือก NodeMCU 1.0 ESP-12E Module หากตรงรุ่น), serial 9600.
- Libraries: ArduinoJson 6.x, Adafruit DHT sensor library + Adafruit Unified Sensor, Rtc by Makuna (ThreeWire + RtcDS1302).
- เปิด firmware/SmartWatering/SmartWatering.ino. คัดลอก secrets.example.h เป็น secrets.h และตั้ง Wi-Fi 2.4 GHz, API URL, token และ trusted root CA PEM ของ host. ห้าม setInsecure().
- config.h: ค่า RTC_IO / RTC_SCLK / RTC_CE = -1, SOIL_DRY_RAW / SOIL_WET_RAW = -1; ต้องยืนยันก่อน. HARDWARE_CONFIRMED และ RTC_CONFIRMED เป็น false ทำให้ไม่ขับ GPIO. ก่อนเปิดจริงต้องยืนยัน active LOW, boot pin GPIO0, pin ไม่ชนกัน และตรวจอุปกรณ์ครบ.
- ตั้ง DS1302 เป็นเวลาท้องถิ่น Bangkok ผ่าน sketch commissioning แยก (ไม่เขียนทับบอร์ดจริงจน backup). Firmware ไม่ตั้งเวลา RTC ให้อัตโนมัติ. หาก RTC ไม่ถูกต้อง schedule จะไม่ทำงาน; เวลา NTP ใช้สำหรับ TLS.
- จัดเตรียม LittleFS partition บน **บอร์ดสำรอง** ก่อนทดสอบ. Firmware ไม่ format อัตโนมัติ; หาก mount หรือเขียนไฟล์ไม่ได้จะปฏิเสธการสั่งเปิดวาล์ว. การตั้งเวลาเก็บใน LittleFS และ ledger กันทำงานซ้ำในวันเดียวกัน. ไม่ถือว่ามี RTC หรือ Flash ที่ผ่านการทดสอบจนกว่าจะตรวจจริง.
- ระยะเปิดสูงสุด 30s (สมมติฐาน MVP), พัก 5s, เปิดทีละวาล์ว, ไม่เปิดวาล์วตอน boot. Hardware fail-safe/physical cutoff เป็นสิ่งจำเป็น, software อย่างเดียวไม่รับประกัน.
- ขณะรดน้ำ Firmware หยุด HTTP/FS เพื่อไม่ให้ network block ตัวจับเวลาปิดวาล์ว; จึงไม่สามารถหยุดผ่าน Cloud ทันที และรายงานสถานะหลังจบรอบ. ใช้ปุ่มตัดไฟที่ตรวจสอบแล้วสำหรับ emergency stop. อาจพลาดตารางในนาทีที่ network timeout หรือกำลังรดน้ำรอบอื่นอยู่. อย่าใช้กับระบบที่ต้องมี real-time remote stop จนกว่าจะปรับสถาปัตยกรรมและทดสอบ.
- Offline: schedule ที่ cache + RTC ที่ถูกต้องจะยังทำงาน, แต่ไม่มี remote control/telemetry. ไม่มีน้ำไหลหากยังไม่ยืนยันวงจร.
- เครื่องยังไม่มี flow sensor จึงไม่ทราบว่ารดน้ำจริงสำเร็จหรือไม่.

## 6. ทดสอบและข้อจำกัด

```bash
npm run typecheck
npm test
npm run build
```
ทดสอบ logic, database schema (ถ้ามี test:db), website build. ไม่ใช่การยืนยันความปลอดภัยทางไฟฟ้า. ยังไม่ได้เชื่อมบัญชี Supabase จริงหรือทดสอบ C++ กับบอร์ดจริง. ไม่มีการ flash หรือเปลี่ยน firmware เดิม.

ก่อนใช้งานจริง: ยืนยัน wiring, ทดลองอย่างปลอดภัยโดยไม่มีโหลด, วัดไฟ 5V/3.3V, calibrate sensor, test RTC power loss, Wi-Fi drop, relay default state, maximum runtime, physical cutoff, restore backup. เพิ่ม rate limit, history retention และ review auth/ownership ใน environment จริง.

## Cloud simulator · mock-002

Run supabase/cloud_mock.sql then supabase/cloud_profiles.sql once on a dedicated project after schema.sql and provisioning a virtual device mock-002 named Mock Device… . Already installed on the original instance. Do not reuse this ID for hardware or run the Node simulator against it.
Supabase Cron runs sw_sim.tick() every 5 seconds independently of the browser. This simulates the database side of the device protocol via sw_sync, skipping HTTP and firmware. Each tick updates telemetry, with readings archived every five minutes. The dashboard polls every four seconds. Short pulses may only appear in command history. Soil rises 0.8 percentage points per simulated watering second and falls 2 points per idle hour. Starts run one at a time with a five-second cooldown. Scheduled starts use Bangkok time once per schedule ID per day, with the same 45-second queue expiry as manual starts. Offline minutes are skipped. A second job removes only these two jobs' run logs older than one day. Command and sensor history are retained.

To pause, wait until both channels are off, then run in SQL Editor:
```sql
select cron.alter_job(jobid, active := false) from cron.job where jobname='sw-mock-002';
```
Use true to resume. Changing the device owner or rotating its token stops simulated updates. Check cron.job_run_details if last_seen becomes stale.

## รูปแบบการรดน้ำ

Production ติดตั้ง profiles.sql และ cloud_profiles.sql แล้ว ไม่ต้องรันซ้ำ
สำหรับการติดตั้งใหม่ ให้ใช้ schema.sql → profiles.sql ก่อนสร้างอุปกรณ์
Cloud Simulator ใช้ชื่อขึ้นต้น Mock Device และ ID mock-002 เท่านั้น ตั้ง profile เป็น DUAL_ZONE ในฐานข้อมูลสำหรับเครื่องจำลองก่อนลง cloud_mock.sql → cloud_profiles.sql
Node mock ใช้ ID แยกและต้องตั้ง profile เป็น DUAL_ZONE เช่นกัน ห้ามใช้ ID ของเครื่องจริง

- LOCKED เป็นค่าเริ่มต้นสำหรับบอร์ดใหม่ ไม่อนุญาตให้เริ่มรดน้ำ
- SINGLE_PUMP ใช้ช่อง 1 เท่านั้น เฟิร์มแวร์ไม่ขับขาที่สอง
- PUMP_VALVE ช่อง 1 เป็นคำสั่งรวม RELAY_1 ปั๊ม RELAY_2 วาล์ว ต้องตรวจการเดินสายและชนิดวาล์วก่อนใช้จริง เฟิร์มแวร์เผื่อเวลาเปิดและปิดวาล์วด้านละ 1 วินาทีเป็นค่าเบื้องต้น ไม่มีเซนเซอร์ยืนยันวาล์ว Cloud จำลองสองเอาต์พุตพร้อมกันในรอบ 5 วินาที
- DUAL_ZONE ตั้งเวลาแยกสองช่อง เปิดทีละช่อง

เฉพาะ mock-002 เปลี่ยนโปรไฟล์ผ่านหน้าเว็บได้เมื่อว่าง และต้องไม่มีตารางช่อง 2 หากเปลี่ยนเป็นแบบสั่งรวม
เครื่องจริงต้องกำหนด sw_devices.profile ให้ตรงกับ LAYOUT ใน config.h หลังตรวจวงจร สวิตช์จริงไม่มีสัญญาณย้อนกลับที่ยืนยันแล้ว แอปจึงไม่ทราบตำแหน่ง AUTO/OFF/MAN
หลังบูตต้องซิงก์สำเร็จอย่างน้อยครั้งหนึ่งก่อนใช้ตารางออฟไลน์ ระหว่างรดน้ำบอร์ดใช้ตัวจับเวลาในเครื่องและไม่รับคำสั่งหยุดผ่านเน็ตทันที การล็อกในเว็บไม่สามารถตัดไฟที่สวิตช์จ่ายตรงได้
ทดสอบ logic ด้วย g++ -std=c++11 tests/profile.cpp -o /tmp/profile && /tmp/profile
