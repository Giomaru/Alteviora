// Alteviora en Cloudflare Workers.
//
// public/ se sirve como estático desde el CDN. La API pasa a un Durable Object:
// una sola instancia con su propia base SQLite, que ejecuta el mismo núcleo
// (core.js) que el servidor local. Las sesiones viven en su memoria.
import { DurableObject } from 'cloudflare:workers';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { createClinic, errorResponse, parseJson } from '../core.js';

/** Adapta el SQL del Durable Object a la forma de node:sqlite que usa core.js. */
function sqliteDe(sql) {
  return {
    exec: (query) => sql.exec(query),
    prepare: (query) => ({
      get: (...params) => sql.exec(query, ...params).toArray()[0],
      all: (...params) => sql.exec(query, ...params).toArray(),
      run: (...params) => {
        sql.exec(query, ...params);
        return { lastInsertRowid: sql.exec('SELECT last_insert_rowid() AS id').one().id };
      },
    }),
  };
}

export class Clinica extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.clinic = createClinic({
      db: sqliteDe(ctx.storage.sql),
      transaction: (fn) => ctx.storage.transactionSync(fn),
      crypto: { randomBytes, scryptSync, timingSafeEqual },
      adminPassword: env.ADMIN_PASSWORD || undefined,
      secureCookies: true,
    });
  }

  async fetch(request) {
    const url = new URL(request.url);
    let respuesta;
    try {
      respuesta = await this.clinic.handleApi({
        method: request.method,
        path: url.pathname,
        searchParams: url.searchParams,
        origin: request.headers.get('Origin'),
        host: request.headers.get('Host'),
        cookie: request.headers.get('Cookie'),
        ip: request.headers.get('CF-Connecting-IP') || 'local',
        readJson: async () => parseJson(await request.text()),
      });
    } catch (e) {
      respuesta = errorResponse(e);
    }
    return new Response(JSON.stringify(respuesta.data), {
      status: respuesta.status,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'same-origin',
        ...respuesta.headers,
      },
    });
  }
}

export default {
  // Solo /api/* llega aquí (run_worker_first en wrangler.jsonc); lo demás son archivos estáticos.
  fetch(request, env) {
    return env.CLINICA.get(env.CLINICA.idFromName('principal')).fetch(request);
  },
};
