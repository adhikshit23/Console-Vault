import { createStore } from "./index.js";
import { database } from "./database.js";
const db = database();
await db.one("SELECT id FROM users LIMIT 1");
const server = createStore({ db });
server.once("close", () => db.close());
server.listen(Number(process.env.PORT || 4173), "127.0.0.1", () =>
  console.log(
    "ConsoleVault running at " +
      (process.env.APP_ORIGIN || "http://127.0.0.1:" + server.address().port),
  ),
);
