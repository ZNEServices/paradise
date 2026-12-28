const http = require('http');
const fs = require('node:fs');
const path = require('node:path');
const url = require('url');
const crypto = require('crypto');

const api_port = 6666;
const grabber_port = 1002;
const grabber_dir = path.join(process.cwd(), 'data', 'grabbers');
if (!fs.existsSync(grabber_dir)) fs.mkdirSync(grabber_dir, { recursive: true });

function get_ip(req) {
    return req.headers['x-forwarded-for']?.split(',')[0].trim() || req.socket.remoteAddress;
}

function get_user_grabbers(user_id) {
    const user_path = path.join(grabber_dir, `${user_id}.json`);
    if (fs.existsSync(user_path)) {
        try { return JSON.parse(fs.readFileSync(user_path, 'utf8')); } catch (e) { return { grabbers: [] }; }
    }
    return { grabbers: [] };
}

function save_user_grabbers(user_id, data) {
    const user_path = path.join(grabber_dir, `${user_id}.json`);
    fs.writeFileSync(user_path, JSON.stringify(data, null, 2));
}

function set_cors(res) {
    res.setHeader('access-control-allow-origin', '*');
    res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS, DELETE');
    res.setHeader('access-control-allow-headers', 'content-type');
    res.setHeader('x-instance', 'rynzen-main');
}

const grabber_server = http.createServer(async (req, res) => {
    const parsed_url = url.parse(req.url, true);
    const path_name = parsed_url.pathname;

    if (path_name === '/ping') { res.writeHead(200); return res.end('pong'); }

    if (path_name.startsWith('/g/')) {
        const grabber_id = path_name.split('/')[2];
        const all_files = fs.readdirSync(grabber_dir);
        let target_grabber = null;
        let owner_id = null;

        for (const f of all_files) {
            const data = get_user_grabbers(f.replace('.json', ''));
            const found = data.grabbers.find(g => g.id === grabber_id);
            if (found) { target_grabber = found; owner_id = f.replace('.json', ''); break; }
        }

        if (target_grabber) {
            const ip = get_ip(req);
            const user_agent = req.headers['user-agent'] || 'unknown';
            target_grabber.logs.push({ ip, userAgent: user_agent, isBot: /bot|crawl|spider/i.test(user_agent), timestamp: new Date().toISOString() });
            const owner_data = get_user_grabbers(owner_id);
            const g_idx = owner_data.grabbers.findIndex(g => g.id === grabber_id);
            owner_data.grabbers[g_idx] = target_grabber;
            save_user_grabbers(owner_id, owner_data);
            res.writeHead(302, { 'location': target_grabber.redirectUrl || 'https://discord.com' });
            return res.end();
        }
    }
    res.writeHead(404); res.end('not found');
});

const api_server = http.createServer(async (req, res) => {
    set_cors(res);
    const parsed_url = url.parse(req.url, true);
    const path_name = parsed_url.pathname;
    const query = parsed_url.query;

    if (req.method === 'OPTIONS') return res.writeHead(204).end();
    if (path_name === '/ping') { res.writeHead(200); return res.end('pong'); }

    const user_id = query.user;
    if (!user_id) { res.writeHead(400); return res.end('missing user'); }

    if (path_name === '/api/list' || path_name === '/list') {
        const data = get_user_grabbers(user_id);
        res.writeHead(200, { 'content-type': 'application/json' });
        return res.end(JSON.stringify(data.grabbers));
    }

    if (path_name === '/api/create' || path_name === '/create') {
        const handle_create = (data) => {
            const user_data = get_user_grabbers(user_id);
            const new_id = data.id ? data.id.replace(/[^a-zA-Z0-9_-]/g, '') : crypto.randomBytes(4).toString('hex');
            const all_files = fs.readdirSync(grabber_dir);
            if (all_files.some(f => get_user_grabbers(f.replace('.json', '')).grabbers.some(g => g.id === new_id))) {
                res.writeHead(400); return res.end('taken');
            }
            const new_grabber = { id: new_id, redirectUrl: data.redirect || 'https://discord.com', logs: [], created: new Date().toISOString() };
            user_data.grabbers.push(new_grabber);
            save_user_grabbers(user_id, user_data);
            res.writeHead(200, { 'content-type': 'application/json' });
            res.end(JSON.stringify(new_grabber));
        };
        if (req.method === 'POST') {
            let body = '';
            req.on('data', chunk => body += chunk);
            req.on('end', () => { try { handle_create(JSON.parse(body)); } catch (e) { res.writeHead(400).end(); } });
        } else { handle_create(query); }
        return;
    }

    if (path_name === '/api/edit' || path_name === '/edit') {
        const handle_edit = (data) => {
            const grabber_id = query.id;
            const user_data = get_user_grabbers(user_id);
            const g_idx = user_data.grabbers.findIndex(g => g.id === grabber_id);
            if (g_idx === -1) { res.writeHead(404).end(); return; }
            if (data.new_id) {
                const new_id = data.new_id.replace(/[^a-zA-Z0-9_-]/g, '');
                if (new_id !== grabber_id) {
                     const all_files = fs.readdirSync(grabber_dir);
                     if (all_files.some(f => get_user_grabbers(f.replace('.json', '')).grabbers.some(g => g.id === new_id))) {
                         res.writeHead(400); return res.end('taken');
                     }
                     user_data.grabbers[g_idx].id = new_id;
                }
            }
            if (data.redirect) user_data.grabbers[g_idx].redirectUrl = data.redirect;
            save_user_grabbers(user_id, user_data);
            res.writeHead(200).end('ok');
        };
        if (req.method === 'POST') {
            let body = '';
            req.on('data', chunk => body += chunk);
            req.on('end', () => { try { handle_edit(JSON.parse(body)); } catch (e) { res.writeHead(400).end(); } });
        } else { handle_edit(query); }
        return;
    }

    if (path_name === '/api/delete' || path_name === '/delete') {
        const grabber_id = query.id;
        const user_data = get_user_grabbers(user_id);
        user_data.grabbers = user_data.grabbers.filter(g => g.id !== grabber_id);
        save_user_grabbers(user_id, user_data);
        res.writeHead(200).end('ok');
        return;
    }
    res.writeHead(404); res.end('not found');
});

module.exports = (client) => {
    grabber_server.listen(grabber_port, '0.0.0.0', () => {
        console.log(`grabber running on ${grabber_port}`);
    });
    api_server.listen(api_port, '0.0.0.0', () => {
        console.log(`api running on ${api_port}`);
    });
};
