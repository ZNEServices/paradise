const { Events } = require('discord.js');
const http = require('http');
const url = require('url');
const path = require('path');
const fs = require('fs').promises;
const crypto = require('crypto');
const querystring = require('querystring');

const PORT = 1003;
const PASSWORD = '10083ghgh';
const DATA_ROOT = path.resolve(process.cwd(), 'data');
const SESSION_COOKIE_NAME = 'rynzen_admin_session';

const MAX_ATTEMPTS = 5;
const LOCKOUT_DURATION = 5 * 60 * 1000;

const sessions = {};
const loginAttempts = {};
const ipBlacklist = new Set();

const HASHED_PASSWORD = crypto.createHash('sha256').update(PASSWORD).digest();

async function logAdminAction(client, ip, action, details) {
    if (!client || !client.isReady() || !client.config?.LOG_CHANNEL_ID) return;
    try {
        const logChannel = await client.channels.fetch(client.config.LOG_CHANNEL_ID);
        if (logChannel && logChannel.isTextBased()) {
            const logMessage = `[admin panel] **ip:** \`${ip}\` | **action:** \`${action}\`\n**details:** ${details}`;
            await logChannel.send({ content: logMessage.slice(0, 2000), allowedMentions: { parse: [] } });
        }
    } catch (e) {
        console.error('[admin panel] failed to send log message:', e);
    }
}

function getIp(req) {
    return req.headers['x-forwarded-for']?.split(',')[0].trim() || req.socket.remoteAddress;
}

function checkBruteForce(ip) {
    if (ipBlacklist.has(ip)) return false;

    const attempt = loginAttempts[ip];
    if (attempt && attempt.count >= MAX_ATTEMPTS && Date.now() - attempt.lastAttempt < LOCKOUT_DURATION) {
        ipBlacklist.add(ip);
        setTimeout(() => ipBlacklist.delete(ip), LOCKOUT_DURATION * 2);
        console.log(`[admin panel] ip ${ip} blacklisted for brute force.`);
        return false;
    }
    return true;
}

function recordFailedLogin(ip) {
    if (!loginAttempts[ip] || Date.now() - loginAttempts[ip].lastAttempt > LOCKOUT_DURATION) {
        loginAttempts[ip] = { count: 1, lastAttempt: Date.now() };
    } else {
        loginAttempts[ip].count++;
        loginAttempts[ip].lastAttempt = Date.now();
    }
}

function validateSession(req) {
    const cookieHeader = req.headers.cookie;
    if (!cookieHeader) return false;
    const cookies = querystring.parse(cookieHeader, '; ');
    const sessionId = cookies[SESSION_COOKIE_NAME];
    if (!sessionId || !sessions[sessionId]) return false;
    if (Date.now() > sessions[sessionId].expires) {
        delete sessions[sessionId];
        return false;
    }
    return true;
}

async function resolveSecurePath(userPath) {
    if (typeof userPath !== 'string') {
        userPath = '';
    }
    const safePath = path.normalize(userPath).replace(/^(\.\.(\/|\\|$))+/, '');
    const resolvedPath = path.join(DATA_ROOT, safePath);

    if (!resolvedPath.startsWith(DATA_ROOT)) {
        throw new Error('access denied: path traversal attempt');
    }
    return resolvedPath;
}

