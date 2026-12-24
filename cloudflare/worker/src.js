const MAX_BODY_SIZE = 4000;
const MAX_RESULTS = 8;

function corsHeaders(origin, env) {
    const allowed = [
        "https://kaushalnavapara.github.io",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
        env.ALLOWED_ORIGIN
    ].filter(Boolean);

    return {
        "Access-Control-Allow-Origin": allowed.includes(origin) ? origin : "null",
        "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Max-Age": "86400",
        "Vary": "Origin"
    };
}

function jsonResponse(data, status, headers) {
    return new Response(JSON.stringify(data), {
        status,
        headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store",
            ...headers
        }
    });
}

function cleanText(value, maxLength = 100) {
    if (typeof value !== "string") return "";

    return value
        .trim()
        .replace(/[<>]/g, "")
        .slice(0, maxLength);
}

function getIndiaDate() {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(new Date());

    const values = {};

    for (const part of parts) {
        values[part.type] = part.value;
    }

    return `${values.year}-${values.month}-${values.day}`;
}

function parseDate(value) {
    if (typeof value !== "string") return null;

    const text = value.trim();

    if (!text) return null;

    let match = text.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);

    if (match) {
        const year = Number(match[1]);
        const month = Number(match[2]);
        const day = Number(match[3]);

        return isValidDate(year, month, day)
            ? `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
            : null;
    }

    match = text.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2})\b/);

    if (match) {
        const day = Number(match[1]);
        const month = Number(match[2]);
        const year = Number(match[3]);

        return isValidDate(year, month, day)
            ? `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
            : null;
    }

    return null;
}

function isValidDate(year, month, day) {
    const date = new Date(Date.UTC(year, month - 1, day));

    return date.getUTCFullYear() === year &&
        date.getUTCMonth() === month - 1 &&
        date.getUTCDate() === day;
}

function extractWalkInDate(job) {
    const text = `${job.title || ""} ${job.description || ""} ${job.status || ""}`;

    if (!/\b(walk[\s-]?in|interview|interviews|વોક[\s-]?ઇન)\b/i.test(text)) {
        return null;
    }

    const dateMatches = text.match(
        /\b(?:20\d{2}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]20\d{2})\b/g
    );

    if (!dateMatches || !dateMatches.length) return null;

    return parseDate(dateMatches[dateMatches.length - 1]);
}

function extractOutput(interaction) {
    if (typeof interaction.output_text === "string") {
        return interaction.output_text;
    }

    const texts = [];

    for (const step of interaction.steps || []) {
        if (step.type !== "model_output") continue;

        for (const item of step.content || []) {
            if (item.type === "text" && typeof item.text === "string") {
                texts.push(item.text);
            }
        }
    }

    return texts.join("\n");
}

function parsePayload(text) {
    const cleaned = text.trim()
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/, "");

    try {
        return JSON.parse(cleaned);
    } catch {
        const start = cleaned.indexOf("{");
        const end = cleaned.lastIndexOf("}");

        if (start === -1 || end <= start) {
            throw new Error("Gemini returned invalid JSON.");
        }

        return JSON.parse(cleaned.slice(start, end + 1));
    }
}

function parseJobs(text) {
    const parsed = parsePayload(text);

    if (Array.isArray(parsed)) return parsed;

    if (Array.isArray(parsed.jobs)) {
        return parsed.jobs;
    }

    return [];
}

function buildSearchQuery(filters) {
    const sector = filters.sector === "government"
        ? "government recruitment jobs vacancy notification"
        : filters.sector === "private"
            ? "private company jobs hiring vacancies careers"
            : "government recruitment and private company job vacancies";

    const location = filters.district === "Gujarat - All Districts"
        ? "Gujarat India"
        : `${filters.district} Gujarat India`;

    const qualification = filters.qualification === "All"
        ? ""
        : `${filters.qualification} qualification`;

    return [
        "Latest currently open job vacancies and active recruitment notifications",
        sector,
        location,
        qualification,
        filters.keyword,
        "current application open last date apply online official notification",
        "2026 2027"
    ].filter(Boolean).join(" ");
}


