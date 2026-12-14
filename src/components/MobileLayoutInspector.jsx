import React, { useState, useEffect, useRef, useCallback } from 'react';

const SHARE_CACHE = 'qa-base-share-v1';
const SHARE_KEY = '/__qa_shared_screenshot__';

function rgbToHex(r, g, b) {
  return (
    '#' +
    [r, g, b]
      .map((v) => ('0' + Math.max(0, Math.min(255, Math.round(v))).toString(16)).slice(-2))
      .join('')
      .toUpperCase()
  );
}

function colorDist(data, idx, r0, g0, b0) {
  return Math.max(
    Math.abs(data[idx] - r0),
    Math.abs(data[idx + 1] - g0),
    Math.abs(data[idx + 2] - b0)
  );
}

function castRay(data, W, H, x, y, dx, dy, r0, g0, b0, tol) {
  let cx = x;
  let cy = y;
  while (cx + dx >= 0 && cx + dx < W && cy + dy >= 0 && cy + dy < H) {
    const nx = cx + dx;
    const ny = cy + dy;
    const idx = (ny * W + nx) * 4;
    if (colorDist(data, idx, r0, g0, b0) > tol) break;
    cx = nx;
    cy = ny;
  }
  return dx !== 0 ? cx : cy;
}

function analyzePixelLayout(imgData, ix, iy, tol = 22) {
  const { data, width: W, height: H } = imgData;
  const x = Math.max(0, Math.min(W - 1, Math.round(ix)));
  const y = Math.max(0, Math.min(H - 1, Math.round(iy)));
  const i0 = (y * W + x) * 4;
  const r0 = data[i0];
  const g0 = data[i0 + 1];
  const b0 = data[i0 + 2];
  const pointHex = rgbToHex(r0, g0, b0);

  const t0 = castRay(data, W, H, x, y, 0, -1, r0, g0, b0, tol);
  const b0Ray = castRay(data, W, H, x, y, 0, 1, r0, g0, b0, tol);
  const l0 = castRay(data, W, H, x, y, -1, 0, r0, g0, b0, tol);
  const r0Ray = castRay(data, W, H, x, y, 1, 0, r0, g0, b0, tol);

  let bgR = r0;
  let bgG = g0;
  let bgB = b0;
  let top = t0;
  let bot = b0Ray;
  let left = l0;
  let right = r0Ray;

  const maxGlyphSpan = Math.max(64, Math.round(H * 0.065));
  const stepOut = 4;
  if (b0Ray - t0 + 1 < maxGlyphSpan && t0 >= stepOut && b0Ray + stepOut < H) {
    const upIdx = ((t0 - stepOut) * W + x) * 4;
    const dnIdx = ((b0Ray + stepOut) * W + x) * 4;
    const ur = data[upIdx];
    const ug = data[upIdx + 1];
    const ub = data[upIdx + 2];
    if (
      colorDist(data, dnIdx, ur, ug, ub) <= tol &&
      colorDist(data, upIdx, r0, g0, b0) > tol
    ) {
      bgR = ur;
      bgG = ug;
      bgB = ub;
      top = castRay(data, W, H, x, t0 - stepOut, 0, -1, bgR, bgG, bgB, tol);
      bot = castRay(data, W, H, x, b0Ray + stepOut, 0, 1, bgR, bgG, bgB, tol);
      left = x;
      right = x;
    }
  }

  const tempH = bot - top + 1;
  const probeRows = [
    top + 4,
    bot - 4,
    top + Math.max(4, Math.floor(tempH * 0.2)),
    bot - Math.max(4, Math.floor(tempH * 0.2))
  ];
  for (let k = 0; k < probeRows.length; k++) {
    const py = probeRows[k];
    if (py >= 0 && py < H) {
      const pIdx = (py * W + x) * 4;
      if (colorDist(data, pIdx, bgR, bgG, bgB) <= tol) {
        const pl = castRay(data, W, H, x, py, -1, 0, bgR, bgG, bgB, tol);
        const pr = castRay(data, W, H, x, py, 1, 0, bgR, bgG, bgB, tol);
        if (pl < left) left = pl;
        if (pr > right) right = pr;
      }
    }
  }

  const midY = Math.round((top + bot) / 2);
  if (midY >= 0 && midY < H) {
    if (colorDist(data, (midY * W + left) * 4, bgR, bgG, bgB) <= tol) {
      left = castRay(data, W, H, left, midY, -1, 0, bgR, bgG, bgB, tol);
    }
    if (colorDist(data, (midY * W + right) * 4, bgR, bgG, bgB) <= tol) {
      right = castRay(data, W, H, right, midY, 1, 0, bgR, bgG, bgB, tol);
    }
  }

  const boxW = right - left + 1;
  const boxH = bot - top + 1;
  const bgHex = rgbToHex(bgR, bgG, bgB);

  let padTop = null;
  let padBottom = null;
  let padLeft = null;
  let padRight = null;
  let inkTop = null;
  let inkBot = null;

  if (boxH >= 16 && boxH <= Math.round(H * 0.28) && boxW >= 24) {
    const marginX = Math.max(4, Math.min(18, Math.floor(boxW * 0.04)));
    const marginY = Math.max(2, Math.min(8, Math.floor(boxH * 0.06)));
    const sx0 = Math.max(left + marginX, x - Math.min(140, Math.floor(boxW * 0.45)));
    const sx1 = Math.min(right - marginX, x + Math.min(140, Math.floor(boxW * 0.45)));
    const stepX = boxW > 360 ? 2 : 1;

    const scanWindow = (xStart, xEnd) => {
      let iT = null;
      let iB = null;
      let iL = xEnd + 1;
      let iR = xStart - 1;
      for (let yy = top + marginY; yy <= bot - marginY; yy++) {
        for (let xx = xStart; xx <= xEnd; xx += stepX) {
          if (colorDist(data, (yy * W + xx) * 4, bgR, bgG, bgB) > tol + 8) {
            if (iT === null) iT = yy;
            iB = yy;
            if (xx < iL) iL = xx;
            if (xx > iR) iR = xx;
          }
        }
      }
      return iT !== null ? { iT, iB, iL, iR } : null;
    };

    let found = scanWindow(sx0, sx1);
    if (!found && (sx0 > left + marginX || sx1 < right - marginX)) {
      found = scanWindow(left + marginX, right - marginX);
    }

    if (found && found.iB - found.iT + 1 < boxH - marginY * 2) {
      inkTop = found.iT;
      inkBot = found.iB;
      padTop = inkTop - top;
      padBottom = bot - inkBot;
      const fullFound =
        sx0 === left + marginX && sx1 === right - marginX
          ? found
          : scanWindow(left + marginX, right - marginX) || found;
      padLeft = fullFound.iL - left;
      padRight = right - fullFound.iR;
    }
  }

  return {
    x,
    y,
    left,
    top,
    right,
    bot,
    boxW,
    boxH,
    padTop,
    padBottom,
    padLeft,
    padRight,
    inkTop,
    inkBot,
    bgHex,
    pointHex
  };
}

