import { createStore } from "./index.js";
const server = createStore();
server.listen(Number(process.env.PORT || 4173), "127.0.0.1", () =>
  console.log(
    "ConsoleVault running at " +
      (process.env.APP_ORIGIN || "http://127.0.0.1:" + server.address().port),
  ),
);
