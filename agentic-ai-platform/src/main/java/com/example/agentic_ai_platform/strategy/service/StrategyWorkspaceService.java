package com.example.agentic_ai_platform.strategy.service;

import com.example.agentic_ai_platform.auth.entity.Tenant;
import com.example.agentic_ai_platform.auth.repository.TenantRepository;
import com.example.agentic_ai_platform.marketing.entity.MarketingBlogPost;
import com.example.agentic_ai_platform.marketing.entity.MarketingLead;
import com.example.agentic_ai_platform.marketing.entity.ScrapedLead;
import com.example.agentic_ai_platform.marketing.repository.MarketingBlogPostRepository;
import com.example.agentic_ai_platform.marketing.repository.MarketingLeadRepository;
import com.example.agentic_ai_platform.marketing.repository.ScrapedLeadRepository;
import com.example.agentic_ai_platform.marketing.serviceimpl.GroqContentGenerator;
import com.example.agentic_ai_platform.strategy.entity.StrategyActionPlan;
import com.example.agentic_ai_platform.strategy.entity.StrategyGoal;
import com.example.agentic_ai_platform.strategy.entity.StrategyGoalTarget;
import com.example.agentic_ai_platform.strategy.repository.StrategyActionPlanRepository;
import com.example.agentic_ai_platform.strategy.repository.StrategyGoalRepository;
import com.example.agentic_ai_platform.strategy.repository.StrategyGoalTargetRepository;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Multi-tenant service managing Goals, Live-Tracked Targets, and Action Plans
 * strictly isolated per tenant_id, with automatic live metric calculation and Groq AI planning.
 */
@Service
public class StrategyWorkspaceService {

    private final StrategyGoalRepository goalRepo;
    private final StrategyGoalTargetRepository targetRepo;
    private final StrategyActionPlanRepository planRepo;
    private final MarketingLeadRepository crmLeadRepo;
    private final ScrapedLeadRepository scrapedLeadRepo;
    private final MarketingBlogPostRepository blogRepo;
    private final TenantRepository tenantRepo;
    private final GroqContentGenerator groq;
    private final ObjectMapper objectMapper;

    public StrategyWorkspaceService(
            StrategyGoalRepository goalRepo,
            StrategyGoalTargetRepository targetRepo,
            StrategyActionPlanRepository planRepo,
            MarketingLeadRepository crmLeadRepo,
            ScrapedLeadRepository scrapedLeadRepo,
            MarketingBlogPostRepository blogRepo,
            TenantRepository tenantRepo,
            GroqContentGenerator groq,
            ObjectMapper objectMapper) {
        this.goalRepo = goalRepo;
        this.targetRepo = targetRepo;
        this.planRepo = planRepo;
        this.crmLeadRepo = crmLeadRepo;
        this.scrapedLeadRepo = scrapedLeadRepo;
        this.blogRepo = blogRepo;
        this.tenantRepo = tenantRepo;
        this.groq = groq;
        this.objectMapper = objectMapper;
    }

    public Map<String, Object> getOverview(UUID tenantId) {
        Map<String, Double> liveMetrics = computeLiveMetrics(tenantId);
        List<StrategyGoal> goals = goalRepo.findAllByTenantIdOrderByCreatedAtDesc(tenantId);
        List<StrategyGoalTarget> allTargets = targetRepo.findAllByTenantIdOrderByCreatedAtAsc(tenantId);
        List<StrategyActionPlan> plans = planRepo.findAllByTenantIdOrderByCreatedAtDesc(tenantId);

        Map<UUID, List<StrategyGoalTarget>> targetsByGoal = new LinkedHashMap<>();
        for (StrategyGoalTarget t : allTargets) {
            targetsByGoal.computeIfAbsent(t.getGoalId(), k -> new ArrayList<>()).add(t);
        }

        Map<UUID, String> goalTitleById = new LinkedHashMap<>();
        for (StrategyGoal g : goals) {
            goalTitleById.put(g.getId(), g.getTitle());
        }

        List<Map<String, Object>> goalDtos = goals.stream()
                .map(g -> toGoalDto(g, targetsByGoal.getOrDefault(g.getId(), List.of()), liveMetrics))
                .toList();
        List<Map<String, Object>> planDtos = plans.stream()
                .map(p -> toPlanDto(p, goalTitleById))
                .toList();

        Tenant t = tenantRepo.findById(tenantId).orElse(null);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("workspaceName", t != null ? t.getName() : "Workspace");
        out.put("workspaceSlug", t != null && t.getSlug() != null ? t.getSlug() : "");
        out.put("liveMetrics", liveMetrics);
        out.put("goals", goalDtos);
        out.put("actionPlans", planDtos);
        return out;
    }

