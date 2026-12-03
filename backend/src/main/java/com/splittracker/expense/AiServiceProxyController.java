package com.splittracker.expense;

import jakarta.servlet.http.HttpServletRequest;
import java.net.URI;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestTemplate;

/** Routes authenticated browser AI requests through Spring Boot to the Python ML service. */
@RestController
public class AiServiceProxyController {
    private final RestTemplate restTemplate;
    private final String aiServiceUrl;

    public AiServiceProxyController(
            RestTemplate restTemplate,
            @Value("${split.ai-service.url:http://localhost:8000}") String aiServiceUrl) {
        this.restTemplate = restTemplate;
        this.aiServiceUrl = aiServiceUrl.replaceAll("/+$", "");
    }

    @RequestMapping(value = "/api/ai/**", method = {RequestMethod.GET, RequestMethod.POST})
    public ResponseEntity<byte[]> proxy(
            HttpServletRequest request,
            @RequestBody(required = false) byte[] body) {
        String path = request.getRequestURI();
        String query = request.getQueryString();
        URI target = URI.create(aiServiceUrl + path + (query == null ? "" : "?" + query));

        HttpHeaders headers = new HttpHeaders();
        String cookie = request.getHeader(HttpHeaders.COOKIE);
        if (cookie != null && !cookie.isBlank()) headers.set(HttpHeaders.COOKIE, cookie);
        String contentType = request.getContentType();
        if (contentType != null) headers.setContentType(MediaType.parseMediaType(contentType));
        headers.setAccept(java.util.List.of(MediaType.APPLICATION_JSON));

        try {
            ResponseEntity<byte[]> response = restTemplate.exchange(
                    target,
                    HttpMethod.valueOf(request.getMethod()),
                    new HttpEntity<>(body, headers),
                    byte[].class);
            HttpHeaders responseHeaders = new HttpHeaders();
            MediaType responseType = response.getHeaders().getContentType();
            if (responseType != null) responseHeaders.setContentType(responseType);
            return new ResponseEntity<>(response.getBody(), responseHeaders, response.getStatusCode());
        } catch (HttpStatusCodeException ex) {
            HttpHeaders responseHeaders = new HttpHeaders();
            MediaType responseType = ex.getResponseHeaders() == null ? null : ex.getResponseHeaders().getContentType();
            if (responseType != null) responseHeaders.setContentType(responseType);
            return new ResponseEntity<>(ex.getResponseBodyAsByteArray(), responseHeaders, ex.getStatusCode());
        } catch (ResourceAccessException ex) {
            byte[] message = "{\"detail\":\"The Python AI service is unavailable. Start the ai-service on port 8000.\"}".getBytes(java.nio.charset.StandardCharsets.UTF_8);
            return ResponseEntity.status(503).contentType(MediaType.APPLICATION_JSON).body(message);
        }
    }
}
