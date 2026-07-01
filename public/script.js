(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);

  const form = $("transformForm");
  const transformBtn = $("transformBtn");
  const csvInput = $("csvInput");
  const resumeInput = $("resumeInput");
  const configInput = $("configInput");
  const loading = $("loading");
  const errorBox = $("errorBox");
  const resultSection = $("resultSection");
  const validationSummary = $("validationSummary");
  const projectedOutput = $("projectedOutput");
  const canonicalOutput = $("canonicalOutput");
  const configOutput = $("configOutput");
  const downloadBtn = $("downloadBtn");
  const copyBtn = $("copyBtn");

  let currentResult = null;

  const csvFilesArray = [];
  const resumeFilesArray = [];
  const configFilesArray = [];

  function renderFileList(listId, arrayRef, cardId) {
    const listEl = $(listId);
    const card = $(cardId);
    listEl.innerHTML = "";
    
    if (listId === "configList") listEl.classList.add("config-list");

    if (arrayRef.length === 0) {
      listEl.classList.add("empty");
      card.classList.remove("has-file");
    } else {
      listEl.classList.remove("empty");
      card.classList.add("has-file");
      arrayRef.forEach((file, index) => {
        const li = document.createElement("li");
        li.className = "file-item";
        li.innerHTML = `<span><span style="color:var(--success); font-weight: bold; margin-right: 4px;">✓</span> ${file.name}</span> <button type="button" class="remove-file-btn" data-index="${index}">[Remove]</button>`;
        listEl.appendChild(li);
      });

      listEl.querySelectorAll(".remove-file-btn").forEach(btn => {
        btn.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          const idx = parseInt(btn.dataset.index, 10);
          arrayRef.splice(idx, 1);
          renderFileList(listId, arrayRef, cardId);
          transformBtn.disabled = !(csvFilesArray.length > 0 || resumeFilesArray.length > 0);
        });
      });
    }
  }

  function setupFileInput(input, listId, cardId, arrayRef) {
    input.addEventListener("change", () => {
      if (input.files.length > 0) {
        if (input.name === "config") {
          arrayRef.length = 0;
          arrayRef.push(input.files[0]);
        } else {
          Array.from(input.files).forEach(f => {
            if (!arrayRef.some(existing => existing.name === f.name)) {
              arrayRef.push(f);
            }
          });
        }
      }
      renderFileList(listId, arrayRef, cardId);
      transformBtn.disabled = !(csvFilesArray.length > 0 || resumeFilesArray.length > 0);
      input.value = ""; // clear so identical files can fire change event again
    });
    
    renderFileList(listId, arrayRef, cardId);
  }

  setupFileInput(csvInput, "csvList", "csvCard", csvFilesArray);
  setupFileInput(resumeInput, "resumeList", "resumeCard", resumeFilesArray);
  setupFileInput(configInput, "configList", "configCard", configFilesArray);

  // Tabs
  document.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
      document.querySelectorAll(".tab-content").forEach((tc) => tc.classList.add("hidden"));
      tab.classList.add("active");
      $(tab.dataset.tab + "Tab").classList.remove("hidden");
    });
  });

  // Submit
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    errorBox.classList.add("hidden");
    resultSection.classList.add("hidden");
    loading.classList.remove("hidden");
    transformBtn.disabled = true;

    const formData = new FormData();
    csvFilesArray.forEach((file) => formData.append("csv", file));
    resumeFilesArray.forEach((file) => formData.append("resume", file));
    if (configFilesArray.length > 0) formData.append("config", configFilesArray[0]);

    try {
      const res = await fetch("/api/transform", { method: "POST", body: formData });
      const data = await res.json();
      loading.classList.add("hidden");
      if (!res.ok) throw new Error(data.error || "Transform failed");
      currentResult = data;
      displayResult(data);
    } catch (err) {
      loading.classList.add("hidden");
      errorBox.textContent = "Error: " + err.message;
      errorBox.classList.remove("hidden");
    } finally {
      transformBtn.disabled = !(csvFilesArray.length > 0 || resumeFilesArray.length > 0);
    }
  });

  function displayResult(data) {
    validationSummary.innerHTML = "";
    const warningsSection = $("warningsSection");
    const warningsList = $("warningsList");
    const warningsHeader = $("warningsHeader");
    
    warningsSection.classList.add("hidden");
    warningsList.innerHTML = "";

    const projValid = data.validation.projected.every((v) => v.valid);
    const canValid = data.validation.canonical.every((v) => v.valid);
    
    // Collect all warnings
    const allWarnings = [];
    data.candidates.forEach((cand, idx) => {
       const w1 = data.validation.projected[idx]?.warnings || [];
       const w2 = data.validation.canonical[idx]?.warnings || [];
       const e1 = data.validation.projected[idx]?.errors || [];
       
       w1.forEach(w => allWarnings.push({ type: "Warning", msg: w.message, candId: cand.candidate_id }));
       w2.forEach(w => allWarnings.push({ type: "Warning", msg: w.message, candId: cand.candidate_id }));
       e1.forEach(e => allWarnings.push({ type: "Error", msg: e.message, candId: cand.candidate_id }));
    });

    const warningCount = allWarnings.length;

    addBadge(`Projected: ${projValid ? "Valid" : "Invalid"}`, projValid);
    addBadge(`Canonical: ${canValid ? "Valid" : "Invalid"}`, canValid);
    
    if (warningCount > 0) {
       const badge = addBadge(`${warningCount} warning(s)`, false, true);
       badge.style.cursor = "pointer";
       badge.title = "Click to view details";
       badge.addEventListener("click", () => {
           warningsSection.scrollIntoView({ behavior: "smooth", block: "start" });
           warningsSection.style.borderColor = "var(--warning)";
           setTimeout(() => warningsSection.style.borderColor = "var(--border)", 1500);
       });
       
       warningsSection.classList.remove("hidden");
       warningsHeader.innerHTML = `<span style="color: var(--warning);">⚠</span> Warnings (${warningCount})`;
       
       allWarnings.forEach(w => {
           const div = document.createElement("div");
           div.style.padding = "1rem";
           div.style.background = w.type === "Warning" ? "#fff8e8" : "#fff4f2";
           div.style.border = `1px solid ${w.type === "Warning" ? "#f2d48a" : "#f1a8a1"}`;
           div.style.borderRadius = "4px";
           div.style.fontSize = "0.95rem";
           
           let formattedMsg = w.msg.replace(/\\n/g, "<br/>");
           
           div.innerHTML = `
              <div style="font-weight: bold; margin-bottom: 0.5rem; color: ${w.type === "Warning" ? 'var(--warning)' : 'var(--error)'};">
                • ${w.type === "Warning" ? (w.msg.includes("Identity Conflict") ? "Identity Conflict" : "Data Warning") : "Schema Error"}
              </div>
              <div style="margin-bottom: 0.5rem; font-size: 0.85rem; color: #555;">Candidate ID: ${w.candId}</div>
              <div style="color: var(--text-color);">${formattedMsg}</div>
           `;
           warningsList.appendChild(div);
       });
    }

    addBadge(`${data.candidates.length} candidate(s)`, true);

    projectedOutput.textContent = JSON.stringify(data.candidates, null, 2);
    canonicalOutput.textContent = JSON.stringify(data.canonical || [], null, 2);
    configOutput.textContent = JSON.stringify(data.config_used, null, 2);
    resultSection.classList.remove("hidden");
  }

  function addBadge(text, valid, isWarningBadge = false) {
    const el = document.createElement("span");
    el.className = "validation-badge " + (valid ? "valid" : (isWarningBadge ? "warning" : "invalid"));
    if (isWarningBadge) {
       el.style.backgroundColor = "var(--warning)";
       el.style.color = "white";
    }
    el.textContent = text;
    validationSummary.appendChild(el);
    return el;
  }

  downloadBtn.addEventListener("click", () => {
    if (!currentResult) return;
    const blob = new Blob([JSON.stringify(currentResult, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "transformer_output.json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  });

  copyBtn.addEventListener("click", async () => {
    if (!currentResult) return;
    const text = JSON.stringify(currentResult, null, 2);
    try {
      await navigator.clipboard.writeText(text);
    } catch (_) {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    copyBtn.querySelector("span").textContent = "OK";
    setTimeout(() => { copyBtn.querySelector("span").textContent = "CP"; }, 1500);
  });
})();
