/**
 * Trusted input over `Input.*`: a keyboard and a mouse for one page, sharing
 * what `electron.keyboard.down` and `electron.mouse.down` hold across the
 * app's windows while keeping a gesture's own chords and presses on its page.
 */

import type { Session } from './connection.ts';
import { KEY_LAYOUT, MAC_EDITING_COMMANDS, type KeyDescription } from './keys.ts';

type Modifier = 'Alt' | 'Control' | 'Meta' | 'Shift';
export type MouseButton = 'left' | 'right' | 'middle';

const MODIFIERS: readonly Modifier[] = ['Alt', 'Control', 'Meta', 'Shift'];
const KEYPAD_LOCATION = 3;
const IS_MAC = process.platform === 'darwin';

/** The page input is sent to. */
export interface InputTarget {
  /** The session of the page's target. */
  readonly session: Session;
}

function isModifier(key: string): key is Modifier {
  return (MODIFIERS as readonly string[]).includes(key);
}

/** The `Input.*` modifiers bit mask. */
function modifiersMask(modifiers: ReadonlySet<Modifier>): number {
  return (modifiers.has('Alt') ? 1 : 0) | (modifiers.has('Control') ? 2 : 0) | (modifiers.has('Meta') ? 4 : 0) | (modifiers.has('Shift') ? 8 : 0);
}

/** The `Input.dispatchMouseEvent` buttons bit mask. */
function buttonsMask(buttons: ReadonlySet<MouseButton>): number {
  return (buttons.has('left') ? 1 : 0) | (buttons.has('right') ? 2 : 0) | (buttons.has('middle') ? 4 : 0);
}

/** `ControlOrMeta` is Meta on macOS and Control elsewhere. */
function platformKey(key: string): string {
  return key === 'ControlOrMeta' ? (IS_MAC ? 'Meta' : 'Control') : key;
}

/** Whether the keyboard has a key by this name: a key code (`Enter`, `Space`) or a character of the US layout. */
export function hasKey(key: string): boolean {
  return KEY_LAYOUT.has(platformKey(key));
}

/** Records `target` at its current reset generation in `map.get(key)`. */
function addOwner<K>(map: Map<K, Map<InputTarget, number>>, key: K, target: InputTarget, generation: number): void {
  const existing = map.get(key);
  if (existing !== undefined) existing.set(target, generation);
  else map.set(key, new Map([[target, generation]]));
}

/** Removes `target` from `map.get(key)`, deleting the key once no owner remains. */
function removeOwner<K>(map: Map<K, Map<InputTarget, number>>, key: K, target: InputTarget): void {
  const owners = map.get(key);
  owners?.delete(target);
  if (owners?.size === 0) map.delete(key);
}

/** Restores owners that have not closed or crashed since they pressed `key`, unless a newer `up` ran. */
function restoreOwners<K>(
  map: Map<K, Map<InputTarget, number>>,
  key: K,
  owners: ReadonlyMap<InputTarget, number> | undefined,
  failedTarget: InputTarget,
  generations: WeakMap<InputTarget, number>,
): void {
  if (owners === undefined) return;
  for (const [owner, generation] of owners) {
    if (owner !== failedTarget && (generations.get(owner) ?? 0) === generation && map.get(key)?.has(owner) !== true) {
      addOwner(map, key, owner, generation);
    }
  }
}

/** Keys and mouse buttons `electron.keyboard.down` and `electron.mouse.down` hold across an app's windows. */
export class HeldInput {
  epoch = 0;
  readonly generations = new WeakMap<InputTarget, number>();
  readonly modifierReleases = new Map<Modifier, number>();
  readonly keyReleases = new Map<string, number>();
  readonly buttonReleases = new Map<MouseButton, number>();
  readonly modifiers = new Map<Modifier, Map<InputTarget, number>>();
  readonly keys = new Map<string, Map<InputTarget, number>>();
  readonly buttons = new Map<MouseButton, Map<InputTarget, number>>();
  lastButton: MouseButton | 'none' = 'none';

  /** The current lifecycle generation of `target`, bumped when `target` closes or crashes. */
  generation(target: InputTarget): number {
    return this.generations.get(target) ?? 0;
  }

  /** Marks `target`'s earlier holds stale once `target` closes or crashes. */
  bumpGeneration(target: InputTarget): void {
    this.generations.set(target, this.generation(target) + 1);
  }
}

