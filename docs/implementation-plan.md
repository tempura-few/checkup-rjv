# แผนงาน (PLAN ONLY — ยังไม่ลงมือทำ)
## ยก prototype → production อย่างปลอดภัย · cloud-only · งบขายขาด 80,000 ฿ · 8–12 สัปดาห์
อ้างอิง: docs/security-architecture.md (ตัวคุม), docs/pricing.md (ขอบเขต/เงื่อนไข)

---

## Phase 0 — เตรียมฐาน (สัปดาห์ 0–1) · 5 คน-วัน

| งาน | ผลส่งมอบ | เกณฑ์ผ่าน |
|---|---|---|
| เปิด cloud account **ชื่อ รพ.** · ไทยรีเจียน · จัด VPC 3 โซน (edge/app/data) | ผังเครือข่าย + IaC repo | edge เท่านั้นที่ public · DB ไม่มี public IP |
| ตั้ง secrets manager · CI/CD (build → scan → deploy) · 3 env (dev/stage/prod) | pipeline แรกรันผ่าน | dependency scan บล็อก critical/high |
| ขอจาก รพ.: MIS schema จริง, read-only DB user, ผู้ประสาน, หน้าต่างเปลี่ยน | เอกสาร schema + credential ใน secret store | ทดสอบ SELECT จาก sender host ได้ |
| ร่าง DPA + DPIA + privacy notice ให้ฝ่ายกฎหมาย รพ. | เอกสาร 3 ฉบับ | รพ. รับรองก่อน Phase 2 |

**Gate:** เครือข่าย+pipeline พร้อม · schema ในมือ · DPA ผ่านความเห็นชอบ → ไป Phase 1

## Phase 1 — ข้อมูล & ตัวตน (สัปดาห์ 1–4) · 25 คน-วัน

| งาน | ผลส่งมอบ | เกณฑ์ผ่าน |
|---|---|---|
| PostgreSQL schema: customers, transactions, results, signatures, packages/mapping master, **audit_log (append-only)** | migration + seed จาก prototype | ข้อมูล prototype ย้ายครบ ตรวจนับตรง |
| เลิก localStorage ทุกจุด → API + DB | store ชั้นใหม่ | refresh/คนละเครื่องเห็นข้อมูลเดียวกัน |
| RBAC + MFA: staff / แพทย์ / admin · session timeout 15 นาที | หน้า login + จัดการผู้ใช้ | ทดสอบข้ามบทบาท denied 100% |
| ลูกค้า: OTP login + opaque ID + mask PII ใน list | พอร์ทัลลูกค้า v2 | ไม่มี HN/ชื่อเต็มโผล่ใน URL หรือ list |
| audit log ทุก action ไหว: เปิดรายงาน/อนุมัติ/ส่งออก/แก้ master | query หน้าจอ admin | ทุก action มีแถว audit พร้อม actor+เวลา |

**Gate:** UAT ภายในทีมผ่าน · pentest เฉพาะส่วน auth พบ high = 0 → ไป Phase 2

## Phase 2 — ไปป์ไลน์ข้อมูลปลอดภัย (สัปดาห์ 4–7) · 20 คน-วัน

| งาน | ผลส่งมอบ | เกณฑ์ผ่าน |
|---|---|---|
| sender hardening: mTLS หรือ WireGuard tunnel · payload sign (HMAC/Ed25519) + nonce · คิวท้องถิ่น encrypt + purge ≤24 ชม. · รันเป็น service | ตัวส่ง v2 + คู่มือติดตั้งฝั่ง รพ. | ทดสอบ replay/ปลอม → reject 100% |
| ingest: schema validate + quarantine + rate limit ต่อ cert · idempotent | endpoint production | payload พิษเข้า quarantine ไม่ปนคิว |
| **heartbeat**: sender ส่งสัญญาณชีพ · cloud alert เมื่อเงียบ >2 ชม. ในเวลาทำการ | dashboard สถานะ sender | ดับ sender แล้ว alert ภายใน 2 ชม. |
| PDF สร้างฝั่ง server + hash ฝัง · e-sign เก็บตารางแยก (hash + timestamp) | รายงาน v2 | แก้ไขไฟล์แล้วตรวจ hash ไม่ผ่าน |
| Master/Mapping ย้ายลง DB (เลิก config ใน localStorage) | หน้า master v2 | แก้แล้วทุกโหนดเห็นตรงกัน |

**Gate:** ทดสอบ sender ดับ 48 ชม. → ข้อมูลไม่หาย ส่งชดเชยครบ · restore drill สำเร็จ → ไป Phase 3

