# Security Architecture — ระบบรายงานผลตรวจสุขภาพ (ราชเวช)
ขอบเขต: 2 ระบบ (mis-sender ฝั่ง รพ. + core บน cloud ไทย) · ข้อมูลสุขภาพ = ข้อมูลอ่อนไหว (PDPA ม.26)
หลักการ 5 ข้อ: **outbound-only · least privilege · defense in depth · assume breach (audit+monitor ทุกชั้น) · data minimization + retention**

---

## 1) ผังโซนและ trust boundary

```
┌────────────────────────── รพ.ราชเวช (LAN / intranet) ──────────────────────────┐
│ MIS DataSoft (MySQL)                                                            │
│   ▲ DB user แบบ read-only · GRANT SELECT เฉพาะตารางที่ใช้ · ไม่ให้ DDL/DML      │
│ [mis-sender] รันเป็น service account เฉพาะ                                      │
│   · host firewall: ออกได้เฉพาะ 443 ไป IP ของ edge · ปิด inbound ทั้งหมด         │
│   · credential อยู่ใน OS secret store (Windows DPAPI / Linux root-only file)    │
│     ไม่ฝังในสคริปต์/git · rotate ทุก 90 วัน                                      │
│   · คิวค้างท้องถิ่น = encrypt at rest + auto-purge หลังส่งสำเร็จ ≤24 ชม.         │
│   · payload เซ็น HMAC/Ed25519 + nonce + timestamp (กันปลอม/กัน replay)           │
└───────────────────────────────────┬─────────────────────────────────────────────┘
                                    │ TLS 1.3 + mTLS (client cert) · outbound ขาเดียว
                                    ▼
┌──────────────────────── CLOUD (ไทยรีเจียน · VPC เดียว · 3 โซน) ─────────────────────────┐
│ [EDGE public]  WAF + rate limit + DDoS shield                                          │
│   · /api/ingest: ตรวจ mTLS cert + token + signature + nonce · schema validate          │
│     · payload เกินขนาด/ผิดรูป → quarantine ไม่เข้าคิว · log ทุก attempt                 │
│   · customer portal: OTP login · session สั้น · opaque ID (ไม่มี HN ใน URL)             │
│ [APP private]  core app · RBAC (staff/แพทย์/แอดมิน) + MFA · audit log append-only       │
│   · PDF/EKG เก็บ object storage private · แจกด้วย presigned URL อายุ ≤5 นาที           │
│ [DATA private] PostgreSQL managed · encryption at rest · IAM auth · ไม่มี public IP    │
│ [OPS]          secrets manager · backup encrypt + restore drill รายไตรมาส              │
│                monitoring: sender heartbeat, login ผิดซ้ำ, export ผิดปกติ, alert 24/7  │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

## 2) ภัยคุกคาม → ตัวคุม (เรียงตามโอกาสเกิดจริงในงานนี้)

| ภัย | ตัวคุม |
|---|---|
| ข้อมูลรั่วจากเครื่อง sender ใน รพ. | ไม่เก็บ PHI ค้าง (purge ≤24 ชม.), encrypt คิวท้องถิ่น, full-disk encryption, EDR, จอ/พอร์ต USB lock |
| คนใน รพ. ดึงข้อมูลเกินหน้าที่ | DB user read-only เฉพาะตาราง, sender ไม่ interactive, log การ query |
| ปลอม payload เข้า ingest | mTLS + token + signature + nonce/timestamp (reject ถ้าอายุ >5 นาที), rate limit ต่อ cert |
| Token/cert รั่ว | secrets manager, rotate 90 วัน, revocation list, alert เมื่อ cert ใช้จาก IP แปลก |
| แอบดูรายงานคนอื่น (ฝั่ง staff/แพทย์) | RBAC + scope ตามบทบาท (แพทย์เห็นเฉพาะคิวตน+งานตน), audit log ทุกการเปิดรายงาน |
| บัญชีแพทย์ถูกใช้ร่วม/เดารหัส | MFA, lockout 5 ครั้ง, session timeout 15 นาที, ห้าม share account (audit รายคน) |
| ลูกค้าส่องผลคนอื่น | OTP login, opaque ID, rate limit OTP, ไม่แสดง HN/ชื่อเต็มใน list (mask) |
| PDF ถูกแก้ไข/สวมรอย | PDF สร้างฝั่ง server + hash ฝัง + QR ตรวจสอบย้อนกลับ (เฟส 2), ลายเซ็น e-sign เก็บ hash คู่ timestamp |
| Ransomware/ลบข้อมูล | backup encrypt แยก region/บัญชี, immutable backup 30 วัน, restore drill, least-privilege IAM |
| MIS เปลี่ยน schema/ส่งข้อมูลพิษ | schema validate + quarantine, mapping กลาง (Master Data), alert เมื่ออัตรา reject พุ่ง |
| Vendor/ซัพพลายเชน | dependency scan ใน CI, SBOM, สัญญา DPA กับผู้รับช่วง, ไม่ใช้ไลบรารีที่ทิ้งข้อมูลออกภายนอก (ฟอนต์/CDN/analytics) |
| เหตุรั่วไหล | breach plan: แจ้งผู้ควบคุม/สธ. ภายใน 72 ชม., template แจ้งเจ้าของข้อมูล, log forensics เก็บ ≥180 วัน |

## 3) AuthN/AuthZ matrix

| บทบาท | เข้าอะไร | กลไก |
|---|---|---|
| sender (machine) | POST /api/ingest เท่านั้น | mTLS cert + token + signature |
| staff | คิว, checklist, รายงานบริษัท, Master/Mapping | session + MFA · scope ทั้ง รพ. |
| แพทย์ | /mywork, review, รายงานที่ตนอนุมัติ | session + MFA · scope = งานตน |
| admin | ทุกอย่าง + audit log + จัดการผู้ใช้ | session + MFA · break-glass log |
| ลูกค้า | ผลของตนเองที่ issued แล้ว | OTP · session สั้น · mask PII |

## 4) การกุญแจ (keys & secrets)

- at rest: DB + object storage + backup = encryption ปกติของ managed service (AES-256)
- in transit: TLS 1.3 ทุกเส้น · ภายใน VPC ก็บังคับ TLS (ไม่ plaintext แม้ใน private)
- app-layer (เฟส 2): envelope encryption สนามอ่อนไหว (HN, ชื่อ, ผลบางรายการ) ด้วย KMS key แยกต่อ tenant
- secrets: ทุกตัวอยู่ใน secrets manager · ไม่มีใน code/git/env ไฟล์ · rotate อัตโนมัติ
- e-sign/PDF: เก็บ hash ของลายเซ็น+เวลาใน audit chain (กันปฏิเสธว่าไม่ได้เซ็น)

## 5) Retention & PDPA

| ข้อมูล | เก็บ | ทำลาย |
|---|---|---|
| ผลตรวจ/รายงาน | ตามอายุเวชระเบียนที่ รพ. กำหนด (ทั่วไป ≥5 ปี) | job ลบ + ใบรับรองการทำลาย |
| audit log | ≥180 วัน (แนะนำ 2 ปี) | rotate |
| คิวท้องถิ่น sender | ≤24 ชม. หลังส่งสำเร็จ | auto-purge |
| backup | 30 วัน immutable | expire อัตโนมัติ |
- DPIA ก่อน go-live · DPA ผู้ควบคุม/ผู้ประมวลผล · สิทธิเจ้าของข้อมูล (ขอดู/ลบ/โอน) มีหน้าจอ+SLA 30 วัน

## 6) เช็คลิสต์ "ต้องมี" ในงบ 80k (ไม่ตัดออกได้)

1. mTLS หรือ WireGuard tunnel sender→edge + token rotate
2. secrets manager + เอา credential ออกจากโค้ด
3. RBAC + MFA ทุกบทบาทคน · session timeout
4. audit log การเปิด/อนุมัติ/ส่งออก รายงาน (append-only)
5. WAF + rate limit + schema validate + quarantine ที่ ingest
6. encryption at rest ทุกที่ + backup encrypt + restore drill 1 ครั้งก่อนส่งมอบ
7. OTP หน้าลูกค้า + opaque ID + mask PII ใน list
8. monitoring: sender heartbeat + alert login ผิด/export ผิดปกติ
9. dependency scan ใน CI + ไม่เรียกทรัพยากรภายนอก (ฟอนต์/CDN/analytics)
10. breach plan + privacy notice + DPIA ฉบับร่าง

**เฟส 2 (เสนอเป็น MA/ส่วนเพิ่ม):** field-level encryption + KMS ต่อ tenant, PDF hash+QR verify, SIEM, pentest โดยบุคคลที่สาม, ISO 27001 gap assessment

## 7) ช่องว่าง prototype → production (ต้องปิดก่อน go-live)

| ปัจจุบัน (prototype) | เป้าหมาย |
|---|---|
| token คงที่ในโค้ด (`RAJAVEJ-DEMO-TOKEN`) | secrets manager + rotate + mTLS |
| state ใน localStorage | PostgreSQL + encryption at rest |
| admin ไม่มี login | RBAC + MFA (staff/แพทย์/admin) |
| ลูกค้า login HN+เบอร์ | OTP + rate limit + lockout |
| PDF ผ่าน print dialog | สร้างฝั่ง server + hash/QR |
| inbox เป็นไฟล์ JSON | queue table + quarantine + retry |
| ไม่มี audit log | append-only audit ทุก action ไหว |
| e-sign เก็บ dataURL ใน config | แยกตาราง signature + hash + timestamp |

## 8) เกณฑ์ผ่านก่อน go-live

- [ ] pentest (external + internal) พบ critical/high = 0
- [ ] restore drill สำเร็จภายใน RPO ≤24 ชม. / RTO ≤4 ชม.
- [ ] ทดสอบ sender ดับ 48 ชม. → ข้อมูลไม่หาย ส่งชดเชยครบ
- [ ] ทดสอบ replay/payload ปลอม → reject 100%
- [ ] ทดสอบสิทธิข้ามบทบาท (แพทย์เปิดงานคนอื่น, ลูกค้าเปิดผลคนอื่น) → denied 100%
- [ ] DPIA + DPA ลงนาม · privacy notice เผยแพร่
