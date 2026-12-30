// ─────────────────────────────────────────────────────────────
// Slimme blokken: onderdelen die eerst als eigen code op de Mythox-site
// stonden en nu standaard in Folio zitten. Inhoudsopgave, kruimelpad,
// paginamenu, vorige/volgende, zoeken, tabel, vergelijkingstabel,
// aftellen, mededelingsbalk, kopieerknop, sectiebalk, afbeelding met
// punten en een lijst uit JSON.
//
// Elk blok heeft één beschrijving (BLOCKS) waar de Studio het
// instellingenpaneel uit maakt, één renderer (renderWidget) voor de
// gepubliceerde site én het canvas, en een stukje BLOCKS_JS dat het in de
// browser laat werken. Zonder JavaScript blijft alles leesbaar.
// ─────────────────────────────────────────────────────────────

import type { Asset, FrameNode, SiteSettings, VNode, WidgetKind, WidgetNode, Size } from './types.js';
import { richText } from './effects.js';
import { assetUrl, hiddenEverywhere, uid, walk } from './tree.js';

const esc = (s: string) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Een pagina zoals de blokken hem kennen (voor menu, kruimelpad en vorige/volgende). */
export interface PageRef {
  slug: string;
  title: string;
  path: string;
  sort?: number;
  description?: string;
}

export interface BlockCtx {
  site: SiteSettings;
  assets: Record<string, Asset>;
  pages?: PageRef[];
  /** Pad van de pagina die gerenderd wordt, bv. /wiki/land/. */
  path?: string;
  /** De hele (uitgeklapte) pagina, voor de inhoudsopgave en de sectiebalk. */
  tree?: FrameNode;
  /** Adres van de zoekindex voor deze taal. */
  searchSrc?: string;
  mediaUrl?: (u: string | undefined) => string | undefined;
}

export interface BlockField {
  key: string;
  label: string;
  type: 'text' | 'textarea' | 'number' | 'toggle' | 'select' | 'asset' | 'datetime';
  options?: { value: string; label: string }[];
  placeholder?: string;
  help?: string;
}

export interface BlockDef {
  kind: WidgetKind;
  name: string;
  category: 'Navigatie' | 'Inhoud' | 'Interactief';
  description: string;
  /** SVG-paden (24×24) voor het icoon in de Studio. */
  icon: string;
  fields: BlockField[];
  defaults: Record<string, string | number | boolean>;
  size?: Size;
}

const TZ = ['Europe/Amsterdam', 'Europe/London', 'America/New_York', 'America/Los_Angeles', 'Asia/Tokyo', 'UTC'].map((z) => ({ value: z, label: z }));

export const BLOCKS: BlockDef[] = [
  {
    kind: 'toc',
    name: 'Inhoudsopgave',
    category: 'Navigatie',
    description: '"Op deze pagina": maakt zichzelf uit de koppen (h2 en h3) en loopt mee met scrollen.',
    icon: '<path d="M8 6h12M8 12h12M8 18h8M4 6h.01M4 12h.01M4 18h.01"/>',
    fields: [
      { key: 'title', label: 'Titel', type: 'text' },
      { key: 'levels', label: 'Koppen', type: 'select', options: [{ value: 'h2', label: 'Alleen h2' }, { value: 'h2h3', label: 'h2 en h3' }] },
      { key: 'sticky', label: 'Blijft staan bij scrollen', type: 'toggle' },
    ],
    defaults: { title: 'Op deze pagina', levels: 'h2', sticky: true },
    size: { width: 'fixed', w: 200 },
  },
  {
    kind: 'breadcrumbs',
    name: 'Kruimelpad',
    category: 'Navigatie',
    description: 'Home / Wiki / Deze pagina. Volgt vanzelf het adres en helpt Google.',
    icon: '<path d="M3 12h4M10 12h4M17 12h4M7 9l3 3-3 3M14 9l3 3-3 3"/>',
    fields: [
      { key: 'home', label: 'Naam van de homepage', type: 'text' },
      { key: 'sep', label: 'Scheiding', type: 'text', placeholder: '/' },
    ],
    defaults: { home: 'Home', sep: '/' },
  },
  {
    kind: 'sidebar',
    name: 'Paginamenu',
    category: 'Navigatie',
    description: 'Lijst van alle pagina\u2019s in een map (zoals /wiki/), met de huidige pagina gemarkeerd. Op een telefoon klapt hij in.',
    icon: '<rect x="3" y="4" width="6" height="16" rx="1"/><path d="M13 7h8M13 12h8M13 17h5"/>',
    fields: [
      { key: 'folder', label: 'Map', type: 'text', placeholder: 'leeg = map van deze pagina', help: 'Het begin van het adres, zonder schuine strepen. Bijvoorbeeld wiki voor alle pagina\u2019s onder /wiki/.' },
      { key: 'title', label: 'Titel', type: 'text' },
      { key: 'index', label: 'Voorpagina van de map bovenaan', type: 'toggle' },
      { key: 'mobile', label: 'Knop op telefoon', type: 'text' },
    ],
    defaults: { folder: '', title: '', index: true, mobile: 'Alle pagina\u2019s' },
    size: { width: 'fixed', w: 220 },
  },
  {
    kind: 'pagenav',
    name: 'Vorige / volgende',
    category: 'Navigatie',
    description: 'Twee knoppen naar de vorige en volgende pagina in dezelfde map.',
    icon: '<path d="M9 6l-6 6 6 6M15 6l6 6-6 6"/>',
    fields: [
      { key: 'prev', label: 'Tekst vorige', type: 'text' },
      { key: 'next', label: 'Tekst volgende', type: 'text' },
      { key: 'folder', label: 'Map', type: 'text', placeholder: 'leeg = map van deze pagina' },
    ],
    defaults: { prev: 'Vorige', next: 'Volgende', folder: '' },
    size: { width: 'fill' },
  },
  {
    kind: 'search',
    name: 'Zoeken',
    category: 'Navigatie',
    description: 'Zoekt in alle pagina\u2019s van je site, met de treffer gemarkeerd. Werkt zonder externe dienst. Sneltoets Ctrl+K.',
    icon: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
    fields: [
      { key: 'look', label: 'Vorm', type: 'select', options: [{ value: 'button', label: 'Knop' }, { value: 'field', label: 'Zoekveld' }, { value: 'icon', label: 'Alleen icoon' }] },
      { key: 'label', label: 'Tekst', type: 'text' },
      { key: 'placeholder', label: 'Tekst in het zoekvenster', type: 'text' },
      { key: 'hint', label: 'Voorbeeld als je nog niets typt', type: 'text' },
      { key: 'empty', label: 'Als er niets gevonden is', type: 'text' },
      { key: 'shortcut', label: 'Sneltoets Ctrl+K en /', type: 'toggle' },
    ],
    defaults: { look: 'button', label: 'Zoeken', placeholder: 'Zoek op de site', hint: 'Typ een woord om te zoeken.', empty: 'Niks gevonden. Probeer een ander woord.', shortcut: true },
    size: { width: 'hug' },
  },
  {
    kind: 'table',
    name: 'Tabel',
    category: 'Inhoud',
    description: 'Een echte tabel met koprij. Eén regel per rij, kolommen gescheiden door |.',
    icon: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16"/>',
    fields: [
      { key: 'rows', label: 'Inhoud', type: 'textarea', help: 'Eén regel per rij, kolommen gescheiden door een |. De eerste regel is de koprij. **vet** en [links](/pagina/) werken.' },
      { key: 'header', label: 'Eerste regel is de koprij', type: 'toggle' },
      { key: 'firstCol', label: 'Eerste kolom vet', type: 'toggle' },
      { key: 'striped', label: 'Om en om een vlakje', type: 'toggle' },
      { key: 'caption', label: 'Onderschrift', type: 'text' },
    ],
    defaults: { rows: 'Wat | Basis | Pro\nPrijs | Gratis | \u20ac5 per maand\nOpslag | 1 GB | 50 GB\nSupport | E-mail | **Chat**', header: true, firstCol: true, striped: false, caption: '' },
    size: { width: 'fill' },
  },
  {
    kind: 'compare',
    name: 'Vergelijkingstabel',
    category: 'Interactief',
    description: 'Pakketten, ranks of producten naast elkaar. Met zoeken, kiezen wat je vergelijkt en \u201calleen verschillen\u201d.',
    icon: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M15 4v16M3 10h18"/><path d="m5 14 1 1 2-2"/>',
    fields: [
      { key: 'columns', label: 'Kolommen', type: 'text', help: 'Namen gescheiden door |, bijvoorbeeld Basis | Pro | Ultra.' },
      { key: 'rows', label: 'Rijen', type: 'textarea', help: 'Eén regel per rij: naam | waarde per kolom. Ja, nee, getallen en tekst kunnen. # Kop begint een groep. Naam ~ uitleg zet een kleine uitleg onder de naam.' },
      { key: 'search', label: 'Zoekveld', type: 'toggle' },
      { key: 'diff', label: 'Knop "alleen verschillen"', type: 'toggle' },
      { key: 'pick', label: 'Kolommen aan- en uitzetten', type: 'toggle' },
      { key: 'best', label: 'Beste waarde markeren', type: 'select', options: [{ value: 'high', label: 'Hoogste is best' }, { value: 'low', label: 'Laagste is best' }, { value: 'none', label: 'Niet markeren' }] },
      { key: 'featured', label: 'Uitgelichte kolom', type: 'number', help: '1 = eerste kolom. Leeg = geen.' },
    ],
    defaults: {
      columns: 'Basis | Pro | Ultra',
      rows: '# Algemeen\nPrijs per maand ~ excl. btw | \u20ac0 | \u20ac9 | \u20ac19\nProjecten | 3 | 25 | 100\n# Extra\nEigen domein | nee | ja | ja\nVoorrang bij support | nee | nee | ja\nTeamleden | 1 | 3 | 10',
      search: true,
      diff: true,
      pick: true,
      best: 'high',
      featured: 2,
    },
    size: { width: 'fill' },
  },
  {
    kind: 'countdown',
    name: 'Aftellen',
    category: 'Interactief',
    description: 'Telt af naar een datum en tijd, en laat daarna je eigen tekst zien.',
    icon: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/>',
    fields: [
      { key: 'date', label: 'Datum en tijd', type: 'datetime' },
      { key: 'tz', label: 'Tijdzone', type: 'select', options: TZ },
      { key: 'done', label: 'Tekst na afloop', type: 'text' },
      { key: 'labels', label: 'Woorden', type: 'text', help: 'Dagen, uren, minuten en seconden, gescheiden door komma\u2019s.' },
      { key: 'seconds', label: 'Seconden tonen', type: 'toggle' },
      { key: 'showDate', label: 'Datum eronder tonen', type: 'toggle' },
    ],
    defaults: { date: '', tz: 'Europe/Amsterdam', done: 'Het is zover!', labels: 'dagen,uur,min,sec', seconds: true, showDate: false },
    size: { width: 'hug' },
  },
  {
    kind: 'banner',
    name: 'Mededelingsbalk',
    category: 'Interactief',
    description: 'Balk met een mededeling. Weggeklikt blijft hij weg, tot je de tekst verandert.',
    icon: '<rect x="2" y="6" width="20" height="8" rx="2"/><path d="M18 9l-2 2M16 9l2 2"/>',
    fields: [
      { key: 'text', label: 'Tekst', type: 'text' },
      { key: 'linkText', label: 'Linktekst', type: 'text' },
      { key: 'url', label: 'Link', type: 'text', placeholder: '/nieuws/ of https://…' },
      { key: 'dismissible', label: 'Weg te klikken', type: 'toggle' },
      { key: 'sticky', label: 'Blijft bovenaan bij scrollen', type: 'toggle' },
    ],
    defaults: { text: 'Nieuw: bekijk wat er veranderd is.', linkText: 'Lees meer', url: '', dismissible: true, sticky: false },
    size: { width: 'fill' },
  },
  {
    kind: 'copy',
    name: 'Kopieerknop',
    category: 'Interactief',
    description: 'Kopieert een tekst met één klik, zoals een server-IP, kortingscode of e-mailadres.',
    icon: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    fields: [
      { key: 'value', label: 'Wat er gekopieerd wordt', type: 'text' },
      { key: 'label', label: 'Tekst op de knop', type: 'text', placeholder: 'leeg = wat er gekopieerd wordt' },
      { key: 'hint', label: 'Kleine tekst', type: 'text' },
      { key: 'done', label: 'Na kopi\u00ebren', type: 'text' },
    ],
    defaults: { value: 'play.voorbeeld.nl', label: '', hint: 'Klik om te kopi\u00ebren', done: 'Gekopieerd!' },
    size: { width: 'hug' },
  },
  {
    kind: 'sectionnav',
    name: 'Sectiebalk',
    category: 'Navigatie',
    description: 'Zwevende balk met de secties van de pagina. Laat zien waar je bent; toetsen 1 t/m 9 springen erheen.',
    icon: '<circle cx="19" cy="6" r="1.5"/><circle cx="19" cy="12" r="1.5"/><circle cx="19" cy="18" r="1.5"/><path d="M4 6h10M4 12h10M4 18h10"/>',
    fields: [
      { key: 'position', label: 'Plek', type: 'select', options: [{ value: 'right', label: 'Rechts' }, { value: 'left', label: 'Links' }, { value: 'bottom', label: 'Onderaan' }] },
      { key: 'labels', label: 'Namen', type: 'select', options: [{ value: 'hover', label: 'Bij hover' }, { value: 'always', label: 'Altijd' }, { value: 'none', label: 'Nooit' }] },
      { key: 'keys', label: 'Toetsen 1 t/m 9', type: 'toggle' },
    ],
    defaults: { position: 'right', labels: 'hover', keys: true },
    size: { width: 'hug' },
  },
  {
    kind: 'hotspots',
    name: 'Afbeelding met punten',
    category: 'Interactief',
    description: 'Een kaart of foto met punten waar je op klikt voor uitleg. Inzoomen en slepen kan ook.',
    icon: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.5"/><circle cx="15" cy="14" r="1.5"/>',
    fields: [
      { key: 'asset', label: 'Afbeelding', type: 'asset' },
      { key: 'points', label: 'Punten', type: 'textarea', help: 'Eén punt per regel: links % | boven % | titel | uitleg | link (link mag weg). Bijvoorbeeld 40 | 62 | De haven | Hier start je reis.' },
      { key: 'zoom', label: 'Inzoomen en slepen', type: 'toggle' },
      { key: 'numbers', label: 'Nummers op de punten', type: 'toggle' },
    ],
    defaults: { asset: '', points: '30 | 40 | Startpunt | Hier begin je.\n62 | 58 | Uitkijkpunt | Mooiste uitzicht van de kaart.', zoom: true, numbers: false },
    size: { width: 'fill' },
  },
  {
    kind: 'jsonlist',
    name: 'Lijst uit JSON',
    category: 'Interactief',
    description: 'Haalt een lijst op van een adres (JSON) en zet die als tabel neer, zoals een ranglijst.',
    icon: '<path d="M8 4H6a2 2 0 0 0-2 2v4l-2 2 2 2v4a2 2 0 0 0 2 2h2M16 4h2a2 2 0 0 1 2 2v4l2 2-2 2v4a2 2 0 0 1-2 2h-2"/>',
    fields: [
      { key: 'url', label: 'Adres', type: 'text', placeholder: 'https://… of /data/top.json' },
      { key: 'path', label: 'Waar de lijst staat', type: 'text', placeholder: 'leeg, of bv. data.spelers', help: 'Laat leeg als het bestand zelf een lijst is.' },
      { key: 'columns', label: 'Kolommen', type: 'text', help: 'Kop:veld, gescheiden door |. Bijvoorbeeld Speler:name | Punten:score.' },
      { key: 'limit', label: 'Hoeveel rijen', type: 'number' },
      { key: 'numbered', label: 'Nummers ervoor', type: 'toggle' },
      { key: 'empty', label: 'Als er niets is', type: 'text' },
      { key: 'refresh', label: 'Elke zoveel seconden verversen', type: 'number', help: 'Leeg of 0 = niet.' },
    ],
    defaults: { url: '', path: '', columns: 'Naam:name | Score:score', limit: 10, numbered: true, empty: 'Nog geen gegevens.', refresh: 0 },
    size: { width: 'fill' },
  },
];

