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

  // 인접 요소(또는 화면 끝)까지의 바깥 마진(상·우·하·좌) 및 모서리 곡률 측정
  const stepM = 3;
  const midX = (left + right) >> 1;
  let marginTop = top;
  if (top >= stepM) {
    const idxT = ((top - stepM) * W + midX) * 4;
    const hitY = castRay(data, W, H, midX, top - stepM, 0, -1, data[idxT], data[idxT + 1], data[idxT + 2], tol);
    marginTop = Math.max(0, top - hitY);
  }
  let marginBottom = H - 1 - bot;
  if (bot + stepM < H) {
    const idxB = ((bot + stepM) * W + midX) * 4;
    const hitY = castRay(data, W, H, midX, bot + stepM, 0, 1, data[idxB], data[idxB + 1], data[idxB + 2], tol);
    marginBottom = Math.max(0, hitY - bot);
  }
  let marginLeft = left;
  if (left >= stepM) {
    const idxL = (midY * W + (left - stepM)) * 4;
    const hitX = castRay(data, W, H, left - stepM, midY, -1, 0, data[idxL], data[idxL + 1], data[idxL + 2], tol);
    marginLeft = Math.max(0, left - hitX);
  }
  let marginRight = W - 1 - right;
  if (right + stepM < W) {
    const idxR = (midY * W + (right + stepM)) * 4;
    const hitX = castRay(data, W, H, right + stepM, midY, 1, 0, data[idxR], data[idxR + 1], data[idxR + 2], tol);
    marginRight = Math.max(0, hitX - right);
  }

  let radiusPx = 0;
  const minSide = Math.min(boxW, boxH);
  if (minSide >= 12) {
    const maxDiag = Math.min(Math.ceil(minSide * 0.165) + 2, 80);
    const corners = [
      [left, top, 1, 1],
      [right, top, -1, 1],
      [left, bot, 1, -1],
      [right, bot, -1, -1]
    ];
    const insets = [];
    for (let c = 0; c < 4; c++) {
      const [cx0, cy0, dx, dy] = corners[c];
      let lastOut = -1;
      for (let k = 0; k <= maxDiag; k++) {
        const px = cx0 + dx * k;
        const py = cy0 + dy * k;
        if (px < 0 || px >= W || py < 0 || py >= H) break;
        if (colorDist(data, (py * W + px) * 4, bgR, bgG, bgB) > tol) {
          lastOut = k;
        }
      }
      insets.push(lastOut + 1);
    }
    insets.sort((a, b) => a - b);
    const diagK = insets[1];
    if (diagK >= 2) {
      radiusPx = Math.min(Math.round(minSide / 2), Math.round(diagK / 0.2929));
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
    marginTop,
    marginRight,
    marginBottom,
    marginLeft,
    radiusPx,
    inkTop,
    inkBot,
    bgHex,
    pointHex
  };
}

