import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diff, looksPartial, merge, parseExport } from '../src/instagram.ts';

const followers = (name: string, timestamp = 1) => ({ title: '', string_list_data: [{ value: name, timestamp }] });
const following = (name: string, timestamp = 1) => ({
  title: name,
  string_list_data: [{ href: `https://www.instagram.com/_u/${name}`, timestamp }],
});

test('parses both export shapes', () => {
  assert.deepEqual(parseExport([followers('a')], 'followers_1.json'), {
    kind: 'followers',
    accounts: [{ username: 'a', timestamp: 1 }],
  });
  assert.equal(parseExport({ relationships_following: [following('b')] }, 'following.json').accounts[0].username, 'b');
});

test('rejects other files and unsafe usernames', () => {
  assert.throws(() => parseExport([], 'recent_follow_requests.json'));
  assert.throws(() => parseExport(null, 'x.json'));
  assert.equal(parseExport([followers('<img src=x>')], 'followers_1.json').accounts.length, 0);
});

test('diffs case-insensitively and merges split files', () => {
  const acc = (username: string) => ({ username, timestamp: 1 });
  const merged = merge([[acc('A'), acc('fan')], [acc('a')]]);
  assert.equal(merged.length, 2);
  const result = diff(merged, [acc('a'), acc('ghost')]);
  assert.deepEqual(
    result.notFollowingBack.map((a) => a.username),
    ['ghost'],
  );
  assert.deepEqual(
    result.notFollowedByYou.map((a) => a.username),
    ['fan'],
  );
  assert.equal(result.mutual, 1);
});

test('detects a date-limited export', () => {
  assert.ok(looksPartial([{ username: 'a', timestamp: 1_800_000_000 }], [{ username: 'b', timestamp: 1_400_000_000 }]));
  assert.ok(!looksPartial([], [{ username: 'b', timestamp: 1 }]));
});
