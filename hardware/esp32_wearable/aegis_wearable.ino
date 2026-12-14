/*
 * AEGIS AI - ESP32 Wearable Prototype Firmware
 * Sensors: MPU6050 (I2C), LDR Light Sensor (ADC), Physical SOS Button (GPIO), GPS (UART), SIM800L GSM (optional)
 *
 * Replace WIFI_SSID, WIFI_PASSWORD, BACKEND_HOST, DEVICE_UID, and DEVICE_API_KEY before flashing.
 */

#include <WiFi.h>
#include <HTTPClient.h>
#include <Wire.h>

const char* WIFI_SSID = "YOUR_WIFI_SSID";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";
const char* BACKEND_BASE = "http://192.168.1.100:8000/api/v1";
const char* DEVICE_UID = "ESP32-AEGIS-001";
const char* DEVICE_API_KEY = "PASTE_DEVICE_API_KEY_HERE";

const int SOS_BUTTON_PIN = 14;
const int LDR_ADC_PIN = 34;

unsigned long lastTelemetryMs = 0;
const unsigned long TELEMETRY_INTERVAL_MS = 10000;

void setup() {
  Serial.begin(115200);
  pinMode(SOS_BUTTON_PIN, INPUT_PULLUP);
  Wire.begin();

  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("Connecting WiFi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\nWiFi connected.");
}

void postJson(const String& url, const String& payload) {
  if (WiFi.status() != WL_CONNECTED) return;
  HTTPClient http;
  http.begin(url);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Device-Key", DEVICE_API_KEY);
  int code = http.POST(payload);
  Serial.printf("POST %s -> HTTP %d\n", url.c_str(), code);
  http.end();
}

void loop() {
  bool sosPressed = (digitalRead(SOS_BUTTON_PIN) == LOW);

  if (sosPressed) {
    String sosUrl = String(BACKEND_BASE) + "/sos/esp32-trigger";
    String body = String("{\"device_uid\":\"") + DEVICE_UID +
                  "\",\"emergency_type\":\"Wearable Physical SOS\",\"notes\":\"Physical button pressed\"}";
    postJson(sosUrl, body);
    delay(3000); // debounce
  }

  unsigned long now = millis();
  if (now - lastTelemetryMs >= TELEMETRY_INTERVAL_MS) {
    lastTelemetryMs = now;
    int ldrRaw = analogRead(LDR_ADC_PIN);
    float approxLux = (ldrRaw / 4095.0f) * 500.0f;

    // Replace ax, ay, az with real MPU6050 Wire reads when MPU6050 library is attached
    float ax = 0.0f, ay = 0.0f, az = 9.81f;

    String telUrl = String(BACKEND_BASE) + "/iot/telemetry";
    String body = String("{\"device_uid\":\"") + DEVICE_UID +
                  "\",\"accel_x\":" + String(ax, 2) +
                  ",\"accel_y\":" + String(ay, 2) +
                  ",\"accel_z\":" + String(az, 2) +
                  ",\"ldr_lux\":" + String(approxLux, 1) +
                  ",\"sos_button_pressed\":" + (sosPressed ? "true" : "false") +
                  ",\"is_demo_sample\":false}";
    postJson(telUrl, body);
  }
}
