// Shown via <img onerror> wherever a category icon is rendered (here,
// admin.js's edit-category preview, and inline in index.html's static
// featured-category cards) for a category with no uploaded icon yet — a
// plain generic-image glyph, not a broken-image icon. Same constant name
// duplicated in each of those files rather than pulled from one shared
// script, since index.html doesn't otherwise load categories.js or
// admin.js and a one-line data URI isn't worth a new shared include for.
const CATEGORY_ICON_FALLBACK = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23888888' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Crect x='3' y='3' width='18' height='18' rx='3'/%3E%3Ccircle cx='8.5' cy='8.5' r='1.5'/%3E%3Cpath d='M21 15l-5-5L5 21'/%3E%3C/svg%3E";

function showCategorySkeletons() {
    const container = document.querySelector(".category-card-container");
    for (let i = 0; i < 4; i++) {
        const skel = document.createElement("div");
        skel.className = "skeleton-card category-skeleton";
        skel.innerHTML = `
            <div class="skeleton-icon"></div>
            <div class="skeleton-line skeleton-line-title"></div>
            <div class="skeleton-line skeleton-line-short"></div>
            <div class="skeleton-line skeleton-line-desc"></div>
            <div class="skeleton-line skeleton-line-desc2"></div>
        `;
        container.appendChild(skel);
    }
}

function removeCategorySkeletons() {
    document.querySelectorAll(".category-skeleton").forEach(el => el.remove());
}

async function fetchCategories(){
    const emptyState = document.querySelector(".category-empty-state");
    const emptyStateText = emptyState ? emptyState.querySelector(".category-empty-state-text") : null;
    showCategorySkeletons();
    try{
        const response = await fetch(`${ROOT_PATH}/retrieve-categories`);
        if(!response.ok){
            throw new Error(`HTTP ERROR! Status ${response.status}`);
        }
        const categories = await response.json();
        removeCategorySkeletons();
        if(categories.length === 0){
            if(emptyStateText) emptyStateText.textContent = "No categories have been added yet.";
            if(emptyState) emptyState.style.display = "flex";
            return;
        }
        categories.forEach(category => {
            addCategoryCard(category);
        })
    }catch (error){
        console.log('Fetching categories failed: ', error);
        removeCategorySkeletons();
        showToast("Couldn't load categories. Try refreshing the page.", "error");
        if(emptyStateText) emptyStateText.textContent = "Something went wrong loading categories.";
        if(emptyState) emptyState.style.display = "flex";
    }
}
async function addCategoryCard(category){
    try{
        const newCard = document.createElement("div");
        const container = document.querySelector(".category-card-container")
        newCard.className="category-card";
        const count = category["dataset_count"] || 0
        const countLabel = count === 1 ? "1 dataset" : `${count} datasets`
        newCard.innerHTML=`
        <a href="${window.ROOT_PATH}/datasets/category/${category["url"]}">
            <div class="category-card-content">
                <div class="category-card-icon">
                    <img src="${window.ROOT_PATH}/categories/${category["url"]}/icon" alt="category card icon" onerror="this.onerror=null;this.src=CATEGORY_ICON_FALLBACK;"></img>
                </div>
                <h2 class="category-card-name">${category["name"]}</h2>
                <span class="category-card-count">${countLabel}</span>
                <p class="category-card-description-text">${category["description"]}</p>
            </div>
        </a>
        `
        container.appendChild(newCard)
    }catch{

    }

}
function initCategorySearch(){
    const input = document.querySelector(".category-search-input");
    const button = document.querySelector(".category-search-submit");
    function submitSearch(){
        const query = input.value.trim();
        if(!query) return;
        window.location.href = `${window.ROOT_PATH}/datasets/search?search=${encodeURIComponent(query)}`;
    }
    button.addEventListener("click", submitSearch);
    input.addEventListener("keydown", (event) => {
        if(event.key === "Enter"){
            submitSearch();
        }
    });
}
function renderRecentlyViewed() {
    try {
        const recent = JSON.parse(localStorage.getItem("pelican-recently-viewed") || "[]");
        if (!recent.length) return;
        const section = document.getElementById("recently-viewed");
        const list = document.getElementById("recently-viewed-list");
        list.innerHTML = recent.map(d => `
            <a class="recently-viewed-card" href="${window.ROOT_PATH}/datasets/category/${d.category}">
                <span class="recently-viewed-name">${d.name}</span>
                <span class="recently-viewed-meta">${d.format}</span>
            </a>
        `).join("");
        section.style.display = "";
    } catch {}
}

function renderFavorites() {
    try {
        const favs = JSON.parse(localStorage.getItem("pelican-favorites") || "[]");
        if (!favs.length) return;
        const section = document.getElementById("favorites-section");
        const list = document.getElementById("favorites-list");
        list.innerHTML = favs.map(name => `
            <div class="favorites-card">
                <i class="fa fa-star favorites-card-star"></i>
                <span class="favorites-card-name">${name}</span>
            </div>
        `).join("");
        section.style.display = "";
    } catch {}
}

function formatActivityBytes(bytes) {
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
    return `${days}d ago`;
}

function renderMyActivity() {
    try {
        const history = JSON.parse(localStorage.getItem("pelican-download-history") || "[]");
        if (!history.length) return;
        const section = document.getElementById("my-activity");
        const statsEl = document.getElementById("my-activity-stats");
        const recentEl = document.getElementById("my-activity-recent");

        const totalBytes = history.reduce((s, d) => s + (d.sizeBytes || 0), 0);
        const totalFiles = history.reduce((s, d) => s + (d.fileCount || 0), 0);
        const uniqueDatasets = new Set(history.map(d => d.name)).size;

        statsEl.innerHTML = `
            <div class="my-activity-stat">
                <span class="my-activity-stat-value">${formatActivityBytes(totalBytes)}</span>
                <span class="my-activity-stat-label">Total Downloaded</span>
            </div>
            <div class="my-activity-stat">
                <span class="my-activity-stat-value">${totalFiles.toLocaleString()}</span>
                <span class="my-activity-stat-label">Files</span>
            </div>
            <div class="my-activity-stat">
                <span class="my-activity-stat-value">${history.length}</span>
                <span class="my-activity-stat-label">Sessions</span>
            </div>
            <div class="my-activity-stat">
                <span class="my-activity-stat-value">${uniqueDatasets}</span>
                <span class="my-activity-stat-label">Datasets</span>
            </div>
        `;

        const recent = history.slice(0, 5);
        recentEl.innerHTML = `
            <span class="my-activity-recent-title">Recent Downloads</span>
            ${recent.map(d => `
                <div class="my-activity-row">
                    <i class="fa fa-download my-activity-row-icon"></i>
                    <span class="my-activity-row-name">${d.name}</span>
                    <span class="my-activity-row-size">${formatActivityBytes(d.sizeBytes || 0)}</span>
                    <span class="my-activity-row-time">${timeAgo(d.time)}</span>
                </div>
            `).join("")}
        `;

        section.style.display = "";
    } catch {}
}

function main(){
    document.addEventListener("DOMContentLoaded", (event) => {
        renderRecentlyViewed();
        renderFavorites();
        renderMyActivity();
        fetchCategories();
        initCategorySearch();
    })
}
main();