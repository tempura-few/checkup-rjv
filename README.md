# ราชเวช — ระบบรายงานผลตรวจสุขภาพ (Prototype)

Web prototype สำหรับระบบออกรายงานผลตรวจสุขภาพ สร้างจาก requirement notes
โดยใช้ **Next.js 16 (App Router) + Tailwind CSS v4 + TypeScript**
ข้อมูลทั้งหมดเป็น **ข้อมูลสมมติ (Assumption)** ยังไม่ต่อ MIS จริง

## รันบนเครื่องทดสอบ

ใช้ Node.js 22.12 ขึ้นไปและ Docker Compose จากนั้นรันในโฟลเดอร์ที่ clone มา

```bash
npm ci
docker compose up -d --wait db
```

สร้าง `.env` สำหรับฐานข้อมูลทดสอบของเครื่องนี้

```dotenv
DATABASE_URL=postgresql://checkup:checkup@localhost:5432/checkup
AUTH_SECRET=<ค่าที่ได้จาก openssl rand -base64 32>
MIS_SOURCE=mock
```

ตั้งค่าฐานข้อมูล แล้วเปิด [http://localhost:3000](http://localhost:3000)

```bash
npx prisma generate --config prisma7.config.ts
npx prisma migrate deploy --config prisma7.config.ts
npx prisma db seed --config prisma7.config.ts
npm run build
npm start
```

ใช้คำสั่ง seed กับฐานข้อมูลทดสอบใหม่ เพราะคำสั่งนี้ล้างและสร้างข้อมูลตั้งต้นใหม่
ชุดคำสั่งนี้ปิด Fast Refresh สำหรับการทดสอบผ่านเบราว์เซอร์ ใช้ `npm run dev` เมื่อต้องการแก้โค้ดและดูผลทันที

### ลองจับคู่ชุดตรวจ

1. เข้าระบบด้วย `admin` / `admin123` แล้วเปิดหน้า **จับคู่ชุดตรวจ** (`/preo-map`)
2. ค้นหารหัส `CU-STANDARD` จะเห็นชื่อ **Standard (12 รายการ)** และรายการแล็บ 8 รายการที่สั่งในชุดพร้อมหน่วยวัด
3. เลือก **ชุดตรวจสุขภาพ** แล้วกด **บันทึกการจับคู่** จะเลือกหัวข้อผลสรุปตอนนี้หรือเพิ่มภายหลังก็ได้
4. เปิด **คลังรายการตรวจ** (`/items`) ฐานที่เพิ่ง seed จะมี Hemoglobin, WBC และ Platelet เพิ่มเข้ามา 3 รายการ เมื่อบันทึกซ้ำ ระบบใช้รายการเดิม

ตัวอย่าง `CU-STANDARD` ใช้ข้อมูล MIS จำลองที่มากับโค้ด จึงทดสอบได้จาก repo โดยไม่ต้องมีไฟล์ RVJ หรือเชื่อม MIS โรงพยาบาล

## โครงสร้างหน้าเว็บ

### ฝั่งเจ้าหน้าที่ (มี sidebar)

> **หมายเหตุ flow:** การลงทะเบียน HN + TXN เกิดที่**ฝั่ง รพ. (MIS)** ตั้งแต่คนไข้เช็คอิน —
> ระบบเราไม่มีหน้าลงทะเบียน คิววันนี้**อ่านสดจาก MIS** (อ่านอย่างเดียว) — ดูหัวข้อ "เชื่อม MIS"

| หน้า | URL | ทำอะไร |
|---|---|---|
| Dashboard | `/` | ภาพรวม + **สถานะคิววันนี้ใน MIS (สด)** · รายวันนี้, รอดำเนินการ, แยกตาม Package, สถานะทุกขั้นตอน |
| ตั้งค่า Mapping MIS | `/mapping` | **โครงสร้างการดึงค่าจาก MIS**: วิธีเชื่อม (MySQL/API/ไฟล์), mapping รายการตรวจ→table/column, เกณฑ์ปกติ, โครงสร้าง package, preview query + preview ผลลัพธ์ — ตอนเริ่มใบประเมินใช้ config นี้ทาบลงบนผลดิบ |
| คิวงาน | `/process` | ตารางแท็บตามขั้น (รอ Checklist / รอแพทย์ / รอออก PDF / รอผล MIS / เสร็จแล้ว) · ค้นหา, กรองบริษัท/แพ็กเกจ/วันที่, ทำเป็นชุด · คิวก่อนเริ่มใบประเมินอ่านสดจาก MIS |
| แพทย์รีวิวผล | `/review/[id]` | หมอ**login ด้วยบัญชีตัวเอง**แล้วเปิดดูค่าผลจริงทีละรายการ, ติกรับทราบรายการผิดปกติครบ, ใส่ความเห็น (พิมพ์ลงรายงาน), ลายเซ็นดึงจาก Master Data อัตโนมัติ — **ครบก่อนจึงออกรายงานได้** (ไม่ login = อ่านอย่างเดียว) |
| Login แพทย์ | `/login` | เข้าด้วย username/password จาก Master Data แท็บแพทย์ (ทดลอง: `sakda` / `1234`) → เข้าแล้วไปหน้า "งานของฉัน" |
| งานของฉัน (แพทย์) | `/mywork` | แพทย์เห็น**เฉพาะ** (1) คิวที่รอตนตรวจทาน (2) ผลที่ตนเคยอนุมัติ — หน้า Process/รายงานรายบุคคลก็ถูกกรองตามตัวตนที่ login และเมนูฝั่ง staff (Dashboard/Master/Mapping/บริษัท) ถูกซ่อน |
| Checklist e-doc | `/checklist/[id]` | **checkbox กดเช็คได้จริง** (บันทึกในระบบ) + **e-sign เจ้าหน้าที่/แพทย์** เขียนบนจอ — หมอเซ็นแล้ว status เด้งเป็น "หมอเซ็นอนุมัติ" อัตโนมัติ + พิมพ์ A4 ได้ |
| รายงานรายบุคคล | `/report/[id]` | รายงานผลตรวจเต็มรูปแบบ พร้อม **ลายเซ็น e-sign ของแพทย์** — ปุ่มพิมพ์/บันทึกเป็น **PDF แก้ไขไม่ได้** |
| รายการรายงาน | `/report` | ค้นหา HN/ชื่อ/TXN/บริษัท + รายงานย้อนหลัง |
| รายงานบริษัท | `/company` | รายชื่อพนักงาน + Overall summary → **Export Excel** (sheet Persons + Summary) |

> **ไม่มีพอร์ทัลให้คนไข้เข้าดูผลเอง** — ระบบใช้ภายใน รพ. เท่านั้น
> รายงานส่งถึงคนไข้ผ่านเจ้าหน้าที่ (พิมพ์ / ส่งไฟล์ PDF)

## Assumptions (สมมติฐานจากโน้ต requirement)

1. **HN** = เลขประจำตัวลูกค้า, **TXN** = เลขลำดับรายการตรวจในวันนั้น (reset ทุกวัน)
   คู่ (date, TXN, HN) คือ key ของหนึ่งรอบการตรวจ
2. รายการตรวจจัดกลุ่มเป็น 3 Package: A เบื้องต้น / B มาตรฐาน / C ผู้บริหาร
   (กลุ่ม lab: CBC, FBS, HbA1c, Lipid, LFT, Renal, UA, Urine, CXR, US Abdomen)
3. Process: `คิวสดจาก MIS → เริ่มใบประเมิน (ดึงผลมาเก็บ) → Checklist e-doc
   (เจ้าหน้าที่ checkbox + e-sign) → แพทย์รีวิวผลค่าจริง + e-sign (/review) → ออกรายงาน PDF`
   — รายงานจะมี watermark DRAFT
   จนกว่าหมอจะเซ็น; ลายเซ็นเป็นภาพวาดบน canvas (เซฟเป็น PNG ฝังในรายงาน)
4. รายงานบุคคลออกผ่าน print dialog ("บันทึกเป็น PDF") = ไฟล์ PDF อ่านอย่างเดียว
   แก้ไขเนื้อหาไม่ได้ (ตอบโจทย์ "ไม่อยากให้ Editable") + แนบคลื่น EKG เป็นภาพ
5. รายงานบริษัท = ตารางรายชื่อ + summary ภาพรวม export เป็น Excel (xlsx) 2 sheets
6. EKG ใน prototype เป็น SVG จำลอง — ของจริงจะเป็นไฟล์ภาพจากเครื่องตรวจ
7. ไม่มีพอร์ทัลลูกค้า — ระบบเปิดเฉพาะใน LAN/VPN ของ รพ. ไม่ต้องเปิดออก internet
8. แบรนด์บนหัวรายงานและหน้าระบบ = "ราชเวช" (ตามผู้ใช้กำหนด — เปลี่ยนได้ที่ `app/layout.tsx`
   และ `components/ReportSheet.tsx`)
9. ข้อมูล state เก็บใน localStorage (`checkup_txns_v1`) — refresh แล้วไม่หาย
   (รวมถึง checkbox/e-sign ที่ทำไว้) ลบ key นี้เพื่อ reset ข้อมูลสมมติ

## เชื่อม MIS (อ่านสด · อ่านอย่างเดียว · ใน LAN ของ รพ.)

ระบบติดตั้งใน LAN ของโรงพยาบาลและ**อ่านตารางของ MISW ตรง ๆ แบบอ่านอย่างเดียว** (MySQL 5.0, tis620 — ความหมายแต่ละช่องดู `docs/misw-data-dictionary.md`) —
ไม่ sync เก็บทุกอย่าง จะดึงผลมาเก็บในระบบเราก็ต่อเมื่อเจ้าหน้าที่ **เริ่มใบประเมิน** เท่านั้น

| ขั้น | ข้อมูลมาจาก |
|---|---|
| คิววันนี้ (รอผล / ผลครบรอเริ่ม) | **MIS สด** — `GET /api/mis/queue` (cache ฝั่ง server 30 วิ, หน้าเว็บถามซ้ำทุก 30 วิ) |
| กด "เริ่มใบประเมิน" | ดึงผลชุดเต็ม `GET /api/mis/results?vn=` → เก็บเป็น **snapshot** + hash + เวลา |
| Checklist → แพทย์รีวิว | ใช้ snapshot ในระบบเรา |
| **ก่อนแพทย์เซ็น** (เปิดหน้า + ตอนกดเซ็น) | เทียบ hash กับ MIS อีกรอบ — ถ้าค่าเปลี่ยน **บล็อกการเซ็น** แสดงค่าที่ต่าง ให้กด "ใช้ค่าล่าสุดจาก MIS" แล้วรับทราบใหม่ |
| ออกรายงานแล้ว / ย้อนหลัง | ข้อมูลในระบบเราเท่านั้น ไม่ query MIS |

ถ้า MIS ล่ม: คิวที่ยังไม่เริ่มจะไม่แสดง (มีแถบเตือน) แต่งานที่เริ่มใบประเมินแล้วทำต่อได้ปกติ;
หน้าแพทย์จะเตือนว่าเทียบค่าไม่ได้แต่ยังอนุมัติได้

### ตั้งค่า (`.env`)

```bash
MIS_SOURCE=mysql          # ไม่ตั้ง = ใช้ MIS จำลอง (lib/mis/mock.ts)
MIS_DB_HOST=10.0.20.15    # read replica ของ MISW (ถ้ามี)
MIS_DB_PORT=3306
MIS_DB_NAME=mis
MIS_DB_USER=report_ro
MIS_DB_PASS=...
# MIS_DB_CHARSET=TIS620_THAI_CI   # ค่าเริ่มต้นให้ server แปลง tis620 → utf8 · ลองตัวนี้ถ้าภาษาไทยเพี้ยน
# MIS_CHECKUP_COMEFOR=...         # กรองเฉพาะ reg.comefor ตรวจสุขภาพ (รอรหัสจาก tbllu)
# MIS_CHECKUP_ROOM=...            # กรองเฉพาะ reg.room ห้อง Check up
```

### อ่านจากตารางไหน (`lib/mis/mysql.ts` + ตัวแปลง `lib/mis/misw.ts`)

| ข้อมูล | ตาราง MISW |
|---|---|
| คิวรายวัน | `reg` (วันที่ = `reg.date`) + ชื่อบริษัท `mis.comp` · เฉพาะ visit ที่มีชุด order ใน `preord_ad` |
| แพ็กเกจ | `preord_ad.txn` → `preo.code` (visit มีหลายชุด = เลือกชุดแรกที่สั่ง) |
| รายการในชุดตรวจ | `preord.txn` → `preo.txn` แล้วอ่านรายการแล็บจาก `preord.lst` และเติมรายละเอียดจาก `labx` |
| Vital signs | `reg.wt`, `reg.under` (ส่วนสูง), `reg.bp`/`bp2`, `reg.pulse`/`pulse2` (รอบ 2 ใช้ก่อนถ้ามีค่า) · BMI คำนวณเอง |
| ผลแลป | `lab.lst` / `lab.rep` แยกด้วย `;` จับคู่ตามลำดับ → หน่วย + ค่าปกติตามเพศจาก `labx` (`title` = `lab.code`, `code` = รายการย่อย, `cancel = 0`) |
| ชื่อรายการ | ตัวเชื่อมส่ง**ตำแหน่งต้นทาง**มา (`reg.wt`, `lab.L01:BUN`) แล้วหน้าเว็บแปลงเป็นชื่อในรายงานตาม **หน้า Mapping ③** (ตาราง MISW + ช่อง/รหัส) — แอดมินแก้รหัสแลปเองได้ ไม่ต้องแก้โค้ด · รหัสย่อยแลปตั้งต้นยังเป็นค่าเดา ต้องเทียบกับ `labx.code` จริง |

คีย์: ในระบบเรา `vn` = `reg.txn` (ไม่ซ้ำ ใช้ดึงผล) และเลขคิว = `reg.vn` (ลำดับในวัน `001`)
· ผลครบ = ทุกรายการย่อยใน `lab.lst` มีค่า (ตาราง `lab` ไม่มีสถานะ "reported")

**สิ่งที่ขอจาก IT:** user ที่ `GRANT SELECT` ได้แค่ `reg, mis, lab, labx, preord_ad, preord, preo` (บน replica ถ้ามี)
และโครงสร้างตาราง `lis`, `radlbl`, `doc`, `tbllu` — ยังทำไม่ได้: สถานะ reported, ผลอ่าน X-ray, ชื่อแพทย์, กรองเฉพาะห้องตรวจสุขภาพ

```sql
CREATE USER 'report_ro'@'<ip เครื่องระบบรายงาน>' IDENTIFIED BY '...';
GRANT SELECT ON mis.reg       TO 'report_ro'@'<ip>';
GRANT SELECT ON mis.mis       TO 'report_ro'@'<ip>';
GRANT SELECT ON mis.lab       TO 'report_ro'@'<ip>';
GRANT SELECT ON mis.labx      TO 'report_ro'@'<ip>';
GRANT SELECT ON mis.preord_ad TO 'report_ro'@'<ip>';
GRANT SELECT ON mis.preord    TO 'report_ro'@'<ip>';
GRANT SELECT ON mis.preo      TO 'report_ro'@'<ip>';
```

### ผลครบหรือยัง + ผลที่ออกช้า

- ระบบ**ตรวจเองว่าผลครบ**โดยเทียบรายการในแพ็กเกจ (หน้า Mapping ④) กับรายการที่ MIS มีผลแล้ว —
  ไม่เชื่อสถานะ "ครบ" จาก MIS อย่างเดียว · ถ้า MIS แจ้งครบแต่ขาด คิวจะขึ้นเตือนสีแดง
- รายการที่ติ๊ก **"ตามมาทีหลังได้"** ในหน้า Mapping ③ (ค่าตั้งต้น: Pap smear, Mammogram)
  ไม่ต้องรอ — เริ่มใบประเมินได้เลย รายงานฉบับแรกขึ้น "รอผล"
- แพทย์อนุมัติ **ฉบับแรก** ได้ทั้งที่ยังรอผล → เมื่อผลมาถึง (ระบบถาม MIS ทุก 60 วิ) เคสกลับเข้าแท็บ
  "รอแพทย์" พร้อมป้าย "รอแพทย์เซ็นฉบับเพิ่มเติม" → แพทย์อนุมัติ **ฉบับเพิ่มเติม** แยก (มี e-sign ของตัวเอง)

### ทดสอบด้วย MIS จำลอง

MIS จำลองมีคิววันนี้ 14 ราย: TXN 1–10 ผลแลปครบ, TXN 11–14 ทยอยครบทีละรายทุก 2 นาที,
**TXN 6 (Rose Gold)** รอผล Pap smear, **TXN 13** MIS แจ้งครบแต่ไม่มี Uric Acid
ทดสอบได้ผ่าน endpoint (dev + ADMIN เท่านั้น):

```js
// LIS แก้ค่าหลังเราดึงไป → หน้าแพทย์บล็อกการเซ็น
fetch("/api/mis/mock-amend", { method: "POST", body: JSON.stringify({ vn: "VN20261122003" }) })
// ผลที่ออกช้ามาถึง → ฉบับเพิ่มเติม
fetch("/api/mis/mock-amend", { method: "POST", body: JSON.stringify({ vn: "VN20261122006", action: "arrive" }) })
```

## คำถามเปิด (ยังไม่มีคำตอบในโน้ต)

- **HN พวกนี้มี organize id ไหม?** — mock ให้บางคนมี บางคนไม่มี (แสดงในหัวรายงาน)
  ถ้า MIS มีจริงต้องดึงมาใช้เชื่อม HN ↔ บริษัท แทนการจับคู่เอง
- **"mus sys" คือระบบอะไร** และต่อด้วยวิธีไหน (API / query DB / import ไฟล์)
- แพทย์เซ็นแบบดิจิทัล (digital signature) หรือเซ็นบนกระดาษหลังพิมพ์
- ต้องเก็บ audit log การออกรายงาน / สิทธิ์ผู้ใช้ (บทบาท เจ้าหน้าที่/แพทย์/แอดมิน) หรือไม่

## โครงหลัก ๆ ของโค้ด

```
lib/data.ts         types + mock data + ตัวสร้างผลตรวจสมมติ + EKG path + mockSignature
lib/store.tsx       React context: เริ่มใบประเมิน (snapshot)/advance/checkbox/e-sign (localStorage)
lib/mis/            ตัวอ่าน MIS ฝั่ง server: mock + MySQL view, cache, hash
lib/useMisQueue.ts  hook อ่านคิวสดจาก MIS (ทุก 30 วิ)
components/
  Nav.tsx           sidebar (ฝั่งเจ้าหน้าที่)
  SignPad.tsx       กระดาษลายเซ็น e-sign (canvas เขียนด้วยเมาส์/นิ้ว → PNG)
  ReportSheet.tsx   ตัวรายงานผลตรวจ แสดง e-sign แพทย์
app/(admin)/        หน้าเจ้าหน้าที่ (มี sidebar)
app/api/mis/        queue + results + received (อ่านสด ต้อง login) · mock-amend (dev)
docs/screens/       ภาพหน้าจอของแต่ละหน้า
```
