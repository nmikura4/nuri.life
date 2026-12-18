try {
  if (localStorage.getItem('nuri_look') === 'classic') {
    document.body.classList.add('look-classic');
    document.body.classList.toggle('dark-theme', localStorage.getItem('nuri_theme') === 'dark');
  }
} catch {
  // При недоступном хранилище действует вид по умолчанию.
}
