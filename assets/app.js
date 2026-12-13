(function () {
  const state = {
    posts: [],
    activeDomain: "全部",
    query: "",
  };

  const els = {
    homeView: document.getElementById("home-view"),
    articleView: document.getElementById("article-view"),
    featured: document.getElementById("featured-container"),
    filters: document.getElementById("domain-filters"),
    search: document.getElementById("search-input"),
    postList: document.getElementById("post-list"),
    articleTitle: document.getElementById("article-title"),
    articleSummary: document.getElementById("article-summary"),
    articleBadges: document.getElementById("article-badges"),
    articleInfo: document.getElementById("article-info"),
    articleMetaTop: document.getElementById("article-meta-top"),
    articleBody: document.getElementById("article-body"),
    articleToc: document.getElementById("article-toc"),
    articlePager: document.getElementById("article-pager"),
    progress: document.getElementById("reading-progress"),
    themeToggle: document.getElementById("theme-toggle"),
  };

  function initTheme() {
    const saved = localStorage.getItem("zpd-theme");
    const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    const theme = saved || (prefersDark ? "dark" : "light");
    document.documentElement.setAttribute("data-theme", theme);
    els.themeToggle.addEventListener("click", () => {
      const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      localStorage.setItem("zpd-theme", next);
    });
  }

  function stripFrontmatter(md) {
    if (md.startsWith("---")) {
      const end = md.indexOf("\n---", 3);
      if (end !== -1) {
        return md.slice(end + 4).trimStart();
      }
    }
    return md;
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderHome() {
    els.homeView.classList.remove("hidden");
    els.articleView.classList.add("hidden");
    els.progress.style.width = "0%";
    document.title = "Zone of Proximal Development · 机器人学家创业者的每日最近发展区";

    if (!state.posts.length) {
      els.featured.innerHTML = "";
      els.postList.innerHTML = '<div class="empty-state">暂无文章，等待每日自动生成。</div>';
      return;
    }

    const latest = state.posts[0];
    els.featured.innerHTML = `
      <a class="featured-card" href="?post=${encodeURIComponent(latest.slug)}">
        <span class="featured-label">最新一篇 · ${escapeHtml(latest.date)}</span>
        <h2>${escapeHtml(latest.title)}</h2>
        <p>${escapeHtml(latest.summary)}</p>
        <div class="badges">
          <span class="badge badge-accent">${escapeHtml(latest.domain)}</span>
          <span class="badge badge-level">${escapeHtml(latest.level || "L3")}</span>
          ${(latest.tags || []).slice(0, 4).map(t => `<span class="badge">${escapeHtml(t)}</span>`).join("")}
        </div>
      </a>
    `;

    const domains = ["全部", ...Array.from(new Set(state.posts.map(p => p.domain).filter(Boolean)))];
    els.filters.innerHTML = domains
      .map(d => `<button type="button" class="pill ${d === state.activeDomain ? "active" : ""}" data-domain="${escapeHtml(d)}">${escapeHtml(d)}</button>`)
      .join("");

    els.filters.querySelectorAll(".pill").forEach(btn => {
      btn.addEventListener("click", () => {
        state.activeDomain = btn.getAttribute("data-domain");
        renderPostGrid();
        els.filters.querySelectorAll(".pill").forEach(b => b.classList.toggle("active", b === btn));
      });
    });

    renderPostGrid();
  }

  function renderPostGrid() {
    const q = state.query.trim().toLowerCase();
    const filtered = state.posts.filter(p => {
      const domainOk = state.activeDomain === "全部" || p.domain === state.activeDomain;
      if (!domainOk) return false;
      if (!q) return true;
      const hay = [p.title, p.summary, p.domain, ...(p.tags || [])].join(" ").toLowerCase();
      return hay.includes(q);
    });

    if (!filtered.length) {
      els.postList.innerHTML = '<div class="empty-state">没有找到匹配的文章。</div>';
      return;
    }

    els.postList.innerHTML = filtered
      .map(p => `
        <a class="post-card" href="?post=${encodeURIComponent(p.slug)}">
          <div>
            <div class="post-card-date">${escapeHtml(p.date)} · ${escapeHtml(p.level || "L3")}</div>
            <h3>${escapeHtml(p.title)}</h3>
            <p>${escapeHtml(p.summary)}</p>
          </div>
          <div class="badges">
            <span class="badge badge-accent">${escapeHtml(p.domain)}</span>
            ${(p.tags || []).slice(0, 2).map(t => `<span class="badge">${escapeHtml(t)}</span>`).join("")}
          </div>
        </a>
      `)
      .join("");
  }

  async function renderArticle(slug) {
    const idx = state.posts.findIndex(p => p.slug === slug);
    if (idx === -1) {
      renderHome();
      return;
    }
    const post = state.posts[idx];
    els.homeView.classList.add("hidden");
    els.articleView.classList.remove("hidden");
    document.title = `${post.title} · ZPD Daily`;

    els.articleTitle.textContent = post.title;
    els.articleSummary.textContent = post.summary || "";
    els.articleMetaTop.textContent = `${post.date} · ${post.level || "L3"}`;
    els.articleBadges.innerHTML = `
      <span class="badge badge-accent">${escapeHtml(post.domain)}</span>
      <span class="badge badge-level">${escapeHtml(post.level || "L3")}</span>
      ${(post.tags || []).map(t => `<span class="badge">${escapeHtml(t)}</span>`).join("")}
    `;
    els.articleInfo.textContent = `发布日期：${post.date} · 核心模块：${post.domain || "机器人核心工程"}`;
    els.articleBody.innerHTML = '<p style="color:var(--text-muted)">正在加载文章...</p>';

    try {
      const res = await fetch(`posts/${encodeURIComponent(post.file)}?v=${Date.now()}`);
      if (!res.ok) throw new Error("Failed to load markdown");
      const raw = await res.text();
      let bodyMd = stripFrontmatter(raw);
      // Remove duplicate top H1 if it matches title
      bodyMd = bodyMd.replace(/^#\s+.+\n+/, "");

      // Protect math blocks from marked before rendering
      const mathPlaceholders = [];
      bodyMd = bodyMd.replace(/\$\$[\s\S]+?\$\$/g, m => {
        mathPlaceholders.push(m);
        return `@@MATH_BLOCK_${mathPlaceholders.length - 1}@@`;
      });
      bodyMd = bodyMd.replace(/(?<!\$)\$(?!\$)([^\n$]+?)(?<!\$)\$(?!\$)/g, m => {
        mathPlaceholders.push(m);
        return `@@MATH_INLINE_${mathPlaceholders.length - 1}@@`;
      });

      let html = marked.parse(bodyMd, { gfm: true, breaks: false });
      html = html.replace(/@@MATH_(?:BLOCK|INLINE)_(\d+)@@/g, (_, i) => mathPlaceholders[Number(i)]);
      els.articleBody.innerHTML = html;

      els.articleBody.querySelectorAll("table").forEach(table => {
        const wrapper = document.createElement("div");
        wrapper.className = "table-wrap";
        table.parentNode.insertBefore(wrapper, table);
        wrapper.appendChild(table);
      });

      if (window.renderMathInElement) {
        window.renderMathInElement(els.articleBody, {
          delimiters: [
            { left: "$$", right: "$$", display: true },
            { left: "$", right: "$", display: false },
            { left: "\\[", right: "\\]", display: true },
            { left: "\\(", right: "\\)", display: false },
          ],
          throwOnError: false,
        });
      }

      buildToc();
      buildPager(idx);
      window.scrollTo({ top: 0, behavior: "instant" });
    } catch (err) {
      els.articleBody.innerHTML = `<p>文章加载失败：${escapeHtml(err.message)}</p>`;
    }
  }

  function buildToc() {
    const headings = els.articleBody.querySelectorAll("h2, h3");
    if (!headings.length) {
      els.articleToc.innerHTML = "";
      return;
    }
    const items = [];
    headings.forEach((h, i) => {
      const id = `sec-${i}`;
      h.id = id;
      const cls = h.tagName === "H3" ? "toc-h3" : "toc-h2";
      items.push(`<a class="${cls}" href="#${id}">${escapeHtml(h.textContent)}</a>`);
    });
    els.articleToc.innerHTML = `<h4>文章目录</h4>${items.join("")}`;
  }

  function buildPager(idx) {
    const newer = idx > 0 ? state.posts[idx - 1] : null;
    const older = idx < state.posts.length - 1 ? state.posts[idx + 1] : null;
    els.articlePager.innerHTML = `
      ${older ? `<a class="pager-link" href="?post=${encodeURIComponent(older.slug)}"><small>← 上一篇</small><strong>${escapeHtml(older.title)}</strong></a>` : "<div></div>"}
      ${newer ? `<a class="pager-link pager-next" href="?post=${encodeURIComponent(newer.slug)}"><small>下一篇 →</small><strong>${escapeHtml(newer.title)}</strong></a>` : "<div></div>"}
    `;
  }

  function handleScroll() {
    if (els.articleView.classList.contains("hidden")) return;
    const docHeight = document.documentElement.scrollHeight - window.innerHeight;
    const pct = docHeight > 0 ? Math.min(100, Math.max(0, (window.scrollY / docHeight) * 100)) : 0;
    els.progress.style.width = `${pct}%`;
  }

  async function init() {
    initTheme();
    window.addEventListener("scroll", handleScroll, { passive: true });
    els.search.addEventListener("input", e => {
      state.query = e.target.value;
      renderPostGrid();
    });

    try {
      const res = await fetch(`posts/index.json?v=${Date.now()}`);
      state.posts = await res.json();
    } catch (e) {
      state.posts = [];
    }

    const params = new URLSearchParams(window.location.search);
    const slug = params.get("post");
    if (slug) {
      await renderArticle(slug);
    } else {
      renderHome();
    }
  }

  init();
})();
