import { describe, expect, it } from 'vitest';
import { defaultImageSettings, imageDimensions, paintImageExport, planTreePng, treePngCaption, type ImageExportScene } from '../src/export/tree-png';
import { radialStickerBounds, radialStickerLayout } from '../src/tree/radial-sticker-placement';

describe('tree PNG framing', () => {
  it('centers an asymmetric tree and its portraits above a single short caption', () => {
    const bounds = { minX: -2, maxX: 5, minY: -3, maxY: 1, width: 7, height: 4 };
    const { width, height, viewport, transform: { x, y, k } } = planTreePng(bounds);
    expect(viewport).toEqual({ width: 1800, height: 1800 });
    expect(height - viewport.height).toBeLessThan(height * 0.05);
    expect((bounds.minX + bounds.maxX) / 2 * k + x).toBeCloseTo(width / 2);
    expect((bounds.minY + bounds.maxY) / 2 * k + y).toBeCloseTo(viewport.height / 2);
    expect(bounds.width * k).toBeGreaterThan(width * 0.9);
    expect(bounds.minY * k + y).toBeGreaterThan(0);
    expect(bounds.maxY * k + y).toBeLessThan(viewport.height);
    expect(treePngCaption(56)).toBe('Your Tree - 56 species');
  });

  it('allows a paused growth frame to fit the revealed portraits without repacking them', () => {
    const complete = radialStickerLayout([
      { id: 'first', angle: 0, width: 0.3, height: 0.3 },
      { id: 'later', angle: Math.PI / 2, width: 1.4, height: 1.8 },
    ]);
    const first = complete.points.filter(point => point.id === 'first');
    const completedFit = planTreePng(complete.bounds);
    const revealedFit = planTreePng(radialStickerBounds(first));
    expect(revealedFit.transform.k).toBeGreaterThan(completedFit.transform.k);
    expect(radialStickerBounds([])).toMatchObject({ minX: -1.14, maxX: 1.14, minY: -1.14, maxY: 1.14 });
  });

  it('keeps the selected social-media size, rotates the canvas, and gives a captionless image the full frame', () => {
    expect(imageDimensions({ preset: 'story', orientation: 'portrait' })).toEqual({ width: 1080, height: 1920 });
    expect(imageDimensions({ preset: 'story', orientation: 'landscape' })).toEqual({ width: 1920, height: 1080 });
    expect(imageDimensions({ preset: 'square', orientation: 'landscape' })).toEqual({ width: 1800, height: 1800 });
    const settings = { ...defaultImageSettings, title: '  ', count: 'hidden' } as const;
    const plan = planTreePng(radialStickerBounds([]), settings);
    expect(plan.viewport).toEqual({ width: plan.width, height: plan.height });
  });

  it('draws the custom title and selected count on the PNG canvas while leaving transparent pixels unfilled', () => {
    const text: string[] = [];
    const fills: number[][] = [];
    const context = {
      clearRect() {}, fillText(value: string) { text.push(value); }, fillRect(...coords: number[]) { fills.push(coords); },
    };
    const canvas = { width: 0, height: 0, getContext: () => context } as unknown as HTMLCanvasElement;
    const scene: ImageExportScene = {
      speciesCount: 56, supportsPortraitsOnly: true, layout: () => ({ bounds: radialStickerBounds([]) }),
      paint() {}, settleArtwork: async () => {}, dispose() {},
    };
    paintImageExport(canvas, scene, { ...defaultImageSettings, title: ' Reese’s Collection ', count: 'large', transparent: true });
    expect(text).toEqual(['Reese’s Collection', '56 species']);
    expect(fills).toEqual([]);
    paintImageExport(canvas, scene, { ...defaultImageSettings, title: 'Reese’s Collection', count: 'hidden' });
    expect(text.at(-1)).toBe('Reese’s Collection');
    expect(fills).toEqual([[0, 1800, 1800, 80]]);
  });

  it('fits a custom title and count inside the scene’s reserved opening and uses the whole canvas', () => {
    const bounds = { minX: -2, maxX: 7, minY: -4, maxY: 3, width: 9, height: 7 };
    const reserve = { x: 0, y: 0, width: 1.8, height: 1.1 };
    const labels: { text: string; x: number; y: number; maxWidth: number; width: number }[] = [];
    const context = {
      font: '',
      clearRect() {},
      fillRect() { throw new Error('Centered exports have no footer'); },
      measureText(text: string) { return { width: text.length * Number.parseFloat(this.font.split(' ')[1]) * 0.5 }; },
      fillText(text: string, x: number, y: number, maxWidth: number) {
        labels.push({ text, x, y, maxWidth, width: this.measureText(text).width });
      },
    };
    const canvas = { width: 0, height: 0, getContext: () => context } as unknown as HTMLCanvasElement;
    const scene: ImageExportScene = {
      speciesCount: 56, supportsPortraitsOnly: true,
      layout: arrangement => ({ bounds, centerReserve: arrangement === 'center-label' ? reserve : undefined }),
      paint(_ctx, plan) { expect(plan.viewport).toEqual({ width: plan.width, height: plan.height }); },
      settleArtwork: async () => {}, dispose() {},
    };
    const settings = { ...defaultImageSettings, arrangement: 'center-label', preset: 'story', orientation: 'landscape' } as const;
    const title = 'A long title for my bird collection';
    paintImageExport(canvas, scene, { ...settings, title, count: 'large', transparent: true });
    const { transform } = planTreePng(bounds, settings, reserve);
    expect(labels.map(label => label.text)).toEqual([title, '56 species']);
    expect(labels[0].y).toBeLessThan(transform.y);
    expect(labels[1].y).toBeGreaterThan(transform.y);
    for (const label of labels) {
      expect(label.x).toBeCloseTo(transform.x);
      expect(label.x).not.toBeCloseTo(canvas.width / 2);
      expect(Math.abs(label.y - transform.y)).toBeLessThan(reserve.height * transform.k / 2);
      expect(label.width).toBeLessThanOrEqual(label.maxWidth + 0.001);
      expect(label.maxWidth).toBeLessThan(reserve.width * transform.k);
    }
    labels.length = 0;
    paintImageExport(canvas, scene, { ...settings, title: '', count: 'inline' });
    expect(labels).toEqual([expect.objectContaining({ text: '56 species', y: transform.y })]);
    labels.length = 0;
    paintImageExport(canvas, scene, { ...settings, title: ' ', count: 'hidden' });
    expect(labels).toEqual([]);
  });
});
