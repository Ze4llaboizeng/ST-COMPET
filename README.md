# ST-COMPET

เว็บลงคะแนนส่วนตัวสำหรับกรรมการ **5 คน**: Valtia, Zeallll (กรรมการ + แอดมิน), Gaiglom, POPKO และ JUDGE

**ใช้ไฟล์ SQLite ในเครื่อง** ไม่ต้องมี PostgreSQL, DATABASE_URL, Discord Login หรือ Discord Bot ผู้เข้าแข่งขันไม่มีสิทธิ์เข้าเว็บ

## คุณสมบัติ

- กรรมการลงคะแนนผลงานทั้ง 11 ชิ้น โดยมี 3 หัวข้อ หัวข้อละ 60 คะแนน
- **เหตุผลประกอบคะแนน ไม่บังคับ** สูงสุด 1,000 ตัวอักษร เก็บพร้อมคะแนน
- กลับมาแก้คะแนนและเหตุผลเดิมได้จนกว่าแอดมินจะปิดรับคะแนน โดยเก็บประวัติการแก้ไข
- กระดานหน้าแรกแสดงว่าใครกรอกคะแนนหรือแก้ไขแล้ว **วันนี้** ตามเวลาไทย พร้อมจำนวนผลงานที่กรอก
- ตารางเฉลี่ยรายหัวข้อและคะแนนรวม กรองตามกลุ่ม, ค้นหา, กรองผลงานที่ **มี/ไม่มีเหตุผล** และเลือกซ่อน/แสดงคอลัมน์เหตุผลได้ก่อนแคปหรือพิมพ์
- Zeallll เป็นผู้ดูแลและกรรมการใน **บัญชีเดียว** แอดมินจัดการชื่อผลงาน กลุ่ม บัญชีและรหัสผ่าน ตลอดจนเปิด/ปิดรับคะแนน

## เริ่มใช้งานบน VPS (Ubuntu / Debian)

ต้องมี **Node.js 24 หรือใหม่กว่า** (`node -v`) และ Git ก่อน โดย `node:sqlite` เป็น SQLite ที่มากับ Node.js ไม่ต้องติดตั้ง PostgreSQL หรือ `better-sqlite3`

```bash
git clone --branch feat/discord-judging-dashboard https://github.com/Ze4llaboizeng/ST-COMPET.git
cd ST-COMPET
npm install
cp .env.example .env.local
openssl rand -base64 32
```

นำค่าที่ได้จาก `openssl` ไปใส่ `NEXTAUTH_SECRET` ใน `.env.local`. กำหนด `NEXTAUTH_URL` ให้ตรงกับ URL ที่จะเปิดเว็บ (เช่นโดเมน ngrok ของบัญชี)

```bash
# ครั้งแรกที่ยังไม่เคยมีไฟล์รหัสผ่าน:
npm run setup:users
# สร้างบัญชี 5 คน และไฟล์ data/st-compet.sqlite ในเครื่อง

npm run build
npm run start
```

เว็บเปิดที่ `http://localhost:3000` และข้อมูลจะอยู่ใน **`data/st-compet.sqlite`** (พร้อมไฟล์ `-wal`, `-shm` ซึ่ง SQLite อาจสร้างขณะเว็บเปิด) ทั้งหมดอยู่ใน .gitignore แล้ว

ระบบจะสร้างตารางอัตโนมัติจาก `db/schema.sql` ไม่ต้องเรียก SQL แยกหรือมี DATABASE_URL

### ถ้ามีไฟล์รหัสผ่านที่ได้รับจากผู้จัดงานอยู่แล้ว

ใช้ไฟล์ล่าสุด `ST-COMPET-credentials.json` ซึ่งมีรูปแบบ `{ "users": [...] }` วางใน root โปรเจกต์แล้วรัน:

```bash
npm run seed:users
```

สคริปต์จะกำหนด `zeallll` เป็น **admin + judge** โดยอัตโนมัติ และข้ามบัญชี `admin` เก่าที่เคยแยกไว้ การรัน seed ซ้ำ **เปลี่ยนรหัสผ่านของบัญชีเดิม** ห้ามรันเล่นเมื่อใช้งานจริงแล้ว

