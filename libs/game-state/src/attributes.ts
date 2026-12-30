import React from 'react';

export type AttributeValue = string;

const BOOLEAN_ATTRIBUTES = new Set([
  'autofocus',
  'autoplay',
  'checked',
  'controls',
  'default',
  'disabled',
  'formnovalidate',
  'inert',
  'ismap',
  'itemscope',
  'loop',
  'multiple',
  'muted',
  'novalidate',
  'open',
  'readonly',
  'required',
  'reversed',
  'selected',
]);

type BooleanAttributes = {
  autofocus?: boolean;
  autoplay?: boolean;
  checked?: boolean;
  controls?: boolean;
  default?: boolean;
  disabled?: boolean;
  formnovalidate?: boolean;
  inert?: boolean;
  ismap?: boolean;
  itemscope?: boolean;
  loop?: boolean;
  multiple?: boolean;
  muted?: boolean;
  novalidate?: boolean;
  open?: boolean;
  readonly?: boolean;
  required?: boolean;
  reversed?: boolean;
  selected?: boolean;
};

export type EventAttributes = {
  onClick?: (e: MouseEvent) => void;
  onMouseEnter?: (e: MouseEvent) => void;
  onMouseLeave?: (e: MouseEvent) => void;
  onContextMenu?: (e: MouseEvent) => void;
  onDoubleClick?: (e: MouseEvent) => void;
};
export type Attributes = {
  style?: React.CSSProperties;
} & BooleanAttributes & {
    [attr: string]: AttributeValue;
  } & EventAttributes;

// gl: the URL guards below are upstream 2.0's.
// eslint-disable-next-line no-script-url
const SCRIPT_SCHEMES = ['javascript:', 'vbscript:', 'livescript:'];
const BLOCKED_HREF_SCHEMES = [...SCRIPT_SCHEMES, 'data:'];

/**
 * The value as the browser reads its scheme, lowercased: browsers ignore leading spaces and control characters
 * and drop tabs and newlines inside a URL (` java\tscript:` runs), so every char up to U+0020 is removed.
 */
const schemeView = (value: string): string =>
  Array.from(value)
    .filter((char) => char.charCodeAt(0) > 0x20)
    .join('')
    .toLowerCase();

type ValueProcessor = (value: string, node: HTMLElement) => string;

const blockSchemes =
  (blocked: string[], replacement: string): ValueProcessor =>
  (value) => {
    const scheme = schemeView(value);
    return blocked.some((prefix) => scheme.startsWith(prefix)) ? replacement : value;
  };

const neutraliseLink = blockSchemes(BLOCKED_HREF_SCHEMES, '#');

// SVG <image> and <feImage> only paint their href, never navigate, so a data: picture there stays. A tag= override
// renders another element, so it must name one of them too.
const PICTURE_TAGS = new Set(['image', 'feimage']);
const isPictureTag = (tag: string): boolean => PICTURE_TAGS.has(tag.slice(tag.lastIndexOf(':') + 1).toLowerCase());
const neutraliseSvgLink: ValueProcessor = (value, node) =>
  isPictureTag(node.localName) &&
  isPictureTag(node.getAttribute('tag') ?? node.localName) &&
  schemeView(value).startsWith('data:image/')
    ? value
    : neutraliseLink(value, node);

/**
 * Keyed by the attribute name lowercased with `-` and `:` removed: the renderer camelCases dashed names into props
 * (`xlink-href` becomes `xlinkHref`, rendered as `xlink:href`; `form-action` becomes `formAction`), and HTML
 * attribute names are case-insensitive, so every spelling that can reach one of these attributes meets its check.
 */
const valueProcessors: Record<string, ValueProcessor> = {
  href: neutraliseSvgLink,
  xlinkhref: neutraliseSvgLink,
  formaction: neutraliseLink,
  action: neutraliseLink,
  // Games use data: images, so src keeps data: and blocks only the script schemes.
  src: blockSchemes(SCRIPT_SCHEMES, 'about:blank'),
};

const processValue = (name: string, value: string, node: HTMLElement): string => {
  const key = name.replace(/[-:]/g, '').toLowerCase();
  return Object.prototype.hasOwnProperty.call(valueProcessors, key) ? valueProcessors[key](value, node) : value;
};

export function extractAttributes(node: HTMLElement): Attributes {
  const attributes: Attributes = {};
  Array.from(node.attributes).forEach((attr) => {
    const { name, value } = attr;
    if (name === 'is') return;
    if (name === 'style') {
      attributes['style'] = processStyles(value);
    } else if (BOOLEAN_ATTRIBUTES.has(name)) {
      attributes[name as keyof BooleanAttributes] = true;
    } else {
      attributes[name] = processValue(name, value, node);
    }
  });
  return attributes;
}

function processStyles(value: string): Record<string, string | number> {
  const rules = value.split(';');
  const style: Record<string, string | number> = {};
  for (const rule of rules) {
    const [prop, value] = rule.trim().split(':');
    const name = prop.replace(/^-ms-/, 'ms-').replace(/-./g, (c) => c.substring(1).toUpperCase());
    let preparedValue: string | number = value;
    if (name === 'backgroundImage' && !value.includes('url(')) {
      preparedValue = `url("${value}")`;
    } else if (/^[+-]?\d+(\.\d+)?$/.test(value)) {
      preparedValue = parseFloat(value);
    }
    style[name] = preparedValue;
  }
  return style;
}
