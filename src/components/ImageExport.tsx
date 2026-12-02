import { useEffect, useRef, useState } from 'react';
import {
  defaultImageSettings, imageDimensions, imagePresets, paintImageExport,
  type ImageCount, type ImageExportScene, type ImageExportSettings, type ImagePreset,
} from '../export/tree-png';
import './ImageExport.css';

interface ImageExportProps {
  capture: () => ImageExportScene | Promise<ImageExportScene>;
  theme: ImageExportSettings['theme'];
  kind: 'tree' | 'map';
}

const countOptions: { value: ImageCount; label: string }[] = [
  { value: 'inline', label: 'Beside title' }, { value: 'small', label: 'Small' },
  { value: 'medium', label: 'Medium' }, { value: 'large', label: 'Large' }, { value: 'hidden', label: 'Hide' },
];

export default function ImageExport({ capture, theme, kind }: ImageExportProps) {
  const [settings, setSettings] = useState<ImageExportSettings>(() => ({
    ...defaultImageSettings, theme, title: kind === 'tree' ? 'Your Tree' : 'Bird Map',
    count: kind === 'map' ? 'medium' : defaultImageSettings.count,
  }));
  const [scene, setScene] = useState<ImageExportScene | null>(null);
  const [prepared, setPrepared] = useState<{ settings: ImageExportSettings; file: File } | null>(null);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [attempt, setAttempt] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dimensions = imageDimensions(settings);
  const file = prepared?.settings === settings ? prepared.file : undefined;
  const canShare = file && Boolean(navigator.canShare?.({ files: [file] }));
  const canCopy = typeof ClipboardItem !== 'undefined' && Boolean(navigator.clipboard?.write);

  useEffect(() => {
    let active = true;
    let snapshot: ImageExportScene | undefined;
    const frame = requestAnimationFrame(async () => {
      try {
        snapshot = await capture();
        if (active) setScene(snapshot);
        else snapshot.dispose();
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : 'The export could not open.');
      }
    });
    return () => {
      active = false;
      cancelAnimationFrame(frame);
      snapshot?.dispose();
    };
  }, [capture, attempt]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!scene || !canvas) return;
    let active = true;
    const frame = requestAnimationFrame(async () => {
      try {
        paintImageExport(canvas, scene, settings);
        await Promise.all([scene.settleArtwork(), document.fonts.ready]);
        if (!active) return;
        paintImageExport(canvas, scene, settings);
        await scene.settleArtwork();
        if (!active) return;
        paintImageExport(canvas, scene, settings);
        const blob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(value => value ? resolve(value) : reject(new Error('The PNG could not be created.')), 'image/png');
        });
        if (active) setPrepared({ settings, file: new File([blob], `phylobirds-${kind}.png`, { type: 'image/png' }) });
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : 'The preview could not be created.');
      }
    });
    return () => { active = false; cancelAnimationFrame(frame); };
  }, [kind, scene, settings]);

  function update<K extends keyof ImageExportSettings>(key: K, value: ImageExportSettings[K]) {
    setSettings(previous => previous[key] === value ? previous : { ...previous, [key]: value });
    setFeedback('');
    if (scene) setError('');
  }

  function download() {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
    setFeedback('PNG downloaded.');
  }

  async function share() {
    if (!file || !canShare) return;
    try {
      await navigator.share({ files: [file] });
      setFeedback('Image shared.');
    } catch (reason) {
      if (!(reason instanceof Error && reason.name === 'AbortError')) setFeedback('Sharing is unavailable. Download the PNG to share it.');
    }
  }

  async function copy() {
    if (!file || !canCopy) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': file })]);
      setFeedback('Image copied.');
    } catch {
      setFeedback('The clipboard is unavailable. Download the PNG instead.');
    }
  }

  return <div className="image-export">
    <figure className="image-export-preview">
      <figcaption><strong>Preview</strong><span>{dimensions.width.toLocaleString()} × {dimensions.height.toLocaleString()} px</span></figcaption>
      <div className="image-export-artwork" data-transparent={settings.transparent} data-appearance={settings.theme}>
        <canvas ref={canvasRef} width={dimensions.width} height={dimensions.height} aria-label={`PNG preview${scene ? `, ${scene.speciesCount.toLocaleString()} species` : ''}`} role="img"/>
      </div>
    </figure>
    <div className="image-export-controls">
      <fieldset className="image-export-field">
        <legend>Image format</legend>
        <div className="image-export-presets">
          {(Object.keys(imagePresets) as ImagePreset[]).map(key => <button key={key} type="button" aria-pressed={settings.preset === key} onClick={() => update('preset', key)}>{imagePresets[key].label}</button>)}
        </div>
      </fieldset>
      <div className="image-export-row" role="group" aria-label="Orientation" aria-disabled={settings.preset === 'square'}>
        <span>Orientation</span>
        <div className="image-export-choice">
          <button type="button" disabled={settings.preset === 'square'} aria-pressed={settings.orientation === 'portrait'} onClick={() => update('orientation', 'portrait')}>Portrait</button>
          <button type="button" disabled={settings.preset === 'square'} aria-pressed={settings.orientation === 'landscape'} onClick={() => update('orientation', 'landscape')}>Landscape</button>
        </div>
      </div>
      <label className="image-export-field image-export-title">
        <span>Title <small>optional</small></span>
        <input type="text" value={settings.title} maxLength={80} placeholder="Reese’s Collection" onChange={event => update('title', event.target.value)}/>
      </label>
      {kind === 'tree' && scene && <fieldset className="image-export-field">
        <legend>Artwork</legend>
        <div className="image-export-choice">
          <button type="button" aria-pressed={settings.arrangement === 'current'} onClick={() => update('arrangement', 'current')}>{scene.supportsPortraitsOnly ? 'Tree and birds' : 'Birds only'}</button>
          {scene.supportsPortraitsOnly && <button type="button" aria-pressed={settings.arrangement === 'portraits'} onClick={() => update('arrangement', 'portraits')}>Birds only</button>}
          <button type="button" aria-pressed={settings.arrangement === 'center-label'} onClick={() => update('arrangement', 'center-label')}>Center title and count</button>
        </div>
      </fieldset>}
      <div className="image-export-row" role="group" aria-label="Appearance">
        <span>Appearance</span>
        <div className="image-export-choice">
          <button type="button" aria-pressed={settings.theme === 'light'} onClick={() => update('theme', 'light')}>Light</button>
          <button type="button" aria-pressed={settings.theme === 'dark'} onClick={() => update('theme', 'dark')}>Dark</button>
        </div>
      </div>
      <fieldset className="image-export-field">
        <legend>Species count</legend>
        <div className="image-export-choice image-export-count">
          {countOptions.map(option => <button key={option.value} type="button" aria-pressed={settings.count === option.value} onClick={() => update('count', option.value)}>{option.label}</button>)}
        </div>
      </fieldset>
      <label className="image-export-transparency"><input type="checkbox" checked={settings.transparent} onChange={event => update('transparent', event.target.checked)}/>Transparent background</label>
      <div className="image-export-actions">
        <button className="primary" type="button" disabled={!file} onClick={download}>Download PNG</button>
        {canShare && <button className="secondary" type="button" onClick={() => void share()}>Share image</button>}
        {canCopy && <button className="secondary" type="button" disabled={!file} onClick={() => void copy()}>Copy image</button>}
      </div>
      <p className="image-export-status" role="status">{feedback || (!file && !error ? 'Preparing preview…' : '')}</p>
      {error && <div className="image-export-error"><p role="alert">{error}</p><button className="text-button" type="button" onClick={() => {
        setScene(null); setPrepared(null); setError(''); setAttempt(previous => previous + 1);
      }}>Try again</button></div>}
    </div>
  </div>;
}
