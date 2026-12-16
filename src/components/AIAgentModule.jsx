import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles, LayoutDashboard, LogOut, Power, PanelLeft, Folder, FileText,
  Plus, Trash2, Edit3, Upload, Check, Copy, X, AlertTriangle, CheckCircle2,
  Search, ChevronRight, ChevronDown, ImagePlus,
  Layers, MessageSquare, Send, Eye, RefreshCw, Clock, MonitorSmartphone, Camera, Settings,
  ClipboardList, Download
} from 'lucide-react';
import {
  collection, onSnapshot, addDoc, updateDoc, deleteDoc, doc, setDoc,
  getDocs, writeBatch, serverTimestamp, query, where
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from '../firebaseConfig';
import { SidebarFavorites } from './SidebarFavorites';

// 회사 기본 6대 사업부 초기 시드 데이터 (고정 ID로 중복 생성 원천 방지)
const DEFAULT_DIVISIONS = [
  { id: 'div_01_peterpan', name: '피터팬의 좋은방 구하기', order: 1 },
  { id: 'div_02_aptner', name: '아파트너', order: 2 },
  { id: 'div_03_solution', name: '솔루션 사업부', order: 3 },
  { id: 'div_04_aptstory', name: '아파트스토리', order: 4 },
  { id: 'div_05_officener', name: '오피스너', order: 5 },
  { id: 'div_06_apttrend', name: '아파트 트랜드', order: 6 }
];

// 외부 파서 스크립트(PDF.js / JSZip) 온디맨드 로더
const scriptCache = {};
const loadExternalScript = (src) => {
  if (scriptCache[src]) return scriptCache[src];
  scriptCache[src] = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      resolve();
      return;
    }
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`스크립트 로드 실패: ${src}`));
    document.head.appendChild(s);
  });
  return scriptCache[src];
};

const ensurePdfJs = async () => {
  await loadExternalScript('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js');
  if (window.pdfjsLib) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  }
  return window.pdfjsLib;
};

const ensureJsZip = async () => {
  await loadExternalScript('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js');
  return window.JSZip;
};

// 스샷 이미지를 API 전송용 경량 DataURL(최대 1600px JPEG)로 압축
const compressImageFileToDataUrl = (fileOrBlob) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(fileOrBlob);
    const img = new Image();
    img.onload = () => {
      const MAX_W = 2200;
      let w = img.naturalWidth || 1280;
      let h = img.naturalHeight || 720;
      if (w > MAX_W) {
        h = Math.round((h * MAX_W) / w);
        w = MAX_W;
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      // 부분/일반 캡처는 무손실 PNG로 1px 텍스트 베이스라인 보존, 초대형 전체화면만 고화질 WebP 사용
      const isCompactShot = w * h <= 1500000;
      const dataUrl = isCompactShot
        ? canvas.toDataURL('image/png')
        : canvas.toDataURL('image/webp', 0.94);
      URL.revokeObjectURL(url);
      resolve(dataUrl);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });

