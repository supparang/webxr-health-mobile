# คู่มือติดตั้งระบบ Login, Class_Matrix & Teacher Dashboard (CSAI2401)

ระบบนี้เก็บรายชื่อนักศึกษาและผลคะแนนไว้ใน **Google Sheets ส่วนตัวของอาจารย์** (ไม่มีการวางชื่อ-สกุล รหัสนักศึกษา หรือรหัสผ่านผู้สอนบน GitHub สาธารณะ สอดคล้อง PDPA)

## ขั้นตอนติดตั้งใหม่ครั้งแรก (ใช้เวลา ~5 นาที)

1. **สร้าง Google Sheet ใหม่** เช่นชื่อ `CSAI2401_Student_Progress_2569`
2. ไปที่เมนู **Extensions (ส่วนขยาย) → Apps Script**
3. ลบโค้ดเดิมออก แล้วคัดลอกโค้ดทั้งหมดจากไฟล์ [`CSAI2401_CloudAuthSync.gs`](./CSAI2401_CloudAuthSync.gs) (v1.1.0) มาวางและกด **Save**
4. **ตั้งรหัสผ่านผู้สอน (สำหรับเปิดหน้า Teacher Dashboard):**
   - ไปที่ **Project Settings (ไอคอนเฟืองด้านซ้าย)** → เลื่อนลงไปที่ **Script Properties** → กด **Add script property**
   - Property: `TEACHER_PASSCODE`
   - Value: รหัสผ่านที่อาจารย์ตั้งเอง (**อย่างน้อย 6 ตัวอักษร**) แล้วกด **Save script properties**
   - *(หรือจะแก้ข้อความในฟังก์ชัน `setupTeacherPasscode()` แล้วกด Run หนึ่งครั้งก็ได้)*
5. เลือกฟังก์ชัน **`setupSheets`** ที่แถบด้านบนแล้วกด **Run** หนึ่งครั้ง (กดอนุญาตสิทธิ์เข้าถึงชีตของตนเอง)
   - ระบบจะสร้างแท็บให้อัตโนมัติ **6 แท็บ**:
     - `Roster` — รายชื่อนักศึกษาและคอลัมน์ `pinHash`
     - `Class_Matrix` — **ตารางภาพรวม 1 แถว/คน × W1–W15** (`✓ Q·L·R` สีเขียว / `Q✓ L· R·` สีเหลือง / `—`) อัปเดตอัตโนมัติทุกครั้งที่นักศึกษาส่งงาน
     - `Progress_State` — สถานะการเรียนรวมของนักศึกษาแต่ละคน (ใช้ดึงข้อมูลข้ามเครื่อง)
     - `Weekly_Summary` — ตารางคะแนน Quiz / Lab / Artifact / Reflection แยกรายสัปดาห์ (พร้อมตัดคะแนน)
     - `Exit_Tickets` — รวมคำสะท้อนคิด 3 ประโยคทุกสัปดาห์ (ใช้ดูประเด็นที่นักศึกษายังไม่มั่นใจ)
     - `Audit_Log` — ประวัติการเข้าสู่ระบบ การซิงก์ และการจัดการของผู้สอน
6. เปิดแท็บ **`Roster`** แล้ววางรายชื่อนักศึกษาในคอลัมน์:
   - คอลัมน์ A (`studentId`): รหัสนักศึกษา 10 หลัก (แนะนำจัดรูปแบบคอลัมน์ A เป็น **Plain text**)
   - คอลัมน์ B (`studentName`): ชื่อ-สกุล
   - คอลัมน์ C (`section`): กลุ่มเรียน เช่น **`101`** หรือ **`201`** *(ใส่รวมทั้ง 2 กลุ่มไว้ในแท็บ `Roster` เดียวกันได้เลย ไม่ต้องสร้างชีตแยก หน้า Teacher Dashboard จะมีปุ่มสลับดูแยกกลุ่ม `101` / `201` และ Export CSV แยกกลุ่มให้อัตโนมัติ)*
   - คอลัมน์ D (`pinHash`): **ปล่อยว่างไว้** (นักศึกษาจะตั้ง PIN 4–6 หลักเองตอนเข้าสู่ระบบครั้งแรก)
   - คอลัมน์ E (`status`): ใส่ `active`
