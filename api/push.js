import { configureWebPush } from "./_vapid.js";

const MAX_DELAY_SEC = 55;
const MAX_ITEMS = 25;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === "object") {
    return req.body;
  }
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? JSON.parse(raw) : {};
}

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(data));
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    sendJson(res, 400, { error: "Invalid JSON body" });
    return;
  }

  const subscription = body?.subscription;
  const rawItems = Array.isArray(body?.items) ? body.items : [];

  if (!subscription || typeof subscription.endpoint !== "string") {
    sendJson(res, 400, { error: "Missing push subscription" });
    return;
  }

  if (rawItems.length === 0) {
    sendJson(res, 400, { error: "Missing notification items" });
    return;
  }

  const items = rawItems
    .slice(0, MAX_ITEMS)
    .map((item, idx) => ({
      delaySec: Math.min(MAX_DELAY_SEC, Math.max(0, Number(item.delaySec) || 0)),
      title: String(item.title || "🥳 Piscou, sorriu, a venda saiu").slice(0, 140),
      body: String(item.body || "Nova Venda: Pix - R$ 44,80").slice(0, 240),
      tag: String(item.tag || `adoorei-${Date.now()}-${idx}`).slice(0, 80),
    }))
    .sort((a, b) => a.delaySec - b.delaySec);

  const webPush = configureWebPush();
  const startMs = Date.now();
  let sent = 0;

  for (const item of items) {
    const targetMs = startMs + item.delaySec * 1000;
    const waitMs = targetMs - Date.now();
    if (waitMs > 0) {
      await sleep(waitMs);
    }

    const payload = JSON.stringify({
      title: item.title,
      body: item.body,
      tag: item.tag,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      url: "/",
    });

    try {
      await webPush.sendNotification(subscription, payload, {
        TTL: 120,
        urgency: "high",
      });
      sent += 1;
    } catch (err) {
      const statusCode = err?.statusCode || 500;
      if (statusCode === 404 || statusCode === 410) {
        sendJson(res, 410, {
          error: "subscription_expired",
          message: "Inscrição push expirada. Reative as notificações no app.",
          sent,
        });
        return;
      }
      sendJson(res, 502, {
        error: "push_failed",
        statusCode,
        message: err?.body || err?.message || "Falha ao enviar push para o provedor.",
        sent,
      });
      return;
    }
  }

  sendJson(res, 200, { ok: true, sent });
}