สำหรับไฟล์ที่สร้างด้วย `npm run setup:users` ให้เปิดอ่านรหัสส่วนตัวผ่าน `ST-COMPET-passwords.txt` แล้วส่งแยกให้กรรมการเป็นการส่วนตัว **อย่าอัปโหลดไฟล์นี้ขึ้น GitHub หรือเก็บใน public/**

### เปิด VPS สู่ภายนอกด้วย ngrok

ติดตั้ง ngrok ให้ตรงกับระบบปฏิบัติการและสถาปัตยกรรมของ VPS จาก [ngrok setup](https://dashboard.ngrok.com/get-started/setup) แล้วตั้งค่า Authtoken:

```bash
ngrok config add-authtoken YOUR_NGROK_AUTHTOKEN
ngrok http 3000
```

ใช้โดเมนที่ ngrok กำหนดไว้กับบัญชีเป็นค่า `NEXTAUTH_URL=https://your-name.ngrok-free.dev` ใน `.env.local` แล้ว **รีสตาร์ต** Next.js ก่อนให้กรรมการล็อกอิน ติดตั้ง ngrok และเปิดในอีก Terminal/Session หนึ่งแยกจาก `npm run start` และห้ามเผยแพร่ Authtoken

ngrok ให้แค่ลิงก์เข้าเว็บ ไม่ทำให้เครื่องเปิดอัตโนมัติ VPS ต้องรัน Node.js และ ngrok อยู่ตลอด หากต้องการให้เปิดค้างควรจัดการ process ด้วย systemd หรือ process manager ที่เชื่อถือได้

## Termux (Android)

ติดตั้ง Node.js 24 ที่รองรับ `node:sqlite` เช่นตรวจหลังรัน `pkg install nodejs-lts git`; หากพบว่าเป็นรุ่นเก่าต้องอัปเดต Node ก่อน

```bash
node -v
node -e "const {DatabaseSync}=require('node:sqlite'); console.log(new DatabaseSync(':memory:').prepare('select 1 as ok').get())"
```

ถ้าคำสั่งนี้ผ่าน ใช้คำสั่งตั้งค่าและรันเว็บแบบเดียวกับ VPS ได้ แต่ Next.js บน Android อาจติดปัญหา SWC native binary; วิธีที่เสถียรสุดสำหรับการแข่งจริงคือรันบน VPS Linux โดยตรง

## สำรองข้อมูล SQLite (สำคัญ)

ข้อมูล **ไม่หายเมื่อรีสตาร์ต Next.js/VPS ตามปกติ** ตราบใดที่ดิสก์หรือ volume ที่ใช้เก็บไฟล์ยังคงอยู่ ถ้า VPS ถูกลบ/reset หรือดิสก์เสีย ไฟล์อาจหายได้ จึงต้องสำรองไฟล์ออกนอก VPS เป็นระยะ

แนะนำสำรองด้วย SQLite CLI ซึ่งรองรับไฟล์ที่มีการใช้งานอยู่:

```bash
# ติดตั้ง sqlite3 CLI ตามระบบ ถ้ายังไม่มี
mkdir -p backups
sqlite3 data/st-compet.sqlite ".backup 'backups/st-compet-$(date +%F).sqlite'"
```

**อย่าคัดลอกแค่ไฟล์ .sqlite ขณะที่เว็บทำงาน** เพราะฐานข้อมูลอาจอยู่ใน WAL; ใช้ `.backup` จะปลอดภัยกว่า เก็บ backup ไว้อีกเครื่องหนึ่ง และเก็บไฟล์ backup ออกจาก GitHub ด้วย

## SQLite path

ไม่ต้องตั้งค่าอะไรเป็นพิเศษ หากต้องการเก็บนอกโฟลเดอร์โปรเจกต์ ให้ตั้ง `SQLITE_PATH=/srv/st-compet-data/st-compet.sqlite` ใน `.env.local` (ต้องให้ user ที่รันเว็บอ่าน/เขียนโฟลเดอร์นั้นได้)

รันเว็บ **หนึ่ง process** ต่อฐานข้อมูลหนึ่งชุดเพื่อหลีกเลี่ยงการแย่งกันเขียน ไฟล์ฐานข้อมูลห้ามอยู่ใน `public/` หรือโฟลเดอร์ที่เว็บเผยแพร่โดยตรง

## ทดสอบ

```bash
npm run test:sqlite
npm run typecheck
npm run build
```

## หากเคยใช้ PostgreSQL

SQLite เป็นรูปแบบฐานข้อมูลคนละชนิด `db/schema.sql` ฉบับใหม่ไม่สามารถนำไปรันกับ PostgreSQL เดิมได้ และโค้ดนี้ยังไม่มีตัวนำเข้าคะแนนจาก PostgreSQL ต้อง Export/Migrate ข้อมูลเก่าก่อน หากใช้คะแนนจริงอยู่แล้ว


## ตั้งรหัสผ่านกรรมการใหม่ (ไม่ลบคะแนน)

รันในโฟลเดอร์โปรเจกต์บน VPS:

```bash
git pull
bash reset-password.sh
```

ค่าเริ่มต้นคือบัญชี `zeallll`. โปรแกรมจะถามรหัสผ่านใหม่สองครั้งโดยไม่แสดงบนหน้าจอ และปลดล็อกบัญชีที่เคยใส่รหัสผิดพร้อมกัน ไม่ต้องรีสตาร์ตเว็บ และไม่ลบคะแนนหรือประวัติ

ถ้าจะเปลี่ยนให้กรรมการอีกคน ให้ระบุชื่อผู้ใช้ เช่น `bash reset-password.sh valtia`.
ต้องสร้างบัญชีใน SQLite ด้วย `npm run setup:users` หรือ `npm run seed:users` มาก่อน และต้องใช้ไฟล์ฐานข้อมูลเดียวกับเว็บ (`SQLITE_PATH` ใน `.env.local` ถ้าเคยกำหนด)


## ตรวจปัญหาล็อกอินไม่ผ่านหลังรีเซ็ตรหัส

ใน VPS ที่รันแอปอยู่ ใช้:

```bash
git pull
bash check-login.sh zeallll
```

ระบบจะให้ใส่รหัสที่ลองล็อกอินโดยไม่แสดงบนหน้าจอ แล้วตรวจ SQLite **โดยไม่ลองล็อกอินและไม่เพิ่มจำนวนครั้งที่ใส่รหัสผิด**:

- `PASSWORD MATCH` แต่เว็บยังเข้าระบบไม่ได้: รหัสตรงกับไฟล์ SQLite ที่คำสั่งตรวจเปิดอยู่ ให้เช็กว่า `NEXTAUTH_URL` เป็นลิงก์ ngrok ปัจจุบันจริง, รีสตาร์ตเซิร์ฟเวอร์ Node ในโฟลเดอร์เดียวกัน, ไม่ได้เปิดเว็บจาก process เก่าหรือฐานข้อมูลอีกไฟล์
- `PASSWORD MISMATCH`: รหัสที่พิมพ์ไม่ตรงกับฐานข้อมูลนี้ ให้ใช้ `bash reset-password.sh zeallll` แล้วลองตรวจซ้ำ
- `ACCOUNT NOT FOUND` หรือ `DATABASE NOT FOUND`: ต้องตรวจ `SQLITE_PATH`, สถานที่รันคำสั่ง, และว่ามีการ seed บัญชีครบหรือยัง
- `บัญชีถูกพักอยู่: ใช่`: การตรวจจะรายงานเวลา (ประเทศไทย) ที่ปลดล็อก ไม่แก้ฐานข้อมูลอัตโนมัติ

หาก `PASSWORD MATCH` และไม่มีการพักบัญชี ให้เช็ก `curl -i http://127.0.0.1:3000/api/auth/providers` ว่าเซิร์ฟเวอร์เปิดอยู่และประกาศ credentials provider หรือไม่ อย่าเผยแพร่ค่า Secret หรือรหัสผ่านเพื่อดีบัก
