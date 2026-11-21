# ราชเวช — ระบบรายงานผลตรวจสุขภาพ (Prototype)

Web prototype สำหรับระบบออกรายงานผลตรวจสุขภาพ สร้างจาก requirement notes
โดยใช้ **Next.js 16 (App Router) + Tailwind CSS v4 + TypeScript**
ข้อมูลทั้งหมดเป็น **ข้อมูลสมมติ (Assumption)** ยังไม่ต่อ MIS จริง

## รันโปรเจกต์

```bash
npm install
npm run dev
# เปิด http://localhost:3000
```

## โครงสร้างหน้าเว็บ

### ฝั่งเจ้าหน้าที่ (มี sidebar)

> **หมายเหตุ flow:** การลงทะเบียน HN + TXN เกิดที่**ฝั่ง รพ. (MIS)** ตั้งแต่คนไข้เช็คอิน —
> ระบบเราไม่มีหน้าลงทะเบียน คิวทั้งหมดเข้าทาง **sync จาก MIS** เท่านั้น (ปุ่ม Sync บน Dashboard)

| หน้า | URL | ทำอะไร |
|---|---|---|
| Dashboard | `/` | ภาพรวม + ปุ่ม **Sync คิวจาก MIS** · รายวันนี้, รอดำเนินการ, แยกตาม Package, สถานะทุกขั้นตอน |
| ตั้งค่า Mapping MIS | `/mapping` | **โครงสร้างการดึงค่าจาก MIS**: วิธีเชื่อม (MySQL/API/ไฟล์), mapping รายการตรวจ→table/column, เกณฑ์ปกติ, โครงสร้าง package, preview query + preview ผลลัพธ์ — sync ใช้ config นี้ทาบลงบนผลดิบ |
| Process | `/process` | คิวงาน: รับคิวจาก MIS (sync) → ดึงผลตรวจ → Summary → Checklist e-doc (เจ้าหน้าที่) → **แพทย์รีวิวผล** → ออก PDF |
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
3. Process: `รับคิวจาก MIS (sync) → ดึงผลตรวจ → สร้าง Summary → Checklist e-doc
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

## การ sync ข้อมูลจาก intranet (MIS ใน LAN)

ระบบจริงจะดึงข้อมูลจาก **MIS บน intranet ของโรงพยาบาล** ไม่ใช่กรอกเข้าเว็บตรง ๆ —
prototype นี้จำลองจุดต่อไว้แล้ว:

- `GET /api/mis` = **mock MIS บน intranet** คืนคิว TXN + ผลแลป (format จำลองฝั่ง MIS,
  snake_case: `txn_seq`, `hn`, `package_code`, `lab_items` และที่อยู่จำลองใน LAN)
- Dashboard มีการ์ด **"⟳ Sync ข้อมูลจาก MIS (intranet)"** กดแล้วดึงข้อมูลใหม่เข้าระบบ
  (รายการที่มีอยู่แล้วจะข้าม — sync ซ้ำกี่ครั้งไม่เขียวซ้ำ), รายการที่ได้มาเริ่มที่สถานะ
  "ดึงข้อมูลจาก MIS" ทันที เพราะคิว+ผลมาพร้อมกัน
- ตอนทำจริง เลือกวิธีเดียวจากนี้แล้วแทนที่ `/api/mis`:
  1. **Pull ทาง API** — server ตั้ง cron ยิงไปที่ MIS ใน LAN (เช่น `http://10.0.20.15/mis/api/txns`) ทุก N นาที
  2. **Push/Webhook** — MIS ส่งมาที่ `POST /api/mis` เมื่อผลออก
  3. **Query DB ตรง** — อ่านจาก read-only replica ของ MIS (ระวังสิทธิ์/ปลอดภัย)
  4. **ไฟล์ export** — MIS ทิ้งไฟล์ (CSV/JSON + ภาพ EKG) ใน shared folder/SFTP แล้วระบบมาอ่าน
- ข้อควรคิดตอน deploy: เว็บต้องอยู่ในวง LAN เดียวกัน (หรือ VPN) ถึงคุยกับ MIS ได้

## คำถามเปิด (ยังไม่มีคำตอบในโน้ต)

- **HN พวกนี้มี organize id ไหม?** — mock ให้บางคนมี บางคนไม่มี (แสดงในหัวรายงาน)
  ถ้า MIS มีจริงต้องดึงมาใช้เชื่อม HN ↔ บริษัท แทนการจับคู่เอง
- **"mus sys" คือระบบอะไร** และต่อด้วยวิธีไหน (API / query DB / import ไฟล์)
- แพทย์เซ็นแบบดิจิทัล (digital signature) หรือเซ็นบนกระดาษหลังพิมพ์
- ต้องเก็บ audit log การออกรายงาน / สิทธิ์ผู้ใช้ (บทบาท เจ้าหน้าที่/แพทย์/แอดมิน) หรือไม่

## โครงหลัก ๆ ของโค้ด

```
lib/data.ts         types + mock data + ตัวสร้างผลตรวจสมมติ + EKG path + mockSignature
lib/store.tsx       React context: ลงทะเบียน/advance/เช็ค checkbox/บันทึก e-sign (localStorage)
components/
  Nav.tsx           sidebar (ฝั่งเจ้าหน้าที่)
  SignPad.tsx       กระดาษลายเซ็น e-sign (canvas เขียนด้วยเมาส์/นิ้ว → PNG)
  ReportSheet.tsx   ตัวรายงานผลตรวจ แสดง e-sign แพทย์
app/(admin)/        หน้าเจ้าหน้าที่ (มี sidebar)
app/api/mis/        mock MIS@intranet — จุดต่อ sync ข้อมูลจริงจาก LAN (ดูหัวข้อ sync)
docs/screens/       ภาพหน้าจอของแต่ละหน้า
```
