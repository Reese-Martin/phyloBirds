import { projectCountReserve } from '../components/map-count-layout';
import type { CenterReserve } from '../embedding/sticker-packing';
import { radialViewportFit, type RadialStickerBounds } from '../tree/radial-sticker-placement';
import { DISPLAY_FONT, FONT, themeColors, type ColorPalette } from '../tree/visual-theme';

export const imagePresets = {
  card: { label: 'Tree card', width: 1800, height: 1880 },
  story: { label: 'Story', width: 1080, height: 1920 },
  post: { label: 'Post', width: 1440, height: 1800 },
  square: { label: 'Square', width: 1800, height: 1800 },
} as const;

export type ImagePreset = keyof typeof imagePresets;
export type ImageCount = 'inline' | 'small' | 'medium' | 'large' | 'hidden';
export type ImageArrangement = 'current' | 'portraits' | 'center-label';
export interface ImageExportSettings {
  preset: ImagePreset;
  orientation: 'portrait' | 'landscape';
  title: string;
  count: ImageCount;
  theme: 'light' | 'dark';
  transparent: boolean;
  arrangement: ImageArrangement;
}

export const defaultImageSettings: Readonly<ImageExportSettings> = {
  preset: 'card', orientation: 'portrait', title: 'Your Tree', count: 'inline', theme: 'light',
  transparent: false, arrangement: 'current',
};

const countFontSize = { small: 30, medium: 42, large: 62 } as const;

export function imageDimensions({ preset, orientation }: Pick<ImageExportSettings, 'preset' | 'orientation'>) {
  const { width, height } = imagePresets[preset];
  return orientation === 'landscape' ? { width: height, height: width } : { width, height };
}

export function planTreePng(bounds: RadialStickerBounds, settings = defaultImageSettings, centerReserve?: CenterReserve) {
  const { width, height } = imageDimensions(settings);
  const scale = Math.min(width, height) / 1800;
  const title = settings.title.trim();
  const stacked = title && settings.count in countFontSize;
  const captionHeight = centerReserve || (!title && settings.count === 'hidden') ? 0
    : Math.round((stacked ? 64 + countFontSize[settings.count as keyof typeof countFontSize] : 80) * scale);
  const viewport = { width, height: height - captionHeight };
  const inset = Math.round(24 * scale);
  const fit = radialViewportFit(bounds, viewport.width - inset * 2, viewport.height - inset * 2);
  const transform = { ...fit, x: fit.x + inset, y: fit.y + inset };
  return {
    width, height, viewport, scale, transform,
    centerLabel: centerReserve ? projectCountReserve(centerReserve, transform) : undefined,
  };
}

export function treePngCaption(speciesCount: number, title = 'Your Tree') {
  const count = `${speciesCount.toLocaleString()} species`;
  return title.trim() ? `${title.trim()} - ${count}` : count;
}

export type ImageExportPlan = ReturnType<typeof planTreePng>;
export interface ImageExportScene {
  speciesCount: number;
  supportsPortraitsOnly: boolean;
  layout(arrangement: ImageArrangement): { bounds: RadialStickerBounds; centerReserve?: CenterReserve };
  paint(ctx: CanvasRenderingContext2D, plan: ImageExportPlan, settings: ImageExportSettings, colors: Readonly<ColorPalette>): void;
  settleArtwork(): Promise<void>;
  dispose(): void;
}

function paintCenteredLabel(ctx: CanvasRenderingContext2D, box: NonNullable<ImageExportPlan['centerLabel']>, speciesCount: number, settings: ImageExportSettings, colors: Readonly<ColorPalette>) {
  const title = settings.title.trim();
  const lines: { text: string; size: number; family: string }[] = [];
  if (settings.count === 'inline') {
    lines.push({ text: treePngCaption(speciesCount, title), size: 40, family: DISPLAY_FONT });
  } else {
    if (title) lines.push({ text: title, size: 40, family: DISPLAY_FONT });
    if (settings.count !== 'hidden') {
      lines.push({ text: treePngCaption(speciesCount, ''), size: countFontSize[settings.count], family: FONT });
    }
  }
  if (!lines.length) return;

  const width = box.width * 0.88;
  const lineHeight = 1.22;
  const height = lines.reduce((sum, line) => sum + line.size * lineHeight, 0);
  let scale = Math.min(box.height / 110, box.height * 0.76 / height);
  // Fit the group uniformly so long titles keep their proportions and stay inside the hole.
  for (const line of lines) {
    ctx.font = `600 ${line.size}px ${line.family}`;
    scale = Math.min(scale, width / ctx.measureText(line.text).width);
  }
  const x = box.x + box.width / 2;
  let y = box.y + (box.height - height * scale) / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colors.ink;
  for (const line of lines) {
    const size = line.size * scale;
    const step = size * lineHeight;
    ctx.font = `600 ${size}px ${line.family}`;
    ctx.fillText(line.text, x, y + step / 2, width);
    y += step;
  }
}

export function paintImageExport(canvas: HTMLCanvasElement, scene: ImageExportScene, settings: ImageExportSettings) {
  const { bounds, centerReserve } = scene.layout(settings.arrangement);
  const plan = planTreePng(bounds, settings, centerReserve);
  if (canvas.width !== plan.width) canvas.width = plan.width;
  if (canvas.height !== plan.height) canvas.height = plan.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser could not create an export canvas.');
  const colors = themeColors(settings.theme);
  ctx.clearRect(0, 0, plan.width, plan.height);
  scene.paint(ctx, plan, settings, colors);

  if (plan.centerLabel) {
    paintCenteredLabel(ctx, plan.centerLabel, scene.speciesCount, settings, colors);
    return;
  }

  const y = plan.viewport.height;
  if (plan.height === y) return;
  if (!settings.transparent) {
    ctx.fillStyle = colors.paper;
    ctx.fillRect(0, y, plan.width, plan.height - y);
  }
  const title = settings.title.trim();
  const center = plan.width / 2;
  const maxWidth = plan.width - 96 * plan.scale;
  const labelSize = settings.count === 'inline' || settings.count === 'hidden' ? 40 : countFontSize[settings.count];
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colors.ink;
  ctx.font = `600 ${40 * plan.scale}px ${DISPLAY_FONT}`;
  if (settings.count === 'hidden' || settings.count === 'inline') {
    const caption = settings.count === 'hidden' ? title : treePngCaption(scene.speciesCount, title);
    ctx.fillText(caption, center, (y + plan.height) / 2, maxWidth);
  } else {
    if (title) ctx.fillText(title, center, y + 25 * plan.scale, maxWidth);
    ctx.font = `600 ${labelSize * plan.scale}px ${FONT}`;
    const countY = title ? y + (60 + labelSize / 2) * plan.scale : (y + plan.height) / 2;
    ctx.fillText(treePngCaption(scene.speciesCount, ''), center, countY, maxWidth);
  }
}
