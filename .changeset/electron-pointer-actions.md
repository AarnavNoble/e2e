---
'@e2e-dev/electron': patch
---

A tap, long press, or drag moves the pointer to the element before it checks what the point would hit, so a menu or overlay a `mouseenter` opens takes no press meant for the element, and presses where the pointer already is, with no move in between. An element Chromium's tree says is disabled or inert, or one its own `mouseenter` disables, takes no press. An action whose time ran out while it waited behind another one scrolls nothing and moves no pointer. Releasing Shift or Alt keeps the other Shift held and releases Alt while AltGraph is down, as the keyboard does.
