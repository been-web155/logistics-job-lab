(() => {
  "use strict";

  const CATEGORY_ORDER = ["A", "B", "C", "D"];
  const MENU_ORDER = ["A", "B", "C", "D", "E"];
  const CATEGORY_LABELS = {
    A: "산업특성",
    B: "제품·기술 트렌드",
    C: "최근 이슈",
    D: "신제품 전략",
    E: "5분 스피치",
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

  const COMPANY_PERIOD_ORDER = ["1m", "3m", "6m", "1y"];
  const COMPANY_PERIOD_LABELS = {
    "1m": "1개월",
    "3m": "분기",
    "6m": "반기",
    "1y": "1년",
  };
  const COMPANY_CATEGORIES = [
    "전체",
    "실적·재무",
    "인프라·센터",
    "기술·AI·자동화",
    "서비스·영업",
    "ESG·채용·기타",
  ];
  const COMPANY_PAGE_SIZE = 20;

  // 기존 북마크 데이터 호환 유지
  const STORAGE_KEYS = {
    read: "logistics_lab_read_ids",
    starred: "logistics_lab_starred_ids",
  };

  const state = {
    data: null,
    speech: null,
    companiesData: null,
    showSpeechAnnotations: true,
    stage: 1, // 1: 인트로 | 2: 대기 | 3: 콘텐츠
    menuOpen: false,
    view: "detail", // "detail" | "search" | "speech" | "company" (3단계 내 뷰)
    lastNonSearchView: "detail",
    activeCategory: "A",
    sectorFilter: "전체",
    sourceFilter: "all",
    starredOnly: false,
    searchQuery: "",
    companyStage: "list", // "list" | "detail"
    activeCompanyName: null,
    activeCompanyPeriod: "1m",
    companyCategoryFilter: "전체",
    companyVisibleCount: COMPANY_PAGE_SIZE,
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
    speechView: document.getElementById("speechView"),
    speechMiniTabs: document.getElementById("speechMiniTabs"),
    speechDate: document.getElementById("speechDate"),
    speechNextDate: document.getElementById("speechNextDate"),
    speechDuration: document.getElementById("speechDuration"),
    toggleAnnotationsBtn: document.getElementById("toggleAnnotationsBtn"),
    copySpeechBtn: document.getElementById("copySpeechBtn"),
    speechBody: document.getElementById("speechBody"),
    speechRefs: document.getElementById("speechRefs"),
    companyView: document.getElementById("companyView"),
    companyListStage: document.getElementById("companyListStage"),
    companyUpdatedAt: document.getElementById("companyUpdatedAt"),
    companyScheduleNote: document.getElementById("companyScheduleNote"),
    companyCardGrid: document.getElementById("companyCardGrid"),
    companyDetailStage: document.getElementById("companyDetailStage"),
    companyBackBtn: document.getElementById("companyBackBtn"),
    companyDetailTitle: document.getElementById("companyDetailTitle"),
    companyDetailScope: document.getElementById("companyDetailScope"),
    companySwitchTabs: document.getElementById("companySwitchTabs"),
    companyPeriodTabs: document.getElementById("companyPeriodTabs"),
    companyPeriodBars: document.getElementById("companyPeriodBars"),
    companySummaryHeading: document.getElementById("companySummaryHeading"),
    companySummaryBadge: document.getElementById("companySummaryBadge"),
    companySummaryLines: document.getElementById("companySummaryLines"),
    companyCategorySummary: document.getElementById("companyCategorySummary"),
    companyCategoryChips: document.getElementById("companyCategoryChips"),
    companyArticleCount: document.getElementById("companyArticleCount"),
    companyDetailUpdated: document.getElementById("companyDetailUpdated"),
    companyArticleList: document.getElementById("companyArticleList"),
    companyLoadMoreWrap: document.getElementById("companyLoadMoreWrap"),
    companyLoadMoreBtn: document.getElementById("companyLoadMoreBtn"),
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

  function formatDotDate(dateStr) {
    if (!dateStr) return "-";
    const m = String(dateStr).match(/(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[1]}.${m[2]}.${m[3]}`;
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
    els.sideMenuNav.innerHTML = MENU_ORDER.map((code) => {
      if (code === "E") {
        const isActive = state.stage === 3 && state.view === "speech";
        const metaText = state.speech?.generated_date
          ? `주간 브리핑 · ${formatMonthDay(state.speech.generated_date)}`
          : "7일 주기 주간 브리핑";
        return `
          <button
            type="button"
            class="menu-section-btn ${isActive ? "active" : ""}"
            data-menu-category="E"
          >
            <span class="menu-section-left">
              <span class="menu-section-code">E</span>
              <span class="menu-section-info">
                <span class="menu-section-title">5분 스피치</span>
                <span class="menu-section-meta">${escapeHtml(metaText)}</span>
              </span>
            </span>
            <span class="menu-section-arrow" aria-hidden="true">→</span>
          </button>
        `;
      }

      const cat = categories[code] || {
        code,
        name: CATEGORY_LABELS[code],
        count: 0,
        last_updated_at: null,
      };
      const isActive =
        state.stage === 3 &&
        state.view !== "speech" &&
        state.view !== "company" &&
        state.activeCategory === code;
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

    const compList = state.companiesData?.companies || [];
    const totalNewToday = compList.reduce(
      (acc, c) => acc + Number(c.today_new_count || 0),
      0
    );
    const compMeta = compList.length
      ? `${compList.length}개 기업 · 오늘 신규 ${totalNewToday > 0 ? `+${totalNewToday}` : "0"}건`
      : "매일 06:50 자동 갱신";
    const isCompanyActive = state.stage === 3 && state.view === "company";

    els.sideMenuNav.innerHTML += `
      <div class="menu-divider" aria-hidden="true"></div>
      <button
        type="button"
        class="menu-section-btn menu-standalone-btn ${isCompanyActive ? "active" : ""}"
        data-menu-standalone="company"
      >
        <span class="menu-section-left">
          <span class="menu-section-info">
            <span class="menu-section-title">기업 분석 정리</span>
            <span class="menu-section-meta">${escapeHtml(compMeta)}</span>
          </span>
        </span>
        <span class="menu-section-arrow" aria-hidden="true">→</span>
      </button>
    `;
  }

  function buildMiniTabsHtml(activeCode) {
    return MENU_ORDER.map((code) => {
      const active = code === activeCode ? "active" : "";
      return `
        <button
          type="button"
          class="mini-tab ${active}"
          role="tab"
          aria-selected="${code === activeCode}"
          data-tab="${code}"
        >
          ${code} ${escapeHtml(CATEGORY_LABELS[code])}
        </button>
      `;
    }).join("");
  }

  function renderMiniTabs() {
    els.activeSectionCode.textContent = state.activeCategory;
    els.activeSectionTitle.textContent = CATEGORY_LABELS[state.activeCategory] || "";
    els.miniTabs.innerHTML = buildMiniTabsHtml(state.activeCategory);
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
    const isNew = isWithinDays(item.added_at, 7);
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
    const categoryItems = allItems.filter((it) => it.category === state.activeCategory);
    const filtered = categoryItems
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

    if (categoryItems.length === 0) {
      els.articleList.innerHTML = `<div class="empty-state">현재 수집된 실제 자료가 없습니다.</div>`;
      return;
    }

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

  function getSpeechSegments() {
    const sp = state.speech;
    if (!sp) return [];
    if (Array.isArray(sp.segments) && sp.segments.length > 0) {
      return sp.segments
        .map((seg) => ({
          id: String(seg.id || "").trim(),
          label: String(seg.label || "").trim(),
          text: String(seg.text || "").trim(),
        }))
        .filter((seg) => seg.text);
    }
    if (typeof sp.script === "string" && sp.script.trim()) {
      return sp.script
        .trim()
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter(Boolean)
        .map((text, idx) => ({ id: `p${idx}`, label: "", text }));
    }
    if (Array.isArray(sp.sections) && sp.sections.length > 0) {
      const codeMap = { industry: "A", tech: "B", issue: "C", strategy: "D" };
      return sp.sections
        .map((sec) => ({
          id: codeMap[sec.key] || "",
          label: String(sec.title || "").trim(),
          text: String(sec.content || "").trim(),
        }))
        .filter((seg) => seg.text);
    }
    return [];
  }

  function buildSpeechPlainText() {
    return getSpeechSegments()
      .map((seg) => seg.text)
      .join("\n\n");
  }

  function syncAnnotationToggleUi() {
    const on = state.showSpeechAnnotations;
    els.speechBody.classList.toggle("hide-annotations", !on);
    if (els.toggleAnnotationsBtn) {
      els.toggleAnnotationsBtn.classList.toggle("active", on);
      els.toggleAnnotationsBtn.setAttribute("aria-pressed", String(on));
      els.toggleAnnotationsBtn.textContent = on ? "구간 표시 ON" : "구간 표시 OFF";
    }
  }

  function renderSpeechView() {
    els.speechMiniTabs.innerHTML = buildMiniTabsHtml("E");
    const sp = state.speech;
    const segments = getSpeechSegments();
    const plainText = segments.map((s) => s.text).join("\n\n");

    if (!sp || segments.length === 0) {
      els.speechDate.textContent = "-";
      els.speechNextDate.textContent = "-";
      els.speechDuration.textContent = "약 5분";
      els.copySpeechBtn.disabled = true;
      els.speechBody.innerHTML = `<div class="empty-state" style="border:none;">현재 수집된 실제 자료가 없습니다.<br/>GitHub Actions(주간 7일 주기 또는 수동 실행) 완료 후 최근 7일 실제 자료 기반 5분 스피치가 자동 생성됩니다.</div>`;
      els.speechRefs.hidden = true;
      return;
    }

    els.speechDate.textContent = formatDotDate(sp.generated_date);
    els.speechNextDate.textContent = formatDotDate(sp.next_update_date);
    const mins = Number(sp.estimated_minutes || 5);
    const charLen = Number(sp.char_count || plainText.length);
    els.speechDuration.textContent = `약 ${mins}분 (${charLen}자)`;
    els.copySpeechBtn.disabled = false;

    const sideMap = { A: "right", B: "left", C: "right", D: "left" };

    const rowsHtml = segments
      .map((seg) => {
        const side = sideMap[seg.id] || "";
        const hasBracket = Boolean(side && seg.label);

        const leftCallout =
          side === "left"
            ? `
          <div class="speech-callout speech-callout-left" aria-hidden="true">
            <div class="callout-tag callout-tag-left">
              <span class="callout-code">${escapeHtml(seg.id)}</span>
              <span class="callout-label">${escapeHtml(seg.label)}</span>
            </div>
            <div class="callout-leader"></div>
            <div class="callout-bracket callout-bracket-left"></div>
          </div>`
            : "";

        const rightCallout =
          side === "right"
            ? `
          <div class="speech-callout speech-callout-right" aria-hidden="true">
            <div class="callout-bracket callout-bracket-right"></div>
            <div class="callout-leader"></div>
            <div class="callout-tag">
              <span class="callout-code">${escapeHtml(seg.id)}</span>
              <span class="callout-label">${escapeHtml(seg.label)}</span>
            </div>
          </div>`
            : "";

        const mobileTag = hasBracket
          ? `<div class="speech-mobile-tag" aria-hidden="true"><span class="speech-mobile-code">${escapeHtml(seg.id)}</span><span>${escapeHtml(seg.label)}</span></div>`
          : "";

        return `
          <div class="speech-row" data-segment="${escapeHtml(seg.id)}">
            ${leftCallout}
            <div class="speech-text-col ${hasBracket ? "has-bracket" : ""}">
              ${mobileTag}
              <p class="speech-paragraph">${escapeHtml(seg.text)}</p>
            </div>
            ${rightCallout}
          </div>
        `;
      })
      .join("");

    els.speechBody.innerHTML = `<article class="speech-essay">${rowsHtml}</article>`;
    syncAnnotationToggleUi();

    const refs = Array.isArray(sp.sources)
      ? sp.sources
      : Array.isArray(sp.references)
        ? sp.references
        : [];
    if (refs.length > 0) {
      els.speechRefs.hidden = false;
      els.speechRefs.innerHTML = `
        <h4 class="speech-refs-title">참고 출처 (최근 7일 실제 수집)</h4>
        <ul class="speech-refs-list">
          ${refs
            .map((ref) => {
              const href = safeUrl(ref.url);
              const titleHtml = href
                ? `<a href="${href}" target="_blank" rel="noopener noreferrer">${escapeHtml(ref.title)}</a>`
                : `<span>${escapeHtml(ref.title)}</span>`;
              return `<li>${titleHtml}<span class="speech-refs-meta">${escapeHtml(ref.source || "")}${ref.date ? ` · ${escapeHtml(ref.date)}` : ""}</span></li>`;
            })
            .join("")}
        </ul>
      `;
    } else {
      els.speechRefs.hidden = true;
    }
  }

  async function handleCopySpeech() {
    const text = buildSpeechPlainText();
    if (!text) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      const prev = els.copySpeechBtn.textContent;
      els.copySpeechBtn.textContent = "✓ 복사 완료";
      setTimeout(() => {
        els.copySpeechBtn.textContent = prev;
      }, 1800);
    } catch {
      els.copySpeechBtn.textContent = "복사 실패";
      setTimeout(() => {
        els.copySpeechBtn.textContent = "전체 복사";
      }, 1800);
    }
  }

  function renderCompanyListStage() {
    const data = state.companiesData;
    const companies = Array.isArray(data?.companies) ? data.companies : [];
    els.companyUpdatedAt.textContent = `마지막 자동 업데이트: ${data?.updated_at || "-"}`;
    els.companyScheduleNote.textContent = data?.schedule_note || "매일 06:50 자동 갱신";

    if (companies.length === 0) {
      els.companyCardGrid.innerHTML = `<div class="empty-state" style="grid-column: 1 / -1;">수집된 기업 분석 데이터가 없습니다. 매일 오전 06:50 자동 갱신 또는 수동 수집 후 표시됩니다.</div>`;
      return;
    }

    els.companyCardGrid.innerHTML = companies
      .map((comp) => {
        const newCnt = Number(comp.today_new_count || 0);
        const newBadgeText = newCnt > 0 ? `오늘 신규 +${newCnt}건` : "오늘 신규 0건";
        const newBadgeCls = newCnt > 0 ? "has-new" : "no-new";
        const cnt1m = Number(comp.counts?.["1m"] ?? comp.periods?.["1m"]?.count ?? 0);
        const cnt1y = Number(comp.counts?.["1y"] ?? comp.periods?.["1y"]?.count ?? 0);
        const latestStr = comp.latest_published_at
          ? formatDotDate(comp.latest_published_at)
          : "-";

        const scopeHtml = comp.scope_label
          ? `<span class="company-scope-note">${escapeHtml(comp.scope_label)}</span>`
          : "";

        return `
          <button
            type="button"
            class="company-card"
            data-company-name="${escapeHtml(comp.name)}"
          >
            <div class="company-card-head">
              <div>
                <h3 class="company-card-name">${escapeHtml(comp.name)}</h3>
                ${scopeHtml}
              </div>
              <span class="company-new-badge ${newBadgeCls}">${escapeHtml(newBadgeText)}</span>
            </div>
            <div class="company-card-stats">
              <div class="company-card-stat-row">
                <span class="company-card-stat-label">수집 현황</span>
                <span>1개월 ${cnt1m}건 / 1년 누적 ${cnt1y}건</span>
              </div>
              <div class="company-card-stat-row">
                <span class="company-card-stat-label">최신 기사일</span>
                <span>${escapeHtml(latestStr)}</span>
              </div>
            </div>
            <div class="company-card-footer">상세 분석 보기 →</div>
          </button>
        `;
      })
      .join("");
  }

  function renderCompanyDetailStage() {
    const data = state.companiesData;
    const companies = Array.isArray(data?.companies) ? data.companies : [];
    const comp =
      companies.find((c) => c.name === state.activeCompanyName) || companies[0];

    if (!comp) {
      state.companyStage = "list";
      renderCompanyView();
      return;
    }
    state.activeCompanyName = comp.name;

    els.companyDetailTitle.textContent = comp.name;
    if (els.companyDetailScope) {
      if (comp.scope_label) {
        els.companyDetailScope.textContent = comp.scope_label;
        els.companyDetailScope.hidden = false;
      } else {
        els.companyDetailScope.textContent = "";
        els.companyDetailScope.hidden = true;
      }
    }
    els.companySwitchTabs.innerHTML = companies
      .filter((c) => c.name !== comp.name)
      .map(
        (other) => `
          <button
            type="button"
            class="mini-tab"
            data-switch-company="${escapeHtml(other.name)}"
          >
            ${escapeHtml(other.name)}
          </button>
        `
      )
      .join("");

    const periodKey = COMPANY_PERIOD_ORDER.includes(state.activeCompanyPeriod)
      ? state.activeCompanyPeriod
      : "1m";
    state.activeCompanyPeriod = periodKey;
    const periodObj = comp.periods?.[periodKey] || {
      label: COMPANY_PERIOD_LABELS[periodKey],
      count: 0,
      summary_lines: [],
      category_counts: {},
      articles: [],
    };

    // 4개 기간 탭
    els.companyPeriodTabs.innerHTML = COMPANY_PERIOD_ORDER.map((pk) => {
      const active = pk === periodKey ? "active" : "";
      const cnt = Number(comp.counts?.[pk] ?? comp.periods?.[pk]?.count ?? 0);
      return `
        <button
          type="button"
          class="company-period-tab ${active}"
          role="tab"
          aria-selected="${pk === periodKey}"
          data-company-period="${pk}"
        >
          <span>${escapeHtml(COMPANY_PERIOD_LABELS[pk])}</span>
          <span class="company-period-tab-count">${cnt}</span>
        </button>
      `;
    }).join("");

    // 1. 4개 기간 수집 건수 비교 직각 막대
    const maxCount = Math.max(
      1,
      ...COMPANY_PERIOD_ORDER.map((pk) =>
        Number(comp.counts?.[pk] ?? comp.periods?.[pk]?.count ?? 0)
      )
    );
    els.companyPeriodBars.innerHTML = COMPANY_PERIOD_ORDER.map((pk) => {
      const cnt = Number(comp.counts?.[pk] ?? comp.periods?.[pk]?.count ?? 0);
      const pct = cnt > 0 ? Math.max(4, Math.round((cnt / maxCount) * 100)) : 0;
      const active = pk === periodKey ? "active" : "";
      return `
        <div class="company-bar-item ${active}">
          <div class="company-bar-top">
            <span>${escapeHtml(COMPANY_PERIOD_LABELS[pk])}</span>
            <span class="company-bar-num">${cnt}건</span>
          </div>
          <div class="company-bar-track" aria-hidden="true">
            <div class="company-bar-fill" style="width: ${pct}%"></div>
          </div>
        </div>
      `;
    }).join("");

    // 2. 해당 기간 핵심 동향 요약 + 카테고리별 건수
    els.companySummaryHeading.textContent = `${COMPANY_PERIOD_LABELS[periodKey]} 핵심 동향 요약`;
    const srcLabel =
      periodObj.summary_source === "gemini"
        ? "AI 핵심 요약"
        : periodObj.summary_source === "empty"
          ? "수집 기사 없음"
          : "카테고리·헤드라인 요약";
    els.companySummaryBadge.textContent = srcLabel;

    const summaryLines =
      Array.isArray(periodObj.summary_lines) && periodObj.summary_lines.length > 0
        ? periodObj.summary_lines
        : ["해당 기간 수집된 기사가 없습니다."];
    els.companySummaryLines.innerHTML = summaryLines
      .map((line) => `<li>${escapeHtml(line)}</li>`)
      .join("");

    const catCounts = periodObj.category_counts || {};
    els.companyCategorySummary.innerHTML = COMPANY_CATEGORIES.slice(1)
      .map((cat) => {
        const cnt = Number(catCounts[cat] || 0);
        return `<span class="company-cat-pill"><span>${escapeHtml(cat)}</span><strong>${cnt}건</strong></span>`;
      })
      .join("");

    // 3. 카테고리 필터 태그
    els.companyCategoryChips.innerHTML = COMPANY_CATEGORIES.map((cat) => {
      const active = state.companyCategoryFilter === cat ? "active" : "";
      const cnt =
        cat === "전체"
          ? Number(periodObj.count || (periodObj.articles || []).length)
          : Number(catCounts[cat] || 0);
      return `<button type="button" class="chip ${active}" data-company-cat="${escapeHtml(cat)}">${escapeHtml(cat)} (${cnt})</button>`;
    }).join("");

    // 4. 최신순 기사 리스트 (기본 20건 + 더 보기)
    const allPeriodArticles = Array.isArray(periodObj.articles) ? periodObj.articles : [];
    const filtered =
      state.companyCategoryFilter === "전체"
        ? allPeriodArticles
        : allPeriodArticles.filter((a) => a.category === state.companyCategoryFilter);

    els.companyArticleCount.textContent = `총 ${filtered.length}건`;
    els.companyDetailUpdated.textContent = data?.updated_at
      ? `업데이트 ${data.updated_at}`
      : "";

    if (filtered.length === 0) {
      els.companyArticleList.innerHTML = `<div class="empty-state" style="border:none;">해당 기간 수집된 기사가 없습니다</div>`;
      els.companyLoadMoreWrap.hidden = true;
      return;
    }

    const visible = filtered.slice(0, state.companyVisibleCount);
    els.companyArticleList.innerHTML = visible
      .map((art) => {
        const href = safeUrl(art.url);
        const titleEl = href
          ? `<a class="company-article-link" href="${href}" target="_blank" rel="noopener noreferrer">${escapeHtml(art.title)}</a>`
          : `<span class="company-article-link">${escapeHtml(art.title)}</span>`;
        const newTag = art.is_new ? '<span class="new-badge">NEW</span>' : "";
        const subTagHtml = art.sub_tag
          ? `<span class="company-sub-tag ${art.sub_tag === comp.name ? "is-primary" : ""}">[${escapeHtml(art.sub_tag)}]</span>`
          : "";
        return `
          <div class="company-article-row">
            <div class="company-article-meta">
              <span class="company-article-date">${escapeHtml(art.published_at || "-")}</span>
              <span class="dot-sep" aria-hidden="true">|</span>
              <span class="company-article-source" title="${escapeHtml(art.source || "")}">${escapeHtml(art.source || "구글뉴스")}</span>
              ${subTagHtml}
              <span class="company-article-cat">${escapeHtml(art.category || "ESG·채용·기타")}</span>
            </div>
            <div class="company-article-title-wrap">
              ${newTag}
              ${titleEl}
            </div>
          </div>
        `;
      })
      .join("");

    const remaining = filtered.length - visible.length;
    if (remaining > 0) {
      els.companyLoadMoreWrap.hidden = false;
      els.companyLoadMoreBtn.textContent = `더 보기 (남은 ${remaining}건)`;
    } else {
      els.companyLoadMoreWrap.hidden = true;
    }
  }

  function renderCompanyView() {
    const isDetail = state.companyStage === "detail" && Boolean(state.activeCompanyName);
    els.companyListStage.hidden = isDetail;
    els.companyDetailStage.hidden = !isDetail;
    if (isDetail) {
      renderCompanyDetailStage();
    } else {
      renderCompanyListStage();
    }
  }

  function syncContentViews() {
    els.detailView.hidden = state.view !== "detail";
    els.searchView.hidden = state.view !== "search";
    els.speechView.hidden = state.view !== "speech";
    els.companyView.hidden = state.view !== "company";

    if (state.view === "detail") {
      renderMiniTabs();
      renderFilterChips();
      renderDetailList();
    } else if (state.view === "search") {
      renderSearchView();
    } else if (state.view === "speech") {
      renderSpeechView();
    } else if (state.view === "company") {
      renderCompanyView();
    }
  }

  // ==================== Navigation & Events ====================
  function openSection(catCode) {
    if (!MENU_ORDER.includes(catCode)) return;
    state.searchQuery = "";
    els.searchInput.value = "";
    els.searchClearBtn.hidden = true;

    if (catCode === "E") {
      state.view = "speech";
      state.lastNonSearchView = "speech";
    } else {
      state.activeCategory = catCode;
      state.sectorFilter = "전체";
      state.sourceFilter = "all";
      state.starredOnly = false;
      state.view = "detail";
      state.lastNonSearchView = "detail";
    }
    setMenuOpen(false);
    setStage(3);
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function openCompanySection() {
    state.searchQuery = "";
    els.searchInput.value = "";
    els.searchClearBtn.hidden = true;
    state.view = "company";
    state.lastNonSearchView = "company";
    state.companyStage = "list";
    state.activeCompanyName = null;
    state.activeCompanyPeriod = "1m";
    state.companyCategoryFilter = "전체";
    state.companyVisibleCount = COMPANY_PAGE_SIZE;
    setMenuOpen(false);
    setStage(3);
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function openCompanyDetail(companyName) {
    if (!companyName) return;
    state.activeCompanyName = companyName;
    state.companyStage = "detail";
    state.activeCompanyPeriod = "1m";
    state.companyCategoryFilter = "전체";
    state.companyVisibleCount = COMPANY_PAGE_SIZE;
    renderCompanyView();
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

    // 메뉴 내 A/B/C/D/E 및 독립 '기업 분석 정리' 선택 -> 3단계 콘텐츠
    els.sideMenuNav.addEventListener("click", (e) => {
      const standaloneBtn = e.target.closest(".menu-section-btn[data-menu-standalone]");
      if (standaloneBtn && standaloneBtn.dataset.menuStandalone === "company") {
        openCompanySection();
        return;
      }
      const btn = e.target.closest(".menu-section-btn[data-menu-category]");
      if (btn) {
        openSection(btn.dataset.menuCategory);
      }
    });

    // 기업 분석 정리 1단계 / 2단계 인터랙션
    els.companyCardGrid.addEventListener("click", (e) => {
      const card = e.target.closest(".company-card[data-company-name]");
      if (card) {
        openCompanyDetail(card.dataset.companyName);
      }
    });

    els.companyBackBtn.addEventListener("click", () => {
      state.companyStage = "list";
      state.activeCompanyName = null;
      renderCompanyView();
      window.scrollTo({ top: 0, behavior: "auto" });
    });

    els.companySwitchTabs.addEventListener("click", (e) => {
      const tab = e.target.closest("[data-switch-company]");
      if (tab) {
        openCompanyDetail(tab.dataset.switchCompany);
      }
    });

    els.companyPeriodTabs.addEventListener("click", (e) => {
      const tab = e.target.closest(".company-period-tab[data-company-period]");
      if (tab) {
        state.activeCompanyPeriod = tab.dataset.companyPeriod;
        state.companyCategoryFilter = "전체";
        state.companyVisibleCount = COMPANY_PAGE_SIZE;
        renderCompanyDetailStage();
      }
    });

    els.companyCategoryChips.addEventListener("click", (e) => {
      const chip = e.target.closest(".chip[data-company-cat]");
      if (chip) {
        state.companyCategoryFilter = chip.dataset.companyCat;
        state.companyVisibleCount = COMPANY_PAGE_SIZE;
        renderCompanyDetailStage();
      }
    });

    els.companyLoadMoreBtn.addEventListener("click", () => {
      state.companyVisibleCount += COMPANY_PAGE_SIZE;
      renderCompanyDetailStage();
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

    // 3단계 내 A/B/C/D/E 미니 탭
    const handleMiniTabClick = (e) => {
      const tab = e.target.closest(".mini-tab");
      if (!tab || !tab.dataset.tab) return;
      if (tab.dataset.tab === "E") {
        state.view = "speech";
        syncContentViews();
      } else {
        state.activeCategory = tab.dataset.tab;
        state.view = "detail";
        syncContentViews();
      }
    };
    els.miniTabs.addEventListener("click", handleMiniTabClick);
    els.speechMiniTabs.addEventListener("click", handleMiniTabClick);
    els.copySpeechBtn.addEventListener("click", handleCopySpeech);
    if (els.toggleAnnotationsBtn) {
      els.toggleAnnotationsBtn.addEventListener("click", () => {
        state.showSpeechAnnotations = !state.showSpeechAnnotations;
        syncAnnotationToggleUi();
      });
    }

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
      state.view = hasQuery ? "search" : state.lastNonSearchView;
      syncContentViews();
    });

    els.searchClearBtn.addEventListener("click", () => {
      state.searchQuery = "";
      els.searchInput.value = "";
      els.searchClearBtn.hidden = true;
      state.view = state.lastNonSearchView;
      syncContentViews();
      els.searchInput.focus();
    });

    els.searchBackBtn.addEventListener("click", () => {
      state.searchQuery = "";
      els.searchInput.value = "";
      els.searchClearBtn.hidden = true;
      state.view = state.lastNonSearchView;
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

      // 주간 5분 스피치 데이터 로드 (아직 생성 전이면 null 유지)
      try {
        const spRes = await fetch("./data/speech.json", { cache: "no-cache" });
        if (spRes.ok) {
          state.speech = await spRes.json();
        }
      } catch {
        state.speech = null;
      }

      // 기업 분석 정리 데이터 로드 (아직 생성 전이면 null 유지)
      try {
        const compRes = await fetch("./data/companies.json", { cache: "no-cache" });
        if (compRes.ok) {
          state.companiesData = await compRes.json();
        }
      } catch {
        state.companiesData = null;
      }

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
