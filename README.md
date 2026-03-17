# Word ↔ PDF ↔ Images Converter

A simple web app that converts between Word, PDF, and images—**without asking for file access** on your machine. Word→PDF uses LibreOffice in the background (no system dialogs).

## Features

- **Word → PDF**: Upload a Word document (.docx or .doc), get a PDF. Uses LibreOffice headless—no permission prompts.
- **PDF → Word**: Upload a PDF and download a Word (.docx) file.
- **Images → PDF**: Upload one or more images (jpg, png, webp, gif, etc.); they become pages in a single PDF.
- **Sign PDF**: Upload a PDF, draw or upload your signature, choose page and position (e.g. bottom-right), then download the signed PDF.
- Drag-and-drop or click to upload (max 50 MB).
- Files are processed on the server and not stored.

## Requirements

- **Python 3.8+**
- **Word → PDF**: [LibreOffice](https://www.libreoffice.org/) (same on all platforms, no Word or system access needed):
  - **macOS**: `brew install --cask libreoffice`
  - **Linux**: `sudo apt install libreoffice` (or your package manager)
  - **Windows**: Install from [libreoffice.org](https://www.libreoffice.org/download/download/)

## Setup

1. Create a virtual environment (recommended):

   ```bash
   cd word-pdf-converter
   python3 -m venv venv
   source venv/bin/activate   # On Windows: venv\Scripts\activate
   ```

2. Install dependencies:

   ```bash
   pip install -r requirements.txt
   ```

3. Run the app:

   ```bash
   python app.py
   ```

4. Open **http://127.0.0.1:5000** in your browser.

## Usage

1. Choose **Word → PDF**, **PDF → Word**, **Images → PDF**, or **Sign PDF**.
2. Drop file(s) on the box or click to browse (Images → PDF supports multiple files; Sign PDF needs one PDF plus a drawn or uploaded signature).
3. For Sign PDF: pick the page number and position (bottom-right, center, etc.), then click **Add signature & download**.
4. The converted or signed file downloads automatically.

## Project structure

```
word-pdf-converter/
├── app.py              # Flask backend and conversion endpoints
├── requirements.txt
├── README.md
└── static/
    ├── index.html      # Single-page UI
    ├── styles.css      # Styles
    └── app.js          # Upload, convert, download logic
```

## API

- `POST /api/convert-to-pdf` — body: `file` (Word .docx/.doc). Returns PDF.
- `POST /api/convert-to-word` — body: `file` (PDF). Returns .docx.
- `POST /api/images-to-pdf` — body: `files` (one or more images). Returns a single PDF.
- `POST /api/sign-pdf` — body: `pdf` (file), `signature` (image file) or `signature_data` (base64 PNG), `page` (number), `position` (bottom-right, bottom-left, top-right, top-left, center). Returns the signed PDF.

Errors return JSON `{ "error": "message" }` with an appropriate HTTP status.
