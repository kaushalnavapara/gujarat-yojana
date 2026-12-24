let schemes = [];
let selectedNeed = "";

const form = document.getElementById("filterForm");
const results = document.getElementById("results");

const jobForm = document.getElementById("jobSearchForm");
const jobResults = document.getElementById("jobResults");

const API_URL = "https://gujarat-yojana-api.kaushalnavapara.workers.dev/api/jobs/search";

let allJobResults = [];
let allJobSources = [];
let visibleJobCount = 5;
const JOBS_PER_PAGE = 5;


async function loadSchemes() {
    try {
        const response = await fetch("data/schemes.json", {cache: "no-store"});

        if (!response.ok) {
            throw new Error("Unable to load schemes");
        }

        schemes = await response.json();
        document.getElementById("resultCount").textContent =
            schemes.length + " યોજનાઓ";

        displayResults(schemes);
    } catch (error) {
        console.error("Scheme loading error:", error);
        results.textContent = "યોજનાઓ લોડ થઈ શકી નથી. પેજ રિફ્રેશ કરો.";
    }
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[character]);
}

function safeUrl(value) {
    try {
        const url = new URL(value);
        return url.protocol === "https:" ? url.href : "";
    } catch {
        return "";
    }
}

function getUserData() {
    const age = document.getElementById("age").value;
    const income = document.getElementById("income").value;

    return {
        age: age ? Number(age) : null,
        income: income ? Number(income) : null,
        gender: document.getElementById("gender").value,
        category: document.getElementById("category").value,
        occupation: document.getElementById("occupation").value,
        state: document.getElementById("state").value
    };
}

function displayResults(list) {
    document.getElementById("resultCount").textContent =
        list.length + " યોજનાઓ";

    if (!list.length) {
        results.innerHTML = `
            <div class="empty-state">
                <span>🔎</span>
                <h3>કોઈ યોજના મળી નથી</h3>
                <p>તમારી પસંદગી બદલીને ફરી પ્રયાસ કરો.</p>
            </div>`;
        return;
    }

    results.innerHTML = list.map(scheme => {
        const documents = (scheme.documents || []).map(doc => `
            <li>${escapeHTML(doc)}</li>
        `).join("");

        const officialUrl = safeUrl(scheme.official_url);

        return `
            <article class="scheme-card">
                <div class="scheme-top">
                    <span class="scheme-badge">સંભવિત યોજના</span>
                </div>

                <h3>${escapeHTML(scheme.name)}</h3>
                <p class="english-name">${escapeHTML(scheme.name_en)}</p>
                <p class="description">${escapeHTML(scheme.description)}</p>

                <div class="documents">
                    <h4>📄 જરૂરી દસ્તાવેજો</h4>
                    <ul>${documents}</ul>
                </div>

                <div class="conditions">
                    <strong>ખાસ નોંધ:</strong>
                    ${escapeHTML(scheme.conditions)}
                </div>

                ${officialUrl ? `
                    <a class="apply-btn" href="${escapeHTML(officialUrl)}"
                        target="_blank" rel="noopener noreferrer">
                        સત્તાવાર વેબસાઇટ જુઓ ↗
                    </a>` : ""}
            </article>`;
    }).join("");
}

form.addEventListener("submit", event => {
    event.preventDefault();

    const user = getUserData();

    if (user.age !== null &&
        (!Number.isInteger(user.age) || user.age < 1 || user.age > 120)) {
        alert("યોગ્ય ઉંમર દાખલ કરો.");
        return;
    }

    selectedNeed = "";

    document.querySelectorAll(".need-card").forEach(card =>
        card.classList.remove("selected")
    );

    document.getElementById("resultsTitle").textContent =
        "તમારા માટેની યોજનાઓ";

    displayResults(filterSchemes(schemes, user));
});

form.addEventListener("reset", () => {
    selectedNeed = "";

    document.querySelectorAll(".need-card").forEach(card =>
        card.classList.remove("selected")
    );

    setTimeout(() => {
        document.getElementById("resultsTitle").textContent =
            "ઉપલબ્ધ યોજનાઓ";
        displayResults(schemes);
    }, 0);
});

document.querySelectorAll(".need-card").forEach(card => {
    card.addEventListener("click", () => {
        selectedNeed = card.dataset.need;

        document.querySelectorAll(".need-card").forEach(item =>
            item.classList.remove("selected")
        );

        card.classList.add("selected");

        const matching = filterByNeed(schemes, selectedNeed);

        document.getElementById("resultsTitle").textContent =
            card.querySelector("strong").textContent + " માટેની યોજનાઓ";

        displayResults(matching);

        document.getElementById("results").scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    });
});

