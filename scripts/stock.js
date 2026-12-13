import { database } from "../server/database.js";
import { changeStock } from "../server/inventory.js";

const [id, delta] = process.argv.slice(2);
if (!id || !/^[+-]?\d+$/.test(delta))
  throw Error("Usage: npm run db:stock -- PRODUCT_ID SIGNED_QUANTITY");
const db = database();
try {
  const balance = await db.transaction((tx) =>
    changeStock(tx, id, Number(delta)),
  );
  console.log("Product " + id + " now has " + balance + " units in stock.");
} finally {
  await db.close();
}
