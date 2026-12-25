// browsers name themselves, and an extra header would make the free services refuse the question
export const soFetch = (url, o = {}) => {
  const h = { ...(o.headers || {}) };
  for (const k of Object.keys(h)) if (/^(user-agent|api-user-agent|referer)$/i.test(k)) delete h[k];
  return globalThis.fetch(url, { ...o, headers: h });
};
