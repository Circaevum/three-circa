#!/usr/bin/env node
/**
 * Simple HTTPS server for WebXR testing
 * 
 * Usage: node https-server.js [port]
 * Default port: 8443
 * 
 * Access from Quest: https://YOUR_IP:8443
 * You'll need to accept the self-signed certificate warning
 */

const https = require('https');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const os = require('os');

const port = process.argv[2] || 8443;
const webDir = __dirname;

// Keep the development private key outside the served directory.
function generateTlsOptions() {
    const tlsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'circaevum-webxr-'));
    const keyPath = path.join(tlsDir, 'key.pem');
    const certPath = path.join(tlsDir, 'cert.pem');

    try {
        execFileSync('openssl', [
            'req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1',
            '-sha256', '-keyout', keyPath, '-out', certPath, '-days', '1', '-nodes',
            '-subj', '/CN=localhost'
        ], { stdio: ['ignore', 'ignore', 'inherit'] });
        return { key: fs.readFileSync(keyPath), cert: fs.readFileSync(certPath) };
    } finally {
        fs.rmSync(tlsDir, { recursive: true, force: true });
    }
}

const options = generateTlsOptions();

const server = https.createServer(options, (req, res) => {
    // Simple file server
    let filePath = path.join(webDir, req.url === '/' ? 'index.html' : req.url);
    
    // Security: prevent directory traversal
    if (!filePath.startsWith(webDir)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
    }

    // Default to index.html for directories
    if (fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, 'index.html');
    }

    // Check if file exists
    if (!fs.existsSync(filePath)) {
        res.writeHead(404);
        res.end('Not Found');
        return;
    }

    // Determine content type
    const ext = path.extname(filePath).toLowerCase();
    const contentTypes = {
        '.html': 'text/html',
        '.js': 'application/javascript',
        '.css': 'text/css',
        '.json': 'application/json',
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.gif': 'image/gif',
        '.svg': 'image/svg+xml',
        '.woff': 'font/woff',
        '.woff2': 'font/woff2'
    };
    const contentType = contentTypes[ext] || 'application/octet-stream';

    // Read and serve file
    fs.readFile(filePath, (err, data) => {
        if (err) {
            res.writeHead(500);
            res.end('Internal Server Error');
            return;
        }
        res.writeHead(200, { 'Content-Type': contentType });
        res.end(data);
    });
});

// Get local IP address
function getLocalIP() {
    const nets = os.networkInterfaces();
    for (const name of Object.keys(nets)) {
        for (const net of nets[name]) {
            if (net.family === 'IPv4' && !net.internal) {
                return net.address;
            }
        }
    }
    return 'localhost';
}

const localIP = getLocalIP();

server.listen(port, '0.0.0.0', () => {
    console.log('\n✅ HTTPS Server running!');
    console.log(`\n📱 Access from Quest:`);
    console.log(`   https://${localIP}:${port}`);
    console.log(`\n💻 Or locally:`);
    console.log(`   https://localhost:${port}`);
    console.log(`\n⚠️  You'll need to accept the self-signed certificate warning on Quest`);
    console.log(`   (This is safe for local development)\n`);
});
