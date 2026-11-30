# Sindh Institute of Child Health & Neonatology (SICHN)
## Online Internship Application & Candidate Selection Portal
**Postgraduate Medical Education (PGME) Department**

---

### Executive Overview & Analyst Architecture

The **SICHN Online Internship Application Portal** is an enterprise-grade healthcare educational management system designed specifically for the **Sindh Institute of Child Health & Neonatology (SICHN)**, an autonomous tertiary care pediatric and neonatal institute established by the **Government of Sindh, Pakistan**.

This portal digitally replaces paper-based and basic Google Forms submissions with a compliant, auditable, high-performance platform supporting:
- **Medical Candidates** (MBBS / House Officers / Clinical Electives)
- **Nursing Candidates** (BS Nursing / Post-RN / General Pediatric Nursing)
- **Allied Health Sciences** (Pediatric Radiology, Hematology/Microbiology Labs, Clinical Pharmacy, DPT Physical Rehabilitation)
- **Research Candidates** (Neonatal Sepsis Epidemiology, Child Health Registry, Biostatistics)
- **Administrative & Health Informatics** (Hospital Operations, Telemedicine, Health Records)

---

### Key System Capabilities

#### 1. Candidate Application Portal
- **7-Stage Interactive Wizard**:
  - **Section 1 – Personal Information**: Name, Father's Name, Pakistani CNIC (auto-formatting `42101-XXXXXXX-X`), Date of Birth, Gender, Mobile Number (`03XX-XXXXXXX`), Email Address, Permanent Address, Current Address, Emergency Contact with Relationship.
  - **Section 2 – Academic Information**: Qualification level, Degree/Program Name, University directory with instant suggestions (Dow, JSMU, AKU, LUMHS, SMBBMU, etc.), City, Admission Year, Completion Year, CGPA/Percentage, Enrollment Status.
  - **Section 3 – Internship Details**: Category selection, dynamic department population (NICU, PICU, PEM, Pediatric Surgery, etc.), hospital location selection (Karachi Main Campus, Sukkur, Larkana, Hyderabad Telemedicine Hub), requested duration (1–6 months), preferred start date, prior internship audit, and Statement of Purpose with live character counter.
  - **Section 4 – Document Upload Engine**: High-speed drag-and-drop file uploaders with file validation for CNIC/B-Form, Updated Resume/CV, Passport Size Photo, Academic Transcripts, Enrollment Letters, and Experience Certificates.
  - **Section 5 – Official Declaration**: Strict legal undertaking, checkbox consent, electronic signature, and automated timestamping.
  - **Section 6 – Comprehensive Review**: Clean summary cards for all applicant details with one-click edit anchors.
  - **Section 7 – Official Application Slip**: Unique generated tracking ID (e.g., `SICHN-2026-10492`), simulation barcode, verification QR block, candidate dossier snapshot, and `@media print` optimized printable slip.

#### 2. Candidate Status Tracker
- Instant self-service tracker using Tracking ID and CNIC/Mobile.
- 5-stage visual progress timeline (Application Logged -> PGME Screening -> Department Review -> Interview Scheduled -> Final Decision).
- Official remarks and automated interview alerts (date, time, venue, documents to bring).

#### 3. PGME Selection Board & Administrative Console
- **Secure Authentication**: Salted PBKDF2 credential hashing and HMAC session tokens.
- **Executive KPI Dashboard**: Total Applications, Pending Screening, In Review, Shortlisted, Selected/Offered, Rejected.
- **Live Search & Filter Engine**: Instant search across names, CNICs, tracking IDs, universities; filters for status, department, and campus.
- **Candidate Dossier Modal**:
  - Comprehensive profile view.
  - Direct preview and download of uploaded applicant documents.
  - 70-point Evaluation Rubric (Academic Merit / 30, Clinical Relevance / 20, Statement of Purpose / 20).
  - Workflow status updater with custom candidate remarks and interview scheduler.
  - Internal PGME Committee confidential notes with audit trails.
- **One-Click CSV Export**: Formatted UTF-8 BOM CSV export for Microsoft Excel / Google Sheets for selection meetings.

---

### Technology Stack & Zero-Dependency Advantage

| Layer | Technology | Key Advantage |
|---|---|---|
| **Runtime** | Node.js v22+ / v24+ | Built-in C++ native performance, instant startup |
| **Database** | SQLite via native `node:sqlite` | ACID compliance, zero configuration, portable WAL mode |
| **Security** | Native `node:crypto` | PBKDF2 100,000-iteration hashing, HMAC signed tokens |
| **Frontend** | Vanilla JS (ES6+) + Tailwind CSS + FontAwesome | Lightweight, responsive, zero build step required |
| **Storage** | Safe isolated filesystem in `uploads/` | Extension validation, randomized safe filenames |

