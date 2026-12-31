import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../context/AuthContext";
import { fetchWithAccessRaw as fetchWithAccess } from "../../util/fetchUtil";
import { impCode, pgEnabled, pgList, testMode, transferLinks } from "../../lib/donateConfig";
import { buildPayRequest, payRequestError, pgBase } from "../../lib/payParams";

// ─── 포트원 v1 SDK 스크립트 동적 로딩 ───────────────────────────────────────
function usePortOneScript(enabled) {
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    if (document.querySelector('script[src*="iamport"]')) {
      setLoaded(true);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://cdn.iamport.kr/js/iamport.payment-1.2.0.js";
    script.async = true;
    script.onload = () => setLoaded(true);
    document.body.appendChild(script);
    return () => {
      // 언마운트 시 제거하지 않음 (다른 페이지에서도 재사용)
    };
  }, [enabled]);
  return loaded;
}

// ─── 금액 프리셋 ──────────────────────────────────────────────────────────────
const AMOUNT_PRESETS = [1000, 3000, 5000, 10000, 30000, 50000];

// ─── PG사 옵션 ────────────────────────────────────────────────────────────────
// 포트원 채널 관리에서 추가한 PG사와 일치해야 함
const PG_EMOJI = { kakaopay: "💛", html5_inicis: "💳", tosspay: "💙", naverpay: "💚" };
// 포트원 채널 관리에서 실제 연동한 PG 만 (VITE_DONATION_PGS)
const PG_OPTIONS = pgList.map((value) => ({ value, base: pgBase(value), emoji: PG_EMOJI[pgBase(value)] }));

