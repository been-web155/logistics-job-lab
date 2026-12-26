# LogiScope · 물류 산업분석 아카이브

물류관리(운영) 직무 대비를 위한 **순수 물류 산업·업태 분석 전용 독립 웹 앱**입니다.  
특정 개별 기업 분석이나 스피치·타이머 기능 없이, 4대 카테고리(**A 산업특성 · B 제품·기술 트렌드 · C 최근 이슈 · D 신제품 전략**)와 4개 업태(**유통·풀필먼트 · 편의점·콜드체인 · 택배·3PL · 제조SCM**) 관점으로 매일 신규 자료만 증분 누적합니다.

- **배포 URL (GitHub Pages)**: `https://been-web155.github.io/logistics-job-lab/`
- **자동 업데이트 스케줄**: 매일 오전 06:50 KST (`cron: '50 21 * * *'`) + 수동 실행(`workflow_dispatch`)

---

## 주요 기능

- **2×2 포털형 홈 화면**: `A 산업특성`, `B 제품·기술 트렌드`, `C 최근 이슈`, `D 신제품 전략` 4개 카드만 간결하게 노출 (모바일 768px 이하 1열 자동 전환)
- **상세 아카이브**: 업태별·출처별 필터 칩, 실시간 통합/카테고리 검색, 항목별 `읽음` / `중요` 북마크(`localStorage`), 다크 모드 토글
- **PWA 앱 설치 지원**: `docs/manifest.json` + SVG 아이콘 + iOS 홈 화면 추가 메타 태그
- **증분(Incremental) 누적 업데이트**: 기존 `id` / `url` / 정규화된 제목과 중복되지 않는 신규 자료가 있을 때만 추가하며, `last_updated_at`은 실제 신규 추가 시에만 갱신

---

## 데이터 수집 소스 (`collectors/`)

1. **Google News RSS** (`google_news_collector.py`): 최근 7일 물류 산업 공통 키워드 뉴스 (C 최근 이슈 주력)
2. **한국산업연구원 KIET 동향** (`kiet_collector.py`): 주력산업·신성장동력산업·서비스산업 목록 메타데이터만 경량 파싱 (PDF 본문 미수집, A 주력 / B·D 보조)
3. **네이버 증권 산업분석 리포트** (`naver_research_collector.py`): 제목·증권사명·발행일·원문 링크만 파싱 (PDF 본문 미수집, 해외 IP 차단 시 안전 스킵)
4. **국회도서관 학위논문 OpenAPI** (`thesis_collector.py`): 확장용 슬롯 — `DATA_GO_KR_API_KEY` 미설정 시 에러 없이 자동 스킵 (`SKIP: DATA_GO_KR_API_KEY 미설정`)

---

## 로컬 실행 방법

```bash
python -m venv .venv
# Windows PowerShell: .venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate

pip install -r requirements.txt
cp .env.example .env
# .env 파일에 GEMINI_API_KEY 입력

python scripts/run_daily.py
```

프론트엔드 로컬 미리보기:

```bash
python -m http.server 8000 --directory docs
# 브라우저에서 http://localhost:8000 접속
```

---

## GitHub Actions & Secrets 설정

저장소 **Settings → Secrets and variables → Actions → Repository secrets**에서 아래 값을 등록하세요.

| 이름 | 필수 여부 | 설명 |
| --- | --- | --- |
| `GEMINI_API_KEY` | 필수 | Google Gemini API 키 (`google-genai` SDK, 기본 모델 `gemini-3.5-flash-lite`) |
| `DATA_GO_KR_API_KEY` | 선택 | 공공데이터포털 국회도서관 국가학술정보 OpenAPI 인증키 |

> **GitHub Pages 설정**: **Settings → Pages → Build and deployment → Source**를 **`GitHub Actions`**로 선택하면 워크플로 실행 시 `docs/`가 자동 배포됩니다.

### 추후 `DATA_GO_KR_API_KEY` 추가 방법 (국회도서관 논문 수집 활성화)

1. [공공데이터포털(data.go.kr)](https://www.data.go.kr/)에서 **국회도서관 국가학술정보 OpenAPI** 활용 신청 후 일반 인증키(Decoding)를 발급받습니다.
2. GitHub 저장소의 **Settings → Secrets and variables → Actions → New repository secret**에서:
   - Name: `DATA_GO_KR_API_KEY`
   - Secret: 발급받은 인증키 입력
3. 다음 일일 실행(또는 `Actions` 탭에서 수동 실행)부터 `collectors/thesis_collector.py`가 최근 3년 물류/SCM 학위논문(특수대학원·MBA·물류대학원 등 우선 가산점 적용)을 자동 수집하며, 논문 데이터가 1건 이상 누적되면 상세 화면 출처 필터에 `[논문]` 칩이 자동으로 나타납니다.
