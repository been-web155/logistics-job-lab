(() => {
  "use strict";

  const CATEGORY_ORDER = ["A", "B", "C", "D"];
  const CATEGORY_LABELS = {
    A: "산업특성",
    B: "제품·기술 트렌드",
    C: "최근 이슈",
    D: "신제품 전략",
  };

  const SECTORS = [
    "전체",
    "유통·풀필먼트",
    "편의점·콜드체인",
    "택배·3PL",
    "제조SCM",
  ];

  const BASE_SOURCES = [
    { key: "all", label: "전체" },
    { key: "news", label: "뉴스" },
    { key: "kiet", label: "KIET" },
    { key: "naver_research", label: "증권사" },
  ];

  // 기존 북마크 데이터 호환 유지
  const STORAGE_KEYS = {
    read: "logistics_lab_read_ids",
    starred: "logistics_lab_starred_ids",
  };

  const state = {
    data: null,
    stage: 1, // 1: 인트로 | 2: 대기 | 3: 콘텐츠
    menuOpen: false,
    view: "detail", // "detail" | "search" (3단계 내 뷰)
    activeCategory: "A",
    sectorFilter: "전체",
    sourceFilter: "all",
    starredOnly: false,
    searchQuery: "",
    readIds: new Set(),
    starredIds: new Set(),
  };

  // DOM references
  const els = {
    stageIntro: document.getElementById("stageIntro"),
    stageStandby: document.getElementById("stageStandby"),
    stageContent: document.getElementById("stageContent"),
    standbyMenuBtn: document.getElementById("standbyMenuBtn"),
    contentMenuBtn: document.getElementById("contentMenuBtn"),
    brandIntroBtn: document.getElementById("brandIntroBtn"),
    menuBackdrop: document.getElementById("menuBackdrop"),
    sideMenuPanel: document.getElementById("sideMenuPanel"),
    menuBrandBtn: document.getElementById("menuBrandBtn"),
    menuCloseBtn: document.getElementById("menuCloseBtn"),
    sideMenuNav: document.getElementById("sideMenuNav"),
    menuStandbyBtn: document.getElementById("menuStandbyBtn"),
    menuIntroBtn: document.getElementById("menuIntroBtn"),
    searchInput: document.getElementById("searchInput"),
    searchClearBtn: document.getElementById("searchClearBtn"),
    statusNotice: document.getElementById("statusNotice"),
    searchView: document.getElementById("searchView"),
    searchBackBtn: document.getElementById("searchBackBtn"),
    searchResultHeader: document.getElementById("searchResultHeader"),
    searchResultList: document.getElementById("searchResultList"),
    detailView: document.getElementById("detailView"),
    activeSectionCode: document.getElementById("activeSectionCode"),
    activeSectionTitle: document.getElementById("activeSectionTitle"),
    miniTabs: document.getElementById("miniTabs"),
    sectorChips: document.getElementById("sectorChips"),
    sourceChips: document.getElementById("sourceChips"),
    starredOnlyBtn: document.getElementById("starredOnlyBtn"),
    resultCountText: document.getElementById("resultCountText"),
    categoryUpdatedText: document.getElementById("categoryUpdatedText"),
    articleList: document.getElementById("articleList"),
    footerCheckedAt: document.getElementById("footerCheckedAt"),
  };

  // ==================== Storage Helpers ====================
  function loadSet(key) {
    try {
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(parsed) ? parsed : []);
    } catch {
      return new Set();
    }
  }

  function saveSet(key, setObj) {
    try {
      localStorage.setItem(key, JSON.stringify(Array.from(setObj)));
    } catch {
      // ignore quota/private mode errors
    }
  }

  // ==================== Formatting & Security ====================
  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeUrl(url) {
    if (!url || !String(url).trim()) return "";
    try {
      const parsed = new URL(url, window.location.href);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.href;
      }
      return "";
    } catch {
      return "";
    }
  }

  function isListPageUrl(url) {
    if (!url) return false;
    return /(\/trends\/indst[a-z]*|industry_list\.naver|\/research\/industry\/?(?:\?.*)?$)/i.test(
      url
    );
  }

  function formatMonthDay(dateStr) {
    if (!dateStr) return "-";
    const m = String(dateStr).match(/(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[2]}.${m[3]}`;
    return String(dateStr).slice(0, 10);
  }

  function formatCheckedAt(isoStr) {
    if (!isoStr) return "";
    const m = String(isoStr).match(/(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
    if (m) return `최근 점검 ${m[1]}.${m[2]}.${m[3]} ${m[4]}:${m[5]} KST`;
    return `최근 점검 ${isoStr}`;
  }

  function isWithinDays(dateStr, days = 7) {
    if (!dateStr) return false;
    const parsed = new Date(`${String(dateStr).slice(0, 10)}T00:00:00+09:00`);
    if (Number.isNaN(parsed.getTime())) return false;
    const diffMs = Date.now() - parsed.getTime();
    return diffMs >= -86400000 && diffMs <= days * 86400000;
  }

  function matchesQuery(item, query) {
    if (!query) return true;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    const haystack = [
      item.title,
      item.summary,
      item.job_impact,
      item.source_name,
      item.sector,
      ...(item.tags || []),
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  }

  function sourceTypeLabel(sourceType) {
    switch (sourceType) {
      case "news":
        return "뉴스";
      case "kiet":
        return "KIET";
      case "naver_research":
        return "증권사";
      case "thesis":
        return "논문";
      default:
        return sourceType || "자료";
    }
  }

  // ==================== 3-Stage & Side Menu Control ====================
  function setStage(stageNum) {
    state.stage = stageNum;
    document.body.setAttribute("data-stage", String(stageNum));
    els.stageIntro.hidden = stageNum !== 1;
    els.stageStandby.hidden = stageNum !== 2;
    els.stageContent.hidden = stageNum !== 3;

    if (stageNum !== 3) {
      setMenuOpen(false);
    }
    if (stageNum === 3) {
      syncContentViews();
    }
  }

  function setMenuOpen(open) {
    state.menuOpen = Boolean(open);
    els.menuBackdrop.hidden = !state.menuOpen;
    els.sideMenuPanel.hidden = !state.menuOpen;
    els.standbyMenuBtn.setAttribute("aria-expanded", String(state.menuOpen));
    els.contentMenuBtn.setAttribute("aria-expanded", String(state.menuOpen));

    if (state.menuOpen) {
      renderSideMenu();
    }
  }

  // ==================== Rendering ====================
  function renderSideMenu() {
    const categories = state.data?.categories || {};
    els.sideMenuNav.innerHTML = CATEGORY_ORDER.map((code) => {
      const cat = categories[code] || {
        code,
        name: CATEGORY_LABELS[code],
        count: 0,
        last_updated_at: null,
      };
      const isActive = state.stage === 3 && state.activeCategory === code;
      const countText = `${Number(cat.count || 0)}건`;
      const updatedText = cat.last_updated_at
        ? ` · ${formatMonthDay(cat.last_updated_at)}`
        : "";

      return `
        <button
          type="button"
          class="menu-section-btn ${isActive ? "active" : ""}"
          data-menu-category="${code}"
        >
          <span class="menu-section-left">
            <span class="menu-section-code">${code}</span>
            <span class="menu-section-info">
              <span class="menu-section-title">${escapeHtml(cat.name || CATEGORY_LABELS[code])}</span>
              <span class="menu-section-meta">${escapeHtml(countText)}${escapeHtml(updatedText)}</span>
            </span>
          </span>
          <span class="menu-section-arrow" aria-hidden="true">→</span>
        </button>
      `;
    }).join("");
  }

  function renderMiniTabs() {
    els.activeSectionCode.textContent = state.activeCategory;
    els.activeSectionTitle.textContent = CATEGORY_LABELS[state.activeCategory] || "";

    els.miniTabs.innerHTML = CATEGORY_ORDER.map((code) => {
      const active = code === state.activeCategory ? "active" : "";
      return `
        <button
          type="button"
          class="mini-tab ${active}"
          role="tab"
          aria-selected="${code === state.activeCategory}"
          data-tab="${code}"
        >
          ${code} ${escapeHtml(CATEGORY_LABELS[code])}
        </button>
      `;
    }).join("");
  }

  function renderFilterChips() {
    els.sectorChips.innerHTML = SECTORS.map((sec) => {
      const active = state.sectorFilter === sec ? "active" : "";
      return `<button type="button" class="chip ${active}" data-sector="${escapeHtml(sec)}">${escapeHtml(sec)}</button>`;
    }).join("");

    const thesisCount = Number(state.data?.source_counts?.thesis || 0);
    const sources =
      thesisCount > 0
        ? [...BASE_SOURCES, { key: "thesis", label: "논문" }]
        : BASE_SOURCES;

    if (state.sourceFilter === "thesis" && thesisCount === 0) {
      state.sourceFilter = "all";
    }

    els.sourceChips.innerHTML = sources
      .map((src) => {
        const active = state.sourceFilter === src.key ? "active" : "";
        return `<button type="button" class="chip ${active}" data-source="${src.key}">${escapeHtml(src.label)}</button>`;
      })
      .join("");

    els.starredOnlyBtn.classList.toggle("active", state.starredOnly);
    els.starredOnlyBtn.setAttribute("aria-pressed", String(state.starredOnly));
  }

  function buildArticleCardHtml(item, showCategoryBadge = false) {
    const isRead = state.readIds.has(item.id);
    const isStarred = state.starredIds.has(item.id);
    const isNew = !item.is_seed && isWithinDays(item.added_at, 7);
    const isSeed = Boolean(item.is_seed);
    const tagsHtml = (item.tags || [])
      .slice(0, 3)
      .map((t) => `<span class="tag-pill">#${escapeHtml(t)}</span>`)
      .join("");
    const href = safeUrl(item.url);
    const isListLink = isListPageUrl(href);

    const titleHtml = href
      ? `<a href="${href}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.title)}</a>`
      : `<span>${escapeHtml(item.title)}</span>`;

    const linkBtnHtml = !href
      ? ""
      : isListLink
        ? `<a class="source-link source-link-list" href="${href}" target="_blank" rel="noopener noreferrer">출처 목록 ↗</a>`
        : `<a class="source-link" href="${href}" target="_blank" rel="noopener noreferrer">원문 보기 ↗</a>`;

    return `
      <article class="article-card ${isRead ? "is-read" : ""}" data-id="${escapeHtml(item.id)}">
        <div class="article-meta-top">
          <div class="article-badges">
            ${showCategoryBadge ? `<span class="cat-mini-badge">${escapeHtml(item.category)} · ${escapeHtml(CATEGORY_LABELS[item.category] || "")}</span>` : ""}
            <span class="sector-badge">${escapeHtml(item.sector || "전체")}</span>
            ${isSeed ? '<span class="seed-badge">샘플 요약</span>' : ""}
            <span class="source-chip">${escapeHtml(sourceTypeLabel(item.source_type))} · ${escapeHtml(item.source_name || "")}</span>
            <span class="dot-sep">·</span>
            <time datetime="${escapeHtml(item.date || "")}">${escapeHtml(item.date || "")}</time>
            ${isNew ? '<span class="new-badge">NEW</span>' : ""}
          </div>
          <div class="article-actions">
            <button type="button" class="action-btn ${isRead ? "active-read" : ""}" data-action="read" data-id="${escapeHtml(item.id)}">
              ${isRead ? "✓ 읽음" : "읽음"}
            </button>
            <button type="button" class="action-btn ${isStarred ? "active-star" : ""}" data-action="star" data-id="${escapeHtml(item.id)}">
              ${isStarred ? "★ 중요" : "☆ 중요"}
            </button>
          </div>
        </div>

        <h3 class="article-title">${titleHtml}</h3>

        <p class="article-summary">${escapeHtml(item.summary)}</p>

        <div class="job-impact-box">
          <span class="job-impact-label">물류관리(운영) 시사점</span>
          <span>${escapeHtml(item.job_impact)}</span>
        </div>

        <div class="article-footer">
          <div class="article-tags">${tagsHtml}</div>
          ${linkBtnHtml}
        </div>
      </article>
    `;
  }

  function renderDetailList() {
    if (!state.data) return;
    const allItems = state.data.items || [];
    const filtered = allItems
      .filter((it) => it.category === state.activeCategory)
      .filter((it) => state.sectorFilter === "전체" || it.sector === state.sectorFilter)
      .filter((it) => state.sourceFilter === "all" || it.source_type === state.sourceFilter)
      .filter((it) => !state.starredOnly || state.starredIds.has(it.id))
      .filter((it) => matchesQuery(it, state.searchQuery))
      .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));

    els.resultCountText.textContent = `총 ${filtered.length}건`;
    const catMeta = state.data.categories?.[state.activeCategory];
    els.categoryUpdatedText.textContent = catMeta?.last_updated_at
      ? `마지막 업데이트 ${formatMonthDay(catMeta.last_updated_at)}`
      : "";

    if (filtered.length === 0) {
      els.articleList.innerHTML = `<div class="empty-state">조건에 맞는 산업분석 자료가 없습니다. 필터나 검색어를 조정해 보세요.</div>`;
      return;
    }

    els.articleList.innerHTML = filtered
      .map((item) => buildArticleCardHtml(item, false))
      .join("");
  }

  function renderSearchView() {
    if (!state.data) return;
    const q = state.searchQuery.trim();
    const matched = (state.data.items || [])
      .filter((it) => matchesQuery(it, q))
      .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));

    els.searchResultHeader.textContent = `"${q}" 통합 검색 결과 · ${matched.length}건`;
    if (matched.length === 0) {
      els.searchResultList.innerHTML = `<div class="empty-state">"${escapeHtml(q)}"에 해당하는 자료가 없습니다.</div>`;
      return;
    }
    els.searchResultList.innerHTML = matched
      .map((item) => buildArticleCardHtml(item, true))
      .join("");
  }

  function syncContentViews() {
    els.detailView.hidden = state.view !== "detail";
    els.searchView.hidden = state.view !== "search";

    if (state.view === "detail") {
      renderMiniTabs();
      renderFilterChips();
      renderDetailList();
    } else if (state.view === "search") {
      renderSearchView();
    }
  }

  // ==================== Navigation & Events ====================
  function openSection(catCode) {
    if (!CATEGORY_ORDER.includes(catCode)) return;
    state.activeCategory = catCode;
    state.sectorFilter = "전체";
    state.sourceFilter = "all";
    state.starredOnly = false;
    state.searchQuery = "";
    els.searchInput.value = "";
    els.searchClearBtn.hidden = true;
    state.view = "detail";
    setMenuOpen(false);
    setStage(3);
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function handleBookmarkClick(event) {
    const btn = event.target.closest("button[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;
    const id = btn.dataset.id;
    if (!id) return;

    if (action === "read") {
      if (state.readIds.has(id)) state.readIds.delete(id);
      else state.readIds.add(id);
      saveSet(STORAGE_KEYS.read, state.readIds);
    } else if (action === "star") {
      if (state.starredIds.has(id)) state.starredIds.delete(id);
      else state.starredIds.add(id);
      saveSet(STORAGE_KEYS.starred, state.starredIds);
    }

    if (state.view === "detail") renderDetailList();
    else if (state.view === "search") renderSearchView();
  }

  function bindEvents() {
    // 1단계 -> 2단계
    els.stageIntro.addEventListener("click", () => setStage(2));
    els.stageIntro.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        setStage(2);
      }
    });

    // 2단계 / 3단계 ≡ 메뉴 열기 & 닫기
    els.standbyMenuBtn.addEventListener("click", () => setMenuOpen(true));
    els.contentMenuBtn.addEventListener("click", () => setMenuOpen(true));
    els.menuCloseBtn.addEventListener("click", () => setMenuOpen(false));
    els.menuBackdrop.addEventListener("click", () => setMenuOpen(false));

    // 메뉴 내 A/B/C/D 섹션 선택 -> 3단계 콘텐츠
    els.sideMenuNav.addEventListener("click", (e) => {
      const btn = e.target.closest(".menu-section-btn[data-menu-category]");
      if (btn) {
        openSection(btn.dataset.menuCategory);
      }
    });

    // 브랜드 / 대기 / 인트로 이동
    els.brandIntroBtn.addEventListener("click", () => setStage(1));
    els.menuBrandBtn.addEventListener("click", () => setStage(1));
    els.menuIntroBtn.addEventListener("click", () => setStage(1));
    els.menuStandbyBtn.addEventListener("click", () => setStage(2));

    // ESC로 우측 메뉴 닫기
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && state.menuOpen) {
        setMenuOpen(false);
      }
    });

    // 3단계 내 A/B/C/D 미니 탭
    els.miniTabs.addEventListener("click", (e) => {
      const tab = e.target.closest(".mini-tab");
      if (tab && tab.dataset.tab) {
        state.activeCategory = tab.dataset.tab;
        state.view = "detail";
        syncContentViews();
      }
    });

    // 필터 칩
    els.sectorChips.addEventListener("click", (e) => {
      const chip = e.target.closest(".chip[data-sector]");
      if (chip) {
        state.sectorFilter = chip.dataset.sector;
        renderFilterChips();
        renderDetailList();
      }
    });

    els.sourceChips.addEventListener("click", (e) => {
      const chip = e.target.closest(".chip[data-source]");
      if (chip) {
        state.sourceFilter = chip.dataset.source;
        renderFilterChips();
        renderDetailList();
      }
    });

    els.starredOnlyBtn.addEventListener("click", () => {
      state.starredOnly = !state.starredOnly;
      renderFilterChips();
      renderDetailList();
    });

    // 북마크 / 읽음
    els.articleList.addEventListener("click", handleBookmarkClick);
    els.searchResultList.addEventListener("click", handleBookmarkClick);

    // 검색
    els.searchInput.addEventListener("input", () => {
      state.searchQuery = els.searchInput.value;
      const hasQuery = state.searchQuery.trim().length > 0;
      els.searchClearBtn.hidden = !hasQuery;
      state.view = hasQuery ? "search" : "detail";
      syncContentViews();
    });

    els.searchClearBtn.addEventListener("click", () => {
      state.searchQuery = "";
      els.searchInput.value = "";
      els.searchClearBtn.hidden = true;
      state.view = "detail";
      syncContentViews();
      els.searchInput.focus();
    });

    els.searchBackBtn.addEventListener("click", () => {
      state.searchQuery = "";
      els.searchInput.value = "";
      els.searchClearBtn.hidden = true;
      state.view = "detail";
      syncContentViews();
    });
  }

  // ==================== Bootstrap ====================
  async function init() {
    state.readIds = loadSet(STORAGE_KEYS.read);
    state.starredIds = loadSet(STORAGE_KEYS.starred);
    bindEvents();
    setStage(1);

    try {
      const res = await fetch("./data/index.json", { cache: "no-cache" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      state.data = await res.json();
      els.statusNotice.hidden = true;
      els.footerCheckedAt.textContent = formatCheckedAt(state.data.last_checked_at);
      renderSideMenu();
      if (state.stage === 3) {
        syncContentViews();
      }
    } catch (err) {
      els.statusNotice.hidden = false;
      els.statusNotice.textContent =
        "데이터를 불러오지 못했습니다. 잠시 후 새로고침하거나 로컬 서버(GitHub Pages)로 열어주세요.";
      console.error("Failed to load ./data/index.json:", err);
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
