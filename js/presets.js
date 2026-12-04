/** Presets e frases autênticas estilo Adoorei */

export const ADOOREI_TITLES = [
  "🥳 Piscou, sorriu, a venda saiu",
  "🤑 Avisa o china que tá voando hoje",
  "🌪️ Mais uma venda Ludmillo",
  "💸 Maoê, quem quer dinheiro?",
  "Ao infinito e além! 🚀",
  "🔥 Tá caindo Pix na conta!",
  "💰 Mais um pedido aprovado!",
  "⚡ Venda confirmada na hora!",
  "🚀 Hoje ninguém segura!",
  "🎯 Conversão lá em cima!",
];

export const PAYMENT_METHODS = [
  "Pix",
  "Cartão de crédito",
  "Boleto",
];

export const SAMPLE_AMOUNTS = [
  "44,80",
  "51,48",
  "59,90",
  "68,09",
  "89,90",
  "97,00",
  "111,69",
  "147,00",
  "197,90",
  "249,90",
];

export function formatSaleBody(method, amount) {
  const cleanAmount = String(amount || "44,80").trim();
  const formattedAmount = cleanAmount.startsWith("R$") ? cleanAmount : `R$ ${cleanAmount}`;
  return `Nova Venda: ${method} - ${formattedAmount}`;
}

export function formatCurrencyBR(num) {
  return num.toFixed(2).replace(".", ",");
}

export function generateRandomSale() {
  const title = ADOOREI_TITLES[Math.floor(Math.random() * ADOOREI_TITLES.length)];
  // Pix is more frequent in checkout bursts (~75%)
  const roll = Math.random();
  const method = roll < 0.75 ? "Pix" : roll < 0.95 ? "Cartão de crédito" : "Boleto";
  const amount = SAMPLE_AMOUNTS[Math.floor(Math.random() * SAMPLE_AMOUNTS.length)];
  return {
    title,
    body: formatSaleBody(method, amount),
    method,
    amount,
  };
}

/** Exatamente as notificações da foto enviada pelo usuário */
export const QUICK_SALES = [
  {
    title: "🥳 Piscou, sorriu, a venda saiu",
    body: "Nova Venda: Pix - R$ 44,80",
    method: "Pix",
    amount: "44,80",
  },
  {
    title: "🤑 Avisa o china que tá voando hoje",
    body: "Nova Venda: Pix - R$ 44,80",
    method: "Pix",
    amount: "44,80",
  },
  {
    title: "🤑 Avisa o china que tá voando hoje",
    body: "Nova Venda: Pix - R$ 111,69",
    method: "Pix",
    amount: "111,69",
  },
  {
    title: "🌪️ Mais uma venda Ludmillo",
    body: "Nova Venda: Pix - R$ 59,90",
    method: "Pix",
    amount: "59,90",
  },
  {
    title: "💸 Maoê, quem quer dinheiro?",
    body: "Nova Venda: Pix - R$ 44,80",
    method: "Pix",
    amount: "44,80",
  },
  {
    title: "Ao infinito e além! 🚀",
    body: "Nova Venda: Cartão de crédito - R$ 68,09",
    method: "Cartão de crédito",
    amount: "68,09",
  },
  {
    title: "🥳 Piscou, sorriu, a venda saiu",
    body: "Nova Venda: Pix - R$ 51,48",
    method: "Pix",
    amount: "51,48",
  },
];

