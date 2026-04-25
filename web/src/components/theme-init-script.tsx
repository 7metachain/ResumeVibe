/** Inline before paint to reduce theme flash; paired with ThemeToggle writing `localStorage.theme`. */
export function themeInitScript(): string {
  return `(function(){try{var t=localStorage.getItem('theme');if(t==='dark')document.documentElement.classList.add('dark');else if(t==='light')document.documentElement.classList.remove('dark');}catch(e){}})();`;
}
