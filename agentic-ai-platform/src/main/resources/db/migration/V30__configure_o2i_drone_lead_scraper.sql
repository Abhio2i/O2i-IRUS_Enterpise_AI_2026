-- Pre-configure the automated O2i-Drone (Autonomous Drones & UAV AI) Client Scraper
-- and seed clean Drone lead categories & reference channels for O2i-Drone (22222222-2222-2222-2222-222222222206)

INSERT INTO mkt_scraper_configs (
    tenant_id,
    enabled,
    city,
    bhk_types,
    intent_type,
    subreddits,
    custom_keywords,
    auto_save_to_crm,
    updated_at
) VALUES (
    UUID_TO_BIN('22222222-2222-2222-2222-222222222206'),
    TRUE,
    'India & Toronto, Canada',
    'SURVEILLANCE_UAV,INDUSTRIAL_INSPECTION,MAPPING_LIDAR,AGRI_DRONE',
    'ALL',
    'UAV,drones,CommercialDrones,surveying,gis',
    'autonomous surveillance drone, industrial UAV inspection, LiDAR mapping drone, agriculture spraying drone, drone tender RFP',
    TRUE,
    CURRENT_TIMESTAMP(6)
)
ON DUPLICATE KEY UPDATE
    enabled = VALUES(enabled),
    city = VALUES(city),
    bhk_types = VALUES(bhk_types),
    intent_type = VALUES(intent_type),
    subreddits = VALUES(subreddits),
    custom_keywords = VALUES(custom_keywords),
    auto_save_to_crm = VALUES(auto_save_to_crm),
    updated_at = CURRENT_TIMESTAMP(6);

INSERT IGNORE INTO mkt_lead_categories (id, tenant_id, name, color, description) VALUES
    (UUID_TO_BIN('33330000-0000-0000-0000-000000000201'), UUID_TO_BIN('22222222-2222-2222-2222-222222222206'), 'Drone - Surveillance & Defense UAV', '#2563EB', 'Perimeter security, tactical surveillance & autonomous defense UAVs'),
    (UUID_TO_BIN('33330000-0000-0000-0000-000000000202'), UUID_TO_BIN('22222222-2222-2222-2222-222222222206'), 'Drone - Industrial & Infrastructure Inspection', '#7C3AED', 'Solar, powerline, pipeline, oil & gas and wind turbine UAV inspections'),
    (UUID_TO_BIN('33330000-0000-0000-0000-000000000203'), UUID_TO_BIN('22222222-2222-2222-2222-222222222206'), 'Drone - LiDAR Mapping & Surveying', '#0D9488', 'Aerial photogrammetry, GIS terrain mapping & mining LiDAR surveys'),
    (UUID_TO_BIN('33330000-0000-0000-0000-000000000204'), UUID_TO_BIN('22222222-2222-2222-2222-222222222206'), 'Drone - Agriculture & Enterprise Fleet', '#D97706', 'Precision agri spraying drones, BVLOS cargo & fleet deployments');

INSERT IGNORE INTO mkt_lead_channels (id, tenant_id, name, color, description) VALUES
    (UUID_TO_BIN('44440000-0000-0000-0000-000000000201'), UUID_TO_BIN('22222222-2222-2222-2222-222222222206'), 'O2i-Drone Client Scraper', '#2563EB', 'Automated enterprise drone, UAV survey & inspection lead finder'),
    (UUID_TO_BIN('44440000-0000-0000-0000-000000000202'), UUID_TO_BIN('22222222-2222-2222-2222-222222222206'), 'LinkedIn UAV Outreach', '#0A66C2', 'EPC, infrastructure, defense & GIS decision makers on LinkedIn'),
    (UUID_TO_BIN('44440000-0000-0000-0000-000000000203'), UUID_TO_BIN('22222222-2222-2222-2222-222222222206'), 'Drone & Defense Tenders / RFPs', '#059669', 'Government, defense, energy & municipal UAV tenders / RFPs');