async function searchExaQuery(query, env) {
    const response = await fetch("https://api.exa.ai/search", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "x-api-key": env.EXA_API_KEY
        },
        body: JSON.stringify({
            query,
            type: "auto",
            numResults: MAX_RESULTS,
            contents: {
                highlights: {
                    maxCharacters: 1500
                }
            }
        })
    });

    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(
            `Exa API error (${response.status}): ${errorText.slice(0, 300)}`
        );
    }

    const data = await response.json();

    return (data.results || [])
        .filter(result =>
            typeof result.url === "string" &&
            result.url.startsWith("https://")
        )
        .map(result => ({
            title: cleanText(result.title || "Untitled source", 200),
            url: result.url,
            published_date: cleanText(result.publishedDate || "", 50),
            highlights: Array.isArray(result.highlights)
                ? result.highlights
                    .map(item => cleanText(String(item), 1500))
                    .slice(0, 3)
                : []
        }));
}

async function searchExa(filters, env) {
    const regionalSearches = [
        "Ahmedabad Gandhinagar Mehsana Patan Banaskantha Sabarkantha Aravalli",
        "Surat Bharuch Navsari Valsad Tapi Dang",
        "Vadodara Anand Kheda Panchmahal Dahod Chhota Udepur",
        "Rajkot Bhavnagar Jamnagar Junagadh Amreli Morbi Porbandar Devbhumi Dwarka Gir Somnath Botad",
        "Kutch Kachchh Surendranagar Mahisagar"
    ];

    const queries = filters.district === "Gujarat - All Districts"
        ? regionalSearches.map(region =>
            buildSearchQuery({
                ...filters,
                district: region
            })
        )
        : [buildSearchQuery(filters)];

    const results = await Promise.allSettled(
        queries.map(query => searchExaQuery(query, env))
    );

    const allSources = [];
    const seenUrls = new Set();

    for (const result of results) {
        if (result.status !== "fulfilled") {
            console.error("Regional Exa search failed:", result.reason);
            continue;
        }

        for (const source of result.value) {
            if (seenUrls.has(source.url)) {
                continue;
            }

            seenUrls.add(source.url);
            allSources.push(source);
        }
    }

    return allSources.slice(0, 40);
}

function buildPrompt(filters, sources) {
    const sectorText = filters.sector === "government"
        ? "Only government jobs and recruitment."
        : filters.sector === "private"
            ? "Only private company jobs."
            : "Both government and private jobs.";

    const today = getIndiaDate();

    return `
You are a strict job recruitment verification assistant for Gujarat, India.

Current date in India: ${today}

Use ONLY the supplied Exa search results. Do not claim that you performed another search.

SEARCH FILTERS:
Location: ${filters.district}
Qualification: ${filters.qualification}
Sector: ${sectorText}
Keyword: ${filters.keyword || "All suitable job categories"}

SEARCH RESULTS:
${JSON.stringify(sources).slice(0, 22000)}

STRICT RECRUITMENT VALIDATION RULES:

1. Only include genuine job vacancy notifications where candidates can still apply or attend the recruitment process.
2. EXCLUDE expired recruitment. Compare the application last date with today's date: ${today}.
3. If the last date is before ${today}, do not include that job.
4. If a walk-in interview date has already passed, do not include that job.
5. EXCLUDE selection lists, merit lists, waiting lists, exam results, answer keys, call letters, document verification notices, joining notices and appointment orders. These are not new vacancies.
6. EXCLUDE recruitment articles that only report old vacancies or completed recruitment.
7. A page being available online does not mean its recruitment is active.
8. A notification publication date is NOT the application last date.
9. Never use the publication date as the last date.
10. If the last date is missing or cannot be verified, status MUST be "Verify Required". Never call it "Application open".
11. If a notification says applications will open in the future, status MUST be "Upcoming", not "Application open".
12. Use "Application open" only when the source clearly supports that applications are currently being accepted and the last date is on or after ${today}.
13. For walk-in interviews, include only if the interview date is on or after ${today}.
14. Do not invent vacancies, employers, salary, dates, qualifications, age limits or URLs.
15. Prefer official government portals, original recruitment PDFs and official company career pages.
16. Job portals and news articles are secondary sources, not official application pages.
17. apply_url must be an official application URL explicitly present in the supplied results. Otherwise return an empty string.
18. source_urls must contain only supplied URLs supporting that particular job.
19. Do not attach unrelated sources to a job.
20. Avoid duplicate jobs.
21. Return no more than 30 relevant jobs. Include as many distinct verified vacancies as the supplied sources support.
22. For a specific district, prioritize jobs in that district. Clearly identify statewide vacancies.
23. Match the requested qualification and ITI trade carefully. Do not treat every ITI trade as equivalent.
24. Write descriptions and summary in Gujarati.
25. If information is missing, write "જાહેરાતમાં ઉલ્લેખ નથી".
26. Never claim a job is active without evidence.
27. Do not include jobs whose application or interview period is already over.

STATUS VALUES:
- "Application open": verified current application period.
- "Upcoming": official notification confirms a future application period.
- "Verify Required": last date or current application status could not be verified.

Return ONLY valid JSON. No markdown.

Required format:
{
  "jobs": [
    {
      "title": "Job title",
      "organization": "Organization name",
      "sector": "government or private",
      "location": "City or district",
      "qualification": "Required qualification",
      "vacancies": "Number of posts or Not specified",
      "salary": "Salary or Not specified",
      "publish_date": "Exact date or Not specified",
      "last_date": "Exact date or Not specified",
      "age_limit": "Age limit or Not specified",
      "status": "Application open / Upcoming / Verify Required",
      "description": "Gujarati description",
      "apply_url": "Official URL or empty string",
      "source_urls": ["Verified source URL"]
    }
  ],
  "message": "Short Gujarati summary"
}

If no relevant jobs can be verified, return:
{
  "jobs": [],
  "message": "હાલમાં આ પસંદગી મુજબ ચકાસેલી ચાલુ ભરતી મળી નથી."
}
`;
}

