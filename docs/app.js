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
    weatherCache: "logiscope_weather_cache_v1",
  };

  const THEME_COLORS = {
    day: "#FACC15",
    dark: "#2C230C",
  };

  const VALID_SPEEDS = [0.5, 1, 1.75];
  const WEATHER_CACHE_TTL_MS = 30 * 60 * 1000;
  const WEATHER_LABELS = {
    clear: "맑음",
    partly: "구름 조금",
    cloudy: "흐림",
    rain: "비",
    snow: "눈",
    thunder: "천둥번개",
  };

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
      weatherEnabled: true,
      themeMode: "auto", // "auto" | "day" | "dark"
      isPaused: false,
      speedMult: 1,
    },
    weather: {
      condition: "clear",
      temp: 16,
      source: "fallback",
      statusText: "기본 맑음 16°C",
      updatedAt: 0,
    },
    isEvening: false,
    readIds: new Set(),
    starredIds: new Set(),
  };

  // DOM references
  const els = {
    themeColorMeta: document.getElementById("themeColorMeta"),
    stageIntro: document.getElementById("stageIntro"),
    sceneSvg: document.getElementById("scene-svg"),
    sceneDefs: document.getElementById("scene-defs"),
    layerCelestial: document.getElementById("layer-celestial"),
    layerClouds: document.getElementById("layer-clouds"),
    layerRoad: document.getElementById("layer-road"),
    layerBeams: document.getElementById("layer-beams"),
    layerShadows: document.getElementById("layer-shadows"),
    layerFar: document.getElementById("layer-far"),
    layerGantry: document.getElementById("layer-gantry"),
    layerNear: document.getElementById("layer-near"),
    layerHub: document.getElementById("layer-hub"),
    layerLightning: document.getElementById("layer-lightning"),
    layerPrecip: document.getElementById("layer-precip"),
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
    settingsWeatherGroup: document.getElementById("settingsWeatherGroup"),
    settingsWeatherStatus: document.getElementById("settingsWeatherStatus"),
    settingsWeatherRefreshBtn: document.getElementById("settingsWeatherRefreshBtn"),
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
      weatherEnabled: true,
      themeMode: "auto",
      isPaused: prefersReduced,
      speedMult: 1,
    };
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.settings);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return defaults;
      const weatherEnabled =
        typeof parsed.weatherEnabled === "boolean" ? parsed.weatherEnabled : true;
      const themeMode = ["auto", "day", "dark"].includes(parsed.themeMode)
        ? parsed.themeMode
        : "auto";
      const isPaused =
        typeof parsed.isPaused === "boolean" ? parsed.isPaused : defaults.isPaused;
      const speedNum = Number(parsed.speedMult);
      const speedMult = VALID_SPEEDS.includes(speedNum) ? speedNum : 1;
      return { weatherEnabled, themeMode, isPaused, speedMult };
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

  // ==================== Moon Phase & Open-Meteo Weather ====================
  function getMoonPhaseInfo(dateObj = new Date()) {
    const synodicMonth = 29.530588853;
    const refNewMoonUtc = Date.UTC(2000, 0, 6, 18, 14, 0);
    const diffDays = (dateObj.getTime() - refNewMoonUtc) / 86400000;
    let phase = (diffDays % synodicMonth) / synodicMonth;
    if (phase < 0) phase += 1;
    const illum = (1 - Math.cos(2 * Math.PI * phase)) / 2;
    const illumPct = Math.round(illum * 100);

    let name = "보름달";
    if (illum < 0.04) name = "삭";
    else if (phase < 0.22) name = "초승달";
    else if (phase < 0.28) name = "상현달";
    else if (phase < 0.47) name = "차오르는 달";
    else if (phase < 0.53) name = "보름달";
    else if (phase < 0.72) name = "기우는 달";
    else if (phase < 0.78) name = "하현달";
    else name = "그믐달";

    return { phase, illum, illumPct, name };
  }

  function mapWmoToCondition(code) {
    const c = Number(code);
    if (c === 0 || c === 1) return "clear";
    if (c === 2) return "partly";
    if (c === 3 || c === 45 || c === 48) return "cloudy";
    if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82)) return "rain";
    if ((c >= 71 && c <= 77) || c === 85 || c === 86) return "snow";
    if (c >= 95) return "thunder";
    return "clear";
  }

  function normalizeCondition(cond) {
    if (cond === "fog") return "cloudy";
    return WEATHER_LABELS[cond] ? cond : "clear";
  }

  function updateWeatherStatusUi() {
    if (!els.settingsWeatherStatus) return;
    const moon = getMoonPhaseInfo(new Date());
    const moonText = `오늘 달 위상: ${moon.name} (${moon.illumPct}%)`;
    if (!state.settings.weatherEnabled) {
      els.settingsWeatherStatus.textContent = `날씨 연동 꺼짐 · 기본 맑음 16°C · ${moonText}`;
      return;
    }
    els.settingsWeatherStatus.textContent = `${state.weather.statusText} · ${moonText}`;
  }

  function readCachedWeather() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.weatherCache);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return null;
      if (Date.now() - Number(parsed.updatedAt || 0) >= WEATHER_CACHE_TTL_MS) {
        return null;
      }
      const condition = normalizeCondition(parsed.condition);
      const temp = Number.isFinite(Number(parsed.temp)) ? Math.round(Number(parsed.temp)) : 16;
      return {
        condition,
        temp,
        source: "live",
        statusText: `실시간 · ${WEATHER_LABELS[condition]} ${temp}°C`,
        updatedAt: Number(parsed.updatedAt),
      };
    } catch {
      return null;
    }
  }

  function writeCachedWeather(condition, temp) {
    try {
      localStorage.setItem(
        STORAGE_KEYS.weatherCache,
        JSON.stringify({
          condition: normalizeCondition(condition),
          temp: Math.round(Number(temp)),
          updatedAt: Date.now(),
        })
      );
    } catch {
      // ignore storage errors
    }
  }

  function setFallbackWeather(reasonLabel) {
    state.weather = {
      condition: "clear",
      temp: 16,
      source: "fallback",
      statusText: `${reasonLabel} · 기본 맑음 16°C`,
      updatedAt: Date.now(),
    };
    updateWeatherStatusUi();
    if (state.stage === 1) {
      rebuildWeatherLayers();
    }
  }

  function fetchOpenMeteoWeather(forceRefresh = false) {
    if (!state.settings.weatherEnabled) {
      setFallbackWeather("연동 꺼짐");
      return;
    }

    if (!forceRefresh) {
      const cached = readCachedWeather();
      if (cached) {
        state.weather = cached;
        updateWeatherStatusUi();
        if (state.stage === 1) rebuildWeatherLayers();
        return;
      }
    }

    if (!navigator.geolocation) {
      setFallbackWeather("위치 미지원");
      return;
    }

    if (els.settingsWeatherStatus && forceRefresh) {
      const moon = getMoonPhaseInfo(new Date());
      els.settingsWeatherStatus.textContent = `내 위치 날씨 조회 중... · 오늘 달 위상: ${moon.name} (${moon.illumPct}%)`;
    }

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const lat = pos.coords.latitude.toFixed(4);
          const lon = pos.coords.longitude.toFixed(4);
          const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code&timezone=auto`;
          const controller = typeof AbortController === "function" ? new AbortController() : null;
          const timer = controller ? setTimeout(() => controller.abort(), 6500) : null;
          const res = await fetch(url, {
            cache: "no-store",
            signal: controller ? controller.signal : undefined,
          });
          if (timer) clearTimeout(timer);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const data = await res.json();
          const cur = data?.current || {};
          const condition = mapWmoToCondition(cur.weather_code);
          const temp = Number.isFinite(Number(cur.temperature_2m))
            ? Math.round(Number(cur.temperature_2m))
            : 16;

          writeCachedWeather(condition, temp);
          state.weather = {
            condition,
            temp,
            source: "live",
            statusText: `실시간 · ${WEATHER_LABELS[condition]} ${temp}°C`,
            updatedAt: Date.now(),
          };
          updateWeatherStatusUi();
          if (state.stage === 1) rebuildWeatherLayers();
        } catch {
          setFallbackWeather("날씨 조회 실패");
        }
      },
      (err) => {
        const reason =
          err && err.code === 1
            ? "위치 권한 차단됨"
            : err && err.code === 3
              ? "위치 조회 시간 초과"
              : "위치 확인 불가";
        setFallbackWeather(reason);
      },
      { enableHighAccuracy: false, timeout: 6500, maximumAge: 600000 }
    );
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
    const prevEvening = state.isEvening;
    const isEvening = computeIsEvening(state.settings.themeMode, now);
    state.isEvening = isEvening;

    document.documentElement.classList.toggle("is-evening", isEvening);
    document.body.classList.toggle("is-evening", isEvening);
    const themeAttr = isEvening ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", themeAttr);
    document.body.setAttribute("data-theme", themeAttr);
    document.documentElement.style.backgroundColor = isEvening
      ? THEME_COLORS.dark
      : THEME_COLORS.day;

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

    updateWeatherStatusUi();

    if (state.stage === 1 && sceneState.W > 0 && prevEvening !== isEvening) {
      syncSkyLayers(false);
    }
  }

  // ==================== 1-Point Perspective Intro Scene ====================
  const SVG_NS = "http://www.w3.org/2000/svg";

  function svgEl(tag, attrs = {}, textContent = "") {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      node.setAttribute(k, String(v));
    }
    if (textContent) node.textContent = textContent;
    return node;
  }

  function pts(arr) {
    return arr.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  }

  const sceneState = {
    rafId: null,
    resizeRafId: null,
    lastTs: 0,
    W: 0,
    H: 0,
    isMobile: false,
    cx: 0,
    vpY: 0,
    focal: 1,
    camH: 2.3,
    zNear: 1.0,
    zFar: 13.5,
    gantryZ: 8.8,
    roadHalfW: 2.25,
    hubZNear: 2.97,
    hubZFar: 7.83,
    hubRightX: -4.7,
    hubLeftX: -8.5,
    hubCanopyReach: 0.62,
    apronZNear: 2.82,
    apronZFar: 7.98,
    vehicles: [],
    skySeq: 0,
    celestialSig: "",
    cloudsSig: "",
    precipSig: "",
    activeCelestial: null, // { group, motionEl, clipEl, sunRaysEl }
    cloudBatches: [], // [{ group, items }]
    activeCloudBatch: null,
    precipBatches: [], // [{ group, kind, items }]
    activePrecipBatch: null,
    sunAngle: 0,
    sunSpinSpeed: 6,
    lightningTimer: 2.4,
    lightningFlash: 0,
  };

  function projectWorld(wx, wy, wz) {
    const z = Math.max(0.25, wz);
    const s = sceneState.focal / z;
    return {
      x: sceneState.cx + wx * s,
      y: sceneState.vpY + (sceneState.camH - wy) * s,
      s,
    };
  }

  // 3D 1점 투시 박스 투영 헬퍼 (불투명 4톤 fill-opacity="1", 옆면·윗면·전/후면 항상 투영)
  function polyStr(points, attrs) {
    return `<polygon points="${pts(points)}" ${attrs} />`;
  }

  function quad3D(p1, p2, p3, p4, attrs) {
    return polyStr([projectWorld(p1[0], p1[1], p1[2]), projectWorld(p2[0], p2[1], p2[2]), projectWorld(p3[0], p3[1], p3[2]), projectWorld(p4[0], p4[1], p4[2])], attrs);
  }

  function line3D(p1, p2, attrs) {
    const a = projectWorld(p1[0], p1[1], p1[2]);
    const b = projectWorld(p2[0], p2[1], p2[2]);
    return `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" ${attrs} />`;
  }

  function boxStr(x0, x1, y0, y1, z0, z1, opts = {}) {
    const sw = opts.strokeWidth || 1.6;
    const frontCls = opts.frontClass || "tone-surface";
    const sideCls = opts.sideClass || "tone-shade";
    const topCls = opts.topClass || "tone-surface";
    const xCenter = (x0 + x1) * 0.5;
    let out = "";

    // 1. 측면 (+X 또는 -X: 좌측 차선은 +X 내측면, 우측 차선은 -X 내측면 노출)
    const sideX = xCenter < 0 ? x1 : x0;
    out += quad3D(
      [sideX, y0, z0],
      [sideX, y0, z1],
      [sideX, y1, z1],
      [sideX, y1, z0],
      `class="${sideCls}" fill-opacity="1" stroke="var(--stroke-color)" stroke-width="${sw}"`
    );

    // 2. 상단 루프면 (카메라 높이 camH 아래에 있을 때 항상 표시)
    if (y1 < sceneState.camH - 0.05) {
      out += quad3D(
        [x0, y1, z0],
        [x1, y1, z0],
        [x1, y1, z1],
        [x0, y1, z1],
        `class="${topCls}" fill-opacity="1" stroke="var(--stroke-color)" stroke-width="${sw}"`
      );
    }

    // 3. 카메라를 향한 근접 단면 (z = z0: 다가오는 차는 정면, 멀어지는 차는 후면)
    out += quad3D(
      [x0, y0, z0],
      [x1, y0, z0],
      [x1, y1, z0],
      [x0, y1, z0],
      `class="${frontCls}" fill-opacity="1" stroke="var(--stroke-color)" stroke-width="${sw}"`
    );

    return out;
  }

  function sideWheelStr(sideX, zCenter, radiusZ, wheelH, sw) {
    return quad3D(
      [sideX, 0, zCenter - radiusZ],
      [sideX, 0, zCenter + radiusZ],
      [sideX, wheelH, zCenter + radiusZ],
      [sideX, wheelH, zCenter - radiusZ],
      `fill="var(--stroke-color)" fill-opacity="1" stroke="var(--stroke-color)" stroke-width="${sw}"`
    );
  }

  // 5종 3D 입체 4톤 차량 렌더링 (정면/후면 + 측면 차체·창문·휠 + 루프 모두 투영, 부분 클리핑 없이 원래 비율 유지)
  function buildVehicle3DStr(v) {
    const z0 = v.z;
    const scaleM = sceneState.isMobile ? 0.78 : 1.0;
    const sw = Math.max(1.0, Math.min(2.0, (sceneState.focal / z0) * 0.016));
    const swThin = Math.max(0.8, sw * 0.72);
    const sideSign = v.laneX < 0 ? 1 : -1; // 좌측 차선: +X면, 우측 차선: -X면
    let out = "";

    if (v.type === "frontTruck") {
      const hw = 0.44 * scaleM;
      const x0 = v.laneX - hw;
      const x1 = v.laneX + hw;
      const sideX = sideSign > 0 ? x1 : x0;
      const zCabEnd = z0 + 0.40 * scaleM;
      const zRear = z0 + 1.36 * scaleM;

      // 타이어 (전면 좌/우 + 측면 전/후 휠)
      out += quad3D([x0 + 0.02, 0, z0], [x0 + hw * 0.34, 0, z0], [x0 + hw * 0.34, 0.24 * scaleM, z0], [x0 + 0.02, 0.24 * scaleM, z0], `fill="#111111" fill-opacity="1"`);
      out += quad3D([x1 - hw * 0.34, 0, z0], [x1 - 0.02, 0, z0], [x1 - 0.02, 0.24 * scaleM, z0], [x1 - hw * 0.34, 0.24 * scaleM, z0], `fill="#111111" fill-opacity="1"`);

      // 뒤쪽 화물 적재함 3D 박스 (더 높고 길며 측면 휠·리브 포함)
      out += boxStr(x0 - 0.03 * scaleM, x1 + 0.03 * scaleM, 0.26 * scaleM, 1.38 * scaleM, zCabEnd, zRear, {
        frontClass: "tone-surface",
        sideClass: "tone-shade",
        topClass: "tone-surface",
        strokeWidth: sw,
      });
      // 적재함 측면 패널 세로 리브
      const boxSideX = sideSign > 0 ? x1 + 0.03 * scaleM : x0 - 0.03 * scaleM;
      for (let i = 1; i <= 3; i++) {
        const zr = zCabEnd + ((zRear - zCabEnd) * i) / 4;
        out += line3D([boxSideX, 0.30 * scaleM, zr], [boxSideX, 1.34 * scaleM, zr], `stroke="#111111" stroke-width="${swThin}"`);
      }
      // 적재함 상단 냉동기 3D 박스
      out += boxStr(v.laneX - hw * 0.52, v.laneX + hw * 0.52, 1.38 * scaleM, 1.54 * scaleM, zCabEnd, zCabEnd + 0.26 * scaleM, {
        frontClass: "tone-deep",
        sideClass: "tone-deep",
        topClass: "tone-shade",
        strokeWidth: swThin,
      });

      // 앞쪽 운전석 캡 3D 박스
      out += boxStr(x0, x1, 0.22 * scaleM, 0.96 * scaleM, z0, zCabEnd, {
        frontClass: "tone-surface",
        sideClass: "tone-shade",
        topClass: "tone-surface",
        strokeWidth: sw,
      });

      // 측면 휠 (앞/뒤) & 측면 운전석 창문
      out += sideWheelStr(sideX, z0 + 0.22 * scaleM, 0.12 * scaleM, 0.24 * scaleM, swThin);
      out += sideWheelStr(boxSideX, zRear - 0.34 * scaleM, 0.14 * scaleM, 0.26 * scaleM, swThin);
      out += quad3D(
        [sideX, 0.56 * scaleM, z0 + 0.07 * scaleM],
        [sideX, 0.56 * scaleM, zCabEnd - 0.07 * scaleM],
        [sideX, 0.88 * scaleM, zCabEnd - 0.07 * scaleM],
        [sideX, 0.88 * scaleM, z0 + 0.07 * scaleM],
        `class="tone-window" fill-opacity="1" stroke="#111111" stroke-width="${swThin}"`
      );

      // 정면 앞유리 + 와이퍼 + 그릴 + 범퍼 + 사이드미러
      out += quad3D(
        [x0 + hw * 0.16, 0.56 * scaleM, z0],
        [x1 - hw * 0.16, 0.56 * scaleM, z0],
        [x1 - hw * 0.16, 0.88 * scaleM, z0],
        [x0 + hw * 0.16, 0.88 * scaleM, z0],
        `class="tone-window" fill-opacity="1" stroke="#111111" stroke-width="${swThin}"`
      );
      out += line3D([v.laneX - hw * 0.45, 0.58 * scaleM, z0], [v.laneX - hw * 0.12, 0.70 * scaleM, z0], `stroke="#111111" stroke-width="${swThin}"`);
      out += line3D([v.laneX + hw * 0.12, 0.58 * scaleM, z0], [v.laneX + hw * 0.45, 0.70 * scaleM, z0], `stroke="#111111" stroke-width="${swThin}"`);
      // 그릴
      out += quad3D(
        [v.laneX - hw * 0.50, 0.34 * scaleM, z0],
        [v.laneX + hw * 0.50, 0.34 * scaleM, z0],
        [v.laneX + hw * 0.50, 0.50 * scaleM, z0],
        [v.laneX - hw * 0.50, 0.50 * scaleM, z0],
        `class="tone-shade" fill-opacity="1" stroke="#111111" stroke-width="${swThin}"`
      );
      // 범퍼
      out += quad3D(
        [x0 - 0.02 * scaleM, 0.20 * scaleM, z0],
        [x1 + 0.02 * scaleM, 0.20 * scaleM, z0],
        [x1 + 0.02 * scaleM, 0.30 * scaleM, z0],
        [x0 - 0.02 * scaleM, 0.30 * scaleM, z0],
        `class="tone-deep" fill-opacity="1" stroke="#111111" stroke-width="${swThin}"`
      );
      // 사이드미러
      out += quad3D([x0 - 0.09 * scaleM, 0.62 * scaleM, z0], [x0, 0.62 * scaleM, z0], [x0, 0.80 * scaleM, z0], [x0 - 0.09 * scaleM, 0.80 * scaleM, z0], `class="tone-deep" fill-opacity="1" stroke="#111111" stroke-width="${swThin}"`);
      out += quad3D([x1, 0.62 * scaleM, z0], [x1 + 0.09 * scaleM, 0.62 * scaleM, z0], [x1 + 0.09 * scaleM, 0.80 * scaleM, z0], [x1, 0.80 * scaleM, z0], `class="tone-deep" fill-opacity="1" stroke="#111111" stroke-width="${swThin}"`);

      // 헤드라이트 + 다크 모드 평면 글로우 (0.40) + 렌즈 (1.0)
      const hlSpecs = [
        [x0 + hw * 0.08, x0 + hw * 0.34],
        [x1 - hw * 0.34, x1 - hw * 0.08],
      ];
      for (const [hx0, hx1] of hlSpecs) {
        out += quad3D([hx0, 0.33 * scaleM, z0], [hx1, 0.33 * scaleM, z0], [hx1, 0.45 * scaleM, z0], [hx0, 0.45 * scaleM, z0], `class="tone-window" fill-opacity="1" stroke="#111111" stroke-width="${swThin}"`);
        out += quad3D([hx0 - 0.04 * scaleM, 0.29 * scaleM, z0], [hx1 + 0.04 * scaleM, 0.29 * scaleM, z0], [hx1 + 0.04 * scaleM, 0.49 * scaleM, z0], [hx0 - 0.04 * scaleM, 0.49 * scaleM, z0], `class="dark-only" fill="#FFFBEB" fill-opacity="0.40"`);
        out += quad3D([hx0 + 0.01, 0.34 * scaleM, z0], [hx1 - 0.01, 0.34 * scaleM, z0], [hx1 - 0.01, 0.44 * scaleM, z0], [hx0 + 0.01, 0.44 * scaleM, z0], `class="dark-only" fill="#FFFBEB" fill-opacity="1"`);
      }
      return out;
    }

    if (v.type === "frontSedan") {
      const hw = 0.36 * scaleM;
      const x0 = v.laneX - hw;
      const x1 = v.laneX + hw;
      const sideX = sideSign > 0 ? x1 : x0;
      const zRear = z0 + 0.90 * scaleM;

      // 타이어
      out += quad3D([x0 + 0.02, 0, z0], [x0 + hw * 0.34, 0, z0], [x0 + hw * 0.34, 0.18 * scaleM, z0], [x0 + 0.02, 0.18 * scaleM, z0], `fill="#111111" fill-opacity="1"`);
      out += quad3D([x1 - hw * 0.34, 0, z0], [x1 - 0.02, 0, z0], [x1 - 0.02, 0.18 * scaleM, z0], [x1 - hw * 0.34, 0.18 * scaleM, z0], `fill="#111111" fill-opacity="1"`);

      // 하부 차체 3D 박스
      out += boxStr(x0, x1, 0.16 * scaleM, 0.48 * scaleM, z0, zRear, {
        frontClass: "tone-surface",
        sideClass: "tone-shade",
        topClass: "tone-surface",
        strokeWidth: sw,
      });
      // 상부 캐빈 3D 박스
      const cx0 = x0 + hw * 0.14;
      const cx1 = x1 - hw * 0.14;
      const cSideX = sideSign > 0 ? cx1 : cx0;
      out += boxStr(cx0, cx1, 0.48 * scaleM, 0.78 * scaleM, z0 + 0.28 * scaleM, zRear - 0.18 * scaleM, {
        frontClass: "tone-window",
        sideClass: "tone-window",
        topClass: "tone-shade",
        strokeWidth: sw,
      });

      // 측면 휠 & 도어 라인
      out += sideWheelStr(sideX, z0 + 0.22 * scaleM, 0.11 * scaleM, 0.20 * scaleM, swThin);
      out += sideWheelStr(sideX, zRear - 0.22 * scaleM, 0.11 * scaleM, 0.20 * scaleM, swThin);
      out += line3D([cSideX, 0.48 * scaleM, z0 + 0.56 * scaleM], [cSideX, 0.78 * scaleM, z0 + 0.56 * scaleM], `stroke="#111111" stroke-width="${swThin}"`);

      // 그릴 & 헤드라이트 + 글로우
      out += quad3D([v.laneX - hw * 0.40, 0.24 * scaleM, z0], [v.laneX + hw * 0.40, 0.24 * scaleM, z0], [v.laneX + hw * 0.40, 0.36 * scaleM, z0], [v.laneX - hw * 0.40, 0.36 * scaleM, z0], `class="tone-deep" fill-opacity="1" stroke="#111111" stroke-width="${swThin}"`);
      const hlSpecs = [
        [x0 + hw * 0.08, x0 + hw * 0.38],
        [x1 - hw * 0.38, x1 - hw * 0.08],
      ];
      for (const [hx0, hx1] of hlSpecs) {
        out += quad3D([hx0, 0.28 * scaleM, z0], [hx1, 0.28 * scaleM, z0], [hx1, 0.38 * scaleM, z0], [hx0, 0.38 * scaleM, z0], `class="tone-window" fill-opacity="1" stroke="#111111" stroke-width="${swThin}"`);
        out += quad3D([hx0 - 0.04 * scaleM, 0.24 * scaleM, z0], [hx1 + 0.04 * scaleM, 0.24 * scaleM, z0], [hx1 + 0.04 * scaleM, 0.42 * scaleM, z0], [hx0 - 0.04 * scaleM, 0.42 * scaleM, z0], `class="dark-only" fill="#FFFBEB" fill-opacity="0.40"`);
        out += quad3D([hx0 + 0.01, 0.29 * scaleM, z0], [hx1 - 0.01, 0.29 * scaleM, z0], [hx1 - 0.01, 0.37 * scaleM, z0], [hx0 + 0.01, 0.37 * scaleM, z0], `class="dark-only" fill="#FFFBEB" fill-opacity="1"`);
      }
      return out;
    }

    if (v.type === "rearTruck") {
      const hw = 0.44 * scaleM;
      const x0 = v.laneX - hw;
      const x1 = v.laneX + hw;
      const sideX = sideSign > 0 ? x1 : x0;
      const zBoxEnd = z0 + 0.98 * scaleM;
      const zFront = z0 + 1.36 * scaleM;

      // 앞쪽 운전석 캡 (멀리 있으므로 먼저 그림)
      out += boxStr(x0 + 0.03 * scaleM, x1 - 0.03 * scaleM, 0.22 * scaleM, 0.96 * scaleM, zBoxEnd, zFront, {
        frontClass: "tone-shade",
        sideClass: "tone-shade",
        topClass: "tone-surface",
        strokeWidth: sw,
      });

      // 후면 타이어
      out += quad3D([x0 + 0.02, 0, z0], [x0 + hw * 0.34, 0, z0], [x0 + hw * 0.34, 0.24 * scaleM, z0], [x0 + 0.02, 0.24 * scaleM, z0], `fill="#111111" fill-opacity="1"`);
      out += quad3D([x1 - hw * 0.34, 0, z0], [x1 - 0.02, 0, z0], [x1 - 0.02, 0.24 * scaleM, z0], [x1 - hw * 0.34, 0.24 * scaleM, z0], `fill="#111111" fill-opacity="1"`);

      // 뒤쪽 컨테이너 화물칸 3D 박스 (측면 + 루프 + 후면 도어)
      out += boxStr(x0, x1, 0.24 * scaleM, 1.38 * scaleM, z0, zBoxEnd, {
        frontClass: "tone-surface",
        sideClass: "tone-shade",
        topClass: "tone-surface",
        strokeWidth: sw,
      });
      // 측면 패널 리브 & 휠 (앞/뒤)
      for (let i = 1; i <= 3; i++) {
        const zr = z0 + ((zBoxEnd - z0) * i) / 4;
        out += line3D([sideX, 0.28 * scaleM, zr], [sideX, 1.34 * scaleM, zr], `stroke="#111111" stroke-width="${swThin}"`);
      }
      out += sideWheelStr(sideX, z0 + 0.32 * scaleM, 0.14 * scaleM, 0.26 * scaleM, swThin);
      out += sideWheelStr(sideSign > 0 ? x1 - 0.03 * scaleM : x0 + 0.03 * scaleM, zFront - 0.22 * scaleM, 0.12 * scaleM, 0.24 * scaleM, swThin);

      // 후면 컨테이너 양문 + 잠금봉 4개 + 범퍼
      out += quad3D([x0 + hw * 0.10, 0.34 * scaleM, z0], [v.laneX - 0.01, 0.34 * scaleM, z0], [v.laneX - 0.01, 1.30 * scaleM, z0], [x0 + hw * 0.10, 1.30 * scaleM, z0], `class="tone-shade" fill-opacity="1" stroke="#111111" stroke-width="${swThin}"`);
      out += quad3D([v.laneX + 0.01, 0.34 * scaleM, z0], [x1 - hw * 0.10, 0.34 * scaleM, z0], [x1 - hw * 0.10, 1.30 * scaleM, z0], [v.laneX + 0.01, 1.30 * scaleM, z0], `class="tone-shade" fill-opacity="1" stroke="#111111" stroke-width="${swThin}"`);
      for (const lx of [x0 + hw * 0.36, x0 + hw * 0.68, x1 - hw * 0.68, x1 - hw * 0.36]) {
        out += line3D([lx, 0.34 * scaleM, z0], [lx, 1.30 * scaleM, z0], `stroke="#111111" stroke-width="${swThin}"`);
      }
      out += quad3D([x0, 0.22 * scaleM, z0], [x1, 0.22 * scaleM, z0], [x1, 0.32 * scaleM, z0], [x0, 0.32 * scaleM, z0], `class="tone-deep" fill-opacity="1" stroke="#111111" stroke-width="${swThin}"`);

      // 후미등 + 다크 모드 빨간 LED 코어(#FF2E2E) + 평면 할로(0.65)
      const tlSpecs = [
        [x0 + hw * 0.08, x0 + hw * 0.36],
        [x1 - hw * 0.36, x1 - hw * 0.08],
      ];
      for (const [tx0, tx1] of tlSpecs) {
        out += quad3D([tx0, 0.24 * scaleM, z0], [tx1, 0.24 * scaleM, z0], [tx1, 0.31 * scaleM, z0], [tx0, 0.31 * scaleM, z0], `class="tone-deep" fill-opacity="1" stroke="var(--stroke-color)" stroke-width="${swThin}"`);
        out += quad3D([tx0 - 0.05 * scaleM, 0.19 * scaleM, z0], [tx1 + 0.05 * scaleM, 0.19 * scaleM, z0], [tx1 + 0.05 * scaleM, 0.36 * scaleM, z0], [tx0 - 0.05 * scaleM, 0.36 * scaleM, z0], `class="dark-only" fill="#FF2E2E" fill-opacity="0.65"`);
        out += quad3D([tx0 + 0.01, 0.25 * scaleM, z0], [tx1 - 0.01, 0.25 * scaleM, z0], [tx1 - 0.01, 0.30 * scaleM, z0], [tx0 + 0.01, 0.30 * scaleM, z0], `class="dark-only" fill="#FF2E2E" fill-opacity="1"`);
      }
      return out;
    }

    if (v.type === "rearVan") {
      const hw = 0.38 * scaleM;
      const x0 = v.laneX - hw;
      const x1 = v.laneX + hw;
      const sideX = sideSign > 0 ? x1 : x0;
      const zFront = z0 + 0.96 * scaleM;

      // 후면 타이어
      out += quad3D([x0 + 0.02, 0, z0], [x0 + hw * 0.34, 0, z0], [x0 + hw * 0.34, 0.20 * scaleM, z0], [x0 + 0.02, 0.20 * scaleM, z0], `fill="#111111" fill-opacity="1"`);
      out += quad3D([x1 - hw * 0.34, 0, z0], [x1 - 0.02, 0, z0], [x1 - 0.02, 0.20 * scaleM, z0], [x1 - hw * 0.34, 0.20 * scaleM, z0], `fill="#111111" fill-opacity="1"`);

      // 밴 본체 3D 박스
      out += boxStr(x0, x1, 0.18 * scaleM, 0.96 * scaleM, z0, zFront, {
        frontClass: "tone-surface",
        sideClass: "tone-shade",
        topClass: "tone-surface",
        strokeWidth: sw,
      });
      // 측면 창문 & 휠
      out += quad3D([sideX, 0.54 * scaleM, z0 + 0.12 * scaleM], [sideX, 0.54 * scaleM, zFront - 0.16 * scaleM], [sideX, 0.86 * scaleM, zFront - 0.16 * scaleM], [sideX, 0.86 * scaleM, z0 + 0.12 * scaleM], `class="tone-window" fill-opacity="1" stroke="#111111" stroke-width="${swThin}"`);
      out += line3D([sideX, 0.54 * scaleM, z0 + 0.62 * scaleM], [sideX, 0.86 * scaleM, z0 + 0.62 * scaleM], `stroke="#111111" stroke-width="${swThin}"`);
      out += sideWheelStr(sideX, z0 + 0.24 * scaleM, 0.12 * scaleM, 0.22 * scaleM, swThin);
      out += sideWheelStr(sideX, zFront - 0.24 * scaleM, 0.12 * scaleM, 0.22 * scaleM, swThin);

      // 뒷유리 + 번호판 + 범퍼 + 세로 후미등
      out += quad3D([x0 + hw * 0.16, 0.56 * scaleM, z0], [x1 - hw * 0.16, 0.56 * scaleM, z0], [x1 - hw * 0.16, 0.86 * scaleM, z0], [x0 + hw * 0.16, 0.86 * scaleM, z0], `class="tone-window" fill-opacity="1" stroke="#111111" stroke-width="${swThin}"`);
      out += quad3D([v.laneX - hw * 0.30, 0.32 * scaleM, z0], [v.laneX + hw * 0.30, 0.32 * scaleM, z0], [v.laneX + hw * 0.30, 0.44 * scaleM, z0], [v.laneX - hw * 0.30, 0.44 * scaleM, z0], `class="tone-shade" fill-opacity="1" stroke="#111111" stroke-width="${swThin}"`);
      out += quad3D([x0, 0.18 * scaleM, z0], [x1, 0.18 * scaleM, z0], [x1, 0.27 * scaleM, z0], [x0, 0.27 * scaleM, z0], `class="tone-deep" fill-opacity="1" stroke="#111111" stroke-width="${swThin}"`);

      const tlSpecs = [
        [x0 + hw * 0.08, x0 + hw * 0.26],
        [x1 - hw * 0.26, x1 - hw * 0.08],
      ];
      for (const [tx0, tx1] of tlSpecs) {
        out += quad3D([tx0, 0.30 * scaleM, z0], [tx1, 0.30 * scaleM, z0], [tx1, 0.52 * scaleM, z0], [tx0, 0.52 * scaleM, z0], `class="tone-deep" fill-opacity="1" stroke="var(--stroke-color)" stroke-width="${swThin}"`);
        out += quad3D([tx0 - 0.05 * scaleM, 0.25 * scaleM, z0], [tx1 + 0.05 * scaleM, 0.25 * scaleM, z0], [tx1 + 0.05 * scaleM, 0.57 * scaleM, z0], [tx0 - 0.05 * scaleM, 0.57 * scaleM, z0], `class="dark-only" fill="#FF2E2E" fill-opacity="0.65"`);
        out += quad3D([tx0 + 0.01, 0.31 * scaleM, z0], [tx1 - 0.01, 0.31 * scaleM, z0], [tx1 - 0.01, 0.51 * scaleM, z0], [tx0 + 0.01, 0.51 * scaleM, z0], `class="dark-only" fill="#FF2E2E" fill-opacity="1"`);
      }
      return out;
    }

    // rearSedan
    const hw = 0.36 * scaleM;
    const x0 = v.laneX - hw;
    const x1 = v.laneX + hw;
    const sideX = sideSign > 0 ? x1 : x0;
    const zFront = z0 + 0.90 * scaleM;

    out += quad3D([x0 + 0.02, 0, z0], [x0 + hw * 0.34, 0, z0], [x0 + hw * 0.34, 0.18 * scaleM, z0], [x0 + 0.02, 0.18 * scaleM, z0], `fill="#111111" fill-opacity="1"`);
    out += quad3D([x1 - hw * 0.34, 0, z0], [x1 - 0.02, 0, z0], [x1 - 0.02, 0.18 * scaleM, z0], [x1 - hw * 0.34, 0.18 * scaleM, z0], `fill="#111111" fill-opacity="1"`);

    // 하부 차체 3D 박스
    out += boxStr(x0, x1, 0.16 * scaleM, 0.48 * scaleM, z0, zFront, {
      frontClass: "tone-surface",
      sideClass: "tone-shade",
      topClass: "tone-surface",
      strokeWidth: sw,
    });
    // 상부 캐빈 3D 박스
    const cx0 = x0 + hw * 0.14;
    const cx1 = x1 - hw * 0.14;
    const cSideX = sideSign > 0 ? cx1 : cx0;
    out += boxStr(cx0, cx1, 0.48 * scaleM, 0.78 * scaleM, z0 + 0.20 * scaleM, zFront - 0.24 * scaleM, {
      frontClass: "tone-window",
      sideClass: "tone-window",
      topClass: "tone-shade",
      strokeWidth: sw,
    });

    // 측면 휠 & 도어 라인
    out += sideWheelStr(sideX, z0 + 0.22 * scaleM, 0.11 * scaleM, 0.20 * scaleM, swThin);
    out += sideWheelStr(sideX, zFront - 0.22 * scaleM, 0.11 * scaleM, 0.20 * scaleM, swThin);
    out += line3D([cSideX, 0.48 * scaleM, z0 + 0.50 * scaleM], [cSideX, 0.78 * scaleM, z0 + 0.50 * scaleM], `stroke="#111111" stroke-width="${swThin}"`);

    // 후면 번호판 + 빨간 LED 후미등(#FF2E2E) & 할로(0.65)
    out += quad3D([v.laneX - hw * 0.26, 0.24 * scaleM, z0], [v.laneX + hw * 0.26, 0.24 * scaleM, z0], [v.laneX + hw * 0.26, 0.34 * scaleM, z0], [v.laneX - hw * 0.26, 0.34 * scaleM, z0], `class="tone-shade" fill-opacity="1" stroke="var(--stroke-color)" stroke-width="${swThin}"`);
    const tlSpecs = [
      [x0 + hw * 0.08, x0 + hw * 0.38],
      [x1 - hw * 0.38, x1 - hw * 0.08],
    ];
    for (const [tx0, tx1] of tlSpecs) {
      out += quad3D([tx0, 0.30 * scaleM, z0], [tx1, 0.30 * scaleM, z0], [tx1, 0.40 * scaleM, z0], [tx0, 0.40 * scaleM, z0], `class="tone-deep" fill-opacity="1" stroke="var(--stroke-color)" stroke-width="${swThin}"`);
      out += quad3D([tx0 - 0.05 * scaleM, 0.25 * scaleM, z0], [tx1 + 0.05 * scaleM, 0.25 * scaleM, z0], [tx1 + 0.05 * scaleM, 0.45 * scaleM, z0], [tx0 - 0.05 * scaleM, 0.45 * scaleM, z0], `class="dark-only" fill="#FF2E2E" fill-opacity="0.65"`);
      out += quad3D([tx0 + 0.01, 0.31 * scaleM, z0], [tx1 - 0.01, 0.31 * scaleM, z0], [tx1 - 0.01, 0.39 * scaleM, z0], [tx0 + 0.01, 0.39 * scaleM, z0], `class="dark-only" fill="#FF2E2E" fill-opacity="1"`);
    }
    return out;
  }

  function syncCelestialLayer(immediate = false) {
    if (!els.layerCelestial || !els.sceneDefs) return;
    const { W, H, isMobile } = sceneState;
    if (W <= 0 || H <= 0) return;

    const cond = state.settings.weatherEnabled ? state.weather.condition : "clear";
    const temp = state.settings.weatherEnabled ? state.weather.temp : 16;
    const isEvening = state.isEvening;
    const showBody = cond === "clear" || cond === "partly";
    const moon = getMoonPhaseInfo(new Date());
    const sig = `${isEvening ? "dark" : "day"}|${cond}|${Math.round(temp)}|${moon.name}|${moon.illumPct}|${W}x${H}`;

    if (!immediate && sig === sceneState.celestialSig) return;
    sceneState.celestialSig = sig;

    const hadPrevious = Boolean(sceneState.activeCelestial);

    // 기존 천체 퇴장 (즉시 모드가 아니면 아래로 지며 페이드아웃)
    if (sceneState.activeCelestial) {
      const prev = sceneState.activeCelestial;
      sceneState.activeCelestial = null;
      if (immediate) {
        prev.group.remove();
        if (prev.clipEl) prev.clipEl.remove();
      } else {
        prev.group.dataset.exiting = "1";
        prev.motionEl.classList.remove("is-entering");
        prev.motionEl.style.transitionDelay = "0s";
        prev.motionEl.classList.add("is-exiting");
        setTimeout(() => {
          prev.group.remove();
          if (prev.clipEl) prev.clipEl.remove();
        }, 780);
      }
    } else if (immediate) {
      els.layerCelestial.innerHTML = "";
      els.sceneDefs.innerHTML = "";
    }

    const celestialX = isMobile ? W * 0.80 : W * 0.82;
    const celestialY = isMobile ? H * 0.14 : H * 0.16;

    // 표시할 천체/별이 전혀 없는 경우(예: 흐림/비/눈/번개)
    const hasStars = isEvening && cond === "clear";
    if (!showBody && !hasStars) {
      return;
    }

    const seq = ++sceneState.skySeq;
    const outerGroup = svgEl("g", {
      transform: `translate(${celestialX.toFixed(1)}, ${celestialY.toFixed(1)})`,
      "data-sky-seq": String(seq),
    });
    const motionEl = svgEl("g", {
      class: immediate ? "sky-cel-motion" : "sky-cel-motion is-entering",
    });
    if (!immediate && hadPrevious) {
      motionEl.style.transitionDelay = "0.1s";
    }

    let clipEl = null;
    let sunRaysEl = null;

    if (!isEvening && showBody) {
      // --- 낮 천체: 기온 연동 4톤 해 (점선 없음, 로컬 원점 (0, 0) 기준) ---
      const clampedTemp = Math.max(-5, Math.min(35, temp));
      const tNorm = (clampedTemp + 5) / 40;
      const baseR = isMobile ? 16 : 22;
      const sunR = baseR + tNorm * (isMobile ? 14 : 20);
      const rayCount =
        clampedTemp < 5 ? 8 : clampedTemp < 15 ? 10 : clampedTemp < 25 ? 12 : 16;
      const rayLen = (isMobile ? 8 : 11) + tNorm * (isMobile ? 10 : 15);
      sceneState.sunSpinSpeed = 4 + tNorm * 14;

      sunRaysEl = svgEl("g", {
        transform: `rotate(${sceneState.sunAngle.toFixed(2)})`,
      });

      for (let i = 0; i < rayCount; i++) {
        const ang = (i / rayCount) * Math.PI * 2;
        const r1 = sunR + 5;
        const r2 = sunR + 5 + rayLen;
        sunRaysEl.appendChild(
          svgEl("line", {
            x1: (Math.cos(ang) * r1).toFixed(1),
            y1: (Math.sin(ang) * r1).toFixed(1),
            x2: (Math.cos(ang) * r2).toFixed(1),
            y2: (Math.sin(ang) * r2).toFixed(1),
            stroke: "var(--stroke-color)",
            "stroke-width": i % 2 === 0 ? "2.4" : "1.7",
          })
        );
      }
      motionEl.appendChild(sunRaysEl);

      motionEl.appendChild(
        svgEl("circle", {
          cx: "0",
          cy: "0",
          r: sunR.toFixed(1),
          class: "tone-surface",
          stroke: "var(--stroke-color)",
          "stroke-width": "2.4",
        })
      );
      motionEl.appendChild(
        svgEl("circle", {
          cx: "0",
          cy: "0",
          r: (sunR * 0.68).toFixed(1),
          class: "tone-shade",
          stroke: "var(--stroke-color)",
          "stroke-width": "1.3",
        })
      );
    } else if (isEvening) {
      // --- 다크 천체: 별 5개 + 실제 달 위상 (점선 없음, 로컬 원점 (0, 0) 기준) ---
      if (hasStars) {
        const starCoords = isMobile
          ? [
              [0.52, 0.08, 5, "star-twinkle"],
              [0.64, 0.19, 4, "star-twinkle-2"],
              [0.88, 0.07, 4.5, "star-twinkle-3"],
              [0.72, 0.09, 3.5, "star-twinkle"],
              [0.91, 0.22, 4, "star-twinkle-2"],
            ]
          : [
              [0.44, 0.10, 5.5, "star-twinkle"],
              [0.57, 0.18, 4.5, "star-twinkle-2"],
              [0.70, 0.09, 5, "star-twinkle-3"],
              [0.90, 0.11, 4.5, "star-twinkle"],
              [0.93, 0.24, 5, "star-twinkle-2"],
            ];
        for (const [fx, fy, sz, cls] of starCoords) {
          const sx = W * fx - celestialX;
          const sy = H * fy - celestialY;
          const inner = sz * 0.28;
          const d = `M ${sx.toFixed(1)} ${(sy - sz).toFixed(1)} L ${(sx + inner).toFixed(1)} ${(sy - inner).toFixed(1)} L ${(sx + sz).toFixed(1)} ${sy.toFixed(1)} L ${(sx + inner).toFixed(1)} ${(sy + inner).toFixed(1)} L ${sx.toFixed(1)} ${(sy + sz).toFixed(1)} L ${(sx - inner).toFixed(1)} ${(sy + inner).toFixed(1)} L ${(sx - sz).toFixed(1)} ${sy.toFixed(1)} L ${(sx - inner).toFixed(1)} ${(sy - inner).toFixed(1)} Z`;
          motionEl.appendChild(
            svgEl("path", {
              d,
              fill: "#FFFBEB",
              stroke: "var(--stroke-color)",
              "stroke-width": "1.1",
              class: cls,
            })
          );
        }
      }

      if (showBody) {
        const moonR = isMobile ? 22 : 28;
        if (moon.illum < 0.04) {
          // 삭: 점선 없는 얇은 실선 원만 은은하게 표시
          motionEl.appendChild(
            svgEl("circle", {
              cx: "0",
              cy: "0",
              r: moonR.toFixed(1),
              fill: "none",
              stroke: "var(--stroke-color)",
              "stroke-width": "1.5",
              "stroke-opacity": "0.28",
            })
          );
        } else {
          const clipId = `moon-lit-clip-${seq}`;
          clipEl = svgEl("clipPath", { id: clipId });

          const waxing = moon.phase <= 0.5;
          const rx = Math.abs(Math.cos(2 * Math.PI * moon.phase)) * moonR;
          const outerSweep = waxing ? 1 : 0;
          let innerSweep;
          if (waxing) {
            innerSweep = moon.phase < 0.25 ? 0 : 1;
          } else {
            innerSweep = moon.phase < 0.75 ? 1 : 0;
          }
          const litPathD = [
            `M 0 ${(-moonR).toFixed(1)}`,
            `A ${moonR} ${moonR} 0 0 ${outerSweep} 0 ${moonR.toFixed(1)}`,
            `A ${Math.max(0.5, rx).toFixed(2)} ${moonR} 0 0 ${innerSweep} 0 ${(-moonR).toFixed(1)}`,
            "Z",
          ].join(" ");

          clipEl.appendChild(svgEl("path", { d: litPathD }));
          els.sceneDefs.appendChild(clipEl);

          motionEl.appendChild(
            svgEl("circle", {
              cx: "0",
              cy: "0",
              r: moonR.toFixed(1),
              fill: "none",
              stroke: "var(--stroke-color)",
              "stroke-width": "1.2",
              "stroke-opacity": "0.22",
            })
          );

          const litGroup = svgEl("g", { "clip-path": `url(#${clipId})` });
          litGroup.appendChild(
            svgEl("circle", {
              cx: "0",
              cy: "0",
              r: moonR.toFixed(1),
              class: "tone-surface",
            })
          );
          litGroup.appendChild(
            svgEl("circle", {
              cx: (moonR * 0.28).toFixed(1),
              cy: (-moonR * 0.22).toFixed(1),
              r: (moonR * 0.19).toFixed(1),
              class: "tone-shade",
            })
          );
          litGroup.appendChild(
            svgEl("circle", {
              cx: (-moonR * 0.22).toFixed(1),
              cy: (moonR * 0.25).toFixed(1),
              r: (moonR * 0.15).toFixed(1),
              class: "tone-shade",
            })
          );
          litGroup.appendChild(
            svgEl("circle", {
              cx: (moonR * 0.12).toFixed(1),
              cy: (moonR * 0.34).toFixed(1),
              r: (moonR * 0.10).toFixed(1),
              class: "tone-shade",
            })
          );
          motionEl.appendChild(litGroup);

          motionEl.appendChild(
            svgEl("path", {
              d: litPathD,
              fill: "none",
              stroke: "var(--stroke-color)",
              "stroke-width": "2.2",
            })
          );
        }
      }
    }

    outerGroup.appendChild(motionEl);
    els.layerCelestial.appendChild(outerGroup);

    const entry = { group: outerGroup, motionEl, clipEl, sunRaysEl };
    sceneState.activeCelestial = entry;

    if (!immediate) {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (!outerGroup.isConnected || outerGroup.dataset.exiting === "1") return;
          motionEl.classList.remove("is-entering");
        });
      });
    }
  }

  function syncCloudsLayer(immediate = false) {
    if (!els.layerClouds) return;
    const { W, H, isMobile } = sceneState;
    if (W <= 0 || H <= 0) return;

    const cond = state.settings.weatherEnabled ? state.weather.condition : "clear";
    const sig = `${cond}|${W}x${H}`;
    if (!immediate && sig === sceneState.cloudsSig) return;
    sceneState.cloudsSig = sig;

    if (immediate) {
      els.layerClouds.innerHTML = "";
      sceneState.cloudBatches = [];
      sceneState.activeCloudBatch = null;
    } else if (sceneState.activeCloudBatch) {
      const prev = sceneState.activeCloudBatch;
      sceneState.activeCloudBatch = null;
      prev.group.dataset.exiting = "1";
      prev.group.classList.remove("is-entering");
      prev.group.classList.add("is-exiting");
      setTimeout(() => {
        prev.group.remove();
        sceneState.cloudBatches = sceneState.cloudBatches.filter((b) => b !== prev);
      }, 860);
    }

    if (cond === "clear") return;

    const seq = ++sceneState.skySeq;
    const batchGroup = svgEl("g", {
      class: immediate ? "sky-clouds-batch" : "sky-clouds-batch is-entering",
      "data-sky-seq": String(seq),
    });
    const items = [];
    const cloudCount = cond === "partly" ? 2 : cond === "cloudy" ? 4 : 5;

    for (let i = 0; i < cloudCount; i++) {
      const cw = (isMobile ? 96 : 145) + (i % 3) * 26;
      const ch = Math.round(cw * 0.34);
      const cx = ((i + 0.3) / cloudCount) * W;
      const cy = H * (0.07 + (i % 3) * 0.065);
      const speed = 7 + (i % 3) * 4;

      const g = svgEl("g", { transform: `translate(${cx.toFixed(1)}, ${cy.toFixed(1)})` });
      const d = `M 0 ${ch} H ${cw} V ${ch * 0.52} H ${cw * 0.82} V ${ch * 0.22} H ${cw * 0.56} V 0 H ${cw * 0.28} V ${ch * 0.32} H ${cw * 0.12} V ${ch * 0.55} H 0 Z`;
      g.appendChild(
        svgEl("path", {
          d,
          class: cond === "thunder" || cond === "rain" ? "tone-shade" : "tone-surface",
          stroke: "var(--stroke-color)",
          "stroke-width": "2",
        })
      );
      g.appendChild(
        svgEl("rect", {
          x: "2",
          y: (ch * 0.74).toFixed(1),
          width: (cw - 4).toFixed(1),
          height: (ch * 0.24).toFixed(1),
          class: cond === "thunder" ? "tone-deep" : "tone-shade",
        })
      );
      batchGroup.appendChild(g);
      items.push({ el: g, x: cx, y: cy, w: cw, speed });
    }

    els.layerClouds.appendChild(batchGroup);
    const batch = { group: batchGroup, items };
    sceneState.cloudBatches.push(batch);
    sceneState.activeCloudBatch = batch;

    if (!immediate) {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (!batchGroup.isConnected || batchGroup.dataset.exiting === "1") return;
          batchGroup.classList.remove("is-entering");
        });
      });
    }
  }

  function syncPrecipLayer(immediate = false) {
    if (!els.layerPrecip || !els.layerLightning) return;
    const { W, H, isMobile } = sceneState;
    if (W <= 0 || H <= 0) return;

    const cond = state.settings.weatherEnabled ? state.weather.condition : "clear";
    const kind =
      cond === "rain" || cond === "thunder" ? "rain" : cond === "snow" ? "snow" : "none";
    const sig = `${cond}|${W}x${H}`;
    if (!immediate && sig === sceneState.precipSig) return;
    sceneState.precipSig = sig;

    if (cond !== "thunder") {
      els.layerLightning.innerHTML = "";
      sceneState.lightningFlash = 0;
    }

    if (immediate) {
      els.layerPrecip.innerHTML = "";
      sceneState.precipBatches = [];
      sceneState.activePrecipBatch = null;
    } else if (sceneState.activePrecipBatch) {
      const prev = sceneState.activePrecipBatch;
      sceneState.activePrecipBatch = null;
      prev.group.dataset.exiting = "1";
      prev.group.classList.remove("is-entering-rain", "is-entering-snow");
      prev.group.classList.add("is-exiting");
      setTimeout(() => {
        prev.group.remove();
        sceneState.precipBatches = sceneState.precipBatches.filter((b) => b !== prev);
      }, 880);
    }

    if (kind === "none") return;

    const seq = ++sceneState.skySeq;
    const instantDist = immediate || state.settings.isPaused;
    const enterCls =
      instantDist
        ? "sky-precip-batch"
        : kind === "rain"
          ? "sky-precip-batch is-entering-rain"
          : "sky-precip-batch is-entering-snow";
    const batchGroup = svgEl("g", {
      class: enterCls,
      "data-sky-seq": String(seq),
    });
    const items = [];

    if (kind === "rain") {
      const count = isMobile ? 24 : 34;
      for (let i = 0; i < count; i++) {
        const x = Math.random() * (W + 60);
        // 전환 입장 시 위쪽 구간(-0.55H ~ +0.35H)에서 쏟아져 내려옴
        const y = instantDist
          ? Math.random() * H
          : -0.55 * H + Math.random() * (0.9 * H);
        const len = 14 + Math.random() * 14;
        const speed = 360 + Math.random() * 160;
        const line = svgEl("line", {
          x1: x.toFixed(1),
          y1: y.toFixed(1),
          x2: (x - len * 0.22).toFixed(1),
          y2: (y + len).toFixed(1),
          stroke: "var(--stroke-color)",
          "stroke-width": "1.3",
          "stroke-opacity": "0.58",
        });
        batchGroup.appendChild(line);
        items.push({ type: "rain", el: line, x, y, len, speed });
      }
    } else if (kind === "snow") {
      const count = isMobile ? 22 : 30;
      for (let i = 0; i < count; i++) {
        const x = Math.random() * W;
        const y = Math.random() * H;
        const r = 2.6 + Math.random() * 2.6;
        const speed = 38 + Math.random() * 32;
        const phase = Math.random() * Math.PI * 2;
        const c = svgEl("circle", {
          cx: x.toFixed(1),
          cy: y.toFixed(1),
          r: r.toFixed(1),
          class: "tone-surface",
          stroke: "var(--stroke-color)",
          "stroke-width": "1.2",
        });
        batchGroup.appendChild(c);
        items.push({ type: "snow", el: c, x, y, r, speed, phase });
      }
    }

    els.layerPrecip.appendChild(batchGroup);
    const batch = { group: batchGroup, kind, items };
    sceneState.precipBatches.push(batch);
    sceneState.activePrecipBatch = batch;

    if (!instantDist) {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (!batchGroup.isConnected || batchGroup.dataset.exiting === "1") return;
          batchGroup.classList.remove("is-entering-rain", "is-entering-snow");
        });
      });
    }
  }

  function syncSkyLayers(immediate = false) {
    syncCelestialLayer(immediate);
    syncCloudsLayer(immediate);
    syncPrecipLayer(immediate);
  }

  function rebuildWeatherLayers(immediate = false) {
    syncSkyLayers(immediate);
  }

  function renderRoadAndApron() {
    if (!els.layerRoad) return;
    els.layerRoad.innerHTML = "";
    const { zNear, zFar, roadHalfW, apronZNear, apronZFar } = sceneState;

    // 1. HUB 01 콘크리트 진입로(에이프런) — 도로 좌측 갓길과 연결 (차량 레이어 아래)
    const hubRightX = sceneState.hubRightX;
    const ap1 = projectWorld(hubRightX - 0.1, 0, apronZNear);
    const ap2 = projectWorld(-roadHalfW - 0.24, 0, apronZNear);
    const ap3 = projectWorld(-roadHalfW - 0.24, 0, apronZFar);
    const ap4 = projectWorld(hubRightX - 0.1, 0, apronZFar);
    els.layerRoad.appendChild(
      svgEl("polygon", {
        points: pts([ap1, ap2, ap3, ap4]),
        class: "tone-shade",
        stroke: "var(--stroke-color)",
        "stroke-width": "2",
      })
    );

    // 에이프런 점선 주차/베이 안내선
    const apronSpan = apronZFar - apronZNear;
    for (let i = 0; i < 3; i++) {
      const zBay = apronZNear + apronSpan * (0.2 + i * 0.3);
      const b1 = projectWorld(hubRightX + 0.12, 0, zBay);
      const b2 = projectWorld(-roadHalfW - 0.42, 0, zBay);
      els.layerRoad.appendChild(
        svgEl("line", {
          x1: b1.x.toFixed(1),
          y1: b1.y.toFixed(1),
          x2: b2.x.toFixed(1),
          y2: b2.y.toFixed(1),
          stroke: "var(--stroke-color)",
          "stroke-width": "1.5",
          "stroke-dasharray": "7 6",
          "stroke-opacity": "0.65",
        })
      );
    }

    // 2. 1점 투시 2차선 도로 사다리꼴 (지평선 가로선 없음!)
    const shoulderW = roadHalfW + 0.24;
    const rBL = projectWorld(-shoulderW, 0, zNear);
    const rBR = projectWorld(shoulderW, 0, zNear);
    const rTR = projectWorld(shoulderW, 0, zFar);
    const rTL = projectWorld(-shoulderW, 0, zFar);

    els.layerRoad.appendChild(
      svgEl("polygon", {
        points: pts([rBL, rBR, rTR, rTL]),
        class: "tone-bg",
        stroke: "var(--stroke-color)",
        "stroke-width": "2.4",
      })
    );

    // 안쪽 이중 실선 (좌/우)
    const innerOffsets = [-roadHalfW, -roadHalfW + 0.13, roadHalfW - 0.13, roadHalfW];
    for (const ox of innerOffsets) {
      const p1 = projectWorld(ox, 0, zNear);
      const p2 = projectWorld(ox, 0, zFar);
      els.layerRoad.appendChild(
        svgEl("line", {
          x1: p1.x.toFixed(1),
          y1: p1.y.toFixed(1),
          x2: p2.x.toFixed(1),
          y2: p2.y.toFixed(1),
          stroke: "var(--stroke-color)",
          "stroke-width": "1.8",
        })
      );
    }

    // 하단 진입 바
    const barL = projectWorld(-shoulderW, 0, zNear);
    const barR = projectWorld(shoulderW, 0, zNear);
    els.layerRoad.appendChild(
      svgEl("line", {
        x1: barL.x.toFixed(1),
        y1: barL.y.toFixed(1),
        x2: barR.x.toFixed(1),
        y2: barR.y.toFixed(1),
        stroke: "var(--stroke-color)",
        "stroke-width": "3",
      })
    );

    // 중앙 4톤 점선 막대 8개
    const dashCount = 8;
    for (let i = 0; i < dashCount; i++) {
      const t0 = i / dashCount;
      const z0 = zNear * Math.pow(zFar / zNear, t0 + 0.02);
      const z1 = zNear * Math.pow(zFar / zNear, t0 + 0.075);
      const halfDash = 0.065;
      const d1 = projectWorld(-halfDash, 0, z0);
      const d2 = projectWorld(halfDash, 0, z0);
      const d3 = projectWorld(halfDash, 0, z1);
      const d4 = projectWorld(-halfDash, 0, z1);
      els.layerRoad.appendChild(
        svgEl("polygon", {
          points: pts([d1, d2, d3, d4]),
          class: "tone-surface",
          stroke: "var(--stroke-color)",
          "stroke-width": "1.5",
        })
      );
    }
  }

  function renderHubCenter() {
    if (!els.layerHub) return;
    els.layerHub.innerHTML = "";

    const { hubRightX: xRight, hubLeftX: xLeft, hubZNear: zNearH, hubZFar: zFarH, hubCanopyReach, camH, isMobile } = sceneState;
    const roofRatio = isMobile ? 0.50 : 0.48;
    const wallH = camH * roofRatio;
    const parapetH = camH * (roofRatio + 0.05);
    const wSpan = xRight - xLeft;

    // 1. 바닥 그림자 (지면 y = 0에 밀착)
    const sh1 = projectWorld(xLeft - 0.22, 0, zNearH);
    const sh2 = projectWorld(xRight + 0.42, 0, zNearH);
    const sh3 = projectWorld(xRight + 0.42, 0, zFarH);
    const sh4 = projectWorld(xLeft - 0.22, 0, zFarH);
    els.layerHub.appendChild(
      svgEl("polygon", {
        points: pts([sh1, sh2, sh3, sh4]),
        fill: "#111111",
        "fill-opacity": "var(--shadow-opacity)",
      })
    );

    // 2. 우측 도크 면 (도로 방향, 1점 투시로 소실점 수렴)
    const rf1 = projectWorld(xRight, 0, zNearH);
    const rf2 = projectWorld(xRight, 0, zFarH);
    const rf3 = projectWorld(xRight, wallH, zFarH);
    const rf4 = projectWorld(xRight, wallH, zNearH);
    els.layerHub.appendChild(
      svgEl("polygon", {
        points: pts([rf1, rf2, rf3, rf4]),
        class: "tone-shade",
        stroke: "var(--stroke-color)",
        "stroke-width": "2.4",
      })
    );

    // 우측 3개 로딩 도크 셔터 + 다크 모드 에이프런 바닥 조명 누출 (#layer-beams, fill-opacity: 0.50) + 도크 경계 빨간 LED 마커
    const dockSpan = (zFarH - zNearH) / 3;
    const spillReach = isMobile ? 0.65 : 1.45;
    for (let i = 0; i < 3; i++) {
      const dz1 = zNearH + i * dockSpan + 0.18;
      const dz2 = zNearH + (i + 1) * dockSpan - 0.18;
      const dH = wallH * 0.54;
      const dp1 = projectWorld(xRight, 0, dz1);
      const dp2 = projectWorld(xRight, 0, dz2);
      const dp3 = projectWorld(xRight, dH, dz2);
      const dp4 = projectWorld(xRight, dH, dz1);

      if (els.layerBeams) {
        const sp1 = projectWorld(xRight, 0, dz1);
        const sp2 = projectWorld(xRight + spillReach, 0, dz1 - 0.08);
        const sp3 = projectWorld(xRight + spillReach, 0, dz2 + 0.08);
        const sp4 = projectWorld(xRight, 0, dz2);
        els.layerBeams.appendChild(
          svgEl("polygon", {
            points: pts([sp1, sp2, sp3, sp4]),
            fill: "#FFFBEB",
            "fill-opacity": "0.50",
            class: "static-beam",
          })
        );
      }

      // 도크/진입로 경계 포인트 빨간 LED 마커 (1점 투시선 위 은은한 0.60)
      const ledPos = projectWorld(xRight + 0.18, 0.04, (dz1 + dz2) * 0.5);
      els.layerHub.appendChild(
        svgEl("rect", {
          x: (ledPos.x - 2.2).toFixed(1),
          y: (ledPos.y - 2.2).toFixed(1),
          width: "4.4",
          height: "4.4",
          class: "dark-only dock-red-led",
        })
      );

      // 셔터 본체
      els.layerHub.appendChild(
        svgEl("polygon", {
          points: pts([dp1, dp2, dp3, dp4]),
          class: "tone-deep",
          stroke: "var(--stroke-color)",
          "stroke-width": "1.8",
        })
      );
      // 셔터 가로 슬랫
      for (let s = 1; s <= 3; s++) {
        const sy = (dH * s) / 4;
        const sl1 = projectWorld(xRight, sy, dz1);
        const sl2 = projectWorld(xRight, sy, dz2);
        els.layerHub.appendChild(
          svgEl("line", {
            x1: sl1.x.toFixed(1),
            y1: sl1.y.toFixed(1),
            x2: sl2.x.toFixed(1),
            y2: sl2.y.toFixed(1),
            stroke: "var(--stroke-color)",
            "stroke-width": "1.1",
          })
        );
      }
      // 다크 모드 도크 상단 조명 바
      const lampL = projectWorld(xRight, dH + 0.06, dz1 + 0.08);
      const lampR = projectWorld(xRight, dH + 0.06, dz2 - 0.08);
      els.layerHub.appendChild(
        svgEl("line", {
          x1: lampL.x.toFixed(1),
          y1: lampL.y.toFixed(1),
          x2: lampR.x.toFixed(1),
          y2: lampR.y.toFixed(1),
          stroke: "#FFFBEB",
          "stroke-width": "3.2",
          class: "dark-only",
        })
      );
    }

    // 경사 캐노피 (도로 좌측 갓길·차선과 충분히 이격)
    const cn1 = projectWorld(xRight, wallH * 0.68, zNearH + 0.06);
    const cn2 = projectWorld(xRight, wallH * 0.68, zFarH - 0.06);
    const cn3 = projectWorld(xRight + hubCanopyReach, wallH * 0.58, zFarH - 0.06);
    const cn4 = projectWorld(xRight + hubCanopyReach, wallH * 0.58, zNearH + 0.06);
    els.layerHub.appendChild(
      svgEl("polygon", {
        points: pts([cn1, cn2, cn3, cn4]),
        class: "tone-surface",
        stroke: "var(--stroke-color)",
        "stroke-width": "2",
      })
    );

    // 3. 지붕 + 파라펫 + 채광창 + 태양광 패널
    const roof1 = projectWorld(xLeft, wallH, zNearH);
    const roof2 = projectWorld(xRight, wallH, zNearH);
    const roof3 = projectWorld(xRight, wallH, zFarH);
    const roof4 = projectWorld(xLeft, wallH, zFarH);
    els.layerHub.appendChild(
      svgEl("polygon", {
        points: pts([roof1, roof2, roof3, roof4]),
        class: "tone-surface",
        stroke: "var(--stroke-color)",
        "stroke-width": "2.2",
      })
    );

    // 지붕 채광창 2개
    for (let i = 0; i < 2; i++) {
      const sz1 = zNearH + 0.45 + i * 1.15;
      const sz2 = sz1 + 0.72;
      const sk1 = projectWorld(xRight - wSpan * 0.38, wallH, sz1);
      const sk2 = projectWorld(xRight - wSpan * 0.12, wallH, sz1);
      const sk3 = projectWorld(xRight - wSpan * 0.12, wallH, sz2);
      const sk4 = projectWorld(xRight - wSpan * 0.38, wallH, sz2);
      els.layerHub.appendChild(
        svgEl("polygon", {
          points: pts([sk1, sk2, sk3, sk4]),
          class: "tone-window",
          stroke: "var(--stroke-color)",
          "stroke-width": "1.5",
        })
      );
    }

    // 태양광 패널 (좌측 지붕)
    const sol1 = projectWorld(xLeft + wSpan * 0.10, wallH, zNearH + 0.65);
    const sol2 = projectWorld(xRight - wSpan * 0.46, wallH, zNearH + 0.65);
    const sol3 = projectWorld(xRight - wSpan * 0.46, wallH, zFarH - 0.45);
    const sol4 = projectWorld(xLeft + wSpan * 0.10, wallH, zFarH - 0.45);
    els.layerHub.appendChild(
      svgEl("polygon", {
        points: pts([sol1, sol2, sol3, sol4]),
        class: "tone-deep",
        stroke: "var(--stroke-color)",
        "stroke-width": "1.5",
      })
    );

    // 4. 정면 벽 (화면 왼쪽 끝에서 잘리지 않게 프레임)
    const fw1 = projectWorld(xLeft, 0, zNearH);
    const fw2 = projectWorld(xRight, 0, zNearH);
    const fw3 = projectWorld(xRight, parapetH, zNearH);
    const fw4 = projectWorld(xLeft, parapetH, zNearH);
    els.layerHub.appendChild(
      svgEl("polygon", {
        points: pts([fw1, fw2, fw3, fw4]),
        class: "tone-surface",
        stroke: "var(--stroke-color)",
        "stroke-width": "2.6",
      })
    );

    // 파라펫 상단 띠
    const pp1 = projectWorld(xLeft, wallH, zNearH);
    const pp2 = projectWorld(xRight, wallH, zNearH);
    els.layerHub.appendChild(
      svgEl("line", {
        x1: pp1.x.toFixed(1),
        y1: pp1.y.toFixed(1),
        x2: pp2.x.toFixed(1),
        y2: pp2.y.toFixed(1),
        stroke: "var(--stroke-color)",
        "stroke-width": "1.8",
      })
    );

    // 수평 사무실 창문 스트립
    const winBot = wallH * 0.50;
    const winTop = wallH * 0.72;
    const win1 = projectWorld(xLeft + wSpan * 0.10, winBot, zNearH);
    const win2 = projectWorld(xRight - wSpan * 0.10, winBot, zNearH);
    const win3 = projectWorld(xRight - wSpan * 0.10, winTop, zNearH);
    const win4 = projectWorld(xLeft + wSpan * 0.10, winTop, zNearH);
    els.layerHub.appendChild(
      svgEl("polygon", {
        points: pts([win1, win2, win3, win4]),
        class: "tone-window",
        stroke: "var(--stroke-color)",
        "stroke-width": "1.8",
      })
    );
    // 창문 멀리언
    for (let m = 1; m <= 3; m++) {
      const mx = xLeft + wSpan * (0.10 + (0.80 * m) / 4);
      const m1 = projectWorld(mx, winBot, zNearH);
      const m2 = projectWorld(mx, winTop, zNearH);
      els.layerHub.appendChild(
        svgEl("line", {
          x1: m1.x.toFixed(1),
          y1: m1.y.toFixed(1),
          x2: m2.x.toFixed(1),
          y2: m2.y.toFixed(1),
          stroke: "var(--stroke-color)",
          "stroke-width": "1.4",
        })
      );
    }

    // 정면 출입문
    const dr1 = projectWorld(xRight - wSpan * 0.28, 0, zNearH);
    const dr2 = projectWorld(xRight - wSpan * 0.11, 0, zNearH);
    const dr3 = projectWorld(xRight - wSpan * 0.11, wallH * 0.36, zNearH);
    const dr4 = projectWorld(xRight - wSpan * 0.28, wallH * 0.36, zNearH);
    els.layerHub.appendChild(
      svgEl("polygon", {
        points: pts([dr1, dr2, dr3, dr4]),
        class: "tone-deep",
        stroke: "var(--stroke-color)",
        "stroke-width": "1.8",
      })
    );

    // HUB 01 스텐실 텍스트 (정면 벽 중앙에 온전히 표시, 낮 #111111 / 다크 #F8F4E6)
    const hubTextPos = projectWorld((xLeft + xRight) / 2, wallH * 0.86, zNearH);
    const hubFontSize = Math.max(10, Math.min(18, Math.round((fw2.x - fw1.x) * 0.11)));
    els.layerHub.appendChild(
      svgEl(
        "text",
        {
          x: hubTextPos.x.toFixed(1),
          y: hubTextPos.y.toFixed(1),
          fill: "var(--ink-color)",
          "font-family": "ui-monospace, Consolas, monospace",
          "font-size": hubFontSize,
          "font-weight": "900",
          "text-anchor": "middle",
          "letter-spacing": "0.06em",
        },
        "HUB 01"
      )
    );

    // 5. 옥상 코너 관제실 (roofH + 0.18) + 안테나 + 항공장애등 & 평면 할로(.beacon-halo, 0.62)
    const cxL = xRight - wSpan * 0.38;
    const cxR = xRight - wSpan * 0.06;
    const czN = zNearH + 0.12;
    const czF = zNearH + 1.05;
    const ctrlH = camH * (roofRatio + 0.18);

    // 관제실 우측 면
    const cs1 = projectWorld(cxR, parapetH, czN);
    const cs2 = projectWorld(cxR, parapetH, czF);
    const cs3 = projectWorld(cxR, ctrlH, czF);
    const cs4 = projectWorld(cxR, ctrlH, czN);
    els.layerHub.appendChild(
      svgEl("polygon", {
        points: pts([cs1, cs2, cs3, cs4]),
        class: "tone-shade",
        stroke: "var(--stroke-color)",
        "stroke-width": "2",
      })
    );

    // 관제실 정면
    const cf1 = projectWorld(cxL, parapetH, czN);
    const cf2 = projectWorld(cxR, parapetH, czN);
    const cf3 = projectWorld(cxR, ctrlH, czN);
    const cf4 = projectWorld(cxL, ctrlH, czN);
    els.layerHub.appendChild(
      svgEl("polygon", {
        points: pts([cf1, cf2, cf3, cf4]),
        class: "tone-surface",
        stroke: "var(--stroke-color)",
        "stroke-width": "2.2",
      })
    );

    // 관제실 창문
    const ctrlSpan = cxR - cxL;
    const cw1 = projectWorld(cxL + ctrlSpan * 0.14, parapetH + (ctrlH - parapetH) * 0.25, czN);
    const cw2 = projectWorld(cxR - ctrlSpan * 0.14, parapetH + (ctrlH - parapetH) * 0.25, czN);
    const cw3 = projectWorld(cxR - ctrlSpan * 0.14, ctrlH - (ctrlH - parapetH) * 0.22, czN);
    const cw4 = projectWorld(cxL + ctrlSpan * 0.14, ctrlH - (ctrlH - parapetH) * 0.22, czN);
    els.layerHub.appendChild(
      svgEl("polygon", {
        points: pts([cw1, cw2, cw3, cw4]),
        class: "tone-window",
        stroke: "var(--stroke-color)",
        "stroke-width": "1.6",
      })
    );

    // 안테나 마스트 & 옥상 빨간 항공장애등(.tower-beacon, #FF2E2E 코어 1.0 + 할로 0.45~0.72, 2.4s 점멸)
    const antBase = projectWorld(cxR - ctrlSpan * 0.24, ctrlH, czN + 0.15);
    const antTop = projectWorld(cxR - ctrlSpan * 0.24, ctrlH + camH * 0.12, czN + 0.15);
    els.layerHub.appendChild(
      svgEl("line", {
        x1: antBase.x.toFixed(1),
        y1: antBase.y.toFixed(1),
        x2: antTop.x.toFixed(1),
        y2: antTop.y.toFixed(1),
        stroke: "var(--stroke-color)",
        "stroke-width": "2",
      })
    );
    els.layerHub.appendChild(
      svgEl("circle", {
        cx: antTop.x.toFixed(1),
        cy: antTop.y.toFixed(1),
        r: "3.2",
        fill: "var(--stroke-color)",
      })
    );
    const beaconG = svgEl("g", { class: "tower-beacon dark-only" });
    beaconG.appendChild(
      svgEl("circle", {
        cx: antTop.x.toFixed(1),
        cy: antTop.y.toFixed(1),
        r: "10.5",
        class: "tower-beacon-halo",
      })
    );
    beaconG.appendChild(
      svgEl("circle", {
        cx: antTop.x.toFixed(1),
        cy: antTop.y.toFixed(1),
        r: "4.6",
        stroke: "var(--stroke-color)",
        "stroke-width": "1.1",
        class: "tower-beacon-core",
      })
    );
    els.layerHub.appendChild(beaconG);
  }

  function renderStreetlightsAndGantry() {
    if (!els.layerFar || !els.layerNear || !els.layerGantry || !els.layerBeams) return;
    els.layerGantry.innerHTML = "";
    // Remove previous static streetlights & static beams (vehicles are appended separately)
    els.layerFar.querySelectorAll(".static-prop").forEach((n) => n.remove());
    els.layerNear.querySelectorAll(".static-prop").forEach((n) => n.remove());
    els.layerBeams.querySelectorAll(".static-beam").forEach((n) => n.remove());

    const { roadHalfW, gantryZ, apronZFar, zNear, zFar } = sceneState;
    const poleX = roadHalfW + 0.55;
    const poleH = 2.45;
    // 갠트리(gantryZ=8.8)와 충분한 간격을 두고 배치
    const lampZList = [1.65, 2.95, 4.75, 6.85, 10.6];

    for (const lz of lampZList) {
      const targetLayer = lz > gantryZ ? els.layerFar : els.layerNear;
      const sides = [-1, 1];
      for (const side of sides) {
        // 좌측 가로등은 HUB 01 앞/본체/에이프런 구간을 모두 제외하고 HUB 01 뒤쪽 구간에만 배치
        if (side === -1 && lz <= apronZFar + 0.6) {
          continue;
        }
        // 갠트리(gantryZ)와 겹치지 않도록 버퍼 유지
        if (Math.abs(lz - gantryZ) < 1.1) {
          continue;
        }
        const bx = side * poleX;
        const armTipX = side * (roadHalfW - 0.25);
        const pBase = projectWorld(bx, 0, lz);
        const pTop = projectWorld(bx, poleH, lz);
        const pArm = projectWorld(armTipX, poleH + 0.08, lz);
        const sw = Math.max(1.2, Math.min(2.6, pBase.s * 0.018));

        const g = svgEl("g", { class: "static-prop", "data-z": lz.toFixed(2) });
        g.appendChild(
          svgEl("line", {
            x1: pBase.x.toFixed(1),
            y1: pBase.y.toFixed(1),
            x2: pTop.x.toFixed(1),
            y2: pTop.y.toFixed(1),
            stroke: "var(--stroke-color)",
            "stroke-width": sw.toFixed(1),
          })
        );
        g.appendChild(
          svgEl("line", {
            x1: pTop.x.toFixed(1),
            y1: pTop.y.toFixed(1),
            x2: pArm.x.toFixed(1),
            y2: pArm.y.toFixed(1),
            stroke: "var(--stroke-color)",
            "stroke-width": Math.max(1.1, sw * 0.85).toFixed(1),
          })
        );
        // 가로등 헤드 + 다크 모드 완전 불투명 램프(#FFFBEB) + 평면 할로(0.50)
        const lampR = Math.max(2.2, Math.min(4.8, pBase.s * 0.032));
        g.appendChild(
          svgEl("rect", {
            x: (pArm.x - lampR * 1.4).toFixed(1),
            y: (pArm.y - lampR * 0.6).toFixed(1),
            width: (lampR * 2.8).toFixed(1),
            height: (lampR * 1.2).toFixed(1),
            fill: "var(--stroke-color)",
          })
        );
        g.appendChild(
          svgEl("circle", {
            cx: pArm.x.toFixed(1),
            cy: (pArm.y + lampR * 0.5).toFixed(1),
            r: (lampR * 2.3).toFixed(1),
            fill: "#FFFBEB",
            "fill-opacity": "0.50",
            class: "dark-only",
          })
        );
        g.appendChild(
          svgEl("circle", {
            cx: pArm.x.toFixed(1),
            cy: (pArm.y + lampR * 0.5).toFixed(1),
            r: (lampR * 1.05).toFixed(1),
            fill: "#FFFBEB",
            "fill-opacity": "1",
            class: "dark-only",
          })
        );
        targetLayer.appendChild(g);

        // 다크 모드 가로등 바닥 불빛 빔 (#FFFBEB, 근경 0.48 -> 원경 0.34 감쇠)
        const distNorm = Math.max(0, Math.min(1, (lz - zNear) / (zFar - zNear)));
        const beamOpacity = (0.48 - distNorm * 0.14).toFixed(2);
        const beamL = projectWorld(armTipX - 0.82, 0, lz);
        const beamR = projectWorld(armTipX + 0.82, 0, lz);
        els.layerBeams.appendChild(
          svgEl("polygon", {
            points: pts([pArm, beamL, beamR]),
            fill: "#FFFBEB",
            "fill-opacity": beamOpacity,
            class: "static-beam",
          })
        );
      }
    }

    // --- 고가 하이패스 갠트리 (원래 시안 복원: 트러스 + 검은 직각 표지판 2개 + 중앙 원형 신호등, 트럭 통과 여유 확보) ---
    const gxL = -(roadHalfW + 0.52);
    const gxR = roadHalfW + 0.52;
    const gp = projectWorld(0, 0, gantryZ);
    const gpLeftEdge = projectWorld(gxL, 0, gantryZ);
    const gpRightEdge = projectWorld(gxR, 0, gantryZ);
    const gpRoadHalfW = roadHalfW * gp.s;

    const truckMaxPx = 1.6 * gp.s;
    const gBeamH = Math.max(5.5, Math.min(11, 0.14 * gp.s));
    const gSignW = Math.max(24, Math.min(62, gpRoadHalfW * 0.64));
    const gSignH = Math.max(11, Math.min(20, 0.28 * gp.s));
    const gHeight = Math.max(
      72,
      Math.min(195, Math.max(2.6 * gp.s, truckMaxPx + gBeamH + gSignH * 0.65 + 24))
    );
    const gTopY = gp.y - gHeight;
    const gBotY = gTopY + gBeamH;
    const gSignY = gTopY - gSignH * 0.35;
    const colW = Math.max(5, Math.min(11, 0.16 * gp.s));

    // 좌/우 기둥
    els.layerGantry.appendChild(
      svgEl("rect", {
        x: gpLeftEdge.x.toFixed(1),
        y: gTopY.toFixed(1),
        width: colW.toFixed(1),
        height: gHeight.toFixed(1),
        class: "tone-shade",
        stroke: "var(--stroke-color)",
        "stroke-width": "2.2",
      })
    );
    els.layerGantry.appendChild(
      svgEl("rect", {
        x: (gpRightEdge.x - colW).toFixed(1),
        y: gTopY.toFixed(1),
        width: colW.toFixed(1),
        height: gHeight.toFixed(1),
        class: "tone-shade",
        stroke: "var(--stroke-color)",
        "stroke-width": "2.2",
      })
    );

    // 상부 트러스 빔
    const beamX = gpLeftEdge.x;
    const beamW = gpRightEdge.x - gpLeftEdge.x;
    els.layerGantry.appendChild(
      svgEl("rect", {
        x: beamX.toFixed(1),
        y: gTopY.toFixed(1),
        width: beamW.toFixed(1),
        height: gBeamH.toFixed(1),
        class: "tone-surface",
        stroke: "var(--stroke-color)",
        "stroke-width": "2.2",
      })
    );

    // 트러스 지그재그 대각선
    const trussSteps = 10;
    for (let i = 0; i < trussSteps; i++) {
      const tx0 = beamX + (beamW * i) / trussSteps;
      const tx1 = beamX + (beamW * (i + 1)) / trussSteps;
      els.layerGantry.appendChild(
        svgEl("line", {
          x1: tx0.toFixed(1),
          y1: (i % 2 === 0 ? gBotY : gTopY).toFixed(1),
          x2: tx1.toFixed(1),
          y2: (i % 2 === 0 ? gTopY : gBotY).toFixed(1),
          stroke: "var(--stroke-color)",
          "stroke-width": "1.3",
        })
      );
    }

    // 원래 시안 표지판 2개 (검은 배경 + 2px 안쪽 밝은 테두리 + 중앙 원형 신호등 + 평면 할로)
    const gLeftX = sceneState.cx - gpRoadHalfW * 0.46;
    const gRightX = sceneState.cx + gpRoadHalfW * 0.46;
    const sigR = Math.max(1.8, Math.min(4.2, 0.085 * gp.s));
    const signSpecs = [
      { cx: gLeftX, sigClass: "signal-green dark-only", haloClass: "signal-green-halo dark-only" },
      { cx: gRightX, sigClass: "signal-amber dark-only", haloClass: "signal-amber-halo dark-only" },
    ];

    for (const s of signSpecs) {
      const sx = s.cx - gSignW / 2;
      const cy = gSignY + gSignH / 2;
      els.layerGantry.appendChild(
        svgEl("rect", {
          x: sx.toFixed(1),
          y: gSignY.toFixed(1),
          width: gSignW.toFixed(1),
          height: gSignH.toFixed(1),
          class: "svg-ink-fill",
          stroke: "var(--stroke-color)",
          "stroke-width": "1.6",
        })
      );
      els.layerGantry.appendChild(
        svgEl("rect", {
          x: (sx + 2).toFixed(1),
          y: (gSignY + 2).toFixed(1),
          width: Math.max(4, gSignW - 4).toFixed(1),
          height: Math.max(4, gSignH - 4).toFixed(1),
          fill: "none",
          stroke: "var(--window-fill)",
          "stroke-width": "1.3",
        })
      );
      // 낮 모드 기본 소등 원형 윤곽
      els.layerGantry.appendChild(
        svgEl("circle", {
          cx: s.cx.toFixed(1),
          cy: cy.toFixed(1),
          r: sigR.toFixed(2),
          fill: "var(--surface-deep)",
          "fill-opacity": "0.4",
        })
      );
      // 다크 모드 LED 평면 할로 (opacity: 0.52)
      els.layerGantry.appendChild(
        svgEl("circle", {
          cx: s.cx.toFixed(1),
          cy: cy.toFixed(1),
          r: (sigR * 2.0).toFixed(2),
          class: s.haloClass,
        })
      );
      // 다크 모드 점등 신호등
      els.layerGantry.appendChild(
        svgEl("circle", {
          cx: s.cx.toFixed(1),
          cy: cy.toFixed(1),
          r: sigR.toFixed(2),
          class: s.sigClass,
        })
      );
    }

    // 오버헤드 갠트리 양끝 빨간 경고 LED 마커 (#FF2E2E + 0.55 할로, 2.8s 점멸)
    const gantryEndXs = [beamX + colW * 0.5, beamX + beamW - colW * 0.5];
    for (const gx of gantryEndXs) {
      const gy = gTopY - 3.2;
      els.layerGantry.appendChild(
        svgEl("rect", {
          x: (gx - 5).toFixed(1),
          y: (gy - 4.5).toFixed(1),
          width: "10",
          height: "9",
          class: "dark-only gantry-red-halo",
        })
      );
      els.layerGantry.appendChild(
        svgEl("rect", {
          x: (gx - 2.4).toFixed(1),
          y: (gy - 2.2).toFixed(1),
          width: "4.8",
          height: "4.4",
          class: "dark-only gantry-red-core",
        })
      );
    }
  }

  function initPerspectiveVehicles() {
    // 기존 동적 차량/그림자/빔 제거
    for (const v of sceneState.vehicles) {
      v.el.remove();
      v.shadowWrap.remove();
      if (v.beamEl) v.beamEl.remove();
    }
    sceneState.vehicles = [];

    const laneOffset = sceneState.roadHalfW * 0.5;
    const laneSpecs = [
      // 왼쪽 차선: 다가오는 차 3대 (z 감소)
      { laneX: -laneOffset, dir: -1, speed: 1.55, type: "frontTruck", z: 2.5 },
      { laneX: -laneOffset, dir: -1, speed: 1.55, type: "frontSedan", z: 6.4 },
      { laneX: -laneOffset, dir: -1, speed: 1.55, type: "frontTruck", z: 10.4 },
      // 오른쪽 차선: 멀어지는 차 3대 (z 증가)
      { laneX: laneOffset, dir: 1, speed: 1.72, type: "rearTruck", z: 2.2 },
      { laneX: laneOffset, dir: 1, speed: 1.72, type: "rearSedan", z: 5.8 },
      { laneX: laneOffset, dir: 1, speed: 1.72, type: "rearVan", z: 9.6 },
    ];

    for (const spec of laneSpecs) {
      const g = svgEl("g", { class: "scene-vehicle", "data-vtype": spec.type });

      // CSS --shadow-opacity 전환과 충돌하지 않도록 래퍼 <g>에 fade 적용
      const shadowWrap = svgEl("g", { class: "vehicle-shadow-wrap" });
      const shadowEl = svgEl("polygon", {
        fill: "#111111",
        "fill-opacity": "var(--shadow-opacity)",
      });
      shadowWrap.appendChild(shadowEl);
      els.layerShadows.appendChild(shadowWrap);

      let beamEl = null;
      if (spec.dir === -1) {
        beamEl = svgEl("polygon", {
          fill: "#FFFBEB",
          "fill-opacity": "0.58",
        });
        els.layerBeams.appendChild(beamEl);
      }

      const targetLayer = spec.z > sceneState.gantryZ ? els.layerFar : els.layerNear;
      targetLayer.appendChild(g);

      sceneState.vehicles.push({
        ...spec,
        el: g,
        shadowWrap,
        shadowEl,
        beamEl,
        currentLayer: targetLayer,
      });
    }

    updatePerspectiveVehicles(0);
  }

  function updatePerspectiveVehicles(dt) {
    const { zFar, gantryZ } = sceneState;
    // 근경/원경 안전 경계: 끝단 진입·퇴장 시 부분 클리핑이나 길이 늘어짐 없이 차량 전체가 원래 비율로 페이드
    const zNearExit = 1.35;
    const zNearFadeSpan = 0.85;
    const zFarFadeSpan = 2.6;
    const mult = state.settings.isPaused ? 0 : state.settings.speedMult;

    for (const v of sceneState.vehicles) {
      if (dt > 0 && mult > 0) {
        v.z += v.dir * v.speed * mult * dt;
        if (v.dir === -1 && v.z < zNearExit) {
          v.z = zFar;
        } else if (v.dir === 1 && v.z > zFar) {
          v.z = zNearExit;
        }
      }

      // 안전 경계 밖에서는 즉시 숨김 (부분 클리핑/스트레칭 차단)
      if (v.z <= zNearExit + 0.005 || v.z >= zFar - 0.005) {
        v.el.style.display = "none";
        v.shadowWrap.style.display = "none";
        if (v.beamEl) v.beamEl.style.display = "none";
        continue;
      }

      v.el.style.display = "";
      v.shadowWrap.style.display = "";
      if (v.beamEl) v.beamEl.style.display = "";

      // 갠트리 기준 원거리/근거리 레이어 전환 (갠트리 밑 통과)
      const desiredLayer = v.z > gantryZ ? els.layerFar : els.layerNear;
      if (v.currentLayer !== desiredLayer && desiredLayer) {
        desiredLayer.appendChild(v.el);
        v.currentLayer = desiredLayer;
      }

      // 근경·원경 양쪽 끝단 전체 차량 단위 부드러운 페이드아웃/인
      const nearFade = Math.max(0, Math.min(1, (v.z - zNearExit) / zNearFadeSpan));
      const farFade = Math.max(0, Math.min(1, (zFar - v.z) / zFarFadeSpan));
      const fade = nearFade * farFade;

      v.el.innerHTML = buildVehicle3DStr(v);
      v.el.style.opacity = fade.toFixed(3);

      // 바닥 그림자 투영 (차량 3D 길이에 맞춤)
      const scaleM = sceneState.isMobile ? 0.78 : 1.0;
      const isTruck = v.type.includes("Truck");
      const halfW = (isTruck ? 0.50 : 0.42) * scaleM;
      const vLen = (isTruck ? 1.38 : 0.94) * scaleM;
      const zFront = v.z - 0.04;
      const zBack = v.z + vLen;
      const s1 = projectWorld(v.laneX - halfW, 0, zFront);
      const s2 = projectWorld(v.laneX + halfW, 0, zFront);
      const s3 = projectWorld(v.laneX + halfW, 0, zBack);
      const s4 = projectWorld(v.laneX - halfW, 0, zBack);
      v.shadowEl.setAttribute("points", pts([s1, s2, s3, s4]));
      v.shadowWrap.style.opacity = fade.toFixed(3);

      // 다가오는 차 전방 사다리꼴 헤드라이트 빔 (다크 모드)
      if (v.beamEl) {
        const bNearZ = Math.max(0.95, v.z - 0.95);
        const b1 = projectWorld(v.laneX - halfW * 0.72, 0.06, v.z);
        const b2 = projectWorld(v.laneX + halfW * 0.72, 0.06, v.z);
        const b3 = projectWorld(v.laneX + halfW * 1.55, 0, bNearZ);
        const b4 = projectWorld(v.laneX - halfW * 1.55, 0, bNearZ);
        v.beamEl.setAttribute("points", pts([b1, b2, b3, b4]));
        v.beamEl.style.opacity = fade.toFixed(3);
      }
    }

    // 같은 레이어 내 가로등 + 차량을 함께 z 내림차순 정렬 (먼 z -> 가까운 z 순)
    const sortLayer = (layerEl) => {
      const nodes = [];
      layerEl.querySelectorAll(".static-prop").forEach((el) => {
        nodes.push({ el, z: Number(el.getAttribute("data-z") || 0) });
      });
      for (const v of sceneState.vehicles) {
        if (v.currentLayer === layerEl) {
          nodes.push({ el: v.el, z: v.z });
        }
      }
      nodes.sort((a, b) => b.z - a.z);
      for (const item of nodes) {
        layerEl.appendChild(item.el);
      }
    };
    if (els.layerFar) sortLayer(els.layerFar);
    if (els.layerNear) sortLayer(els.layerNear);
  }

  function buildIntroScene() {
    if (!els.stageIntro || !els.sceneSvg) return;
    const W = els.stageIntro.clientWidth || window.innerWidth;
    const H = els.stageIntro.clientHeight || window.innerHeight;
    if (W <= 0 || H <= 0) return;

    sceneState.W = W;
    sceneState.H = H;
    sceneState.isMobile = W <= 640;
    sceneState.cx = sceneState.isMobile ? W * 0.72 : W * 0.64;
    sceneState.vpY = sceneState.isMobile ? H * 0.34 : H * 0.36;
    sceneState.camH = 2.35;
    sceneState.focal = (H - sceneState.vpY) / sceneState.camH;
    sceneState.roadHalfW = sceneState.isMobile ? 1.35 : 2.25;
    sceneState.hubZNear = sceneState.zFar * (sceneState.isMobile ? 0.24 : 0.22);
    sceneState.hubZFar = sceneState.zFar * 0.58;
    sceneState.hubRightX = sceneState.isMobile
      ? -sceneState.roadHalfW - 0.85
      : -sceneState.roadHalfW - 2.45;
    sceneState.hubLeftX = sceneState.isMobile
      ? sceneState.hubRightX - 1.50
      : sceneState.hubRightX - 3.80;
    sceneState.hubCanopyReach = sceneState.isMobile ? 0.35 : 0.62;
    sceneState.apronZNear = sceneState.hubZNear - 0.15;
    sceneState.apronZFar = sceneState.hubZFar + 0.15;
    sceneState.gantryZ = 8.8;

    els.sceneSvg.setAttribute("viewBox", `0 0 ${W} ${H}`);

    syncSkyLayers(true);
    renderRoadAndApron();
    renderStreetlightsAndGantry();
    renderHubCenter();
    initPerspectiveVehicles();
  }

  function stopHighwayAnimation() {
    if (sceneState.rafId !== null) {
      cancelAnimationFrame(sceneState.rafId);
      sceneState.rafId = null;
    }
    sceneState.lastTs = 0;
  }

  function tickIntroScene(ts) {
    if (state.stage !== 1) {
      stopHighwayAnimation();
      return;
    }

    if (!sceneState.lastTs) {
      sceneState.lastTs = ts;
    }
    const dt = Math.min(0.05, Math.max(0, (ts - sceneState.lastTs) / 1000));
    sceneState.lastTs = ts;

    // 차량 주행 업데이트
    updatePerspectiveVehicles(dt);

    // 태양 햇살 부드러운 회전 (로컬 원점 (0, 0) 기준)
    const activeSunRays = sceneState.activeCelestial?.sunRaysEl;
    if (activeSunRays && !state.settings.isPaused) {
      sceneState.sunAngle = (sceneState.sunAngle + sceneState.sunSpinSpeed * dt) % 360;
      activeSunRays.setAttribute("transform", `rotate(${sceneState.sunAngle.toFixed(2)})`);
    }

    // 구름 이동 (퇴장 중인 배치도 페이드아웃 동안 드리프트 유지)
    if (sceneState.cloudBatches.length > 0 && !state.settings.isPaused) {
      for (const batch of sceneState.cloudBatches) {
        for (const cl of batch.items) {
          cl.x += cl.speed * dt;
          if (cl.x > sceneState.W + 40) cl.x = -cl.w - 30;
          cl.el.setAttribute("transform", `translate(${cl.x.toFixed(1)}, ${cl.y.toFixed(1)})`);
        }
      }
    }

    // 비 / 눈 애니메이션 (퇴장 중인 배치도 계속 떨어지며 페이드아웃)
    if (sceneState.precipBatches.length > 0 && !state.settings.isPaused) {
      const { W, H } = sceneState;
      for (const batch of sceneState.precipBatches) {
        for (const p of batch.items) {
          if (p.type === "rain") {
            p.y += p.speed * dt;
            p.x -= p.speed * 0.22 * dt;
            if (p.y > H + 20) {
              p.y = -20;
              p.x = Math.random() * (W + 80);
            }
            p.el.setAttribute("x1", p.x.toFixed(1));
            p.el.setAttribute("y1", p.y.toFixed(1));
            p.el.setAttribute("x2", (p.x - p.len * 0.22).toFixed(1));
            p.el.setAttribute("y2", (p.y + p.len).toFixed(1));
          } else if (p.type === "snow") {
            p.phase += dt * 1.6;
            p.y += p.speed * dt;
            p.x += Math.sin(p.phase) * 18 * dt;
            if (p.y > H + 12) {
              p.y = -12;
              p.x = Math.random() * W;
            }
            p.el.setAttribute("cx", p.x.toFixed(1));
            p.el.setAttribute("cy", p.y.toFixed(1));
          }
        }
      }
    }

    // 천둥번개 간헐 번쩍임
    const cond = state.settings.weatherEnabled ? state.weather.condition : "clear";
    if (cond === "thunder" && els.layerLightning && !state.settings.isPaused) {
      sceneState.lightningTimer -= dt;
      if (sceneState.lightningTimer <= 0) {
        sceneState.lightningTimer = 3.2 + Math.random() * 4.0;
        sceneState.lightningFlash = 0.22;
        const bx = sceneState.W * (0.42 + Math.random() * 0.42);
        const by = sceneState.H * 0.14;
        const bolt = svgEl("polyline", {
          points: `${bx},${by} ${bx - 16},${by + 58} ${bx + 6},${by + 62} ${bx - 14},${by + 135}`,
          fill: "none",
          stroke: "#FFFBEB",
          "stroke-width": "3.4",
        });
        const boltOutline = svgEl("polyline", {
          points: `${bx},${by} ${bx - 16},${by + 58} ${bx + 6},${by + 62} ${bx - 14},${by + 135}`,
          fill: "none",
          stroke: "var(--stroke-color)",
          "stroke-width": "6",
        });
        els.layerLightning.innerHTML = "";
        els.layerLightning.appendChild(boltOutline);
        els.layerLightning.appendChild(bolt);
      } else if (sceneState.lightningFlash > 0) {
        sceneState.lightningFlash -= dt;
        if (sceneState.lightningFlash <= 0) {
          els.layerLightning.innerHTML = "";
        }
      }
    }

    sceneState.rafId = requestAnimationFrame(tickIntroScene);
  }

  function startHighwayIfIntro(syncBuild = false) {
    if (state.stage !== 1) return;
    if (!els.stageIntro || !els.sceneSvg) return;

    stopHighwayAnimation();
    if (syncBuild) {
      buildIntroScene();
      sceneState.lastTs = 0;
      sceneState.rafId = requestAnimationFrame(tickIntroScene);
      return;
    }
    requestAnimationFrame(() => {
      if (state.stage !== 1) return;
      buildIntroScene();
      sceneState.lastTs = 0;
      sceneState.rafId = requestAnimationFrame(tickIntroScene);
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
  function setStage(stageNum, syncIntro = false) {
    state.stage = stageNum;
    document.body.setAttribute("data-stage", String(stageNum));
    els.stageIntro.hidden = stageNum !== 1;
    els.stageStandby.hidden = stageNum !== 2;
    els.stageContent.hidden = stageNum !== 3;

    if (stageNum !== 1) {
      stopHighwayAnimation();
    } else {
      startHighwayIfIntro(syncIntro);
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
    if (els.settingsWeatherGroup) {
      els.settingsWeatherGroup.querySelectorAll("[data-weather-enabled]").forEach((btn) => {
        const val = btn.dataset.weatherEnabled === "true";
        const active = val === state.settings.weatherEnabled;
        btn.classList.toggle("active", active);
        btn.setAttribute("aria-pressed", String(active));
      });
    }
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
    if (els.settingsWeatherGroup) {
      els.settingsWeatherGroup.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-weather-enabled]");
        if (!btn) return;
        state.settings.weatherEnabled = btn.dataset.weatherEnabled === "true";
        saveSettings();
        renderSettingsView();
        if (state.settings.weatherEnabled) {
          fetchOpenMeteoWeather(false);
        } else {
          setFallbackWeather("연동 꺼짐");
        }
      });
    }
    if (els.settingsWeatherRefreshBtn) {
      els.settingsWeatherRefreshBtn.addEventListener("click", () => {
        if (!state.settings.weatherEnabled) {
          state.settings.weatherEnabled = true;
          saveSettings();
          renderSettingsView();
        }
        fetchOpenMeteoWeather(true);
      });
    }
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

    // 창 크기 변경 시 인트로 1점 투시 씬 안전 재계산
    window.addEventListener("resize", () => {
      if (state.stage !== 1) return;
      if (sceneState.resizeRafId !== null) {
        cancelAnimationFrame(sceneState.resizeRafId);
      }
      sceneState.resizeRafId = requestAnimationFrame(() => {
        sceneState.resizeRafId = null;
        if (state.stage === 1) {
          buildIntroScene();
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
    setStage(1, true);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        document.documentElement.classList.remove("is-preload");
        document.body.classList.remove("is-preload");
        document.documentElement.setAttribute("data-theme-ready", "true");
      });
    });
    fetchOpenMeteoWeather(false);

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
