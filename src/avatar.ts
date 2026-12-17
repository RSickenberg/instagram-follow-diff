/**
 * Instagram exports carry no pictures and there is no public API for them.
 * The only static-site option is Instagram's own profile embed, cropped to its avatar.
 */
const MAX_FRAMES = 60;

// Where the picture sits inside the embed, in CSS pixels. Instagram may change this.
const EMBED = { width: 326, height: 200, centerX: 52, centerY: 72.5, diameter: 54 } as const;

const loaded = new Set<HTMLElement>();
const onScreen = new WeakSet<Element>();
let enabled = true;

/**
 * A frame stays invisible (leaving the initial) until its embed proves it rendered a profile.
 * Seen in the embed's messages: a profile measures 0 and later a real height, a blank embed
 * stays at 0, and the "profile unavailable" page never measures 0.
 */
type EmbedMessage = { type?: string; details?: { height?: number } };

const measuredZero = new WeakSet<HTMLIFrameElement>();

window.addEventListener('message', ({ origin, source, data }) => {
  if (origin !== 'https://www.instagram.com' || typeof data !== 'string') return;
  const frame = [...loaded].map((slot) => slot.querySelector('iframe')).find((f) => f?.contentWindow === source);
  if (!frame) return;

  let message: EmbedMessage;
  try {
    message = JSON.parse(data) as EmbedMessage;
  } catch {
    return;
  }
  if (message.type !== 'MEASURE') return;
  if (message.details?.height === 0) measuredZero.add(frame);
  else if (measuredZero.has(frame)) frame.classList.remove('opacity-0');
});

export const embedUrl = (username: string) => `https://www.instagram.com/${username}/embed`;

const unload = (slot: HTMLElement) => {
  slot.querySelector('iframe')?.remove();
  loaded.delete(slot);
};

const load = (slot: HTMLElement) => {
  const { username } = slot.dataset;
  if (!enabled || !username || loaded.has(slot)) return;

  const size = slot.offsetWidth;
  const scale = size / EMBED.diameter;
  const frame = Object.assign(document.createElement('iframe'), {
    src: embedUrl(username),
    tabIndex: -1,
    ariaHidden: 'true',
    className:
      'pointer-events-none absolute top-0 left-0 max-w-none origin-top-left border-0 opacity-0 transition-opacity',
  });
  frame.setAttribute('scrolling', 'no');
  Object.assign(frame.style, {
    width: `${EMBED.width}px`,
    height: `${EMBED.height}px`,
    transform: `translate(${size / 2 - EMBED.centerX * scale}px, ${size / 2 - EMBED.centerY * scale}px) scale(${scale})`,
  });
  slot.append(frame);
  loaded.add(slot);

  // every embed is a whole page, so drop the oldest off-screen ones
  for (const old of loaded) {
    if (loaded.size <= MAX_FRAMES) break;
    if (!onScreen.has(old)) unload(old);
  }
};

const observer = new IntersectionObserver(
  (entries) => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) {
        onScreen.add(target);
        load(target as HTMLElement);
      } else {
        onScreen.delete(target);
      }
    }
  },
  { rootMargin: '200px' },
);

export const watchAvatar = (slot: HTMLElement, username: string) => {
  slot.dataset.username = username;
  observer.observe(slot);
};

export const setPictures = (value: boolean, slots: Iterable<HTMLElement>) => {
  enabled = value;
  for (const slot of slots) {
    if (!value) unload(slot);
    else if (onScreen.has(slot)) load(slot);
  }
};

export const resetAvatars = () => {
  observer.disconnect();
  loaded.clear();
};
