/** 차트 라이브러리는 시각이 겹치거나 거꾸로면 오류로 멈춘다. 같은 시각의 봉은 하나로 합친다 */
export const ascending = (candles) => {
  const out = [];
  for (const c of [...candles].sort((a, b) => a.time - b.time)) {
    const p = out[out.length - 1];
    if (p?.time === c.time) out[out.length - 1] = { ...p, high: Math.max(p.high, c.high), low: Math.min(p.low, c.low), close: c.close, volume: p.volume + c.volume };
    else out.push(c);
  }
  return out;
};
