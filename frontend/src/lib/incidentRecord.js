// 장애 대응 실전 모드 기록: 상황별로 푼 횟수, 가장 빠른 시간, 가장 적은 힌트, 마지막으로 푼 날.
// 이 브라우저(tn.incident)에 쓰고, 로그인했으면 다른 학습 기록과 함께 계정에 올린다.
import { notifyLearnChange } from './learnSync.js';

export const INCIDENT_KEY = 'tn.incident';

export const readIncidentRecords = () => {
  try { const v = JSON.parse(localStorage.getItem(INCIDENT_KEY)); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; }
};

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** 셸이 장애를 풀었다고 알릴 때. 새 최고 기록이면 true */
export const recordIncident = ({ name, ms, hints }) => {
  if (!/^[a-z]{2,12}$/.test(name) || !(ms >= 0)) return false;
  const all = readIncidentRecords(); const o = all[name] || {};
  const best = o.ms == null || ms < o.ms;
  all[name] = { n: (o.n || 0) + 1, ms: best ? Math.round(ms) : o.ms, hints: Math.min(o.hints ?? hints, hints), at: today() };
  try { localStorage.setItem(INCIDENT_KEY, JSON.stringify(all)); } catch { return false; }
  notifyLearnChange();
  return best && o.ms != null;
};
