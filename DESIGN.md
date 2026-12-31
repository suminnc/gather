# gather design

The interface belongs to the pixel-art office it sits on. It borrows the office's colors and its pixel grid, and is otherwise plain: standard controls, plain words.

## Color

Tokens are at the top of `packages/client/src/styles.css`. Use them; don't add raw hex to components.

| Token | Use |
| --- | --- |
| `--paper` | Every panel and button |
| `--ink`, `--ink-soft` | Text, outlines; secondary text |
| `--wash`, `--wash-deep` | Hover, unselected options |
| `--teal` | Primary action, selected, "you" |
| `--brick` | Microphone or camera off, errors |
| `--marigold` | Unread counts only |
| `--grass` | Page background, online mark; the exact color of the grass tile |

## Type

- **Pixelify Sans**: the wordmark, workspace and room names, and anything written inside the world. Never for sentences.
- **Atkinson Hyperlegible Next**: everything else, 14px minimum.

## Shape

Panels, buttons and inputs have a 2px ink outline and one stepped notch per corner (`--n` size, `--b` outline, `--fill`, `--edge`). To make a variant, change those variables rather than `background`. No shadows, blur or rounded corners.

## Icons

Pixelarticons through `ui/Icon.tsx`, at 24px in controls. Don't use emoji as icons; emoji are for reactions. Icon-only buttons need an `aria-label`.

## Motion

- Things that arrive on their own (toast, video tile, door button) fade and move briefly. Panels the person opens appear at once.
- `--ease-out`, under 250ms, transform and opacity only.
- The walking avatar on the join screen is the one showpiece. Leave everything else still.
- Under reduced motion, only opacity changes.
