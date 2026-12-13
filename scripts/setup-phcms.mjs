// Creates the PH-CMS 854sw-blog channel and its hierarchy/policy once.
// PHCMS_API_BASE_URL=... PHCMS_ADMIN_TOKEN=<jwt> node scripts/setup-phcms.mjs
// (or PHCMS_API_BASE_URL=... PHCMS_ADMIN_EMAIL=... PHCMS_ADMIN_PASSWORD=... node scripts/setup-phcms.mjs)
// Existing channels are never overwritten. /admin now uses interactive CMS JWT login.

const CHANNEL = '854sw-blog';
const base = process.env.PHCMS_API_BASE_URL?.replace(/\/$/, '');
const providedToken = process.env.PHCMS_ADMIN_TOKEN?.replace(/^Bearer\s+/i, '').trim();
const email = process.env.PHCMS_ADMIN_EMAIL;
const password = process.env.PHCMS_ADMIN_PASSWORD;
if (!base || (!providedToken && (!email || !password))) {
  console.error('PHCMS_API_BASE_URL and either PHCMS_ADMIN_TOKEN or (PHCMS_ADMIN_EMAIL, PHCMS_ADMIN_PASSWORD) are required');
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

const token = providedToken || expect(await call('/auth/admin/login', { method: 'POST', body: { email, password } }), 200).accessToken;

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
