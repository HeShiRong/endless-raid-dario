import { heroName, skillName } from '../public/names.js';
import { rollHero, GRACE_MS } from './battle.js';
import { sharedWorld, publicFrame } from './world.js';

const reply = (body, status = 200) =>
  Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    },
  });
const failure = (code, status) => reply({ error: code }, status);
const hex = (bytes) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
async function ownerFor(identity) {
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('raid-v1:' + identity)));
}

async function validatedProfile(req, required) {
  if (Number(req.headers.get('content-length')) > 512) return null;
  let body = {};
  if (req.body) {
    const reader = req.body.getReader();
    let data = '',
      bytes = 0;
    const decoder = new TextDecoder();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.length;
      if (bytes > 512) {
        await reader.cancel();
        return null;
      }
      data += decoder.decode(value, { stream: true });
    }
    try {
      body = JSON.parse(data + decoder.decode());
    } catch {
      return null;
    }
  }
  if (
    !body ||
    typeof body !== 'object' ||
    Array.isArray(body) ||
    Object.keys(body).some((k) => !['name', 'skillName'].includes(k))
  )
    return null;
  if (required && !Object.keys(body).length) return null;
  if (Object.hasOwn(body, 'name') && !(body.name = heroName(body.name))) return null;
  if (Object.hasOwn(body, 'skillName') && (body.skillName = skillName(body.skillName)) === null) return null;
  return body;
}

const countParam = (p, key) => (/^\d{1,14}$/.test(p.get(key)) ? Number(p.get(key)) : 0);

export async function api(req, db, now = Date.now()) {
  const { pathname, searchParams } = new URL(req.url);
  const route = pathname.slice(5);
  if (route === 'world' && req.method === 'GET') {
    const state = await sharedWorld(db, now);
    if (!state) return reply({ waiting: true }, 202);
    return reply(
      publicFrame(state, now, countParam(searchParams, 'roster'), countParam(searchParams, 'since')),
    );
  }
  if (!['session', 'join', 'rename', 'logout', 'leave'].includes(route)) return failure('route', 404);
  if (
    req.method !== 'POST' ||
    req.headers.get('x-raid') !== '1' ||
    ['cross-site', 'same-site'].includes(req.headers.get('sec-fetch-site'))
  )
    return failure('origin', 403);
  const tab = searchParams.get('tab');
  if (!/^[0-9a-f]{32}$/.test(tab || '')) return failure('tab', 400);
  // This is the server-injected Sites identity. There are no client-provided
  // account IDs, guest credentials, email records, or locally issued tokens.
  const identity = req.headers.get('oai-authenticated-user-id');
  if (!identity) return route === 'session' ? reply({ signedIn: false, me: null }) : failure('login', 401);
  const owner = await ownerFor(identity);
  const statement = (sql, ...values) => db.prepare(sql).bind(...values);
  if (route === 'leave' || route === 'logout') {
    const remove = 'DELETE FROM links WHERE player=(SELECT id FROM fighters WHERE owner=?)';
    if (route === 'leave') await statement(remove + ' AND tab=?', owner, tab).run();
    else
      await db.batch([
        statement('UPDATE fighters SET playing=0 WHERE owner=?', owner),
        statement(remove, owner),
      ]);
    return reply({ signedIn: true, me: null });
  }
  const steps = [];
  if (route === 'join' || route === 'rename') {
    const body = await validatedProfile(req, route === 'rename');
    if (!body) return failure('profile', 400);
    const name = body.name ?? null,
      skill = body.skillName ?? null;
    if (route === 'join') {
      const h = rollHero();
      steps.push(
        statement(
          `INSERT INTO fighters (owner,name,skillName,sprite,palette,protectedUntil,edited)
        VALUES (?,?,?,?,?,?,?) ON CONFLICT(owner) DO UPDATE SET
          name=COALESCE(?,fighters.name),skillName=COALESCE(?,fighters.skillName),playing=1,edited=?
        WHERE fighters.edited<=?`,
          owner,
          name ?? h.name,
          skill ?? '',
          h.sprite,
          h.palette,
          now + GRACE_MS,
          now,
          name,
          skill,
          now,
          now - 1000,
        ),
      );
    } else {
      steps.push(
        statement(
          `UPDATE fighters SET name=COALESCE(?,name),skillName=COALESCE(?,skillName),edited=?
        WHERE owner=? AND playing=1 AND edited<=?`,
          name,
          skill,
          now,
          owner,
          now - 1000,
        ),
      );
    }
  }
  // One account is counted once. Closing one tab never removes a different tab.
  steps.push(
    statement(
      `INSERT INTO links(player,tab,expires)
    SELECT id,?,? FROM fighters f WHERE owner=? AND playing=1 AND
      ((SELECT count(*) FROM links WHERE player=f.id AND expires>?)<12 OR
       EXISTS (SELECT 1 FROM links WHERE player=f.id AND tab=?))
    ON CONFLICT(player,tab) DO UPDATE SET expires=excluded.expires WHERE links.expires<?`,
      tab,
      now + 30000,
      owner,
      now,
      tab,
      now + 26000,
    ),
  );
  steps.push(statement('SELECT id,playing FROM fighters WHERE owner=?', owner));
  const results = await db.batch(steps);
  const h = results.at(-1).results[0];
  if (route === 'rename' && !h?.playing) return failure('absent', 409);
  if (route !== 'session' && !results[0].meta.changes) return failure('cooldown', 429);
  if (route !== 'session') await sharedWorld(db, now, true);
  return reply({ signedIn: true, me: h?.playing ? 'p' + h.id : null });
}
