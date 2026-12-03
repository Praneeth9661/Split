package com.splittracker.expense;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.ANY)
class AuthSecurityIntegrationTest {
    private static final String PASSWORD = "CorrectHorseBattery123";
    private static final String FIRST_EMAIL = "first@example.com";
    private static final String SECOND_EMAIL = "second@example.com";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void accountsCanOnlyAccessTheirOwnSplitsAndIncome() throws Exception {
        mockMvc.perform(get("/api/splits")).andExpect(status().isUnauthorized());

        CsrfState firstCsrf = newCsrfState(null);
        register(FIRST_EMAIL, "First User", firstCsrf);
        Session firstSession = login(FIRST_EMAIL, firstCsrf);

        MvcResult splitResult = mockMvc.perform(post("/api/splits")
                        .session(firstSession.session())
                        .cookie(firstSession.csrf())
                        .header("X-XSRF-TOKEN", firstSession.token())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"My trip"}
                                """))
                .andExpect(status().isOk())
                .andReturn();
        long splitId = objectMapper.readTree(splitResult.getResponse().getContentAsString()).get("id").asLong();

        mockMvc.perform(post("/api/expenses")
                        .session(firstSession.session())
                        .cookie(firstSession.csrf())
                        .header("X-XSRF-TOKEN", firstSession.token())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"title":"Dinner","amount":300,"paidBy":"First User","participants":["First User","Ravi"],"expenseDate":"2026-11-30","splitId":%d}
                                """.formatted(splitId)))
                .andExpect(status().isOk());

        mockMvc.perform(put("/api/income")
                        .session(firstSession.session())
                        .cookie(firstSession.csrf())
                        .header("X-XSRF-TOKEN", firstSession.token())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"month":"2026-11","amount":50000}
                                """))
                .andExpect(status().isOk());

        CsrfState secondCsrf = newCsrfState(null);
        register(SECOND_EMAIL, "Second User", secondCsrf);
        Session secondSession = login(SECOND_EMAIL, secondCsrf);

        mockMvc.perform(get("/api/splits").session(secondSession.session()))
                .andExpect(status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$").isEmpty());
        mockMvc.perform(get("/api/expenses").param("splitId", String.valueOf(splitId)).session(secondSession.session()))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/income").param("month", "2026-11").session(secondSession.session()))
                .andExpect(status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.configured").value(false));
    }

    private void register(String email, String name, CsrfState csrf) throws Exception {
        mockMvc.perform(post("/api/auth/register")
                        .cookie(csrf.cookie())
                        .header("X-XSRF-TOKEN", csrf.token())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new AuthController.RegisterRequest(name, email, PASSWORD))))
                .andExpect(status().isCreated());
    }

    private Session login(String email, CsrfState csrf) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .cookie(csrf.cookie())
                        .header("X-XSRF-TOKEN", csrf.token())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new AuthController.LoginRequest(email, PASSWORD))))
                .andExpect(status().isOk())
                .andReturn();
        MockHttpSession session = (MockHttpSession) result.getRequest().getSession(false);
        jakarta.servlet.http.Cookie csrfCookie = result.getResponse().getCookie("XSRF-TOKEN");
        if (csrfCookie == null) csrfCookie = csrf.cookie();
        assertThat(session).isNotNull();
        return new Session(session, csrfCookie, csrf.token());
    }

    private CsrfState newCsrfState(MockHttpSession session) throws Exception {
        var request = get("/api/auth/csrf");
        if (session != null) request.session(session);
        MvcResult result = mockMvc.perform(request).andExpect(status().isOk()).andReturn();
        JsonNode response = objectMapper.readTree(result.getResponse().getContentAsString());
        jakarta.servlet.http.Cookie cookie = result.getResponse().getCookie("XSRF-TOKEN");
        assertThat(cookie).isNotNull();
        return new CsrfState(cookie, response.get("token").asText());
    }

    private record CsrfState(jakarta.servlet.http.Cookie cookie, String token) {}
    private record Session(MockHttpSession session, jakarta.servlet.http.Cookie csrf, String token) {}
}
