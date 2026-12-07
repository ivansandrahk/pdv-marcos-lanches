import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import {
  TENANT_SLUG,
  createMarcosDatabase,
  defaultMarcosUsers,
  uid,
  hashPassword,
  verifyPassword
} from './data/seed.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'db.json');
const PORT = Number(process.env.PORT || 3030);

// --- Database Load / Save ---
let db = loadDatabase();

function loadDatabase() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.tenants) && parsed.tenants.length > 0) {
        if (!Array.isArray(parsed.users) || parsed.users.length === 0) {
          parsed.users = defaultMarcosUsers();
          saveDatabase(parsed);
        }
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Falha ao ler db.json, recriando base inicial:', err.message);
  }
  const seeded = createMarcosDatabase();
  saveDatabase(seeded);
  return seeded;
}

function saveDatabase(data = db) {
  try {
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf8');
  } catch (err) {
    console.error('Erro ao salvar db.json:', err.message);
  }
}

function getTenant() {
  return db.tenants.find((t) => t.slug === TENANT_SLUG) || db.tenants[0];
}

// --- Session Auth (HttpOnly Cookie) ---
const sessions = new Map();

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return out;
}

function isSecureRequest(req) {
  return req.headers['x-forwarded-proto'] === 'https' || req.socket?.encrypted === true;
}

function getAuthUser(req) {
  const token = parseCookies(req).mp_session;
  if (!token) return null;
  const sess = sessions.get(token);
  if (!sess) return null;
  const user = (db.users || []).find((u) => u.id === sess.userId);
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    tenantSlug: TENANT_SLUG
  };
}

function createSessionCookie(req, userId) {
  const token = crypto.randomBytes(24).toString('hex');
  sessions.set(token, { userId, createdAt: Date.now() });
  const securePart = isSecureRequest(req) ? '; Secure' : '';
  return `mp_session=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800${securePart}`;
}

function clearSession(req) {
  const token = parseCookies(req).mp_session;
  if (token) sessions.delete(token);
  const securePart = isSecureRequest(req) ? '; Secure' : '';
  return `mp_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${securePart}`;
}

function checkAccess(req, { requireOwner = false } = {}) {
  const user = getAuthUser(req);
  if (!user) return { ok: false, status: 401, error: 'Faça login para acessar o PDV.' };
  if (requireOwner && user.role !== 'TENANT_OWNER') {
    return { ok: false, status: 403, error: 'Apenas o gerente tem permissão para esta ação.' };
  }
  return { ok: true, user };
}

// --- Real-Time Event Log ---
const eventLog = { rev: 1, events: [] };

function broadcast(eventType, payload = {}) {
  eventLog.rev += 1;
  const entry = { rev: eventLog.rev, type: eventType, ts: Date.now(), ...payload };
  eventLog.events.push(entry);
  if (eventLog.events.length > 60) eventLog.events.shift();
}

// --- Helpers ---
function getLanIp() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) return net.address;
    }
  }
  return 'localhost';
}

