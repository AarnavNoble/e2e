---
'@e2e-dev/desktop': patch
---

On Windows, a control in a window that a Win32, Windows Forms, or WPF modal dialog has disabled now reads as disabled, and any action on it but a hover or a scroll waits within the action's timeout for the dialog to close, then fails with `ACTION_FAILED`. Such a tap used to reach the app, which no user could do, and the test passed.
