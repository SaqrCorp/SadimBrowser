#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

"""Serves the screenshot fixture as https://news.example/ on this machine, for scripts/shots/capture.py.

  python3 scripts/shots/serve.py [--root scripts/shots/fixture] [--port 8443] [--ca-dir /tmp/shots-ca]

A browser cannot be pointed at a port for https://news.example/ without the address bar saying so, and the site
panel has to read "news.example" and "Connection secure" exactly as it does in the published captures. So this is
an HTTP CONNECT proxy on 127.0.0.1:8443 that answers for news.example only: the browser is told (by capture.py's
PAC file) to send that one host here, the CONNECT is answered, and the TLS session that follows is this machine's
own server certificate for news.example, signed by a CA made here on first run. capture.py adds that CA to the
profile as trusted, so the connection really is secure rather than overridden.

Nothing leaves the machine: the fixture's only off-origin requests are the ad and tracker hosts the page names,
and SShield stops them before they are sent.

Standard library only. Needs openssl for the first run's certificates.
"""

import argparse
import os
import socket
import ssl
import subprocess
import threading
import time

def ensure_ca(ca_dir):
    """(ca_der_b64_path, cert, key) for news.example, made on first run."""
    os.makedirs(ca_dir, exist_ok=True)
    ca_crt = os.path.join(ca_dir, "ca.crt")
    ca_key = os.path.join(ca_dir, "ca.key")
    srv_crt = os.path.join(ca_dir, "server.crt")
    srv_key = os.path.join(ca_dir, "server.key")
    if not (os.path.exists(ca_crt) and os.path.exists(srv_crt)):
        subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", ca_key,
                        "-out", ca_crt, "-days", "60", "-subj", "/CN=Sadim screenshot fixture CA"],
                       check=True, capture_output=True)
        csr = os.path.join(ca_dir, "server.csr")
        subprocess.run(["openssl", "req", "-newkey", "rsa:2048", "-nodes", "-keyout", srv_key, "-out", csr,
                        "-subj", "/CN=news.example"], check=True, capture_output=True)
        ext = os.path.join(ca_dir, "ext.cnf")
        with open(ext, "w") as f:
            f.write("subjectAltName=DNS:news.example,DNS:www.news.example\n"
                    "basicConstraints=CA:FALSE\nextendedKeyUsage=serverAuth\n")
        subprocess.run(["openssl", "x509", "-req", "-in", csr, "-CA", ca_crt, "-CAkey", ca_key,
                        "-CAcreateserial", "-out", srv_crt, "-days", "60", "-extfile", ext],
                       check=True, capture_output=True)
    der = os.path.join(ca_dir, "ca.der.b64")
    with open(der, "wb") as f:
        f.write(subprocess.run(["openssl", "x509", "-in", ca_crt, "-outform", "DER"],
                               check=True, capture_output=True).stdout)
    with open(der, "rb") as f:
        import base64
        with open(os.path.join(ca_dir, "ca.b64"), "w") as g:
            g.write(base64.b64encode(f.read()).decode())
    return os.path.join(ca_dir, "ca.b64"), srv_crt, srv_key


def read_head(sock):
    data = b""
    while b"\r\n\r\n" not in data:
        chunk = sock.recv(65536)
        if not chunk:
            return None
        data += chunk
        if len(data) > 1 << 20:
            return None
    return data


def serve_http(tls, root, log):
    while True:
        head = read_head(tls)
        if head is None:
            return
        request = head.split(b"\r\n\r\n", 1)[0].decode("latin-1")
        if not request:
            return
        method, target, _ = request.split(" ")[:3]
        log(f"{method} {target}")
        path = target.split("?", 1)[0]
        if path.endswith("/"):
            path += "index.html"
        file = os.path.join(root, path.lstrip("/"))
        if not os.path.isfile(file):
            body = b"<h1>404</h1>"
            tls.sendall(b"HTTP/1.1 404 Not Found\r\nContent-Type: text/html\r\nContent-Length: %d\r\n"
                        b"Connection: keep-alive\r\n\r\n" % len(body) + body)
            continue
        with open(file, "rb") as f:
            body = f.read()
        tls.sendall(b"HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: %d\r\n"
                    b"Cache-Control: no-store\r\nConnection: keep-alive\r\n\r\n" % len(body) + body)


def handle(conn, ctx, root, log):
    try:
        head = read_head(conn)
        if head is None:
            conn.close()
            return
        first = head.split(b"\r\n", 1)[0].decode("latin-1")
        log("CONNECT " + first)
        if not first.startswith("CONNECT news.example:443"):
            conn.sendall(b"HTTP/1.1 421 Misdirected Request\r\nContent-Length: 0\r\n\r\n")
            conn.close()
            return
        conn.sendall(b"HTTP/1.1 200 Connection Established\r\n\r\n")
        tls = ctx.wrap_socket(conn, server_side=True)
        serve_http(tls, root, log)
        tls.close()
    except Exception as error:  # a browser hanging up is normal
        log(f"closed: {error!r}")
        try:
            conn.close()
        except OSError:
            pass


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    here = os.path.dirname(os.path.abspath(__file__))
    parser.add_argument("--root", default=os.path.join(here, "fixture"))
    parser.add_argument("--port", type=int, default=8443)
    parser.add_argument("--ca-dir", default="/tmp/shots-ca")
    parser.add_argument("--log", default="/tmp/shots-serve.log")
    args = parser.parse_args()
    ca_b64, cert, key = ensure_ca(args.ca_dir)
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain(cert, key)
    server = socket.socket()
    server.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    server.bind(("127.0.0.1", args.port))
    server.listen(64)

    def log(line):
        with open(args.log, "a", encoding="utf-8") as f:
            f.write(f"{time.strftime('%H:%M:%S')} {line}\n")

    log(f"serving {args.root} for news.example on 127.0.0.1:{args.port}; CA base64 at {ca_b64}")
    print(ca_b64, flush=True)
    while True:
        conn, _ = server.accept()
        threading.Thread(target=handle, args=(conn, ctx, args.root, log), daemon=True).start()


if __name__ == "__main__":
    main()
