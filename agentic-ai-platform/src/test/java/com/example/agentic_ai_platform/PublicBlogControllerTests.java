package com.example.agentic_ai_platform;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.example.agentic_ai_platform.marketing.controller.PublicBlogController;
import com.example.agentic_ai_platform.marketing.entity.MarketingBlogPost;
import com.example.agentic_ai_platform.marketing.repository.MarketingBlogPostRepository;
import com.example.agentic_ai_platform.marketing.service.BlogPublishingService;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.ResponseEntity;
import tools.jackson.databind.ObjectMapper;

class PublicBlogControllerTests {

    @Test
    void portalAndSinglePostRenderCleanlyAndStripScripts() {
        MarketingBlogPostRepository repo = mock(MarketingBlogPostRepository.class);
        BlogPublishingService pubService = new BlogPublishingService(
                new ObjectMapper(), repo, "http://localhost:9095");

        MarketingBlogPost post = new MarketingBlogPost(
                UUID.randomUUID(),
                UUID.randomUUID(),
                "Enterprise AI Workflows 100% Guide",
                "enterprise-ai-guide",
                "<h2>Intro</h2><p>Hello world</p><script>alert(1)</script><img src=x onerror=\"alert(2)\">"
        );
        post.setMetaDescription("Practical overview of autonomous AI.");
        post.setTags("AI, Automation");
        post.setStatus("PUBLISHED");
        post.setPublishedAt(Instant.now());

        when(repo.findByStatusInOrderByPublishedAtDesc(List.of("PUBLISHED", "PARTIAL")))
                .thenReturn(List.of(post));
        when(repo.findBySlugAndStatusIn("enterprise-ai-guide", List.of("PUBLISHED", "PARTIAL")))
                .thenReturn(Optional.of(post));

        PublicBlogController controller = new PublicBlogController(repo, pubService);

        ResponseEntity<String> portalResp = controller.publicBlogPortal();
        assertEquals(200, portalResp.getStatusCode().value());
        assertTrue(portalResp.getBody().contains("Enterprise AI Workflows 100% Guide"));

        ResponseEntity<String> postResp = controller.viewHtmlPage("enterprise-ai-guide");
        assertEquals(200, postResp.getStatusCode().value());
        assertTrue(postResp.getBody().contains("<h2>Intro</h2>"));
        assertFalse(postResp.getBody().contains("<script>alert(1)</script>"));
        assertFalse(postResp.getBody().contains("onerror="));
    }
}
