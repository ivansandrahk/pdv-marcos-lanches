import { api, showToast } from './api.js';
import { mountMarcosLoginView } from './views/login.js';
import { mountDemoSplitView } from './views/demo.js';
import { mountCustomerView } from './views/customer.js';
import { mountPdvView } from './views/pdv.js';
import { mountAdminView } from './views/admin.js';

const SLUG = 'marcos-lanches';
const root = document.getElementById('app');
let cleanupCurrentView = null;
let currentUser = null;
let authChecked = false;

async function ensureAuth() {
  if (authChecked) return currentUser;
  try {
    const res = await api('/api/auth/me');
    currentUser = res.user || null;
  } catch {
    currentUser = null;
  }
  authChecked = true;
  return currentUser;
}

async function handleLogout() {
  try {
    await api('/api/auth/logout', { method: 'POST', body: {} });
  } catch {}
  currentUser = null;
  authChecked = true;
  navigate('/login');
}

function navigate(path) {
  if (window.location.pathname !== path) {
    window.history.pushState({}, '', path);
  }
  renderRoute();
}

async function renderRoute() {
  if (typeof cleanupCurrentView === 'function') {
    cleanupCurrentView();
    cleanupCurrentView = null;
  }

  const pathname = window.location.pathname.replace(/\/+$/, '') || '/';

  // 1. Public Customer QR Menu (/m/01 or /m/marcos-lanches/01)
  const shortTableMatch = pathname.match(/^\/m\/(\d+)$/);
  const longTableMatch = pathname.match(/^\/m\/[^/]+\/(\d+)$/);
  const tableMatch = shortTableMatch || longTableMatch;
  if (tableMatch) {
    cleanupCurrentView = mountCustomerView(root, {
      slug: SLUG,
      tableNumber: tableMatch[1],
      navigate
    });
    return;
  }

  await ensureAuth();

  // 2. Login (/login or /loja/*)
  if (pathname === '/login' || pathname.startsWith('/loja')) {
    if (currentUser) {
      navigate('/pdv');
      return;
    }
    cleanupCurrentView = mountMarcosLoginView(root, {
      navigate,
      onAuthSuccess: (user) => { currentUser = user; }
    });
    return;
  }

  // 3. PDV (/pdv or /pdv/*)
  if (pathname === '/pdv' || pathname.startsWith('/pdv/')) {
    if (!currentUser) {
      navigate('/login');
      return;
    }
    cleanupCurrentView = mountPdvView(root, {
      slug: SLUG,
      navigate,
      currentUser,
      onLogout: handleLogout
    });
    return;
  }

  // 4. Admin & QR Codes (/admin or /admin/*)
  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    if (!currentUser) {
      navigate('/login');
      return;
    }
    if (currentUser.role === 'TENANT_STAFF') {
      showToast('Acesso ao painel Admin é exclusivo do Gerente.', 'warning');
      navigate('/pdv');
      return;
    }
    cleanupCurrentView = mountAdminView(root, {
      slug: SLUG,
      navigate,
      currentUser,
      onLogout: handleLogout
    });
    return;
  }

  // 5. Split-screen test mode (/demo or /demo/*)
  if (pathname === '/demo' || pathname.startsWith('/demo/')) {
    if (!currentUser) {
      navigate('/login');
      return;
    }
    cleanupCurrentView = mountDemoSplitView(root, {
      slug: SLUG,
      navigate,
      currentUser,
      onLogout: handleLogout
    });
    return;
  }

  // 6. Default Root (/) -> PDV if logged in, otherwise exclusive Marcos Lanches Login
  if (currentUser) {
    navigate('/pdv');
    return;
  }
  cleanupCurrentView = mountMarcosLoginView(root, {
    navigate,
    onAuthSuccess: (user) => { currentUser = user; }
  });
}

window.addEventListener('popstate', renderRoute);
renderRoute();
