# Protecting Karuna Villa (FrontPage + Admin ERP + Spring Boot API) with Chaitin SafeLine WAF

SafeLine (`https://github.com/chaitin/safeline`) is a self-hosted reverse-proxy WAF built on Nginx/Tengine with semantic SQLi/XSS/RCE detection, rate limiting, and anti-bot protection.

## Traffic Architecture

```
Internet (TCP 80 / 443)
        │
        ▼
┌───────────────────────────────────────────┐
│   Chaitin SafeLine WAF (Docker, 80/443)   │
│   Console: https://<VPS_IP>:9443          │
└───────┬───────────────┬──────────────┬────┘
        │               │              │
        ▼               ▼              ▼
  127.0.0.1:8082  127.0.0.1:8083  127.0.0.1:8081
  FrontPage UI    Admin ERP UI    Spring Boot API
  (karunavillas)  (admin.)        (api.)
```

> **Note on Docker networking:** If SafeLine's `safeline-tengine` container runs in Docker bridge mode (default), point SafeLine upstreams to `http://<HOST_DOCKER_GATEWAY_IP>:8082` (typically `http://172.17.0.1:8082` or your VPS private/Tailscale IP) — or run `safeline-tengine` with `network_mode: host` so `127.0.0.1:8081/8082/8083` work directly.

---

## Step 1: Move Static Frontends to Loopback Nginx Ports (`8082` & `8083`)

SafeLine needs exclusive control of public ports `80` and `443`.

1. Copy `nginx-upstreams.conf` to your VPS and update the `root` paths if your build folders are elsewhere:
   ```bash
   sudo cp nginx-upstreams.conf /etc/nginx/sites-available/karuna-upstreams.conf
   sudo ln -sf /etc/nginx/sites-available/karuna-upstreams.conf /etc/nginx/sites-enabled/
   # Disable old port 80/443 sites so SafeLine can bind 80/443:
   sudo rm -f /etc/nginx/sites-enabled/default /etc/nginx/sites-enabled/karunavillas*
   sudo nginx -t && sudo systemctl reload nginx
   ```
2. Verify ports `80` and `443` are now free:
   ```bash
   sudo ss -tulpn | grep -E ':80|:443'
   ```

---

## Step 2: Lock Down the VPS Firewall (UFW)

Ensure nobody can bypass SafeLine by hitting ports `8081`, `8082`, or `8083` directly from the internet:

```bash
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
# Restrict SafeLine admin console (9443) to your IP or access via SSH tunnel:
# ssh -L 9443:127.0.0.1:9443 user@your-vps-ip
sudo ufw deny 8081/tcp
sudo ufw deny 8082/tcp
sudo ufw deny 8083/tcp
sudo ufw enable
```

---

## Step 3: Install SafeLine WAF on Your Linux VPS

Requires Linux x86_64/arm64, Docker 20.10+, Docker Compose v2, and at least 2 GB RAM (4 GB recommended):

```bash
bash -c "$(curl -fsSLk https://waf.chaitin.com/release/latest/manager.sh)" -- --en
```

After install, open the SafeLine Console (`https://<VPS_IP>:9443` or via SSH tunnel `https://127.0.0.1:9443`) and run `docker exec safeline-mgt resetadmin` if you need to reset the initial admin password.

---

## Step 4: Add All 3 Applications in SafeLine Console

Go to **Applications → Add Application** and create these 3 sites (enable **HTTPS** + Let's Encrypt auto-cert or upload your existing certificate for each):

| Application | Domain(s) | Port | Upstream Server |
|---|---|---|---|
| **Karuna Villa FrontPage** | `karunavillas.com`, `www.karunavillas.com` | `443 (HTTPS)` + `80 → 443 redirect` | `http://127.0.0.1:8082` (or `http://172.17.0.1:8082`) |
| **Karuna Villa Admin ERP** | `admin.karunavillas.com` | `443 (HTTPS)` + `80 → 443 redirect` | `http://127.0.0.1:8083` (or `http://172.17.0.1:8083`) |
| **Karuna Villa Spring API** | `api.karunavillas.com` | `443 (HTTPS)` + `80 → 443 redirect` | `http://127.0.0.1:8081` (or `http://172.17.0.1:8081`) |

---

## Step 5: Recommended Per-App WAF Policies (Important!)

### 1. FrontPage (`karunavillas.com`)
- **Semantic Attack Detection (SQLi / XSS / RCE / Path Traversal):** `Block`
- **Rate Limiting (CC Protection):** `60 requests / 10s` per IP → `Challenge` or `Block`
- **Anti-Bot / Dynamic Protection:** Safe to enable (pure browser traffic).

### 2. Admin ERP (`admin.karunavillas.com`)
- **Semantic Attack Detection:** `Block`
- **Rate Limiting:** `40 requests / 10s` per IP → `Block`
- **Extra Zero-Trust Option:** Enable SafeLine **Authentication** or **IP Allowlist** if only fixed desk/owner IPs should reach `admin.karunavillas.com`.

### 3. Spring Boot API (`api.karunavillas.com`)
- **Semantic Attack Detection:** `Block` (protects `/saveBooking`, `/api/public/**`, `/api/guests/**`, `/api/finance/**`, `/api/dining/**`, `/api/logs`)
- **Rate Limiting:**
  - General API: `60 requests / 10s` per IP
  - Public endpoints (`/api/public/**`, `/available-rooms`): `20 requests / 10s` per IP
- **CRITICAL — Do NOT enable JS Challenge / Human Verification on `api.karunavillas.com`!**
  - Browser `fetch()` CORS calls, Google/Yahoo OAuth2 callbacks (`/login/oauth2/code/**`), Airbnb iCal pulls (`/api/ical/**`), and paired TV screens (`/api/tv/screen`) cannot solve interactive JS/CAPTCHA challenges.
  - Keep **Semantic WAF + Rate Limiting** active on `api.karunavillas.com`, and leave JS/Human Challenge off for the API domain.

---

## Step 6: Spring Boot Proxy Header Trust (Already Configured)

`booking-management-system/src/main/resources/application.yml` is already configured with:
- `server.forward-headers-strategy: native`
- `server.tomcat.remoteip.remote-ip-header: X-Forwarded-For`
- `server.tomcat.remoteip.protocol-header: X-Forwarded-Proto`
- `internal-proxies` trusting loopback and Docker private bridges (`172.16.0.0/12`, `10.0.0.0/8`, `192.168.0.0/16`, `127.0.0.1`)

This guarantees:
1. Google/Yahoo OAuth2 `redirect_uri` resolves to `https://api.karunavillas.com/login/oauth2/code/...` (never `http://`).
2. `AuditLog` records the **real visitor IP** instead of SafeLine's Docker IP.
3. `KARUNA_SESSION` secure cookies (`domain: karunavillas.com`, `same-site: none`) work seamlessly across `admin.karunavillas.com` ↔ `api.karunavillas.com`.