function buildBoxMeasurement(imgData, box, allBoxes, dpr, tol = 22) {
  const { data, width: W, height: H } = imgData;
  const left = box.x0;
  const top = box.y0;
  const right = box.x1;
  const bot = box.y1;
  const boxW = box.w;
  const boxH = box.h;
  const midX = (left + right) >> 1;
  const midY = (top + bot) >> 1;

  // 요소 대표 배경색 및 중심점 색상 추출
  const cIdx = (midY * W + midX) * 4;
  const pointHex = rgbToHex(data[cIdx], data[cIdx + 1], data[cIdx + 2]);
  const insetX = Math.min(right, left + Math.max(2, Math.min(10, boxW >> 3)));
  const insetY = Math.min(bot, top + Math.max(2, Math.min(10, boxH >> 3)));
  const bIdx = (insetY * W + insetX) * 4;
  const bgR = data[bIdx];
  const bgG = data[bIdx + 1];
  const bgB = data[bIdx + 2];
  const bgHex =
    box.kind === 'text' && top >= 2
      ? rgbToHex(
          data[((top - 2) * W + midX) * 4],
          data[((top - 2) * W + midX) * 4 + 1],
          data[((top - 2) * W + midX) * 4 + 2]
        )
      : rgbToHex(bgR, bgG, bgB);

  // 1) 내부 자식 요소(텍스트/아이콘) 기반 정밀 패딩 계산
  let padTop = null;
  let padRight = null;
  let padBottom = null;
  let padLeft = null;
  let innerFont = box.fontInfo || null;

  if (box.kind === 'ctrl' || box.kind === 'layout') {
    let cL = Infinity;
    let cT = Infinity;
    let cR = -Infinity;
    let cB = -Infinity;
    let childCount = 0;

    for (let i = 0; i < allBoxes.length; i++) {
      const cb = allBoxes[i];
      if (cb === box) continue;
      if (
        cb.x0 >= left + 1 &&
        cb.x1 <= right - 1 &&
        cb.y0 >= top + 1 &&
        cb.y1 <= bot - 1 &&
        (cb.kind === 'text' || cb.kind === 'media' || cb.kind === 'ctrl')
      ) {
        if (cb.x0 < cL) cL = cb.x0;
        if (cb.y0 < cT) cT = cb.y0;
        if (cb.x1 > cR) cR = cb.x1;
        if (cb.y1 > cB) cB = cb.y1;
        if (!innerFont && cb.fontInfo) innerFont = cb.fontInfo;
        childCount++;
      }
    }

    if (childCount > 0) {
      padTop = cT - top;
      padBottom = bot - cB;
      padLeft = cL - left;
      padRight = right - cR;
    } else if (box.kind === 'ctrl') {
      const fallback = analyzePixelLayout(imgData, midX, midY, tol);
      padTop = fallback.padTop;
      padRight = fallback.padRight;
      padBottom = fallback.padBottom;
      padLeft = fallback.padLeft;
    }
  }

  // 2) 감싸고 있는 부모 박스 또는 인접 형제 박스까지의 실제 마진(간격) 계산
  let parent = null;
  for (let i = 0; i < allBoxes.length; i++) {
    const pb = allBoxes[i];
    if (pb === box) continue;
    if (pb.x0 <= left && pb.y0 <= top && pb.x1 >= right && pb.y1 >= bot && pb.w * pb.h > boxW * boxH * 1.15) {
      if (!parent || pb.w * pb.h < parent.w * parent.h) parent = pb;
    }
  }

  let marginTop = parent ? top - parent.y0 : top;
  let marginBottom = parent ? parent.y1 - bot : H - 1 - bot;
  let marginLeft = parent ? left - parent.x0 : left;
  let marginRight = parent ? parent.x1 - right : W - 1 - right;

  for (let i = 0; i < allBoxes.length; i++) {
    const sb = allBoxes[i];
    if (sb === box || sb === parent) continue;
    // 자기 자식 요소는 제외
    if (sb.x0 >= left && sb.x1 <= right && sb.y0 >= top && sb.y1 <= bot) continue;
    // 자기 부모 요소도 제외
    if (sb.x0 <= left && sb.x1 >= right && sb.y0 <= top && sb.y1 >= bot) continue;

    const xOverlap = Math.min(right, sb.x1) - Math.max(left, sb.x0);
    const yOverlap = Math.min(bot, sb.y1) - Math.max(top, sb.y0);

    if (xOverlap > Math.min(boxW, sb.w) * 0.25) {
      if (sb.y1 < top && top - sb.y1 - 1 < marginTop) marginTop = top - sb.y1 - 1;
      if (sb.y0 > bot && sb.y0 - bot - 1 < marginBottom) marginBottom = sb.y0 - bot - 1;
    }
    if (yOverlap > Math.min(boxH, sb.h) * 0.25) {
      if (sb.x1 < left && left - sb.x1 - 1 < marginLeft) marginLeft = left - sb.x1 - 1;
      if (sb.x0 > right && sb.x0 - right - 1 < marginRight) marginRight = sb.x0 - right - 1;
    }
  }

  // 3) 버튼·카드 모서리 곡률 추정 (텍스트는 0px)
  let radiusPx = 0;
  const minSide = Math.min(boxW, boxH);
  if (box.kind !== 'text' && minSide >= 12) {
    const maxDiag = Math.min(Math.ceil(minSide * 0.165) + 2, 80);
    const corners = [
      [left, top, 1, 1],
      [right, top, -1, 1],
      [left, bot, 1, -1],
      [right, bot, -1, -1]
    ];
    const insets = [];
    for (let c = 0; c < 4; c++) {
      const [cx0, cy0, dx, dy] = corners[c];
      let lastOut = -1;
      for (let k = 0; k <= maxDiag; k++) {
        const px = cx0 + dx * k;
        const py = cy0 + dy * k;
        if (px < 0 || px >= W || py < 0 || py >= H) break;
        if (colorDist(data, (py * W + px) * 4, bgR, bgG, bgB) > tol) lastOut = k;
      }
      insets.push(lastOut + 1);
    }
    insets.sort((a, b) => a - b);
    if (insets[1] >= 2) {
      radiusPx = Math.min(Math.round(minSide / 2), Math.round(insets[1] / 0.2929));
    }
  }

  if (!innerFont && box.kind === 'ctrl' && padTop !== null) {
    innerFont = estimateFontFromRegion(
      data,
      W,
      H,
      left + (padLeft || 4),
      top + padTop,
      right - (padRight || 4),
      bot - (padBottom || 0),
      dpr
    );
  }

  const tagMap = {
    text: 'text',
    ctrl: 'button·input',
    media: 'icon·img',
    layout: 'card·box'
  };

  return {
    x: midX,
    y: midY,
    left,
    top,
    right,
    bot,
    boxW,
    boxH,
    padTop,
    padRight,
    padBottom,
    padLeft,
    marginTop: Math.max(0, marginTop),
    marginRight: Math.max(0, marginRight),
    marginBottom: Math.max(0, marginBottom),
    marginLeft: Math.max(0, marginLeft),
    radiusPx,
    inkTop: padTop !== null ? top + padTop : null,
    inkBot: padBottom !== null ? bot - padBottom : null,
    bgHex,
    pointHex,
    tagLabel: tagMap[box.kind] || 'box',
    fontInfo: innerFont
  };
}

function detectLogicalDpr(natW) {
  if (!natW) return 1;
  if (typeof window !== 'undefined' && window.screen && window.devicePixelRatio) {
    const sw = Math.min(window.screen.width, window.screen.height);
    const lw = Math.max(window.screen.width, window.screen.height);
    const dpr = window.devicePixelRatio;
    if (sw > 0 && Math.abs(natW - sw * dpr) <= sw * dpr * 0.07) {
      return natW / sw;
    }
    if (lw > 0 && Math.abs(natW - lw * dpr) <= lw * dpr * 0.07) {
      return natW / lw;
    }
  }
  const presets = [
    [720, 2],
    [750, 2],
    [1080, 3],
    [1125, 3],
    [1170, 3],
    [1179, 3],
    [1206, 3],
    [1242, 3],
    [1284, 3],
    [1290, 3],
    [1320, 3],
    [1440, 4]
  ];
  for (let i = 0; i < presets.length; i++) {
    if (Math.abs(natW - presets[i][0]) <= 12) return presets[i][1];
  }
  if (natW > 1600) return 2.625;
  return Math.max(1, Math.round((natW / 360) * 4) / 4);
}

