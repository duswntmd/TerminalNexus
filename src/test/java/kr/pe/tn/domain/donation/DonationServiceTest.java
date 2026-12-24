package kr.pe.tn.domain.donation;

import com.fasterxml.jackson.databind.ObjectMapper;
import kr.pe.tn.domain.donation.dto.PortOneDTO;
import kr.pe.tn.domain.donation.entity.Donation;
import kr.pe.tn.domain.donation.entity.DonationStatus;
import kr.pe.tn.domain.donation.repository.DonationRepository;
import kr.pe.tn.domain.donation.service.DonationService;
import kr.pe.tn.domain.donation.service.PortOneClient;
import kr.pe.tn.domain.user.repository.UserRepository;
import org.junit.jupiter.api.Test;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** 후원 웹훅·환불: PortOne 응답에 따라 상태가 맞게 바뀌는지 */
class DonationServiceTest {

    private final DonationRepository repo = mock(DonationRepository.class);
    private final PortOneClient portOne = mock(PortOneClient.class);
    private final DonationService service = new DonationService(repo, mock(UserRepository.class), portOne);
    private final ObjectMapper om = new ObjectMapper();

    private Donation donation(int amount) {
        Donation d = Donation.builder().merchantUid("donation_1_1").amount(amount).message("").build();
        when(repo.findByMerchantUidForUpdate("donation_1_1")).thenReturn(Optional.of(d));
        return d;
    }

    private PortOneDTO.PaymentResponse.PaymentData payment(String status, int amount) throws Exception {
        return om.readValue("{\"imp_uid\":\"imp_1\",\"merchant_uid\":\"donation_1_1\",\"status\":\"" + status
                + "\",\"amount\":" + amount + ",\"pay_method\":\"card\",\"pg_provider\":\"tosspay\"}", PortOneDTO.PaymentResponse.PaymentData.class);
    }

    @Test
    void 웹훅_결제완료면_PAID() throws Exception {
        Donation d = donation(5000);
        when(portOne.findPayment("donation_1_1")).thenReturn(payment("paid", 5000));
        service.webhook("donation_1_1");
        assertThat(d.getStatus()).isEqualTo(DonationStatus.PAID);
        assertThat(d.getPgProvider()).isEqualTo("tosspay");
    }

    @Test
    void 웹훅_금액이_다르면_FAILED() throws Exception {
        Donation d = donation(5000);
        when(portOne.findPayment("donation_1_1")).thenReturn(payment("paid", 100));
        service.webhook("donation_1_1");
        assertThat(d.getStatus()).isEqualTo(DonationStatus.FAILED);
    }

    @Test
    void 웹훅_콘솔에서_취소되면_CANCELLED() throws Exception {
        Donation d = donation(5000);
        d.approve("imp_1", "card", "kakaopay");
        when(portOne.findPayment("donation_1_1")).thenReturn(payment("cancelled", 5000));
        service.webhook("donation_1_1");
        assertThat(d.getStatus()).isEqualTo(DonationStatus.CANCELLED);
    }

    @Test
    void 웹훅_다른_주문번호는_무시() {
        service.webhook("cert_1_1");
        service.webhook(null);
        verifyNoInteractions(portOne);
    }

    @Test
    void 환불은_완료된_후원만() {
        Donation d = Donation.builder().merchantUid("donation_2").amount(3000).build();
        when(repo.findById(1L)).thenReturn(Optional.of(d));
        assertThatThrownBy(() -> service.adminCancel(1L, "x")).isInstanceOf(IllegalStateException.class);
        verify(portOne, never()).cancel(anyString(), anyInt(), anyString());
    }

    @Test
    void 환불하면_PortOne_취소_후_CANCELLED() {
        Donation d = Donation.builder().merchantUid("donation_3").amount(3000).build();
        d.approve("imp_3", "card", "html5_inicis");
        when(repo.findById(2L)).thenReturn(Optional.of(d));
        service.adminCancel(2L, " 중복 결제 ");
        verify(portOne).cancel("imp_3", 3000, "중복 결제");
        assertThat(d.getStatus()).isEqualTo(DonationStatus.CANCELLED);
        assertThat(d.getCancelReason()).isEqualTo("중복 결제");
    }
}
