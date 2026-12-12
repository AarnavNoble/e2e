/** `unique()` params: slots in the key and the recording, filled from each call. */

import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateParams } from '@e2e-dev/core/lib/agent/act-validation';
import { deltaMismatch, describeDelta } from '@e2e-dev/core/lib/cache/anchors';
import { paramsDigest } from '@e2e-dev/core/lib/cache/identity';
import { FileCacheStore, MAX_CACHE_WIRE_BYTES } from '@e2e-dev/core/lib/cache/store';
import {
  expandText,
  expandTrace,
  paramPointer,
  templateParams,
  templatesCollide,
  templateText,
  templateTrace,
  type ParamTemplate,
} from '@e2e-dev/core/lib/cache/template';
import type { ActionTrace } from '@e2e-dev/core/lib/cache/trace';
import type { SemanticNode } from '@e2e-dev/core/lib/engine/surface';
import { bound } from '@e2e-dev/core/lib/internal/text';
import { unique } from '@e2e-dev/core/lib/params';
import { redactedNodes } from '../helpers/redacted.ts';

const admin = { kind: 'secret', name: 'admin', purpose: 'password' } as const;

function values(templates: readonly ParamTemplate[]): ReadonlyMap<string, string> {
  return new Map(templates.map((template) => [template.pointer, template.value]));
}

function trace(name: string): ActionTrace {
  return {
    actions: [
      { name: 'navigate', summary: 'navigate to "/companies/create"', url: '/companies/create' },
      { name: 'type', summary: `type "${name}" into textbox "Name"`, target: { role: 'textbox', name: 'Name' }, value: name },
      { name: 'typeSecret', summary: 'fill secret "admin" into textbox "Password"', target: { role: 'textbox', name: 'Password' }, secret: 'admin' },
      { name: 'tap', summary: `tap option "${name}" in row "${name}"`, target: { role: 'option', name, within: name } },
      { name: 'press', summary: 'press "Enter" on textbox "Name"', target: { role: 'textbox', name: 'Name' }, key: 'Enter' },
    ],
    executor: { name: 'test' },
    summary: `created ${name}`,
    startPath: '/companies',
    endPath: '/companies/123',
    endAnchors: [{ role: 'heading', name }],
  };
}

describe('unique() through validateParams', () => {
  it('projects the value for the model and lists the pointer for the cache, at any depth', () => {
    const { projected, templates } = validateParams({
      name: unique('E2E abc Company'),
      plan: 'pro',
      qty: 2,
      owner: { email: unique('a@b.test'), tags: ['vip', unique('new-customer')] },
      'a/b': unique('slash'),
    }, 'agent.act');
    expect(projected).toEqual({
      name: 'E2E abc Company',
      plan: 'pro',
      qty: 2,
      owner: { email: 'a@b.test', tags: ['vip', 'new-customer'] },
      'a/b': 'slash',
    });
    expect(templates).toEqual([
      { pointer: '/name', value: 'E2E abc Company' },
      { pointer: '/owner/email', value: 'a@b.test' },
      { pointer: '/owner/tags/1', value: 'new-customer' },
      { pointer: '/a~1b', value: 'slash' },
    ]);
  });

  it('refuses a blank value and one that spells a placeholder', () => {
    expect(() => unique('')).toThrow(/non-empty string/);
    expect(() => unique('  ')).toThrow(/non-empty string/);
    expect(() => unique(7 as never)).toThrow(/non-empty string/);
    expect(() => unique('x {{param:/y}}')).toThrow(/placeholder/);
  });

  it('escapes keys the JSON Pointer way, so two shapes never share a pointer', () => {
    expect(paramPointer('', 'a/b')).toBe('/a~1b');
    expect(paramPointer('/x', 'a~b')).toBe('/x/a~0b');
    expect(paramPointer('/tags', 0)).toBe('/tags/0');
  });

  it('round-trips a key that contains a closing brace', () => {
    const templates = [{ pointer: paramPointer('', 'a}b'), value: 'Acme Corp' }];
    const templated = templateText('tap "Acme Corp"', templates);
    expect(templated).toBe('tap "{{param:/a}b}}"');
    expect(expandText(templated, values([{ pointer: '/a}b', value: 'Globex' }]))).toBe('tap "Globex"');
  });
});

