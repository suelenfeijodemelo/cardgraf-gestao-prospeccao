-- Link de contato da loja (ex.: link curto wa.me/message/... das lojas de
-- WhatsApp sem telefone). Espelhado em src/db.ts: o Worker garante a coluna
-- na primeira chamada (ALTER idempotente), então esta migration é o registro
-- da mudança para quem aplica migrations pelo wrangler num banco novo.
-- Migration aplicada não se edita: crie a próxima.

ALTER TABLE lojas ADD COLUMN link_contato TEXT NOT NULL DEFAULT '';
