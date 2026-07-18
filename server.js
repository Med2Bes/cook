const express = require('express');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const HOST = process.env.RENDER_EXTERNAL_URL || process.env.HOST || `http://localhost:${PORT}`;

// Middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());
app.use(express.static('public'));

// Trust proxy for Render
app.set('trust proxy', 1);

// Storage (en production, utilisez Redis ou une base de donnees)
const sessions = {};
const MAX_SESSIONS = 1000;

function generateToken() {
    return crypto.randomBytes(16).toString('hex');
}

function cleanOldSessions() {
    const keys = Object.keys(sessions);
    if (keys.length > MAX_SESSIONS) {
        const oldest = keys.sort((a, b) => sessions[a].createdAt - sessions[b].createdAt)[0];
        delete sessions[oldest];
    }
}

// Parse Netscape cookie format
function parseNetscapeCookies(cookieStr) {
    const cookies = [];
    const lines = cookieStr.split('\n');

    for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;

        const parts = trimmed.split('\t');
        if (parts.length >= 7) {
            cookies.push({
                domain: parts[0],
                flag: parts[1] === 'TRUE',
                path: parts[2],
                secure: parts[3] === 'TRUE',
                expiration: parseInt(parts[4]) || 0,
                name: parts[5],
                value: parts[6]
            });
        } else if (trimmed.includes('=')) {
            const eqIdx = trimmed.indexOf('=');
            const name = trimmed.substring(0, eqIdx).trim();
            const value = trimmed.substring(eqIdx + 1).trim();
            if (name && value && !['path','domain','expires','max-age','secure','httponly','samesite'].includes(name.toLowerCase())) {
                cookies.push({
                    domain: '',
                    flag: true,
                    path: '/',
                    secure: false,
                    expiration: 0,
                    name: name,
                    value: value
                });
            }
        }
    }

    return cookies;
}

// ============ ROUTES ============

// Health check for Render
app.get('/health', (req, res) => {
    res.json({ status: 'ok', uptime: process.uptime() });
});

// 1. Create session from cookies
app.post('/api/create-session', (req, res) => {
    const { cookies, domain } = req.body;

    if (!cookies || !cookies.trim()) {
        return res.status(400).json({ success: false, message: 'Cookies requis' });
    }

    const parsedCookies = parseNetscapeCookies(cookies);
    if (parsedCookies.length === 0) {
        return res.status(400).json({ success: false, message: 'Aucun cookie valide trouve' });
    }

    cleanOldSessions();

    const sessionId = generateToken();
    const targetDomain = domain || parsedCookies[0].domain.replace(/^\./, '') || 'unknown';

    sessions[sessionId] = {
        cookies: parsedCookies,
        domain: targetDomain,
        createdAt: Date.now(),
        used: 0
    };

    const magicLink = `${HOST}/go/${sessionId}`;

    res.json({
        success: true,
        message: 'Session cree!',
        sessionId: sessionId,
        domain: targetDomain,
        cookieCount: parsedCookies.length,
        magicLink: magicLink
    });
});

