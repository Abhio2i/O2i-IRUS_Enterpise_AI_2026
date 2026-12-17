package com.example.agentic_ai_platform.marketing.service;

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
import com.example.agentic_ai_platform.marketing.serviceimpl.GroqContentGenerator;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Option A Real Estate Lead Finder:
 * Collects live public buyer/renter intent signals from Toronto Reddit communities + SerpAPI Google search,
 * classifies 1BHK/2BHK/3BHK & Buy/Rent intent via Groq AI (+ regex fallback), and saves directly into CRM Leads.
 */
@Service
public class TorontoLeadScraperService {

    private static final Logger log = LoggerFactory.getLogger(TorontoLeadScraperService.class);

    private static final Pattern EMAIL_RX = Pattern.compile("[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}");
    private static final Pattern PHONE_RX = Pattern.compile("(?:\\+?1[-.\\s]?)?\\(?\\d{3}\\)?[-.\\s]\\d{3}[-.\\s]\\d{4}");
    private static final Pattern BUDGET_RX = Pattern.compile("\\$\\s?[0-9][0-9,]*(?:\\.[0-9]+)?\\s*[kKmM]?(?:/mo|/month)?");

    private static final List<String> TORONTO_AREAS = List.of(
            "Downtown Toronto", "North York", "Scarborough", "Etobicoke", "Mississauga",
            "Brampton", "Markham", "Vaughan", "Richmond Hill", "Yorkville", "Liberty Village",
            "Midtown", "Yonge & Eglinton", "Entertainment District", "Waterfront", "East York", "Toronto"
    );

    private record RawCandidate(
            String externalKey,
            String source,
            String sourceUrl,
            String authorName,
            String authorProfileUrl,
            String title,
            String text,
            Instant postedAt
    ) {}

    private record ClassifiedIntent(
            boolean isSeeker,
            String bhkType,
            String intentType,
            String area,
            String budget,
            int urgencyScore,
            String summary
    ) {}

