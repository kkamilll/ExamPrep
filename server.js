const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');
const { exec } = require('child_process');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
  '.zip': 'application/zip',
  '.rar': 'application/x-rar-compressed',
  '.7z': 'application/x-7z-compressed',
  '.sql': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.php': 'text/plain; charset=utf-8',
  '.scss': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8'
};

const BASE_DIR = path.resolve(__dirname);

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function resolveSafePath(rawPath, defaultIndex = false) {
  let decoded;
  try {
    decoded = decodeURIComponent(String(rawPath || '').split('?')[0]);
  } catch {
    return null;
  }

  if (defaultIndex && (decoded === '/' || decoded === '')) {
    decoded = '/index.html';
  }

  // Strip leading slashes so path.resolve stays relative to BASE_DIR
  const stripped = decoded.replace(/^[\/\\]+/, '');
  const fullPath = path.resolve(BASE_DIR, stripped);

  // Enforce BASE_DIR boundary
  if (fullPath !== BASE_DIR && !fullPath.startsWith(BASE_DIR + path.sep)) {
    return null;
  }

  // Block hidden files/directories like .git, .env, .gitignore
  const rel = path.relative(BASE_DIR, fullPath);
  const segments = rel.split(path.sep).filter(Boolean);
  if (segments.some(seg => seg.startsWith('.'))) {
    return null;
  }

  return fullPath;
}

function serveStatic(req, res, filePath) {
  if (!filePath) {
    res.writeHead(403, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<h1>403 - Dostęp zabroniony</h1>');
    return;
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<h1>404 - Nie znaleziono pliku</h1><p>${escapeHtml(path.relative(BASE_DIR, filePath))}</p>`);
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const isAttachment = ['.zip', '.rar', '.7z'].includes(ext);

    const headers = {
      'Content-Type': contentType,
      'Content-Length': stats.size,
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-cache'
    };

    if (isAttachment) {
      headers['Content-Disposition'] = `attachment; filename="${path.basename(filePath)}"`;
    }

    res.writeHead(200, headers);
    const stream = fs.createReadStream(filePath);
    stream.pipe(res);
  });
}

function handleApiSource(req, res, query) {
  const fileRel = query.file;
  if (!fileRel) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Brak parametru file' }));
    return;
  }

  const fullPath = resolveSafePath(fileRel, false);
  if (!fullPath) {
    res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Dostęp zabroniony' }));
    return;
  }
  const safePath = path.relative(BASE_DIR, fullPath).replace(/\\/g, '/');

  fs.readFile(fullPath, 'utf8', (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Nie udało się odczytać pliku: ' + err.message }));
      return;
    }

    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*'
    });
    res.end(JSON.stringify({
      path: safePath,
      name: path.basename(fullPath),
      ext: ext.replace('.', ''),
      content: data
    }));
  });
}

const server = http.createServer((req, res) => {
  const reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = reqUrl.pathname;

  // API endpoints
  if (pathname === '/api/source') {
    const query = Object.fromEntries(reqUrl.searchParams.entries());
    handleApiSource(req, res, query);
    return;
  }

  if (pathname === '/api/data') {
    try {
      delete require.cache[require.resolve('./data.js')];
      const examData = require('./data.js');
      const payload = JSON.stringify(examData);
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-cache'
      });
      res.end(payload);
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'Nie udało się załadować danych: ' + err.message }));
    }
    return;
  }

  // Static file serving
  const targetFile = resolveSafePath(pathname, true);
  serveStatic(req, res, targetFile);
});

function openBrowser(targetUrl) {
  const platform = process.platform;
  let cmd = '';
  if (platform === 'win32') {
    cmd = `start "" "${targetUrl}"`;
  } else if (platform === 'darwin') {
    cmd = `open "${targetUrl}"`;
  } else {
    cmd = `xdg-open "${targetUrl}"`;
  }
  exec(cmd, () => {});
}

const HOST = '127.0.0.1';

function startServer(port = 3000) {
  server.listen(port, HOST, () => {
    const serverUrl = `http://localhost:${port}`;
    console.log('\n======================================================');
    console.log('  🎓 Exam Prep Dashboard (INF.03 / E.14 / EE.09)');
    console.log('======================================================');
    console.log(`  🌐 Serwer działa pod adresem: \x1b[36m${serverUrl}\x1b[0m`);
    console.log(`  📂 Katalog roboczy:           ${BASE_DIR}`);
    console.log('======================================================');
    console.log('  Naciśnij Ctrl+C, aby zatrzymać serwer.\n');

    // Auto-open browser on first run unless --no-open flag passed
    if (!process.argv.includes('--no-open')) {
      openBrowser(serverUrl);
    }
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.log(`Port ${port} jest zajęty, próba uruchomienia na porcie ${port + 1}...`);
      startServer(port + 1);
    } else {
      console.error('Błąd serwera:', err);
    }
  });
}

startServer(Number(process.env.PORT) || 3000);
