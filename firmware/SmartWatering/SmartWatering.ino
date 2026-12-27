#include <ESP8266WiFi.h>
#include <ESP8266HTTPClient.h>
#include <WiFiClientSecureBearSSL.h>
#include <ArduinoJson.h>
#include <DHT.h>
#include <ThreeWire.h>
#include <RtcDS1302.h>
#include <LittleFS.h>
#include <time.h>
#include "config.h"
#include "secrets.h"

DHT dht(DHT_PIN,DHT11);
ThreeWire* rtcWire=nullptr;
RtcDS1302<ThreeWire>* rtc=nullptr;
BearSSL::X509List* ca=nullptr;
StaticJsonDocument<4096> schedules;
StaticJsonDocument<1024> runLedger;
String scheduleFile;
const char* schedulePath=nullptr;
bool matched=false, fsOK=false, active=false, rtcValid=false;
int activeChannel=0;
unsigned long activeSince=0,activeLength=0,lastPoll=0,lastStop=0,lastWifi=0;
String currentCommand="",ackId="",ackStatus="";
unsigned long pollDelay=POLL_MS,retryDelay=1000;
String previousId,previousResult;
float airTemp=NAN,airHumidity=NAN;
int soilRaw=-1;
const int relayPins[]={RELAY_1,RELAY_2};