export default function DonationPage() {
  const { t } = useTranslation();
  const { isLoggedIn, user } = useAuth();
  const navigate = useNavigate();
  const scriptLoaded = usePortOneScript(pgEnabled);

  const [selectedAmount, setSelectedAmount] = useState(null);
  const [customAmount, setCustomAmount] = useState("");
  const [selectedPg, setSelectedPg] = useState(pgList[0] || "kakaopay");
  const [message, setMessage] = useState("");
  const [buyerTel, setBuyerTel] = useState("");
  const needTel = pgBase(selectedPg) === "html5_inicis";
  const [loading, setLoading] = useState(false);

  // 실제 결제 금액 (프리셋 or 직접입력)
  const finalAmount = selectedAmount ?? (customAmount ? parseInt(customAmount, 10) : null);

  // ─── 후원 버튼 클릭 핸들러 ────────────────────────────────────────────────
  const handleDonate = async () => {
    if (!isLoggedIn) {
      alert(t('donate.need_login'));
      navigate("/login", { state: { from: { pathname: '/donation' } } });
      return;
    }
    if (!finalAmount || finalAmount < 100) {
      alert(t('donate.min'));
      return;
    }
    if (finalAmount > 1_000_000) {
      alert(t('donate.max'));
      return;
    }
    const payReq = buildPayRequest({
      pgSpec: selectedPg,
      merchantUid: "",
      amount: finalAmount,
      buyerName: user?.nickname || user?.username || "",
      buyerEmail: user?.email || "",
      buyerTel,
      origin: window.location.origin,
    });
    if (payRequestError(payReq) === "tel") {
      alert(t('donate.tel_need'));
      return;
    }
    if (!scriptLoaded || !window.IMP) {
      alert(t('donate.loading_module'));
      return;
    }

    // 주문번호 생성: donation_타임스탬프_랜덤4자리
    const merchantUid = `donation_${Date.now()}_${Math.floor(Math.random() * 10000)}`;

    setLoading(true);

    try {
      // ── Step 1: 백엔드에 사전 등록 (위변조 방지용) ──────────────────────
      const ready = await fetchWithAccess("/api/donation/prepare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ merchantUid, amount: finalAmount, message }),
      });
      if (!ready.ok) {
        alert((await ready.json().catch(() => ({}))).message || t('donate.prepare_fail'));
        setLoading(false);
        return;
      }

      // ── Step 2: 포트원 결제창 호출 ──────────────────────────────────────
      const { IMP } = window;
      // 🔑 여기에 포트원 가맹점 식별코드 입력! (imp_XXXXXXXX 형태)
      IMP.init(impCode);

      // PG마다 필요한 값은 lib/payParams.js. 모바일은 /donation/complete 로 돌아와 같은 검증을 한다
      IMP.request_pay(
        { ...payReq, merchant_uid: merchantUid },
        async (response) => {
          if (response.success) {
            // ── Step 3: 백엔드 서버 검증 ──────────────────────────────────
            try {
              const res = await fetchWithAccess("/api/donation/verify", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  impUid: response.imp_uid,
                  merchantUid: response.merchant_uid,
                }),
              });
              const result = await res.json().catch(() => ({}));
              if (!res.ok) throw new Error(result.message || result.error || t('donate.verify_error'));
              navigate("/donation/success", {
                state: {
                  amount: result.amount,
                  payMethod: result.payMethod,
                  paidDate: result.paidDate,
                },
              });
            } catch (err) {
              // 서버 에러 응답에서 실제 메시지 추출
              alert(t('donate.verify_fail', { msg: err?.message || t('donate.verify_error') }));
            }
          } else {
            // 결제 회사 오류 문구는 가공하지 않고 그대로 보여 준다 (네이버페이 검수 조건)
            alert(response.error_msg || t('donate.pay_fail', { msg: '' }));
          }
          setLoading(false);
        }
      );
    } catch {
      alert(t('donate.prepare_fail'));
      setLoading(false);
    }
  };

  return (
    <div style={styles.page}>
      {/* 헤더 */}
      <div style={styles.header}>
        <div style={styles.heartIcon}>💝</div>
        <h1 style={styles.title}>{t('donate.title')}</h1>
        <p style={styles.subtitle}>
          {t('donate.sub')}
        </p>
      </div>

      {transferLinks.length > 0 && (
        <div style={{ ...styles.card, marginBottom: 16 }}>
          <section style={{ ...styles.section, marginBottom: 0 }}>
            <h2 style={styles.sectionTitle}>{t('donate.transfer_title')}</h2>
            <p style={styles.notice}>{t('donate.transfer_desc')}</p>
            <div style={styles.pgGrid}>
              {transferLinks.map((l) => (
                <a key={l.kind} href={l.url} target="_blank" rel="noopener noreferrer" style={{ ...styles.pgBtn, textDecoration: "none", color: "inherit" }}>
                  <span style={styles.pgEmoji}>{l.kind === "toss" ? "💙" : "💛"}</span>
                  <span style={styles.pgLabel}>{t(`donate.transfer_${l.kind}`)}</span>
                </a>
              ))}
            </div>
          </section>
        </div>
      )}

      {!pgEnabled ? (
        <div style={styles.card}><p style={{ ...styles.notice, margin: 0 }}>{transferLinks.length ? t('donate.pg_off_with_transfer') : t('donate.pg_off')}</p></div>
      ) : (
      <div style={styles.card}>
        {testMode && <p style={{ ...styles.notice, marginTop: 0, color: "var(--tn-red)", fontWeight: 700 }}>{t('donate.test_mode')}</p>}
        {/* 금액 선택 */}
        <section style={styles.section}>
          <h2 style={styles.sectionTitle}>{t('donate.amount_title')}</h2>
          <div style={styles.presetGrid}>
            {AMOUNT_PRESETS.map((amount) => (
              <button
                key={amount}
                onClick={() => { setSelectedAmount(amount); setCustomAmount(""); }}
                style={{
                  ...styles.presetBtn,
                  ...(selectedAmount === amount ? styles.presetBtnActive : {}),
                }}
              >
                {t('donate.won', { v: amount.toLocaleString() })}
              </button>
            ))}
          </div>
          <div style={styles.customRow}>
            <input
              type="number"
              placeholder={t('donate.custom_ph')}
              value={customAmount}
              onChange={(e) => { setCustomAmount(e.target.value); setSelectedAmount(null); }}
              style={styles.customInput}
              min={100}
              max={1000000}
            />
          </div>
          {finalAmount && (
            <p style={styles.selectedAmount}>
              {t('donate.selected')}{" "}
              <strong style={{ color: "var(--tn-tape)" }}>
                {t('donate.won', { v: finalAmount.toLocaleString() })}
              </strong>
            </p>
          )}
        </section>

        {/* PG사 선택 */}
        <section style={styles.section}>
          <h2 style={styles.sectionTitle}>{t('donate.method_title')}</h2>
          <div style={styles.pgGrid}>
            {PG_OPTIONS.map((pg) => (
              <button
                key={pg.value}
                onClick={() => setSelectedPg(pg.value)}
                style={{
                  ...styles.pgBtn,
                  ...(selectedPg === pg.value ? styles.pgBtnActive : {}),
                }}
              >
                <span style={styles.pgEmoji}>{pg.emoji}</span>
                <span style={styles.pgLabel}>{t(`donate.pay_plain.${pg.base}`, { defaultValue: t(`donate.pay.${pg.base}`) })}</span>
              </button>
            ))}
          </div>
        </section>

        {needTel && (
          <section style={styles.section}>
            <h2 style={styles.sectionTitle}>{t('donate.tel_title')}</h2>
            <input type="tel" inputMode="tel" placeholder="010-0000-0000" value={buyerTel} onChange={(e) => setBuyerTel(e.target.value)} style={styles.customInput} autoComplete="tel" />
            <p style={styles.charCount}>{t('donate.tel_note')}</p>
          </section>
        )}

        {/* 후원 메시지 */}
        <section style={styles.section}>
          <h2 style={styles.sectionTitle}>{t('donate.msg_title')}</h2>
          <textarea
            placeholder={t('donate.msg_ph')}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            maxLength={200}
            style={styles.messageInput}
          />
          <p style={styles.charCount}>{message.length}/200</p>
        </section>

        {/* 후원 버튼 */}
        <button
          onClick={handleDonate}
          disabled={loading || !finalAmount}
          style={{
            ...styles.donateBtn,
            ...(loading || !finalAmount ? styles.donateBtnDisabled : {}),
          }}
        >
          {loading
            ? t('donate.paying')
            : finalAmount
            ? t('donate.donate', { v: finalAmount.toLocaleString() })
            : t('donate.choose')}
        </button>

        <p style={styles.notice}>
          {t('donate.secure')}
        </p>
      </div>
      )}

      {/* 후원 현황 미리보기 버튼 */}
      <button
        onClick={() => navigate("/donation/history")}
        style={styles.historyBtn}
      >
        {t('donate.see_history')}
      </button>
    </div>
  );
}

