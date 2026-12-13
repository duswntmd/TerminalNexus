// 유튜브 영상 제목에서 곡 제목·가수를 짐작 (관리자 문제 등록 보조, 틀리면 관리자가 고침)

/** 영상 제목에서 곡 제목·가수 짐작: "가수 - 제목 MV", "[MV] 가수 _ 제목", "가수 '제목' Official" */
export function guessSong(videoTitle = '', channel = '') {
  let t = videoTitle
    .replace(/\[[^\]]*\]|【[^】]*】/g, ' ')
    .replace(/\((?:[^)]*(?:official|mv|m\/v|video|audio|lyric|visuali[sz]er|teaser|performance)[^)]*)\)/gi, ' ')
    .replace(/\b(official\s+)?(music\s+video|m\/v|mv|audio|video|lyric video)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const cleanArtist = (a) => a.replace(/\s*-\s*Topic$/i, '').replace(/\b(official|vevo)\b/gi, '').trim();
  const quoted = t.match(/^(.*?)\s*['‘"“「『]([^'’"”」』]+)['’"”」』]/);
  if (quoted && quoted[2].trim()) return { title: quoted[2].trim(), artist: cleanArtist(quoted[1]) || cleanArtist(channel) };
  for (const sep of [' - ', ' – ', ' _ ', ' | ']) {
    const i = t.indexOf(sep);
    if (i > 0) return { artist: cleanArtist(t.slice(0, i)), title: t.slice(i + sep.length).trim() };
  }
  return { title: t, artist: cleanArtist(channel) };
}
