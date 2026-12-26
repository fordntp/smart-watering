#pragma once
enum class Layout { LOCKED, SINGLE_PUMP, PUMP_VALVE, DUAL_ZONE };
inline const char* layoutName(Layout l){
 switch(l){
 case Layout::SINGLE_PUMP:return "SINGLE_PUMP";
 case Layout::PUMP_VALVE:return "PUMP_VALVE";
 case Layout::DUAL_ZONE:return "DUAL_ZONE";
 default:return "LOCKED";
 }
}
inline bool permits(Layout l,int channel){
 return (channel==1 && (l==Layout::SINGLE_PUMP || l==Layout::PUMP_VALVE || l==Layout::DUAL_ZONE))
     || (channel==2 && l==Layout::DUAL_ZONE);
}
// Logical output 1 = pump, 2 = valve for a paired system. No valve feedback.
struct Outputs { bool one,two; };
inline Outputs outputs(Layout l,int channel,unsigned long elapsed,unsigned long duration,unsigned long lead,unsigned long tail){
 if(!permits(l,channel)||duration==0||duration>30000)return {false,false};
 if(l==Layout::PUMP_VALVE)
   return {elapsed>=lead && elapsed<lead+duration,elapsed<lead+duration+tail};
 return {channel==1 && elapsed<duration,channel==2 && elapsed<duration};
}
