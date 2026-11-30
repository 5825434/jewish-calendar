import assert from 'node:assert/strict';
import { test } from 'node:test';
import { accountName, usernameEmail } from '../src/username.ts';

test('normalizes usernames, keeps Google identities separate, and hides the internal address', () => {
  const email = usernameEmail('  Example_12 ');
  assert.equal(email, usernameEmail('example_12'));
  assert.equal(accountName(email), 'example_12');
  assert.equal(accountName('person@gmail.com'), 'person@gmail.com');
  for (const invalid of ['a', '_abc', 'sam@example.com', 'has space', 'a'.repeat(33)]) {
    assert.equal(usernameEmail(invalid), undefined);
  }
});
