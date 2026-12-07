# 🍔 Marcos Lanches — PDV & Cardápio QR de Mesa

Sistema completo de pedidos em mesa via **QR Code** com **Tela de Aguarde em Tempo Real**, confirmação de chegada pelo cliente e **PDV (Balcão / Cozinha / Caixa)** exclusivo para o **Marcos Lanches**.

## Recursos inclusos
- **Cardápio QR sem app para baixar (`/m/01` a `/m/15`):** 47 itens em 9 categorias com adicionais (*Cheddar e Bacon +R$ 5,00*, *Suco ao leite +R$ 2,00*, sabores de refrigerantes e cervejas).
- **Tela de Aguarde inteligente:** acompanhamento em tempo real (`Pedido Enviado` → `Em Preparo` → `Saiu para a Mesa`), botão **"Confirmar que meu pedido chegou"** e opção discreta para pedir itens extras enquanto aguarda.
- **PDV Tempo Real (`/pdv`):** fila Kanban, mapa de mesas, filtro por estação (`Cozinha` / `Bar`), alerta sonoro, chamado de garçom, pedido de conta e fechamento de mesa.
- **Painel Admin (`/admin`):** gerador de QR Codes prontos para imprimir, pausa de itens esgotados em tempo real, gestão de equipe e métricas de SLA.

---

## Como rodar localmente
```bash
npm install
npm start
```
Acesse `http://localhost:3030`.

## Credenciais padrão (recomendado trocar em produção via Variáveis de Ambiente)
- **Gerente (PDV + Admin + QR + Equipe):** `gerente@marcoslanches.com` / `marcos123`
- **Operador Balcão (Somente PDV):** `balcao@marcoslanches.com` / `balcao123`

## Variáveis de ambiente suportadas (Render / Railway)
| Variável | Descrição | Padrão |
| :--- | :--- | :--- |
| `PORT` | Porta do servidor (definida automaticamente pela nuvem) | `3030` |
| `OWNER_EMAIL` | E-mail do gerente | `gerente@marcoslanches.com` |
| `OWNER_PASSWORD` | Senha do gerente | `marcos123` |
| `STAFF_EMAIL` | E-mail do operador de balcão | `balcao@marcoslanches.com` |
| `STAFF_PASSWORD` | Senha do operador de balcão | `balcao123` |
| `DATA_DIR` | Pasta opcional para disco persistente do `db.json` | `./data` |