export function MobileLayoutInspector({ shareKey, onClose }) {
  const [imgSrc, setImgSrc] = useState('');
  const [natSize, setNatSize] = useState({ w: 0, h: 0 });
  const [stageRect, setStageRect] = useState({ left: 0, top: 0, w: 0, h: 0, srLeft: 0, srTop: 0 });
  const [toolMode, setToolMode] = useState('snap');
  const [unitMode, setUnitMode] = useState('dp');
  const [showGuides, setShowGuides] = useState(true);
  const [showLoupe, setShowLoupe] = useState(true);
  const [locked, setLocked] = useState(false);
  const [hudBottom, setHudBottom] = useState(false);
  const [cursor, setCursor] = useState(null);
  const [measure, setMeasure] = useState(null);
  const [pinnedGuides, setPinnedGuides] = useState([]);
  const [rulerPts, setRulerPts] = useState({ a: null, b: null, done: false });
  const [view, setView] = useState({ scale: 1, tx: 0, ty: 0 });
  const [loading, setLoading] = useState(true);

  const stageRef = useRef(null);
  const imgDataRef = useRef(null);
  const offCanvasRef = useRef(null);
  const loupeCanvasRef = useRef(null);
  const fileInputRef = useRef(null);
  const pinchRef = useRef(null);

  const loadImageUrl = useCallback((url) => {
    setImgSrc((prev) => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return url;
    });
    setCursor(null);
    setMeasure(null);
    setPinnedGuides([]);
    setRulerPts({ a: null, b: null, done: false });
    setLocked(false);
    setView({ scale: 1, tx: 0, ty: 0 });
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        if ('caches' in window) {
          const cache = await caches.open(SHARE_CACHE);
          const res = await cache.match(SHARE_KEY);
          if (res && !cancelled) {
            const blob = await res.blob();
            if (blob && blob.size > 0) {
              loadImageUrl(URL.createObjectURL(blob));
              setLoading(false);
              return;
            }
          }
        }
      } catch (e) {
        console.warn('[LayoutInspector] 캐시 로드 실패:', e);
      }
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [shareKey, loadImageUrl]);

  useEffect(() => {
    const onPaste = (e) => {
      const items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const f = items[i].getAsFile();
          if (f) loadImageUrl(URL.createObjectURL(f));
          break;
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [loadImageUrl]);

  const recalcFit = useCallback((nw, nh) => {
    if (!stageRef.current || !nw || !nh) return;
    const sr = stageRef.current.getBoundingClientRect();
    const sw = sr.width;
    const sh = sr.height;
    const ratio = Math.min(sw / nw, sh / nh);
    const w = nw * ratio;
    const h = nh * ratio;
    setStageRect({
      left: (sw - w) / 2,
      top: (sh - h) / 2,
      w,
      h,
      srLeft: sr.left,
      srTop: sr.top
    });
  }, []);

  const handleImgLoad = (e) => {
    const img = e.currentTarget;
    const nw = img.naturalWidth;
    const nh = img.naturalHeight;
    setNatSize({ w: nw, h: nh });

    const cv = document.createElement('canvas');
    cv.width = nw;
    cv.height = nh;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    offCanvasRef.current = cv;
    imgDataRef.current = ctx.getImageData(0, 0, nw, nh);
    recalcFit(nw, nh);
  };

  useEffect(() => {
    const onResize = () => recalcFit(natSize.w, natSize.h);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [natSize, recalcFit]);

  useEffect(() => {
    if (!showLoupe || !cursor || !offCanvasRef.current || !loupeCanvasRef.current) return;
    const lcv = loupeCanvasRef.current;
    const ctx = lcv.getContext('2d');
    const size = 104;
    const srcSpan = 26;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(
      offCanvasRef.current,
      Math.round(cursor.ix - srcSpan / 2),
      Math.round(cursor.iy - srcSpan / 2),
      srcSpan,
      srcSpan,
      0,
      0,
      size,
      size
    );
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.9)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(size / 2, 0);
    ctx.lineTo(size / 2, size);
    ctx.moveTo(0, size / 2);
    ctx.lineTo(size, size / 2);
    ctx.stroke();
  }, [cursor, showLoupe]);

  const clientToImageCoords = useCallback(
    (clientX, clientY) => {
      if (!stageRef.current || !stageRect.w || !natSize.w) return null;
      const sr = stageRef.current.getBoundingClientRect();
      const localX = (clientX - sr.left - view.tx) / view.scale;
      const localY = (clientY - sr.top - view.ty) / view.scale;
      const ix = ((localX - stageRect.left) / stageRect.w) * natSize.w;
      const iy = ((localY - stageRect.top) / stageRect.h) * natSize.h;
      if (ix < 0 || iy < 0 || ix >= natSize.w || iy >= natSize.h) return null;
      return { ix, iy, clientX, clientY };
    },
    [stageRect, natSize, view]
  );

  const imgToScreenX = (ix) =>
    stageRect.srLeft + (stageRect.left + (ix / (natSize.w || 1)) * stageRect.w) * view.scale + view.tx;
  const imgToScreenY = (iy) =>
    stageRect.srTop + (stageRect.top + (iy / (natSize.h || 1)) * stageRect.h) * view.scale + view.ty;

  const dprScale = natSize.w && stageRect.w ? natSize.w / stageRect.w : 1;
  const fmtVal = (pxVal) => {
    if (pxVal === null || pxVal === undefined) return '-';
    if (unitMode === 'px') return Math.round(pxVal);
    return Math.round((pxVal / dprScale) * 10) / 10;
  };
  const unitLabel = unitMode === 'px' ? 'px' : 'dp';

  const inspectAt = useCallback(
    (clientX, clientY, isTapStart = false) => {
      if (locked || !imgDataRef.current) return;
      const pt = clientToImageCoords(clientX, clientY);
      if (!pt) return;
      setCursor(pt);

      if (toolMode === 'snap') {
        const res = analyzePixelLayout(imgDataRef.current, pt.ix, pt.iy);
        setMeasure(res);
      } else if (toolMode === 'ruler') {
        setRulerPts((prev) => {
          if (isTapStart && (!prev.a || (prev.a && prev.b && prev.done))) {
            return { a: { ix: pt.ix, iy: pt.iy }, b: null, done: false };
          }
          if (prev.a) {
            return { ...prev, b: { ix: pt.ix, iy: pt.iy }, done: false };
          }
          return { a: { ix: pt.ix, iy: pt.iy }, b: null, done: false };
        });
      }
    },
    [locked, clientToImageCoords, toolMode]
  );

  const handleTouchStart = (e) => {
    if (!imgSrc) return;
    if (e.touches.length === 2) {
      const [t1, t2] = [e.touches[0], e.touches[1]];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      const midX = (t1.clientX + t2.clientX) / 2;
      const midY = (t1.clientY + t2.clientY) / 2;
      pinchRef.current = {
        dist,
        midX,
        midY,
        scale: view.scale,
        tx: view.tx,
        ty: view.ty
      };
      return;
    }
    if (e.touches.length === 1) {
      inspectAt(e.touches[0].clientX, e.touches[0].clientY, true);
    }
  };

  const handleTouchMove = (e) => {
    if (!imgSrc) return;
    if (e.touches.length === 2 && pinchRef.current) {
      const [t1, t2] = [e.touches[0], e.touches[1]];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      const midX = (t1.clientX + t2.clientX) / 2;
      const midY = (t1.clientY + t2.clientY) / 2;
      const p = pinchRef.current;
      const nextScale = Math.max(1, Math.min(5, (dist / (p.dist || 1)) * p.scale));
      if (nextScale === 1) {
        setView({ scale: 1, tx: 0, ty: 0 });
      } else {
        const sr = stageRef.current.getBoundingClientRect();
        const originX = p.midX - sr.left;
        const originY = p.midY - sr.top;
        const ratio = nextScale / p.scale;
        const nextTx = midX - sr.left - (originX - p.tx) * ratio;
        const nextTy = midY - sr.top - (originY - p.ty) * ratio;
        setView({ scale: nextScale, tx: nextTx, ty: nextTy });
      }
      return;
    }
    if (e.touches.length === 1 && !pinchRef.current) {
      inspectAt(e.touches[0].clientX, e.touches[0].clientY, false);
    }
  };

  const handleTouchEnd = (e) => {
    if (e.touches.length < 2) {
      pinchRef.current = null;
    }
    if (e.touches.length === 0 && toolMode === 'ruler') {
      setRulerPts((prev) => (prev.a && prev.b ? { ...prev, done: true } : prev));
    }
  };

  const handleMouseDown = (e) => {
    if (e.button !== 0) return;
    inspectAt(e.clientX, e.clientY, true);
  };

  const handleMouseMove = (e) => {
    if (toolMode === 'ruler' && e.buttons !== 1) return;
    inspectAt(e.clientX, e.clientY, false);
  };

  const handleMouseUp = () => {
    if (toolMode === 'ruler') {
      setRulerPts((prev) => (prev.a && prev.b ? { ...prev, done: true } : prev));
    }
  };

  const pinGuide = (axis) => {
    if (!cursor) return;
    setPinnedGuides((prev) => [
      ...prev,
      ...(axis === 'both'
        ? [
            { id: Date.now() + '_h', axis: 'h', pos: cursor.iy },
            { id: Date.now() + '_v', axis: 'v', pos: cursor.ix }
          ]
        : [{ id: Date.now() + '_' + axis, axis, pos: axis === 'h' ? cursor.iy : cursor.ix }])
    ]);
  };

  const padDiff =
    measure && measure.padTop !== null && measure.padBottom !== null
      ? Math.abs(measure.padTop - measure.padBottom)
      : 0;
  const padDiffFormatted = fmtVal(padDiff);
  const hasAsymmetry =
    measure &&
    measure.padTop !== null &&
    (unitMode === 'dp' ? padDiffFormatted >= 1.5 : padDiffFormatted >= 3);

  const touchInLowerHalf =
    cursor && typeof window !== 'undefined' ? cursor.clientY > window.innerHeight * 0.52 : false;

  return (
    <div className="fixed inset-0 z-[9999] bg-[#050505] text-white select-none overflow-hidden font-sans">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files && e.target.files[0];
          if (f) loadImageUrl(URL.createObjectURL(f));
          e.target.value = '';
        }}
      />

      <div
        ref={stageRef}
        className="relative w-full h-full touch-none overflow-hidden flex items-center justify-center"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
      >
        {loading ? (
          <div className="text-sm text-slate-400 font-semibold">공유된 스크린샷 불러오는 중...</div>
        ) : !imgSrc ? (
          <div className="flex flex-col items-center gap-4 px-6 text-center max-w-sm">
            <div className="w-14 h-14 rounded-2xl bg-slate-900 border border-white/15 flex items-center justify-center text-2xl">
              📐
            </div>
            <div className="text-base font-bold text-white">스샷 레이아웃 인스펙터</div>
            <p className="text-xs text-slate-400 leading-relaxed">
              모바일에서 스크린샷 촬영 직후 <b>[공유 ➔ QA BASE]</b>를 누르면 이곳에 1:1 풀스크린으로 즉시 열립니다.
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current && fileInputRef.current.click()}
              className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-extrabold shadow-lg"
            >
              갤러리에서 스샷 직접 열기
            </button>
          </div>
        ) : (
          <>
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                transformOrigin: '0 0',
                transform: `translate(${view.tx}px, ${view.ty}px) scale(${view.scale})`
              }}
            >
              <img
                src={imgSrc}
                alt="공유된 검증 스크린샷"
                onLoad={handleImgLoad}
                draggable={false}
                style={{
                  position: 'absolute',
                  left: stageRect.left,
                  top: stageRect.top,
                  width: stageRect.w,
                  height: stageRect.h
                }}
              />
            </div>

            {pinnedGuides.map((g) =>
              g.axis === 'h' ? (
                <div
                  key={g.id}
                  style={{ top: Math.round(imgToScreenY(g.pos)) }}
                  className="fixed left-0 right-0 h-0 border-t border-amber-400/95 pointer-events-none"
                >
                  <span className="absolute left-2 -top-4 px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[10px] font-extrabold">
                    Y {fmtVal(g.pos)}
                  </span>
                </div>
              ) : (
                <div
                  key={g.id}
                  style={{ left: Math.round(imgToScreenX(g.pos)) }}
                  className="fixed top-0 bottom-0 w-0 border-l border-amber-400/95 pointer-events-none"
                >
                  <span className="absolute top-14 left-1 px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[10px] font-extrabold">
                    X {fmtVal(g.pos)}
                  </span>
                </div>
              )
            )}

            {toolMode === 'snap' && measure && stageRect.w > 0 && (
              <>
                {showGuides && (
                  <>
                    <div
                      style={{ top: Math.round(imgToScreenY(measure.top)) }}
                      className="fixed left-0 right-0 h-0 border-t border-dashed border-sky-400/70 pointer-events-none"
                    />
                    <div
                      style={{ top: Math.round(imgToScreenY(measure.bot + 1)) }}
                      className="fixed left-0 right-0 h-0 border-t border-dashed border-sky-400/70 pointer-events-none"
                    />
                    <div
                      style={{ left: Math.round(imgToScreenX(measure.left)) }}
                      className="fixed top-0 bottom-0 w-0 border-l border-dashed border-sky-400/70 pointer-events-none"
                    />
                    <div
                      style={{ left: Math.round(imgToScreenX(measure.right + 1)) }}
                      className="fixed top-0 bottom-0 w-0 border-l border-dashed border-sky-400/70 pointer-events-none"
                    />
                    <div
                      style={{ top: Math.round(imgToScreenY((measure.top + measure.bot + 1) / 2)) }}
                      className="fixed left-0 right-0 h-0 border-t border-dashed border-rose-500/95 pointer-events-none"
                    />
                  </>
                )}

                <div
                  style={{
                    position: 'fixed',
                    left: imgToScreenX(measure.left),
                    top: imgToScreenY(measure.top),
                    width: Math.max(1, imgToScreenX(measure.right + 1) - imgToScreenX(measure.left)),
                    height: Math.max(1, imgToScreenY(measure.bot + 1) - imgToScreenY(measure.top)),
                    boxSizing: 'border-box',
                    borderStyle: 'solid',
                    borderColor: 'rgba(34, 197, 94, 0.36)',
                    borderTopWidth:
                      measure.padTop !== null
                        ? Math.max(0, imgToScreenY(measure.inkTop) - imgToScreenY(measure.top))
                        : 0,
                    borderBottomWidth:
                      measure.padBottom !== null
                        ? Math.max(0, imgToScreenY(measure.bot + 1) - imgToScreenY(measure.inkBot + 1))
                        : 0,
                    borderLeftWidth: 0,
                    borderRightWidth: 0,
                    background: 'rgba(56, 189, 248, 0.14)',
                    outline: '1.5px solid #38bdf8',
                    pointerEvents: 'none'
                  }}
                />
              </>
            )}

            {toolMode === 'guides' && cursor && (
              <>
                <div
                  style={{ top: Math.round(imgToScreenY(cursor.iy)) }}
                  className="fixed left-0 right-0 h-0 border-t border-dashed border-rose-400 pointer-events-none"
                />
                <div
                  style={{ left: Math.round(imgToScreenX(cursor.ix)) }}
                  className="fixed top-0 bottom-0 w-0 border-l border-dashed border-sky-400 pointer-events-none"
                />
              </>
            )}

            {toolMode === 'ruler' && rulerPts.a && (
              <svg className="fixed inset-0 w-full h-full pointer-events-none">
                {rulerPts.b && (
                  <>
                    <line
                      x1={imgToScreenX(rulerPts.a.ix)}
                      y1={imgToScreenY(rulerPts.a.iy)}
                      x2={imgToScreenX(rulerPts.b.ix)}
                      y2={imgToScreenY(rulerPts.a.iy)}
                      stroke="#38bdf8"
                      strokeWidth="1.5"
                      strokeDasharray="4 3"
                    />
                    <line
                      x1={imgToScreenX(rulerPts.b.ix)}
                      y1={imgToScreenY(rulerPts.a.iy)}
                      x2={imgToScreenX(rulerPts.b.ix)}
                      y2={imgToScreenY(rulerPts.b.iy)}
                      stroke="#4ade80"
                      strokeWidth="1.5"
                      strokeDasharray="4 3"
                    />
                    <line
                      x1={imgToScreenX(rulerPts.a.ix)}
                      y1={imgToScreenY(rulerPts.a.iy)}
                      x2={imgToScreenX(rulerPts.b.ix)}
                      y2={imgToScreenY(rulerPts.b.iy)}
                      stroke="#f43f5e"
                      strokeWidth="2"
                    />
                  </>
                )}
                <circle
                  cx={imgToScreenX(rulerPts.a.ix)}
                  cy={imgToScreenY(rulerPts.a.iy)}
                  r="4.5"
                  fill="#38bdf8"
                />
                {rulerPts.b && (
                  <circle
                    cx={imgToScreenX(rulerPts.b.ix)}
                    cy={imgToScreenY(rulerPts.b.iy)}
                    r="4.5"
                    fill="#f43f5e"
                  />
                )}
              </svg>
            )}
          </>
        )}
      </div>

      {imgSrc && showLoupe && cursor && (
        <div
          style={{
            top: touchInLowerHalf ? (hudBottom ? 14 : 64) : 'auto',
            bottom: touchInLowerHalf ? 'auto' : hudBottom ? 74 : 16,
            left: cursor.clientX > (typeof window !== 'undefined' ? window.innerWidth * 0.5 : 180) ? 12 : 'auto',
            right: cursor.clientX > (typeof window !== 'undefined' ? window.innerWidth * 0.5 : 180) ? 'auto' : 12
          }}
          className="fixed z-30 pointer-events-none rounded-2xl overflow-hidden border-2 border-white/25 shadow-2xl bg-slate-950"
        >
          <canvas ref={loupeCanvasRef} width={104} height={104} className="block w-[92px] h-[92px]" />
          <div className="bg-slate-950/95 text-[10px] font-extrabold text-center py-0.5 text-sky-300 border-t border-white/10">
            {Math.round(cursor.ix)}, {Math.round(cursor.iy)}
          </div>
        </div>
      )}

      {imgSrc && toolMode === 'snap' && measure && (
        <div
          style={{
            top: touchInLowerHalf ? (hudBottom ? 14 : 64) : 'auto',
            bottom: touchInLowerHalf ? 'auto' : hudBottom ? 74 : 16
          }}
          className="fixed left-3 right-3 mx-auto max-w-[360px] z-20 pointer-events-none bg-slate-900/95 text-white px-3.5 py-2.5 rounded-2xl border border-white/20 shadow-2xl backdrop-blur-md text-xs leading-relaxed"
        >
          <div className="flex items-center justify-between gap-2 border-b border-white/15 pb-1.5 mb-1.5">
            <span className="font-extrabold text-sky-400 flex items-center gap-1.5">
              감지 영역 ({unitLabel.toUpperCase()})
              {locked && (
                <span className="bg-red-500 text-white px-1.5 py-0.5 rounded text-[10px] font-extrabold">
                  고정됨
                </span>
              )}
            </span>
            <span className="font-extrabold text-yellow-300 text-[13px]">
              {fmtVal(measure.boxW)} × {fmtVal(measure.boxH)}
              {unitLabel}
            </span>
          </div>

          {measure.padTop !== null ? (
            <>
              <div className="text-slate-200">
                <span className="text-emerald-400 font-bold">상·하 여백:</span>{' '}
                <b className="text-white font-extrabold">
                  상 {fmtVal(measure.padTop)} / 하 {fmtVal(measure.padBottom)}
                  {unitLabel}
                </b>
                {hasAsymmetry && (
                  <span className="ml-1.5 text-yellow-300 font-extrabold">
                    (상하차 {padDiffFormatted}
                    {unitLabel})
                  </span>
                )}
              </div>
              <div className="text-slate-200">
                <span className="text-orange-400 font-bold">좌·우 여백:</span>{' '}
                <b className="text-white font-extrabold">
                  좌 {fmtVal(measure.padLeft)} / 우 {fmtVal(measure.padRight)}
                  {unitLabel}
                </b>
              </div>
            </>
          ) : (
            <div className="text-slate-300">
              <span className="text-emerald-400 font-bold">구간 크기:</span>{' '}
              <b className="text-white font-extrabold">
                가로 {fmtVal(measure.boxW)}
                {unitLabel} · 세로 {fmtVal(measure.boxH)}
                {unitLabel}
              </b>
            </div>
          )}

          <div className="text-slate-300 flex items-center gap-2 mt-0.5">
            <span className="text-slate-400 font-bold">배경:</span>
            <span
              className="inline-block w-3 h-3 rounded-sm border border-white/30"
              style={{ backgroundColor: measure.bgHex }}
            />
            <b className="text-white font-bold">{measure.bgHex}</b>
            <span className="text-slate-500">·</span>
            <span className="text-slate-400 font-bold">터치점:</span>
            <b className="text-sky-300 font-bold">{measure.pointHex}</b>
          </div>
        </div>
      )}

      {imgSrc && toolMode === 'guides' && (
        <div
          style={{
            top: hudBottom ? 14 : 'auto',
            bottom: hudBottom ? 'auto' : 16
          }}
          className="fixed left-3 right-3 mx-auto max-w-[370px] z-20 flex items-center justify-between gap-1.5 bg-slate-900/95 px-3 py-2 rounded-2xl border border-white/20 shadow-2xl backdrop-blur-md text-[11px] font-bold"
        >
          <span className="text-slate-300 truncate">
            {cursor
              ? `X ${fmtVal(cursor.ix)} · Y ${fmtVal(cursor.iy)}${unitLabel}`
              : '화면을 드래그해 기준선 위치 지정'}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => pinGuide('h')}
              className="px-2 py-1 rounded-lg bg-rose-600 text-white font-extrabold"
            >
              +가로선
            </button>
            <button
              type="button"
              onClick={() => pinGuide('v')}
              className="px-2 py-1 rounded-lg bg-sky-600 text-white font-extrabold"
            >
              +세로선
            </button>
            {pinnedGuides.length > 0 && (
              <button
                type="button"
                onClick={() => setPinnedGuides([])}
                className="px-2 py-1 rounded-lg bg-slate-700 text-slate-200 font-extrabold"
              >
                초기화({pinnedGuides.length})
              </button>
            )}
          </div>
        </div>
      )}

      {imgSrc && toolMode === 'ruler' && rulerPts.a && rulerPts.b && (
        <div
          style={{
            top: touchInLowerHalf ? (hudBottom ? 14 : 64) : 'auto',
            bottom: touchInLowerHalf ? 'auto' : hudBottom ? 74 : 16
          }}
          className="fixed left-3 right-3 mx-auto max-w-[350px] z-20 pointer-events-none bg-slate-900/95 px-3.5 py-2.5 rounded-2xl border border-white/20 shadow-2xl text-xs"
        >
          <div className="flex items-center justify-between font-extrabold">
            <span className="text-sky-400">
              가로 ΔX: <b className="text-white">{fmtVal(Math.abs(rulerPts.b.ix - rulerPts.a.ix))}{unitLabel}</b>
            </span>
            <span className="text-emerald-400">
              세로 ΔY: <b className="text-white">{fmtVal(Math.abs(rulerPts.b.iy - rulerPts.a.iy))}{unitLabel}</b>
            </span>
            <span className="text-yellow-300">
              직선:{' '}
              {fmtVal(
                Math.hypot(rulerPts.b.ix - rulerPts.a.ix, rulerPts.b.iy - rulerPts.a.iy)
              )}
              {unitLabel}
            </span>
          </div>
        </div>
      )}

      <div
        style={{
          top: hudBottom ? 'auto' : 10,
          bottom: hudBottom ? 12 : 'auto'
        }}
        className="fixed left-2.5 right-2.5 z-40 mx-auto max-w-[520px] flex flex-wrap items-center justify-end gap-1 bg-slate-900/95 px-2 py-1.5 rounded-2xl border border-white/20 shadow-2xl backdrop-blur-md text-[11px] font-extrabold"
      >
        <button
          type="button"
          onClick={() => setToolMode('snap')}
          className={`px-2.5 py-1 rounded-full ${
            toolMode === 'snap' ? 'bg-sky-600 text-white' : 'bg-white/10 text-slate-300'
          }`}
        >
          자동스냅
        </button>
        <button
          type="button"
          onClick={() => setToolMode('guides')}
          className={`px-2.5 py-1 rounded-full ${
            toolMode === 'guides' ? 'bg-indigo-600 text-white' : 'bg-white/10 text-slate-300'
          }`}
        >
          기준선({pinnedGuides.length})
        </button>
        <button
          type="button"
          onClick={() => setToolMode('ruler')}
          className={`px-2.5 py-1 rounded-full ${
            toolMode === 'ruler' ? 'bg-rose-600 text-white' : 'bg-white/10 text-slate-300'
          }`}
        >
          2점자
        </button>
        <button
          type="button"
          onClick={() => setUnitMode((u) => (u === 'dp' ? 'px' : 'dp'))}
          className="px-2.5 py-1 rounded-full bg-amber-600/90 text-white"
        >
          {unitMode === 'dp' ? 'DP(가이드)' : '원본PX'}
        </button>
        {toolMode === 'snap' && (
          <button
            type="button"
            onClick={() => setShowGuides((g) => !g)}
            className={`px-2.5 py-1 rounded-full ${
              showGuides ? 'bg-pink-600 text-white' : 'bg-white/10 text-slate-300'
            }`}
          >
            {showGuides ? '정렬선ON' : '정렬선OFF'}
          </button>
        )}
        <button
          type="button"
          onClick={() => setShowLoupe((v) => !v)}
          className={`px-2 py-1 rounded-full ${
            showLoupe ? 'bg-emerald-600 text-white' : 'bg-white/10 text-slate-300'
          }`}
        >
          돋보기
        </button>
        <button
          type="button"
          onClick={() => setLocked((l) => !l)}
          className={`px-2.5 py-1 rounded-full ${
            locked ? 'bg-red-600 text-white' : 'bg-white/10 text-slate-300'
          }`}
        >
          {locked ? '고정됨' : '고정'}
        </button>
        {view.scale > 1.02 && (
          <button
            type="button"
            onClick={() => setView({ scale: 1, tx: 0, ty: 0 })}
            className="px-2 py-1 rounded-full bg-violet-600 text-white"
          >
            {Math.round(view.scale * 100)}%↺
          </button>
        )}
        <button
          type="button"
          onClick={() => fileInputRef.current && fileInputRef.current.click()}
          className="px-2 py-1 rounded-full bg-white/10 text-slate-200"
          title="다른 스샷 열기"
        >
          📷
        </button>
        <button
          type="button"
          onClick={() => setHudBottom((b) => !b)}
          className="px-2 py-1 rounded-full bg-white/10 text-slate-200"
          title="컨트롤 바 상하 이동"
        >
          ⇄
        </button>
        <button
          type="button"
          onClick={onClose}
          className="px-2.5 py-1 rounded-full bg-white/15 text-white"
          title="닫기"
        >
          ✕
        </button>
      </div>
    </div>
  );
}