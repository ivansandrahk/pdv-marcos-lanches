import {
  api,
  subscribeTenantStream,
  showToast,
  escapeHtml,
  formatBRL,
  formatElapsed,
  formatDurationShort,
  playSound,
  setThemeColor
} from '../api.js';

export function mountPdvView(root, { slug, navigate, currentUser, onLogout, embedded = false }) {
  const state = {
    loading: true,
    error: null,
    data: null,
    activeTab: 'kanban', // 'kanban' | 'tables'
    stationFilter: 'ALL', // 'ALL' | 'cozinha' | 'bar'
    soundEnabled: true,
    selectedTableNumber: null,
    closePaymentMethod: 'Pix',
    closeIncludeFee: true,
    manualProductId: '',
    manualQty: 1
  };

  let unsubSse = null;
  let tickInterval = null;

  async function loadState() {
    try {
      const data = await api(`/api/tenants/${encodeURIComponent(slug)}/pdv-state`);
      state.data = data;
      state.loading = false;
      state.error = null;
      setThemeColor(data.tenant.accentColor);
      if (!embedded) document.title = `PDV — ${data.tenant.name}`;
      if (!state.manualProductId && data.products.length > 0) {
        state.manualProductId = data.products[0].id;
      }
      render();
    } catch (err) {
      state.loading = false;
      state.error = err.message;
      render();
    }
  }

  async function updateOrderStatus(orderId, status, extra = {}) {
    try {
      await api(`/api/tenants/${encodeURIComponent(slug)}/orders/${orderId}/status`, {
        method: 'PATCH',
        body: { status, ...extra }
      });
      await loadState();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function resolveAlert(alertId) {
    try {
      await api(`/api/tenants/${encodeURIComponent(slug)}/alerts/${alertId}/resolve`, {
        method: 'PATCH',
        body: {}
      });
      showToast('Alerta marcado como atendido!', 'success', 2000);
      await loadState();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function closeTableBill(tableNumber) {
    try {
      const res = await api(`/api/tenants/${encodeURIComponent(slug)}/tables/${tableNumber}/close`, {
        method: 'POST',
        body: {
          paymentMethod: state.closePaymentMethod,
          includeServiceFee: state.closeIncludeFee
        }
      });
      showToast(`Mesa ${tableNumber} encerrada (${formatBRL(res.grandTotal)}) e liberada!`, 'success', 4000);
      state.selectedTableNumber = null;
      await loadState();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function addManualOrder(tableNumber) {
    if (!state.manualProductId) return;
    try {
      await api(`/api/tenants/${encodeURIComponent(slug)}/orders`, {
        method: 'POST',
        body: {
          tableNumber,
          fromPdv: true,
          customerName: `Balcão (Mesa ${tableNumber})`,
          items: [{ productId: state.manualProductId, qty: state.manualQty || 1, modifiers: [], notes: 'Lançado no PDV' }]
        }
      });
      showToast(`Item lançado manualmente na Mesa ${tableNumber}!`, 'success', 2500);
      state.manualQty = 1;
      await loadState();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function getTableState(table) {
    const activeAlerts = (state.data.alerts || []).filter((a) => !a.resolved && a.tableNumber === table.number);
    const sessionOrders = table.sessionId
      ? (state.data.orders || []).filter((o) => o.tableNumber === table.number && o.sessionId === table.sessionId && o.status !== 'CANCELLED')
      : [];

    const total = sessionOrders.reduce((acc, o) => acc + Number(o.total || 0), 0);
    const hasPending = sessionOrders.some((o) => o.status === 'PENDING');
    const hasPreparing = sessionOrders.some((o) => o.status === 'PREPARING');
    const hasDispatched = sessionOrders.some((o) => o.status === 'DISPATCHED');

    let stateClass = 'state-free';
    let badgeHtml = `<span class="badge badge-slate">Livre</span>`;

    if (activeAlerts.length > 0) {
      stateClass = 'state-alert';
      const first = activeAlerts[0];
      badgeHtml = `<span class="badge badge-red">${first.type === 'BILL_REQUEST' ? '💳 Pediu Conta' : first.type === 'ORDER_ISSUE' ? '⚠️ Problema' : '🙋 Chamou'}</span>`;
    } else if (hasPending) {
      stateClass = 'state-pending';
      badgeHtml = `<span class="badge badge-amber">🔔 Novo Pedido</span>`;
    } else if (hasPreparing) {
      stateClass = 'state-preparing';
      badgeHtml = `<span class="badge badge-blue">👨‍🍳 Em Preparo</span>`;
    } else if (hasDispatched) {
      stateClass = 'state-dispatched';
      badgeHtml = `<span class="badge badge-violet">⏳ Aguard. Cliente</span>`;
    } else if (table.sessionId) {
      stateClass = 'state-occupied';
      badgeHtml = `<span class="badge badge-green">🟢 Ocupada</span>`;
    }

    return { stateClass, badgeHtml, total, sessionOrders, activeAlerts };
  }

  function renderTicket(o) {
    const stationLabel = o.station === 'bar' ? '🍺 Bar/Copa' : o.station === 'misto' ? '🔀 Cozinha+Bar' : '🍳 Cozinha';
    const slaSecs = o.confirmedAt && o.createdAt ? Math.round((o.confirmedAt - o.createdAt) / 1000) : null;

    return `
      <div class="order-ticket status-${o.status} ${o.issue ? 'has-issue' : ''}">
        <div class="ticket-head">
          <div style="display:flex;align-items:center;gap:8px;">
            <span class="ticket-table-badge">Mesa ${escapeHtml(o.tableNumber)}</span>
            <strong>#${o.code}</strong>
          </div>
          <span class="badge badge-slate" style="font-size:11px;">${stationLabel}</span>
        </div>

        <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--text-muted);">
          <span>👤 ${escapeHtml(o.customerName)}</span>
          ${o.status === 'CONFIRMED'
            ? `<span style="color:#34d399;font-weight:700;">✓ ${formatDurationShort(slaSecs)}</span>`
            : `<span data-live-timer="${o.createdAt}">⏱️ ${formatElapsed(o.createdAt)}</span>`
          }
        </div>

        <div class="ticket-items">
          ${o.items.map((it) => `
            <div>
              <div style="display:flex;justify-content:space-between;gap:8px;">
                <span><strong>${it.qty}x</strong> ${escapeHtml(it.name)}</span>
                <span style="color:var(--text-muted);">${formatBRL(it.unitPrice * it.qty)}</span>
              </div>
              ${it.modifiers?.length ? `<div class="ticket-item-meta">+ ${escapeHtml(it.modifiers.join(' • '))}</div>` : ''}
              ${it.notes ? `<div class="ticket-item-meta" style="color:#fda4af;">Obs: ${escapeHtml(it.notes)}</div>` : ''}
            </div>
          `).join('')}
        </div>

        ${o.issue ? `
          <div style="padding:8px 10px;border-radius:10px;background:rgba(239,68,68,0.2);border:1px solid rgba(239,68,68,0.45);font-size:12px;color:#fecaca;">
            🚨 <strong>Cliente avisou:</strong> ${escapeHtml(o.issue.message)}
          </div>
        ` : ''}

        <div style="display:flex;justify-content:space-between;align-items:center;font-size:13px;">
          <span style="color:var(--text-muted);">Total</span>
          <strong>${formatBRL(o.total)}</strong>
        </div>

        <div class="ticket-actions">
          ${o.status === 'PENDING' ? `
            <button class="btn btn-sm btn-blue" data-order-action="PREPARING" data-order-id="${o.id}">✓ Aceitar & Preparar</button>
            <button class="btn btn-sm btn-red" style="flex:0;" data-order-cancel="${o.id}" title="Recusar pedido">✕</button>
          ` : ''}
          ${o.status === 'PREPARING' ? `
            <button class="btn btn-sm btn-brand" data-order-action="DISPATCHED" data-order-id="${o.id}">🏃‍♂️ Saiu para a Mesa</button>
          ` : ''}
          ${o.status === 'DISPATCHED' ? `
            <div style="width:100%;display:flex;flex-direction:column;gap:6px;">
              <div style="font-size:11.5px;color:#c4b5fd;text-align:center;background:rgba(139,92,246,0.14);padding:6px;border-radius:8px;">
                📱 Aguardando cliente clicar em "Confirmar que chegou"
              </div>
              <button class="btn btn-sm btn-ghost-dark" data-order-action="CONFIRMED" data-order-id="${o.id}">
                Forçar confirmação (se cliente esqueceu)
              </button>
            </div>
          ` : ''}
          ${o.status === 'CONFIRMED' ? `
            <span class="badge badge-green" style="width:100%;justify-content:center;padding:7px;">
              ${o.confirmedBy === 'CLIENT' ? '✅ Confirmado pelo Cliente na Mesa' : '✓ Encerrado pelo PDV'}
            </span>
          ` : ''}
        </div>
      </div>
    `;
  }

  function renderTableModal() {
    if (!state.selectedTableNumber || !state.data) return '';
    const table = state.data.tables.find((t) => t.number === state.selectedTableNumber);
    if (!table) return '';

    const { sessionOrders, total, activeAlerts } = getTableState(table);
    const feePct = state.data.tenant.serviceFeePercent || 0;
    const fee = state.closeIncludeFee ? total * (feePct / 100) : 0;
    const grandTotal = total + fee;

    return `
      <div class="modal-backdrop" data-close-table-backdrop>
        <div class="modal-sheet dark" style="max-width:560px;">
          <div class="modal-head">
            <div>
              <h3 style="font-size:20px;">Mesa ${escapeHtml(table.number)} — Comanda & Caixa</h3>
              <div style="font-size:12px;color:var(--text-muted);margin-top:2px;">
                PIN de segurança da mesa: <strong style="color:#fff;">${escapeHtml(table.pin)}</strong> •
                <a href="/m/${table.number}" target="_blank" style="color:#60a5fa;text-decoration:underline;">Abrir Cardápio QR desta mesa ↗</a>
              </div>
            </div>
            <button class="close-x" data-close-table-modal>✕</button>
          </div>

          ${activeAlerts.length ? `
            <div style="margin-bottom:14px;display:flex;flex-direction:column;gap:8px;">
              ${activeAlerts.map((a) => `
                <div class="alert-banner type-${a.type}" style="animation:none;">
                  <div style="font-size:13px;"><strong>${escapeHtml(a.message)}</strong></div>
                  <button class="btn btn-sm btn-green" data-resolve-alert="${a.id}">Atendido</button>
                </div>
              `).join('')}
            </div>
          ` : ''}

          <div style="margin-bottom:16px;">
            <h4 style="font-size:13px;color:var(--text-muted);text-transform:uppercase;margin-bottom:8px;">Pedidos desta Sessão</h4>
            ${sessionOrders.length === 0 ? `
              <div style="padding:16px;text-align:center;background:rgba(255,255,255,0.03);border-radius:12px;color:var(--text-muted);font-size:13px;">
                Mesa livre — nenhum pedido ativo.
              </div>
            ` : `
              <div style="display:flex;flex-direction:column;gap:8px;max-height:220px;overflow-y:auto;">
                ${sessionOrders.map((o) => `
                  <div style="padding:10px 12px;border-radius:12px;background:rgba(255,255,255,0.04);border:1px solid var(--border-dark);">
                    <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--text-muted);margin-bottom:4px;">
                      <strong>Pedido #${o.code} (${o.source === 'PDV' ? 'Balcão' : 'QR Cliente'})</strong>
                      <span>${o.status === 'CONFIRMED' ? '✅ Entregue' : '⏳ Ativo'}</span>
                    </div>
                    ${o.items.map((it) => `
                      <div style="display:flex;justify-content:space-between;font-size:13px;">
                        <span>${it.qty}x ${escapeHtml(it.name)}</span>
                        <strong>${formatBRL(it.unitPrice * it.qty)}</strong>
                      </div>
                    `).join('')}
                  </div>
                `).join('')}
              </div>
            `}
          </div>

          <div style="padding:12px;border-radius:12px;background:rgba(255,255,255,0.04);border:1px solid var(--border-dark);margin-bottom:16px;">
            <h4 style="font-size:12.5px;color:var(--text-muted);margin-bottom:8px;">➕ Lançamento Manual (Híbrido pelo Balcão)</h4>
            <div style="display:flex;gap:8px;">
              <select class="input-dark" id="manual-prod-select" style="flex:1;">
                ${state.data.products.map((p) => `
                  <option value="${p.id}" ${p.id === state.manualProductId ? 'selected' : ''}>
                    ${escapeHtml(p.name)} (${formatBRL(p.price)})
                  </option>
                `).join('')}
              </select>
              <input type="number" min="1" max="20" class="input-dark" id="manual-qty-input" value="${state.manualQty}" style="width:68px;" />
              <button class="btn btn-sm btn-blue" data-add-manual="${table.number}">Lançar</button>
            </div>
          </div>

          ${table.sessionId ? `
            <div style="border-top:1px solid var(--border-dark);padding-top:14px;">
              <div style="display:flex;justify-content:space-between;font-size:13.5px;margin-bottom:6px;">
                <span style="color:var(--text-muted);">Subtotal consumido</span>
                <span>${formatBRL(total)}</span>
              </div>
              <label style="display:flex;align-items:center;justify-content:space-between;font-size:13.5px;margin-bottom:10px;cursor:pointer;">
                <span><input type="checkbox" id="close-fee-check" ${state.closeIncludeFee ? 'checked' : ''} /> Taxa de serviço (${feePct}%)</span>
                <span>${formatBRL(fee)}</span>
              </label>
              <div style="display:flex;justify-content:space-between;font-size:20px;font-weight:800;margin-bottom:12px;">
                <span>Total a Receber</span>
                <span style="color:#34d399;">${formatBRL(grandTotal)}</span>
              </div>

              <div style="display:flex;gap:8px;align-items:center;">
                <select class="input-dark" id="close-payment-select" style="flex:1;">
                  ${['Pix', 'Cartão de Crédito', 'Cartão de Débito', 'Dinheiro'].map((m) => `
                    <option value="${m}" ${m === state.closePaymentMethod ? 'selected' : ''}>${m}</option>
                  `).join('')}
                </select>
                <button class="btn btn-green" data-close-bill="${table.number}">
                  ✓ Fechar Conta & Liberar Mesa
                </button>
              </div>
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }

  function render() {
    if (state.loading) {
      root.innerHTML = `<div class="pdv-layout" style="align-items:center;justify-content:center;"><p style="color:var(--text-muted);">Carregando PDV em tempo real...</p></div>`;
      return;
    }

    if (state.error || !state.data) {
      root.innerHTML = `<div class="pdv-layout" style="align-items:center;justify-content:center;gap:14px;"><h2>PDV não encontrado</h2><a href="/" class="btn btn-brand">Voltar ao Hub</a></div>`;
      return;
    }

    const { tenant, tables, orders, alerts, metrics } = state.data;
    const user = state.data.currentUser || currentUser;
    const isSuperAdmin = user?.role === 'SUPER_ADMIN';
    const canManage = isSuperAdmin || user?.role === 'TENANT_OWNER';
    const isEmbedded = embedded || window.self !== window.top;

    const filteredOrders = orders.filter((o) => {
      if (o.status === 'CANCELLED') return false;
      if (state.stationFilter === 'ALL') return true;
      return o.station === state.stationFilter || o.station === 'misto';
    });

    const pendingOrders = filteredOrders.filter((o) => o.status === 'PENDING');
    const preparingOrders = filteredOrders.filter((o) => o.status === 'PREPARING');
    const dispatchedOrders = filteredOrders.filter((o) => o.status === 'DISPATCHED');
    const confirmedOrders = filteredOrders.filter((o) => o.status === 'CONFIRMED').slice(0, 12);
    const activeAlerts = alerts.filter((a) => !a.resolved);

    root.innerHTML = `
      <div class="pdv-layout">
        <header class="pdv-topbar">
          <div style="display:flex;align-items:center;gap:12px;">
            ${!isEmbedded && isSuperAdmin ? `<button class="btn btn-sm btn-ghost-dark" data-go="/superadmin">← Super Admin</button>` : ''}
            <div style="display:flex;align-items:center;gap:10px;">
              <span style="font-size:24px;">${escapeHtml(tenant.logoEmoji)}</span>
              <div>
                <div style="display:flex;align-items:center;gap:8px;">
                  <strong style="font-size:15.5px;">PDV • ${escapeHtml(tenant.name)}</strong>
                  <span class="badge badge-live"><span class="live-dot"></span> Ao Vivo</span>
                </div>
                <div style="font-size:11.5px;color:var(--text-muted);">
                  ${user ? `${escapeHtml(user.name)} (${user.role === 'TENANT_STAFF' ? 'Balcão/Cozinha' : user.role === 'TENANT_OWNER' ? 'Gerente' : 'Super Admin'})` : 'Recepção • Balcão • Cozinha • Caixa'}
                </div>
              </div>
            </div>
          </div>

          <div class="pdv-nav-tabs">
            <button class="pdv-tab ${state.activeTab === 'kanban' ? 'active' : ''}" data-pdv-tab="kanban">
              📋 Fila de Pedidos (${pendingOrders.length + preparingOrders.length + dispatchedOrders.length})
            </button>
            <button class="pdv-tab ${state.activeTab === 'tables' ? 'active' : ''}" data-pdv-tab="tables">
              🪑 Mapa de Mesas (${metrics.occupiedTables}/${metrics.totalTables})
            </button>
          </div>

          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <select class="input-dark" id="station-filter" style="width:auto;padding:7px 10px;font-size:12.5px;">
              <option value="ALL" ${state.stationFilter === 'ALL' ? 'selected' : ''}>Todas Estações</option>
              <option value="cozinha" ${state.stationFilter === 'cozinha' ? 'selected' : ''}>🍳 Somente Cozinha</option>
              <option value="bar" ${state.stationFilter === 'bar' ? 'selected' : ''}>🍺 Somente Bar/Copa</option>
            </select>
            <button class="btn btn-sm btn-ghost-dark" data-toggle-sound>
              ${state.soundEnabled ? '🔊 Som ON' : '🔇 Som OFF'}
            </button>
            ${!isEmbedded && canManage ? `
              <button class="btn btn-sm btn-ghost-dark" data-go="/admin">⚙️ Admin & QR</button>
              <button class="btn btn-sm btn-ghost-dark" data-go="/demo">📱 Testar Mesa</button>
            ` : ''}
            ${!isEmbedded && onLogout ? `
              <button class="btn btn-sm btn-red" data-pdv-logout>Sair</button>
            ` : ''}
          </div>
        </header>

        <main class="pdv-main">
          <section class="kpi-strip">
            <div class="kpi-box">
              <div class="kpi-label">Mesas Ocupadas</div>
              <div class="kpi-val">${metrics.occupiedTables} <span style="font-size:14px;color:var(--text-muted);">/ ${metrics.totalTables}</span></div>
            </div>
            <div class="kpi-box">
              <div class="kpi-label">Pedidos em Aberto</div>
              <div class="kpi-val" style="color:${metrics.activeOrdersCount > 0 ? '#fbbf24' : '#fff'};">${metrics.activeOrdersCount}</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-label">Tempo Médio até Confirmação</div>
              <div class="kpi-val" style="color:#60a5fa;">${metrics.avgDeliverySeconds ? formatDurationShort(metrics.avgDeliverySeconds) : '—'}</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-label">Confirmados pelo Cliente</div>
              <div class="kpi-val" style="color:#34d399;">${metrics.clientConfirmationRate}%</div>
            </div>
            <div class="kpi-box">
              <div class="kpi-label">Faturamento (Aberto + Caixa)</div>
              <div class="kpi-val">${formatBRL(metrics.totalRevenue)}</div>
            </div>
          </section>

          ${activeAlerts.length > 0 ? `
            <section class="alerts-strip">
              ${activeAlerts.map((a) => `
                <div class="alert-banner type-${a.type}">
                  <div style="display:flex;align-items:center;gap:12px;">
                    <span class="ticket-table-badge">Mesa ${escapeHtml(a.tableNumber)}</span>
                    <div>
                      <strong style="font-size:14px;">
                        ${a.type === 'BILL_REQUEST' ? '💳 Solicitação de Conta' : a.type === 'ORDER_ISSUE' ? '🚨 Problema Reportado no Pedido' : '🙋 Chamado de Garçom'}
                      </strong>
                      <div style="font-size:13px;color:#e2e8f0;">${escapeHtml(a.message)} • ${escapeHtml(a.customerName)}</div>
                    </div>
                  </div>
                  <div style="display:flex;gap:8px;">
                    ${a.type === 'BILL_REQUEST' ? `<button class="btn btn-sm btn-brand" data-open-table="${a.tableNumber}">Abrir Caixa da Mesa</button>` : ''}
                    <button class="btn btn-sm btn-green" data-resolve-alert="${a.id}">✓ Atendido</button>
                  </div>
                </div>
              `).join('')}
            </section>
          ` : ''}

          ${state.activeTab === 'kanban' ? `
            <section class="kanban-grid">
              <div class="kanban-col">
                <div class="kanban-col-head">
                  <span>🔔 Novos Pedidos</span>
                  <span class="badge badge-amber">${pendingOrders.length}</span>
                </div>
                ${pendingOrders.length ? pendingOrders.map(renderTicket).join('') : `<div class="empty-state">Nenhum pedido aguardando aceite.</div>`}
              </div>

              <div class="kanban-col">
                <div class="kanban-col-head">
                  <span>👨‍🍳 Em Preparo</span>
                  <span class="badge badge-blue">${preparingOrders.length}</span>
                </div>
                ${preparingOrders.length ? preparingOrders.map(renderTicket).join('') : `<div class="empty-state">Cozinha/Balcão livre no momento.</div>`}
              </div>

              <div class="kanban-col">
                <div class="kanban-col-head">
                  <span>🏃‍♂️ A Caminho / Aguard. Cliente</span>
                  <span class="badge badge-violet">${dispatchedOrders.length}</span>
                </div>
                ${dispatchedOrders.length ? dispatchedOrders.map(renderTicket).join('') : `<div class="empty-state">Nenhum pedido aguardando confirmação do cliente.</div>`}
              </div>

              <div class="kanban-col">
                <div class="kanban-col-head">
                  <span>✅ Entregues & Confirmados</span>
                  <span class="badge badge-green">${confirmedOrders.length}</span>
                </div>
                ${confirmedOrders.length ? confirmedOrders.map(renderTicket).join('') : `<div class="empty-state">As entregas confirmadas aparecerão aqui.</div>`}
              </div>
            </section>
          ` : `
            <section class="tables-grid">
              ${tables.map((tb) => {
                const info = getTableState(tb);
                return `
                  <button class="table-tile ${info.stateClass}" data-open-table="${tb.number}">
                    <div style="display:flex;justify-content:space-between;align-items:center;width:100%;">
                      <strong style="font-size:17px;">Mesa ${escapeHtml(tb.number)}</strong>
                      ${info.badgeHtml}
                    </div>
                    <div style="font-size:18px;font-weight:800;margin-top:4px;">
                      ${info.total > 0 ? formatBRL(info.total) : '<span style="color:var(--text-muted);font-size:13px;font-weight:500;">Sem consumo</span>'}
                    </div>
                    <div style="font-size:11.5px;color:var(--text-muted);display:flex;justify-content:space-between;width:100%;">
                      <span>${info.sessionOrders.length} pedido(s)</span>
                      <span>PIN ${escapeHtml(tb.pin)}</span>
                    </div>
                  </button>
                `;
              }).join('')}
            </section>
          `}
        </main>

        ${renderTableModal()}
      </div>
    `;

    bindEvents();
  }

  function bindEvents() {
    root.querySelectorAll('[data-go]').forEach((btn) => {
      btn.addEventListener('click', () => navigate(btn.dataset.go));
    });

    root.querySelector('[data-pdv-logout]')?.addEventListener('click', () => {
      onLogout?.('/login');
    });

    root.querySelectorAll('[data-pdv-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeTab = btn.dataset.pdvTab;
        render();
      });
    });

    const stFilter = root.querySelector('#station-filter');
    if (stFilter) {
      stFilter.addEventListener('change', (e) => {
        state.stationFilter = e.target.value;
        render();
      });
    }

    const soundBtn = root.querySelector('[data-toggle-sound]');
    if (soundBtn) {
      soundBtn.addEventListener('click', () => {
        state.soundEnabled = !state.soundEnabled;
        if (state.soundEnabled) playSound('status');
        render();
      });
    }

    root.querySelectorAll('[data-order-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const status = btn.dataset.orderAction;
        updateOrderStatus(btn.dataset.orderId, status, status === 'CONFIRMED' ? { confirmedBy: 'PDV' } : {});
      });
    });

    root.querySelectorAll('[data-order-cancel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        updateOrderStatus(btn.dataset.orderCancel, 'CANCELLED', { reason: 'Item indisponível no momento' });
      });
    });

    root.querySelectorAll('[data-resolve-alert]').forEach((btn) => {
      btn.addEventListener('click', () => resolveAlert(btn.dataset.resolveAlert));
    });

    root.querySelectorAll('[data-open-table]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedTableNumber = btn.dataset.openTable;
        render();
      });
    });

    const closeBtn = root.querySelector('[data-close-table-modal]');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        state.selectedTableNumber = null;
        render();
      });
    }

    const backdrop = root.querySelector('[data-close-table-backdrop]');
    if (backdrop) {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) {
          state.selectedTableNumber = null;
          render();
        }
      });
    }

    const manualSel = root.querySelector('#manual-prod-select');
    if (manualSel) manualSel.addEventListener('change', (e) => { state.manualProductId = e.target.value; });

    const manualQty = root.querySelector('#manual-qty-input');
    if (manualQty) manualQty.addEventListener('input', (e) => { state.manualQty = Math.max(1, Number(e.target.value) || 1); });

    const manualAdd = root.querySelector('[data-add-manual]');
    if (manualAdd) manualAdd.addEventListener('click', () => addManualOrder(manualAdd.dataset.addManual));

    const feeCheck = root.querySelector('#close-fee-check');
    if (feeCheck) {
      feeCheck.addEventListener('change', (e) => {
        state.closeIncludeFee = e.target.checked;
        render();
      });
    }

    const paySel = root.querySelector('#close-payment-select');
    if (paySel) paySel.addEventListener('change', (e) => { state.closePaymentMethod = e.target.value; });

    const closeBillBtn = root.querySelector('[data-close-bill]');
    if (closeBillBtn) closeBillBtn.addEventListener('click', () => closeTableBill(closeBillBtn.dataset.closeBill));
  }

  unsubSse = subscribeTenantStream(slug, (eventType, payload) => {
    if (eventType === 'connected') return;
    if (eventType === 'order_created') {
      if (state.soundEnabled) playSound('order');
      showToast(`🔔 Novo Pedido #${payload.order?.code} na Mesa ${payload.tableNumber}!`, 'warning', 4500);
    } else if (eventType === 'order_confirmed') {
      if (state.soundEnabled) playSound('confirm');
      showToast(`✅ Mesa ${payload.tableNumber} confirmou chegada do Pedido #${payload.order?.code}!`, 'success', 4500);
    } else if (eventType === 'alert_created') {
      if (state.soundEnabled) playSound('alert');
      showToast(`🚨 Mesa ${payload.alert?.tableNumber}: ${payload.alert?.message}`, 'error', 5000);
    }
    loadState();
  });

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