// 2. Proxy route - redirect to real site with cookies injected
app.get('/go/:sessionId', (req, res) => {
    const { sessionId } = req.params;
    const session = sessions[sessionId];

    if (!session) {
        return res.status(404).send(`
            <!DOCTYPE html>
            <html>
            <head><meta charset="UTF-8"><title>Session invalide</title>
            <style>
                body { font-family: 'Segoe UI', sans-serif; background: linear-gradient(135deg, #1a1a2e, #16213e); 
                       color: white; text-align: center; padding: 100px 20px; min-height: 100vh; margin: 0; }
                h1 { color: #e94560; margin-bottom: 15px; }
                p { color: #8892b0; font-size: 16px; }
                a { color: #00d2ff; text-decoration: none; font-weight: 600; }
                .box { background: rgba(255,255,255,0.05); border-radius: 16px; padding: 40px; max-width: 500px; margin: 0 auto; }
            </style></head>
            <body>
                <div class="box">
                    <h1>❌ Session invalide</h1>
                    <p>Cette session n\'existe pas ou a ete supprimee.</p>
                    <p style="margin-top:20px;"><a href="/">← Retour a l\'accueil</a></p>
                </div>
            </body></html>
        `);
    }

    session.used++;

    // Set all cookies in the browser
    session.cookies.forEach(cookie => {
        try {
            let cookieStr = `${encodeURIComponent(cookie.name)}=${encodeURIComponent(cookie.value)}; Path=${cookie.path || '/'}`;

            if (cookie.domain) {
                const domain = cookie.domain.replace(/^\./, '');
                cookieStr += `; Domain=${domain}`;
            }

            if (cookie.secure) {
                cookieStr += '; Secure';
            }

            if (cookie.expiration > 0) {
                const expires = new Date(cookie.expiration * 1000).toUTCString();
                cookieStr += `; Expires=${expires}`;
            }

            res.append('Set-Cookie', cookieStr);
        } catch (e) {
            console.log('Cookie ignore:', cookie.name);
        }
    });

    const targetUrl = `https://${session.domain}`;

    res.send(`
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Redirection vers ${session.domain}...</title>
            <style>
                * { margin: 0; padding: 0; box-sizing: border-box; }
                body { 
                    font-family: 'Poppins', 'Segoe UI', sans-serif; 
                    background: linear-gradient(135deg, #0f0c29, #302b63, #24243e); 
                    color: white; 
                    text-align: center; 
                    padding: 60px 20px;
                    min-height: 100vh;
                }
                .container { max-width: 600px; margin: 0 auto; }
                .success-icon {
                    width: 100px; height: 100px;
                    background: linear-gradient(135deg, #00d2ff, #3a7bd5);
                    border-radius: 50%;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    font-size: 50px;
                    margin-bottom: 25px;
                    box-shadow: 0 15px 40px rgba(0, 210, 255, 0.4);
                    animation: bounce 1s ease;
                }
                @keyframes bounce { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.2); } }
                h1 { color: #00d2ff; margin-bottom: 10px; font-size: 28px; }
                .subtitle { color: #a0a0c0; font-size: 16px; margin-bottom: 30px; }
                .loader { 
                    width: 50px; height: 50px; 
                    border: 4px solid rgba(255,255,255,0.1); 
                    border-top-color: #00d2ff; 
                    border-radius: 50%; 
                    animation: spin 1s linear infinite; 
                    margin: 20px auto;
                }
                @keyframes spin { to { transform: rotate(360deg); } }
                .countdown { color: #00d2ff; font-weight: 700; font-size: 24px; }
                .cookies-box { 
                    background: rgba(0,0,0,0.3); 
                    border: 1px solid rgba(0,210,255,0.2);
                    border-radius: 16px; 
                    padding: 20px; 
                    margin: 30px 0;
                    text-align: left;
                }
                .cookies-box h3 { color: #00d2ff; margin-bottom: 15px; font-size: 14px; }
                .cookie-item { 
                    display: flex;
                    justify-content: space-between;
                    padding: 10px 0; 
                    border-bottom: 1px solid rgba(255,255,255,0.05); 
                    font-size: 13px;
                }
                .cookie-item:last-child { border-bottom: none; }
                .cookie-name { color: #00d2ff; font-weight: 600; }
                .cookie-domain { color: #e94560; font-size: 11px; }
                .btn {
                    display: inline-block;
                    background: linear-gradient(135deg, #00d2ff, #3a7bd5);
                    color: white;
                    padding: 16px 40px;
                    border-radius: 14px;
                    text-decoration: none;
                    font-weight: 700;
                    font-size: 16px;
                    margin-top: 20px;
                    box-shadow: 0 10px 30px rgba(0,210,255,0.4);
                    transition: all 0.3s;
                    border: none;
                    cursor: pointer;
                }
                .btn:hover {
                    transform: translateY(-2px);
                    box-shadow: 0 15px 40px rgba(0,210,255,0.5);
                }
                .stats { display: flex; gap: 15px; justify-content: center; margin: 20px 0; }
                .stat { background: rgba(0,0,0,0.2); border-radius: 12px; padding: 15px 25px; }
                .stat-value { font-size: 24px; font-weight: 700; color: #00d2ff; }
                .stat-label { color: #a0a0c0; font-size: 12px; }
            </style>
        </head>
        <body>
            <div class="container">
                <div class="success-icon">🍪</div>
                <h1>Cookies Transférés!</h1>
                <p class="subtitle">${session.cookies.length} cookies ont été définis pour <strong style="color:#00d2ff;">${session.domain}</strong></p>

                <div class="stats">
                    <div class="stat">
                        <div class="stat-value">${session.cookies.length}</div>
                        <div class="stat-label">Cookies</div>
                    </div>
                    <div class="stat">
                        <div class="stat-value">${session.used}</div>
                        <div class="stat-label">Utilisations</div>
                    </div>
                </div>

                <div class="loader"></div>
                <p>Redirection automatique dans <span id="countdown" class="countdown">5</span> secondes...</p>

                <div class="cookies-box">
                    <h3>📋 Cookies transférés:</h3>
                    ${session.cookies.map(c => `
                        <div class="cookie-item">
                            <span class="cookie-name">${c.name}</span>
                            <span class="cookie-domain">${c.domain || session.domain}</span>
                        </div>
                    `).join('')}
                </div>

                <a class="btn" href="${targetUrl}" target="_blank">🌐 Ouvrir ${session.domain} maintenant</a>

                <p style="color:#a0a0c0; font-size:12px; margin-top:30px;">
                    Si le site ne s'ouvre pas automatiquement, cliquez sur le bouton ci-dessus.
                </p>
            </div>

            <script>
                let count = 5;
                const timer = setInterval(() => {
                    count--;
                    document.getElementById('countdown').textContent = count;
                    if (count <= 0) {
                        clearInterval(timer);
                        window.location.href = '${targetUrl}';
                    }
                }, 1000);
            </script>
        </body>
        </html>
    `);
});

// 3. Check session info
app.get('/api/session/:sessionId', (req, res) => {
    const session = sessions[req.params.sessionId];
    if (!session) {
        return res.status(404).json({ success: false, message: 'Session non trouvee' });
    }

    res.json({
        success: true,
        domain: session.domain,
        cookieCount: session.cookies.length,
        used: session.used,
        createdAt: session.createdAt
    });
});

// 4. Main page
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
    console.log('========================================');
    console.log('  COOKIE PROXY - PRODUCTION');
    console.log('========================================');
    console.log('URL:', HOST);
    console.log('Port:', PORT);
    console.log('========================================');
});
