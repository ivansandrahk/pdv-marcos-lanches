import { api, showToast, escapeHtml, setThemeColor } from '../api.js';

export function mountMarcosLoginView(root, { navigate, onAuthSuccess }) {
  const state = {
    tenant: {
      name: 'Marcos Lanches',
      logoEmoji: '🍔',
      accentColor: '#b91c1c',
      tagline: 'Acesso Exclusivo — PDV & Gestão de Mesas'
    },
    submitting: false
  };

  setThemeColor(state.tenant.accentColor);
  document.title = 'Marcos Lanches — Acesso ao PDV';

  api('/api/public/brand')
    .then((d) => {
      if (d?.tenant) {
        state.tenant = d.tenant;
        setThemeColor(d.tenant.accentColor);
        document.title = `${d.tenant.name} — Acesso ao PDV`;
        render();
      }
    })
    .catch(() => {});

  async function doLogin(email, password) {
    if (state.submitting) return;
    state.submitting = true;
    render();
    try {
      const res = await api('/api/auth/login', {
        method: 'POST',
        body: { email, password }
      });
      onAuthSuccess?.(res.user);
      showToast(`Bem-vindo(a), ${res.user.name}!`, 'success', 2500);
      navigate('/pdv');
    } catch (err) {
      state.submitting = false;
      showToast(err.message, 'error', 4000);
      render();
    }
  }

  function render() {
    const t = state.tenant;
    root.innerHTML = `
      <div class="auth-page" style="background:radial-gradient(circle at top center, ${escapeHtml(t.accentColor)}32, transparent 48%), var(--bg-dark);">
        <div class="auth-shell">
          <div class="auth-card" style="border-top:4px solid ${escapeHtml(t.accentColor)};">
            <div style="text-align:center;margin-bottom:24px;">
              <div style="width:72px;height:72px;border-radius:20px;margin:0 auto 14px;background:${escapeHtml(t.accentColor)}22;border:1.5px solid ${escapeHtml(t.accentColor)}66;display:flex;align-items:center;justify-content:center;font-size:36px;">
                ${escapeHtml(t.logoEmoji)}
              </div>
              <h1 style="font-size:24px;font-weight:800;">${escapeHtml(t.name)}</h1>
              <div style="font-size:13px;color:var(--text-muted);margin-top:4px;">Acesso Restrito — PDV & Gestão de Mesas</div>
            </div>

            <form id="marcos-login-form">
              <div class="form-group">
                <label>E-mail do Operador / Gerente</label>
                <input class="input-dark" type="email" name="email" placeholder="gerente@marcoslanches.com" autocomplete="username" required />
              </div>
              <div class="form-group">
                <label>Senha</label>
                <input class="input-dark" type="password" name="password" placeholder="••••••••" autocomplete="current-password" required />
              </div>
              <button type="submit" class="btn btn-brand btn-lg" style="width:100%;margin-top:8px;background:${escapeHtml(t.accentColor)};" ${state.submitting ? 'disabled' : ''}>
                ${state.submitting ? 'Autenticando...' : `Entrar no PDV ${escapeHtml(t.name)}`}
              </button>
            </form>

            <div style="text-align:center;margin-top:20px;font-size:12px;color:var(--text-muted);">
              Sistema exclusivo de atendimento e gestão interna.
            </div>
          </div>
        </div>
      </div>
    `;

    const form = root.querySelector('#marcos-login-form');
    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      doLogin(fd.get('email'), fd.get('password'));
    });
  }

  render();
  return () => {};
}
