# Atendente do WhatsApp (IA)

**Conexão com o WhatsApp: 360dialog** (parceiro oficial do Meta), número oficial da pizzaria em coexistência (continua no celular).
- Webhook no 360dialog (API Settings do número): URL da função + cabeçalho `x-elite-chave` com a palavra secreta (`WHATSAPP_VERIFY_TOKEN`).
- Segredos: `ANTHROPIC_API_KEY`, `DIALOG_API_KEY`, `WHATSAPP_VERIFY_TOKEN`.
- Quando a equipe responde um cliente pelo celular, a IA fica 2 h sem responder esse cliente.
- `ATENDENTE_SO_PARA` (arquivo `functions/.env.sistema-elite-amarilis`): modo teste, só responde esses números. Vazio = todo mundo.

_(As instruções abaixo sobre token e app do Meta são da primeira versão, direto no Meta, e não valem mais.)_

O cliente conversa no WhatsApp, a IA (Claude) atende pelo cardápio do banco e, quando o cliente confirma, o pedido entra no sistema igual a um pedido do cardápio online: sai a via no caixa, saem os papéis da cozinha, e o caixa aceita na tela. O pedido vem marcado com `viaWhatsapp: true`.

- O preço é sempre calculado pelo cardápio do banco (`cardapio.js`). A IA não decide preço.
- Loja fechada (horário do cardápio online): a IA tira dúvidas, mas não envia pedido.
- Combos com "leve junto" e cupons ficam só no cardápio online.
- Conversas ficam em `whatsapp_conversas` (some depois de 3 h parada). As regras do banco já bloqueiam essas coleções para o público.

## Publicar (no computador do Thiago, no PowerShell, na pasta do projeto)

Só na primeira vez:

```
npm install -g firebase-tools
firebase login
firebase use sistema-elite-amarilis
cd functions
npm install
cd ..
```

Segredos (o Firebase pergunta o valor; **nunca** coloque no código nem no GitHub):

```
firebase functions:secrets:set ANTHROPIC_API_KEY
firebase functions:secrets:set WHATSAPP_TOKEN
firebase functions:secrets:set WHATSAPP_APP_SECRET
firebase functions:secrets:set WHATSAPP_VERIFY_TOKEN
```

- `ANTHROPIC_API_KEY`: a chave da API (platform.claude.com).
- `WHATSAPP_TOKEN`: o token do Meta (para teste, o de 24 h; depois, o permanente do usuário do sistema).
- `WHATSAPP_APP_SECRET`: Meta for Developers > seu app > Configurações do app > Básico > Chave secreta do app.
- `WHATSAPP_VERIFY_TOKEN`: invente uma palavra (ex.: `elite-pizzaria-2026`). A mesma vai no Meta.

Publicar:

```
firebase deploy --only functions
```

Na primeira vez ele pergunta `WHATSAPP_PHONE_ID`: é a "Identificação do número de telefone" do Meta.
No fim ele mostra o link da função (termina em `/whatsapp`).

## Ligar no Meta

Meta for Developers > app > WhatsApp > Configuração:
1. **URL de retorno de chamada**: o link da função.
2. **Verificar token**: a palavra do `WHATSAPP_VERIFY_TOKEN`.
3. Verificar e salvar. Depois, em **Campos do webhook**, assine **messages**.

## Trocar o token (quando vencer) ou o número

```
firebase functions:secrets:set WHATSAPP_TOKEN
firebase deploy --only functions
```

Número novo: mude `WHATSAPP_PHONE_ID` no arquivo `functions/.env.sistema-elite-amarilis` e publique de novo.

## Ver erros

Console do Firebase > Functions > whatsapp > Registros.
