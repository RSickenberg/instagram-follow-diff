export type Account = Readonly<{ username: string; timestamp: number }>;
export type Kind = 'followers' | 'following';
export type Parsed = Readonly<{ kind: Kind; accounts: Account[] }>;

type Entry = {
  title?: string;
  string_list_data?: { value?: string; href?: string; timestamp?: number }[];
};

const USERNAME = /^[\w.]{1,30}$/;
const ONE_YEAR = 365 * 24 * 60 * 60;

const isFollowingExport = (json: unknown): json is { relationships_following: Entry[] } =>
  typeof json === 'object' &&
  json !== null &&
  'relationships_following' in json &&
  Array.isArray(json.relationships_following);

const isFollowersExport = (json: unknown, filename: string): json is Entry[] =>
  Array.isArray(json) && /^followers/i.test(filename);

const toAccount = (entry: Entry | null): Account | [] => {
  const data = entry?.string_list_data?.[0];
  // followers put the name in `value`, following puts it in `title`
  const username = data?.value || entry?.title || data?.href?.split('/').findLast(Boolean);
  // usernames end up in links, so anything unexpected is dropped
  return username && USERNAME.test(username) ? { username, timestamp: data?.timestamp ?? 0 } : [];
};

/** followers_N.json is a bare array; following.json wraps it in `relationships_following`. */
export const parseExport = (json: unknown, filename = ''): Parsed => {
  if (isFollowingExport(json)) {
    return { kind: 'following', accounts: json.relationships_following.flatMap(toAccount) };
  }
  if (isFollowersExport(json, filename)) {
    return { kind: 'followers', accounts: json.flatMap(toAccount) };
  }
  throw new Error(`${filename || 'File'} is not a followers_N.json or following.json export.`);
};

const keyOf = ({ username }: Account) => username.toLowerCase();

/** Large accounts are split over followers_1.json, followers_2.json, ... */
export const merge = (lists: Account[][]): Account[] => [
  ...new Map(lists.flat().map((account) => [keyOf(account), account])).values(),
];

export const diff = (followers: Account[], following: Account[]) => {
  const followerNames = new Set(followers.map(keyOf));
  const followingNames = new Set(following.map(keyOf));
  const notFollowingBack = following.filter((account) => !followerNames.has(keyOf(account)));

  return {
    notFollowingBack,
    notFollowedByYou: followers.filter((account) => !followingNames.has(keyOf(account))),
    mutual: following.length - notFollowingBack.length,
  };
};

const oldest = (accounts: Account[]) => Math.min(...accounts.map(({ timestamp }) => timestamp).filter(Boolean));

/**
 * Instagram lets you export a date range only, which silently truncates one list.
 * Flag it when the oldest follower is more than a year younger than the oldest follow.
 */
export const looksPartial = (followers: Account[], following: Account[]): boolean => {
  const gap = oldest(followers) - oldest(following);
  return Number.isFinite(gap) && gap > ONE_YEAR;
};