// ─── 스타일 ──────────────────────────────────────────────────────────────────
const styles = {
  page: {
    minHeight: "100vh",
    background: "var(--tn-bg)",
    padding: "40px 20px",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    fontFamily: "'Inter', 'Pretendard', sans-serif",
  },
  header: {
    textAlign: "center",
    marginBottom: "32px",
  },
  heartIcon: {
    fontSize: "64px",
    marginBottom: "12px",
    animation: "pulse 2s infinite",
  },
  title: {
    fontSize: "32px",
    fontWeight: "800",
    color: "var(--tn-text)",
    margin: "0 0 12px 0",
  },
  subtitle: {
    fontSize: "16px",
    color: "rgba(var(--tn-fg-rgb), 0.7)",
    margin: 0,
  },
  card: {
    background: "rgba(var(--tn-fg-rgb), 0.05)",
    backdropFilter: "blur(20px)",
    border: "1px solid rgba(var(--tn-fg-rgb), 0.1)",
    borderRadius: "24px",
    padding: "36px",
    width: "100%",
    maxWidth: "560px",
    boxShadow: "0 25px 50px rgba(0,0,0,0.4)",
  },
  section: {
    marginBottom: "28px",
  },
  sectionTitle: {
    fontSize: "16px",
    fontWeight: "700",
    color: "rgba(var(--tn-fg-rgb), 0.9)",
    marginBottom: "14px",
  },
  presetGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(3, 1fr)",
    gap: "10px",
    marginBottom: "12px",
  },
  presetBtn: {
    padding: "12px 8px",
    borderRadius: "12px",
    border: "1px solid rgba(var(--tn-fg-rgb), 0.15)",
    background: "rgba(var(--tn-fg-rgb), 0.05)",
    color: "rgba(var(--tn-fg-rgb), 0.8)",
    fontSize: "15px",
    fontWeight: "600",
    cursor: "pointer",
    transition: "all 0.2s",
  },
  presetBtnActive: {
    background: "var(--tn-tape)",
    border: "1px solid transparent",
    color: "var(--tn-tape-ink)",
    boxShadow: "0 4px 15px rgba(242,194,48,0.4)",
    transform: "translateY(-2px)",
  },
  customRow: {
    marginTop: "10px",
  },
  customInput: {
    width: "100%",
    padding: "12px 16px",
    borderRadius: "12px",
    border: "1px solid rgba(var(--tn-fg-rgb), 0.15)",
    background: "rgba(var(--tn-fg-rgb), 0.08)",
    color: "var(--tn-text)",
    fontSize: "15px",
    outline: "none",
    boxSizing: "border-box",
  },
  selectedAmount: {
    marginTop: "10px",
    fontSize: "14px",
    color: "rgba(var(--tn-fg-rgb), 0.7)",
  },
  pgGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(2, 1fr)",
    gap: "10px",
  },
  pgBtn: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "6px",
    padding: "16px 8px",
    borderRadius: "12px",
    border: "1px solid rgba(var(--tn-fg-rgb), 0.15)",
    background: "rgba(var(--tn-fg-rgb), 0.05)",
    cursor: "pointer",
    transition: "all 0.2s",
  },
  pgBtnActive: {
    background: "rgba(242,194,48,0.25)",
    border: "1px solid var(--tn-tape)",
    boxShadow: "0 4px 15px rgba(242,194,48,0.3)",
  },
  pgEmoji: {
    fontSize: "28px",
  },
  pgLabel: {
    fontSize: "13px",
    fontWeight: "600",
    color: "rgba(var(--tn-fg-rgb), 0.85)",
  },
  messageInput: {
    width: "100%",
    minHeight: "90px",
    padding: "12px 16px",
    borderRadius: "12px",
    border: "1px solid rgba(var(--tn-fg-rgb), 0.15)",
    background: "rgba(var(--tn-fg-rgb), 0.08)",
    color: "var(--tn-text)",
    fontSize: "14px",
    outline: "none",
    resize: "vertical",
    boxSizing: "border-box",
  },
  charCount: {
    fontSize: "12px",
    color: "var(--tn-text-3)",
    textAlign: "right",
    marginTop: "4px",
  },
  donateBtn: {
    width: "100%",
    padding: "18px",
    borderRadius: "16px",
    border: "none",
    background: "var(--tn-tape)",
    color: "var(--tn-tape-ink)",
    fontSize: "18px",
    fontWeight: "800",
    cursor: "pointer",
    transition: "all 0.3s",
    boxShadow: "0 8px 25px rgba(242,194,48,0.4)",
    letterSpacing: "0.5px",
  },
  donateBtnDisabled: {
    background: "rgba(var(--tn-fg-rgb), 0.1)",
    boxShadow: "none",
    cursor: "not-allowed",
    color: "var(--tn-text-3)",
  },
  notice: {
    textAlign: "center",
    fontSize: "12px",
    color: "var(--tn-text-3)",
    marginTop: "16px",
  },
  historyBtn: {
    marginTop: "20px",
    padding: "12px 24px",
    borderRadius: "12px",
    border: "1px solid rgba(var(--tn-fg-rgb), 0.2)",
    background: "transparent",
    color: "rgba(var(--tn-fg-rgb), 0.7)",
    fontSize: "14px",
    cursor: "pointer",
    transition: "all 0.2s",
  },
};