export class Keyboard {
  private readonly localModifiers = new Set<Modifier>();
  private readonly localKeys = new Set<string>();
  private readonly pinnedModifiers = new Set<Modifier>();
  constructor(
    private readonly target: InputTarget,
    private readonly shared = new HeldInput(),
  ) {}

  /** The modifiers held now, across the app and by an in-flight gesture on this page. */
  modifiers(): ReadonlySet<Modifier> {
    return new Set<Modifier>([...this.shared.modifiers.keys(), ...this.localModifiers, ...this.pinnedModifiers]);
  }

  /** Whether a modifier is held now, by any name it is pressed by (`ControlOrMeta` too). */
  holds(modifier: string): boolean {
    const key = platformKey(modifier);
    return isModifier(key) && this.modifiers().has(key);
  }

  /** Keeps an already-held modifier active on this page for the duration of a chord, even if another window closes. */
  pinModifier(modifier: string): void {
    const key = platformKey(modifier);
    if (isModifier(key)) this.pinnedModifiers.add(key);
  }

  /** Releases the chord pin placed by `pinModifier`. */
  unpinModifier(modifier: string): void {
    const key = platformKey(modifier);
    if (isModifier(key)) this.pinnedModifiers.delete(key);
  }

  /** Forgets the keys held on this page once it closes or its renderer crashes. */
  reset(): void {
    this.localModifiers.clear();
    this.localKeys.clear();
    this.pinnedModifiers.clear();
    this.shared.bumpGeneration(this.target);
    for (const modifier of this.shared.modifiers.keys()) removeOwner(this.shared.modifiers, modifier, this.target);
    for (const code of this.shared.keys.keys()) removeOwner(this.shared.keys, code, this.target);
  }

  /** Presses a key down and leaves it held; `local` keeps a gesture's own press on this page alone. */
  async down(key: string, options?: { readonly local?: boolean }): Promise<void> {
    const description = this.describe(key);
    const local = options?.local === true;
    const modifier = isModifier(description.key) ? description.key : undefined;
    const autoRepeat = this.shared.keys.has(description.code) || this.localKeys.has(description.code);
    const hadLocalKey = this.localKeys.has(description.code);
    const hadLocalMod = modifier !== undefined && this.localModifiers.has(modifier);
    const hadSharedKey = this.shared.keys.get(description.code)?.has(this.target) === true;
    const hadSharedMod = modifier !== undefined && this.shared.modifiers.get(modifier)?.has(this.target) === true;
    const generation = this.shared.generation(this.target);
    if (local) {
      this.localKeys.add(description.code);
      if (modifier !== undefined) this.localModifiers.add(modifier);
    } else {
      addOwner(this.shared.keys, description.code, this.target, generation);
      if (modifier !== undefined) addOwner(this.shared.modifiers, modifier, this.target, generation);
    }
    const modifiers = this.modifiers();
    try {
      await this.target.session.send('Input.dispatchKeyEvent', {
        type: description.text === '' ? 'rawKeyDown' : 'keyDown',
        modifiers: modifiersMask(modifiers),
        windowsVirtualKeyCode: description.keyCodeWithoutLocation,
        code: description.code,
        commands: this.editingCommands(description.code, modifiers),
        key: description.key,
        text: description.text,
        unmodifiedText: description.text,
        autoRepeat,
        location: description.location,
        isKeypad: description.location === KEYPAD_LOCATION,
      });
    } catch (error) {
      if (local) {
        if (!hadLocalKey) this.localKeys.delete(description.code);
        if (modifier !== undefined && !hadLocalMod) this.localModifiers.delete(modifier);
      } else {
        if (!hadSharedKey) removeOwner(this.shared.keys, description.code, this.target);
        if (modifier !== undefined && !hadSharedMod) removeOwner(this.shared.modifiers, modifier, this.target);
      }
      throw error;
    }
  }

