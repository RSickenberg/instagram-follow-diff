import { embedUrl, resetAvatars, setPictures, watchAvatar } from './avatar.ts';
import './style.css';
import { diff, looksPartial, merge, parseExport, type Account, type Kind } from './instagram.ts';

const TABS = {
  notFollowingBack: "Don't follow you back",
  notFollowedByYou: "You don't follow back",
  ignored: 'Ignored',
} as const satisfies Record<string, string>;
type Tab = keyof typeof TABS;

const IGNORE_KEY = 'follow-diff:ignored';
const PICTURES_KEY = 'follow-diff:pictures';

const loadIgnored = (): string[] => {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(IGNORE_KEY) ?? '[]');
    return Array.isArray(stored) ? stored.filter((name) => typeof name === 'string') : [];
  } catch {
    return [];
  }
};

const files: Record<Kind, Map<string, Account[]>> = { followers: new Map(), following: new Map() };
const ignored = new Set<string>(loadIgnored());
let tab: Tab = 'notFollowingBack';

const byId = <T extends HTMLElement>(id: string, type: new () => T): T => {
  const node = document.getElementById(id);
  if (!(node instanceof type)) throw new Error(`Missing element #${id}`);
  return node;
};
const $ = (id: string) => byId(id, HTMLElement);
const search = byId('search', HTMLInputElement);
const sort = byId('sort', HTMLSelectElement);
const preview = byId('preview', HTMLDialogElement);
const pictures = byId('pictures', HTMLInputElement);
// on unless the user turned it off
pictures.checked = localStorage.getItem(PICTURES_KEY) !== 'off';

const SORTERS: Record<string, (a: Account, b: Account) => number> = {
  recent: (a, b) => b.timestamp - a.timestamp,
  oldest: (a, b) => a.timestamp - b.timestamp,
  name: (a, b) => a.username.localeCompare(b.username),
};

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = '') =>
  Object.assign(document.createElement(tag), { className, textContent: text });

const readFile = async (file: File) => {
  try {
    return { name: file.name, ...parseExport(JSON.parse(await file.text()), file.name) };
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error(`${file.name} is not valid JSON.`, { cause: error });
    throw error;
  }
};

const load = async (list: Iterable<File>) => {
  const errors: string[] = [];
  for (const result of await Promise.allSettled(Array.from(list, readFile))) {
    if (result.status === 'fulfilled') {
      const { kind, name, accounts } = result.value;
      files[kind].set(name, accounts);
    } else {
      errors.push((result.reason as Error).message);
    }
  }
  // new files may change dates, so rebuild the cards
  resetAvatars();
  cards.clear();
  $('list').replaceChildren();

  const banner = $('error');
  banner.replaceChildren(...errors.map((message) => el('span', 'block', message)));
  banner.classList.toggle('hidden', !errors.length);
  render();
};

/** Accounts of each tab, plus the raw lists. */
const compute = () => {
  const followers = merge([...files.followers.values()]);
  const following = merge([...files.following.values()]);
  const result = diff(followers, following);
  const isIgnored = (a: Account) => ignored.has(a.username.toLowerCase());
  const tabs: Record<Tab, Account[]> = {
    notFollowingBack: result.notFollowingBack.filter((a) => !isIgnored(a)),
    notFollowedByYou: result.notFollowedByYou.filter((a) => !isIgnored(a)),
    ignored: [...result.notFollowingBack, ...result.notFollowedByYou].filter(isIgnored),
  };
  return { followers, following, mutual: result.mutual, tabs };
};

const visible = (accounts: Account[]) => {
  const query = search.value.trim().toLowerCase().replace(/^@/, '');
  return accounts.filter(({ username }) => username.toLowerCase().includes(query)).toSorted(SORTERS[sort.value]);
};

const openPreview = (username: string) => {
  const frame = el('iframe', 'h-[28rem] w-full border-0');
  frame.src = embedUrl(username);
  frame.title = `Instagram profile of ${username}`;
  $('preview-title').textContent = `@${username}`;
  $('preview-body').replaceChildren(frame);
  preview.showModal();
};

const avatar = (username: string) => {
  const hue = Array.from(username).reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 0);
  const button = el(
    'button',
    'relative grid size-16 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-full text-2xl font-bold text-white uppercase ring-fuchsia-500 ring-offset-2 hover:ring-2 disabled:cursor-default disabled:hover:ring-0 dark:ring-offset-slate-900',
    username.replace(/[._]/g, '').charAt(0) || '?',
  );
  button.type = 'button';
  button.style.background = `linear-gradient(135deg, hsl(${hue} 70% 55%), hsl(${(hue + 50) % 360} 70% 45%))`;
  button.title = `Show @${username}'s profile`;
  button.ariaLabel = button.title;
  button.onclick = () => {
    openPreview(username);
  };
  button.disabled = !pictures.checked;
  watchAvatar(button, username);
  return button;
};

// Cards are built once and then only hidden or reordered: moving an iframe in the DOM reloads it.
const cards = new Map<string, { item: HTMLLIElement; slot: HTMLButtonElement; toggle: HTMLButtonElement }>();

