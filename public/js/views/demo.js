import { api, escapeHtml, setThemeColor } from '../api.js';
import { mountCustomerView } from './customer.js';
import { mountPdvView } from './pdv.js';

export function mountDemoSplitView(root, { slug, navigate, currentUser, onLogout }) {
  let tableNumber = '01';
  let cleanupPhone = null;
  let cleanupPdv = null;

  const clientUrl = () => `/m/${tableNumber}`;

  root.innerHTML = `
    <div class="demo-shell">
      <div class="demo-bar">
        <div style="display:flex;align-items:center;gap:12px;">
          <button class="btn btn-sm btn-ghost-dark" data-go="/pdv">← Voltar ao PDV</button>
          <div>
            <strong style="font-size:14.5px;" id="demo-title">⚡ Teste Ao Vivo — Marcos Lanches</strong>
            <span style="font-size:12px;color:var(--text-muted);margin-left:8px;">
              Simule o pedido no celular à esquerda e acompanhe no PDV à direita
            </span>
          </div>
        </div>

        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <label style="font-size:12.5px;color:var(--text-muted);">Mesa:</label>
          <select class="input-dark" id="demo-table-select" style="width:auto;padding:6px 10px;font-size:12.5px;">
            ${Array.from({ length: 15 }, (_, i) => {
              const n = String(i + 1).padStart(2, '0');
              return `<option value="${n}" ${n === tableNumber ? 'selected' : ''}>Mesa ${n}</option>`;
            }).join('')}
          </select>
          ${currentUser?.role !== 'TENANT_STAFF' ? `
            <button class="btn btn-sm btn-ghost-dark" data-go="/admin">📱 QR Codes & Admin</button>
          ` : ''}
          <a id="demo-open-tab" href="${clientUrl()}" target="_blank" class="btn btn-sm btn-brand">Abrir Cardápio ↗</a>
        </div>
      </div>

      <div class="demo-split">
        <div class="demo-phone-pane">
          <div id="demo-phone-label" style="font-size:12px;color:var(--text-muted);margin-bottom:8px;font-weight:600;">
            📱 Celular do Cliente (QR Code • Mesa ${tableNumber})
          </div>
          <div class="phone-bezel">
            <div class="phone-screen is-embedded">
              <div class="phone-screen-scroll" id="demo-phone-root"></div>
            </div>
          </div>
        </div>

        <div class="demo-pdv-pane" id="demo-pdv-root"></div>
      </div>
    </div>
  `;

  const phoneRoot = root.querySelector('#demo-phone-root');
  const pdvRoot = root.querySelector('#demo-pdv-root');

  function mountPhone() {
    if (cleanupPhone) cleanupPhone();
    cleanupPhone = mountCustomerView(phoneRoot, { slug, tableNumber, navigate });
    const lbl = root.querySelector('#demo-phone-label');
    if (lbl) lbl.textContent = `📱 Celular do Cliente (QR Code • Mesa ${tableNumber})`;
    const link = root.querySelector('#demo-open-tab');
    if (link) link.setAttribute('href', clientUrl());
  }

  mountPhone();
  cleanupPdv = mountPdvView(pdvRoot, { slug, navigate, currentUser, onLogout, embedded: true });

  root.querySelectorAll('[data-go]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.go));
  });

  root.querySelector('#demo-table-select')?.addEventListener('change', (e) => {
    tableNumber = e.target.value;
    mountPhone();
  });

  api('/api/public/brand')
    .then((d) => {
      if (d?.tenant) {
        const titleEl = root.querySelector('#demo-title');
        if (titleEl) titleEl.textContent = `⚡ Teste Ao Vivo — ${escapeHtml(d.tenant.name)}`;
        setThemeColor(d.tenant.accentColor);
      }
    })
    .catch(() => {});

  return () => {
    if (cleanupPhone) cleanupPhone();
    if (cleanupPdv) cleanupPdv();
  };
}
