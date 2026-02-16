/**
 * result-html.js — Generate HTML result dari response GitHub
 * 
 * Extracted dari submit.js untuk separation of concerns.
 */

const fs = require('fs');

/**
 * Generate result.html dari response GitHub
 * @param {Object} response - Axios response object
 * @param {string} resultPath - Path untuk menyimpan file HTML
 */
function saveResultHtml(response, resultPath) {
    const statusCode = response.status;
    const statusText = response.statusText;
    const responseHeaders = response.headers;
    const responseBody = typeof response.data === 'string' ? response.data : JSON.stringify(response.data, null, 2);

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Submit Result - ${statusCode} ${statusText}</title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: 'Segoe UI', Tahoma, sans-serif; background: #0d1117; color: #c9d1d9; padding: 24px; }
        .container { max-width: 960px; margin: 0 auto; }
        .header { background: linear-gradient(135deg, #161b22, #1c2333); border: 1px solid #30363d; border-radius: 12px; padding: 24px; margin-bottom: 20px; }
        .header h1 { font-size: 22px; margin-bottom: 8px; }
        .status { display: inline-block; padding: 6px 16px; border-radius: 20px; font-weight: 600; font-size: 14px; margin-top: 8px; }
        .status.success { background: #238636; color: #fff; }
        .status.redirect { background: #9e6a03; color: #fff; }
        .status.error { background: #da3633; color: #fff; }
        .section { background: #161b22; border: 1px solid #30363d; border-radius: 12px; padding: 20px; margin-bottom: 16px; }
        .section h2 { font-size: 16px; color: #58a6ff; margin-bottom: 12px; border-bottom: 1px solid #21262d; padding-bottom: 8px; }
        .meta-table { width: 100%; }
        .meta-table td { padding: 6px 8px; font-size: 13px; border-bottom: 1px solid #21262d; }
        .meta-table td:first-child { color: #8b949e; width: 200px; font-weight: 500; }
        .response-body { background: #0d1117; border: 1px solid #30363d; border-radius: 8px; padding: 16px; overflow-x: auto; max-height: 600px; overflow-y: auto; }
        .response-body pre { font-family: 'Cascadia Code', 'Fira Code', monospace; font-size: 12px; white-space: pre-wrap; word-break: break-all; }
        .timestamp { color: #8b949e; font-size: 12px; margin-top: 8px; }
        .iframe-section iframe { width: 100%; height: 500px; border: 1px solid #30363d; border-radius: 8px; background: #fff; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>📋 Submit Application Result</h1>
            <span class="status ${statusCode >= 200 && statusCode < 300 ? 'success' : statusCode >= 300 && statusCode < 400 ? 'redirect' : 'error'}">
                ${statusCode} ${statusText}
            </span>
            <div class="timestamp">⏰ ${new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })}</div>
        </div>

        <div class="section">
            <h2>📡 Response Headers</h2>
            <table class="meta-table">
                ${Object.entries(responseHeaders).map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('\n                ')}
            </table>
        </div>

        <div class="section iframe-section">
            <h2>🌐 Response Preview</h2>
            <iframe srcdoc="${responseBody.replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}"></iframe>
        </div>

        <div class="section">
            <h2>📄 Raw Response Body</h2>
            <div class="response-body">
                <pre>${responseBody.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</pre>
            </div>
        </div>
    </div>
</body>
</html>`;

    fs.writeFileSync(resultPath, html);
}

module.exports = { saveResultHtml };
