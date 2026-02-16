# 📚 Simple Application GHS

Automated tool for the GitHub Education Student Developer Pack application process. Built with Node.js, this tool streamlines the entire workflow from session setup to application submission and result polling.

---

## 📋 Table of Contents

- [Features](#-features)
- [Architecture](#-architecture)
- [Prerequisites](#-prerequisites)
- [Installation](#-installation)
- [Configuration](#-configuration)
- [Usage](#-usage)
- [Project Structure](#-project-structure)
- [Troubleshooting](#-troubleshooting)
- [Disclaimer](#-disclaimer)

---

## ✨ Features

- 🔐 **Session Management** — Cookie-based GitHub authentication with auto-verification.
- 💳 **Billing Automation** — Auto-check and fill billing information with randomized Indonesian identities if empty.
- 👤 **Profile Sync** — Automatically syncs your GitHub profile display name with the billing name to match requirements.
- 🏫 **School Finder** — Finds nearby schools (SMP/SMA/SMK) via IP geolocation + OpenStreetMap Overpass API dynamically.
- 🎓 **Application Submission** — Automated form submission with coordinate randomization to simulate being at school.
- 🪪 **Student Card Generation** — Generates realistic student ID card images using Puppeteer + HTML templates.
- 🔄 **Result Polling** — Automatically polls application status and handles resubmission if denied.

---

## 🏗 Architecture

### Workflow

1.  **Init**: Load session cookies from user input.
2.  **Verify**: Check session validity and scrape user data.
3.  **Billing Check**: Ensure billing data exists. If not, generate random Indonesian ID and fill it.
4.  **Profile Sync**: Ensure profile name matches billing name.
5.  **Token Refresh**: Obtain fresh CSRF/Authenticity tokens from GitHub Education pages.
6.  **School Search**:
    *   Detect IP location.
    *   Query Overpass API for schools near IP.
    *   Match results against GitHub's school database.
7.  **Submit**:
    *   Generate Proof (Student ID Card).
    *   Calculate geolocation (school coords + small random jitter).
    *   POST application data.
8.  **Poll**: Wait for approval/rejection. Resubmit if needed.

---

## 📦 Prerequisites

*   **Node.js**: v16 or higher.
*   **npm**: Included with Node.js.
*   **Google Chrome**: Required for Puppeteer to generate ID card images.
*   **GitHub Cookies**: You need a valid session cookie from a logged-in GitHub browser session.

---

## 🚀 Installation

1.  **Clone/Download** this repository.
    ```bash
    cd simple_applicaton_ghs
    ```

2.  **Install Dependencies**
    The project includes a `run.bat` that handles installation automatically, but you can also install manually:
    ```bash
    npm install
    ```

3.  **Verify Configuration**
    Ensure `lib/config.js` points to your correct Chrome installation path:
    ```javascript
    // lib/config.js
    CARD: {
        CHROME_PATH: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        // ...
    }
    ```

---

## ▶️ Usage

### 👉 Windows (Recommended)

Simply double-click **`run.bat`** or run it from the terminal.
This script will:
1.  **Install dependencies** (`npm i`) to ensure everything is up to date.
2.  Start the application (`node index.js`).

```cmd
run.bat
```

### 👉 Manual Start

```bash
npm install
node index.js
```

### 📝 Step-by-Step Usage

1.  **Start the app**.
2.  **Enter Cookie**: When prompted, paste your GitHub `user_session` cookie (or full cookie string).
3.  **Watch the magic**: The script will automatically:
    *   Check/Fill billing.
    *   Sync profile name.
    *   Find a school near you.
    *   Generate an ID card.
    *   Submit the application.
4.  **Wait for Result**: The script will poll the status page until it gets Approved or Denied.

---

## ⚙️ Configuration

Settings are stored in `lib/config.js`.

*   **`SCHOOL.RADIUS_KM`**: Radius to search for schools around your IP (default: `2`).
*   **`CARD.CHROME_PATH`**: Path to Google Chrome executable.
*   **`GITHUB`**: URLs for various GitHub endpoints.

---

## 📁 Project Structure

*   **`index.js`**: Main entry point. Orchestrates the entire flow.
*   **`run.bat`**: Windows launcherscript (installs deps + runs app).
*   **`modules/`**:
    *   `SchoolFetcher.js`: Logic for finding and filtering schools.
*   **`lib/`**:
    *   `config.js`: Configuration constants.
    *   `session.js`: Session/cookie management.
    *   `github-headers.js`: Helper for HTTP headers.
*   **`utils/`**: Helper functions for geometry, string matching, etc.
*   **`billing-*.js`**: Modules for handling billing info.
*   **`profile-*.js`**: Modules for syncing profile names.
*   **`card-generator.js`**: Puppeteer script to create ID card images.
*   **`application-submitter.js`**: Logic to send the final application POST request.
*   **`template_v3.html`**: HTML template used for the generated Student ID Card.

---

## ⚠️ Disclaimer

This tool is for **educational and testing purposes only**. Use it responsibly. Automating actions on GitHub may violate their Terms of Service. The authors are not responsible for any misuse or account restrictions resulting from the use of this tool.

---

## 📝 License

ISC
