package kr.pe.tn.api;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** 업로드 여유 공간 판정 */
class UploadGuardTest {

    private static final long GB = 1024L * 1024 * 1024;

    @Test
    void keepsMinimumFreeSpace() {
        assertTrue(UploadController.enoughSpace(10 * GB, 1 * GB), "10G 남았을 때 1G 는 됨");
        assertTrue(UploadController.enoughSpace(3 * GB, 1 * GB), "올린 뒤 딱 2G 남으면 됨");
        assertFalse(UploadController.enoughSpace(3 * GB, 1 * GB + 1), "올린 뒤 2G 아래면 거절");
        assertFalse(UploadController.enoughSpace(1 * GB, 0), "이미 2G 아래면 작은 파일도 거절");
    }
}
