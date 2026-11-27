# Arremate

Operação omnichannel de pós-compra para acompanhar pedidos desde a confirmação da compra até a retirada, entrega ou logística reversa.

## O que o sistema cobre

- Loja demonstrativa com catálogo variado e imagens de produtos distintas.
- Painel operacional com visão por status, busca e indicadores de atendimento.
- Retirada em loja, entrega local e envio a partir de uma unidade.
- Sugestão de unidade por estoque, proximidade e capacidade, com opção de ajuste manual.
- Separação, divergências, pedidos parciais e expedições por unidade.
- Confirmação de retirada com código e registro do responsável.
- Consulta pública de pedido por código.
- Trocas, devoluções, histórico de mudanças e indicadores da operação.

## Tecnologias

- Next.js 16, React 19 e TypeScript.
- Cloudflare D1 para persistência e Cloudflare Workers para a API privada de banco.
- Netlify para hospedagem do aplicativo.

## Desenvolvimento local

Requisitos: Node.js 22 ou superior.

```bash
npm install
npm run dev
```

O aplicativo inicia em `http://localhost:3000`. Para carregar pedidos e executar ações localmente, configure as variáveis de ambiente abaixo apontando para um Worker autorizado.

```env
ARREMATE_DB_API_URL=https://<worker>.<subdominio>.workers.dev
ARREMATE_DB_API_SECRET=<segredo-configurado-no-worker>
```

## Cloudflare

O código do Worker de banco está em `worker/db-api.ts` e sua configuração em `worker/wrangler.toml`. A migração do D1 está em `drizzle/0000_eager_jack_flag.sql`.

O Worker recebe chamadas autenticadas com segredo Bearer, limita o tamanho das requisições e a quantidade de instruções por lote. O segredo deve ser armazenado como secret no Cloudflare e como variável secreta de função na Netlify. Nunca adicione `.env`, `.dev.vars` ou credenciais ao Git.

## Netlify

O `netlify.toml` define a compilação com `npm run build` e cabeçalhos de segurança. As rotas de servidor do Next conversam com o Worker; o segredo não é enviado ao navegador. A política CSP dinâmica em `proxy.ts` usa nonce e `strict-dynamic` para bloquear scripts injetados sem autorização, incluindo o badge de hospedagem.

## Dados

Este case de portfólio usa pedidos, produtos, clientes e integrações simulados. As ações demonstram fluxos operacionais e gravam alterações no banco de demonstração; não processam pagamentos nem se conectam a transportadoras reais.

## Crédito

Desenvolvido por LMX Soluções Digitais/Segundo Almeida.

## Acesso público

[arremateflow.netlify.app](https://arremateflow.netlify.app/)
