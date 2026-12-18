/* eslint-disable */
(function () {
  if (window.__qaInspectorExit) {
    window.__qaInspectorExit();
    return;
  }

  var detectedOrigin = (function () {
    try {
      if (document.currentScript && document.currentScript.src) {
        return new URL(document.currentScript.src).origin;
      }
      var scripts = document.querySelectorAll('script[src*="qa-inspector.js"]');
      if (scripts.length > 0) {
        return new URL(scripts[scripts.length - 1].src).origin;
      }
    } catch (e) {}
    try {
      return window.__QA_BASE_ORIGIN || localStorage.getItem('__qa_base_origin') || '';
    } catch (e) {
      return window.__QA_BASE_ORIGIN || '';
    }
  })();

  var isUltra = (function () {
    try {
      var src = (document.currentScript && document.currentScript.src) || '';
      if (!src) {
        var scs = document.querySelectorAll('script[src*="qa-inspector.js"]');
        if (scs.length > 0) src = scs[scs.length - 1].src;
      }
      if (src) {
        var k = new URL(src).searchParams.get('k') || '';
        if (btoa(k) === 'b3BlbmRvb3I=') return true;
      }
    } catch (e) {}
    return false;
  })();
  var secretBuf = '';

  var isCoarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  function vw() {
    return (document.documentElement && document.documentElement.clientWidth) || window.innerWidth;
  }
  function num(v) {
    return Math.round((parseFloat(v) || 0) * 10) / 10;
  }
  function esc(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function fmtW(w) {
    var n = parseInt(w, 10);
    if (w === 'bold' || n >= 700)
      return '<span style="background:rgba(250,204,21,0.22);color:#fde047!important;border:1px solid rgba(250,204,21,0.55);padding:0 5px;border-radius:4px;font-weight:800;">볼드(' + esc(w) + ')</span>';
    if (n === 600)
      return '<span style="background:rgba(250,204,21,0.18);color:#fde047!important;border:1px solid rgba(250,204,21,0.45);padding:0 5px;border-radius:4px;font-weight:800;">세미볼드(600)</span>';
    if (n === 500)
      return '<b style="color:#bae6fd!important;font-weight:800;">미디엄(500)</b>';
    if (n > 0 && n <= 350)
      return '<span style="color:#94a3b8!important;font-weight:700;">얇음(' + n + ')</span>';
    return '<span style="color:#cbd5e1!important;font-weight:700;">일반(' + (n || esc(w)) + ')</span>';
  }

  var mode = 'ui',
    guides = true,
    vRef = false,
    vRefCenter = true,
    vRefX = num(vw() / 2),
    locked = false,
    hudLeft = false,
    guardClick = isCoarse,
    curEl = null,
    curFrame = null,
    boundDocs = [],
    draggingRef = false,
    snipActive = false,
    recActive = false,
    recStream = null,
    recCtrl = null;

  var qaOrigin = detectedOrigin.replace(/\/+$/, ''),
    panelOpen = false,
    bridgeFrame = null,
    bridgePopup = null,
    bridgeReady = false,
    divisions = [],
    projects = [],
    selectedProjId = (function () {
      try {
        return localStorage.getItem('__qa_base_proj_id') || '';
      } catch (e) {
        return '';
      }
    })(),
    auditHint = '',
    useVisualScan = false,
    auditing = false,
    auditProgress = 0,
    auditTimer = null,
    auditWatchdog = null,
    auditStartedAt = 0,
    progEls = null,
    auditStatus = '',
    auditError = '',
    auditScreenTitle = '',
    auditRefs = [],
    auditItems = [],
    auditByEl = new Map(),
    domTargetMap = new Map(),
    chatOpen = false,
    chatLoading = false,
    chatAttachEl = true,
    chatMessages = [],
    chatDraft = '',
    chatError = '',
    closeChatProjDrop = null,
    activeChatSelWrap = null;

  var T_CTRL = { BUTTON: 1, INPUT: 1, SELECT: 1, TEXTAREA: 1, A: 1, SUMMARY: 1 };
  var T_TEXT = { H1: 1, H2: 1, H3: 1, H4: 1, H5: 1, H6: 1, P: 1, SPAN: 1, LABEL: 1, LI: 1, TD: 1, TH: 1, STRONG: 1, EM: 1, SMALL: 1, B: 1 };
  var T_MEDIA = { IMG: 1, SVG: 1, CANVAS: 1, VIDEO: 1, PICTURE: 1 };
  var T_SKIP = { HTML: 1, HEAD: 1, BODY: 1, SCRIPT: 1, STYLE: 1, LINK: 1, META: 1, NOSCRIPT: 1, BR: 1, WBR: 1, TITLE: 1, PATH: 1, G: 1, DEFS: 1, CLIPPATH: 1, STOP: 1, LINEARGRADIENT: 1, RADIALGRADIENT: 1, CIRCLE: 1, RECT: 1, POLYGON: 1, POLYLINE: 1, LINE: 1, USE: 1, SYMBOL: 1 };

  var host = document.createElement('div');
  host.id = '__qa_inspector_root';
  host.style.cssText = 'all:initial;display:block;position:fixed;inset:0;z-index:2147483647;pointer-events:none;';
  document.documentElement.appendChild(host);
  var root = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host;

  var cineStyle = document.createElement('style');
  cineStyle.textContent =
    '.qa-cine-scroll{scrollbar-width:thin;scrollbar-color:rgba(148,163,184,0.32) transparent;}' +
    '.qa-cine-scroll::-webkit-scrollbar{width:5px;height:5px;}' +
    '.qa-cine-scroll::-webkit-scrollbar-track{background:rgba(255,255,255,0.03);border-radius:999px;margin:4px 0;}' +
    '.qa-cine-scroll::-webkit-scrollbar-thumb{background:rgba(148,163,184,0.32);border-radius:999px;transition:background 0.2s;}' +
    '.qa-cine-scroll::-webkit-scrollbar-thumb:hover{background:rgba(248,113,113,0.75);}' +
    '.qa-proj-btn{transition:border-color 0.18s,background 0.18s,box-shadow 0.18s;}' +
    '.qa-proj-btn:hover:not(:disabled){border-color:rgba(125,211,252,0.45)!important;background:rgba(30,41,59,0.95)!important;}' +
    '.qa-proj-opt{transition:background 0.14s,border-color 0.14s;}' +
    '.qa-proj-opt:hover{background:rgba(255,255,255,0.09)!important;}' +
    '@keyframes qaDropIn{0%{opacity:0;transform:translateY(-4px) scale(0.98);}100%{opacity:1;transform:translateY(0) scale(1);}}' +
    '@keyframes qaCineShimmer{0%{background-position:200% 0;}100%{background-position:-200% 0;}}';
  root.appendChild(cineStyle);
  var closeProjDrop = null,
    activeSelWrap = null;

  function mk(css, p) {
    var d = document.createElement('div');
    d.style.cssText = css;
    (p || root).appendChild(d);
    return d;
  }

  var errLayer = mk('position:fixed;inset:0;pointer-events:none;');
  var mBox = mk('position:fixed;box-sizing:border-box;border-style:solid;border-color:rgba(249,115,22,0.3);display:none;pointer-events:none;');
  var pBox = mk('position:fixed;box-sizing:border-box;border-style:solid;border-color:rgba(34,197,94,0.34);background:rgba(56,189,248,0.14);outline:1.5px solid #38bdf8;display:none;pointer-events:none;');
  var gT = mk('position:fixed;left:0;right:0;height:0;border-top:1px dashed rgba(56,189,248,0.65);display:none;pointer-events:none;');
  var gB = mk('position:fixed;left:0;right:0;height:0;border-top:1px dashed rgba(56,189,248,0.65);display:none;pointer-events:none;');
  var gL = mk('position:fixed;top:0;bottom:0;width:0;border-left:1px dashed rgba(56,189,248,0.75);display:none;pointer-events:none;');
  var gR = mk('position:fixed;top:0;bottom:0;width:0;border-left:1px dashed rgba(56,189,248,0.75);display:none;pointer-events:none;');
  var gM = mk('position:fixed;left:0;right:0;height:0;border-top:1px dashed rgba(244,63,94,0.92);display:none;pointer-events:none;');
  var gVM = mk('position:fixed;top:0;bottom:0;width:0;border-left:1px dashed rgba(244,63,94,0.92);display:none;pointer-events:none;');
  var refLine = mk('position:fixed;top:0;bottom:0;width:0;border-left:1.5px solid rgba(250,204,21,0.95);box-shadow:0 0 6px rgba(250,204,21,0.45);display:none;pointer-events:none;');
  var refHandle = mk('position:fixed;top:10px;transform:translateX(-50%);pointer-events:auto;cursor:ew-resize;display:none;background:rgba(15,23,42,0.96);color:#fde047;border:1.5px solid #facc15;padding:3px 10px;border-radius:999px;font-family:-apple-system,BlinkMacSystemFont,"Malgun Gothic",sans-serif;font-size:11px;font-weight:800;white-space:nowrap;box-shadow:0 6px 18px rgba(0,0,0,0.5);user-select:none;-webkit-user-select:none;');
  var tip = mk('position:fixed;display:none;pointer-events:none;box-sizing:border-box;background:rgba(15,23,42,0.97);color:#ffffff;padding:10px 13px;border-radius:12px;font-family:-apple-system,BlinkMacSystemFont,"Malgun Gothic",sans-serif;font-size:12px;line-height:1.6;box-shadow:0 18px 40px rgba(0,0,0,0.55);border:1px solid rgba(255,255,255,0.22);backdrop-filter:blur(10px);max-width:450px;white-space:nowrap;');
  var hud = mk('position:fixed;top:12px;right:12px;pointer-events:auto;box-sizing:border-box;display:flex;flex-wrap:wrap;justify-content:flex-end;align-items:center;gap:4px;max-width:calc(100vw - 24px);background:rgba(15,23,42,0.95);color:#ffffff;padding:5px 8px;border-radius:18px;border:1px solid rgba(255,255,255,0.18);box-shadow:0 12px 30px rgba(0,0,0,0.45);backdrop-filter:blur(12px);font-family:-apple-system,BlinkMacSystemFont,"Malgun Gothic",sans-serif;font-size:11px;font-weight:700;user-select:none;-webkit-user-select:none;');
  var panel = mk('position:fixed;top:54px;right:12px;width:340px;max-width:calc(100vw - 24px);pointer-events:auto;display:none;box-sizing:border-box;background:rgba(15,23,42,0.97);color:#ffffff;padding:13px;border-radius:18px;border:1px solid rgba(255,255,255,0.2);box-shadow:0 22px 50px rgba(0,0,0,0.65);backdrop-filter:blur(14px);font-family:-apple-system,BlinkMacSystemFont,"Malgun Gothic",sans-serif;font-size:12px;line-height:1.5;');

  function updateRefLine() {
    if (!vRef) {
      refLine.style.display = 'none';
      refHandle.style.display = 'none';
      return;
    }
    var W = vw();
    if (vRefCenter) vRefX = num(W / 2);
    vRefX = Math.max(0, Math.min(W - 1, num(vRefX)));
    refLine.style.display = 'block';
    refLine.style.left = vRefX + 'px';
    refHandle.style.display = 'block';
    var hx = Math.max(66, Math.min(W - 66, vRefX)),
      hr = hud.getBoundingClientRect();
    refHandle.style.left = hx + 'px';
    refHandle.style.top = (!hudLeft && hr.width && hx + 85 > hr.left ? hr.bottom + 8 : 10) + 'px';
    refHandle.textContent = '┃ 기준 X: ' + vRefX + 'px' + (vRefCenter ? ' (화면중앙)' : '') + ' ↺';
    refHandle.title = '드래그: 이동 | 더블클릭: 화면 정중앙 복귀 | Alt+클릭: 요소 좌·중앙·우 끝선에 맞춤';
  }

  refHandle.onmousedown = function (e) {
    e.preventDefault();
    e.stopPropagation();
    draggingRef = true;
  };
  refHandle.ontouchstart = function (e) {
    e.stopPropagation();
    draggingRef = true;
  };
  refHandle.ondblclick = function (e) {
    e.preventDefault();
    e.stopPropagation();
    vRefCenter = true;
    updateRefLine();
    if (curEl) inspectEl(curEl, curFrame, null, null, false);
  };

  var onWinMove = function (e) {
    if (!draggingRef) return;
    var c = num(vw() / 2);
    vRefCenter = Math.abs(e.clientX - c) <= 4;
    vRefX = vRefCenter ? c : e.clientX;
    updateRefLine();
    if (curEl) inspectEl(curEl, curFrame, null, null, false);
  };
  var onWinTouch = function (e) {
    if (!draggingRef || !e.touches || !e.touches[0]) return;
    var cx = Math.round(e.touches[0].clientX),
      c = num(vw() / 2);
    vRefCenter = Math.abs(cx - c) <= 4;
    vRefX = vRefCenter ? c : cx;
    updateRefLine();
    if (curEl) inspectEl(curEl, curFrame, null, null, false);
  };
  var onWinUp = function () {
    draggingRef = false;
  };
  var onWinDown = function (e) {
    var path = e.composedPath ? e.composedPath() : [];
    if (closeProjDrop && (!activeSelWrap || path.indexOf(activeSelWrap) === -1)) {
      closeProjDrop();
    }
    if (closeChatProjDrop && (!activeChatSelWrap || path.indexOf(activeChatSelWrap) === -1)) {
      closeChatProjDrop();
    }
  };
  window.addEventListener('mousedown', onWinDown, true);
  window.addEventListener('mousemove', onWinMove, true);
  window.addEventListener('touchmove', onWinTouch, { capture: true, passive: true });
  window.addEventListener('mouseup', onWinUp, true);
  window.addEventListener('touchend', onWinUp, true);

  function isFromHud(e) {
    if (!e) return false;
    if (e.target === host || (e.target && e.target.id === '__qa_inspector_root')) return true;
    var p = e.composedPath ? e.composedPath() : [];
    return p.indexOf(host) !== -1;
  }
  function normTarget(t) {
    if (!t || t === host || t.id === '__qa_inspector_root' || (t.closest && t.closest('#__qa_inspector_root'))) return null;
    if (t.namespaceURI === 'http://www.w3.org/2000/svg' && t.tagName.toUpperCase() !== 'SVG' && t.closest) {
      t = t.closest('svg') || t;
    }
    return t;
  }
  function toHex(c) {
    if (!c || c === 'transparent' || c === 'rgba(0, 0, 0, 0)') return '투명';
    var m = c.match(/\d+(\.\d+)?/g);
    if (!m || m.length < 3) return c;
    var h =
      '#' +
      [0, 1, 2]
        .map(function (i) {
          return ('0' + Math.round(Number(m[i])).toString(16)).slice(-2);
        })
        .join('')
        .toUpperCase();
    return m[3] && Number(m[3]) < 1 ? h + '(' + Math.round(Number(m[3]) * 100) + '%)' : h;
  }

  function getTargets() {
    var list = [{ doc: document, frame: null }];
    var ifs = document.getElementsByTagName('iframe');
    for (var i = 0; i < ifs.length; i++) {
      try {
        if (ifs[i] === bridgeFrame) continue;
        var d = ifs[i].contentDocument;
        if (d && d.body) list.push({ doc: d, frame: ifs[i] });
      } catch (e) {}
    }
    return list;
  }

  function applyOutlines() {
    var list = getTargets();
    for (var k = 0; k < list.length; k++) {
      var doc = list[k].doc;
      bindDoc(doc, list[k].frame);
      var els = doc.getElementsByTagName('*');
      for (var i = 0; i < els.length; i++) {
        var el = els[i];
        if (!el.style) continue;
        var tag = (el.tagName || '').toUpperCase();
        if (T_SKIP[tag]) continue;
        if (el === host || el.id === '__qa_inspector_root' || (el.closest && el.closest('#__qa_inspector_root'))) continue;
        if (el.dataset && el.dataset.qaOrigOl === undefined) {
          el.dataset.qaOrigOl = el.style.getPropertyValue('outline') || '';
          el.dataset.qaOrigOlP = el.style.getPropertyPriority('outline') || '';
        }
        var isErr = auditByEl.has(el);
        var col = '';
        if (isErr) {
          col = '2.5px solid #ef4444';
        } else if (mode !== 'hover') {
          if (T_CTRL[tag]) col = '1px solid rgba(14,165,233,0.85)';
          else if (T_TEXT[tag]) col = '1px solid rgba(244,63,94,0.6)';
          else if (T_MEDIA[tag]) col = '1px solid rgba(245,158,11,0.85)';
          else if (mode === 'all') col = '1px dashed rgba(148,163,184,0.38)';
        }
        if (col) el.style.setProperty('outline', col, 'important');
        else if (el.dataset && el.dataset.qaOrigOl) el.style.setProperty('outline', el.dataset.qaOrigOl, el.dataset.qaOrigOlP || '');
        else el.style.removeProperty('outline');
      }
    }
    renderErrorOverlays();
  }

  function renderErrorOverlays() {
    errLayer.innerHTML = '';
    if (!auditItems.length) return;
    for (var i = 0; i < auditItems.length; i++) {
      var it = auditItems[i];
      if (!it.el || !it.el.getBoundingClientRect || !it.el.isConnected) continue;
      var ox = 0,
        oy = 0;
      if (it.frame) {
        var fr = it.frame.getBoundingClientRect();
        ox = fr.left;
        oy = fr.top;
      }
      var r = it.el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      var left = ox + r.left,
        top = oy + r.top;
      if (top + r.height < -40 || top > window.innerHeight + 40 || left + r.width < -40 || left > window.innerWidth + 40) continue;

      mk(
        'position:fixed;box-sizing:border-box;left:' +
          left +
          'px;top:' +
          top +
          'px;width:' +
          r.width +
          'px;height:' +
          r.height +
          'px;background:rgba(239,68,68,0.12);border:2px solid #ef4444;border-radius:4px;box-shadow:0 0 0 2px rgba(239,68,68,0.22);pointer-events:none;',
        errLayer
      );
      var badgeTop = top >= 24 ? top - 21 : top + r.height + 3;
      var badgeLeft = Math.max(4, Math.min(left, window.innerWidth - 210));
      var badge = mk(
        'position:fixed;left:' +
          badgeLeft +
          'px;top:' +
          badgeTop +
          'px;background:#dc2626;color:#ffffff;padding:2px 7px;border-radius:6px;font-family:-apple-system,BlinkMacSystemFont,"Malgun Gothic",sans-serif;font-size:10px;font-weight:800;line-height:1.35;white-space:nowrap;box-shadow:0 4px 12px rgba(220,38,38,0.45);border:1px solid rgba(255,255,255,0.3);pointer-events:auto;cursor:pointer;',
        errLayer
      );
      badge.textContent = '!' + it.idx + ' ' + (it.badge || it.category || '시안 불일치');
      (function (targetItem) {
        badge.onclick = function (e) {
          e.stopPropagation();
          curEl = targetItem.el;
          curFrame = targetItem.frame;
          locked = true;
          renderHud();
          inspectEl(targetItem.el, targetItem.frame, null, null, false);
        };
      })(it);
    }
  }

  function clearAuditMarkers() {
    auditItems = [];
    auditByEl.clear();
    auditScreenTitle = '';
    auditRefs = [];
    auditStatus = '';
    auditError = '';
    errLayer.innerHTML = '';
    applyOutlines();
    if (curEl) inspectEl(curEl, curFrame, null, null, false);
    renderPanel();
    renderHud();
  }

  function restoreAll() {
    for (var k = 0; k < boundDocs.length; k++) {
      try {
        var doc = boundDocs[k].doc;
        var els = doc.getElementsByTagName('*');
        for (var i = 0; i < els.length; i++) {
          var el = els[i];
          if (el.style && el.dataset && el.dataset.qaOrigOl !== undefined) {
            if (el.dataset.qaOrigOl) el.style.setProperty('outline', el.dataset.qaOrigOl, el.dataset.qaOrigOlP || '');
            else el.style.removeProperty('outline');
            delete el.dataset.qaOrigOl;
            delete el.dataset.qaOrigOlP;
          }
        }
      } catch (e) {}
    }
  }

  function findAuditForEl(el) {
    var cur = el;
    var depth = 0;
    while (cur && depth < 4) {
      if (auditByEl.has(cur)) return auditByEl.get(cur);
      cur = cur.parentElement;
      depth++;
    }
    return null;
  }

  function inspectEl(el, frame, cx, cy, byTouch) {
    if (!el || !el.getBoundingClientRect) return;
    var ox = 0,
      oy = 0;
    if (frame) {
      var fr = frame.getBoundingClientRect();
      ox = fr.left;
      oy = fr.top;
    }
    var r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return;
    var win = (el.ownerDocument && el.ownerDocument.defaultView) || window;
    var cs = win.getComputedStyle(el);
    var pt = num(cs.paddingTop),
      pr = num(cs.paddingRight),
      pb = num(cs.paddingBottom),
      pl = num(cs.paddingLeft);
    var rmt = num(cs.marginTop),
      rmr = num(cs.marginRight),
      rmb = num(cs.marginBottom),
      rml = num(cs.marginLeft);
    var mt = Math.max(0, rmt),
      mr = Math.max(0, rmr),
      mb = Math.max(0, rmb),
      ml = Math.max(0, rml);
    var left = ox + r.left,
      top = oy + r.top,
      w = r.width,
      h = r.height;

    mBox.style.display = 'block';
    mBox.style.left = left - ml + 'px';
    mBox.style.top = top - mt + 'px';
    mBox.style.width = w + ml + mr + 'px';
    mBox.style.height = h + mt + mb + 'px';
    mBox.style.borderWidth = mt + 'px ' + mr + 'px ' + mb + 'px ' + ml + 'px';

    pBox.style.display = 'block';
    pBox.style.left = left + 'px';
    pBox.style.top = top + 'px';
    pBox.style.width = w + 'px';
    pBox.style.height = h + 'px';
    pBox.style.borderWidth = pt + 'px ' + pr + 'px ' + pb + 'px ' + pl + 'px';

    var gd = guides ? 'block' : 'none',
      vd = guides || vRef ? 'block' : 'none';
    gT.style.display = gd;
    gT.style.top = Math.round(top) + 'px';
    gB.style.display = gd;
    gB.style.top = Math.round(top + h - 1) + 'px';
    gL.style.display = vd;
    gL.style.left = Math.round(left) + 'px';
    gR.style.display = vd;
    gR.style.left = Math.round(left + w - 1) + 'px';
    gM.style.display = gd;
    gM.style.top = Math.round(top + h / 2) + 'px';
    gVM.style.display = vRef ? 'block' : 'none';
    gVM.style.left = Math.round(left + w / 2) + 'px';

    var matchedErr = findAuditForEl(el);
    var isMob = window.innerWidth < 640 || !!matchedErr;
    tip.style.whiteSpace = isMob ? 'normal' : 'nowrap';
    tip.style.wordBreak = isMob ? 'keep-all' : 'normal';
    tip.style.maxWidth = window.innerWidth < 640 ? window.innerWidth - 16 + 'px' : '450px';

    var cls = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '';
    if (cls.length > 26) cls = cls.slice(0, 26) + '…';
    var diff = num(Math.abs(pt - pb));
    var diffBadge = diff >= 1 ? ' <span style="color:#fde047!important;font-weight:800;">(상하차 ' + diff + 'px)</span>' : '';
    var lockBadge = locked ? ' <span style="background:#ef4444;color:#ffffff!important;padding:1px 5px;border-radius:4px;font-size:10px;margin-left:4px;">고정됨</span>' : '';

    var errBanner = '';
    if (matchedErr) {
      errBanner =
        '<div style="background:rgba(220,38,38,0.24);border:1px solid rgba(248,113,113,0.65);border-radius:8px;padding:6px 9px;margin-bottom:7px;white-space:normal;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:2px;">' +
        '<span style="color:#fca5a5!important;font-weight:800;font-size:11px;">🚨 !' +
        matchedErr.idx +
        ' ' +
        esc(matchedErr.badge || matchedErr.category || '시안 불일치') +
        '</span>' +
        (matchedErr.sourceRef ? '<span style="color:#fecaca!important;font-size:10px;font-weight:700;">' + esc(matchedErr.sourceRef) + '</span>' : '') +
        '</div>' +
        '<div style="font-size:11px;color:#ffffff!important;font-weight:700;">기준: <span style="color:#fde047!important;">' +
        esc(matchedErr.expected || '-') +
        '</span> ➔ 실제: <span style="color:#fca5a5!important;">' +
        esc(matchedErr.actual || '-') +
        '</span></div>' +
        (matchedErr.summary ? '<div style="font-size:11px;color:#e2e8f0!important;margin-top:2px;">' + esc(matchedErr.summary) + '</div>' : '') +
        '</div>';
    }

    var vRefRow = '';
    if (vRef) {
      var dL = num(left - vRefX),
        dC = num(left + w / 2 - vRefX),
        dR = num(left + w - vRefX);
      var fmtD = function (v) {
        return Math.abs(v) <= 0.5
          ? '<b style="color:#4ade80!important;font-weight:800;">0px(일치)</b>'
          : '<b style="color:#ffffff!important;font-weight:700;">' + (v > 0 ? '+' + v : v) + 'px</b>';
      };
      vRefRow =
        '<div style="color:#f8fafc!important;border-top:1px dashed rgba(250,204,21,0.32);margin-top:4px;padding-top:4px;"><span style="color:#facc15!important;font-weight:800;">세로기준(' +
        vRefX +
        'px):</span> <span style="color:#cbd5e1!important;">좌</span> ' +
        fmtD(dL) +
        ' <span style="color:#cbd5e1!important;">· 중앙</span> ' +
        fmtD(dC) +
        ' <span style="color:#cbd5e1!important;">· 우</span> ' +
        fmtD(dR) +
        '</div>';
    }

    tip.innerHTML =
      errBanner +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;border-bottom:1px solid rgba(255,255,255,0.16);padding-bottom:5px;margin-bottom:5px;color:#ffffff!important;"><span style="color:#38bdf8!important;font-weight:800;">&lt;' +
      esc(el.tagName.toLowerCase()) +
      '&gt;<span style="color:#cbd5e1!important;font-weight:600;">' +
      esc(cls) +
      '</span>' +
      lockBadge +
      '</span><span style="color:#fde047!important;font-weight:800;">' +
      num(w) +
      ' × ' +
      num(h) +
      'px</span></div>' +
      '<div style="color:#f8fafc!important;"><span style="color:#94a3b8!important;font-weight:700;">폰트:</span> <b style="color:#ffffff!important;font-weight:800;">' +
      esc(cs.fontSize) +
      '</b> <span style="color:#64748b!important;">/</span> ' +
      fmtW(cs.fontWeight) +
      ' <span style="color:#cbd5e1!important;">· 행간</span> <b style="color:#ffffff!important;font-weight:700;">' +
      esc(cs.lineHeight) +
      '</b> <span style="color:#cbd5e1!important;">·</span> <b style="color:#7dd3fc!important;font-weight:700;">' +
      esc(toHex(cs.color)) +
      '</b></div>' +
      '<div style="color:#f8fafc!important;"><span style="color:#4ade80!important;font-weight:700;">패딩:</span> <b style="color:#ffffff!important;font-weight:800;">' +
      pt +
      ' ' +
      pr +
      ' ' +
      pb +
      ' ' +
      pl +
      'px</b>' +
      diffBadge +
      '</div>' +
      '<div style="color:#f8fafc!important;"><span style="color:#fb923c!important;font-weight:700;">마진:</span> <b style="color:#ffffff!important;font-weight:800;">' +
      rmt +
      ' ' +
      rmr +
      ' ' +
      rmb +
      ' ' +
      rml +
      'px</b> <span style="color:#cbd5e1!important;">· 곡률:</span> <b style="color:#ffffff!important;font-weight:700;">' +
      esc(cs.borderRadius) +
      '</b> <span style="color:#cbd5e1!important;">· 배경:</span> <b style="color:#e2e8f0!important;font-weight:700;">' +
      esc(toHex(cs.backgroundColor)) +
      '</b></div>' +
      vRefRow;

    tip.style.display = 'block';
    var tw = tip.offsetWidth || 300,
      th = tip.offsetHeight || 120,
      tx,
      ty;
    if (byTouch || window.innerWidth < 640) {
      var py = cy !== null ? oy + cy : top + h / 2;
      tx = Math.max(8, Math.min(left, window.innerWidth - tw - 8));
      ty = py > window.innerHeight * 0.52 ? Math.max(8, cy !== null ? oy + cy - th - 34 : top - th - 12) : Math.min(window.innerHeight - th - 8, cy !== null ? oy + cy + 32 : top + h + 12);
    } else {
      tx = cx !== null ? ox + cx + 16 : left;
      ty = cy !== null ? oy + cy + 18 : top + h + 10;
      if (tx + tw > window.innerWidth - 10) tx = Math.max(8, window.innerWidth - tw - 12);
      if (ty + th > window.innerHeight - 10) ty = Math.max(8, cy !== null ? oy + cy - th - 14 : top - th - 10);
    }
    tip.style.left = tx + 'px';
    tip.style.top = ty + 'px';
  }

  function snapRefToEl(el, frame, clientX) {
    var ox = frame ? frame.getBoundingClientRect().left : 0,
      vx = ox + clientX;
    if (el && el.getBoundingClientRect) {
      var r = el.getBoundingClientRect(),
        eL = ox + r.left,
        eC = eL + r.width / 2,
        eR = eL + r.width,
        dL = Math.abs(vx - eL),
        dC = Math.abs(vx - eC),
        dR = Math.abs(vx - eR),
        m = Math.min(dL, dC, dR);
      if (m <= 24) vx = m === dL ? eL : m === dC ? eC : eR;
    }
    vRefCenter = false;
    vRefX = num(vx);
    updateRefLine();
  }

  function bindDoc(doc, frame) {
    for (var i = 0; i < boundDocs.length; i++) {
      if (boundDocs[i].doc === doc) return;
    }
  var onMove = function (e) {
      if (draggingRef || locked || snipActive || (recActive && !recShowInspect) || isFromHud(e)) return;
      var t = normTarget(e.target);
      if (!t) return;
      curEl = t;
      curFrame = frame;
      inspectEl(t, frame, e.clientX, e.clientY, false);
    };
    var onTouch = function (e) {
      if (draggingRef || locked || snipActive || (recActive && !recShowInspect) || isFromHud(e) || !e.touches || e.touches.length !== 1) return;
      var tc = e.touches[0];
      var t = doc.elementFromPoint(tc.clientX, tc.clientY);
      var tf = frame;
      if (t && t.tagName === 'IFRAME') {
        try {
          var ifr = t.getBoundingClientRect();
          var sub = t.contentDocument && t.contentDocument.elementFromPoint(tc.clientX - ifr.left, tc.clientY - ifr.top);
          if (sub) {
            tf = t;
            t = sub;
          }
        } catch (err) {}
      }
      t = normTarget(t);
      if (!t) return;
      if (guardClick && t.blur && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) t.blur();
      curEl = t;
      curFrame = tf;
      inspectEl(t, tf, tc.clientX, tc.clientY, true);
    };
    var onClick = function (e) {
      if (snipActive || recActive || isFromHud(e)) return;
      if (vRef && e.altKey) {
        e.preventDefault();
        e.stopPropagation();
        snapRefToEl(normTarget(e.target), frame, e.clientX);
        if (curEl) inspectEl(curEl, curFrame, e.clientX, e.clientY, false);
        return;
      }
      if (!guardClick) return;
      e.preventDefault();
      e.stopPropagation();
      var t = normTarget(e.target);
      if (t && !locked) {
        if (t.blur && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) t.blur();
        curEl = t;
        curFrame = frame;
        inspectEl(t, frame, e.clientX, e.clientY, true);
      }
    };
    var onKey = function (e) {
      if (snipActive) return;
      if (e.altKey && e.code === 'KeyR') {
        e.preventDefault();
        e.stopPropagation();
        if (recActive) {
          if (recCtrl && recCtrl.phase === 'recording') recCtrl.stop();
          else if (recCtrl && recCtrl.phase === 'selecting') recCtrl.closeModal();
        } else {
          startRecordFlow();
        }
        return;
      }
      if (recActive) {
        var recAe = doc.activeElement;
        var recTyping = recAe && (recAe.tagName === 'INPUT' || recAe.tagName === 'TEXTAREA' || recAe.isContentEditable);
        if (recShowInspect && ((e.code === 'Backquote' && !recTyping) || (e.altKey && e.code === 'KeyZ'))) {
          e.preventDefault();
          locked = !locked;
          if (curEl) inspectEl(curEl, curFrame, null, null, false);
        }
        return;
      }
      if (e.altKey && e.code === 'KeyS') {
        e.preventDefault();
        e.stopPropagation();
        startSnipCapture();
        return;
      }
      if (isFromHud(e)) return;
      var ae = doc.activeElement;
      var typing = ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.isContentEditable);
      if (!isUltra && !typing && !e.ctrlKey && !e.altKey && !e.metaKey && e.key && e.key.length === 1) {
        secretBuf = (secretBuf + e.key.toLowerCase()).slice(-8);
        try {
          if (btoa(secretBuf) === 'b3BlbmRvb3I=') {
            isUltra = true;
            secretBuf = '';
            renderHud();
            return;
          }
        } catch (err) {}
      }
      if ((e.code === 'Backquote' && !typing) || (e.altKey && e.code === 'KeyZ')) {
        e.preventDefault();
        locked = !locked;
        renderHud();
        if (curEl) inspectEl(curEl, curFrame, null, null, false);
        if (chatOpen) syncChatContextChip();
      } else if (!typing && e.altKey && e.code === 'KeyV') {
        e.preventDefault();
        vRef = !vRef;
        updateRefLine();
        renderHud();
        if (curEl) inspectEl(curEl, curFrame, null, null, false);
      } else if (e.key === 'Escape') {
        if (chatZoomModal) {
          e.preventDefault();
          closeChatZoom();
        } else if (closeChatProjDrop) {
          e.preventDefault();
          closeChatProjDrop();
        } else if (closeProjDrop) {
          e.preventDefault();
          closeProjDrop();
        } else if (chatOpen) {
          chatOpen = false;
          renderChatUI();
        } else if (panelOpen) {
          panelOpen = false;
          renderPanel();
          renderHud();
        } else if (locked) {
          locked = false;
          renderHud();
          if (curEl) inspectEl(curEl, curFrame, null, null, false);
        } else {
          exitAll();
        }
      }
    };
    doc.addEventListener('mousemove', onMove, true);
    doc.addEventListener('touchstart', onTouch, { capture: true, passive: true });
    doc.addEventListener('touchmove', onTouch, { capture: true, passive: true });
    doc.addEventListener('click', onClick, true);
    doc.addEventListener('keydown', onKey, true);
    boundDocs.push({ doc: doc, onMove: onMove, onTouch: onTouch, onClick: onClick, onKey: onKey });
  }

  var onScroll = function () {
    updateRefLine();
    renderErrorOverlays();
    if (curEl) inspectEl(curEl, curFrame, null, null, false);
  };
  window.addEventListener('scroll', onScroll, true);
  window.addEventListener('resize', onScroll, true);

  function getBridgeWindow() {
    if (bridgePopup && !bridgePopup.closed) return bridgePopup;
    if (bridgeFrame && bridgeFrame.contentWindow) return bridgeFrame.contentWindow;
    return null;
  }

  function postToBridge(payload) {
    var target = getBridgeWindow();
    if (target) {
      target.postMessage(payload, '*');
      return true;
    }
    return false;
  }

  function ensureBridge(allowPopupFallback) {
    if (!isUltra || !qaOrigin) return;
    if (bridgeReady && getBridgeWindow()) {
      if (!projects.length) {
        postToBridge({ type: 'QA_BRIDGE_LOAD_PROJECTS', reqId: 'init' });
      }
      return;
    }

    if (!bridgeFrame) {
      var ifr = document.createElement('iframe');
      ifr.src = qaOrigin + '/?inspector-bridge=1';
      ifr.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;border:0;left:-9999px;top:-9999px;';
      root.appendChild(ifr);
      bridgeFrame = ifr;

      setTimeout(function () {
        if (!bridgeReady && (panelOpen || chatOpen)) {
          var cspMsg = '이 사이트의 보안 정책(CSP)이 배경 연결을 차단했습니다. [보안우회 연결] 버튼을 한 번 눌러주세요.';
          if (panelOpen) {
            auditError = cspMsg;
            renderPanel();
          }
          if (chatOpen) {
            chatError = cspMsg;
            renderChatUI();
          }
        }
      }, 2400);
    }

    if (allowPopupFallback && !bridgeReady) {
      bridgePopup = window.open(
        qaOrigin + '/?inspector-bridge=1&popup=1',
        'qa_base_inspector_bridge',
        'width=360,height=230,left=60,top=60'
      );
      auditError = '';
      auditStatus = 'QA-BASE 브릿지 창 연결 중...';
      renderPanel();
    }
  }

  var onBridgeMessage = function (e) {
    var msg = e.data;
    if (!msg || typeof msg !== 'object' || !msg.type) return;

    if (msg.type === 'QA_BRIDGE_READY') {
      bridgeReady = true;
      auditError = '';
      chatError = '';
      auditStatus = '프로젝트 목록 동기화 중...';
      renderPanel();
      if (chatOpen) renderChatUI();
      postToBridge({ type: 'QA_BRIDGE_LOAD_PROJECTS', reqId: 'init' });
    } else if (msg.type === 'QA_BRIDGE_PROJECTS') {
      bridgeReady = true;
      divisions = msg.divisions || [];
      projects = msg.projects || [];
      auditStatus = '';
      chatError = '';
      if (!selectedProjId || !projects.some(function (p) { return p.id === selectedProjId; })) {
        var withDocs = projects.find(function (p) { return (p.pageCount || 0) > 0; });
        selectedProjId = (withDocs || projects[0] || {}).id || '';
      }
      renderPanel();
      if (chatOpen) renderChatUI();
}   else if (msg.type === 'QA_BRIDGE_PROGRESS') {
      auditStatus = msg.text || '시안과 대조 중...';
      if (auditing) {
        auditProgress = Math.max(auditProgress, 30);
        if (progEls) syncAuditProgressUI();
        else renderPanel();
      } else {
        renderPanel();
      }
    } else if (msg.type === 'QA_BRIDGE_AUDIT_RESULT') {
      auditProgress = 100;
      auditStatus = '검수 완료!';
      if (progEls) syncAuditProgressUI();
      stopAuditProgress();
      auditing = false;
      auditStatus = '';
      auditError = '';
      var res = msg.result || {};
      auditScreenTitle = res.screenTitle || '시안 대조 완료';
      auditRefs = res.matchedRefs || [];
      var rawList = Array.isArray(res.mismatches) ? res.mismatches : [];

      auditItems = [];
      auditByEl.clear();
      for (var i = 0; i < rawList.length; i++) {
        var m = rawList[i];
        var target = domTargetMap.get(Number(m.id));
        if (!target || !target.el) continue;
        var item = {
          idx: auditItems.length + 1,
          id: Number(m.id),
          el: target.el,
          frame: target.frame,
          category: m.category || 'UI 불일치',
          severity: m.severity || 'Minor',
          badge: m.badge || m.category || '시안 불일치',
          expected: m.expected || '-',
          actual: m.actual || '-',
          summary: m.summary || '',
          sourceRef: m.sourceRef || ''
        };
        auditItems.push(item);
        if (!auditByEl.has(target.el)) {
          auditByEl.set(target.el, item);
        }
      }

      if (auditItems.length > 0) {
        mode = 'hover';
      }
      applyOutlines();
      renderHud();
      renderPanel();
    } else if (msg.type === 'QA_BRIDGE_ERROR') {
      stopAuditProgress();
      auditing = false;
      auditStatus = '';
      auditError = msg.error || '시안 대조 중 오류가 발생했습니다.';
      renderPanel();
    } else if (msg.type === 'QA_BRIDGE_CHAT_RESULT') {
      chatLoading = false;
      chatError = '';
      chatMessages.push({
        role: 'assistant',
        content: msg.answer || '(응답 내용이 없습니다)',
        references: Array.isArray(msg.references) ? msg.references : []
      });
      renderChatUI(true);
    } else if (msg.type === 'QA_BRIDGE_CHAT_ERROR') {
      chatLoading = false;
      chatMessages.push({
        role: 'assistant',
        content: '오류: ' + (msg.error || '답변을 가져오지 못했습니다.'),
        isError: true
      });
      renderChatUI(true);
    }
  };
  window.addEventListener('message', onBridgeMessage);

var auditIconTargets = [];

  function hasDirectText(el) {
    for (var i = 0; i < el.childNodes.length; i++) {
      var n = el.childNodes[i];
      if (n.nodeType === 3 && n.nodeValue && n.nodeValue.trim().length > 0) return true;
    }
    return false;
  }

  function findPrimaryTextChild(rootEl, targetTxt, win) {
    if (!rootEl || !rootEl.querySelectorAll || !targetTxt) return null;
    var best = null;
    var nodes = rootEl.querySelectorAll('*');
    for (var i = 0; i < nodes.length; i++) {
      var nd = nodes[i];
      var ncs = win.getComputedStyle(nd);
      if (ncs.display === 'none' || ncs.visibility === 'hidden' || parseFloat(ncs.opacity) === 0) continue;
      var nt = String(nd.innerText || nd.textContent || '').replace(/\s+/g, ' ').trim();
      if (nt === targetTxt) best = nd;
    }
    return best;
  }

  function getRenderedTextRect(rootEl, doc, win) {
    try {
      if (!doc || !doc.createRange || !doc.createTreeWalker) return null;
      var walker = doc.createTreeWalker(rootEl, 4, null, false);
      var minT = 99999, maxB = -99999, minL = 99999, maxR = -99999, hit = false;
      var node;
      while ((node = walker.nextNode())) {
        if (!node.nodeValue || !node.nodeValue.trim()) continue;
        var p = node.parentElement;
        if (p) {
          var pcs = win.getComputedStyle(p);
          if (pcs.display === 'none' || pcs.visibility === 'hidden' || parseFloat(pcs.opacity) === 0) continue;
        }
        var rng = doc.createRange();
        rng.selectNodeContents(node);
        var rr = rng.getBoundingClientRect();
        if (rr && rr.width > 0 && rr.height > 0) {
          if (rr.top < minT) minT = rr.top;
          if (rr.bottom > maxB) maxB = rr.bottom;
          if (rr.left < minL) minL = rr.left;
          if (rr.right > maxR) maxR = rr.right;
          hit = true;
        }
      }
      return hit ? { top: minT, bottom: maxB, left: minL, right: maxR, height: maxB - minT } : null;
    } catch (e) {
      return null;
    }
  }

  function getMatchedPlaceholderRules(el, doc) {
    var out = {};
    if (!el || !el.matches || !doc || !doc.styleSheets) return out;
    var sheets = doc.styleSheets;
    for (var s = 0; s < sheets.length; s++) {
      var rules;
      try {
        rules = sheets[s].cssRules || sheets[s].rules;
      } catch (e) {
        continue;
      }
      if (!rules) continue;
      for (var r = 0; r < rules.length; r++) {
        var rule = rules[r];
        var sel = rule && rule.selectorText;
        if (!sel || sel.indexOf('placeholder') === -1) continue;
        var parts = sel.split(',');
        for (var p = 0; p < parts.length; p++) {
          var sp = parts[p].trim();
          if (!/::?-webkit-input-placeholder$|::placeholder$/i.test(sp)) continue;
          var base = sp.replace(/::?-webkit-input-placeholder$|::placeholder$/gi, '').trim() || '*';
          try {
            if (el.matches(base)) {
              var st = rule.style;
              var props = ['fontSize', 'fontWeight', 'lineHeight', 'paddingTop', 'paddingBottom', 'marginTop', 'marginBottom', 'top', 'bottom', 'position', 'transform', 'verticalAlign'];
              for (var k = 0; k < props.length; k++) {
                var pk = props[k];
                if (st[pk]) out[pk] = st[pk];
              }
            }
          } catch (e2) {}
        }
      }
    }
    return out;
  }

  function extractCssUrl(val) {
    if (!val || val === 'none') return '';
    var m = /url\(\s*(?:"([^"]+)"|'([^']+)'|([^)]+))\s*\)/i.exec(val);
    return ((m && (m[1] || m[2] || m[3])) || '').trim();
  }

  function getElemOrPseudoUrl(el, win, cs) {
    var baseCs = cs || win.getComputedStyle(el);
    var u = extractCssUrl(baseCs.backgroundImage) || extractCssUrl(baseCs.webkitMaskImage || baseCs.maskImage);
    if (u) return u;
    var pseudos = ['::before', '::after'];
    for (var i = 0; i < pseudos.length; i++) {
      try {
        var pcs = win.getComputedStyle(el, pseudos[i]);
        if (pcs && pcs.content && pcs.content !== 'none') {
          var pu = extractCssUrl(pcs.backgroundImage) || extractCssUrl(pcs.webkitMaskImage || pcs.maskImage);
          if (pu) return pu;
        }
      } catch (e) {}
    }
    return '';
  }

  function getEffectiveBg(el, win) {
    var cur = el;
    while (cur && cur.nodeType === 1) {
      var bg = win.getComputedStyle(cur).backgroundColor;
      if (bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)') {
        var hex = toHex(bg);
        if (hex !== '투명') return hex.replace(/\(\d+%\)$/, '');
      }
      cur = cur.parentElement;
    }
    return '#FFFFFF';
  }

  function findVisibleChildIcon(rootEl, win) {
    if (!rootEl || !rootEl.querySelectorAll) return null;
    var nodes = rootEl.querySelectorAll('svg, img, i, span, em');
    for (var i = 0; i < nodes.length; i++) {
      var nd = nodes[i];
      var ncs = win.getComputedStyle(nd);
      if (ncs.display === 'none' || ncs.visibility === 'hidden' || parseFloat(ncs.opacity) === 0) continue;
      var nr = nd.getBoundingClientRect();
      if (nr.width < 3 || nr.height < 3) continue;
      var nTag = (nd.tagName || '').toUpperCase();
      if (nTag === 'SVG' || nTag === 'IMG') return { el: nd, bgUrl: '' };
      var u = getElemOrPseudoUrl(nd, win, ncs);
      if (u) return { el: nd, bgUrl: u };
    }
    return null;
  }

function extractIconClue(el, visualEl, bgUrl) {
    var tokens = [];
    var targets = [el];
    if (visualEl && visualEl !== el) targets.push(visualEl);
    if (el.parentElement && el.parentElement.tagName !== 'BODY') {
      var pr = el.parentElement.getBoundingClientRect();
      if (pr.width <= 96 && pr.height <= 96) targets.push(el.parentElement);
    }
    var noiseRe = /^(w|h|p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr|top|bottom|left|right|inset|flex|inline|block|grid|items|justify|content|text|bg|border|rounded|cursor|transition|duration|hover|focus|active|opacity|z|shrink|grow|absolute|relative|fixed|lucide|svg|icon|btn|button)(-|$)/i;
    for (var i = 0; i < targets.length; i++) {
      var nd = targets[i];
      if (!nd || !nd.getAttribute) continue;
      var attrs = ['aria-label', 'title', 'alt', 'data-testid', 'data-icon', 'name'];
      for (var a = 0; a < attrs.length; a++) {
        var av = (nd.getAttribute(attrs[a]) || '').trim();
        if (av && av.length <= 40 && tokens.indexOf(av) === -1) tokens.push(av);
      }
      var cls = (nd.getAttribute('class') || '').trim();
      if (cls) {
        var parts = cls.split(/\s+/);
        for (var c = 0; c < parts.length; c++) {
          var p = parts[c];
          if (p.length >= 3 && p.length <= 38 && !noiseRe.test(p) && tokens.indexOf(p) === -1) {
            tokens.push(p);
          }
        }
      }
      var src = nd.getAttribute('src') || '';
      if (src && src.indexOf('data:') !== 0) {
        var fn = src.split('?')[0].split('/').pop();
        if (fn && tokens.indexOf(fn) === -1) tokens.push(fn);
      }
      if ((nd.tagName || '').toUpperCase() === 'SVG' && nd.querySelector) {
        var useEl = nd.querySelector('use');
        var href = useEl && (useEl.getAttribute('href') || useEl.getAttribute('xlink:href'));
        if (href && tokens.indexOf(href) === -1) tokens.push(href);
      }
    }
    if (bgUrl && bgUrl.indexOf('data:') !== 0) {
      var bfn = bgUrl.split('?')[0].split('/').pop();
      if (bfn && tokens.indexOf(bfn) === -1) tokens.push(bfn);
    }
    return tokens.slice(0, 4).join('/');
  }

  function drawSvgDirectlyToCanvas(ctx, svgEl, dx, dy, dw, dh, win) {
    try {
      if (typeof Path2D === 'undefined' || !svgEl || !svgEl.querySelectorAll) return false;
      var vr = svgEl.getBoundingClientRect();
      if (!vr.width || !vr.height) return false;
      var shapes = svgEl.querySelectorAll('path, line, circle, ellipse, rect, polyline, polygon, use');
      if (!shapes.length) return false;
      var rootColor = win.getComputedStyle(svgEl).color || '#334155';
      var drawn = false;

      var renderShapeNode = function (sh, refNode) {
        var ocs = win.getComputedStyle(refNode || sh);
        if (ocs.display === 'none' || ocs.visibility === 'hidden' || parseFloat(ocs.opacity) === 0) return;
        var sTag = (sh.tagName || '').toUpperCase();
        var ctm = (refNode || sh).getScreenCTM && (refNode || sh).getScreenCTM();
        if (!ctm) return;

        var p2d = null;
        if (sTag === 'PATH') {
          var dAttr = sh.getAttribute('d');
          if (!dAttr) return;
          p2d = new Path2D(dAttr);
        } else if (sTag === 'LINE') {
          p2d = new Path2D();
          p2d.moveTo(parseFloat(sh.getAttribute('x1')) || 0, parseFloat(sh.getAttribute('y1')) || 0);
          p2d.lineTo(parseFloat(sh.getAttribute('x2')) || 0, parseFloat(sh.getAttribute('y2')) || 0);
        } else if (sTag === 'CIRCLE') {
          var cr = parseFloat(sh.getAttribute('r')) || 0;
          if (cr <= 0) return;
          p2d = new Path2D();
          p2d.arc(parseFloat(sh.getAttribute('cx')) || 0, parseFloat(sh.getAttribute('cy')) || 0, cr, 0, Math.PI * 2);
        } else if (sTag === 'ELLIPSE') {
          var rx = parseFloat(sh.getAttribute('rx')) || 0;
          var ry = parseFloat(sh.getAttribute('ry')) || 0;
          if (rx <= 0 || ry <= 0) return;
          p2d = new Path2D();
          p2d.ellipse(parseFloat(sh.getAttribute('cx')) || 0, parseFloat(sh.getAttribute('cy')) || 0, rx, ry, 0, 0, Math.PI * 2);
        } else if (sTag === 'RECT') {
          var rw = parseFloat(sh.getAttribute('width')) || 0;
          var rh = parseFloat(sh.getAttribute('height')) || 0;
          if (rw <= 0 || rh <= 0) return;
          p2d = new Path2D();
          p2d.rect(parseFloat(sh.getAttribute('x')) || 0, parseFloat(sh.getAttribute('y')) || 0, rw, rh);
        } else if (sTag === 'POLYLINE' || sTag === 'POLYGON') {
          var pts = (sh.getAttribute('points') || '').trim().split(/[\s,]+/);
          if (pts.length < 4) return;
          p2d = new Path2D();
          p2d.moveTo(parseFloat(pts[0]) || 0, parseFloat(pts[1]) || 0);
          for (var pi = 2; pi < pts.length - 1; pi += 2) {
            p2d.lineTo(parseFloat(pts[pi]) || 0, parseFloat(pts[pi + 1]) || 0);
          }
          if (sTag === 'POLYGON') p2d.closePath();
        }
        if (!p2d) return;

        var fillVal = ocs.fill || sh.getAttribute('fill') || '';
        var strokeVal = ocs.stroke || sh.getAttribute('stroke') || '';
        if (fillVal === 'currentColor') fillVal = rootColor;
        if (strokeVal === 'currentColor') strokeVal = rootColor;

        var hasFill =
          sTag !== 'LINE' &&
          fillVal &&
          fillVal !== 'none' &&
          fillVal !== 'transparent' &&
          fillVal !== 'rgba(0, 0, 0, 0)' &&
          fillVal.indexOf('url(') === -1;
        var hasStroke =
          strokeVal &&
          strokeVal !== 'none' &&
          strokeVal !== 'transparent' &&
          strokeVal !== 'rgba(0, 0, 0, 0)' &&
          strokeVal.indexOf('url(') === -1;
        if (!hasFill && !hasStroke) return;

        ctx.save();
        ctx.beginPath();
        ctx.rect(dx - 2, dy - 2, dw + 4, dh + 4);
        ctx.clip();
        ctx.translate(dx, dy);
        ctx.scale(dw / vr.width, dh / vr.height);
        ctx.translate(-vr.left, -vr.top);
        ctx.transform(ctm.a, ctm.b, ctm.c, ctm.d, ctm.e, ctm.f);

        if (hasFill) {
          ctx.fillStyle = fillVal;
          ctx.fill(p2d, ocs.fillRule === 'evenodd' ? 'evenodd' : 'nonzero');
          drawn = true;
        }
        if (hasStroke) {
          ctx.strokeStyle = strokeVal;
          ctx.lineWidth = parseFloat(ocs.strokeWidth || sh.getAttribute('stroke-width')) || 1.6;
          ctx.lineCap = ocs.strokeLinecap || 'round';
          ctx.lineJoin = ocs.strokeLinejoin || 'round';
          ctx.stroke(p2d);
          drawn = true;
        }
        ctx.restore();
      };

      for (var i = 0; i < shapes.length; i++) {
        var node = shapes[i];
        if ((node.tagName || '').toUpperCase() === 'USE') {
          var href = node.getAttribute('href') || node.getAttribute('xlink:href') || '';
          if (href.charAt(0) === '#' && svgEl.ownerDocument) {
            var sym = svgEl.ownerDocument.getElementById(href.slice(1));
            if (sym && sym.querySelectorAll) {
              var subShapes = sym.querySelectorAll('path, line, circle, ellipse, rect, polyline, polygon');
              for (var si = 0; si < subShapes.length; si++) renderShapeNode(subShapes[si], node);
            }
          }
        } else {
          renderShapeNode(node, node);
        }
      }
      return drawn;
    } catch (e) {
      return false;
    }
  }

  function classifyEyePixelsFromRect(ctx, sx, sy, sw, sh) {
    try {
      var img = ctx.getImageData(sx + 2, sy + 2, sw - 4, sh - 4);
      var d = img.data,
        W = img.width,
        H = img.height;
      var bgR = d[0],
        bgG = d[1],
        bgB = d[2];
      var minX = W,
        minY = H,
        maxX = -1,
        maxY = -1,
        ink = 0;
      for (var y = 0; y < H; y++) {
        for (var x = 0; x < W; x++) {
          var idx = (y * W + x) * 4;
          var dist = Math.max(Math.abs(d[idx] - bgR), Math.abs(d[idx + 1] - bgG), Math.abs(d[idx + 2] - bgB));
          if (dist > 22) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
            ink++;
          }
        }
      }
      var iw = maxX - minX + 1,
        ih = maxY - minY + 1;
      if (ink < 14 || iw < 10 || ih < 6) return '';
      var zx = Math.max(2, Math.floor(iw * 0.22));
      var zy = Math.max(2, Math.floor(ih * 0.24));
      var tl = 0,
        br = 0,
        tr = 0,
        bl = 0;
      for (var yy = minY; yy <= maxY; yy++) {
        for (var xx = minX; xx <= maxX; xx++) {
          var ii = (yy * W + xx) * 4;
          if (Math.max(Math.abs(d[ii] - bgR), Math.abs(d[ii + 1] - bgG), Math.abs(d[ii + 2] - bgB)) <= 22) continue;
          if (xx <= minX + zx && yy <= minY + zy) tl++;
          if (xx >= maxX - zx && yy >= maxY - zy) br++;
          if (xx >= maxX - zx && yy <= minY + zy) tr++;
          if (xx <= minX + zx && yy >= maxY - zy) bl++;
        }
      }
      var diag1 = tl >= 2 && br >= 2;
      var diag2 = tr >= 2 && bl >= 2;
      if (diag1 && diag2) return 'X_삭제아이콘';
      if (diag1 || diag2 || ih / iw >= 0.8) return '사선그어진_가림눈(eye-off)';
      return '사선없는_일반열린눈(eye-open)';
    } catch (e) {
      return '';
    }
  }

  function detectPwEyeStateAndBuildSheetSync(targets, includeSheet) {
    var eyeStates = {};
    if (!targets || !targets.length) return { eyeStates: eyeStates, dataUrl: '' };

    var list = includeSheet
      ? targets.slice(0, 24)
      : targets.filter(function (t) { return t.shortTag === 'PW눈'; });
    if (!list.length) return { eyeStates: eyeStates, dataUrl: '' };

    var cols = Math.min(4, list.length);
    var rows = Math.ceil(list.length / cols);
    var cellW = 132,
      cellH = 92,
      pad = 8;
    var cv = document.createElement('canvas');
    cv.width = cols * cellW + pad * 2;
    cv.height = rows * cellH + pad * 2;
    var ctx = cv.getContext('2d');
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, cv.width, cv.height);
    var drawnAny = false;

    for (var idx = 0; idx < list.length; idx++) {
      var it = list[idx];
      var col = idx % cols;
      var row = Math.floor(idx / cols);
      var x0 = pad + col * cellW;
      var y0 = pad + row * cellH;

      ctx.fillStyle = '#1e293b';
      ctx.fillRect(x0 + 2, y0 + 2, cellW - 4, cellH - 4);
      ctx.fillStyle = it.shortTag === 'PW눈' ? '#fca5a5' : '#fde047';
      ctx.font = 'bold 12px -apple-system,BlinkMacSystemFont,"Malgun Gothic",sans-serif';
      ctx.fillText('#' + it.id + (it.shortTag ? ' [' + it.shortTag + ']' : ''), x0 + 7, y0 + 16);

      var stageX = x0 + 6,
        stageY = y0 + 22,
        stageW = cellW - 12,
        stageH = cellH - 28;
      ctx.fillStyle = it.effBg || '#FFFFFF';
      ctx.fillRect(stageX, stageY, stageW, stageH);
      ctx.strokeStyle = 'rgba(148,163,184,0.45)';
      ctx.lineWidth = 1;
      ctx.strokeRect(stageX, stageY, stageW, stageH);

      var vEl = it.visualEl;
      var win = (vEl && vEl.ownerDocument && vEl.ownerDocument.defaultView) || window;
      var vr = vEl && vEl.getBoundingClientRect ? vEl.getBoundingClientRect() : { width: 24, height: 24 };
      var ratio = (vr.width || 24) / Math.max(1, vr.height || 24);
      var drawH = 44,
        drawW = Math.min(stageW - 14, Math.max(20, Math.round(drawH * ratio)));
      if (drawW === stageW - 14) drawH = Math.max(18, Math.round(drawW / Math.max(0.2, ratio)));
      var dx = Math.round(stageX + (stageW - drawW) / 2);
      var dy = Math.round(stageY + (stageH - drawH) / 2);

      var tileDrawn = false;
      var vTag = vEl && vEl.tagName ? vEl.tagName.toUpperCase() : '';
      if (vTag === 'SVG') {
        tileDrawn = drawSvgDirectlyToCanvas(ctx, vEl, dx, dy, drawW, drawH, win);
      } else if (vTag === 'IMG' && vEl.complete && vEl.naturalWidth > 0) {
        try {
          var tc = document.createElement('canvas');
          tc.width = 16;
          tc.height = 16;
          tc.getContext('2d').drawImage(vEl, 0, 0, 16, 16);
          tc.toDataURL();
          ctx.drawImage(vEl, dx, dy, drawW, drawH);
          tileDrawn = true;
        } catch (e) {}
      }
      if (tileDrawn) drawnAny = true;

      if (it.shortTag === 'PW눈') {
        var clue = (it.clue || '').toLowerCase();
        var stateLbl = '';
        if (/eye[-_]?off|eye[-_]?slash|visibility[-_]?off|ico[-_]?hide|pw[-_]?hide|eye[-_]?close|blind/.test(clue)) {
          stateLbl = '사선그어진_가림눈(eye-off)';
        } else if (/eye[-_]?open|ico[-_]?show|pw[-_]?show|visibility(?!_off)/.test(clue)) {
          stateLbl = '사선없는_일반열린눈(eye-open)';
        } else if (tileDrawn) {
          stateLbl = classifyEyePixelsFromRect(ctx, stageX, stageY, stageW, stageH);
        }
        if (stateLbl) eyeStates[it.id] = stateLbl;
      }
    }

    var outUrl = '';
    if (includeSheet && drawnAny) {
      try {
        outUrl = cv.toDataURL('image/png');
      } catch (e) {
        outUrl = '';
      }
    }
    return { eyeStates: eyeStates, dataUrl: outUrl };
  }

  function extractDomElementsForAudit() {
    domTargetMap.clear();
    auditIconTargets = [];
    var list = getTargets();
    var candidates = [];
    var winH = window.innerHeight || 900;
    var winW = vw() || 1440;

    for (var k = 0; k < list.length; k++) {
      var doc = list[k].doc;
      var frame = list[k].frame;
      var ox = 0,
        oy = 0;
      if (frame) {
        var fr = frame.getBoundingClientRect();
        ox = fr.left;
        oy = fr.top;
      }
      var win = doc.defaultView || window;
      var els = doc.getElementsByTagName('*');

      for (var i = 0; i < els.length; i++) {
        var el = els[i];
        if (!el.tagName) continue;
        var tag = el.tagName.toUpperCase();
        if (T_SKIP[tag] || tag === 'IFRAME') continue;
        if (el === host || el.id === '__qa_inspector_root' || (el.closest && el.closest('#__qa_inspector_root'))) continue;

        var cs = win.getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) continue;

        var r = el.getBoundingClientRect();
        if (r.width < 4 || r.height < 4) continue;

        var vLeft = Math.round(ox + r.left);
        var vTop = Math.round(oy + r.top);
        var w = num(r.width);
        var h = num(r.height);
        if (vLeft + w < 0 || vLeft > winW + 40) continue;

        var scrollX = 0,
          scrollY = 0,
          isFixed = false,
          anc = el;
        while (anc && anc.nodeType === 1) {
          var acs = win.getComputedStyle(anc);
          if (acs.position === 'fixed') {
            isFixed = true;
            break;
          }
          if (anc !== el && anc !== doc.body && anc !== doc.documentElement) {
            if (anc.scrollTop) scrollY += anc.scrollTop;
            if (anc.scrollLeft) scrollX += anc.scrollLeft;
          }
          anc = anc.parentElement;
        }
        if (!isFixed) {
          scrollX += win.pageXOffset || doc.documentElement.scrollLeft || 0;
          scrollY += win.pageYOffset || doc.documentElement.scrollTop || 0;
        }
        var left = num(vLeft + scrollX);
        var top = num(vTop + scrollY);
        if (top + h < -200 || top > 30000) continue;

        var role = (el.getAttribute && el.getAttribute('role')) || '';
        var isCtrl = !!T_CTRL[tag] || role === 'button' || role === 'tab' || role === 'checkbox' || role === 'switch';
        var directTxt = hasDirectText(el);
        var rawInnerTxt = String(el.innerText || '').replace(/\s+/g, ' ').trim();
        var isLeafText = !!T_TEXT[tag] && el.children.length <= 1 && rawInnerTxt.length > 0 && rawInnerTxt.length <= 140;
        var selfBgUrl = getElemOrPseudoUrl(el, win, cs);
        var isCssIcon = !!selfBgUrl && w <= 110 && h <= 110 && rawInnerTxt.length === 0;
        var isIcon = ((tag === 'SVG' || tag === 'IMG') && w <= 140 && h <= 140) || isCssIcon;

        if (!isCtrl && !directTxt && !isLeafText && !isIcon) continue;

        if (!isCtrl && isIcon && el.closest) {
          var hostBtn = el.closest('button, a, [role="button"]');
          if (hostBtn && hostBtn !== el) {
            var hbr = hostBtn.getBoundingClientRect();
            if (hbr.width <= 96 && hbr.height <= 96) continue;
          }
        }

        if (!isCtrl && !isIcon && rawInnerTxt && el.closest) {
          var hostCtrl = el.closest('button, a, [role="button"]');
          if (hostCtrl && hostCtrl !== el) {
            var hostTxt = String(hostCtrl.innerText || hostCtrl.textContent || '').replace(/\s+/g, ' ').trim();
            if (hostTxt === rawInnerTxt) continue;
          }
        }

        var textVal = '';
        var stateArr = [];
        var visualEl = null;
        var visualBgUrl = '';
        var inpKind = '';
        var isPhActive = false;

        if (tag === 'INPUT' || tag === 'TEXTAREA') {
          var inpType = (el.getAttribute('type') || 'text').toLowerCase();
          inpKind = inpType;
          stateArr.push('type=' + inpType + (inpType === 'password' ? '(현재마스킹숨김상태)' : ''));
          if (el.value) {
            textVal = inpType === 'password' ? '••••••(입력됨)' : String(el.value).trim();
            stateArr.push('값입력됨');
          } else if (el.placeholder) {
            textVal = '[플레이스홀더] ' + String(el.placeholder).trim();
            isPhActive = true;
          }
          if (inpType === 'checkbox' || inpType === 'radio') {
            stateArr.push(el.checked ? '체크됨' : '미체크');
          }
        } else if (tag === 'SELECT') {
          inpKind = 'select';
          var opt = el.options && el.options[el.selectedIndex];
          textVal = opt ? String(opt.text || '').trim() : '';
        } else if (isIcon) {
          visualEl = el;
          visualBgUrl = selfBgUrl;
          textVal = el.getAttribute('alt') || el.getAttribute('aria-label') || el.getAttribute('title') || '[아이콘]';
        } else {
          textVal = String(el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
          if (isCtrl && !textVal && w <= 96 && h <= 96) {
            var childIc = findVisibleChildIcon(el, win);
            if (childIc) {
              visualEl = childIc.el;
              visualBgUrl = childIc.bgUrl;
            } else if (selfBgUrl) {
              visualEl = el;
              visualBgUrl = selfBgUrl;
            }
            if (visualEl) {
              textVal = '[아이콘버튼]';
            }
          }
        }

        if (!isCtrl && !isIcon && (!textVal || textVal.length > 160)) continue;
        if (el.disabled || el.getAttribute('aria-disabled') === 'true') stateArr.push('disabled');

        if (visualEl) {
          var clue = extractIconClue(el, visualEl, visualBgUrl);
          if (clue) stateArr.push('아이콘단서=' + clue);
        }

        var fontCs = cs;
        var phCs = null;
        if (isPhActive) {
          try {
            phCs = win.getComputedStyle(el, '::placeholder');
          } catch (e) {
            phCs = null;
          }
        } else if (textVal && !isIcon && el.children && el.children.length >= 1) {
          var leafTxtEl = findPrimaryTextChild(el, textVal, win);
          if (leafTxtEl) {
            fontCs = win.getComputedStyle(leafTxtEl);
          }
        }
        var effFs = (phCs && parseFloat(phCs.fontSize) > 0 ? phCs.fontSize : fontCs.fontSize) || cs.fontSize;
        var effFw = (phCs && phCs.fontWeight ? phCs.fontWeight : fontCs.fontWeight) || cs.fontWeight;
        var effColor = toHex((phCs && phCs.color ? phCs.color : fontCs.color) || cs.color);
        if (effColor === '투명') effColor = toHex(fontCs.color);

        var bWidth = num(cs.borderTopWidth);
        var bColor = toHex(cs.borderTopColor);
        var borderStr = bWidth > 0 && bColor !== '투명' ? bWidth + 'px ' + bColor : '';
        var bgHexVal = toHex(cs.backgroundColor);

        var boxX = left,
          boxY = top,
          boxW = w,
          boxH = h,
          boxRadius = cs.borderRadius,
          vBoxTop = r.top,
          vBoxBot = r.bottom,
          wrapBoxEl = null;
        if (
          (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') &&
          inpKind !== 'checkbox' &&
          inpKind !== 'radio' &&
          inpKind !== 'hidden' &&
          (!borderStr || h < 34)
        ) {
          var pWrap = el.parentElement;
          var maxWrapH = tag === 'TEXTAREA' ? 240 : 76;
          for (var wl = 0; wl < 3 && pWrap && pWrap.tagName !== 'FORM' && pWrap.tagName !== 'BODY'; wl++) {
            var pwCs = win.getComputedStyle(pWrap);
            var pwBw = num(pwCs.borderTopWidth) || num(pwCs.borderBottomWidth);
            var pwBc = toHex(pwCs.borderTopColor || pwCs.borderBottomColor);
            var pwBg = toHex(pwCs.backgroundColor);
            var pwRad = parseFloat(pwCs.borderRadius) || 0;
            var pwr = pWrap.getBoundingClientRect();
            if (pwr.height > maxWrapH || pwr.width > Math.max(w + 220, w * 1.65)) break;

            // 상단 라벨이나 하단 에러 문구까지 묶인 상위 form-group 래퍼는 제외
            var hasStackedNode = false;
            var subNodes = pWrap.querySelectorAll('input, select, textarea, label, p, span, div, h1, h2, h3, h4, h5, h6');
            for (var sn = 0; sn < subNodes.length; sn++) {
              var sub = subNodes[sn];
              if (sub === el || sub.contains(el) || el.contains(sub)) continue;
              var subCs = win.getComputedStyle(sub);
              if (subCs.display === 'none' || subCs.visibility === 'hidden' || parseFloat(subCs.opacity) === 0) continue;
              var subTag = (sub.tagName || '').toUpperCase();
              var subR = sub.getBoundingClientRect();
              if (subR.width < 2 || subR.height < 2) continue;
              if (subTag === 'INPUT' || subTag === 'SELECT' || subTag === 'TEXTAREA') {
                var stType = (sub.getAttribute('type') || '').toLowerCase();
                if (stType !== 'hidden' && Math.abs(subR.top - r.top) > 12) {
                  hasStackedNode = true;
                  break;
                }
              } else if (hasDirectText(sub) && (subR.bottom <= r.top + 1 || subR.top >= r.bottom - 1)) {
                hasStackedNode = true;
                break;
              }
            }
            if (hasStackedNode) break;

            var hasPwBorder = pwBw > 0 && pwBc !== '투명';
            var hasPwVisual =
              hasPwBorder ||
              (pwBg !== '투명' && (pwBg !== '#FFFFFF' || pwRad >= 3 || (pwCs.boxShadow && pwCs.boxShadow !== 'none')));

            if (pwr.height >= h && pwr.height >= 26 && pwr.width >= w - 2 && hasPwVisual) {
              wrapBoxEl = pWrap;
              boxX = num(left + (pwr.left - r.left));
              boxY = num(top + (pwr.top - r.top));
              boxW = num(pwr.width);
              boxH = num(pwr.height);
              boxRadius = pwCs.borderRadius;
              vBoxTop = pwr.top;
              vBoxBot = pwr.bottom;
              if (!borderStr && hasPwBorder) borderStr = pwBw + 'px ' + pwBc;
              if (pwBg !== '투명') bgHexVal = pwBg;
              break;
            }
            pWrap = pWrap.parentElement;
          }
        }

        var inPt = num(cs.paddingTop),
          pr2 = num(cs.paddingRight),
          inPb = num(cs.paddingBottom),
          pl = num(cs.paddingLeft);
        var pt = inPt,
          pb = inPb,
          padDiff = num(Math.abs(pt - pb)),
          vShift = 0;
        var vBoxH = vBoxBot - vBoxTop;
        var vBoxCy = (vBoxTop + vBoxBot) / 2;

        if ((tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') && vBoxH >= 24 && inpKind !== 'checkbox' && inpKind !== 'radio') {
          var btPx = num(cs.borderTopWidth),
            bbPx = num(cs.borderBottomWidth);
          var cTop = r.top + btPx + inPt;
          var cBot = r.bottom - bbPx - inPb;
          var phRuleMap = isPhActive ? getMatchedPlaceholderRules(el, doc) : {};
          if (phRuleMap.fontSize && parseFloat(phRuleMap.fontSize) > 0) effFs = phRuleMap.fontSize;
          if (phRuleMap.fontWeight) effFw = phRuleMap.fontWeight;
          var fsPxVal = parseFloat(effFs) || 14;
          var textCy =
            tag === 'TEXTAREA' && vBoxH <= 72
              ? cTop + (parseFloat(fontCs.lineHeight) || fsPxVal * 1.2) / 2
              : (cTop + cBot) / 2;

          if (phCs || isPhActive) {
            var pickPh = function (prop) {
              return phRuleMap[prop] !== undefined ? phRuleMap[prop] : phCs ? phCs[prop] : '';
            };
            var phPtStr = pickPh('paddingTop'),
              phPbStr = pickPh('paddingBottom');
            var phPt = parseFloat(phPtStr) || 0,
              phPb = parseFloat(phPbStr) || 0;
            if ((phRuleMap.paddingTop || phRuleMap.paddingBottom) || (phPt !== inPt || phPb !== inPb)) {
              textCy += (phPt - phPb) / 2;
            }
            var phMt = parseFloat(pickPh('marginTop')) || 0;
            var phMb = parseFloat(pickPh('marginBottom')) || 0;
            if (phMt || phMb) textCy += (phMt - phMb) / 2;
            var phPos = pickPh('position');
            var phTopVal = pickPh('top'),
              phBotVal = pickPh('bottom');
            if ((!phPos || phPos === 'relative') && phTopVal && phTopVal !== 'auto') {
              textCy += parseFloat(phTopVal) || 0;
            } else if ((!phPos || phPos === 'relative') && phBotVal && phBotVal !== 'auto') {
              textCy -= parseFloat(phBotVal) || 0;
            }
            var phTr = pickPh('transform');
            if (phTr && phTr !== 'none') {
              var trYMatch = phTr.match(/translateY\(\s*([+-]?\d+(?:\.\d+)?)px\s*\)/i);
              var tr2Match = phTr.match(/translate\(\s*[^,]+,\s*([+-]?\d+(?:\.\d+)?)px\s*\)/i);
              var tm = phTr.match(/matrix(3d)?\(([^)]+)\)/);
              if (trYMatch) textCy += parseFloat(trYMatch[1]) || 0;
              else if (tr2Match) textCy += parseFloat(tr2Match[1]) || 0;
              else if (tm) {
                var tv = tm[2].split(',');
                var ty = parseFloat(tm[1] === '3d' ? tv[13] : tv[5]);
                if (!isNaN(ty)) textCy += ty;
              }
            }
            var phVa = pickPh('verticalAlign');
            if (phVa === 'top' || phVa === 'text-top' || phVa === 'super') {
              textCy -= Math.max(2, (cBot - cTop - fsPxVal) * 0.35);
            } else if (phVa && /px|%/.test(phVa)) {
              var vaPx = phVa.indexOf('%') !== -1 ? (parseFloat(phVa) / 100) * fsPxVal : parseFloat(phVa);
              if (!isNaN(vaPx)) textCy -= vaPx;
            }
            if (phRuleMap.lineHeight && phRuleMap.lineHeight !== 'normal') {
              var phLh = phRuleMap.lineHeight.indexOf('px') !== -1
                ? parseFloat(phRuleMap.lineHeight)
                : (parseFloat(phRuleMap.lineHeight) || 1.2) * fsPxVal;
              if (phLh > 0 && Math.abs(phLh - (cBot - cTop)) >= 3 && cBot - cTop > fsPxVal + 4) {
                textCy = cTop + phLh / 2;
              }
            }
            var baseInpFs = parseFloat(cs.fontSize) || fsPxVal;
            if (Math.abs(baseInpFs - fsPxVal) >= 2) {
              textCy += (baseInpFs - fsPxVal) * 0.18;
            }
          }

          vShift = num(textCy - vBoxCy);
          pt = num(Math.max(0, textCy - fsPxVal * 0.5 - vBoxTop));
          pb = num(Math.max(0, vBoxBot - (textCy + fsPxVal * 0.5)));
          padDiff = num(Math.abs(vShift) * 2);
        } else if (isCtrl && !visualEl && textVal && vBoxH >= 24) {
          var trRect = getRenderedTextRect(el, doc, win);
          if (trRect && trRect.height >= 6 && trRect.height < vBoxH - 2) {
            pt = num(Math.max(0, trRect.top - vBoxTop));
            pb = num(Math.max(0, vBoxBot - trRect.bottom));
            vShift = num((trRect.top + trRect.bottom) / 2 - vBoxCy);
            padDiff = num(Math.abs(pt - pb));
          }
        }

        var inViewport = vTop + h >= 0 && vTop <= winH;
        candidates.push({
          el: el,
          highlightEl: wrapBoxEl || el,
          frame: frame,
          win: win,
          visualEl: visualEl,
          visualBgUrl: visualBgUrl,
          inpKind: inpKind,
          inViewport: inViewport,
          tag: tag.toLowerCase(),
          text: textVal.slice(0, 120),
          x: left,
          y: top,
          w: w,
          h: h,
          boxX: boxX,
          boxY: boxY,
          boxW: boxW,
          boxH: boxH,
          boxRadius: boxRadius,
          ta: fontCs.textAlign || 'left',
          fs: effFs,
          fw: effFw,
          lh: fontCs.lineHeight,
          color: effColor,
          pad: pt + ' ' + pr2 + ' ' + pb + ' ' + pl,
          padDiff: padDiff,
          vShift: vShift,
          radius: cs.borderRadius,
          bg: bgHexVal,
          border: borderStr,
          state: stateArr.join(',')
        });
      }
    }

    candidates.sort(function (a, b) {
      if (a.inViewport !== b.inViewport) return a.inViewport ? -1 : 1;
      if (Math.abs(a.y - b.y) > 6) return a.y - b.y;
      return a.x - b.x;
    });

    var trimmed = candidates.slice(0, 300);
    trimmed.sort(function (a, b) {
      if (Math.abs(a.y - b.y) > 6) return a.y - b.y;
      return a.x - b.x;
    });

    for (var ti = 0; ti < trimmed.length; ti++) {
      trimmed[ti].assignedId = ti + 1;
    }

    // 인풋 내부 또는 같은 인풋 행 래퍼에 배치된 아이콘(비밀번호 눈 토글 등)을 해당 인풋(#ID)과 정밀 매핑
    for (var ii = 0; ii < trimmed.length; ii++) {
      var ic = trimmed[ii];
      if (!ic.visualEl || ic.w > 96 || ic.h > 96) continue;
      var icCx = ic.x + ic.w / 2;
      var icCy = ic.y + ic.h / 2;
      var bestInp = null;
      var bestDist = 99999;
      for (var ji = 0; ji < trimmed.length; ji++) {
        var inp = trimmed[ji];
        if (!inp.inpKind || inp.inpKind === 'checkbox' || inp.inpKind === 'radio') continue;
        var sharedBox = false;
        var ancBox = inp.el && inp.el.parentElement;
        for (var lvl = 0; lvl < 3 && ancBox && ancBox.tagName !== 'FORM' && ancBox.tagName !== 'BODY'; lvl++) {
          var abr = ancBox.getBoundingClientRect();
          if (abr.height <= 92 && ancBox.contains && ancBox.contains(ic.el)) {
            sharedBox = true;
            break;
          }
          ancBox = ancBox.parentElement;
        }
        var sameRow = Math.abs(icCy - (inp.y + inp.h / 2)) <= Math.max(20, inp.h * 0.65);
        var inRightSpan = icCx >= inp.x - 10 && icCx <= inp.x + Math.max(inp.w + 150, 620);
        if (sharedBox || (sameRow && inRightSpan)) {
          var d = (sharedBox ? 0 : 80) + Math.abs(icCy - (inp.y + inp.h / 2)) * 2 + Math.max(0, icCx - (inp.x + inp.w));
          if (d < bestDist) {
            bestDist = d;
            bestInp = inp;
          }
        }
      }
      var shortTag = '';
      if (bestInp) {
        var cleanInpName = (bestInp.text || '').replace(/^[플레이스홀더]\s*/, '').slice(0, 18);
        var inpAttrHint = (
          (bestInp.el.getAttribute &&
            (bestInp.el.getAttribute('name') || '') +
              ' ' +
              (bestInp.el.getAttribute('id') || '') +
              ' ' +
              (bestInp.el.getAttribute('autocomplete') || '')) ||
          ''
        ).toLowerCase();
        var nearLabelTxt = '';
        for (var li2 = 0; li2 < trimmed.length; li2++) {
          var lb = trimmed[li2];
          if (lb.inpKind || !lb.text) continue;
          if (lb.y <= bestInp.y + 4 && bestInp.y - (lb.y + lb.h) <= 36 && Math.abs(lb.x - bestInp.x) <= 80) {
            nearLabelTxt += ' ' + lb.text;
          }
        }
        var isPwField =
          bestInp.inpKind === 'password' ||
          cleanInpName.indexOf('비밀번호') !== -1 ||
          nearLabelTxt.indexOf('비밀번호') !== -1 ||
          /pass|pwd|pw/.test(inpAttrHint);
        var pwNote =
          bestInp.inpKind === 'password'
            ? '비밀번호인풋(현재마스킹숨김)'
            : isPwField
            ? '비밀번호인풋(현재평문노출:' + bestInp.inpKind + ')'
            : 'type=' + bestInp.inpKind;
        ic.text = ic.text + ' [@인풋#' + bestInp.assignedId + ' ' + (cleanInpName || pwNote) + ']';
        ic.state = (ic.state ? ic.state + ',' : '') + '연결인풋=#' + bestInp.assignedId + '(' + pwNote + ')';
        shortTag = isPwField ? 'PW눈' : '인풋';
      }
      auditIconTargets.push({
        id: ic.assignedId,
        visualEl: ic.visualEl,
        bgUrl: ic.visualBgUrl,
        effBg: getEffectiveBg(ic.visualEl, ic.win || window),
        shortTag: shortTag,
        inViewport: ic.inViewport,
        clue: ic.state || ''
      });
    }

    // 헤더/GNB 아이콘에 밀려 잘리지 않도록 비밀번호 눈(PW눈) → 인풋 아이콘 → 현재 뷰포트 순으로 최우선 배치
    auditIconTargets.sort(function (a, b) {
      var rank = function (t) {
        return t.shortTag === 'PW눈' ? 0 : t.shortTag === '인풋' ? 1 : t.inViewport ? 2 : 3;
      };
      return rank(a) - rank(b) || a.id - b.id;
    });

    var payload = [];
    for (var idx = 0; idx < trimmed.length; idx++) {
      var c = trimmed[idx];
      var id = c.assignedId;
      domTargetMap.set(id, { el: c.highlightEl || c.el, frame: c.frame });
      payload.push({
        id: id,
        tag: c.tag,
        text: c.text,
        x: c.x,
        y: c.y,
        w: c.w,
        h: c.h,
        boxX: c.boxX,
        boxY: c.boxY,
        boxW: c.boxW,
        boxH: c.boxH,
        boxRadius: c.boxRadius,
        ta: c.ta,
        fs: c.fs,
        fw: c.fw,
        lh: c.lh,
        color: c.color,
        pad: c.pad,
        padDiff: c.padDiff,
        vShift: c.vShift || 0,
        radius: c.radius,
        bg: c.bg,
        border: c.border,
        state: c.state
      });
    }
    return payload;
  }

  function stopAuditProgress() {
    if (auditTimer) {
      clearInterval(auditTimer);
      auditTimer = null;
    }
    if (auditWatchdog) {
      clearTimeout(auditWatchdog);
      auditWatchdog = null;
    }
    progEls = null;
  }

  function syncAuditProgressUI() {
    if (!progEls) return;
    var pct = Math.max(4, Math.min(100, Math.round(auditProgress)));
    progEls.pct.textContent = pct + '%';
    progEls.bar.style.width = pct + '%';
    progEls.stage.textContent = auditStatus || '피그마 시안 및 정책 대조 중...';
    var stepsMeta = [
      { start: 0, done: 26 },
      { start: 26, done: 56 },
      { start: 56, done: 100 }
    ];
    for (var i = 0; i < progEls.steps.length; i++) {
      var sm = stepsMeta[i];
      var sEl = progEls.steps[i];
      if (pct >= sm.done) {
        sEl.style.background = 'rgba(16,185,129,0.18)';
        sEl.style.borderColor = 'rgba(52,211,153,0.45)';
        sEl.style.color = '#6ee7b7';
      } else if (pct >= sm.start) {
        sEl.style.background = 'rgba(220,38,38,0.24)';
        sEl.style.borderColor = 'rgba(248,113,113,0.55)';
        sEl.style.color = '#fecaca';
      } else {
        sEl.style.background = 'rgba(255,255,255,0.04)';
        sEl.style.borderColor = 'rgba(255,255,255,0.1)';
        sEl.style.color = '#64748b';
      }
    }
  }

  function startAuditProgress(elCount) {
    stopAuditProgress();
    auditProgress = 14;
    auditStartedAt = Date.now();
    auditStatus = '화면 요소 ' + elCount + '개 실측 완료 · 기준 문서 매칭 중...';
    renderPanel();
    auditTimer = setInterval(function () {
      if (!auditing) {
        stopAuditProgress();
        return;
      }
      var elapsed = (Date.now() - auditStartedAt) / 1000;
      var target = auditProgress;
      if (!useVisualScan) {
        target = 14 + Math.min(80, Math.round(elapsed * 75));
      } else if (elapsed < 2.2) {
        target = 14 + Math.round((elapsed / 2.2) * 20);
      } else if (elapsed < 7.5) {
        target = 34 + Math.round(((elapsed - 2.2) / 5.3) * 36);
      } else {
        target = 70 + Math.min(25, Math.round((1 - Math.exp(-(elapsed - 7.5) / 6.0)) * 26));
      }
      if (target > auditProgress) {
        auditProgress = Math.min(95, target);
      }
      if (auditProgress >= 72) {
        auditStatus = useVisualScan
          ? '시안 이미지 아이콘 대조 결과 병합 및 라벨 조립 중...'
          : 'JS 수학·정렬 공식 검수 결과 조립 중...';
      } else if (auditProgress >= 35) {
        auditStatus = useVisualScan
          ? '1단계 JS 공식 검수 완료 · 피그마 이미지 & 아이콘 타일 정밀 스캔 중...'
          : '피그마 수치와 폰트·볼드·정렬 좌표 수학 공식 대조 중...';
      }
      syncAuditProgressUI();
    }, 160);
  }

  function startDomAudit(forceRefresh) {
    if (auditing) return;
    if (!qaOrigin) {
      auditError = '먼저 QA-BASE 도메인 주소를 저장해 주세요.';
      renderPanel();
      return;
    }
    if (!bridgeReady || !getBridgeWindow()) {
      ensureBridge(true);
      auditError = '브릿지 연결이 완료되면 다시 한 번 [현재 화면 시안 대조]를 눌러주세요.';
      renderPanel();
      return;
    }
    if (!selectedProjId) {
      auditError = '대조할 프로젝트를 선택해 주세요.';
      renderPanel();
      return;
    }

    var elements = extractDomElementsForAudit();
    if (!elements.length) {
      auditError = '화면에서 분석 가능한 UI 요소를 찾지 못했습니다.';
      renderPanel();
      return;
    }

    auditing = true;
    auditError = '';
    startAuditProgress(elements.length);

    auditWatchdog = setTimeout(function () {
      if (!auditing) return;
      stopAuditProgress();
      auditing = false;
      auditStatus = '';
      auditError = '서버 응답 시간이 초과되었습니다(60초). 잠시 후 다시 시도해 주세요.';
      renderPanel();
    }, 62000);

    var iconPack = detectPwEyeStateAndBuildSheetSync(auditIconTargets, useVisualScan);
    var eyeMap = iconPack.eyeStates || {};
    for (var ei = 0; ei < elements.length; ei++) {
      var eShape = eyeMap[elements[ei].id];
      if (eShape) {
        elements[ei].state = (elements[ei].state ? elements[ei].state + ',' : '') + '실측눈아이콘모양=' + eShape;
      }
    }

    postToBridge({
      type: 'QA_BRIDGE_RUN_AUDIT',
      reqId: String(Date.now()),
      projectId: selectedProjId,
      refreshCache: !!forceRefresh,
      useVisualScan: useVisualScan,
      iconSheetDataUrl: iconPack.dataUrl || '',
      hint: auditHint,
      pageMeta: {
        title: document.title || '',
        path: location.pathname || '',
        vw: vw(),
        vh: window.innerHeight || 900
      },
      elements: elements
    });
  }

  function positionPanel() {
    panel.style.display = panelOpen ? 'block' : 'none';
    if (!panelOpen) return;
    var hr = hud.getBoundingClientRect();
    if (hudLeft) {
      panel.style.left = '12px';
      panel.style.right = 'auto';
      panel.style.top = 'auto';
      panel.style.bottom = Math.max(56, window.innerHeight - hr.top + 8) + 'px';
    } else {
      panel.style.right = '12px';
      panel.style.left = 'auto';
      panel.style.bottom = 'auto';
      panel.style.top = Math.max(52, hr.bottom + 8) + 'px';
    }
  }

  function buildIssueJiraText(it) {
    var title = auditScreenTitle || document.title || '검증 화면';
    return (
      '이슈 서머리 : ' +
      (it.summary || title + '에서 ' + it.badge + ' 현상') +
      '\n\n[시안 기준]\n' +
      it.expected +
      (it.sourceRef ? ' (' + it.sourceRef + ')' : '') +
      '\n\n[실제 화면]\n' +
      it.actual
    );
  }

  function renderPanel() {
    positionPanel();
    if (!panelOpen) return;
    panel.innerHTML = '';

    var head = mk('display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;padding-bottom:8px;border-bottom:1px solid rgba(255,255,255,0.14);', panel);
    var hTitle = mk('font-size:13px;font-weight:800;color:#ffffff;display:flex;align-items:center;gap:6px;', head);
    hTitle.innerHTML = '🎯 <span>QA-BASE 시안·기획 대조</span>' + (bridgeReady ? '<span style="font-size:10px;background:rgba(16,185,129,0.2);color:#34d399;border:1px solid rgba(52,211,153,0.4);padding:1px 6px;border-radius:999px;">연결됨</span>' : '');

    var headRight = mk('display:flex;align-items:center;gap:4px;', head);
    if (qaOrigin) {
      var cfgBtn = document.createElement('button');
      cfgBtn.type = 'button';
      cfgBtn.textContent = '도메인변경';
      cfgBtn.style.cssText = 'border:0;background:rgba(255,255,255,0.08);color:#94a3b8;font-size:10px;font-weight:700;padding:3px 7px;border-radius:6px;cursor:pointer;';
      cfgBtn.onclick = function () {
        var next = prompt('QA-BASE 배포 도메인 주소를 입력하세요 (예: https://qa-base.vercel.app)', qaOrigin);
        if (next !== null && next.trim()) {
          qaOrigin = next.trim().replace(/\/+$/, '');
          try { localStorage.setItem('__qa_base_origin', qaOrigin); } catch (e) {}
          if (bridgeFrame) { bridgeFrame.remove(); bridgeFrame = null; }
          bridgeReady = false;
          projects = [];
          ensureBridge(false);
          renderPanel();
        }
      };
      headRight.appendChild(cfgBtn);
    }

    if (!qaOrigin) {
      var box = mk('display:flex;flex-direction:column;gap:8px;', panel);
      var desc = mk('font-size:11px;color:#cbd5e1;', box);
      desc.textContent = '최초 1회 QA-BASE 주소를 입력하면 업로드된 피그마·기획서 목록과 자동 연동됩니다.';
      var inp = document.createElement('input');
      inp.type = 'text';
      inp.placeholder = 'https://여기에-QA-BASE-주소.vercel.app';
      inp.style.cssText = 'width:100%;box-sizing:border-box;background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.2);border-radius:10px;padding:8px 10px;color:#fff;font-size:12px;outline:none;';
      box.appendChild(inp);
      var saveB = document.createElement('button');
      saveB.type = 'button';
      saveB.textContent = '주소 저장 및 연결';
      saveB.style.cssText = 'border:0;background:#2563eb;color:#fff;font-weight:800;font-size:12px;padding:8px;border-radius:10px;cursor:pointer;';
      saveB.onclick = function () {
        var v = (inp.value || '').trim().replace(/\/+$/, '');
        if (!v) return;
        qaOrigin = v;
        try { localStorage.setItem('__qa_base_origin', qaOrigin); } catch (e) {}
        ensureBridge(false);
        renderPanel();
      };
      box.appendChild(saveB);
      return;
    }

    closeProjDrop = null;
    activeSelWrap = null;

    var form = mk('display:flex;flex-direction:column;gap:8px;', panel);
    var selWrap = mk('position:relative;width:100%;', form);
    var divMap = {};
    divisions.forEach(function (d) { divMap[d.id] = d.name; });
    var curProj = null;
    for (var pi = 0; pi < projects.length; pi++) {
      if (projects[pi].id === selectedProjId) {
        curProj = projects[pi];
        break;
      }
    }
    if (!curProj && projects.length > 0) curProj = projects[0];

    var selBtn = document.createElement('button');
    selBtn.type = 'button';
    selBtn.className = 'qa-proj-btn';
    selBtn.disabled = auditing || !projects.length;
    selBtn.style.cssText =
      'width:100%;box-sizing:border-box;display:flex;align-items:center;justify-content:space-between;gap:8px;background:rgba(30,41,59,0.82);border:1px solid rgba(255,255,255,0.18);border-radius:11px;padding:7px 10px;color:#ffffff;font-family:inherit;font-size:12px;font-weight:700;outline:none;cursor:' +
      (auditing ? 'wait' : projects.length ? 'pointer' : 'default') +
      ';text-align:left;box-shadow:inset 0 1px 0 rgba(255,255,255,0.06);';

    var btnLeft = mk('display:flex;align-items:center;gap:6px;min-width:0;flex:1;overflow:hidden;', selBtn);
    if (!projects.length) {
      var emptyLbl = mk('font-size:11.5px;font-weight:700;color:#94a3b8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;', btnLeft);
      emptyLbl.textContent = bridgeReady ? '등록된 프로젝트가 없습니다' : 'QA-BASE 프로젝트 불러오는 중...';
    } else if (curProj) {
      var curDivName = divMap[curProj.divisionId] || '';
      if (curDivName) {
        var divPill = mk('flex-shrink:0;font-size:10px;font-weight:800;color:#7dd3fc;background:rgba(56,189,248,0.15);border:1px solid rgba(56,189,248,0.32);padding:1px 6px;border-radius:6px;max-width:88px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;', btnLeft);
        divPill.textContent = curDivName;
      }
      var projLbl = mk('font-size:12px;font-weight:800;color:#ffffff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;', btnLeft);
      projLbl.textContent = curProj.name;
    }

    var btnRight = mk('display:flex;align-items:center;gap:6px;flex-shrink:0;', selBtn);
    if (curProj) {
      var pCnt = curProj.pageCount || 0;
      var cntPill = mk(
        'font-size:10px;font-weight:800;padding:1px 6px;border-radius:999px;' +
          (pCnt > 0
            ? 'color:#c4b5fd;background:rgba(139,92,246,0.18);border:1px solid rgba(167,139,250,0.32);'
            : 'color:#64748b;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);'),
        btnRight
      );
      cntPill.textContent = pCnt + 'p';
    }
    var chev = mk('display:flex;align-items:center;justify-content:center;color:#94a3b8;transition:transform 0.2s ease;', btnRight);
    chev.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>';
    selWrap.appendChild(selBtn);

    if (projects.length > 0) {
      var dropMenu = mk(
        'display:none;position:absolute;left:0;right:0;z-index:80;box-sizing:border-box;background:rgba(15,23,42,0.98);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);border:1px solid rgba(255,255,255,0.22);border-radius:13px;padding:5px;max-height:230px;overflow-y:auto;box-shadow:0 20px 45px rgba(0,0,0,0.75);animation:qaDropIn 0.16s ease-out;',
        selWrap
      );
      dropMenu.className = 'qa-cine-scroll';

      var groups = [];
      var groupedMap = {};
      divisions.forEach(function (d) {
        groupedMap[d.id] = [];
        groups.push({ id: d.id, name: d.name, items: groupedMap[d.id] });
      });
      var etcItems = [];
      projects.forEach(function (p) {
        if (groupedMap[p.divisionId]) groupedMap[p.divisionId].push(p);
        else etcItems.push(p);
      });
      if (etcItems.length > 0) {
        groups.push({ id: '__etc__', name: divisions.length ? '기타 사업부' : '', items: etcItems });
      }

      var activeOptNode = null;
      groups.forEach(function (g) {
        if (!g.items.length) return;
        if (g.name) {
          var gHead = mk('padding:6px 8px 3px;font-size:10px;font-weight:800;color:#64748b;letter-spacing:0.03em;display:flex;align-items:center;gap:5px;', dropMenu);
          gHead.innerHTML = '<span style="width:4px;height:4px;border-radius:999px;background:#38bdf8;display:inline-block;"></span><span>' + esc(g.name) + '</span>';
        }
        g.items.forEach(function (p) {
          var isSel = p.id === (curProj && curProj.id);
          var optBtn = document.createElement('button');
          optBtn.type = 'button';
          optBtn.className = 'qa-proj-opt';
          optBtn.style.cssText =
            'width:100%;box-sizing:border-box;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 9px;margin-bottom:2px;border-radius:9px;font-family:inherit;cursor:pointer;text-align:left;outline:none;' +
            (isSel
              ? 'background:rgba(37,99,235,0.28);border:1px solid rgba(96,165,250,0.48);color:#ffffff;'
              : 'background:transparent;border:1px solid transparent;color:#cbd5e1;');

          var oLeft = mk('display:flex;align-items:center;gap:7px;min-width:0;flex:1;overflow:hidden;', optBtn);
          var dotCol = (p.pageCount || 0) > 0 ? (isSel ? '#60a5fa' : '#34d399') : '#475569';
          mk('width:6px;height:6px;border-radius:999px;flex-shrink:0;background:' + dotCol + ';', oLeft);
          var oName = mk('font-size:11.5px;font-weight:' + (isSel ? '800' : '700') + ';overflow:hidden;text-overflow:ellipsis;white-space:nowrap;', oLeft);
          oName.textContent = p.name;

          var oRight = mk('display:flex;align-items:center;gap:5px;flex-shrink:0;', optBtn);
          var opCnt = p.pageCount || 0;
          var oBadge = mk(
            'font-size:10px;font-weight:800;padding:1px 6px;border-radius:999px;' +
              (opCnt > 0 ? 'color:#cbd5e1;background:rgba(255,255,255,0.09);' : 'color:#64748b;background:rgba(255,255,255,0.04);'),
            oRight
          );
          oBadge.textContent = opCnt + 'p';
          if (isSel) {
            var chk = mk('font-size:11px;font-weight:900;color:#60a5fa;', oRight);
            chk.textContent = '✓';
            activeOptNode = optBtn;
          }

          optBtn.onclick = function (ev) {
            ev.stopPropagation();
            selectedProjId = p.id;
            try { localStorage.setItem('__qa_base_proj_id', selectedProjId); } catch (e) {}
            if (closeProjDrop) closeProjDrop();
            renderPanel();
          };
          dropMenu.appendChild(optBtn);
        });
      });

      var hideDrop = function () {
        dropMenu.style.display = 'none';
        chev.style.transform = 'rotate(0deg)';
        selBtn.style.borderColor = 'rgba(255,255,255,0.18)';
        selBtn.style.boxShadow = 'inset 0 1px 0 rgba(255,255,255,0.06)';
        closeProjDrop = null;
        activeSelWrap = null;
      };

      selBtn.onclick = function (ev) {
        ev.stopPropagation();
        if (auditing) return;
        var isOpen = dropMenu.style.display === 'block';
        if (isOpen) {
          hideDrop();
        } else {
          var sr = selWrap.getBoundingClientRect();
          var spaceBelow = window.innerHeight - sr.bottom - 16;
          var openUp = spaceBelow < 235 && sr.top > spaceBelow;
          dropMenu.style.top = openUp ? 'auto' : 'calc(100% + 6px)';
          dropMenu.style.bottom = openUp ? 'calc(100% + 6px)' : 'auto';
          dropMenu.style.display = 'block';
          chev.style.transform = 'rotate(180deg)';
          selBtn.style.borderColor = 'rgba(56,189,248,0.6)';
          selBtn.style.boxShadow = '0 0 0 3px rgba(56,189,248,0.15)';
          activeSelWrap = selWrap;
          closeProjDrop = hideDrop;
          if (activeOptNode && activeOptNode.scrollIntoView) {
            activeOptNode.scrollIntoView({ block: 'nearest' });
          }
        }
      };
    }

    var hintInp = document.createElement('input');
    hintInp.type = 'text';
    hintInp.value = auditHint;
    hintInp.placeholder = '화면 힌트 (선택: 예 - 로그인, 상점등록 2단계)';
    hintInp.style.cssText = 'width:100%;box-sizing:border-box;background:rgba(255,255,255,0.07);border:1px solid rgba(255,255,255,0.16);border-radius:10px;padding:7px 10px;color:#ffffff;font-size:11px;outline:none;';
    hintInp.oninput = function () {
      auditHint = hintInp.value;
    };
    hintInp.onkeydown = function (e) {
      e.stopPropagation();
      if (e.key === 'Enter') startDomAudit(false);
    };
  form.appendChild(hintInp);

    var modeBar = mk('display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:3px;border-radius:10px;background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.12);', form);
    [
      { val: false, txt: '⚡ Light Scan', desc: '사전 추출된 폰트·볼드·박스 수치로 2~3초 내 대조' },
      { val: true, txt: '🖼️ Deep Scan', desc: '아이콘 형태 등 피그마 시안 이미지를 직접 열어 정밀 스캔' }
    ].forEach(function (opt) {
      var active = useVisualScan === opt.val;
      var mb = document.createElement('button');
      mb.type = 'button';
      mb.disabled = auditing;
      mb.title = opt.desc;
      mb.textContent = opt.txt;
      mb.style.cssText =
        'border:0;padding:5px 6px;border-radius:7px;font-family:inherit;font-size:10.5px;font-weight:800;cursor:' +
        (auditing ? 'wait' : 'pointer') +
        ';transition:all 0.15s;' +
        (active
          ? 'background:rgba(56,189,248,0.22);color:#7dd3fc;box-shadow:inset 0 0 0 1px rgba(56,189,248,0.45);'
          : 'background:transparent;color:#94a3b8;');
      mb.onclick = function () {
        useVisualScan = opt.val;
        renderPanel();
      };
      modeBar.appendChild(mb);
    });

    var btnRow = mk('display:flex;gap:6px;', form);
    var runBtn = document.createElement('button');
    runBtn.type = 'button';
    runBtn.textContent = auditing ? '대조 중단 (취소)' : '현재 화면 시안 대조';
    runBtn.style.cssText = 'flex:1;border:0;background:' + (auditing ? '#334155' : '#dc2626') + ';color:#ffffff;font-weight:800;font-size:12px;padding:8px 10px;border-radius:10px;cursor:pointer;box-shadow:' + (auditing ? 'none' : '0 6px 16px rgba(220,38,38,0.35)') + ';';
    runBtn.onclick = function () {
      if (auditing) {
        stopAuditProgress();
        auditing = false;
        auditStatus = '';
        renderPanel();
        return;
      }
      startDomAudit(false);
    };
    btnRow.appendChild(runBtn);

    if (!bridgeReady) {
      var popBtn = document.createElement('button');
      popBtn.type = 'button';
      popBtn.textContent = '보안우회 연결';
      popBtn.style.cssText = 'border:1px solid rgba(56,189,248,0.5);background:rgba(2,132,199,0.25);color:#7dd3fc;font-weight:800;font-size:11px;padding:8px 9px;border-radius:10px;cursor:pointer;white-space:nowrap;';
      popBtn.onclick = function () {
        ensureBridge(true);
      };
      btnRow.appendChild(popBtn);
    } else if (auditItems.length > 0) {
      var clrBtn = document.createElement('button');
      clrBtn.type = 'button';
      clrBtn.textContent = '빨간박스 해제';
      clrBtn.style.cssText = 'border:1px solid rgba(255,255,255,0.2);background:rgba(255,255,255,0.08);color:#cbd5e1;font-weight:700;font-size:11px;padding:8px 9px;border-radius:10px;cursor:pointer;white-space:nowrap;';
      clrBtn.onclick = clearAuditMarkers;
      btnRow.appendChild(clrBtn);
    }

  if (auditing) {
      var pBoxWrap = mk('margin-top:10px;padding:11px 12px;border-radius:14px;background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.14);box-shadow:inset 0 1px 0 rgba(255,255,255,0.06);', panel);
      var pTop = mk('display:flex;align-items:center;justify-content:space-between;gap:8px;', pBoxWrap);
      var pTag = mk('font-size:9.5px;font-weight:800;letter-spacing:0.05em;color:#fca5a5;background:rgba(220,38,38,0.22);border:1px solid rgba(248,113,113,0.4);padding:2px 7px;border-radius:999px;', pTop);
      pTag.textContent = 'AI DOM × FIGMA ENGINE';
      var pPct = mk('font-size:16px;font-weight:900;color:#ffffff;font-variant-numeric:tabular-nums;', pTop);
      var pStage = mk('font-size:11px;font-weight:700;color:#e2e8f0;margin:6px 0 8px;white-space:normal;line-height:1.4;', pBoxWrap);
      var pTrack = mk('width:100%;height:7px;border-radius:999px;background:rgba(255,255,255,0.09);overflow:hidden;padding:1px;box-sizing:border-box;', pBoxWrap);
      var pBar = mk('height:100%;width:10%;border-radius:999px;background:linear-gradient(90deg,#dc2626,#f97316,#38bdf8,#dc2626);background-size:200% 100%;animation:qaCineShimmer 2.2s linear infinite;transition:width 0.25s ease-out;', pTrack);
      var pStepsRow = mk('display:grid;grid-template-columns:repeat(3,1fr);gap:4px;margin-top:8px;', pBoxWrap);
      var stepLabels = ['1. DOM 실측', '2. 시안 매칭', '3. 정밀 대조'];
      var stepNodes = [];
      for (var si = 0; si < stepLabels.length; si++) {
        var sn = mk('text-align:center;font-size:9.5px;font-weight:800;padding:3px 4px;border-radius:7px;border:1px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.04);color:#64748b;transition:all 0.2s;', pStepsRow);
        sn.textContent = stepLabels[si];
        stepNodes.push(sn);
      }
      progEls = { pct: pPct, bar: pBar, stage: pStage, steps: stepNodes };
      syncAuditProgressUI();
    } else if (auditStatus) {
      progEls = null;
      var st = mk('margin-top:8px;padding:7px 9px;border-radius:10px;background:rgba(37,99,235,0.2);border:1px solid rgba(96,165,250,0.35);color:#bfdbfe;font-size:11px;font-weight:700;', panel);
      st.textContent = auditStatus;
    } else {
      progEls = null;
    }
    if (auditError) {
      var er = mk('margin-top:8px;padding:7px 9px;border-radius:10px;background:rgba(220,38,38,0.22);border:1px solid rgba(248,113,113,0.45);color:#fecaca;font-size:11px;font-weight:700;white-space:normal;', panel);
      er.textContent = auditError;
    }

    if (!auditing && auditScreenTitle) {
      var resWrap = mk('margin-top:10px;padding-top:9px;border-top:1px solid rgba(255,255,255,0.14);', panel);
      var resHead = mk('display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;', resWrap);
      var refTxt = auditRefs.length
        ? ' · 시안 ' + auditRefs.map(function (r) { return 'p.' + r.pageNum; }).join(', ')
        : '';
      resHead.innerHTML =
        '<span style="font-size:11px;font-weight:800;color:#fde047;">검출 ' +
        auditItems.length +
        '건<span style="color:#94a3b8;font-weight:600;">' +
        esc(refTxt) +
        '</span></span>';

      if (auditItems.length === 0) {
        var ok = mk('padding:10px;border-radius:10px;background:rgba(16,185,129,0.16);border:1px solid rgba(52,211,153,0.35);color:#a7f3d0;font-size:11px;font-weight:700;text-align:center;', resWrap);
        ok.textContent = '시안 및 기획 규격과 일치합니다!';
      } else {
        var listBox = mk('max-height:210px;overflow-y:auto;display:flex;flex-direction:column;gap:5px;padding-right:4px;', resWrap);
        listBox.className = 'qa-cine-scroll';
        auditItems.forEach(function (it) {
          var itemCard = mk('padding:7px 9px;border-radius:10px;background:rgba(255,255,255,0.06);border:1px solid rgba(248,113,113,0.35);cursor:pointer;', listBox);
          var topLine = mk('display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:2px;', itemCard);
          var leftBadge = mk('font-size:11px;font-weight:800;color:#fca5a5;', topLine);
          leftBadge.textContent = '!' + it.idx + ' ' + it.badge;

          var cpBtn = document.createElement('button');
          cpBtn.type = 'button';
          cpBtn.textContent = '복사';
          cpBtn.style.cssText = 'border:0;background:rgba(255,255,255,0.12);color:#e2e8f0;font-size:10px;font-weight:700;padding:2px 6px;border-radius:5px;cursor:pointer;flex-shrink:0;';
          cpBtn.onclick = function (ev) {
            ev.stopPropagation();
            navigator.clipboard.writeText(buildIssueJiraText(it)).then(function () {
              cpBtn.textContent = '완료!';
              setTimeout(function () { cpBtn.textContent = '복사'; }, 1200);
            });
          };
          topLine.appendChild(cpBtn);

          var subLine = mk('font-size:10.5px;color:#cbd5e1;white-space:normal;', itemCard);
          subLine.textContent = '기준 ' + it.expected + ' ➔ 실제 ' + it.actual;

          itemCard.onclick = function () {
            if (it.el && it.el.scrollIntoView) {
              it.el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
            curEl = it.el;
            curFrame = it.frame;
            locked = true;
            renderHud();
            setTimeout(function () {
              renderErrorOverlays();
              inspectEl(it.el, it.frame, null, null, false);
            }, 260);
          };
        });
      }
    }
  }

var snipDom = null,
    snipCssCache = new Map(),
    snipKeyBound = false,
    snipState = null;

  function drawRoundRectPath(ctx, x, y, w, h, r) {
    var rad = Math.max(0, Math.min(r, Math.min(w, h) / 2));
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

function plainWeightLabel(w) {
    var n = parseInt(w, 10);
    if (w === 'bold' || n >= 700) return '볼드(' + w + ')';
    if (n === 600) return '세미볼드(600)';
    if (n === 500) return '미디엄(500)';
    if (n > 0 && n <= 350) return '얇음(' + n + ')';
    return '일반(' + (n || w) + ')';
  }

  function snapshotInspectorOverlays() {
    var snap = {
      outlines: [],
      items: [],
      lockedBox: null,
      vRef: vRef ? vRefX : null,
      vRefCenter: vRefCenter,
      hasLayout: false,
      hasInspect: false,
      hasAny: false
    };
    var W = vw(),
      H = window.innerHeight || 900;

    if (mode !== 'hover') {
      var tList = getTargets();
      for (var tk = 0; tk < tList.length; tk++) {
        var tDoc = tList[tk].doc,
          tFr = tList[tk].frame;
        var fox = tFr ? tFr.getBoundingClientRect().left : 0;
        var foy = tFr ? tFr.getBoundingClientRect().top : 0;
        var tWin = tDoc.defaultView || window;
        var allEls = tDoc.getElementsByTagName('*');
        for (var ei = 0; ei < allEls.length && snap.outlines.length < 650; ei++) {
          var oEl = allEls[ei];
          var oTag = (oEl.tagName || '').toUpperCase();
          if (T_SKIP[oTag] || auditByEl.has(oEl)) continue;
          if (oEl === host || oEl.id === '__qa_inspector_root' || (oEl.closest && oEl.closest('#__qa_inspector_root'))) continue;
          var oCol = '';
          var oDash = false;
          if (T_CTRL[oTag]) oCol = 'rgba(14,165,233,0.85)';
          else if (T_TEXT[oTag]) oCol = 'rgba(244,63,94,0.6)';
          else if (T_MEDIA[oTag]) oCol = 'rgba(245,158,11,0.85)';
          else if (mode === 'all') {
            oCol = 'rgba(148,163,184,0.4)';
            oDash = true;
          }
          if (!oCol) continue;
          var ocs = tWin.getComputedStyle(oEl);
          if (ocs.display === 'none' || ocs.visibility === 'hidden' || parseFloat(ocs.opacity) === 0) continue;
          var or = oEl.getBoundingClientRect();
          if (or.width < 2 || or.height < 2) continue;
          var oxL = fox + or.left,
            oyT = foy + or.top;
          if (oxL + or.width < 0 || oxL > W || oyT + or.height < 0 || oyT > H) continue;
          snap.outlines.push({ x: oxL, y: oyT, w: or.width, h: or.height, col: oCol, dash: oDash });
        }
      }
    }

    for (var i = 0; i < auditItems.length; i++) {
      var it = auditItems[i];
      if (!it.el || !it.el.getBoundingClientRect || !it.el.isConnected) continue;
      var ox = it.frame ? it.frame.getBoundingClientRect().left : 0;
      var oy = it.frame ? it.frame.getBoundingClientRect().top : 0;
      var r = it.el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      snap.items.push({
        x: ox + r.left,
        y: oy + r.top,
        w: r.width,
        h: r.height,
        label: '!' + it.idx + ' ' + (it.badge || it.category || '시안 불일치')
      });
    }

    if (curEl && curEl.getBoundingClientRect && curEl.isConnected && pBox.style.display === 'block') {
      var ox2 = curFrame ? curFrame.getBoundingClientRect().left : 0;
      var oy2 = curFrame ? curFrame.getBoundingClientRect().top : 0;
      var cr = curEl.getBoundingClientRect();
      if (cr.width > 0 || cr.height > 0) {
        var win = (curEl.ownerDocument && curEl.ownerDocument.defaultView) || window;
        var cs = win.getComputedStyle(curEl);
        var tr = tip.style.display === 'block' ? tip.getBoundingClientRect() : null;
        var cls = typeof curEl.className === 'string' && curEl.className.trim()
          ? '.' + curEl.className.trim().split(/\s+/).slice(0, 2).join('.')
          : '';
        if (cls.length > 24) cls = cls.slice(0, 24) + '…';
        var pt = num(cs.paddingTop), pr = num(cs.paddingRight), pb = num(cs.paddingBottom), pl = num(cs.paddingLeft);
        var rmt = num(cs.marginTop), rmr = num(cs.marginRight), rmb = num(cs.marginBottom), rml = num(cs.marginLeft);
        var diff = num(Math.abs(pt - pb));
        var matchedErr = findAuditForEl(curEl);
        var elLeft = ox2 + cr.left,
          elTop = oy2 + cr.top;
        var vRefTxt = '';
        if (vRef) {
          var dL = num(elLeft - vRefX),
            dC = num(elLeft + cr.width / 2 - vRefX),
            dR = num(elLeft + cr.width - vRefX);
          var fD = function (v) { return Math.abs(v) <= 0.5 ? '0px(일치)' : (v > 0 ? '+' + v : v) + 'px'; };
          vRefTxt = '세로기준(' + vRefX + 'px): 좌 ' + fD(dL) + ' · 중앙 ' + fD(dC) + ' · 우 ' + fD(dR);
        }
        snap.lockedBox = {
          x: elLeft,
          y: elTop,
          w: cr.width,
          h: cr.height,
          pt: pt, pr: pr, pb: pb, pl: pl,
          mt: Math.max(0, rmt), mr: Math.max(0, rmr), mb: Math.max(0, rmb), ml: Math.max(0, rml),
          guides: guides,
          vGuide: vRef,
          isLocked: locked,
          tipRect: tr && tr.width > 0 ? { x: tr.left, y: tr.top, w: tr.width, h: tr.height } : null,
          tagTxt: '<' + curEl.tagName.toLowerCase() + '>' + cls,
          sizeTxt: num(cr.width) + ' × ' + num(cr.height) + 'px',
          fontTxt: '폰트: ' + cs.fontSize + ' / ' + plainWeightLabel(cs.fontWeight) + ' · 행간 ' + cs.lineHeight + ' · ' + toHex(cs.color),
          padTxt: '패딩: ' + pt + ' ' + pr + ' ' + pb + ' ' + pl + 'px',
          padDiffTxt: diff >= 1 ? '(상하차 ' + diff + 'px)' : '',
          marginTxt: '마진: ' + rmt + ' ' + rmr + ' ' + rmb + ' ' + rml + 'px · 곡률: ' + cs.borderRadius + ' · 배경: ' + toHex(cs.backgroundColor),
          vRefTxt: vRefTxt,
          errHead: matchedErr ? ('🚨 !' + matchedErr.idx + ' ' + (matchedErr.badge || matchedErr.category || '시안 불일치') + (matchedErr.sourceRef ? ' [' + matchedErr.sourceRef + ']' : '')) : '',
          errSpec: matchedErr ? ('기준: ' + (matchedErr.expected || '-') + '  ➔  실제: ' + (matchedErr.actual || '-')) : '',
          errSum: matchedErr && matchedErr.summary ? matchedErr.summary : ''
        };
      }
    }

    snap.hasLayout = snap.outlines.length > 0;
    snap.hasInspect = snap.items.length > 0 || !!snap.lockedBox || snap.vRef !== null;
    snap.hasAny = snap.hasLayout || snap.hasInspect;
    return snap;
  }

  function paintOverlaySnapshot(ctx, snap, rx, ry, rw, rh, opts) {
    if (!snap || !snap.hasAny) return;
    var showLayout = opts ? opts.showLayout !== false : true;
    var showInspect = opts ? opts.showInspect !== false : true;
    if (!showLayout && !showInspect) return;

    ctx.save();
    ctx.translate(-rx, -ry);

    if (showLayout && snap.outlines && snap.outlines.length > 0) {
      for (var oi = 0; oi < snap.outlines.length; oi++) {
        var ol = snap.outlines[oi];
        if (ol.x + ol.w < rx || ol.x > rx + rw || ol.y + ol.h < ry || ol.y > ry + rh) continue;
        ctx.save();
        if (ol.dash) ctx.setLineDash([3, 3]);
        ctx.strokeStyle = ol.col;
        ctx.lineWidth = 1;
        ctx.strokeRect(ol.x + 0.5, ol.y + 0.5, Math.max(0, ol.w - 1), Math.max(0, ol.h - 1));
        ctx.restore();
      }
    }

    if (showInspect) {
      if (snap.vRef !== null) {
        ctx.save();
        ctx.strokeStyle = 'rgba(250,204,21,0.95)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(snap.vRef, ry);
        ctx.lineTo(snap.vRef, ry + rh);
        ctx.stroke();
        ctx.restore();
      }

      if (snap.lockedBox) {
        var lb = snap.lockedBox;
        if (lb.mt > 0 || lb.mr > 0 || lb.mb > 0 || lb.ml > 0) {
          ctx.fillStyle = 'rgba(249,115,22,0.28)';
          if (lb.mt > 0) ctx.fillRect(lb.x - lb.ml, lb.y - lb.mt, lb.w + lb.ml + lb.mr, lb.mt);
          if (lb.mb > 0) ctx.fillRect(lb.x - lb.ml, lb.y + lb.h, lb.w + lb.ml + lb.mr, lb.mb);
          if (lb.ml > 0) ctx.fillRect(lb.x - lb.ml, lb.y, lb.ml, lb.h);
          if (lb.mr > 0) ctx.fillRect(lb.x + lb.w, lb.y, lb.mr, lb.h);
        }
        if (lb.guides || lb.vGuide) {
          ctx.save();
          ctx.setLineDash([4, 4]);
          ctx.lineWidth = 1;
          ctx.strokeStyle = 'rgba(56,189,248,0.75)';
          ctx.beginPath();
          if (lb.guides) {
            ctx.moveTo(rx, lb.y); ctx.lineTo(rx + rw, lb.y);
            ctx.moveTo(rx, lb.y + lb.h); ctx.lineTo(rx + rw, lb.y + lb.h);
          }
          ctx.moveTo(lb.x, ry); ctx.lineTo(lb.x, ry + rh);
          ctx.moveTo(lb.x + lb.w, ry); ctx.lineTo(lb.x + lb.w, ry + rh);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(244,63,94,0.92)';
          ctx.beginPath();
          if (lb.guides) {
            ctx.moveTo(rx, lb.y + lb.h / 2); ctx.lineTo(rx + rw, lb.y + lb.h / 2);
          }
          if (lb.vGuide) {
            ctx.moveTo(lb.x + lb.w / 2, ry); ctx.lineTo(lb.x + lb.w / 2, ry + rh);
          }
          ctx.stroke();
          ctx.restore();
        }
        ctx.fillStyle = 'rgba(56,189,248,0.14)';
        ctx.fillRect(lb.x, lb.y, lb.w, lb.h);
        ctx.fillStyle = 'rgba(34,197,94,0.34)';
        if (lb.pt > 0) ctx.fillRect(lb.x, lb.y, lb.w, lb.pt);
        if (lb.pb > 0) ctx.fillRect(lb.x, lb.y + lb.h - lb.pb, lb.w, lb.pb);
        if (lb.pl > 0) ctx.fillRect(lb.x, lb.y + lb.pt, lb.pl, Math.max(0, lb.h - lb.pt - lb.pb));
        if (lb.pr > 0) ctx.fillRect(lb.x + lb.w - lb.pr, lb.y + lb.pt, lb.pr, Math.max(0, lb.h - lb.pt - lb.pb));
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(lb.x, lb.y, lb.w, lb.h);
      }

      for (var i = 0; i < snap.items.length; i++) {
        var it = snap.items[i];
        if (it.x + it.w < rx || it.x > rx + rw || it.y + it.h < ry || it.y > ry + rh) continue;
        ctx.fillStyle = 'rgba(239,68,68,0.12)';
        drawRoundRectPath(ctx, it.x, it.y, it.w, it.h, 4);
        ctx.fill();
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.font = '800 10.5px -apple-system,BlinkMacSystemFont,"Malgun Gothic",sans-serif';
        var tw = Math.ceil(ctx.measureText(it.label).width) + 14;
        var bh = 19;
        var bx = Math.max(rx + 3, Math.min(it.x, rx + rw - tw - 3));
        var by = it.y - ry >= 23 ? it.y - 21 : it.y + it.h + 3;
        ctx.fillStyle = '#dc2626';
        drawRoundRectPath(ctx, bx, by, tw, bh, 6);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.textBaseline = 'middle';
        ctx.fillText(it.label, bx + 7, by + bh / 2 + 0.5);
      }

      if (snap.lockedBox && snap.lockedBox.tipRect) {
        var lb2 = snap.lockedBox;
        var tr = lb2.tipRect;
        var elInCrop = lb2.x + lb2.w >= rx && lb2.x <= rx + rw && lb2.y + lb2.h >= ry && lb2.y <= ry + rh;
        var tipInCrop = tr.x + tr.w >= rx && tr.x <= rx + rw && tr.y + tr.h >= ry && tr.y <= ry + rh;

        if (elInCrop || tipInCrop) {
          ctx.font = '700 11.5px -apple-system,BlinkMacSystemFont,"Malgun Gothic",sans-serif';
          var bodyLines = [
            { txt: lb2.fontTxt, extra: '', col: '#f8fafc' },
            { txt: lb2.padTxt, extra: lb2.padDiffTxt, col: '#f8fafc' },
            { txt: lb2.marginTxt, extra: '', col: '#e2e8f0' }
          ];
          if (lb2.vRefTxt) bodyLines.push({ txt: lb2.vRefTxt, extra: '', col: '#fde047' });

          var boxW = 270;
          ctx.font = '800 12px -apple-system,BlinkMacSystemFont,"Malgun Gothic",sans-serif';
          boxW = Math.max(boxW, ctx.measureText(lb2.tagTxt + '   ' + lb2.sizeTxt).width + (lb2.isLocked ? 66 : 28));
          ctx.font = '700 11.5px -apple-system,BlinkMacSystemFont,"Malgun Gothic",sans-serif';
          for (var li = 0; li < bodyLines.length; li++) {
            var fullL = bodyLines[li].txt + (bodyLines[li].extra ? ' ' + bodyLines[li].extra : '');
            boxW = Math.max(boxW, ctx.measureText(fullL).width + 26);
          }
          if (lb2.errHead) {
            boxW = Math.max(boxW, ctx.measureText(lb2.errHead).width + 38);
            boxW = Math.max(boxW, ctx.measureText(lb2.errSpec).width + 38);
          }
          boxW = Math.ceil(Math.min(460, boxW));

          var errBoxH = lb2.errHead ? (lb2.errSum ? 56 : 40) : 0;
          var boxH = 36 + bodyLines.length * 19 + (errBoxH ? errBoxH + 8 : 0);

          var drawX = tr.x,
            drawY = tr.y;
          if (elInCrop && rw >= boxW + 12 && rh >= boxH + 12) {
            drawX = Math.max(rx + 6, Math.min(drawX, rx + rw - boxW - 6));
            drawY = Math.max(ry + 6, Math.min(drawY, ry + rh - boxH - 6));
          }

          ctx.save();
          ctx.shadowColor = 'rgba(0,0,0,0.5)';
          ctx.shadowBlur = 18;
          ctx.fillStyle = 'rgba(15,23,42,0.97)';
          drawRoundRectPath(ctx, drawX, drawY, boxW, boxH, 12);
          ctx.fill();
          ctx.restore();
          ctx.strokeStyle = 'rgba(255,255,255,0.22)';
          ctx.lineWidth = 1;
          drawRoundRectPath(ctx, drawX, drawY, boxW, boxH, 12);
          ctx.stroke();

          var curY = drawY + 11;
          ctx.textBaseline = 'middle';
          if (errBoxH) {
            ctx.fillStyle = 'rgba(220,38,38,0.24)';
            drawRoundRectPath(ctx, drawX + 10, curY - 3, boxW - 20, errBoxH, 8);
            ctx.fill();
            ctx.strokeStyle = 'rgba(248,113,113,0.65)';
            ctx.stroke();
            ctx.font = '800 11px -apple-system,BlinkMacSystemFont,"Malgun Gothic",sans-serif';
            ctx.fillStyle = '#fca5a5';
            ctx.fillText(lb2.errHead, drawX + 17, curY + 9);
            ctx.font = '700 11px -apple-system,BlinkMacSystemFont,"Malgun Gothic",sans-serif';
            ctx.fillStyle = '#fde047';
            ctx.fillText(lb2.errSpec, drawX + 17, curY + 25);
            if (lb2.errSum) {
              ctx.font = '600 10.5px -apple-system,BlinkMacSystemFont,"Malgun Gothic",sans-serif';
              ctx.fillStyle = '#e2e8f0';
              var sumClip = lb2.errSum.length > 42 ? lb2.errSum.slice(0, 42) + '…' : lb2.errSum;
              ctx.fillText(sumClip, drawX + 17, curY + 41);
            }
            curY += errBoxH + 12;
          } else {
            curY += 5;
          }

          ctx.font = '800 12px -apple-system,BlinkMacSystemFont,"Malgun Gothic",sans-serif';
          ctx.fillStyle = '#38bdf8';
          ctx.fillText(lb2.tagTxt, drawX + 12, curY);
          if (lb2.isLocked) {
            var tgW = ctx.measureText(lb2.tagTxt).width;
            ctx.fillStyle = '#ef4444';
            drawRoundRectPath(ctx, drawX + 18 + tgW, curY - 8, 38, 16, 4);
            ctx.fill();
            ctx.font = '800 10px -apple-system,BlinkMacSystemFont,"Malgun Gothic",sans-serif';
            ctx.fillStyle = '#ffffff';
            ctx.fillText('고정됨', drawX + 23 + tgW, curY + 0.5);
          }
          ctx.font = '800 12px -apple-system,BlinkMacSystemFont,"Malgun Gothic",sans-serif';
          var sw = ctx.measureText(lb2.sizeTxt).width;
          ctx.fillStyle = '#fde047';
          ctx.fillText(lb2.sizeTxt, drawX + boxW - sw - 12, curY);

          ctx.strokeStyle = 'rgba(255,255,255,0.15)';
          ctx.beginPath();
          ctx.moveTo(drawX + 10, curY + 11);
          ctx.lineTo(drawX + boxW - 10, curY + 11);
          ctx.stroke();

          var rowY = curY + 23;
          for (var l2 = 0; l2 < bodyLines.length; l2++) {
            var bl = bodyLines[l2];
            ctx.font = '700 11.5px -apple-system,BlinkMacSystemFont,"Malgun Gothic",sans-serif';
            ctx.fillStyle = bl.col;
            ctx.fillText(bl.txt, drawX + 12, rowY + l2 * 19);
            if (bl.extra) {
              var baseLw = ctx.measureText(bl.txt + ' ').width;
              ctx.font = '800 11.5px -apple-system,BlinkMacSystemFont,"Malgun Gothic",sans-serif';
              ctx.fillStyle = '#fde047';
              ctx.fillText(bl.extra, drawX + 12 + baseLw, rowY + l2 * 19);
            }
          }
        }
      }
    }

    ctx.restore();
  }

  function blobToDataUrl(blob) {
    return new Promise(function (resolve) {
      var fr = new FileReader();
      fr.onload = function () { resolve(String(fr.result || '')); };
      fr.onerror = function () { resolve(''); };
      fr.readAsDataURL(blob);
    });
  }

  function fetchUrlAsDataUrl(url, timeoutMs) {
    return new Promise(function (resolve) {
      if (!url || url.indexOf('data:') === 0) {
        resolve(url || '');
        return;
      }
      var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var tid = setTimeout(function () {
        if (ctrl) ctrl.abort();
        resolve('');
      }, timeoutMs || 900);
      fetch(url, ctrl ? { signal: ctrl.signal } : {})
        .then(function (r) { return r.ok ? r.blob() : null; })
        .then(function (b) { return b ? blobToDataUrl(b) : ''; })
        .then(function (d) { clearTimeout(tid); resolve(d); })
        .catch(function () { clearTimeout(tid); resolve(''); });
    });
  }

function sanitizeCssBlock(rawCss) {
    if (!rawCss) return '';
    return rawCss
      .replace(/@import\b[^;]+;/gi, '')
      .replace(/@font-face\s*\{[^}]*\}/gi, function (block) {
        if (block.indexOf('data:') !== -1 || block.indexOf('local(') !== -1) {
          return block.replace(/,\s*url\(\s*(['"]?)(?:https?:|\/\/)[^)'"]+\1\s*\)\s*(?:format\([^)]*\))?/gi, '');
        }
        return '';
      })
      .replace(/url\(\s*(['"]?)(?:https?:|\/\/)[^)'"]+\1\s*\)/gi, 'none');
  }

  function resolveViewportUnits(cssStr, W, H) {
    if (!cssStr) return '';
    return cssStr
      .replace(/(-?\d+(?:\.\d+)?)(?:d|s|l)?vh\b/gi, function (_, n) {
        return Math.round(((parseFloat(n) * H) / 100) * 100) / 100 + 'px';
      })
      .replace(/(-?\d+(?:\.\d+)?)(?:d|s|l)?vw\b/gi, function (_, n) {
        return Math.round(((parseFloat(n) * W) / 100) * 100) / 100 + 'px';
      });
  }

  function collectPageCssAsync(doc, W, H) {
    var sheets = Array.from(doc.styleSheets || []);
    return Promise.all(
      sheets.map(function (sh) {
        try {
          var rules = sh.cssRules || sh.rules;
          if (rules) {
            var buf = [];
            for (var i = 0; i < rules.length; i++) {
              buf.push(rules[i].cssText || '');
            }
            return Promise.resolve(sanitizeCssBlock(buf.join('\n')));
          }
        } catch (e) {
          if (sh.href) {
            if (snipCssCache.has(sh.href)) return Promise.resolve(snipCssCache.get(sh.href));
            var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
            var tid = setTimeout(function () { if (ctrl) ctrl.abort(); }, 1000);
            return fetch(sh.href, ctrl ? { signal: ctrl.signal } : {})
              .then(function (r) { return r.ok ? r.text() : ''; })
              .then(function (t) {
                clearTimeout(tid);
                var clean = sanitizeCssBlock(t);
                snipCssCache.set(sh.href, clean);
                return clean;
              })
              .catch(function () {
                clearTimeout(tid);
                return '';
              });
          }
        }
        return Promise.resolve('');
      })
    ).then(function (chunks) {
      return resolveViewportUnits(chunks.join('\n'), W, H);
    });
  }

  function captureDomRegionToCanvas(rx, ry, rw, rh) {
    var doc = document,
      win = window,
      W = vw(),
      H = (doc.documentElement && doc.documentElement.clientHeight) || win.innerHeight || 900;
    var dpr = Math.min(2, win.devicePixelRatio || 1);
    dpr = Math.max(1, Math.min(dpr, 3840 / Math.max(1, W), 2600 / Math.max(1, H), 2800 / Math.max(1, rw), 2800 / Math.max(1, rh)));

    var svgW = Math.max(1, Math.round(W * dpr)),
      svgH = Math.max(1, Math.round(H * dpr)),
      cw = Math.max(1, Math.round(rw * dpr)),
      ch = Math.max(1, Math.round(rh * dpr));
    var outCv = doc.createElement('canvas');
    outCv.width = cw;
    outCv.height = ch;
    var outCtx = outCv.getContext('2d');

    var rootBg = getEffectiveBg(doc.body || doc.documentElement, win) || '#FFFFFF';
    outCtx.fillStyle = rootBg;
    outCtx.fillRect(0, 0, cw, ch);

    var htmlRect = doc.documentElement.getBoundingClientRect();
    var offX = Math.round(htmlRect.left * 10) / 10;
    var offY = Math.round(htmlRect.top * 10) / 10;
    var hasWinScroll = Math.abs(offX) >= 0.5 || Math.abs(offY) >= 0.5;

    var mediaMap = new Map();
    var allLive = doc.getElementsByTagName('*');
    var mediaJobs = [];
    var padM = 30;

    for (var mi = 0; mi < allLive.length; mi++) {
      var mel = allLive[mi];
      if (mel === host || mel.id === '__qa_inspector_root' || (mel.closest && mel.closest('#__qa_inspector_root'))) continue;
      var mTag = (mel.tagName || '').toUpperCase();
      if (T_SKIP[mTag]) continue;
      var mr = mel.getBoundingClientRect();
      if (mr.width < 1 || mr.height < 1) continue;
      if (mr.right < rx - padM || mr.left > rx + rw + padM || mr.bottom < ry - padM || mr.top > ry + rh + padM) continue;

      if (mTag === 'IMG') {
        (function (imgEl) {
          var src = imgEl.currentSrc || imgEl.src || '';
          if (!src || src.indexOf('data:') === 0) return;
          if (imgEl.complete && imgEl.naturalWidth > 0) {
            try {
              var icv = doc.createElement('canvas');
              var iw = Math.min(1600, imgEl.naturalWidth),
                ih = Math.round((imgEl.naturalHeight * iw) / imgEl.naturalWidth);
              icv.width = Math.max(1, iw);
              icv.height = Math.max(1, ih);
              icv.getContext('2d').drawImage(imgEl, 0, 0, icv.width, icv.height);
              mediaMap.set(imgEl, { src: icv.toDataURL('image/png') });
              return;
            } catch (e) {}
          }
          mediaJobs.push(
            fetchUrlAsDataUrl(src, 800).then(function (d) {
              if (d) mediaMap.set(imgEl, { src: d });
            })
          );
        })(mel);
      } else if (mTag === 'CANVAS' || mTag === 'VIDEO') {
        try {
          var vcv = doc.createElement('canvas');
          vcv.width = Math.max(1, Math.round(mr.width * dpr));
          vcv.height = Math.max(1, Math.round(mr.height * dpr));
          vcv.getContext('2d').drawImage(mel, 0, 0, vcv.width, vcv.height);
          mediaMap.set(mel, { replaceImg: vcv.toDataURL('image/png'), w: mr.width, h: mr.height });
        } catch (e) {}
      } else {
        var mcs = win.getComputedStyle(mel);
        var bgu = extractCssUrl(mcs.backgroundImage);
        if (bgu && bgu.indexOf('data:') !== 0) {
          (function (bgEl, u) {
            mediaJobs.push(
              fetchUrlAsDataUrl(u, 750).then(function (d) {
                if (d) mediaMap.set(bgEl, { bg: d });
              })
            );
          })(mel, bgu);
        }
      }
    }

    var BLANK_GIF = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

    return Promise.all([collectPageCssAsync(doc, W, H), Promise.all(mediaJobs)]).then(function (resArr) {
      var cssText = resArr[0] || '';
      var cloneHtml = doc.documentElement.cloneNode(true);
      var toRemove = [],
        toReplace = [],
        scrollFixes = [],
        fixedFixes = [];

      function walkPair(orig, clone, depth) {
        if (!orig || !clone || depth > 110) return;
        if (orig.nodeType === 8 || clone.nodeType === 8) {
          toRemove.push(clone);
          return;
        }
        if (orig.nodeType !== 1 || clone.nodeType !== 1) return;

        var tag = (orig.tagName || '').toUpperCase();
        if (
          orig === host ||
          orig.id === '__qa_inspector_root' ||
          tag === 'SCRIPT' ||
          tag === 'NOSCRIPT' ||
          tag === 'LINK' ||
          tag === 'META' ||
          tag === 'OBJECT' ||
          tag === 'EMBED'
        ) {
          toRemove.push(clone);
          return;
        }
        if (tag === 'STYLE') {
          clone.textContent = '';
          return;
        }
        if (tag === 'IFRAME') {
          var phDiv = doc.createElement('div');
          phDiv.className = orig.className || '';
          phDiv.style.cssText = (orig.style ? orig.style.cssText : '') + ';width:' + orig.clientWidth + 'px;height:' + orig.clientHeight + 'px;';
          toReplace.push({ oldNode: clone, newNode: phDiv });
          return;
        }

        if (orig.dataset && orig.dataset.qaOrigOl !== undefined) {
          if (orig.dataset.qaOrigOl) {
            clone.style.setProperty('outline', orig.dataset.qaOrigOl, orig.dataset.qaOrigOlP || '');
          } else {
            clone.style.removeProperty('outline');
          }
          clone.removeAttribute('data-qa-orig-ol');
          clone.removeAttribute('data-qa-orig-ol-p');
        }

        if (clone.attributes) {
          for (var ai = clone.attributes.length - 1; ai >= 0; ai--) {
            var attr = clone.attributes[ai];
            var an = attr.name;
            if (an === 'style' && /v[hw]\b/i.test(attr.value || '')) {
              clone.setAttribute('style', resolveViewportUnits(attr.value, W, H));
            } else if (an === 'xlink:href') {
              if (!clone.hasAttribute('href')) clone.setAttribute('href', attr.value);
              clone.removeAttribute(an);
            } else if (
              an === 'srcset' ||
              an === 'integrity' ||
              an === 'crossorigin' ||
              /^on/i.test(an) ||
              !/^[a-zA-Z_][a-zA-Z0-9_.-]*$/.test(an)
            ) {
              clone.removeAttribute(an);
            }
          }
        }

        var mInfo = mediaMap.get(orig);
        if (mInfo && mInfo.replaceImg) {
          var rImg = doc.createElement('img');
          rImg.setAttribute('src', mInfo.replaceImg);
          rImg.className = orig.className || '';
          rImg.style.cssText = (orig.style ? orig.style.cssText : '') + ';width:' + mInfo.w + 'px;height:' + mInfo.h + 'px;';
          toReplace.push({ oldNode: clone, newNode: rImg });
          return;
        }
        if (tag === 'IMG') {
          var cSrc = clone.getAttribute('src') || '';
          if (mInfo && mInfo.src) clone.setAttribute('src', mInfo.src);
          else if (cSrc.indexOf('data:') !== 0) clone.setAttribute('src', BLANK_GIF);
        } else if (mInfo && mInfo.bg) {
          clone.style.setProperty('background-image', 'url("' + mInfo.bg + '")', 'important');
        } else if (clone.style && clone.style.backgroundImage && /url\(\s*['"]?(?:https?:|\/\/)/i.test(clone.style.backgroundImage)) {
          clone.style.setProperty('background-image', 'none', 'important');
        }

        if (tag === 'INPUT') {
          var it = (orig.type || 'text').toLowerCase();
          if (it === 'checkbox' || it === 'radio') {
            if (orig.checked) clone.setAttribute('checked', 'checked');
            else clone.removeAttribute('checked');
          } else if (it === 'password' && orig.value) {
            clone.setAttribute('type', 'text');
            clone.setAttribute('value', new Array(orig.value.length + 1).join('•'));
          } else if (it !== 'file') {
            clone.setAttribute('value', orig.value || '');
          }
        } else if (tag === 'TEXTAREA') {
          clone.textContent = orig.value || '';
        } else if (tag === 'SELECT' && orig.options) {
          var cOpts = clone.querySelectorAll('option');
          for (var oi = 0; oi < cOpts.length; oi++) {
            if (oi === orig.selectedIndex) cOpts[oi].setAttribute('selected', 'selected');
            else cOpts[oi].removeAttribute('selected');
          }
        }

        if (orig !== doc.documentElement) {
          var origCs = win.getComputedStyle(orig);
          if (hasWinScroll && origCs.position === 'fixed') {
            fixedFixes.push({ clone: clone, origT: origCs.transform });
          }
          if ((orig !== doc.body || !hasWinScroll) && (orig.scrollTop > 0 || orig.scrollLeft > 0)) {
            scrollFixes.push({ orig: orig, clone: clone, sl: orig.scrollLeft, st: orig.scrollTop });
          }
        }

        var oKids = orig.childNodes,
          cKids = clone.childNodes;
        var len = Math.min(oKids.length, cKids.length);
        for (var ci = 0; ci < len; ci++) {
          walkPair(oKids[ci], cKids[ci], depth + 1);
        }
      }

      walkPair(doc.documentElement, cloneHtml, 0);

      for (var ri = 0; ri < toRemove.length; ri++) {
        if (toRemove[ri].parentNode) toRemove[ri].parentNode.removeChild(toRemove[ri]);
      }
      for (var pi = 0; pi < toReplace.length; pi++) {
        var rp = toReplace[pi];
        if (rp.oldNode.parentNode) rp.oldNode.parentNode.replaceChild(rp.newNode, rp.oldNode);
      }
      for (var fi = 0; fi < fixedFixes.length; fi++) {
        var ff = fixedFixes[fi];
        var fPrev = ff.origT && ff.origT !== 'none' ? ' ' + ff.origT : '';
        ff.clone.style.setProperty('transform', 'translate(' + -offX + 'px,' + -offY + 'px)' + fPrev, 'important');
      }
      for (var si = 0; si < scrollFixes.length; si++) {
        var sf = scrollFixes[si];
        sf.clone.style.setProperty('overflow', 'hidden', 'important');
        for (var ki = 0; ki < sf.clone.children.length; ki++) {
          var kc = sf.clone.children[ki];
          var okc = sf.orig.children[ki];
          var kcsT = okc ? win.getComputedStyle(okc).transform : '';
          var prevT = kcsT && kcsT !== 'none' ? ' ' + kcsT : '';
          kc.style.setProperty('transform', 'translate(' + -sf.sl + 'px,' + -sf.st + 'px)' + prevT, 'important');
        }
      }

      var cHead = cloneHtml.querySelector('head') || doc.createElement('head');
      if (!cHead.parentNode) cloneHtml.insertBefore(cHead, cloneHtml.firstChild);
      var stEl = doc.createElement('style');
      stEl.textContent = cssText + '\n*,*::before,*::after{animation:none!important;transition:none!important;}';
      cHead.appendChild(stEl);

      cloneHtml.style.cssText +=
        ';margin:0!important;padding:0!important;width:' +
        W +
        'px!important;min-height:' +
        H +
        'px!important;overflow:visible!important;' +
        (hasWinScroll ? 'transform:translate(' + offX + 'px,' + offY + 'px)!important;' : '');

      var xhtml = new XMLSerializer()
        .serializeToString(cloneHtml)
        .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g, '');

      var svgXml =
        '<svg xmlns="http://www.w3.org/2000/svg" width="' +
        svgW +
        '" height="' +
        svgH +
        '" viewBox="0 0 ' +
        W +
        ' ' +
        H +
        '">' +
        '<foreignObject x="0" y="0" width="' +
        W +
        '" height="' +
        H +
        '" style="overflow:visible;">' +
        xhtml +
        '</foreignObject></svg>';

      var scaleX = svgW / Math.max(1, W),
        scaleY = svgH / Math.max(1, H);

      return new Promise(function (resolve) {
        var img = new Image();
        img.onload = function () {
          outCtx.drawImage(
            img,
            rx * scaleX,
            ry * scaleY,
            rw * scaleX,
            rh * scaleY,
            0,
            0,
            cw,
            ch
          );
          resolve({ canvas: outCv, dpr: dpr });
        };
        img.onerror = function () {
          resolve({ canvas: outCv, dpr: dpr, fallback: true });
        };
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgXml);
      });
    });
  }

  function closeSnipAll() {
    if (snipDom && snipDom.parentNode) {
      snipDom.parentNode.removeChild(snipDom);
    }
    snipDom = null;
    snipState = null;
    snipActive = false;
    if (snipKeyBound) {
      window.removeEventListener('keydown', onSnipGlobalKey, true);
      window.removeEventListener('paste', onSnipGlobalPaste, true);
      snipKeyBound = false;
    }
    hud.style.display = 'flex';
    positionPanel();
    renderHud();
  }

  var activeNameModal = null;

  function makeDefaultStamp(prefix) {
    var now = new Date();
    var pad2 = function (n) { return ('0' + n).slice(-2); };
    return (
      prefix +
      '-' +
      now.getFullYear() +
      pad2(now.getMonth() + 1) +
      pad2(now.getDate()) +
      '-' +
      pad2(now.getHours()) +
      pad2(now.getMinutes()) +
      pad2(now.getSeconds())
    );
  }

  function openFilenamePrompt(defaultName, ext, accentColor, onConfirm) {
    if (activeNameModal && activeNameModal.close) {
      activeNameModal.close();
    }
    var cleanExt = String(ext || 'png').replace(/^\.+/, '').toLowerCase();
    var accent = accentColor || '#2563eb';

    var overlay = mk(
      'position:fixed;inset:0;z-index:2147483647;pointer-events:auto;background:rgba(2,6,23,0.62);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,"Malgun Gothic",sans-serif;animation:qaDropIn 0.14s ease-out;'
    );

    var box = mk(
      'width:min(380px,calc(100vw - 32px));box-sizing:border-box;background:rgba(15,23,42,0.98);color:#ffffff;border:1px solid rgba(255,255,255,0.2);border-radius:16px;padding:16px 18px;box-shadow:0 24px 60px rgba(0,0,0,0.8);display:flex;flex-direction:column;gap:12px;',
      overlay
    );
    box.onmousedown = function (ev) { ev.stopPropagation(); };
    box.onclick = function (ev) { ev.stopPropagation(); };

    var titleRow = mk('display:flex;align-items:center;justify-content:space-between;gap:8px;', box);
    var titleTxt = mk('font-size:13px;font-weight:800;color:#f8fafc;display:flex;align-items:center;gap:6px;', titleRow);
    titleTxt.innerHTML = '<span>💾</span><span>File Name</span>';
    var badge = mk(
      'font-size:10px;font-weight:800;padding:2px 7px;border-radius:999px;background:rgba(56,189,248,0.16);color:#7dd3fc;border:1px solid rgba(56,189,248,0.35);',
      titleRow
    );
    badge.textContent = '.' + cleanExt.toUpperCase();

    var inpWrap = mk(
      'display:flex;align-items:center;background:rgba(30,41,59,0.85);border:1.5px solid rgba(56,189,248,0.55);border-radius:10px;padding:0 11px;box-shadow:0 0 0 3px rgba(56,189,248,0.12);',
      box
    );
    var inp = document.createElement('input');
    inp.type = 'text';
    inp.value = defaultName;
    inp.placeholder = '파일명 입력';
    inp.style.cssText =
      'flex:1;min-width:0;border:0;background:transparent;color:#ffffff;font-family:inherit;font-size:12.5px;font-weight:700;padding:9px 0;outline:none;';
    var extSuffix = mk('font-size:12px;font-weight:800;color:#94a3b8;padding-left:6px;user-select:none;', inpWrap);
    extSuffix.textContent = '.' + cleanExt;
    inpWrap.insertBefore(inp, extSuffix);

    var btnRow = mk('display:flex;align-items:center;justify-content:flex-end;gap:7px;margin-top:2px;', box);
    var cancelB = document.createElement('button');
    cancelB.type = 'button';
    cancelB.textContent = '취소';
    cancelB.style.cssText =
      'display:inline-flex;align-items:center;justify-content:center;height:32px;padding:0 12px;border-radius:9px;border:1px solid rgba(255,255,255,0.16);background:rgba(255,255,255,0.06);color:#cbd5e1;font-family:inherit;font-size:11.5px;font-weight:800;line-height:1;cursor:pointer;';

    var okB = document.createElement('button');
    okB.type = 'button';
    okB.textContent = '저장';
    okB.style.cssText =
      'display:inline-flex;align-items:center;justify-content:center;height:32px;padding:0 14px;border-radius:9px;border:0;background:' +
      accent +
      ';color:#ffffff;font-family:inherit;font-size:11.5px;font-weight:800;line-height:1;cursor:pointer;box-shadow:0 6px 16px rgba(0,0,0,0.35);';

    btnRow.appendChild(cancelB);
    btnRow.appendChild(okB);

    var closeModal = function () {
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      activeNameModal = null;
    };

    var submitName = function () {
      var raw = (inp.value || '').trim();
      if (!raw) raw = defaultName;
      raw = raw
        .replace(new RegExp('\\.' + cleanExt + '$', 'i'), '')
        .replace(/[\\/:*?"<>|]+/g, '_')
        .trim();
      if (!raw) raw = defaultName;
      closeModal();
      onConfirm(raw + '.' + cleanExt);
    };

    cancelB.onclick = function (ev) {
      ev.stopPropagation();
      closeModal();
    };
    okB.onclick = function (ev) {
      ev.stopPropagation();
      submitName();
    };
    overlay.onmousedown = function (ev) {
      if (ev.target === overlay) {
        ev.preventDefault();
        ev.stopPropagation();
        closeModal();
      }
    };
    inp.onkeydown = function (ev) {
      ev.stopPropagation();
      if (ev.key === 'Enter' && !ev.isComposing) {
        ev.preventDefault();
        submitName();
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        closeModal();
      }
    };

    activeNameModal = { close: closeModal };
    setTimeout(function () {
      inp.focus();
      inp.select();
    }, 15);
  }

  function onSnipGlobalKey(e) {
    if (!snipActive || activeNameModal) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (snipState && snipState.textInput) {
        snipState.cancelText();
        return;
      }
      closeSnipAll();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyR') {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (snipState && !snipState.textInput) {
        snipState.undo();
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && snipState && !snipState.textInput) {
      if (!e.shiftKey && e.code === 'KeyZ') {
        e.preventDefault();
        e.stopImmediatePropagation();
        snipState.undo();
      } else if (e.code === 'KeyY' || (e.shiftKey && e.code === 'KeyZ')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        snipState.redo();
      }
    }
  }

  function onSnipGlobalPaste(e) {
    if (!snipActive || !snipState || snipState.textInput) return;
    var items = (e.clipboardData && e.clipboardData.items) || [];
    for (var i = 0; i < items.length; i++) {
      if (items[i].type && items[i].type.indexOf('image/') === 0) {
        var blob = items[i].getAsFile();
        if (!blob) continue;
        e.preventDefault();
        var u = URL.createObjectURL(blob);
        var im = new Image();
        im.onload = function () {
          var cv = document.createElement('canvas');
          cv.width = im.naturalWidth;
          cv.height = im.naturalHeight;
          cv.getContext('2d').drawImage(im, 0, 0);
          URL.revokeObjectURL(u);
          snipState.replaceBase(cv, 1);
        };
        im.src = u;
        return;
      }
    }
  }

  function startRecordFlow(presetRegion) {
    closeSnipAll();
    closeRecordOverlay(false);
    recActive = true;
    recShowInspect = !!(locked || auditItems.length > 0);
    hud.style.display = 'none';
    panel.style.display = 'none';
    syncChatVisibility();

    if (!snipKeyBound) {
      window.addEventListener('keydown', onSnipGlobalKey, true);
      window.addEventListener('paste', onSnipGlobalPaste, true);
      snipKeyBound = true;
    }

    var wrap = mk('position:fixed;inset:0;pointer-events:auto;cursor:crosshair;user-select:none;-webkit-user-select:none;font-family:-apple-system,BlinkMacSystemFont,"Malgun Gothic",sans-serif;');
    snipDom = wrap;

    var dimBg = mk('position:fixed;inset:0;background:rgba(2,6,23,0.28);pointer-events:none;', wrap);
    var selBox = mk('position:fixed;display:none;box-sizing:border-box;border:1.5px solid #38bdf8;box-shadow:0 0 0 9999px rgba(2,6,23,0.52);pointer-events:none;', wrap);
    var sizeTag = mk('position:fixed;display:none;background:rgba(15,23,42,0.95);color:#fde047;border:1px solid rgba(56,189,248,0.5);padding:2px 8px;border-radius:6px;font-size:11px;font-weight:800;pointer-events:none;white-space:nowrap;', wrap);
    var guidePill = mk('position:fixed;top:16px;left:50%;transform:translateX(-50%);background:rgba(15,23,42,0.95);color:#f8fafc;border:1px solid rgba(255,255,255,0.2);padding:7px 15px;border-radius:999px;font-size:12px;font-weight:800;box-shadow:0 12px 28px rgba(0,0,0,0.5);pointer-events:none;white-space:nowrap;', wrap);
    guidePill.textContent = '📸 드래그하여 원하는 영역 오리기 (클릭 시 전체 화면 · ESC 취소)';

    var sx = 0, sy = 0, dragging = false;

    wrap.onmousedown = function (e) {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      dragging = true;
      sx = e.clientX;
      sy = e.clientY;
      dimBg.style.display = 'none';
      selBox.style.display = 'block';
      selBox.style.left = sx + 'px';
      selBox.style.top = sy + 'px';
      selBox.style.width = '0px';
      selBox.style.height = '0px';
    };

    wrap.onmousemove = function (e) {
      if (!dragging) return;
      var x0 = Math.max(0, Math.min(sx, e.clientX)),
        y0 = Math.max(0, Math.min(sy, e.clientY)),
        w = Math.min(vw() - x0, Math.abs(e.clientX - sx)),
        h = Math.min(window.innerHeight - y0, Math.abs(e.clientY - sy));
      selBox.style.left = x0 + 'px';
      selBox.style.top = y0 + 'px';
      selBox.style.width = w + 'px';
      selBox.style.height = h + 'px';
      sizeTag.style.display = 'block';
      sizeTag.textContent = Math.round(w) + ' × ' + Math.round(h) + 'px';
      sizeTag.style.left = Math.min(vw() - 105, x0) + 'px';
      sizeTag.style.top = (y0 >= 28 ? y0 - 25 : y0 + h + 6) + 'px';
    };

    wrap.onmouseup = function (e) {
      if (!dragging) return;
      dragging = false;
      var x0 = Math.max(0, Math.min(sx, e.clientX)),
        y0 = Math.max(0, Math.min(sy, e.clientY)),
        w = Math.min(vw() - x0, Math.abs(e.clientX - sx)),
        h = Math.min(window.innerHeight - y0, Math.abs(e.clientY - sy));
      if (w < 12 || h < 12) {
        x0 = 0;
        y0 = 0;
        w = vw();
        h = window.innerHeight || 900;
      }
      selBox.style.display = 'none';
      sizeTag.style.display = 'none';
      dimBg.style.display = 'block';
      guidePill.textContent = '✨ 선택한 영역 고해상도 스냅 생성 중...';
      wrap.onmousedown = null;
      wrap.onmousemove = null;
      wrap.onmouseup = null;

      setTimeout(function () {
        captureDomRegionToCanvas(Math.round(x0), Math.round(y0), Math.round(w), Math.round(h)).then(function (pack) {
          if (!snipActive) return;
          openSnipEditor(pack.canvas, pack.dpr, Math.round(x0), Math.round(y0), Math.round(w), Math.round(h), overlaySnap);
        });
      }, 20);
    };
  }

  function openSnipEditor(initCanvas, initDpr, capX, capY, capW, capH, overlaySnap) {
    if (!snipDom) return;
    snipDom.innerHTML = '';
    snipDom.style.cursor = 'default';
    snipDom.style.cssText =
      'position:fixed;inset:0;pointer-events:auto;background:rgba(2,6,23,0.76);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,"Malgun Gothic",sans-serif;user-select:none;-webkit-user-select:none;';

    var baseCv = initCanvas,
      dpr = initDpr || 1,
      origX = capX,
      origY = capY,
      baseW = Math.round(baseCv.width / dpr),
      baseH = Math.round(baseCv.height / dpr),
      view = { x: 0, y: 0, w: baseW, h: baseH },
      tool = 'rect',
      color = '#ef4444',
      sizeKey = 'M',
      showInspect = !!(overlaySnap && overlaySnap.hasInspect),
      showLayout = !!(overlaySnap && overlaySnap.hasLayout),
      savedOverlayPref = null,
      zoomVal = null,
      zoomBtnLbl = null,
      history = [],
      activeInput = null;

    var card = mk(
      'display:flex;flex-direction:column;max-width:calc(100vw - 28px);max-height:calc(100vh - 28px);background:rgba(15,23,42,0.97);color:#ffffff;border:1px solid rgba(255,255,255,0.18);border-radius:20px;box-shadow:0 28px 70px rgba(0,0,0,0.75);overflow:hidden;',
      snipDom
    );

    var topBar = mk('display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:10px 14px;border-bottom:1px solid rgba(255,255,255,0.12);background:rgba(9,14,26,0.7);', card);
    var leftTools = mk('display:flex;flex-wrap:wrap;align-items:center;gap:5px;', topBar);
    var rightTools = mk('display:flex;flex-wrap:wrap;align-items:center;gap:5px;', topBar);

    var stage = mk('position:relative;flex:1;min-height:160px;max-width:calc(95vw - 32px);max-height:calc(82vh - 110px);overflow:auto;display:flex;padding:18px;box-sizing:border-box;background:radial-gradient(rgba(148,163,184,0.14) 1px,transparent 1px) 0 0/16px 16px,#090d16;', card);
    stage.className = 'qa-cine-scroll';
    var cvWrap = mk('position:relative;margin:auto;flex-shrink:0;display:inline-block;line-height:0;box-shadow:0 14px 38px rgba(0,0,0,0.65);border-radius:6px;overflow:hidden;border:1px solid rgba(255,255,255,0.14);', stage);
    var dispCv = document.createElement('canvas');
    dispCv.style.cssText = 'display:block;';
    cvWrap.appendChild(dispCv);
    var dispCtx = dispCv.getContext('2d');

    function getFitZoom() {
      var availW = Math.max(240, Math.round(window.innerWidth * 0.92 - 72));
      var availH = Math.max(160, Math.round(window.innerHeight * 0.80 - 135));
      return Math.min(1, availW / Math.max(1, view.w), availH / Math.max(1, view.h));
    }

    function getEffectiveZoom() {
      return zoomVal !== null ? zoomVal : getFitZoom();
    }

    function applyZoomLayout(keepCenter) {
      var cxRatio = keepCenter && stage.scrollWidth > 0 ? (stage.scrollLeft + stage.clientWidth / 2) / stage.scrollWidth : 0.5;
      var cyRatio = keepCenter && stage.scrollHeight > 0 ? (stage.scrollTop + stage.clientHeight / 2) / stage.scrollHeight : 0.5;
      var z = getEffectiveZoom();
      var cssW = Math.max(1, Math.round(view.w * z));
      var cssH = Math.max(1, Math.round(view.h * z));
      dispCv.style.width = cssW + 'px';
      dispCv.style.height = cssH + 'px';
      if (zoomBtnLbl) {
        var pct = Math.round(z * 100);
        zoomBtnLbl.textContent = zoomVal === null ? '맞춤(' + pct + '%)' : pct + '%';
      }
      if (keepCenter) {
        if (stage.scrollWidth > stage.clientWidth) {
          stage.scrollLeft = Math.max(0, cxRatio * stage.scrollWidth - stage.clientWidth / 2);
        }
        if (stage.scrollHeight > stage.clientHeight) {
          stage.scrollTop = Math.max(0, cyRatio * stage.scrollHeight - stage.clientHeight / 2);
        }
      }
      if (activeInput) {
        var cssScale = cssW / Math.max(1, view.w);
        activeInput.wrap.style.left = Math.round((activeInput.bx - view.x) * cssScale) + 'px';
        activeInput.wrap.style.top = Math.round((activeInput.by - view.y) * cssScale) + 'px';
        applyActiveInputStyle();
      }
    }

    function setZoom(nextZ) {
      if (nextZ === null) {
        zoomVal = null;
      } else {
        zoomVal = Math.max(0.25, Math.min(4, Math.round(nextZ * 100) / 100));
      }
      applyZoomLayout(true);
    }

    stage.addEventListener(
      'wheel',
      function (ev) {
        if (!ev.ctrlKey && !ev.metaKey) return;
        ev.preventDefault();
        ev.stopPropagation();
        var curZ = getEffectiveZoom();
        var step = curZ >= 1.5 ? 0.2 : 0.12;
        setZoom(curZ + (ev.deltaY < 0 ? step : -step));
      },
      { passive: false }
    );

    var botBar = mk('display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:10px 14px;border-top:1px solid rgba(255,255,255,0.12);background:rgba(9,14,26,0.7);', card);
    var infoTxt = mk('font-size:11px;font-weight:700;color:#94a3b8;', botBar);
    var actRow = mk('display:flex;align-items:center;gap:6px;', botBar);

    var textBg = true,
      textFs = 16,
      textBold = true,
      redoStack = [];

    function sizeMetrics(sk) {
      if (sk === 'S') return { stroke: 2, fs: 13 };
      if (sk === 'L') return { stroke: 5, fs: 19 };
      return { stroke: 3.2, fs: 16 };
    }

    function paintAnnotation(ctx, a) {
      var m = sizeMetrics(a.size);
      if (a.kind === 'rect') {
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.35)';
        ctx.shadowBlur = 4;
        ctx.strokeStyle = a.color;
        ctx.lineWidth = m.stroke;
        drawRoundRectPath(ctx, a.x, a.y, a.w, a.h, 4);
        ctx.stroke();
        ctx.restore();
      } else if (a.kind === 'pen' && a.points && a.points.length > 0) {
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.28)';
        ctx.shadowBlur = 2;
        ctx.strokeStyle = a.color;
        ctx.lineWidth = m.stroke;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        var pts = a.points;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        if (pts.length === 1) {
          ctx.lineTo(pts[0].x + 0.1, pts[0].y);
        } else if (pts.length === 2) {
          ctx.lineTo(pts[1].x, pts[1].y);
        } else {
          for (var pi = 1; pi < pts.length - 1; pi++) {
            var mx = (pts[pi].x + pts[pi + 1].x) / 2;
            var my = (pts[pi].y + pts[pi + 1].y) / 2;
            ctx.quadraticCurveTo(pts[pi].x, pts[pi].y, mx, my);
          }
          ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
        }
        ctx.stroke();
        ctx.restore();
      } else if (a.kind === 'text' && a.text) {
        ctx.save();
        var fs = a.fs || m.fs;
        var fw = a.fw || '800';
        var hasBg = a.bg !== false;
        ctx.font = fw + ' ' + fs + 'px -apple-system,BlinkMacSystemFont,"Malgun Gothic",sans-serif';
        ctx.textBaseline = 'alphabetic';

        var lines = String(a.text).split('\n');
        var lineGap = Math.max(3, Math.round(fs * 0.34));
        var fallbackM = ctx.measureText('가A');
        var fbAsc = fallbackM.actualBoundingBoxAscent || fs * 0.76;
        var fbDesc = fallbackM.actualBoundingBoxDescent !== undefined ? fallbackM.actualBoundingBoxDescent : fs * 0.16;

        var metrics = [];
        var maxW = 0;
        var totalInkH = 0;
        for (var i = 0; i < lines.length; i++) {
          var txtLine = lines[i];
          var mt = txtLine ? ctx.measureText(txtLine) : null;
          var asc = mt && mt.actualBoundingBoxAscent ? mt.actualBoundingBoxAscent : fbAsc;
          var desc = mt && mt.actualBoundingBoxDescent !== undefined ? mt.actualBoundingBoxDescent : fbDesc;
          if (asc + desc < fs * 0.55) {
            asc = Math.max(asc, fbAsc);
            desc = Math.max(desc, fbDesc);
          }
          var lw = mt ? mt.width : 0;
          if (lw > maxW) maxW = lw;
          var lhInk = asc + desc;
          metrics.push({ text: txtLine, asc: asc, desc: desc, h: lhInk });
          totalInkH += lhInk;
        }
        if (lines.length > 1) {
          totalInkH += (lines.length - 1) * lineGap;
        }

        if (hasBg) {
          var px = Math.max(8, Math.round(fs * 0.55));
          var py = Math.max(6, Math.round(fs * 0.38));
          var bw = Math.ceil(maxW) + px * 2;
          var bh = Math.ceil(totalInkH) + py * 2;
          var extraY = (bh - totalInkH) / 2;
          var isDarkCol = a.color === '#0f172a';
          var isWhiteCol = a.color === '#ffffff';

          ctx.shadowColor = 'rgba(0,0,0,0.4)';
          ctx.shadowBlur = 8;
          ctx.fillStyle = isDarkCol ? 'rgba(255,255,255,0.96)' : 'rgba(15,23,42,0.93)';
          drawRoundRectPath(ctx, a.x, a.y, bw, bh, Math.min(10, Math.round(fs * 0.45)));
          ctx.fill();
          ctx.shadowBlur = 0;
          ctx.strokeStyle = isWhiteCol ? 'rgba(255,255,255,0.75)' : a.color;
          ctx.lineWidth = 1.5;
          ctx.stroke();

          ctx.fillStyle = isDarkCol ? '#0f172a' : (a.color === '#ef4444' ? '#ff6b6b' : a.color);
          var curY = a.y + extraY;
          for (var j = 0; j < metrics.length; j++) {
            ctx.fillText(metrics[j].text, a.x + px, curY + metrics[j].asc);
            curY += metrics[j].h + lineGap;
          }
        } else {
          ctx.fillStyle = a.color;
          var curPlainY = a.y;
          for (var k = 0; k < metrics.length; k++) {
            ctx.fillText(metrics[k].text, a.x, curPlainY + metrics[k].asc);
            curPlainY += metrics[k].h + lineGap;
          }
        }
        ctx.restore();
      }
    }

function redraw(previewObj) {
      var outW = Math.max(1, Math.round(view.w * dpr)),
        outH = Math.max(1, Math.round(view.h * dpr)),
        sizeChanged = dispCv.width !== outW || dispCv.height !== outH;
      if (sizeChanged) {
        dispCv.width = outW;
        dispCv.height = outH;
        applyZoomLayout(false);
      } else if (!dispCv.style.width) {
        applyZoomLayout(false);
      }
      dispCtx.save();
      dispCtx.clearRect(0, 0, outW, outH);
      dispCtx.drawImage(
        baseCv,
        Math.round(view.x * dpr),
        Math.round(view.y * dpr),
        outW,
        outH,
        0,
        0,
        outW,
        outH
      );
      dispCtx.scale(dpr, dpr);
      dispCtx.translate(-view.x, -view.y);

      if ((showInspect || showLayout) && overlaySnap) {
        paintOverlaySnapshot(dispCtx, overlaySnap, origX, origY, baseW, baseH, {
          showInspect: showInspect,
          showLayout: showLayout
        });
      }
      for (var i = 0; i < history.length; i++) {
        if (history[i].kind !== 'crop') paintAnnotation(dispCtx, history[i]);
      }
      if (previewObj) {
        if (previewObj.kind === 'rect' || previewObj.kind === 'pen') {
          paintAnnotation(dispCtx, previewObj);
        } else if (previewObj.kind === 'crop') {
          dispCtx.save();
          dispCtx.fillStyle = 'rgba(2,6,23,0.52)';
          dispCtx.fillRect(view.x, view.y, view.w, previewObj.y - view.y);
          dispCtx.fillRect(view.x, previewObj.y + previewObj.h, view.w, view.y + view.h - (previewObj.y + previewObj.h));
          dispCtx.fillRect(view.x, previewObj.y, previewObj.x - view.x, previewObj.h);
          dispCtx.fillRect(previewObj.x + previewObj.w, previewObj.y, view.x + view.w - (previewObj.x + previewObj.w), previewObj.h);
          dispCtx.strokeStyle = '#38bdf8';
          dispCtx.lineWidth = 1.5;
          dispCtx.setLineDash([5, 4]);
          dispCtx.strokeRect(previewObj.x, previewObj.y, previewObj.w, previewObj.h);
          dispCtx.restore();
        }
      }
      dispCtx.restore();
      dispCv.style.cursor = tool === 'text' ? 'text' : 'crosshair';
      infoTxt.textContent = Math.round(view.w) + ' × ' + Math.round(view.h) + 'px · Ctrl+휠 확대/축소 · Ctrl+Z/R 되돌리기 · Ctrl+V 붙여넣기';
    }

    function applyActiveInputStyle() {
      if (!activeInput) return;
      var cr = dispCv.getBoundingClientRect();
      var cssScale = cr.width / Math.max(1, view.w);
      var ta = activeInput.ta;
      var fs = activeInput.fs;
      var fw = activeInput.fw;
      var col = activeInput.color;
      var hasBg = activeInput.bg;
      var scaledFs = Math.max(11, Math.round(fs * cssScale));
      var px = Math.max(6, Math.round(fs * 0.55 * cssScale));
      var py = Math.max(4, Math.round(fs * 0.38 * cssScale));
      var isDarkCol = col === '#0f172a';
      var isWhiteCol = col === '#ffffff';

      if (hasBg) {
        ta.style.cssText =
          'min-width:130px;max-width:340px;background:' +
          (isDarkCol ? 'rgba(255,255,255,0.96)' : 'rgba(15,23,42,0.93)') +
          ';color:' +
          (isDarkCol ? '#0f172a' : col === '#ef4444' ? '#ff6b6b' : col) +
          ';border:1.5px solid ' +
          (isWhiteCol ? 'rgba(255,255,255,0.75)' : col) +
          ';border-radius:8px;padding:' +
          py +
          'px ' +
          px +
          'px;font-family:inherit;font-weight:' +
          fw +
          ';font-size:' +
          scaledFs +
          'px;line-height:1.34;outline:none;resize:both;overflow:hidden;box-shadow:0 8px 20px rgba(0,0,0,0.5);';
      } else {
        ta.style.cssText =
          'min-width:120px;max-width:340px;background:rgba(15,23,42,0.16);color:' +
          col +
          ';border:0;outline:1.5px dashed rgba(56,189,248,0.85);border-radius:4px;padding:0 2px;font-family:inherit;font-weight:' +
          fw +
          ';font-size:' +
          scaledFs +
          'px;line-height:1.34;resize:both;overflow:hidden;';
      }
      ta.style.height = 'auto';
      ta.style.height = Math.max(scaledFs + (hasBg ? py * 2 + 4 : 6), ta.scrollHeight) + 'px';
    }

    function commitActiveText() {
      if (!activeInput) return;
      var val = (activeInput.ta.value || '').replace(/\s+$/g, '');
      var item = {
        kind: 'text',
        x: activeInput.bx,
        y: activeInput.by,
        text: val,
        color: activeInput.color,
        fs: activeInput.fs,
        fw: activeInput.fw,
        bg: activeInput.bg
      };
      if (activeInput.wrap.parentNode) activeInput.wrap.parentNode.removeChild(activeInput.wrap);
      activeInput = null;
      snipState.textInput = null;
      if (val.trim()) {
        history.push(item);
        redoStack = [];
        renderToolbars();
        redraw();
      }
    }

    function cancelActiveText() {
      if (!activeInput) return;
      if (activeInput.wrap.parentNode) activeInput.wrap.parentNode.removeChild(activeInput.wrap);
      activeInput = null;
      snipState.textInput = null;
    }

    function openTextBoxAt(clientX, clientY) {
      commitActiveText();
      var cr = dispCv.getBoundingClientRect();
      var cssScale = cr.width / Math.max(1, view.w);
      var leftPx = Math.max(2, Math.min(cr.width - 135, clientX - cr.left));
      var topPx = Math.max(2, Math.min(cr.height - 34, clientY - cr.top));

      var boxWrap = mk(
        'position:absolute;left:' + leftPx + 'px;top:' + topPx + 'px;z-index:20;display:flex;align-items:flex-start;',
        cvWrap
      );
      var ta = document.createElement('textarea');
      ta.rows = 1;
      ta.placeholder = '입력 (Enter 확정)';
      ta.onmousedown = function (ev) { ev.stopPropagation(); };
      ta.oninput = function () {
        ta.style.height = 'auto';
        ta.style.height = ta.scrollHeight + 'px';
      };
      ta.onkeydown = function (ev) {
        ev.stopPropagation();
        if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) {
          ev.preventDefault();
          commitActiveText();
        } else if (ev.key === 'Escape') {
          ev.preventDefault();
          cancelActiveText();
        }
      };
      boxWrap.appendChild(ta);

      activeInput = {
        wrap: boxWrap,
        ta: ta,
        bx: view.x + leftPx / cssScale,
        by: view.y + topPx / cssScale,
        color: color,
        fs: textFs,
        fw: textBold ? '800' : '400',
        bg: textBg
      };
      applyActiveInputStyle();
      snipState.textInput = activeInput;
      setTimeout(function () { ta.focus(); }, 10);
    }

    function toBasePoint(clientX, clientY) {
      var cr = dispCv.getBoundingClientRect();
      var rx = Math.max(0, Math.min(1, (clientX - cr.left) / Math.max(1, cr.width)));
      var ry = Math.max(0, Math.min(1, (clientY - cr.top) / Math.max(1, cr.height)));
      return { x: view.x + rx * view.w, y: view.y + ry * view.h };
    }

    var dragStart = null,
      penPts = null;
    dispCv.onmousedown = function (e) {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      if (activeInput) {
        commitActiveText();
        return;
      }
      var pt = toBasePoint(e.clientX, e.clientY);
      if (tool === 'text') {
        openTextBoxAt(e.clientX, e.clientY);
        return;
      }
      if (tool === 'pen') {
        penPts = [pt];
        redraw({ kind: 'pen', points: penPts, color: color, size: sizeKey });
        return;
      }
      dragStart = pt;
    };

    var handleCanvasMove = function (e) {
      if (penPts) {
        var ppt = toBasePoint(e.clientX, e.clientY);
        var lastPt = penPts[penPts.length - 1];
        if (Math.hypot(ppt.x - lastPt.x, ppt.y - lastPt.y) >= 1.2) {
          penPts.push(ppt);
          redraw({ kind: 'pen', points: penPts, color: color, size: sizeKey });
        }
        return;
      }
      if (!dragStart) return;
      var pt = toBasePoint(e.clientX, e.clientY);
      var x = Math.min(dragStart.x, pt.x),
        y = Math.min(dragStart.y, pt.y),
        w = Math.abs(pt.x - dragStart.x),
        h = Math.abs(pt.y - dragStart.y);
      if (w < 2 && h < 2) return;
      if (tool === 'rect') {
        redraw({ kind: 'rect', x: x, y: y, w: w, h: h, color: color, size: sizeKey });
      } else if (tool === 'crop') {
        redraw({ kind: 'crop', x: x, y: y, w: w, h: h });
      }
    };
    snipDom.onmousemove = handleCanvasMove;

    var finishCanvasDrag = function (e) {
      if (penPts) {
        if (penPts.length === 1) {
          penPts.push({ x: penPts[0].x + 0.1, y: penPts[0].y });
        }
        history.push({ kind: 'pen', points: penPts, color: color, size: sizeKey });
        redoStack = [];
        penPts = null;
        renderToolbars();
        redraw();
        return;
      }
      if (!dragStart) return;
      var pt = toBasePoint(e.clientX, e.clientY);
      var x = Math.min(dragStart.x, pt.x),
        y = Math.min(dragStart.y, pt.y),
        w = Math.abs(pt.x - dragStart.x),
        h = Math.abs(pt.y - dragStart.y);
      dragStart = null;
      if (w >= 4 && h >= 4) {
        if (tool === 'rect') {
          history.push({ kind: 'rect', x: x, y: y, w: w, h: h, color: color, size: sizeKey });
          redoStack = [];
        } else if (tool === 'crop' && w >= 16 && h >= 16) {
          var nextV = { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
          history.push({
            kind: 'crop',
            prevView: { x: view.x, y: view.y, w: view.w, h: view.h },
            nextView: nextV
          });
          redoStack = [];
          view = nextV;
          tool = 'rect';
        }
        renderToolbars();
      }
      redraw();
    };
    snipDom.onmouseup = finishCanvasDrag;

    function undoLast() {
      commitActiveText();
      if (!history.length) return;
      var last = history.pop();
      if (last.kind === 'crop' && last.prevView) {
        last.nextView = { x: view.x, y: view.y, w: view.w, h: view.h };
        view = last.prevView;
      }
      redoStack.push(last);
      renderToolbars();
      redraw();
    }

    function redoLast() {
      commitActiveText();
      if (!redoStack.length) return;
      var item = redoStack.pop();
      if (item.kind === 'crop' && item.nextView) {
        view = item.nextView;
      }
      history.push(item);
      renderToolbars();
      redraw();
    }

    function mkToolBtn(parent, label, active, accent, onClick, disabled) {
      var b = document.createElement('button');
      b.type = 'button';
      b.disabled = !!disabled;
      b.textContent = label;
      b.style.cssText =
        'border:1px solid ' +
        (active ? (accent || '#38bdf8') : 'rgba(255,255,255,0.14)') +
        ';background:' +
        (active ? 'rgba(56,189,248,0.22)' : 'rgba(255,255,255,0.06)') +
        ';color:' +
        (disabled ? '#475569' : active ? '#ffffff' : '#cbd5e1') +
        ';padding:5px 9px;border-radius:9px;font-family:inherit;font-size:11.5px;font-weight:800;cursor:' +
        (disabled ? 'default' : 'pointer') +
        ';transition:all 0.14s;white-space:nowrap;';
      b.onclick = function (ev) {
        ev.stopPropagation();
        if (!disabled) onClick();
      };
      parent.appendChild(b);
      return b;
    }

    function renderToolbars() {
      leftTools.innerHTML = '';
      rightTools.innerHTML = '';

      mkToolBtn(leftTools, '▭ 상자', tool === 'rect', '#ef4444', function () {
        commitActiveText();
        tool = 'rect';
        renderToolbars();
        redraw();
      });
      mkToolBtn(leftTools, '✏ 펜', tool === 'pen', '#f97316', function () {
        commitActiveText();
        tool = 'pen';
        renderToolbars();
        redraw();
      });
      mkToolBtn(leftTools, 'T 텍스트', tool === 'text', '#38bdf8', function () {
        commitActiveText();
        tool = 'text';
        renderToolbars();
        redraw();
      });
      mkToolBtn(leftTools, '✂ 자르기', tool === 'crop', '#facc15', function () {
        commitActiveText();
        tool = 'crop';
        renderToolbars();
        redraw();
      });

      mk('width:1px;height:18px;background:rgba(255,255,255,0.14);margin:0 2px;', leftTools);
      ['#ef4444', '#facc15', '#22c55e', '#38bdf8', '#ffffff', '#0f172a'].forEach(function (cHex) {
        var sw = document.createElement('button');
        sw.type = 'button';
        sw.style.cssText =
          'width:19px;height:19px;border-radius:999px;cursor:pointer;padding:0;background:' +
          cHex +
          ';border:' +
          (color === cHex ? '2.5px solid #ffffff' : '1.5px solid rgba(255,255,255,0.35)') +
          ';box-shadow:' +
          (color === cHex ? '0 0 0 2px rgba(56,189,248,0.65)' : 'none') +
          ';';
        sw.onclick = function (ev) {
          ev.stopPropagation();
          color = cHex;
          if (activeInput) {
            activeInput.color = cHex;
            applyActiveInputStyle();
            activeInput.ta.focus();
          }
          renderToolbars();
        };
        leftTools.appendChild(sw);
      });

      mk('width:1px;height:18px;background:rgba(255,255,255,0.14);margin:0 2px;', leftTools);
      var optSlot = mk(
        'display:inline-flex;align-items:center;gap:5px;' + (optSlotMinW > 0 ? 'min-width:' + optSlotMinW + 'px;' : ''),
        leftTools
      );
      if (tool === 'text') {
        var bgBtn = mkToolBtn(optSlot, textBg ? 'Background' : 'Text', textBg, '#38bdf8', function () {
          textBg = !textBg;
          if (activeInput) {
            activeInput.bg = textBg;
            applyActiveInputStyle();
            activeInput.ta.focus();
          }
          renderToolbars();
        });
        bgBtn.style.minWidth = '86px';
        bgBtn.style.textAlign = 'center';

        var fsGroup = mk('display:inline-flex;align-items:center;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.14);border-radius:9px;overflow:hidden;', optSlot);
        var setFsVal = function (nextFs) {
          textFs = Math.max(10, Math.min(48, nextFs));
          if (activeInput) {
            activeInput.fs = textFs;
            applyActiveInputStyle();
            activeInput.ta.focus();
          }
          renderToolbars();
        };
        var minusB = document.createElement('button');
        minusB.type = 'button';
        minusB.textContent = '−';
        minusB.style.cssText = 'border:0;background:transparent;color:#cbd5e1;padding:4px 8px;font-size:12px;font-weight:900;cursor:pointer;';
        minusB.onclick = function (ev) { ev.stopPropagation(); setFsVal(textFs - 2); };
        var fsLbl = document.createElement('button');
        fsLbl.type = 'button';
        fsLbl.title = '클릭하여 기본 크기 순환 (13 → 16 → 20 → 26 → 34px)';
        fsLbl.textContent = textFs + 'px';
        fsLbl.style.cssText = 'border:0;border-left:1px solid rgba(255,255,255,0.1);border-right:1px solid rgba(255,255,255,0.1);background:rgba(56,189,248,0.14);color:#fde047;padding:4px 7px;font-family:inherit;font-size:11px;font-weight:800;cursor:pointer;min-width:42px;text-align:center;';
        fsLbl.onclick = function (ev) {
          ev.stopPropagation();
          var presets = [13, 16, 20, 26, 34];
          var nextIdx = (presets.indexOf(textFs) + 1) % presets.length;
          setFsVal(presets[nextIdx]);
        };
        var plusB = document.createElement('button');
        plusB.type = 'button';
        plusB.textContent = '+';
        plusB.style.cssText = 'border:0;background:transparent;color:#cbd5e1;padding:4px 8px;font-size:12px;font-weight:900;cursor:pointer;';
        plusB.onclick = function (ev) { ev.stopPropagation(); setFsVal(textFs + 2); };
        fsGroup.appendChild(minusB);
        fsGroup.appendChild(fsLbl);
        fsGroup.appendChild(plusB);

        var fwBtn = mkToolBtn(optSlot, textBold ? 'Bold' : 'Normal', textBold, '#facc15', function () {
          textBold = !textBold;
          if (activeInput) {
            activeInput.fw = textBold ? '800' : '400';
            applyActiveInputStyle();
            activeInput.ta.focus();
          }
          renderToolbars();
        });
        fwBtn.style.minWidth = '68px';
        fwBtn.style.textAlign = 'center';
      } else {
        [
          { k: 'S', t: '얇게' },
          { k: 'M', t: '보통' },
          { k: 'L', t: '굵게' }
        ].forEach(function (sz) {
          mkToolBtn(optSlot, sz.t, sizeKey === sz.k, '#94a3b8', function () {
            sizeKey = sz.k;
            renderToolbars();
          });
        });
      }

      var zoomGroup = mk('display:inline-flex;align-items:center;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.14);border-radius:9px;overflow:hidden;', rightTools);
      var zOutB = document.createElement('button');
      zOutB.type = 'button';
      zOutB.title = '축소 (Ctrl + 휠 아래)';
      zOutB.textContent = '−';
      zOutB.style.cssText = 'border:0;background:transparent;color:#cbd5e1;padding:4px 8px;font-size:12px;font-weight:900;cursor:pointer;';
      zOutB.onclick = function (ev) {
        ev.stopPropagation();
        setZoom(Math.round((getEffectiveZoom() - 0.25) * 4) / 4);
      };
      var zResetB = document.createElement('button');
      zResetB.type = 'button';
      zResetB.title = '클릭하여 화면 맞춤 ↔ 100% 원본 크기 전환';
      var initPct = Math.round(getEffectiveZoom() * 100);
      zResetB.textContent = zoomVal === null ? '맞춤(' + initPct + '%)' : initPct + '%';
      zResetB.style.cssText = 'border:0;border-left:1px solid rgba(255,255,255,0.1);border-right:1px solid rgba(255,255,255,0.1);background:rgba(56,189,248,0.12);color:#7dd3fc;padding:4px 8px;font-family:inherit;font-size:11px;font-weight:800;cursor:pointer;min-width:74px;text-align:center;';
      zResetB.onclick = function (ev) {
        ev.stopPropagation();
        setZoom(zoomVal === null ? 1 : null);
      };
      zoomBtnLbl = zResetB;
      var zInB = document.createElement('button');
      zInB.type = 'button';
      zInB.title = '확대 (Ctrl + 휠 위)';
      zInB.textContent = '+';
      zInB.style.cssText = 'border:0;background:transparent;color:#cbd5e1;padding:4px 8px;font-size:12px;font-weight:900;cursor:pointer;';
      zInB.onclick = function (ev) {
        ev.stopPropagation();
        setZoom(Math.round((getEffectiveZoom() + 0.25) * 4) / 4);
      };
      zoomGroup.appendChild(zOutB);
      zoomGroup.appendChild(zResetB);
      zoomGroup.appendChild(zInB);

      if (overlaySnap && overlaySnap.hasAny) {
        mk('width:1px;height:18px;background:rgba(255,255,255,0.14);margin:0 2px;', rightTools);
        if (overlaySnap.hasInspect) {
mkToolBtn(rightTools, isUltra ? 'Comment' : 'Comment', showInspect, '#dc2626', function () {
            showInspect = !showInspect;
            renderToolbars();
            redraw();
          });
        }
        if (overlaySnap.hasLayout) {
          mkToolBtn(rightTools, 'Layout', showLayout, '#0284c7', function () {
            showLayout = !showLayout;
            renderToolbars();
            redraw();
          });
        }
        var isCleanNow = !showInspect && !showLayout;
        mkToolBtn(rightTools, 'Clear', isCleanNow, '#10b981', function () {
          if (!isCleanNow) {
            savedOverlayPref = { ins: showInspect, lay: showLayout };
            showInspect = false;
            showLayout = false;
          } else if (savedOverlayPref && (savedOverlayPref.ins || savedOverlayPref.lay)) {
            showInspect = savedOverlayPref.ins;
            showLayout = savedOverlayPref.lay;
          } else {
            showInspect = !!overlaySnap.hasInspect;
            showLayout = !!overlaySnap.hasLayout;
          }
          renderToolbars();
          redraw();
        });
      }

      mk('width:1px;height:18px;background:rgba(255,255,255,0.14);margin:0 2px;', rightTools);
      mkToolBtn(rightTools, '↩ 되돌리기', false, '', undoLast, history.length === 0);
      mkToolBtn(rightTools, '↪', false, '', redoLast, redoStack.length === 0);
      mkToolBtn(rightTools, '다시 캡처', false, '', function () {
        startSnipCapture();
      });
    }

    var closeB = mkToolBtn(actRow, '닫기', false, '', closeSnipAll);
    var copyB = document.createElement('button');
    copyB.type = 'button';
    copyB.textContent = 'Copy';
    copyB.style.cssText = 'border:1px solid rgba(56,189,248,0.45);background:rgba(2,132,199,0.28);color:#bae6fd;padding:7px 13px;border-radius:10px;font-family:inherit;font-size:12px;font-weight:800;cursor:pointer;';
    copyB.onclick = function () {
      commitActiveText();
      redraw();
      if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
        infoTxt.style.color = '#fca5a5';
        infoTxt.textContent = '이 환경(HTTP)은 클립보드 이미지 복사가 제한됩니다. [PNG 저장]을 이용해 주세요.';
        return;
      }
      dispCv.toBlob(function (blob) {
        if (!blob) return;
        navigator.clipboard
          .write([new ClipboardItem({ 'image/png': blob })])
          .then(function () {
            copyB.textContent = '✓ 복사 완료! (Ctrl+V)';
            infoTxt.style.color = '#6ee7b7';
            infoTxt.textContent = '클립보드에 복사되었습니다! Jira나 Slack에 바로 Ctrl+V 로 붙여넣으세요.';
            setTimeout(function () {
              copyB.textContent = '📋 클립보드 복사';
              infoTxt.style.color = '#94a3b8';
            }, 2000);
          })
          .catch(function () {
            infoTxt.style.color = '#fca5a5';
            infoTxt.textContent = '클립보드 복사에 실패했습니다. 우측 [PNG 저장]을 이용해 주세요.';
          });
      }, 'image/png');
    };
    actRow.appendChild(copyB);

    var saveB = document.createElement('button');
    saveB.type = 'button';
    saveB.textContent = 'SAVE';
    saveB.style.cssText = 'border:0;background:#2563eb;color:#ffffff;padding:7px 14px;border-radius:10px;font-family:inherit;font-size:12px;font-weight:800;cursor:pointer;box-shadow:0 6px 16px rgba(37,99,235,0.4);';
    saveB.onclick = function () {
      commitActiveText();
      redraw();
      var dataUrl = dispCv.toDataURL('image/png');
      openFilenamePrompt(makeDefaultStamp('qa-capture'), 'png', '#2563eb', function (finalFilename) {
        var a = document.createElement('a');
        a.download = finalFilename;
        a.href = dataUrl;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      });
    };
    actRow.appendChild(saveB);

    snipState = {
      textInput: null,
      cancelText: cancelActiveText,
      undo: undoLast,
      redo: redoLast,
      replaceBase: function (newCv, newDpr) {
        cancelActiveText();
        baseCv = newCv;
        dpr = newDpr || 1;
        baseW = Math.round(baseCv.width / dpr);
        baseH = Math.round(baseCv.height / dpr);
        view = { x: 0, y: 0, w: baseW, h: baseH };
        overlaySnap = null;
        showInspect = false;
        showLayout = false;
        zoomVal = null;
        history = [];
        redoStack = [];
        renderToolbars();
        redraw();
      }
    };

    var optSlotMinW = 0;
    tool = 'text';
    textBg = false;
    textBold = false;
    renderToolbars();
    topBar.style.flexWrap = 'nowrap';
    card.style.maxWidth = 'none';
    card.style.width = 'max-content';
    if (leftTools.lastElementChild) {
      optSlotMinW = Math.ceil(leftTools.lastElementChild.getBoundingClientRect().width);
    }
    var maxToolbarW = Math.ceil(topBar.getBoundingClientRect().width) + 6;
    card.style.width = '';
    card.style.maxWidth = 'calc(100vw - 28px)';
    topBar.style.flexWrap = 'wrap';
    card.style.minWidth = Math.min(vw() - 28, maxToolbarW) + 'px';

    tool = 'rect';
    textBg = true;
    textBold = true;
    renderToolbars();
    redraw();
  }

  var recDom = null,
    recVideoEl = null,
    recLastRegion = null,
    recShowRipple = true,
    recShowInspect = false,
    recRippleHandler = null;

  function isAliveStream(st) {
    if (!st || !st.getVideoTracks) return false;
    var trs = st.getVideoTracks();
    return trs.length > 0 && trs[0].readyState === 'live';
  }

  function releaseRecStream() {
    if (recStream) {
      try {
        recStream.getTracks().forEach(function (t) { t.stop(); });
      } catch (e) {}
    }
    recStream = null;
    if (recVideoEl) {
      try {
        recVideoEl.pause();
        recVideoEl.srcObject = null;
      } catch (e2) {}
    }
    recVideoEl = null;
  }

  function ensureRecStream() {
    if (isAliveStream(recStream) && recVideoEl && recVideoEl.videoWidth > 0) {
      return Promise.resolve({ stream: recStream, video: recVideoEl });
    }
    releaseRecStream();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      return Promise.reject(new Error('현재 환경(HTTP 비보안 도메인 등)에서는 브라우저 화면 녹화 API가 지원되지 않습니다.'));
    }
    return navigator.mediaDevices
      .getDisplayMedia({
        video: {
          frameRate: { ideal: 30, max: 60 },
          cursor: 'always'
        },
        audio: false,
        preferCurrentTab: true,
        selfBrowserSurface: 'include',
        surfaceSwitching: 'exclude'
      })
      .then(function (stream) {
        var vTrack = stream.getVideoTracks()[0];
        if (vTrack) {
          vTrack.onended = function () {
            if (recActive && recCtrl && recCtrl.phase === 'recording') {
              recCtrl.stop();
            }
            releaseRecStream();
            renderHud();
          };
        }
        var vid = document.createElement('video');
        vid.muted = true;
        vid.playsInline = true;
        vid.srcObject = stream;
        return new Promise(function (resolve, reject) {
          var settled = false;
          var done = function () {
            if (settled) return;
            if (vid.videoWidth > 0 && vid.videoHeight > 0) {
              settled = true;
              recStream = stream;
              recVideoEl = vid;
              resolve({ stream: stream, video: vid });
            }
          };
          vid.onloadedmetadata = function () {
            vid.play().then(done).catch(done);
          };
          setTimeout(function () {
            done();
            if (!settled) {
              settled = true;
              releaseRecStream();
              reject(new Error('화면 영상 스트림 초기화 시간이 초과되었습니다.'));
            }
          }, 3000);
        });
      });
  }

  function pickSupportedRecorderMime() {
    if (typeof MediaRecorder === 'undefined') return { mime: '', ext: 'webm' };
    var candidates = [
      { mime: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' },
      { mime: 'video/mp4;codecs=avc1', ext: 'mp4' },
      { mime: 'video/mp4;codecs=h264', ext: 'mp4' },
      { mime: 'video/mp4', ext: 'mp4' },
      { mime: 'video/webm;codecs=vp9', ext: 'webm' },
      { mime: 'video/webm;codecs=vp8', ext: 'webm' },
      { mime: 'video/webm', ext: 'webm' }
    ];
    for (var i = 0; i < candidates.length; i++) {
      try {
        if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(candidates[i].mime)) {
          return candidates[i];
        }
      } catch (e) {}
    }
    return { mime: '', ext: 'webm' };
  }

  function bindRecClickRipples(enable) {
    if (recRippleHandler) {
      window.removeEventListener('mousedown', recRippleHandler, true);
      recRippleHandler = null;
    }
    if (!enable) return;
    if (!root.querySelector('#__qa_rec_ripple_css')) {
      var st = document.createElement('style');
      st.id = '__qa_rec_ripple_css';
      st.textContent =
        '@keyframes qaRecRippleOut{0%{transform:translate(-50%,-50%) scale(0.45);opacity:0.82;}100%{transform:translate(-50%,-50%) scale(1.28);opacity:0;}}' +
        '@keyframes qaRecDotOut{0%{transform:translate(-50%,-50%) scale(0.95);opacity:0.75;}100%{transform:translate(-50%,-50%) scale(0.35);opacity:0;}}';
      root.appendChild(st);
    }
    recRippleHandler = function (ev) {
      if (!recActive || !recShowRipple) return;
      var path = ev.composedPath ? ev.composedPath() : [];
      for (var i = 0; i < path.length; i++) {
        if (path[i] && path[i].dataset && path[i].dataset.qaRecBar === '1') return;
      }
      var isRight = ev.button === 2;
      var strokeCol = isRight ? 'rgba(167,139,250,0.85)' : 'rgba(56,189,248,0.85)';
      var fillCol = isRight ? 'rgba(167,139,250,0.12)' : 'rgba(56,189,248,0.12)';
      var ring = mk(
        'position:fixed;left:' +
          ev.clientX +
          'px;top:' +
          ev.clientY +
          'px;width:22px;height:22px;border-radius:999px;border:1.5px solid ' +
          strokeCol +
          ';background:' +
          fillCol +
          ';box-shadow:0 0 0 1px rgba(15,23,42,0.22);pointer-events:none;z-index:2147483646;animation:qaRecRippleOut 0.38s cubic-bezier(0.22,1,0.36,1) forwards;'
      );
      var dot = mk(
        'position:fixed;left:' +
          ev.clientX +
          'px;top:' +
          ev.clientY +
          'px;width:5px;height:5px;border-radius:999px;background:' +
          strokeCol +
          ';pointer-events:none;z-index:2147483646;animation:qaRecDotOut 0.3s ease-out forwards;'
      );
      setTimeout(function () {
        if (ring.parentNode) ring.parentNode.removeChild(ring);
        if (dot.parentNode) dot.parentNode.removeChild(dot);
      }, 400);
    };
    window.addEventListener('mousedown', recRippleHandler, true);
  }

  function closeRecordOverlay(restoreHud) {
    bindRecClickRipples(false);
    if (recCtrl && recCtrl.cleanupTimer) {
      recCtrl.cleanupTimer();
    }
    if (recCtrl && recCtrl.blobUrl) {
      try { URL.revokeObjectURL(recCtrl.blobUrl); } catch (e) {}
    }
    if (recDom && recDom.parentNode) {
      recDom.parentNode.removeChild(recDom);
    }
    recDom = null;
    recCtrl = null;
    recActive = false;
    if (restoreHud !== false) {
      hud.style.display = 'flex';
      positionPanel();
      renderHud();
    }
  }

  function formatRecClock(ms) {
    var totalSec = Math.max(0, Math.floor(ms / 1000));
    var m = Math.floor(totalSec / 60);
    var s = totalSec % 60;
    return ('0' + m).slice(-2) + ':' + ('0' + s).slice(-2);
  }

  function setInspectBoxesVisible(vis) {
    if (!vis) {
      mBox.style.display = 'none';
      pBox.style.display = 'none';
      gT.style.display = 'none';
      gB.style.display = 'none';
      gL.style.display = 'none';
      gR.style.display = 'none';
      gM.style.display = 'none';
      gVM.style.display = 'none';
      tip.style.display = 'none';
      errLayer.style.display = 'none';
    } else {
      errLayer.style.display = 'block';
      if (curEl && curEl.isConnected) {
        inspectEl(curEl, curFrame, null, null, false);
      }
    }
  }

  function onRecGlobalKey(e) {
    if (!recActive || !recCtrl || activeNameModal) return;
    if (e.key === 'Escape' && (recCtrl.phase === 'selecting' || recCtrl.phase === 'preview')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      recCtrl.closeModal();
    }
  }

  function startRecordFlow(presetRegion) {
    closeSnipAll();
    closeRecordOverlay(false);
    recActive = true;
    recShowInspect = !!(locked || auditItems.length > 0);
    hud.style.display = 'none';
    panel.style.display = 'none';
    setInspectBoxesVisible(false);

    var prevModeForRec = mode;

    var restoreAfterRec = function () {
      window.removeEventListener('keydown', onRecGlobalKey, true);
      recShowInspect = false;
      errLayer.style.display = 'block';
      if (prevModeForRec !== mode) {
        mode = prevModeForRec;
        applyOutlines();
      }
      if (curEl && locked) {
        inspectEl(curEl, curFrame, null, null, false);
      }
      closeRecordOverlay(true);
    };

    window.addEventListener('keydown', onRecGlobalKey, true);

    var wrap = mk('position:fixed;inset:0;pointer-events:none;font-family:-apple-system,BlinkMacSystemFont,"Malgun Gothic",sans-serif;user-select:none;-webkit-user-select:none;');
    recDom = wrap;
    recCtrl = {
      phase: 'selecting',
      closeModal: restoreAfterRec,
      stop: function () {},
      cleanupTimer: null,
      blobUrl: ''
    };

    if (presetRegion) {
      beginRegionRecording(presetRegion, restoreAfterRec);
      return;
    }

    wrap.style.pointerEvents = 'auto';
    wrap.style.cursor = 'crosshair';

    var dimBg = mk('position:fixed;inset:0;background:rgba(2,6,23,0.32);pointer-events:none;', wrap);
    var selBox = mk('position:fixed;display:none;box-sizing:border-box;border:1.5px solid #f43f5e;box-shadow:0 0 0 9999px rgba(2,6,23,0.55);pointer-events:none;', wrap);
    var sizeTag = mk('position:fixed;display:none;background:rgba(15,23,42,0.95);color:#fda4af;border:1px solid rgba(244,63,94,0.5);padding:2px 8px;border-radius:6px;font-size:11px;font-weight:800;pointer-events:none;white-space:nowrap;', wrap);
    var streamReady = isAliveStream(recStream);
    var guidePill = mk('position:fixed;top:16px;left:50%;transform:translateX(-50%);background:rgba(15,23,42,0.96);color:#f8fafc;border:1px solid rgba(244,63,94,0.45);padding:8px 16px;border-radius:999px;font-size:12px;font-weight:800;box-shadow:0 12px 28px rgba(0,0,0,0.55);pointer-events:none;white-space:nowrap;', wrap);
    guidePill.textContent = streamReady
      ? '🎥 드래그: 영역 부분 녹화 · 단순 클릭: 탭 전체 녹화 (ESC 취소)'
      : '🎥 드래그: 영역 부분 녹화 · 클릭: 전체 녹화 (첫 1회 [현재 탭 공유] 승인 · ESC 취소)';

    var sx = 0, sy = 0, dragging = false;

    wrap.onmousedown = function (e) {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      dragging = true;
      sx = e.clientX;
      sy = e.clientY;
      dimBg.style.display = 'none';
      selBox.style.display = 'block';
      selBox.style.left = sx + 'px';
      selBox.style.top = sy + 'px';
      selBox.style.width = '0px';
      selBox.style.height = '0px';
    };

    wrap.onmousemove = function (e) {
      if (!dragging) return;
      var maxW = window.innerWidth || vw(),
        maxH = window.innerHeight || 900;
      var x0 = Math.max(0, Math.min(sx, e.clientX)),
        y0 = Math.max(0, Math.min(sy, e.clientY)),
        w = Math.min(maxW - x0, Math.abs(e.clientX - sx)),
        h = Math.min(maxH - y0, Math.abs(e.clientY - sy));
      selBox.style.left = x0 + 'px';
      selBox.style.top = y0 + 'px';
      selBox.style.width = w + 'px';
      selBox.style.height = h + 'px';
      sizeTag.style.display = 'block';
      sizeTag.textContent = Math.round(w) + ' × ' + Math.round(h) + 'px';
      sizeTag.style.left = Math.min(maxW - 110, x0) + 'px';
      sizeTag.style.top = (y0 >= 28 ? y0 - 25 : y0 + h + 6) + 'px';
    };

    wrap.onmouseup = function (e) {
      if (!dragging) return;
      dragging = false;
      var maxW = window.innerWidth || vw(),
        maxH = window.innerHeight || 900;
      var x0 = Math.max(0, Math.min(sx, e.clientX)),
        y0 = Math.max(0, Math.min(sy, e.clientY)),
        w = Math.min(maxW - x0, Math.abs(e.clientX - sx)),
        h = Math.min(maxH - y0, Math.abs(e.clientY - sy));
      var isFull = w < 24 || h < 24;
      var region = isFull
        ? { x: 0, y: 0, w: maxW, h: maxH, isFull: true }
        : { x: Math.round(x0), y: Math.round(y0), w: Math.round(w), h: Math.round(h), isFull: false };

      wrap.innerHTML = '';
      wrap.style.pointerEvents = 'none';
      wrap.style.cursor = 'default';
      wrap.onmousedown = null;
      wrap.onmousemove = null;
      wrap.onmouseup = null;

      beginRegionRecording(region, restoreAfterRec);
    };
  }

  function beginRegionRecording(region, restoreAfterRec) {
    if (!recDom || !recActive) return;
    recLastRegion = region;
    recDom.innerHTML = '';
    recDom.style.cssText = 'position:fixed;inset:0;pointer-events:none;font-family:-apple-system,BlinkMacSystemFont,"Malgun Gothic",sans-serif;user-select:none;-webkit-user-select:none;';

    ensureRecStream()
      .then(function (pack) {
        if (!recActive || !recDom) return;
        var liveStream = pack.stream,
          vid = pack.video;

        setTimeout(function () {
          if (!recActive || !recDom) return;
          recCtrl.phase = 'recording';
          bindRecClickRipples(true);

          if (!region.isFull) {
            mk(
              'position:fixed;box-sizing:border-box;left:' +
                (region.x - 3) +
                'px;top:' +
                (region.y - 3) +
                'px;width:' +
                (region.w + 6) +
                'px;height:' +
                (region.h + 6) +
                'px;border:1.5px dashed rgba(244,63,94,0.88);border-radius:4px;box-shadow:0 0 0 1px rgba(15,23,42,0.5);pointer-events:none;',
              recDom
            );
          }

          var barTop, barLeft;
          var vpW = window.innerWidth || vw() || 1440,
            vpH = window.innerHeight || 900;
          if (!region.isFull && region.y >= 54) {
            barTop = region.y - 46;
            barLeft = Math.max(10, Math.min(region.x, vpW - 490));
          } else if (!region.isFull && region.y + region.h + 52 <= vpH) {
            barTop = region.y + region.h + 10;
            barLeft = Math.max(10, Math.min(region.x, vpW - 490));
          } else {
            barTop = vpH - 56;
            barLeft = Math.max(12, vpW - 500);
          }

          setInspectBoxesVisible(recShowInspect);

          var bar = mk(
            'position:fixed;left:' +
              barLeft +
              'px;top:' +
              barTop +
              'px;pointer-events:auto;display:inline-flex;align-items:center;gap:5px;background:rgba(15,23,42,0.96);color:#ffffff;padding:6px 11px;border-radius:999px;border:1px solid rgba(56,189,248,0.38);box-shadow:0 14px 34px rgba(0,0,0,0.6);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);font-size:11px;font-weight:800;cursor:grab;',
            recDom
          );
          bar.dataset.qaRecBar = '1';

          var bDrag = false, bDx = 0, bDy = 0;
          bar.onmousedown = function (ev) {
            if (ev.target && ev.target.tagName === 'BUTTON') return;
            ev.preventDefault();
            bDrag = true;
            var br = bar.getBoundingClientRect();
            bDx = ev.clientX - br.left;
            bDy = ev.clientY - br.top;
            bar.style.cursor = 'grabbing';
          };
          var onBarMove = function (ev) {
            if (!bDrag) return;
            var nx = Math.max(6, Math.min((window.innerWidth || 1440) - bar.offsetWidth - 6, ev.clientX - bDx));
            var ny = Math.max(6, Math.min((window.innerHeight || 900) - bar.offsetHeight - 6, ev.clientY - bDy));
            bar.style.left = nx + 'px';
            bar.style.top = ny + 'px';
          };
          var onBarUp = function () {
            if (bDrag) {
              bDrag = false;
              bar.style.cursor = 'grab';
            }
          };
          window.addEventListener('mousemove', onBarMove, true);
          window.addEventListener('mouseup', onBarUp, true);

          var recDot = mk('width:8px;height:8px;border-radius:999px;background:#ef4444;box-shadow:0 0 8px #ef4444;flex-shrink:0;', bar);
          var timeLbl = mk('display:inline-flex;align-items:center;height:24px;line-height:1;font-variant-numeric:tabular-nums;color:#f8fafc;min-width:36px;', bar);
          timeLbl.textContent = '00:00';

          var setPillContent = function (b, rawTxt) {
            b.innerHTML = '';
            var m = /^([\u2300-\u27BF\uD83C-\uDBFF\uDC00-\uDFFF\uFE0F]+)\s*(.*)$/.exec(String(rawTxt || ''));
            if (m && m[2]) {
              var icSpan = document.createElement('span');
              icSpan.textContent = m[1];
              icSpan.style.cssText = 'display:inline-flex;align-items:center;line-height:1;font-size:11px;';
              var txSpan = document.createElement('span');
              txSpan.textContent = m[2];
              txSpan.style.cssText = 'display:inline-flex;align-items:center;line-height:1;transform:translateY(-0.5px);';
              b.appendChild(icSpan);
              b.appendChild(txSpan);
            } else {
              var onlySpan = document.createElement('span');
              onlySpan.textContent = rawTxt;
              onlySpan.style.cssText = 'display:inline-flex;align-items:center;line-height:1;transform:translateY(-0.5px);';
              b.appendChild(onlySpan);
            }
          };

          var mkPillB = function (txt, bg, col, fn) {
            var b = document.createElement('button');
            b.type = 'button';
            b.style.cssText =
              'display:inline-flex;align-items:center;justify-content:center;gap:3.5px;height:24px;box-sizing:border-box;border:1px solid rgba(255,255,255,0.15);background:' +
              bg +
              ';color:' +
              col +
              ';padding:0 9px;border-radius:999px;font-family:inherit;font-size:10.5px;font-weight:800;line-height:1;vertical-align:middle;cursor:pointer;white-space:nowrap;';
            setPillContent(b, txt);
            b.onclick = function (ev) {
              ev.stopPropagation();
              fn(b);
            };
            bar.appendChild(b);
            return b;
          };

          var getLayoutMeta = function () {
            if (mode === 'ui') return { t: '📐 핵심UI', bg: 'rgba(2,132,199,0.28)', c: '#7dd3fc' };
            if (mode === 'all') return { t: '📐 전체선', bg: 'rgba(99,102,241,0.28)', c: '#c7d2fe' };
            return { t: '📐 선끄기', bg: 'rgba(255,255,255,0.06)', c: '#94a3b8' };
          };
          var lm0 = getLayoutMeta();
          mkPillB(lm0.t, lm0.bg, lm0.c, function (btn) {
            mode = mode === 'hover' ? 'ui' : mode === 'ui' ? 'all' : 'hover';
            applyOutlines();
            var lm = getLayoutMeta();
            setPillContent(btn, lm.t);
            btn.style.background = lm.bg;
            btn.style.color = lm.c;
          });

          mkPillB(
            recShowInspect ? '💬 말풍선 ON' : '💬 말풍선 OFF',
            recShowInspect ? 'rgba(16,185,129,0.24)' : 'rgba(255,255,255,0.06)',
            recShowInspect ? '#6ee7b7' : '#94a3b8',
            function (btn) {
              recShowInspect = !recShowInspect;
              setInspectBoxesVisible(recShowInspect);
              setPillContent(btn, recShowInspect ? '💬 말풍선 ON' : '💬 말풍선 OFF');
              btn.style.background = recShowInspect ? 'rgba(16,185,129,0.24)' : 'rgba(255,255,255,0.06)';
              btn.style.color = recShowInspect ? '#6ee7b7' : '#94a3b8';
            }
          );

          mkPillB(
            recShowRipple ? '🖱 클릭 ON' : '🖱 클릭 OFF',
            recShowRipple ? 'rgba(56,189,248,0.22)' : 'rgba(255,255,255,0.06)',
            recShowRipple ? '#7dd3fc' : '#94a3b8',
            function (btn) {
              recShowRipple = !recShowRipple;
              setPillContent(btn, recShowRipple ? '🖱 클릭 ON' : '🖱 클릭 OFF');
              btn.style.background = recShowRipple ? 'rgba(56,189,248,0.22)' : 'rgba(255,255,255,0.06)';
              btn.style.color = recShowRipple ? '#7dd3fc' : '#94a3b8';
            }
          );

          var paused = false,
            accMs = 0,
            segStart = Date.now();

          var pauseBtn = mkPillB('⏸', 'rgba(255,255,255,0.08)', '#e2e8f0', function (btn) {
            if (!recorder || recorder.state === 'inactive') return;
            if (!paused) {
              try { recorder.pause(); } catch (e) {}
              accMs += Date.now() - segStart;
              paused = true;
              setPillContent(btn, '▶ 재개');
              btn.style.background = 'rgba(250,204,21,0.24)';
              btn.style.color = '#fde047';
              recDot.style.background = '#facc15';
              recDot.style.boxShadow = 'none';
            } else {
              try { recorder.resume(); } catch (e2) {}
              segStart = Date.now();
              paused = false;
              setPillContent(btn, '⏸');
              btn.style.background = 'rgba(255,255,255,0.08)';
              btn.style.color = '#e2e8f0';
              recDot.style.background = '#ef4444';
              recDot.style.boxShadow = '0 0 10px #ef4444';
            }
          });

          mkPillB('⏹ 완료(Alt+R)', '#dc2626', '#ffffff', function () {
            if (recCtrl && recCtrl.stop) recCtrl.stop();
          });

          if (region.isFull) {
            mkPillB('바숨김', 'rgba(255,255,255,0.06)', '#94a3b8', function () {
              bar.style.display = 'none';
            });
          }

          var dpr = Math.min(2, window.devicePixelRatio || 1);
          var outW = region.isFull ? (vid.videoWidth & ~1) : Math.max(2, Math.round(region.w * dpr) & ~1);
          var outH = region.isFull ? (vid.videoHeight & ~1) : Math.max(2, Math.round(region.h * dpr) & ~1);
          if (outW > 2560) {
            var rScale = 2560 / outW;
            outW = 2560;
            outH = Math.max(2, Math.round(outH * rScale) & ~1);
          }

          var targetStream = liveStream;
          var drawTimer = null,
            cropCv = null,
            cropStream = null;

          if (!region.isFull) {
            cropCv = document.createElement('canvas');
            cropCv.width = outW;
            cropCv.height = outH;
            var cCtx = cropCv.getContext('2d', { alpha: false });
            var pumpFrame = function () {
              if (!vid || vid.videoWidth === 0) return;
              var curVpW = window.innerWidth || vw() || 1440,
                curVpH = window.innerHeight || 900;
              var sxRatio = vid.videoWidth / Math.max(1, curVpW),
                syRatio = vid.videoHeight / Math.max(1, curVpH);
              cCtx.drawImage(
                vid,
                region.x * sxRatio,
                region.y * syRatio,
                region.w * sxRatio,
                region.h * syRatio,
                0,
                0,
                outW,
                outH
              );
            };
            pumpFrame();
            drawTimer = setInterval(pumpFrame, 33);
            cropStream = cropCv.captureStream(30);
            targetStream = cropStream;
          }

          var clockTimer = setInterval(function () {
            var cur = accMs + (paused ? 0 : Date.now() - segStart);
            timeLbl.textContent = formatRecClock(cur);
          }, 250);

          var mimeInfo = pickSupportedRecorderMime();
          var chunks = [];
          var recorder;
          try {
            var recOpts = { videoBitsPerSecond: 4500000 };
            if (mimeInfo.mime) recOpts.mimeType = mimeInfo.mime;
            recorder = new MediaRecorder(targetStream, recOpts);
          } catch (e) {
            recorder = new MediaRecorder(targetStream);
          }

          recorder.ondataavailable = function (ev) {
            if (ev.data && ev.data.size > 0) chunks.push(ev.data);
          };

          var cleanupLoop = function () {
            if (drawTimer) { clearInterval(drawTimer); drawTimer = null; }
            if (clockTimer) { clearInterval(clockTimer); clockTimer = null; }
            if (cropStream) {
              try { cropStream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
              cropStream = null;
            }
            window.removeEventListener('mousemove', onBarMove, true);
            window.removeEventListener('mouseup', onBarUp, true);
            bindRecClickRipples(false);
          };
          recCtrl.cleanupTimer = cleanupLoop;

          recorder.onstop = function () {
            var finalMs = accMs + (paused ? 0 : Date.now() - segStart);
            cleanupLoop();
            setInspectBoxesVisible(false);
            if (!recActive || !recDom) return;
            var actualMime = (recorder && recorder.mimeType) || mimeInfo.mime || 'video/webm';
            var ext = actualMime.indexOf('mp4') !== -1 ? 'mp4' : 'webm';
            var blob = new Blob(chunks, { type: actualMime });
            openRecordPreviewModal(blob, ext, outW, outH, finalMs, region, restoreAfterRec);
          };

          recCtrl.stop = function () {
            if (recorder && recorder.state !== 'inactive') {
              try { recorder.stop(); } catch (e) { cleanupLoop(); restoreAfterRec(); }
            } else {
              cleanupLoop();
              restoreAfterRec();
            }
          };

          recorder.start(250);
        }, 90);
      })
      .catch(function (err) {
        var msg = (err && err.name === 'NotAllowedError')
          ? ''
          : (err && err.message) || '화면 녹화를 시작하지 못했습니다.';
        if (msg) alert(msg);
        restoreAfterRec();
      });
  }

  function openRecordPreviewModal(blob, ext, vidW, vidH, durationMs, region, restoreAfterRec) {
    if (!recDom) return;
    recCtrl.phase = 'preview';
    var blobUrl = URL.createObjectURL(blob);
    recCtrl.blobUrl = blobUrl;

    recDom.innerHTML = '';
    recDom.style.cssText =
      'position:fixed;inset:0;pointer-events:auto;background:rgba(2,6,23,0.78);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,"Malgun Gothic",sans-serif;user-select:none;-webkit-user-select:none;';

    var card = mk(
      'display:flex;flex-direction:column;width:min(860px,calc(100vw - 28px));max-height:calc(100vh - 28px);background:rgba(15,23,42,0.97);color:#ffffff;border:1px solid rgba(255,255,255,0.18);border-radius:20px;box-shadow:0 28px 70px rgba(0,0,0,0.75);overflow:hidden;',
      recDom
    );

    var topBar = mk('display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:11px 16px;border-bottom:1px solid rgba(255,255,255,0.12);background:rgba(9,14,26,0.72);', card);
    var titleBox = mk('display:flex;align-items:center;gap:8px;font-size:13px;font-weight:800;', topBar);
    var sizeStr = blob.size >= 1048576 ? (blob.size / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(blob.size / 1024)) + ' KB';
    titleBox.innerHTML =
      '<span style="background:rgba(244,63,94,0.2);color:#fda4af;border:1px solid rgba(244,63,94,0.45);padding:2px 8px;border-radius:999px;font-size:10.5px;">Complete</span>' +
      '<span>' + formatRecClock(durationMs) + ' · ' + vidW + '×' + vidH + 'px · ' + sizeStr + ' · ' + ext.toUpperCase() + '</span>';

    var topRight = mk('display:flex;align-items:center;gap:6px;', topBar);
    var mkActB = function (parent, txt, css, fn) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = txt;
      b.style.cssText = 'padding:6px 11px;border-radius:9px;font-family:inherit;font-size:11.5px;font-weight:800;cursor:pointer;white-space:nowrap;' + css;
      b.onclick = function (ev) { ev.stopPropagation(); fn(b); };
      parent.appendChild(b);
      return b;
    };

    if (isAliveStream(recStream)) {
      mkActB(
        topRight,
        'Sharing disconnect',
        'border:1px solid rgba(248,113,113,0.4);background:rgba(12, 2, 2, 0.16);color:#fca5a5;',
        function (btn) {
          releaseRecStream();
          btn.textContent = '✓ 상단 공유바 해제됨';
          btn.disabled = true;
          btn.style.opacity = '0.6';
          btn.style.cursor = 'default';
        }
      );
    }

    var stage = mk(
      'flex:1;min-width:0;min-height:180px;max-height:calc(80vh - 120px);box-sizing:border-box;display:flex;align-items:center;justify-content:center;padding:16px;background:radial-gradient(rgba(148,163,184,0.14) 1px,transparent 1px) 0 0/16px 16px,#090d16;overflow-x:hidden;overflow-y:auto;',
      card
    );
    stage.className = 'qa-cine-scroll';
    var player = document.createElement('video');
    player.src = blobUrl;
    player.controls = true;
    player.autoplay = true;
    player.loop = true;
    player.playsInline = true;
    player.style.cssText =
      'display:block;box-sizing:border-box;max-width:100%;max-height:calc(76vh - 150px);width:auto;height:auto;border-radius:10px;border:1px solid rgba(255,255,255,0.16);box-shadow:0 16px 40px rgba(0,0,0,0.65);background:#000000;';
    stage.appendChild(player);

    var botBar = mk('display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:11px 16px;border-top:1px solid rgba(255,255,255,0.12);background:rgba(9,14,26,0.72);', card);
    var hintLbl = mk('font-size:11px;font-weight:700;color:#94a3b8;', botBar);
    hintLbl.textContent = isAliveStream(recStream)
      ? '세션이 유지되어 [재녹화] 시 권한 팝업 없이 즉시 촬영됩니다.'
      : '탭 공유가 해제되었습니다. 저장 후 창을 닫아주세요.';

    var btnGroup = mk('display:flex;flex-wrap:wrap;align-items:center;gap:6px;', botBar);
    mkActB(btnGroup, 'Restart', 'border:1px solid rgba(255,255,255,0.16);background:rgba(255,255,255,0.07);color:#e2e8f0;', function () {
      try { URL.revokeObjectURL(blobUrl); } catch (e) {}
      recCtrl.blobUrl = '';
      startRecordFlow(region);
    });
    mkActB(btnGroup, 'New', 'border:1px solid rgba(255,255,255,0.16);background:rgba(255,255,255,0.07);color:#e2e8f0;', function () {
      try { URL.revokeObjectURL(blobUrl); } catch (e) {}
      recCtrl.blobUrl = '';
      startRecordFlow(null);
    });
    mkActB(btnGroup, '닫기', 'border:1px solid rgba(255,255,255,0.16);background:rgba(255,255,255,0.06);color:#cbd5e1;', function () {
      restoreAfterRec();
    });
    mkActB(btnGroup, '💾' + ext.toUpperCase() + 'Save', 'border:0;background:#e11d48;color:#ffffff;padding:7px 15px;box-shadow:0 6px 16px rgba(225,29,72,0.4);', function () {
      openFilenamePrompt(makeDefaultStamp('qa-record'), ext, '#e11d48', function (finalFilename) {
        var a = document.createElement('a');
        a.download = finalFilename;
        a.href = blobUrl;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      });
    });
  }

var chatWrap = mk(
    'position:fixed;bottom:18px;right:18px;pointer-events:auto;display:none;flex-direction:column;align-items:flex-end;gap:10px;font-family:-apple-system,BlinkMacSystemFont,"Malgun Gothic",sans-serif;user-select:none;-webkit-user-select:none;'
  );
  var chatCard = mk(
    'display:none;flex-direction:column;width:min(385px,calc(100vw - 28px));height:min(520px,calc(100vh - 96px));box-sizing:border-box;background:rgba(15,23,42,0.97);color:#ffffff;border:1px solid rgba(255,255,255,0.2);border-radius:22px;box-shadow:0 28px 65px rgba(0,0,0,0.75);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);overflow:hidden;animation:qaDropIn 0.16s ease-out;',
    chatWrap
  );
  var chatFab = document.createElement('button');
  chatFab.type = 'button';
  chatFab.style.cssText =
    'display:inline-flex;align-items:center;gap:8px;height:42px;padding:0 17px 0 14px;border-radius:999px;border:1px solid rgba(255,255,255,0.2);background:rgba(15,23,42,0.96);color:#ffffff;font-family:inherit;font-size:12px;font-weight:800;letter-spacing:0.01em;cursor:pointer;box-shadow:0 14px 34px rgba(0,0,0,0.55),inset 0 1px 0 rgba(255,255,255,0.08);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);transition:transform 0.16s,border-color 0.16s,background 0.16s;';
  chatFab.onmouseenter = function () {
    chatFab.style.transform = 'scale(1.04)';
    chatFab.style.borderColor = 'rgba(56,189,248,0.55)';
  };
  chatFab.onmouseleave = function () {
    chatFab.style.transform = 'scale(1)';
    chatFab.style.borderColor = chatOpen ? 'rgba(56,189,248,0.55)' : 'rgba(255,255,255,0.2)';
  };
  chatFab.onclick = function (ev) {
    ev.stopPropagation();
    chatOpen = !chatOpen;
    if (chatOpen) ensureBridge(false);
    renderChatUI(true);
  };
  chatWrap.appendChild(chatFab);

  var chatCtxSlot = null,
    chatListBox = null,
    chatZoomModal = null;

  function closeChatZoom() {
    if (chatZoomModal && chatZoomModal.parentNode) {
      chatZoomModal.parentNode.removeChild(chatZoomModal);
    }
    chatZoomModal = null;
  }

  function openChatZoom(imgUrl, labelTxt) {
    if (!imgUrl) return;
    closeChatZoom();
    var ov = mk(
      'position:fixed;inset:0;z-index:2147483647;pointer-events:auto;background:rgba(2,6,23,0.88);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;box-sizing:border-box;cursor:zoom-out;font-family:-apple-system,BlinkMacSystemFont,"Malgun Gothic",sans-serif;animation:qaDropIn 0.14s ease-out;'
    );
    ov.onclick = function (ev) {
      ev.stopPropagation();
      closeChatZoom();
    };
    if (labelTxt) {
      var cap = mk(
        'margin-bottom:10px;padding:5px 13px;border-radius:999px;background:rgba(15,23,42,0.92);border:1px solid rgba(255,255,255,0.18);color:#e2e8f0;font-size:11.5px;font-weight:800;',
        ov
      );
      cap.textContent = labelTxt + ' (클릭 또는 ESC 닫기)';
    }
    var im = document.createElement('img');
    im.src = imgUrl;
    im.alt = labelTxt || '시안 미리보기';
    im.style.cssText =
      'max-width:calc(100vw - 48px);max-height:calc(100vh - 96px);object-fit:contain;border-radius:14px;border:1px solid rgba(255,255,255,0.18);box-shadow:0 28px 70px rgba(0,0,0,0.85);background:#ffffff;cursor:default;';
    im.onclick = function (ev) { ev.stopPropagation(); };
    ov.appendChild(im);
    chatZoomModal = ov;
  }

  function syncChatFabContent() {
    chatFab.style.borderColor = chatOpen ? 'rgba(56,189,248,0.55)' : 'rgba(255,255,255,0.2)';
    chatFab.innerHTML =
      '<span style="width:7px;height:7px;border-radius:999px;background:' +
      (chatLoading ? '#facc15' : '#38bdf8') +
      ';box-shadow:0 0 8px ' +
      (chatLoading ? '#facc15' : '#38bdf8') +
      ';flex-shrink:0;"></span>' +
      '<span style="color:#7dd3fc;font-size:13px;line-height:1;">✦</span>' +
      '<span style="line-height:1;transform:translateY(-0.5px);">QA Agent</span>';
  }

  function syncChatVisibility() {
    var vis = isUltra && !snipActive && !recActive;
    chatWrap.style.display = vis ? 'flex' : 'none';
    if (vis) syncChatFabContent();
  }

  function describeLockedElementForChat() {
    if (!locked || !curEl || !curEl.isConnected || !curEl.getBoundingClientRect) return null;
    var r = curEl.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return null;
    var win = (curEl.ownerDocument && curEl.ownerDocument.defaultView) || window;
    var cs = win.getComputedStyle(curEl);
    var tag = curEl.tagName.toLowerCase();
    var rawTxt = '';
    if (tag === 'input' || tag === 'textarea') {
      rawTxt = curEl.value || (curEl.placeholder ? '(placeholder) ' + curEl.placeholder : '');
    } else {
      rawTxt = String(curEl.innerText || curEl.textContent || '').replace(/\s+/g, ' ').trim();
    }
    if (rawTxt.length > 50) rawTxt = rawTxt.slice(0, 50) + '…';
    var matchedErr = findAuditForEl(curEl);
    var shortLabel = '<' + tag + '>' + (rawTxt ? ' "' + rawTxt.slice(0, 16) + (rawTxt.length > 16 ? '…' : '') + '"' : '');
    var fullSpec =
      '[현재 화면에서 선택(고정)한 요소 실측 정보]\n' +
      '- 화면: ' + (document.title || location.pathname || '검증 화면') + '\n' +
      '- 태그/문구: <' + tag + '> ' + (rawTxt ? '"' + rawTxt + '"' : '(텍스트 없음)') + '\n' +
      '- 크기/폰트: ' + num(r.width) + '×' + num(r.height) + 'px · 폰트 ' + cs.fontSize + ' / 굵기 ' + cs.fontWeight + ' · 글자색 ' + toHex(cs.color) + '\n' +
      '- 패딩/배경: 패딩 ' + num(cs.paddingTop) + ' ' + num(cs.paddingRight) + ' ' + num(cs.paddingBottom) + ' ' + num(cs.paddingLeft) + 'px · 곡률 ' + cs.borderRadius + ' · 배경 ' + toHex(cs.backgroundColor) +
      (matchedErr ? '\n- 검출된 시안불일치(#' + matchedErr.idx + '): 기준 ' + matchedErr.expected + ' / 실제 ' + matchedErr.actual : '');
    return { shortLabel: shortLabel, fullSpec: fullSpec };
  }

  function syncChatContextChip() {
    if (!chatCtxSlot) return;
    chatCtxSlot.innerHTML = '';
    var info = describeLockedElementForChat();
    if (!info) {
      chatCtxSlot.style.display = 'none';
      return;
    }
    chatCtxSlot.style.display = 'flex';
    var chip = document.createElement('button');
    chip.type = 'button';
    chip.title = '클릭하여 고정된 요소의 실측 수치 첨부 켜기/끄기';
    chip.style.cssText =
      'display:inline-flex;align-items:center;gap:5px;max-width:100%;padding:3px 9px;border-radius:999px;font-family:inherit;font-size:10.5px;font-weight:800;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;border:1px solid ' +
      (chatAttachEl ? 'rgba(56,189,248,0.5)' : 'rgba(255,255,255,0.14)') +
      ';background:' +
      (chatAttachEl ? 'rgba(56,189,248,0.18)' : 'rgba(255,255,255,0.05)') +
      ';color:' +
      (chatAttachEl ? '#bae6fd' : '#64748b') +
      ';';
    chip.textContent = (chatAttachEl ? '📌 고정요소 첨부 ON: ' : '📌 고정요소 첨부 OFF: ') + info.shortLabel;
    chip.onclick = function (ev) {
      ev.stopPropagation();
      chatAttachEl = !chatAttachEl;
      syncChatContextChip();
    };
    chatCtxSlot.appendChild(chip);
  }

  function sendInspectorChat(rawText) {
    var q = String(rawText || '').trim();
    if (!q || chatLoading) return;
    if (!qaOrigin) {
      chatError = '먼저 QA-BASE 도메인 주소를 설정해 주세요.';
      renderChatUI();
      return;
    }
    if (!bridgeReady || !getBridgeWindow()) {
      ensureBridge(true);
      chatError = '브릿지 연결 창이 열리면 다시 한 번 전송해 주세요.';
      renderChatUI();
      return;
    }
    if (!selectedProjId) {
      chatError = '질문할 프로젝트를 먼저 선택해 주세요.';
      renderChatUI();
      return;
    }

    var elCtx = chatAttachEl ? describeLockedElementForChat() : null;
    var finalQuestion = elCtx ? elCtx.fullSpec + '\n\n[질문]\n' + q : q;
    var historySnapshot = chatMessages.slice(-10);

    chatMessages.push({
      role: 'user',
      content: q,
      attachedTag: elCtx ? elCtx.shortLabel : ''
    });
    chatDraft = '';
    chatError = '';
    chatLoading = true;
    renderChatUI(true);

    postToBridge({
      type: 'QA_BRIDGE_CHAT',
      reqId: 'chat_' + Date.now(),
      projectId: selectedProjId,
      question: finalQuestion,
      history: historySnapshot
    });
  }

  function renderChatUI(scrollToEnd) {
    syncChatVisibility();
    closeChatProjDrop = null;
    activeChatSelWrap = null;

    if (!chatOpen || !isUltra) {
      chatCard.style.display = 'none';
      return;
    }
    chatCard.style.display = 'flex';
    chatCard.innerHTML = '';

    // 1. 상단 헤더
    var head = mk(
      'display:flex;align-items:center;justify-content:space-between;gap:8px;padding:11px 14px;background:rgba(9,14,26,0.88);border-bottom:1px solid rgba(255,255,255,0.12);flex-shrink:0;',
      chatCard
    );
    var hLeft = mk('display:flex;align-items:center;gap:8px;min-width:0;', head);
    var hIcon = mk(
      'width:28px;height:28px;border-radius:10px;background:rgba(56,189,248,0.16);border:1px solid rgba(56,189,248,0.38);display:flex;align-items:center;justify-content:center;color:#7dd3fc;font-size:13px;font-weight:900;flex-shrink:0;',
      hLeft
    );
    hIcon.textContent = '✦';
    var hTitles = mk('min-width:0;', hLeft);
    var hTopRow = mk('display:flex;align-items:center;gap:6px;', hTitles);
    hTopRow.innerHTML =
      '<span style="font-size:12.5px;font-weight:800;color:#ffffff;">QA Agent</span>' +
      '<span style="font-size:9.5px;font-weight:800;padding:1px 6px;border-radius:999px;background:rgba(56,189,248,0.2);color:#bae6fd;">정책·스펙 Q&A</span>' +
      (bridgeReady
        ? '<span style="width:6px;height:6px;border-radius:999px;background:#34d399;" title="브릿지 연결됨"></span>'
        : '');

    var hRight = mk('display:flex;align-items:center;gap:4px;flex-shrink:0;', head);
    var resetB = document.createElement('button');
    resetB.type = 'button';
    resetB.title = '대화 내용 초기화';
    resetB.disabled = chatMessages.length === 0 || chatLoading;
    resetB.textContent = '↺';
    resetB.style.cssText =
      'width:26px;height:26px;border-radius:8px;border:0;background:rgba(255,255,255,0.07);color:' +
      (chatMessages.length === 0 || chatLoading ? '#475569' : '#cbd5e1') +
      ';font-size:13px;font-weight:800;cursor:' +
      (chatMessages.length === 0 || chatLoading ? 'default' : 'pointer') +
      ';';
    resetB.onclick = function (ev) {
      ev.stopPropagation();
      chatMessages = [];
      chatError = '';
      renderChatUI();
    };
    var foldB = document.createElement('button');
    foldB.type = 'button';
    foldB.title = '대화창 접기 (ESC)';
    foldB.textContent = '✕';
    foldB.style.cssText =
      'width:26px;height:26px;border-radius:8px;border:0;background:rgba(255,255,255,0.07);color:#cbd5e1;font-size:12px;font-weight:800;cursor:pointer;';
    foldB.onclick = function (ev) {
      ev.stopPropagation();
      chatOpen = false;
      renderChatUI();
    };
    hRight.appendChild(resetB);
    hRight.appendChild(foldB);

    // 2. 도메인 미설정 시 안내
    if (!qaOrigin) {
      var cfgWrap = mk('flex:1;display:flex;flex-direction:column;justify-content:center;gap:8px;padding:18px;', chatCard);
      var cfgTxt = mk('font-size:11.5px;color:#cbd5e1;line-height:1.5;', cfgWrap);
      cfgTxt.textContent = 'QA-BASE 배포 도메인 주소를 1회 연결하면 프로젝트 정책·시안 문서와 즉시 대화할 수 있습니다.';
      var cfgInp = document.createElement('input');
      cfgInp.type = 'text';
      cfgInp.placeholder = 'https://qa-base-eight.vercel.app';
      cfgInp.style.cssText =
        'width:100%;box-sizing:border-box;background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.2);border-radius:10px;padding:8px 10px;color:#ffffff;font-size:12px;outline:none;';
      cfgInp.onkeydown = function (ev) { ev.stopPropagation(); };
      cfgWrap.appendChild(cfgInp);
      var cfgSave = document.createElement('button');
      cfgSave.type = 'button';
      cfgSave.textContent = '주소 저장 및 연결';
      cfgSave.style.cssText = 'border:0;background:#2563eb;color:#ffffff;font-weight:800;font-size:12px;padding:8px;border-radius:10px;cursor:pointer;';
      cfgSave.onclick = function () {
        var v = (cfgInp.value || '').trim().replace(/\/+$/, '');
        if (!v) return;
        qaOrigin = v;
        try { localStorage.setItem('__qa_base_origin', qaOrigin); } catch (e) {}
        ensureBridge(false);
        renderChatUI();
      };
      cfgWrap.appendChild(cfgSave);
      return;
    }

    // 3. 서브 바: 다크 시네마틱 커스텀 프로젝트 선택기 + 보안우회 버튼
    var subBar = mk(
      'padding:8px 12px;background:rgba(15,23,42,0.75);border-bottom:1px solid rgba(255,255,255,0.09);display:flex;align-items:center;gap:6px;flex-shrink:0;',
      chatCard
    );
    var selWrap = mk('position:relative;flex:1;min-width:0;', subBar);
    var divMap = {};
    divisions.forEach(function (d) { divMap[d.id] = d.name; });
    var curProj = null;
    for (var pi = 0; pi < projects.length; pi++) {
      if (projects[pi].id === selectedProjId) {
        curProj = projects[pi];
        break;
      }
    }
    if (!curProj && projects.length > 0) curProj = projects[0];

    var selBtn = document.createElement('button');
    selBtn.type = 'button';
    selBtn.className = 'qa-proj-btn';
    selBtn.disabled = chatLoading || !projects.length;
    selBtn.style.cssText =
      'width:100%;box-sizing:border-box;display:flex;align-items:center;justify-content:space-between;gap:6px;background:rgba(30,41,59,0.85);border:1px solid rgba(255,255,255,0.16);border-radius:10px;padding:5px 9px;color:#ffffff;font-family:inherit;font-size:11.5px;font-weight:700;cursor:' +
      (projects.length ? 'pointer' : 'default') +
      ';text-align:left;';

    var bLeft = mk('display:flex;align-items:center;gap:5px;min-width:0;flex:1;overflow:hidden;', selBtn);
    if (!projects.length) {
      var loadLbl = mk('font-size:11px;color:#94a3b8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;', bLeft);
      loadLbl.textContent = bridgeReady ? '등록된 프로젝트 없음' : 'QA-BASE 프로젝트 동기화 중...';
    } else if (curProj) {
      var dName = divMap[curProj.divisionId] || '';
      if (dName) {
        var dPill = mk(
          'flex-shrink:0;font-size:9.5px;font-weight:800;color:#7dd3fc;background:rgba(56,189,248,0.15);border:1px solid rgba(56,189,248,0.3);padding:1px 5px;border-radius:5px;max-width:78px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;',
          bLeft
        );
        dPill.textContent = dName;
      }
      var pLbl = mk('font-size:11.5px;font-weight:800;color:#ffffff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;', bLeft);
      pLbl.textContent = curProj.name;
    }
    var bRight = mk('display:flex;align-items:center;gap:5px;flex-shrink:0;', selBtn);
    if (curProj) {
      var pCnt = curProj.pageCount || 0;
      var cPill = mk('font-size:9.5px;font-weight:800;color:#c4b5fd;background:rgba(139,92,246,0.18);padding:1px 5px;border-radius:999px;', bRight);
      cPill.textContent = pCnt + 'p';
    }
    var chev = mk('color:#94a3b8;font-size:10px;line-height:1;', bRight);
    chev.textContent = '▾';
    selWrap.appendChild(selBtn);

    if (projects.length > 0) {
      var drop = mk(
        'display:none;position:absolute;left:0;right:0;top:calc(100% + 5px);z-index:90;box-sizing:border-box;background:rgba(15,23,42,0.99);border:1px solid rgba(255,255,255,0.22);border-radius:12px;padding:5px;max-height:220px;overflow-y:auto;box-shadow:0 18px 42px rgba(0,0,0,0.8);',
        selWrap
      );
      drop.className = 'qa-cine-scroll';
      projects.forEach(function (p) {
        var isSel = curProj && p.id === curProj.id;
        var ob = document.createElement('button');
        ob.type = 'button';
        ob.className = 'qa-proj-opt';
        ob.style.cssText =
          'width:100%;box-sizing:border-box;display:flex;align-items:center;justify-content:space-between;gap:6px;padding:6px 8px;margin-bottom:2px;border-radius:8px;font-family:inherit;font-size:11px;font-weight:' +
          (isSel ? '800' : '700') +
          ';cursor:pointer;text-align:left;' +
          (isSel
            ? 'background:rgba(37,99,235,0.3);border:1px solid rgba(96,165,250,0.45);color:#ffffff;'
            : 'background:transparent;border:1px solid transparent;color:#cbd5e1;');
        var dn = divMap[p.divisionId] ? '[' + divMap[p.divisionId] + '] ' : '';
        var nmSpan = mk('overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;', ob);
        nmSpan.textContent = dn + p.name;
        var pgSpan = mk('font-size:9.5px;color:#94a3b8;flex-shrink:0;', ob);
        pgSpan.textContent = (p.pageCount || 0) + 'p';
        ob.onclick = function (ev) {
          ev.stopPropagation();
          if (selectedProjId !== p.id) {
            selectedProjId = p.id;
            try { localStorage.setItem('__qa_base_proj_id', selectedProjId); } catch (e) {}
            chatMessages = [];
          }
          if (closeChatProjDrop) closeChatProjDrop();
          renderPanel();
          renderChatUI();
        };
        drop.appendChild(ob);
      });

      var hideChatDrop = function () {
        drop.style.display = 'none';
        closeChatProjDrop = null;
        activeChatSelWrap = null;
      };
      selBtn.onclick = function (ev) {
        ev.stopPropagation();
        if (drop.style.display === 'block') {
          hideChatDrop();
        } else {
          drop.style.display = 'block';
          activeChatSelWrap = selWrap;
          closeChatProjDrop = hideChatDrop;
        }
      };
    }

    if (!bridgeReady) {
      var popB = document.createElement('button');
      popB.type = 'button';
      popB.textContent = '보안우회';
      popB.style.cssText =
        'border:1px solid rgba(56,189,248,0.45);background:rgba(2,132,199,0.25);color:#7dd3fc;font-family:inherit;font-size:10.5px;font-weight:800;padding:5px 8px;border-radius:8px;cursor:pointer;white-space:nowrap;flex-shrink:0;';
      popB.onclick = function (ev) {
        ev.stopPropagation();
        ensureBridge(true);
      };
      subBar.appendChild(popB);
    }

    // 4. 메시지 스트림 영역
    var body = mk(
      'flex:1;min-height:0;overflow-y:auto;padding:13px;display:flex;flex-direction:column;gap:10px;background:radial-gradient(rgba(148,163,184,0.08) 1px,transparent 1px) 0 0/16px 16px,rgba(9,13,22,0.55);',
      chatCard
    );
    body.className = 'qa-cine-scroll';
    chatListBox = body;

    if (chatError) {
      var errBanner = mk(
        'padding:8px 10px;border-radius:10px;background:rgba(220,38,38,0.2);border:1px solid rgba(248,113,113,0.45);color:#fecaca;font-size:11px;font-weight:700;line-height:1.45;',
        body
      );
      errBanner.textContent = chatError;
    }

    if (chatMessages.length === 0) {
      var empty = mk('margin:auto;text-align:center;padding:14px 10px;max-width:290px;', body);
      empty.innerHTML =
        '<div style="width:40px;height:40px;margin:0 auto 10px;border-radius:14px;background:rgba(56,189,248,0.12);border:1px solid rgba(56,189,248,0.28);display:flex;align-items:center;justify-content:center;font-size:17px;">💬</div>' +
        '<div style="font-size:12px;font-weight:800;color:#f8fafc;margin-bottom:5px;">기획 정책이나 시안 규격을 바로 물어보세요</div>' +
        '<div style="font-size:11px;color:#94a3b8;line-height:1.55;">예: "비밀번호 5회 실패 시 토스트야 팝업이야?"<br>화면 요소를 <b style="color:#7dd3fc;">~ 키로 고정</b>하면 해당 요소 수치도 함께 첨부해 질문할 수 있습니다.</div>';
    } else {
      chatMessages.forEach(function (m) {
        var isUser = m.role === 'user';
        var row = mk('display:flex;flex-direction:column;align-items:' + (isUser ? 'flex-end' : 'flex-start') + ';gap:4px;', body);
        if (isUser && m.attachedTag) {
          var att = mk('font-size:9.5px;font-weight:800;color:#7dd3fc;padding:0 4px;', row);
          att.textContent = '📌 ' + m.attachedTag;
        }
        var bub = mk(
          'max-width:88%;padding:9px 12px;border-radius:15px;font-size:11.5px;line-height:1.55;white-space:pre-wrap;word-break:break-word;user-select:text;-webkit-user-select:text;' +
            (isUser
              ? 'background:linear-gradient(135deg,#2563eb,#1d4ed8);color:#ffffff;font-weight:700;border-bottom-right-radius:4px;box-shadow:0 6px 16px rgba(37,99,235,0.3);'
              : m.isError
              ? 'background:rgba(220,38,38,0.2);color:#fecaca;border:1px solid rgba(248,113,113,0.45);font-weight:700;border-bottom-left-radius:4px;'
              : 'background:rgba(30,41,59,0.92);color:#f1f5f9;border:1px solid rgba(255,255,255,0.12);font-weight:600;border-bottom-left-radius:4px;'),
          row
        );
        bub.textContent = m.content;

        if (m.references && m.references.length > 0) {
          var refRow = mk('display:flex;flex-wrap:wrap;gap:4px;max-width:90%;margin-top:2px;', row);
          m.references.forEach(function (rf) {
            var rb = document.createElement('button');
            rb.type = 'button';
            var hasImg = !!rf.imageUrl;
            rb.style.cssText =
              'display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:999px;font-family:inherit;font-size:10px;font-weight:800;max-width:190px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;' +
              (hasImg
                ? 'border:1px solid rgba(192,132,252,0.45);background:rgba(139,92,246,0.2);color:#e9d5ff;cursor:pointer;'
                : 'border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.06);color:#94a3b8;cursor:default;');
            var labelStr = (rf.docName || '문서') + ' p.' + rf.pageNum;
            rb.textContent = (hasImg ? '👁 ' : '📄 ') + labelStr;
            if (hasImg) {
              rb.onclick = function (ev) {
                ev.stopPropagation();
                openChatZoom(rf.imageUrl, labelStr);
              };
            }
            refRow.appendChild(rb);
          });
        }
      });
    }

    if (chatLoading) {
      var loadingBub = mk(
        'align-self:flex-start;padding:8px 12px;border-radius:14px;border-bottom-left-radius:4px;background:rgba(30,41,59,0.9);border:1px solid rgba(56,189,248,0.3);color:#7dd3fc;font-size:11px;font-weight:800;',
        body
      );
      loadingBub.textContent = '✦ 기획·시안 문서 대조 중...';
    }

    // 5. 하단 스마트 컨텍스트 슬롯 + 입력 폼
    var foot = mk('padding:8px 11px 10px;background:rgba(9,14,26,0.9);border-top:1px solid rgba(255,255,255,0.12);display:flex;flex-direction:column;gap:6px;flex-shrink:0;', chatCard);
    chatCtxSlot = mk('display:none;align-items:center;', foot);
    syncChatContextChip();

    var inpRow = mk('display:flex;align-items:center;gap:6px;', foot);
    var chatInp = document.createElement('input');
    chatInp.type = 'text';
    chatInp.value = chatDraft;
    chatInp.disabled = chatLoading;
    chatInp.placeholder = curProj ? '정책이나 시안 규격을 질문하세요...' : '프로젝트 동기화 대기 중...';
    chatInp.style.cssText =
      'flex:1;min-width:0;box-sizing:border-box;background:rgba(30,41,59,0.9);border:1px solid rgba(255,255,255,0.16);border-radius:11px;padding:8px 11px;color:#ffffff;font-family:inherit;font-size:12px;font-weight:600;outline:none;';
    chatInp.oninput = function () {
      chatDraft = chatInp.value;
    };
    chatInp.onkeydown = function (ev) {
      ev.stopPropagation();
      if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) {
        ev.preventDefault();
        sendInspectorChat(chatInp.value);
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        chatOpen = false;
        renderChatUI();
      }
    };
    chatInp.onkeyup = function (ev) { ev.stopPropagation(); };
    chatInp.onkeypress = function (ev) { ev.stopPropagation(); };

    var sendB = document.createElement('button');
    sendB.type = 'button';
    sendB.disabled = chatLoading;
    sendB.textContent = '전송';
    sendB.style.cssText =
      'height:34px;padding:0 13px;border-radius:11px;border:0;background:' +
      (chatLoading ? '#334155' : '#2563eb') +
      ';color:#ffffff;font-family:inherit;font-size:11.5px;font-weight:800;cursor:' +
      (chatLoading ? 'wait' : 'pointer') +
      ';flex-shrink:0;';
    sendB.onclick = function (ev) {
      ev.stopPropagation();
      sendInspectorChat(chatInp.value);
    };

    inpRow.appendChild(chatInp);
    inpRow.appendChild(sendB);

    if (scrollToEnd && chatListBox) {
      setTimeout(function () {
        chatListBox.scrollTop = chatListBox.scrollHeight;
      }, 10);
    }
    if (!chatLoading) {
      setTimeout(function () {
        if (chatOpen) chatInp.focus();
      }, 15);
    }
  }

  function mkBtn(txt, active, color, fn) {
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = txt;
    b.style.cssText =
      'border:none;cursor:pointer;padding:4px 9px;border-radius:999px;font-family:inherit;font-size:11px;font-weight:800;line-height:1.3;transition:all 0.15s;touch-action:manipulation;' +
      (active ? 'background:' + (color || '#2563eb') + ';color:#ffffff;' : 'background:rgba(255,255,255,0.08);color:#cbd5e1;');
    b.onclick = function (e) {
      e.stopPropagation();
      fn();
    };
    hud.appendChild(b);
  }

  function renderHud() {
    hud.innerHTML = '';
    hud.style.top = hudLeft ? 'auto' : '12px';
    hud.style.bottom = hudLeft ? '12px' : 'auto';
    hud.style.right = hudLeft ? 'auto' : '12px';
    hud.style.left = hudLeft ? '12px' : 'auto';
    hud.style.justifyContent = hudLeft ? 'flex-start' : 'flex-end';

    mkBtn('핵심UI', mode === 'ui', '#0284c7', function () {
      mode = 'ui';
      applyOutlines();
      renderHud();
    });
    mkBtn('전체선', mode === 'all', '#6366f1', function () {
      mode = 'all';
      applyOutlines();
      renderHud();
    });
    mkBtn('선끄기', mode === 'hover', '#475569', function () {
      mode = 'hover';
      applyOutlines();
      renderHud();
    });
    mkBtn(guides ? '정렬선 ON' : '정렬선 OFF', guides, '#e11d48', function () {
      guides = !guides;
      if (curEl) inspectEl(curEl, curFrame, null, null, false);
      renderHud();
    });
    mkBtn(vRef ? '세로기준 ON' : '세로기준 OFF', vRef, '#ca8a04', function () {
      vRef = !vRef;
      updateRefLine();
      if (curEl) inspectEl(curEl, curFrame, null, null, false);
      renderHud();
    });
    if (isUltra && !isCoarse) {
      mkBtn(
        auditItems.length > 0 ? '🎯 시안대조(' + auditItems.length + ')' : '🎯 시안대조',
        panelOpen || auditItems.length > 0,
        '#dc2626',
        function () {
          panelOpen = !panelOpen;
          if (panelOpen) ensureBridge(false);
          renderHud();
          renderPanel();
        }
      );
    }
  mkBtn(isCoarse ? '📸 캡처' : '📸 캡처(Alt+S)', snipActive, '#0d9488', function () {
      startSnipCapture();
    });
    if (!isCoarse) {
      mkBtn('🎥 녹화(Alt+R)', recActive || isAliveStream(recStream), '#e11d48', function () {
        startRecordFlow();
      });
    }
    if (isCoarse || guardClick) {
      mkBtn(guardClick ? '클릭차단 ON' : '클릭차단 OFF', guardClick, '#d97706', function () {
        guardClick = !guardClick;
        renderHud();
      });
    }
    mkBtn(locked ? (isCoarse ? '고정됨' : '고정됨(~)') : isCoarse ? '고정' : '고정(~)', locked, '#dc2626', function () {
      locked = !locked;
      if (curEl) inspectEl(curEl, curFrame, null, null, false);
      renderHud();
    });
    mkBtn('⇄', false, '', function () {
      hudLeft = !hudLeft;
      renderHud();
      renderPanel();
    });
    mkBtn('✕', false, '', exitAll);
    updateRefLine();
    positionPanel();
    syncChatVisibility();
  }

  function exitAll() {
    closeChatZoom();
    closeChatProjDrop = null;
    activeChatSelWrap = null;
    closeRecordOverlay(false);
    releaseRecStream();
    closeSnipAll();
    stopAuditProgress();
    restoreAll();
    for (var i = 0; i < boundDocs.length; i++) {
      try {
        var bd = boundDocs[i];
        bd.doc.removeEventListener('mousemove', bd.onMove, true);
        bd.doc.removeEventListener('touchstart', bd.onTouch, { capture: true });
        bd.doc.removeEventListener('touchmove', bd.onTouch, { capture: true });
        bd.doc.removeEventListener('click', bd.onClick, true);
        bd.doc.removeEventListener('keydown', bd.onKey, true);
      } catch (e) {}
    }
    window.removeEventListener('scroll', onScroll, true);
    window.removeEventListener('resize', onScroll, true);
    closeProjDrop = null;
    activeSelWrap = null;
    window.removeEventListener('mousedown', onWinDown, true);
    window.removeEventListener('mousemove', onWinMove, true);
    window.removeEventListener('touchmove', onWinTouch, { capture: true });
    window.removeEventListener('mouseup', onWinUp, true);
    window.removeEventListener('touchend', onWinUp, true);
    window.removeEventListener('message', onBridgeMessage);
    if (bridgePopup && !bridgePopup.closed) {
      try { bridgePopup.close(); } catch (e) {}
    }
    if (host.parentNode) host.parentNode.removeChild(host);
    delete window.__qaInspectorExit;
  }

  window.__qaInspectorExit = exitAll;
  applyOutlines();
  renderHud();
})();