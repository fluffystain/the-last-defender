"""Headless Chrome smoke test. Serves the repo, opens tests/smoke/index.html and runs scenario.js.
Usage: python3 tests/smoke/run-smoke.py   (requires: pip install playwright; a Chrome/Chromium binary)"""
import json, os, sys, threading, functools, http.server, socketserver, shutil
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PORT = 8123

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

def serve():
    handler = functools.partial(Quiet, directory=ROOT)
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(('127.0.0.1', PORT), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd

def main():
    httpd = serve()
    chrome = shutil.which('google-chrome') or shutil.which('chromium') or shutil.which('chromium-browser')
    errors = []
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=chrome, args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required']) if chrome else p.chromium.launch()
        page = browser.new_page()
        page.on('pageerror', lambda e: errors.append(f'pageerror: {e}'))
        page.on('console', lambda m: errors.append(f'console.{m.type}: {m.text}') if m.type == 'error' else None)
        page.goto(f'http://127.0.0.1:{PORT}/tests/smoke/index.html')
        page.wait_for_function('window.__game && !document.getElementById("desktop").disabled', timeout=20000)
        status = page.inner_text('#status')
        try:
            result = page.evaluate('window.__smoke()')
        except Exception as e:  # noqa
            result = {'exception': str(e)}
        browser.close()
    httpd.shutdown()
    print(json.dumps({'landing_status': status, 'errors': errors, **result}, indent=2))
    ok = not errors and 'exception' not in result
    sys.exit(0 if ok else 1)

if __name__ == '__main__':
    main()
