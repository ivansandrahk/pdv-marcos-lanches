import {
  api,
  subscribeTenantStream,
  showToast,
  escapeHtml,
  formatBRL,
  formatElapsed,
  playSound,
  setThemeColor
} from '../api.js';

export function mountCustomerView(root, { slug, tableNumber }) {
  const paddedTable = String(tableNumber || '01').padStart(2, '0');
  const storagePrefix = `mp_${slug}_m${paddedTable}`;

  const state = {
    loading: true,
    error: null,
    data: null,
    selectedCategory: 'ALL',
    search: '',
    cart: [],
    customerName: localStorage.getItem(`${storagePrefix}_name`) || '',
    tablePin: localStorage.getItem(`${storagePrefix}_pin`) || '',
    waitingMinimized: false,
    selectedWaitingOrderId: null,
    celebrationOrderCode: null,
    tableJustClosed: false,
    // Active modals: null | { type: 'product', product } | { type: 'cart' } | { type: 'comanda' } | { type: 'waiter' } | { type: 'bill' } | { type: 'issue', order }
    modal: null,
    splitPeople: 2,
    submitting: false,
    pendingIdempotencyKey: null
  };

  let unsubSse = null;
  let tickInterval = null;
  let lastOrderStatuses = new Map();

  function getTable() {
    return state.data?.tables?.find((t) => t.number === paddedTable) || null;
  }

  function getSessionOrders() {
    const tb = getTable();
    if (!tb || !tb.sessionId) return [];
    return (state.data?.orders || []).filter(
      (o) => o.tableNumber === paddedTable && o.sessionId === tb.sessionId
    );
  }

  function getActiveOrders() {
    return getSessionOrders().filter((o) => ['PENDING', 'PREPARING', 'DISPATCHED'].includes(o.status));
  }

  async function loadState(silent = false) {
    try {
      const data = await api(`/api/tenants/${encodeURIComponent(slug)}/state`);
      state.data = data;
      state.loading = false;
      state.error = null;
      setThemeColor(data.tenant.accentColor);

      // Detect status changes to play subtle notification sound
      const active = getActiveOrders();
      for (const ord of active) {
        const prev = lastOrderStatuses.get(ord.id);
        if (prev && prev !== ord.status) {
          if (ord.status === 'DISPATCHED') {
            playSound('order');
            showToast(`Pedido #${ord.code} saiu para a sua mesa!`, 'success', 5000);
          } else if (ord.status === 'PREPARING') {
            playSound('status');
          }
        }
        lastOrderStatuses.set(ord.id, ord.status);
      }

      // Check if an order was cancelled by PDV
      for (const ord of getSessionOrders()) {
        const prev = lastOrderStatuses.get(ord.id);
        if (prev && prev !== 'CANCELLED' && ord.status === 'CANCELLED') {
          showToast(`Pedido #${ord.code} cancelado: ${ord.cancelReason || 'Item indisponível'}`, 'error', 6000);
          lastOrderStatuses.set(ord.id, 'CANCELLED');
        }
      }

      if (active.length === 0) {
        state.selectedWaitingOrderId = null;
        state.waitingMinimized = false;
      } else if (!active.some((o) => o.id === state.selectedWaitingOrderId)) {
        state.selectedWaitingOrderId = active[0].id;
      }

      if (!silent) render();
      else render();
    } catch (err) {
      state.loading = false;
      state.error = err.message;
      render();
    }
  }

  function cartSubtotal() {
    return state.cart.reduce((acc, item) => acc + item.unitPrice * item.qty, 0);
  }

  function cartCount() {
    return state.cart.reduce((acc, item) => acc + item.qty, 0);
  }

  async function submitCartOrder() {
    if (state.submitting || state.cart.length === 0) return;
    const tenant = state.data.tenant;
    if (tenant.requireTablePin && !state.tablePin.trim()) {
      showToast('Informe o PIN de 4 dígitos da mesa para enviar o pedido.', 'warning');
      return;
    }

    state.submitting = true;
    render();

    try {
      const idempotencyKey = state.pendingIdempotencyKey || `idem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      state.pendingIdempotencyKey = idempotencyKey;

      const res = await api(`/api/tenants/${encodeURIComponent(slug)}/orders`, {
        method: 'POST',
        body: {
          tableNumber: paddedTable,
          customerName: state.customerName.trim(),
          pin: state.tablePin.trim(),
          idempotencyKey,
          items: state.cart.map((c) => ({
            productId: c.productId,
            qty: c.qty,
            modifiers: c.modifiers,
            notes: c.notes
          }))
        }
      });

      if (state.customerName.trim()) {
        localStorage.setItem(`${storagePrefix}_name`, state.customerName.trim());
      }
      if (state.tablePin.trim()) {
        localStorage.setItem(`${storagePrefix}_pin`, state.tablePin.trim());
      }

      state.cart = [];
      state.modal = null;
      state.pendingIdempotencyKey = null;
      state.waitingMinimized = false;
      state.selectedWaitingOrderId = res.order.id;
      state.tableJustClosed = false;
      playSound('status');
      await loadState(true);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      state.submitting = false;
      render();
    }
  }

  async function confirmOrderArrival(order) {
    if (state.submitting) return;
    state.submitting = true;
    render();
    try {
      await api(`/api/tenants/${encodeURIComponent(slug)}/orders/${order.id}/confirm`, {
        method: 'POST',
        body: {}
      });
      playSound('confirm');
      state.celebrationOrderCode = order.code;
      await loadState(true);
      setTimeout(() => {
        state.celebrationOrderCode = null;
        render();
      }, 1700);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      state.submitting = false;
      render();
    }
  }

  async function reportOrderIssue(order, message) {
    try {
      await api(`/api/tenants/${encodeURIComponent(slug)}/orders/${order.id}/issue`, {
        method: 'POST',
        body: { message }
      });
      state.modal = null;
      showToast('Aviso enviado ao balcão com prioridade! Já estamos verificando.', 'warning', 5000);
      await loadState(true);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function sendTableAlert(type, payload = {}) {
    try {
      await api(`/api/tenants/${encodeURIComponent(slug)}/alerts`, {
        method: 'POST',
        body: {
          tableNumber: paddedTable,
          customerName: state.customerName.trim() || `Mesa ${paddedTable}`,
          type,
          ...payload
        }
      });
      state.modal = null;
      showToast(
        type === 'BILL_REQUEST'
          ? 'Solicitação de conta enviada ao caixa! Já estamos indo até a mesa.'
          : 'Garçom chamado! Já estamos indo até a sua mesa.',
        'success',
        4500
      );
      render();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function renderWaitingOverlay(activeOrders) {
    const order = activeOrders.find((o) => o.id === state.selectedWaitingOrderId) || activeOrders[0];
    if (!order) return '';

    const statusMeta = {
      PENDING: {
        icon: '📨',
        title: 'Pedido enviado ao balcão!',
        desc: 'Recebemos seu pedido. Aguardando a equipe confirmar e iniciar o preparo.',
        step: 1
      },
      PREPARING: {
        icon: '👨‍🍳',
        title: 'Seu pedido está em preparo',
        desc: 'Nossa equipe já está preparando tudo fresquinho para levar até sua mesa.',
        step: 2
      },
      DISPATCHED: {
        icon: '🏃‍♂️',
        title: 'Saiu para a sua mesa!',
        desc: 'O pedido está a caminho. Assim que chegar na mesa, toque no botão verde abaixo.',
        step: 3
      }
    }[order.status] || { icon: '⏳', title: 'Aguardando pedido', desc: '', step: 1 };

    const isDispatched = order.status === 'DISPATCHED';

    return `
      <div class="waiting-overlay ${isDispatched ? 'status-dispatched' : ''}" data-waiting-overlay>
        <div class="waiting-card">
          <div style="display:flex;align-items:center;justify-content:space-between;width:100%;">
            <span class="badge badge-slate">${escapeHtml(state.data.tenant.logoEmoji)} ${escapeHtml(state.data.tenant.name)}</span>
            <span class="badge badge-live"><span class="live-dot"></span> Mesa ${escapeHtml(paddedTable)}</span>
          </div>

          ${activeOrders.length > 1 ? `
            <div class="waiting-order-tabs">
              ${activeOrders.map((o) => `
                <button class="waiting-tab ${o.id === order.id ? 'active' : ''}" data-select-waiting="${o.id}">
                  Pedido #${o.code} ${o.status === 'DISPATCHED' ? '🟢' : '⏳'}
                </button>
              `).join('')}
            </div>
          ` : ''}

          <div class="waiting-pulse-wrap">
            <div class="waiting-pulse-ring"></div>
            <div class="waiting-icon-core">${statusMeta.icon}</div>
          </div>

          <div class="waiting-title">
            <h2>${statusMeta.title}</h2>
            <p>${statusMeta.desc}</p>
          </div>

          <div class="stepper">
            <div class="step-item ${statusMeta.step > 1 ? 'done' : 'active'}">
              <div class="step-dot">${statusMeta.step > 1 ? '✓' : '1'}</div>
              <span class="step-label">Pedido Enviado</span>
            </div>
            <div class="step-item ${statusMeta.step > 2 ? 'done' : statusMeta.step === 2 ? 'active' : ''}">
              <div class="step-dot">${statusMeta.step > 2 ? '✓' : '2'}</div>
              <span class="step-label">Em Preparo</span>
            </div>
            <div class="step-item ${statusMeta.step === 3 ? 'active' : ''}">
              <div class="step-dot">3</div>
              <span class="step-label">Saiu p/ Mesa</span>
            </div>
          </div>

          <div class="waiting-summary">
            <div class="waiting-summary-head">
              <strong>Pedido #${order.code}</strong>
              <span data-live-timer="${order.createdAt}">⏱️ ${formatElapsed(order.createdAt)}</span>
            </div>
            ${order.items.map((it) => `
              <div class="waiting-item-row">
                <div>
                  <strong>${it.qty}x</strong> ${escapeHtml(it.name)}
                  ${it.modifiers?.length ? `<div style="font-size:11.5px;color:#94a3b8;">${escapeHtml(it.modifiers.join(', '))}</div>` : ''}
                  ${it.notes ? `<div style="font-size:11.5px;color:#fbbf24;">Obs: ${escapeHtml(it.notes)}</div>` : ''}
                </div>
                <span style="white-space:nowrap;font-weight:600;">${formatBRL(it.unitPrice * it.qty)}</span>
              </div>
            `).join('')}
            ${order.issue ? `
              <div style="margin-top:10px;padding:8px 10px;border-radius:10px;background:rgba(239,68,68,0.2);border:1px solid rgba(239,68,68,0.45);font-size:12px;color:#fecaca;">
                ⚠️ Pendência avisada ao balcão: "${escapeHtml(order.issue.message)}"
              </div>
            ` : ''}
          </div>

          <button class="confirm-arrival-btn" data-confirm-arrival="${order.id}" ${state.submitting ? 'disabled' : ''}>
            <span>✓</span>
            <span>Confirmar que meu pedido chegou</span>
          </button>

          <button class="extra-order-btn" data-minimize-waiting>
            <span>➕</span>
            <span>Pedir algo extra agora (ex: bebida)</span>
          </button>

          <button class="report-issue-link" data-open-issue="${order.id}">
            Faltou algum item ou veio errado? Avisar o balcão
          </button>
        </div>
      </div>
    `;
  }

  function renderModal() {
    if (!state.modal) return '';

    if (state.modal.type === 'product') {
      const p = state.modal.product;
      const qty = state.modal.qty || 1;
      const selectedMods = state.modal.selectedMods || [];
      const notes = state.modal.notes || '';
      const modExtra = selectedMods.reduce((acc, mName) => {
        const m = (p.modifiers || []).find((x) => x.name === mName);
        return acc + (m ? Number(m.price) : 0);
      }, 0);
      const lineTotal = (Number(p.price) + modExtra) * qty;

      return `
        <div class="modal-backdrop" data-close-backdrop>
          <div class="modal-sheet light">
            <div class="modal-head">
              <div style="display:flex;align-items:center;gap:10px;">
                <span style="font-size:30px;">${escapeHtml(p.emoji || '🍽️')}</span>
                <div>
                  <h3 style="font-size:17px;">${escapeHtml(p.name)}</h3>
                  <div style="font-size:12.5px;color:var(--text-sub);">${formatBRL(p.price)} • ~${p.prepMinutes} min</div>
                </div>
              </div>
              <button class="close-x" data-close-modal>✕</button>
            </div>
            <p style="font-size:13.5px;color:var(--text-sub);margin-bottom:16px;line-height:1.45;">${escapeHtml(p.description)}</p>

            ${(p.modifiers || []).length ? `
              <div class="form-group">
                <label>Personalizações / Adicionais</label>
                ${p.modifiers.map((m) => {
                  const sel = selectedMods.includes(m.name);
                  return `
                    <div class="mod-chip ${sel ? 'selected' : ''}" data-toggle-mod="${escapeHtml(m.name)}">
                      <span>${sel ? '☑️' : '⬜'} ${escapeHtml(m.name)}</span>
                      <span style="font-weight:700;color:${m.price > 0 ? 'var(--brand)' : 'var(--text-sub)'};">
                        ${m.price > 0 ? `+ ${formatBRL(m.price)}` : 'Grátis'}
                      </span>
                    </div>
                  `;
                }).join('')}
              </div>
            ` : ''}

            <div class="form-group">
              <label>Alguma observação? (opcional)</label>
              <input class="input-light" id="prod-notes-input" placeholder="Ex: sem gelo, cortar ao meio..." value="${escapeHtml(notes)}" />
            </div>

            <div style="display:flex;align-items:center;gap:12px;margin-top:18px;">
              <div style="display:flex;align-items:center;gap:10px;background:#f1f5f9;border-radius:12px;padding:6px 10px;">
                <button class="btn btn-sm btn-ghost-light" data-prod-qty="-1">−</button>
                <strong style="min-width:22px;text-align:center;">${qty}</strong>
                <button class="btn btn-sm btn-ghost-light" data-prod-qty="1">+</button>
              </div>
              <button class="btn btn-brand btn-lg" style="flex:1;" data-add-to-cart>
                Adicionar • ${formatBRL(lineTotal)}
              </button>
            </div>
          </div>
        </div>
      `;
    }

    if (state.modal.type === 'cart') {
      const tenant = state.data.tenant;
      return `
        <div class="modal-backdrop" data-close-backdrop>
          <div class="modal-sheet light">
            <div class="modal-head">
              <h3>Seu Pedido • Mesa ${escapeHtml(paddedTable)}</h3>
              <button class="close-x" data-close-modal>✕</button>
            </div>

            ${state.cart.length === 0 ? `<div class="empty-state">Seu carrinho está vazio.</div>` : `
              <div style="display:flex;flex-direction:column;gap:10px;margin-bottom:16px;">
                ${state.cart.map((item, idx) => `
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 12px;background:#f8fafc;border:1px solid var(--border-light);border-radius:12px;">
                    <div>
                      <strong style="font-size:14px;">${item.qty}x ${escapeHtml(item.name)}</strong>
                      ${item.modifiers.length ? `<div style="font-size:12px;color:var(--text-sub);">${escapeHtml(item.modifiers.join(', '))}</div>` : ''}
                      ${item.notes ? `<div style="font-size:12px;color:#b45309;">Obs: ${escapeHtml(item.notes)}</div>` : ''}
                      <div style="font-size:13px;font-weight:700;margin-top:2px;">${formatBRL(item.unitPrice * item.qty)}</div>
                    </div>
                    <button class="btn btn-sm btn-ghost-light" data-remove-cart="${idx}">🗑️</button>
                  </div>
                `).join('')}
              </div>

              <div class="form-group">
                <label>Seu primeiro nome (opcional, facilita a entrega na mesa)</label>
                <input class="input-light" id="cart-name-input" placeholder="Ex: João, Maria..." value="${escapeHtml(state.customerName)}" />
              </div>

              ${tenant.requireTablePin ? `
                <div class="form-group">
                  <label>🔒 PIN de Segurança da Mesa (4 dígitos — solicite ao atendente)</label>
                  <input class="input-light" id="cart-pin-input" maxlength="6" placeholder="Ex: 1234" value="${escapeHtml(state.tablePin)}" />
                </div>
              ` : ''}

              <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 0;border-top:1px solid var(--border-light);margin-bottom:12px;">
                <span style="color:var(--text-sub);font-weight:600;">Total deste pedido</span>
                <strong style="font-size:20px;">${formatBRL(cartSubtotal())}</strong>
              </div>

              <button class="btn btn-brand btn-lg" style="width:100%;" data-submit-order ${state.submitting ? 'disabled' : ''}>
                ${state.submitting ? 'Enviando ao PDV...' : '🚀 Enviar Pedido para o Balcão'}
              </button>
            `}
          </div>
        </div>
      `;
    }

    if (state.modal.type === 'comanda') {
      const orders = getSessionOrders().filter((o) => o.status !== 'CANCELLED');
      const subtotal = orders.reduce((acc, o) => acc + Number(o.total || 0), 0);
      const feePct = state.data.tenant.serviceFeePercent || 0;
      const fee = subtotal * (feePct / 100);
      const grand = subtotal + fee;
      const perPerson = grand / Math.max(1, state.splitPeople);

      return `
        <div class="modal-backdrop" data-close-backdrop>
          <div class="modal-sheet light">
            <div class="modal-head">
              <h3>🧾 Comanda • Mesa ${escapeHtml(paddedTable)}</h3>
              <button class="close-x" data-close-modal>✕</button>
            </div>

            ${orders.length === 0 ? `
              <div class="empty-state" style="color:var(--text-sub);">Nenhum pedido realizado ainda nesta mesa.</div>
            ` : `
              <div style="display:flex;flex-direction:column;gap:10px;margin-bottom:16px;">
                ${orders.map((o) => `
                  <div style="padding:10px 12px;border-radius:12px;background:#f8fafc;border:1px solid var(--border-light);">
                    <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--text-sub);margin-bottom:4px;">
                      <strong>Pedido #${o.code}</strong>
                      <span>${o.status === 'CONFIRMED' ? '✅ Entregue' : '⏳ Em andamento'}</span>
                    </div>
                    ${o.items.map((it) => `
                      <div style="display:flex;justify-content:space-between;font-size:13.5px;">
                        <span>${it.qty}x ${escapeHtml(it.name)}</span>
                        <strong>${formatBRL(it.unitPrice * it.qty)}</strong>
                      </div>
                    `).join('')}
                  </div>
                `).join('')}
              </div>

              <div style="border-top:1px solid var(--border-light);padding-top:12px;display:flex;flex-direction:column;gap:6px;font-size:14px;">
                <div style="display:flex;justify-content:space-between;">
                  <span style="color:var(--text-sub);">Subtotal</span>
                  <span>${formatBRL(subtotal)}</span>
                </div>
                ${feePct > 0 ? `
                  <div style="display:flex;justify-content:space-between;">
                    <span style="color:var(--text-sub);">Serviço opcional (${feePct}%)</span>
                    <span>${formatBRL(fee)}</span>
                  </div>
                ` : ''}
                <div style="display:flex;justify-content:space-between;font-size:18px;font-weight:800;margin-top:4px;">
                  <span>Total Estimado</span>
                  <span>${formatBRL(grand)}</span>
                </div>
              </div>

              <div style="margin-top:14px;padding:12px;background:#f1f5f9;border-radius:12px;display:flex;align-items:center;justify-content:space-between;">
                <span style="font-size:13px;font-weight:600;">Dividir por pessoas:</span>
                <div style="display:flex;align-items:center;gap:8px;">
                  <button class="btn btn-sm btn-ghost-light" data-split="-1">−</button>
                  <strong>${state.splitPeople}x</strong>
                  <button class="btn btn-sm btn-ghost-light" data-split="1">+</button>
                  <span style="font-weight:800;color:var(--brand);margin-left:6px;">${formatBRL(perPerson)}/p</span>
                </div>
              </div>

              <button class="btn btn-brand btn-lg" style="width:100%;margin-top:14px;" data-open-modal="bill">
                💳 Pedir a Conta Agora
              </button>
            `}
          </div>
        </div>
      `;
    }

    if (state.modal.type === 'waiter') {
      const reasons = ['Trazer guardanapos / talheres', 'Limpar a mesa', 'Tirar uma dúvida', 'Atendimento geral'];
      return `
        <div class="modal-backdrop" data-close-backdrop>
          <div class="modal-sheet light">
            <div class="modal-head">
              <h3>🙋 Chamar Garçom • Mesa ${escapeHtml(paddedTable)}</h3>
              <button class="close-x" data-close-modal>✕</button>
            </div>
            <p style="font-size:13.5px;color:var(--text-sub);margin-bottom:14px;">Escolha o motivo para agilizar o atendimento:</p>
            <div style="display:flex;flex-direction:column;gap:8px;">
              ${reasons.map((r) => `
                <button class="btn btn-ghost-light" style="justify-content:flex-start;padding:12px 14px;" data-call-waiter="${escapeHtml(r)}">
                  🔔 ${escapeHtml(r)}
                </button>
              `).join('')}
            </div>
          </div>
        </div>
      `;
    }

    if (state.modal.type === 'bill') {
      const methods = ['Pix', 'Cartão de Crédito', 'Cartão de Débito', 'Dinheiro'];
      return `
        <div class="modal-backdrop" data-close-backdrop>
          <div class="modal-sheet light">
            <div class="modal-head">
              <h3>💳 Pedir a Conta • Mesa ${escapeHtml(paddedTable)}</h3>
              <button class="close-x" data-close-modal>✕</button>
            </div>
            <p style="font-size:13.5px;color:var(--text-sub);margin-bottom:14px;">Como prefere pagar? Assim já levamos a maquininha ou QR Pix prontos:</p>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
              ${methods.map((m) => `
                <button class="btn btn-ghost-light" style="padding:14px;" data-request-bill="${escapeHtml(m)}">
                  ${escapeHtml(m)}
                </button>
              `).join('')}
            </div>
          </div>
        </div>
      `;
    }

    if (state.modal.type === 'issue') {
      const order = state.modal.order;
      const presets = ['Faltou um item do pedido', 'Veio um item diferente / trocado', 'Pedido está demorando muito', 'Item veio frio ou incorreto'];
      return `
        <div class="modal-backdrop" data-close-backdrop>
          <div class="modal-sheet light">
            <div class="modal-head">
              <h3>⚠️ Avisar o Balcão • Pedido #${order.code}</h3>
              <button class="close-x" data-close-modal>✕</button>
            </div>
            <p style="font-size:13px;color:var(--text-sub);margin-bottom:12px;">Selecione o ocorrido para enviarmos um alerta prioritário ao PDV:</p>
            <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px;">
              ${presets.map((msg) => `
                <button class="btn btn-ghost-light" style="justify-content:flex-start;padding:11px 14px;" data-send-issue="${escapeHtml(msg)}">
                  🚨 ${escapeHtml(msg)}
                </button>
              `).join('')}
            </div>
          </div>
        </div>
      `;
    }

    return '';
  }

  function render() {
    if (state.loading) {
      root.innerHTML = `<div class="cust-app" style="display:flex;align-items:center;justify-content:center;min-height:100vh;"><p style="color:var(--text-sub);">Abrindo cardápio da Mesa ${escapeHtml(paddedTable)}...</p></div>`;
      return;
    }

    if (state.error || !state.data) {
      root.innerHTML = `
        <div class="cust-app" style="padding:40px 20px;text-align:center;">
          <h2>Ops! Não foi possível abrir a mesa</h2>
          <p style="color:var(--text-sub);margin:10px 0 20px;">${escapeHtml(state.error || 'Estabelecimento não encontrado.')}</p>
          <button class="btn btn-brand" onclick="window.location.reload()">Tentar novamente</button>
        </div>
      `;
      return;
    }

    const { tenant, categories, products } = state.data;
    document.title = `${tenant.name} • Mesa ${paddedTable}`;

    if (tenant.active === false) {
      root.innerHTML = `
        <div class="cust-app" style="display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:100vh;padding:30px;text-align:center;">
          <div style="font-size:56px;margin-bottom:12px;">⏸️</div>
          <h2 style="font-size:22px;margin-bottom:8px;">${escapeHtml(tenant.name)}</h2>
          <p style="color:var(--text-sub);font-size:14.5px;max-width:320px;line-height:1.5;">
            O cardápio digital via QR Code está temporariamente pausado. Por favor, faça seu pedido diretamente no balcão.
          </p>
        </div>
      `;
      return;
    }
    const activeOrders = getActiveOrders();
    const sessionOrders = getSessionOrders().filter((o) => o.status !== 'CANCELLED');
    const comandaSubtotal = sessionOrders.reduce((acc, o) => acc + Number(o.total || 0), 0);

    if (state.tableJustClosed) {
      root.innerHTML = `
        <div class="cust-app" style="display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:100vh;padding:30px;text-align:center;">
          <div style="font-size:64px;margin-bottom:14px;">🙏</div>
          <h2 style="font-size:24px;margin-bottom:8px;">Obrigado pela visita!</h2>
          <p style="color:var(--text-sub);font-size:14.5px;max-width:320px;line-height:1.5;margin-bottom:24px;">
            A conta da <strong>Mesa ${escapeHtml(paddedTable)}</strong> no <strong>${escapeHtml(tenant.name)}</strong> foi encerrada no caixa. Esperamos vê-lo em breve!
          </p>
          <button class="btn btn-brand btn-lg" data-restart-session>Iniciar novo atendimento nesta mesa</button>
        </div>
      `;
      bindEvents();
      return;
    }

    const searchLower = state.search.trim().toLowerCase();
    const filteredProducts = products.filter((p) => {
      if (state.selectedCategory !== 'ALL' && p.categoryId !== state.selectedCategory) return false;
      if (searchLower && !p.name.toLowerCase().includes(searchLower) && !p.description.toLowerCase().includes(searchLower)) return false;
      return true;
    });

    const groupedCategories = categories
      .map((cat) => ({
        ...cat,
        items: filteredProducts.filter((p) => p.categoryId === cat.id)
      }))
      .filter((g) => g.items.length > 0);

    const primaryActive = activeOrders.find((o) => o.id === state.selectedWaitingOrderId) || activeOrders[0];

    root.innerHTML = `
      <div class="cust-app">
        <header class="cust-header">
          <div class="cust-header-top">
            <div class="cust-brand">
              <div class="cust-logo">${escapeHtml(tenant.logoEmoji)}</div>
              <div style="min-width:0;">
                <h1>${escapeHtml(tenant.name)}</h1>
                <div style="font-size:11.5px;color:#cbd5e1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                  ${escapeHtml(tenant.tagline)}
                </div>
              </div>
            </div>
            <span class="cust-table-pill">📍 Mesa ${escapeHtml(paddedTable)}</span>
          </div>

          <div class="cust-quick-bar">
            <button class="cust-quick-btn" data-open-modal="comanda">
              🧾 Comanda ${comandaSubtotal > 0 ? `(${formatBRL(comandaSubtotal)})` : ''}
            </button>
            <button class="cust-quick-btn" data-open-modal="waiter">
              🙋 Garçom
            </button>
            <button class="cust-quick-btn" data-open-modal="bill">
              💳 Conta
            </button>
          </div>
        </header>

        ${activeOrders.length > 0 && state.waitingMinimized && primaryActive ? `
          <div class="waiting-minimized-banner ${primaryActive.status === 'DISPATCHED' ? 'is-dispatched' : ''}" data-expand-waiting>
            <div>
              <div style="font-size:12.5px;font-weight:800;">
                ${primaryActive.status === 'DISPATCHED' ? '🟢 Pedido a caminho da mesa!' : `⏳ ${activeOrders.length} pedido(s) em andamento`}
              </div>
              <div style="font-size:11.5px;color:#cbd5e1;">
                Pedido #${primaryActive.code} • Toque para acompanhar ou confirmar chegada
              </div>
            </div>
            <span class="btn btn-sm btn-green">Acompanhar</span>
          </div>
        ` : ''}

        <div class="cust-search-wrap">
          <input class="cust-search" id="menu-search" placeholder="🔍 Buscar no cardápio..." value="${escapeHtml(state.search)}" />
        </div>

        <div class="cat-pills">
          <button class="cat-pill ${state.selectedCategory === 'ALL' ? 'active' : ''}" data-cat="ALL">Todos</button>
          ${categories.map((cat) => `
            <button class="cat-pill ${state.selectedCategory === cat.id ? 'active' : ''}" data-cat="${cat.id}">
              ${escapeHtml(cat.icon)} ${escapeHtml(cat.name)}
            </button>
          `).join('')}
        </div>

        <main class="menu-list">
          ${groupedCategories.length === 0 ? `
            <div class="empty-state" style="color:var(--text-sub);">Nenhum item encontrado com essa busca.</div>
          ` : groupedCategories.map((group) => `
            <div class="menu-cat-title">${escapeHtml(group.icon)} ${escapeHtml(group.name)}</div>
            ${group.items.map((p) => `
              <div class="product-card ${p.available ? '' : 'is-unavailable'}" ${p.available ? `data-open-product="${p.id}" style="cursor:pointer;"` : ''}>
                <div class="product-thumb">${escapeHtml(p.emoji || '🍽️')}</div>
                <div class="product-info">
                  <h3>${escapeHtml(p.name)}</h3>
                  <p>${escapeHtml(p.description)}</p>
                  <div class="product-footer">
                    <div>
                      <span class="product-price">${formatBRL(p.price)}</span>
                      <span class="product-time">⏱️ ${p.prepMinutes}m</span>
                    </div>
                    ${p.available
                      ? `<button class="add-circle-btn" type="button">+</button>`
                      : `<span class="badge badge-red" style="color:#b91c1c;background:#fee2e2;">Esgotado</span>`
                    }
                  </div>
                </div>
              </div>
            `).join('')}
          `).join('')}
        </main>

        ${state.cart.length > 0 ? `
          <div class="cart-bar" data-open-modal="cart">
            <div style="display:flex;align-items:center;gap:10px;">
              <span class="cart-count-pill">${cartCount()}</span>
              <strong>Ver pedido e enviar</strong>
            </div>
            <strong style="font-size:16px;">${formatBRL(cartSubtotal())}</strong>
          </div>
        ` : ''}

        ${activeOrders.length > 0 && !state.waitingMinimized ? renderWaitingOverlay(activeOrders) : ''}

        ${state.celebrationOrderCode ? `
          <div class="celebration-banner">
            <div style="font-size:66px;margin-bottom:12px;">✅</div>
            <h2 style="font-size:26px;margin-bottom:6px;">Pedido #${state.celebrationOrderCode} confirmado!</h2>
            <p style="font-size:15px;opacity:0.92;">Bom apetite! Seu app está liberado para o próximo pedido.</p>
          </div>
        ` : ''}

        ${renderModal()}
      </div>
    `;

    bindEvents();
  }

  function bindEvents() {
    const searchEl = root.querySelector('#menu-search');
    if (searchEl) {
      searchEl.addEventListener('input', (e) => {
        state.search = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const nextEl = root.querySelector('#menu-search');
        if (nextEl) {
          nextEl.focus();
          nextEl.setSelectionRange(pos, pos);
        }
      });
    }

    root.querySelectorAll('[data-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedCategory = btn.dataset.cat;
        render();
      });
    });

    root.querySelectorAll('[data-open-product]').forEach((card) => {
      card.addEventListener('click', () => {
        const prod = state.data.products.find((p) => p.id === card.dataset.openProduct);
        if (!prod || !prod.available) return;
        state.modal = { type: 'product', product: prod, qty: 1, selectedMods: [], notes: '' };
        render();
      });
    });

    root.querySelectorAll('[data-open-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.modal = { type: btn.dataset.openModal };
        render();
      });
    });

    root.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.modal = null;
        render();
      });
    });

    const backdrop = root.querySelector('[data-close-backdrop]');
    if (backdrop) {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) {
          state.modal = null;
          render();
        }
      });
    }

    // Product modal controls
    root.querySelectorAll('[data-toggle-mod]').forEach((chip) => {
      chip.addEventListener('click', () => {
        if (!state.modal || state.modal.type !== 'product') return;
        const mName = chip.dataset.toggleMod;
        const idx = state.modal.selectedMods.indexOf(mName);
        if (idx >= 0) state.modal.selectedMods.splice(idx, 1);
        else state.modal.selectedMods.push(mName);
        render();
      });
    });

    const notesInput = root.querySelector('#prod-notes-input');
    if (notesInput && state.modal?.type === 'product') {
      notesInput.addEventListener('input', (e) => {
        state.modal.notes = e.target.value;
      });
    }

    root.querySelectorAll('[data-prod-qty]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!state.modal || state.modal.type !== 'product') return;
        state.modal.qty = Math.max(1, (state.modal.qty || 1) + Number(btn.dataset.prodQty));
        render();
      });
    });

    const addCartBtn = root.querySelector('[data-add-to-cart]');
    if (addCartBtn && state.modal?.type === 'product') {
      addCartBtn.addEventListener('click', () => {
        const p = state.modal.product;
        const modExtra = (state.modal.selectedMods || []).reduce((acc, mName) => {
          const m = (p.modifiers || []).find((x) => x.name === mName);
          return acc + (m ? Number(m.price) : 0);
        }, 0);
        state.cart.push({
          productId: p.id,
          name: p.name,
          qty: state.modal.qty || 1,
          unitPrice: Number((Number(p.price) + modExtra).toFixed(2)),
          modifiers: [...(state.modal.selectedMods || [])],
          notes: (state.modal.notes || '').trim()
        });
        state.modal = null;
        showToast(`${p.name} adicionado ao pedido!`, 'success', 2000);
        render();
      });
    }

    // Cart modal controls
    root.querySelectorAll('[data-remove-cart]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.cart.splice(Number(btn.dataset.removeCart), 1);
        if (state.cart.length === 0) state.modal = null;
        render();
      });
    });

    const nameInput = root.querySelector('#cart-name-input');
    if (nameInput) {
      nameInput.addEventListener('input', (e) => {
        state.customerName = e.target.value;
      });
    }

    const pinInput = root.querySelector('#cart-pin-input');
    if (pinInput) {
      pinInput.addEventListener('input', (e) => {
        state.tablePin = e.target.value;
      });
    }

    const submitBtn = root.querySelector('[data-submit-order]');
    if (submitBtn) {
      submitBtn.addEventListener('click', submitCartOrder);
    }

    // Waiting Screen controls
    root.querySelectorAll('[data-select-waiting]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedWaitingOrderId = btn.dataset.selectWaiting;
        render();
      });
    });

    const confirmBtn = root.querySelector('[data-confirm-arrival]');
    if (confirmBtn) {
      confirmBtn.addEventListener('click', () => {
        const order = getActiveOrders().find((o) => o.id === confirmBtn.dataset.confirmArrival);
        if (order) confirmOrderArrival(order);
      });
    }

    const minBtn = root.querySelector('[data-minimize-waiting]');
    if (minBtn) {
      minBtn.addEventListener('click', () => {
        state.waitingMinimized = true;
        render();
      });
    }

    const expBanner = root.querySelector('[data-expand-waiting]');
    if (expBanner) {
      expBanner.addEventListener('click', () => {
        state.waitingMinimized = false;
        render();
      });
    }

    const openIssueBtn = root.querySelector('[data-open-issue]');
    if (openIssueBtn) {
      openIssueBtn.addEventListener('click', () => {
        const order = getActiveOrders().find((o) => o.id === openIssueBtn.dataset.openIssue);
        if (order) {
          state.modal = { type: 'issue', order };
          render();
        }
      });
    }

    root.querySelectorAll('[data-send-issue]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (state.modal?.type === 'issue') {
          reportOrderIssue(state.modal.order, btn.dataset.sendIssue);
        }
      });
    });

    // Comanda split
    root.querySelectorAll('[data-split]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.splitPeople = Math.max(1, Math.min(20, state.splitPeople + Number(btn.dataset.split)));
        render();
      });
    });

    // Waiter & Bill alerts
    root.querySelectorAll('[data-call-waiter]').forEach((btn) => {
      btn.addEventListener('click', () => sendTableAlert('WAITER_CALL', { message: btn.dataset.callWaiter }));
    });

    root.querySelectorAll('[data-request-bill]').forEach((btn) => {
      btn.addEventListener('click', () => sendTableAlert('BILL_REQUEST', { paymentMethod: btn.dataset.requestBill }));
    });

    const restartBtn = root.querySelector('[data-restart-session]');
    if (restartBtn) {
      restartBtn.addEventListener('click', () => {
        state.tableJustClosed = false;
        loadState();
      });
    }
  }

  // Subscribe to SSE real-time events
  unsubSse = subscribeTenantStream(slug, (eventType, payload) => {
    if (eventType === 'connected') return;
    if (eventType === 'table_closed' && payload.tableNumber === paddedTable) {
      state.tableJustClosed = true;
      state.cart = [];
      state.modal = null;
      loadState(true);
      return;
    }
    loadState(true);
  });

  // Live 1s timer update (DOM-only, zero flicker!)
  tickInterval = setInterval(() => {
    root.querySelectorAll('[data-live-timer]').forEach((el) => {
      const ts = Number(el.dataset.liveTimer);
      if (ts) el.textContent = `⏱️ ${formatElapsed(ts)}`;
    });
  }, 1000);

  loadState();

  return () => {
    if (unsubSse) unsubSse();
    clearInterval(tickInterval);
  };
}
