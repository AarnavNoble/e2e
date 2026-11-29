/**
 * The page-side functions in `src/in-page/`, sent as source text the way
 * `devtools.ts` sends them, on real pages in an Electron window.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Deadline, type OperationContext } from '@e2e-dev/core/engine';
import { waitReady } from '../../src/actionability.ts';
import { DevTools } from '../../src/devtools.ts';
import { placeMasks, removeMasks } from '../../src/in-page/masks.ts';
import { activeUnder, queryAll, type NodeOps } from '../../src/in-page/node-ops.ts';
import type { AppWindow } from '../../src/windows.ts';
import { openTestWindow, type TestWindow } from './test-window.ts';

const devtools = new DevTools();
let window: TestWindow;

beforeAll(async () => {
  window = await openTestWindow();
});

afterAll(async () => {
  await window.close();
});

/** Runs one of `NodeOps` on a node, as the engine does. */
function run<K extends keyof NodeOps>(node: number, name: K, ...args: Parameters<NodeOps[K]>): Promise<ReturnType<NodeOps[K]>> {
  return devtools.callOn(window.page, node, name, ...args);
}

const element = (selector: string): Promise<number> => window.element(selector);

describe('nodeOp', () => {
  it('reads disabled as Chromium does: a fieldset disables its controls, aria-disabled the nearest wins', async () => {
    await window.setContent(`
      <fieldset disabled><button id="in-fieldset">A</button><legend><a href="#" id="link">L</a></legend></fieldset>
      <div aria-disabled="true"><span id="marked">M</span><div aria-disabled="false"><span id="unmarked">U</span></div></div>
      <button id="hidden" style="visibility:hidden">H</button>`);
    expect(await run(await element('#in-fieldset'), 'checkEnabled', true)).toEqual({ ok: false, reason: 'it is disabled' });
    expect(await run(await element('#in-fieldset'), 'checkEnabled', false)).toEqual({ ok: true });
    expect(await run(await element('#link'), 'checkEnabled', true)).toEqual({ ok: true });
    expect(await run(await element('#marked'), 'checkEnabled', true)).toEqual({ ok: false, reason: 'it is disabled' });
    expect(await run(await element('#unmarked'), 'checkEnabled', true)).toEqual({ ok: true });
    expect(await run(await element('#hidden'), 'checkEnabled', false)).toEqual({ ok: false, reason: 'it is not visible' });
  });

  it('finds an element inert through the slot it is shown in, and refuses a file input under an inert element', async () => {
    await window.setContent(`<span id="host"><select id="slotted"><option>A</option><option>B</option></select></span><div inert><input id="file" type="file"></div><input id="free" type="file"><script>
      document.getElementById('host').attachShadow({ mode: 'open' }).innerHTML = '<div inert><slot></slot></div>';
    </script>`);
    const inert = { ok: false, reason: 'it is inert (a modal or the app blocks it)' };
    expect(await run(await element('#slotted'), 'checkSelect', { label: 'B' })).toEqual(inert);
    expect(await run(await element('#file'), 'checkFileInput')).toEqual(inert);
    expect(await run(await element('#free'), 'checkFileInput')).toEqual({ ok: true });
  });

  it('hit-tests through a slot and a shadow host, and names the element that covers the point', async () => {
    await window.setContent(`
      <div id="host"><button id="slotted" style="width:100px;height:40px">S</button></div>
      <button id="covered" style="position:absolute;left:0;top:100px;width:100px;height:40px">C</button>
      <div id="cover" style="position:absolute;left:0;top:100px;width:100px;height:40px"></div>`);
    await window.inPage(() => {
      const root = document.querySelector('#host')!.attachShadow({ mode: 'open' });
      root.innerHTML = '<div><slot></slot></div>';
    });
    const slotted = await element('#slotted');
    const box = await window.box('#slotted');
    expect(await run(slotted, 'hitTest', box.x + 10, box.y + 10)).toEqual({ ok: true });
    expect(await run(await element('#covered'), 'hitTest', 10, 110)).toEqual({ ok: false, reason: 'another element (div#cover) would receive the click' });
  });

  it('takes a label over the field it names as a hit', async () => {
    await window.setContent(`<label for="field" style="display:block;width:100px;height:40px">Name</label><input id="field">`);
    expect(await run(await element('#field'), 'hitTest', 10, 10)).toEqual({ ok: true });
  });

  it('checks a field for editing and sets the value of an input that takes no typed text', async () => {
    await window.setContent(`<input id="text"><input id="ro" readonly><input id="date" type="date" value="2026-01-02"><input id="num" type="number"><div id="host" contenteditable="true">x</div><div id="plain">p</div>`);
    expect(await run(await element('#text'), 'checkEditable')).toEqual({ ok: true });
    expect(await run(await element('#ro'), 'checkEditable')).toEqual({ ok: false, reason: 'it is read-only' });
    expect(await run(await element('#host'), 'checkEditable')).toEqual({ ok: true });
    expect(await run(await element('#plain'), 'checkEditable')).toEqual({ ok: false, reason: 'it is not a text field' });
    expect(await run(await element('#text'), 'setValue', 'typed')).toBeNull();
    expect(await run(await element('#num'), 'setValue', 'abc')).toEqual({ ok: false, reason: 'the number input does not take "abc"' });
    // A malformed date is refused before the field loses what it held.
    expect(await run(await element('#date'), 'setValue', 'not a date')).toEqual({ ok: false, reason: 'the date input does not take "not a date"' });
    expect(await window.inputValue('#date')).toBe('2026-01-02');
    expect(await run(await element('#date'), 'setValue', '2026-03-04')).toEqual({ ok: true });
    expect(await window.inputValue('#date')).toBe('2026-03-04');
  });

  it('fills a range past its default bounds and an input of an unknown type, trimmed and in the case the input keeps', async () => {
    await window.setContent(`<input id="range" type="range" min="0" max="1000" step="50" value="100"><input id="odd" type="unknownkind"><input id="tint" type="color">`);
    expect(await run(await element('#range'), 'setValue', '750')).toEqual({ ok: true });
    expect(await window.inputValue('#range')).toBe('750');
    expect(await run(await element('#odd'), 'checkEditable')).toEqual({ ok: true });
    expect(await run(await element('#tint'), 'setValue', ' #FF8800 ')).toEqual({ ok: true });
    expect(await window.inputValue('#tint')).toBe('#ff8800');
  });

  it('fails a check on a node the document dropped, so the harness locates it again', async () => {
    await window.setContent(`<button id="gone">Gone</button>`);
    const gone = await element('#gone');
    await window.inPage(() => document.querySelector('#gone')!.remove());
    await expect(run(gone, 'checkEnabled', true)).rejects.toThrow(/Node is detached/);
  });

  it('says whether a file input takes several files, empties one, and tells a native radio and a file input', async () => {
    await window.setContent(`<input id="one" type="file"><input id="many" type="file" multiple><input id="radio" type="radio"><div id="aria" role="radio"></div><input id="box" type="checkbox">`);
    expect(await run(await element('#one'), 'takesFiles', 2)).toEqual({ ok: false, reason: 'the file input takes one file, not 2: it has no multiple attribute' });
    expect(await run(await element('#many'), 'takesFiles', 2)).toEqual({ ok: true });
    await run(await element('#one'), 'clearFiles');
    expect(await run(await element('#radio'), 'isNativeRadio')).toBe(true);
    // A custom radio's click may clear it: uncheck() tries.
    expect(await run(await element('#aria'), 'isNativeRadio')).toBe(false);
    expect(await run(await element('#box'), 'isNativeRadio')).toBe(false);
    expect(await run(await element('#one'), 'isFileInput')).toBe(true);
    expect(await run(await element('#box'), 'isFileInput')).toBe(false);
  });

  it('reads a checked state from the input or aria-checked on a role that has one, and null for none', async () => {
    await window.setContent(`<input id="box" type="checkbox" checked><div id="switch" role="switch" aria-checked="false"></div><button id="toggle" aria-pressed="true">T</button><div id="none"></div><div id="mixed" role="checkbox" aria-checked="mixed"></div>`);
    expect(await run(await element('#box'), 'readChecked')).toBe(true);
    expect(await run(await element('#switch'), 'readChecked')).toBe(false);
    // A toggle button's aria-pressed is not a checked state, as on the web.
    expect(await run(await element('#toggle'), 'readChecked')).toBeNull();
    expect(await run(await element('#none'), 'readChecked')).toBeNull();
    // A mixed checkbox is not checked, so check() clicks it.
    expect(await run(await element('#mixed'), 'readChecked')).toBe(false);
  });

  it('finds an option by label, then text, value, or index, and refuses a missing or disabled one', async () => {
    await window.setContent(`<select id="pick"><option value="a">Apple</option><option value="b" label="Banana">ignored</option><optgroup disabled><option value="c">Cherry</option></optgroup></select>`);
    const pick = await element('#pick');
    expect(await run(pick, 'checkSelect', { label: 'Banana' })).toEqual({ ok: true });
    expect(await run(pick, 'checkSelect', { label: 'Cherry' })).toEqual({ ok: false, reason: 'option "Cherry" is disabled' });
    expect(await run(pick, 'checkSelect', { label: 'Durian' })).toEqual({ ok: false, reason: 'no option matches {"label":"Durian"}; the options are "Apple", "Banana", "Cherry"' });
    expect(await run(pick, 'selectOption', { value: 'b' })).toEqual({ ok: true });
    expect(await window.inputValue('#pick')).toBe('b');
    expect(await run(pick, 'selectOption', { index: 0 })).toEqual({ ok: true });
    expect(await window.inputValue('#pick')).toBe('a');
  });

  it('clips a box by its own clip-path, by a circle of the default radius, and by nothing above the top layer', async () => {
    await window.setContent(`<!doctype html><body style="margin:0">
      <button id="self-clipped" style="width:10px;height:10px;clip-path:inset(100%)"></button>
      <div style="width:200px;height:200px;clip-path:circle()"><div id="in-circle" style="margin:50px;width:100px;height:100px"></div></div>
      <div style="width:200px;height:200px;clip-path:circle(at 100px 100px)"><div id="in-centred-circle" style="margin:50px;width:100px;height:100px"></div></div>
      <div style="width:20px;height:20px;overflow:hidden"><dialog id="modal" style="margin:0;top:100px;left:100px"><button id="in-modal" style="width:10px;height:10px"></button></dialog></div>`);
    await window.inPage(() => (document.querySelector('#modal') as HTMLDialogElement).showModal());
    expect(await run(await element('#self-clipped'), 'viewportIntersection')).toEqual({ intersects: false, ratio: 0 });
    expect(await run(await element('#in-circle'), 'viewportIntersection')).toEqual({ intersects: true, ratio: 1 });
    expect(await run(await element('#in-centred-circle'), 'viewportIntersection')).toEqual({ intersects: true, ratio: 1 });
    // A modal dialog is drawn in the top layer: the overflow: hidden box it sits in clips none of it.
    expect(await run(await element('#in-modal'), 'viewportIntersection')).toEqual({ intersects: true, ratio: 1 });
  });

  it('clips by content-visibility, and widens an overflow-clip-margin at the scale its box is drawn', async () => {
    await window.setContent(`<!doctype html><body style="margin:0">
      <div style="height:40px;overflow:hidden;content-visibility:auto"><button id="fixed-below" style="position:fixed;top:90px;left:0;width:10px;height:10px"></button></div>
      <div style="width:100px;height:100px;overflow:clip;overflow-clip-margin:20px;transform:scale(2);transform-origin:0 0"><div id="in-scaled-margin" style="margin-left:106px;width:4px;height:4px"></div></div>`);
    // content-visibility contains its box, so it holds the fixed button, and its overflow clips it.
    expect(await run(await element('#fixed-below'), 'viewportIntersection')).toEqual({ intersects: false, ratio: 0 });
    // The 20px margin is 40px on screen at scale 2: the child drawn 12px past the 200px edge is in it.
    expect(await run(await element('#in-scaled-margin'), 'viewportIntersection')).toEqual({ intersects: true, ratio: 1 });
    // A margin from the content box clips the padding: a child moved into it is out of view.
    await window.setContent(`<!doctype html><body style="margin:0"><div style="width:40px;height:40px;padding:20px;overflow:clip;overflow-clip-margin:content-box 0px"><div id="in-padding" style="margin-left:-20px;width:10px;height:10px"></div></div>`);
    expect(await run(await element('#in-padding'), 'viewportIntersection')).toEqual({ intersects: false, ratio: 0 });
    // The margin widens paint containment too, but not a scroller, and not an overflow: clip on one axis alone.
    await window.setContent(`<!doctype html><body style="margin:0"><div style="width:40px;height:40px;contain:paint;overflow-clip-margin:50px"><div id="in-paint-margin" style="margin-left:60px;width:10px;height:10px"></div></div><div style="width:40px;height:40px;contain:paint;overflow:hidden;overflow-clip-margin:50px"><div id="past-scroller" style="margin-left:60px;width:10px;height:10px"></div></div><div style="width:40px;height:40px;overflow-x:clip;overflow-clip-margin:50px"><div id="past-one-axis" style="margin-left:60px;width:10px;height:10px"></div></div>`);
    expect(await run(await element('#in-paint-margin'), 'viewportIntersection')).toEqual({ intersects: true, ratio: 1 });
    expect(await run(await element('#past-scroller'), 'viewportIntersection')).toEqual({ intersects: false, ratio: 0 });
    expect(await run(await element('#past-one-axis'), 'viewportIntersection')).toEqual({ intersects: false, ratio: 0 });
    // A visually hidden box (clip: rect(0 0 0 0)) shows nothing of itself or what it holds.
    await window.setContent(`<!doctype html><body style="margin:0"><span style="position:absolute;width:20px;height:20px;overflow:hidden;clip:rect(0 0 0 0)"><button id="sr-only" style="width:10px;height:10px"></button></span><button id="self-hidden" style="position:absolute;top:40px;width:10px;height:10px;clip:rect(0,0,0,0)"></button>`);
    expect(await run(await element('#sr-only'), 'viewportIntersection')).toEqual({ intersects: false, ratio: 0 });
    expect(await run(await element('#self-hidden'), 'viewportIntersection')).toEqual({ intersects: false, ratio: 0 });
    // A circle scaled only vertically is drawn as an ellipse, and a clip rectangle at its box's scale.
    await window.setContent(`<!doctype html><body style="margin:0"><div style="width:100px;height:40px;transform:scaleY(2);transform-origin:0 0;clip-path:circle(20px at 50px 20px)"><div id="in-tall-circle" style="margin-left:48px;margin-top:33px;width:4px;height:4px"></div></div><div style="position:absolute;top:200px;width:40px;height:40px;transform:scale(2);transform-origin:0 0;clip:rect(0,20px,20px,0)"><div id="in-scaled-clip" style="margin:12px;width:6px;height:6px"></div></div>`);
    expect(await run(await element('#in-tall-circle'), 'viewportIntersection')).toEqual({ intersects: true, ratio: 1 });
    expect(await run(await element('#in-scaled-clip'), 'viewportIntersection')).toEqual({ intersects: true, ratio: 1 });
    // circle()'s closest-side radius is of the box before it is scaled: 100x40 gives 20px, drawn 20px wide under scaleY(2).
    await window.setContent(`<!doctype html><body style="margin:0"><div style="width:100px;height:40px;transform:scaleY(2);transform-origin:0 0;clip-path:circle()"><div id="beyond-radius" style="margin-left:78px;margin-top:18px;width:4px;height:4px"></div></div><div style="position:absolute;top:100px;width:100px;height:100px;transform:scaleY(0.2);transform-origin:0 0;clip-path:circle()"><div id="in-flat-circle" style="margin-left:40px;margin-top:40px;width:20px;height:20px"></div></div>`);
    expect(await run(await element('#beyond-radius'), 'viewportIntersection')).toEqual({ intersects: false, ratio: 0 });
    expect(await run(await element('#in-flat-circle'), 'viewportIntersection')).toEqual({ intersects: true, ratio: 1 });
    // A centre outside the box is still its distance from each side: closest-side is 20px from -20px, not -20px.
    await window.setContent(`<!doctype html><body style="margin:0"><div style="margin:50px;width:100px;height:100px;display:flow-root;clip-path:circle(at -20px 50px)"><div id="in-outside-circle" style="margin-left:-25px;margin-top:45px;width:10px;height:10px"></div></div>`);
    expect(await run(await element('#in-outside-circle'), 'viewportIntersection')).toEqual({ intersects: true, ratio: 1 });
    // A geometry box after the shape names the box it is measured against: inset(0) content-box clips the padding.
    await window.setContent(`<!doctype html><body style="margin:0"><div style="width:40px;height:40px;padding:20px;clip-path:inset(0) content-box"><div id="in-clipped-padding" style="margin-left:-20px;width:10px;height:10px"></div><div id="in-content" style="width:10px;height:10px"></div></div><div style="margin:20px;width:40px;height:40px;clip-path:inset(0) margin-box"><div id="in-margin-box" style="margin-left:-15px;width:10px;height:10px"></div></div>`);
    expect(await run(await element('#in-clipped-padding'), 'viewportIntersection')).toEqual({ intersects: false, ratio: 0 });
    expect(await run(await element('#in-content'), 'viewportIntersection')).toEqual({ intersects: true, ratio: 1 });
    expect(await run(await element('#in-margin-box'), 'viewportIntersection')).toEqual({ intersects: true, ratio: 1 });
    // A clip-path inset in pixels is scaled with its box: 10px is 20px on screen at scale 2.
    await window.setContent(`<!doctype html><body style="margin:0"><div style="width:100px;height:20px;transform:scale(2);transform-origin:0 0;clip-path:inset(0 0 0 10px)"><div id="under-inset" style="margin-left:6px;width:3px;height:3px"></div></div>`);
    expect(await run(await element('#under-inset'), 'viewportIntersection')).toEqual({ intersects: false, ratio: 0 });
  });

  it('clips by the body when the root element has an overflow of its own, which keeps the body\'s from being the window\'s', async () => {
    // In standards mode: a quirks-mode body reports the window's height as its own.
    await window.setContent(`<!doctype html><html style="overflow:auto"><body style="margin:0;height:20px;overflow:hidden"><div style="height:40px"></div><div id="under-body" style="width:10px;height:10px"></div></body></html>`);
    expect(await run(await element('#under-body'), 'viewportIntersection')).toEqual({ intersects: false, ratio: 0 });
    await window.setContent(`<!doctype html><body style="margin:0;height:20px;overflow:hidden"><div style="height:40px"></div><div id="in-window" style="width:10px;height:10px"></div></body>`);
    // With the root's overflow visible, the body's is the window's: the box is in the window.
    expect(await run(await element('#in-window'), 'viewportIntersection')).toEqual({ intersects: true, ratio: 1 });
    // Containment on the body or the root element keeps the body's overflow its own, and paint containment clips.
    await window.setContent(`<!doctype html><body style="margin:0;height:20px;contain:paint"><div style="height:40px"></div><div id="under-contained-body" style="width:10px;height:10px"></div></body>`);
    expect(await run(await element('#under-contained-body'), 'viewportIntersection')).toEqual({ intersects: false, ratio: 0 });
    await window.setContent(`<!doctype html><html style="contain:style"><body style="margin:0;height:20px;overflow:hidden"><div style="height:40px"></div><div id="under-body-of-contained-root" style="width:10px;height:10px"></div></body></html>`);
    expect(await run(await element('#under-body-of-contained-root'), 'viewportIntersection')).toEqual({ intersects: false, ratio: 0 });
  });

  it('follows focus through open shadow roots, and stops at a closed one', async () => {
    await window.setContent(`<div id="open"></div><div id="closed"></div>`);
    await window.inPage(() => {
      const open = document.querySelector('#open')!.attachShadow({ mode: 'open' });
      open.innerHTML = '<input id="inner">';
      (open.querySelector('#inner') as HTMLInputElement).focus();
    });
    const focused = (): Promise<string> => window.inPage((source: string) => (new Function(`return (${source})`)() as typeof activeUnder)(document)?.id ?? '', activeUnder.toString());
    expect(await focused()).toBe('inner');
    await window.inPage(() => {
      const closed = document.querySelector('#closed')!.attachShadow({ mode: 'closed' });
      closed.innerHTML = '<input>';
      closed.querySelector('input')!.focus();
    });
    expect(await focused()).toBe('closed');
  });

  it('points a checkbox with no box at the label that draws it, and takes a click inside that label', async () => {
    await window.setContent(`<label id="label" style="display:block;margin:40px"><input id="drawn" type="checkbox" style="position:absolute;width:0;height:0;margin:0;border:0;padding:0"> <span id="words">Drawn</span> <a id="link" href="#">terms</a></label><input id="plain" type="checkbox"><button id="other">Other</button>`);
    const drawn = await element('#drawn');
    const point = await run(drawn, 'labelPoint');
    const label = await window.box('#label');
    expect(point).toEqual({ x: Math.round(label.x + label.width / 2), y: Math.round(label.y + label.height / 2) });
    expect(await run(await element('#plain'), 'labelPoint')).toBeNull();
    expect(await run(await element('#other'), 'labelPoint')).toBeNull();
    const centre = async (selector: string): Promise<[number, number]> => {
      const box = await window.box(selector);
      return [Math.round(box.x + box.width / 2), Math.round(box.y + box.height / 2)];
    };
    expect(await run(drawn, 'hitTest', ...(await centre('#words')))).toEqual({ ok: true });
    // A click on a link inside the label follows the link, not the label.
    expect(await run(drawn, 'hitTest', ...(await centre('#link')))).toEqual({ ok: false, reason: 'another element (a#link) would receive the click' });
  });

  it('tells focus taken from focus moved away and from focus never taken', async () => {
    await window.setContent(`<input id="field"><div id="plain">Plain</div><input id="hands-off"><input id="elsewhere">`);
    await window.inPage(() => document.querySelector('#hands-off')!.addEventListener('focus', () => (document.querySelector('#elsewhere') as HTMLInputElement).focus()));
    expect(await run(await element('#field'), 'focus')).toBe('held');
    expect(await run(await element('#plain'), 'focus')).toBe('none');
    expect(await run(await element('#hands-off'), 'focus')).toBe('moved');
  });

  it('counts focus a composite hands to a part of itself as held', async () => {
    await window.setContent(`<div id="row" tabindex="0"><input id="editor"></div>`);
    await window.inPage(() => document.querySelector('#row')!.addEventListener('focus', () => (document.querySelector('#editor') as HTMLInputElement).focus()));
    expect(await run(await element('#row'), 'focus')).toBe('held');
    expect(await window.inPage(() => document.activeElement?.id)).toBe('editor');
  });

  it('points at the value an option has when a label names none', async () => {
    await window.setContent(`<select id="kind"><option value="work">Work</option></select>`);
    expect(await run(await element('#kind'), 'checkSelect', { label: 'work' })).toEqual({ ok: false, reason: 'no option matches {"label":"work"}; the options are "Work"; an option has the value "work": pass { value: "work" }' });
  });

  it('says which focused elements take typed text', async () => {
    await window.setContent(`<input id="text"><input id="box" type="checkbox"><textarea id="ro" readonly></textarea><div id="host" contenteditable="true"></div><ul id="list" role="listbox" tabindex="0"></ul><button id="button">B</button>`);
    expect(await run(await element('#text'), 'takesText')).toBe(true);
    expect(await run(await element('#box'), 'takesText')).toBe(false);
    expect(await run(await element('#ro'), 'takesText')).toBe(false);
    expect(await run(await element('#host'), 'takesText')).toBe(true);
    // A listbox takes typed keys as typeahead; a button would take a space as a click.
    expect(await run(await element('#list'), 'takesText')).toBe(true);
    expect(await run(await element('#button'), 'takesText')).toBe(false);
  });

  it('lets a focusable element with key handlers of its own take keys, as a canvas editor does, and not the page or a link', async () => {
    await window.setContent(`<canvas id="canvas" tabindex="0"></canvas><div id="widget" tabindex="0"></div><a id="link" href="#x">L</a><svg><a id="svg-link" href="#y"><text y="10">S</text></a></svg><select id="pick"><option>A</option></select>`);
    expect(await run(await element('#canvas'), 'takesText')).toBe(true);
    expect(await run(await element('#widget'), 'takesText')).toBe(true);
    expect(await run(await element('#link'), 'takesText')).toBe(false);
    expect(await run(await element('#svg-link'), 'takesText')).toBe(false);
    expect(await run(await element('#pick'), 'takesText')).toBe(false);
    expect(await run(await element('body'), 'takesText')).toBe(false);
  });
});