  /** Releases a key `down` pressed, preserving still-open owners when the protocol send fails. */
  async up(key: string, options?: { readonly local?: boolean }): Promise<void> {
    const description = this.describe(key);
    const local = options?.local === true;
    const modifier = isModifier(description.key) ? description.key : undefined;
    const previousKeys = local ? undefined : this.shared.keys.get(description.code);
    const previousMods = local || modifier === undefined ? undefined : this.shared.modifiers.get(modifier);
    const releaseEpoch = local ? 0 : (this.shared.epoch += 1);
    if (local) {
      this.localKeys.delete(description.code);
      if (modifier !== undefined) this.localModifiers.delete(modifier);
    } else {
      this.shared.keyReleases.set(description.code, releaseEpoch);
      this.shared.keys.delete(description.code);
      if (modifier !== undefined) {
        this.shared.modifierReleases.set(modifier, releaseEpoch);
        this.shared.modifiers.delete(modifier);
      }
    }
    try {
      await this.target.session.send('Input.dispatchKeyEvent', {
        type: 'keyUp',
        modifiers: modifiersMask(this.modifiers()),
        key: description.key,
        windowsVirtualKeyCode: description.keyCodeWithoutLocation,
        code: description.code,
        location: description.location,
        isKeypad: description.location === KEYPAD_LOCATION,
      });
    } catch (error) {
      if (!local) {
        if (this.shared.keyReleases.get(description.code) === releaseEpoch) {
          restoreOwners(this.shared.keys, description.code, previousKeys, this.target, this.shared.generations);
        }
        if (modifier !== undefined && this.shared.modifierReleases.get(modifier) === releaseEpoch) {
          restoreOwners(this.shared.modifiers, modifier, previousMods, this.target, this.shared.generations);
        }
      }
      throw error;
    }
  }

  /** Presses a key down and releases it on this page, releasing a shared hold on that key once the press answers. */
  async press(key: string): Promise<void> {
    await this.down(key, { local: true });
    const description = this.describe(key);
    this.localKeys.delete(description.code);
    if (isModifier(description.key)) this.localModifiers.delete(description.key);
    await this.up(key);
  }

  /** Types one character: its key when the layout has one, else the character inserted as text. */
  async type(character: string): Promise<void> {
    if (KEY_LAYOUT.has(character)) await this.press(character);
    else await this.insertText(character);
  }

  /** Inserts text as an input method's commit would: input events and no key events. */
  async insertText(text: string): Promise<void> {
    await this.target.session.send('Input.insertText', { text });
  }

  private describe(name: string): KeyDescription {
    const key = platformKey(name);
    let description = KEY_LAYOUT.get(key);
    if (description === undefined) throw new Error(`the keyboard has no key ${JSON.stringify(key)}`);
    const modifiers = this.modifiers();
    if (modifiers.has('Shift') && description.shifted !== undefined) description = description.shifted;
    // A key pressed with Control, Alt, or Meta held types nothing.
    const onlyShift = modifiers.size === 1 && modifiers.has('Shift');
    return modifiers.size > 0 && !onlyShift ? { ...description, text: '' } : description;
  }

  /** The editing commands macOS runs for this key with the held modifiers; text insertion is left to the event's `text`. */
  private editingCommands(code: string, modifiers: ReadonlySet<Modifier>): string[] {
    if (!IS_MAC) return [];
    const chord = [...(['Shift', 'Control', 'Alt', 'Meta'] as const).filter((modifier) => modifiers.has(modifier)), code].join('+');
    return (MAC_EDITING_COMMANDS[chord] ?? []).filter((command) => !command.startsWith('insert'));
  }
}

/**
 * The page's mouse, in viewport CSS pixels. A press that moves over a
 * draggable element starts an HTML drag, which Chromium carries through from
 * these events alone: the moves after it are its `dragover`, and the release
 * its `drop`.
 */
export class Mouse {
  private x = 0;
  private y = 0;
  private localLastButton: MouseButton | 'none' = 'none';
  private readonly localButtons = new Set<MouseButton>();

  constructor(
    private readonly target: InputTarget,
    private readonly keyboard: Keyboard,
    private readonly shared = new HeldInput(),
  ) {}

  /** Forgets the buttons held on this page once it closes or its renderer crashes. */
  reset(): void {
    this.localButtons.clear();
    this.localLastButton = 'none';
    this.shared.bumpGeneration(this.target);
    for (const button of this.shared.buttons.keys()) removeOwner(this.shared.buttons, button, this.target);
    if (this.shared.lastButton !== 'none' && !this.shared.buttons.has(this.shared.lastButton)) this.shared.lastButton = 'none';
  }

  private heldButtons(): ReadonlySet<MouseButton> {
    return new Set([...this.shared.buttons.keys(), ...this.localButtons]);
  }

