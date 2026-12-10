import { d1Database, r2Storage } from "@hot-updater/cloudflare";
import { expo } from "@hot-updater/expo";
import { config } from "dotenv";
import { defineConfig, infisical, secret } from "hot-updater";
import { apiKeys, insights, remoteConfig } from "hot-updater/plugins";

config({ path: ".env.hotupdater.rc22", quiet: true });

if (process.env.HOT_UPDATER_CLOUDFLARE_D1_DATABASE_ID === "1a140b73-204a-4bcb-8492-f4760c40a834") {
  throw new Error("The rc14 database is reserved for app 1.5.0. Configure the rc22 database.");
}

export default defineConfig({
  plugins: [apiKeys(), insights(), remoteConfig()],
  build: expo(),
  storage: r2Storage({
    bucketName: process.env.HOT_UPDATER_CLOUDFLARE_R2_BUCKET_NAME || "codex-relay-rc22-storage",
    accountId: process.env.HOT_UPDATER_CLOUDFLARE_ACCOUNT_ID || "e8488f1eee751a6aa2d4831c5de1c3dc",
    credentials: {
      accessKeyId: secret("HOT_UPDATER_CLOUDFLARE_R2_ACCESS_KEY_ID"),
      secretAccessKey: secret("HOT_UPDATER_CLOUDFLARE_R2_SECRET_ACCESS_KEY"),
    },
  }),
  database: d1Database({
    databaseId:
      process.env.HOT_UPDATER_CLOUDFLARE_D1_DATABASE_ID || "c506b378-f360-4787-8888-1c6183d58a2b",
    accountId: process.env.HOT_UPDATER_CLOUDFLARE_ACCOUNT_ID || "e8488f1eee751a6aa2d4831c5de1c3dc",
    cloudflareApiToken: secret("HOT_UPDATER_CLOUDFLARE_API_TOKEN"),
  }),
  updateStrategy: "appVersion", // or "fingerprint"
  secrets: infisical({ projectId: "33b972fc-d37a-457a-8a36-cdb6149b94cf" }),
  signing: { enabled: true, privateKeyPath: "./keys/private-key.pem" },
  nativeBuild: {
    ios: {
      release: {
        bundleIdentifier: "com.gronstudio.codexrelay",
        scheme: "CodexRelay",
        installPods: true,
        signing: { ascApiKey: secret("asc-api-key") },
      },
      simulator: {
        bundleIdentifier: "com.gronstudio.codexrelay",
        scheme: "CodexRelay",
        installPods: true,
        simulator: true,
      },
    },
  },
  patch: {
    enabled: true,
    maxBaseBundles: 2,
  },
});