    private final ScrapedLeadRepository scrapedRepo;
    private final LeadScraperConfigRepository configRepo;
    private final MarketingLeadRepository leadRepo;
    private final MarketingLeadCategoryRepository categoryRepo;
    private final MarketingLeadChannelRepository channelRepo;
    private final TenantMailService tenantMailService;
    private final GroqContentGenerator groq;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    public TorontoLeadScraperService(
            ScrapedLeadRepository scrapedRepo,
            LeadScraperConfigRepository configRepo,
            MarketingLeadRepository leadRepo,
            MarketingLeadCategoryRepository categoryRepo,
            MarketingLeadChannelRepository channelRepo,
            TenantMailService tenantMailService,
            GroqContentGenerator groq,
            ObjectMapper objectMapper) {
        this.scrapedRepo = scrapedRepo;
        this.configRepo = configRepo;
        this.leadRepo = leadRepo;
        this.categoryRepo = categoryRepo;
        this.channelRepo = channelRepo;
        this.tenantMailService = tenantMailService;
        this.groq = groq;
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(12))
                .followRedirects(HttpClient.Redirect.NORMAL)
                .build();
    }

    public LeadScraperConfig getOrCreateConfig(UUID tenantId) {
        return configRepo.findById(tenantId)
                .orElseGet(() -> configRepo.save(new LeadScraperConfig(tenantId)));
    }

    @Scheduled(fixedDelay = 3_600_000L, initialDelay = 90_000L)
    public void scheduledAutoScan() {
        Instant cutoff = Instant.now().minusSeconds(6 * 3600L);
        for (LeadScraperConfig cfg : configRepo.findByEnabledTrue()) {
            if (cfg.getLastRunAt() != null && cfg.getLastRunAt().isAfter(cutoff)) {
                continue;
            }
            try {
                scanNow(cfg.getTenantId(), null);
            } catch (Exception e) {
                log.warn("Scheduled Toronto lead scan failed for tenant {}: {}", cfg.getTenantId(), e.getMessage());
            }
        }
    }

    @Transactional
    public Map<String, Object> scanNow(UUID tenantId, Map<String, Object> overrides) {
        LeadScraperConfig cfg = getOrCreateConfig(tenantId);
        String city = overrides != null && hasText(overrides.get("city")) ? overrides.get("city").toString().trim() : cfg.getCity();
        String bhkFilterRaw = overrides != null && hasText(overrides.get("bhkTypes")) ? overrides.get("bhkTypes").toString().trim() : cfg.getBhkTypes();
        String intentFilter = overrides != null && hasText(overrides.get("intentType")) ? overrides.get("intentType").toString().trim().toUpperCase(Locale.ROOT) : cfg.getIntentType();
        String subredditsRaw = overrides != null && hasText(overrides.get("subreddits")) ? overrides.get("subreddits").toString().trim() : cfg.getSubreddits();
        String customKeywords = overrides != null && overrides.get("customKeywords") != null ? overrides.get("customKeywords").toString().trim() : safe(cfg.getCustomKeywords());
        boolean autoSave = overrides != null && overrides.get("autoSaveToCrm") != null
                ? Boolean.parseBoolean(overrides.get("autoSaveToCrm").toString())
                : cfg.isAutoSaveToCrm();

        Set<String> targetBhkSet = parseSet(bhkFilterRaw);
        List<RawCandidate> rawCandidates = new ArrayList<>();
        List<String> sourcesUsed = new ArrayList<>();

        // 1. Collect from Reddit public JSON API (Toronto housing communities)
        List<String> subs = Arrays.stream(safe(subredditsRaw).split("[,\\s]+"))
                .map(s -> s.trim().replaceFirst("^/?r/", ""))
                .filter(s -> !s.isBlank())
                .distinct()
                .limit(6)
                .toList();

        int redditFetched = 0;
        for (String sub : subs) {
            List<RawCandidate> hits = fetchRedditIntentPosts(sub, targetBhkSet, intentFilter);
            rawCandidates.addAll(hits);
            redditFetched += hits.size();
        }
        if (redditFetched > 0) sourcesUsed.add("Reddit (" + redditFetched + ")");

        // 2. Collect from Google via SerpAPI if configured for this tenant or platform
        TenantMailService.ResolvedSerpContext serp = tenantMailService.resolveSerpContext(tenantId);
        int serpFetched = 0;
        if (serp.configured()) {
            List<RawCandidate> serpHits = fetchSerpIntentResults(serp.apiKey(), city, targetBhkSet, intentFilter, customKeywords);
            rawCandidates.addAll(serpHits);
            serpFetched = serpHits.size();
            if (serpFetched > 0) sourcesUsed.add("Google/SerpAPI (" + serpFetched + ")");
        }

        // Deduplicate against already saved leads & current batch
        Map<String, RawCandidate> uniqueBatch = new LinkedHashMap<>();
        for (RawCandidate rc : rawCandidates) {
            if (!scrapedRepo.existsByTenantIdAndExternalKey(tenantId, rc.externalKey())) {
                uniqueBatch.putIfAbsent(rc.externalKey(), rc);
            }
        }
        List<RawCandidate> freshCandidates = new ArrayList<>(uniqueBatch.values());

        int savedCount = 0;
        int crmSyncedCount = 0;
        int filteredOut = 0;

        if (!freshCandidates.isEmpty()) {
            List<RawCandidate> batchSlice = freshCandidates.stream().limit(25).toList();
            Map<String, ClassifiedIntent> aiResults = classifyBatchWithGroq(batchSlice, city);

            for (RawCandidate rc : batchSlice) {
                ClassifiedIntent ci = aiResults.getOrDefault(rc.externalKey(), classifyWithRegex(rc));
                if (!ci.isSeeker()) {
                    filteredOut++;
                    continue;
                }
                if (!targetBhkSet.isEmpty() && !"OTHER".equals(ci.bhkType()) && !targetBhkSet.contains(ci.bhkType())) {
                    // keep if user explicitly enabled OTHER or matching BHK
                    if (!targetBhkSet.contains("ALL")) {
                        filteredOut++;
                        continue;
                    }
                }
                if (!"ALL".equals(intentFilter) && !intentFilter.equalsIgnoreCase(ci.intentType())) {
                    filteredOut++;
                    continue;
                }

                ScrapedLead entity = new ScrapedLead(UUID.randomUUID(), tenantId, rc.externalKey(), rc.source(), rc.title());
                entity.setSourceUrl(rc.sourceUrl());
                entity.setAuthorName(rc.authorName());
                entity.setAuthorProfileUrl(rc.authorProfileUrl());
                entity.setContactEmail(extractFirst(EMAIL_RX, rc.title() + " " + rc.text()));
                entity.setContactPhone(extractFirst(PHONE_RX, rc.title() + " " + rc.text()));
                entity.setSnippet(ci.summary().isBlank() ? snippet(rc.text(), 450) : ci.summary());
                entity.setCity(ci.area().isBlank() ? city : ci.area());
                entity.setBhkType(ci.bhkType());
                entity.setIntentType(ci.intentType());
                entity.setBudget(ci.budget());
                entity.setUrgencyScore(ci.urgencyScore());
                entity.setStatus(ci.urgencyScore() >= 75 ? "HOT" : (ci.urgencyScore() >= 50 ? "WARM" : "COLD"));
                entity.setPostedAt(rc.postedAt());

                ScrapedLead persisted = scrapedRepo.save(entity);
                savedCount++;

                if (autoSave) {
                    pushToCrm(persisted);
                    crmSyncedCount++;
                }
            }
        }

        String summary = String.format(
                "Scanned %d candidates (%s) · Added %d new Toronto seekers (%d synced to Lead Management, %d realtor/non-seeker filtered).",
                rawCandidates.size(),
                sourcesUsed.isEmpty() ? "0 hits" : String.join(", ", sourcesUsed),
                savedCount, crmSyncedCount, filteredOut
        );

        cfg.setLastRunAt(Instant.now());
        cfg.setLastRunSummary(summary.length() <= 490 ? summary : summary.substring(0, 490));
        cfg.setUpdatedAt(Instant.now());
        configRepo.save(cfg);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("scannedCount", rawCandidates.size());
        out.put("addedCount", savedCount);
        out.put("crmSyncedCount", crmSyncedCount);
        out.put("filteredOutCount", filteredOut);
        out.put("sources", sourcesUsed);
        out.put("summary", summary);
        return out;
    }

    @Transactional
    public MarketingLead pushToCrm(ScrapedLead sl) {
        if (sl.isSavedToCrm() && sl.getCrmLeadId() != null) {
            return leadRepo.findByIdAndTenantId(sl.getCrmLeadId(), sl.getTenantId()).orElse(null);
        }

        UUID tenant = sl.getTenantId();
        String catName = switch (sl.getBhkType()) {
            case "1BHK" -> "Toronto - 1BHK / 1BR";
            case "2BHK" -> "Toronto - 2BHK / 2BR";
            case "3BHK" -> "Toronto - 3BHK / 3BR";
            case "STUDIO" -> "Toronto - Studio";
            default -> "Toronto Real Estate Seekers";
        };
        MarketingLeadCategory category = findOrCreateCategory(tenant, catName);
        MarketingLeadChannel channel = findOrCreateChannel(tenant, "Toronto Lead Scraper");

        String displayName = hasText(sl.getAuthorName()) ? sl.getAuthorName() : "Toronto Home Seeker";
        MarketingLead lead = new MarketingLead(UUID.randomUUID(), tenant, displayName);
        lead.setCompany(hasText(sl.getCity()) ? sl.getCity() : "Toronto, Canada");
        lead.setDesignation(sl.getIntentType() + " Seeker");
        if (hasText(sl.getContactEmail())) lead.setEmail(sl.getContactEmail());
        if (hasText(sl.getContactPhone())) lead.setPhone(sl.getContactPhone());
        if (hasText(sl.getSourceUrl())) lead.setLinkedinUrl(sl.getSourceUrl());
        lead.setCategory(category.getId(), category.getName());
        lead.setInterest(sl.getBhkType() + " · " + sl.getIntentType() + (hasText(sl.getCity()) ? " (" + sl.getCity() + ")" : ""));
        lead.setReferenceChannel(channel.getId(), sl.getSource());
        lead.setStatus(sl.getStatus());
        lead.setPipeline("INITIAL_CONTACT");
        lead.setScore(sl.getUrgencyScore());
        if (hasText(sl.getBudget())) lead.setDealValue(sl.getBudget());

        StringBuilder note = new StringBuilder();
        note.append("[").append(sl.getSource()).append("] ").append(sl.getTitle());
        if (hasText(sl.getSnippet())) note.append("\n\n").append(sl.getSnippet());
        if (hasText(sl.getSourceUrl())) note.append("\n\nPost URL: ").append(sl.getSourceUrl());
        lead.setNotes(note.toString());

        MarketingLead savedLead = leadRepo.save(lead);
        sl.setSavedToCrm(true);
        sl.setCrmLeadId(savedLead.getId());
        scrapedRepo.save(sl);
        return savedLead;
    }

    private MarketingLeadCategory findOrCreateCategory(UUID tenant, String name) {
        return categoryRepo.findAllByTenantIdOrderByCreatedAtAsc(tenant).stream()
                .filter(c -> name.equalsIgnoreCase(c.getName()))
                .findFirst()
                .orElseGet(() -> categoryRepo.save(new MarketingLeadCategory(
                        UUID.randomUUID(), tenant, name, "#2563EB", "Auto-grouped Toronto scraped prospects")));
    }

    private MarketingLeadChannel findOrCreateChannel(UUID tenant, String name) {
        return channelRepo.findAllByTenantIdOrderByCreatedAtAsc(tenant).stream()
                .filter(c -> name.equalsIgnoreCase(c.getName()))
                .findFirst()
                .orElseGet(() -> channelRepo.save(new MarketingLeadChannel(
                        UUID.randomUUID(), tenant, name, "#7C3AED", "Automated Toronto Real Estate Lead Scraper")));
    }

    private List<RawCandidate> fetchRedditIntentPosts(String subreddit, Set<String> bhkSet, String intentFilter) {
        List<RawCandidate> out = new ArrayList<>();
        try {
            String query = buildRedditSearchQuery(bhkSet, intentFilter);
            String url = "https://www.reddit.com/r/" + enc(subreddit)
                    + "/search.json?q=" + enc(query)
                    + "&restrict_sr=1&sort=new&t=month&limit=25";

            HttpRequest req = HttpRequest.newBuilder(URI.create(url))
                    .timeout(Duration.ofSeconds(15))
                    .header("User-Agent", "Mozilla/5.0 (compatible; O2iRealEstateFinder/1.0)")
                    .header("Accept", "application/json")
                    .GET()
                    .build();

            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                log.debug("Reddit search returned HTTP {} for r/{}", resp.statusCode(), subreddit);
                return out;
            }

            JsonNode children = objectMapper.readTree(resp.body()).path("data").path("children");
            if (!children.isArray()) return out;

            for (JsonNode child : children) {
                JsonNode d = child.path("data");
                String id = d.path("id").asText("");
                String title = d.path("title").asText("").trim();
                String body = d.path("selftext").asText("").trim();
                String author = d.path("author").asText("").trim();
                String permalink = d.path("permalink").asText("");
                long createdUtc = d.path("created_utc").asLong(0L);

                if (id.isBlank() || title.isBlank() || "[deleted]".equalsIgnoreCase(author) || "AutoModerator".equalsIgnoreCase(author)) {
                    continue;
                }
                if (looksLikeListingOrAgentAd(title + " " + body)) {
                    continue;
                }

                String postUrl = permalink.startsWith("http") ? permalink : ("https://www.reddit.com" + permalink);
                String profileUrl = !author.isBlank() ? ("https://www.reddit.com/user/" + author) : "";
                Instant postedAt = createdUtc > 0 ? Instant.ofEpochSecond(createdUtc) : Instant.now();

                out.add(new RawCandidate(
                        "reddit:" + id,
                        "Reddit r/" + subreddit,
                        postUrl,
                        "u/" + author,
                        profileUrl,
                        title,
                        body,
                        postedAt
                ));
            }
        } catch (Exception e) {
            log.warn("Reddit scrape error on r/{}: {}", subreddit, e.getMessage());
        }
        return out;
    }

    private List<RawCandidate> fetchSerpIntentResults(
            String apiKey,
            String city,
            Set<String> bhkSet,
            String intentFilter,
            String customKeywords) {
        List<RawCandidate> out = new ArrayList<>();
        try {
            String cityNeedle = hasText(city) ? city.replace(", Canada", "").trim() : "Toronto";
            String q = "\"looking for\" (\"1 bedroom\" OR \"1BR\" OR \"1BHK\" OR \"2 bedroom\" OR \"2BR\" OR \"2BHK\" OR \"3 bedroom\" OR \"3BR\" OR \"3BHK\") "
                    + cityNeedle + " (condo OR apartment OR house) (site:reddit.com OR site:kijiji.ca OR site:facebook.com)";
            if ("BUY".equals(intentFilter)) {
                q = "(\"looking to buy\" OR \"buying\" OR \"first time buyer\") " + cityNeedle + " (condo OR bedroom OR 2BHK OR 3BHK)";
            }

            String url = "https://serpapi.com/search.json?engine=google&gl=ca&hl=en&num=20&q="
                    + enc(q) + "&api_key=" + enc(apiKey);

            HttpRequest req = HttpRequest.newBuilder(URI.create(url))
                    .timeout(Duration.ofSeconds(18))
                    .header("Accept", "application/json")
                    .GET()
                    .build();

            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() != 200) {
                return out;
            }
            JsonNode organic = objectMapper.readTree(resp.body()).path("organic_results");
            if (!organic.isArray()) return out;

            for (JsonNode item : organic) {
                String link = item.path("link").asText("").trim();
                String title = item.path("title").asText("").trim();
                String snippet = item.path("snippet").asText("").trim();
                if (link.isBlank() || title.isBlank() || looksLikeListingOrAgentAd(title + " " + snippet)) {
                    continue;
                }
                String key = "web:" + Integer.toHexString(link.hashCode());
                out.add(new RawCandidate(
                        key,
                        "Google Intent (CA)",
                        link,
                        extractWebAuthorOrHost(link),
                        link,
                        title,
                        snippet,
                        Instant.now()
                ));
            }
        } catch (Exception e) {
            log.warn("SerpAPI real-estate scan skipped: {}", e.getMessage());
        }
        return out;
    }

    private Map<String, ClassifiedIntent> classifyBatchWithGroq(List<RawCandidate> batch, String city) {
        Map<String, ClassifiedIntent> out = new LinkedHashMap<>();
        try {
            StringBuilder itemsTxt = new StringBuilder();
            for (int i = 0; i < batch.size(); i++) {
                RawCandidate rc = batch.get(i);
                itemsTxt.append("[").append(i).append("] KEY=").append(rc.externalKey())
                        .append(" | TITLE=").append(rc.title())
                        .append(" | TEXT=").append(snippet(rc.text(), 320))
                        .append("\n");
            }

            String sys = "You are a Toronto (Canada) Real Estate lead qualifier. "
                    + "For each post, decide whether the author is genuinely SEEKING a residential unit (1BHK/1BR, 2BHK/2BR, 3BHK/3BR, Studio) to RENT or BUY in " + city + ". "
                    + "Mark isSeeker=false if it is a landlord/realtor advertising a property for rent/sale, a mortgage ad, or unrelated discussion. "
                    + "Return ONLY JSON: {\"items\": [{\"key\": \"...\", \"isSeeker\": true/false, \"bhkType\": \"1BHK\"|\"2BHK\"|\"3BHK\"|\"STUDIO\"|\"OTHER\", \"intentType\": \"RENT\"|\"BUY\"|\"INVEST\", \"area\": \"Toronto neighborhood\", \"budget\": \"$... or empty\", \"urgencyScore\": 0-100, \"summary\": \"concise 1-sentence buyer/renter need\"}]}.";

            JsonNode res = groq.generateStructuredJson(sys, itemsTxt.toString());
            JsonNode items = res.path("items");
            if (items.isArray()) {
                for (JsonNode it : items) {
                    String key = it.path("key").asText("");
                    if (key.isBlank()) continue;
                    out.put(key, new ClassifiedIntent(
                            it.path("isSeeker").asBoolean(true),
                            normalizeBhk(it.path("bhkType").asText("OTHER")),
                            normalizeIntent(it.path("intentType").asText("RENT")),
                            it.path("area").asText(city),
                            it.path("budget").asText(""),
                            Math.max(10, Math.min(100, it.path("urgencyScore").asInt(65))),
                            it.path("summary").asText("")
                    ));
                }
            }
        } catch (Exception e) {
            log.debug("Groq classification fallback to regex parser: {}", e.getMessage());
        }
        return out;
    }

    private ClassifiedIntent classifyWithRegex(RawCandidate rc) {
        String lower = (rc.title() + " " + rc.text()).toLowerCase(Locale.ROOT);
        boolean seekerSignals = lower.contains("looking for") || lower.contains("searching")
                || lower.contains("need a ") || lower.contains("want to buy") || lower.contains("iso ")
                || lower.contains("moving to toronto") || lower.contains("anyone renting")
                || lower.contains("apartment hunt") || lower.contains("condo search");
        boolean isSeeker = seekerSignals && !looksLikeListingOrAgentAd(lower);

        String bhk = "OTHER";
        if (lower.matches(".*\\b(3\\s*bhk|3\\s*br|3\\s*bed|three\\s*bed).*")) bhk = "3BHK";
        else if (lower.matches(".*\\b(2\\s*bhk|2\\s*br|2\\s*bed|two\\s*bed|2\\+1).*")) bhk = "2BHK";
        else if (lower.matches(".*\\b(1\\s*bhk|1\\s*br|1\\s*bed|one\\s*bed|1\\+1).*")) bhk = "1BHK";
        else if (lower.contains("studio") || lower.contains("bachelor")) bhk = "STUDIO";

        String intent = (lower.contains("buy") || lower.contains("purchase") || lower.contains("mortgage") || lower.contains("down payment"))
                ? "BUY" : "RENT";

        String area = "Toronto";
        for (String a : TORONTO_AREAS) {
            if (lower.contains(a.toLowerCase(Locale.ROOT))) {
                area = a;
                break;
            }
        }
        String budget = extractFirst(BUDGET_RX, rc.title() + " " + rc.text());
        int score = isSeeker ? (!budget.isBlank() ? 80 : 65) : 25;
        return new ClassifiedIntent(isSeeker, bhk, intent, area, budget, score, snippet(rc.text(), 220));
    }

    private static boolean looksLikeListingOrAgentAd(String txt) {
        String l = txt.toLowerCase(Locale.ROOT);
        return l.contains("mls#") || l.contains("book a private showing")
                || l.contains("dm to schedule a viewing") || l.contains("listing agent")
                || l.contains("lease assignment available") || l.contains("[for rent]")
                || l.contains("available immediately for rent");
    }

    private static String buildRedditSearchQuery(Set<String> bhkSet, String intentFilter) {
        List<String> terms = new ArrayList<>();
        if (bhkSet.contains("1BHK") || bhkSet.isEmpty()) terms.add("\"1 bedroom\" OR \"1BR\" OR \"1+1\" OR \"1BHK\"");
        if (bhkSet.contains("2BHK") || bhkSet.isEmpty()) terms.add("\"2 bedroom\" OR \"2BR\" OR \"2+1\" OR \"2BHK\"");
        if (bhkSet.contains("3BHK") || bhkSet.isEmpty()) terms.add("\"3 bedroom\" OR \"3BR\" OR \"3BHK\"");
        String bhkQ = terms.isEmpty() ? "\"bedroom\" OR \"condo\"" : String.join(" OR ", terms);
        String seekerQ = "(\"looking for\" OR \"looking to\" OR \"searching\" OR \"budget\" OR \"moving to\")";
        if ("BUY".equals(intentFilter)) {
            return seekerQ + " (buy OR buying OR condo OR house) (" + bhkQ + ")";
        }
        return seekerQ + " (" + bhkQ + ")";
    }

    private static String extractWebAuthorOrHost(String url) {
        try {
            String host = URI.create(url).getHost();
            return host != null ? host.replaceFirst("^www\\.", "") : "Toronto Prospect";
        } catch (Exception e) {
            return "Toronto Prospect";
        }
    }

    private static Set<String> parseSet(String raw) {
        if (raw == null || raw.isBlank()) return Set.of();
        return Arrays.stream(raw.split("[,\\s]+"))
                .map(s -> s.trim().toUpperCase(Locale.ROOT))
                .filter(s -> !s.isBlank())
                .collect(Collectors.toSet());
    }

    private static String normalizeBhk(String s) {
        String u = s != null ? s.trim().toUpperCase(Locale.ROOT) : "OTHER";
        if (u.contains("1")) return "1BHK";
        if (u.contains("2")) return "2BHK";
        if (u.contains("3")) return "3BHK";
        if (u.contains("STUDIO")) return "STUDIO";
        return "OTHER";
    }

    private static String normalizeIntent(String s) {
        String u = s != null ? s.trim().toUpperCase(Locale.ROOT) : "RENT";
        if (u.contains("BUY") || u.contains("PURCHASE")) return "BUY";
        if (u.contains("INVEST")) return "INVEST";
        return "RENT";
    }

    private static String extractFirst(Pattern rx, String text) {
        if (text == null || text.isBlank()) return "";
        Matcher m = rx.matcher(text);
        return m.find() ? m.group().trim() : "";
    }

    private static String snippet(String s, int max) {
        if (s == null) return "";
        String cleaned = s.replaceAll("\\s+", " ").trim();
        return cleaned.length() <= max ? cleaned : cleaned.substring(0, max) + "...";
    }

    private static boolean hasText(Object o) { return o != null && !o.toString().isBlank(); }
    private static String safe(String s) { return s == null ? "" : s; }
    private static String enc(String s) { return URLEncoder.encode(s != null ? s : "", StandardCharsets.UTF_8); }
}