function computeMetrics(tenant) {
  const allOrders = tenant.orders || [];
  const activeOrders = allOrders.filter((o) => ['PENDING', 'PREPARING', 'DISPATCHED'].includes(o.status));
  const confirmedOrders = allOrders.filter((o) => o.status === 'CONFIRMED');
  const clientConfirmed = confirmedOrders.filter((o) => o.confirmedBy === 'CLIENT');

  let prepSum = 0;
  let prepCount = 0;
  let deliverySum = 0;
  let deliveryCount = 0;

  for (const o of confirmedOrders) {
    if (o.acceptedAt && o.dispatchedAt && o.dispatchedAt >= o.acceptedAt) {
      prepSum += (o.dispatchedAt - o.acceptedAt) / 1000;
      prepCount++;
    }
    if (o.createdAt && o.confirmedAt && o.confirmedAt >= o.createdAt) {
      deliverySum += (o.confirmedAt - o.createdAt) / 1000;
      deliveryCount++;
    }
  }

  const closedRevenue = (tenant.closedSessions || []).reduce((acc, s) => acc + (Number(s.grandTotal) || 0), 0);
  const openRevenue = allOrders
    .filter((o) => o.status !== 'CANCELLED' && o.sessionId && tenant.tables.some((tb) => tb.sessionId === o.sessionId))
    .reduce((acc, o) => acc + (Number(o.total) || 0), 0);

  const occupiedTables = tenant.tables.filter((tb) => Boolean(tb.sessionId)).length;

  const productCounts = new Map();
  for (const o of allOrders) {
    if (o.status === 'CANCELLED') continue;
    for (const item of o.items || []) {
      productCounts.set(item.name, (productCounts.get(item.name) || 0) + (item.qty || 1));
    }
  }
  const topProducts = Array.from(productCounts.entries())
    .map(([name, qty]) => ({ name, qty }))
    .sort((a, b) => b.qty - a.qty)
    .slice(0, 5);

  return {
    occupiedTables,
    totalTables: tenant.tables.length,
    activeOrdersCount: activeOrders.length,
    confirmedOrdersCount: confirmedOrders.length,
    clientConfirmationRate: confirmedOrders.length
      ? Math.round((clientConfirmed.length / confirmedOrders.length) * 100)
      : 100,
    avgPrepSeconds: prepCount ? Math.round(prepSum / prepCount) : 0,
    avgDeliverySeconds: deliveryCount ? Math.round(deliverySum / deliveryCount) : 0,
    openRevenue: Number(openRevenue.toFixed(2)),
    closedRevenue: Number(closedRevenue.toFixed(2)),
    totalRevenue: Number((openRevenue + closedRevenue).toFixed(2)),
    activeAlertsCount: (tenant.alerts || []).filter((a) => !a.resolved).length,
    topProducts
  };
}

function sendJson(res, status, data, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(JSON.stringify(data));
}

async function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) reject(new Error('Payload too large'));
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function serveStaticFile(res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Arquivo não encontrado');
      return;
    }
    res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-cache' });
    res.end(content);
  });
}

