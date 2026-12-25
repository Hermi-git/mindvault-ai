import type { TopicMap } from '@/services/api';

export interface Size {
  width: number;
  height: number;
}

export const WIDE: Size = { width: 900, height: 620 };
/** For phones, where the wide drawing would shrink its names out of sight. */
export const TALL: Size = { width: 440, height: 560 };
const MARGIN = 90;

export interface Point {
  x: number;
  y: number;
}

export const radiusOf = (chunkCount: number) => 24 + Math.min(24, Math.sqrt(chunkCount) * 4);

/**
 * Place documents so that linked ones sit together: every pair pushes apart,
 * links pull, and everything drifts to the middle. It starts from a spiral, not
 * from chance, so the same library always gives the same map.
 */
export function layOut(
  { documents, links }: TopicMap,
  { width, height }: Size,
): Map<string, Point> {
  const points = documents.map((_, index) => {
    const angle = index * 2.4;
    const distance = 40 + 42 * Math.sqrt(index);
    return { x: Math.cos(angle) * distance, y: Math.sin(angle) * distance };
  });
  const indexOf = new Map(documents.map((document, index) => [document.id, index]));
  const room = Math.max(110, 330 / Math.sqrt(documents.length));

  for (let round = 0; round < 260; round++) {
    const heat = 14 * (1 - round / 260);
    const moves = points.map(({ x, y }) => ({
      x: -x * (width > height ? 0.012 : 0.02),
      y: -y * (width > height ? 0.02 : 0.012),
    }));
    const push = (a: number, b: number, force: number) => {
      const dx = points[a].x - points[b].x || 0.01;
      const dy = points[a].y - points[b].y || 0.01;
      const distance = Math.hypot(dx, dy);
      const [x, y] = [(dx / distance) * force, (dy / distance) * force];
      moves[a].x += x;
      moves[a].y += y;
      moves[b].x -= x;
      moves[b].y -= y;
    };
    for (let a = 0; a < points.length; a++) {
      for (let b = a + 1; b < points.length; b++) {
        const gap = Math.hypot(points[a].x - points[b].x, points[a].y - points[b].y);
        // Only neighbours push, so unrelated groups don't drive each other away.
        if (gap < room * 1.7) push(a, b, Math.min(12, (room * room) / Math.max(gap, 1) / 12));
      }
    }
    for (const { source, target, strength } of links) {
      const [a, b] = [indexOf.get(source)!, indexOf.get(target)!];
      const gap = Math.hypot(points[a].x - points[b].x, points[a].y - points[b].y);
      push(a, b, -(gap - room) * (0.04 + strength * 0.12));
    }
    points.forEach((point, index) => {
      const { x, y } = moves[index];
      const size = Math.hypot(x, y) || 1;
      point.x += (x / size) * Math.min(size, heat);
      point.y += (y / size) * Math.min(size, heat);
    });
  }

  // Fit the result into the drawing without stretching a small map too far.
  const [xs, ys] = [points.map((p) => p.x), points.map((p) => p.y)];
  const [left, right] = [Math.min(...xs), Math.max(...xs)];
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
  const scale = Math.min(
    (width - MARGIN * 2) / Math.max(right - left, 1),
    (height - MARGIN * 2) / Math.max(bottom - top, 1),
    2,
  );
  return new Map(
    documents.map((document, index) => [
      document.id,
      {
        x: width / 2 + (points[index].x - (left + right) / 2) * scale,
        y: height / 2 + (points[index].y - (top + bottom) / 2) * scale,
      },
    ]),
  );
}
