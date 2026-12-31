import { fetchOptional, fetchWithAccessRaw } from '../../util/fetchUtil';

/** 비로그인 허용 API (로그인했으면 오답노트에 남도록 토큰을 붙인다) */
export const publicFetch = fetchOptional;

const readError = async (res) => (await res.json().catch(() => ({}))).message || `HTTP ${res.status}`;

/** 로그인 필요 API. 실패하면 서버 메시지를 담은 Error */
export const authJson = async (url, options) => {
  const res = await fetchWithAccessRaw(url, options);
  if (!res.ok) throw new Error(await readError(res));
  return res.status === 204 ? null : res.json();
};

export const postJson = (url, body) => authJson(url, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body ?? {}),
});

export const checkAnswer = async (questionId, choice) => {
  const res = await publicFetch('/api/cert/check', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ questionId, choice }),
  });
  if (!res.ok) throw new Error(await readError(res));
  return res.json();
};

export const formatTime = (sec) => {
  const s = Math.max(0, sec);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};
