#!/usr/bin/env bash
# ST-COMPET: reset a judge password locally without touching scores.
set -euo pipefail

cd "$(dirname "$0")"
USERNAME="\${1:-zeallll}"
if [[ ! "$USERNAME" =~ ^[a-z0-9_-]{2,40}$ ]]; then
  echo 'ชื่อผู้ใช้ไม่ถูกต้อง (ใช้ตัวพิมพ์เล็ก เช่น zeallll)' >&2
  exit 1
fi
if [[ ! -t 0 ]]; then
  echo 'กรุณารันคำสั่งนี้ใน Terminal ที่พิมพ์โต้ตอบได้' >&2
  exit 1
fi
if ! command -v node >/dev/null 2>&1; then
  echo 'ไม่พบ Node.js' >&2
  exit 1
fi

PASSWORD=''
CONFIRM=''
trap 'unset PASSWORD CONFIRM' EXIT
printf 'กำลังเปลี่ยนรหัสผ่านของ %s\n' "$USERNAME"
IFS= read -r -s -p 'รหัสผ่านใหม่ (12–128 ตัวอักษร): ' PASSWORD
printf '\n'
IFS= read -r -s -p 'พิมพ์รหัสผ่านใหม่อีกครั้ง: ' CONFIRM
printf '\n'
if [[ "$PASSWORD" != "$CONFIRM" ]]; then
  echo 'รหัสผ่านสองครั้งไม่ตรงกัน ไม่ได้เปลี่ยนแปลงข้อมูล' >&2
  exit 1
fi
if [[ \${#PASSWORD} -lt 12 || \${#PASSWORD} -gt 128 ]]; then
  echo 'รหัสผ่านต้องมีความยาว 12–128 ตัวอักษร' >&2
  exit 1
fi

printf '%s' "$PASSWORD" | node --env-file-if-exists=.env.local -e '
const { DatabaseSync } = require("node:sqlite");
const { randomBytes, scryptSync } = require("node:crypto");
const { readFileSync, existsSync } = require("node:fs");
const { resolve } = require("node:path");

const username = process.argv[1];
const password = readFileSync(0, "utf8");
const path = resolve(process.env.SQLITE_PATH || "./data/st-compet.sqlite");
if (!existsSync(path)) {
  console.error("ไม่พบฐานข้อมูล:", path);
  process.exit(1);
}
if (password.length < 12 || password.length > 128) {
  console.error("รหัสผ่านต้องยาว 12–128 ตัวอักษร");
  process.exit(1);
}
const db = new DatabaseSync(path, { timeout: 5000 });
try {
  const exists = db.prepare("SELECT username FROM users WHERE username = ?").get(username);
  if (!exists) {
    console.error("ไม่พบบัญชี", username, "ในฐานข้อมูลนี้");
    process.exitCode = 1;
  } else {
    const salt = randomBytes(16).toString("hex");
    const hash = "scrypt:" + salt + ":" + scryptSync(password, salt, 64).toString("hex");
    db.prepare("UPDATE users SET password_hash = ?, failed_attempts = 0, locked_until = NULL WHERE username = ?")
      .run(hash, username);
    console.log("ตั้งรหัสผ่านและปลดล็อกบัญชี", username, "สำเร็จ");
    console.log("คะแนนและประวัติการให้คะแนนไม่เปลี่ยนแปลง");
  }
} finally {
  db.close();
}
' "$USERNAME"
