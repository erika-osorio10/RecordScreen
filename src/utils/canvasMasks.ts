import type { CameraOverlayConfig, MaskShape } from '../types/studio';

export interface Point2D {
  x: number;
  y: number;
}

/**
 * Computes normalized polygon vertices around (cx, cy) fitting within (rx, ry).
 * When innerRatio < 1, alternates outer and inner vertices to create star/spiky polygons.
 */
export function getPolygonVertices(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  sides: number,
  rotationDeg: number,
  innerRatio: number
): Point2D[] {
  const safeSides = Math.max(3, Math.min(12, Math.round(sides)));
  const isStar = innerRatio < 0.99;
  const totalPoints = isStar ? safeSides * 2 : safeSides;
  const startAngle = ((rotationDeg - 90) * Math.PI) / 180;
  const points: Point2D[] = [];

  for (let i = 0; i < totalPoints; i++) {
    const angle = startAngle + (i * 2 * Math.PI) / totalPoints;
    const scale = isStar && i % 2 === 1 ? innerRatio : 1;
    points.push({
      x: cx + Math.cos(angle) * rx * scale,
      y: cy + Math.sin(angle) * ry * scale,
    });
  }

  return points;
}

/**
 * Traces a polygon path with optional rounded vertices onto a 2D canvas context.
 */
export function traceRoundedPolygon(
  ctx: CanvasRenderingContext2D,
  points: Point2D[],
  roundnessRatio: number
): void {
  if (points.length < 3) return;

  const t = Math.max(0, Math.min(0.45, roundnessRatio));
  if (t <= 0.005) {
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(points[i].x, points[i].y);
    }
    ctx.closePath();
    return;
  }

  const len = points.length;
  for (let i = 0; i < len; i++) {
    const prev = points[(i - 1 + len) % len];
    const curr = points[i];
    const next = points[(i + 1) % len];

    const v1x = prev.x - curr.x;
    const v1y = prev.y - curr.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;

    const startX = curr.x + v1x * t;
    const startY = curr.y + v1y * t;
    const endX = curr.x + v2x * t;
    const endY = curr.y + v2y * t;

    if (i === 0) {
      ctx.moveTo(startX, startY);
    } else {
      ctx.lineTo(startX, startY);
    }
    ctx.quadraticCurveTo(curr.x, curr.y, endX, endY);
  }
  ctx.closePath();
}

/**
 * Traces the active camera mask path into a Canvas 2D context inside box (x, y, w, h).
 */
export function traceMaskPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  config: Pick<
    CameraOverlayConfig,
    'maskShape' | 'cornerRadius' | 'polygonSides' | 'polygonRotation' | 'polygonInnerRatio'
  >
): void {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rx = w / 2;
  const ry = h / 2;

  ctx.beginPath();

  switch (config.maskShape) {
    case 'circle': {
      const r = Math.min(rx, ry);
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.closePath();
      break;
    }

    case 'rounded-rect': {
      const maxR = Math.min(w, h) / 2;
      const r = (Math.max(0, Math.min(50, config.cornerRadius)) / 50) * maxR;
      ctx.roundRect(x, y, w, h, r);
      break;
    }

    case 'triangle': {
      const pts = getPolygonVertices(cx, cy, rx, ry, 3, config.polygonRotation, 1);
      traceRoundedPolygon(ctx, pts, (config.cornerRadius / 100) * 0.85);
      break;
    }

    case 'diamond': {
      const pts = getPolygonVertices(cx, cy, rx, ry, 4, config.polygonRotation, 1);
      traceRoundedPolygon(ctx, pts, (config.cornerRadius / 100) * 0.85);
      break;
    }

    case 'hexagon': {
      const pts = getPolygonVertices(cx, cy, rx, ry, 6, config.polygonRotation, 1);
      traceRoundedPolygon(ctx, pts, (config.cornerRadius / 100) * 0.85);
      break;
    }

    case 'octagon': {
      const pts = getPolygonVertices(cx, cy, rx, ry, 8, config.polygonRotation + 22.5, 1);
      traceRoundedPolygon(ctx, pts, (config.cornerRadius / 100) * 0.85);
      break;
    }

    case 'star': {
      const pts = getPolygonVertices(
        cx,
        cy,
        rx,
        ry,
        config.polygonSides >= 3 ? config.polygonSides : 5,
        config.polygonRotation,
        Math.min(0.85, config.polygonInnerRatio)
      );
      traceRoundedPolygon(ctx, pts, (config.cornerRadius / 100) * 0.7);
      break;
    }

    case 'custom-polygon': {
      const pts = getPolygonVertices(
        cx,
        cy,
        rx,
        ry,
        config.polygonSides,
        config.polygonRotation,
        config.polygonInnerRatio
      );
      traceRoundedPolygon(ctx, pts, (config.cornerRadius / 100) * 0.85);
      break;
    }
  }
}

