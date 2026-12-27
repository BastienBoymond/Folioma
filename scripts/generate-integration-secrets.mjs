import { generateKeyPairSync, randomBytes, randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
const output = process.argv[2];
if (!output)
  throw new Error(
    "Usage : node scripts/generate-integration-secrets.mjs CHEMIN_FICHIER_ENV",
  );
const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwks = {
  keys: [
    {
      ...privateKey.export({ format: "jwk" }),
      kid: randomUUID(),
      use: "sig",
      alg: "RS256",
    },
  ],
};
await writeFile(
  output,
  `OAUTH_JWKS='${JSON.stringify(jwks)}'\nOAUTH_COOKIE_KEYS=${randomBytes(32).toString("hex")},${randomBytes(32).toString("hex")}\n`,
  { flag: "wx", mode: 0o600 },
);
console.log(
  "Secrets créés dans le fichier demandé. Conservez-les entre les déploiements.",
);
