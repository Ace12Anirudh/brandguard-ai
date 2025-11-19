## BrandGuard AI - Vultr Deployment Guide

This guide walks you through provisioning a server on Vultr, installing dependencies, configuring Nginx, setting up the mock AquaBox site, wiring up GitHub Actions secrets, and deploying the app. After this, you can run an audit and see the rogue color detection.

---

### 1) Provision a Vultr Server

- Create a Cloud Compute instance on Vultr.
  - OS: Ubuntu 22.04 LTS (x64)
  - Plan: $6/mo (or higher)
  - Region: your preference
- Add your SSH key to the instance when creating it (recommended).
- Note your server’s public IP address. We’ll call it VULTR_IP.

SSH into the server:

```bash
ssh root@VULTR_IP
```

If you use a different admin user, adjust commands accordingly.

---

### 2) Install Dependencies on the Server

```bash
sudo apt-get update
sudo apt-get install -y nginx curl git tar

# Install Node.js 20.x and npm
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# PM2 for process management
sudo npm install -g pm2
```

---

### 3) Configure Nginx

Create an Nginx server block to serve the React app from `/var/www/html` and proxy backend API to `http://localhost:8080`:

```bash
sudo tee /etc/nginx/sites-available/brandguard >/dev/null <<'NGINX'
server {
    listen 80 default_server;
    listen [::]:80 default_server;

    server_name _;

    root /var/www/html;
    index index.html;

    # Serve frontend
    location / {
        try_files $uri $uri/ /index.html;
    }

    # Proxy API to backend
    location /api/ {
        proxy_pass http://127.0.0.1:8080/;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
NGINX

sudo ln -sf /etc/nginx/sites-available/brandguard /etc/nginx/sites-enabled/brandguard
sudo nginx -t
sudo systemctl restart nginx
```

---

### 4) Set Up the Mock AquaBox Website (port 8000)

Install a simple static server:

```bash
sudo npm install -g serve
```

Create a directory and copy the mock site content:

```bash
sudo mkdir -p /opt/mock_aquabox
```

Copy the file `mock_target_site/index.html` from this repo to `/opt/mock_aquabox/index.html`. If you’ve already cloned the repo on the server:

```bash
cp ~/brandguard-ai/mock_target_site/index.html /opt/mock_aquabox/index.html
```

Run the mock site on port 8000 with PM2:

```bash
cd /opt/mock_aquabox
pm2 start "serve -l 8000 -s ." --name aquabox-mock
pm2 save
```

Now `http://VULTR_IP:8000` serves the AquaBox page with the rogue button color.

---

### 5) Configure GitHub Repository and Secrets

Create a new GitHub repository (e.g., `your_username/brandguard-ai`) and push this monorepo there.

Add the following GitHub Actions secrets (Settings → Secrets and variables → Actions → New repository secret):

- `VULTR_HOST`: your server IP (VULTR_IP)
- `VULTR_USERNAME`: usually `root` (or your admin user)
- `VULTR_SSH_KEY`: the private SSH key contents used by Actions to connect (use a deploy key or a separate CI key)
- `APIFY_TOKEN`: your Apify API token
- `GITHUB_TOKEN`: a GitHub PAT with `repo` scope (optional; only needed if triggering dispatch externally)

Additionally, define the repo path for the backend’s GitHub dispatch:

- In `backend/.env` (on the server or locally), set:
  - `PORT=8080`
  - `GITHUB_REPO=your_username/brandguard-ai`
  - `GITHUB_TOKEN=your_github_pat`
  - `APIFY_TOKEN=your_apify_token`
  - `LINGO_API_KEY=demo_key`

If you are deploying entirely via CI, the backend will run without `.env` by default, but dispatch and other integrations may be skipped unless these are provided.

---

### 6) First-time Manual Deploy

Clone the repository on the server:

```bash
cd ~
git clone https://github.com/your_username/brandguard-ai.git
cd brandguard-ai/backend
npm install
```

Start the backend:

```bash
pm2 start server.js --name server
pm2 save
```

Prepare the frontend for the first time (optional; CI will handle this next time):

```bash
cd ~/brandguard-ai/frontend
npm install
npm run build
sudo mkdir -p /var/www/html
sudo cp -r dist/* /var/www/html/
```

Your app should now be available at `http://VULTR_IP/`.

---

### 7) Automated Deployment (GitHub Actions)

The workflow `.github/workflows/deploy.yml` triggers on every push to `main`. It:
- Builds the frontend
- Packages `backend/` and `frontend/dist/`
- Uploads to your server via SCP
- Installs backend dependencies and starts/restarts with PM2
- Copies the built frontend to `/var/www/html`

No further manual steps are needed after the first setup.

---

### 8) Running an Audit End-to-End

1. Open `http://VULTR_IP` in your browser.
2. In the form, enter `http://VULTR_IP:8000` (the mock AquaBox site).
3. Click “Start Audit.”
4. The app triggers the `repository_dispatch` which runs the Apify actor via `.github/workflows/run-audit.yml`. The actor crawls the mock site, extracts colors, and POSTs back to:
   - `http://VULTR_IP:8080/api/webhooks/apify-complete`
5. The backend compares all found colors to the official brand color `#00AEEF`. It will flag the rogue `#008BCB` button color and compute a score.
6. The frontend report page will auto-refresh until the status becomes “completed” and display:
   - Brand Consistency Score
   - Rogue Colors Found, with swatches of the rogue color and closest official color

That’s it — you’ve deployed BrandGuard AI and validated the AquaBox rogue color scenario!


