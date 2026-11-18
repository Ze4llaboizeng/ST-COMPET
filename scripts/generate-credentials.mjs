import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";

const jsonName = "ST-COMPET-credentials.json";
const txtName = "ST-COMPET-passwords.txt";
if (existsSync(jsonName) || existsSync(txtName)) {
  throw new Error("Credentials file already exists. Refusing to replace existing passwords. Run npm run seed:users to reuse that file.");
}

const names = ["Valtia", "Zeallll", "Gaiglom", "POPKO", "JUDGE"];
const users = names.map(name => ({
  username: name.toLowerCase(),
  display_name: name,
  password: randomBytes(18).toString("base64url"),
  role: name === "Zeallll" ? "admin" : "judge"
}));
writeFileSync(jsonName, JSON.stringify({ users }, null, 2) + "\n", { mode: 0o600, flag: "wx" });
const lines = ["ST-COMPET | Private judge credentials", "Keep this file confidential.", ""];
for (const user of users) lines.push(user.display_name + " (" + user.role + "): " + user.password);
writeFileSync(txtName, lines.join("\n") + "\n", { mode: 0o600, flag: "wx" });
console.log("Created 5 local user credentials:");
console.log("  " + jsonName);
console.log("  " + txtName);
console.log("Share passwords privately. Do NOT upload these files or commit them.");
