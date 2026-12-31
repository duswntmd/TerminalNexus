package kr.pe.tn.domain.donation.service;

import kr.pe.tn.domain.donation.dto.DonationDTO;
import kr.pe.tn.domain.donation.dto.PortOneDTO;
import kr.pe.tn.domain.donation.entity.Donation;
import kr.pe.tn.domain.donation.entity.DonationStatus;
import kr.pe.tn.domain.donation.repository.DonationRepository;
import kr.pe.tn.domain.user.entity.UserEntity;
import kr.pe.tn.domain.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.NoSuchElementException;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Transactional
public class DonationService {

    private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(DonationService.class);
    private final DonationRepository donationRepository;
    private final UserRepository userRepository;
    private final PortOneClient portOneClient;

    // ─── Step 1: 사전 결제 등록 ────────────────────────────────────────────────
    /**
     * 포트원 결제창 호출 전, DB에 READY 상태로 먼저 저장
     * → 나중에 결제 완료 후 금액 위변조 여부를 검증할 때 기준값으로 사용
     */
    public DonationDTO.Response prepare(DonationDTO.PrepareRequest request) {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        UserEntity user = userRepository.findByUsernameAndIsLock(username, false)
                .orElseThrow(() -> new NoSuchElementException("로그인된 유저를 찾을 수 없습니다."));

        String uid = request.getMerchantUid();
        if (uid == null || !uid.matches("donation_[A-Za-z0-9_-]{1,80}")) throw new IllegalArgumentException("주문번호가 올바르지 않습니다.");
        if (donationRepository.existsByMerchantUid(uid)) throw new IllegalArgumentException("이미 쓴 주문번호입니다. 다시 시도해 주세요.");
        if (request.getMessage() != null && request.getMessage().length() > 500) throw new IllegalArgumentException("메시지는 500자까지 쓸 수 있어요.");

        // 금액 유효성 검사 (최소 100원 ~ 최대 100만원)
        if (request.getAmount() == null || request.getAmount() < 100 || request.getAmount() > 1_000_000) {
            throw new IllegalArgumentException("후원 금액은 100원 이상 100만원 이하여야 합니다.");
        }

        Donation donation = Donation.builder()
                .merchantUid(request.getMerchantUid())
                .amount(request.getAmount())
                .message(request.getMessage())
                .user(user)
                .build();

        return DonationDTO.Response.from(donationRepository.save(donation));
    }

    // ─── Step 2: 결제 검증 및 승인 ─────────────────────────────────────────────
    /**
     * 포트원 결제 완료 후 위변조 검증
     *
     * 검증 흐름:
     * 1. 주문번호로 포트원 실제 결제 정보 조회
     * 2. DB에 저장된 금액 vs 포트원 실제 결제 금액 비교 (핵심!)
     * 3. 일치 시 PAID 상태로 업데이트
     *
     * noRollbackFor: 검증 실패 시 예외를 던져도 FAILED 상태 기록은 DB에 남김
     */
    @Transactional(noRollbackFor = Exception.class)
    public DonationDTO.Response verify(DonationDTO.VerifyRequest request) {
        // DB에서 사전 등록된 결제 정보 조회 (웹훅과 동시에 와도 한 번만 처리되게 잠금)
        Donation donation = donationRepository.findByMerchantUidForUpdate(request.getMerchantUid())
                .orElseThrow(() -> new NoSuchElementException("결제 정보를 찾을 수 없습니다."));

        // 본인 주문만 확인할 수 있다
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        if (donation.getUser() == null || !username.equals(donation.getUser().getUsername())) {
            throw new IllegalStateException("본인 후원만 확인할 수 있습니다.");
        }

        // 웹훅이 먼저 처리했으면 그 결과를 그대로 돌려준다 (모바일 복귀가 늦은 경우)
        if (donation.getStatus() == DonationStatus.PAID) {
            return DonationDTO.Response.from(donation);
        }
        if (donation.getStatus() == DonationStatus.CANCELLED) {
            throw new IllegalStateException("이미 처리된 결제입니다.");
        }
        return confirm(donation);
    }

    /**
     * PortOne 웹훅: 결제창을 닫거나 모바일에서 돌아오지 못해도 서버끼리 결제를 확정한다.
     * 누구나 부를 수 있는 주소라서 받은 값은 주문번호로만 쓰고, 상태·금액은 PortOne 에 직접 물어본다.
     */
    @Transactional(noRollbackFor = Exception.class)
    public void webhook(String merchantUid) {
        if (merchantUid == null || !merchantUid.startsWith("donation_")) return;
        Donation donation = donationRepository.findByMerchantUidForUpdate(merchantUid).orElse(null);
        if (donation == null) return;
        PortOneDTO.PaymentResponse.PaymentData payment;
        try {
            payment = portOneClient.findPayment(merchantUid);
        } catch (Exception e) {
            log.warn("후원 웹훅 조회 실패 {}: {}", merchantUid, e.getMessage());
            return;
        }
        if (payment == null) return;
        // FAILED 도 다시 본다: 통신 오류로 실패 처리된 뒤 실제로는 결제된 경우가 있다 (금액은 confirm 이 다시 대조)
        if ((donation.getStatus() == DonationStatus.READY || donation.getStatus() == DonationStatus.FAILED) && "paid".equals(payment.getStatus())) {
            try { confirm(donation); } catch (Exception e) { log.warn("후원 웹훅 확정 실패 {}: {}", merchantUid, e.getMessage()); }
        } else if (donation.getStatus() == DonationStatus.PAID && "cancelled".equals(payment.getStatus())) {
            donation.cancel("PortOne 에서 취소됨");
            log.info("후원 취소 반영(웹훅) {}", merchantUid);
        } else if (donation.getStatus() == DonationStatus.READY && "failed".equals(payment.getStatus())) {
            donation.fail();
        }
    }

