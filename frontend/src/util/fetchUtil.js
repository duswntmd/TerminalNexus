// AccessToken 만료시 Refreshing
// 서버는 리프레시 토큰을 쓸 때마다 새 것으로 바꾸고 옛것을 지운다. 여러 요청이 동시에 갱신하면
// 두 번째부터는 이미 지워진 토큰이라 실패해 로그아웃되므로, 진행 중인 갱신 하나를 함께 기다린다.
let refreshing = null;
export function refreshAccessToken() {
    if (!refreshing) {
        refreshing = doRefresh().finally(() => { refreshing = null; });
    }
    return refreshing;
}

async function doRefresh() {

    // 로컬 스토리지로 부터 RefreshToken 가져옴
    const refreshToken = localStorage.getItem("refreshToken");
    if (!refreshToken) throw new Error("RefreshToken이 없습니다.");

    const response = await fetch(`${import.meta.env.VITE_BACKEND_API_BASE_URL}/jwt/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
    });

    // 요청이 너무 잦아 막힌 것(429)은 토큰 문제가 아니므로 로그아웃시키지 않는다
    if (response.status === 429) {
        const busy = new Error("요청이 너무 잦음");
        busy.rateLimited = response;
        throw busy;
    }
    if (!response.ok) throw new Error("AccessToken 갱신 실패");

    // 성공 새 Token 저장
    const data = await response.json();
    localStorage.setItem("accessToken", data.accessToken);
    localStorage.setItem("refreshToken", data.refreshToken);

    return data.accessToken;
}

// AccessToken과 함께 fetch
export async function fetchWithAccess(url, options = {}) {

    // 로컬 스토리지로 부터 AccessToken 가져옴
    let accessToken = localStorage.getItem("accessToken");

    // 옵션에 Header 없는 경우 추가 + AccessToken 부착
    if (!options.headers) options.headers = {};
    if (accessToken) options.headers["Authorization"] = `Bearer ${accessToken}`;
    
    // 세션 쿠키 전달을 위한 credentials 설정
    options.credentials = 'include';
    
    // 요청 진행
    let response = await fetch(url, options);

    // AccessToken 만료로 401 뜨면, Refresh로 재발급
    if (response.status === 401) {

        try {
            accessToken = await refreshAccessToken();
            options.headers['Authorization'] = `Bearer ${accessToken}`;
            // 재요청
            response = await fetch(url, options);
        } catch (err) {
            if (err?.rateLimited) {
                const error = new Error("HTTP 오류 : 429");
                error.response = err.rateLimited;
                throw error;
            }
            if (err instanceof TypeError) throw err; // 네트워크 끊김: 토큰은 살아 있을 수 있으니 로그아웃하지 않음
            // Refreshing이 실패했기 때문에 로컬스토리지 삭제 후, 로그인 페이지로
            localStorage.removeItem("accessToken");
            localStorage.removeItem("refreshToken");
            // 현재 페이지 URL을 redirect 파라미터로 전달
            location.href = `/login?redirect=${encodeURIComponent(location.pathname + location.search)}`;
        }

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