    @Transactional
    public Map<String, Object> createGoal(UUID tenantId, Map<String, Object> body) {
        String title = str(body.get("title"));
        if (title.isBlank()) throw new IllegalArgumentException("Goal title is required");

        StrategyGoal g = new StrategyGoal(UUID.randomUUID(), tenantId, title);
        if (hasText(body.get("pillar"))) g.setPillar(str(body.get("pillar")));
        if (hasText(body.get("description"))) g.setDescription(str(body.get("description")));
        if (hasText(body.get("ownerName"))) g.setOwnerName(str(body.get("ownerName")));
        if (hasText(body.get("startDate"))) g.setStartDate(str(body.get("startDate")));
        if (hasText(body.get("targetDate"))) g.setTargetDate(str(body.get("targetDate")));
        if (hasText(body.get("budget"))) g.setBudget(str(body.get("budget")));
        if (hasText(body.get("priority"))) g.setPriority(str(body.get("priority")).toUpperCase(Locale.ROOT));
        if (hasText(body.get("status"))) g.setStatus(str(body.get("status")).toUpperCase(Locale.ROOT));
        g.setUpdatedAt(Instant.now());
        goalRepo.save(g);

        List<StrategyGoalTarget> createdTargets = new ArrayList<>();
        Object rawTargets = body.get("targets");
        if (rawTargets instanceof List<?> list) {
            for (Object item : list) {
                if (item instanceof Map<?, ?> m) {
                    String metricName = str(m.get("metricName"));
                    if (metricName.isBlank()) continue;
                    createdTargets.add(targetRepo.save(buildTargetEntity(g.getId(), tenantId, m)));
                }
            }
        }
        return toGoalDto(g, createdTargets, computeLiveMetrics(tenantId));
    }

    @Transactional
    public Map<String, Object> updateGoal(UUID tenantId, UUID goalId, Map<String, Object> body) {
        StrategyGoal g = goalRepo.findByIdAndTenantId(goalId, tenantId)
                .orElseThrow(() -> new IllegalArgumentException("Goal not found"));
        if (hasText(body.get("title"))) g.setTitle(str(body.get("title")));
        if (hasText(body.get("pillar"))) g.setPillar(str(body.get("pillar")));
        if (body.containsKey("description")) g.setDescription(str(body.get("description")));
        if (body.containsKey("ownerName")) g.setOwnerName(str(body.get("ownerName")));
        if (body.containsKey("startDate")) g.setStartDate(str(body.get("startDate")));
        if (body.containsKey("targetDate")) g.setTargetDate(str(body.get("targetDate")));
        if (body.containsKey("budget")) g.setBudget(str(body.get("budget")));
        if (hasText(body.get("priority"))) g.setPriority(str(body.get("priority")).toUpperCase(Locale.ROOT));
        if (hasText(body.get("status"))) g.setStatus(str(body.get("status")).toUpperCase(Locale.ROOT));
        g.setUpdatedAt(Instant.now());
        goalRepo.save(g);

        List<StrategyGoalTarget> targets = targetRepo.findAllByGoalIdAndTenantIdOrderByCreatedAtAsc(goalId, tenantId);
        return toGoalDto(g, targets, computeLiveMetrics(tenantId));
    }

    @Transactional
    public void deleteGoal(UUID tenantId, UUID goalId) {
        StrategyGoal g = goalRepo.findByIdAndTenantId(goalId, tenantId)
                .orElseThrow(() -> new IllegalArgumentException("Goal not found"));
        targetRepo.deleteAllByGoalIdAndTenantId(goalId, tenantId);
        goalRepo.delete(g);
    }