describe('templateParams and the key', () => {
  it('puts a placeholder where each unique value was and leaves everything else literal', () => {
    const templates = [{ pointer: '/name', value: 'E2E abc' }, { pointer: '/owner/tags/1', value: 'new' }];
    expect(templateParams({ name: 'E2E abc', qty: 2, s: admin, owner: { tags: ['vip', 'new'] } }, templates)).toEqual({
      name: '{{param:/name}}',
      qty: 2,
      s: admin,
      owner: { tags: ['vip', '{{param:/owner/tags/1}}'] },
    });
    expect(templateParams(undefined, [])).toEqual({});
  });

  it('keys two calls apart only by what they did not mark', () => {
    const key = (name: string, plan: string) =>
      paramsDigest(templateParams({ name, plan }, [{ pointer: '/name', value: name }]));
    expect(key('E2E abc', 'pro')).toBe(key('E2E xyz', 'pro'));
    expect(key('E2E abc', 'pro')).not.toBe(key('E2E abc', 'starter'));
    // Marking is part of the shape: the same values, marked and unmarked, are two entries.
    expect(key('E2E abc', 'pro')).not.toBe(paramsDigest(templateParams({ name: 'E2E abc', plan: 'pro' }, [])));
  });

  it('escapes | in templateParams pointers while leaving keys without | unchanged', () => {
    expect(
      templateParams(
        { 'x|slug': 'Beta', 'a|b': { name: 'Nested' }, 'p%25q': 'Delta', name: 'Alpha' },
        [
          { pointer: '/x|slug', value: 'Beta' },
          { pointer: paramPointer(paramPointer('', 'a|b'), 'name'), value: 'Nested' },
          { pointer: '/p%25q', value: 'Delta' },
          { pointer: '/name', value: 'Alpha' },
        ],
      ),
    ).toEqual({
      'x|slug': '{{param:/x~2slug}}',
      'a|b': { name: '{{param:/a~2b/name}}' },
      'p%25q': '{{param:/p%25q}}',
      name: '{{param:/name}}',
    });
  });
});

