import { describe, expect, it } from 'vitest';
import { parseGithubUrl } from './github';

describe('parseGithubUrl', () => {
  it('ochiq repo havolalari', () => {
    expect(parseGithubUrl('https://github.com/ali/sayt')).toEqual({ owner: 'ali', repo: 'sayt', ref: null });
    expect(parseGithubUrl('https://www.github.com/ali/sayt.git')).toEqual({ owner: 'ali', repo: 'sayt', ref: null });
    expect(parseGithubUrl('https://github.com/ali/sayt/tree/dev/v2')).toEqual({ owner: 'ali', repo: 'sayt', ref: 'dev/v2' });
  });
  it('boshqa host, http, yo\'l aldovi — rad', () => {
    expect(parseGithubUrl('http://github.com/ali/sayt')).toBeNull();
    expect(parseGithubUrl('https://github.com.evil.uz/ali/sayt')).toBeNull();
    expect(parseGithubUrl('https://gitlab.com/ali/sayt')).toBeNull();
    expect(parseGithubUrl('https://github.com/ali')).toBeNull();
    expect(parseGithubUrl('https://github.com/a/b/tree/x?y=<script>')).toEqual({ owner: 'a', repo: 'b', ref: 'x' });
    expect(parseGithubUrl('https://169.254.169.254/latest')).toBeNull();
  });
});