    @Transactional
    public Map<String, Object> addTarget(UUID tenantId, UUID goalId, Map<String, Object> body) {
        goalRepo.findByIdAndTenantId(goalId, tenantId)
                .orElseThrow(() -> new IllegalArgumentException("Goal not found"));
        String metricName = str(body.get("metricName"));
        if (metricName.isBlank()) throw new IllegalArgumentException("Target metric name is required");
        StrategyGoalTarget saved = targetRepo.save(buildTargetEntity(goalId, tenantId, body));
        return toTargetDto(saved, computeLiveMetrics(tenantId));
    }

    @Transactional
    public Map<String, Object> updateTarget(UUID tenantId, UUID targetId, Map<String, Object> body) {
        StrategyGoalTarget t = targetRepo.findByIdAndTenantId(targetId, tenantId)
                .orElseThrow(() -> new IllegalArgumentException("Target not found"));
        if (hasText(body.get("metricName"))) t.setMetricName(str(body.get("metricName")));
        if (body.get("targetValue") != null) t.setTargetValue(Math.max(1, num(body.get("targetValue"), t.getTargetValue())));
        if (body.get("currentValue") != null) t.setCurrentValue(Math.max(0, num(body.get("currentValue"), t.getCurrentValue())));
        if (hasText(body.get("unit"))) t.setUnit(str(body.get("unit")));
        if (hasText(body.get("metricSource"))) t.setMetricSource(normalizeMetricSource(str(body.get("metricSource"))));
        if (body.containsKey("deadline")) t.setDeadline(str(body.get("deadline")));
        StrategyGoalTarget saved = targetRepo.save(t);
        return toTargetDto(saved, computeLiveMetrics(tenantId));
    }

    @Transactional
    public void deleteTarget(UUID tenantId, UUID targetId) {
        targetRepo.findByIdAndTenantId(targetId, tenantId).ifPresent(targetRepo::delete);
    }

    @Transactional
    public Map<String, Object> createActionPlan(UUID tenantId, Map<String, Object> body) {
        String title = str(body.get("title"));
        if (title.isBlank()) throw new IllegalArgumentException("Action plan title is required");

        StrategyActionPlan p = new StrategyActionPlan(UUID.randomUUID(), tenantId, title);
        applyPlanFields(p, body, tenantId);
        p.setUpdatedAt(Instant.now());
        StrategyActionPlan saved = planRepo.save(p);
        return toPlanDto(saved, loadGoalTitleMap(tenantId));
    }

    @Transactional
    public Map<String, Object> updateActionPlan(UUID tenantId, UUID planId, Map<String, Object> body) {
        StrategyActionPlan p = planRepo.findByIdAndTenantId(planId, tenantId)
                .orElseThrow(() -> new IllegalArgumentException("Action plan not found"));
        applyPlanFields(p, body, tenantId);
        p.setUpdatedAt(Instant.now());
        StrategyActionPlan saved = planRepo.save(p);
        return toPlanDto(saved, loadGoalTitleMap(tenantId));
    }

    @Transactional
    public void deleteActionPlan(UUID tenantId, UUID planId) {
        planRepo.findByIdAndTenantId(planId, tenantId).ifPresent(planRepo::delete);
    }