export const blockDef = (kind: WidgetKind) => BLOCKS.find((b) => b.kind === kind)!;

/** Waarde van een instelling, met de standaard als hij niet gezet is. */
export function bprop<T extends string | number | boolean>(n: WidgetNode, key: string): T {
  const v = n.props?.[key];
  return (v === undefined || v === null ? blockDef(n.kind)?.defaults[key] : v) as T;
}

export function newWidget(kind: WidgetKind): WidgetNode {
  const d = blockDef(kind);
  return { id: uid(), type: 'widget', name: d.name, kind, props: { ...d.defaults }, size: d.size ? structuredClone(d.size) : undefined };
}

// ── Hulpjes ──────────────────────────────────────────────────

/** Tekst zonder opmaaktekens. */
export function plain(src: string): string {
  return src
    .replace(/\[\[([^\]|]+)[^\]]*\]\]/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\{[^}]*\}/g, '$1')
    .replace(/(\*\*|__|~~|==|\*|`)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function slugText(s: string): string {
  return plain(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'sectie';
}

const ICONS = {
  search: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>',
  yes: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
  copy: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>',
  close: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  arrowL: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>',
  arrowR: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
  play: '<svg viewBox="0 0 68 48" width="68" height="48" aria-hidden="true"><path d="M66.5 7.7a8.5 8.5 0 0 0-6-6C55.3.3 34 .3 34 .3s-21.3 0-26.5 1.4a8.5 8.5 0 0 0-6 6C.1 13 .1 24 .1 24s0 11 1.4 16.3a8.5 8.5 0 0 0 6 6C12.7 47.7 34 47.7 34 47.7s21.3 0 26.5-1.4a8.5 8.5 0 0 0 6-6C67.9 35 67.9 24 67.9 24s0-11-1.4-16.3Z" fill="#f00"/><path d="M45 24 27 14v20" fill="#fff"/></svg>',
};

/** Slug van de huidige pagina, via het pad. */
function currentSlug(ctx: BlockCtx): string | undefined {
  const p = ctx.pages?.find((x) => x.path === ctx.path);
  return p?.slug;
}

/** Map van een pagina: wiki/land → wiki. Een voorpagina met kinderen (wiki) is zelf de map. */
function folderOf(ctx: BlockCtx, folder: string): string {
  const f = folder.replace(/^\/+|\/+$/g, '');
  if (f) return f;
  const slug = currentSlug(ctx) ?? '';
  if (slug.includes('/')) return slug.slice(0, slug.lastIndexOf('/'));
  if (slug && ctx.pages?.some((p) => p.slug.startsWith(slug + '/'))) return slug;
  return '';
}

function pagesIn(ctx: BlockCtx, folder: string): PageRef[] {
  const depth = folder ? folder.split('/').length + 1 : 1;
  return (ctx.pages ?? [])
    .filter((p) => p.slug && p.slug !== '404' && (folder ? p.slug.startsWith(folder + '/') : true) && p.slug.split('/').length === depth)
    .sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0) || a.title.localeCompare(b.title));
}

const href = (u: string) => (/^(https?:\/\/|mailto:|tel:|\/|#)/i.test(u.trim()) ? u.trim() : '');

/** Datum + tijd in een tijdzone → milliseconden (UTC). */
export function zonedTime(local: string, tz: string): number | null {
  const m = local.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
  if (!m) return null;
  const guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0));
  try {
    const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const at = (t: number) => {
      const o: Record<string, number> = {};
      for (const p of f.formatToParts(new Date(t))) if (p.type !== 'literal') o[p.type] = +p.value;
      return Date.UTC(o.year, o.month - 1, o.day, o.hour % 24, o.minute, o.second) - t;
    };
    const off1 = at(guess);
    const off2 = at(guess - off1);
    return guess - (off2 === off1 ? off1 : off2);
  } catch {
    return guess;
  }
}

/** Kopjes (h2/h3) die op de pagina staan, in volgorde. */
export function pageHeadings(tree: FrameNode | undefined, levels: 'h2' | 'h2h3' = 'h2h3'): { level: 2 | 3; text: string; id?: string }[] {
  const out: { level: 2 | 3; text: string; id?: string }[] = [];
  if (!tree) return out;
  walk(tree, (n) => {
    if ((n as { hidden?: boolean }).hidden) return false;
    if (n.type === 'frame' && (n.tag === 'header' || n.tag === 'footer' || n.tag === 'nav')) return false;
    if (n.type === 'text' && (n.tag === 'h2' || (n.tag === 'h3' && levels === 'h2h3'))) {
      const t = plain(n.content);
      if (t) out.push({ level: n.tag === 'h2' ? 2 : 3, text: t, id: n.anchor });
    }
  });
  return out;
}

/** Elke h2 en h3 zonder anker krijgt er een, zodat inhoudsopgave en zoeken ernaar kunnen springen. */
export function withHeadingAnchors<T extends VNode>(tree: T): T {
  const used = new Set<string>();
  walk(tree, (n) => void (n.anchor && used.add(n.anchor)));
  let todo = false;
  walk(tree, (n) => void (n.type === 'text' && (n.tag === 'h2' || n.tag === 'h3') && !n.anchor && plain(n.content) && (todo = true)));
  if (!todo) return tree;
  const copy = structuredClone(tree);
  walk(copy, (n) => {
    if (n.type === 'text' && (n.tag === 'h2' || n.tag === 'h3') && !n.anchor) {
      const base = slugText(n.content);
      let id = base;
      for (let i = 2; used.has(id); i++) id = `${base}-${i}`;
      used.add(id);
      n.anchor = id;
    }
  });
  return copy;
}

/** Gebruikt deze pagina iets uit BLOCKS_JS / BLOCKS_CSS? */
export function usesBlocks(tree: VNode): boolean {
  let yes = false;
  walk(tree, (n) => {
    if (
      n.type === 'widget' ||
      (n.type === 'frame' && (n.tabs || n.catalog || n.smartNav || n.tag === 'details')) ||
      n.effects?.tooltip?.text ||
      (n.type === 'video' && n.scrub) ||
      (n.type === 'embed' && n.lite) ||
      (n.type === 'button' && n.action)
    ) {
      yes = true;
      return false;
    }
  });
  return yes;
}

// ── Renderen ─────────────────────────────────────────────────

const cells = (line: string) => line.split('|').map((c) => c.trim());
const isYes = (v: string) => /^(ja|yes|true|✓|✔|v|y|x)$/i.test(v.trim());
const isNo = (v: string) => /^(nee|no|false|-|–|—|✗|✕|n)$/i.test(v.trim()) || !v.trim();
const num = (v: string) => {
  const m = v.replace(/\s/g, '').match(/-?\d+(?:[.,]\d+)?/);
  return m ? parseFloat(m[0].replace(',', '.')) : null;
};

export function renderWidget(n: WidgetNode, ctx: BlockCtx, cls: string, attrs: string): string {
  const P = <T extends string | number | boolean>(k: string) => bprop<T>(n, k);
  switch (n.kind) {
    case 'toc': {
      const hs = pageHeadings(ctx.tree, P<string>('levels') === 'h2h3' ? 'h2h3' : 'h2');
      const title = P<string>('title');
      const items = hs.map((h) => `<li class="v-toc-l${h.level}"><a href="#${esc(h.id ?? slugText(h.text))}">${esc(h.text)}</a></li>`).join('');
      return `<nav class="${cls} v-toc${P('sticky') ? ' v-sticky' : ''}" aria-label="${esc(title || 'Op deze pagina')}"${attrs}>${title ? `<b class="v-toc-t">${esc(title)}</b>` : ''}<ul>${items || '<li class="v-muted">Nog geen koppen (h2) op deze pagina.</li>'}</ul></nav>`;
    }
    case 'breadcrumbs': {
      const slug = currentSlug(ctx) ?? '';
      const home = ctx.pages?.find((p) => p.slug === '');
      const crumbs: { t: string; u?: string }[] = [{ t: P<string>('home') || 'Home', u: home?.path ?? '/' }];
      const segs = slug ? slug.split('/') : [];
      segs.forEach((_, i) => {
        const s = segs.slice(0, i + 1).join('/');
        const pg = ctx.pages?.find((p) => p.slug === s);
        if (pg) crumbs.push({ t: pg.title, u: i === segs.length - 1 ? undefined : pg.path });
      });
      if (!slug && !ctx.pages) crumbs.push({ t: 'Deze pagina' });
      const sep = `<span class="v-bc-sep" aria-hidden="true">${esc(P<string>('sep') || '/')}</span>`;
      const ld = ctx.site.domain && crumbs.length > 1
        ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.t, ...(c.u ? { item: `https://${ctx.site.domain}${c.u}` } : {}) })) }).replace(/</g, '\\u003c')}</script>`
        : '';
      return `<nav class="${cls} v-bc" aria-label="Kruimelpad"${attrs}><ol>${crumbs.map((c, i) => `<li>${i ? sep : ''}${c.u ? `<a href="${esc(c.u)}">${esc(c.t)}</a>` : `<span aria-current="page">${esc(c.t)}</span>`}</li>`).join('')}</ol>${ld}</nav>`;
    }
    case 'sidebar': {
      const folder = folderOf(ctx, P<string>('folder'));
      const idx = folder ? ctx.pages?.find((p) => p.slug === folder) : undefined;
      const list = [...(P('index') && idx ? [idx] : []), ...pagesIn(ctx, folder)];
      const title = P<string>('title');
      const items = list.length
        ? list.map((p) => `<li><a href="${esc(p.path)}"${p.path === ctx.path ? ' aria-current="page"' : ''}>${esc(p.title)}</a></li>`).join('')
        : `<li class="v-muted">Nog geen pagina\u2019s in deze map.</li>`;
      return `<nav class="${cls} v-side" aria-label="${esc(title || 'Pagina\u2019s')}"${attrs}><details open><summary>${esc(P<string>('mobile') || 'Menu')}</summary>${title ? `<b class="v-side-t">${esc(title)}</b>` : ''}<ul>${items}</ul></details></nav>`;
    }
    case 'pagenav': {
      const folder = folderOf(ctx, P<string>('folder'));
      const list = pagesIn(ctx, folder);
      const cur = list.findIndex((p) => p.path === ctx.path);
      const isIndex = folder && currentSlug(ctx) === folder;
      const prev = cur > 0 ? list[cur - 1] : undefined;
      const next = cur >= 0 ? list[cur + 1] : isIndex ? list[0] : undefined;
      const card = (p: PageRef | undefined, label: string, dir: 'prev' | 'next') =>
        p ? `<a class="v-pn-${dir}" href="${esc(p.path)}" rel="${dir}"><small>${dir === 'prev' ? ICONS.arrowL : ''}${esc(label)}${dir === 'next' ? ICONS.arrowR : ''}</small><span>${esc(p.title)}</span></a>` : '<span></span>';
      if (!ctx.pages) return `<nav class="${cls} v-pn"${attrs}>${card({ slug: '', title: 'Vorige pagina', path: '#' }, P('prev'), 'prev')}${card({ slug: '', title: 'Volgende pagina', path: '#' }, P('next'), 'next')}</nav>`;
      return `<nav class="${cls} v-pn" aria-label="Vorige en volgende pagina"${attrs}>${card(prev, P('prev'), 'prev')}${card(next, P('next'), 'next')}</nav>`;
    }
    case 'search': {
      const look = P<string>('look');
      const label = P<string>('label') || 'Zoeken';
      const data = esc(JSON.stringify({ src: ctx.searchSrc ?? '/search.json', ph: P('placeholder'), hint: P('hint'), empty: P('empty'), keys: !!P('shortcut') }));
      const kbd = P('shortcut') && look !== 'icon' ? '<kbd>Ctrl K</kbd>' : '';
      return `<button type="button" class="${cls} v-search v-search-${look}" data-v-search="${data}" aria-label="${esc(label)}"${attrs}>${ICONS.search}${look === 'icon' ? '' : `<span>${esc(label)}</span>`}${kbd}</button>`;
    }
    case 'table': {
      const lines = String(P('rows') || '').split('\n').filter((l) => l.trim());
      const head = P('header') && lines.length ? cells(lines.shift()!) : null;
      const cap = P<string>('caption');
      const td = (c: string, i: number) => (i === 0 && P('firstCol') ? `<th scope="row">${richText(c)}</th>` : `<td>${richText(c)}</td>`);
      return `<div class="${cls} v-table${P('striped') ? ' v-striped' : ''}"${attrs}><table>${cap ? `<caption>${esc(cap)}</caption>` : ''}${head ? `<thead><tr>${head.map((c) => `<th scope="col">${richText(c)}</th>`).join('')}</tr></thead>` : ''}<tbody>${lines.map((l) => `<tr>${cells(l).map(td).join('')}</tr>`).join('')}</tbody></table></div>`;
    }
    case 'compare': {
      const cols = cells(String(P('columns') || ''));
      const feat = Number(P('featured')) || 0;
      const groups: { name: string; rows: { label: string; sub: string; vals: string[] }[] }[] = [];
      for (const raw of String(P('rows') || '').split('\n')) {
        const l = raw.trim();
        if (!l) continue;
        if (l.startsWith('#')) { groups.push({ name: l.replace(/^#+\s*/, ''), rows: [] }); continue; }
        if (!groups.length) groups.push({ name: '', rows: [] });
        const c = cells(l);
        const [label, sub = ''] = c[0].split('~').map((x) => x.trim());
        groups[groups.length - 1].rows.push({ label, sub, vals: cols.map((_, i) => c[i + 1] ?? '') });
      }
      const best = P<string>('best');
      const norm = (v: string) => (isYes(v) ? 'y' : isNo(v) ? 'n' : v.toLowerCase());
      const shown = (v: string) => (isYes(v) ? `<span class="v-yes">${ICONS.yes}<span class="v-sr">Ja</span></span>` : isNo(v) ? '<span class="v-no">–<span class="v-sr">Nee</span></span>' : richText(v));
      const bestOf = (vals: string[]) => {
        if (best === 'none') return -1;
        const ns = vals.map(num);
        if (ns.every((x) => x !== null) && new Set(ns).size > 1) {
          const t = best === 'low' ? Math.min(...(ns as number[])) : Math.max(...(ns as number[]));
          return ns.filter((x) => x === t).length === 1 ? ns.indexOf(t) : -1;
        }
        return -1;
      };
      const head = `<thead><tr><th scope="col"><span class="v-sr">Onderdeel</span></th>${cols.map((c, i) => `<th scope="col" data-col="${i}"${feat === i + 1 ? ' class="v-feat"' : ''}>${esc(c)}</th>`).join('')}</tr></thead>`;
      const body = groups
        .map((g, gi) => {
          const gh = g.name ? `<tr class="v-cmp-g"><th colspan="${cols.length + 1}" scope="colgroup"><button type="button" aria-expanded="true" data-g="${gi}">${esc(g.name)}<i aria-hidden="true"></i></button></th></tr>` : '';
          const rows = g.rows
            .map((r) => {
              const b = bestOf(r.vals);
              return `<tr data-g="${gi}" data-q="${esc((r.label + ' ' + r.sub + ' ' + r.vals.join(' ')).toLowerCase())}"><th scope="row">${richText(r.label)}${r.sub ? `<small>${richText(r.sub)}</small>` : ''}</th>${r.vals.map((v, i) => `<td data-col="${i}" data-v="${esc(norm(v))}"${i === b ? ' class="v-best"' : feat === i + 1 ? ' class="v-feat"' : ''}>${shown(v)}</td>`).join('')}</tr>`;
            })
            .join('');
          return `<tbody>${gh}${rows}</tbody>`;
        })
        .join('');
      const tools = P('search') || P('diff') || P('pick')
        ? `<div class="v-cmp-tools" hidden>${P('search') ? `<label class="v-cmp-q">${ICONS.search}<input type="search" placeholder="Zoeken" aria-label="Zoeken in de tabel"></label>` : ''}${P('pick') ? `<div class="v-cmp-pick" role="group" aria-label="Kolommen">${cols.map((c, i) => `<button type="button" aria-pressed="true" data-col="${i}">${esc(c)}</button>`).join('')}</div>` : ''}${P('diff') ? '<label class="v-cmp-diff"><input type="checkbox"> Alleen verschillen</label>' : ''}</div>`
        : '';
      return `<div class="${cls} v-cmp" data-v-cmp="${esc(best)}"${attrs}>${tools}<div class="v-cmp-scroll"><table>${head}${body}</table></div><p class="v-cmp-none" hidden>Niks gevonden.</p></div>`;
    }
    case 'countdown': {
      const t = zonedTime(String(P('date') || ''), P<string>('tz') || 'Europe/Amsterdam');
      const lab = String(P('labels') || 'dagen,uur,min,sec').split(',').map((x) => x.trim());
      const units = [0, 1, 2, ...(P('seconds') ? [3] : [])];
      const dateTxt = t ? new Intl.DateTimeFormat(ctx.site.seo?.lang || 'nl', { dateStyle: 'long', timeStyle: 'short', timeZone: P<string>('tz') || 'Europe/Amsterdam' }).format(new Date(t)) : 'Kies een datum';
      return `<div class="${cls} v-count"${t ? ` data-t="${t}"` : ''} data-done="${esc(P<string>('done'))}" role="timer"${attrs}><div class="v-count-u">${units.map((u) => `<span><b>–</b><small>${esc(lab[u] ?? '')}</small></span>`).join('')}</div><p class="v-count-d"${P('showDate') ? '' : ' data-js-hide'}>${esc(dateTxt)}</p></div>`;
    }
    case 'banner': {
      const text = P<string>('text');
      const url = href(P<string>('url'));
      const key = hash(text + '|' + url);
      const link = url && P<string>('linkText') ? ` <a href="${esc(url)}">${esc(P<string>('linkText'))}</a>` : '';
      const x = P('dismissible') ? `<button type="button" class="v-banner-x" aria-label="Sluiten">${ICONS.close}</button>` : '';
      const pre = P('dismissible') ? `<script>try{if(localStorage.getItem('v-banner')==='${key}')document.currentScript.previousElementSibling.hidden=true}catch(e){}</script>` : '';
      return `<div class="${cls} v-banner${P('sticky') ? ' v-sticky-top' : ''}" role="region" aria-label="Mededeling" data-v-banner="${key}"${attrs}><p>${richText(text)}${link}</p>${x}</div>${pre}`;
    }
    case 'copy': {
      const v = P<string>('value');
      return `<button type="button" class="${cls} v-copy" data-v-copy="${esc(v)}" data-done="${esc(P<string>('done'))}"${attrs}><b>${esc(P<string>('label') || v)}</b><small>${ICONS.copy}<span>${esc(P<string>('hint'))}</span></small></button>`;
    }
    case 'sectionnav': {
      const secs: { id: string; label: string }[] = [];
      const top = ctx.tree?.children ?? [];
      for (const c of top) if (c.anchor && !(c as { hidden?: boolean }).hidden) secs.push({ id: c.anchor, label: c.ariaLabel || c.name });
      if (!secs.length && ctx.tree) walk(ctx.tree, (c) => void (c.type === 'frame' && c.tag === 'section' && c.anchor && secs.push({ id: c.anchor, label: c.ariaLabel || c.name })));
      const list = secs.length ? secs : ctx.tree ? [] : [{ id: 'een', label: 'Sectie 1' }, { id: 'twee', label: 'Sectie 2' }, { id: 'drie', label: 'Sectie 3' }];
      const items = list.map((s, i) => `<a href="#${esc(s.id)}"><i aria-hidden="true"></i><span>${esc(s.label)}</span>${P('keys') && i < 9 ? `<kbd>${i + 1}</kbd>` : ''}</a>`).join('');
      return `<nav class="${cls} v-secnav" data-pos="${esc(P<string>('position'))}" data-labels="${esc(P<string>('labels'))}"${P('keys') ? ' data-keys' : ''} aria-label="Secties"${attrs}>${items || '<span class="v-muted">Geef secties een anker (rechts bij de sectie) om ze hier te zien.</span>'}</nav>`;
    }
    case 'hotspots': {
      const a = ctx.assets[P<string>('asset')];
      const mu = ctx.mediaUrl ?? ((u) => u);
      const src = a ? mu(assetUrl(a, 2560)) : undefined;
      const pts = String(P('points') || '').split('\n').map(cells).filter((c) => c.length >= 3 && num(c[0]) !== null && num(c[1]) !== null);
      const pins = pts
        .map((c, i) => `<button type="button" class="v-pin" style="left:${num(c[0])}%;top:${num(c[1])}%" data-i="${i}" aria-label="${esc(c[2])}"><span>${P('numbers') ? i + 1 : ''}</span></button>`)
        .join('');
      const list = pts.map((c, i) => `<li data-i="${i}"><b>${esc(c[2])}</b>${c[3] ? ` <span>${richText(c[3])}</span>` : ''}${href(c[4] ?? '') ? ` <a href="${esc(href(c[4]))}">Meer</a>` : ''}</li>`).join('');
      const img = src ? `<img src="${esc(src)}" alt="${esc(n.ariaLabel ?? a?.alt ?? '')}"${a?.width && a.height ? ` width="${a.width}" height="${a.height}"` : ''} loading="lazy" decoding="async" draggable="false">` : '<div class="v-placeholder">Kies een afbeelding</div>';
      const zoom = P('zoom') ? `<div class="v-hot-zoom" hidden><button type="button" data-z="1" aria-label="Inzoomen">+</button><button type="button" data-z="-1" aria-label="Uitzoomen">\u2212</button></div>` : '';
      return `<figure class="${cls} v-hot"${P('zoom') ? ' data-zoom' : ''}${attrs}><div class="v-hot-view"><div class="v-hot-stage">${img}${pins}</div></div>${zoom}<div class="v-hot-pop" hidden role="status"></div><ul class="v-hot-list">${list}</ul></figure>`;
    }
    case 'jsonlist': {
      const cols = String(P('columns') || '').split('|').map((c) => c.split(':').map((x) => x.trim())).filter((c) => c[0]);
      const data = esc(JSON.stringify({ url: href(P<string>('url')), path: P('path'), cols: cols.map((c) => c[1] ?? c[0]), limit: Number(P('limit')) || 0, numbered: !!P('numbered'), empty: P('empty'), refresh: Number(P('refresh')) || 0 }));
      const span = cols.length + (P('numbered') ? 1 : 0);
      return `<div class="${cls} v-json" data-v-json="${data}"${attrs}><table><thead><tr>${P('numbered') ? '<th scope="col">#</th>' : ''}${cols.map((c) => `<th scope="col">${esc(c[0])}</th>`).join('')}</tr></thead><tbody><tr><td colspan="${span}" class="v-muted">${P('url') ? 'Laden\u2026' : 'Vul een adres in.'}</td></tr></tbody></table></div>`;
    }
  }
}

function hash(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/** Tabs boven een frame met tabs: één knop per laag. */
export function tabBar(n: FrameNode): string {
  const kids = (n.children ?? []).filter((c) => !hiddenEverywhere(c));
  return `<div class="v-tabbar" role="tablist" data-v-tabs="${n.id}" data-style="${n.tabs?.style ?? 'line'}">${kids
    .map((c, i) => `<button type="button" role="tab" id="${c.id}-tab" aria-controls="${c.id}-panel" aria-selected="${i === 0}"${i ? ' tabindex="-1"' : ''}>${esc(c.ariaLabel || c.name)}</button>`)
    .join('')}<i class="v-tabline" aria-hidden="true"></i></div>`;
}

/** Zoekveld en filters boven een catalogus. Filters komen uit data "cat" van elke laag (komma's voor meer). */
export function catalogBar(n: FrameNode): string {
  const c = n.catalog ?? {};
  const counts = new Map<string, number>();
  const items = (n.children ?? []).filter((k) => !hiddenEverywhere(k));
  for (const k of items) for (const cat of (k.data?.cat ?? '').split(',').map((x) => x.trim()).filter(Boolean)) counts.set(cat, (counts.get(cat) ?? 0) + 1);
  const total = items.length;
  const chips = c.filters !== false && counts.size
    ? `<div class="v-cat-chips" role="group" aria-label="Filters"><button type="button" aria-pressed="true" data-cat="">${esc(c.all || 'Alles')} <small>${total}</small></button>${[...counts].map(([k, v]) => `<button type="button" aria-pressed="false" data-cat="${esc(k)}">${esc(k)} <small>${v}</small></button>`).join('')}</div>`
    : '';
  const q = c.search !== false ? `<label class="v-cat-q">${ICONS.search}<input type="search" placeholder="${esc(c.placeholder || 'Zoeken')}" aria-label="${esc(c.placeholder || 'Zoeken')}"></label>` : '';
  return `<div class="v-catbar" data-v-cat="${n.id}" data-empty="${esc(c.empty || 'Niks gevonden.')}" hidden>${q}${chips}</div>`;
}

/** YouTube-id uit een embed-adres, voor de snelle embed. */
export function youtubeId(url: string): string | null {
  return (url.match(/(?:youtu\.be\/|[?&]v=|shorts\/|embed\/)([\w-]{11})/) ?? [])[1] ?? null;
}

// ── Zoekindex ────────────────────────────────────────────────

export interface SearchEntry {
  /** Paginatitel */
  t: string;
  /** Adres */
  u: string;
  /** Kop van het stuk (leeg = begin van de pagina) */
  h: string;
  /** Tekst */
  x: string;
}

/** Zoekindex van een pagina: per kop een stuk tekst. Kop, voet en navigatie tellen niet mee. */
export function searchEntries(doc: { title: string; path: string; description?: string; tree: FrameNode }): SearchEntry[] {
  const tree = withHeadingAnchors(doc.tree);
  const out: SearchEntry[] = [];
  let cur: SearchEntry = { t: doc.title, u: doc.path, h: '', x: doc.description ?? '' };
  const push = () => {
    cur.x = cur.x.replace(/\s+/g, ' ').trim().slice(0, 1500);
    if (cur.h || cur.x) out.push(cur);
  };
  walk(tree, (n) => {
    if ((n as { hidden?: boolean }).hidden) return false;
    if (n.type === 'frame' && (n.tag === 'header' || n.tag === 'footer' || n.tag === 'nav')) return false;
    if (n.type === 'widget') return false;
    if (n.type === 'text') {
      const t = plain(n.content);
      if (!t || /^\{[^}]+\}$/.test(t)) return;
      if (n.tag === 'h1') return;
      if (n.tag === 'h2' || n.tag === 'h3') {
        push();
        cur = { t: doc.title, u: `${doc.path}#${n.anchor}`, h: t, x: '' };
      } else cur.x += ' ' + t;
    }
  });
  push();
  return out;
}

// ── Stijl en gedrag in de browser ────────────────────────────

export const BLOCKS_CSS = String.raw`
.v-sr{position:absolute!important;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.v-muted{color:var(--muted)}
.v-toc{font-size:.9em;line-height:1.4}
.v-toc.v-sticky{position:sticky;top:24px;align-self:flex-start;max-height:calc(100vh - 48px);overflow:auto}
.v-toc-t{display:block;font-size:.78em;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin-bottom:10px}
.v-toc ul,.v-side ul,.v-bc ol,.v-hot-list{list-style:none;margin:0;padding:0}
.v-toc li a{display:block;padding:5px 0 5px 12px;border-left:2px solid var(--line);color:var(--muted);text-decoration:none;transition:color .2s,border-color .2s}
.v-toc li.v-toc-l3 a{padding-left:24px;font-size:.94em}
.v-toc li a:hover,.v-toc li a[aria-current]{color:var(--heading);border-left-color:var(--accent)}
.v-bc ol{display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:.88em;color:var(--muted)}
.v-bc li{display:flex;align-items:center;gap:6px}
.v-bc a{color:inherit;text-decoration:none}.v-bc a:hover{color:var(--heading)}
.v-bc-sep{opacity:.5}.v-bc [aria-current]{color:var(--heading)}
.v-side{font-size:.94em;view-transition-name:v-side}
.v-side details>summary{display:none}
.v-side details>summary::after{display:none}
.v-side-t{display:block;margin:0 0 10px;font-size:.78em;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.v-side li a{display:block;padding:7px 12px;border-radius:8px;color:var(--text);text-decoration:none;transition:background .2s,color .2s}
.v-side li a:hover{background:var(--surface)}
.v-side li a[aria-current]{background:var(--surface);color:var(--heading);font-weight:600;box-shadow:inset 3px 0 0 var(--accent)}
@media (max-width:640px){.v-side details>summary{display:flex;align-items:center;justify-content:space-between;padding:12px 14px;border:1px solid var(--line);border-radius:10px;font-weight:600}.v-side details>summary::after{display:block;content:'';width:8px;height:8px;border-right:2px solid;border-bottom:2px solid;rotate:45deg;margin:-4px 4px 0;transition:rotate .25s}.v-side details[open]>summary::after{rotate:225deg;margin-top:4px}.v-side details[open]>ul{margin-top:8px}}
.v-pn{display:grid;grid-template-columns:1fr 1fr;gap:16px}
.v-pn a{display:flex;flex-direction:column;gap:6px;padding:18px 20px;border:1px solid var(--line);border-radius:12px;color:var(--heading);text-decoration:none;transition:border-color .2s,translate .25s}
.v-pn a:hover{border-color:var(--accent);translate:0 -2px}
.v-pn small{display:flex;align-items:center;gap:6px;color:var(--muted);font-size:.82em}
.v-pn .v-pn-next{text-align:right;align-items:flex-end}.v-pn-next small{justify-content:flex-end}
.v-pn span{font-weight:600}
@media (max-width:640px){.v-pn{grid-template-columns:1fr}}
.v-search{display:inline-flex;align-items:center;gap:10px;min-width:0;white-space:nowrap;font:inherit;color:var(--text);background:var(--surface);border:1px solid var(--line);border-radius:999px;padding:9px 14px;cursor:pointer;transition:border-color .2s}
.v-search:hover{border-color:var(--accent)}
.v-search span{overflow:hidden;text-overflow:ellipsis}
.v-search kbd{white-space:nowrap;font:600 .72em/1 inherit;color:var(--muted);border:1px solid var(--line);border-radius:5px;padding:3px 5px;margin-left:auto}
.v-search-field{width:100%;max-width:420px;border-radius:10px;color:var(--muted)}
.v-search-icon{padding:9px;border-radius:50%}
.v-dlg{border:0;padding:0;width:min(640px,calc(100vw - 24px));max-height:min(620px,calc(100vh - 80px));margin:10vh auto auto;border-radius:16px;background:var(--bg,#111);color:var(--text,#eee);box-shadow:0 30px 80px rgba(0,0,0,.45);overflow:hidden}
.v-dlg::backdrop{background:rgba(0,0,0,.5);backdrop-filter:blur(4px)}
.v-dlg form{display:flex;flex-direction:column;max-height:inherit}
.v-dlg label{display:flex;align-items:center;gap:10px;padding:16px 18px;border-bottom:1px solid var(--line)}
.v-dlg input{flex:1;font:inherit;font-size:1.05em;color:inherit;background:none;border:0;outline:0}
.v-dlg ul{list-style:none;margin:0;padding:8px;overflow:auto}
.v-dlg li a{display:block;padding:10px 12px;border-radius:10px;color:inherit;text-decoration:none}
.v-dlg li a[aria-selected=true]{background:var(--surface)}
.v-dlg li b{display:block;color:var(--heading)}
.v-dlg li small{color:var(--muted);font-size:.8em}
.v-dlg li span{display:block;margin-top:4px;font-size:.88em;color:var(--muted)}
.v-dlg mark{background:color-mix(in srgb,var(--accent) 35%,transparent);color:inherit;border-radius:3px}
.v-dlg p{margin:0;padding:18px;color:var(--muted)}
.v-table{overflow-x:auto}
.v-table table,.v-cmp table,.v-json table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
.v-table th,.v-table td,.v-json th,.v-json td{text-align:left;padding:12px 14px;border-bottom:1px solid var(--line);vertical-align:top}
.v-table thead th,.v-json thead th{color:var(--muted);font-weight:600;font-size:.85em;letter-spacing:.04em}
.v-table tbody th{color:var(--heading)}
.v-striped tbody tr:nth-child(odd){background:var(--surface)}
.v-table caption{caption-side:bottom;padding-top:10px;color:var(--muted);font-size:.85em;text-align:left}
.v-cmp-tools{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:14px}
.v-cmp-q,.v-cat-q{display:flex;align-items:center;gap:8px;flex:1 1 220px;padding:9px 12px;border:1px solid var(--line);border-radius:10px;background:var(--surface);color:var(--muted)}
.v-cmp-q input,.v-cat-q input{flex:1;font:inherit;color:var(--text);background:none;border:0;outline:0;min-width:0}
.v-cmp-pick,.v-cat-chips{display:flex;flex-wrap:wrap;gap:6px}
.v-cmp-pick button,.v-cat-chips button{font:inherit;font-size:.88em;padding:7px 12px;border-radius:999px;border:1px solid var(--line);background:none;color:var(--muted);cursor:pointer}
.v-cmp-pick button[aria-pressed=true],.v-cat-chips button[aria-pressed=true]{background:var(--heading);color:var(--bg);border-color:var(--heading)}
.v-cat-chips small{opacity:.6;margin-left:2px}
.v-cmp-diff{display:flex;align-items:center;gap:8px;font-size:.9em;color:var(--muted);cursor:pointer}
.v-cmp-scroll{overflow-x:auto}
.v-cmp th,.v-cmp td{padding:12px 14px;border-bottom:1px solid var(--line);text-align:center}
.v-cmp th[scope=row]{text-align:left;font-weight:500;color:var(--heading)}
.v-cmp th[scope=row] small{display:block;font-weight:400;color:var(--muted);font-size:.82em;margin-top:2px}
.v-cmp thead th{position:sticky;top:0;background:var(--bg);color:var(--heading);font-weight:700;z-index:1}
.v-cmp .v-feat{background:color-mix(in srgb,var(--accent) 9%,transparent)}
.v-cmp thead .v-feat{box-shadow:inset 0 3px 0 var(--accent)}
.v-cmp .v-best{font-weight:700;color:var(--heading);background:color-mix(in srgb,var(--accent) 16%,transparent)}
.v-cmp .v-yes{color:var(--accent);display:inline-flex}.v-cmp .v-no{color:var(--muted);opacity:.6}
.v-cmp-g th{text-align:left;padding:18px 0 6px;border-bottom:1px solid var(--line)}
.v-cmp-g button{all:unset;cursor:pointer;display:flex;align-items:center;gap:10px;font-weight:700;color:var(--heading);font-size:.8em;letter-spacing:.08em;text-transform:uppercase}
.v-cmp-g i{width:7px;height:7px;border-right:2px solid;border-bottom:2px solid;rotate:45deg;margin-top:-3px;transition:rotate .25s}
.v-cmp-g button[aria-expanded=false] i{rotate:-45deg;margin-top:0}
.v-cmp-none{color:var(--muted);padding:16px 0}
.v-count{display:flex;flex-direction:column;gap:10px;align-items:inherit}
.v-count-u{display:flex;gap:clamp(10px,2vw,22px)}
.v-count-u span{display:flex;flex-direction:column;align-items:center;min-width:3.2ch}
.v-count-u b{font-size:clamp(2rem,6vw,3.6rem);line-height:1;font-variant-numeric:tabular-nums;color:var(--heading)}
.v-count-u small{font-size:.8em;color:var(--muted);margin-top:6px;letter-spacing:.06em;text-transform:uppercase}
.v-count-d{margin:0;color:var(--muted);font-size:.9em}
html.v-js .v-count-d[data-js-hide]{display:none}
.v-count.v-done .v-count-u{display:none}
.v-count-msg{font-size:clamp(1.4rem,4vw,2.2rem);font-weight:700;color:var(--heading)}
.v-banner{display:flex;align-items:center;justify-content:center;gap:12px;padding:10px 48px;background:var(--accent);color:var(--accent-text);font-size:.92em;text-align:center;position:relative}
.v-banner p{margin:0}.v-banner a{color:inherit;font-weight:700}
.v-banner-x{all:unset;position:absolute;right:12px;top:50%;translate:0 -50%;display:grid;place-items:center;width:30px;height:30px;border-radius:50%;cursor:pointer;opacity:.75}
.v-banner-x:hover{opacity:1;background:rgba(0,0,0,.12)}
.v-sticky-top{position:sticky;top:0;z-index:60}
.v-banner[hidden]{display:none}
.v-copy{all:unset;box-sizing:border-box;display:inline-flex;flex-direction:column;gap:4px;padding:14px 20px;border-radius:12px;background:var(--surface);border:1px solid var(--line);cursor:pointer;transition:border-color .2s,translate .2s}
.v-copy:hover{border-color:var(--accent)}.v-copy:active{translate:0 1px}
.v-copy b{font-size:1.15em;color:var(--heading);font-variant-numeric:tabular-nums}
.v-copy small{display:flex;align-items:center;gap:6px;color:var(--muted);font-size:.82em}
.v-copy.v-ok small{color:var(--accent)}
.v-secnav{position:fixed!important;z-index:70;display:flex;gap:4px;width:auto!important;height:auto!important;max-width:calc(100vw - 24px)}
.v-secnav[data-pos=right]{right:18px;top:50%;translate:0 -50%;flex-direction:column;align-items:flex-end}
.v-secnav[data-pos=left]{left:18px;top:50%;translate:0 -50%;flex-direction:column;align-items:flex-start}
.v-secnav[data-pos=bottom]{left:50%;bottom:18px;translate:-50% 0;padding:6px;border-radius:999px;background:color-mix(in srgb,var(--bg) 80%,transparent);backdrop-filter:blur(12px);border:1px solid var(--line)}
.v-secnav a{display:flex;align-items:center;gap:10px;padding:6px;color:var(--text);text-decoration:none;font-size:.85em}
.v-secnav[data-pos=right] a{flex-direction:row-reverse}
.v-secnav i{width:10px;height:10px;border-radius:50%;border:2px solid var(--muted);transition:background .2s,border-color .2s,scale .2s;flex:none}
.v-secnav a[aria-current] i{background:var(--accent);border-color:var(--accent);scale:1.25}
.v-secnav span{padding:4px 8px;border-radius:6px;background:var(--surface);white-space:nowrap;opacity:0;translate:6px 0;transition:opacity .2s,translate .2s;pointer-events:none}
.v-secnav[data-labels=always] span,.v-secnav a:hover span,.v-secnav a:focus-visible span{opacity:1;translate:0 0}
.v-secnav[data-labels=none] span{display:none}
.v-secnav[data-pos=bottom] span{display:none}
.v-secnav kbd{display:none;font:600 .7em/1 inherit;color:var(--muted)}
.v-secnav a:hover kbd{display:inline}
@media (max-width:640px){.v-secnav[data-pos=left],.v-secnav[data-pos=right]{display:none}}
.v-hot{position:relative;margin:0}
.v-hot-view{position:relative;overflow:hidden;border-radius:inherit;touch-action:pan-y}
.v-hot[data-zoomed] .v-hot-view{touch-action:none;cursor:grab}
.v-hot-stage{position:relative;transform-origin:0 0;transition:transform .35s cubic-bezier(.2,.8,.2,1)}
.v-hot-stage.v-drag{transition:none}
.v-hot-stage img{display:block;width:100%;height:auto;user-select:none}
.v-pin{position:absolute;width:26px;height:26px;margin:-13px 0 0 -13px;padding:0;border-radius:50%;border:3px solid #fff;background:var(--accent);color:var(--accent-text);font:700 11px/1 system-ui,sans-serif;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,.35);transform:scale(var(--pin,1));transition:box-shadow .2s}
.v-pin::after{content:'';position:absolute;inset:-9px;border-radius:50%;border:2px solid var(--accent);opacity:0;animation:v-pin 2.4s ease-out infinite}
.v-pin[aria-expanded=true]{box-shadow:0 0 0 6px color-mix(in srgb,var(--accent) 35%,transparent)}
@keyframes v-pin{0%{opacity:.8;scale:.6}100%{opacity:0;scale:1.4}}
.v-hot-pop{position:absolute;z-index:3;max-width:280px;padding:14px 16px;border-radius:12px;background:var(--bg);color:var(--text);box-shadow:0 14px 40px rgba(0,0,0,.35);font-size:.92em}
.v-hot-pop b{display:block;color:var(--heading);margin-bottom:4px}
.v-hot-pop a{display:inline-block;margin-top:8px;color:var(--accent);font-weight:600}
.v-hot-zoom{position:absolute;right:12px;bottom:12px;z-index:2;display:flex;flex-direction:column;gap:6px}
.v-hot-zoom button{width:36px;height:36px;border-radius:10px;border:0;background:var(--bg);color:var(--heading);font:600 20px/1 system-ui;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.3)}
html.v-js .v-hot-list{position:absolute!important;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.v-hot-list li{padding:6px 0}
.v-tabbar{position:relative;display:flex;gap:4px;flex-wrap:wrap}
.v-tabbar button{font:inherit;padding:10px 16px;border:0;background:none;color:var(--muted);cursor:pointer;transition:color .2s}
.v-tabbar button[aria-selected=true]{color:var(--heading)}
.v-tabbar[data-style=line]{border-bottom:1px solid var(--line)}
.v-tabline{position:absolute;left:0;bottom:-1px;height:2px;width:10px;background:var(--accent);transform-origin:0 0;transition:translate .35s cubic-bezier(.3,.9,.25,1),scale .35s cubic-bezier(.3,.9,.25,1);opacity:0}
html.v-js .v-tabline{opacity:1}
.v-tabbar[data-style=pills] button{border-radius:999px;border:1px solid var(--line)}
.v-tabbar[data-style=pills] button[aria-selected=true]{background:var(--heading);color:var(--bg);border-color:var(--heading)}
.v-tabbar[data-style=pills] .v-tabline{display:none}
html.v-js [data-v-tabpanels]>[hidden]{display:none!important}
[data-v-tabpanels]>.v-in{animation:v-tabin .4s cubic-bezier(.2,.8,.2,1)}
@keyframes v-tabin{from{opacity:0;translate:0 10px}}
.v-catbar{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.v-catbar[hidden]{display:none}
.v-cat-none{color:var(--muted);padding:24px 0}
[data-v-catitems]>[data-out]{display:none!important}
.v-nav-sticky{position:sticky!important;top:0;z-index:50;transition:background-color .3s,box-shadow .3s,backdrop-filter .3s;view-transition-name:v-nav}
.v-nav-sticky.v-scrolled{background-color:color-mix(in srgb,var(--bg) 84%,transparent);backdrop-filter:blur(14px);box-shadow:0 1px 0 var(--line)}
.v-nav-ind{position:absolute;top:0;left:0;height:2px;width:10px;background:var(--accent);transform-origin:0 0;opacity:0;pointer-events:none;transition:translate .35s cubic-bezier(.3,.9,.25,1),scale .35s cubic-bezier(.3,.9,.25,1),opacity .2s}
.v-nav-ind.v-on{opacity:1}
[data-v-nav] a[aria-current=page]{color:var(--heading)}
.v-nav-burger{all:unset;display:none;cursor:pointer;width:40px;height:40px;place-items:center;border-radius:10px;margin-left:auto}
.v-nav-burger i,.v-nav-burger i::before,.v-nav-burger i::after{display:block;width:20px;height:2px;background:currentColor;border-radius:2px;position:relative;transition:rotate .3s,translate .3s,background .2s}
.v-nav-burger i::before,.v-nav-burger i::after{content:'';position:absolute;left:0}
.v-nav-burger i::before{top:-6px}.v-nav-burger i::after{top:6px}
.v-nav-open .v-nav-burger i{background:transparent}
.v-nav-open .v-nav-burger i::before{translate:0 6px;rotate:45deg}.v-nav-open .v-nav-burger i::after{translate:0 -6px;rotate:-45deg}
.v-nav-sheet{position:fixed;inset:0;z-index:49;display:flex;flex-direction:column;justify-content:center;gap:8px;padding:80px 28px 40px;background:var(--bg);opacity:0;visibility:hidden;transition:opacity .3s,visibility .3s}
.v-nav-sheet a{color:var(--heading);text-decoration:none;font-size:clamp(1.6rem,7vw,2.4rem);font-weight:700;padding:6px 0;translate:0 14px;opacity:0;transition:translate .45s cubic-bezier(.2,.8,.2,1),opacity .45s}
.v-nav-open .v-nav-sheet{opacity:1;visibility:visible}
.v-nav-open .v-nav-sheet a{translate:0 0;opacity:1}
@media (max-width:640px){.v-nav-m .v-nav-burger{display:grid;position:relative;z-index:51}.v-nav-m [data-v-navlink]{display:none!important}}
.v-tip{position:fixed;z-index:2147483000;left:0;top:0;max-width:280px;padding:8px 11px;border-radius:8px;background:var(--heading,#111);color:var(--bg,#fff);font-size:13px;line-height:1.4;pointer-events:none;opacity:0;transition:opacity .15s;box-shadow:0 8px 24px rgba(0,0,0,.25)}
.v-tip.v-on{opacity:1}
.v-scrub{width:100%;margin-top:10px;accent-color:var(--accent)}
.v-lite{position:relative;display:block;width:100%;height:100%;background:#000 center/cover no-repeat;cursor:pointer;border:0;padding:0}
.v-lite svg{position:absolute;left:50%;top:50%;translate:-50% -50%;transition:scale .2s;filter:drop-shadow(0 4px 12px rgba(0,0,0,.4))}
.v-lite:hover svg{scale:1.1}
.v-json td,.v-json th{text-align:left}
.v-json tbody tr:first-child td:first-child{font-weight:700;color:var(--heading)}
`;

export const BLOCKS_JS = String.raw`(function(){
var D=document,R=D.documentElement;R.classList.add('v-js');
var $=function(s,r){return (r||D).querySelector(s)},$$=function(s,r){return [].slice.call((r||D).querySelectorAll(s))};
var still=matchMedia('(prefers-reduced-motion: reduce)').matches;
var plat=function(s){return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[\u2018\u2019]/g,"'").toLowerCase()};
var base=location.pathname.indexOf('/preview/')===0?'/preview':'';
var here=function(p){return (p||'').replace(/^\/preview/,'').replace(/index\.html$/,'').replace(/\/?$/,'/')};
var data=function(el,k){try{return JSON.parse(el.getAttribute(k)||'{}')}catch(e){return {}}};

/* Inhoudsopgave: meelopen met scrollen */
$$('.v-toc').forEach(function(toc){
  var links=$$('a',toc).map(function(a){return [a,D.getElementById(decodeURIComponent(a.hash.slice(1)))]}).filter(function(x){return x[1]});
  if(!links.length)return;var t=0;
  var spy=function(){t=0;var c=links[0];links.forEach(function(l){if(l[1].getBoundingClientRect().top<innerHeight*.3)c=l});if(innerHeight+scrollY>D.body.scrollHeight-40)c=links[links.length-1];links.forEach(function(l){if(l===c)l[0].setAttribute('aria-current','true');else l[0].removeAttribute('aria-current')})};
  addEventListener('scroll',function(){if(!t)t=requestAnimationFrame(spy)},{passive:true});spy();
});

/* Paginamenu: op een telefoon ingeklapt */
if(matchMedia('(max-width:640px)').matches)$$('.v-side details').forEach(function(d){d.open=false});

/* Zoeken */
var dlg,inp,out,idx=null,loading=null,cfg={};
function load(){if(loading)return loading;loading=fetch(base+(cfg.src||'/search.json'),{credentials:'same-origin'}).then(function(r){return r.ok?r.json():[]}).then(function(j){idx=(j||[]).map(function(x){return {e:x,t:plat(x.t),h:plat(x.h),x:plat(x.x)}})}).catch(function(){idx=[]});return loading}
function say(t){var p=D.createElement('p');p.textContent=t;out.appendChild(p)}
function show(){
  var q=plat(inp.value.trim()),w=q.split(/\s+/).filter(Boolean);out.textContent='';
  if(!w.length)return say(cfg.hint||'');if(!idx)return say('\u2026');
  var r=[];[true,false].forEach(function(all){if(r.length)return;var ww=all?w:w.filter(function(v){return v.length>2});if(!ww.length)return;
    idx.forEach(function(it){var s=0,ok=0;ww.forEach(function(v){var a=it.t.indexOf(v)>=0,b=it.h.indexOf(v)>=0,c=it.x.indexOf(v)>=0;if(a||b||c)ok++;s+=(a?6:0)+(b?8:0)+(c?1:0)});if(all?ok===ww.length:ok>0)r.push([s+(it.h===q?20:0)+(it.t===q&&!it.h?20:0),it])})});
  r.sort(function(a,b){return b[0]-a[0]});if(!r.length)return say(cfg.empty||'');
  r.slice(0,12).forEach(function(y,i){var it=y[1],e=it.e,li=D.createElement('li'),a=D.createElement('a'),b=D.createElement('b'),sm=D.createElement('small');a.href=base+e.u;b.textContent=e.h||e.t;sm.textContent=e.h?e.t:'';a.append(b,sm);
    var at=-1,v='';[q].concat(w).some(function(c){at=it.x.indexOf(c);v=c;return at>=0});
    if(at>=0){var from=Math.max(0,at-50),sp=D.createElement('span'),m=D.createElement('mark');sp.append((from?'\u2026':'')+e.x.slice(from,at));m.textContent=e.x.slice(at,at+v.length);sp.append(m,e.x.slice(at+v.length,at+v.length+90)+'\u2026');a.appendChild(sp)}
    a.setAttribute('aria-selected',String(i===0));a.addEventListener('click',function(){dlg.close()});li.appendChild(a);out.appendChild(li)});
}
function openSearch(c){
  cfg=c||cfg;
  if(!dlg){dlg=D.createElement('dialog');dlg.className='v-dlg';dlg.setAttribute('aria-label',cfg.ph||'Zoeken');
    dlg.innerHTML='<form method="dialog"><label><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg><input type="search" autocomplete="off" spellcheck="false"></label><ul></ul></form>';
    D.body.appendChild(dlg);inp=$('input',dlg);out=$('ul',dlg);inp.placeholder=cfg.ph||'';inp.setAttribute('aria-label',cfg.ph||'Zoeken');inp.addEventListener('input',show);
    dlg.addEventListener('click',function(e){if(e.target===dlg)dlg.close()});
    dlg.addEventListener('keydown',function(e){var l=$$('a',out),i=l.findIndex(function(a){return a.getAttribute('aria-selected')==='true'});
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(!l.length)return;if(i>=0)l[i].setAttribute('aria-selected','false');i=(i+(e.key==='ArrowDown'?1:-1)+l.length)%l.length;l[i].setAttribute('aria-selected','true');l[i].scrollIntoView({block:'nearest'})}
      if(e.key==='Enter'){e.preventDefault();var g=l[Math.max(i,0)];if(g)g.click()}
      if(e.key==='Escape'){e.preventDefault();dlg.close()}});}
  if(!dlg.open)dlg.showModal();inp.focus();inp.select();show();load().then(show);
}
var sb=$$('[data-v-search]');
sb.forEach(function(b){b.addEventListener('click',function(){openSearch(data(b,'data-v-search'))})});
if(sb.some(function(b){return data(b,'data-v-search').keys})){var c0=data(sb[0],'data-v-search');
  D.addEventListener('keydown',function(e){var typing=/input|textarea|select/i.test((D.activeElement||{}).tagName||'')||(D.activeElement||{}).isContentEditable;
    if((e.key==='k'||e.key==='K')&&(e.ctrlKey||e.metaKey)){e.preventDefault();openSearch(c0)}else if(e.key==='/'&&!typing&&!e.ctrlKey&&!e.metaKey){e.preventDefault();openSearch(c0)}})}

/* Vergelijkingstabel */
$$('.v-cmp').forEach(function(box){
  var tools=$('.v-cmp-tools',box);if(tools)tools.hidden=false;
  var best=box.getAttribute('data-v-cmp'),q=$('.v-cmp-q input',box),diff=$('.v-cmp-diff input',box),none=$('.v-cmp-none',box),off={},shut={};
  var rows=$$('tbody tr[data-q]',box);
  function num(t){var m=String(t).replace(/\s/g,'').match(/-?\d+(?:[.,]\d+)?/);return m?parseFloat(m[0].replace(',','.')):null}
  function draw(){
    var w=plat(q?q.value.trim():'').split(/\s+/).filter(Boolean),n=0;
    $$('[data-col]',box).forEach(function(c){var o=!!off[c.getAttribute('data-col')];if(c.tagName==='BUTTON')c.setAttribute('aria-pressed',String(!o));else c.hidden=o});
    rows.forEach(function(r){var tds=$$('td',r).filter(function(td){return !off[td.getAttribute('data-col')]}),vals=tds.map(function(td){return td.getAttribute('data-v')});
      var hit=w.every(function(x){return r.getAttribute('data-q').indexOf(x)>=0}),same=vals.every(function(v){return v===vals[0]});
      var show=hit&&!(diff&&diff.checked&&same)&&!(shut[r.getAttribute('data-g')]&&!w.length);r.hidden=!show;if(hit&&!(diff&&diff.checked&&same))n++;
      $$('td',r).forEach(function(td){td.classList.remove('v-best')});
      if(best!=='none'){var ns=tds.map(function(td){return td.getAttribute('data-v')==='y'?1:td.getAttribute('data-v')==='n'?0:num(td.textContent)});
        if(ns.every(function(x){return x!==null})&&new Set(ns).size>1){var t=best==='low'?Math.min.apply(null,ns):Math.max.apply(null,ns);if(ns.filter(function(x){return x===t}).length===1)tds[ns.indexOf(t)].classList.add('v-best')}}});
    $$('.v-cmp-g',box).forEach(function(g){var b=$('button',g),gi=b.getAttribute('data-g');b.setAttribute('aria-expanded',String(!shut[gi]||!!w.length));g.hidden=!rows.some(function(r){return r.getAttribute('data-g')===gi&&(r.hidden===false||shut[gi])})&&!!(w.length||(diff&&diff.checked))});
    if(none)none.hidden=n>0;
  }
  if(q)q.addEventListener('input',draw);if(diff)diff.addEventListener('change',draw);
  $$('.v-cmp-pick button',box).forEach(function(b){b.addEventListener('click',function(){var k=b.getAttribute('data-col');if(!off[k]&&$$('.v-cmp-pick button[aria-pressed=true]',box).length<=1)return;off[k]=!off[k];draw()})});
  $$('.v-cmp-g button',box).forEach(function(b){b.addEventListener('click',function(){var g=b.getAttribute('data-g');shut[g]=!shut[g];draw()})});
  draw();
});

/* Aftellen */
$$('.v-count[data-t]').forEach(function(el){
  var t=+el.getAttribute('data-t'),b=$$('.v-count-u b',el);
  (function tick(){var s=Math.max(0,Math.floor((t-Date.now())/1000));
    if(!s){el.classList.add('v-done');if(!$('.v-count-msg',el)){var m=D.createElement('p');m.className='v-count-msg';m.textContent=el.getAttribute('data-done')||'';el.insertBefore(m,el.firstChild)}return}
    var v=[Math.floor(s/86400),Math.floor(s/3600)%24,Math.floor(s/60)%60,s%60];b.forEach(function(x,i){var n=i?String(v[i]).padStart(2,'0'):String(v[i]);if(x.textContent!==n)x.textContent=n});setTimeout(tick,1000-Date.now()%1000)})();
});

/* Mededelingsbalk */
$$('[data-v-banner]').forEach(function(el){var x=$('.v-banner-x',el);if(x)x.addEventListener('click',function(){el.hidden=true;try{localStorage.setItem('v-banner',el.getAttribute('data-v-banner'))}catch(e){}})});

/* Kopieerknop */
$$('[data-v-copy]').forEach(function(b){var s=$('small span',b),orig=s?s.textContent:'';b.addEventListener('click',function(){var v=b.getAttribute('data-v-copy');
  var ok=function(){b.classList.add('v-ok');if(s)s.textContent=b.getAttribute('data-done')||'';setTimeout(function(){b.classList.remove('v-ok');if(s)s.textContent=orig},1800)};
  if(navigator.clipboard)navigator.clipboard.writeText(v).then(ok,function(){});else{var ta=D.createElement('textarea');ta.value=v;D.body.appendChild(ta);ta.select();try{D.execCommand('copy');ok()}catch(e){}ta.remove()}})});

/* Sectiebalk */
$$('.v-secnav').forEach(function(nav){
  var links=$$('a',nav).map(function(a){return [a,D.getElementById(decodeURIComponent(a.hash.slice(1)))]}).filter(function(x){return x[1]});if(!links.length)return;var t=0;
  var go=function(i){var l=links[i];if(!l)return;l[1].scrollIntoView({behavior:still?'auto':'smooth',block:'start'})};
  var spy=function(){t=0;var c=links[0];links.forEach(function(l){if(l[1].getBoundingClientRect().top<innerHeight*.42)c=l});if(innerHeight+scrollY>D.body.scrollHeight-40)c=links[links.length-1];links.forEach(function(l){if(l===c)l[0].setAttribute('aria-current','true');else l[0].removeAttribute('aria-current')})};
  addEventListener('scroll',function(){if(!t)t=requestAnimationFrame(spy)},{passive:true});spy();
  if(nav.hasAttribute('data-keys'))D.addEventListener('keydown',function(e){if(e.ctrlKey||e.metaKey||e.altKey||!/^[1-9]$/.test(e.key)||/input|textarea|select/i.test((D.activeElement||{}).tagName||'')||$('dialog[open]'))return;go(+e.key-1)});
});

/* Afbeelding met punten */
$$('.v-hot').forEach(function(fig){
  var view=$('.v-hot-view',fig),stage=$('.v-hot-stage',fig),pop=$('.v-hot-pop',fig),items=$$('.v-hot-list li',fig),z=1,x=0,y=0,cur=null;
  function apply(){stage.style.transform='translate('+x+'px,'+y+'px) scale('+z+')';stage.style.setProperty('--pin',String(1/z));if(z>1)fig.setAttribute('data-zoomed','');else fig.removeAttribute('data-zoomed');place()}
  function clamp(){var w=view.clientWidth,h=view.clientHeight;x=Math.min(0,Math.max(w-w*z,x));y=Math.min(0,Math.max(h-h*z,y))}
  function zoomAt(f,cx,cy){var nz=Math.max(1,Math.min(5,z*f));x=cx-(cx-x)*nz/z;y=cy-(cy-y)*nz/z;z=nz;clamp();apply()}
  function place(){if(!cur||pop.hidden)return;var r=cur.getBoundingClientRect(),f=fig.getBoundingClientRect(),px=r.left-f.left+r.width/2,py=r.top-f.top;var w=pop.offsetWidth,h=pop.offsetHeight;pop.style.left=Math.max(8,Math.min(f.width-w-8,px-w/2))+'px';pop.style.top=(py-h-12<8?py+r.height+12:py-h-12)+'px'}
  $$('.v-pin',fig).forEach(function(p){p.setAttribute('aria-expanded','false');p.addEventListener('click',function(e){e.stopPropagation();var it=items[+p.getAttribute('data-i')];if(cur===p&&!pop.hidden){pop.hidden=true;p.setAttribute('aria-expanded','false');cur=null;return}
    if(cur)cur.setAttribute('aria-expanded','false');cur=p;p.setAttribute('aria-expanded','true');pop.innerHTML=it?it.innerHTML:'';pop.hidden=false;place()})});
  D.addEventListener('click',function(e){if(cur&&!pop.contains(e.target)){pop.hidden=true;cur.setAttribute('aria-expanded','false');cur=null}});
  if(!fig.hasAttribute('data-zoom'))return;var zb=$('.v-hot-zoom',fig);if(zb)zb.hidden=false;
  $$('.v-hot-zoom button',fig).forEach(function(b){b.addEventListener('click',function(e){e.stopPropagation();zoomAt(b.getAttribute('data-z')==='1'?1.6:1/1.6,view.clientWidth/2,view.clientHeight/2)})});
  view.addEventListener('dblclick',function(e){var r=view.getBoundingClientRect();zoomAt(1.8,e.clientX-r.left,e.clientY-r.top)});
  view.addEventListener('wheel',function(e){if(!e.ctrlKey&&!e.metaKey)return;e.preventDefault();var r=view.getBoundingClientRect();zoomAt(e.deltaY<0?1.15:1/1.15,e.clientX-r.left,e.clientY-r.top)},{passive:false});
  var pts={},start=null;
  view.addEventListener('pointerdown',function(e){if(e.target.closest('.v-pin'))return;pts[e.pointerId]=[e.clientX,e.clientY];var k=Object.keys(pts);if(k.length===2){var a=pts[k[0]],b=pts[k[1]];start={d:Math.hypot(a[0]-b[0],a[1]-b[1]),z:z}}else if(z>1){start={x:e.clientX-x,y:e.clientY-y};stage.classList.add('v-drag');view.setPointerCapture(e.pointerId)}});
  view.addEventListener('pointermove',function(e){if(!pts[e.pointerId])return;pts[e.pointerId]=[e.clientX,e.clientY];var k=Object.keys(pts);
    if(k.length===2&&start&&start.d){var a=pts[k[0]],b=pts[k[1]],r=view.getBoundingClientRect();zoomAt(start.z*Math.hypot(a[0]-b[0],a[1]-b[1])/start.d/z,(a[0]+b[0])/2-r.left,(a[1]+b[1])/2-r.top)}
    else if(start&&start.x!=null){x=e.clientX-start.x;y=e.clientY-start.y;clamp();apply()}});
  var up=function(e){delete pts[e.pointerId];if(!Object.keys(pts).length){start=null;stage.classList.remove('v-drag')}};
  view.addEventListener('pointerup',up);view.addEventListener('pointercancel',up);addEventListener('resize',function(){clamp();apply()});
});

/* Lijst uit JSON */
$$('[data-v-json]').forEach(function(el){var c=data(el,'data-v-json'),tb=$('tbody',el);if(!c.url)return;
  function get(){fetch(c.url).then(function(r){return r.json()}).then(function(j){var a=j;String(c.path||'').split('.').filter(Boolean).forEach(function(k){a=a&&a[k]});if(!Array.isArray(a))a=[];if(c.limit)a=a.slice(0,c.limit);tb.textContent='';
    if(!a.length){var tr=D.createElement('tr'),td=D.createElement('td');td.colSpan=c.cols.length+(c.numbered?1:0);td.className='v-muted';td.textContent=c.empty||'';tr.appendChild(td);tb.appendChild(tr);return}
    a.forEach(function(row,i){var tr=D.createElement('tr');if(c.numbered){var n=D.createElement('td');n.textContent=String(i+1);tr.appendChild(n)}c.cols.forEach(function(k){var td=D.createElement('td'),v=row;String(k).split('.').forEach(function(p){v=v!=null?v[p]:v});td.textContent=v==null?'':typeof v==='number'?v.toLocaleString():String(v);tr.appendChild(td)});tb.appendChild(tr)})}).catch(function(){})}
  get();if(c.refresh>4)setInterval(get,c.refresh*1000)});

/* Tabs */
$$('[data-v-tabs]').forEach(function(bar){var box=D.querySelector('.'+bar.getAttribute('data-v-tabs'));if(!box)return;box.setAttribute('data-v-tabpanels','');
  var tabs=$$('[role=tab]',bar),line=$('.v-tabline',bar),panels=[].slice.call(box.children);
  panels.forEach(function(p,i){var t=tabs[i];if(!t)return;p.setAttribute('role','tabpanel');p.id=p.id||t.getAttribute('aria-controls');t.setAttribute('aria-controls',p.id);p.setAttribute('aria-labelledby',t.id);p.hidden=i>0});
  function mark(t){if(!line)return;line.style.translate=t.offsetLeft+'px 0';line.style.scale=(t.offsetWidth/10)+' 1'}
  function pick(i,focus){tabs.forEach(function(t,j){t.setAttribute('aria-selected',String(i===j));t.tabIndex=i===j?0:-1});panels.forEach(function(p,j){var was=p.hidden;p.hidden=j!==i;if(j===i&&was&&!still){p.classList.remove('v-in');void p.offsetWidth;p.classList.add('v-in')}});mark(tabs[i]);if(focus)tabs[i].focus()}
  tabs.forEach(function(t,i){t.addEventListener('click',function(){pick(i)});t.addEventListener('keydown',function(e){var n=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;if(n){e.preventDefault();pick((i+n+tabs.length)%tabs.length,true)}})});
  var h=location.hash.slice(1),s=panels.findIndex(function(p){return p.id===h});pick(Math.max(0,s));addEventListener('resize',function(){var a=tabs.find(function(t){return t.getAttribute('aria-selected')==='true'});if(a)mark(a)});if(D.fonts)D.fonts.ready.then(function(){var a=tabs.find(function(t){return t.getAttribute('aria-selected')==='true'});if(a)mark(a)})});

/* Catalogus */
$$('[data-v-cat]').forEach(function(bar){var box=D.querySelector('.'+bar.getAttribute('data-v-cat'));if(!box)return;bar.hidden=false;box.setAttribute('data-v-catitems','');
  var items=[].slice.call(box.children).map(function(el){return {el:el,q:plat(el.textContent),c:(el.getAttribute('data-cat')||'').split(',').map(function(x){return x.trim()})}}),q=$('input',bar),cat='',none=D.createElement('p');
  none.className='v-cat-none';none.textContent=bar.getAttribute('data-empty')||'';none.hidden=true;box.after(none);
  function draw(){var w=plat(q?q.value.trim():'').split(/\s+/).filter(Boolean),n=0;items.forEach(function(it){var ok=(!cat||it.c.indexOf(cat)>=0)&&w.every(function(x){return it.q.indexOf(x)>=0});if(ok){it.el.removeAttribute('data-out');n++}else it.el.setAttribute('data-out','')});none.hidden=n>0}
  if(q)q.addEventListener('input',draw);$$('button[data-cat]',bar).forEach(function(b){b.addEventListener('click',function(){cat=b.getAttribute('data-cat');$$('button[data-cat]',bar).forEach(function(x){x.setAttribute('aria-pressed',String(x===b))});draw()})});
});

/* Slimme navigatie */
$$('[data-v-nav]').forEach(function(nav){var c=data(nav,'data-v-nav'),links=$$('a.v-text[href]',nav);
  /* Een losse eerste link (meestal het logo) hoort niet bij het menu. */
  if(links.length>1&&links[0].parentElement!==links[1].parentElement)links.shift();
  links.forEach(function(a){a.setAttribute('data-v-navlink','');try{var u=new URL(a.href,location.href);if(u.origin===location.origin&&!u.hash&&here(u.pathname)===here(location.pathname))a.setAttribute('aria-current','page')}catch(e){}});
  if(c.sticky){nav.classList.add('v-nav-sticky');var on=function(){nav.classList.toggle('v-scrolled',scrollY>24)};addEventListener('scroll',on,{passive:true});on()}
  if(c.indicator&&links.length){if(getComputedStyle(nav).position==='static')nav.style.position='relative';var ind=D.createElement('i');ind.className='v-nav-ind';ind.setAttribute('aria-hidden','true');nav.appendChild(ind);
    var cur=links.filter(function(a){return a.getAttribute('aria-current')})[0];
    var put=function(a){if(!a||!a.offsetWidth)return ind.classList.remove('v-on');var r=a.getBoundingClientRect(),n=nav.getBoundingClientRect();ind.style.top=(r.bottom-n.top+4)+'px';ind.style.translate=(r.left-n.left)+'px 0';ind.style.scale=(r.width/10)+' 1';ind.classList.add('v-on')};
    links.forEach(function(a){a.addEventListener('pointerenter',function(){put(a)});a.addEventListener('focus',function(){put(a)})});nav.addEventListener('pointerleave',function(){put(cur)});setTimeout(function(){put(cur)},60);addEventListener('resize',function(){put(cur)});if(D.fonts)D.fonts.ready.then(function(){put(cur)})}
  if(c.mobileMenu&&links.length){nav.classList.add('v-nav-m');var b=D.createElement('button');b.type='button';b.className='v-nav-burger';b.setAttribute('aria-label',c.menuLabel||'Menu');b.setAttribute('aria-expanded','false');b.innerHTML='<i></i>';nav.appendChild(b);
    var sheet=D.createElement('nav');sheet.className='v-nav-sheet';sheet.setAttribute('aria-label',c.menuLabel||'Menu');links.forEach(function(a,i){var k=a.cloneNode(true);k.removeAttribute('data-v-navlink');k.removeAttribute('class');k.style.transitionDelay=(i*40+60)+'ms';k.addEventListener('click',function(){set(false)});sheet.appendChild(k)});nav.appendChild(sheet);
    var set=function(o){nav.classList.toggle('v-nav-open',o);b.setAttribute('aria-expanded',String(o));D.body.style.overflow=o?'hidden':''};
    b.addEventListener('click',function(){set(!nav.classList.contains('v-nav-open'))});D.addEventListener('keydown',function(e){if(e.key==='Escape')set(false)})}
});

/* Uitleg bij je muis */
var tips=$$('[data-v-tip]');if(tips.length){var tip=D.createElement('div');tip.className='v-tip';tip.setAttribute('role','tooltip');D.body.appendChild(tip);
  var at=function(x,y){var w=tip.offsetWidth,h=tip.offsetHeight,l=Math.min(innerWidth-w-8,x+14),t=y+18+h>innerHeight?y-h-12:y+18;tip.style.transform='translate('+Math.max(8,l)+'px,'+Math.max(8,t)+'px)'};
  tips.forEach(function(el){el.addEventListener('pointerenter',function(e){if(e.pointerType!=='mouse')return;tip.textContent=el.getAttribute('data-v-tip');tip.classList.add('v-on');at(e.clientX,e.clientY)});el.addEventListener('pointermove',function(e){if(e.pointerType==='mouse')at(e.clientX,e.clientY)});el.addEventListener('pointerleave',function(){tip.classList.remove('v-on')});
    el.addEventListener('focus',function(){var r=el.getBoundingClientRect();tip.textContent=el.getAttribute('data-v-tip');tip.classList.add('v-on');at(r.left,r.bottom-10)});el.addEventListener('blur',function(){tip.classList.remove('v-on')})})}

/* Video doorspoelen */
$$('[data-v-scrub]').forEach(function(box){var v=$('video',box),mode=box.getAttribute('data-v-scrub');if(!v)return;v.pause();v.removeAttribute('autoplay');
  if(mode==='drag'){var r=$('.v-scrub',box);if(r)r.addEventListener('input',function(){if(v.duration)v.currentTime=r.value/1000*v.duration});v.addEventListener('timeupdate',function(){if(r&&v.duration&&D.activeElement!==r)r.value=String(v.currentTime/v.duration*1000)});return}
  var want=0,busy=false,raf=0;function seek(){raf=0;if(!v.duration)return;var b=box.getBoundingClientRect(),p=Math.min(1,Math.max(0,(innerHeight-b.top)/(innerHeight+b.height)));want=p*v.duration;if(!busy&&Math.abs(v.currentTime-want)>.02){busy=true;v.currentTime=want}}
  v.addEventListener('seeked',function(){busy=false;if(Math.abs(v.currentTime-want)>.04)seek()});addEventListener('scroll',function(){if(!raf)raf=requestAnimationFrame(seek)},{passive:true});v.addEventListener('loadedmetadata',seek);seek()});

/* Snelle YouTube: de speler pas bij klikken */
$$('.v-lite').forEach(function(a){a.addEventListener('click',function(e){e.preventDefault();var f=D.createElement('iframe');f.src=a.getAttribute('data-src');f.title=a.getAttribute('aria-label')||'Video';f.allow='autoplay; fullscreen; picture-in-picture';f.setAttribute('allowfullscreen','');f.style.cssText='width:100%;height:100%;border:0';a.replaceWith(f)})});

/* Terug naar de vorige pagina */
$$('[data-v-back]').forEach(function(a){a.addEventListener('click',function(e){var same=false;try{same=!!D.referrer&&new URL(D.referrer).origin===location.origin}catch(x){}if(same&&history.length>1){e.preventDefault();history.back()}})});

/* Uitklappers: vloeiend open en dicht */
/* Uitklappers met eigen data-attributen horen bij eigen code (zoals op Mythox): daar blijven we af. */
if(!still&&Element.prototype.animate)$$('details').forEach(function(d){if(d.closest('.v-side')||[].some.call(d.attributes,function(a){return a.name.indexOf('data-')===0}))return;var s=$('summary',d),busy;if(!s)return;
  s.addEventListener('click',function(e){e.preventDefault();if(busy)busy.cancel();var closing=d.open&&!d.classList.contains('v-closing'),from=d.offsetHeight;
    if(!closing){d.open=true;d.classList.remove('v-closing')}else d.classList.add('v-closing');d.style.overflow='hidden';
    var to=closing?s.offsetHeight:(d.style.height='auto',d.offsetHeight);busy=d.animate({height:[from+'px',to+'px']},{duration:Math.min(560,220+Math.abs(to-from)*.3),easing:'cubic-bezier(.3,.9,.25,1)'});
    busy.onfinish=function(){busy=null;d.style.overflow='';d.style.height='';if(closing){d.open=false;d.classList.remove('v-closing')}}})});
})();`;
