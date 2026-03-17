"""
Word ↔ PDF Converter Web App
Flask backend with conversion endpoints.
Uses LibreOffice headless for Word→PDF (no system permission prompts).
"""
from pathlib import Path
_app_dir = Path(__file__).resolve().parent
try:
    from dotenv import load_dotenv
    load_dotenv()  # cwd and parents
    load_dotenv(_app_dir / ".env")  # project dir (overrides so project .env wins)
except ImportError:
    pass
import io
import os
import shutil
import subprocess
import tempfile

from flask import Flask, request, send_file, jsonify, Response, stream_with_context
from werkzeug.utils import secure_filename

app = Flask(__name__, static_folder=str(_app_dir / "static"), static_url_path="")
app.config["MAX_CONTENT_LENGTH"] = 50 * 1024 * 1024  # 50 MB max file size

ALLOWED_DOCX = {".docx", ".doc"}
ALLOWED_PDF = {".pdf"}
ALLOWED_IMAGES = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp", ".tiff", ".tif"}


def allowed_file(filename, extensions):
    return Path(filename).suffix.lower() in extensions


def extract_signature_to_png(image_bytes):
    """
    Load a signature image (photo/scan), denoise, remove all background,
    keep only clear dark signature strokes as clean black on full transparency.
    """
    from PIL import Image, ImageFilter
    img = Image.open(io.BytesIO(image_bytes))
    img = img.convert("RGB")
    w, h = img.size
    # Denoise: median filter removes speckles and scan texture
    img = img.filter(ImageFilter.MedianFilter(size=3))
    data = img.getdata()
    # Only keep pixels that are clearly signature ink (dark). Everything else transparent.
    # ink_threshold: only darker than this can be signature (reduces noise and gray blobs)
    ink_threshold = 130
    # Fade threshold: between this and ink_threshold use partial alpha for soft edges
    fade_threshold = 100
    new_data = []
    for item in data:
        r, g, b = item
        luminance = (r * 299 + g * 587 + b * 114) / 1000
        if luminance >= ink_threshold:
            new_data.append((0, 0, 0, 0))
        elif luminance <= fade_threshold:
            new_data.append((0, 0, 0, 255))
        else:
            # Soft edge between fade_threshold and ink_threshold
            alpha = int(255 * (1 - (luminance - fade_threshold) / (ink_threshold - fade_threshold)))
            new_data.append((0, 0, 0, max(0, min(255, alpha))))
    out = Image.new("RGBA", (w, h))
    out.putdata(new_data)
    # Remove small isolated black speckles (median on result cleans single-pixel noise)
    out = out.filter(ImageFilter.MedianFilter(size=3))
    bbox = out.getbbox()
    if bbox:
        out = out.crop(bbox)
    buf = io.BytesIO()
    out.save(buf, format="PNG", optimize=False)
    buf.seek(0)
    return buf.read()


def get_soffice_path():
    """Find LibreOffice soffice binary (avoids macOS permission prompts)."""
    mac_path = "/Applications/LibreOffice.app/Contents/MacOS/soffice"
    if shutil.which("soffice"):
        return "soffice"
    if os.path.isfile(mac_path):
        return mac_path
    if shutil.which("libreoffice"):
        return "libreoffice"
    return None


@app.route("/")
def index():
    return send_file(_app_dir / "static" / "index.html")