describe('templateText and expandText', () => {
  it('round-trips, claims the longer value first, and never templates inside a placeholder', () => {
    const templates = [{ pointer: '/name', value: 'name' }, { pointer: '/full', value: 'Ada name' }];
    const templated = templateText('tap "Ada name" then "name" in the name column', templates);
    expect(templated).toBe('tap "{{param:/full}}" then "{{param:/name}}" in the {{param:/name}} column');
    expect(expandText(templated, values(templates))).toBe('tap "Ada name" then "name" in the name column');
    expect(expandText(templated, values([{ pointer: '/name', value: 'Grace' }, { pointer: '/full', value: 'Grace Hopper' }]))).toBe(
      'tap "Grace Hopper" then "Grace" in the Grace column',
    );
  });

  it('escapes | as ~2 in placeholder pointers so keys with |, ~2 and % round-trip alongside encoded short keys', () => {
    const templates = [
      { pointer: paramPointer('', 'x|slug'), value: 'Beta Original' },
      { pointer: paramPointer('', 'x'), value: 'Alpha Original' },
      { pointer: paramPointer('', 'a|b|uri'), value: 'Multi Pipe' },
      { pointer: paramPointer('', 'x~2slug'), value: 'Literal Tilde Two' },
      { pointer: paramPointer('', 'p%25q'), value: 'Percent Key' },
      { pointer: paramPointer('', 'p%7Cq'), value: 'Encoded Pipe Key' },
      { pointer: paramPointer('', 'p%q'), value: 'Short Percent' },
      { pointer: paramPointer(paramPointer('', 'a|b'), 'name'), value: 'Nested Pipe' },
    ];
    const templated = templateText(
      'type "Beta Original", "beta-original", "Alpha Original", "alpha-original", "Multi Pipe", "Literal Tilde Two", "Percent Key", "Encoded Pipe Key", "Short Percent", "Nested Pipe"',
      templates,
    );
    expect(templated).toBe(
      'type "{{param:/x~2slug}}", "{{param:/x~2slug|slug}}", "{{param:/x}}", "{{param:/x|slug}}", "{{param:/a~2b~2uri}}", "{{param:/x~02slug}}", "{{param:/p%25q}}", "{{param:/p%7Cq}}", "{{param:/p%q}}", "{{param:/a~2b/name}}"',
    );
    const next = [
      { pointer: paramPointer('', 'x|slug'), value: 'Gamma Updated' },
      { pointer: paramPointer('', 'x'), value: 'Delta Updated' },
      { pointer: paramPointer('', 'a|b|uri'), value: 'Next Pipe' },
      { pointer: paramPointer('', 'x~2slug'), value: 'Next Tilde Two' },
      { pointer: paramPointer('', 'p%25q'), value: 'Next Percent Key' },
      { pointer: paramPointer('', 'p%7Cq'), value: 'Next Encoded Pipe' },
      { pointer: paramPointer('', 'p%q'), value: 'Next Short Percent' },
      { pointer: paramPointer(paramPointer('', 'a|b'), 'name'), value: 'Next Nested Pipe' },
    ];
    expect(expandText(templated, values(next))).toBe(
      'type "Gamma Updated", "gamma-updated", "Delta Updated", "delta-updated", "Next Pipe", "Next Tilde Two", "Next Percent Key", "Next Encoded Pipe", "Next Short Percent", "Next Nested Pipe"',
    );
  });

  it.each([
    ['x|}', 'x|'],
    ['x}}tail', 'x'],
    ['x}}}', 'x'],
    ['x\ny', 'x'],
    ['x\ry', 'x'],
    ['x\u2028y', 'x'],
    ['x\u2029y', 'x'],
  ])('replays the current raw and encoded values for key %j', (key, sibling) => {
    const params = (marked: string, neighbour: string) =>
      validateParams({ [key]: unique(marked), [sibling]: unique(neighbour) }, 'agent.act').templates;
    const recorded = templateText('Beta Original / beta-original / Alpha Original', params('Beta Original', 'Alpha Original'));
    expect(expandText(recorded, values(params('Gamma Updated', 'Delta Updated')))).toBe('Gamma Updated / gamma-updated / Delta Updated');
  });

  it('keeps an ordinary internal brace and distinguishes a literal ~3 from an escaped brace', () => {
    const params = { 'a}b': unique('Internal'), 'a~3': unique('Tilde'), 'a}': unique('Brace') };
    const { projected, templates } = validateParams(params, 'agent.act');
    expect(templateParams(projected, templates)).toEqual({ 'a}b': '{{param:/a}b}}', 'a~3': '{{param:/a~03}}', 'a}': '{{param:/a~3}}' });
    expect(expandText(templateText('Brace / Tilde / Internal', templates), values(templates))).toBe('Brace / Tilde / Internal');
  });

  it('rejects inherited Object.prototype names as placeholder encodings', () => {
    expect(expandText('{{param:/x|toString}}', values([{ pointer: '/x', value: 'Delta' }]))).toBeUndefined();
    expect(expandText('{{param:/x|constructor}}', values([{ pointer: '/x', value: 'Delta' }]))).toBeUndefined();
  });

  it('refuses to expand a placeholder the current call did not mark', () => {
    expect(expandText('tap "{{param:/name}}"', values([]))).toBeUndefined();
    expect(expandText('tap "{{param:/name}}"', values([{ pointer: '/title', value: 'x' }]))).toBeUndefined();
    expect(expandText('no placeholders', values([]))).toBe('no placeholders');
  });
});

