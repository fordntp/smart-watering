#pragma once
// Reference Watering_V02.ino: D1/D2 relay, D3 DHT, A0 moisture.
// These are NOT verified on the assembled machine. Keep all outputs disabled
// until actual wiring, safe relay state, voltage and emergency cutoff are verified.
constexpr bool HARDWARE_CONFIRMED = false;
constexpr int RELAY_1 = D1, RELAY_2 = D2, DHT_PIN = D3, SOIL_PIN = A0;
constexpr bool RELAY_ACTIVE_LOW = true; // original firmware assumption
constexpr int RTC_IO = -1, RTC_SCLK = -1, RTC_CE = -1; // DS1302: measure actual wiring
constexpr bool RTC_CONFIRMED = false;
constexpr int SOIL_DRY_RAW = -1, SOIL_WET_RAW = -1; // calibrate on actual sensor
constexpr unsigned long MAX_RUN_MS = 30000, POLL_MS = 4000;
constexpr unsigned long MIN_REST_MS = 5000;