bool pinsOK(){
 if(LAYOUT==Layout::LOCKED || !HARDWARE_CONFIRMED || !RTC_CONFIRMED) return false;
 int pins[]={RELAY_1,RELAY_2,DHT_PIN,RTC_IO,RTC_SCLK,RTC_CE};
 for(int i=0;i<6;i++){
  if(pins[i]<0||pins[i]>16||(pins[i]>=6&&pins[i]<=11))return false;
  for(int j=0;j<i;j++)if(pins[i]==pins[j])return false;
 }
 return true;
}
void writeRelay(int channel,bool on){
 if(LAYOUT==Layout::SINGLE_PUMP && channel==2)return;
 if(!pinsOK() || channel<1 || channel>2)return;
 digitalWrite(relayPins[channel-1],(on==RELAY_ACTIVE_LOW)?LOW:HIGH);
}
void off(){
 if(HARDWARE_CONFIRMED){writeRelay(1,false);writeRelay(2,false);}
 if(active){active=false;lastStop=millis();if(currentCommand.length()){pollDelay=0;ackId=currentCommand;ackStatus="completed";currentCommand="";}}
}
bool saveJson(const char* path,JsonDocument& data){
 if(!fsOK)return false;
 String tmp=String(path)+".tmp";
 File f=LittleFS.open(tmp,"w");if(!f)return false;
 size_t n=serializeJson(data,f);f.close();
 if(!n)return false;
 // LittleFS rename replaces destination atomically on supported core; failure disables scheduling.
 if(!LittleFS.rename(tmp,path)){LittleFS.remove(tmp);return false;}return true;
}
void loadJson(const char* path,JsonDocument& data){
 if(!fsOK||!LittleFS.exists(path))return;
 File f=LittleFS.open(path,"r");if(!f||deserializeJson(data,f)){data.clear();fsOK=false;}f.close();
}
void driveCycle(unsigned long elapsed){
 Outputs o=outputs(LAYOUT,activeChannel,elapsed,activeLength,VALVE_LEAD_MS,VALVE_TAIL_MS);
 if(!o.one&&!o.two){off();return;}
 writeRelay(1,o.one);writeRelay(2,o.two);
}
bool startRun(int channel,int seconds,const String& id){
 if(!pinsOK()||!fsOK||active||!permits(LAYOUT,channel)||seconds<1||seconds>30||millis()-lastStop<MIN_REST_MS)return false;
 off();activeChannel=channel;activeSince=millis();activeLength=min((unsigned long)seconds*1000,MAX_RUN_MS);
 currentCommand=id;active=true;driveCycle(0);return true;
}
void readSensors(){
 if(!pinsOK())return;
 airTemp=dht.readTemperature();airHumidity=dht.readHumidity();soilRaw=analogRead(SOIL_PIN);
}
bool readClock(RtcDateTime& now){
 if(!rtc||!rtc->IsDateTimeValid()||!rtc->GetIsRunning())return false;
 now=rtc->GetDateTime();
 return now.IsValid()&&now.Year()>=2026&&now.Year()<=2099;
}
void scheduleTick(){
 if(ackId.length()||!matched||!pinsOK()||!fsOK||active||millis()-lastStop<MIN_REST_MS)return;
 RtcDateTime n;rtcValid=readClock(n);if(!rtcValid)return;
 char hhmm[6];snprintf(hhmm,sizeof(hhmm),"%02u:%02u",n.Hour(),n.Minute());
 char day[11];snprintf(day,sizeof(day),"%04u-%02u-%02u",n.Year(),n.Month(),n.Day());
 for(JsonObject s:schedules.as<JsonArray>()){
  if(!(s["enabled"]|false)||strcmp(s["time"]|"",hhmm))continue;
  bool matches=false;for(int d:s["days"].as<JsonArray>())if(d==n.DayOfWeek())matches=true;
  const char* id=s["id"]|"";
  if(!matches||!strlen(id))continue;
  // Persist before actuation; never repeat a scheduled run on reboot on same day.
  if(runLedger["date"]!=day){runLedger.clear();runLedger["date"]=day;runLedger.createNestedArray("ids");}
  bool ran=false;for(const char* v:runLedger["ids"].as<JsonArray>())if(v&&strcmp(v,id)==0)ran=true;
  if(ran)continue;
  runLedger["ids"].as<JsonArray>().add(id);
  if(runLedger.overflowed()||!saveJson("/ledger.json",runLedger)){fsOK=false;return;}
  startRun(s["channel"]|0,s["duration"]|0,"");break;
 }
}
bool validSchedules(JsonVariant v){
 if(!v.is<JsonArray>()||v.size()>8)return false;
 for(JsonObject s:v.as<JsonArray>()){
  const char* id=s["id"]|"";const char* t=s["time"]|"";
  int ch=s["channel"]|0, sec=s["duration"]|0;
  if(!strlen(id)||strlen(id)>64||strlen(t)!=5||t[2]!=':'||!permits(LAYOUT,ch)||sec<1||sec>30||!s["enabled"].is<bool>()||!s["days"].is<JsonArray>())return false;
  if(!isdigit(t[0])||!isdigit(t[1])||!isdigit(t[3])||!isdigit(t[4])||atoi(t)>23||atoi(t+3)>59)return false;
  for(int d:s["days"].as<JsonArray>())if(d<0||d>6)return false;
 }
 return true;
}
void syncCloud(){
 if(active||WiFi.status()!=WL_CONNECTED||time(nullptr)<1700000000||!ca)return;
 // Until a validated response arrives, retain ACK and back off.
 pollDelay=retryDelay;
 retryDelay=retryDelay>=16000?30000:retryDelay*2;
 const bool confirming=ackId.length()>0;
 readSensors();RtcDateTime n;rtcValid=readClock(n);
 StaticJsonDocument<512> req;
 JsonObject reading=req.createNestedObject("reading");
 if(isnan(airTemp))reading["temperature"]=nullptr;else reading["temperature"]=airTemp;
 if(isnan(airHumidity))reading["humidity"]=nullptr;else reading["humidity"]=airHumidity;
 if(soilRaw<0)reading["raw"]=nullptr;else reading["raw"]=soilRaw;
 if(soilRaw>=0&&SOIL_DRY_RAW>=0&&SOIL_WET_RAW>=0&&SOIL_DRY_RAW!=SOIL_WET_RAW)
  reading["soil"]=constrain(100.0*(soilRaw-SOIL_DRY_RAW)/(SOIL_WET_RAW-SOIL_DRY_RAW),0.0,100.0);
 else reading["soil"]=nullptr;
 JsonArray states=req.createNestedArray("relays");states.add(false);states.add(false);
 req["profile"]=layoutName(LAYOUT);
 req["rtc_valid"]=rtcValid;req["ready"]=!confirming&&pinsOK()&&fsOK&&millis()-lastStop>=MIN_REST_MS;
 if(ackId.length()){JsonObject a=req.createNestedObject("ack");a["id"]=ackId;a["status"]=ackStatus;}
 String payload;serializeJson(req,payload);
 BearSSL::WiFiClientSecure client;client.setTrustAnchors(ca);client.setTimeout(3000);
 HTTPClient http;http.setTimeout(3000);http.setReuse(false);
 if(!http.begin(client,API_URL))return;
 http.addHeader("Content-Type","application/json");http.addHeader("X-Device-Id",DEVICE_ID);http.addHeader("X-Device-Token",DEVICE_TOKEN);
 unsigned long sent=millis();int status=http.POST(payload);String response=status==200?http.getString():"";http.end();
 Serial.printf("Cloud HTTP %d\n",status);if(status==409||status==401)matched=false;
 if(status==401||status==403||status==409||status==429)pollDelay=60000;
 if(status!=200)return;
 DynamicJsonDocument reply(6144);if(deserializeJson(reply,response))return;
 if(strcmp(reply["profile"]|"",layoutName(LAYOUT))){schedules.clear();fsOK=false;return;}
 if(!reply.containsKey("command")||(!reply["command"].isNull()&&(confirming||!reply["command"].is<JsonObject>())))return;
 if(!validSchedules(reply["schedules"])){matched=false;return;}
 matched=true;pollDelay=POLL_MS;retryDelay=1000;
 if(confirming){previousId=ackId;previousResult=ackStatus;ackId="";ackStatus="";Serial.println("ACK sync OK");}
 if(fsOK){
  String before,after;serializeJson(schedules,before);serializeJson(reply["schedules"],after);
  if(before!=after){schedules.set(reply["schedules"]);if(schedules.overflowed()||!saveJson(schedulePath,schedules))fsOK=false;}
 }
 JsonObject cmd=reply["command"];if(cmd.isNull())return;
 String id=cmd["id"]|"";String action=cmd["action"]|"";int ch=cmd["channel"]|0,sec=cmd["duration"]|0;
 unsigned long ttl=cmd["ttl_ms"]|0;
 if(id.length()!=36)return;
 pollDelay=0;
 if(id==previousId){ackId=id;ackStatus=previousResult;return;}
 if(millis()-sent>=ttl){ackId=id;ackStatus="failed";return;}
 if(action=="stop"){off();ackId=id;ackStatus="completed";}
 else if(action!="start"||!startRun(ch,sec,id)){ackId=id;ackStatus="failed";}
}
void setup(){
 Serial.begin(9600);
 // Do not drive any pin in default unconfirmed configuration.
 if(pinsOK()){
  for(int pin:relayPins){if(LAYOUT==Layout::SINGLE_PUMP && pin==RELAY_2)continue;digitalWrite(pin,RELAY_ACTIVE_LOW?HIGH:LOW);pinMode(pin,OUTPUT);}
  off();dht.begin();
 }
 LittleFSConfig fsConfig;fsConfig.setAutoFormat(false);LittleFS.setConfig(fsConfig);
 fsOK=LittleFS.begin(); // do not format on failure — inspect separately
 scheduleFile=String("/plan-")+layoutName(LAYOUT)+".json";schedulePath=scheduleFile.c_str();
 schedules.to<JsonArray>();loadJson(schedulePath,schedules);loadJson("/ledger.json",runLedger);
 if(!validSchedules(schedules.as<JsonVariant>()))fsOK=false;
 if(pinsOK()){
  rtcWire=new ThreeWire(RTC_IO,RTC_SCLK,RTC_CE);
  rtc=new RtcDS1302<ThreeWire>(*rtcWire);rtc->Begin();
  // Do not overwrite battery-backed RTC automatically; set Bangkok local time during commissioning.
 }
 ca=new BearSSL::X509List(ROOT_CA);
 WiFi.mode(WIFI_STA);WiFi.begin(WIFI_SSID,WIFI_PASSWORD);lastWifi=millis();
 configTime(0,0,"pool.ntp.org","time.nist.gov"); // TLS validation needs UTC epoch, RTC uses Bangkok local time.
 lastStop=millis();
 Serial.println("Smart Watering boot; no upload/test of original device performed.");
}
void loop(){
 unsigned long n=millis();
 // No network or filesystem calls during active watering. Local timer takes priority.
 if(active){driveCycle(n-activeSince);delay(1);return;}
 if(WiFi.status()!=WL_CONNECTED&&n-lastWifi>=15000){lastWifi=n;WiFi.reconnect();}
 scheduleTick();
 if(!active&&n-lastPoll>=pollDelay&&WiFi.status()==WL_CONNECTED&&ca&&time(nullptr)>=1700000000){syncCloud();lastPoll=millis();}
 delay(1);
}