// --- HTTP Server ---
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || `localhost:${PORT}`}`);
  const pathname = url.pathname;
  const method = req.method;
  const tenant = getTenant();

  try {
    // Health check for Render / Railway
    if (method === 'GET' && pathname === '/health') {
      return sendJson(res, 200, { ok: true, app: tenant.name, uptime: Math.round(process.uptime()) });
    }

    // Meta
    if (method === 'GET' && pathname === '/api/meta') {
      const lanIp = getLanIp();
      return sendJson(res, 200, {
        port: PORT,
        lanIp,
        lanUrl: `http://${lanIp}:${PORT}`,
        isProduction: process.env.NODE_ENV === 'production'
      });
    }

    // Public Branding
    if (method === 'GET' && (pathname === '/api/public/brand' || pathname.startsWith('/api/public/tenants/'))) {
      return sendJson(res, 200, {
        tenant: {
          slug: tenant.slug,
          name: tenant.name,
          type: tenant.type,
          tagline: tenant.tagline,
          accentColor: tenant.accentColor,
          logoEmoji: tenant.logoEmoji,
          active: true
        }
      });
    }

    // Auth
    if (method === 'GET' && pathname === '/api/auth/me') {
      return sendJson(res, 200, { user: getAuthUser(req) });
    }

    if (method === 'POST' && pathname === '/api/auth/login') {
      const body = await readBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');

      const user = (db.users || []).find((u) => u.email.toLowerCase() === email);
      if (!user || !verifyPassword(password, user.passwordHash)) {
        return sendJson(res, 401, { error: 'E-mail ou senha incorretos.' });
      }

      const cookie = createSessionCookie(req, user.id);
      return sendJson(
        res,
        200,
        {
          user: {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            tenantSlug: TENANT_SLUG
          }
        },
        { 'Set-Cookie': cookie }
      );
    }

    if (method === 'POST' && pathname === '/api/auth/logout') {
      return sendJson(res, 200, { ok: true }, { 'Set-Cookie': clearSession(req) });
    }

    // QR Code SVG Generator
    if (method === 'GET' && pathname === '/api/qrcode') {
      const text = url.searchParams.get('text') || `http://localhost:${PORT}/m/01`;
      const svg = await QRCode.toString(text, {
        type: 'svg',
        margin: 1,
        width: 240,
        color: { dark: '#0f172a', light: '#ffffff' }
      });
      res.writeHead(200, {
        'Content-Type': 'image/svg+xml',
        'Cache-Control': 'public, max-age=3600'
      });
      return res.end(svg);
    }

    // --- Tenant API routes (scoped exclusively to Marcos Lanches) ---
    const tenantMatch = pathname.match(/^\/api\/tenants\/[^/]+(\/.*)?$/);
    if (tenantMatch) {
      const subpath = tenantMatch[1] || '';

      if (method === 'GET' && subpath === '/events') {
        const since = Number(url.searchParams.get('since') || 0);
        const events = since > 0 ? eventLog.events.filter((e) => e.rev > since) : [];
        return sendJson(res, 200, { rev: eventLog.rev, events });
      }

      // Public Customer QR Menu State
      if (method === 'GET' && subpath === '/state') {
        return sendJson(res, 200, {
          tenant: {
            id: tenant.id,
            slug: tenant.slug,
            name: tenant.name,
            type: tenant.type,
            tagline: tenant.tagline,
            accentColor: tenant.accentColor,
            logoEmoji: tenant.logoEmoji,
            active: true,
            serviceFeePercent: tenant.serviceFeePercent,
            requireTablePin: tenant.requireTablePin,
            tableCount: tenant.tables.length
          },
          categories: tenant.categories,
          products: tenant.products,
          tables: tenant.tables.map((tb) => ({
            number: tb.number,
            label: tb.label,
            sessionId: tb.sessionId,
            openedAt: tb.openedAt
          })),
          orders: tenant.orders
        });
      }

      // Authenticated PDV / Admin Full State
      if (method === 'GET' && subpath === '/pdv-state') {
        const auth = checkAccess(req);
        if (!auth.ok) return sendJson(res, auth.status, { error: auth.error });

        const staffUsers = (db.users || []).map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          role: u.role
        }));

        return sendJson(res, 200, {
          currentUser: auth.user,
          tenant: {
            id: tenant.id,
            slug: tenant.slug,
            name: tenant.name,
            type: tenant.type,
            tagline: tenant.tagline,
            accentColor: tenant.accentColor,
            logoEmoji: tenant.logoEmoji,
            active: true,
            serviceFeePercent: tenant.serviceFeePercent,
            requireTablePin: tenant.requireTablePin,
            tableCount: tenant.tables.length
          },
          categories: tenant.categories,
          products: tenant.products,
          tables: tenant.tables,
          orders: tenant.orders,
          alerts: tenant.alerts,
          closedSessions: tenant.closedSessions,
          staffUsers,
          metrics: computeMetrics(tenant)
        });
      }

      // Create Order
      if (method === 'POST' && subpath === '/orders') {
        const body = await readBody(req);
        if (body.fromPdv) {
          const auth = checkAccess(req);
          if (!auth.ok) return sendJson(res, auth.status, { error: auth.error });
        }

        const tableNumber = String(body.tableNumber || '').padStart(2, '0');
        const table = tenant.tables.find((tb) => tb.number === tableNumber);
        if (!table) return sendJson(res, 404, { error: `Mesa ${tableNumber} não existe.` });

        if (tenant.requireTablePin && !body.fromPdv) {
          if (String(body.pin || '').trim() !== String(table.pin)) {
            return sendJson(res, 403, { error: 'PIN da mesa inválido. Peça o código de 4 dígitos ao atendente.' });
          }
        }

        if (body.idempotencyKey) {
          const existing = tenant.orders.find((o) => o.idempotencyKey === body.idempotencyKey);
          if (existing) return sendJson(res, 200, { order: existing, duplicate: true });
        }

        const rawItems = Array.isArray(body.items) ? body.items : [];
        if (rawItems.length === 0) return sendJson(res, 400, { error: 'Adicione pelo menos um item ao pedido.' });

        const resolvedItems = [];
        const stations = new Set();
        let total = 0;

        for (const reqItem of rawItems) {
          const product = tenant.products.find((p) => p.id === reqItem.productId);
          if (!product) continue;
          if (!product.available && !body.fromPdv) {
            return sendJson(res, 409, { error: `O item "${product.name}" acabou de ficar indisponível.` });
          }
          const qty = Math.max(1, Math.min(30, Number(reqItem.qty) || 1));
          const chosenModNames = Array.isArray(reqItem.modifiers) ? reqItem.modifiers : [];
          let modPriceSum = 0;
          for (const modName of chosenModNames) {
            const mObj = (product.modifiers || []).find((m) => m.name === modName);
            if (mObj) modPriceSum += Number(mObj.price) || 0;
          }
          const unitPrice = Number((Number(product.price) + modPriceSum).toFixed(2));
          total += unitPrice * qty;
          stations.add(product.station || 'cozinha');
          resolvedItems.push({
            productId: product.id,
            name: product.name,
            qty,
            unitPrice,
            modifiers: chosenModNames,
            notes: String(reqItem.notes || '').trim().slice(0, 180)
          });
        }

        if (resolvedItems.length === 0) return sendJson(res, 400, { error: 'Nenhum produto válido encontrado.' });

        if (!table.sessionId) {
          table.sessionId = uid('sess');
          table.openedAt = Date.now();
        }

        tenant.orderCounter = (tenant.orderCounter || 100) + 1;
        const station = stations.size > 1 ? 'misto' : Array.from(stations)[0] || 'cozinha';

        const order = {
          id: uid('ord'),
          code: tenant.orderCounter,
          tableNumber: table.number,
          sessionId: table.sessionId,
          customerName: String(body.customerName || '').trim().slice(0, 40) || `Cliente Mesa ${table.number}`,
          station,
          status: body.fromPdv ? 'PREPARING' : 'PENDING',
          items: resolvedItems,
          total: Number(total.toFixed(2)),
          idempotencyKey: body.idempotencyKey || null,
          source: body.fromPdv ? 'PDV' : 'QR_CLIENT',
          createdAt: Date.now(),
          acceptedAt: body.fromPdv ? Date.now() : null,
          dispatchedAt: null,
          confirmedAt: null,
          confirmedBy: null,
          cancelReason: null,
          issue: null
        };

        tenant.orders.unshift(order);
        saveDatabase();
        broadcast('order_created', { order, tableNumber: table.number });
        return sendJson(res, 201, { order });
      }

      // PDV: Update Order Status
      const statusMatch = subpath.match(/^\/orders\/([^/]+)\/status$/);
      if (method === 'PATCH' && statusMatch) {
        const auth = checkAccess(req);
        if (!auth.ok) return sendJson(res, auth.status, { error: auth.error });

        const order = tenant.orders.find((o) => o.id === statusMatch[1]);
        if (!order) return sendJson(res, 404, { error: 'Pedido não encontrado.' });

        const body = await readBody(req);
        const nextStatus = body.status;
        if (!['PENDING', 'PREPARING', 'DISPATCHED', 'CONFIRMED', 'CANCELLED'].includes(nextStatus)) {
          return sendJson(res, 400, { error: 'Status inválido.' });
        }

        const now = Date.now();
        order.status = nextStatus;
        if (nextStatus === 'PREPARING' && !order.acceptedAt) order.acceptedAt = now;
        if (nextStatus === 'DISPATCHED') {
          if (!order.acceptedAt) order.acceptedAt = now;
          order.dispatchedAt = now;
        }
        if (nextStatus === 'CONFIRMED') {
          if (!order.acceptedAt) order.acceptedAt = now;
          if (!order.dispatchedAt) order.dispatchedAt = now;
          order.confirmedAt = now;
          order.confirmedBy = body.confirmedBy || 'PDV';
          order.issue = null;
        }
        if (nextStatus === 'CANCELLED') {
          order.cancelReason = String(body.reason || 'Cancelado pelo balcão').trim();
        }

        saveDatabase();
        broadcast('order_updated', { order, tableNumber: order.tableNumber });
        return sendJson(res, 200, { order });
      }

      // Customer QR: Confirm Arrival
      const confirmMatch = subpath.match(/^\/orders\/([^/]+)\/confirm$/);
      if (method === 'POST' && confirmMatch) {
        const order = tenant.orders.find((o) => o.id === confirmMatch[1]);
        if (!order) return sendJson(res, 404, { error: 'Pedido não encontrado.' });

        const now = Date.now();
        if (!order.acceptedAt) order.acceptedAt = now;
        if (!order.dispatchedAt) order.dispatchedAt = now;
        order.status = 'CONFIRMED';
        order.confirmedAt = now;
        order.confirmedBy = 'CLIENT';
        order.issue = null;

        for (const al of tenant.alerts) {
          if (al.orderId === order.id && !al.resolved) {
            al.resolved = true;
            al.resolvedAt = now;
          }
        }

        saveDatabase();
        broadcast('order_confirmed', { order, tableNumber: order.tableNumber });
        return sendJson(res, 200, { order });
      }

      // Customer QR: Report Issue
      const issueMatch = subpath.match(/^\/orders\/([^/]+)\/issue$/);
      if (method === 'POST' && issueMatch) {
        const order = tenant.orders.find((o) => o.id === issueMatch[1]);
        if (!order) return sendJson(res, 404, { error: 'Pedido não encontrado.' });

        const body = await readBody(req);
        const message = String(body.message || 'Cliente reportou pendência no pedido').trim().slice(0, 200);
        order.issue = { message, reportedAt: Date.now() };

        const alert = {
          id: uid('alert'),
          type: 'ORDER_ISSUE',
          tableNumber: order.tableNumber,
          orderId: order.id,
          orderCode: order.code,
          customerName: order.customerName,
          message: `Pedido #${order.code}: ${message}`,
          createdAt: Date.now(),
          resolved: false,
          resolvedAt: null
        };
        tenant.alerts.unshift(alert);

        saveDatabase();
        broadcast('alert_created', { alert, order });
        return sendJson(res, 201, { order, alert });
      }

      // Customer QR: Call Waiter / Request Bill
      if (method === 'POST' && subpath === '/alerts') {
        const body = await readBody(req);
        const tableNumber = String(body.tableNumber || '').padStart(2, '0');
        const table = tenant.tables.find((tb) => tb.number === tableNumber);
        if (!table) return sendJson(res, 404, { error: 'Mesa não encontrada.' });

        const type = body.type === 'BILL_REQUEST' ? 'BILL_REQUEST' : 'WAITER_CALL';
        const message =
          type === 'BILL_REQUEST'
            ? `Pediu a conta (${body.paymentMethod || 'Forma não informada'})`
            : String(body.message || 'Chamou o garçom na mesa').trim().slice(0, 140);

        const alert = {
          id: uid('alert'),
          type,
          tableNumber: table.number,
          customerName: String(body.customerName || `Mesa ${table.number}`).trim(),
          paymentMethod: body.paymentMethod || null,
          message,
          createdAt: Date.now(),
          resolved: false,
          resolvedAt: null
        };
        tenant.alerts.unshift(alert);

        saveDatabase();
        broadcast('alert_created', { alert });
        return sendJson(res, 201, { alert });
      }

      // PDV: Resolve Alert
      const alertResolveMatch = subpath.match(/^\/alerts\/([^/]+)\/resolve$/);
      if (method === 'PATCH' && alertResolveMatch) {
        const auth = checkAccess(req);
        if (!auth.ok) return sendJson(res, auth.status, { error: auth.error });

        const alert = tenant.alerts.find((a) => a.id === alertResolveMatch[1]);
        if (!alert) return sendJson(res, 404, { error: 'Alerta não encontrado.' });

        alert.resolved = true;
        alert.resolvedAt = Date.now();
        saveDatabase();
        broadcast('alert_resolved', { alert });
        return sendJson(res, 200, { alert });
      }

      // PDV: Close Table
      const closeTableMatch = subpath.match(/^\/tables\/([^/]+)\/close$/);
      if (method === 'POST' && closeTableMatch) {
        const auth = checkAccess(req);
        if (!auth.ok) return sendJson(res, auth.status, { error: auth.error });

        const tableNumber = String(closeTableMatch[1]).padStart(2, '0');
        const table = tenant.tables.find((tb) => tb.number === tableNumber);
        if (!table) return sendJson(res, 404, { error: 'Mesa não encontrada.' });

        const body = await readBody(req);
        const currentSessionId = table.sessionId;
        const sessionOrders = tenant.orders.filter(
          (o) => o.tableNumber === table.number && o.sessionId === currentSessionId && o.status !== 'CANCELLED'
        );

        const now = Date.now();
        for (const o of sessionOrders) {
          if (o.status !== 'CONFIRMED') {
            o.status = 'CONFIRMED';
            o.confirmedAt = now;
            o.confirmedBy = 'PDV';
          }
        }

        const subtotal = sessionOrders.reduce((acc, o) => acc + Number(o.total || 0), 0);
        const includeFee = body.includeServiceFee !== false;
        const serviceFee = includeFee ? Number(((subtotal * (tenant.serviceFeePercent || 0)) / 100).toFixed(2)) : 0;
        const grandTotal = Number((subtotal + serviceFee).toFixed(2));

        if (subtotal > 0) {
          tenant.closedSessions.unshift({
            id: uid('closed'),
            tableNumber: table.number,
            sessionId: currentSessionId,
            total: Number(subtotal.toFixed(2)),
            serviceFee,
            grandTotal,
            paymentMethod: String(body.paymentMethod || 'Pix'),
            closedAt: now,
            orderCount: sessionOrders.length
          });
        }

        for (const a of tenant.alerts) {
          if (a.tableNumber === table.number && !a.resolved) {
            a.resolved = true;
            a.resolvedAt = now;
          }
        }

        table.sessionId = null;
        table.openedAt = null;
        table.pin = String(1000 + Math.floor(Math.random() * 8999));

        saveDatabase();
        broadcast('table_closed', { tableNumber: table.number, grandTotal });
        return sendJson(res, 200, { ok: true, tableNumber: table.number, grandTotal });
      }

      // Admin (Owner): Products CRUD
      if (method === 'POST' && subpath === '/products') {
        const auth = checkAccess(req, { requireOwner: true });
        if (!auth.ok) return sendJson(res, auth.status, { error: auth.error });

        const body = await readBody(req);
        const name = String(body.name || '').trim();
        if (!name) return sendJson(res, 400, { error: 'Informe o nome do produto.' });

        const product = {
          id: uid('prod'),
          categoryId: body.categoryId || tenant.categories[0]?.id || 'ml_artesanais',
          name,
          description: String(body.description || '').trim(),
          price: Math.max(0, Number(body.price) || 0),
          prepMinutes: Math.max(1, Number(body.prepMinutes) || 10),
          station: body.station === 'bar' ? 'bar' : 'cozinha',
          available: true,
          emoji: String(body.emoji || '🍽️').slice(0, 4),
          modifiers: Array.isArray(body.modifiers) ? body.modifiers : []
        };
        tenant.products.unshift(product);
        saveDatabase();
        broadcast('menu_updated', { product });
        return sendJson(res, 201, { product });
      }

      const prodMatch = subpath.match(/^\/products\/([^/]+)$/);
      if (method === 'PATCH' && prodMatch) {
        const auth = checkAccess(req, { requireOwner: true });
        if (!auth.ok) return sendJson(res, auth.status, { error: auth.error });

        const product = tenant.products.find((p) => p.id === prodMatch[1]);
        if (!product) return sendJson(res, 404, { error: 'Produto não encontrado.' });

        const body = await readBody(req);
        if (typeof body.available === 'boolean') product.available = body.available;
        if (body.name !== undefined) product.name = String(body.name).trim() || product.name;
        if (body.description !== undefined) product.description = String(body.description).trim();
        if (body.price !== undefined) product.price = Math.max(0, Number(body.price) || 0);
        if (body.station === 'bar' || body.station === 'cozinha') product.station = body.station;
        if (body.prepMinutes !== undefined) product.prepMinutes = Math.max(1, Number(body.prepMinutes) || 10);

        saveDatabase();
        broadcast('menu_updated', { product });
        return sendJson(res, 200, { product });
      }

      if (method === 'DELETE' && prodMatch) {
        const auth = checkAccess(req, { requireOwner: true });
        if (!auth.ok) return sendJson(res, auth.status, { error: auth.error });

        const idx = tenant.products.findIndex((p) => p.id === prodMatch[1]);
        if (idx === -1) return sendJson(res, 404, { error: 'Produto não encontrado.' });
        tenant.products.splice(idx, 1);
        saveDatabase();
        broadcast('menu_updated', {});
        return sendJson(res, 200, { ok: true });
      }

      // Admin (Owner): Team Management
      if (method === 'POST' && subpath === '/users') {
        const auth = checkAccess(req, { requireOwner: true });
        if (!auth.ok) return sendJson(res, auth.status, { error: auth.error });

        const body = await readBody(req);
        const name = String(body.name || '').trim();
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '').trim();
        const role = body.role === 'TENANT_OWNER' ? 'TENANT_OWNER' : 'TENANT_STAFF';

        if (!name || !email || password.length < 4) {
          return sendJson(res, 400, { error: 'Informe nome, e-mail e senha (mín. 4 caracteres).' });
        }
        if ((db.users || []).some((u) => u.email.toLowerCase() === email)) {
          return sendJson(res, 409, { error: 'Este e-mail já está cadastrado.' });
        }

        const newUser = {
          id: uid('usr'),
          name,
          email,
          passwordHash: hashPassword(password),
          role,
          tenantSlug: TENANT_SLUG
        };
        db.users.push(newUser);
        saveDatabase();
        return sendJson(res, 201, {
          user: { id: newUser.id, name: newUser.name, email: newUser.email, role: newUser.role }
        });
      }

      const userDelMatch = subpath.match(/^\/users\/([^/]+)$/);
      if (method === 'DELETE' && userDelMatch) {
        const auth = checkAccess(req, { requireOwner: true });
        if (!auth.ok) return sendJson(res, auth.status, { error: auth.error });

        const targetId = userDelMatch[1];
        if (targetId === auth.user.id) {
          return sendJson(res, 400, { error: 'Você não pode excluir o seu próprio usuário logado.' });
        }
        const idx = (db.users || []).findIndex((u) => u.id === targetId);
        if (idx === -1) return sendJson(res, 404, { error: 'Usuário não encontrado.' });

        db.users.splice(idx, 1);
        saveDatabase();
        return sendJson(res, 200, { ok: true });
      }

      // Admin (Owner): Settings
      if (method === 'PATCH' && subpath === '/settings') {
        const auth = checkAccess(req, { requireOwner: true });
        if (!auth.ok) return sendJson(res, auth.status, { error: auth.error });

        const body = await readBody(req);
        if (body.name) tenant.name = String(body.name).trim();
        if (body.tagline !== undefined) tenant.tagline = String(body.tagline).trim();
        if (body.accentColor && /^#[0-9a-fA-F]{6}$/.test(body.accentColor)) tenant.accentColor = body.accentColor;
        if (body.serviceFeePercent !== undefined) tenant.serviceFeePercent = Math.max(0, Math.min(25, Number(body.serviceFeePercent) || 0));
        if (typeof body.requireTablePin === 'boolean') tenant.requireTablePin = body.requireTablePin;
        if (body.tableCount !== undefined) {
          const desired = Math.min(60, Math.max(2, Number(body.tableCount) || tenant.tables.length));
          while (tenant.tables.length < desired) {
            const num = String(tenant.tables.length + 1).padStart(2, '0');
            tenant.tables.push({
              number: num,
              label: `Mesa ${num}`,
              pin: String(1000 + Math.floor(Math.random() * 8999)),
              sessionId: null,
              openedAt: null
            });
          }
          if (tenant.tables.length > desired) tenant.tables = tenant.tables.slice(0, desired);
          tenant.tableCount = tenant.tables.length;
        }
        saveDatabase();
        broadcast('settings_updated', { tenant });
        return sendJson(res, 200, { ok: true });
      }

      return sendJson(res, 404, { error: 'Rota API não encontrada.' });
    }

    // Static Files & SPA Fallback
    const safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
    const filePath = path.join(PUBLIC_DIR, safePath === '/' ? 'index.html' : safePath);

    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      return serveStaticFile(res, filePath);
    }

    return serveStaticFile(res, path.join(PUBLIC_DIR, 'index.html'));
  } catch (err) {
    console.error('Server error:', err);
    return sendJson(res, 500, { error: err.message || 'Erro interno do servidor.' });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  const lanIp = getLanIp();
  console.log(`\n🍔 PDV Marcos Lanches rodando!`);
  console.log(`   Local:  http://localhost:${PORT}`);
  console.log(`   Wi-Fi:  http://${lanIp}:${PORT}\n`);
});
