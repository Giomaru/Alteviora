// Núcleo de la clínica: esquema, datos de demo y API. No depende de Node ni de
// Cloudflare. Lo usan igual el servidor local (server.js) y la demo en vivo
// (worker/index.js); cada uno le pasa su base SQLite y su forma de transaccionar.
import { ensureCompleteTeam } from './team-seed.js';
import { isValidDni } from './public/validation.js';

const SCHEMA = `CREATE TABLE IF NOT EXISTS doctors(id INTEGER PRIMARY KEY,name TEXT NOT NULL,specialty TEXT NOT NULL,initials TEXT NOT NULL,bio TEXT NOT NULL,price INTEGER NOT NULL,active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS patients(id INTEGER PRIMARY KEY,name TEXT NOT NULL,email TEXT NOT NULL,phone TEXT NOT NULL,document TEXT NOT NULL UNIQUE);
CREATE TABLE IF NOT EXISTS appointments(id INTEGER PRIMARY KEY,reference TEXT UNIQUE NOT NULL,patient_id INTEGER NOT NULL REFERENCES patients(id),doctor_id INTEGER NOT NULL REFERENCES doctors(id),date TEXT NOT NULL,time TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'Confirmada',reason TEXT NOT NULL DEFAULT '',created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE UNIQUE INDEX IF NOT EXISTS slot_unique ON appointments(doctor_id,date,time) WHERE status != 'Cancelada';
CREATE TABLE IF NOT EXISTS availability(doctor_id INTEGER NOT NULL REFERENCES doctors(id),date TEXT NOT NULL,closed INTEGER NOT NULL DEFAULT 0,start TEXT NOT NULL DEFAULT '09:00',end TEXT NOT NULL DEFAULT '17:00',PRIMARY KEY(doctor_id,date));`;

const SALT = 'alteviora-demo-local';
export const DEMO_PASSWORD = 'Alteviora2026!';

export class HttpError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
const fail = (msg, status = 400) => { throw new HttpError(msg, status); };
const clean = (x, max = 120) => String(x || '').trim().slice(0, max);
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

/** Mensaje y código para cualquier error que escape de una ruta. */
export function errorResponse(e) {
  const unique = e.code === 'SQLITE_CONSTRAINT_UNIQUE' || /UNIQUE constraint failed/.test(String(e.message));
  return { status: e.status || 500, data: { error: unique ? 'El horario o registro ya existe.' : e.status ? e.message : 'No pudimos procesar la solicitud.' } };
}

/**
 * @param db           { exec(sql), prepare(sql) → { get(...p), all(...p), run(...p) → { lastInsertRowid } } }
 * @param transaction  ejecuta una función de forma atómica (BEGIN/COMMIT en Node, transactionSync en Cloudflare)
 * @param crypto       { randomBytes, scryptSync, timingSafeEqual } de node:crypto
 */