    @Transactional
    public Map<String, Object> generateWithAi(UUID tenantId, String userObjective) {
        Tenant t = tenantRepo.findById(tenantId).orElse(null);
        String wsName = t != null ? t.getName() : "Workspace";
        String wsDesc = t != null && t.getBrandSubtitle() != null ? t.getBrandSubtitle() : "Marketing & Growth";
        String objective = (userObjective != null && !userObjective.isBlank())
                ? userObjective.trim()
                : ("Grow qualified leads, outreach conversions, and published content for " + wsName);

        String sys = "You are a business growth & marketing strategist designing a Goal, measurable numeric Targets, and a tactical Plan of Action specifically for the workspace \""
                + wsName + "\" (" + wsDesc + "). "
                + "Available live auto-metrics on this website: AUTO_CRM_TOTAL_LEADS, AUTO_CRM_HOT_LEADS, AUTO_CRM_WON_DEALS, AUTO_CRM_BUY_LEADS, AUTO_CRM_RENT_LEADS, AUTO_SCRAPED_BUY, AUTO_SCRAPED_RENT, AUTO_BLOGS_PUBLISHED, MANUAL. "
                + "Available linked modules: marketing.leads, marketing.scraper, marketing.studio, marketing.linkedin, marketing.blogStudio, marketing.proposals. "
                + "Return ONLY JSON: {\"goal\":{\"title\":\"...\",\"pillar\":\"Revenue & Sales|Lead Generation|Outreach & Conversions|Brand & Content|Operations\",\"description\":\"...\",\"ownerName\":\"...\",\"priority\":\"HIGH|CRITICAL\",\"targetDate\":\"2027-03-31\",\"budget\":\"...\"},"
                + "\"targets\":[{\"metricName\":\"...\",\"targetValue\":50,\"unit\":\"Leads|Deals|Blogs|Bookings\",\"metricSource\":\"AUTO_... or MANUAL\",\"deadline\":\"Q1 2027\"}],"
                + "\"actionPlan\":{\"title\":\"...\",\"stream\":\"Lead Generation|Outreach & Sales|Content & SEO|Proposals & Closing\",\"priority\":\"HIGH|CRITICAL\",\"leadOwner\":\"...\",\"kpi\":\"...\",\"linkedModule\":\"marketing.leads|marketing.scraper|marketing.blogStudio|marketing.studio|marketing.linkedin|marketing.proposals\",\"steps\":[{\"step\":\"...\",\"dueDate\":\"2027-01-15\",\"assignee\":\"...\"}]}}.";

        JsonNode json = groq.generateStructuredJson(sys, "Business Objective:\n" + objective);

        String today = Instant.now().toString().substring(0, 10);
        JsonNode gNode = json.path("goal");
        StrategyGoal goal = new StrategyGoal(UUID.randomUUID(), tenantId,
                nonBlankOr(gNode.path("title").asText(""), objective));
        goal.setPillar(nonBlankOr(gNode.path("pillar").asText(""), "Revenue & Sales"));
        goal.setDescription(nonBlankOr(gNode.path("description").asText(""), objective));
        goal.setOwnerName(nonBlankOr(gNode.path("ownerName").asText(""), wsName + " Lead"));
        goal.setStartDate(today);
        goal.setTargetDate(nonBlankOr(gNode.path("targetDate").asText(""), "2027-03-31"));
        goal.setBudget(nonBlankOr(gNode.path("budget").asText(""), "$5,000"));
        goal.setPriority(nonBlankOr(gNode.path("priority").asText(""), "HIGH").toUpperCase(Locale.ROOT));
        goalRepo.save(goal);

        JsonNode tArr = json.path("targets");
        if (tArr.isArray()) {
            for (JsonNode tn : tArr) {
                String mn = tn.path("metricName").asText("").trim();
                if (mn.isBlank()) continue;
                StrategyGoalTarget tgt = new StrategyGoalTarget(UUID.randomUUID(), goal.getId(), tenantId, mn);
                tgt.setTargetValue(Math.max(1, tn.path("targetValue").asDouble(25)));
                tgt.setUnit(nonBlankOr(tn.path("unit").asText(""), "Count"));
                tgt.setMetricSource(normalizeMetricSource(tn.path("metricSource").asText("MANUAL")));
                tgt.setDeadline(nonBlankOr(tn.path("deadline").asText(""), "Q1 2027"));
                targetRepo.save(tgt);
            }
        }

        JsonNode pNode = json.path("actionPlan");
        StrategyActionPlan plan = new StrategyActionPlan(UUID.randomUUID(), tenantId,
                nonBlankOr(pNode.path("title").asText(""), "Execution Plan: " + goal.getTitle()));
        plan.setGoalId(goal.getId());
        plan.setStream(nonBlankOr(pNode.path("stream").asText(""), "Lead Generation"));
        plan.setPriority(nonBlankOr(pNode.path("priority").asText(""), "HIGH").toUpperCase(Locale.ROOT));
        plan.setLeadOwner(nonBlankOr(pNode.path("leadOwner").asText(""), wsName + " Team"));
        plan.setRaciR(wsName + " Ops");
        plan.setRaciA(plan.getLeadOwner());
        plan.setRaciC("Leadership");
        plan.setRaciI("Stakeholders");
        plan.setStatus("IN_EXECUTION");
        plan.setStartDate(today);
        plan.setTargetDate(goal.getTargetDate());
        plan.setBudget(goal.getBudget());
        plan.setKpi(nonBlankOr(pNode.path("kpi").asText(""), "Complete 100% of linked targets"));
        plan.setLinkedModule(nonBlankOr(pNode.path("linkedModule").asText(""), "marketing.leads"));

        List<Map<String, Object>> stepsList = new ArrayList<>();
        JsonNode sArr = pNode.path("steps");
        if (sArr.isArray()) {
            for (JsonNode sn : sArr) {
                if (sn.isTextual()) {
                    String txt = sn.asText("").trim();
                    if (!txt.isBlank()) {
                        stepsList.add(Map.of("step", txt, "done", false, "dueDate", "", "assignee", ""));
                    }
                } else if (sn.isObject()) {
                    String txt = sn.path("step").asText("").trim();
                    if (!txt.isBlank()) {
                        stepsList.add(Map.of(
                                "step", txt,
                                "done", false,
                                "dueDate", sn.path("dueDate").asText(""),
                                "assignee", sn.path("assignee").asText("")));
                    }
                }
            }
        }
        try {
            plan.setStepsJson(objectMapper.writeValueAsString(stepsList));
        } catch (Exception ignored) {
            plan.setStepsJson("[]");
        }
        planRepo.save(plan);

        return getOverview(tenantId);
    }