const createCard = ({ username, timestamp }: Account) => {
  const item = el(
    'li',
    'flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md dark:border-slate-800 dark:bg-slate-900',
  );

  const info = el('div', 'min-w-0 flex-1');
  const link = el('a', 'block truncate text-lg font-semibold hover:text-fuchsia-600', username);
  link.href = `https://www.instagram.com/${username}/`;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  info.append(link);
  if (timestamp) {
    const date = new Date(timestamp * 1000).toLocaleDateString(undefined, { dateStyle: 'medium' });
    info.append(el('span', 'block text-sm text-slate-500 dark:text-slate-400', `Since ${date}`));
  }

  const key = username.toLowerCase();
  const toggle = el(
    'button',
    'cursor-pointer rounded-lg px-3 py-2 text-sm text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800',
  );
  toggle.type = 'button';
  toggle.onclick = () => {
    if (!ignored.delete(key)) ignored.add(key);
    localStorage.setItem(IGNORE_KEY, JSON.stringify([...ignored]));
    render();
  };

  const slot = avatar(username);
  item.append(slot, info, toggle);
  $('list').append(item);

  const card = { item, slot, toggle };
  cards.set(key, card);
  return card;
};

const showCards = (accounts: Account[]) => {
  for (const { item } of cards.values()) item.hidden = true;
  accounts.forEach((account, index) => {
    const key = account.username.toLowerCase();
    const { item, toggle } = cards.get(key) ?? createCard(account);
    item.hidden = false;
    item.style.order = String(index);
    toggle.textContent = ignored.has(key) ? 'Restore' : 'Ignore';
  });
};

const render = () => {
  const { followers, following, mutual, tabs } = compute();

  for (const [kind, list] of [
    ['followers', followers],
    ['following', following],
  ] as const satisfies [Kind, Account[]][]) {
    const loaded = files[kind].size > 0;
    const badge = $(`status-${kind}`);
    badge.className = `rounded-full px-3 py-1 ${loaded ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'}`;
    badge.textContent = loaded ? `✓ ${list.length} ${kind}` : `Waiting for ${kind}`;
  }

  const ready = files.followers.size > 0 && files.following.size > 0;
  $('results').classList.toggle('hidden', !ready);
  if (!ready) return;

  $('warning').classList.toggle('hidden', !looksPartial(followers, following));
  $('summary').replaceChildren(
    el('span', 'block', mutual === 1 ? '1 mutual follow is hidden.' : `${mutual} mutual follows are hidden.`),
    el('span', 'block', 'Only differences are shown.'),
  );

  $('tabs').replaceChildren(
    ...(Object.entries(TABS) as [Tab, string][]).map(([key, label]) => {
      const button = el(
        'button',
        `cursor-pointer rounded-2xl border p-4 text-left transition ${key === tab ? 'border-fuchsia-500 bg-fuchsia-50 ring-1 ring-fuchsia-500 dark:bg-fuchsia-950/40' : 'border-slate-200 bg-white hover:border-slate-400 dark:border-slate-800 dark:bg-slate-900'}`,
      );
      button.type = 'button';
      button.ariaPressed = String(key === tab);
      button.append(
        el('span', 'block text-3xl font-bold', String(tabs[key].length)),
        el('span', 'text-sm text-slate-500 dark:text-slate-400', label),
      );
      button.onclick = () => {
        tab = key;
        render();
      };
      return button;
    }),
  );

  const shown = visible(tabs[tab]);
  showCards(shown);
  $('empty').classList.toggle('hidden', shown.length > 0);
};

const exportCsv = () => {
  const rows = visible(compute().tabs[tab]).map((a) => `${a.username},https://www.instagram.com/${a.username}/`);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([['username,url', ...rows].join('\n')], { type: 'text/csv' }));
  link.download = `${tab}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
};

const input = byId('files', HTMLInputElement);
input.onchange = () => {
  if (!input.files) return;
  // the list is live, so copy it before clearing the input
  void load([...input.files]);
  input.value = '';
};
const drop = $('drop');
const highlight = (on: boolean) => {
  drop.classList.toggle('border-fuchsia-500', on);
};
for (const type of ['dragover', 'drop']) {
  window.addEventListener(type, (event) => {
    event.preventDefault();
  });
}
window.addEventListener('drop', ({ dataTransfer }) => {
  if (dataTransfer) void load(dataTransfer.files);
});
drop.ondragenter = () => {
  highlight(true);
};
drop.ondragleave = drop.ondrop = () => {
  highlight(false);
};

const applyPictures = () => {
  const slots = [...cards.values()].map(({ slot }) => slot);
  for (const slot of slots) slot.disabled = !pictures.checked;
  setPictures(pictures.checked, slots);
};
pictures.onchange = () => {
  localStorage.setItem(PICTURES_KEY, pictures.checked ? 'on' : 'off');
  applyPictures();
};
applyPictures();

search.oninput = sort.onchange = render;
$('export').onclick = exportCsv;
preview.onclose = () => {
  $('preview-body').replaceChildren();
};

render();