describe('templateTrace and expandTrace', () => {
  const name = (value: string): ParamTemplate[] => [{ pointer: '/name', value }];

  it('never replays a tool input whose keys would collide once a unique() value fills them', () => {
    const recorded: ActionTrace = {
      actions: [{ name: 'callTool', summary: 'tool lookup', tool: 'lookup', input: { 'acct-111': true, '{{param:/account}}': false }, outputDigest: 'a'.repeat(64) }],
      executor: { name: 'test' },
      summary: 'looked up',
      startPath: '/',
    };
    expect(expandTrace(recorded, [{ pointer: '/account', value: 'acct-111' }])).toBeUndefined();
  });

  it('templates upload paths, so a file named through unique() is re-resolved from each run\'s value', () => {
    const upload = (file: string): ActionTrace => ({
      actions: [
        {
          name: 'upload',
          summary: `upload "${file}", "fixtures/static.txt" to button "Attachment"`,
          target: { role: 'button', name: 'Attachment' },
          paths: [file, 'fixtures/static.txt'],
        },
      ],
      executor: { name: 'test' },
      summary: 'attached',
      startPath: '/',
    });
    const file = (value: string): ParamTemplate[] => [{ pointer: '/file', value }];
    const recorded = templateTrace(upload('fixtures/run-1.json'), file('fixtures/run-1.json'))!;
    expect(recorded.actions[0]).toMatchObject({
      paths: ['{{param:/file}}', 'fixtures/static.txt'],
      summary: 'upload "{{param:/file}}", "fixtures/static.txt" to button "Attachment"',
    });
    expect(expandTrace(recorded, file('fixtures/run-2.json'))).toEqual(upload('fixtures/run-2.json'));
    expect(expandTrace(recorded, [])).toBeUndefined();
  });

  it('round-trips a trace when both x and x|slug are marked and x appears in slug form', () => {
    const recorded = templateTrace(
      {
        ...trace('Beta Original'),
        endPath: '/companies/alpha-original',
        endAnchors: [{ role: 'heading', name: 'Beta Original' }],
      },
      [
        { pointer: paramPointer('', 'x|slug'), value: 'Beta Original' },
        { pointer: paramPointer('', 'x'), value: 'Alpha Original' },
      ],
    )!;
    expect(recorded.endPath).toBe('/companies/{{param:/x|slug}}');
    expect(recorded.endAnchors).toEqual([{ role: 'heading', name: '{{param:/x~2slug}}' }]);
    const expanded = expandTrace(recorded, [
      { pointer: paramPointer('', 'x|slug'), value: 'Gamma Updated' },
      { pointer: paramPointer('', 'x'), value: 'Delta Updated' },
    ]);
    expect(expanded?.endPath).toBe('/companies/delta-updated');
    expect(expanded?.endAnchors).toEqual([{ role: 'heading', name: 'Gamma Updated' }]);
  });

  it('templates inputs, descriptors, anchors, and action summaries, and expands them with another run\'s value', () => {
    const recorded = templateTrace(trace('E2E abc Company'), name('E2E abc Company'))!;
    expect(recorded.actions[1]).toMatchObject({ value: '{{param:/name}}', summary: 'type "{{param:/name}}" into textbox "Name"' });
    expect(recorded.actions[3]).toMatchObject({ target: { role: 'option', name: '{{param:/name}}', within: '{{param:/name}}' } });
    expect(recorded.endAnchors).toEqual([{ role: 'heading', name: '{{param:/name}}' }]);
    // Secrets and keys are never text a parameter produced.
    expect(recorded.actions[2]).toEqual(trace('E2E abc Company').actions[2]);
    expect(recorded.actions[4]).toEqual(trace('E2E abc Company').actions[4]);

    expect(expandTrace(recorded, name('E2E xyz Company'))).toEqual({ ...trace('E2E xyz Company'), summary: 'created E2E abc Company' });
    expect(expandTrace(recorded, [{ pointer: '/title', value: 'E2E xyz Company' }])).toBeUndefined();
    expect(expandTrace(recorded, [])).toBeUndefined();
  });

  it('keeps the verdict summary as recorded: prose about the recording run, not a replay input', () => {
    const recorded = templateTrace({ ...trace('Daily'), summary: 'set the title to Daily and left the daily frequency unchanged' }, [{ pointer: '/title', value: 'Daily' }])!;
    expect(recorded.summary).toBe('set the title to Daily and left the daily frequency unchanged');
    expect(recorded.actions[1]).toMatchObject({ value: '{{param:/title}}' });
    // An entry recorded before this rule still fills its summary slot at replay.
    const older: ActionTrace = { ...recorded, summary: 'created {{param:/title}}' };
    expect(expandTrace(older, [{ pointer: '/title', value: 'Weekly' }])?.summary).toBe('created Weekly');
  });

  it('leaves a trace without templates untouched and expands it as a no-op', () => {
    const plain = trace('Acme');
    expect(templateTrace(plain, [])).toEqual(plain);
    expect(expandTrace(plain, [])).toEqual(plain);
    // A marked value the text never spelled leaves no slot; the recording is literal.
    expect(templateTrace(plain, name('Globex'))).toEqual(plain);
  });

  it('refuses to template a recording whose text already spells a placeholder', () => {
    const odd: ActionTrace = { ...trace('Acme Corp'), summary: 'typed {{param:/name}} literally' };
    expect(templateTrace(odd, name('Acme Corp'))).toBeUndefined();
    expect(templateTrace(odd, [])).toBeUndefined();
  });

  it('refuses to template when two marked params share a spelling, since the text cannot say which one it spelled', () => {
    const shared = [...name('Acme Corp'), { pointer: '/slug', value: 'Acme Corp' }];
    expect(templateTrace(trace('Acme Corp'), shared)).toBeUndefined();
    // One value is the other's encoded form.
    const aliased = [...name('Acme Corp'), { pointer: '/slug', value: 'Acme%20Corp' }];
    expect(templateTrace(trace('Acme Corp'), aliased)).toBeUndefined();
  });

  it('reports a unique() value that another param spells, in any of its spellings, as a collision', () => {
    const title = [{ pointer: '/title', value: 'Daily' }];
    // The repro: a run-unique title that happened to equal the plain choice.
    expect(templatesCollide({ title: 'Daily', frequency: 'Daily' }, title)).toBe(true);
    // Spelled inside a plain value, at any depth, and as a number.
    expect(templatesCollide({ title: 'Daily', plan: { label: 'Daily digest' } }, title)).toBe(true);
    expect(templatesCollide({ id: '42', tags: [7, 42] }, [{ pointer: '/id', value: '42' }])).toBe(true);
    // A plain value that is the encoded form of the marked one, and the other way round: a URL
    // spells the plain choice `a b` as `a%20b`, which a marked `a%20b` would claim.
    expect(templatesCollide({ q: 'a b', path: '/x/a%20b' }, [{ pointer: '/q', value: 'a b' }])).toBe(true);
    expect(templatesCollide({ title: 'a%20b', choice: 'a b' }, [{ pointer: '/title', value: 'a%20b' }])).toBe(true);
    expect(templatesCollide({ title: 'a+b', choice: 'a b' }, [{ pointer: '/title', value: 'a+b' }])).toBe(true);
    expect(templatesCollide({ title: 'acme-co', name: 'Acme Co' }, [{ pointer: '/title', value: 'acme-co' }])).toBe(true);
    // A boolean flag spelled in a URL as `true`.
    expect(templatesCollide({ title: 'true', enabled: true }, [{ pointer: '/title', value: 'true' }])).toBe(true);
    expect(templatesCollide({ title: 'true', enabled: false, note: null }, [{ pointer: '/title', value: 'true' }])).toBe(false);
    // Two marked params with one spelling collide as before.
    expect(templatesCollide({ name: 'Acme', slug: 'Acme' }, [{ pointer: '/name', value: 'Acme' }, { pointer: '/slug', value: 'Acme' }])).toBe(true);
    // Distinct values do not, nor does a plain value spelled inside the marked one.
    expect(templatesCollide({ title: 'Cabin xyz', frequency: 'Daily' }, [{ pointer: '/title', value: 'Cabin xyz' }])).toBe(false);
    expect(templatesCollide({ label: 'Pine Way', street: 'Way' }, [{ pointer: '/label', value: 'Pine Way' }])).toBe(false);
    expect(templatesCollide({ title: 'Daily' }, title)).toBe(false);
    expect(templatesCollide(undefined, [])).toBe(false);
  });

  it('spells the form encoding as a form submission does, and skips the encodings of a value that has none', () => {
    expect(templateText("?q=Ada%27s+%28new%29+shop%7E%21", [{ pointer: '/q', value: "Ada's (new) shop~!" }])).toBe('?q={{param:/q|form}}');
    // An unpaired surrogate cannot be percent-encoded; the value itself still templates and staging does not throw.
    const odd = 'bad \ud800 value';
    expect(templateText(`typed ${odd}`, [{ pointer: '/v', value: odd }])).toBe('typed {{param:/v}}');
    expect(expandText('{{param:/v|uri}}', values([{ pointer: '/v', value: odd }]))).toBeUndefined();
  });

  it('templates the location paths too, in every spelling a URL gives the value, so a value in the URL follows the run', () => {
    const moved: ActionTrace = { ...trace('Acme & Co'), endPath: '/companies/Acme%20%26%20Co?search=Acme+%26+Co&name=Acme & Co' };
    const recorded = templateTrace(moved, name('Acme & Co'))!;
    expect(recorded.endPath).toBe('/companies/{{param:/name|uri}}?search={{param:/name|form}}&name={{param:/name}}');
    expect(expandTrace(recorded, name('Globex Inc'))?.endPath).toBe('/companies/Globex%20Inc?search=Globex+Inc&name=Globex Inc');
    // A value no encoding changes has one spelling and one placeholder.
    expect(templateText('/tags/vip?q=vip', [{ pointer: '/tag', value: 'vip' }])).toBe('/tags/{{param:/tag}}?q={{param:/tag}}');
  });

  it('spells a value as the slug an app derives for a record path, and fills it back the same way', () => {
    const templates = [{ pointer: '/name', value: 'E2E abc Company' }];
    expect(templateText('/companies/e2e-abc-company?q=E2E%20abc%20Company', templates)).toBe('/companies/{{param:/name|slug}}?q={{param:/name|uri}}');
    expect(expandText('/companies/{{param:/name|slug}}', values([{ pointer: '/name', value: "Ada's Shop & Co" }]))).toBe('/companies/ada-s-shop-co');
    // A value whose slug is empty has no slug spelling.
    expect(templateText('x -- y', [{ pointer: '/v', value: '--' }])).toBe('x {{param:/v}} y');
  });

  it('spells a multi-line value on one line, as the screen shows it, and fills it back the same way', () => {
    const templates = [{ pointer: '/address', value: 'Ada Lovelace\n12 Example Street\nE2E 1' }];
    expect(templateText('Saved: Ada Lovelace 12 Example Street E2E 1', templates)).toBe('Saved: {{param:/address|flat}}');
    expect(templateText('Ada Lovelace\n12 Example Street\nE2E 1', templates)).toBe('{{param:/address}}');
    // A textarea keeps `\r\n` as `\n`, so a value joined with `\r\n` shows on one line too.
    expect(templateText('Saved: Ada Lovelace 12 Example Street E2E 1', [{ pointer: '/address', value: 'Ada Lovelace\r\n12 Example Street\r\nE2E 1' }])).toBe('Saved: {{param:/address|flat}}');
    expect(expandText('Saved: {{param:/address|flat}}', values([{ pointer: '/address', value: ' Grace Hopper\n\n 7 Navy Way\tE2E 2 ' }]))).toBe('Saved: Grace Hopper 7 Navy Way E2E 2');
  });

  it('refuses a placeholder whose encoding it does not know', () => {
    expect(expandText('/x/{{param:/name|base64}}', values(name('Acme')))).toBeUndefined();
  });
});

