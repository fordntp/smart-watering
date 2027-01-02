import test from 'node:test';
import assert from 'node:assert/strict';
import {calibrated,pending,permit,telemetry} from '../lib/panel.ts';
const m={boot:'abcd1234567890ab',fw:'4.0',mask:7,up:30,rssi:-57,tick:4,rtc:'2027-01-02 07:00:00',known:false,pin:0,low:true,armed:false,auto:false,ready:false,wait:0,ack:'',ok:false,wifiAge:8};
test('device state and lock',()=>{
 assert.deepEqual(telemetry(m),m);assert.equal(telemetry({...m,mask:8}),null);
 assert(!permit('arm',m));assert(permit('arm',{...m,known:true,pin:1}));
 assert(!permit('probe',m));assert(!permit('autoOn',m));assert(permit('lock',m));
});
test('no replay on reboot, confirmation or expiry',()=>{
 const p={rev:'r',boot:m.boot,expires:100};
 assert(pending(p,m,99));assert(!pending(p,m,100));assert(!pending(p,{...m,ack:'r'},90));assert(!pending(p,{...m,boot:'other'},90));
});
test('dry and wet endpoints work in either direction',()=>{
 assert.equal(calibrated(300,{dry:500,wet:100}),50);assert.equal(calibrated(300,{dry:100,wet:500}),50);
 assert.equal(calibrated(800,{dry:100,wet:500}),100);assert.equal(calibrated(270,{dry:270,wet:272}),null);
});
