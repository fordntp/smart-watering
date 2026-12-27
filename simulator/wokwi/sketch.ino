// Smart Watering | ESP32 Wokwi only. No hardware credentials.
#include <WiFi.h>
#include <esp_http_client.h>
#include <esp_crt_bundle.h>
#include <mbedtls/md.h>
#include <cJSON.h>
String token,reply,ack,lastMinute;
bool ok=false, overflowed=false;
String previousId;
bool previousResult=false;
unsigned long waitMs=0,retryMs=1000,closedAt=0;
bool cooling=false;
esp_http_client_handle_t client=nullptr;

void resetConnection(){
 if(client){esp_http_client_cleanup(client);client=nullptr;}
}
void retrySync(int status){
 resetConnection();
 waitMs=(status==401||status==403||status==409||status==429)?60000:retryMs;
 if(retryMs<16000)retryMs*=2;
 else retryMs=30000;
 Serial.printf("Retry in %lu ms; ACK pending=%d\n",waitMs,ack.length()>0);
}
const int pump=25,valve=26;
esp_err_t collect(esp_http_client_event_t *e){
 if(e->event_id==HTTP_EVENT_ON_DATA && e->data_len>0){
  if(reply.length()+e->data_len>=8192 || !reply.concat((char*)e->data,e->data_len))overflowed=true;
 }
 return ESP_OK;
}
void setup(){
 Serial.begin(115200);
 pinMode(pump,OUTPUT);pinMode(valve,OUTPUT);
 digitalWrite(pump,LOW);digitalWrite(valve,LOW);
 WiFi.begin("Wokwi-GUEST","",6);
 WiFi.setAutoReconnect(true);
 unsigned long joined=millis();
 while(WiFi.status()!=WL_CONNECTED){
  if(millis()-joined>=15000){WiFi.reconnect();joined=millis();}
  delay(200);
 }
 Serial.println("WiFi connected");
 configTime(25200,0,"pool.ntp.org","time.google.com");
 for(int i=0;i<8;i++){char s[9];sprintf(s,"%08x",(unsigned)esp_random());token+=s;}
 unsigned char hash[32];
 mbedtls_md(mbedtls_md_info_from_type(MBEDTLS_MD_SHA256),(const unsigned char*)token.c_str(),64,hash);
 Serial.println("Register simulator hash only:");
 for(auto b:hash)Serial.printf("%02x",b);
 Serial.println();
}
void water(int seconds){
 Serial.println("Valve open");digitalWrite(valve,HIGH);delay(1000);
 Serial.println("Pump on");digitalWrite(pump,HIGH);delay(seconds*1000);
 digitalWrite(pump,LOW);Serial.println("Pump off");delay(1000);
 digitalWrite(valve,LOW);Serial.println("Valve closed");closedAt=millis();cooling=true;
}
cJSON* field(cJSON* o,const char* k){return cJSON_GetObjectItemCaseSensitive(o,k);}
String val(cJSON* o,const char* k){char* s=cJSON_GetStringValue(field(o,k));return s?s:"";}
int num(cJSON* o,const char* k){auto v=field(o,k);return cJSON_IsNumber(v)?v->valueint:-1;}
void loop(){
 if(waitMs)delay(waitMs);
 if(cooling && !ack.length()){
  unsigned long elapsed=millis()-closedAt;
  if(elapsed<5000)delay(5000-elapsed);
  cooling=false;
 }
 if(!ack.length() && Serial.available()){
  String line=Serial.readStringUntil('\n');line.trim();
  if(line=="demo"){water(3);return;}
  if(line.length()==64)token=line;
 }
 struct tm t;
 if(WiFi.status()!=WL_CONNECTED){
  resetConnection();WiFi.reconnect();waitMs=15000;return;
 }
 if(!getLocalTime(&t,2000)){Serial.println("Waiting for network time");waitMs=1000;return;}
 const bool confirming=ack.length()>0;
 int raw=analogRead(34)/4,soil=100-raw*100/1023;
 String body=String("{\"profile\":\"PUMP_VALVE\",\"reading\":{\"temperature\":null,\"humidity\":null,\"soil\":")+soil+",\"raw\":"+raw+"},\"relays\":[false,false],\"rtc_valid\":false,\"ready\":";
 body+=confirming?"false":"true";
 if(ack.length())body+=String(",\"ack\":{\"id\":\"")+ack+"\",\"status\":\""+(ok?"completed":"failed")+"\"}";
 body+="}";reply="";overflowed=false;
 esp_http_client_config_t cfg={};
 cfg.url="https://smart-watering-mvp.vercel.app/api/device/sync";
 cfg.crt_bundle_attach=esp_crt_bundle_attach;cfg.event_handler=collect;
 cfg.timeout_ms=8000;cfg.disable_auto_redirect=true;
 if(!client)client=esp_http_client_init(&cfg);
 auto h=client;
 if(!h){retrySync(0);return;}
 esp_http_client_set_method(h,HTTP_METHOD_POST);
 esp_http_client_set_header(h,"Content-Type","application/json");
 esp_http_client_set_header(h,"X-Device-Id","wokwi-001");
 esp_http_client_set_header(h,"X-Device-Token",token.c_str());
 esp_http_client_set_post_field(h,body.c_str(),body.length());
 unsigned long start=millis();auto err=esp_http_client_perform(h);
 int status=esp_http_client_get_status_code(h);
 Serial.printf("Soil %d%% HTTP %d %s\n",soil,status,esp_err_to_name(err));
 if(err||status!=200||overflowed){retrySync(status);return;}
 auto doc=cJSON_Parse(reply.c_str());
 auto cmd=field(doc,"command");
 if(val(doc,"profile")!="PUMP_VALVE" || !cJSON_IsArray(field(doc,"schedules")) ||
    !(cJSON_IsNull(cmd)||(!confirming && cJSON_IsObject(cmd)))){
  cJSON_Delete(doc);retrySync(0);return;
 }
 retryMs=1000;waitMs=4000;
 if(confirming){
  Serial.println("ACK sync OK");ack="";cJSON_Delete(doc);return;
 }
 char minute[25];getLocalTime(&t);strftime(minute,sizeof(minute),"%Y-%m-%d %H:%M",&t);
 if(cJSON_IsObject(cmd)){
  ack=val(cmd,"id");int sec=num(cmd,"duration");int ttl=num(cmd,"ttl_ms");
  if(ack.length()!=36){ack="";cJSON_Delete(doc);retrySync(0);return;}
  waitMs=0;
  if(ack==previousId){ok=previousResult;cJSON_Delete(doc);return;}
  ok=ttl>0 && millis()-start<(unsigned long)ttl && num(cmd,"channel")==1;
  if(val(cmd,"action")=="start" && ok && sec>=1 && sec<=30)water(sec);
  else ok=ok && val(cmd,"action")=="stop";
  previousId=ack;previousResult=ok;lastMinute=minute;
 }else if(lastMinute!=minute){
  cJSON *s,*d;
  cJSON_ArrayForEach(s,field(doc,"schedules")){
   int sec=num(s,"duration");bool today=false;
   cJSON_ArrayForEach(d,field(s,"days"))if(d->valueint==t.tm_wday)today=true;
   if(today && cJSON_IsTrue(field(s,"enabled")) && num(s,"channel")==1 && val(s,"time")==String(minute+11) && sec>=1 && sec<=30){lastMinute=minute;Serial.println("Schedule");water(sec);break;}
  }
 }
 cJSON_Delete(doc);
}
