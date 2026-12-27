import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { transform } from "esbuild";

const execute = promisify(execFile);
const source = await readFile(
  new URL("../apps/backend/src/config.ts", import.meta.url),
  "utf8",
);
const { code } = await transform(source, { loader: "ts", format: "esm" });

function environment(label: string) {
  return {
    JWT_SECRET: `${label}-jwt`,
    STRIPE_SECRET_KEY: `${label}-stripe`,
    STRIPE_WEBHOOK_SECRET: `${label}-webhook`,
    DATABASE_URL: `postgresql://fixture@localhost/${label}`,
  };
}
async function fixture(t: TestContext) {
  await mkdir(".context", { recursive: true });
  const root = await mkdtemp(resolve(".context/backend-config-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const backend = join(root, "apps/backend");
  for (const directory of ["src", "dist"]) {
    await mkdir(join(backend, directory), { recursive: true });
    await writeFile(join(backend, directory, "config.mjs"), code);
  }
  const envFile = (path: string, label: string) =>
    writeFile(
      path,
      Object.entries(environment(label))
        .map(([key, value]) => `${key}=${value}`)
        .join("\n"),
    );
  await envFile(join(root, ".env"), "root");
  await envFile(join(backend, ".env"), "backend");
  const run = async (
    module = "src",
    cwd = root,
    overrides: Record<string, string> = {},
  ): Promise<Record<string, unknown>> => {
    const result = await execute(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        "const { config } = await import(process.argv[1]); console.log(JSON.stringify({ JWT_SECRET: config.JWT_SECRET, STRIPE_SECRET_KEY: config.STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET: config.STRIPE_WEBHOOK_SECRET, DATABASE_URL: config.DATABASE_URL }));",
        pathToFileURL(join(backend, module, "config.mjs")).href,
      ],
      {
        cwd,
        // Use only fixture values; never inherit the developer's backend secrets.
        env: { PATH: process.env.PATH, ...overrides },
      },
    );
    return JSON.parse(result.stdout) as Record<string, unknown>;
  };
  return { root, backend, envFile, run };
}

test("backend configuration uses its own env file when launched from the repository root", async (t) => {
  const { root, run } = await fixture(t);
  await rm(join(root, ".env"));
  assert.deepEqual(await run(), environment("backend"));
});
test("backend configuration works from its workspace and the compiled PM2 entrypoint", async (t) => {
  const { run, backend } = await fixture(t);
  assert.deepEqual(await run("src", backend), environment("backend"));
  assert.deepEqual(await run("dist"), environment("backend"));
});
test("exported deployment variables take precedence over env files", async (t) => {
  const { root, run } = await fixture(t);
  assert.deepEqual(await run("src", root, { JWT_SECRET: "exported-jwt" }), {
    ...environment("backend"),
    JWT_SECRET: "exported-jwt",
  });
});
test("an explicit DOTENV_CONFIG_PATH selects the same file for scripts and runtime", async (t) => {
  const { root, run, envFile } = await fixture(t);
  const path = join(root, "deployment.env");
  await envFile(path, "explicit");
  for (const module of ["src", "dist"])
    assert.deepEqual(
      await run(module, root, { DOTENV_CONFIG_PATH: path }),
      environment("explicit"),
    );
});
test("legacy root env files and deployments with only exported variables remain supported", async (t) => {
  const { root, backend, run } = await fixture(t);
  await rm(join(backend, ".env"));
  assert.deepEqual(await run(), environment("root"));
  await rm(join(root, ".env"));
  assert.deepEqual(
    await run("dist", root, environment("exported")),
    environment("exported"),
  );
});
test("an explicit missing env file does not silently fall back to another configuration", async (t) => {
  const { root, run } = await fixture(t);
  await assert.rejects(
    run("src", root, { DOTENV_CONFIG_PATH: join(root, "missing.env") }),
    /JWT_SECRET/,
  );
});
