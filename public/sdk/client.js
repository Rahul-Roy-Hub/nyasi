// Headless consent client. MIT licence, see LICENSE in this folder.
// No DOM and no dependencies, so it works in browsers, React Native and Node. The web notice in
// nyasi.js is built on top of it.
//
//   const consent = createClient({ baseUrl, key, storage: AsyncStorage });
//   await consent.load();
//   if (consent.needsDecision()) showYourScreen(consent.notice);
//   await consent.decide({ marketing: true }, { language: 'hi' });
//   consent.has('marketing');

// No status means the network failed. Anything else in the 400s will not succeed on a retry.
const retryable = (err) => !err.status || err.status >= 500 || err.status === 429;

const uuid = () => {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  // React Native without a crypto polyfill. This id only separates devices; it is not a secret key.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    return (c === 'x' ? r : (r & 3) | 8).toString(16);
  });
};

export function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); } };
}

export function createClient({ baseUrl, key, storage = memoryStorage(), fetch: send = (...a) => globalThis.fetch(...a) }) {
  const slot = `nyasi:${key}`;
  const listeners = new Set();
  let notice = null;
  let state = { person: null, sig: null, decisions: {}, queue: [], receipt: null };
  let sending = null;
  let asOf = 0;
  let answers = 0;

  const save = async () => { try { await storage.setItem(slot, JSON.stringify(state)); } catch { /* private mode: keep going in memory */ } };
  const changed = () => listeners.forEach((fn) => fn(api.decisions()));
  const asked = () => (notice?.purposes || []).filter((p) => p.basis === 'consent');

  async function call(path, body) {
    const res = await send(`${baseUrl}${path}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key, ...body }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || `The consent service answered ${res.status}.`), { status: res.status });
    return data;
  }
  const who = () => ({ person: state.person, ...(state.sig ? { sig: state.sig } : {}) });

  // A withdrawal that could not be sent is tried again until it gets through.
  const flush = () => (sending ??= (async () => {
    while (state.queue.length) {
      const [first] = state.queue;
      try { await call('/v1/consent', first); } catch (err) { if (retryable(err)) return; }
      state.queue = state.queue.filter((q) => q !== first);
      await save();
    }
  })().finally(() => { sending = null; }));

  // Takes over what the server has on record, because a signed-in person may have changed their
  // mind on another device. A withdrawal still waiting to be sent counts over it.
  async function refresh() {
    await flush();
    const before = answers;
    const { decisions } = await call('/v1/state', who());
    // An answer given here in the meantime is newer than this.
    if (answers !== before) return;
    for (const q of state.queue.filter((x) => x.person === state.person)) {
      for (const k of Object.keys(q.decisions)) if (decisions[k]) decisions[k] = { ...decisions[k], granted: false };
    }
    state.decisions = decisions;
    asOf = Date.now();
    await save();
  }

  const api = {
    get notice() { return notice; },
    get person() { return state.person; },
    get receipt() { return state.receipt; },

    async load({ person, sig } = {}) {
      try { state = { ...state, ...JSON.parse(await storage.getItem(slot)) }; } catch { /* first visit or unreadable */ }
      const switching = person && person !== state.person;
      // Someone else's choices never count for this person, even when the server cannot be reached.
      if (switching) state.decisions = {};
      if (person) { state.person = person; state.sig = sig || null; }
      if (!state.person) state.person = `anon_${uuid()}`;
      const res = await send(`${baseUrl}/v1/notice?key=${encodeURIComponent(key)}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'The notice could not be loaded.');
      notice = data;
      await save();
      if (switching) await refresh();
      // When the server cannot be asked, the last answer known on this device stands.
      else if (state.sig) await refresh().catch(() => {});
      else await flush();
      return api;
    },

    /** True when something has not been asked yet, or has changed since it was. */
    needsDecision: () => asked().some((p) => state.decisions[p.key]?.hash !== p.hash),

    /** Consent counts only for the purpose as it was described when the person agreed. */
    has(purpose) {
      const p = asked().find((x) => x.key === purpose);
      const d = state.decisions[purpose];
      return Boolean(p && d?.granted && d.hash === p.hash);
    },
    decisions: () => Object.fromEntries(asked().map((p) => [p.key, api.has(p.key)])),

    /** Saves choices. Withdrawing takes effect at once; agreeing only once it has been recorded. */
    async decide(choices, { language = 'en', method = 'notice' } = {}) {
      const known = new Map(asked().map((p) => [p.key, p]));
      const picked = Object.fromEntries(Object.entries(choices).filter(([k]) => known.has(k)).map(([k, v]) => [k, v === true]));
      const off = Object.fromEntries(Object.entries(picked).filter(([, v]) => !v));
      answers++;
      for (const k of Object.keys(off)) {
        if (state.decisions[k]?.granted) state.decisions[k] = { granted: false, hash: known.get(k).hash };
      }
      await save();
      const body = { ...who(), version: notice.version, language, method, decisions: picked };
      // Older answers go first, so the log shows them in the order they were given.
      await flush();
      try {
        state.receipt = (await call('/v1/consent', body)).receipt;
      } catch (err) {
        if (Object.keys(off).length && retryable(err)) state.queue.push({ ...body, decisions: off });
        await save();
        changed();
        throw err;
      }
      answers++;
      for (const [k, v] of Object.entries(picked)) state.decisions[k] = { granted: v, hash: known.get(k).hash };
      // This answer replaces any older one that is still waiting.
      state.queue = state.queue.map((q) => (q.person === body.person ? { ...q, decisions: Object.fromEntries(Object.entries(q.decisions).filter(([k]) => !Object.hasOwn(picked, k))) } : q))
        .filter((q) => Object.keys(q.decisions).length);
      await save();
      changed();
      return state.receipt;
    },

    withdrawAll: (options) => api.decide(Object.fromEntries(asked().map((p) => [p.key, false])), { method: 'preferences', ...options }),

    /** After sign-in. `sig` comes from your server, so nobody can answer for someone else. */
    async identify(user, sig) {
      if (state.person === user) {
        if (state.sig === sig && Date.now() - asOf < 60_000) return api;
        const before = state.sig;
        state.sig = sig;
        try { await refresh(); } catch (err) { if (!retryable(err)) { state.sig = before; throw err; } }
      } else {
        const { decisions } = await call('/v1/identify', { anon: state.person, user, sig });
        state = { ...state, person: user, sig, decisions };
        asOf = Date.now();
      }
      await save();
      changed();
      return api;
    },

    /** After sign-out: start again as a new visitor on this device. */
    async reset() {
      state = { person: `anon_${uuid()}`, sig: null, decisions: {}, queue: state.queue, receipt: null };
      await save();
      changed();
    },

    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
  return api;
}