    public Map<String, Double> computeLiveMetrics(UUID tenantId) {
        List<MarketingLead> crm = crmLeadRepo.findAllByTenantIdOrderByUpdatedAtDesc(tenantId);
        List<ScrapedLead> scraped = scrapedLeadRepo.findAllByTenantIdOrderByCreatedAtDesc(tenantId);
        List<MarketingBlogPost> blogs = blogRepo.findAllByTenantIdOrderByCreatedAtDesc(tenantId);

        double crmTotal = crm.size();
        double crmHot = crm.stream().filter(l -> "HOT".equalsIgnoreCase(l.getStatus())).count();
        double crmWon = crm.stream().filter(l -> "WON".equalsIgnoreCase(l.getPipeline())).count();
        double crmBuy = crm.stream().filter(l -> {
            String txt = ((l.getDesignation() != null ? l.getDesignation() : "") + " "
                    + (l.getInterest() != null ? l.getInterest() : "")).toUpperCase(Locale.ROOT);
            return txt.contains("BUY") || txt.contains("INVEST");
        }).count();
        double crmRent = crm.stream().filter(l -> {
            String txt = ((l.getDesignation() != null ? l.getDesignation() : "") + " "
                    + (l.getInterest() != null ? l.getInterest() : "")).toUpperCase(Locale.ROOT);
            return txt.contains("RENT");
        }).count();

        double scrapedTotal = scraped.size();
        double scrapedBuy = scraped.stream().filter(s -> "BUY".equalsIgnoreCase(s.getIntentType()) || "INVEST".equalsIgnoreCase(s.getIntentType())).count();
        double scrapedRent = scraped.stream().filter(s -> "RENT".equalsIgnoreCase(s.getIntentType())).count();
        double blogsLive = blogs.stream().filter(b -> "PUBLISHED".equalsIgnoreCase(b.getStatus()) || "PARTIAL".equalsIgnoreCase(b.getStatus())).count();

        Map<String, Double> m = new LinkedHashMap<>();
        m.put("AUTO_CRM_TOTAL_LEADS", crmTotal);
        m.put("AUTO_CRM_HOT_LEADS", crmHot);
        m.put("AUTO_CRM_WON_DEALS", crmWon);
        m.put("AUTO_CRM_BUY_LEADS", crmBuy);
        m.put("AUTO_CRM_RENT_LEADS", crmRent);
        m.put("AUTO_SCRAPED_TOTAL", scrapedTotal);
        m.put("AUTO_SCRAPED_BUY", scrapedBuy);
        m.put("AUTO_SCRAPED_RENT", scrapedRent);
        m.put("AUTO_BLOGS_PUBLISHED", blogsLive);
        return m;
    }

