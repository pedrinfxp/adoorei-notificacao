import {
  ADOOREI_TITLES,
  PAYMENT_METHODS,
  QUICK_SALES,
  SCENARIOS,
  formatCurrencyBR,
  formatSaleBody,
  generateRandomSale,
} from "./presets.js";

const $ = (sel) => document.querySelector(sel);

const statusEl = $("#status");
const iosBannerEl = $("#ios-install-banner");
const scenarioSelect = $("#scenario");

const previewBannerEl = $("#preview-banner");
const previewTitleEl = $("#preview-title");
const previewBodyEl = $("#preview-body");
const previewTimeEl = $("#preview-time");

const customForm = $("#custom-form");
const customTitlePreset = $("#custom-title-preset");
const customTitle = $("#custom-title");
const customMethod = $("#custom-method");
const customAmount = $("#custom-amount");
const customBody = $("#custom-body");
const customDelay = $("#custom-delay");
const customQueueEl = $("#custom-queue");
const btnQueueClear = $("#btn-queue-clear");

const rainIntervalSelect = $("#rain-interval");
const rainRangeSelect = $("#rain-range");

const uiTimers = [];
const customQueue = [];
let rainTimer = null;
let rainCount = 0;
let bodyManuallyEdited = false;
let cachedVapidPublicKey = null;
let activeAbortController = null;

