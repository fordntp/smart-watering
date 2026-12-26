#include "../firmware/SmartWatering/profile.h"
#include <cassert>
int main(){
 for(int ch=0;ch<=3;ch++){
  assert(!permits(Layout::LOCKED,ch));
  assert(permits(Layout::SINGLE_PUMP,ch)==(ch==1));
  assert(permits(Layout::PUMP_VALVE,ch)==(ch==1));
  assert(permits(Layout::DUAL_ZONE,ch)==(ch==1||ch==2));
 }
 for(unsigned long t=0;t<=33000;t++){
  auto pair=outputs(Layout::PUMP_VALVE,1,t,30000,1000,1000);
  assert(pair.one==(t>=1000&&t<31000));assert(pair.two==(t<32000));
  auto single=outputs(Layout::SINGLE_PUMP,1,t,5000,0,0);
  assert(!single.two&&single.one==(t<5000));
  auto zone=outputs(Layout::DUAL_ZONE,2,t,5000,0,0);
  assert(!zone.one&&zone.two==(t<5000));
 }
}
