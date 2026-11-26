# Data Dictionary — MISW

> **สถานะ: ยืนยันบางส่วนโดยแผนก IT รพ. (ตอบกลับ 25/11/2026)**
> ที่มา: โครงสร้างตาราง (Navicat export 24/11/2026, 13 ตาราง) + คำตอบของ IT ในไฟล์ data dictionary ฉบับเปล่า
> ช่องที่ IT ยังไม่ได้ตอบ ยังเป็นการเดาจากชื่อคอลัมน์

**สถานะของแต่ละช่อง:** 🟢 ยืนยันแล้ว (IT ตอบ) · 🟡 สมมติฐาน (IT ยังไม่ตอบ) · 🔴 ไม่ทราบ / ต้องถามต่อ
**ใช้ในระบบ:** ✅ ใช้ · ⚪ ไม่ใช้ · ⛔ ห้ามดึง (ข้อมูลอ่อนไหวที่ระบบไม่จำเป็นต้องใช้) · ❓ ต้องถาม

---

## 0. ข้อมูลเซิร์ฟเวอร์

| รายการ | ค่า | หมายเหตุ |
|---|---|---|
| DBMS | MySQL **5.0.13** | เก่ามาก — ต้องทดสอบ driver `mysql2` ก่อน |
| Schema | `mis` | |
| Engine | MyISAM ทุกตาราง | ล็อกทั้งตารางขณะอ่าน → **ควรอ่านจาก replica** |
| Charset | `tis620` (ภาษาไทย) | connection ต้องแปลงเป็น utf8 |
| วันที่ว่าง | `'0000-00-00'` | อ่านแบบ string (`dateStrings: true` — ตั้งไว้แล้ว) |

## 1. ความสัมพันธ์ระหว่างตาราง

```
mis (คนไข้)  1 ──< reg (visit)  1 ──< lab ──> labx         (สั่งแลป → master แลป)
   hn              hn, txn            txn    code/title
                    │          ──< lis (?)                   ← IT แนะนำให้อ่านผลแลปจากที่นี่
                    │          ──< rad ──> radx / radxi      (สั่ง X-ray → master)
                    │          ──< radlbl (?)                ← ผลอ่าน X-ray ทุกชนิด (RTF)
                    │          ──< etc ──> etcx              (ค่าบริการอื่น)
                    │          ──< dru                       (ยา — ไม่ใช้)
                    │
                    ├──> doc (แพทย์)  ← reg.doc = doc.code
                    ├──> tbllu (ตารางแปลรหัส) ← room/spc/comefor/type/grp
                    └──< preord_ad ──> preo ──< preord
                         txn, hn    ord_ser = preo.txn,  preord.txn = preo.txn
```

- 🟢 คีย์หลักของ visit = **`reg.txn`** (running, ไม่ซ้ำ) — ตารางสั่งทุกตารางเชื่อมด้วย `txn`
- 🟢 **"TXN + รหัสชุด order"** = `reg.txn` + `preo.code` ผ่าน `preord_ad`
- 🟢 `preo.txn` / `preord.txn` คือเลขชุด order **ไม่ใช่** txn ของ visit
- 🟢 ตารางแปลรหัส: `tbllu.code WHERE title = 'clin' | 'spc' | 'comefor' | 'type' | 'bill'`
- 🟢 รายการยกเลิกใน `etc` / `dru`: `LEFT(name,4) = '*Can'` · `print = 0` = ยังไม่บันทึก

---

## 2. `reg` — ข้อมูลลงทะเบียน (Visit) · ~6.68 ล้าน visit