7. กด **Deploy → New deployment**:
   - Type: **Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
   - กด **Deploy** แล้วคัดลอก URL ที่ลงท้ายด้วย `/exec`
8. นำ URL ที่ลงท้ายด้วย `/exec` ไปวางในไฟล์ [`../cloud-config.js`](../cloud-config.js) ที่ `window.CSAI2401_CLOUD_CONFIG.apiUrl` แล้ว commit/push ขึ้น `main`

## ขั้นตอนอัปเดตจาก v1.0.0 → v1.1.0 (กรณีมี Web App เดิมอยู่แล้ว — ไม่ต้องเปลี่ยน URL)

1. เปิด Google Sheet เดิม → **Extensions → Apps Script**
2. แทนที่โค้ดทั้งหมดด้วย [`CSAI2401_CloudAuthSync.gs`](./CSAI2401_CloudAuthSync.gs) เวอร์ชัน `1.1.0` แล้วกด **Save**
3. ไปที่ **Project Settings (เฟืองด้านซ้าย) → Script Properties → Add script property** ตั้ง `TEACHER_PASSCODE` (อย่างน้อย 6 ตัวอักษร) แล้วกด **Save**
4. กลับมาหน้า **Editor** เลือกฟังก์ชัน **`setupSheets`** แล้วกด **Run** หนึ่งครั้ง เพื่อสร้างแท็บ **`Class_Matrix`** จากรายชื่อใน `Roster` ทันที
5. กด **Deploy → Manage deployments** → คลิกไอคอน **ดินสอ (Edit)** ที่ deployment เดิม → เปลี่ยน **Version** เป็น **`New version`** → กด **Deploy**
   - ⚠️ **สำคัญ:** ต้องใช้ **Manage deployments → Edit → New version** (ไม่ใช้ New deployment) เพื่อให้ URL `/exec` เดิมใน [`../cloud-config.js`](../cloud-config.js) ใช้งานต่อได้ทันทีโดยไม่ต้องแก้โค้ดฝั่งเว็บ
6. เปิดหน้าผู้สอนได้ที่ `teacher.html` (เช่น `https://supparang.github.io/webxr-health-mobile/csai2104/teacher.html`) และกรอก `TEACHER_PASSCODE`

## การดูแลระหว่างภาคเรียน

- **หากนักศึกษาลืม PIN:** อาจารย์สามารถกดปุ่ม **🔑 รีเซ็ต PIN** ได้จากหน้า [`../teacher.html`](../teacher.html) โดยตรง (หรือเข้าไปลบค่าในคอลัมน์ `pinHash` ของแท็บ `Roster`) แล้วให้นักศึกษา Login ใหม่เพื่อตั้ง PIN ใหม่ได้ทันที
- **หากเพิ่ม/ลบรายชื่อใน `Roster` ภายหลัง:** กดปุ่ม **📊 อัปเดต Class_Matrix** บนหน้า [`../teacher.html`](../teacher.html) หรือรันฟังก์ชัน `rebuildClassMatrix` ใน Apps Script เพื่อสร้างตาราง `Class_Matrix` ใหม่ให้ตรงกับรายชื่อล่าสุด
- **การย้ายเครื่อง / เครื่องห้องแล็บใช้ร่วมกัน:** นักศึกษาต้องกด **ออกจากระบบ (Logout)** หลังเรียนจบ และเมื่อเปิดเครื่องอื่นแล้ว Login ด้วยรหัสนักศึกษา + PIN ระบบจะดึงความคืบหน้าล่าสุดจาก `Progress_State` มาให้เรียนต่อทันที
- **เปลี่ยนโหมดไม่ต้องใช้ PIN:** แก้ `const REQUIRE_PIN = false;` ใน `CSAI2401_CloudAuthSync.gs` แล้ว Deploy เวอร์ชันใหม่ผ่าน **Manage deployments → Edit → New version**

