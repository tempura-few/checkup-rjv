# mis-sender — ตัวส่งข้อมูลตรวจสุขภาพออกจาก รพ. (ราชเวช)

สคริปต์ฝั่งโรงพยาบาล: ดึงคิว + ผลแลปจาก MIS (DataSoft) ใน LAN แล้ว **push ออก**มาที่ระบบรายงาน
ผ่าน `POST /api/ingest` (กันด้วย token) — รพ. เป็นคนคุมประตูข้อมูลเอง ไม่ต้องเปิด LAN ให้ภายนอกยิงเข้า

## การติดตั้ง (เครื่องใน LAN ของ รพ.)

```bash
mkdir /opt/mis-sender && cd /opt/mis-sender
# คัดลอก send.mjs มาวาง
npm init -y && npm install mysql2   # เฉพาะกรณี SOURCE=mysql
```

ตั้งค่า environment:

| ตัวแปร | ค่าเริ่มต้น | ความหมาย |
|---|---|---|
| `TARGET_URL` | `http://localhost:3000/api/ingest` | ที่อยู่ระบบรายงาน (production: HTTPS ผ่าน VPN/tunnel) |
| `INGEST_TOKEN` | `RAJAVEJ-DEMO-TOKEN` | token ร่วมสองฝั่ง — เปลี่ยนก่อนขึ้นจริง |
| `SOURCE` | `mock` | `mock` = ข้อมูลตัวอย่าง, `mysql` = ดึง MIS ตรง |
| `DB_HOST/DB_USER/DB_PASS/DB_NAME` | — | read-only user ของ MIS |
| `HOSPITAL_NAME` | `รพ.ราชเวช เชียงใหม่` | กำกับต้นทางใน log/inbox |

## ตั้งรอบส่ง (cron)

```cron
*/5 * * * * cd /opt/mis-sender && /usr/bin/node send.mjs >> /var/log/mis-sender.log 2>&1
```

## กลไกกันส่งซ้ำ

- ฝั่ง sender (โหมด mysql): อัพเดต `visit.exported_at` หลังส่งสำเร็จ
- ฝั่งรับ (`/api/ingest`): ข้าม `id` ที่อยู่ใน inbox แล้ว
- ฝั่ง sync (Dashboard): ข้าม TXN ที่มีในคิวแล้ว

## ทดสอบโดยไม่แตะ MIS

```bash
node send.mjs                      # SOURCE=mock ส่ง 2 คิวตัวอย่าง
curl http://localhost:3000/api/ingest   # ดูสถานะ inbox
# แล้วกด Sync ที่ Dashboard → คิวจาก Rajvej เข้าระบบ
```

## เช็คลิสต์ก่อนใช้จริงกับ DataSoft

1. ขอ schema จริง (ชื่อตาราง visit/patient/lab_result + โค้ดคลินิกตรวจสุขภาพ)
2. ขอ read-only DB user จำกัดเฉพาะตารางที่อ่าน
3. ทดสอบ mapping หน่วย/ค่าอ้างอิง ผ่านหน้า Master Data + Mapping ก่อนเปิดใช้
4. เปลี่ยน token, บังคับ HTTPS, whitelist IP ปลายทาง
5. นัดแผนสำรอง: MIS ล่ม → sender log ค้างไว้ ส่งชดเชยรอบถัดไป (idempotent อยู่แล้ว)
