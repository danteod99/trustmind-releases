import React, { useState, useEffect } from 'react';

// Multinavegador antidetect: navegadores con proxy + huella propios, SIN cuenta.
// No aparecen en automatizaciones; solo se abren para navegar libremente.

const TIMEZONES = [
  'America/Lima',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Bogota',
  'America/Mexico_City',
  'America/Buenos_Aires',
  'America/Sao_Paulo',
  'Europe/London',
  'Europe/Madrid',
  'Europe/Berlin',
  'Asia/Tokyo',
  'Asia/Shanghai',
];

const INPUT_CLASS = 'w-full bg-trust-surface border border-trust-border rounded-lg px-3 py-2.5 text-trust-dark text-sm focus:outline-none focus:border-trust-accent focus:ring-1 focus:ring-trust-accent/20';
const LABEL_CLASS = 'block text-xs text-trust-muted font-medium mb-1.5';

const EMPTY_FORM = {
  name: '',
  start_url: '',
  device_type: 'windows',
  device_model: '',
  proxy_type: 'http',
  proxy_host: '',
  proxy_port: '',
  proxy_user: '',
  proxy_pass: '',
  timezone: 'America/Lima',
  notes: '',
};

const GLOBE_ICON = (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V5zm0 4h18M7 6.5h.01M10 6.5h.01" />
  </svg>
);

