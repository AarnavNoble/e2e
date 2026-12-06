# @e2e-dev/dom

Internal to the [`e2e`](https://www.npmjs.com/package/e2e) browser engines. It
holds the code `@e2e-dev/web` and `@e2e-dev/bidi` read a DOM with: the function that runs in the
page, the types of what it returns, and the code that builds a tree from it.

Do not depend on it. It has no documented API and no stability promise; any
release can change or remove anything. An engine depends on one exact version
of it, and installing the engine installs that version.
