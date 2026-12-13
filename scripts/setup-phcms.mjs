// Creates the PH-CMS '854sw-blog' channel (topic → post hierarchy, public read of published content)
// and optionally issues the server-only service key used by /admin.
//
//   PHCMS_API_BASE_URL=http://localhost:8000/api/v2 PHCMS_ADMIN_EMAIL=... PHCMS_ADMIN_PASSWORD=... \
//     [PHCMS_AGENT_EMAIL=blog-agent@example.com] node scripts/setup-phcms.mjs [--issue-key] [--key-days 365] [--adopt-to <agent uid>]
//
// The admin account must be a PH-CMS system administrator. An existing channel is never modified.
// PH-CMS issues service keys only to non-admin 'agent' accounts, so --issue-key creates a new agent
// (PHCMS_AGENT_EMAIL), joins it to the channel as a manager and issues its key. The key is printed once
// to stdout; store it only in the server env (PHCMS_SERVICE_KEY).
//
// PH-CMS lists draft/private content only to its author/owner, so /admin sees every item only when the
// agent owns it. --issue-key transfers ownership of all existing channel content to the new agent;
// --adopt-to <agent uid> does the same for an existing agent (e.g. after writing in the PH-CMS admin UI).

const CHANNEL = '854sw-blog';
const base = process.env.PHCMS_API_BASE_URL?.replace(/\/$/, '');
const email = process.env.PHCMS_ADMIN_EMAIL;
const password = process.env.PHCMS_ADMIN_PASSWORD;
const args = process.argv.slice(2);
const issueKey = args.includes('--issue-key');
const agentEmail = process.env.PHCMS_AGENT_EMAIL ?? 'blog-agent@854sw.kr';
const keyDays = Number(args[args.indexOf('--key-days') + 1]) || 365;
const adoptTo = args.includes('--adopt-to') ? args[args.indexOf('--adopt-to') + 1] : undefined;
if (args.includes('--adopt-to') && !adoptTo?.startsWith('usr_')) {
  console.error('--adopt-to needs the agent user UID (usr_...)');
  process.exit(1);
}
if (!base || !email || !password) {
  console.error('PHCMS_API_BASE_URL, PHCMS_ADMIN_EMAIL, PHCMS_ADMIN_PASSWORD are required');
  process.exit(1);
}

async function call(path, { method = 'GET', token, body } = {}) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  return { status: response.status, data };
}
function expect(result, ...ok) {
  if (!ok.includes(result.status)) throw new Error(`HTTP ${result.status}: ${result.data?.message ?? 'unexpected response'}`);
  return result.data;
}

const login = expect(await call('/auth/admin/login', { method: 'POST', body: { email, password } }), 200);
const token = login.accessToken;

const existing = await call(`/channels/s/${CHANNEL}`);
if (existing.status === 200) {
  console.error(`Channel '${CHANNEL}' already exists (${existing.data.uid}); left unchanged.`);
  const current = await call(`/channels/${CHANNEL}/policy`, { token });
  if (current.status !== 200 || !current.data?.policy?.readBoundaryTypes?.includes('topic')) {
    console.error(`Warning: the channel policy has no readBoundaryTypes ["topic"]; posts under a non-public topic stay readable through the PH-CMS API.`);
  }
} else {
  expect(existing, 404);
  const set = expect(await call('/hierarchy', { method: 'POST', token, body: { name: `${CHANNEL} hierarchy` } }), 200, 201);
  for (const item of [{ parent_type: null, child_type: 'topic', is_root: true }, { parent_type: 'topic', child_type: 'post' }]) {
    expect(await call(`/hierarchy/${set.uid}/items`, { method: 'POST', token, body: item }), 200, 201);
  }
  const owner = ['channel:owner', 'channel:manager'];
  const policy = expect(await call('/policies', { method: 'POST', token, body: { name: `${CHANNEL} policy`, policy: { channel: {
    create: [{ targetTypes: ['topic', 'post'], allowedSubjects: owner }],
    read: [{ targetTypes: ['*'], targetStatus: ['published'], allowedSubjects: ['public'] }, { targetTypes: ['*'], allowedSubjects: owner }],
    update: [{ targetTypes: ['*'], allowedSubjects: owner }],
    delete: [{ targetTypes: ['*'], allowedSubjects: owner }],
  // A post is readable only while its topic is readable: a private/draft topic hides its posts.
  }, readBoundaryTypes: ['topic'] } } }), 200, 201);
  const channel = expect(await call('/channels', { method: 'POST', token, body: {
    name: '854sw blog', slug: CHANNEL, hierarchySetUid: set.uid, permissionPolicySetUid: policy.uid,
  } }), 201);
  console.error(`Created channel '${CHANNEL}' (${channel.uid}).`);
}

// Transfer ownership of every channel item (any status; the admin sees all) to the agent.
async function adopt(agentUid) {
  let moved = 0;
  for (let page = 1; ; page++) {
    const params = new URLSearchParams({ limit: '100', page: String(page), orderBy: 'created_at', orderDir: 'asc' });
    const list = expect(await call(`/channels/${CHANNEL}/contents?${params}`, { token }), 200);
    for (const item of list.content) {
      if (item.owner?.uid === agentUid) continue;
      expect(await call(`/channels/${CHANNEL}/contents/${item.uid}/owner`, { method: 'PATCH', token, body: { ownerUid: agentUid } }), 200);
      moved++;
    }
    if (page >= list.totalPages) break;
  }
  console.error(`Ownership: ${moved} item(s) moved to ${agentUid}.`);
}

if (adoptTo) await adopt(adoptTo);

if (issueKey) {
  const agentPassword = crypto.randomUUID();
  const agent = expect(await call('/users', { method: 'POST', token, body: {
    email: agentEmail, display_name: '854sw blog admin', password: agentPassword, role: ['user', 'agent'],
  } }), 200, 201);
  const agentLogin = expect(await call('/auth/login', { method: 'POST', body: { email: agentEmail, password: agentPassword } }), 200);
  expect(await call(`/channels/${CHANNEL}/join`, { method: 'POST', token: agentLogin.accessToken, body: {} }), 200, 201, 204);
  expect(await call(`/channels/${CHANNEL}/members/${agent.uid}/manager`, { method: 'PUT', token }), 200);
  await adopt(agent.uid);
  const expiresAt = new Date(Date.now() + keyDays * 86_400_000).toISOString();
  const key = expect(await call(`/users/${agent.uid}/service-keys`, { method: 'POST', token, body: { name: `${CHANNEL} admin`, expiresAt } }), 201);
  console.error(`Agent ${agent.uid}. Issued service key ${key.uid} (expires ${expiresAt}). Set it as PHCMS_SERVICE_KEY:`);
  console.log(key.key);
}
