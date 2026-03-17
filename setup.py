"""
py2app setup to build DocFlow as a macOS .app bundle.

Recommended (avoids RecursionError with heavy deps like sentence_transformers):
  pip install -r requirements-mac.txt
  python setup.py py2app -A

This builds an "alias" app that uses your current Python and venv instead of
copying every package, so you get a small .app that runs DocFlow.
"""
import os
from setuptools import setup

def static_files():
    base = "static"
    return [os.path.join(base, f) for f in os.listdir(base) if os.path.isfile(os.path.join(base, f))]

APP = ["desktop.py"]
DATA_FILES = [
    ("static", static_files()),
]
OPTIONS = {
    "argv_emulation": False,
    # Alias mode: .app uses current Python/site-packages (no full bundle = no modulegraph recursion)
    "alias": True,
    "packages": ["flask", "werkzeug", "jinja2", "app", "chat_pdf", "webview"],
    "iconfile": None,
    "plist": {
        "CFBundleName": "DocFlow",
        "CFBundleDisplayName": "DocFlow",
        "CFBundleIdentifier": "com.docflow.app",
        "CFBundleVersion": "1.0.0",
        "CFBundleShortVersionString": "1.0.0",
        "NSHumanReadableCopyright": "DocFlow — Convert & Sign",
        "NSHighResolutionCapable": True,
    },
}

setup(
    name="DocFlow",
    app=APP,
    data_files=DATA_FILES,
    options={"py2app": OPTIONS},
    setup_requires=["py2app"],
)