const serveLoginPage = (res) => {
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>rynzen admin login</title>
            <meta name="viewport" content="width=device-width, initial-scale=1">
            <style>
                body { background-color: #121212; color: #e0e0e0; font-family: sans-serif; display: flex; justify-content: center; align-items: center; height: 100vh; margin: 0; }
                .login-box { background-color: #1e1e1e; padding: 40px; border-radius: 8px; box-shadow: 0 0 15px rgba(0,0,0,0.5); text-align: center; }
                h1 { margin-top: 0; }
                input { width: calc(100% - 20px); padding: 10px; margin-top: 20px; border: 1px solid #333; background-color: #252525; color: #e0e0e0; border-radius: 4px; }
                button { width: 100%; padding: 10px; margin-top: 20px; border: none; background-color: #5865F2; color: white; border-radius: 4px; cursor: pointer; font-size: 16px; }
                button:hover { background-color: #4752C4; }
            </style>
        </head>
        <body>
            <div class="login-box">
                <h1>admin panel</h1>
                <form method="post" action="/login">
                    <input type="password" name="password" placeholder="password" required>
                    <button type="submit">login</button>
                </form>
            </div>
        </body>
        </html>
    `);
};

const servePanel = (res) => {
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(`
        <!DOCTYPE html><html><head><title>admin panel</title><meta name="viewport" content="width=device-width, initial-scale=1">
        <script src="https://unpkg.com/lucide@latest"></script>
        <style>
        body{background-color:#121212;color:#e0e0e0;font-family:monospace;margin:20px}
        #path-display { margin-bottom: 10px; font-size: 1.1em; }
        #path-display a { color: #87CEEB; text-decoration: none; cursor: pointer; }
        #path-display a:hover { text-decoration: underline; }
        #file-list ul{list-style:none;padding:0}
        #file-list li{cursor:pointer;padding:5px;border-radius:3px; display: flex; align-items: center;}
        #file-list li i { margin-right: 8px; width: 16px; height: 16px; }
        #file-list li:hover{background-color:#333}
        .folder{color:#87CEEB} .file{color:#98FB98}
        #editor-container{margin-top:20px}
        textarea{width:100%;height:50vh;background-color:#1e1e1e;color:#e0e0e0;border:1px solid #333;padding:10px;box-sizing:border-box}
        button{padding:8px 15px;border:none;background-color:#5865F2;color:white;cursor:pointer;border-radius:3px;margin-right:10px}
        button:hover{background-color:#4752C4} button:disabled{background-color:#555;cursor:not-allowed}
        .controls{margin:10px 0} input[type=text]{background-color:#252525;border:1px solid #333;color:#e0e0e0;padding:8px}
        </style></head><body>
        <h1>file manager (data/)</h1>
        <div id="path-display"></div>
        <div class="controls">
            <input type="text" id="new-name" placeholder="new file/folder name">
            <button id="create-file-btn">create file</button>
            <button id="create-folder-btn">create folder</button>
        </div>
        <div id="file-list"></div>
        <div id="editor-container" style="display:none">
            <h2>editor: <span id="current-file"></span></h2>
            <textarea id="editor"></textarea><br>
            <button id="save-btn">save</button>
            <button id="delete-btn" style="background-color:#ED4245">delete</button>
            <button id="close-btn">close</button>
        </div>
        <script>
            let currentDir = ''; let currentFile = '';
            let isDeleteConfirmationPending = false;
            let deleteTimeout = null;
            const pathDisplay = document.getElementById('path-display');
            const fileList = document.getElementById('file-list');
            const editorContainer = document.getElementById('editor-container');
            const editor = document.getElementById('editor');
            const currentFileSpan = document.getElementById('current-file');
            const deleteBtn = document.getElementById('delete-btn');

            async function fetchAPI(endpoint, options={}) {
                const res = await fetch(endpoint, options);
                if (!res.ok) { alert(\`error: \${res.statusText}\`); throw new Error('api request failed'); }
                return res;
            }

            function resetDeleteButton() {
                deleteBtn.textContent = 'delete';
                deleteBtn.style.backgroundColor = '#ED4245';
                isDeleteConfirmationPending = false;
                clearTimeout(deleteTimeout);
            }

            function updatePathDisplay(dir) {
                const pathParts = dir.split('/').filter(p => p);
                let pathHtml = \`<a onclick="loadFiles('')">data/</a>\`;
                let builtPath = '';
                pathParts.forEach((part, i) => {
                    builtPath += (i > 0 ? '/' : '') + part;
                    const finalPath = builtPath;
                    pathHtml += \` <a onclick="loadFiles('\${finalPath}')">\${part}</a> /\`;
                });
                pathDisplay.innerHTML = pathHtml;
            }

            async function loadFiles(dir) {
                try {
                    const res = await fetchAPI(\`/api/list?path=\${encodeURIComponent(dir)}\`);
                    const files = await res.json();
                    fileList.innerHTML = '<ul>' + 
                        files.filter(f=>f.isDir).map(f => \`<li class="folder" onclick="loadFiles('\${(dir ? dir + '/' : '') + f.name}')"><i data-lucide="folder"></i> \${f.name}</li>\`).join('') +
                        files.filter(f=>!f.isDir).map(f => \`<li class="file" onclick="loadFileContent('\${(dir ? dir + '/' : '') + f.name}')"><i data-lucide="file-text"></i> \${f.name}</li>\`).join('') +
                        '</ul>';
                    lucide.createIcons();
                    currentDir = dir;
                    updatePathDisplay(dir);
                    closeEditor();
                } catch (e) { console.error(e); }
            }

            async function loadFileContent(filePath) {
                resetDeleteButton();
                try {
                    const res = await fetchAPI(\`/api/get?path=\${encodeURIComponent(filePath)}\`);
                    const content = await res.text();
                    editor.value = content;
                    currentFile = filePath;
                    currentFileSpan.textContent = filePath;
                    editorContainer.style.display = 'block';
                } catch (e) { console.error(e); }
            }
            
            async function saveFile() {
                if (!currentFile) return;
                try {
                    await fetchAPI('/api/save', { method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({ path: currentFile, content: editor.value }) });
                    alert('file saved!');
                } catch (e) { console.error(e); }
            }

            async function deleteFile() {
                if (!currentFile) return;
                if (!isDeleteConfirmationPending) {
                    deleteBtn.textContent = 'confirm delete';
                    deleteBtn.style.backgroundColor = '#f0ad4e';
                    isDeleteConfirmationPending = true;
                    deleteTimeout = setTimeout(resetDeleteButton, 5000);
                    return;
                }
                try {
                    await fetchAPI('/api/delete', { method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({ path: currentFile }) });
                    alert('file deleted!');
                    const parentDir = currentFile.includes('/') ? currentFile.substring(0, currentFile.lastIndexOf('/')) : '';
                    loadFiles(parentDir);
                } catch (e) { console.error(e); resetDeleteButton(); }
            }

            async function create(type) {
                const name = document.getElementById('new-name').value;
                if (!name) { alert('name cannot be empty'); return; }
                const newPath = currentDir ? \`\${currentDir}/\${name}\` : name;
                try {
                    await fetchAPI('/api/create', { method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({ path: newPath, type: type }) });
                    document.getElementById('new-name').value = '';
                    loadFiles(currentDir);
                } catch (e) { console.error(e); }
            }

            function closeEditor() {
                editorContainer.style.display = 'none';
                currentFile = '';
                editor.value = '';
                resetDeleteButton();
            }
            
            document.getElementById('save-btn').onclick = saveFile;
            document.getElementById('delete-btn').onclick = deleteFile;
            document.getElementById('close-btn').onclick = closeEditor;
            document.getElementById('create-file-btn').onclick = () => create('file');
            document.getElementById('create-folder-btn').onclick = () => create('folder');

            loadFiles('');
        </script></body></html>
    `);
};

const handleApi = async (req, res, client, ip) => {
    const parsedUrl = url.parse(req.url, true);

    try {
        if (parsedUrl.pathname === '/api/list') {
            const dirPath = await resolveSecurePath(parsedUrl.query.path);
            const items = await fs.readdir(dirPath, { withFileTypes: true });
            const files = items.map(item => ({ name: item.name, isDir: item.isDirectory() }));
            res.writeHead(200, { 'content-type': 'application/json' });
            res.end(JSON.stringify(files));
        } else if (parsedUrl.pathname === '/api/get') {
            const filePath = await resolveSecurePath(parsedUrl.query.path);
            const content = await fs.readFile(filePath, 'utf8');
            res.writeHead(200, { 'content-type': 'text/plain' });
            res.end(content);
        } else {
            let body = '';
            req.on('data', chunk => body += chunk);
            req.on('end', async () => {
                try {
                    const data = JSON.parse(body);
                    const targetPath = await resolveSecurePath(data.path);

                    if (parsedUrl.pathname === '/api/save') {
                        await fs.writeFile(targetPath, data.content || '');
                        await logAdminAction(client, ip, 'file save', `saved file: \`${data.path}\``);
                        res.writeHead(200).end();
                    } else if (parsedUrl.pathname === '/api/delete') {
                        const stats = await fs.stat(targetPath);
                        if (stats.isDirectory()) {
                            await fs.rm(targetPath, { recursive: true });
                        } else {
                            await fs.unlink(targetPath);
                        }
                        await logAdminAction(client, ip, 'delete', `deleted item: \`${data.path}\``);
                        res.writeHead(200).end();
                    } else if (parsedUrl.pathname === '/api/create') {
                        if (data.type === 'folder') {
                            await fs.mkdir(targetPath);
                        } else {
                            await fs.writeFile(targetPath, '');
                        }
                        await logAdminAction(client, ip, 'create', `created ${data.type}: \`${data.path}\``);
                        res.writeHead(200).end();
                    } else {
                        res.writeHead(404).end('not found');
                    }
                } catch (e) {
                    res.writeHead(500).end(e.message);
                }
            });
        }
    } catch (e) {
        res.writeHead(500).end(e.message);
    }
};

const requestHandler = (client) => (req, res) => {
    const ip = getIp(req);
    if (!checkBruteForce(ip)) {
        res.writeHead(429, { 'content-type': 'text/plain' });
        res.end('too many requests. you have been locked out.');
        return;
    }

    const parsedUrl = url.parse(req.url);
    if (req.method === 'POST' && parsedUrl.pathname === '/login') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', async () => {
            const postData = querystring.parse(body);
            const passHash = crypto.createHash('sha256').update(postData.password || '').digest();

            if (crypto.timingSafeEqual(passHash, HASHED_PASSWORD)) {
                await logAdminAction(client, ip, 'login success', 'successful login.');
                delete loginAttempts[ip];
                const sessionId = crypto.randomBytes(32).toString('hex');
                sessions[sessionId] = { ip, expires: Date.now() + 8 * 60 * 60 * 1000 };
                res.writeHead(302, { 'location': '/', 'set-cookie': `${SESSION_COOKIE_NAME}=${sessionId}; HttpOnly; Path=/; SameSite=Strict` });
                res.end();
            } else {
                recordFailedLogin(ip);
                await logAdminAction(client, ip, 'login fail', `failed login attempt. total attempts: ${loginAttempts[ip]?.count || 1}`);
                res.writeHead(302, { 'location': '/' });
                res.end();
            }
        });
        return;
    }

    const isAuthenticated = validateSession(req);
    if (!isAuthenticated) {
        serveLoginPage(res);
        return;
    }

    if (parsedUrl.pathname.startsWith('/api/')) {
        handleApi(req, res, client, ip);
    } else {
        servePanel(res);
    }
};

module.exports = {
    name: Events.ClientReady,
    once: true,
    execute(client) {
        http.createServer(requestHandler(client)).listen(PORT, () => {
            console.log(`[admin panel] secure web server running on port ${PORT}`);
        });

        setInterval(() => {
            const now = Date.now();
            for (const sid in sessions) {
                if (now > sessions[sid].expires) delete sessions[sid];
            }
            for (const ip in loginAttempts) {
                if (now - loginAttempts[ip].lastAttempt > LOCKOUT_DURATION) delete loginAttempts[ip];
            }
        }, 5 * 60 * 1000);
    }
};
