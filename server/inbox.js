import { database } from "./database.js";
const db = database();
try {
  for (const message of await db.all(
    "SELECT * FROM messages ORDER BY created DESC",
  ))
    console.log(JSON.stringify(message));
} finally {
  await db.close();
}