function setJobStatus(message, type = "") {
    const status = document.getElementById("jobStatus");
    status.textContent = message;
    status.className = "job-status " + type;
}


function renderJobs(jobs, sources) {
    allJobResults = Array.isArray(jobs) ? jobs : [];
    allJobSources = Array.isArray(sources) ? sources : [];
    visibleJobCount = JOBS_PER_PAGE;
    renderVisibleJobs();
}

function renderVisibleJobs() {
    const totalJobs = allJobResults.length;
    const visibleJobs = allJobResults.slice(0, visibleJobCount);

    document.getElementById("jobResultCount").textContent = totalJobs
        ? `${visibleJobs.length} / ${totalJobs} નોકરીઓ`
        : "0 નોકરીઓ";

    if (!totalJobs) {
        jobResults.innerHTML = `
            <div class="empty-state">
                <span>🔎</span>
                <h3>હાલ કોઈ વિશ્વસનીય પરિણામ મળ્યું નથી</h3>
                <p>બીજો જિલ્લો અથવા લાયકાત પસંદ કરીને ફરી શોધો.</p>
            </div>`;
        return;
    }

    const cardsHTML = visibleJobs.map(job => {
        const officialUrl = safeUrl(job.apply_url);
        const sector = String(job.sector || "").toLowerCase();

        const sectorLabel = sector === "government"
            ? "સરકારી નોકરી"
            : sector === "private"
                ? "ખાનગી નોકરી"
                : "નોકરી";

        const sourceItems = (Array.isArray(job.source_urls) ? job.source_urls : [])
            .map(url => safeUrl(url))
            .filter(Boolean);

        return `
            <article class="job-card">
                <div class="job-card-top">
                    <span class="scheme-badge ${sector === "private" ? "private-badge" : ""}">
                        ${escapeHTML(sectorLabel)}
                    </span>

                    ${job.last_date ? `
                        <span class="deadline-badge">
                            છેલ્લી તારીખ: ${escapeHTML(job.last_date)}
                        </span>` : ""}
                </div>

                <h3>${escapeHTML(job.title || "નોકરીની વિગતો ઉપલબ્ધ નથી")}</h3>

                <p class="job-company">
                    ${escapeHTML(job.organization || "સંસ્થા સ્પષ્ટ નથી")}
                </p>

                <div class="job-details">
                    <p><strong>📍 સ્થળ:</strong> ${escapeHTML(job.location || "જાહેરાતમાં તપાસો")}</p>
                    <p><strong>🎓 લાયકાત:</strong> ${escapeHTML(job.qualification || "સત્તાવાર જાહેરાત તપાસો")}</p>
                    <p><strong>👤 જગ્યાઓ:</strong> ${escapeHTML(job.vacancies || "માહિતી ઉપલબ્ધ નથી")}</p>
                    <p><strong>💰 પગાર:</strong> ${escapeHTML(job.salary || "જાહેરાતમાં તપાસો")}</p>
                    <p><strong>📅 જાહેરાત તારીખ:</strong> ${escapeHTML(job.publish_date || "મળેલી નથી")}</p>
                    <p><strong>📌 સ્થિતિ:</strong> ${escapeHTML(job.status || "સત્તાવાર સાઇટ પર તપાસો")}</p>
                </div>

                <p class="description">${escapeHTML(job.description || "")}</p>

                ${job.age_limit ? `
                    <p class="job-extra">
                        <strong>ઉંમર મર્યાદા:</strong>
                        ${escapeHTML(job.age_limit)}
                    </p>` : ""}

                ${officialUrl ? `
                    <a class="apply-btn" href="${escapeHTML(officialUrl)}"
                        target="_blank" rel="noopener noreferrer">
                        સત્તાવાર અરજી / જાહેરાત જુઓ ↗
                    </a>` : `
                    <p class="unverified-link">
                        સત્તાવાર અરજી લિંક મળી નથી. સંસ્થાની વેબસાઇટ પર તપાસો.
                    </p>`}

                ${sourceItems.length ? `
                    <div class="source-list">
                        <strong>સ્રોત:</strong>
                        ${sourceItems.map((url, index) => `
                            <a href="${escapeHTML(url)}" target="_blank"
                                rel="noopener noreferrer">Source ${index + 1} ↗</a>
                        `).join(" ")}
                    </div>` : ""}
            </article>`;
    }).join("");

    const remainingJobs = totalJobs - visibleJobs.length;

    const loadMoreHTML = remainingJobs > 0 ? `
        <div class="load-more-wrap">
            <button type="button" class="load-more-btn" id="loadMoreJobsButton">
                વધુ નોકરીઓ જુઓ (${Math.min(JOBS_PER_PAGE, remainingJobs)} વધુ) ↓
            </button>
            <span class="load-more-info">
                હજુ ${remainingJobs} નોકરીઓ બાકી
            </span>
        </div>` : "";

    const sourcesHTML = allJobSources.length ? `
        <div class="search-sources">
            <h3>🔗 શોધના સ્રોત</h3>
            <div class="source-links">
                ${allJobSources.map(source => {
                    const url = safeUrl(source.url);

                    return url ? `
                        <a href="${escapeHTML(url)}" target="_blank"
                            rel="noopener noreferrer">
                            ${escapeHTML(source.title || url)} ↗
                        </a>` : "";
                }).join("")}
            </div>
        </div>` : "";

    jobResults.innerHTML = cardsHTML + loadMoreHTML + sourcesHTML;

    const loadMoreButton = document.getElementById("loadMoreJobsButton");

    if (loadMoreButton) {
        loadMoreButton.addEventListener("click", () => {
            visibleJobCount += JOBS_PER_PAGE;
            renderVisibleJobs();
        });
    }
}