function isResultOrCompletedNotice(job) {
    const text = [
        job.title,
        job.organization,
        job.status,
        job.description
    ].join(" ").toLowerCase();

    const blockedPatterns = [
        /\bselection\s+list\b/i,
        /\bmerit\s+list\b/i,
        /\bwaiting\s+list\b/i,
        /\bexam\s+result\b/i,
        /\bresult\s+declared\b/i,
        /\banswer\s+key\b/i,
        /\bcall\s+letter\b/i,
        /\bdocument\s+verification\b/i,
        /\bappointment\s+order\b/i,
        /\bjoining\s+letter\b/i,
        /\bshortlisted\s+candidates\b/i,
        /\bprovisional\s+list\b/i,
        /પસંદગી યાદી/,
        /મેરીટ યાદી/,
        /પરિણામ જાહેર/,
        /કોલ લેટર/,
        /દસ્તાવેજ ચકાસણી/
    ];

    return blockedPatterns.some(pattern => pattern.test(text));
}

function validateJobDates(job, today) {
    let lastDate = parseDate(job.last_date);

    if (!lastDate) {
        lastDate = extractWalkInDate(job);
    }

    if (lastDate && lastDate < today) {
        return {
            valid: false,
            reason: "Expired"
        };
    }

    if (lastDate && lastDate >= today) {
        return {
            valid: true,
            lastDate,
            status: "Application open"
        };
    }

    return {
        valid: true,
        lastDate: null,
        status: "Verify Required"
    };
}

function normalizeJob(job, allowedUrls, today) {
    if (!job || typeof job !== "object") return null;

    if (isResultOrCompletedNotice(job)) {
        return null;
    }

    const dateValidation = validateJobDates(job, today);

    if (!dateValidation.valid) {
        return null;
    }

    const sourceUrls = Array.isArray(job.source_urls)
        ? job.source_urls.filter(url =>
            typeof url === "string" && allowedUrls.has(url)
        ).slice(0, 5)
        : [];

    const applyUrl = typeof job.apply_url === "string" &&
        allowedUrls.has(job.apply_url)
        ? job.apply_url
        : "";

    const requestedStatus = cleanText(job.status, 120).toLowerCase();

    let status = dateValidation.status;

    if (
        !dateValidation.lastDate &&
        requestedStatus.includes("upcoming")
    ) {
        status = "Upcoming";
    }

    return {
        title: cleanText(job.title, 180),
        organization: cleanText(job.organization, 160),

        sector: ["government", "private"].includes(
            String(job.sector).toLowerCase()
        )
            ? String(job.sector).toLowerCase()
            : "unknown",

        location: cleanText(job.location, 180),
        qualification: cleanText(job.qualification, 250),
        vacancies: cleanText(String(job.vacancies ?? ""), 100),
        salary: cleanText(job.salary, 120),
        publish_date: cleanText(job.publish_date, 80),
        last_date: dateValidation.lastDate
            ? dateValidation.lastDate
            : "ચકાસવાની બાકી",
        age_limit: cleanText(job.age_limit, 120),
        status,
        description: cleanText(job.description, 500),
        apply_url: applyUrl,
        source_urls: sourceUrls
    };
}