| ฟิลด์ | ชนิด | ความหมาย | สถานะ | ใช้ |
|---|---|---|---|---|
| `txn` | int PK auto | เลข visit (running primary key, ไม่ซ้ำ) | 🟢 | ✅ คีย์หลัก |
| `vn` | varchar(11) | ลำดับการลงทะเบียนในวัน เช่น `001` | 🟢 | ✅ ลำดับคิว |
| `date`, `time` | date, `HH:MM` | วัน/เวลาลงทะเบียน | 🟢 | ✅ คิวรายวัน |
| `hn` | varchar(7) | HN → `mis.hn` | 🟢 | ✅ |
| `ttl`,`name`,`lname` | | คำนำหน้า/ชื่อ/นามสกุล | 🟢 | ✅ |
| `sex` | char(1) | เพศ — ตัวอักษรไทย เช่น `ช` (หญิงน่าจะเป็น `ญ`) | 🟢 | ✅ เลือกค่าปกติ |
| `age`, `born` | | อายุ / วันเกิด | 🟢 | ✅ |
| `wt` | double(5,2) | น้ำหนัก (kg) | 🟢 | ✅ Vital |
| `under` | varchar(5) | **ส่วนสูง (ซม.)** | 🟢 | ✅ BMI |
| `pulse`, `resp`, `temp`, `bp` | | ชีพจร, การหายใจ, อุณหภูมิ, ความดัน (`120/86`) | 🟢 | ✅ Vital |
| `pulse2`,`resp2`,`temp2`,`bp2` | | วัดรอบที่ 2 | 🟢 | ✅ ใช้ถ้ามีค่า |
| `w_line` | double | **รอบเอว** | 🟢 | ✅ |
| `w_hip` | double | รอบสะโพก | 🟢 | ✅ |
| `w_head` | double | รอบศีรษะ | 🟢 | ⚪ |
| `waist` | varchar(5) | ไม่ใช้ | 🟢 | ⚪ |
| `symp` | varchar(72) | อาการ | 🟢 | ⚪ |
| `sign` | varchar(250) | อาการแสดง | 🟢 | ⚪ (แพทย์บันทึกตรวจร่างกายในระบบเรา) |
| `dx1`–`dx4` | varchar(72) | รหัสโรค ICD-10 | 🟢 | ⚪ |
| `doc` | varchar(10) | รหัสแพทย์ เช่น `ว.00001` → `doc.code` | 🟢 | ✅ แพทย์ผู้ตรวจ |
| `room` | varchar(6) | ห้อง → `tbllu` (title `clin`) | 🟢 | ✅ กรองห้อง Check up |
| `spc` | varchar(5) | แผนก → `tbllu` (title `spc`) | 🟢 | ✅ |
| `comefor` | varchar(5) | ประเภทการมา → `tbllu` (title `comefor`) | 🟢 | ✅ กรอง visit ตรวจสุขภาพ |
| `type`, `typem` | varchar(5) | สิทธิการรักษา / สิทธิหลัก เช่น `A7` → `tbllu` (title `type`) | 🟢 | ❓ ใช้แยกบริษัทคู่สัญญาได้ไหม |
| `typen` | varchar(20) | เลขที่สิทธิ | 🟢 | ⚪ |
| `typei`, `typex` | date | วันเริ่ม / หมดอายุสิทธิ | 🟢 | ⚪ |
| `hmain` | varchar(12) | รหัสโรงพยาบาลหลัก | 🟢 | ⚪ |
| `alg`, `alg_x` | | ประวัติแพ้ยา / แพ้อื่น ๆ (เช่น อาหารทะเล) | 🟢 | ✅ ประวัติ |
| `lmp` | date | ประจำเดือนครั้งสุดท้าย | 🟢 | ✅ (หญิง) |
| `pregnan` | tinyint | การตั้งครรภ์ | 🟢 | ✅ (หญิง) |
| `blood`, `rh` | | หมู่เลือด | 🟢 | ⚪ (ใช้จาก `mis`) |
| `chk`, `dx_ok`, `sport` | | ไม่ใช้ | 🟢 | ⚪ |
| `typ1`–`typ4`, `fu_1`–`fu_4`, `onset`, `result` | | ไม่ใช้ | 🟢 | ⚪ |
| `moo`,`acode`,`addr`,`moocode`,`rac`,`nat`,`rel`,`occ`,`sta` | | ที่อยู่ / สัญชาติ / ศาสนา / อาชีพ / สถานะสมรส | 🟢 | ⛔ |
| `dru`,`lab`,`rad`,`etc`,`tot`,`paid`, `bill*`, `ins_*` | | ยอดเงิน / ประกัน | 🟡 | ⚪ |
| `id`, `passport` | | เลขบัตร ปชช. / พาสปอร์ต | 🟡 | ⛔ |

## 3. `mis` — ข้อมูลเวชระเบียน (Patient master)

