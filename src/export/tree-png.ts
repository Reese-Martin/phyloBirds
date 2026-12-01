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
export interface ImageExportSettings {
  preset: ImagePreset;
  orientation: 'portrait' | 'landscape';
  title: string;
  count: ImageCount;
  theme: 'light' | 'dark';
  transparent: boolean;
  portraitsOnly: boolean;
}

export const defaultImageSettings: Readonly<ImageExportSettings> = {
  preset: 'card', orientation: 'portrait', title: 'Your Tree', count: 'inline', theme: 'light',
  transparent: false, portraitsOnly: false,
};

const countFontSize = { small: 30, medium: 42, large: 62 } as const;

export function imageDimensions({ preset, orientation }: Pick<ImageExportSettings, 'preset' | 'orientation'>) {
  const { width, height } = imagePresets[preset];
  return orientation === 'landscape' ? { width: height, height: width } : { width, height };
}

export function planTreePng(bounds: RadialStickerBounds, settings = defaultImageSettings) {
  const { width, height } = imageDimensions(settings);
  const scale = Math.min(width, height) / 1800;
  const title = settings.title.trim();
  const stacked = title && settings.count in countFontSize;
  const captionHeight = !title && settings.count === 'hidden' ? 0
    : Math.round((stacked ? 64 + countFontSize[settings.count as keyof typeof countFontSize] : 80) * scale);
  const viewport = { width, height: height - captionHeight };
  const inset = Math.round(24 * scale);
  const fit = radialViewportFit(bounds, viewport.width - inset * 2, viewport.height - inset * 2);
  return {
    width, height, viewport, scale,
    transform: { ...fit, x: fit.x + inset, y: fit.y + inset },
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
  bounds(portraitsOnly: boolean): RadialStickerBounds;
  paint(ctx: CanvasRenderingContext2D, plan: ImageExportPlan, settings: ImageExportSettings, colors: Readonly<ColorPalette>): void;
  settleArtwork(): Promise<void>;
  dispose(): void;
}

export function paintImageExport(canvas: HTMLCanvasElement, scene: ImageExportScene, settings: ImageExportSettings) {
  const plan = planTreePng(scene.bounds(settings.portraitsOnly), settings);
  if (canvas.width !== plan.width) canvas.width = plan.width;
  if (canvas.height !== plan.height) canvas.height = plan.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser could not create an export canvas.');
  const colors = themeColors(settings.theme);
  ctx.clearRect(0, 0, plan.width, plan.height);
  scene.paint(ctx, plan, settings, colors);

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