    /** 관리자: 최근 후원 200건 (상태 무관) */
    @Transactional(readOnly = true)
    public List<DonationDTO.Response> adminList() {
        return donationRepository.findTop200ByOrderByCreatedDateDesc().stream().map(DonationDTO.Response::from).collect(Collectors.toList());
    }

    /** 관리자: 완료된 후원 전액 환불 */
    @Transactional
    public DonationDTO.Response adminCancel(Long id, String reason) {
        Donation donation = donationRepository.findById(id).orElseThrow(() -> new NoSuchElementException("후원을 찾을 수 없습니다."));
        if (donation.getStatus() != DonationStatus.PAID || donation.getImpUid() == null) {
            throw new IllegalStateException("완료된 후원만 환불할 수 있습니다.");
        }
        String why = (reason == null || reason.isBlank()) ? "관리자 환불" : reason.trim();
        portOneClient.cancel(donation.getImpUid(), donation.getAmount(), why);
        donation.cancel(why);
        log.info("후원 환불 {} {}원 사유: {}", donation.getMerchantUid(), donation.getAmount(), why);
        return DonationDTO.Response.from(donation);
    }

    private DonationDTO.Response confirm(Donation donation) {
        DonationDTO.VerifyRequest request = new DonationDTO.VerifyRequest();
        request.setMerchantUid(donation.getMerchantUid());

        try {
            // 1. merchantUid로 실제 결제 정보 조회 (PortOne imp_uid 조회 버그/지연 우회)
            PortOneDTO.PaymentResponse.PaymentData paymentData = portOneClient.findPayment(request.getMerchantUid());

            // 2. 핵심: 금액 위변조 검증 (DB 저장 금액 vs 포트원 실제 결제 금액)
            if (paymentData == null) throw new IllegalStateException("결제 정보를 찾을 수 없습니다.");
            if (donation.getAmount() != paymentData.getAmount()) {
                donation.fail();
                log.warn("결제 금액 불일치! DB: {}원, 포트원: {}원, merchantUid: {}",
                        donation.getAmount(), paymentData.getAmount(), request.getMerchantUid());
                throw new IllegalStateException(
                        String.format("결제 금액 불일치: 요청 %d원, 실제 결제 %d원",
                                donation.getAmount(), paymentData.getAmount()));
            }

            // 3. 결제 상태 검증 (포트원에서 paid 상태인지 확인)
            if (!"paid".equals(paymentData.getStatus())) {
                // ready 는 아직 결제 중일 수 있어 닫지 않는다
                if (!"ready".equals(paymentData.getStatus())) donation.fail();
                throw new IllegalStateException("결제가 완료되지 않았습니다. 상태: " + paymentData.getStatus());
            }

            // 4. 최종 승인 처리
            donation.approve(
                    paymentData.getImp_uid(),
                    paymentData.getPay_method(),
                    paymentData.getPg_provider());

            log.info("후원 결제 완료! merchantUid: {}, amount: {}원, payMethod: {}",
                    donation.getMerchantUid(), donation.getAmount(), donation.getPayMethod());

            return DonationDTO.Response.from(donation);

        } catch (IllegalStateException e) {
            throw e; // 비즈니스 예외 그대로 전파
        } catch (Exception e) {
            // 통신 오류는 결제 실패가 아니다. 상태를 그대로 두고 다시 확인하거나 웹훅이 확정하게 한다
            log.error("포트원 결제 검증 중 오류 발생: {}", e.getMessage(), e);
            throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE,
                    "결제 확인이 늦어지고 있어요. 돈이 빠져나갔다면 잠시 뒤 후원 내역에 자동으로 반영됩니다.");
        }
    }

    // ─── 내 후원 내역 조회 ──────────────────────────────────────────────────────
    @Transactional(readOnly = true)
    public List<DonationDTO.Response> getMyHistory() {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        UserEntity user = userRepository.findByUsernameAndIsLock(username, false)
                .orElseThrow(() -> new NoSuchElementException("로그인된 유저를 찾을 수 없습니다."));

        return donationRepository.findByUserOrderByCreatedDateDesc(user)
                .stream()
                .map(DonationDTO.Response::from)
                .collect(Collectors.toList());
    }

    // ─── 전체 후원 현황 (공개) ──────────────────────────────────────────────────
    @Transactional(readOnly = true)
    public List<DonationDTO.Response> getPublicHistory() {
        return donationRepository.findByStatusOrderByPaidDateDesc(DonationStatus.PAID)
                .stream()
                .map(DonationDTO.Response::from)
                .collect(Collectors.toList());
    }
}