---

### How to Run Locally

#### Option 1: One-Click Windows Launcher
Double-click `start-server.bat` in the project root.

#### Option 2: Command Line
```powershell
# Using the bundled Node.js wrapper
.\node.cmd server.js

# Or using standard Node.js (if installed on your PATH)
node server.js
```

Open your browser at:
- **Public Candidate Portal**: `http://localhost:3000`
- **Application Status Tracker**: `http://localhost:3000#track`
- **PGME Staff Login**: `http://localhost:3000/admin.html`

#### Default PGME Administrator Credentials:
- **Username / Email**: `pgme.admin@sichn.gov.pk`
- **Password**: `SichnAdmin2026!`

*(A convenient "Fill Demo Credentials" button is also present on the login screen).*

---

### Production Deployment Guide (Going Live)

#### 1. Deploying on Vercel (Recommended & 100% Configured)

This repository includes `vercel.json` and `api/index.js` pre-configured.

##### Method A: Deploy via GitHub (Simplest)
1. Push this project to your GitHub account:
   ```bash
   # Create a new repository on GitHub (e.g. sichn-portal)
   git remote add origin https://github.com/<your-username>/sichn-portal.git
   git branch -M main
   git push -u origin main
   ```
2. Go to [vercel.com](https://vercel.com) and log in.
3. Click **"Add New..."** > **"Project"**.
4. Import your **sichn-portal** repository.
5. In the configuration screen:
   - **Framework Preset**: Select **Other**.
   - **Root Directory**: `./` (leave default).
   - Leave Build and Output settings as default.
6. Click **Deploy**!
7. Vercel will give you a live URL like `https://sichn-portal.vercel.app` with instant global SSL!

##### Method B: Deploy via Vercel CLI (Direct from Terminal)
```bash
# Install Vercel CLI
npm i -g vercel

# Deploy directly
vercel
```

---

#### 2. Deploying on Netlify

This repository includes `netlify.toml` and `netlify/functions/api.js` pre-configured.

##### Method A: Deploy via GitHub
1. Push this project to your GitHub account (same as above).
2. Go to [netlify.com](https://netlify.com) and log in.
3. Click **"Add new site"** > **"Import an existing project"**.
4. Select **GitHub** and choose your repository.
5. Netlify will auto-detect settings from `netlify.toml`:
   - **Publish directory**: `public`
   - **Functions directory**: `netlify/functions`
6. Click **Deploy Site**!

##### Method B: Deploy via Netlify CLI
```bash
# Install Netlify CLI
npm i -g netlify-cli

# Deploy site to production
netlify deploy --prod
```

---

#### 3. Understanding Serverless Data Persistence

- **Instant Out-of-the-Box Demo**: On Vercel and Netlify, the application automatically runs in safe serverless mode using `/tmp` and pre-seeds the official database with demo candidates and the PGME director login (`pgme.admin@sichn.gov.pk` / `SichnAdmin2026!`).
- **For Permanent Data on Serverless**:
  Serverless containers (AWS Lambda / Vercel Functions / Netlify Functions) are stateless. For persistent submissions over months, you can either:
  1. **Connect Turso (Free Serverless SQLite)**: Native libSQL/SQLite in the cloud with 9GB free storage.
  2. **Or deploy to Render.com / Railway.app**: One-click deployment from GitHub where local SQLite files and candidate uploads persist permanently on disk without needing any external database configuration.

---

#### 4. Running as a Production Background Service with PM2 (Dedicated Server / VPS)
```bash
# Install PM2 globally
npm install -g pm2

# Start SICHN application
pm2 start server.js --name "sichn-portal" -i max

# Save process list and enable on system boot
pm2 save
pm2 startup
```

#### 2. Reverse Proxy Setup with Nginx & Let's Encrypt SSL
Create `/etc/nginx/sites-available/sichn-portal.conf`:
```nginx
server {
    listen 80;
    server_name internship.sichn.gov.pk;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name internship.sichn.gov.pk;

    ssl_certificate /etc/letsencrypt/live/internship.sichn.gov.pk/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/internship.sichn.gov.pk/privkey.pem;

    client_max_body_size 30M;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
```

#### 3. Automated Database Backups
Because SQLite uses atomic WAL files, backups are straightforward:
```bash
# Nightly backup cron job
0 2 * * * cp /path/to/Internship\ Website/data/sichn_internship.db /backup/sichn_internship_$(date +\%F).db
```

---

### Institutional Contact
**Sindh Institute of Child Health & Neonatology (SICHN)**  
Postgraduate Medical Education (PGME) Secretariat  
Plot 39/1, Sector 23, Korangi Industrial Area, Karachi, Pakistan  
Helpline: +92-21-99230000 | Email: pgme@sichn.gov.pk  
Website: https://sichn.gov.pk
