package com.example.agentic_ai_platform;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.example.agentic_ai_platform.marketing.entity.LeadScraperConfig;
import com.example.agentic_ai_platform.marketing.entity.MarketingLead;
import com.example.agentic_ai_platform.marketing.entity.MarketingLeadCategory;
import com.example.agentic_ai_platform.marketing.entity.MarketingLeadChannel;
import com.example.agentic_ai_platform.marketing.entity.ScrapedLead;
import com.example.agentic_ai_platform.marketing.repository.LeadScraperConfigRepository;
import com.example.agentic_ai_platform.marketing.repository.MarketingLeadCategoryRepository;
import com.example.agentic_ai_platform.marketing.repository.MarketingLeadChannelRepository;
import com.example.agentic_ai_platform.marketing.repository.MarketingLeadRepository;
import com.example.agentic_ai_platform.marketing.repository.ScrapedLeadRepository;
import com.example.agentic_ai_platform.marketing.service.TenantMailService;
import com.example.agentic_ai_platform.marketing.service.TorontoLeadScraperService;
import com.example.agentic_ai_platform.marketing.serviceimpl.GroqContentGenerator;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

class DroneLeadScraperTests {

    @Test
    void droneWorkspaceConfigDefaultsAndCrmPushUseDroneTracksAndCategories() {
        ScrapedLeadRepository scrapedRepo = mock(ScrapedLeadRepository.class);
        LeadScraperConfigRepository configRepo = mock(LeadScraperConfigRepository.class);
        MarketingLeadRepository leadRepo = mock(MarketingLeadRepository.class);
        MarketingLeadCategoryRepository categoryRepo = mock(MarketingLeadCategoryRepository.class);
        MarketingLeadChannelRepository channelRepo = mock(MarketingLeadChannelRepository.class);
        TenantMailService mailService = mock(TenantMailService.class);
        GroqContentGenerator groq = mock(GroqContentGenerator.class);

        when(configRepo.findById(TorontoLeadScraperService.O2I_DRONE_TENANT_ID)).thenReturn(Optional.empty());
        when(configRepo.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(categoryRepo.findAllByTenantIdOrderByCreatedAtAsc(any())).thenReturn(List.of());
        when(categoryRepo.save(any())).thenAnswer(inv -> inv.getArgument(0, MarketingLeadCategory.class));
        when(channelRepo.findAllByTenantIdOrderByCreatedAtAsc(any())).thenReturn(List.of());
        when(channelRepo.save(any())).thenAnswer(inv -> inv.getArgument(0, MarketingLeadChannel.class));
        when(leadRepo.save(any())).thenAnswer(inv -> inv.getArgument(0, MarketingLead.class));
        when(scrapedRepo.save(any())).thenAnswer(inv -> inv.getArgument(0, ScrapedLead.class));

        TorontoLeadScraperService svc = new TorontoLeadScraperService(
                scrapedRepo,
                configRepo,
                leadRepo,
                categoryRepo,
                channelRepo,
                mailService,
                groq,
                new ObjectMapper()
        );

        assertTrue(TorontoLeadScraperService.isDroneTenant(TorontoLeadScraperService.O2I_DRONE_TENANT_ID));
        assertFalse(TorontoLeadScraperService.isK12Tenant(TorontoLeadScraperService.O2I_DRONE_TENANT_ID));
        assertEquals("O2I_DRONE", TorontoLeadScraperService.scraperModeForTenant(TorontoLeadScraperService.O2I_DRONE_TENANT_ID));

        LeadScraperConfig cfg = svc.getOrCreateConfig(TorontoLeadScraperService.O2I_DRONE_TENANT_ID);
        assertTrue(cfg.getBhkTypes().contains("SURVEILLANCE_UAV"));
        assertTrue(cfg.getBhkTypes().contains("INDUSTRIAL_INSPECTION"));
        assertTrue(cfg.getBhkTypes().contains("MAPPING_LIDAR"));
        assertTrue(cfg.getBhkTypes().contains("AGRI_DRONE"));
        assertTrue(cfg.getSubreddits().contains("CommercialDrones"));

        ScrapedLead sl = new ScrapedLead(
                UUID.randomUUID(),
                TorontoLeadScraperService.O2I_DRONE_TENANT_ID,
                "drone:sample-1",
                "LinkedIn Profile",
                "Solar EPC firm seeking thermal inspection drone fleet"
        );
        sl.setAuthorName("Vikram Mehta");
        sl.setCity("Bengaluru, India");
        sl.setBhkType("INDUSTRIAL_INSPECTION");
        sl.setIntentType("ENTERPRISE");
        sl.setUrgencyScore(84);
        sl.setStatus("HOT");

        MarketingLead crmLead = svc.pushToCrm(sl);
        assertNotNull(crmLead);
        assertEquals("Drone - Industrial & Infrastructure Inspection", crmLead.getCategoryName());
        assertEquals("ENTERPRISE Lead", crmLead.getDesignation());
        assertTrue(sl.isSavedToCrm());

        when(scrapedRepo.findByIdAndTenantId(sl.getId(), TorontoLeadScraperService.O2I_DRONE_TENANT_ID))
                .thenReturn(Optional.of(sl));
        when(groq.generateStructuredJson(anyString(), anyString()))
                .thenThrow(new RuntimeException("Simulated offline test"));

        ScrapedLead drafted = svc.updateOrRegenerateDraft(
                TorontoLeadScraperService.O2I_DRONE_TENANT_ID,
                sl.getId(),
                null,
                true
        );
        assertTrue(drafted.getOutreachDraft().contains("O2i-Drone"));
    }
}
