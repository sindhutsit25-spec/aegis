# AEGIS AI – Hardware Integration Guide (ESP32 Wearable)

## Components
- **ESP32 DevKit v1** (Wi-Fi + Bluetooth + UART/I2C/ADC)
- **MPU6050** (I2C SDA=GPIO21, SCL=GPIO22) — 3-axis accelerometer/gyroscope
- **LDR + 10kΩ Voltage Divider** (ADC GPIO34) — ambient street-light estimation
- **Momentary Push Button** (GPIO14 to GND, `INPUT_PULLUP`) — physical SOS trigger
- **NEO-6M GPS Module** (UART RX2=GPIO16, TX2=GPIO17) — satellite coordinates without internet
- **Optional SIM800L GSM Module** — cellular SMS fallback when Wi-Fi/mobile data is unavailable

## Backend Endpoints
1. **Telemetry Ingestion:** `POST /api/v1/iot/telemetry`
   - Header: `X-Device-Key: <device_api_key>`
   - Body:
     ```json
     {
       "device_uid": "ESP32-AEGIS-001",
       "accel_x": 0.4,
       "accel_y": 0.2,
       "accel_z": 9.81,
       "ldr_lux": 240.5,
       "battery_percent": 85.0,
       "sos_button_pressed": false,
       "latitude": 12.9716,
       "longitude": 77.5946,
       "is_demo_sample": false
     }
     ```
2. **Direct Physical SOS Trigger:** `POST /api/v1/sos/esp32-trigger`
   - Header: `X-Device-Key: <device_api_key>`

## Honest Hardware & Offline Limitations
- **GPS** operates via satellite signals without cellular data, though indoor/tunnel lock may fail.
- **SIM800L GSM/SMS** requires active cellular tower coverage and SIM balance.
- If neither Wi-Fi/cellular nor satellite connectivity is available, remote delivery cannot be guaranteed.
