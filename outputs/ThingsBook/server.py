"""Serve only AnF Books' static UI on a fixed loopback origin."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from urllib.parse import unquote, urlsplit
import posixpath
import webbrowser
import sys

ROOT = Path(__file__).resolve().parent
HOST, PORT = '127.0.0.1', 8765
URL = f'http://{HOST}:{PORT}'

class Handler(SimpleHTTPRequestHandler):
    # Fixed types for everything the app serves. Python otherwise asks the operating system, and on
    # Windows the registry often maps .js/.mjs to text/plain or nothing; with nosniff the browser then
    # refuses the pdf.js worker and scripts, so PDFs never open.
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
        '.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript', '.css':'text/css',
        '.json':'application/json', '.wasm':'application/wasm', '.svg':'image/svg+xml', '.png':'image/png',
        '.jpg':'image/jpeg', '.ico':'image/x-icon', '.ttf':'font/ttf', '.otf':'font/otf', '.woff':'font/woff',
        '.woff2':'font/woff2', '.txt':'text/plain', '.md':'text/plain', '.bcmap':'application/octet-stream',
        '.pfb':'application/octet-stream', '.gz':'application/gzip', '.traineddata':'application/octet-stream', '.mp3':'audio/mpeg'}
    # The only routes served: the app's own files, plus asset folders. Everything
    # else under ROOT (server.py, a stray .env, ...) stays private.
    FILES = ('/index.html', '/tools.html', '/app.js', '/style.css', '/reader.js', '/reader.css', '/thumb-targets.css', '/pdf.worker.mjs')
    DIRS = ('/vendor/', '/cmaps/', '/wasm/', '/standard_fonts/')

    def target(self):
        # Decode and normalize BEFORE the allowlist check, so the route judged is
        # the route served: /vendor/../.env, /vendor/%2e%2e/.env and friends all
        # collapse to /.env here and are refused, instead of passing on their
        # /vendor/ prefix and being resolved by the file handler afterwards.
        route = unquote(urlsplit(self.path).path)
        if '\\' in route or ':' in route or '\x00' in route or (route != '/' and route.endswith('/')):
            return None  # no Windows separators/drives/streams, no NUL, no directories (no listing)
        route = posixpath.normpath(route)
        if route == '/':
            route = '/index.html'
        if route not in self.FILES and not route.startswith(self.DIRS):
            return None
        if any(part.startswith('.') for part in route.split('/')):
            return None  # no dotfiles, even inside an asset folder
        try:
            target = (ROOT / route.lstrip('/')).resolve()
            served = '/' + target.relative_to(ROOT).as_posix()
            # A symlink inside an asset folder must not smuggle in a private file:
            # the resolved path itself has to be an allowed route too.
            if served not in self.FILES and not served.startswith(self.DIRS):
                return None
            if any(part.startswith('.') for part in served.split('/')):
                return None
            return target if target.is_file() else None
        except (OSError, RuntimeError, ValueError):
            # Outside the served root, a symlink loop, an overlong name, ...:
            # refuse the route instead of dropping the connection.
            return None

    def allowed(self):
        return self.target() is not None

    def translate_path(self, path):
        # Serve exactly the file target() approved; never re-parse the raw URL,
        # so check and serve cannot disagree about what a path means.
        target = self.target()
        return str(target) if target is not None else str(ROOT / '.not-served')

    def list_directory(self, path):
        self.send_error(404)
        return None

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def do_GET(self):
        if not self.allowed():
            self.send_error(404)
            return
        super().do_GET()

    def do_HEAD(self):
        if not self.allowed():
            self.send_error(404)
            return
        super().do_HEAD()

    def end_headers(self):
        # no-cache, not no-store: the browser may keep the app's own static
        # files but must revalidate every one, and SimpleHTTPRequestHandler
        # answers an unchanged file with 304. Updates are still picked up on
        # the next start; unchanged scripts are not re-read in full.
        self.send_header('Cache-Control', 'no-cache')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.send_header('X-Frame-Options', 'DENY')
        super().end_headers()

if __name__ == '__main__':
    try:
        server = ThreadingHTTPServer((HOST, PORT), Handler)
    except OSError:
        print(f'Port {PORT} is already in use. If AnF Books is running, open {URL}.')
        print('Otherwise, close the program using this port and try again.')
        sys.exit(1)
    print(f'AnF Books is ready at {URL}\nKeep this window open while reading. Press Ctrl+C to stop.')
    if '--no-browser' not in sys.argv:
        webbrowser.open(URL)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