    private StrategyGoalTarget buildTargetEntity(UUID goalId, UUID tenantId, Map<?, ?> m) {
        StrategyGoalTarget t = new StrategyGoalTarget(UUID.randomUUID(), goalId, tenantId, str(m.get("metricName")));
        t.setTargetValue(Math.max(1, num(m.get("targetValue"), 50)));
        t.setCurrentValue(Math.max(0, num(m.get("currentValue"), 0)));
        if (hasText(m.get("unit"))) t.setUnit(str(m.get("unit")));
        t.setMetricSource(normalizeMetricSource(str(m.get("metricSource"))));
        if (hasText(m.get("deadline"))) t.setDeadline(str(m.get("deadline")));
        return t;
    }

    private void applyPlanFields(StrategyActionPlan p, Map<String, Object> body, UUID tenantId) {
        if (hasText(body.get("title"))) p.setTitle(str(body.get("title")));
        if (hasText(body.get("stream"))) p.setStream(str(body.get("stream")));
        if (hasText(body.get("priority"))) p.setPriority(str(body.get("priority")).toUpperCase(Locale.ROOT));
        if (body.containsKey("leadOwner")) p.setLeadOwner(str(body.get("leadOwner")));
        if (body.containsKey("raciR")) p.setRaciR(str(body.get("raciR")));
        if (body.containsKey("raciA")) p.setRaciA(str(body.get("raciA")));
        if (body.containsKey("raciC")) p.setRaciC(str(body.get("raciC")));
        if (body.containsKey("raciI")) p.setRaciI(str(body.get("raciI")));
        if (hasText(body.get("status"))) p.setStatus(str(body.get("status")).toUpperCase(Locale.ROOT));
        if (body.containsKey("startDate")) p.setStartDate(str(body.get("startDate")));
        if (body.containsKey("targetDate")) p.setTargetDate(str(body.get("targetDate")));
        if (body.containsKey("budget")) p.setBudget(str(body.get("budget")));
        if (body.containsKey("kpi")) p.setKpi(str(body.get("kpi")));
        if (body.containsKey("linkedModule")) p.setLinkedModule(str(body.get("linkedModule")));
        if (body.containsKey("goalId")) {
            String gid = str(body.get("goalId"));
            if (gid.isBlank()) {
                p.setGoalId(null);
            } else {
                UUID parsed = UUID.fromString(gid);
                goalRepo.findByIdAndTenantId(parsed, tenantId)
                        .orElseThrow(() -> new IllegalArgumentException("Goal not found in this workspace"));
                p.setGoalId(parsed);
            }
        }
        if (body.containsKey("steps") && body.get("steps") instanceof List<?>) {
            try {
                p.setStepsJson(objectMapper.writeValueAsString(body.get("steps")));
            } catch (Exception ignored) {}
        }
    }

    private Map<UUID, String> loadGoalTitleMap(UUID tenantId) {
        Map<UUID, String> map = new LinkedHashMap<>();
        for (StrategyGoal g : goalRepo.findAllByTenantIdOrderByCreatedAtDesc(tenantId)) {
            map.put(g.getId(), g.getTitle());
        }
        return map;
    }

    private Map<String, Object> toGoalDto(StrategyGoal g, List<StrategyGoalTarget> targets, Map<String, Double> liveMetrics) {
        List<Map<String, Object>> tDtos = targets.stream().map(t -> toTargetDto(t, liveMetrics)).toList();
        int avgProgress = tDtos.isEmpty() ? 0 : (int) Math.round(
                tDtos.stream().mapToInt(td -> ((Number) td.get("progress")).intValue()).average().orElse(0));

        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", g.getId().toString());
        m.put("title", g.getTitle());
        m.put("pillar", g.getPillar());
        m.put("description", g.getDescription() != null ? g.getDescription() : "");
        m.put("ownerName", g.getOwnerName() != null ? g.getOwnerName() : "");
        m.put("startDate", g.getStartDate() != null ? g.getStartDate() : "");
        m.put("targetDate", g.getTargetDate() != null ? g.getTargetDate() : "");
        m.put("budget", g.getBudget() != null ? g.getBudget() : "");
        m.put("priority", g.getPriority());
        m.put("status", g.getStatus());
        m.put("overallProgress", avgProgress);
        m.put("targets", tDtos);
        return m;
    }

