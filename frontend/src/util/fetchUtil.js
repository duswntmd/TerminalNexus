// AccessToken 만료시 Refreshing
// 서버는 리프레시 토큰을 쓸 때마다 새 것으로 바꾸고 옛것을 지운다. 같은 토큰으로 두 번 갱신하면
// 두 번째는 실패해 로그아웃되므로, 한 탭 안에서는 진행 중인 갱신을 함께 기다리고 여러 탭 사이는 잠금으로 차례를 지킨다.
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } } };
export const AUTH_LOST = 'tn-auth-lost';

/** 로그인이 정말 끝났는지. 요청 과다(429)·서버 점검(5xx)·네트워크 끊김은 토큰이 살아 있을 수 있어 로그아웃시키지 않는다 */
export const isLoginLost = (err) => !err?.temporary && !(err instanceof TypeError);

export const clearLogin = () => {
    localStorage.removeItem("accessToken");
    localStorage.removeItem("refreshToken");
    globalThis.dispatchEvent?.(new Event(AUTH_LOST));
};

let refreshing = null;
/** used: 401 을 받은 토큰. 그사이 다른 탭이 새 토큰을 받아 뒀으면 갱신하지 않고 그것을 쓴다 */
export function refreshAccessToken(used = store.get("accessToken")) {
    if (!refreshing) {
        const run = async () => {
            const now = store.get("accessToken");
            if (used && now && now !== used) return now;
            return doRefresh();
        };
        const locks = globalThis.navigator?.locks;
        refreshing = Promise.resolve(locks ? locks.request('tn-token-refresh', run) : run()).finally(() => { refreshing = null; });
    }
    return refreshing;
}

async function doRefresh() {

    // 로컬 스토리지로 부터 RefreshToken 가져옴
    const refreshToken = store.get("refreshToken");
    if (!refreshToken) throw new Error("RefreshToken이 없습니다.");

    const response = await fetch(`${import.meta.env.VITE_BACKEND_API_BASE_URL}/jwt/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
    });

    // 요청이 너무 잦거나(429) 배포 중(502·503)인 것은 토큰 문제가 아니므로 로그아웃시키지 않는다
    if (response.status === 429 || response.status >= 500) {
        const busy = new Error("지금은 갱신할 수 없음");
        busy.temporary = response;
        throw busy;
    }
    if (!response.ok) {
        // 잠금을 못 쓰는 브라우저: 다른 탭이 먼저 갱신해 이 토큰만 옛것이 된 경우
        const newer = store.get("refreshToken");
        if (newer && newer !== refreshToken) return store.get("accessToken");
        throw new Error("AccessToken 갱신 실패");
    }

    // 성공 새 Token 저장
    const data = await response.json();
    // 기다리는 동안 로그아웃했거나 다른 계정으로 바뀌었으면 되살리지 않는다
    if (store.get("refreshToken") !== refreshToken) throw new Error("로그인이 바뀌었습니다.");
    localStorage.setItem("accessToken", data.accessToken);
    localStorage.setItem("refreshToken", data.refreshToken);

    return data.accessToken;
}

/** 곧 만료될 토큰이면 미리 갱신해서 돌려준다 (실시간 연결용: 만료된 토큰으로 이으면 로그인 안 한 것으로 취급된다). 없으면 null */
export async function freshAccessToken() {
    const token = store.get("accessToken");
    if (!token) return null;
    let exp = 0;
    try { exp = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).exp * 1000; } catch { /* 형식이 이상하면 갱신 */ }
    if (exp - Date.now() > 60_000) return token;
    try { return await refreshAccessToken(token); } catch { return token; }
}

/** 실시간 연결(STOMP)에 쓸 로그인 헤더 */
export async function authHeaders() {
    const token = await freshAccessToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
}

/**
 * 로그인하지 않아도 되는 요청. 로그인했으면 토큰을 붙이고, 만료됐으면 갱신해 다시 보낸다.
 * 갱신도 안 되면 토큰 없이 보낸다 (공개 화면에서 로그인 화면으로 튕기지 않게)
 */
export async function fetchOptional(url, options = {}) {
    const token = store.get("accessToken");
    const send = (t) => fetch(url, { ...options, headers: { ...(options.headers || {}), ...(t ? { Authorization: `Bearer ${t}` } : {}) } });
    const response = await send(token);
    if (response.status !== 401 || !token) return response;
    let next = null;
    try { next = await refreshAccessToken(token); } catch (err) { if (isLoginLost(err)) clearLogin(); }
    return send(next);
}

// AccessToken과 함께 fetch
export async function fetchWithAccess(url, options = {}) {

    // 로컬 스토리지로 부터 AccessToken 가져옴
    let accessToken = store.get("accessToken");

    // 옵션에 Header 없는 경우 추가 + AccessToken 부착
    options = { ...options, headers: { ...(options.headers || {}) } };
    if (accessToken) options.headers["Authorization"] = `Bearer ${accessToken}`;
    
    // 세션 쿠키 전달을 위한 credentials 설정
    options.credentials = 'include';
    
    // 요청 진행
    let response = await fetch(url, options);

    // AccessToken 만료로 401 뜨면, Refresh로 재발급
    if (response.status === 401) {

        try {
            accessToken = await refreshAccessToken(accessToken);
        } catch (err) {
            if (err?.temporary) {
                const error = new Error(`HTTP 오류 : ${err.temporary.status}`);
                error.response = err.temporary;
                throw error;
            }
            if (!isLoginLost(err)) throw err; // 네트워크 끊김
            // Refreshing이 실패했기 때문에 로컬스토리지 삭제 후, 로그인 페이지로
            clearLogin();
            // 현재 페이지 URL을 redirect 파라미터로 전달
            location.href = `/login?redirect=${encodeURIComponent(location.pathname + location.search)}`;
            const error = new Error("HTTP 오류 : 401");
            error.response = response;
            throw error;
        }
        options.headers['Authorization'] = `Bearer ${accessToken}`;
        // 재요청
        response = await fetch(url, options);

    }

    if (!response.ok) {
        const error = new Error(`HTTP 오류 : ${response.status}`);
        error.response = response;
        throw error;
    }

    return response;
}

// AccessToken과 함께 fetch 하되, 오류 응답도 throw 하지 않고 Response 그대로 반환 (res.ok 분기용)
export async function fetchWithAccessRaw(url, options = {}) {
    try {
        return await fetchWithAccess(url, options);
    } catch (err) {
        if (err.response) return err.response;
        throw err;
    }
}
