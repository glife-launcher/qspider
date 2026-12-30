import {
  Attributes,
  EventAttributes,
  GameCommand,
  QspSaveCommand,
  SaveContext,
  execCode,
  onGameCommand,
  onSaveCommand,
} from '@qspider/game-state';
import { fontSizeMap } from '../transformers/classic/font';

const ATTRIBUTES_TO_PROPS: Record<string, string> = Object.freeze({
  class: 'className',
  colspan: 'colSpan',
  datetime: 'dateTime',
  rowspan: 'rowSpan',
  srclang: 'srcLang',
  srcset: 'srcSet',
  usemap: 'useMap',
  cellspacing: 'cellSpacing',
  cellpadding: 'cellPadding',
  autoplay: 'autoPlay',
  'xlink:href': 'xlinkHref',
  'xmlns:xlink': 'xmlnsXlink',
  for: 'htmlFor',
  minlength: 'minLength',
  maxlength: 'maxLength',
});

const attributeToStyle: Record<string, string> = {
  size: 'fontSize',
  color: 'color',
  face: 'fontFace',
  valign: 'verticalAlign',
  bgcolor: 'backgroundColor',
  width: 'width',
  height: 'height',
};
const imgAlignMap: Record<string, string> = {
  texttop: 'text-top',
  center: 'middle',
  abscenter: 'middle',
  bottom: 'bottom',
};

const attributeToStyleConverters: Record<string, (value: string) => string> = {
  width: (value: string): string => (/^\d+$/.test(value) ? `${value}px` : value),
  height: (value: string): string => (/^\d+$/.test(value) ? `${value}px` : value),
  fontSize: (value: string): string => (/^[+-]?\d+$/.test(value) ? fontSizeMap[value] : value),
};

const attributesToStyle = (attributes: Attributes, tag: string): Record<string, string> => {
  const style: Record<string, string> = {};
  for (const name of Object.keys(attributes)) {
    const styleName = attributeToStyle[name];
    if (tag === 'img' && name === 'align') {
      const value = attributes[name]?.toLowerCase();
      if (value) {
        const convertedValue = imgAlignMap[value];
        if (convertedValue) {
          style['verticalAlign'] = convertedValue;
        }
      }
    }
    if (styleName) {
      const value = attributes[name];
      if (!value) continue;
      if (attributeToStyleConverters[styleName]) {
        style[styleName] = attributeToStyleConverters[styleName](value);
      } else {
        style[styleName] = value;
      }
    }
  }
  return style;
};

// gl: tags game or theme markup must never put in the document. Upstream 2.0's list, plus `link`: a preconnect
// or dns-prefetch talks to the network and no Content-Security-Policy directive governs it. `style` stays, as
// upstream: games style themselves.
const DROPPED_TAGS = new Set([
  'script',
  'base',
  'meta',
  'embed',
  'object',
  'applet',
  'frame',
  'frameset',
  'command',
  'link',
]);

/**
 * The tag's local name, lowercased. Inside <svg> React creates elements with createElementNS, which splits a
 * qualified name: `svg:script` becomes a script element that runs. The drop and sandbox checks read this name.
 */
const localTagName = (tag: string): string => tag.slice(tag.lastIndexOf(':') + 1).toLowerCase();

export const isDroppedTag = (tag: string): boolean => DROPPED_TAGS.has(localTagName(tag));

/**
 * The name an attribute ends up under in the DOM, as the guards compare it: dashed names are camelCased below and
 * HTML lowercases them again, so `-onclick` and `s-andbox` become `onclick` and `sandbox`.
 */
const guardedName = (name: string): string => name.replace(/-/g, '').toLowerCase();

const supportedEvents = ['click', 'mouseenter', 'mouseleave', 'contextmenu', 'dblclick', 'wheel'];
const eventsMap: Record<string, keyof EventAttributes> = {
  click: 'onClick',
  mouseenter: 'onMouseEnter',
  mouseleave: 'onMouseLeave',
  contextmenu: 'onContextMenu',
  dblclick: 'onDoubleClick',
};
export const useAttributes = <Tag extends keyof JSX.IntrinsicElements>(
  attributes: Attributes,
  tagName: Tag,
  dataName: string = tagName,
): [Tag, React.CSSProperties, Omit<Attributes, 'style'>] => {
  const converted: Attributes = {};
  if (dataName.includes('-')) {
    converted['data-qsp'] = dataName.replace('qsp-', '');
  }
  const {
    tag = tagName,
    style = {},
    'qsp-command': qspCommand,
    'qsp-save-command': qspSaveCommand,
    ...attrs
  } = attributes;

  for (const [key, value] of Object.entries(attrs)) {
    if (guardedName(key).startsWith('on')) continue;
    if (key.startsWith('qsp-on')) {
      const code = (value as string).slice(5);
      const [, event] = key.split(':');
      if (supportedEvents.includes(event)) {
        converted[eventsMap[event as keyof typeof eventsMap]] = (e: MouseEvent): void => {
          e.preventDefault();
          execCode(code);
        };
      }
      continue;
    }
    let preparedKey = ATTRIBUTES_TO_PROPS[key] || key;
    if (
      preparedKey.includes('-') &&
      !preparedKey.startsWith('aria-') &&
      !preparedKey.startsWith('data-') &&
      preparedKey !== 'mask-type'
    ) {
      preparedKey = preparedKey.replace(/-([a-z])/g, function (m, w) {
        return w.toUpperCase();
      });
    }
    converted[preparedKey] = value as string;
  }

  if (tag.includes('-') && converted['className']) {
    converted['class'] = converted['className'];
    delete converted['className'];
  }
  if (localTagName(tag) === 'iframe') {
    // Every spelling goes first: React would set a later `sAndbox` after `sandbox`, and the DOM keeps the last one.
    // `srcdoc` goes for good: it is a whole document of its own, so a dropped tag (a preconnect <link>) would work
    // inside it, and `frame-src` does not cover it.
    for (const key of Object.keys(converted)) {
      if (['sandbox', 'srcdoc'].includes(guardedName(key))) delete converted[key];
    }
    converted['sandbox'] = 'allow-scripts';
  }
  if (qspCommand) {
    converted['onClick'] = (e: MouseEvent): void => {
      e.preventDefault();
      onGameCommand(qspCommand as GameCommand);
    };
    converted['data-qsp-command'] = qspCommand;
  } else if (qspSaveCommand) {
    converted['data-qsp-save-command'] = qspSaveCommand;
    converted['onClick'] = (e: MouseEvent): void => {
      e.preventDefault();
      if (!e.target) return;
      const context = getSaveContext(e.target as HTMLElement);
      if (!context) return;
      onSaveCommand(qspSaveCommand as QspSaveCommand, context);
    };
  }
  const attributeStyles = attributesToStyle(attributes, tag);
  return [
    // A component cannot skip its own wrapper, so a dropped tag= becomes an inert span (Element renders nothing).
    (isDroppedTag(tag) ? 'span' : tag) as Tag,
    {
      ...style,
      ...attributeStyles,
    },
    converted,
  ];
};

function getSaveContext(target: HTMLElement): SaveContext | null {
  const saveRoot = target.closest<HTMLElement>('[data-qsp-save]');
  if (!saveRoot) {
    console.error('qsp-save-command used on element outside of save tag');
    return null;
  }
  const slot_index = 'qspSaveIndex' in saveRoot.dataset ? parseInt(saveRoot.dataset['qspSaveIndex'] ?? '-1', 0) : -1;
  const save_path = saveRoot.dataset['qspSavePath'] ?? '';
  return {
    slot_index,
    save_path,
  };
}
