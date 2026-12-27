"""Run the Wokwi sketch's actual response and retry branches with simulated I/O.
Requires g++ and libcjson.so.1 on Linux. No network, credentials or devices."""
from pathlib import Path
import subprocess, tempfile
src=(Path(__file__).resolve().parents[1]/'simulator/wokwi/sketch.ino').read_text()
code=r'''
#include <string>
#include <ctime>
#include <cassert>
#include <cstdio>
using String=std::string;
extern "C" {
struct cJSON {cJSON *next,*prev,*child;int type;char *valuestring;int valueint;};
cJSON *cJSON_GetObjectItemCaseSensitive(cJSON*,const char*),*cJSON_Parse(const char*);
char *cJSON_GetStringValue(cJSON*);
int cJSON_IsObject(cJSON*),cJSON_IsTrue(cJSON*),cJSON_IsNumber(cJSON*),cJSON_IsArray(cJSON*),cJSON_IsNull(cJSON*);
void cJSON_Delete(cJSON*);
}
#define cJSON_ArrayForEach(x,a) for(x=(a)?(a)->child:nullptr;x;x=x->next)
int n=0;
void water(int seconds){assert(seconds==2);n++;}
using esp_http_client_handle_t=void*;
void esp_http_client_cleanup(void*){}
unsigned long millis(){return 10;}
struct {void println(const char*){} void printf(const char*,...){} } Serial;
void getLocalTime(tm*){}
'''
code+=src[src.index('String token'):src.index('esp_err_t collect')]
code+=src[src.index('cJSON* field'):src.index('void loop')]
code+='void run(String reply,tm t={},int status=200,int err=0){bool confirming=ack.length();unsigned long start=0;\n'
code+=src[src.index(' if(err||status'):]
code+=r'''
int main(){
String id="12345678-1234-1234-1234-123456789012";
String start=R"({"profile":"PUMP_VALVE","schedules":[],"command":{"id":"12345678-1234-1234-1234-123456789012","action":"start","channel":1,"duration":2,"ttl_ms":3000}})";
String idle=R"({"profile":"PUMP_VALVE","schedules":[],"command":null})";
run(start);assert(n==1 && ok && ack==id && !waitMs);
for(int ms:{1000,2000,4000,8000,16000,30000,30000}){
 run("",{},0,1);assert(waitMs==ms && n==1 && ack==id && ok);
}
run("",{},401);assert(waitMs==60000 && ack==id);
run("",{},503);assert(ack==id);
run("{");run("{}");run(start);assert(ack==id && n==1);
run(idle);assert(ack.empty() && retryMs==1000);
run(start);assert(n==1 && ack==id && ok);
run(idle);
start[start.find("12345678")]='2';
start.replace(start.find("3000"),4,"1");
run(start);assert(!ok && n==1);
run(idle);
String json=R"({"profile":"PUMP_VALVE","command":null,"schedules":[{"time":"07:00","enabled":true,"days":[1],"duration":2,"channel":1}]})";
tm t={};t.tm_year=126;t.tm_mon=11;t.tm_mday=28;t.tm_hour=7;
run(json,t);assert(n==1);t.tm_wday=1;t.tm_min=1;run(json,t);assert(n==1);
t.tm_min=0;run(json,t);run(json,t);assert(n==2);
puts("PASS: retries, ACK retention, replay, expiry, schedules");
}
'''
with tempfile.TemporaryDirectory() as tmp:
    path=Path(tmp)/'retry.cpp'
    path.write_text(code)
    subprocess.run(['g++','-std=c++17',str(path),'-l:libcjson.so.1','-o',tmp+'/retry'],check=True)
    subprocess.run([tmp+'/retry'],check=True)