| ฟิลด์ | ความหมาย | สถานะ | ใช้ |
|---|---|---|---|
| `hn` PK | HN (ไม่ซ้ำ) | 🟢 | ✅ |
| `ttl`,`name`,`lname` | คำนำหน้า / ชื่อ / นามสกุล | 🟢 | ✅ |
| `e_ttl`,`e_name`,`e_mname`,`e_lname` | ชื่อภาษาอังกฤษ — ถ้าว่างให้อ่านตาราง `e_name` (where hn) | 🟢 | ✅ รายงานภาษาอังกฤษ |
| `sex`, `born` | เพศ / วันเกิด | 🟢 | ✅ |
| `blood`, `rh` | หมู่เลือด / Rh (เช่น `B`, `+`) | 🟢 | ✅ |
| `abo_result`, `rh_result` | ผลหมู่เลือด / Rh จากระบบ blood bank | 🟢 | ✅ |
| `under` | ส่วนสูง (ระดับคนไข้) | 🟢 | ⚪ (ใช้ `reg.under` ณ วันตรวจ) |
| `ph` | ประวัติเจ็บป่วยในอดีต | 🟢 | ✅ ประวัติ |
| `fh` | ประวัติเจ็บป่วยคนในครอบครัว | 🟢 | ✅ ประวัติ |
| `congenital` | โรคประจำตัว (เช่น `ปฏิเสธ`) | 🟢 | ✅ ประวัติ |
| `g6pd` | โรค G6PD (`0` = ไม่เป็น) | 🟢 | ✅ ประวัติ |
| `alg_x` | แพ้อื่น ๆ | 🟢 | ✅ ประวัติ |
| `alg` | แพ้ยา — **เลิกใช้แล้ว ให้อ่านตาราง `druga`** | 🟢 | ⚪ |
| `comp` | ชื่อบริษัทที่ทำงาน | 🟢 | ✅ บริษัท (ระดับคนไข้) |
| `employer` | ชื่อนายจ้าง | 🟢 | ✅ บริษัท |
| `company`, `drug_hist`, `ctel` | ไม่ใช้ | 🟢 | ⚪ |
| `secret` | สถานะปกปิด / มีคดี — IT แจ้งว่าไม่ใช้ | 🟢 | ❓ ยืนยันว่าไม่ต้องซ่อนชื่อ |
| `type`, `typem` | สิทธิ / สิทธิหลัก | 🟢 | ⚪ |
| `edu`,`occ`,`sta`,`rac`,`nat`,`rel` | การศึกษา / อาชีพ / สถานะสมรส / เชื้อชาติ / สัญชาติ / ศาสนา | 🟢 | ⚪ |
| `addr`,`addr_now`,`moo`,`acode`,`zip` | ที่อยู่ | 🟢 | ⛔ |
| `tel`, `email` | เบอร์โทร / อีเมล | 🟢 | ⛔ (ยกเว้นต้องส่งรายงานทางอีเมล) |
| `send_by`,`send_tel`,`papa`,`mama`,`yad_*` | ผู้นำส่ง / พ่อแม่ / ญาติ | 🟢 | ⛔ |
| `id`, `passport` | เลขบัตร ปชช. / พาสปอร์ต | 🟢 | ⛔ |

## 4. `lab` — รายการสั่ง Lab OPD · ~2.7 ล้านแถว

| ฟิลด์ | ความหมาย | สถานะ | ใช้ |
|---|---|---|---|
| `ser` PK | primary key | 🟢 | ✅ อ้างอิง |
| `txn` | TXN จาก `reg` | 🟢 | ✅ |
| `date`, `time` | วัน / เวลาสั่งแลป | 🟢 | ✅ |
| `code` | รหัสแลป เช่น `L01` → `labx.title` (?) | 🟢 | ✅ |
| `name` | ชื่อแลป / กลุ่ม เช่น `Chemistry` | 🟢 | ✅ จัดกลุ่ม |
| **`lst`** | **รายการย่อยที่สั่ง คั่นด้วย `;`** เช่น `BUN;Cr;LDL` | 🟢 | ✅ |
| **`rep`** | **ผลตรวจ คั่นด้วย `;` เรียงคู่กับ `lst`** เช่น `10;15;115` | 🟢 | ✅ |
| `laborderno` | barcode | 🟢 | ✅ |
| `item` | ลำดับในการบันทึก | 🟢 | ⚪ |
| `print` | ครั้งที่บันทึกตาม txn | 🟢 | ⚪ |
| `grp` | หมวดใบเสร็จ → `tbllu` (title `bill`) | 🟢 | ⚪ |
| `printed`,`ex`,`typ`,`date_use`,`time_use`,`partial`,`inproc`,`note` | ไม่ใช้ | 🟢 | ⚪ |
| — | **ไม่มีสถานะ "reported"** ในตารางนี้ | 🔴 | ❓ น่าจะอยู่ใน `lis` |
| `amt`,`pri`,`pri1`–`pri3`,`billed`,`room`,`ward`,`doc`,`df_doc` | จำนวน / ราคา / แพทย์ | 🟡 | ⚪ |