// Acepta "host:puerto" o "host:puerto:usuario:clave" pegado de una sola vez
function parseProxyLine(line) {
  const raw = String(line || '').trim();
  const proto = (raw.match(/^(https?|socks5):\/\//i) || [])[1];
  const clean = raw.replace(/^(https?|socks5):\/\//i, '');
  if (!clean) return null;
  const withType = (o) => (o && proto ? { ...o, proxy_type: proto.toLowerCase() } : o);
  return withType(parseProxyParts(clean));
}

function parseProxyParts(clean) {
  if (clean.includes('@')) {
    const [auth, hostPort] = clean.split('@');
    const [user, ...passParts] = auth.split(':');
    const [host, port] = hostPort.split(':');
    return { proxy_host: host, proxy_port: port || '', proxy_user: user, proxy_pass: passParts.join(':') };
  }
  const parts = clean.split(':');
  if (parts.length < 2) return null;
  return {
    proxy_host: parts[0],
    proxy_port: parts[1],
    proxy_user: parts[2] || '',
    proxy_pass: parts.slice(3).join(':') || '',
  };
}

const DEVICE_ICONS = { windows: '🖥️', mac: '💻', android: '📱', iphone: '📱' };

function BrowserForm({ initial, deviceOptions, onSave, onCancel }) {
  const [form, setForm] = useState({ ...EMPTY_FORM, ...(initial || {}) });
  const [proxyLine, setProxyLine] = useState('');
  const [proxyTest, setProxyTest] = useState(null); // null | 'testing' | {success, latency, error}
  const testProxy = async () => {
    if (!form.proxy_host || !form.proxy_port) return setProxyTest({ success: false, error: 'Falta host o puerto' });
    setProxyTest('testing');
    const r = await window.api.testProxy({ host: form.proxy_host, port: form.proxy_port });
    setProxyTest(r || { success: false, error: 'Sin respuesta' });
  };
  const update = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const applyProxyLine = (val) => {
    setProxyLine(val);
    const parsed = parseProxyLine(val);
    if (parsed) setForm((f) => ({ ...f, ...parsed }));
  };

  const submit = (e) => {
    e.preventDefault();
    if (!form.name.trim()) return alert('El nombre es requerido');
    onSave(form);
  };

  return (
    <div className="fixed inset-0 bg-black/30 backdrop-blur-sm flex items-center justify-center z-50">
      <div className="bg-white border border-trust-border rounded-2xl w-full max-w-lg p-6 shadow-trust-lg max-h-[90vh] overflow-y-auto">
        <h3 className="text-lg font-bold text-trust-dark mb-1">{initial ? 'Editar navegador' : 'Nuevo navegador'}</h3>
        <p className="text-trust-muted text-sm mb-5">
          Navegador antidetect sin cuenta: huella, cookies y proxy propios.
        </p>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className={LABEL_CLASS}>Nombre</label>
            <input type="text" value={form.name} onChange={(e) => update('name', e.target.value)} placeholder="Ej: Navegador 1" className={INPUT_CLASS} autoFocus />
          </div>
          <div className="border border-trust-border rounded-xl p-4">
            <h4 className="text-sm font-semibold text-trust-muted mb-3">Dispositivo simulado</h4>
            <div className="grid grid-cols-4 gap-2 mb-3">
              {deviceOptions.map((d) => (
                <button
                  type="button"
                  key={d.id}
                  onClick={() => setForm((f) => ({ ...f, device_type: d.id, device_model: '' }))}
                  className={`px-2 py-2 rounded-lg text-xs font-medium border transition-colors ${
                    form.device_type === d.id
                      ? 'border-trust-accent bg-trust-accent/5 text-trust-accent'
                      : 'border-trust-border text-trust-muted hover:text-trust-dark'
                  }`}
                >
                  <span className="block text-base">{DEVICE_ICONS[d.id] || '🖥️'}</span>
                  {d.label}
                </button>
              ))}
            </div>
            <label className={LABEL_CLASS}>Modelo</label>
            <select value={form.device_model} onChange={(e) => update('device_model', e.target.value)} className={INPUT_CLASS}>
              <option value="">Automático (fijo para este navegador)</option>
              {(deviceOptions.find((d) => d.id === form.device_type)?.models || []).map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
            <p className="text-[11px] text-trust-muted mt-2">
              User agent, pantalla, táctil, GPU, núcleos y memoria se ajustan al dispositivo y se mantienen iguales cada vez que lo abres.
            </p>
          </div>

          <div>
            <label className={LABEL_CLASS}>Página de inicio (vacío = Google)</label>
            <input type="text" value={form.start_url} onChange={(e) => update('start_url', e.target.value)} placeholder="instagram.com, facebook.com, ..." className={INPUT_CLASS} />
          </div>

          <div className="border border-trust-border rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-sm font-semibold text-trust-muted">Proxy (opcional)</h4>
              <div className="flex items-center gap-2">
                {proxyTest && proxyTest !== 'testing' && (
                  <span className={`text-[11px] font-medium ${proxyTest.success ? 'text-trust-green' : 'text-trust-red'}`}>
                    {proxyTest.success ? `Responde (${proxyTest.latency} ms)` : `No responde: ${proxyTest.error}`}
                  </span>
                )}
                <button type="button" onClick={testProxy} disabled={proxyTest === 'testing'} className="px-2.5 py-1 bg-white border border-trust-border rounded-lg text-[11px] font-medium text-trust-muted hover:text-trust-dark disabled:opacity-50">
                  {proxyTest === 'testing' ? 'Probando...' : 'Probar proxy'}
                </button>
              </div>
            </div>
            <div className="mb-3">
              <label className={LABEL_CLASS}>Pegar proxy (host:puerto:usuario:clave)</label>
              <input type="text" value={proxyLine} onChange={(e) => applyProxyLine(e.target.value)} placeholder="123.45.67.89:8080:user:pass" className={INPUT_CLASS + ' font-mono'} />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className={LABEL_CLASS}>Tipo</label>
                <select value={form.proxy_type} onChange={(e) => update('proxy_type', e.target.value)} className={INPUT_CLASS}>
                  <option value="http">HTTP</option>
                  <option value="https">HTTPS</option>
                  <option value="socks5">SOCKS5</option>
                </select>
              </div>
              <div>
                <label className={LABEL_CLASS}>Host / IP</label>
                <input type="text" value={form.proxy_host} onChange={(e) => update('proxy_host', e.target.value)} placeholder="123.45.67.89" className={INPUT_CLASS} />
              </div>
              <div>
                <label className={LABEL_CLASS}>Puerto</label>
                <input type="text" value={form.proxy_port} onChange={(e) => update('proxy_port', e.target.value)} placeholder="8080" className={INPUT_CLASS} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 mt-3">
              <div>
                <label className={LABEL_CLASS}>Usuario</label>
                <input type="text" value={form.proxy_user} onChange={(e) => update('proxy_user', e.target.value)} className={INPUT_CLASS} />
              </div>
              <div>
                <label className={LABEL_CLASS}>Contraseña</label>
                <input type="password" value={form.proxy_pass} onChange={(e) => update('proxy_pass', e.target.value)} className={INPUT_CLASS} />
              </div>
            </div>
          </div>

          <div>
            <label className={LABEL_CLASS}>Zona horaria</label>
            <select value={form.timezone} onChange={(e) => update('timezone', e.target.value)} className={INPUT_CLASS}>
              {TIMEZONES.map((tz) => (<option key={tz} value={tz}>{tz}</option>))}
            </select>
          </div>
          <div>
            <label className={LABEL_CLASS}>Notas</label>
            <textarea value={form.notes} onChange={(e) => update('notes', e.target.value)} rows={2} className={INPUT_CLASS + ' resize-none'} />
          </div>

          <div className="flex gap-3 pt-2">
            <button type="submit" className="flex-1 px-4 py-2.5 bg-trust-accent text-white rounded-lg text-sm font-medium hover:bg-trust-accent-hover transition-colors">
              {initial ? 'Guardar cambios' : 'Crear navegador'}
            </button>
            <button type="button" onClick={onCancel} className="px-4 py-2.5 bg-gray-100 text-trust-muted rounded-lg text-sm hover:text-trust-dark transition-colors">
              Cancelar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function BulkForm({ deviceOptions, onCreate, onCancel }) {
  const [text, setText] = useState('');
  const [prefix, setPrefix] = useState('Navegador');
  const [deviceType, setDeviceType] = useState('android');
  const [startUrl, setStartUrl] = useState('');
  const [timezone, setTimezone] = useState('America/Lima');
  const [busy, setBusy] = useState(false);
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const parsed = lines.map(parseProxyLine);
  const invalid = parsed.filter((p) => !p).length;

  const submit = async (e) => {
    e.preventDefault();
    if (!lines.length) return alert('Pega al menos un proxy');
    if (invalid) return alert(`Hay ${invalid} línea(s) con formato inválido`);
    setBusy(true);
    await onCreate(parsed.map((p, i) => ({
      ...EMPTY_FORM, ...p,
      name: `${prefix.trim() || 'Navegador'} ${i + 1}`,
      device_type: deviceType, start_url: startUrl, timezone,
    })));
    setBusy(false);
  };

  return (
    <div className="fixed inset-0 bg-black/30 backdrop-blur-sm flex items-center justify-center z-50">
      <div className="bg-white border border-trust-border rounded-2xl w-full max-w-lg p-6 shadow-trust-lg max-h-[90vh] overflow-y-auto">
        <h3 className="text-lg font-bold text-trust-dark mb-1">Crear navegadores en lote</h3>
        <p className="text-trust-muted text-sm mb-5">Un navegador por cada proxy, cada uno con su propia huella.</p>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className={LABEL_CLASS}>Proxies (uno por línea)</label>
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={6} placeholder={'123.45.67.89:8080:user:pass\nsocks5://user:pass@98.76.54.32:1080'} className={INPUT_CLASS + ' font-mono resize-none'} />
            <p className="text-[11px] text-trust-muted mt-1">
              {lines.length} proxy(s){invalid ? ` · ${invalid} inválido(s)` : ''}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={LABEL_CLASS}>Nombre base</label>
              <input type="text" value={prefix} onChange={(e) => setPrefix(e.target.value)} className={INPUT_CLASS} />
            </div>
            <div>
              <label className={LABEL_CLASS}>Dispositivo</label>
              <select value={deviceType} onChange={(e) => setDeviceType(e.target.value)} className={INPUT_CLASS}>
                {deviceOptions.map((d) => (<option key={d.id} value={d.id}>{d.label}</option>))}
              </select>
            </div>
          </div>
          <div>
            <label className={LABEL_CLASS}>Página de inicio (vacío = Google)</label>
            <input type="text" value={startUrl} onChange={(e) => setStartUrl(e.target.value)} placeholder="instagram.com, facebook.com, ..." className={INPUT_CLASS} />
          </div>
          <div>
            <label className={LABEL_CLASS}>Zona horaria</label>
            <select value={timezone} onChange={(e) => setTimezone(e.target.value)} className={INPUT_CLASS}>
              {TIMEZONES.map((tz) => (<option key={tz} value={tz}>{tz}</option>))}
            </select>
          </div>
          <div className="flex gap-3 pt-2">
            <button type="submit" disabled={busy} className="flex-1 px-4 py-2.5 bg-trust-accent text-white rounded-lg text-sm font-medium hover:bg-trust-accent-hover transition-colors disabled:opacity-50">
              {busy ? 'Creando...' : `Crear ${lines.length || ''} navegador(es)`}
            </button>
            <button type="button" onClick={onCancel} className="px-4 py-2.5 bg-gray-100 text-trust-muted rounded-lg text-sm hover:text-trust-dark transition-colors">
              Cancelar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function BrowserList({ onUpgrade }) {
  const [browsers, setBrowsers] = useState([]);
  const [runningIds, setRunningIds] = useState([]);
  const [loading, setLoading] = useState({});
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [cftProgress, setCftProgress] = useState(null);
  const [deviceOptions, setDeviceOptions] = useState([]);
  const [showBulk, setShowBulk] = useState(false);

  const handleBulkCreate = async (items) => {
    let created = 0;
    for (const item of items) {
      const res = await window.api.createBrowserProfile(item);
      if (res?.error === 'PROFILE_LIMIT') {
        alert(`Se crearon ${created}. Llegaste al límite del plan gratis (${res.limit} entre cuentas y navegadores). Activa Pro para tener ilimitados.`);
        onUpgrade?.();
        break;
      }
      if (res?.error) { alert('Error: ' + res.error); break; }
      created++;
    }
    setShowBulk(false);
    load();
  };

  const load = async () => {
    const data = await window.api.listBrowsers();
    setBrowsers(Array.isArray(data) ? data : []);
    setRunningIds(await window.api.getBrowserStatus());
  };

  useEffect(() => {
    load();
    window.api.getDeviceOptions?.().then((opts) => setDeviceOptions(Array.isArray(opts) ? opts : [])).catch(() => {});
    const interval = setInterval(async () => {
      setRunningIds(await window.api.getBrowserStatus());
    }, 3000);
    window.api.onCftProgress?.((data) => setCftProgress(data.pct >= 100 ? null : data.pct));
    return () => clearInterval(interval);
  }, []);

  const setBusy = (id, v) => setLoading((prev) => ({ ...prev, [id]: v }));

  const handleLaunch = async (id) => {
    setBusy(id, true);
    const res = await window.api.launchBrowserProfile(id);
    if (res?.success) setRunningIds((prev) => [...prev, id]);
    else alert('Error: ' + (res?.error || 'No se pudo abrir el navegador'));
    setBusy(id, false);
  };

  const handleClose = async (id) => {
    setBusy(id, true);
    await window.api.closeBrowser(id);
    setRunningIds((prev) => prev.filter((x) => x !== id));
    setBusy(id, false);
  };

  const handleDelete = async (b) => {
    if (!confirm(`¿Eliminar "${b.name}"? Se borran sus cookies y sesiones guardadas.`)) return;
    await window.api.deleteBrowserProfile(b.id);
    load();
  };

  const handleSave = async (form) => {
    const res = editing
      ? await window.api.updateBrowserProfile(editing.id, form)
      : await window.api.createBrowserProfile(form);
    if (res?.error === 'PROFILE_LIMIT') {
      alert(`Llegaste al límite del plan gratis (${res.limit} entre cuentas y navegadores). Activa Pro para tener ilimitados.`);
      onUpgrade?.();
      return;
    }
    if (res?.error) return alert('Error: ' + res.error);
    setShowForm(false);
    setEditing(null);
    load();
  };

  const proxyLabel = (b) => (b.proxy_host ? `${b.proxy_host}:${b.proxy_port}` : 'Sin proxy');
  const deviceLabel = (b) => {
    const opt = deviceOptions.find((d) => d.id === (b.device_type || 'windows'));
    const label = opt ? opt.label : 'PC Windows';
    return b.device_model ? `${label} · ${b.device_model}` : `${label} · automático`;
  };
  const startLabel = (b) => (b.start_url ? b.start_url.replace(/^https?:\/\//, '') : 'google.com');

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-2xl font-bold text-trust-dark">Navegadores</h2>
          <p className="text-trust-muted text-sm mt-1">
            Multinavegador antidetect sin cuenta: cada uno con su huella, cookies y proxy.
          </p>
          {cftProgress !== null && (
            <p className="text-xs text-trust-accent mt-1">Preparando navegador... {cftProgress}%</p>
          )}
        </div>
        <div className="flex gap-2">
        <button
          onClick={() => setShowBulk(true)}
          className="px-4 py-2 bg-white text-trust-dark border border-trust-border rounded-lg text-sm font-medium hover:border-trust-accent/40 transition-colors shadow-trust"
        >
          Crear en lote
        </button>
        <button
          onClick={() => { setEditing(null); setShowForm(true); }}
          className="px-4 py-2 bg-trust-accent text-white rounded-lg text-sm font-medium hover:bg-trust-accent-hover transition-colors shadow-trust"
        >
          + Nuevo navegador
        </button>
        </div>
      </div>

      {showBulk && (
        <BulkForm deviceOptions={deviceOptions} onCreate={handleBulkCreate} onCancel={() => setShowBulk(false)} />
      )}

      {showForm && (
        <BrowserForm
          initial={editing}
          deviceOptions={deviceOptions}
          onSave={handleSave}
          onCancel={() => { setShowForm(false); setEditing(null); }}
        />
      )}

      {browsers.length === 0 && !showForm && (
        <div className="text-center py-20 bg-white rounded-2xl border border-trust-border shadow-trust">
          <div className="w-16 h-16 mx-auto text-trust-accent/30 mb-4 flex items-center justify-center [&>svg]:w-16 [&>svg]:h-16">{GLOBE_ICON}</div>
          <p className="text-trust-dark text-lg font-medium">No hay navegadores creados</p>
          <p className="text-trust-muted text-sm mt-2">
            Crea un navegador para navegar con proxy y huella propios, sin cuenta puesta.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {browsers.map((b) => {
          const running = runningIds.includes(b.id);
          const busy = !!loading[b.id];
          return (
            <div key={b.id} className="bg-white border border-trust-border rounded-2xl p-4 shadow-trust">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-lg shrink-0">{DEVICE_ICONS[b.device_type] || '🖥️'}</span>
                  <p className="font-semibold text-trust-dark truncate">{b.name}</p>
                </div>
                <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full shrink-0 ${running ? 'bg-trust-green/10 text-trust-green' : 'bg-gray-100 text-trust-muted'}`}>
                  {running ? 'Abierto' : 'Cerrado'}
                </span>
              </div>
              <div className="mt-3 space-y-1 text-xs text-trust-muted">
                <p className="truncate">Dispositivo: <span className="text-trust-dark">{deviceLabel(b)}</span></p>
                <p className="truncate">Inicio: <span className="text-trust-dark">{startLabel(b)}</span></p>
                <p className="truncate">Proxy: <span className="text-trust-dark font-mono">{proxyLabel(b)}</span></p>
                <p className="truncate">Zona: <span className="text-trust-dark">{b.timezone}</span></p>
                {b.notes && <p className="truncate">{b.notes}</p>}
              </div>
              <div className="flex gap-2 mt-4">
                {running ? (
                  <button disabled={busy} onClick={() => handleClose(b.id)} className="flex-1 px-3 py-2 bg-white text-trust-red border border-trust-border rounded-lg text-xs font-medium hover:bg-red-50 disabled:opacity-50">
                    {busy ? '...' : 'Cerrar'}
                  </button>
                ) : (
                  <button disabled={busy} onClick={() => handleLaunch(b.id)} className="flex-1 px-3 py-2 bg-trust-green text-white rounded-lg text-xs font-medium hover:bg-trust-green/90 disabled:opacity-50">
                    {busy ? 'Abriendo...' : 'Abrir'}
                  </button>
                )}
                <button onClick={() => { setEditing(b); setShowForm(true); }} className="px-3 py-2 bg-white text-trust-muted border border-trust-border rounded-lg text-xs font-medium hover:text-trust-dark">
                  Editar
                </button>
                <button onClick={() => handleDelete(b)} className="px-3 py-2 bg-white text-trust-muted border border-trust-border rounded-lg text-xs font-medium hover:text-trust-red hover:bg-red-50">
                  Eliminar
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