function isIOSDevice() {
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

function isStandaloneMode() {
  return (
    window.navigator.standalone === true ||
    window.matchMedia("(display-mode: standalone)").matches
  );
}

function currentHHMM() {
  const now = new Date();
  return now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

function setStatus(text, kind = "info") {
  statusEl.textContent = text;
  statusEl.dataset.kind = kind;
}

function updatePreview(title, body) {
  previewTitleEl.textContent = title || "🥳 Piscou, sorriu, a venda saiu";
  previewBodyEl.textContent = body || "Nova Venda: Pix - R$ 44,80";
  previewTimeEl.textContent = currentHHMM();
}

function pulsePreview(title, body) {
  updatePreview(title, body);
  previewBannerEl.classList.remove("pulse");
  void previewBannerEl.offsetWidth;
  previewBannerEl.classList.add("pulse");
  setTimeout(() => previewBannerEl.classList.remove("pulse"), 500);
}

function clearUiTimers() {
  while (uiTimers.length) clearTimeout(uiTimers.pop());
}

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function uint8ArraysEqual(a, b) {
  if (!a || !b || a.byteLength !== b.byteLength) return false;
  for (let i = 0; i < a.byteLength; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

async function getRegistration() {
  if (!("serviceWorker" in navigator)) {
    throw new Error("Service Workers não são suportados neste navegador.");
  }
  const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  await navigator.serviceWorker.ready;
  return reg;
}

function getActiveWorker(reg) {
  return reg.active || navigator.serviceWorker.controller || reg.waiting || reg.installing;
}

async function fetchVapidPublicKey() {
  if (cachedVapidPublicKey) return cachedVapidPublicKey;
  const res = await fetch("/api/vapid-public-key", { cache: "no-store" });
  if (!res.ok) {
    throw new Error("Endpoint /api/vapid-public-key indisponível.");
  }
  const data = await res.json();
  if (!data?.publicKey) {
    throw new Error("Chave pública VAPID não encontrada.");
  }
  cachedVapidPublicKey = data.publicKey;
  return cachedVapidPublicKey;
}

async function getOrCreatePushSubscription({ forceRefresh = false } = {}) {
  const reg = await getRegistration();
  if (!("pushManager" in reg)) {
    return null;
  }

  const publicKey = await fetchVapidPublicKey();
  const appServerKey = urlBase64ToUint8Array(publicKey);

  let sub = await reg.pushManager.getSubscription();
  if (sub && forceRefresh) {
    await sub.unsubscribe().catch(() => {});
    sub = null;
  } else if (sub && sub.options?.applicationServerKey) {
    const existingKey = new Uint8Array(sub.options.applicationServerKey);
    if (!uint8ArraysEqual(existingKey, appServerKey)) {
      await sub.unsubscribe().catch(() => {});
      sub = null;
    }
  }

  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: appServerKey,
    });
  }

  return sub.toJSON();
}

async function cancelAllScheduled() {
  clearUiTimers();
  if (rainTimer) {
    clearTimeout(rainTimer);
    rainTimer = null;
  }
  if (activeAbortController) {
    activeAbortController.abort();
    activeAbortController = null;
  }
  try {
    const reg = await navigator.serviceWorker.getRegistration("/");
    const worker = reg && getActiveWorker(reg);
    if (worker) {
      worker.postMessage({ type: "CANCEL_BATCH" });
    }
  } catch {
    // ignore if SW not registered yet
  }
}

async function ensurePermission() {
  if (isIOSDevice() && !isStandaloneMode()) {
    throw new Error(
      "No iPhone, toque em Compartilhar → Adicionar à Tela de Início e abra pelo ícone Adoorei."
    );
  }
  if (!("Notification" in window)) {
    throw new Error("Notificações não são suportadas neste navegador.");
  }
  if (Notification.permission === "granted") return;
  if (Notification.permission === "denied") {
    throw new Error("Notificações bloqueadas. Ative em Ajustes → Notificações → Adoorei.");
  }
  const result = await Notification.requestPermission();
  if (result !== "granted") {
    throw new Error("Permissão de notificação não concedida.");
  }
}

function makeNotifOptions(body, tagPrefix = "adoorei") {
  return {
    body,
    tag: `${tagPrefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    silent: false,
  };
}

async function sendViaWebPush(items, { signal } = {}) {
  let subscription = await getOrCreatePushSubscription();
  if (!subscription) {
    throw new Error("PushManager indisponível neste navegador.");
  }

  const payloadItems = items.map((item, idx) => ({
    delaySec: Math.max(0, Number(item.delaySec) || 0),
    title: item.title,
    body: item.body,
    tag: `${item.tagPrefix || "adoorei"}-${Date.now()}-${idx}-${Math.random()
      .toString(36)
      .slice(2, 6)}`,
  }));

  const postPush = async (sub) =>
    fetch("/api/push", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subscription: sub, items: payloadItems }),
      keepalive: true,
      signal,
    });

  let res = await postPush(subscription);

  if (res.status === 410) {
    subscription = await getOrCreatePushSubscription({ forceRefresh: true });
    res = await postPush(subscription);
  }

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData?.message || `Erro no push (${res.status})`);
  }

  return res.json();
}

async function fireLocalFallback({ title, body, tagPrefix = "adoorei" }) {
  const reg = await getRegistration();
  const options = makeNotifOptions(body, tagPrefix);
  const worker = getActiveWorker(reg);

  if (worker) {
    worker.postMessage({
      type: "SHOW_NOTIFICATION",
      payload: { title, options },
    });
  } else {
    await reg.showNotification(title, options);
  }
}

async function fireOne({ title, body, tagPrefix = "adoorei" }) {
  pulsePreview(title, body);
  try {
    await sendViaWebPush([{ delaySec: 0, title, body, tagPrefix }]);
  } catch (err) {
    if (err.name === "AbortError") return;
    await fireLocalFallback({ title, body, tagPrefix });
  }
}

async function scheduleBatch(items, onDoneMessage = "Sequência finalizada.") {
  await cancelAllScheduled();
  await ensurePermission();

  // Keep UI preview & status synced while app is visible
  items.forEach((item, idx) => {
    const delayMs = Math.max(0, Number(item.delaySec) || 0) * 1000;
    uiTimers.push(
      setTimeout(() => {
        pulsePreview(item.title, item.body);
        setStatus(`Enviando (${idx + 1}/${items.length}): ${item.body}`, "active");
      }, delayMs)
    );
  });

  try {
    activeAbortController = new AbortController();
    await sendViaWebPush(items, { signal: activeAbortController.signal });
    setStatus(onDoneMessage, "done");
  } catch (err) {
    if (err.name === "AbortError") return;

    // Fallback to local Service Worker scheduling if API is unreachable
    const reg = await getRegistration();
    const worker = getActiveWorker(reg);
    const normalized = items.map((item, idx) => ({
      delayMs: Math.max(0, Number(item.delaySec) || 0) * 1000,
      title: item.title,
      options: makeNotifOptions(item.body, `seq-${idx}`),
    }));

    if (worker) {
      worker.postMessage({
        type: "SCHEDULE_BATCH",
        payload: { items: normalized },
      });
    } else {
      for (const entry of normalized) {
        uiTimers.push(
          setTimeout(() => {
            reg.showNotification(entry.title, entry.options);
          }, entry.delayMs)
        );
      }
    }

    const maxDelayMs = normalized.reduce((max, x) => Math.max(max, x.delayMs), 0);
    uiTimers.push(
      setTimeout(() => {
        setStatus(`${onDoneMessage} (modo local)`, "done");
      }, maxDelayMs + 800)
    );
  } finally {
    activeAbortController = null;
  }
}

function populateSelects() {
  for (const [key, scenario] of Object.entries(SCENARIOS)) {
    const opt = document.createElement("option");
    opt.value = key;
    opt.textContent = scenario.label;
    scenarioSelect.appendChild(opt);
  }

  ADOOREI_TITLES.forEach((phrase) => {
    const opt = document.createElement("option");
    opt.value = phrase;
    opt.textContent = phrase;
    customTitlePreset.appendChild(opt);
  });
  const customOpt = document.createElement("option");
  customOpt.value = "__custom__";
  customOpt.textContent = "✏️ Personalizada (digitar frase)";
  customTitlePreset.appendChild(customOpt);

  customTitle.value = ADOOREI_TITLES[0];

  PAYMENT_METHODS.forEach((method) => {
    const opt = document.createElement("option");
    opt.value = method;
    opt.textContent = method;
    customMethod.appendChild(opt);
  });
}

function syncBodyFromMethodAndAmount() {
  if (bodyManuallyEdited && customBody.value.trim() !== "") return;
  customBody.value = formatSaleBody(customMethod.value, customAmount.value);
}

function syncPreviewFromForm() {
  const title = customTitle.value.trim() || ADOOREI_TITLES[0];
  const body = customBody.value.trim() || formatSaleBody(customMethod.value, customAmount.value);
  updatePreview(title, body);
}

function renderCustomQueue() {
  if (customQueue.length === 0) {
    customQueueEl.hidden = true;
    btnQueueClear.hidden = true;
    customQueueEl.replaceChildren();
    return;
  }

  customQueueEl.hidden = false;
  btnQueueClear.hidden = false;
  customQueueEl.replaceChildren();

  customQueue.forEach((item) => {
    const li = document.createElement("li");
    li.textContent = `+${item.delaySec}s · ${item.title} — ${item.body}`;
    customQueueEl.appendChild(li);
  });
}

function readCustomForm() {
  const title = customTitle.value.trim();
  const body = customBody.value.trim();
  const delaySec = Math.max(0, Number(customDelay.value) || 0);

  if (!title) throw new Error("Preencha o título da notificação.");
  if (!body) throw new Error("Preencha o texto da notificação.");

  return { title, body, delaySec };
}

function setupCustomForm() {
  customTitlePreset.addEventListener("change", () => {
    if (customTitlePreset.value === "__custom__") {
      customTitle.value = "";
      customTitle.focus();
    } else {
      customTitle.value = customTitlePreset.value;
    }
    syncPreviewFromForm();
  });

  customTitle.addEventListener("input", () => {
    const matching = ADOOREI_TITLES.includes(customTitle.value);
    customTitlePreset.value = matching ? customTitle.value : "__custom__";
    syncPreviewFromForm();
  });

  customMethod.addEventListener("change", () => {
    bodyManuallyEdited = false;
    syncBodyFromMethodAndAmount();
    syncPreviewFromForm();
  });

  customAmount.addEventListener("input", () => {
    bodyManuallyEdited = false;
    syncBodyFromMethodAndAmount();
    syncPreviewFromForm();
  });

  customBody.addEventListener("input", () => {
    bodyManuallyEdited = customBody.value.trim().length > 0;
    syncPreviewFromForm();
  });

  customForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const item = readCustomForm();
      if (item.delaySec === 0) {
        await ensurePermission();
        await fireOne(item);
        setStatus("Venda enviada agora.", "done");
      } else {
        setStatus(
          `Agendada para daqui a ${item.delaySec}s — pode sair do app ou bloquear a tela!`,
          "active"
        );
        await scheduleBatch([item], "Venda agendada enviada.");
      }
    } catch (err) {
      setStatus(err.message, "error");
    }
  });

  $("#btn-custom-now").addEventListener("click", async () => {
    try {
      const item = readCustomForm();
      await ensurePermission();
      await fireOne(item);
      setStatus("Venda enviada agora.", "done");
    } catch (err) {
      setStatus(err.message, "error");
    }
  });

  $("#btn-queue-add").addEventListener("click", () => {
    try {
      const item = readCustomForm();
      customQueue.push(item);
      renderCustomQueue();
      setStatus(`Adicionada à fila (${customQueue.length} vendas).`, "done");
    } catch (err) {
      setStatus(err.message, "error");
    }
  });

  $("#btn-queue-run").addEventListener("click", async () => {
    try {
      if (customQueue.length === 0) {
        throw new Error("A fila está vazia. Adicione vendas primeiro.");
      }
      setStatus(
        `Rodando fila (${customQueue.length} vendas) — pode sair do app!`,
        "active"
      );
      await scheduleBatch(customQueue, "Fila de vendas finalizada.");
    } catch (err) {
      setStatus(err.message, "error");
    }
  });

  btnQueueClear.addEventListener("click", () => {
    customQueue.length = 0;
    renderCustomQueue();
    setStatus("Fila limpa.", "info");
  });
}

function pickRainAmount() {
  const range = rainRangeSelect.value;
  let min = 44.8;
  let max = 197.9;
  if (range === "low") {
    min = 29.9;
    max = 97.0;
  } else if (range === "high") {
    min = 97.0;
    max = 497.0;
  }
  const raw = min + Math.random() * (max - min);
  const endings = [0.8, 0.9, 0.0, 0.48, 0.69];
  const base = Math.floor(raw);
  const ending = endings[Math.floor(Math.random() * endings.length)];
  return formatCurrencyBR(base + ending);
}

function nextRainDelaySec() {
  const val = rainIntervalSelect.value;
  if (val === "random") {
    return 3 + Math.floor(Math.random() * 5);
  }
  return Math.max(2, Math.round((Number(val) || 5000) / 1000));
}

function buildRainWave(maxDurationSec = 45) {
  const wave = [];
  let cursor = 0;
  while (cursor <= maxDurationSec && wave.length < 12) {
    const title = ADOOREI_TITLES[Math.floor(Math.random() * ADOOREI_TITLES.length)];
    const method = Math.random() < 0.78 ? "Pix" : "Cartão de crédito";
    const amount = pickRainAmount();
    wave.push({
      delaySec: cursor,
      title,
      body: formatSaleBody(method, amount),
      tagPrefix: "rain",
    });
    cursor += nextRainDelaySec();
  }
  return wave;
}

function setupRainLoop() {
  $("#btn-rain-start").addEventListener("click", async () => {
    try {
      await cancelAllScheduled();
      await ensurePermission();
      rainCount = 0;

      const wave = buildRainWave(45);
      rainCount = wave.length;
      setStatus(
        `Chuva enviada (${wave.length} vendas pelos próximos ~45s) — pode sair do app!`,
        "active"
      );

      await scheduleBatch(wave, `Chuva finalizada (${rainCount} vendas enviadas).`);
    } catch (err) {
      setStatus(err.message, "error");
    }
  });

  $("#btn-rain-stop").addEventListener("click", async () => {
    await cancelAllScheduled();
    setStatus("Chuva parada.", "info");
  });
}

function populateQuickSales() {
  const quickList = $("#quick-list");

  $("#btn-random-sale").addEventListener("click", async () => {
    try {
      await ensurePermission();
      const sale = generateRandomSale();
      await fireOne({ title: sale.title, body: sale.body, tagPrefix: "rand" });
      setStatus(`Enviada: ${sale.body}`, "done");
    } catch (err) {
      setStatus(err.message, "error");
    }
  });

  QUICK_SALES.forEach((sale, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn btn-ghost quick-btn";

    const t = document.createElement("span");
    t.className = "quick-btn-title";
    t.textContent = sale.title;

    const b = document.createElement("span");
    b.className = "quick-btn-body";
    b.textContent = sale.body;

    btn.append(t, b);
    btn.addEventListener("click", async () => {
      try {
        await ensurePermission();
        await fireOne({ title: sale.title, body: sale.body, tagPrefix: `quick-${i}` });
        setStatus(`Enviada: ${sale.body}`, "done");
      } catch (err) {
        setStatus(err.message, "error");
      }
    });

    quickList.appendChild(btn);
  });
}

async function init() {
  populateSelects();
  setupCustomForm();
  setupRainLoop();
  populateQuickSales();
  syncPreviewFromForm();

  if (isIOSDevice() && !isStandaloneMode()) {
    iosBannerEl.hidden = false;
  }

  if (!window.isSecureContext) {
    setStatus("Notificações exigem HTTPS (use na Vercel ou localhost).", "error");
    return;
  }

  $("#btn-enable").addEventListener("click", async () => {
    try {
      await ensurePermission();
      await getOrCreatePushSubscription();
      setStatus(
        "Push em segundo plano ativo! Agora funciona mesmo saindo do app ou bloqueando a tela.",
        "done"
      );
    } catch (err) {
      setStatus(err.message, "error");
    }
  });

  $("#btn-test").addEventListener("click", async () => {
    try {
      await ensurePermission();
      setStatus("Enviando teste em 3s — pode sair do app ou bloquear o iPhone!", "active");
      await scheduleBatch(
        [
          {
            delaySec: 3,
            title: "🥳 Piscou, sorriu, a venda saiu",
            body: "Nova Venda: Pix - R$ 44,80",
            tagPrefix: "test",
          },
        ],
        "Teste enviado via Push!"
      );
    } catch (err) {
      setStatus(err.message, "error");
    }
  });

  $("#btn-run").addEventListener("click", async () => {
    try {
      const scenario = SCENARIOS[scenarioSelect.value];
      if (!scenario) return;
      setStatus(
        `Sequência iniciada (${scenario.items.length} vendas) — pode sair do app ou bloquear a tela!`,
        "active"
      );
      await scheduleBatch(scenario.items, "Sequência finalizada! Veja na tela de bloqueio.");
    } catch (err) {
      setStatus(err.message, "error");
    }
  });

  $("#btn-stop").addEventListener("click", async () => {
    await cancelAllScheduled();
    setStatus("Sequência parada.", "info");
  });

  try {
    const reg = await getRegistration();
    if (isIOSDevice() && !isStandaloneMode()) {
      setStatus("Adicione à Tela de Início do iPhone e abra pelo ícone Adoorei.", "info");
    } else if ("Notification" in window && Notification.permission === "granted") {
      // Ensure push subscription is registered silently if permission already granted
      await getOrCreatePushSubscription().catch(() => {});
      const hasSub = await reg.pushManager?.getSubscription();
      if (hasSub) {
        setStatus(
          "Push em segundo plano pronto! Pode iniciar uma sequência e sair do app.",
          "done"
        );
      } else {
        setStatus("Toque em Ativar notificações para registrar o Push no iPhone.", "info");
      }
    } else {
      setStatus("Toque em Ativar notificações para começar.", "info");
    }
  } catch {
    setStatus("Toque em Ativar notificações para começar.", "info");
  }
}

init();