  async move(x: number, y: number): Promise<void> {
    this.x = x;
    this.y = y;
    const button = this.localLastButton !== 'none' ? this.localLastButton : this.shared.lastButton;
    await this.target.session.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      button,
      buttons: buttonsMask(this.heldButtons()),
      x,
      y,
      modifiers: modifiersMask(this.keyboard.modifiers()),
    });
  }

  /** Presses a button where the pointer is; `local` keeps a gesture's own press on this page alone. */
  async down(button: MouseButton = 'left', clickCount = 1, options?: { readonly local?: boolean }): Promise<void> {
    const local = options?.local === true;
    const hadLocal = this.localButtons.has(button);
    const previousLocalLast = this.localLastButton;
    const hadShared = this.shared.buttons.get(button)?.has(this.target) === true;
    const previousSharedLast = this.shared.lastButton;
    const generation = this.shared.generation(this.target);
    if (local) {
      this.localButtons.add(button);
      this.localLastButton = button;
    } else {
      addOwner(this.shared.buttons, button, this.target, generation);
      this.shared.lastButton = button;
    }
    try {
      await this.target.session.send('Input.dispatchMouseEvent', {
        type: 'mousePressed',
        button,
        buttons: buttonsMask(this.heldButtons()),
        x: this.x,
        y: this.y,
        modifiers: modifiersMask(this.keyboard.modifiers()),
        clickCount,
      });
    } catch (error) {
      if (local) {
        if (!hadLocal) this.localButtons.delete(button);
        this.localLastButton = previousLocalLast;
      } else {
        if (!hadShared) removeOwner(this.shared.buttons, button, this.target);
        // Only this press's own write is rolled back, and only to a button still held: a newer press in another window keeps its button.
        if (this.shared.lastButton === button && !this.shared.buttons.has(button)) {
          this.shared.lastButton = previousSharedLast !== 'none' && this.shared.buttons.has(previousSharedLast) ? previousSharedLast : 'none';
        }
      }
      throw error;
    }
  }

  /** Releases a button where the pointer is, preserving still-open owners when the protocol send fails. */
  async up(button: MouseButton = 'left', clickCount = 1, options?: { readonly local?: boolean }): Promise<void> {
    const local = options?.local === true;
    const previousOwners = local ? undefined : this.shared.buttons.get(button);
    const previousSharedLast = this.shared.lastButton;
    const releaseEpoch = local ? 0 : (this.shared.epoch += 1);
    if (local) {
      this.localButtons.delete(button);
      this.localLastButton = 'none';
    } else {
      this.shared.buttonReleases.set(button, releaseEpoch);
      this.shared.buttons.delete(button);
      this.shared.lastButton = 'none';
    }
    try {
      await this.target.session.send('Input.dispatchMouseEvent', {
        type: 'mouseReleased',
        button,
        buttons: buttonsMask(this.heldButtons()),
        x: this.x,
        y: this.y,
        modifiers: modifiersMask(this.keyboard.modifiers()),
        clickCount,
      });
    } catch (error) {
      if (!local && this.shared.buttonReleases.get(button) === releaseEpoch) {
        restoreOwners(this.shared.buttons, button, previousOwners, this.target, this.shared.generations);
        // Only when nothing pressed since this release set it to none: a newer press in another window keeps its button.
        if (this.shared.lastButton === 'none' && previousSharedLast !== 'none' && this.shared.buttons.has(previousSharedLast)) this.shared.lastButton = previousSharedLast;
      }
      throw error;
    }
  }

  /** Moves to a point and clicks `clickCount` times, the events sent back to back as one gesture. */
  async click(x: number, y: number, button: MouseButton = 'left', clickCount = 1): Promise<void> {
    const events: Promise<void>[] = [this.move(x, y)];
    for (let count = 1; count <= clickCount; count += 1) events.push(this.down(button, count), this.up(button, count));
    await Promise.all(events);
  }

  /** A wheel event where the pointer is. */
  async wheel(deltaX: number, deltaY: number): Promise<void> {
    await this.target.session.send('Input.dispatchMouseEvent', {
      type: 'mouseWheel',
      x: this.x,
      y: this.y,
      buttons: buttonsMask(this.heldButtons()),
      modifiers: modifiersMask(this.keyboard.modifiers()),
      deltaX,
      deltaY,
    });
  }
}
