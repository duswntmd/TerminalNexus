import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { fetchWithAccessRaw as fetchWithAccess } from "../../util/fetchUtil";
import { readRedirect } from "../../lib/payParams";

/**
 * 모바일 결제 복귀 화면 (m_redirect_url). 결제 회사 앱·창에서 돌아오면 PC 콜백과 같은 서버 검증을 하고
 * 성공 화면으로 넘긴다. 검증 전에 서버 웹훅이 먼저 처리했어도 서버가 완료 결과를 그대로 돌려준다
 */
export default function DonationCompletePage() {
  const { t } = useTranslation();
  const { search } = useLocation();
  const navigate = useNavigate();
  const [error, setError] = useState(null);
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    const r = readRedirect(search);
    if (!r.merchantUid) { setError(t('donate.complete_bad')); return; }
    if (!r.ok) { setError(r.errorMsg || t('donate.pay_fail', { msg: '' })); return; }
    fetchWithAccess("/api/donation/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ impUid: r.impUid, merchantUid: r.merchantUid }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || data.error || t('donate.verify_error'));
        navigate("/donation/success", { replace: true, state: { amount: data.amount, payMethod: data.payMethod, paidDate: data.paidDate } });
      })
      .catch((e) => setError(t('donate.verify_fail', { msg: e.message })));
  }, [search, navigate, t]);

  return (
    <div style={{ maxWidth: 520, margin: "0 auto", padding: "4rem 1rem", textAlign: "center", color: "var(--tn-text)" }}>
      {error ? (
        <>
          <h1 style={{ fontSize: "1.4rem" }}>{t('donate.complete_fail_title')}</h1>
          <p style={{ color: "var(--tn-text-2)", lineHeight: 1.7 }}>{error}</p>
          <p style={{ color: "var(--tn-text-3)", fontSize: "0.88rem" }}>{t('donate.complete_fail_note')}</p>
          <p><Link to="/donation" style={{ color: "var(--tn-blue)" }}>{t('donate.title')}</Link> · <Link to="/donation/history" style={{ color: "var(--tn-blue)" }}>{t('donate.check_history')}</Link></p>
        </>
      ) : (
        <p style={{ color: "var(--tn-text-2)" }}>{t('donate.complete_checking')}</p>
      )}
    </div>
  );
}