export default {
    async fetch(request, env) {
        const origin = request.headers.get("Origin") || "";
        const headers = corsHeaders(origin, env);
        const url = new URL(request.url);

        if (request.method === "OPTIONS") {
            return new Response(null, {
                status: 204,
                headers
            });
        }

        if (url.pathname === "/api/health" && request.method === "GET") {
            return jsonResponse({
                status: "ok",
                service: "Gujarat Yojana Job Search API"
            }, 200, headers);
        }

        if (
            url.pathname !== "/api/jobs/search" ||
            request.method !== "POST"
        ) {
            return jsonResponse({
                error: "Endpoint not found."
            }, 404, headers);
        }

        if (headers["Access-Control-Allow-Origin"] === "null") {
            return jsonResponse({
                error: "Origin not allowed."
            }, 403, headers);
        }

        if (!env.EXA_API_KEY || !env.GEMINI_API_KEY) {
            return jsonResponse({
                error: "Required API keys are not configured."
            }, 500, headers);
        }

        const contentLength = Number(
            request.headers.get("Content-Length") || 0
        );

        if (contentLength > MAX_BODY_SIZE) {
            return jsonResponse({
                error: "Request too large."
            }, 413, headers);
        }

        let body;

        try {
            body = await request.json();
        } catch {
            return jsonResponse({
                error: "Invalid JSON request."
            }, 400, headers);
        }

        const filters = {
            district: cleanText(body.district, 80),
            qualification: cleanText(body.qualification, 80),
            sector: cleanText(body.sector, 20),
            keyword: cleanText(body.keyword, 100)
        };

        if (
            !filters.district ||
            !filters.qualification ||
            !["government", "private", "both"].includes(filters.sector)
        ) {
            return jsonResponse({
                error: "Please provide valid search filters."
            }, 400, headers);
        }

        try {
            const sources = await searchExa(filters, env);

            if (!sources.length) {
                return jsonResponse({
                    jobs: [],
                    sources: [],
                    message: "હાલમાં આ પસંદગી મુજબ શોધ પરિણામો મળ્યા નથી.",
                    generated_at: new Date().toISOString()
                }, 200, headers);
            }

            const geminiResponse = await fetch(
                "https://generativelanguage.googleapis.com/v1beta/interactions",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "x-goog-api-key": env.GEMINI_API_KEY
                    },
                    body: JSON.stringify({
                        model: env.GEMINI_MODEL || "gemini-3.5-flash-lite",
                        input: buildPrompt(filters, sources),
                        store: false
                    })
                }
            );

            if (!geminiResponse.ok) {
                const errorText = await geminiResponse.text();

                return jsonResponse({
                    error: "Gemini API request failed.",
                    status: geminiResponse.status,
                    details: errorText.slice(0, 500)
                }, 502, headers);
            }

            const interaction = await geminiResponse.json();
            const output = extractOutput(interaction);

            if (!output) {
                return jsonResponse({
                    error: "Gemini did not return job information."
                }, 502, headers);
            }

            const parsed = parsePayload(output);
            const rawJobs = Array.isArray(parsed)
                ? parsed
                : Array.isArray(parsed.jobs)
                    ? parsed.jobs
                    : [];

            const allowedUrls = new Set(
                sources.map(source => source.url)
            );

            const today = getIndiaDate();

            const jobs = rawJobs
                .slice(0, 30)
                .map(job => normalizeJob(job, allowedUrls, today))
                .filter(Boolean);

            let message = cleanText(
                parsed.message || "",
                250
            );

            if (!jobs.length) {
                message = "હાલમાં આ પસંદગી મુજબ ચકાસેલી ચાલુ ભરતી મળી નથી. જૂની અથવા પૂર્ણ થયેલી ભરતી દૂર કરવામાં આવી છે.";
            } else if (!message) {
                message = "શોધ પૂર્ણ થઈ. અરજી કરતાં પહેલાં સત્તાવાર જાહેરાત ચકાસો.";
            }

            return jsonResponse({
                jobs,
                sources,
                message,
                generated_at: new Date().toISOString(),
                validation_date: today
            }, 200, headers);

        } catch (error) {
            return jsonResponse({
                error: "Unable to complete job search.",
                details: String(
                    error.message || "Unknown error"
                ).slice(0, 500)
            }, 502, headers);
        }
    }
};
