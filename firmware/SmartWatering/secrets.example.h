#pragma once
#define WIFI_SSID "YOUR_WIFI_2_4GHZ"
#define WIFI_PASSWORD "YOUR_WIFI_PASSWORD"
#define API_URL "https://YOUR_APP.vercel.app/api/device/sync"
#define DEVICE_ID "watering-001"
#define DEVICE_TOKEN "64_HEX_DEVICE_TOKEN"
// Paste current trusted ROOT CA PEM for deployment host. Never use setInsecure().
static const char ROOT_CA[] PROGMEM = R"PEM(
-----BEGIN CERTIFICATE-----
REPLACE_WITH_ROOT_CA
-----END CERTIFICATE-----
)PEM";