> IT แนะนำ: **อ่านผลแลปจากตาราง `lis` จะดีกว่า** — ยังไม่ได้โครงสร้าง

## 5. `labx` — Master แลป (ราคา + ค่าปกติ) · ~3,300 รายการ

| ฟิลด์ | ความหมาย | สถานะ | ใช้ |
|---|---|---|---|
| `ser` PK | primary key | 🟢 | ✅ |
| `title` | รหัสแลป | 🟢 | ✅ |
| `code` | รหัสแลปตัวย่อย | 🟢 | ✅ จับคู่กับ `lab.lst` (?) |
| `name` | ชื่อแลป | 🟢 | ✅ |
| `item` | item แลป | 🟢 | ✅ |
| `unit` | หน่วย | 🟢 | ✅ |
| **`normal`** | ค่าปกติ เช่น `10-50` | 🟢 | ✅ ค่าตั้งต้น Mapping |
| **`mnormal`, `fnormal`** | ค่าปกติผู้ชาย / ผู้หญิง | 🟢 | ✅ ค่าตั้งต้น Mapping |
| `pnormal` | ค่าปกติเด็ก | 🟢 | ⚪ |
| `cri`, `mcri`, `fcri`, `pcri` | ค่า critical (ทุกเพศ / ชาย / หญิง / เด็ก) | 🟢 | ✅ ไฮไลต์ด่วน |
| `val` | ค่า default ตัวเลือก (ผลแบบข้อความ) | 🟢 | ✅ |
| `grp` | หมวดใบเสร็จ | 🟢 | ⚪ |
| `cancel` | `0` = ใช้งาน, `1` = ยกเลิก | 🟢 | ✅ กรองออก |
| `mapid` | รหัสกรมบัญชีกลาง | 🟢 | ⚪ |
| `tmlt` | รหัส TMLT | 🟢 | ⚪ |
| `grp_simb` | รหัส SIMB | 🟢 | ⚪ |
| `unitcode`,`grp_code`,`grp_name`,`labcode`,`r_default`,`profile`,`lccode` | ไม่ใช้ | 🟢 | ⚪ |
| `spc_code`,`spc_type`,`fm_*`,`pri*`,`cost` | สิ่งส่งตรวจ / ฟอร์ม / ราคา | 🟡 | ⚪ |

## 6. `rad` — รายการสั่ง X-ray OPD · ~7.7 แสนแถว

| ฟิลด์ | ความหมาย | สถานะ | ใช้ |
|---|---|---|---|
| `ser` PK | primary key | 🟢 | ✅ |
| `txn` | txn จาก `reg` | 🟢 | ✅ |
| `date`, `time` | วัน / เวลาสั่ง X-ray | 🟢 | ✅ |
| `code` → `radx.code` | รหัส X-ray | 🟢 | ✅ |
| `rep` | ผลอ่านฟิล์ม (rich text format) — **IT แนะนำให้อ่านจาก `radlbl.rep` แทน** | 🟢 | ⚪ |
| `doc1` | รหัสแพทย์ที่อ่านผล → `doc.code` | 🟢 | ✅ ชื่อรังสีแพทย์ |
| `pacs` | สถานะส่งไป PACS | 🟢 | ✅ |
| `print` | ครั้งที่บันทึก | 🟢 | ⚪ |
| `note` | หมายเหตุ | 🟢 | ✅ |
| `printed`, `ex` | ไม่ใช้ | 🟢 | ⚪ |
| `lst`,`doc`,`df_doc`,`xrayroom`,`film_use`,`pri*` | รายการย่อย / แพทย์ผู้สั่ง / ห้อง / ราคา | 🟡 | ⚪ |

## 7. `radx`, `radxi` — Master X-ray

