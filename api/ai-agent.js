export const maxDuration = 60;

const GEMINI_MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash'];

function getApiKey() {
  return (
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    process.env.GOOGLE_GEMINI_API_KEY ||
    process.env.VITE_GEMINI_API_KEY ||
    ''
  );
}

async function fetchImageAsInlineData(url) {
  try {
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const contentType = resp.headers.get('content-type') || 'image/jpeg';
    const arrayBuf = await resp.arrayBuffer();
    const base64 = Buffer.from(arrayBuf).toString('base64');
    return {
      inlineData: {
        mimeType: contentType.split(';')[0],
        data: base64
      }
    };
  } catch (err) {
    console.error('Figma page image fetch failed:', err);
    return null;
  }
}

function parseDataUrl(dataUrl) {
  const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl || '');
  if (!match) return null;
  return {
    inlineData: {
      mimeType: match[1],
      data: match[2]
    }
  };
}

function extractJson(rawText) {
  if (!rawText) return null;
  const cleaned = rawText.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error('AI 응답 JSON 파싱에 실패했습니다.');
  }
}

let cachedModels = null;

async function getAvailableModels(apiKey) {
  if (cachedModels && cachedModels.length > 0) return cachedModels;
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`);
    if (res.ok) {
      const data = await res.json();
      const list = (data.models || [])
        .filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
        .map(m => (m.name || '').replace(/^models\//, ''))
        .filter(id => id.startsWith('gemini-') && !/tts|image|embedding|aqa|audio|live|robotics|computer-use/i.test(id));

      list.sort((a, b) => {
        const score = (name) => {
          let s = 0;
          if (name === 'gemini-2.5-flash') s += 750;
          if (name === 'gemini-2.5-flash-lite') s += 520;
          if (name === 'gemini-flash-lite-latest') s += 500;
          if (name === 'gemini-flash-latest') s += 460;
          if (name === 'gemini-2.0-flash') s += 440;
          if (name === 'gemini-2.0-flash-lite') s += 420;
          if (name.includes('flash') && !name.includes('lite')) s += 200;
          if (name.includes('flash-lite')) s += 180;
          if (/preview|exp/i.test(name)) s -= 250;
          return s;
        };
        return score(b) - score(a);
      });

      if (list.length > 0) {
        cachedModels = process.env.GEMINI_MODEL
          ? [process.env.GEMINI_MODEL, ...list.filter(m => m !== process.env.GEMINI_MODEL)]
          : list.slice(0, 14);
        return cachedModels;
      }
    }
  } catch (e) {
    console.warn('ListModels 조회 실패, 기본 모델 폴백 사용:', e.message);
  }
  const fallback = ['gemini-flash-latest', 'gemini-pro-latest', ...GEMINI_MODELS.filter(m => !m.includes('1.5'))];
  return process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL, ...fallback] : fallback;
}

// 429(한도 초과) 걸린 모델을 15분간 기억하여 재호출 지연 없이 즉시 다음 모델로 우회
const quotaCooldownMap = new Map();

async function callGemini(apiKey, parts, systemInstruction, expectJson = true, thinkingBudget = null, highRes = false) {
  const rawCandidates = await getAvailableModels(apiKey);
  const now = Date.now();

  // 느린 pro/preview 모델을 제외하고 빠른 정식 Flash 모델 전체 풀 구성
  const fastOnly = rawCandidates.filter(
    (m) => m.includes('flash') && !/preview|exp|pro/i.test(m)
  );
  const fallbackFast = [
    'gemini-2.5-flash-lite',
    'gemini-flash-lite-latest',
    'gemini-2.5-flash',
    'gemini-flash-latest',
    'gemini-2.0-flash',
    'gemini-2.0-flash-lite'
  ];
  const cleanPool = Array.from(new Set([...fastOnly, ...fallbackFast]));
  const activePool = cleanPool.filter((m) => (quotaCooldownMap.get(m) || 0) < now);
  const baseList = activePool.length > 0 ? activePool : cleanPool;
  const candidates =
    highRes !== true && thinkingBudget === 0
      ? [
          ...baseList.filter((m) => m.includes('lite')),
          ...baseList.filter((m) => !m.includes('lite'))
        ]
      : [
          ...baseList.filter((m) => !m.includes('lite')),
          ...baseList.filter((m) => m.includes('lite'))
        ];
  const callStartedAt = Date.now();

  let primaryError = null;

  // 2차 정밀 비교(highRes) 시 [↕위요소와간격:XXpx] 및 [폰트 px 등급별 전수 대조표]를 자동 합성 주입
  const preparedParts = highRes
    ? parts.map((pt) => {
        if (!pt?.text || !pt.text.includes('px]')) return pt;

        // 페이지별 텍스트에서 폰트 크기(px) 등급별 문구 그룹 자동 추출
        const fontGroups = {};
        const tagRegex = /\[(?!(?:프레임규격|↕))[^\]]*?(\d+)px\]\s*([^\[\n]+)/g;
        let tm;
        while ((tm = tagRegex.exec(pt.text)) !== null) {
          const fs = Number(tm[1]);
          const phrase = tm[2].trim();
          if (fs > 0 && phrase) {
            if (!fontGroups[fs]) fontGroups[fs] = [];
            if (!fontGroups[fs].includes(phrase) && fontGroups[fs].length < 18) {
              fontGroups[fs].push(phrase);
            }
          }
        }
        const sortedSizes = Object.keys(fontGroups).map(Number).sort((a, b) => b - a);
        const fontTableSummary =
          sortedSizes.length >= 2
            ? `[★피그마 지정 폰트 사이즈 등급표 — 같은 px 그룹 내 문구들은 스샷에서도 글자 높이가 100% 같아야 하며, 상위 px 그룹은 하위 px 그룹보다 육안상 반드시 커야 함]\n` +
              sortedSizes.map((s) => `  • ${s}px 그룹: ${fontGroups[s].map((t) => `"${t}"`).join(' / ')}`).join('\n') +
              '\n\n'
            : '';

        let prevY = null;
        const enriched = pt.text
          .split('\n')
          .map((line) => {
            if (line.includes('[프레임규격:')) {
              prevY = null;
              return line;
            }
            const m = line.match(/\[(?:x:\d+\|)?y:(\d+)(?:\|w:\d+)?\|(\d+)px\]/);
            if (!m) return line;
            const curY = Number(m[1]);
            const gapTag =
              prevY !== null && curY >= prevY && curY - prevY <= 600
                ? `[↕위요소와간격:${curY - prevY}px]`
                : '';
            prevY = curY;
            return gapTag ? line.replace(m[0], `${m[0]}${gapTag}`) : line;
          })
          .join('\n');
        return { ...pt, text: fontTableSummary + enriched };
      })
    : parts;

  for (const model of candidates) {
    if (Date.now() - callStartedAt > 25000) break;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
    const isLegacyGen = /gemini-(1\.5|2\.0)/i.test(model);
    const useThinking = thinkingBudget !== null && !isLegacyGen;
    const useHighResMedia = highRes === true && !isLegacyGen;
    const buildPayload = (withThinking, withHighRes) => ({
      contents: [{ role: 'user', parts: preparedParts }],
      ...(systemInstruction ? { systemInstruction: { parts: [{ text: systemInstruction }] } } : {}),
      generationConfig: {
        temperature: 0,
        maxOutputTokens: 8192,
        ...(expectJson ? { responseMimeType: 'application/json' } : {}),
        ...(withHighRes ? { mediaResolution: 'MEDIA_RESOLUTION_HIGH' } : {}),
        ...(withThinking ? { thinkingConfig: { thinkingBudget } } : {})
      }
    });

    const perModelTimeoutMs = highRes !== true && thinkingBudget === 0 ? 19000 : 24000;
    const fetchModel = async (payloadObj) => {
      const ctrl = new AbortController();
      const tid = setTimeout(() => ctrl.abort(), perModelTimeoutMs);
      try {
        return await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: ctrl.signal,
          body: JSON.stringify(payloadObj)
        });
      } finally {
        clearTimeout(tid);
      }
    };

    let res;
    try {
      res = await fetchModel(buildPayload(useThinking, useHighResMedia));
      if (res.status === 400 && useHighResMedia) {
        res = await fetchModel(buildPayload(useThinking, false));
      }
      if (res.status === 400 && useThinking) {
        res = await fetchModel(buildPayload(false, false));
      }
    } catch (timeoutErr) {
      quotaCooldownMap.set(model, Date.now() + 3 * 60 * 1000);
      if (!primaryError) {
        primaryError = new Error(`[${model}] 응답 시간이 초과되었습니다. 다시 한 번 눌러주세요.`);
      }
      continue;
    }

    if (!res.ok) {
      const errText = await res.text();
      if (res.status === 429) {
        quotaCooldownMap.set(model, Date.now() + 15 * 60 * 1000);
      }
      const errMsg =
        res.status === 429
          ? '무료 Gemini API 일일 호출 한도(모델당 20회/일)가 모두 소진되었습니다. 잠시 후 다시 시도하거나 Google AI Studio에서 API 키를 Tier 1(종량제)으로 전환해 주세요.'
          : `[${model}] ${res.status}: ${errText}`;
      const errObj = new Error(errMsg);
      if (!primaryError || res.status === 429) primaryError = errObj;
      if (res.status === 429 || res.status === 404 || res.status === 503) continue;
      throw errObj;
    }

    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
    return expectJson ? extractJson(text) : text;
  }

  throw (primaryError instanceof Error
    ? primaryError
    : new Error(String(primaryError || '사용 가능한 Gemini 모델을 찾을 수 없습니다.')));
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const apiKey = getApiKey();
  if (!apiKey) {
    return res.status(500).json({
      error: '서버 환경변수에 Gemini API 키(GEMINI_API_KEY)가 설정되어 있지 않습니다.'
    });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    const { mode } = body || {};

    // =========================================================================
    // MODE 1: 스크린샷 × 피그마/기획 문서 정밀 비교 분석
    // =========================================================================
    if (mode === 'compare') {
      const { screenshotDataUrl, hint = '', pages = [] } = body;
      const screenshotPart = parseDataUrl(screenshotDataUrl);
      if (!screenshotPart) {
        return res.status(400).json({ error: '유효한 스크린샷 이미지가 전달되지 않았습니다.' });
      }

      // 1단계: 업로드된 문서가 많을 경우 스크린샷과 매칭되는 피그마 시안 페이지(최대 3장) & 기획/정책 페이지(최대 8개) 선별
      let selectedVisualPages = [];
      let selectedPolicyPages = [];

      const visualCandidates = pages.filter(p => p.imageUrl);
      const allIndexText = pages
        .map((p, idx) => {
          const cleanPreview = (p.text || '').replace(/\[[^\]]*px\]/g, '').slice(0, 160).replace(/\s+/g, ' ');
          return `[#${idx}] ${p.docName}(${p.docType}) p.${p.pageNum}${p.imageUrl ? ' [시안O]' : ''} :: ${cleanPreview}`;
        })
        .join('\n');

      if (pages.length > 0) {
        const locatorPrompt = `첨부된 [실제 개발 화면 스크린샷]과 사용자 힌트("${hint || '없음'}")를 보고 아래 인덱스에서 대응되는 번호(#숫자)만 골라 JSON으로 답하세요.
- visualIndexes: 스샷과 '입력 상태(빈 초기 상태 vs 값 입력 완료 상태 vs 에러/모달 상태)'가 정확히 일치하는 '[시안O]' 페이지 1~2개만 엄선 (빈 인풋 스샷에 값 입력된 활성 시안을 섞지 말 것)
- policyIndexes: 관련 기획 정책 카드 및 스펙 텍스트 페이지 인덱스 최대 8개

출력 JSON 형식:
{"detectedScreen":"화면명","visualIndexes":[0],"policyIndexes":[1,2]}

[인덱스]
${allIndexText.slice(0, 140000)}`;

        try {
          // 1차 매칭은 추론(thinkingBudget: 0)을 꺼서 2~3초 내 초고속 탐색
          const located = await callGemini(
            apiKey,
            [screenshotPart, { text: locatorPrompt }],
            '당신은 QA 문서 매칭 엔진입니다. 반드시 유효한 JSON만 출력하세요.',
            true,
            0
          );
          const vIdxs = Array.isArray(located?.visualIndexes) ? located.visualIndexes.slice(0, 3) : [];
          const pIdxs = Array.isArray(located?.policyIndexes) ? located.policyIndexes.slice(0, 8) : [];

          selectedVisualPages = vIdxs.map(i => pages[i]).filter(p => p && p.imageUrl);
          selectedPolicyPages = pIdxs.map(i => pages[i]).filter(Boolean);
        } catch (e) {
          console.warn('Locator fallback triggered:', e.message);
        }

        if (selectedVisualPages.length === 0 && visualCandidates.length > 0) {
          selectedVisualPages = visualCandidates.slice(0, 2);
        }
        if (selectedPolicyPages.length === 0) {
          selectedPolicyPages = pages.slice(0, 6);
        }
      }

      // 2단계: 선별된 피그마 원본 시안 이미지를 Firebase Storage에서 직접 가져와 멀티모달 1:1 대조
      const figmaImageParts = [];
      const matchedRefs = [];

      await Promise.all(
        selectedVisualPages.map(async (vp) => {
          const imgPart = await fetchImageAsInlineData(vp.imageUrl);
          if (imgPart) {
            figmaImageParts.push({
              label: `[피그마 기준 시안: ${vp.docName} - p.${vp.pageNum}]`,
              part: imgPart,
              meta: {
                docId: vp.docId,
                docName: vp.docName,
                pageNum: vp.pageNum,
                imageUrl: vp.imageUrl
              }
            });
            matchedRefs.push({
              docId: vp.docId,
              docName: vp.docName,
              pageNum: vp.pageNum,
              imageUrl: vp.imageUrl
            });
          }
        })
      );

      const combinedPolicyContext = [...selectedVisualPages, ...selectedPolicyPages]
        .filter((v, idx, arr) => arr.findIndex(x => x.docId === v.docId && x.pageNum === v.pageNum) === idx)
        .map(p => `=== [${p.docName} (${p.docType}) - p.${p.pageNum}] ===\n${p.text || '(텍스트 없음)'}`)
        .join('\n\n');

      const compareParts = [
        { text: '아래 첫 번째 이미지는 QA가 검증 중인 [실제 개발 화면 스크린샷]입니다.' },
        screenshotPart
      ];

      figmaImageParts.forEach(fp => {
        compareParts.push({ text: fp.label });
        compareParts.push(fp.part);
      });

      compareParts.push({
        text: `[사용자 검증 힌트]: ${hint || '자동 감지'}

[매칭된 기획/정책/지라 문서 발췌]
${combinedPolicyContext || '(연결된 문서 텍스트 없음 - 화면 자체 UI/UX 정합성 위주 분석)'}

위 [실제 개발 화면 스크린샷]을 [피그마 기준 시안 이미지] 및 [기획/정책 문서]와 1:1 정밀 대조하여 기획이나 디자인에 어긋난 모든 결함/이상점을 찾아내세요.
[절대 준수 — 디자인 시스템 컬러·상태 오판 방지 규칙 (헛발질 금지!)]:
A. 메인 버튼 활성 vs 비활성 하늘색 구분:
   - 이 서비스의 피그마 디자인 시스템에서 메인 버튼의 '비활성(Disabled)' 색상은 회색이 아니라 브랜드 블루(#00A8FF)에 투명도 38%를 입힌 **연한 파스텔 하늘색(#9EDEFF 계열 + 흰색 글씨)**이며, '활성(Enabled)' 색상은 투명도 없는 **고채도 원색 비비드 블루(#00A8FF + 흰색 글씨)**입니다.
   - 하단 보조 버튼(예: 계정 만들기, 비밀번호 재설정 등)은 **아주 옅은 아이스 블루 배경(#EBF7FF) + 파란색 글씨(#00A8FF)**가 정상 시안입니다.
   - 따라서 입력 전 초기 화면에서 메인 버튼이 '연한 파스텔 하늘색'인 것은 **100% 정상 비활성(Disabled) 구현**입니다! 단순히 색상이 하늘색이라는 이유로 "활성 상태로 노출됨(정책 위반)"이라 오판하거나, 입력 완료 시안의 진파랑(#00A8FF)과 교차 비교해 색상 불일치로 잡는 것을 절대 금지합니다. (초기 미입력 상태에서 시안보다 훨씬 진한 원색 #00A8FF로 쨍하게 노출된 경우에만 활성 오류로 판정하세요.)
B. 미세 색차·테두리 오탐 금지:
   - 인풋 배경(#F7F7F7), 카드 외곽선·구분선·체크박스 테두리(#DDDDDD~#EEEEEE) 등 동일한 무채색·연하늘색 계열 안에서 모니터 색온도·안티앨리어싱·압축으로 인해 발생하는 미세한 명도/톤 차이는 정상 구현이므로 절대 '색상/테두리 불일치'로 잡지 마세요.
   - 색상·테두리 이슈는 테두리가 아예 누락/과도하게 두꺼워졌거나, 전혀 다른 색상 계열(예: 회색이어야 하는데 파랑/빨강/검정)로 잘못 구현된 확실한 경우에만 도출하세요.

중점 점검 항목 (색상 헛발질 대신 아래 5대 정밀 퍼블리싱·정책 트랙에 집중하여 발견된 모든 결함을 각각 별도 이슈 카드로 분리 도출하세요):
1. [최우선 트랙 1 — 폰트 사이즈 등급표 기반 1~2px 글자 크기·굵기 전수 검산 (민감도 최고 수준 유지!)]:
   - 문서 상단에 제공된 [★피그마 지정 폰트 사이즈 등급표]의 px 그룹을 스샷의 모든 텍스트와 하나씩 전수 대조하세요.
   - ① [동일 px 그룹 내부 일관성 검사]: 등급표에서 같은 px(예: 16px 그룹인 인풋 플레이스홀더, 체크박스 문구, 버튼 글자, 구분선 보조 문구 등)로 묶인 텍스트들은 스샷에서도 실제 글자 세로 높이가 완전히 같아야 합니다. 같은 그룹 안에서 특정 문구(예: 플레이스홀더나 구분선 문구, 보조 문구 등)만 눈에 띄게 작거나 크게 구현되었다면 100% 폰트 사이즈 미적용 버그이므로 즉시 잡아내세요!
   - ② [인접 px 등급 간 서열·단차 검사]: 상위 그룹과 하위 그룹(예: 32px 타이틀 > 18~20px 항목 라벨 > 16px 인풋·체크박스·버튼 > 14px 우측 링크·가이드 문구 > 12px 카운터) 사이에 시안과 동일한 크기 단차가 살아있는지 확인하세요. 특히 라벨(18px)이 작아져 인풋 플레이스홀더(16px)와 글자 높이가 비슷해졌거나, 체크박스 문구(16px)와 우측 링크(14px)의 크기가 같아진 평준화/역전 현상을 민감하게 검출하세요.
   - ③ [폰트 굵기(Weight) 대조]: 시안 대비 타이틀·라벨·버튼의 Bold/SemiBold/Medium/Regular 굵기가 풀려 얇아졌거나 반대로 두꺼워진 항목을 빠짐없이 검출하세요.
2. [트랙 2 — 요소 간 세로·가로 간격(Spacing) 및 카드 여백(Padding)]:
   - [↕위요소와간격:XXpx] 비율과 시안 이미지를 대조하여 타이틀↔라벨, 라벨↔인풋, 인풋↔다음 라벨, 인풋↔체크박스 행, 버튼 간격 및 카드 상하좌우 패딩이 시안보다 좁아졌거나 넓어진 구간을 검출하세요.
3. [트랙 3 — 인풋·버튼·체크박스 내부 수직·수평 정렬 축(Baseline/Centering)]:
   - 인풋·버튼 내부에서 플레이스홀더(텍스트)의 상단 여백과 하단 여백이 대칭인지 재어 위로 들린 상단 쏠림/하단 처짐을 잡아내고, 체크박스 도형↔라벨 텍스트, 인풋 텍스트↔우측 아이콘의 수직 중심선 어긋남을 검출하세요.
4. [트랙 4 — 아이콘 형태·초기 상태 및 컴포넌트 크기 비율]:
   - 비밀번호 눈 아이콘 초기 상태 반전(마스킹 상태인데 사선 눈 노출 등), 체크박스·인풋·버튼의 세로 높이 및 모서리 곡률(radius) 비율 차이를 검출하세요.
5. [트랙 5 — 기획 정책·문구·오탈자·필수/선택 표기 위배]:
   - 문구, 띄어쓰기, 플레이스홀더 텍스트, (필수)/(선택) 표기, 실제 기능적 활성 조건 위배를 검출하세요.
6. [작성 규칙]:
   - 각 issue 객체에 "briefHint"('[영역/요소명] 어긋난 핵심 현상 한 줄 요약')를 반드시 포함하고, reproSteps·expectedResult·detailedExplanation은 수치(px)·시안 근거 중심의 1~2줄 핵심 개조식으로 간결하게 작성하세요.반드시 우리 QA팀의 지라(Jira) 등록 규격에 맞춰 아래 JSON 스키마로만 응답하세요:
{
  "screenTitle": "감지된 검증 대상 화면명",
  "overview": "전체 비교 요약 한 줄",
  "issues": [
    {
      "category": "UI 불일치 | 문구/표기 | 정책 위반 | 레이아웃",
      "severity": "Major | Minor | Trivial",
      "summary": "{화면명}에서 {조건/위치} {실제 잘못된 현상} 됨 (예: 동네상점주 어드민 로그인 화면에서 비밀번호 입력란의 눈 아이콘 초기 상태가 사선 아이콘으로 반전 노출 됨)",
      "reproSteps": "슬래시( / )로 구분된 진입 및 확인 경로 (예: 동네상점주 어드민 접속 / 로그인 화면 / 비밀번호 입력란 우측 눈 아이콘 확인)",
      "expectedResult": "~되어야 한다. 어미로 끝나는 명확한 기대 동작/규격",
      "detailedExplanation": "피그마 시안 몇 페이지 또는 어떤 정책 조항(티켓 번호 포함)과 어떻게 다른지 실제 화면 상태와 기획 기준을 구체적으로 비교 해설",
      "sourceRef": "근거 문서명 및 페이지/티켓 번호 (예: 피그마 p.11, DEVSCRUM-17531)"
    }
  ]
}`
      });

      const result = await callGemini(
        apiKey,
        compareParts,
        '당신은 1~2px 단위의 폰트 크기 비율, 요소 간 여백(Spacing), 수직·수평 정렬 축(Baseline/Centering) 이탈까지 전수 계측하는 수석 UI/UX & QA 검수 엔진입니다. 사소한 퍼블리싱 어긋남도 누락 없이 독립된 이슈로 모두 도출하되, 각 필드는 군더더기 없는 핵심 개조식으로 빠르게 작성하여 JSON으로만 반환하세요.',
        true,
        4096,
        true
      );

      return res.status(200).json({
        screenTitle: result?.screenTitle || hint || '화면 비교 분석 결과',
        overview: result?.overview || '',
        matchedRefs,
        issues: Array.isArray(result?.issues) ? result.issues : []
      });
    }

    // =========================================================================
    // MODE 2: 우하단 플로팅 QA Agent 정책 질의응답 & 정상 동작 판별
    // =========================================================================
    if (mode === 'chat') {
      const { question, history = [], pages = [] } = body;
      if (!question || !question.trim()) {
        return res.status(400).json({ error: '질문 내용이 비어 있습니다.' });
      }

      const docsText = pages
        .map(p => `[DOC:${p.docName}|PAGE:${p.pageNum}|TYPE:${p.docType}] ${(p.text || '').trim()}`)
        .filter(line => line.length > 30)
        .join('\n')
        .slice(0, 180000);

      const historyText = history
        .slice(-8)
        .map(m => `${m.role === 'user' ? 'QA' : 'Agent'}: ${m.content}`)
        .join('\n');

      const chatPrompt = `[프로젝트 학습 문서 전체 텍스트]
${docsText || '(현재 프로젝트에 업로드/활성화된 문서가 없습니다.)'}

[이전 대화 내역]
${historyText || '(없음)'}

[QA의 현재 질문]
${question}

위 학습 문서(피그마 기획 카드, 컨플루언스 정책서, 지라 문서)만을 근거로 정책 설명 또는 정상/결함 동작 여부를 명확하게 답변하세요.
- 문서 간 정책 충돌이나 기획서 내 '확인 필요' 미결 사항이 있다면 반드시 함께 짚어주세요.
- 문서에 없는 내용은 임의로 지어내지 말고 문서상 정의되지 않은 항목임을 명시하세요.
- 답변과 직접 관련된 근거 문서 페이지가 있다면 references 배열에 정확히 담아주세요 (최대 4개).

출력 JSON 형식:
{
  "answer": "가독성 좋게 정리된 한국어 답변 (줄바꿈 및 핵심 항목 강조 포함)",
  "references": [
    { "docName": "문서명 정확히 일치", "pageNum": 13 }
  ]
}`;

      const chatRes = await callGemini(
        apiKey,
        [{ text: chatPrompt }],
        '당신은 프로젝트 기획서와 디자인 시안을 완벽히 숙지한 QA 전용 AI Agent입니다. 항상 정확한 근거 페이지와 티켓 번호를 들어 간결하고 명쾌하게 JSON으로 응답하세요.',
        true
      );

      return res.status(200).json({
        answer: chatRes?.answer || '답변을 생성하지 못했습니다.',
        references: Array.isArray(chatRes?.references) ? chatRes.references : []
      });
    }

