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
    settings: "logiscope_settings_v1",
  };

  const THEME_COLORS = {
    day: "#FACC15",
    dark: "#D4AD37",
  };

  const VALID_SPEEDS = [0.45, 1, 1.9];

  const state = {
    data: null,
    speech: null,
    companiesData: null,
    showSpeechAnnotations: true,
    stage: 1, // 1: 인트로 | 2: 대기 | 3: 콘텐츠
    menuOpen: false,
    view: "detail", // "detail" | "search" | "speech" | "company" | "settings" (3단계 내 뷰)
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
    settings: {
      themeMode: "auto", // "auto" | "day" | "dark"
      isPaused: false,
      speedMult: 1,
    },
    isEvening: false,
    readIds: new Set(),
    starredIds: new Set(),
  };

  // DOM references
  const els = {
    themeColorMeta: document.getElementById("themeColorMeta"),
    stageIntro: document.getElementById("stageIntro"),
    highwayWrapper: document.getElementById("highwayWrapper"),
    highwaySvg: document.getElementById("highway-svg"),
    vehicleLayer: document.getElementById("vehicleLayer"),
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
    menuIntroBtn: document.getElementById("menuIntroBtn"),
    menuSettingsBtn: document.getElementById("menuSettingsBtn"),
    settingsView: document.getElementById("settingsView"),
    settingsThemeGroup: document.getElementById("settingsThemeGroup"),
    settingsThemeStatus: document.getElementById("settingsThemeStatus"),
    settingsMotionGroup: document.getElementById("settingsMotionGroup"),
    settingsSpeedGroup: document.getElementById("settingsSpeedGroup"),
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

  function loadSettings() {
    const prefersReduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const defaults = {
      themeMode: "auto",
      isPaused: prefersReduced,
      speedMult: 1,
    };
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.settings);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return defaults;
      const themeMode = ["auto", "day", "dark"].includes(parsed.themeMode)
        ? parsed.themeMode
        : "auto";
      const isPaused =
        typeof parsed.isPaused === "boolean" ? parsed.isPaused : defaults.isPaused;
      const speedNum = Number(parsed.speedMult);
      const speedMult = VALID_SPEEDS.includes(speedNum) ? speedNum : 1;
      return { themeMode, isPaused, speedMult };
    } catch {
      return defaults;
    }
  }

  function saveSettings() {
    try {
      localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(state.settings));
    } catch {
      // ignore quota/private mode errors
    }
  }

  // ==================== Global Day / Dark Mode ====================
  function computeIsEvening(mode, nowDate) {
    if (mode === "dark") return true;
    if (mode === "day") return false;
    const hour = nowDate.getHours();
    return hour >= 18 || hour < 6;
  }

  function applyTheme() {
    const now = new Date();
    const isEvening = computeIsEvening(state.settings.themeMode, now);
    state.isEvening = isEvening;

    document.documentElement.classList.toggle("is-evening", isEvening);
    document.body.classList.toggle("is-evening", isEvening);

    if (els.themeColorMeta) {
      els.themeColorMeta.setAttribute(
        "content",
        isEvening ? THEME_COLORS.dark : THEME_COLORS.day
      );
    }

    if (els.settingsThemeStatus) {
      const hh = String(now.getHours()).padStart(2, "0");
      const mm = String(now.getMinutes()).padStart(2, "0");
      const modeLabel = isEvening
        ? `다크 모드 (${THEME_COLORS.dark})`
        : `낮 모드 (${THEME_COLORS.day})`;
      if (state.settings.themeMode === "auto") {
        els.settingsThemeStatus.textContent = `자동 · 현재 ${modeLabel} / 기준 시각 ${hh}:${mm}`;
      } else if (state.settings.themeMode === "day") {
        els.settingsThemeStatus.textContent = `낮 · ${modeLabel} 고정 / 기준 시각 ${hh}:${mm}`;
      } else {
        els.settingsThemeStatus.textContent = `다크 · ${modeLabel} 고정 / 기준 시각 ${hh}:${mm}`;
      }
    }
  }

  // ==================== Intro Vertical 2-Lane Highway ====================
  const VEHICLE_TEMPLATES = {
    boxTruck: {
      aspect: 2.25,
      svg: `
        <svg class="vehicle-svg" viewBox="0 0 100 225" fill="none" xmlns="http://www.w3.org/2000/svg">
          <polygon class="v-beam" points="16,12 2,-56 42,-56 32,12" />
          <polygon class="v-beam" points="68,12 58,-56 98,-56 84,12" />
          <!-- 사이드미러 및 지지대 -->
          <path d="M16 32 H6 V42 H12" stroke="#111111" stroke-width="2.2" stroke-linejoin="miter" />
          <path d="M84 32 H94 V42 H88" stroke="#111111" stroke-width="2.2" stroke-linejoin="miter" />
          <!-- 운전석 캡 (곡선 범퍼 + 랩어라운드 앞유리) -->
          <path class="v-body" d="M22 10 C32 4 68 4 78 10 C84 14 85 22 85 32 V56 H15 V32 C15 22 16 14 22 10 Z" stroke="#111111" stroke-width="2.6" />
          <!-- 곡선 헤드라이트 하우징 + 내부 렌즈 -->
          <path class="v-headlight-lens" d="M18 14 C21 10 28 8 33 9 L31 15 C26 15 21 16 18 19 Z" stroke="#111111" stroke-width="1.8" />
          <path class="v-headlight-lens" d="M82 14 C79 10 72 8 67 9 L69 15 C74 15 79 16 82 19 Z" stroke="#111111" stroke-width="1.8" />
          <!-- 보닛 주름선 -->
          <path d="M34 12 C35 19 36 22 36 25" stroke="#111111" stroke-width="1.5" />
          <path d="M66 12 C65 19 64 22 64 25" stroke="#111111" stroke-width="1.5" />
          <!-- 랩어라운드 앞유리 + 와이퍼 -->
          <path d="M20 26 C34 21 66 21 80 26 L77 39 C64 36 36 36 23 39 Z" stroke="#111111" stroke-width="2.1" />
          <line x1="34" y1="25" x2="46" y2="31" stroke="#111111" stroke-width="1.5" />
          <line x1="56" y1="25" x2="68" y2="31" stroke="#111111" stroke-width="1.5" />
          <!-- 캡 루프 윤곽 -->
          <path d="M24 44 C38 42 62 42 76 44 V53 H24 Z" stroke="#111111" stroke-width="1.5" />
          <!-- 캡-적재함 연결부 -->
          <rect x="34" y="56" width="32" height="7" fill="#111111" />
          <!-- 박스 적재함 + 지붕 주름(리브) -->
          <path class="v-body" d="M12 63 H88 V214 C88 218 85 220 80 220 H20 C15 220 12 218 12 214 Z" stroke="#111111" stroke-width="2.8" />
          <line x1="20" y1="74" x2="80" y2="74" stroke="#111111" stroke-width="1.6" />
          <line x1="20" y1="96" x2="80" y2="96" stroke="#111111" stroke-width="1.4" />
          <line x1="20" y1="118" x2="80" y2="118" stroke="#111111" stroke-width="1.4" />
          <line x1="20" y1="140" x2="80" y2="140" stroke="#111111" stroke-width="1.4" />
          <line x1="20" y1="162" x2="80" y2="162" stroke="#111111" stroke-width="1.4" />
          <line x1="20" y1="184" x2="80" y2="184" stroke="#111111" stroke-width="1.4" />
          <line x1="20" y1="206" x2="80" y2="206" stroke="#111111" stroke-width="1.6" />
          <line x1="17" y1="68" x2="17" y2="214" stroke="#111111" stroke-width="1.3" />
          <line x1="83" y1="68" x2="83" y2="214" stroke="#111111" stroke-width="1.3" />
          <!-- 후미등 -->
          <rect class="v-taillight" x="16" y="215" width="16" height="5" stroke="#111111" stroke-width="1.6" />
          <rect class="v-taillight" x="68" y="215" width="16" height="5" stroke="#111111" stroke-width="1.6" />
        </svg>
      `,
    },
    heavyCargoTruck: {
      aspect: 2.85,
      svg: `
        <svg class="vehicle-svg" viewBox="0 0 100 285" fill="none" xmlns="http://www.w3.org/2000/svg">
          <polygon class="v-beam" points="16,12 0,-64 42,-64 33,12" />
          <polygon class="v-beam" points="67,12 58,-64 100,-64 84,12" />
          <!-- 대형 트랙터 와이드 미러 -->
          <path d="M15 30 H4 V44 H11" stroke="#111111" stroke-width="2.4" />
          <path d="M85 30 H96 V44 H89" stroke="#111111" stroke-width="2.4" />
          <!-- 트랙터 캡 -->
          <path class="v-body" d="M21 10 C32 4 68 4 79 10 C85 15 86 24 86 35 V66 H14 V35 C14 24 15 15 21 10 Z" stroke="#111111" stroke-width="2.8" />
          <path class="v-headlight-lens" d="M17 14 C21 10 27 8 33 9 L31 16 C25 16 20 17 17 20 Z" stroke="#111111" stroke-width="1.8" />
          <path class="v-headlight-lens" d="M83 14 C79 10 73 8 67 9 L69 16 C75 16 80 17 83 20 Z" stroke="#111111" stroke-width="1.8" />
          <!-- 그릴/보닛 주름선 -->
          <path d="M35 10 V22 M50 9 V21 M65 10 V22" stroke="#111111" stroke-width="1.5" />
          <!-- 랩어라운드 앞유리 + 와이퍼 -->
          <path d="M19 25 C34 20 66 20 81 25 L78 40 C65 36 35 36 22 40 Z" stroke="#111111" stroke-width="2.2" />
          <line x1="32" y1="24" x2="45" y2="32" stroke="#111111" stroke-width="1.6" />
          <line x1="56" y1="24" x2="69" y2="32" stroke="#111111" stroke-width="1.6" />
          <!-- 슬리퍼 캡 루프 에어디플렉터 -->
          <path d="M24 46 C38 43 62 43 76 46 V61 H24 Z" stroke="#111111" stroke-width="1.7" />
          <line x1="30" y1="53" x2="70" y2="53" stroke="#111111" stroke-width="1.3" />
          <!-- 커플러 연결부 -->
          <rect x="28" y="66" width="44" height="10" fill="#111111" />
          <!-- 대형 컨테이너/트레일러 -->
          <path class="v-body" d="M10 76 H90 V274 C90 278 87 280 82 280 H18 C13 280 10 278 10 274 Z" stroke="#111111" stroke-width="2.8" />
          <rect x="16" y="83" width="68" height="189" stroke="#111111" stroke-width="1.6" />
          <!-- 컨테이너 세로 패널 및 가로 리브 -->
          <line x1="38" y1="83" x2="38" y2="272" stroke="#111111" stroke-width="1.3" />
          <line x1="62" y1="83" x2="62" y2="272" stroke="#111111" stroke-width="1.3" />
          <line x1="16" y1="115" x2="84" y2="115" stroke="#111111" stroke-width="1.4" />
          <line x1="16" y1="147" x2="84" y2="147" stroke="#111111" stroke-width="1.4" />
          <line x1="16" y1="179" x2="84" y2="179" stroke="#111111" stroke-width="1.4" />
          <line x1="16" y1="211" x2="84" y2="211" stroke="#111111" stroke-width="1.4" />
          <line x1="16" y1="243" x2="84" y2="243" stroke="#111111" stroke-width="1.4" />
          <!-- 후미등 -->
          <rect class="v-taillight" x="15" y="275" width="18" height="5" stroke="#111111" stroke-width="1.6" />
          <rect class="v-taillight" x="67" y="275" width="18" height="5" stroke="#111111" stroke-width="1.6" />
        </svg>
      `,
    },
    deliveryTruck: {
      aspect: 1.9,
      svg: `
        <svg class="vehicle-svg" viewBox="0 0 100 190" fill="none" xmlns="http://www.w3.org/2000/svg">
          <polygon class="v-beam" points="18,12 4,-50 42,-50 34,12" />
          <polygon class="v-beam" points="66,12 58,-50 96,-50 82,12" />
          <!-- 사이드미러 -->
          <path d="M18 34 H8 V43 H14" stroke="#111111" stroke-width="2.1" />
          <path d="M82 34 H92 V43 H86" stroke="#111111" stroke-width="2.1" />
          <!-- 컴팩트 배송 탑차 캡 -->
          <path class="v-body" d="M24 10 C35 5 65 5 76 10 C82 14 83 22 83 32 V56 H17 V32 C17 22 18 14 24 10 Z" stroke="#111111" stroke-width="2.5" />
          <path class="v-headlight-lens" d="M20 14 C23 11 29 9 34 10 L32 16 C27 16 23 17 20 20 Z" stroke="#111111" stroke-width="1.7" />
          <path class="v-headlight-lens" d="M80 14 C77 11 71 9 66 10 L68 16 C73 16 77 17 80 20 Z" stroke="#111111" stroke-width="1.7" />
          <!-- 랩어라운드 앞유리 + 와이퍼 -->
          <path d="M22 26 C35 21 65 21 78 26 L75 39 C63 36 37 36 25 39 Z" stroke="#111111" stroke-width="2" />
          <line x1="34" y1="25" x2="45" y2="31" stroke="#111111" stroke-width="1.4" />
          <line x1="56" y1="25" x2="67" y2="31" stroke="#111111" stroke-width="1.4" />
          <!-- 탑차 적재함 -->
          <path class="v-body" d="M14 58 H86 V180 C86 184 83 186 78 186 H22 C17 186 14 184 14 180 Z" stroke="#111111" stroke-width="2.6" />
          <path d="M21 65 H79 V179 H21 Z" stroke="#111111" stroke-width="1.5" />
          <line x1="21" y1="90" x2="79" y2="90" stroke="#111111" stroke-width="1.4" />
          <line x1="21" y1="116" x2="79" y2="116" stroke="#111111" stroke-width="1.4" />
          <line x1="21" y1="142" x2="79" y2="142" stroke="#111111" stroke-width="1.4" />
          <line x1="21" y1="168" x2="79" y2="168" stroke="#111111" stroke-width="1.4" />
          <line x1="50" y1="65" x2="50" y2="179" stroke="#111111" stroke-width="1.2" />
          <!-- 후미등 -->
          <rect class="v-taillight" x="18" y="181" width="15" height="5" stroke="#111111" stroke-width="1.5" />
          <rect class="v-taillight" x="67" y="181" width="15" height="5" stroke="#111111" stroke-width="1.5" />
        </svg>
      `,
    },
    sedan: {
      aspect: 1.72,
      svg: `
        <svg class="vehicle-svg" viewBox="0 0 100 172" fill="none" xmlns="http://www.w3.org/2000/svg">
          <polygon class="v-beam" points="19,14 5,-48 41,-48 34,14" />
          <polygon class="v-beam" points="66,14 59,-48 95,-48 81,14" />
          <!-- 사이드미러 및 지지대 -->
          <path d="M16 56 L7 59 L9 65 L16 62" stroke="#111111" stroke-width="2" />
          <path d="M84 56 L93 59 L91 65 L84 62" stroke="#111111" stroke-width="2" />
          <!-- 유선형 승용차 차체 (베지어 곡선) -->
          <path class="v-body" d="M26 10 C38 4 62 4 74 10 C83 15 86 30 85 52 L84 128 C84 148 80 160 72 165 C60 169 40 169 28 165 C20 160 16 148 16 128 L15 52 C14 30 17 15 26 10 Z" stroke="#111111" stroke-width="2.5" />
          <!-- 곡선 헤드라이트 + 내부 렌즈 -->
          <path class="v-headlight-lens" d="M20 17 C24 11 30 9 36 10 L33 17 C28 18 23 20 19 24 Z" stroke="#111111" stroke-width="1.7" />
          <path class="v-headlight-lens" d="M80 17 C76 11 70 9 64 10 L67 17 C72 18 77 20 81 24 Z" stroke="#111111" stroke-width="1.7" />
          <!-- 보닛 주름선 -->
          <path d="M31 19 C33 32 34 42 32 50" stroke="#111111" stroke-width="1.4" />
          <path d="M69 19 C67 32 66 42 68 50" stroke="#111111" stroke-width="1.4" />
          <!-- 랩어라운드 앞유리 -->
          <path d="M22 52 C35 45 65 45 78 52 L73 72 C61 68 39 68 27 72 Z" stroke="#111111" stroke-width="2.1" />
          <!-- 루프 + B/C 필러 -->
          <path d="M27 72 L26 116 L74 116 L73 72" stroke="#111111" stroke-width="1.8" />
          <line x1="17" y1="90" x2="26" y2="90" stroke="#111111" stroke-width="1.7" />
          <line x1="74" y1="90" x2="83" y2="90" stroke="#111111" stroke-width="1.7" />
          <line x1="18" y1="116" x2="26" y2="112" stroke="#111111" stroke-width="1.7" />
          <line x1="82" y1="116" x2="74" y2="112" stroke="#111111" stroke-width="1.7" />
          <!-- 뒷유리 -->
          <path d="M26 116 C39 120 61 120 74 116 L77 137 C64 142 36 142 23 137 Z" stroke="#111111" stroke-width="2" />
          <!-- 트렁크 라인 & 후미등 -->
          <path d="M24 152 C38 156 62 156 76 152" stroke="#111111" stroke-width="1.4" />
          <path class="v-taillight" d="M21 158 C26 162 32 164 38 164 L36 159 C30 159 25 157 21 154 Z" stroke="#111111" stroke-width="1.6" />
          <path class="v-taillight" d="M79 158 C74 162 68 164 62 164 L64 159 C70 159 75 157 79 154 Z" stroke="#111111" stroke-width="1.6" />
        </svg>
      `,
    },
    suvVan: {
      aspect: 1.88,
      svg: `
        <svg class="vehicle-svg" viewBox="0 0 100 188" fill="none" xmlns="http://www.w3.org/2000/svg">
          <polygon class="v-beam" points="17,13 3,-52 41,-52 33,13" />
          <polygon class="v-beam" points="67,13 59,-52 97,-52 83,13" />
          <!-- 사이드미러 및 지지대 -->
          <path d="M15 48 L6 51 L8 58 L15 55" stroke="#111111" stroke-width="2.1" />
          <path d="M85 48 L94 51 L92 58 L85 55" stroke="#111111" stroke-width="2.1" />
          <!-- SUV/밴 차체 -->
          <path class="v-body" d="M22 10 C34 4 66 4 78 10 C85 15 86 28 86 48 V168 C86 177 82 182 74 183 H26 C18 182 14 177 14 168 V48 C14 28 15 15 22 10 Z" stroke="#111111" stroke-width="2.6" />
          <!-- 곡선 헤드라이트 + 내부 렌즈 -->
          <path class="v-headlight-lens" d="M18 16 C22 11 28 9 34 10 L32 16 C26 17 22 19 18 22 Z" stroke="#111111" stroke-width="1.7" />
          <path class="v-headlight-lens" d="M82 16 C78 11 72 9 66 10 L68 16 C74 17 78 19 82 22 Z" stroke="#111111" stroke-width="1.7" />
          <!-- 보닛 주름선 -->
          <path d="M30 16 C31 28 32 36 31 44" stroke="#111111" stroke-width="1.5" />
          <path d="M70 16 C69 28 68 36 69 44" stroke="#111111" stroke-width="1.5" />
          <!-- 랩어라운드 앞유리 -->
          <path d="M20 46 C35 40 65 40 80 46 L76 66 C63 62 37 62 24 66 Z" stroke="#111111" stroke-width="2.1" />
          <!-- 루프 랙 레일 + B/C 필러 -->
          <path d="M24 66 V154 H76 V66" stroke="#111111" stroke-width="1.7" />
          <line x1="30" y1="74" x2="30" y2="148" stroke="#111111" stroke-width="2" />
          <line x1="70" y1="74" x2="70" y2="148" stroke="#111111" stroke-width="2" />
          <line x1="30" y1="96" x2="70" y2="96" stroke="#111111" stroke-width="1.3" />
          <line x1="30" y1="126" x2="70" y2="126" stroke="#111111" stroke-width="1.3" />
          <line x1="15" y1="92" x2="24" y2="92" stroke="#111111" stroke-width="1.7" />
          <line x1="76" y1="92" x2="85" y2="92" stroke="#111111" stroke-width="1.7" />
          <line x1="15" y1="132" x2="24" y2="132" stroke="#111111" stroke-width="1.7" />
          <line x1="76" y1="132" x2="85" y2="132" stroke="#111111" stroke-width="1.7" />
          <!-- 뒷유리 -->
          <path d="M23 154 H77 L80 171 C66 174 34 174 20 171 Z" stroke="#111111" stroke-width="2" />
          <!-- 후미등 -->
          <rect class="v-taillight" x="17" y="177" width="16" height="5" stroke="#111111" stroke-width="1.6" />
          <rect class="v-taillight" x="67" y="177" width="16" height="5" stroke="#111111" stroke-width="1.6" />
        </svg>
      `,
    },
  };

  const LANE_CONFIGS = [
    {
      // 왼쪽 차선: 위 -> 아래 (+Y, 180deg)
      dir: 1,
      rotateDeg: 180,
      baseSpeed: 54,
      types: ["heavyCargoTruck", "sedan", "boxTruck", "suvVan", "deliveryTruck", "boxTruck"],
    },
    {
      // 오른쪽 차선: 아래 -> 위 (-Y, 0deg)
      dir: -1,
      rotateDeg: 0,
      baseSpeed: 64,
      types: ["boxTruck", "suvVan", "heavyCargoTruck", "deliveryTruck", "sedan", "heavyCargoTruck"],
    },
  ];

  const highwayState = {
    rafId: null,
    lastTs: 0,
    width: 0,
    height: 0,
    vehicles: [],
    resizeRafId: null,
  };

  function drawHighwayLines(width, height) {
    if (!els.highwaySvg || width <= 0 || height <= 0) return;
    const svgNs = "http://www.w3.org/2000/svg";
    els.highwaySvg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    els.highwaySvg.innerHTML = "";

    const addLine = (x1, y1, x2, y2, strokeWidth, dashArray = "") => {
      const line = document.createElementNS(svgNs, "line");
      line.setAttribute("x1", String(x1));
      line.setAttribute("y1", String(y1));
      line.setAttribute("x2", String(x2));
      line.setAttribute("y2", String(y2));
      line.setAttribute("stroke", "#111111");
      line.setAttribute("stroke-width", String(strokeWidth));
      if (dashArray) {
        line.setAttribute("stroke-dasharray", dashArray);
      }
      els.highwaySvg.appendChild(line);
    };

    // 좌측 갓길 이중 실선
    addLine(6, 0, 6, height, 2.4);
    addLine(13, 0, 13, height, 2.4);
    // 우측 갓길 이중 실선
    addLine(width - 13, 0, width - 13, height, 2.4);
    addLine(width - 6, 0, width - 6, height, 2.4);
    // 중앙 단일 점선
    addLine(width / 2, 0, width / 2, height, 2.8, "22 18");
  }

  function applyVehicleTransforms() {
    for (const v of highwayState.vehicles) {
      v.el.style.transform = `translate3d(${v.x}px, ${v.y.toFixed(2)}px, 0) rotate(${v.rotateDeg}deg)`;
    }
  }

  function buildHighwayScene() {
    if (!els.highwayWrapper || !els.highwaySvg || !els.vehicleLayer) return;
    const width = els.highwayWrapper.clientWidth;
    const height = els.highwayWrapper.clientHeight;
    if (width <= 0 || height <= 0) return;

    highwayState.width = width;
    highwayState.height = height;
    drawHighwayLines(width, height);

    els.vehicleLayer.innerHTML = "";
    highwayState.vehicles = [];

    const innerLeft = 15;
    const innerWidth = Math.max(80, width - 30);
    const laneWidth = innerWidth / 2;
    const vehWidth = Math.max(34, Math.min(82, Math.round(laneWidth * 0.56)));
    const gap = Math.max(78, Math.round(vehWidth * 1.5));

    LANE_CONFIGS.forEach((laneCfg, laneIdx) => {
      const laneCenterX = innerLeft + laneWidth * (laneIdx + 0.5);
      const x = Math.round(laneCenterX - vehWidth / 2);
      let cursorY = laneIdx === 0 ? -40 : 30;

      laneCfg.types.forEach((typeKey) => {
        const tpl = VEHICLE_TEMPLATES[typeKey];
        if (!tpl) return;
        const vehHeight = Math.round(vehWidth * tpl.aspect);
        const div = document.createElement("div");
        div.className = "vehicle-item";
        div.style.width = `${vehWidth}px`;
        div.style.height = `${vehHeight}px`;
        div.innerHTML = tpl.svg;
        els.vehicleLayer.appendChild(div);

        highwayState.vehicles.push({
          el: div,
          laneIdx,
          dir: laneCfg.dir,
          rotateDeg: laneCfg.rotateDeg,
          baseSpeed: laneCfg.baseSpeed,
          x,
          y: cursorY,
          width: vehWidth,
          height: vehHeight,
          gap,
        });
        cursorY += vehHeight + gap;
      });
    });

    applyVehicleTransforms();
  }

  function stopHighwayAnimation() {
    if (highwayState.rafId !== null) {
      cancelAnimationFrame(highwayState.rafId);
      highwayState.rafId = null;
    }
    highwayState.lastTs = 0;
  }

  function tickHighway(ts) {
    if (state.stage !== 1) {
      stopHighwayAnimation();
      return;
    }

    if (!highwayState.lastTs) {
      highwayState.lastTs = ts;
    }
    const dt = Math.min(0.05, Math.max(0, (ts - highwayState.lastTs) / 1000));
    highwayState.lastTs = ts;

    if (!state.settings.isPaused && highwayState.vehicles.length > 0) {
      const H = highwayState.height;
      const mult = state.settings.speedMult;

      for (const v of highwayState.vehicles) {
        v.y += v.dir * v.baseSpeed * mult * dt;
      }

      // 화면 밖 차량을 같은 차선 끝 차량 뒤로 무한 루프 재배치
      for (let laneIdx = 0; laneIdx < LANE_CONFIGS.length; laneIdx++) {
        const laneVehicles = highwayState.vehicles.filter((v) => v.laneIdx === laneIdx);
        const dir = LANE_CONFIGS[laneIdx].dir;
        for (const v of laneVehicles) {
          if (dir === 1 && v.y > H + 110) {
            let minY = Infinity;
            for (const other of laneVehicles) {
              if (other !== v && other.y < minY) minY = other.y;
            }
            v.y = Math.min(-v.height - v.gap, minY - v.height - v.gap);
          } else if (dir === -1 && v.y + v.height < -110) {
            let maxBottom = -Infinity;
            for (const other of laneVehicles) {
              const bottom = other.y + other.height;
              if (other !== v && bottom > maxBottom) maxBottom = bottom;
            }
            v.y = Math.max(H + v.gap, maxBottom + v.gap);
          }
        }
      }

      applyVehicleTransforms();
    }

    highwayState.rafId = requestAnimationFrame(tickHighway);
  }

  function startHighwayIfIntro() {
    if (state.stage !== 1) return;
    if (!els.stageIntro || !els.highwayWrapper || !els.highwaySvg || !els.vehicleLayer) return;

    stopHighwayAnimation();
    requestAnimationFrame(() => {
      if (state.stage !== 1) return;
      buildHighwayScene();
      highwayState.lastTs = 0;
      highwayState.rafId = requestAnimationFrame(tickHighway);
    });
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

    if (stageNum !== 1) {
      stopHighwayAnimation();
    } else {
      startHighwayIfIntro();
    }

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
        state.view !== "settings" &&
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

    if (els.menuSettingsBtn) {
      els.menuSettingsBtn.classList.toggle(
        "active",
        state.stage === 3 && state.view === "settings"
      );
    }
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

  function renderSettingsView() {
    if (els.settingsThemeGroup) {
      els.settingsThemeGroup.querySelectorAll("[data-theme-mode]").forEach((btn) => {
        const active = btn.dataset.themeMode === state.settings.themeMode;
        btn.classList.toggle("active", active);
        btn.setAttribute("aria-pressed", String(active));
      });
    }
    if (els.settingsMotionGroup) {
      els.settingsMotionGroup.querySelectorAll("[data-motion-paused]").forEach((btn) => {
        const pausedVal = btn.dataset.motionPaused === "true";
        const active = pausedVal === state.settings.isPaused;
        btn.classList.toggle("active", active);
        btn.setAttribute("aria-pressed", String(active));
      });
    }
    if (els.settingsSpeedGroup) {
      els.settingsSpeedGroup.querySelectorAll("[data-speed-mult]").forEach((btn) => {
        const speedVal = Number(btn.dataset.speedMult);
        const active = speedVal === state.settings.speedMult;
        btn.classList.toggle("active", active);
        btn.setAttribute("aria-pressed", String(active));
      });
    }
    applyTheme();
  }

  function syncContentViews() {
    els.detailView.hidden = state.view !== "detail";
    els.searchView.hidden = state.view !== "search";
    els.speechView.hidden = state.view !== "speech";
    els.companyView.hidden = state.view !== "company";
    if (els.settingsView) {
      els.settingsView.hidden = state.view !== "settings";
    }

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
    } else if (state.view === "settings") {
      renderSettingsView();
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

  function openSettingsSection() {
    state.searchQuery = "";
    els.searchInput.value = "";
    els.searchClearBtn.hidden = true;
    state.view = "settings";
    state.lastNonSearchView = "settings";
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

    // 브랜드 / 인트로 / 설정 이동
    els.brandIntroBtn.addEventListener("click", () => setStage(1));
    els.menuBrandBtn.addEventListener("click", () => setStage(1));
    els.menuIntroBtn.addEventListener("click", () => setStage(1));
    if (els.menuSettingsBtn) {
      els.menuSettingsBtn.addEventListener("click", () => openSettingsSection());
    }

    // 설정 화면 인터랙션
    if (els.settingsThemeGroup) {
      els.settingsThemeGroup.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-theme-mode]");
        if (!btn) return;
        state.settings.themeMode = btn.dataset.themeMode;
        saveSettings();
        renderSettingsView();
      });
    }
    if (els.settingsMotionGroup) {
      els.settingsMotionGroup.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-motion-paused]");
        if (!btn) return;
        state.settings.isPaused = btn.dataset.motionPaused === "true";
        saveSettings();
        renderSettingsView();
      });
    }
    if (els.settingsSpeedGroup) {
      els.settingsSpeedGroup.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-speed-mult]");
        if (!btn) return;
        const speedNum = Number(btn.dataset.speedMult);
        if (VALID_SPEEDS.includes(speedNum)) {
          state.settings.speedMult = speedNum;
          saveSettings();
          renderSettingsView();
        }
      });
    }

    // 창 크기 변경 시 인트로 도로·차량 안전 재계산
    window.addEventListener("resize", () => {
      if (state.stage !== 1) return;
      if (highwayState.resizeRafId !== null) {
        cancelAnimationFrame(highwayState.resizeRafId);
      }
      highwayState.resizeRafId = requestAnimationFrame(() => {
        highwayState.resizeRafId = null;
        if (state.stage === 1) {
          buildHighwayScene();
        }
      });
    });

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
    state.settings = loadSettings();
    applyTheme();
    setInterval(() => applyTheme(), 30000);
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
