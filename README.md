# Adoorei — Simulador de Notificações (PWA iOS)

Site estilo PWA para adicionar à Tela de Início do iPhone e disparar notificações de venda com o ícone e o visual da **Adoorei**.

## Como testar localmente (PC)

```bash
npm run dev
```

Acesse `http://localhost:3000`.

> **Importante para iPhone (iOS 16.4+):** O iOS só libera notificações PWA quando o site está em **HTTPS** (não funciona via IP local HTTP). Para usar no iPhone, publique gratuitamente na Vercel.

## Como publicar na Vercel em 1 minuto

1. Suba esta pasta para um repositório no GitHub (ou use `npx vercel` direto na pasta).
2. Na Vercel, clique em **Add New Project** → importe o projeto → clique em **Deploy** (não precisa configurar build, é 100% estático).
3. Abra o link `https://seu-projeto.vercel.app` no **Safari do iPhone**.
4. Toque em **Compartilhar** → **Adicionar à Tela de Início**.
5. Feche o Safari e abra pelo ícone **Adoorei** na Tela de Início.
6. Toque em **Ativar notificações** → **Permitir**.

## Recursos incluídos

- Ícone e nome **Adoorei** configurados no `manifest.webmanifest` e `apple-touch-icon.png` para aparecer igual na bandeja do iPhone.
- **Sequência "Pilha igual da foto"**: dispara as 7 vendas em ~22 segundos (toque em *Iniciar sequência* e bloqueie o iPhone logo em seguida).
- **Venda personalizada + Fila**: escolha frase pronta ou personalizada, método (`Pix`, `Cartão de crédito`, `Boleto`), valor e atraso em segundos.
- **Chuva automática**: loop contínuo com intervalo e faixa de valores configuráveis.
- **Disparo rápido**: botões prontos com todas as notificações da foto + venda aleatória.
