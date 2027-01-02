import test from 'node:test';
import assert from 'node:assert/strict';
import {installing,permit,telemetry} from '../lib/panel.ts';
const m={boot:'abcd1234567890ab',fw:'5.0',mask:7,up:30,rssi:-57,tick:4,rtc:'',known:false,pin:0,low:true,armed:false,auto:false,ready:false,wait:0,ack:'',ok:false,wifiAge:8,ota:'idle'};
test('OTA blocked on old, current, unsafe or unprepared boards',()=>{
 assert(permit('ota',m));
 for(const change of [{fw:'4.0'},{fw:'5.1'},{armed:true},{auto:true},{ready:true},{ota:'config'}])assert(!permit('ota',{...m,...change}));
 assert(telemetry({...m,fw:'5.1',syncMs:123})?.syncMs===123);
});
test('OTA ticket requires matching boot, release and lifetime',()=>{
 const p={action:'ota',rev:'abcd',boot:m.boot,target:501,expires:100};
 assert(installing(p,m,50));assert(installing(p,{...m,ack:'abcd',ota:'download'},50));
 assert(!installing(p,{...m,ack:'abcd',ota:'failed'},50));
 assert(!installing(p,m,100));assert(!installing({...p,target:500},m,50));assert(!installing(p,{...m,boot:'new'},50));
});