export function createClinic({ db, transaction, crypto, adminPassword = DEMO_PASSWORD, secureCookies = false }) {
  const { randomBytes, scryptSync, timingSafeEqual } = crypto;

  db.exec(SCHEMA);
  if (!db.prepare('SELECT count(*) n FROM doctors').get().n) {
    const ins = db.prepare('INSERT INTO doctors(name,specialty,initials,bio,price) VALUES(?,?,?,?,?)');
    [['Dra. Valeria Mendoza','Medicina general','VM','Atención integral y prevención para acompañarte en cada etapa de tu vida.',80],['Dr. Gabriel Ríos','Cardiología','GR','Evaluación y cuidado de la salud cardiovascular con un enfoque cercano.',140],['Dra. Lucía Salazar','Pediatría','LS','Cuidado atento para el crecimiento y bienestar de los más pequeños.',110],['Dra. Camila Torres','Ginecología','CT','Salud integral de la mujer, con escucha, respeto y confianza.',120],['Dr. Andrés Vega','Dermatología','AV','Diagnóstico y cuidado de la piel para todas las edades.',120],['Lic. Elena Paredes','Nutrición','EP','Hábitos sostenibles y orientación nutricional a tu medida.',90]].forEach((x) => ins.run(...x));
    [['Mariana Flores','mariana@example.test','999111222','00000001'],['Luis Herrera','luis@example.test','999333444','00000002'],['Sofía Castro','sofia@example.test','999555666','00000003']].forEach((x) => db.prepare('INSERT INTO patients(name,email,phone,document) VALUES(?,?,?,?)').run(...x));
    const d = new Date(); d.setUTCDate(d.getUTCDate() + 1); while ([0, 6].includes(d.getUTCDay())) d.setUTCDate(d.getUTCDate() + 1);
    [1, 2, 3].forEach((x, i) => db.prepare('INSERT INTO appointments(reference,patient_id,doctor_id,date,time,reason) VALUES(?,?,?,?,?,?)').run('ALT-DEMO0' + x, x, x, d.toISOString().slice(0, 10), ['09:00', '10:00', '11:00'][i], 'Consulta de demostración'));
  }
  ensureCompleteTeam(db, transaction);

  const sessions = new Map();
  const attempts = new Map();
  const password = scryptSync(adminPassword, SALT, 64);
  const cookieFlags = `HttpOnly;${secureCookies ? ' Secure;' : ''} SameSite=Strict; Path=/`;

  function validDate(date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || Number.isNaN(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) fail('Fecha no válida.');
    if (date < today() || date > new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10)) fail('Elige una fecha dentro de los próximos 90 días.');
  }

  function slots(id, date, exclude = 0) {
    validDate(date);
    const doc = db.prepare('SELECT * FROM doctors WHERE id=? AND active=1').get(id);
    if (!doc) return [];
    const a = db.prepare('SELECT * FROM availability WHERE doctor_id=? AND date=?').get(id, date);
    if (a?.closed || (!a && [0, 6].includes(new Date(date + 'T12:00:00Z').getUTCDay()))) return [];
    const used = db.prepare("SELECT time FROM appointments WHERE doctor_id=? AND date=? AND status!='Cancelada' AND id!=?").all(id, date, exclude).map((x) => x.time);
    const list = [];
    const [sh, sm] = (a?.start || '09:00').split(':').map(Number), [eh, em] = (a?.end || '17:00').split(':').map(Number);
    for (let t = sh * 60 + sm; t < eh * 60 + em; t += 30) {
      const time = String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
      if (!used.includes(time) && new Date(date + 'T' + time + ':00-05:00') > new Date()) list.push(time);
    }
    return list;
  }

  const allAppointments = () => db.prepare('SELECT a.*,p.name patient,p.email,p.phone,p.document,d.name doctor,d.specialty FROM appointments a JOIN patients p ON p.id=a.patient_id JOIN doctors d ON d.id=a.doctor_id ORDER BY a.date DESC,a.time').all();

  function patient(p) {
    const name = clean(p.name), email = clean(p.email).toLowerCase(), phone = clean(p.phone), document = clean(p.document);
    if (name.length < 3 || !/^\S+@\S+\.\S+$/.test(email) || !/^\d{9}$/.test(phone) || !isValidDni(p.document)) fail('Revisa nombre, correo, celular de 9 dígitos y DNI de 8 dígitos.');
    const found = db.prepare('SELECT * FROM patients WHERE document=?').get(document);
    if (found && (found.email !== email || found.name.toLowerCase() !== name.toLowerCase())) fail('El DNI ya está registrado con otros datos. Contacta con recepción.');
    if (found) return found.id;
    return Number(db.prepare('INSERT INTO patients(name,email,phone,document) VALUES(?,?,?,?)').run(name, email, phone, document).lastInsertRowid);
  }

  /**
   * Atiende una ruta de /api/. `req` = { method, path, searchParams, origin, host, cookie, ip, readJson }.
   * Devuelve { status, data, headers }.
   */
  async function handleApi(req) {
    const { method, path } = req;
    const ok = (data, status = 200, headers = {}) => ({ status, data, headers });

    if (method !== 'GET' && req.origin && ![`http://${req.host}`, `https://${req.host}`].includes(req.origin)) fail('Origen no permitido.', 403);
    const sid = (req.cookie || '').match(/alteviora=([a-f0-9]+)/)?.[1];
    const admin = sid && sessions.get(sid) > Date.now();
    if (path.startsWith('/api/admin/') && !admin) fail('Inicia sesión para continuar.', 401);

    if (path === '/api/login' && method === 'POST') {
      const key = req.ip;
      const a = attempts.get(key) || { n: 0, since: Date.now() };
      if (Date.now() - a.since > 600000) { a.n = 0; a.since = Date.now(); }
      a.n++;
      attempts.set(key, a);
      if (a.n > 15) fail('Demasiados intentos. Espera 10 minutos.', 429);
      const b = await req.readJson();
      if (b.email !== 'admin@alteviora.demo' || !timingSafeEqual(scryptSync(String(b.password || ''), SALT, 64), password)) fail('Correo o contraseña incorrectos.', 401);
      const token = randomBytes(32).toString('hex');
      sessions.set(token, Date.now() + 8 * 3600000);
      return ok({ ok: true }, 200, { 'Set-Cookie': `alteviora=${token}; ${cookieFlags}; Max-Age=28800` });
    }
    if (path === '/api/logout' && method === 'POST') {
      sessions.delete(sid);
      return ok({ ok: true }, 200, { 'Set-Cookie': `alteviora=; ${cookieFlags}; Max-Age=0` });
    }
    if (path === '/api/session') return ok({ admin: !!admin });
    if (path === '/api/doctors') return ok(db.prepare('SELECT * FROM doctors WHERE active=1').all());
    if (path === '/api/next-availability') {
      const from = today(), days = 14;
      const dates = Array.from({ length: days }, (_, i) => { const d = new Date(from + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + i); return d.toISOString().slice(0, 10); });
      return ok({
        from, to: dates.at(-1), days,
        doctors: db.prepare('SELECT id FROM doctors WHERE active=1').all().map((d) => {
          for (const date of dates) { const available = slots(d.id, date); if (available.length) return { doctor_id: d.id, date, time: available[0] }; }
          return { doctor_id: d.id, date: null, time: null };
        }),
      });
    }
    if (path === '/api/slots') return ok(slots(Number(req.searchParams.get('doctor')), req.searchParams.get('date')));
    if (path === '/api/appointments' && method === 'POST') {
      const b = await req.readJson();
      if (!b.consent) fail('Acepta el tratamiento de datos para reservar.');
      const ref = transaction(() => {
        if (!slots(Number(b.doctor_id), b.date).includes(b.time)) fail('Este horario ya no está disponible. Elige otro.', 409);
        const pid = patient(b);
        const ref = 'ALT-' + randomBytes(5).toString('hex').toUpperCase();
        db.prepare('INSERT INTO appointments(reference,patient_id,doctor_id,date,time,reason) VALUES(?,?,?,?,?,?)').run(ref, pid, Number(b.doctor_id), b.date, b.time, clean(b.reason, 500));
        return ref;
      });
      return ok({ reference: ref }, 201);
    }
    if (path === '/api/lookup' && method === 'POST') {
      const b = await req.readJson();
      const a = allAppointments().find((x) => x.reference === clean(b.reference).toUpperCase() && x.email === clean(b.email).toLowerCase());
      if (!a) fail('No encontramos una cita con esos datos.', 404);
      return ok(a);
    }
    if (path === '/api/manage' && method === 'POST') {
      const b = await req.readJson();
      const a = allAppointments().find((x) => x.reference === b.reference && x.email === clean(b.email).toLowerCase());
      if (!a) fail('Cita no encontrada.', 404);
      if (a.status !== 'Confirmada') fail('Esta cita ya no puede modificarse.');
      if (b.action === 'cancel') { db.prepare("UPDATE appointments SET status='Cancelada' WHERE id=?").run(a.id); return ok({ ok: true }); }
      if (!slots(a.doctor_id, b.date, a.id).includes(b.time)) fail('Horario no disponible.', 409);
      db.prepare('UPDATE appointments SET date=?,time=? WHERE id=?').run(b.date, b.time, a.id);
      return ok({ ok: true });
    }
    if (path === '/api/admin/data') return ok({ appointments: allAppointments(), patients: db.prepare('SELECT * FROM patients ORDER BY name').all(), doctors: db.prepare('SELECT * FROM doctors').all(), availability: db.prepare('SELECT * FROM availability WHERE date>=? ORDER BY date').all(today()) });
    if (path === '/api/admin/appointment' && method === 'POST') {
      const b = await req.readJson();
      const a = db.prepare('SELECT * FROM appointments WHERE id=?').get(Number(b.id));
      if (!a) fail('Cita no encontrada.', 404);
      if (!['Confirmada', 'Atendida', 'Cancelada'].includes(b.status)) fail('Estado no válido.');
      if (b.status !== 'Cancelada' && !slots(a.doctor_id, b.date, a.id).includes(b.time) && !(b.date === a.date && b.time === a.time && b.status === 'Atendida')) fail('Horario no disponible.', 409);
      db.prepare('UPDATE appointments SET date=?,time=?,status=? WHERE id=?').run(b.date, b.time, b.status, a.id);
      return ok({ ok: true });
    }
    if (path === '/api/admin/patient' && method === 'POST') {
      const b = await req.readJson();
      if (b.id) {
        if (!isValidDni(b.document)) fail('Ingresa un DNI de exactamente 8 dígitos.');
        const current = db.prepare('SELECT document FROM patients WHERE id=?').get(Number(b.id));
        if (!current) fail('Paciente no encontrado.', 404);
        if (current.document !== b.document) fail('El DNI de un paciente registrado no se puede modificar.');
        const name = clean(b.name), phone = clean(b.phone), email = clean(b.email).toLowerCase();
        if (name.length < 3 || !/^\d{9}$/.test(phone) || !/^\S+@\S+\.\S+$/.test(email)) fail('Revisa los datos del paciente.');
        db.prepare('UPDATE patients SET name=?,email=?,phone=? WHERE id=?').run(name, email, phone, Number(b.id));
      } else patient(b);
      return ok({ ok: true });
    }
    if (path === '/api/admin/doctor' && method === 'POST') {
      const b = await req.readJson();
      if (clean(b.name).length < 3 || !clean(b.specialty) || !Number.isFinite(Number(b.price)) || Number(b.price) < 0) fail('Revisa nombre, especialidad y tarifa.');
      if (b.id) db.prepare('UPDATE doctors SET name=?,specialty=?,bio=?,price=?,active=? WHERE id=?').run(clean(b.name), clean(b.specialty), clean(b.bio, 500), Number(b.price), b.active ? 1 : 0, Number(b.id));
      else db.prepare('INSERT INTO doctors(name,specialty,initials,bio,price) VALUES(?,?,?,?,?)').run(clean(b.name), clean(b.specialty), clean(b.name).split(' ').slice(-2).map((x) => x[0]).join(''), clean(b.bio, 500), Number(b.price));
      return ok({ ok: true });
    }
    if (path === '/api/admin/availability' && method === 'POST') {
      const b = await req.readJson();
      validDate(b.date);
      if (!db.prepare('SELECT id FROM doctors WHERE id=?').get(Number(b.doctor_id))) fail('Profesional no válido.');
      if (!/^([01]\d|2[0-3]):[03]0$/.test(b.start) || !/^([01]\d|2[0-3]):[03]0$/.test(b.end) || b.start >= b.end) fail('Usa un rango válido en intervalos de 30 minutos.');
      const count = db.prepare("SELECT count(*) n FROM appointments WHERE doctor_id=? AND date=? AND status='Confirmada' AND (?=1 OR time<? OR time>=?)").get(Number(b.doctor_id), b.date, b.closed ? 1 : 0, b.start, b.end).n;
      if (count) fail('Hay citas confirmadas en el horario que intentas cerrar. Reprográmalas primero.', 409);
      db.prepare('INSERT INTO availability(doctor_id,date,closed,start,end) VALUES(?,?,?,?,?) ON CONFLICT(doctor_id,date) DO UPDATE SET closed=excluded.closed,start=excluded.start,end=excluded.end').run(Number(b.doctor_id), b.date, b.closed ? 1 : 0, b.start, b.end);
      return ok({ ok: true });
    }
    return ok({ error: 'Ruta no encontrada.' }, 404);
  }

  return { handleApi };
}

/** Lee el cuerpo JSON con el mismo límite y mensajes que el servidor original. */
export function parseJson(text) {
  if (text.length > 20000) fail('Solicitud demasiado grande.', 413);
  try {
    return JSON.parse(text || '{}');
  } catch {
    fail('Datos no válidos.');
  }
}
