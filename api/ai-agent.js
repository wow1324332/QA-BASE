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
          if (name === 'gemini-2.5-flash') s += 550;
          if (name === 'gemini-flash-latest') s += 500;
          if (name.includes('flash') && !name.includes('lite')) s += 300;
          if (name.includes('flash-lite')) s += 150;
          if (name.includes('3')) s += 80;
          else if (name.includes('2.5')) s += 60;
          if (!name.includes('exp')) s += 20;
          return s;
        };
        return score(b) - score(a);
      });

      if (list.length > 0) {
        cachedModels = process.env.GEMINI_MODEL
          ? [process.env.GEMINI_MODEL, ...list.filter(m => m !== process.env.GEMINI_MODEL)]
          : list.slice(0, 4);
        return cachedModels;
      }
    }
  } catch (e) {
    console.warn('ListModels 조회 실패, 기본 모델 폴백 사용:', e.message);
  }
  const fallback = ['gemini-flash-latest', 'gemini-pro-latest', ...GEMINI_MODELS.filter(m => !m.includes('1.5'))];
  return process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL, ...fallback] : fallback;
}

async function callGemini(apiKey, parts, systemInstruction, expectJson = true, thinkingBudget = null) {
  const candidates = await getAvailableModels(apiKey);
  let primaryError = null;

  for (const model of candidates) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
    const useThinking = thinkingBudget !== null && (model.includes('2.5') || model.includes('flash'));
    const buildPayload = (withThinking) => ({
      contents: [{ role: 'user', parts }],
      ...(systemInstruction ? { systemInstruction: { parts: [{ text: systemInstruction }] } } : {}),
      generationConfig: {
        temperature: 0.2,
        ...(expectJson ? { responseMimeType: 'application/json' } : {}),
        ...(withThinking ? { thinkingConfig: { thinkingBudget } } : {})
      }
    });

    let res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildPayload(useThinking))
    });

    // 모델이 thinkingConfig 파라미터를 지원하지 않아 400이 뜰 경우 즉시 일반 호출로 재시도
    if (res.status === 400 && useThinking) {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildPayload(false))
      });
    }

    if (!res.ok) {
      const errText = await res.text();
      const err = new Error(`[${model}] ${res.status}: ${errText}`);
      if (!primaryError) primaryError = err;
      if (res.status === 404 || res.status === 503) continue;
      throw err;
    }

    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
    return expectJson ? extractJson(text) : text;
  }

  throw primaryError || new Error('사용 가능한 Gemini 모델을 찾을 수 없습니다.');
}

export default async function handler(req, res) {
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
- visualIndexes: 1:1 시각 비교할 '[시안O]' 페이지 인덱스 최대 2개 (초기/동일 상태 최우선)
- policyIndexes: 관련 기획 정책 카드 및 스펙 텍스트 페이지 인덱스 최대 6개

출력 JSON 형식:
{"detectedScreen":"화면명","visualIndexes":[0],"policyIndexes":[1,2]}

[인덱스]
${allIndexText.slice(0, 100000)}`;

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
중점 점검 항목 (하나라도 어긋나면 뭉뚱그리지 말고 각각 별도 이슈 카드로 분리 도출하세요):
1. 상대 비율 기반 타이포그래피 & 텍스트 위계 정밀 측정 (캡처 배율 무관 대조):
   - 스크린샷은 부분 캡처로 인해 원본 시안과 전체 픽셀 배율이 다를 수 있으므로, 반드시 컴포넌트 간 '상대적 글자 크기 비율'로 대조하세요.
   - ① [항목 라벨 글자 높이] vs [인풋 플레이스홀더 글자 높이] (시안이 라벨 18px > 플레이스홀더 16px인데 실제 화면에서 라벨이 플레이스홀더와 같거나 더 작아진 경우 등)
   - ② [인풋 박스 전체 세로 높이] 대비 [플레이스홀더 글자 높이] 비율
   - ③ 같은 행/인접 영역의 [체크박스 문구(16px)] vs [우측 텍스트 링크(14px)] vs [하단 구분선 문구(16px)] 사이의 크기 역전 또는 축소 여부를 문서의 [XXpx] 태그와 교차 검증해 반드시 잡아내세요.
2. 인풋·버튼·체크박스 내부 '수직 중앙 정렬(Vertical Centering / Baseline)' 및 패딩 비대칭 검수:
   - 모든 입력 필드(Input/Select)와 버튼 내부에서 [상단 테두리 ↔ 플레이스홀더(텍스트) 윗선 여백]과 [플레이스홀더 아랫선 ↔ 하단 테두리 여백]이 1:1 대칭인지 정밀 확인하세요.
   - 플레이스홀더나 입력 텍스트가 인풋 박스의 수직 정중앙선(Vertical Center)보다 살짝 위로 들려 있거나(상단 쏠림) 아래로 처진 line-height/padding 불균형, 우측 아이콘(눈 아이콘 등)과 텍스트 수평 중심축이 어긋난 현상을 놓치지 말고 검출하세요.
   - 체크박스 도형과 옆 라벨 텍스트의 수직 중심축 정렬 어긋남도 함께 점검하세요.
3. 아이콘 상태 반전·누락·오적용 (예: 초기 마스킹 상태인데 사선 눈 아이콘 노출 등)
4. 컴포넌트 간 세로 여백(라벨↔인풋, 인풋↔다음 항목 간격 압축) 및 컨트롤 규격(체크박스 크기·배경색·테두리 두께) 불일치
5. 문구·맞춤법·띄어쓰기·플레이스홀더·(필수)/(선택) 표기·버튼 활성/비활성(Disabled) 등 기획 정책 위반
6. 각 issue 객체에는 상세 필드 외에 "briefHint" 필드를 함께 추가하여, '[영역/컴포넌트 위치] 어떤 부분이 어긋났는지 핵심만 압축한 한 줄 점검 포인트(예: 비밀번호 입력 필드 — 플레이스홀더 수직 정렬 상단 쏠림 및 초기 눈 아이콘 상태 확인)' 형태로 간결하게 작성하세요.

반드시 우리 QA팀의 지라(Jira) 등록 규격에 맞춰 아래 JSON 스키마로만 응답하세요:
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
        '당신은 대한민국 최고 수준의 시니어 QA 스페셜리스트입니다. 추측성 허위 버그는 배제하고 시안·정책 대비 실제 어긋난 포인트를 날카롭고 정확하게 잡아내어 JSON으로만 반환하세요.',
        true,
        4096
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

    return res.status(400).json({ error: '알 수 없는 요청 모드입니다.' });
  } catch (error) {
    console.error('AI Agent API Error:', error);
    return res.status(500).json({
      error: error?.message || 'AI 분석 중 서버 오류가 발생했습니다.'
    });
  }
}