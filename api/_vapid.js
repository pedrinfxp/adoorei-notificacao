import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const webPush = require("web-push");

// Default VAPID pair so one-click Vercel deploys work immediately;
// override with VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY env vars in Vercel if desired.
const DEFAULT_PUBLIC_KEY =
  "BHG5-VSKCE3eWF1RwmT3sSLw32VeA4uW-H7t1G6lSIc12n58EcFDfg7yhWz4cYCciowLciCkwtzyXGKut3vhvRA";
const DEFAULT_PRIVATE_KEY =
  "u8uwchACehjYQUPjFY__bV1bxRnA64Cy-bajEL7i2tE";

export function getVapidConfig() {
  const publicKey = (process.env.VAPID_PUBLIC_KEY || DEFAULT_PUBLIC_KEY).trim();
  const privateKey = (process.env.VAPID_PRIVATE_KEY || DEFAULT_PRIVATE_KEY).trim();
  const subject = (process.env.VAPID_SUBJECT || "mailto:push@adoorei-sim.vercel.app").trim();
  return { publicKey, privateKey, subject };
}

export function configureWebPush() {
  const { publicKey, privateKey, subject } = getVapidConfig();
  webPush.setVapidDetails(subject, publicKey, privateKey);
  return webPush;
}
