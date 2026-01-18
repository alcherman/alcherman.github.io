// Fetch and display recent papers from INSPIRE-HEP
(function() {
    const INSPIRE_API = 'https://inspirehep.net/api/literature';
    const AUTHOR_BAI = 'Aleksey.Cherman.1';  // INSPIRE BAI (author identifier)
    const AUTHOR_RECID = '1040290';           // For linking to author page
    const NUM_PAPERS = 3;
    const CACHE_KEY = 'inspire_papers_cache_v2';
    const CACHE_DURATION_MS = 24 * 60 * 60 * 1000;  // 24 hours

    // Optional manual comments for papers, keyed by arXiv ID (e.g., "2506.12345")
    // or INSPIRE record ID (e.g., "2940901")
    const PAPER_COMMENTS = {
        // Examples:
        // "2506.12345": "This paper introduces a new approach to...",
        // "2940901": "Joint work with my graduate students.",
        "2507.00220": "We did two fun things in this paper.  First, we took apart and then reassembled the Witten effect in Maxwell theory.  Normally people view the Witten effect as a statement that magnetic monopoles pick up an electric charge due to a theta term, but we showed that this is a secondary consequence of a more fundamental phenomenon that we called the `topological Witten effect'.  This more fundamental effect has to do with magnetic strings picking up certain Aharov-Bohm phases due to to theta.  Second, we leveraged these observations to uncover a vast generalization of the idea of theta terms themselves, defining `symmetry theta angles'.  These new theta angles are generally associated with higher-form symmetries, lead to interesting and sometimes quite exotic Aharonov-Bohm phenomena, and seem likely to have many interesting applications.",

        "2410.23355": "We stumbled across a simple but very strange new theta term that can be defined in many systems with spontaneously broken U(1) global symmetries.  This `Cheshire theta term' gives Aharonov-Bohm phases to particles moving around vortices, and as we later realized, it is an example of a more general concept we called a `symmetry theta angle'.  This strange new theta angle was overlooked in the literature, and can appear in any axion model in particle physics, at least when it is viewed from the bottom-up, as an effective field theory.  It might even be measurable in future gravity wave detectors!",

        "2409.00502":  "A lattice conference proceedings article summarizing a forthcoming paper about lattice Monte Carlo simulations of modified Villain scalars in 2d.  One of the ideas is to explore Euclidean models with persistent order thanks to the preservations of some anomalies at finite lattice spacing, and test some analytic formulas for the properties of some modified Berezinskii-Kosterlitz-Thouless transitions.  The other idea is to develop a nice Python code base for modified Villain that can then be generalized and used to do many other calculations."
    };

    // Check if cached data is still valid
    function getCachedPapers() {
        try {
            const cached = localStorage.getItem(CACHE_KEY);
            if (!cached) return null;

            const { timestamp, papers } = JSON.parse(cached);
            const age = Date.now() - timestamp;

            if (age < CACHE_DURATION_MS) {
                return papers;
            }
        } catch (e) {
            // Cache read failed, will fetch fresh
        }
        return null;
    }

    // Save papers to cache
    function cachePapers(papers) {
        try {
            localStorage.setItem(CACHE_KEY, JSON.stringify({
                timestamp: Date.now(),
                papers: papers
            }));
        } catch (e) {
            // Cache write failed, not critical
        }
    }

    async function fetchRecentPapers() {
        const papersContainer = document.getElementById('papers-list');

        // Try to use cached data first
        const cachedPapers = getCachedPapers();
        if (cachedPapers) {
            const papersHTML = cachedPapers.map(paper => renderPaper(paper.metadata)).join('');
            papersContainer.innerHTML = papersHTML;
            return;
        }

        // Fetch fresh data from INSPIRE
        try {
            const url = `${INSPIRE_API}?sort=mostrecent&size=${NUM_PAPERS}&q=a+${AUTHOR_BAI}`;
            const response = await fetch(url);

            if (!response.ok) {
                throw new Error('Failed to fetch papers');
            }

            const data = await response.json();
            const papers = data.hits.hits;

            if (papers.length === 0) {
                papersContainer.innerHTML = '<p>No papers found.</p>';
                return;
            }

            // Cache the results
            cachePapers(papers);

            const papersHTML = papers.map(paper => renderPaper(paper.metadata)).join('');
            papersContainer.innerHTML = papersHTML;

        } catch (error) {
            console.error('Error fetching papers:', error);
            papersContainer.innerHTML = `
                <p class="error">Unable to load papers. Please visit
                <a href="https://inspirehep.net/authors/${AUTHOR_RECID}" target="_blank" rel="noopener">INSPIRE-HEP</a>
                directly.</p>
            `;
        }
    }

    function renderPaper(paper) {
        const rawTitle = paper.titles?.[0]?.title || 'Untitled';
        const title = cleanMathML(rawTitle);  // Strip MathML, keep Unicode symbols
        const authors = formatAuthors(paper.authors || []);
        const info = formatPaperInfo(paper);
        const url = `https://inspirehep.net/literature/${paper.control_number}`;

        // Look up comment by arXiv ID or INSPIRE record ID
        const arxivId = paper.arxiv_eprints?.[0]?.value;
        const recordId = String(paper.control_number);
        const comment = PAPER_COMMENTS[arxivId] || PAPER_COMMENTS[recordId] || '';
        const commentHTML = comment
            ? `<div class="paper-comment">${escapeHTML(comment)}</div>`
            : '';

        return `
            <div class="paper">
                <div class="paper-title">
                    <a href="${url}" target="_blank" rel="noopener">${escapeHTML(title)}</a>
                </div>
                <div class="paper-authors">${escapeHTML(authors)}</div>
                <div class="paper-info">${info}</div>
                ${commentHTML}
            </div>
        `;
    }

    function formatAuthors(authors) {
        if (authors.length === 0) return '';

        const maxAuthors = 4;
        const names = authors.slice(0, maxAuthors).map(a => a.full_name);

        if (authors.length > maxAuthors) {
            names.push(`et al. (${authors.length} authors)`);
        }

        return names.join(', ');
    }

    function formatPaperInfo(paper) {
        const parts = [];

        // Publication info (with DOI link if available)
        if (paper.publication_info?.[0]) {
            const pub = paper.publication_info[0];
            if (pub.journal_title) {
                let journalText = pub.journal_title;
                if (pub.journal_volume) journalText += ` ${pub.journal_volume}`;
                if (pub.page_start) journalText += `, ${pub.page_start}`;

                // Check for DOI
                const doi = paper.dois?.[0]?.value;
                if (doi) {
                    parts.push(`<a href="https://doi.org/${doi}" target="_blank" rel="noopener">${escapeHTML(journalText)}</a>`);
                } else {
                    parts.push(escapeHTML(journalText));
                }
            }
        }

        // arXiv info (linked)
        if (paper.arxiv_eprints?.[0]) {
            const arxiv = paper.arxiv_eprints[0];
            parts.push(`<a href="https://arxiv.org/abs/${arxiv.value}" target="_blank" rel="noopener">arXiv:${arxiv.value}</a>`);
        }

        // Year
        const year = paper.earliest_date?.slice(0, 4) ||
                     paper.preprint_date?.slice(0, 4) ||
                     paper.publication_info?.[0]?.year;
        if (year) {
            parts.push(`(${year})`);
        }

        return parts.join(' | ');
    }

    function escapeHTML(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    // Strip MathML tags but keep the text content (Unicode symbols)
    function cleanMathML(str) {
        // Parse the string as HTML to extract text from MathML
        const parser = new DOMParser();
        const doc = parser.parseFromString(str, 'text/html');
        return doc.body.textContent || str;
    }

    // Fetch papers when DOM is ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', fetchRecentPapers);
    } else {
        fetchRecentPapers();
    }
})();
