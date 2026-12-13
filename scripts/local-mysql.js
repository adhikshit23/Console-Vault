// Optional development instance. Never attach to a system service or an existing data directory.
import { spawn, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  unlinkSync,
} from "node:fs";
import { randomBytes } from "node:crypto";
import { createConnection } from "node:net";
import { resolve, join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";

const dir = resolve(".data/mysql");
const data = join(dir, "data");
const admin = join(dir, "admin.cnf");
const marker = join(dir, "instance.json");
const init = join(dir, "create.sql");
const port = 3307;
const bin =
  process.env.MYSQL_BIN || "C:/Program Files/MySQL/MySQL Server 8.0/bin";
const exe = (name) =>
  join(bin, process.platform === "win32" ? name + ".exe" : name);
const pathArg = (file) => file.replaceAll("\\", "/");
const secret = () => randomBytes(32).toString("hex") + "Az!2";
const save = (path, text) =>
  writeFileSync(path, text, { flag: "wx", mode: 0o600 });

function listening() {
  return new Promise((resolve) => {
    const conn = createConnection({ host: "127.0.0.1", port });
    conn.once("connect", () => {
      conn.destroy();
      resolve(true);
    });
    conn.once("error", () => resolve(false));
  });
}
function sql(input) {
  const args = [
    "--defaults-file=" + pathArg(admin),
    "--batch",
    "--skip-column-names",
  ];
  // Run the identity probe directly, independent of the parent shell's stdin.
  if (input === undefined) args.push("--execute=SELECT @@server_uuid");
  const result = spawnSync(exe("mysql"), args, {
    input,
    encoding: "utf8",
    windowsHide: true,
  });
  if (result.status !== 0)
    throw Error(
      "Local database command failed. " + result.stderr?.split("\n")[0],
    );
  return result.stdout.trim();
}
async function start() {
  if (!existsSync(marker)) throw Error("Run npm run db:local first.");
  const { uuid } = JSON.parse(readFileSync(marker, "utf8"));
  if (!(await listening())) {
    const args = [
      "--no-defaults",
      "--datadir=" + pathArg(data),
      "--bind-address=127.0.0.1",
      "--port=" + port,
      "--mysqlx=0",
      "--secure-file-priv=NULL",
      "--skip-log-bin",
      "--innodb-buffer-pool-size=64M",
      "--log-error=" + pathArg(join(dir, "mysql.log")),
    ];
    if (existsSync(init)) args.push("--init-file=" + pathArg(init));
    const child = spawn(exe("mysqld"), args, {
      windowsHide: true,
      detached: true,
      stdio: "ignore",
    });
    child.unref();
    for (let i = 0; i < 100 && !(await listening()); i++) {
      if (child.exitCode !== null)
        throw Error("MySQL stopped. Check .data/mysql/mysql.log.");
      await wait(300);
    }
  }
  const identity = sql();
  if (!identity)
    throw Error("MySQL did not return a server identity on port 3307.");
  if (identity !== uuid)
    throw Error("Port 3307 belongs to a different server.");
  if (existsSync(init)) unlinkSync(init);
}
async function setup() {
  if (!existsSync(marker)) {
    if (
      (await listening()) ||
      [data, admin, init, ".env", ".env.test"].some((f) => existsSync(f))
    )
      throw Error(
        "Local MySQL port, data or configuration already in use. See docs/MYSQL.md.",
      );
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const result = spawnSync(
      exe("mysqld"),
      [
        "--no-defaults",
        "--initialize",
        "--datadir=" + pathArg(data),
        "--console",
        "--secure-file-priv=NULL",
      ],
      { encoding: "utf8", windowsHide: true },
    );
    if (result.status !== 0)
      throw Error(
        "Could not initialize new MySQL data directory. Check MYSQL_BIN and permissions. " +
          (result.error?.code || ""),
      );
    const uuid = readFileSync(join(data, "auto.cnf"), "utf8").match(
      /server-uuid\s*=\s*([a-f0-9-]+)/i,
    )?.[1];
    if (!uuid) throw Error("Missing MySQL instance id");
    const app = secret(),
      test = secret(),
      root = secret();
    save(
      admin,
      "[client]\nuser=root\npassword=" +
        root +
        "\nhost=127.0.0.1\nport=" +
        port +
        "\nprotocol=tcp\n",
    );
    // This script runs exactly once on the first boot of the new instance.
    save(
      init,
      [
        "ALTER USER 'root'@'localhost' IDENTIFIED BY '" + root + "';",
        "CREATE DATABASE consolevault CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin;",
        "CREATE USER 'cv_app'@'127.0.0.1' IDENTIFIED BY '" + app + "';",
        "GRANT SELECT, INSERT, UPDATE, DELETE ON consolevault.* TO 'cv_app'@'127.0.0.1';",
        "CREATE USER 'cv_test'@'127.0.0.1' IDENTIFIED BY '" + test + "';",
        "GRANT ALL ON `cvtest\\_%`.* TO 'cv_test'@'127.0.0.1';",
      ].join("\n") + "\n",
    );
    save(
      ".env",
      "CV_LOCAL_MYSQL=1\nMYSQL_HOST=127.0.0.1\nMYSQL_PORT=3307\nMYSQL_DATABASE=consolevault\nMYSQL_SSL_CA=.data/mysql/data/ca.pem\nMYSQL_USER=cv_app\nMYSQL_PASSWORD=" +
        app +
        "\n",
    );
    save(
      ".env.test",
      "MYSQL_TEST_HOST=127.0.0.1\nMYSQL_TEST_PORT=3307\nMYSQL_TEST_SSL_CA=.data/mysql/data/ca.pem\nMYSQL_TEST_USER=cv_test\nMYSQL_TEST_PASSWORD=" +
        test +
        "\n",
    );
    save(marker, JSON.stringify({ uuid }));
  }
  await start();
  sql("USE consolevault;\n" + readFileSync("server/schema.sql", "utf8"));
  console.log("ConsoleVault schema ready on 127.0.0.1:" + port);
}
const action = process.argv[2];
if (action === "setup") await setup();
else if (
  action === "start" ||
  (action === "auto" && process.env.CV_LOCAL_MYSQL === "1")
)
  await start();
else if (action === "stop" && (await listening())) {
  await start();
  sql("SHUTDOWN;");
}
