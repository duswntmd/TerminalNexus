package kr.pe.tn.api;

import kr.pe.tn.domain.donation.dto.DonationDTO;
import kr.pe.tn.domain.donation.service.DonationService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class DonationController {

    private final DonationService donationService;

    /**
     * Step 1: 사전 결제 등록
     * 포트원 결제창 호출 전, 금액을 DB에 먼저 저장 (위변조 방지)
     * POST /api/donation/prepare
     */
    @PostMapping("/donation/prepare")
    public ResponseEntity<DonationDTO.Response> prepare(
            @RequestBody DonationDTO.PrepareRequest request) {
        return ResponseEntity.status(201).body(donationService.prepare(request));
    }

    /**
     * Step 2: 결제 서버 검증
     * 포트원 결제 완료 후 imp_uid로 서버에서 금액 검증
     * POST /api/donation/verify
     */
    @PostMapping("/donation/verify")
    public ResponseEntity<DonationDTO.Response> verify(
            @RequestBody DonationDTO.VerifyRequest request) {
        return ResponseEntity.ok(donationService.verify(request));
    }

    /**
     * PortOne 웹훅 (로그인 없이, SecurityConfig permitAll). PortOne 콘솔 > 결제 연동 > 웹훅 주소에
     * https://tnhub.kr/api/donation/webhook 을 넣는다. 받은 값은 주문번호로만 쓰고 결제 상태는 서버가 PortOne 에 다시 묻는다
     */
    @PostMapping("/donation/webhook")
    public ResponseEntity<Void> webhook(@RequestBody(required = false) java.util.Map<String, Object> body) {
        Object uid = body == null ? null : body.get("merchant_uid");
        donationService.webhook(uid instanceof String s ? s : null);
        return ResponseEntity.ok().build();
    }

    /** 관리자: 최근 후원 목록 */
    @GetMapping("/admin/donations")
    public ResponseEntity<List<DonationDTO.Response>> adminList() {
        return ResponseEntity.ok(donationService.adminList());
    }

    /** 관리자: 전액 환불 {reason} */
    @PostMapping("/admin/donations/{id}/cancel")
    public ResponseEntity<DonationDTO.Response> adminCancel(@PathVariable Long id, @RequestBody(required = false) java.util.Map<String, String> body) {
        return ResponseEntity.ok(donationService.adminCancel(id, body == null ? null : body.get("reason")));
    }

    /**
     * 내 후원 내역 조회
     * GET /api/donation/my
     */
    @GetMapping("/donation/my")
    public ResponseEntity<List<DonationDTO.Response>> getMyHistory() {
        return ResponseEntity.ok(donationService.getMyHistory());
    }

    /**
     * 전체 후원 현황 (공개) - 최근 완료된 후원 목록
     * GET /api/donation/public
     */
    @GetMapping("/donation/public")
    public ResponseEntity<List<DonationDTO.Response>> getPublicHistory() {
        return ResponseEntity.ok(donationService.getPublicHistory());
    }
}
