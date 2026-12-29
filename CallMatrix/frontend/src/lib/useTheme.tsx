import { useState, useEffect, createContext, useContext } from "react";

const ThemeContext = createContext<{ dark: boolean; toggle: () => void }>({ dark: false, toggle: () => {} });

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [dark, setDark] = useState(() => localStorage.getItem("theme") === "dark");

  useEffect(() => {
    if (dark) {
      document.body.classList.add("dark-mode");
      // Inject a style tag to force override all white/light backgrounds
      const id = "dark-mode-overrides";
      if (!document.getElementById(id)) {
        const style = document.createElement("style");
        style.id = id;
        style.textContent = `
          body.dark-mode * {
            scrollbar-color: #3D4461 #2D3142;
          }
        `;
        document.head.appendChild(style);
      }
    } else {
      document.body.classList.remove("dark-mode");
      const el = document.getElementById("dark-mode-overrides");
      if (el) el.remove();
    }
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark]);

  return (
    <ThemeContext.Provider value={{ dark, toggle: () => setDark(d => !d) }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