describe('queryAll', () => {
  it('matches in the document and in every open shadow root, one root at a time', async () => {
    await window.setContent(`<p class="hit">1</p><div id="host"></div>`);
    await window.inPage(() => {
      const root = document.querySelector('#host')!.attachShadow({ mode: 'open' });
      root.innerHTML = '<p class="hit">2</p><div id="nested"></div>';
      root.querySelector('#nested')!.attachShadow({ mode: 'open' }).innerHTML = '<p class="hit">3</p>';
      document.body.appendChild(document.createElement('div')).attachShadow({ mode: 'closed' }).innerHTML = '<p class="hit">hidden</p>';
    });
    const texts = await window.inPage((source: string) => (new Function(`return (${source})`)() as typeof queryAll)('.hit').map((found) => found.textContent), queryAll.toString());
    expect(texts).toEqual(['1', '2', '3']);
    // A selector that crosses a root matches nothing: each root is matched on its own.
    const crossing = await window.inPage((source: string) => (new Function(`return (${source})`)() as typeof queryAll)('#host .hit').length, queryAll.toString());
    expect(crossing).toBe(0);
  });

  it('reads computed styles, and how much of a box its scrollers and the window leave in view', async () => {
    await window.setContent(`
      <body style="margin:0">
      <p id="styled" style="color:rgb(255, 0, 0);font-weight:700">S</p>
      <div style="width:100px;height:100px;overflow:hidden;position:relative">
        <div id="half" style="width:100px;height:100px;margin-top:50px"></div>
        <div id="scrolled-out" style="width:100px;height:50px;margin-top:500px"></div>
        <div id="fixed" style="position:fixed;left:0;top:0;width:10px;height:10px"></div>
      </div>
      <div style="width:40px;height:40px;overflow:hidden;transform:translateX(0)">
        <div id="held-fixed" style="position:fixed;left:60px;top:0;width:10px;height:10px"></div>
      </div>
      <div style="width:40px;height:40px;overflow:hidden;translate:0px">
        <div id="translated-fixed" style="position:fixed;left:60px;top:0;width:10px;height:10px"></div>
      </div>
      <div style="width:50px;height:50px;overflow:hidden;transform:scale(2);transform-origin:0 0">
        <div id="scaled" style="margin-left:30px;width:10px;height:10px"></div>
      </div>
      <div style="width:40px;height:40px;contain:paint">
        <div id="painted-out" style="margin-left:60px;width:10px;height:10px"></div>
      </div>
      <div id="slot-host"><div id="slotted" style="margin-left:60px;width:10px;height:10px"></div></div>
      <span style="overflow:hidden"><button id="inline-wrapped" style="width:10px;height:10px"></button></span>
      <div style="clip-path:inset(100% 0 0 0)"><div id="clip-pathed" style="width:10px;height:10px"></div></div>
      <div style="height:20px;clip-path:inset(calc(100% - 1px) 0 0)"><div id="calc-clipped" style="width:10px;height:10px"></div></div>
      <div style="clip-path:circle(0)"><div id="circled" style="width:10px;height:10px"></div></div>
      <div style="width:100px;height:20px;clip-path:polygon(0 0, 20% 0, 20% 100%)"><div id="polygon-out" style="margin-left:50px;width:10px;height:10px"></div><div id="polygon-in" style="width:10px;height:10px"></div></div>
      <div style="width:100px;height:100px;clip-path:ellipse(10% 10% at 0 0)"><div id="ellipse-in" style="width:10px;height:10px"></div></div>
      <div style="width:40px;height:40px;overflow:clip;overflow-clip-margin:50px"><div id="in-margin" style="margin-left:60px;width:10px;height:10px"></div></div>
      <div id="below" style="margin-top:5000px;width:10px;height:10px"></div>
      <span id="boxless" style="display:none">N</span>`);
    expect(await run(await element('#styled'), 'readStyle', ['color', 'font-weight'])).toEqual({ color: 'rgb(255, 0, 0)', 'font-weight': '700' });
    expect(await run(await element('#half'), 'viewportIntersection')).toEqual({ intersects: true, ratio: 0.5 });
    expect(await run(await element('#scrolled-out'), 'viewportIntersection')).toEqual({ intersects: false, ratio: 0 });
    // A fixed box is the window's to clip, whatever scroller it sits in.
    expect(await run(await element('#fixed'), 'viewportIntersection')).toEqual({ intersects: true, ratio: 1 });
    // A transform makes its element the fixed box's container, as a positioned one is an absolute box's: it clips it.
    expect(await run(await element('#held-fixed'), 'viewportIntersection')).toEqual({ intersects: false, ratio: 0 });
    expect(await run(await element('#translated-fixed'), 'viewportIntersection')).toEqual({ intersects: false, ratio: 0 });
    // A scaled scroller clips at the scale it is drawn at: 30px in, scaled to 60px, is inside its 100px.
    expect(await run(await element('#scaled'), 'viewportIntersection')).toEqual({ intersects: true, ratio: 1 });
    // Paint containment clips as overflow does.
    expect(await run(await element('#painted-out'), 'viewportIntersection')).toEqual({ intersects: false, ratio: 0 });
    // A slotted element is clipped by the scroller its slot sits in, in the host's shadow tree.
    await window.inPage(() => {
      document.querySelector('#slot-host')!.attachShadow({ mode: 'open' }).innerHTML = '<div style="width:40px;height:40px;overflow:hidden"><slot></slot></div>';
    });
    expect(await run(await element('#slotted'), 'viewportIntersection')).toEqual({ intersects: false, ratio: 0 });
    // An inline box clips nothing, whatever its overflow; an ancestor's clip-path inset clips what it holds.
    expect(await run(await element('#inline-wrapped'), 'viewportIntersection')).toEqual({ intersects: true, ratio: 1 });
    expect(await run(await element('#clip-pathed'), 'viewportIntersection')).toEqual({ intersects: false, ratio: 0 });
    expect(await run(await element('#calc-clipped'), 'viewportIntersection')).toEqual({ intersects: false, ratio: 0 });
    expect(await run(await element('#circled'), 'viewportIntersection')).toEqual({ intersects: false, ratio: 0 });
    // A polygon or an ellipse clips by its bounds.
    expect(await run(await element('#polygon-out'), 'viewportIntersection')).toEqual({ intersects: false, ratio: 0 });
    expect(await run(await element('#polygon-in'), 'viewportIntersection')).toEqual({ intersects: true, ratio: 1 });
    expect(await run(await element('#ellipse-in'), 'viewportIntersection')).toEqual({ intersects: true, ratio: 1 });
    // overflow: clip draws up to its overflow-clip-margin past its edge.
    expect(await run(await element('#in-margin'), 'viewportIntersection')).toEqual({ intersects: true, ratio: 1 });
    expect(await run(await element('#below'), 'viewportIntersection')).toEqual({ intersects: false, ratio: 0 });
    expect(await run(await element('#boxless'), 'viewportIntersection')).toEqual({ intersects: false, ratio: 0 });
  });
});

