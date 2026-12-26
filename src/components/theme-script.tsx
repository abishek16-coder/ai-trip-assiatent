/**
 * Runs before paint so the stored/preferred colour scheme is applied without
 * a flash of the wrong theme. Kept inline and dependency-free on purpose.
 */
export function ThemeScript() {
  const script = `(function(){try{var k="rw-theme";var s=localStorage.getItem(k);var d=s?s==="dark":window.matchMedia("(prefers-color-scheme: dark)").matches;var e=document.documentElement;e.classList.toggle("dark",d);e.style.colorScheme=d?"dark":"light";}catch(e){}})();`;
  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}
