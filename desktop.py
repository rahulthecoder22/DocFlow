#!/usr/bin/env python3
"""
DocFlow macOS app launcher.
Starts the Flask server in a background thread and opens a native window (pywebview).
"""
import os
import sys
import threading
import time

# Run as a desktop app (no debug reloader, quiet console)
os.environ["DOCFLOW_DESKTOP"] = "1"

# Start Flask in a background thread before importing webview (avoids event-loop issues)
def run_flask():
    from app import app
    app.run(host="127.0.0.1", port=5001, debug=False, use_reloader=False, threaded=True)


def main():
    port = 5001
    url = f"http://127.0.0.1:{port}/"

    thread = threading.Thread(target=run_flask, daemon=True)
    thread.start()

    # Wait for server to be ready
    import urllib.request
    for _ in range(25):
        try:
            urllib.request.urlopen(url, timeout=1)
            break
        except Exception:
            time.sleep(0.2)
    else:
        print("DocFlow: server did not start in time.", file=sys.stderr)
        sys.exit(1)

    import webview
    window = webview.create_window(
        "DocFlow — Convert & Sign",
        url,
        width=1200,
        height=800,
        min_size=(800, 600),
    )
    webview.start()

    # Process exits when window is closed; daemon thread stops automatically


if __name__ == "__main__":
    main()
