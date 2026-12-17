# O2i Multi-Client Workspace, Role & Data Isolation Guide

## 1. Accounts & Workspaces Created Automatically

| Workspace / Client | Brand Slug | Starter Login Email | Starter Password | Role | Visible Modules |
|---|---|---|---|---|---|
| **O2i Master (Super Admin)** | `o2i-master` | `admin@o2i.tech` *(plus existing Master accounts)* | `Admin@2026!` | `SUPER_ADMIN` | All 6 Pillars + Client Switcher + Client Logins Manager |
| **Remax (Real Estate)** | `remax` | `remax@o2i.tech` | `Remax@2026!` | `MARKETING_CLIENT` | **Marketing Only** |
| **Gold Jewellery** | `gold-jewellery` | `gold@o2i.tech` | `Gold@2026!` | `MARKETING_CLIENT` | **Marketing Only** |
| **O2i - K12 AR VR (Kalpana)** | `k12-ar-vr` | `kalpana@o2i.tech` | `Kalpana@2026!` | `MARKETING_CLIENT` | **Marketing Only** |
| **Spreading Smiles (Dr Swati)** | `spreading-smiles` | `swati@o2i.tech` | `Swati@2026!` | `MARKETING_CLIENT` | **Marketing Only** |
| **O2i - Defense - Health Care (Abhinav)** | `defense-healthcare` | `abhinav@o2i.tech` | `Abhinav@2026!` | `MARKETING_CLIENT` | **Marketing Only** |

> **Important:** Immediately after first deploy, sign in as **Super Admin** → click **Clients** in the top bar → reset any starter passwords as needed.

---

## 2. How Login, Isolation & Permissions Work

1. **Email-Only Login (No Tenant UUID Required):**
   - Users enter only Email + Password on `LoginPage`.
   - `AuthService.login()` locates their account, authenticates BCrypt password, and embeds `tenant_id`, `home_tenant_id`, `tenant_name`, `tenant_slug`, and `roles` inside the signed JWT.

2. **Marketing-Only Module Lock (`MARKETING_CLIENT`):**
   - **Frontend:** `Sidebar.jsx` renders ONLY the **Marketing** section and `App.jsx` forces routes under `marketing.*` (default `marketing.leads`).
   - **Backend Security:** `SecurityConfig.java` enforces `SUPER_ADMIN`/`USER` roles on `/api/operations/**`, `/api/strategy/**`, `/api/finance/**`, `/api/hr/**`, `/api/security/**`, `/api/auth/admin/**`, and `/api/auth/switch-tenant` — `MARKETING_CLIENT` receives `403 Forbidden` on non-marketing APIs.

3. **Strict Client Data Isolation (`tenant_id` Scoped):**
   - All Leads, Categories, Customer Lists, Proposals, Campaigns, Templates, Email Replies, LinkedIn DMs, SEO Keywords, Brochures, Blog Studio drafts, Customer 360, and Documents are filtered by JWT `tenant_id`.
   - **Blogs:** In-app `Blogs` calls `/api/marketing/blogs/published` (scoped to logged-in `tenant_id`), and each brand gets an isolated public website URL at `/api/public/blogs/site/<brandSlug>` and RSS at `/api/public/blogs/site/<brandSlug>/rss.xml`.
   - **Chatbot Monitor:** Master workspace inherits `.env` chatbot credentials; client workspaces remain isolated (`Not Configured`) until that client connects their own Chatbot URL + Token inside `Chatbot Monitor → Connect Chatbot API`.
   - **Email Sender & Replies:** Each workspace can configure its own SMTP & IMAP server inside `Email Sender → Mail Settings`. If left blank, outgoing mail safely falls back to `.env` SMTP using that client's display name (`<Client Name>`) and replies remain matched to that workspace's contacts/campaigns.

4. **Super Admin Powers:**
   - Sees the complete platform (all 6 pillars) in `O2i Master`.
   - Uses the **Workspace Switcher dropdown** in the Topbar (`POST /api/auth/switch-tenant`) to inspect/manage any client's Marketing workspace seamlessly.
   - Uses the **Clients** modal (`GET/POST/PATCH /api/auth/admin/**`) to create new workspaces/logins, reset passwords, or enable/disable client accounts.
