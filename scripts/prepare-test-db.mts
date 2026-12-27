import pg from "pg";
import { readFile } from "node:fs/promises";

const url = process.env.FOLIOMA_TEST_DATABASE_URL;
if (!url)
  throw new Error(
    "Définissez FOLIOMA_TEST_DATABASE_URL vers la base locale folioma_test.",
  );
const target = new URL(url);
if (
  !["localhost", "127.0.0.1"].includes(target.hostname) ||
  target.pathname !== "/folioma_test"
)
  throw new Error("Seule la base locale jetable folioma_test est autorisée.");
if (!process.argv.includes("--reset"))
  throw new Error(
    "Ajoutez --reset pour recréer le schéma de cette base de test.",
  );
const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  await client.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public");
  for (const role of ["folioma", "folioma_app"]) {
    if (
      !(await client.query("SELECT 1 FROM pg_roles WHERE rolname=$1", [role]))
        .rowCount
    )
      await client.query(`CREATE ROLE ${role}`);
    await client.query(`GRANT USAGE ON SCHEMA public TO ${role}`);
  }
  const migrations = (
    await readFile(new URL("../apps/backend/migrations.txt", import.meta.url), "utf8")
  )
    .split("\n")
    .filter(Boolean);
  for (const migration of migrations)
    await client.query(
      await readFile(
        new URL(`../apps/backend/${migration}`, import.meta.url),
        "utf8",
      ),
    );
  console.log(
    "Base de test prête ; aucune séquence accordée au rôle applicatif.",
  );
} finally {
  await client.end();
}
