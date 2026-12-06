import { describe, expect, it } from 'vitest';
import { tagBalance, validateFiles } from './validate';

const f = (path: string, content: string) => ({ path, content });
const rules = (r: ReturnType<typeof validateFiles>) => r.issues.map((i) => `${i.file}:${i.line ?? '-'}:${i.rule}`);

describe('teglar balansi', () => {
  it("yopilmagan va ochilmagan teglar; ixtiyoriy yopiladiganlar va void'lar xato emas", () => {
    expect(tagBalance('<div>\n<section>\n</div>')).toEqual([{ line: 2, message: '<section> yopilmagan (</div> undan oldin keldi)' }]);
    expect(tagBalance('<span></b>')[0].message).toContain('</b>');
    expect(tagBalance('<ul><li>a<li>b</ul><p>x<img src=a><br/>')).toEqual([]);
    expect(tagBalance('<script>if (a < b) { "<div>" }</script><!-- <div> -->')).toEqual([]);
  });
});

describe('validateFiles', () => {
  it('toza loyiha — xatosiz', () => {
    const r = validateFiles(
      [
        f('site/index.html', '<!DOCTYPE html>\n<html lang="uz"><head><meta name="viewport" content="w"><title>T</title></head><body><img src="a.png" alt="a"></body></html>'),
        f('site/style.css', 'body { color: red; }'),
        f('site/app.js', 'const x = 1;\nexport default x;'),
      ],
      ['site/index.html', 'site/style.css', 'site/app.js'],
      { requiredFiles: ['index.html', 'style.css'] },
    );
    expect(r.issues).toEqual([]);
    expect(r.checked).toBe(3);
  });

  it('HTML, CSS, JS, JSON xatolari fayl:qator bilan; GitHub ildiz papkasi olib tashlanadi', () => {
    const r = validateFiles(
      [
        f('repo-abc/index.html', '<html><body>\n<div>\n<img src="x.png">\n</body></html>'),
        f('repo-abc/css/s.css', 'a {\n color red;\n}'),
        f('repo-abc/app.js', 'const a = ;\nconsole.log(a);'),
        f('repo-abc/data.json', '{"a": 1,}'),
      ],
      ['repo-abc/index.html', 'repo-abc/css/s.css', 'repo-abc/app.js', 'repo-abc/data.json'],
      { requiredFiles: ['script.js'] },
    );
    const got = rules(r);
    expect(got).toContain('script.js:-:required-file');
    expect(got).toContain('index.html:1:html');
    expect(got).toContain('index.html:2:html-tags');
    expect(got).toContain('index.html:3:img-alt');
    expect(got).toContain('css/s.css:2:css');
    expect(got).toContain('app.js:1:syntax');
    expect(got).toContain('data.json:1:json');
    expect(r.errors).toBeGreaterThan(3);
  });

  it(".env, node_modules va kodda qolgan kalitlar; .env.example va process.env — xato emas", () => {
    const r = validateFiles(
      [
        f('p/config.js', 'const key = "AKIAABCDEFGHIJKLMNOP";\nconst password = "supersecret1";\nconst t = process.env.TOKEN;'),
        f('p/ok.js', 'const password = process.env.PASSWORD;'),
      ],
      ['p/config.js', 'p/ok.js', 'p/.env', 'p/.env.example', 'p/node_modules/x/index.js'],
    );
    const got = rules(r);
    expect(got).toContain('.env:-:env-file');
    expect(got).not.toContain('.env.example:-:env-file');
    expect(got).toContain('node_modules/:-:node-modules');
    expect(got.filter((x) => x.startsWith('config.js:') && x.endsWith(':secret'))).toEqual(['config.js:1:secret', 'config.js:2:secret']);
    expect(got.some((x) => x.startsWith('ok.js'))).toBe(false);
    expect(r.issues.find((i) => i.line === 1 && i.rule === 'secret')!.message).not.toContain('AKIAABCDEFGHIJKLMNOP');
  });
});