// =========================================================================
    // MODE 3: 화면 기능 컨텐츠 감지 & 체크리스트 작성 (간단 / 심화)
    // =========================================================================
    if (mode === 'checklist') {
      const { screenshotDataUrl, hint = '', checklistLevel = 'simple', pages = [] } = body;
      const screenshotPart = parseDataUrl(screenshotDataUrl);
      if (!screenshotPart) {
        return res.status(400).json({ error: '유효한 스크린샷 이미지가 전달되지 않았습니다.' });
      }

      const isDetailed = checklistLevel === 'detailed';

      // [A] 간단 체크리스트: 문서 참조 없이 화면 내 동작/인터랙션 컴포넌트만 초고속 스캔
      if (!isDetailed || pages.length === 0) {
        const simplePrompt = `[사용자 화면 힌트]: ${hint || '자동 감지'}

첨부된 화면 이미지를 위에서 아래, 왼쪽에서 오른쪽 순서로 스캔하여 **실제 기능 동작(인터랙션)이 존재하는 모든 기능 단위 UI 컨텐츠**를 감지하고 QA 테스트 체크리스트를 작성하세요.

[감지 및 작성 규칙]:
1. 폰트 크기, 색상, 여백, 디자인 스타일은 절대 평가하거나 포함하지 마세요.
2. 오직 동작이 존재하는 기능 단위('입력필드', '버튼', '셀렉터', '체크박스/라디오', '토글', '파일 업로더', '탭/이동', '기타 기능')만 빠짐없이 식별하세요.
3. 하나의 컴포넌트에 핵심 동작이 여러 개라면(예: 입력 및 글자 삭제, 마스킹 눈 아이콘 토글, 초기화 X 버튼 등) 각각 확인하기 쉽게 분리 작성하세요.
4. 테스트 판정값(PASS/FAIL)은 넣지 말고 확인해야 할 항목만 명확하게 작성하세요.

출력 JSON 스키마:
{
  "screenTitle": "감지된 화면명",
  "overview": "감지된 기능 컴포넌트 요약 한 줄",
  "items": [
    {
      "componentType": "입력필드 | 버튼 | 셀렉터 | 체크박스/라디오 | 토글 | 파일 업로더 | 탭/이동 | 기타 기능",
      "targetName": "영역 또는 요소명 (예: 아이디 입력란, 비밀번호 표시 아이콘, 로그인 버튼)",
      "checkPoint": "확인할 기능 동작 항목 (예: 텍스트 정상 입력, 수정 및 전체 삭제 동작 확인)",
      "specCriteria": "기본 기대 동작 한 줄 요약",
      "sourceRef": ""
    }
  ]
}`;

        const simpleRes = await callGemini(
          apiKey,
          [screenshotPart, { text: simplePrompt }],
          '당신은 화면 UI에서 기능 동작 단위의 인터랙션 컴포넌트를 빠짐없이 추출하여 실무 QA 체크리스트로 구조화하는 전문 테스트 설계 엔진입니다. 반드시 JSON으로만 응답하세요.',
          true,
          1024,
          true
        );

        return res.status(200).json({
          screenTitle: simpleRes?.screenTitle || hint || '기능 체크리스트',
          overview: simpleRes?.overview || '',
          checklistLevel: 'simple',
          matchedRefs: [],
          items: Array.isArray(simpleRes?.items) ? simpleRes.items : []
        });
      }

      // [B] 심화 체크리스트: 1차 관련 기획/시안 페이지 탐색 후 컴포넌트별 세부 정책 매핑
      let selectedVisualPages = [];
      let selectedPolicyPages = [];
      const matchedRefs = [];

      const allIndexText = pages
        .map((p, idx) => {
          const cleanPreview = (p.text || '').replace(/\[[^\]]*px\]/g, '').slice(0, 160).replace(/\s+/g, ' ');
          return `[#${idx}] ${p.docName}(${p.docType}) p.${p.pageNum}${p.imageUrl ? ' [시안O]' : ''} :: ${cleanPreview}`;
        })
        .join('\n');

      try {
        const locatorPrompt = `첨부된 [검증 화면 이미지]와 힌트("${hint || '없음'}")를 보고 아래 문서 인덱스에서 이 화면의 기능·입력 조건·버튼 동작·예외 정책이 담긴 페이지 번호(#숫자)를 골라 JSON으로 답하세요.
- visualIndexes: 동일 화면의 '[시안O]' 페이지 최대 2개
- policyIndexes: 해당 화면의 입력 규칙, 활성 조건, 버튼 클릭 이동, 에러/모달/토스트 케이스가 적힌 페이지 최대 10개

출력 JSON 형식:
{"detectedScreen":"화면명","visualIndexes":[0],"policyIndexes":[1,2]}

[인덱스]
${allIndexText.slice(0, 140000)}`;

        const located = await callGemini(
          apiKey,
          [screenshotPart, { text: locatorPrompt }],
          '당신은 QA 문서 매칭 엔진입니다. 반드시 유효한 JSON만 출력하세요.',
          true,
          0
        );
        const vIdxs = Array.isArray(located?.visualIndexes) ? located.visualIndexes.slice(0, 2) : [];
        const pIdxs = Array.isArray(located?.policyIndexes) ? located.policyIndexes.slice(0, 10) : [];
        selectedVisualPages = vIdxs.map(i => pages[i]).filter(p => p && p.imageUrl);
        selectedPolicyPages = pIdxs.map(i => pages[i]).filter(Boolean);
      } catch (e) {
        console.warn('Checklist locator fallback:', e.message);
      }

      if (selectedPolicyPages.length === 0) {
        selectedPolicyPages = pages.slice(0, 8);
      }

      selectedVisualPages.forEach((vp) => {
        matchedRefs.push({
          docId: vp.docId,
          docName: vp.docName,
          pageNum: vp.pageNum,
          imageUrl: vp.imageUrl
        });
      });

      const cleanPolicyContext = [...selectedVisualPages, ...selectedPolicyPages]
        .filter((v, idx, arr) => arr.findIndex(x => x.docId === v.docId && x.pageNum === v.pageNum) === idx)
        .map((p) => {
          const stripped = (p.text || '').replace(/\[[^\]]*px\]\s*/g, '');
          return `=== [${p.docName} (${p.docType}) - p.${p.pageNum}] ===\n${stripped || '(텍스트 없음)'}`;
        })
        .join('\n\n');

      const detailedPrompt = `[사용자 화면 힌트]: ${hint || '자동 감지'}

[연결된 기획·시안·정책 문서 발췌]
${cleanPolicyContext}

첨부된 화면에서 감지되는 모든 기능 컴포넌트('입력필드', '버튼', '셀렉터', '체크박스/라디오', '토글', '파일 업로더', '탭/이동', '기타 기능')를 상단부터 순서대로 추출하고, 위 기획·정책 문서의 세부 스펙을 결합해 **심화 기능 체크리스트**를 작성하세요.

[작성 규칙]:
1. 폰트 크기·색상·여백 등 단순 디자인 스타일은 제외하고 철저히 **기능 및 정책 동작**에만 집중하세요.
2. 각 컴포넌트별로 기획서에 정의된 세부 조건(필수/선택 여부, 허용 문자·글자수 제한, 포커스 아웃 처리, 버튼 활성/비활성 전환 조건, 클릭 시 이동 경로·팝업·토스트 노출, 중복/실패/초과 시 에러 문구 및 제한 정책 등)을 구체적인 테스트 확인 항목으로 쪼개어 부여하세요.
3. 문서에 상세 언급이 없는 화면 내 기능 요소라도 누락하지 말고 기본 동작 확인 항목을 함께 포함하세요.

출력 JSON 스키마:
{
  "screenTitle": "감지된 화면명",
  "overview": "화면 기능 및 적용된 기획 정책 범위 한 줄 요약",
  "items": [
    {
      "componentType": "입력필드 | 버튼 | 셀렉터 | 체크박스/라디오 | 토글 | 파일 업로더 | 탭/이동 | 기타 기능",
      "targetName": "영역 또는 요소명",
      "checkPoint": "구체적인 기능·정책 테스트 확인 항목",
      "specCriteria": "기획서 기반 정상 동작 기준 및 제약 조건 요약",
      "sourceRef": "근거 문서명 및 페이지/티켓 번호 (예: 피그마 p.19, DEVSCRUM-17531)"
    }
  ]
}`;

      const detailedRes = await callGemini(
        apiKey,
        [screenshotPart, { text: detailedPrompt }],
        '당신은 화면의 기능 컴포넌트와 기획 정책서를 결합해 실무용 QA 기능 체크리스트를 설계하는 수석 QA 엔지니어입니다. 반드시 JSON으로만 응답하세요.',
        true,
        2048,
        true
      );