describe('unique() values in text the recorder cut to its cap', () => {
  const name = (value: string): ParamTemplate[] => [{ pointer: '/company/name', value }];
  const row = (id: string, text: string): SemanticNode => ({ ref: { id, revision: 'r' }, role: 'row', name: text });
  const heading: SemanticNode = { ref: { id: 'h', revision: 'r' }, role: 'heading', name: 'Companies' };

  /** Records a step whose end anchor is `rowName`, as the recorder and staging would write it. */
  function recordRow(value: string, rowName: string): ActionTrace | undefined {
    const endAnchors = describeDelta(redactedNodes([heading]), redactedNodes([heading, row('r1', rowName)]), false).appeared;
    const recorded: ActionTrace = {
      actions: [
        { name: 'type', summary: `type "${value}" into textbox "Name"`, target: { role: 'textbox', name: 'Name' }, value },
        { name: 'tap', summary: bound(`tap row "${rowName}"`, 300), target: { role: 'row', name: bound(rowName, 300) } },
      ],
      executor: { name: 'test' },
      summary: 'created it',
      startPath: '/companies',
      endPath: '/companies',
      endAnchors,
    };
    return templateTrace(recorded, name(value));
  }

  /** The stored entry as the next run reads it back from the file store, filled with that run's value. */
  async function replayed(stored: ActionTrace, value: string): Promise<ActionTrace | undefined> {
    const directory = await mkdtemp(path.join(tmpdir(), 'e2e-trace-template-'));
    try {
      const store = new FileCacheStore({ directory, maxBytes: MAX_CACHE_WIRE_BYTES, writable: true });
      expect(await store.write('a'.repeat(64), stored)).toBeDefined();
      const read = await store.read('a'.repeat(64));
      expect(read.status).toBe('hit');
      return read.status === 'hit' ? expandTrace(read.entry.payload, name(value)) : undefined;
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }

  it('reads back an anchor the placeholder made longer than the cap, and matches the next run\'s row', async () => {
    const rowName = (value: string) => `${value} ${'Created by the onboarding import, plan Pro, 12 seats, region us-east, '.repeat(5).slice(0, 290)}`;
    expect(rowName('Acme 1733')).toHaveLength(300);
    const stored = recordRow('Acme 1733', rowName('Acme 1733'))!;
    expect(stored.endAnchors?.[0]?.name?.startsWith('{{param:/company/name}} Created')).toBe(true);

    const replay = (await replayed(stored, 'Acme 1734'))!;
    expect(replay.endAnchors).toEqual([{ role: 'row', name: rowName('Acme 1734') }]);
    const live = redactedNodes([heading, row('r2', rowName('Acme 1734'))]);
    expect(deltaMismatch(replay, live, redactedNodes([heading]))).toBeUndefined();
    // A longer value next run: the filled anchor is cut as the screen's text is.
    const longer = (await replayed(stored, 'Acme 17345'))!;
    expect(deltaMismatch(longer, redactedNodes([heading, row('r3', rowName('Acme 17345'))]), redactedNodes([heading]))).toBeUndefined();
  });

  it('templates a value the cap cut in two, so the next run\'s value matches', async () => {
    const filler = 'Created by the onboarding import, plan Pro, 12 seats, region us-east. '.repeat(4).slice(0, 280).trimEnd();
    const rowText = (value: string) => `${filler} ${value} more trailing text`;
    const stored = recordRow('E2E Company 1733000000', rowText('E2E Company 1733000000'))!;
    expect(stored.endAnchors?.[0]?.name).toBe(`${filler} {{param:/company/name}}…`);

    const replay = (await replayed(stored, 'E2E Company 1734000000'))!;
    const live = redactedNodes([heading, row('r2', rowText('E2E Company 1734000000'))]);
    expect(deltaMismatch(replay, live, redactedNodes([heading]))).toBeUndefined();
    // The recording run's partial value is gone: the old row does not stand in for the new one.
    expect(deltaMismatch(replay, redactedNodes([heading, row('r1', rowText('E2E Company 1733000000'))]), redactedNodes([heading]))).toBeDefined();
  });

  it('cuts a container key at its own cap, and leaves text that was not cut alone', () => {
    const within = (value: string) => `${'Imported row, plan Pro, region us-east, '.repeat(2).slice(0, 74)} ${value} trailing`;
    const cutWithin = (value: string) => bound(within(value), 80);
    const recorded: ActionTrace = {
      actions: [{ name: 'tap', summary: 'tap button "Delete"', target: { role: 'button', name: 'Delete', within: cutWithin('E2E 1733') } }],
      executor: { name: 'test' },
      summary: 'deleted it',
      startPath: '/companies',
    };
    const stored = templateTrace(recorded, name('E2E 1733'))!;
    expect(stored.actions[0]).toMatchObject({ target: { within: `${within('').slice(0, 75)}{{param:/company/name}}…` } });
    expect(expandTrace(stored, name('E2E 1734'))?.actions[0]).toMatchObject({ target: { within: cutWithin('E2E 1734') } });
    // Text the recorder never cut keeps a literal ellipsis literal.
    expect(templateText('Saving E…', name('E2E 1733'), 300)).toBe('Saving E…');
  });

  it('keeps a short tail that starts like the value literal, so the next run\'s row still matches', async () => {
    // The row spells the value whole at its start; the cut falls on a literal "A" later on.
    const rowText = (value: string) => `${value} ${'x'.repeat(279)} A trailing`;
    expect(bound(rowText('Acme Company 1733'), 300).endsWith(' A…')).toBe(true);
    const stored = recordRow('Acme Company 1733', rowText('Acme Company 1733'))!;
    expect(stored.endAnchors?.[0]?.name?.endsWith(' A…')).toBe(true);

    const replay = (await replayed(stored, 'Beta Company 1734'))!;
    const live = redactedNodes([heading, row('r2', rowText('Beta Company 1734'))]);
    expect(deltaMismatch(replay, live, redactedNodes([heading]))).toBeUndefined();
  });

  it('gives no slot to a cut two values start the same way', () => {
    const templates: ParamTemplate[] = [
      { pointer: '/a', value: 'Acme1733' },
      { pointer: '/b', value: 'Acme2733' },
    ];
    const text = bound(`${'x'.repeat(295)}Acme2733 trailing`, 300);
    expect(text.endsWith('Acme…')).toBe(true);
    expect(templateText(text, templates, 300)).toBe(text);
  });

  it('gives no slot to a cut whose end starts two values, even when one matches more of it', () => {
    const templates: ParamTemplate[] = [
      { pointer: '/a', value: 'xAcme1733' },
      { pointer: '/b', value: 'Acme2733' },
    ];
    const text = bound(`${'y'.repeat(294)}xAcme2733 trailing`, 300);
    expect(text.endsWith('xAcme…')).toBe(true);
    expect(templateText(text, templates, 300)).toBe(text);
  });

  it('gives no slot to a cut two encodings of one value share, since they may not agree next run', () => {
    // The plain value and its slug both start `user-17330`; next run's `USER-…` would only change the plain one.
    const templates: ParamTemplate[] = [{ pointer: '/email', value: 'user-1733000@Example.com' }];
    const text = bound(`${'y'.repeat(288)} user-1733000-example-com trailing`, 300);
    expect(text.endsWith(' user-17330…')).toBe(true);
    expect(templateText(text, templates, 300)).toBe(text);
  });

  it('gives no slot to a cut of a value that is its own slug, since next run\'s value may not be', () => {
    const templates: ParamTemplate[] = [{ pointer: '/user', value: 'user-1733000' }];
    const text = bound(`${'y'.repeat(289)} user-1733000 trailing`, 300);
    expect(text.endsWith(' user-1733…')).toBe(true);
    expect(templateText(text, templates, 300)).toBe(text);
  });

  it('does not refuse a recording over a verdict summary it keeps as recorded', () => {
    const recorded: ActionTrace = {
      actions: [{ name: 'tap', summary: 'tap button "Save"', target: { role: 'button', name: 'Save' } }],
      executor: { name: 'test' },
      // Templated, every letter would be a placeholder, far past what the store reads back.
      summary: 'a'.repeat(300),
      startPath: '/notes',
    };
    expect(templateTrace(recorded, name('a'))?.summary).toBe('a'.repeat(300));
  });

  it('keeps the recorder\'s cap on descriptor fields that never hold a slot', async () => {
    const directory = await mkdtemp(path.join(tmpdir(), 'e2e-trace-template-'));
    try {
      const store = new FileCacheStore({ directory, maxBytes: MAX_CACHE_WIRE_BYTES, writable: true });
      const entry = (field: 'name' | 'selector'): ActionTrace => ({
        actions: [{ name: 'tap', summary: 'tap button', target: { role: 'button', [field]: '{{param:/company/name}}'.repeat(20) } }],
        executor: { name: 'test' },
        summary: 'tapped it',
        startPath: '/companies',
      });
      expect(await store.write('a'.repeat(64), entry('name'))).toBeDefined();
      expect((await store.read('a'.repeat(64))).status).toBe('hit');
      expect(await store.write('b'.repeat(64), entry('selector'))).toBeDefined();
      expect((await store.read('b'.repeat(64))).status).toBe('invalid');
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('does not record a templated input longer than the store reads back', () => {
    const value = 'v-1733';
    const typed = `${value} ${'x'.repeat(4_080)}`;
    const recorded: ActionTrace = {
      actions: [{ name: 'type', summary: 'type into textbox "Notes"', target: { role: 'textbox', name: 'Notes' }, value: typed }],
      executor: { name: 'test' },
      summary: 'typed it',
      startPath: '/notes',
    };
    expect(templateTrace(recorded, name(value))).toBeUndefined();
  });
});
