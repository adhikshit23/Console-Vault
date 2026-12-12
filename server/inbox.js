import { database } from "./database.js";
const db = database();
for (const entry of db
  .prepare("SELECT * FROM messages ORDER BY created DESC")
  .iterate())
  console.log(JSON.stringify(entry));
db.close();