/**
 * Generates an SVG path string matching the exact canvas mask geometry inside a 100x100 viewBox.
 * Used for mask selector thumbnails and interactive stage selection outline.
 */
export function buildMaskSvgPath(
  shape: MaskShape,
  w = 100,
  h = 100,
  cornerRadius = 18,
  polygonSides = 6,
  polygonRotation = 0,
  polygonInnerRatio = 1
): string {
  const cx = w / 2;
  const cy = h / 2;
  const rx = w / 2;
  const ry = h / 2;

  if (shape === 'circle') {
    const r = Math.min(rx, ry);
    return `M ${cx - r} ${cy} A ${r} ${r} 0 1 0 ${cx + r} ${cy} A ${r} ${r} 0 1 0 ${cx - r} ${cy} Z`;
  }

  if (shape === 'rounded-rect') {
    const maxR = Math.min(w, h) / 2;
    const r = Math.max(0, Math.min(maxR, (cornerRadius / 50) * maxR));
    return [
      `M ${r} 0`,
      `H ${w - r}`,
      `Q ${w} 0 ${w} ${r}`,
      `V ${h - r}`,
      `Q ${w} ${h} ${w - r} ${h}`,
      `H ${r}`,
      `Q 0 ${h} 0 ${h - r}`,
      `V ${r}`,
      `Q 0 0 ${r} 0`,
      'Z',
    ].join(' ');
  }

  let sides = polygonSides;
  let rot = polygonRotation;
  let inner = polygonInnerRatio;

  if (shape === 'triangle') {
    sides = 3;
    inner = 1;
  } else if (shape === 'diamond') {
    sides = 4;
    inner = 1;
  } else if (shape === 'hexagon') {
    sides = 6;
    inner = 1;
  } else if (shape === 'octagon') {
    sides = 8;
    rot += 22.5;
    inner = 1;
  } else if (shape === 'star') {
    sides = Math.max(3, polygonSides);
    inner = Math.min(0.85, polygonInnerRatio);
  }

  const pts = getPolygonVertices(cx, cy, rx, ry, sides, rot, inner);
  const t = Math.max(0, Math.min(0.45, (cornerRadius / 100) * 0.85));

  if (t <= 0.005) {
    return (
      pts
        .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
        .join(' ') + ' Z'
    );
  }

  const len = pts.length;
  const cmds: string[] = [];
  for (let i = 0; i < len; i++) {
    const prev = pts[(i - 1 + len) % len];
    const curr = pts[i];
    const next = pts[(i + 1) % len];

    const startX = curr.x + (prev.x - curr.x) * t;
    const startY = curr.y + (prev.y - curr.y) * t;
    const endX = curr.x + (next.x - curr.x) * t;
    const endY = curr.y + (next.y - curr.y) * t;

    cmds.push(`${i === 0 ? 'M' : 'L'} ${startX.toFixed(2)} ${startY.toFixed(2)}`);
    cmds.push(`Q ${curr.x.toFixed(2)} ${curr.y.toFixed(2)} ${endX.toFixed(2)} ${endY.toFixed(2)}`);
  }
  cmds.push('Z');
  return cmds.join(' ');
}

export function getCameraBoxDimensions(
  stageWidth: number,
  stageHeight: number,
  config: CameraOverlayConfig
): { w: number; h: number } {
  const w = stageWidth * config.widthRatio;
  if (config.maskShape === 'circle' || config.maskShape === 'star' || config.maskShape === 'triangle' || config.maskShape === 'diamond' || config.maskShape === 'hexagon' || config.maskShape === 'octagon' || config.maskShape === 'custom-polygon') {
    if (config.aspectRatio === '1:1') {
      return { w, h: w };
    }
    if (config.aspectRatio === '4:3') {
      return { w, h: (w * 3) / 4 };
    }
    return { w, h: (w * 9) / 16 };
  }
  if (config.aspectRatio === '1:1') {
    return { w, h: w };
  }
  if (config.aspectRatio === '4:3') {
    return { w, h: (w * 3) / 4 };
  }
  return { w, h: Math.min(stageHeight * 0.8, (w * 9) / 16) };
}
