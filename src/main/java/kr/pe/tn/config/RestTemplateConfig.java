package kr.pe.tn.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.client.RestTemplate;

@Configuration
public class RestTemplateConfig {

    /**
     * 포트원 API 호출 등 외부 HTTP 요청에 사용할 RestTemplate Bean
     */
    @Bean
    public RestTemplate restTemplate() {
        // 시간 제한이 없으면 상대 서버가 멈출 때 요청과 DB 잠금이 끝없이 붙잡힌다
        var factory = new org.springframework.http.client.SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(5_000);
        factory.setReadTimeout(60_000);
        return new RestTemplate(factory);
    }
}
