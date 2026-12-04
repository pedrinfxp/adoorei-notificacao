# Adoorei — Simulador de Notificações (PWA iOS)

Site estilo PWA para adicionar à Tela de Início do iPhone e disparar notificações de venda com o ícone e o visual da **Adoorei**, usando **Web Push real (APNs)** via Vercel Serverless Functions para continuar disparando **mesmo após sair do app ou bloquear a tela**.

## Como testar localmente (PC)

```bash
npm install
npm run dev
```

Acesse `http://localhost:3000`.

> **Importante para iPhone (iOS 16.4+):** O iOS só libera notificações PWA quando o site está em **HTTPS**. Publique na Vercel (conectando seu repositório GitHub) e abra pelo link HTTPS no Safari do iPhone.

## Como usar no iPhone (após publicar na Vercel)

1. Abra o link `https://seu-projeto.vercel.app` no **Safari do iPhone**.
2. Toque em **Compartilhar** → **Adicionar à Tela de Início**.
3. Feche o Safari e abra pelo ícone **Adoorei** na Tela de Início.
4. Toque em **Ativar notificações** → **Permitir** (isso registra o Push da Apple no aparelho).
5. Toque em **Testar uma** ou **Iniciar sequência** e saia do app / bloqueie a tela imediatamente.

> Se você já tinha adicionado à Tela de Início antes desta atualização, toque em **Ativar notificações** novamente (ou remova e adicione de novo) para atualizar o Service Worker e registrar o Push.

## Variáveis de ambiente opcionais (Vercel)

O projeto já vem pronto para funcionar imediatamente após o deploy. Se quiser usar suas próprias chaves VAPID na Vercel, configure:

- `VAPID_PUBLIC_KEY`
- `VAPID_PRIVATE_KEY`
- `VAPID_SUBJECT` (ex.: `mailto:seu@email.com`)
