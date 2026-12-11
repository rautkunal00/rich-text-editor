# Markdown Test Document

Paste this as **text/plain** into the editor: it should become real headings, lists, links and tables. Use Ctrl+Shift+V to paste it literally.

## Inline formatting

**bold**, *italic*, ***bold italic***, ~~strikethrough~~, `inline code`, ==highlight== (not standard Markdown). Raw HTML such as <b>this</b> or <sub>sub</sub> is pasted as visible text, because pasted plain text is never interpreted as HTML.

## Lists

- Bullet one
- Bullet two
  - Nested bullet 2.1
    - Nested bullet 2.1.1
- Bullet three

1. Numbered one
2. Numbered two
   1. Nested numbered 2.1
3. Numbered three

Ordered list that starts at five (a separate list, so it needs this line above it):

5. Numbered list that STARTS AT FIVE
6. Second item (should show 5 and 6)

- [x] Task done
- [ ] Task open

## Links and images

[Example](https://example.com) - [With query](https://example.com/path/page?query=1&other=two#fragment) - [Unicode](https://example.com/café?q=日本&name=José) - <https://example.com/autolink>

![Sample image (remote, may not load offline)](https://example.com/sample.png)

## Quote and code

> Quoted text line one
> continues on line two

```js
function hello(name) {
  return `Hello, ${name}!`;
}
```

## Table

| Item   | Qty | Price |
|--------|----:|------:|
| Widget |   3 |  4.50 |
| Gadget |  12 | 19.99 |

---

## Unsafe Markdown (must be neutralised)

[bad link](javascript:alert(1)) and ![bad image](javascript:alert(2)) and <img src=x onerror=alert(3)>

Accents: café naïve über ñ å ø ß ç
CJK: 日本語のテキスト / 中文文本 / 한국어
Emoji: 😀 🚀 👨‍👩‍👧‍👦 🏳️‍🌈 ❤️ 👍🏽