jobForm.addEventListener("submit", async event => {
    event.preventDefault();

    const button = document.getElementById("jobSearchButton");
    const district = document.getElementById("jobDistrict").value;
    const qualification = document.getElementById("jobQualification").value;
    const sector = document.getElementById("jobSector").value;
    const keyword = document.getElementById("jobKeyword").value.trim();

    if (keyword.length > 100) {
        setJobStatus("નોકરીનું નામ 100 અક્ષરથી ઓછું રાખો.", "error");
        return;
    }

    button.disabled = true;
    button.textContent = "શોધ ચાલુ છે...";
    allJobResults = [];
    allJobSources = [];
    visibleJobCount = JOBS_PER_PAGE;
    jobResults.innerHTML = "";
    document.getElementById("jobResultCount").textContent = "શોધ ચાલુ છે";

    setJobStatus("Google Search દ્વારા નવી ભરતી અને નોકરીઓ શોધાઈ રહી છે. થોડી રાહ જુઓ...", "loading");

    try {
        if (API_URL.includes("YOUR-WORKER-NAME")) {
            throw new Error("Cloudflare Worker URL હજુ સેટ કરેલું નથી. js/app.js માં API_URL બદલો.");
        }

        const response = await fetch(API_URL, {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({
                district,
                qualification,
                sector,
                keyword
            })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "નોકરીની માહિતી મેળવી શકાઈ નથી.");
        }

        const jobs = Array.isArray(data.jobs) ? data.jobs : [];
        const sources = Array.isArray(data.sources) ? data.sources : [];

        document.getElementById("jobResultsTitle").textContent =
            district === "Gujarat - All Districts"
                ? "ગુજરાતમાં મળેલી નોકરીઓ"
                : district + " માં મળેલી નોકરીઓ";

        renderJobs(jobs, sources);

        const updated = data.generated_at
            ? " | શોધ સમય: " + data.generated_at
            : "";

        setJobStatus(
            (data.message || "શોધ પૂર્ણ થઈ.") +
            " મળેલા પરિણામો અરજી કરતાં પહેલાં સત્તાવાર રીતે ચકાસો." +
            updated,
            "success"
        );

    } catch (error) {
        console.error("Job search error:", error);

        setJobStatus(error.message || "કંઈક ખોટું થયું. ફરી પ્રયાસ કરો.", "error");

        jobResults.innerHTML = `
            <div class="empty-state">
                <span>⚠️</span>
                <h3>શોધ પૂર્ણ થઈ શકી નથી</h3>
                <p>${escapeHTML(error.message)}</p>
            </div>`;
    } finally {
        button.disabled = false;
        button.textContent = "🔍 નોકરીઓ શોધો";
    }
});

jobForm.addEventListener("reset", () => {
    setTimeout(() => {
        allJobResults = [];
        allJobSources = [];
        visibleJobCount = JOBS_PER_PAGE;
        jobResults.innerHTML = `
            <div class="empty-state">
                <span>💼</span>
                <h3>નોકરીની માહિતી અહીં દેખાશે</h3>
                <p>Live Search કરવા ઉપરની વિગતો પસંદ કરો.</p>
            </div>`;
        document.getElementById("jobResultCount").textContent = "0 નોકરીઓ";
        setJobStatus("શહેર, લાયકાત અને નોકરીનો પ્રકાર પસંદ કરીને Live Search કરો.");
    }, 0);
});

loadSchemes();
