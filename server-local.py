"""Servidor HTTP local leve para visualizar o Site TKST e a rota /admin sem cache obsoleto."""

import http.server
import os
import sys
import urllib.request

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 4173
ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
REMOTE_RANKING_URL = "https://site-tkst.albino-kira.workers.dev/api/ranking"


class TKSTLocalHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT_DIR, **kwargs)

    def do_GET(self):
        clean_path = self.path.split("?", 1)[0].split("#", 1)[0].rstrip("/")
        if clean_path == "/api/ranking":
            try:
                req = urllib.request.Request(REMOTE_RANKING_URL, headers={"User-Agent": "Mozilla/5.0"})
                with urllib.request.urlopen(req, timeout=12) as resp:
                    body = resp.read()
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.end_headers()
                self.wfile.write(body)
            except Exception:
                self.send_response(502)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.end_headers()
                self.wfile.write(b'{"ok":false}')
            return
        super().do_GET()

    def translate_path(self, path):
        clean_path = path.split("?", 1)[0].split("#", 1)[0].rstrip("/")
        if clean_path == "/admin":
            path = "/admin.html"
        return super().translate_path(path)

    def end_headers(self):
        # Evita cache obsoleto de HTML/CSS/JS entre atualizacoes no navegador
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()


if __name__ == "__main__":
    server = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), TKSTLocalHandler)
    print(f"Site TKST rodando em http://127.0.0.1:{PORT}/ (Ctrl+C para encerrar)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        server.shutdown()
