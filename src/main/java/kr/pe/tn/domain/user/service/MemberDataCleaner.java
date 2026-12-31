package kr.pe.tn.domain.user.service;

import jakarta.persistence.EntityManager;
import kr.pe.tn.domain.cert.entity.CertOrderEntity;
import kr.pe.tn.domain.freeboard.entity.FreeBoardFile;
import kr.pe.tn.domain.freeboard.service.FreeBoardService;
import kr.pe.tn.domain.user.entity.UserEntity;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * 탈퇴할 때 회원에게 딸린 기록을 지운다. 게시판 글·댓글·좋아요는 UserEntity 의 cascade 가 맡고,
 * 나머지는 여기서 지우지 않으면 외래 키에 걸려 탈퇴가 실패한다. 회원을 가리키는 표를 새로 만들면 여기에도 더한다.
 */
@Component
public class MemberDataCleaner {

    /** user 필드로 회원을 가리키는 엔티티 */
    private static final List<String> BY_USER = List.of(
            "CertAttemptEntity", "CertWrongEntity", "CertOrderEntity",
            "LottoAlertEntity", "LottoTicketEntity",
            "StockOrderEntity", "StockTradeEntity", "StockHoldingEntity", "StockWalletEntity",
            "TypeRacerHistoryEntity", "TypeRacerRecordEntity");
    /** userId 숫자만 가진 엔티티 */
    private static final List<String> BY_ID = List.of("CertPassEntity", "LottoPrefEntity", "LearnProgressEntity");

    private final EntityManager em;
    private final FreeBoardService boards;

    public MemberDataCleaner(EntityManager em, FreeBoardService boards) {
        this.em = em;
        this.boards = boards;
    }

    public void clean(UserEntity user) {
        long paid = em.createQuery("select count(o) from CertOrderEntity o where o.user = :u and o.status = :s", Long.class)
                .setParameter("u", user).setParameter("s", CertOrderEntity.Status.PAID).getSingleResult();
        if (paid > 0) throw new IllegalArgumentException("이용권 결제 기록이 있어 바로 탈퇴할 수 없습니다. 운영자에게 문의해 주세요.");

        // 글에 붙인 실제 파일, 남의 글에 누른 좋아요·싫어요 수
        boards.deleteStoredFiles(em.createQuery("select f from FreeBoardFile f where f.freeBoard.user = :u", FreeBoardFile.class).setParameter("u", user).getResultList());
        for (String[] k : new String[][]{{"likeCount", "FreeBoardLike"}, {"dislikeCount", "FreeBoardDislike"}}) {
            em.createQuery("update FreeBoard b set b." + k[0] + " = b." + k[0] + " - 1 where b." + k[0] + " > 0 and b.id in (select l.freeBoard.id from " + k[1] + " l where l.user = :u)")
                    .setParameter("u", user).executeUpdate();
        }

        // 결제 기록은 남기고 누구인지만 지운다
        em.createQuery("update Donation d set d.user = null where d.user = :u").setParameter("u", user).executeUpdate();
        for (String e : BY_USER) em.createQuery("delete from " + e + " x where x.user = :u").setParameter("u", user).executeUpdate();
        for (String e : BY_ID) em.createQuery("delete from " + e + " x where x.userId = :id").setParameter("id", user.getId()).executeUpdate();
        em.createQuery("delete from ForgeRecordEntity x where x.username = :n").setParameter("n", user.getUsername()).executeUpdate();
        em.createQuery("delete from ChatMessageEntity x where x.senderId = :n").setParameter("n", user.getUsername()).executeUpdate();
    }
}
