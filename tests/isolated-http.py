"""Loopback-only static server for the isolated browser suites."""
from argparse import ArgumentParser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

class TestServer(ThreadingHTTPServer):
    # Browsers import hundreds of ESM files concurrently on the first load.
    request_queue_size = 256
    daemon_threads = True
    allow_reuse_address = True

parser = ArgumentParser()
parser.add_argument('--port', type=int, default=8765)
parser.add_argument('--directory', default=str(Path(__file__).resolve().parent.parent))
args = parser.parse_args()
with TestServer(('127.0.0.1', args.port), partial(SimpleHTTPRequestHandler, directory=args.directory)) as server:
    server.serve_forever()