export const SCENARIOS = {
  pilhaDaFoto: {
    label: "Pilha igual da foto (7 vendas · ~22s)",
    items: [
      { delaySec: 3, title: "🥳 Piscou, sorriu, a venda saiu", body: "Nova Venda: Pix - R$ 51,48" },
      { delaySec: 6, title: "Ao infinito e além! 🚀", body: "Nova Venda: Cartão de crédito - R$ 68,09" },
      { delaySec: 9, title: "💸 Maoê, quem quer dinheiro?", body: "Nova Venda: Pix - R$ 44,80" },
      { delaySec: 12, title: "🌪️ Mais uma venda Ludmillo", body: "Nova Venda: Pix - R$ 59,90" },
      { delaySec: 15, title: "🤑 Avisa o china que tá voando hoje", body: "Nova Venda: Pix - R$ 111,69" },
      { delaySec: 18, title: "🤑 Avisa o china que tá voando hoje", body: "Nova Venda: Pix - R$ 44,80" },
      { delaySec: 22, title: "🥳 Piscou, sorriu, a venda saiu", body: "Nova Venda: Pix - R$ 44,80" },
    ],
  },

  rajadaRapida: {
    label: "Rajada rápida de Pix (10 vendas · ~20s)",
    items: [
      { delaySec: 2, title: "🥳 Piscou, sorriu, a venda saiu", body: "Nova Venda: Pix - R$ 44,80" },
      { delaySec: 4, title: "🤑 Avisa o china que tá voando hoje", body: "Nova Venda: Pix - R$ 89,90" },
      { delaySec: 6, title: "💸 Maoê, quem quer dinheiro?", body: "Nova Venda: Pix - R$ 44,80" },
      { delaySec: 8, title: "🌪️ Mais uma venda Ludmillo", body: "Nova Venda: Pix - R$ 111,69" },
      { delaySec: 10, title: "🔥 Tá caindo Pix na conta!", body: "Nova Venda: Pix - R$ 59,90" },
      { delaySec: 12, title: "Ao infinito e além! 🚀", body: "Nova Venda: Cartão de crédito - R$ 147,00" },
      { delaySec: 14, title: "🤑 Avisa o china que tá voando hoje", body: "Nova Venda: Pix - R$ 44,80" },
      { delaySec: 16, title: "⚡ Venda confirmada na hora!", body: "Nova Venda: Pix - R$ 97,00" },
      { delaySec: 18, title: "🥳 Piscou, sorriu, a venda saiu", body: "Nova Venda: Pix - R$ 197,90" },
      { delaySec: 20, title: "🚀 Hoje ninguém segura!", body: "Nova Venda: Pix - R$ 68,09" },
    ],
  },

  relampago5: {
    label: "Disparo relâmpago (5 vendas · ~10s)",
    items: [
      { delaySec: 2, title: "🥳 Piscou, sorriu, a venda saiu", body: "Nova Venda: Pix - R$ 44,80" },
      { delaySec: 4, title: "🤑 Avisa o china que tá voando hoje", body: "Nova Venda: Pix - R$ 111,69" },
      { delaySec: 6, title: "🌪️ Mais uma venda Ludmillo", body: "Nova Venda: Pix - R$ 59,90" },
      { delaySec: 8, title: "💸 Maoê, quem quer dinheiro?", body: "Nova Venda: Pix - R$ 44,80" },
      { delaySec: 10, title: "Ao infinito e além! 🚀", body: "Nova Venda: Cartão de crédito - R$ 68,09" },
    ],
  },

  escalaModerada: {
    label: "Escala moderada (6 vendas · ~28s)",
    items: [
      { delaySec: 3, title: "🥳 Piscou, sorriu, a venda saiu", body: "Nova Venda: Pix - R$ 49,90" },
      { delaySec: 8, title: "💰 Mais um pedido aprovado!", body: "Nova Venda: Cartão de crédito - R$ 129,90" },
      { delaySec: 13, title: "🤑 Avisa o china que tá voando hoje", body: "Nova Venda: Pix - R$ 97,00" },
      { delaySec: 18, title: "🌪️ Mais uma venda Ludmillo", body: "Nova Venda: Pix - R$ 59,90" },
      { delaySec: 23, title: "💸 Maoê, quem quer dinheiro?", body: "Nova Venda: Pix - R$ 197,00" },
      { delaySec: 28, title: "Ao infinito e além! 🚀", body: "Nova Venda: Cartão de crédito - R$ 249,90" },
    ],
  },
};
