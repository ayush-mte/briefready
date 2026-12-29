// Download as a Markdown file.
export function download(filename, text) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/markdown' }));
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

// Builds a printable page from the text, then opens the print window ("Save as PDF").
export function fillPrintArea(area, text, style) {
  area.className = style;
  area.replaceChildren(...text.split('\n').map((line) => {
    const heading = line.match(/^(#{1,3}) (.*)$/);
    const element = document.createElement(heading ? `h${heading[1].length}` : 'p');
    element.textContent = heading ? heading[2] : line;
    return element;
  }));
}
