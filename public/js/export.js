// Download as a text file.
export function download(filename, text) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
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
    const heading = /^[A-Z][A-Z ']{3,}(?: \(.*\))?$/.test(line);
    const element = document.createElement(heading ? 'h2' : 'p');
    element.textContent = line;
    return element;
  }));
}
