/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require('node:test');
const assert = require('node:assert/strict');

function stub(name, exports) {
  const id = require.resolve(name);
  require.cache[id] = { id, filename: id, loaded: true, exports };
}
let client;
stub('../src/lib/supabase/server', { createSupabaseServerClient: async () => client });
class Redirect extends Error {}
stub('next/navigation', { redirect(path) { throw new Redirect(path); } });

const member = { id: 'member', is_anonymous: false };
const roles = [
  ['visitor', null, false, 'login'],
  ['guest', { id: 'guest', is_anonymous: true }, false, 'login'],
  ['unknown identity', { id: 'unknown' }, false, 'login'],
  ['member', member, false, '/'],
  ['admin lookup error', member, true, '/'],
  ['admin', member, true, 'studio']
];
for (const route of ['tier', 'correlation', 'images']) {
  const page = require('../src/app/admin/creator/' + route + '/page').default;
  const destination = '/admin/creator?view=' + (route === 'correlation' ? 'correlation' : 'tier');
  for (const [role, user, admin, target] of roles) {
    test('legacy creator ' + route + ' authorizes before redirecting: ' + role, async () => {
      const calls = [];
      client = {
        auth: { getUser: async () => { calls.push('auth'); return { data: { user }, error: null }; } },
        from(table) {
          calls.push(table);
          return {
            select(cols) { assert.equal(cols, 'id'); return this; },
            eq(key, value) { assert.equal(key, 'user_id'); assert.equal(value, member.id); return this; },
            async maybeSingle() {
              return { data: admin ? { id: 'admin' } : null, error: role === 'admin lookup error' ? {} : null };
            }
          };
        }
      };
      await assert.rejects(page(), error => {
        assert.ok(error instanceof Redirect);
        if (target === 'login') assert.match(error.message, /^\/login\?message=.+/);
        else assert.equal(error.message, target === 'studio' ? destination : target);
        return true;
      });
      assert.deepEqual(calls, target === 'login' ? ['auth'] : ['auth', 'admin_users']);
    });
  }
}