## Phase 3 — รายงาน & พร้อมใช้งาน (สัปดาห์ 7–10) · 15 คน-วัน

| งาน | ผลส่งมอบ | เกณฑ์ผ่าน |
|---|---|---|
| รายงานบริษัท Excel + dashboard บนข้อมูล DB · สิทธิ์ตามบทบาท | หน้ารายงาน v2 | บริษัทเห็นเฉพาะตน · แพทย์เห็นเฉพาะงานตน |
| backup encrypt + immutable 30 วัน · **restore drill 1 ครั้ง** | runbook | RPO ≤24 ชม. / RTO ≤4 ชม. ตามทดสอบจริง |
| monitoring/alert ชุดเต็ม: login ผิดซ้ำ, export ผิดปกติ, quota, cert หมดอายุ | alert channel (LINE/email) | ทดสอบยิงเหตุแล้ว alert ถึง |
| คู่มือผู้ดูแล + training ≤4 ชม. + ส่งมอบ IaC/credential แล้วเพิกถอน access เรา | ชุดส่งมอบ | รพ. ทำเองได้ 1 รอบโดยเราดูอย่างเดียว |

**Gate:** UAT กับผู้ใช้จริงที่ รพ. ผ่าน · go/no-go กับผู้ประสาน → ไป Phase 4

## Phase 4 — Assurance & go-live (สัปดาห์ 10–12) · 10 คน-วัน

| งาน | ผลส่งมอบ | เกณฑ์ผ่าน |
|---|---|---|
| pentest ภายนอก+ภายใน (ผู้เสนอหรือ third-party ตามตกลง) | รายงาน + การแก้ | critical/high = 0 |
| ซ้อม breach plan 1 ครั้ง (จำลองรั่ว → แจ้งตาม 72 ชม.) | บันทึกการซ้อม | ครบขั้นตอนตามแผน |
| go-live: เปิด sender จริง · ปิดโหมด mock · เฝ้าระวังเข้มข้น 2 สัปดาห์ | ระบบผลิต | คิวไหลครบ ไม่มีการสูญหาย |
| เริ่มนับดูแล 6 เดือน · ส่งแผน MA หลังเดือนที่ 6 | เอกสารส่งมอบ | ลงนามรับมอบ |

**รวมแรง: ≈75 คน-วัน** (อยู่ในประมาณการ 120 คน-วันที่ใช้ตั้งงบ — เหลือ buffer 45 วันสำหรับ scope creep/ปัญหาหน้างาน)

---

## สิ่งที่ต้องตัดสินใจก่อนเริ่ม (เจ้าของโปรเจกต์ + รพ.)

1. **_tunnel:_** mTLS ตรง vs WireGuard site-to-site — ขึ้นกับอุปกรณ์เครือข่าย รพ. ที่มี
2. **_OTP provider:_** SMS เจ้าใด (ต้นทุน/ข้อความ) หรือ LINE OA
3. **_MFA:_** TOTP app (ฟรี) vs hardware key (แอดมิน)
4. **_cloud provider:_** เจ้าใดที่มีไทยรีเจียน + managed PG ที่ทีมถนัด
5. **_pentest:_** ทำเองในงบ หรือ third-party (บวก ~30–60k นอกงบ)
6. **_PDF verify QR:_** เข้าเฟสนี้หรือเฟส 2 (เอกสาร security ยกไปเฟส 2)

## นอกขอบเขตงบ 80k (เสนอเป็น MA/ส่วนเพิ่ม)

field-level encryption + KMS ต่อ tenant · SIEM · ISO 27001 · QR verify PDF · connector รพ. แห่งที่ 2 · feature ใหม่ทุกชนิด

## ความเสี่ยงหลัก & ทางรับ

| ความเสี่ยง | โอกาส | ทางรับ |
|---|---|---|
| vendor MIS เปลี่ยน schema กลางทาง | กลาง | quarantine + alert + Change Request (clause ในสัญญา) |
| ฝ่าย IT รพ. ไม่ให้สิทธิ์/เครื่องทันเวลา | กลาง | เกณฑ์ใน Gate Phase 0 · เลื่อน go-live ไม่เลื่อนงบ |
| scope creep จากผู้ใช้หน้างาน | สูง | ทุกคำขอนอกสเปค = CR · เพดานดูแล 10 ชม./เดือน |
| คนเดียวทำหลายบทบาท (bus factor) | กลาง | runbook + IaC + คู่ review ทุก phase |