function estimateFontFromRegion(data, W, H, x0, y0, x1, y1, dpr) {
  const rx0 = Math.max(0, x0 - 2);
  const ry0 = Math.max(0, y0 - 2);
  const rx1 = Math.min(W - 1, x1 + 2);
  const ry1 = Math.min(H - 1, y1 + 2);
  if (rx1 - rx0 < 4 || ry1 - ry0 < 4) return null;

  const rs = [];
  const gs = [];
  const bs = [];
  const stepB = Math.max(1, Math.floor((rx1 - rx0) / 24));
  for (let xx = rx0; xx <= rx1; xx += stepB) {
    const iT = (ry0 * W + xx) * 4;
    const iB = (ry1 * W + xx) * 4;
    rs.push(data[iT], data[iB]);
    gs.push(data[iT + 1], data[iB + 1]);
    bs.push(data[iT + 2], data[iB + 2]);
  }
  rs.sort((a, b) => a - b);
  gs.sort((a, b) => a - b);
  bs.sort((a, b) => a - b);
  const mid = rs.length >> 1;
  const bgR = rs[mid] || 0;
  const bgG = gs[mid] || 0;
  const bgB = bs[mid] || 0;

  let maxDiff = 0;
  let fgR = bgR;
  let fgG = bgG;
  let fgB = bgB;
  for (let yy = ry0; yy <= ry1; yy++) {
    for (let xx = rx0; xx <= rx1; xx += 2) {
      const idx = (yy * W + xx) * 4;
      const d = colorDist(data, idx, bgR, bgG, bgB);
      if (d > maxDiff) {
        maxDiff = d;
        fgR = data[idx];
        fgG = data[idx + 1];
        fgB = data[idx + 2];
      }
    }
  }
  if (maxDiff < 26) return null;

  const thr = Math.max(24, Math.round(maxDiff * 0.36));
  let inkY0 = null;
  let inkY1 = null;
  for (let yy = ry0; yy <= ry1; yy++) {
    for (let xx = rx0; xx <= rx1; xx++) {
      if (colorDist(data, (yy * W + xx) * 4, bgR, bgG, bgB) > thr) {
        if (inkY0 === null) inkY0 = yy;
        inkY1 = yy;
        break;
      }
    }
  }
  if (inkY0 === null) return null;

  const lineHPx = inkY1 - inkY0 + 1;
  const lineHDp = lineHPx / dpr;
  if (lineHDp < 5 || lineHDp > 60) return null;

  const runs = [];
  let inRun = false;
  let s0 = rx0;
  for (let xx = rx0; xx <= rx1; xx++) {
    let colHit = false;
    let cTop = inkY1;
    let cBot = inkY0;
    for (let yy = inkY0; yy <= inkY1; yy++) {
      if (colorDist(data, (yy * W + xx) * 4, bgR, bgG, bgB) > thr) {
        colHit = true;
        if (yy < cTop) cTop = yy;
        if (yy > cBot) cBot = yy;
      }
    }
    if (colHit && !inRun) {
      inRun = true;
      s0 = xx;
      runs.push({ x0: s0, x1: xx, y0: cTop, y1: cBot });
    } else if (colHit && inRun) {
      const last = runs[runs.length - 1];
      last.x1 = xx;
      if (cTop < last.y0) last.y0 = cTop;
      if (cBot > last.y1) last.y1 = cBot;
    } else if (!colHit && inRun) {
      inRun = false;
    }
  }

  const merged = [];
  for (let i = 0; i < runs.length; i++) {
    const r = runs[i];
    const rw = r.x1 - r.x0 + 1;
    const prev = merged.length > 0 ? merged[merged.length - 1] : null;
    if (
      prev &&
      r.x0 - prev.x1 - 1 <= Math.round(lineHPx * 0.16) &&
      rw <= Math.round(lineHPx * 0.35) &&
      r.x1 - prev.x0 + 1 <= Math.round(lineHPx * 1.08) &&
      r.y0 <= inkY0 + Math.round(lineHPx * 0.35)
    ) {
      prev.x1 = r.x1;
      if (r.y0 < prev.y0) prev.y0 = r.y0;
      if (r.y1 > prev.y1) prev.y1 = r.y1;
    } else {
      merged.push({ ...r });
    }
  }

  const charHs = [];
  const charWs = [];
  for (let i = 0; i < merged.length; i++) {
    const chPx = merged[i].y1 - merged[i].y0 + 1;
    const cwPx = merged[i].x1 - merged[i].x0 + 1;
    if (chPx >= lineHPx * 0.48) {
      charHs.push(chPx / dpr);
      charWs.push(cwPx / dpr);
    }
  }
  if (!charHs.length) return null;

  const sortedH = [...charHs].sort((a, b) => a - b);
  const p90H = sortedH[Math.min(sortedH.length - 1, Math.floor(sortedH.length * 0.88))];

  let hasTallCjk = false;
  const cjkWideWs = [];
  for (let i = 0; i < charHs.length; i++) {
    const ratio = charWs[i] / charHs[i];
    if (ratio >= 0.82 && ratio <= 1.04 && charHs[i] >= p90H * 0.88) {
      hasTallCjk = true;
    }
    if (ratio >= 0.84 && ratio <= 1.28 && charWs[i] <= lineHDp * 1.25) {
      cjkWideWs.push(charWs[i]);
    }
  }

  let rawFont;
  if (hasTallCjk) {
    rawFont = p90H / 0.935;
  } else if (cjkWideWs.length > 0) {
    cjkWideWs.sort((a, b) => a - b);
    const p85W = cjkWideWs[Math.min(cjkWideWs.length - 1, Math.floor(cjkWideWs.length * 0.85))];
    rawFont = Math.max(p90H / 0.935, p85W / 0.84);
  } else {
    rawFont = p90H / 0.75;
  }

  const estFontDp = Math.max(8, Math.round(rawFont));
  const hasCjk = hasTallCjk || cjkWideWs.length > 0;

  // 글자 획 면적(Area) 대비 외곽 둘레(Total Variation) 비율로 평균 획 두께 역산
  const diffs = [];
  for (let i = 0; i < merged.length && i < 14; i++) {
    const m = merged[i];
    const chPx = m.y1 - m.y0 + 1;
    const cwPx = m.x1 - m.x0 + 1;
    if (chPx < lineHPx * 0.48 || cwPx > lineHPx * 1.45) continue;
    const xA = Math.max(rx0, m.x0 - 1);
    const xB = Math.min(rx1, m.x1 + 1);
    const yA = Math.max(ry0, inkY0 - 1);
    const yB = Math.min(ry1, inkY1 + 1);
    for (let yy = yA; yy <= yB; yy++) {
      for (let xx = xA; xx <= xB; xx++) {
        const d = colorDist(data, (yy * W + xx) * 4, bgR, bgG, bgB);
        if (d > 12) diffs.push(d);
      }
    }
  }

  let weightLabel = '일반';
  let weightNum = '~400';
  let isBold = false;

  if (diffs.length >= 6) {
    diffs.sort((a, b) => a - b);
    const refContrast = Math.max(
      26,
      diffs[Math.min(diffs.length - 1, Math.floor(diffs.length * 0.96))]
    );
    let area = 0;
    let tv = 0;

    for (let i = 0; i < merged.length && i < 14; i++) {
      const m = merged[i];
      const chPx = m.y1 - m.y0 + 1;
      const cwPx = m.x1 - m.x0 + 1;
      if (chPx < lineHPx * 0.48 || cwPx > lineHPx * 1.45) continue;
      const xA = Math.max(rx0, m.x0 - 2);
      const xB = Math.min(rx1, m.x1 + 2);
      const yA = Math.max(ry0, inkY0 - 2);
      const yB = Math.min(ry1, inkY1 + 2);
      const rw = xB - xA + 1;
      const rh = yB - yA + 1;
      const alpha = new Float32Array(rw * rh);

      for (let yy = 0; yy < rh; yy++) {
        for (let xx = 0; xx < rw; xx++) {
          let a =
            colorDist(data, ((yA + yy) * W + (xA + xx)) * 4, bgR, bgG, bgB) / refContrast;
          if (a > 1) a = 1;
          if (a > 0.14) {
            alpha[yy * rw + xx] = a;
            area += a;
          }
        }
      }
      for (let yy = 0; yy < rh; yy++) {
        const off = yy * rw;
        for (let xx = 0; xx < rw - 1; xx++) {
          tv += Math.abs(alpha[off + xx + 1] - alpha[off + xx]);
        }
      }
      for (let yy = 0; yy < rh - 1; yy++) {
        const off = yy * rw;
        for (let xx = 0; xx < rw; xx++) {
          tv += Math.abs(alpha[off + rw + xx] - alpha[off + xx]);
        }
      }
    }

    if (tv >= 1) {
      const strokeRatio = (2 * area / tv) / Math.max(1, estFontDp * dpr);
      const cjkOffset = hasCjk ? 0 : 0.008;
      if (strokeRatio >= 0.089 + cjkOffset) {
        weightLabel = '볼드';
        weightNum = '600~700';
        isBold = true;
      } else if (strokeRatio >= 0.074 + cjkOffset) {
        weightLabel = '미디엄';
        weightNum = '~500';
      } else if (strokeRatio >= 0.054 + cjkOffset) {
        weightLabel = '일반';
        weightNum = '~400';
      } else {
        weightLabel = '얇음';
        weightNum = '~300';
      }
    }
  }

  return {
    fontPx: estFontDp,
    glyphPx: Math.round(p90H * dpr),
    textHex: rgbToHex(fgR, fgG, fgB),
    lineHeightPx: null,
    weightLabel,
    weightNum,
    isBold
  };
}