    private Map<String, Object> toTargetDto(StrategyGoalTarget t, Map<String, Double> liveMetrics) {
        String src = normalizeMetricSource(t.getMetricSource());
        double current = "MANUAL".equals(src) ? t.getCurrentValue() : liveMetrics.getOrDefault(src, t.getCurrentValue());
        double target = Math.max(1, t.getTargetValue());
        int pct = (int) Math.min(100, Math.round((current / target) * 100.0));

        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", t.getId().toString());
        m.put("goalId", t.getGoalId().toString());
        m.put("metricName", t.getMetricName());
        m.put("targetValue", target);
        m.put("currentValue", current);
        m.put("unit", t.getUnit());
        m.put("metricSource", src);
        m.put("isAutoSynced", !"MANUAL".equals(src));
        m.put("progress", pct);
        m.put("deadline", t.getDeadline() != null ? t.getDeadline() : "");
        return m;
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> toPlanDto(StrategyActionPlan p, Map<UUID, String> goalTitles) {
        List<Map<String, Object>> steps = List.of();
        if (p.getStepsJson() != null && !p.getStepsJson().isBlank()) {
            try {
                steps = objectMapper.readValue(p.getStepsJson(), List.class);
            } catch (Exception ignored) {}
        }

        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", p.getId().toString());
        m.put("goalId", p.getGoalId() != null ? p.getGoalId().toString() : "");
        m.put("goalTitle", p.getGoalId() != null ? goalTitles.getOrDefault(p.getGoalId(), "") : "");
        m.put("title", p.getTitle());
        m.put("stream", p.getStream());
        m.put("priority", p.getPriority());
        m.put("leadOwner", p.getLeadOwner() != null ? p.getLeadOwner() : "");
        m.put("raciR", p.getRaciR() != null ? p.getRaciR() : "");
        m.put("raciA", p.getRaciA() != null ? p.getRaciA() : "");
        m.put("raciC", p.getRaciC() != null ? p.getRaciC() : "");
        m.put("raciI", p.getRaciI() != null ? p.getRaciI() : "");
        m.put("status", p.getStatus());
        m.put("startDate", p.getStartDate() != null ? p.getStartDate() : "");
        m.put("targetDate", p.getTargetDate() != null ? p.getTargetDate() : "");
        m.put("budget", p.getBudget() != null ? p.getBudget() : "");
        m.put("kpi", p.getKpi() != null ? p.getKpi() : "");
        m.put("linkedModule", p.getLinkedModule() != null ? p.getLinkedModule() : "");
        m.put("steps", steps);
        return m;
    }

    private static String normalizeMetricSource(String raw) {
        String s = raw != null ? raw.trim().toUpperCase(Locale.ROOT) : "MANUAL";
        return switch (s) {
            case "AUTO_CRM_TOTAL_LEADS", "AUTO_CRM_HOT_LEADS", "AUTO_CRM_WON_DEALS",
                 "AUTO_CRM_BUY_LEADS", "AUTO_CRM_RENT_LEADS",
                 "AUTO_SCRAPED_TOTAL", "AUTO_SCRAPED_BUY", "AUTO_SCRAPED_RENT",
                 "AUTO_BLOGS_PUBLISHED" -> s;
            default -> "MANUAL";
        };
    }

    private static String str(Object o) { return o == null ? "" : o.toString().trim(); }
    private static boolean hasText(Object o) { return o != null && !o.toString().isBlank(); }
    private static String nonBlankOr(String a, String fallback) { return (a != null && !a.isBlank()) ? a.trim() : fallback; }
    private static double num(Object o, double def) {
        if (o == null) return def;
        try { return Double.parseDouble(o.toString().replaceAll("[^0-9.-]", "")); }
        catch (Exception e) { return def; }
    }
}
