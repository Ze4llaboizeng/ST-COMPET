# ST-COMPET

เว็บระบบลงคะแนนการแข่งขัน **เฉพาะกรรมการและผู้จัดงาน** ใช้ Discord OAuth login, PostgreSQL, Next.js 14

## ฟีเจอร์

- Discord Login แบบ allowlist (แอดมินเพิ่ม Discord User ID ของกรรมการ)
- กรรมการกรอก/แก้คะแนนของ **ตัวเอง** ได้สำหรับ 11 ผลงาน โดยมี 3 หัวข้อ หัวข้อละ 60 คะแนน
- เก็บประวัติทุกครั้งที่ส่งคะแนนไว้ใน `score_history`
- แอดมินเพิ่ม/แก้ไข/ลบผลงาน, เพิ่ม/ถอดกรรมการ, ปิด/เปิดรับคะแนน (แอดมินไม่ถูกนับเป็นกรรมการ ผู้ให้คะแนนต้องมี role `judge`)
- หน้ารายงานแสดง **ค่าเฉลี่ยแต่ละหัวข้อ** จากกรรมการที่ส่งแล้ว, รวมเต็ม 180, จำนวนผู้ให้คะแนน, กรองตามกลุ่มและค้นหาได้
- หน้ารายงานสำหรับแคป/พิมพ์ (ไม่มีหน้าใดสำหรับผู้เข้าแข่งขัน)
- Cron แจ้งเตือนในช่อง Discord พร้อม mention กรรมการที่ยังให้คะแนนไม่ครบ **วันละครั้ง** (ใช้ Discord Bot Token)
- คะแนนรายกรรมการไม่ถูกเปิดเผยต่อผู้เข้าร่วม; หน้า report ใช้ค่ารวมโดยไม่ส่งคะแนนดิบของคนอื่นมาที่ browser

## เตรียมใช้งาน

1. `npm install` และคัดลอก `.env.example` เป็น `.env.local`
2. สร้างฐานข้อมูล PostgreSQL (เช่น Neon / Supabase PostgreSQL) แล้วรันคำสั่งใน `db/schema.sql` ผ่าน SQL editor
3. ไปที่ [Discord Developer Portal](https://discord.com/developers/applications) สร้าง Application → OAuth2 → Redirects: `http://localhost:3000/api/auth/callback/discord`
4. ใส่ `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `NEXTAUTH_SECRET` (ใช้ `openssl rand -base64 32`), `DATABASE_URL` และ `ADMIN_DISCORD_IDS` ซึ่งเป็น Discord User ID ของเจ้าของระบบ
5. เรียก `npm run dev` แล้วเปิด http://localhost:3000
6. ล็อกอินด้วยบัญชีแอดมิน จากนั้นเพิ่ม User ID กรรมการทั้ง 5 คนบนหน้า "จัดการระบบ"

**Production:** เปลี่ยน Redirect URI ใน Discord เป็น `https://YOUR_DOMAIN/api/auth/callback/discord`, กำหนด `NEXTAUTH_URL=https://YOUR_DOMAIN`, ตั้ง environment variables บนโฮสต์ และใช้ PostgreSQL ถาวร (ไม่ใช้ local SQLite บน serverless)

## Bot แจ้งเตือน

1. ใน Discord Developer Portal → Bot สร้าง Bot Token แล้ว Invite bot เข้า Discord server ที่มีกรรมการ
2. ให้สิทธิ์ **View Channel**, **Send Messages** ในช่องที่เลือก และกรอก `DISCORD_BOT_TOKEN` กับ `DISCORD_REMINDER_CHANNEL_ID`
3. ตั้งค่า `CRON_SECRET` เป็นสตริงสุ่มยาว แล้วตั้ง schedule เรียก GET `/api/cron/reminders` พร้อม header `Authorization: Bearer YOUR_CRON_SECRET`
4. `vercel.json` ใช้ cron ที่ 02:00 UTC = 09:00 น. ประเทศไทย (แผน Vercel อาจมีข้อจำกัดความถี่/เวลาทำงานของ cron)

ระบบจะ mention กรรมการที่ยังทำไม่ครบเท่านั้น และไม่ส่งรายละเอียดคะแนนไป Discord การเข้าระบบด้วย Discord อย่างเดียว **ไม่ได้** ส่งข้อความแจ้งเตือนได้ ต้องมี Bot Token และบอทอยู่ในเซิร์ฟเวอร์ด้วย

## การคำนวณคะแนน

ผลงานแต่ละชิ้นได้คะแนนสูงสุด 180 ต่อกรรมการ โดยหน้า report คำนวณ `AVG(category_1)`, `AVG(category_2)`, `AVG(category_3)` และรวมค่าเฉลี่ยทั้ง 3 หัวข้อ (คะแนนรายงานแบบ interim จะแสดงจำนวนกรรมการที่ส่งแล้ว) เมื่อครบ 5 คนจึงเป็นผลที่สมบูรณ์ ก่อนประกาศผลควรกด **ปิดรับคะแนน** แล้วตรวจความครบถ้วน

## หมายเหตุ

- ผู้เข้าแข่งขัน **ไม่มีสิทธิ์ล็อกอิน**, ไม่มีหน้าเผยแพร่คะแนนให้ผู้เข้าแข่งขัน
- ให้แอดมินควบคุมว่าจะแคป/พิมพ์รายงานส่งออกเมื่อใด
- การลบผลงานหรือถอดกรรมการจะลบคะแนนที่ผูกอยู่ด้วย ควรสำรองฐานข้อมูลก่อน
- ระบบนี้เหมาะสำหรับการแข่งขันขนาดเล็ก หากนำไปใช้งานจริงควรเปิด database backups และทดสอบสิทธิ์ก่อนวันแข่ง