| ตาราง.ฟิลด์ | ความหมาย | สถานะ | ใช้ |
|---|---|---|---|
| `radx.code`, `name` | รหัส / ชื่อ X-ray | 🟢 | ✅ |
| `radx.modality` | modality ของ PACS เช่น `CR` | 🟢 | ✅ แยกหัวข้อรายงาน |
| `radx.group_` | กลุ่ม X-ray | 🟢 | ✅ |
| `radx.grp` | หมวดใบเสร็จ | 🟢 | ⚪ |
| `radx.cancel` | `0` = ใช้งาน, `1` = ยกเลิก | 🟢 | ✅ กรองออก |
| `radx.typ`, `tname` | ไม่ใช้ | 🟢 | ⚪ |
| `radxi` | รายการท่าตรวจ X-ray | 🟢 | ⚪ |
| `radxi.pacs_item`, `pacs_desc` | map item / คำอธิบาย item ในระบบ PACS | 🟢 | ✅ ถ้าดึงภาพ |

## 8. `etc` / `etcx` — ค่าบริการ OPD

| ตาราง.ฟิลด์ | ความหมาย | สถานะ | ใช้ |
|---|---|---|---|
| `etc.txn` | txn จาก `reg` | 🟢 | ✅ |
| `etc.code` → `etcx.code` | รหัสค่าบริการ | 🟢 | ✅ ดูว่ามี EKG ไหม |
| `etc.name` | ชื่อค่าบริการ — ขึ้นต้น `*Can` = ยกเลิก | 🟢 | ✅ กรองออก |
| `etc.date`, `time` | วัน / เวลาสั่ง | 🟢 | ✅ |
| `etc.print` | ครั้งที่บันทึก (`0` = ยังไม่บันทึก) | 🟢 | ✅ |
| `etc.grp` | หมวดใบเสร็จ | 🟢 | ⚪ |
| `etc.dent` | ไม่ใช้ | 🟢 | ⚪ |
| `etcx.name`, `ename` | ชื่อไทย / อังกฤษ | 🟢 | ✅ |
| `etcx.syn1`, `syn2` | คำค้นหา | 🟢 | ✅ หารหัส EKG |
| `etcx.cancel` | `0` = ใช้งาน, `1` = ยกเลิก | 🟢 | ✅ |
| `etcx.mapid`, `grp` | รหัสกรมบัญชีกลาง / หมวดใบเสร็จ | 🟢 | ⚪ |

> **ผล EKG และไฟล์ EKG ยังไม่ทราบที่เก็บ** — IT ตอบในแถว EKG เป็นเรื่อง X-ray (น่าจะใส่ผิดแถว)

## 9. `preo`, `preord`, `preord_ad` — ชุดสั่ง (แพ็กเกจ)

| ตาราง.ฟิลด์ | ความหมาย | สถานะ | ใช้ |
|---|---|---|---|
| `preo.txn` PK | เลขชุดสั่ง (ไม่ใช่ txn ของ visit) | 🟢 | ✅ |
| `preo.code`, `name` | **รหัสชุด** / ชื่อชุด | 🟢 | ✅ แพ็กเกจ |
| `preo.sta` | `0` = ใช้งาน, `1` = ไม่ใช้ | 🟢 | ✅ |
| `preo.start`, `stop` | วันเริ่ม / สิ้นสุดการใช้ | 🟢 | ✅ |
| `preo.num` | ไม่ใช้ | 🟢 | ⚪ |
| `preord.txn` | txn จาก `preo` | 🟢 | ✅ |
| `preord.code`, `name` | รหัส / ชื่อรายการในชุด | 🟢 | ✅ รายการในแพ็กเกจ |
| `preord.what` | ประเภท: `D` = ยา, `L` = แลป, `R` = X-ray, `E` = อื่น ๆ | 🟢 | ✅ |
| `preord_ad.ord_ser` | → `preo.txn` | 🟢 | ✅ |
| `preord_ad.code`, `name` | รหัส / ชื่อชุด (จาก `preo`) | 🟢 | ✅ |
| `preord_ad.hn`, `txn` | HN / txn ของ visit | 🟢 | ✅ **visit → แพ็กเกจ** |
| `preord_ad.date_ord` | วันที่สั่งชุด | 🟢 | ✅ |
| `preord_ad.cancel`, `user_cancel` | ไม่ใช้ | 🟢 | ❓ ดูการยกเลิกชุดจากไหน |
| `preord_ad.num`, `num_use`, `dep` | จำนวน / ใช้ไปแล้ว / แผนก | 🟡 | ⚪ |

