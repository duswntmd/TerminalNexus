package kr.pe.tn.api;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** 파일 보기·내려받기: 업로드 폴더 밖 차단, 위험한 형식은 내려받기로, Range(영상 넘기기) 지원 */
@SpringBootTest
@AutoConfigureMockMvc
class UploadControllerTest {

    static final Path dir;
    static {
        try { dir = Files.createTempDirectory("tn-upload-test"); } catch (IOException e) { throw new IllegalStateException(e); }
    }

    @DynamicPropertySource
    static void uploadPath(DynamicPropertyRegistry r) {
        r.add("org.zerock.upload.path", () -> dir.toString());
    }

    @BeforeAll
    static void files() throws IOException {
        Path day = Files.createDirectories(dir.resolve("2026/12/13"));
        Files.write(day.resolve("aaa_clip.mp4"), "0123456789".getBytes(StandardCharsets.UTF_8));
        Files.writeString(day.resolve("bbb_page.html"), "<script>alert(1)</script>");
        Files.writeString(day.resolve("ccc_보고서.txt"), "hello");
        Files.writeString(dir.getParent().resolve("tn-outside-secret.txt"), "secret");
    }

    @Autowired MockMvc mvc;

    @Test
    void videoInlineWithRange() throws Exception {
        mvc.perform(get("/api/display").param("fileName", "2026/12/13/aaa_clip.mp4"))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Type", "video/mp4"))
                .andExpect(content().string("0123456789"));
        mvc.perform(get("/api/display").param("fileName", "2026/12/13/aaa_clip.mp4").header("Range", "bytes=2-5"))
                .andExpect(status().isPartialContent())
                .andExpect(header().string("Content-Range", "bytes 2-5/10"))
                .andExpect(content().string("2345"));
        mvc.perform(get("/api/display").param("fileName", "2026/12/13/aaa_clip.mp4").header("Range", "bytes=-3"))
                .andExpect(status().isPartialContent())
                .andExpect(content().string("789"));
        mvc.perform(get("/api/display").param("fileName", "2026/12/13/aaa_clip.mp4").header("Range", "bytes=50-60"))
                .andExpect(status().isRequestedRangeNotSatisfiable());
    }

    @Test
    void htmlIsNeverRendered() throws Exception {
        mvc.perform(get("/api/display").param("fileName", "2026/12/13/bbb_page.html"))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Type", "application/octet-stream"))
                .andExpect(header().string("Content-Disposition", containsString("attachment")))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("Content-Security-Policy", containsString("sandbox")));
    }

    @Test
    void downloadUsesOriginalName() throws Exception {
        mvc.perform(get("/api/download").param("fileName", "2026/12/13/ccc_보고서.txt"))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Disposition", containsString("filename*=UTF-8''%EB%B3%B4%EA%B3%A0%EC%84%9C.txt")))
                .andExpect(content().string("hello"));
    }

    @Test
    void outsideUploadFolderIsBlocked() throws Exception {
        for (String bad : new String[]{"../tn-outside-secret.txt", "..%2Ftn-outside-secret.txt", "2026/../../tn-outside-secret.txt", "", "2026"}) {
            mvc.perform(get("/api/display").param("fileName", bad)).andExpect(status().isNotFound());
            mvc.perform(get("/api/download").param("fileName", bad)).andExpect(status().isNotFound());
        }
        mvc.perform(get("/api/display")).andExpect(status().isNotFound());
    }
}
