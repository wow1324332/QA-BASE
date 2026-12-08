export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'POST 요청만 지원합니다.' });
  }

  const { epicInput } = req.body || {};
  if (!epicInput || !epicInput.trim()) {
    return res.status(400).json({ error: '에픽 키, 에픽 링크 또는 에픽명을 입력해주세요.' });
  }

  const email = process.env.JIRA_EMAIL;
  const token = process.env.JIRA_API_TOKEN;
  let domain = process.env.JIRA_DOMAIN;
  const geminiKey = process.env.GEMINI_API_KEY;

  if (!email || !token || !domain) {
    return res.status(500).json({ error: 'JIRA 환경변수(JIRA_EMAIL, JIRA_API_TOKEN, JIRA_DOMAIN)를 확인해주세요.' });
  }
  if (!geminiKey) {
    return res.status(500).json({ error: 'Vercel 환경변수에 GEMINI_API_KEY가 설정되어 있지 않습니다.' });
  }

  domain = domain.replace(/^https?:\/\//, '').replace(/\/$/, '');
  const authBuffer = Buffer.from(`${email}:${token}`).toString('base64');
  const jiraHeaders = {
    'Authorization': `Basic ${authBuffer}`,
    'Accept': 'application/json',
    'Content-Type': 'application/json'
  };

  const extractTextFromADF = (field) => {
    if (field === null || field === undefined) return '';
    if (typeof field === 'string') return field;
    if (typeof field === 'number') return String(field);

    if (field.type === 'doc' || Array.isArray(field.content)) {
      const parseNode = (node) => {
        if (!node) return '';
        if (typeof node === 'string') return node;
        if (node.text) return node.text;
        if (node.content && Array.isArray(node.content)) {
          const isBlock = ['paragraph', 'listItem', 'heading'].includes(node.type);
          const childText = node.content.map(parseNode).join('');
          return isBlock ? childText + '\n' : childText;
        }
        return '';
      };
      return parseNode(field);
    }
    if (field.value !== undefined) return String(field.value);
    if (Array.isArray(field)) return field.map(f => extractTextFromADF(f)).join(', ');
    try { return JSON.stringify(field); } catch (e) { return ''; }
  };

  try {
    const raw = epicInput.trim();
    let epicKey = '';
    let epicSummary = '';

    // 1. 입력값에서 에픽 키 추출 (URL 링크 / 직접 키 입력 / 에픽명 검색 자동 분기)
    const browseMatch = raw.match(/\/browse\/([A-Z][A-Z0-9_]*-\d+)/i);
    const paramMatch = raw.match(/[?&]selectedIssue=([A-Z][A-Z0-9_]*-\d+)/i);
    const exactKeyMatch = raw.match(/^([A-Z][A-Z0-9_]*-\d+)$/i);

    if (browseMatch) {
      epicKey = browseMatch[1].toUpperCase();
    } else if (paramMatch) {
      epicKey = paramMatch[1].toUpperCase();
    } else if (exactKeyMatch) {
      epicKey = exactKeyMatch[1].toUpperCase();
    } else {
      // 에픽명으로 JIRA에서 검색
      const escapedName = raw.replace(/"/g, '\\"');
      const searchEpicRes = await fetch(`https://${domain}/rest/api/3/search/jql`, {
        method: 'POST',
        headers: jiraHeaders,
        body: JSON.stringify({
          jql: `issuetype = Epic AND summary ~ "${escapedName}" ORDER BY created DESC`,
          maxResults: 5,
          fields: ['summary', 'key']
        })
      });
      const searchEpicData = await searchEpicRes.json();
      if (!searchEpicRes.ok || !searchEpicData.issues?.length) {
        return res.status(404).json({ error: `"${raw}" 이름과 일치하는 에픽을 JIRA에서 찾을 수 없습니다. 정확한 에픽 키나 링크를 입력해주세요.` });
      }
      epicKey = searchEpicData.issues[0].key;
      epicSummary = searchEpicData.issues[0].fields?.summary || raw;
    }

    // 에픽 제목 조회 (키나 링크로 들어온 경우)
    if (!epicSummary) {
      const epicInfoRes = await fetch(`https://${domain}/rest/api/3/issue/${epicKey}?fields=summary,status`, {
        method: 'GET',
        headers: jiraHeaders
      });
      if (epicInfoRes.ok) {
        const epicInfo = await epicInfoRes.json();
        epicSummary = epicInfo.fields?.summary || epicKey;
      } else {
        return res.status(404).json({ error: `에픽(${epicKey})을 찾을 수 없거나 접근 권한이 없습니다.` });
      }
    }

    // 2. 1단계 하위 항목(스토리/작업 등) 키 수집
    const parentJql = `parent = "${epicKey}" OR "Epic Link" = "${epicKey}"`;
    let parentKeys = [];
    let parentNextToken = null;
    let isParentLast = false;

    while (!isParentLast) {
      const payload = { jql: parentJql, maxResults: 100, fields: ['id', 'key'] };
      if (parentNextToken) payload.nextPageToken = parentNextToken;

      const pRes = await fetch(`https://${domain}/rest/api/3/search/jql`, {
        method: 'POST',
        headers: jiraHeaders,
        body: JSON.stringify(payload)
      });
      const pData = await pRes.json();
      if (!pRes.ok) throw new Error(pData.errorMessages?.[0] || '하위 항목 조회 중 JIRA API 오류');

      parentKeys = parentKeys.concat((pData.issues || []).map(i => i.key));
      if (pData.nextPageToken) parentNextToken = pData.nextPageToken;
      else isParentLast = true;
    }

    // 3. 에픽 직속 및 하위 스토리 밑에 달린 결함/버그 이슈 전체 수집
    const searchKeys = [epicKey, ...parentKeys].map(k => `"${k}"`).join(',');
    const bugTypesJql = `issuetype in ("개발결함", "버그", "Bug", "아파트너 버그", "솔루션 버그", "오피스너 버그", "아파트렌드 버그", "아파트스토리 버그", "피터팬 버그")`;
    let allIssues = [];

    const fetchIssuesByJql = async (targetJql) => {
      let list = [];
      let nextToken = null;
      let isLast = false;
      while (!isLast) {
        const payload = {
          jql: targetJql,
          maxResults: 100,
          fields: [
            'summary', 'components', 'priority', 'issuetype', 'status',
            'reporter', 'assignee', 'created', 'customfield_10694',
            'description', 'customfield_10655', 'customfield_10822'
          ]
        };
        if (nextToken) payload.nextPageToken = nextToken;
        const r = await fetch(`https://${domain}/rest/api/3/search/jql`, {
          method: 'POST',
          headers: jiraHeaders,
          body: JSON.stringify(payload)
        });
        const d = await r.json();
        if (!r.ok) return null;
        list = list.concat(d.issues || []);
        if (d.nextPageToken) nextToken = d.nextPageToken;
        else isLast = true;
      }
      return list;
    };

    // 결함 타입 우선 검색 후, 만약 0건이거나 타입명 불일치 에러 시 하위 전체 이슈로 폴백
    const bugOnlyResult = await fetchIssuesByJql(`(parent in (${searchKeys}) OR "Epic Link" = "${epicKey}") AND ${bugTypesJql} ORDER BY created DESC`);
    if (bugOnlyResult && bugOnlyResult.length > 0) {
      allIssues = bugOnlyResult;
    } else {
      const fallbackResult = await fetchIssuesByJql(`(parent in (${searchKeys}) OR "Epic Link" = "${epicKey}") AND issuetype not in (Epic, Story, 스토리) ORDER BY created DESC`);
      allIssues = fallbackResult || [];
    }

    if (allIssues.length === 0) {
      return res.status(404).json({ error: `[${epicKey}] "${epicSummary}" 하위에 등록된 이슈가 없습니다.` });
    }

    // 4. 이슈 정제 및 서버 측 정량 통계 선계산 (100% 정확한 수치 보장)
    const isResolvedStatus = (st) => {
      if (!st) return false;
      const s = st.toLowerCase();
      return s.includes('완료') || s.includes('종료') || s === 'closed' || s === 'resolved' || s === 'done';
    };

    const formattedIssues = allIssues.map(issue => {
      let phenom = '-';
      const rawPhenom = issue.fields?.customfield_10694;
      if (rawPhenom) {
        phenom = rawPhenom.value || rawPhenom;
        if (typeof phenom !== 'string') phenom = String(phenom);
      }

      const desc = extractTextFromADF(issue.fields?.description)?.trim() || '';
      const contentStr = extractTextFromADF(issue.fields?.customfield_10655)?.trim() || '';
      const combinedDetail = (contentStr || desc).slice(0, 220);

      let platformVal = issue.fields?.components?.[0]?.name || '공통/미분류';
      if (issue.fields?.customfield_10822) {
        platformVal = extractTextFromADF(issue.fields.customfield_10822)?.trim() || platformVal;
      }

      const statusName = issue.fields?.status?.name || '진행중';
      return {
        key: issue.key,
        summary: issue.fields?.summary || '제목 없음',
        detail: combinedDetail,
        platform: platformVal,
        priority: issue.fields?.priority?.name || 'Medium',
        type: issue.fields?.issuetype?.name || '결함',
        phenomenon: phenom,
        status: statusName,
        isResolved: isResolvedStatus(statusName),
        reporter: issue.fields?.reporter?.displayName || 'Unknown',
        assignee: issue.fields?.assignee?.displayName || '미할당',
        date: new Date(issue.fields?.created).toLocaleDateString('ko-KR')
      };
    });

    const totalCount = formattedIssues.length;
    const resolvedCount = formattedIssues.filter(i => i.isResolved).length;
    const unresolvedIssues = formattedIssues.filter(i => !i.isResolved);
    const resolutionRate = Math.round((resolvedCount / totalCount) * 100);

    const platformMap = {};
    const priorityCounts = {};
    const statusCounts = {};
    const phenomenonCounts = {};

    formattedIssues.forEach(i => {
      if (!platformMap[i.platform]) {
        platformMap[i.platform] = { total: 0, resolved: 0, unresolved: 0, criticalHigh: 0, samples: [] };
      }
      platformMap[i.platform].total += 1;
      if (i.isResolved) platformMap[i.platform].resolved += 1;
      else platformMap[i.platform].unresolved += 1;
      if (['Critical', 'High', 'Highest'].includes(i.priority)) platformMap[i.platform].criticalHigh += 1;
      if (platformMap[i.platform].samples.length < 35) {
        platformMap[i.platform].samples.push(`[${i.key}][${i.priority}][${i.status}][현상:${i.phenomenon}] ${i.summary}${i.detail ? ` - ${i.detail.replace(/\n+/g, ' ')}` : ''}`);
      }

      priorityCounts[i.priority] = (priorityCounts[i.priority] || 0) + 1;
      statusCounts[i.status] = (statusCounts[i.status] || 0) + 1;
      if (i.phenomenon && i.phenomenon !== '-') {
        phenomenonCounts[i.phenomenon] = (phenomenonCounts[i.phenomenon] || 0) + 1;
      }
    });

    const platformStats = Object.entries(platformMap)
      .sort((a, b) => b[1].total - a[1].total)
      .map(([name, stat]) => ({
        platform: name,
        total: stat.total,
        sharePercent: Math.round((stat.total / totalCount) * 100),
        resolved: stat.resolved,
        unresolved: stat.unresolved,
        resolutionRate: Math.round((stat.resolved / stat.total) * 100),
        criticalHigh: stat.criticalHigh
      }));

    // 5. Gemini API 호출 (검증 종료 보고서 전용 JSON 구조화 프롬프트)
    const promptText = `
당신은 시니어 소프트웨어 QA 리드입니다. 아래 JIRA 에픽의 실제 결함 데이터를 바탕으로 '검증 종료 보고서(QA Sign-off Report)'를 작성하세요.
중요 규칙:
1. 본 문서는 검증이 완료된 시점의 '검증 종료 결산 보고서'이므로, "향후 QA 검증 전략 제안"이나 "앞으로 테스트할 계획"은 절대 포함하지 마세요.
2. 서버가 집계한 정량 수치(총 건수, 플랫폼별 건수, 완료율)를 절대 임의로 변경하지 마세요.
3. 실제 등록된 이슈 요약과 내용을 심층 분석해 플랫폼별로 어떤 기능/유형의 결함이 집중되었는지 구체적으로 브리핑하세요.
4. 반드시 아래 JSON 스키마 형식으로만 응답하세요 (마크다운 코드블록 없이 순수 JSON 출력).

[검증 대상 정보]
- 에픽: [${epicKey}] ${epicSummary}
- 총 이슈: ${totalCount}건 (조치 완료/종료: ${resolvedCount}건, 잔여/이월: ${unresolvedIssues.length}건, 조치율: ${resolutionRate}%)
- 우선순위 분포: ${JSON.stringify(priorityCounts)}
- 상태 분포: ${JSON.stringify(statusCounts)}
- 현상분류 분포: ${JSON.stringify(phenomenonCounts)}
- 플랫폼별 집계: ${JSON.stringify(platformStats)}

[플랫폼별 실제 등록 이슈 목록]
${Object.entries(platformMap).map(([pf, data]) => `### 플랫폼: ${pf} (총 ${data.total}건)\n` + data.samples.join('\n')).join('\n\n')}

[미해결/보류(Known Issues) 목록]
${unresolvedIssues.length > 0 ? unresolvedIssues.slice(0, 25).map(u => `- [${u.key}][${u.platform}][${u.priority}][${u.status}] ${u.summary}`).join('\n') : '미해결 이슈 없음 (전량 조치 완료)'}

[응답 JSON 스키마]
{
  "signOffGrade": "안정 (Sign-off 승인)" | "조건부 승인 (잔여 이슈 모니터링)" | "주의 (주요 결함 미해결)",
  "executiveSummary": "전체 검증 결과, 품질 수준, 주요 결함 해소 여부를 3~4문장으로 명확하고 격식 있게 총평",
  "platformAnalysis": [
    {
      "platform": "플랫폼명 (위 집계와 동일)",
      "trendHeadline": "해당 플랫폼 결함 경향을 한 줄로 요약한 핵심 타이틀",
      "trendDetail": "해당 플랫폼에서 주로 발생한 결함 유형, 원인, 주요 수정 내역을 구체적인 기능명과 함께 2~3문장으로 분석",
      "mainDefectTypes": ["주요 결함 키워드1", "키워드2", "키워드3"]
    }
  ],
  "defectHotspots": [
    {
      "area": "결함이 가장 집중된 기능/화면 영역명",
      "issueCountEstimate": "관련 이슈 비중 또는 건수 요약",
      "description": "어떤 결함들이 왜 집중되었고 어떻게 해소되었는지 요약"
    }
  ],
  "knownIssuesSummary": "검증 종료 시점 기준 HOLD/이월/미해결된 잔여 이슈에 대한 리스크 및 릴리즈 영향도 종합 코멘트 (전량 완료 시 전량 조치 완료되었다고 명시)"
}
`;

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${geminiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: promptText }] }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: 'application/json'
          }
        })
      }
    );

    const geminiData = await geminiRes.json();
    if (!geminiRes.ok) {
      throw new Error(geminiData.error?.message || 'Gemini AI 분석 호출에 실패했습니다.');
    }

    const rawAiText = geminiData.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    let aiAnalysis;
    try {
      const cleaned = rawAiText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
      aiAnalysis = JSON.parse(cleaned);
    } catch (parseErr) {
      aiAnalysis = {
        signOffGrade: resolutionRate >= 90 ? '안정 (Sign-off 승인)' : '조건부 승인 (잔여 이슈 모니터링)',
        executiveSummary: rawAiText,
        platformAnalysis: [],
        defectHotspots: [],
        knownIssuesSummary: ''
      };
    }

    return res.status(200).json({
      epicKey,
      epicSummary,
      domain,
      generatedAt: new Date().toISOString(),
      metrics: {
        totalCount,
        resolvedCount,
        unresolvedCount: unresolvedIssues.length,
        resolutionRate,
        priorityCounts,
        statusCounts,
        phenomenonCounts,
        platformStats
      },
      unresolvedIssues: unresolvedIssues.slice(0, 30),
      aiAnalysis
    });

  } catch (error) {
    console.error('QA Report API Error:', error);
    return res.status(500).json({ error: error.message || '보고서 생성 중 서버 오류가 발생했습니다.' });
  }
}