import React, { useEffect, useState, useRef } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../firebaseConfig';

export function InspectorBridge() {
  const isPopup =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('popup') === '1';
  const [statusText, setStatusText] = useState('QA-BASE 시안 대조 브릿지 준비 완료');
  const pagesCacheRef = useRef(new Map());

  useEffect(() => {
    const notifyTarget = (target, payload) => {
      try {
        if (target && typeof target.postMessage === 'function') {
          target.postMessage(payload, '*');
        }
      } catch (e) {
        console.warn('[InspectorBridge] postMessage 실패:', e);
      }
    };

    const loadCatalog = async () => {
      const [divSnap, projSnap, docsSnap] = await Promise.all([
        getDocs(collection(db, 'aiAgentDivisions')),
        getDocs(collection(db, 'aiAgentProjects')),
        getDocs(collection(db, 'aiAgentDocs'))
      ]);

      const divisions = divSnap.docs
        .map((d) => ({ id: d.id, name: d.data().name || '', order: d.data().order ?? 999 }))
        .sort((a, b) => a.order - b.order);

      const fallbackDivId =
        divisions.find((d) => d.name === '아파트너')?.id || divisions[0]?.id || '';

      const docCountByProj = {};
      docsSnap.docs.forEach((d) => {
        const data = d.data();
        if (data.projectId && data.enabled !== false) {
          docCountByProj[data.projectId] = (docCountByProj[data.projectId] || 0) + (data.pageCount || 1);
        }
      });

      const projects = projSnap.docs
        .map((p) => {
          const data = p.data();
          return {
            id: p.id,
            name: data.name || '이름 없음',
            divisionId: data.divisionId || fallbackDivId,
            pageCount: docCountByProj[p.id] || 0,
            createdSec: data.createdAt?.seconds || 0
          };
        })
        .sort((a, b) => b.createdSec - a.createdSec);

      return { divisions, projects };
    };

    const loadProjectPages = async (projectId) => {
      const cached = pagesCacheRef.current.get(projectId);
      if (cached && Date.now() - cached.ts < 20 * 60 * 1000) {
        return cached.pages;
      }

      const qDocs = query(collection(db, 'aiAgentDocs'), where('projectId', '==', projectId));
      const docsSnap = await getDocs(qDocs);
      const enabledDocs = docsSnap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((d) => d.enabled !== false)
        .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));

      if (enabledDocs.length === 0) return [];

      const perDocPages = await Promise.all(
        enabledDocs.map(async (d) => {
          const chunksSnap = await getDocs(collection(db, 'aiAgentDocs', d.id, 'chunks'));
          const chunkList = chunksSnap.docs
            .map((c) => c.data())
            .sort((a, b) => (a.chunkIndex || 0) - (b.chunkIndex || 0));
          const list = [];
          chunkList.forEach((ch) => {
            (ch.pages || []).forEach((p) => {
              if (p.imageUrl || (p.text && p.text.trim().length > 4)) {
                list.push({
                  docId: d.id,
                  docName: d.name,
                  docType: d.docType,
                  pageNum: p.pageNum,
                  text: p.text || '',
                  imageUrl: p.imageUrl || ''
                });
              }
            });
          });
          return list;
        })
      );

      const flat = perDocPages.flat();
      pagesCacheRef.current.set(projectId, { ts: Date.now(), pages: flat });
      return flat;
    };

    const onMessage = async (e) => {
      const msg = e.data;
      if (!msg || typeof msg !== 'object' || !msg.type) return;

      if (msg.type === 'QA_BRIDGE_PING' || msg.type === 'QA_BRIDGE_LOAD_PROJECTS') {
        try {
          if (msg.refreshCache) pagesCacheRef.current.clear();
          const catalog = await loadCatalog();
          notifyTarget(e.source, {
            type: 'QA_BRIDGE_PROJECTS',
            reqId: msg.reqId || '',
            ...catalog
          });
        } catch (err) {
          notifyTarget(e.source, {
            type: 'QA_BRIDGE_ERROR',
            reqId: msg.reqId || '',
            error: err?.message || '프로젝트 목록을 불러오지 못했습니다.'
          });
        }
      } else if (msg.type === 'QA_BRIDGE_RUN_AUDIT') {
        try {
          setStatusText('기준 기획·피그마 문서 불러오는 중...');
          if (msg.refreshCache) pagesCacheRef.current.delete(msg.projectId);
          const pages = await loadProjectPages(msg.projectId);
          if (!pages.length) {
            throw new Error('선택한 프로젝트에 활성화된 피그마·기획 문서가 없습니다. QA-BASE STEP 1에서 문서를 확인해 주세요.');
          }

          notifyTarget(e.source, {
            type: 'QA_BRIDGE_PROGRESS',
            reqId: msg.reqId || '',
            text: `학습 문서(${pages.length}p) 매칭 및 시안 정밀 대조 중...`
          });
          setStatusText(`학습 문서(${pages.length}p)와 실제 화면 수치 대조 중...`);

          const ctrl = new AbortController();
          const timerId = setTimeout(
            () => ctrl.abort(new Error('딥 스캔 분석 시간이 초과되었습니다(58초). 다시 한 번 시도해 주세요.')),
            58000
          );
          let res;
          try {
            res = await fetch(`${window.location.origin}/api/ai-agent`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: ctrl.signal,
              body: JSON.stringify({
                mode: 'dom_audit',
                hint: msg.hint || '',
                useVisualScan: !!msg.useVisualScan,
                iconSheetDataUrl: msg.iconSheetDataUrl || '',
                pageMeta: msg.pageMeta || {},
                elements: msg.elements || [],
                pages
              })
            });
          } finally {
            clearTimeout(timerId);
          }

          const rawText = await res.text();
          let data = {};
          try {
            data = rawText ? JSON.parse(rawText) : {};
          } catch {
            throw new Error(`서버 응답 오류 (HTTP ${res.status}): 요청 시간이 초과되었거나 서버가 응답하지 않습니다.`);
          }
          if (!res.ok) {
            throw new Error(data.error || `시안 대조 요청 실패 (HTTP ${res.status})`);
          }

          setStatusText(`대조 완료 — 불일치 ${(data.mismatches || []).length}건 검출`);
          notifyTarget(e.source, {
            type: 'QA_BRIDGE_AUDIT_RESULT',
            reqId: msg.reqId || '',
            result: data
          });
          } catch (err) {
          const rawMsg = err?.message || '';
          const cleanMsg =
            err?.name === 'AbortError' || /aborted without reason|The user aborted/i.test(rawMsg)
              ? '딥 스캔 분석 시간이 초과되었습니다(58초). 다시 한 번 시도해 주세요.'
              : rawMsg || '시안 대조 중 오류가 발생했습니다.';
          setStatusText('오류: ' + cleanMsg);
          notifyTarget(e.source, {
            type: 'QA_BRIDGE_ERROR',
            reqId: msg.reqId || '',
            error: cleanMsg
          });
        }
      } else if (msg.type === 'QA_BRIDGE_CHAT') {
        try {
          setStatusText('QA Agent 정책·시안 문서 대조 중...');
          const pages = await loadProjectPages(msg.projectId);
          if (!pages.length) {
            throw new Error('선택한 프로젝트에 활성화된 기획·시안 문서가 없습니다. QA-BASE STEP 1에서 문서를 확인해 주세요.');
          }

          const cleanHistory = Array.isArray(msg.history)
            ? msg.history
                .slice(-10)
                .map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || '') }))
            : [];

          const ctrl = new AbortController();
          const timerId = setTimeout(
            () => ctrl.abort(new Error('QA Agent 응답 시간이 초과되었습니다(45초). 다시 시도해 주세요.')),
            45000
          );
          let res;
          try {
            res = await fetch(`${window.location.origin}/api/ai-agent`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: ctrl.signal,
              body: JSON.stringify({
                mode: 'chat',
                question: msg.question || '',
                history: cleanHistory,
                pages
              })
            });
          } finally {
            clearTimeout(timerId);
          }

          const rawText = await res.text();
          let data = {};
          try {
            data = rawText ? JSON.parse(rawText) : {};
          } catch {
            throw new Error(`서버 응답 오류 (HTTP ${res.status})`);
          }
          if (!res.ok) {
            throw new Error(data.error || `답변 생성 실패 (HTTP ${res.status})`);
          }

          const enrichedRefs = (data.references || []).map((r) => {
            const pNum = Number(r.pageNum);
            const found =
              pages.find(
                (p) => p.pageNum === pNum && (p.docName === r.docName || (p.docName && r.docName && p.docName.includes(r.docName)))
              ) || pages.find((p) => p.pageNum === pNum && p.imageUrl);
            return {
              docName: found?.docName || r.docName || '문서',
              pageNum: r.pageNum,
              imageUrl: found?.imageUrl || ''
            };
          });

          setStatusText('QA Agent 답변 전송 완료');
          notifyTarget(e.source, {
            type: 'QA_BRIDGE_CHAT_RESULT',
            reqId: msg.reqId || '',
            answer: data.answer || '',
            references: enrichedRefs
          });
        } catch (err) {
          const rawMsg = err?.message || '';
          const cleanMsg =
            err?.name === 'AbortError' || /aborted/i.test(rawMsg)
              ? 'QA Agent 응답 시간이 초과되었습니다(45초). 다시 시도해 주세요.'
              : rawMsg || '답변 생성 중 오류가 발생했습니다.';
          setStatusText('QA Agent 오류: ' + cleanMsg);
          notifyTarget(e.source, {
            type: 'QA_BRIDGE_CHAT_ERROR',
            reqId: msg.reqId || '',
            error: cleanMsg
          });
        }
      }
    };

    window.addEventListener('message', onMessage);

    if (window.parent && window.parent !== window) {
      notifyTarget(window.parent, { type: 'QA_BRIDGE_READY', mode: 'iframe' });
    }
    if (window.opener) {
      notifyTarget(window.opener, { type: 'QA_BRIDGE_READY', mode: 'popup' });
    }

    return () => window.removeEventListener('message', onMessage);
  }, []);

  if (!isPopup) {
    return <div style={{ display: 'none' }} />;
  }

  return (
    <div className="min-h-screen bg-[#090d16] text-white flex flex-col items-center justify-center p-5 text-center select-none font-sans">
      <div className="w-10 h-10 rounded-2xl bg-blue-500/20 border border-blue-400/40 flex items-center justify-center text-lg mb-3">
        🎯
      </div>
      <div className="text-sm font-extrabold text-white mb-1">QA-BASE 시안 대조 브릿지</div>
      <p className="text-xs text-slate-400 leading-relaxed mb-3">{statusText}</p>
      <p className="text-[11px] text-slate-500">
        보안(CSP) 우회용 연결 창입니다. 대조가 끝날 때까지 닫지 말고 테스트 탭을 확인하세요.
      </p>
    </div>
  );
}