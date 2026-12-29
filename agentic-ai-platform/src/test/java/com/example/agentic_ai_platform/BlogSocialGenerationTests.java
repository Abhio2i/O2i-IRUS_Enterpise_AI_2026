package com.example.agentic_ai_platform;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.example.agentic_ai_platform.marketing.entity.MarketingBlogPost;
import com.example.agentic_ai_platform.marketing.repository.MarketingBlogPostRepository;
import com.example.agentic_ai_platform.marketing.repository.MarketingBlogSettingsRepository;
import com.example.agentic_ai_platform.marketing.repository.SeoKeywordRepository;
import com.example.agentic_ai_platform.marketing.service.AutoContextAggregatorService;
import com.example.agentic_ai_platform.marketing.service.BlogGenerationService;
import com.example.agentic_ai_platform.marketing.service.BlogImageService;
import com.example.agentic_ai_platform.marketing.service.BlogPublishingService;
import com.example.agentic_ai_platform.marketing.serviceimpl.GroqContentGenerator;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

class BlogSocialGenerationTests {

    @Test
    void generateSocialCopyWritesPlainLinkedInRedditAndWhatsAppFromBlogAndIncludesCoverInExtensionJob() throws Exception {
        GroqContentGenerator groq = mock(GroqContentGenerator.class);
        ObjectMapper mapper = new ObjectMapper();
        when(groq.generateStructuredJson(anyString(), anyString())).thenReturn(mapper.readTree("""
                {
                  "linkedinCopy": "**Key Takeaways**\\n1. Drones cut inspection time in half.\\n#Drones #UAV",
                  "redditTitle": "How autonomous UAV inspections cut turnaround time",
                  "redditCopy": "We documented how autonomous drone workflows replace manual tower climbs.",
                  "whatsappCopy": "*Autonomous Drone Inspections*\\n• Cuts inspection time in half."
                }
                """));

        BlogPublishingService publishingService = new BlogPublishingService(
                mapper,
                mock(MarketingBlogPostRepository.class),
                "http://86.48.20.60:9095"
        );

        BlogGenerationService gen = new BlogGenerationService(
                mock(AutoContextAggregatorService.class),
                mock(SeoKeywordRepository.class),
                mock(MarketingBlogPostRepository.class),
                mock(MarketingBlogSettingsRepository.class),
                groq,
                publishingService,
                mock(BlogImageService.class)
        );

        UUID tenantId = UUID.randomUUID();
        MarketingBlogPost post = new MarketingBlogPost(
                UUID.randomUUID(),
                tenantId,
                "Autonomous Drone Inspections for Enterprise",
                "autonomous-drone-inspections",
                "<h2>Why UAVs Win</h2><p>Autonomous drone flights inspect towers safely and deliver telemetry fast.</p>"
        );
        post.setTags("Drones,UAV,Inspection");
        post.setCoverImageUrl("http://86.48.20.60:9095/api/public/blogs/autonomous-drone-inspections/cover?v=123");
        post.setPublicUrl("http://86.48.20.60:9095/api/public/blogs/autonomous-drone-inspections/view");

        gen.generateSocialCopyForPost(post, tenantId);

        assertFalse(post.getLinkedinCopy().contains("**"));
        assertTrue(post.getLinkedinCopy().contains("Key Takeaways"));
        assertEquals("How autonomous UAV inspections cut turnaround time", post.getRedditTitle());
        assertTrue(post.getWhatsappCopy().contains("*Autonomous Drone Inspections*"));

        post.setStatus("PUBLISHED");
        post.setPublishResultsJson("{\"LINKEDIN\":{\"ok\":false,\"queuedExt\":true}}");
        MarketingBlogPostRepository repo = mock(MarketingBlogPostRepository.class);
        when(repo.findAllByTenantIdOrderByCreatedAtDesc(tenantId)).thenReturn(java.util.List.of(post));

        BlogPublishingService pubWithRepo = new BlogPublishingService(mapper, repo, "http://86.48.20.60:9095");
        Map<String, Object> job = pubWithRepo.findNextExtensionJob(tenantId, null);
        assertEquals(Boolean.TRUE, job.get("hasJob"));
        assertEquals("http://86.48.20.60:9095/api/public/blogs/autonomous-drone-inspections/cover?v=123", job.get("coverImageUrl"));
    }
}
