(function () {
  const toast = document.getElementById("toast");

  /* Tabs */
  const tabButtons = document.querySelectorAll(".tab[data-panel]");
  const panels = document.querySelectorAll(".panel");
  tabButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const panelId = "panel-" + btn.dataset.panel;
      tabButtons.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      tabButtons.forEach((b) => b.setAttribute("aria-selected", b === btn));
      panels.forEach((p) => {
        const isActive = p.id === panelId;
        p.classList.toggle("active", isActive);
        p.hidden = !isActive;
        if (isActive) {
          p.style.animation = "none";
          p.offsetHeight;
          p.style.animation = "";
        }
      });
    });
  });

  /* Convert carousel: prev/next + dots */
  const convertScroll = document.getElementById("convert-scroll");
  const carouselPrev = document.getElementById("carousel-prev");
  const carouselNext = document.getElementById("carousel-next");
  const carouselDots = document.getElementById("carousel-dots");
  const toolCards = document.querySelectorAll(".convert-grid .tool-card");

  if (convertScroll && toolCards.length && carouselDots) {
    toolCards.forEach((_, i) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "carousel-dot" + (i === 0 ? " active" : "");
      dot.setAttribute("aria-label", "Go to tool " + (i + 1));
      dot.dataset.index = String(i);
      carouselDots.appendChild(dot);
    });
    const dots = carouselDots.querySelectorAll(".carousel-dot");

    function updateDots() {
      const scrollLeft = convertScroll.scrollLeft;
      const scrollWidth = convertScroll.scrollWidth;
      const clientWidth = convertScroll.clientWidth;
      const maxScroll = scrollWidth - clientWidth;
      if (maxScroll <= 0) {
        dots.forEach((d, i) => d.classList.toggle("active", i === 0));
        return;
      }
      let best = 0;
      let bestCenter = Infinity;
      toolCards.forEach((card, i) => {
        const cardLeft = card.offsetLeft;
        const cardCenter = cardLeft + card.offsetWidth / 2;
        const viewCenter = scrollLeft + clientWidth / 2;
        const dist = Math.abs(cardCenter - viewCenter);
        if (dist < bestCenter) {
          bestCenter = dist;
          best = i;
        }
      });
      dots.forEach((d, i) => d.classList.toggle("active", i === best));
    }

    function scrollToIndex(index) {
      const card = toolCards[index];
      if (card) card.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
    }

    convertScroll.addEventListener("scroll", updateDots);
    updateDots();

    carouselPrev?.addEventListener("click", () => {
      const w = convertScroll.clientWidth;
      const cardW = toolCards[0]?.offsetWidth ?? 300;
      const gap = 20;
      convertScroll.scrollBy({ left: -(cardW + gap), behavior: "smooth" });
    });
    carouselNext?.addEventListener("click", () => {
      const cardW = toolCards[0]?.offsetWidth ?? 300;
      const gap = 20;
      convertScroll.scrollBy({ left: cardW + gap, behavior: "smooth" });
    });
    dots.forEach((dot) => {
      dot.addEventListener("click", () => scrollToIndex(parseInt(dot.dataset.index, 10)));
    });
  }

  const dropzonePdf = document.getElementById("dropzone-pdf");
  const dropzoneWord = document.getElementById("dropzone-word");
  const dropzoneImages = document.getElementById("dropzone-images");
  const inputPdf = document.getElementById("input-pdf");
  const inputWord = document.getElementById("input-word");
  const inputImages = document.getElementById("input-images");
  const btnConvertPdf = document.getElementById("btn-convert-pdf");
  const btnConvertWord = document.getElementById("btn-convert-word");
  const btnConvertImages = document.getElementById("btn-convert-images");

  function showToast(message, type = "success") {
    toast.textContent = message;
    toast.className = "toast visible " + type;
    setTimeout(() => {
      toast.classList.remove("visible");
    }, 4000);
  }

  function setLoading(button, loading) {
    button.classList.toggle("loading", loading);
    button.disabled = loading;
    button.textContent = loading ? "Converting…" : button.dataset.label || "Convert";
  }

  function setupDropzone(dropzone, input, accept, convertBtn, multi) {
    const label = convertBtn.textContent;
    convertBtn.dataset.label = label;
    const defaultText = dropzone.querySelector(".dropzone-text").innerHTML;

    function updateLabel(files) {
      const list = (files != null && files.length) ? files : (input.files && input.files.length ? input.files : null);
      if (!list || list.length === 0) {
        dropzone.classList.remove("has-file");
        dropzone.querySelector(".dropzone-text").innerHTML = defaultText;
        convertBtn.disabled = true;
        return;
      }
      dropzone.classList.add("has-file");
      if (list.length === 1) {
        dropzone.querySelector(".dropzone-text").textContent = list[0].name;
      } else {
        dropzone.querySelector(".dropzone-text").textContent = list.length + " files selected";
      }
      convertBtn.disabled = false;
    }

    dropzone.addEventListener("click", (e) => {
      if (e.target === input) return;
      input.click();
    });

    input.addEventListener("change", () => {
      if (multi) {
        updateLabel(null);
      } else {
        const file = input.files?.[0];
        if (file) {
          dropzone.classList.add("has-file");
          dropzone.querySelector(".dropzone-text").textContent = file.name;
          convertBtn.disabled = false;
        } else {
          dropzone.classList.remove("has-file");
          dropzone.querySelector(".dropzone-text").innerHTML = defaultText;
          convertBtn.disabled = true;
        }
      }
    });

    dropzone.addEventListener("dragover", (e) => {
      e.preventDefault();
      dropzone.classList.add("dragover");
    });

    dropzone.addEventListener("dragleave", () => {
      dropzone.classList.remove("dragover");
    });

    dropzone.addEventListener("drop", (e) => {
      e.preventDefault();
      dropzone.classList.remove("dragover");
      const dropped = e.dataTransfer?.files;
      if (!dropped?.length) return;
      const allowed = accept.split(",").map((s) => s.trim());
      const toAdd = multi
        ? [...dropped].filter((f) => allowed.includes("." + (f.name.split(".").pop() || "").toLowerCase()))
        : dropped[0] && allowed.includes("." + (dropped[0].name.split(".").pop() || "").toLowerCase()) ? [dropped[0]] : [];
      if (!toAdd.length) {
        showToast("Invalid file type. Allowed: " + allowed.join(", "), "error");
        return;
      }
      const dt = new DataTransfer();
      toAdd.forEach((f) => dt.items.add(f));
      input.files = dt.files;
      updateLabel(toAdd);
    });
  }

  async function convertToPdf() {
    const file = inputPdf.files?.[0];
    if (!file) return;
    setLoading(btnConvertPdf, true);
    const form = new FormData();
    form.append("file", file);
    try {
      const res = await fetch("/api/convert-to-pdf", {
        method: "POST",
        body: form,
      });
      const blob = await res.blob();
      if (!res.ok) {
        const err = await blob.text();
        let msg = "Conversion failed.";
        try {
          const j = JSON.parse(err);
          if (j.error) msg = j.error;
        } catch (_) {}
        showToast(msg, "error");
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name.replace(/\.[^.]+$/, "") + ".pdf";
      a.click();
      URL.revokeObjectURL(url);
      showToast("PDF downloaded.");
    } catch (e) {
      showToast("Network error. Please try again.", "error");
    } finally {
      setLoading(btnConvertPdf, false);
    }
  }

  async function convertToWord() {
    const file = inputWord.files?.[0];
    if (!file) return;
    setLoading(btnConvertWord, true);
    const form = new FormData();
    form.append("file", file);
    try {
      const res = await fetch("/api/convert-to-word", {
        method: "POST",
        body: form,
      });
      const blob = await res.blob();
      if (!res.ok) {
        const err = await blob.text();
        let msg = "Conversion failed.";
        try {
          const j = JSON.parse(err);
          if (j.error) msg = j.error;
        } catch (_) {}
        showToast(msg, "error");
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name.replace(/\.[^.]+$/, "") + ".docx";
      a.click();
      URL.revokeObjectURL(url);
      showToast("Word file downloaded.");
    } catch (e) {
      showToast("Network error. Please try again.", "error");
    } finally {
      setLoading(btnConvertWord, false);
    }
  }

  async function convertImagesToPdf() {
    const files = inputImages.files;
    if (!files?.length) return;
    setLoading(btnConvertImages, true);
    const form = new FormData();
    for (let i = 0; i < files.length; i++) form.append("files", files[i]);
    try {
      const res = await fetch("/api/images-to-pdf", { method: "POST", body: form });
      const blob = await res.blob();
      if (!res.ok) {
        const err = await blob.text();
        let msg = "Conversion failed.";
        try {
          const j = JSON.parse(err);
          if (j.error) msg = j.error;
        } catch (_) {}
        showToast(msg, "error");
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "images.pdf";
      a.click();
      URL.revokeObjectURL(url);
      showToast("PDF downloaded.");
    } catch (e) {
      showToast("Network error. Please try again.", "error");
    } finally {
      setLoading(btnConvertImages, false);
    }
  }

  setupDropzone(dropzonePdf, inputPdf, ".docx,.doc", btnConvertPdf, false);
  setupDropzone(dropzoneWord, inputWord, ".pdf", btnConvertWord, false);
  setupDropzone(dropzoneImages, inputImages, ".jpg,.jpeg,.png,.webp,.gif,.bmp,.tiff,.tif", btnConvertImages, true);
  btnConvertPdf.addEventListener("click", convertToPdf);
  btnConvertWord.addEventListener("click", convertToWord);
  btnConvertImages.addEventListener("click", convertImagesToPdf);

  /* ----- Merge PDFs ----- */
  const dropzoneMerge = document.getElementById("dropzone-merge");
  const inputMerge = document.getElementById("input-merge");
  const mergeListWrap = document.getElementById("merge-list-wrap");
  const mergeList = document.getElementById("merge-list");
  const mergeLabel = document.getElementById("merge-label");
  const btnMergePdf = document.getElementById("btn-merge-pdf");
  let mergeFiles = [];

  function renderMergeList() {
    mergeList.innerHTML = "";
    mergeFiles.forEach((file, i) => {
      const li = document.createElement("li");
      li.innerHTML = `<span class="pdf-name" title="${file.name}">${file.name}</span>`;
      const up = document.createElement("button");
      up.type = "button";
      up.className = "btn btn-ghost btn-icon";
      up.title = "Move up";
      up.textContent = "↑";
      up.disabled = i === 0;
      up.addEventListener("click", () => {
        if (i === 0) return;
        [mergeFiles[i - 1], mergeFiles[i]] = [mergeFiles[i], mergeFiles[i - 1]];
        renderMergeList();
      });
      const down = document.createElement("button");
      down.type = "button";
      down.className = "btn btn-ghost btn-icon";
      down.title = "Move down";
      down.textContent = "↓";
      down.disabled = i === mergeFiles.length - 1;
      down.addEventListener("click", () => {
        if (i === mergeFiles.length - 1) return;
        [mergeFiles[i], mergeFiles[i + 1]] = [mergeFiles[i + 1], mergeFiles[i]];
        renderMergeList();
      });
      li.appendChild(up);
      li.appendChild(down);
      mergeList.appendChild(li);
    });
    mergeListWrap.hidden = mergeFiles.length === 0;
    mergeLabel.textContent = mergeFiles.length ? mergeFiles.length + " PDF(s)" : "Drop PDFs or browse";
    btnMergePdf.disabled = mergeFiles.length < 2;
  }

  if (dropzoneMerge) {
    dropzoneMerge.addEventListener("click", () => inputMerge.click());
    inputMerge.addEventListener("change", () => {
      const files = inputMerge.files ? [...inputMerge.files] : [];
      const pdfs = files.filter((f) => f.name.toLowerCase().endsWith(".pdf"));
      if (pdfs.length !== files.length) showToast("Only PDF files were added.", "error");
      mergeFiles = mergeFiles.concat(pdfs);
      renderMergeList();
    });
    dropzoneMerge.addEventListener("dragover", (e) => { e.preventDefault(); dropzoneMerge.classList.add("dragover"); });
    dropzoneMerge.addEventListener("dragleave", () => dropzoneMerge.classList.remove("dragover"));
    dropzoneMerge.addEventListener("drop", (e) => {
      e.preventDefault();
      dropzoneMerge.classList.remove("dragover");
      const files = e.dataTransfer?.files ? [...e.dataTransfer.files] : [];
      const pdfs = files.filter((f) => f.name.toLowerCase().endsWith(".pdf"));
      if (pdfs.length) {
        mergeFiles = mergeFiles.concat(pdfs);
        renderMergeList();
      }
      if (files.length && !pdfs.length) showToast("Only PDF files are allowed.", "error");
    });
  }
  if (btnMergePdf) {
    btnMergePdf.addEventListener("click", async () => {
      if (mergeFiles.length < 2) return;
      btnMergePdf.disabled = true;
      btnMergePdf.textContent = "Merging…";
      const form = new FormData();
      mergeFiles.forEach((f, i) => form.append(`pdf_${i}`, f));
      try {
        const res = await fetch("/api/merge-pdf", { method: "POST", body: form });
        const blob = await res.blob();
        if (!res.ok) {
          const err = await blob.text();
          let msg = "Merge failed.";
          try { const j = JSON.parse(err); if (j.error) msg = j.error; } catch (_) {}
          showToast(msg, "error");
          return;
        }
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = (mergeFiles[0]?.name?.replace(/\.[^.]+$/, "") || "merged") + "_merged.pdf";
        a.click();
        URL.revokeObjectURL(url);
        showToast("Merged PDF downloaded.");
      } catch (e) {
        showToast("Network error.", "error");
      } finally {
        btnMergePdf.disabled = false;
        btnMergePdf.textContent = "Merge & download";
      }
    });
  }

  /* ----- Split PDF ----- */
  const dropzoneSplit = document.getElementById("dropzone-split");
  const inputSplit = document.getElementById("input-split");
  const splitOptions = document.getElementById("split-options");
  const splitPages = document.getElementById("split-pages");
  const splitRanges = document.getElementById("split-ranges");
  const btnSplitPdf = document.getElementById("btn-split-pdf");
  let splitPdfFile = null;
  let splitPageCount = 0;

  function updateSplitUi() {
    splitOptions.hidden = !splitPdfFile;
    btnSplitPdf.disabled = !splitPdfFile;
    if (splitPdfFile && splitPageCount > 0) {
      splitPages.textContent = splitPageCount + " page(s). Choose how to split.";
    }
  }

  if (dropzoneSplit) {
    dropzoneSplit.addEventListener("click", () => inputSplit.click());
    inputSplit.addEventListener("change", async () => {
      const file = inputSplit.files?.[0];
      splitPdfFile = file || null;
      splitPageCount = 0;
      if (file) {
        const form = new FormData();
        form.append("pdf", file);
        try {
          const res = await fetch("/api/pdf-info", { method: "POST", body: form });
          const data = await res.json();
          if (res.ok && typeof data.pages === "number") splitPageCount = data.pages;
        } catch (_) {}
        dropzoneSplit.classList.add("has-file");
        dropzoneSplit.querySelector(".dropzone-text").textContent = file.name;
      } else {
        dropzoneSplit.classList.remove("has-file");
        dropzoneSplit.querySelector(".dropzone-text").innerHTML = 'Drop PDF or <button type="button" class="link-button" data-for="input-split">browse</button>';
      }
      updateSplitUi();
    });
    dropzoneSplit.addEventListener("dragover", (e) => { e.preventDefault(); dropzoneSplit.classList.add("dragover"); });
    dropzoneSplit.addEventListener("dragleave", () => dropzoneSplit.classList.remove("dragover"));
    dropzoneSplit.addEventListener("drop", (e) => {
      e.preventDefault();
      dropzoneSplit.classList.remove("dragover");
      const f = e.dataTransfer?.files?.[0];
      if (f && f.name.toLowerCase().endsWith(".pdf")) {
        const dt = new DataTransfer();
        dt.items.add(f);
        inputSplit.files = dt.files;
        inputSplit.dispatchEvent(new Event("change", { bubbles: true }));
      } else if (f) showToast("Please drop a PDF file.", "error");
    });
  }
  /* ----- Compress PDF ----- */
  const dropzoneCompress = document.getElementById("dropzone-compress");
  const inputCompress = document.getElementById("input-compress");
  const compressLabel = document.getElementById("compress-label");
  const btnCompressPdf = document.getElementById("btn-compress-pdf");

  if (dropzoneCompress) {
    dropzoneCompress.addEventListener("click", () => inputCompress && inputCompress.click());
    inputCompress.addEventListener("change", () => {
      const file = inputCompress.files?.[0];
      if (file && file.name.toLowerCase().endsWith(".pdf")) {
        dropzoneCompress.classList.add("has-file");
        if (compressLabel) compressLabel.textContent = file.name;
        if (btnCompressPdf) btnCompressPdf.disabled = false;
      } else {
        dropzoneCompress.classList.remove("has-file");
        if (compressLabel) compressLabel.textContent = "Drop PDF or browse";
        if (btnCompressPdf) btnCompressPdf.disabled = true;
      }
    });
    dropzoneCompress.addEventListener("dragover", (e) => { e.preventDefault(); dropzoneCompress.classList.add("dragover"); });
    dropzoneCompress.addEventListener("dragleave", () => dropzoneCompress.classList.remove("dragover"));
    dropzoneCompress.addEventListener("drop", (e) => {
      e.preventDefault();
      dropzoneCompress.classList.remove("dragover");
      const file = e.dataTransfer?.files?.[0];
      if (file && file.name.toLowerCase().endsWith(".pdf")) {
        const dt = new DataTransfer();
        dt.items.add(file);
        inputCompress.files = dt.files;
        inputCompress.dispatchEvent(new Event("change", { bubbles: true }));
      }
    });
  }
  if (btnCompressPdf) {
    btnCompressPdf.addEventListener("click", async () => {
      const file = inputCompress?.files?.[0];
      if (!file) return;
      btnCompressPdf.disabled = true;
      btnCompressPdf.textContent = "Compressing…";
      const form = new FormData();
      form.append("pdf", file);
      form.append("target_mb", "5");
      try {
        const res = await fetch("/api/compress-pdf", { method: "POST", body: form });
        const blob = await res.blob();
        if (!res.ok) {
          const err = await blob.text();
          let msg = "Compression failed.";
          try { const j = JSON.parse(err); if (j.error) msg = j.error; } catch (_) {}
          showToast(msg, "error");
          return;
        }
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = (file.name.replace(/\.[^.]+$/, "") || "document") + "_compressed.pdf";
        a.click();
        URL.revokeObjectURL(url);
        showToast("Compressed PDF downloaded.");
      } catch (e) {
        showToast("Network error.", "error");
      } finally {
        btnCompressPdf.disabled = false;
        btnCompressPdf.textContent = "Compress & download";
      }
    });
  }

  if (btnSplitPdf) {
    btnSplitPdf.addEventListener("click", async () => {
      if (!splitPdfFile) return;
      btnSplitPdf.disabled = true;
      btnSplitPdf.textContent = "Splitting…";
      const form = new FormData();
      form.append("pdf", splitPdfFile);
      const mode = document.querySelector('input[name="split-mode"]:checked')?.value || "each_page";
      form.append("mode", mode);
      if (mode === "ranges" && splitRanges?.value?.trim()) form.append("ranges", splitRanges.value.trim());
      try {
        const res = await fetch("/api/split-pdf", { method: "POST", body: form });
        const blob = await res.blob();
        if (!res.ok) {
          const err = await blob.text();
          let msg = "Split failed.";
          try { const j = JSON.parse(err); if (j.error) msg = j.error; } catch (_) {}
          showToast(msg, "error");
          return;
        }
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = (splitPdfFile.name?.replace(/\.[^.]+$/, "") || "split") + "_split.zip";
        a.click();
        URL.revokeObjectURL(url);
        showToast("ZIP with split PDFs downloaded.");
      } catch (e) {
        showToast("Network error.", "error");
      } finally {
        btnSplitPdf.disabled = false;
        btnSplitPdf.textContent = "Split & download ZIP";
      }
    });
  }

  /* ----- Chat with PDF ----- */
  const dropzoneChatPdf = document.getElementById("dropzone-chat-pdf");
  const inputChatPdf = document.getElementById("input-chat-pdf");
  const chatPdfLabel = document.getElementById("chat-pdf-label");
  const chatPdfStatus = document.getElementById("chat-pdf-status");
  const chatPdfProgressWrap = document.getElementById("chat-pdf-progress-wrap");
  const chatPdfProgressBar = document.getElementById("chat-pdf-progress-bar");
  const chatPdfProgressLabel = document.getElementById("chat-pdf-progress-label");
  const chatPdfArea = document.getElementById("chat-pdf-area");
  const chatPdfMessages = document.getElementById("chat-pdf-messages");
  const chatPdfForm = document.getElementById("chat-pdf-form");
  const chatPdfInput = document.getElementById("chat-pdf-input");
  const chatPdfSend = document.getElementById("chat-pdf-send");
  let chatPdfDocumentId = null;
  let chatPdfMaxMb = 50;

  (function setChatPdfLimit() {
    fetch("/api/chat-pdf/limit")
      .then((r) => r.json())
      .then((d) => {
        if (typeof d.max_mb === "number") chatPdfMaxMb = d.max_mb;
        if (chatPdfLabel) chatPdfLabel.textContent = "Drop PDF or browse (max " + chatPdfMaxMb + " MB)";
      })
      .catch(() => {
        if (chatPdfLabel) chatPdfLabel.textContent = "Drop PDF or browse (max " + chatPdfMaxMb + " MB)";
      });
  })();

  function appendChatMessage(role, text) {
    if (!chatPdfMessages) return;
    const div = document.createElement("div");
    div.className = "chat-pdf-msg " + role;
    div.textContent = text;
    chatPdfMessages.appendChild(div);
    chatPdfMessages.scrollTop = chatPdfMessages.scrollHeight;
  }

  if (dropzoneChatPdf) {
    dropzoneChatPdf.addEventListener("click", () => inputChatPdf && inputChatPdf.click());
    function setProgress(pct, label) {
      if (chatPdfProgressBar) chatPdfProgressBar.style.setProperty("--pct", (pct == null ? 0 : pct) + "%");
      if (chatPdfProgressBar) chatPdfProgressBar.setAttribute("aria-valuenow", pct == null ? 0 : Math.round(pct));
      if (chatPdfProgressLabel) chatPdfProgressLabel.textContent = label || "Processing…";
    }

    inputChatPdf.addEventListener("change", async () => {
      const file = inputChatPdf.files?.[0];
      if (!file || !file.name.toLowerCase().endsWith(".pdf")) return;
      if (chatPdfStatus) {
        chatPdfStatus.textContent = "";
        chatPdfStatus.className = "chat-pdf-status";
      }
      if (chatPdfProgressWrap) {
        chatPdfProgressWrap.hidden = false;
        setProgress(0, "Starting…");
      }
      const form = new FormData();
      form.append("pdf", file);
      try {
        const res = await fetch("/api/chat-pdf/upload?stream=1", { method: "POST", body: form });
        if (!res.ok || !res.body) {
          const data = await res.json().catch(() => ({}));
          const err = data.error || "Upload failed.";
          if (chatPdfProgressWrap) chatPdfProgressWrap.hidden = true;
          if (chatPdfStatus) { chatPdfStatus.textContent = err; chatPdfStatus.classList.add("error"); }
          showToast(err, "error");
          return;
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let totalChunks = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";
          for (const line of lines) {
            if (!line.trim()) continue;
            let event;
            try { event = JSON.parse(line); } catch (_) { continue; }
            const stage = event.stage;
            if (stage === "error") {
              if (chatPdfProgressWrap) chatPdfProgressWrap.hidden = true;
              if (chatPdfStatus) { chatPdfStatus.textContent = event.error || "Failed."; chatPdfStatus.classList.add("error"); }
              showToast(event.error || "Failed.", "error");
              return;
            }
            if (stage === "done") {
              chatPdfDocumentId = event.document_id;
              if (chatPdfProgressWrap) chatPdfProgressWrap.hidden = true;
              if (chatPdfStatus) {
                chatPdfStatus.textContent = "Ready: " + (file.name || "PDF") + ". Ask anything.";
                chatPdfStatus.className = "chat-pdf-status ready";
              }
              if (chatPdfArea) chatPdfArea.hidden = false;
              if (chatPdfMessages) chatPdfMessages.innerHTML = "";
              showToast("PDF ready for questions.");
              return;
            }
            const done_ = event.done != null ? event.done : 0;
            const total = event.total != null ? event.total : 1;
            if (event.total != null) totalChunks = total;
            let pct = 0, label = "Processing…";
            if (stage === "extracting") { pct = 5; label = "Extracting text…"; }
            else if (stage === "chunking") { pct = totalChunks ? 15 : 10; label = totalChunks ? totalChunks + " chunks" : "Chunking…"; }
            else if (stage === "embedding") { pct = 20 + Math.round((done_ / total) * 50); label = "Embedding… " + done_ + "/" + total; }
            else if (stage === "storing") { pct = 70 + Math.round((done_ / total) * 30); label = "Storing… " + done_ + "/" + total; }
            setProgress(pct, label);
          }
        }
        if (chatPdfProgressWrap) chatPdfProgressWrap.hidden = true;
        if (chatPdfStatus) { chatPdfStatus.textContent = "Upload ended unexpectedly."; chatPdfStatus.classList.add("error"); }
        showToast("Upload ended unexpectedly.", "error");
      } catch (e) {
        if (chatPdfProgressWrap) chatPdfProgressWrap.hidden = true;
        if (chatPdfStatus) {
          chatPdfStatus.textContent = "Network error.";
          chatPdfStatus.classList.add("error");
        }
        showToast("Network error.", "error");
      }
    });
    dropzoneChatPdf.addEventListener("dragover", (e) => { e.preventDefault(); dropzoneChatPdf.classList.add("dragover"); });
    dropzoneChatPdf.addEventListener("dragleave", () => dropzoneChatPdf.classList.remove("dragover"));
    dropzoneChatPdf.addEventListener("drop", (e) => {
      e.preventDefault();
      dropzoneChatPdf.classList.remove("dragover");
      const f = e.dataTransfer?.files?.[0];
      if (f && f.name.toLowerCase().endsWith(".pdf")) {
        const dt = new DataTransfer();
        dt.items.add(f);
        inputChatPdf.files = dt.files;
        inputChatPdf.dispatchEvent(new Event("change", { bubbles: true }));
      }
    });
  }

  if (chatPdfForm) {
    chatPdfForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const message = chatPdfInput?.value?.trim();
      if (!message || !chatPdfDocumentId) return;
      if (chatPdfInput) chatPdfInput.value = "";
      appendChatMessage("user", message);
      if (chatPdfSend) chatPdfSend.disabled = true;
      try {
        const res = await fetch("/api/chat-pdf/message", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ document_id: chatPdfDocumentId, message }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          appendChatMessage("assistant", data.error || "Sorry, I couldn’t answer. Check the server configuration.");
          return;
        }
        appendChatMessage("assistant", data.reply || "");
      } catch (err) {
        appendChatMessage("assistant", "Network error. Please try again.");
      } finally {
        if (chatPdfSend) chatPdfSend.disabled = false;
      }
    });
  }

  /* ----- Sign PDF ----- */
  const dropzoneSignPdf = document.getElementById("dropzone-sign-pdf");
  const inputSignPdf = document.getElementById("input-sign-pdf");
  const canvas = document.getElementById("signature-canvas");
  const btnClearSignature = document.getElementById("btn-clear-signature");
  const inputSignatureImage = document.getElementById("input-signature-image");
  const signPage = document.getElementById("sign-page");
  const signPosition = document.getElementById("sign-position");
  const btnSignPdf = document.getElementById("btn-sign-pdf");
  const signPreviewRow = document.getElementById("sign-preview-row");
  const previewHint = document.getElementById("preview-hint");
  const previewZoomContainer = document.getElementById("preview-zoom-container");
  const previewWrap = document.getElementById("preview-wrap");
  const pdfPreviewImg = document.getElementById("pdf-preview-img");
  const signatureOverlay = document.getElementById("signature-overlay");
  const signatureThumbImg = document.getElementById("signature-thumb");
  const signatureThumbCanvas = document.getElementById("signature-thumb-canvas");
  const btnZoomIn = document.getElementById("btn-zoom-in");
  const btnZoomOut = document.getElementById("btn-zoom-out");
  const zoomLabel = document.getElementById("zoom-label");
  const zoomBarInPreview = document.getElementById("zoom-bar-in-preview");
  const btnZoomInPreview = document.getElementById("btn-zoom-in-preview");
  const btnZoomOutPreview = document.getElementById("btn-zoom-out-preview");
  const zoomLabelPreview = document.getElementById("zoom-label-preview");
  const signatureTypeInput = document.getElementById("signature-type-input");
  const signatureModeDraw = document.getElementById("signature-mode-draw");
  const signatureModeType = document.getElementById("signature-mode-type");
  const signatureModeUpload = document.getElementById("signature-mode-upload");

  const typedSignatureCanvas = document.createElement("canvas");
  typedSignatureCanvas.width = 280;
  typedSignatureCanvas.height = 100;

  let signatureDrawn = false;
  let signatureTyped = false;
  let signMode = "draw";
  let signPositionX = 70;
  let signPositionY = 80;
  let useCustomPosition = false;
  let previewZoom = 1;
  const PREVIEW_ZOOM_MIN = 0.5;
  const PREVIEW_ZOOM_MAX = 3;
  const PREVIEW_ZOOM_STEP_BUTTON = 0.5;
  const PREVIEW_ZOOM_STEP_SCROLL = 0.1;
  const defaultSignPdfText = (dropzoneSignPdf && dropzoneSignPdf.querySelector(".dropzone-text")) ? dropzoneSignPdf.querySelector(".dropzone-text").textContent : "Choose file";

  const dropzoneExtract = document.getElementById("dropzone-extract");
  const inputExtract = document.getElementById("input-extract");
  const extractLabel = document.getElementById("extract-label");
  const btnExtractSignature = document.getElementById("btn-extract-signature");
  const signatureClipboard = document.getElementById("signature-clipboard");
  const clipboardPng = document.getElementById("clipboard-png");
  const btnUseExtracted = document.getElementById("btn-use-extracted");
  const signatureDropZone = document.getElementById("signature-drop-zone");
  const signatureUsingExtracted = document.getElementById("signature-using-extracted");
  const btnChangeSignature = document.getElementById("btn-change-signature");
  const EXTRACTED_MIME = "application/x-docflow-extracted";
  let extractedSignatureBlob = null;
  let extractedSignatureUrl = null;
  let usingExtractedSignature = false;

  function updateSignatureBlockVisibility() {
    if (signatureUsingExtracted) signatureUsingExtracted.hidden = !usingExtractedSignature;
    if (signatureDropZone) signatureDropZone.hidden = usingExtractedSignature;
  }

  function applyExtractedAsSignature() {
    if (!extractedSignatureBlob) return;
    const file = new File([extractedSignatureBlob], "signature.png", { type: "image/png" });
    const dt = new DataTransfer();
    dt.items.add(file);
    inputSignatureImage.files = dt.files;
    signatureDrawn = false;
    signatureTyped = false;
    usingExtractedSignature = true;
    document.querySelectorAll(".signature-tab").forEach((t) => t.classList.remove("active"));
    const uploadTab = document.querySelector('.signature-tab[data-mode="upload"]');
    if (uploadTab) uploadTab.classList.add("active");
    signMode = "upload";
    if (signatureModeDraw) signatureModeDraw.hidden = true;
    if (signatureModeType) signatureModeType.hidden = true;
    if (signatureModeUpload) signatureModeUpload.hidden = false;
    updateSignatureBlockVisibility();
    updateSignatureThumb();
    updateSignPdfButton();
  }

  if (btnChangeSignature) {
    btnChangeSignature.addEventListener("click", () => {
      usingExtractedSignature = false;
      updateSignatureBlockVisibility();
    });
  }

  if (dropzoneExtract) {
    dropzoneExtract.addEventListener("click", () => inputExtract && inputExtract.click());
    dropzoneExtract.addEventListener("dragover", (e) => {
      e.preventDefault();
      dropzoneExtract.classList.add("dragover");
    });
    dropzoneExtract.addEventListener("dragleave", () => dropzoneExtract.classList.remove("dragover"));
    dropzoneExtract.addEventListener("drop", (e) => {
      e.preventDefault();
      dropzoneExtract.classList.remove("dragover");
      const f = e.dataTransfer?.files?.[0];
      if (f && /^image\//.test(f.type)) {
        const dt = new DataTransfer();
        dt.items.add(f);
        inputExtract.files = dt.files;
        extractLabel.textContent = f.name;
        btnExtractSignature.disabled = false;
      }
    });
  }
  if (inputExtract) {
    inputExtract.addEventListener("change", () => {
      if (inputExtract.files?.length) {
        extractLabel.textContent = inputExtract.files[0].name;
        btnExtractSignature.disabled = false;
      } else {
        extractLabel.textContent = "Photo";
        btnExtractSignature.disabled = true;
      }
    });
  }
  if (btnExtractSignature) {
    btnExtractSignature.addEventListener("click", async () => {
      const file = inputExtract?.files?.[0];
      if (!file) return;
      btnExtractSignature.disabled = true;
      btnExtractSignature.textContent = "Extracting…";
      try {
        const form = new FormData();
        form.append("file", file);
        const res = await fetch("/api/extract-signature", { method: "POST", body: form });
        const blob = await res.blob();
        if (!res.ok) {
          const err = await blob.text();
          let msg = "Extraction failed.";
          try {
            const j = JSON.parse(err);
            if (j.error) msg = j.error;
          } catch (_) {}
          showToast(msg, "error");
          return;
        }
        if (extractedSignatureUrl) URL.revokeObjectURL(extractedSignatureUrl);
        extractedSignatureBlob = blob;
        extractedSignatureUrl = URL.createObjectURL(blob);
        clipboardPng.src = extractedSignatureUrl;
        signatureClipboard.hidden = false;
        showToast("Signature extracted. Drag it below or click Use.");
      } catch (e) {
        showToast("Network error.", "error");
      } finally {
        btnExtractSignature.textContent = "Extract";
        btnExtractSignature.disabled = false;
      }
    });
  }
  if (btnUseExtracted) btnUseExtracted.addEventListener("click", applyExtractedAsSignature);
  if (clipboardPng) {
    clipboardPng.addEventListener("dragstart", (e) => {
      e.dataTransfer.setData(EXTRACTED_MIME, "1");
      e.dataTransfer.effectAllowed = "copy";
    });
  }
  if (signatureDropZone) {
    signatureDropZone.addEventListener("dragover", (e) => {
      if (!e.dataTransfer.types.includes(EXTRACTED_MIME)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
      signatureDropZone.classList.add("drag-over-extracted");
    });
    signatureDropZone.addEventListener("dragleave", () => signatureDropZone.classList.remove("drag-over-extracted"));
    signatureDropZone.addEventListener("drop", (e) => {
      signatureDropZone.classList.remove("drag-over-extracted");
      if (!e.dataTransfer.types.includes(EXTRACTED_MIME) || !extractedSignatureBlob) return;
      e.preventDefault();
      applyExtractedAsSignature();
    });
  }

  function updateSignPdfButton() {
    const hasPdf = inputSignPdf.files && inputSignPdf.files.length > 0;
    const hasSig = signatureDrawn || signatureTyped || (inputSignatureImage.files && inputSignatureImage.files.length > 0);
    btnSignPdf.disabled = !hasPdf || !hasSig;
  }

  function renderTypedSignature() {
    const name = (signatureTypeInput && signatureTypeInput.value) ? signatureTypeInput.value.trim() : "";
    signatureTyped = name.length > 0;
    const ctx = typedSignatureCanvas.getContext("2d");
    ctx.clearRect(0, 0, typedSignatureCanvas.width, typedSignatureCanvas.height);
    if (!name) {
      updateSignatureThumb();
      updateSignPdfButton();
      return;
    }
    ctx.fillStyle = "#111";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const maxW = typedSignatureCanvas.width - 24;
    let fontSize = 40;
    ctx.font = `600 ${fontSize}px "Dancing Script", cursive`;
    while (ctx.measureText(name).width > maxW && fontSize > 14) {
      fontSize -= 4;
      ctx.font = `600 ${fontSize}px "Dancing Script", cursive`;
    }
    ctx.fillText(name, typedSignatureCanvas.width / 2, typedSignatureCanvas.height / 2);
    updateSignatureThumb();
    updateSignPdfButton();
  }

  document.querySelectorAll(".signature-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      signMode = tab.dataset.mode;
      document.querySelectorAll(".signature-tab").forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      if (signatureModeDraw) signatureModeDraw.hidden = signMode !== "draw";
      if (signatureModeType) signatureModeType.hidden = signMode !== "type";
      if (signatureModeUpload) signatureModeUpload.hidden = signMode !== "upload";
      if (signMode === "type") renderTypedSignature();
      updateSignPdfButton();
      updateSignatureThumb();
    });
  });
  if (signatureTypeInput) {
    signatureTypeInput.addEventListener("input", () => renderTypedSignature());
    signatureTypeInput.addEventListener("change", () => renderTypedSignature());
  }

  function setOverlayPositionPct(xPct, yPct) {
    if (!previewWrap || !signatureOverlay) return;
    const wrap = previewWrap.getBoundingClientRect();
    const ol = signatureOverlay.getBoundingClientRect();
    const maxLeft = Math.max(0, wrap.width - ol.width);
    const maxTop = Math.max(0, wrap.height - ol.height);
    const leftPx = (xPct / 100) * wrap.width;
    const topPx = (yPct / 100) * wrap.height;
    signatureOverlay.style.left = Math.min(leftPx, maxLeft) + "px";
    signatureOverlay.style.top = Math.min(topPx, maxTop) + "px";
  }

  function applyPreviewZoom() {
    if (!pdfPreviewImg.naturalWidth || !previewWrap) return;
    const nw = pdfPreviewImg.naturalWidth;
    const nh = pdfPreviewImg.naturalHeight;
    const w = Math.round(nw * previewZoom);
    const h = Math.round(nh * previewZoom);
    previewWrap.style.width = w + "px";
    previewWrap.style.height = h + "px";
    pdfPreviewImg.style.width = nw + "px";
    pdfPreviewImg.style.height = nh + "px";
    pdfPreviewImg.style.maxWidth = "none";
    pdfPreviewImg.style.maxHeight = "none";
    pdfPreviewImg.style.transform = "scale(" + previewZoom + ")";
    const pct = Math.round(previewZoom * 100) + "%";
    if (zoomLabel) zoomLabel.textContent = pct;
    if (zoomLabelPreview) zoomLabelPreview.textContent = pct;
    setOverlayPositionPct(signPositionX, signPositionY);
  }

  function setPreviewZoom(z) {
    previewZoom = Math.max(PREVIEW_ZOOM_MIN, Math.min(PREVIEW_ZOOM_MAX, z));
    applyPreviewZoom();
  }

  function updateOverlayFromPreset() {
    const pos = signPosition.value;
    const map = {
      "bottom-right": [65, 75],
      "bottom-left": [8, 75],
      "top-right": [65, 8],
      "top-left": [8, 8],
      "center": [50, 50],
    };
    const [x, y] = map[pos] || [70, 80];
    signPositionX = x;
    signPositionY = y;
    setOverlayPositionPct(x, y);
    useCustomPosition = false;
  }

  const OVERLAY_THUMB_W = 160;
  const OVERLAY_THUMB_H = 64;

  function drawThumbScaledToFit(tctx, t, src) {
    const sw = src.width;
    const sh = src.height;
    const scale = Math.min(t.width / sw, t.height / sh);
    const dw = sw * scale;
    const dh = sh * scale;
    const dx = (t.width - dw) / 2;
    const dy = (t.height - dh) / 2;
    tctx.clearRect(0, 0, t.width, t.height);
    tctx.drawImage(src, 0, 0, sw, sh, dx, dy, dw, dh);
  }

  function updateSignatureThumb() {
    if (signatureTyped && typedSignatureCanvas) {
      signatureThumbImg.hidden = true;
      signatureThumbCanvas.hidden = false;
      const t = signatureThumbCanvas;
      t.width = OVERLAY_THUMB_W;
      t.height = OVERLAY_THUMB_H;
      drawThumbScaledToFit(t.getContext("2d"), t, typedSignatureCanvas);
    } else if (signatureDrawn && canvas) {
      signatureThumbImg.hidden = true;
      signatureThumbCanvas.hidden = false;
      const t = signatureThumbCanvas;
      t.width = OVERLAY_THUMB_W;
      t.height = OVERLAY_THUMB_H;
      drawThumbScaledToFit(t.getContext("2d"), t, canvas);
    } else if (inputSignatureImage.files && inputSignatureImage.files[0]) {
      signatureThumbImg.hidden = true;
      signatureThumbCanvas.hidden = true;
      const file = inputSignatureImage.files[0];
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        signatureThumbImg.hidden = true;
        signatureThumbCanvas.hidden = false;
        const t = signatureThumbCanvas;
        t.width = OVERLAY_THUMB_W;
        t.height = OVERLAY_THUMB_H;
        drawThumbScaledToFit(t.getContext("2d"), t, img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        signatureThumbImg.hidden = false;
        signatureThumbCanvas.hidden = true;
        signatureThumbImg.src = url;
      };
      img.src = url;
    } else {
      signatureThumbImg.hidden = true;
      signatureThumbCanvas.hidden = true;
    }
  }

  async function loadPdfPreview() {
    const pdfFile = inputSignPdf.files?.[0];
    if (!pdfFile || !previewWrap || !pdfPreviewImg) return;
    if (pdfPreviewImg.src) URL.revokeObjectURL(pdfPreviewImg.src);
    const page = parseInt(signPage.value, 10) || 1;
    const form = new FormData();
    form.append("pdf", pdfFile);
    form.append("page", String(page));
    try {
      const res = await fetch("/api/pdf-preview", { method: "POST", body: form });
      if (!res.ok) {
        if (previewHint) previewHint.hidden = false;
        if (previewZoomContainer) previewZoomContainer.hidden = true;
        showToast("Could not load preview.", "error");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      pdfPreviewImg.onerror = () => {
        URL.revokeObjectURL(url);
        if (previewHint) previewHint.hidden = false;
        if (previewZoomContainer) previewZoomContainer.hidden = true;
        showToast("Preview image failed to load.", "error");
      };
      pdfPreviewImg.onload = () => {
        pdfPreviewImg.onerror = null;
        if (signPreviewRow) signPreviewRow.hidden = false;
        if (previewHint) previewHint.hidden = true;
        if (previewZoomContainer) previewZoomContainer.hidden = false;
        const isMobile = window.matchMedia("(max-width: 720px)").matches;
        if (isMobile) {
          if (signPreviewRow) signPreviewRow.hidden = true;
          if (zoomBarInPreview) zoomBarInPreview.hidden = false;
        }
        setPreviewZoom(previewZoom);
        updateOverlayFromPreset();
        updateSignatureThumb();
        if (isMobile && previewZoomContainer) {
          requestAnimationFrame(() => {
            var nw = pdfPreviewImg.naturalWidth;
            var nh = pdfPreviewImg.naturalHeight;
            var r = previewZoomContainer.getBoundingClientRect();
            if (r.width && r.height && nw && nh) {
              var fitZoom = Math.min(r.width / nw, r.height / nh, 1);
              fitZoom = Math.max(PREVIEW_ZOOM_MIN, Math.min(PREVIEW_ZOOM_MAX, fitZoom));
              setPreviewZoom(fitZoom);
            }
          });
        }
      };
      pdfPreviewImg.src = url;
    } catch (_) {
      if (previewHint) previewHint.hidden = false;
      if (previewZoomContainer) previewZoomContainer.hidden = true;
      showToast("Failed to load preview.", "error");
    }
  }

  function setupOverlayDrag() {
    let startX, startY, startLeft, startTop;
    function move(e) {
      const wrap = previewWrap.getBoundingClientRect();
      const ol = signatureOverlay.getBoundingClientRect();
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      let leftPx = startLeft + (clientX - startX);
      let topPx = startTop + (clientY - startY);
      leftPx = Math.max(0, Math.min(leftPx, wrap.width - ol.width));
      topPx = Math.max(0, Math.min(topPx, wrap.height - ol.height));
      signatureOverlay.style.left = leftPx + "px";
      signatureOverlay.style.top = topPx + "px";
      signPositionX = (leftPx / wrap.width) * 100;
      signPositionY = (topPx / wrap.height) * 100;
      useCustomPosition = true;
    }
    function stop() {
      signatureOverlay.classList.remove("dragging");
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseup", stop);
      document.removeEventListener("touchmove", move, { passive: false });
      document.removeEventListener("touchend", stop);
    }
    signatureOverlay.addEventListener("mousedown", (e) => {
      e.preventDefault();
      const r = signatureOverlay.getBoundingClientRect();
      startX = e.clientX;
      startY = e.clientY;
      startLeft = r.left - previewWrap.getBoundingClientRect().left;
      startTop = r.top - previewWrap.getBoundingClientRect().top;
      signatureOverlay.classList.add("dragging");
      document.addEventListener("mousemove", move);
      document.addEventListener("mouseup", stop);
    });
    signatureOverlay.addEventListener("touchstart", (e) => {
      e.preventDefault();
      const r = signatureOverlay.getBoundingClientRect();
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      startLeft = r.left - previewWrap.getBoundingClientRect().left;
      startTop = r.top - previewWrap.getBoundingClientRect().top;
      signatureOverlay.classList.add("dragging");
      document.addEventListener("touchmove", move, { passive: false });
      document.addEventListener("touchend", stop);
    });
  }
  setupOverlayDrag();

  function zoomIn() { setPreviewZoom(previewZoom + PREVIEW_ZOOM_STEP_BUTTON); }
  function zoomOut() { setPreviewZoom(previewZoom - PREVIEW_ZOOM_STEP_BUTTON); }
  if (btnZoomIn) btnZoomIn.addEventListener("click", zoomIn);
  if (btnZoomOut) btnZoomOut.addEventListener("click", zoomOut);
  if (btnZoomInPreview) btnZoomInPreview.addEventListener("click", zoomIn);
  if (btnZoomOutPreview) btnZoomOutPreview.addEventListener("click", zoomOut);
  if (previewZoomContainer) {
    previewZoomContainer.addEventListener("wheel", (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      setPreviewZoom(previewZoom + (e.deltaY > 0 ? -PREVIEW_ZOOM_STEP_SCROLL : PREVIEW_ZOOM_STEP_SCROLL));
    }, { passive: false });
  }

  dropzoneSignPdf.addEventListener("click", (e) => { if (e.target !== inputSignPdf) inputSignPdf.click(); });
  inputSignPdf.addEventListener("change", () => {
    if (inputSignPdf.files && inputSignPdf.files[0]) {
      dropzoneSignPdf.classList.add("has-file");
      dropzoneSignPdf.querySelector(".dropzone-text").textContent = inputSignPdf.files[0].name;
      loadPdfPreview();
    } else {
      dropzoneSignPdf.classList.remove("has-file");
      dropzoneSignPdf.querySelector(".dropzone-text").textContent = defaultSignPdfText;
      if (signPreviewRow) signPreviewRow.hidden = true;
      if (zoomBarInPreview) zoomBarInPreview.hidden = true;
      if (previewHint) previewHint.hidden = false;
      if (previewZoomContainer) previewZoomContainer.hidden = true;
    }
    updateSignPdfButton();
  });
  dropzoneSignPdf.addEventListener("dragover", (e) => { e.preventDefault(); dropzoneSignPdf.classList.add("dragover"); });
  dropzoneSignPdf.addEventListener("dragleave", () => { dropzoneSignPdf.classList.remove("dragover"); });
  dropzoneSignPdf.addEventListener("drop", (e) => {
    e.preventDefault();
    dropzoneSignPdf.classList.remove("dragover");
    const f = e.dataTransfer?.files?.[0];
    if (f && f.name.toLowerCase().endsWith(".pdf")) {
      const dt = new DataTransfer();
      dt.items.add(f);
      inputSignPdf.files = dt.files;
      dropzoneSignPdf.classList.add("has-file");
      dropzoneSignPdf.querySelector(".dropzone-text").textContent = f.name;
      loadPdfPreview();
      updateSignPdfButton();
    } else {
      showToast("Please drop a PDF file.", "error");
    }
  });

  signPage.addEventListener("change", () => { if (inputSignPdf.files?.length) loadPdfPreview(); });
  signPage.addEventListener("input", () => { if (inputSignPdf.files?.length) loadPdfPreview(); });
  signPosition.addEventListener("change", updateOverlayFromPreset);

  const ctx = canvas.getContext("2d");
  ctx.strokeStyle = "#111";
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  let drawing = false;

  function getPos(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    if (e.touches) {
      return { x: (e.touches[0].clientX - rect.left) * scaleX, y: (e.touches[0].clientY - rect.top) * scaleY };
    }
    return { x: (e.clientX - rect.left) * scaleX, y: (e.clientY - rect.top) * scaleY };
  }
  function start(e) {
    e.preventDefault();
    drawing = true;
    const p = getPos(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    signatureDrawn = true;
    updateSignPdfButton();
    updateSignatureThumb();
  }
  function move(e) {
    e.preventDefault();
    if (!drawing) return;
    const p = getPos(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }
  function end(e) {
    e.preventDefault();
    drawing = false;
  }
  canvas.addEventListener("mousedown", start);
  canvas.addEventListener("mousemove", move);
  canvas.addEventListener("mouseup", end);
  canvas.addEventListener("mouseleave", end);
  canvas.addEventListener("touchstart", start, { passive: false });
  canvas.addEventListener("touchmove", move, { passive: false });
  canvas.addEventListener("touchend", end, { passive: false });

  btnClearSignature.addEventListener("click", () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    signatureDrawn = false;
    signatureTyped = false;
    if (signatureTypeInput) signatureTypeInput.value = "";
    inputSignatureImage.value = "";
    renderTypedSignature();
    updateSignPdfButton();
    updateSignatureThumb();
  });
  inputSignatureImage.addEventListener("change", () => {
    if (inputSignatureImage.files && inputSignatureImage.files.length) {
      signatureDrawn = false;
      signatureTyped = false;
    }
    updateSignPdfButton();
    updateSignatureThumb();
  });

  btnSignPdf.dataset.label = btnSignPdf.textContent;
  async function signPdf() {
    const pdfFile = inputSignPdf.files?.[0];
    if (!pdfFile) {
      showToast("Please select a PDF file.", "error");
      return;
    }
    const form = new FormData();
    form.append("pdf", pdfFile);
    form.append("page", signPage.value || "1");
    form.append("position", signPosition.value || "bottom-right");
    if (useCustomPosition) {
      form.append("x_pct", String(signPositionX));
      form.append("y_pct", String(signPositionY));
    }
    const sigFile = inputSignatureImage.files?.[0];
    if (sigFile) {
      form.append("signature", sigFile);
    } else if (signatureTyped && typedSignatureCanvas) {
      form.append("signature_data", typedSignatureCanvas.toDataURL("image/png"));
    } else if (signatureDrawn) {
      form.append("signature_data", canvas.toDataURL("image/png"));
    } else {
      showToast("Please add a signature (draw, type, or upload).", "error");
      return;
    }
    setLoading(btnSignPdf, true);
    try {
      const res = await fetch("/api/sign-pdf", { method: "POST", body: form });
      const blob = await res.blob();
      if (!res.ok) {
        const err = await blob.text();
        let msg = "Signing failed.";
        try {
          const j = JSON.parse(err);
          if (j.error) msg = j.error;
        } catch (_) {}
        showToast(msg, "error");
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = (pdfFile.name.replace(/\.pdf$/i, "") || "document") + "_signed.pdf";
      a.click();
      URL.revokeObjectURL(url);
      showToast("Signed PDF downloaded.");
    } catch (e) {
      showToast("Network error. Please try again.", "error");
    } finally {
      setLoading(btnSignPdf, false);
    }
  }
  btnSignPdf.addEventListener("click", signPdf);
})();
