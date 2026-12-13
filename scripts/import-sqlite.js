// Optional one-time import. No writes to the SQLite source and no ownership guesses.
import { DatabaseSync } from "node:sqlite";
import { database } from "../server/database.js";
import { insertOrder } from "../server/cart.js";

const file = process.argv[2] || ".data/store.sqlite";
const source = new DatabaseSync(file, { readOnly: true });
const target = database();
try {
  source.exec("BEGIN");
  const users = source.prepare("SELECT * FROM users").all();
  const orders = source.prepare("SELECT * FROM orders").all();
  const messages = source.prepare("SELECT * FROM messages").all();
  await target.transaction(async (tx) => {
    for (const table of ["users", "orders", "messages"]) {
      if (await tx.one("SELECT id FROM " + table + " LIMIT 1 FOR UPDATE"))
        throw Error("The MySQL target must be empty. Import cancelled.");
    }
    for (const row of users) {
      if (row.password && !row.password.startsWith("argon2id-v1$"))
        throw Error("Unexpected password format. Import cancelled.");
      await tx.run(
        "INSERT INTO users (id,email,name,password,google) VALUES(?,?,?,?,?)",
        row.id,
        row.email,
        row.name,
        row.password,
        row.google,
      );
    }
    for (const row of orders)
      await insertOrder(
        tx,
        row.id,
        row.user,
        row.created,
        JSON.parse(row.details),
        true,
      );
    for (const row of messages)
      await tx.run(
        "INSERT INTO messages (id,created,email,name,message) VALUES(?,?,?,?,?)",
        row.id,
        row.created,
        row.email,
        row.name,
        row.message,
      );
  });
  console.log(
    "Imported " +
      users.length +
      " accounts, " +
      orders.length +
      " orders and " +
      messages.length +
      " messages.",
  );
} catch (error) {
  console.error("Import rolled back.", error.code || error.message);
  process.exitCode = 1;
} finally {
  source.close();
  await target.close();
}
