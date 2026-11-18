#!/usr/bin/env bash
# Non-destructive login diagnostic; does not increment failed attempts.
set -euo pipefail
cd "$(dirname "$0")"
USERNAME="${1:-zeallll}"
USERNAME="${USERNAME,,}"
if [[ ! "$USERNAME" =~ ^[a-z0-9_-]{2,40}$ ]]; then
  echo 'Invalid username' >&2
  exit 1
fi
if [[ ! -t 0 ]]; then
  echo 'Please run this in an interactive terminal' >&2
  exit 1
fi
PASS=''
trap 'unset PASS' EXIT
printf 'ตรวจการล็อกอินของบัญชี: %s\n' "$USERNAME"
IFS= read -r -s -p 'ใส่รหัสผ่านที่ใช้ล็อกอินอยู่ตอนนี้ (จะไม่แสดงตัวอักษร): ' PASS
printf '\n'
printf '%s' "$PASS" | node --env-file-if-exists=.env.local -e '
const { readFileSync, existsSync } = require("node:fs");
const { resolve } = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const { scryptSync, timingSafeEqual } = require("node:crypto");
const username = process.argv[1];
const password = readFileSync(0, "utf8");
const path = resolve(process.env.SQLITE_PATH || "./data/st-compet.sqlite");
console.log("Node.js:", process.version);
console.log("ฐานข้อมูล:", path);
console.log("NEXTAUTH_URL:", process.env.NEXTAUTH_URL || "(ไม่ได้ตั้งค่า)");
if (!process.env.NEXTAUTH_SECRET) console.log("NEXTAUTH_SECRET: ไม่พบ");
else console.log("NEXTAUTH_SECRET: มีค่าแล้ว");
if (!existsSync(path)) {
  console.error("DATABASE NOT FOUND: เว็บอาจใช้ไฟล์ฐานข้อมูลคนละที่");
  process.exit(2);
}
const db = new DatabaseSync(path, { readOnly: true });
try {
  const row = db.prepare("SELECT username, role, password_hash, failed_attempts, locked_until FROM users WHERE username = ?").get(username);
  if (!row) {
    console.error("ACCOUNT NOT FOUND:", username);
    process.exitCode = 2;
  } else {
    console.log("บัญชี:", row.username, "สิทธิ์:", row.role);
    const locked = row.locked_until != null && Number(row.locked_until) > Date.now();
    console.log("บัญชีถูกพักอยู่:", locked ? "ใช่" : "ไม่");
    console.log("จำนวนครั้งที่ใส่รหัสผิด:", row.failed_attempts);
    if (locked) console.log("ปลดพักหลัง:", new Date(Number(row.locked_until)).toLocaleString("th-TH", {timeZone:"Asia/Bangkok"}), "(เวลาไทย)");
    const parts = String(row.password_hash).split(":");
    const valid = parts.length === 3 && parts[0] === "scrypt" &&
      /^[0-9a-f]{32}$/.test(parts[1]) && /^[0-9a-f]{128}$/.test(parts[2]);
    if (!valid) {
      console.error("PASSWORD HASH FORMAT INVALID");
      process.exitCode = 2;
    } else {
      const expected = Buffer.from(parts[2], "hex");
      const actual = scryptSync(password, parts[1], 64);
      const match = timingSafeEqual(expected, actual);
      console.log("ผลตรวจรหัสผ่าน:", match ? "PASSWORD MATCH" : "PASSWORD MISMATCH");
      if (!match) process.exitCode = 1;
      if (match && !locked) console.log("รหัสผ่านถูกต้องในไฟล์นี้ ถ้าเว็บยังเข้าไม่ได้ ให้ตรวจว่าเว็บใช้ฐานข้อมูล/URL เดียวกัน และรีสตาร์ตเว็บ");
    }
  }
} finally {
  db.close();
}
' "$USERNAME"