describe('waitReady', () => {
  const INERT = /it is inert \(a modal or the app blocks it\)/;
  const SELECT = (id: string): string => `<select id="${id}"><option>A</option><option>B</option></select>`;
  /** `'ready'`, or the error `waitReady` gave up with. */
  const ready = async (selector: string, ...[check, ...args]: Parameters<typeof waitReady> extends [unknown, ...infer Rest] ? Rest : never): Promise<unknown> => {
    const operation = { signal: new AbortController().signal, timeoutMs: 300, runId: 'run', attemptId: 'attempt', origin: 'test' } as OperationContext;
    const target = { devtools, window: { page: window.page } as AppWindow, backendNodeId: await element(selector), operation, deadline: new Deadline(300) };
    return await waitReady(target, check, ...args).then(() => 'ready', (error: unknown) => error);
  };
  const selects = (selector: string): Promise<unknown> => ready(selector, 'checkSelect', { label: 'B' });
  const showModals = (ids: readonly string[]): Promise<void> => window.inPage((shown) => shown.forEach((id) => (document.getElementById(id) as HTMLDialogElement).showModal()), ids);

  it('refuses a control outside an open modal dialog, a file input too, and not one inside it', async () => {
    await window.setContent(`<input id="file" type="file"><dialog id="modal"><input id="inside"></dialog>`);
    expect(await ready('#file', 'checkFileInput')).toBe('ready');
    await showModals(['modal']);
    expect(await ready('#file', 'checkFileInput')).toMatchObject({ message: expect.stringMatching(INERT) });
    expect(await ready('#inside', 'checkEditable')).toBe('ready');
  });

  it('takes a modal dialog in a shadow root as open, and a modal under an inert element as out of its reach, as Chromium does', async () => {
    await window.setContent(`<input id="file" type="file"><span id="host"></span><div inert><dialog id="nested"><input id="free"></dialog></div><script>
      document.getElementById('host').attachShadow({ mode: 'open' }).innerHTML = '<dialog><p>Shadow modal</p></dialog>';
    </script>`);
    await window.inPage(() => (document.getElementById('host')!.shadowRoot!.querySelector('dialog') as HTMLDialogElement).showModal());
    expect(await ready('#file', 'checkFileInput')).toMatchObject({ message: expect.stringMatching(INERT) });
    await window.inPage(() => (document.getElementById('host')!.shadowRoot!.querySelector('dialog') as HTMLDialogElement).close());
    await showModals(['nested']);
    // What Chromium says: the input inside the modal takes focus.
    expect(await window.inPage(() => {
      document.getElementById('free')!.focus();
      return document.activeElement?.id;
    })).toBe('free');
    expect(await ready('#free', 'checkEditable')).toBe('ready');
  });

  it('takes an open modal dialog that is inert itself as inert, with its controls', async () => {
    await window.setContent(`<dialog id="modal" inert>${SELECT('pick')}<input id="file" type="file"></dialog>`);
    await showModals(['modal']);
    expect(await run(await element('#pick'), 'checkSelect', { label: 'B' })).toEqual({ ok: false, reason: 'it is inert (a modal or the app blocks it)' });
    expect(await run(await element('#file'), 'checkFileInput')).toEqual({ ok: false, reason: 'it is inert (a modal or the app blocks it)' });
    expect(await selects('#pick')).toMatchObject({ message: expect.stringMatching(INERT) });
  });

  it('takes the controls of a modal dialog another one covers as inert, centred over it or not, and the top one\'s as free', async () => {
    for (const placed of ['', 'margin:0;left:0;top:0']) {
      await window.setContent(`<dialog id="lower" style="width:300px;height:200px">${SELECT('under')}</dialog><dialog id="upper" style="${placed}">${SELECT('over')}</dialog>`);
      await showModals(['lower', 'upper']);
      expect(await selects('#under')).toMatchObject({ message: expect.stringMatching(INERT) });
      expect(await selects('#over')).toBe('ready');
      // Closed, the top one leaves the one under it free again.
      await window.inPage(() => (document.getElementById('upper') as HTMLDialogElement).close());
      expect(await selects('#under')).toBe('ready');
    }
  });

  it('reads which modal dialog is on top from Chromium, where a hit test at a dialog\'s centre would not tell', async () => {
    // The top one lets clicks through its centre, as a full-screen positioner around a panel does.
    await window.setContent(`<dialog id="lower" style="width:300px;height:200px">${SELECT('under')}</dialog><dialog id="upper" style="pointer-events:none;width:400px;height:300px;border:0;padding:0;background:transparent"><div style="pointer-events:auto;height:40px">${SELECT('over')}</div></dialog>`);
    await showModals(['lower', 'upper']);
    expect(await selects('#over')).toBe('ready');
    expect(await selects('#under')).toMatchObject({ message: expect.stringMatching(INERT) });
    // The lower one is off screen, with no point to hit.
    await window.setContent(`<dialog id="lower" style="margin:0;top:-500px;height:100px">${SELECT('under')}</dialog><dialog id="upper">${SELECT('over')}</dialog>`);
    await showModals(['lower', 'upper']);
    expect(await selects('#under')).toMatchObject({ message: expect.stringMatching(INERT) });
    // The top one opens from a component inside the lower one, so a hit at the lower one's centre lands in it.
    await window.setContent(`<dialog id="lower">${SELECT('under')}<span id="host"></span></dialog><script>
      document.getElementById('host').attachShadow({ mode: 'open' }).innerHTML = '<dialog><p>Inner modal</p></dialog>';
    </script>`);
    await showModals(['lower']);
    await window.inPage(() => (document.getElementById('host')!.shadowRoot!.querySelector('dialog') as HTMLDialogElement).showModal());
    expect(await selects('#under')).toMatchObject({ message: expect.stringMatching(INERT) });
  });

  it('refuses a control a closed shadow root makes inert, by a modal dialog or an inert slot, which no page-side walk reaches', async () => {
    await window.setContent(`${SELECT('background')}<span id="host"></span><span id="component">${SELECT('slotted')}</span><script>
      const root = document.getElementById('host').attachShadow({ mode: 'closed' });
      root.innerHTML = '<dialog><p>Closed modal</p></dialog>';
      globalThis.openClosedModal = () => root.querySelector('dialog').showModal();
      document.getElementById('component').attachShadow({ mode: 'closed' }).innerHTML = '<div inert><slot></slot></div>';
    </script>`);
    expect(await selects('#slotted')).toMatchObject({ message: expect.stringMatching(INERT) });
    expect(await selects('#background')).toBe('ready');
    await window.inPage(() => (globalThis as unknown as { openClosedModal: () => void }).openClosedModal());
    expect(await selects('#background')).toMatchObject({ message: expect.stringMatching(INERT) });
  });
});

describe('masks', () => {
  it('leaves an animation the app paused paused, and plays an endless one again after the capture', async () => {
    await window.setContent(`<div id="paused"></div><div id="running"></div><script>
      for (const id of ['paused', 'running']) document.getElementById(id).animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1000, iterations: Infinity });
      document.getElementById('paused').getAnimations()[0].pause();
    </script>`);
    await window.page.evaluate(placeMasks, 'input[type=password i]');
    await window.page.evaluate(removeMasks, 'input[type=password i]');
    expect(await window.inPage(() => ['paused', 'running'].map((id) => document.getElementById(id)!.getAnimations()[0]?.playState))).toEqual(['paused', 'running']);
  });
});