function scanFullScreenElements(imgData, dpr) {
  const { data, width: W, height: H } = imgData;
  if (!W || !H) return [];

  let s = Math.max(1, Math.round(dpr / 1.5));
  while (Math.floor(W / s) * Math.floor(H / s) > 750000) {
    s += 1;
  }
  const gw = Math.floor(W / s);
  const gh = Math.floor(H / s);
  if (gw < 8 || gh < 8) return [];

  const TOL = 10;
  const edge = new Uint8Array(gw * gh);
  for (let gy = 0; gy < gh - 1; gy++) {
    const y = gy * s;
    const rowOff = gy * gw;
    for (let gx = 0; gx < gw - 1; gx++) {
      const x = gx * s;
      const i0 = (y * W + x) * 4;
      const r0 = data[i0];
      const g0 = data[i0 + 1];
      const b0 = data[i0 + 2];

      if (colorDist(data, (y * W + (x + s)) * 4, r0, g0, b0) >= TOL) {
        edge[rowOff + gx] = 1;
        edge[rowOff + gx + 1] = 1;
      }
      if (colorDist(data, ((y + s) * W + x) * 4, r0, g0, b0) >= TOL) {
        edge[rowOff + gx] = 1;
        edge[rowOff + gw + gx] = 1;
      }
      if (s > 1 && x + 1 < W && y + 1 < H) {
        if (colorDist(data, ((y + 1) * W + (x + 1)) * 4, r0, g0, b0) >= TOL) {
          edge[rowOff + gx] = 1;
        }
      }
    }
  }

  const visited = new Uint8Array(gw * gh);
  const queue = new Int32Array(gw * gh);
  const raw = [];
  const minPx = Math.max(3, Math.round(dpr * 1.3));

  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      const start = gy * gw + gx;
      if (!edge[start] || visited[start]) continue;

      visited[start] = 1;
      let head = 0;
      let tail = 0;
      queue[tail++] = start;
      let x0 = gx;
      let x1 = gx;
      let y0 = gy;
      let y1 = gy;
      let cnt = 0;

      while (head < tail) {
        const cur = queue[head++];
        cnt++;
        const cy = (cur / gw) | 0;
        const cx = cur - cy * gw;
        if (cx < x0) x0 = cx;
        if (cx > x1) x1 = cx;
        if (cy < y0) y0 = cy;
        if (cy > y1) y1 = cy;

        const ny0 = cy > 0 ? cy - 1 : 0;
        const ny1 = cy + 1 < gh ? cy + 1 : gh - 1;
        const nx0 = cx > 0 ? cx - 1 : 0;
        const nx1 = cx + 1 < gw ? cx + 1 : gw - 1;
        for (let ny = ny0; ny <= ny1; ny++) {
          const rOff = ny * gw;
          for (let nx = nx0; nx <= nx1; nx++) {
            const ni = rOff + nx;
            if (edge[ni] && !visited[ni]) {
              visited[ni] = 1;
              queue[tail++] = ni;
            }
          }
        }
      }

      let px0 = Math.max(0, x0 * s - 1);
      let py0 = Math.max(0, y0 * s - 1);
      let px1 = Math.min(W - 1, (x1 + 1) * s);
      let py1 = Math.min(H - 1, (y1 + 1) * s);

      const mx = (px0 + px1) >> 1;
      const my = (py0 + py1) >> 1;
      const samples = [
        (Math.max(0, py0 - 1) * W + mx) * 4,
        (Math.min(H - 1, py1 + 1) * W + mx) * 4,
        (my * W + Math.max(0, px0 - 1)) * 4,
        (my * W + Math.min(W - 1, px1 + 1)) * 4
      ];
      const sR = samples.map((p) => data[p]).sort((a, b) => a - b);
      const sG = samples.map((p) => data[p + 1]).sort((a, b) => a - b);
      const sB = samples.map((p) => data[p + 2]).sort((a, b) => a - b);
      const bgR = (sR[1] + sR[2]) >> 1;
      const bgG = (sG[1] + sG[2]) >> 1;
      const bgB = (sB[1] + sB[2]) >> 1;

      const rowMatchesBg = (yy) => {
        const st = Math.max(1, (px1 - px0) >> 4);
        for (let xx = px0; xx <= px1; xx += st) {
          if (colorDist(data, (yy * W + xx) * 4, bgR, bgG, bgB) >= TOL) return false;
        }
        return colorDist(data, (yy * W + px1) * 4, bgR, bgG, bgB) < TOL;
      };
      const colMatchesBg = (xx) => {
        const st = Math.max(1, (py1 - py0) >> 4);
        for (let yy = py0; yy <= py1; yy += st) {
          if (colorDist(data, (yy * W + xx) * 4, bgR, bgG, bgB) >= TOL) return false;
        }
        return colorDist(data, (py1 * W + xx) * 4, bgR, bgG, bgB) < TOL;
      };

      for (let t = 0; t < s + 2 && py0 < py1 && rowMatchesBg(py0); t++) py0++;
      for (let t = 0; t < s + 2 && py1 > py0 && rowMatchesBg(py1); t++) py1--;
      for (let t = 0; t < s + 2 && px0 < px1 && colMatchesBg(px0); t++) px0++;
      for (let t = 0; t < s + 2 && px1 > px0 && colMatchesBg(px1); t++) px1--;

      const bw = px1 - px0 + 1;
      const bh = py1 - py0 + 1;
      if (bw >= minPx && bh >= minPx) {
        const fill = cnt / Math.max(1, (x1 - x0 + 1) * (y1 - y0 + 1));
        raw.push({ x0: px0, y0: py0, x1: px1, y1: py1, w: bw, h: bh, fill, glyphs: 1 });
      }
    }
  }

  const glyphs = [];
  const others = [];
  for (let i = 0; i < raw.length; i++) {
    const b = raw[i];
    const wDp = b.w / dpr;
    const hDp = b.h / dpr;
    if (hDp >= 3.8 && hDp <= 36 && wDp <= 46 && b.fill >= 0.18) {
      glyphs.push(b);
    } else {
      others.push(b);
    }
  }

  glyphs.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
  const used = new Uint8Array(glyphs.length);
  const mergedGlyphs = [];

  for (let i = 0; i < glyphs.length; i++) {
    if (used[i]) continue;
    used[i] = 1;
    const cur = { ...glyphs[i] };
    let changed = true;
    while (changed) {
      changed = false;
      for (let j = i + 1; j < glyphs.length; j++) {
        if (used[j]) continue;
        const g = glyphs[j];
        if (g.y0 > cur.y1) break;
        const ov = Math.min(cur.y1, g.y1) - Math.max(cur.y0, g.y0) + 1;
        const minH = Math.min(cur.h, g.h);
        const maxH = Math.max(cur.h, g.h);
        if (ov < minH * 0.44) continue;
        const gap = Math.max(g.x0 - cur.x1, cur.x0 - g.x1);
        const hDiff = Math.abs(cur.h - g.h) / maxH;
        if ((gap <= maxH * 0.76 && hDiff <= 0.32) || (gap <= maxH * 0.3 && ov >= minH * 0.6)) {
          cur.x0 = Math.min(cur.x0, g.x0);
          cur.y0 = Math.min(cur.y0, g.y0);
          cur.x1 = Math.max(cur.x1, g.x1);
          cur.y1 = Math.max(cur.y1, g.y1);
          cur.w = cur.x1 - cur.x0 + 1;
          cur.h = cur.y1 - cur.y0 + 1;
          cur.glyphs += 1;
          used[j] = 1;
          changed = true;
        }
      }
    }
    mergedGlyphs.push(cur);
  }

  const results = [];
  const textBoxes = [];
  const screenWDp = W / dpr;
  const screenHDp = H / dpr;

  for (let i = 0; i < mergedGlyphs.length; i++) {
    const b = mergedGlyphs[i];
    const wDp = b.w / dpr;
    const hDp = b.h / dpr;
    if (b.glyphs >= 2) {
      b.kind = 'text';
      b.fontInfo = estimateFontFromRegion(data, W, H, b.x0, b.y0, b.x1, b.y1, dpr);
      textBoxes.push(b);
      results.push(b);
    } else if (hDp >= 14 && wDp / hDp >= 0.62 && wDp / hDp <= 1.6) {
      b.kind = 'media';
      results.push(b);
    } else if (hDp >= 7.5 && wDp >= 4.5) {
      b.kind = 'text';
      b.fontInfo = estimateFontFromRegion(data, W, H, b.x0, b.y0, b.x1, b.y1, dpr);
      textBoxes.push(b);
      results.push(b);
    }
  }

  // 다중 행 텍스트의 상하 줄간격(line-height) 계산
  for (let i = 0; i < textBoxes.length; i++) {
    const a = textBoxes[i];
    if (!a.fontInfo) continue;
    let bestDy = null;
    for (let j = 0; j < textBoxes.length; j++) {
      if (i === j) continue;
      const b = textBoxes[j];
      if (Math.abs(a.h - b.h) > Math.max(a.h, b.h) * 0.32) continue;
      const xOv = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
      const leftAligned = Math.abs(a.x0 - b.x0) <= dpr * 10;
      if (xOv < Math.min(a.w, b.w) * 0.3 && !leftAligned) continue;
      const dy = Math.abs(b.y0 - a.y0);
      if (dy >= a.h * 1.15 && dy <= a.h * 2.4) {
        if (bestDy === null || dy < bestDy) bestDy = dy;
      }
    }
    if (bestDy !== null) {
      a.fontInfo.lineHeightPx = bestDy;
    }
  }

  for (let i = 0; i < others.length; i++) {
    const b = others[i];
    const wDp = b.w / dpr;
    const hDp = b.h / dpr;
    if (wDp >= screenWDp * 0.97 && hDp >= screenHDp * 0.9) continue;
    if (hDp >= 16 && hDp <= 78 && wDp >= 28 && wDp < screenWDp * 0.96 && wDp / hDp >= 1.15) {
      b.kind = 'ctrl';
    } else if (hDp <= 250 && wDp / hDp >= 0.45 && wDp / hDp <= 2.25 && b.fill >= 0.22 && wDp < screenWDp * 0.86) {
      b.kind = 'media';
    } else {
      b.kind = 'layout';
    }
    results.push(b);
  }

  return results;
}