## 10. `dru` — รายการสั่งยา OPD

ไม่ใช้ในรายงานตรวจสุขภาพ · รายการยกเลิก: ชื่อขึ้นต้น `*Can` · `print = 0` = ยังไม่บันทึก

---

## 11. ตารางที่ IT อ้างถึง — ยังไม่ได้โครงสร้าง

| ตาราง | ใช้ทำอะไร | ความสำคัญ |
|---|---|---|
| `lis` | ผลแลปรายรายการ (IT แนะนำ) — น่าจะมีสถานะ reported | สูงสุด |
| `radlbl` | ผลอ่าน X-ray / Ultrasound / Mammogram (`rep` เป็น RTF) | สูง |
| `doc` | รหัสแพทย์ → ชื่อ, เลขใบประกอบวิชาชีพ | สูง |
| `tbllu` | ตารางแปลรหัส (ห้อง, แผนก, ประเภทการมา, สิทธิ, หมวดใบเสร็จ) | สูง |
| `druga` | ประวัติแพ้ยา | กลาง |
| `e_name` | ชื่อภาษาอังกฤษ (เมื่อ `mis.e_*` ว่าง) | ต่ำ |

## 12. Query ที่ใช้ (ใช้จริงใน `lib/mis/mysql.ts`)

**คิวรายวัน** (MySQL 5.0 — ใช้ subquery แทน window function)
```sql
SELECT r.txn, r.vn, r.date, r.time, r.hn, r.ttl, r.name, r.lname, r.sex, m.comp,
       r.wt, r.under, r.bp, r.bp2, r.pulse, r.pulse2,
       (SELECT p.code FROM preord_ad a JOIN preo p ON p.txn = a.ord_ser
         WHERE a.txn = r.txn ORDER BY a.date_ord, p.txn LIMIT 1) AS package_code
  FROM reg r
  LEFT JOIN mis m ON m.hn = r.hn
 WHERE r.date = ?
   /* AND r.comefor = ? AND r.room = ?  — ตั้งผ่าน MIS_CHECKUP_COMEFOR / MIS_CHECKUP_ROOM */
   AND EXISTS (SELECT 1 FROM preord_ad a WHERE a.txn = r.txn)
 ORDER BY r.vn
```

**ผลแลป (จาก `lab` — ก่อนได้ `lis`)**
```sql
SELECT txn, code, name, lst, rep, date, time FROM lab WHERE txn IN (?) ORDER BY ser;
SELECT title, code, name, unit, normal, mnormal, fnormal FROM labx WHERE cancel = 0 AND title IN (?);
-- ฝั่งเรา (lib/mis/misw.ts): แยก lst / rep ด้วย ';' จับคู่ตามลำดับ → join labx (title = lab.code, code = รายการย่อย)
-- ค่าปกติ: mnormal / fnormal ตามเพศ ถ้าว่างใช้ normal
```

## 13. คำถามที่ยังเหลือ

1. ขอโครงสร้างตาราง **`lis`, `radlbl`, `doc`, `tbllu`, `druga`, `e_name`**
2. สถานะ **"reported"** (แถบเขียว) อยู่ตารางไหน / ช่องไหน
3. **EKG** ผลและไฟล์อยู่ที่ไหน
4. รายการใน `lab.lst` ตรงกับ `labx.code` ใช่ไหม · `lab.code` ตรงกับ `labx.title` ใช่ไหม
5. `sex` เพศหญิงใช้ค่า `ญ` ใช่ไหม
6. แยก visit ตรวจสุขภาพจากรหัส `comefor` หรือ `room` ค่าไหน
7. ลูกค้าบริษัทคู่สัญญา ใช้ `reg.type` (สิทธิ) หรือ `mis.comp` — มีรายชื่อบริษัทคู่สัญญาที่ไหน
8. ถ้ายกเลิกชุด order ดูจากไหน (`preord_ad.cancel` ไม่ใช้)
9. `mis.secret` (ปกปิด/มีคดี) ยืนยันว่าระบบไม่ต้องซ่อนข้อมูลใช่ไหม
10. มี **replica** ให้อ่านไหม