return res.status(200).json({
        screenTitle: detailedRes?.screenTitle || hint || '심화 기능 체크리스트',
        overview: detailedRes?.overview || '',
        checklistLevel: 'detailed',
        matchedRefs,
        items: Array.isArray(detailedRes?.items) ? detailedRes.items : []
      });
    }

    // =========================================================================
    // MODE 4: 북마클릿 실시간 DOM/CSS 수치 × 피그마/기획 문서 정밀 대조 (빨간 박스 타겟팅)
    // =========================================================================
    if (mode === 'dom_audit') {
      const { hint = '', pageMeta = {}, elements = [], pages = [], useVisualScan = false, iconSheetDataUrl = '' } = body;
      if (!Array.isArray(elements) || elements.length === 0) {
        return res.status(400).json({ error: '화면에서 추출된 UI 요소 데이터가 없습니다.' });
      }

      let selectedVisualPages = [];
      let selectedPolicyPages = [];
      const matchedRefs = [];

      const visualCandidates = pages.filter((p) => p.imageUrl);

      if (pages.length > 0) {
        const rawHint = (hint || '').trim().toLowerCase();
        const hintWords = rawHint.split(/[\s/,_-]+/).filter((w) => w.length >= 2);
        const titleWords = ((pageMeta.title || '') + ' ' + (pageMeta.path || ''))
          .toLowerCase()
          .split(/[\s/,_.-]+/)
          .filter((w) => w.length >= 2 && !['http', 'https', 'html', 'admin', 'page'].includes(w));

        const seenTerms = new Set();
        const domTerms = [];
        for (const el of elements) {
          if (!el.text) continue;
          const isPlaceholder = el.text.startsWith('[플레이스홀더]');
          const cleaned = el.text
            .replace(/^\[플레이스홀더\]\s*/, '')
            .replace(/^\[아이콘[^\]]*\]\s*/, '')
            .replace(/\s*\[@인풋[^\]]*\]$/, '')
            .replace(/^•+.*$/, '')
            .trim()
            .toLowerCase();
          if (cleaned.length < 2 || cleaned.length > 42 || /^\d+$/.test(cleaned)) continue;
          if (seenTerms.has(cleaned)) continue;
          seenTerms.add(cleaned);

          let weight = 5;
          if (isPlaceholder) weight = 42;
          else if (['h1', 'h2', 'h3', 'h4'].includes(el.tag)) weight = 28;
          else if (['button', 'label', 'th', 'a', 'input'].includes(el.tag)) weight = 9;
          if (cleaned.length >= 6) weight += 4;
          domTerms.push({ term: cleaned, weight, isPh: isPlaceholder });
          if (domTerms.length >= 90) break;
        }

        const hasFilledInput = elements.some((el) => (el.state || '').includes('값입력됨'));

        const scoredPages = pages.map((p) => {
          const plain = ((p.docName || '') + ' ' + (p.text || ''))
            .replace(/\[[^\]]*\]/g, ' ')
            .replace(/\s+/g, ' ')
            .toLowerCase();
          let score = 0;
          let phHits = 0;

          if (rawHint.length >= 2 && plain.includes(rawHint)) score += 65;
          for (const hw of hintWords) {
            if (plain.includes(hw)) score += 25;
          }
          for (const tw of titleWords) {
            if (plain.includes(tw)) score += 8;
          }
          for (const dt of domTerms) {
            if (plain.includes(dt.term)) {
              score += dt.weight;
              if (dt.isPh) phHits++;
            }
          }
          if (p.imageUrl && !hasFilledInput) {
            if (plain.includes('초기') || plain.includes('미입력') || plain.includes('비활성')) score += 6;
            if (plain.includes('입력 완료') || plain.includes('오류 팝업') || plain.includes('에러 토스트')) score -= 10;
          }
          return { page: p, score, phHits, plainLen: plain.length };
        });

        const vScored = scoredPages
          .filter((sp) => sp.page.imageUrl)
          .map((sp) => {
            const phBonus = sp.phHits * 30;
            const prosePenalty = sp.phHits === 0 && sp.plainLen > 1800 ? -45 : 0;
            return { ...sp, vScore: sp.score > 0 ? Math.max(1, sp.score + phBonus + prosePenalty) : 0 };
          })
          .sort((a, b) => b.vScore - a.vScore);

        if (vScored.length > 0 && vScored[0].vScore > 0) {
          selectedVisualPages.push(vScored[0].page);
          if (useVisualScan) {
            for (let vi = 1; vi < Math.min(3, vScored.length); vi++) {
              if (vScored[vi].vScore >= Math.max(20, Math.round(vScored[0].vScore * 0.42))) {
                selectedVisualPages.push(vScored[vi].page);
              }
            }
          } else if (
            vScored.length > 1 &&
            vScored[1].vScore >= Math.max(30, Math.round(vScored[0].vScore * 0.8))
          ) {
            selectedVisualPages.push(vScored[1].page);
          }
        }

        const policyLimit = useVisualScan ? 4 : 3;
        selectedPolicyPages = scoredPages
          .filter(
            (sp) =>
              sp.score > 0 &&
              !selectedVisualPages.some(
                (vp) => vp.docId === sp.page.docId && vp.pageNum === sp.page.pageNum
              )
          )
          .sort((a, b) => b.score - a.score)
          .slice(0, policyLimit)
          .map((sp) => sp.page);

        if (selectedVisualPages.length === 0 && visualCandidates.length > 0) {
          selectedVisualPages = visualCandidates.slice(0, 1);
        }
        if (selectedPolicyPages.length === 0) {
          selectedPolicyPages = pages.slice(0, 3);
        }
      }

      selectedVisualPages.forEach((vp) => {
        matchedRefs.push({
          docId: vp.docId,
          docName: vp.docName,
          pageNum: vp.pageNum,
          imageUrl: vp.imageUrl
        });
      });

      const baseVisualPages = selectedVisualPages.slice(0, 1);
      const basePolicyPages = selectedPolicyPages.slice(0, 3);
      const combinedPolicyContext = [...baseVisualPages, ...basePolicyPages]
        .filter((v, idx, arr) => arr.findIndex((x) => x.docId === v.docId && x.pageNum === v.pageNum) === idx)
        .map((p) => `=== [${p.docName} (${p.docType}) - p.${p.pageNum}] ===\n${p.text || '(텍스트 없음)'}`)
        .join('\n\n');

      const formatDomLine = (el) => {
        const txt = el.text ? `"${el.text}"` : '""';
        const st = el.state ? ` 상태:${el.state}` : '';
        const asym = el.padDiff >= 2 ? `(쏠림${el.padDiff}px)` : '';
        const rad = el.radius && el.radius !== '0px' ? ` 곡률:${el.radius}` : '';
        const bg = el.bg && el.bg !== '투명' ? ` 배경:${el.bg}` : '';
        const bd = el.border ? ` 테두리:${el.border}` : '';
        return `[#${el.id}]<${el.tag}>${txt} (${el.x},${el.y} ${el.w}x${el.h}) 폰트:${el.fs}/${el.fw}/${el.color} 패딩:${el.pad}${asym}${rad}${bg}${bd}${st}`;
      };

      const domSpecLines = elements.slice(0, 260).map(formatDomLine).join('\n');

      // [트랙 A — Light Scan 베이스]: 이미지 간섭 없이 100% 일관된 수치·문구 전수 대조
      const baseSpecPrompt = `[사용자 화면 힌트]: ${hint || '자동 감지'}
[실제 브라우저 뷰포트]: ${pageMeta.vw || '-'}x${pageMeta.vh || '-'}px (페이지: ${pageMeta.title || '-'})
[피그마 사전 실측 태그 규칙]: 문서 내 각 문구 뒤 [ui:굵기:...|글자:#HEX|박스:WxH,곡률:R,상하쏠림:D,배경:#HEX,테두리:#HEX] 태그는 피그마 원본에서 직접 실측한 확정 스펙입니다. (반응형 가로폭 W는 무시하고 고정 세로 높이 H·곡률·상하쏠림·폰트 px·굵기·문구를 DOM 실측값과 1:1 비교하세요.)

[매칭된 피그마 텍스트 규격 태그 및 기획/정책 문서]
${combinedPolicyContext || '(연결된 문서 없음)'}

[실제 개발 화면에서 북마클릿이 실측한 DOM/CSS 요소 목록 (#ID)]
${domSpecLines}

위 [피그마 지정 폰트 사이즈 등급표 + 사전 실측 태그 + 기획 정책서]와 [실제 개발 화면 실측 DOM/CSS 요소 목록]을 1:1 전수 대조하여, 시안이나 정책과 다르게 구현된 모든 요소의 번호(id)를 빠짐없이 찾아내세요. (동일한 유형의 결함이 여러 요소에 반복되더라도 대표 1개만 적고 생략하지 말고 해당하는 모든 #ID를 각각 출력하세요!)

[절대 준수 — 오탐 방지 규칙]:
1. 반응형 가로폭(W) 정상 인정: 브라우저 창 크기에 맞춰 늘어나는 카드·폼·인풋·버튼의 가로 너비(W) 차이는 정상 동작이므로 절대 오류로 잡지 마세요. (단, 고정 세로 높이 H, 폰트 크기, 볼드 굵기, 상하 패딩 쏠림, 좌측 정렬 축 x 어긋남은 엄격히 검출!)
2. 디자인 시스템 비활성 컬러 정상 인정: 입력 전 초기 상태에서 메인 버튼 배경이 연한 파스텔 하늘색(#9EDEFF 계열 + 흰색 글씨)이거나 보조 버튼이 연한 아이스 블루(#EBF7FF + #00A8FF 글씨)인 것은 100% 정상 구현입니다.
3. 반드시 목록에 존재하는 정확한 정수 id(#숫자)에 매핑하세요.

[5대 핵심 수치·정책 적발 트랙]:
1. 폰트 사이즈(fs) & 볼드 굵기(fw) 불일치 (1px 차이 및 Bold/SemiBold/Medium 누락 전수 검출)
2. 문구·오탈자·플레이스홀더·필수/선택 표기·초기 disabled/checked 상태 위반
3. 컴포넌트 높이(H)·상하 패딩 쏠림(2px 이상)·곡률(radius) 불일치
4. 정렬 축(x, y) 어긋남 (좌측 시작 x축 또는 동일 행 요소의 수직 중앙 어긋남)
5. 요소 간 세로 간격 불일치

출력 JSON 스키마:
{
  "screenTitle": "매칭된 화면명",
  "overview": "대조 결과 한 줄 요약",
  "mismatches": [
    {
      "id": 12,
      "category": "폰트/볼드 | 문구/정책 | 여백/크기 | 정렬/상태",
      "severity": "Major | Minor",
      "badge": "화면 빨간 박스에 붙일 18자 이내 핵심 라벨 (예: 볼드 누락 400→700, 폰트 15px→16px)",
      "expected": "시안/기획 기준값",
      "actual": "실제 화면 측정값",
      "summary": "Jira 등록용 한 줄 써머리 ({화면명}에서 {요소}가 {현상} 됨)",
      "sourceRef": "근거 문서 및 페이지 (예: 피그마 p.11)"
    }
  ]
}`;

      const baseAuditPromise = callGemini(
        apiKey,
        [{ text: baseSpecPrompt }],
        '당신은 피그마 시안 수치 태그·기획서와 실제 웹 DOM/CSS 실측 데이터를 1:1 전수 대조하여 어긋난 모든 요소의 ID를 일관되게 골라내는 수석 QA 검수 엔진입니다. 반드시 JSON으로만 응답하세요.',
        true,
        0,
        'specs_only'
      );

      // Light Scan이면 베이스 결과 즉시 반환
      if (!useVisualScan) {
        const baseRes = await baseAuditPromise;
        return res.status(200).json({
          screenTitle: baseRes?.screenTitle || hint || '실시간 DOM 시안 대조',
          overview: baseRes?.overview || '',
          matchedRefs,
          mismatches: Array.isArray(baseRes?.mismatches) ? baseRes.mismatches : []
        });
      }

      // [트랙 B — Deep Scan 추가 시각·아이콘 핀셋 대조]: 트랙 A와 병렬 실행 후 결과 합산!
      const visualAuditPromise = (async () => {
        try {
          const figmaImageParts = [];
          await Promise.all(
            selectedVisualPages.slice(0, 2).map(async (vp) => {
              const imgPart = await fetchImageAsInlineData(vp.imageUrl);
              if (imgPart) {
                figmaImageParts.push({
                  label: `[피그마 기준 시안 이미지: ${vp.docName} - p.${vp.pageNum}]`,
                  part: imgPart
                });
              }
            })
          );
          if (figmaImageParts.length === 0) return { mismatches: [] };

          // 아이콘·토글·인풋 부속 버튼 요소만 집중 추출하여 AI 시각 주의력을 100% 아이콘/시각 상태에 집중
          const iconFocusElements = elements.filter((el) => {
            const t = el.text || '';
            const s = el.state || '';
            return (
              t.includes('[아이콘') ||
              t.includes('[@인풋') ||
              s.includes('아이콘단서=') ||
              s.includes('실측눈아이콘모양=') ||
              s.includes('연결인풋=') ||
              el.tag === 'svg' ||
              el.tag === 'img'
            );
          });

          const focusLines = (iconFocusElements.length > 0 ? iconFocusElements : elements.slice(0, 80))
            .map(formatDomLine)
            .join('\n');

          const vParts = [];
          figmaImageParts.forEach((fp) => {
            vParts.push({ text: fp.label });
            vParts.push(fp.part);
          });

          const iconSheetPart = iconSheetDataUrl ? parseDataUrl(iconSheetDataUrl) : null;
          if (iconSheetPart) {
            vParts.push({
              text: '[실제 개발 웹 화면 아이콘 실물 타일 시트 — 각 칸 상단 "#숫자"가 아래 아이콘 요소 목록의 [#ID]와 1:1 대응됩니다]'
            });
            vParts.push(iconSheetPart);
          }

          const deepPolicySnippet = [...selectedVisualPages.slice(0, 2), ...selectedPolicyPages.slice(0, 3)]
            .filter((v, idx, arr) => arr.findIndex((x) => x.docId === v.docId && x.pageNum === v.pageNum) === idx)
            .map((p) => `[${p.docName} p.${p.pageNum}]\n${(p.text || '').replace(/\[ui:[^\]]*\]/g, '').slice(0, 3500)}`)
            .join('\n\n');

          vParts.push({
            text: `[화면 힌트]: ${hint || pageMeta.title || '자동 감지'}

[관련 기획/시안 텍스트 발췌]
${deepPolicySnippet}

[검증 대상 실제 웹 화면의 아이콘·토글·시각 컴포넌트 목록 (#ID)]
${focusLines}

첨부된 [피그마 기준 시안 이미지]와 [실제 개발 웹 화면 아이콘 실물 타일 시트 + 실측 상태값]을 1:1 시각 대조하여 모양이나 초기 상태가 다른 모든 아이콘/시각 요소의 #ID를 찾아내세요.

[절대 준수 규칙 — 중복 유형 생략 절대 금지!]:
1. 화면에 '비밀번호' 입력란의 눈 아이콘과 '비밀번호 확인' 입력란의 눈 아이콘이 **2개**(또는 N개) 존재하고 둘 다 시안과 초기 모양이 다르다면, **절대 1개만 대표로 적고 끝내지 마세요!** 반드시 잘못된 눈 아이콘 **모든 #ID(2개면 2개 전부)**를 각각 별도의 mismatch 항목으로 빠짐없이 출력하세요.
2. 각 눈 아이콘의 상태값('실측눈아이콘모양=사선그어진_가림눈(eye-off)' vs '사선없는_일반열린눈(eye-open)') 및 타일 시트의 실제 그림을 [피그마 기준 시안 이미지]의 인풋 우측 눈 아이콘에 대각선 사선이 있는지 여부와 직접 비교하세요. 일반적인 웹 관습으로 임의 정상 처리하는 것을 절대 금지합니다.
3. 그 외 체크박스, 드롭다운 화살표, 닫기/삭제 아이콘, 로고/그래픽 등 텍스트 수치만으로 알 수 없는 시각적 형태 불일치도 모두 검출하세요.

출력 JSON 스키마:
{
  "mismatches": [
    {
      "id": 12,
      "category": "아이콘",
      "severity": "Major | Minor",
      "badge": "눈 아이콘 상태 반전",
      "expected": "피그마 시안 기준 아이콘 형태 (예: 초기 사선 없는 일반 눈 아이콘)",
      "actual": "실제 화면 아이콘 형태 (예: 대각선 사선이 그어진 가림 눈 아이콘 노출)",
      "summary": "{화면명}에서 {위치 예: 비밀번호 입력란 / 비밀번호 확인 입력란} 우측 눈 아이콘 초기 상태가 시안과 다르게 노출 됨",
      "sourceRef": "근거 시안 페이지 (예: 피그마 p.19)"
    }
  ]
}`
          });

          return await callGemini(
            apiKey,
            vParts,
            '당신은 피그마 시안 이미지와 실제 웹 아이콘 실물 타일 시트를 1:1 대조하여 시각적 형태가 어긋난 모든 아이콘 #ID를 단 하나도 빠뜨리지 않고 전수 적발하는 시각 검수 전문 엔진입니다. 동일 결함이 2개 이상의 요소에 있으면 모든 #ID를 각각 출력하세요. 반드시 JSON으로만 응답하세요.',
            true,
            256,
            true
          );
        } catch (vErr) {
          console.warn('Deep visual track fallback:', vErr.message);
          return { mismatches: [] };
        }
      })();

      const [baseRes, visualRes] = await Promise.all([baseAuditPromise, visualAuditPromise]);

      const mergedMap = new Map();
      const baseList = Array.isArray(baseRes?.mismatches) ? baseRes.mismatches : [];
      const visualList = Array.isArray(visualRes?.mismatches) ? visualRes.mismatches : [];

      for (const item of baseList) {
        const numId = Number(item?.id);
        if (numId > 0 && !mergedMap.has(numId)) {
          mergedMap.set(numId, item);
        }
      }
      for (const vItem of visualList) {
        const numId = Number(vItem?.id);
        if (numId > 0) {
          // 아이콘 시각 검수에서 잡힌 항목은 덮어쓰거나 신규 추가하여 100% 보존
          mergedMap.set(numId, vItem);
        }
      }

      const mergedMismatches = Array.from(mergedMap.values()).sort(
        (a, b) => Number(a.id) - Number(b.id)
      );

      return res.status(200).json({
        screenTitle: baseRes?.screenTitle || hint || '실시간 DOM + 시안 정밀 대조',
        overview: baseRes?.overview || '',
        matchedRefs,
        mismatches: mergedMismatches
      });
    }

    return res.status(400).json({ error: '알 수 없는 요청 모드입니다.' });
  } catch (error) {
    console.error('AI Agent API Error:', error);
    return res.status(500).json({
      error: error?.message || 'AI 분석 중 서버 오류가 발생했습니다.'
    });
  }
}