export function MobileLayoutInspector({ shareKey, onClose }) {
  const [imgSrc, setImgSrc] = useState('');
  const [natSize, setNatSize] = useState({ w: 0, h: 0 });
  const [stageRect, setStageRect] = useState({ left: 0, top: 0, w: 0, h: 0, srLeft: 0, srTop: 0 });
  const [outlineMode, setOutlineMode] = useState('ui'); // 'ui' | 'all' | 'off'
  const [detectedBoxes, setDetectedBoxes] = useState([]);
  const [toolMode, setToolMode] = useState('snap');
  const [unitMode, setUnitMode] = useState('dp');
  const [showGuides, setShowGuides] = useState(true);
  const [showLoupe, setShowLoupe] = useState(false);
  const [locked, setLocked] = useState(false);
  const activeBoxRef = useRef(null);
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
  const outlineCanvasRef = useRef(null);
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
    activeBoxRef.current = null;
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
    const extracted = ctx.getImageData(0, 0, nw, nh);
    imgDataRef.current = extracted;
    recalcFit(nw, nh);

    const logicalDpr = detectLogicalDpr(nw);
    const scanned = scanFullScreenElements(extracted, logicalDpr);
    setDetectedBoxes(scanned);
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

  const dprScale = natSize.w ? detectLogicalDpr(natSize.w) : 1;
  const fmtVal = (pxVal) => {
    if (pxVal === null || pxVal === undefined) return '-';
    if (unitMode === 'px') return Math.round(pxVal);
    return Math.round((pxVal / dprScale) * 10) / 10;
  };
  const unitLabel = unitMode === 'px' ? 'px' : 'dp';

  useEffect(() => {
    const cv = outlineCanvasRef.current;
    if (!cv || !natSize.w || !natSize.h) return;
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, natSize.w, natSize.h);
    if (outlineMode === 'off' || !detectedBoxes.length) return;

    const lw = Math.max(2, Math.round(dprScale * 1.05));
    for (let i = 0; i < detectedBoxes.length; i++) {
      const b = detectedBoxes[i];
      if (b.kind === 'layout' && outlineMode !== 'all') continue;
      ctx.save();
      ctx.lineWidth = lw;
      if (b.kind === 'ctrl') {
        ctx.strokeStyle = 'rgba(14, 165, 233, 0.9)';
      } else if (b.kind === 'text') {
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.78)';
      } else if (b.kind === 'media') {
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.9)';
      } else {
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.48)';
        ctx.setLineDash([lw * 3, lw * 2]);
      }
      ctx.strokeRect(
        b.x0 + lw / 2,
        b.y0 + lw / 2,
        Math.max(1, b.w - lw),
        Math.max(1, b.h - lw)
      );
      ctx.restore();
    }
  }, [detectedBoxes, outlineMode, natSize, dprScale]);

  const inspectAt = useCallback(
    (clientX, clientY, isTapStart = false) => {
      if (locked || !imgDataRef.current) return;
      const pt = clientToImageCoords(clientX, clientY);
      if (!pt) return;
      setCursor(pt);

      if (toolMode === 'snap') {
        const tolHit = Math.max(6, Math.round(dprScale * 4));
        let picked = null;
        let bestScore = Infinity;

        for (let i = 0; i < detectedBoxes.length; i++) {
          const b = detectedBoxes[i];
          if (outlineMode === 'ui' && b.kind === 'layout') continue;

          const inside =
            pt.ix >= b.x0 && pt.ix <= b.x1 && pt.iy >= b.y0 && pt.iy <= b.y1;
          const near =
            !inside &&
            pt.ix >= b.x0 - tolHit &&
            pt.ix <= b.x1 + tolHit &&
            pt.iy >= b.y0 - tolHit &&
            pt.iy <= b.y1 + tolHit;

          if (!inside && !near) continue;

          // 정확히 내부를 터치한 가장 작은(구체적인) 컨텐츠 박스를 최우선 선택
          const distPenalty = inside
            ? 0
            : Math.hypot(
                pt.ix < b.x0 ? b.x0 - pt.ix : pt.ix > b.x1 ? pt.ix - b.x1 : 0,
                pt.iy < b.y0 ? b.y0 - pt.iy : pt.iy > b.y1 ? pt.iy - b.y1 : 0
              ) * 50000;
          const score = b.w * b.h + distPenalty;
          if (score < bestScore) {
            bestScore = score;
            picked = b;
          }
        }

        // 핵심UI 모드에서도 허공(카드 배경)을 찍었을 때는 감싸는 카드 박스가 있으면 선택
        if (!picked && outlineMode === 'ui') {
          for (let i = 0; i < detectedBoxes.length; i++) {
            const b = detectedBoxes[i];
            if (b.kind !== 'layout') continue;
            if (pt.ix >= b.x0 && pt.ix <= b.x1 && pt.iy >= b.y0 && pt.iy <= b.y1) {
              if (!picked || b.w * b.h < picked.w * picked.h) picked = b;
            }
          }
        }

        if (picked) {
          // 이미 같은 요소가 선택된 상태면 손가락이 미세하게 움직여도 재계산 없이 딱 고정
          if (activeBoxRef.current === picked) return;
          activeBoxRef.current = picked;
          const boxRes = buildBoxMeasurement(
            imgDataRef.current,
            picked,
            detectedBoxes,
            dprScale
          );
          setMeasure(boxRes);
        } else {
          activeBoxRef.current = null;
          const res = analyzePixelLayout(imgDataRef.current, pt.ix, pt.iy);
          res.tagLabel = res.padTop !== null ? 'button·input' : 'area';
          res.fontInfo =
            res.inkTop !== null && res.inkBot !== null
              ? estimateFontFromRegion(
                  imgDataRef.current.data,
                  imgDataRef.current.width,
                  imgDataRef.current.height,
                  res.left + 4,
                  res.inkTop,
                  res.right - 4,
                  res.inkBot,
                  dprScale
                )
              : null;
          setMeasure(res);
        }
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
  [locked, clientToImageCoords, toolMode, detectedBoxes, dprScale, natSize.h, outlineMode]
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
              <canvas
                ref={outlineCanvasRef}
                width={natSize.w || 1}
                height={natSize.h || 1}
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

                {(() => {
                  const capPx = dprScale * 64;
                  const mt = Math.min(measure.marginTop || 0, capPx);
                  const mr = Math.min(measure.marginRight || 0, capPx);
                  const mb = Math.min(measure.marginBottom || 0, capPx);
                  const ml = Math.min(measure.marginLeft || 0, capPx);
                  const xL = imgToScreenX(measure.left);
                  const xR = imgToScreenX(measure.right + 1);
                  const yT = imgToScreenY(measure.top);
                  const yB = imgToScreenY(measure.bot + 1);
                  const mL = imgToScreenX(measure.left - ml);
                  const mR = imgToScreenX(measure.right + 1 + mr);
                  const mT = imgToScreenY(measure.top - mt);
                  const mB = imgToScreenY(measure.bot + 1 + mb);
                  return (
                    <>
                      <div
                        style={{
                          position: 'fixed',
                          left: mL,
                          top: mT,
                          width: Math.max(1, mR - mL),
                          height: Math.max(1, mB - mT),
                          boxSizing: 'border-box',
                          borderStyle: 'solid',
                          borderColor: 'rgba(249, 115, 22, 0.28)',
                          borderTopWidth: Math.max(0, yT - mT),
                          borderRightWidth: Math.max(0, mR - xR),
                          borderBottomWidth: Math.max(0, mB - yB),
                          borderLeftWidth: Math.max(0, xL - mL),
                          pointerEvents: 'none'
                        }}
                      />
                      <div
                        style={{
                          position: 'fixed',
                          left: xL,
                          top: yT,
                          width: Math.max(1, xR - xL),
                          height: Math.max(1, yB - yT),
                          boxSizing: 'border-box',
                          borderStyle: 'solid',
                          borderColor: 'rgba(34, 197, 94, 0.34)',
                          borderTopWidth:
                            measure.padTop
                              ? Math.max(0, imgToScreenY(measure.top + measure.padTop) - yT)
                              : 0,
                          borderRightWidth:
                            measure.padRight
                              ? Math.max(0, xR - imgToScreenX(measure.right + 1 - measure.padRight))
                              : 0,
                          borderBottomWidth:
                            measure.padBottom
                              ? Math.max(0, yB - imgToScreenY(measure.bot + 1 - measure.padBottom))
                              : 0,
                          borderLeftWidth:
                            measure.padLeft
                              ? Math.max(0, imgToScreenX(measure.left + measure.padLeft) - xL)
                              : 0,
                          background: 'rgba(56, 189, 248, 0.14)',
                          outline: '1.5px solid #38bdf8',
                          pointerEvents: 'none'
                        }}
                      />
                    </>
                  );
                })()}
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
          className="fixed left-3 right-3 mx-auto w-fit max-w-[calc(100vw-16px)] z-20 pointer-events-none bg-[#0f172a]/[0.97] text-white px-3.5 py-2.5 rounded-xl border border-white/20 shadow-[0_18px_40px_rgba(0,0,0,0.55)] backdrop-blur-md text-[12px] leading-[1.6]"
        >
          <div className="flex items-center justify-between gap-3 border-b border-white/15 pb-1 mb-1">
            <span className="font-extrabold text-[#38bdf8] flex items-center gap-1">
              &lt;{measure.tagLabel || 'box'}&gt;
              {unitMode === 'px' && (
                <span className="text-[#cbd5e1] font-semibold text-[11px]">.원본해상도</span>
              )}
              {locked && (
                <span className="bg-[#ef4444] text-white px-1.5 py-0.5 rounded text-[10px] font-extrabold ml-1">
                  고정됨
                </span>
              )}
            </span>
            <span className="font-extrabold text-[#fde047]">
              {Math.round(fmtVal(measure.boxW))} × {Math.round(fmtVal(measure.boxH))}px
            </span>
          </div>

          <div>
            <span className="text-[#94a3b8] font-bold">폰트:</span>{' '}
            {measure.fontInfo ? (
              <>
                <b className="text-white font-extrabold">
                  ~{unitMode === 'px'
                    ? Math.round(measure.fontInfo.fontPx * dprScale)
                    : measure.fontInfo.fontPx}px
                </b>
                <span className="text-[#64748b]"> / </span>
                {measure.fontInfo.isBold ? (
                  <span className="bg-yellow-400/20 text-[#fde047] border border-yellow-400/55 px-1.5 py-0.5 rounded text-[11px] font-extrabold">
                    {measure.fontInfo.weightLabel}({measure.fontInfo.weightNum})
                  </span>
                ) : (
                  <b
                    className={
                      measure.fontInfo.weightLabel === '미디엄'
                        ? 'text-[#bae6fd] font-extrabold'
                        : 'text-[#cbd5e1] font-bold'
                    }
                  >
                    {measure.fontInfo.weightLabel}({measure.fontInfo.weightNum})
                  </b>
                )}
                <span className="text-[#cbd5e1]"> · 행간</span>{' '}
                <b className="text-white font-bold">
                  {measure.fontInfo.lineHeightPx
                    ? `~${Math.round(fmtVal(measure.fontInfo.lineHeightPx))}px`
                    : '단일줄'}
                </b>
                <span className="text-[#cbd5e1]"> ·</span>{' '}
                <b className="text-[#7dd3fc] font-bold">{measure.fontInfo.textHex}</b>
              </>
            ) : (
              <>
                <span className="text-[#cbd5e1]">-</span>
                <span className="text-[#cbd5e1]"> · 색상</span>{' '}
                <b className="text-[#7dd3fc] font-bold">{measure.pointHex}</b>
              </>
            )}
          </div>

          <div>
            <span className="text-[#4ade80] font-bold">패딩:</span>{' '}
            <b className="text-white font-extrabold">
              {measure.padTop !== null
                ? `${Math.round(fmtVal(measure.padTop))} ${Math.round(fmtVal(measure.padRight || 0))} ${Math.round(fmtVal(measure.padBottom))} ${Math.round(fmtVal(measure.padLeft || 0))}px`
                : '0 0 0 0px'}
            </b>
            {hasAsymmetry && (
              <span className="ml-1.5 text-[#fde047] font-extrabold">
                (상하차 {Math.round(padDiffFormatted)}px)
              </span>
            )}
          </div>

          <div>
            <span className="text-[#fb923c] font-bold">마진:</span>{' '}
            <b className="text-white font-extrabold">
              {`${Math.round(fmtVal(measure.marginTop || 0))} ${Math.round(fmtVal(measure.marginRight || 0))} ${Math.round(fmtVal(measure.marginBottom || 0))} ${Math.round(fmtVal(measure.marginLeft || 0))}px`}
            </b>
            <span className="text-[#cbd5e1]"> · 곡률:</span>{' '}
            <b className="text-white font-bold">
              {measure.radiusPx ? `~${Math.round(fmtVal(measure.radiusPx))}px` : '0px'}
            </b>
            <span className="text-[#cbd5e1]"> · 배경:</span>{' '}
            <b className="text-[#e2e8f0] font-bold">{measure.bgHex}</b>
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
          onClick={() =>
            setOutlineMode((m) => (m === 'ui' ? 'all' : m === 'all' ? 'off' : 'ui'))
          }
          className={`px-2.5 py-1 rounded-full ${
            outlineMode === 'ui'
              ? 'bg-sky-600 text-white'
              : outlineMode === 'all'
              ? 'bg-indigo-600 text-white'
              : 'bg-slate-700 text-slate-300'
          }`}
        >
          {outlineMode === 'ui' ? '핵심UI' : outlineMode === 'all' ? '전체선' : '선끄기'}
        </button>
        <button
          type="button"
          onClick={() => setToolMode('snap')}
          className={`px-2.5 py-1 rounded-full ${
            toolMode === 'snap' ? 'bg-cyan-600 text-white' : 'bg-white/10 text-slate-300'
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