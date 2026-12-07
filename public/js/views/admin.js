import {
  api,
  subscribeTenantStream,
  showToast,
  escapeHtml,
  formatBRL,
  formatDurationShort,
  setThemeColor
} from '../api.js';

export function mountAdminView(root, { slug, navigate, currentUser, onLogout }) {
  const state = {
    loading: true,
    error: null,
    data: null,
    meta: null,
    tab: 'qrcodes', // 'qrcodes' | 'menu' | 'metrics' | 'team' | 'settings'
    useLanUrl: false,
    showAddProduct: false
  };

  let unsubSse = null;

  async function loadAll() {
    try {
      const [data, meta] = await Promise.all([
        api(`/api/tenants/${encodeURIComponent(slug)}/pdv-state`),
        api('/api/meta')
      ]);
      state.data = data;
      state.meta = meta;
      state.loading = false;
      setThemeColor(data.tenant.accentColor);
      document.title = `Admin — ${data.tenant.name}`;
      render();
    } catch (err) {
      state.loading = false;
      state.error = err.message;
      render();
    }
  }

  async function toggleProductAvailability(product) {
    try {
      await api(`/api/tenants/${encodeURIComponent(slug)}/products/${product.id}`, {
        method: 'PATCH',
        body: { available: !product.available }
      });
      showToast(
        !product.available ? `"${product.name}" reativado no cardápio!` : `"${product.name}" pausado (Esgotado) em tempo real!`,
        'info'
      );
      await loadAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function deleteProduct(productId) {
    try {
      await api(`/api/tenants/${encodeURIComponent(slug)}/products/${productId}`, { method: 'DELETE' });
      showToast('Produto removido do cardápio.', 'info');
      await loadAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function render() {
    if (state.loading) {
      root.innerHTML = `<div class="pdv-layout" style="align-items:center;justify-content:center;"><p style="color:var(--text-muted);">Carregando Painel Admin...</p></div>`;
      return;
    }

    if (state.error || !state.data) {
      root.innerHTML = `<div class="pdv-layout" style="align-items:center;justify-content:center;gap:12px;"><h2>Estabelecimento não encontrado</h2><a href="/" class="btn btn-brand">Voltar</a></div>`;
      return;
    }

    const { tenant, categories, products, tables, metrics, closedSessions, staffUsers = [] } = state.data;
    const user = state.data.currentUser || currentUser;
    const isLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    const baseUrl = isLocalhost && state.useLanUrl && state.meta?.lanUrl ? state.meta.lanUrl : window.location.origin;

    root.innerHTML = `
      <div class="pdv-layout">
        <header class="pdv-topbar no-print">
          <div style="display:flex;align-items:center;gap:12px;">
            <span style="font-size:24px;">${escapeHtml(tenant.logoEmoji)}</span>
            <div>
              <strong style="font-size:15.5px;">Admin • ${escapeHtml(tenant.name)}</strong>
              <div style="font-size:11.5px;color:var(--text-muted);">Gestão de Cardápio, QR Codes, Equipe & SLA</div>
            </div>
          </div>

          <div class="pdv-nav-tabs">
            <button class="pdv-tab ${state.tab === 'qrcodes' ? 'active' : ''}" data-admin-tab="qrcodes">📱 QR Codes</button>
            <button class="pdv-tab ${state.tab === 'menu' ? 'active' : ''}" data-admin-tab="menu">🍽️ Cardápio (${products.length})</button>
            <button class="pdv-tab ${state.tab === 'metrics' ? 'active' : ''}" data-admin-tab="metrics">📊 Métricas</button>
            <button class="pdv-tab ${state.tab === 'team' ? 'active' : ''}" data-admin-tab="team">👥 Equipe (${staffUsers.length})</button>
            <button class="pdv-tab ${state.tab === 'settings' ? 'active' : ''}" data-admin-tab="settings">⚙️ Config</button>
          </div>

          <div style="display:flex;gap:8px;">
            <button class="btn btn-sm btn-brand" data-go="/pdv">Abrir PDV</button>
            <button class="btn btn-sm btn-ghost-dark" data-go="/demo">Testar Mesa</button>
            ${onLogout ? `<button class="btn btn-sm btn-red" data-admin-logout>Sair</button>` : ''}
          </div>
        </header>

        <main class="pdv-main">
          ${state.tab === 'qrcodes' ? `
            <div class="section-header no-print">
              <div>
                <h2 style="font-size:20px;">Plaquinhas de QR Code por Mesa</h2>
                <p style="font-size:13px;color:var(--text-muted);margin-top:3px;">
                  Imprima ou escaneie diretamente para abrir o cardápio vinculado à mesa específica (${escapeHtml(baseUrl)}/m/01).
                </p>
              </div>
              <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
                ${isLocalhost ? `
                  <label style="display:flex;align-items:center;gap:6px;font-size:13px;background:var(--bg-panel);padding:8px 12px;border-radius:10px;border:1px solid var(--border-dark);cursor:pointer;">
                    <input type="checkbox" id="toggle-lan-url" ${state.useLanUrl ? 'checked' : ''} />
                    Usar IP Wi-Fi (${escapeHtml(state.meta?.lanIp || 'localhost')}) p/ testar no celular
                  </label>
                ` : ''}
                <button class="btn btn-brand" data-print-qr>🖨️ Imprimir QR Codes</button>
              </div>
            </div>

            <div class="qr-grid">
              ${tables.map((tb) => {
                const tableUrl = `${baseUrl}/m/${tb.number}`;
                const qrSrc = `/api/qrcode?text=${encodeURIComponent(tableUrl)}`;
                return `
                  <div class="qr-card">
                    <div style="display:flex;align-items:center;gap:6px;font-weight:800;font-size:14px;">
                      <span>${escapeHtml(tenant.logoEmoji)}</span>
                      <span>${escapeHtml(tenant.name)}</span>
                    </div>
                    <div style="background:${escapeHtml(tenant.accentColor)};color:#fff;padding:4px 14px;border-radius:999px;font-size:13px;font-weight:800;">
                      MESA ${escapeHtml(tb.number)}
                    </div>
                    <img src="${qrSrc}" alt="QR Code Mesa ${escapeHtml(tb.number)}" loading="lazy" />
                    <div style="font-size:12px;color:#475569;line-height:1.35;">
                      Aponte a câmera do celular para fazer seu pedido direto da mesa!
                    </div>
                    ${tenant.requireTablePin ? `<div style="font-size:11.5px;font-weight:700;color:#0f172a;">PIN atual: ${escapeHtml(tb.pin)}</div>` : ''}
                    <div class="no-print" style="display:flex;gap:6px;width:100%;margin-top:4px;">
                      <a href="/m/${tb.number}" target="_blank" class="btn btn-sm btn-ghost-light" style="flex:1;">Abrir ↗</a>
                      <button class="btn btn-sm btn-ghost-light" data-copy-url="${escapeHtml(tableUrl)}">Copiar</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          ` : ''}

          ${state.tab === 'menu' ? `
            <div class="section-header">
              <div>
                <h2 style="font-size:20px;">Gestão de Cardápio em Tempo Real</h2>
                <p style="font-size:13px;color:var(--text-muted);margin-top:3px;">
                  Ao pausar um item como "Esgotado", ele é bloqueado na mesma hora no celular de todas as mesas.
                </p>
              </div>
              <button class="btn btn-brand" data-open-add-prod>➕ Novo Item no Cardápio</button>
            </div>

            <div style="background:var(--bg-panel);border:1px solid var(--border-dark);border-radius:16px;overflow-x:auto;">
              <table class="admin-table">
                <thead>
                  <tr>
                    <th>Produto</th>
                    <th>Estação</th>
                    <th>Preço</th>
                    <th>Preparo</th>
                    <th>Status no App</th>
                    <th>Ações</th>
                  </tr>
                </thead>
                <tbody>
                  ${products.map((p) => `
                    <tr>
                      <td>
                        <div style="display:flex;align-items:center;gap:10px;">
                          <span style="font-size:22px;">${escapeHtml(p.emoji || '🍽️')}</span>
                          <div>
                            <strong>${escapeHtml(p.name)}</strong>
                            <div style="font-size:12px;color:var(--text-muted);max-width:360px;">${escapeHtml(p.description)}</div>
                          </div>
                        </div>
                      </td>
                      <td><span class="badge badge-slate">${p.station === 'bar' ? '🍺 Bar/Copa' : '🍳 Cozinha'}</span></td>
                      <td><strong>${formatBRL(p.price)}</strong></td>
                      <td>${p.prepMinutes} min</td>
                      <td>
                        <button class="badge ${p.available ? 'badge-green' : 'badge-red'}" data-toggle-avail="${p.id}" style="cursor:pointer;">
                          ${p.available ? '● Disponível' : '✕ Esgotado'}
                        </button>
                      </td>
                      <td>
                        <button class="btn btn-sm btn-red" data-del-prod="${p.id}">Excluir</button>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          ` : ''}

          ${state.tab === 'metrics' ? `
            <h2 style="font-size:20px;margin-bottom:16px;">Indicadores de Operação & SLA de Entrega</h2>
            <section class="kpi-strip">
              <div class="kpi-box">
                <div class="kpi-label">Faturamento Total</div>
                <div class="kpi-val" style="color:#34d399;">${formatBRL(metrics.totalRevenue)}</div>
              </div>
              <div class="kpi-box">
                <div class="kpi-label">Pedidos Confirmados</div>
                <div class="kpi-val">${metrics.confirmedOrdersCount}</div>
              </div>
              <div class="kpi-box">
                <div class="kpi-label">Tempo Médio de Preparo</div>
                <div class="kpi-val" style="color:#60a5fa;">${metrics.avgPrepSeconds ? formatDurationShort(metrics.avgPrepSeconds) : '—'}</div>
              </div>
              <div class="kpi-box">
                <div class="kpi-label">Tempo Total até Chegar na Mesa</div>
                <div class="kpi-val" style="color:#fbbf24;">${metrics.avgDeliverySeconds ? formatDurationShort(metrics.avgDeliverySeconds) : '—'}</div>
              </div>
              <div class="kpi-box">
                <div class="kpi-label">Taxa de Confirmação pelo Cliente</div>
                <div class="kpi-val">${metrics.clientConfirmationRate}%</div>
              </div>
            </section>

            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px;margin-top:18px;">
              <div style="background:var(--bg-panel);border:1px solid var(--border-dark);border-radius:16px;padding:18px;">
                <h3 style="font-size:15px;margin-bottom:12px;">🏆 Itens Mais Pedidos</h3>
                ${metrics.topProducts.length === 0 ? `<div class="empty-state">Sem pedidos registrados ainda.</div>` : `
                  <div style="display:flex;flex-direction:column;gap:8px;">
                    ${metrics.topProducts.map((tp, i) => `
                      <div style="display:flex;justify-content:space-between;padding:8px 12px;background:rgba(255,255,255,0.03);border-radius:10px;font-size:13.5px;">
                        <span><strong>#${i + 1}</strong> ${escapeHtml(tp.name)}</span>
                        <span class="badge badge-amber">${tp.qty} un.</span>
                      </div>
                    `).join('')}
                  </div>
                `}
              </div>

              <div style="background:var(--bg-panel);border:1px solid var(--border-dark);border-radius:16px;padding:18px;">
                <h3 style="font-size:15px;margin-bottom:12px;">💰 Últimas Contas Fechadas no Caixa</h3>
                ${closedSessions.length === 0 ? `<div class="empty-state">Nenhuma conta fechada ainda.</div>` : `
                  <div style="display:flex;flex-direction:column;gap:8px;">
                    ${closedSessions.slice(0, 8).map((cs) => `
                      <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 12px;background:rgba(255,255,255,0.03);border-radius:10px;font-size:13px;">
                        <div>
                          <strong>Mesa ${escapeHtml(cs.tableNumber)}</strong>
                          <span style="color:var(--text-muted);"> • ${escapeHtml(cs.paymentMethod)} (${cs.orderCount} ped.)</span>
                        </div>
                        <strong style="color:#34d399;">${formatBRL(cs.grandTotal)}</strong>
                      </div>
                    `).join('')}
                  </div>
                `}
              </div>
            </div>
          ` : ''}

          ${state.tab === 'team' ? `
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:20px;align-items:start;">
              <div style="background:var(--bg-panel);border:1px solid var(--border-dark);border-radius:18px;padding:20px;">
                <h2 style="font-size:18px;margin-bottom:6px;">👥 Operadores de ${escapeHtml(tenant.name)}</h2>
                <p style="font-size:12.5px;color:var(--text-muted);margin-bottom:14px;">
                  Link de acesso da sua equipe: <code style="color:#93c5fd;">${escapeHtml(window.location.origin)}/login</code>
                </p>
                <div style="display:flex;flex-direction:column;gap:8px;">
                  ${staffUsers.map((u) => `
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 13px;background:rgba(255,255,255,0.035);border:1px solid var(--border-dark);border-radius:12px;">
                      <div>
                        <strong style="font-size:14px;">${escapeHtml(u.name)}</strong>
                        <div style="font-size:12px;color:var(--text-muted);">${escapeHtml(u.email)}</div>
                      </div>
                      <div style="display:flex;align-items:center;gap:8px;">
                        <span class="badge ${u.role === 'TENANT_OWNER' ? 'badge-amber' : 'badge-blue'}">
                          ${u.role === 'TENANT_OWNER' ? 'Gerente' : 'Balcão / PDV'}
                        </span>
                        ${u.id !== user?.id ? `<button class="btn btn-sm btn-red" data-del-user="${u.id}">✕</button>` : ''}
                      </div>
                    </div>
                  `).join('')}
                </div>
              </div>

              <div style="background:var(--bg-panel);border:1px solid var(--border-dark);border-radius:18px;padding:20px;">
                <h3 style="font-size:17px;margin-bottom:14px;">➕ Novo Acesso para Equipe</h3>
                <form id="add-staff-form">
                  <div class="form-group">
                    <label>Nome do Colaborador</label>
                    <input class="input-dark" name="name" placeholder="Ex: Carlos (Caixa)" required />
                  </div>
                  <div class="form-group">
                    <label>E-mail de Login</label>
                    <input type="email" class="input-dark" name="email" placeholder="carlos@${escapeHtml(tenant.slug)}.com" required />
                  </div>
                  <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
                    <div class="form-group">
                      <label>Senha</label>
                      <input type="text" class="input-dark" name="password" placeholder="Mín. 4 dígitos" required />
                    </div>
                    <div class="form-group">
                      <label>Perfil de Acesso</label>
                      <select class="input-dark" name="role">
                        <option value="TENANT_STAFF">Balcão / Cozinha (Somente PDV)</option>
                        <option value="TENANT_OWNER">Gerente (PDV + Admin + QR)</option>
                      </select>
                    </div>
                  </div>
                  <button type="submit" class="btn btn-brand" style="width:100%;">Criar Acesso</button>
                </form>
              </div>
            </div>
          ` : ''}

          ${state.tab === 'settings' ? `
            <div style="max-width:560px;background:var(--bg-panel);border:1px solid var(--border-dark);border-radius:18px;padding:22px;">
              <h2 style="font-size:19px;margin-bottom:16px;">Configurações do Estabelecimento</h2>
              <form id="settings-form">
                <div class="form-group">
                  <label>Nome do Estabelecimento</label>
                  <input class="input-dark" name="name" value="${escapeHtml(tenant.name)}" required />
                </div>
                <div class="form-group">
                  <label>Slogan / Subtítulo no App do Cliente</label>
                  <input class="input-dark" name="tagline" value="${escapeHtml(tenant.tagline)}" />
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;">
                  <div class="form-group">
                    <label>Cor Principal</label>
                    <input type="color" class="input-dark" name="accentColor" value="${escapeHtml(tenant.accentColor)}" style="height:42px;padding:4px;" />
                  </div>
                  <div class="form-group">
                    <label>Qtd. de Mesas</label>
                    <input type="number" min="2" max="60" class="input-dark" name="tableCount" value="${tenant.tableCount}" />
                  </div>
                  <div class="form-group">
                    <label>Taxa Serviço (%)</label>
                    <input type="number" min="0" max="25" class="input-dark" name="serviceFeePercent" value="${tenant.serviceFeePercent}" />
                  </div>
                </div>
                <label style="display:flex;align-items:center;gap:10px;padding:12px;background:rgba(255,255,255,0.04);border:1px solid var(--border-dark);border-radius:12px;margin:10px 0 18px;cursor:pointer;font-size:13.5px;">
                  <input type="checkbox" name="requireTablePin" ${tenant.requireTablePin ? 'checked' : ''} />
                  <div>
                    <strong>🔒 Ativar Proteção Anti-Trote (PIN da Mesa)</strong>
                    <div style="font-size:12px;color:var(--text-muted);">Exige código rotativo de 4 dígitos (visível no PDV) para confirmar pedido via QR Code.</div>
                  </div>
                </label>
                <button type="submit" class="btn btn-brand">Salvar Configurações</button>
              </form>
            </div>
          ` : ''}
        </main>

        ${state.showAddProduct ? `
          <div class="modal-backdrop" data-close-add-prod-bg>
            <div class="modal-sheet dark">
              <div class="modal-head">
                <h3>➕ Adicionar Produto ao Cardápio</h3>
                <button class="close-x" data-close-add-prod>✕</button>
              </div>
              <form id="add-product-form">
                <div class="form-group">
                  <label>Nome do Produto</label>
                  <input class="input-dark" name="name" placeholder="Ex: Porção de Calabresa Acebolada" required />
                </div>
                <div class="form-group">
                  <label>Descrição</label>
                  <input class="input-dark" name="description" placeholder="Ex: Acompanha pão francês fatiado e limão" />
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
                  <div class="form-group">
                    <label>Categoria</label>
                    <select class="input-dark" name="categoryId">
                      ${categories.map((c) => `<option value="${c.id}">${escapeHtml(c.icon)} ${escapeHtml(c.name)}</option>`).join('')}
                    </select>
                  </div>
                  <div class="form-group">
                    <label>Estação de Preparo</label>
                    <select class="input-dark" name="station">
                      <option value="cozinha">🍳 Cozinha</option>
                      <option value="bar">🍺 Bar / Copa</option>
                    </select>
                  </div>
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr 80px;gap:10px;">
                  <div class="form-group">
                    <label>Preço (R$)</label>
                    <input type="number" step="0.01" min="0" class="input-dark" name="price" placeholder="29.90" required />
                  </div>
                  <div class="form-group">
                    <label>Preparo (min)</label>
                    <input type="number" min="1" class="input-dark" name="prepMinutes" value="12" />
                  </div>
                  <div class="form-group">
                    <label>Emoji</label>
                    <input class="input-dark" name="emoji" value="🍽️" />
                  </div>
                </div>
                <button type="submit" class="btn btn-brand" style="width:100%;margin-top:6px;">Salvar no Cardápio</button>
              </form>
            </div>
          </div>
        ` : ''}
      </div>
    `;

    bindEvents();
  }

  function bindEvents() {
    root.querySelectorAll('[data-go]').forEach((btn) => {
      btn.addEventListener('click', () => navigate(btn.dataset.go));
    });

    root.querySelector('[data-admin-logout]')?.addEventListener('click', () => {
      onLogout?.('/login');
    });

    const addStaffForm = root.querySelector('#add-staff-form');
    addStaffForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(addStaffForm);
      try {
        await api(`/api/tenants/${encodeURIComponent(slug)}/users`, {
          method: 'POST',
          body: {
            name: fd.get('name'),
            email: fd.get('email'),
            password: fd.get('password'),
            role: fd.get('role')
          }
        });
        showToast('Novo acesso criado com sucesso!', 'success');
        await loadAll();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    root.querySelectorAll('[data-del-user]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await api(`/api/tenants/${encodeURIComponent(slug)}/users/${btn.dataset.delUser}`, { method: 'DELETE' });
          showToast('Acesso removido.', 'info');
          await loadAll();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });

    root.querySelectorAll('[data-admin-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.tab = btn.dataset.adminTab;
        render();
      });
    });

    const lanToggle = root.querySelector('#toggle-lan-url');
    if (lanToggle) {
      lanToggle.addEventListener('change', (e) => {
        state.useLanUrl = e.target.checked;
        render();
      });
    }

    const printBtn = root.querySelector('[data-print-qr]');
    if (printBtn) printBtn.addEventListener('click', () => window.print());

    root.querySelectorAll('[data-copy-url]').forEach((btn) => {
      btn.addEventListener('click', () => {
        navigator.clipboard?.writeText(btn.dataset.copyUrl).catch(() => {});
        showToast('Link da mesa copiado!', 'success', 2000);
      });
    });

    root.querySelectorAll('[data-toggle-avail]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const prod = state.data.products.find((p) => p.id === btn.dataset.toggleAvail);
        if (prod) toggleProductAvailability(prod);
      });
    });

    root.querySelectorAll('[data-del-prod]').forEach((btn) => {
      btn.addEventListener('click', () => deleteProduct(btn.dataset.delProd));
    });

    const openAdd = root.querySelector('[data-open-add-prod]');
    if (openAdd) openAdd.addEventListener('click', () => { state.showAddProduct = true; render(); });

    const closeAdd = root.querySelector('[data-close-add-prod]');
    if (closeAdd) closeAdd.addEventListener('click', () => { state.showAddProduct = false; render(); });

    const closeAddBg = root.querySelector('[data-close-add-prod-bg]');
    if (closeAddBg) {
      closeAddBg.addEventListener('click', (e) => {
        if (e.target === closeAddBg) { state.showAddProduct = false; render(); }
      });
    }

    const addForm = root.querySelector('#add-product-form');
    if (addForm) {
      addForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(addForm);
        try {
          await api(`/api/tenants/${encodeURIComponent(slug)}/products`, {
            method: 'POST',
            body: {
              name: fd.get('name'),
              description: fd.get('description'),
              categoryId: fd.get('categoryId'),
              station: fd.get('station'),
              price: Number(fd.get('price')),
              prepMinutes: Number(fd.get('prepMinutes')),
              emoji: fd.get('emoji') || '🍽️'
            }
          });
          state.showAddProduct = false;
          showToast('Produto adicionado e publicado em tempo real!', 'success');
          await loadAll();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    }

    const settingsForm = root.querySelector('#settings-form');
    if (settingsForm) {
      settingsForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(settingsForm);
        try {
          await api(`/api/tenants/${encodeURIComponent(slug)}/settings`, {
            method: 'PATCH',
            body: {
              name: fd.get('name'),
              tagline: fd.get('tagline'),
              accentColor: fd.get('accentColor'),
              tableCount: Number(fd.get('tableCount')),
              serviceFeePercent: Number(fd.get('serviceFeePercent')),
              requireTablePin: fd.get('requireTablePin') === 'on'
            }
          });
          showToast('Configurações salvas!', 'success');
          await loadAll();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    }
  }

  unsubSse = subscribeTenantStream(slug, (eventType) => {
    if (eventType !== 'connected') loadAll();
  });

  loadAll();
  return () => { if (unsubSse) unsubSse(); };
}