// PASS / FAIL / NA / NT 드롭다운 및 자동 집계 수식이 포함된 정식 .xlsx 파일 생성 & 다운로드
const downloadChecklistAsXlsx = async ({ projectName, screenTitle, checklistLevel, items = [] }) => {
  const JSZip = await ensureJsZip();
  if (!JSZip) throw new Error('엑셀 압축 모듈(JSZip)을 불러오지 못했습니다.');

  const esc = (val) =>
    String(val ?? '')
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');

  const levelLabel = checklistLevel === 'detailed' ? '심화 체크리스트' : '간단 체크리스트';
  const startRow = 5;
  const endRow = Math.max(startRow, startRow + items.length - 1);
  const dateStr = new Date().toISOString().slice(0, 10);

  const rowsXml = items
    .map((it, idx) => {
      const r = startRow + idx;
      const textLen = Math.max((it.checkPoint || '').length, (it.specCriteria || '').length);
      const rowHeight = Math.min(78, Math.max(28, Math.ceil(textLen / 34) * 18 + 10));
      const specText = [it.specCriteria, it.sourceRef ? '(' + it.sourceRef + ')' : ''].filter(Boolean).join(' ');
      return (
        '\n    <row r="' + r + '" ht="' + rowHeight + '" customHeight="1">' +
        '\n      <c r="A' + r + '" s="3" t="n"><v>' + (idx + 1) + '</v></c>' +
        '\n      <c r="B' + r + '" s="3" t="inlineStr"><is><t>' + esc(it.componentType || '기능') + '</t></is></c>' +
        '\n      <c r="C' + r + '" s="4" t="inlineStr"><is><t>' + esc(it.targetName || '-') + '</t></is></c>' +
        '\n      <c r="D' + r + '" s="4" t="inlineStr"><is><t>' + esc(it.checkPoint || '-') + '</t></is></c>' +
        '\n      <c r="E' + r + '" s="4" t="inlineStr"><is><t>' + esc(specText || '-') + '</t></is></c>' +
        '\n      <c r="F' + r + '" s="5"/>' +
        '\n      <c r="G' + r + '" s="4"/>' +
        '\n    </row>'
      );
    })
    .join('');

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const wbRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="QA 체크리스트" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  const stylesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">\n' +
    '  <fonts count="4">\n' +
    '    <font><name val="맑은 고딕"/><color rgb="FF1F2937"/><sz val="10"/></font>\n' +
    '    <font><name val="맑은 고딕"/><b/><color rgb="FF111827"/><sz val="13"/></font>\n' +
    '    <font><name val="맑은 고딕"/><b/><color rgb="FFFFFFFF"/><sz val="10"/></font>\n' +
    '    <font><name val="맑은 고딕"/><b/><color rgb="FF111827"/><sz val="10"/></font>\n' +
    '  </fonts>\n' +
    '  <fills count="5">\n' +
    '    <fill><patternFill patternType="none"/></fill>\n' +
    '    <fill><patternFill patternType="gray125"/></fill>\n' +
    '    <fill><patternFill patternType="solid"><fgColor rgb="FF111827"/><bgColor indexed="64"/></patternFill></fill>\n' +
    '    <fill><patternFill patternType="solid"><fgColor rgb="FFF3F4F6"/><bgColor indexed="64"/></patternFill></fill>\n' +
    '    <fill><patternFill patternType="solid"><fgColor rgb="FFEFF6FF"/><bgColor indexed="64"/></patternFill></fill>\n' +
    '  </fills>\n' +
    '  <borders count="2">\n' +
    '    <border><left/><right/><top/><bottom/><diagonal/></border>\n' +
    '    <border>\n' +
    '      <left style="thin"><color rgb="FFD1D5DB"/></left>\n' +
    '      <right style="thin"><color rgb="FFD1D5DB"/></right>\n' +
    '      <top style="thin"><color rgb="FFD1D5DB"/></top>\n' +
    '      <bottom style="thin"><color rgb="FFD1D5DB"/></bottom>\n' +
    '      <diagonal/>\n' +
    '    </border>\n' +
    '  </borders>\n' +
    '  <cellStyleXfs count="1">\n' +
    '    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>\n' +
    '  </cellStyleXfs>\n' +
    '  <cellXfs count="7">\n' +
    '    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>\n' +
    '    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf>\n' +
    '    <xf numFmtId="0" fontId="2" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>\n' +
    '    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>\n' +
    '    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>\n' +
    '    <xf numFmtId="0" fontId="3" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>\n' +
    '    <xf numFmtId="0" fontId="3" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>\n' +
    '  </cellXfs>\n' +
    '  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>\n' +
    '  <dxfs count="4">\n' +
    '    <dxf><font><name val="맑은 고딕"/><b/><color rgb="FF065F46"/></font><fill><patternFill patternType="solid"><fgColor rgb="FFD1FAE5"/><bgColor rgb="FFD1FAE5"/></patternFill></fill></dxf>\n' +
    '    <dxf><font><name val="맑은 고딕"/><b/><color rgb="FF991B1B"/></font><fill><patternFill patternType="solid"><fgColor rgb="FFFEE2E2"/><bgColor rgb="FFFEE2E2"/></patternFill></fill></dxf>\n' +
    '    <dxf><font><name val="맑은 고딕"/><b/><color rgb="FF374151"/></font><fill><patternFill patternType="solid"><fgColor rgb="FFE5E7EB"/><bgColor rgb="FFE5E7EB"/></patternFill></fill></dxf>\n' +
    '    <dxf><font><name val="맑은 고딕"/><b/><color rgb="FF92400E"/></font><fill><patternFill patternType="solid"><fgColor rgb="FFFEF3C7"/><bgColor rgb="FFFEF3C7"/></patternFill></fill></dxf>\n' +
    '  </dxfs>\n' +
    '  <tableStyles count="0" defaultTableStyle="TableStyleMedium9" defaultPivotStyle="PivotStyleLight16"/>\n' +
    '</styleSheet>';

  const rangeD = 'D' + startRow + ':D' + endRow;
  const rangeF = 'F' + startRow + ':F' + endRow;
  const titleText = esc(
    '[' + (projectName || 'QA-BASE') + '] ' + (screenTitle || '검증 화면') + ' — ' + levelLabel + ' (' + dateStr + ')'
  );
  const formulaD2 =
    '"PASS "&amp;COUNTIF(' + rangeF + ',"PASS")' +
    '&amp;"  ·  FAIL "&amp;COUNTIF(' + rangeF + ',"FAIL")' +
    '&amp;"  ·  NA "&amp;COUNTIF(' + rangeF + ',"NA")' +
    '&amp;"  ·  NT "&amp;COUNTIF(' + rangeF + ',"NT")';

  const sheet1Xml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">\n' +
    '  <dimension ref="A1:G' + endRow + '"/>\n' +
    '  <sheetViews>\n' +
    '    <sheetView workbookViewId="0">\n' +
    '      <pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/>\n' +
    '      <selection pane="bottomLeft" activeCell="F5" sqref="F5"/>\n' +
    '    </sheetView>\n' +
    '  </sheetViews>\n' +
    '  <sheetFormatPr defaultRowHeight="18"/>\n' +
    '  <cols>\n' +
    '    <col min="1" max="1" width="7" customWidth="1"/>\n' +
    '    <col min="2" max="2" width="16" customWidth="1"/>\n' +
    '    <col min="3" max="3" width="24" customWidth="1"/>\n' +
    '    <col min="4" max="4" width="52" customWidth="1"/>\n' +
    '    <col min="5" max="5" width="40" customWidth="1"/>\n' +
    '    <col min="6" max="6" width="16" customWidth="1"/>\n' +
    '    <col min="7" max="7" width="30" customWidth="1"/>\n' +
    '  </cols>\n' +
    '  <sheetData>\n' +
    '    <row r="1" ht="28" customHeight="1">\n' +
    '      <c r="A1" s="1" t="inlineStr"><is><t>' + titleText + '</t></is></c>\n' +
    '    </row>\n' +
    '    <row r="2" ht="22" customHeight="1">\n' +
    '      <c r="A2" s="6" t="inlineStr"><is><t>총 항목</t></is></c>\n' +
    '      <c r="B2" s="3"><f>COUNTA(' + rangeD + ')</f><v>' + items.length + '</v></c>\n' +
    '      <c r="C2" s="6" t="inlineStr"><is><t>판정 현황 집계</t></is></c>\n' +
    '      <c r="D2" s="3" t="str"><f>' + formulaD2 + '</f><v>PASS 0  ·  FAIL 0  ·  NA 0  ·  NT 0</v></c>\n' +
    '      <c r="E2" s="6" t="inlineStr"><is><t>결과 입력값: PASS / FAIL / NA / NT (F열 드롭다운 선택)</t></is></c>\n' +
    '    </row>\n' +
    '    <row r="4" ht="26" customHeight="1">\n' +
    '      <c r="A4" s="2" t="inlineStr"><is><t>No</t></is></c>\n' +
    '      <c r="B4" s="2" t="inlineStr"><is><t>기능 구분</t></is></c>\n' +
    '      <c r="C4" s="2" t="inlineStr"><is><t>영역 / 요소명</t></is></c>\n' +
    '      <c r="D4" s="2" t="inlineStr"><is><t>테스트 확인 항목</t></is></c>\n' +
    '      <c r="E4" s="2" t="inlineStr"><is><t>기대 동작 / 기획 기준</t></is></c>\n' +
    '      <c r="F4" s="2" t="inlineStr"><is><t>결과</t></is></c>\n' +
    '      <c r="G4" s="2" t="inlineStr"><is><t>비고 (이슈/메모)</t></is></c>\n' +
    '    </row>' +
    rowsXml +
    '\n  </sheetData>\n' +
    '  <conditionalFormatting sqref="' + rangeF + '">\n' +
    '    <cfRule type="cellIs" dxfId="0" priority="1" stopIfTrue="1" operator="equal"><formula>"PASS"</formula></cfRule>\n' +
    '    <cfRule type="cellIs" dxfId="1" priority="2" stopIfTrue="1" operator="equal"><formula>"FAIL"</formula></cfRule>\n' +
    '    <cfRule type="cellIs" dxfId="2" priority="3" stopIfTrue="1" operator="equal"><formula>"NA"</formula></cfRule>\n' +
    '    <cfRule type="cellIs" dxfId="3" priority="4" stopIfTrue="1" operator="equal"><formula>"NT"</formula></cfRule>\n' +
    '  </conditionalFormatting>\n' +
    '  <dataValidations count="1">\n' +
    '    <dataValidation type="list" allowBlank="1" showInputMessage="0" showErrorMessage="1" sqref="' + rangeF + '">\n' +
    '      <formula1>"PASS,FAIL,NA,NT"</formula1>\n' +
    '    </dataValidation>\n' +
    '  </dataValidations>\n' +
    '  <pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>\n' +
    '</worksheet>';

  const zip = new JSZip();
  zip.file('[Content_Types].xml', contentTypesXml);
  zip.file('_rels/.rels', relsXml);
  zip.file('xl/_rels/workbook.xml.rels', wbRelsXml);
  zip.file('xl/workbook.xml', workbookXml);
  zip.file('xl/styles.xml', stylesXml);
  zip.file('xl/worksheets/sheet1.xml', sheet1Xml);

  const blob = await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });

  const safeTitle = (
    (projectName || 'QA') + '_' +
    (screenTitle || '체크리스트') + '_' +
    (checklistLevel === 'detailed' ? '심화' : '간단') + '_' +
    dateStr
  )
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, '_');

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeTitle + '.xlsx';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
};

  export const AIAgentDashboard = ({ user, onNavigate, onLogout, onQuit }) => {  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const isViewer = user?.role === 'viewer';

  // 관리자(wow1324332) 계정 전용 권한 체크 및 전역 추천 이슈 표기 모드 ('full' | 'compact')
  const isSuperAdmin = [
    user?.id,
    user?.uid,
    user?.userId,
    user?.username,
    user?.loginId,
    user?.name,
    user?.email?.split('@')[0]
  ].some((v) => String(v || '').trim().toLowerCase() === 'wow1324332');

  const [issueDisplayMode, setIssueDisplayMode] = useState('full'); // 'full' | 'compact'
  const [showDisplayConfigModal, setShowDisplayConfigModal] = useState(false);
  const [savingDisplayMode, setSavingDisplayMode] = useState(false);

  // 관리자가 설정한 표기 방식을 모든 접속자 화면에 실시간 동기화
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'aiAgentConfig', 'globalSettings'),
      (snap) => {
        if (snap.exists()) {
          const mode = snap.data()?.issueDisplayMode;
          if (mode === 'full' || mode === 'compact') {
            setIssueDisplayMode(mode);
          }
        }
      },
      (err) => console.warn('표기 방식 설정 구독 오류:', err.message)
    );
    return () => unsub();
  }, []);

  const handleChangeIssueDisplayMode = async (nextMode) => {
    if (!isSuperAdmin || savingDisplayMode) return;
    setSavingDisplayMode(true);
    try {
      await setDoc(
        doc(db, 'aiAgentConfig', 'globalSettings'),
        {
          issueDisplayMode: nextMode,
          updatedBy: 'wow1324332',
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );
      setIssueDisplayMode(nextMode);
      if (nextMode === 'compact') setSelectedIssue(null);
      setShowDisplayConfigModal(false);
    } catch (err) {
      console.error('표기 방식 변경 실패:', err);
      setErrorMsg('표기 방식 저장에 실패했습니다.');
    } finally {
      setSavingDisplayMode(false);
    }
  };

  // --- 계층 구조: 사업부(Divisions) & 하위 프로젝트(Projects) 상태 ---
  const [divisions, setDivisions] = useState([]);
  const [projects, setProjects] = useState([]);
  const [activeDivisionId, setActiveDivisionId] = useState('');
  const [activeProjectId, setActiveProjectId] = useState('');
  const [expandedDivisionIds, setExpandedDivisionIds] = useState([]);
  const [projectSearch, setProjectSearch] = useState('');
  const seededRef = useRef(false);

  // 사업부 / 프로젝트 생성·수정·삭제 통합 모달 상태
  // modalConfig: { mode: 'add_div' | 'edit_div' | 'add_proj' | 'edit_proj', targetId: null, divisionId: null }
  const [modalConfig, setModalConfig] = useState({ mode: null, targetId: null, divisionId: null });
  const [modalInput, setModalInput] = useState('');
  // deleteConfirm: { type: 'div' | 'proj' | 'doc', id: '', name: '' }
  const [deleteConfirm, setDeleteConfirm] = useState(null);

  // --- 선택된 프로젝트의 학습 문서 상태 ---
  const [docs, setDocs] = useState([]);
  const [projectPages, setProjectPages] = useState([]);
  const [loadingPages, setLoadingPages] = useState(false);
  const [docPanelOpen, setDocPanelOpen] = useState(true);

  const [uploadDocType, setUploadDocType] = useState('figma'); // 'figma' | 'confluence' | 'jira'
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [uploadStatusText, setUploadStatusText] = useState('');
  const [bgSyncMap, setBgSyncMap] = useState({}); // { [docId]: percent }
  const docInputRef = useRef(null);

  // --- 메인 스샷 비교 스테이지 상태 ---
  const [screenshotDataUrl, setScreenshotDataUrl] = useState('');
  const [hintText, setHintText] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeProgress, setAnalyzeProgress] = useState(0);
  const [analyzeStageText, setAnalyzeStageText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const screenshotInputRef = useRef(null);

  // 순수 웹 시네마틱 라이브 캡처 & 클립보드 스냅 상태 (별도 설치 Zero)
  const [showTabPicker, setShowTabPicker] = useState(false);
  const [linkedTab, setLinkedTab] = useState(null); // { id, title, favIconUrl }
  const [snappingTab, setSnappingTab] = useState(false);
  const liveStreamRef = useRef(null);
  const liveVideoRef = useRef(null);

  // 연결 해제(X 클릭) 또는 컴포넌트 종료 시 스트림 자동 정리
  useEffect(() => {
    if (!linkedTab && liveStreamRef.current) {
      liveStreamRef.current.getTracks().forEach((t) => t.stop());
      liveStreamRef.current = null;
      if (liveVideoRef.current) liveVideoRef.current.srcObject = null;
    }
  }, [linkedTab]);

  useEffect(() => {
    return () => {
      if (liveStreamRef.current) {
        liveStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const openCinematicTabPicker = () => {
    setShowTabPicker(true);
  };

  // 실시간 검증 탭 스트림 연결
  const connectLiveTabStream = async () => {
    try {
      if (liveStreamRef.current) {
        liveStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      const controller = typeof window !== 'undefined' && 'CaptureController' in window
        ? new window.CaptureController()
        : null;
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { displaySurface: 'browser', cursor: 'always' },
        audio: false,
        selfBrowserSurface: 'exclude',
        ...(controller ? { controller } : {})
      });
      if (controller?.setFocusBehavior) {
        try { controller.setFocusBehavior('no-focus-change'); } catch {}
      }
      liveStreamRef.current = stream;

      if (!liveVideoRef.current) {
        const v = document.createElement('video');
        v.muted = true;
        v.playsInline = true;
        liveVideoRef.current = v;
      }
      liveVideoRef.current.srcObject = stream;
      await liveVideoRef.current.play();

      const track = stream.getVideoTracks()[0];
      const cleanTitle = (track?.label || '').replace(/^tab:/i, '').trim() || '실시간 검증 탭';
      track.onended = () => setLinkedTab(null);

      setLinkedTab({ id: 'live', title: cleanTitle, favIconUrl: '' });
      setErrorMsg('');
    } catch (err) {
      if (err?.name !== 'NotAllowedError') {
        setErrorMsg('화면 연결을 시작할 수 없습니다. PC Chrome 또는 Edge 브라우저를 사용해주세요.');
      }
    }
  };

  // 연결된 라이브 스트림에서 고해상도 무손실 스냅샷 즉시 추출
  const triggerTabCapture = () => {
    const video = liveVideoRef.current;
    if (!video || !video.videoWidth) return;
    setSnappingTab(true);
    try {
      const MAX_W = 2200;
      let w = video.videoWidth;
      let h = video.videoHeight;
      if (w > MAX_W) {
        h = Math.round((h * MAX_W) / w);
        w = MAX_W;
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(video, 0, 0, w, h);

      const isCompact = w * h <= 1500000;
      const dataUrl = isCompact
        ? canvas.toDataURL('image/png')
        : canvas.toDataURL('image/webp', 0.94);

      setScreenshotDataUrl(dataUrl);
      setShowTabPicker(false);
      setErrorMsg('');
    } finally {
      setSnappingTab(false);
    }
  };

  // 클립보드에 복사된 캡처 이미지를 원클릭으로 즉시 투입
  const grabFromClipboard = async () => {
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imgType = item.types.find((t) => t.startsWith('image/'));
        if (imgType) {
          const blob = await item.getType(imgType);
          const dataUrl = await compressImageFileToDataUrl(blob);
          setScreenshotDataUrl(dataUrl);
          setShowTabPicker(false);
          setErrorMsg('');
          return;
        }
      }
      setErrorMsg('클립보드에 복사된 이미지가 없습니다. 먼저 화면을 캡처(Win+Shift+S 등)해주세요.');
    } catch {
      setErrorMsg('브라우저 클립보드 권한이 거부되었거나 이미지가 없습니다. 화면에서 바로 Ctrl + V 를 눌러보세요.');
    }
  };

  // 에이전트 기능 루트 분기 ('compare' | 'checklist' | null) 및 체크리스트 상태
  const [agentRoute, setAgentRoute] = useState(null);
  const [checklistLevel, setChecklistLevel] = useState('simple'); // 'simple' | 'detailed'
  const [generatingChecklist, setGeneratingChecklist] = useState(false);
  const [checklistProgress, setChecklistProgress] = useState(0);
  const [checklistStageText, setChecklistStageText] = useState('');
  const [activeChecklist, setActiveChecklist] = useState(null);
  const [exportingExcel, setExportingExcel] = useState(false);

  // 분석 결과 & 히스토리 & 상세 모달 상태
  const [analyses, setAnalyses] = useState([]);
  const [activeAnalysis, setActiveAnalysis] = useState(null);
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false);
  const [selectedIssue, setSelectedIssue] = useState(null);
  const [copiedKey, setCopiedKey] = useState('');
  const [zoomImage, setZoomImage] = useState(null);

  // --- 우하단 플로팅 QA Agent 채팅 상태 ---
  const [agentOpen, setAgentOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const chatEndRef = useRef(null);

  // 1. 사업부 목록 구독 + 비어있을 경우 기본 6대 사업부 자동 시딩
  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'aiAgentDivisions'), async (snap) => {
      if (snap.empty && !seededRef.current && !isViewer) {
        seededRef.current = true;
        try {
          const batch = writeBatch(db);
          DEFAULT_DIVISIONS.forEach((div) => {
            batch.set(doc(db, 'aiAgentDivisions', div.id), {
              name: div.name,
              order: div.order,
              createdAt: serverTimestamp()
            });
          });
          await batch.commit();
        } catch (err) {
          console.error('기본 사업부 초기 세팅 실패:', err);
        }
        return;
      }

      const list = snap.docs
        .map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }))
        .sort((a, b) => {
          const ordDiff = (a.order ?? 999) - (b.order ?? 999);
          if (ordDiff !== 0) return ordDiff;
          return (a.createdAt?.seconds || 0) - (b.createdAt?.seconds || 0);
        });

      setDivisions(list);
      if (list.length > 0 && !activeDivisionId) {
        // 기본 선택을 '아파트너' 우선 또는 첫 번째 사업부로 지정
        const defaultDiv = list.find(d => d.name === '아파트너') || list[0];
        setActiveDivisionId(defaultDiv.id);
        setExpandedDivisionIds(prev => (prev.includes(defaultDiv.id) ? prev : [...prev, defaultDiv.id]));
      }
    });
    return () => unsub();
  }, [activeDivisionId, isViewer]);

  // 2. 전체 프로젝트 목록 구독 (사이드바 아코디언 트리 매핑용)
  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'aiAgentProjects'), (snap) => {
      const list = snap.docs
        .map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }))
        .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
      setProjects(list);
    });
    return () => unsub();
  }, []);

  // 3. 선택된 프로젝트의 학습 문서 및 분석 이력 구독
  useEffect(() => {
    if (!activeProjectId) {
      setDocs([]);
      setProjectPages([]);
      setAnalyses([]);
      setActiveAnalysis(null);
      return;
    }

    const qDocs = query(collection(db, 'aiAgentDocs'), where('projectId', '==', activeProjectId));
    const unsubDocs = onSnapshot(qDocs, (snap) => {
      const list = snap.docs
        .map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }))
        .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
      setDocs(list);
      // 문서가 하나도 없으면 첨부 패널 자동 펼침
      if (list.length === 0) setDocPanelOpen(true);
    });

    const qAnalyses = query(collection(db, 'aiAgentAnalyses'), where('projectId', '==', activeProjectId));
    const unsubAnalyses = onSnapshot(qAnalyses, (snap) => {
      const list = snap.docs
        .map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }))
        .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
      setAnalyses(list);
    });

    setChatMessages([]);
    setAgentRoute(null);
    setActiveAnalysis(null);
    setActiveChecklist(null);
    setScreenshotDataUrl('');
    setHintText('');
    setErrorMsg('');

    return () => {
      unsubDocs();
      unsubAnalyses();
    };
  }, [activeProjectId]);

  // 4. 활성화된 문서들의 파싱 페이지 인덱스 로드
  useEffect(() => {
    let cancelled = false;
    const loadActiveDocPages = async () => {
      const enabledDocs = docs.filter(d => d.enabled !== false);
      if (enabledDocs.length === 0) {
        setProjectPages([]);
        return;
      }
      setLoadingPages(true);
      try {
        const gathered = [];
        for (const d of enabledDocs) {
          const chunksSnap = await getDocs(collection(db, 'aiAgentDocs', d.id, 'chunks'));
          const chunkList = chunksSnap.docs
            .map(c => c.data())
            .sort((a, b) => (a.chunkIndex || 0) - (b.chunkIndex || 0));
          chunkList.forEach(ch => {
            (ch.pages || []).forEach(p => {
              gathered.push({
                docId: d.id,
                docName: d.name,
                docType: d.docType,
                pageNum: p.pageNum,
                text: p.text || '',
                imageUrl: p.imageUrl || ''
              });
            });
          });
        }
        if (!cancelled) setProjectPages(gathered);
      } catch (err) {
        console.error('문서 청크 로드 오류:', err);
      } finally {
        if (!cancelled) setLoadingPages(false);
      }
    };
    loadActiveDocPages();
    return () => {
      cancelled = true;
    };
  }, [docs]);

  // 5. 전역 Ctrl + V 클립보드 스샷 즉시 붙여넣기 (프로젝트 진입 상태에서만 동작)
  useEffect(() => {
    const handleGlobalPaste = async (e) => {
      if (!activeProjectId) return;
      const items = Array.from(e.clipboardData?.items || []);
      const imgItem = items.find(it => it.type.startsWith('image/'));
      if (!imgItem) return;
      e.preventDefault();
      const blob = imgItem.getAsFile();
      if (!blob) return;
      try {
        const compressed = await compressImageFileToDataUrl(blob);
        setScreenshotDataUrl(compressed);
        setErrorMsg('');
      } catch (err) {
        console.error('클립보드 이미지 처리 실패:', err);
      }
    };
    window.addEventListener('paste', handleGlobalPaste);
    return () => window.removeEventListener('paste', handleGlobalPaste);
  }, [activeProjectId]);

  // 6. ESC 키 모달 닫기
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (zoomImage) setZoomImage(null);
        else if (showTabPicker) setShowTabPicker(false);
        else if (selectedIssue) setSelectedIssue(null);
        else if (deleteConfirm) setDeleteConfirm(null);
        else if (modalConfig.mode) setModalConfig({ mode: null, targetId: null, divisionId: null });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoomImage, showTabPicker, selectedIssue, deleteConfirm, modalConfig.mode]);

  useEffect(() => {
    if (agentOpen) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages, agentOpen]);

  // --- 사업부 / 프로젝트 계층 헬퍼 및 CRUD ---
  const fallbackDivId = divisions.find(d => d.name === '아파트너')?.id || divisions[0]?.id || '';

  const getDivisionProjects = (divId) =>
    projects.filter(p => (p.divisionId || fallbackDivId) === divId);

  const toggleExpandDivision = (e, divId) => {
    e.stopPropagation();
    setExpandedDivisionIds(prev =>
      prev.includes(divId) ? prev.filter(id => id !== divId) : [...prev, divId]
    );
  };

  const handleSelectDivision = (divId) => {
    setActiveDivisionId(divId);
    setActiveProjectId('');
    if (!expandedDivisionIds.includes(divId)) {
      setExpandedDivisionIds(prev => [...prev, divId]);
    }
  };

  const handleSelectProject = (proj) => {
    const divId = proj.divisionId || fallbackDivId;
    setActiveDivisionId(divId);
    setActiveProjectId(proj.id);
    if (!expandedDivisionIds.includes(divId)) {
      setExpandedDivisionIds(prev => [...prev, divId]);
    }
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setSidebarOpen(false);
    }
  };

  const openModal = (mode, { targetId = null, divisionId = null, initialText = '' } = {}) => {
    setModalConfig({ mode, targetId, divisionId });
    setModalInput(initialText);
  };

  const handleModalSubmit = async (e) => {
    e.preventDefault();
    const name = modalInput.trim();
    if (!name || isViewer) return;

    const { mode, targetId, divisionId } = modalConfig;

    if (mode === 'add_div') {
      const nextOrder = divisions.length > 0 ? Math.max(...divisions.map(d => d.order ?? 10)) + 1 : 1;
      const newDivRef = await addDoc(collection(db, 'aiAgentDivisions'), {
        name,
        order: nextOrder,
        authorName: user?.name || 'User',
        createdAt: serverTimestamp()
      });
      setActiveDivisionId(newDivRef.id);
      setActiveProjectId('');
      setExpandedDivisionIds(prev => [...prev, newDivRef.id]);
    } else if (mode === 'edit_div' && targetId) {
      await updateDoc(doc(db, 'aiAgentDivisions', targetId), {
        name,
        updatedAt: serverTimestamp()
      });
    } else if (mode === 'add_proj' && divisionId) {
      const newProjRef = await addDoc(collection(db, 'aiAgentProjects'), {
        divisionId,
        name,
        authorId: user?.id || user?.email || 'user',
        authorName: user?.name || 'User',
        createdAt: serverTimestamp()
      });
      setActiveDivisionId(divisionId);
      setActiveProjectId(newProjRef.id);
      if (!expandedDivisionIds.includes(divisionId)) {
        setExpandedDivisionIds(prev => [...prev, divisionId]);
      }
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        setSidebarOpen(false);
      }
    } else if (mode === 'edit_proj' && targetId) {
      await updateDoc(doc(db, 'aiAgentProjects', targetId), {
        name,
        updatedAt: serverTimestamp()
      });
    }

    setModalInput('');
    setModalConfig({ mode: null, targetId: null, divisionId: null });
  };

  const executeConfirmedDelete = async () => {
    if (!deleteConfirm || isViewer) return;
    const { type, id } = deleteConfirm;

    if (type === 'div') {
      // 하위 프로젝트도 함께 정리
      const childProjs = getDivisionProjects(id);
      for (const cp of childProjs) {
        await deleteDoc(doc(db, 'aiAgentProjects', cp.id));
      }
      await deleteDoc(doc(db, 'aiAgentDivisions', id));
      if (activeDivisionId === id) {
        const remain = divisions.filter(d => d.id !== id);
        setActiveDivisionId(remain[0]?.id || '');
        setActiveProjectId('');
      }
    } else if (type === 'proj') {
      await deleteDoc(doc(db, 'aiAgentProjects', id));
      if (activeProjectId === id) {
        setActiveProjectId('');
      }
    } else if (type === 'doc') {
      await deleteDoc(doc(db, 'aiAgentDocs', id));
    }

    setDeleteConfirm(null);
  };

  // --- 문서 파싱 유틸리티 (PDF & 지라 Word .doc/.docx) ---
  const parseWordFile = async (file) => {
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf.slice(0, 4));
    const isZipDocx = bytes[0] === 0x50 && bytes[1] === 0x4b;

    let fullText = '';

    if (isZipDocx) {
      const JSZip = await ensureJsZip();
      const zip = await JSZip.loadAsync(buf);
      const docXml = await zip.file('word/document.xml')?.async('string');
      const commentsXml = await zip.file('word/comments.xml')?.async('string');

      const extractXmlText = (xmlStr) => {
        if (!xmlStr) return '';
        const xmlDoc = new DOMParser().parseFromString(xmlStr, 'application/xml');
        const paragraphs = Array.from(xmlDoc.getElementsByTagName('w:p'));
        return paragraphs
          .map(p => Array.from(p.getElementsByTagName('w:t')).map(t => t.textContent).join(''))
          .filter(line => line.trim())
          .join('\n');
      };

      fullText = extractXmlText(docXml);
      const commentText = extractXmlText(commentsXml);
      if (commentText) {
        fullText += `\n\n[문서 코멘트/변경 이력]\n${commentText}`;
      }
    } else {
      const rawHtml = new TextDecoder('utf-8').decode(buf);
      const htmlDoc = new DOMParser().parseFromString(rawHtml, 'text/html');
      htmlDoc.querySelectorAll('script, style, meta, link').forEach(el => el.remove());

      const lines = [];
      htmlDoc.querySelectorAll('h1, h2, h3, tr, p, li, div.action-body').forEach(el => {
        if (el.tagName === 'TR') {
          const cells = Array.from(el.querySelectorAll('th, td'))
            .map(c => c.innerText?.replace(/\s+/g, ' ').trim())
            .filter(Boolean);
          if (cells.length > 0) lines.push(cells.join(' | '));
        } else if (!el.closest('tr')) {
          const txt = el.innerText?.replace(/\s+/g, ' ').trim();
          if (txt) lines.push(txt);
        }
      });
      fullText = lines.length > 0 ? Array.from(new Set(lines)).join('\n') : (htmlDoc.body?.innerText || rawHtml);
    }

    const sections = [];
    const CHUNK_LEN = 2500;
    for (let i = 0; i < fullText.length; i += CHUNK_LEN) {
      sections.push({
        pageNum: sections.length + 1,
        text: fullText.slice(i, i + CHUNK_LEN),
        imageUrl: ''
      });
    }
    return sections.length > 0 ? sections : [{ pageNum: 1, text: fullText || '(내용 없음)', imageUrl: '' }];
  };

  // 1단계: 이미지 렌더링 없이 전 페이지 텍스트 + 피그마 폰트(px)/좌표만 초고속 추출 (247p 기준 2~3초)
  const extractPdfTextFast = async (pdf, docType) => {
    const total = pdf.numPages;
    const extracted = new Array(total);
    const TEXT_BATCH = 35;

    const extractPage = async (pageNum) => {
      const page = await pdf.getPage(pageNum);
      const baseVp = page.getViewport({ scale: 1 });
      const textContent = await page.getTextContent();
      let lastY = null;
      let lastRightX = null;
      let lastFs = null;
      let pageText = docType === 'figma'
        ? `[프레임규격:${Math.round(baseVp.width)}x${Math.round(baseVp.height)}px]\n`
        : '';

      for (const item of textContent.items) {
        const str = item.str || '';
        if (!str) continue;
        const rawX = item.transform ? item.transform[4] : null;
        const x = rawX !== null ? Math.round(rawX) : null;
        const y = item.transform ? Math.round(item.transform[5]) : null;
        const rawW = item.width || 0;
        const w = Math.round(rawW);
        const fs = item.transform ? Math.round(Math.hypot(item.transform[0], item.transform[1])) : 0;
        const topY = y !== null ? Math.round(baseVp.height - y) : null;
        const gapX = lastRightX !== null && rawX !== null ? rawX - lastRightX : 0;
        const isDiffBlockOnRow =
          lastY !== null &&
          ((rawX !== null && lastRightX !== null && (gapX > Math.max(12, fs * 0.75) || gapX < -6)) ||
            (docType === 'figma' && lastFs !== null && fs > 0 && fs !== lastFs));
        const isNewLine = (lastY !== null && y !== null && Math.abs(y - lastY) > 4) || isDiffBlockOnRow;

        if (isNewLine) {
          pageText += '\n';
          lastFs = null;
        } else if (
          pageText &&
          !pageText.endsWith('\n') &&
          !pageText.endsWith(' ') &&
          !str.startsWith(' ') &&
          gapX > Math.max(4.5, fs * 0.33)
        ) {
          pageText += ' ';
        }

        if (docType === 'figma' && fs > 0 && fs !== lastFs && str.trim()) {
          if ((isNewLine || lastY === null) && topY !== null) {
            const xTag = x !== null ? `x:${x}|` : '';
            const wTag = w > 0 ? `|w:${w}` : '';
            pageText += `[${xTag}y:${topY}${wTag}|${fs}px] `;
          } else {
            pageText += w > 0 ? `[w:${w}|${fs}px] ` : `[${fs}px] `;
          }
          lastFs = fs;
        }

        pageText += str;
        if (y !== null) lastY = y;
        if (rawX !== null) lastRightX = rawX + Math.max(rawW, str.trim().length * fs * 0.55);
      } 

      extracted[pageNum - 1] = {
        pageNum,
        text: pageText.trim(),
        imageUrl: ''
      };
    };

    for (let start = 1; start <= total; start += TEXT_BATCH) {
      const jobs = [];
      for (let p = start; p < start + TEXT_BATCH && p <= total; p++) {
        jobs.push(extractPage(p));
      }
      await Promise.all(jobs);
      const done = Math.min(start + TEXT_BATCH - 1, total);
      setUploadStatusText(`텍스트·폰트 규격 초고속 인덱싱 중... (${done} / ${total}p)`);
    }

    return extracted;
  };

   // 피그마 PDF 벡터 캔버스에서 볼드 굵기·글자색·컴포넌트 박스(크기·곡률·상하쏠림·배경·테두리)를 사전 실측
  const extractFigmaPageUiSpecs = async (page, baseVp, pixels, cw, ch, scale) => {
    const textContent = await page.getTextContent();
    const styles = textContent.styles || {};
    const toHexRgb = (r, g, b) =>
      '#' +
      [r, g, b]
        .map((v) => ('0' + Math.max(0, Math.min(255, Math.round(v))).toString(16)).slice(-2))
        .join('')
        .toUpperCase();
    const cDist = (idx, r0, g0, b0) =>
      Math.max(
        Math.abs(pixels[idx] - r0),
        Math.abs(pixels[idx + 1] - g0),
        Math.abs(pixels[idx + 2] - b0)
      );
    const ray1D = (sx, sy, dx, dy, r0, g0, b0, tol, maxSteps) => {
      let cx = sx;
      let cy = sy;
      let steps = 0;
      while (steps < maxSteps && cx + dx >= 0 && cx + dx < cw && cy + dy >= 0 && cy + dy < ch) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (cDist((ny * cw + nx) * 4, r0, g0, b0) > tol) break;
        cx = nx;
        cy = ny;
        steps++;
      }
      return dx !== 0 ? cx : cy;
    };

    const sampleSpanBg = (fx, fw, fBaseY, fFs) => {
      const sx0 = Math.max(0, Math.min(cw - 1, Math.round(fx * scale)));
      const sx1 = Math.max(sx0, Math.min(cw - 1, Math.round((fx + fw) * scale)));
      const syT = Math.max(0, Math.min(ch - 1, Math.round((fBaseY - fFs * 0.84) * scale)));
      const syB = Math.max(0, Math.min(ch - 1, Math.round((fBaseY + fFs * 0.20) * scale)));
      const rArr = [], gArr = [], bArr = [];
      const st = Math.max(1, Math.floor((sx1 - sx0 + 1) / 8));
      for (let xx = sx0; xx <= sx1; xx += st) {
        const i1 = (syT * cw + xx) * 4;
        const i2 = (syB * cw + xx) * 4;
        rArr.push(pixels[i1], pixels[i2]);
        gArr.push(pixels[i1 + 1], pixels[i2 + 1]);
        bArr.push(pixels[i1 + 2], pixels[i2 + 2]);
      }
      rArr.sort((a, b) => a - b);
      gArr.sort((a, b) => a - b);
      bArr.sort((a, b) => a - b);
      const m = rArr.length >> 1;
      return [rArr[m] ?? 255, gArr[m] ?? 255, bArr[m] ?? 255];
    };

    const hasBoundaryBetween = (prevPh, curLeft, curBaseY, curFs, curBg) => {
      const pBg = prevPh.bg;
      if (Math.max(Math.abs(pBg[0] - curBg[0]), Math.abs(pBg[1] - curBg[1]), Math.abs(pBg[2] - curBg[2])) > 8) {
        return true;
      }
      const gxStart = Math.max(0, Math.min(cw - 1, Math.round(prevPh.endX * scale)));
      const gxEnd = Math.max(gxStart, Math.min(cw - 1, Math.round(curLeft * scale)));
      if (gxEnd - gxStart < 2) return false;
      const yTopBand = Math.max(0, Math.min(ch - 1, Math.round((curBaseY - curFs * 0.84) * scale)));
      const yBotBand = Math.max(0, Math.min(ch - 1, Math.round((curBaseY + curFs * 0.20) * scale)));
      for (let xx = gxStart; xx <= gxEnd; xx++) {
        if (
          cDist((yTopBand * cw + xx) * 4, pBg[0], pBg[1], pBg[2]) > 8 &&
          cDist((yBotBand * cw + xx) * 4, pBg[0], pBg[1], pBg[2]) > 8
        ) {
          return true;
        }
      }
      return false;
    };

    const phrases = [];
    for (const item of textContent.items || []) {
      const rawStr = item.str || '';
      if (!rawStr.trim() || !item.transform) continue;
      const fs = Math.round(Math.hypot(item.transform[0], item.transform[1]));
      if (fs <= 0) continue;
      const rawX = item.transform[4];
      const rawY = item.transform[5];
      const pt1x = baseVp.convertToViewportPoint
        ? baseVp.convertToViewportPoint(rawX, rawY)
        : [rawX, baseVp.height - rawY];
      const fx = pt1x[0];
      const fw = Math.max(3, item.width || rawStr.trim().length * fs * 0.6);
      const x = Math.round(fx);
      const baseY = Math.round(pt1x[1]);
      const w = Math.max(4, Math.round(fw));
      const fontMeta = ((item.fontName || '') + ' ' + (styles[item.fontName]?.fontFamily || '')).toLowerCase();
      const spanBg = sampleSpanBg(fx, fw, baseY, fs);

      const prev = phrases.length > 0 ? phrases[phrases.length - 1] : null;
      const sameRow = prev && Math.abs(baseY - prev.baseY) <= 3;
      const floatGapX = prev ? fx - prev.endX : 9999;

      if (
        sameRow &&
        fs === prev.fs &&
        floatGapX >= -3.5 &&
        floatGapX <= Math.max(10, fs * 0.72) &&
        !hasBoundaryBetween(prev, fx, baseY, fs, spanBg)
      ) {
        const needSpace =
          floatGapX > Math.max(4.5, fs * 0.33) && !prev.text.endsWith(' ') && !rawStr.startsWith(' ');
        prev.text += (needSpace ? ' ' : '') + rawStr;
        prev.endX = Math.max(prev.endX, fx + fw);
        prev.w = Math.max(4, Math.round(prev.endX - prev.fx));
      } else {
        phrases.push({ x, fx, endX: fx + fw, baseY, w, fs, text: rawStr, fontMeta, bg: spanBg });
      }
    }

    const lines = [
      `[프레임규격:${Math.round(baseVp.width)}x${Math.round(baseVp.height)}px]`,
      '[UI수치인덱싱:v2]'
    ];

    for (const ph of phrases) {
      const cleanTxt = ph.text.replace(/\s+/g, ' ').trim();
      if (!cleanTxt) continue;

      const cfs = ph.fs * scale;
      const gx0 = Math.max(0, Math.min(cw - 1, Math.round(ph.x * scale) - 2));
      const gx1 = Math.max(gx0 + 1, Math.min(cw - 1, Math.round((ph.x + ph.w) * scale) + 2));
      const cBaseY = Math.round(ph.baseY * scale);
      const gy0 = Math.max(0, Math.min(ch - 1, Math.round(cBaseY - cfs * 0.84)));
      const gy1 = Math.max(gy0 + 1, Math.min(ch - 1, Math.round(cBaseY + cfs * 0.20)));

      const rs = [], gs = [], bs = [];
      const sampleStep = Math.max(1, Math.floor((gx1 - gx0) / 20));
      for (let xx = gx0; xx <= gx1; xx += sampleStep) {
        const iT = (gy0 * cw + xx) * 4;
        const iB = (gy1 * cw + xx) * 4;
        rs.push(pixels[iT], pixels[iB]);
        gs.push(pixels[iT + 1], pixels[iB + 1]);
        bs.push(pixels[iT + 2], pixels[iB + 2]);
      }
      rs.sort((a, b) => a - b);
      gs.sort((a, b) => a - b);
      bs.sort((a, b) => a - b);
      const midIdx = rs.length >> 1;
      const bgR = rs[midIdx] ?? 255;
      const bgG = gs[midIdx] ?? 255;
      const bgB = bs[midIdx] ?? 255;
      const bgHex = toHexRgb(bgR, bgG, bgB);

      let maxDiff = 0;
      let fgR = bgR, fgG = bgG, fgB = bgB;
      for (let yy = gy0; yy <= gy1; yy++) {
        const rOff = yy * cw;
        for (let xx = gx0; xx <= gx1; xx += 2) {
          const idx = (rOff + xx) * 4;
          const d = cDist(idx, bgR, bgG, bgB);
          if (d > maxDiff) {
            maxDiff = d;
            fgR = pixels[idx];
            fgG = pixels[idx + 1];
            fgB = pixels[idx + 2];
          }
        }
      }

      let inkT = gy0, inkB = gy1;
      const thr = Math.max(16, Math.round(maxDiff * 0.35));
      if (maxDiff >= 18) {
        let foundInk = false;
        for (let yy = gy0; yy <= gy1; yy++) {
          const rOff = yy * cw;
          for (let xx = gx0; xx <= gx1; xx++) {
            if (cDist((rOff + xx) * 4, bgR, bgG, bgB) > thr) {
              if (!foundInk) {
                inkT = yy;
                foundInk = true;
              }
              inkB = yy;
              break;
            }
          }
        }
      }
      const fgHex = maxDiff >= 18 ? toHexRgb(fgR, fgG, fgB) : '#333333';

      let fwTag = '400(일반)';
      if (/extrabold|heavy|black|800|900/.test(ph.fontMeta)) fwTag = '800(엑스트라볼드)';
      else if (/semibold|demibold|600/.test(ph.fontMeta)) fwTag = '600(세미볼드)';
      else if (/bold|700/.test(ph.fontMeta)) fwTag = '700(볼드)';
      else if (/medium|500/.test(ph.fontMeta)) fwTag = '500(미디엄)';
      else if (/light|thin|300|200/.test(ph.fontMeta)) fwTag = '300(얇음)';
      else if (maxDiff >= 18 && cfs >= 14) {
        const scanX1 = Math.min(gx1, gx0 + Math.round(cfs * 8));
        const rw = scanX1 - gx0 + 1;
        const rh = inkB - inkT + 1;
        if (rw >= 4 && rh >= 4) {
          const alpha = new Float32Array(rw * rh);
          let area = 0, tv = 0;
          for (let yy = 0; yy < rh; yy++) {
            const pRow = (inkT + yy) * cw;
            const aRow = yy * rw;
            for (let xx = 0; xx < rw; xx++) {
              let a = cDist((pRow + gx0 + xx) * 4, bgR, bgG, bgB) / maxDiff;
              if (a > 1) a = 1;
              if (a > 0.14) {
                alpha[aRow + xx] = a;
                area += a;
              }
            }
          }
          for (let yy = 0; yy < rh; yy++) {
            const aRow = yy * rw;
            for (let xx = 0; xx < rw - 1; xx++) tv += Math.abs(alpha[aRow + xx + 1] - alpha[aRow + xx]);
          }
          for (let yy = 0; yy < rh - 1; yy++) {
            const aRow = yy * rw;
            for (let xx = 0; xx < rw; xx++) tv += Math.abs(alpha[aRow + rw + xx] - alpha[aRow + xx]);
          }
          if (tv >= 1) {
            const ratio = (2 * area / tv) / cfs;
            const cjkOffset = /[가-힣]/.test(cleanTxt) ? 0 : 0.007;
            if (ratio >= 0.091 + cjkOffset) fwTag = '700(볼드)';
            else if (ratio >= 0.080 + cjkOffset) fwTag = '600(세미볼드)';
            else if (ratio >= 0.068 + cjkOffset) fwTag = '500(미디엄)';
          }
        }
      }

      const uiParts = [`굵기:${fwTag}`, `글자:${fgHex}`];

      const BOX_TOL = 5;
      const midX = (gx0 + gx1) >> 1;
      const maxRayY = Math.round(110 * scale);
      const rayStartTop = Math.max(0, Math.min(gy0, inkT - Math.max(2, Math.round(scale))));
      const rayStartBot = Math.min(ch - 1, Math.max(gy1, inkB + Math.max(2, Math.round(scale))));
      const bTop = ray1D(midX, rayStartTop, 0, -1, bgR, bgG, bgB, BOX_TOL, maxRayY);
      const bBot = ray1D(midX, rayStartBot, 0, 1, bgR, bgG, bgB, BOX_TOL, maxRayY);
      const boxHPx = bBot - bTop + 1;
      const boxH1x = Math.round(boxHPx / scale);

      if (boxH1x >= 20 && boxH1x <= 96 && bTop > 1 && bBot < ch - 2) {
        const maxRayX = Math.round(baseVp.width * 0.95 * scale);
        const pyTop = Math.max(bTop + 2, Math.min(inkT - 2, bTop + Math.round(4 * scale)));
        const pyBot = Math.min(bBot - 2, Math.max(inkB + 2, bBot - Math.round(4 * scale)));
        let bLeft = gx0;
        let bRight = gx1;
        for (const py of [pyTop, pyBot]) {
          if (py > 0 && py < ch && cDist((py * cw + midX) * 4, bgR, bgG, bgB) <= BOX_TOL) {
            const l = ray1D(midX, py, -1, 0, bgR, bgG, bgB, BOX_TOL, maxRayX);
            const r = ray1D(midX, py, 1, 0, bgR, bgG, bgB, BOX_TOL, maxRayX);
            if (l < bLeft) bLeft = l;
            if (r > bRight) bRight = r;
          }
        }
        const boxWPx = bRight - bLeft + 1;
        const boxW1x = Math.round(boxWPx / scale);
        const isFilledBg = bgR < 251 || bgG < 251 || bgB < 251;

        let borderHex = '';
        for (let d = 1; d <= 3; d++) {
          if (bTop - d >= 0) {
            const bi = ((bTop - d) * cw + midX) * 4;
            if (cDist(bi, bgR, bgG, bgB) > BOX_TOL && (pixels[bi] < 250 || pixels[bi + 1] < 250 || pixels[bi + 2] < 250)) {
              borderHex = toHexRgb(pixels[bi], pixels[bi + 1], pixels[bi + 2]);
              break;
            }
          }
        }

        if (boxW1x >= 32 && boxW1x <= Math.round(baseVp.width * 0.94) && (isFilledBg || borderHex)) {
          const pt1x = Math.max(0, Math.round((inkT - bTop) / scale));
          const pb1x = Math.max(0, Math.round((bBot - inkB) / scale));
          const padAsym = Math.abs(pt1x - pb1x);
          let radius1x = 0;
          const minSide = Math.min(boxWPx, boxHPx);
          if (minSide >= 12) {
            const maxDiag = Math.min(Math.ceil(minSide * 0.22) + 2, 70);
            const corners = [
              [bLeft, bTop, 1, 1],
              [bRight, bTop, -1, 1],
              [bLeft, bBot, 1, -1],
              [bRight, bBot, -1, -1]
            ];
            const insets = [];
            for (const [cx0, cy0, dx, dy] of corners) {
              let lastOut = -1;
              for (let k = 0; k <= maxDiag; k++) {
                const px = cx0 + dx * k;
                const py = cy0 + dy * k;
                if (px < 0 || px >= cw || py < 0 || py >= ch) break;
                if (cDist((py * cw + px) * 4, bgR, bgG, bgB) > BOX_TOL) lastOut = k;
              }
              insets.push(lastOut + 1);
            }
            insets.sort((a, b) => a - b);
            if (insets[1] >= 2) {
              radius1x = Math.min(Math.round(boxH1x / 2), Math.round((insets[1] / 0.2929) / scale));
            }
          }
          uiParts.push(
            `박스:${boxW1x}x${boxH1x},곡률:${radius1x},상하쏠림:${padAsym},배경:${bgHex}${borderHex ? ',테두리:' + borderHex : ''}`
          );
        }
      }

      lines.push(`[x:${ph.x}|y:${ph.baseY}|w:${ph.w}|${ph.fs}px] ${cleanTxt} [ui:${uiParts.join('|')}]`);
    }

    return lines.join('\n');
  };

  // 2단계: 피그마 시안 이미지를 화면 잠금 없이 백그라운드에서 WebP + 18채널 병렬 업로드
  const syncFigmaImagesInBackground = async (pdf, docId, chunkMetaList, storageBasePath) => {
    const total = pdf.numPages;
    let doneCount = 0;
    setBgSyncMap(prev => ({ ...prev, [docId]: 1 }));

    const canWebp = (() => {
      try {
        const c = document.createElement('canvas');
        c.width = 1;
        c.height = 1;
        return c.toDataURL('image/webp').startsWith('data:image/webp');
      } catch {
        return false;
      }
    })();
    const mime = canWebp ? 'image/webp' : 'image/jpeg';
    const ext = canWebp ? 'webp' : 'jpg';
    const quality = canWebp ? 0.88 : 0.9;

    const pageObjMap = new Map();
    chunkMetaList.forEach(cm => {
      cm.pages.forEach(p => pageObjMap.set(p.pageNum, p));
    });

    const MAX_CONCURRENT_UPLOADS = 18;
    const inFlight = new Set();

    try {
      for (let pageNum = 1; pageNum <= total; pageNum++) {
        const page = await pdf.getPage(pageNum);
        const baseVp = page.getViewport({ scale: 1 });

        // 1920px 와이드 프레임 안의 중앙 640px 폼도 2배율 초고화질로 뽑히도록 최소 스케일 확보
        let scale = Math.min(2.5, Math.max(1.8, 2800 / Math.max(baseVp.width, 320)));
        if (baseVp.height * scale > 4400) {
          scale = 4400 / baseVp.height;
        }
        const vp = page.getViewport({ scale });

        const canvas = document.createElement('canvas');
        const cw = Math.round(vp.width);
        const ch = Math.round(vp.height);
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, cw, ch);
        await page.render({ canvasContext: ctx, viewport: vp }).promise;

        // 바깥쪽 순백색(#FFFFFF) 빈 배경만 초고속 스캔하여 자동 크롭 (#F7F7F7 연회색 인풋은 안전 보존)
        let targetCanvas = canvas;
        try {
          const pixels = ctx.getImageData(0, 0, cw, ch).data;
          const pageTarget = pageObjMap.get(pageNum);
          if (pageTarget) {
            pageTarget.text = await extractFigmaPageUiSpecs(page, baseVp, pixels, cw, ch, scale);
          }
          let minX = cw, minY = ch, maxX = 0, maxY = 0;
          const step = 4;
          for (let py = 0; py < ch; py += step) {
            const rowOff = py * cw * 4;
            for (let px = 0; px < cw; px += step) {
              const i = rowOff + px * 4;
              if (pixels[i] < 252 || pixels[i + 1] < 252 || pixels[i + 2] < 252) {
                if (px < minX) minX = px;
                if (px > maxX) maxX = px;
                if (py < minY) minY = py;
                if (py > maxY) maxY = py;
              }
            }
          }
          if (maxX > minX && maxY > minY) {
            const pad = Math.round(32 * scale);
            const cx0 = Math.max(0, minX - pad);
            const cy0 = Math.max(0, minY - pad);
            const cropW = Math.min(cw - cx0, maxX - minX + pad * 2);
            const cropH = Math.min(ch - cy0, maxY - minY + pad * 2);

            if (cropW * cropH < cw * ch * 0.85 && cropW >= 240 && cropH >= 120) {
              const cropped = document.createElement('canvas');
              cropped.width = cropW;
              cropped.height = cropH;
              cropped.getContext('2d').drawImage(canvas, cx0, cy0, cropW, cropH, 0, 0, cropW, cropH);
              targetCanvas = cropped;
            }
          }
        } catch {}

        const blob = await new Promise(res => targetCanvas.toBlob(b => res(b), mime, quality));
        // GPU 캔버스 메모리 즉시 해제
        if (targetCanvas !== canvas) {
          targetCanvas.width = 0;
          targetCanvas.height = 0;
        }
        canvas.width = 0;
        canvas.height = 0;
        page.cleanup();

        if (blob) {
          const uploadTask = (async () => {
            const imgRef = ref(storage, `${storageBasePath}/p_${String(pageNum).padStart(4, '0')}.${ext}`);
            await uploadBytes(imgRef, blob, { contentType: mime });
            const url = await getDownloadURL(imgRef);
            const target = pageObjMap.get(pageNum);
            if (target) target.imageUrl = url;
          })()
            .catch(err => console.warn(`p.${pageNum} 시안 업로드 건너뜀:`, err.message))
            .finally(() => {
              doneCount++;
              const pct = Math.min(99, Math.round((doneCount / total) * 100));
              setBgSyncMap(prev => ({ ...prev, [docId]: pct }));
            });

          inFlight.add(uploadTask);
          uploadTask.finally(() => inFlight.delete(uploadTask));

          // 18개 업로드 파이프가 꽉 찼을 때만 가장 먼저 끝나는 1개를 대기 (유휴 시간 제로)
          if (inFlight.size >= MAX_CONCURRENT_UPLOADS) {
            await Promise.race(inFlight);
          }
        }

        if (pageNum % 10 === 0) {
          await new Promise(r => setTimeout(r, 0));
        }
      }

      await Promise.all(inFlight);

      // 완성된 시안 URL들을 청크에 일괄 반영 후 문서 메타 갱신(자동 리로드 트리거)
      let batch = writeBatch(db);
      let ops = 0;
      for (const cm of chunkMetaList) {
        batch.update(cm.chunkRef, { pages: cm.pages });
        ops++;
        if (ops >= 400) {
          await batch.commit();
          batch = writeBatch(db);
          ops = 0;
        }
      }
      if (ops > 0) await batch.commit();

      await updateDoc(doc(db, 'aiAgentDocs', docId), {
        visualSyncedAt: serverTimestamp(),
        uiSpecsIndexed: true
      });
    } catch (err) {
      console.warn('백그라운드 시안 동기화 중단:', err.message);
    } finally {
      setBgSyncMap(prev => {
        const next = { ...prev };
        delete next[docId];
        return next;
      });
    }
  };

  // --- 프로젝트 기준 문서 업로드 ---
  const handleDocFileChange = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0 || !activeProjectId || isViewer) return;

    setUploadingDoc(true);
    setErrorMsg('');

    try {
      for (const file of files) {
        const lower = file.name.toLowerCase();
        const isWord = lower.endsWith('.doc') || lower.endsWith('.docx');
        const isPdf = lower.endsWith('.pdf');
        const effectiveType = isWord ? 'jira' : uploadDocType;
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const storageBasePath = `ai_agent_docs/${activeProjectId}/${Date.now()}_${safeName}`;

        const origRef = ref(storage, `${storageBasePath}/original_${safeName}`);
        // 원본 Storage 업로드와 문서 텍스트 파싱을 동시에 병렬 시작
        const origUploadPromise = uploadBytes(origRef, file).then(() => getDownloadURL(origRef));

        let parsedPages = [];
        let loadedPdf = null;

        if (isWord) {
          setUploadStatusText(`지라 Word 문서 표·댓글 구조 파싱 중... (${file.name})`);
          parsedPages = await parseWordFile(file);
        } else if (isPdf) {
          setUploadStatusText(`PDF 문서 로딩 중... (${file.name})`);
          const pdfjsLib = await ensurePdfJs();
          const arrayBuf = await file.arrayBuffer();
          loadedPdf = await pdfjsLib.getDocument({ data: arrayBuf }).promise;
          parsedPages = await extractPdfTextFast(loadedPdf, effectiveType);
        } else {
          const txt = await file.text();
          parsedPages = [{ pageNum: 1, text: txt.slice(0, 50000), imageUrl: '' }];
        }

        const fileUrl = await origUploadPromise;

        const docRef = await addDoc(collection(db, 'aiAgentDocs'), {
          projectId: activeProjectId,
          name: file.name,
          docType: effectiveType,
          pageCount: parsedPages.length,
          fileUrl,
          enabled: true,
          authorName: user?.name || 'User',
          createdAt: serverTimestamp()
        });

        const PAGES_PER_CHUNK = 35;
        const chunkMetaList = [];
        let batch = writeBatch(db);
        let opCount = 0;
        let chunkIdx = 0;

        for (let i = 0; i < parsedPages.length; i += PAGES_PER_CHUNK) {
          const slice = parsedPages.slice(i, i + PAGES_PER_CHUNK);
          const chunkDocRef = doc(collection(db, 'aiAgentDocs', docRef.id, 'chunks'));
          batch.set(chunkDocRef, {
            chunkIndex: chunkIdx++,
            pages: slice
          });
          chunkMetaList.push({ chunkRef: chunkDocRef, pages: slice });
          opCount++;
          if (opCount >= 400) {
            await batch.commit();
            batch = writeBatch(db);
            opCount = 0;
          }
        }
        if (opCount > 0) await batch.commit();

        // 피그마 PDF는 대기 없이 즉시 등록 완료 처리 후 시안 이미지만 백그라운드 고속 동기화
        if (isPdf && effectiveType === 'figma' && loadedPdf) {
          syncFigmaImagesInBackground(loadedPdf, docRef.id, chunkMetaList, storageBasePath);
        }
      }
    } catch (err) {
      console.error('문서 학습 실패:', err);
      setErrorMsg(`문서 처리 중 오류가 발생했습니다: ${err.message}`);
    } finally {
      setUploadingDoc(false);
      setUploadStatusText('');
      if (docInputRef.current) docInputRef.current.value = '';
    }
  };

  const toggleDocEnabled = async (d) => {
    if (isViewer) return;
    await updateDoc(doc(db, 'aiAgentDocs', d.id), { enabled: d.enabled === false });
  };

  const handleScreenshotSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const compressed = await compressImageFileToDataUrl(file);
    setScreenshotDataUrl(compressed);
    setErrorMsg('');
    if (screenshotInputRef.current) screenshotInputRef.current.value = '';
  };

  const handleDropScreenshot = async (e) => {
    e.preventDefault();
    const file = Array.from(e.dataTransfer?.files || []).find(f => f.type.startsWith('image/'));
    if (!file) return;
    const compressed = await compressImageFileToDataUrl(file);
    setScreenshotDataUrl(compressed);
    setErrorMsg('');
  };

  // --- 메인 AI 스샷 비교 분석 실행 (병렬 업로드 + 실시간 단계별 진행률 %) ---
  const handleRunComparison = async () => {
    if (!screenshotDataUrl || analyzing || !activeProjectId) return;

    setAnalyzing(true);
    setAnalyzeProgress(6);
    setAnalyzeStageText('검증 스크린샷 무손실 픽셀 데이터 준비 중...');
    setErrorMsg('');

    let progressTimer = null;

    try {
      const uploadShotPromise = (async () => {
        if (isViewer) return '';
        try {
          const resBlob = await (await fetch(screenshotDataUrl)).blob();
          const mime = resBlob.type || 'image/png';
          const ext = mime.includes('webp') ? 'webp' : mime.includes('png') ? 'png' : 'jpg';
          const shotRef = ref(storage, `ai_agent_shots/${activeProjectId}/${Date.now()}.${ext}`);
          await uploadBytes(shotRef, resBlob, { contentType: mime });
          const url = await getDownloadURL(shotRef);
          setAnalyzeProgress((prev) => Math.max(prev, 22));
          return url;
        } catch (storageErr) {
          console.warn('스샷 Storage 저장 생략:', storageErr.message);
          return '';
        }
      })();

      const compactPages = projectPages.filter(
        (p) => p.imageUrl || (p.text && p.text.trim().length > 4)
      );

      setAnalyzeProgress(16);
      setAnalyzeStageText(`학습 문서(${compactPages.length}p)에서 매칭 피그마 시안·정책 탐색 중...`);

      const startedAt = Date.now();
      progressTimer = setInterval(() => {
        const elapsed = (Date.now() - startedAt) / 1000;
        setAnalyzeProgress((prev) => {
          let target = prev;
          if (elapsed < 3.2) {
            target = 16 + Math.round((elapsed / 3.2) * 26);
          } else if (elapsed < 12.5) {
            target = 42 + Math.round(((elapsed - 3.2) / 9.3) * 36);
          } else {
            target = 78 + Math.min(20, Math.round((1 - Math.exp(-(elapsed - 12.5) / 8)) * 21));
          }
          const next = Math.max(prev, Math.min(98, target));

          if (next >= 78) {
            setAnalyzeStageText('검출된 결함 정리 및 Jira 추천 이슈 카드 조립 중...');
          } else if (next >= 42) {
            setAnalyzeStageText('고해상도 피그마 시안과 폰트 비율·요소 간격·수직 정렬 정밀 계측 중...');
          }
          return next;
        });
      }, 200);

      const apiRes = await fetch('/api/ai-agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'compare',
          screenshotDataUrl,
          hint: hintText.trim(),
          pages: compactPages
        })
      });

      const data = await apiRes.json();
      if (!apiRes.ok) {
        throw new Error(data.error || '비교 분석 요청에 실패했습니다.');
      }

      if (progressTimer) clearInterval(progressTimer);
      setAnalyzeProgress(95);
      setAnalyzeStageText('검출된 추천 이슈 저장 및 결과 보드 렌더링 중...');

      const savedShotUrl = await uploadShotPromise;

      const payload = {
        projectId: activeProjectId,
        divisionId: activeDivisionId || '',
        screenTitle: data.screenTitle || hintText.trim() || '검증 화면 분석',
        overview: data.overview || '',
        screenshotUrl: savedShotUrl || '',
        matchedRefs: data.matchedRefs || [],
        issues: data.issues || [],
        authorName: user?.name || 'QA',
        generatedAt: new Date().toISOString(),
        createdAt: serverTimestamp()
      };

      const viewPayload = {
        ...payload,
        screenshotUrl: savedShotUrl || screenshotDataUrl
      };

      if (!isViewer) {
        try {
          const saved = await addDoc(collection(db, 'aiAgentAnalyses'), payload);
          setActiveAnalysis({ id: saved.id, ...viewPayload });
        } catch (dbErr) {
          console.warn('분석 이력 DB 저장 생략:', dbErr.message);
          setActiveAnalysis(viewPayload);
        }
      } else {
        setActiveAnalysis(viewPayload);
      }

      setAnalyzeProgress(100);
      setAnalyzeStageText('대조 분석 완료!');
      await new Promise((r) => setTimeout(r, 220));
    } catch (err) {
      console.error(err);
      setErrorMsg(err.message || '분석 중 오류가 발생했습니다.');
    } finally {
      if (progressTimer) clearInterval(progressTimer);
      setAnalyzing(false);
    }
  };

  // --- 화면 기능 컨텐츠 감지 & 체크리스트 생성 실행 ('simple' | 'detailed') ---
  const handleRunChecklist = async () => {
    if (!screenshotDataUrl || generatingChecklist || !activeProjectId) return;

    const isDetailed = checklistLevel === 'detailed';
    const compactPages = isDetailed
      ? projectPages.filter((p) => p.imageUrl || (p.text && p.text.trim().length > 4))
      : [];

    setGeneratingChecklist(true);
    setChecklistProgress(10);
    setChecklistStageText(
      isDetailed
        ? '화면 내 기능 단위 컴포넌트 스캔 및 매칭 기획 정책 탐색 중...'
        : '화면 내 입력필드·버튼·셀렉터 등 동작 컴포넌트 스캔 중...'
    );
    setErrorMsg('');

    let timer = null;
    try {
      const startedAt = Date.now();
      timer = setInterval(() => {
        const elapsed = (Date.now() - startedAt) / 1000;
        setChecklistProgress((prev) => {
          const speed = isDetailed ? 10 : 5.5;
          const target = 12 + Math.min(85, Math.round((1 - Math.exp(-elapsed / speed)) * 88));
          const next = Math.max(prev, Math.min(97, target));
          if (next >= 70) {
            setChecklistStageText('기능별 테스트 확인 항목 정리 및 체크리스트 구조화 중...');
          } else if (next >= 38) {
            setChecklistStageText(
              isDetailed
                ? '감지된 각 기능 요소에 기획서 입력 조건·활성 규칙·예외 정책 매핑 중...'
                : '감지된 컴포넌트별 핵심 동작 확인 항목 추출 중...'
            );
          }
          return next;
        });
      }, 180);

      const apiRes = await fetch('/api/ai-agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'checklist',
          checklistLevel,
          screenshotDataUrl,
          hint: hintText.trim(),
          pages: compactPages
        })
      });

      const data = await apiRes.json();
      if (!apiRes.ok) {
        throw new Error(data.error || '체크리스트 생성 요청에 실패했습니다.');
      }

      if (timer) clearInterval(timer);
      setChecklistProgress(100);
      setChecklistStageText('체크리스트 작성 완료!');

      setActiveChecklist({
        screenTitle: data.screenTitle || hintText.trim() || '화면 기능 체크리스트',
        overview: data.overview || '',
        checklistLevel: data.checklistLevel || checklistLevel,
        matchedRefs: data.matchedRefs || [],
        items: data.items || [],
        generatedAt: new Date().toISOString()
      });

      await new Promise((r) => setTimeout(r, 180));
    } catch (err) {
      console.error(err);
      setErrorMsg(err.message || '체크리스트 생성 중 오류가 발생했습니다.');
    } finally {
      if (timer) clearInterval(timer);
      setGeneratingChecklist(false);
    }
  };

  const handleExportChecklistExcel = async () => {
    if (!activeChecklist?.items?.length || exportingExcel) return;
    setExportingExcel(true);
    try {
      await downloadChecklistAsXlsx({
        projectName: activeProject?.name || 'QA-BASE',
        screenTitle: activeChecklist.screenTitle,
        checklistLevel: activeChecklist.checklistLevel,
        items: activeChecklist.items
      });
    } catch (err) {
      console.error(err);
      setErrorMsg(`엑셀 파일 생성 실패: ${err.message}`);
    } finally {
      setExportingExcel(false);
    }
  };

  const getComponentTypeStyle = (type = '') => {
    if (type.includes('입력')) return 'bg-blue-50 text-blue-700 border-blue-200';
    if (type.includes('버튼')) return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    if (type.includes('셀렉터') || type.includes('드롭')) return 'bg-purple-50 text-purple-700 border-purple-200';
    if (type.includes('토글') || type.includes('체크') || type.includes('라디오')) return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (type.includes('업로더') || type.includes('파일')) return 'bg-amber-50 text-amber-700 border-amber-200';
    return 'bg-gray-100 text-gray-700 border-gray-200';
  };

  // --- 지라 양식 포맷 빌더 & 복사 ---
  const buildJiraBodyText = (issue) => {
    if (!issue) return '';
    return `[재현경로]\n${issue.reproSteps || '-'}\n\n[예상결과]\n${issue.expectedResult || '-'}`;
  };

  const buildJiraFullText = (issue) => {
    if (!issue) return '';
    return `이슈 서머리 : ${issue.summary || '-'}\n\n이슈 내용 :\n${buildJiraBodyText(issue)}`;
  };

  const copyToClipboard = (text, key) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 1800);
    });
  };

  // --- 우하단 플로팅 QA Agent 정책 질의 전송 ---
  const handleSendChat = async (e) => {
    e.preventDefault();
    if (!chatInput.trim() || chatLoading) return;

    const q = chatInput.trim();
    const userMsg = { role: 'user', content: q };
    setChatMessages(prev => [...prev, userMsg]);
    setChatInput('');
    setChatLoading(true);

    try {
      const res = await fetch('/api/ai-agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'chat',
          question: q,
          history: chatMessages,
          pages: projectPages
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '답변 생성 실패');

      const enrichedRefs = (data.references || []).map(r => {
        const found =
          projectPages.find(
            p => p.pageNum === Number(r.pageNum) && (p.docName === r.docName || p.docName.includes(r.docName))
          ) || projectPages.find(p => p.pageNum === Number(r.pageNum) && p.imageUrl);
        return {
          docName: found?.docName || r.docName,
          pageNum: r.pageNum,
          imageUrl: found?.imageUrl || ''
        };
      });

      setChatMessages(prev => [
        ...prev,
        { role: 'assistant', content: data.answer, references: enrichedRefs }
      ]);
    } catch (err) {
      setChatMessages(prev => [
        ...prev,
        { role: 'assistant', content: `오류: ${err.message}`, isError: true }
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const getDocBadge = (type) => {
    if (type === 'figma') return { label: 'FIGMA', cls: 'bg-purple-50 text-purple-700 border-purple-200' };
    if (type === 'jira') return { label: 'JIRA', cls: 'bg-blue-50 text-blue-700 border-blue-200' };
    return { label: 'POLICY', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
  };

  const getSeverityStyle = (sev = '') => {
    if (sev === 'Major') return 'bg-red-50 text-red-700 border-red-200';
    if (sev === 'Trivial') return 'bg-gray-100 text-gray-600 border-gray-200';
    return 'bg-amber-50 text-amber-700 border-amber-200';
  };

  const activeDivision = divisions.find(d => d.id === activeDivisionId);
  const activeProject = projects.find(p => p.id === activeProjectId);
  const currentDivisionProjects = activeDivisionId ? getDivisionProjects(activeDivisionId) : [];
  const searchKeyword = projectSearch.trim().toLowerCase();

  return (
    <div className="w-screen h-[100dvh] bg-[#f8f9fa] flex flex-col overflow-hidden animate-simple-fade">

      {/* 1. 공통 상단 헤더 */}
      <header className="h-14 md:h-20 px-4 md:px-8 flex justify-between items-center bg-[url('/header-bg.jpg')] bg-cover bg-[length:100%_100%] shrink-0 relative z-50 shadow-[0_12px_25px_-5px_rgba(0,0,0,0.4)] md:shadow-[0_15px_30px_-5px_rgba(0,0,0,0.5)]">
        <div className="flex items-center space-x-3"></div>
        <div className="hidden md:flex items-center space-x-4">
          <div className="flex items-center space-x-2 bg-white px-3 py-1.5 rounded-full border border-gray-200 shadow-sm cursor-default">
            <div className="w-6 h-6 rounded-full bg-gray-800 flex items-center justify-center text-white text-[10px] font-medium overflow-hidden">
              {user?.profileImage ? <img src={user.profileImage} alt="profile" className="w-full h-full object-cover" /> : user?.name?.charAt(0) || 'U'}
            </div>
            <span className="text-xs font-medium text-gray-700">{user?.name || 'User'}</span>
          </div>
          <div className="h-4 w-px bg-gray-200"></div>
          <button onClick={onLogout} className="p-2 bg-white rounded-full text-gray-400 hover:text-red-500 shadow-sm border border-gray-100 transition-colors" title="로그아웃"><LogOut className="w-4 h-4" /></button>
          <button onClick={onQuit} className="p-2 bg-white rounded-full text-gray-400 hover:text-red-500 shadow-sm border border-gray-100 transition-colors" title="종료"><Power className="w-4 h-4" /></button>
        </div>
      </header>

      {/* 모바일 전용 헤더 하단 컨트롤 바 */}
      <div className="md:hidden flex items-center justify-between px-4 pt-3.5 pb-2 bg-[#f0f2f5]/90 backdrop-blur-md border-b border-gray-200/70 shrink-0 relative z-40">
        <button
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className="flex items-center space-x-1.5 px-2.5 py-1.5 rounded-xl bg-white text-gray-700 shadow-sm border border-gray-200/80 active:scale-95 transition-all"
        >
          <PanelLeft className="w-4 h-4 text-gray-600" />
          <span className="text-xs font-semibold">사업부·프로젝트</span>
        </button>
        <div className="flex items-center space-x-2">
          <div className="flex items-center space-x-1.5 bg-white px-2.5 py-1 rounded-full border border-gray-200 shadow-sm">
            <div className="w-5 h-5 rounded-full bg-gray-800 flex items-center justify-center text-white text-[9px] font-medium overflow-hidden">
              {user?.profileImage ? <img src={user.profileImage} alt="profile" className="w-full h-full object-cover" /> : user?.name?.charAt(0) || 'U'}
            </div>
            <span className="text-[11px] font-semibold text-gray-700">{user?.name || 'User'}</span>
          </div>
          <button onClick={onLogout} className="p-1.5 bg-white border border-gray-200 rounded-lg text-gray-500 shadow-sm"><LogOut className="w-3.5 h-3.5" /></button>
          <button onClick={onQuit} className="p-1.5 bg-white border border-gray-200 rounded-lg text-gray-500 hover:text-red-500 shadow-sm"><Power className="w-3.5 h-3.5" /></button>
        </div>
      </div>

      {/* 2. 계층 경로(Breadcrumb) 서브 네비게이션 바 */}
      <div className="min-h-[48px] md:h-13 px-4 md:px-8 py-2 md:py-0 flex justify-between items-center gap-2 bg-white/65 backdrop-blur-md shrink-0 z-30 border-b border-gray-200/50">
        <div className="flex items-center space-x-1.5 md:space-x-2 text-xs md:text-sm font-semibold text-gray-500 min-w-0 overflow-hidden">
          <button onClick={() => onNavigate('board')} className="hidden sm:inline hover:text-blue-600 transition-colors shrink-0">
            Functional Board
          </button>
          <ChevronRight className="hidden sm:inline w-4 h-4 shrink-0 text-gray-400" />
          <span className="text-gray-500 shrink-0">AI Agent</span>
          {activeDivision && (
            <>
              <ChevronRight className="w-3.5 h-3.5 md:w-4 md:h-4 shrink-0 text-gray-400" />
              <button
                onClick={() => setActiveProjectId('')}
                className={`truncate transition-colors ${activeProject ? 'hover:text-blue-600 text-gray-600' : 'text-gray-900 font-bold'}`}
              >
                {activeDivision.name}
              </button>
            </>
          )}
          {activeProject && (
            <>
              <ChevronRight className="w-3.5 h-3.5 md:w-4 md:h-4 shrink-0 text-gray-400" />
              <span className="text-gray-900 font-bold truncate">{activeProject.name}</span>
            </>
          )}
        </div>

        {/* 프로젝트 진입 상태일 때 최근 비교 이력 토글 버튼 */}
        {activeProject && analyses.length > 0 && (
          <button
            type="button"
            onClick={() => setShowHistoryDrawer(!showHistoryDrawer)}
            className={`px-3 py-1.5 rounded-full text-xs font-bold border flex items-center space-x-1.5 transition-all shrink-0 ${
              showHistoryDrawer
                ? 'bg-gray-900 text-white border-gray-900 shadow-sm'
                : 'bg-white/90 text-gray-700 border-gray-200 hover:bg-white shadow-sm'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>비교 이력 ({analyses.length})</span>
          </button>
        )}
      </div>

      <div
        className="flex flex-1 overflow-hidden relative bg-[#f0f2f5] bg-cover bg-center bg-no-repeat"
        style={{ backgroundImage: "url('/project-bg.webp')" }}
      >
        {/* 모바일 사이드바 오버레이 */}
        {sidebarOpen && (
          <div
            onClick={() => setSidebarOpen(false)}
            className="md:hidden fixed inset-0 bg-black/30 backdrop-blur-[1px] z-30 animate-fast-fade"
          />
        )}

        {/* =================================================================== */}
        {/* 좌측 사이드바: 사업부 (1뎁스) ➔ 하위 프로젝트 (2뎁스) 계층 트리 전담 */}
        {/* =================================================================== */}
        <aside className={`fixed md:relative top-[104px] md:top-0 bottom-0 left-0 bg-white/95 md:bg-white/60 backdrop-blur-xl rounded-r-2xl shadow-2xl md:shadow-[-5px_0_30px_rgba(0,0,0,0.02)] transition-all duration-300 ease-in-out flex flex-col justify-between z-40 md:z-10 overflow-hidden whitespace-nowrap ${sidebarOpen ? 'w-64' : 'w-0'}`}>
          <div className="px-4 pb-4 pt-5 md:pt-6 flex-1 flex flex-col overflow-hidden w-64">
            {/* 모바일용 메인 보드 이동 버튼 */}
            <div className="md:hidden mb-3 pb-2 border-b border-gray-100">
              <button
                onClick={() => onNavigate('board')}
                className="w-full flex items-center space-x-2.5 px-3 py-2 rounded-xl text-gray-500 hover:bg-gray-50 text-xs font-semibold"
              >
                <LayoutDashboard className="w-3.5 h-3.5" />
                <span>Functional Board로 이동</span>
              </button>
            </div>

            {/* 전체 사업부 내 프로젝트 빠른 검색 */}
            <div className="relative mb-4">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={projectSearch}
                onChange={(e) => setProjectSearch(e.target.value)}
                placeholder="하위 프로젝트 빠른 검색..."
                className="w-full pl-8 pr-7 py-2 rounded-xl bg-white/80 border border-gray-200/80 text-xs font-medium text-gray-800 outline-none focus:bg-white focus:border-blue-400 shadow-inner placeholder:text-gray-400"
              />
              {projectSearch && (
                <button
                  type="button"
                  onClick={() => setProjectSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* 사업부 섹션 헤더 + 새 사업부 추가 버튼 */}
            <div className="flex items-center justify-between mb-2.5 px-1">
              <span className="text-[11px] font-extrabold text-gray-400 tracking-wider uppercase">
                DIVISIONS ({divisions.length})
              </span>
              {!isViewer && (
                <button
                  type="button"
                  onClick={() => openModal('add_div')}
                  className="flex items-center space-x-1 text-[11px] font-bold text-gray-500 hover:text-gray-900 bg-white/70 hover:bg-white px-2 py-1 rounded-lg border border-gray-200/70 shadow-sm transition-all"
                  title="새 사업부 추가"
                >
                  <Plus className="w-3 h-3" />
                  <span>사업부 추가</span>
                </button>
              )}
            </div>

            {/* 사업부 ➔ 하위 프로젝트 아코디언 트리 */}
            <div className="flex-1 overflow-y-auto no-scrollbar space-y-1.5 pr-0.5 pb-4">
              {divisions.map(div => {
                const allDivProjects = getDivisionProjects(div.id);
                const visibleProjects = searchKeyword
                  ? allDivProjects.filter(p => p.name.toLowerCase().includes(searchKeyword))
                  : allDivProjects;

                // 검색어 입력 시 매칭 프로젝트가 없고 사업부 이름도 매칭되지 않으면 숨김
                if (searchKeyword && visibleProjects.length === 0 && !div.name.toLowerCase().includes(searchKeyword)) {
                  return null;
                }

                const isDivSelected = activeDivisionId === div.id && !activeProjectId;
                const isExpanded = searchKeyword ? true : expandedDivisionIds.includes(div.id);

                return (
                  <div key={div.id} className="select-none">
                    {/* 1뎁스: 사업부 행 */}
                    <div
                      className={`relative w-full flex items-center justify-between px-3 py-2.5 rounded-xl transition-colors duration-150 group ${
                        isDivSelected
                          ? 'bg-white text-gray-900 font-bold shadow-sm border border-gray-200/70'
                          : activeDivisionId === div.id
                          ? 'bg-white/60 text-gray-900 font-bold'
                          : 'text-gray-700 hover:bg-white/50 font-semibold'
                      }`}
                    >
                      <div
                        onClick={() => handleSelectDivision(div.id)}
                        className="flex items-center space-x-2.5 overflow-hidden flex-1 cursor-pointer pr-1"
                      >
                        <Layers className={`w-4 h-4 shrink-0 ${activeDivisionId === div.id ? 'text-blue-600' : 'text-gray-400'}`} />
                        <span className="text-xs md:text-[13px] truncate" title={div.name}>{div.name}</span>
                        <span className="text-[10px] font-bold text-gray-400 bg-gray-100/90 px-1.5 py-0.2 rounded-full shrink-0">
                          {allDivProjects.length}
                        </span>
                      </div>

                      {/* 우측 액션 버튼 (하위 프로젝트 추가 / 사업부 수정 / 사업부 삭제 / 폴딩 화살표) */}
                      <div className="flex items-center shrink-0">
                        {!isViewer && (
                          <div className="md:absolute md:right-8 flex items-center space-x-0.5 bg-white px-1 py-0.5 rounded-lg md:shadow-sm md:border border-gray-100 md:opacity-0 md:group-hover:opacity-100 md:pointer-events-none md:group-hover:pointer-events-auto transition-opacity duration-150 z-10 mr-0.5 md:mr-0">                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openModal('add_proj', { divisionId: div.id });
                              }}
                              className="p-1 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
                              title="이 사업부에 새 프로젝트 추가"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openModal('edit_div', { targetId: div.id, initialText: div.name });
                              }}
                              className="p-1 text-gray-400 hover:text-gray-800 hover:bg-gray-100 rounded-md transition-colors"
                              title="사업부 이름 수정"
                            >
                              <Edit3 className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeleteConfirm({ type: 'div', id: div.id, name: div.name });
                              }}
                              className="p-1 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-md transition-colors"
                              title="사업부 삭제"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={(e) => toggleExpandDivision(e, div.id)}
                          className="p-1 text-gray-400 hover:text-gray-800 hover:bg-gray-200/50 rounded-md transition-all"
                        >
                          <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} />
                        </button>
                      </div>
                    </div>

                    {/* 2뎁스: 펼쳐진 하위 프로젝트 리스트 */}
                    <div className={`grid transform-gpu transition-[grid-template-rows,opacity,margin] duration-200 ease-out ${isExpanded ? 'grid-rows-[1fr] opacity-100 mt-1' : 'grid-rows-[0fr] opacity-0 mt-0'}`}>
                      <div className="overflow-hidden min-h-0 ml-4 pl-3 border-l border-gray-300/60 space-y-1 after:content-[''] after:block after:h-1">
                        {visibleProjects.length === 0 ? (
                          <div className="px-2.5 py-1.5 flex items-center justify-between">
                            <span className="text-[11px] text-gray-400">등록된 프로젝트 없음</span>
                            {!isViewer && (
                              <button
                                type="button"
                                onClick={() => openModal('add_proj', { divisionId: div.id })}
                                className="text-[11px] font-bold text-blue-600 hover:underline flex items-center"
                              >
                                <Plus className="w-3 h-3 mr-0.5" /> 추가
                              </button>
                            )}
                          </div>
                        ) : (
                          visibleProjects.map(proj => {
                            const isProjActive = activeProjectId === proj.id;
                            return (
                              <div
                                key={proj.id}
                                onClick={() => handleSelectProject(proj)}
                                className={`group/proj w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs cursor-pointer transition-all ${
                                  isProjActive
                                    ? 'bg-gray-900 text-white font-bold shadow-sm'
                                    : 'text-gray-600 hover:text-gray-900 hover:bg-white/75 font-medium'
                                }`}
                              >
                                <div className="flex items-center space-x-2 min-w-0 pr-1">
                                  <Folder className={`w-3.5 h-3.5 shrink-0 ${isProjActive ? 'text-blue-300' : 'text-gray-400'}`} />
                                  <span className="truncate" title={proj.name}>{proj.name}</span>
                                </div>

                                {!isViewer && (
                                  <div className="flex items-center space-x-0.5 opacity-0 group-hover/proj:opacity-100 transition-opacity shrink-0">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openModal('edit_proj', { targetId: proj.id, initialText: proj.name });
                                      }}
                                      className={`p-0.5 rounded ${isProjActive ? 'text-gray-300 hover:text-white' : 'text-gray-400 hover:text-gray-800'}`}
                                      title="프로젝트 이름 수정"
                                    >
                                      <Edit3 className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setDeleteConfirm({ type: 'proj', id: proj.id, name: proj.name });
                                      }}
                                      className={`p-0.5 rounded ${isProjActive ? 'text-gray-300 hover:text-red-300' : 'text-gray-400 hover:text-red-500'}`}
                                      title="프로젝트 삭제"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {isSuperAdmin && (
            <div className="px-4 pb-2.5 shrink-0 w-64">
              <button
                type="button"
                onClick={() => setShowDisplayConfigModal(true)}
                className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-gray-900 hover:bg-black text-white text-xs font-bold shadow-sm transition-all group"
                title="전체 사용자 추천 이슈 표기 방식 설정"
              >
                <div className="flex items-center space-x-2">
                  <Settings className="w-3.5 h-3.5 text-blue-300 group-hover:rotate-45 transition-transform duration-300" />
                  <span>이슈 표기 설정</span>
                </div>
                <span
                  className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${
                    issueDisplayMode === 'compact'
                      ? 'bg-amber-500/20 text-amber-300 border-amber-400/30'
                      : 'bg-blue-500/20 text-blue-200 border-blue-400/30'
                  }`}
                >
                  {issueDisplayMode === 'compact' ? '심플 한줄' : '완전 표기'}
                </span>
              </button>
            </div>
          )}

          <SidebarFavorites db={db} user={user} onNavigate={onNavigate} sidebarOpen={sidebarOpen} currentModule="aiAgent" />
        </aside>

        {/* 미니멀 사이드바 폴딩 핸들 (PC 전용) */}
        <button
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className={`hidden md:flex absolute top-1/2 -translate-y-1/2 z-30 items-center justify-center transition-all duration-300 ease-in-out group outline-none w-3 h-14 rounded-r-lg backdrop-blur-md shadow-[3px_0_10px_-3px_rgba(0,0,0,0.05)] bg-white/30 hover:bg-white/50 ${sidebarOpen ? 'left-[256px]' : 'left-0'}`}
        >
          <div className="w-[1.5px] h-5 bg-gray-400/40 rounded-full group-hover:bg-gray-500/60"></div>
        </button>

        {/* =================================================================== */}
        {/* 우측 메인 영역: [VIEW A: 사업부 프로젝트 허브] / [VIEW B: 검증 스테이지] */}
        {/* =================================================================== */}
        <main className={`flex-1 overflow-y-auto no-scrollbar p-4 md:p-8 pb-28 transition-all duration-300 ${!sidebarOpen ? 'md:ml-12' : ''}`}>
          <div className="max-w-5xl mx-auto w-full">

            {/* --------------------------------------------------------------- */}
            {/* VIEW A: 사업부만 선택된 상태 (하위 프로젝트 선택/생성 카드 보드)   */}
            {/* --------------------------------------------------------------- */}
            {!activeProject && (
              <div className="animate-simple-fade">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
                  <div>
                    <div className="flex items-center space-x-2 mb-1">
                      <span className="text-[10px] font-extrabold bg-blue-600 text-white px-2.5 py-0.5 rounded-full tracking-wider uppercase">
                        DIVISION
                      </span>
                      <span className="text-xs font-bold text-gray-500">
                        총 {currentDivisionProjects.length}개 프로젝트
                      </span>
                    </div>
                    <h1 className="text-2xl md:text-3xl font-extrabold text-gray-900">
                      {activeDivision ? activeDivision.name : '사업부를 선택하세요'}
                    </h1>
                    <p className="text-xs md:text-sm text-gray-500 font-medium mt-1">
                      검증을 진행할 하위 프로젝트를 선택하거나 새 프로젝트를 추가해 피그마·정책서를 연결하세요.
                    </p>
                  </div>

                  {!isViewer && activeDivision && (
                    <button
                      type="button"
                      onClick={() => openModal('add_proj', { divisionId: activeDivision.id })}
                      className="self-start sm:self-auto px-4 py-2.5 rounded-xl bg-gray-900 hover:bg-black text-white text-xs md:text-sm font-bold shadow-md flex items-center space-x-1.5 transition-all hover-breath shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                      <span>새 프로젝트 추가</span>
                    </button>
                  )}
                </div>

                {currentDivisionProjects.length === 0 ? (
                  <div className="bg-white/70 backdrop-blur-xl rounded-3xl border border-dashed border-gray-300 p-14 text-center">
                    <div className="w-16 h-16 rounded-2xl bg-white shadow-sm border border-gray-100 flex items-center justify-center mx-auto mb-4">
                      <Folder className="w-7 h-7 text-gray-400" />
                    </div>
                    <h3 className="text-base font-bold text-gray-800 mb-1">
                      {activeDivision ? `'${activeDivision.name}' 사업부에 등록된 프로젝트가 없습니다` : '좌측에서 사업부를 선택해주세요'}
                    </h3>
                    <p className="text-xs text-gray-500 mb-5">
                      예: 동네상점 Phase.2, 방문차량 예약 개편 등 검증 단위 프로젝트를 추가해보세요.
                    </p>
                    {!isViewer && activeDivision && (
                      <button
                        type="button"
                        onClick={() => openModal('add_proj', { divisionId: activeDivision.id })}
                        className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm inline-flex items-center space-x-1.5 transition-colors"
                      >
                        <Plus className="w-4 h-4" />
                        <span>첫 프로젝트 생성하기</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-5">
                    {currentDivisionProjects.map(proj => (
                      <div
                        key={proj.id}
                        onClick={() => handleSelectProject(proj)}
                        className="relative overflow-hidden bg-white/80 backdrop-blur-sm rounded-3xl p-6 cursor-pointer shadow-md hover-breath group"
                      >
                        <div className="absolute inset-0 bg-[url('/Functioncard.jpg')] bg-cover bg-center opacity-[0.2] mix-blend-multiply transition-opacity duration-500 group-hover:opacity-[0.3] pointer-events-none" />
                        <div className="relative z-10 flex flex-col justify-between h-full">
                          <div>
                            <div className="flex items-center justify-between mb-4">
                              <div className="w-11 h-11 rounded-2xl bg-white shadow-sm flex items-center justify-center group-hover:bg-gray-800 transition-colors duration-500">                                <Folder className="w-5 h-5 text-gray-700 group-hover:text-white transition-colors duration-300" />
                              </div>
                              {!isViewer && (
                                <div className="flex items-center space-x-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openModal('edit_proj', { targetId: proj.id, initialText: proj.name });
                                    }}
                                    className="p-1.5 rounded-lg bg-white/90 text-gray-500 hover:text-gray-900 shadow-sm"
                                    title="이름 수정"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setDeleteConfirm({ type: 'proj', id: proj.id, name: proj.name });
                                    }}
                                    className="p-1.5 rounded-lg bg-white/90 text-gray-500 hover:text-red-500 shadow-sm"
                                    title="삭제"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                            <h3 className="text-base md:text-lg font-extrabold text-gray-900 group-hover:text-blue-600 transition-colors truncate mb-1">
                              {proj.name}
                            </h3>
                            <p className="text-[11px] text-gray-500 font-medium">
                              생성자: {proj.authorName || 'QA'}
                            </p>
                          </div>

                          <div className="mt-5 pt-3 border-t border-gray-200/60 flex items-center justify-between text-xs font-bold text-gray-600 group-hover:text-gray-900">
                            <span>검증 워크스페이스 진입</span>
                            <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* --------------------------------------------------------------- */}
            {/* VIEW B: 프로젝트 진입 상태 (문서 첨부 + 스샷 대조 워크스페이스)    */}
            {/* --------------------------------------------------------------- */}
            {activeProject && (
              <div className="animate-simple-fade">
                {/* 상단 타이틀 & 실시간 탭 캡처 컨트롤 */}
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5">
                  <div>
                    <div className="flex items-center flex-wrap gap-2 mb-1">
                      <span className="text-[10px] bg-blue-600 text-white px-2.5 py-0.5 rounded-full font-extrabold tracking-wider">
                        {activeDivision?.name || '사업부'}
                      </span>
                      <h1 className="text-xl md:text-2xl font-extrabold text-gray-900">{activeProject.name}</h1>
                    </div>
                    <p className="text-xs md:text-sm text-gray-500 font-medium">
                      기준 문서를 첨부한 뒤, 검증 화면을 <strong className="text-gray-800">Ctrl + V</strong>로 붙여넣어 피그마·정책 위배 사항을 추출하세요.
                    </p>
                  </div>
                </div>

                {/* 최근 비교 이력 접이식 드로어 바 */}
                {showHistoryDrawer && analyses.length > 0 && (
                  <div className="mb-5 bg-white/85 backdrop-blur-xl rounded-2xl border border-gray-200/80 p-4 shadow-sm animate-fast-fade">
                    <div className="flex items-center justify-between mb-2.5">
                      <span className="text-xs font-extrabold text-gray-700">최근 스샷 비교 분석 이력</span>
                      <button type="button" onClick={() => setShowHistoryDrawer(false)} className="text-gray-400 hover:text-gray-700">
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {analyses.slice(0, 15).map(a => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => { setAgentRoute('compare'); setActiveAnalysis(a); }}                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center space-x-1.5 ${
                            activeAnalysis?.id === a.id
                              ? 'bg-gray-900 text-white border-gray-900 shadow-sm'
                              : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-white'
                          }`}
                        >
                          <span className="truncate max-w-[180px]">{a.screenTitle}</span>
                          <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${activeAnalysis?.id === a.id ? 'bg-blue-500 text-white' : 'bg-white text-gray-500 border border-gray-200'}`}>
                            {a.issues?.length || 0}건
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {errorMsg && (
                  <div className="mb-5 bg-red-50/90 border border-red-200 text-red-700 px-4 py-3.5 rounded-2xl text-xs md:text-sm font-semibold flex items-center justify-between shadow-sm animate-fast-fade">
                    <div className="flex items-center">
                      <AlertTriangle className="w-4 h-4 mr-2.5 shrink-0 text-red-500" />
                      <span>{errorMsg}</span>
                    </div>
                    <button onClick={() => setErrorMsg('')} className="text-red-400 hover:text-red-600 ml-3"><X className="w-4 h-4" /></button>
                  </div>
                )}

                {/* STEP 1. 기준 기획·디자인 문서 보관함 (접기/펼치기 가능한 메인 스테이지 카드) */}
                <div className="bg-white/80 backdrop-blur-2xl rounded-3xl shadow-[0_10px_35px_rgba(0,0,0,0.04)] border border-white/80 mb-5 overflow-hidden">
                  <div
                    onClick={() => setDocPanelOpen(!docPanelOpen)}
                    className="px-5 py-3.5 flex items-center justify-between cursor-pointer hover:bg-white/60 transition-colors"
                  >
                    <div className="flex items-center space-x-2.5 min-w-0">
                      <span className="text-[10px] font-extrabold bg-gray-900 text-white px-2 py-0.5 rounded-md shrink-0">STEP 1</span>
                      <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                      <span className="text-xs md:text-sm font-extrabold text-gray-800 truncate">
                        기준 기획·시안 문서 ({docs.filter(d => d.enabled !== false).length}/{docs.length}개 활성 · 총 {projectPages.length}p 학습됨)
                      </span>
                      {loadingPages && <RefreshCw className="w-3.5 h-3.5 text-blue-500 animate-spin shrink-0" />}
                    </div>
                    <ChevronDown className={`w-4 h-4 text-gray-500 transition-transform duration-200 shrink-0 ${docPanelOpen ? 'rotate-180' : ''}`} />
                  </div>

                  {docPanelOpen && (
                    <div className="px-5 pb-5 pt-2 border-t border-gray-100/90">
                      {!isViewer && (
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 mb-3.5">
                          <div className="flex items-center space-x-1.5 bg-gray-100/80 p-1 rounded-xl">
                            {[
                              { id: 'figma', label: '피그마 PDF (시안+기획)' },
                              { id: 'confluence', label: '컨플루언스 정책서 PDF' },
                              { id: 'jira', label: '지라 Word (.doc/.docx)' }
                            ].map(t => (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() => setUploadDocType(t.id)}
                                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
                                  uploadDocType === t.id ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800'
                                }`}
                              >
                                {t.label}
                              </button>
                            ))}
                          </div>

                          <input
                            ref={docInputRef}
                            type="file"
                            multiple
                            accept=".pdf,.doc,.docx"
                            onChange={handleDocFileChange}
                            className="hidden"
                          />
                          <button
                            type="button"
                            disabled={uploadingDoc}
                            onClick={() => docInputRef.current?.click()}
                            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-xs font-bold flex items-center justify-center space-x-1.5 shadow-sm transition-all shrink-0"
                          >
                            <Upload className={`w-3.5 h-3.5 ${uploadingDoc ? 'animate-bounce' : ''}`} />
                            <span>{uploadingDoc ? '문서 인덱싱 중...' : '기준 문서 첨부'}</span>
                          </button>
                        </div>
                      )}

                      {uploadingDoc && uploadStatusText && (
                        <div className="mb-3 px-3.5 py-2 rounded-xl bg-blue-50 border border-blue-100 text-xs font-bold text-blue-700 animate-pulse">
                          {uploadStatusText}
                        </div>
                      )}

                      {docs.length === 0 ? (
                        <div className="py-4 text-center text-xs text-gray-400 font-medium bg-gray-50/70 rounded-2xl border border-dashed border-gray-200">
                          아직 첨부된 기준 문서가 없습니다. 피그마 PDF, 컨플루언스 PDF, 지라 Word 문서를 업로드해 두세요.
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {docs.map(d => {
                            const badge = getDocBadge(d.docType);
                            const isOn = d.enabled !== false;
                            return (
                              <div
                                key={d.id}
                                onClick={() => toggleDocEnabled(d)}
                                className={`group inline-flex items-center space-x-2 px-3 py-2 rounded-xl border text-xs cursor-pointer transition-all ${
                                  isOn ? 'bg-white border-gray-200 shadow-sm' : 'bg-gray-100/60 border-transparent opacity-55'
                                }`}
                              >
                                <div className={`w-4 h-4 rounded flex items-center justify-center border ${isOn ? 'bg-gray-900 border-gray-900 text-white' : 'bg-white border-gray-300'}`}>
                                  {isOn && <Check className="w-2.5 h-2.5" />}
                                </div>
                                <span className={`text-[10px] font-extrabold px-1.5 py-0.2 rounded border ${badge.cls}`}>{badge.label}</span>
                                <span className="font-bold text-gray-800 max-w-[200px] truncate" title={d.name}>{d.name}</span>
                                <span className="text-[10px] text-gray-400 font-semibold">{d.pageCount}p</span>
                                {bgSyncMap[d.id] !== undefined ? (
                                  <span className="text-[10px] font-extrabold text-purple-600 bg-purple-50 px-1.5 py-0.2 rounded border border-purple-200 animate-pulse">
                                    시안·수치 {bgSyncMap[d.id]}%
                                  </span>
                                ) : d.uiSpecsIndexed ? (
                                  <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200" title="폰트·볼드·박스 크기·곡률 사전 수치화 완료">
                                    ⚡수치화
                                  </span>
                                ) : null}
                                {!isViewer && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setDeleteConfirm({ type: 'doc', id: d.id, name: d.name });
                                    }}
                                    className="text-gray-300 hover:text-red-500 transition-colors ml-1"
                                    title="문서 삭제"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>

{/* ========================================================= */}
                {/* 시네마틱 에이전트 기능 루트 선택 카드 (이슈 검출 vs 체크리스트) */}
                {/* ========================================================= */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                  {/* 루트 카드 1: UI·정책 이슈 검출 */}
                  <button
                    type="button"
                    onClick={() => {
                      setAgentRoute('compare');
                      setErrorMsg('');
                    }}
                    className={`group relative overflow-hidden rounded-3xl p-5 md:p-6 text-left transition-all duration-300 border ${
                      agentRoute === 'compare'
                        ? 'bg-gradient-to-br from-gray-950 via-slate-900 to-blue-950 text-white border-blue-400/60 shadow-[0_22px_50px_-12px_rgba(37,99,235,0.45)] -translate-y-0.5'
                        : 'bg-gradient-to-br from-gray-950/90 via-gray-900/90 to-slate-900/90 text-white border-white/10 hover:border-blue-400/40 shadow-[0_14px_34px_-10px_rgba(0,0,0,0.35)] hover:-translate-y-0.5 opacity-90 hover:opacity-100'
                    }`}
                  >
                    <div className="absolute -top-20 -right-16 w-48 h-48 rounded-full bg-blue-500/25 blur-3xl pointer-events-none transition-opacity duration-500 group-hover:opacity-100" />
                    <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-blue-400/60 to-transparent pointer-events-none" />

                    <div className="relative z-10 flex flex-col justify-between h-full">
                      <div>
                        <div className="flex items-center justify-between mb-4">
                          <div className={`w-11 h-11 rounded-2xl flex items-center justify-center border transition-all ${
                            agentRoute === 'compare'
                              ? 'bg-blue-500/25 border-blue-400/50 shadow-[0_0_20px_rgba(59,130,246,0.35)]'
                              : 'bg-white/10 border-white/15 group-hover:bg-blue-500/20 group-hover:border-blue-400/40'
                          }`}>
                            <Sparkles className="w-5 h-5 text-blue-300" />
                          </div>
                          <span className={`text-[10px] font-extrabold px-2.5 py-1 rounded-full border tracking-wider uppercase ${
                            agentRoute === 'compare'
                              ? 'bg-blue-500 text-white border-blue-400 shadow-sm'
                              : 'bg-white/10 text-gray-300 border-white/10'
                          }`}>
                            {agentRoute === 'compare' ? 'SELECTED ROUTE' : 'ROUTE 01'}
                          </span>
                        </div>

                        <h3 className="text-base md:text-lg font-extrabold tracking-tight text-white mb-1.5 flex items-center space-x-2">
                          <span>UI·정책 이슈 검출</span>
                        </h3>
                        <p className="text-xs text-gray-300/85 leading-relaxed font-medium">
                          피그마 원본 시안 및 기획 정책서와 개발 화면을 1:1 정밀 대조하여 폰트·여백·정렬·정책 위배 이슈를 추출합니다.
                        </p>
                      </div>

                      <div className="mt-5 pt-3 border-t border-white/10 flex items-center justify-between text-[11px] font-bold text-blue-300">
                        <span>{issueDisplayMode === 'compact' ? '현재 표기: 심플 한줄 가이드 모드' : '현재 표기: 완전한 Jira 이슈 모드'}</span>
                        <ChevronRight className={`w-4 h-4 transition-transform ${agentRoute === 'compare' ? 'translate-x-0.5' : 'group-hover:translate-x-1'}`} />
                      </div>
                    </div>
                  </button>

                  {/* 루트 카드 2: 기능 체크리스트 작성 */}
                  <button
                    type="button"
                    onClick={() => {
                      setAgentRoute('checklist');
                      setErrorMsg('');
                    }}
                    className={`group relative overflow-hidden rounded-3xl p-5 md:p-6 text-left transition-all duration-300 border ${
                      agentRoute === 'checklist'
                        ? 'bg-gradient-to-br from-gray-950 via-slate-900 to-emerald-950 text-white border-emerald-400/60 shadow-[0_22px_50px_-12px_rgba(16,185,129,0.4)] -translate-y-0.5'
                        : 'bg-gradient-to-br from-gray-950/90 via-gray-900/90 to-slate-900/90 text-white border-white/10 hover:border-emerald-400/40 shadow-[0_14px_34px_-10px_rgba(0,0,0,0.35)] hover:-translate-y-0.5 opacity-90 hover:opacity-100'
                    }`}
                  >
                    <div className="absolute -top-20 -right-16 w-48 h-48 rounded-full bg-emerald-500/25 blur-3xl pointer-events-none transition-opacity duration-500 group-hover:opacity-100" />
                    <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-emerald-400/60 to-transparent pointer-events-none" />

                    <div className="relative z-10 flex flex-col justify-between h-full">
                      <div>
                        <div className="flex items-center justify-between mb-4">
                          <div className={`w-11 h-11 rounded-2xl flex items-center justify-center border transition-all ${
                            agentRoute === 'checklist'
                              ? 'bg-emerald-500/25 border-emerald-400/50 shadow-[0_0_20px_rgba(16,185,129,0.35)]'
                              : 'bg-white/10 border-white/15 group-hover:bg-emerald-500/20 group-hover:border-emerald-400/40'
                          }`}>
                            <ClipboardList className="w-5 h-5 text-emerald-300" />
                          </div>
                          <span className={`text-[10px] font-extrabold px-2.5 py-1 rounded-full border tracking-wider uppercase ${
                            agentRoute === 'checklist'
                              ? 'bg-emerald-500 text-white border-emerald-400 shadow-sm'
                              : 'bg-white/10 text-gray-300 border-white/10'
                          }`}>
                            {agentRoute === 'checklist' ? 'SELECTED ROUTE' : 'ROUTE 02'}
                          </span>
                        </div>

                        <h3 className="text-base md:text-lg font-extrabold tracking-tight text-white mb-1.5">
                          기능 체크리스트 작성
                        </h3>
                        <p className="text-xs text-gray-300/85 leading-relaxed font-medium">
                          화면 속 입력필드·버튼·셀렉터 등 동작 단위를 감지해 간단/심화 체크리스트로 뽑고 판정용 엑셀(.xlsx)로 추출합니다.
                        </p>
                      </div>

                      <div className="mt-5 pt-3 border-t border-white/10 flex items-center justify-between text-[11px] font-bold text-emerald-300">
                        <span>간단 · 심화 선택 및 PASS/FAIL/NA/NT 엑셀 추출</span>
                        <ChevronRight className={`w-4 h-4 transition-transform ${agentRoute === 'checklist' ? 'translate-x-0.5' : 'group-hover:translate-x-1'}`} />
                      </div>
                    </div>
                  </button>
                </div>

                {/* 아직 루트를 선택하지 않은 초기 진입 안내 */}
                {!agentRoute && (
                  <div className="bg-white/65 backdrop-blur-xl rounded-3xl border border-dashed border-gray-300/90 py-10 px-6 text-center animate-fast-fade">
                    <p className="text-xs md:text-sm font-extrabold text-gray-700 mb-1">
                      위 두 가지 에이전트 기능 카드 중 진행할 작업 루트를 선택해 주세요
                    </p>
                    <p className="text-[11px] md:text-xs text-gray-500 font-medium">
                      루트를 전환해도 연결된 실시간 검증 탭과 붙여넣은 화면 캡처는 그대로 유지됩니다.
                    </p>
                  </div>
                )}

                {/* ========================================================= */}
                {/* [ROUTE 01] UI·정책 이슈 검출 워크스페이스                   */}
                {/* ========================================================= */}
                {agentRoute === 'compare' && (
                  <div className="animate-fast-fade">
                    {/* STEP 2. 검증 스크린샷 캡처 스테이지 카드 */}
                    <div
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={handleDropScreenshot}
                      className="bg-white/80 backdrop-blur-2xl rounded-3xl shadow-[0_15px_45px_rgba(0,0,0,0.06)] border border-white/80 p-4 md:p-6 mb-8"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
                        <div className="flex items-center space-x-2">
                          <span className="text-[10px] font-extrabold bg-blue-600 text-white px-2 py-0.5 rounded-md">STEP 2</span>
                          <span className="text-xs md:text-sm font-extrabold text-gray-800">검증 화면 스크린샷 투입 & 이슈 비교 분석</span>
                        </div>

                        {/* PC 전용: 시스템 팝업 없는 시네마틱 탭 연결 & 즉시 스냅 컨트롤 */}
                        <div className="hidden md:flex items-center space-x-1.5">
                          {!linkedTab ? (
                            <button
                              type="button"
                              onClick={openCinematicTabPicker}
                              className="px-3.5 py-1.5 rounded-full bg-gray-900 hover:bg-black text-white text-[11px] font-bold shadow-sm flex items-center space-x-1.5 transition-all hover-breath"
                            >
                              <MonitorSmartphone className="w-3.5 h-3.5 text-blue-300" />
                              <span>검증 탭 선택</span>
                            </button>
                          ) : (
                            <div className="flex items-center bg-gray-900 text-white rounded-full p-1 pl-3 shadow-md space-x-2">
                              <button
                                type="button"
                                onClick={openCinematicTabPicker}
                                className="flex items-center space-x-1.5 max-w-[170px] hover:text-blue-300 transition-colors"
                                title="클릭하여 연결 탭 변경"
                              >
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                                {linkedTab.favIconUrl && (
                                  <img src={linkedTab.favIconUrl} alt="" className="w-3.5 h-3.5 rounded-sm shrink-0" />
                                )}
                                <span className="text-[11px] font-bold truncate">{linkedTab.title}</span>
                              </button>

                              <button
                                type="button"
                                disabled={snappingTab}
                                onClick={() => triggerTabCapture(linkedTab)}
                                className="px-3 py-1 rounded-full bg-blue-600 hover:bg-blue-500 disabled:bg-gray-600 text-white text-[11px] font-extrabold flex items-center space-x-1 transition-colors"
                              >
                                <Camera className="w-3 h-3" />
                                <span>{snappingTab ? '캡처 중...' : '즉시 캡처'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => setLinkedTab(null)}
                                className="p-1 rounded-full text-gray-400 hover:text-white hover:bg-white/10 transition-colors"
                                title="탭 연결 해제"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      <input
                        ref={screenshotInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleScreenshotSelect}
                        className="hidden"
                      />

                      {!screenshotDataUrl ? (
                        <div
                          onClick={() => screenshotInputRef.current?.click()}
                          className="border-2 border-dashed border-gray-300/80 hover:border-blue-400 bg-gray-50/50 hover:bg-blue-50/20 rounded-2xl py-11 px-4 flex flex-col items-center justify-center text-center cursor-pointer transition-all group"
                        >
                          <div className="w-14 h-14 rounded-2xl bg-white shadow-sm border border-gray-100 flex items-center justify-center mb-3.5 group-hover:scale-105 transition-transform">
                            <ImagePlus className="w-6 h-6 text-gray-600 group-hover:text-blue-600 transition-colors" />
                          </div>
                          <h3 className="text-sm md:text-base font-bold text-gray-800 mb-1">
                            화면을 캡처한 뒤 바로 <span className="text-blue-600">Ctrl + V</span> 로 붙여넣으세요
                          </h3>
                          <p className="text-xs text-gray-400 font-medium">
                            파일 저장 없이 클립보드에서 즉시 로드됩니다 (클릭 또는 드래그 첨부 가능)
                          </p>
                        </div>
                      ) : (
                        <div className="relative bg-gray-900/5 rounded-2xl p-3 border border-gray-200/70 mb-4 flex flex-col items-center">
                          <div className="absolute top-3 right-3 flex items-center space-x-1.5 z-10">
                            <button
                              type="button"
                              onClick={() => setZoomImage(screenshotDataUrl)}
                              className="p-2 rounded-xl bg-gray-900/75 hover:bg-black text-white backdrop-blur-md shadow-sm transition-colors"
                              title="전체화면 확대"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setScreenshotDataUrl('')}
                              className="p-2 rounded-xl bg-gray-900/75 hover:bg-red-600 text-white backdrop-blur-md shadow-sm transition-colors"
                              title="스샷 제거"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <img
                            src={screenshotDataUrl}
                            alt="검증 대상 스크린샷"
                            onClick={() => setZoomImage(screenshotDataUrl)}
                            className="max-h-[320px] object-contain rounded-xl shadow-sm cursor-zoom-in"
                          />
                        </div>
                      )}

                      <div className="mt-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                        <div className="flex-1 flex items-center bg-white border border-gray-200/90 rounded-xl px-3.5 py-2.5 shadow-inner">
                          <Search className="w-4 h-4 text-gray-400 mr-2.5 shrink-0" />
                          <input
                            type="text"
                            value={hintText}
                            onChange={(e) => setHintText(e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter') handleRunComparison(); }}
                            placeholder="검증 화면 힌트 (선택 입력: 예 - 어드민 로그인, 상점등록 2단계 영업시간)"
                            className="w-full bg-transparent text-xs md:text-sm font-medium text-gray-800 outline-none placeholder:text-gray-400"
                          />
                          {hintText && (
                            <button type="button" onClick={() => setHintText('')} className="text-gray-400 hover:text-gray-600 ml-1">
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={!screenshotDataUrl || analyzing}
                          onClick={handleRunComparison}
                          className={`px-6 py-3 rounded-xl text-xs md:text-sm font-bold text-white flex items-center justify-center space-x-2 shadow-md transition-all shrink-0 ${
                            !screenshotDataUrl || analyzing ? 'bg-gray-400 cursor-not-allowed' : 'bg-gray-900 hover:bg-black hover-breath'
                          }`}
                        >
                          <Sparkles className={`w-4 h-4 ${analyzing ? 'animate-spin' : ''}`} />
                          <span>{analyzing ? `대조 분석 중 (${analyzeProgress}%)` : '비교 분석 시작'}</span>
                        </button>
                      </div>
                    </div>

                    {/* 분석 진행 시네마틱 프로그레스 바 로더 */}
                    {analyzing && (
                      <div className="bg-white/90 backdrop-blur-2xl rounded-3xl border border-white/90 p-6 md:p-8 shadow-[0_20px_50px_rgba(0,0,0,0.08)] mb-8 animate-fade-in">
                        <div className="flex items-end justify-between gap-4 mb-4">
                          <div className="min-w-0">
                            <div className="inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full bg-gray-900 text-white text-[10px] font-extrabold tracking-wider uppercase mb-2">
                              <Sparkles className="w-3 h-3 text-blue-300 animate-pulse" />
                              <span>AI PIXEL & POLICY ENGINE</span>
                            </div>
                            <h3 className="text-sm md:text-base font-extrabold text-gray-900 truncate">
                              {analyzeStageText || '피그마 시안 및 정책 대조 중...'}
                            </h3>
                          </div>

                          <div className="text-right shrink-0">
                            <span className="text-3xl md:text-4xl font-black text-gray-900 tabular-nums tracking-tight">
                              {analyzeProgress}
                            </span>
                            <span className="text-sm md:text-base font-extrabold text-blue-600 ml-0.5">%</span>
                          </div>
                        </div>

                        {/* 메인 로딩 프로그레스 바 */}
                        <div className="w-full h-3 bg-gray-200/80 rounded-full overflow-hidden p-0.5 shadow-inner mb-5">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-gray-900 via-blue-700 to-blue-500 transition-all duration-300 ease-out"
                            style={{ width: `${Math.max(4, analyzeProgress)}%` }}
                          />
                        </div>

                        {/* 4단계 실시간 파이프라인 스텝 배지 */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {[
                            { label: '1. 스샷 최적화', start: 0, done: 16 },
                            { label: '2. 시안·정책 매칭', start: 16, done: 42 },
                            { label: '3. 픽셀·폰트 대조', start: 42, done: 78 },
                            { label: '4. 이슈 카드 조립', start: 78, done: 100 }
                          ].map((step, sIdx) => {
                            const isDone = analyzeProgress >= step.done;
                            const isActive = analyzeProgress >= step.start && analyzeProgress < step.done;
                            return (
                              <div
                                key={sIdx}
                                className={`px-3 py-2 rounded-xl border text-[11px] font-bold flex items-center justify-between transition-all ${
                                  isDone
                                    ? 'bg-gray-900 text-white border-gray-900 shadow-sm'
                                    : isActive
                                    ? 'bg-blue-50 text-blue-700 border-blue-200 animate-pulse'
                                    : 'bg-gray-50/80 text-gray-400 border-gray-200/60'
                                }`}
                              >
                                <span className="truncate">{step.label}</span>
                                {isDone && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 ml-1" />}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* STEP 3. 분석 결과: 추천 이슈 카드 그리드 */}
                    {!analyzing && activeAnalysis && (
                      <div className="animate-fade-in">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-4 px-1">
                          <div>
                            <div className="flex items-center space-x-2">
                              <h2 className="text-lg md:text-xl font-extrabold text-gray-900">{activeAnalysis.screenTitle}</h2>
                              <span className="text-xs font-extrabold bg-blue-600 text-white px-2.5 py-0.5 rounded-full">
                                추천 이슈 {activeAnalysis.issues?.length || 0}건
                              </span>
                            </div>
                            {activeAnalysis.overview && (
                              <p className="text-xs text-gray-500 font-medium mt-0.5">{activeAnalysis.overview}</p>
                            )}
                          </div>

                          {activeAnalysis.matchedRefs?.length > 0 && (
                            <div className="flex items-center flex-wrap gap-1.5">
                              {activeAnalysis.matchedRefs.map((refItem, idx) => (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() => refItem.imageUrl && setZoomImage(refItem.imageUrl)}
                                  className="px-2.5 py-1 rounded-full bg-white/90 border border-purple-200 text-[11px] font-bold text-purple-700 hover:bg-purple-50 shadow-sm flex items-center space-x-1 transition-colors"
                                >
                                  <Eye className="w-3 h-3" />
                                  <span>시안 p.{refItem.pageNum} 보기</span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        {(!activeAnalysis.issues || activeAnalysis.issues.length === 0) ? (
                          <div className="bg-emerald-50/80 backdrop-blur-md border border-emerald-200 rounded-3xl p-10 text-center">
                            <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto mb-3" />
                            <h3 className="text-base font-bold text-emerald-900 mb-1">시안 및 정책과 완벽히 일치합니다!</h3>
                            <p className="text-xs text-emerald-700">감지된 UI 불일치나 기획 정책 위반 사항이 없습니다.</p>
                          </div>
                        ) : issueDisplayMode === 'compact' ? (
                          <div className="space-y-2.5">
                            <div className="px-3.5 py-2 rounded-xl bg-amber-50/80 border border-amber-200/70 text-[11px] font-bold text-amber-800 flex items-center justify-between">
                              <span>점검 포인트 요약 모드 · 제시된 의심 위치를 시안 및 기획서와 직접 대조하여 이슈 여부를 스스로 판단하세요.</span>
                            </div>

                            {activeAnalysis.issues.map((issue, idx) => {
                              const compactLine = (issue.briefHint || issue.summary || '').replace(/\s+/g, ' ').trim();
                              return (
                                <div
                                  key={idx}
                                  className="w-full bg-white/85 backdrop-blur-xl rounded-2xl px-4 py-3.5 border border-gray-200/80 shadow-[0_4px_16px_rgba(0,0,0,0.03)] flex items-center justify-between gap-3"
                                >
                                  <div className="flex items-center space-x-3 min-w-0 flex-1">
                                    <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-md bg-gray-900 text-white shrink-0">
                                      #{idx + 1}
                                    </span>
                                    <p
                                      className="text-xs md:text-sm font-bold text-gray-800 sm:truncate"
                                      title={compactLine}
                                    >
                                      {compactLine}
                                    </p>
                                  </div>
                                  {issue.category && (
                                    <span className="hidden sm:inline-flex text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-500 border border-gray-200/80 shrink-0">
                                      {issue.category}
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {activeAnalysis.issues.map((issue, idx) => (
                              <div
                                key={idx}
                                onClick={() => setSelectedIssue({ ...issue, index: idx + 1 })}
                                className="group bg-white/85 hover:bg-white backdrop-blur-xl rounded-2xl p-5 border border-gray-200/80 hover:border-gray-400 shadow-[0_8px_25px_rgba(0,0,0,0.04)] hover:shadow-[0_18px_40px_rgba(0,0,0,0.1)] hover:-translate-y-0.5 transition-all cursor-pointer flex flex-col justify-between"
                              >
                                <div>
                                  <div className="flex items-center justify-between gap-2 mb-3">
                                    <div className="flex items-center space-x-1.5">
                                      <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-gray-900 text-white">
                                        #{idx + 1} {issue.category || 'UI 불일치'}
                                      </span>
                                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${getSeverityStyle(issue.severity)}`}>
                                        {issue.severity || 'Minor'}
                                      </span>
                                    </div>
                                    {issue.sourceRef && (
                                      <span className="text-[10px] font-semibold text-gray-400 truncate max-w-[150px]">
                                        {issue.sourceRef}
                                      </span>
                                    )}
                                  </div>

                                  <h3 className="text-sm md:text-[15px] font-bold text-gray-900 leading-snug group-hover:text-blue-600 transition-colors mb-3">
                                    {issue.summary}
                                  </h3>
                                </div>

                                <div className="pt-3 border-t border-gray-100 flex items-center justify-between">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      copyToClipboard(buildJiraFullText(issue), `card_${idx}`);
                                    }}
                                    className="text-[11px] font-bold text-gray-500 hover:text-gray-900 flex items-center space-x-1 px-2 py-1 rounded-lg hover:bg-gray-100 transition-colors"
                                  >
                                    {copiedKey === `card_${idx}` ? (
                                      <><Check className="w-3.5 h-3.5 text-emerald-600" /><span className="text-emerald-600">지라 양식 복사됨</span></>
                                    ) : (
                                      <><Copy className="w-3.5 h-3.5" /><span>즉시 복사</span></>
                                    )}
                                  </button>
                                  <span className="text-xs font-bold text-blue-600 flex items-center">
                                    상세 보기 <ChevronRight className="w-3.5 h-3.5 ml-0.5 group-hover:translate-x-0.5 transition-transform" />
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* ========================================================= */}
                {/* [ROUTE 02] 기능 체크리스트 작성 워크스페이스               */}
                {/* ========================================================= */}
                {agentRoute === 'checklist' && (
                  <div className="animate-fast-fade">
                    <div
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={handleDropScreenshot}
                      className="bg-white/80 backdrop-blur-2xl rounded-3xl shadow-[0_15px_45px_rgba(0,0,0,0.06)] border border-white/80 p-4 md:p-6 mb-8"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                        <div className="flex items-center space-x-2">
                          <span className="text-[10px] font-extrabold bg-emerald-600 text-white px-2 py-0.5 rounded-md">STEP 2</span>
                          <span className="text-xs md:text-sm font-extrabold text-gray-800">체크리스트 깊이 선택 & 검증 화면 투입</span>
                        </div>

                        <div className="hidden md:flex items-center space-x-1.5">
                          {!linkedTab ? (
                            <button
                              type="button"
                              onClick={openCinematicTabPicker}
                              className="px-3.5 py-1.5 rounded-full bg-gray-900 hover:bg-black text-white text-[11px] font-bold shadow-sm flex items-center space-x-1.5 transition-all hover-breath"
                            >
                              <MonitorSmartphone className="w-3.5 h-3.5 text-emerald-300" />
                              <span>검증 탭 선택</span>
                            </button>
                          ) : (
                            <div className="flex items-center bg-gray-900 text-white rounded-full p-1 pl-3 shadow-md space-x-2">
                              <button
                                type="button"
                                onClick={openCinematicTabPicker}
                                className="flex items-center space-x-1.5 max-w-[170px] hover:text-emerald-300 transition-colors"
                                title="클릭하여 연결 탭 변경"
                              >
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                                {linkedTab.favIconUrl && (
                                  <img src={linkedTab.favIconUrl} alt="" className="w-3.5 h-3.5 rounded-sm shrink-0" />
                                )}
                                <span className="text-[11px] font-bold truncate">{linkedTab.title}</span>
                              </button>
                              <button
                                type="button"
                                disabled={snappingTab}
                                onClick={() => triggerTabCapture(linkedTab)}
                                className="px-3 py-1 rounded-full bg-emerald-600 hover:bg-emerald-500 disabled:bg-gray-600 text-white text-[11px] font-extrabold flex items-center space-x-1 transition-colors"
                              >
                                <Camera className="w-3 h-3" />
                                <span>{snappingTab ? '캡처 중...' : '즉시 캡처'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setLinkedTab(null)}
                                className="p-1 rounded-full text-gray-400 hover:text-white hover:bg-white/10 transition-colors"
                                title="탭 연결 해제"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* 2갈래 체크리스트 유형 선택 (간단 vs 심화) */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                        <button
                          type="button"
                          onClick={() => setChecklistLevel('simple')}
                          className={`p-4 rounded-2xl border text-left transition-all flex items-start justify-between gap-3 ${
                            checklistLevel === 'simple'
                              ? 'bg-gray-900 text-white border-gray-900 shadow-md'
                              : 'bg-gray-50/90 hover:bg-white text-gray-800 border-gray-200/80'
                          }`}
                        >
                          <div>
                            <div className="flex items-center space-x-2 mb-1">
                              <span className="text-xs md:text-sm font-extrabold">간단 체크리스트</span>
                              <span className={`text-[10px] font-bold px-2 py-0.2 rounded-full ${
                                checklistLevel === 'simple' ? 'bg-emerald-500/25 text-emerald-300' : 'bg-gray-200 text-gray-600'
                              }`}>
                                화면 단독 감지
                              </span>
                            </div>
                            <p className={`text-[11px] leading-relaxed font-medium ${checklistLevel === 'simple' ? 'text-gray-300' : 'text-gray-500'}`}>
                              기획서 없이도 화면 속 입력필드·버튼·셀렉터·토글 등 동작 단위를 감지해 기본 기능 확인 목록을 빠르게 생성합니다.
                            </p>
                          </div>
                          <div className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                            checklistLevel === 'simple' ? 'bg-emerald-500 border-emerald-400 text-white' : 'border-gray-300'
                          }`}>
                            {checklistLevel === 'simple' && <Check className="w-3 h-3" />}
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => setChecklistLevel('detailed')}
                          className={`p-4 rounded-2xl border text-left transition-all flex items-start justify-between gap-3 ${
                            checklistLevel === 'detailed'
                              ? 'bg-gray-900 text-white border-gray-900 shadow-md'
                              : 'bg-gray-50/90 hover:bg-white text-gray-800 border-gray-200/80'
                          }`}
                        >
                          <div>
                            <div className="flex items-center space-x-2 mb-1">
                              <span className="text-xs md:text-sm font-extrabold">심화 체크리스트</span>
                              <span className={`text-[10px] font-bold px-2 py-0.2 rounded-full ${
                                checklistLevel === 'detailed' ? 'bg-blue-500/25 text-blue-300' : 'bg-blue-50 text-blue-700'
                              }`}>
                                기획·시안 참조
                              </span>
                            </div>
                            <p className={`text-[11px] leading-relaxed font-medium ${checklistLevel === 'detailed' ? 'text-gray-300' : 'text-gray-500'}`}>
                              감지된 기능 컴포넌트마다 기획·시안 문서의 입력 제한, 활성 조건, 에러·모달 정책을 결합해 세부 항목을 구성합니다.
                            </p>
                          </div>
                          <div className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                            checklistLevel === 'detailed' ? 'bg-blue-500 border-blue-400 text-white' : 'border-gray-300'
                          }`}>
                            {checklistLevel === 'detailed' && <Check className="w-3 h-3" />}
                          </div>
                        </button>
                      </div>

                      {checklistLevel === 'detailed' && (
                        <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-blue-50/80 border border-blue-200/70 text-[11px] font-semibold text-blue-800 flex items-center justify-between">
                          <span>
                            {projectPages.length > 0
                              ? `활성화된 학습 문서(${projectPages.length}p)의 정책·스펙을 참조합니다. (수동 풀 테스트의 모든 예외 케이스와는 커버리지 차이가 있을 수 있습니다.)`
                              : '현재 활성화된 기준 문서가 없어 화면 단독 기준으로 추출됩니다. 정책 매핑을 원하시면 STEP 1에서 문서를 첨부·활성화해 주세요.'}
                          </span>
                        </div>
                      )}

                      <input
                        ref={screenshotInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleScreenshotSelect}
                        className="hidden"
                      />

                      {!screenshotDataUrl ? (
                        <div
                          onClick={() => screenshotInputRef.current?.click()}
                          className="border-2 border-dashed border-gray-300/80 hover:border-emerald-400 bg-gray-50/50 hover:bg-emerald-50/20 rounded-2xl py-10 px-4 flex flex-col items-center justify-center text-center cursor-pointer transition-all group"
                        >
                          <div className="w-14 h-14 rounded-2xl bg-white shadow-sm border border-gray-100 flex items-center justify-center mb-3.5 group-hover:scale-105 transition-transform">
                            <ImagePlus className="w-6 h-6 text-gray-600 group-hover:text-emerald-600 transition-colors" />
                          </div>
                          <h3 className="text-sm md:text-base font-bold text-gray-800 mb-1">
                            기능을 감지할 화면을 <span className="text-emerald-600">Ctrl + V</span> 로 붙여넣거나 탭에서 캡처하세요
                          </h3>
                          <p className="text-xs text-gray-400 font-medium">
                            폰트·색상은 제외하고 입력필드, 버튼, 셀렉터 등 동작 가능한 기능 요소만 자동 식별합니다
                          </p>
                        </div>
                      ) : (
                        <div className="relative bg-gray-900/5 rounded-2xl p-3 border border-gray-200/70 mb-4 flex flex-col items-center">
                          <div className="absolute top-3 right-3 flex items-center space-x-1.5 z-10">
                            <button
                              type="button"
                              onClick={() => setZoomImage(screenshotDataUrl)}
                              className="p-2 rounded-xl bg-gray-900/75 hover:bg-black text-white backdrop-blur-md shadow-sm transition-colors"
                              title="전체화면 확대"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setScreenshotDataUrl('')}
                              className="p-2 rounded-xl bg-gray-900/75 hover:bg-red-600 text-white backdrop-blur-md shadow-sm transition-colors"
                              title="스샷 제거"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <img
                            src={screenshotDataUrl}
                            alt="체크리스트 대상 화면"
                            onClick={() => setZoomImage(screenshotDataUrl)}
                            className="max-h-[300px] object-contain rounded-xl shadow-sm cursor-zoom-in"
                          />
                        </div>
                      )}

                      <div className="mt-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                        <div className="flex-1 flex items-center bg-white border border-gray-200/90 rounded-xl px-3.5 py-2.5 shadow-inner">
                          <Search className="w-4 h-4 text-gray-400 mr-2.5 shrink-0" />
                          <input
                            type="text"
                            value={hintText}
                            onChange={(e) => setHintText(e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter') handleRunChecklist(); }}
                            placeholder="화면명 또는 주요 기능 힌트 (선택 입력: 예 - 회원가입 입력 폼, 상점 부가정보 등록)"
                            className="w-full bg-transparent text-xs md:text-sm font-medium text-gray-800 outline-none placeholder:text-gray-400"
                          />
                          {hintText && (
                            <button type="button" onClick={() => setHintText('')} className="text-gray-400 hover:text-gray-600 ml-1">
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={!screenshotDataUrl || generatingChecklist}
                          onClick={handleRunChecklist}
                          className={`px-6 py-3 rounded-xl text-xs md:text-sm font-bold text-white flex items-center justify-center space-x-2 shadow-md transition-all shrink-0 ${
                            !screenshotDataUrl || generatingChecklist
                              ? 'bg-gray-400 cursor-not-allowed'
                              : 'bg-gray-900 hover:bg-black hover-breath'
                          }`}
                        >
                          <ClipboardList className={`w-4 h-4 ${generatingChecklist ? 'animate-pulse text-emerald-300' : 'text-emerald-300'}`} />
                          <span>
                            {generatingChecklist
                              ? `체크리스트 작성 중 (${checklistProgress}%)`
                              : `${checklistLevel === 'detailed' ? '심화' : '간단'} 체크리스트 생성`}
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* 체크리스트 생성 시네마틱 프로그레스 바 */}
                    {generatingChecklist && (
                      <div className="bg-white/90 backdrop-blur-2xl rounded-3xl border border-white/90 p-6 md:p-8 shadow-[0_20px_50px_rgba(0,0,0,0.08)] mb-8 animate-fade-in">
                        <div className="flex items-end justify-between gap-4 mb-4">
                          <div className="min-w-0">
                            <div className="inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full bg-gray-900 text-white text-[10px] font-extrabold tracking-wider uppercase mb-2">
                              <ClipboardList className="w-3 h-3 text-emerald-300 animate-pulse" />
                              <span>FUNCTIONAL CHECKLIST ENGINE</span>
                            </div>
                            <h3 className="text-sm md:text-base font-extrabold text-gray-900 truncate">
                              {checklistStageText}
                            </h3>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="text-3xl md:text-4xl font-black text-gray-900 tabular-nums tracking-tight">
                              {checklistProgress}
                            </span>
                            <span className="text-sm md:text-base font-extrabold text-emerald-600 ml-0.5">%</span>
                          </div>
                        </div>
                        <div className="w-full h-3 bg-gray-200/80 rounded-full overflow-hidden p-0.5 shadow-inner">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-gray-900 via-emerald-700 to-emerald-500 transition-all duration-300 ease-out"
                            style={{ width: `${Math.max(5, checklistProgress)}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {/* STEP 3. 추출된 체크리스트 항목 확인 & 엑셀(.xlsx) 다운로드 보드 */}
                    {!generatingChecklist && activeChecklist && (
                      <div className="animate-fade-in">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 px-1">
                          <div>
                            <div className="flex items-center flex-wrap gap-2">
                              <h2 className="text-lg md:text-xl font-extrabold text-gray-900">{activeChecklist.screenTitle}</h2>
                              <span className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-full ${
                                activeChecklist.checklistLevel === 'detailed'
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-emerald-600 text-white'
                              }`}>
                                {activeChecklist.checklistLevel === 'detailed' ? '심화 체크리스트' : '간단 체크리스트'} · {activeChecklist.items?.length || 0}개 항목
                              </span>
                            </div>
                            {activeChecklist.overview && (
                              <p className="text-xs text-gray-500 font-medium mt-0.5">{activeChecklist.overview}</p>
                            )}
                          </div>

                          <div className="flex items-center flex-wrap gap-2 shrink-0">
                            {activeChecklist.matchedRefs?.map((refItem, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => refItem.imageUrl && setZoomImage(refItem.imageUrl)}
                                className="px-2.5 py-1.5 rounded-xl bg-white/90 border border-purple-200 text-[11px] font-bold text-purple-700 hover:bg-purple-50 shadow-sm flex items-center space-x-1 transition-colors"
                              >
                                <Eye className="w-3 h-3" />
                                <span>참조 시안 p.{refItem.pageNum}</span>
                              </button>
                            ))}

                            <button
                              type="button"
                              disabled={!activeChecklist.items?.length || exportingExcel}
                              onClick={handleExportChecklistExcel}
                              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-400 text-white text-xs font-extrabold shadow-md flex items-center space-x-1.5 transition-all hover-breath"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>{exportingExcel ? '엑셀 생성 중...' : '엑셀(.xlsx) 추출 (PASS/FAIL/NA/NT)'}</span>
                            </button>
                          </div>
                        </div>

                        <div className="bg-white/85 backdrop-blur-2xl rounded-3xl border border-gray-200/80 shadow-[0_10px_35px_rgba(0,0,0,0.04)] overflow-hidden">
                          <div className="px-5 py-3 bg-gray-50/90 border-b border-gray-200/80 flex items-center justify-between text-[11px] font-bold text-gray-500">
                            <span>QA-BASE에서는 추출된 점검 항목을 검토하고, 판정 결과(PASS / FAIL / NA / NT)는 엑셀 추출 후 F열 드롭다운으로 기록하세요.</span>
                          </div>

                          {(!activeChecklist.items || activeChecklist.items.length === 0) ? (
                            <div className="p-10 text-center text-xs font-semibold text-gray-500">
                              감지된 기능 컨텐츠가 없습니다. 다른 화면 캡처로 다시 시도해 주세요.
                            </div>
                          ) : (
                            <div className="divide-y divide-gray-100">
                              {activeChecklist.items.map((item, idx) => (
                                <div key={idx} className="px-4 md:px-5 py-3.5 hover:bg-gray-50/70 transition-colors flex flex-col sm:flex-row sm:items-start gap-2.5 sm:gap-4">
                                  <div className="flex items-center space-x-2 sm:w-44 shrink-0 pt-0.5">
                                    <span className="text-[11px] font-extrabold text-gray-400 w-6 tabular-nums">
                                      {String(idx + 1).padStart(2, '0')}
                                    </span>
                                    <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md border shrink-0 ${getComponentTypeStyle(item.componentType)}`}>
                                      {item.componentType || '기능'}
                                    </span>
                                  </div>

                                  <div className="sm:w-44 shrink-0">
                                    <span className="text-xs md:text-[13px] font-extrabold text-gray-900">
                                      {item.targetName || '-'}
                                    </span>
                                  </div>

                                  <div className="flex-1 min-w-0">
                                    <p className="text-xs md:text-sm font-bold text-gray-800 leading-snug">
                                      {item.checkPoint}
                                    </p>
                                    {(item.specCriteria || item.sourceRef) && (
                                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-gray-500 font-medium">
                                        {item.specCriteria && <span>기준: {item.specCriteria}</span>}
                                        {item.sourceRef && (
                                          <span className="text-[10px] font-bold px-2 py-0.2 rounded-full bg-gray-100 text-gray-600 border border-gray-200/80">
                                            {item.sourceRef}
                                          </span>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </main>
      </div>

      {/* ===================================================================== */}
      {/* 추천 이슈 상세 모달 (3단 구성: 이슈 써머리 / 이슈 내용 / 자세한 설명) */}
      {/* ===================================================================== */}
      {issueDisplayMode === 'full' && selectedIssue && (
        <div
          onClick={() => setSelectedIssue(null)}
          className="fixed inset-0 bg-gray-900/45 backdrop-blur-md z-[130] flex items-center justify-center p-3 md:p-6 animate-fast-fade"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white/95 backdrop-blur-2xl rounded-3xl shadow-[0_30px_70px_rgba(0,0,0,0.3)] border border-white w-full max-w-3xl max-h-[90dvh] flex flex-col overflow-hidden animate-scale-up"
          >
            <div className="px-5 py-4 md:px-7 md:py-5 border-b border-gray-200/80 flex items-center justify-between bg-gray-50/80 shrink-0">
              <div className="flex items-center space-x-2 min-w-0">
                <span className="text-xs font-extrabold px-2.5 py-1 rounded-lg bg-gray-900 text-white">
                  ISSUE #{selectedIssue.index}
                </span>
                <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-200">
                  {selectedIssue.category || 'UI 불일치'}
                </span>
                <span className={`text-xs font-bold px-2.5 py-1 rounded-lg border ${getSeverityStyle(selectedIssue.severity)}`}>
                  {selectedIssue.severity || 'Minor'}
                </span>
              </div>
              <div className="flex items-center space-x-2 shrink-0">
                <button
                  type="button"
                  onClick={() => copyToClipboard(buildJiraFullText(selectedIssue), 'modal_all')}
                  className="px-3 py-1.5 rounded-xl bg-gray-900 hover:bg-black text-white text-xs font-bold flex items-center space-x-1.5 shadow-sm transition-colors"
                >
                  {copiedKey === 'modal_all' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'modal_all' ? '전체 복사 완료' : '지라 전체 복사'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIssue(null)}
                  className="p-1.5 rounded-xl text-gray-400 hover:text-gray-800 hover:bg-gray-200/60 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-5 md:p-7 overflow-y-auto no-scrollbar space-y-5">
              {(activeAnalysis?.screenshotUrl || activeAnalysis?.matchedRefs?.length > 0) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {activeAnalysis?.screenshotUrl && (
                    <div className="bg-gray-50 rounded-2xl p-2.5 border border-gray-200/80">
                      <div className="text-[10px] font-extrabold text-gray-500 uppercase mb-1.5 px-1">실제 개발 화면 (검증 스샷)</div>
                      <img
                        src={activeAnalysis.screenshotUrl}
                        alt="개발 화면"
                        onClick={() => setZoomImage(activeAnalysis.screenshotUrl)}
                        className="w-full h-36 object-contain rounded-xl bg-white cursor-zoom-in border border-gray-100"
                      />
                    </div>
                  )}
                  {activeAnalysis?.matchedRefs?.[0]?.imageUrl && (
                    <div className="bg-purple-50/40 rounded-2xl p-2.5 border border-purple-200/70">
                      <div className="text-[10px] font-extrabold text-purple-700 uppercase mb-1.5 px-1">
                        피그마 기준 시안 (p.{activeAnalysis.matchedRefs[0].pageNum})
                      </div>
                      <img
                        src={activeAnalysis.matchedRefs[0].imageUrl}
                        alt="피그마 기준 시안"
                        onClick={() => setZoomImage(activeAnalysis.matchedRefs[0].imageUrl)}
                        className="w-full h-36 object-contain rounded-xl bg-white cursor-zoom-in border border-purple-100"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* 1. 이슈 써머리 */}
              <div className="bg-gray-50/90 rounded-2xl p-4 border border-gray-200/80">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-extrabold text-gray-500">1. 이슈 써머리</span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(selectedIssue.summary || '', 'modal_sum')}
                    className="text-[11px] font-bold text-blue-600 hover:text-blue-800 flex items-center space-x-1"
                  >
                    {copiedKey === 'modal_sum' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedKey === 'modal_sum' ? '복사됨' : '써머리 복사'}</span>
                  </button>
                </div>
                <p className="text-sm md:text-base font-bold text-gray-900 leading-snug">
                  {selectedIssue.summary}
                </p>
              </div>

              {/* 2. 이슈 내용 */}
              <div className="bg-gray-50/90 rounded-2xl p-4 border border-gray-200/80">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-extrabold text-gray-500">2. 이슈 내용 (Jira 본문 양식)</span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(buildJiraBodyText(selectedIssue), 'modal_body')}
                    className="text-[11px] font-bold text-blue-600 hover:text-blue-800 flex items-center space-x-1"
                  >
                    {copiedKey === 'modal_body' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedKey === 'modal_body' ? '복사됨' : '이슈 내용 복사'}</span>
                  </button>
                </div>
                <pre className="text-xs md:text-sm font-semibold text-gray-800 whitespace-pre-wrap font-sans leading-relaxed bg-white rounded-xl p-3.5 border border-gray-200/70">
                  {buildJiraBodyText(selectedIssue)}
                </pre>
              </div>

              {/* 3. 이슈에 대한 자세한 설명 */}
              <div className="bg-blue-50/50 rounded-2xl p-4 border border-blue-200/70">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-extrabold text-blue-800">3. 이슈에 대한 자세한 설명 (기획·시안 근거)</span>
                  {selectedIssue.sourceRef && (
                    <span className="text-[11px] font-bold bg-white text-blue-700 px-2.5 py-0.5 rounded-full border border-blue-200">
                      근거: {selectedIssue.sourceRef}
                    </span>
                  )}
                </div>
                <p className="text-xs md:text-sm text-gray-800 leading-relaxed whitespace-pre-line font-medium">
                  {selectedIssue.detailedExplanation}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 우하단 플로팅 'QA Agent' 버튼 & 폴딩/언폴딩 정책 질의 대화창            */}
      {/* ===================================================================== */}
      <div className="fixed bottom-5 right-5 z-[110] flex flex-col items-end">
        {agentOpen && (
          <div className="mb-3 w-[calc(100vw-32px)] sm:w-[390px] h-[520px] max-h-[calc(100dvh-110px)] bg-white/90 backdrop-blur-2xl rounded-3xl shadow-[0_25px_60px_rgba(0,0,0,0.22)] border border-white flex flex-col overflow-hidden animate-scale-up origin-bottom-right">
            <div className="px-5 py-3.5 bg-gray-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center space-x-2.5 min-w-0">
                <div className="w-7 h-7 rounded-xl bg-blue-500/20 border border-blue-400/40 flex items-center justify-center shrink-0">
                  <Sparkles className="w-3.5 h-3.5 text-blue-300" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold tracking-wide flex items-center space-x-1.5">
                    <span>QA Agent</span>
                    <span className="text-[9px] bg-blue-500/30 text-blue-200 px-1.5 py-0.2 rounded-full">정책·스펙 Q&A</span>
                  </div>
                  <div className="text-[10px] text-gray-400 truncate">
                    {activeProject
                      ? `${activeDivision?.name ? `[${activeDivision.name}] ` : ''}${activeProject.name} (${projectPages.length}p)`
                      : '먼저 하위 프로젝트를 선택하세요'}
                  </div>
                </div>
              </div>
              <div className="flex items-center space-x-1 shrink-0">
                <button
                  type="button"
                  disabled={chatMessages.length === 0 || chatLoading}
                  onClick={() => {
                    setChatMessages([]);
                    setChatInput('');
                  }}
                  className="p-1.5 rounded-xl text-gray-400 hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
                  title="대화 내용 초기화"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setAgentOpen(false)}
                  className="p-1.5 rounded-xl text-gray-400 hover:text-white hover:bg-white/10 transition-colors"
                  title="대화창 접기"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto no-scrollbar p-4 space-y-3 bg-gray-50/60">
              {!activeProject ? (
                <div className="h-full flex flex-col items-center justify-center text-center px-5">
                  <Folder className="w-8 h-8 text-gray-300 mb-2" />
                  <p className="text-xs font-bold text-gray-600 mb-1">진입한 프로젝트가 없습니다</p>
                  <p className="text-[11px] text-gray-400">사업부 하위 프로젝트를 선택하면 해당 프로젝트의 기획·정책 문서로 답변합니다.</p>
                </div>
              ) : chatMessages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center px-4">
                  <div className="w-11 h-11 rounded-2xl bg-white shadow-sm border border-gray-100 flex items-center justify-center mb-3">
                    <MessageSquare className="w-5 h-5 text-gray-500" />
                  </div>
                  <p className="text-xs font-bold text-gray-700 mb-1">기획 정책이나 정상 동작 여부를 물어보세요</p>
                  <p className="text-[11px] text-gray-400 leading-relaxed">
                    예: &ldquo;2차 인증 5회 틀리면 토스트야 다이얼로그야?&rdquo;<br />
                    &ldquo;상점 등록 중 나가면 전화번호 임시 저장 돼?&rdquo;
                  </p>
                </div>
              ) : (
                chatMessages.map((m, i) => (
                  <div key={i} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                    <div
                      className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line shadow-sm ${
                        m.role === 'user'
                          ? 'bg-gray-900 text-white font-medium rounded-br-md'
                          : m.isError
                          ? 'bg-red-50 text-red-700 border border-red-200'
                          : 'bg-white text-gray-800 border border-gray-200/80 font-medium rounded-bl-md'
                      }`}
                    >
                      {m.content}
                    </div>

                    {m.references?.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1.5 max-w-[88%]">
                        {m.references.map((r, rIdx) => (
                          <button
                            key={rIdx}
                            type="button"
                            onClick={() => r.imageUrl && setZoomImage(r.imageUrl)}
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border flex items-center space-x-1 ${
                              r.imageUrl
                                ? 'bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100 cursor-pointer'
                                : 'bg-gray-100 text-gray-600 border-gray-200 cursor-default'
                            }`}
                          >
                            {r.imageUrl && <Eye className="w-2.5 h-2.5" />}
                            <span className="truncate max-w-[160px]">{r.docName} p.{r.pageNum}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}

              {chatLoading && (
                <div className="flex items-start">
                  <div className="bg-white border border-gray-200/80 rounded-2xl rounded-bl-md px-4 py-2.5 text-xs text-gray-500 font-semibold shadow-sm animate-pulse">
                    정책 문서 대조 중...
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            <form onSubmit={handleSendChat} className="p-3 bg-white border-t border-gray-200/80 flex items-center space-x-2 shrink-0">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                disabled={!activeProject || chatLoading}
                placeholder={activeProject ? '정책이나 스펙에 대해 질문하세요...' : '프로젝트를 먼저 선택하세요'}
                className="flex-1 bg-gray-100/90 rounded-xl px-3.5 py-2.5 text-xs font-medium text-gray-800 outline-none focus:bg-white focus:ring-2 focus:ring-gray-900/10 disabled:opacity-50 transition-all"
              />
              <button
                type="submit"
                disabled={!activeProject || !chatInput.trim() || chatLoading}
                className="p-2.5 rounded-xl bg-gray-900 hover:bg-black disabled:bg-gray-300 text-white transition-colors shadow-sm shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        )}

        <button
          type="button"
          onClick={() => setAgentOpen(!agentOpen)}
          className="group relative flex items-center space-x-2.5 bg-gray-900 hover:bg-black text-white pl-4 pr-5 py-3.5 rounded-full shadow-[0_12px_35px_rgba(0,0,0,0.3)] border border-white/15 transition-all duration-300 hover:scale-105 active:scale-95"
        >
          <span className="w-2 h-2 rounded-full bg-blue-400 animate-pulse"></span>
          <Sparkles className="w-4 h-4 text-blue-300" />
          <span className="text-xs font-extrabold tracking-wide">QA Agent</span>
        </button>
      </div>

      {/* ===================================================================== */}
      {/* 시네마틱 생성/수정 통합 모달 (사업부 추가·수정 / 하위 프로젝트 추가·수정) */}
      {/* ===================================================================== */}
      {modalConfig.mode && (
        <div className="fixed inset-0 bg-gray-900/40 backdrop-blur-md z-[140] flex items-center justify-center p-4 animate-fast-fade">
          <div className="bg-white/75 backdrop-blur-2xl rounded-3xl shadow-[0_30px_60px_-15px_rgba(0,0,0,0.3)] p-7 w-full max-w-[400px] border border-white/70 relative overflow-hidden animate-scale-up">
            <div className="absolute -top-24 -right-24 w-48 h-48 bg-blue-500/20 rounded-full blur-3xl pointer-events-none" />
            <div className="flex items-center mb-5 relative z-10">
              <div className="w-11 h-11 bg-white/90 text-gray-800 rounded-2xl flex items-center justify-center mr-3.5 shadow-sm border border-white">
                {modalConfig.mode.includes('div') ? <Layers className="w-5 h-5" /> : <Folder className="w-5 h-5" />}
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-gray-900 tracking-tight">
                  {modalConfig.mode === 'add_div' && '새 사업부 추가'}
                  {modalConfig.mode === 'edit_div' && '사업부 이름 수정'}
                  {modalConfig.mode === 'add_proj' && '하위 검증 프로젝트 추가'}
                  {modalConfig.mode === 'edit_proj' && '프로젝트 이름 수정'}
                </h3>
                <p className="text-xs text-gray-500 font-medium mt-0.5">
                  {modalConfig.mode === 'add_proj'
                    ? `${divisions.find(d => d.id === modalConfig.divisionId)?.name || ''} 소속 프로젝트를 생성합니다.`
                    : '명칭을 입력하고 확인을 눌러주세요.'}
                </p>
              </div>
            </div>

            <form onSubmit={handleModalSubmit} className="relative z-10 space-y-5">
              <input
                type="text"
                autoFocus
                maxLength={40}
                value={modalInput}
                onChange={(e) => setModalInput(e.target.value)}
                placeholder={modalConfig.mode.includes('div') ? '예: 커머스 사업부' : '예: 동네상점 Phase.2'}
                className="w-full bg-white/70 border border-white/80 text-gray-900 text-sm font-semibold rounded-2xl px-4 py-3.5 outline-none focus:bg-white focus:border-blue-400 focus:ring-4 focus:ring-blue-400/15 shadow-inner placeholder:text-gray-400 transition-all"
              />
              <div className="flex space-x-2.5">
                <button
                  type="button"
                  onClick={() => { setModalInput(''); setModalConfig({ mode: null, targetId: null, divisionId: null }); }}
                  className="flex-1 bg-white/80 text-gray-600 text-xs font-bold py-3.5 rounded-2xl hover:bg-white transition-colors border border-white/80 shadow-sm"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={!modalInput.trim()}
                  className="flex-1 bg-gray-900 text-white text-xs font-bold py-3.5 rounded-2xl hover:bg-black disabled:opacity-40 transition-all shadow-md"
                >
                  확인
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 시네마틱 삭제 확인 모달 (사업부 / 프로젝트 / 기준 문서)                 */}
      {/* ===================================================================== */}
      {deleteConfirm && (
        <div className="fixed inset-0 bg-gray-900/40 backdrop-blur-md z-[150] flex items-center justify-center p-4 animate-fast-fade">
          <div className="bg-white/75 backdrop-blur-2xl rounded-3xl shadow-[0_30px_60px_-15px_rgba(0,0,0,0.3)] p-7 w-full max-w-[370px] border border-white/70 relative overflow-hidden text-center animate-scale-up">
            <div className="absolute -top-24 -right-24 w-48 h-48 bg-red-500/20 rounded-full blur-3xl pointer-events-none" />
            <div className="w-14 h-14 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-4 shadow-sm border border-red-100 relative z-10">
              <Trash2 className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-extrabold text-gray-900 mb-1.5 relative z-10">
              {deleteConfirm.type === 'div' ? '사업부 삭제' : deleteConfirm.type === 'proj' ? '프로젝트 삭제' : '기준 문서 삭제'}
            </h3>
            <p className="text-xs text-gray-600 mb-6 font-medium leading-relaxed relative z-10">
              <strong className="text-gray-900">&lsquo;{deleteConfirm.name}&rsquo;</strong> 항목을 삭제하시겠습니까?
              {deleteConfirm.type === 'div' && <><br />하위에 등록된 모든 프로젝트도 함께 정리됩니다.</>}
            </p>
            <div className="flex space-x-2.5 relative z-10">
              <button
                type="button"
                onClick={() => setDeleteConfirm(null)}
                className="flex-1 bg-white/80 text-gray-600 text-xs font-bold py-3 rounded-2xl hover:bg-white transition-colors border border-white shadow-sm"
              >
                취소
              </button>
              <button
                type="button"
                onClick={executeConfirmedDelete}
                className="flex-1 bg-red-500 hover:bg-red-600 text-white text-xs font-bold py-3 rounded-2xl transition-colors shadow-md"
              >
                삭제
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 시스템 팝업 ZERO — 다크 시네마틱 글래스모피즘 검증 탭 선택 모달         */}
      {/* ===================================================================== */}
      {showTabPicker && (
        <div
          onClick={() => setShowTabPicker(false)}
          className="fixed inset-0 bg-black/60 backdrop-blur-md z-[160] flex items-center justify-center p-4 animate-fast-fade"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl bg-gray-950/90 backdrop-blur-2xl text-white rounded-3xl border border-white/15 shadow-[0_35px_80px_rgba(0,0,0,0.7)] overflow-hidden animate-scale-up"
          >
            {/* 헤더 */}
            <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center">
                  <MonitorSmartphone className="w-4 h-4 text-blue-300" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold tracking-tight">시네마틱 캡처 스튜디오</h3>
                  <p className="text-[11px] text-gray-400">실시간 검증 탭 스트림을 모니터링하거나 클립보드 스샷을 즉시 불러옵니다.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowTabPicker(false)}
                className="p-2 rounded-xl text-gray-400 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 바디: 연결 전(듀얼 시네마틱 액션 카드) vs 연결 후(실시간 라이브 미니 모니터) */}
            <div className="p-5">
              {!linkedTab ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={connectLiveTabStream}
                    className="text-left p-5 rounded-2xl bg-white/5 hover:bg-blue-600/20 border border-white/10 hover:border-blue-400/50 transition-all group flex flex-col justify-between"
                  >
                    <div className="w-10 h-10 rounded-xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center mb-4 group-hover:scale-105 transition-transform">
                      <MonitorSmartphone className="w-5 h-5 text-blue-300" />
                    </div>
                    <div>
                      <div className="text-xs font-extrabold text-white mb-1 group-hover:text-blue-300 transition-colors">
                        실시간 검증 탭 스트림 연결
                      </div>
                      <p className="text-[11px] text-gray-400 leading-relaxed">
                        한 번 연결해 두면 상단 다크 캡슐 버튼으로 언제든 무손실 스냅을 찍어옵니다.
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={grabFromClipboard}
                    className="text-left p-5 rounded-2xl bg-white/5 hover:bg-emerald-600/20 border border-white/10 hover:border-emerald-400/50 transition-all group flex flex-col justify-between"
                  >
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center mb-4 group-hover:scale-105 transition-transform">
                      <ImagePlus className="w-5 h-5 text-emerald-300" />
                    </div>
                    <div>
                      <div className="text-xs font-extrabold text-white mb-1 group-hover:text-emerald-300 transition-colors">
                        클립보드 캡처 즉시 투입
                      </div>
                      <p className="text-[11px] text-gray-400 leading-relaxed">
                        단축키(Win+Shift+S)로 복사해 둔 부분 캡처 이미지를 원클릭으로 가져옵니다.
                      </p>
                    </div>
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* 실시간 라이브 프리뷰 모니터 */}
                  <div className="relative rounded-2xl overflow-hidden bg-black border border-white/15 shadow-inner">
                    <div className="absolute top-3 left-3 z-10 px-2.5 py-1 rounded-full bg-black/70 backdrop-blur-md border border-white/15 flex items-center space-x-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                      <span className="text-[10px] font-bold text-gray-200 truncate max-w-[240px]">
                        LIVE · {linkedTab.title}
                      </span>
                    </div>
                    <video
                      ref={(el) => {
                        if (el && liveStreamRef.current && el.srcObject !== liveStreamRef.current) {
                          el.srcObject = liveStreamRef.current;
                          el.play().catch(() => {});
                        }
                      }}
                      muted
                      playsInline
                      autoPlay
                      className="w-full max-h-[280px] object-contain"
                    />
                  </div>

                  {/* 하단 컨트롤 */}
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={connectLiveTabStream}
                      className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-gray-200 transition-colors"
                    >
                      다른 탭으로 변경
                    </button>
                    <button
                      type="button"
                      disabled={snappingTab}
                      onClick={triggerTabCapture}
                      className="flex-1 py-2.5 px-5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold shadow-lg flex items-center justify-center space-x-1.5 transition-all"
                    >
                      <Camera className="w-4 h-4" />
                      <span>현재 라이브 화면 즉시 스냅</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
{/* ===================================================================== */}
      {/* 관리자(wow1324332) 전용 — 전체 사용자 추천 이슈 표기 방식 설정 모달     */}
      {/* ===================================================================== */}
      {isSuperAdmin && showDisplayConfigModal && (
        <div
          onClick={() => setShowDisplayConfigModal(false)}
          className="fixed inset-0 bg-black/55 backdrop-blur-md z-[170] flex items-center justify-center p-4 animate-fast-fade"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-gray-950/90 backdrop-blur-2xl text-white rounded-3xl border border-white/15 shadow-[0_35px_80px_rgba(0,0,0,0.7)] overflow-hidden animate-scale-up"
          >
            <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center">
                  <Settings className="w-4 h-4 text-blue-300" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold tracking-tight">추천 이슈 표기 방식 설정</h3>
                  <p className="text-[11px] text-gray-400">선택 즉시 모든 접속자의 화면에 동일하게 적용됩니다.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowDisplayConfigModal(false)}
                className="p-2 rounded-xl text-gray-400 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3">
              {/* 옵션 1: 완전한 이슈 표기 */}
              <button
                type="button"
                disabled={savingDisplayMode}
                onClick={() => handleChangeIssueDisplayMode('full')}
                className={`w-full text-left p-4 rounded-2xl border transition-all flex items-start justify-between gap-3 ${
                  issueDisplayMode === 'full'
                    ? 'bg-blue-600/25 border-blue-400/70 shadow-md'
                    : 'bg-white/5 hover:bg-white/10 border-white/10'
                }`}
              >
                <div>
                  <div className="flex items-center space-x-2 mb-1">
                    <span className="text-xs font-extrabold text-white">완전한 이슈 표기 모드</span>
                    <span className="text-[10px] font-bold px-2 py-0.2 rounded-full bg-blue-500/25 text-blue-200">
                      Jira 전체 양식
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-400 leading-relaxed">
                    써머리, 심각도, 재현경로·예상결과 본문, 상세 근거 모달 및 지라 원클릭 복사 기능을 모두 제공합니다.
                  </p>
                </div>
                <div className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                  issueDisplayMode === 'full' ? 'bg-blue-500 border-blue-400 text-white' : 'border-white/25'
                }`}>
                  {issueDisplayMode === 'full' && <Check className="w-3 h-3" />}
                </div>
              </button>

              {/* 옵션 2: 심플 한줄 표기 */}
              <button
                type="button"
                disabled={savingDisplayMode}
                onClick={() => handleChangeIssueDisplayMode('compact')}
                className={`w-full text-left p-4 rounded-2xl border transition-all flex items-start justify-between gap-3 ${
                  issueDisplayMode === 'compact'
                    ? 'bg-amber-500/20 border-amber-400/70 shadow-md'
                    : 'bg-white/5 hover:bg-white/10 border-white/10'
                }`}
              >
                <div>
                  <div className="flex items-center space-x-2 mb-1">
                    <span className="text-xs font-extrabold text-white">심플 한줄 가이드 모드</span>
                    <span className="text-[10px] font-bold px-2 py-0.2 rounded-full bg-amber-500/25 text-amber-300">
                      숙고·판단 유도
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-400 leading-relaxed">
                    복붙용 본문과 상세 모달을 숨기고, 어느 위치에 어떤 이슈가 의심되는지만 한 줄짜리 긴 카드 목록으로 압축 노출합니다.
                  </p>
                </div>
                <div className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                  issueDisplayMode === 'compact' ? 'bg-amber-500 border-amber-400 text-white' : 'border-white/25'
                }`}>
                  {issueDisplayMode === 'compact' && <Check className="w-3 h-3" />}
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 전체화면 다크 글래스모피즘 이미지 뷰어 */}
      {zoomImage && (
        <div
          onClick={() => setZoomImage(null)}
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/85 backdrop-blur-md p-4 md:p-10 cursor-zoom-out animate-fast-fade"
        >
          <button
            type="button"
            className="absolute top-6 right-6 p-2.5 bg-white/10 hover:bg-white/20 text-white rounded-full transition-all"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={zoomImage}
            alt="Zoomed Preview"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-full object-contain rounded-2xl shadow-[0_30px_60px_rgba(0,0,0,0.8)] cursor-default"
          />
        </div>
      )}
    </div>
  );
};