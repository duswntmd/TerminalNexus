import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";


export default function DonationSuccessPage() {
  const { t } = useTranslation();
  const { state } = useLocation();
  const navigate = useNavigate();

  const amount = state?.amount;
  const payMethod = state?.payMethod ? t(`donate.pay_plain.${state.payMethod}`, { defaultValue: state.payMethod }) : t('donate.payment');

  return (
    <div style={styles.page}>
      <div style={styles.card}>
        {/* 성공 아이콘 */}
        <div style={styles.iconWrapper}>
          <div style={styles.checkCircle}>✓</div>
        </div>

        <h1 style={styles.title}>{t('donate.done_title')}</h1>
        <p style={styles.subtitle}>{t('donate.done_sub')}</p>

        {/* 결제 상세 */}
        <div style={styles.detailBox}>
          <div style={styles.detailRow}>
            <span style={styles.detailLabel}>{t('donate.done_amount')}</span>
            <span style={styles.detailValue}>
              <strong style={{ color: "var(--tn-tape)", fontSize: "20px" }}>
                {t('donate.won', { v: amount?.toLocaleString() })}
              </strong>
            </span>
          </div>
          <div style={styles.detailRow}>
            <span style={styles.detailLabel}>{t('donate.done_method')}</span>
            <span style={styles.detailValue}>{payMethod}</span>
          </div>
        </div>

        <p style={styles.message}>
          {t('donate.done_note')}
        </p>

        {/* 버튼 */}
        <div style={styles.btnGroup}>
          <button onClick={() => navigate("/")} style={styles.primaryBtn}>
            {t('donate.home')}
          </button>
          <button onClick={() => navigate("/donation/history")} style={styles.secondaryBtn}>
            {t('donate.check_history')}
          </button>
        </div>
      </div>
    </div>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    background: "var(--tn-bg)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "40px 20px",
  },
  card: {
    background: "rgba(var(--tn-fg-rgb), 0.05)",
    backdropFilter: "blur(20px)",
    border: "1px solid rgba(var(--tn-fg-rgb), 0.1)",
    borderRadius: "24px",
    padding: "48px 36px",
    width: "100%",
    maxWidth: "480px",
    textAlign: "center",
    boxShadow: "0 25px 50px rgba(0,0,0,0.4)",
  },
  iconWrapper: {
    display: "flex",
    justifyContent: "center",
    marginBottom: "24px",
  },
  checkCircle: {
    width: "80px",
    height: "80px",
    borderRadius: "50%",
    background: "var(--tn-tape)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "36px",
    color: "var(--tn-text)",
    fontWeight: "bold",
    boxShadow: "0 8px 30px rgba(242,194,48,0.5)",
  },
  title: {
    fontSize: "28px",
    fontWeight: "800",
    color: "var(--tn-text)",
    margin: "0 0 10px",
  },
  subtitle: {
    fontSize: "16px",
    color: "var(--tn-text-2)",
    marginBottom: "32px",
  },
  detailBox: {
    background: "rgba(var(--tn-fg-rgb), 0.07)",
    borderRadius: "16px",
    padding: "20px",
    marginBottom: "24px",
  },
  detailRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "10px 0",
    borderBottom: "1px solid rgba(var(--tn-fg-rgb), 0.06)",
  },
  detailLabel: {
    fontSize: "14px",
    color: "rgba(var(--tn-fg-rgb), 0.5)",
  },
  detailValue: {
    fontSize: "15px",
    color: "var(--tn-text)",
    fontWeight: "600",
  },
  message: {
    fontSize: "13px",
    color: "rgba(var(--tn-fg-rgb), 0.5)",
    lineHeight: "1.6",
    marginBottom: "32px",
  },
  btnGroup: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
  },
  primaryBtn: {
    padding: "14px",
    borderRadius: "12px",
    border: "none",
    background: "var(--tn-tape)",
    color: "var(--tn-tape-ink)",
    fontSize: "16px",
    fontWeight: "700",
    cursor: "pointer",
  },
  secondaryBtn: {
    padding: "14px",
    borderRadius: "12px",
    border: "1px solid rgba(var(--tn-fg-rgb), 0.2)",
    background: "transparent",
    color: "rgba(var(--tn-fg-rgb), 0.7)",
    fontSize: "15px",
    cursor: "pointer",
  },
};
