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

async function cancelAllScheduled() {
  clearUiTimers();
  if (rainTimer) {
    clearTimeout(rainTimer);
    rainTimer = null;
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

async function fireOne({ title, body, tagPrefix = "adoorei" }) {
  const reg = await getRegistration();
  const options = makeNotifOptions(body, tagPrefix);
  const worker = getActiveWorker(reg);

  pulsePreview(title, body);

  if (worker) {
    worker.postMessage({
      type: "SHOW_NOTIFICATION",
      payload: { title, options },
    });
  } else {
    await reg.showNotification(title, options);
  }
}

async function scheduleBatch(items, onDoneMessage = "Sequência finalizada.") {
  await cancelAllScheduled();
  await ensurePermission();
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

  // Keep UI preview & status synced while app is visible
  normalized.forEach((entry, idx) => {
    uiTimers.push(
      setTimeout(() => {
        const orig = items[idx];
        pulsePreview(orig.title, orig.body);
        setStatus(`Enviando (${idx + 1}/${items.length}): ${orig.body}`, "active");
      }, entry.delayMs)
    );
  });

  const maxDelayMs = normalized.reduce((max, x) => Math.max(max, x.delayMs), 0);
  uiTimers.push(
    setTimeout(() => {
      setStatus(onDoneMessage, "done");
    }, maxDelayMs + 800)
  );
}

function populateSelects() {
  // Scenarios
  for (const [key, scenario] of Object.entries(SCENARIOS)) {
    const opt = document.createElement("option");
    opt.value = key;
    opt.textContent = scenario.label;
    scenarioSelect.appendChild(opt);
  }

  // Title presets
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

  // Payment methods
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

  customQueue.forEach((item, i) => {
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
        setStatus(`Agendada para daqui a ${item.delaySec}s (pode bloquear a tela)…`, "active");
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
      setStatus(`Rodando fila (${customQueue.length} vendas)…`, "active");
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
  // Realistic psychological pricing endings (.80, .90, .00, or exact cents)
  const endings = [0.8, 0.9, 0.0, 0.48, 0.69];
  const base = Math.floor(raw);
  const ending = endings[Math.floor(Math.random() * endings.length)];
  return formatCurrencyBR(base + ending);
}

function nextRainDelayMs() {
  const val = rainIntervalSelect.value;
  if (val === "random") {
    return 3000 + Math.floor(Math.random() * 5000);
  }
  return Number(val) || 5000;
}

function setupRainLoop() {
  const scheduleNext = () => {
    const delay = nextRainDelayMs();
    rainTimer = setTimeout(async () => {
      try {
        const title = ADOOREI_TITLES[Math.floor(Math.random() * ADOOREI_TITLES.length)];
        const method = Math.random() < 0.78 ? "Pix" : "Cartão de crédito";
        const amount = pickRainAmount();
        const body = formatSaleBody(method, amount);

        await fireOne({ title, body, tagPrefix: "rain" });
        rainCount += 1;
        setStatus(`Chuva ativa · ${rainCount} venda(s) disparada(s).`, "active");
        if (rainTimer !== null) {
          scheduleNext();
        }
      } catch (err) {
        rainTimer = null;
        setStatus(err.message, "error");
      }
    }, delay);
  };

  $("#btn-rain-start").addEventListener("click", async () => {
    try {
      await cancelAllScheduled();
      await ensurePermission();
      rainCount = 0;

      // Fire first one immediately so the user sees it right away
      const first = generateRandomSale();
      await fireOne({ title: first.title, body: first.body, tagPrefix: "rain" });
      rainCount = 1;
      setStatus("Chuva iniciada · 1ª venda enviada!", "active");

      scheduleNext();
    } catch (err) {
      setStatus(err.message, "error");
    }
  });

  $("#btn-rain-stop").addEventListener("click", async () => {
    await cancelAllScheduled();
    setStatus(`Chuva parada (${rainCount} vendas enviadas).`, "info");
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
      await getRegistration();
      setStatus("Notificações ativadas! Agora você já pode testar ou rodar uma sequência.", "done");
    } catch (err) {
      setStatus(err.message, "error");
    }
  });

  $("#btn-test").addEventListener("click", async () => {
    try {
      await ensurePermission();
      await fireOne({
        title: "🥳 Piscou, sorriu, a venda saiu",
        body: "Nova Venda: Pix - R$ 44,80",
        tagPrefix: "test",
      });
      setStatus("Teste enviado! Bloqueie o iPhone ou puxe a Central de Notificações.", "done");
    } catch (err) {
      setStatus(err.message, "error");
    }
  });

  $("#btn-run").addEventListener("click", async () => {
    try {
      const scenario = SCENARIOS[scenarioSelect.value];
      if (!scenario) return;
      setStatus(`Sequência iniciada (${scenario.items.length} vendas) — pode bloquear a tela!`, "active");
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
    await getRegistration();
    if (isIOSDevice() && !isStandaloneMode()) {
      setStatus("Adicione à Tela de Início do iPhone e abra pelo ícone Adoorei.", "info");
    } else if ("Notification" in window && Notification.permission === "granted") {
      setStatus("Pronto! Toque em Testar uma ou inicie uma sequência.", "done");
    } else {
      setStatus("Toque em Ativar notificações para começar.", "info");
    }
  } catch {
    setStatus("Toque em Ativar notificações para começar.", "info");
  }
}

init();
