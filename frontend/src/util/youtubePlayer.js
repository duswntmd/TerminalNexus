// 유튜브 IFrame Player API를 한 번만 불러와 공유한다.
// 음원을 내려받지 않고 공식 영상을 사이트 안에서 재생하는 용도 (youtube-nocookie 주소 사용).

let apiPromise = null;

export function loadYouTubeApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prev === 'function') prev();
      resolve(window.YT);
    };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.async = true;
    s.onerror = () => { apiPromise = null; reject(new Error('유튜브 플레이어를 불러오지 못했습니다.')); };
    document.head.appendChild(s);
  });
  return apiPromise;
}

/**
 * el 자리에 플레이어를 만들고, 구간 재생 함수가 달린 객체를 돌려준다.
 * playClip(videoId, start, end, onEnd): start초부터 재생해 end초에 멈춘다.
 */
export async function createClipPlayer(el, { width = 480, height = 270 } = {}) {
  const YT = await loadYouTubeApi();
  let timer = null;
  let player = null;
  let currentId = null;

  await new Promise((resolve, reject) => {
    player = new YT.Player(el, {
      host: 'https://www.youtube-nocookie.com',
      width,
      height,
      playerVars: { controls: 0, disablekb: 1, rel: 0, playsinline: 1, iv_load_policy: 3, fs: 0 },
      events: {
        onReady: () => resolve(),
        onError: (e) => reject(new Error(`영상 오류 (${e.data})`)),
      },
    });
  });

  const stopTimer = () => { if (timer) { clearInterval(timer); timer = null; } };

  return {
    playClip(videoId, start, end, onEnd) {
      stopTimer();
      if (videoId !== currentId) {
        currentId = videoId;
        player.loadVideoById({ videoId, startSeconds: start, endSeconds: end });
      } else {
        player.seekTo(start, true);
        player.playVideo();
      }
      timer = setInterval(() => {
        const t = player.getCurrentTime?.() ?? 0;
        const state = player.getPlayerState?.();
        if (t >= end - 0.05 || state === YT.PlayerState.ENDED) {
          player.pauseVideo();
          stopTimer();
          onEnd?.();
        }
      }, 100);
    },
    pause() { stopTimer(); player.pauseVideo?.(); },
    setVolume(v) { player.setVolume?.(v); },
    destroy() { stopTimer(); try { player.destroy(); } catch { /* 이미 사라짐 */ } },
  };
}