@app.route("/api/convert-to-pdf", methods=["POST"])
def convert_to_pdf():
    """Convert Word (.docx/.doc) to PDF."""
    if "file" not in request.files:
        return jsonify({"error": "No file provided"}), 400
    file = request.files["file"]
    if file.filename == "":
        return jsonify({"error": "No file selected"}), 400
    if not allowed_file(file.filename, ALLOWED_DOCX):
        return jsonify({"error": "Please upload a Word file (.docx or .doc)"}), 400

    soffice = get_soffice_path()
    if not soffice:
        return jsonify({
            "error": "LibreOffice is required for Word→PDF. Install it: macOS: brew install --cask libreoffice, Linux: sudo apt install libreoffice"
        }), 503

    try:
        with tempfile.TemporaryDirectory() as tmpdir:
            safe_name = secure_filename(file.filename) or "document.docx"
            input_path = os.path.join(tmpdir, safe_name)
            file.save(input_path)
            result = subprocess.run(
                [soffice, "--headless", "--convert-to", "pdf", "--outdir", tmpdir, input_path],
                capture_output=True,
                text=True,
                timeout=120,
            )
            if result.returncode != 0:
                return jsonify({"error": result.stderr or "Conversion failed"}), 500
            base = Path(safe_name).stem
            output_path = os.path.join(tmpdir, base + ".pdf")
            if not os.path.isfile(output_path):
                return jsonify({"error": "Conversion produced no output"}), 500
            return send_file(
                output_path,
                as_attachment=True,
                download_name=Path(file.filename).stem + ".pdf",
                mimetype="application/pdf",
            )
    except subprocess.TimeoutExpired:
        return jsonify({"error": "Conversion timed out"}), 504
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/convert-to-word", methods=["POST"])
def convert_to_word():
    """Convert PDF to Word (.docx)."""
    if "file" not in request.files:
        return jsonify({"error": "No file provided"}), 400
    file = request.files["file"]
    if file.filename == "":
        return jsonify({"error": "No file selected"}), 400
    if not allowed_file(file.filename, ALLOWED_PDF):
        return jsonify({"error": "Please upload a PDF file"}), 400

    try:
        with tempfile.TemporaryDirectory() as tmpdir:
            input_path = os.path.join(tmpdir, secure_filename(file.filename) or "document.pdf")
            file.save(input_path)
            output_path = os.path.join(tmpdir, "output.docx")
            from pdf2docx import parse
            parse(input_path, output_path)
            return send_file(
                output_path,
                as_attachment=True,
                download_name=Path(file.filename).stem + ".docx",
                mimetype="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            )
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/images-to-pdf", methods=["POST"])
def images_to_pdf():
    """Convert one or more images to a single PDF (one image per page)."""
    files = request.files.getlist("files")
    if not files or all(f.filename == "" for f in files):
        return jsonify({"error": "No files provided"}), 400
    valid = [f for f in files if f.filename and allowed_file(f.filename, ALLOWED_IMAGES)]
    if not valid:
        return jsonify({"error": "Please upload image files (e.g. .jpg, .png, .webp)"}), 400

    try:
        import io
        from PIL import Image
        images = []
        for f in valid:
            data = f.read()
            if not data:
                continue
            img = Image.open(io.BytesIO(data))
            img.load()
            if img.mode != "RGB":
                img = img.convert("RGB")
            images.append(img.copy())
        if not images:
            return jsonify({"error": "No valid images could be read"}), 400
        output = io.BytesIO()
        first, rest = images[0], images[1:]
        if rest:
            first.save(output, "PDF", save_all=True, append_images=rest)
        else:
            first.save(output, "PDF")
        output.seek(0)
        return send_file(
            output,
            as_attachment=True,
            download_name="images.pdf",
            mimetype="application/pdf",
        )
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/merge-pdf", methods=["POST"])
def merge_pdf():
    """Merge multiple PDFs into one, in the order given (pdf_0, pdf_1, ...)."""
    import fitz
    ordered = []
    idx = 0
    while True:
        f = request.files.get(f"pdf_{idx}")
        if f is None or not f.filename:
            break
        if not allowed_file(f.filename, ALLOWED_PDF):
            return jsonify({"error": f"File {f.filename} is not a PDF"}), 400
        ordered.append((f.filename, f.read()))
        idx += 1
    if not ordered:
        return jsonify({"error": "No PDF files provided. Add at least one PDF."}), 400
    try:
        out_doc = fitz.open()
        for name, data in ordered:
            src = fitz.open(stream=data, filetype="pdf")
            out_doc.insert_pdf(src, from_page=0, to_page=len(src) - 1)
            src.close()
        buf = io.BytesIO()
        out_doc.save(buf, deflate=True, garbage=4)
        out_doc.close()
        buf.seek(0)
        base = Path(ordered[0][0]).stem if ordered else "merged"
        return send_file(
            buf,
            as_attachment=True,
            download_name=f"{base}_merged.pdf",
            mimetype="application/pdf",
        )
    except Exception as e:
        return jsonify({"error": str(e)}), 500


def _parse_page_ranges(ranges_str, total_pages):
    """Parse '1-3,5,7' into list of (start, end) 0-based inclusive ranges. Max total_pages."""
    if not ranges_str or not ranges_str.strip():
        return None
    result = []
    for part in ranges_str.strip().split(","):
        part = part.strip()
        if "-" in part:
            a, b = part.split("-", 1)
            try:
                start = max(1, int(a.strip()))
                end = min(total_pages, int(b.strip()))
                if start <= end:
                    result.append((start - 1, end - 1))
            except ValueError:
                return None
        else:
            try:
                p = int(part)
                if 1 <= p <= total_pages:
                    result.append((p - 1, p - 1))
            except ValueError:
                return None
    return result if result else None


@app.route("/api/split-pdf", methods=["POST"])
def split_pdf():
    """Split one PDF into multiple files. mode=each_page (one file per page) or mode=ranges&ranges=1-3,5,7."""
    import fitz
    import zipfile
    if "pdf" not in request.files:
        return jsonify({"error": "No PDF file provided"}), 400
    f = request.files["pdf"]
    if not f.filename or not allowed_file(f.filename, ALLOWED_PDF):
        return jsonify({"error": "Please upload a PDF file"}), 400
    mode = (request.form.get("mode") or "each_page").strip().lower()
    ranges_str = request.form.get("ranges", "").strip()
    try:
        data = f.read()
        src = fitz.open(stream=data, filetype="pdf")
        total = len(src)
        src.close()
    except Exception as e:
        return jsonify({"error": f"Invalid PDF: {e}"}), 400
    if total == 0:
        return jsonify({"error": "PDF has no pages"}), 400
    if mode == "ranges" and ranges_str:
        ranges = _parse_page_ranges(ranges_str, total)
        if not ranges:
            return jsonify({"error": "Invalid ranges. Use e.g. 1-3,5,7-9"}), 400
    else:
        ranges = [(i, i) for i in range(total)]
    try:
        src = fitz.open(stream=data, filetype="pdf")
        zip_buf = io.BytesIO()
        base_name = Path(f.filename).stem
        with zipfile.ZipFile(zip_buf, "w", zipfile.ZIP_DEFLATED) as zf:
            for i, (start, end) in enumerate(ranges):
                part = fitz.open()
                part.insert_pdf(src, from_page=start, to_page=end)
                part_name = f"{base_name}_part_{i + 1}.pdf"
                part_buf = io.BytesIO()
                part.save(part_buf, deflate=True, garbage=4)
                part.close()
                part_buf.seek(0)
                zf.writestr(part_name, part_buf.read())
        src.close()
        zip_buf.seek(0)
        return send_file(
            zip_buf,
            as_attachment=True,
            download_name=f"{base_name}_split.zip",
            mimetype="application/zip",
        )
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/pdf-info", methods=["POST"])
def pdf_info():
    """Return page count of uploaded PDF (for split UI)."""
    if "pdf" not in request.files:
        return jsonify({"error": "No file"}), 400
    f = request.files["pdf"]
    if not f.filename or not allowed_file(f.filename, ALLOWED_PDF):
        return jsonify({"error": "Not a PDF"}), 400
    try:
        import fitz
        data = f.read()
        doc = fitz.open(stream=data, filetype="pdf")
        n = len(doc)
        doc.close()
        return jsonify({"pages": n})
    except Exception as e:
        return jsonify({"error": str(e)}), 400


@app.route("/api/compress-pdf", methods=["POST"])
def compress_pdf():
    """Compress a PDF to reduce file size (images downsampled and recompressed). Optionally target under 5 MB."""
    if "pdf" not in request.files:
        return jsonify({"error": "No PDF file provided"}), 400
    f = request.files["pdf"]
    if not f.filename or not allowed_file(f.filename, ALLOWED_PDF):
        return jsonify({"error": "Please upload a PDF file"}), 400
    target_mb = 5
    try:
        target_mb = max(1, min(50, int(request.form.get("target_mb", target_mb))))
    except (TypeError, ValueError):
        pass
    target_bytes = target_mb * 1024 * 1024
    try:
        import fitz
        pdf_bytes = f.read()
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        # Pass 1: downsample images and recompress (balance quality/size)
        doc.rewrite_images(dpi_threshold=150, dpi_target=96, quality=65, lossy=True, lossless=True)
        buf = io.BytesIO()
        doc.save(buf, deflate=True, garbage=4, deflate_images=True, deflate_fonts=True)
        doc.close()
        buf.seek(0)
        out = buf.getvalue()
        # Pass 2: if still over target, compress more aggressively
        if len(out) > target_bytes:
            doc2 = fitz.open(stream=out, filetype="pdf")
            doc2.rewrite_images(dpi_threshold=120, dpi_target=72, quality=50, lossy=True, lossless=True)
            buf2 = io.BytesIO()
            doc2.save(buf2, deflate=True, garbage=4, deflate_images=True, deflate_fonts=True)
            doc2.close()
            buf2.seek(0)
            out = buf2.getvalue()
        buf_final = io.BytesIO(out)
        buf_final.seek(0)
        name = Path(f.filename).stem + "_compressed.pdf"
        return send_file(
            buf_final,
            as_attachment=True,
            download_name=name,
            mimetype="application/pdf",
        )
    except Exception as e:
        return jsonify({"error": str(e)}), 500


def _signature_rect(page_rect, img_width, img_height, position, max_width=None):
    """Return fitz.Rect for signature placement. position: bottom-right, bottom-left, top-right, top-left, center."""
    if img_width <= 0 or img_height <= 0:
        return None
    if max_width is None:
        max_width = page_rect.width * 0.14
    scale = min(1, max_width / img_width)
    w = img_width * scale
    h = img_height * scale
    margin_x = 50
    margin_y = 50
    pr = page_rect
    if position == "bottom-right":
        x1 = pr.x1 - margin_x - w
        y1 = pr.y1 - margin_y - h
    elif position == "bottom-left":
        x1 = pr.x0 + margin_x
        y1 = pr.y1 - margin_y - h
    elif position == "top-right":
        x1 = pr.x1 - margin_x - w
        y1 = pr.y0 + margin_y
    elif position == "top-left":
        x1 = pr.x0 + margin_x
        y1 = pr.y0 + margin_y
    else:  # center
        x1 = pr.x0 + (pr.width - w) / 2
        y1 = pr.y0 + (pr.height - h) / 2
    return (x1, y1, x1 + w, y1 + h)


def _signature_rect_custom(page_rect, img_width, img_height, x_pct, y_pct, max_width=None):
    """Place signature at custom position. x_pct, y_pct are 0–100 (left, top of page)."""
    if img_width <= 0 or img_height <= 0:
        return None
    if max_width is None:
        max_width = page_rect.width * 0.14
    scale = min(1, max_width / img_width)
    w = img_width * scale
    h = img_height * scale
    pr = page_rect
    x1 = pr.x0 + pr.width * (float(x_pct) / 100.0)
    y1 = pr.y0 + pr.height * (float(y_pct) / 100.0)
    x1 = max(pr.x0, min(x1, pr.x1 - w))
    y1 = max(pr.y0, min(y1, pr.y1 - h))
    return (x1, y1, x1 + w, y1 + h)


@app.route("/api/pdf-preview", methods=["POST"])
def pdf_preview():
    """Return a PNG image of one page of the PDF for positioning the signature."""
    if "pdf" not in request.files:
        return jsonify({"error": "No PDF file provided"}), 400
    pdf_file = request.files["pdf"]
    if not pdf_file.filename or not pdf_file.filename.lower().endswith(".pdf"):
        return jsonify({"error": "Please upload a PDF file"}), 400
    page_num = max(1, min(int(request.form.get("page", 1)), 9999))
    try:
        import fitz
        import io
    except ImportError:
        return jsonify({"error": "PyMuPDF is required. Install with: pip install pymupdf"}), 503
    try:
        pdf_bytes = pdf_file.read()
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        if page_num > len(doc):
            doc.close()
            return jsonify({"error": f"PDF has only {len(doc)} page(s)."}), 400
        page = doc[page_num - 1]
        pix = page.get_pixmap(matrix=fitz.Matrix(2, 2), alpha=False)
        try:
            img_bytes = pix.pil_tobytes(format="PNG")
        except Exception:
            with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tmp:
                pix.save(tmp.name)
                with open(tmp.name, "rb") as f:
                    img_bytes = f.read()
                os.unlink(tmp.name)
        doc.close()
        buf = io.BytesIO(img_bytes)
        buf.seek(0)
        return send_file(buf, mimetype="image/png")
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/extract-signature", methods=["POST"])
def extract_signature():
    """Accept a photo/scan image; return PNG with only the signature (transparent background)."""
    if "file" not in request.files:
        return jsonify({"error": "No file provided"}), 400
    file = request.files["file"]
    if not file.filename:
        return jsonify({"error": "No file selected"}), 400
    if not allowed_file(file.filename, ALLOWED_IMAGES):
        return jsonify({"error": "Please upload an image (e.g. JPG, PNG)"}), 400
    try:
        raw = file.read()
        png_bytes = extract_signature_to_png(raw)
        return send_file(
            io.BytesIO(png_bytes),
            mimetype="image/png",
        )
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/sign-pdf", methods=["POST"])
def sign_pdf():
    """Add a signature image to a PDF page and return the signed PDF."""
    if "pdf" not in request.files:
        return jsonify({"error": "No PDF file provided"}), 400
    pdf_file = request.files["pdf"]
    if not pdf_file.filename or not pdf_file.filename.lower().endswith(".pdf"):
        return jsonify({"error": "Please upload a PDF file"}), 400
    signature = request.files.get("signature")
    signature_b64 = request.form.get("signature_data")
    if not signature and not signature_b64:
        return jsonify({"error": "Please draw or upload a signature"}), 400
    page_num = max(1, min(int(request.form.get("page", 1)), 9999))
    position = request.form.get("position", "bottom-right")
    if position not in ("bottom-right", "bottom-left", "top-right", "top-left", "center"):
        position = "bottom-right"
    x_pct = request.form.get("x_pct")
    y_pct = request.form.get("y_pct")
    use_custom_position = (
        x_pct is not None and y_pct is not None
        and str(x_pct).strip() != "" and str(y_pct).strip() != ""
    )

    import base64
    import io
    try:
        import fitz
    except ImportError:
        return jsonify({"error": "PyMuPDF is required for signing. Install with: pip install pymupdf"}), 503

    sig_bytes = None
    if signature and signature.filename:
        raw = signature.read()
        # Only extract from photos (JPG etc.). Already-extracted PNGs must be used as-is to preserve transparency.
        if signature.filename.lower().endswith(".png"):
            sig_bytes = raw
        else:
            try:
                sig_bytes = extract_signature_to_png(raw)
            except Exception as e:
                return jsonify({"error": f"Could not process signature image: {e}"}), 400
    elif signature_b64:
        try:
            sig_bytes = base64.b64decode(signature_b64.split(",", 1)[-1] if "," in signature_b64 else signature_b64)
        except Exception:
            return jsonify({"error": "Invalid signature image data"}), 400
    if not sig_bytes:
        return jsonify({"error": "Signature image is empty"}), 400

    try:
        pdf_bytes = pdf_file.read()
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        if page_num > len(doc):
            doc.close()
            return jsonify({"error": f"PDF has only {len(doc)} page(s). Requested page {page_num}."}), 400
        page = doc[page_num - 1]
        page_rect = page.rect

        img_width, img_height = None, None
        for fmt in ("png", "jpeg", "jpg"):
            try:
                img_doc = fitz.open(stream=sig_bytes, filetype=fmt)
                if img_doc.page_count:
                    img_rect = img_doc[0].rect
                    img_width, img_height = img_rect.width, img_rect.height
                    img_doc.close()
                    break
            except Exception:
                continue
        if img_width is None:
            try:
                from PIL import Image
                pil_img = Image.open(io.BytesIO(sig_bytes))
                img_width, img_height = pil_img.size
            except Exception:
                doc.close()
                return jsonify({"error": "Could not read signature image. Use PNG or JPEG."}), 400

        if use_custom_position:
            try:
                rect_tuple = _signature_rect_custom(
                    page_rect, img_width, img_height, float(x_pct), float(y_pct)
                )
            except (ValueError, TypeError):
                rect_tuple = _signature_rect(page_rect, img_width, img_height, position)
        else:
            rect_tuple = _signature_rect(page_rect, img_width, img_height, position)
        if not rect_tuple:
            doc.close()
            return jsonify({"error": "Invalid signature dimensions"}), 400
        rect = fitz.Rect(rect_tuple)
        page.insert_image(rect, stream=sig_bytes)
        output = io.BytesIO()
        doc.save(output, deflate=True, garbage=4)
        doc.close()
        output.seek(0)
        return send_file(
            output,
            as_attachment=True,
            download_name=Path(pdf_file.filename).stem + "_signed.pdf",
            mimetype="application/pdf",
        )
    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ---------- Chat with PDF (RAG + Claude) ----------
def _chat_pdf_max_bytes():
    """Max PDF size for chat: env CHAT_PDF_MAX_SIZE_MB (default 50), capped by Flask max content length."""
    default_mb = 50
    try:
        mb = int(os.environ.get("CHAT_PDF_MAX_SIZE_MB", default_mb))
    except ValueError:
        mb = default_mb
    flask_max = app.config.get("MAX_CONTENT_LENGTH")
    if flask_max:
        mb = min(mb, flask_max // (1024 * 1024))
    mb = max(1, mb)
    return mb * 1024 * 1024


@app.route("/api/chat-pdf/limit", methods=["GET"])
def chat_pdf_limit():
    """Return the max PDF size in MB for the Chat with PDF upload."""
    return jsonify({"max_mb": _chat_pdf_max_bytes() // (1024 * 1024)})


def _chat_pdf_upload_stream(pdf_bytes, filename):
    """Generator that yields ndjson lines for upload progress."""
    import json
    from chat_pdf import store_pdf_in_supabase_streaming
    for event in store_pdf_in_supabase_streaming(pdf_bytes, filename):
        yield json.dumps(event) + "\n"


@app.route("/api/chat-pdf/upload", methods=["POST"])
def chat_pdf_upload():
    """Upload a PDF for chat: extract text, chunk, embed, store in Supabase. Returns document_id or streams progress."""
    if "pdf" not in request.files:
        return jsonify({"error": "No PDF file provided"}), 400
    pdf_file = request.files["pdf"]
    if not pdf_file.filename or not pdf_file.filename.lower().endswith(".pdf"):
        return jsonify({"error": "Please upload a PDF file"}), 400
    pdf_bytes = pdf_file.read()
    max_bytes = _chat_pdf_max_bytes()
    if len(pdf_bytes) > max_bytes:
        max_mb = max_bytes // (1024 * 1024)
        return jsonify({
            "error": f"PDF is too large (max {max_mb} MB). Use a smaller file or set CHAT_PDF_MAX_SIZE_MB in your environment to allow larger uploads.",
        }), 400

    if request.args.get("stream") == "1":
        return Response(
            stream_with_context(_chat_pdf_upload_stream(pdf_bytes, pdf_file.filename or "document.pdf")),
            mimetype="application/x-ndjson",
            headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
        )

    try:
        from chat_pdf import store_pdf_in_supabase
        doc_id, err = store_pdf_in_supabase(pdf_bytes, pdf_file.filename or "document.pdf")
    except Exception as e:
        return jsonify({"error": f"Processing failed: {e}"}), 500
    if err or not doc_id:
        return jsonify({"error": err or "Could not process PDF."}), 503
    return jsonify({"document_id": doc_id, "filename": pdf_file.filename})


@app.route("/api/chat-pdf/message", methods=["POST"])
def chat_pdf_message():
    """Send a question about an uploaded PDF; returns Claude's answer using RAG."""
    data = request.get_json()
    if not data or "document_id" not in data or "message" not in data:
        return jsonify({"error": "Missing document_id or message"}), 400
    document_id = str(data["document_id"]).strip()
    user_question = str(data["message"]).strip()
    if not user_question:
        return jsonify({"error": "Message cannot be empty"}), 400
    try:
        from chat_pdf import (
            get_embeddings,
            search_chunks_supabase,
            chat_with_pdf,
        )
    except ImportError:
        return jsonify({"error": "Chat with PDF is not configured"}), 503
    try:
        query_embedding = get_embeddings([user_question])[0]
        chunks = search_chunks_supabase(document_id, query_embedding, limit=10)
        reply, chat_err = chat_with_pdf(document_id, user_question, chunks)
    except Exception as e:
        return jsonify({"error": str(e)}), 500
    if chat_err or reply is None:
        return jsonify({
            "error": chat_err or "Could not get a response. Check ANTHROPIC_API_KEY and configuration.",
        }), 503
    return jsonify({"reply": reply})


if __name__ == "__main__":
    # One-line check: Supabase required; embeddings = OPENAI or USE_LOCAL_EMBEDDINGS; chat = Claude or OLLAMA_BASE_URL
    supabase_ok = all(os.environ.get(k) for k in ("SUPABASE_URL", "SUPABASE_SERVICE_KEY"))
    emb_ok = bool(os.environ.get("OPENAI_API_KEY")) or (os.environ.get("USE_LOCAL_EMBEDDINGS", "").strip().lower() in ("1", "true", "yes"))
    ollama_url = (os.environ.get("OLLAMA_BASE_URL") or "").strip()
    chat_ok = bool(os.environ.get("ANTHROPIC_API_KEY")) or bool(ollama_url)
    chat_ok = supabase_ok and emb_ok and chat_ok
    print("Chat with PDF env:", "OK" if chat_ok else "missing (Supabase + embeddings + Claude or OLLAMA_BASE_URL)")
    if chat_ok and ollama_url:
        print("Chat LLM: Ollama at", ollama_url, "(model:", os.environ.get("OLLAMA_MODEL", "llama3.2") + ")")
    elif chat_ok:
        print("Chat LLM: Claude")
    # host='0.0.0.0' so other devices / cloud hosts can connect; PORT for Render, Railway, etc.
    port = int(os.environ.get("PORT", 5001))
    debug = os.environ.get("FLASK_DEBUG", "").lower() in ("1", "true", "yes")
    app.run(host="0.0.0.0", debug=debug, port=port)
