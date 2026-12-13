import { database } from "../server/database.js";
import { seedCatalog } from "../server/inventory.js";

const db = database();
try {
  await seedCatalog(db);
  console.log("Catalog ready. Existing prices and stock preserved.");
} finally {
  await db.close();
}
