%% markdown
# Text and Markdown cells

Besides math, a notebook holds text: the problem you are solving, explanations, notes. There are two kinds
of text cell, **Markdown** and **raw text**. Neither is ever worked out, and neither affects the names
defined around it.

## Changing a cell's type

Click in a cell, then choose **Math**, **Markdown** or **Raw text** in the **Cell** menu at the top. The
text of the cell is kept exactly as it is.

## Markdown cells

This cell is a Markdown cell. **Click it** to see and edit what was typed; click outside it to see it
formatted again. Markdown is plain text with a few marks:

| Type | to get |
|---|---|
| `# Heading`, `## Smaller heading` | headings |
| `**bold**`, `*italic*` | **bold**, *italic* |
| `- item` at the start of a line | a bulleted list |
| `1. item` | a numbered list |
| `` `code` `` | `code` |
| `[words](https://example.com)` | a link, which opens in a new tab |
| a blank line | a new paragraph |

### Math in Markdown

Put math between dollar signs, as in Jupyter: `$v = d/t$` gives $v = d/t$ inside a sentence, and `$$…$$` on its
own gives a centred formula:

$$F = m\cdot a$$

The math is typed as LaTeX: `\frac{1}{2}` for $\frac{1}{2}$, `\rho` for $\rho$, `x^2` for $x^2$. To write a dollar
sign itself, type `\$`: a price of \$5.

### Pictures

Paste or drag a picture (PNG, JPEG, GIF or SVG) into a Markdown cell that is being edited, or use **Insert
image…** at the top. The picture is kept inside the notebook file, so the file stays complete on its own.
Large photographs are scaled down to 800 pixels on their longer side.

**Try this:** click the empty cell below, choose **Markdown** in the **Cell** menu, type `## My notes` and a
sentence with `$x^2$` in it, and click outside the cell.

%% try

%% raw
This is a raw text cell. Its text is shown exactly as typed, in a typewriter font, with no formatting:
**stars stay stars**, and $dollars$ stay dollars.

Use it for data you paste in, or text that must not be changed.

%% markdown
## Keys in text cells

- **Enter** starts a new line in the cell.
- **Shift+Enter** starts a math cell below.
- **Tab** and **Shift+Tab** move to the next and the previous cell; so do the arrow keys at the start and end
  of the text.
- **Backspace** in an empty text cell deletes it.

## Comments in math cells

For a short note on one line of math, a comment is often handier than a text cell: type `#` in a math cell.
See [Math entry](?open=help/math-entry.smnb).
