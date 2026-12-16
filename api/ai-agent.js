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
let cachedModelsKey = '';

async function getAvailableModels(apiKey) {
  if (cachedModels && cachedModels.length > 0 && cachedModelsKey === apiKey) return cachedModels;
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=${apiKey}`);
    if (res.ok) {
      const data = await res.json();
      const score = (name) => {
        if (/tts|image|audio|speech|live|robotics|embedding|aqa|computer-use|banana|cyber|transcribe|genie|omni|veo|pro|neon|carbon|argon|2\.0-|1\.5-/i.test(name)) {
          return -9999;
        }
        let s = 0;
        if (name === 'gemini-3.8-flash') s += 990;
        else if (name === 'gemini-4-hydrogen') s += 960;
        else if (name === 'gemini-3.6-flash') s += 930;
        else if (name === 'gemini-3-flash' || name === 'gemini-3-flash-preview') s += 900;
        else if (name === 'gemini-flash-latest') s += 860;
        else if (name === 'gemini-2.5-flash') s += 810;
        else if (name === 'gemini-3.5-flash-lite') s += 740;
        if (name.includes('flash') && !name.includes('lite')) s += 100;
        if (name.includes('exp')) s -= 300;
        return s;
      };

      const list = (data.models || [])
        .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
        .map((m) => (m.name || '').replace(/^models\//, ''))
        .filter((id) => id.startsWith('gemini-') && score(id) > 0)
        .sort((a, b) => score(b) - score(a));

      if (list.length > 0) {
        cachedModelsKey = apiKey;
        cachedModels = process.env.GEMINI_MODEL
          ? [process.env.GEMINI_MODEL, ...list.filter((m) => m !== process.env.GEMINI_MODEL)]
          : list.slice(0, 5);
        return cachedModels;
      }
    }
  } catch (e) {
    console.warn('ListModels 조회 실패, 기본 모델 폴백 사용:', e.message);
  }
  const fallback = ['gemini-3.8-flash', 'gemini-4-hydrogen', 'gemini-3.6-flash', 'gemini-flash-latest'];
  return process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL, ...fallback] : fallback;
}

// 429(한도 초과) 걸린 모델을 15분간 기억하여 재호출 지연 없이 즉시 다음 모델로 우회
const quotaCooldownMap = new Map();

async function callGemini(apiKey, parts, systemInstruction, expectJson = true, thinkingBudget = null, highRes = false) {
  const rawCandidates = await getAvailableModels(apiKey);
  const now = Date.now();

const inputParts = typeof parts !== 'undefined' ? parts : arguments[1];
  const rawPartsList = Array.isArray(inputParts) ? inputParts : [inputParts];
  const preparedParts = rawPartsList
    .filter(Boolean)
    .map((p) => (typeof p === 'string' ? { text: p } : p))
    .filter((p) => (typeof p.text === 'string' && p.text.length > 0) || p.inlineData || p.inline_data);

// API 키에서 실제 활성화가 검증된 상위 Flash/Hydrogen 모델(lite 제외 우선) 최대 2개만 정예 호출
  const nonLitePool = rawCandidates.filter((m) => !m.includes('lite'));
  const cleanPool = nonLitePool.length > 0 ? nonLitePool : rawCandidates;
  const activePool = cleanPool.filter((m) => (quotaCooldownMap.get(m) || 0) < now);
  const candidates = (activePool.length > 0 ? activePool : cleanPool).slice(0, 2);
  const callStartedAt = Date.now();

  let primaryError = null;
  let lastError = null;

  for (let mIdx = 0; mIdx < candidates.length; mIdx++) {
    const model = candidates[mIdx];
    const elapsedMs = Date.now() - callStartedAt;
    if (elapsedMs > 44000) break;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
    const isGen3Plus = /^gemini-[34]|-latest$/i.test(model);
    const isGen25 = model.includes('2.5');
    const useThinking = thinkingBudget !== null && (isGen3Plus || isGen25);
    const useHighResMedia = mIdx === 0 && highRes === true && (isGen3Plus || isGen25);

    const buildPayload = (withThinking, withHighRes) => {
      const genCfg = {
        maxOutputTokens: 16384,
        ...(expectJson ? { responseMimeType: 'application/json' } : {}),
        ...(withHighRes ? { mediaResolution: 'MEDIA_RESOLUTION_HIGH' } : {})
      };
      if (withThinking) {
        genCfg.thinkingConfig = isGen3Plus
          ? { thinkingLevel: thinkingBudget >= 4096 ? 'MEDIUM' : 'LOW' }
          : { thinkingBudget: Math.min(thinkingBudget, 1024) };
      }
      return {
        contents: [{ role: 'user', parts: preparedParts }],
        ...(systemInstruction ? { systemInstruction: { parts: [{ text: systemInstruction }] } } : {}),
        generationConfig: genCfg
      };
    };

    const perModelTimeoutMs = mIdx === 0 ? 32000 : Math.max(12000, 52000 - elapsedMs);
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

      const rawText = await res.text();
      let data = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        primaryError = new Error(`[${model}] 비정상 응답 수신 (HTTP ${res.status})`);
        continue;
      }

      if (!res.ok) {
        const errMsg = data?.error?.message || `HTTP ${res.status}`;
        if (
          res.status === 401 ||
          (res.status === 403 && /key|referer|blocked|permission|has not been used/i.test(errMsg))
        ) {
          throw new Error(`API 키 설정 확인 필요 (${res.status}): ${errMsg}`);
        }
        if (res.status === 429) {
          quotaCooldownMap.set(model, Date.now() + 60 * 1000);
        } else if (res.status === 404 || /not found|no longer available/i.test(errMsg)) {
          quotaCooldownMap.set(model, Date.now() + 60 * 60 * 1000);
        }
        primaryError = new Error(`[${model}] ${errMsg}`);
        continue;
      }

      const partsOut = data?.candidates?.[0]?.content?.parts || [];
      const outText = partsOut
        .filter((p) => !p?.thought && typeof p?.text === 'string')
        .map((p) => p.text)
        .join('\n')
        .trim();

      if (!outText) {
        const reason = data?.candidates?.[0]?.finishReason || data?.promptFeedback?.blockReason || 'EMPTY';
        primaryError = new Error(`[${model}] 빈 응답이 반환되었습니다 (사유: ${reason})`);
        continue;
      }

      if (!expectJson) {
        return outText;
      }

      const cleanedJson = outText
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      try {
        return JSON.parse(cleanedJson);
      } catch {
        const firstBrace = cleanedJson.indexOf('{');
        const lastBrace = cleanedJson.lastIndexOf('}');
        if (firstBrace !== -1 && lastBrace > firstBrace) {
          try {
            return JSON.parse(cleanedJson.slice(firstBrace, lastBrace + 1));
          } catch {}
        }
        primaryError = new Error(`[${model}] JSON 응답 파싱 실패`);
        continue;
      }
    } catch (err) {
      if (err?.message?.startsWith('API 키 설정 확인 필요')) {
        throw err;
      }
      quotaCooldownMap.set(model, Date.now() + 90 * 1000);
      const isAborted = err?.name === 'AbortError' || /aborted|timeout/i.test(err?.message || '');
      const netErr = new Error(
        `[${model}] ${isAborted ? `응답 시간 초과(${Math.round(perModelTimeoutMs / 1000)}초)` : err?.message || '호출 오류'}`
      );
      if (!primaryError) primaryError = netErr;
      lastError = netErr;
      continue;
    }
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

      const round1 = (v) => Math.round(v * 10) / 10;
      const stripTags = (s) =>
        String(s || '')
          .replace(/\[프레임규격:[^\]]*\]/g, ' ')
          .replace(/\[UI수치인덱싱:[^\]]*\]/g, ' ')
          .replace(/\[x:[^\]]*\]/g, ' ')
          .replace(/\[ui:[^\]]*\]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();

      const cleanDomText = (raw) =>
        String(raw || '')
          .replace(/^\[플레이스홀더\]\s*/, '')
          .replace(/^\[아이콘[^\]]*\](\([^)]*\))?\s*/, '')
          .replace(/\s*\[@인풋[^\]]*\]$/, '')
          .replace(/^•+.*$/, '')
          .replace(/\s+/g, ' ')
          .trim();

      const looseKey = (s) =>
        String(s || '')
          .toLowerCase()
          .replace(/[\s.,!?·•*+><()[\]\-_:/|"'`~]+/g, '');

      const diceSimilarity = (a, b) => {
        const s1 = looseKey(a);
        const s2 = looseKey(b);
        if (!s1 || !s2) return 0;
        if (s1 === s2) return 1;
        if (s1.length < 2 || s2.length < 2) return 0;
        const bg1 = new Map();
        for (let i = 0; i < s1.length - 1; i++) {
          const g = s1.slice(i, i + 2);
          bg1.set(g, (bg1.get(g) || 0) + 1);
        }
        let hit = 0;
        for (let i = 0; i < s2.length - 1; i++) {
          const g = s2.slice(i, i + 2);
          const cnt = bg1.get(g) || 0;
          if (cnt > 0) {
            bg1.set(g, cnt - 1);
            hit++;
          }
        }
        return (2 * hit) / (s1.length - 1 + s2.length - 1);
      };

      const getModeNumber = (nums, tol = 1.5) => {
        if (!nums.length) return null;
        let bestVal = nums[0];
        let bestCnt = 0;
        for (let i = 0; i < nums.length; i++) {
          const cluster = nums.filter((n) => Math.abs(n - nums[i]) <= tol);
          if (cluster.length > bestCnt) {
            bestCnt = cluster.length;
            const sorted = cluster.slice().sort((a, b) => a - b);
            bestVal = sorted[sorted.length >> 1];
          }
        }
        return bestCnt >= 2 ? round1(bestVal) : null;
      };

      // 1. 기준 시안 및 정책 페이지 매칭 (태그 간섭 완전 제거)
      let selectedVisualPages = [];
      let selectedPolicyPages = [];
      const matchedRefs = [];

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
          const isPh = (el.text || '').startsWith('[플레이스홀더]');
          const cleaned = cleanDomText(el.text).toLowerCase();
          if (cleaned.length < 2 || cleaned.length > 44 || /^\d+$/.test(cleaned)) continue;
          if (seenTerms.has(cleaned)) continue;
          seenTerms.add(cleaned);
          let weight = 6;
          if (isPh) weight = 45;
          else if (['h1', 'h2', 'h3', 'h4'].includes(el.tag)) weight = 30;
          else if (['button', 'label', 'th', 'a', 'input'].includes(el.tag)) weight = 12;
          domTerms.push({ term: cleaned, weight, isPh });
          if (domTerms.length >= 95) break;
        }

        const hasFilledInput = elements.some((el) => (el.state || '').includes('값입력됨'));

        const scoredPages = pages.map((p) => {
          const rawTxt = p.text || '';
          const plain = ((p.docName || '') + ' ' + stripTags(rawTxt)).toLowerCase();
          const hasFigmaCoords = /\[x:-?\d+\|y:-?\d+\|w:\d+\|\d+px\]/.test(rawTxt);
          let score = 0;
          let phHits = 0;

          if (rawHint.length >= 2 && plain.includes(rawHint)) score += 70;
          for (const hw of hintWords) if (plain.includes(hw)) score += 26;
          for (const tw of titleWords) if (plain.includes(tw)) score += 8;
          for (const dt of domTerms) {
            if (plain.includes(dt.term)) {
              score += dt.weight;
              if (dt.isPh) phHits++;
            }
          }
          if ((p.imageUrl || hasFigmaCoords) && !hasFilledInput) {
            if (plain.includes('초기') || plain.includes('미입력') || plain.includes('비활성')) score += 8;
            if (plain.includes('입력 완료') || plain.includes('오류 팝업') || plain.includes('에러 토스트')) score -= 14;
          }
          return { page: p, score, phHits, hasFigmaCoords, plainLen: plain.length };
        });

        const vScored = scoredPages
          .filter((sp) => sp.page.imageUrl || sp.hasFigmaCoords)
          .map((sp) => {
            const coordBonus = sp.hasFigmaCoords ? 25 : 0;
            const phBonus = sp.phHits * 35;
            const prosePenalty = sp.phHits === 0 && sp.plainLen > 1800 ? -45 : 0;
            return { ...sp, vScore: sp.score > 0 ? Math.max(1, sp.score + coordBonus + phBonus + prosePenalty) : 0 };
          })
          .sort((a, b) => b.vScore - a.vScore);

        if (vScored.length > 0 && vScored[0].vScore > 0) {
          selectedVisualPages.push(vScored[0].page);
          if (
            useVisualScan &&
            vScored.length > 1 &&
            vScored[1].vScore >= Math.max(40, Math.round(vScored[0].vScore * 0.85))
          ) {
            selectedVisualPages.push(vScored[1].page);
          }
        } else {
          const fallbackV = pages.filter((p) => p.imageUrl || /\[x:-?\d+\|/.test(p.text || ''));
          if (fallbackV.length > 0) selectedVisualPages = [fallbackV[0]];
        }

        selectedPolicyPages = scoredPages
          .filter(
            (sp) =>
              sp.score > 0 &&
              !selectedVisualPages.some((vp) => vp.docId === sp.page.docId && vp.pageNum === sp.page.pageNum)
          )
          .sort((a, b) => b.score - a.score)
          .slice(0, 4)
          .map((sp) => sp.page);
      }

      selectedVisualPages.forEach((vp) => {
        matchedRefs.push({
          docId: vp.docId,
          docName: vp.docName,
          pageNum: vp.pageNum,
          imageUrl: vp.imageUrl
        });
      });

      // 2. 피그마 사전 수치 태그 파서 & 100% 결정론적 JS 수학·기하학 정렬 검수 엔진
      const parseFigmaSpecItems = (specPage) => {
        if (!specPage || !specPage.text) return { frameW: 1920, frameH: 1080, items: [] };
        const txt = specPage.text;
        const fm = /\[프레임규격:(\d+)x(\d+)px\]/.exec(txt);
        const frameW = fm ? Number(fm[1]) : 1920;
        const frameH = fm ? Number(fm[2]) : 1080;
        const items = [];
        const lines = txt.split('\n');
        const re = /\[x:(-?\d+)\|y:(-?\d+)\|w:(\d+)\|(\d+)px\]\s*(.+?)(?:\s*\[ui:([^\]]+)\])?$/;
        for (const line of lines) {
          const m = re.exec(line.trim());
          if (!m) continue;
          const rawText = m[5].replace(/\s+/g, ' ').trim();
          if (!rawText) continue;
          const uiStr = m[6] || '';
          let fw = null;
          let color = '';
          let box = null;
          if (uiStr) {
            const fwm = /굵기:(\d+)/.exec(uiStr);
            if (fwm) fw = Number(fwm[1]);
            const cm = /글자:(#[0-9A-Fa-f]{6})/.exec(uiStr);
            if (cm) color = cm[1].toUpperCase();
            const bm = /박스:(\d+)x(\d+),곡률:(\d+),상하쏠림:(\d+),배경:(#[0-9A-Fa-f]{6})(?:,테두리:(#[0-9A-Fa-f]{6}))?/.exec(uiStr);
            if (bm) {
              box = {
                w: Number(bm[1]),
                h: Number(bm[2]),
                radius: Number(bm[3]),
                padAsym: Number(bm[4]),
                bg: bm[5].toUpperCase(),
                border: bm[6] ? bm[6].toUpperCase() : ''
              };
            }
          }
          items.push({
            idx: items.length,
            x: Number(m[1]),
            y: Number(m[2]),
            w: Number(m[3]),
            fs: Number(m[4]),
            text: rawText,
            key: looseKey(rawText),
            fw,
            color,
            box
          });
        }
        return { frameW, frameH, items };
      };

      const primaryPage = selectedVisualPages[0] || null;
      const srcLabel = primaryPage ? `${primaryPage.docName} p.${primaryPage.pageNum}` : '시안 규격';
      const screenName =
        hint ||
        elements.find((e) => ['h1', 'h2', 'h3'].includes(e.tag) && cleanDomText(e.text))?.text ||
        pageMeta.title ||
        '현재 화면';
      const { frameW, items: figItems } = parseFigmaSpecItems(primaryPage);

      const jsIssues = [];
      const issueKeySet = new Set();
      const pushIssue = (id, category, severity, badge, expected, actual, summary) => {
        const k = `${id}::${category}`;
        if (issueKeySet.has(k)) return;
        issueKeySet.add(k);
        jsIssues.push({
          id: Number(id),
          category,
          severity,
          badge: String(badge).slice(0, 22),
          expected,
          actual,
          summary,
          sourceRef: srcLabel
        });
      };

      // DOM 요소 전처리 (외곽 박스 좌표 우선 활용)
      const domNodes = elements.map((el) => {
        const cText = cleanDomText(el.text);
        const isPh = (el.text || '').startsWith('[플레이스홀더]');
        const isIconOnly = (el.text || '').startsWith('[아이콘') || el.tag === 'svg' || el.tag === 'img';
        const bX = typeof el.boxX === 'number' ? el.boxX : el.x;
        const bY = typeof el.boxY === 'number' ? el.boxY : el.y;
        const bW = typeof el.boxW === 'number' ? el.boxW : el.w;
        const bH = typeof el.boxH === 'number' ? el.boxH : el.h;
        const bRad = parseFloat(el.boxRadius ?? el.radius) || 0;
        const fsNum = parseFloat(el.fs) || 0;
        const fwNum = parseInt(el.fw, 10) || (el.fw === 'bold' ? 700 : 400);
        return {
          ...el,
          cText,
          key: looseKey(cText),
          isPh,
          isIconOnly,
          bX,
          bY,
          bW,
          bH,
          bRad,
          fsNum,
          fwNum
        };
      });

      // 2-1. DOM ↔ 피그마 1:1 정밀 매칭 (우측 기획표 대신 UI 시안 프레임 우선 선택 & 병합 텍스트 오탐 차단)
      const pairedFigByDomId = new Map();
      const usedFigIdx = new Set();
      const textDomNodes = domNodes.filter((d) => !d.isIconOnly && d.cText.length >= 1);

      const figAnchorXs = figItems.filter((f) => f.box && f.box.w >= 120).map((f) => f.x);
      const figMainX = getModeNumber(figAnchorXs, 40) ?? Math.round(frameW * 0.32);

      const pickBestFigCandidate = (cands, dn) => {
        if (cands.length === 1) return cands[0];
        const wantsBox = ['input', 'select', 'textarea', 'button'].includes(dn.tag);
        return cands
          .slice()
          .sort((a, b) => {
            const boxScoreA = wantsBox && a.box ? -300 : a.box ? -90 : 0;
            const boxScoreB = wantsBox && b.box ? -300 : b.box ? -90 : 0;
            const distXA = Math.abs(a.x - figMainX);
            const distXB = Math.abs(b.x - figMainX);
            return boxScoreA + distXA - (boxScoreB + distXB);
          })[0];
      };

      for (const dn of textDomNodes) {
        const exactCands = figItems.filter((f) => !usedFigIdx.has(f.idx) && f.text === dn.cText);
        if (exactCands.length > 0) {
          const picked = pickBestFigCandidate(exactCands, dn);
          usedFigIdx.add(picked.idx);
          pairedFigByDomId.set(dn.id, { fig: picked, matchType: 'exact' });
        }
      }

      for (const dn of textDomNodes) {
        if (pairedFigByDomId.has(dn.id) || dn.key.length < 2) continue;
        const looseCands = figItems.filter((f) => !usedFigIdx.has(f.idx) && f.key === dn.key);
        if (looseCands.length > 0) {
          const picked = pickBestFigCandidate(looseCands, dn);
          usedFigIdx.add(picked.idx);
          pairedFigByDomId.set(dn.id, { fig: picked, matchType: 'loose' });
          const strippedFig = picked.text.replace(/^[\s+*·•>-]+|[\s+*·•<-]+$/g, '');
          const strippedDom = dn.cText.replace(/^[\s+*·•>-]+|[\s+*·•<-]+$/g, '');
          if (strippedFig !== strippedDom && !(dn.state || '').includes('값입력됨')) {
            pushIssue(
              dn.id,
              '문구/정책',
              'Minor',
              '문구·띄어쓰기 불일치',
              `"${picked.text}"`,
              `"${dn.cText}"`,
              `${screenName}에서 "${dn.cText}" 문구(띄어쓰기/부호)가 시안("${picked.text}")과 다르게 노출 됨`
            );
          }
        }
      }

      const allDomKeys = new Set(textDomNodes.map((d) => d.key));
      const allFigKeys = new Set(figItems.map((f) => f.key));
      for (const dn of textDomNodes) {
        if (pairedFigByDomId.has(dn.id) || dn.cText.length < 3 || dn.cText.length > 48) continue;
        if (allFigKeys.has(dn.key) || (dn.state || '').includes('값입력됨')) continue;
        // 구형 인덱싱 문서에 '닫기 회 원가입하기'처럼 타 버튼과 병합된 문자열이 있을 경우 오탐 방지
        const isMergedArtifact = figItems.some(
          (f) => f.key.length >= dn.key.length + 2 && (f.key.startsWith(dn.key) || f.key.endsWith(dn.key))
        );
        if (isMergedArtifact) continue;

        let bestFig = null;
        let bestSim = 0;
        for (const f of figItems) {
          if (usedFigIdx.has(f.idx) || allDomKeys.has(f.key) || f.text.length < 3) continue;
          if (Math.abs(f.fs - dn.fsNum) > 6) continue;
          if (Math.abs(f.key.length - dn.key.length) > Math.max(3, Math.round(dn.key.length * 0.35))) continue;
          const sim = diceSimilarity(dn.cText, f.text);
          if (sim >= 0.68 && sim > bestSim) {
            bestSim = sim;
            bestFig = f;
          }
        }
        if (bestFig) {
          usedFigIdx.add(bestFig.idx);
          pairedFigByDomId.set(dn.id, { fig: bestFig, matchType: 'fuzzy' });
          pushIssue(
            dn.id,
            '문구/정책',
            'Major',
            '문구/오탈자 불일치',
            `"${bestFig.text}"`,
            `"${dn.cText}"`,
            `${screenName}에서 "${bestFig.text}" 문구가 "${dn.cText}"(으)로 시안과 다르게 노출 됨`
          );
        }
      }

      // 2-2. 폰트 크기(px) · 볼드 굵기(fw) · 박스 높이(H) · 곡률 · 상하 패딩 쏠림 수학 공식 비교
      const isBoxControlTag = (tag) => ['input', 'select', 'textarea', 'button'].includes(tag);
      for (const dn of domNodes) {
        const pair = pairedFigByDomId.get(dn.id);
        const fig = pair ? pair.fig : null;

        if (fig && dn.fsNum > 0) {
          const fsErr = Math.abs(dn.fsNum - fig.fs) >= 0.9;
          const figBold = fig.fw !== null ? fig.fw >= 600 : null;
          const domBold = dn.fwNum >= 580;
          const fwErr = figBold !== null && figBold !== domBold;

          if (fsErr && fwErr) {
            pushIssue(
              dn.id,
              '폰트/볼드',
              'Minor',
              `폰트·볼드 ${dn.fsNum}px/${dn.fwNum}`,
              `${fig.fs}px / ${figBold ? `Bold(${fig.fw})` : `일반(${fig.fw})`}`,
              `${dn.fsNum}px / ${domBold ? `Bold(${dn.fwNum})` : `일반(${dn.fwNum})`}`,
              `${screenName}에서 "${dn.cText.slice(0, 18)}"의 폰트 크기 및 굵기가 시안과 다르게 적용 됨`
            );
          } else if (fsErr) {
            pushIssue(
              dn.id,
              '폰트/볼드',
              'Minor',
              `폰트 ${dn.fsNum}px→${fig.fs}px`,
              `${fig.fs}px`,
              `${dn.fsNum}px`,
              `${screenName}에서 "${dn.cText.slice(0, 18)}" 폰트 크기가 시안(${fig.fs}px)과 다른 ${dn.fsNum}px로 노출 됨`
            );
          } else if (fwErr) {
            pushIssue(
              dn.id,
              '폰트/볼드',
              'Minor',
              figBold ? `볼드 누락 ${dn.fwNum}→${fig.fw}` : `불필요 볼드 ${dn.fwNum}→400`,
              figBold ? `Bold(${fig.fw})` : `일반(${fig.fw})`,
              `${dn.fwNum}`,
              `${screenName}에서 "${dn.cText.slice(0, 18)}" 폰트 굵기가 시안(${fig.fw})과 다른 ${dn.fwNum}으로 적용 됨`
            );
          }
        }

        const isStyledBtnLink = dn.tag === 'a' && dn.bH >= 32 && (dn.bg !== '투명' || !!dn.border);
        if (isBoxControlTag(dn.tag) || isStyledBtnLink) {
          const inpTypeMatch = /type=([a-z]+)/.exec(dn.state || '');
          const isChkOrRadio = inpTypeMatch && ['checkbox', 'radio'].includes(inpTypeMatch[1]);
          if (!isChkOrRadio) {
            if (fig?.box && fig.box.h >= 24 && Math.abs(dn.bH - fig.box.h) >= 2) {
              pushIssue(
                dn.id,
                '여백/크기',
                'Minor',
                `높이 ${Math.round(dn.bH)}px→${fig.box.h}px`,
                `세로 높이 ${fig.box.h}px`,
                `세로 높이 ${round1(dn.bH)}px`,
                `${screenName}에서 "${(dn.cText || dn.tag).slice(0, 16)}" 세로 높이가 시안(${fig.box.h}px)과 다르게 구현 됨`
              );
            } else if (fig?.box && fig.box.radius <= 32 && Math.abs(dn.bRad - fig.box.radius) >= 2.5) {
              pushIssue(
                dn.id,
                '여백/크기',
                'Minor',
                `곡률 ${Math.round(dn.bRad)}px→${fig.box.radius}px`,
                `border-radius ${fig.box.radius}px`,
                `border-radius ${round1(dn.bRad)}px`,
                `${screenName}에서 "${(dn.cText || dn.tag).slice(0, 16)}" 모서리 곡률이 시안(${fig.box.radius}px)과 다름`
              );
            }

            // 단일 행 인풋·버튼(높이 26~72px) 내부 플레이스홀더/문구의 상하 수직 중앙 쏠림 독립 검출
            const vShiftVal = typeof dn.vShift === 'number' ? dn.vShift : 0;
            const isInputLike = ['input', 'select', 'textarea'].includes(dn.tag);
            const shiftThr = isInputLike ? 1.25 : 1.6;
            const padDiffThr = isInputLike ? 2.5 : 2.8;
            const isMultiLineBox = dn.tag === 'textarea' && dn.bH > 72;
            const isDeliberateTopBox = fig?.box && fig.box.padAsym >= 7 && dn.bH > 64;
            if (
              dn.bH >= 26 &&
              dn.bH <= 72 &&
              !isMultiLineBox &&
              !isDeliberateTopBox &&
              (Math.abs(vShiftVal) >= shiftThr || dn.padDiff >= padDiffThr)
            ) {
              const dirTxt = vShiftVal < -0.5 ? '위로' : vShiftVal > 0.5 ? '아래로' : '비대칭';
              const shiftPx = Math.abs(vShiftVal) >= 0.8 ? `${Math.abs(vShiftVal)}px` : `여백차 ${dn.padDiff}px`;
              const targetLabel = dn.isPh
                ? `"${dn.cText.slice(0, 14)}" 플레이스홀더`
                : `"${(dn.cText || dn.tag).slice(0, 14)}" 텍스트`;
              pushIssue(
                dn.id,
                '정렬/상태',
                'Minor',
                dn.isPh ? `플레이스홀더 ${dirTxt}쏠림` : `텍스트 ${dirTxt}쏠림(${shiftPx})`,
                '박스 수직 정중앙 정렬 (상하 여백 대칭)',
                `${dirTxt} ${shiftPx} 쏠림 (상하 패딩 ${dn.pad.split(' ')[0]}/${dn.pad.split(' ')[2]}px)`,
                `${screenName}에서 ${targetLabel}의 상하 정렬이 박스 중앙에서 ${dirTxt} 쏠려 노출 됨`
              );
            }
          }
        }
      }

      // 2-3. 동일 폼 내 형제 인풋/라벨 간 수치 통일성 검수
      const textInputs = domNodes.filter((d) => {
        if (!['input', 'select'].includes(d.tag)) return false;
        const tm = /type=([a-z]+)/.exec(d.state || '');
        return (!tm || !['checkbox', 'radio', 'hidden'].includes(tm[1])) && d.bW >= 140;
      });

      if (textInputs.length >= 2) {
        const modeInpH = getModeNumber(textInputs.map((i) => i.bH), 1);
        const modeInpFs = getModeNumber(textInputs.map((i) => i.fsNum), 0.5);
        for (const inp of textInputs) {
          const fig = pairedFigByDomId.get(inp.id)?.fig;
          if (modeInpH !== null && !fig?.box && Math.abs(inp.bH - modeInpH) >= 2) {
            pushIssue(
              inp.id,
              '여백/크기',
              'Minor',
              `인풋 높이 불일치(${Math.round(inp.bH)}px)`,
              `동일 폼 인풋 높이 ${modeInpH}px`,
              `${round1(inp.bH)}px`,
              `${screenName}에서 "${(inp.cText || '입력란').slice(0, 16)}" 높이가 타 입력란(${modeInpH}px)과 다름`
            );
          }
          if (modeInpFs !== null && !fig && Math.abs(inp.fsNum - modeInpFs) >= 1) {
            pushIssue(
              inp.id,
              '폰트/볼드',
              'Minor',
              `인풋 폰트 ${inp.fsNum}px→${modeInpFs}px`,
              `${modeInpFs}px`,
              `${inp.fsNum}px`,
              `${screenName}에서 "${(inp.cText || '입력란').slice(0, 16)}" 폰트 크기가 타 입력란(${modeInpFs}px)과 다름`
            );
          }
        }
      }

      // 2-4. 기하학 정렬(Alignment) 5대 공식 검수
      // (A) 시안 기준 동일 좌측선(Left-X) 그룹 이탈 공식
      const figLeftClusters = [];
      for (const dn of textDomNodes) {
        const fig = pairedFigByDomId.get(dn.id)?.fig;
        if (!fig || dn.isPh || dn.tag === 'button') continue;
        let cluster = figLeftClusters.find((c) => Math.abs(c.figX - fig.x) <= 2);
        if (!cluster) {
          cluster = { figX: fig.x, list: [] };
          figLeftClusters.push(cluster);
        }
        cluster.list.push(dn);
      }
      for (const cl of figLeftClusters) {
        if (cl.list.length < 2) continue;
        const modeDomX = getModeNumber(cl.list.map((d) => d.bX), 1.5);
        if (modeDomX === null) continue;
        for (const dn of cl.list) {
          const diffX = round1(dn.bX - modeDomX);
          if (Math.abs(diffX) >= 2 && Math.abs(diffX) <= 45 && dn.ta !== 'center') {
            pushIssue(
              dn.id,
              '정렬/상태',
              'Minor',
              `좌측정렬 이탈(${diffX > 0 ? '+' : ''}${diffX}px)`,
              `좌측 시작선 X=${modeDomX}px 일렬 정렬`,
              `실제 X=${dn.bX}px (${diffX > 0 ? '+' : ''}${diffX}px 어긋남)`,
              `${screenName}에서 "${dn.cText.slice(0, 16)}" 좌측 시작선이 기준 정렬축(${modeDomX}px)에서 ${diffX}px 어긋남`
            );
          }
        }
      }

      // (B) 메인 폼 컬럼 좌측 시작선 / 우측 끝선 / 수평 중앙 정렬 공식
      const wideControls = domNodes.filter(
        (d) => ['input', 'select', 'textarea', 'button'].includes(d.tag) && d.bW >= 180
      );
      const colLeftX = getModeNumber(wideControls.map((d) => d.bX), 1.5);
      const colRightX = getModeNumber(wideControls.map((d) => d.bX + d.bW), 1.5);

      if (colLeftX !== null && wideControls.length >= 2) {
        const minFormY = Math.min(...wideControls.map((d) => d.bY)) - 110;
        const maxFormY = Math.max(...wideControls.map((d) => d.bY + d.bH)) + 90;
        const formScope = domNodes.filter((d) => !d.isIconOnly && d.bY >= minFormY && d.bY <= maxFormY);

        for (const dn of formScope) {
          if (dn.ta === 'center') continue;
          const dLeft = round1(dn.bX - colLeftX);
          if (Math.abs(dLeft) >= 2 && Math.abs(dLeft) <= 22) {
            pushIssue(
              dn.id,
              '정렬/상태',
              'Minor',
              `좌측 시작선 ${dLeft > 0 ? '+' : ''}${dLeft}px`,
              `폼 좌측 기준선 X=${colLeftX}px`,
              `실제 X=${dn.bX}px (${dLeft > 0 ? '+' : ''}${dLeft}px)`,
              `${screenName}에서 "${(dn.cText || dn.tag).slice(0, 16)}" 좌측 정렬선이 폼 기준선 대비 ${dLeft}px 어긋남`
            );
          }
          if (colRightX !== null && (dn.bW >= 180 || dn.bX > colLeftX + 120)) {
            const domRight = round1(dn.bX + dn.bW);
            const dRight = round1(domRight - colRightX);
            if (Math.abs(dRight) >= 2 && Math.abs(dRight) <= 22) {
              pushIssue(
                dn.id,
                '정렬/상태',
                'Minor',
                `우측 끝선 ${dRight > 0 ? '+' : ''}${dRight}px`,
                `폼 우측 끝선 X=${colRightX}px`,
                `실제 우측 끝 X=${domRight}px (${dRight > 0 ? '+' : ''}${dRight}px)`,
                `${screenName}에서 "${(dn.cText || dn.tag).slice(0, 16)}" 우측 끝선이 폼 정렬축 대비 ${dRight}px 어긋남`
              );
            }
          }
        }
      }

      // (C) 수평 중앙 정렬 공식 (시안 중앙 배치 타이틀·문구 등)
      const refCenterX =
        colLeftX !== null && colRightX !== null
          ? round1((colLeftX + colRightX) / 2)
          : pageMeta.vw
          ? round1(pageMeta.vw / 2)
          : null;

      if (refCenterX !== null) {
        for (const dn of textDomNodes) {
          const fig = pairedFigByDomId.get(dn.id)?.fig;
          const figIsCentered = fig ? Math.abs(fig.x + fig.w / 2 - frameW / 2) <= 10 : false;
          if (!figIsCentered && dn.ta !== 'center') continue;
          if (colLeftX !== null && colRightX !== null && dn.bW >= (colRightX - colLeftX) * 0.92) continue;
          const domCx = round1(dn.bX + dn.bW / 2);
          const diffCx = round1(domCx - refCenterX);
          if (Math.abs(diffCx) >= 3 && Math.abs(diffCx) <= 45) {
            pushIssue(
              dn.id,
              '정렬/상태',
              'Minor',
              `중앙정렬 이탈(${diffCx > 0 ? '+' : ''}${diffCx}px)`,
              `컨테이너 정중앙 X=${refCenterX}px`,
              `요소 중심 X=${domCx}px (${diffCx > 0 ? '우측+' : '좌측'}${diffCx}px)`,
              `${screenName}에서 "${dn.cText.slice(0, 16)}" 요소가 수평 중앙에서 ${diffCx}px 치우쳐 배치 됨`
            );
          }
        }
      }

      // (D) 동일 행(Row) 및 인풋 내부 오버레이 플레이스홀더 수직 중앙 정렬 공식
      for (const inp of textInputs) {
        if ((inp.state || '').includes('값입력됨')) continue;
        const inpCy = round1(inp.bY + inp.bH / 2);
        const innerOverlays = textDomNodes.filter(
          (t) =>
            t.id !== inp.id &&
            !isBoxControlTag(t.tag) &&
            t.bX >= inp.bX - 2 &&
            t.bX + t.bW <= inp.bX + inp.bW + 4 &&
            t.bY >= inp.bY - 2 &&
            t.bY + t.bH <= inp.bY + inp.bH + 2 &&
            t.bH <= inp.bH - 6
        );
        if (innerOverlays.length === 1) {
          const ov = innerOverlays[0];
          const ovCy = round1(ov.bY + ov.bH / 2);
          const diffOv = round1(ovCy - inpCy);
          if (Math.abs(diffOv) >= 1.8) {
            const dirOv = diffOv < 0 ? '위로' : '아래로';
            pushIssue(
              ov.id,
              '정렬/상태',
              'Minor',
              `플레이스홀더 ${dirOv}쏠림`,
              `입력란 수직 정중앙 Y=${inpCy}px`,
              `문구 중심 Y=${ovCy}px (${dirOv} ${Math.abs(diffOv)}px 쏠림)`,
              `${screenName}에서 "${ov.cText.slice(0, 16)}" 플레이스홀더 문구가 입력란 ${dirOv} ${Math.abs(diffOv)}px 쏠려 배치 됨`
            );
          }
        }
      }

      const domById = new Map(domNodes.map((d) => [d.id, d]));
      for (const dn of domNodes) {
        const linkMatch = /연결인풋=#(\d+)/.exec(dn.state || '');
        if (linkMatch) {
          const hostInp = domById.get(Number(linkMatch[1]));
          if (hostInp) {
            const icCy = round1(dn.y + dn.h / 2);
            const inpCy = round1(hostInp.bY + hostInp.bH / 2);
            const diffCy = round1(icCy - inpCy);
            if (Math.abs(diffCy) >= 2.2 && Math.abs(diffCy) <= 16) {
              pushIssue(
                dn.id,
                '정렬/상태',
                'Minor',
                `아이콘 수직쏠림(${diffCy > 0 ? '+' : ''}${diffCy}px)`,
                `인풋 수직 정중앙 Y=${inpCy}px`,
                `아이콘 중심 Y=${icCy}px (${diffCy > 0 ? '하단+' : '상단'}${diffCy}px)`,
                `${screenName}에서 "${(hostInp.cText || '입력란').slice(0, 14)}" 우측 아이콘이 수직 중앙에서 ${diffCy}px 어긋남`
              );
            }
          }
        }

        if (dn.tag === 'input' && /type=(checkbox|radio)/.test(dn.state || '')) {
          const chkCy = round1(dn.y + dn.h / 2);
          const nearLbl = textDomNodes.find(
            (lb) =>
              lb.id !== dn.id &&
              lb.x >= dn.x + dn.w - 4 &&
              lb.x - (dn.x + dn.w) <= 28 &&
              Math.abs(lb.y + lb.h / 2 - chkCy) <= 12
          );
          if (nearLbl) {
            const lblCy = round1(nearLbl.y + nearLbl.h / 2);
            const diffCy = round1(chkCy - lblCy);
            if (Math.abs(diffCy) >= 2) {
              pushIssue(
                dn.id,
                '정렬/상태',
                'Minor',
                `체크박스 수직어긋남(${Math.abs(diffCy)}px)`,
                `라벨("${nearLbl.cText.slice(0, 10)}")과 수직 중앙 일치`,
                `중심 Y차이 ${Math.abs(diffCy)}px`,
                `${screenName}에서 "${nearLbl.cText.slice(0, 14)}" 체크박스와 텍스트의 수직 중앙 정렬이 ${Math.abs(diffCy)}px 어긋남`
              );
            }
          }
        }
      }

      // 시안 기준 같은 행(동일 Y선)에 놓인 좌우 요소 간 수직 중앙 비교
      for (let i = 0; i < textDomNodes.length; i++) {
        const a = textDomNodes[i];
        const figA = pairedFigByDomId.get(a.id)?.fig;
        if (!figA) continue;
        for (let j = i + 1; j < textDomNodes.length; j++) {
          const b = textDomNodes[j];
          const figB = pairedFigByDomId.get(b.id)?.fig;
          if (!figB) continue;
          const figCyA = figA.y - figA.fs * 0.35;
          const figCyB = figB.y - figB.fs * 0.35;
          if (Math.abs(figCyA - figCyB) <= 2 && Math.abs(figA.x - figB.x) >= 30) {
            const domCyA = round1(a.bY + a.bH / 2);
            const domCyB = round1(b.bY + b.bH / 2);
            const diffRowCy = round1(domCyB - domCyA);
            if (Math.abs(diffRowCy) >= 2.5 && Math.abs(diffRowCy) <= 18) {
              pushIssue(
                b.id,
                '정렬/상태',
                'Minor',
                `동일행 수직어긋남(${Math.abs(diffRowCy)}px)`,
                `"${a.cText.slice(0, 10)}"와 수직 중앙(Y=${domCyA}px) 일치`,
                `중심 Y=${domCyB}px (${diffRowCy > 0 ? '+' : ''}${diffRowCy}px)`,
                `${screenName}에서 동일 행의 "${a.cText.slice(0, 10)}"와 "${b.cText.slice(0, 10)}" 수직 정렬이 어긋남`
              );
            }
          }
        }
      }

      // (E) 라벨↔인풋 및 필드 블록 간 세로 간격(Vertical Rhythm) 공식 검수
      const fieldBlocks = [];
      for (const inp of textInputs) {
        const lbl = textDomNodes
          .filter(
            (d) =>
              !d.isPh &&
              !isBoxControlTag(d.tag) &&
              d.y + d.h <= inp.bY + 3 &&
              inp.bY - (d.y + d.h) <= 30 &&
              Math.abs(d.bX - inp.bX) <= 24
          )
          .sort((a, b) => b.y - a.y)[0];
        if (lbl) {
          fieldBlocks.push({
            lbl,
            inp,
            lblGap: round1(inp.bY - (lbl.y + lbl.h))
          });
        }
      }
      fieldBlocks.sort((a, b) => a.inp.bY - b.inp.bY);

      if (fieldBlocks.length >= 2) {
        const modeLblGap = getModeNumber(fieldBlocks.map((fb) => fb.lblGap), 1.5);
        const modeLblFs = getModeNumber(fieldBlocks.map((fb) => fb.lbl.fsNum), 0.5);
        const modeLblFw = getModeNumber(fieldBlocks.map((fb) => fb.lbl.fwNum), 50);

        for (const fb of fieldBlocks) {
          if (modeLblGap !== null && Math.abs(fb.lblGap - modeLblGap) >= 3) {
            pushIssue(
              fb.lbl.id,
              '여백/크기',
              'Minor',
              `라벨간격 ${Math.round(fb.lblGap)}px→${Math.round(modeLblGap)}px`,
              `라벨-입력란 간격 ${modeLblGap}px`,
              `${fb.lblGap}px`,
              `${screenName}에서 "${fb.lbl.cText.slice(0, 14)}" 라벨과 입력란 사이 간격이 타 항목(${modeLblGap}px)과 다름`
            );
          }
          const hasFig = pairedFigByDomId.has(fb.lbl.id);
          if (!hasFig && modeLblFs !== null && Math.abs(fb.lbl.fsNum - modeLblFs) >= 1) {
            pushIssue(
              fb.lbl.id,
              '폰트/볼드',
              'Minor',
              `라벨 폰트 ${fb.lbl.fsNum}px→${modeLblFs}px`,
              `${modeLblFs}px`,
              `${fb.lbl.fsNum}px`,
              `${screenName}에서 "${fb.lbl.cText.slice(0, 14)}" 라벨 폰트 크기가 타 라벨(${modeLblFs}px)과 다름`
            );
          } else if (!hasFig && modeLblFw !== null && Math.abs(fb.lbl.fwNum - modeLblFw) >= 200) {
            pushIssue(
              fb.lbl.id,
              '폰트/볼드',
              'Minor',
              `라벨 굵기 ${fb.lbl.fwNum}→${modeLblFw}`,
              `${modeLblFw}`,
              `${fb.lbl.fwNum}`,
              `${screenName}에서 "${fb.lbl.cText.slice(0, 14)}" 라벨 굵기가 타 라벨(${modeLblFw})과 다름`
            );
          }
        }
      }

      if (fieldBlocks.length >= 3) {
        const interGaps = [];
        for (let i = 1; i < fieldBlocks.length; i++) {
          const prevBot = fieldBlocks[i - 1].inp.bY + fieldBlocks[i - 1].inp.bH;
          const curTop = fieldBlocks[i].lbl.y;
          const g = round1(curTop - prevBot);
          if (g >= 4 && g <= 64) {
            interGaps.push({ target: fieldBlocks[i].lbl, gap: g });
          }
        }
        const modeInterGap = getModeNumber(interGaps.map((x) => x.gap), 2);
        if (modeInterGap !== null) {
          for (const ig of interGaps) {
            if (Math.abs(ig.gap - modeInterGap) >= 4) {
              pushIssue(
                ig.target.id,
                '여백/크기',
                'Minor',
                `항목간격 ${Math.round(ig.gap)}px→${Math.round(modeInterGap)}px`,
                `입력 항목 간 간격 ${modeInterGap}px`,
                `${ig.gap}px`,
                `${screenName}에서 "${ig.target.cText.slice(0, 14)}" 항목 위쪽 세로 간격이 타 항목(${modeInterGap}px)과 다름`
              );
            }
          }
        }
      }

      jsIssues.sort((a, b) => a.id - b.id);

      // [Light Scan 완료] — AI 호출 0회, 편차 0%, 100% 수학·기하학 공식 결과 즉시 반환!
      if (!useVisualScan) {
        return res.status(200).json({
          screenTitle: `${screenName} (JS 공식 대조)`,
          overview: `JS 수학·정렬 공식 엔진으로 ${elements.length}개 요소를 대조하여 ${jsIssues.length}건을 확정 검출했습니다.`,
          matchedRefs,
          mismatches: jsIssues
        });
      }

// [Deep Scan] — 유료 티어 고해상도·정밀 추론 기반 전수 시각·아이콘·정책 심층 대조
      const figmaImageParts = [];
      await Promise.all(
        selectedVisualPages.slice(0, 2).map(async (vp) => {
          if (!vp.imageUrl) return;
          const imgPart = await fetchImageAsInlineData(vp.imageUrl);
          if (imgPart) {
            figmaImageParts.push({
              label: `[피그마 기준 시안 이미지: ${vp.docName} - p.${vp.pageNum}]`,
              part: imgPart
            });
          }
        })
      );

      const iconFocusElements = domNodes.filter((el) => {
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

      const formatFocusLine = (el) =>
        `[#${el.id}] <${el.tag}> "${el.text || ''}" | 좌표:(${el.bX},${el.bY}) 크기:${el.bW}x${el.bH}px${el.state ? ` | 상태:${el.state}` : ''}`;

      const iconLines = iconFocusElements.map(formatFocusLine).join('\n');
      const fullDomSpecLines = domNodes
        .slice(0, 260)
        .map((el) => {
          const vs = typeof el.vShift === 'number' && Math.abs(el.vShift) >= 1.2
            ? `(수직중심${el.vShift < 0 ? '위로' : '아래로'}${Math.abs(el.vShift)}px쏠림)`
            : el.padDiff >= 2
            ? `(쏠림${el.padDiff}px)`
            : '';
          const rad = el.bRad > 0 ? ` 곡률:${el.bRad}px` : '';
          const bg = el.bg && el.bg !== '투명' ? ` 배경:${el.bg}` : '';
          const bd = el.border ? ` 테두리:${el.border}` : '';
          const st = el.state ? ` 상태:${el.state}` : '';
          return `[#${el.id}] <${el.tag}> "${el.text || ''}" (${el.bX},${el.bY} ${el.bW}x${el.bH}) 폰트:${el.fs}/${el.fw}/${el.color} 패딩:${el.pad}${vs}${rad}${bg}${bd}${st}`;
        })
        .join('\n');

      const alreadyCaughtSummary =
        jsIssues.length > 0
          ? jsIssues.map((it) => `-#${it.id} [${it.category}] ${it.badge} (기준 ${it.expected} / 실제 ${it.actual})`).join('\n')
          : '(없음)';

      const figSpecReferenceLines = figItems
        .slice(0, 140)
        .map((f) => `-"${f.text}" ➔ 폰트:${f.fs}px${f.fw ? `/${f.fw}` : ''}${f.box ? ` 박스:${f.box.w}x${f.box.h}px` : ''}`)
        .join('\n');

      const policyContextText = [
        ...(figSpecReferenceLines ? [`=== [매칭 시안 추출 폰트·박스 규격 (${srcLabel})] ===\n${figSpecReferenceLines}`] : []),
        ...[...selectedVisualPages.slice(0, 2), ...selectedPolicyPages.slice(0, 4)]
          .filter((v, idx, arr) => arr.findIndex((x) => x.docId === v.docId && x.pageNum === v.pageNum) === idx)
          .map((p) => `=== [${p.docName} (${p.docType}) - p.${p.pageNum}] ===\n${stripTags(p.text || '').slice(0, 4500)}`)
      ].join('\n\n');

      const deepParts = [];
      figmaImageParts.forEach((fp) => {
        deepParts.push({ text: fp.label });
        deepParts.push(fp.part);
      });

      const iconSheetPart = iconSheetDataUrl ? parseDataUrl(iconSheetDataUrl) : null;
      if (iconSheetPart) {
        deepParts.push({
          text: '[실제 개발 웹 화면 아이콘 실물 타일 시트 — 각 타일 상단 "#숫자 [PW눈]"이 아래 DOM 목록의 [#ID]와 1:1 대응되는 실제 렌더링 아이콘입니다]'
        });
        deepParts.push(iconSheetPart);
      }

      deepParts.push({
        text: `[검증 화면]: ${screenName} (뷰포트: ${pageMeta.vw || 1920}x${pageMeta.vh || 900}px)

[관련 피그마 텍스트 및 기획·정책 문서]
${policyContextText || '(없음)'}

[1단계 JS 수학·정렬 공식 엔진이 이미 검출 완료한 항목 (중복 출력 불필요)]
${alreadyCaughtSummary}

[집중 검수 1순위 — 실제 웹 화면 아이콘·토글 요소 목록 (#ID)]
${iconLines || '(검출된 아이콘 요소 없음)'}

[전체 화면 실제 DOM/CSS 실측 요소 목록 (#ID)]
${fullDomSpecLines}

당신은 속도보다 '누락 없는 완벽한 검출 품질'을 최우선으로 하는 수석 QA 시각·정책 정밀 검수 엔진입니다.
1단계 JS 공식 엔진이 이미 잡아낸 수치 결함 외에, 첨부된 [피그마 기준 시안 이미지]와 [실제 웹 아이콘 실물 타일 시트], [전체 DOM 실측 목록], [기획·정책 문서]를 정밀 대조하여 시각적·정책적으로 어긋난 모든 요소를 빠짐없이 찾아내세요.

[4대 심층 정밀 검수 트랙 — 동일 유형 결함 묶기/생략 절대 금지!]:
1. 아이콘 형태 및 초기 토글 상태 전수 대조 (비밀번호 눈 아이콘 등):
   - 아이콘 목록 및 타일 시트에 '[PW눈]' 또는 '연결인풋=...(비밀번호...)' 요소가 **2개 이상**(예: 비밀번호 입력란 우측 1개, 비밀번호 확인 입력란 우측 1개) 있으면 **반드시 모든 요소를 각각 개별 검증**하세요.
   - 절대 일반적인 웹 관습으로 임의 정상 판정하지 마세요. 반드시 [피그마 기준 시안 이미지] 속 해당 인풋 우측 눈 아이콘에 대각선 사선(/ 또는 \\)이 그어져 있는지 여부를 고해상도로 직접 확인하고, 실제 타일 시트 그림 및 '실측눈아이콘모양=사선그어진_가림눈(eye-off) / 사선없는_일반열린눈(eye-open)'과 대조하세요.
   - 시안과 실제 사선 유무가 다르면 **잘못된 눈 아이콘이 2개일 때 절대 1개만 대표로 적지 말고 2개의 #ID를 모두 각각 별도 항목으로 출력**하세요.
   - 체크박스, 드롭다운 화살표, 닫기/삭제(X) 버튼, 로고·뱃지 아이콘의 모양이나 노출 누락도 모두 검출하세요.
2. 기획 정책·문구·필수 표기·초기 상태 위반:
   - 필수 입력 표시(*), 플레이스홀더·안내 문구·버튼명, 초기 활성/비활성(disabled) 및 체크 기본값이 피그마 시안이나 기획서 정책과 다른 요소를 적발하세요.
   - 시안에는 존재하나 실제 웹 화면에서 아예 누락된 UI 요소가 있다면, 해당 위치와 가장 인접한 실제 DOM 요소(부모 또는 바로 위 라벨/인풋)의 #ID에 매핑하여 '시안 요소 누락'으로 보고하세요.
3. 시각적 스타일·컴포넌트 외형 불일치:
   - JS 텍스트 매칭에서 빠진 요소의 폰트 크기·볼드 누락, 테두리(border) 누락/불필요 노출, 배경색·강조색 오적용을 검출하세요. (단, 반응형 웹 특성상 브라우저 창 너비에 맞춰 늘어나는 인풋·버튼·카드의 가로 폭 W 차이와 디자인 시스템 기본 비활성 파스텔 블루 #9EDEFF / #EBF7FF는 정상으로 인정합니다.)
4. 레이아웃 배치 순서·줄바꿈 이상:
   - 시안 대비 요소의 좌우/상하 배치 순서가 뒤바뀌었거나 의도치 않은 줄바꿈·겹침이 발생한 요소를 검출하세요.

출력 JSON 스키마 (반드시 아래 JSON 형식으로만 응답):
{
  "screenTitle": "매칭된 화면명",
  "mismatches": [
    {
      "id": 12,
      "category": "아이콘 | 문구/정책 | 폰트/볼드 | 여백/크기 | 정렬/상태",
      "severity": "Major | Minor",
      "badge": "18자 이내 핵심 라벨 (예: 눈 아이콘 상태 반전, 필수(*) 표기 누락)",
      "expected": "시안/기획 기준값 (예: 초기 사선 없는 일반 눈 아이콘)",
      "actual": "실제 화면 상태 (예: 대각선 사선이 그어진 가림 눈 아이콘 노출)",
      "summary": "{화면명}에서 {구체적 위치 및 요소명}이 시안/기획과 다르게 구현 됨",
      "sourceRef": "근거 문서 및 페이지 (예: ${srcLabel})"
    }
  ]
}`
      });

      const deepRes = await callGemini(
        apiKey,
        deepParts,
        '당신은 피그마 시안 이미지와 실제 웹 아이콘 타일 시트·DOM 실측 데이터·기획서를 빈틈없이 정밀 대조하는 수석 QA 시각·정책 검수 엔진입니다. 동일 유형의 잘못된 아이콘이나 결함이 여러 요소에 있으면 대표 1개만 적지 말고 해당하는 모든 #ID를 각각 전수 출력하세요. 반드시 JSON으로만 응답하세요.',
        true,
        2048,
        true
      );

      const merged = [...jsIssues];
      const deepList = Array.isArray(deepRes?.mismatches) ? deepRes.mismatches : [];
      for (const dItem of deepList) {
        const numId = Number(dItem?.id);
        if (!numId) continue;
        const cat = dItem.category || '아이콘';
        const dup = merged.some((m) => m.id === numId && (m.category === cat || cat !== '아이콘'));
        if (!dup) {
          merged.push({
            id: numId,
            category: cat,
            severity: dItem.severity || 'Major',
            badge: String(dItem.badge || cat).slice(0, 22),
            expected: dItem.expected || '-',
            actual: dItem.actual || '-',
            summary: dItem.summary || '',
            sourceRef: dItem.sourceRef || srcLabel
          });
        }
      }
      merged.sort((a, b) => a.id - b.id);

      return res.status(200).json({
        screenTitle: deepRes?.screenTitle || `${screenName} (JS 공식 + 시안 정밀 대조)`,
        overview: `JS 공식 ${jsIssues.length}건 + 시각·정책 추가 ${merged.length - jsIssues.length}건 합산`,
        matchedRefs,
        mismatches: merged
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