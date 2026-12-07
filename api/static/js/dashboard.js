function formatBytes(bytes) {
    if (bytes === 0) return "0 B";
    const units = ["B", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    const val = bytes / Math.pow(1024, i);
    return `${val < 10 ? val.toFixed(1) : Math.round(val)} ${units[i]}`;
}

function timeAgo(ts) {
    const diff = Date.now() - ts;
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return "just now";
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    if (days < 30) return `${days}d ago`;
    return new Date(ts).toLocaleDateString();
}

function formatDate(ts) {
    return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function getHistory() {
    try { return JSON.parse(localStorage.getItem("pelican-download-history") || "[]"); } catch { return []; }
}
function getFavorites() {
    try { return JSON.parse(localStorage.getItem("pelican-favorites") || "[]"); } catch { return []; }
}
function getRecent() {
    try { return JSON.parse(localStorage.getItem("pelican-recently-viewed") || "[]"); } catch { return []; }
}

function animateCounter(el, endValue, formatter, duration) {
    duration = duration || 1000;
    const start = performance.now();
    function tick(now) {
        const t = Math.min((now - start) / duration, 1);
        const ease = 1 - Math.pow(1 - t, 3);
        const current = Math.round(endValue * ease);
        el.textContent = formatter(current);
        if (t < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
}

function renderStats(history) {
    const totalBytes = history.reduce((s, d) => s + (d.sizeBytes || 0), 0);
    const totalFiles = history.reduce((s, d) => s + (d.fileCount || 0), 0);
    const uniqueDatasets = new Set(history.map(d => d.name)).size;

    const valEls = document.querySelectorAll(".dash-stat-value");
    animateCounter(valEls[0], totalBytes, formatBytes);
    animateCounter(valEls[1], totalFiles, v => v.toLocaleString());
    animateCounter(valEls[2], history.length, v => v.toLocaleString());
    animateCounter(valEls[3], uniqueDatasets, v => v.toLocaleString());
}

function renderTimeline(history) {
    const container = document.getElementById("dash-timeline");
    const empty = document.getElementById("dash-timeline-empty");

    if (!history.length) {
        container.style.display = "none";
        empty.style.display = "";
        return;
    }

    const dayMap = {};
    const now = new Date();
    for (let i = 29; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(d.getDate() - i);
        const key = d.toISOString().slice(0, 10);
        dayMap[key] = 0;
    }

    history.forEach(d => {
        const key = new Date(d.time).toISOString().slice(0, 10);
        if (key in dayMap) dayMap[key] += (d.sizeBytes || 0);
    });

    const values = Object.values(dayMap);
    const maxVal = Math.max(...values, 1);
    const days = Object.keys(dayMap);

    container.innerHTML = days.map((day, i) => {
        const pct = Math.max((values[i] / maxVal) * 100, values[i] > 0 ? 4 : 0);
        const label = new Date(day + "T12:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" });
        const tooltip = `${label}: ${formatBytes(values[i])}`;
        return `<div class="dash-timeline-bar" style="height:${pct}%" data-tooltip="${tooltip}"></div>`;
    }).join("");
}

const BREAKDOWN_COLORS = ["#cfb991", "#8e6f3e", "#ddb945", "#6b5b3e", "#c4a35a", "#9b8656", "#b5985a"];

function renderBreakdown(history) {
    const container = document.getElementById("dash-breakdown");
    const empty = document.getElementById("dash-breakdown-empty");

    if (!history.length) {
        container.style.display = "none";
        empty.style.display = "";
        return;
    }

    const catMap = {};
    history.forEach(d => {
        const cat = d.category || "Unknown";
        catMap[cat] = (catMap[cat] || 0) + (d.sizeBytes || 0);
    });

    const sorted = Object.entries(catMap).sort((a, b) => b[1] - a[1]);
    const maxVal = sorted[0][1];

    container.innerHTML = sorted.map(([cat, bytes], i) => {
        const pct = (bytes / maxVal) * 100;
        const color = BREAKDOWN_COLORS[i % BREAKDOWN_COLORS.length];
        return `
        <div class="dash-breakdown-row">
            <span class="dash-breakdown-color" style="background-color:${color}"></span>
            <span class="dash-breakdown-name">${cat}</span>
            <div class="dash-breakdown-bar-track">
                <div class="dash-breakdown-bar-fill" style="width:${pct}%;background-color:${color}"></div>
            </div>
            <span class="dash-breakdown-value">${formatBytes(bytes)}</span>
        </div>`;
    }).join("");
}

function renderTopDownloaded(history) {
    const container = document.getElementById("dash-top-list");

    if (!history.length) {
        container.innerHTML = `<div class="dash-empty-state"><i class="fa fa-trophy"></i><span>No downloads yet</span></div>`;
        return;
    }

    const countMap = {};
    history.forEach(d => { countMap[d.name] = (countMap[d.name] || 0) + 1; });
    const sorted = Object.entries(countMap).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const rankClasses = ["gold", "silver", "bronze", "other", "other"];

    container.innerHTML = sorted.map(([name, count], i) => `
        <div class="dash-top-row">
            <span class="dash-top-rank ${rankClasses[i]}">${i + 1}</span>
            <span class="dash-top-name">${name}</span>
            <span class="dash-top-count">${count} download${count !== 1 ? "s" : ""}</span>
        </div>
    `).join("");
}

function renderFavorites() {
    const favs = getFavorites();
    const container = document.getElementById("dash-favorites");
    const empty = document.getElementById("dash-favorites-empty");
    const countEl = document.getElementById("fav-count");

    if (countEl) countEl.textContent = favs.length || "";

    if (!favs.length) {
        container.style.display = "none";
        empty.style.display = "";
        return;
    }

    container.innerHTML = favs.map(name => `
        <div class="dash-fav-row">
            <i class="fa fa-star dash-fav-star"></i>
            <span class="dash-fav-name">${name}</span>
            <button class="dash-fav-remove" data-name="${name}" title="Remove favorite">
                <i class="fa fa-times"></i>
            </button>
        </div>
    `).join("");

    container.querySelectorAll(".dash-fav-remove").forEach(btn => {
        btn.addEventListener("click", () => {
            const n = btn.dataset.name;
            const updated = getFavorites().filter(f => f !== n);
            localStorage.setItem("pelican-favorites", JSON.stringify(updated));
            renderFavorites();
            showToast(`Removed "${n}" from favorites`, "info");
        });
    });
}

function renderRecent() {
    const recent = getRecent();
    const container = document.getElementById("dash-recent");
    const empty = document.getElementById("dash-recent-empty");

    if (!recent.length) {
        container.style.display = "none";
        empty.style.display = "";
        return;
    }

    container.innerHTML = recent.map(d => `
        <a class="dash-recent-row" href="${window.ROOT_PATH}/datasets/category/${d.category || ''}">
            <i class="fa fa-folder-o dash-recent-icon"></i>
            <span class="dash-recent-name">${d.name}</span>
            <span class="dash-recent-format">${d.format || ""}</span>
        </a>
    `).join("");
}

function renderHistory(history, filter) {
    const container = document.getElementById("dash-history");
    const empty = document.getElementById("dash-history-empty");
    const toolbar = document.getElementById("dash-history-toolbar");
    const countEl = document.getElementById("history-count");

    if (!history.length) {
        container.style.display = "none";
        toolbar.style.display = "none";
        empty.style.display = "";
        return;
    }

    toolbar.style.display = "";
    if (countEl) countEl.textContent = history.length;

    let filtered = history;
    if (filter) {
        const q = filter.toLowerCase();
        filtered = history.filter(d => d.name.toLowerCase().includes(q));
    }

    container.innerHTML = filtered.map(d => `
        <div class="dash-history-row">
            <i class="fa fa-download dash-history-row-icon"></i>
            <span class="dash-history-row-name">${d.name}</span>
            <span class="dash-history-row-files">${d.fileCount || 0} files</span>
            <span class="dash-history-row-size">${formatBytes(d.sizeBytes || 0)}</span>
            <span class="dash-history-row-date">${timeAgo(d.time)}</span>
        </div>
    `).join("");

    if (!filtered.length && filter) {
        container.innerHTML = `<div class="dash-empty-state"><i class="fa fa-search"></i><span>No downloads match "${filter}"</span></div>`;
    }
}

function exportCSV(history) {
    if (!history.length) return;
    const header = "Name,Files,Size (bytes),Size,Date\n";
    const rows = history.map(d =>
        `"${d.name}",${d.fileCount || 0},${d.sizeBytes || 0},"${formatBytes(d.sizeBytes || 0)}","${formatDate(d.time)}"`
    ).join("\n");
    const blob = new Blob([header + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "pelicanvil-downloads.csv";
    a.click();
    URL.revokeObjectURL(url);
    showToast("Download history exported", "success");
}

function clearData(key, label) {
    if (!confirm(`Clear all ${label}? This cannot be undone.`)) return;
    localStorage.removeItem(key);
    showToast(`${label} cleared`, "info");
    location.reload();
}

document.addEventListener("DOMContentLoaded", () => {
    const history = getHistory();

    renderStats(history);
    renderTimeline(history);
    renderBreakdown(history);
    renderTopDownloaded(history);
    renderFavorites();
    renderRecent();
    renderHistory(history);

    const searchInput = document.getElementById("dash-history-search");
    if (searchInput) {
        searchInput.addEventListener("input", () => {
            renderHistory(history, searchInput.value);
        });
    }

    const exportBtn = document.getElementById("dash-export-btn");
    if (exportBtn) exportBtn.addEventListener("click", () => exportCSV(history));

    document.getElementById("clear-history-btn").addEventListener("click", () =>
        clearData("pelican-download-history", "Download history"));
    document.getElementById("clear-favorites-btn").addEventListener("click", () =>
        clearData("pelican-favorites", "Favorites"));
    document.getElementById("clear-recent-btn").addEventListener("click", () =>
        clearData("pelican-recently-viewed", "Recently viewed"));
    document.getElementById("clear-all-btn").addEventListener("click", () => {
        if (!confirm("Clear ALL personal data? This cannot be undone.")) return;
        localStorage.removeItem("pelican-download-history");
        localStorage.removeItem("pelican-favorites");
        localStorage.removeItem("pelican-recently-viewed");
        showToast("All data cleared", "info");
        location.reload();
    });
});
